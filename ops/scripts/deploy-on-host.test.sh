#!/usr/bin/env bash
# Bench for ops/scripts/deploy-on-host.sh (B2 / P14) and
# ops/scripts/prisma-cli-version.sh.
#
# It runs the SHIPPED script, never a retyped copy of its logic: docker, curl,
# sleep and sudo are fakes placed first on PATH that journal every call, and
# the assertions read that journal. What it proves:
#   - order: pull, prisma refresh, migrate, THEN `compose up`, THEN health
#   - a failed migration (or prisma refresh, or pull) exits 1 with NO
#     `compose up` and no rollback
#   - the migration CLI is the exact PRISMA_VERSION; a range is refused before
#     any docker call
#   - the health gate polls HEALTH_URL (default: the production URL) with
#     retries, and an unhealthy deploy re-ups the previous image and exits 1;
#     the fake `docker inspect` answers the image of the LAST `compose up`, so
#     a rollback target captured after the new image is served is the new one
#   - prisma-cli-version.sh prints the version pnpm RESOLVED for apps/web in
#     a pnpm v9 lockfile (fictive ones here; the real pnpm-lock.yaml is read
#     only when CI is set, i.e. in GitHub Actions)
# The mutation controls at the bottom edit a COPY of the shipped script, rerun
# this bench against it, and require one NAMED assertion to go red.
#
# Usage: bash ops/scripts/deploy-on-host.test.sh   (exit 0 = all green)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SELF="$HERE/$(basename "${BASH_SOURCE[0]}")"
TARGET="${DEPLOY_ON_HOST:-$HERE/deploy-on-host.sh}"
VERSION_SCRIPT="${PRISMA_CLI_VERSION:-$HERE/prisma-cli-version.sh}"
REPO_LOCK="$HERE/../../pnpm-lock.yaml"
NEW="ghcr.io/bench-owner/fxmily:new000000000"
PREV="sha256:prev000000000"
PROD_HEALTH="https://app.fxmilyapp.com/api/health"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ok() { PASS=$((PASS + 1)); printf '  [OK]   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
expect() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1 : expected <$2> got <$3>"; fi; }
t() {
  local label="$1"
  shift
  if "$@"; then ok "$label"; else bad "$label"; fi
}

[[ -r "$TARGET" ]] || {
  echo "cannot read $TARGET" >&2
  exit 1
}

# ── fakes ────────────────────────────────────────────────────────────────────
mkdir -p "$TMP/bin" "$TMP/image/prisma/migrations/20260101000000_bench"
printf 'datasource db {}\n' >"$TMP/image/prisma/schema.prisma"
printf -- '-- bench migration\n' >"$TMP/image/prisma/migrations/20260101000000_bench/migration.sql"

cat >"$TMP/bin/docker" <<'FAKE'
#!/usr/bin/env bash
printf 'docker %s\n' "$*" >>"$CALLS"
case "$1" in
  login) cat >/dev/null; exit 0 ;;
  inspect)
    # The image fxmily-web runs NOW: FAKE_PREV until a `compose up` replaces it
    # (an up creates the container even when it never turns healthy).
    served="$(cat "$CALLS.served" 2>/dev/null || printf '%s' "${FAKE_PREV:-}")"
    if [ -n "$served" ]; then echo "$served"; exit 0; fi
    echo "Error: No such object: fxmily-web" >&2
    exit 1 ;;
  compose)
    case "$4" in
      pull) exit "${FAKE_PULL_RC:-0}" ;;
      up)
        printf 'UP %s\n' "$FXMILY_IMAGE" >>"$CALLS"
        printf '%s' "$FXMILY_IMAGE" >"$CALLS.served"
        if [ -n "${FAKE_PREV:-}" ] && [ "$FXMILY_IMAGE" = "$FAKE_PREV" ]; then exit 0; fi
        exit "${FAKE_UP_RC:-0}" ;;
      logs) echo "(fake web logs)"; exit 0 ;;
    esac ;;
  run)
    for a in "$@"; do
      if [ "$a" = node:22-bookworm-slim ]; then
        printf 'MIGRATE %s\n' "$(printf '%s\n' "${!#}" | grep -o 'prisma@[^ ]*')" >>"$CALLS"
        exit "${FAKE_MIGRATE_RC:-0}"
      fi
    done
    if [ "${FAKE_TAR_RC:-0}" != 0 ]; then exit "$FAKE_TAR_RC"; fi
    tar -C "$FAKE_IMAGE_ROOT" -cf - prisma
    exit 0 ;;
  image) exit 0 ;;
