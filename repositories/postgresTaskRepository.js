// Postgres implementation of the task repository (A3).
// Same methods and same return shapes as sqliteTaskRepository.js, so server.js didn't change.

import { readFile } from 'fs/promises';
import pg from 'pg';

const INIT_SQL = new URL('../sql/init.sql', import.meta.url);

export async function createPostgresTaskRepository(connectionString) {
  const pool = new pg.Pool({ connectionString });

  // Wait for Postgres to accept connections (useful on a cold `docker compose up`).
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('SELECT 1');
      break;
    } catch (err) {
      if (attempt >= 10) throw err;
      console.log(`Waiting for Postgres (attempt ${attempt})...`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  // Create the table and seed it on first run. Safe to run on every start.
  await pool.query(await readFile(INIT_SQL, 'utf-8'));

  const toTask = (row) => row && { id: row.id, title: row.title, done: row.done };
  const getTask = async (id) =>
    toTask((await pool.query('SELECT id, title, done FROM tasks WHERE id = $1', [id])).rows[0]);

  return {
    name: 'postgres',

    async getAllTasks({ search, done } = {}) {
      const where = [];
      const params = [];
      if (search) { params.push(`%${search}%`); where.push(`title ILIKE $${params.length}`); }
      if (done !== undefined) { params.push(done); where.push(`done = $${params.length}`); }
      const sql = 'SELECT id, title, done FROM tasks' +
        (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY id';
      return (await pool.query(sql, params)).rows.map(toTask);
    },

    getTask,

    async createTask(title) {
      const { rows } = await pool.query(
        'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, done', [title]);
      return toTask(rows[0]);
    },

    async updateTask(id, { title, done }) {
      // COALESCE keeps the old value when a field isn't provided.
      const { rows } = await pool.query(
        `UPDATE tasks
            SET title = COALESCE($2, title),
                done  = COALESCE($3, done)
          WHERE id = $1
      RETURNING id, title, done`,
        [id, title ?? null, done ?? null]);
      return toTask(rows[0]);
    },

    async deleteTask(id) {
      return (await pool.query('DELETE FROM tasks WHERE id = $1', [id])).rowCount > 0;
    },

    async getStats() {
      const { rows } = await pool.query(`
        SELECT COUNT(*)::int                     AS total,
               COUNT(*) FILTER (WHERE done)::int AS completed
          FROM tasks`);
      const { total, completed } = rows[0];
      return { total, completed, pending: total - completed };
    },

    async close() { await pool.end(); },
  };
}
