// Every write to a synced table goes through here, so `updatedAt` and `dirty` are always right.

import { db, tableOf, type SyncedTables, type SyncFields, type TableName } from './db';

type Fields<T extends TableName> = Omit<SyncedTables[T], keyof SyncFields>;

const listeners = new Set<() => void>();

/** Called after each local change; returns a function that stops listening. */
export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const notifyLocalChange = () => listeners.forEach((l) => l());

/** Always later than the previous value, even when this device's clock is behind. */
export const nextUpdatedAt = (previous?: number) => Math.max(Date.now(), (previous ?? 0) + 1);

/** Creates records, or replaces them (also deleted ones) when the id already exists. */
export async function putRecords<T extends TableName>(
  table: T,
  records: (Fields<T> & { id: string })[],
): Promise<void> {
  const t = tableOf(table);
  await db.transaction('rw', t, async () => {
    const old = await t.bulkGet(records.map((r) => r.id));
    await t.bulkPut(
      records.map((record, i) => ({
        ...old[i],
        ...record,
        updatedAt: nextUpdatedAt(old[i]?.updatedAt),
        deleted: 0,
        dirty: 1,
      })),
    );
  });
  notifyLocalChange();
}

/** Changes some fields and keeps the rest, including fields this version does not know. */
export async function changeRecord<T extends TableName>(
  table: T,
  id: string,
  changes: Partial<Fields<T>> & { deleted?: 0 | 1 },
): Promise<void> {
  const t = tableOf(table);
  await db.transaction('rw', t, async () => {
    const old = await t.get(id);
    if (!old) return;
    await t.put({ ...old, ...changes, updatedAt: nextUpdatedAt(old.updatedAt), dirty: 1 });
  });
  notifyLocalChange();
}