esac
echo "fake docker: unexpected call: $*" >&2
exit 97
FAKE

cat >"$TMP/bin/curl" <<'FAKE'
#!/usr/bin/env bash
printf 'curl %s\n' "$*" >>"$CALLS"
n=$(($(cat "$CURL_COUNT" 2>/dev/null || echo 0) + 1))
echo "$n" >"$CURL_COUNT"
if [ "$n" -gt "${FAKE_CURL_FAILS:-0}" ]; then exit 0; fi
exit 22
FAKE

cat >"$TMP/bin/sleep" <<'FAKE'
#!/usr/bin/env bash
printf 'sleep %s\n' "$*" >>"$CALLS"
FAKE

cat >"$TMP/bin/sudo" <<'FAKE'
#!/usr/bin/env bash
printf 'sudo %s\n' "$*" >>"$CALLS"
FAKE
chmod +x "$TMP/bin/docker" "$TMP/bin/curl" "$TMP/bin/sleep" "$TMP/bin/sudo"

# run_case <name> [VAR=value ...]: fresh fake host, run the shipped script.
run_case() {
  local name="$1"
  shift
  CASE="$TMP/case-$name"
  CALLS="$CASE/calls"
  mkdir -p "$CASE/opt" "$CASE/etc" "$CASE/cron-sync"
  : >"$CASE/opt/docker-compose.prod.yml"
  printf 'bench-token\n' >"$CASE/etc/ghcr.token"
  printf 'BENCH=1\n' >"$CASE/etc/web.env"
  printf '#!/usr/bin/env bash\nexit 0\n' >"$CASE/sync-cron"
  chmod +x "$CASE/sync-cron"
  cp "$CASE/sync-cron" "$CASE/cron-sync/fxmily-sync-cron"
  : >"$CALLS"
  rm -f "$CALLS.served"
  (
    unset HEALTH_URL GHCR_LOGIN FAKE_UP_RC FAKE_MIGRATE_RC FAKE_TAR_RC FAKE_PULL_RC FAKE_CURL_FAILS
    export PATH="$TMP/bin:$PATH" CALLS CURL_COUNT="$CASE/curl.count" FAKE_IMAGE_ROOT="$TMP/image"
    export FXMILY_DIR="$CASE/opt" FXMILY_ETC="$CASE/etc"
    export CRON_SYNC_DIR="$CASE/cron-sync" SYNC_CRON_BIN="$CASE/sync-cron"
    export FXMILY_IMAGE="$NEW" PRISMA_VERSION="7.8.0" GHCR_USER="bench-owner" FAKE_PREV="$PREV"
    for kv in "$@"; do export "${kv?}"; done
    bash "$TARGET"
  ) >"$CASE/out" 2>&1
  RC=$?
}
line_of() { grep -n -m1 -F -- "$1" "$CALLS" | cut -d: -f1; }
count_of() { grep -c -F -- "$1" "$CALLS"; }
before() {
  local a b
  a="$(line_of "$1")"
  b="$(line_of "$2")"
  [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]
}
said() { grep -q -F -- "$1" "$CASE/out"; }
ups() { grep '^UP ' "$CALLS" | tr '\n' '|'; }

