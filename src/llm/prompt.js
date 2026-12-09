// Prompts live in files under prompts/, with a version in the file name, never as strings in a route.
import { readFileSync } from 'fs';

export const PROMPT_NAME = 'task-classifier';
export const PROMPT_VERSION = 'v1';
export const PROMPT_ID = `${PROMPT_NAME}-${PROMPT_VERSION}`;

const systemPrompt = readFileSync(new URL(`../../prompts/${PROMPT_ID}.md`, import.meta.url), 'utf-8');

// The user's to-do goes in its own user message, JSON-encoded, never glued into the system prompt.
// That keeps a wall between our instructions and their content (a cheap prompt-injection defence).
export function buildMessages(text) {
  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: JSON.stringify({ text }) },
  ];
}
