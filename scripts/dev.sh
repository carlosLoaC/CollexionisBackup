#!/bin/bash
set -e

# Service directory is where this script was called from (PWD)
# e.g., when called from /home/loa/Collexionis/services/domains/auth/, PWD=/home/loa/Collexionis/services/domains/auth
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_DIR="$PWD"
SERVICE_NAME=$(basename "$SERVICE_DIR")
ENV_FILE="$SERVICE_DIR/.env.dev"
DEV_LOCK_FILE="${TMPDIR:-/tmp}/collexionisapp-dev-build.lock"
DEV_LOCK_MODE=""
DEV_LOCK_DIR=""

acquire_build_lock() {
  if command -v flock >/dev/null 2>&1; then
    exec {DEV_LOCK_FD}>"$DEV_LOCK_FILE"
    flock "$DEV_LOCK_FD"
    DEV_LOCK_MODE="flock"
    return
  fi

  DEV_LOCK_DIR="${DEV_LOCK_FILE}.d"
  while ! mkdir "$DEV_LOCK_DIR" 2>/dev/null; do
    sleep 0.2
  done
  DEV_LOCK_MODE="mkdir"
}

release_build_lock() {
  if [ "$DEV_LOCK_MODE" = "flock" ]; then
    exec {DEV_LOCK_FD}>&-
  elif [ "$DEV_LOCK_MODE" = "mkdir" ] && [ -n "$DEV_LOCK_DIR" ]; then
    rmdir "$DEV_LOCK_DIR" 2>/dev/null || true
  fi
}

cleanup() {
  release_build_lock
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

expand_env_refs() {
  local value="$1"
  local guard=0

  # Resolve ${VAR} placeholders using currently exported shell variables.
  while [[ "$value" =~ \$\{([A-Za-z_][A-Za-z0-9_]*)\} ]]; do
    local var_name="${BASH_REMATCH[1]}"
    local var_token="${BASH_REMATCH[0]}"
    local var_value="${!var_name-}"
    value="${value//"$var_token"/"$var_value"}"
    guard=$((guard + 1))
    if [ "$guard" -ge 20 ]; then
      break
    fi
  done

  printf '%s' "$value"
}

load_env_file() {
  local file_path="$1"

  while IFS= read -r raw_line || [ -n "$raw_line" ]; do
    local line="${raw_line%$'\r'}"

    # Ignore blank lines and comments.
    if [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]]; then
      continue
    fi

    if [[ "$line" =~ ^[[:space:]]*export[[:space:]]+ ]]; then
      line="${line#export }"
    fi

    if [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=(.*)$ ]]; then
      local key="${BASH_REMATCH[1]}"
      local value="${BASH_REMATCH[2]}"

      # Remove surrounding quotes if present.
      if [[ "$value" =~ ^\"(.*)\"$ ]]; then
        value="${BASH_REMATCH[1]}"
      elif [[ "$value" =~ ^\'(.*)\'$ ]]; then
        value="${BASH_REMATCH[1]}"
      fi

      value="$(expand_env_refs "$value")"
      export "$key=$value"
    fi
  done < "$file_path"
}

echo "🚀 Starting $SERVICE_NAME from $SERVICE_DIR"

# Load .env.dev if exists - critical for local dev
if [ -f "$ENV_FILE" ]; then
  echo "📝 Loading .env.dev from $ENV_FILE"
  load_env_file "$ENV_FILE"
fi

# Detect port from PORT env var or .env.dev
if [ -f "$ENV_FILE" ]; then
  PORT=${PORT:-$(awk -F '=' '/^[[:space:]]*PORT[[:space:]]*=/{print $2; exit}' "$ENV_FILE" 2>/dev/null)}
fi

if [ "$SERVICE_NAME" = "mobile" ]; then
  PORT=${PORT:-8000}
fi

PORT=${PORT:-3000}

echo "📍 Port: $PORT"

# Lint & fix if available
if grep -q 'lint:fix' package.json 2>/dev/null; then
  echo "🧹 Running lint:fix..."
  pnpm lint:fix || true
fi

# Clear port
echo "🧹 Clearing port $PORT..."
if command -v lsof >/dev/null 2>&1; then
  pids=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
  if [ -n "$pids" ]; then
    if [ "${COLLEXIONIS_DEV_FORCE_KILL:-0}" = "1" ]; then
      kill -9 $pids 2>/dev/null || true
    else
      echo "⚠️  Port $PORT is already in use. Set COLLEXIONIS_DEV_FORCE_KILL=1 to reclaim it."
      exit 1
    fi
  fi
elif command -v fuser >/dev/null 2>&1; then
  if [ "${COLLEXIONIS_DEV_FORCE_KILL:-0}" = "1" ]; then
    fuser -k "${PORT}/tcp" 2>/dev/null || true
  else
    if fuser "${PORT}/tcp" >/dev/null 2>&1; then
      echo "⚠️  Port $PORT is already in use. Set COLLEXIONIS_DEV_FORCE_KILL=1 to reclaim it."
      exit 1
    fi
  fi
fi

# Detect entrypoint - standard NestJS location
ENTRY="src/main.ts"
if [ ! -f "$ENTRY" ]; then
  echo "⚠️  Entrypoint $ENTRY not found. Skipping check."
  # Don't fail - might be a different structure
fi

# Build gating policy (Plan Maestro 2026 — reliability without blocking dev loop):
# - Services (NestJS) compile-then-run, so the build is mandatory.
# - Mobile (Expo/Metro) bundles TS on the fly; a blocking tsc breaks hot-reload
#   iteration when there are non-runtime type errors. The IDE/LSP and the
#   pre-deploy gate (`prod:predeploy`) keep the strict typecheck for release.
# Honor COLLEXIONIS_DEV_SKIP_BUILD=1 to opt out, and run a non-blocking
# background typecheck for visibility when skipped.
if [ "${COLLEXIONIS_DEV_SKIP_BUILD:-0}" = "1" ]; then
  echo "⏭️  Skipping pre-start build (COLLEXIONIS_DEV_SKIP_BUILD=1)."
  if [ -f "tsconfig.json" ] && command -v pnpm >/dev/null 2>&1; then
    TSC_LOG="${TMPDIR:-/tmp}/collexionisapp-dev-typecheck-${SERVICE_NAME}.log"
    echo "🧪 Background typecheck → $TSC_LOG"
    (
      pnpm exec tsc --noEmit >"$TSC_LOG" 2>&1 \
        && echo "✅ Background typecheck OK ($SERVICE_NAME)" \
        || echo "⚠️  Background typecheck found issues in $SERVICE_NAME — see $TSC_LOG"
    ) &
  fi
else
  echo "🏗️  Building..."
  acquire_build_lock
  echo "🔒 Shared build lock acquired."
  pnpm build
  release_build_lock
fi

echo "▶️  Starting dev server on port $PORT..."
if [ -z "${NODE_OPTIONS:-}" ]; then
  export NODE_OPTIONS="--max-old-space-size=${COLLEXIONIS_DEV_NODE_MAX_OLD_SPACE_SIZE:-1536}"
elif ! printf '%s' "$NODE_OPTIONS" | grep -q -- '--max-old-space-size='; then
  export NODE_OPTIONS="$NODE_OPTIONS --max-old-space-size=${COLLEXIONIS_DEV_NODE_MAX_OLD_SPACE_SIZE:-1536}"
fi
pnpm start
