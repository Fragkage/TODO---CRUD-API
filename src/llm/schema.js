// The contract, written down in code BEFORE any model is called (from JOB-CARD.md).
import { z } from 'zod';

export const CATEGORIES = ['work', 'personal', 'shopping', 'health', 'finance', 'learning', 'other'];
export const PRIORITIES = ['low', 'normal', 'high'];

// What the caller must send. Checked before anything else, so bad requests never cost a model call.
export const ClassifyInput = z.object({
  text: z.string({ required_error: 'text is required', invalid_type_error: 'text must be a string' })
    .trim()
    .min(1, 'text must not be empty')
    .max(500, 'text must be at most 500 characters'),
}).strict();

// What the endpoint returns, every time: same four fields, closed lists, nothing free-form
// except the one short reason the job card allows.
export const ClassifyOutput = z.object({
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).max(200),
}).strict();

// Zod issues -> "text: text must not be empty; foo: Unrecognized key(s) in object: 'foo'"
export const describeIssues = (error) =>
  error.issues.map((i) => `${i.path.join('.') || '(body)'}: ${i.message}`).join('; ');
