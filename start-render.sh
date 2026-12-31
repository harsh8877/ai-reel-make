#!/bin/sh
set -e

cd /app/server

if [ "${ENABLE_WORKER_IN_WEB:-false}" = "true" ]; then
  echo "[start-render] Starting BullMQ worker alongside Express API..."
  node dist/worker/index.js &
fi

echo "[start-render] Starting Express API on port ${PORT:-10000}..."
exec node dist/index.js
