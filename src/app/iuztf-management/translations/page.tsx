'use client';
import { useEffect, useMemo, useState } from 'react';
import { Loader2, RotateCcw, Search, Globe2 } from 'lucide-react';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, MigrationNotice, PageHeader, Toggle } from '@/components/admin/ui';
import { publishSite } from '@/lib/admin/publish';
import { loadSettings, saveSettings } from '@/lib/admin/useTable';
import ContentTranslations from './ContentTranslations';
import en from '@/messages/en.json';
import fr from '@/messages/fr.json';
import es from '@/messages/es.json';
import de from '@/messages/de.json';
import pt from '@/messages/pt.json';
import zh from '@/messages/zh.json';
import ar from '@/messages/ar.json';
import ko from '@/messages/ko.json';
import nl from '@/messages/nl.json';
import ru from '@/messages/ru.json';

type Dict = Record<string, unknown>;
const FILES: Record<string, Dict> = { en, fr, es, de, pt, zh, ar, ko, nl, ru };
const LANGS = [
  ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português'],
  ['zh', '中文'], ['ar', 'العربية'], ['ko', '한국어'], ['nl', 'Nederlands'], ['ru', 'Русский'],
] as const;
const SECTION_LABELS: Record<string, string> = {
  nav: 'Header & menu', hero: 'Home hero', stats: 'Statistics', about: 'About', schools: 'Schools', programs: 'Programmes',
  faculty: 'Faculty', research: 'Research', admission: 'Admission', gallery: 'Gallery', blog: 'Blog', contact: 'Contact',
  footer: 'Footer', common: 'Buttons & common', why_ztf: 'Why ZTF', online: 'Online learning', institutes: 'Institutes',
  errors: 'Errors', toast: 'Notifications', phrases: 'Page texts (buttons, labels, short texts)',
};

const flatten = (o: Dict, p = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flatten(v as Dict, `${p}${k}.`) : [[`${p}${k}`, String(v)]]));
const FLAT: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(FILES).map(([l, d]) => [l, Object.fromEntries(flatten(d))]));
const KEYS = Object.keys(FLAT.en);

