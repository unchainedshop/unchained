import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  disconnect,
  createAnonymousGraphqlFetch,
} from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import { TestToken1, TestToken3 } from './seeds/tokens.js';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { getTestPlatform } from './setup.js';

test.describe('Tokens', () => {
  let graphqlFetch;
  let graphqlFetchAsNormalUser;
  let graphqlFetchAsAnonymousUser;

  test.before(async () => {
    await setupDatabase();
    graphqlFetch = createLoggedInGraphqlFetch(ADMIN_TOKEN);
    graphqlFetchAsNormalUser = createLoggedInGraphqlFetch(USER_TOKEN);
    graphqlFetchAsAnonymousUser = createAnonymousGraphqlFetch();
  });

  test.after(async () => {
    await disconnect();
  });

  test('concurrent ERC-721 ranges start above existing serials and do not overlap', async () => {
    const { modules } = getTestPlatform().unchainedAPI;
    const contractAddress = 'existing-serial-range';
    await modules.warehousing.createTokens([
      { ...TestToken1, _id: 'range-seed', contractAddress, tokenSerialNumber: '42' },
    ]);
    try {
      const starts = await Promise.all(
        Array.from({ length: 8 }, () => modules.warehousing.reserveTokenSerials(contractAddress, 2, 10)),
      );
      assert.deepStrictEqual(
        starts.sort((a, b) => a - b),
        [43, 45, 47, 49, 51, 53, 55, 57],
      );
    } finally {
      await getTestPlatform().db.collection('token_surrogates').deleteOne({ _id: 'range-seed' });
    }
  });

  test.describe('Query.tokens for admin user', () => {
    test('Return all tokens when no arguments passed', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens {
            tokens {
              _id
              quantity
              status
              tokenSerialNumber
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(tokens.length, 5);
    });

    test('Return tokens with all fields', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens {
            tokens {
              _id
              quantity
              status
              isInvalidateable
              tokenSerialNumber
              invalidatedDate
              accessKey
              product {
                _id
              }
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(tokens.length, 5);
      assert.ok(tokens.every((t) => typeof t._id === 'string'));
      assert.ok(tokens.every((t) => typeof t.quantity === 'number'));
      assert.ok(tokens.every((t) => typeof t.status === 'string'));
    });

    test('Return tokens with limit', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens($limit: Int) {
            tokens(limit: $limit) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          limit: 2,
        },
      });
      assert.strictEqual(tokens.length, 2);
    });

    test('Return tokens with offset', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens($offset: Int) {
            tokens(offset: $offset) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          offset: 2,
        },
      });
      assert.strictEqual(tokens.length, 3);
    });

    test('Return tokens with limit and offset', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens($limit: Int, $offset: Int) {
            tokens(limit: $limit, offset: $offset) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          limit: 1,
          offset: 1,
        },
      });
      assert.strictEqual(tokens.length, 1);
    });

    test('Return tokens filtered by queryString', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens($queryString: String) {
            tokens(queryString: $queryString) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          queryString: 'TOKEN001',
        },
      });
      assert.strictEqual(tokens.length, 1);
      assert.strictEqual(tokens[0]._id, TestToken1._id);
    });

    test('Return empty array when no matching queryString found', async () => {
      const {
        data: { tokens },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Tokens($queryString: String) {
            tokens(queryString: $queryString) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          queryString: 'wrong',
        },
      });
      assert.strictEqual(tokens.length, 0);
    });
  });

  test.describe('Query.tokens for normal user', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query Tokens($queryString: String) {
            tokens(queryString: $queryString) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          queryString: 'TOKEN003',
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.tokens for anonymous user', () => {
    test('Return error when accessing tokens', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query Tokens {
            tokens {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.token for admin user', () => {
    test('Return single token by ID', async () => {
      const {
        data: { token },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              quantity
              status
              tokenSerialNumber
              accessKey
              product {
                _id
              }
            }
          }
        `,
        variables: {
          tokenId: TestToken1._id,
        },
      });
      assert.strictEqual(token._id, TestToken1._id);
      assert.strictEqual(token.tokenSerialNumber, TestToken1.tokenSerialNumber);
      assert.strictEqual(token.quantity, TestToken1.quantity);
    });

    test('Return null for non-existing token ID', async () => {
      const {
        data: { token },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          tokenId: 'non-existing-id',
        },
      });
      assert.strictEqual(token, null);
    });
  });

  test.describe('Query.token for normal user', () => {
    test('Return token if user owns it', async () => {
      const {
        data: { token },
      } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              tokenSerialNumber
              quantity
            }
          }
        `,
        variables: {
          tokenId: TestToken3._id,
        },
      });
      assert.strictEqual(token._id, TestToken3._id);
    });

    test('Return null if token belongs to another user', async () => {
      const {
        data: { token },
      } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          tokenId: TestToken1._id,
        },
      });
      assert.strictEqual(token, null);
    });
  });

  test.describe('Query.token for anonymous user', () => {
    test('Return error when accessing token', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              tokenSerialNumber
            }
          }
        `,
        variables: {
          tokenId: TestToken1._id,
        },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.tokensCount for admin user', () => {
    test('Return count of all tokens when no arguments passed', async () => {
      const {
        data: { tokensCount },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query {
            tokensCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(tokensCount, 5);
    });

    test('Return count of tokens filtered by queryString', async () => {
      const {
        data: { tokensCount },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query TokensCount($queryString: String) {
            tokensCount(queryString: $queryString)
          }
        `,
        variables: {
          queryString: 'TOKEN001',
        },
      });
      assert.strictEqual(tokensCount, 1);
    });

    test('Return 0 for non-matching queryString', async () => {
      const {
        data: { tokensCount },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query TokensCount($queryString: String) {
            tokensCount(queryString: $queryString)
          }
        `,
        variables: {
          queryString: 'wrong',
        },
      });
      assert.strictEqual(tokensCount, 0);
    });
  });

  test.describe('Query.tokensCount for normal user', () => {
    test('Return NoPermissionError', async () => {
      const { errors } = await graphqlFetchAsNormalUser({
        query: /* GraphQL */ `
          query {
            tokensCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Query.tokensCount for anonymous user', () => {
    test('Return error when accessing tokensCount', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query {
            tokensCount
          }
        `,
        variables: {},
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('A token exported to a wallet', () => {
    // updateTokenOwnership($unset: { userId }) leaves no userId field at all, which an
    // anonymous request matched when ownership was compared without a subject.
    const exportedTokenId = 'token-exported-to-a-wallet';

    test.before(async () => {
      const [db] = await setupDatabase();
      await db.collection('token_surrogates').insertOne({
        ...TestToken1,
        _id: exportedTokenId,
        tokenSerialNumber: 'TOKEN-EXPORTED',
        walletAddress: '0xrecipientwallet',
        invalidatedDate: null,
      });
      await db
        .collection('token_surrogates')
        .updateOne({ _id: exportedTokenId }, { $unset: { userId: 1 } });
    });

    test('is not readable by an anonymous user', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              accessKey
            }
          }
        `,
        variables: { tokenId: exportedTokenId },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });

    test('is not invalidateable by an anonymous user', async () => {
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: /* GraphQL */ `
          mutation InvalidateToken($tokenId: ID!) {
            invalidateToken(tokenId: $tokenId) {
              _id
            }
          }
        `,
        variables: { tokenId: exportedTokenId },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });

    test('is still readable by an admin', async () => {
      const { data, errors } = await graphqlFetch({
        query: /* GraphQL */ `
          query Token($tokenId: ID!) {
            token(tokenId: $tokenId) {
              _id
              walletAddress
            }
          }
        `,
        variables: { tokenId: exportedTokenId },
      });
      assert.strictEqual(errors, undefined, JSON.stringify(errors));
      assert.strictEqual(data.token._id, exportedTokenId);
    });
  });

  test.describe('A token exported by an external worker', () => {
    const tokenId = 'token-exported-by-a-worker';
    const recipientWalletAddress = '0xexportrecipient';

    const updateTokenOwnership = (fetch, variables) =>
      fetch({
        query: /* GraphQL */ `
          mutation UpdateTokenOwnership($tokenId: ID!, $walletAddress: String, $userId: ID) {
            updateTokenOwnership(tokenId: $tokenId, walletAddress: $walletAddress, userId: $userId) {
              _id
              walletAddress
              user {
                _id
              }
            }
          }
        `,
        variables,
      });

    test.before(async () => {
      await getTestPlatform()
        .db.collection('token_surrogates')
        .insertOne({ ...TestToken3, _id: tokenId, tokenSerialNumber: 'TOKEN-EXPORTED-BY-A-WORKER' });
    });

    test.after(async () => {
      const { db } = getTestPlatform();
      await db.collection('token_surrogates').deleteOne({ _id: tokenId });
      await db.collection('work_queue').deleteMany({ type: 'EXPORT_TOKEN' });
    });

    test('moves to the wallet the worker sets before finishing the work', async () => {
      const exported = await graphqlFetch({
        query: /* GraphQL */ `
          mutation ExportToken($tokenId: ID!, $recipientWalletAddress: String!) {
            exportToken(tokenId: $tokenId, recipientWalletAddress: $recipientWalletAddress) {
              _id
            }
          }
        `,
        variables: { tokenId, recipientWalletAddress },
      });
      assert.strictEqual(exported.errors, undefined, JSON.stringify(exported.errors));

      const {
        data: { allocateWork: work },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          mutation AllocateWork {
            allocateWork(types: [EXPORT_TOKEN], worker: "minter") {
              _id
              input
            }
          }
        `,
      });
      assert.strictEqual(work.input.token._id, tokenId);
      assert.strictEqual(work.input.recipientWalletAddress, recipientWalletAddress);

      const { data, errors } = await updateTokenOwnership(graphqlFetch, {
        tokenId: work.input.token._id,
        walletAddress: work.input.recipientWalletAddress,
      });
      assert.strictEqual(errors, undefined, JSON.stringify(errors));
      assert.deepStrictEqual(data.updateTokenOwnership, {
        _id: tokenId,
        walletAddress: recipientWalletAddress,
        user: null,
      });

      const finished = await graphqlFetch({
        query: /* GraphQL */ `
          mutation FinishWork($workId: ID!) {
            finishWork(workId: $workId, success: true, worker: "minter") {
              status
            }
          }
        `,
        variables: { workId: work._id },
      });
      assert.strictEqual(finished.data?.finishWork.status, 'SUCCESS', JSON.stringify(finished.errors));
    });

    test('needs exactly one new owner', async () => {
      const withoutOwner = await updateTokenOwnership(graphqlFetch, { tokenId });
      assert.strictEqual(withoutOwner.errors?.[0]?.extensions?.code, 'InvalidIdError');
      const withTwoOwners = await updateTokenOwnership(graphqlFetch, {
        tokenId,
        walletAddress: recipientWalletAddress,
        userId: 'user',
      });
      assert.strictEqual(withTwoOwners.errors?.[0]?.extensions?.code, 'InvalidIdError');
      const withUnknownUser = await updateTokenOwnership(graphqlFetch, { tokenId, userId: 'unknown' });
      assert.strictEqual(withUnknownUser.errors?.[0]?.extensions?.code, 'UserNotFoundError');
    });

    test('is not open to the owner of a token', async () => {
      const { errors } = await updateTokenOwnership(graphqlFetchAsNormalUser, {
        tokenId: TestToken3._id,
        walletAddress: '0xownwallet',
      });
      assert.strictEqual(errors?.[0]?.extensions?.code, 'NoPermissionError');
    });
  });

  test.describe('Token access keys', () => {
    const configuredSecret = process.env.UNCHAINED_SECRET;
    const tokenQuery = /* GraphQL */ `
      query Token($tokenId: ID!) {
        token(tokenId: $tokenId) {
          _id
        }
      }
    `;

    test.afterEach(() => {
      if (configuredSecret === undefined) delete process.env.UNCHAINED_SECRET;
      else process.env.UNCHAINED_SECRET = configuredSecret;
    });

    test('open the token for an anonymous user', async () => {
      const {
        data: {
          token: { accessKey },
        },
      } = await graphqlFetch({
        query: /* GraphQL */ `
          query TokenAccessKey($tokenId: ID!) {
            token(tokenId: $tokenId) {
              accessKey
            }
          }
        `,
        variables: { tokenId: TestToken3._id },
      });
      const { data, errors } = await graphqlFetchAsAnonymousUser({
        query: tokenQuery,
        variables: { tokenId: TestToken3._id },
        headers: { 'x-token-accesskey': accessKey },
      });
      assert.strictEqual(errors, undefined, JSON.stringify(errors));
      assert.strictEqual(data.token._id, TestToken3._id);
    });

    test('built without UNCHAINED_SECRET open nothing', async () => {
      delete process.env.UNCHAINED_SECRET;
      const { data, errors } = await graphqlFetchAsAnonymousUser({
        query: tokenQuery,
        variables: { tokenId: TestToken3._id },
        headers: {
          'x-token-accesskey': createHash('sha256')
            .update(TestToken3._id + TestToken3.walletAddress)
            .digest('hex'),
        },
      });
      assert.strictEqual(data.token, null);
      assert.ok(errors?.length);
    });

    test('a request without a key gets NoPermissionError without UNCHAINED_SECRET', async () => {
      delete process.env.UNCHAINED_SECRET;
      const { errors } = await graphqlFetchAsAnonymousUser({
        query: tokenQuery,
        variables: { tokenId: TestToken3._id },
      });
      assert.strictEqual(errors[0]?.extensions?.code, 'NoPermissionError');
    });
  });
});
