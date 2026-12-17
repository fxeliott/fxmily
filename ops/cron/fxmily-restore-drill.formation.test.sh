#!/usr/bin/env bash
# Bench for step 5b of `fxmily-restore-drill` (the formation verdict) and for
# its two off-production variables, on the model of
# fxmily-worker-watchdog.quota.test.sh: nothing is retyped here.
#   1. The `formation-verdict` block is SLICED out of the shipped script and
#      EXECUTED with a simulated psql (`drill_sql` answered by fx_answer below).
#   2. The REAL script is then run end to end with RESTORE_DRILL_CRON_ENV and
#      RESTORE_DRILL_BACKUP_DIR pointing at a temp folder, and fake `docker` and
#      `gpg` first in PATH (they never reach a real daemon or key).
#   3. Mutation controls break a COPY OF THE SHIPPED FILE and re-run.
# The fixture database below is fictive: counts only, no row content.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$HERE/fxmily-restore-drill"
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

START='# >>> formation-verdict'
END='# <<< formation-verdict'
slice() { # $1 file -> the block between the anchors
  local s e
  s="$(grep -n -F -- "$START" "$1" | head -1 | cut -d: -f1)"
  e="$(grep -n -F -- "$END" "$1" | head -1 | cut -d: -f1)"
  [[ -n "$s" && -n "$e" ]] && ((e > s)) || return 1
  sed -n "${s},${e}p" "$1"
}
if slice "$TARGET" >"$TMP/block.sh" && grep -qF 'formation_verdict() {' "$TMP/block.sh"; then
  ok "sliced the formation verdict ($(wc -l <"$TMP/block.sh" | tr -d ' ') lines of shipped text)"
else
  bad "ANCHOR MOVED: cannot slice the formation verdict; this bench covers nothing"
fi

# ---- the simulated psql: one answer per query, read from FX_* -------------
FULL_TRIGGERS='learning_events:learning_events_ajout_seul
learning_events:learning_events_sans_vidage
learning_quiz_attempts:learning_quiz_attempts_ajout_seul
learning_quiz_attempts:learning_quiz_attempts_sans_vidage
training_ex_antes:training_ex_antes_ajout_seul
training_ex_antes:training_ex_antes_sans_vidage
users:users_oublie_formation_reglage'
FULL_ENUMS='accord_testeur
auto_evaluation
exercice_joue
preference_modifiee
rappel
unite_completee
unite_deverrouillee
video_declaree_vue'
fx_answer() {
  local sql="$1" re="to_regclass[(]'public[.]([a-z_]+)'[)]" t
  if [[ "$sql" == *"_prisma_migrations"* ]]; then
    [[ "${FX_GATE:-1}" == ERR ]] && return 0
    if [[ "$sql" == *"migration_name = '20261111120000_formation_reglage'"* ]]; then
      echo "${FX_GATE:-1}"
    else
      echo 0
    fi
  elif [[ "$sql" == *"pg_trigger"* ]]; then
    [[ -n "${FX_TRIGGERS-$FULL_TRIGGERS}" ]] && printf '%s\n' "${FX_TRIGGERS-$FULL_TRIGGERS}"
    return 0
  elif [[ "$sql" == *"pg_enum"* ]]; then
    printf '%s\n' "${FX_ENUMS-$FULL_ENUMS}"
  elif [[ "$sql" == *"information_schema.tables"* ]]; then
    echo 42
  elif [[ "$sql" =~ $re ]]; then
    t="${BASH_REMATCH[1]}"
    if [[ " ${FX_MISSING:-} " == *" $t "* ]]; then echo -1; else echo "${FX_ROWS:-3}"; fi
  fi
}
export FULL_TRIGGERS FULL_ENUMS
export -f fx_answer

# unit run: env assignments in "$@", prints rc; the log lands in $TMP/unit.log
run_unit() {
  {
    printf 'set -uo pipefail\n'
    printf 'log() { printf "%%s\\n" "$*" >>%q; }\n' "$TMP/unit.log"
    printf 'drill_sql() { fx_answer "$1"; }\n'
    cat "$TMP/block.sh"
    printf '\nformation_verdict; printf "%%s" "$?"\n'
  } >"$TMP/unit.sh"
  : >"$TMP/unit.log"
  env "$@" bash "$TMP/unit.sh" 2>/dev/null
}
count() { grep -cE -- "$1" "$2" | tr -d ' '; }

