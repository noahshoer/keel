#!/usr/bin/env bash
# Runs scripts/sim-checks/font-sizes.js at each of iOS's 12 text sizes, smallest
# first (Dynamic Type, docs/superpowers/plans/2026-11-13-dynamic-type.md), with a
# screenshot of Today, the task view, the add card and Settings at each. Puts
# everything in diag-logs/<stamp>-dynamic-type/<size>/ and sets the size back to
# the default at the end. Simulator only; Keel must already be installed.
#
#   scripts/sim-dynamic-type.sh <udid>
set -euo pipefail
cd "$(dirname "$0")/.."
udid=$1
sizes=(extra-small small medium large extra-large extra-extra-large extra-extra-extra-large
  accessibility-medium accessibility-large accessibility-extra-large accessibility-extra-extra-large
  accessibility-extra-extra-extra-large)
out="diag-logs/$(date +%Y%m%d-%H%M%S)-dynamic-type"
mkdir -p "$out"
trap 'xcrun simctl ui "$udid" content_size large' EXIT
for size in "${sizes[@]}"; do
  xcrun simctl ui "$udid" content_size "$size"
  run=$(scripts/sim-check.sh "$udid" scripts/sim-checks/font-sizes.js today@6 view@9 card@12 settings@17 end@19 | sed -n 1p)
  dir=$(dirname "$run")
  mv "$dir" "$out/$size"
  grep -o '\[check\] .*' "$out/$size/diag.log" > "$out/$size/checks.txt" || true
  printf '%-40s %s\n' "$size" "$(grep -E '\] (root|badge|check|text-size) ' "$out/$size/checks.txt" | sed 's/\[check\] //' | tr '\n' ' ')"
done
echo "$out"
