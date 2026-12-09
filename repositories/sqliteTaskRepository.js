// SQLite implementation of the task repository (the A2 storage).
// Every repository exposes the same async methods, so the routes never know which one they're using:
//   getAllTasks({ search, done }), getTask(id), createTask(title),
//   updateTask(id, { title, done }), deleteTask(id), getStats()

export async function createSqliteTaskRepository(file = 'tasks.db') {
  // Imported lazily so the Postgres setup doesn't need the native SQLite module installed.
  const { default: Database } = await import('better-sqlite3');
  const db = new Database(file); // creates the file if it's missing

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT    NOT NULL,
      done  INTEGER NOT NULL DEFAULT 0   -- SQLite has no boolean type: 0 = false, 1 = true
    )
  `);

  // Seed three example tasks only on the very first run (empty table).
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM tasks').get();
  if (count === 0) {
    const insert = db.prepare('INSERT INTO tasks (title, done) VALUES (?, ?)');
    insert.run('Buy milk', 0);
    insert.run('Walk the dog', 1);
    insert.run('Learn Express', 0);
  }

  const toTask = (row) => row && { id: row.id, title: row.title, done: Boolean(row.done) };
  const getTask = async (id) => toTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));

  return {
    name: 'sqlite',

    async getAllTasks({ search, done } = {}) {
      const where = [];
      const params = [];
      if (search) { where.push('title LIKE ?'); params.push(`%${search}%`); }
      if (done !== undefined) { where.push('done = ?'); params.push(done ? 1 : 0); }
      const sql = 'SELECT * FROM tasks' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY id';
      return db.prepare(sql).all(...params).map(toTask);
    },

    getTask,

    async createTask(title) {
      const result = db.prepare('INSERT INTO tasks (title, done) VALUES (?, 0)').run(title);
      return getTask(Number(result.lastInsertRowid));
    },

    async updateTask(id, { title, done }) {
      if (title !== undefined) db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title, id);
      if (done !== undefined) db.prepare('UPDATE tasks SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
      return getTask(id);
    },

    // true if a row was deleted, false if the id didn't exist
    async deleteTask(id) {
      return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
    },

    async getStats() {
      const row = db.prepare(`
        SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS completed FROM tasks
      `).get();
      return { total: row.total, completed: row.completed, pending: row.total - row.completed };
    },

    async close() { db.close(); },
  };
}
