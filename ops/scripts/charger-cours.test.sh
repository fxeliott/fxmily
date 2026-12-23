#!/usr/bin/env bash
# Bench for `charger-cours.sh`. It RUNS the shipped script against a fake
# `docker` (first in PATH) that answers `docker inspect` and plays `psql` inside
# `docker exec`: the fake records the bytes psql would have received, so "the
# file was played" or "nothing was played" is read, not assumed.
#
# The SQL fixture is written here by hand after chargeur.mjs `sql()` / `passe()`
# (BEGIN; temp tables; two INSERT ... SELECT lines carrying '<commit>', now();
# COMMIT;). That the REAL generator's output passes is proven at the rehearsal
# only (P7), never here: no node runs in this bench. The journal fixture holds
# what the real browser tool writes for this script: one `SQL_SHA256=` line
# among others; `seal` plays "the real pass was rerun on this file": a fresh
# journal, then a verdict that names its sha256.
#
# The mutation controls at the bottom edit a COPY of the shipped script (one
# guard turned into `true`) and re-run the witness that guard exists for: the
# witness must then be played. A mutation that does not change the text is a
# mute mutant and counts as a failure.
#
# Usage: bash ops/scripts/charger-cours.test.sh   (exit 0 = all OK)
#   CHARGER_COURS=<other script> runs the same bench against another copy.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${CHARGER_COURS:-$HERE/charger-cours.sh}"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ok() { PASS=$((PASS + 1)); printf '  [OK]   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
expect() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1 : expected <$2> got <$3>"; fi; }

[[ -r "$TARGET" ]] || { echo "cannot read $TARGET" >&2; exit 1; }

# ── fake docker (and the psql it runs) ───────────────────────────────────────
mkdir -p "$TMP/bin"
cat >"$TMP/bin/docker" <<'FAKE'
#!/usr/bin/env bash
case "$1" in
  inspect)
    [[ "${FAKE_PG_DOWN:-0}" == 1 ]] && exit 1
    echo true
    exit 0 ;;
  exec)
    shift
    stdin=0
    if [[ "$1" == "-i" ]]; then stdin=1; shift; fi
    shift # container
    printf 'exec %s\n' "$*" >>"$FAKE_LOG"
    [[ "$1" == "psql" ]] || exit 127
    if ((stdin)); then
      cat >"$FAKE_PLAYED"
      if [[ "${FAKE_PSQL_FAIL:-0}" == 1 ]]; then
        echo 'psql:<stdin>:4: ERROR:  relation "formation_contenus" does not exist' >&2
        exit 3
      fi
      printf 'ECRIT-CONTENU=1\nECRIT-NOTION=0\nARCHIVE-CONTENU=0\nARCHIVE-NOTION=0\n' | head -n "${FAKE_COUNTS:-4}"
      printf 'LU-CONTENU|carte|m0.exemple-1|h1|COURSEBODYHEX\n'
      exit 0
    fi
    [[ "${FAKE_RELIRE_FAIL:-0}" == 1 ]] && exit 2
    printf 'carte|m0.exemple-1|h1\ncarte|m0.exemple-2|h2\n'
    exit 0 ;;
esac
exit 64
FAKE
chmod +x "$TMP/bin/docker"
export PATH="$TMP/bin:$PATH"
export FAKE_LOG="$TMP/docker.log"
export FAKE_PLAYED="$TMP/played.sql"
export FXMILY_CHARGEMENTS="$TMP/chargements.tsv"
# On the server this journal exists before the script ever writes in it (the first load predates it).
printf '# journal fictif\n' >"$FXMILY_CHARGEMENTS"
T=$'\t'
EMPREINTE_ATTENDUE="$(printf 'carte|m0.exemple-1|h1\ncarte|m0.exemple-2|h2\n' | sha256sum | cut -d' ' -f1)"

