#!/usr/bin/env bash
# Deployment ids from Vercel's REST API, for the release workflow's rollback.
#   scripts/vercel-ids.sh live https://moxie-nu.vercel.app      → the deployment the domain serves
#   scripts/vercel-ids.sh deployment https://moxie-abc.vercel.app → that deployment's id
# Needs VERCEL_TOKEN, and VERCEL_ORG_ID for a team. Prints the id, or fails: never prints an empty
# or "null" id, so a comparison can't pass by accident.
set -euo pipefail

kind=${1:?live or deployment}
host=${2:?a URL or hostname}
host=${host#https://}
host=${host%%/*}

team=""
case "${VERCEL_ORG_ID:-}" in team_*) team="teamId=$VERCEL_ORG_ID" ;; esac

case "$kind" in
  live) path="/v4/aliases/$host"; field=".deploymentId" ;;
  deployment) path="/v13/deployments/$host"; field=".id" ;;
  *) echo "unknown kind: $kind" >&2; exit 2 ;;
esac

response=$(curl -fsS -H "Authorization: Bearer $VERCEL_TOKEN" "https://api.vercel.com$path?$team")
id=$(jq -r "$field // empty" <<< "$response")
if [ -z "$id" ]; then
  echo "Vercel returned no $field for $host" >&2
  exit 1
fi
echo "$id"
