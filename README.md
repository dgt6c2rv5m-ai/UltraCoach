# UltraCoach

Private training-coach project using GitHub Pages (static frontend), Cloudflare Workers (API boundary) and Supabase (Auth + PostgreSQL).

## Status
This is a deployable foundation, not a finished Garmin/HealthKit/Calendar integration. No private credentials or training data are included.

## Architecture
- `web/`: static mobile-first PWA. Public files only; never put secrets here.
- `worker/`: Cloudflare Worker. Validates Supabase access tokens before protected routes.
- `supabase/migrations/`: database schema with RLS policies scoped to `auth.uid()`.
- `.github/workflows/pages.yml`: deploys `web/` to GitHub Pages after Pages is configured for GitHub Actions.

## Setup
1. GitHub repository: **dgt6c2rv5m-ai/UltraCoach**.
2. In GitHub: Settings → Pages → Build and deployment → GitHub Actions.
3. Supabase project `ultracoach` is created in `eu-central-1`; the initial schema is applied.
4. Confirm the Supabase Data API exposes the `public` schema. Keep RLS enabled on all exposed tables.
5. Deploy the Worker with Wrangler. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `ALLOWED_ORIGIN` as Worker variables/secrets.
6. Add the deployed Worker URL to `web/config.js` as `apiBaseUrl`.

## Local preview
From `web/`, run a static server, e.g. `python3 -m http.server 8000`.

## Security
- GitHub Pages content is public. Do not commit training exports, `.env`, API keys, Garmin tokens, or personal data.
- Supabase publishable key is intended for browser use; access is controlled by Auth + RLS.
- Supabase `service_role` must never be exposed to the browser.
- Worker secrets are set using `wrangler secret put NAME`; do not commit them.
- Garmin Personal API key/token must be handled server-side only.

## Next milestones
1. Authenticated sync + CRUD for workouts, wellness metrics and shift events.
2. Garmin Personal API integration inside Worker (key stored as Worker secret).
3. Google Calendar read-only OAuth integration.
4. Training load / zone / long-run analysis and weekly coach reports.
5. Optional Apple Health import via iOS Shortcut/export or a small native iOS companion (Safari cannot directly access HealthKit).
