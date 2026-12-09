// POST /tasks/classify: free-text to-do in, { category, priority, confidence, reason } out.
import { Router } from 'express';
import { ClassifyInput, ClassifyOutput, describeIssues } from '../llm/schema.js';
import { classifyTask, ModelOutputError } from '../llm/classify.js';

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

  try {
    const answer = await classifyTask(input.data.text);
    res.set('X-Classifier-Source', 'model');
    return res.json(answer); // always the schema-shaped object, never raw model text
  } catch (err) {
    if (err instanceof ModelOutputError) {
      return res.status(422).json({
        error: 'The model could not produce a valid classification (after one repair attempt).',
        details: err.message,
      });
    }
    console.error('classify failed:', err.message);
    return res.status(502).json({ error: 'The AI provider request failed.' });
  }
});
