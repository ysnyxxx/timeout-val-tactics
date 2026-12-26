#!/usr/bin/env bash
# Turns the AI coach on or off in the live app. ON COSTS MONEY for each plan: see docs/deploy.md.
# Run it in Google Cloud Shell: bash deploy/ai-coach.sh PROJECT_ID [on|off]
set -euo pipefail

PROJECT_ID="${1:?Usage: bash deploy/ai-coach.sh PROJECT_ID [on|off]}"
SWITCH="${2:-on}"
REGION="asia-southeast1"
SERVICE="timeout"
APP_ACCOUNT="serviceAccount:timeout-app@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud() { command gcloud --project "$PROJECT_ID" --quiet "$@"; }

case "$SWITCH" in
  on)
    gcloud services enable aiplatform.googleapis.com
    gcloud projects add-iam-policy-binding "$PROJECT_ID" \
      --member "$APP_ACCOUNT" --role roles/aiplatform.user --condition None >/dev/null
    gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "COACH_PROJECT=${PROJECT_ID}"
    echo "The AI coach is on. Google can take a few minutes to let the app use it."
    ;;
  off)
    gcloud run services update "$SERVICE" --region "$REGION" --remove-env-vars COACH_PROJECT
    gcloud projects remove-iam-policy-binding "$PROJECT_ID" \
      --member "$APP_ACCOUNT" --role roles/aiplatform.user --condition None >/dev/null
    echo "The AI coach is off."
    ;;
  *)
    echo "Use on or off." >&2
    exit 1
    ;;
esac
