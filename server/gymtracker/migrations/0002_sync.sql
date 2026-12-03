-- U5 sync: every synced row of every user, stored as the JSON the app sent.
-- seq grows with every accepted write of a user; pull returns rows with seq above the client's cursor.
CREATE TABLE sync_row (
  user_id TEXT NOT NULL REFERENCES app_user(id),
  tbl TEXT NOT NULL,
  row_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  seq INTEGER NOT NULL,
  PRIMARY KEY (user_id, tbl, row_id)
);
CREATE INDEX sync_row_seq ON sync_row(user_id, seq);
