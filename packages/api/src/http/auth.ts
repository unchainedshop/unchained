import { createLogger } from '@unchainedshop/logger';
import * as jose from 'jose';

const logger = createLogger('unchained:api:auth');

const {
  UNCHAINED_TOKEN_SECRET,
  UNCHAINED_TOKEN_EXPIRY_SECONDS = '3600', // 1 hour default
  UNCHAINED_TOKEN_ISSUER = 'unchained-engine',
} = process.env;

// Minimum secret length for HS256 (256 bits = 32 bytes)
const MIN_SECRET_LENGTH = 32;

// JWKS cache using jose's createRemoteJWKSet (handles caching internally)
const jwksCache = new Map<string, jose.JWTVerifyGetKey>();

export interface AccessTokenPayload {
  iss: string; // Issuer matched during local token verification
  sub: string; // userId
  ver: number; // tokenVersion
  imp?: string; // impersonatorId (for admin impersonation)
  impv?: number; // tokenVersion of the impersonator
  jti?: string; // unique token ID
  iat?: number; // issued at
  exp?: number; // expiration
}

export interface OIDCProviderConfig {
  issuer: string;
  jwksUri?: string;
  audience?: string | string[];
  /**
   * Maps a verified token's `sub` claim to the Unchained user id (defaults to `sub`).
   * Used for inbound access tokens and back-channel logout, e.g. when users are stored
   * as `${clientId}:${sub}`.
   */
  userIdFromSubject?: (sub: string, claims: jose.JWTPayload) => string;
}

export const resolveOIDCUserId = (
  provider: OIDCProviderConfig,
  sub: string,
  claims: jose.JWTPayload,
): string => (provider.userIdFromSubject ? provider.userIdFromSubject(sub, claims) : sub);

export interface AuthConfig {
  oidcProviders?: OIDCProviderConfig[];
}

/**
 * Validate the token secret meets minimum security requirements
 * Enforce the configured minimum secret length before signing or verification.
 */
function validateSecretStrength(secret: string): void {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `UNCHAINED_TOKEN_SECRET must be at least ${MIN_SECRET_LENGTH} characters (256 bits) for security. ` +
        `Current length: ${secret.length}. Generate a secure secret with: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`,
    );
  }
}

/**
 * Sign a new JWT access token for local authentication
 */
export async function signAccessToken(
  userId: string,
  tokenVersion: number,
  options?: {
    impersonatorId?: string;
    impersonatorTokenVersion?: number;
    /** Token lifetime in seconds, defaults to UNCHAINED_TOKEN_EXPIRY_SECONDS */
    expiresIn?: number;
  },
): Promise<{ token: string; expires: Date }> {
  if (!UNCHAINED_TOKEN_SECRET) {
    throw new Error('UNCHAINED_TOKEN_SECRET environment variable is required');
  }

  // Validate the configured secret before signing.
  validateSecretStrength(UNCHAINED_TOKEN_SECRET);

  const expiresIn = options?.expiresIn;
  if (expiresIn != null && !(Number.isFinite(expiresIn) && Math.floor(expiresIn) > 0)) {
    throw new Error(`expiresIn must be a positive number of seconds, got ${expiresIn}`);
  }
  const expirySeconds =
    expiresIn != null ? Math.floor(expiresIn) : parseInt(UNCHAINED_TOKEN_EXPIRY_SECONDS, 10);
  const now = Math.floor(Date.now() / 1000);

  const payload: Omit<AccessTokenPayload, 'iss' | 'iat' | 'exp'> & { imp?: string } = {
    sub: userId,
    ver: tokenVersion,
    jti: crypto.randomUUID(),
  };

  if (options?.impersonatorId) {
    payload.imp = options.impersonatorId;
    payload.impv = options.impersonatorTokenVersion ?? 0;
  }

  const secret = new TextEncoder().encode(UNCHAINED_TOKEN_SECRET);
  const token = await new jose.SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setIssuer(UNCHAINED_TOKEN_ISSUER)
    .setExpirationTime(now + expirySeconds)
    .sign(secret);

  const expires = new Date((now + expirySeconds) * 1000);

  return { token, expires };
}

/**
 * Verify a locally-issued JWT token
 */
export async function verifyLocalToken(token: string): Promise<AccessTokenPayload | null> {
  if (!UNCHAINED_TOKEN_SECRET) {
    logger.warn('UNCHAINED_TOKEN_SECRET not set, cannot verify local tokens');
    return null;
  }

  try {
    // Validate secret strength
    validateSecretStrength(UNCHAINED_TOKEN_SECRET);

    const secret = new TextEncoder().encode(UNCHAINED_TOKEN_SECRET);
    const { payload } = await jose.jwtVerify(token, secret, {
      algorithms: ['HS256'], // OWASP: Whitelist allowed algorithms
      issuer: UNCHAINED_TOKEN_ISSUER, // OWASP: Validate issuer
    });

    return payload as unknown as AccessTokenPayload;
  } catch (error) {
    if (error instanceof jose.errors.JWTExpired) {
      logger.debug('Token expired');
    } else if (
      error instanceof jose.errors.JWTInvalid ||
      error instanceof jose.errors.JWSInvalid ||
      error instanceof jose.errors.JWSSignatureVerificationFailed ||
      error instanceof jose.errors.JWTClaimValidationFailed
    ) {
      logger.debug('Invalid token signature or claims');
    } else if (error instanceof jose.errors.JOSEAlgNotAllowed) {
      // Signed with another algorithm, e.g. by an OIDC provider: not a local token
      logger.debug('Token algorithm not allowed for local tokens');
    } else {
      // SECURITY: Only log error message and type, not full object (may contain sensitive data)
      logger.error('Token verification error:', {
        message: (error as Error).message,
        name: (error as Error).name,
      });
    }
    return null;
  }
}

