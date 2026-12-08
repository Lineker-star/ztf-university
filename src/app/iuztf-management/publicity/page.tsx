'use client';
import { useMemo, useState } from 'react';
import Image from 'next/image';
import { Plus, Pencil, Trash2, Copy, Loader2, Eye, MousePointerClick, Megaphone } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader, SelectField, TextArea, TextField, Toggle } from '@/components/admin/ui';
import { useTable } from '@/lib/admin/useTable';
import { AD_THEMES } from '@/components/publicity/track';

interface AdRow {
  id: string; name: string; title_en: string | null; title_fr: string | null; body_en: string | null; body_fr: string | null;
  image_url: string | null; link_url: string | null; cta_label_en: string | null; cta_label_fr: string | null;
  placement: string; pages: string[] | null; theme: string | null; open_in_new_tab: boolean | null;
  starts_at: string | null; ends_at: string | null; display_order: number | null; is_active: boolean | null;
  impressions: number | null; clicks: number | null;
  [k: string]: unknown;
}

const PLACEMENTS = [
  { value: 'announcement_bar', label: 'Announcement bar (top of every page)', hint: 'Short one-line message with a link. Best for deadlines and open days.' },
  { value: 'popup', label: 'Popup (once per visit)', hint: 'Appears after 4 seconds, once per browser session. Never on the application form.' },
  { value: 'home_after_hero', label: 'Home — below the statistics', hint: 'Large banner near the top of the home page.' },
  { value: 'home_middle', label: 'Home — middle', hint: 'Between “Why ZTF” and the partners section.' },
  { value: 'home_before_footer', label: 'Home — before contact strip', hint: 'Bottom of the home page.' },
  { value: 'page_top', label: 'Top of selected pages', hint: 'Under the page banner of the pages you choose (e.g. Admission, Blog).' },
  { value: 'footer', label: 'Footer (every page)', hint: 'Above the footer links on every page.' },
];
const PAGES = ['admission', 'blog', 'schools', 'programs', 'about', 'contact', 'faculty', 'research', 'gallery', 'media'];

const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

function status(ad: AdRow): { label: string; tone: 'green' | 'gray' | 'amber' | 'red' } {
  if (ad.is_active === false) return { label: 'Paused', tone: 'gray' };
  const now = Date.now();
  if (ad.starts_at && new Date(ad.starts_at).getTime() > now) return { label: 'Scheduled', tone: 'amber' };
  if (ad.ends_at && new Date(ad.ends_at).getTime() < now) return { label: 'Ended', tone: 'red' };
  return { label: 'Running', tone: 'green' };
}