echo "deploy-on-host: healthy deploy (2 failed polls, then 200)"
run_case ok FAKE_CURL_FAILS=2 HEALTH_URL=http://127.0.0.1:9/api/health
expect "ok: exit code" 0 "$RC"
t "ok: pull before prisma refresh" before "compose -f docker-compose.prod.yml pull web" "--entrypoint /bin/sh"
t "ok: prisma refresh before migrate" before "--entrypoint /bin/sh" "MIGRATE "
t "ok: migrate before up" before "MIGRATE " "UP "
t "ok: up before health" before "UP " "curl "
expect "ok: migration CLI pinned to prisma@7.8.0" "MIGRATE prisma@7.8.0" "$(grep -m1 '^MIGRATE ' "$CALLS")"
expect "ok: one compose up, the new image" "UP $NEW|" "$(ups)"
expect "ok: health polled 3 times" 3 "$(count_of 'curl ')"
expect "ok: every poll hits the HEALTH_URL given" 3 "$(count_of 'http://127.0.0.1:9/api/health')"
expect "ok: images pruned" 1 "$(count_of 'docker image prune')"
expect "ok: cron converged through sudo" 1 "$(count_of "sudo $CASE/sync-cron")"
expect "ok: docker login as GHCR_USER" 1 "$(count_of 'docker login ghcr.io -u bench-owner --password-stdin')"
t "ok: migrations extracted from the image" test -f "$CASE/opt/prisma/migrations/20260101000000_bench/migration.sql"
t "ok: prisma.config.ts rewritten for the /prisma mount" grep -q -F "schema: './schema.prisma'" "$CASE/opt/prisma/prisma.config.ts"

echo "deploy-on-host: migration fails"
run_case migrate-fails FAKE_MIGRATE_RC=1
expect "migrate-fails: exit code" 1 "$RC"
expect "migrate-fails: the migration ran" 1 "$(count_of 'MIGRATE ')"
expect "migrate-fails: no compose up" 0 "$(count_of 'UP ')"
expect "migrate-fails: no health poll" 0 "$(count_of 'curl ')"
expect "migrate-fails: no prune, no cron" 0 "$(($(count_of 'image prune') + $(count_of 'sudo ')))"
t "migrate-fails: says the web container was not touched" said "prisma migrate deploy FAILED; the new image was NOT served"

echo "deploy-on-host: prisma refresh fails"
run_case refresh-fails FAKE_TAR_RC=3
expect "refresh-fails: exit code" 1 "$RC"
expect "refresh-fails: no migration, no compose up" 0 "$(($(count_of 'MIGRATE ') + $(count_of 'UP ')))"
t "refresh-fails: says why" said "could not extract prisma/"

echo "deploy-on-host: pull fails"
run_case pull-fails FAKE_PULL_RC=1
expect "pull-fails: exit code" 1 "$RC"
expect "pull-fails: nothing run after the pull" 0 "$(($(count_of 'docker run') + $(count_of 'UP ')))"

echo "deploy-on-host: health never answers (default HEALTH_URL)"
run_case health-fails FAKE_CURL_FAILS=99
expect "health-fails: exit code" 1 "$RC"
t "health-fails: migrate before up" before "MIGRATE " "UP "
expect "health-fails: 10 polls" 10 "$(count_of 'curl ')"
expect "health-fails: every poll hits the production URL by default" 10 "$(count_of "$PROD_HEALTH")"
expect "health-fails: rollback re-ups the previous image" "UP $NEW|UP $PREV|" "$(ups)"
expect "health-fails: no prune, no cron" 0 "$(($(count_of 'image prune') + $(count_of 'sudo ')))"
t "health-fails: says the rollback completed" said "Rollback to $PREV complete"

echo "deploy-on-host: new container never healthy"
run_case up-fails FAKE_UP_RC=1
expect "up-fails: exit code" 1 "$RC"
expect "up-fails: no health poll" 0 "$(count_of 'curl ')"
expect "up-fails: rollback re-ups the previous image" "UP $NEW|UP $PREV|" "$(ups)"

echo "deploy-on-host: first deploy, unhealthy"
run_case first-deploy FAKE_PREV= FAKE_CURL_FAILS=99
expect "first-deploy: exit code" 1 "$RC"
expect "first-deploy: no rollback up" "UP $NEW|" "$(ups)"
t "first-deploy: says there is nothing to roll back to" said "No previous image to roll back to"

echo "deploy-on-host: GHCR_LOGIN=0"
run_case no-login GHCR_LOGIN=0 GHCR_USER=
expect "no-login: exit code" 0 "$RC"
expect "no-login: no docker login" 0 "$(count_of 'docker login')"

