#!/bin/bash
set -e

# Service directory is where this script was called from (PWD)
# e.g., when called from /home/loa/Collexionis/services/domains/auth/, PWD=/home/loa/Collexionis/services/domains/auth
SERVICE_DIR="$PWD"
SERVICE_NAME=$(basename "$SERVICE_DIR")
ENV_FILE="$SERVICE_DIR/.env.dev"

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
    kill -9 $pids 2>/dev/null || true
  fi
elif command -v fuser >/dev/null 2>&1; then
  fuser -k "${PORT}/tcp" 2>/dev/null || true
fi

# Detect entrypoint - standard NestJS location
ENTRY="src/main.ts"
if [ ! -f "$ENTRY" ]; then
  echo "⚠️  Entrypoint $ENTRY not found. Skipping check."
  # Don't fail - might be a different structure
fi

echo "🏗️  Building..."
pnpm build

echo "▶️  Starting dev server on port $PORT..."
pnpm start
