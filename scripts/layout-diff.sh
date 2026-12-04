#!/usr/bin/env bash
# Compares two layout snapshots (the `[check] box …` lines that
# scripts/sim-checks/layout-snapshot.js writes) and prints every element whose
# box, font size or line height differs by more than 0.5px, or that is only in
# one of them. Exits 1 if anything differs.
#
#   scripts/layout-diff.sh <before.log> <after.log>
set -euo pipefail
before=$1; after=$2
extract() { grep -o '\[check\] box .*' "$1" | sed 's/^\[check\] box //'; }
python3 -I - <(extract "$before") <(extract "$after") <<'EOF'
import re, sys

def load(path):
    rows = {}
    for line in open(path):
        screen, key, box, *rest = line.split()
        rows[(screen, key)] = ([float(v) for v in box.split(",")], " ".join(rest))
    return rows

a, b = load(sys.argv[1]), load(sys.argv[2])
num = lambda s: [float(x) for x in re.findall(r"[\d.]+", s)]
bad = 0
for k in sorted(set(a) | set(b)):
    if k not in a or k not in b:
        print(f"{'only before' if k in a else 'only after '}: {k[0]} {k[1]}"); bad += 1; continue
    (ba, fa), (bb, fb) = a[k], b[k]
    if any(abs(x - y) > 0.5 for x, y in zip(ba, bb)) or len(num(fa)) != len(num(fb)) or any(
        abs(x - y) > 0.5 for x, y in zip(num(fa), num(fb))
    ):
        print(f"differs: {k[0]} {k[1]}\n  before {ba} {fa}\n  after  {bb} {fb}"); bad += 1
print(f"layout-diff: {len(a)} before, {len(b)} after, {bad} differences")
sys.exit(1 if bad else 0)
EOF
