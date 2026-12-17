#!/usr/bin/env bash
# Bench for ops/scripts/porte-formation.sh (B2 / P11 a) and for
# ops/scripts/arbre-image.sh, the one definition of ARBRE_APP.
#
# Builds a throwaway git repo (fictive app and image inputs, fictive hashes),
# copies the SHIPPED arbre-image.sh into it, runs the SHIPPED gate against it,
# and judges both the exit code AND the reason of every refusal. Witnesses:
# verdict absent, a change in EACH image input listed in arbre-image.sh (apps/web,
# package.json, pnpm-lock.yaml, pnpm-workspace.yaml, tsconfig.base.json,
# turbo.json, ops/docker), an input missing at HEAD,
# the old 40-hex ARBRE_APP, DESSINS_DEFAUTS=1, a duplicated line, a missing
# line, other values, CRLF, an unknown or blank line, no git repo; each next to
# a green pass of the same state, so a red comes from the one thing changed.
# The mutation controls at the bottom edit a COPY of the shipped gate (or of
# arbre-image.sh), rerun this bench against it, and require one NAMED
# assertion to go red.
#
# Usage: bash ops/scripts/porte-formation.test.sh   (exit 0 = all green)
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SELF="$HERE/$(basename "${BASH_SOURCE[0]}")"
TARGET="${PORTE_FORMATION:-$HERE/porte-formation.sh}"
ARBRE_SRC="${ARBRE_IMAGE:-$HERE/arbre-image.sh}"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
REPO="$TMP/repo"
V="$REPO/docs/pedagogie/verdict-navigateur.txt"
COURS="0123456789abcdef0123456789abcdef01234567"
JOURNAL="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

