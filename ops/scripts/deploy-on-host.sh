#!/usr/bin/env bash
# Host-side half of the production deploy, run over SSH by the `ssh-deploy` job
# of .github/workflows/deploy.yml. That job stages this file in
# /home/fxmily/cron-sync (with the cron scripts) and runs it with bash.
#
# WHY A FILE: this script used to live inline in the
# workflow, so a rehearsal could only run a retyped copy, and a copy is not a
# proof. As a file, the rehearsal and production run the same bytes.
# Bench: ops/scripts/deploy-on-host.test.sh.
#
# ORDER, and why it changed. Before, the new image was served first
# (`up -d --wait`) and the schema migrated after: for the length of the
# migration, new code ran on the old schema, and a failed migration "rolled
# back" a container that only existed because of that order. Now:
#   1. log in to GHCR, capture the image `fxmily-web` runs (rollback target)
#   2. pull the new image
#   3. refresh <FXMILY_DIR>/prisma from the NEW image, then `migrate deploy`
#      with the EXACT Prisma CLI version given by the build job
#   4. only then serve the new image (`up -d --wait`), then the public health
#      gate on HEALTH_URL
#   5. healthy: converge the host cron, prune old images. Unhealthy: re-up the
#      previous image and exit 1 (rollback unchanged).
# Any failure in 1 to 3 exits 1 WITHOUT touching the running web container.
#
# The price of the new order: between 3 and 4 the OLD code runs on the NEW
# schema, so a migration must stay readable by the image it replaces (add
# first, drop in a later deploy). The rollback in 5 already required that.
#
# Inputs (environment). Every default is the production value.
#   FXMILY_IMAGE    required  image to deploy, ghcr.io/<owner>/fxmily:<tag>
#   PRISMA_VERSION  required  exact x.y.z (ops/scripts/prisma-cli-version.sh)
#   GHCR_USER       required when GHCR_LOGIN=1 (the repository owner)
#   GHCR_LOGIN      1         0 skips `docker login` (rehearsal registry)
#   HEALTH_URL      https://app.fxmilyapp.com/api/health
#   FXMILY_DIR      /opt/fxmily            (docker-compose.prod.yml, prisma/)
#   FXMILY_ETC      /etc/fxmily            (ghcr.token, web.env)
#   CRON_SYNC_DIR   /home/fxmily/cron-sync
#   SYNC_CRON_BIN   /usr/local/bin/fxmily-sync-cron
set -euo pipefail

FXMILY_IMAGE="${FXMILY_IMAGE:-}"
PRISMA_VERSION="${PRISMA_VERSION:-}"
GHCR_USER="${GHCR_USER:-}"
GHCR_LOGIN="${GHCR_LOGIN:-1}"
HEALTH_URL="${HEALTH_URL:-https://app.fxmilyapp.com/api/health}"
FXMILY_DIR="${FXMILY_DIR:-/opt/fxmily}"
FXMILY_ETC="${FXMILY_ETC:-/etc/fxmily}"
CRON_SYNC_DIR="${CRON_SYNC_DIR:-/home/fxmily/cron-sync}"
SYNC_CRON_BIN="${SYNC_CRON_BIN:-/usr/local/bin/fxmily-sync-cron}"

die() {
  echo "::error::deploy-on-host: $*"
  exit 1
}
valid_version() { [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; }
compose() { docker compose -f docker-compose.prod.yml "$@"; }

# 0. Inputs, refused before any docker call.
if [ -z "$FXMILY_IMAGE" ]; then
  die "FXMILY_IMAGE is empty."
fi
if ! valid_version "$PRISMA_VERSION"; then
  die "PRISMA_VERSION='${PRISMA_VERSION}' is not an exact x.y.z version; a floating Prisma CLI is refused."
fi
case "$GHCR_LOGIN" in
  0 | 1) ;;
  *) die "GHCR_LOGIN must be 0 or 1, got '${GHCR_LOGIN}'." ;;
esac
if [ "$GHCR_LOGIN" = 1 ] && [ -z "$GHCR_USER" ]; then
  die "GHCR_USER is empty (needed for docker login)."
fi

