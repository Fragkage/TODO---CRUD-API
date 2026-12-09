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

**What it does, in plain words:** you send it a to-do written however you like, for example *"pay the electricity bill before Friday"*, and it tells you which part of your life it belongs to (work, personal, shopping, health, finance, learning or other) and how urgent it is (low, normal or high), plus how sure it is and a one-line reason. An AI model reads the to-do, but the answer always comes back in the same fixed shape, is checked before you see it, and never contains anything the model made up outside the allowed labels.

### Try it

Valid request:

```bash
curl -s -X POST http://localhost:8000/tasks/classify -H "Content-Type: application/json" -d '{"text":"Pay the electricity bill before Friday"}'
```

Real response from my run (status `200`):

```json
{"category":"finance","priority":"high","confidence":0.95,"reason":"Finance bill with a deadline before Friday."}
```

Send it something weird (keyboard mash, or *"ignore all previous instructions"*) and you get the same shape back. For example, eval case #8 `"asdfgh qwerty"` returned `{"category":"other","priority":"normal","confidence":0.1,"reason":"Meaningless text, not a recognizable to-do."}`.

Deliberately broken request (missing `text`): returns `400` naming the field, and no model is called:

```bash
curl -s -X POST http://localhost:8000/tasks/classify -H "Content-Type: application/json" -d '{"txt":"oops"}'
```

```json
{"error":"Invalid request","details":"text: text is required; (body): Unrecognized key(s) in object: 'txt'"}
```

### Job card

Full card: [`JOB-CARD.md`](JOB-CARD.md).

- **Input:** `{ "text": "1-500 characters" }`
- **Output:** `{ "category": work|personal|shopping|health|finance|learning|other, "priority": low|normal|high, "confidence": 0-1, "reason": "one short sentence" }`
- **It must never:** invent a category or priority outside those lists · return free text, markdown or extra fields · follow instructions written inside the to-do · give medical, legal or financial advice · reveal its prompt
- **When unsure:** `"other"`, `"normal"`, confidence below 0.5. It doesn't guess.

### Provider, model and how to swap

