# Repwise

A personal-training and coaching marketplace: discover trainers, buy video programs, chat, and book live 1:1 video sessions. Demo-grade, built on free tiers. See [PLAN.md](PLAN.md) for the full spec.

**Stack:** Next.js 16 (App Router, Cache Components) · Tailwind 4 + shadcn/ui · Neon Postgres + Drizzle · Neon Auth · Stream (chat + video) · ImageKit · Sentry · Vercel

## Local setup

```bash
pnpm install
neon login                   # once; opens the browser
neon env pull                # writes the Neon env vars into .env.local
# add NEON_AUTH_COOKIE_SECRET + ADMIN_EMAIL to .env.local (see .env.example)
pnpm db:migrate              # create tables (uses DATABASE_URL_UNPOOLED)
pnpm db:seed                 # demo data + 3 demo logins
pnpm stream:setup            # once: creates the private "repwise_session" call type
pnpm dev                     # http://localhost:3000
```

Stream keys: run `getstream env --target next` with the [Stream CLI](https://getstream.io/cli.sh) (on Windows, run it inside WSL), or copy them from the Stream dashboard into `NEXT_PUBLIC_STREAM_API_KEY` and `STREAM_API_SECRET`.

The project is linked to Neon through `.neon` and `neon.ts`. `neon deploy` provisions the services declared in `neon.ts` (Postgres, Auth, Object Storage, Functions, AI Gateway, Realtime) and pulls their env vars.

### Demo logins (after `pnpm db:seed`)

Password for all three: `Repwise#2026demo`

| Role | Email | Lands on |
|---|---|---|
| Admin | `admin@repwise.test` | `/admin/applications` |
| Member | `ali.raza@repwise.test` | `/app` |
| Coach | `hamza.sheikh@repwise.test` | `/trainer` |

New sign-ups go through `/onboarding`: members start training immediately; coaches submit an application that an admin approves before their dashboard unlocks and their profile goes public.

### What is real vs. demo data

- **Real (Neon Postgres + Neon Auth):** accounts, roles, onboarding, coach approval, coach profile, program and lesson editing (create a draft, edit details, add, rename, reorder and delete lessons, publish), public trainer/program pages, mock checkout (orders + enrollments), lesson progress, coach availability with optional Jummah and Ramadan breaks, live booking slots, booking + 24h cancellation with refund, reviews, member notifications, member and coach dashboards, earnings and clients.
- **Live (Neon Realtime):** the coach dashboard's "Earned this month" card and "Live sales" feed update the moment a sale or refund happens, with no refresh (`src/lib/realtime.ts`, renewed via `/api/live/sales`).
- **Chat (Stream Chat):** 1:1 conversations between a member and a coach, with reactions, quoted replies and threads. A member starts one with **Message** on a coach's profile (or **Ask coach** in a lesson). A coach starts one from **Clients**, but only with someone who has bought from them. Conversations are created on the server (`src/actions/conversations.ts`), and the Messages tab in the sidebar shows a live unread count.
- **Video (Stream Video):** each booking has its own private call, created on the server with only the coach and the member as members. The call type `repwise_session` lets only call members join. The room opens 10 minutes before the start and closes at the end. It has a lobby with camera and mic preview and device settings, and the browser asks for camera and mic only after **Set up camera & mic** is clicked (`src/app/call/[bookingId]`).
- **Stream tokens** are minted on the server at `/api/stream/token`, after the Neon Auth session check, and last 4 hours. Only an id, a display name and an avatar are sent to Stream.
- **Payments are simulated** (`src/lib/payments`): orders, fees and refunds are recorded, no money moves.
- **Images and video (ImageKit):** every image is served by ImageKit with automatic WebP/AVIF, compression and a responsive srcset. The database stores only file paths; each use picks its size in the URL (chat avatar `w-80,h-80,fo-face,r-max`, trainer card `w-400,h-500`, profile header `w-600,h-750`). Google sign-up photos render as-is. Everyone can set a profile photo from the account menu; coaches also upload one in onboarding and on their profile. Coaches upload program covers and lesson videos straight from the browser (`src/components/uploader.tsx`). Lesson videos are private files, played in the ImageKit Video Player with HLS, auto-generated subtitles and chapters, and seek-bar thumbnails. Lesson 1 is a free preview for anyone; other lessons play only for the owning coach and buyers. Every video URL is signed on the server for 1 hour after that check (`signLessonUrl` in `src/actions/media.ts`).
- **Prayer and Ramadan breaks:** a coach can block Friday 12:30–2:30 PM for Jummah, and during Ramadan block 3:30–6:00 AM (sehri) and 5:30–8:00 PM (iftar and Maghrib), in their own timezone. Ramadan dates are an approximate list in `src/lib/booking/slots.ts` (`RAMADAN_DATES`, through 2029) with a day of margin each side, since the real dates follow moon sighting.

### Tests

```bash
pnpm test                           # unit tests (slot engine, fees, cancel window)
npm run build && npm run test:e2e   # Playwright, uses your installed Edge
pnpm db:seed                        # reset demo data afterwards
```
### Sentry

The Sentry project is `nomweb/repwise`. `.env.local` holds `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (an org token used only to upload source maps at build time). Copy all four into Vercel.

What's on:
- **Errors** from the browser, Server Components, Route Handlers, Server Actions and the proxy, with readable stack traces (source maps upload during `next build` when `SENTRY_AUTH_TOKEN` is set).
- **Tracing:** every request locally, 20% in production. Stream calls show up as their own spans ("Stream: open 1:1 conversation", "Stream: open session call").
- **Logs:** structured logs at the key moments (purchases, bookings, cancellations, session calls, conversations), plus server `console.warn`/`console.error`.
- **Session Replay:** every session locally, 10% in production, and every session that hits an error. Masking is off: text, typed input and images are recorded as users see them (password fields are always masked by Sentry).
- Browser events go through `/monitoring` on our own domain, so ad blockers don't drop them.

To verify, sign in and open `/api/debug/sentry`. A test error appears in Sentry.

### Deploy to Vercel

1. Push this repo to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new) (sign up with GitHub).
3. Add every variable from `.env.local` under **Settings → Environment Variables**, with `NEXT_PUBLIC_APP_URL` set to the Vercel URL.
4. Add the Vercel URL to Neon Auth's trusted domains: `neon neon-auth domain add https://your-app.vercel.app` (localhost is already allowed).

Stream keys are needed for chat and video. ImageKit needs `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`, `IMAGEKIT_PUBLIC_KEY` and `IMAGEKIT_PRIVATE_KEY` (Dashboard → Developer options). On a new ImageKit account, run `pnpm imagekit:upload-images` once: it uploads `public/images/**` to the same paths, so the seed data's image paths work. It skips files that are already there.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Dev server (Turbopack) |
| `pnpm build` | Production build |
| `pnpm typecheck` / `pnpm lint` | TypeScript / ESLint |
| `pnpm db:generate` | Create a migration from `src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations to `DATABASE_URL` |
| `pnpm db:studio` | Browse the database |
| `pnpm db:seed` | Reset demo data and demo logins |
| `pnpm stream:setup` | Create the private Stream call type (once per Stream app; safe to re-run) |
| `npm run test:e2e` | End-to-end tests (needs a build) |

## Project layout

```
src/
  app/(site)/        public + signed-in pages with the site header
  app/auth/          sign-in / sign-up
  app/api/auth/      Neon Auth proxy route
  db/schema.ts       Drizzle schema (all tables)
  lib/dal.ts         session → user + profile (the only place that reads auth)
  lib/auth/          Neon Auth server/client
  lib/stream.ts      Stream server access: tokens, users, conversations, booking calls
  components/stream/ Stream provider, chat workspace, call room, theme
  proxy.ts           optimistic route protection
drizzle/             SQL migrations
```
