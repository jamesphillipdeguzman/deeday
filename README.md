# 🎉 Deeday — Family & Friends Birthday Tracker

Deeday is a production-grade React + TypeScript birthday tracker that works **offline-first** with `localStorage` and optionally syncs across devices with **Supabase** (Auth + Postgres + Row-Level Security).

## ✨ Features

- **Timezone-Safe Date & Age Engine**: Stores calendar dates without UTC day-shift bugs and calculates current age, turning age, next occurrence, and countdowns in your chosen IANA timezone.
- **Leap-Day (Feb 29) & Optional Birth Year**: Configure Feb 29 celebrations to fall on **Feb 28** or **Mar 1** in non-leap years, and add birthdays even when you don't know the birth year.
- **Reminders & Calendar Export**:
  - Configurable reminder schedule (Day of, 1d, 7d, 14d, 30d before).
  - In-app due/upcoming reminder banner + optional Browser Notifications with idempotency tracking.
  - One-click **`.ics` calendar export** (single or all birthdays) with recurring `RRULE:FREQ=YEARLY` and native `VALARM` triggers.
- **Rich Workflows**: Search by name/relationship/tags/gift ideas, filter (`All`, `Today`, `This Month`, `Next 30 Days`, `Recent`), sort, track gift ideas & notes, and export/import JSON backups.
- **Guest-to-Cloud Merge**: Start immediately in local-only mode; if you sign into Supabase later, local birthdays automatically merge into your cloud account without duplicates.

## 🚀 Tech Stack

- **Frontend**: React 18, TypeScript (strict), Vite, Tailwind CSS, Lucide Icons
- **Validation**: Zod
- **Cloud Sync (Optional)**: Supabase (`@supabase/supabase-js`) with Postgres RLS
- **Testing & CI**: Vitest, React Testing Library, ESLint, GitHub Actions

## 🛠️ Local Setup

```bash
# Clone the repo
git clone https://github.com/jamesphillipdeguzman/deeday.git
cd deeday

# Install dependencies
npm install

# Start the dev server
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript typechecking (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit & UI tests |
| `npm run build` | Build production bundle into `dist/` |

## 🔐 Environment Variables & Supabase Setup (Optional)

Without environment variables, Deeday runs in **local-only mode**. To enable authentication and multi-device cloud sync:

1. Copy `.env.example` to `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
2. Apply the SQL migrations in `supabase/migrations/` in order:
   - `20250412095535_hidden_queen.sql` (initial `family_members` table + RLS)
   - `20261204000000_production_upgrade.sql` (backfills `birth_month`/`birth_day`/`birth_year`, adds `CHECK` constraints, `user_preferences`, and `reminder_logs` with RLS)

## 🏗️ Architecture Overview

- `src/lib/birthday.ts` — Pure Gregorian calendar & timezone math (`Intl.DateTimeFormat`, UTC epoch-day diffs, leap-day policy).
- `src/lib/validation.ts` — Zod schemas, input sanitization, and legacy `localStorage` migration (`familyMembers` → `deeday:members:v2`).
- `src/lib/storage.ts` — Local persistence, guest-to-cloud deduplication merge, and Supabase CRUD.
- `src/lib/ics.ts` — RFC 5545 `.ics` generator with `VALARM` reminders.
- `src/lib/reminders.ts` — Idempotent reminder evaluation and Browser Notification wrapper.
- `src/lib/logger.ts` — Structured logger with automatic PII redaction.

## 🌐 Deployment (Netlify)

1. Connect the repository to Netlify.
2. Build command: `npm run build`
3. Publish directory: `dist`
4. (Optional) Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify Site Environment Variables.
