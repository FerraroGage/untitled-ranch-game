#!/bin/sh
# Usage: tools/go.sh NAME [WxH] [query]  with shots/NAME.json holding the views. Makes shots/NAME.jpg
cd "$(dirname "$0")/.." && node tools/look.mjs "$1" "shots/$1.json" "${2:-1280x720}" "${3:-}" && .venv/Scripts/python tools/sheet.py "shots/$1.jpg" "${4:-2}" $(node -e "console.log(Object.keys(JSON.parse(require('fs').readFileSync('shots/$1.json'))).map(k=>'shots/$1_'+k+'.jpg').join(' '))")
