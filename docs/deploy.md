# Put the app online

The app runs on Google Cloud Run in Singapore. Each merge to `main` updates it.

## Set up once

You need a Google Cloud project with billing on, and admin access to the GitHub repository.

1. Open [Cloud Shell](https://shell.cloud.google.com).
2. Run this with your own project ID:

   ```sh
   git clone https://github.com/ysnyxxx/timeout-val-tactics
   cd timeout-val-tactics
   bash deploy/setup-gcp.sh YOUR_PROJECT_ID
   ```

3. In GitHub, open **Settings > Secrets and variables > Actions > Variables**. Add the two values the script prints.
4. Open **Actions**, pick the latest run on `main` and choose **Re-run all jobs**. The web address shows on the run page.

No Google key is saved in GitHub. Only the `main` branch of this repository can deploy.

## Cost

The app sleeps when nobody uses it, and never runs more than 3 copies. Small demo traffic should fit the [free limits](https://cloud.google.com/run/pricing). Set a budget alert in Google Cloud too. It warns you, but it does not stop spending.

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

Then open http://localhost:8080.
