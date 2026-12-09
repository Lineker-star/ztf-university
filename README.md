# ZTF University Institute (IU-ZTF): website and admin CMS

Next.js 16 (App Router), React 19, next-intl, Tailwind v4, Supabase, Resend. Hosted on Vercel; every push to `main` deploys to production.

## Local setup

```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev                     # http://localhost:3000
```

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (server only) | Admin APIs: sessions, users, signed document URLs |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | for email (preferred) | Any mailbox, e.g. Hostinger `smtp.hostinger.com` / 465 |
| `RESEND_API_KEY` | for email (alternative) | Resend; used when SMTP is not set, or as a fallback |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `AI_BACKUP_API_KEY`, `COARENA_API_KEY`, `OPENROUTER_API_KEY` | optional | AI providers for the assistant and translations, with automatic failover. Keys can instead be entered (encrypted) in Admin → AI Assistant & App → AI providers. With none, the assistant answers by keyword search over the CMS |
| `AI_KEYS_SECRET` | optional | Encrypts API keys saved from the admin (defaults to the service-role key; changing it means re-entering the keys) |
| `EMAIL_FROM` | for email | Sender, e.g. `IU-ZTF <admissions@yourdomain>` |
| `ADMIN_NOTIFY_EMAIL` | for email | Inbox notified of new applications and messages |
| `NEXT_PUBLIC_SITE_URL` | optional | Canonical URL used by the sitemap and emails |
| `ADMIN_ENTRY_PATH` | optional | Secret admin entry path (alternative to the DB setting) |
| `ADMIN_2FA_SECRET` | optional | Extra secret for sign-in codes and the entry cookie (defaults to the service-role key) |

Never commit real keys. Set them in Vercel → Project → Settings → Environment Variables.

## Database

Run `supabase/RUN_IN_SQL_EDITOR.sql` once in the Supabase SQL Editor. It is idempotent, so running it again is safe. It adds the CMS tables and columns (publicity, social placements, partners, page content, fee fields) and seeds the academic structure: institutes, schools, fields and programmes with their fees.

The site works before the migration runs: it falls back to built-in defaults, and the admin shows a notice on each module that needs it.

To regenerate the academic seed after editing `scripts/generate-academic-seed.mjs`, run `node scripts/generate-academic-seed.mjs`.

## Admin CMS (`/iuztf-management`)

Only active users in `admin_users` can sign in. Sign-in is two-step: password, then a 6-digit code emailed to the admin (requires SMTP_* or `RESEND_API_KEY`); the database's `is_admin()` also requires the verified session. The portal is reachable only after visiting the secret entry link `https://<site>/<entry path>`, where the entry path is set in Vercel (`ADMIN_ENTRY_PATH`) or in the private table `admin_private_settings` (key `admin_entry_path`). It is never stored in this repository; without it every admin page returns 404. Each save republishes the public site within seconds; the **Publish** button forces an immediate refresh.

- **Overview**: KPIs, items needing attention, latest applications and messages.
- **Admissions**: Applications (status changes, private documents through signed links, bilingual email notifications) and Messages (reply by email).
- **Academics**:
  - Structure & Fees: institutes, schools, fields/domains and programmes; inline fee editing and bulk fee adjustment with a preview; academic year, pre-registration fee and admissions status.
  - Faculty and Research.
- **Website**: Home, Hero slideshow, About, Page Content (research areas, products, projects; add more sections in `page-content/page.tsx`), Blog, Gallery, Media.
- **Promotion**:
  - Publicity & Ads: announcement bar, popup and banner placements, with scheduling, themes and click stats.
  - Announcements, Social Media (links and where they appear, WhatsApp, YouTube videos) and Partners.
- **System**: Site Settings, Site Text & Translations (override any interface text in any of the 10 languages; toggle automatic translation), Legal Pages (privacy and terms), Admin Users (super admin only), Activity Log.

## Languages

The site is available in 10 languages. Interface text comes from `src/messages/*.json` (complete for every language) plus admin overrides stored in `site_translations`. CMS content is written in English and French; for the other 8 languages it is translated automatically in the visitor's browser (Google Translate element), which admins can switch off.

## Scripts

- `pnpm build` / `pnpm start`: production build and server.
- `pnpm lint`: ESLint.
- `node scripts/seed.mjs`: optional seed. Requires `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the environment.


## Levels, AI assistant and mobile app

- **Levels** (Admin → Structure & Fees → Levels): HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA, Diploma, Vocational. French pages show the French name, all other languages the English one. Each programme row is one specialty at one level with its own fees; the **By specialty** view shows one fee column per level and “+ Add” to offer a specialty at another level. Requires migration `006_levels_chatbot_app.sql`.
- **AI assistant** (`/api/chat`): answers from the live CMS (programmes, levels, fees, settings, page text, news, faculty) plus the official Q&A in Admin → AI Assistant & App. Visitor questions are logged in `chatbot_logs` for admins.
- **Mobile app**: the site is an installable PWA (`public/site.webmanifest`, `public/sw.js`, network-first pages), so installed apps always show the latest published content. “Get the app” buttons appear in the header, home page and app menu; an optional Android APK link can be set in the admin.
