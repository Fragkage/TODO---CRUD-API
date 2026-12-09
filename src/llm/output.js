// A model's answer is untrusted input from outside the system: parse it, then validate it.
import { ClassifyOutput, describeIssues } from './schema.js';

// Models like to wrap JSON in ```json fences or say "Sure! Here's the JSON:" first.
// Strip that, find the object, JSON.parse it. Returns { ok, value } or { ok: false, error }.
export function parseModelJson(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'empty response' };

  const unfenced = text.replace(/```(?:json)?/gi, '');
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end <= start) return { ok: false, error: 'no JSON object found in the response' };

  try {
    return { ok: true, value: JSON.parse(unfenced.slice(start, end + 1)) };
  } catch (err) {
    return { ok: false, error: `invalid JSON: ${err.message}` };
  }
}

// Parse + validate against the schema. A well-formed object with a category we never allowed
// is still a failure, and this is where it gets caught.
export function checkModelOutput(text) {
  const parsed = parseModelJson(text);
  if (!parsed.ok) return parsed;
  const result = ClassifyOutput.safeParse(parsed.value);
  if (!result.success) return { ok: false, error: `schema: ${describeIssues(result.error)}` };
  return { ok: true, value: result.data };
}
