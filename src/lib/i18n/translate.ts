/**
 * Server-side translation of CMS content into the 8 languages that have no
 * dedicated columns (es, de, pt, zh, ar, ko, nl, ru).
 *
 *  - Translations are stored in `cms_translations` (one row per language and
 *    English source text) and reused forever; admins can correct any row.
 *  - Missing texts are translated on demand: with the AI providers (Admin → AI providers, with failover) when one has a key
 *    is set, otherwise with Google Translate. Rendering never waits longer than
 *    a few seconds — anything not ready yet is shown in English and finished in
 *    the background, so the next visit is fully translated.
 *  - Names that must never change (HND, BTech, ZTF, FCFA, institute codes…) are
 *    protected with placeholders.
 */
import 'server-only';
import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { complete, hasAnyProvider } from '@/lib/ai/router';
import { createPublicClient } from '@/lib/supabase/public';
import { createAdminClient } from '@/lib/supabase/admin';

export const MT_LOCALES = ['es', 'de', 'pt', 'zh', 'ar', 'ko', 'nl', 'ru'] as const;
export type MtLocale = (typeof MT_LOCALES)[number];
export const isMtLocale = (l: string): l is MtLocale => (MT_LOCALES as readonly string[]).includes(l);

const LANG_NAME: Record<MtLocale, string> = {
  es: 'Spanish', de: 'German', pt: 'Portuguese', zh: 'Simplified Chinese', ar: 'Arabic', ko: 'Korean', nl: 'Dutch', ru: 'Russian',
};
const GOOGLE_CODE: Record<MtLocale, string> = { es: 'es', de: 'de', pt: 'pt', zh: 'zh-CN', ar: 'ar', ko: 'ko', nl: 'nl', ru: 'ru' };

/** Terms kept exactly as written in every language. Longest first. */
const PROTECTED = [
  'ZTF University Institute', 'Zacharias Tanee Fomum', 'ZTF University', 'ZTF-UI', 'IU-ZTF', 'ZTF',
  'Licence Pro', 'Master Pro', 'BTech', 'MTech', 'HND', 'BTS', 'MBA', 'GCE', 'A-Level', 'O-Level', 'Baccalauréat', 'Probatoire',
  'FCFA', 'XAF', 'WhatsApp', 'Facebook', 'YouTube', 'TikTok', 'Instagram', 'LinkedIn',
  'HIACOMST', 'HILEPMAH', 'HIHS', 'IFPDD', 'IFPSH', 'SHP', 'ISASCOMT', 'ISALEPMAH', 'ISSS', 'Koumé', 'Bertoua',
].sort((a, b) => b.length - a.length);
const PROTECT_RE = new RegExp(`(${PROTECTED.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})|(https?:\\/\\/\\S+|[\\w.+-]+@[\\w-]+\\.[\\w.]+|\\+?\\d[\\d\\s().-]{6,}\\d)`, 'g');

function protect(text: string): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  const out = text.replace(PROTECT_RE, m => { tokens.push(m); return `ZQX${tokens.length - 1}`; });
  return { text: out, tokens };
}
function unprotect(text: string, tokens: string[]): string {
  return text.replace(/ZQX\s?(\d+)/g, (m, i) => tokens[Number(i)] ?? m);
}

export const hashText = (s: string) => createHash('sha1').update(s).digest('hex').slice(0, 20);

