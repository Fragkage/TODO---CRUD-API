import express from 'express'
const PORT = 8000
const app = express()
app.use(express.json())

import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'fs';

const openapiSpec = JSON.parse(readFileSync('./openapi.json', 'utf-8'));

const data = {
    name: "Task API",
    version: "1.0",
    endpoints: ["/tasks"]
} 

const health = {
    "status": "ok"
}

let tasks = [
  { id: 1, title: "Buy milk", done: false },
  { id: 2, title: "Walk the dog", done: true },
  { id: 3, title: "Learn Express", done: false }
];

// ENDPOINTS

app.get('/', (req, res) => {
  res.json(data);
});

app.get('/health', (req, res) => {
  res.json(health)
})

app.get('/tasks', (req, res) => {
  res.json(tasks);                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             
})

app.get('/tasks/:id', (req, res) => {
  let id = parseInt(req.params.id)
  const task = tasks.find(t => t.id === id);
  
  if (!task) {
    return res.status(404).json({error : `Task ${id} not found`})
  }
  res.json(task);
})

app.post('/tasks', (req, res) => {
  const { title } = req.body

  if (!title) {
    return res.status(400).json({ Error: "Title is required!"})
  }

  const newId = Math.max(...tasks.map(t => t.id)) + 1;
  const newTask = { id: newId, title, done: false };
  tasks.push(newTask);

  res.status(201).json(newTask);
})

app.put('/tasks/:id', (req,res) => {
  let id = parseInt(req.params.id)
  const task = tasks.find(t => t.id === id)

  if (!task){
    return res.status(404).json({error: `Task ${id} not found.`} )
  }

  const { title, done } = req.body
  if (title === undefined && done === undefined) {
    return res.status(400).json({error: 'Provide title and/or done'}
    )
  }

  if (title !== undefined) {
    task.title = title;
  }

  if (done !== undefined) {
    task.done = done;
  }
  res.json(task)
})

app.delete('/tasks/:id', (req, res) => {
  let id = parseInt(req.params.id)
  const task = tasks.find(t => t.id === id);

if (!task) {
  return res.status(404).json({ error: `Task ${id} not found.` });
}
  
tasks = tasks.filter(t => t.id !== id)
res.status(204).end();
})

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

app.listen(PORT, () => console.log(`Listening on port ${PORT}`)) 