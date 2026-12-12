# Emberline

A mobile-first personal health and fitness tracker: nutrition, hydration, gym, activities, steps, goals, calendar, streaks and insights. Local-first (IndexedDB) with optional Supabase cloud sync. Installable as a PWA, hosted on GitHub Pages.

**Stack:** React 19, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), Recharts, Supabase (optional sync), vite-plugin-pwa, Vitest.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for all calculations
npm run build      # typecheck + production build into dist/
```

## Deploy to GitHub Pages

1. Create a **public** repo and push this project to the `main` branch.
2. Repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. (When ready for cloud sync) add the two repository **Variables** under *Settings → Secrets and variables → Actions → Variables*: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Push to `main`. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes. Your app is at `https://<user>.github.io/<repo>/`.
5. On your Android phone open that URL in Chrome → menu → **Install app** (use the installed app from then on).

The app works fully without Supabase (data stays on the device). Add the keys later and redeploy to switch sync on.

## Turn on cloud sync (Supabase)

1. Create a free project at supabase.com.
2. **SQL Editor → New query**, paste all of `supabase/schema.sql`, **Run**. This creates the `records` table, Row Level Security policies and the private `attachments` image bucket.
3. **Authentication → Users → Add user** → create your own account (email + password, tick *Auto Confirm*).
4. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up" so nobody else can register.
5. **Project Settings → API**: copy the *Project URL* and the *anon public* key into the GitHub Variables above (or into `.env.local` for local dev, see `.env.example`). **Never use the `service_role` key.**
6. Redeploy. Open the app → ⚙ Settings → Cloud sync → sign in. Existing local data uploads automatically.

The anon key is public by design; the security comes from Row Level Security, which only lets a signed-in user read and write their own rows.

How sync behaves: every change is saved locally first, then uploaded in the background. The header badge shows **Synced / Syncing / Offline · N waiting / Sync error / On device**. Conflicts resolve last-write-wins per record. Deletes are soft deletes so they sync. Free Supabase projects pause after about a week of inactivity; unpause from the dashboard if that happens. Keep occasional JSON/ZIP backups from Settings as an extra safety net.

## Product rules implemented

- Missing data is never failure: an empty log is "not recorded"; unknown nutrients stay unknown and totals show "+" (at least).
- Today is "in progress" until the outcome is certain (a maximum exceeded = missed, a minimum reached = achieved).
- Goals have effective dates; changing goals never rewrites past days.
- Day status: **Excellent** all priority goals achieved and nothing else missed; **Mixed** priority goals achieved but another goal missed; **Needs attention** a priority goal missed; **Not evaluated** not enough data; **In progress** today.
- Rest days (Sunday by default; configurable): never a missed workout, never break a workout streak, never add to it. They bridge Saturday to Monday.
- Streak milestones (3, 7, 14, 30, 60) celebrate once per streak run.
- Food entries snapshot their nutrition at log time. Editing a food changes future entries only.
- Steps and logged walks are stored separately (no double counting). Calorie burn is an estimate (MET × 3.5 × kg / 200 × minutes). Volume is only computed for weighted exercises with reps and weight.
- Manual day corrections (OD-04) are stored separately and never change records.

## Project layout

```
src/app            shell, routing, providers
src/components     shared UI (cards, sheets, flip cards, charts)
src/features       dashboard, nutrition, gym, activities, calendar, insights, profile
src/database       Dexie schema, repository (soft delete), seed foods, init
src/services       daily evaluation, gym data, backup/restore, images, cloud sync
src/calculations   pure business logic (unit tested)
supabase/schema.sql  database + storage setup for sync
```

## Notes

- The starter food list holds approximate typical values (tagged "Approximate"). Check and edit them against your own labels; editing marks a food as "Your data".
- Nothing in the app is medical advice.
