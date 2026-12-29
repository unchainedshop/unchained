import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { MessagingDirector } from '@unchainedshop/core';
import {
  RendererTypes,
  TicketingMessageTypes,
  registerTicketingTemplates,
} from '@unchainedshop/ticketing';
import { registerRenderer } from '@unchainedshop/ticketing/lib/template-registry.js';
import {
  setupDatabase,
  createLoggedInGraphqlFetch,
  getServerBaseUrl,
  runWorkToCompletion,
  waitForBackgroundWork,
} from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import seedTicketing, { GATE_TOKEN, TheaterEventId, buyTickets } from './seeds/ticketing.js';

const PASS_TYPE = 'pass.shop.unchained.test';

// The shared test platform registers ticketing without renderers; these tests register stubs in
// the renderer registry the platform reads from and remove them again.
const withRenderers = async (renderers: Record<string, any>, run: () => Promise<void>) => {
  for (const [type, renderer] of Object.entries(renderers)) registerRenderer(type as any, renderer);
  try {
    await run();
  } finally {
    for (const type of Object.keys(renderers)) registerRenderer(type as any, null);
  }
};

test.describe('Ticketing: routes', () => {
  let db;
  let userFetch;
  let orderId: string;
  let magicKey: string;
  let ticket;
  let secondTicket;
  let baseUrl: string;

  test.before(async () => {
    [db] = await setupDatabase();
    await seedTicketing(db);
    baseUrl = getServerBaseUrl();
    userFetch = createLoggedInGraphqlFetch(USER_TOKEN);
    const { order, tickets } = await buyTickets(userFetch, {
      orderNumber: 'routes-order',
      positions: [{ productId: TheaterEventId, quantity: 2 }],
      attendees: ['Ada Lovelace', 'Alan Turing'],
    });
    orderId = order._id;
    [ticket, secondTicket] = tickets;
    const { data, errors } = await userFetch({
      query: /* GraphQL */ `
        query MagicKey($orderId: ID!) {
          order(orderId: $orderId) {
            magicKey
          }
        }
      `,
      variables: { orderId },
    });
    assert.ifError(errors?.[0]);
    magicKey = data.order.magicKey;
  });

  test.describe('print tickets', () => {
    const printUrl = (params: Record<string, string>) =>
      `${baseUrl}/rest/print_tickets?${new URLSearchParams(params)}`;

    test('refuses requests without a valid otp or session', async () => {
      assert.equal((await fetch(`${baseUrl}/rest/print_tickets`)).status, 403);
      assert.equal((await fetch(printUrl({ orderId }))).status, 403);
      assert.equal((await fetch(printUrl({ orderId, otp: 'f'.repeat(64) }))).status, 403);
      // Other users' sessions do not open the order
      const gate = await fetch(printUrl({ orderId }), { headers: { authorization: GATE_TOKEN } });
      assert.equal(gate.status, 403);
    });

    test('answers 404 without a PDF renderer', async () => {
      const response = await fetch(printUrl({ orderId, otp: magicKey }));
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), { error: 'Ticket PDF not configured' });
    });

    test('renders the PDF for the otp, the owner and the ticketsPdfUrl link', async () => {
      const calls: { orderId: string; variant?: string }[] = [];
      const renderOrderPDF = async ({ tokens, ...params }) => {
        assert.deepEqual(tokens.map((token) => token._id).sort(), [ticket._id, secondTicket._id].sort());
        calls.push(params);
        return Readable.from([`%PDF-1.4 ${params.orderId}`]);
      };
      await withRenderers({ [RendererTypes.ORDER_PDF]: renderOrderPDF }, async () => {
        const withOtp = await fetch(printUrl({ orderId, otp: magicKey, variant: 'receipt' }));
        assert.equal(withOtp.status, 200);
        assert.equal(withOtp.headers.get('content-type'), 'application/pdf');
        assert.match(withOtp.headers.get('cache-control'), /no-store/);
        assert.equal(await withOtp.text(), `%PDF-1.4 ${orderId}`);
        assert.deepEqual(calls[0], { orderId, variant: 'receipt' });

        const owner = await fetch(printUrl({ orderId }), { headers: { authorization: USER_TOKEN } });
        assert.equal(owner.status, 200);

        const { data } = await userFetch({
          query: /* GraphQL */ `
            query PdfLink($orderId: ID!) {
              order(orderId: $orderId) {
                ticketsPdfUrl
              }
            }
          `,
          variables: { orderId },
        });
        const link = await fetch(data.order.ticketsPdfUrl);
        assert.equal(link.status, 200);
        assert.equal(await link.text(), `%PDF-1.4 ${orderId}`);
        assert.deepEqual(calls, [
          { orderId, variant: 'receipt' },
          { orderId, variant: undefined },
        ]);
      });
    });
  });

  test.describe('Google Wallet', () => {
    const googleUrl = (tokenId: string, hash: string) =>
      `${baseUrl}/rest/google-wallet/download/${tokenId}?hash=${hash}`;

    test('checks the token and its access key, 404 without a renderer', async () => {
      const unknown = await fetch(googleUrl('unknown-token', 'x'));
      assert.equal(unknown.status, 404);
      assert.deepEqual(await unknown.json(), { error: 'Token not found' });

      assert.equal((await fetch(googleUrl(ticket._id, 'wrong'))).status, 403);

      const withoutRenderer = await fetch(googleUrl(ticket._id, ticket.accessKey));
      assert.equal(withoutRenderer.status, 404);
      assert.deepEqual(await withoutRenderer.json(), { error: 'Google Wallet not configured' });
    });

    test('redirects to the save link of the renderer, rendered once while the ticket is unchanged', async () => {
      const rendered: string[] = [];
      const createGoogleWalletPass = async (token) => {
        rendered.push(token._id);
        return { asURL: async () => `https://pay.google.com/gp/v/save/${token._id}` };
      };
      await withRenderers({ [RendererTypes.GOOGLE_WALLET]: createGoogleWalletPass }, async () => {
        for (let download = 0; download < 2; download += 1) {
          const response = await fetch(googleUrl(ticket._id, ticket.accessKey), { redirect: 'manual' });
          assert.equal(response.status, 302);
          assert.equal(
            response.headers.get('location'),
            `https://pay.google.com/gp/v/save/${ticket._id}`,
          );
        }
        assert.deepEqual(rendered, [ticket._id]);
      });
      await withRenderers({ [RendererTypes.GOOGLE_WALLET]: async () => null }, async () => {
        const response = await fetch(googleUrl(secondTicket._id, secondTicket.accessKey), {
          redirect: 'manual',
        });
        assert.equal(response.status, 404);
      });
    });
  });

  const renderedApplePasses: string[] = [];
  const passSerialOf = (token, ownershipVersion = 0) =>
    ownershipVersion ? `${token._id}-${ownershipVersion}` : token._id;
  const createAppleWalletPass = async (token) => {
    renderedApplePasses.push(token._id);
    const status = token.invalidatedDate ? 'redeemed' : 'valid';
    return {
      serialNumber: passSerialOf(token, token.ownershipVersion),
      passTypeIdentifier: PASS_TYPE,
      asBuffer: async () => Buffer.from(`pkpass ${token._id} ${status}`),
      asURL: async () => `${baseUrl}/rest/apple-wallet/download/${token._id}.pkpass`,
    };
  };
  const downloadApplePass = (token) =>
    fetch(`${baseUrl}/rest/apple-wallet/download/${token._id}.pkpass?hash=${token.accessKey}`);

  test('Apple Wallet: download and the PassKit web service under the default path', async () => {
    await withRenderers({ [RendererTypes.APPLE_WALLET]: createAppleWalletPass }, async () => {
      const wrongHash = await fetch(`${baseUrl}/rest/apple-wallet/download/${ticket._id}.pkpass?hash=x`);
      assert.equal(wrongHash.status, 403);

      const download = await downloadApplePass(ticket);
      assert.equal(download.status, 200);
      assert.equal(download.headers.get('content-type'), 'application/vnd.apple.pkpass');
      assert.equal(await download.text(), `pkpass ${ticket._id} valid`);
      assert.equal(await (await downloadApplePass(ticket)).text(), `pkpass ${ticket._id} valid`);
      assert.deepEqual(renderedApplePasses, [ticket._id]);

      const webService = `${baseUrl}/rest/apple-wallet/v1`;
      const registration = `${webService}/devices/device-1/registrations/${PASS_TYPE}/${passSerialOf(ticket)}`;
      const authorization = `ApplePass ${ticket.accessKey}`;
      const register = (headers: Record<string, string>) =>
        fetch(registration, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...headers },
          body: JSON.stringify({ pushToken: 'push-token-1' }),
        });

      assert.equal((await register({ authorization: 'ApplePass wrong' })).status, 401);
      assert.equal((await register({ authorization: `ApplePass ${ticket._id}` })).status, 401);
      assert.equal((await register({ authorization })).status, 201);
      assert.equal((await register({ authorization })).status, 200);

      const updatable = await fetch(`${webService}/devices/device-1/registrations/${PASS_TYPE}`);
      assert.equal(updatable.status, 200);
      assert.deepEqual((await updatable.json()).serialNumbers, [passSerialOf(ticket)]);

      const latest = await fetch(`${webService}/passes/${PASS_TYPE}/${passSerialOf(ticket)}`, {
        headers: { authorization },
      });
      assert.equal(latest.status, 200);
      assert.equal(await latest.text(), `pkpass ${ticket._id} valid`);
      assert.deepEqual(renderedApplePasses, [ticket._id]);
      const notModified = await fetch(`${webService}/passes/${PASS_TYPE}/${passSerialOf(ticket)}`, {
        headers: { authorization, 'if-modified-since': new Date(Date.now() + 60000).toUTCString() },
      });
      assert.equal(notModified.status, 304);

      const unregister = await fetch(registration, { method: 'DELETE', headers: { authorization } });
      assert.equal(unregister.status, 200);
      const noneLeft = await fetch(`${webService}/devices/device-1/registrations/${PASS_TYPE}`);
      assert.equal(noneLeft.status, 204);

      const log = await fetch(`${webService}/log`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ logs: ['device log line'] }),
      });
      assert.equal(log.status, 200);

      const giveTicketTo = async (userId: string) => {
        const { errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
          query: /* GraphQL */ `
            mutation GiveTicket($tokenId: ID!, $userId: ID!) {
              updateTokenOwnership(tokenId: $tokenId, userId: $userId) {
                _id
              }
            }
          `,
          variables: { tokenId: ticket._id, userId },
        });
        assert.ifError(errors?.[0]);
      };
      assert.equal((await register({ authorization })).status, 201);
      await giveTicketTo('admin');
      const givenAway = await fetch(`${webService}/passes/${PASS_TYPE}/${passSerialOf(ticket)}`, {
        headers: { authorization },
      });
      assert.equal(givenAway.status, 401);
      assert.equal((await register({ authorization })).status, 401);
      const readOrder = () =>
        userFetch({
          query: /* GraphQL */ `
            query TicketsAfterTransfer($orderId: ID!) {
              order(orderId: $orderId) {
                items {
                  quantity
                  tokens {
                    _id
                    accessKey
                  }
                }
              }
            }
          `,
          variables: { orderId },
        });
      const after = await readOrder();
      assert.ifError(after.errors?.[0]);
      assert.equal(after.data.order.items[0].quantity, 2);
      assert.deepEqual(
        after.data.order.items[0].tokens.map(({ _id }) => _id),
        [secondTicket._id],
      );
      const readAllTickets = (fields: string) =>
        userFetch({
          query: /* GraphQL */ `
            query AllTickets($orderId: ID!) {
              order(orderId: $orderId) {
                items {
                  tokens(includeTransferred: true) {
                    ${fields}
                  }
                }
              }
            }
          `,
          variables: { orderId },
        });
      const all = await readAllTickets('_id');
      assert.ifError(all.errors?.[0]);
      assert.deepEqual(
        all.data.order.items[0].tokens.map(({ _id }) => _id).sort(),
        [ticket._id, secondTicket._id].sort(),
      );
      assert.equal(
        (await readAllTickets('accessKey')).errors?.[0]?.extensions?.code,
        'NoPermissionError',
      );
      await withRenderers(
        {
          [RendererTypes.ORDER_PDF]: async ({ tokens }) =>
            Readable.from([tokens.map(({ _id }) => _id).join(',')]),
        },
        async () => {
          const pdf = await fetch(`${baseUrl}/rest/print_tickets?orderId=${orderId}&otp=${magicKey}`);
          assert.equal(await pdf.text(), secondTicket._id);
        },
      );
      await giveTicketTo('user');
      assert.equal((await downloadApplePass(ticket)).status, 403);
      const returned = (await readOrder()).data.order.items[0].tokens.find(
        ({ _id }) => _id === ticket._id,
      );
      assert.equal((await downloadApplePass(returned)).status, 200);
      assert.equal(
        (await fetch(`${webService}/devices/device-1/registrations/${PASS_TYPE}`)).status,
        204,
      );
      const returnedAuthorization = `ApplePass ${returned.accessKey}`;
      assert.equal((await register({ authorization: returnedAuthorization })).status, 404);
      const returnedPass = await fetch(`${webService}/passes/${PASS_TYPE}/${passSerialOf(ticket, 2)}`, {
        headers: { authorization: returnedAuthorization },
      });
      assert.equal(returnedPass.status, 200);
    });
  });

  test('Google Wallet: the reconcile expires the object the ticket had before it changed hands', async () => {
    const rendered: string[] = [];
    const createGoogleWalletPass = async (token, _context, { replacedPassSerialNumber }) => {
      rendered.push(`${token._id} replaces ${replacedPassSerialNumber}`);
      return `https://pay.google.com/gp/v/save/${token._id}`;
    };
    await withRenderers({ [RendererTypes.GOOGLE_WALLET]: createGoogleWalletPass }, async () => {
      const reconcile = () =>
        runWorkToCompletion(createLoggedInGraphqlFetch(ADMIN_TOKEN), 'REFRESH_WALLET_PASSES', {});
      assert.equal(await reconcile(), 'SUCCESS');
      assert.equal(await reconcile(), 'SUCCESS');
      assert.deepEqual(rendered, [`${ticket._id} replaces ${passSerialOf(ticket)}`]);
    });
  });

  test('Apple Wallet: a redeemed ticket is announced to its devices, which fetch it rendered once', async () => {
    await withRenderers({ [RendererTypes.APPLE_WALLET]: createAppleWalletPass }, async () => {
      renderedApplePasses.length = 0;
      const webService = `${baseUrl}/rest/apple-wallet/v1`;
      const authorization = `ApplePass ${secondTicket.accessKey}`;
      const latestPass = `${webService}/passes/${PASS_TYPE}/${passSerialOf(secondTicket)}`;
      const updatablePasses = `${webService}/devices/device-2/registrations/${PASS_TYPE}`;
      assert.equal((await downloadApplePass(secondTicket)).status, 200);
      const registered = await fetch(`${updatablePasses}/${passSerialOf(secondTicket)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization },
        body: JSON.stringify({ pushToken: 'push-token-2' }),
      });
      assert.equal(registered.status, 201);
      const { lastUpdated } = await (await fetch(updatablePasses)).json();
      const saved = await fetch(latestPass, { headers: { authorization } });
      const savedAt = saved.headers.get('last-modified');
      assert.equal(await saved.text(), `pkpass ${secondTicket._id} valid`);

      const { errors } = await createLoggedInGraphqlFetch(GATE_TOKEN)({
        query: /* GraphQL */ `
          mutation ScanTicket($tokenId: ID!) {
            scanTicket(tokenId: $tokenId) {
              _id
            }
          }
        `,
        variables: { tokenId: secondTicket._id },
      });
      assert.ifError(errors?.[0]);
      await waitForBackgroundWork();

      const updated = await fetch(`${updatablePasses}?passesUpdatedSince=${lastUpdated}`);
      assert.deepEqual((await updated.json()).serialNumbers, [passSerialOf(secondTicket)]);
      const redeemed = await fetch(latestPass, {
        headers: { authorization, 'if-modified-since': savedAt },
      });
      assert.equal(redeemed.status, 200);
      assert.equal(await redeemed.text(), `pkpass ${secondTicket._id} redeemed`);
      const unchanged = await fetch(latestPass, {
        headers: { authorization, 'if-modified-since': redeemed.headers.get('last-modified') },
      });
      assert.equal(unchanged.status, 304);
      assert.deepEqual(renderedApplePasses, [secondTicket._id, secondTicket._id]);
      assert.equal(
        await db.collection('work_queue').countDocuments({
          type: 'REFRESH_WALLET_PASSES',
          'input.tokenId': secondTicket._id,
          success: true,
          retryOf: { $exists: false },
        }),
        1,
      );
    });
  });

  test('a project cancellation template wins over the ticketing default', async () => {
    const defaultTemplate = MessagingDirector.getTemplate(TicketingMessageTypes.TICKET_CANCELLED);
    assert.ok(defaultTemplate, 'the ticketing plugin registers its default template');
    const rendered: Record<string, any>[] = [];
    const projectTemplate = async (input) => {
      rendered.push(input);
      return [];
    };
    MessagingDirector.registerTemplate(TicketingMessageTypes.TICKET_CANCELLED, projectTemplate);
    try {
      // Registering the ticketing defaults again (another plugin instance, a later boot step)
      // keeps the project template
      registerTicketingTemplates();
      assert.equal(
        MessagingDirector.getTemplate(TicketingMessageTypes.TICKET_CANCELLED),
        projectTemplate,
      );

      const { errors } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
        query: /* GraphQL */ `
          mutation CancelTicket($tokenId: ID!) {
            cancelTicket(tokenId: $tokenId) {
              _id
            }
          }
        `,
        variables: { tokenId: ticket._id },
      });
      assert.ifError(errors?.[0]);

      // The MESSAGE work is processed by the worker of the test platform
      for (let attempt = 0; attempt < 50 && !rendered.length; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.equal(rendered.length, 1);
      assert.equal(rendered[0].tokenId, ticket._id);
      assert.equal(rendered[0].userId, 'user');
    } finally {
      MessagingDirector.registerTemplate(TicketingMessageTypes.TICKET_CANCELLED, defaultTemplate);
    }
  });
});
