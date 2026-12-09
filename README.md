# Task API

A CRUD API for managing a to-do list, built with **Node.js**, **Express** and **SQLite** as part of the FlyRank Internship, Backend AI Engineering track.

- **A1 (Week 2):** CRUD endpoints with an in-memory array.
- **A2 (Week 3):** the in-memory array is replaced by a real **SQLite** database. The endpoints, request bodies and responses are exactly the same as in A1. Only the storage layer changed, and tasks now survive a server restart.

---

## How to install & run

```bash
# 1. Clone the repo
git clone https://github.com/Fragkage/TODO---CRUD-API.git
cd TODO---CRUD-API

# 2. Install dependencies
npm install

# 3. Start the server
npm start          # or: npm run dev  (auto-restarts with nodemon)
```

The server starts on **http://localhost:8000**. Interactive docs are at **http://localhost:8000/docs**.

On the first run the app creates `tasks.db`, creates the `tasks` table, and inserts three example tasks. Later runs reuse the same file and never insert the examples again.

---

## Why SQLite?

- **No setup:** SQLite is just a library. There's no database server to install or run.
- **One file:** the whole database lives in `tasks.db`, which makes it easy to inspect, back up or delete.
- **Real SQL:** it's a proper relational database, so the queries learned here (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `WHERE`, `COUNT`) carry over directly to PostgreSQL or MySQL later.
- It's a good fit for a small single-server API like this one.

I used [`better-sqlite3`](https://github.com/WiseLibs/better-sqlite3) because it's fast and has a simple synchronous API.

## Where is the database stored?

In **`tasks.db` in the project root** (next to `server.js`). It's created automatically if it's missing and is listed in `.gitignore`, so every clone starts with a fresh database. You can point to a different file with the `DB_FILE` environment variable.

## How the code is organised

| File | Responsibility |
|------|----------------|
| `server.js` | Express routes, validation and HTTP status codes (the **API layer**) |
| `db.js` | Opening the database, creating the table, seeding, and every SQL query (the **data layer**) |
| `openapi.json` | OpenAPI spec that powers Swagger UI |

Because all SQL lives in `db.js`, the routes don't know or care where the data is stored. Moving to PostgreSQL later only means rewriting `db.js`.

### Table schema

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT    NOT NULL,
  done  INTEGER NOT NULL DEFAULT 0   -- 0 = false, 1 = true
);
```

SQLite has no real boolean type, so `done` is stored as `0`/`1` and converted back to `true`/`false` in API responses.

---

## Endpoints

| Method | Path | Description | Success | Error |
|--------|------|-------------|---------|-------|
| GET | `/` | API info | 200 | — |
| GET | `/health` | Health check | 200 | — |
| GET | `/tasks` | List all tasks | 200 | 400 if `done` isn't `true`/`false` |
| GET | `/tasks/:id` | Get a single task by id | 200 | 404 if id doesn't exist |
| POST | `/tasks` | Create a new task | 201 | 400 if `title` missing/empty |
| PUT | `/tasks/:id` | Update a task's `title` and/or `done` | 200 | 400 invalid body · 404 unknown id |
| DELETE | `/tasks/:id` | Delete a task | 204 | 404 if id doesn't exist |
| GET | `/stats` | Total / completed / pending counts | 200 | — |

### Optional extras implemented

- **Search:** `GET /tasks?search=milk` uses SQL `LIKE`
- **Filter:** `GET /tasks?done=true` uses a SQL `WHERE` clause
- **Stats:** `GET /stats` is counted in SQL with `COUNT()` / `SUM()`, not in JavaScript

### Task shape

```json
{ "id": 1, "title": "Buy milk", "done": false }
```

### Example

```bash
curl -i -X POST http://localhost:8000/tasks -H "Content-Type: application/json" -d '{"title":"Buy milk"}'
```

```
HTTP/1.1 201 Created
{"id":4,"title":"Buy milk","done":false}
```

---

## Persistence check

1. `POST /tasks` with `{"title": "Survive a restart"}`
2. Stop the server (Ctrl+C) and start it again with `npm start`
3. `GET /tasks`: the new task is still there, and the three example tasks were not inserted a second time.

---

## Exploring the database with SQL

I opened `tasks.db` in **DB Browser for SQLite** and ran queries by hand. The API reflected each change immediately.

![tasks.db open in DB Browser for SQLite](docs/db-browser.png)

Example query I ran, which lists only completed tasks:

```sql
SELECT * FROM tasks WHERE done = 1;
```

Other queries tried:

```sql
SELECT * FROM tasks;
SELECT COUNT(*) FROM tasks;
UPDATE tasks SET done = 1;
DELETE FROM tasks WHERE done = 1;
```

---

## Tech stack

- **Node.js** + **Express 5**: server & routing
- **SQLite** via **better-sqlite3**: storage
- **swagger-ui-express**: interactive API docs from `openapi.json`

---

## AI assistance

In line with the FlyRank honest-work policy: the SQLite migration in this assignment (`db.js`, the route changes in `server.js`, and this README) was written with help from **Claude (Anthropic)**. I reviewed the code, ran it locally, and checked every endpoint and the restart behaviour myself.
