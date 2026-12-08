'use client';
import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, ExternalLink, Loader2, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { showToast } from '@/components/admin/Toast';
import SocialIcon, { SOCIAL_COLORS } from '@/components/shared/SocialIcon';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader, SelectField, TextField, Toggle } from '@/components/admin/ui';
import { loadSettings, saveSettings, useTable } from '@/lib/admin/useTable';
import { SOCIAL_PLATFORMS } from '@/lib/cms/defaults';

interface LinkRow {
  id: string; platform: string; label: string | null; handle: string | null; url: string;
  show_in_header: boolean | null; show_in_footer: boolean | null; show_floating: boolean | null; show_on_contact: boolean | null;
  display_order: number | null; is_active: boolean | null;
  [k: string]: unknown;
}
interface Video { url: string; title_en: string; title_fr: string }

const PLACES: { key: keyof LinkRow; label: string; hint: string }[] = [
  { key: 'show_in_header', label: 'Header', hint: 'Top navigation bar (large screens) and mobile menu' },
  { key: 'show_in_footer', label: 'Footer', hint: '“Follow us” icons at the bottom of every page' },
  { key: 'show_floating', label: 'Floating button', hint: 'Share button in the bottom-right corner' },
  { key: 'show_on_contact', label: 'Contact page', hint: 'Icons next to the WhatsApp button' },
];

const validUrl = (u: string) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(u.trim());

export default function SocialAdminPage() {
  const t = useTable<LinkRow>('cms_social_links');
  const [edit, setEdit] = useState<Partial<LinkRow> | null>(null);
  const [del, setDel] = useState<LinkRow | null>(null);
  const set = (p: Partial<LinkRow>) => setEdit(e => (e ? { ...e, ...p } : e));

  const submit = async () => {
    if (!edit) return;
    if (!validUrl(edit.url || '')) { showToast('Enter a full link starting with https://', 'error'); return; }
    const label = edit.label?.trim() || SOCIAL_PLATFORMS.find(p => p.key === edit.platform)?.label || 'Link';
    if (await t.save({ ...edit, label, url: edit.url!.trim() }, 'Social link saved.')) setEdit(null);
  };

  const togglePlace = (row: LinkRow, key: keyof LinkRow) => t.save({ id: row.id, [key]: !row[key] } as Partial<LinkRow>, 'Updated.');

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="Social Media" description="Choose which social networks appear on the website and where. Changes go live automatically."
        actions={<Button variant="gold" onClick={() => setEdit({ platform: 'facebook', url: 'https://', is_active: true, show_in_footer: true, show_on_contact: true, display_order: t.rows.length + 1 })}><Plus className="w-4 h-4" />Add link</Button>} />
      {t.missing && <MigrationNotice what="Social media management" />}

      <Card className="overflow-hidden mb-8">
        {t.loading ? <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
          : t.rows.length === 0 ? <EmptyState title="No social links yet." description="Add your Facebook page, YouTube channel, TikTok and more." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="p-3 text-left">Network</th>
                    {PLACES.map(p => <th key={String(p.key)} className="p-3 text-center" title={p.hint}>{p.label}</th>)}
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {t.rows.map((r, i) => (
                    <tr key={r.id}>
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: SOCIAL_COLORS[r.platform] || '#0A1628' }}>
                            <SocialIcon platform={r.platform} />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0A1628]">{r.label || r.platform}</p>
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 hover:text-[#A8893E] inline-flex items-center gap-1 max-w-[260px] truncate">
                              {r.handle || r.url}<ExternalLink className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </td>
                      {PLACES.map(p => (
                        <td key={String(p.key)} className="p-3 text-center">
                          <input type="checkbox" checked={!!r[p.key]} onChange={() => togglePlace(r, p.key)} className="w-4 h-4 accent-[#C9A84C]" aria-label={`${r.label || r.platform}: show in ${p.label}`} />
                        </td>
                      ))}
                      <td className="p-3 text-center">
                        <button type="button" onClick={() => t.save({ id: r.id, is_active: !(r.is_active !== false) } as Partial<LinkRow>, 'Updated.')}>
                          <Badge tone={r.is_active === false ? 'gray' : 'green'}>{r.is_active === false ? 'Hidden' : 'Live'}</Badge>
                        </button>
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-1">
                          <button type="button" disabled={i === 0} onClick={() => t.move(r.id, -1)} className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                          <button type="button" disabled={i === t.rows.length - 1} onClick={() => t.move(r.id, 1)} className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setEdit(r)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${r.label}`}><Pencil className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setDel(r)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${r.label}`}><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <WhatsAppCard />
        <VideosCard />
      </div>

      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit social link' : 'Add social link'} size="lg">
        {edit && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <SelectField label="Network" value={edit.platform} onChange={v => set({ platform: v })} options={SOCIAL_PLATFORMS.map(p => ({ value: p.key, label: p.label }))} />
              <TextField label="Label" value={edit.label} onChange={v => set({ label: v })} placeholder={SOCIAL_PLATFORMS.find(p => p.key === edit.platform)?.label} />
            </div>
            <TextField label="Link (URL) *" type="url" value={edit.url} onChange={v => set({ url: v })} placeholder="https://facebook.com/yourpage" hint="Paste the full address of your page or profile" />
            <TextField label="Handle / display text" value={edit.handle} onChange={v => set({ handle: v })} placeholder="@ztfuniversity" />
            <fieldset className="border border-gray-200 rounded-xl p-4 space-y-3">
              <legend className="px-2 text-sm font-bold text-[#0A1628]">Where to show it</legend>
              {PLACES.map(p => <Toggle key={String(p.key)} label={p.label} hint={p.hint} checked={!!edit[p.key]} onChange={v => set({ [p.key]: v } as Partial<LinkRow>)} />)}
            </fieldset>
            <Toggle label="Active" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={t.saving}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete social link" message={`Remove ${del?.label || del?.platform} from the website?`}
        onConfirm={async () => { if (del) await t.remove(del.id, 'Social link deleted.'); setDel(null); }} onCancel={() => setDel(null)} />
    </div>
  );
}

function WhatsAppCard() {
  const [num, setNum] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadSettings(['whatsapp_number']).then(v => setNum(v.whatsapp_number || '')); }, []);
  const save = async () => {
    setBusy(true);
    const err = await saveSettings({ whatsapp_number: num.trim() }, 'contact');
    setBusy(false);
    showToast(err ? `Could not save: ${err.message}` : 'WhatsApp number saved.', err ? 'error' : 'success');
  };
  const digits = num.replace(/\D/g, '');
  return (
    <Card className="p-6">
      <h2 className="font-bold text-[#0A1628] mb-1 flex items-center gap-2"><SocialIcon platform="whatsapp" className="w-5 h-5 text-[#25D366]" />WhatsApp button</h2>
      <p className="text-sm text-gray-600 mb-4">The green chat button on every page and the Contact page. Leave empty to hide it.</p>
      <TextField label="WhatsApp number (with country code)" value={num} onChange={setNum} placeholder="+237 679 42 47 10" />
      {digits && <p className="text-xs text-gray-500 mt-2">Opens: <a className="text-[#A8893E] underline" href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">wa.me/{digits}</a></p>}
      <div className="flex justify-end mt-4"><Button variant="gold" onClick={save} loading={busy}>Save</Button></div>
    </Card>
  );
}

