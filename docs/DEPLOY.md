# Deploying DENDRITE to Cloudflare Workers

The app is a Next.js 14 App Router project whose API routes and dynamic
pages all run on the **Edge Runtime** (see `export const runtime = "edge"`
in `src/app/api/**` and the `/app/[code]` + `/join/[code]` layouts).
Cloudflare's build pipeline (Workers Builds) clones the repo, runs
`bun install`, and then executes exactly one deploy command — the default
`npx wrangler deploy` — with **no separate build step**. Everything the
deploy needs therefore lives in `wrangler.toml`:

| Piece | What it does |
| --- | --- |
| `[build]` | wrangler itself runs the [`@cloudflare/next-on-pages`](https://github.com/cloudflare/next-on-pages) adapter, then `scripts/bundle-worker.mjs` |
| `main` | `.vercel/output/worker.js` — the single-file worker the bundle step emits |
| `[assets]` | `.vercel/output/static` — the adapter's static output, served straight off the edge (`env.ASSETS`) |
| compatibility | `2024-12-01` + `nodejs_compat` (the SSE route needs it) |

## Why the bundle step exists

next-on-pages emits a directory-of-modules worker — `_worker.js/index.js`
plus `_worker.js/__next-on-pages-dist__/**` — whose route handlers, cache
adaptor and payload modules are resolved at **runtime** through computed
`import(...)` calls driven by a build manifest. Cloudflare *Pages* uploads
that tree as a module directory, but `wrangler deploy` (Workers) bundles a
single entrypoint with esbuild, which cannot follow computed imports — a
naive config silently ships a ~60 KB worker with no app inside it.

`scripts/bundle-worker.mjs` runs after the adapter and:

1. collects every module under `__next-on-pages-dist__/` into a **lazy
   loader registry** (esbuild can bundle literal dynamic imports),
2. rewrites the two computed import sites — the router's
   `import(item.entrypoint)` and the adapter's `doImport()` helper — to
   route through that registry,
3. marks `__dendriteStore` as a **shared global**: the adapter isolates
   each route's `globalThis` writes in per-route override maps (its fix
   for cross-route state pollution), which would otherwise keep the
   `/api/scan` create and the `/[code]` read paths in separate stores,
4. esbuild-bundles the patched entry into `.vercel/output/worker.js`
   (~3 MB, ~740 KB gzipped — inside the 3 MB free-tier limit),
5. removes `_worker.js/` from the static directory so the server bundle
   is never uploaded as a public asset.

Every shape it patches is asserted — if a future adapter version changes
the generated code, the build fails loudly instead of deploying a broken
worker (`src/test/deploy-config.test.ts` guards the config file itself).

## Option A — Cloudflare dashboard (Workers Builds)

1. Push this repo to GitHub.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Import a
   repository**, pick the repo and the production branch. It creates a
   Worker named `dendrite`.
3. Leave the deploy command at its default (`npx wrangler deploy`) and
   leave the build command empty — `wrangler.toml`'s `[build]` section
   runs the adapter inside the deploy.
4. **Save and Deploy.** First build takes a few minutes (a full
   `next build` + the adapter + the bundle step).

## Option B — Wrangler CLI

```bash
bun install
npx wrangler deploy          # build step + deploy in one command
```

## Local preview (edge, before deploying)

```bash
bun run build:worker   # next-on-pages + the single-file bundle step
bun run preview:worker # wrangler dev → http://127.0.0.1:8787
```

`wrangler dev` runs the real worker bundle on local workerd with
`nodejs_compat` and the assets binding — the same code path production
uses. (Note: `wrangler dev` also runs the `[build]` step on startup.)

## Serverless behavior — read this before you demo

**All room state lives in memory, per isolate.** `src/lib/store.ts` keeps
sessions in a `Map` on `globalThis`, shared across routes (the bundle step
pins that sharing). Cloudflare still shards requests across isolates
freely. In practice:

- **The demo room (`DEN-4721`) keeps working sharded.** It re-seeds
  deterministically on first access to any isolate, and its replay runs on
  a wall-clock timeline that any request can pump forward — see
  `pumpReplay()` in `src/lib/store.ts` and the notes below.
- **The timed replay is request-driven.** Serverless runtimes cancel
  timers the moment the request that scheduled them completes, so the
  seeded cohort streams in on a deterministic deadline ladder that every
  API read (and the open SSE stream, once a second) advances — an open
  console plays the replay live, exactly like a `setInterval` would on a
  long-lived server.
- **Teacher-created rooms are single-isolate.** A room created via
  `POST /api/scan` exists on the isolate that handled the create. The
  console and join paths **retry transient 404s** (isolate misses) a few
  times before declaring a room gone, which papers over most sharding
  flakes, but a guaranteed single-room view across isolates needs
  Durable Objects — one DO per room code owning the session state and
  fan-out is the upgrade path.

## Known caveats

- `@cloudflare/next-on-pages@1.13.16` declares a peer range of
  `next >=14.3.0`; this repo pins `14.2.25`. The worker build was verified
  green with 14.2.25 (`tsc --noEmit`, 136/136 tests, `wrangler dev` on
  workerd, dry-run deploy), but bumping Next to ≥14.3 when convenient
  removes the warning.
- The bundled worker is ~3.0 MB (~740 KB gzipped) — comfortably inside the
  workers free-tier script limit of 3 MB gzipped.
- `next dev` (the plain Node dev server) still serves the same API code —
  local development does not need workerd; `preview:worker` exists to
  verify the deployable bundle.

## The verification run

Everything below was exercised against the actual bundle on local workerd
(`bun run preview:worker`, same code path production uses):

- landing, `/app`, `/join` render; static chunks serve off the assets binding
- the demo room seeds and **streams the full 28-student cohort while the
  console watches** (22 students in the first 20s of an open stream, ~165
  pipeline events)
- a teacher room created via `POST /api/scan` is **readable from every route**
  (the isolation patch is load-bearing — without it the create and the
  read paths each had their own store)
- a live join runs the full eight-agent pipeline and lands on the console
  (feed, map, metrics)
- `wrangler deploy --dry-run`: 2,996 KiB upload, ~740 KiB gzipped — inside
  the free-tier limit

## Preview rooms

The seeded demo room (`DEN-4721`) replays the same 28-student cohort on
every cold start, so a fresh deployment always has a full scan to explore.
Rooms a teacher creates live in the worker isolate's memory — on the
free tier an isolate can restart between requests, which is fine for the
demo replay and for single-session classroom use, but long-lived
multi-room hosting needs the Durable Objects route above.
