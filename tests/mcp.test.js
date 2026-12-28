import assert from 'node:assert';
import test from 'node:test';
import { setupDatabase, disconnect, getServerBaseUrl, createLoggedInGraphqlFetch } from './helpers.js';
import { ADMIN_TOKEN, USER_TOKEN } from './seeds/users.js';
import { JpegMedia, ProxyProduct, SimpleProduct } from './seeds/products.js';
import { AssortmentProduct } from './seeds/assortments.js';
import { MultiChoiceFilter } from './seeds/filters.js';
import { ConfirmedOrder, ConfirmedOrderPosition } from './seeds/orders.js';

let baseUrl;
let db;

const mcpFetch = async (body, { token, method = 'POST', headers = {} } = {}) =>
  fetch(`${baseUrl}/mcp`, {
    method,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: token } : {}),
      ...headers,
    },
    ...(method === 'POST' && body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

// POST answers arrive as application/json or as an SSE stream depending on negotiation —
// parse either and return the last JSON-RPC message.
const parseMcpResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  if (contentType.includes('text/event-stream')) {
    const dataLines = text.split('\n').filter((line) => line.startsWith('data:'));
    return JSON.parse(dataLines[dataLines.length - 1].slice(5));
  }
  return text ? JSON.parse(text) : null;
};

const rpc = (method, params = {}, id = 1) => ({ jsonrpc: '2.0', id, method, params });

const callTool = async (name, action, args) => {
  const response = await mcpFetch(rpc('tools/call', { name, arguments: { action, ...args } }), {
    token: ADMIN_TOKEN,
  });
  const message = await parseMcpResponse(response);
  return JSON.parse(message.result.content[0].text).data;
};

