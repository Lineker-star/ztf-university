'use client';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { showToast } from '@/components/admin/Toast';
import { Button, Card, PageHeader } from '@/components/admin/ui';
import { publishSite } from '@/lib/admin/publish';
import { DEFAULT_INNOVATIONS, DEFAULT_PROJECTS, DEFAULT_RESEARCH_AREAS } from '@/data/research';

/**
 * Generic editor for list sections stored in cms_page_content as { items: [...] }.
 * Add a new editable section by adding an entry to SCHEMAS — the public page
 * reads it with getPageData(page)[section].items and falls back to its defaults.
 */
type Field =
  | { key: string; label: string; type: 'text' | 'textarea' | 'url' }
  | { key: string; label: string; type: 'select'; options: string[] }
  | { key: string; label: string; type: 'toggle' };
type Item = Record<string, string | boolean>;
interface Schema { page: string; section: string; title: string; description: string; itemLabel: (i: Item) => string; fields: Field[]; defaults: Item[]; viewUrl: string }

const ICONS = ['leaf', 'heart', 'cpu', 'scale', 'radio', 'barchart3', 'smartphone', 'database', 'stethoscope', 'users'];
const asItems = (v: unknown) => v as unknown as Item[];

const SCHEMAS: Schema[] = [
  {
    page: 'research', section: 'areas', title: 'Research — Research areas', viewUrl: '/en/research',
    description: 'The research domain cards on the Research page.',
    itemLabel: i => String(i.title_en || 'Untitled'),
    fields: [
      { key: 'icon', label: 'Icon', type: 'select', options: ICONS },
      { key: 'title_en', label: 'Title (EN)', type: 'text' }, { key: 'title_fr', label: 'Title (FR)', type: 'text' },
      { key: 'desc_en', label: 'Description (EN)', type: 'textarea' }, { key: 'desc_fr', label: 'Description (FR)', type: 'textarea' },
    ],
    defaults: asItems(DEFAULT_RESEARCH_AREAS),
  },
  {
    page: 'research', section: 'products', title: 'Research — Products & innovations', viewUrl: '/en/research',
    description: 'Products developed from research (shown as cards with a "Learn more" link).',
    itemLabel: i => String(i.name || 'Untitled'),
    fields: [
      { key: 'name', label: 'Name', type: 'text' }, { key: 'href', label: 'Link (https://…)', type: 'url' },
      { key: 'subtitle_en', label: 'Subtitle (EN)', type: 'text' }, { key: 'subtitle_fr', label: 'Subtitle (FR)', type: 'text' },
      { key: 'desc_en', label: 'Description (EN)', type: 'textarea' }, { key: 'desc_fr', label: 'Description (FR)', type: 'textarea' },
    ],
    defaults: asItems(DEFAULT_INNOVATIONS),
  },
  {
    page: 'research', section: 'projects', title: 'Research — Innovation projects', viewUrl: '/en/research',
    description: 'Ongoing projects with their status and team.',
    itemLabel: i => String(i.title_en || 'Untitled'),
    fields: [
      { key: 'icon', label: 'Icon', type: 'select', options: ICONS },
      { key: 'active', label: 'Active (green badge); off = in development', type: 'toggle' },
      { key: 'title_en', label: 'Title (EN)', type: 'text' }, { key: 'title_fr', label: 'Title (FR)', type: 'text' },
      { key: 'status_en', label: 'Status (EN)', type: 'text' }, { key: 'status_fr', label: 'Status (FR)', type: 'text' },
      { key: 'team_en', label: 'Team (EN)', type: 'text' }, { key: 'team_fr', label: 'Team (FR)', type: 'text' },
      { key: 'desc_en', label: 'Description (EN)', type: 'textarea' }, { key: 'desc_fr', label: 'Description (FR)', type: 'textarea' },
    ],
    defaults: asItems(DEFAULT_PROJECTS),
  },
];

const blank = (s: Schema): Item => Object.fromEntries(s.fields.map(f => [f.key, f.type === 'toggle' ? true : f.type === 'select' ? f.options[0] : '']));

