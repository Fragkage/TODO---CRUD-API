# Task API

A small in-memory CRUD API for managing a to-do list, built with **Node.js** and **Express** as part of the FlyRank Internship — Backend Track, Week 2 (Assignment A1).

The API supports creating, reading, updating, and deleting tasks, and is documented with interactive Swagger UI.

---

## How to install & run

```bash
# 1. Clone the repo
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# 2. Install dependencies
npm install

# 3. Start the server
node index.js
```

The server starts on **http://localhost:8000**.

> Note: data is stored in memory only — restarting the server resets the task list back to the 3 seeded examples. This is expected for this stage of the project (a real database is introduced in Week 3).

---

## Endpoints

| Method | Path | Description | Success | Error |
|--------|------|-------------|---------|-------|
| GET | `/` | API info | 200 | — |
| GET | `/health` | Health check | 200 | — |
| GET | `/tasks` | List all tasks | 200 | — |
| GET | `/tasks/:id` | Get a single task by id | 200 | 404 if id doesn't exist |
| POST | `/tasks` | Create a new task | 201 | 400 if `title` missing/empty |
| PUT | `/tasks/:id` | Update a task's `title` and/or `done` | 200 | 400 invalid body · 404 unknown id |
| DELETE | `/tasks/:id` | Delete a task | 204 | 404 if id doesn't exist |

### Task shape

```json
{
  "id": 1,
  "title": "Buy milk",
  "done": false
}
```

---

## Example request

```bash
curl -i -X POST http://localhost:8000/tasks -H "Content-Type: application/json" -d '{"title":"Buy milk"}'
```

```
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"id":4,"title":"Buy milk","done":false}
```

---

## Swagger UI

Interactive API documentation is available at **http://localhost:8000/docs** once the server is running — every endpoint can be tried directly from the browser via "Try it out."

![Swagger UI screenshot](<add-your-screenshot-path-here>)

---

## Tech stack

- **Node.js** + **Express** — server & routing
- **swagger-ui-express** — interactive API docs, served from a hand-written `openapi.json`
- In-memory array — storage (temporary; SQLite arrives in Week 3)

---

## Project structure

```
.
├── index.js         # server, routes, and CRUD logic
├── openapi.json      # OpenAPI spec powering Swagger UI
├── package.json
└── README.md
```
