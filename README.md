# 🎉 Deeday — Family & Friends Birthday Tracker

Deeday is a production-grade React + TypeScript birthday tracker that works **offline-first** with `localStorage` and optionally syncs across devices using **Neon PostgreSQL** and **Vercel Serverless Functions**.

## ✨ Features

- **Timezone-Safe Date & Age Engine**: Stores calendar dates without UTC day-shift bugs and calculates current age, turning age, next occurrence, and countdowns in your chosen IANA timezone.
- **Leap-Day (Feb 29) & Optional Birth Year**: Configure Feb 29 celebrations to fall on **Feb 28** or **Mar 1** in non-leap years, and add birthdays even when you don't know the birth year.
- **Reminders & Calendar Export**:
  - Configurable reminder schedule (Day of, 1d, 7d, 14d, 30d before).
  - In-app due/upcoming reminder banner + optional Browser Notifications with idempotency tracking.
  - One-click **`.ics` calendar export** (single or all birthdays) with recurring `RRULE:FREQ=YEARLY` and native `VALARM` triggers.
- **Rich Workflows**: Search by name/relationship/tags/gift ideas, filter (`All`, `Today`, `This Month`, `Next 30 Days`, `Recent`), sort, track gift ideas & notes, and export/import JSON backups.
- **Zero-Friction Guest-to-Cloud Merge**: Start immediately in local-only mode; when you sign in or register, local birthdays automatically merge into your Neon PostgreSQL account without duplicates.

## 🚀 Tech Stack

- **Frontend**: React 18, TypeScript (strict), Vite, Tailwind CSS, Lucide Icons
- **Validation**: Zod (shared across client & serverless API)
- **Backend & Database**: Vercel Serverless Functions (`api/`) + Neon PostgreSQL (`@neondatabase/serverless`), `HttpOnly` JWT session cookies (`jose` + `bcryptjs`)
- **Testing & CI**: Vitest, React Testing Library, ESLint, GitHub Actions

## 🛠️ Local Setup

```bash
# Clone the repo
git clone https://github.com/jamesphillipdeguzman/deeday.git
cd deeday

# Install dependencies
npm install

# Run frontend only (local-only mode)
npm run dev
```

### Full-Stack Local Development (`vercel dev`)

To run both the Vite frontend and Vercel Serverless Functions (`/api/*`) locally against Neon:

1. **Create a Neon PostgreSQL database**:
   - Sign in to [Neon](https://neon.tech/) and create a new project (e.g., **Singapore `ap-southeast-1`** region).
   - Open the **Neon SQL Editor** and run [`db/schema.sql`](db/schema.sql) to create `users`, `birthdays`, `user_preferences`, indexes, and `updated_at` triggers.
   - Copy your pooled/direct connection string (`DATABASE_URL`).
2. **Configure local environment variables**:
   - Copy `.env.example` to `.env.local` (or `.env`):
     ```env
     DATABASE_URL=postgresql://user:password@ep-example.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
     JWT_SECRET=replace-with-a-long-random-secret-at-least-32-chars
     ENCRYPTION_KEY=replace-with-64-hex-characters-generated-via-node-crypto
     ```
     Generate `ENCRYPTION_KEY` (32 bytes / 64 hex chars) with:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
3. **Start Vercel dev server**:
   ```bash
   npx vercel dev
   ```
   (`vite.config.ts` also proxies `/api` to `http://localhost:3000` if you run `npm run dev` alongside `vercel dev`.)

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript typechecking (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit & UI tests |
| `npm run build` | Build production bundle into `dist/` |

## 🏗️ Architecture Overview

- `api/auth.ts` — `GET` / `POST /api/auth` (`register`, `login`, `logout`, `me`) using `bcryptjs` and `HttpOnly; SameSite=Lax` signed JWT cookies.
- `api/birthdays.ts` — `GET`, `POST`, `PUT`, `DELETE /api/birthdays` strictly scoped by authenticated `user_id` with parameterized Neon SQL queries.
- `api/preferences.ts` — `GET`, `PUT /api/preferences` for timezone, leap-day policy, and reminder offsets.
- `src/lib/birthday.ts` — Pure Gregorian calendar & timezone math (`Intl.DateTimeFormat`, UTC epoch-day diffs, leap-day policy).
- `src/lib/validation.ts` — Shared Zod schemas, input sanitization, and legacy `localStorage` migration.
- `src/lib/storage.ts` — Offline-first `localStorage` persistence, guest-to-cloud deduplication merge, and `/api/*` sync client.
- `src/lib/ics.ts` & `src/lib/reminders.ts` — RFC 5545 `.ics` export with `VALARM` triggers and idempotent reminder evaluation.

## ▲ Deployment (Vercel)

1. Import the repository in the **Vercel Dashboard**.
2. Framework Preset: **Vite** (`Build Command`: `npm run build`, `Output Directory`: `dist`).
3. Add **Environment Variables** in **Project Settings → Environment Variables** (never prefix these with `VITE_`):
   - `DATABASE_URL` — your Neon PostgreSQL connection string
   - `JWT_SECRET` — a 32+ character random secret for signing `SameSite=Strict` `HttpOnly` session cookies
   - `ENCRYPTION_KEY` — 32-byte AES-256-GCM key (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) for encrypting birthdates, notes, and gift ideas at rest
4. Deploy — `vercel.json` routes `/api/*` to `api/*.ts` serverless functions and rewrites all other paths to `/index.html`.