export default function PageContentAdmin() {
  const [active, setActive] = useState(0);
  const schema = SCHEMAS[active];
  const [items, setItems] = useState<Item[]>([]);
  const [custom, setCustom] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true); setOpen(null); setDirty(false);
      const { createClientClient } = await import('@/lib/supabase/client');
      const { data } = await createClientClient().from('cms_page_content').select('data').eq('page', schema.page).eq('section', schema.section).maybeSingle();
      const list = (data?.data as { items?: Item[] } | null)?.items;
      setCustom(Array.isArray(list) && list.length > 0);
      setItems(Array.isArray(list) && list.length ? list : schema.defaults.map(d => ({ ...d })));
      setLoading(false);
    })();
  }, [schema]);

  const update = (i: number, key: string, v: string | boolean) => { setItems(list => list.map((it, j) => (j === i ? { ...it, [key]: v } : it))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => { setItems(list => { const n = [...list]; const j = i + d; if (j < 0 || j >= n.length) return n; [n[i], n[j]] = [n[j], n[i]]; return n; }); setDirty(true); };

  const save = async () => {
    for (const it of items) {
      const href = it.href;
      if (typeof href === 'string' && href && !/^https?:\/\//i.test(href)) { showToast(`Links must start with https:// (${href})`, 'error'); return; }
    }
    setSaving(true);
    const { createClientClient } = await import('@/lib/supabase/client');
    const { error } = await createClientClient().from('cms_page_content').upsert(
      { page: schema.page, section: schema.section, data: { items, updated_at: new Date().toISOString() }, updated_at: new Date().toISOString() },
      { onConflict: 'page,section' },
    );
    setSaving(false);
    if (error) { showToast(`Could not save: ${error.message}`, 'error'); return; }
    setCustom(true); setDirty(false);
    showToast('Saved — the page updates in a few seconds.');
    publishSite();
  };

  const reset = async () => {
    if (!confirm('Remove your changes and go back to the built-in content for this section?')) return;
    const { createClientClient } = await import('@/lib/supabase/client');
    const { error } = await createClientClient().from('cms_page_content').delete().eq('page', schema.page).eq('section', schema.section);
    if (error) { showToast(`Could not reset: ${error.message}`, 'error'); return; }
    setItems(schema.defaults.map(d => ({ ...d }))); setCustom(false); setDirty(false);
    showToast('Restored the built-in content.'); publishSite();
  };

  const input = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A84C]';

  return (
    <div className="space-y-6">
      <PageHeader title="Page Content" description="Edit the lists and cards shown on public pages. Content you write in English is translated automatically for the other languages."
        actions={<>
          <a href={schema.viewUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-gray-600 hover:text-[#0A1628] px-3 py-2">View page ↗</a>
          {custom && <Button variant="ghost" onClick={reset}><RotateCcw className="w-4 h-4" aria-hidden="true" /> Reset</Button>}
          <Button onClick={save} loading={saving} disabled={!dirty}>Save</Button>
        </>} />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Section">
        {SCHEMAS.map((s, i) => (
          <button key={`${s.page}.${s.section}`} type="button" role="tab" aria-selected={i === active}
            onClick={() => { if (dirty && !confirm('Discard unsaved changes?')) return; setActive(i); }}
            className={`px-3 py-2 rounded-lg text-sm font-medium border transition ${i === active ? 'bg-[#0A1628] text-white border-[#0A1628]' : 'bg-white text-gray-700 border-gray-200 hover:border-[#C9A84C]'}`}>
            {s.title}
          </button>
        ))}
      </div>

      <p className="text-sm text-gray-500">{schema.description} {custom ? '' : <em>(Showing built-in content — save to customise.)</em>}</p>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
      ) : (
        <div className="space-y-3">
          {items.map((it, i) => (
            <Card key={i} className="overflow-hidden">
              <div className="flex items-center gap-2 p-3">
                <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
                  className="flex-1 text-left font-semibold text-[#0A1628] text-sm truncate px-1">{i + 1}. {schema.itemLabel(it)}</button>
                <button type="button" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="p-2 rounded hover:bg-gray-100 disabled:opacity-30"><ArrowUp className="w-4 h-4" aria-hidden="true" /></button>
                <button type="button" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === items.length - 1} className="p-2 rounded hover:bg-gray-100 disabled:opacity-30"><ArrowDown className="w-4 h-4" aria-hidden="true" /></button>
                <button type="button" aria-label="Duplicate" onClick={() => { setItems(l => [...l.slice(0, i + 1), { ...it }, ...l.slice(i + 1)]); setDirty(true); }} className="p-2 rounded hover:bg-gray-100"><Copy className="w-4 h-4" aria-hidden="true" /></button>
                <button type="button" aria-label="Delete" onClick={() => { if (confirm('Delete this item?')) { setItems(l => l.filter((_, j) => j !== i)); setDirty(true); } }} className="p-2 rounded hover:bg-red-50 text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
              </div>
              {open === i && (
                <div className="grid sm:grid-cols-2 gap-3 p-4 border-t border-gray-100 bg-gray-50/50">
                  {schema.fields.map(f => (
                    <label key={f.key} className={`block text-sm ${f.type === 'textarea' ? 'sm:col-span-1' : ''}`}>
                      <span className="block text-xs font-semibold text-gray-600 mb-1">{f.label}</span>
                      {f.type === 'textarea' ? (
                        <textarea rows={3} className={input} value={String(it[f.key] ?? '')} onChange={e => update(i, f.key, e.target.value)} />
                      ) : f.type === 'select' ? (
                        <select className={input} value={String(it[f.key] ?? '')} onChange={e => update(i, f.key, e.target.value)}>
                          {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : f.type === 'toggle' ? (
                        <input type="checkbox" checked={Boolean(it[f.key])} onChange={e => update(i, f.key, e.target.checked)} className="w-5 h-5" />
                      ) : (
                        <input type={f.type === 'url' ? 'url' : 'text'} className={input} value={String(it[f.key] ?? '')} onChange={e => update(i, f.key, e.target.value)} />
                      )}
                    </label>
                  ))}
                </div>
              )}
            </Card>
          ))}
          <Button variant="secondary" onClick={() => { setItems(l => [...l, blank(schema)]); setOpen(items.length); setDirty(true); }}>
            <Plus className="w-4 h-4" aria-hidden="true" /> Add item
          </Button>
        </div>
      )}
    </div>
  );
}
