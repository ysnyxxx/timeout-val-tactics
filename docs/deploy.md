# Put the app online

The app runs on Google Cloud Run in Singapore. Shared plans are kept in Firestore, and videos in Cloud Storage.

## Go live

You need a Google Cloud project with billing on.

1. Open [Cloud Shell](https://shell.cloud.google.com). If it asks, click **Authorize**.
2. Paste this, with your own project ID at the end:

   ```sh
   git clone https://github.com/ysnyxxx/timeout-val-tactics && cd timeout-val-tactics && bash deploy/go-live.sh YOUR_PROJECT_ID
   ```

3. Wait a few minutes. The last lines show the app link.

If it stops with an error, fix that and run it again. It carries on from there.

## Update by itself

Run this once in Cloud Shell:

```sh
cd ~/timeout-val-tactics && git pull && bash deploy/auto-deploy.sh YOUR_PROJECT_ID
```

After that, each push to `main` tests the code and updates the live app. If a test fails, the live app stays as it is. See each update under [Actions](https://github.com/ysnyxxx/timeout-val-tactics/actions). No Google key is saved in GitHub, and no other branch can update the app.

To use another branch, run the script again with its name at the end, and change `main` in `.github/workflows/ci.yml`. For another Google project, change the project values in that file too.

## Update by hand

```sh
cd ~/timeout-val-tactics && git switch main && git pull && bash deploy/go-live.sh YOUR_PROJECT_ID
```

## Add videos

Open the videos link the script shows, then drag your files in. Use `.mp4` or `.webm`.

| Video | Where to put it | Where it shows |
| --- | --- | --- |
| How to use a skill | `skills/kayo/flash-drive.mp4` | On that skill |
| Your own match | `matches/haven/my-game.mp4` | On that map |

- The folder is the agent or map name. The file name starts with the skill name. Add more after it for more videos, like `flash-drive-2.mp4`.
- New videos show after about a minute, when you reload the app.
- Anyone with the app link can watch them. Only add videos you made or may share. For pro matches, link to the official video instead.

## Shared plans

**Share this plan** makes a link to one map and side. Anyone with the link can see it. Google deletes it after 90 days.

## AI coach

This is off until you turn it on. A free AI writes the plans, and paid Gemini steps in only when the free one can't answer.

1. Update the live app first.
2. Make a free key at [Groq](https://console.groq.com/keys). It needs no card. Then turn on **Zero Data Retention** in its [data settings](https://console.groq.com/settings/data-controls).
3. Run this in Cloud Shell, and paste the key when it asks. The key goes into Google Secret Manager. Never put it in a chat or in this repository.

```sh
cd ~/timeout-val-tactics && git switch main && git pull && bash deploy/ai-coach.sh YOUR_PROJECT_ID on
```

A button **Write my plan** then shows in **Sandbox > Lost matches > Coach**. To turn it off, run the same line with `off` at the end.

- **Free:** `gpt-oss-120b` on Groq. The [free limits](https://console.groq.com/docs/rate-limits) are small, about 100 plans a day or less. Keep Groq on its free plan. [Groq may not train](https://console.groq.com/docs/legal/services-agreement) on what we send.
- **Paid backup:** Gemini 3.8 Flash on Google Cloud. One plan should cost about 1 US cent, and about 2 from 1 January 2027, by [Google's prices](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing).
- **Limits:** 10 new plans an hour for one address, and 100 a day for each copy of the app. With 3 copies that is 300 a day at most, or about $7 a day if all were paid. The same match is asked once while the app stays awake.
- Gemini's own free plan is not used, because [Google may learn from what it gets there](https://ai.google.dev/gemini-api/terms). The hackathon's data licence does not allow that.
- Google's free trial credit may not pay for Gemini. Check [the free trial rules](https://docs.cloud.google.com/free/docs/free-cloud-features).

## Cost

The app sleeps when nobody uses it, and never runs more than 3 copies. Small demo traffic should fit the [free limits](https://cloud.google.com/run/pricing). Videos cost a little for the space they take and each time they play. The app stops sending videos for a day after 20 GB from one copy. Set a budget alert in Google Cloud too. It warns you, but it does not stop spending.

For judging, keep one copy awake so the first visit is fast. This costs roughly $10 or more a month:

```sh
gcloud run services update timeout --region asia-southeast1 --min 1
```

Use `--min 0` when judging ends.

## Undo a bad update

```sh
gcloud run revisions list --service timeout --region asia-southeast1
gcloud run services update-traffic timeout --region asia-southeast1 --to-revisions REVISION_NAME=100
```

Later updates stay hidden until you send traffic back to the newest one:

```sh
gcloud run services update-traffic timeout --region asia-southeast1 --to-latest
```

## Try it on your computer

```sh
docker build -t timeout .
docker run --rm -p 8080:8080 timeout
```

Then open http://localhost:8080. Plan links and videos only work on Google Cloud.
