// POST /tasks/classify: free-text to-do in, { category, priority, confidence, reason } out.
import { Router } from 'express';
import { ClassifyInput, ClassifyOutput, describeIssues } from '../llm/schema.js';
import { classifyTask, ModelOutputError } from '../llm/classify.js';
import { ProviderError } from '../llm/client.js';

export const classifyRouter = Router();

// Stub mode: LLM_STUB=1 returns a fixed, schema-valid answer without calling any model.
// Lets the endpoint be built and tested without spending quota.
const STUB_ANSWER = ClassifyOutput.parse({
  category: 'other',
  priority: 'normal',
  confidence: 0.5,
  reason: 'Stub mode: no model was called.',
});

// Kill switch: LLM_ENABLED=false turns the AI off without a deploy (outage, bill spike, bad answers).
// The endpoint then answers instantly with this safe, deterministic fallback. Zero model calls.
const FALLBACK_ANSWER = ClassifyOutput.parse({
  category: 'other',
  priority: 'normal',
  confidence: 0,
  reason: 'AI classification is switched off; please categorise this task manually.',
});

classifyRouter.post('/tasks/classify', async (req, res) => {
  // 1. Validate the input first. Every rejected request is a model call we didn't pay for.
  const input = ClassifyInput.safeParse(req.body ?? {});
  if (!input.success) {
    return res.status(400).json({ error: 'Invalid request', details: describeIssues(input.error) });
  }

  if (process.env.LLM_ENABLED === 'false') {
    res.set('X-Classifier-Source', 'fallback');
    return res.json(FALLBACK_ANSWER);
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
    if (err instanceof ProviderError) {
      if (err.timedOut) {
        return res.status(504).json({ error: err.message + ' Please try again.' });
      }
      if (err.status === 401 || err.status === 403) {
        return res.status(502).json({ error: 'The AI provider rejected our credentials. Check LLM_API_KEY.' });
      }
      if (err.status === 429) {
        return res.status(503).json({ error: 'The AI provider is rate-limiting us. Please try again later.' });
      }
      return res.status(502).json({ error: 'The AI provider request failed.', details: err.message });
    }
    console.error('classify failed:', err);
    return res.status(500).json({ error: 'Unexpected error while classifying.' });
  }
});
