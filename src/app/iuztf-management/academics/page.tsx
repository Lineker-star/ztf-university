'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Layers, GraduationCap, Wallet, Plus, Pencil, Trash2, Loader2, Award } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader, SelectField, TextArea, TextField, Toggle } from '@/components/admin/ui';
import { publishSite } from '@/lib/admin/publish';
import ProgramsPanel from './ProgramsPanel';
import LevelsPanel from './LevelsPanel';
import { DEFAULT_LEVELS, levelCodeFromLabel, parseLevelRow } from '@/lib/cms/levels';
import type { AcademicData, FieldRow, InstituteRow, SchoolRow } from './types';
import { COLORS, KINDS, colorName } from './types';

type Tab = 'programs' | 'levels' | 'institutes' | 'schools' | 'fields' | 'settings';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const TABS: { key: Tab; label: string; icon: typeof Building2 }[] = [
  { key: 'programs', label: 'Programmes & Fees', icon: GraduationCap },
  { key: 'levels', label: 'Levels (HND, BTech, MTech, MBA…)', icon: Award },
  { key: 'institutes', label: 'Institutes', icon: Building2 },
  { key: 'schools', label: 'Schools', icon: Layers },
  { key: 'fields', label: 'Fields / Domains', icon: Layers },
  { key: 'settings', label: 'Fee settings', icon: Wallet },
];

const HEX: Record<string, string> = { green: '#22c55e', indigo: '#6366f1', red: '#ef4444', teal: '#14b8a6', amber: '#f59e0b', cyan: '#06b6d4', blue: '#3b82f6', purple: '#a855f7', pink: '#ec4899', orange: '#f97316', gray: '#9ca3af' };

const byOrder = <T extends { display_order: number | null; name_en?: string }>(a: T, b: T) =>
  (a.display_order ?? 0) - (b.display_order ?? 0) || (a.name_en || '').localeCompare(b.name_en || '');

export default function AcademicsAdminPage() {
  const [db, setDb] = useState<Db>(null);
  const [data, setData] = useState<AcademicData | null>(null);
  const [needsMigration, setNeedsMigration] = useState(false);
  const [tab, setTab] = useState<Tab>('programs');
  const publishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (client?: Db) => {
    const c = client || db;
    if (!c) return;
    const [i, s, f, p, l] = await Promise.all([
      c.from('cms_institutes').select('*'), c.from('cms_schools').select('*'),
      c.from('cms_fields').select('*'), c.from('cms_programs').select('*'),
      c.from('cms_program_levels').select('*').order('display_order'),
    ]);
    const err = i.error || s.error || f.error || p.error;
    if (err) showToast(`Could not load data: ${err.message}`, 'error');
    const institutes = ((i.data || []) as InstituteRow[]).sort(byOrder);
    setNeedsMigration(!!i.data?.length && !('kind' in (i.data[0] || {})) || (!!p.data?.length && !('institute_id' in (p.data[0] || {}))));
    setData({
      institutes,
      schools: ((s.data || []) as SchoolRow[]).sort(byOrder),
      fields: ((f.data || []) as FieldRow[]).sort(byOrder),
      programs: ((p.data || []) as AcademicData['programs'])
        .map(r => ({ ...r, level_code: r.level_code ?? levelCodeFromLabel(r.level) }))
        .sort(byOrder),
      levels: !l.error && l.data?.length ? (l.data as Record<string, unknown>[]).map(parseLevelRow) : DEFAULT_LEVELS,
      levelsReady: !l.error && (!p.data?.length || 'level_code' in (p.data[0] || {})),
    });
  }, [db]);

  useEffect(() => {
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const client = createClientClient();
      setDb(client);
      await load(client);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push changes live a few seconds after the last edit.
  const afterSave = useCallback(() => {
    if (publishTimer.current) clearTimeout(publishTimer.current);
    publishTimer.current = setTimeout(() => { void publishSite(); }, 3000);
  }, []);

  const reload = useCallback(() => load(), [load]);
  const counts = useMemo(() => data ? {
    levels: data.levels.length, programs: data.programs.length, institutes: data.institutes.length, schools: data.schools.length, fields: data.fields.length,
  } : null, [data]);

  return (
    <div className="max-w-7xl mx-auto">
      <PageHeader title="Academics — Structure & Fees"
        description="Manage institutes, schools, fields/domains and programmes, and keep tuition and registration fees accurate. Changes appear on the website automatically within a minute." />
      {needsMigration && <MigrationNotice what="Editing the academic structure" />}
      {data && !needsMigration && !data.levelsReady && <MigrationNotice what="Separate levels (HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA) with their own fees" />}
      {data && data.institutes.length > 0 && data.programs.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-4 mb-6 text-sm">
          No programmes are stored in the database yet, so the website is showing the built-in catalogue. Running <code className="bg-blue-100 px-1 rounded">supabase/RUN_IN_SQL_EDITOR.sql</code> imports the full catalogue here so you can edit it.
        </div>
      )}

      <div role="tablist" aria-label="Academic sections" className="flex gap-1 overflow-x-auto border-b border-gray-200 mb-6">
        {TABS.map(t => {
          const Icon = t.icon;
          const n = counts && t.key !== 'settings' ? counts[t.key as keyof typeof counts] : null;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition ${tab === t.key ? 'border-[#C9A84C] text-[#0A1628]' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              <Icon className="w-4 h-4" aria-hidden="true" />{t.label}{n !== null && <span className="text-xs text-gray-400">({n})</span>}
            </button>
          );
        })}
      </div>

      {!data ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
      ) : (
        <div role="tabpanel">
          {tab === 'programs' && <ProgramsPanel data={data} db={db} reload={reload} afterSave={afterSave} />}
          {tab === 'levels' && <LevelsPanel data={data} db={db} reload={reload} afterSave={afterSave} />}
          {tab === 'institutes' && <InstitutesPanel data={data} db={db} reload={reload} afterSave={afterSave} />}
          {tab === 'schools' && <SchoolsPanel data={data} db={db} reload={reload} afterSave={afterSave} />}
          {tab === 'fields' && <FieldsPanel data={data} db={db} reload={reload} afterSave={afterSave} />}
          {tab === 'settings' && <FeeSettings db={db} afterSave={afterSave} />}
        </div>
      )}
    </div>
  );
}

