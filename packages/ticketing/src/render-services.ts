import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import type { Bound, UnchainedCore } from '@unchainedshop/core';
import type { TokenSurrogate } from '@unchainedshop/core-warehousing';
import { createLogger } from '@unchainedshop/logger';
import { pushToApplePushNotificationService } from './mobile-tickets/apple-wallet.ts';
import type { TicketingModule } from './module.ts';
import { RendererTypes, getRenderer, hasRenderer } from './template-registry.ts';
import {
  findOrderTickets,
  getPassSerialNumber,
  getTicketEventFingerprint,
  getTicketFingerprint,
} from './ticket-details.ts';
import { toSeconds, type WalletPass } from './wallet-passes.ts';
import { REFRESH_WALLET_PASSES_WORK_TYPE } from './wallet-passes-worker.ts';

const TICKET_PDFS_FILE_DIRECTORY = 'ticket-pdfs';
const APPLE_WALLET_PASSES_FILE_DIRECTORY = 'apple-wallet-passes';

const logger = createLogger('unchained:ticketing');

type Modules = UnchainedCore['modules'];
type TicketingModules = Modules & TicketingModule;

interface CachedRender {
  directoryName: string;
  cacheKey: string;
  fingerprint: string;
  extension: string;
  mimetype: string;
}

const fingerprintOf = async (modules: Modules, token: TokenSurrogate) =>
  (modules as TicketingModules).passes.buildRenderFingerprint(
    await getTicketFingerprint(token, { modules }),
  );

/**
 * Keeps the last rendered file of a cache key in the file storage and serves it while the
 * fingerprint of its data is unchanged; another fingerprint renders and replaces it.
 */
async function loadCachedRender(
  modules: Modules,
  { directoryName, cacheKey, fingerprint, extension, mimetype }: CachedRender,
  render: () => Promise<Buffer>,
  { services }: Pick<UnchainedCore, 'services'>,
): Promise<NodeJS.ReadableStream> {
  const { passes } = modules as TicketingModules;
  const cached = await passes.findTicketRender(cacheKey, fingerprint);
  const cachedStream = cached && (await services.files.createDownloadStream({ fileId: cached.fileId }));
  if (cachedStream) return cachedStream;

  const rendered = await render();
  const file = await services.files.uploadFileFromStream({
    directoryName,
    rawFile: Promise.resolve({
      filename: `${randomUUID()}.${extension}`,
      mimetype,
      createReadStream: () => Readable.from([rendered]),
    }),
  });
  const replaced = await passes.replaceTicketRender(cacheKey, { fileId: file._id, fingerprint });
  if (replaced) await services.files.removeFiles({ fileIds: [replaced.fileId] });
  return Readable.from([rendered]);
}

async function announceAppleWalletPasses(modules: Modules, token: TokenSurrogate, fingerprint: string) {
  const { passes } = modules as TicketingModules;
  for (const walletPass of await passes.updateAppleWalletPassFingerprints(token, fingerprint)) {
    if (!walletPass.registrations?.length) continue;
    try {
      const inactivePushTokens = await pushToApplePushNotificationService(
        walletPass.registrations.map(({ pushToken }) => pushToken),
        walletPass.passTypeIdentifier,
      );
      if (inactivePushTokens.length) {
        await passes.removeAppleWalletPassPushTokens(walletPass._id, inactivePushTokens);
      }
    } catch (error) {
      logger.error(error);
    }
  }
}

