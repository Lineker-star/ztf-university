'use client';
import { useState } from 'react';
import { Plus, Pencil, Trash2, Info } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, SelectField, TextArea, TextField, Toggle } from '@/components/admin/ui';
import { LEVEL_BADGE, type Level } from '@/lib/cms/levels';
import type { AcademicData } from './types';

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const COLORS = Object.keys(LEVEL_BADGE);
const EMPTY: Level = {
  code: '', short_en: '', short_fr: '', name_en: '', name_fr: '', description_en: '', description_fr: '',
  default_duration_years: 2, fee_period: 'year', color: 'blue', display_order: 10, is_active: true,
};

export default function LevelsPanel({ data, db, reload, afterSave }: { data: AcademicData; db: Db; reload: () => Promise<void>; afterSave: () => void }) {
  const [editing, setEditing] = useState<(Level & { isNew?: boolean }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Level | null>(null);
  const count = (code: string) => data.programs.filter(p => p.level_code === code).length;
  const missing = (code: string) => data.programs.filter(p => p.level_code === code && p.tuition_fee_xaf === null && p.is_active !== false).length;

  const save = async () => {
    if (!editing) return;
    const code = editing.code.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!code || !editing.short_en.trim() || !editing.name_en.trim()) { showToast('Code, short name and full name (English) are required.', 'error'); return; }
    setSaving(true);
    const { isNew, ...row } = editing;
    const payload = { ...row, code, short_fr: row.short_fr || row.short_en, name_fr: row.name_fr || row.name_en, updated_at: new Date().toISOString() };
    const res = isNew
      ? await db.from('cms_program_levels').insert(payload)
      : await db.from('cms_program_levels').update(payload).eq('code', code);
    if (!res.error && !isNew) {
      // keep the legacy English label on programme rows in step
      await db.from('cms_programs').update({ level: payload.short_en }).eq('level_code', code);
    }
    setSaving(false);
    if (res.error) { showToast(`Could not save: ${res.error.message}`, 'error'); return; }
    showToast(isNew ? 'Level added.' : 'Level updated.');
    setEditing(null);
    await reload(); afterSave();
  };

  const remove = async () => {
    if (!deleting) return;
    const { error } = await db.from('cms_program_levels').delete().eq('code', deleting.code);
    setDeleting(null);
    if (error) showToast(error.message, 'error'); else { showToast('Level deleted.'); await reload(); afterSave(); }
  };

  const e = editing;
  const set = (patch: Partial<Level>) => setEditing(cur => (cur ? { ...cur, ...patch } : cur));

  return (
    <>
      <div className="flex gap-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-4 mb-4 text-sm">
        <Info className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p>Each level has an <strong>English</strong> name (used on English and all other language pages) and a <strong>French</strong> name (used on French pages) — e.g. <em>BTech</em> / <em>Licence Pro</em>.</p>
          <p className="mt-1">A specialty can be offered at several levels, each with its own fees. Add or remove levels for a specialty in <strong>Programmes &amp; Fees → By specialty</strong>.</p>
        </div>
      </div>
      {!data.levelsReady && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4">These are the built-in levels. They become editable once the database update (migration 006) has been run.</p>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="p-3 text-left">Level</th>
                <th className="p-3 text-left">English</th>
                <th className="p-3 text-left">Français</th>
                <th className="p-3 text-center">Duration</th>
                <th className="p-3 text-center">Programmes</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.levels.map(l => (
                <tr key={l.code} className={l.is_active ? '' : 'text-gray-400 bg-gray-50/60'}>
                  <td className="p-3"><span className={`text-xs font-bold px-2 py-0.5 rounded-full ${LEVEL_BADGE[l.color] || LEVEL_BADGE.gray}`}>{l.short_en}</span> <code className="text-xs text-gray-400 ml-1">{l.code}</code></td>
                  <td className="p-3"><strong>{l.short_en}</strong><span className="block text-xs text-gray-500">{l.name_en}</span></td>
                  <td className="p-3"><strong>{l.short_fr}</strong><span className="block text-xs text-gray-500">{l.name_fr}</span></td>
                  <td className="p-3 text-center whitespace-nowrap">{l.default_duration_years ? `${l.default_duration_years} yr` : '—'}<span className="block text-[11px] text-gray-400">fee per {l.fee_period}</span></td>
                  <td className="p-3 text-center">{count(l.code)}{missing(l.code) > 0 && <span className="block text-[11px] text-amber-700">{missing(l.code)} without fee</span>}</td>
                  <td className="p-3 text-center"><Badge tone={l.is_active ? 'green' : 'gray'}>{l.is_active ? 'Shown' : 'Hidden'}</Badge></td>
                  <td className="p-3">
                    <div className="flex justify-end gap-1">
                      <button type="button" disabled={!data.levelsReady} onClick={() => setEditing({ ...l })} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600 disabled:opacity-40" aria-label={`Edit ${l.short_en}`}><Pencil className="w-4 h-4" /></button>
                      <button type="button" disabled={!data.levelsReady || count(l.code) > 0} title={count(l.code) > 0 ? 'Move or delete its programmes first' : 'Delete'}
                        onClick={() => setDeleting(l)} className="p-2 rounded-lg hover:bg-red-50 text-red-600 disabled:opacity-30" aria-label={`Delete ${l.short_en}`}><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="mt-3">
        <Button variant="gold" disabled={!data.levelsReady} onClick={() => setEditing({ ...EMPTY, display_order: data.levels.length + 1, isNew: true })}>
          <Plus className="w-4 h-4" aria-hidden="true" />Add a level
        </Button>
      </div>

      <Modal isOpen={!!e} onClose={() => setEditing(null)} title={e?.isNew ? 'Add level' : `Edit level — ${e?.short_en}`} size="lg">
        {e && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-3 gap-4">
              <TextField label="Code *" value={e.code} onChange={v => set({ code: v })} disabled={!e.isNew} hint="Short id, e.g. phd (cannot change later)" />
              <TextField label="Duration (years)" type="number" min={0} step="0.5" value={e.default_duration_years} onChange={v => set({ default_duration_years: v === '' ? null : Number(v) })} hint="Default for new programmes" />
              <SelectField label="Fee shown per" value={e.fee_period} onChange={v => set({ fee_period: v === 'programme' ? 'programme' : 'year' })}
                options={[{ value: 'year', label: 'Year' }, { value: 'programme', label: 'Whole programme' }]} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <TextField label="Short name (English) *" value={e.short_en} onChange={v => set({ short_en: v })} hint="e.g. BTech — also used for all other languages" />
              <TextField label="Nom court (Français)" value={e.short_fr} onChange={v => set({ short_fr: v })} hint="ex. Licence Pro" />
              <TextField label="Full name (English) *" value={e.name_en} onChange={v => set({ name_en: v })} hint="e.g. Bachelor of Technology" />
              <TextField label="Nom complet (Français)" value={e.name_fr} onChange={v => set({ name_fr: v })} hint="ex. Licence Professionnelle" />
              <TextArea label="Description (English)" rows={2} value={e.description_en} onChange={v => set({ description_en: v })} hint="Entry level, what it leads to…" />
              <TextArea label="Description (Français)" rows={2} value={e.description_fr} onChange={v => set({ description_fr: v })} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <SelectField label="Badge colour" value={e.color} onChange={v => set({ color: v })} options={COLORS.map(c => ({ value: c, label: c }))} />
              <TextField label="Display order" type="number" value={e.display_order} onChange={v => set({ display_order: Number(v) || 0 })} />
            </div>
            <Toggle label="Shown on the website" checked={e.is_active} onChange={v => set({ is_active: v })} />
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="gold" onClick={save} loading={saving}>Save level</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal open={!!deleting} title="Delete level" message={`Delete the level “${deleting?.short_en}”? This cannot be undone.`}
        onConfirm={remove} onCancel={() => setDeleting(null)} />
    </>
  );
}
