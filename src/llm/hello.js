// Stage 0 smoke test: can we get one word out of a model from this machine?
// Run: node --env-file=.env src/llm/hello.js
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: process.env.LLM_BASE_URL, // OpenRouter: https://openrouter.ai/api/v1   Ollama: http://localhost:11434/v1/
  apiKey: process.env.LLM_API_KEY,   // OpenRouter: your key                       Ollama: the word "ollama"
});

const res = await client.chat.completions.create({
  model: process.env.LLM_MODEL,      // "openrouter/free" or "gemma3:1b"
  messages: [{ role: 'user', content: 'Reply with exactly the word: ready' }],
});
console.log(res.choices[0].message.content);
