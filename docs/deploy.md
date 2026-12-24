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
