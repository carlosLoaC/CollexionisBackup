#!/bin/bash
set -e

PORT="${PORT:-4000}"

# Ensure port is free before starting Next.js
if command -v lsof >/dev/null 2>&1; then
        pids=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
        if [ -n "$pids" ]; then
                kill -9 $pids 2>/dev/null || true
        fi
elif command -v fuser >/dev/null 2>&1; then
        fuser -k "${PORT}/tcp" 2>/dev/null || true
fi

export DOTENV_CONFIG_PATH=.env.dev
export NODE_OPTIONS="--require dotenv/config"

exec next dev --hostname 0.0.0.0 -p "$PORT"
