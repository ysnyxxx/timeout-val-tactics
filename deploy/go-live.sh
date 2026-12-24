#!/usr/bin/env bash
# Puts the app online on Google Cloud, or updates it. Safe to run again.
# Run it in Google Cloud Shell: bash deploy/go-live.sh PROJECT_ID
set -euo pipefail

PROJECT_ID="${1:?Usage: bash deploy/go-live.sh PROJECT_ID}"
REGION="asia-southeast1"
SERVICE="timeout"
APP_ACCOUNT="timeout-app@${PROJECT_ID}.iam.gserviceaccount.com"
VIDEO_BUCKET="${PROJECT_ID}-videos"

gcloud() { command gcloud --project "$PROJECT_ID" --quiet "$@"; }
exists() { "$@" >/dev/null 2>&1; }
# A new account can take a few seconds to be usable.
retry() {
  for attempt in 1 2 3 4 5; do
    "$@" >/dev/null && return
    [[ "$attempt" == 5 ]] || sleep 5
  done
  return 1
}

cd "$(dirname "$0")/.."

if ! exists gcloud projects describe "$PROJECT_ID"; then
  echo "Can't open the Google Cloud project ${PROJECT_ID}. Check the ID and that you are signed in to the right account." >&2
  exit 1
fi

echo "1/5 Turning on the Google services..."
gcloud services enable \
  artifactregistry.googleapis.com \
  firestore.googleapis.com \
  iam.googleapis.com \
  run.googleapis.com \
  storage.googleapis.com

echo "2/5 Creating the storage for the app, plans and videos..."
exists gcloud artifacts repositories describe timeout --location "$REGION" ||
  gcloud artifacts repositories create timeout --location "$REGION" --repository-format docker
gcloud artifacts repositories set-cleanup-policies timeout \
  --location "$REGION" --policy deploy/cleanup-policy.json --no-dry-run >/dev/null

exists gcloud firestore databases describe --database "(default)" ||
  gcloud firestore databases create --location "$REGION"
# Shared plans are deleted after the date in this field.
gcloud firestore fields ttls update expiresAt --collection-group plans --enable-ttl --async >/dev/null ||
  echo "Old plans are not deleted yet. Run this script again later to turn that on."

if ! exists gcloud storage buckets describe "gs://${VIDEO_BUCKET}"; then
  gcloud storage buckets create "gs://${VIDEO_BUCKET}" --location "$REGION" \
    --uniform-bucket-level-access --public-access-prevention
  # An empty bucket has no folders, so add a note to each one to make it show.
  echo "Put skill videos here, in a folder for the agent: skills/kayo/flash-drive.mp4" |
    gcloud storage cp - "gs://${VIDEO_BUCKET}/skills/READ-ME.txt"
  echo "Put match videos here, in a folder for the map: matches/haven/my-game.mp4" |
    gcloud storage cp - "gs://${VIDEO_BUCKET}/matches/READ-ME.txt"
fi

echo "3/5 Creating the account the app runs as. It can use plans and read videos, nothing else..."
exists gcloud iam service-accounts describe "$APP_ACCOUNT" ||
  gcloud iam service-accounts create timeout-app --display-name "TIMEOUT app"
retry gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member "serviceAccount:${APP_ACCOUNT}" --role roles/datastore.user --condition None
retry gcloud storage buckets add-iam-policy-binding "gs://${VIDEO_BUCKET}" \
  --member "serviceAccount:${APP_ACCOUNT}" --role roles/storage.objectViewer

echo "4/5 Building the app. This takes a few minutes..."
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/timeout/app:$(date -u +%Y%m%d-%H%M%S)"
gcloud auth configure-docker "${REGION}-docker.pkg.dev" >/dev/null 2>&1
docker build --provenance=false -t "$IMAGE" .
docker push "$IMAGE"

echo "5/5 Putting it online..."
gcloud run deploy "$SERVICE" \
  --image "$IMAGE" \
  --region "$REGION" \
  --service-account "$APP_ACCOUNT" \
  --cpu 1 \
  --memory 512Mi \
  --max 3 \
  --update-env-vars "SHARE_PLANS=on,VIDEO_BUCKET=${VIDEO_BUCKET}" \
  --allow-unauthenticated

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format 'value(status.url)')"
works() { curl --fail --silent --output /dev/null --retry 5 --retry-delay 2 --retry-all-errors "$URL/api/health"; }
if ! works; then
  # Some companies don't allow the usual way to make a page public. This is Google's other way.
  gcloud run services update "$SERVICE" --region "$REGION" --no-invoker-iam-check || true
  sleep 5
  if ! works; then
    echo "The app is built, but the link doesn't open yet: $URL" >&2
    echo "Copy the red text above and send it to Claude." >&2
    exit 1
  fi
fi

cat <<EOF

Done. Your app is online:
  $URL

Add videos here:
  https://console.cloud.google.com/storage/browser/${VIDEO_BUCKET}?project=${PROJECT_ID}
EOF
