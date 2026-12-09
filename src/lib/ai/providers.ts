/**
 * Streaming adapters for the AI providers the assistant can use:
 *   - anthropic : Claude, via the official SDK
 *   - gemini    : Google Gemini, REST (generativelanguage.googleapis.com)
 *   - openai    : any OpenAI-compatible Chat Completions API
 *                 (OpenAI, Groq, DeepSeek, Mistral, OpenRouter, Together…)
 *
 * Every adapter yields plain text chunks and throws ProviderError with a
 * classified reason so the router can decide how long to rest the provider.
 */
import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

export type ProviderKind = 'anthropic' | 'gemini' | 'openai';
export interface ProviderConfig {
  id: string; kind: ProviderKind; label: string; model: string; baseUrl: string; apiKey: string; maxTokens: number;
}
export interface ChatTurn { role: 'user' | 'assistant'; content: string }
export interface GenerateArgs {
  /** Long, stable instructions + knowledge (cached where the provider supports it). */
  system: string;
  /** Short per-request context (language, current page). */
  context?: string;
  messages: ChatTurn[];
  maxTokens?: number;
  signal?: AbortSignal;
}

export type FailureReason = 'rate_limit' | 'quota' | 'auth' | 'overloaded' | 'server' | 'timeout' | 'network' | 'bad_request' | 'too_large' | 'refusal' | 'empty';

/** "Your prompt is too big for this model / plan" (context window or tokens-per-minute). */
const TOO_LARGE_RE = /too large|too long|context.?length|context window|maximum context|max(imum)? (input )?tokens|tokens per minute|\bTPM\b|prompt is too long|reduce the length|input.*exceeds/i;

export class ProviderError extends Error {
  constructor(public reason: FailureReason, message: string, public status?: number, public retryAfterSec?: number) {
    super(message);
    this.name = 'ProviderError';
  }
}

const QUOTA_RE = /quota|credit|billing|insufficient|exceeded your|balance|payment|RESOURCE_EXHAUSTED|plan|used up|free usage|limit reached for today/i;
/** Daily allowances (free tiers) — rest until they reset rather than retrying all day. */
const DAILY_RE = /resets? at 00:00 UTC|per ?day|PerDay|daily (limit|quota)|today'?s free/i;
const secondsToUtcMidnight = () => { const d = new Date(); d.setUTCHours(24, 0, 30, 0); return Math.ceil((d.getTime() - Date.now()) / 1000); };

/** Map an HTTP status + body to a failure reason. */
/** Pull the human message out of a JSON error body ({"error":{"message":…}} and similar). */
export function readableError(body: string): string {
  let text = body;
  try {
    const j = JSON.parse(body) as { error?: unknown; message?: unknown; detail?: unknown };
    const e = j.error as { message?: unknown } | string | undefined;
    const m = typeof e === 'string' ? e : typeof e?.message === 'string' ? e.message : typeof j.message === 'string' ? j.message : typeof j.detail === 'string' ? j.detail : '';
    if (m) text = m;
  } catch { /* not JSON */ }
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
}

/** Does this error mean "this model cannot be used" (off, retired, not free, unknown)? */
export function isModelProblem(err: ProviderError): boolean {
  return err.reason === 'bad_request' && !TOO_LARGE_RE.test(err.message) && /model|not found|unavailable|does not exist|no endpoints|decommission|deprecat|retired|turned off|not supported|slug/i.test(err.message);
}

export function classify(status: number | undefined, body: string, retryAfter?: string | null): ProviderError {
  const msg = readableError(body);
  const ra = retryAfter ? Number(retryAfter) : undefined;
  if (status === 401 || status === 403) return new ProviderError('auth', `Invalid or unauthorised API key (${status})`, status);
  if (status === 413 || ((status === 400 || status === 429 || status === 422) && TOO_LARGE_RE.test(body) && !/per ?day|daily/i.test(body))) {
    return new ProviderError('too_large', `Request too large for this model/plan (${status}): ${msg}`, status);
  }
  if (status === 402) return new ProviderError('quota', `Out of credit (${status}): ${msg}`, status);
  if (status === 429) {
    // Gemini: "Quota exceeded for metric … PerMinute" + retryDelay "37s" is a short rate limit, not exhausted credit.
    const delay = Number(body.match(/"retryDelay"\s*:\s*"(\d+)(?:\.\d+)?s"/)?.[1]);
    const daily = DAILY_RE.test(body);
    const shortLimit = /per ?minute|PerMinute|per_minute|requests per min|tokens per min|\brate[ _-]?limit/i.test(body);
    const exhausted = daily || (QUOTA_RE.test(body) && !shortLimit);
    const wait = daily ? secondsToUtcMidnight() : Number.isFinite(ra) ? ra : Number.isFinite(delay) ? delay : undefined;
    return new ProviderError(exhausted ? 'quota' : 'rate_limit', `Rate/usage limit (${status}): ${msg}`, status, wait);
  }
  if (status === 400 && QUOTA_RE.test(body)) return new ProviderError('quota', `Out of credit: ${msg}`, status);
  if (status === 404 || status === 400 || status === 422) return new ProviderError('bad_request', `Rejected (${status}): ${msg}`, status);
  if (status === 529 || status === 503) return new ProviderError('overloaded', `Overloaded (${status})`, status, Number.isFinite(ra) ? ra : undefined);
  if (status && status >= 500) return new ProviderError('server', `Server error (${status}): ${msg}`, status);
  return new ProviderError('network', msg || 'Network error', status);
}

