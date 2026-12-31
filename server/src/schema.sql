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
