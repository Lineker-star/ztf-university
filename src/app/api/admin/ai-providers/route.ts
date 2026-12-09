import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/admin';
import { isSameOrigin } from '@/lib/security';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptKey, invalidateProviders, keyFor, loadProviders, maskKey, testProvider } from '@/lib/ai/router';

export const maxDuration = 60;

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
  for (const p of parsed.data.providers) {
    const { api_key, ...fields } = p;
    const row: Record<string, unknown> = { ...fields, updated_at: new Date().toISOString() };
    if (api_key !== undefined) {
      row.api_key_enc = api_key ? encryptKey(api_key) : null;
      // A new key deserves a fresh chance.
      row.cooldown_until = null;
      row.last_error = null;
    }
    const { error } = await db.from('ai_providers').upsert(
      { kind: 'openai', label: p.id, ...row },
      { onConflict: 'id' },
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(await list());
}

/** Actions: { action: 'test' | 'reset' | 'delete', id }. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const body = z.object({ action: z.enum(['test', 'reset', 'delete']), id: z.string().max(30) }).safeParse(await req.json().catch(() => null));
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
    if (['anthropic', 'gemini', 'openai', 'backup', 'coarena', 'openrouter'].includes(row.id)) return NextResponse.json({ error: 'Built-in providers can be disabled, not deleted' }, { status: 400 });
    await db.from('ai_providers').delete().eq('id', row.id);
    return NextResponse.json(await list());
  }
  const result = await testProvider(row);
  return NextResponse.json({ result, ...(await list()) });
}
