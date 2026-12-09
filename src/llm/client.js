// The only file that knows how to talk to a model provider.
// Provider = three env vars: LLM_BASE_URL, LLM_API_KEY, LLM_MODEL.
//
// Production rules:
// - a real timeout (the SDK default is 10 minutes, which isn't a timeout)
// - the SDK's own retries are OFF (maxRetries: 0) and we retry ourselves, so it's explicit
//   how many calls happen: at most 3 attempts, only on timeouts, connection errors, 429 and 5xx.
//   Never on 400/401/403/404: a bad key is still a bad key four seconds later.
// - one structured cost-log line per model call
import OpenAI from 'openai';
import { appendFile, mkdir } from 'fs/promises';
import { PROMPT_ID } from './prompt.js';

export const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 30_000);
const MAX_ATTEMPTS = 3;            // 1 call + up to 2 retries
const BACKOFF_MS = [1000, 2000];   // then each plus up to 250 ms of random jitter
const COST_LOG = 'logs/llm-calls.jsonl';
const { APIError, APIConnectionError, APIConnectionTimeoutError } = OpenAI; // the SDK's error classes

// Thrown when the provider fails in a way the caller should hear about.
export class ProviderError extends Error {
  constructor(message, { status = null, timedOut = false } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.timedOut = timedOut;
  }
}

let client;
function getClient() {
  client ??= new OpenAI({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
    timeout: TIMEOUT_MS,
    maxRetries: 0, // our own retry policy below, never the SDK's silent default of 2
  });
  return client;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isRetryable(err) {
  if (err instanceof APIConnectionTimeoutError || err instanceof APIConnectionError) return true;
  if (err instanceof APIError) return err.status === 429 || (err.status >= 500 && err.status <= 599);
  return false;
}

// Obey Retry-After on a 429 instead of guessing (capped at 10 s so a request can't hang).
function retryAfterMs(err) {
  const h = err?.headers;
  const value = typeof h?.get === 'function' ? h.get('retry-after') : h?.['retry-after'];
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, 10_000) : null;
}

async function logCall(entry) {
  const line = { at: new Date().toISOString(), prompt_version: PROMPT_ID, model: process.env.LLM_MODEL, ...entry };
  console.log('[llm]', JSON.stringify(line));
  try {
    await mkdir('logs', { recursive: true });
    await appendFile(COST_LOG, JSON.stringify(line) + '\n');
  } catch { /* logging must never break the request */ }
}

// Send messages, get back the raw text the model wrote.
export async function complete(messages, { repair = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    try {
      const res = await getClient().chat.completions.create({
        model: process.env.LLM_MODEL,
        messages,
        temperature: 0, // same input -> same answer, not creativity
      });
      await logCall({
        ok: true,
        repair,
        attempt,
        input_tokens: res.usage?.prompt_tokens ?? null,
        output_tokens: res.usage?.completion_tokens ?? null,
        duration_ms: Date.now() - started,
        served_by: res.model ?? null, // openrouter/free picks a real model behind the scenes
      });
      return res.choices?.[0]?.message?.content ?? '';
    } catch (err) {
      const status = err instanceof APIError ? err.status ?? null : null;
      const timedOut = err instanceof APIConnectionTimeoutError;
      const retry = isRetryable(err) && attempt < MAX_ATTEMPTS;
      await logCall({
        ok: false,
        repair,
        attempt,
        status,
        error: timedOut ? `timeout after ${TIMEOUT_MS} ms` : err.message,
        duration_ms: Date.now() - started,
        will_retry: retry,
      });
      if (!retry) {
        throw new ProviderError(timedOut ? `The model did not answer within ${TIMEOUT_MS / 1000} s.` : err.message,
          { status, timedOut });
      }
      const wait = retryAfterMs(err) ?? BACKOFF_MS[attempt - 1] + Math.floor(Math.random() * 250);
      await sleep(wait);
    }
  }
}