C1=0123456789abcdef0123456789abcdef01234567
C2=89abcdef0123456789abcdef0123456789abcdef
# The commit of the course repository ; C1 is the parentless copy of its tree the real pass played (kb_version).
SRC=5ca1ab1e5ca1ab1e5ca1ab1e5ca1ab1e5ca1ab1e
TREE=fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210
HAND=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa

# A fictitious course file in the shape chargeur.mjs writes ($1 = its commit).
mk_sql() {
  printf '%s\n' 'BEGIN;'
  printf '%s\n' 'CREATE TEMP TABLE lot_c ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset($c0f0f0f0f0f0$[{"family":"carte","content_key":"m0.exemple-1","module_id":"m0","body":{"texte":"texte fictif"},"hash":"h1"}]$c0f0f0f0f0f0$::jsonb) AS x(family text, content_key text, module_id text, body jsonb, hash text);'
  printf '%s\n' 'CREATE TEMP TABLE lot_n ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset($c0f0f0f0f0f1$[]$c0f0f0f0f0f1$::jsonb) AS x(notion_id text, module_id text, body jsonb, hash text);'
  printf '%s\n' 'WITH e AS (INSERT INTO formation_contenus (id, family, content_key, module_id, body, hash, kb_version, loaded_at)'
  printf '%s\n' "  SELECT gen_random_uuid()::text, family, content_key, module_id, body, hash, '$1', now() FROM lot_c"
  printf '%s\n' '  ON CONFLICT (family, content_key) DO UPDATE SET hash = EXCLUDED.hash'
  printf '%s\n' "  RETURNING 1) SELECT 'ECRIT-CONTENU=' || count(*) FROM e;"
  printf '%s\n' 'WITH e AS (INSERT INTO notion_refs (id, notion_id, module_id, body, hash, kb_version, loaded_at)'
  printf '%s\n' "  SELECT gen_random_uuid()::text, notion_id, module_id, body, hash, '$1', now() FROM lot_n"
  printf '%s\n' '  ON CONFLICT (notion_id) DO UPDATE SET hash = EXCLUDED.hash'
  printf '%s\n' "  RETURNING 1) SELECT 'ECRIT-NOTION=' || count(*) FROM e;"
  printf '%s\n' "WITH a AS (UPDATE formation_contenus t SET retired_at = now() WHERE t.retired_at IS NULL AND (${2:-module_id = 'm0'}) AND NOT EXISTS (SELECT 1 FROM lot_c l WHERE l.family = t.family AND l.content_key = t.content_key) RETURNING 1) SELECT 'ARCHIVE-CONTENU=' || count(*) FROM a;"
  printf '%s\n' "SELECT 'LU-CONTENU|' || family FROM formation_contenus WHERE retired_at IS NULL AND module_id = 'm0';"
  printf '%s\n' 'COMMIT;'
}
D="$TMP/lot"
mkdir -p "$D"
sha() { sha256sum <"$1" | cut -d' ' -f1; }
# $1 course commit, $2 JOURNAL_SHA256 (default: the sha256 of the journal on disk)
mk_verdict() {
  printf 'ARBRE_APP=%s\nCOURS_COMMIT=%s\nVERDICT=COMPLET\nDESSINS_VRAI_COURS=PASS\nDESSINS_DEFAUTS=0\nJOURNAL_SHA256=%s\n' \
    "$TREE" "$1" "${2:-$(sha "$D/journal.txt")}"
}
# The real pass rerun on the current file: its journal, then its verdict.
seal() {
  printf 'PASSE=vrai-navigateur (banc fictif)\ncours_commit=%s\nSQL_SHA256=%s\nDESSINS=PASS\n' "$SRC" "$(sha "$D/cours.sql")" >"$D/journal.txt"
  mk_verdict "$C1" >"$D/verdict.txt"
}
fresh() { mk_sql "$C1" >"$D/cours.sql"; seal; }