test.describe('MCP server (stateless, SDK v2)', () => {
  test.before(async () => {
    [db] = await setupDatabase();
    baseUrl = getServerBaseUrl();
  });

  test.after(async () => {
    await disconnect();
  });

  test('rejects unauthenticated requests with 401 and OAuth resource metadata', async () => {
    const response = await mcpFetch(rpc('initialize'));
    assert.strictEqual(response.status, 401);
    assert.match(response.headers.get('www-authenticate') || '', /Bearer realm="Unchained MCP"/);
    const body = await response.json();
    assert.strictEqual(body.error, 'invalid_token');
    assert.match(body.resource_metadata, /\/\.well-known\/oauth-protected-resource$/);
  });

  test('rejects authenticated non-admin users with 403', async () => {
    const response = await mcpFetch(rpc('initialize'), { token: USER_TOKEN });
    assert.strictEqual(response.status, 403);
    const body = await response.json();
    assert.strictEqual(body.error, 'forbidden');
  });

  test('rejects authenticated browser requests from an untrusted Origin', async () => {
    const response = await mcpFetch(rpc('tools/list'), {
      token: ADMIN_TOKEN,
      headers: { origin: 'https://evil.example' },
    });
    assert.strictEqual(response.status, 403);
    const body = await parseMcpResponse(response);
    assert.match(body.error.message, /Invalid Origin/);
  });

  test('answers initialize statelessly without issuing a session id', async () => {
    const response = await mcpFetch(
      rpc('initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'integration-test', version: '1.0.0' },
      }),
      { token: ADMIN_TOKEN },
    );
    assert.strictEqual(response.status, 200);
    assert.strictEqual(response.headers.get('mcp-session-id'), null);
    const message = await parseMcpResponse(response);
    assert.strictEqual(message.result.serverInfo.name, 'Unchained MCP Server');
  });

  test('lists the 9 management tools without requiring a prior initialize', async () => {
    const response = await mcpFetch(rpc('tools/list'), { token: ADMIN_TOKEN });
    assert.strictEqual(response.status, 200);
    const message = await parseMcpResponse(response);
    const names = message.result.tools.map((tool) => tool.name).sort();
    assert.deepStrictEqual(names, [
      'assortment_management',
      'filter_management',
      'localization_management',
      'order_management',
      'product_management',
      'provider_management',
      'quotation_management',
      'system_management',
      'users_management',
    ]);

    // Schema-conversion tripwire: the action enum and zod `describe()` descriptions must
    // survive the zod-mini -> JSON Schema conversion.
    const filterTool = message.result.tools.find((tool) => tool.name === 'filter_management');
    assert.ok(filterTool.inputSchema.properties.action.enum.length > 0);
    assert.strictEqual(
      filterTool.inputSchema.properties.limit.description,
      'Maximum number of results to return',
    );
    assert.ok(filterTool.description.startsWith('Comprehensive filter management'));

    const usersTool = message.result.tools.find((tool) => tool.name === 'users_management');
    const supportedUserActions = usersTool.inputSchema.properties.action.enum;
    for (const action of supportedUserActions) {
      assert.match(usersTool.description, new RegExp(`\\b${action}\\b`));
    }
    for (const unsupportedAction of ['SET_ROLES', 'SET_PASSWORD', 'GET_CART']) {
      assert.doesNotMatch(usersTool.description, new RegExp(`\\b${unsupportedAction}\\b`));
    }
  });

  test('executes a tool call end-to-end', async () => {
    const response = await mcpFetch(
      rpc('tools/call', { name: 'system_management', arguments: { action: 'SHOP_INFO' } }),
      { token: ADMIN_TOKEN },
    );
    assert.strictEqual(response.status, 200);
    const message = await parseMcpResponse(response);
    assert.notStrictEqual(message.result.isError, true);
    assert.strictEqual(message.result.content[0].type, 'text');
    assert.doesNotThrow(() => JSON.parse(message.result.content[0].text));
  });

  test('flags an unknown action as a tool error', async () => {
    const response = await mcpFetch(
      rpc('tools/call', { name: 'system_management', arguments: { action: 'NOT_A_REAL_ACTION' } }),
      { token: ADMIN_TOKEN },
    );
    assert.strictEqual(response.status, 200);
    const message = await parseMcpResponse(response);
    assert.strictEqual(message.result.isError, true);
  });

  test('MAKE_PROPOSAL passes the quotation context to the quotation adapter', async () => {
    const response = await mcpFetch(
      rpc('tools/call', {
        name: 'quotation_management',
        arguments: {
          action: 'MAKE_PROPOSAL',
          quotationId: 'processing-quotation',
          quotationContext: { price: 4200, isNetPrice: true },
        },
      }),
      { token: ADMIN_TOKEN },
    );
    const message = await parseMcpResponse(response);
    assert.notStrictEqual(message.result.isError, true);

    const quotation = await db.collection('quotations').findOne({ _id: 'processing-quotation' });
    assert.strictEqual(quotation.status, 'PROPOSED');
    assert.strictEqual(quotation.price, 4200);
    assert.strictEqual(quotation.isNetPrice, true);
  });

  test('WORKER_PROCESS_NEXT returns the processed work with the sensitive fields obfuscated', async () => {
    // Assigned to a worker of its own, so the platform's worker does not take it first. Added over
    // GraphQL: the MCP tool schema of WORKER_ADD leaves out `input`.
    const worker = 'mcp-process-next';
    const input = { token: 'plain-token', locale: 'de' };
    const { data: { addWork: added } = {} } = await createLoggedInGraphqlFetch(ADMIN_TOKEN)({
      query: /* GraphQL */ `
        mutation addWork($input: JSON, $worker: String) {
          addWork(type: HEARTBEAT, priority: 1000, input: $input, worker: $worker) {
            _id
          }
        }
      `,
      variables: { input, worker },
    });
    assert.ok(added?._id);

    const { work } = await callTool('system_management', 'WORKER_PROCESS_NEXT', { worker });
    assert.strictEqual(work?._id, added._id);
    assert.strictEqual(work.success, true);
    assert.deepStrictEqual(work.input, { token: '******', locale: 'de' });
    assert.deepStrictEqual(work.result, { token: '******', locale: 'de' });

    // The heartbeat worker got the plain input
    const stored = await db.collection('work_queue').findOne({ _id: added._id });
    assert.deepStrictEqual(stored.result, input);
  });

  test('serves the localization resources', async () => {
    const listResponse = await mcpFetch(rpc('resources/list'), { token: ADMIN_TOKEN });
    const listMessage = await parseMcpResponse(listResponse);
    const uris = listMessage.result.resources.map((resource) => resource.uri).sort();
    assert.deepStrictEqual(uris, [
      'unchained://shop/countries',
      'unchained://shop/currencies',
      'unchained://shop/languages',
    ]);

    const readResponse = await mcpFetch(rpc('resources/read', { uri: 'unchained://shop/languages' }), {
      token: ADMIN_TOKEN,
    });
    const readMessage = await parseMcpResponse(readResponse);
    assert.strictEqual(readMessage.result.contents[0].mimeType, 'application/json');
    assert.ok(JSON.parse(readMessage.result.contents[0].text).baseLanguages.length > 0);
  });

  test('the localization tool answers the decimals of the stored currency amounts', async () => {
    const currencies = db.collection('currencies');
    await currencies.insertMany([
      { _id: 'mcp-token', isoCode: 'MCPTOKEN', isActive: true, decimals: 18, created: new Date() },
      { _id: 'mcp-legacy', isoCode: 'MCPLEGACY', isActive: true, created: new Date() },
    ]);
    try {
      const { currencies: listed } = await callTool('localization_management', 'LIST', {
        localizationType: 'CURRENCY',
        includeInactive: true,
      });
      const { currency } = await callTool('localization_management', 'GET', {
        localizationType: 'CURRENCY',
        entityId: 'mcp-token',
      });
      const decimalsOf = (_id) => listed.find((listedCurrency) => listedCurrency._id === _id).decimals;
      assert.deepStrictEqual(
        [decimalsOf('mcp-token'), decimalsOf('mcp-legacy'), currency.decimals],
        [9, 2, 9],
      );
    } finally {
      await currencies.deleteMany({ _id: { $in: ['mcp-token', 'mcp-legacy'] } });
    }
  });

  test('order lists default to newest first and honor the requested sort and page', async () => {
    const newerOrder = {
      ...ConfirmedOrder,
      _id: 'mcp-newer-order',
      orderNumber: 'MCP-NEWER',
      created: new Date(ConfirmedOrder.created.getTime() + 1000),
    };
    const orders = db.collection('orders');
    await orders.insertOne(newerOrder);
    try {
      for (const [tool, action, scope] of [
        ['order_management', 'LIST', {}],
        ['users_management', 'GET_ORDERS', { userId: ConfirmedOrder.userId }],
      ]) {
        const listIds = async (page) => {
          const result = await callTool(tool, action, {
            ...scope,
            status: ['CONFIRMED'],
            limit: 1,
            ...page,
          });
          return result.orders.map(({ _id }) => _id);
        };
        assert.deepStrictEqual(await listIds({}), [newerOrder._id]);
        assert.deepStrictEqual(await listIds({ offset: 1 }), [ConfirmedOrder._id]);
        assert.deepStrictEqual(await listIds({ sort: [{ key: 'created', value: 'ASC' }] }), [
          ConfirmedOrder._id,
        ]);
        assert.deepStrictEqual(await listIds({ sort: [{ key: 'created', value: 'DESC' }] }), [
          newerOrder._id,
        ]);
      }
    } finally {
      await orders.deleteOne({ _id: newerOrder._id });
    }
  });

  test('order lists filter by payment and delivery provider type', async () => {
    const listIds = async (filter) => {
      const { orders } = await callTool('order_management', 'LIST', {
        status: ['CONFIRMED'],
        ...filter,
      });
      return orders.map(({ _id }) => _id);
    };
    assert.ok((await listIds({ paymentProviderTypes: ['INVOICE'] })).includes(ConfirmedOrder._id));
    assert.ok((await listIds({ deliveryProviderTypes: ['SHIPPING'] })).includes(ConfirmedOrder._id));
    assert.ok(!(await listIds({ deliveryProviderTypes: ['PICKUP'] })).includes(ConfirmedOrder._id));
  });

  test('top products report their revenue per currency', async () => {
    const topSimpleProduct = async () => {
      const { products } = await callTool('order_management', 'TOP_PRODUCTS', {
        from: '2019-01-01T00:00:00Z',
      });
      return products
        .filter(({ productId }) => productId === SimpleProduct._id)
        .map(({ currencyCode, totalSold, totalRevenue }) => ({ currencyCode, totalSold, totalRevenue }))
        .sort((a, b) => String(a.currencyCode).localeCompare(String(b.currencyCode)));
    };
    const before = await topSimpleProduct();
    const order = {
      ...ConfirmedOrder,
      _id: 'mcp-eur-order',
      orderNumber: 'MCP-EUR',
      currencyCode: 'EUR',
    };
    const position = { ...ConfirmedOrderPosition, _id: 'mcp-eur-position', orderId: order._id };
    await db.collection('orders').insertOne(order);
    await db.collection('order_positions').insertOne(position);
    try {
      assert.deepStrictEqual(await topSimpleProduct(), [
        ...before,
        { currencyCode: 'EUR', totalSold: 3, totalRevenue: 30000 },
      ]);
    } finally {
      await db.collection('orders').deleteOne({ _id: order._id });
      await db.collection('order_positions').deleteOne({ _id: position._id });
    }
  });

  test('media, avatar and top customer tools answer download URLs and no credentials', async () => {
    const urls = (media) => media.map(({ file }) => file.url);
    const setAvatar = (avatarId) =>
      db.collection('users').updateOne({ _id: 'user' }, { $set: { avatarId } });
    const getAvatar = () => callTool('users_management', 'GET_AVATAR', { userId: 'user' });
    const topCustomer = async () => {
      const top = await callTool('order_management', 'TOP_CUSTOMERS', { from: '2020-01-01T00:00:00Z' });
      return top.customers.find(({ userId }) => userId === 'user').user;
    };

    const { media } = await callTool('product_management', 'GET_MEDIA', {
      productId: SimpleProduct._id,
    });
    assert.deepStrictEqual(urls(media), [JpegMedia.url]);
    assert.deepStrictEqual((await topCustomer()).avatar, []);
    try {
      await setAvatar(JpegMedia._id);
      assert.deepStrictEqual(urls((await getAvatar()).avatar), [JpegMedia.url]);
      const customer = await topCustomer();
      assert.deepStrictEqual([urls(customer.avatar), customer.services], [[JpegMedia.url], undefined]);
      await setAvatar('missing-file');
      assert.deepStrictEqual((await getAvatar()).avatar, []);
    } finally {
      await setAvatar(null);
    }
  });

  test('product, user and filter actions use the services of their GraphQL counterparts', async () => {
    const { priceRange } = await callTool('product_management', 'SIMULATE_PRICE_RANGE', {
      productId: ProxyProduct._id,
    });
    assert.ok(priceRange.minPrice.amount < priceRange.maxPrice.amount);

    const sibling = { ...AssortmentProduct, _id: 'mcp-sibling', productId: ProxyProduct._id };
    await db.collection('assortment_products').insertOne(sibling);
    const { products } = await callTool('product_management', 'GET_SIBLINGS', {
      productId: SimpleProduct._id,
    });
    await db.collection('assortment_products').deleteOne({ _id: 'mcp-sibling' });
    assert.strictEqual(products.length, 1);
    assert.strictEqual(products[0]._id, ProxyProduct._id);

    await db.collection('users').insertOne({ _id: 'mcp-removed', username: 'mcp-removed', roles: [] });
    await db.collection('bookmarks').insertOne({ userId: 'mcp-removed', productId: SimpleProduct._id });
    await callTool('users_management', 'REMOVE', { userId: 'mcp-removed' });
    assert.strictEqual(await db.collection('bookmarks').countDocuments({ userId: 'mcp-removed' }), 0);

    const filterId = MultiChoiceFilter._id;
    await callTool('filter_management', 'REMOVE', { filterId });
    assert.strictEqual(await db.collection('assortment_filters').countDocuments({ filterId }), 0);
  });

  test('returns 405 for GET (no standalone SSE stream in stateless mode)', async () => {
    const response = await mcpFetch(undefined, {
      token: ADMIN_TOKEN,
      method: 'GET',
      headers: { accept: 'text/event-stream' },
    });
    assert.strictEqual(response.status, 405);
  });

  test('rejects malformed JSON bodies with a 4xx, not a 5xx', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: ADMIN_TOKEN,
      },
      body: '{"jsonrpc": "2.0", "method": ',
    });
    assert.ok(response.status >= 400 && response.status < 500, `got ${response.status}`);
  });

  test('@ai-sdk/mcp connects and derives the tool set (chat loopback path)', async () => {
    const { createMCPClient } = await import('@ai-sdk/mcp');
    const client = await createMCPClient({
      transport: {
        type: 'http',
        url: `${baseUrl}/mcp`,
        headers: { authorization: ADMIN_TOKEN },
      },
    });
    try {
      const tools = await client.tools();
      assert.strictEqual(Object.keys(tools).length, 9);
      assert.ok(tools.users_management);
    } finally {
      await client.close();
    }
  });
});