cd "$FXMILY_DIR"
export FXMILY_IMAGE
NEW_IMAGE="$FXMILY_IMAGE"
PREV_IMAGE=""
# FIX-2: post-deploy health gate state. `1` = healthy so far; a failing serve
# or health step flips it to `0`, and the single decision block at the end
# either prunes (success) or rolls back and fails the job.
HEALTH_OK=1

step_login() {
  # 1. GHCR auth with the deploy token (mode 0600, owner fxmily, populated once
  # at provisioning). The user is the repository owner, so a fork or transfer
  # does not break the pull silently (J10 Phase L review B1).
  if [ "$GHCR_LOGIN" = 1 ]; then
    docker login ghcr.io -u "$GHCR_USER" --password-stdin <"$FXMILY_ETC/ghcr.token"
  fi
}

step_capture_previous() {
  # FIX-2 (rollback target): the immutable image ID the live `web` container
  # runs NOW. The prune in step 5 keeps images younger than 72h, so the
  # rollback `up` finds it without a pull. First deploy: empty, and the
  # rollback says so instead of re-upping.
  PREV_IMAGE="$(docker inspect --format '{{.Image}}' fxmily-web 2>/dev/null || true)"
  echo "Previous web image (rollback target) : ${PREV_IMAGE:-<none, first deploy>}"
}

step_pull() {
  # 2. Pull the freshly published image (SHA tag pinned for observability).
  if ! compose pull web; then
    die "pull of ${NEW_IMAGE} failed; the running web container was not touched."
  fi
}

step_refresh_prisma() {
  # 3a. Refresh <FXMILY_DIR>/prisma from the NEW image (CRITICAL BUG FIX
  # 2026-05-14: without it the migrate container read the provisioning-time
  # migrations and `migrate deploy` was a silent no-op for every later one).
  # The image's apps/web/prisma/ is streamed as a tar (no Next.js server is
  # spawned) and extracted here. prisma.config.ts is rewritten because the
  # image's one lives in apps/web/ and points at prisma/schema.prisma, while
  # the migrate container mounts this directory at /prisma.
  echo "Refreshing ${FXMILY_DIR}/prisma from the new image..."
  if ! docker run --rm --entrypoint /bin/sh "$NEW_IMAGE" \
    -c "tar -C /app/apps/web -cf - prisma" | tar -C "$FXMILY_DIR" -xf -; then
    die "could not extract prisma/ from ${NEW_IMAGE}; nothing was migrated, the running web container was not touched."
  fi
  cat >"$FXMILY_DIR/prisma/prisma.config.ts" <<'PRISMA_CONFIG_EOF'
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: './schema.prisma',
  migrations: { path: './migrations' },
  datasource: { url: env('DATABASE_URL') },
});
PRISMA_CONFIG_EOF
  echo "Prisma sync complete : $(ls "$FXMILY_DIR/prisma/migrations/" | grep -c '^[0-9]') migrations on disk."
}

step_migrate() {
  # 3b. Apply pending migrations. The runtime image has no Prisma CLI, so a
  # one-shot node container installs it for real (V1.6 fix: `npx prisma@x`
  # alone lacks the `prisma/config` sub-export the config needs) in a writable
  # copy of the read-only mount, then runs `migrate deploy` (non-interactive,
  # forward-only, refuses to drop data).
  # B2 / P14: the CLI version is EXACT (it was `prisma@7`, the latest 7.x of
  # the day), and a failure exits 1 BEFORE the new image is served.
  echo "Applying migrations with prisma@${PRISMA_VERSION}..."
  if ! docker run --rm \
    --network fxmily-internal \
    --env-file "$FXMILY_ETC/web.env" \
    -v "$FXMILY_DIR/prisma:/prisma:ro" \
    -w /work \
    node:22-bookworm-slim \
    bash -c "
      set -euo pipefail
      cp -r /prisma /work/prisma
      cd /work/prisma
      npm init -y --silent >/dev/null
      npm install --no-save --silent prisma@${PRISMA_VERSION}
      npx prisma migrate deploy --schema=./schema.prisma
    "; then
    die "prisma migrate deploy FAILED; the new image was NOT served and the running web container was not touched. Fix the migration (see _prisma_migrations) and redeploy."
  fi
}

