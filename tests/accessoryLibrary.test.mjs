import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import {
  ACCESSORY_LIMITS,
  AccessoryLibraryStore,
  handleAccessoryRequest,
  normalizePlacement,
  readPngSize,
  sanitizeAccessoryName,
} from '../server/accessoryLibraryCore.ts';

const OWNER_A = 'owner-token-aaaaaaaaaaaaaaaaaaaaaaaa';
const OWNER_B = 'owner-token-bbbbbbbbbbbbbbbbbbbbbbbb';
const DAY = 86_400_000;

/** Smallest structurally valid PNG header: signature + IHDR with the given size (pixel data irrelevant here). */
function fakePng(width, height, padBytes = 0) {
  const bytes = new Uint8Array(33 + padBytes);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}

function newStore() {
  const db = new DatabaseSync(':memory:');
  return new AccessoryLibraryStore({
    exec(query, ...bindings) {
      const rows = db.prepare(query).all(...bindings);
      return { toArray: () => rows };
    },
  });
}

function uploadRequest({ owner = OWNER_A, ip = '203.0.113.7', meta = {}, image = fakePng(64, 48) } = {}) {
  const form = new FormData();
  form.set('meta', JSON.stringify({ name: 'Star Pin', anchor: 'body', consent: true, ...meta }));
  form.set('image', new Blob([image], { type: 'image/png' }), 'a.png');
  const headers = { 'cf-connecting-ip': ip };
  if (owner) headers['x-accessory-owner'] = owner;
  return new Request('https://studio.test/api/accessories', { method: 'POST', headers, body: form });
}

async function call(store, request, now = 1_000 * DAY, adminToken) {
  const res = await handleAccessoryRequest(request, store, { now, adminToken });
  const isJson = (res.headers.get('content-type') ?? '').includes('json');
  return { res, body: isJson ? await res.json() : null };
}

