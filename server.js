import express from 'express'
const PORT = 8000
const app = express()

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
app.listen(PORT, () => console.log(`Listening on port ${PORT}`)) 