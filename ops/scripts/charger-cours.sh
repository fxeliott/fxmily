#!/usr/bin/env bash
# charger-cours.sh — load ONE course SQL file into the production postgres.
#
# The file is the one `scripts/pedagogie/chargeur.mjs --module <m> --sql <file>`
# writes on the pinned commit of the course (the loader itself only ever talks to
# the shadow base; this script is the one road to another base). The file played
# here is, byte for byte, the one the real browser pass played: that is the point.
#
# Order, and nothing is written before the last check passes:
#   1. the SQL file and the journal are copied to a private temp dir, and ONLY
#      the copies are used from here on (a file changed during the run is never
#      the one judged nor the one played);
#   2. the verdict of the real browser pass (`docs/pedagogie/verdict-navigateur.txt`
#      format: exactly the six KEY=value lines, each once, nothing else) is
#      COMPLET;
#   3. the journal of that pass (third argument, copied from the session folder
#      of the pass) is the one the verdict names: its sha256 equals
#      JOURNAL_SHA256; and the SQL file is the one that pass played: the journal
#      carries exactly one line `SQL_SHA256=<64 hex>` (written by the real
#      browser tool) and it equals the sha256 of the copy. A verdict written by
#      hand names no real journal; a SQL file retouched after the pass is not
#      the one its journal names. No fingerprint travelling next to the file is
#      trusted any more: it proves the transport, never the origin;
#   4. the verdict's COURS_COMMIT is the course commit the SQL writes as
#      `kb_version` (chargeur.mjs `passe()`: the two INSERT ... SELECT lines,
#      `'<commit>', now() FROM lot_c` and `... FROM lot_n`). That commit is the
#      parentless copy of the course the real browser played: it is not in the
#      course repository. The journal of the pass names the commit of the
#      repository it copied (`cours_commit=`, exactly one line);
#   5. the file is one transaction: first line `BEGIN;`, last line `COMMIT;`,
#      each exactly once (a file of the `--annule` / `--comparer` modes ends in
#      ROLLBACK and is refused);
#   6. it is played in the postgres container by `psql -v ON_ERROR_STOP=1`: the
#      first error stops psql, the connection closes, the transaction rolls back;
#      psql exiting 0 means the COMMIT went through;
#   7. the served content is read back and fingerprinted (sha256 of the rows
#      family|content_key|hash, retired_at IS NULL, sorted in the C collation so
#      two bases with different collations compare). The same query run on the
#      shadow base must give the same EMPREINTE_CONTENU.
#
# Every load leaves one line in the journal of the loads (FXMILY_CHARGEMENTS),
# as soon as psql has succeeded: UTC hour, commit of the course repository
# (`cours_commit` of the journal of the pass), scope (`tous` or the module),
# sha256 of the SQL file, container/base, `kb_version` (what the rows of the base
# carry), separated by tabs. A card or a
# question replaced by a load has its former text nowhere else than in the course
# repository at the commit of the load that carried it: this journal says which
# one served when, and `chargeur.mjs --chargements <copy>` reads it to refuse a
# retired question name that comes back for another question. Append only, never
# rewritten ; a journal that cannot be written refuses the load before anything is
# played. In production it never starts by itself: the first load
# predates it, so an absent or empty journal is one whose loads are lost, and it
# refuses too. A load on any other base (a rehearsal) writes beside it,
# `chargements-cours.essai.tsv`, never in the journal of what members were served.
#
# Limit, said once: a forger who also writes a journal with the right
# SQL_SHA256 passes; what stops him is that the journal is taken from the
# session folder of the real pass, and its sha256 is committed in the verdict.
#
# The SQL carries the private course text. The script prints none of it: from
# the psql output only the counts the file prints itself (ECRIT-*, ARCHIVE-*)
# are shown. On a psql error its ERROR/FATAL/DETAIL lines are shown, cut at 300
# characters: a DETAIL line can quote a fragment of the file (a JSON token), on
# the server terminal only, never in a log that leaves it.
#
# Usage:
#   bash ops/scripts/charger-cours.sh <file.sql> <verdict-navigateur.txt> <journal>
#   bash ops/scripts/charger-cours.sh --empreinte   # step 7 only, nothing written:
#     the same read back on any base (the shadow one: set the three env below)
#
# Exit codes: 0 loaded and read back ; 1 refused, nothing played ;
#             2 usage or environment (missing SQL or verdict, docker, container) ;
#             3 psql failed: the transaction rolled back, nothing is loaded
#               (with --empreinte: the read failed; it never writes) ;
#             4 psql SUCCEEDED: the transaction is COMMITTED and the course IS
#               loaded, but a check after it failed (the four counts, or the
#               read back). Check with --empreinte before anything else.
#
# Env overrides (rarely needed):
#   FXMILY_PG_CT    postgres container (default fxmily-postgres)
#   FXMILY_PG_USER  database user      (default fxmily)
#   FXMILY_PG_DB    database           (default fxmily)
#   FXMILY_CHARGEMENTS  journal of the loads
#                   (default ${FXMILY_DIR:-/opt/fxmily}/chargements-cours.tsv,
#                   chargements-cours.essai.tsv on another base)
set -euo pipefail

