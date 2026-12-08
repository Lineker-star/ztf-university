/** Small, dependency-free security helpers used by API routes. */

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

/** Escape untrusted text before interpolating it into HTML (e.g. emails). */
export function escapeHtml(input: unknown): string {
  return String(input ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPES[ch]);
}

/** Escape and keep line breaks. */
export function escapeMultiline(input: unknown): string {
  return escapeHtml(input).replace(/\r?\n/g, '<br/>');
}

/** Strip CR/LF so user input can't inject email headers via subject lines. */
export function singleLine(input: unknown, max = 200): string {
  return String(input ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

// ─── Best-effort in-memory rate limiter ─────────────────────────────────────
// Serverless instances are short-lived, so this is a speed bump, not a wall.
// It stops naive floods from a single client hitting the same instance.
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim();
}

export async function hashIp(ip: string): Promise<string> {
  const data = new TextEncoder().encode(`${ip}:${process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(-16) ?? 'ztf'}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Only allow same-origin browser POSTs (simple CSRF defence for JSON APIs). */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser clients / same-origin navigations
  try {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