RC=0
OUT=""
ERR=""
run() {
  rm -f "$FAKE_PLAYED"
  : >"$FAKE_LOG"
  OUT="$(bash "${SCRIPT:-$TARGET}" "$@" 2>"$TMP/stderr")"
  RC=$?
  ERR="$(cat "$TMP/stderr")"
}
load() { run "$D/cours.sql" "$D/verdict.txt" "$D/journal.txt"; }
PLAY_LINE='^exec psql -X -q -At -v ON_ERROR_STOP=1 -U fxmily -d fxmily$'
played() { if [[ -f "$FAKE_PLAYED" ]]; then echo yes; else echo no; fi; }

echo "charger-cours.sh"
# ── 1. green pass ────────────────────────────────────────────────────────────
fresh
load
expect "green : exit 0" 0 "$RC"
expect "green : psql received the file byte for byte" same "$(cmp -s "$D/cours.sql" "$FAKE_PLAYED" && echo same || echo differ)"
expect "green : the play runs psql with ON_ERROR_STOP=1" 1 "$(grep -c -- "$PLAY_LINE" "$FAKE_LOG")"
expect "green : the four counts are shown" 1 "$(grep -c '^ECRIT-CONTENU=1$' <<<"$OUT")"
expect "green : content fingerprint read back" "EMPREINTE_CONTENU=$EMPREINTE_ATTENDUE" "$(grep '^EMPREINTE_CONTENU=' <<<"$OUT")"
expect "green : no course body printed" 0 "$(grep -c 'COURSEBODYHEX' <<<"$OUT$ERR")"

# ── 1b. the journal of the loads: the commit of every load is kept ───────────
CHARGE_LINE="^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z"
expect "green : one line in the journal of the loads" 1 "$(grep -c "$T" "$FXMILY_CHARGEMENTS")"
expect "green : its hour, the commit of the course repository, the module, the file, the base, kb_version" 1 \
  "$(grep -cE "$CHARGE_LINE"$'\t'"$SRC"$'\tm0\t'"$(sha "$D/cours.sql")"$'\tfxmily-postgres/fxmily\t'"$C1"'$' "$FXMILY_CHARGEMENTS")"
mk_sql "$C1" "family IN ('carte', 'banque-tests')" >"$D/cours.sql" && seal
load
expect "a second load, the whole course : a second line, the first kept" "0 2 tous" \
  "$RC $(grep -c "$T" "$FXMILY_CHARGEMENTS") $(tail -n 1 "$FXMILY_CHARGEMENTS" | cut -f3)"
fresh
FXMILY_CHARGEMENTS="$TMP/absent/chargements.tsv" load
expect "the journal of the loads cannot be written : exit 2, nothing played" "2 no" "$RC $(played)"
FXMILY_CHARGEMENTS="$TMP" load
expect "it is a folder : exit 2, nothing played" "2 no" "$RC $(played)"
ABSENT="$TMP/jamais-pose.tsv"
FXMILY_CHARGEMENTS="$ABSENT" load
expect "production, no journal yet : a load before it is missing, nothing played nor created" "2 no no" \
  "$RC $(played) $([[ -e "$ABSENT" ]] && echo yes || echo no)"
: >"$ABSENT"
FXMILY_CHARGEMENTS="$ABSENT" load
expect "production, an empty journal : the same" "2 no" "$RC $(played)"
# A rehearsal sets the base and nothing else, as the day program does.
OPT="$TMP/opt"
repeter() {
  local garde="$FXMILY_CHARGEMENTS"
  rm -rf "$OPT"; mkdir -p "$OPT"; printf '# journal fictif\n' >"$OPT/chargements-cours.tsv"
  unset FXMILY_CHARGEMENTS
  FXMILY_DIR="$OPT" FXMILY_PG_DB=repetition load
  export FXMILY_CHARGEMENTS="$garde"
}
repeter
expect "rehearsal on another base : played, its line beside, the journal of the members untouched" "0 1 0" \
  "$RC $(grep -c "$T"fxmily-postgres/repetition"$T" "$OPT/chargements-cours.essai.tsv" 2>/dev/null) $(grep -c "$T" "$OPT/chargements-cours.tsv")"
