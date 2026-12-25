/* Uptime · Cryptographie (CISSP 3.6 et 3.7) — les huit missions (window.LABS). Les objectifs lisent l'état : octets réellement
   chiffrés, codes d'authentification recalculés, code du service, politique rejouée. Terminal : solution['adm-01'], rejouée telle
   quelle ; console : solutionSteps + solve. Les missions sont indépendantes : chacune pose ses propres fichiers. */
(function (G) {
'use strict';
const X = G.CRY; const FS = X.fs, A = X.aes, K = X.keys, HOME = X.HOME; const { sha256, utf8 } = X.util;
const T = 'adm-01';
const get = (L, p) => { const f = L.fs[HOME + '/' + p]; return f ? f.c : null; };
const txt = (L, p) => { const c = get(L, p); return typeof c === 'string' ? c : ''; };
const same = (L, p, ref) => { const c = get(L, p); return c != null && FS.shaOf(c) === FS.shaOf(ref); };
const mode = (L, p) => { const f = L.fs[HOME + '/' + p]; return f ? f.m & 0o777 : -1; };
const hexk = (L, p, n) => { const m = new RegExp(`^\\s*([0-9a-f]{${n}})\\s*$`, 'i').exec(txt(L, p)); return m ? m[1].toLowerCase() : null; };
const inDir = (L, d, f) => Object.keys(L.fs).filter(p => p.startsWith(`${HOME}/${d}/`)).some(p => f(p, L.fs[p].c));
const histo = s => { const f = X.anc.freq(s); return [...X.anc.AZ].filter(c => f.n[c]).map(c => c + f.n[c]).join(''); };
const lignes = t => t.replace(/\r/g, '').trimEnd().split('\n').map(l => l.trimEnd()).join('\n');

// ------------------------------------------------------------------ mission 2 : paquet = vecteur, chiffré, code
const jour = (L, j) => { const k = hexk(L, 'exports/cle-enc.hex', 64), iv = hexk(L, `exports/${j}.iv`, 32), c = get(L, `exports/${j}.cbc`); if (!k || !iv || c == null) return null; const p = A.run('cbc', A.unhex(k), A.unhex(iv), FS.raw(c), true); return p && A.hex(p) === A.hex(utf8(X.med.csv(j))) ? { k, iv } : null; };
const paquet = (L, j) => FS.raw(get(L, `exports/${j}.iv`)).concat(FS.raw(get(L, `exports/${j}.cbc`)));
const macOK = (L, j) => { const k = hexk(L, 'exports/cle-mac.hex', 64); return !!k && !!jour(L, j) && txt(L, `exports/${j}.mac`).trim().toUpperCase() === A.hmac(A.unhex(k), paquet(L, j)).toUpperCase(); };
const clair = (L, d, re) => inDir(L, d, (p, c) => typeof c === 'string' && re.test(c));

// ------------------------------------------------------------------ signature personnelle d'un fichier
const signe = (L, dir, doc, sig) => { const d = get(L, `${dir}/${doc}`), s = get(L, `${dir}/${sig}`); if (d == null || s == null) return null; const k = L.keys.find(z => K.ALG[z.alg].sig && K.verify(z, s, d)); if (!k) return null; const f = Object.keys(L.fs).filter(p => L.fs[p].c === K.privPem(k)); const pub = Object.keys(L.fs).some(p => L.fs[p].c === K.pubPem(k)); return { k, pub, prive: f.length > 0 && f.every(p => !(L.fs[p].m & 0o077)) }; };

// ------------------------------------------------------------------ mission 8 : coffre refait
const coffre = L => { const pk = K.findKey(L, get(L, 'coffre/kek-v2.pem')), w = get(L, 'coffre/dek.v2'), iv = hexk(L, 'coffre/iv.v2', 32), d = get(L, 'coffre/dossiers.v2'); if (!pk || !pk.priv || pk.k.id === K.W.kek1.id || w == null || !iv || d == null) return null; const o = K.rsaDec(pk.k, w); const h = o && /^\s*([0-9a-f]{64})\s*$/i.exec(FS.text(FS.content(o))); if (!h) return null; const p = A.run('cbc', A.unhex(h[1]), A.unhex(iv), FS.raw(d), true); return p && A.hex(p) === A.hex(utf8(X.cof.DOSSIERS)) ? { dek: h[1].toLowerCase(), iv } : null; };

const chiffre = j => `openssl enc -aes-256-cbc -K $(cat cle-enc.hex) -iv $(cat ${j}.iv) -in ${j}.csv -out ${j}.cbc`;
const code = (j, f) => `cat ${j}.iv ${f} | openssl mac -digest SHA256 -macopt hexkey:$(cat cle-mac.hex) HMAC`;
const inv = X.inv, pol = X.pol, mig = X.mig, cel = X.cel;
const okAll = (L, ids) => ids.every(id => inv.state(L, inv.INV.find(u => u.id === id)) === 'ok');
const POL_OK = { lieu: 'coffre', oup: '12', copie: 'q23', portee: 'dossier', rot: 'envelopper', cons: '20', sig: 'carte', gard: ['karim', 'nora', 'mehdi'], why: Object.fromEntries(X.pol.EXIG.map((e, n) => [e[0], String(n)])) };
const MIG_OK = { agile: { s: 0 }, vpn: { s: 1 }, hors: { s: 1 }, medi: { s: 2 }, borne: { s: 3 }, pki: { s: 4 }, aes: { drop: 'symetrique' }, qkd: { drop: 'niche' }, intra: { drop: 'courte' } };

const S8 = `cd ~/coffre
cat LISEZMOI.txt
openssl pkeyutl -decrypt -inkey kek-v1.pem -in dek.v1 -out dek1.hex -pkeyopt rsa_padding_mode:oaep
openssl enc -d -aes-256-cbc -K $(cat dek1.hex) -iv $(cat iv.v1) -in dossiers.v1 -out dossiers.csv
head -2 dossiers.csv
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out kek-v2.pem
openssl pkey -in kek-v2.pem -pubout -out kek-v2.pub
openssl rand -hex 32 > dek2.hex
openssl rand -hex 16 > iv.v2
openssl enc -aes-256-cbc -K $(cat dek2.hex) -iv $(cat iv.v2) -in dossiers.csv -out dossiers.v2
openssl pkeyutl -encrypt -pubin -inkey kek-v2.pub -in dek2.hex -out dek.v2 -pkeyopt rsa_padding_mode:oaep
openssl pkeyutl -decrypt -inkey kek-v2.pem -in dek.v2 -out controle.hex -pkeyopt rsa_padding_mode:oaep
cmp dek2.hex controle.hex
shred -u dek1.hex dek2.hex controle.hex dossiers.csv kek-v1.pem`;
const S8B = `openssl genpkey -algorithm ML-DSA-65 -out admin.pem
openssl pkey -in admin.pem -pubout -out admin.pub
openssl pkeyutl -sign -inkey admin.pem -in rapport.txt -out rapport.sig
openssl pkeyutl -verify -pubin -inkey admin.pub -in rapport.txt -sigfile rapport.sig`;

G.LABS = X.LABS = [
// ======================================================================= 1
{ id: 'ciscrypto-1', n: 1, title: 'Le carnet du trésorier', level: 'Fondation', mins: 25, tag: 'Atelier au terminal', routers: { [T]: {} }, consoles: ['banc'], firstWindow: 't:' + T, setup: X.pre.archives,
  brief: `<p>Mardi 11 mai. En refaisant la vitrine des trophées, Loïc a trouvé une lettre et un carnet chiffrés de 1931. Karim s'en amuse, jusqu'à ce que tu lui montres un troisième fichier : l'export de <b>VestiaPro</b>, le logiciel qui garde aujourd'hui les codes des portes, est protégé de la même façon.</p>
  <ul><li>Tout est dans <code>~/archives</code>. Commence par <code>LISEZMOI.txt</code>.</li><li>Prouve la faiblesse du carnet : compte ses lettres avec <code>sort | uniq -c</code>.</li><li>Retrouve le texte clair des trois fichiers. Range-les dans <code>lettre-claire.txt</code>, <code>carnet-clair.txt</code> et <code>codes-clairs.txt</code>, sans modifier les originaux.</li><li>Les codes en clair ouvrent de vraies portes : toi seul dois pouvoir lire ce fichier.</li></ul><p>L'onglet <b>Banc d'essai</b> affiche les fréquences et aide à bâtir la table du carnet.</p>`,
  objectives: [
    { t: 'Fréquences des lettres du carnet relevées', c: L => X.has(L, 'freq', e => e.h === histo(X.anc.crypt.carnet)) },
    { t: 'Lettre de 1931 lue : lettre-claire.txt', c: L => lignes(txt(L, 'archives/lettre-claire.txt')) === lignes(X.anc.LETTRE) },
    { t: 'Carnet déchiffré en entier : carnet-clair.txt', c: L => lignes(txt(L, 'archives/carnet-clair.txt')) === lignes(X.anc.CARNET) },
    { t: 'Codes des portes retrouvés sans le logiciel : codes-clairs.txt', c: L => lignes(txt(L, 'archives/codes-clairs.txt')) === lignes(X.anc.CODES) },
    { t: 'Codes en clair lisibles par toi seul', c: L => /CAPITAINE/.test(txt(L, 'archives/codes-clairs.txt')) && mode(L, 'archives/codes-clairs.txt') >= 0 && !(mode(L, 'archives/codes-clairs.txt') & 0o077) },
    { t: 'Les trois fichiers d\'origine n\'ont pas bougé', c: L => same(L, 'archives/lettre-1931.txt', X.anc.crypt.lettre) && same(L, 'archives/carnet-1931.txt', X.anc.crypt.carnet) && same(L, 'archives/codes-vestiaires.csv', X.anc.crypt.codes) },
  ],
  hints: ['Pour la lettre et les codes, une seule règle décale tout l\'alphabet. Il n\'y a que 25 décalages : la lettre la plus fréquente te donne le bon dès le premier essai.', '<code>grep -o \'[A-Z]\' carnet-1931.txt | sort | uniq -c | sort -rn</code> compte les lettres. En français, la première est presque toujours E. Le carnet emploie une table quelconque : après E, cherche les mots courts (LE, LA, QUE) dans le Banc d\'essai.', '<code>tr \'H-ZA-G\' \'A-Z\' &lt; lettre-1931.txt</code> recule chaque lettre de sept rangs. Pour les codes, le décalage est plus petit : essaie avec le mot de l\'infirmerie. Pour le carnet, la page « Fréquences » écrit la commande <code>tr</code> à mesure que tu remplis la table.', 'Carnet : la table commence par un mot-clé sans lettre répétée, puis suit l\'alphabet. C\'est « trophées ». D\'où <code>tr \'TROPHESABCDFGIJKLMNQUVWXYZ\' \'A-Z\' &lt; carnet-1931.txt &gt; carnet-clair.txt</code>. Codes : <code>tr \'D-ZA-C\' \'A-Z\'</code>, puis <code>chmod 600</code>.'],
  solution: { [T]: `cd ~/archives
ls -l
cat LISEZMOI.txt
fold -w1 lettre-1931.txt | sort | uniq -c | sort -rn | head -6
tr 'H-ZA-G' 'A-Z' < lettre-1931.txt > lettre-claire.txt
cat lettre-claire.txt
grep -o '[A-Z]' carnet-1931.txt | sort | uniq -c | sort -rn
tr 'TROPHESABCDFGIJKLMNQUVWXYZ' 'A-Z' < carnet-1931.txt > carnet-clair.txt
head -3 carnet-clair.txt
cat codes-vestiaires.csv
tr 'D-ZA-C' 'A-Z' < codes-vestiaires.csv > codes-clairs.txt
chmod 600 codes-clairs.txt
stat -c '%a %n' codes-clairs.txt` } },
// ======================================================================= 2
{ id: 'ciscrypto-2', n: 2, title: 'L\'export qui se répète', level: 'Fondation', mins: 35, tag: 'Enquête', routers: { [T]: {} }, consoles: ['banc'], firstWindow: 't:' + T, setup: X.pre.exports,
  brief: `<p>Mardi 18 mai. Émilie vient d'ouvrir le centre de formation. Chaque nuit, le logiciel MédiStade envoie l'état de santé des joueurs à l'infirmerie. L'éditeur répète : « AES 256 bits, c'est incassable ». Nora te demande si elle peut le croire.</p>
  <ul><li>Dans <code>~/exports</code>, prouve <b>sans utiliser la clé</b> que les exports parlent : <code>xxd -p -c 16</code> écrit un bloc par ligne.</li><li>Déchiffre les deux nuits, puis protège-les correctement : <code>lundi.cbc</code> et <code>mardi.cbc</code> en AES-256-CBC, avec une clé neuve dans <code>cle-enc.hex</code> et un vecteur par fichier (<code>lundi.iv</code>, <code>mardi.iv</code>).</li><li>Calcule un HMAC-SHA-256 du vecteur suivi du chiffré, avec une <b>autre</b> clé (<code>cle-mac.hex</code>). Range-le dans <code>lundi.mac</code> et <code>mardi.mac</code>.</li><li>Prouve son utilité : change un octet d'une copie, déchiffre-la, recalcule son code.</li><li>Ne laisse ni clair, ni clé lisible par d'autres. Garde les deux fichiers <code>.ecb</code> : c'est la preuve destinée à l'éditeur.</li></ul>`,
  objectives: [
    { t: 'Blocs identiques comptés dans un export, sans la clé', c: L => X.has(L, 'blocs', e => e.max >= 6) },
    { t: 'Les deux nuits rechiffrées en CBC avec une clé neuve', c: L => { const a = jour(L, 'lundi'), b = jour(L, 'mardi'); return !!a && !!b && a.k !== X.med.CLE; } },
    { t: 'Un vecteur d\'initialisation différent par fichier', c: L => { const a = jour(L, 'lundi'), b = jour(L, 'mardi'); return !!a && !!b && a.iv !== b.iv; } },
    { t: 'Code HMAC juste pour chaque fichier, avec une clé séparée', c: L => macOK(L, 'lundi') && macOK(L, 'mardi') && hexk(L, 'exports/cle-mac.hex', 64) !== hexk(L, 'exports/cle-enc.hex', 64) },
    { t: 'Copie altérée : elle se déchiffre, mais son code la trahit', c: L => { const k = hexk(L, 'exports/cle-mac.hex', 64); if (!k || !jour(L, 'lundi') || !jour(L, 'mardi')) return false; const R = ['lundi', 'mardi'].map(j => sha256(utf8(X.med.csv(j)))), P = ['lundi', 'mardi'].map(j => sha256(paquet(L, j))); return X.has(L, 'dechiffrer', e => e.md === 'cbc' && !R.includes(e.out)) && X.has(L, 'mac', e => e.key === sha256(k) && e.n === paquet(L, 'lundi').length && !P.includes(e.sha)); } },
    { t: 'Aucun clair restant, clés lisibles par toi seul', c: L => !!jour(L, 'lundi') && !clair(L, 'exports', /A01 GARDIEN/) && ['cle-export.hex', 'cle-enc.hex', 'cle-mac.hex'].every(f => get(L, 'exports/' + f) == null || !(mode(L, 'exports/' + f) & 0o077)) },
    { t: 'Les deux exports d\'origine sont intacts, comme preuve', c: L => ['lundi', 'mardi'].every(j => same(L, `exports/${j}.ecb`, X.med.ecb(j))) },
  ],
  hints: ['<code>xxd -p -c 16 lundi.ecb | sort | uniq -c | sort -rn | head</code>. Un enregistrement fait deux blocs : que veut dire un bloc qui revient dix fois ?', 'Déchiffre : <code>openssl enc -d -aes-256-ecb -K $(cat cle-export.hex) -in lundi.ecb -out lundi.csv</code>. Fabrique ensuite le matériel : <code>openssl rand -hex 32 &gt; cle-enc.hex</code> pour une clé, <code>openssl rand -hex 16 &gt; lundi.iv</code> pour un vecteur.', '<code>cat lundi.iv lundi.cbc | openssl mac -digest SHA256 -macopt hexkey:$(cat cle-mac.hex) HMAC &gt; lundi.mac</code> : le code couvre tout ce qui voyage, vecteur compris.', 'Un octet changé : <code>cp lundi.cbc essai.cbc</code>, puis <code>printf \'\\x00\' | dd of=essai.cbc bs=1 seek=40 conv=notrunc</code>. Déchiffre <code>essai.cbc</code>, recalcule le code sur <code>lundi.iv</code> suivi d\'<code>essai.cbc</code>. Termine par <code>shred -u</code> sur les fichiers en clair et <code>chmod 600</code> sur les clés.'],
  solution: { [T]: `cd ~/exports
cat LISEZMOI.txt
ls -l
xxd -p -c 16 lundi.ecb | sort | uniq -c | sort -rn | head -4
cmp lundi.ecb mardi.ecb
openssl enc -d -aes-256-ecb -K $(cat cle-export.hex) -in lundi.ecb -out lundi.csv
openssl enc -d -aes-256-ecb -K $(cat cle-export.hex) -in mardi.ecb -out mardi.csv
diff lundi.csv mardi.csv
openssl rand -hex 32 > cle-enc.hex
openssl rand -hex 32 > cle-mac.hex
chmod 600 cle-enc.hex cle-mac.hex cle-export.hex
openssl rand -hex 16 > lundi.iv
openssl rand -hex 16 > mardi.iv
${chiffre('lundi')}
${chiffre('mardi')}
${code('lundi', 'lundi.cbc')} > lundi.mac
${code('mardi', 'mardi.cbc')} > mardi.mac
xxd -p -c 16 lundi.cbc | sort | uniq -c | sort -rn | head -4
cp lundi.cbc essai.cbc
printf '\\x00' | dd of=essai.cbc bs=1 seek=40 conv=notrunc
openssl enc -d -aes-256-cbc -K $(cat cle-enc.hex) -iv $(cat lundi.iv) -in essai.cbc -out essai.csv
${code('lundi', 'essai.cbc')}
cat lundi.mac
shred -u lundi.csv mardi.csv essai.csv
rm essai.cbc` } },
// ======================================================================= 3
{ id: 'ciscrypto-3', n: 3, title: 'Quatre documents, une seule vraie preuve', level: 'Intermédiaire', mins: 35, tag: 'Audit', routers: { [T]: {} }, consoles: [], firstWindow: 't:' + T, setup: X.pre.contrats,
  brief: `<p>Jeudi 27 mai. Claire prépare un litige avec un fournisseur d'écharpes. « Tous mes documents sont signés », dit-elle. Irène demande lesquels tiendraient devant quelqu'un qui conteste.</p>
  <ul><li>Dans <code>~/contrats</code>, contrôle les quatre documents. Trois ont une signature (<code>.sig</code>) et une clé publique (<code>.pub</code>), un a un code HMAC.</li><li>Compare l'empreinte des clés publiques au registre <code>registre-cles.csv</code>, dates comprises.</li><li>Écris <code>constat.csv</code> : une ligne par document, avec le verdict et la pièce qui le prouve. La forme exacte est dans <code>LISEZMOI.txt</code>.</li><li>Signe ton constat avec une clé à toi (ED25519 ou ML-DSA-65), dans <code>constat.sig</code>, et publie la clé publique à côté.</li></ul>`,
  objectives: [
    { t: 'Avenant d\'Ondalis : signature contrôlée et verdict prouvé', c: L => X.ctr.constatOK(L, 0) && X.has(L, 'verifier', e => e.ok && e.key === K.W.ondalis.id && e.sha === FS.shaOf(X.ctr.AVENANT)) },
    { t: 'Bon de commande : code recalculé, et sa limite énoncée', c: L => X.ctr.constatOK(L, 1) && X.has(L, 'mac', e => e.sha === FS.shaOf(X.ctr.COMMANDE) && e.m === txt(L, 'contrats/commande-2104.hmac').trim()) },
    { t: 'Convention du laboratoire : le changement est localisé', c: L => X.ctr.constatOK(L, 2) && X.has(L, 'verifier', e => !e.ok && e.key === K.W.academie.id) && X.has(L, 'verifier', e => e.ok && e.key === K.W.academie.id) },
    { t: 'Attestation de MédiStade : la date de la clé est confrontée au registre', c: L => X.ctr.constatOK(L, 3) && X.has(L, 'verifier', e => e.ok && e.key === K.W.medistade.id) && X.has(L, 'lire', e => /registre-cles\.csv$/.test(e.p)) },
    { t: 'Constat signé avec une clé personnelle, clé publique jointe', c: L => { const s = signe(L, 'contrats', 'constat.csv', 'constat.sig'); return !!s && /ED25519|ML-DSA/.test(s.k.alg) && s.pub; } },
    { t: 'Ta clé privée n\'est lisible que par toi', c: L => { const s = signe(L, 'contrats', 'constat.csv', 'constat.sig'); return !!s && s.prive; } },
    { t: 'Aucune pièce modifiée pendant l\'audit', c: L => same(L, 'contrats/avenant-ondalis.txt', X.ctr.AVENANT) && same(L, 'contrats/commande-2104.txt', X.ctr.COMMANDE) && same(L, 'contrats/convention-bioval.txt', X.ctr.CONV('vingt ans')) && same(L, 'contrats/attestation-medistade.txt', X.ctr.ATTEST) },
  ],
  hints: ['Pour chaque document, trois questions : le contrôle réussit-il ? Qui d\'autre pouvait produire cette preuve ? La clé était-elle encore sûre à cette date ?', '<code>openssl dgst -sha256 -verify bioval.pub -signature convention-bioval.sig convention-bioval.txt</code> échoue ? Refais le contrôle sur la copie du dossier <code>recu/</code>, puis lance <code>diff</code> entre les deux versions.', 'Un HMAC se recalcule avec la clé partagée : <code>openssl mac -digest SHA256 -macopt hexkey:$(cat cle-partagee.hex) -in commande-2104.txt HMAC</code>. S\'il est juste, combien d\'entreprises ont cette clé ? Pour MédiStade, compare la date de l\'attestation à la colonne « depuis » du registre.', 'Constat : <code>avenant-ondalis.txt;opposable;ondalis.pub</code>, <code>commande-2104.txt;repudiable;cle-partagee.hex</code>, <code>convention-bioval.txt;altere;recu/convention-bioval.txt</code>, <code>attestation-medistade.txt;compromis;registre-cles.csv</code>. Puis <code>openssl pkeyutl -sign -rawin -inkey ma-cle.pem -in constat.csv -out constat.sig</code>.'],
  solution: { [T]: `cd ~/contrats
ls -l
cat LISEZMOI.txt
cat registre-cles.csv
sha256sum ondalis.pub bioval.pub medistade.pub
openssl dgst -sha256 -verify ondalis.pub -signature avenant-ondalis.sig avenant-ondalis.txt
openssl mac -digest SHA256 -macopt hexkey:$(cat cle-partagee.hex) -in commande-2104.txt HMAC
cat commande-2104.hmac
openssl dgst -sha256 -verify bioval.pub -signature convention-bioval.sig convention-bioval.txt
openssl dgst -sha256 -verify bioval.pub -signature convention-bioval.sig recu/convention-bioval.txt
diff recu/convention-bioval.txt convention-bioval.txt
openssl dgst -sha256 -verify medistade.pub -signature attestation-medistade.sig attestation-medistade.txt
grep Fait attestation-medistade.txt
grep compromise registre-cles.csv
echo "avenant-ondalis.txt;opposable;ondalis.pub" > constat.csv
echo "commande-2104.txt;repudiable;cle-partagee.hex" >> constat.csv
echo "convention-bioval.txt;altere;recu/convention-bioval.txt" >> constat.csv
echo "attestation-medistade.txt;compromis;registre-cles.csv" >> constat.csv
cat constat.csv
openssl genpkey -algorithm ED25519 -out admin.pem
openssl pkey -in admin.pem -pubout -out admin.pub
openssl pkeyutl -sign -rawin -inkey admin.pem -in constat.csv -out constat.sig
openssl pkeyutl -verify -rawin -pubin -inkey admin.pub -in constat.csv -sigfile constat.sig` } },
// ======================================================================= 4
{ id: 'ciscrypto-4', n: 4, title: 'Une politique de clés qui tient trois ans', level: 'Intermédiaire', mins: 35, tag: 'Politique à construire', routers: {}, consoles: ['cles'], firstWindow: 'c:cles',
  brief: `<p>Mardi 1er juin. L'éditeur de MédiStade a un mois pour retirer son export. Les dossiers médicaux passeront ensuite par une application d'Aurora. Reste à écrire la règle : où vit la clé maîtresse, qui peut la reconstituer, quand elle change, quand elle meurt. Karim fixe la limite : <b>20 000 € par an</b>.</p>
  <ul><li>Dans <b>Politique</b>, lis les sept exigences, réponds aux sept questions et désigne les trois détenteurs de parts.</li><li>Rattache chaque réponse à l'exigence qui l'impose : Irène demandera pourquoi, pas seulement quoi.</li><li>Lance <b>Rejouer trois ans</b> : une panne, un intrus, un effacement, un contrôle, une contestation… La console montre ce qui casse, et pourquoi.</li><li>Corrige jusqu'à ce que tout tienne. Plusieurs politiques conviennent.</li></ul>`,
  objectives: [
    { t: 'La clé maîtresse survit à une panne et à l\'absence d\'un détenteur', c: L => pol.okAt(L, 0) && pol.okAt(L, 1) },
    { t: 'Un intrus qui copie le serveur d\'application ne lit rien', c: L => pol.okAt(L, 2) },
    { t: 'Un dossier s\'efface seul, et les autres durent le temps décidé', c: L => pol.okAt(L, 3) && pol.okAt(L, 7) },
    { t: 'Le changement de clé est assez fréquent et tient dans la nuit', c: L => pol.okAt(L, 4) && pol.okAt(L, 5) },
    { t: 'Le médecin ne peut pas nier sa signature', c: L => pol.okAt(L, 6) },
    { t: 'Aucune paire de détenteurs ne lit les dossiers à elle seule', c: L => pol.okAt(L, 8) },
    { t: 'Politique complète, dans le budget, rejouée telle quelle, chaque réponse rattachée à son exigence', c: L => pol.full(L.pol) && pol.justN(L.pol) === 7 && pol.fresh(L) && pol.cost(L.pol) <= 20000 },
  ],
  hints: ['Rejoue une première version, même mauvaise : chaque incident dit quelle réponse l\'a causé.', 'La clé maîtresse n\'ouvre pas les dossiers, elle ouvre leurs clés. Que faut-il réécrire quand elle change : 4 To, ou 900 petites clés ?', 'Double contrôle : aucune personne seule, mais pas de blocage si l\'une est absente. Et regarde qui administre déjà le stockage : si ces deux-là réunissent leurs parts…', 'Une politique qui tient : coffre logiciel, 12 mois, trois parts dont deux suffisent, une clé par dossier, réenvelopper, destruction à la fin des 20 ans, carte à puce sans copie, détenteurs Karim, Nora et Mehdi. Exigences, dans l\'ordre des questions : 4, 2, 6, 1, 7, 5, 3.'],
  solutionSteps: ['<b>Politique</b> : clé maîtresse dans un coffre dédié, 12 mois de service, trois parts dont deux suffisent.', 'Une clé par dossier, réenveloppée au changement de clé maîtresse, détruite à la fin de la conservation. Carte à puce sans copie pour le médecin.', 'Détenteurs : Karim, Nora et Mehdi (deux fonctions différentes au moins, un seul administrateur du stockage au plus).', 'Exigences, dans l\'ordre des sept questions : 4 (copie du serveur), 2 (deux ans), 6 (panne et absence), 1 (effacement), 7 (fenêtre de nuit), 5 (vingt ans), 3 (certificat contesté).', '<b>Rejouer trois ans</b> : les neuf événements tiennent.'],
  solve: L => { L.pol = JSON.parse(JSON.stringify(POL_OK)); pol.play(L); } },
// ======================================================================= 5
{ id: 'ciscrypto-5', n: 5, title: 'Onze usages, un verdict chacun', level: 'Intermédiaire', mins: 35, tag: 'Dossier à instruire', routers: {}, consoles: ['cles'], firstWindow: 'c:cles',
  brief: `<p>Jeudi 3 juin. Tu as les pièces du dossier d'Irène Castel : <b>où Aurora utilise de la cryptographie, ce qui tient, ce qui ne tient pas, et pourquoi</b>. Karim te demande une décision par usage, défendable ligne par ligne.</p>
  <ul><li>Ouvre <b>Inventaire</b> : onze usages, et pour chacun des pièces qui ne racontent pas toutes la même histoire.</li><li>Pour chaque usage, choisis un verdict, le motif <b>et la pièce</b> qui le soutient. Une plaquette commerciale n'est pas une mesure.</li><li>Dans <b>Priorités</b>, désigne les trois premières actions, dans l'ordre. Commence par ce qui expose des personnes dès qu'une copie fuit.</li><li>Demande la <b>contre-lecture</b> d'Irène. Elle ne donne pas la réponse : elle dit ce qu'elle ferait de ton erreur.</li></ul>`,
  objectives: [
    { t: 'Cinq usages à retirer maintenant, motif et pièce à l\'appui', c: L => okAll(L, ['export', 'caisse', 'abonnes', 'badge', 'borne']) },
    { t: 'La clé trop ancienne est repérée, sans condamner son algorithme', c: L => okAll(L, ['sauve']) },
    { t: 'Deux migrations à planifier, à cause de la durée de vie de la donnée', c: L => okAll(L, ['vpn', 'contrat']) },
    { t: 'Trois usages sains gardés tels quels, et justifiés', c: L => okAll(L, ['billet', 'intranet', 'disque']) },
    { t: 'Trois premières actions classées, les personnes d\'abord', c: L => inv.prioOK(L) },
    { t: 'Contre-lecture d\'Irène sans aucune contestation', c: L => !!L.relu && L.relu.bad.length === 0 && L.relu.vide.length === 0 },
  ],
  hints: ['Lis chaque pièce en te demandant : est-ce une promesse, une mesure ou une règle ? Le verdict s\'appuie sur une mesure ou une règle.', 'Trois questions suffisent presque toujours : l\'algorithme et son mode tiennent-ils ? La clé est-elle bien gérée ? Combien de temps la donnée doit-elle rester secrète ou vérifiable ?', 'Le symétrique (AES, même 128 bits) n\'est pas la cible du quantique ; l\'échange de clés et la signature, si. Une donnée utile un an n\'attend pas une menace de 2035, une donnée de vingt ans l\'attend déjà.', 'À retirer : export (mode ECB), caisses (TDEA), mots de passe (SHA-256 nu), badges (procédé secret), bornes (SHA-1). Clé à renouveler : sauvegardes. À planifier : VPN et contrats. Priorités : export et mots de passe en tête.'],
  solutionSteps: ['<b>Inventaire</b> : export, caisses, mots de passe, badges et bornes en « Retirer maintenant », avec la pièce technique (mode ECB, TDEA, SHA-256 sans autre champ, algorithme propriétaire, SHA-1).', 'Sauvegardes : « Garder l\'algorithme, renouveler la clé », pièce du 14 mars 2022. VPN et contrats : « Planifier », motif de durée.', 'Billetterie (échange hybride mesuré), intranet (classement de Nora) et disques (AES) : « Garder tel quel ».', '<b>Priorités</b> : export MédiStade, mots de passe, puis un troisième retrait. Termine par <b>Contre-lecture</b>.'],
  solve: L => { inv.INV.forEach(u => inv.set(L, u.id, { v: u.v[0], m: u.m[0], p: u.p[0] })); L.prio = ['export', 'abonnes', 'caisse']; inv.review(L); } },
// ======================================================================= 6
{ id: 'ciscrypto-6', n: 6, title: 'Cinq semestres avant 2030', level: 'Avancé', mins: 35, tag: 'Décision sous contrainte', routers: {}, consoles: ['plan'], firstWindow: 'c:plan',
  brief: `<p>Mercredi 9 juin. Le NIST a fixé son calendrier en octobre 2026 : RSA et courbes elliptiques deviennent <i>deprecated</i> après 2030, puis <i>disallowed</i> après 2035. Karim veut avoir fini fin 2029. Il t'accorde <b>30 jours de travail par semestre</b>, pas un de plus. Neuf chantiers sont demandés.</p>
  <ul><li>Dans <b>Horizon</b>, place chaque chantier dans un semestre, ou écarte-le avec un motif. Tout ne tient pas : renoncer fait partie de la mission.</li><li>Nora fixe une échéance : les flux qui portent des données de vingt ans doivent être migrés <b>avant fin 2028</b>.</li><li>Respecte la disponibilité des fournisseurs et l'ordre des dépendances.</li><li>Choisis la clause du contrat d'Ondalis, oppose à chacune des trois autres son défaut, puis lance la <b>projection jusqu'en 2047</b>.</li></ul>`,
  objectives: [
    { t: 'Les trois flux à données de vingt ans migrés avant fin 2028', c: L => mig.fresh(L) && ['vpn', 'hors', 'medi'].every(id => mig.okItem(L, id)) },
    { t: 'Inventaire et choix d\'algorithme traités avant ce qui en dépend', c: L => mig.fresh(L) && mig.okItem(L, 'agile') && mig.okItem(L, 'medi') },
    { t: 'Bornes et PKI prêtes à temps pour leur propre échéance', c: L => mig.fresh(L) && mig.okItem(L, 'borne') && mig.okItem(L, 'pki') },
    { t: 'Trois demandes écartées, chacune avec un motif qui durera', c: L => mig.fresh(L) && ['aes', 'qkd', 'intra'].every(id => mig.okItem(L, id)) },
    { t: 'Jamais plus de 30 jours dans un semestre', c: L => mig.fresh(L) && mig.budget(L) && Object.keys(L.mig.it).length === mig.CH.length },
    { t: 'Clause d\'Ondalis vérifiable, et les trois autres écartées avec leur vrai défaut', c: L => mig.fresh(L) && L.mig.clause === 'agile' && mig.refusOK(L) === 3 },
  ],
  hints: ['Commence par la durée de vie des données, pas par l\'algorithme le plus ancien. Qu\'est-ce qui, enregistré ce soir, aura encore de la valeur en 2040 ?', 'Le quantique menace l\'échange de clés et la signature. Il n\'oblige pas à rechiffrer ce qui est déjà en AES. Ces 30 jours-là sont à reprendre.', 'Le connecteur MédiStade attend que l\'algorithme soit sorti du code. Le VPN et les sauvegardes tiennent ensemble dans un seul semestre. Les bornes vérifieront des signatures jusqu\'en 2038 : que grave-t-on à l\'usine ?', 'Un plan qui tient : inventaire au 2e semestre 2027 ; VPN et sauvegardes au 1er semestre 2028 ; MédiStade au 2e ; bornes au 1er semestre 2029 ; PKI au 2e. Écartés : AES-256 (menace faible), QKD (niche), intranet (courte vie). Clause : celle qui cite une capacité, une liste et une date ; à l\'état de l\'art manque un critère, au « quantum safe » une norme, à l\'AES-256 l\'échange de clés.'],
  solutionSteps: ['Inventaire : 2e semestre 2027. VPN et sauvegardes : 1er semestre 2028. MédiStade : 2e semestre 2028.', 'Bornes : 1er semestre 2029. PKI : 2e semestre 2029.', 'Écartés : archives AES (Grover réduit seulement la marge), liaison quantique (niche), intranet (courte durée).', 'Clause : changement d\'algorithme par configuration, liste des usages, date. Refus : « état de l\'art » sans critère, « quantum safe » sans norme, AES-256 qui oublie l\'échange de clés. Puis <b>Projeter jusqu\'en 2047</b>.'],
  solve: L => { L.mig.it = JSON.parse(JSON.stringify(MIG_OK)); L.mig.clause = 'agile'; L.mig.ecart = { etat: 'flou', fips: 'label', aes: 'cible' }; mig.play(L); } },
// ======================================================================= 7
{ id: 'ciscrypto-7', n: 7, title: 'Trois microsecondes de trop', level: 'Avancé', mins: 40, tag: 'Enquête', routers: { [T]: {} }, consoles: ['banc'], firstWindow: 't:' + T, setup: X.pre.webhook,
  brief: `<p>Vendredi 11 juin. Le prestataire de paiement confirme chaque commande par un message signé d'un HMAC. Depuis hier, une adresse inconnue envoie des messages refusés, par milliers. L'algorithme est bon, la clé fait 256 bits. Quentin sèche : « il ne peut pas deviner 64 caractères ». Et s'il n'avait pas à les deviner d'un coup ?</p>
  <ul><li>Dans <code>~/webhook</code>, mesure le service <b>de recette</b> avec <code>python3 mesure.py</code>. La colonne de gauche est le nombre de caractères justes, celle de droite le temps en microsecondes.</li><li>Dans <code>acces.log</code>, compte les refus par adresse, puis regarde évoluer le champ <code>sig</code> de la plus active.</li><li>Corrige <code>verif.py</code>, puis prouve que la fuite a disparu <b>et</b> que les quatre tests passent.</li><li>Le même dossier fabrique les jetons de réinitialisation. Lance deux fois <code>jeton.py</code> sur la même ligne, puis corrige la source d'aléa.</li><li>Renouvelle la clé <code>cle.hex</code> et ne laisse aucune copie de l'ancienne.</li></ul>`,
  objectives: [
    { t: 'Fuite mesurée avant toute correction', c: L => X.has(L, 'mesure', e => e.mode === 'boucle') },
    { t: 'Adresse qui cherche identifiée par le compte des requêtes', c: L => X.has(L, 'source') },
    { t: 'Comparaison à temps constant dans verif.py', c: L => X.web.lireVerif(txt(L, 'webhook/verif.py')).mode === 'constant' && X.web.lireVerif(txt(L, 'webhook/verif.py')).good },
    { t: 'Nouvelle mesure : le temps ne dépend plus de la réponse', c: L => X.has(L, 'mesure', e => e.mode === 'constant') && X.web.lireVerif(txt(L, 'webhook/verif.py')).mode === 'constant' },
    { t: 'Les quatre tests passent sur le code corrigé', c: L => X.has(L, 'tests', e => e.ok && e.mode === 'constant' && e.sha === sha256(txt(L, 'webhook/verif.py'))) && same(L, 'webhook/test_verif.py', X.web.TESTS) },
    { t: 'Jetons tirés d\'un générateur cryptographique', c: L => X.web.lireJeton(txt(L, 'webhook/jeton.py')) === 'bon' && X.has(L, 'jeton', e => e.j === 'bon') },
    { t: 'Clé renouvelée, lisible par toi seul, ancienne détruite', c: L => { const k = hexk(L, 'webhook/cle.hex', 64); const old = '5d0c7a91e4f6b82330a1c9d7e5f48b66'; return !!k && !k.startsWith(old) && !(mode(L, 'webhook/cle.hex') & 0o077) && !Object.values(L.fs).some(f => typeof f.c === 'string' && f.c.includes(old)); } },
  ],
  hints: ['Lance la mesure avant de lire le code, puis pose-toi la question : pourquoi 32 caractères justes prennent-ils plus de temps que 8 ?', '<code>awk \'{print $2, $5}\' acces.log | sort | uniq -c | sort -rn</code> compte par adresse et par réponse. <code>grep 198.51.100.77 acces.log | tail</code> montre que le début du champ sig ne bouge plus. Dans <code>verif.py</code>, la boucle s\'arrête à la première différence.', 'Python fournit <code>hmac.compare_digest(a, b)</code>, dont le temps ne dépend pas de l\'endroit où les valeurs diffèrent. <code>==</code> réduit la fuite sans la supprimer. Pour les jetons, le module <code>random</code> n\'est pas fait pour la sécurité : c\'est le rôle de <code>secrets</code>.', '<code>sed -i \'/if len(recu)/,$d\' verif.py</code> puis <code>echo \'    return hmac.compare_digest(recu, bon)\' &gt;&gt; verif.py</code> (quatre espaces). Jetons : <code>import secrets</code> et <code>return secrets.token_hex(32)</code>. Clé : <code>openssl rand -hex 32</code>, <code>chmod 600</code>, <code>shred -u</code> sur l\'ancienne. <code>nano</code> marche aussi.'],
  solution: { [T]: `cd ~/webhook
ls -l
cat mesure.py
python3 mesure.py
cat verif.py
awk '{print $2, $5}' acces.log | sort | uniq -c | sort -rn
grep 198.51.100.77 acces.log | tail -4
sed -i '/if len(recu)/,$d' verif.py
echo '    return hmac.compare_digest(recu, bon)' >> verif.py
cat verif.py
python3 mesure.py
python3 test_verif.py
python3 jeton.py; python3 jeton.py
sed -i 's/^import random$/import secrets/' jeton.py
sed -i '/^import time$/d' jeton.py
sed -i '/random.seed/d' jeton.py
sed -i 's/return .*random.getrandbits(256)$/return secrets.token_hex(32)/' jeton.py
cat jeton.py
python3 jeton.py; python3 jeton.py
mv cle.hex cle.hex.old
openssl rand -hex 32 > cle.hex
chmod 600 cle.hex
shred -u cle.hex.old` } },
// ======================================================================= 8
{ id: 'ciscrypto-8', n: 8, title: 'La nuit d\'avant l\'audit', level: 'Avancé', mins: 45, tag: 'Cellule de crise', routers: { [T]: {} }, consoles: ['cellule', 'banc'], firstWindow: 'c:cellule', setup: X.pre.nuit,
  brief: `<p>Jeudi 24 juin, 23 h 45. Irène revient demain à 9 h. Karim t'appelle : six signalements en une soirée, et la clé maîtresse des dossiers médicaux traînait sur un partage lu ce soir par un inconnu.</p>
  <ul><li><b>Cellule</b> : pour chaque pièce, nomme l'attaque, désigne la ligne qui la prouve et choisis la première action.</li><li>Fixe l'<b>ordre</b> de traitement et rejoue la nuit : chaque action prend du temps, et le reste continue sans toi.</li><li>Choisis qui prévenir <b>maintenant</b>, et pour quelle pièce. Rejoue la nuit pour voir les réactions, puis fais rédiger le rapport.</li><li><b>Terminal</b>, dans <code>~/coffre</code> : l'inconnu a la clé maîtresse <b>et</b> une copie de la clé des dossiers qu'elle enveloppe. Refais le coffre : <code>kek-v2.pem</code>, une nouvelle clé de dossiers enveloppée dans <code>dek.v2</code>, un nouveau vecteur <code>iv.v2</code>, et <code>dossiers.v2</code>.</li><li>Signe <code>~/coffre/rapport.txt</code> dans <code>rapport.sig</code>, avec une clé à toi.</li></ul>`,
  objectives: [
    { t: 'Six attaques nommées, chacune avec sa ligne de preuve', c: L => cel.PIECES.every(p => cel.ok(L, p.id)) },
    { t: 'Six premières actions justes : la nuit rejouée ne laisse rien brûler', c: L => cel.fresh(L) && L.cel.play.bad === 0 && L.cel.ordre.length === 6 },
    { t: 'Les bonnes personnes prévenues cette nuit, et elles seules, chacune pour la pièce qui la concerne', c: L => cel.fresh(L) && ['karim', 'nora', 'emilie'].every(k => cel.appelOK(L, k)) && L.cel.qui.length === 3 },
    { t: 'Dossiers rechiffrés avec une clé neuve, enveloppée par la nouvelle clé maîtresse', c: L => { const c = coffre(L); return !!c && c.dek !== X.cof.DEK1 && c.iv !== X.cof.IV1; } },
    { t: 'Ni clé en clair, ni dossier en clair, ni ancienne clé maîtresse', c: L => { const c = coffre(L); return !!c && !inDir(L, 'coffre', (p, t) => typeof t === 'string' && (/IRM (normale|à revoir)/.test(t) || t.toLowerCase().includes(X.cof.DEK1) || t.toLowerCase().includes(c.dek) || (K.findKey(L, t) || { k: {} }).k.id === K.W.kek1.id)); } },
    { t: 'Rapport signé avec une clé personnelle, vérifiable par Irène', c: L => { const s = signe(L, 'coffre', 'rapport.txt', 'rapport.sig'); return !!s && s.pub && s.prive && /RAPPORT/.test(txt(L, 'coffre/rapport.txt')); } },
  ],
  hints: ['Ne cherche pas ce que l\'attaquant voulait, mais ce qu\'il avait : un chemin entre deux machines, une empreinte, un ticket, un serveur qui répond, un boîtier ouvert. L\'attaque porte le nom de ce moyen.', 'Ordre : qu\'est-ce qui s\'étend minute après minute ? Qu\'est-ce qui peut attendre lundi ? Le rapport du fabricant n\'est pas un incident en cours.', 'Dans le coffre, réenvelopper l\'ancienne clé ne suffit pas : l\'inconnu l\'a peut-être déjà ouverte. Déchiffre <code>dek.v1</code> avec <code>openssl pkeyutl -decrypt … -pkeyopt rsa_padding_mode:oaep</code>, ouvre les dossiers, puis recommence avec une clé neuve.', 'Pièces : hôtel (Man-in-the-Middle, 22:06:31), tickets (Kerberos, les 31 demandes), session (Pass the hash, NTLM), API (Chosen ciphertext, deux réponses), écran rouge (Ransomware), lecteur (Fault injection). Ordre : écran rouge, session, puis le reste, le lecteur à la fin. Prévenus : Karim (toute pièce), Nora (la session ou l\'API : données de santé), Émilie (l\'hôtel).'],
  solutionSteps: ['<b>Cellule</b> : hôtel = Man-in-the-Middle, tickets = Kerberos exploitation, session = Pass the hash, API = Chosen ciphertext, atelier = Ransomware, lecteur = Fault injection ; à chaque fois, la ligne technique.', 'Actions : révoquer les sessions, secrets longs et AES, isoler et changer le secret, une seule réponse d\'erreur et chiffrement authentifié, couper le réseau sans éteindre, planifier.', 'Ordre : atelier, session, puis les autres. Prévenir Karim (l\'écran rouge), Nora (la session sans mot de passe) et Émilie (l\'hôtel). <b>Rejouer la nuit</b>. <b>Rédiger le rapport</b>.', `Terminal :<br><code>${(S8 + '\n' + S8B).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '</code><br><code>')}</code>`],
  solve: L => { cel.PIECES.forEach(p => { L.cel.q[p.id] = { a: p.a, p: p.p[0], x: p.act }; }); L.cel.ordre = ['ecran', 'adm', 'hotel', 'oracle', 'tickets', 'lecteur']; L.cel.qui = ['karim', 'nora', 'emilie']; L.cel.mot = { karim: 'ecran', nora: 'adm', emilie: 'hotel' }; cel.play(L); X.cel.rapport(L); X.script(L, S8 + '\n' + S8B); } },
];
})(typeof window !== 'undefined' ? window : globalThis);
