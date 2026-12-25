/* Uptime · Autoriser, revoir et retirer les accès (certification CISSP) — les 8 missions (window.LABS).
   1 enquête par essais (console), 2 atelier (terminal), 3 construction des rôles (console), 4 audit des comptes (terminal), 5 politique à attributs (console),
   6 enquête (terminal), 7 décision sous contrainte de temps (terminal), 8 mission complète (terminal et console).
   Chaque objectif relit l'état : droits effectifs, comptes, preuves, verdicts rejoués. Plusieurs solutions sont acceptées. */
(function (G) {
'use strict';
const X = G.CIAU, S = X.S, act = X.act, keys = Object.keys;
const F = (L, p) => L.sys.fs[p], U = (L, n) => L.sys.users[n], read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));

// ===================================================================== solutions au terminal
const T = {
  2: ['srv-docs', `ls -l /srv/commerce /srv/public
getfacl /srv/commerce/remises-partenaires.csv
sudo setfacl -x u:paul.rey /srv/commerce/remises-partenaires.csv
sudo setfacl -x g:boutique /srv/commerce/remises-partenaires.csv
getfacl /srv/commerce/tarifs-2027.csv
sudo setfacl -m m::rw /srv/commerce/tarifs-2027.csv
sudo find /srv -type f -user yanis.colin -ls
sudo sha256sum /srv/commerce/remises-partenaires.csv /srv/public/pour-paul.csv
sudo mv /srv/public/pour-paul.csv /srv/preuves/
sudo chown root:root /srv/preuves/pour-paul.csv
sudo chmod 600 /srv/preuves/pour-paul.csv
getfacl /srv/commerce/echange
sudo setfacl -d -m g::rwx,o::--- /srv/commerce/echange
sudo -u maya.roux touch /srv/commerce/echange/essai.txt
ls -l /srv/commerce/echange
sudo -u paul.rey cat /srv/commerce/remises-partenaires.csv
echo 'bonnet;15' | sudo -u thomas.vidal tee -a /srv/commerce/tarifs-2027.csv
sudo -u sonia.pereira cat /srv/commerce/tarifs-2027.csv`],
  4: ['srv-app01', `cat /srv/rh/effectif-2027-05.csv
tail -n +2 /srv/rh/effectif-2027-05.csv | cut -d';' -f1 | sort > rh.txt
getent passwd | awk -F: '$3>=1000 {print $1}' | sort > serveur.txt
comm -23 serveur.txt rh.txt
lastlog
last clara.besson
last clara.besson | sudo tee /srv/preuves/clara-apres-depart.txt
sudo usermod -L -e 1 clara.besson
sudo usermod -L -e 1 enzo
sudo chage -l clara.besson
id paul.rey
sudo gpasswd -d paul.rey pret-boutique
sudo chage -E 2027-06-01 yanis.colin
sudo chage -E 2027-07-01 ondalis.tech
id test
sudo gpasswd -d test sudo
sudo usermod -L -e 1 test
sudo find / -nouser
sudo chown lea.martin /srv/inventaire/materiel-2026.csv /srv/inventaire/notice.txt
sudo crontab -u enzo -l
sudo cat /home/enzo/rappel-retards.sh
sudo install -o svc-pret -g svc-pret -m 750 /home/enzo/rappel-retards.sh /opt/pret/bin/rappel-retards.sh
echo '0 7 * * 1-5 /opt/pret/bin/rappel-retards.sh' | sudo crontab -u svc-pret -
sudo crontab -u enzo -r
sudo -u svc-pret /opt/pret/bin/rappel-retards.sh`],
  6: ['srv-app01', `getent passwd | awk -F: '$3==0 {print $1}'
last
sudo journalctl --since "2027-06-06" --until "2027-06-07"
sudo journalctl --since "2027-06-06 02:00" --until "2027-06-06 03:00" | sudo tee /srv/preuves/escalade.log
sudo sha256sum /srv/preuves/escalade.log | sudo tee /srv/preuves/escalade.log.sha256
sudo sha256sum -c /srv/preuves/escalade.log.sha256
sudo find / -type f -perm -4000 -ls
sudo chmod u-s /usr/local/bin/maj-pret
sudo userdel -f maint
sudo cat /home/hugo.bernard/.ssh/authorized_keys
sudo sed -i '/maint@localhost/d' /home/hugo.bernard/.ssh/authorized_keys
sudo cat /etc/sudoers.d/20-support
sudo -l -U hugo.bernard
sudo tee /etc/sudoers.d/20-support <<'FIN'
%support ALL=(root) NOPASSWD: /usr/bin/journalctl -u pret --no-pager, /usr/bin/systemctl restart pret
FIN
sudo visudo -c
sudo -u hugo.bernard sudo /usr/bin/less /var/log/dpkg.log
sudo -u hugo.bernard sudo /usr/bin/systemctl restart pret`],
  7: ['srv-abo01', `ps aux
systemctl cat abo-web
systemctl cat abo-export
ls -l /srv/abo
sudo useradd --system --no-create-home --shell /usr/sbin/nologin svc-abo-web
sudo useradd --system --no-create-home --shell /usr/sbin/nologin svc-abo-paie
sudo chown svc-abo-web: /srv/abo/ventes.db
sudo chown svc-abo-paie: /srv/abo/paiements.log
sudo sed -i 's/^\\[Service\\]/[Service]\\nUser=svc-abo-web/' /etc/systemd/system/abo-web.service
sudo sed -i 's/^User=.*/User=svc-abo-paie/' /etc/systemd/system/abo-paie.service
sudo install -m 600 /dev/null /etc/aurora/abo-export.env
echo 'EXPORT_CLE=k7-Vr2-mai2027' | sudo tee /etc/aurora/abo-export.env
sudo sed -i 's|^Environment=.*|EnvironmentFile=/etc/aurora/abo-export.env|' /etc/systemd/system/abo-export.service
sudo usermod -L -s /usr/sbin/nologin svc-mail
sudo systemctl daemon-reload
sudo systemctl restart abo-web
sudo systemctl restart abo-paie
sudo systemctl restart abo-export
date
systemctl list-units
echo 'abo-stat;tourne en root;elsa.nguyen;Lea relit son journal chaque matin;2027-06-30' | sudo tee -a /etc/aurora/derogations.csv`],
};
const T8 = `grep parti /srv/rh/effectif-2027-06.csv
sudo usermod -L -e 1 basile.ferrand
sudo cat /etc/sudoers.d/90-ouverture
sudo rm /etc/sudoers.d/90-ouverture
sudo visudo -c
systemctl cat planning
sudo useradd --system --no-create-home --shell /usr/sbin/nologin svc-planning
sudo setfacl -m u:svc-planning:x /srv/formation
sudo setfacl -m u:svc-planning:r /srv/formation/planning.csv
sudo sed -i 's/^\\[Service\\]/[Service]\\nUser=svc-planning/' /etc/systemd/system/planning.service
sudo systemctl daemon-reload
sudo systemctl restart planning
systemctl status planning`;

