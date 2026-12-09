-- Schema for the Task API on Postgres.
-- Runs on every app start, so every statement is safe to repeat.

CREATE TABLE IF NOT EXISTS tasks (
  id    SERIAL  PRIMARY KEY,
  title TEXT    NOT NULL,
  done  BOOLEAN NOT NULL DEFAULT false
);

-- Seed three example tasks only when the table is empty (first run).
INSERT INTO tasks (title, done)
SELECT * FROM (VALUES ('Buy milk', false), ('Walk the dog', true), ('Learn Express', false)) AS seed(title, done)
WHERE NOT EXISTS (SELECT 1 FROM tasks);
