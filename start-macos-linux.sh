#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then
  node server.mjs
elif command -v python3 >/dev/null 2>&1; then
  PORT=8765
  python3 -m http.server "$PORT" --bind 127.0.0.1
else
  echo "Node.js or Python 3 is required."
  exit 1
fi
