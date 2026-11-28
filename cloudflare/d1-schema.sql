-- Cloudflare D1 Schema for LOOL TECHNOLOGY CENTER
CREATE TABLE IF NOT EXISTS lool_documents (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);

CREATE INDEX IF NOT EXISTS idx_lool_documents_collection_created
  ON lool_documents (collection, created_at DESC);
