import {
  MAX_BATCH,
  MAX_BATCH_CHARS,
  type Change,
  type SyncRequest,
  type SyncResponse,
} from '../shared/sync';

/** D1 refuses strings over 2 MB; stay clear of that. */
const MAX_BODY_CHARS = 1_500_000;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCount = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;

const isName = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length <= 200;

function isChange(value: unknown): value is Change {
  return (
    isObject(value) &&
    isName(value.type) &&
    isName(value.id) &&
    isCount(value.updatedAt) &&
    (value.deleted === 0 || value.deleted === 1) &&
    isObject(value.payload)
  );
}

function readRequest(text: string): SyncRequest | undefined {
  try {
    const body: unknown = JSON.parse(text);
    if (!isObject(body) || !isCount(body.cursor) || !Array.isArray(body.changes)) return;
    if (body.changes.length > MAX_BATCH || !body.changes.every(isChange)) return;
    return body as unknown as SyncRequest;
  } catch {
    return;
  }
}

// One statement for the whole batch. `seq` continues from the highest one, and that row is only
// ever moved to a higher number, so it never repeats.
const WRITE = `
INSERT INTO record (type, id, payload, updatedAt, deleted, seq)
SELECT
  value ->> '$.type',
  value ->> '$.id',
  value -> '$.payload',
  value ->> '$.updatedAt',
  value ->> '$.deleted',
  (SELECT COALESCE(MAX(seq), 0) FROM record) + key + 1
FROM json_each(?1)
WHERE true
ON CONFLICT (type, id) DO UPDATE SET
  payload = excluded.payload,
  updatedAt = excluded.updatedAt,
  deleted = excluded.deleted,
  seq = excluded.seq
WHERE excluded.updatedAt > record.updatedAt`;

// Stops at the size limit, but always returns at least one row so the client can move on.
const READ = `
SELECT type, id, payload, updatedAt, deleted, seq
FROM (
  SELECT *,
    ROW_NUMBER() OVER (ORDER BY seq) AS position,
    SUM(LENGTH(payload)) OVER (ORDER BY seq) AS total
  FROM (SELECT * FROM record WHERE seq > ?1 ORDER BY seq LIMIT ${MAX_BATCH + 1})
)
WHERE position = 1 OR total <= ${MAX_BATCH_CHARS}
ORDER BY seq`;

interface Row {
  type: string;
  id: string;
  payload: string;
  updatedAt: number;
  deleted: 0 | 1;
  seq: number;
}

export async function sync(request: Request, db: D1Database): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return Response.json({ error: 'too_large' }, { status: 413 });
  const body = readRequest(text);
  if (!body) return Response.json({ error: 'bad_request' }, { status: 400 });

  const statements = [
    db.prepare(READ).bind(body.cursor),
    db.prepare('SELECT COALESCE(MAX(seq), 0) AS latest FROM record'),
  ];
  if (body.changes.length > 0) {
    statements.unshift(db.prepare(WRITE).bind(JSON.stringify(body.changes)));
  }
  const results = await db.batch(statements);
  const latest = (results.pop()!.results as { latest: number }[])[0].latest;
  const rows = (results.pop()!.results as unknown as Row[]).slice(0, MAX_BATCH);

  const cursor = rows.at(-1)?.seq ?? body.cursor;
  const response: SyncResponse = {
    cursor,
    changes: rows.map((row) => ({
      type: row.type,
      id: row.id,
      updatedAt: row.updatedAt,
      deleted: row.deleted,
      payload: JSON.parse(row.payload),
    })),
    hasMore: cursor < latest,
  };
  return Response.json(response);
}
