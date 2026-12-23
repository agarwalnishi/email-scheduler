# Email Scheduler

A full-stack service for scheduling bulk emails. Upload a list of leads, write an email, pick a start time, a delay between sends and an hourly limit, and the system sends every email at the right moment. It survives restarts, never sends the same email twice, respects per-sender rate limits across many workers, and alerts you on Slack when a limit is hit.

Built with **Express + TypeScript**, **BullMQ + Redis**, **PostgreSQL + Prisma**, **Elasticsearch**, and a **Next.js + Tailwind** dashboard.

---

## Features

### Backend

| Area | What it does |
| --- | --- |
| Scheduling | `POST /api/campaigns` stores every email in Postgres and creates one **BullMQ delayed job** per email. No cron anywhere. |
| Persistence | Jobs live in Redis with append-only persistence. Postgres is the source of truth, and on startup the worker re-queues any scheduled email whose job is missing. |
| Idempotency | Job ID = email ID, so an email can only be queued once. The worker also claims each email atomically in Postgres (`SCHEDULED` to `SENDING`), so a duplicate job can never cause a second send. |
| Concurrency | Worker concurrency is configurable (`WORKER_CONCURRENCY`) and safe with many workers or instances. |
| Delay between sends | Per campaign (the "delay between emails" field) plus a global minimum gap between any two sends (`MIN_SEND_GAP_MS`, BullMQ limiter). |
| Hourly rate limit | Per sender, counted in Redis with an atomic Lua script. When the limit is hit, emails are moved to the next window in their original order, never dropped. |
| Slack alerts | Real Slack OAuth ("Connect Slack"). One message per sender per window the moment its limit is hit. Not connected means no alert and no crash; connecting later works without a restart. |
| Search | Emails are indexed in Elasticsearch and kept in sync on schedule, send, reschedule and star. Fuzzy, ranked search. |
| Queue dashboard | Live Bull Board at `/admin/queues`, behind login. |
| Auth | Google OAuth with a signed JWT in an httpOnly cookie. Every API route is protected and scoped to the logged-in user. |

### Frontend

| Area | What it does |
| --- | --- |
| Login | Google login, redirect to the dashboard, friendly error messages. |
| Dashboard | Sidebar with the user's name, email and avatar, Compose button, Scheduled and Sent tabs with live counts. Search with debouncing, star emails, auto-refresh every 10 seconds. |
| Compose | From dropdown (multiple senders), recipient chips, CSV/text upload with a count of detected addresses, subject, delay, hourly limit, rich text editor, Send and Send Later with presets. |
| Email detail | Sender, recipient, status, time, formatted body and a link to the delivered email on Ethereal. |
| UX | Loading states, empty states and error messages on every screen. Reusable components and typed API responses. |

---

## Architecture

```mermaid
flowchart LR
    FE[Next.js dashboard] -->|REST + session cookie| API[Express API]
    API --> PG[(PostgreSQL)]
    API -->|delayed jobs| RQ[(Redis + BullMQ)]
    API --> ES[(Elasticsearch)]
    RQ --> W[BullMQ worker]
    W --> PG
    W -->|SMTP| ETH[Ethereal]
    W -->|webhook| SL[Slack]
    W --> ES
```

The **API** and the **worker** are separate processes. The API answers quickly and only schedules; the worker does the slow work of sending. Each can be restarted or scaled on its own.

### How scheduling works

1. The frontend sends the campaign: sender, subject, body, recipients, optional start time, delay and hourly limit.
2. The API validates the input with Zod, removes duplicate recipients and sanitizes the HTML body.
3. Each email gets its time: `startAt + index * delay`.
4. The campaign and all its emails are saved to Postgres in **one transaction**.
5. One delayed job per email is added to BullMQ with `addBulk` in chunks of 500. The job ID is the email ID and the job data is only that ID.
6. When a job's delay runs out, the worker loads the email from Postgres, claims it, checks the rate limit, sends it over SMTP and marks it `SENT` with the message ID.

### How persistence on restart is handled

- **Redis** runs with `appendonly yes`, so delayed jobs survive a Redis restart, and `noeviction`, so Redis never silently deletes jobs when memory is full.
- **Jobs live in Redis, not in the worker's memory.** If the worker stops, jobs wait. When it comes back, any job that became due while it was down runs immediately.
- **Postgres is the source of truth.** On startup the worker runs a recovery check: every email still `SCHEDULED` in Postgres without a job in Redis gets a new job. Even a complete Redis wipe loses no emails.
- **No duplicates on restart:** a sent email is `SENT` in Postgres, so it is never re-queued, and the atomic claim rejects any stray duplicate job.

### How idempotency works

Two independent guards:

1. **BullMQ job ID = email ID.** Adding the same email twice is a no-op.
2. **Atomic claim in Postgres:** `UPDATE ... SET status = 'SENDING' WHERE id = ? AND status = 'SCHEDULED'`. Only one worker can win; any other sees zero rows changed and skips.

### How rate limiting and concurrency are implemented

