#!/bin/bash
# pptx → PDF（Keynote）→ PNG → 計測。使い方: ./render.sh [part|deck] [dpi]
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
SK="${CONSUL_SKILL:-$HOME/.claude/skills/consulting-deck}/scripts"
N="${1:-deck}"; DPI="${2:-110}"
"$SK/pptx2pdf.sh" "$HERE/out/$N.pptx" "$HERE/out/$N.pdf" >/dev/null
rm -rf "$HERE/out/png-$N"; mkdir -p "$HERE/out/png-$N"
python3 "$SK/measure_pdf.py" "$HERE/out/$N.pdf" --png "$HERE/out/png-$N" --dpi "$DPI" --json "$HERE/out/$N.measure.json"
