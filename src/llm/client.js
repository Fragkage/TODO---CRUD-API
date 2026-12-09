// The only file that knows how to talk to a model provider.
// Provider = three env vars: LLM_BASE_URL, LLM_API_KEY, LLM_MODEL.
import OpenAI from 'openai';

let client;
function getClient() {
  client ??= new OpenAI({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
  });
  return client;
}

// Send messages, get back the raw text the model wrote.
export async function complete(messages) {
  const res = await getClient().chat.completions.create({
    model: process.env.LLM_MODEL,
    messages,
    temperature: 0, // same input -> same answer, not creativity
  });
  return res.choices?.[0]?.message?.content ?? '';
}