test('readPngSize sniffs real PNG headers only', () => {
  assert.deepEqual(readPngSize(fakePng(120, 80)), { width: 120, height: 80 });
  assert.equal(readPngSize(new Uint8Array(40)), null);
  assert.equal(readPngSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(readPngSize(fakePng(0, 10)), null);
});

test('sanitizeAccessoryName strips markup and control characters and enforces length', () => {
  assert.equal(sanitizeAccessoryName('  蝴蝶结\n  发夹 '), '蝴蝶结 发夹');
  assert.equal(sanitizeAccessoryName('<b>pin</b>'), 'b pin /b');
  assert.equal(sanitizeAccessoryName('   '), null);
  assert.equal(sanitizeAccessoryName('x'.repeat(ACCESSORY_LIMITS.maxNameLength + 1)), null);
  assert.equal(sanitizeAccessoryName(42), null);
});

test('normalizePlacement clamps and defaults', () => {
  assert.deepEqual(normalizePlacement({ x: 99, y: -99, size: 0 }), { x: 8, y: -8, size: 0.2 });
  assert.deepEqual(normalizePlacement({ x: 0.12345, y: 1, size: 2.5 }), { x: 0.123, y: 1, size: 2.5 });
  assert.deepEqual(normalizePlacement(null), { x: 0, y: 0, size: 1.6 });
});

test('upload → list → image round trip, newest first, with ownership flags', async () => {
  const store = newStore();
  const first = await call(store, uploadRequest({ meta: { name: 'First' } }));
  assert.equal(first.res.status, 201);
  assert.match(first.body.item.id, /^[0-9a-f]{16}$/);
  assert.deepEqual(
    { anchor: first.body.item.anchor, width: first.body.item.width, height: first.body.item.height },
    { anchor: 'body', width: 64, height: 48 }
  );
  await call(store, uploadRequest({ owner: OWNER_B, meta: { name: 'Second', anchor: 'head' } }));

  const list = await call(
    store,
    new Request('https://studio.test/api/accessories', { headers: { 'x-accessory-owner': OWNER_A } })
  );
  assert.equal(list.res.status, 200);
  assert.deepEqual(list.body.items.map((i) => [i.name, i.mine]), [['Second', false], ['First', true]]);
  assert.equal(list.body.total, 2);
  assert.equal(list.body.nextCursor, null);
  assert.equal(JSON.stringify(list.body).includes('owner'), false);

  const img = await handleAccessoryRequest(
    new Request(`https://studio.test/api/accessories/${first.body.item.id}/image`),
    store,
    { now: 0 }
  );
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(new Uint8Array(await img.arrayBuffer()), fakePng(64, 48));
});

test('upload validation: consent, owner token, PNG, dimensions, size, name, anchor', async () => {
  const store = newStore();
  const cases = [
    [uploadRequest({ meta: { consent: false } }), 400, 'consent_required'],
    [uploadRequest({ owner: null }), 400, 'bad_request'],
    [uploadRequest({ image: new TextEncoder().encode('<svg onload=alert(1)>'.padEnd(64)) }), 400, 'bad_image'],
    [uploadRequest({ image: fakePng(ACCESSORY_LIMITS.maxDimension + 1, 10) }), 400, 'bad_image'],
    [uploadRequest({ image: fakePng(64, 64, ACCESSORY_LIMITS.maxImageBytes) }), 413, 'image_too_large'],
    [uploadRequest({ meta: { name: '  ' } }), 400, 'bad_name'],
    [uploadRequest({ meta: { anchor: 'tail' } }), 400, 'bad_request'],
  ];
  for (const [request, status, error] of cases) {
    const { res, body } = await call(store, request);
    assert.equal(res.status, status, error);
    assert.equal(body.error, error);
  }
  assert.equal(store.list(null, null).total, 0);
});

test('daily upload quota is per client and resets the next day', async () => {
  const store = newStore();
  const now = 2_000 * DAY;
  for (let i = 0; i < ACCESSORY_LIMITS.uploadsPerClientPerDay; i++) {
    assert.equal((await call(store, uploadRequest(), now)).res.status, 201);
  }
  const blocked = await call(store, uploadRequest(), now);
  assert.equal(blocked.res.status, 429);
  assert.equal(blocked.body.error, 'rate_limited');
  assert.equal((await call(store, uploadRequest({ ip: '198.51.100.9' }), now)).res.status, 201);
  assert.equal((await call(store, uploadRequest(), now + DAY)).res.status, 201);
});

test('only the owner (or an admin bearer) can delete', async () => {
  const store = newStore();
  const { body } = await call(store, uploadRequest());
  const url = `https://studio.test/api/accessories/${body.item.id}`;
  const del = (headers) => call(store, new Request(url, { method: 'DELETE', headers }), 0, 'admin-secret-0123456789');

  assert.equal((await del({})).res.status, 403);
  assert.equal((await del({ 'x-accessory-owner': OWNER_B })).res.status, 403);
  assert.equal((await del({ authorization: 'Bearer wrong-secret-0123456789' })).res.status, 403);
  assert.equal((await del({ 'x-accessory-owner': OWNER_A })).res.status, 200);
  assert.equal((await del({ 'x-accessory-owner': OWNER_A })).res.status, 404);

  const second = await call(store, uploadRequest());
  const adminDel = await call(
    store,
    new Request(`https://studio.test/api/accessories/${second.body.item.id}`, {
      method: 'DELETE',
      headers: { authorization: 'Bearer admin-secret-0123456789' },
    }),
    0,
    'admin-secret-0123456789'
  );
  assert.equal(adminDel.res.status, 200);
  assert.equal(store.list(null, null).total, 0);
});

test('reports from distinct clients hide an item; repeat reports do not stack', async () => {
  const store = newStore();
  const { body } = await call(store, uploadRequest());
  const id = body.item.id;
  const report = (ip) =>
    call(
      store,
      new Request(`https://studio.test/api/accessories/${id}/report`, {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip },
      })
    );

  for (let i = 0; i < 5; i++) assert.equal((await report('192.0.2.1')).body.hidden, false);
  assert.equal((await report('192.0.2.2')).body.hidden, false);
  assert.equal((await report('192.0.2.3')).body.hidden, true);

  assert.equal(store.list(null, null).total, 0);
  const img = await call(store, new Request(`https://studio.test/api/accessories/${id}/image`));
  assert.equal(img.res.status, 404);
});

