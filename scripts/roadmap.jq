# One compact JSON object per board item, from one page of the project's
# items (scripts/roadmap.sh). Keys are short because the page stores them:
# n number, t title, u link, k kind (issue / pull / draft), s status,
# p priority, a area, z size, l labels, c closed.
.data.user.projectV2.items.nodes[]
| select(.isArchived | not)
| (reduce (.fieldValues.nodes[] | select(.field.name? != null)) as $f
    ({}; .[$f.field.name] = $f.name)) as $v
| {
    n: (.content.number // null),
    t: (.content.title // ""),
    u: (.content.url // ""),
    k: (if .type == "PULL_REQUEST" then "pull"
        elif .type == "ISSUE" then "issue"
        else "draft" end),
    s: ($v.Status // "No status"),
    p: ($v.Priority // ""),
    a: ($v.Area // ""),
    z: ($v.Size // ""),
    l: [(.content.labels.nodes // [])[].name],
    c: ((.content.state // "OPEN") != "OPEN")
  }
| tojson
