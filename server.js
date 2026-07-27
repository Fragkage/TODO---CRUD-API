import express from 'express'
const PORT = 8000
const app = express()

const data = {
    name: "Task API",
    version: "1.0",
    endpoint: ["/tasks"]
} 

const health = {
    "status": "ok"
}

// ENDPOINTS

app.get('/', (req, res) => {
  res.json(data);
});

app.get('/health', (req, res) => {
    res.json(health)
})
app.listen(PORT, () => console.log(`Listening on port ${PORT}`)) 