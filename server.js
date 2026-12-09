import 'dotenv/config' // load .env before any module reads process.env
import express from 'express'
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'fs';
import { classifyRouter } from './src/routes/classify.js';
import { getAllTasks, getTask, createTask, updateTask, deleteTask, getStats, storageName, closeStorage } from './db.js';

const PORT = process.env.PORT || 8000
const app = express()
app.use(express.json())
app.use(classifyRouter) // A17: POST /tasks/classify (LLM-backed)

const openapiSpec = JSON.parse(readFileSync('./openapi.json', 'utf-8'));

const data = {
    name: "Task API",
    version: "2.0",
    endpoints: ["/tasks", "/stats"]
}

// ids are positive 32-bit integers; anything else (e.g. /tasks/abc) can't exist
const isValidId = (id) => Number.isInteger(id) && id > 0 && id <= 2147483647

const health = {
    "status": "ok"
}

// ENDPOINTS
// Same URLs, request bodies and responses as A1. Storage lives behind db.js (SQLite or Postgres).

app.get('/', (req, res) => {
  res.json(data);
});

app.get('/health', (req, res) => {
  res.json({ ...health, storage: storageName })
})

// Optional filters: /tasks?search=milk  and  /tasks?done=true
app.get('/tasks', async (req, res) => {
  const { search, done } = req.query
  const filters = { search }
  if (done !== undefined) {
    if (done !== 'true' && done !== 'false') {
      return res.status(400).json({ error: 'done must be true or false' })
    }
    filters.done = done === 'true'
  }
  res.json(await getAllTasks(filters));
})

app.get('/stats', async (req, res) => {
  res.json(await getStats())
})

app.get('/tasks/:id', async (req, res) => {
  let id = Number(req.params.id)
  if (!isValidId(id)) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` })
  }
  const task = await getTask(id);

  if (!task) {
    return res.status(404).json({error : `Task ${id} not found`})
  }
  res.json(task);
})

app.post('/tasks', async (req, res) => {
  const { title } = req.body ?? {}

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ Error: "Title is required!"})
  }

  const newTask = await createTask(title.trim());
  res.status(201).json(newTask);
})

app.put('/tasks/:id', async (req,res) => {
  let id = Number(req.params.id)
  if (!isValidId(id)) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` })
  }
  const task = await getTask(id)

  if (!task){
    return res.status(404).json({error: `Task ${id} not found.`} )
  }

  const { title, done } = req.body ?? {}
  if (title === undefined && done === undefined) {
    return res.status(400).json({error: 'Provide title and/or done'})
  }
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return res.status(400).json({error: 'title must be a non-empty string'})
  }
  if (done !== undefined && typeof done !== 'boolean') {
    return res.status(400).json({error: 'done must be true or false'})
  }

  res.json(await updateTask(id, { title: title?.trim(), done }))
})

app.delete('/tasks/:id', async (req, res) => {
  let id = Number(req.params.id)
  if (!isValidId(id)) {
    return res.status(404).json({ error: `Task ${req.params.id} not found` })
  }

  if (!(await deleteTask(id))) {
    return res.status(404).json({ error: `Task ${id} not found.` });
  }
  res.status(204).end();
})

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

// Errors as JSON, never an HTML page with a stack trace.
// Malformed JSON bodies (e.g. a broken curl quote) are the caller's mistake -> 400.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' })
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' })
  }
  console.error(err)
  res.status(500).json({ error: 'Internal server error' })
})

const server = app.listen(PORT, () => console.log(`Listening on port ${PORT}`))

// Shut down cleanly when Docker (SIGTERM) or Ctrl+C (SIGINT) stops the app
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(async () => {
      await closeStorage()
      process.exit(0)
    })
  })
}