/** Is this worth translating? (skip urls, codes, numbers, very short tokens) */
export function translatable(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const t = s.trim();
  if (t.length < 2 || t.length > 20000) return false;
  if (/^(https?:|\/|#|mailto:|tel:)/.test(t)) return false;
  if (!/[A-Za-zÀ-ÿ]{2}/.test(t)) return false;
  return t.replace(PROTECT_RE, '').replace(/[\s\W\d]/g, '').length > 1;
}

// ─── Providers ──────────────────────────────────────────────────────────────

async function googleBatch(texts: string[], locale: MtLocale): Promise<(string | null)[]> {
  // One request per chunk; lines are separated by newlines (texts have newlines encoded).
  const out: (string | null)[] = new Array(texts.length).fill(null);
  const SEP = '\n';
  let i = 0;
  while (i < texts.length) {
    const chunk: number[] = [];
    let size = 0;
    while (i < texts.length && chunk.length < 80 && size + texts[i].length < 4500) { chunk.push(i); size += texts[i].length + 1; i++; }
    if (!chunk.length) { chunk.push(i); i++; }
    const prot = chunk.map(k => protect(texts[k].replace(/\n/g, ' ⏎ ')));
    try {
      const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t&tl=${GOOGLE_CODE[locale]}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `q=${encodeURIComponent(prot.map(p => p.text).join(SEP))}`,
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const j = await res.json() as [[string, string][]];
      const lines = j[0].map(x => x[0]).join('').split(SEP);
      if (lines.length !== chunk.length) continue; // misaligned — leave for retry
      chunk.forEach((k, n) => { out[k] = unprotect(lines[n], prot[n].tokens).replace(/\s?⏎\s?/g, '\n').trim(); });
    } catch { /* network — retry later */ }
  }
  return out;
}

/** Translate with the AI providers (failover order from the admin); Google fills any gap. */
async function aiBatch(texts: string[], locale: MtLocale): Promise<(string | null)[]> {
  const out: (string | null)[] = new Array(texts.length).fill(null);
  const system = `You translate website content of ZTF University Institute (Bertoua, Cameroon) from English into ${LANG_NAME[locale]}. Use correct, natural, formal-standard ${LANG_NAME[locale]} suitable for a university website (programmes, admissions, fees, careers). Keep these exactly as written: ${PROTECTED.join(', ')}, numbers, prices, URLs, emails, phone numbers and HTML tags. Return ONLY a JSON array of strings, same length and order as the input.`;
  for (let start = 0; start < texts.length; start += 40) {
    const slice = texts.slice(start, start + 40);
    const res = await complete(system, JSON.stringify(slice), 8000);
    if (!res) break; // no provider available right now: Google does the rest
    try {
      const arr = JSON.parse(res.text.slice(res.text.indexOf('['), res.text.lastIndexOf(']') + 1)) as unknown[];
      if (Array.isArray(arr) && arr.length === slice.length) arr.forEach((v, n) => { if (typeof v === 'string' && v.trim()) out[start + n] = v; });
    } catch { /* malformed — Google fallback below */ }
  }
  const missing = out.map((v, i) => (v === null ? i : -1)).filter(i => i >= 0);
  if (missing.length) {
    const g = await googleBatch(missing.map(i => texts[i]), locale);
    missing.forEach((i, n) => { out[i] = g[n]; });
  }
  return out;
}

/** HTML: translate the text between tags, keep the markup. */
function htmlSegments(html: string): { parts: string[]; textIdx: number[] } {
  const parts = html.split(/(<[^>]+>)/g);
  const textIdx = parts.map((p, i) => (!p.startsWith('<') && translatable(p) ? i : -1)).filter(i => i >= 0);
  return { parts, textIdx };
}
const looksHtml = (s: string) => /<\/?(p|div|h\d|ul|ol|li|strong|em|a|br|span|table)\b/i.test(s);

// ─── Cache ──────────────────────────────────────────────────────────────────

async function readCache(locale: MtLocale, hashes: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const supabase = createPublicClient();
  if (!supabase || !hashes.length) return map;
  for (let i = 0; i < hashes.length; i += 120) {
    const { data } = await supabase.from('cms_translations').select('source_hash, value').eq('locale', locale).in('source_hash', hashes.slice(i, i + 120));
    for (const r of data || []) map.set(r.source_hash as string, r.value as string);
  }
  return map;
}

async function writeCache(locale: MtLocale, rows: { source_hash: string; source: string; value: string }[], provider: string) {
  if (!rows.length) return;
  try {
    const admin = createAdminClient();
    for (let i = 0; i < rows.length; i += 200) {
      await admin.from('cms_translations').upsert(
        rows.slice(i, i + 200).map(r => ({ ...r, locale, provider, is_manual: false })),
        { onConflict: 'locale,source_hash', ignoreDuplicates: true },
      );
    }
  } catch { /* table missing or no service key */ }
}

const inflight = new Map<string, Promise<void>>();

let aiSetting: { at: number; on: boolean } | null = null;
/**
 * AI translation is opt-in (Admin → Site Text & Translations): bulk translation
 * would otherwise spend the free daily allowance the chatbot relies on.
 */
export async function aiTranslationsEnabled(): Promise<boolean> {
  if (aiSetting && Date.now() - aiSetting.at < 60_000) return aiSetting.on;
  let on = false;
  try {
    const { data } = await (createPublicClient()?.from('cms_site_settings').select('value').eq('key', 'ai_translations').maybeSingle() ?? Promise.resolve({ data: null }));
    on = (data as { value?: string } | null)?.value === 'true' && (await hasAnyProvider());
  } catch { /* default off */ }
  aiSetting = { at: Date.now(), on };
  return on;
}

/** Translate and store the given English texts (already de-duplicated, cache misses). */
async function fill(locale: MtLocale, texts: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!texts.length) return result;
  // Expand HTML into text segments.
  const units: string[] = [];
  const plan = texts.map(t => {
    if (!looksHtml(t)) { units.push(t); return { kind: 'plain' as const, idx: units.length - 1 }; }
    const seg = htmlSegments(t);
    const ids = seg.textIdx.map(i => { units.push(seg.parts[i]); return units.length - 1; });
    return { kind: 'html' as const, seg, ids };
  });
  const provider = (await aiTranslationsEnabled()) ? 'ai' : 'google';
  const translated = provider === 'ai' ? await aiBatch(units, locale) : await googleBatch(units, locale);
  const rows: { source_hash: string; source: string; value: string }[] = [];
  texts.forEach((t, k) => {
    const p = plan[k];
    let value: string | null = null;
    if (p.kind === 'plain') value = translated[p.idx];
    else if (p.ids.every(id => translated[id] !== null)) {
      const parts = [...p.seg.parts];
      p.seg.textIdx.forEach((partIdx, n) => {
        const lead = parts[partIdx].match(/^\s*/)?.[0] || '';
        const trail = parts[partIdx].match(/\s*$/)?.[0] || '';
        parts[partIdx] = lead + (translated[p.ids[n]] as string) + trail;
      });
      value = parts.join('');
    }
    if (value) { result.set(t, value); rows.push({ source_hash: hashText(t), source: t, value }); }
  });
  await writeCache(locale, rows, provider);
  return result;
}

/**
 * Translate English texts into `locale`. Returns a map source → translation for
 * every text available now; the rest are finished in the background.
 */
export async function translateTexts(texts: string[], locale: string, budgetMs = 6000): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!isMtLocale(locale)) return out;
  const unique = [...new Set(texts.filter(translatable))];
  if (!unique.length) return out;
  const byHash = new Map(unique.map(t => [hashText(t), t]));
  const cached = await readCache(locale, [...byHash.keys()]);
  for (const [h, v] of cached) { const src = byHash.get(h); if (src) out.set(src, v); }
  const missing = unique.filter(t => !out.has(t));
  // During the production build only stored translations are used (no network calls).
  if (!missing.length || process.env.NEXT_PHASE === 'phase-production-build') return out;

  const key = `${locale}:${hashText(missing.join('\u0001'))}`;
  let job = inflight.get(key);
  let filled: Map<string, string> | null = null;
  if (!job) {
    job = fill(locale, missing).then(m => { filled = m; }).finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  const timedOut = await Promise.race([job.then(() => false), new Promise<boolean>(r => setTimeout(() => r(true), budgetMs))]);
  if (timedOut) {
    try { after(() => job); } catch { /* outside a request */ }
    return out;
  }
  if (filled) for (const [s, v] of filled as Map<string, string>) out.set(s, v);
  return out;
}

