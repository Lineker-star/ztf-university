'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { showToast } from '@/components/admin/Toast';
import { publishSite } from './publish';

type Row = { id: string; display_order?: number | null } & Record<string, unknown>;

/**
 * Minimal CRUD hook for an admin-managed Supabase table (RLS: is_admin()).
 * `missing` is true when the table does not exist yet (migration not run).
 */
export function useTable<T extends Row>(table: string, order = 'display_order', ascending = true) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const publishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const client = useCallback(async () => {
    const { createClientClient } = await import('@/lib/supabase/client');
    return createClientClient();
  }, []);

  const schedulePublish = useCallback(() => {
    if (publishTimer.current) clearTimeout(publishTimer.current);
    publishTimer.current = setTimeout(() => { void publishSite(); }, 2500);
  }, []);

  const reload = useCallback(async () => {
    const db = await client();
    const { data, error } = await db.from(table).select('*').order(order, { ascending });
    if (error) {
      const notFound = /does not exist|schema cache|relation/i.test(error.message);
      setMissing(notFound);
      if (!notFound) showToast(`Could not load: ${error.message}`, 'error');
      setRows([]);
    } else {
      setMissing(false);
      setRows((data || []) as T[]);
    }
    setLoading(false);
  }, [client, table, order, ascending]);

  useEffect(() => { void reload(); }, [reload]);

  const save = useCallback(async (row: Partial<T>, label = 'Saved') => {
    setSaving(true);
    const db = await client();
    const { id, ...rest } = row as Row;
    const res = id ? await db.from(table).update(rest).eq('id', id) : await db.from(table).insert(rest);
    setSaving(false);
    if (res.error) { showToast(`Could not save: ${res.error.message}`, 'error'); return false; }
    showToast(label);
    await reload();
    schedulePublish();
    return true;
  }, [client, table, reload, schedulePublish]);

  const remove = useCallback(async (id: string, label = 'Deleted') => {
    const db = await client();
    const { error } = await db.from(table).delete().eq('id', id);
    if (error) { showToast(`Could not delete: ${error.message}`, 'error'); return false; }
    showToast(label);
    await reload();
    schedulePublish();
    return true;
  }, [client, table, reload, schedulePublish]);

  /** Swap a row with its neighbour and persist display_order for the whole list. */
  const move = useCallback(async (id: string, dir: -1 | 1) => {
    const idx = rows.findIndex(r => r.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    setRows(next);
    const db = await client();
    await Promise.all(next.map((r, i) => db.from(table).update({ display_order: i + 1 }).eq('id', r.id)));
    schedulePublish();
  }, [rows, client, table, schedulePublish]);

  return { rows, loading, missing, saving, reload, save, remove, move };
}

/** Read/write a few keys of cms_site_settings. */
export async function saveSettings(values: Record<string, string>, section = 'general') {
  const { createClientClient } = await import('@/lib/supabase/client');
  const db = createClientClient();
  const now = new Date().toISOString();
  const { error } = await db.from('cms_site_settings').upsert(
    Object.entries(values).map(([key, value]) => ({ key, value, section, updated_at: now })), { onConflict: 'key' });
  if (!error) void publishSite();
  return error;
}

export async function loadSettings(keys: string[]): Promise<Record<string, string>> {
  const { createClientClient } = await import('@/lib/supabase/client');
  const { data } = await createClientClient().from('cms_site_settings').select('key, value').in('key', keys);
  return Object.fromEntries((data || []).map((r: { key: string; value: string | null }) => [r.key, r.value ?? '']));
}
