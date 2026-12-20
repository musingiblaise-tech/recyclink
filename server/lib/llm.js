// Shared model plumbing. Every AI feature reads its configuration at call time,
// so a .env loaded at boot is honoured, and every provider speaks the
// OpenAI-compatible chat-completions shape.

export const ASSISTANT_SYSTEM = [
  'You are the SUKURA assistant for a circular-economy marketplace in Rwanda.',
  'Answer only from the records supplied. Never invent prices, quantities or statistics.',
  'If the records are insufficient, say so plainly and name what is missing.',
  'Reply in the language of the question, in at most 120 words, without markdown headings.',
].join(' ');

export const VISION_SYSTEM = [
  'You classify photographs of recyclable material for a Rwandan circular-economy marketplace.',
  'Answer with JSON only, no prose and no code fences, using this shape:',
  '{"category":"plastics|paper|metals|glass|textiles|e-waste|organic|wood|unknown",',
  '"subtype":"short specific name","confidence":0-100,"condition":"one short phrase",',
  '"evidence":"what in the image supports this, one sentence",',
  '"verification":"what a human must check before listing"}',
  'Use "unknown" when the image does not show enough. Never guess a polymer code or alloy.',
].join(' ');

// AI_LLM_CHAIN holds an ordered list of providers; the first that answers wins.

/* Providers fail in two ways: a bad key (permanent until someone fixes it) and an
   empty balance or a rate cap (temporary). Both are treated as a cooldown rather
   than a retry on every request, so a dead provider costs one failed call every
   few minutes instead of one per visitor. */
const COOLDOWN_MS = 5 * 60_000;
const FAILS_BEFORE_COOLDOWN = 2;
const health = new Map();

export function providerHealth() {
  const now = Date.now();
  return [...health.entries()].map(([name, h]) => ({
    name,
    failures: h.fails,
    cooling: h.until > now,
    retryAt: h.until > now ? new Date(h.until).toISOString() : null,
  }));
}

export function noteProviderFailure(name) {
  if (!name) return;
  const h = health.get(name) || { fails: 0, until: 0 };
  h.fails += 1;
  if (h.fails >= FAILS_BEFORE_COOLDOWN) h.until = Date.now() + COOLDOWN_MS;
  health.set(name, h);
}

export function noteProviderSuccess(name) {
  if (name) health.set(name, { fails: 0, until: 0 });
}

const cooling = (name) => {
  const h = health.get(name);
  return Boolean(h && h.until > Date.now());
};

export function providerChain() {
  const raw = process.env.AI_LLM_CHAIN;
  if (raw) {
    try {
      const list = JSON.parse(raw);
      const usable = (Array.isArray(list) ? list : []).filter((p) => p?.endpoint && p?.key && p?.model);
      if (usable.length) {
        const warm = usable.filter((p) => !cooling(p.name));
        return warm.length ? warm : usable;
      }
    } catch {
      console.error('[ai] AI_LLM_CHAIN is not valid JSON; falling back to AI_LLM_* settings.');
    }
  }
  if (process.env.AI_LLM_ENDPOINT && process.env.AI_LLM_KEY) {
    return [{
      name: 'external-llm',
      endpoint: process.env.AI_LLM_ENDPOINT,
      key: process.env.AI_LLM_KEY,
      model: process.env.AI_LLM_MODEL || 'gpt-4o-mini',
    }];
  }
  return [];
}

export const llmConfigured = () => providerChain().length > 0;

export const llmLabel = () => {
  const chain = providerChain();
  return chain.length ? `${chain[0].name} (${chain[0].model})` : 'sukura-rules';
};

export function visionProvider() {
  const endpoint = process.env.AI_VISION_ENDPOINT;
  const key = process.env.AI_VISION_KEY;
  const model = process.env.AI_VISION_MODEL;
  return endpoint && key && model ? { name: 'vision', endpoint, key, model } : null;
}

export async function chatCompletion(provider, messages, { maxTokens = 500, temperature = 0.2 } = {}) {
  const body = { model: provider.model, temperature, max_tokens: maxTokens, messages };
  if (provider.reasoningEffort) body.reasoning_effort = provider.reasoningEffort;
  const res = await fetch(provider.endpoint, {
    method: 'POST',
    headers: { authorization: `Bearer ${provider.key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${provider.name} responded ${res.status}`);
  const payload = await res.json();
  const text = payload?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${provider.name} returned an empty answer`);
  return text;
}

// Returns { answer, provider } or null when no provider is configured. Each
// provider in the chain is tried once, in order.
export async function askModel(question, grounding, system = ASSISTANT_SYSTEM, options = {}) {
  const chain = providerChain();
  if (!chain.length) return null;
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: `Question: ${question}\n\nRecords:\n${grounding}` },
  ];
  let lastError = null;
  for (const provider of chain) {
    try {
      const answer = await chatCompletion(provider, messages, options);
      noteProviderSuccess(provider.name);
      return { answer, provider: provider.name };
    } catch (err) {
      lastError = err;
      noteProviderFailure(provider.name);
      console.error(`[ai] ${err.message}; trying the next provider`);
    }
  }
  throw lastError || new Error('no provider answered');
}

function parseJsonReply(text) {
  const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < 0) return null;
  try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
}

export async function classifyImage(imageDataUrl, notes) {
  const provider = visionProvider();
  if (!provider) return null;
  const text = await chatCompletion(provider, [
    { role: 'system', content: VISION_SYSTEM },
    {
      role: 'user',
      content: [
        { type: 'text', text: notes ? `The supplier adds: ${notes}` : 'Classify this material.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ], { maxTokens: 400, temperature: 0 });
  const parsed = parseJsonReply(text);
  return parsed && typeof parsed.category === 'string' ? parsed : null;
}

// Vision call with a caller-supplied schema prompt, used by AI Transform.
export async function classifyImageWith(systemPrompt, imageDataUrl, note) {
  const provider = visionProvider();
  if (!provider) return null;
  const text = await chatCompletion(provider, [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: [
        { type: 'text', text: note || 'Read this photograph.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ], { maxTokens: 700, temperature: 0 });
  return parseJsonReply(text);
}
