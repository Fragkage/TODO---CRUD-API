// Picks the storage implementation. This is the ONLY place that decides where tasks live.
// server.js just calls these functions and never knows (or cares) which database is behind them.
//
//   DATABASE_URL set   -> Postgres repository   (A3, Docker)
//   DATABASE_URL unset -> SQLite repository     (A2, tasks.db file)

import 'dotenv/config';
import { createSqliteTaskRepository } from './repositories/sqliteTaskRepository.js';

let repo;
if (process.env.DATABASE_URL) {
  const { createPostgresTaskRepository } = await import('./repositories/postgresTaskRepository.js');
  repo = await createPostgresTaskRepository(process.env.DATABASE_URL);
} else {
  repo = await createSqliteTaskRepository(process.env.DB_FILE || 'tasks.db');
}

console.log(`Storage: ${repo.name}`);

export const storageName = repo.name;
export const getAllTasks = (filters) => repo.getAllTasks(filters);
export const getTask = (id) => repo.getTask(id);
export const createTask = (title) => repo.createTask(title);
export const updateTask = (id, changes) => repo.updateTask(id, changes);
export const deleteTask = (id) => repo.deleteTask(id);
export const getStats = () => repo.getStats();
export const closeStorage = () => repo.close();
