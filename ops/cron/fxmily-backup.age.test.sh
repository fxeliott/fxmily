#!/usr/bin/env bash
# Bench for the remote-retention check of `fxmily-backup` (step 4a, its
# verdict function and the final exit), on the model of
# fxmily-worker-watchdog.quota.test.sh: nothing is retyped here. The verdict
# function, its default limit, the step 4a block and the final-exit block are
# SLICED out of the shipped script between their anchors and EXECUTED against
# fictive `aws s3 ls` listings (fake `aws`, fake `log`). The mutation controls
# at the bottom break a COPY OF THE SHIPPED FILE and re-run, so "this bench can
# go red on a logic change" is shown, not claimed.
# Needs GNU date (`date -d`), like the script itself.
set -uo pipefail
# The fictive listings are written and read back in local time; in a zone with
# a daylight-saving fall-back, one hour a year is ambiguous and could shift an
# age by a day at the 32/33-day edges. UTC has no such hour.
export TZ=UTC

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$HERE/fxmily-backup"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ok() { PASS=$((PASS + 1)); printf '  [OK]   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
expect() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1 : expected <$2> got <$3>"; fi; }

[[ -r "$TARGET" ]] || {
  echo "cannot read $TARGET" >&2
  exit 1
}

FN_START='# >>> remote-retention-verdict'
FN_END='# <<< remote-retention-verdict'
BLOCK_START='# >>> step-4a remote-retention'
BLOCK_END='# <<< step-4a remote-retention'
FINAL_START='# >>> final-exit'
FINAL_END='# <<< final-exit'

# $1 file, $2 start anchor, $3 end anchor (both literal, whole-line prefix)
slice() {
  local s e
  s="$(grep -n -F -- "$2" "$1" | head -1 | cut -d: -f1)"
  e="$(grep -n -F -- "$3" "$1" | head -1 | cut -d: -f1)"
  [[ -n "$s" && -n "$e" ]] && ((e > s)) || return 1
  sed -n "${s},${e}p" "$1"
}

load_slices() { # $1 file to slice from
  slice "$1" "$FN_START" "$FN_END" >"$TMP/fn.sh" || return 1
  slice "$1" "$BLOCK_START" "$BLOCK_END" >"$TMP/block.sh" || return 1
  slice "$1" "$FINAL_START" "$FINAL_END" >"$TMP/final.sh" || return 1
}

if load_slices "$TARGET"; then
  ok "sliced the verdict function ($(wc -l <"$TMP/fn.sh" | tr -d ' ') lines), step 4a ($(wc -l <"$TMP/block.sh" | tr -d ' ') lines) and the final exit ($(wc -l <"$TMP/final.sh" | tr -d ' ') lines)"
else
  bad "ANCHOR MOVED: cannot slice the shipped text; this bench covers nothing"
fi
grep -qF 'REMOTE_MAX_AGE_DAYS="${BACKUP_REMOTE_MAX_AGE_DAYS:-' "$TMP/fn.sh" &&
  ok "the default limit is inside the slice (sliced, never retyped)" ||
  bad "the default limit is not in the sliced text"
grep -qF 'exit 5' "$TMP/block.sh" && ok "step 4a slice contains its exit" || bad "step 4a slice lost its exit"
grep -qF 'exit 6' "$TMP/final.sh" && ok "final slice contains its exit 6" || bad "final slice lost its exit 6"

# Order in the shipped file: function before use, 4a after rotation, before
# heartbeat; the final exit after the ping, so an unmeasured retention keeps both.
ln_of() { grep -n -F -- "$2" "$1" | head -1 | cut -d: -f1; }
fn_l="$(ln_of "$TARGET" "$FN_START")"
rot_l="$(ln_of "$TARGET" "log \"rotation OK")"
blk_l="$(ln_of "$TARGET" "$BLOCK_START")"
hb_l="$(ln_of "$TARGET" "# ---- 4b. App heartbeat")"
ping_l="$(ln_of "$TARGET" "# ---- 5. Dead-man-switch")"
fin_l="$(ln_of "$TARGET" "$FINAL_START")"
if [[ -n "$fn_l" && -n "$rot_l" && -n "$blk_l" && -n "$hb_l" && -n "$ping_l" && -n "$fin_l" ]] &&
  ((fn_l < rot_l && rot_l < blk_l && blk_l < hb_l && hb_l < ping_l && ping_l < fin_l)); then
  ok "order: verdict defined < rotation < step 4a < heartbeat < ping < final exit"