async function renderGoogleWalletPass(
  modules: Modules,
  token: TokenSurrogate,
  fingerprint: string,
  walletPass: WalletPass | null,
  unchainedAPI: UnchainedCore,
) {
  const serialNumber = getPassSerialNumber(token);
  const replacedPassSerialNumber =
    walletPass?.serialNumber !== serialNumber ? walletPass?.serialNumber : undefined;
  const rendered = await getRenderer(RendererTypes.GOOGLE_WALLET)(token, unchainedAPI, {
    replacedPassSerialNumber,
  });
  const link = typeof rendered === 'string' ? rendered : await rendered?.asURL();
  if (!link) return null;
  if (!['https:', 'http:'].includes(new URL(link).protocol)) {
    throw new Error(`Google Wallet renderer returned an unsupported link for token ${token._id}`);
  }
  await (modules as TicketingModules).passes.saveGoogleWalletPass(token, {
    fingerprint,
    link,
    serialNumber,
  });
  return link;
}

async function refreshTicketWalletPasses(
  modules: Modules,
  token: TokenSurrogate,
  unchainedAPI: UnchainedCore,
) {
  const fingerprint = await fingerprintOf(modules, token);
  if (hasRenderer(RendererTypes.APPLE_WALLET)) {
    await announceAppleWalletPasses(modules, token, fingerprint);
  }
  if (!hasRenderer(RendererTypes.GOOGLE_WALLET)) return;
  const googlePass = await (modules as TicketingModules).passes.findGoogleWalletPass(token._id);
  if (googlePass && googlePass.fingerprint !== fingerprint) {
    await renderGoogleWalletPass(modules, token, fingerprint, googlePass, unchainedAPI);
  }
}

/** The tickets PDF of an order, rendered only when the order or one of its tickets changed since the cached one. */
async function loadTicketsPdf(
  this: Modules,
  { orderId, variant }: { orderId: string; variant?: string },
  unchainedAPI: UnchainedCore,
) {
  const order = await this.orders.findOrder({ orderId });
  const tokens = await findOrderTickets(orderId, { modules: this });
  const eventFingerprints = new Map<string, ReturnType<typeof getTicketEventFingerprint>>();
  const ticketFingerprints = await Promise.all(
    tokens.map((token) => {
      if (!eventFingerprints.has(token.productId)) {
        eventFingerprints.set(
          token.productId,
          getTicketEventFingerprint(token.productId, { modules: this }),
        );
      }
      return getTicketFingerprint(token, { modules: this }, eventFingerprints.get(token.productId));
    }),
  );
  return loadCachedRender(
    this,
    {
      directoryName: TICKET_PDFS_FILE_DIRECTORY,
      cacheKey: `${orderId}:${variant ?? ''}`,
      fingerprint: await (this as TicketingModules).passes.buildRenderFingerprint(
        variant ?? null,
        order?.updated,
        ticketFingerprints,
      ),
      extension: 'pdf',
      mimetype: 'application/pdf',
    },
    async () =>
      buffer(await getRenderer(RendererTypes.ORDER_PDF)({ orderId, variant, tokens }, unchainedAPI)),
    unchainedAPI,
  );
}

/**
 * The pkpass of a ticket, rendered only when its data changed since the cached one. Saved passes
 * of a changed ticket are announced to their devices first. With `ifModifiedSince`, a pass that
 * has not changed since comes without a file.
 */
async function loadAppleWalletPass(
  this: Modules,
  {
    token,
    walletPass,
    ifModifiedSince,
  }: { token: TokenSurrogate; walletPass?: WalletPass; ifModifiedSince?: Date },
  unchainedAPI: UnchainedCore,
): Promise<{ lastModified?: Date; pass?: NodeJS.ReadableStream }> {
  const { passes } = this as TicketingModules;
  const fingerprint = await fingerprintOf(this, token);
  await announceAppleWalletPasses(this, token, fingerprint);
  const current =
    walletPass && walletPass.fingerprint !== fingerprint
      ? await passes.findWalletPass(walletPass._id)
      : walletPass;
  const lastModified = current ? toSeconds(current.updated) : undefined;
  if (lastModified && ifModifiedSince && ifModifiedSince.getTime() >= lastModified.getTime()) {
    return { lastModified };
  }

  const pass = await loadCachedRender(
    this,
    {
      directoryName: APPLE_WALLET_PASSES_FILE_DIRECTORY,
      cacheKey: token._id,
      fingerprint,
      extension: 'pkpass',
      mimetype: 'application/vnd.apple.pkpass',
    },
    async () => {
      const rendered = await getRenderer(RendererTypes.APPLE_WALLET)(token, unchainedAPI);
      const { passTypeIdentifier, serialNumber } = rendered;
      if (passTypeIdentifier && serialNumber) {
        await passes.addAppleWalletPass(token, { passTypeIdentifier, serialNumber, fingerprint });
      }
      return rendered.asBuffer();
    },
    unchainedAPI,
  );
  return { lastModified, pass };
}

