/* Uptime · Conduire l'incident et l'enquête (certification CISSP) — les 8 missions (window.LABS).
   1 audit d'un dossier (console), 2 collecte sur machine allumée (terminal), 3 décision sous contrainte de temps (console), 4 enquête sur image de disque (terminal),
   5 fiche de communication à construire et à rejouer (console), 6 limiter, corriger, rétablir avant 10 h (terminal), 7 audit des scellés (terminal), 8 mission complète (terminal et console).
   Au terminal, chaque objectif relit l'état : contenu des pièces, empreintes, réglages chargés. En console, un objectif ne se juge que sur la version rendue (X.done).
   Plusieurs solutions sont acceptées : ordre, noms de fichiers, outils et phrases équivalentes. */
(function (G) {
'use strict';
const X = G.CIIN, S = X.S, act = X.act, keys = Object.keys, sha = X.util.sha256;
const F = (L, p) => L.sys.fs[p], read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));
const under = (L, d) => keys(L.sys.fs).filter(p => p.startsWith(d + '/') && L.sys.fs[p].t === 'f').map(p => [p, L.sys.fs[p]]), base = p => p.slice(p.lastIndexOf('/') + 1);

// ===================================================================== lecture des pièces recueillies
const EVD = '/media/scelles', META = /empreinte|sha256|registre|journal\.|note|lisez/i;
const pieces = L => under(L, EVD).filter(([p]) => !META.test(base(p)));
const inside = z => { const T = S.tar(z.c); return T ? keys(T).map(k => T[k]) : [z.c]; };
const holds = (L, c) => pieces(L).some(([, z]) => inside(z).includes(c));
// liste d'empreintes : chaque pièce y figure, avec la bonne valeur
const sealed = (list, files) => { const m = {}; list.forEach(([, z]) => S.lines(z.c).forEach(l => { const k = /^([0-9a-f]{64}) [ *](.+)$/.exec(l); if (k) m[base(k[2])] = k[1]; })); return files.length > 0 && files.every(([p, z]) => m[base(p)] === sha(z.c)); };
const mins = h => { const m = /^(\d\d?)[:h ]+(\d\d)$/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : -99; };
const m2 = {
  conn: L => pieces(L).some(([, z]) => /ESTAB/.test(z.c) && z.c.includes(X.M2.IP + ':443') && /pid=4127|cadosync 4127/.test(z.c)), mem: L => pieces(L).some(([, z]) => z.c.startsWith('LIME') && z.c.includes(X.M2.BIN.slice(4))),
  proc: L => pieces(L).some(([, z]) => /PID/.test(z.c) && /\b4127\b.*cadosync/.test(z.c)) && holds(L, X.M2.BIN), lots: L => holds(L, X.M2.LOTS), logs: L => holds(L, X.M2.API) && holds(L, X.M2.AUTH),
  hash: L => pieces(L).length >= 5 && sealed(under(L, EVD).filter(([, z]) => /[0-9a-f]{64}/.test(z.c)), pieces(L)),
  reg: L => { const R = under(L, EVD).filter(([p]) => /registre/i.test(base(p))).flatMap(([, z]) => S.csv(z.c)); return pieces(L).length >= 5 && pieces(L).every(([p, z]) => R.some(r => r.length >= 3 && r[0] === base(p) && r[2] && Math.abs(mins(r[1]) - mins(z.mt.slice(11, 16))) <= 10)); },
};
m2.all = L => m2.conn(L) && m2.mem(L) && m2.proc(L) && m2.lots(L) && m2.logs(L) && m2.hash(L) && m2.reg(L);

// chronologies : utc;repère;fait. Une ligne fausse fait tomber le tout.
const iso = s => (s || '').replace(/Z$/, '').replace(' ', 'T').slice(0, 19), CHR = '/srv/travail/chronologie.csv', rows = L => { const z = F(L, CHR); return z ? S.csv(z.c).filter(r => !/^utc$/i.test(r[0])) : []; };
const has4 = (L, i) => { const t = X.M4F.find(r => r[0] === i)[2]; return rows(L).some(r => r[1] === i && iso(r[0]) === t && !!r[2]); };
const true4 = L => { const R = rows(L); return R.length >= 4 && R.every(r => { const z = X.IMG.find(q => String(q.i) === r[1]); return r.length >= 3 && z && [z.m, z.c, z.a, z.cr].some(t => t.slice(0, 19) === iso(r[0])); }); };
const IMG4 = X.SYS[4]().fs['/srv/scelles/2027-014/srv-carte01.img'].c, work4 = L => under(L, '/srv/travail'), codes = z => { const l = S.lines(z.c); return l.length === X.CODES.liste.length && l.every((c, i) => c === X.CODES.liste[i]); };
const has8 = (L, i) => rows(L).some(r => iso(r[0]) === X.M8F[i][0] && base(r[1] || '') === X.M8F[i][1] && !!r[2]);
const OTHER = { 'entra-connexions.csv': ['2027-06-16T06:58:10', '2027-06-18T07:04:41', '2027-06-21T06:09:12'], 'proxy.log': ['2027-06-17T07:41:02', '2027-06-17T07:51:58', '2027-06-17T08:20:33'], 'boite-audit.csv': ['2027-06-21T06:12:27'], 'telephone.csv': ['2027-06-18T17:05:12', '2027-06-21T06:55:31'] };
const true8 = L => { const R = rows(L); return R.length >= 5 && R.every(r => r.length >= 3 && (X.M8F.some(f => f[0] === iso(r[0]) && f[1] === base(r[1])) || (OTHER[base(r[1])] || []).includes(iso(r[0])))); };

// mission 6 : l'état chargé par le service, pas celui des fichiers
const app = L => L.sys.svc.cadoline.on && L.sys.app ? L.sys.app : null, setEq = (a, b) => a.length === b.length && a.every(x => b.includes(x)) && new Set(a).size === a.length;
const JR = '/srv/incident/journal.csv', jrn = L => S.csv((F(L, JR) || { c: '' }).c).slice(4);
const KIND = [[/blocage|nft|198\.51\.100\.61/i, 'mitigation'], [/emission\.conf|authorized_keys|jeton|usermod|chmod/i, 'remediation'], [/curl|essai|systemctl|sante/i, 'recovery']];
const jrOk = L => { const R = jrn(L), kind = t => KIND.filter(k => k[0].test(t || '')).map(k => k[1]); return KIND.every(([, p]) => R.some(r => (r[1] || '').toLowerCase() === p && kind(r[2]).includes(p))) && R.every(r => r.length >= 3 && mins(r[0]) >= 540 && (!kind(r[2]).length || kind(r[2]).includes(r[1].toLowerCase()))); };

