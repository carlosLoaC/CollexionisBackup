#!/bin/bash
set -e

PORT="${PORT:-4000}"

# Ensure port is free before starting Next.js
if command -v lsof >/dev/null 2>&1; then
        pids=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
        if [ -n "$pids" ]; then
                if [ "${COLLEXIONIS_DEV_FORCE_KILL:-0}" = "1" ]; then
                        kill -9 $pids 2>/dev/null || true
                else
                        echo "Port $PORT is already in use. Set COLLEXIONIS_DEV_FORCE_KILL=1 to reclaim it."
                        exit 1
                fi
        fi
elif command -v fuser >/dev/null 2>&1; then
        if [ "${COLLEXIONIS_DEV_FORCE_KILL:-0}" = "1" ]; then
                fuser -k "${PORT}/tcp" 2>/dev/null || true
        else
                if fuser "${PORT}/tcp" >/dev/null 2>&1; then
                        echo "Port $PORT is already in use. Set COLLEXIONIS_DEV_FORCE_KILL=1 to reclaim it."
                        exit 1
                fi
        fi
fi

export DOTENV_CONFIG_PATH=.env.dev
export NODE_OPTIONS="--require dotenv/config"
if ! printf '%s' "$NODE_OPTIONS" | grep -q -- '--max-old-space-size='; then
        export NODE_OPTIONS="$NODE_OPTIONS --max-old-space-size=${COLLEXIONIS_DEV_NODE_MAX_OLD_SPACE_SIZE:-1536}"
fi

exec next dev --hostname 0.0.0.0 -p "$PORT"