function wrapFetchError(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  const e = err as Error;
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return new ProviderError('timeout', 'Timed out');
  return new ProviderError('network', e?.message || 'Network error');
}

/** Parse a Server-Sent Events body into `data:` payloads. */
async function* sse(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let i: number;
    while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i).replace(/^\r?\n\r?\n/, '');
      const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
      if (data) yield data;
    }
  }
  const tail = buf.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
  if (tail) yield tail;
}

// ─── Anthropic ──────────────────────────────────────────────────────────────

async function* anthropic(cfg: ProviderConfig, a: GenerateArgs): AsyncGenerator<string> {
  const client = new Anthropic({ apiKey: cfg.apiKey, maxRetries: 0, timeout: 55_000 });
  try {
    const stream = client.messages.stream({
      model: cfg.model || 'claude-opus-5-5',
      max_tokens: a.maxTokens ?? cfg.maxTokens,
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: a.system, cache_control: { type: 'ephemeral' } }],
      messages: [
        ...a.messages.map(m => ({ role: m.role, content: m.content })),
        ...(a.context ? [{ role: 'system' as const, content: a.context }] : []),
      ],
    }, { signal: a.signal });
    let any = false;
    for await (const ev of stream) {
      if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta' && ev.delta.text) { any = true; yield ev.delta.text; }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal' && !any) throw new ProviderError('refusal', 'The model declined to answer');
    if (!any) throw new ProviderError('empty', 'Empty answer');
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if (err instanceof Anthropic.APIError) {
      const body = typeof err.error === 'object' ? JSON.stringify(err.error) : String(err.message);
      throw classify(err.status, body, err.headers?.get?.('retry-after'));
    }
    throw wrapFetchError(err);
  }
}

// ─── Google Gemini ──────────────────────────────────────────────────────────