else
  bad "order broken: fn=$fn_l rotation=$rot_l 4a=$blk_l heartbeat=$hb_l ping=$ping_l final=$fin_l"
fi

stamp() { date -d "@$(( $(date +%s) - $1 * 86400 - 60 ))" '+%Y-%m-%d %H:%M:%S'; } # $1 whole days, plus 60 s
row() { printf '%s %10d %s\n' "$(stamp "$1")" 123456 "$2"; }

# verdict: $1 listing file, $2 optional explicit limit (default: the sliced one)
run_verdict() {
  {
    printf 'set -uo pipefail\n'
    cat "$TMP/fn.sh"
    printf '\nlim="${1:-$REMOTE_MAX_AGE_DAYS}"\n'
    printf 'out="$(remote_retention_verdict "$(date +%%s)" "$lim" <%q)"; rc=$?\n' "$2"
    printf 'printf "%%s|%%s" "$rc" "${out%%%% *}"\n'
  } >"$TMP/rv.sh"
  bash "$TMP/rv.sh" "$1" 2>/dev/null
}
verdict_line() { # full verdict text, for the logged age
  {
    cat "$TMP/fn.sh"
    printf '\nremote_retention_verdict "$(date +%%s)" "$REMOTE_MAX_AGE_DAYS" <%q\n' "$1"
  } >"$TMP/vl.sh"
  bash "$TMP/vl.sh" 2>/dev/null
}

L="$TMP/lists"
mkdir -p "$L"
{
  printf '                           PRE uploads/\n'
  row 30 fxmily-20261018-0130.sql.gz.gpg
  row 10 fxmily-20261107-0130.sql.gz.gpg
  row 0 fxmily-20261117-0130.sql.gz.gpg
} >"$L/healthy"
{
  row 40 fxmily-20261008-0130.sql.gz.gpg
  row 0 fxmily-20261117-0130.sql.gz.gpg
} >"$L/forty"
: >"$L/empty"
{
  row 0 fxmily-20261117-0130.sql.gz.gpg
  printf '2026-13-45 02:31:05     123456 fxmily-20261116-0130.sql.gz.gpg\n'
} >"$L/baddate"
{
  row 0 fxmily-20261117-0130.sql.gz.gpg
  printf 'yesterday     123456 fxmily-20261116-0130.sql.gz.gpg\n'
} >"$L/garbled"
{
  row 0 fxmily-20261117-0130.sql.gz.gpg
  row 400 caddy-data-20251001.tar.gz.gpg
  printf '                           PRE uploads/\n'
} >"$L/foreign"
{
  row 400 caddy-data-20251001.tar.gz.gpg
  printf '                           PRE uploads/\n'
} >"$L/foreign_only"
row 32 fxmily-20261016-0130.sql.gz.gpg >"$L/edge32"
row 33 fxmily-20261015-0130.sql.gz.gpg >"$L/edge33"

echo
echo "-- the verdict, run from the shipped text --"
expect "healthy bucket (0, 10, 30 days) passes" "0|PASS" "$(run_verdict '' "$L/healthy")"
expect "the logged age is the OLDEST dump" "PASS oldest=30d copies=3 limit=32d" "$(verdict_line "$L/healthy")"
expect "WITNESS: a 40-day-old dump fails" "1|FAIL" "$(run_verdict '' "$L/forty")"
expect "an empty listing fails (the fresh upload must be listed)" "1|FAIL" "$(run_verdict '' "$L/empty")"
expect "an impossible date on a dump line fails" "1|FAIL" "$(run_verdict '' "$L/baddate")"
expect "a dump line without a readable date fails" "1|FAIL" "$(run_verdict '' "$L/garbled")"
expect "other objects and PRE lines are ignored" "0|PASS" "$(run_verdict '' "$L/foreign")"
expect "a listing with no dump at all fails" "1|FAIL" "$(run_verdict '' "$L/foreign_only")"
expect "32 days old: still within the limit" "0|PASS" "$(run_verdict '' "$L/edge32")"
expect "33 days old: past the limit" "1|FAIL" "$(run_verdict '' "$L/edge33")"
expect "a non-numeric limit fails closed" "1|FAIL" "$(run_verdict 'abc' "$L/healthy")"
# 08 passed the old ^[0-9]+$ check, then broke the base-8 arithmetic and the
# comparison failed silently: a 30-day bucket came out PASS under an 8-day limit.
expect "a limit with a leading zero (08) fails closed" "1|FAIL" "$(run_verdict '08' "$L/healthy")"