function VideosCard() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    loadSettings(['media_videos']).then(v => { try { const a = JSON.parse(v.media_videos || '[]'); if (Array.isArray(a)) setVideos(a); } catch { /* ignore */ } });
  }, []);
  const save = async () => {
    const clean = videos.filter(v => v.url.trim());
    setBusy(true);
    const err = await saveSettings({ media_videos: JSON.stringify(clean) }, 'media');
    setBusy(false);
    showToast(err ? `Could not save: ${err.message}` : 'Videos saved.', err ? 'error' : 'success');
  };
  const upd = (i: number, p: Partial<Video>) => setVideos(v => v.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <Card className="p-6">
      <h2 className="font-bold text-[#0A1628] mb-1 flex items-center gap-2"><SocialIcon platform="youtube" className="w-5 h-5 text-red-600" />Videos on the Media page</h2>
      <p className="text-sm text-gray-600 mb-4">Paste YouTube links. They are embedded on the Media page in this order.</p>
      <div className="space-y-3">
        {videos.map((v, i) => (
          <div key={i} className="border border-gray-200 rounded-xl p-3 space-y-2 relative">
            <button type="button" onClick={() => setVideos(videos.filter((_, j) => j !== i))} className="absolute top-2 right-2 p-1 text-red-600 hover:bg-red-50 rounded" aria-label="Remove video"><X className="w-4 h-4" /></button>
            <TextField label="YouTube link" value={v.url} onChange={x => upd(i, { url: x })} placeholder="https://www.youtube.com/watch?v=…" />
            <div className="grid sm:grid-cols-2 gap-2">
              <TextField label="Title (EN)" value={v.title_en} onChange={x => upd(i, { title_en: x })} />
              <TextField label="Titre (FR)" value={v.title_fr} onChange={x => upd(i, { title_fr: x })} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-4">
        <Button variant="ghost" onClick={() => setVideos([...videos, { url: '', title_en: '', title_fr: '' }])}><Plus className="w-4 h-4" />Add video</Button>
        <Button variant="gold" onClick={save} loading={busy}>Save videos</Button>
      </div>
    </Card>
  );
}
