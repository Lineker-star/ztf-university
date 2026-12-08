import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createPublicClient } from '@/lib/supabase/public';
import { clientIp, isSameOrigin, rateLimit } from '@/lib/security';

const schema = z.object({
  application_number: z.string().trim().min(4).max(40),
  email: z.string().trim().email().max(200),
});

/**
 * Public status lookup. Requires BOTH the application number and the email,
 * and only returns non-sensitive fields (via the check_application_status RPC).
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!rateLimit(`status:${clientIp(req)}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter your application number and email.' }, { status: 400 });

  const supabase = createPublicClient();
  if (!supabase) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });

  const { data, error } = await supabase.rpc('check_application_status', {
    p_number: parsed.data.application_number,
    p_email: parsed.data.email,
  });
  if (error) return NextResponse.json({ error: 'Status lookup is temporarily unavailable.' }, { status: 503 });

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return NextResponse.json({ found: false });
  return NextResponse.json({ found: true, application: row });
}
