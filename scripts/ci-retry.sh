#!/usr/bin/env bash
# Re-runs a failed CI run when its only failures are jobs GitHub never gave a
# runner. A hosted job that waits about 15 minutes without one is cancelled by
# GitHub ("The job was not acquired by Runner of type hosted even after
# multiple attempts"), which turns the run red although nothing was checked.
# That happens to the iOS job when macOS arm64 runners are short. The CI's
# iOS job takes the Intel runner on a re-run (see ci.yml), so the retry
# doesn't wait for the same queue.
#
# Usage: scripts/ci-retry.sh <run id> [--dry-run]
# Needs GH_TOKEN with actions: write, and GITHUB_REPOSITORY (owner/name).
# Called by .github/workflows/ci-retry.yml.
set -euo pipefail

run_id=${1:?run id}
dry_run=${2:-}
repo=${GITHUB_REPOSITORY:?owner/name}
# Attempts in all, counting the first.
max_attempts=3

run=$(gh api "repos/$repo/actions/runs/$run_id")
attempt=$(jq -r .run_attempt <<<"$run")
conclusion=$(jq -r .conclusion <<<"$run")
workflow_id=$(jq -r .workflow_id <<<"$run")
branch=$(jq -r .head_branch <<<"$run")
event=$(jq -r .event <<<"$run")

if [[ $conclusion != failure ]]; then
  echo "Run $run_id ended '$conclusion', not failure: nothing to do."
  exit 0
fi

# The jobs of this attempt that didn't pass. A job that never had a runner
# was cancelled before any step ran, so it has no runner and no steps.
jobs=$(gh api "repos/$repo/actions/runs/$run_id/attempts/$attempt/jobs?per_page=100")
bad=$(jq '[.jobs[] | select(.conclusion != "success" and .conclusion != "skipped")]' <<<"$jobs")
starved=$(jq '[.[] | select(.conclusion == "cancelled" and (.runner_name // "") == "" and (.steps | length) == 0)]' <<<"$bad")
jq -r '.[] | "  not passed: \(.name) (\(.conclusion), runner \(if (.runner_name // "") == "" then "none" else .runner_name end), \(.steps | length) steps)"' <<<"$bad"

if [[ $(jq length <<<"$bad") -eq 0 ]]; then
  echo "No failed jobs in attempt $attempt: nothing to do."
  exit 0
fi
if [[ $(jq length <<<"$bad") -ne $(jq length <<<"$starved") ]]; then
  echo "A job failed on a runner: a real failure, not re-running."
  exit 0
fi
if ((attempt >= max_attempts)); then
  echo "::warning::Attempt $attempt of run $run_id still got no runner; giving up after $max_attempts attempts."
  exit 0
fi

# A re-run joins CI's concurrency group, so re-running an older commit would
# cancel the run of a newer one. Only the newest run for this branch and event.
latest=$(gh api -X GET "repos/$repo/actions/workflows/$workflow_id/runs" \
  -f branch="$branch" -f event="$event" -f per_page=1 --jq '.workflow_runs[0].id')
if [[ $latest != "$run_id" ]]; then
  echo "Run $latest is newer for $event on '$branch': not re-running $run_id."
  exit 0
fi

names=$(jq -r 'map(.name) | join(", ")' <<<"$starved")
if [[ $dry_run == --dry-run ]]; then
  echo "Would re-run attempt $attempt's failed jobs of run $run_id ($names)."
  exit 0
fi
echo "No runner for: $names. Re-running the failed jobs of run $run_id (attempt $((attempt + 1)))."
gh api -X POST "repos/$repo/actions/runs/$run_id/rerun-failed-jobs" >/dev/null
