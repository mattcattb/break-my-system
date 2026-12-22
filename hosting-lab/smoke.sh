#!/usr/bin/env bash
set -euo pipefail
base=http://127.0.0.1:3000
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "$base/api/ping" |
  grep -F '"reply":"PONG"'
curl -fsS "$base/" | grep -F 'Follow a request'
for file in connection.go nginx.conf Dockerfile compose.yaml server.ts hosting-lab.yml; do
  curl -fsS "$base/source/$file" -o /dev/null
done
sleep 2
codes=$(for i in {1..6}; do
  curl -sS --max-time 5 -o /dev/null -w '%{http_code}\n' "$base/api/ping" &
done; wait)
echo "$codes"
grep -qx 200 <<< "$codes"
grep -qx 429 <<< "$codes"
if grep -Ev '^(200|429)$' <<< "$codes"; then exit 1; fi
test "$(wc -l <<< "$codes")" -eq 6