fresh
sed -i '/^cours_commit=/d' "$D/journal.txt"; mk_verdict "$C1" >"$D/verdict.txt"
load
expect "the pass names no commit of the course repository : refused, nothing played" "1 no" "$RC $(played)"
fresh
printf 'cours_commit=%s\n' "$C2" >>"$D/journal.txt"; mk_verdict "$C1" >"$D/verdict.txt"
load
expect "it names two of them : refused, nothing played" "1 no" "$RC $(played)"
fresh
FAKE_PSQL_FAIL=1 load
expect "psql fails : no line, nothing was loaded" 2 "$(grep -c "$T" "$FXMILY_CHARGEMENTS")"
fresh
FAKE_COUNTS=3 load
expect "committed, a count missing : the load is kept all the same" 3 "$(grep -c "$T" "$FXMILY_CHARGEMENTS")"

# ── 2. P11 b: the verdict, its journal, and the SQL the journal names ────────
fresh
mk_verdict "$C1" "$HAND" >"$D/verdict.txt"
load
expect "hand-written verdict (JOURNAL_SHA256 of no journal) : refused (1), nothing played" "1 no" "$RC $(played)"
expect "hand-written verdict : refused by the journal" 1 "$(grep -c '^\[REFUS\] journal : empreinte' <<<"$ERR")"

fresh
printf 'NOTE=retouche\n' >>"$D/journal.txt"
load
expect "journal retouched after the verdict : refused (1), nothing played" "1 no" "$RC $(played)"
expect "journal retouched : refused by the journal" 1 "$(grep -c '^\[REFUS\] journal : empreinte' <<<"$ERR")"

fresh
rm "$D/journal.txt"
load
expect "journal absent : refused (1), nothing played" "1 no" "$RC $(played)"

fresh
sed -i 's/texte fictif/texte fictiF/' "$D/cours.sql"
(cd "$D" && sha256sum cours.sql >cours.sql.sha256)
load
expect "SQL retouched and resealed beside it : refused (1), nothing played" "1 no" "$RC $(played)"
expect "SQL retouched : refused by the SQL_SHA256 of the journal" 1 "$(grep -c 'empreinte du fichier .*, le vrai navigateur a joue' <<<"$ERR")"

fresh
printf 'SQL_SHA256=%s\n' "$(sha "$D/cours.sql")" >>"$D/journal.txt"
mk_verdict "$C1" >"$D/verdict.txt"
load
expect "a journal with two SQL_SHA256 lines : refused (1), nothing played" "1 no" "$RC $(played)"

fresh
grep -v '^SQL_SHA256=' "$D/journal.txt" >"$D/j" && mv "$D/j" "$D/journal.txt"
mk_verdict "$C1" >"$D/verdict.txt"
load
expect "a journal without SQL_SHA256 : refused (1), nothing played" "1 no" "$RC $(played)"

# ── 3. a verdict of another course commit ────────────────────────────────────
fresh
mk_verdict "$C2" >"$D/verdict.txt"
load
expect "verdict of another commit : refused (1)" 1 "$RC"
expect "verdict of another commit : nothing played" no "$(played)"
expect "verdict of another commit : named" 1 "$(grep -c "porte le cours $C1, le verdict juge $C2" <<<"$ERR")"

# ── 4. a file without COMMIT (cut short), the pass rerun on it ───────────────
fresh
head -n -1 "$D/cours.sql" >"$D/x" && mv "$D/x" "$D/cours.sql" && seal
load
expect "no COMMIT : refused (1)" 1 "$RC"
expect "no COMMIT : nothing played" no "$(played)"

