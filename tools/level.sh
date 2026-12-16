#!/bin/sh
# Usage: tools/level.sh <id> — check standard + niveau OSPF
cd "$(dirname "$0")/.." || exit 2
NODE=$(command -v node || echo "/Applications/T3 Code (Beta).app/Contents/MacOS/T3 Code (Beta)")
tools/check.sh "$1" || exit 1
ELECTRON_RUN_AS_NODE=1 "$NODE" tools/level.js "$1" </dev/null
