/**
 * AI router with automatic failover.
 *
 * Providers (Admin → AI Assistant & App → AI providers) are tried in priority
 * order. A provider that fails is rested for a time that depends on why:
 *   rate limit → Retry-After or 1 min · overloaded/server → 30 s · timeout → 20 s
 *   out of credit → 30 min · bad key → 6 h · rejected request (model name) → 10 min
 * and the next provider answers — even in the middle of an answer (the client
 * is told to restart the text). Health is stored in `ai_providers`, so every
 * server instance shares it. Keys come from the table (encrypted) or from the
 * ANTHROPIC_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY / AI_BACKUP_API_KEY / COARENA_API_KEY / OPENROUTER_API_KEY
 * environment variables.
 */
import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { generate, isModelProblem, listModels, ProviderError, type ChatTurn, type FailureReason, type GenerateArgs, type ProviderConfig, type ProviderKind } from './providers';

export interface ProviderRow {
  id: string; kind: ProviderKind; label: string; enabled: boolean; priority: number; model: string; base_url: string;
  api_key_enc: string | null; max_tokens: number; daily_limit: number | null;
  cooldown_until: string | null; last_error: string | null; last_error_at: string | null; last_success_at: string | null;
  success_count: number; failure_count: number; day: string | null; day_count: number;
}

/** Used until migration 008 is installed (or if the table cannot be read). */
const DEFAULT_ROWS: ProviderRow[] = [
  { id: 'anthropic', kind: 'anthropic', label: 'Anthropic Claude', priority: 1, model: 'claude-opus-5-5', base_url: '' },
  { id: 'gemini', kind: 'gemini', label: 'Google Gemini', priority: 2, model: 'gemini-2.5-flash', base_url: '' },
  { id: 'openai', kind: 'openai', label: 'OpenAI', priority: 3, model: 'gpt-4.1-mini', base_url: 'https://api.openai.com/v1' },
  { id: 'backup', kind: 'openai', label: 'Groq (free backup)', priority: 4, model: 'llama-3.3-70b-versatile', base_url: 'https://api.groq.com/openai/v1' },
  { id: 'coarena', kind: 'openai', label: 'Coarena (free)', priority: 5, model: 'deepseek-v4-1-flash-1017', base_url: 'https://coarena.ai/api/v1' },
  { id: 'openrouter', kind: 'openai', label: 'OpenRouter (free models)', priority: 6, model: 'google/gemma-4-31b-it:free', base_url: 'https://openrouter.ai/api/v1' },
].map(r => ({
  ...r, kind: r.kind as ProviderKind, enabled: true, api_key_enc: null, max_tokens: 1500, daily_limit: null, cooldown_until: null,
  last_error: null, last_error_at: null, last_success_at: null, success_count: 0, failure_count: 0, day: null, day_count: 0,
}));

const ENV_KEY: Record<string, string> = {
  anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY', backup: 'AI_BACKUP_API_KEY',
  coarena: 'COARENA_API_KEY', openrouter: 'OPENROUTER_API_KEY',
};

// ─── Key encryption (AES-256-GCM, key derived from a server secret) ────────

