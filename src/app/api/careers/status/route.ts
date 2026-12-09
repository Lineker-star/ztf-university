import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { clientIp, isSameOrigin, rateLimit } from '@/lib/security';

export const runtime = 'nodejs';

const schema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^JOB-\d{4}-[0-9A-F]{6}$/),
  email: z.string().trim().toLowerCase().email().max(160),
});

/**
 * Public status lookup for lecturer candidates. Needs BOTH the reference and
 * the email used, and returns only the status, the position and the date.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!rateLimit(`job-status:${clientIp(req)}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter your reference (JOB-YYYY-XXXXXX) and email.' }, { status: 400 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });

  const { data, error } = await createAdminClient().from('job_applications')
    .select('reference, status, position_type, created_at, updated_at')
    .eq('reference', parsed.data.reference).eq('email', parsed.data.email).maybeSingle();
  if (error) return NextResponse.json({ error: 'Status lookup is temporarily unavailable.' }, { status: 503 });
  if (!data) return NextResponse.json({ found: false });
  return NextResponse.json({ found: true, application: data });
}
