'use client';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, KeyRound, Loader2, Plus, RotateCcw, ShieldCheck, Trash2, Zap } from 'lucide-react';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, Toggle } from '@/components/admin/ui';

type Kind = 'anthropic' | 'gemini' | 'openai';
interface Provider {
  id: string; kind: Kind; label: string; enabled: boolean; priority: number; model: string; base_url: string;
  max_tokens: number; daily_limit: number | null; key_source: 'admin' | 'env' | 'none'; key_hint: string;
  cooldown_until: string | null; last_error: string | null; last_error_at: string | null; last_success_at: string | null;
  success_count: number; failure_count: number; day: string | null; day_count: number;
}
type Draft = Partial<Provider> & { api_key?: string };

const MODELS: Record<Kind, string[]> = {
  anthropic: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'],
  openai: [
    'gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'llama-3.3-70b-versatile', 'deepseek-chat', 'mistral-small-latest',
    // Coarena free models
    'glm-5-3-flash', 'minimax-m3-1-flash', 'qwen3-8-2-4t-a95b',
    // OpenRouter free models (":free")
    'meta-llama/llama-3.3-70b-instruct:free', 'deepseek/deepseek-chat-v3-0324:free', 'qwen/qwen3-235b-a22b:free', 'google/gemma-3-27b-it:free',
    // Cerebras / Hugging Face
    'llama-3.3-70b', 'meta-llama/Llama-3.3-70B-Instruct',
  ],
};
const PRESETS: { label: string; base_url: string; model: string; keyUrl: string }[] = [
  { label: 'OpenAI', base_url: 'https://api.openai.com/v1', model: 'gpt-4.1-mini', keyUrl: 'platform.openai.com/api-keys' },
  { label: 'Groq (free tier)', base_url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'console.groq.com/keys' },
  { label: 'DeepSeek', base_url: 'https://api.deepseek.com/v1', model: 'deepseek-chat', keyUrl: 'platform.deepseek.com' },
  { label: 'Mistral', base_url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', keyUrl: 'console.mistral.ai' },
  { label: 'Coarena (free key, free models daily)', base_url: 'https://coarena.ai/api/v1', model: 'glm-5-3-flash', keyUrl: 'coarena.ai/account/api' },
  { label: 'OpenRouter (free “:free” models)', base_url: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', keyUrl: 'openrouter.ai/keys' },
  { label: 'Cerebras (free tier)', base_url: 'https://api.cerebras.ai/v1', model: 'llama-3.3-70b', keyUrl: 'cloud.cerebras.ai' },
  { label: 'Hugging Face (free credits)', base_url: 'https://router.huggingface.co/v1', model: 'meta-llama/Llama-3.3-70B-Instruct', keyUrl: 'huggingface.co/settings/tokens' },
];
const KEY_URL: Partial<Record<Kind, string>> = { anthropic: 'console.anthropic.com/settings/keys', gemini: 'aistudio.google.com/apikey' };
const KEY_HELP: Record<Kind, string> = {
  anthropic: 'console.anthropic.com → API keys',
  gemini: 'aistudio.google.com → Get API key (free tier available)',
  openai: 'the provider’s dashboard (see presets)',
};

function status(p: Provider): { tone: 'green' | 'amber' | 'red' | 'gray'; text: string } {
  if (!p.enabled) return { tone: 'gray', text: 'Disabled' };
  if (p.key_source === 'none') return { tone: 'gray', text: 'No API key' };
  if (p.daily_limit && p.day === new Date().toISOString().slice(0, 10) && p.day_count >= p.daily_limit) return { tone: 'amber', text: 'Daily limit reached' };
  if (p.cooldown_until && Date.parse(p.cooldown_until) > Date.now()) {
    const reason = (p.last_error || '').split(':')[0].replace('_', ' ');
    return { tone: reason === 'auth' || reason === 'quota' ? 'red' : 'amber', text: `Resting until ${new Date(p.cooldown_until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${reason || 'error'})` };
  }
  return { tone: 'green', text: 'Ready' };
}
const ago = (iso: string | null) => {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

/**
 * Admin → AI Assistant & App → AI providers.
 * The assistant tries the providers from top to bottom; a provider that is
 * rate-limited, out of credit or down is rested automatically and the next one
 * answers, so the chatbot keeps working.
 */
export default function AiProvidersPanel() {
  const [list, setList] = useState<Provider[] | null>(null);
  const [installed, setInstalled] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, string>>({});
  const [live, setLive] = useState<Record<string, string[]>>({});

  const apply = (j: { installed: boolean; providers: Provider[] }) => {
    setInstalled(j.installed);
    setList([...j.providers].sort((a, b) => a.priority - b.priority));
  };
  useEffect(() => {
    let alive = true;
    const tick = () => fetch('/api/admin/ai-providers', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((j: { installed: boolean; providers: Provider[] } | null) => {
        if (!alive || !j) return;
        setInstalled(j.installed);
        setList([...j.providers].sort((a, b) => a.priority - b.priority));
      })
      .catch(() => {});
    void tick();
    const t = setInterval(tick, 30_000); // live health
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (!list) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>;

  const view = (p: Provider): Provider & Draft => ({ ...p, ...drafts[p.id] });
  const edit = (id: string, patch: Draft) => setDrafts(d => ({ ...d, [id]: { ...d[id], ...patch } }));
  const ordered = [...list].sort((a, b) => (view(a).priority ?? 0) - (view(b).priority ?? 0));
  const move = (idx: number, dir: -1 | 1) => {
    const arr = [...ordered];
    const j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[idx], arr[j]] = [arr[j], arr[idx]];
    arr.forEach((p, i) => edit(p.id, { priority: i + 1 }));
  };
  const dirty = Object.keys(drafts).length > 0;

  const save = async () => {
    setSaving(true);
    try {
      const providers = Object.entries(drafts).map(([id, d]) => {
        const out: Record<string, unknown> = { id };
        for (const k of ['kind', 'label', 'enabled', 'priority', 'model', 'base_url', 'max_tokens', 'daily_limit', 'api_key'] as const) {
          if (d[k] !== undefined) out[k] = d[k];
        }
        return out;
      });
      const res = await fetch('/api/admin/ai-providers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ providers }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      apply(j);
      setDrafts({});
      showToast('AI providers saved.');
    } catch (e) {
      showToast(`Could not save: ${(e as Error).message}`, 'error');
    } finally { setSaving(false); }
  };

  const act = async (id: string, action: 'test' | 'reset' | 'delete' | 'models') => {
    if (action === 'delete' && !confirm('Remove this provider?')) return;
    setBusy(`${action}:${id}`);
    try {
      const res = await fetch('/api/admin/ai-providers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, id }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
      if (action === 'models') {
        setLive(l => ({ ...l, [id]: j.models }));
        showToast(j.models.length ? `${j.models.length} models available — pick one in the Model field.` : 'The provider returned no models for this key.', j.models.length ? 'success' : 'error');
        return;
      }
      if (action === 'test') {
        const r = j.result;
        setTests(t => ({ ...t, [id]: r.ok
          ? `✓ Works with ${r.model} — answered in ${(r.ms / 1000).toFixed(1)} s${r.switchedFrom ? ` (“${r.switchedFrom}” was unavailable, so it switched and saved this model)` : ''}`
          : `✗ ${r.error}${r.tried?.length > 1 ? ` — tried: ${r.tried.join(', ')}` : ''}` }));
      }
      apply(j);
      return;
    } catch (e) {
      showToast((e as Error).message, 'error');
    } finally { setBusy(null); }
  };

  const addCustom = () => {
    const n = list.filter(p => p.id.startsWith('custom')).length + 1;
    const id = `custom${n}`;
    const p: Provider = {
      id, kind: 'openai', label: 'Extra provider', enabled: true, priority: list.length + 1, model: PRESETS[1].model, base_url: PRESETS[1].base_url,
      max_tokens: 1500, daily_limit: null, key_source: 'none', key_hint: '', cooldown_until: null, last_error: null, last_error_at: null,
      last_success_at: null, success_count: 0, failure_count: 0, day: null, day_count: 0,
    };
    setList(l => [...(l || []), p]);
    edit(id, { kind: 'openai', label: p.label, enabled: true, priority: p.priority, model: p.model, base_url: p.base_url, max_tokens: 1500 });
  };

  const readyCount = list.filter(p => status(p).tone === 'green').length;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#C9A84C] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="text-sm text-gray-600 space-y-1">
            <p><strong className="text-[#0A1628]">Automatic failover.</strong> The assistant uses the first provider that is ready. If it is rate-limited, out of credit, has a wrong key or is down, it rests automatically (from 20 seconds to a few hours depending on the problem) and the next provider answers — even in the middle of a reply. If every provider fails, the assistant still answers from your Q&amp;A and programme list.</p>
            <p>API keys are encrypted and can only be read by the server — they are never shown again or sent to any browser. AI translations of the site use the same providers.</p>
            <p className="font-medium text-[#0A1628]">{readyCount} of {list.length} providers ready now.</p>
          </div>
        </div>
        {!installed && <p className="text-sm text-amber-700 mt-3">Run migration 008 (supabase/RUN_IN_SQL_EDITOR.sql) to manage providers here. Until then only API keys set as Vercel environment variables are used.</p>}
      </Card>

      {ordered.map((p0, idx) => {
        const p = view(p0);
        const st = status(p0);
        const test = tests[p.id];
        return (
          <Card key={p.id} className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-[#0A1628] text-white text-xs font-bold grid place-items-center" aria-label={`Priority ${idx + 1}`}>{idx + 1}</span>
              <input value={p.label} onChange={e => edit(p.id, { label: e.target.value })} aria-label="Name"
                className="font-semibold text-[#0A1628] bg-transparent border-b border-transparent hover:border-gray-200 focus:border-[#C9A84C] focus:outline-none px-1 min-w-0 flex-1 sm:flex-none sm:w-56" />
              <Badge tone={st.tone}>{st.text}</Badge>
              <div className="ms-auto flex items-center gap-1">
                <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                <button type="button" onClick={() => move(idx, 1)} disabled={idx === ordered.length - 1} className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                <Toggle label="On" checked={p.enabled} onChange={v => edit(p.id, { enabled: v })} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {p.kind === 'openai' && (
                <label className="text-xs font-semibold text-gray-600 lg:col-span-2">Service
                  <select value={PRESETS.find(x => x.base_url === p.base_url)?.base_url || ''}
                    onChange={e => { const pr = PRESETS.find(x => x.base_url === e.target.value); if (pr) edit(p.id, { base_url: pr.base_url, model: pr.model }); }}
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white font-normal">
                    <option value="">Custom (enter the API address below)</option>
                    {PRESETS.map(x => <option key={x.base_url} value={x.base_url}>{x.label}</option>)}
                  </select>
                </label>
              )}
              <label className="text-xs font-semibold text-gray-600">Model
                <input list={`models-${p.id}`} value={p.model} onChange={e => edit(p.id, { model: e.target.value })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-normal" />
                <datalist id={`models-${p.id}`}>{(live[p.id]?.length ? live[p.id] : MODELS[p.kind]).map(m => <option key={m} value={m} />)}</datalist>
                {p0.key_source !== 'none' && (
                  <button type="button" onClick={() => act(p.id, 'models')} disabled={busy === `models:${p.id}`}
                    className="block text-[11px] text-[#8a6d27] hover:underline mt-1 font-normal disabled:opacity-50">
                    {busy === `models:${p.id}` ? 'Loading…' : live[p.id] ? `${live[p.id].length} live models loaded` : 'Load available models'}
                  </button>
                )}
              </label>
              <label className="text-xs font-semibold text-gray-600">Daily request limit
                <input type="number" min={1} value={p.daily_limit ?? ''} placeholder="No limit"
                  onChange={e => edit(p.id, { daily_limit: e.target.value ? Number(e.target.value) : null })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-normal" />
              </label>
              {p.kind === 'openai' && (
                <label className="text-xs font-semibold text-gray-600 sm:col-span-2">API address
                  <input value={p.base_url} onChange={e => edit(p.id, { base_url: e.target.value })} placeholder="https://…/v1"
                    className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-normal" />
                </label>
              )}
              <label className="text-xs font-semibold text-gray-600 sm:col-span-2">
                <span className="flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" aria-hidden="true" /> API key</span>
                <input type="password" autoComplete="off" value={p.api_key ?? ''} onChange={e => edit(p.id, { api_key: e.target.value })}
                  placeholder={p0.key_source === 'admin' ? `Saved (${p0.key_hint}) — type to replace` : p0.key_source === 'env' ? `From Vercel environment (${p0.key_hint}) — type to override` : 'Paste the API key'}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-normal" />
                {(() => {
                  const keyUrl = p.kind === 'openai' ? PRESETS.find(x => x.base_url === p.base_url)?.keyUrl : KEY_URL[p.kind];
                  return keyUrl
                    ? <a href={`https://${keyUrl}`} target="_blank" rel="noopener noreferrer" className="block text-[11px] text-[#8a6d27] hover:underline mt-1 font-normal">Get a key: {keyUrl} ↗</a>
                    : <span className="block text-[11px] text-gray-400 mt-1 font-normal">{KEY_HELP[p.kind]}</span>;
                })()}
                {p0.key_source === 'admin' && (
                  <button type="button" className="text-[11px] text-red-600 hover:underline mt-1 font-normal" onClick={() => edit(p.id, { api_key: '' })}>Remove saved key</button>
                )}
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              <span>Answers: <strong className="text-gray-700">{p0.success_count}</strong> · failures: <strong className="text-gray-700">{p0.failure_count}</strong> · today: {p0.day === new Date().toISOString().slice(0, 10) ? p0.day_count : 0}{p0.daily_limit ? ` / ${p0.daily_limit}` : ''}</span>
              <span>Last success: {ago(p0.last_success_at)}</span>
              {p0.last_error && <span className={`${p0.last_error.startsWith('model:') ? 'text-amber-700' : 'text-red-600'} break-words line-clamp-2`} title={p0.last_error}>{p0.last_error.startsWith('model:') ? 'Note' : 'Last error'} ({ago(p0.last_error_at)}): {p0.last_error.replace(/^model: /, '')}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => act(p.id, 'test')} loading={busy === `test:${p.id}`} disabled={!!drafts[p.id] || p0.key_source === 'none'}>
                <Zap className="w-4 h-4" aria-hidden="true" /> Test
              </Button>
              {(p0.cooldown_until || p0.last_error) && (
                <Button variant="secondary" onClick={() => act(p.id, 'reset')} loading={busy === `reset:${p.id}`}><RotateCcw className="w-4 h-4" aria-hidden="true" /> Clear rest</Button>
              )}
              {p.id.startsWith('custom') && list.some(x => x.id === p.id && !drafts[p.id]) && (
                <Button variant="secondary" onClick={() => act(p.id, 'delete')}><Trash2 className="w-4 h-4" aria-hidden="true" /> Remove</Button>
              )}
              {drafts[p.id] && <span className="text-xs text-amber-700">Save to test the new settings.</span>}
              {test && <span className={`text-sm ${test.startsWith('✓') ? 'text-green-700' : 'text-red-600'} break-words line-clamp-3 min-w-0 flex-1`} title={test} role="status">{test}</span>}
            </div>
          </Card>
        );
      })}

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="secondary" onClick={addCustom} disabled={!installed}><Plus className="w-4 h-4" aria-hidden="true" /> Add another provider</Button>
        <Button variant="gold" loading={saving} disabled={!dirty || !installed} onClick={save}><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Save AI providers</Button>
      </div>
    </div>
  );
}
