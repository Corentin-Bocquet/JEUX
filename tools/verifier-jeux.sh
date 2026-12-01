#!/bin/bash
# Vérifie des jeux avant publication : tests unitaires, partie complète dans le navigateur, planche de captures.
# usage : tools/verifier-jeux.sh id1,id2   (serveur http://localhost:8765 lancé, sharp installé dans /home/user/sbbuild)
cd "$(dirname "$0")/.."
OUT=${OUT:-/tmp/verif-jeux}
IDS=$(echo "$1" | tr ',' ' ')
T=""; for id in $IDS; do T="$T tests/$id.test.mjs"; done
node --test $T 2>&1 | grep -E "^# (pass|fail)|^not ok"
D=$OUT/$(echo "$1" | tr ',' '_'); rm -rf "$D"
node tests/e2e/allgames.cjs "$D" "$1" 2>&1 | grep -v "\[2m" | grep -E "\->|erreur|ERR|CONSOLE|TROP"
[ -d /home/user/sbbuild/node_modules/sharp ] && (cd /home/user/sbbuild && node -e '
const sharp=require("sharp"),fs=require("fs"),D=process.argv[1];const files=fs.readdirSync(D).filter(f=>/\.png$/.test(f)).sort().map(f=>D+"/"+f);
(async()=>{const W=260,H=563,cols=Math.min(6,files.length);const tiles=await Promise.all(files.map(async(f,i)=>({input:await sharp(f).resize(W,H).toBuffer(),left:(i%cols)*W,top:Math.floor(i/cols)*H})));
await sharp({create:{width:W*cols,height:H*Math.ceil(files.length/cols),channels:3,background:"#000"}}).composite(tiles).png().toFile(D+"/planche.png");console.log("planche:",D+"/planche.png")})()' "$D")
