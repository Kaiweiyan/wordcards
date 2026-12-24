// Export everything to one JSON file, and restore it (spec: 備份).

import { db, levelsFrom, TABLES, tableOf, type AnyRecord, type TableName } from '../data/db';
import { endOlderQuizzes } from '../data/quizzes';
import { nextUpdatedAt, notifyLocalChange } from '../data/records';

const FORMAT = 1;

type BackupRecord = { id: string } & Record<string, unknown>;

export interface Backup {
  app: 'wordcards';
  format: number;
  exportedAt: string;
  data: Record<TableName, BackupRecord[]>;
}

/** What the user entered, without the fields that only matter for syncing. */
function contentOf(record: Record<string, unknown>): BackupRecord {
  const { updatedAt, deleted, dirty, ...content } = record;
  return content as BackupRecord;
}

export async function createBackup(): Promise<Backup> {
  const data = {} as Backup['data'];
  await db.transaction('r', db.tables, async () => {
    for (const type of TABLES) {
      const records = await tableOf(type).toArray();
      data[type] = records.filter((r) => r.deleted === 0).map(contentOf);
    }
  });
  const decks = new Set(data.deck.map((d) => d.id));
  data.card = data.card.filter((c) => decks.has(c.deckId as string));
  return { app: 'wordcards', format: FORMAT, exportedAt: new Date().toISOString(), data };
}

export class BackupError extends Error {}

const fields: Record<TableName, Record<string, (value: unknown) => boolean>> = (() => {
  const text = (v: unknown) => typeof v === 'string';
  const time = (v: unknown) => Number.isFinite(v);
  const flag = (v: unknown) => typeof v === 'boolean';
  const texts = (v: unknown) => Array.isArray(v) && v.every(text);
  const optional = (check: (v: unknown) => boolean) => (v: unknown) => v === undefined || check(v);
  return {
    deck: { name: text, lang: text, showReading: flag, folder: optional(text), createdAt: time },
    card: {
      deckId: text,
      zh: text,
      term: text,
      reading: optional(text),
      hint: optional(text),
      pos: optional(text),
      accent: optional(text),
      forms: optional(texts),
      createdAt: time,
    },
    setting: { value: (v) => v !== undefined },
    quiz: { lang: optional(text), cardIds: texts, startedAt: time, endedAt: optional(time) },
    round: {
      quizId: text,
      number: time,
      cardIds: texts,
      startedAt: time,
      finishedAt: optional(time),
    },
    review: {
      roundId: text,
      cardId: text,
      rating: (v) => v === null || [1, 2, 3, 4].includes(v as number),
      ratedAt: time,
    },
    level: {
      rating: (v) => v === null || [1, 2, 3, 4].includes(v as number),
      ratedAt: time,
    },
  };
})();

/** Checks the whole file before anything is written. */
export function readBackup(text: string): Backup {
  let backup: Backup;
  try {
    backup = JSON.parse(text) as Backup;
  } catch {
    throw new BackupError('這不是 WordCards 的備份檔');
  }
  if (backup?.app !== 'wordcards' || typeof backup.data !== 'object' || !backup.data) {
    throw new BackupError('這不是 WordCards 的備份檔');
  }
  if (!(backup.format <= FORMAT)) {
    throw new BackupError('這個備份來自較新的版本，請先更新 app');
  }
  for (const type of TABLES) {
    const records = (backup.data[type] ??= []);
    const valid =
      Array.isArray(records) &&
      records.every(
        (r) =>
          typeof r?.id === 'string' &&
          Object.entries(fields[type]).every(([name, check]) => check(r[name])),
      );
    if (!valid) throw new BackupError('備份檔的內容不完整或已損壞');
  }
  return backup;
}

/** The same text for the same content, whatever order the fields are in. */
const fingerprint = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

export interface RestoreCounts {
  added: number;
  revived: number;
  replaced: number;
}

export type RestorePlan = Record<TableName, RestoreCounts>;

async function plan(backup: Backup) {
  const counts = {} as RestorePlan;
  const writes: [TableName, AnyRecord[]][] = [];
  for (const type of TABLES) {
    const records = [...new Map(backup.data[type].map((r) => [r.id, contentOf(r)])).values()];
    const local = await tableOf(type).bulkGet(records.map((r) => r.id));
    const count = (counts[type] = { added: 0, revived: 0, replaced: 0 });
    const changed: AnyRecord[] = [];
    records.forEach((record, i) => {
      const old = local[i];
      if (!old) count.added++;
      else if (old.deleted === 1) count.revived++;
      else if (fingerprint(contentOf(old)) !== fingerprint(record)) count.replaced++;
      else return;
      changed.push({ ...record, updatedAt: nextUpdatedAt(old?.updatedAt), deleted: 0, dirty: 1 });
    });
    writes.push([type, changed]);
  }
  return { counts, writes };
}

/** What restoring would do, without doing it. */
export const previewRestore = async (backup: Backup): Promise<RestorePlan> =>
  (await plan(backup)).counts;

/** The backup counts as the newest edit; records that are not in it stay as they are. */
export async function restoreBackup(backup: Backup): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const [type, records] of (await plan(backup)).writes) await tableOf(type).bulkPut(records);
    // Backups from before 0.4.0 have ratings but no levels.
    const known = new Set(await db.level.toCollection().primaryKeys());
    const levels = levelsFrom(await db.review.toArray()).filter((l) => !known.has(l.id));
    await db.level.bulkPut(levels);
    await endOlderQuizzes();
  });
  notifyLocalChange();
}