- **Per-sender hourly limit.** Before sending, the worker runs a Lua script in Redis that increments `rate:{senderId}:{window}` and checks it against the limit in one atomic step. Because the counter lives in Redis, every worker and every instance shares it. The limit is `min(campaign hourly limit, MAX_EMAILS_PER_HOUR_PER_SENDER)`.
- **When the limit is hit**, the email is not failed. The worker computes its place in the next window from a second Redis counter (`spill:{senderId}:{window}`), so postponed emails keep their order and their delay gap. It updates `scheduledAt` in Postgres, calls `job.moveToDelayed(...)` on the same job and throws BullMQ's `DelayedError`.
- **Slack alert:** the first postponed email of a window claims `limit-alert:{senderId}:{window}` with `SET NX`, so exactly one alert goes out per sender per window, however many workers are running.
- **Delay between sends:** each campaign spaces its emails by its own delay. On top of that, a BullMQ limiter (`max: 1`, `duration: MIN_SEND_GAP_MS`) caps the whole queue at one send per gap. The limiter is stored in Redis, so it is shared by all workers.
- **Worker concurrency** is set with `WORKER_CONCURRENCY`. It is safe because of the atomic claim, the Redis counters and the shared limiter.

### Behaviour under load (1000+ emails at the same time)

- Scheduling 1000 emails is one Postgres transaction and two Redis round trips (`addBulk` in chunks of 500).
- If they would exceed the hourly limit, the first `limit` emails go out in the current window and the rest spill into the next windows automatically, in order, with their delay gap kept. With a limit of 100, 1000 emails spread over 10 windows.
- Nothing is dropped and nothing fails because of the limit.

---

## Getting started

### Prerequisites

