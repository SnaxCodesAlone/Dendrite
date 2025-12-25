# Deploying DENDRITE to Cloudflare Pages

The app is a Next.js 14 App Router project whose API routes and dynamic
pages all run on the **Edge Runtime** (see `export const runtime = "edge"` in
`src/app/api/**` and the `/app/[code]` + `/join/[code]` layouts). That makes
it deployable on Cloudflare Pages via
[`@cloudflare/next-on-pages`](https://github.com/cloudflare/next-on-pages),
which compiles the app into a single `_worker.js` service bundle.

## What's already in the repo

| File | Purpose |
| --- | --- |
| `next.config.mjs` | `experimental.appDirInWorker` (required by next-on-pages); the standalone `output` mode is opt-in via an env flag and off by default — the Pages build uses the default output |
| `wrangler.toml` | Pages project name `dendrite`, compatibility date `2024-12-01`, `nodejs_compat` flag, and the build output directory |
| `package.json` scripts | `build:pages` = `next build && next-on-pages` · `preview:pages` = local worker preview on port 8788 |

## Option A — Cloudflare dashboard (Git integration)

1. Push this repo to GitHub or GitLab.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages tab →
   Connect to Git**, pick the repo and production branch.
3. In **Build settings**:
   - **Framework preset:** Next.js
   - **Build command:** `npx @cloudflare/next-on-pages@1`
   - **Build output directory:** leave **empty** — next-on-pages emits its
     static bundle itself, and the checked-in `wrangler.toml` already
     points `pages_build_output_dir` at it.
4. In **Environment variables**, add `NODE_VERSION = 20` (Next 14 needs
   Node ≥ 18; Cloudflare's default is 18).
5. **Save and Deploy.** First build takes a few minutes.
6. Verify compatibility settings (the checked-in `wrangler.toml` supplies
   them, but confirm under **Settings → Functions**): compatibility date
   `2024-12-01` and flag `nodejs_compat` for both *Production* and
   *Preview*. The SSE stream route will 500 with
   "Code 1003 worker crashed" style errors if `nodejs_compat` is missing.

## Option B — Wrangler CLI (no Git hookup)

```bash
bun install
bun run build:pages                                  # next build + next-on-pages
bunx wrangler pages deploy --project-name dendrite
```

The first `pages deploy` creates the `dendrite` project in your account and
prints the `*.pages.dev` URL. Subsequent deploys update it.

## Local preview (edge, before deploying)

```bash
bun run build:pages
bun run preview:pages        # → http://localhost:8788
```

This serves the real worker bundle with `nodejs_compat`, so it's the
closest thing to production outside Cloudflare's network.

## Edge & in-memory state — read this before you demo

**All API state lives in memory, per isolate.** `src/lib/store.ts` keeps
sessions in a module-level `Map` on `globalThis`. On Cloudflare Pages each
edge isolate has its own copy of that Map, and Cloudflare shards requests
across isolates freely. In practice:

- **The demo room (`DEN-4721`) keeps working sharded.** It re-seeds
  deterministically on first access to any isolate (`getSession` creates it
  on demand), and the seeded cohort replays with fixed timing, so every
  dashboard visitor sees the same room come alive regardless of which
  isolate serves them.
- **Teacher-created rooms are single-instance.** A room created via
  `POST /api/scan` exists only on the isolate that handled the create. If
  the teacher's dashboard SSE connection or a student's join lands on a
  different isolate, that room won't be found there. Occasional flakiness
  (room "disappearing", joins 404ing) is expected under load — it's a
  property of the in-memory store, not a bug in the routes.
- **SSE subscribers** likewise only see events from the isolate the stream
  is connected to.

This is fine for the demo deployment. If you want teacher rooms to be
reliable in production, the upgrade path is:

1. **Durable Objects** (recommended) — one DO per room code owns the
   session state and fan-out; the API routes become thin DO stubs. This
   preserves the SSE event stream exactly.
2. **Workers KV** — simpler but eventually consistent (~60s propagation);
   good enough for room *metadata*, not for live event fan-out.

## Known caveats

- `@cloudflare/next-on-pages@1.13.16` declares a peer range of
  `next >=14.3.0`; this repo pins `14.2.25`. The Pages build was verified
  green with 14.2.25 locally (`build:pages`, `tsc --noEmit`, 74/74 tests),
  but bumping Next to ≥14.3 when convenient removes the warning.
- The worker bundle (`_worker.js`) is ~2.2 MB — comfortably under the
  Pages gzip limit.

## Preview rooms

The seeded demo room (`DEN-4721`) replays the same 28-student cohort on
every cold start, so a fresh preview URL always has a full scan to explore.
Rooms a teacher creates live in the worker isolate's memory — on the
free tier an isolate can restart between requests, which is fine for the
demo replay and for single-session classroom use (one isolate = one
teacher's console), but long-lived multi-room hosting needs the Durable
Objects route above.
