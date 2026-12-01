#!/bin/bash
# Publie des jeux vérifiés : ajoute leurs fichiers (et dépendances) au commit, les rend visibles (PUBLISHED), teste, pousse sur main.
# usage : tools/publier-jeux.sh "id1 id2" "message de commit"
cd "$(dirname "$0")/.."
F=$(node -e '
const fs=require("fs"),path=require("path");const ids=process.argv[1].split(" ");const seen=new Set();
const walk=(f)=>{if(seen.has(f)||!fs.existsSync(f))return;seen.add(f);const s=fs.readFileSync(f,"utf8");for(const m of s.matchAll(/(?:import|from)\s*\(?\s*["\x27](\.[^"\x27]+)["\x27]/g))walk(path.normalize(path.join(path.dirname(f),m[1])));for(const m of s.matchAll(/@import\s+(?:url\()?["\x27]([^"\x27]+)["\x27]/g))walk(path.normalize(path.join(path.dirname(f),m[1])));};
for(const id of ids)for(const f of ["js/games/"+id+".js","js/views/"+id+".js","css/g/"+id+".css","tests/"+id+".test.mjs"])walk(f);
console.log([...seen].join(" "))' "$1")
if python3 -c 'import sys; sys.exit(0 if any(chr(0x2014) in open(f,encoding="utf8").read() for f in sys.argv[1:]) else 1)' $F; then echo "TIRET CADRATIN TROUVE"; exit 1; fi
python3 - "$1" <<'PY'
import re,sys
p='js/games/index.js'; s=open(p).read()
m=re.search(r'export const PUBLISHED = new Set\(\[(.*?)\]\);',s)
cur=[x.strip().strip('"') for x in m.group(1).split(",") if x.strip()]
for i in sys.argv[1].split():
    if i not in cur: cur.append(i)
s=s.replace(m.group(0),'export const PUBLISHED = new Set(['+", ".join('"'+x+'"' for x in cur)+']);')
open(p,'w').write(s)
PY
git add js/games/index.js $F
R=$(node --test $(git ls-files 'tests/*.test.mjs') $(git diff --cached --name-only | grep 'test.mjs$') 2>&1 | grep -E "^# (pass|fail)|^not ok")
echo "$R"
if echo "$R" | grep -q "^# fail [1-9]"; then echo "TESTS EN ECHEC : rien n'est publié"; git reset -q; git checkout js/games/index.js; exit 1; fi
git commit -q -m "$2

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_011wbmH9yZUacTkZTVZpbSTc" && git push -u origin main 2>&1 | tail -1
