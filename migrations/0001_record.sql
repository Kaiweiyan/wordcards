CREATE TABLE record (
  type TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  updatedAt INTEGER NOT NULL,
  deleted INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (type, id)
);

CREATE UNIQUE INDEX record_seq ON record (seq);