echo
echo "-- the verdict, run from the shipped text with a simulated psql --"
expect "full formation copy passes" "0" "$(run_unit)"
expect "  and writes the row count of each of the 10 tables" "10" "$(count '^  formation table [a-z_]+: 3 rows$' "$TMP/unit.log")"
grep -qF 'formation: 10 tables, 7 triggers, 2 enum values present' "$TMP/unit.log" && ok "  and says what it found" || bad "  the summary line is missing"
expect "WITNESS: a copy without triggers (pre-data + data only) fails" "1" "$(run_unit FX_TRIGGERS=)"
expect "  and names all 7 lost triggers" "7" "$(count 'FAIL formation trigger .*MISSING' "$TMP/unit.log")"
expect "one trigger lost (users_oublie_formation_reglage) fails" "1" "$(run_unit "FX_TRIGGERS=$(head -6 <<<"$FULL_TRIGGERS")")"
expect "a trigger on the wrong table does not count" "1" "$(run_unit "FX_TRIGGERS=$(sed 's/^users:/learning_events:/' <<<"$FULL_TRIGGERS")")"
expect "one formation table absent fails" "1" "$(run_unit 'FX_MISSING=notion_refs')"
grep -qF 'FAIL formation table notion_refs: ABSENT' "$TMP/unit.log" && ok "  and names it" || bad "  the absent table is not named"
expect "enum value accord_testeur absent fails" "1" "$(run_unit "FX_ENUMS=$(grep -v accord_testeur <<<"$FULL_ENUMS")")"
expect "enum value exercice_joue absent fails" "1" "$(run_unit "FX_ENUMS=$(grep -v exercice_joue <<<"$FULL_ENUMS")")"
expect "copy older than the formation passes, not judged" "0" "$(run_unit FX_GATE=0)"
grep -qF 'copy older than the formation' "$TMP/unit.log" && ok "  and says so" || bad "  the pre-formation line is missing"
expect "  and queries no formation table" "0" "$(count 'formation table' "$TMP/unit.log")"
expect "an unreadable migrations answer fails closed" "1" "$(run_unit FX_GATE=ERR)"
expect "no _prisma_migrations table fails closed" "1" "$(run_unit FX_GATE=-1)"

# ---- the real script, end to end, off production ---------------------------
mkdir -p "$TMP/bin" "$TMP/backups" "$TMP/empty"
cat >"$TMP/bin/docker" <<'FAKE'
#!/usr/bin/env bash
# fake docker: run/rm/logs succeed, exec answers pg_isready, swallows the
# restore stream, and hands every `-c` query to fx_answer.
case "$1" in
  run | rm | logs) exit 0 ;;
  exec)
    shift
    [[ " $* " == *" pg_isready "* ]] && exit 0
    sql="" prev=""
    for a in "$@"; do
      [[ "$prev" == "-c" ]] && sql="$a"
      prev="$a"
    done
    if [[ -z "$sql" ]]; then
      cat >/dev/null
      exit 0
    fi
    fx_answer "$sql"
    exit 0
    ;;
esac
exit 1
FAKE
cat >"$TMP/bin/gpg" <<'FAKE'
#!/usr/bin/env bash
# fake gpg: writes a tiny gzip where --output says, nothing is decrypted.
out=""
prev=""
for a in "$@"; do
  [[ "$prev" == "--output" ]] && out="$a"
  prev="$a"
done
[[ -n "$out" ]] || exit 2
printf 'SELECT 1;\n' | gzip >"$out"
FAKE
chmod +x "$TMP/bin/docker" "$TMP/bin/gpg"
printf 'GPG_PASS_FILE=/dev/null\nCRON_LOG=%q\n' "$TMP/cron.log" >"$TMP/cron.env"
: >"$TMP/backups/fxmily-20261117-0130.sql.gz.gpg"

run_real() { # $1 script, $2 backup dir, rest: FX_* -> prints exit code
  local script="$1" dir="$2"
  shift 2
  : >"$TMP/cron.log"
  env -u HEALTHCHECK_PING_URL_RESTORE PATH="$TMP/bin:$PATH" RESTORE_DRILL_FORCE=1 \
    RESTORE_DRILL_CRON_ENV="$TMP/cron.env" RESTORE_DRILL_BACKUP_DIR="$dir" "$@" \
    bash "$script" >/dev/null 2>&1
  printf '%s' "$?"
}

