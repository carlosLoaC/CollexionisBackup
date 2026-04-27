#!/bin/bash
set -euo pipefail

TARGET_FILE="${1:-dist/main.js}"

if [ ! -f "$TARGET_FILE" ]; then
  echo "Missing $TARGET_FILE. Build artifacts not found."
  exit 1
fi

echo "build: using precompiled dist artifacts ($TARGET_FILE)"