test('admin can review the hidden queue and restore an item; nobody else can', async () => {
  const store = newStore();
  const ADMIN = 'admin-secret-0123456789';
  const { body } = await call(store, uploadRequest());
  const id = body.item.id;
  for (const ip of ['192.0.2.1', '192.0.2.2', '192.0.2.3']) {
    await call(
      store,
      new Request(`https://studio.test/api/accessories/${id}/report`, {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip },
      })
    );
  }
  const admin = { authorization: `Bearer ${ADMIN}` };
  const hiddenUrl = 'https://studio.test/api/accessories?hidden=1';

  assert.equal((await call(store, new Request(hiddenUrl), 0, ADMIN)).res.status, 403);
  assert.equal((await call(store, new Request(hiddenUrl, { headers: admin }), 0, undefined)).res.status, 403);
  const queue = await call(store, new Request(hiddenUrl, { headers: admin }), 0, ADMIN);
  assert.deepEqual(queue.body.items.map((i) => i.id), [id]);

  const imageUrl = `https://studio.test/api/accessories/${id}/image`;
  assert.equal((await call(store, new Request(imageUrl), 0, ADMIN)).res.status, 404);
  const adminImage = await call(store, new Request(imageUrl, { headers: admin }), 0, ADMIN);
  assert.equal(adminImage.res.status, 200);
  assert.equal(adminImage.res.headers.get('cache-control'), 'private, no-store');

  const restoreUrl = `https://studio.test/api/accessories/${id}/restore`;
  assert.equal((await call(store, new Request(restoreUrl, { method: 'POST' }), 0, ADMIN)).res.status, 403);
  assert.equal((await call(store, new Request(restoreUrl, { method: 'POST', headers: admin }), 0, ADMIN)).res.status, 200);
  assert.equal(store.list(null, null).total, 1);
  assert.equal((await call(store, new Request(imageUrl), 0, ADMIN)).res.status, 200);
});

test('upload body is capped while streaming, even without a Content-Length', async () => {
  const store = newStore();
  const huge = new Uint8Array(ACCESSORY_LIMITS.maxImageBytes * 2);
  let sent = false;
  const stream = new ReadableStream({
    pull(controller) {
      if (sent) return controller.close();
      sent = true;
      controller.enqueue(huge);
    },
  });
  const request = new Request('https://studio.test/api/accessories', {
    method: 'POST',
    headers: { 'x-accessory-owner': OWNER_A, 'content-type': 'multipart/form-data; boundary=x' },
    body: stream,
    duplex: 'half',
  });
  const { res, body } = await call(store, request);
  assert.equal(res.status, 413);
  assert.equal(body.error, 'image_too_large');
});

test('client hashes are salted per library', async () => {
  const a = newStore();
  const b = newStore();
  assert.match(a.clientSalt(), /^[0-9a-f]{32}$/);
  assert.equal(a.clientSalt(), a.clientSalt());
  assert.notEqual(a.clientSalt(), b.clientSalt());
});