echo
echo "-- the real script, with both variables, fake docker and gpg --"
expect "empty dump folder: exit 1" "1" "$(run_real "$TARGET" "$TMP/empty")"
grep -qF "no encrypted dump found in $TMP/empty" "$TMP/cron.log" && ok "  the folder came from RESTORE_DRILL_BACKUP_DIR and the log from RESTORE_DRILL_CRON_ENV" || bad "  the variables were not honoured"
expect "full formation copy: exit 0" "0" "$(run_real "$TARGET" "$TMP/backups")"
grep -qF 'PASS restore drill verified' "$TMP/cron.log" && ok "  PASS logged" || bad "  no PASS line"
expect "  with the 10 table counts" "10" "$(count 'formation table [a-z_]+: 3 rows' "$TMP/cron.log")"
expect "WITNESS without triggers: exit 5" "5" "$(run_real "$TARGET" "$TMP/backups" FX_TRIGGERS=)"
expect "  and no PASS line" "0" "$(count 'PASS restore drill' "$TMP/cron.log")"
expect "copy older than the formation: exit 0" "0" "$(run_real "$TARGET" "$TMP/backups" FX_GATE=0)"
grep -qF 'copy older than the formation' "$TMP/cron.log" && ok "  and the log says so" || bad "  no pre-formation line"

echo
echo "-- mutation controls: break the SHIPPED file, the bench must go red --"
mutate_unit() { # $1 sed expression; re-slices from the mutated copy
  sed "$1" "$TARGET" >"$TMP/mutated"
  cmp -s "$TARGET" "$TMP/mutated" && { echo NOT_APPLIED; return; }
  slice "$TMP/mutated" >"$TMP/block.sh" || { echo SLICE_FAILED; return; }
  echo applied
}
check_m() { # $1 label, $2 mutation state, $3 outcome, $4 outcome that would mean "not seen"
  if [[ "$2" == applied && "$3" != "$4" ]]; then ok "$1 (got <$3>)"; else bad "$1 NOT SEEN ($2, got <$3>)"; fi
}
m="$(mutate_unit 's/^FORMATION_TRIGGERS=($/FORMATION_TRIGGERS=() ; _was=(/')"
check_m "M1 emptying the trigger list lets the witness pass" "$m" "$(run_unit FX_TRIGGERS=)" 1
m="$(mutate_unit 's/^FORMATION_GATE_MIGRATION="20261111120000_formation_reglage"$/FORMATION_GATE_MIGRATION="20991231000000_other"/')"
check_m "M2 a wrong gate migration skips the judgement of the witness" "$m" "$(run_unit FX_TRIGGERS=)" 1
m="$(mutate_unit '/append-only guarantee lost/s/; failed=1$//')"
check_m "M3 a lost trigger that no longer fails lets the witness pass" "$m" "$(run_unit FX_TRIGGERS=)" 1
m="$(mutate_unit '/ABSENT or unreadable/s/; failed=1$//')"
check_m "M4 an absent table that no longer fails passes" "$m" "$(run_unit FX_MISSING=notion_refs)" 1
m="$(mutate_unit '/enum LearningEventKind/s/; failed=1$//')"
check_m "M5 a missing enum value that no longer fails passes" "$m" "$(run_unit "FX_ENUMS=$(grep -v accord_testeur <<<"$FULL_ENUMS")")" 1
sed 's/^if ! formation_verdict; then$/if ! true; then/' "$TARGET" >"$TMP/unwired"
if cmp -s "$TARGET" "$TMP/unwired"; then m=NOT_APPLIED; else m=applied; fi
check_m "M6 unwiring step 5b lets the real script pass the witness" "$m" "$(run_real "$TMP/unwired" "$TMP/backups" FX_TRIGGERS=)" 5

slice "$TARGET" >"$TMP/block.sh"
expect "restored: the real block still fails the witness" "1" "$(run_unit FX_TRIGGERS=)"

echo
if [[ "$FAIL" -eq 0 ]]; then
  echo "RESTORE DRILL FORMATION: PASSED ($PASS checks)"
else
  echo "RESTORE DRILL FORMATION: FAILED ($FAIL of $((PASS + FAIL)))"
fi
exit "$FAIL"
