#!/usr/bin/env bash
# Omnipic: keeps this folder up to date with GitHub (macOS / Linux).
# Leave it running; the extension reloads itself when files change.
cd "$(dirname "$0")/.." || exit 1
echo "Omnipic klasörü: $PWD  (durdurmak için Ctrl+C)"
while true; do
  branch=$(git rev-parse --abbrev-ref HEAD)
  git fetch --quiet origin "$branch"
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse "origin/$branch")" ]; then
    git merge --ff-only --quiet "origin/$branch" && echo "[$(date +%T)] Güncellendi: $(git log -1 --format=%s)"
  fi
  sleep 20
done
