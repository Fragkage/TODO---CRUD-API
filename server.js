import express from 'express'
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'fs';
import { getAllTasks, getTask, createTask, updateTask, deleteTask, getStats } from './db.js';

const PORT = 8000
const app = express()
app.use(express.json())

const openapiSpec = JSON.parse(readFileSync('./openapi.json', 'utf-8'));

const data = {
    name: "Task API",
    version: "2.0",
    endpoints: ["/tasks", "/stats"]
}

const health = {
    "status": "ok"
}

// ENDPOINTS
// Same URLs, request bodies and responses as A1 — only the storage changed (array -> SQLite, see db.js).

app.get('/', (req, res) => {
  res.json(data);
});

app.get('/health', (req, res) => {
  res.json(health)
})

// Optional filters: /tasks?search=milk  and  /tasks?done=true
app.get('/tasks', (req, res) => {
  const { search, done } = req.query
  const filters = { search }
  if (done !== undefined) {
    if (done !== 'true' && done !== 'false') {
      return res.status(400).json({ error: 'done must be true or false' })
    }
    filters.done = done === 'true'
  }
  res.json(getAllTasks(filters));
})

app.get('/stats', (req, res) => {
  res.json(getStats())
})

app.get('/tasks/:id', (req, res) => {
  let id = parseInt(req.params.id)
  const task = getTask(id);

  if (!task) {
    return res.status(404).json({error : `Task ${id} not found`})
  }
  res.json(task);
})

app.post('/tasks', (req, res) => {
  const { title } = req.body ?? {}

  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ Error: "Title is required!"})
  }

  const newTask = createTask(title.trim());
  res.status(201).json(newTask);
})

app.put('/tasks/:id', (req,res) => {
  let id = parseInt(req.params.id)
  const task = getTask(id)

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

  res.json(updateTask(id, { title: title?.trim(), done }))
})

app.delete('/tasks/:id', (req, res) => {
  let id = parseInt(req.params.id)

  if (!deleteTask(id)) {
    return res.status(404).json({ error: `Task ${id} not found.` });
  }
  res.status(204).end();
})

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

app.listen(PORT, () => console.log(`Listening on port ${PORT}`))
