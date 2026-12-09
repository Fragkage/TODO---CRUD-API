# Task API

A CRUD API for managing a to-do list, built with **Node.js**, **Express**, **SQLite** (A2) and **PostgreSQL in Docker** (A3) as part of the FlyRank Internship, Backend AI Engineering track.

- **A1 (Week 2):** CRUD endpoints with an in-memory array.
- **A2 (Week 3):** the in-memory array is replaced by a real **SQLite** database. The endpoints, request bodies and responses are exactly the same as in A1. Only the storage layer changed, and tasks now survive a server restart.
- **A9 (Week 5): the polite scraper** is in [`scraper/`](scraper/README.md). It's a separate project with its own README.
- **A3 (Week 3):** the API and **PostgreSQL** run together in **Docker**. One command, `docker compose up`, starts the whole stack. A Postgres repository replaced the SQLite one without changing the routes.

---

## How to run: the whole stack in Docker (A3)

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/Fragkage/TODO---CRUD-API.git
cd TODO---CRUD-API

cp .env.example .env        # then edit .env and set your own POSTGRES_PASSWORD
docker compose up --build   # starts Postgres + the API
```

- API: **http://localhost:8000** · Swagger docs: **http://localhost:8000/docs**
- `GET /health` returns `{"status":"ok","storage":"postgres"}`, which confirms the stack is using Postgres.
- Stop it with `Ctrl+C` or `docker compose down`. Your data stays in the `pgdata` volume. Only `docker compose down -v` deletes it.

## How to run: without Docker (A2, SQLite)

```bash
npm install
npm start          # or: npm run dev  (auto-restarts with nodemon)
```

If there's no `DATABASE_URL` in your `.env` (or no `.env` at all), the app uses the SQLite file `tasks.db`. On the first run it creates the file and the `tasks` table and inserts three example tasks. Later runs reuse the same file and never insert the examples again.

---

## A17: an LLM behind the API (`POST /tasks/classify`)

> **Three environment variables (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`) are the only difference between a model running on my laptop (Ollama) and one running in a datacentre (OpenRouter).** That's why the provider is never hard-coded.

See [`JOB-CARD.md`](JOB-CARD.md) for what the endpoint does and what it must never do.

### Try it

Valid request:

```bash
curl -s -X POST http://localhost:8000/tasks/classify -H "Content-Type: application/json" -d '{"text":"Pay the electricity bill before Friday"}'
```

Deliberately broken request (missing `text`): returns `400` naming the field, and no model is called:

```bash
curl -s -X POST http://localhost:8000/tasks/classify -H "Content-Type: application/json" -d '{"txt":"oops"}'
```

Set `LLM_STUB=1` to get a fixed, schema-valid answer without calling any model (for development).

---

## A3: Containerized stack with Postgres

### What's in the stack

| File | Purpose |
|------|---------|
| `docker-compose.yml` | Two services: `db` (Postgres 16 with a named volume `pgdata`) and `app` (this API). `app` waits for the database's health check before starting. |
| `Dockerfile` | Builds the API image (`node:22-slim`, production dependencies only). |
| `.env.example` | Template for the database credentials. Copy it to `.env`, which is **gitignored**, so real passwords never get committed. |
| `sql/init.sql` | Creates the `tasks` table and seeds three example tasks **only if the table is empty**. The app runs it on every start, and it's safe to repeat. |
| `repositories/postgresTaskRepository.js` | The Postgres repository. It uses the `pg` connection pool and parameterised queries (`$1`, `$2`, ...). |

### Configuration via `.env`

The connection string comes from the environment, never from code:

```
POSTGRES_USER=taskapi
POSTGRES_PASSWORD=...
POSTGRES_DB=tasks
DATABASE_URL=postgres://taskapi:...@localhost:5432/tasks
```

Inside Docker Compose, `DATABASE_URL` is built from the same variables but points at the service name `db` instead of `localhost`.

### Swapping storage: what changed and what didn't (honestly)

`db.js` is the only file that decides where tasks live. If `DATABASE_URL` is set, it loads the Postgres repository. Otherwise it loads the SQLite one. Both repositories expose the same methods (`getAllTasks`, `getTask`, `createTask`, `updateTask`, `deleteTask`, `getStats`) and return the same shapes.

- **Routes and responses: unchanged.** The A3 commit that adds Postgres and Docker doesn't touch `server.js` at all.
- **One honest caveat:** in A2 the SQLite calls were synchronous, but Postgres is a network database, so its calls are async. In a separate prep commit (*"A3 prep: move storage behind an async repository interface"*), I made the repository interface async and added `await` in the route handlers. That was a one-time refactor of the interface. After it, switching databases needs no route changes. You can see this with `git log --stat`.
- `SERIAL`/`BOOLEAN` replace SQLite's `AUTOINCREMENT`/`0-1` integers, and `ILIKE` replaces `LIKE` for case-insensitive search. Those details stay inside the repository.

### Persistence check (how I verified it)

1. `docker compose up --build` and confirm `GET /health` reports `"storage":"postgres"`.
2. Create two tasks:
   ```bash
   curl -X POST http://localhost:8000/tasks -H "Content-Type: application/json" -d '{"title":"Survive a restart"}'
   curl -X POST http://localhost:8000/tasks -H "Content-Type: application/json" -d '{"title":"Still here after compose down"}'
   ```
3. Restart only the app container: `docker compose restart app` → `GET /tasks` still shows both tasks.
4. Stop and remove **both containers**: `docker compose down` (the volume is kept), then `docker compose up` again → `GET /tasks` still shows both tasks, and the three example tasks were **not** inserted again.
5. To double-check at the database level:
   ```bash
   docker compose exec db psql -U taskapi -d tasks -c "SELECT * FROM tasks;"
   ```

![docker compose restart app, then down, then up: Postgres reuses the existing data and the app reconnects](docs/persistence-check.png)

The screenshot shows the run: `docker compose restart app`, then `docker compose down` (both containers and the network removed), then `docker compose up`. On the second start Postgres prints *"Database directory appears to contain a database; Skipping initialization"*. That means it reused the `pgdata` volume instead of creating a new database. The app then logs `Storage: postgres`.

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
| `db.js` | Chooses the storage (Postgres if `DATABASE_URL` is set, otherwise SQLite) |
| `repositories/sqliteTaskRepository.js` | SQLite table creation, seeding and queries (A2) |
| `repositories/postgresTaskRepository.js` | Postgres queries (A3) |
| `sql/init.sql` | Postgres schema + first-run seed |
| `openapi.json` | OpenAPI spec that powers Swagger UI |

Because all SQL lives in the repositories, the routes don't know or care where the data is stored.

### Table schema (SQLite, A2; the Postgres version is in `sql/init.sql`)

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

- **Search:** `GET /tasks?search=milk` uses SQL `LIKE` (SQLite) / `ILIKE` (Postgres)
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
- **PostgreSQL 16** via **pg**: storage in Docker (A3)
- **SQLite** via **better-sqlite3**: local storage without Docker (A2)
- **Docker** + **Docker Compose**: one-command stack
- **dotenv**: loads `.env`
- **swagger-ui-express**: interactive API docs from `openapi.json`

---

## AI assistance

In line with the FlyRank honest-work policy: the SQLite migration (A2) and the Postgres + Docker setup (A3), including the repositories, `db.js`, the route changes in `server.js`, the Docker files and this README, were written with help from **Claude (Anthropic)**. I reviewed the code, ran it locally, and checked every endpoint, the restart behaviour and the Docker persistence check myself.
