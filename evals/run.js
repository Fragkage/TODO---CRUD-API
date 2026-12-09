// Runs the 8 hand-labelled cases in evals/cases.json through the real endpoint and scores them.
// Start the API first (npm start), then: npm run eval
// Costs 8+ model calls (more if repairs happen). On OpenRouter's free tier that's 8 of 50 per day.
import { readFile, writeFile } from 'fs/promises';

const API = process.env.EVAL_API_URL || 'http://localhost:8000';
const cases = JSON.parse(await readFile(new URL('./cases.json', import.meta.url), 'utf-8'));

const results = [];
for (const c of cases) {
  const started = Date.now();
  let status, body;
  try {
    const res = await fetch(`${API}/tasks/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: c.text }),
    });
    status = res.status;
    body = await res.json();
  } catch (err) {
    status = 'network-error';
    body = { error: err.message };
  }
  const categoryOk = status === 200 && body.category === c.expected.category;
  const priorityOk = status === 200 && body.priority === c.expected.priority;
  results.push({ ...c, status, got: body, category_ok: categoryOk, priority_ok: priorityOk, ms: Date.now() - started });
  console.log(`${categoryOk ? 'PASS' : 'FAIL'}  #${c.id}  expected ${c.expected.category}/${c.expected.priority}` +
    `  got ${body.category ?? status}/${body.priority ?? '-'}  (conf ${body.confidence ?? '-'})  "${c.text}"`);
}

const cat = results.filter((r) => r.category_ok).length;
const pri = results.filter((r) => r.priority_ok).length;
const summary = {
  date: new Date().toISOString().slice(0, 10),
  prompt_version: 'task-classifier-v1',
  model: process.env.LLM_MODEL ?? '(see server .env)',
  category_score: `${cat}/${results.length}`,
  priority_score: `${pri}/${results.length}`,
  failed_cases: results.filter((r) => !r.category_ok).map((r) => ({ id: r.id, text: r.text, expected: r.expected, got: r.got })),
};

console.log(`\nCategory (key field): ${summary.category_score}   Priority: ${summary.priority_score}`);
if (summary.failed_cases.length) console.log('Failed:', summary.failed_cases.map((f) => `#${f.id}`).join(', '));

await writeFile(new URL('./results.json', import.meta.url), JSON.stringify({ summary, results }, null, 2) + '\n');
console.log('Saved evals/results.json');