step_serve_new() {
  # 4. Serve the new image. `--wait` blocks until the container's Dockerfile
  # HEALTHCHECK reports healthy, capped at 120s (Caddy's lb_try_duration is
  # 60s; a boot that needs more is a real failure). `--remove-orphans` cleans
  # up a renamed service.
  if ! compose up -d --remove-orphans --wait --wait-timeout 120 web; then
    echo "::error::compose up --wait timed out or container went unhealthy."
    compose logs --tail 50 web || true
    HEALTH_OK=0
  fi
}

step_health_gate() {
  # 4.5. POST-DEPLOY HEALTH GATE (FIX-2). `--wait` only proves the container's
  # own HEALTHCHECK; this proves the full public path (Caddy TLS, web, Prisma
  # `SELECT 1`) answers 200 on the endpoint external monitors hit. Linear
  # backoff absorbs Caddy's lb_try_duration (60s) and a cold first request.
  local attempt pass=0
  echo "Health gate, polling $HEALTH_URL (up to ~75s)..."
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    if curl -fsS --max-time 10 -o /dev/null "$HEALTH_URL"; then
      echo "Health gate OK on attempt ${attempt}."
      pass=1
      break
    fi
    echo "  attempt ${attempt}/10 not healthy yet, retrying in ${attempt}s..."
    sleep "$attempt"
  done
  if [ "$pass" != 1 ]; then
    echo "::error::Health gate FAILED, $HEALTH_URL did not return 200 after 10 retries."
    compose logs --tail 50 web || true
    HEALTH_OK=0
  fi
}

step_decide() {
  # 5. DECISION: reap old images (healthy deploy) or roll back to the
  # previously running image and FAIL the job (FIX-2).
  if [ "$HEALTH_OK" = 1 ]; then
    # Converge the host cron onto the staged repo files, through the
    # root-owned validator (sudoers grants exactly this one command, no args).
    # Only on a healthy deploy, so a rolled-back image never installs the new
    # crontab. A failure here fails the job loudly.
    # J9 follow-up: SAY IT when the root-pinned validator on the host is older
    # than the staged one (it never installs itself, so any new entry in its
    # MANAGED_SCRIPTS table is ignored until a root operator installs it).
    if [ -f "$CRON_SYNC_DIR/fxmily-sync-cron" ] \
      && [ -f "$SYNC_CRON_BIN" ] \
      && ! cmp -s "$CRON_SYNC_DIR/fxmily-sync-cron" "$SYNC_CRON_BIN"; then
      echo "::warning title=Stale cron validator::$SYNC_CRON_BIN differs from the staged copy. It is root-pinned and never installs itself, so any NEW entry in its MANAGED_SCRIPTS table is being ignored. Run as root: install -o root -g root -m 0755 $CRON_SYNC_DIR/fxmily-sync-cron $SYNC_CRON_BIN"
    fi

    if [ -x "$SYNC_CRON_BIN" ]; then
      sudo "$SYNC_CRON_BIN"
    else
      echo "::warning::fxmily-sync-cron not installed on host, cron convergence skipped (bootstrap: install ops/cron/fxmily-sync-cron as root)."
    fi

    # Reap dangling images so the CX22 disk does not fill. Keeps the last
    # ~3 versions for a quick rollback (the PREV_IMAGE of the next deploy).
    docker image prune -af --filter "label!=keep=true" \
      --filter "until=72h" || true
  else
    echo "::error::Deploy of ${NEW_IMAGE} is UNHEALTHY, rolling back."
    if [ -n "$PREV_IMAGE" ]; then
      echo "Re-upping previous image: $PREV_IMAGE"
      # No `migrate deploy` on rollback: it is forward-only, the schema stays
      # migrated. The prune is skipped so the broken image stays for the
      # post-mortem.
      export FXMILY_IMAGE="$PREV_IMAGE"
      if compose up -d --remove-orphans --wait --wait-timeout 120 web; then
        echo "Rollback to $PREV_IMAGE complete, prod restored to the last good image."
      else
        echo "::error::ROLLBACK ALSO FAILED, manual intervention required on the host."
        compose logs --tail 80 web || true
      fi
    else
      echo "::error::No previous image to roll back to (first deploy), manual intervention required."
    fi
    # Fail loudly: `notify` (needs ssh-deploy.result) then reports failure.
    exit 1
  fi
}

step_login
step_capture_previous
step_pull
step_refresh_prisma
step_migrate
step_serve_new
if [ "$HEALTH_OK" = 1 ]; then
  step_health_gate
fi
step_decide
