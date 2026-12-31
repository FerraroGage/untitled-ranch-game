#!/bin/bash
# go.tmp.sh OUT "mode n every yaws opt" ...
out=$1; shift; i=0; fs=()
for a in "$@"; do set -- $a; node anim.tmp.mjs /tmp/ppl/_$i.png $1 $2 $3 $4 $5 | tail -1; fs+=(/tmp/ppl/_$i.png); i=$((i+1)); done
python3 - $out "${fs[@]}" <<'P'
import sys; from PIL import Image
i=[Image.open(f) for f in sys.argv[2:]]; o=Image.new('RGB',(max(q.width for q in i),sum(q.height for q in i))); y=0
for q in i: o.paste(q,(0,y)); y+=q.height
o.save(sys.argv[1])
P