async function* gemini(cfg: ProviderConfig, a: GenerateArgs): AsyncGenerator<string> {
  const model = (cfg.model || 'gemini-2.5-flash').replace(/^models\//, '');
  const base = (cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  let res: Response;
  try {
    res = await fetch(`${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: a.context ? `${a.system}\n\n${a.context}` : a.system }] },
        contents: a.messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        // Gemini 2.5+ models "think" first and those tokens count toward the limit: leave room for the reply.
        generationConfig: { maxOutputTokens: Math.max(4096, (a.maxTokens ?? cfg.maxTokens) * 3), temperature: 0.4 },
      }),
      signal: a.signal,
    });
  } catch (err) { throw wrapFetchError(err); }
  if (!res.ok) throw classify(res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
  let any = false;
  let finish = '';
  try {
    for await (const data of sse(res)) {
      let j: { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; error?: { code?: number; message?: string }; promptFeedback?: { blockReason?: string } };
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw classify(j.error.code, j.error.message || '');
      if (j.promptFeedback?.blockReason && !any) throw new ProviderError('refusal', `Blocked: ${j.promptFeedback.blockReason}`);
      finish = j.candidates?.[0]?.finishReason || finish;
      for (const p of j.candidates?.[0]?.content?.parts || []) if (p.text && !p.thought) { any = true; yield p.text; }
    }
  } catch (err) { throw wrapFetchError(err); }
  if (!any) throw new ProviderError(finish === 'SAFETY' ? 'refusal' : 'empty', finish ? `No text returned (finish reason: ${finish})` : 'Empty answer');
}

// ─── OpenAI-compatible ──────────────────────────────────────────────────────

async function* openai(cfg: ProviderConfig, a: GenerateArgs): AsyncGenerator<string> {
  const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const isOpenAI = /api\.openai\.com/.test(base);
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}`,
        // OpenRouter asks apps to identify themselves (shown on its rankings/usage pages).
        ...(/openrouter.ai/.test(base) ? { 'HTTP-Referer': 'https://www.ztfuniversity.com', 'X-Title': 'ZTF University Assistant' } : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        stream: true,
        [isOpenAI ? 'max_completion_tokens' : 'max_tokens']: a.maxTokens ?? cfg.maxTokens,
        messages: [
          { role: 'system', content: a.context ? `${a.system}\n\n${a.context}` : a.system },
          ...a.messages.map(m => ({ role: m.role, content: m.content })),
        ],
      }),
      signal: a.signal,
    });
  } catch (err) { throw wrapFetchError(err); }
  if (!res.ok) throw classify(res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
  let any = false;
  try {
    for await (const data of sse(res)) {
      if (data === '[DONE]') break;
      let j: { choices?: { delta?: { content?: string | null } }[]; error?: { code?: number | string; message?: string } };
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw classify(typeof j.error.code === 'number' ? j.error.code : 500, j.error.message || '');
      const t = j.choices?.[0]?.delta?.content;
      if (t) { any = true; yield t; }
    }
  } catch (err) { throw wrapFetchError(err); }
  if (!any) throw new ProviderError('empty', 'Empty answer');
}

// ─── Model discovery ────────────────────────────────────────────────────────

/** Preferred chat models, best first; anything else is ranked by price (cheapest first). */
const PREFER = [
  /claude-(sonnet|haiku)-5/, /gemini-[\d.-]+-flash(?!-lite)/, /gemini-[\d.-]+-flash-lite/, /gpt-[\d.-]+-?(mini|luna)/,
  /deepseek/, /gemma-4-31b/, /nemotron-3\.5-super/, /llama-3\.3-70b/, /qwen/, /mistral-(large|small|medium)/, /kimi/, /gemma/, /nemotron/,
];
const NOT_CHAT = /embed|whisper|tts|audio|image|dall-e|moderation|rerank|transcri|realtime|search|computer|toolcall|ocr|guard/i;

function rank(ids: string[], price: Record<string, number>): string[] {
  const score = (id: string) => { const i = PREFER.findIndex(re => re.test(id)); return i < 0 ? PREFER.length : i; };
  return [...new Set(ids)].sort((a, b) => score(a) - score(b) || (price[a] ?? 1) - (price[b] ?? 1) || a.localeCompare(b));
}

/**
 * Chat models the provider offers right now, best candidates first. For
 * OpenRouter with a free model configured, only free (":free") models.
 */
export async function listModels(cfg: ProviderConfig): Promise<string[]> {
  try {
    if (cfg.kind === 'gemini') {
      const base = (cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
      const res = await fetch(`${base}/models?pageSize=200`, { headers: { 'x-goog-api-key': cfg.apiKey }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return [];
      const j = await res.json() as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      const ids = (j.models || [])
        .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
        .map(m => m.name.replace(/^models\//, ''))
        .filter(id => /^gemini/.test(id) && !/exp|preview|tts|image|embedding|live|thinking/i.test(id));
      return rank(ids, {});
    }
    if (cfg.kind === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return [];
      const j = await res.json() as { data?: { id: string }[] };
      return rank((j.data || []).map(m => m.id), {});
    }
    const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${cfg.apiKey}` }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];
    const j = await res.json() as { data?: { id: string; lifecycle?: string; pricing?: { prompt?: string | number } }[] };
    let models = (j.data || []).filter(m => m.id && (!m.lifecycle || m.lifecycle === 'active') && !NOT_CHAT.test(m.id));
    if (/openrouter\.ai/.test(base) && (!cfg.model || cfg.model.endsWith(':free'))) models = models.filter(m => m.id.endsWith(':free') && !m.id.startsWith('~'));
    const price: Record<string, number> = {};
    for (const m of models) { const p = Number(m.pricing?.prompt); if (Number.isFinite(p)) price[m.id] = p; }
    return rank(models.map(m => m.id), price);
  } catch { return []; }
}

export function generate(cfg: ProviderConfig, args: GenerateArgs): AsyncGenerator<string> {
  if (cfg.kind === 'anthropic') return anthropic(cfg, args);
  if (cfg.kind === 'gemini') return gemini(cfg, args);
  return openai(cfg, args);
}
