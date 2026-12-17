#!/usr/bin/env bash
# Bench for `post-deploy-smoke.sh`, steps F1 and F2 (the formation, no account).
# It RUNS the whole shipped script against a fake `curl` (and `jq`) first in
# PATH: every earlier step is answered green, so the exit code and the lines
# read here are the formation steps' alone. The witnesses change one answer of
# the fake; the mutation controls edit a COPY of the shipped script and show the
# witness then passes (a mutation that changes nothing counts as a failure).
#
# Usage: bash ops/scripts/post-deploy-smoke.test.sh   (exit 0 = all OK)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$HERE/post-deploy-smoke.sh"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ok() { PASS=$((PASS + 1)); printf '  [OK]   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
expect() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1 : expected <$2> got <$3>"; fi; }

[[ -r "$TARGET" ]] || { echo "cannot read $TARGET" >&2; exit 1; }

mkdir -p "$TMP/bin"
cat >"$TMP/bin/curl" <<'FAKE'
#!/usr/bin/env bash
method=GET head=0 fail=0 out="" fmt="" url="" hdrs=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -X) method="$2"; shift 2 ;;
    -H) hdrs+="$2;"; shift 2 ;;
    -o) out="$2"; shift 2 ;;
    -w) fmt="$2"; shift 2 ;;
    --max-time) shift 2 ;;
    -fsSI) fail=1; head=1; shift ;;
    -fsS) fail=1; shift ;;
    http*) url="$1"; shift ;;
    *) shift ;;
  esac
done
printf '%s %s\n' "$method" "$url" >>"$FAKE_LOG"
path="/${url#*://*/}"
code=200 body="" loc=""
case "$path" in
  /api/health) body='{"status":"ok"}' ;;
  /legal/*) body='<h1>Fxmily</h1>' ;;
  /login) body='Connexion' ;;
  /api/cron/recompute-scores)
    if [[ "$method" == GET ]]; then code=405
    elif [[ "$hdrs" == *"X-Cron-Secret: bad"* ]]; then code=401
    else body='{"ok":true}'; fi ;;
  /api/cron/purge-deleted) body='{"ok":true,"materialise":{"scanned":0},"purge":{"scanned":0}}' ;;
  /api/cron/purge-push-subscriptions) body='{"ok":true}' ;;
  /formation)
    code="${FAKE_FORMATION_CODE:-307}"
    loc="${FAKE_FORMATION_LOC-http://smoke.test/login?callbackUrl=%2Fformation}" ;;
  /api/media-pedagogie/*)
    [[ "${FAKE_DOWN:-0}" == 1 ]] && { printf '%s' "${fmt//'%{http_code}'/000}"; exit 28; }
    code="${FAKE_MEDIA_CODE:-401}" ;;
  *) code=404 ;;
esac
if ((head)); then
  printf 'HTTP/1.1 200 OK\nstrict-transport-security: max-age=1\nx-frame-options: DENY\nx-content-type-options: nosniff\ncontent-security-policy: default-src self\n\n'
  exit 0
fi
if ((fail)) && ((code >= 400)); then exit 22; fi
[[ -z "$out" ]] && printf '%s' "$body"
if [[ -n "$fmt" ]]; then
  fmt="${fmt//'%{http_code}'/$code}"
  printf '%s' "${fmt//'%{redirect_url}'/$loc}"
fi
exit 0
FAKE
printf '#!/usr/bin/env bash\nprintf "0\\n0\\n"\n' >"$TMP/bin/jq"
chmod +x "$TMP/bin/curl" "$TMP/bin/jq"
export PATH="$TMP/bin:$PATH"
export FAKE_LOG="$TMP/curl.log"
export APP_URL=http://smoke.test
export CRON_SECRET=smoke-test-secret-not-real

RC=0
OUT=""
run() {
  : >"$FAKE_LOG"
  OUT="$(bash "${SCRIPT:-$TARGET}" 2>&1)"
  RC=$?
}
has() { grep -cF -- "$1" <<<"$OUT"; }

echo "post-deploy-smoke.sh (formation steps)"
run
expect "green : exit 0" 0 "$RC"
expect "green : no failed check" 1 "$(has 'Fail: 0')"
expect "green : /formation redirect seen" 1 "$(has '✓ GET /formation (no session) → 307 to /login')"
expect "green : image route 401 seen" 1 "$(has '✓ GET /api/media-pedagogie/<invented key> → 401')"
expect "green : both formation URLs requested" 2 "$(grep -cE 'GET http://smoke.test/(formation|api/media-pedagogie/)' "$FAKE_LOG")"

for c in 403 404; do
  FAKE_MEDIA_CODE=$c run
  expect "image route $c : accepted" 0 "$RC"
done
FAKE_MEDIA_CODE=200 run
expect "WITNESS image route 200 to an invented key : red (1)" 1 "$RC"
expect "WITNESS image route 200 : named" 1 "$(has '✗ GET /api/media-pedagogie/<invented key> → 200')"
FAKE_MEDIA_CODE=500 run
expect "image route 500 : red (1)" 1 "$RC"
FAKE_DOWN=1 run
expect "image route timeout : red (1), the run is not aborted" "1 1" "$RC $(has 'Pass:')"
FAKE_FORMATION_CODE=500 FAKE_FORMATION_LOC="" run
expect "/formation 500 : red (1)" 1 "$RC"
FAKE_FORMATION_CODE=200 FAKE_FORMATION_LOC="" run
expect "/formation 200 without session (a page served) : red (1)" 1 "$RC"
FAKE_FORMATION_LOC="http://smoke.test/formation/accord" run
expect "/formation redirect elsewhere than /login : red (1)" 1 "$RC"
FAKE_FORMATION_LOC="http://smoke.test/loginx" run
expect "/formation redirect to /loginx : red (1)" 1 "$RC"
FAKE_FORMATION_CODE=302 run
expect "/formation 302 to /login : accepted" 0 "$RC"

echo "mutants (each must let its witness pass)"
mutate() { # $1 exact text, $2 replacement
  local s m
  s="$(cat "$TARGET")"
  m="${s/"$1"/"$2"}"
  if [[ "$m" == "$s" ]]; then bad "mute mutant (text not found) : $1"; return 1; fi
  printf '%s\n' "$m" >"$TMP/mutant.sh"
}
if mutate '  401 | 403 | 404)' '  200 | 401 | 403 | 404)'; then
  SCRIPT="$TMP/mutant.sh" FAKE_MEDIA_CODE=200 run
  expect "M1 200 accepted by the image check : witness 200 passes" 0 "$RC"
fi
if mutate '[[ "$HTTP" =~ ^30[1278]$ && ' '[[ '; then
  SCRIPT="$TMP/mutant.sh" FAKE_FORMATION_CODE=500 run
  expect "M2 status of /formation not read : the 500 witness passes" 0 "$RC"
fi

echo "Pass: $PASS  Fail: $FAIL"
[[ "$FAIL" -eq 0 ]]
