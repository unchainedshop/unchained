import test from 'node:test';
import assert from 'node:assert';
import { SignJWT } from 'jose';
import { stringifyCookie } from 'cookie';
import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  createAnonymousGraphqlFetch,
  disconnect,
  tokenCookieOf,
} from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';

let graphqlFetchAsAdmin;
let graphqlFetchAsUser;
let graphqlFetchAsAnonymous;

test.describe('Impersonation', () => {
  test.before(async () => {
    await setupDatabase();
    graphqlFetchAsAdmin = createLoggedInGraphqlFetch(ADMIN_TOKEN);
    graphqlFetchAsUser = createLoggedInGraphqlFetch(USER_TOKEN);
    graphqlFetchAsAnonymous = createAnonymousGraphqlFetch();
  });

  test.after(async () => {
    await disconnect();
  });

  test.describe('Mutation.impersonate for admin user', () => {
    test('should allow admin to impersonate another user', async () => {
      const {
        data: { impersonate },
      } = await graphqlFetchAsAdmin({
        query: /* GraphQL */ `
          mutation Impersonate($userId: ID!) {
            impersonate(userId: $userId) {
              _id
              user {
                _id
                username
              }
            }
          }
        `,
        variables: {
          userId: 'user',
        },
      });

      assert.ok(impersonate);
      assert.strictEqual(impersonate.user._id, 'user');
      assert.strictEqual(impersonate.user.username, 'user');
    });

    test('should return error when impersonating non-existing user', async () => {
      const { errors } = await graphqlFetchAsAdmin({
        query: /* GraphQL */ `
          mutation Impersonate($userId: ID!) {
            impersonate(userId: $userId) {
              _id
              user {
                _id
              }
            }
          }
        `,
        variables: {
          userId: 'non-existing-user',
        },
      });

      assert.ok(errors);
      assert.ok(errors.length > 0);
    });
  });

  test.describe('Mutation.impersonate for normal user', () => {
    test('should return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsUser({
        query: /* GraphQL */ `
          mutation Impersonate($userId: ID!) {
            impersonate(userId: $userId) {
              _id
              user {
                _id
              }
            }
          }
        `,
        variables: {
          userId: 'admin',
        },
      });

      assert.ok(errors);
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Mutation.impersonate for anonymous user', () => {
    test('should return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsAnonymous({
        query: /* GraphQL */ `
          mutation Impersonate($userId: ID!) {
            impersonate(userId: $userId) {
              _id
              user {
                _id
              }
            }
          }
        `,
        variables: {
          userId: 'user',
        },
      });

      assert.ok(errors);
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Mutation.stopImpersonation', () => {
    test('should return to original user after stopping impersonation', async () => {
      const result = await graphqlFetchAsAdmin({
        query: /* GraphQL */ `
          mutation Impersonate($userId: ID!) {
            impersonate(userId: $userId) {
              _id
              user {
                _id
                username
              }
            }
          }
        `,
        variables: {
          userId: 'user',
        },
      });

      const { impersonate } = result.data;
      assert.ok(impersonate);
      assert.strictEqual(impersonate.user._id, 'user');

      const sessionCookie = tokenCookieOf(result.headers);
      assert.ok(sessionCookie, 'impersonate should set the unchained_token cookie');

      const graphqlFetchAsImpersonated = createLoggedInGraphqlFetch(null);

      const {
        data: { stopImpersonation },
      } = await graphqlFetchAsImpersonated({
        query: /* GraphQL */ `
          mutation StopImpersonation {
            stopImpersonation {
              _id
              user {
                _id
                username
              }
            }
          }
        `,
        headers: {
          cookie: stringifyCookie({ unchained_token: sessionCookie }),
        },
      });

      assert.ok(stopImpersonation);
      assert.strictEqual(stopImpersonation.user._id, 'admin');
      assert.strictEqual(stopImpersonation.user.username, 'admin');
    });

    test('should return null when not impersonating', async () => {
      const {
        data: { stopImpersonation },
      } = await graphqlFetchAsAdmin({
        query: /* GraphQL */ `
          mutation StopImpersonation {
            stopImpersonation {
              _id
              user {
                _id
                username
              }
            }
          }
        `,
      });

      assert.strictEqual(stopImpersonation, null);
    });

    test('should return null for normal user not impersonating', async () => {
      const {
        data: { stopImpersonation },
      } = await graphqlFetchAsUser({
        query: /* GraphQL */ `
          mutation StopImpersonation {
            stopImpersonation {
              _id
              user {
                _id
              }
            }
          }
        `,
      });

      assert.strictEqual(stopImpersonation, null);
    });
  });
});