# step 4a: $1 listing file ('' = aws fails), $2 OFFSITE_OK -> "<exit>|<reached>|<aws calls>"
run_block() {
  {
    printf 'set -euo pipefail\n'
    printf 'CALLS=%q\n' "$TMP/aws.calls"
    printf 'log() { printf "%%s\\n" "$*" >>%q; }\n' "$TMP/block.log"
    printf 'aws() { echo x >>"$CALLS"; [[ -n %q ]] || return 1; cat %q; }\n' "$1" "${1:-/dev/null}"
    printf 'OFFSITE_OK=%q\nR2_BUCKET=fake-bucket\nR2_ENDPOINT=https://r2.invalid\n' "$2"
    cat "$TMP/fn.sh" "$TMP/block.sh"
    printf '\necho "REACHED_HEARTBEAT unmeasured=${RETENTION_UNMEASURED:-unset}"\n'
  } >"$TMP/rb.sh"
  : >"$TMP/aws.calls"
  : >"$TMP/block.log"
  local out rc
  out="$(bash "$TMP/rb.sh" 2>/dev/null)"
  rc=$?
  printf '%s|%s|%s' "$rc" "${out:-none}" "$(wc -l <"$TMP/aws.calls" | tr -d ' ')"
}

echo
echo "-- step 4a, run from the shipped text: exit 5 and no heartbeat on a too-old copy --"
expect "healthy: the run goes on to the heartbeat" "0|REACHED_HEARTBEAT unmeasured=0|1" "$(run_block "$L/healthy" 1)"
grep -qF 'remote retention OK: PASS oldest=30d' "$TMP/block.log" && ok "healthy: the oldest age is written to the log" || bad "healthy: no age in the log"
expect "WITNESS 40 days: exit 5, heartbeat never reached" "5|none|1" "$(run_block "$L/forty" 1)"
grep -qF 'FAIL remote retention: FAIL oldest dump is 40 days old' "$TMP/block.log" && ok "40 days: FAIL with the age in the log" || bad "40 days: the log lacks the FAIL line"
# The dump IS off-site when the listing is refused (a missing list right on the
# key, not a lost copy): the heartbeat is kept and the run is marked unmeasured.
expect "listing refused: heartbeat kept, run marked unmeasured" "0|REACHED_HEARTBEAT unmeasured=1|1" "$(run_block '' 1)"
grep -qF 'NOT MEASURED' "$TMP/block.log" && ok "listing refused: its own message in the log" || bad "listing refused: no NOT MEASURED line"
grep -qF 'FAIL remote retention' "$TMP/block.log" && bad "listing refused is logged as a too-old copy" || ok "listing refused is not logged as a too-old copy"
expect "no upload this run: no listing, no verdict, flag still set" "0|REACHED_HEARTBEAT unmeasured=0|0" "$(run_block "$L/forty" 0)"

# final exit: $1 RETENTION_UNMEASURED -> "<exit>|<reached>"
run_final() {
  {
    printf 'set -euo pipefail\n'
    printf 'log() { printf "%%s\\n" "$*" >>%q; }\n' "$TMP/final.log"
    printf 'RETENTION_UNMEASURED=%q\n' "$1"
    cat "$TMP/final.sh"
    printf '\necho AFTER_FINAL\n'
  } >"$TMP/rf.sh"
  : >"$TMP/final.log"
  local out rc
  out="$(bash "$TMP/rf.sh" 2>/dev/null)"
  rc=$?
  printf '%s|%s' "$rc" "${out:-none}"
}