- Node.js 20 or newer
- Docker Desktop
- A Google Cloud project (for login)
- A Slack workspace and app, plus [ngrok](https://ngrok.com) (for Slack OAuth on localhost)

### 1. Clone and start the infrastructure

```bash
git clone https://github.com/agarwalnishi/email-scheduler.git
cd email-scheduler
docker compose up -d
docker ps
```

This starts Postgres (5432), Redis (6379) and Elasticsearch (9200).

On Windows, if Elasticsearch exits, run this in PowerShell and start it again:

```powershell
wsl -d docker-desktop sysctl -w vm.max_map_count=262144
```

### 2. Backend setup

```bash
cd backend
npm install
cp .env.example .env
npx prisma migrate dev
```

Fill in `.env` (see the table below), then start the API and the worker in two terminals:

```bash
npm run dev      # API on http://localhost:4000
npm run worker   # BullMQ worker
```

### 3. Ethereal Email

No setup needed. When a user logs in for the first time, the backend creates **two Ethereal test mailboxes** for them with `nodemailer.createTestAccount()` and stores them as senders. Ethereal accepts emails over SMTP but never delivers them; each sent email has a preview link, shown on the email detail page.

### 4. Google login

1. In Google Cloud Console, create a project and configure the OAuth consent screen (External, add yourself as a test user).
2. Create an OAuth client of type **Web application** with the redirect URI `http://localhost:4000/api/auth/google/callback`.
3. Put the client ID and secret in `backend/.env`.

### 5. Slack alerts

Slack only redirects to `https://` URLs, so expose the API with ngrok:

```bash
ngrok http 4000 --url https://YOUR-DOMAIN.ngrok-free.app
```

1. Create a Slack app at [api.slack.com/apps](https://api.slack.com/apps) and turn on **Incoming Webhooks**.
2. Under **OAuth & Permissions**, add the redirect URL `https://YOUR-DOMAIN.ngrok-free.app/api/slack/callback`.
3. Put the client ID, secret and redirect URI in `backend/.env` and restart the API.
4. In the dashboard, open the user menu and click **Connect Slack**.

### 6. Frontend

```bash
cd ../frontend
npm install
cp .env.example .env.local
npm run dev      # http://localhost:3000
```

### Environment variables

**Backend (`backend/.env`)**

| Variable | Example | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://app:app@localhost:5432/scheduler` | Postgres connection |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection |
| `ELASTICSEARCH_URL` | `http://localhost:9200` | Elasticsearch connection |
| `PORT` | `4000` | API port |
| `WORKER_CONCURRENCY` | `5` | Jobs a worker processes in parallel |
| `MIN_SEND_GAP_MS` | `1000` | Minimum gap between any two sends (global) |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | `200` | Hard ceiling per sender per window |
| `RATE_LIMIT_WINDOW_MS` | `3600000` | Length of a rate-limit window. Set `60000` to demo windows quickly. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | | Google OAuth client |
| `GOOGLE_REDIRECT_URI` | `http://localhost:4000/api/auth/google/callback` | Google callback |
| `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` | | Slack app credentials |
| `SLACK_REDIRECT_URI` | `https://YOUR-DOMAIN.ngrok-free.app/api/slack/callback` | Slack callback |
| `FRONTEND_URL` | `http://localhost:3000` | Where to send users after login, and the allowed CORS origin |
| `JWT_SECRET` | a long random string | Signs session cookies and OAuth state |

**Frontend (`frontend/.env.local`)**

| Variable | Example | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend address |

### Useful scripts (backend)

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the API with auto-reload |
| `npm run worker` | Start the BullMQ worker with auto-reload |
| `npm run reindex` | Rebuild the Elasticsearch index from Postgres |
| `npm run seed` | Create a dev user and sender (used by the scripts in `src/scripts`) |

---

## API reference

All routes except `/health` and `/api/auth/*` require the session cookie.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `GET` | `/api/auth/google` | Start Google login |
| `GET` | `/api/auth/google/callback` | Google callback, sets the session cookie |
| `GET` | `/api/auth/me` | Current user |
| `POST` | `/api/auth/logout` | Clear the session |
| `GET` | `/api/senders` | The user's senders |
| `POST` | `/api/campaigns` | Schedule a campaign |
| `GET` | `/api/emails?tab=scheduled\|sent&page=&pageSize=` | Paginated email list |
| `GET` | `/api/emails/search?q=&tab=` | Elasticsearch search |
| `GET` | `/api/emails/counts` | Counts for the sidebar |
| `GET` | `/api/emails/:id` | One email |
| `PATCH` | `/api/emails/:id/star` | Star or unstar |
| `GET` | `/api/slack/connect` | Start Slack OAuth |
| `GET` | `/api/slack/callback` | Slack callback |
| `GET` | `/api/slack/status` | Whether Slack is connected |
| `DELETE` | `/api/slack` | Disconnect Slack |
| `GET` | `/admin/queues` | Bull Board dashboard |

Example:

```bash
curl -X POST http://localhost:4000/api/campaigns \
  -b "session=YOUR_SESSION_COOKIE" \
  -H "Content-Type: application/json" \
  -d '{"senderId":"...","subject":"Hello","body":"<p>Hi!</p>","recipients":["a@example.com","b@example.com"],"delaySeconds":2,"hourlyLimit":100}'
```

---

## Project structure

```
email-scheduler/
├── docker-compose.yml        Postgres, Redis, Elasticsearch
├── backend/
│   ├── prisma/schema.prisma  Users, senders, campaigns, emails, Slack integrations
│   └── src/
│       ├── index.ts          Express app, routes, Bull Board
│       ├── worker.ts         BullMQ worker
│       ├── recovery.ts       Startup reconciliation between Postgres and Redis
│       ├── queue/            Queue definition
│       ├── services/         Campaign scheduling logic
│       ├── routes/           auth, campaigns, emails, senders, slack
│       ├── validation/       Zod schemas
│       ├── lib/              prisma, redis, mailer, rate limiter, search, slack, auth
│       └── scripts/          Dev utilities (seed, reindex, manual tests)
└── frontend/
    └── src/
        ├── app/              login, dashboard, compose, emails/[id]
        ├── components/       Sidebar, EmailRow, RecipientInput, RichTextEditor, ...
        ├── components/ui/    Button, Spinner, EmptyState
        ├── hooks/            useCurrentUser
        ├── lib/              API client, formatting, email parsing
        └── types/            API response types
```

---

## Trying the key behaviours

- **Restart:** schedule a few emails a minute out, stop the worker with Ctrl+C, wait past their time, start it again. They send immediately.
- **Redis wipe:** with the worker stopped, schedule emails, run `docker exec email-scheduler-redis-1 redis-cli FLUSHALL`, then start the worker. The recovery check re-queues them from Postgres.
- **Rate limit:** set `RATE_LIMIT_WINDOW_MS=60000`, schedule 5 emails with an hourly limit of 2. Two send per minute, the rest move to the next minute in order, and Slack gets one alert per window.
- **Live queue:** open `/admin/queues` and watch jobs move from Delayed to Completed.

---

## Assumptions, shortcuts and trade-offs

- **At most once delivery.** If a worker crashes after the SMTP send but before marking the email `SENT`, the email stays `SENDING` and is not retried automatically, because retrying could send a duplicate. The startup check reports emails stuck in `SENDING` for more than 5 minutes so an operator can decide.
- **Global send gap.** The minimum gap between sends applies to the whole queue. A per-sender gap would need BullMQ Pro groups. Each campaign's own delay already spaces out a single sender's emails.
- **Rate-limit windows follow the clock** (for example 3:00 to 4:00), not a rolling 60 minutes. Simpler and predictable, at the cost of allowing up to two windows' worth of sends around a boundary.
- **Elasticsearch is secondary.** If it is down, scheduling and sending still work; search returns a clear error, and `npm run reindex` rebuilds the index from Postgres.
- **Dashboard updates by polling** every 10 seconds instead of WebSockets. Simpler, and fast enough for this use.
- **Sessions are stateless JWTs** valid for 7 days. Logout clears the cookie but a stolen token stays valid until it expires; a session table would allow revocation.
- **Login is Google only.** The design shows email and password fields, but only Google login is implemented, so those fields are left out rather than shown without working.
- **Not implemented from the design:** attachments, archive and delete. They are not part of the core requirements.
- **Ethereal senders** are created automatically per user instead of being configured, so the project runs without any real mailbox.
- **Slack on localhost needs ngrok**, because Slack only accepts `https://` redirect URLs.