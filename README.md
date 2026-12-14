# Hack Wrapped 2026

Live: https://hack-wrapped.netlify.app · Built for Netlify Unwrapped 2026, Week 2 (year in review), on Netlify Functions, Netlify Database and AI Gateway.

Enter a public Devpost username to generate a 2026 year in review. The wrap plots each dated project in an interactive constellation, then walks through the stats and highlights. Share a saved wrap with its link, or download a social card or story poster.

## Screenshots

![Your 2026 Sky: a constellation of every Devpost project, with an AI-written archetype](design/screens/readme-landing-desktop.png)

![Results page for @Xuefeng-Zhu: 27 projects across 15 hackathons](design/screens/readme-results-desktop.png)

| Share card (OG image) | On mobile |
| --- | --- |
| <img src="design/screens/readme-share-card.png" alt="1200x630 share card" width="560"> | <img src="design/screens/readme-results-mobile.png" alt="Results on a phone" width="240"> |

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

## Deploying

`npm run build`, then `netlify deploy --no-build --prod`. Netlify provisions the database and runs the migrations under `netlify/database/migrations` on deploy. AI Gateway becomes available after the site's first production deploy.

## License

MIT