echo
echo "-- final exit, run from the shipped text: code 6 apart from every failure --"
expect "measured: the run ends 0" "0|AFTER_FINAL" "$(run_final 0)"
grep -qxF 'done' "$TMP/final.log" && ok "measured: the log ends with done" || bad "measured: no done line"
expect "unmeasured: the run ends with its own code 6" "6|none" "$(run_final 1)"
grep -qF 'NOT MEASURED' "$TMP/final.log" && ok "unmeasured: the last line says why" || bad "unmeasured: the last line lacks NOT MEASURED"

echo
echo "-- mutation controls: break the SHIPPED file, the bench must go red --"
mutate() { # $1 sed expression; reloads slices from a mutated copy
  sed "$1" "$TARGET" >"$TMP/mutated"
  if cmp -s "$TARGET" "$TMP/mutated"; then echo NOT_APPLIED; return; fi
  load_slices "$TMP/mutated" || { echo SLICE_FAILED; return; }
  echo applied
}
m="$(mutate 's/if (( oldest > max )); then/if (( oldest > max + 1000 )); then/')"
OUT="$(run_verdict '' "$L/forty")"
[[ "$m" == applied && "$OUT" != "1|FAIL" ]] && ok "M1 disarming the age comparison makes the 40-day witness pass (got <$OUT>): the gate is tested" || bad "M1 ($m) did not change the verdict <$OUT>"
m="$(mutate 's/BACKUP_REMOTE_MAX_AGE_DAYS:-32}/BACKUP_REMOTE_MAX_AGE_DAYS:-99}/')"
OUT="$(run_verdict '' "$L/forty")"
[[ "$m" == applied && "$OUT" != "1|FAIL" ]] && ok "M2 raising the shipped default to 99 makes the witness pass (got <$OUT>): the constant is tested" || bad "M2 ($m) did not change the verdict <$OUT>"
m="$(mutate 's/if (( copies == 0 )); then/if (( copies < 0 )); then/')"
OUT="$(run_verdict '' "$L/empty")"
[[ "$m" == applied && "$OUT" != "1|FAIL" ]] && ok "M3 disarming the empty-listing check makes the empty listing pass (got <$OUT>)" || bad "M3 ($m) did not change the verdict <$OUT>"
m="$(mutate 's/^    exit 5$/    true/')"
OUT="$(run_block "$L/forty" 1)"
[[ "$m" == applied && "$OUT" != "5|none|1" ]] && ok "M4 removing exit 5 from step 4a lets the heartbeat run (got <$OUT>)" || bad "M4 ($m) did not change the outcome <$OUT>"
m="$(mutate 's/^    RETENTION_UNMEASURED=1$/    exit 5/')"
OUT="$(run_block '' 1)"
[[ "$m" == applied && "$OUT" != "0|REACHED_HEARTBEAT unmeasured=1|1" ]] && ok "M5 a refused listing back to exit 5 drops the heartbeat (got <$OUT>)" || bad "M5 ($m) did not change the outcome <$OUT>"
m="$(mutate 's/^  exit 6$/  true/')"
OUT="$(run_final 1)"
[[ "$m" == applied && "$OUT" != "6|none" ]] && ok "M6 removing the final exit 6 ends an unmeasured run like a measured one (got <$OUT>)" || bad "M6 ($m) did not change the outcome <$OUT>"
m="$(mutate "s/^  local max_re=.*/  local max_re='^[0-9]+\$'/")"
OUT="$(run_verdict '08' "$L/healthy")"
[[ "$m" == applied && "$OUT" != "1|FAIL" ]] && ok "M7 accepting a leading zero again lets 08 pass a 30-day bucket (got <$OUT>)" || bad "M7 ($m) did not change the verdict <$OUT>"

load_slices "$TARGET"
expect "restored: the real file still fails the witness" "1|FAIL" "$(run_verdict '' "$L/forty")"

echo
if [[ "$FAIL" -eq 0 ]]; then
  echo "BACKUP REMOTE RETENTION: PASSED ($PASS checks)"
else
  echo "BACKUP REMOTE RETENTION: FAILED ($FAIL of $((PASS + FAIL)))"
fi
exit "$FAIL"
