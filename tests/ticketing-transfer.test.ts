import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLoggedInGraphqlFetch, setupDatabase } from './helpers.js';
import { getTestPlatform } from './setup.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import seedTicketing, {
  buyTickets,
  ConcertEventId,
  TheaterEventId,
  GATE_TOKEN,
} from './seeds/ticketing.js';

test.describe('Ticket transfers', () => {
  let buyer, admin;
  const gift = (fetch, tokenId, userId) =>
    fetch({
      query: /* GraphQL */ `
        mutation Gift($tokenId: ID!, $userId: ID!) {
          transferToken(tokenId: $tokenId, userId: $userId)
        }
      `,
      variables: { tokenId, userId },
    });
  const buy = (orderNumber, productId = TheaterEventId) =>
    buyTickets(buyer, {
      orderNumber,
      positions: [{ productId, quantity: 1 }],
      attendees: ['Original'],
    });

  test.before(async () => {
    const [db] = await setupDatabase();
    await seedTicketing(db);
    buyer = createLoggedInGraphqlFetch(USER_TOKEN);
    admin = createLoggedInGraphqlFetch(ADMIN_TOKEN);
  });

  test('a gift moves admission and personalization to the recipient', async () => {
    const {
      tickets: [ticket],
    } = await buy('ticket-transfer');
    const result = await gift(buyer, ticket._id, 'admin');
    assert.ifError(result.errors?.[0]);
    assert.equal(result.data.transferToken, true);
    const read = (fetch) =>
      fetch({
        query: /* GraphQL */ `
          query Holder($tokenId: ID!) {
            token(tokenId: $tokenId) {
              attendeeName
              accessKey
            }
          }
        `,
        variables: { tokenId: ticket._id },
      });
    assert.equal((await read(buyer)).errors?.[0]?.extensions?.code, 'NoPermissionError');
    assert.equal(
      (await gift(buyer, ticket._id, 'gate-staff')).errors?.[0]?.extensions?.code,
      'NoPermissionError',
    );
    const recipient = await read(admin);
    assert.equal(recipient.data.token.attendeeName, 'Guest admin');
    assert.notEqual(recipient.data.token.accessKey, ticket.accessKey);
    const scan = await createLoggedInGraphqlFetch(GATE_TOKEN)({
      query: /* GraphQL */ `
        mutation OldPass($tokenId: ID!, $accessKey: String!) {
          scanTicket(tokenId: $tokenId, accessKey: $accessKey) {
            _id
          }
        }
      `,
      variables: { tokenId: ticket._id, accessKey: ticket.accessKey },
    });
    assert.equal(scan.errors?.[0]?.extensions?.code, 'TicketAccessKeyInvalidError');
  });

  test('two simultaneous gifts have exactly one winner', async () => {
    const {
      tickets: [ticket],
    } = await buy('ticket-transfer-race');
    const recipients = ['admin', 'gate-staff'];
    const results = await Promise.all(recipients.map((id) => gift(buyer, ticket._id, id)));
    assert.equal(results.filter((result) => result.data?.transferToken).length, 1);
    const winner = recipients[results.findIndex((result) => result.data?.transferToken)];
    const { modules } = getTestPlatform().unchainedAPI;
    const current = await modules.warehousing.findToken({ tokenId: ticket._id });
    assert.equal(current.userId, winner);
    assert.equal(current.ownershipVersion, 1);
    assert.equal(current.meta.attendeeName, `Guest ${winner}`);
  });

  test('the issuer can refuse a transfer and the customer cannot use the worker mutation', async () => {
    const {
      tickets: [ticket],
    } = await buy('ticket-not-transferable', ConcertEventId);
    assert.equal(
      (await gift(buyer, ticket._id, 'admin')).errors?.[0]?.extensions?.code,
      'TokenWrongStatusError',
    );
    const worker = await buyer({
      query: /* GraphQL */ `
        mutation ForceOwner($tokenId: ID!) {
          updateTokenOwnership(tokenId: $tokenId, userId: "admin") {
            _id
          }
        }
      `,
      variables: { tokenId: ticket._id },
    });
    assert.equal(worker.errors?.[0]?.extensions?.code, 'NoPermissionError');
  });

  test('a gift racing a wallet export commits just one of them', async () => {
    const {
      tickets: [ticket],
    } = await buy('ticket-export-race');
    const tokenId = ticket._id;
    const [giftResult, exportResult] = await Promise.all([
      gift(buyer, tokenId, 'admin'),
      buyer({
        query: /* GraphQL */ `
          mutation Export($tokenId: ID!) {
            exportToken(tokenId: $tokenId, recipientWalletAddress: "wallet") {
              _id
            }
          }
        `,
        variables: { tokenId },
      }),
    ]);
    const { db, unchainedAPI } = getTestPlatform();
    const work = db.collection('work_queue');
    const filter = { type: 'EXPORT_TOKEN', 'input.token._id': tokenId };
    try {
      const given = Boolean(giftResult.data?.transferToken);
      assert.equal(Boolean(exportResult.data?.exportToken), !given);
      assert.equal(await work.countDocuments(filter), given ? 0 : 1);
      const stored = await unchainedAPI.modules.warehousing.findToken({ tokenId });
      assert.equal(stored.userId, given ? 'admin' : 'user');
    } finally {
      await work.deleteMany(filter);
    }
  });

  test('a pending export and an already redeemed ticket cannot move', async () => {
    const {
      tickets: [ticket],
    } = await buy('ticket-exporting');
    const { modules } = getTestPlatform().unchainedAPI;
    const token = await modules.warehousing.findToken({ tokenId: ticket._id });
    const work = await modules.worker.addWork({ type: 'EXPORT_TOKEN', input: { token } });
    try {
      assert.equal(
        (await gift(buyer, ticket._id, 'admin')).errors?.[0]?.extensions?.code,
        'TokenWrongStatusError',
      );
    } finally {
      await getTestPlatform().db.collection('work_queue').deleteOne({ _id: work._id });
    }
    await modules.warehousing.invalidateToken(ticket._id);
    assert.equal(
      (await gift(buyer, ticket._id, 'admin')).errors?.[0]?.extensions?.code,
      'TokenWrongStatusError',
    );
  });
});
