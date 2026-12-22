// Uploads local changes and merges what other devices did (spec: 同步).

import {
  MAX_BATCH,
  MAX_BATCH_CHARS,
  type Change,
  type SyncRequest,
  type SyncResponse,
} from '../../shared/sync';
import { db, TABLES, tableOf, type AnyRecord, type TableName } from '../data/db';
import { endOlderQuizzes } from '../data/quizzes';

export type SyncErrorKind = 'key' | 'offline' | 'server';

export class SyncError extends Error {
  constructor(readonly kind: SyncErrorKind) {
    super(`Sync failed: ${kind}`);
  }
}

export type Send = (request: SyncRequest) => Promise<SyncResponse>;

/** Browsers refuse to send more than 64 KB while a page is closing. */
const MAX_KEEPALIVE_BYTES = 60_000;

export const sendTo =
  (key: string): Send =>
  async (request) => {
    const body = new TextEncoder().encode(JSON.stringify(request));
    let response: Response;
    try {
      response = await fetch('/api/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body,
        keepalive: body.length < MAX_KEEPALIVE_BYTES,
      });
    } catch {
      throw new SyncError('offline');
    }
    if (response.status === 401) throw new SyncError('key');
    if (!response.ok) throw new SyncError('server');
    try {
      return (await response.json()) as SyncResponse;
    } catch {
      throw new SyncError('server');
    }
  };

function toChange(type: TableName, record: AnyRecord): Change {
  const { id, updatedAt, deleted, dirty, ...payload } = record;
  return { type, id, updatedAt, deleted, payload };
}

/** The next changes to upload, within the limits on count and size. */
async function takeChanges(): Promise<Change[]> {
  const batch: Change[] = [];
  let chars = 0;
  for (const type of TABLES) {
    const left = MAX_BATCH - batch.length;
    if (left === 0) break;
    const ids = await tableOf(type).where({ dirty: 1 }).limit(left).primaryKeys();
    for (const id of ids) {
      const record = await tableOf(type).get(id);
      if (!record) continue;
      const change = toChange(type, record);
      chars += JSON.stringify(change).length;
      if (batch.length > 0 && chars > MAX_BATCH_CHARS) return batch;
      batch.push(change);
    }
  }
  return batch;
}

/** The newer `updatedAt` wins, and the server's copy wins a tie. The only merge rule there is. */
export const serverWins = (local: { updatedAt: number } | undefined, server: Change) =>
  !local || server.updatedAt >= local.updatedAt;

const isKnown = (type: string): type is TableName => (TABLES as string[]).includes(type);

async function applyResponse(sent: Change[], response: SyncResponse): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const type of TABLES) {
      const table = tableOf(type);

      const uploaded = sent.filter((c) => c.type === type);
      const now = await table.bulkGet(uploaded.map((c) => c.id));
      // Something changed again while uploading stays dirty for the next batch.
      const clean = now.filter((r, i) => r?.updatedAt === uploaded[i].updatedAt) as AnyRecord[];
      await table.bulkPut(clean.map((r) => ({ ...r, dirty: 0 })));

      const received = response.changes.filter((c) => c.type === type);
      const local = await table.bulkGet(received.map((c) => c.id));
      await table.bulkPut(
        received
          .filter((c, i) => serverWins(local[i], c))
          .map((c) => ({
            ...c.payload,
            id: c.id,
            updatedAt: c.updatedAt,
            deleted: c.deleted,
            dirty: 0,
          })),
      );
    }
    await db.local.put({ name: 'cursor', value: response.cursor });
  });
}

/** Where to continue from; 0 again when this version knows types an older one skipped. */
async function getCursor(): Promise<number> {
  const known = TABLES.join();
  if ((await db.local.get('types'))?.value !== known) {
    await db.local.bulkPut([
      { name: 'types', value: known },
      { name: 'cursor', value: 0 },
    ]);
  }
  return ((await db.local.get('cursor'))?.value as number | undefined) ?? 0;
}

function checkResponse(value: SyncResponse): SyncResponse {
  const ok =
    Number.isSafeInteger(value?.cursor) &&
    Array.isArray(value.changes) &&
    value.changes.every((c) => typeof c.id === 'string' && Number.isSafeInteger(c.updatedAt));
  if (!ok) throw new SyncError('server');
  return value;
}

/** Runs until both sides are the same. */
export async function syncAll(send: Send): Promise<void> {
  for (;;) {
    const changes = await takeChanges();
    const response = checkResponse(await send({ cursor: await getCursor(), changes }));
    await applyResponse(changes, {
      ...response,
      changes: response.changes.filter((c) => isKnown(c.type)),
    });
    if (changes.length === 0 && !response.hasMore) break;
  }
  await endOlderQuizzes();
}

export async function countPending(): Promise<number> {
  const counts = await Promise.all(TABLES.map((t) => tableOf(t).where({ dirty: 1 }).count()));
  return counts.reduce((a, b) => a + b, 0);
}