/** Override any interface text, in any of the 10 languages. Empty = use the built-in translation. */
export default function TranslationsAdmin() {
  const [locale, setLocale] = useState('fr');
  const [section, setSection] = useState('all');
  const [query, setQuery] = useState('');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, Record<string, string>>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [widget, setWidget] = useState(false);

  useEffect(() => {
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const { data, error } = await createClientClient().from('site_translations').select('locale,key,value');
      if (error) setMissing(true);
      const map: Record<string, Record<string, string>> = {};
      (data || []).forEach(r => { (map[r.locale] ||= {})[r.key] = r.value; });
      setOverrides(map);
      const s = await loadSettings(['translate_widget']);
      setWidget(s.translate_widget === 'true');
      setLoading(false);
    })();
  }, []);


  const sections = useMemo(() => Array.from(new Set(KEYS.map(k => k.split('.')[0]))), []);
  const current = useMemo(() => overrides[locale] || {}, [overrides, locale]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KEYS.filter(k => {
      if (section !== 'all' && !k.startsWith(`${section}.`)) return false;
      if (onlyCustom && current[k] === undefined) return false;
      if (!q) return true;
      return [k, FLAT.en[k], FLAT[locale]?.[k], current[k]].some(v => v?.toLowerCase().includes(q));
    });
  }, [section, query, onlyCustom, current, locale]);

  const dirty = Object.keys(drafts).length;

  const save = async () => {
    setSaving(true);
    const { createClientClient } = await import('@/lib/supabase/client');
    const db = createClientClient();
    const upserts = Object.entries(drafts).filter(([, v]) => v.trim()).map(([key, value]) => ({ locale, key, value: value.trim(), updated_at: new Date().toISOString() }));
    const deletes = Object.entries(drafts).filter(([, v]) => !v.trim()).map(([k]) => k);
    let err: string | null = null;
    if (upserts.length) {
      const { error } = await db.from('site_translations').upsert(upserts, { onConflict: 'locale,key' });
      if (error) err = error.message;
    }
    if (!err && deletes.length) {
      const { error } = await db.from('site_translations').delete().eq('locale', locale).in('key', deletes);
      if (error) err = error.message;
    }
    setSaving(false);
    if (err) { showToast(`Could not save: ${err}`, 'error'); return; }
    setOverrides(o => {
      const next = { ...(o[locale] || {}) };
      upserts.forEach(u => { next[u.key] = u.value; });
      deletes.forEach(k => { delete next[k]; });
      return { ...o, [locale]: next };
    });
    setDrafts({});
    showToast(`${upserts.length + deletes.length} text${upserts.length + deletes.length === 1 ? '' : 's'} saved.`);
    publishSite();
  };

  const toggleWidget = async (v: boolean) => {
    setWidget(v);
    try { await saveSettings({ translate_widget: String(v) }, 'general'); showToast('Saved.'); publishSite(); }
    catch (e) { showToast(`Could not save: ${(e as Error).message}`, 'error'); }
  };

  const customCount = Object.keys(current).length;
  const isRtl = locale === 'ar';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Site Text & Translations"
        description="Change any menu label, button, heading or message on the website, in each of the 10 languages. Leave a field empty to use the built-in translation."
        actions={<Button onClick={save} loading={saving} disabled={!dirty || missing}>Save {dirty ? `(${dirty})` : ''}</Button>}
      />
      {missing && <MigrationNotice what="Site text overrides" />}

      <Card className="p-4">
        <div className="flex items-start gap-3">
          <Globe2 className="w-5 h-5 text-[#C9A84C] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <Toggle label="Also show the Google Translate widget (backup)" checked={widget} onChange={toggleWidget}
              hint="Not needed any more: every page, menu and content item is already translated on the server into the 10 languages (see “Content translations” below). Turn this on only if you want visitors to also get Google's in-browser translation." />
          </div>
        </div>
      </Card>

      <ContentTranslations />

      <h2 className="font-semibold text-[#0A1628] pt-2">Interface texts</h2>
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Language">
          {LANGS.map(([code, label]) => (
            <button key={code} type="button" role="tab" aria-selected={locale === code} onClick={() => { if (dirty && !confirm('Discard unsaved changes?')) return; setDrafts({}); setLocale(code); }}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition ${locale === code ? 'bg-[#0A1628] text-white border-[#0A1628]' : 'bg-white text-gray-700 border-gray-200 hover:border-[#C9A84C]'}`}>
              {label}{overrides[code] && Object.keys(overrides[code]).length > 0 && <span className="ml-1 text-[#C9A84C]">•</span>}
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-[1fr_auto_auto] gap-2 items-center">
          <label className="relative">
            <span className="sr-only">Search texts</span>
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search any text…"
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C]" />
          </label>
          <select value={section} onChange={e => setSection(e.target.value)} aria-label="Section"
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white">
            <option value="all">All sections</option>
            {sections.map(s => <option key={s} value={s}>{SECTION_LABELS[s] || s}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-600 px-2">
            <input type="checkbox" checked={onlyCustom} onChange={e => setOnlyCustom(e.target.checked)} /> Customised only ({customCount})
          </label>
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
      ) : (
        <Card className="divide-y divide-gray-100">
          {rows.length === 0 && <p className="p-6 text-sm text-gray-500 text-center">No texts match.</p>}
          {rows.map(k => {
            const builtIn = FLAT[locale]?.[k] ?? FLAT.en[k];
            const saved = current[k];
            const value = drafts[k] ?? saved ?? '';
            const changed = drafts[k] !== undefined;
            return (
              <div key={k} className="p-4 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-[11px] text-gray-500 break-all">{k}</code>
                    {saved !== undefined && <Badge tone="gold">Custom</Badge>}
                    {changed && <Badge tone="amber">Unsaved</Badge>}
                  </div>
                  {locale !== 'en' && <p className="text-xs text-gray-500 mt-1"><span className="font-semibold">EN:</span> {FLAT.en[k]}</p>}
                </div>
                <div className="flex gap-2 items-start">
                  <label className="flex-1">
                    <span className="sr-only">{k}</span>
                    <textarea dir={isRtl ? 'rtl' : 'ltr'} rows={builtIn.length > 80 ? 3 : 1} value={value} placeholder={builtIn}
                      onChange={e => setDrafts(d => ({ ...d, [k]: e.target.value }))}
                      className={`w-full px-3 py-2 border rounded-lg text-sm resize-y focus:outline-none focus:ring-2 focus:ring-[#C9A84C] ${changed ? 'border-amber-400 bg-amber-50/40' : 'border-gray-200'}`} />
                  </label>
                  {(saved !== undefined || changed) && (
                    <button type="button" title="Use built-in text" aria-label={`Reset ${k}`}
                      onClick={() => setDrafts(d => { if (saved === undefined) { const n = { ...d }; delete n[k]; return n; } return { ...d, [k]: '' }; })}
                      className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50"><RotateCcw className="w-4 h-4" aria-hidden="true" /></button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
