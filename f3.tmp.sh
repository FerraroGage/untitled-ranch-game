i=0; for a in "$@"; do set -- $a; node fp.tmp.mjs /tmp/ppl/_f$i.png $1 $2 $3 $4,w=320,h=180 2>&1 | tail -1 | cut -c1-120; i=$((i+1)); done; python3 -c "
from PIL import Image
i=[Image.open(f'/tmp/ppl/_f{n}.png') for n in range($i)]
o=Image.new('RGB',(i[0].width,sum(q.height+8 for q in i)));y=0
for q in i: o.paste(q,(0,y)); y+=q.height+8
o.save('/tmp/ppl/f.png')"
