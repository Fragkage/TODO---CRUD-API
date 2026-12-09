// POST /tasks/classify: free-text to-do in, { category, priority, confidence, reason } out.
import { Router } from 'express';
import { ClassifyInput, ClassifyOutput, describeIssues } from '../llm/schema.js';
import { buildMessages } from '../llm/prompt.js';
import { complete } from '../llm/client.js';

export const classifyRouter = Router();

// Stub mode: LLM_STUB=1 returns a fixed, schema-valid answer without calling any model.
// Lets the endpoint be built and tested without spending quota.
const STUB_ANSWER = ClassifyOutput.parse({
  category: 'other',
  priority: 'normal',
  confidence: 0.5,
  reason: 'Stub mode: no model was called.',
});

classifyRouter.post('/tasks/classify', async (req, res) => {
  // 1. Validate the input first. Every rejected request is a model call we didn't pay for.
  const input = ClassifyInput.safeParse(req.body ?? {});
  if (!input.success) {
    return res.status(400).json({ error: 'Invalid request', details: describeIssues(input.error) });
  }

  if (process.env.LLM_STUB === '1') {
    res.set('X-Classifier-Source', 'stub');
    return res.json(STUB_ANSWER);
  }

  // Stage 2: call the model with the versioned prompt and (for now) return what it said.
  const raw = await complete(buildMessages(input.data.text));
  res.set('X-Classifier-Source', 'model');
  return res.json({ raw });
});