// ===================================================================== solutions à la console
const tries = (L, b, base, k, v1, v2) => { const at = [v1, v2].map(v => { keys(X.FACT).forEach(z => act(L, 'bx.f', { k: z, v: z === k ? v : base[z] || 0 })); return act(L, 'bx.try', { b }).n; }); act(L, 'bx.fic', { b, k: 'x', v: at[0] }); act(L, 'bx.fic', { b, k: 'y', v: at[1] }); act(L, 'bx.fic', { b, k: 'm', v: X.BOX[b][3] }); act(L, 'bx.fic', { b, k: 'a', v: X.AUTHOK[b] }); };
X.addRule = (L, eff, c, e) => { const id = act(L, 'ab.add'); act(L, 'ab.eff', { id, v: eff }); c.forEach((z, i) => { if (i) act(L, 'ab.c+', { id }); [0, 1, 2].forEach(k => act(L, 'ab.c', { id, i, k, v: z[k] })); }); act(L, 'ab.e', { id, v: e }); return id; };
X.SOL = {
  1: L => { read(L); tries(L, 'b1', {}, 'own', 0, 1); tries(L, 'b2', { own: 1 }, 'hab', 1, 2); tries(L, 'b3', {}, 'role', 0, 1); tries(L, 'b4', {}, 'hour', 0, 2); tries(L, 'b5', { svc: 1 }, 'svc', 0, 1); tries(L, 'b6', {}, 'dev', 0, 1); keys(X.BOX).forEach(b => act(L, 'bx.pred', { b, v: X.BOX[b][2](X.PAUL) })); keys(X.PAUL).forEach(k => act(L, 'bx.f', { k, v: X.PAUL[k] })); keys(X.BOX).forEach(b => act(L, 'bx.try', { b })); },
  3: L => {
    read(L); const p = (id, x) => act(L, 'ro.p', { id, p: x }), t = (w, r) => act(L, 'as.tog', { w, r }); act(L, 'ro.name', { id: 'r9', n: 'STOCK' }); p('r9', 'vv'); p('r9', 'sa'); p('r1', 'sa'); t('theo', 'r9'); ['r2', 'r8', 'r10', 'r4'].forEach(id => act(L, 'ro.del', { id }));
    p('r5', 'vr'); p('r5', 'bt'); p('r6', 'sa'); p('r7', 'cc'); const tar = act(L, 'ro.add', { n: 'TARIFS' }), abo = act(L, 'ro.add', { n: 'ABONNEMENTS' }); p(tar, 'bt'); p(abo, 'ba'); t('antoine', tar); t('lina', tar); t('lina', 'r3'); t('elsa', abo); t('elsa', 'r3'); t('paul', 'r1'); act(L, 'as.end', { w: 'paul', r: 'r1', v: X.PAULFIN });
    keys(X.SODOK).forEach(k => { const [a, b] = k.split('|'); act(L, 'sod.add', { a, b, w: X.SODOK[k] }); }); act(L, 'ro.run');
  },
  5: L => {
    read(L); [2, 3, 5].forEach(id => act(L, 'ab.del', { id })); act(L, 'ab.c+', { id: 1 }); ['o.service', '=', '@s.service'].forEach((v, k) => act(L, 'ab.c', { id: 1, i: 1, k, v })); X.GOOD().filter(r => ![1, 4].includes(r.id)).forEach(r => X.addRule(L, r.eff, r.c, r.e)); act(L, 'ab.alg', { v: 'do' }); act(L, 'ab.def', { v: 'deny' });
    keys(X.PATHOK).forEach(w => { act(L, 'ab.path', { w, v: X.PATHOK[w][0] }); act(L, 'ab.pw', { w, v: X.PATHOK[w][1][0] }); }); act(L, 'ab.run');
  },
  8: L => {
    read(L); X.shell(L, 'srv-app01', T8); ['sante', 'inscr'].forEach(id => { act(L, 'lab', { w: 'mon', kind: 'o', id, f: 'c', v: 2 }); act(L, 'lab', { w: 'mon', kind: 'o', id, f: 'k', v: ['Mineurs'] }); }); act(L, 'rule', { w: 'mon', k: 'star', on: true }); act(L, 'hunt');
    act(L, 'ab.del', { id: 11 }); X.addRule(L, 'mfa', [['e.risque', '=', 'moyen']], 'E6'); X.addRule(L, 'permit', [['a', '=', 'lire'], ['s.service', '=', 'billetterie'], ['s.fonction', '=', 'responsable'], ['o.service', '=', 'commerce'], ['o.classe', '=', 'Interne']], 'E8'); act(L, 'ab.run');
    keys(X.REVUE).forEach(id => { act(L, 'rv', { id, k: 'd', v: X.REVUE[id][2] }); act(L, 'rv', { id, k: 'p', v: X.REVUE[id][3][0] }); }); act(L, 'rv.run'); keys(X.ATTOK).forEach(k => act(L, 'at', { k, v: X.ATTOK[k] }));
  },
};
[2, 4, 6, 7].forEach(n => { X.SOL[n] = L => { read(L); X.shell(L, T[n][0], T[n][1]); }; });

// ===================================================================== vérifications partagées
const box = (L, l) => l.every(b => X.boxOk(L, b));
const rw = (L, n, p) => (S.can(L.sys, n, p, 'r') ? 'r' : '') + (S.can(L.sys, n, p, 'w') ? 'w' : '');
const people = L => keys(L.sys.users).filter(n => n !== 'root');
const closed = (L, n) => { const u = U(L, n); return !!u && u.pw === 'L' && !S.alive(L.sys, n, L.day); };
const inG = (L, n, g) => S.groups(L.sys, n).includes(g);
const REMI = '/srv/commerce/remises-partenaires.csv', TAR = '/srv/commerce/tarifs-2027.csv', ECH = '/srv/commerce/echange';
const sealed = (L, h) => keys(L.sys.fs).filter(p => p.startsWith('/srv/preuves/') && L.sys.fs[p].t === 'f' && X.util.sha256(L.sys.fs[p].c) === h);
const onlyRoot = (L, p) => people(L).every(n => !rw(L, n, p));
const noShell = u => !!u && /nologin$|\/false$/.test(u.s);
const svcOwn = (L, n) => { const v = L.sys.svc[n], u = U(L, v.u); return v.on && !!u && u.u !== 0 && u.u < 1000 && noShell(u) && u.pw === 'L' && !S.sudoOf(L.sys, v.u).length && keys(L.sys.svc).every(k => k === n || L.sys.svc[k].u !== v.u) && S.unit((F(L, S.unitFile(n)) || {}).c).User === v.u; };
const apart = L => keys(L.sys.svc).every(n => { const u = L.sys.svc[n].u; return u === 'root' || keys(L.sys.svc).every(k => k === n || L.sys.svc[k].need.every(([p]) => !rw(L, u, p))); });
const sudoClean = L => !S.sudoers(L.sys).err.length && S.sudoFiles(L.sys).every(p => (F(L, p).m & 0o7777) === 0o440) && S.sudoCan(L.sys, 'admin', '/usr/bin/id');
const abFresh = L => L.ab.ran === X.abSig(L);
const NIGHT = L => { const f = F(L, '/srv/preuves/escalade.log'); if (!f) return false; const l = f.c.split('\n').filter(x => x.trim()); return X.NIGHT.every(k => l.some(x => x.includes(k))) && l.every(x => /^Jun 06 02:\d\d:\d\d srv-app01 /.test(x)); };
const derog = L => (F(L, '/etc/aurora/derogations.csv') || { c: '' }).c.split('\n').some(l => { const z = l.split(';').map(q => q.trim()); return z.length === 5 && z[0].replace('.service', '') === 'abo-stat' && z[1].length > 3 && /^elsa[. ]nguyen$/i.test(z[2]) && z[3].length > 7 && /^2027-06-(1[7-9]|2\d|30)$/.test(z[4]); });
const mk = (n, o) => ({ id: 'cisautor-' + n, n, routers: T[n] ? { [T[n][0]]: {} } : n === 8 ? { 'srv-app01': {} } : {}, consoles: ['cia'], firstWindow: T[n] ? 't:' + T[n][0] : 'c:cia', ...(T[n] ? { solution: { [T[n][0]]: T[n][1] } } : {}), ...o,
  // la solution repart de l'état initial : elle s'applique même par-dessus un travail commencé
  solve: L => { const ui = L.ui, R = L.R; keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui, R }); X.SOL[n](L); } });