type PanelProps = { data: AcademicData; db: Db; reload: () => Promise<void>; afterSave: () => void };

/** Generic save/delete helpers shared by the structure panels. */
function useCrud(db: Db, table: string, reload: () => Promise<void>, afterSave: () => void) {
  const [saving, setSaving] = useState(false);
  const save = async (row: Record<string, unknown>, label: string) => {
    setSaving(true);
    const { id, ...rest } = row;
    const res = id ? await db.from(table).update(rest).eq('id', id) : await db.from(table).insert(rest);
    setSaving(false);
    if (res.error) { showToast(`Could not save: ${res.error.message}`, 'error'); return false; }
    showToast(`${label} saved.`);
    await reload(); afterSave();
    return true;
  };
  const remove = async (id: string, label: string) => {
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) { showToast(`Could not delete: ${error.message}`, 'error'); return; }
    showToast(`${label} deleted.`);
    await reload(); afterSave();
  };
  return { saving, save, remove };
}

function RowActions({ onEdit, onDelete, name }: { onEdit: () => void; onDelete: () => void; name: string }) {
  return (
    <div className="flex gap-1 justify-end">
      <button type="button" onClick={onEdit} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${name}`}><Pencil className="w-4 h-4" /></button>
      <button type="button" onClick={onDelete} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${name}`}><Trash2 className="w-4 h-4" /></button>
    </div>
  );
}

