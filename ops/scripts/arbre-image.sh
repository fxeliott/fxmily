#!/usr/bin/env bash
# ARBRE_APP of the real-browser verdict (docs/pedagogie/verdict-navigateur.txt):
# ONE fingerprint of every input of the production image, so a verdict stays
# valid exactly as long as nothing the image is built from has changed.
#
# Definition, the only one: porte-formation.sh and the real-browser tool both
# call THIS script, never a retyped copy of it.
#   git -c core.quotePath=true ls-tree -r HEAD -- <entries>  |  sha256sum
# and the 64 hex of that sha256 are printed.
# Entries (what ops/docker/Dockerfile.prod copies in and the build reads):
# apps/web, the root package.json, pnpm-lock.yaml, pnpm-workspace.yaml,
# tsconfig.base.json (apps/web/tsconfig.json extends it), turbo.json (copied
# by the deps stage), and ops/docker (Dockerfile.prod, docker-entrypoint.sh).
# A new input of the image goes in this list. Each must exist at HEAD: a
# renamed or removed entry would silently drop out of the fingerprint, so it
# exits 1.
# ls-tree reads tree objects only, never a blob: a sparse, blob-less checkout is
# enough. Committing the verdict itself (docs/) does not change the value.
#
# Usage: arbre-image.sh <repo root>
#   prints 64 hex ; exit 1 git error or an entry missing ; 2 usage
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage: arbre-image.sh <repo root>" >&2
  exit 2
fi
ROOT="$1"
ENTRIES=(apps/web package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json turbo.json ops/docker)

for e in "${ENTRIES[@]}"; do
  if ! found="$(git -C "$ROOT" ls-tree HEAD -- "$e")"; then
    echo "arbre-image: git ls-tree HEAD failed in $ROOT" >&2
    exit 1
  fi
  if [ -z "$found" ]; then
    echo "arbre-image: HEAD has no $e in $ROOT (an image input moved: update this list)" >&2
    exit 1
  fi
done

listing="$(git -C "$ROOT" -c core.quotePath=true ls-tree -r HEAD -- "${ENTRIES[@]}")"
printf '%s\n' "$listing" | sha256sum | cut -d' ' -f1
