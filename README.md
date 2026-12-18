# EngageLoop

**Social Media Engagement Agent · Hack With Hyderabad 4.0 · AI edition v5**

EngageLoop helps creators plan a post, design its cover and decide when to publish. It compares results they enter for the same brand, platform and content type. Creators can review the evidence behind a suggestion and save a brief for their next post.

[Live demo](https://engageloop-hwh4-memory-agent.splendidvole128.chatgpt.site/) — **Restricted access: ChatGPT sign-in required.** The hosted workspace also uses an EngageLoop account. You can run the application locally without hosted access.

![EngageLoop Studio showing an Instagram Reel brief and three cover previews for a fictional Hyderabad street food campaign](docs/EngageLoop-Dashboard.jpg)

*Studio uses a fictional Bandiwalla campaign in this screenshot.*

## Run locally

Use Node.js 24 with npm. From the repository root, run these commands.

```sh
npm test
npm start
```

Open [localhost:8000](http://localhost:8000), choose **Create account**, and register a local test account. Log in with its username and password. Use test details and a unique password. Stop the server with Ctrl+C.

The local server uses Node.js built-ins and SQLite. The Vercel API uses the `pg` package to connect to PostgreSQL. The start and test commands build the worker and static page automatically. The local database, generated worker and generated static page are ignored by Git.

## Deploy to Vercel

The Vercel deployment uses a PostgreSQL database for accounts, feedback and saved workspaces. Create a PostgreSQL database (for example, on Neon), then add its pooled connection string as the `DATABASE_URL` environment variable in the Vercel project settings. Keep the connection string private. The app creates its tables on the first API request.

Import this repository into Vercel, select **Other** as the framework preset, and use Node.js 24.x. `vercel.json` sets the build command and static output directory. Redeploy after adding `DATABASE_URL`. The first visitor can create an account; Vercel does not provide the hosted-site identity used by the original worker deployment.

## Try the workflow

1. **Studio** — Set a platform, content type and goal. Write a brief, choose a cover style or upload a photo, then select **Generate strategy**.
2. **Performance** — Enter the date, local time, reach and any measured views or comments for previous posts. Compare posts measured over the same period. Switch metrics on the heatmap to see how their strongest observed windows differ.
3. **History** — Reopen a saved strategy, copy its text or reuse the brief.

In Studio, scroll to **When to post** and select **Explore sample data**. Choose a metric, filter by time of day and select an hour to see the average, range, post count and contributing posts. These fictional records stay separate from saved results. The comparison requires at least two time slots with three measured posts each.

Results are entered manually. Suggested test windows for an empty history are starting points. EngageLoop does not publish to social networks or guarantee future engagement.

## Optional Hindsight connection

The application runs without a service key. It uses built-in templates and recorded results when disconnected. In **Settings → Hindsight AI**, enter a dedicated test bank ID and scoped key to connect for the current session. Reloading clears the session connection.

The server implements bank verification and three Hindsight requests.

- **Retain** sends post details, reach and feedback for unsynced records, including existing entries when you connect.
- **Recall** retrieves relevant records for the current brief.
- **Reflect** requests a strategy, hook, outline and caption using the brief, recalled evidence and selected results.

Use fictional or anonymized records. Connecting sends data to an external service. Posting-time calculations run in the application. The local tests do not call a live Hindsight bank.

The hosted worker supports optional `HINDSIGHT_API_KEY` and `HINDSIGHT_BANK_ID` bindings. The Vercel API uses the Settings connection unless these variables are also configured in Vercel. The local launcher uses the Settings connection and does not read a .env file. Keep real secrets out of Git.

## Source and verification

Based on published AI build 5, commit `2568b08b00d54c2d924b139667a834bc779419fb`. The repository regenerates the worker and static page with `npm run build`. Test accounts use temporary credentials. See `src/` for the interface and request handler, `drizzle/` for schema migrations and `tests.mjs` for the test suite.