// mission 7
const D7 = X.M7.D, W7 = X.SYS[7]().fs, REM = '/srv/remise/2027-014.tar', con7 = L => S.csv((F(L, '/srv/travail/constats.csv') || { c: '' }).c).filter(r => r[0] && r[0].toLowerCase() !== 'piece');
const ref = s => { const m = /^(registre|coffre)[: ]*0*(\d+)$/i.exec(s || ''); return m ? m[1].toLowerCase() + ':' + String(m[2]).padStart(2, '0') : String(s || '').toLowerCase().replace(/s$/, ''); };
const c7 = (L, k) => { const r = con7(L).filter(z => z[0].slice(0, 2).toUpperCase() === k); return r.length === 1 && X.util.norm(r[0][1]) === X.M7.ok[k][0] && X.M7.ok[k][1].includes(ref(r[0][2])); };
const new7 = L => under(L, D7).filter(([p, z]) => z.c === X.M7.API && /^S8/i.test(base(p)));
const old7 = L => S.diff(L, D7).every(p => p === D7 + '/registre.csv' || !W7[p]) && (F(L, D7 + '/registre.csv') || { c: '' }).c.startsWith(W7[D7 + '/registre.csv'].c.trim());

// ===================================================================== solutions au terminal
const T = {
  2: ['srv-carte01', `cat /media/outils/LISEZMOI.txt
cd /media/scelles
sudo /media/outils/ss -tanp > 01-connexions.txt
sudo /media/outils/avml 02-memoire.lime
sudo /media/outils/ps aux > 03-programmes.txt
grep cadosync 03-programmes.txt
sudo ls -l /proc/4127/exe
sudo cp /proc/4127/exe 04-cadosync.bin
sudo tar -cf 05-dossier-cs.tar /dev/shm/.cs
date
sudo tar -cf 06-journaux.tar /var/log/cadoline/api.log /var/log/auth.log
ls -l
file 04-cadosync.bin
strings 04-cadosync.bin
sudo sha256sum 0* | tee EMPREINTES.sha256
sudo sha256sum -c EMPREINTES.sha256
tee registre.csv <<'FIN'
piece;heure;source
01-connexions.txt;08:47;ss de la cle d'outils, sur srv-carte01
02-memoire.lime;08:56;avml, memoire vive de srv-carte01
03-programmes.txt;08:57;ps de la cle d'outils
04-cadosync.bin;08:58;/proc/4127/exe
05-dossier-cs.tar;09:00;/dev/shm/.cs
06-journaux.tar;09:02;api.log et auth.log
FIN`],
  4: ['prv01', `cd /srv/scelles/2027-014
cat note-collecte.txt
cp srv-carte01.img /srv/travail/carte.img
sha256sum srv-carte01.img /srv/travail/carte.img
cat srv-carte01.img.sha256
cd /srv/travail
mmls carte.img
fsstat -o 2048 carte.img
fls -o 2048 -r -m / carte.img > corps.txt
mactime -b corps.txt -d -y -z UTC 2027-05-11..2027-05-13 > frise.csv
cat frise.csv
istat -o 2048 -z UTC carte.img 2621
icat -o 2048 carte.img 2621
istat -o 2048 -z UTC carte.img 1311
icat -o 2048 carte.img 1702
istat -o 2048 -z UTC carte.img 1702
istat -o 2048 -z UTC carte.img 3140
fls -o 2048 -r -p -d carte.img
icat -o 2048 carte.img 4207 | wc -c
blkls -o 2048 carte.img > libre.bin
strings libre.bin | grep -oE 'AUR-[0-9A-F]{4}-[0-9A-F]{4}' | sort -u > codes.txt
wc -l codes.txt
tee chronologie.csv <<'FIN'
utc;inode;fait
2027-05-11T23:52:10Z;2621;cle maj@relais ajoutee au compte cado-support
2027-05-11T23:58:31Z;1311;/usr/bin/ps remplace, date de modification falsifiee
2027-05-12T00:04:05Z;1702;tache planifiee cado-maj, chaque nuit a 2 h 13
2027-05-12T00:07:49Z;3140;jeton de severin.pontet lu
FIN
sha256sum codes.txt chronologie.csv frise.csv > EMPREINTES.sha256`],
  6: ['srv-carte02', `cat /etc/cadoline/emission.conf
cd /srv/incident
head -n 4 utilisees.csv
tail -n +2 utilisees.csv | cut -d';' -f1 | sort > pris.txt
tail -n +2 ventes.csv | cut -d';' -f1 | sort > payes.txt
comm -23 codes.txt pris.txt | comm -23 - payes.txt > a-bloquer.txt
wc -l a-bloquer.txt
cat a-bloquer.txt | sudo tee -a /etc/cadoline/blocage.txt
sudo nft add rule inet filter output ip daddr 198.51.100.61 drop
sudo nft list ruleset
sudo sed -i 's/^paiement_requis = .*/paiement_requis = oui/' /etc/cadoline/emission.conf
sudo sed -i 's/^plafond_horaire = .*/plafond_horaire = 20/' /etc/cadoline/emission.conf
sudo sed -i 's/^jeton_duree_heures = .*/jeton_duree_heures = 12/' /etc/cadoline/emission.conf
sudo sed -i 's/^jeton_lie_au_poste = .*/jeton_lie_au_poste = oui/' /etc/cadoline/emission.conf
sudo cat /home/cado-support/.ssh/authorized_keys
sudo sed -i '/maj@relais/d' /home/cado-support/.ssh/authorized_keys
sudo usermod -L -e 1 cado-support
sudo rm /opt/cadoline/jetons/severin.pontet.json
sudo find /opt/cadoline/jetons -type f -exec chmod 600 {} +
ls -l /opt/cadoline/jetons
sudo systemctl start cadoline
systemctl status cadoline
curl -s http://localhost:8443/sante
curl -s -i -X POST http://localhost:8443/cartes -d 'montant=100'
curl -s -i -X POST http://localhost:8443/cartes -d 'montant=100&paiement=VTE-9001'
curl -s http://localhost:8443/cartes/$(head -n 1 a-bloquer.txt)
curl -s http://localhost:8443/cartes/$(comm -12 codes.txt payes.txt | head -n 1)
tee -a journal.csv <<'FIN'
09:05;mitigation;21 codes voles ajoutes a blocage.txt, sortie vers 198.51.100.61 coupee
09:10;remediation;emission.conf : paiement exige, duree et poste imposes
09:12;remediation;cle inconnue retiree de authorized_keys, compte cado-support verrouille par usermod
09:20;recovery;essais curl passes, vente rouverte
FIN`],
  7: ['prv01', `cd /srv/scelles/2027-014
ls -l
sha256sum -c EMPREINTES.sha256
cat registre.csv
cat coffre.csv
grep ';S5;' registre.csv
grep ';S6;' registre.csv
grep 2027-05-25 coffre.csv
ls -l /srv/archive/srv-log01/srv-carte01
diff S3-api.log /srv/archive/srv-log01/srv-carte01/api.log
cp /srv/archive/srv-log01/srv-carte01/api.log S8-api-central.log
sha256sum S8-api-central.log | tee EMPREINTES-2.sha256
echo '16;2027-06-08T08:25;S8;srv-log01;prv01;nouvelle extraction, S3 alteree' >> registre.csv
tee /srv/travail/constats.csv <<'FIN'
piece;verdict;preuve
S1;intacte;empreinte
S2;intacte;empreinte
S3;alteree;empreinte
S4;intacte;empreinte
S5;rupture;registre:12
S6;rupture;coffre:03
S7;intacte;empreinte
FIN
tar -cf /srv/remise/2027-014.tar /srv/scelles/2027-014 /srv/travail/constats.csv
tar -tf /srv/remise/2027-014.tar
cd /srv/remise
sha256sum 2027-014.tar > 2027-014.tar.sha256
sha256sum -c 2027-014.tar.sha256`],
  8: ['prv01', `cd /srv/scelles/2027-021
sha256sum -c EMPREINTES.sha256
grep connexion-securisee proxy.log
grep 9c51f0 entra-connexions.csv
cat boite-audit.csv telephone.csv
grep Date courriel-rib.eml
tee /srv/travail/chronologie.csv <<'FIN'
utc;piece;fait
2027-06-17T07:49:12Z;proxy.log;Thomas ouvre la fausse page
2027-06-17T07:52:03Z;entra-connexions.csv;session 9c51f0 ouverte depuis 198.51.100.140
2027-06-17T07:58:40Z;boite-audit.csv;regle qui cache les reponses de Morvan
2027-06-18T19:40:00Z;telephone.csv;telephone eteint
2027-06-21T06:12:27Z;courriel-rib.eml;faux RIB envoye a Maud
FIN`],
};
const sol = n => ({ [T[n][0]]: T[n][1] }), run = (L, n) => { read(L); X.shell(L, T[n][0], T[n][1]); }, term = n => ({ [T[n][0]]: {} });
const fin = (t, id) => ({ t, c: L => X.done(L) && id(L) });
const free = '<p class="tip">Rien n\'est définitif : « Réinitialiser », en haut, remet tout à neuf.</p>', hand = '<p>Rien n\'est jugé pendant que tu remplis. Tout se joue quand tu cliques sur <b>« Rendre »</b>, dans la page <b>À rendre</b>.</p>';