readonly PG_CT="${FXMILY_PG_CT:-fxmily-postgres}"
readonly PG_USER="${FXMILY_PG_USER:-fxmily}"
readonly PG_DB="${FXMILY_PG_DB:-fxmily}"
readonly BASE="$PG_CT/$PG_DB"
readonly PRODUCTION="fxmily-postgres/fxmily" # chargeur.mjs reads the same (BASE_PRODUCTION)
essai=""
[[ "$BASE" == "$PRODUCTION" ]] || essai=".essai"
readonly CHARGEMENTS="${FXMILY_CHARGEMENTS:-${FXMILY_DIR:-/opt/fxmily}/chargements-cours${essai}.tsv}"
readonly EMPREINTE_SQL='SELECT family, content_key, hash FROM formation_contenus WHERE retired_at IS NULL ORDER BY family COLLATE "C", content_key COLLATE "C"'

refuse() {
  echo "[REFUS] $1 (rien n'est joue)" >&2
  exit 1
}
aveugle() {
  echo "[ERROR] $1" >&2
  exit 2
}

command -v docker >/dev/null 2>&1 || aveugle "docker introuvable (a lancer sur le serveur)"
conteneur_pret() {
  [[ "$(docker inspect -f '{{.State.Running}}' "$PG_CT" 2>/dev/null </dev/null)" == "true" ]] ||
    aveugle "conteneur $PG_CT absent ou arrete (FXMILY_PG_CT)"
}
# Step 7, shared by the load and by --empreinte: one procedure on both bases.
# $1 exit code if the read fails, $2 what that failure means.
relire() {
  local lignes
  if ! lignes="$(docker exec "$PG_CT" psql -X -At -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" -c "$EMPREINTE_SQL" </dev/null)"; then
    echo "[ECHEC] relecture du contenu impossible$2" >&2
    exit "$1"
  fi
  echo "LIGNES_SERVIES=$(printf '%s\n' "$lignes" | grep -c . || true)"
  echo "EMPREINTE_CONTENU=$(printf '%s\n' "$lignes" | sha256sum | cut -d' ' -f1)"
}
readonly DEJA_CHARGE=" ; psql a reussi : la transaction est VALIDEE, le cours EST charge. Verifier par --empreinte, ne pas rejouer a l'aveugle"

if [[ $# -eq 1 && "$1" == "--empreinte" ]]; then
  command -v sha256sum >/dev/null 2>&1 || aveugle "sha256sum introuvable"
  conteneur_pret
  relire 3 " (rien n'a ete ecrit)"
  exit 0
fi
if [[ $# -ne 3 ]]; then
  sed -n '2,/^set -euo pipefail$/{/^#/p}' "$0" >&2
  exit 2
fi
readonly SQL="$1"
readonly VERDICT_FILE="$2"
readonly JOURNAL="$3"

[[ -f "$SQL" && -r "$SQL" ]] || aveugle "fichier SQL illisible : $SQL"
[[ -f "$VERDICT_FILE" && -r "$VERDICT_FILE" ]] || aveugle "verdict illisible : $VERDICT_FILE"
command -v sha256sum >/dev/null 2>&1 || aveugle "sha256sum introuvable"
[[ -f "$JOURNAL" && -r "$JOURNAL" ]] || refuse "journal du vrai navigateur absent ou illisible : $JOURNAL"

umask 077
TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT
readonly COPIE="$TMPD/cours.sql"
readonly JCOPIE="$TMPD/journal"
cp -- "$SQL" "$COPIE"
cp -- "$JOURNAL" "$JCOPIE"
lue="$(sha256sum -- "$COPIE" | cut -d' ' -f1)"

# --- 2. the verdict, strict format ----------------------------------------------
declare -A vu=()
n=0
while IFS= read -r ligne || [[ -n "$ligne" ]]; do
  n=$((n + 1))
  [[ "$ligne" =~ ^([A-Z0-9_]+)=(.*)$ ]] || refuse "verdict ligne $n : CLE=valeur attendu"
  cle="${BASH_REMATCH[1]}"
  val="${BASH_REMATCH[2]}"
  case "$cle" in
    ARBRE_APP | JOURNAL_SHA256) [[ "$val" =~ ^[0-9a-f]{64}$ ]] ;;
    COURS_COMMIT) [[ "$val" =~ ^[0-9a-f]{40}$ ]] ;;
    VERDICT) [[ "$val" == "COMPLET" ]] ;;
    DESSINS_VRAI_COURS) [[ "$val" == "PASS" ]] ;;
    DESSINS_DEFAUTS) [[ "$val" == "0" ]] ;;
    *) refuse "verdict ligne $n : cle inconnue $cle" ;;
  esac || refuse "verdict ligne $n : valeur refusee pour $cle"
  [[ -z "${vu[$cle]:-}" ]] || refuse "verdict : $cle en double"
  vu[$cle]="$val"
done <"$VERDICT_FILE"
for cle in ARBRE_APP COURS_COMMIT VERDICT DESSINS_VRAI_COURS DESSINS_DEFAUTS JOURNAL_SHA256; do
  [[ -n "${vu[$cle]:-}" ]] || refuse "verdict : $cle absent"
