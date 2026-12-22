#!/bin/sh
# sh run.sh <character> [args]: build a character through the Blender queue, log to $LOG
cd "$(dirname "$0")/../../.."; n=$1; shift; LOG="${LOG:-/tmp/$n.log}"; node tools/dev/blender.mjs art/scripts/characters/$n.py -- "$@" > "$LOG" 2>&1; echo "exit $?"; grep -vE "Deprec|Baking map|use_nodes|INFO" "$LOG" | tail -${LINES_:-25}