// ===================================================================== les missions
G.LABS = [
{ id: 'cisincident-1', n: 1, title: 'L\'incident qui revenait', level: 'Fondation', mins: 25, routers: {}, consoles: ['cin'], firstWindow: 'c:cin',
  brief: `<p>Vendredi 21 mai 2027. Le ticket du 12 mai est fermé, et le problème revient. Karim te demande de relire le dossier.</p><ul><li>Dans <b>Dossier du 12 mai</b>, juge chacune des sept phases : conduite, incomplète ou absente. Cite la ligne qui le montre.</li><li>Dans <b>Suites</b>, choisis des actions. Karim accorde <b>trois demi-journées</b>. Chaque action referme une faille.</li></ul>${hand}<p>La grille de Marion dit ce que chaque phase exige.</p>`,
  objectives: [
    fin('Ce qui a été mené jusqu\'au bout est reconnu, chaque phase avec sa ligne', L => ['res', 'rec'].every(p => X.phOk(L, p))),
    fin('Ce qui a été commencé puis laissé en chemin est repéré, avec la ligne qui le montre', L => ['det', 'mit', 'rep'].every(p => X.phOk(L, p))),
    fin('Ce qui n\'a jamais eu lieu est repéré, avec la ligne qui en a pris la place', L => ['rem', 'les'].every(p => X.phOk(L, p))),
    fin('Les suites referment les cinq failles, une action pour chacune', L => !X.rxMiss(L).length),
    fin('Le budget de trois demi-journées est tenu, et rejouer le 24 mai ne fait réapparaître aucune faille', L => X.rxOk(L)),
  ],
  hints: ['Lis d\'abord la grille de Marion, puis le journal. Une phase peut avoir commencé sans remplir toute sa définition.', 'La même ligne peut contenir une bonne et une mauvaise nouvelle. Le redémarrage a rendu le service : qu\'a-t-il fait des traces ?', 'Pour les suites, élimine ce qui soulage sans rien expliquer. Un serveur plus puissant aurait seulement mieux nourri le programme inconnu.', 'Conduites : Response (9 h 24), Recovery (10 h 50). Incomplètes : Detection (10 h 28), Mitigation (10 h 30), Reporting (10 h 05). Absentes : Remediation (11 h 15), Lessons learned (11 h 20). Suites : chercher l\'origine de cadosync, copier avant de redémarrer, appeler Marion, relire vendredi, un nom et une date pour chaque élément inexpliqué.'],
  solutionSteps: ['« Dossier du 12 mai » : Response et Recovery conduites ; Detection, Mitigation et Reporting incomplètes ; Remediation et Lessons learned absentes, chacune avec sa ligne', '« Suites » : cinq actions, trois demi-journées, une faille par action', '« À rendre » : clique sur « Rendre », puis lis le rejeu du 24 mai', 'Pourquoi : le service était revenu, l\'incident non. Recovery et remediation sont deux phases différentes'],
  solve: L => { read(L); X.PHO.forEach(p => act(L, 'ph', { p, v: X.PH1[p][0], l: X.PH1[p][1][0] })); keys(X.RX[1].acts).filter(k => X.RX[1].acts[k][2]).forEach(k => { act(L, 'rx', { k, on: 1 }); act(L, 'rx', { k, g: X.RX[1].acts[k][2] }); }); act(L, 'rendre'); } },

{ id: 'cisincident-2', n: 2, title: 'Le serveur encore chaud', level: 'Fondation', mins: 30, routers: term(2), consoles: ['cin'], firstWindow: 't:srv-carte01',
  brief: `<p>Lundi 24 mai, <b>8 h 46</b>. srv-carte01 tourne encore, avec un programme que personne n'a installé. Dans quelques minutes, une partie des preuves n'existera plus.</p><p>Tout part sur la clé <code>/media/scelles</code>. Chaque collecte prend du temps : la copie de la mémoire, neuf minutes. L'heure s'affiche dans l'onglet du terminal.</p><ul><li>Lis les messages de Sofiane et de Marion dans la console <b>avant</b> de commencer. Ils te donnent les deux heures qui comptent.</li><li>Recueille : les connexions avec leur programme, la mémoire vive, la liste des programmes, le programme lui-même (<code>/proc/NUMÉRO/exe</code>), le dossier <code>/dev/shm/.cs</code>, puis les journaux <code>/var/log/cadoline/api.log</code> et <code>/var/log/auth.log</code>.</li><li>Calcule les empreintes dans <code>EMPREINTES.sha256</code>, et tiens <code>registre.csv</code> (<code>piece;heure;source</code>).</li></ul><p>N'arrête rien, et n'écris rien ailleurs que sur la clé.</p>${free}`,
  objectives: [
    { t: 'La liste des connexions montre l\'échange suspect et le programme qui le tient', c: m2.conn }, { t: 'La mémoire vive est copiée pendant que le programme tourne encore', c: m2.mem }, { t: 'Le programme caché figure dans une liste des programmes, et une copie exacte de lui est gardée', c: m2.proc },
    { t: 'Le dossier temporaire est recueilli avant de s\'effacer', c: m2.lots }, { t: 'Les deux journaux sont copiés sans changement', c: m2.logs }, { t: 'Chaque pièce a son empreinte exacte et sa ligne au registre, avec une heure vraie', c: L => m2.hash(L) && m2.reg(L) },
    { t: 'La collecte est complète, et le serveur n\'a reçu ni fichier ni arrêt', c: L => m2.all(L) && !L.sys.kil && L.sys.svc.cadoline.on && !S.diff(L, '/', /^\/media\/scelles|^\/proc\/4127|^\/dev\/shm\/\.cs/).length },
  ],
  hints: ['Deux heures à retenir, écrites par Sofiane : la connexion se ferme à la minute 55, et le programme s\'arrête vers 9 h 05. Quelle collecte est la plus courte ? Laquelle est la plus longue ?', 'Commence par ce qui dure une minute et meurt le premier. La mémoire vient juste après : neuf minutes. Compare aussi <code>ps aux</code> et <code>/media/outils/ps aux</code>.', '<code>cd /media/scelles</code>, puis <code>sudo /media/outils/ss -tanp > 01-connexions.txt</code> et <code>sudo /media/outils/avml 02-memoire.lime</code>. Le numéro du programme est dans la première pièce.', 'Ensuite : <code>sudo /media/outils/ps aux > 03-programmes.txt</code>, <code>sudo cp /proc/4127/exe 04-cadosync.bin</code>, <code>sudo tar -cf 05-dossier-cs.tar /dev/shm/.cs</code>, <code>sudo tar -cf 06-journaux.tar /var/log/cadoline/api.log /var/log/auth.log</code>. Puis <code>sudo sha256sum 0* | tee EMPREINTES.sha256</code>, et <code>tee registre.csv</code> avec les heures que montre <code>ls -l</code>.'],
  solutionSteps: ['Connexions (1 minute), avant 8 h 55', 'Mémoire (9 minutes), avant 9 h 05', 'Programmes, exécutable, dossier temporaire, puis journaux', 'Empreintes et registre', 'Pourquoi cet ordre : la mémoire est plus fragile que la connexion en général. Ici, c\'est la connexion qui meurt la première, et sa liste ne coûte qu\'une minute'],
  solution: sol(2), solve: L => run(L, 2) },

{ id: 'cisincident-3', n: 3, title: 'Une heure, neuf traces', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['cin'], firstWindow: 'c:cin',
  brief: `<p>Mardi 25 mai, 14 h. Téléphone, caméra, messagerie, éditeur en ligne : les traces de l'affaire sont partout. Tu as une heure, et tu es seul.</p><ul><li>Dans <b>Plan de collecte</b>, choisis ce que tu recueilles, comment, et dans quel ordre.</li><li>Pour chaque trace laissée, cite la phrase qui le permet.</li></ul><p>Tout prendre est impossible. Une trace fragile n'est pas toujours une trace utile.</p>${hand}`,
  objectives: [
    fin('Le téléphone de service est exploitable à 15 h, et une phrase dit pourquoi l\'autre reste sur le bureau', L => X.planOk(L, 'tel') && X.skipOk(L, 'per')), fin('La scène de samedi, à la caisse, est gardée dans son format d\'origine, et une phrase dit pourquoi la table du Wi-Fi n\'a pas pris sa place', L => X.planOk(L, 'cam') && X.skipOk(L, 'wif')), fin('Les traces du cloud qui expirent cette nuit sont à l\'abri, chez Microsoft et chez Cadoline ; une phrase dit pourquoi srv-log01 peut attendre', L => ['ent', 'cad'].every(s => X.planOk(L, s)) && X.skipOk(L, 'log')),
    fin('La messagerie ne perd plus rien, personne ne l\'a lue, et une phrase dit pourquoi le portable peut attendre', L => X.planOk(L, 'mel') && X.skipOk(L, 'por')), fin('Chaque trace laissée l\'est pour la bonne raison, phrase à l\'appui', L => keys(X.PLAN[3].skip).every(s => X.skipOk(L, s))),
    fin('Le plan tient dans l\'heure, et aucun geste n\'abîme une trace ni ne dépasse ton droit', L => { const r = X.play(X.PLAN[3], L.w.q); return r.length >= 5 && r.every(z => z.ok); }),
  ],
  hints: ['Relève d\'abord les limites dans les messages : 14 h 20, 14 h 30, 14 h 40, cette nuit. Puis demande-toi ce qui existe déjà ailleurs.', 'Additionne les durées. Avec le Wi-Fi, tu dépasses l\'heure. Quelqu\'un écrit que cette table est déjà recopiée.', 'Un téléphone allumé et déverrouillé se garde allumé, mais coupé du réseau. Une capture d\'écran perd l\'identifiant de session. Et geler n\'est pas lire.', 'Ordre possible : téléphone (mode avion), messagerie (suspendre l\'effacement), caméra (séquence d\'origine), Entra (export JSON), Cadoline (demande écrite). Laissés : Wi-Fi (recopié sur srv-log01), portable (au coffre), téléphone personnel (pas à toi), srv-log01 (un an).'],
  solutionSteps: ['Téléphone de service : mode avion, batterie externe, extraction (14 h 10)', 'Messagerie : suspendre l\'effacement (14 h 15) ; caméra : exporter la séquence d\'origine (14 h 30)', 'Entra : export JSON (14 h 45) ; Cadoline : demande écrite (14 h 55)', 'Laisser le Wi-Fi, le portable, le téléphone personnel et srv-log01, chacun avec sa phrase', 'Pourquoi : on classe par valeur, volatilité et effort. La table du Wi-Fi est la plus fragile et ne vaut rien : elle existe en double'],
  solve: L => { read(L); [['tel', 'avi'], ['mel', 'gel'], ['cam', 'exp'], ['ent', 'exp'], ['cad', 'dem']].forEach(([s, m]) => act(L, 'add', { s, m })); keys(X.PLAN[3].skip).forEach(s => act(L, 'skip', { s, p: X.PLAN[3].skip[s][0] })); act(L, 'rendre'); } },

{ id: 'cisincident-4', n: 4, title: 'Ce que le disque raconte', level: 'Intermédiaire', mins: 40, routers: term(4), consoles: ['cin'], firstWindow: 't:prv01',
  brief: `<p>Mercredi 26 mai, sur <b>prv01</b>, le poste d'enquête. L'image du disque de srv-carte01 est sous scellé. Ysé Santerre, l'experte, t'a laissé trois conseils dans la console.</p><ul><li>Copie l'image dans <code>/srv/travail</code>, et vérifie que la copie est exacte.</li><li>Fabrique une frise des fichiers avec <code>fls -m</code> et <code>mactime</code>, <b>en UTC</b>, pour la nuit du 11 au 12 mai.</li><li>Écris <code>chronologie.csv</code> : les quatre faits que demande Marion, <code>utc;inode;fait</code>.</li><li>Retrouve la liste des codes effacée. Un code par ligne, trié, sans doublon, dans <code>codes.txt</code>.</li><li>Garde l'empreinte de tes résultats.</li></ul><p>La boîte à outils : <code>mmls</code> (partitions), <code>fls</code> (fichiers), <code>istat</code> (dates d'un inode), <code>icat</code> (contenu), <code>blkls</code> (blocs libres), <code>mactime</code> (frise).</p>${free}`,
  objectives: [
    { t: 'Une copie de travail existe, identique à l\'image, et une frise en UTC couvre la nuit du 11 au 12 mai', c: L => work4(L).some(([, z]) => z.c === IMG4) && work4(L).some(([, z]) => z.c.startsWith('Date,Size,Type') && /(2027-05-11T23:58:31|May 11 2027 23:58:31)[^\n]*usr\/bin\/ps/.test(z.c)) },
    { t: 'La porte et le retour sont datés : la clé ajoutée, et ce qui relance le programme', c: L => has4(L, '2621') && has4(L, '1702') }, { t: 'L\'outil remplacé est daté malgré sa date falsifiée', c: L => has4(L, '1311') }, { t: 'L\'heure où le jeton de Séverin a été lu est dans la chronologie', c: L => has4(L, '3140') },
    { t: 'La liste effacée est retrouvée : tous les codes, triés, sans doublon', c: L => work4(L).some(([p, z]) => /codes/i.test(base(p)) && codes(z)) },
    { t: 'La chronologie ne contient aucune ligne fausse, elle est scellée avec la liste, et l\'image d\'origine n\'a pas bougé', c: L => true4(L) && work4(L).some(([, z]) => codes(z)) && sealed(work4(L).filter(([, z]) => /^[0-9a-f]{64} /.test(z.c)), work4(L).filter(([p, z]) => p === CHR || codes(z))) && !S.diff(L, '/srv/scelles').length },
  ],
  hints: ['<code>mmls</code> donne le début de la partition : 2048. Toutes les autres commandes en ont besoin, avec <code>-o 2048</code>.', 'La frise : <code>fls -o 2048 -r -m / carte.img > corps.txt</code>, puis <code>mactime -b corps.txt -d -y -z UTC 2027-05-11..2027-05-13</code>. <code>-y</code> écrit les heures en UTC, avec un Z ; <code>-z UTC</code> cale aussi les bornes de dates. Sans aucun des deux, tu lis l\'heure de Paris.', 'Compare « File Modified » et « Inode Modified » pour <code>/usr/bin/ps</code>. La première dit janvier 2025. Pour la liste, <code>icat</code> rend un fichier vide : cherche dans les blocs libres.', '<code>blkls -o 2048 carte.img | strings | grep -oE \'AUR-[0-9A-F]{4}-[0-9A-F]{4}\' | sort -u > codes.txt</code>. Les quatre inodes : 2621 (23:52:10), 1311 (23:58:31), 1702 (00:04:05 le 12), 3140 (00:07:49 le 12, dernier accès).'],
  solutionSteps: ['Copier l\'image, comparer les deux empreintes à celle du scellé', 'mmls, puis fls -m et mactime en UTC', 'istat sur quatre inodes ; pour ps, la date de l\'inode et non celle du fichier', 'blkls, strings, grep et sort -u pour la liste', 'Pourquoi l\'UTC : la nuit change de date entre les deux heures. Un fait du 12 mai à Paris date du 11 dans l\'image'],
  solution: sol(4), solve: L => run(L, 4) },

{ id: 'cisincident-5', n: 5, title: 'Qui parle à qui', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['cin'], firstWindow: 'c:cin',
  brief: `<p>Jeudi 27 mai. La fiche d'incident d'Aurora dit : « prévenir tout le monde ». Karim en veut une autre avant ce soir.</p><ul><li>Dans <b>Fiche de communication</b>, règle sept destinataires : le moment, la voix, le canal.</li><li>Pour chacun, cite la phrase qui l'impose. Les intéressés t'ont écrit.</li></ul><p>Un message juste, au mauvais moment, peut détruire une preuve ou une personne.</p>${hand}<p>La console rejoue alors la journée de lundi avec ta fiche.</p>`,
  objectives: [
    fin('Gérard et Nora apprennent ce qui les concerne à temps, par la bonne voix', L => ['dir', 'dpo'].every(k => X.pubOk(L, k))), fin('Quand un salarié est visé, les ressources humaines et l\'avocate le savent avant lui', L => ['rhu', 'avo'].every(k => X.pubOk(L, k))), fin('Séverin l\'apprend dignement, sans que rien ne puisse disparaître, et une phrase l\'impose', L => X.pubOk(L, 'sev') && X.PUB.sev[4].includes(L.w.pub.sev.p)),
    fin('L\'éditeur et la police sont saisis dans la forme qui engage Aurora', L => ['edi', 'pol'].every(k => X.pubOk(L, k))), fin('Chaque règle s\'appuie sur la phrase qui l\'impose, et la journée rejouée est sans incident', L => X.PUBO.every(k => X.pubOk(L, k) && X.PUB[k][4].includes(L.w.pub[k].p))),
  ],
  hints: ['Six moments sont proposés, dans l\'ordre d\'une journée. Pour chaque personne, cherche ce qui se passerait une heure plus tôt, puis une heure plus tard.', 'La messagerie habituelle n\'est plus un canal sûr : Karim dit pourquoi. Et trois personnes précisent qui doit leur parler.', 'Deux destinataires attendent que les preuves soient à l\'abri. Deux autres doivent savoir dès qu\'un salarié est visé.', 'Gérard : incident déclaré, Karim, appel. Nora : données peut-être touchées, Marion, dossier de crise. Amandine : salarié visé, Marion, appel. Avocate : salarié visé, Karim ou Gérard, appel. Séverin : preuves à l\'abri, Amandine, en face. Cadoline : preuves à l\'abri, Karim, recommandé. Police : direction décidée, Gérard, plainte signée.'],
  solutionSteps: ['Remplir les sept règles : moment, voix, canal, phrase', '« À rendre » : la journée de lundi se rejoue', 'Pourquoi : prévenir dépend de ce que la personne peut faire du message. Trop tôt, il efface des preuves ; trop tard, il coûte un délai'],
  solve: L => { read(L); X.PUBO.forEach(k => { const P = X.PUB[k]; act(L, 'pub', { k, t: P[1][0], w: P[2][0], c: P[3][0], p: P[4][0] }); }); act(L, 'rendre'); } },

{ id: 'cisincident-6', n: 6, title: 'Rouvrir avant dix heures', level: 'Avancé', mins: 40, routers: term(6), consoles: ['cin'], firstWindow: 't:srv-carte02',
  brief: `<p>Vendredi 28 mai, <b>9 h</b>. srv-carte02 remplace la machine compromise. Sonia veut vendre à <b>10 h</b>. Chaque démarrage de <code>cadoline</code> prend un quart d'heure.</p><p>Trois sortes de gestes t'attendent. Les consignes complètes sont dans la console.</p><ul><li><b>Limiter</b> : bloque dans <code>/etc/cadoline/blocage.txt</code> les codes volés encore valables, et eux seuls. Coupe la sortie vers <code>198.51.100.61</code>.</li><li><b>Corriger</b> : règle <code>/etc/cadoline/emission.conf</code>, les clés de <code>cado-support</code>, son compte, et les jetons de <code>/opt/cadoline/jetons</code>.</li><li><b>Rétablir</b> : démarre, puis essaie quatre choses. Une carte sans paiement, une carte payée, un code volé, le code d'une cliente.</li></ul><p>Les listes sont dans <code>/srv/incident</code> : <code>codes.txt</code>, <code>utilisees.csv</code>, <code>ventes.csv</code>. Tiens <code>journal.csv</code> : <code>heure;phase;fait</code>.</p>${free}`,
  objectives: [
    { t: 'Le service en marche refuse tous les codes volés encore valables, et aucun autre', c: L => !!app(L) && setEq(app(L).bloc, X.CODES.block) },
    { t: 'La machine ne joint plus l\'adresse de l\'intrus, sa clé est partie, et le compte de l\'éditeur dort jusqu\'au prochain rendez-vous', c: L => { const k = (F(L, '/home/cado-support/.ssh/authorized_keys') || { c: '' }).c, u = L.sys.users['cado-support']; return L.sys.nft.some(r => /^ip daddr 198\.51\.100\.61( counter)? (drop|reject)$/.test(r)) && !k.includes(X.M6.keyBad) && !!u && u.pw === 'L' && !!u.exp && u.exp <= L.day; } },
    { t: 'Le service en marche exige un paiement, borne les ventes et limite les jetons comme le demande Marion', c: L => { const c = app(L) && app(L).conf; return !!c && c.paiement_requis === 'oui' && c.jeton_lie_au_poste === 'oui' && +c.plafond_horaire >= 14 && +c.plafond_horaire <= 20 && +c.jeton_duree_heures >= 10 && +c.jeton_duree_heures <= 12; } },
    { t: 'Le jeton volé n\'existe plus, et seul le service lit les autres', c: L => { const z = under(L, '/opt/cadoline/jetons'); return !F(L, '/opt/cadoline/jetons/severin.pontet.json') && z.length === 2 && z.every(([, q]) => !(q.m & 0o077) && q.o === 'cadoline'); } },
    { t: 'Quatre essais, faits sur la version en marche, prouvent que le service refuse et accepte ce qu\'il faut', c: L => { const t = app(L) ? app(L).test : []; return t.some(z => z.k === 'creer' && !z.pay && z.r === 402) && t.some(z => z.k === 'creer' && z.pay && z.r === 201) && t.some(z => z.k === 'lire' && z.r === 'bloquee') && t.some(z => z.k === 'lire' && z.r === 'active' && (X.CODES.paid.includes(z.c) || X.CODES.clients.includes(z.c))); } },
    { t: 'Le journal range chaque geste dans sa phase : ce qui limite, ce qui corrige, ce qui rétablit', c: jrOk },
    { t: 'La vente corrigée est ouverte avant dix heures, une carte payée le montre, et ni les listes ni l\'accès légitime de Cadoline n\'ont été abîmés', c: L => !!app(L) && app(L).conf.paiement_requis === 'oui' && app(L).bloc.length > 0 && app(L).test.some(z => z.k === 'creer' && z.pay && z.r === 201) && L.sys.t <= X.M6.end && !S.diff(L, '/srv/incident').some(p => X.SYS[6]().fs[p] && p !== JR) && (F(L, '/home/cado-support/.ssh/authorized_keys') || { c: '' }).c.includes(X.M6.keyOk) },
  ],
  hints: ['Commence par les listes, pas par le service. Codes volés, moins codes dépensés, moins codes payés par de vraies clientes. <code>comm -23</code> fait cette soustraction sur deux listes triées.', 'Un réglage change seulement au démarrage. Prépare tout, relis, puis démarre une fois. Un second démarrage reste possible, pas un cinquième.', '<code>sudo sed -i \'s/^paiement_requis = .*/paiement_requis = oui/\'</code> sur le fichier de réglages. Clé : <code>sudo sed -i \'/maj@relais/d\'</code>. Compte : <code>sudo usermod -L -e 1 cado-support</code>. Un jeton volé se supprime : Séverin en recevra un neuf.', 'Liste : <code>comm -23 codes.txt pris.txt | comm -23 - payes.txt</code>, 21 codes, envoyés avec <code>sudo tee -a</code>. Essais : <code>curl -X POST http://localhost:8443/cartes -d \'montant=100\'</code>, puis avec <code>&paiement=VTE-9001</code>, puis <code>curl http://localhost:8443/cartes/CODE</code>. Journal : mitigation (blocage.txt, nft), remediation (emission.conf, authorized_keys, jetons), recovery (essais).'],
  solutionSteps: ['Calculer les 21 codes à bloquer, les ajouter à blocage.txt', 'Couper la sortie vers 198.51.100.61 avec nft', 'Régler emission.conf : paiement oui, plafond 20, durée 12, lié au poste oui', 'Retirer la clé inconnue, verrouiller et expirer cado-support, supprimer le jeton volé, fermer les autres', 'Démarrer, faire les quatre essais, écrire le journal', 'Pourquoi trois phases : bloquer 21 codes ne corrige rien, et corriger le réglage ne bloque pas les codes déjà sortis'],
  solution: sol(6), solve: L => run(L, 6) },

{ id: 'cisincident-7', n: 7, title: 'Sept scellés, un registre', level: 'Avancé', mins: 35, routers: term(7), consoles: ['cin'], firstWindow: 't:prv01',
  brief: `<p>Mardi 8 juin, 8 h 20. À 10 h, la capitaine Rouvier emporte le dossier 2027-014. Avant elle, relis-le comme le ferait la partie adverse.</p><p>Dans <code>/srv/scelles/2027-014</code> : sept pièces, une liste d'empreintes, <code>registre.csv</code> (qui a remis quoi à qui) et <code>coffre.csv</code> (ce que contenait le coffre après chaque fermeture).</p><ul><li>Juge chaque pièce dans <code>/srv/travail/constats.csv</code> : <code>piece;verdict;preuve</code>. Verdicts : <code>intacte</code>, <code>alteree</code>, <code>rupture</code>. Preuve : <code>empreinte</code>, <code>registre:NN</code> ou <code>coffre:NN</code>.</li><li>Une pièce abîmée existe encore dans <code>/srv/archive</code>. Ajoute-la comme pièce <b>S8</b>, avec sa propre liste d'empreintes et sa ligne au registre.</li><li>Prépare la remise : <code>/srv/remise/2027-014.tar</code> et son empreinte.</li></ul>${free}`,
  objectives: [
    { t: 'Les pièces restées fiables sont reconnues, empreinte à l\'appui', c: L => ['S1', 'S2', 'S4', 'S7'].every(k => c7(L, k)) }, { t: 'Tout contenu qui a changé est signalé', c: L => c7(L, 'S3') }, { t: 'Toute pièce dont on a perdu la trace est signalée, avec la ligne qui le prouve', c: L => c7(L, 'S5') && c7(L, 'S6') },
    { t: 'Une nouvelle pièce S8 vient de l\'archive, avec sa liste d\'empreintes et sa ligne au registre ; l\'ancienne n\'a pas été touchée', c: L => { const n = new7(L); return n.length === 1 && sealed(under(L, D7).filter(([p, z]) => !W7[p] && /^[0-9a-f]{64} /.test(z.c)), n) && S.csv((F(L, D7 + '/registre.csv') || { c: '' }).c).slice(16).some(r => r.length >= 6 && +r[0] === 16 && /^2027-06-08/.test(r[1]) && r[2] === 'S8' && /log01|archive/i.test(r[3])) && old7(L); } },
    { t: 'L\'archive de remise contient tout le dossier, défauts compris, et son empreinte est juste', c: L => { const z = F(L, REM), T2 = z && S.tar(z.c), h = F(L, REM + '.sha256'), v = T2 ? keys(T2).map(k => T2[k]) : []; return !!T2 && !!h && h.c.startsWith(sha(z.c)) && new7(L).length === 1 && under(L, D7).every(([, q]) => v.includes(q.c)) && !!F(L, '/srv/travail/constats.csv') && v.includes(F(L, '/srv/travail/constats.csv').c) && con7(L).length >= 7; } },
    { t: 'Les constats ne contiennent aucun verdict faux, et aucun scellé d\'origine n\'a changé', c: L => { const R = con7(L); return keys(X.M7.ok).every(k => c7(L, k)) && R.every(r => /^S[1-8]/i.test(r[0])) && old7(L); } },
  ],
  hints: ['<code>sha256sum -c EMPREINTES.sha256</code> répond pour le contenu. Il ne dit rien des mains par lesquelles une pièce est passée.', 'Pour chaque sortie du registre, cherche le retour. Puis compare avec le relevé du coffre, à la même minute : la pièce y est-elle vraiment ?', 'S5 est sortie le 28 mai et réapparaît le 3 juin, sans que personne ne l\'ait rendue. S6 est inscrite au coffre le 25 mai à 14 h 35 : regarde ce que contenait le coffre à 15 h 06.', '<code>cp</code> de l\'archive vers <code>S8-api-central.log</code>, <code>sha256sum S8-api-central.log > EMPREINTES-2.sha256</code>, puis <code>echo \'16;2027-06-08T08:25;S8;srv-log01;prv01;nouvelle extraction\' >> registre.csv</code>. Remise : <code>tar -cf /srv/remise/2027-014.tar /srv/scelles/2027-014 /srv/travail/constats.csv</code>.'],
  solutionSteps: ['Vérifier les empreintes : S3 échoue', 'Croiser registre et coffre : S5 et S6 ont un trou', 'Extraire S8 de l\'archive, avec sa liste et sa ligne', 'Écrire les sept constats, puis archiver tout le dossier avec son empreinte', 'Pourquoi remettre aussi les mauvaises pièces : cacher un défaut ruine le dossier entier. Le signaler ne coûte qu\'une pièce'],
  solution: sol(7), solve: L => run(L, 7) },

{ id: 'cisincident-8', n: 8, title: 'Quarante-huit mille deux cents euros', level: 'Avancé', mins: 50, routers: term(8), consoles: ['cin'], firstWindow: 'c:cin',
  brief: `<p>Lundi 21 juin, <b>15 h 20</b>. Maud a viré 48 200 euros sur un faux RIB. Le courriel venait bien de la boîte de Thomas.</p><p>Quatre chantiers, dans l'ordre que tu veux.</p><ul><li><b>Plan de collecte</b> : les quarante premières minutes. Ce qu'on fait avant 16 h, et ce qu'on laisse, avec la phrase qui le permet.</li><li><b>Terminal prv01</b> : vérifie les pièces de <code>/srv/scelles/2027-021</code>. Écris <code>/srv/travail/chronologie.csv</code> (<code>utc;piece;fait</code>), avec cinq faits en UTC : la fausse page ouverte, la session volée utilisée pour la première fois, la règle créée, le téléphone éteint, le faux RIB envoyé.</li><li><b>Hypothèses</b>, puis <b>Mains de l'enquête</b> : ce que les pièces écartent, ce qu'on a le droit d'écrire, qui conduit à chaque moment.</li><li><b>Suites</b> : deux demi-journées et demie, une action et un responsable par faille.</li></ul>${hand}`,
  objectives: [
    { t: 'La chronologie contient les cinq faits demandés, chacun à la bonne heure UTC, avec sa pièce', c: L => [0, 1, 2, 3, 4].every(i => has8(L, i)) }, { t: 'Aucune ligne de la chronologie n\'est fausse, et les pièces scellées n\'ont pas bougé', c: L => true8(L) && !S.diff(L, '/srv/scelles').length },
    fin('Avant 16 h, l\'argent, le compte, la fausse page, les autres paiements et Nora sont traités à temps', L => X.PLAN[8].must.every(s => X.planOk(L, s)) && X.play(X.PLAN[8], L.w.q).every(z => z.ok)), fin('Les gestes tentants sont laissés, chacun avec la phrase qui le justifie', L => keys(X.PLAN[8].skip).every(s => X.skipOk(L, s))),
    fin('Chaque pièce est confrontée aux trois hypothèses, et la conclusion ne dit que ce qu\'elles prouvent', X.hyOk), fin('À chacun des quatre moments, l\'enquête a le bon type, le bon pilote, et le geste dangereux est suspendu', L => keys(X.MO).every(k => X.moOk(L, k))), fin('Les suites referment les quatre failles, dans le budget, avec un responsable par action', X.rxOk),
  ],
  hints: ['Commence par ce qui expire. La banque répond jusqu\'à 15 h 30 : tout le reste passe après. Les durées du plan font exactement quarante minutes.', 'Terminal : trois pièces sont en UTC ou le disent, deux sont à l\'heure de Paris. En juin, Paris a deux heures d\'avance. Le nom de chaque pièce suffit dans la deuxième colonne.', 'Une pièce contredit une hypothèse quand les deux ne peuvent pas être vraies ensemble. Une pièce peut aussi n\'en contredire aucune. Pour les moments, demande-toi qui pose la question : Aurora, la police, l\'autre partie, ou une autorité.', 'Plan : banque, compte de Thomas, fausse page, paiements, Nora. Hypothèses : le téléphone et la première connexion écartent h2, le témoignage de Loïc écarte h1. Moments : interne avec Marion, pénale avec la capitaine, civile avec l\'avocate, réglementaire avec Nora. Suites : rappel du fournisseur (Claire), session liée à l\'appareil (Quentin), alerte sur les règles (Sofiane), numéro hors ligne (Léa).'],
  solutionSteps: ['« Plan de collecte » : banque (appel au numéro du contrat), compte de Thomas (sessions coupées, boîte gardée), fausse page (poste isolé), paiements suspendus, Nora appelée', 'Laisser l\'entretien (x1), le téléphone (éteint) et un second export (déjà scellé), chacun avec sa phrase', 'Terminal : cinq lignes dans chronologie.csv, heures de Paris converties en UTC', '« Hypothèses » : téléphone et connexions contredisent « téléphone trouvé », Loïc contredit « Thomas lui-même ». Conclusion : session volée, auteur inconnu', '« Mains de l\'enquête » : administrative, criminal, civil, regulatory', '« Suites » : quatre actions, quatre responsables, deux demi-journées et demie, puis « Rendre »', 'Pourquoi : la première heure sauve l\'argent, la chronologie sauve Thomas, et les suites évitent la prochaine facture'],
  solve: L => {
    run(L, 8); [['ban', 'tel'], ['ses', 'rev'], ['pag', 'iso'], ['pai', 'sus'], ['nor', 'tel']].forEach(([s, m]) => act(L, 'add', { s, m })); keys(X.PLAN[8].skip).forEach(s => act(L, 'skip', { s, p: X.PLAN[8].skip[s][0] }));
    keys(X.HP).forEach(p => keys(X.HY).forEach(h => act(L, 'hy', { p, h, v: X.HP[p][2].includes(h) ? '-' : '+' }))); act(L, 'hc', { v: 'h3' }); act(L, 'hs', { v: 's3' }); keys(X.MO).forEach(k => act(L, 'mo', { k, t: X.MO[k][2], w: X.MO[k][3], g: X.MO[k][4][0] }));
    keys(X.RX[8].acts).filter(k => X.RX[8].acts[k][2]).forEach(k => { act(L, 'rx', { k, on: 1 }); act(L, 'rx', { k, g: X.RX[8].acts[k][2], w: X.RX[8].acts[k][3] }); }); act(L, 'rendre');
  } },
];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
