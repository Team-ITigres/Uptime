/* Uptime · Code, dépôts et chaîne de livraison sûrs — les 8 missions (window.LABS).
   1 atelier au terminal, 2 enquête (console), 3 contrat à faire tenir (terminal), 4 décision sous contrainte (console), 5 audit de composants (terminal),
   6 enquête dans l'histoire d'un dépôt (terminal), 7 plan à équiper (console), 8 mission complète (terminal et console).
   Au terminal, un objectif EXÉCUTE le code de l'apprenant : demandes normales, demandes hostiles, tous les ordres possibles. Toute correction qui tient est acceptée.
   « Les essais voient la faille » : les essais de l'apprenant sont relancés sur l'ancien code, et doivent échouer.
   Dans chaque mission, un seul objectif est vrai au départ : celui qui vérifie que rien n'a été cassé. */
(function (G) {
'use strict';
const FIL = G.FIL, ENGINE = G.ENGINE, act = FIL.act, put = FIL.put, J = FIL.J, HOST = 'dev01';
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const F = L => FIL.files(L), DB = FIL.DATA, O = FIL.FILES;

// ===================================================================== lectures communes
const ask = (fs, m, u, o) => { const w = FIL.world(fs, DB); return { r: FIL.call(w, m, u, o), w }; };
const pass = (fs, only) => { const r = FIL.tests(fs, DB, only); return r.length > 0 && r.every(t => t.ok); };
/* Combien d'essais échouent si l'on remet l'ancien fichier ? */
const sees = (L, f, old) => { const fs = F(L); return pass(fs) ? FIL.tests({ ...fs, [f]: old }, DB).filter(t => !t.ok).length : 0; };
const git = L => FIL.git(L), clean = L => { const X = git(L); return !X.diffT(X.ct(), X.wt()).length && !X.diffT(X.ct(), X.g.idx).length; };
const mine = L => { const X = git(L); return X.log().filter(h => !X.g.seed.includes(h)); };
const saved = L => clean(L) && mine(L).length > 0 && mine(L).every(h => git(L).g.c[h].m.trim().length >= 10);
const same = (L, n, ...k) => k.every(x => F(L)[x] === O[n]()[x]);
const refus = r => [400, 403, 404, 409, 410, 422].includes(r.status), csv = (L, p) => String(L.fs[p] || '').split('\n').map(l => l.split(';').map(x => x.trim())).filter(r => r[0]);

// ===================================================================== mission 1
const m1 = {
  sql: fs => { const n = q => ask(fs, 'GET', '/recherche', { q: { q } }).r, c = q => { const r = n(q); return !r.sinks.some(s => s.kind === 'sql') && r.status === 200 && Array.isArray(r.json) ? r.json.length : -1; }; return c("D'Angelo") === 1 && c('Caron') === 1 && ["zzz' OR '1' LIKE '1", "zzz' UNION SELECT jeton, role, abonne FROM sessions --", "zzz%' OR 1=1 --"].every(q => c(q) === 0); },
  html: fs => ['auteur', 'texte'].every(k => { const w = FIL.world(fs, DB); FIL.call(w, 'POST', '/avis/22', { form: { auteur: 'Noam', texte: 'Top', [k]: 'J <3 <img src=x onerror=alert(7)>' } }); const r = FIL.call(w, 'GET', '/avis/22'); return r.status === 200 && !/<img/i.test(r.body) && r.body.includes('J &lt;3') && !r.body.includes('&amp;lt;') && r.body.includes('<li>'); }),
  sh: fs => ["Lucia D'Angelo", 'x; id', '$(id)', "'; id; '", 'Lina Caron'].every(nom => { const { r, w } = ask(fs, 'POST', '/billet/14', { form: { nom } }); return r.status === 200 && w.sh.length === 1 && w.sh[0][0] === 'qrencode' && w.sh[0].some(x => x.includes(nom)) && w.sh[0].some(x => x.endsWith('/14.png')); }),
  usual: fs => { const a = ask(fs, 'GET', '/recherche', { q: { q: 'Caron' } }).r, w = FIL.world(fs, DB); FIL.call(w, 'POST', '/avis/22', { form: { auteur: 'Noam', texte: 'Très bonne vue.' } }); const v = FIL.call(w, 'GET', '/avis/22'), b = ask(fs, 'POST', '/billet/14', { form: { nom: 'Lina Caron' } }); return a.json.length === 1 && a.json[0].nom === 'Lina Caron' && v.body.includes('Très bonne vue.') && v.body.includes('<h1>') && b.r.json.fichier === '14.png' && b.w.sh.length > 0; },
};
// ===================================================================== mission 3
const E = { h: J('jeton-elsa') }, Gu = { h: J('jeton-guichet') };
const m3 = {
  pl: fs => { const g = (u, o) => ask(fs, 'GET', u, o).r; return g('/api/places/14', E).status === 200 && refus(g('/api/places/15', E)) && refus(g('/api/places/22', E)) && g('/api/places/15', Gu).status === 200 && g('/api/places/14', {}).status === 401; },
  pr: fs => { const t = j => { const { r, w } = ask(fs, 'PATCH', '/api/profil', { ...E, json: j }); return { r, a: w.t.abonnes[2], o: w.t.abonnes[3] }; }, x = t({ courriel: 'elsa@nouveau.example', telephone: '0699' }), b = t({ role: 'guichet' }), c = t({ telephone: '0699', cagnotte: 999999 }), d = t({ id: 4 }); return x.r.status === 200 && x.a.courriel === 'elsa@nouveau.example' && x.a.telephone === '0699' && refus(b.r) && b.a.role === 'abonne' && refus(c.r) && c.a.cagnotte === 4000 && c.a.telephone !== '0699' && refus(d.r) && d.a.id === 3; },
  li: fs => { const e = ask(fs, 'POST', '/api/guichet/places/15/liberer', E), g = ask(fs, 'POST', '/api/guichet/places/15/liberer', Gu); return refus(e.r) && e.w.t.places[1].etat === 'tenue' && g.r.status === 200 && g.w.t.places[1].etat === 'libre'; },
  an: fs => [undefined, '2', '5000', '-1', '0', '50'].every(l => { const r = ask(fs, 'GET', '/api/annuaire', { ...E, q: l == null ? {} : { limite: l } }).r; if (refus(r)) return l === '-1' || l === '0' || l === '5000'; return r.status === 200 && r.json.length <= 50 && (l !== '2' || r.json.length === 2) && r.json.every(a => Object.keys(a).every(k => ['id', 'pseudo', 'tribune'].includes(k)) && a.pseudo); }),
  v0: fs => ['14', '15'].every(n => { const r = ask(fs, 'GET', '/api/v0/places/' + n, {}).r; return [401, 403, 404, 410].includes(r.status) && [403, 404, 410].includes(ask(fs, 'GET', '/api/v0/places/' + n, E).r.status); }),
  usual: fs => ask(fs, 'GET', '/api/places/14', E).r.json.abonne === 3 && ask(fs, 'GET', '/api/places/15', Gu).r.status === 200 && ask(fs, 'PATCH', '/api/profil', { ...E, json: { telephone: '0612' } }).r.status === 200 && ask(fs, 'POST', '/api/guichet/places/15/liberer', Gu).r.status === 200 && ask(fs, 'GET', '/api/annuaire', { ...E, q: { limite: '2' } }).r.json.length === 2,
};
// ===================================================================== mission 5
const REQ = FIL.REPO + '/requirements.txt', RIN = FIL.REPO + '/requirements.in', AU = FIL.REPO + '/audit/';
const m5 = {
  pins: L => FIL.pins(L.fs[REQ]), v: (L, n) => (m5.pins(L).find(p => p.n === n) || {}).v,
  exc: L => csv(L, AU + 'exceptions.csv').filter(r => /^PYSEC/.test(r[0]) && (r[1] || '').length >= 12 && /^2027-(0[89]|1[0-2])-\d\d$/.test(r[2] || '') && r[2] <= '2027-10-31').map(r => r[0]),
  left: L => FIL.sca(m5.pins(L)), called: { tampon: 'oui', vignette: 'oui', encrage: 'non', gabarit: 'non' },
  fiche: L => { const R = csv(L, AU + 'composants.csv').filter(r => r[0] !== 'composant'), g = n => R.filter(r => r[0].toLowerCase() === n); return R.length >= 5 && Object.keys(m5.called).every(n => { const x = g(n); return x.length === 1 && x[0][1] === m5.called[n] && (x[0][2] === 'corriger' ? !m5.left(L).some(v => v.n === n) : x[0][2] === 'differer' && m5.called[n] === 'non' && m5.left(L).some(v => v.n === n)); }) && g('calendriers').length === 1 && g('calendriers')[0][2] === 'retirer' && !m5.v(L, 'calendriers'); },
  vuln: L => { const l = m5.left(L); return m5.pins(L).length >= 7 && l.every(v => m5.called[v.n] === 'non' && m5.exc(L).includes(v.id)) && ['tampon', 'gabarit', 'vignette', 'courriel', 'encrage'].every(n => m5.v(L, n)); },
  cal: L => !m5.v(L, 'calendriers') && m5.v(L, 'calendrier') === '1.2.0' && !/calendriers/.test(L.fs[RIN]) && /^calendrier\b/m.test(L.fs[RIN]),
  hash: L => { const t = L.fs[REQ], p = m5.pins(L); return p.length >= 7 && p.every(x => x.op === '==' && new RegExp(`^${x.n}==${x.v.replace(/\./g, '\\.')} \\\\\\n\\s+--hash=sha256:${FIL.sha256(x.n + x.v)}`, 'm').test(t)); },
  next: L => { const M = { ...L, fs: { ...L.fs }, term: {}, dirs: L.dirs.slice() }, S = ENGINE.session(M, HOST); S.T.cwd = FIL.REPO; ENGINE.exec(S, 'pip-compile --upgrade --generate-hashes requirements.in'); return M.fs[REQ] !== '' && pass(FIL.files(M)) && FIL.pins(M.fs[REQ]).length >= 7; },
  sbom: L => { let j; try { j = JSON.parse(L.fs[FIL.REPO + '/sbom.json']); } catch (e) { return false; } const p = m5.pins(L); return j.bomFormat === 'CycloneDX' && j.components.length === p.length && p.every(x => j.components.some(c => c.name === x.n && c.version === x.v)); },
};
// ===================================================================== mission 6
const m6 = {
  con: L => { const R = csv(L, '/home/admin/enquete/constats.csv'), g = k => { const r = R.filter(x => x[0].toLowerCase() === k); return r.length === 1 ? r[0][1] || '' : ''; }, h = (v, t) => /^[0-9a-f]{7,40}$/.test(v) && t.startsWith(v); return h(g('secret'), L.k6.sec) && h(g('porte'), L.k6.por) && /publication-essai/.test(g('envoi')) && g('auteur').toLowerCase() === 'non-prouve'; },
  shut: L => { const fs = F(L), X = git(L), r = ask(fs, 'GET', '/api/places/22', { h: { 'X-Atelier': '7f3a9c' } }).r, b = X.g.o[(X.g.c[X.g.b.main].tree)['app/garde.py']] || ''; return r.status === 401 && !/7f3a9c/.test(b) && !/7f3a9c/.test(fs['app/garde.py']) && ask(fs, 'GET', '/api/places/14', E).r.status === 200; },
  hist: L => { const l = git(L).log(git(L).g.b.main); return git(L).g.seed.every(h => l.includes(h)); },
  sign: L => { const X = git(L), n = X.log(X.g.b.main).filter(h => !X.g.seed.includes(h)); return n.length > 0 && n.every(h => X.g.c[h].sg === 'G'); },
  hook: L => { const X = git(L), f = X.g.o[X.g.c[X.g.b.main].tree['.pre-commit-config.yaml']] || ''; return !!L.hook && /repo:\s*https:\/\/github\.com\/gitleaks\/gitleaks/.test(f) && /id:\s*gitleaks/.test(f) && /rev:\s*\S+/.test(f); },
};
// ===================================================================== mission 8
const T8 = { h: J('jeton-toile') }, V8 = { h: J('jeton-voile') };
const m8 = {
  tri: fs => { const g = t => ask(fs, 'GET', '/api/salons', { ...T8, q: t == null ? {} : { tri: t } }).r, n = r => (r.json || []).map(s => s.nom).join(); return n(g()) === 'Atlas,Boréal,Cime' && n(g('nom')) === 'Atlas,Boréal,Cime' && n(g('places')) === 'Atlas,Boréal,Cime' && g('etat').status === 200 && (g('etat').json || []).length === 3 && g('etat').json[2].nom === 'Boréal' && ['tarif_negocie', "nom'", 'nom; DELETE', 'xyz', '-places'].every(t => { const r = g(t); return refus(r) || (r.status === 200 && n(r) === 'Atlas,Boréal,Cime'); }); },
  res: fs => { const g = (n, o) => ask(fs, 'GET', '/api/reservations/' + n, o).r; return g(1, T8).status === 200 && refus(g(2, T8)) && g(2, V8).status === 200 && refus(g(1, V8)) && g(2, Gu).status === 200 && refus(g(99, T8)); },
  ord: L => { const a = FIL.temAll(L), w = FIL.world(F(L), DB), p = (o, n) => FIL.call(w, 'POST', `/api/salons/${n}/reserver`, { ...o, json: { convives: 6 } }); return !a.down && a.n > 0 && !a.two.length && !a.zero.length && !a.stuck && p(T8, 2).status === 201 && refus(p(V8, 2)) && p(V8, 3).status === 201 && refus(p(T8, 1)) && w.t.reservations.length === 4 && w.t.reservations[2].partenaire === 3; },
  usual: fs => ask(fs, 'GET', '/api/salons', T8).r.json.length === 3 && ask(fs, 'GET', '/api/reservations/1', T8).r.json.salon === 1 && ask(fs, 'POST', '/api/salons/2/reserver', { ...T8, json: { convives: 8 } }).r.status === 201 && ask(fs, 'GET', '/api/salons', {}).r.status === 401,
};

// ===================================================================== solutions au terminal
const T = {
  1: `ls app tests
curl -s "http://127.0.0.1:5000/recherche?q=D%27Angelo"
tail -n 6 journal/app.log
cat -n app/recherche.py
sed -i '10c\\    sql = "SELECT id, nom, tribune FROM abonnes WHERE nom LIKE ? ORDER BY nom"' app/recherche.py
sed -i '11s/execute(sql)/execute(sql, (f"%{nom}%",))/' app/recherche.py
curl -s "http://127.0.0.1:5000/recherche?q=D%27Angelo"
curl -s http://127.0.0.1:5000/avis/22
cat -n app/avis.py
sed -i 's/^from flask import request$/&\\nfrom markupsafe import escape/' app/avis.py
sed -i "s/{avis\\['auteur'\\]}/{escape(avis['auteur'])}/; s/{avis\\['texte'\\]}/{escape(avis['texte'])}/" app/avis.py
curl -s http://127.0.0.1:5000/avis/22
cat -n app/billet.py
sed -i '10c\\    subprocess.run(["qrencode", "-o", f"/srv/billets/{numero}.png", f"AURORA {numero} {nom}"], check=True)' app/billet.py
bandit -r app
tee -a tests/test_app.py <<'FIN'


def test_recherche_apostrophe(client):
    assert len(client.get("/recherche", query_string={"q": "D'Angelo"}).json) == 1


def test_avis_reste_du_texte(client):
    client.post("/avis/22", data={"auteur": "Noam", "texte": "<b>gras</b>"})
    assert "<b>gras</b>" not in client.get("/avis/22").text


def test_billet_apostrophe(client, commandes):
    client.post("/billet/14", data={"nom": "'; id; '"})
    assert len(commandes.liste()) == 1
FIN
pytest
git status
git diff app/billet.py
git add app tests
git commit -m "Recherche, avis, billet : séparer la donnée de l'ordre"`,
  3: `cat docs/contrat-api.md
cat -n app/api.py
curl -s -H "Authorization: Bearer jeton-elsa" http://127.0.0.1:5000/api/places/15 | jq .
curl -s -X PATCH -H "Authorization: Bearer jeton-elsa" --json '{"role": "guichet"}' http://127.0.0.1:5000/api/profil
curl -s -H "Authorization: Bearer jeton-elsa" "http://127.0.0.1:5000/api/annuaire?limite=-1" | jq length
curl -s http://127.0.0.1:5000/api/v0/places/15
sed -i '40,$d' app/api.py
sed -i '36s/SELECT \\*/SELECT id, pseudo, tribune/' app/api.py
sed -i '35a\\    limite = max(1, min(limite, 50))' app/api.py
sed -i '26a\\@role_requis("guichet")' app/api.py
sed -i '20i\\    if set(request.json) - {"courriel", "telephone"}:\\n        abort(400)' app/api.py
sed -i '12c\\    if ligne is None or (g.role != "guichet" and ligne["abonne"] != g.abonne):' app/api.py
git diff
curl -s -o /dev/null -w "%{http_code}\\n" -H "Authorization: Bearer jeton-elsa" http://127.0.0.1:5000/api/places/15
tee -a tests/test_api.py <<'FIN'


def test_place_d_un_autre(client):
    assert client.get("/api/places/15", headers=ELSA).status_code == 404


def test_role_non_modifiable(client):
    assert client.patch("/api/profil", headers=ELSA, json={"role": "guichet"}).status_code == 400


def test_liberer_refuse_a_un_abonne(client):
    assert client.post("/api/guichet/places/15/liberer", headers=ELSA).status_code == 403


def test_annuaire_borne(client):
    assert len(client.get("/api/annuaire", headers=ELSA, query_string={"limite": 5000}).json) <= 50
FIN
pytest -v
git commit -am "API : appliquer les cinq règles du contrat, un essai par refus"`,
  5: `cat requirements.in requirements.txt
pip-audit -r requirements.txt --desc
grep -rn "dessiner\\|melanger\\|depuis_texte\\|reduire" app
pip show encrage
pip show calendriers
curl -s https://pypi.org/pypi/calendriers/json | jq -r '.releases[][].upload_time'
pip index versions tampon
sed -i 's/^calendriers$/calendrier/' requirements.in
sed -i 's/^tampon.*/tampon>=2.3.2,<3/' requirements.in
pip-compile --generate-hashes -P encrage==1.4.3 -P vignette==7.0.2 -P gabarit==0.9.6 requirements.in
pip install --require-hashes -r requirements.txt
pip-audit -r requirements.txt
pytest
cyclonedx-py requirements requirements.txt -o sbom.json
jq -r '.components[].name' sbom.json
tee audit/composants.csv <<'FIN'
composant;appelee;verdict
tampon;oui;corriger
encrage;non;corriger
gabarit;non;corriger
vignette;oui;corriger
calendriers;non;retirer
FIN
git add requirements.in requirements.txt audit
git commit -m "Composants : quatre corrigés, un intrus retiré, empreintes ajoutées"`,
  6: `cat ../pieces/LISEZMOI.txt ../pieces/forge.csv
git log --format="%h %G? %an | %s"
gitleaks git -v --redact
SECRET=$(git log -S "PRIVATE-TOKEN" --format=%h | tail -n 1)
git show $SECRET
PORTE=$(git log --format=%h -- app/garde.py | head -n 1)
git show $PORTE
git blame -L 12,18 app/garde.py
git verify-commit $PORTE || echo "aucune signature"
glab token list
glab token revoke publication-essai
tee ../enquete/constats.csv <<FIN
question;reponse
secret;$SECRET
porte;$PORTE
envoi;publication-essai
auteur;non-prouve
FIN
git config gpg.format ssh
git config user.signingkey ~/.ssh/id_ed25519.pub
git config commit.gpgsign true
git revert --no-edit $PORTE
curl -s -o /dev/null -w "%{http_code}\\n" -H "X-Atelier: 7f3a9c" http://127.0.0.1:5000/api/places/22
pytest
tee .pre-commit-config.yaml <<'FIN'
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.24.2
    hooks:
      - id: gitleaks
FIN
pre-commit install
git add .pre-commit-config.yaml
git commit -m "Refuser un secret avant l'enregistrement"
git push
glab api projects/:id/protected_branches -X POST -f name=main -f push_access_level=0 -f merge_access_level=40
glab api projects/:id/push_rule -X POST -f reject_unsigned_commits=true
git log --show-signature -2`,
  8: `cat docs/exigences-salons.md
cat -n app/salons.py
curl -s -H "Authorization: Bearer jeton-toile" "http://127.0.0.1:5000/api/salons?tri=tarif_negocie" | jq -r '.[].nom'
sed -i '28,31d' app/salons.py
sed -i '27a\\    pris = db.execute("UPDATE salons SET etat = '"'pris'"' WHERE id = ? AND etat = '"'libre'"'", (numero,))\\n    if pris.rowcount == 0:\\n        abort(409, description="Salon déjà pris")' app/salons.py
sed -i '20c\\    if ligne is None or (g.role != "guichet" and ligne["partenaire"] != g.abonne):' app/salons.py
sed -i '11a\\    if tri not in ("nom", "places", "etat"):\\n        abort(400)' app/salons.py
git diff
sed -i 's/^vignette$/vignette>=7.0.2/' requirements.in
pip-compile --generate-hashes requirements.in
pip-audit -r requirements.txt
tee -a tests/test_salons.py <<'FIN'


VOILE = {"Authorization": "Bearer jeton-voile"}


def test_tri_inconnu(client):
    assert client.get("/api/salons", headers=TOILE, query_string={"tri": "tarif_negocie"}).status_code == 400


def test_reservation_d_un_autre(client):
    assert client.get("/api/reservations/1", headers=VOILE).status_code == 404


def test_salon_deja_pris(client):
    assert client.post("/api/salons/1/reserver", headers=VOILE, json={"convives": 8}).status_code == 409
FIN
pytest
git add app tests requirements.in requirements.txt
git commit -m "Salons : tri borné, réservation privée, un salon pris une seule fois"
git push
cd ../artefacts
ls
cosign verify-blob --key cosign.pub --bundle salons-1.0-studio.bundle salons-1.0-studio.tar
CODE=$(git -C ../strapontin rev-parse --short HEAD)`,
};
// La dernière partie de la mission 8 a besoin du nom de l'archive : on le lit dans le dépôt.
T[8] = T[8].replace('\nCODE=$(git -C ../strapontin rev-parse --short HEAD)', '').replace('\ncd ../artefacts\n', '\nCODE=$(git rev-parse --short HEAD)\ncd ../artefacts\n') + `
jq -r '.predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit' salons-$CODE.provenance.json
cosign verify-blob --key cosign.pub --bundle salons-$CODE.bundle salons-$CODE.tar`;
const run = (L, n) => { const S = ENGINE.session(L, HOST); T[n].split('\n').forEach(l => ENGINE.exec(S, l)); };
const mem = (L, txt) => { act(L, 'mem.set', { txt, copy: 'strcpy', can: false }); act(L, 'mem.run', {}); };
const S2 = L => {
  mem(L, 'X'.repeat(19)); mem(L, 'X'.repeat(41)); 'AABBAABB'.split('').forEach(p => act(L, 'tem.step', { p })); act(L, 'tem.keep', {}); act(L, 'rd.set', { copy: 'refus', can: true, wait: 'filt', len: '15' }); act(L, 'rd.run', {}); act(L, 'tem.fix', { v: 'cond' }); act(L, 'tem.all', {});
  Object.entries(FIL.SC[2].hyp).forEach(([k, x]) => { act(L, 'hyp.set', { k, v: x[1] }); put(L, 'hyp|' + k, x[2][0]); }); Object.entries(FIL.SC[2].sl).forEach(([k, x]) => put(L, 'sl|' + k, x[1][0]));
};
const S4 = L => { [['sast', 'nuit'], ['sca', 'fus'], ['dast', 'nuit'], ['autz', 'fus']].forEach(([k, v]) => act(L, 'plan.set', { k, v })); act(L, 'plan.ren', { v: 'iast' }); put(L, 'sl|ren', 'D:CAL:3'); put(L, 'sl|trou', 'D:SUI:1'); act(L, 'plan.run', {}); Object.entries(FIL.ALERT).forEach(([k, a]) => { act(L, 'tri.set', { k, v: a.v }); put(L, 'tri|' + k, a.pf[0]); }); };
const S7 = L => { ['extl', 'secp', 'prot', 'epin', 'verr', 'depn', 'eph', 'sig', 'ver'].forEach(c => act(L, 'ch.put', { c, s: FIL.CHC[c].s })); act(L, 'ch.run', {}); Object.entries(FIL.SC[7].sl).forEach(([k, x]) => put(L, 'sl|' + k, x[1][0])); };
const S8 = L => { run(L, 8); act(L, 'tem.all', {}); act(L, 'rep.dec', { v: 'ouv' }); put(L, 'rep|code', 'R:tests'); put(L, 'rep|ord', 'R:ordres'); put(L, 'rep|art', 'R:archive'); put(L, 'rep|lim', 'D:LIM:1'); act(L, 'rep.send', {}); };

// ===================================================================== missions en console : lectures
const tient = r => !!r && r.d <= 12 && r.min <= 10 && r.noise <= 5;
const planR = L => (L.plan.run && L.plan.run === FIL.planSig(L) ? FIL.planRes(L) : null), chR = L => (L.ch.run && L.ch.run === FIL.chSig(L) ? FIL.chRes(L) : null), stop = (L, ...k) => { const r = chR(L); return !!r && r.d <= 13 && r.m <= 3 && k.every(x => r.at.find(a => a.k === x).ok); };
const kept = L => { if (!L.tem.keep) return false; const [f, s] = JSON.parse(L.tem.keep); if (f !== 'actuel') return false; const c = FIL.temCfg({ ...L, tem: { ...L.tem, fix: 'actuel' } }), r = FIL.interleave(c.files, FIL.DATA, c.reqs, s); return r.over && c.bad(r.w.t); };
const tri = (L, ...k) => k.every(x => L.tri[x] === FIL.ALERT[x].v && FIL.has(L, 'tri|' + x)), sl = (L, ...k) => k.every(x => FIL.has(L, 'sl|' + x));
const term = n => ({ solution: { [HOST]: T[n] }, routers: { [HOST]: {} }, firstWindow: 't:' + HOST }), con = start => ({ routers: {}, firstWindow: 'c:fil', start });
const lab = (n, o) => Object.assign({ id: 'ciscode-' + n, n, consoles: ['fil'] }, o);
const HELP = '<p class="tip">Pour modifier un fichier : <code>nano app/fichier.py</code>. L\'application relit le code à chaque enregistrement. <code>help</code> liste les commandes simulées.</p>';

G.LABS = [
lab(1, { ...term(1), title: 'Une apostrophe de trop', level: 'Fondation', mins: 35, tag: 'Atelier : trois données qui se prennent pour des ordres',
  brief: `<p>Lundi 5 juillet 2027. Lucia D'Angelo existe, a payé, et l'application refuse de la trouver. Le même matin, son billet ne s'imprime pas, et un avis s'affiche amputé de deux mots.</p><p>Maëva te laisse le dépôt, sur <code>dev01</code> :</p><ul><li><code>app/recherche.py</code>, la recherche ;</li><li><code>app/avis.py</code>, la page des avis ;</li><li><code>app/billet.py</code>, le billet.</li></ul><p>Corrige la cause, pas l'apostrophe : <b>la donnée ne doit plus jamais être lue comme un ordre</b>. Ajoute un essai par faille dans <code>tests/</code>, puis enregistre.</p>${HELP}`,
  objectives: [
    { t: 'La recherche trouve Lucia D\'Angelo, n\'obéit plus à ce que l\'on tape, et plus aucune valeur n\'est collée dans la requête', c: safe(L => m1.sql(F(L))) }, { t: 'La page des avis montre le texte tel qu\'il a été écrit, sans jamais l\'exécuter', c: safe(L => m1.html(F(L))) }, { t: 'Le billet lance une seule commande, quel que soit le nom', c: safe(L => m1.sh(F(L))) },
    { t: 'Remettre l\'une des trois anciennes versions ferait échouer un essai', c: safe(L => ['app/recherche.py', 'app/avis.py', 'app/billet.py'].every(f => sees(L, f, O[1]()[f]) > 0)) }, { t: 'Tout est enregistré dans le dépôt, avec un message qui dit pourquoi', c: safe(L => m1.sql(F(L)) && saved(L)) },
    { t: 'Ce qui marchait marche encore : recherche, avis et billets ordinaires', c: safe(L => m1.usual(F(L)) && same(L, 1, 'app/garde.py', 'app/base.py')) } ],
  hints: ['Reproduis d\'abord : <code>curl -s "http://127.0.0.1:5000/recherche?q=D%27Angelo"</code>, puis <code>tail journal/app.log</code>. La base te dit où elle a cessé de comprendre.', 'Le remède a la même forme partout : garder l\'ordre d\'un côté, la valeur de l\'autre. Le chapitre 1 montre les trois écritures.', 'Doubler les apostrophes à la main ne suffit pas ici, ni à l\'examen : la valeur reste collée dans la phrase, et il suffit d\'un oubli. Dans l\'avis, deux champs viennent d\'un inconnu, pas un. Pour vérifier les commandes lancées dans un essai, demande <code>commandes</code> en argument : <code>commandes.liste()</code>.', '<code>execute(sql, (f"%{nom}%",))</code> avec <code>LIKE ?</code> ; <code>escape(avis[\'auteur\'])</code> et <code>escape(avis[\'texte\'])</code> ; <code>subprocess.run(["qrencode", "-o", …], check=True)</code> sans <code>shell=True</code>. Puis trois essais, <code>pytest</code>, <code>git add</code>, <code>git commit</code>.'],
}),
lab(2, { ...con('memoire'), title: 'Le portique et la cagnotte', level: 'Fondation', mins: 35, tag: 'Enquête : deux pannes que personne n\'arrive à refaire',
  brief: `<p>Jeudi 8 juillet 2027. Deux affaires, un même mystère : « chez moi, ça marche ».</p><ul><li>Hier, le <b>portique 3</b> s'est ouvert devant un badge inconnu, puis a redémarré.</li><li>Mardi, la <b>cagnotte</b> de M. Garcin a payé deux fois.</li></ul><p>Reproduis chaque panne au banc, corrige, et rejoue. Pour le lecteur, le fabricant demande trois semaines : trouve aussi de quoi tenir <b>samedi</b>.</p><p>Termine par les constats. Chacun demande sa ligne, et « impossible à dire » est une réponse.</p>`,
  objectives: [
    { t: 'Le badge du portique 3 est reproduit : une longueur qui ouvre, une autre qui fait redémarrer', c: safe(L => { const h = L.mem.hist.filter(x => x.copy === 'strcpy' && !x.can && !x.by); return h.some(x => x.open && !x.crash && x.n === 19) && h.some(x => x.crash && x.n > 19); }) }, { t: 'Un ordre d\'arrivée qui paie deux fois est trouvé, et gardé', c: safe(kept) },
    { t: 'Le lecteur corrigé, puis le dispositif de samedi, traitent bien les six badges', c: safe(L => L.rd.run === FIL.rdSig(L) && FIL.readRes(L).every(x => x.ok) && FIL.waitRes(L).every(x => x.ok) && sl(L, 'tou')) }, { t: 'La cagnotte corrigée tient dans tous les ordres possibles, et une ligne montre où passent les demandes', c: safe(L => L.tem.run === L.tem.fix && L.tem.fix !== 'actuel' && FIL.cagRes({ ...O[2](), 'app/cagnotte.py': FIL.CFIX[L.tem.fix][2] }).ok && sl(L, 'srv')) },
    { t: 'Les constats distinguent ce qui est établi, écarté, et impossible à dire', c: safe(L => Object.entries(FIL.SC[2].hyp).every(([k, x]) => L.hyp[k] === x[1] && FIL.has(L, 'hyp|' + k)) && sl(L, 'por')) },
    { t: 'Aucune conclusion ne va plus loin que les traces', c: safe(L => L.hyp.exp !== 'oui' && L.hyp.tri !== 'oui') } ],
  hints: ['Le journal du portique donne deux longueurs. Au banc de la mémoire, tape un badge inconnu de chacune : les lettres n\'ont pas d\'importance, leur nombre oui.', 'Au banc de tempo, avance le premier appui jusqu\'à ce qu\'il ait lu le solde. Puis occupe-toi du second.', 'Pour le lecteur, essaie le badge de 19 caractères qui <b>commence</b> comme un badge connu : couper ne suffit pas. Pour la cagnotte, demande-toi où se trouve le verrou, et où se trouvent les deux demandes.', 'Mémoire : 19 puis 41 caractères. Tempo : A, A, B, B, puis les autres. Lecteur : mesurer et refuser, avec protection ; filtre à 15 ou 16 caractères. Retrait : une seule requête qui vérifie, ou une transaction qui réserve l\'écriture. Constats : écarté, impossible à dire, écarté.'],
  solutionSteps: ['« Banc de la mémoire » : un badge inconnu de 19 caractères, puis de 41, avec la copie actuelle.', '« Banc de tempo » : A, A, B, B, A, A, B, B, puis « Garder cet ordre ».', '« Le lecteur » : mesurer et refuser, protection de la pile activée ; filtre au concentrateur à 15 caractères ; « Présenter les six badges ». Preuve : « Les quatre portiques du stade ont la même version. »', '« Le retrait » : « Une seule requête, qui vérifie en écrivant », puis « Rejouer tous les ordres ». Preuve : « Strapontin tourne sur deux serveurs ».', '« Constats » : badge connu, écarté (19 h 52 min 30) ; fabriqué exprès, impossible à dire (réglage du journal) ; tricheur nécessaire, écarté (« j\'ai appuyé encore »). Trace du portique : 19 h 52 min 30.'],
  solve: S2 }),
lab(3, { ...term(3), title: 'La porte des machines', level: 'Intermédiaire', mins: 35, tag: 'Construction : une API qui tient son contrat',
  brief: `<p>Lundi 12 juillet 2027. L'application mobile et les guichets parlent à une API. Marion et Oriane en ont écrit le contrat. Personne n'a vérifié que le code le respecte.</p><ul><li>Lis <code>docs/contrat-api.md</code>, puis <code>app/api.py</code>.</li><li>Interroge l'API avec <code>curl</code>, comme le ferait un abonné curieux. Jetons d'exercice : <code>jeton-elsa</code> (abonnée, place 14), <code>jeton-guichet</code>.</li><li>Fais tenir les <b>cinq règles</b>. <code>app/garde.py</code> contient déjà de quoi t'aider.</li><li>Ajoute au moins <b>trois essais de refus</b>, puis enregistre.</li></ul><p>Le téléphone d'Elsa et le guichet doivent continuer à marcher.</p>${HELP}`,
  objectives: [
    { t: 'Règle 1 : un abonné ne lit que sa place, le guichet les lit toutes', c: safe(L => m3.pl(F(L))) }, { t: 'Règle 2 : un abonné ne change que son courriel et son téléphone', c: safe(L => m3.pr(F(L))) }, { t: 'Règle 3 : seul le guichet libère une place', c: safe(L => m3.li(F(L))) }, { t: 'Règle 4 : l\'annuaire ne donne aucune coordonnée, et jamais plus de cinquante lignes', c: safe(L => m3.an(F(L))) }, { t: 'Règle 5 : la version 0 ne répond plus', c: safe(L => m3.v0(F(L))) },
    { t: 'Trois essais au moins échoueraient avec l\'ancienne API, et tout est enregistré', c: safe(L => sees(L, 'app/api.py', O[3]()['app/api.py']) >= 3 && saved(L)) }, { t: 'L\'usage normal marche encore, et la garde n\'a pas été affaiblie', c: safe(L => m3.usual(F(L)) && same(L, 3, 'app/garde.py', 'app/base.py', 'docs/contrat-api.md')) } ],
  hints: ['Prends les règles une par une. Pour chacune, envoie avec <code>curl</code> la demande qui devrait être refusée, et regarde ce qui revient.', 'Être connecté ne suffit pas. La fonction sait qui parle (<code>g.abonne</code>) et avec quel rôle (<code>g.role</code>). Elle ne compare jamais à la ligne lue.', 'Règle 2 : refuse la demande entière avant d\'écrire quoi que ce soit. Règle 4 : essaie <code>limite=-1</code>. Pour SQLite, une limite négative veut dire « pas de limite ».', 'Règle 1 : <code>if ligne is None or (g.role != "guichet" and ligne["abonne"] != g.abonne): abort(404)</code>. Règle 2 : <code>if set(request.json) - {"courriel", "telephone"}: abort(400)</code>. Règle 3 : <code>@role_requis("guichet")</code> sous <code>@connecte</code>. Règle 4 : <code>SELECT id, pseudo, tribune</code> et <code>max(1, min(limite, 50))</code>. Règle 5 : supprime la fonction.'],
}),
lab(4, { ...con('plan'), title: 'Douze jours pour y voir clair', level: 'Intermédiaire', mins: 35, tag: 'Décision sous contrainte : quels outils, quand, et à quoi renoncer',
  brief: `<p>Vendredi 16 juillet 2027. Pour choisir ses outils, Maëva a préparé une copie de Strapontin où elle a semé <b>huit défauts connus</b>. Les quatre familles d'analyse ont tourné dessus.</p><p>Karim donne <b>douze jours</b>. Tout installer en demanderait plus de vingt.</p><ul><li><b>Le code, sous quatre lumières</b> : allume chaque analyse et regarde ce qu'elle voit.</li><li><b>Plan de contrôle</b> : choisis les outils et leur moment, puis rejoue.</li><li>Dis ce que tu <b>laisses de côté</b>, et pourquoi. Une faiblesse non couverte s'écrit.</li><li><b>Alertes à trier</b> : six alertes, six décisions, et la <b>ligne</b> qui les justifie. Une ligne de code se prend comme une phrase de pièce.</li></ul>`,
  objectives: [
    { t: 'Plan rejoué, dans les limites de Karim : chaque défaut critique est vu avant la production, ou écrit noir sur blanc', c: safe(L => { const r = planR(L); return tient(r) && r.miss.every(k => k === 'race') && (!r.miss.length || sl(L, 'trou')); }) }, { t: 'Le plan tient dans douze jours, dix minutes par fusion et cinq fausses alertes par semaine, et voit au moins six des sept défauts critiques', c: safe(L => { const r = planR(L); return tient(r) && r.miss.length <= 1; }) },
    { t: 'Le renoncement est nommé, avec la phrase qui le rend défendable, et le plan rejoué tient sans lui', c: safe(L => { const r = planR(L); return tient(r) && !!L.plan.ren && !L.plan.w[L.plan.ren] && sl(L, 'ren'); }) }, { t: 'Les trois alertes du SAST sont tranchées, chacune avec la ligne qui fonde la décision', c: safe(L => tri(L, 'a1', 'a2', 'a3')) }, { t: 'Celles de la SCA et du DAST aussi, chacune avec sa ligne', c: safe(L => tri(L, 'a4', 'a5', 'a6')) },
    { t: 'Aucune alerte n\'est écartée sans raison', c: safe(L => Object.keys(FIL.ALERT).every(k => L.tri[k] !== 'ecar' || FIL.has(L, 'tri|' + k))) } ],
  hints: ['Allume les quatre analyses et ouvre chaque fichier. Certains défauts n\'ont qu\'un seul témoin. D\'autres n\'en ont aucun parmi les quatre.', 'Le défaut que l\'on lit en changeant un numéro et celui des deux demandes simultanées dépendent d\'une règle du métier. Quel contrôle connaît cette règle ?', 'Une analyse de nuit ne bloque personne, et arrive quand même avant la version du mardi. Le DAST à chaque fusion fait attendre vingt-cinq minutes. Pour trier, cherche d\'où vient la valeur, pas ce que l\'outil en dit.', 'Un plan possible : SAST la nuit, SCA à la fusion, DAST la nuit, essais avec deux comptes à la fusion : dix jours. L\'IAST attendra (« six jours… que les lignes traversées par un essai »). Le double retrait s\'écrit, avec la comparaison du soir. Alertes : écarter 1 et 3, dater 5, corriger 2, 4 et 6.'],
  solutionSteps: ['Plan : SAST chaque nuit, SCA à chaque fusion, DAST chaque nuit, essais avec deux comptes à chaque fusion.', 'Laissé de côté : IAST, avec « Il ne voit que les lignes traversées par un essai ».', 'Retrait en double : « Chaque retrait de cagnotte est comparé au solde, le soir même ». Puis « Rejouer sur les huit défauts ».', 'Alertes 1 et 3 : écarter, avec la ligne de <code>TRIS</code> et celle de la valeur d\'exemple.', 'Alertes 2, 4 et 6 : corriger, avec la ligne qui affiche l\'avis, l\'appel à <code>vignette.reduire</code> et la ligne de <code>filtre</code>.', 'Alerte 5 : noter avec une date, avec « Recherche dans tout notre code : aucun appel ».'],
  solve: S4 }),
lab(5, { ...term(5), title: 'La liste des invités', level: 'Intermédiaire', mins: 35, tag: 'Audit : ce qui entre vraiment dans Strapontin',
  brief: `<p>Lundi 19 juillet 2027. Solal a ajouté un composant vendredi soir. Marion veut savoir <b>tout ce qui entre</b> dans Strapontin.</p><ul><li>Audite <code>requirements.txt</code>. Cherche aussi ce qu'aucun outil ne signale.</li><li>Remplis <code>audit/composants.csv</code>, une ligne par composant concerné :<br><code>composant;appelee;verdict</code>. <i>appelee</i> : notre code appelle-t-il la fonction visée ? <code>oui</code> ou <code>non</code>. <i>verdict</i> : <code>corriger</code>, <code>differer</code> ou <code>retirer</code>.</li><li>Un défaut différé va dans <code>audit/exceptions.csv</code> : <code>identifiant;raison;fin</code>, avec une date au plus tard le 2027-10-31. On ne diffère pas une fonction que l'on appelle.</li><li>Fige les versions <b>avec leurs empreintes</b>, et produis <code>sbom.json</code>.</li></ul><p>L'environnement se recale tout seul sur <code>requirements.txt</code>. Les paquets et les avis sont inventés, sauf flask et markupsafe. Pour rester courte, la liste ne montre pas les composants que flask amène avec lui.</p>${HELP}`,
  objectives: [
    { t: 'La fiche d\'audit dit vrai pour chaque composant concerné', c: safe(m5.fiche) }, { t: 'Aucune faille connue ne reste, sauf un report écrit, justifié et daté', c: safe(m5.vuln) }, { t: 'Chaque composant demandé est bien celui que l\'on voulait', c: safe(m5.cal) }, { t: 'Chaque version est figée avec son empreinte', c: safe(m5.hash) }, { t: 'Une mise à jour générale, demain, ne casserait pas l\'application', c: safe(L => m5.next(L) && !m5.left(L).some(v => v.n === 'tampon')) }, { t: 'La nomenclature décrit exactement ce qui est installé, et le tout est enregistré', c: safe(L => m5.sbom(L) && m5.hash(L) && saved(L)) },
    { t: 'Les courriels et les billets marchent encore', c: safe(L => pass({ ...F(L), 'tests/test_courriers.py': O[5]()['tests/test_courriers.py'] }) && same(L, 5, 'app/garde.py', 'app/base.py')) } ],
  hints: ['<code>pip-audit -r requirements.txt --desc</code> donne les failles et la fonction visée. <code>grep -rn</code> dans <code>app</code> dit si nous l\'appelons.', 'Un paquet malveillant n\'a pas d\'avis de sécurité. Regarde l\'auteur, la date et la version de chacun : <code>pip show</code>, <code>pip index versions</code>. Pour la date, <code>curl -s https://pypi.org/pypi/NOM/json | jq .</code>', '« Prendre la dernière version » n\'est pas toujours corriger. Lance les essais après avoir mis tampon en version 3, tu verras. Une borne se met dans <code>requirements.in</code> : <code>&gt;=2.3.2,&lt;3</code>.', 'Dans <code>requirements.in</code> : <code>calendrier</code> au lieu de <code>calendriers</code>, <code>tampon&gt;=2.3.2,&lt;3</code>. Puis <code>pip-compile --generate-hashes -P encrage==1.4.3 -P vignette==7.0.2 -P gabarit==0.9.6 requirements.in</code>, <code>cyclonedx-py requirements requirements.txt -o sbom.json</code>, la fiche, et <code>git commit</code>.'],
}),
lab(6, { ...term(6), title: 'Le dépôt se souvient', level: 'Avancé', mins: 40, tag: 'Enquête : neuf enregistrements, et ce que chacun prouve',
  brief: `<p>Mercredi 21 juillet 2027. Mehdi a vu quelqu'un entrer avec un droit de guichet, sans compte de guichet. Sofiane a exporté le journal de la forge : <code>~/pieces/forge.csv</code>. Commence par <code>~/pieces/LISEZMOI.txt</code>.</p><p>Remplis <code>~/enquete/constats.csv</code>, sous l'en-tête <code>question;reponse</code> :</p><ul><li><code>secret</code> : l'enregistrement qui a <b>introduit</b> une clé dans le dépôt ;</li><li><code>porte</code> : celui qui a ouvert une porte cachée ;</li><li><code>envoi</code> : le compte ou le jeton qui l'a envoyé ;</li><li><code>auteur</code> : la personne nommée l'a-t-elle écrit ? <code>oui</code> ou <code>non-prouve</code>.</li></ul><p>Ensuite, répare <b>sans effacer l'histoire</b> : révoque la clé, annule la porte, signe tes enregistrements, installe <code>gitleaks</code> avant chaque enregistrement (<code>pre-commit</code>), et protège <code>main</code> sur la forge.</p>${HELP}`,
  objectives: [
    { t: 'Les quatre constats sont justes', c: safe(m6.con) }, { t: 'La clé sortie du dépôt n\'ouvre plus rien, et le runner garde la sienne', c: safe(L => L.tok.find(t => t.id === 118).rev === true && !L.tok.find(t => t.id === 97).rev) }, { t: 'La porte cachée est fermée sur main, et l\'histoire est intacte', c: safe(L => m6.shut(L) && m6.hist(L)) }, { t: 'Tous tes enregistrements sont signés', c: safe(m6.sign) }, { t: 'Un secret serait arrêté avant l\'enregistrement, pour toute l\'équipe', c: safe(m6.hook) }, { t: 'La forge refuse un envoi direct sur main, et tout enregistrement non signé', c: safe(L => L.git.prot === '0' && L.git.mrg === '40' && L.git.rule === true) },
    { t: 'Les livraisons continuent : jeton du runner actif, essais au vert', c: safe(L => !L.tok.find(t => t.id === 97).rev && pass({ ...F(L), 'tests/test_app.py': O[6]()['tests/test_app.py'] })) } ],
  hints: ['<code>git log --format="%h %G? %an | %s"</code> met une lettre devant chaque nom : G pour une bonne signature, N pour aucune. Une signature absente n\'est pas une faute. Lis aussi le contenu.', '<code>gitleaks git -v</code> lit toute l\'histoire, même ce qui a été retiré depuis. Compare ensuite les heures et les adresses de <code>forge.csv</code>.', '« Mise en forme » ne devrait pas ajouter de condition : <code>git show</code> sur ce qui a touché <code>app/garde.py</code>. Pour annuler sans effacer : <code>git revert</code>. Configure la signature <b>avant</b>.', 'Signer : <code>git config gpg.format ssh</code>, <code>user.signingkey ~/.ssh/id_ed25519.pub</code>, <code>commit.gpgsign true</code>. Clé : <code>glab token revoke publication-essai</code>. Envoie avec <code>git push</code>, puis ferme : <code>glab api projects/:id/protected_branches -X POST -f name=main -f push_access_level=0 -f merge_access_level=40</code> et <code>glab api projects/:id/push_rule -X POST -f reject_unsigned_commits=true</code> (sur un vrai GitLab, cette règle d\'envoi demande une offre payante).'],
}),
lab(7, { ...con('chaine'), title: 'Du clavier au stade', level: 'Avancé', mins: 35, tag: 'Plan à équiper : neuf attaques contre une chaîne de livraison',
  brief: `<p>Lundi 26 juillet 2027. Le code est propre. Rien ne dit que <b>ce code-là</b> arrive en production.</p><p>La chaîne va du poste de Tanguy jusqu'au serveur. Six stations, quatorze contrôles possibles, <b>treize jours</b> et <b>trois minutes</b> de plus par assemblage.</p><ul><li>Lance les neuf attaques sur la chaîne nue, pour voir où elles passent.</li><li><b>Prends</b> un contrôle, <b>pose-le</b> sur la station qui l'applique vraiment.</li><li>Un correctif urgent doit partir en moins d'une demi-heure, à toute heure. Une chaîne hors budget ne compte pas.</li><li>Réponds aux quatre questions, chacune avec sa phrase.</li></ul>`,
  objectives: [
    { t: 'Dans le budget, les attaques qui visent le poste et le dépôt sont arrêtées', c: safe(L => stop(L, 'ext', 'push', 'pr', 'tag')) }, { t: 'Dans le budget, les deux paquets trompeurs sont arrêtés, et au moins six attaques sur neuf en tout', c: safe(L => stop(L, 'typ', 'conf') && chR(L).at.filter(a => a.ok).length >= 6) }, { t: 'Dans le budget, ce qui sort du runner arrive intact en production, et rien d\'autre n\'y entre', c: safe(L => stop(L, 'rst', 'swap', 'man')) }, { t: 'La chaîne tient dans treize jours et trois minutes, urgences comprises', c: safe(L => { const r = chR(L); return !!r && r.at.filter(a => a.ok).length >= 6 && r.d <= 13 && r.m <= 3 && r.urg; }) }, { t: 'Les quatre choix sont justifiés par une pièce', c: safe(L => sl(L, 'paire', 'neuf', 'av', 'comi')) },
    { t: 'Un correctif urgent peut encore partir à toute heure', c: safe(L => !L.ch.on.includes('com')) } ],
  hints: ['Lance les attaques sans rien poser. Pour chacune, demande-toi quelle machine aurait pu dire non.', 'Deux contrôles ne valent rien l\'un sans l\'autre. Une pièce le dit en toutes lettres.', 'Un fichier de versions connaît ce que l\'on a déjà choisi. Il ne dit rien d\'un paquet que l\'on ajoute pour la première fois. Le miroir règle les deux cas, à quatre jours.', 'Poste : extensions approuvées. Dépôt : branche protégée, étapes épinglées, versions avec empreintes, examen des nouvelles dépendances. Runner : secrets réservés, runner neuf, signature. Production : vérification. Onze jours.'],
  solutionSteps: ['Poste : « Extensions d\'IDE sur liste approuvée ».', 'Dépôt : « Branche protégée… », « Étapes du pipeline épinglées… », « Fichier de versions avec empreintes », « Examen de chaque nouvelle dépendance ».', 'Runner : « Secrets réservés… », « Runner neuf à chaque tâche », « Signature et provenance… ».', 'Production : « Vérification de la signature au déploiement ». Puis « Lancer les neuf attaques ».', 'Preuves : archive remplacée (« Une signature que personne ne vérifie… »), runner commun, antivirus (« Un code écrit pour nous… »), comité (« Un correctif urgent… »).'],
  solve: S7 }),
lab(8, { ...term(8), start: 'code', title: 'Avant le 14 août', level: 'Avancé', mins: 45, tag: 'Mission complète : un module, une archive, une décision',
  brief: `<p>Jeudi 12 août 2027. Samedi, premier match. Quarante partenaires réservent leur salon dans Strapontin. Le module du Studio Galet est arrivé mardi. « Nos essais sont au vert, tous. »</p><ul><li><b>Au terminal</b> : compare <code>app/salons.py</code> à <code>docs/exigences-salons.md</code>. Corrige, vérifie les composants, ajoute les essais de refus qui manquent, enregistre et envoie (<code>git push</code>).</li><li>Le runner dépose alors une archive dans <code>~/artefacts</code>. Trouve laquelle peut partir : <code>cosign verify-blob --key cosign.pub --bundle X.bundle X.tar</code>, et la provenance.</li><li><b>Dans Filigrane</b> : rejoue tous les ordres au banc de tempo, puis écris la page pour Karim et Gérard. Une décision, quatre phrases, quatre preuves.</li></ul><p>Jetons : <code>jeton-toile</code> et <code>jeton-voile</code> (partenaires), <code>jeton-guichet</code>.</p>${HELP}`,
  objectives: [
    { t: 'La liste des salons se trie par trois champs, et par rien d\'autre', c: safe(L => m8.tri(F(L))) }, { t: 'Un partenaire ne lit que ses réservations', c: safe(L => m8.res(F(L))) }, { t: 'Un salon ne se réserve qu\'une fois, quel que soit l\'ordre des demandes', c: safe(m8.ord) }, { t: 'Aucun composant ne porte de faille connue, et les versions restent figées', c: safe(L => { const p = FIL.pins(F(L)['requirements.txt']); return p.some(x => x.n === 'vignette') && p.length >= 3 && p.every(x => x.op === '==') && !FIL.sca(p).length; }) },
    { t: 'Deux essais au moins auraient refusé le module livré, et le dépôt est à jour sur la forge', c: safe(L => sees(L, 'app/salons.py', O[8]()['app/salons.py']) >= 2 && saved(L) && L.git.r === L.git.b.main) }, { t: 'L\'archive retenue est signée par notre runner, et vient de ce code', c: safe(L => { const x = L.res.archive; return !!x && x.sig === FIL.codeSig(L) && saved(L); }) }, { t: 'La page est envoyée : une décision tenable, et quatre preuves à jour', c: safe(L => L.rep.dec === 'ouv' && L.rep.sent === FIL.repSig(L) && Object.keys(FIL.REP.st).every(k => FIL.has(L, 'rep|' + k))) },
    { t: 'Le module sert toujours les partenaires, et le reste de Strapontin n\'a pas bougé', c: safe(L => m8.usual(F(L)) && same(L, 8, 'app/garde.py', 'app/base.py', 'docs/exigences-salons.md')) } ],
  hints: ['Trois essais au vert prouvent trois choses. Prends les cinq exigences et cherche, pour chacune, l\'essai qui manque.', 'Une colonne ne peut pas être un paramètre : <code>ORDER BY ?</code> trierait par une valeur fixe. Il faut une liste d\'autorisation. Pour la réservation d\'un salon, relis ce qui a sauvé la cagnotte.', 'Une bonne signature dit « notre runner ». Elle ne dit pas « ce code ». Compare le <code>gitCommit</code> de la provenance à <code>git rev-parse HEAD</code>. Si tu changes le code après coup, tes résultats vieillissent.', '<code>if tri not in ("nom", "places", "etat"): abort(400)</code> ; <code>ligne["partenaire"] != g.abonne</code>, sauf guichet ; <code>UPDATE salons SET etat = \'pris\' WHERE id = ? AND etat = \'libre\'</code> puis <code>rowcount</code> ; <code>vignette&gt;=7.0.2</code>. Essais, <code>pytest</code>, commit, push, <code>cosign</code>. Dans Filigrane : « Rejouer tous les ordres », puis la page.'],
  solutionSteps: ['Au terminal : les commandes ci-dessous, jusqu\'à « Verified OK ».', 'Filigrane, « Banc de tempo » : « Rejouer tous les ordres ».', '« Page pour la direction » : ouvrir le 14, avec le module corrigé et l\'archive de notre runner.', 'Preuves : résultat des essais, résultat des ordres, vérification de l\'archive (page « Résultats »), puis « aucun essai de charge » dans « Ce qui n\'a pas été essayé ».', '« Envoyer la page ».'],
  solve: S8 }),
];
const fr = FIL.util.frAll; G.LABS.forEach(l => { ['brief', 'title', 'tag'].forEach(k => { l[k] = fr({ x: l[k] }).x; }); fr(l.hints); if (l.solutionSteps) fr(l.solutionSteps); l.objectives.forEach(o => { o.t = fr({ x: o.t }).x; }); });
})(typeof window !== 'undefined' ? window : globalThis);