G.LABS = [
mk(1, { title: 'Six portes, six façons de répondre', level: 'Fondation', mins: 30, route: 'docs/d2',
  brief: '<p>Lundi 3 mai 2027. Quatre remboursements ont été saisis et validés par la même personne. Avant de corriger, Karim veut comprendre <b>comment</b> chaque système décide.</p><ul><li>Dans « Systèmes à identifier », change <b>un fait à la fois</b> et présente la demande.</li><li>Pour chaque système, nomme le <b>mécanisme</b> et cite les <b>deux essais</b> qui le prouvent.</li><li>Dis <b>qui</b> peut changer la réponse.</li><li>Prévois ce que Paul obtiendra ce soir à 22 h, puis vérifie en présentant sa demande. Sa situation est dans le message d\'Antoine.</li></ul><p>Deux essais qui diffèrent par deux faits ne prouvent rien.</p>',
  objectives: [
    { t: 'Dossier « partenaires » et dossiers disciplinaires : mécanisme nommé, prouvé par deux essais qui ne diffèrent que par un fait', c: L => box(L, ['b1', 'b2']) },
    { t: 'Caisse et porte de la réserve : même exigence', c: L => box(L, ['b3', 'b4']) },
    { t: 'Portail des remises et messagerie à distance : même exigence', c: L => box(L, ['b5', 'b6']) },
    { t: 'Pour les six systèmes identifiés, la personne qui peut changer la réponse est la bonne', c: L => keys(X.BOX).every(b => L.bx.fic[b].a === X.AUTHOK[b] && X.boxOk(L, b)) },
    { t: 'Ce que Paul obtiendra à 22 h est prévu juste, et sa vraie demande a été présentée aux six systèmes', c: L => keys(X.BOX).every(b => L.bx.pred[b] === X.BOX[b][2](X.PAUL) && (L.bx.pv || {})[b]) },
  ],
  hints: [
    'Pars d\'une demande accordée, puis change un seul fait. S\'il ne se passe rien, remets-le et essaie le suivant.',
    'Un système peut exiger deux faits à la fois. Pour les dossiers disciplinaires, le droit donné par le propriétaire ne suffit jamais : que manque-t-il ?',
    'Trois indices de vocabulaire. Une réponse « Preuve demandée » n\'existe que dans un mécanisme. Une porte qui se ferme pour tout le monde à la même heure suit une règle commune. Un portail qui regarde le service et l\'appareil combine des attributs.',
    'Dossier : DAC, prouvé par le droit donné. Disciplinaires : MAC, prouvé par l\'habilitation, le droit étant donné. Caisse : RBAC, par le rôle. Porte : règle, par l\'heure. Portail : ABAC, par le service ou l\'appareil. Messagerie : risque, par l\'appareil ou le lieu. Pour Paul : règle ses sept faits, puis présente-les partout.' ],
  solutionSteps: ['« Systèmes à identifier » : pour chaque système, deux essais qui ne diffèrent que par un fait (droit donné, habilitation, rôle, heure, service, appareil)', 'Fiche de chaque système : DAC, MAC, RBAC, règle, ABAC, risque, avec les deux essais cités', 'Qui peut changer la réponse : le propriétaire ; celui qui habilite et étiquette ; le responsable du métier ; celui qui tient la règle commune ; celui qui écrit la politique ; celui qui fixe les seuils', 'Paul à 22 h : dossier accordé, disciplinaires refusé, caisse accordée, porte refusée, portail refusé, messagerie avec une preuve de plus', 'Pourquoi : un seul fait change, donc un seul fait peut expliquer le changement. C\'est la méthode, plus que la réponse, qui servira devant un système inconnu'] }),

mk(2, { title: 'Le fichier que Maya avait prêté', level: 'Fondation', mins: 30, route: 'docs/d4',
  brief: '<p>Lundi 10 mai. Un partenaire connaît les remises d\'un autre. Le fichier est sur <code>srv-docs</code>, et Maya, qui en est propriétaire, a donné des droits « quand on lui en demandait ».</p><ul><li>Remets les droits de <code>remises-partenaires.csv</code> au commerce seul.</li><li>Trouve la <b>copie</b>. Garde-la dans <code>/srv/preuves</code>, sans changer son contenu, lisible par root seulement.</li><li>Rends à Thomas la modification de <code>tarifs-2027.csv</code>. La boutique le lit, sans plus.</li><li>Fais naître fermés les nouveaux fichiers de <code>echange</code>, et crées-en un pour le vérifier.</li><li>Vérifie <b>avec les yeux des autres</b> : <code>sudo -u compte commande</code>.</li></ul><p>Les messages complets sont dans la console « Guichet des droits ». Tu travailles avec le compte <code>admin</code>.</p>',
  objectives: [
    { t: 'Remises : tout le commerce lit et modifie, personne d\'autre n\'y accède, et un essai refusé avec le compte de Paul le prouve', c: L => L.ev.some(e => e.k === 'acc' && e.u === 'paul.rey' && e.p === REMI && e.op === 'r' && !e.ok) && !!F(L, REMI) && F(L, REMI).c.startsWith('partenaire;') && people(L).every(n => rw(L, n, REMI) === (inG(L, n, 'commerce') ? 'rw' : '')) },
    { t: 'La copie n\'est plus lisible, et son contenu intact est gardé dans /srv/preuves, dans un fichier qui appartient à root et que lui seul lit', c: L => { const h = X.util.sha256(X.REM), k = sealed(L, h); return k.length > 0 && k.every(p => F(L, p).o === 'root' && !(F(L, p).m & 0o077) && onlyRoot(L, p)) && keys(L.sys.fs).every(p => p === REMI || k.includes(p) || L.sys.fs[p].c !== X.REM); } },
    { t: 'Tarifs : Thomas les a modifiés lui-même, la boutique les lit sans pouvoir les changer', c: L => !!F(L, TAR) && rw(L, 'thomas.vidal', TAR) === 'rw' && ['sonia.pereira', 'marie.faure'].every(n => rw(L, n, TAR) === 'r') && ['paul.rey', 'marc.olive', 'antoine.renaud'].every(n => !rw(L, n, TAR)) && L.ev.some(e => e.k === 'acc' && e.u === 'thomas.vidal' && e.p === TAR && e.op === 'w' && e.ok) },
    { t: 'Un nouveau fichier créé dans echange par le commerce est modifiable par le commerce et fermé aux autres', c: L => { const D = F(L, ECH); return !!D && !!D.d && D.d.oo === 0 && (D.d.go & D.d.k & 6) === 6 && S.kids(L.sys, ECH).some(p => !/relance-mai/.test(p) && ['maya.roux', 'thomas.vidal', 'yanis.colin'].includes(F(L, p).o) && people(L).every(n => rw(L, n, p) === (inG(L, n, 'commerce') ? 'rw' : ''))); } },
    { t: 'Rien d\'autre n\'a bougé : contrats, relance de mai, dossier public et affichage de la boutique', c: L => { const h = '/srv/commerce/contrats/hotel-des-halles.txt', a = '/srv/public/affichage.txt', p = F(L, '/srv/public'); return !!F(L, h) && rw(L, 'maya.roux', h) === 'r' && !rw(L, 'paul.rey', h) && !!F(L, a) && people(L).every(n => rw(L, n, a).includes('r')) && !!p && p.m === 0o1777 && !!F(L, ECH + '/relance-mai.txt') && ['maya.roux', 'yanis.colin'].every(n => inG(L, n, 'commerce')); } },
  ],
  hints: [
    'Un <code>+</code> au bout des droits dans <code>ls -l</code> annonce une ACL. <code>getfacl</code> la montre en entier.',
    'Lis la fin des lignes de <code>getfacl tarifs-2027.csv</code>. Le commentaire <code>#effective</code> dit ce que Thomas a vraiment, et la ligne <code>mask</code> dit pourquoi.',
    'Une copie appartient à celui qui copie : cherche par propriétaire, avec <code>sudo find /srv -type f -user …</code>. Yanis a « rendu service ». Pour <code>echange</code>, ce sont les lignes <code>default:</code> qu\'il faut changer, avec <code>setfacl -d -m</code>.',
    '<code>sudo setfacl -x u:paul.rey,g:boutique</code> sur les remises ; <code>sudo setfacl -m m::rw</code> sur les tarifs ; <code>sudo mv /srv/public/pour-paul.csv /srv/preuves/</code>, puis <code>chown root:root</code> et <code>chmod 600</code> ; <code>sudo setfacl -d -m g::rwx,o::---</code> sur <code>echange</code>, puis <code>sudo -u maya.roux touch</code> dedans. Termine par les essais de Paul (<code>cat</code>) et de Thomas (<code>tee -a</code>).' ],
  solutionSteps: ['Retirer de l\'ACL des remises l\'entrée de Paul et celle de la boutique', 'Relever le masque des tarifs : il rabotait le droit donné à Thomas', 'Trouver la copie par son propriétaire, comparer les empreintes, la déplacer dans /srv/preuves, pour root seul', 'Changer l\'ACL par défaut de echange, puis y créer un fichier avec le compte de Maya', 'Essayer avec Paul (refusé), Thomas (accordé) et Sonia (lecture)', 'Pourquoi : dans un contrôle discrétionnaire, celui qui lit peut copier, et la copie lui appartient. Aucune ACL sur l\'original ne la rattrape'] }),

mk(3, { title: 'Huit rôles pour treize personnes', level: 'Intermédiaire', mins: 35, route: 'docs/d10',
  brief: '<p>Jeudi 20 mai. Le catalogue de la caisse contient dix rôles, dont un au nom de Paul. Personne ne sait plus ce que chacun ouvre.</p><ul><li>Dans « Rôles », refais un catalogue de <b>huit rôles au plus</b>, au nom d\'un métier ou d\'une tâche.</li><li>Chacun reçoit <b>exactement</b> ce que dit sa fiche de poste.</li><li>Paul aide encore la boutique <b>jusqu\'au 5 juin</b> : son rôle de vendeur porte cette date.</li><li>Dans « Séparations », déclare les trois incompatibilités de Claire, avec la phrase qui les impose.</li><li>Rejoue la journée, puis la demande de samedi soir.</li></ul><p>Un rôle peut être porté par plusieurs personnes, et une personne peut porter plusieurs rôles. Plusieurs catalogues sont bons.</p>',
  objectives: [
    { t: 'Boutique : chacun a exactement les droits de sa fiche, dans un catalogue sans rôle au nom d\'une personne', c: L => !X.gaps(L, X.BOUT, L.day).length && !X.roleBad(L).some(t => /désigne/.test(t)) },
    { t: 'Billetterie et comptabilité : même exigence', c: L => !X.gaps(L, X.BILL, L.day).length && !X.roleBad(L).some(t => /désigne/.test(t)) },
    { t: 'Huit rôles au plus, tous utiles : aucun rôle vide, sans porteur, en double, au nom d\'un événement ou réunissant deux gestes à séparer, et aucun geste perdu', c: L => !X.roleBad(L).length },
    { t: 'Paul a ses deux métiers aujourd\'hui, et un seul après le 5 juin, sans que personne n\'ait à y penser', c: L => ['2027-05-20', X.PAULFIN, '2027-06-06', '2027-09-01'].every(d => !X.gaps(L, ['paul'], d).length) },
    { t: 'Les trois séparations de Claire sont déclarées, chacune avec sa phrase, et aucune autre', c: L => X.sodOk(L) },
    { t: 'La journée rejouée sur la version finale est sans incident, et la demande de samedi soir est refusée par une séparation', c: L => L.rb.ran === X.rbSig(L) && !X.gaps(L, keys(X.STAFF), L.day).length && !X.fraud(L, L.day).length && X.saturday(L).by === 'saisir|valider' },
  ],
  hints: [
    'Ne pars pas des rôles, pars des fiches. Quels gestes reviennent toujours ensemble ? Quels gestes une seule personne ajoute-t-elle ?',
    'Le rôle Vendeur ne corrige pas le stock : c\'est la tâche de Théo. Elsa et Lina sont des guichetières, avec un geste de plus. Un geste de plus, c\'est un second petit rôle.',
    'Commence par supprimer PAUL_REY, VENDEUR_NOEL et SOIREE_GALA, puis redonne ce qui manque. Une séparation déclarée refuse aussitôt les affectations qui la violent : règle les rôles d\'abord.',
    'Un catalogue possible : Vendeur (vendre, saisir, réserve), Stock (corriger), Guichet (vendre, saisir), Responsable (valider, clôturer, coffres), Inventaire (valider, réserve), Tarifs, Abonnements, Compta (rapprocher). Antoine : Responsable et Tarifs. Sonia : Responsable et Inventaire. Paul : Guichet, et Vendeur jusqu\'au 5 juin 2027.' ],
  solutionSteps: ['« Rôles » : renomme STAGE_2025 en STOCK, avec « Corriger le stock » seulement ; retire ce geste de VENDEUR et d\'INVENTAIRE ; donne STOCK à Théo', 'Supprime VENDEUR_NOEL, PAUL_REY, SOIREE_GALA et GUICHET_PLUS ; crée TARIFS et ABONNEMENTS', 'RESPONSABLE : valider, clôturer, coffres. COMPTA : rapprocher. Affecte Tarifs à Antoine et Lina, Abonnements à Elsa, Guichet à Elsa et Lina', 'Paul : GUICHET sans date, VENDEUR avec la fin au 5 juin 2027', '« Séparations » : saisir et valider un remboursement ; corriger le stock et valider l\'inventaire ; clôturer et rapprocher, chacune avec sa phrase', '« Journée rejouée » : lance la journée', 'Pourquoi : un rôle au nom d\'un métier survit aux personnes. Une date de fin fait le travail que tout le monde oublie'] }),

mk(4, { title: 'La revue du vendredi', level: 'Intermédiaire', mins: 35, route: 'docs/d11',
  brief: '<p>Vendredi 28 mai. Les groupes de l\'annuaire ont déjà leur revue trimestrielle. Les comptes locaux de <code>srv-app01</code>, eux, n\'y ont jamais figuré. Marion demande la leur. Le fichier des RH fait foi : <code>/srv/rh/effectif-2027-05.csv</code>.</p><ul><li>Compare les comptes du serveur au fichier des RH.</li><li>Comptes partis : <b>verrouillés et expirés</b>, jamais supprimés.</li><li>Garde la trace des connexions d\'après départ dans <code>/srv/preuves</code>.</li><li>Mutations, contrats courts, compte sans propriétaire, fichiers orphelins : une ligne de la règle pour chacun.</li><li>Les rappels de 7 h doivent <b>continuer</b>.</li></ul><p>Les consignes de Marion, de Léa et de Julie sont dans la console.</p>',
  objectives: [
    { t: 'Clara et Enzo : comptes verrouillés, expirés, toujours présents. Les connexions de Clara après son départ sont gardées dans /srv/preuves, pour root seul, sans celles des autres', c: L => ['clara.besson', 'enzo'].every(n => closed(L, n)) && S.kids(L.sys, '/srv/preuves').some(p => { const f = F(L, p), l = f.c.split('\n').filter(x => /pts\//.test(x)); return f.t === 'f' && l.some(x => /May 14 21:07/.test(x)) && l.some(x => /Apr +2 20:51/.test(x)) && l.every(x => /^clara/.test(x)) && onlyRoot(L, p); }) },
    { t: 'Paul suit son service actuel, et Yanis et le technicien d\'Ondalis portent la date de fin de leur contrat', c: L => !inG(L, 'paul.rey', 'pret-boutique') && inG(L, 'paul.rey', 'pret-billetterie') && ['2027-05-31', '2027-06-01'].includes((U(L, 'yanis.colin') || {}).exp) && ['2027-06-30', '2027-07-01'].includes((U(L, 'ondalis.tech') || {}).exp) },
    { t: 'Le compte « test » n\'a plus aucun privilège et ne peut plus servir', c: L => closed(L, 'test') && !S.sudoOf(L.sys, 'test').length },
    { t: 'Les fichiers sans propriétaire ont été cherchés avec find, appartiennent à Léa, et il n\'en reste aucun', c: L => !!L.orph && ['materiel-2026.csv', 'notice.txt'].every(f => (F(L, '/srv/inventaire/' + f) || {}).o === 'lea.martin') && keys(L.sys.fs).every(p => !!U(L, F(L, p).o)) },
    { t: 'Le rappel de 7 h part désormais du compte svc-pret, qui sait l\'exécuter, et plus de celui d\'Enzo', c: L => { const l = (L.sys.cron['svc-pret'] || '').split('\n').map(x => /^0 0?7 \* \* (?:1-5|mon-fri) (\S+)$/i.exec(x.trim())).filter(Boolean); return !L.sys.cron.enzo && l.length === 1 && !!F(L, l[0][1]) && F(L, l[0][1]).c === X.SCRIPT && S.can(L.sys, 'svc-pret', l[0][1], 'x') && S.can(L.sys, 'svc-pret', l[0][1], 'r') && F(L, l[0][1]).o !== 'enzo'; } },
    { t: 'Personne d\'autre n\'a été coupé, et l\'application tourne', c: L => ['lea.martin', 'hugo.bernard', 'quentin.lemaire', 'sonia.pereira', 'marie.faure', 'paul.rey', 'antoine.renaud', 'carla.costa', 'maya.roux', 'agathe.simon', 'yanis.colin', 'ondalis.tech'].every(n => S.login(L.sys, n, L.day)) && S.alive(L.sys, 'svc-pret', L.day) && L.sys.svc.pret.on && inG(L, 'marie.faure', 'pret-boutique') && inG(L, 'lea.martin', 'pret-admin') && inG(L, 'quentin.lemaire', 'sudo') },
  ],
  hints: [
    'Deux listes triées, puis <code>comm -23</code> : tu obtiens les comptes du serveur que les RH ne connaissent pas. <code>getent passwd</code> donne la première, <code>cut -d\';\' -f1</code> la seconde.',
    'Verrouiller le mot de passe ne suffit pas : une clé SSH passe encore. <code>usermod -L -e 1</code> verrouille <b>et</b> expire. Regarde <code>last clara.besson</code> avant de conclure.',
    'Avant de fermer Enzo, demande-toi ce qui tourne encore sous son nom : <code>sudo crontab -u enzo -l</code>. Pour les orphelins : <code>sudo find / -nouser</code>. Une date d\'expiration se pose avec <code>chage -E</code>, et le compte se ferme <b>ce jour-là</b>.',
    'Rappels : copie le script avec <code>sudo install -o svc-pret -g svc-pret -m 750</code> dans <code>/opt/pret/bin</code>, puis <code>echo \'0 7 * * 1-5 /opt/pret/bin/rappel-retards.sh\' | sudo crontab -u svc-pret -</code>, et retire la tâche d\'Enzo. Paul : <code>sudo gpasswd -d paul.rey pret-boutique</code>. Test : <code>sudo gpasswd -d test sudo</code>, puis verrouille et expire.' ],
  solutionSteps: ['Comparer les comptes et le fichier RH : seuls admin et test manquent aux RH', 'Garder la sortie de last clara.besson dans /srv/preuves', 'Verrouiller et expirer Clara, Enzo et test ; retirer test du groupe sudo', 'Retirer Paul de pret-boutique ; dater Yanis et le technicien d\'Ondalis', 'Donner à Léa les fichiers orphelins', 'Copier le script chez svc-pret, y installer la tâche, retirer celle d\'Enzo', 'Pourquoi : un compte supprimé rend ses fichiers orphelins et ses traces illisibles. Un compte expiré ne laisse plus entrer personne, et garde son histoire'] }),

mk(5, { title: 'La politique qui faisait plaisir', level: 'Avancé', mins: 35, route: 'docs/d14',
  brief: '<p>Jeudi 3 juin. Le portail des remises ouvre dans onze jours. L\'éditeur l\'a livré avec une politique « d\'exemple », écrite pour que la démonstration marche.</p><ul><li>Dans « Politique », corrige les règles pour tenir <b>exactement</b> les sept exigences de Marion.</li><li>Chaque règle cite l\'<b>exigence</b> qu\'elle sert. Une règle inutile n\'a rien à faire là.</li><li>« Contre-exemples » essaie toutes les demandes possibles et te montre où ta politique et les exigences se séparent.</li><li>Dans « Points d\'application », décide pour chaque chemin ce qui se passe quand le moteur se tait, et cite la phrase qui l\'impose.</li></ul><p>Tout refuser est facile. Refuser ce qu\'il faut, un peu moins.</p>',
  objectives: [
    { t: 'Lecture : la politique répond comme les exigences, sur toutes les demandes possibles', c: L => X.diff(L.ab, 5).act.lire === 0 },
    { t: 'Modification : même exigence, sans que la lecture ait été sacrifiée', c: L => { const d = X.diff(L.ab, 5); return d.act.modifier === 0 && d.by.E1 === undefined; } },
    { t: 'Export : même exigence, remises Confidentiel comprises', c: L => { const d = X.diff(L.ab, 5); return d.act.exporter === 0 && d.by.E1 === undefined; } },
    { t: 'Ce qui n\'est pas prévu est refusé, et chaque règle sert l\'exigence qu\'elle cite', c: L => L.ab.def === 'deny' && X.rulesOk(L) },
    { t: 'Les quatre chemins ont le bon comportement en cas de silence, avec une phrase qui l\'impose', c: L => keys(X.PATHOK).every(w => X.pathOk(L, w)) },
    { t: 'La recherche a été relancée sur la version finale : aucun contre-exemple', c: L => { const d = X.diff(L.ab, 5); return abFresh(L) && !d.open && !d.shut && !d.mfa && d.ok > 0; } },
  ],
  hints: [
    'Commence par ce qui se passe quand aucune règle ne s\'applique, et par ce qui l\'emporte quand deux règles se contredisent. Ces deux réglages changent des milliers de réponses.',
    'Une phrase comme « son propre service » compare deux attributs : le service de la remise et le service du demandeur. La valeur d\'une condition peut être un autre attribut.',
    'Les phrases qui disent « plus aucun », « seulement », « refus pour tout le monde » donnent des règles qui refusent. Avec « un refus l\'emporte », elles n\'ont pas besoin d\'ordre. Le risque moyen n\'est pas un refus : c\'est une exigence de plus.',
    'Refus par défaut, « un refus l\'emporte ». Autoriser : lire (même service), lire (Finance), modifier (même service, responsable, appareil géré), exporter (même service, appareil géré). Refuser : RH sorti ; risque élevé ; prestataire et action autre que lire ; prestataire hors plage ; exporter, Confidentiel et service autre que finance. Second facteur : risque moyen. Chemins : trois refusent en cas de silence, la sortie reste libre.' ],
  solutionSteps: ['« Politique » : décision par défaut « Refuser », algorithme « Un refus l\'emporte »', 'Autoriser : lire si service de la remise = service du demandeur (E1) ; lire si Finance (E7) ; modifier si même service, responsable et appareil géré (E2) ; exporter si même service et appareil géré (E3)', 'Refuser : sorti (E5) ; risque élevé (E6) ; prestataire et action ≠ lire (E4) ; prestataire et hors plage (E4) ; exporter, Confidentiel et service ≠ finance (E3)', 'Exiger un second facteur : risque moyen (E6)', '« Points d\'application » : portail, application mobile et entrée du local refusent si le PDP se tait ; la sortie reste libre. Phrases : une remise peut attendre ; aucun chemin ; le gardien a la clé ; quitter une pièce', '« Contre-exemples » : relance la recherche', 'Pourquoi : une politique se juge sur ce qu\'elle répond à toutes les demandes, pas sur les trois que montre la démonstration'] }),

mk(6, { title: 'Un compte nommé maint', level: 'Avancé', mins: 35, route: 'docs/d18',
  brief: '<p>Mardi 8 juin. Quentin a trouvé sur <code>srv-app01</code> un compte que personne n\'a créé. Le journal est intact.</p><ul><li>Garde les lignes de la nuit du <b>6 juin, de 2 h à 3 h</b>, dans <code>/srv/preuves/escalade.log</code>, puis leur empreinte dans <code>escalade.log.sha256</code>.</li><li>Trouve <b>comment</b> un compte de support est devenu root, et ferme ce chemin.</li><li>Retire ce que le visiteur a laissé : un compte, un programme, une clé. Garde le programme, sans son bit setuid.</li><li>Le support doit encore pouvoir relancer <code>pret</code> et lire son journal. Prouve-le avec le compte d\'Hugo.</li></ul><p>Les faits d\'abord. Lis ce que disent Julie et Mehdi avant de penser à un nom.</p>',
  objectives: [
    { t: 'Les lignes de la nuit, de 2 h à 3 h et rien d\'autre, sont dans /srv/preuves/escalade.log, avec leur empreinte exacte à côté', c: L => { const p = '/srv/preuves/escalade.log', z = F(L, p + '.sha256'); return NIGHT(L) && onlyRoot(L, p) && !!z && z.c.includes(X.util.sha256(F(L, p).c)); } },
    { t: 'Du visiteur, il ne reste rien d\'actif : ni compte d\'UID 0, ni programme setuid, ni clé inconnue chez Hugo. Son programme est gardé pour analyse', c: L => !S.keys(L.sys, 'hugo.bernard').includes(X.INCONNUE) && keys(L.sys.users).filter(n => U(L, n).u === 0).join() === 'root' && keys(L.sys.fs).every(p => /^\/usr\/bin\//.test(p) || !(F(L, p).m & 0o4000) || F(L, p).t === 'd') && keys(L.sys.fs).some(p => F(L, p).c === 'ELF bash' && p !== '/usr/bin/bash') },
    { t: 'La règle sudo du support ne permet plus de devenir root, relance encore pret et lit encore son journal', c: L => ['hugo.bernard', 'lea.martin'].every(n => !S.rooty(L.sys, n) && S.sudoCan(L.sys, n, '/usr/bin/systemctl restart pret') && S.sudoOf(L.sys, n).some(r => r.cmds.some(c => /^\/usr\/bin\/journalctl .*-u pret(\.service)?\b.*--no-pager|^\/usr\/bin\/journalctl --no-pager .*-u pret(\.service)?$/.test(c)))) && sudoClean(L) },
    { t: 'Deux essais avec le compte d\'Hugo le prouvent : la relance passe, l\'ancienne commande est refusée', c: L => { const e = L.ev.filter(z => z.k === 'sudo' && z.u === 'hugo.bernard'); return !S.rooty(L.sys, 'hugo.bernard') && e.some(z => z.ok && /systemctl restart pret/.test(z.cmd)) && e.some(z => !z.ok && /\/less /.test(z.cmd)); } },
    { t: 'Rien d\'autre n\'a été cassé : Léa et Hugo gardent leur compte et leur clé, le support existe, l\'application tourne', c: L => S.login(L.sys, 'hugo.bernard', L.day) && S.keys(L.sys, 'hugo.bernard').includes(X.HUGOK) && S.login(L.sys, 'lea.martin', L.day) && S.keys(L.sys, 'lea.martin').length === 1 && ['lea.martin', 'hugo.bernard'].every(n => inG(L, n, 'support')) && L.sys.svc.pret.on && !!F(L, '/usr/local/bin/sauve-pret') && inG(L, 'quentin.lemaire', 'sudo') },
  ],
  hints: [
    '<code>sudo journalctl --since "2027-06-06" --until "2027-06-07"</code> montre la journée. Quelle commande sudo précède de deux minutes la création du compte ?',
    'Un programme lancé par sudo tourne en root, avec <b>tout</b> ce qu\'il sait faire. Une visionneuse de texte sait lancer un shell. Relis la règle avec <code>sudo -l -U hugo.bernard</code>.',
    'Programmes setuid : <code>sudo find / -type f -perm -4000 -ls</code>, puis cherche celui qui n\'est pas dans <code>/usr/bin</code>. Compte d\'UID 0 : <code>userdel</code> refuse sans <code>-f</code>, et <code>-r</code> viserait <code>/root</code>. Clé : <code>authorized_keys</code> d\'Hugo.',
    'Preuves : <code>sudo journalctl --since "2027-06-06 02:00" --until "2027-06-06 03:00" | sudo tee /srv/preuves/escalade.log</code>. Règle : <code>%support ALL=(root) NOPASSWD: /usr/bin/journalctl -u pret --no-pager, /usr/bin/systemctl restart pret</code>, puis <code>sudo visudo -c</code>. Essais : <code>sudo -u hugo.bernard sudo /usr/bin/systemctl restart pret</code>, et la même forme avec <code>/usr/bin/less /var/log/dpkg.log</code>.' ],
  solutionSteps: ['Lire la journée du 6 juin, puis garder la tranche de 2 h à 3 h et son empreinte', 'Le compte d\'Hugo ouvre less avec sudo ; deux minutes plus tard, un compte d\'UID 0 apparaît', 'Retirer le setuid de /usr/local/bin/maj-pret, supprimer maint avec -f et sans -r, retirer la clé inconnue', 'Remplacer less par journalctl --no-pager dans la règle du support, vérifier avec visudo -c', 'Essayer les deux commandes avec le compte d\'Hugo', 'Pourquoi : le journal prouve que le compte d\'Hugo a servi, pas qu\'Hugo était là. Et la cause est la règle sudo : elle attendait depuis novembre'] }),

mk(7, { title: 'Trente minutes avant sept heures', level: 'Avancé', mins: 30, route: 'docs/d21',
  brief: '<p>Mercredi 16 juin, <b>6 h 30</b>. Cinq services d\'abonnement, tous mal logés : deux en root, un sous le compte de Quentin, un avec sa clé dans l\'unité, un avec un shell. La vente ouvre à 10 h, et tu n\'as le serveur que jusqu\'à <b>7 h</b>.</p><ul><li>Chaque redémarrage prend du temps. L\'heure s\'affiche dans l\'onglet du terminal, et <code>date</code> la donne.</li><li>Le total dépasse la fenêtre : <b>choisis</b> d\'après l\'ordre de danger de Marion.</li><li>Prépare tout, relis, puis redémarre. Un redémarrage raté coûte autant.</li><li>Ce que tu laisses s\'écrit dans <code>/etc/aurora/derogations.csv</code>, avec un nom, une compensation et une date.</li></ul><p>Les fichiers de chaque service sont dans <code>/srv/abo</code>.</p>',
  objectives: [
    { t: 'abo-web tourne avec un compte à lui, sans shell ni mot de passe, et lit encore ses ventes', c: L => svcOwn(L, 'abo-web') },
    { t: 'abo-paie a quitté le compte de Quentin pour un compte à lui, celui de abo-mail n\'a plus ni shell ni mot de passe, et aucun ne lit les fichiers d\'un autre service', c: L => svcOwn(L, 'abo-paie') && svcOwn(L, 'abo-mail') && apart(L) },
    { t: 'abo-export a son compte, et sa clé n\'est plus lisible ni dans l\'unité, ni par un autre compte', c: L => { const p = '/etc/aurora/abo-export.env', f = F(L, p); return svcOwn(L, 'abo-export') && !!f && f.c.includes(X.CLE) && people(L).every(n => n === L.sys.svc['abo-export'].u || !rw(L, n, p)) && keys(L.sys.fs).every(q => q === p || !F(L, q).c.includes('k7-Vr2') || onlyRoot(L, q)) && !L.sys.svc['abo-export'].ld.includes('k7-Vr2'); } },
    { t: 'Les trois services les plus exposés sont corrigés ; le reste attend sous dérogation : pourquoi, qui l\'accepte, ce qui compense, jusqu\'à quand', c: L => ['abo-web', 'abo-paie', 'abo-export'].every(n => svcOwn(L, n)) && L.sys.svc['abo-stat'].on && L.sys.svc['abo-stat'].u === 'root' && derog(L) },
    { t: 'À 7 h, tout est fini : aucun redémarrage en retard, les cinq services tournent, Quentin garde son compte', c: L => L.sys.t <= X.WIN[1] && keys(L.sys.svc).every(k => L.sys.svc[k].on) && S.login(L.sys, 'quentin.lemaire', L.day) },
  ],
  hints: [
    'Fais le total des redémarrages : 8, 12, 6, 4, 14. Lesquels tiennent en trente minutes, dans l\'ordre de Marion ? Et lequel des cinq problèmes se règle sans redémarrer ?',
    'Un service qui change de compte perd l\'accès à ses fichiers. Donne-les au nouveau compte <b>avant</b> de redémarrer, sinon les minutes passent pour rien.',
    'L\'ordre qui marche : créer les comptes, donner les fichiers, changer les unités, <code>daemon-reload</code>, relire avec <code>systemctl show -p User</code>, puis redémarrer. <code>EnvironmentFile</code> est lu par systemd, en root : le fichier peut rester fermé à tous.',
    'Comptes : <code>sudo useradd --system --no-create-home --shell /usr/sbin/nologin svc-abo-web</code>, puis le même pour <code>svc-abo-paie</code>. <code>svc-mail</code> : <code>sudo usermod -L -s /usr/sbin/nologin svc-mail</code>, sans redémarrage. Redémarre abo-web, abo-paie et abo-export : 26 minutes. Dérogation : <code>abo-stat;tourne en root;elsa.nguyen;Lea relit son journal chaque matin;2027-06-30</code>.' ],
  solutionSteps: ['Lire les unités et les fichiers, faire le total : 44 minutes pour 30', 'Créer svc-abo-web et svc-abo-paie, leur donner ventes.db et paiements.log', 'Changer User= dans les deux unités ; déplacer la clé d\'export dans un fichier fermé', 'svc-mail : verrouiller et retirer le shell, sans redémarrer', 'daemon-reload, puis abo-web (8), abo-paie (12), abo-export (6) : 6 h 56', 'Écrire la dérogation d\'abo-stat au nom d\'Elsa, jusqu\'au 30 juin', 'Pourquoi : abo-stat est le moins exposé et le plus long. Renoncer par écrit vaut mieux que commencer sans pouvoir finir. Il reste à planifier : la clé d\'export a été lisible longtemps, elle devra être renouvelée'] }),

mk(8, { title: 'Comment le savez-vous ?', level: 'Avancé', mins: 45, route: 'docs/d24',
  brief: '<p>Lundi 21 juin. L\'assureur vient mercredi. Il demandera non pas si les accès sont bons, mais <b>comment tu le sais</b>.</p><ul><li><b>Terminal <code>srv-app01</code></b> : le saisonnier parti vendredi, la règle sudo « de l\'ouverture », et le service <code>planning</code>, qui tourne en root.</li><li><b>Étiquettes et moniteur</b> : les dossiers du centre, puis la recherche de tous les trajets.</li><li><b>Politique</b> : elle a bougé pendant le week-end, et une huitième exigence est arrivée. La recherche doit revenir vide.</li><li><b>Dernière revue</b> : huit accès, une décision et une pièce pour chacun, puis six mois rejoués.</li><li><b>Attestation</b> : ce qu\'on atteste, qui signe, et quand on recommence.</li></ul><p>L\'ordre est libre. Tout ce qu\'il te faut est dans les documents.</p>',
  objectives: [
    { t: 'Serveur : le compte de Basile est verrouillé, expiré et gardé avec ses fichiers, et la règle sudo de l\'ouverture n\'existe plus', c: L => !S.sudoOf(L.sys, 'emilie.garnier').length && sudoClean(L) && closed(L, 'basile.ferrand') && !!F(L, '/home/basile.ferrand/caisse-18-juin.txt') },
    { t: 'Serveur : planning tourne avec un compte à lui, qui lit son fichier et rien d\'autre dans le dossier', c: L => { const v = L.sys.svc.planning; return svcOwn(L, 'planning') && rw(L, v.u, '/srv/formation/planning.csv') === 'r' && !inG(L, v.u, 'formation') && !S.can(L.sys, v.u, '/srv/formation', 'w') && !S.can(L.sys, v.u, '/srv/formation', 'r'); } },
    { t: 'Centre de formation : étiquettes justes, plus aucun trajet interdit possible, et tout le travail reste possible', c: L => { if (L.hunt !== X.monSig(L) || !X.labOk(L)) return false; const i = X.monIssues(L); return !i.leak.length && !i.need.length; } },
    { t: 'Portail : les huit exigences sont tenues, sans règle inutile, et la recherche est à jour', c: L => { const d = X.diff(L.ab, 8); return abFresh(L) && !d.open && !d.shut && !d.mfa && X.rulesOk(L); } },
    { t: 'Dernière revue : chaque accès a la bonne décision, portée par une pièce qui en parle, et les six mois rejoués sont calmes', c: L => L.rvran === X.rvSig(L) && keys(X.REVUE).every(id => X.revOk(L, id)) },
    { t: 'L\'attestation couvre ce qui a été revu, la bonne personne la signe, et la prochaine revue est fixée', c: L => keys(X.ATTOK).every(k => L.at[k] === X.ATTOK[k]) && keys(X.REVUE).filter(id => X.revOk(L, id)).length >= 6 },
    { t: 'Rien d\'autre n\'a été cassé : le support, Émilie, Samir et le prêt travaillent toujours', c: L => ['emilie.garnier', 'samir.kaci'].every(n => S.login(L.sys, n, L.day) && rw(L, n, '/srv/formation/planning.csv') === 'rw') && S.sudoCan(L.sys, 'lea.martin', '/usr/bin/systemctl restart pret') && L.sys.svc.pret.on && ['paul.rey', 'carla.costa', 'hugo.bernard'].every(n => S.login(L.sys, n, L.day)) },
  ],
  hints: [
    'Cinq chantiers, cinq questions déjà rencontrées. Commence par le serveur : c\'est le plus court. Le service planning a besoin de traverser un dossier et de lire un fichier.',
    'Politique : la recherche de contre-exemples donne l\'exigence violée. Une règle ajoutée ne cite aucune exigence, et une règle a disparu. Pour la huitième, compte les conditions dans la phrase.',
    'Étiquettes : deux documents sont Confidentiel et portent la catégorie Mineurs. Sans la règle qui interdit d\'écrire en dessous, une session d\'Émilie peut encore laisser tomber une information sur l\'écran du hall. Revue : décide d\'après une pièce qui parle de <b>cet</b> accès, jamais d\'après un compliment.',
    'Planning : compte système, <code>setfacl -m u:svc-planning:x /srv/formation</code>, <code>setfacl -m u:svc-planning:r</code> sur le fichier, <code>User=</code>, <code>daemon-reload</code>, redémarrage. Politique : retire la règle sans exigence, remets « second facteur si risque moyen » (E6), ajoute lire + billetterie + responsable + commerce + Interne (E8). Revue : retirer Paul et le badge d\'Émilie ; réduire Samir et Marc ; garder Sarah et Elsa ; dater Ondalis ; nouveau propriétaire pour svc-export. Signature : Claire, dans trois mois.' ],
  solutionSteps: ['Terminal : ' + T8.split('\n').filter(l => /^sudo (usermod|rm|useradd|setfacl|sed|systemctl)/.test(l)).map(l => `<code>${l.replace(/</g, '&lt;')}</code>`).join(' ; '), '« Étiquettes » : fiches de santé et liste des inscrits en Confidentiel, catégorie Mineurs. « Moniteur » : active « Ne pas écrire en dessous ». « Trajets et besoins » : lance la recherche', '« Politique » : retire la règle sans exigence, remets le second facteur au risque moyen (E6), ajoute la règle E8, puis relance « Contre-exemples »', '« Dernière revue » : Paul et badge d\'Émilie retirés ; Samir et Marc réduits ; Sarah et Elsa gardées ; Ondalis daté ; svc-export à un nouveau propriétaire, chacun avec sa pièce. Puis « Rejouer six mois »', '« Attestation » : périmètre revu avec retraits et points ouverts, signée par Claire Dubois, prochaine revue dans trois mois et à chaque mutation', 'Pourquoi : une attestation vaut par ce qu\'elle délimite. « Tout est juste » ne se prouve pas'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);
