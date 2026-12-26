#!/usr/bin/env bash
# Turns the AI coach on or off in the live app. A free AI (Groq) goes first.
# Gemini is the backup and COSTS MONEY for each plan: see docs/deploy.md.
# Run it in Google Cloud Shell: bash deploy/ai-coach.sh PROJECT_ID [on|off]
set -euo pipefail

PROJECT_ID="${1:?Usage: bash deploy/ai-coach.sh PROJECT_ID [on|off]}"
SWITCH="${2:-on}"
REGION="asia-southeast1"
SERVICE="timeout"
SECRET="timeout-groq-key"
APP_ACCOUNT="serviceAccount:timeout-app@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud() { command gcloud --project "$PROJECT_ID" --quiet "$@"; }

case "$SWITCH" in
  on)
    echo "Paste your free Groq key, then press Enter. It stays hidden."
    echo "Leave it empty to keep the key from last time, or to use only paid Gemini."
    read -rsp "Key: " KEY
    echo
    KEY="${KEY//[[:space:]]/}"
    if [[ -n "$KEY" && "$KEY" != gsk_* ]]; then
      echo "That is not a Groq key. It starts with gsk_. Nothing was changed." >&2
      exit 1
    fi

    echo "Turning on the Google services..."
    gcloud services enable aiplatform.googleapis.com secretmanager.googleapis.com
    if [[ -n "$KEY" ]]; then
      gcloud secrets describe "$SECRET" >/dev/null 2>&1 ||
        gcloud secrets create "$SECRET" --replication-policy automatic
      printf '%s' "$KEY" | gcloud secrets versions add "$SECRET" --data-file -
      gcloud secrets add-iam-policy-binding "$SECRET" \
        --member "$APP_ACCOUNT" --role roles/secretmanager.secretAccessor >/dev/null
    fi
    gcloud projects add-iam-policy-binding "$PROJECT_ID" \
      --member "$APP_ACCOUNT" --role roles/aiplatform.user --condition None >/dev/null

    settings=(--update-env-vars "COACH_PROJECT=${PROJECT_ID}")
    if gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
      settings+=(--update-secrets "GROQ_API_KEY=${SECRET}:latest")
      echo "The free AI goes first, and Gemini is the backup."
    else
      echo "There is no Groq key, so every plan uses paid Gemini."
    fi
    gcloud run services update "$SERVICE" --region "$REGION" "${settings[@]}"
    echo "The AI coach is on. Google can take a few minutes to let the app use Gemini."
    ;;
  off)
    gcloud run services update "$SERVICE" --region "$REGION" \
      --remove-env-vars COACH_PROJECT --remove-secrets GROQ_API_KEY
    gcloud projects remove-iam-policy-binding "$PROJECT_ID" \
      --member "$APP_ACCOUNT" --role roles/aiplatform.user --condition None >/dev/null
    echo "The AI coach is off."
    ;;
  *)
    echo "Use on or off." >&2
    exit 1
    ;;
esac
