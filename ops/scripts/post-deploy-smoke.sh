#!/usr/bin/env bash
# J10 — automated subset of `docs/runbook-prod-smoke-test.md` checklist.
#
# Runs the 8 of the 12 steps that don't require a real iPhone or browser
# interaction. The other 4 (steps 1, 4-9 visual UI) still need Eliot in
# Chrome desktop + iPhone Safari.
#
# Usage:
#   export APP_URL=https://app.fxmilyapp.com
#   export CRON_SECRET=<from /etc/fxmily/web.env>
#   bash ops/scripts/post-deploy-smoke.sh

set -euo pipefail

: "${APP_URL:?APP_URL env var required (e.g. https://app.fxmilyapp.com)}"
: "${CRON_SECRET:?CRON_SECRET env var required}"

pass=0
fail=0
ok() { echo "  ✓ $1"; pass=$((pass + 1)); }
ko() { echo "  ✗ $1" >&2; fail=$((fail + 1)); }

echo "Smoke prod for $APP_URL"
echo "─────────────────────────"

# Step 1 — health endpoint. The route answers `{"status":"ok"|"degraded",...}`
# (apps/web/src/app/api/health/route.ts), NOT `{"ok":true}` like the cron
# routes below — the two shapes are different on purpose, keep them apart.
if curl -fsS --max-time 10 "$APP_URL/api/health" | grep -q '"status"\s*:\s*"ok"'; then
  ok "GET /api/health → 200 + status:ok"
else
  ko "GET /api/health failed"
fi

# Step 2 — public legal pages render (200 + key string)
for slug in privacy terms mentions; do
  if curl -fsS --max-time 10 "$APP_URL/legal/$slug" | grep -q "Fxmily"; then
    ok "GET /legal/$slug → 200, content present"
  else
    ko "GET /legal/$slug failed"
  fi
done

# Step 3 — login page render
if curl -fsS --max-time 10 "$APP_URL/login" | grep -q "Connexion\|Email\|login"; then
  ok "GET /login → 200, form rendered"
else
  ko "GET /login failed"
fi

# Step 4 — cron auth boundary (503 without secret env, 401 with bad secret, 405 on GET)
HTTP=$(curl -s -o /dev/null -w '%{http_code}' "$APP_URL/api/cron/recompute-scores")
if [[ "$HTTP" == "405" ]]; then
  ok "GET /api/cron/recompute-scores → 405 (POST-only)"
else
  ko "GET /api/cron/recompute-scores → $HTTP (expected 405)"
fi

HTTP=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "X-Cron-Secret: bad" \
  "$APP_URL/api/cron/recompute-scores")
if [[ "$HTTP" == "401" ]]; then
  ok "POST /api/cron/recompute-scores bad-secret → 401"
else
  ko "POST /api/cron/recompute-scores bad-secret → $HTTP (expected 401)"
fi

# Step 5 — recompute-scores cron (real)
RESP=$(curl -fsS --max-time 60 -X POST -H "X-Cron-Secret: $CRON_SECRET" \
  "$APP_URL/api/cron/recompute-scores")
if echo "$RESP" | grep -q '"ok"\s*:\s*true'; then
  ok "POST /api/cron/recompute-scores → ok"
else
  ko "POST /api/cron/recompute-scores failed: $RESP"
fi

# Step 6 — purge-deleted (no users to materialise/purge expected)
RESP=$(curl -fsS --max-time 30 -X POST -H "X-Cron-Secret: $CRON_SECRET" \
  "$APP_URL/api/cron/purge-deleted")
if echo "$RESP" | grep -q '"ok"\s*:\s*true'; then
  ok "POST /api/cron/purge-deleted → ok (counts: $(echo "$RESP" | jq -c '.materialise.scanned, .purge.scanned' | paste -sd,))"
else
  ko "POST /api/cron/purge-deleted failed: $RESP"
fi

# Step 7 — purge-push-subscriptions
RESP=$(curl -fsS --max-time 30 -X POST -H "X-Cron-Secret: $CRON_SECRET" \
  "$APP_URL/api/cron/purge-push-subscriptions")
if echo "$RESP" | grep -q '"ok"\s*:\s*true'; then
  ok "POST /api/cron/purge-push-subscriptions → ok"
else
  ko "POST /api/cron/purge-push-subscriptions failed: $RESP"
fi

# Step 8 — security headers
HEADERS=$(curl -fsSI --max-time 10 "$APP_URL/")
echo "$HEADERS" | grep -qi 'strict-transport-security' && ok "HSTS header present" || ko "HSTS header missing"
echo "$HEADERS" | grep -qi 'x-frame-options' && ok "X-Frame-Options present" || ko "X-Frame-Options missing"
echo "$HEADERS" | grep -qi 'x-content-type-options' && ok "X-Content-Type-Options present" || ko "X-Content-Type-Options missing"
echo "$HEADERS" | grep -qi 'content-security-policy' && ok "CSP present" || ko "CSP missing"

# Step F1 — formation, no account. The proxy sends an anonymous visitor to the
# sign-in page (auth.config.ts `authorized` → pages.signIn), whatever the
# formation's opening state: a redirect to /login, never a page, never a 5xx.
# `|| true`: a timeout prints 000 and reports here instead of aborting the run.
RES=$(curl -s -o /dev/null --max-time 10 -w '%{http_code} %{redirect_url}' "$APP_URL/formation" || true)
HTTP="${RES%% *}"
LOC="${RES#* }"
if [[ "$HTTP" =~ ^30[1278]$ && "$LOC" =~ ^https?://[^/]+/login([?#]|$) ]]; then
  ok "GET /formation (no session) → $HTTP to /login"
else
  ko "GET /formation (no session) → $HTTP ${LOC:-no redirect} (expected a redirect to /login)"
fi

# Step F2 — course images, no account, invented key. `/api` is outside the
# proxy: the route itself answers 401 without a session (404 to a member the
# formation is closed to, the same 404 as an unknown key). 200 would serve a
# course image to anyone; 5xx is a broken route.
HTTP=$(curl -s -o /dev/null --max-time 10 -w '%{http_code}' \
  "$APP_URL/api/media-pedagogie/controle-fumee/cle-inventee-0000.webp" || true)
case "$HTTP" in
  401 | 403 | 404) ok "GET /api/media-pedagogie/<invented key> → $HTTP" ;;
  *) ko "GET /api/media-pedagogie/<invented key> → $HTTP (expected 401, 403 or 404)" ;;
esac

echo "─────────────────────────"
echo "Pass: $pass  Fail: $fail"

if [[ "$fail" -gt 0 ]]; then
  echo
  echo "❌ Smoke incomplete. Fix the failed checks before manual UI smoke."
  exit 1
fi

cat <<EOF

✅ Automated smoke green. Remaining MANUAL checks (cf. docs/runbook-prod-smoke-test.md):

  Step  9  — iPhone Safari Add-to-Home-Screen + push
  Step 10  — Weekly digest manual (curl + Resend inbox check)
  Step 11  — /account/data download + integrity check
  Step 12  — Sentry dashboard receives test error

Once those 4 are validated, SPEC §15 J10 "Done quand" is satisfied.
EOF
