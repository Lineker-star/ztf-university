'use client';
import { useCallback, useEffect, useState } from 'react';
import { Languages, Loader2, Search, Sparkles } from 'lucide-react';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, Toggle } from '@/components/admin/ui';
import { loadSettings, saveSettings } from '@/lib/admin/useTable';
import { publishSite } from '@/lib/admin/publish';

const MT = [
  ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português'], ['zh', '中文'],
  ['ar', 'العربية'], ['ko', '한국어'], ['nl', 'Nederlands'], ['ru', 'Русский'],
] as const;

interface Row { locale: string; source_hash: string; source: string; value: string; provider: string | null; is_manual: boolean }

/**
 * Website content (programmes, pages, news, settings…) is written in English and
 * French; for the 8 other languages it is translated automatically and stored.
 * Here the admin can run the translation for everything at once and correct any
 * translated text (a corrected text is never overwritten).
 */
export default function ContentTranslations() {
  const [locale, setLocale] = useState<string>('es');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [missing, setMissing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [useAi, setUseAi] = useState(false);

  useEffect(() => {
    loadSettings(['ai_translations']).then(s => setUseAi(s.ai_translations === 'true')).catch(() => {});
  }, []);

  const toggleAi = async (v: boolean) => {
    setUseAi(v);
    try { await saveSettings({ ai_translations: String(v) }, 'general'); showToast('Saved.'); }
    catch (e) { showToast(`Could not save: ${(e as Error).message}`, 'error'); }
  };

  const load = useCallback(async () => {
    setLoading(true);
    const { createClientClient } = await import('@/lib/supabase/client');
    const db = createClientClient();
    let q = db.from('cms_translations').select('locale,source_hash,source,value,provider,is_manual', { count: 'exact' })
      .eq('locale', locale).order('is_manual', { ascending: false }).order('updated_at', { ascending: false }).limit(60);
    const term = query.trim();
    if (term) q = q.or(`source.ilike.%${term.replace(/[%,()]/g, ' ')}%,value.ilike.%${term.replace(/[%,()]/g, ' ')}%`);
    const { data, error, count: c } = await q;
    setMissing(Boolean(error));
    setRows((data as Row[]) || []);
    setCount(c ?? null);
    setLoading(false);
  }, [locale, query]);

  useEffect(() => { const t = setTimeout(() => { void load(); }, 250); return () => clearTimeout(t); }, [load]);

  const run = async (redo: boolean) => {
    if (redo && !confirm('Re-translate all automatic translations? Your manual corrections are kept.')) return;
    setRunning(true);
    try {
      for (const [code, label] of MT) {
        let first = true;
        for (let round = 0; round < 8; round++) {
          setProgress(`${label}…`);
          const res = await fetch('/api/admin/translate-content', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ locale: code, redo: redo && first }),
          });
          first = false;
          const j = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
          setProgress(`${label}: ${j.done}/${j.total}`);
          if (j.done >= j.total) break;
        }
      }
      showToast('All content is translated.');
      publishSite();
      void load();
    } catch (e) {
      showToast(`Translation stopped: ${(e as Error).message}`, 'error');
    } finally {
      setRunning(false);
      setProgress('');
    }
  };

  const save = async (r: Row) => {
    const value = (drafts[r.source_hash] ?? r.value).trim();
    if (!value) return;
    const { createClientClient } = await import('@/lib/supabase/client');
    const { error } = await createClientClient().from('cms_translations')
      .update({ value, is_manual: true, provider: 'manual' }).eq('locale', r.locale).eq('source_hash', r.source_hash);
    if (error) { showToast(`Could not save: ${error.message}`, 'error'); return; }
    setRows(rs => rs.map(x => (x.source_hash === r.source_hash ? { ...x, value, is_manual: true, provider: 'manual' } : x)));
    setDrafts(d => { const n = { ...d }; delete n[r.source_hash]; return n; });
    showToast('Saved.');
    publishSite();
  };

  const isRtl = locale === 'ar';

  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-start gap-3">
        <Languages className="w-5 h-5 text-[#C9A84C] mt-0.5 shrink-0" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-[#0A1628]">Content translations</h2>
          <p className="text-sm text-gray-600 mt-0.5">
            Programmes, pages, news, faculty bios and settings are written in English and French. For the other 8 languages they are
            translated automatically (with Google Translate, or with your AI providers if you switch that on below) and stored.
            New or edited content is translated the first time someone visits in that language. Correct any text below — corrections are never overwritten.
          </p>
          <div className="mt-3">
            <Toggle label="Use my AI providers for translations (better quality)" checked={useAi} onChange={toggleAi}
              hint="Off = Google Translate (free, unlimited). On = Claude/Gemini/… from the AI providers tab — better wording, but translating the whole site uses many requests and can use up free daily allowances the chatbot needs. Turn on when you have a paid key." />
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <Button onClick={() => run(false)} loading={running} disabled={missing}><Sparkles className="w-4 h-4" aria-hidden="true" /> Translate all content now</Button>
            <Button variant="secondary" onClick={() => run(true)} disabled={running || missing}>Re-translate everything</Button>
            {progress && <span className="text-sm text-gray-600" role="status">{progress}</span>}
          </div>
          {missing && <p className="text-sm text-amber-700 mt-2">The translations table is not installed yet — run migration 007 (supabase/RUN_IN_SQL_EDITOR.sql).</p>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Language">
        {MT.map(([code, label]) => (
          <button key={code} type="button" role="tab" aria-selected={locale === code} onClick={() => setLocale(code)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${locale === code ? 'bg-[#0A1628] text-white border-[#0A1628]' : 'bg-white text-gray-700 border-gray-200 hover:border-[#C9A84C]'}`}>
            {label}
          </button>
        ))}
      </div>
      <label className="relative block">
        <span className="sr-only">Search content translations</span>
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search ${count ?? ''} stored translations…`}
          className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C]" />
      </label>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-6">{missing ? '' : 'No stored translations yet. Click “Translate all content now”.'}</p>
      ) : (
        <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
          {rows.map(r => {
            const draft = drafts[r.source_hash];
            const long = r.source.length > 90 || /<\w/.test(r.source);
            return (
              <div key={r.source_hash} className="p-3 grid lg:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    {r.is_manual ? <Badge tone="gold">Corrected</Badge> : <Badge>{r.provider || 'auto'}</Badge>}
                  </div>
                  <p className="text-xs text-gray-600 break-words line-clamp-4"><span className="font-semibold">EN:</span> {r.source.replace(/<[^>]+>/g, ' ')}</p>
                </div>
                <div className="flex gap-2 items-start">
                  <label className="flex-1">
                    <span className="sr-only">Translation</span>
                    <textarea dir={isRtl ? 'rtl' : 'ltr'} rows={long ? 4 : 1} value={draft ?? r.value}
                      onChange={e => setDrafts(d => ({ ...d, [r.source_hash]: e.target.value }))}
                      className={`w-full px-3 py-2 border rounded-lg text-sm resize-y focus:outline-none focus:ring-2 focus:ring-[#C9A84C] ${draft !== undefined ? 'border-amber-400 bg-amber-50/40' : 'border-gray-200'}`} />
                  </label>
                  {draft !== undefined && <Button onClick={() => save(r)}>Save</Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