echo "deploy-on-host: inexact PRISMA_VERSION refused before any docker call"
i=0
for v in '^7.8.0' '7' '' '7.8.0 && curl x' 'latest'; do
  i=$((i + 1))
  run_case "bad-version-$i" "PRISMA_VERSION=$v"
  expect "bad-version '$v': exit code" 1 "$RC"
  expect "bad-version '$v': no docker call" 0 "$(wc -l <"$CALLS" | tr -d ' ')"
  t "bad-version '$v': says why" said "is not an exact x.y.z version"
done

echo "prisma-cli-version (fictive pnpm v9 lockfiles)"
# lock <apps/web section> <apps/web prisma version> [root importer prisma version]
# A lockfile in the pnpm v9 layout: a root importer that may carry its own
# prisma, apps/web, then packages and snapshots that name prisma too (decoys:
# only importers > apps/web counts).
lock() {
  {
    printf "lockfileVersion: '9.0'\n\nsettings:\n  autoInstallPeers: true\n\nimporters:\n\n"
    printf '  .:\n    devDependencies:\n'
    if [ -n "${3:-}" ]; then printf '      prisma:\n        specifier: ^6.0.0\n        version: %s\n' "$3"; fi
    printf '      typescript:\n        specifier: ^5.9.0\n        version: 5.9.3\n\n'
    printf '  apps/web:\n    dependencies:\n'
    printf "      '@prisma/client':\n        specifier: ^7.8.0\n        version: 7.8.2(prisma@7.8.2(typescript@5.9.3))(typescript@5.9.3)\n"
    printf '    %s:\n      prisma:\n        specifier: ^7.8.0\n        version: %s\n\n' "$1" "$2"
    printf 'packages:\n\n  prisma@7.8.2:\n    resolution: {integrity: sha512-fictive}\n\n'
    printf 'snapshots:\n\n  prisma@7.8.2(typescript@5.9.3):\n    dependencies:\n      prisma:\n        version: 6.1.0\n'
  } >"$TMP/lock.yaml"
}
pv() {
  PV_OUT="$(bash "$VERSION_SCRIPT" "$TMP/lock.yaml" 2>&1)"
  PV_RC=$?
}
lock devDependencies '7.8.2(typescript@5.9.3)' 6.0.0
pv
expect "prisma-cli-version: the RESOLVED version, peer suffix dropped, other importers ignored" "0 7.8.2" "$PV_RC $PV_OUT"
lock dependencies 7.9.1
pv
expect "prisma-cli-version: prisma under dependencies" "0 7.9.1" "$PV_RC $PV_OUT"
# The real lockfile is megabytes long: a reader that stops at the first match (grep -q) cuts the writer before it ends
# (SIGPIPE), and pipefail turned that into « not a pnpm v9 lockfile » on the real one only (rehearsal).
lock devDependencies '7.8.2(typescript@5.9.3)'
awk 'BEGIN { for (i = 0; i < 200000; i++) printf "  pad-%d@1.0.0:\n    resolution: {integrity: sha512-fictive}\n", i }' >>"$TMP/lock.yaml"
pv
expect "prisma-cli-version: a lockfile far larger than a pipe's buffer" "0 7.8.2" "$PV_RC $PV_OUT"
lock devDependencies "'7.10.0'"
pv
expect "prisma-cli-version: a quoted version" "0 7.10.0" "$PV_RC $PV_OUT"
lock devDependencies 7.8.2
sed -i 's/$/\r/' "$TMP/lock.yaml"
pv
expect "prisma-cli-version: a CRLF lockfile" "0 7.8.2" "$PV_RC $PV_OUT"
for v in 'link:../../packages/prisma' '7.9.0-dev.3' '7.9' 'latest'; do
  lock devDependencies "$v"
  pv
  expect "prisma-cli-version: resolved '$v' is refused" 1 "$PV_RC"