function secretKey(): Buffer {
  const secret = process.env.AI_KEYS_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!secret) throw new Error('No server secret available to encrypt API keys');
  return createHash('sha256').update(`ztf-ai-keys:${secret}`).digest();
}
export function encryptKey(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', secretKey(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
export function decryptKey(stored: string | null): string {
  if (!stored) return '';
  try {
    const [v, iv, tag, data] = stored.split(':');
    if (v !== 'v1') return '';
    const d = createDecipheriv('aes-256-gcm', secretKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
  } catch { return ''; }
}
export const maskKey = (k: string) => (k ? `${k.slice(0, 4)}…${k.slice(-4)}` : '');

export function keyFor(row: ProviderRow): { key: string; source: 'admin' | 'env' | 'none' } {
  const fromDb = decryptKey(row.api_key_enc);
  if (fromDb) return { key: fromDb, source: 'admin' };
  const env = process.env[ENV_KEY[row.id] || ''] || '';
  return env ? { key: env, source: 'env' } : { key: '', source: 'none' };
}

// ─── Loading (cached briefly per server instance) ──────────────────────────

let cache: { at: number; rows: ProviderRow[]; fromDb: boolean } | null = null;
const local = new Map<string, number>(); // instance-local cooldowns (ms epoch), in case DB writes fail

export function invalidateProviders() { cache = null; }

export async function loadProviders(): Promise<{ rows: ProviderRow[]; fromDb: boolean }> {
  if (cache && Date.now() - cache.at < 15_000) return cache;
  let rows = DEFAULT_ROWS;
  let fromDb = false;
  try {
    const { data, error } = await createAdminClient().from('ai_providers').select('*').order('priority');
    if (!error && data && data.length) { rows = (data as ProviderRow[]).map(repairRow); fromDb = true; }
  } catch { /* table missing or no service key */ }
  cache = { at: Date.now(), rows, fromDb };
  return cache;
}

const BUILTIN = new Map(DEFAULT_ROWS.map(r => [r.id, r]));
const REPLACED_DEFAULTS = new Set(['glm-5-3-flash', 'meta-llama/llama-3.3-70b-instruct:free']);

/**
 * Built-in providers always keep their own API type, and Claude/Gemini their
 * official address. (An earlier admin save could turn them into
 * "OpenAI-compatible" rows named after their id.) Repaired rows are written back.
 */
function repairRow(row: ProviderRow): ProviderRow {
  const def = BUILTIN.get(row.id);
  if (!def) return row;
  const fix: Partial<ProviderRow> = {};
  if (row.kind !== def.kind) fix.kind = def.kind;
  if (!row.label || row.label === row.id) fix.label = def.label;
  if (def.kind === 'anthropic' && row.base_url) fix.base_url = '';
  if (def.kind === 'gemini' && row.base_url && !/googleapis\.com/.test(row.base_url)) fix.base_url = '';
  if (def.kind === 'openai' && !row.base_url) fix.base_url = def.base_url;
  if (REPLACED_DEFAULTS.has(row.model)) fix.model = def.model;
  if (!Object.keys(fix).length) return row;
  const fixed = { ...row, ...fix };
  // A broken configuration caused the last error/rest: give the repaired row a clean start.
  if (fix.kind || fix.base_url !== undefined || fix.model) Object.assign(fix, { cooldown_until: null, last_error: null });
  void (async () => { try { await createAdminClient().from('ai_providers').update(fix).eq('id', row.id); } catch { /* ignore */ } })();
  return { ...fixed, ...fix };
}

/** Remember a model that works, after the configured one became unavailable. */
async function switchModel(row: ProviderRow, model: string, from: string) {
  row.model = model;
  invalidateProviders();
  try {
    await createAdminClient().from('ai_providers').update({
      model, last_error: `model: "${from}" is unavailable — switched automatically to "${model}"`, last_error_at: new Date().toISOString(),
    }).eq('id', row.id);
  } catch { /* ignore */ }
}


const today = () => new Date().toISOString().slice(0, 10);

function availability(row: ProviderRow): { usable: boolean; until: number } {
  const until = Math.max(row.cooldown_until ? Date.parse(row.cooldown_until) : 0, local.get(row.id) || 0);
  const capped = row.daily_limit != null && row.day === today() && row.day_count >= row.daily_limit;
  if (capped) {
    const midnight = new Date(); midnight.setUTCHours(24, 0, 0, 0);
    return { usable: false, until: midnight.getTime() };
  }
  return { usable: until <= Date.now(), until };
}

/** Providers that can be called now, best first; resting ones are kept as a last resort. */
export async function candidates(): Promise<{ cfg: ProviderConfig; row: ProviderRow; resting: boolean }[]> {
  const { rows } = await loadProviders();
  const list = rows
    .filter(r => r.enabled)
    .map(r => ({ row: r, key: keyFor(r).key, ...availability(r) }))
    .filter(r => r.key && r.row.model);
  const ready = list.filter(r => r.usable).sort((a, b) => a.row.priority - b.row.priority);
  // Last resort: resting providers whose rest ends soonest (skip bad keys / exhausted daily caps).
  const resting = list.filter(r => !r.usable && r.until - Date.now() < 45 * 60_000).sort((a, b) => a.until - b.until);
  return [...ready, ...resting].map(r => ({
    resting: !r.usable,
    row: r.row,
    cfg: { id: r.row.id, kind: r.row.kind, label: r.row.label, model: r.row.model, baseUrl: r.row.base_url, apiKey: r.key, maxTokens: r.row.max_tokens || 1500 },
  }));
}

export async function hasAnyProvider(): Promise<boolean> {
  const { rows } = await loadProviders();
  return rows.some(r => r.enabled && r.model && keyFor(r).key);
}

// ─── Health recording ───────────────────────────────────────────────────────

const REST_SEC: Record<FailureReason, number> = {
  rate_limit: 60, overloaded: 30, server: 30, timeout: 20, network: 20, quota: 30 * 60, auth: 6 * 3600, bad_request: 10 * 60, too_large: 60, refusal: 0, empty: 15,
};

async function record(row: ProviderRow, ok: boolean, err?: ProviderError) {
  const now = new Date();
  const day = today();
  const dayCount = (row.day === day ? row.day_count : 0) + 1;
  const patch: Partial<ProviderRow> & { updated_at: string } = { updated_at: now.toISOString(), day, day_count: dayCount };
  if (ok) {
    Object.assign(patch, { success_count: (row.success_count || 0) + 1, last_success_at: now.toISOString(), cooldown_until: null });
    local.delete(row.id);
  } else if (err) {
    const rest = Math.max(REST_SEC[err.reason] || 0, err.retryAfterSec || 0);
    const until = rest ? new Date(now.getTime() + rest * 1000) : null;
    if (until) local.set(row.id, until.getTime());
    Object.assign(patch, {
      failure_count: (row.failure_count || 0) + 1, last_error: `${err.reason}: ${err.message}`.slice(0, 500),
      last_error_at: now.toISOString(), cooldown_until: until ? until.toISOString() : row.cooldown_until,
    });
  }
  Object.assign(row, patch); // keep the cached copy current
  try { await createAdminClient().from('ai_providers').update(patch).eq('id', row.id); } catch { /* ignore */ }
}

// ─── Public API ─────────────────────────────────────────────────────────────

/** Marker sent to the client: discard the partial answer, a new provider restarts it. */
export const RESTART = '\u001e';

export interface StreamOptions extends Omit<GenerateArgs, 'signal'> {
  /** Max wait for the first word from one provider before trying the next. */
  firstTokenMs?: number;
  /** Called (possibly several times) when a provider starts answering. */
  onProvider?: (p: { id: string; label: string; model: string }) => void;
  /** Background work after the response (e.g. `after` from next/server). */
  defer?: (fn: () => Promise<void>) => void;
  /** Shorter instructions+knowledge for providers whose limits the full one exceeds. */
  compactSystem?: string;
}

/** Providers that needed the compact prompt (per instance), and services known for small free limits. */
const needsCompact = new Set<string>();
const SMALL_LIMITS = /groq\.com|cerebras\.ai/;

/**
 * Stream an answer, failing over between providers. Yields text, and RESTART
 * when a provider broke mid-answer and the next one starts over. Throws
 * AllProvidersFailed when nobody could answer.
 */
export class AllProvidersFailed extends Error {
  constructor(public errors: { id: string; error: string }[]) { super('No AI provider could answer'); }
}

export async function* streamAnswer(opts: StreamOptions): AsyncGenerator<string> {
  const list = await candidates();
  const errors: { id: string; error: string }[] = [];
  const defer = opts.defer || (fn => { void fn(); });
  let started = false;
  const deadline = Date.now() + 55_000;
  for (const { cfg: base, row } of list) {
    // The configured model first; if the provider says it is unavailable, up to
    // 3 alternatives from its live model list (the one that works is saved).
    const tried = new Set<string>();
    let model = base.model;
    let lastErr: ProviderError | null = null;
    let compact = Boolean(opts.compactSystem) && (needsCompact.has(base.id) || SMALL_LIMITS.test(base.baseUrl));
    for (let attempt = 0; attempt < 5 && model && Date.now() < deadline - 3_000; attempt++) {
      tried.add(model);
      const cfg = { ...base, model };
      const ctrl = new AbortController();
      const firstTimer = setTimeout(() => ctrl.abort(new DOMException('first token timeout', 'TimeoutError')), opts.firstTokenMs ?? 25_000);
      const total = setTimeout(() => ctrl.abort(new DOMException('total timeout', 'TimeoutError')), Math.max(5_000, deadline - Date.now()));
      let produced = false;
      try {
        const system = compact && opts.compactSystem ? opts.compactSystem : opts.system;
        for await (const chunk of generate(cfg, { ...opts, system, signal: ctrl.signal })) {
          if (!produced) {
            produced = true;
            clearTimeout(firstTimer);
            if (started) yield RESTART;
            started = true;
            opts.onProvider?.({ id: cfg.id, label: cfg.label, model: cfg.model });
          }
          yield chunk;
        }
        clearTimeout(firstTimer); clearTimeout(total);
        if (model !== base.model) defer(() => switchModel(row, model, base.model));
        defer(() => record(row, true));
        return;
      } catch (e) {
        clearTimeout(firstTimer); clearTimeout(total);
        const err = e instanceof ProviderError ? e : new ProviderError(ctrl.signal.aborted ? 'timeout' : 'network', (e as Error)?.message || 'failed');
        lastErr = err;
        console.error(`ai: ${cfg.id}/${model} failed (${err.reason}) ${err.message}`);
        // A refusal is an answer about content, not an outage: do not hop providers for it.
        if (err.reason === 'refusal' && !produced) {
          errors.push({ id: cfg.id, error: `${err.reason}: ${err.message}` });
          throw new AllProvidersFailed(errors);
        }
        // Prompt too big for this model/plan: retry once with the compact knowledge.
        if (!produced && err.reason === 'too_large' && opts.compactSystem && !compact) {
          compact = true;
          needsCompact.add(base.id);
          continue;
        }
        if (produced || !isModelProblem(err)) break;
        model = (await alternatives(cfg)).find(m => !tried.has(m)) || '';
      }
    }
    if (lastErr) {
      const err = lastErr;
      errors.push({ id: base.id, error: `${err.reason}: ${err.message}` });
      defer(() => record(row, false, err));
    }
  }
  throw new AllProvidersFailed(errors);
}

const modelCache = new Map<string, { at: number; ids: string[] }>();
/** Live model list of a provider, cached 30 min per instance. */
async function alternatives(cfg: ProviderConfig): Promise<string[]> {
  const key = `${cfg.id}:${cfg.baseUrl}`;
  const hit = modelCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.ids;
  const ids = await listModels(cfg);
  modelCache.set(key, { at: Date.now(), ids });
  return ids;
}

/** Whole-text completion with failover (used for translations). */
export async function complete(system: string, user: string, maxTokens = 8000): Promise<{ text: string; provider: string } | null> {
  let text = '';
  let provider = '';
  try {
    for await (const chunk of streamAnswer({ system, messages: [{ role: 'user', content: user }], maxTokens, firstTokenMs: 40_000, onProvider: p => { provider = p.id; } })) {
      text = chunk === RESTART ? '' : text + chunk;
    }
    return { text, provider };
  } catch { return null; }
}

export interface TestResult { ok: boolean; ms: number; reply?: string; error?: string; model?: string; switchedFrom?: string; tried?: string[] }

/**
 * Admin "Test": one short real request. If the configured model is unavailable,
 * tries up to 5 models from the provider's live list and saves the first that
 * works.
 */
export async function testProvider(row: ProviderRow): Promise<TestResult> {
  const { key } = keyFor(row);
  if (!key) return { ok: false, ms: 0, error: 'No API key' };
  const started = Date.now();
  const base: ProviderConfig = { id: row.id, kind: row.kind, label: row.label, model: row.model, baseUrl: row.base_url, apiKey: key, maxTokens: 400 };
  const tried: string[] = [];
  let model = row.model;
  let lastErr: ProviderError | null = null;
  while (model && tried.length < 6 && Date.now() - started < 45_000) {
    tried.push(model);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(new DOMException('timeout', 'TimeoutError')), 20_000);
    try {
      let reply = '';
      const messages: ChatTurn[] = [{ role: 'user', content: 'Reply with exactly: OK' }];
      for await (const c of generate({ ...base, model }, { system: 'You are a connectivity test. Follow the instruction exactly.', messages, maxTokens: 400, signal: ctrl.signal })) reply += c;
      if (model !== row.model) await switchModel(row, model, row.model);
      await record(row, true);
      return { ok: true, ms: Date.now() - started, reply: reply.trim().slice(0, 80), model, switchedFrom: model !== row.model ? row.model : undefined, tried };
    } catch (e) {
      lastErr = e instanceof ProviderError ? e : new ProviderError(ctrl.signal.aborted ? 'timeout' : 'network', (e as Error)?.message || 'failed');
      if (!isModelProblem(lastErr)) break;
      model = (await listModels({ ...base, model })).find(m => !tried.includes(m)) || '';
    } finally { clearTimeout(t); }
  }
  const err = lastErr || new ProviderError('bad_request', 'No usable model found');
  await record(row, false, err);
  return { ok: false, ms: Date.now() - started, error: `${err.reason}: ${err.message}`, tried };
}
