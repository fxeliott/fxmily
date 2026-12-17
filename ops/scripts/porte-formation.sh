#!/usr/bin/env bash
# Formation gate (B2 / P11 a): no production image is built unless the real
# browser pass has judged THESE image inputs. Run by the `porte-formation` job
# of .github/workflows/deploy.yml; `build-and-push` needs it.
#
# Reads <repo root>/docs/pedagogie/verdict-navigateur.txt, written by the real
# browser tool only, LF line endings, exactly these six lines in any order:
#   ARBRE_APP=<64 hex>   output of ops/scripts/arbre-image.sh: one sha256 of the
#                        image inputs at HEAD (the list lives in that script);
#                        the TREES, not the commit, so committing the verdict
#                        does not make it stale
#   COURS_COMMIT=<40 hex>
#   VERDICT=COMPLET
#   DESSINS_VRAI_COURS=PASS
#   DESSINS_DEFAUTS=0
#   JOURNAL_SHA256=<64 hex>
# Refused: file absent, a line missing, a line twice, another value, any other
# line (blank lines included), CR characters, or ARBRE_APP different from what
# <repo root>/ops/scripts/arbre-image.sh prints. Every fault is listed.
#
# Limit, said once: a file in the repo is a declaration, anyone can write it.
# This gate refuses the omission and the drift (an image input changed since
# the pass); the course load (ops/scripts/charger-cours.sh, P11 b) refuses a
# verdict whose JOURNAL_SHA256 is not the journal of the pass.
#
# Usage: porte-formation.sh <repo root>   exit 0 PASS, 1 refused, 2 usage
# Bench: ops/scripts/porte-formation.test.sh
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage: porte-formation.sh <repo root>" >&2
  exit 2
fi
ROOT="$1"
FILE="$ROOT/docs/pedagogie/verdict-navigateur.txt"

declare -A RULE=(
  [ARBRE_APP]='^[0-9a-f]{64}$'
  [COURS_COMMIT]='^[0-9a-f]{40}$'
  [VERDICT]='^COMPLET$'
  [DESSINS_VRAI_COURS]='^PASS$'
  [DESSINS_DEFAUTS]='^0$'
  [JOURNAL_SHA256]='^[0-9a-f]{64}$'
)
ORDER=(ARBRE_APP COURS_COMMIT VERDICT DESSINS_VRAI_COURS DESSINS_DEFAUTS JOURNAL_SHA256)
declare -A SEEN=()
declare -A VAL=()
FAULTS=()
tree=""
fault() { FAULTS+=("$1"); }

if [ ! -f "$FILE" ]; then
  fault "verdict absent: $FILE (the real browser pass writes it)"
else
  n=0
  while IFS= read -r line || [ -n "$line" ]; do
    n=$((n + 1))
    case "$line" in
      *$'\r'*)
        fault "line $n: carriage return (CRLF); the file must be LF"
        line="${line//$'\r'/}"
        ;;
    esac
    key="${line%%=*}"
    if [ "$key" = "$line" ] || ! [[ "$key" =~ ^[A-Z_0-9]+$ ]] || [ -z "${RULE[$key]+set}" ]; then
      fault "line $n: unknown line '${line}'"
      continue
    fi
    SEEN[$key]=$((${SEEN[$key]:-0} + 1))
    VAL[$key]="${line#*=}"
  done <"$FILE"

  for key in "${ORDER[@]}"; do
    count="${SEEN[$key]:-0}"
    if [ "$count" -eq 0 ]; then
      fault "$key: missing"
      continue
    fi
    if [ "$count" -gt 1 ]; then
      fault "$key: appears $count times"
      continue
    fi
    if ! [[ "${VAL[$key]}" =~ ${RULE[$key]} ]]; then
      fault "$key: value '${VAL[$key]}' refused (expected ${RULE[$key]})"
    fi
  done

  if [ "${SEEN[ARBRE_APP]:-0}" -eq 1 ]; then
    arbre="${VAL[ARBRE_APP]}"
    if ! tree="$(bash "$ROOT/ops/scripts/arbre-image.sh" "$ROOT")"; then
      fault "ARBRE_APP: ops/scripts/arbre-image.sh failed in $ROOT"
    elif [ "$tree" != "$arbre" ]; then
      fault "ARBRE_APP: verdict is for $arbre, the image inputs of HEAD are $tree (an image input changed since the browser pass)"
    fi
  fi
fi

if [ "${#FAULTS[@]}" -eq 0 ]; then
  echo "porte-formation: PASS (verdict matches the image inputs of HEAD, $tree)"
  exit 0
fi
for f in "${FAULTS[@]}"; do
  echo "::error title=porte-formation::$f"
done
echo "porte-formation: REFUSED, ${#FAULTS[@]} fault(s); no image is built until the real browser pass has judged these image inputs."
exit 1
