// End-to-end API tests. They need a running server backed by a disposable database:
//   BASE_URL, ADMIN_USERNAME and ADMIN_PASSWORD must match that server.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const run = Date.now().toString(36);
let cookie = '';
let seq = 0;

async function call(method, path, body, { auth = true } = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect: 'manual',
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(auth ? { cookie } : {}),
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data, headers: res.headers };
}

async function product(quantity, name = 'Widget') {
  const res = await call('POST', '/api/products', {
    productCode: `T-${run}-${++seq}`,
    name: `${name} ${run}`,
    price: 10,
    quantity,
  });
  assert.equal(res.status, 201);
  return res.data;
}

const stock = async (id) => (await call('GET', `/api/products/${id}`)).data.quantity;

async function order(type, productId, quantity) {
  const res = await call('POST', '/api/orders', { type, items: [{ productId, quantity, price: 10 }] });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

const advance = (id) => call('POST', `/api/orders/${id}/advance`);

before(async () => {
  const res = await call('POST', '/api/auth/login', {
    username: process.env.ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD,
  });
  assert.equal(res.status, 200, 'login failed: check ADMIN_USERNAME and ADMIN_PASSWORD');
  cookie = res.headers.get('set-cookie').split(';')[0];
});

test('API paths need a session, including paths containing a dot', async () => {
  const target = await product(5);
  for (const [method, path] of [
    ['GET', '/api/products'],
    ['GET', `/api/products/${target.id}.x`],
    ['PUT', `/api/products/${target.id}.x`],
    ['DELETE', `/api/products/${target.id}.x`],
    ['POST', `/api/orders/1.x/advance`],
    ['GET', '/api/auth/login.x'],
  ]) {
    const res = await call(method, path, method === 'PUT' ? {} : undefined, { auth: false });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
  assert.equal(await stock(target.id), 5);
});

test('invalid ids and values are refused with 400', async () => {
  assert.equal((await call('GET', '/api/products/1.x')).status, 400);
  const item = await product(5);
  for (const items of [[], [{ productId: item.id, quantity: -1, price: 10 }], [{ productId: item.id, quantity: 1, price: -5 }]]) {
    assert.equal((await call('POST', '/api/orders', { type: 'sale', items })).status, 400);
  }
  assert.equal((await call('POST', '/api/orders', 'not json')).status, 400);
  assert.equal((await call('POST', '/api/products', { productCode: 'x', name: 'x', price: -1 })).status, 400);
});

test('a sale cannot take stock below zero', async () => {
  const item = await product(3);
  const sale = await order('sale', item.id, 5);
  assert.equal((await advance(sale.id)).status, 200); // packing
  const dispatch = await advance(sale.id);
  assert.equal(dispatch.status, 409);
  assert.equal(await stock(item.id), 3);
  assert.equal((await call('GET', `/api/orders/${sale.id}`)).data.status, 'packing');
});

test('simultaneous advances move the order and the stock once', async () => {
  const item = await product(100);
  const sale = await order('sale', item.id, 10);
  await advance(sale.id); // packing
  const results = await Promise.all(Array.from({ length: 8 }, () => advance(sale.id)));
  const succeeded = results.filter((r) => r.status === 200).length;
  const current = (await call('GET', `/api/orders/${sale.id}`)).data.status;
  // A request that starts after the first has committed may legitimately move
  // dispatch to completed, but stock must leave exactly once.
  assert.ok(succeeded >= 1 && succeeded <= 2, `succeeded: ${succeeded}`);
  assert.ok(['dispatch', 'completed'].includes(current));
  assert.equal(await stock(item.id), 90);
  assert.ok(results.every((r) => [200, 400, 409].includes(r.status)));
});

test('competing sales cannot oversell', async () => {
  const item = await product(10);
  const sales = await Promise.all([order('sale', item.id, 7), order('sale', item.id, 7)]);
  assert.notEqual(sales[0].orderNumber, sales[1].orderNumber);
  for (const sale of sales) await advance(sale.id);
  const results = await Promise.all(sales.map((sale) => advance(sale.id)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await stock(item.id), 3);
});

test('a purchase adds stock once, then cannot be deleted', async () => {
  const item = await product(0);
  const purchase = await order('purchase', item.id, 4);
  for (let i = 0; i < 3; i++) assert.equal((await advance(purchase.id)).status, 200);
  assert.equal((await advance(purchase.id)).status, 400);
  assert.equal(await stock(item.id), 4);
  assert.equal((await call('DELETE', `/api/orders/${purchase.id}`)).status, 409);
});

test('order numbers still work after a deletion', async () => {
  const item = await product(10);
  const first = await order('sale', item.id, 1);
  await order('sale', item.id, 1);
  assert.equal((await call('DELETE', `/api/orders/${first.id}`)).status, 200);
  await order('sale', item.id, 1);
});

test('manufacturing is all or nothing and completes once', async () => {
  const plenty = await product(10, 'Steel');
  const scarce = await product(1, 'Bolt');
  const output = await product(0, 'Bracket');
  const batch = (materials) => ({
    batchNumber: `B-${run}-${++seq}`,
    materials,
    outputs: [{ productId: output.id, quantity: 5 }],
  });

  const short = await call('POST', '/api/manufacturing', batch([
    { productId: plenty.id, quantity: 4 },
    { productId: scarce.id, quantity: 2 },
  ]));
  assert.equal(short.status, 409);
  assert.equal(await stock(plenty.id), 10);

  const cancelled = await call('POST', '/api/manufacturing', batch([{ productId: plenty.id, quantity: 4 }]));
  assert.equal(cancelled.status, 201);
  assert.equal(await stock(plenty.id), 6);
  assert.equal((await call('DELETE', `/api/manufacturing/${cancelled.data.id}`)).status, 200);
  assert.equal(await stock(plenty.id), 10);

  const made = await call('POST', '/api/manufacturing', batch([{ productId: plenty.id, quantity: 4 }]));
  const finishes = await Promise.all(
    Array.from({ length: 5 }, () => call('POST', `/api/manufacturing/${made.data.id}/complete`)),
  );
  assert.equal(finishes.filter((r) => r.status === 200).length, 1);
  assert.equal(await stock(output.id), 5);
  assert.equal((await call('DELETE', `/api/manufacturing/${made.data.id}`)).status, 409);
});

test('search ignores case, and a referenced product cannot be deleted', async () => {
  const item = await product(2, 'Gasket');
  const found = await call('GET', `/api/products?search=${encodeURIComponent(`gASKET ${run}`)}`);
  assert.equal(found.data.length, 1);
  await order('sale', item.id, 1);
  assert.equal((await call('DELETE', `/api/products/${item.id}`)).status, 409);
});
