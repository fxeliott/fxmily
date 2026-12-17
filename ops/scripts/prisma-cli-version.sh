#!/usr/bin/env bash
# Print the exact Prisma CLI version the host migration must install
# (B2 / P14): the version pnpm RESOLVED for apps/web in the lockfile, so the
# production migration runs the same CLI as `pnpm exec prisma` in CI (ci.yml)
# and as the image build. Not the package.json range: its floor can be older
# than anything a chain has ever played. The `build-and-push` job of
# .github/workflows/deploy.yml runs it on pnpm-lock.yaml and passes the result
# to ops/scripts/deploy-on-host.sh (which used to install `prisma@7`).
#
# Format read: pnpm lockfile v9 (`lockfileVersion: '9.0'`), only this block:
#   importers:
#     apps/web:
#       dependencies | devDependencies | optionalDependencies:
#         prisma:
#           specifier: ^7.8.0
#           version: 7.8.2(typescript@5.9.3)
# The peer suffix in parentheses is dropped; what remains must be x.y.z.
# Anything else (another lockfile version, no entry, two entries, link:, a
# pre-release, a tag) exits 1, so the deploy stops before anything is built.
#
# Usage: prisma-cli-version.sh <path to pnpm-lock.yaml>
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage: prisma-cli-version.sh <path to pnpm-lock.yaml>" >&2
  exit 2
fi
LOCK="$1"
if [ ! -f "$LOCK" ]; then
  echo "prisma-cli-version: $LOCK not found" >&2
  exit 1
fi
# grep reads the whole stream (no -q): with -q it stops at the first match and the writer of a megabytes-long lockfile
# gets SIGPIPE, which pipefail turns into a refusal of the real lockfile (rehearsal).
if ! tr -d '\r' <"$LOCK" | grep -E "^lockfileVersion: '?9\.[0-9]+'? *$" >/dev/null; then
  echo "prisma-cli-version: $LOCK is not a pnpm v9 lockfile (lockfileVersion: '9.x' expected)" >&2
  exit 1
fi

# Keys may be quoted ('apps/web':); the quote is passed in, not escaped inside.
versions="$(tr -d '\r' <"$LOCK" | awk -v q="'" '
  BEGIN {
    app_re = "^  " q "?apps/web" q "?: *$"
    sec_re = "^    (dependencies|devDependencies|optionalDependencies): *$"
    pkg_re = "^      " q "?prisma" q "?: *$"
  }
  /^[^ ]/ { imp = ($0 ~ /^importers: *$/); app = 0; sec = 0; pkg = 0; next }
  !imp { next }
  /^  [^ ]/ { app = ($0 ~ app_re); sec = 0; pkg = 0; next }
  !app { next }
  /^    [^ ]/ { sec = ($0 ~ sec_re); pkg = 0; next }
  !sec { next }
  /^      [^ ]/ { pkg = ($0 ~ pkg_re); next }
  pkg && /^        version:/ { v = $0; sub(/^        version: */, "", v); sub(/ *$/, "", v); print v }
')"
count="$(printf '%s' "$versions" | grep -c '' || true)"
if [ "$count" != 1 ]; then
  echo "prisma-cli-version: expected exactly one resolved \"prisma\" for apps/web in $LOCK, found $count" >&2
  exit 1
fi

v="$(printf '%s' "$versions" | tr -d "'\"")"
v="${v%%(*}"
if ! [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "prisma-cli-version: apps/web resolves prisma to \"$versions\", not x.y.z; the migration CLI must be reproducible" >&2
  exit 1
fi
printf '%s\n' "$v"
