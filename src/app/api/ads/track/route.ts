import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient } from '@/lib/supabase/public';
import { clientIp, rateLimit } from '@/lib/security';

/** Records an ad impression or click (anonymous, rate-limited). */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: string; kind?: string } | null;
  const id = body?.id;
  const kind = body?.kind;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || (kind !== 'click' && kind !== 'impression')) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!rateLimit(`ad:${clientIp(req)}:${id}:${kind}`, 5, 60_000)) {
    return NextResponse.json({ ok: true });
  }
  const supabase = createPublicClient();
  await supabase?.rpc('track_ad', { p_ad_id: id, p_kind: kind });
  return NextResponse.json({ ok: true });
}
