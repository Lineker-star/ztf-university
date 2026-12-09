/** Browser helpers for document uploads (careers and admission forms). */

/**
 * Real file type. Phones and cloud drives often report an empty or unusual type
 * ("", image/jpg, application/octet-stream), so fall back on the extension.
 */
export function fileType(f: File): string {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const t = (f.type || '').toLowerCase();
  if (t === 'image/heic' || t === 'image/heif' || ext === 'heic' || ext === 'heif') return 'heic';
  if (t === 'application/pdf' || ext === 'pdf') return 'application/pdf';
  if (t === 'image/jpeg' || t === 'image/jpg' || t === 'image/pjpeg' || ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return 'image/jpeg';
  if (t === 'image/png' || ext === 'png') return 'image/png';
  if (t === 'image/webp' || ext === 'webp') return 'image/webp';
  return '';
}

/** Gives the file its real type and shrinks large photos (phone scans are often 5–12 MB). */
export async function prepareFile(f: File, type: string): Promise<File> {
  if (type.startsWith('image/') && f.size > 1.5 * 1024 * 1024) {
    try {
      const bmp = await createImageBitmap(f);
      const scale = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        if (blob && blob.size < f.size) return new File([blob], f.name.replace(/.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
      }
    } catch { /* keep the original */ }
  }
  return f.type === type ? f : new File([f], f.name, { type });
}

/**
 * Uploads files straight to a private storage bucket with the signed upload
 * links the server issued (so large scans never pass through the serverless
 * function, which caps request bodies at about 4.5 MB). Up to three attempts
 * per file for unstable mobile connections. Returns the keys that failed.
 */
export async function uploadSigned(
  bucket: string,
  uploads: Record<string, { path: string; token: string }> | undefined,
  files: Record<string, File | null | undefined>,
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const { createClientClient } = await import('@/lib/supabase/client');
  const storage = createClientClient().storage.from(bucket);
  const entries = Object.entries(files).filter((e): e is [string, File] => Boolean(e[1]));
  const failed: string[] = [];
  let n = 0;
  for (const [key, file] of entries) {
    onProgress?.(++n, entries.length);
    const up = uploads?.[key];
    if (!up) { failed.push(key); continue; }
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      const res = await storage.uploadToSignedUrl(up.path, up.token, file, { contentType: file.type }).catch((error: unknown) => ({ error }));
      const msg = res.error ? String((res.error as { message?: string }).message || res.error) : '';
      ok = !res.error || /already exists|duplicate/i.test(msg);
      if (!ok) await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
    if (!ok) failed.push(key);
  }
  return failed;
}
