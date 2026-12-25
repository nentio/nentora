#!/usr/bin/env bash
set -euo pipefail

image=$1
name="nentora-check-$$"
password=$(openssl rand -hex 16)

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    docker logs "$name" || true
  fi
  docker rm --force "$name" >/dev/null 2>&1 || true
  docker volume rm "$name" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

start() {
  docker run --detach --name "$name" \
    --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
    --publish 127.0.0.1::8080 --volume "$name:/data" "$@" "$image" >/dev/null
  origin="http://$(docker port "$name" 8080/tcp)"
  curl --fail --silent --show-error --retry 10 --retry-delay 1 --retry-all-errors "$origin/healthz"
  echo
}

sign_in() {
  curl --fail --silent --show-error --output /dev/null \
    --header 'Sec-Fetch-Site: same-origin' \
    --json "{\"username\":\"check\",\"password\":\"$password\"}" \
    "$origin/api/v1/auth/login"
}

stop() {
  docker stop --timeout 10 "$name" >/dev/null
  exit_code=$(docker inspect --format '{{.State.ExitCode}}' "$name")
  if [ "$exit_code" -ne 0 ]; then
    echo "The container exited with $exit_code instead of shutting down gracefully."
    exit 1
  fi
  docker rm "$name" >/dev/null
}

echo 'Start on a fresh volume'
start --env NENTORA_ADMIN_USERNAME=check --env NENTORA_ADMIN_PASSWORD="$password"
sign_in

echo 'Run without root'
docker top "$name" -eo pid,uid
if docker top "$name" -eo pid,uid | awk 'NR > 1 { print $2 }' | grep --quiet --line-regexp 0; then
  echo 'The container runs as root.'
  exit 1
fi

echo 'Contain no shell, package manager, or build tools'
files=$(docker export "$name" | tar --list)
if grep --extended-regexp '(^|/)(sh|bash|busybox|apt|apt-get|dpkg|curl|wget|gcc|cargo|node|npm)$' <<<"$files"; then
  exit 1
fi

echo 'Shut down on SIGTERM'
stop

echo 'Start again on the existing volume'
start
sign_in
stop
