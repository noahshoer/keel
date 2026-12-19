#!/usr/bin/env bash
# Exports the "Keel roadmap" GitHub project board (noahshoer, project 2) as
# JSON for the Keel roadmap page in Claude: every item that isn't archived,
# with its status, priority, area, size, labels and link. Nothing is guessed:
# the fields are copied as they are on the board.
#
#   scripts/roadmap.sh            # write roadmap/board.json and copy it
#   scripts/roadmap.sh --stdout   # print the JSON only
#
# Then open the roadmap page, press "Update from GitHub" and paste (or drop
# roadmap/board.json on it). Needs the GitHub CLI signed in with the project
# scope once: gh auth refresh -s read:project
set -euo pipefail

OWNER=noahshoer
NUMBER=2
OUT="$(cd "$(dirname "$0")/.." && pwd)/roadmap"

stdout=0
for a in "$@"; do
  case "$a" in
    --stdout) stdout=1 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "roadmap: unknown argument $a" >&2; exit 2 ;;
  esac
done

command -v gh >/dev/null || { echo "roadmap: needs the GitHub CLI (gh)" >&2; exit 1; }

# One page per call; --paginate fills $endCursor until hasNextPage is false.
QUERY='query($endCursor: String) {
  user(login: "'"$OWNER"'") {
    projectV2(number: '"$NUMBER"') {
      items(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          isArchived
          type
          fieldValues(first: 30) {
            nodes {
              ... on ProjectV2ItemFieldSingleSelectValue {
                name
                field { ... on ProjectV2FieldCommon { name } }
              }
            }
          }
          content {
            ... on Issue { number title url state labels(first: 20) { nodes { name } } }
            ... on PullRequest { number title url state labels(first: 20) { nodes { name } } }
            ... on DraftIssue { title }
          }
        }
      }
    }
  }
}'

# Lives in scripts/roadmap.jq so it can be tested without GitHub.
JQ="$(cat "$(dirname "$0")/roadmap.jq")"

if ! items="$(gh api graphql --paginate -f query="$QUERY" --jq "$JQ" 2>&1)"; then
  echo "$items" >&2
  if grep -qi 'scope' <<<"$items"; then
    echo "roadmap: give gh the project scope once: gh auth refresh -s read:project" >&2
  fi
  exit 1
fi

count="$(grep -c . <<<"$items" || true)"
json="{\"source\":\"https://github.com/users/$OWNER/projects/$NUMBER\",\"generated\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"items\":[$(paste -sd, - <<<"$items")]}"

if [ "$stdout" = 1 ]; then
  printf '%s\n' "$json"
  exit 0
fi

mkdir -p "$OUT"
printf '%s\n' "$json" >"$OUT/board.json"
copied=""
if command -v pbcopy >/dev/null; then
  printf '%s' "$json" | pbcopy && copied=" and copied it"
elif command -v clip.exe >/dev/null; then
  printf '%s' "$json" | clip.exe && copied=" and copied it"
fi
echo "roadmap: wrote $count items to roadmap/board.json$copied."
echo "Paste it into the roadmap page's \"Update from GitHub\"."