// jwks_uri per issuer, resolved once via OIDC discovery
const discoveredJwksUris = new Map<string, Promise<string>>();

/**
 * Resolve the JWKS URL of a provider: the configured jwksUri, otherwise the jwks_uri of the
 * issuer's OIDC discovery document (Keycloak, Zitadel & co. do not serve /.well-known/jwks.json),
 * falling back to `${issuer}/.well-known/jwks.json` when discovery is unavailable.
 */
export function resolveJwksUri(provider: OIDCProviderConfig): Promise<string> {
  if (provider.jwksUri) return Promise.resolve(provider.jwksUri);
  let issuer = provider.issuer;
  while (issuer.endsWith('/')) issuer = issuer.slice(0, -1);
  let jwksUri = discoveredJwksUris.get(issuer);
  if (!jwksUri) {
    jwksUri = fetch(`${issuer}/.well-known/openid-configuration`, {
      signal: AbortSignal.timeout(5000),
    })
      .then(async (response) => {
        const { jwks_uri } = response.ok ? ((await response.json()) as { jwks_uri?: string }) : {};
        if (!jwks_uri) throw new Error(`no jwks_uri in discovery document (HTTP ${response.status})`);
        return jwks_uri;
      })
      .catch((error: Error) => {
        // Retry discovery with the next token, use the conventional location meanwhile
        discoveredJwksUris.delete(issuer);
        logger.warn(`OIDC discovery failed for ${issuer}: ${error.message}`);
        return `${issuer}/.well-known/jwks.json`;
      });
    discoveredJwksUris.set(issuer, jwksUri);
  }
  return jwksUri;
}

/**
 * Get or create a JWKS fetcher for the given URI
 * jose library handles caching and key rotation automatically
 */
export function getJWKS(jwksUri: string): jose.JWTVerifyGetKey {
  let jwks = jwksCache.get(jwksUri);
  if (!jwks) {
    jwks = jose.createRemoteJWKSet(new URL(jwksUri), {
      cooldownDuration: 30000, // 30 seconds between refresh attempts
      cacheMaxAge: 600000, // Cache for 10 minutes
    });
    jwksCache.set(jwksUri, jwks);
  }
  return jwks;
}

/**
 * Verify an OIDC provider JWT token
 * CRITICAL FIX: Actually verify the signature using jose library
 */
export async function verifyOIDCToken(
  token: string,
  providers: OIDCProviderConfig[],
): Promise<{ userId: string; roles?: string[] } | null> {
  // First, decode without verification to get the issuer
  let decodedPayload: jose.JWTPayload;

  try {
    decodedPayload = jose.decodeJwt(token);
  } catch {
    logger.debug('Failed to decode JWT');
    return null;
  }

  const { iss, sub } = decodedPayload;

  if (!iss || !sub || typeof iss !== 'string' || typeof sub !== 'string') {
    logger.debug('OIDC token missing issuer or subject');
    return null;
  }

  // Find matching provider by issuer
  const provider = providers.find((p) => p.issuer === iss);
  if (!provider) {
    logger.debug('No matching OIDC provider for issuer:', { iss });
    return null;
  }

  const jwksUri = await resolveJwksUri(provider);

  try {
    // Get the JWKS fetcher (cached)
    const JWKS = getJWKS(jwksUri);

    // CRITICAL: Actually verify the signature using jose
    const verifyOptions: jose.JWTVerifyOptions = {
      issuer: provider.issuer,
    };

    // Add audience validation if configured
    if (provider.audience) {
      verifyOptions.audience = provider.audience;
    }

    // This performs FULL cryptographic verification
    const { payload } = await jose.jwtVerify(token, JWKS, verifyOptions);

    logger.debug('OIDC token verified successfully', { issuer: iss, subject: sub });

    return {
      userId: resolveOIDCUserId(provider, payload.sub as string, payload),
      roles: (payload as any).roles,
    };
  } catch (error) {
    if (error instanceof jose.errors.JWTExpired) {
      logger.debug('OIDC token expired');
    } else if (error instanceof jose.errors.JWTClaimValidationFailed) {
      logger.debug('OIDC token claim validation failed:', { message: (error as Error).message });
    } else if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
      logger.debug('OIDC token signature verification failed');
    } else {
      // SECURITY: Only log error message and type, not full object (may contain sensitive data)
      logger.error('OIDC token verification failed:', {
        message: (error as Error).message,
        name: (error as Error).name,
      });
    }
    return null;
  }
}

export interface AuthHandlerResult {
  userId?: string;
  tokenVersion?: number;
  impersonatorId?: string;
  impersonatorTokenVersion?: number;
  accessToken?: string;
  isApiKey?: boolean;
}

/**
 * Create an auth handler that verifies tokens using the configured auth methods
 */
export function createAuthHandler(config?: AuthConfig) {
  return async function verifyToken(token: string): Promise<AuthHandlerResult> {
    if (!token) {
      return {};
    }

    // First, try local JWT verification (fast path)
    const localPayload = await verifyLocalToken(token);
    if (localPayload) {
      return {
        userId: localPayload.sub,
        tokenVersion: localPayload.ver,
        impersonatorId: localPayload.imp,
        impersonatorTokenVersion: localPayload.impv,
      };
    }

    // Second, try OIDC provider verification if configured
    if (config?.oidcProviders?.length) {
      const oidcResult = await verifyOIDCToken(token, config.oidcProviders);
      if (oidcResult) {
        return {
          userId: oidcResult.userId,
          // OIDC tokens don't have token version, so we skip that check
        };
      }
    }

    // If not a valid JWT, pass through as potential API key
    // The context resolver will try to look it up in the database
    return {
      accessToken: token,
      isApiKey: true,
    };
  };
}
