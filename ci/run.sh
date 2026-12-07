#!/usr/bin/env bash
# The project's checks, the same locally and in CI: bash ci/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Tools installed"
npm ci --no-fund --no-audit

echo "== Scripts parse"
shopt -s nullglob
for file in app/parts/*.js scripts/*.mjs tests/*.mjs; do node --check "$file"; done

echo "== Tests"
npm test --silent

echo "== The app fits Slice OS's limits, and every file builds"
npm run --silent check

echo "== The publish bundle builds"
npm run --silent bundle
