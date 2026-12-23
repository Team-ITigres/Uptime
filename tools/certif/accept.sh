#!/bin/bash
# Valide et publie UN cours de certification : tools/certif/accept.sh <id> "<message de commit>" ['[liste files]']
# Tout est contrôlé dans une copie propre de HEAD + le seul cours <id> (d'autres agents écrivent d'autres cours à côté).
# Passe le cours en status 'ready', contrôle la syntaxe, tools/level.sh et tools/e2e-browser.js, régénère l'index,
# commite le cours + catalog.js + index-meta.js et pousse sur main. Au moindre échec : rien n'est commité.
set -u
DST=$(cd "$(dirname "$0")/../.." && pwd)
T=${TMPDIR:-/tmp}/uptime-accept-$$
export UPTIME_PLAYWRIGHT=${UPTIME_PLAYWRIGHT:-/home/matteo/outils/layout-shift/node_modules/playwright-core}
id=$1; msg=$2; files=${3:-}
trap 'rm -rf "$T"' EXIT
cd "$DST" || exit 2
[ -d "courses/$id" ] || { echo "KO : courses/$id absent"; exit 1; }
mkdir -p "$T" && git archive HEAD | tar -x -C "$T" || exit 2
rm -rf "$T/courses/$id" && cp -a "courses/$id" "$T/courses/$id" || exit 1
cd "$T" || exit 2
for f in courses/"$id"/*.js; do node --check "$f" || { echo "KO syntaxe $f"; exit 1; }; done
python3 - "$id" "$files" <<'EOF' || { echo "KO catalogue"; exit 1; }
import re, sys, os
cid, files = sys.argv[1], sys.argv[2]
s = open('catalog.js').read()
m = re.search(r"^\s*\{ id: '%s',[^\n]*$" % cid, s, re.M); assert m, 'cours absent du catalogue'
line = m.group(0); new = re.sub(r"files: \[[^\]]*\]", "files: " + files, line) if files else line
new = new.replace("status: 'soon'", "status: 'ready'")
lst = re.search(r"files: \[([^\]]*)\]", new).group(1).replace("'", "").replace(" ", "").split(",")
miss = [f for f in lst if not os.path.exists('courses/%s/%s' % (cid, f))]; assert not miss, 'fichiers absents : %s' % miss
extra = [f for f in os.listdir('courses/' + cid) if f not in lst]
if extra: print('ATTENTION fichiers non listés dans files :', extra)
open('catalog.js', 'w').write(s.replace(line, new))
EOF
out=$(sh tools/level.sh "$id" 2>&1 | tail -2); echo "$out"
echo "$out" | grep -q "NIVEAU OSPF OK : $id" || { echo "KO niveau : rien n'est commité"; exit 1; }
find "courses/$id" -size +200k -printf 'ATTENTION fichier de plus de 200 Ko : %p %k Ko\n'
e2e=$(node tools/e2e-browser.js "$T" "$id" 2>&1 | grep "^$id " | head -1); echo "$e2e"
echo "$e2e" | grep -q "^$id ok" || { echo "KO navigateur : rien n'est commité"; exit 1; }
node tools/build-index.js | tail -1 || { echo "KO index"; exit 1; }
cp catalog.js index-meta.js "$DST/" && cd "$DST" || exit 1
git add -A "courses/$id" && git add catalog.js index-meta.js && git commit -q -m "$msg" || { echo "KO : rien à commiter"; exit 1; }
git fetch -q origin; [ -z "$(git log --oneline HEAD..origin/main)" ] || git merge -q --no-edit origin/main
git push -q origin main 2>&1 | tail -1
echo "PUBLIÉ $(git log --oneline -1 | cut -c1-70)"
