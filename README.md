# Hack Wrapped 2026

Enter a public Devpost username to generate a 2026 year in review. The wrap plots each dated project in an interactive constellation, then walks through the stats and highlights. Share a saved wrap with its link, or download a social card or story poster.

## Run locally

Use Node 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
```

Vite serves the same request handler used by the Netlify function. It runs the SQL migrations against PGlite and stores the database in `.local/postgres`. Devpost is fetched live. AI is enabled by default. Set `AI_ENABLED=false` to use deterministic copy for new wraps without calling the Gateway. The app also uses deterministic copy when either Gateway environment variable is missing. The test suite uses saved public-page fixtures and an in-memory PGlite database.

## HTTP API

| Request | Result |
| --- | --- |
| `POST /api/wrap` with `{"username":"Xuefeng-Zhu"}` | Wrap ID, saved copy, and `aiStatus` (`pending` or `ready`) |
| `GET /api/wrap/:id` | Profile, 2026 projects, coverage, stats, saved copy, `aiStatus`, and the updated view count |
| `POST /api/wrap/:id/copy` | `{ ai, aiStatus }` with `ready` for saved Gateway copy, `fallback` if generation failed or is disabled, or HTTP `202` with `pending` during an existing call |
| `GET /api/wrap/:id/og.png` | 1200 × 630 PNG |
| `GET /api/wrap/:id/poster.png` | 1080 × 1920 PNG |

A scrape already in progress returns `409`. Requests past either quota return `429`. Both include `Retry-After`. The Satori layout lives in `src/server/images/template.tsx` and resvg WASM renders it with bundled fonts. PNG cache validators change when Gateway copy is saved.

## Pipeline

- The scraper follows Devpost profile pagination and scans up to 40 unique software pages in batches of four, with spaced request starts. It reads public submission history and, when time permits, linked hackathon schedules. When the scan runs out of time, coverage lists the projects and histories it could not finish.
- Project timing uses an explicit submission timestamp first, followed by publication activity, creation, and finally a known past hackathon deadline. Public standalone projects use their publication or creation date. The wrap reports how many dates are estimated. Months and Monday-start weeks use the calendar day shown by Devpost. The 2025 comparison uses the same scan and date rules.
- A fresh wrap is served from its normalized username for 24 hours. After that the scraper checks for changes. An identical content hash reuses its wrap ID and saved copy. Changed data creates a shareable snapshot.
- A per-username lease prevents duplicate scrapes across function instances, and each IP can start up to five scrape attempts in a rolling hour. Set `RATE_LIMIT_IP_SALT` on the function to key the stored IP digests, and keep it consistent across instances.
- The copy endpoint reserves one Gateway call per wrap ID in a short database transaction. Up to 30 calls can start globally in a rolling day. Failed calls count, and the wrap retains its fallback copy and the failure type, status, and elapsed time.
- `GET /api/wrap/:id` increments an atomic view counter. PNG requests leave the counter alone. Older wrap IDs retain their original data after a refresh.

## Netlify integration

- **Functions.** The v2 default export takes a Web `Request` and Netlify `Context`, uses `context.ip`, and returns a Web `Response`. The exported `config.path` maps the API routes. [Netlify Functions API](https://docs.netlify.com/build/functions/api/)
- **Database.** `@netlify/database` uses `getDatabase()` with Netlify’s injected `NETLIFY_DB_URL`. The adapter uses `pool.query()` and `pool.connect()` for parameterized SQL and transactions. The SQL migration lives under `netlify/database/migrations`. [Netlify Database API](https://docs.netlify.com/build/data-and-storage/netlify-database/api/) · [Migrations](https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/)
- **AI Gateway.** The OpenAI SDK uses Netlify’s SDK-ready `OPENAI_BASE_URL` and `OPENAI_API_KEY`. It calls `chat.completions.parse()` with `gpt-6-luna` (override with `AI_MODEL`), `zodResponseFormat()`, a 20-second timeout, and SDK retries disabled. The app validates the output and keeps the superlatives whose slugs match a listed project. Gateway errors, refusals, and invalid output leave the deterministic copy in place. [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/) · [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat)

Network blocks or markup changes can interrupt live generation. The 40-project cap can undercount either year on large portfolios. The quotas bound generation attempts, while Function time, database use, AI tokens, and traffic draw from the shared credit balance. [Netlify credit usage](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)

## First hosted draft

On December 7, 2026, `netlify deploy --no-build` uploaded one draft to `hack-wrapped` in the `netlify-hacker` team. The site ID is `3bad73f9-4378-4ecd-bf32-6a8af13ddf32`. [Draft URL](https://6b16d1a9dce4026a6283318c--hack-wrapped.netlify.app/) · [Deploy log](https://app.netlify.com/projects/hack-wrapped/deploys/6b16d1a9dce4026a6283318c)

The offline Netlify build failed in database setup, and the networked Netlify build received HTTP 403 from the extensions service. `npm run build` produced `dist/`, and the CLI bundled the function during upload. The upload included the SQL migration in Netlify's migration artifact directory.

Netlify Database provisioned successfully. The manual draft did not get a database branch automatically, so the database API created a branch keyed by the draft's deploy ID. The `20261207083000_create_wraps` SQL ran in a transaction on that branch. A direct query verified all six tables and the generation gate row. The hosted function's connection to that branch still needs verification.

The draft requires a Netlify team login. An anonymous request returned HTTP 401 before the app loaded, so the hosted wrap, cache, image endpoints, and screenshots are pending. The local test suite passed all 13 tests, including cache behavior and both PNG dimensions.

The team and site have AI features enabled, and Netlify lists `gpt-6-luna` as supported. Netlify documents a published production deploy as a prerequisite for AI Gateway activation on a new site. This site has only the draft. The hosted function's `ai.source` is unverified. [Netlify AI Gateway overview](https://docs.netlify.com/build/ai-gateway/overview/)

## Draft test (Dec 7)

Built `57a5b5a` and verified both migrations on the draft database, including `20261207184000_add_ai_copy_attempts`. The initial draft returned HTTP 500 for wrap generation. A replacement draft with an explicit draft database connection still returned HTTP 500 for Xuefeng-Zhu in 0.317 s. [Replacement draft](https://6b170163e43b0121a81dd900--hack-wrapped.netlify.app/)

The single copy request used the saved Xuefeng-Zhu wrap from the draft branch and returned HTTP 500 in 0.227 s. Both draft databases retained `fallback` with no recorded AI attempt or error. The saved wrap and both PNG endpoints also returned HTTP 500, so there are no draft screenshots. Netlify denied access to the function logs.

Site SSO was restored for all contexts, and an anonymous request returned HTTP 401. Netlify continued to report account SSO as off after the restore attempts. The published deploy ID stayed the same. All 24 local tests passed.

## Third prod deploy (Dec 7)

Published `e1554d0` in one production deploy. All 24 tests passed, the build succeeded, and Netlify applied `20261207184000_add_ai_copy_attempts` to the production database. [Deploy log](https://app.netlify.com/projects/hack-wrapped/deploys/6b170602240df2af9231dcf4)

The Xuefeng-Zhu wrap POST reused the saved wrap in 2.877 s with `aiStatus: pending`. The saved wrap had no recorded copy attempt and was eligible. The single copy POST returned fallback in 4.117 s and recorded `Error` with no HTTP status after 3.763 s. Both PNG downloads and the mobile results capture succeeded.

Site SSO was restored for all contexts, and anonymous production access returned HTTP 401. Netlify still reported account SSO as off after the restore attempts.