test.describe('Impersonation after revocation', () => {
  let db;
  let adminFetch;

  test.before(async () => {
    [db] = await setupDatabase();
    adminFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test.after(async () => {
    await disconnect();
  });

  test('a revoked impersonation token cannot be exchanged for an admin session', async () => {
    // Pin the target's version so revoking it works independently of the version default.
    await db.collection('users').updateOne({ _id: 'user' }, { $set: { tokenVersion: 5 } });

    const impersonation = await adminFetch({
      query: /* GraphQL */ `
        mutation Impersonate($userId: ID!) {
          impersonate(userId: $userId) {
            user {
              _id
            }
          }
        }
      `,
      variables: { userId: 'user' },
    });
    const impersonationToken = tokenCookieOf(impersonation.headers);
    assert.ok(impersonationToken, 'impersonate should set the unchained_token cookie');

    await adminFetch({
      query: /* GraphQL */ `
        mutation LogoutAllSessions($userId: ID) {
          logoutAllSessions(userId: $userId) {
            success
          }
        }
      `,
      variables: { userId: 'user' },
    });

    const withImpersonationToken = (request) =>
      createLoggedInGraphqlFetch(null)({
        ...request,
        headers: { cookie: stringifyCookie({ unchained_token: impersonationToken }) },
      });

    const { data: meData } = await withImpersonationToken({
      query: /* GraphQL */ `
        query {
          me {
            _id
          }
        }
      `,
    });
    assert.strictEqual(meData?.me ?? null, null, 'the impersonation token itself is revoked');

    const { data, headers } = await withImpersonationToken({
      query: /* GraphQL */ `
        mutation {
          stopImpersonation {
            user {
              _id
            }
          }
        }
      `,
    });
    assert.strictEqual(data?.stopImpersonation ?? null, null);
    assert.ok(!tokenCookieOf(headers), 'a revoked impersonation gets no new token');
  });

  test('an impersonation issued before impersonator version tracking requires a fresh login', async () => {
    const target = await db.collection('users').findOne({ _id: 'user' });
    const token = await new SignJWT({ sub: 'user', ver: target.tokenVersion ?? 0, imp: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(process.env.UNCHAINED_TOKEN_ISSUER || 'unchained-engine')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(process.env.UNCHAINED_TOKEN_SECRET));
    const { data } = await createAnonymousGraphqlFetch()({
      query: '{ me { _id } }',
      headers: { cookie: stringifyCookie({ unchained_token: token }) },
    });
    assert.equal(data.me, null);
  });

  test('revoking the sessions of the admin ends its impersonation', async () => {
    const impersonation = await adminFetch({
      query: 'mutation { impersonate(userId: "user") { user { _id } } }',
    });
    const impersonationToken = tokenCookieOf(impersonation.headers);
    assert.ok(impersonationToken, 'impersonate should set the unchained_token cookie');

    await adminFetch({ query: 'mutation { logoutAllSessions(userId: "admin") { success } }' });

    const { data, headers } = await createLoggedInGraphqlFetch(null)({
      query: 'mutation { stopImpersonation { user { _id } } }',
      headers: { cookie: stringifyCookie({ unchained_token: impersonationToken }) },
    });
    assert.strictEqual(data?.stopImpersonation ?? null, null);
    assert.ok(!tokenCookieOf(headers), 'a revoked impersonator gets no new token');
  });
});
