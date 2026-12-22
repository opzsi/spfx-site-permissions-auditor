import { test } from 'node:test';
import assert = require('node:assert/strict');
import { HttpError, IHttpResponseLike, getAllPages, getJsonWithRetry, mapLimit, parseRetryAfter } from '../src/webparts/sitePermissionsAuditor/services/restClient';

function res(status: number, body: unknown, headers: { [k: string]: string } = {}): IHttpResponseLike {
  return { ok: status >= 200 && status < 300, status, headers: { get: (n: string) => headers[n] || null }, json: () => Promise.resolve(body) };
}

test('parseRetryAfter: seconds, HTTP date, junk', () => {
  assert.equal(parseRetryAfter('5'), 5000);
  assert.equal(parseRetryAfter('Wed, 01 Jan 2025 00:00:10 GMT', Date.parse('2025-01-01T00:00:00Z')), 10000);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter('soon'), null);
});

test('429 honors Retry-After, then succeeds', async () => {
  const waits: number[] = [];
  let calls = 0;
  const body = await getJsonWithRetry(async () => { calls++; return calls < 3 ? res(429, null, { 'Retry-After': '2' }) : res(200, { ok: 1 }); }, 'u', {
    sleep: async (ms) => { waits.push(ms); }
  });
  assert.deepEqual(body, { ok: 1 });
  assert.deepEqual(waits, [2000, 2000]);
});

test('503 without Retry-After backs off exponentially and is capped', async () => {
  const waits: number[] = [];
  await assert.rejects(
    getJsonWithRetry(async () => res(503, null), 'u', { maxRetries: 4, baseDelayMs: 1000, maxDelayMs: 5000, sleep: async (ms) => { waits.push(ms); } }),
    (e: unknown) => e instanceof HttpError && e.status === 503
  );
  assert.deepEqual(waits, [1000, 2000, 4000, 5000]);
});

test('403 is not retried and keeps the status', async () => {
  let calls = 0;
  await assert.rejects(getJsonWithRetry(async () => { calls++; return res(403, null); }, 'u', { sleep: async () => undefined }),
    (e: unknown) => e instanceof HttpError && e.status === 403);
  assert.equal(calls, 1);
});

test('network errors are retried', async () => {
  let calls = 0;
  const body = await getJsonWithRetry(async () => { calls++; if (calls === 1) { throw new Error('offline'); } return res(200, 1); }, 'u', { sleep: async () => undefined });
  assert.equal(body, 1);
});

test('paging follows nextLink and stops at the cap', async () => {
  const pages: { [u: string]: unknown } = {
    p1: { value: [1, 2], 'odata.nextLink': 'p2' },
    p2: { value: [3, 4], 'odata.nextLink': 'p3' },
    p3: { value: [5] }
  };
  const get = async (u: string) => res(200, pages[u]);
  assert.deepEqual(await getAllPages<number>(get, 'p1', 100), { items: [1, 2, 3, 4, 5], truncated: false });
  assert.deepEqual(await getAllPages<number>(get, 'p1', 3), { items: [1, 2, 3], truncated: true });
  assert.deepEqual(await getAllPages<number>(get, 'p1', 4), { items: [1, 2, 3, 4], truncated: true });
});

test('mapLimit keeps order and bounds concurrency', async () => {
  let inFlight = 0; let peak = 0;
  const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (x) => {
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise<void>((r) => setTimeout(r, 5));
    inFlight--;
    return x * 10;
  });
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60]);
  assert.equal(peak, 2);
  assert.deepEqual(await mapLimit([], 3, async (x) => x), []);
});