ok() { PASS=$((PASS + 1)); printf '  [OK]   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); printf '  [FAIL] %s\n' "$1"; }
expect() { if [[ "$2" == "$3" ]]; then ok "$1"; else bad "$1 : expected <$2> got <$3>"; fi; }

[[ -r "$TARGET" && -r "$ARBRE_SRC" ]] || {
  echo "cannot read $TARGET or $ARBRE_SRC" >&2
  exit 1
}

g() { git -C "$REPO" "$@"; }
arbre() { bash "$REPO/ops/scripts/arbre-image.sh" "$REPO"; }
# The definition, retyped here ONCE on purpose: the real-browser tool must get
# the same 64 hex by calling arbre-image.sh, and this proves what that is.
by_hand() {
  g -c core.quotePath=true ls-tree -r HEAD -- apps/web package.json pnpm-lock.yaml pnpm-workspace.yaml \
    tsconfig.base.json turbo.json ops/docker |
    sha256sum | cut -d' ' -f1
}
write_verdict() {
  printf 'ARBRE_APP=%s\nCOURS_COMMIT=%s\nVERDICT=COMPLET\nDESSINS_VRAI_COURS=PASS\nDESSINS_DEFAUTS=0\nJOURNAL_SHA256=%s\n' \
    "$1" "$COURS" "$JOURNAL" >"$V"
}
gate() {
  OUT="$(bash "$TARGET" "$@" 2>&1)"
  RC=$?
}
passes() {
  gate "$REPO"
  if [ "$RC" = 0 ] && grep -q -F 'porte-formation: PASS' <<<"$OUT"; then
    ok "$1"
  else
    bad "$1 : rc=$RC out=$(tr '\n' '|' <<<"$OUT")"
  fi
}
refused() {
  gate "$REPO"
  if [ "$RC" = 1 ] && grep -q -F -- "$2" <<<"$OUT"; then
    ok "$1"
  else
    bad "$1 : expected rc 1 and <$2>, got rc=$RC out=$(tr '\n' '|' <<<"$OUT")"
  fi
}

mkdir -p "$REPO/apps/web" "$REPO/docs/pedagogie" "$REPO/ops/docker" "$REPO/ops/scripts"
git init -q "$REPO"
g config user.email bench@example.invalid
g config user.name Bench
g config core.autocrlf false
g config commit.gpgsign false
printf 'bench app, version 1\n' >"$REPO/apps/web/page.txt"
printf '{ "name": "bench-root" }\n' >"$REPO/package.json"
printf "lockfileVersion: '9.0'\n" >"$REPO/pnpm-lock.yaml"
printf 'packages:\n  - apps/*\n' >"$REPO/pnpm-workspace.yaml"
printf '{ "compilerOptions": { "strict": true } }\n' >"$REPO/tsconfig.base.json"
printf '{ "tasks": {} }\n' >"$REPO/turbo.json"
printf 'FROM scratch\n' >"$REPO/ops/docker/Dockerfile.prod"
cp "$ARBRE_SRC" "$REPO/ops/scripts/arbre-image.sh"
g add -A
g commit -q -m "inputs v1"
TREE1="$(arbre)"
write_verdict "$TREE1"
g add -A
g commit -q -m "verdict for inputs 1"

echo "porte-formation: same image inputs"
passes "green: the verdict of these inputs, committed after the pass, is accepted"
expect "committing the verdict left the image fingerprint unchanged" "$TREE1" "$(arbre)"
expect "arbre-image prints 64 hex" 1 "$(grep -cE '^[0-9a-f]{64}$' <<<"$TREE1")"
expect "arbre-image equals the definition recomputed by hand" "$(by_hand)" "$TREE1"

mv "$V" "$TMP/verdict.saved"
refused "verdict absent is refused" "verdict absent"
mv "$TMP/verdict.saved" "$V"
passes "green again once the verdict is back"

write_verdict "$TREE1"
sed -i 's/^DESSINS_DEFAUTS=0$/DESSINS_DEFAUTS=1/' "$V"
refused "DESSINS_DEFAUTS=1 is refused" "DESSINS_DEFAUTS: value '1' refused"

write_verdict "$TREE1"
printf 'VERDICT=COMPLET\n' >>"$V"
refused "a duplicated line is refused" "VERDICT: appears 2 times"

write_verdict "$TREE1"
sed -i '/^JOURNAL_SHA256=/d' "$V"
refused "a missing line is refused" "JOURNAL_SHA256: missing"

write_verdict "$TREE1"
sed -i 's/^VERDICT=COMPLET$/VERDICT=PARTIEL/' "$V"
refused "another VERDICT value is refused" "VERDICT: value 'PARTIEL' refused"

write_verdict "$TREE1"
sed -i 's/^DESSINS_VRAI_COURS=PASS$/DESSINS_VRAI_COURS=FAIL/' "$V"
refused "DESSINS_VRAI_COURS=FAIL is refused" "DESSINS_VRAI_COURS: value 'FAIL' refused"

write_verdict "$TREE1"
sed -i 's/^COURS_COMMIT=.*$/COURS_COMMIT=abc/' "$V"
refused "a short COURS_COMMIT is refused" "COURS_COMMIT: value 'abc' refused"

write_verdict "$TREE1"
sed -i 's/^JOURNAL_SHA256=.*$/JOURNAL_SHA256=/' "$V"
refused "an empty JOURNAL_SHA256 is refused" "JOURNAL_SHA256: value '' refused"

write_verdict "$TREE1"
sed -i 's/$/\r/' "$V"
refused "CRLF line endings are refused" "carriage return"

write_verdict "$TREE1"
printf 'NOTE=hand-written\n' >>"$V"
refused "an unknown line is refused" "unknown line 'NOTE=hand-written'"

write_verdict "$TREE1"
printf '\n' >>"$V"
refused "a blank line is refused" "unknown line ''"

write_verdict "0000000000000000000000000000000000000000000000000000000000000000"
refused "a well-formed but wrong ARBRE_APP is refused" "the image inputs of HEAD are $TREE1"

OLD40="$(g rev-parse HEAD:apps/web)"
write_verdict "$OLD40"
refused "a 40-hex ARBRE_APP (the old HEAD:apps/web) is refused" "ARBRE_APP: value '$OLD40' refused"

write_verdict "$TREE1"
passes "green on the restored state, after every witness above"

echo "porte-formation: an image input changed since the pass"
change_refused() { # $1 label, $2 file to change (relative to the repo)
  local before after
  before="$(arbre)"
  printf 'changed\n' >>"$REPO/$2"
  g add -A
  g commit -q -m "change $2"
  after="$(arbre)"
  refused "$1" "ARBRE_APP: verdict is for $before, the image inputs of HEAD are $after"
  write_verdict "$after"
  g add -A
  g commit -q -m "fresh verdict after $2"
  passes "$1, then a fresh verdict is accepted"
}
change_refused "a change in apps/web is refused" apps/web/page.txt
change_refused "a change in pnpm-lock.yaml is refused" pnpm-lock.yaml
change_refused "a change in the root package.json is refused" package.json
change_refused "a change in pnpm-workspace.yaml is refused" pnpm-workspace.yaml
change_refused "a change in tsconfig.base.json is refused" tsconfig.base.json
change_refused "a change in turbo.json is refused" turbo.json
change_refused "a change in ops/docker is refused" ops/docker/Dockerfile.prod

printf 'a note\n' >"$REPO/docs/note.md"
g add -A
g commit -q -m "docs only"
passes "a change outside the image inputs (docs/) keeps the verdict valid"

g rm -q pnpm-workspace.yaml
g commit -q -m "drop pnpm-workspace.yaml"
refused "an image input missing at HEAD is refused" "ops/scripts/arbre-image.sh failed"
expect "arbre-image names the missing input" 1 "$(bash "$REPO/ops/scripts/arbre-image.sh" "$REPO" 2>&1 | grep -c 'HEAD has no pnpm-workspace.yaml')"

echo "porte-formation: usage and no repo"
gate
expect "no argument: usage error" 2 "$RC"
mkdir -p "$TMP/plain/docs/pedagogie" "$TMP/plain/ops/scripts"
cp "$V" "$TMP/plain/docs/pedagogie/"
cp "$ARBRE_SRC" "$TMP/plain/ops/scripts/arbre-image.sh"
gate "$TMP/plain"
if [ "$RC" = 1 ] && grep -q -F 'ops/scripts/arbre-image.sh failed' <<<"$OUT"; then
  ok "outside a git repo the gate refuses"
else
  bad "outside a git repo the gate refuses : rc=$RC out=$(tr '\n' '|' <<<"$OUT")"
fi

# ── mutation controls: each edits a COPY of a shipped script ─────────────────
if [ -z "${MUTANT_RUN:-}" ]; then
  echo "mutation controls (each must turn ONE named assertion red)"
  # mutant <name> <label> <sed expr> [source file] [variable that points at it]
  mutant() {
    local name="$1" label="$2" expr="$3" src="${4:-$TARGET}" var="${5:-PORTE_FORMATION}"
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
  mutant no-tree-check "a change in apps/web is refused" 's/"\$tree" != "\$arbre"/"x" = "y"/'
  mutant duplicates-allowed "a duplicated line is refused" 's/-gt 1 \]/-gt 9 ]/'
  mutant defauts-loosened "DESSINS_DEFAUTS=1 is refused" "s/^  \[DESSINS_DEFAUTS\]=.*\$/  [DESSINS_DEFAUTS]='^[0-9]\$'/"
  mutant absent-accepted "verdict absent is refused" 's/^if \[ ! -f "\$FILE" \]; then$/if false; then/'
  mutant old-format-kept "a 40-hex ARBRE_APP (the old HEAD:apps/web) is refused" \
    "s/^  \[ARBRE_APP\]=.*\$/  [ARBRE_APP]='^[0-9a-f]{40}([0-9a-f]{24})?\$'/"
  mutant lock-not-an-input "a change in pnpm-lock.yaml is refused" 's/ pnpm-lock.yaml / /' "$ARBRE_SRC" ARBRE_IMAGE
  mutant docker-not-an-input "a change in ops/docker is refused" 's/ ops\/docker)$/)/' "$ARBRE_SRC" ARBRE_IMAGE
  mutant no-entry-check "an image input missing at HEAD is refused" 's/if \[ -z "\$found" \]; then/if false; then/' \
    "$ARBRE_SRC" ARBRE_IMAGE
fi

echo "porte-formation bench: $PASS OK, $FAIL FAIL"
[ "$FAIL" -eq 0 ]