done
lock devDependencies 7.8.2
sed -i "s/^lockfileVersion: '9.0'/lockfileVersion: '6.0'/" "$TMP/lock.yaml"
pv
expect "prisma-cli-version: another lockfile version is refused" 1 "$PV_RC"
lock devDependencies 7.8.2
sed -i '/^    devDependencies:$/,/^$/{/^      prisma:$/,/^$/d}' "$TMP/lock.yaml"
pv
expect "prisma-cli-version: no prisma for apps/web is refused" "1 found 0" "$PV_RC $(grep -o 'found [0-9]*' <<<"$PV_OUT")"
lock devDependencies 7.9.0
sed -i "s/^    dependencies:\$/    dependencies:\n      prisma:\n        specifier: 7.8.0\n        version: 7.8.0/" "$TMP/lock.yaml"
pv
expect "prisma-cli-version: two prisma for apps/web are refused" "1 found 2" "$PV_RC $(grep -o 'found [0-9]*' <<<"$PV_OUT")"
bash "$VERSION_SCRIPT" "$TMP/absent.yaml" >/dev/null 2>&1
expect "prisma-cli-version: a missing lockfile is refused" 1 "$?"
# The real lockfile, in CI only (GitHub Actions sets CI): its reading is
# refused on the operator's PC, and the operator plays it on the server.
if [ -n "${CI:-}" ] && [ -f "$REPO_LOCK" ]; then
  PV_OUT="$(bash "$VERSION_SCRIPT" "$REPO_LOCK" 2>&1)"
  PV_RC=$?
  t "prisma-cli-version on the real pnpm-lock.yaml: exact version ($PV_OUT)" \
    test "$PV_RC" = 0 -a -n "$(printf '%s' "$PV_OUT" | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$')"
else
  echo "  [SKIP] the real pnpm-lock.yaml (CI only)"
fi

# ── mutation controls: each edits a COPY of the shipped script ───────────────
if [ -z "${MUTANT_RUN:-}" ]; then
  echo "mutation controls (each must turn ONE named assertion red)"
  # mutant <name> <label> <sed expr> [source file] [variable that points at it]
  mutant() {
    local name="$1" label="$2" expr="$3" src="${4:-$TARGET}" var="${5:-DEPLOY_ON_HOST}"
    local m="$TMP/mutant-$1.sh" out
    sed -e "$expr" "$src" >"$m"
    if cmp -s "$m" "$src"; then
      bad "mutant $name: the edit did not apply"
      return
    fi
    out="$(env MUTANT_RUN=1 "$var=$m" bash "$SELF" 2>&1)"
    if grep -q -F -- "[FAIL] $label" <<<"$out"; then
      ok "mutant $name killed by: $label"
    else
      bad "mutant $name SURVIVED (expected [FAIL] $label)"
    fi
  }
  mutant floating-cli "ok: migration CLI pinned to prisma@7.8.0" 's/prisma@\${PRISMA_VERSION}/prisma@7/'
  mutant up-before-migrate "ok: migrate before up" 's/^step_migrate$/__SWAP__/; s/^step_serve_new$/step_migrate/; s/^__SWAP__$/step_serve_new/'
  mutant migrate-fail-rolls-back "migrate-fails: no compose up" 's/^    die "prisma migrate deploy FAILED.*$/    HEALTH_OK=0/'
  mutant health-url-default "health-fails: every poll hits the production URL by default" 's#https://app.fxmilyapp.com/api/health#https://example.invalid/api/health#'
  mutant no-rollback "health-fails: rollback re-ups the previous image" 's/^\( *\)export FXMILY_IMAGE="\$PREV_IMAGE"$/\1:/'
  mutant no-version-check "bad-version '^7.8.0': no docker call" 's/^valid_version() {.*$/valid_version() { true; }/'
  mutant capture-after-serve "health-fails: rollback re-ups the previous image" \
    's/^step_capture_previous$/__CAP__/; s/^step_serve_new$/step_serve_new\nstep_capture_previous/; /^__CAP__$/d'
  mutant suffix-kept "prisma-cli-version: the RESOLVED version, peer suffix dropped, other importers ignored" \
    's/^v="\${v%%(\*}"$/:/' "$VERSION_SCRIPT" PRISMA_CLI_VERSION
  mutant any-importer "prisma-cli-version: the RESOLVED version, peer suffix dropped, other importers ignored" \
    's/app = (\$0 ~ app_re)/app = 1/' "$VERSION_SCRIPT" PRISMA_CLI_VERSION
  mutant no-count-check "prisma-cli-version: two prisma for apps/web are refused" 's/"\$count" != 1/"$count" = 0/' \
    "$VERSION_SCRIPT" PRISMA_CLI_VERSION
fi

echo "deploy-on-host bench: $PASS OK, $FAIL FAIL"
[ "$FAIL" -eq 0 ]
