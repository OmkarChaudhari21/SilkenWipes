CREATE TABLE founder_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT NOT NULL,
  editor_id TEXT NOT NULL,
  editor_email TEXT NOT NULL,
  saved_at TEXT NOT NULL,
  base_revision INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'rejected')),
  reviewer_email TEXT,
  reviewed_at TEXT,
  review_note TEXT,
  published_revision INTEGER
);
--> statement-breakpoint
ALTER TABLE founder_content ADD COLUMN draft_id INTEGER;
--> statement-breakpoint
CREATE UNIQUE INDEX founder_content_draft_id ON founder_content(draft_id);

