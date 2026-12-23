#!/usr/bin/env bash
# One-time Google Cloud setup. Safe to run again.
# Usage: deploy/setup-gcp.sh PROJECT_ID [GITHUB_OWNER/REPO]
set -euo pipefail

PROJECT_ID="${1:?Usage: deploy/setup-gcp.sh PROJECT_ID [GITHUB_OWNER/REPO]}"
GITHUB_REPO="${2:-ysnyxxx/timeout-val-tactics}"
REGION="asia-southeast1"
SERVICE="timeout"
POOL="github"
PROVIDER="github-main"
APP_ACCOUNT="timeout-app@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud() { command gcloud --project "$PROJECT_ID" --quiet "$@"; }
exists() { "$@" >/dev/null 2>&1; }

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format 'value(projectNumber)')"

echo "Turning on the Google services..."
gcloud services enable \
  artifactregistry.googleapis.com \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  run.googleapis.com \
  sts.googleapis.com

echo "Creating the image store..."
exists gcloud artifacts repositories describe timeout --location "$REGION" ||
  gcloud artifacts repositories create timeout --location "$REGION" --repository-format docker
gcloud artifacts repositories set-cleanup-policies timeout \
  --location "$REGION" --policy "$(dirname "$0")/cleanup-policy.json" --no-dry-run

echo "Creating the account the app runs as. It has no access to anything else..."
exists gcloud iam service-accounts describe "$APP_ACCOUNT" ||
  gcloud iam service-accounts create timeout-app --display-name "TIMEOUT app"

echo "Letting the main branch of ${GITHUB_REPO} deploy, without a key..."
exists gcloud iam workload-identity-pools describe "$POOL" --location global ||
  gcloud iam workload-identity-pools create "$POOL" --location global
exists gcloud iam workload-identity-pools providers describe "$PROVIDER" \
  --location global --workload-identity-pool "$POOL" ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
    --location global \
    --workload-identity-pool "$POOL" \
    --issuer-uri "https://token.actions.githubusercontent.com" \
    --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition "assertion.repository == '${GITHUB_REPO}' && assertion.ref == 'refs/heads/main'"

DEPLOYER="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/attribute.repository/${GITHUB_REPO}"

# A new account can take a few seconds to be usable.
for attempt in 1 2 3 4 5; do
  if gcloud iam service-accounts add-iam-policy-binding "$APP_ACCOUNT" \
    --member "$DEPLOYER" --role roles/iam.serviceAccountUser >/dev/null; then
    break
  fi
  [[ "$attempt" == 5 ]] && exit 1
  sleep 5
done
gcloud artifacts repositories add-iam-policy-binding timeout --location "$REGION" \
  --member "$DEPLOYER" --role roles/artifactregistry.writer >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member "$DEPLOYER" --role roles/run.developer --condition None >/dev/null

echo "Creating the public web address with Google's sample page..."
exists gcloud run services describe "$SERVICE" --region "$REGION" ||
  gcloud run deploy "$SERVICE" \
    --image us-docker.pkg.dev/cloudrun/container/hello \
    --region "$REGION" \
    --service-account "$APP_ACCOUNT" \
    --max 3 \
    --allow-unauthenticated

cat <<EOF

Done. The address is:
  $(gcloud run services describe "$SERVICE" --region "$REGION" --format 'value(status.url)')

In GitHub, open Settings > Secrets and variables > Actions > Variables.
Add these two repository variables:
  GCP_PROJECT_ID                  ${PROJECT_ID}
  GCP_WORKLOAD_IDENTITY_PROVIDER  projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVIDER}
EOF
