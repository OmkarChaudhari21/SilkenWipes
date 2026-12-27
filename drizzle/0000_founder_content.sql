CREATE TABLE founder_content (
  revision INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  editor_id TEXT NOT NULL,
  editor_email TEXT NOT NULL,
  saved_at TEXT NOT NULL
);
