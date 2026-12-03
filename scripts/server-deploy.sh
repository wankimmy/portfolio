#!/usr/bin/env bash
set -euo pipefail
trap '' HUP PIPE
export LC_ALL=C

ROOT=/docker/portfolio
DOMAIN=safwanhakim.com
IMAGE=portfolio-site
SCRIPT=scripts/server-deploy.sh

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

command=${SSH_ORIGINAL_COMMAND-${1-}}
deploy_pattern='^deploy ([0-9A-Fa-f]{40})$'
rollback_pattern='^rollback ([a-z0-9][a-z0-9-]{0,40})$'
if (( $# > 1 )); then
  fail 'Rejected command. Use deploy <40-hex SHA> or rollback <tag>.'
elif [[ $command =~ $deploy_pattern ]]; then
  revision=${BASH_REMATCH[1],,}
  tag=git-${revision:0:12}
elif [[ $command =~ $rollback_pattern ]]; then
  revision=
  tag=${BASH_REMATCH[1]}
else
  fail 'Rejected command. Use deploy <40-hex SHA> or rollback <tag>.'
fi

if [[ ${PORTFOLIO_DEPLOY_DRY:-0} == 1 ]]; then
  printf 'Accepted %s %s\n' "${command%% *}" "${revision:-$tag}"
  exit 0
fi

cd "$ROOT/src"
lock=$PWD/.git/portfolio-deploy.lock
# An exec after fast-forward inherits the open lock descriptor.
if [[ ! /proc/$$/fd/9 -ef $lock ]]; then
  exec 9>"$lock"
fi
flock -w 120 9 || fail 'Timed out waiting for the portfolio deploy lock.'

if [[ -n $revision ]]; then
  [[ $(git branch --show-current) == main ]] || fail 'The server checkout must be on main.'
  checkout_status=$(git status --porcelain)
  [[ -z $checkout_status ]] || fail 'The server checkout must be clean.'
  script_before=$(git rev-parse "HEAD:$SCRIPT")
  git fetch origin main
  [[ $(git rev-parse FETCH_HEAD) == "$revision" ]] || fail 'Skipped deploy. Requested SHA differs from origin main.'
  git merge --ff-only FETCH_HEAD
  [[ $(git rev-parse HEAD) == "$revision" ]] || fail 'Server checkout did not reach the requested SHA.'
  script_after=$(git rev-parse "HEAD:$SCRIPT")
  if [[ $script_before != "$script_after" ]]; then
    exec "$BASH" "$ROOT/src/$SCRIPT" "$@"
  fi
fi

docker=(sudo -n docker)
compose_files=(-f src/deploy/compose.yml -f src/deploy/compose.acme.yml)

# This checkout is writable by the deploy user. Keep logging after SSH closes.
umask 077
log=$PWD/.git/portfolio-deploy.log
: >>"$log"
exec > >(tee --output-error=warn-nopipe -a "$log") 2>&1 </dev/null

start_site() (
  cd "$ROOT" || return
  sudo -n TAG="$1" docker compose --env-file .env "${compose_files[@]}" up -d --pull never
)

check_site() {
  local state
  for (( attempt = 0; attempt < 20; attempt++ )); do
    state=$("${docker[@]}" inspect -f '{{.State.Health.Status}}' "$IMAGE" 2>/dev/null) || state=starting
    if [[ $state == healthy ]]; then
      "${docker[@]}" exec "$IMAGE" wget -qO /dev/null -T 5 --header "Host: $DOMAIN" http://127.0.0.1/health
      return
    fi
    sleep 2
  done
  return 1
}

show_logs() {
  "${docker[@]}" logs --tail 30 "$IMAGE" >&2 || true
}

if [[ -z $revision ]]; then
  "${docker[@]}" image inspect "$IMAGE:$tag" >/dev/null
  if start_site "$tag" && check_site; then
    printf 'Rolled back to %s.\n' "$tag"
    exit 0
  fi
  show_logs
  fail "Rollback to $tag failed."
fi

# An absent container is valid on the first deploy. Abort if Docker itself fails.
container=$("${docker[@]}" ps -aq --filter "name=^/${IMAGE}$")
previous=
if [[ -n $container ]]; then
  previous_image=$("${docker[@]}" inspect -f '{{.Config.Image}}' "$container")
  [[ $previous_image == "$IMAGE:"* ]] || fail 'The existing container is not using a tagged portfolio-site image.'
  previous=${previous_image#*:}
  [[ -n $previous ]] || fail 'Could not identify the previous release tag.'
  "${docker[@]}" image inspect "$IMAGE:$previous" >/dev/null
fi

# Preserve the running image on a retry of the same revision.
if [[ $tag != "$previous" ]]; then
  "${docker[@]}" build -q -t "$IMAGE:$tag" -f deploy/Dockerfile.git . >/dev/null
fi

if ! { start_site "$tag" && check_site; }; then
  show_logs
  if [[ -n $previous && $previous != "$tag" ]]; then
    if start_site "$previous" && check_site; then
      fail "Deploy $tag failed. Restored $previous."
    fi
    show_logs
    fail "Deploy $tag failed. Rollback to $previous also failed."
  fi
  fail "Deploy $tag failed. No different previous release to restore."
fi

# Docker lists images newest first. Keep the active and rollback tags too.
if tags=$("${docker[@]}" image ls "$IMAGE" --format '{{.Tag}}'); then
  count=0
  while IFS= read -r old; do
    [[ -n $old && $old != '<none>' ]] || continue
    (( count += 1 ))
    if (( count > 5 )) && [[ $old != "$tag" && $old != "$previous" ]]; then
      "${docker[@]}" image rm "$IMAGE:$old" >/dev/null || true
    fi
  done <<< "$tags"
fi

printf 'Deployed %s (%s).\n' "$tag" "$revision"
