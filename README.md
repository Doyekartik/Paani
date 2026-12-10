# Paani

A private, iPhone-first hydration journal for Kartik’s 2,200 ml jug. One tap records a fill, a finished jug, or a separate glass. The midnight check-in can reconcile the whole day. The journal works offline after its first signed-in visit.

## Deploy from GitHub to Vercel

1. Push the contents of this directory to a **private GitHub repository**. The repository root should contain `package.json`, `vercel.json`, `api/` and `public/`. If you downloaded the ZIP, extract it first. The ZIP contains the complete source tree.
2. In Vercel choose **Add New → Project**, import the repository, select the **Other** framework preset and leave the root directory at `.`. Use Node **24.x**. The checked-in configuration installs dependencies with `npm ci`, builds with `npm run build` and serves `dist/` plus the Node functions in `api/`.
3. Add the production variables below. You can deploy once with just the journal password and connect reminders afterward. Redeploy whenever environment variables change.
4. Open the stable production domain on the iPhone in Safari, enter the journal password, then tap **Share → Add to Home Screen**. Choose **Open as Web App** if offered. Launch Paani from that icon, unlock it if prompted, then tap **Reminders → Enable reminders → Allow**. Web Push requires iOS 16.4 or later.
5. Tap **Send a test notification**. Lock the iPhone and check Notification Centre. In Upstash QStash, confirm one active schedule whose destination ends in `/api/push/dispatch`. The first successful subscription creates it automatically.

### Production variables

| Variable | Value |
| --- | --- |
| `PAANI_PASSWORD` | A unique owner password of 20 or more characters. Generate and save it in a password manager. This unlocks the journal on each device. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Connect an Upstash Redis database to the Vercel project through Marketplace. Use its read/write REST credentials. A dedicated database keeps the journal’s keys separate. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` also work. |
| `QSTASH_URL`, `QSTASH_TOKEN` | Copy the regional endpoint and token from the Upstash QStash console into Vercel. |
| `APP_ORIGIN` | Optional custom production origin, for example `https://water.example.com`. Defaults to `https://` plus Vercel’s `VERCEL_PROJECT_PRODUCTION_URL`. Set it explicitly if automatic system environment variables are disabled. Install the app from this same domain. |

Upstash stores the push signing key, subscriptions, and a small per-device reminder snapshot. Paani generates its signing key on first use. QStash calls the production function with a scoped credential. The personal journal password stays server-side. The scheduler must be able to reach the production endpoint. The app itself protects the journal and API. An additional team-wide Vercel login or firewall challenge in front of production can block scheduled requests.

QStash handles all eight daily checks on Vercel Hobby as well as paid plans. The schedule uses India time, checks at 08:00, 10:00, 12:00, 14:00, 16:00, 18:00 and 20:00, and asks about the previous day at 00:00. Daytime checks skip devices at goal and devices with a drink logged in the last hour. The server deduplicates checks by device and time slot. iOS Focus, connectivity and notification settings affect delivery. [QStash schedules](https://upstash.com/docs/qstash/features/schedules) · [Redis on Vercel](https://upstash.com/docs/redis/howto/vercelintegration) · [iPhone Web Push](https://webkit.org/blog/13878/)

### Git commands for the ZIP

From inside the extracted folder, with an empty private GitHub repository already created:

```sh
git init -b main
git add .
git commit -m "Add Paani hydration journal"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

If using the prepared workspace checkout, it already has a local commit on `main`. Only add your GitHub remote and push. Production credentials belong in Vercel project settings. For local use place them in the ignored `.env.local`.

## Everyday use

- **Fill my jug** sets the level to 2,200 ml. Intake increases when you record drinking.
- **Finished jug** logs the remaining water. Under **Update level**, enter what remains after drinking, top up a partly full jug, or select **Finished and refilled** to log both actions together.
- **200 ml** and **300 ml** count separate glasses. **Custom** supports any measured amount and lets you choose a pour from the jug.
- **Check-in** combines the opening jug level, full fills, top-ups, and remaining water with your other drinks. Yesterday’s remaining water carries into today. Use **History** to review earlier entries.
- **Undo** reverses the latest action. Tap **Daily goal** to change the starting 3,000 ml drinks target. The in-app guide links to the underlying water-intake and creatine research.
- **Journal backup** saves a JSON file through the iOS share sheet or a download. Restoring previews the new entries and goal, merges entries by ID and retains this device’s notification settings.

## Moving from the original Sites app

Use one stable production origin. Each origin or installation has its own device storage and Web Push subscription. Existing Sites history does not automatically appear on Vercel. Keep the old installation as a reference. For a day already in progress, record your fills, separate glasses and remaining level in the new app’s check-in. After the new test notification arrives, turn reminders off in the old app to avoid duplicate nudges. Back up the new journal before clearing Safari data, changing domains or replacing your iPhone.

If you rotate the journal password, unlock the app again and turn reminders off and on to update QStash’s dispatch credential. Changing the production domain creates a different schedule. Remove the obsolete destination from QStash once you have tested its replacement. If a subscription expires, reopen Reminders to reconnect.

## Run locally

```sh
npm ci
npm test
npm run dev
```

Open the loopback URL printed in the terminal. The dev command builds the offline assets before starting a local HTTP server. With no `PAANI_PASSWORD` it opens a local preview. Copy `.env.example` to `.env.local` and set a password to exercise the real sign-in screen. Use the production Home Screen installation for notification delivery. Local preview and Vercel preview deployments are for journal testing.

`npm test` covers jug accounting across midnight, check-ins, backup validation, sign-in, scheduling and dispatch retry behavior. The GitHub Actions workflow runs the tests and production build on pushes and pull requests. The ZIP includes source and the lockfile. Dependencies and generated assets are recreated during installation and build.
