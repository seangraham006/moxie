#!/usr/bin/env bash
# Vercel's REST API, for the release workflow's rollback. (The CLI's inspect gave no ids and its
# rollback couldn't find the team, so the workflow uses this.)
#   scripts/vercel-api.sh live https://moxie-nu.vercel.app        → id of the deployment it serves
#   scripts/vercel-api.sh deployment https://moxie-abc.vercel.app → that deployment's id
#   scripts/vercel-api.sh promote dpl_…    → make that deployment the live one
#   scripts/vercel-api.sh rollback dpl_…   → roll the live site back to that deployment
# Needs VERCEL_TOKEN and VERCEL_PROJECT_ID, and VERCEL_ORG_ID for a team. Ids are never printed
# empty or "null", so a comparison can't pass by accident.
set -euo pipefail

action=${1:?live, deployment, promote or rollback}
target=${2:?a URL, hostname or deployment id}

team=""
case "${VERCEL_ORG_ID:-}" in team_*) team="teamId=$VERCEL_ORG_ID" ;; esac

api() {
  curl -fsS -X "$1" -H "Authorization: Bearer $VERCEL_TOKEN" "https://api.vercel.com$2?$team"
}

host=${target#https://}
host=${host%%/*}
case "$action" in
  live) id=$(api GET "/v4/aliases/$host" | jq -r '.deploymentId // empty') ;;
  deployment) id=$(api GET "/v13/deployments/$host" | jq -r '.id // empty') ;;
  promote) api POST "/v10/projects/$VERCEL_PROJECT_ID/promote/$target" > /dev/null; exit 0 ;;
  rollback) api POST "/v9/projects/$VERCEL_PROJECT_ID/rollback/$target" > /dev/null; exit 0 ;;
  *) echo "unknown action: $action" >&2; exit 2 ;;
esac
if [ -z "$id" ]; then
  echo "Vercel returned no id for $host" >&2
  exit 1
fi
echo "$id"
