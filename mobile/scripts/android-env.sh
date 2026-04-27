#!/usr/bin/env bash

setup_android_env() {
  local sdk_candidates=(
    "${ANDROID_SDK_ROOT:-}"
    "${ANDROID_HOME:-}"
    "$HOME/Android/Sdk"
    "/opt/android-sdk"
    "/usr/lib/android-sdk"
  )

  local sdk_root=""
  local candidate=""
  for candidate in "${sdk_candidates[@]}"; do
    if [[ -n "$candidate" && -d "$candidate/platform-tools" ]]; then
      sdk_root="$candidate"
      break
    fi
  done

  if [[ -z "$sdk_root" ]]; then
    echo "[android-env] Android SDK not found. Set ANDROID_HOME or ANDROID_SDK_ROOT." >&2
    return 1
  fi

  export ANDROID_HOME="$sdk_root"
  export ANDROID_SDK_ROOT="$sdk_root"
  export PATH="$ANDROID_SDK_ROOT/platform-tools:$ANDROID_SDK_ROOT/emulator:$ANDROID_SDK_ROOT/cmdline-tools/latest/bin:$PATH"

  if ! command -v adb >/dev/null 2>&1; then
    echo "[android-env] adb not found in PATH after SDK setup." >&2
    return 1
  fi
}