# ── 5. the verdict format, strict ────────────────────────────────────────────
verdict_case() { # $1 label ; the verdict text is in $TMP/v.txt (no pipeline: a subshell loses the counters)
  fresh
  cp "$TMP/v.txt" "$D/verdict.txt"
  load
  expect "verdict $1 : refused (1)" 1 "$RC"
  expect "verdict $1 : nothing played" no "$(played)"
}
fresh
{ mk_verdict "$C1"; echo "VERDICT=COMPLET"; } >"$TMP/v.txt"; verdict_case "with a duplicate line"
mk_verdict "$C1" | grep -v '^JOURNAL_SHA256=' >"$TMP/v.txt"; verdict_case "missing a key"
mk_verdict "$C1" | sed 's/^VERDICT=COMPLET$/VERDICT=PARTIEL/' >"$TMP/v.txt"; verdict_case "not COMPLET"
mk_verdict "$C1" | sed 's/^DESSINS_DEFAUTS=0$/DESSINS_DEFAUTS=2/' >"$TMP/v.txt"; verdict_case "with drawing defects"
{ mk_verdict "$C1"; echo "AUTRE=1"; } >"$TMP/v.txt"; verdict_case "with an unknown key"
mk_verdict "$C1" | sed 's/$/\r/' >"$TMP/v.txt"; verdict_case "in CRLF"
mk_verdict "$C1" | sed 's/^ARBRE_APP=.*$/ARBRE_APP=fedcba9876543210fedcba9876543210fedcba98/' >"$TMP/v.txt"
verdict_case "with a 40-hex ARBRE_APP (the old definition)"

# ── 6. more than one transaction, psql failing, after-checks, environment ────
fresh
sed -i '2i COMMIT;' "$D/cours.sql" && seal
load
expect "a COMMIT; in the middle : refused (1)" 1 "$RC"
fresh
FAKE_PSQL_FAIL=1 load
expect "psql fails : exit 3" 3 "$RC"
expect "psql fails : its error is shown" 1 "$(grep -c 'ERROR:  relation' <<<"$ERR")"
expect "psql fails : says nothing is loaded" 1 "$(grep -c "rien n'est charge" <<<"$ERR")"
expect "psql fails : no fingerprint claimed" 0 "$(grep -c '^EMPREINTE_CONTENU=' <<<"$OUT")"
fresh
FAKE_COUNTS=3 load
expect "committed, a count missing : exit 4, the file was played" "4 yes" "$RC $(played)"
expect "committed, a count missing : says the course IS loaded" 1 "$(grep -c 'le cours EST charge' <<<"$ERR")"
fresh
FAKE_RELIRE_FAIL=1 load
expect "committed, the read back fails : exit 4" 4 "$RC"
expect "committed, the read back fails : says the course IS loaded" 1 "$(grep -c 'le cours EST charge' <<<"$ERR")"
FAKE_RELIRE_FAIL=1 run --empreinte
expect "--empreinte, the read fails : exit 3, nothing written" "3 no" "$RC $(played)"
fresh
FAKE_PG_DOWN=1 load
expect "container down : exit 2, nothing played" "2 no" "$RC $(played)"
run "$D/cours.sql" "$D/verdict.txt"
expect "two arguments (no journal) : usage, exit 2, nothing played" "2 no" "$RC $(played)"
run --empreinte
expect "--empreinte : exit 0, nothing played" "0 no" "$RC $(played)"
expect "--empreinte : same fingerprint" "EMPREINTE_CONTENU=$EMPREINTE_ATTENDUE" "$(grep '^EMPREINTE_CONTENU=' <<<"$OUT")"

# ── 7. mutation controls on a copy of the shipped script ─────────────────────
echo "mutants (each must let its witness be played, or change its exit)"
mutate() { # $1 exact text of the guard, $2 replacement
  local s m
  s="$(cat "$TARGET")"
  m="${s/"$1"/"$2"}"
  if [[ "$m" == "$s" ]]; then bad "mute mutant (text not found) : $1"; return 1; fi
  printf '%s\n' "$m" >"$TMP/mutant.sh"
}
if mutate '[[ "$jlue" == "${vu[JOURNAL_SHA256]}" ]]' 'true'; then
  fresh; mk_verdict "$C1" "$HAND" >"$D/verdict.txt"
  SCRIPT="$TMP/mutant.sh" load
  expect "M1 journal compare removed : the hand-written verdict is played" "0 yes" "$RC $(played)"
