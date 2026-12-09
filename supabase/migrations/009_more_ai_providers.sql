-- ═══════════════════════════════════════════════════════════════════════════
-- 009 — Two more free backup AI providers (idempotent)
--
-- Both use OpenAI-compatible APIs and only become active once an API key is
-- entered in Admin → AI Assistant & App → AI providers (or set as the
-- COARENA_API_KEY / OPENROUTER_API_KEY environment variable).
--   Coarena    — free key at https://coarena.ai/account/api (free models every day)
--   OpenRouter — free key at https://openrouter.ai/keys (models ending in ":free")
-- ═══════════════════════════════════════════════════════════════════════════

begin;

insert into public.ai_providers (id, kind, label, enabled, priority, model, base_url) values
  ('coarena', 'openai', 'Coarena (free)', true, 5, 'glm-5-3-flash', 'https://coarena.ai/api/v1'),
  ('openrouter', 'openai', 'OpenRouter (free models)', true, 6, 'meta-llama/llama-3.3-70b-instruct:free', 'https://openrouter.ai/api/v1')
on conflict (id) do nothing;

commit;