// ─── Deep localisation of CMS objects ───────────────────────────────────────

/** Fields never translated even though they end in _en (identifiers, short level names). */
const SKIP_KEYS = new Set(['code_en', 'short_en', 'slug', 'slug_en']);
const isTextKey = (k: string) => (k === 'en' || k.endsWith('_en')) && !SKIP_KEYS.has(k);

function collect(value: unknown, acc: string[], key = ''): void {
  if (Array.isArray(value)) { value.forEach(v => collect(v, acc, key)); return; }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string') { if (isTextKey(k) && translatable(v)) acc.push(v); }
      else collect(v, acc, k);
    }
  }
}

function apply<T>(value: T, map: Map<string, string>): T {
  if (Array.isArray(value)) return value.map(v => apply(v, map)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = typeof v === 'string'
        ? (isTextKey(k) && map.get(v)) || v
        : apply(v, map);
    }
    return out as T;
  }
  return value;
}

/**
 * Returns a copy of `data` where every `*_en` text is replaced by its
 * translation in `locale` (es, de, pt, zh, ar, ko, nl, ru). Pages that show
 * `fr ? x_fr : x_en` therefore display the visitor's language automatically.
 */
export async function localizeDeep<T>(data: T, locale: string, budgetMs?: number): Promise<T> {
  if (!isMtLocale(locale)) return data;
  const texts: string[] = [];
  collect(data, texts);
  if (!texts.length) return data;
  const map = await translateTexts(texts, locale, budgetMs);
  return map.size ? apply(data, map) : data;
}

/** Every translatable English text inside `data` (same rules as localizeDeep). */
export function collectTexts(data: unknown): string[] {
  const acc: string[] = [];
  collect(data, acc);
  return [...new Set(acc)];
}

/**
 * Bulk job for Admin → "Translate all content": translates what is missing for
 * one language within `budgetMs`. Returns how many texts are now available.
 */
export async function translateAll(texts: string[], locale: MtLocale, budgetMs: number, redo = false): Promise<{ total: number; done: number }> {
  const unique = [...new Set(texts.filter(translatable))];
  if (redo) {
    try { await createAdminClient().from('cms_translations').delete().eq('locale', locale).eq('is_manual', false); } catch { /* ignore */ }
  }
  const deadline = Date.now() + budgetMs;
  let done = 0;
  for (let i = 0; i < unique.length; i += 150) {
    const left = deadline - Date.now();
    if (left < 1500) break;
    const map = await translateTexts(unique.slice(i, i + 150), locale, left);
    done += map.size;
  }
  return { total: unique.length, done };
}

/** Translate a flat settings map (keys ending in _en). */
export async function localizeSettings<T extends Record<string, string>>(settings: T, locale: string): Promise<T> {
  return localizeDeep(settings, locale);
}
