#!/bin/bash
# pptx → PDF（Keynote 経由）。使い方: pptx2pdf.sh IN.pptx OUT.pdf
IN="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
OUT="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
rm -f "$OUT"
osascript <<OSA
tell application id "com.apple.Keynote"
  activate
  delay 1
  set d to open POSIX file "$IN"
  delay 2
  set outF to POSIX file "$OUT"
  export d to outF as PDF
  close d saving no
end tell
OSA
ls -la "$OUT"
