#!/bin/sh
set -e

cd /app/server

if [ "${ENABLE_WORKER_IN_WEB:-true}" = "true" ]; then
  echo "[start-render] Starting BullMQ worker alongside Express API..."
  (
    while true; do
      node dist/worker/index.js
      EXIT_CODE=$?
      echo "[start-render] Worker exited with code ${EXIT_CODE}. Restarting in 3s..."
      sleep 3
    done
  ) &
else
  echo "[start-render] Embedded worker disabled (ENABLE_WORKER_IN_WEB=${ENABLE_WORKER_IN_WEB})."
fi

echo "[start-render] Starting Express API on port ${PORT:-10000}..."
exec node dist/index.js
