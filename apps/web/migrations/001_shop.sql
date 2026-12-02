CREATE TABLE IF NOT EXISTS shop (
  id integer PRIMARY KEY CHECK (id = 1),
  data jsonb NOT NULL
);