test('likes: one per browser token, can be taken back, shown per viewer', async () => {
  const store = newStore();
  const { body } = await call(store, uploadRequest());
  assert.equal(body.item.likes, 0);
  assert.equal(body.item.liked, false);
  const id = body.item.id;
  const like = (owner, method = 'POST', ip = '203.0.113.7') =>
    call(
      store,
      new Request(`https://studio.test/api/accessories/${id}/like`, {
        method,
        headers: owner ? { 'x-accessory-owner': owner, 'cf-connecting-ip': ip } : { 'cf-connecting-ip': ip },
      })
    );

  assert.equal((await like(null)).res.status, 400);
  assert.deepEqual((await like(OWNER_A)).body, { likes: 1, liked: true });
  assert.deepEqual((await like(OWNER_A)).body, { likes: 1, liked: true }, 'liking twice does not stack');
  assert.deepEqual((await like(OWNER_B)).body, { likes: 2, liked: true });

  const listFor = async (owner) =>
    (await call(store, new Request('https://studio.test/api/accessories', { headers: { 'x-accessory-owner': owner } })))
      .body.items[0];
  assert.deepEqual([(await listFor(OWNER_A)).likes, (await listFor(OWNER_A)).liked], [2, true]);
  const OWNER_C = 'owner-token-cccccccccccccccccccccccc';
  assert.deepEqual([(await listFor(OWNER_C)).likes, (await listFor(OWNER_C)).liked], [2, false]);

  assert.deepEqual((await like(OWNER_A, 'DELETE')).body, { likes: 1, liked: false });
  assert.deepEqual((await like(OWNER_A, 'DELETE')).body, { likes: 1, liked: false });
  assert.equal((await like(OWNER_A, 'PUT')).res.status, 405);

  const missing = await call(
    store,
    new Request('https://studio.test/api/accessories/0000000000000000/like', {
      method: 'POST',
      headers: { 'x-accessory-owner': OWNER_A },
    })
  );
  assert.equal(missing.res.status, 404);
});

test('likes are rate limited per client and removed with the item', async () => {
  const store = newStore();
  const item = store.create({
    name: 'Pin',
    anchor: 'body',
    placement: null,
    image: fakePng(32, 32),
    ownerHash: 'o',
    clientHash: 'uploader',
    now: 0,
  });
  for (let i = 0; i < ACCESSORY_LIMITS.likesPerClientPerDay; i++) {
    store.setLike(item.id, `voter-${i}`, 'same-client', true, 0);
  }
  assert.throws(() => store.setLike(item.id, 'one-more', 'same-client', true, 0), { code: 'rate_limited' });
  assert.equal(store.setLike(item.id, 'other', 'other-client', true, 0).likes, ACCESSORY_LIMITS.likesPerClientPerDay + 1);
  // Taking a like back is always allowed, even with the quota spent.
  assert.equal(store.setLike(item.id, 'voter-0', 'same-client', false, 0).likes, ACCESSORY_LIMITS.likesPerClientPerDay);

  store.remove(item.id, 'o', false);
  assert.throws(() => store.setLike(item.id, 'voter-1', 'x', true, 0), { code: 'not_found' });
});

test('list paginates with a cursor', async () => {
  const store = newStore();
  const total = ACCESSORY_LIMITS.pageSize + 3;
  for (let i = 0; i < total; i++) {
    store.create({
      name: `Item ${i}`,
      anchor: 'float',
      placement: null,
      image: fakePng(32, 32),
      ownerHash: 'o',
      clientHash: `c${i}`,
      now: i,
    });
  }
  const first = store.list(null, null);
  assert.equal(first.items.length, ACCESSORY_LIMITS.pageSize);
  assert.equal(first.items[0].name, `Item ${total - 1}`);
  assert.ok(first.nextCursor);
  const second = store.list(first.nextCursor, null);
  assert.deepEqual(second.items.map((i) => i.name), ['Item 2', 'Item 1', 'Item 0']);
  assert.equal(second.nextCursor, null);
});

test('unknown routes and methods are rejected', async () => {
  const store = newStore();
  assert.equal((await call(store, new Request('https://studio.test/api/accessories/nope'))).res.status, 404);
  assert.equal(
    (await call(store, new Request('https://studio.test/api/accessories', { method: 'PUT' }))).res.status,
    405
  );
});
