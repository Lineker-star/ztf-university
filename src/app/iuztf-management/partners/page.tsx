'use client';
import { useState } from 'react';
import Image from 'next/image';
import { Plus, Pencil, Trash2, ArrowUp, ArrowDown, Loader2, ExternalLink } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { ImageUploader } from '@/components/admin/ImageUploader';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader, TextField, Toggle } from '@/components/admin/ui';
import { useTable } from '@/lib/admin/useTable';

interface PartnerRow { id: string; name: string; logo_url: string | null; website_url: string | null; display_order: number | null; is_active: boolean | null; [k: string]: unknown }

export default function PartnersAdminPage() {
  const t = useTable<PartnerRow>('cms_partners');
  const [edit, setEdit] = useState<Partial<PartnerRow> | null>(null);
  const [del, setDel] = useState<PartnerRow | null>(null);
  const set = (p: Partial<PartnerRow>) => setEdit(e => (e ? { ...e, ...p } : e));

  const submit = async () => {
    if (!edit?.name?.trim()) { showToast('Enter the partner name.', 'error'); return; }
    if (edit.website_url && !/^https?:\/\//i.test(edit.website_url)) { showToast('The website must start with https://', 'error'); return; }
    if (await t.save(edit, 'Partner saved.')) setEdit(null);
  };

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Partners & Affiliations" description="Logos and names shown in the “Affiliations & Partners” strip on the home page."
        actions={<Button variant="gold" onClick={() => setEdit({ name: '', is_active: true, display_order: t.rows.length + 1 })}><Plus className="w-4 h-4" />Add partner</Button>} />
      {t.missing && <MigrationNotice what="Partner management" />}
      <Card className="overflow-hidden">
        {t.loading ? <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
          : t.rows.length === 0 ? <EmptyState title="No partners yet." /> : (
            <ul className="divide-y divide-gray-100">
              {t.rows.map((p, i) => (
                <li key={p.id} className="flex items-center gap-4 p-4">
                  <div className="w-24 h-12 bg-gray-50 border border-gray-100 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0 relative">
                    {p.logo_url ? <Image src={p.logo_url} alt="" fill sizes="96px" className="object-contain p-1" unoptimized /> : <span className="text-[10px] text-gray-400">No logo</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#0A1628]">{p.name}</p>
                    {p.website_url && <a href={p.website_url} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 hover:text-[#A8893E] inline-flex items-center gap-1">{p.website_url}<ExternalLink className="w-3 h-3" /></a>}
                  </div>
                  {p.is_active === false && <Badge>Hidden</Badge>}
                  <div className="flex gap-1">
                    <button type="button" disabled={i === 0} onClick={() => t.move(p.id, -1)} className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                    <button type="button" disabled={i === t.rows.length - 1} onClick={() => t.move(p.id, 1)} className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                    <button type="button" onClick={() => setEdit(p)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${p.name}`}><Pencil className="w-4 h-4" /></button>
                    <button type="button" onClick={() => setDel(p)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${p.name}`}><Trash2 className="w-4 h-4" /></button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </Card>
      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit partner' : 'Add partner'}>
        {edit && (
          <div className="space-y-4">
            <TextField label="Name *" value={edit.name} onChange={v => set({ name: v })} />
            <TextField label="Website (optional)" type="url" value={edit.website_url} onChange={v => set({ website_url: v })} placeholder="https://" />
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-1">Logo (optional — the name is shown if empty)</p>
              <ImageUploader storagePath="partners" currentImage={edit.logo_url || undefined} onUpload={url => set({ logo_url: url })} />
            </div>
            <Toggle label="Visible on website" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={t.saving}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete partner" message={`Remove ${del?.name}?`}
        onConfirm={async () => { if (del) await t.remove(del.id, 'Partner deleted.'); setDel(null); }} onCancel={() => setDel(null)} />
    </div>
  );
}
