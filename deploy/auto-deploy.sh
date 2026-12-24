#!/usr/bin/env bash
# Lets GitHub update the live app after each push to one branch. Safe to run again.
# Run deploy/go-live.sh first, then: bash deploy/auto-deploy.sh PROJECT_ID [BRANCH] [GITHUB_OWNER/REPO]
set -euo pipefail

PROJECT_ID="${1:?Usage: bash deploy/auto-deploy.sh PROJECT_ID [BRANCH] [GITHUB_OWNER/REPO]}"
BRANCH="${2:-main}"
GITHUB_REPO="${3:-ysnyxxx/timeout-val-tactics}"
REGION="asia-southeast1"
SERVICE="timeout"
POOL="github"
PROVIDER="github-branch"
APP_ACCOUNT="timeout-app@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud() { command gcloud --project "$PROJECT_ID" --quiet "$@"; }
exists() { "$@" >/dev/null 2>&1; }

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format 'value(projectNumber)')"

if ! exists gcloud run services describe "$SERVICE" --region "$REGION"; then
  echo "The app is not online yet. Run this first: bash deploy/go-live.sh ${PROJECT_ID}" >&2
  exit 1
fi

echo "Turning on the Google services..."
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com

echo "Letting branch ${BRANCH} of ${GITHUB_REPO} deploy, without a key..."
exists gcloud iam workload-identity-pools describe "$POOL" --location global ||
  gcloud iam workload-identity-pools create "$POOL" --location global
CONDITION="assertion.repository == '${GITHUB_REPO}' && assertion.ref == 'refs/heads/${BRANCH}'"
if exists gcloud iam workload-identity-pools providers describe "$PROVIDER" \
  --location global --workload-identity-pool "$POOL"; then
  gcloud iam workload-identity-pools providers update-oidc "$PROVIDER" \
    --location global \
    --workload-identity-pool "$POOL" \
    --attribute-condition "$CONDITION"
else
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location global \
    --workload-identity-pool "$POOL" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition "$CONDITION"
fi

DEPLOYER="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository/${GITHUB_REPO}"

gcloud iam service-accounts add-iam-policy-binding "$APP_ACCOUNT" \
  --member "$DEPLOYER" --role roles/iam.serviceAccountUser >/dev/null
gcloud artifacts repositories add-iam-policy-binding timeout --location "$REGION" \
  --member "$DEPLOYER" --role roles/artifactregistry.writer >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member "$DEPLOYER" --role roles/run.developer --condition None >/dev/null

cat <<EOF

Done. Each push to ${BRANCH} now updates the live app.
.github/workflows/ci.yml must use this same branch and this provider:
  projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}
EOF
