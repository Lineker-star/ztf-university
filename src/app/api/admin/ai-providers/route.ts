import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/admin';
import { isSameOrigin } from '@/lib/security';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptKey, invalidateProviders, keyFor, loadProviders, maskKey, testProvider } from '@/lib/ai/router';
import { listModels } from '@/lib/ai/providers';

export const maxDuration = 60;

const BUILT_IN = new Set(['anthropic', 'gemini', 'openai', 'backup', 'coarena', 'openrouter']);

/** Provider list for the admin — keys are never sent back, only a masked hint. */
async function list() {
  invalidateProviders();
  const { rows, fromDb } = await loadProviders();
  return {
    installed: fromDb,
    providers: rows.map(r => {
      const k = keyFor(r);
      return {
        id: r.id, kind: r.kind, label: r.label, enabled: r.enabled, priority: r.priority, model: r.model, base_url: r.base_url,
        max_tokens: r.max_tokens, daily_limit: r.daily_limit, key_source: k.source, key_hint: maskKey(k.key),
        cooldown_until: r.cooldown_until, last_error: r.last_error, last_error_at: r.last_error_at, last_success_at: r.last_success_at,
        success_count: r.success_count, failure_count: r.failure_count, day: r.day, day_count: r.day_count,
      };
    }),
  };
}

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  return NextResponse.json(await list(), { headers: { 'Cache-Control': 'no-store' } });
}

const update = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,30}$/),
  kind: z.enum(['anthropic', 'gemini', 'openai']).optional(),
  label: z.string().trim().min(1).max(60).optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(0).max(99).optional(),
  model: z.string().trim().max(100).optional(),
  base_url: z.string().trim().max(200).refine(v => v === '' || /^https:\/\//.test(v), 'Must start with https://').optional(),
  max_tokens: z.number().int().min(100).max(8000).optional(),
  daily_limit: z.number().int().min(1).max(1_000_000).nullable().optional(),
  /** New key; '' removes the stored key (falls back to the environment variable). */
  api_key: z.string().trim().max(400).optional(),
});

/** Save providers: body { providers: [...] }. */
export async function PUT(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const parsed = z.object({ providers: z.array(update).max(10) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid data' }, { status: 400 });
  const db = createAdminClient();
  const { data: existing } = await db.from('ai_providers').select('id, kind');
  const kinds = new Map((existing || []).map(r => [r.id as string, r.kind as string]));
  for (const p of parsed.data.providers) {
    const { api_key, ...fields } = p;
    const row: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() };
    // Built-in providers keep their API type; only extra providers may change it.
    if (BUILT_IN.has(p.id)) delete row.kind;
    if (api_key !== undefined) {
      row.api_key_enc = api_key ? encryptKey(api_key) : null;
      row.cooldown_until = null; // a new key deserves a fresh chance
      row.last_error = null;
    }
    if (fields.model !== undefined || fields.base_url !== undefined) { row.cooldown_until = null; row.last_error = null; }
    const { error } = kinds.has(p.id)
      ? await db.from('ai_providers').update(row).eq('id', p.id)
      : await db.from('ai_providers').insert({ kind: 'openai', label: p.label || 'Extra provider', ...row, id: p.id });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(await list());
}

/** Actions: { action: 'test' | 'reset' | 'delete', id }. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const body = z.object({ action: z.enum(['test', 'reset', 'delete', 'models']), id: z.string().max(30) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  invalidateProviders();
  const { rows } = await loadProviders();
  const row = rows.find(r => r.id === body.data.id);
  if (!row) return NextResponse.json({ error: 'Unknown provider' }, { status: 404 });
  const db = createAdminClient();
  if (body.data.action === 'reset') {
    await db.from('ai_providers').update({ cooldown_until: null, last_error: null, day_count: 0 }).eq('id', row.id);
    return NextResponse.json(await list());
  }
  if (body.data.action === 'delete') {
    if (BUILT_IN.has(row.id)) return NextResponse.json({ error: 'Built-in providers can be disabled, not deleted' }, { status: 400 });
    await db.from('ai_providers').delete().eq('id', row.id);
    return NextResponse.json(await list());
  }
  if (body.data.action === 'models') {
    const { key } = keyFor(row);
    if (!key) return NextResponse.json({ error: 'Save an API key first' }, { status: 400 });
    const models = await listModels({ id: row.id, kind: row.kind, label: row.label, model: row.model, baseUrl: row.base_url, apiKey: key, maxTokens: 100 });
    return NextResponse.json({ models: models.slice(0, 150) });
  }
  const result = await testProvider(row);
  return NextResponse.json({ result, ...(await list()) });
}
