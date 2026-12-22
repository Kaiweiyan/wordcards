// Decides when to sync and remembers how it went (spec: 何時同步).

import { useSyncExternalStore } from 'react';
import { db } from '../data/db';
import { onLocalChange } from '../data/records';
import { sendTo, syncAll, SyncError, type SyncErrorKind } from './sync';

const QUIET_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;

export interface SyncStatus {
  running: boolean;
  error?: SyncErrorKind;
}

let status: SyncStatus = { running: false };
const listeners = new Set<() => void>();

function setStatus(next: SyncStatus) {
  status = next;
  listeners.forEach((l) => l());
}

export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );

let timer: ReturnType<typeof setTimeout> | undefined;
let retryMs = QUIET_MS;

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

export const getSyncKey = async () => (await db.local.get('key'))?.value as string | undefined;

export async function setSyncKey(key: string): Promise<void> {
  await db.local.put({ name: 'key', value: key });
  await syncNow();
}

/** Stops syncing on this device; its words stay. */
export async function removeSyncKey(): Promise<void> {
  clearTimeout(timer);
  await db.local.bulkDelete(['key', 'cursor', 'lastSyncAt']);
  setStatus({ running: false });
}

/** One tab at a time, because two would upload the same changes. */
const withLock = <T>(task: () => Promise<T>): Promise<T> =>
  navigator.locks ? navigator.locks.request('wordcards-sync', task) : task();

let current: Promise<void> | undefined;

/** Syncs now, or joins the sync that is already running. Never throws; see `useSyncStatus`. */
export function syncNow(): Promise<void> {
  current ??= run().finally(() => {
    current = undefined;
  });
  return current;
}

async function run(): Promise<void> {
  const key = await getSyncKey();
  if (!key) return;
  clearTimeout(timer);
  setStatus({ ...status, running: true });
  try {
    await withLock(() => syncAll(sendTo(key)));
    await db.local.put({ name: 'lastSyncAt', value: Date.now() });
    retryMs = QUIET_MS;
    setStatus({ running: false });
  } catch (error) {
    const kind = error instanceof SyncError ? error.kind : 'server';
    if (!(error instanceof SyncError)) console.error('Sync failed', error);
    setStatus({ running: false, error: kind });
    // A wrong key stays wrong until someone changes it.
    if (kind === 'key') return;
    schedule(retryMs);
    retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
  }
}

export function initSync(): void {
  onLocalChange(() => {
    if (status.error !== 'key') schedule(QUIET_MS);
  });
  // Coming to the front fetches what others did; leaving sends what is left.
  document.addEventListener('visibilitychange', () => void syncNow());
  window.addEventListener('pagehide', () => void syncNow());
  window.addEventListener('online', () => void syncNow());
  void syncNow();
}
