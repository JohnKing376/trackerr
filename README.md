# Trackerr

**Make progress visible.** Trackerr is a team accountability app. Each member sets their own milestones with deadlines, writes a short report on them every weekday, and the team sees it. Streaks, leaderboards, a GitHub-style activity graph and a weekend review keep people showing up.

One Cloudflare Worker serves both the API and the React app, with D1 (SQLite) for storage and a cron trigger for background jobs.

## Stack

| Layer | Choice |
| --- | --- |
| Runtime / tooling | [Bun](https://bun.sh) for installs, scripts and tests |
| Hosting | Cloudflare Workers (API + static assets in one Worker) |
| API | [Hono](https://hono.dev), typed end to end with Hono RPC |
| Database | Cloudflare D1 + [Drizzle ORM](https://orm.drizzle.team) |
| Frontend | React 19, React Router, TanStack Query, Tailwind CSS v4, Vite |
| Background jobs | Workers Cron Triggers (every 15 minutes) |
| Reminders | WhatsApp Cloud API (optional) |
| Email | Resend, for password resets (optional) |

## Getting started

```bash
bun install
cp .dev.vars.example .dev.vars          # APP_ENV=development
bun run db:migrate:local                # create the local D1 database
bun run build                           # build the frontend into dist/client
bunx wrangler dev                       # API + app on http://localhost:8787
```

For frontend hot reload, run `bunx wrangler dev` in one terminal and `bun run dev:client` in another (Vite on :5173, proxying `/api` to the Worker).

Load demo data (four members, six weeks of reports):

```bash
bun run scripts/seed.ts
# log in as ada@demo.trackerr / password123 (admin) or bayo@demo.trackerr / password123
```

## Tests

```bash
bun test                   # reporting window, streak, leaderboard rules
bun run typecheck
bun run scripts/e2e.ts     # 36 end-to-end checks against a running dev server
```

The e2e script moves the clock with an `x-debug-now` header, which the API only honours when `APP_ENV=development`.

## Deploying to Cloudflare

```bash
bunx wrangler login
bunx wrangler d1 create trackerr        # paste the database_id into wrangler.jsonc
# set APP_URL in wrangler.jsonc to your workers.dev or custom domain
bun run deploy                          # build, migrate remote D1, deploy
```

Optional secrets:

```bash
bunx wrangler secret put WHATSAPP_TOKEN            # WhatsApp Cloud API token
bunx wrangler secret put WHATSAPP_PHONE_NUMBER_ID
bunx wrangler secret put RESEND_API_KEY            # password reset emails
bunx wrangler secret put MAIL_FROM                 # e.g. "Trackerr <hello@yourdomain>"
```

Without WhatsApp credentials, reminders stay off and the settings page says so. Without email credentials, "forgot password" tells people to ask their admin. (In development it shows the reset link on screen.)

## Project layout

```
src/
  shared/            Pure rules shared by API and UI (dates, reporting window, streaks) + config.ts
  worker/
    index.ts         Worker entry: API routes + cron handler
    db/schema.ts     Drizzle schema → migrations/
    routes/          auth, invites, teams, milestones, reports, feed, stats, review, flags, me
    services/        stats, per-day summaries, notifications, jobs, WhatsApp, email
  client/
    components/      UI primitives, app shell, report cards, contribution graph
    pages/           landing, auth, app pages
scripts/             seed.ts, e2e.ts
test/                bun tests
docs/PRODUCT.md      Product rules and open decisions
```

## Business rules (enforced on the server)

- Teams are invite-only. People who sign up through an invitation are members and can't create teams.
- Only the owner can report on, extend or complete a milestone. Admins can't act for members.
- One report per milestone per day, and one free-form entry per member per team per day (unique indexes).
- Weekdays only. A day's reports stay editable until 08:00 the next morning in the team's timezone, then lock.
- A day counts toward the streak when at least one milestone was reported. Weekends never break a streak.
- Leaderboards: all-time (weekdays reported since joining) and this week (resets Monday).
- One deadline extension per milestone, only before the deadline passes.
- Duration milestones past their deadline are marked Failed by the cron job and the team is notified.
- A confirmed flag locks a member out of reporting until Monday.
- Reports and milestones written offline sync later and are judged by when they were written, within 72 hours.
- Each week a rotating host sets a shared topic. Optional notes on it are open until Monday 08:00 and count toward streaks.
- Deleting an entry, a milestone or all your data needs a reason and approval from every other team member. Deleting a team needs the admin to type its name.

Undecided rules live in `src/shared/config.ts`. See `docs/PRODUCT.md`.

## License

[MIT](LICENSE) © 2026 John Olufemi-King and Trackerr contributors.