done
readonly COURS_COMMIT="${vu[COURS_COMMIT]}"

# --- 3. the journal the verdict names, and the SQL the journal names ------------
jlue="$(sha256sum -- "$JCOPIE" | cut -d' ' -f1)"
[[ "$jlue" == "${vu[JOURNAL_SHA256]}" ]] ||
  refuse "journal : empreinte $jlue, le verdict nomme ${vu[JOURNAL_SHA256]} (verdict ou journal d'une autre passe)"
sqls="$(grep -E '^SQL_SHA256=' -- "$JCOPIE" || true)"
[[ "$(printf '%s\n' "$sqls" | grep -c .)" -eq 1 ]] || refuse "journal : une et une seule ligne SQL_SHA256= attendue"
[[ "$sqls" =~ ^SQL_SHA256=([0-9a-f]{64})$ ]] || refuse "journal : SQL_SHA256=<64 hexa> attendu"
joue="${BASH_REMATCH[1]}"
[[ "$lue" == "$joue" ]] || refuse "empreinte du fichier $lue, le vrai navigateur a joue $joue"
sources="$(grep -E '^cours_commit=' -- "$JCOPIE" || true)"
[[ "$sources" =~ ^cours_commit=([0-9a-f]{40})$ ]] ||
  refuse "journal : une et une seule ligne cours_commit=<40 hexa> attendue (le commit du depot du cours)"
readonly SOURCE="${BASH_REMATCH[1]}"

# --- 4. the course commit -------------------------------------------------------
kbs="$(sed -nE "s/^  SELECT gen_random_uuid\(\)::text, .*, hash, '([^']*)', now\(\) FROM lot_[cn]$/\1/p" -- "$COPIE")"
[[ "$(printf '%s\n' "$kbs" | grep -c .)" -eq 2 ]] || refuse "le fichier ne porte pas les deux lignes kb_version du chargeur"
while IFS= read -r kb; do
  [[ "$kb" == "$COURS_COMMIT" ]] || refuse "le fichier porte le cours $kb, le verdict juge $COURS_COMMIT"
done <<<"$kbs"

# --- 5. one transaction ---------------------------------------------------------
[[ "$(head -n 1 -- "$COPIE")" == "BEGIN;" ]] || refuse "le fichier ne commence pas par BEGIN;"
[[ "$(tail -n 1 -- "$COPIE")" == "COMMIT;" ]] || refuse "le fichier ne finit pas par COMMIT;"
[[ "$(grep -cx 'BEGIN;' -- "$COPIE")" -eq 1 && "$(grep -cx 'COMMIT;' -- "$COPIE")" -eq 1 ]] ||
  refuse "le fichier porte plus d'un BEGIN; ou d'un COMMIT;"

# --- 6. play it -----------------------------------------------------------------
conteneur_pret
# The scope as chargeur.mjs `passe()` writes it: one module, or the closed list of families.
portee="$(sed -nE "s/^WITH a AS \(UPDATE formation_contenus t SET .* AND \(module_id = '([a-z0-9-]+)'\) AND NOT EXISTS .*$/\1/p" -- "$COPIE")"
[[ "$BASE" != "$PRODUCTION" ]] || [[ -s "$CHARGEMENTS" ]] ||
  aveugle "journal des chargements absent ou vide : $CHARGEMENTS ; y poser d'abord les chargements deja joues ; rien n'est joue"
{ : >>"$CHARGEMENTS"; } 2>/dev/null ||
  aveugle "journal des chargements impossible a ecrire : $CHARGEMENTS (FXMILY_CHARGEMENTS) ; rien n'est joue"

echo "Cours $COURS_COMMIT, fichier $(basename -- "$SQL") ($lue)"
if ! sortie="$(docker exec -i "$PG_CT" psql -X -q -At -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" <"$COPIE" 2>"$TMPD/err")"; then
  grep -E 'ERROR|FATAL|DETAIL' "$TMPD/err" | cut -c1-300 >&2 || true
  echo "[ECHEC] psql a echoue : transaction annulee, rien n'est charge" >&2
  exit 3
fi
# The transaction is committed: its line first, whatever the checks below say.
printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SOURCE" "${portee:-tous}" "$lue" \
  "$BASE" "$COURS_COMMIT" >>"$CHARGEMENTS" || {
  echo "[ECHEC] journal des chargements : la ligne de $COURS_COMMIT n'est pas ecrite$DEJA_CHARGE" >&2
  exit 4
}
comptes="$(printf '%s\n' "$sortie" | grep -E '^(ECRIT|ARCHIVE)-(CONTENU|NOTION)=[0-9]+$' || true)"
if [[ "$(printf '%s\n' "$comptes" | grep -c .)" -ne 4 ]]; then
  echo "[ECHEC] psql n'a pas imprime les quatre comptes du fichier$DEJA_CHARGE" >&2
  exit 4
fi
printf '%s\n' "$comptes"

# --- 7. read the served content back --------------------------------------------
relire 4 "$DEJA_CHARGE"