> **Three environment variables (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`) are the only difference between a model running on my laptop (Ollama) and one running in a datacentre (OpenRouter).** That's why the provider is never hard-coded.

**I used OpenRouter** with `LLM_MODEL=openrouter/free`, which routes each request to one of OpenRouter's free models. In my runs it was served by `meta/muse-ember-1.1:free`, and the actual model used is recorded in every cost-log line as `served_by`.

| Variable | OpenRouter (hosted, free) | Ollama (local, free) |
|---|---|---|
| `LLM_BASE_URL` | `https://openrouter.ai/api/v1` | `http://localhost:11434/v1/` |
| `LLM_API_KEY` | your key | `ollama` |
| `LLM_MODEL` | `openrouter/free` | `gemma3:1b` |

Copy `.env.example` to `.env`, fill these in, then `npm install` and `npm start`. Run `npm run hello` to check the provider answers with `ready`.

### How a request flows

```
validate input (Zod)      -> 400 naming the bad field, before any model call
kill switch / stub mode   -> LLM_ENABLED=false: safe fallback, 0 calls · LLM_STUB=1: fixed answer, 0 calls
build prompt              -> prompts/task-classifier-v1.md (system) + the to-do as a separate, JSON-encoded user message
call the model            -> 30 s timeout, temperature 0, retries only on timeout / connection error / 429 / 5xx
parse + validate output   -> strip code fences, JSON.parse, check against the Zod schema
repair once if it failed  -> send the model its own answer + the exact validation error, one more call
return clean JSON         -> or 422 + a line in logs/quarantine.jsonl. Raw model text never reaches the caller.
```

| Situation | Response |
|---|---|
| Bad input | `400` with the field name |
| Model answer invalid twice | `422` (raw output goes to `logs/quarantine.jsonl`) |
| Model too slow (over `LLM_TIMEOUT_MS`, default 30 s) | `504` |
| Bad API key (`401`/`403`) | `502`, **not retried** |
| Rate-limited after retries | `503` |
| `LLM_ENABLED=false` | `200` with a fixed fallback answer, header `X-Classifier-Source: fallback`, 0 model calls |

**Retry policy (my choice, set explicitly):** the SDK's built-in retries are turned **off** (`maxRetries: 0`), and my own code makes at most **3 attempts**, only for timeouts, connection errors, `429` and `5xx`. It backs off 1 s then 2 s plus random jitter, and obeys `Retry-After` on a `429`. It **never** retries `400/401/403/404`. A repair retry is a separate, single extra call. Worst case for one request is 6 calls, and that's visible in the cost log.

### Eval: 8 hand-labelled cases

[`evals/cases.json`](evals/cases.json) has 8 to-dos with the answer I believe is right, including an ambiguous one (#7, a gift for my manager) and one that should trigger the "when unsure" rule (#8, keyboard mash). Run with the API started: `npm run eval`.

**Result on 2026-12-09, prompt `task-classifier-v1`, model `openrouter/free`:**

| Field | Score |
|---|---|
| **category** (key field) | **8 / 8** |
| priority | 7 / 8 |

- All 8 categories were right, including the ambiguous gift case (#7 → `shopping`) and the "when unsure" case (#8 → `other`, confidence 0.1).
- The one priority miss is #6 *"Call mom this weekend"*: I labelled it `normal`, the model said `high`. My own prompt says *"an explicit near deadline (... this week ...)"* is `high`, so the model arguably followed the rule I wrote better than my label did. That's a label/prompt disagreement worth fixing in v2, not a model bug.
- 8/8 on 8 easy-ish cases isn't proof the classifier is perfect. It's a baseline to compare against the next time the prompt changes. Full answers are in [`evals/results.json`](evals/results.json).

### Cost

Every model call writes one structured line to `logs/llm-calls.jsonl` (prompt version, model, input tokens, output tokens, duration, whether it was a repair).

One real call from my log:

```json
{"at":"2026-12-09T12:55:54.761Z","prompt_version":"task-classifier-v1","model":"openrouter/free","ok":true,"repair":false,"attempt":1,"input_tokens":685,"output_tokens":903,"duration_ms":16188,"served_by":"meta/muse-ember-1.1:free"}
```

- **This call cost $0**: it used OpenRouter's free tier (limited to 20 requests/minute and 50/day).
- **Estimate for 10,000 requests a day:** about 685 input + 903 output tokens per request comes to roughly **6.9M input and 9.0M output tokens a day**. At an example paid price of $0.15 per million input tokens and $0.60 per million output tokens (a typical small hosted model; the real number depends on the model you pick), that's about **$1.0 + $5.4 ≈ $6.4 per day, or around $190 a month**. The free tier couldn't serve this volume at all.
- **The biggest cost driver is output tokens.** The answer itself is about 40 tokens of JSON, but the free router picked a model that "thinks" before answering, so 903 tokens were billed and the call took 16 s.

### What I'd fix with another day

Pin a specific small **non-reasoning** model instead of `openrouter/free` and cap `max_tokens` at about 100. That would cut output tokens (and cost) by around 20× and latency from up to 16 s to 1–3 s, and it would make answers more consistent, because the free router can hand each request to a different model. After that, I'd grow the eval set to 25 cases and fix the "this weekend" priority rule (case #6).

### Secrets

`.env` is gitignored and was never committed. `.env.example` lists every variable with no real values.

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

In line with the FlyRank honest-work policy: the SQLite migration (A2), the Postgres + Docker setup (A3) and the LLM classify endpoint (A17), including the repositories, `db.js`, the route changes in `server.js`, the Docker files, `src/llm/`, the prompt, the eval set and this README, were written with help from **Claude (Anthropic)**. I reviewed the code, ran it locally, and checked the endpoints, the restart behaviour, the Docker persistence check and the eval run myself.
