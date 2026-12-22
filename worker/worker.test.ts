import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import type { Change, SyncResponse } from '../shared/sync';
import worker, { type Env } from './index';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ persist: false });
  env = { DB: proxy.env.DB, SYNC_KEY: 'right' };
  const sql = readFileSync('migrations/0001_record.sql', 'utf8');
  for (const statement of sql.split(';'))
    if (statement.trim()) await env.DB.prepare(statement).run();
});
beforeEach(() => env.DB.prepare('DELETE FROM record').run());
afterAll(() => proxy.dispose());

const post = (body: unknown, key = 'right', path = '/api/sync') =>
  worker.fetch(
    new Request(`https://x${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as never,
    env,
  );

const sync = async (cursor: number, changes: Change[] = []) => {
  const response = await post({ cursor, changes });
  expect(response.status).toBe(200);
  return (await response.json()) as SyncResponse;
};

const card = (id: string, updatedAt: number, payload = {}, deleted: 0 | 1 = 0): Change => ({
  type: 'card',
  id,
  updatedAt,
  deleted,
  payload,
});

test('needs the right key', async () => {
  const body = { cursor: 0, changes: [] };
  expect((await post(body, 'wrong')).status).toBe(401);
  expect((await post(body, '')).status).toBe(401);
  expect((await post(body, 'right', '/api/other')).status).toBe(404);
  const none = await worker.fetch(new Request('https://x/api/sync', { method: 'POST' }) as never, {
    DB: env.DB,
  });
  expect(none.status).toBe(503);
});

test('refuses malformed requests without writing', async () => {
  for (const body of [
    'nope',
    '{}',
    { cursor: -1, changes: [] },
    { cursor: 0, changes: [{ type: 'card' }] },
    { cursor: 0, changes: [{ ...card('a', 1), updatedAt: '1' }] },
    { cursor: 0, changes: Array.from({ length: 501 }, (_, i) => card(`${i}`, 1)) },
  ]) {
    expect((await post(body)).status).toBe(400);
  }
  expect((await sync(0)).changes).toEqual([]);
});

test('stores nested payloads and only returns what is new', async () => {
  const quiz = card('q', 5, { cardIds: ['a', 'b'], note: 'ñ 圖 "x"', n: null });
  const first = await sync(0, [quiz]);
  expect(first.changes).toEqual([quiz]);
  expect((await sync(first.cursor)).changes).toEqual([]);
  const second = await sync(first.cursor, [card('r', 6)]);
  expect(second.changes.map((c) => c.id)).toEqual(['r']);
  expect(second.cursor).toBeGreaterThan(first.cursor);
});

test('the newer edit wins, ties keep the server copy, and a delete is an edit', async () => {
  await sync(0, [card('a', 10, { v: 'server' })]);
  await sync(0, [card('a', 9, { v: 'old' })]);
  await sync(0, [card('a', 10, { v: 'tie' })]);
  expect((await sync(0)).changes).toEqual([card('a', 10, { v: 'server' })]);
  await sync(0, [card('a', 11, {}, 1)]);
  expect((await sync(0)).changes).toEqual([card('a', 11, {}, 1)]);
});

test('sending the same batch twice changes nothing', async () => {
  const batch = [card('a', 1), card('b', 1)];
  const first = await sync(0, batch);
  expect(await sync(first.cursor, batch)).toEqual({ ...first, changes: [], hasMore: false });
});

test('large results arrive in parts, by count and by size', async () => {
  const many = Array.from({ length: 1200 }, (_, i) => card(`c${i}`, 1));
  for (let i = 0; i < many.length; i += 500) await sync(0, many.slice(i, i + 500));
  const big = 'x'.repeat(300_000);
  for (const id of ['big1', 'big2', 'big3']) await sync(0, [card(id, 1, { big })]);

  const seen: string[] = [];
  let cursor = 0;
  let parts = 0;
  for (;;) {
    const part = await sync(cursor);
    expect(part.changes.length).toBeLessThanOrEqual(500);
    seen.push(...part.changes.map((c) => c.id));
    cursor = part.cursor;
    parts++;
    if (!part.hasMore) break;
  }
  expect(seen).toEqual([...many.map((c) => c.id), 'big1', 'big2', 'big3']);
  expect(parts).toBeGreaterThan(4);
});
