// The sync protocol, shared by the app and the Worker (spec: 同步).

/** One record of any type. The server never looks inside `payload`. */
export interface Change {
  type: string;
  id: string;
  updatedAt: number;
  deleted: 0 | 1;
  payload: Record<string, unknown>;
}

export interface SyncRequest {
  cursor: number;
  changes: Change[];
}

export interface SyncResponse {
  cursor: number;
  changes: Change[];
  hasMore: boolean;
}

export const MAX_BATCH = 500;
/** Characters of JSON per batch. One record may exceed it and then travels alone. */
export const MAX_BATCH_CHARS = 500_000;