export default function PublicityAdminPage() {
  const t = useTable<AdRow>('cms_ads');
  const [edit, setEdit] = useState<Partial<AdRow> | null>(null);
  const [del, setDel] = useState<AdRow | null>(null);
  const [filter, setFilter] = useState('');
  const set = (p: Partial<AdRow>) => setEdit(e => (e ? { ...e, ...p } : e));
  const list = useMemo(() => t.rows.filter(r => !filter || r.placement === filter), [t.rows, filter]);
  const totals = useMemo(() => t.rows.reduce((a, r) => ({ imp: a.imp + (r.impressions || 0), clk: a.clk + (r.clicks || 0) }), { imp: 0, clk: 0 }), [t.rows]);

  const submit = async () => {
    if (!edit) return;
    if (!edit.name?.trim()) { showToast('Give the campaign an internal name.', 'error'); return; }
    if (!edit.title_en?.trim() && !edit.image_url) { showToast('Add a title or an image.', 'error'); return; }
    if (edit.starts_at && edit.ends_at && edit.ends_at < edit.starts_at) { showToast('The end date is before the start date.', 'error'); return; }
    const { impressions: _i, clicks: _c, ...rest } = edit; void _i; void _c;
    if (await t.save({ ...rest, title_fr: rest.title_fr || rest.title_en, body_fr: rest.body_fr || rest.body_en, cta_label_fr: rest.cta_label_fr || rest.cta_label_en }, 'Campaign saved.')) setEdit(null);
  };

  const place = PLACEMENTS.find(p => p.value === edit?.placement);
  const theme = AD_THEMES[edit?.theme || 'gold'] || AD_THEMES.gold;

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="Publicity & Ads" description="Create promotional banners, popups and announcement bars, choose where and when they appear, and track views and clicks."
        actions={<Button variant="gold" onClick={() => setEdit({ name: '', placement: 'home_after_hero', theme: 'gold', is_active: true, pages: [], display_order: t.rows.length + 1, link_url: '/admission/apply', cta_label_en: 'Apply now', cta_label_fr: 'Postuler' })}><Plus className="w-4 h-4" />New campaign</Button>} />
      {t.missing && <MigrationNotice what="Publicity management" />}

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <Card className="p-4"><p className="text-xs text-gray-500 uppercase font-bold">Running now</p><p className="text-2xl font-bold text-[#0A1628]">{t.rows.filter(r => status(r).label === 'Running').length}</p></Card>
        <Card className="p-4"><p className="text-xs text-gray-500 uppercase font-bold flex items-center gap-1"><Eye className="w-3.5 h-3.5" />Total views</p><p className="text-2xl font-bold text-[#0A1628]">{totals.imp.toLocaleString()}</p></Card>
        <Card className="p-4"><p className="text-xs text-gray-500 uppercase font-bold flex items-center gap-1"><MousePointerClick className="w-3.5 h-3.5" />Total clicks</p><p className="text-2xl font-bold text-[#0A1628]">{totals.clk.toLocaleString()} <span className="text-sm text-gray-500 font-normal">{totals.imp ? `(${((totals.clk / totals.imp) * 100).toFixed(1)}% CTR)` : ''}</span></p></Card>
      </div>

      <div className="flex justify-end mb-3">
        <select aria-label="Filter by placement" value={filter} onChange={e => setFilter(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
          <option value="">All placements</option>
          {PLACEMENTS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
      </div>

      {t.loading ? <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
        : list.length === 0 ? <Card><EmptyState title="No campaigns yet." description="Promote admissions, open days, events or new programmes across the website." /></Card> : (
          <div className="grid md:grid-cols-2 gap-4">
            {list.map(ad => {
              const st = status(ad);
              const th = AD_THEMES[ad.theme || 'gold'] || AD_THEMES.gold;
              return (
                <Card key={ad.id} className="overflow-hidden flex flex-col">
                  <div className={`p-4 ${th.card} flex gap-3 items-center min-h-[96px]`}>
                    {ad.image_url && <div className="relative w-20 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-black/10"><Image src={ad.image_url} alt="" fill sizes="80px" className="object-cover" unoptimized /></div>}
                    <div className="min-w-0">
                      <p className="font-bold leading-snug line-clamp-2">{ad.title_en || <span className="opacity-70">(image only)</span>}</p>
                      {ad.body_en && <p className={`text-xs line-clamp-2 ${th.text}`}>{ad.body_en}</p>}
                    </div>
                  </div>
                  <div className="p-4 flex-1 flex flex-col gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-[#0A1628] text-sm mr-auto">{ad.name}</p>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    <p className="text-xs text-gray-600">{PLACEMENTS.find(p => p.value === ad.placement)?.label || ad.placement}{ad.placement === 'page_top' && ad.pages?.length ? ` — ${ad.pages.join(', ')}` : ''}</p>
                    {(ad.starts_at || ad.ends_at) && (
                      <p className="text-xs text-gray-500">{ad.starts_at ? new Date(ad.starts_at).toLocaleString() : 'Now'} → {ad.ends_at ? new Date(ad.ends_at).toLocaleString() : 'no end date'}</p>
                    )}
                    <div className="flex items-center gap-4 text-xs text-gray-600 mt-auto pt-2">
                      <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{(ad.impressions || 0).toLocaleString()}</span>
                      <span className="flex items-center gap-1"><MousePointerClick className="w-3.5 h-3.5" />{(ad.clicks || 0).toLocaleString()}</span>
                      <div className="ml-auto flex gap-1">
                        <Button variant="ghost" className="!px-2" onClick={() => t.save({ id: ad.id, is_active: ad.is_active === false } as Partial<AdRow>, ad.is_active === false ? 'Campaign resumed.' : 'Campaign paused.')}>{ad.is_active === false ? 'Resume' : 'Pause'}</Button>
                        <button type="button" onClick={() => setEdit(ad)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${ad.name}`}><Pencil className="w-4 h-4" /></button>
                        <button type="button" onClick={() => { const { id: _x, impressions: _i, clicks: _c, ...rest } = ad; void _x; void _i; void _c; setEdit({ ...rest, name: `${ad.name} (copy)`, is_active: false }); }} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Duplicate ${ad.name}`}><Copy className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setDel(ad)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${ad.name}`}><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit campaign' : 'New campaign'} size="xl">
        {edit && (
          <div className="grid lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3 space-y-4">
              <TextField label="Internal name *" value={edit.name} onChange={v => set({ name: v })} placeholder="e.g. Admissions 2026 – home banner" />
              <SelectField label="Placement" value={edit.placement} onChange={v => set({ placement: v })} options={PLACEMENTS.map(p => ({ value: p.value, label: p.label }))} hint={place?.hint} />
              {edit.placement === 'page_top' && (
                <fieldset>
                  <legend className="text-xs font-semibold text-gray-700 mb-1">Show on pages (none selected = all pages)</legend>
                  <div className="flex flex-wrap gap-2">
                    {PAGES.map(pg => {
                      const on = (edit.pages || []).includes(pg);
                      return <button key={pg} type="button" aria-pressed={on} onClick={() => set({ pages: on ? (edit.pages || []).filter(x => x !== pg) : [...(edit.pages || []), pg] })}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${on ? 'bg-[#0A1628] text-white border-[#0A1628]' : 'bg-white text-gray-700 border-gray-300'}`}>{pg}</button>;
                    })}
                  </div>
                </fieldset>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <TextField label="Title (English)" value={edit.title_en} onChange={v => set({ title_en: v })} maxLength={140} />
                <TextField label="Titre (Français)" value={edit.title_fr} onChange={v => set({ title_fr: v })} maxLength={140} />
              </div>
              {edit.placement !== 'announcement_bar' && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <TextArea label="Text (English)" value={edit.body_en} onChange={v => set({ body_en: v })} maxLength={400} />
                  <TextArea label="Texte (Français)" value={edit.body_fr} onChange={v => set({ body_fr: v })} maxLength={400} />
                </div>
              )}
              <div className="grid sm:grid-cols-3 gap-4">
                <TextField label="Link" value={edit.link_url} onChange={v => set({ link_url: v })} placeholder="/admission/apply or https://…" />
                <TextField label="Button (EN)" value={edit.cta_label_en} onChange={v => set({ cta_label_en: v })} />
                <TextField label="Bouton (FR)" value={edit.cta_label_fr} onChange={v => set({ cta_label_fr: v })} />
              </div>
              {edit.placement !== 'announcement_bar' && (
                <div>
                  <p className="text-xs font-semibold text-gray-700 mb-1">Image (optional — an image without a title becomes a full clickable banner)</p>
                  <ImageUploader storagePath="ads" currentImage={edit.image_url || undefined} onUpload={url => set({ image_url: url })} />
                  {edit.image_url && <button type="button" className="text-xs text-red-600 mt-1" onClick={() => set({ image_url: null })}>Remove image</button>}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <TextField label="Start (optional)" type="datetime-local" value={toLocalInput(edit.starts_at ?? null)} onChange={v => set({ starts_at: fromLocalInput(v) })} />
                <TextField label="End (optional)" type="datetime-local" value={toLocalInput(edit.ends_at ?? null)} onChange={v => set({ ends_at: fromLocalInput(v) })} />
              </div>
              <div className="flex flex-wrap gap-6">
                <Toggle label="Active" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
                <Toggle label="Open link in a new tab" checked={!!edit.open_in_new_tab} onChange={v => set({ open_in_new_tab: v })} />
              </div>
            </div>
            <div className="lg:col-span-2 space-y-4">
              <fieldset>
                <legend className="text-xs font-semibold text-gray-700 mb-2">Colour theme</legend>
                <div className="grid grid-cols-4 gap-2">
                  {Object.entries(AD_THEMES).map(([k, v]) => (
                    <button key={k} type="button" aria-pressed={edit.theme === k} onClick={() => set({ theme: k })}
                      className={`h-10 rounded-lg ${v.card} text-[10px] font-bold capitalize ring-offset-2 ${edit.theme === k ? 'ring-2 ring-[#C9A84C]' : ''}`}>{k}</button>
                  ))}
                </div>
              </fieldset>
              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2 flex items-center gap-1"><Megaphone className="w-3.5 h-3.5" />Preview</p>
                {edit.placement === 'announcement_bar' ? (
                  <div className={`${theme.bar} text-sm rounded-lg px-3 py-2 flex items-center gap-2`}>
                    <span className="flex-1 font-semibold truncate">{edit.title_en || 'Your announcement'}</span>
                    {edit.link_url && <span className="font-bold underline">{edit.cta_label_en || 'Learn more'}</span>}
                  </div>
                ) : (
                  <div className={`rounded-2xl overflow-hidden shadow ${theme.card}`}>
                    {edit.image_url && <div className="relative aspect-[16/9]"><Image src={edit.image_url} alt="" fill sizes="400px" className="object-cover" unoptimized /></div>}
                    {(edit.title_en || !edit.image_url) && (
                      <div className="p-5">
                        <p className="text-lg font-bold font-heading">{edit.title_en || 'Campaign title'}</p>
                        {edit.body_en && <p className={`text-sm mt-1 ${theme.text}`}>{edit.body_en}</p>}
                        {edit.link_url && <span className={`inline-block mt-3 text-sm font-bold px-4 py-2 rounded-lg ${theme.button}`}>{edit.cta_label_en || 'Learn more'}</span>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="lg:col-span-5 flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={t.saving}>Save campaign</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete campaign" message={`Delete “${del?.name}” and its statistics? Pause it instead to keep the numbers.`}
        onConfirm={async () => { if (del) await t.remove(del.id, 'Campaign deleted.'); setDel(null); }} onCancel={() => setDel(null)} />
    </div>
  );
}