function InstitutesPanel({ data, db, reload, afterSave }: PanelProps) {
  const { saving, save, remove } = useCrud(db, 'cms_institutes', reload, afterSave);
  const [edit, setEdit] = useState<Partial<InstituteRow> | null>(null);
  const [del, setDel] = useState<InstituteRow | null>(null);
  const set = (p: Partial<InstituteRow>) => setEdit(e => (e ? { ...e, ...p } : e));

  const submit = async () => {
    if (!edit?.code_en?.trim() || !edit.name_en?.trim()) { showToast('Code and name (English) are required.', 'error'); return; }
    const ok = await save({
      ...edit, code_fr: edit.code_fr || edit.code_en, name_fr: edit.name_fr || edit.name_en,
      is_standalone: edit.kind === 'standalone_school', updated_at: new Date().toISOString(),
    }, 'Institute');
    if (ok) setEdit(null);
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <Button variant="gold" onClick={() => setEdit({ kind: 'higher_institute', color_class: 'border-amber-500', is_active: true, display_order: data.institutes.length + 1 })}>
          <Plus className="w-4 h-4" />Add institute
        </Button>
      </div>
      {data.institutes.length === 0 ? <Card><EmptyState title="No institutes yet." /></Card> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.institutes.map(i => {
            const schools = data.schools.filter(s => s.institute_id === i.id).length;
            const progs = data.programs.filter(p => p.institute_id === i.id).length;
            return (
              <div key={i.id} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 border-t-4" style={{ borderTopColor: HEX[colorName(i.color_class)] }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-gray-500">{i.code_en}{i.code_fr && i.code_fr !== i.code_en ? ` / ${i.code_fr}` : ''}</p>
                    <h3 className="font-bold text-[#0A1628]">{i.name_en}</h3>
                    <p className="text-xs text-gray-500">{i.name_fr}</p>
                  </div>
                  <RowActions name={i.name_en} onEdit={() => setEdit(i)} onDelete={() => setDel(i)} />
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Badge tone="gold">{KINDS.find(k => k.value === i.kind)?.label || 'Institute'}</Badge>
                  {i.is_active === false && <Badge>Hidden</Badge>}
                  <Badge tone="blue">{schools} schools</Badge>
                  <Badge tone="green">{progs} programmes</Badge>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit institute' : 'Add institute'} size="lg">
        {edit && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <TextField label="Code (English) *" value={edit.code_en} onChange={v => set({ code_en: v.toUpperCase() })} hint="e.g. HIACOMST — used in links" />
              <TextField label="Code (Français)" value={edit.code_fr} onChange={v => set({ code_fr: v.toUpperCase() })} />
              <TextField label="Name (English) *" value={edit.name_en} onChange={v => set({ name_en: v })} />
              <TextField label="Nom (Français)" value={edit.name_fr} onChange={v => set({ name_fr: v })} />
              <SelectField label="Type" value={edit.kind || 'higher_institute'} onChange={v => set({ kind: v as InstituteRow['kind'] })} options={KINDS} />
              <SelectField label="Colour" value={colorName(edit.color_class)} onChange={v => set({ color_class: `border-${v}-500` })} options={COLORS.map(c => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))} />
              <TextField label="Display order" type="number" value={edit.display_order} onChange={v => set({ display_order: Number(v) || 0 })} />
            </div>
            <TextArea label="Description (English)" value={edit.description_en} onChange={v => set({ description_en: v })} />
            <TextArea label="Description (Français)" value={edit.description_fr} onChange={v => set({ description_fr: v })} />
            <Toggle label="Visible on website" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={saving}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete institute"
        message={`Delete “${del?.name_en}”? Its schools, fields and programmes may also be removed. Consider hiding it instead.`}
        onConfirm={async () => { if (del) await remove(del.id, 'Institute'); setDel(null); }} onCancel={() => setDel(null)} />
    </>
  );
}

function SchoolsPanel({ data, db, reload, afterSave }: PanelProps) {
  const { saving, save, remove } = useCrud(db, 'cms_schools', reload, afterSave);
  const [edit, setEdit] = useState<Partial<SchoolRow> | null>(null);
  const [del, setDel] = useState<SchoolRow | null>(null);
  const set = (p: Partial<SchoolRow>) => setEdit(e => (e ? { ...e, ...p } : e));
  const submit = async () => {
    if (!edit?.name_en?.trim() || !edit.institute_id) { showToast('Institute and name (English) are required.', 'error'); return; }
    if (await save({ ...edit, name_fr: edit.name_fr || edit.name_en, updated_at: new Date().toISOString() }, 'School')) setEdit(null);
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <Button variant="gold" onClick={() => setEdit({ institute_id: data.institutes[0]?.id || null, is_active: true, display_order: data.schools.length + 1 })}><Plus className="w-4 h-4" />Add school</Button>
      </div>
      <div className="space-y-4">
        {data.institutes.map(inst => {
          const list = data.schools.filter(s => s.institute_id === inst.id);
          if (!list.length) return null;
          return (
            <Card key={inst.id} className="overflow-hidden">
              <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 font-bold text-[#0A1628] text-sm">{inst.code_en} — {inst.name_en}</div>
              <ul className="divide-y divide-gray-100">
                {list.map(s => (
                  <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-[#0A1628]">{s.name_en}</p>
                      <p className="text-xs text-gray-500">{s.name_fr} · {data.fields.filter(f => f.school_id === s.id).length} fields · {data.programs.filter(p => p.school_id === s.id).length} programmes</p>
                    </div>
                    {s.is_active === false && <Badge>Hidden</Badge>}
                    <RowActions name={s.name_en} onEdit={() => setEdit(s)} onDelete={() => setDel(s)} />
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
        {data.schools.length === 0 && <Card><EmptyState title="No schools yet." /></Card>}
      </div>
      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit school' : 'Add school'} size="lg">
        {edit && (
          <div className="space-y-4">
            <SelectField label="Institute *" value={edit.institute_id} onChange={v => set({ institute_id: v })} options={data.institutes.map(i => ({ value: i.id, label: `${i.code_en} — ${i.name_en}` }))} />
            <div className="grid sm:grid-cols-2 gap-4">
              <TextField label="Name (English) *" value={edit.name_en} onChange={v => set({ name_en: v })} />
              <TextField label="Nom (Français)" value={edit.name_fr} onChange={v => set({ name_fr: v })} />
            </div>
            <TextArea label="Description (English)" value={edit.description_en} onChange={v => set({ description_en: v })} />
            <TextArea label="Description (Français)" value={edit.description_fr} onChange={v => set({ description_fr: v })} />
            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <TextField label="Display order" type="number" value={edit.display_order} onChange={v => set({ display_order: Number(v) || 0 })} />
              <Toggle label="Visible on website" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={saving}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete school" message={`Delete “${del?.name_en}”? Programmes linked to it will no longer show a school.`}
        onConfirm={async () => { if (del) await remove(del.id, 'School'); setDel(null); }} onCancel={() => setDel(null)} />
    </>
  );
}

function FieldsPanel({ data, db, reload, afterSave }: PanelProps) {
  const { saving, save, remove } = useCrud(db, 'cms_fields', reload, afterSave);
  const [edit, setEdit] = useState<Partial<FieldRow> | null>(null);
  const [del, setDel] = useState<FieldRow | null>(null);
  const [filter, setFilter] = useState('');
  const set = (p: Partial<FieldRow>) => setEdit(e => (e ? { ...e, ...p } : e));
  const instOf = (f: FieldRow) => f.institute_id || data.schools.find(s => s.id === f.school_id)?.institute_id || null;
  const list = data.fields.filter(f => !filter || instOf(f) === filter);
  const submit = async () => {
    if (!edit?.name_en?.trim() || !(edit.institute_id || edit.school_id)) { showToast('Choose an institute and enter a name.', 'error'); return; }
    if (await save({ ...edit, name_fr: edit.name_fr || edit.name_en, updated_at: new Date().toISOString() }, 'Field')) setEdit(null);
  };

  return (
    <>
      <div className="flex flex-wrap gap-3 justify-between mb-4">
        <select aria-label="Filter by institute" value={filter} onChange={e => setFilter(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
          <option value="">All institutes</option>
          {data.institutes.map(i => <option key={i.id} value={i.id}>{i.code_en}</option>)}
        </select>
        <Button variant="gold" onClick={() => setEdit({ institute_id: filter || data.institutes[0]?.id || null, school_id: null, is_active: true, display_order: 0 })}><Plus className="w-4 h-4" />Add field / domain</Button>
      </div>
      <Card className="overflow-x-auto">
        {list.length === 0 ? <EmptyState title="No fields yet." /> : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-600"><tr><th className="p-3 text-left">Field / domain</th><th className="p-3 text-left">Institute › School</th><th className="p-3 text-right">Programmes</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {list.map(f => (
                <tr key={f.id}>
                  <td className="p-3"><p className="font-semibold text-[#0A1628]">{f.name_en}</p><p className="text-xs text-gray-500">{f.name_fr}</p></td>
                  <td className="p-3 text-xs text-gray-600">{data.institutes.find(i => i.id === instOf(f))?.code_en || '—'}{f.school_id ? ` › ${data.schools.find(s => s.id === f.school_id)?.name_en || ''}` : ''}</td>
                  <td className="p-3 text-right">{data.programs.filter(p => p.field_id === f.id).length}</td>
                  <td className="p-3"><RowActions name={f.name_en} onEdit={() => setEdit({ ...f, institute_id: instOf(f) })} onDelete={() => setDel(f)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit field / domain' : 'Add field / domain'} size="lg">
        {edit && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <SelectField label="Institute *" value={edit.institute_id} onChange={v => set({ institute_id: v, school_id: null })} options={data.institutes.map(i => ({ value: i.id, label: `${i.code_en} — ${i.name_en}` }))} />
              <SelectField label="School (optional)" value={edit.school_id} onChange={v => set({ school_id: v || null })}
                options={[{ value: '', label: '— Directly under the institute —' }, ...data.schools.filter(s => s.institute_id === edit.institute_id).map(s => ({ value: s.id, label: s.name_en }))]} />
              <TextField label="Name (English) *" value={edit.name_en} onChange={v => set({ name_en: v })} />
              <TextField label="Nom (Français)" value={edit.name_fr} onChange={v => set({ name_fr: v })} />
            </div>
            <TextArea label="Description (English)" value={edit.description_en} onChange={v => set({ description_en: v })} />
            <TextArea label="Description (Français)" value={edit.description_fr} onChange={v => set({ description_fr: v })} />
            <div className="grid sm:grid-cols-2 gap-4 items-end">
              <TextField label="Display order" type="number" value={edit.display_order} onChange={v => set({ display_order: Number(v) || 0 })} />
              <Toggle label="Visible on website" checked={edit.is_active !== false} onChange={v => set({ is_active: v })} />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="gold" onClick={submit} loading={saving}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!del} title="Delete field" message={`Delete “${del?.name_en}”?`}
        onConfirm={async () => { if (del) await remove(del.id, 'Field'); setDel(null); }} onCancel={() => setDel(null)} />
    </>
  );
}

const FEE_KEYS = [
  { key: 'academic_year', label: 'Academic year', hint: 'Shown across the site, e.g. 2026–2027' },
  { key: 'preregistration_fee', label: 'Pre-registration fee (XAF)', hint: 'Non-refundable application fee shown on the admission pages' },
  { key: 'admissions_open', label: 'Admissions open', toggle: true },
  { key: 'fees_note_en', label: 'Fees note (English)', area: true, hint: 'Displayed under the fees table, e.g. payment terms' },
  { key: 'fees_note_fr', label: 'Note sur les frais (Français)', area: true },
];

function FeeSettings({ db, afterSave }: { db: Db; afterSave: () => void }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!db) return;
    db.from('cms_site_settings').select('key, value').in('key', [...FEE_KEYS.map(k => k.key), 'admission_open']).then(({ data }: { data: { key: string; value: string }[] | null }) => {
      const v: Record<string, string> = {};
      (data || []).forEach(r => { v[r.key === 'admission_open' ? 'admissions_open' : r.key] = r.value ?? ''; });
      setValues(v); setLoaded(true);
    });
  }, [db]);

  const saveAll = async () => {
    setSaving(true);
    const rows = FEE_KEYS.map(k => ({ key: k.key, value: values[k.key] ?? (k.toggle ? 'true' : ''), section: 'academic', label: k.label, type: k.toggle ? 'boolean' : 'text', updated_at: new Date().toISOString() }));
    const { error } = await db.from('cms_site_settings').upsert(rows, { onConflict: 'key' });
    setSaving(false);
    if (error) showToast(`Could not save: ${error.message}`, 'error'); else { showToast('Fee settings saved.'); afterSave(); }
  };

  if (!loaded) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>;
  return (
    <Card className="p-6 max-w-3xl space-y-4">
      {FEE_KEYS.map(k => k.toggle ? (
        <Toggle key={k.key} label={k.label} hint="When off, “Apply” buttons are hidden and the site says admissions are closed." checked={values[k.key] !== 'false'} onChange={v => setValues(s => ({ ...s, [k.key]: v ? 'true' : 'false' }))} />
      ) : k.area ? (
        <TextArea key={k.key} label={k.label} hint={k.hint} value={values[k.key]} onChange={v => setValues(s => ({ ...s, [k.key]: v }))} />
      ) : (
        <TextField key={k.key} label={k.label} hint={k.hint} value={values[k.key]} onChange={v => setValues(s => ({ ...s, [k.key]: v }))} />
      ))}
      <div className="flex justify-end"><Button variant="gold" onClick={saveAll} loading={saving}>Save settings</Button></div>
    </Card>
  );
}
