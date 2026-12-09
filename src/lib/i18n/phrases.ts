/**
 * Short interface phrases written inline in components as L('English', 'Français').
 *
 * English and French come from the code; the other languages (and any admin
 * correction, Admin → Site Text & Translations → "phrases") come from the
 * `phrases` namespace of src/messages/<locale>.json, keyed by a hash of the
 * English text. Regenerate with `node scripts/translate-phrases.mjs`.
 */
export type LFn = (en: string, fr: string) => string;

/** Stable key for an English phrase (FNV-1a, base 36). */
export function phraseKey(en: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < en.length; i++) { h ^= en.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `p_${(h >>> 0).toString(36)}`;
}

export function makeL(locale: string, phrases: Record<string, unknown> | undefined): LFn {
  return (en, fr) => {
    const v = phrases?.[phraseKey(en)];
    if (typeof v === 'string' && v.trim()) return v;
    return locale === 'fr' ? fr : en;
  };
}
