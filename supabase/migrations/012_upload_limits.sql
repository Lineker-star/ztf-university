-- ═══════════════════════════════════════════════════════════════════════════
-- 012 — Larger document limits (idempotent)
--
-- Documents are uploaded by the browser straight to storage with signed links,
-- so they are no longer limited by the website's request size. Phone scans of
-- certificates are often 5–15 MB.
--   application-documents (student admission): 10 MB per file
--   job-documents (lecturer applications):      20 MB per file
-- ═══════════════════════════════════════════════════════════════════════════

update storage.buckets set file_size_limit = 10485760 where id = 'application-documents';
update storage.buckets set file_size_limit = 20971520 where id = 'job-documents';