fi
if mutate '[[ "$lue" == "$joue" ]]' 'true'; then
  fresh; sed -i 's/texte fictif/texte fictiF/' "$D/cours.sql"
  SCRIPT="$TMP/mutant.sh" load
  expect "M2 SQL_SHA256 compare removed : the retouched file is played" "0 yes" "$RC $(played)"
fi
if mutate '[[ "$kb" == "$COURS_COMMIT" ]]' 'true'; then
  fresh; mk_verdict "$C2" >"$D/verdict.txt"
  SCRIPT="$TMP/mutant.sh" load
  expect "M3 commit compare removed : the other commit is played" "0 yes" "$RC $(played)"
fi
if mutate '[[ "$(tail -n 1 -- "$COPIE")" == "COMMIT;" ]]' 'true'; then
  fresh; echo "SELECT 1;" >>"$D/cours.sql"; seal
  SCRIPT="$TMP/mutant.sh" load
  expect "M4 last-line check removed : a file not ending in COMMIT; is played" "0 yes" "$RC $(played)"
  SCRIPT="" load
  expect "M4 witness on the shipped script : refused" "1 no" "$RC $(played)"
fi
if mutate '"$(grep -cx '"'"'COMMIT;'"'"' -- "$COPIE")" -eq 1' '1 -eq 1'; then
  fresh; sed -i '2i COMMIT;' "$D/cours.sql"; seal
  SCRIPT="$TMP/mutant.sh" load
  expect "M5 COMMIT count removed : a split transaction is played" "0 yes" "$RC $(played)"
fi
if mutate '-v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" <"$COPIE"' '-U "$PG_USER" -d "$PG_DB" <"$COPIE"'; then
  fresh
  SCRIPT="$TMP/mutant.sh" load
  expect "M6 ON_ERROR_STOP removed : the green check goes red" 0 "$(grep -c -- "$PLAY_LINE" "$FAKE_LOG")"
fi
if mutate 'relire 4 "$DEJA_CHARGE"' 'relire 3 "$DEJA_CHARGE"'; then
  fresh
  FAKE_RELIRE_FAIL=1 SCRIPT="$TMP/mutant.sh" load
  expect "M7 read-back failure after COMMIT coded 3 : exit 3, not 4" 3 "$RC"
fi

if mutate '"$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SOURCE"' '"$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${SOURCE:0:12}"'; then
  fresh; printf '# journal fictif\n' >"$FXMILY_CHARGEMENTS"
  SCRIPT="$TMP/mutant.sh" load
  expect "M8 the commit cut short : the whole commit is no longer kept" "1 0" \
    "$(grep -c "$T" "$FXMILY_CHARGEMENTS") $(grep -c "$SRC" "$FXMILY_CHARGEMENTS")"
fi
if mutate '[[ -s "$CHARGEMENTS" ]]' 'true'; then
  fresh; rm -f "$ABSENT"
  FXMILY_CHARGEMENTS="$ABSENT" SCRIPT="$TMP/mutant.sh" load
  expect "M9 the journal may start by itself : played, the first load is lost" "0 yes" "$RC $(played)"
fi
if mutate 'essai=".essai"' 'essai=""'; then
  fresh; SCRIPT="$TMP/mutant.sh" repeter
  expect "M10 a rehearsal has no file of its own : it writes in the journal of the members" 1 "$(grep -c "$T" "$OPT/chargements-cours.tsv")"
fi

echo "Pass: $PASS  Fail: $FAIL"
[[ "$FAIL" -eq 0 ]]
