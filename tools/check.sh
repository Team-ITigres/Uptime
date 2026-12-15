#!/bin/sh
# Usage: tools/check.sh <courseId>   — syntaxe + validation STANDARD.md §5 (sans exiger catalog.js)
cd "$(dirname "$0")/.." || exit 2
NODE=$(command -v node || echo "/Applications/T3 Code (Beta).app/Contents/MacOS/T3 Code (Beta)")
for f in courses/"$1"/*.js; do ELECTRON_RUN_AS_NODE=1 "$NODE" --check "$f" || exit 1; done
SKIP_CATALOG=1 ELECTRON_RUN_AS_NODE=1 "$NODE" tools/validate.js "$1"
