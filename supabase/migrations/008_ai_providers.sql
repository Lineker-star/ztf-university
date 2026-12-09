-- ═══════════════════════════════════════════════════════════════════════════
-- 008 — AI providers with automatic failover (idempotent)
--
-- The website assistant (and AI translations) try these providers in priority
-- order. When one is rate-limited, out of credit, misconfigured or down it is
-- put on a cooldown and the next one answers. Managed in
-- Admin → AI Assistant & App → AI providers.
--
-- API keys are stored encrypted by the server (AES-256-GCM) and this table has
-- NO row-level-security policies: only the server (service role) can read or
-- write it — never the browser, not even an admin's.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.ai_providers (
  id text primary key,
  kind text not null check (kind in ('anthropic', 'gemini', 'openai')),
  label text not null,
  enabled boolean not null default false,
  priority integer not null default 10,
  model text not null default '',
  base_url text not null default '',
  api_key_enc text,                 -- encrypted; null = use the environment variable, if any
  max_tokens integer not null default 1500,
  daily_limit integer,              -- optional cap on requests per day (free tiers)
  -- live health, written by the server
  cooldown_until timestamptz,
  last_error text,
  last_error_at timestamptz,
  last_success_at timestamptz,
  success_count bigint not null default 0,
  failure_count bigint not null default 0,
  day date,
  day_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.ai_providers enable row level security;
-- Intentionally no policies: anon/authenticated get nothing.
revoke all on public.ai_providers from anon, authenticated;

insert into public.ai_providers (id, kind, label, enabled, priority, model, base_url) values
  ('anthropic', 'anthropic', 'Anthropic Claude', true, 1, 'claude-opus-5-5', ''),
  ('gemini', 'gemini', 'Google Gemini', true, 2, 'gemini-2.5-flash', ''),
  ('openai', 'openai', 'OpenAI', true, 3, 'gpt-4.1-mini', 'https://api.openai.com/v1'),
  ('backup', 'openai', 'Groq (free backup)', false, 4, 'llama-3.3-70b-versatile', 'https://api.groq.com/openai/v1')
on conflict (id) do nothing;

commit;
