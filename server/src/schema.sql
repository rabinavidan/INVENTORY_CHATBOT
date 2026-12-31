CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS items (
  id        text PRIMARY KEY,
  child     text NOT NULL,
  category  text NOT NULL,
  type      text NOT NULL,
  -- Arrays, because one item can be "104/110" or "blue/white".
  sizes     text[] NOT NULL,
  colors    text[] NOT NULL,
  season    text NOT NULL,
  brand     text NOT NULL,
  location  text NOT NULL,
  quantity  integer NOT NULL CHECK (quantity >= 0),
  notes     text NOT NULL,
  -- 384 dimensions = the model in embeddings.ts. A few hundred rows need no vector index.
  embedding vector(384) NOT NULL
);

CREATE TABLE IF NOT EXISTS usage (
  day       date PRIMARY KEY,
  questions integer NOT NULL
);

-- Supabase publishes tables through a web API. With row level security and no policies, that API sees
-- nothing, while this server connects as the owner and is not affected.
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;
