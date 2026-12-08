'use client';
/** Push CMS changes live immediately (otherwise public pages refresh within ~60 s). */
export async function publishSite(): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/revalidate', { method: 'POST' });
    return res.ok;
  } catch {
    return false;
  }
}