/** The Google Wallet save link of a ticket, rendered only when its data changed since the last one. */
async function loadGoogleWalletPass(
  this: Modules,
  { token }: { token: TokenSurrogate },
  unchainedAPI: UnchainedCore,
) {
  const fingerprint = await fingerprintOf(this, token);
  const walletPass = await (this as TicketingModules).passes.findGoogleWalletPass(token._id);
  if (walletPass?.link && walletPass.fingerprint === fingerprint) return walletPass.link;
  return renderGoogleWalletPass(this, token, fingerprint, walletPass, unchainedAPI);
}

/**
 * Brings the saved passes of a ticket up to date: Apple devices are told to fetch the pass again
 * and Google objects are rendered again. Without a ticket, it does so for the passes still shown
 * as valid whose ticket was redeemed or cancelled since, and for Google objects of earlier holders.
 */
async function refreshWalletPasses(
  this: Modules,
  { tokenId }: { tokenId?: string },
  unchainedAPI: UnchainedCore,
) {
  if (tokenId) {
    const token = await this.warehousing.findToken({ tokenId });
    if (token) await refreshTicketWalletPasses(this, token, unchainedAPI);
    return;
  }
  const { passes } = this as TicketingModules;
  const tokenIds = await passes.findTokenIdsOfValidWalletPasses();
  if (!tokenIds.length) return;
  const googleSerialNumbers = new Map(
    (await passes.findValidGoogleWalletPasses()).map(({ tokenId: id, serialNumber }) => [
      id,
      serialNumber,
    ]),
  );
  const hasGoogleObjectOfEarlierHolder = (token: TokenSurrogate) =>
    googleSerialNumbers.has(token._id) &&
    googleSerialNumbers.get(token._id) !== getPassSerialNumber(token);
  const tokens = await this.warehousing.findTokens({
    _id: { $in: tokenIds },
    $or: [{ invalidatedDate: { $ne: null } }, { ownershipVersion: { $gt: 0 } }],
  });
  for (const token of tokens) {
    if (!token.invalidatedDate && !hasGoogleObjectOfEarlierHolder(token)) continue;
    try {
      await refreshTicketWalletPasses(this, token, unchainedAPI);
    } catch (error) {
      logger.error(error);
    }
  }
}

/** Refreshes the saved passes of a ticket in the background; tickets without one need nothing. */
export async function requestWalletPassRefresh(this: Modules, tokenId: string) {
  if (!(await (this as TicketingModules).passes.walletPassExists(tokenId))) return null;
  return this.worker.addWork({ type: REFRESH_WALLET_PASSES_WORK_TYPE, input: { tokenId } });
}

export default {
  ticketing: {
    loadTicketsPdf,
    loadAppleWalletPass,
    loadGoogleWalletPass,
    refreshWalletPasses,
    requestWalletPassRefresh,
  },
};

export interface TicketRenderServices {
  ticketing: {
    loadTicketsPdf: Bound<typeof loadTicketsPdf>;
    loadAppleWalletPass: Bound<typeof loadAppleWalletPass>;
    loadGoogleWalletPass: Bound<typeof loadGoogleWalletPass>;
    refreshWalletPasses: Bound<typeof refreshWalletPasses>;
    requestWalletPassRefresh: Bound<typeof requestWalletPassRefresh>;
  };
}
