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

Vite serves the same request handler used by the Netlify function. It runs the SQL migrations against PGlite and stores the database in `.local/postgres`. Devpost is fetched live. Without both Gateway environment variables, the API uses deterministic mock copy. The test suite uses saved public-page fixtures and an in-memory PGlite database.

## HTTP API

| Request | Result |
| --- | --- |
| `POST /api/wrap` with `{"username":"Xuefeng-Zhu"}` | `{"id":"…"}` |
| `GET /api/wrap/:id` | Profile, 2026 projects, coverage, stats, AI copy, and the updated view count |
| `GET /api/wrap/:id/og.png` | 1200 × 630 PNG |
| `GET /api/wrap/:id/poster.png` | 1080 × 1920 PNG |

A generation already in progress returns `409`. Requests past the generation quota return `429`. Both include `Retry-After`. The Satori layout lives in `src/server/images/template.tsx` and resvg WASM renders it with bundled fonts.

## Pipeline

- The scraper follows Devpost profile pagination and scans up to 40 unique software pages sequentially. It reads public submission history and, when needed and time permits, the linked hackathon schedule. Coverage identifies a cap, missing pages and histories, undated projects, and missing hackathon dates.
- Project timing uses an explicit submission timestamp first, followed by publication activity, creation, and finally a known past hackathon deadline. Public standalone projects use their publication or creation date. The wrap reports how many dates are estimated. Months and Monday-start weeks use the calendar day shown by Devpost. The 2025 comparison uses the same scan and date rules.
- A fresh wrap is served from its normalized username for 24 hours without a Devpost or Gateway call. After that the scraper checks for changes. An identical content hash reuses its wrap ID and copy. Changed data creates a shareable snapshot. Cached and in-progress requests bypass the generation quota.
- A short PostgreSQL transaction admits up to five new attempts per IP in a rolling hour and 100 globally in a rolling day. A per-username lease prevents duplicate work across function instances. Failed attempts count against quota. Set `RATE_LIMIT_IP_SALT` on the function to key the stored IP digests, and keep it consistent across instances.
- `GET /api/wrap/:id` increments an atomic view counter. PNG requests leave the counter alone. Older wrap IDs retain their original data after a refresh.

## Netlify integration

- **Functions.** The v2 default export takes a Web `Request` and Netlify `Context`, uses `context.ip`, and returns a Web `Response`. The exported `config.path` maps the four routes. [Netlify Functions API](https://docs.netlify.com/build/functions/api/)
- **Database.** `@netlify/database` uses `getDatabase()` with Netlify’s injected `NETLIFY_DB_URL`. The adapter uses `pool.query()` and `pool.connect()` for parameterized SQL and transactions. The SQL migration lives under `netlify/database/migrations`. [Netlify Database API](https://docs.netlify.com/build/data-and-storage/netlify-database/api/) · [Migrations](https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/)
- **AI Gateway.** The OpenAI SDK uses Netlify’s SDK-ready `OPENAI_BASE_URL` and `OPENAI_API_KEY`. It calls `chat.completions.parse()` with `gpt-4.1-mini`, `zodResponseFormat()`, and SDK retries disabled. The app validates the output and verifies that every requested project slug appears once. Gateway errors, refusals, and invalid output use deterministic copy. [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/) · [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat)

Network blocks or markup changes can interrupt live generation. The 40-project cap can undercount either year on large portfolios. The quotas bound generation attempts, while Function time, database use, AI tokens, and traffic draw from the shared credit balance. [Netlify credit usage](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)
