// The whole job: prompt -> model -> parse + validate -> repair once -> clean answer or quarantine.
import { appendFile, mkdir } from 'fs/promises';
import { buildMessages, PROMPT_ID } from './prompt.js';
import { complete } from './client.js';
import { checkModelOutput } from './output.js';

const QUARANTINE_FILE = 'logs/quarantine.jsonl';

export class ModelOutputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ModelOutputError';
  }
}

async function quarantine(entry) {
  await mkdir('logs', { recursive: true });
  await appendFile(QUARANTINE_FILE, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

// Returns a schema-valid answer, or throws ModelOutputError (-> 422) after exactly one repair attempt.
export async function classifyTask(text) {
  const messages = buildMessages(text);

  const first = await complete(messages, { repair: false });
  const firstCheck = checkModelOutput(first);
  if (firstCheck.ok) return firstCheck.value;

  // Repair once, and only once: same prompt, plus the broken answer and the exact reason it was rejected.
  const repairMessages = [
    ...messages,
    { role: 'assistant', content: first },
    {
      role: 'user',
      content: `Your previous answer was rejected for this reason: ${firstCheck.error}. ` +
        'Return only corrected JSON matching the schema.',
    },
  ];
  const second = await complete(repairMessages, { repair: true });
  const secondCheck = checkModelOutput(second);
  if (secondCheck.ok) return secondCheck.value;

  // Give up cleanly: log the raw output for a human to look at, never return it to the caller.
  await quarantine({
    prompt_version: PROMPT_ID,
    input: text,
    attempts: [
      { output: first, error: firstCheck.error },
      { output: second, error: secondCheck.error },
    ],
  });
  throw new ModelOutputError(secondCheck.error);
}
