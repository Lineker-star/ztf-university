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

export type FailureReason = 'rate_limit' | 'quota' | 'auth' | 'overloaded' | 'server' | 'timeout' | 'network' | 'bad_request' | 'refusal' | 'empty';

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
export function classify(status: number | undefined, body: string, retryAfter?: string | null): ProviderError {
  const msg = body.replace(/\s+/g, ' ').slice(0, 300);
  const ra = retryAfter ? Number(retryAfter) : undefined;
  if (status === 401 || status === 403) return new ProviderError('auth', `Invalid or unauthorised API key (${status})`, status);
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
  if (status === 404 || status === 400 || status === 422) return new ProviderError('bad_request', `Request rejected (${status}) — check the model name: ${msg}`, status);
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
        generationConfig: { maxOutputTokens: a.maxTokens ?? cfg.maxTokens, temperature: 0.4 },
      }),
      signal: a.signal,
    });
  } catch (err) { throw wrapFetchError(err); }
  if (!res.ok) throw classify(res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
  let any = false;
  try {
    for await (const data of sse(res)) {
      let j: { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; error?: { code?: number; message?: string }; promptFeedback?: { blockReason?: string } };
      try { j = JSON.parse(data); } catch { continue; }
      if (j.error) throw classify(j.error.code, j.error.message || '');
      if (j.promptFeedback?.blockReason && !any) throw new ProviderError('refusal', `Blocked: ${j.promptFeedback.blockReason}`);
      for (const p of j.candidates?.[0]?.content?.parts || []) if (p.text && !p.thought) { any = true; yield p.text; }
    }
  } catch (err) { throw wrapFetchError(err); }
  if (!any) throw new ProviderError('empty', 'Empty answer');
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

export function generate(cfg: ProviderConfig, args: GenerateArgs): AsyncGenerator<string> {
  if (cfg.kind === 'anthropic') return anthropic(cfg, args);
  if (cfg.kind === 'gemini') return gemini(cfg, args);
  return openai(cfg, args);
}
