'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, BookOpenCheck, MessagesSquare, Smartphone, Plus, Pencil, Trash2, Loader2, Upload, Search, Info } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader, SelectField, TextArea, TextField, Toggle } from '@/components/admin/ui';
import { publishSite } from '@/lib/admin/publish';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
type Tab = 'settings' | 'knowledge' | 'logs' | 'app';
interface QA { id?: string; question: string; answer: string; category: string; is_active: boolean; display_order: number }
interface Log { id: number; created_at: string; locale: string | null; page: string | null; question: string; answer: string | null; source: string | null }

const TABS: { key: Tab; label: string; icon: typeof Bot }[] = [
  { key: 'settings', label: 'Assistant settings', icon: Bot },
  { key: 'knowledge', label: 'Official answers (Q&A)', icon: BookOpenCheck },
  { key: 'logs', label: 'Visitor questions', icon: MessagesSquare },
  { key: 'app', label: 'Mobile app', icon: Smartphone },
];

const MODELS = [
  { value: 'claude-opus-5-5', label: 'Claude Opus 5.5 — best answers (default)' },
  { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 — fast, lower cost' },
  { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 — fastest, lowest cost' },
];

const SETTING_KEYS = ['chatbot_enabled', 'chatbot_name', 'chatbot_welcome_en', 'chatbot_welcome_fr', 'chatbot_model', 'android_apk_url', 'app_install_enabled'];
const CATEGORIES = ['general', 'admission', 'fees', 'programmes', 'campus life', 'careers', 'contact'];

export default function AssistantAdminPage() {
  const [db, setDb] = useState<Db>(null);
  const [tab, setTab] = useState<Tab>('settings');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [qa, setQa] = useState<QA[] | null>(null);
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [missingTables, setMissingTables] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<QA | null>(null);
  const [deleting, setDeleting] = useState<QA | null>(null);
  const [logQuery, setLogQuery] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (c: Db) => {
    const [s, k, l] = await Promise.all([
      c.from('cms_site_settings').select('key, value').in('key', SETTING_KEYS),
      c.from('chatbot_knowledge').select('*').order('display_order').order('question'),
      c.from('chatbot_logs').select('*').order('created_at', { ascending: false }).limit(300),
    ]);
    setSettings(Object.fromEntries(((s.data || []) as { key: string; value: string }[]).map(r => [r.key, r.value ?? ''])));
    setMissingTables(!!(k.error || l.error));
    setQa((k.data || []) as QA[]);
    setLogs((l.data || []) as Log[]);
  }, []);

  useEffect(() => {
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const c = createClientClient();
      setDb(c);
      await load(c);
    })();
  }, [load]);

  const val = (k: string, d = '') => settings[k] ?? d;
  const set = (k: string, v: string) => setSettings(cur => ({ ...cur, [k]: v }));

  const saveSettings = async (keys: string[]) => {
    setSaving(true);
    const rows = keys.map(key => ({ key, value: settings[key] ?? '', section: key.startsWith('chatbot') ? 'chatbot' : 'app' }));
    let { error } = await db.from('cms_site_settings').upsert(rows, { onConflict: 'key' });
    if (error && /section/.test(error.message)) ({ error } = await db.from('cms_site_settings').upsert(rows.map(({ key, value }) => ({ key, value })), { onConflict: 'key' }));
    setSaving(false);
    if (error) { showToast(`Could not save: ${error.message}`, 'error'); return; }
    showToast('Saved. The website updates in a few seconds.');
    void publishSite();
  };

  const saveQa = async () => {
    if (!editing) return;
    if (editing.question.trim().length < 3 || editing.answer.trim().length < 2) { showToast('Write both a question and an answer.', 'error'); return; }
    setSaving(true);
    const { id, ...row } = editing;
    const res = id ? await db.from('chatbot_knowledge').update(row).eq('id', id) : await db.from('chatbot_knowledge').insert(row);
    setSaving(false);
    if (res.error) { showToast(`Could not save: ${res.error.message}`, 'error'); return; }
    showToast(id ? 'Answer updated.' : 'Answer added.');
    setEditing(null);
    await load(db); void publishSite();
  };

  const removeQa = async () => {
    if (!deleting?.id) return;
    const { error } = await db.from('chatbot_knowledge').delete().eq('id', deleting.id);
    setDeleting(null);
    if (error) showToast(error.message, 'error'); else { showToast('Deleted.'); await load(db); void publishSite(); }
  };

  const uploadApk = async (file: File) => {
    if (!/\.apk$/i.test(file.name)) { showToast('Choose an .apk file.', 'error'); return; }
    setUploading(true);
    const path = `app/ztf-university-${Date.now()}.apk`;
    const { error } = await db.storage.from('cms-uploads').upload(path, file, { upsert: true, contentType: 'application/vnd.android.package-archive' });
    setUploading(false);
    if (error) { showToast(`Upload failed: ${error.message}. You can paste a download link instead.`, 'error'); return; }
    const { data } = db.storage.from('cms-uploads').getPublicUrl(path);
    set('android_apk_url', data.publicUrl);
    showToast('APK uploaded — click “Save mobile app settings”.');
  };

  const shownLogs = useMemo(() => (logs || []).filter(l => !logQuery || `${l.question} ${l.answer}`.toLowerCase().includes(logQuery.toLowerCase())), [logs, logQuery]);
  const topWords = useMemo(() => {
    const stop = new Set(['what', 'how', 'the', 'and', 'for', 'are', 'you', 'can', 'est', 'les', 'des', 'pour', 'une', 'quel', 'quels', 'with', 'about', 'much', 'does', 'this', 'that', 'is', 'do']);
    const counts = new Map<string, number>();
    for (const l of logs || []) for (const w of (l.question.toLowerCase().match(/[a-zà-ÿ]{4,}/g) || [])) if (!stop.has(w)) counts.set(w, (counts.get(w) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [logs]);

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader title="AI Assistant & Mobile App"
        description="The assistant answers visitors from everything on the website — programmes, levels, fees, admission, pages and news — plus the official answers you add here." />
      {missingTables && <MigrationNotice what="The AI assistant’s Q&A and question log" />}

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-gray-200 mb-6">
        {TABS.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap ${tab === t.key ? 'border-[#C9A84C] text-[#0A1628]' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            <t.icon className="w-4 h-4" aria-hidden="true" />{t.label}
            {t.key === 'knowledge' && qa ? <span className="text-xs text-gray-400">({qa.length})</span> : null}
          </button>
        ))}
      </div>

      {!db ? <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-[#C9A84C]" aria-label="Loading" /></div> : (
        <div role="tabpanel">
          {tab === 'settings' && (
            <Card className="p-5 space-y-5">
              <div className="flex gap-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-4 text-sm">
                <Info className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p>AI answers need the <code className="bg-blue-100 px-1 rounded">ANTHROPIC_API_KEY</code> environment variable in Vercel. Without it, the assistant still works using keyword search over your programmes and official answers.</p>
                  <p className="mt-1">It always uses the live programmes, levels and fees from <strong>Structure &amp; Fees</strong> — update fees there and the assistant knows within minutes.</p>
                </div>
              </div>
              <Toggle label="Show the assistant on the website" checked={val('chatbot_enabled', 'true') !== 'false'} onChange={v => set('chatbot_enabled', String(v))} />
              <div className="grid md:grid-cols-2 gap-4">
                <TextField label="Assistant name" value={val('chatbot_name', 'ZTF Assistant')} onChange={v => set('chatbot_name', v)} />
                <SelectField label="AI model" value={val('chatbot_model', 'claude-opus-5-5')} onChange={v => set('chatbot_model', v)} options={MODELS} hint="Cheaper models cost less per conversation." />
                <TextArea label="Welcome message (English)" rows={3} value={val('chatbot_welcome_en')} onChange={v => set('chatbot_welcome_en', v)} />
                <TextArea label="Message d’accueil (Français)" rows={3} value={val('chatbot_welcome_fr')} onChange={v => set('chatbot_welcome_fr', v)} />
              </div>
              <div className="flex justify-end"><Button variant="gold" loading={saving} onClick={() => saveSettings(['chatbot_enabled', 'chatbot_name', 'chatbot_model', 'chatbot_welcome_en', 'chatbot_welcome_fr'])}>Save assistant settings</Button></div>
            </Card>
          )}

          {tab === 'knowledge' && (
            <>
              <p className="text-sm text-gray-600 mb-4">Add official answers to frequent questions (scholarships, accommodation, payment methods, dress code, intake dates…). The assistant treats these as the most authoritative source.</p>
              <div className="mb-4"><Button variant="gold" onClick={() => setEditing({ question: '', answer: '', category: 'general', is_active: true, display_order: (qa?.length || 0) + 1 })}><Plus className="w-4 h-4" aria-hidden="true" />Add an answer</Button></div>
              <Card className="overflow-hidden">
                {!qa?.length ? <EmptyState title="No official answers yet" description="The assistant already knows programmes, fees and page content. Add answers here for anything else." /> : (
                  <ul className="divide-y divide-gray-100">
                    {qa.map(r => (
                      <li key={r.id} className="p-4 flex gap-3 items-start">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-[#0A1628]">{r.question}</p>
                          <p className="text-sm text-gray-600 mt-1 whitespace-pre-line line-clamp-3">{r.answer}</p>
                          <div className="flex gap-1.5 mt-2"><Badge tone="blue">{r.category}</Badge>{!r.is_active && <Badge>Hidden</Badge>}</div>
                        </div>
                        <button type="button" onClick={() => setEditing({ ...r })} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${r.question}`}><Pencil className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setDeleting(r)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${r.question}`}><Trash2 className="w-4 h-4" /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}

          {tab === 'logs' && (
            <>
              {topWords.length > 0 && (
                <Card className="p-4 mb-4">
                  <p className="text-xs font-bold uppercase text-gray-500 mb-2">Most asked about</p>
                  <div className="flex flex-wrap gap-1.5">{topWords.map(([w, n]) => <button key={w} type="button" onClick={() => setLogQuery(w)} className="text-xs bg-gray-100 hover:bg-[#C9A84C]/20 rounded-full px-2.5 py-1">{w} <span className="text-gray-400">{n}</span></button>)}</div>
                </Card>
              )}
              <label className="relative block mb-4">
                <span className="sr-only">Search questions</span>
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input value={logQuery} onChange={e => setLogQuery(e.target.value)} placeholder="Search visitor questions…" className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:border-[#C9A84C] outline-none" />
              </label>
              <Card className="overflow-hidden">
                {!shownLogs.length ? <EmptyState title="No questions yet" description="Questions visitors ask the assistant appear here (last 300). Use them to add official answers." /> : (
                  <ul className="divide-y divide-gray-100">
                    {shownLogs.map(l => (
                      <li key={l.id} className="p-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mb-1">
                          <span>{new Date(l.created_at).toLocaleString('en-GB')}</span>
                          {l.locale && <Badge>{l.locale}</Badge>}
                          {l.page && <span className="truncate max-w-[220px]">{l.page}</span>}
                          {l.source && <Badge tone={l.source.startsWith('offline') ? 'amber' : 'green'}>{l.source.startsWith('offline') ? 'keyword answer' : 'AI'}</Badge>}
                        </div>
                        <p className="font-semibold text-[#0A1628]">{l.question}</p>
                        {l.answer && <details className="mt-1"><summary className="text-xs text-gray-500 cursor-pointer">Answer given</summary><p className="text-sm text-gray-600 whitespace-pre-line mt-1">{l.answer}</p></details>}
                        <button type="button" className="text-xs font-semibold text-[#8a6d27] mt-2 hover:underline"
                          onClick={() => { setTab('knowledge'); setEditing({ question: l.question, answer: '', category: 'general', is_active: true, display_order: (qa?.length || 0) + 1 }); }}>
                          + Write an official answer
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}

          {tab === 'app' && (
            <Card className="p-5 space-y-5">
              <div className="flex gap-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-4 text-sm">
                <Info className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p>The website installs as an app on Android, iPhone and computers (“Get the app” in the header, home page and Menu). Installed apps <strong>always load the latest version</strong> — every change you publish here appears on phones automatically, no reinstall needed.</p>
                  <p>Optional: to also offer a downloadable Android <strong>.apk</strong>, generate it free at <a className="underline font-semibold" href="https://www.pwabuilder.com" target="_blank" rel="noopener noreferrer">pwabuilder.com</a> (enter <code className="bg-blue-100 px-1 rounded">https://www.ztfuniversity.com</code>, choose Android → Download), then upload the .apk below. The APK opens the live site, so it updates automatically too.</p>
                </div>
              </div>
              <Toggle label="Show “Get the app” buttons on the website" checked={val('app_install_enabled', 'true') !== 'false'} onChange={v => set('app_install_enabled', String(v))} />
              <div className="grid md:grid-cols-[1fr_auto] gap-3 items-end">
                <TextField label="Android APK download link (optional)" value={val('android_apk_url')} onChange={v => set('android_apk_url', v)} placeholder="https://…/ztf-university.apk" hint="Leave empty to offer only the one-tap web-app install." />
                <label className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-gray-300 text-sm font-semibold cursor-pointer hover:border-[#C9A84C]">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Upload className="w-4 h-4" aria-hidden="true" />}Upload .apk
                  <input type="file" accept=".apk,application/vnd.android.package-archive" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) void uploadApk(f); e.target.value = ''; }} />
                </label>
              </div>
              <div className="flex justify-end"><Button variant="gold" loading={saving} onClick={() => saveSettings(['app_install_enabled', 'android_apk_url'])}>Save mobile app settings</Button></div>
            </Card>
          )}
        </div>
      )}

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit official answer' : 'Add official answer'} size="lg">
        {editing && (
          <div className="space-y-4">
            <TextField label="Question" value={editing.question} onChange={v => setEditing({ ...editing, question: v })} placeholder="e.g. Is accommodation available on campus?" />
            <TextArea label="Answer" rows={6} value={editing.answer} onChange={v => setEditing({ ...editing, answer: v })} hint="Write in English or French — the assistant translates when replying. You can include page links like /en/admission." />
            <div className="grid sm:grid-cols-2 gap-4">
              <SelectField label="Category" value={editing.category} onChange={v => setEditing({ ...editing, category: v })} options={CATEGORIES.map(c => ({ value: c, label: c }))} />
              <TextField label="Order" type="number" value={editing.display_order} onChange={v => setEditing({ ...editing, display_order: Number(v) || 0 })} />
            </div>
            <Toggle label="Active" checked={editing.is_active} onChange={v => setEditing({ ...editing, is_active: v })} />
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="gold" loading={saving} onClick={saveQa}>Save</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmModal open={!!deleting} title="Delete answer" message={`Delete “${deleting?.question}”?`} onConfirm={removeQa} onCancel={() => setDeleting(null)} />
    </div>
  );
}
