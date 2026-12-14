#!/usr/bin/env bash
set -uo pipefail

# Rahat Platform development environment requirements.
MIN_NODE="20.10.0"
MIN_PNPM="9.0.0"

PASS=0
FAIL=0

print_pass() {
  printf '\033[32m[PASS]\033[0m %s\n' "$1"
  PASS=$((PASS + 1))
}

print_fail() {
  printf '\033[31m[FAIL]\033[0m %s\n' "$1"
  FAIL=$((FAIL + 1))
}

print_info() {
  printf '[INFO] %s\n' "$1"
}

version_at_least() {
  local actual="${1#v}"
  local required="${2#v}"
  local actual_part required_part
  local -a actual_parts required_parts

  IFS='.' read -r -a actual_parts <<< "$actual"
  IFS='.' read -r -a required_parts <<< "$required"

  for i in 0 1 2; do
    actual_part="${actual_parts[$i]:-0}"
    required_part="${required_parts[$i]:-0}"

    actual_part="${actual_part%%[^0-9]*}"
    required_part="${required_part%%[^0-9]*}"
    actual_part="${actual_part:-0}"
    required_part="${required_part:-0}"

    if (( actual_part > required_part )); then
      return 0
    elif (( actual_part < required_part )); then
      return 1
    fi
  done

  return 0
}

echo "Rahat Platform - Development Environment Check"
echo "----------------------------------------------"

# Node.js
if ! command -v node >/dev/null 2>&1; then
  print_fail "Node.js is not installed. Install Node.js ${MIN_NODE} or newer."
else
  NODE_VERSION="$(node --version 2>/dev/null || true)"
  if [ -z "$NODE_VERSION" ]; then
    print_fail "Unable to read Node.js version."
  elif version_at_least "$NODE_VERSION" "$MIN_NODE"; then
    print_pass "Node.js ${NODE_VERSION} (minimum ${MIN_NODE})"
  else
    print_fail "Node.js ${NODE_VERSION} is too old. Minimum: ${MIN_NODE}."
  fi
fi

# pnpm
if ! command -v pnpm >/dev/null 2>&1; then
  print_fail "pnpm is not installed. Enable it with Corepack or install pnpm ${MIN_PNPM}+."
else
  PNPM_VERSION="$(pnpm --version 2>/dev/null || true)"
  if [ -z "$PNPM_VERSION" ]; then
    print_fail "Unable to read pnpm version."
  elif version_at_least "$PNPM_VERSION" "$MIN_PNPM"; then
    print_pass "pnpm ${PNPM_VERSION} (minimum ${MIN_PNPM})"
  else
    print_fail "pnpm ${PNPM_VERSION} is too old. Minimum: ${MIN_PNPM} for lockfile v9."
  fi
fi

# Docker CLI and daemon
if ! command -v docker >/dev/null 2>&1; then
  print_fail "Docker CLI is not installed. Install Docker Desktop or Docker Engine."
else
  DOCKER_VERSION="$(docker --version 2>/dev/null || true)"
  if [ -n "$DOCKER_VERSION" ]; then
    print_pass "Docker CLI detected: ${DOCKER_VERSION}"
  else
    print_fail "Docker CLI exists but its version could not be read."
  fi

  if docker info >/dev/null 2>&1; then
    print_pass "Docker daemon is running and accessible."
  else
    print_fail "Docker daemon is not running or current user has no access."
    print_info "Start Docker Desktop / Docker Engine, then retry."
  fi
fi

echo "----------------------------------------------"
printf 'Results: %s passed, %s failed\n' "$PASS" "$FAIL"

if (( FAIL > 0 )); then
  echo "Environment validation failed."
  exit 1
fi

echo "Environment validation successful."
exit 0
