// Data layer: every SQL query lives here. server.js never touches SQL directly,
// so swapping SQLite for another database later only changes this file.
import Database from 'better-sqlite3';

const DB_FILE = process.env.DB_FILE || 'tasks.db';

// Opens tasks.db, creating the file automatically if it doesn't exist yet.
const db = new Database(DB_FILE);

// Create the table only if it isn't there already (safe to run on every start).
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT    NOT NULL,
    done  INTEGER NOT NULL DEFAULT 0   -- SQLite has no boolean type: 0 = false, 1 = true
  )
`);

// Seed three example tasks, but only on the very first run (empty table).
const { count } = db.prepare('SELECT COUNT(*) AS count FROM tasks').get();
if (count === 0) {
  const insert = db.prepare('INSERT INTO tasks (title, done) VALUES (?, ?)');
  insert.run('Buy milk', 0);
  insert.run('Walk the dog', 1);
  insert.run('Learn Express', 0);
}

// SQLite returns done as 0/1 — convert back to true/false so the API looks exactly like A1.
const toTask = (row) => row && { id: row.id, title: row.title, done: Boolean(row.done) };

export function getAllTasks({ search, done } = {}) {
  let sql = 'SELECT * FROM tasks';
  const where = [];
  const params = [];

  if (search) {
    where.push('title LIKE ?');
    params.push(`%${search}%`);
  }
  if (done !== undefined) {
    where.push('done = ?');
    params.push(done ? 1 : 0);
  }
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY id';

  return db.prepare(sql).all(...params).map(toTask);
}

export function getTask(id) {
  return toTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
}

export function createTask(title) {
  const result = db.prepare('INSERT INTO tasks (title, done) VALUES (?, 0)').run(title);
  return getTask(Number(result.lastInsertRowid));
}

export function updateTask(id, { title, done }) {
  if (title !== undefined) {
    db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title, id);
  }
  if (done !== undefined) {
    db.prepare('UPDATE tasks SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
  }
  return getTask(id);
}

// Returns true if a row was deleted, false if the id didn't exist.
export function deleteTask(id) {
  return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
}

export function getStats() {
  return db.prepare(`
    SELECT COUNT(*)                               AS total,
           COALESCE(SUM(done), 0)                 AS completed,
           COUNT(*) - COALESCE(SUM(done), 0)      AS pending
    FROM tasks
  `).get();
}
