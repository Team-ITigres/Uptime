/* Uptime · Automatiser avec Ansible et Git (BTS SIO SISR) — les 8 missions, et l'état du dossier ~/accueil à chaque étape du récit.
   Un objectif lit l'état des serveurs, du dépôt ou de la forge : il ne regarde jamais la frappe. */
(function (G) {
'use strict';
const CD = G.BTA, A = CD.api, { FS } = CD, E = CD.engine, ALL = A.ALL, SITES = A.SITES;
const PA = 'poste-adm';

// ===================================================================== les fichiers du récit
const F = CD.F = {};
F.cfg = '[defaults]\ninventory = inventaire.ini\nremote_user = ansible\ninterpreter_python = auto_silent\n';
F.inv0 = '# Les serveurs d\'accueil d\'Aurora\n\n[labo]\ninfo-labo\n';
F.inv = F.inv0 + '\n[sites]\ninfo-siege\ninfo-boutique\ninfo-stade\ninfo-atelier\n';
F.inv8 = F.inv + 'info-gymnase\n';
F.motd = 'Serveur d\'accueil Aurora, réglé par Ansible.\nNe rien modifier à la main : le dossier de référence est infra/accueil.\n';
const SUP = 'Un souci ? Support au poste 4200';
const socle = motd => `---
- name: Régler le socle des serveurs d'accueil
  hosts: all
  become: true

  tasks:
    - name: Installer chrony et fail2ban
      ansible.builtin.apt:
        name:
          - chrony
          - fail2ban
        state: present
        update_cache: true

    - name: Démarrer chrony, maintenant et à chaque démarrage
      ansible.builtin.service:
        name: chrony
        state: started
        enabled: true

    - name: Démarrer fail2ban, maintenant et à chaque démarrage
      ansible.builtin.service:
        name: fail2ban
        state: started
        enabled: true

    - name: Poser le message de connexion
      ansible.builtin.copy:
        content: |
${motd.replace(/\n$/, '').split('\n').map(l => '          ' + l).join('\n')}
        dest: /etc/motd
        mode: "0644"
`;
F.socle2 = socle(F.motd); F.socle = socle(F.motd + SUP + '\n');
F.remi = `---
# Rémi : ajoute le numéro du support au message de connexion
- name: Ajouter le numéro du support
  hosts: all
  become: true

  tasks:
    - name: Écrire la ligne
      ansible.builtin.shell: echo "${SUP}" >> /etc/motd
`;
const V = CD.VARS = { 'info-labo': ['Labo', '08:00', '18:00', '01 99 00 79 10'], 'info-siege': ['Siège', '08:30', '18:00', '01 99 00 71 10'], 'info-boutique': ['Boutique', '10:00', '19:00', '01 99 00 72 10'], 'info-stade': ['Stade', '09:00', '19:00', '01 99 00 73 10'], 'info-atelier': ['Atelier', '09:00', '17:00', '01 99 00 74 10'], 'info-gymnase': ['Gymnase', '09:00', '22:00', '01 99 00 75 10'] };
F.page = (h, o = {}) => { const v = Object.assign([], V[h], o); return `<!DOCTYPE html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>Aurora - ${v[0]}</title></head>\n<body>\n<h1>Aurora - ${v[0]}</h1>\n<p>Ouvert de ${v[1]} à ${v[2]}</p>\n<p>Téléphone : ${v[3]}</p>\n</body>\n</html>\n`; };
F.hv = (h, o = {}) => { const v = Object.assign([], V[h], o); return `---\nnom_site: ${v[0]}\nouverture: "${v[1]}"\nfermeture: "${v[2]}"\ntelephone: "${v[3]}"\n`; };
F.tpl = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><title>Aurora - {{ nom_site }}</title></head>
<body>
<h1>Aurora - {{ nom_site }}</h1>
<p>Ouvert de {{ ouverture }} à {{ fermeture }}</p>
<p>Téléphone : {{ telephone }}</p>
{% if message is defined %}
<p>{{ message }}</p>
{% endif %}
</body>
</html>
`;
F.accueil4 = `---
- name: Publier les pages d'accueil
  hosts: all
  become: true

  tasks:
    - name: Installer nginx
      ansible.builtin.apt:
        name: nginx
        state: present

    - name: Copier la page du site
      ansible.builtin.copy:
        src: "pages/{{ inventory_hostname }}.html"
        dest: /var/www/html/index.html
        mode: "0644"
`;
const accueil = (conf, serial, post, start) => `---
- name: Publier les pages d'accueil
  hosts: all
  become: true
${serial ? '  serial: 1\n' : ''}
  tasks:
    - name: Installer nginx
      ansible.builtin.apt:
        name: nginx
        state: present
${start ? `
    - name: Démarrer nginx, maintenant et à chaque démarrage
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true
` : ''}
    - name: Fabriquer la page du site
      ansible.builtin.template:
        src: accueil.html.j2
        dest: /var/www/html/index.html
        mode: "0644"

    - name: Régler nginx
      ansible.builtin.copy:
        content: |
${conf.map(l => '          ' + l).join('\n')}
        dest: /etc/nginx/conf.d/aurora.conf
        mode: "0644"
      notify: Recharger nginx
${post ? `
  post_tasks:
    - name: Vérifier que la page répond
      ansible.builtin.uri:
        url: "http://{{ inventory_hostname }}/"
        status_code: 200
` : ''}
  handlers:
    - name: Recharger nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded
`;
F.accueil5 = accueil(['server_tokens off;']); F.accueilHugo = accueil(['server_tokens off;', 'add_headers X-Frame-Options SAMEORIGIN;']); F.accueil6 = accueil(['server_tokens off;'], true, true); F.accueil8 = accueil(['server_tokens off;'], true, true, true);
F.sup = `---
- name: Régler l'envoi vers la supervision
  hosts: all
  become: true

  tasks:
    - name: Créer le dossier de réglages
      ansible.builtin.file:
        path: /etc/aurora
        state: directory
        mode: "0755"

    - name: Poser le fichier de la sonde
      ansible.builtin.template:
        src: supervision.conf.j2
        dest: /etc/aurora/supervision.conf
        mode: "0600"
`;
F.supT = '# {{ ansible_managed }}\nserveur=supervision.aurora.local\njeton={{ jeton_supervision }}\n';
const J0 = CD.J0 = 'sonde-7Fq2-Zx91-bleu', J1 = CD.J1 = 'sonde-Lm48-Rt63-vert';
F.all0 = `---\nsupport: poste 4200\njeton_supervision: ${J0}\n`; F.all1 = '---\nsupport: poste 4200\n'; F.coffre = '---\njeton_supervision: ' + J1 + '\n';
const row = (h, o = {}) => { const v = Object.assign([], V[h], o); return `| ${h} | ${v[0]} | ${v[1]} - ${v[2]} |`; };
F.readme = (rows, more = '') => `# accueil\n\nLes pages affichées à l'entrée des sites d'Aurora, et le réglage de leurs serveurs.\n\n## Les serveurs\n\n| Serveur | Site | Ouverture |\n|---|---|---|\n${rows.join('\n')}\n${more}`;
F.row = row;
const R4 = o => F.readme([row('info-siege'), row('info-boutique'), row('info-stade', o), row('info-atelier')]);
const old = { 1: '10:00', 2: '18:00' }; // le stade avant le ticket de Sylvie
F.use = `
## Lancer

Depuis poste-adm, dans ce dossier :

- \`ansible-playbook socle.yml\` : le réglage commun à tous les serveurs
- \`ansible-playbook accueil.yml\` : la page d'accueil de chaque site

Toujours commencer par le labo : \`--limit labo\`.

## Vérifier

- \`ansible-playbook accueil.yml\` une seconde fois : \`changed=0\` partout
- \`curl http://info-stade\` affiche la page du stade

## Demander de l'aide

Quentin, ou le support au poste 4200.
`;
F.proc = `# Changer les horaires d'un site

1. Mettre à jour son dossier : \`git switch main\`, puis \`git pull\`.
2. Créer une branche : \`git switch -c horaires-nom-du-site\`.
3. Modifier \`host_vars/info-nom.yml\`. Garder les guillemets autour des heures.
4. Essayer au labo : \`ansible-playbook accueil.yml --limit labo\`.
5. Faire un commit, l'envoyer, ouvrir une requête de fusion.
6. Une fois la requête fusionnée : \`git switch main\`, \`git pull\`, puis \`ansible-playbook accueil.yml\`.

Contrôle : \`curl http://info-nom\` affiche les nouveaux horaires.

Retour arrière : \`git revert\` sur le commit, puis reprendre à l'étape 5.
`;
F.user = `# Demander un changement sur la page d'accueil

Cette page est pour les responsables de site.

1. Écrivez au support, poste 4200, au moins un jour ouvré avant.
2. Donnez le nom du site, les nouveaux horaires, et la date de début.
3. Vous recevez une réponse quand c'est fait.
4. Regardez l'écran de votre accueil : l'horaire doit être le bon.

Une erreur sur l'écran ? Appelez le support, elle se corrige en quelques minutes.
`;
F.open = `# Ouvrir un nouveau site

1. Ajouter le serveur au groupe \`[sites]\` de \`inventaire.ini\`.
2. Créer \`host_vars/info-nom.yml\` avec le nom, les horaires et le téléphone.
3. Vérifier la connexion : \`ansible info-nom -m ping\`.
4. Lancer \`ansible-playbook socle.yml --limit info-nom\`, puis \`accueil.yml\` de la même façon.
5. Ajouter la ligne du site dans le tableau du README.

Contrôle : \`curl http://info-nom\` affiche le nom et les horaires du site.

Retour arrière : retirer le serveur de l'inventaire. Les autres sites ne sont pas touchés.
`;
F.ign = '*.retry\n.coffre*\n';

// ===================================================================== les étapes du récit
const hand = L => { // ce que Rémi a installé à la main, serveur par serveur
  CD.site(L, 'info-siege', F.page('info-siege')); CD.site(L, 'info-boutique', F.page('info-boutique', { 3: '01 99 00 70 02' })); CD.site(L, 'info-stade', F.page('info-stade', { 1: '09:00', 2: '20:00' }).replace('à 20:00', 'à 20:00 (été)')); CD.site(L, 'info-atelier', F.page('info-atelier', { 2: '18:00' }));
  for (const h of ['info-siege', 'info-boutique']) CD.aptInstall(L.H[h], 'chrony');
};
const base = L => { hand(L); CD.writeRepo(L, { 'ansible.cfg': F.cfg, 'inventaire.ini': F.inv }); };
const play = (L, ...p) => { for (const x of p) { const r = CD.converge(L, x); if (r.code) throw Error('préparation : ' + x + '\n' + r.out); } };
// dépôt relié à la forge, avant la première requête de fusion de l'apprenant
const depot = L => {
  L.H['info-siege'].svc.chrony = undefined; delete L.H['info-siege'].svc.chrony; for (const h of ['info-siege', 'info-boutique']) delete L.H[h].pkgs.chrony; delete L.H['info-boutique'].svc.chrony;
  CD.hist(L, { 'ansible.cfg': F.cfg, 'inventaire.ini': F.inv, '.gitignore': '*.retry\n', 'socle.yml': F.socle2 }, 'Première version : inventaire et socle', 'alternant');
  CD.hist(L, { 'socle.yml': F.socle }, 'Réunit le message de connexion dans le socle', 'alternant');
  CD.hist(L, Object.assign({ 'accueil.yml': F.accueil4, 'README.md': R4(old) }, Object.fromEntries(ALL.map(h => [`pages/${h}.html`, h === 'info-stade' ? F.page(h, old) : h === 'info-boutique' ? F.page(h, { 3: '01 99 00 70 02' }) : F.page(h)]))), 'Ajoute les pages d\'accueil et leur playbook', 'quentin');
};
const mergeOf = (L, branch, files, title, desc, who) => { CD.peer(L, branch, files, title, who); const m = { iid: ++L.gl.seq.mr, title, desc, src: branch, tgt: 'main', state: 'opened', author: who, at: L.clock + CD.T0, updated: L.clock + CD.T0, approvals: ['quentin'], sha: L.gl.refs[branch], notes: [] }; L.gl.mrs.push(m); CD.mrMerge(L, m.iid, 'quentin'); return m; };
const pull = L => { const g = L.git; const t = CD.git.tree(L, L.gl.refs.main); for (const f of Object.keys(CD.worktree(L))) if (!(f in t) && !CD.ignored(L, f)) FS.rm(L.fs, CD.REPO + '/' + f); CD.writeRepo(L, t); g.refs.main = g.rt['origin/main'] = L.gl.refs.main; g.index = Object.assign({}, t); };
const apres4 = L => { depot(L); mergeOf(L, 'horaires-stade', { 'pages/info-stade.html': F.page('info-stade'), 'README.md': R4({}) }, 'Change les horaires du stade', 'Nouveaux horaires de printemps, demandés par Sylvie. Closes #21', 'alternant'); mergeOf(L, 'tel-boutique', { 'pages/info-boutique.html': F.page('info-boutique') }, 'Corrige le téléphone de la boutique', 'Le standard a changé de numéro.', 'hugo'); pull(L); };
const apres5 = L => { apres4(L); mergeOf(L, 'modele', Object.assign({ 'accueil.yml': F.accueil5, 'templates/accueil.html.j2': F.tpl }, Object.fromEntries(ALL.map(h => ['host_vars/' + h + '.yml', F.hv(h)])), Object.fromEntries(ALL.map(h => ['pages/' + h + '.html', null]))), 'Remplace les cinq pages par un modèle', 'Une seule page à entretenir ; les différences vont dans host_vars.', 'alternant'); pull(L); play(L, 'socle.yml', 'accueil.yml'); };
const apres6 = L => { apres5(L); mergeOf(L, 'vagues', { 'accueil.yml': F.accueil6 }, 'Déploie un serveur à la fois et vérifie la page', 'Un défaut s\'arrête au premier serveur.', 'alternant'); pull(L); };
CD.steps = { base, depot, apres4, apres5, apres6, hand, play, pull, mergeOf };

// ===================================================================== aides de rédaction
const w = (p, t) => `cat > ${p} <<'FIN'\n${t.replace(/\n$/, '')}\nFIN`;
const replay = sol => L => { const S = E.session(L, PA); for (const l of sol.split('\n')) E.exec(S, l); };
const reset = '<p class="bta-safe"><b>Tu ne peux rien casser.</b> « Réinitialiser », en haut, remet le poste et les serveurs à neuf autant de fois que tu veux.</p>';
const tools = L2 => `<p><b>Ta boîte à outils</b></p><ul>${L2.map(([c, d]) => `<li><code>${c}</code> : ${d}</li>`).join('')}</ul>`;
const lire = 'Pour lire la solution : <code>cat &gt; fichier &lt;&lt;\'FIN\'</code> écrit dans le fichier tout ce qui suit, jusqu\'au mot FIN. C\'est la même chose que de taper ces lignes dans <code>nano</code>, plus confortable pour toi.';
const lab = o => { o.routers = { [PA]: {} }; const sol = typeof o.solution === 'function' ? o.solution(E.createLab(o)) : o.solution; // une solution peut citer le numéro d'un commit du décor
  o.solution = { [PA]: sol }; o.firstWindow = o.firstWindow || 't:' + PA; o.solve = replay(sol); if (/<<'FIN'/.test(sol)) o.solutionSteps.push(lire); return o; };
const sha = (L, re) => (Object.entries(L.objs).find(([, o]) => re.test(o.msg) && o.parents.length < 2 && !/^Revert/.test(o.msg)) || ['HEAD'])[0].slice(0, 7);
const names = d => (Array.isArray(d) ? d : []).flatMap(p => [].concat(p.pre_tasks || [], p.tasks || [], p.post_tasks || []));
const mod = t => Object.keys(t).find(k => /^(ansible\.builtin\.)?(apt|service|systemd|copy|template|shell|command|uri|file|lineinfile)$/.test(k));
const uses = (d, m) => names(d).filter(t => (mod(t) || '').endsWith(m));
const pageOk = (L, h) => { const p = A.page(L, h), v = V[h]; return p.includes(`<h1>Aurora - ${v[0]}</h1>`) && p.includes(`de ${v[1]} à ${v[2]}`) && p.includes(v[3]); };
const caché = (L, h) => A.head(L, h).Server === 'nginx';
const steps = s => (String(s || '').match(/^\s*\d+[.)]\s+\S/gm) || []).length;
const laboFirst = (L, file) => { const r = A.runs(L, e => !e.check && e.file === file && e.code === 0), i = r.findIndex(e => Object.keys(e.stats).join() === 'info-labo'), j = r.findIndex(e => SITES.every(h => e.stats[h])); return i >= 0 && j > i; };
const noMark = s => !/^(<{7}|={7}|>{7})/m.test(s || '');

G.LABS = [
// ===================================================================== 1
lab({ id: 'btsauto-1', n: 1, title: 'Quatre serveurs au bout du fil', level: 'Fondation', mins: 20, day: 0,
  setup: L => { hand(L); CD.writeRepo(L, { 'ansible.cfg': F.cfg, 'inventaire.ini': F.inv0 }); },
  brief: `<p><b>Quentin</b> : « L'inventaire ne connaît que le labo. Ajoute les quatre sites, vérifie qu'Ansible les joint tous, puis dis-moi lesquels n'ont pas chrony, le service qui les met à l'heure. On regarde seulement : on ne change rien. »</p>
<ul><li>Dans <code>inventaire.ini</code>, ajoute un groupe <code>[sites]</code> avec <b>info-siege</b>, <b>info-boutique</b>, <b>info-stade</b> et <b>info-atelier</b>, un par ligne.</li><li>Affiche l'inventaire en arbre, puis fais répondre les cinq serveurs.</li><li>Demande aux sites si <code>chrony</code> tourne.</li><li>Écris le nom des serveurs sans chrony dans <code>releve.txt</code>.</li></ul>${tools([['nano inventaire.ini', 'ouvre le fichier. Ctrl O enregistre, Ctrl X quitte'], ['ansible-inventory --graph', 'dessine l\'inventaire'], ['ansible all -m ping', 'fait répondre tous les serveurs'], ['ansible sites -a "commande"', 'lance une commande sur tout le groupe']])}${reset}`,
  objectives: [
    { t: 'L\'inventaire contient le groupe sites, avec les quatre serveurs', c: L => A.group(L, 'sites').slice().sort().join() === SITES.slice().sort().join() },
    { t: 'Le labo est resté dans son groupe à lui', c: L => A.group(L, 'labo').join() === 'info-labo' && A.group(L, 'sites').length > 0 },
    { t: 'L\'inventaire a été affiché en arbre, avec les sites', c: L => A.group(L, 'sites').length === 4 && A.ev(L, 'inventory', e => e.graph && e.code === 0) },
    { t: 'Les cinq serveurs ont répondu au ping d\'Ansible', c: L => A.ev(L, 'adhoc', e => /ping$/.test(e.mod) && ALL.every(h => e.results.some(r => r.h === h && r.ok))) },
    { t: 'releve.txt nomme les deux serveurs sans chrony, et seulement eux', c: L => { const s = A.file(L, 'releve.txt') || ''; return /stade/.test(s) && /atelier/.test(s) && !/siege|boutique|labo/.test(s); } },
    { t: 'Aucun site n\'a été modifié', c: L => A.group(L, 'sites').length === 4 && !A.up(L, 'info-stade', 'chrony') && !A.up(L, 'info-atelier', 'chrony') && A.up(L, 'info-siege', 'chrony') },
  ],
  hints: ['Commence par lire les deux fichiers du dossier : <code>cat ansible.cfg</code>, puis <code>cat inventaire.ini</code>. Le groupe <code>[labo]</code> te montre la forme à suivre.', 'Ouvre <code>nano inventaire.ini</code>. Sous le labo, laisse une ligne vide, écris <code>[sites]</code>, puis un nom de serveur par ligne. Enregistre, puis tape <code>ansible-inventory --graph</code>.', 'Pour chrony : <code>ansible sites -a "systemctl is-active chrony"</code>. <b>active</b> veut dire qu\'il tourne. Un serveur en rouge avec <b>inactive</b> ne l\'a pas.', 'La dernière étape écrit une ligne dans un fichier : <code>echo "info-stade info-atelier" &gt; releve.txt</code>. Le signe <code>&gt;</code> envoie le texte dans le fichier.'],
  solutionSteps: ['Lire les deux fichiers, puis ajouter le groupe <code>[sites]</code> à la fin de l\'inventaire.', 'Vérifier l\'arbre, puis le ping des cinq serveurs.', 'Demander l\'état de chrony : deux serveurs répondent « inactive ».', 'Noter leurs noms dans <code>releve.txt</code>.'],
  solution: `cat ansible.cfg\ncat inventaire.ini\ncat >> inventaire.ini <<'FIN'\n\n[sites]\ninfo-siege\ninfo-boutique\ninfo-stade\ninfo-atelier\nFIN\nansible-inventory --graph\nansible all -m ping\nansible sites -a "systemctl is-active chrony"\necho "info-stade info-atelier" > releve.txt\ncat releve.txt` }),
// ===================================================================== 2
lab({ id: 'btsauto-2', n: 2, title: 'Le même socle partout', level: 'Fondation', mins: 35, day: 1, setup: base,
  brief: `<p><b>Quentin</b> : « Tous les serveurs d'accueil doivent être à l'heure et protégés contre les essais de mots de passe. Écris ça une fois, dans <code>socle.yml</code>, et applique-le. »</p>
<p>Le playbook vise <b>all</b>, avec les droits d'administrateur, et contient quatre tâches nommées :</p><ol><li>installer <code>chrony</code> et <code>fail2ban</code> ;</li><li>démarrer <code>chrony</code>, maintenant et à chaque démarrage ;</li><li>la même chose pour <code>fail2ban</code> ;</li><li>copier dans <code>/etc/motd</code> un message qui contient le mot <b>Aurora</b>.</li></ol><p>Essaie d'abord au <b>labo</b>. Puis applique partout, <b>deux fois</b> : la seconde ne doit rien changer.</p>${tools([['nano socle.yml', 'écris le playbook'], ['ansible-playbook socle.yml --syntax-check', 'relit la structure, sans rien lancer'], ['ansible-playbook socle.yml --limit labo', 'ne vise que le labo'], ['ansible-doc copy', 'la fiche d\'un module']])}${reset}`,
  objectives: [
    { t: 'socle.yml est un playbook valide : hosts all, become, et un nom sur chaque tâche', c: L => { const d = A.yaml(L, 'socle.yml'); return Array.isArray(d) && d[0] && d[0].hosts === 'all' && d[0].become === true && names(d).length >= 3 && names(d).every(t => t.name); } },
    { t: 'Le labo est passé avant les sites', c: L => laboFirst(L, 'socle.yml') },
    { t: 'chrony est installé, démarré et activé sur les cinq serveurs', c: L => ALL.every(h => A.up(L, h, 'chrony') && A.en(L, h, 'chrony')) },
    { t: 'fail2ban est installé, démarré et activé sur les cinq serveurs', c: L => ALL.every(h => A.up(L, h, 'fail2ban') && A.en(L, h, 'fail2ban')) },
    { t: 'Le même message de connexion est posé partout', c: L => /Aurora/.test(A.hfile(L, 'info-labo', '/etc/motd') || '') && ALL.every(h => A.hfile(L, h, '/etc/motd') === A.hfile(L, 'info-labo', '/etc/motd')) },
    { t: 'La dernière exécution sur les cinq serveurs affiche changed=0', c: L => A.quiet(L, 'socle.yml', ALL) },
  ],
  hints: ['Pars de la forme vue au chapitre 3 : <code>---</code>, puis <code>- name:</code>, <code>hosts:</code>, <code>become:</code>, <code>tasks:</code>. Relis souvent avec <code>--syntax-check</code>.', 'Chaque tâche commence par <code>- name:</code>, avec quatre espaces devant le tiret. Le module est aligné sous <code>name</code>, ses réglages deux espaces plus loin.', 'Pour <code>/etc/motd</code> : le module <code>ansible.builtin.copy</code>, avec <code>content</code>, <code>dest</code> et <code>mode: "0644"</code>. <code>ansible-doc copy</code> donne un exemple à adapter.', 'L\'ordre des commandes : <code>ansible-playbook socle.yml --limit labo</code>, puis <code>ansible-playbook socle.yml</code>, puis encore la même. La première essaie sur une seule machine, la deuxième applique partout, la troisième prouve que tout est en place.'],
  solutionSteps: ['Écrire <code>socle.yml</code> et le relire avec <code>--syntax-check</code>.', 'Appliquer au labo seulement.', 'Appliquer partout, puis relancer : <code>changed=0</code>.'],
  solution: `${w('socle.yml', F.socle2)}\nansible-playbook socle.yml --syntax-check\nansible-playbook socle.yml --limit labo\nansible-playbook socle.yml\nansible-playbook socle.yml\nansible all -a "systemctl is-active fail2ban"` }),
// ===================================================================== 3
lab({ id: 'btsauto-3', n: 3, title: 'Qui a touché au stade ?', level: 'Intermédiaire', mins: 35, day: 2,
  setup: L => { base(L); CD.writeRepo(L, { 'socle.yml': F.socle2, 'message.yml': F.remi }); play(L, 'socle.yml', 'message.yml', 'message.yml', 'message.yml'); const H = L.H['info-stade']; H.svc.fail2ban.active = 'inactive'; H.svc.fail2ban.enabled = false; FS.write(H.fs, '/etc/motd', 'Test Hugo, ne pas toucher\n'); },
  brief: `<p><b>Léa</b> : « Quand je me connecte aux serveurs, le numéro du support s'affiche trois fois. Et au stade, il ne s'affiche plus du tout. »</p>
<p>Deux causes possibles : un playbook qui <b>ajoute</b> au lieu de <b>décrire</b>, et quelqu'un qui a modifié un serveur à la main.</p><ul><li>Avant de réparer, fais un <b>essai à blanc avec les différences</b> de <code>socle.yml</code>. Note dans <code>derive.md</code> quel serveur a bougé, et ce qui y a changé.</li><li>Lis <code>message.yml</code>, écrit par Rémi. Mets la ligne <b>${SUP}</b> dans le message de <code>socle.yml</code>, puis supprime <code>message.yml</code>.</li><li>Applique <code>socle.yml</code>, au labo puis partout, jusqu'à obtenir <code>changed=0</code>.</li></ul>${tools([['ansible-playbook socle.yml --check --diff', 'montre ce qui changerait, sans rien changer'], ['ansible all -a "cat /etc/motd"', 'lit le message sur chaque serveur'], ['rm message.yml', 'supprime le fichier']])}${reset}`,
  objectives: [
    { t: 'La dérive a été regardée à blanc, avec les différences, avant toute réparation', c: L => { const r = A.runs(L); return !!r.length && r[0].check && r[0].diff; } },
    { t: 'derive.md nomme le serveur modifié et le service arrêté', c: L => { const s = A.file(L, 'derive.md') || ''; return s.trim().length >= 40 && /stade/i.test(s) && /fail2ban/i.test(s); } },
    { t: 'Au stade, fail2ban tourne de nouveau et redémarrera tout seul', c: L => A.up(L, 'info-stade', 'fail2ban') && A.en(L, 'info-stade', 'fail2ban') },
    { t: 'Le numéro du support apparaît une seule fois, sur les cinq serveurs', c: L => ALL.every(h => (A.hfile(L, h, '/etc/motd') || '').split('4200').length === 2) },
    { t: 'Plus aucun playbook n\'ajoute de ligne avec shell', c: L => FS.ls(L.fs, CD.REPO).filter(f => /\.ya?ml$/.test(f)).every(f => { const d = A.yaml(L, f); return d && !uses(d, 'shell').length && !uses(d, 'command').length; }) },
    { t: 'La dernière exécution de socle.yml affiche changed=0 partout', c: L => A.quiet(L, 'socle.yml', ALL) },
  ],
  hints: ['<code>ansible-playbook socle.yml --check --diff</code> : une ligne jaune <b>changed</b> désigne un serveur qui n\'est plus conforme. Regarde quelle tâche, et quel serveur est seul dans son cas.', 'Pour fail2ban, seul <b>info-stade</b> est jaune. Écris-le dans <code>derive.md</code> avec <code>nano</code> : le serveur, ce qui a changé, ce que tu vas faire.', 'Dans <code>message.yml</code>, <code>&gt;&gt;</code> ajoute une ligne à chaque passage. La tâche <code>copy</code> de <code>socle.yml</code> décrit le fichier entier : ajoute la ligne dans <code>content</code>, au même alignement que les autres.', 'Supprime <code>message.yml</code> avec <code>rm</code>, puis lance <code>ansible-playbook socle.yml --limit labo</code>, et deux fois <code>ansible-playbook socle.yml</code>. La première répare, la seconde prouve.'],
  solutionSteps: ['Essai à blanc : le stade est le seul où fail2ban est arrêté.', 'Écrire <code>derive.md</code>.', 'Mettre le numéro du support dans <code>socle.yml</code>, supprimer <code>message.yml</code>.', 'Appliquer au labo, puis partout, deux fois.'],
  solution: `ansible-playbook socle.yml --check --diff\nansible all -a "cat /etc/motd"\ncat message.yml\n${w('derive.md', '# Dérive du mercredi 29 mars\n\nServeur touché : info-stade. fail2ban arrêté et désactivé, message de connexion remplacé à la main.\nCorrection : relancer socle.yml. Prévenir Hugo de passer par le dossier.')}\n${w('socle.yml', F.socle)}\nrm message.yml\nansible-playbook socle.yml --limit labo\nansible-playbook socle.yml\nansible-playbook socle.yml\nansible info-stade -a "systemctl status fail2ban"` }),
// ===================================================================== 4
lab({ id: 'btsauto-4', n: 4, title: 'Une relecture avant les portes', level: 'Intermédiaire', mins: 45, day: 3, route: 'issues',
  setup: L => {
    depot(L); play(L, 'socle.yml', 'accueil.yml');
    CD.issue(L, 'Nouveaux horaires du stade', 'Bonjour,\n\nÀ partir de lundi, les guichets du stade ouvrent de 09:00 à 19:00. L\'écran affiche encore 10:00 - 18:00.\n\nMerci, Sylvie (demande transmise par Léa)', 'lea', { labels: ['horaires'] });
    const f = { 'pages/info-boutique.html': F.page('info-boutique'), 'pages/info-atelier.html': F.page('info-atelier', { 3: '01 99 00 72 10' }) }; CD.peer(L, 'tel-boutique', f, 'Corrige le téléphone de la boutique', 'hugo');
    L.gl.mrs.push({ iid: L.gl.seq.mr, title: 'Corrige le téléphone de la boutique', desc: 'Le standard de la boutique a changé de numéro. Je ne touche à rien d\'autre.', src: 'tel-boutique', tgt: 'main', state: 'opened', author: 'hugo', at: CD.T0 + L.clock, updated: CD.T0 + L.clock, approvals: [], sha: L.gl.refs['tel-boutique'], notes: [] });
  },
  review: (L, mr, { tree, files }) => { const r = []; if (!/Ouvert de 09:00 à 19:00/.test(tree['pages/info-stade.html'] || '')) r.push({ body: 'Le ticket demande 09:00 à 19:00 sur la page du stade.', path: 'pages/info-stade.html', line: 6 }); else if (!/info-stade \| Stade \| 09:00 - 19:00/.test(tree['README.md'] || '')) r.push({ body: 'La page est bonne, mais le tableau du README annonce encore les anciens horaires. La documentation suit le changement, dans la même requête.', path: 'README.md', line: 11 }); if (!/#21\b/.test(mr.desc + ' ' + mr.title)) r.push({ body: 'Relie la requête au ticket : écris « Closes #21 » dans la description.' }); if (files.some(f => !['pages/info-stade.html', 'README.md'].includes(f))) r.push({ body: 'Cette requête touche des fichiers sans rapport avec le stade. Une requête, un sujet.' }); return r; },
  brief: `<p>Le dossier est maintenant un dépôt sur GitLab, et <b>main est protégée</b>. Deux choses t'attendent.</p>
<ol><li><b>Relire</b> la requête de fusion <b>!11</b> de Hugo. Il dit ne toucher qu'à la boutique. Lis ses modifications et laisse un <b>commentaire</b> sur ce qui ne va pas.</li><li><b>Traiter le ticket #21</b> : les horaires du stade passent à <b>09:00 à 19:00</b>, dans <code>pages/info-stade.html</code>. Travaille sur une branche, fais un commit au message clair, envoie-la, ouvre une requête de fusion dont la description contient <b>Closes #21</b>.</li></ol><p>Quentin relit aussitôt. S'il demande une correction, fais-la sur la même branche et renvoie. Quand c'est fusionné, mets ton <code>main</code> à jour et <b>applique</b> <code>accueil.yml</code>.</p>${tools([['git switch -c horaires-stade', 'crée une branche et y va'], ['git add fichier', 'puis <code>git commit -m "message"</code>'], ['git push -u origin horaires-stade', 'envoie la branche'], ['glab mr create --title "…" --description "…"', 'ouvre la requête, comme le bouton de GitLab'], ['glab mr diff 11', 'et <code>glab mr note 11 -m "…"</code> : relire et commenter'], ['glab mr update 12 --description "…"', 'corrige la description, si Quentin le demande']])}${reset}`,
  objectives: [
    { t: 'Ton commentaire sur !11 signale le numéro changé par erreur à l\'atelier', c: L => (A.mr(L, m => m.iid === 11) || { notes: [] }).notes.some(n => n.who === 'alternant' && /atelier/i.test(n.body + ' ' + (n.path || ''))) },
    { t: 'Une requête de fusion de ta branche a été ouverte puis fusionnée', c: L => !!A.mr(L, m => m.author === 'alternant' && m.state === 'merged') },
    { t: 'Ton message de commit dit ce qui change (15 caractères au moins)', c: L => ['commit', 'web-commit'].some(n => A.ev(L, n, e => e.branch !== 'main' && (L.objs[e.sha] || { msg: '' }).msg.split('\n')[0].length >= 15)) },
    { t: 'Sur main, la page du stade et le README annoncent 09:00 à 19:00', c: L => { const t = A.main(L); return /Ouvert de 09:00 à 19:00/.test(t['pages/info-stade.html'] || '') && /info-stade \| Stade \| 09:00 - 19:00/.test(t['README.md'] || ''); } },
    { t: 'Le ticket #21 est fermé par la requête', c: L => (A.issue(L, 21) || {}).state === 'closed' },
    { t: 'Ton dossier est sur main, à jour et propre', c: L => A.synced(L) && A.clean(L) && L.gl.refs.main !== undefined && !!A.mr(L, m => m.author === 'alternant' && m.state === 'merged') },
    { t: 'L\'écran du stade affiche les nouveaux horaires', c: L => /de 09:00 à 19:00/.test(A.page(L, 'info-stade')) },
  ],
  hints: ['Commence par !11 : onglet Modifications dans GitLab, ou <code>glab mr diff 11</code>. Compare les fichiers touchés avec ce que Hugo annonce.', 'Une branche d\'abord : <code>git switch -c horaires-stade</code>. Modifie la page avec <code>nano pages/info-stade.html</code>, relis avec <code>git diff</code>, puis <code>git add</code> et <code>git commit</code>.', 'Si Quentin demande une correction, sa phrase s\'affiche dans le terminal et dans GitLab. Corrige, refais un commit sur la même branche, puis <code>git push</code>. La requête se met à jour toute seule. As-tu regardé le tableau du README ?', 'Pour finir : <code>git switch main</code>, <code>git pull</code>, <code>ansible-playbook accueil.yml --limit labo</code>, puis sans <code>--limit</code>. Fusionner change le dépôt. Seul Ansible change les serveurs.'],
  solutionSteps: ['Relire !11 : Hugo a aussi changé le téléphone de l\'atelier. Le dire en commentaire.', 'Créer la branche, changer la page du stade et le tableau du README, faire le commit, envoyer.', 'Ouvrir la requête avec « Closes #21 ». Quentin relit et fusionne.', 'Revenir sur main, récupérer, appliquer.'],
  solution: `glab mr diff 11\nglab mr note 11 -m "Le numéro de l'atelier a été remplacé par celui de la boutique, dans pages/info-atelier.html. Je pense à un copier-coller."\nglab issue view 21\ngit switch -c horaires-stade\nsed -i 's/de 10:00 à 18:00/de 09:00 à 19:00/' pages/info-stade.html\nsed -i 's/Stade | 10:00 - 18:00/Stade | 09:00 - 19:00/' README.md\ngit status\ngit diff\ngit add pages/info-stade.html README.md\ngit commit -m "Change les horaires du stade"\ngit push -u origin horaires-stade\nglab mr create --title "Change les horaires du stade" --description "Nouveaux horaires demandés par Sylvie pour lundi. Page et README modifiés, relus avec git diff. Closes #21"\ngit switch main\ngit pull\nansible-playbook accueil.yml --limit labo\nansible-playbook accueil.yml\ncurl http://info-stade` }),
// ===================================================================== 5
lab({ id: 'btsauto-5', n: 5, title: 'Une page, cinq visages', level: 'Intermédiaire', mins: 45, day: 7, route: 'arbre',
  setup: L => { apres4(L); play(L, 'socle.yml', 'accueil.yml'); CD.hist(L, { 'host_vars/info-siege.yml': F.hv('info-siege'), 'host_vars/info-boutique.yml': F.hv('info-boutique').replace(/"(\d\d:\d\d)"/g, '$1'), 'host_vars/info-atelier.yml': F.hv('info-atelier') }, 'Commence les variables des sites', 'hugo'); },
  brief: `<p><b>Karim</b> veut ajouter une phrase en bas de chaque page. Aujourd'hui, cela fait cinq fichiers à modifier. Remplace-les par <b>un seul modèle</b>.</p>
<ul><li>Hugo a commencé les variables dans <code>host_vars</code>. Relis-les, puis ajoute le <b>stade</b> (09:00 à 19:00, 01 99 00 73 10) et le <b>labo</b> (08:00 à 18:00, 01 99 00 79 10). Les noms : <code>nom_site</code>, <code>ouverture</code>, <code>fermeture</code>, <code>telephone</code>.</li><li>Écris <code>templates/accueil.html.j2</code> à partir d'une des pages.</li><li>Dans <code>accueil.yml</code>, remplace la copie par le module <code>template</code>. Ajoute une tâche qui pose <code>server_tokens off;</code> dans <code>/etc/nginx/conf.d/aurora.conf</code>, avec un <b>handler</b> qui recharge nginx.</li><li>Applique au labo, puis partout. Regarde chaque page. Supprime le dossier <code>pages</code>, puis fais un commit sur une branche.</li></ul>${tools([['mkdir templates', 'crée le dossier'], ['cp pages/info-stade.html templates/accueil.html.j2', 'part d\'une page existante'], ['curl http://info-boutique', 'regarde la page, <code>curl -I</code> les en-têtes'], ['git rm -r pages', 'supprime le dossier et prépare sa suppression dans Git']])}${reset}`,
  objectives: [
    { t: 'Les cinq serveurs ont leurs quatre variables, avec les bonnes valeurs', c: L => { const i = A.inv(L); return !!i && ALL.every(h => { const v = i.vars(h) || {}; return v.nom_site === V[h][0] && v.ouverture === V[h][1] && v.fermeture === V[h][2] && String(v.telephone) === V[h][3]; }); } },
    { t: 'Le modèle ne contient ni horaire, ni numéro, ni nom de site écrit en dur', c: L => { const s = A.file(L, 'templates/accueil.html.j2') || ''; return ['nom_site', 'ouverture', 'fermeture', 'telephone'].every(x => new RegExp('\\{\\{[^}]*' + x).test(s)) && !/\d\d:\d\d|01 99|Stade|Boutique|Siège|Atelier|Labo/.test(s); } },
    { t: 'accueil.yml fabrique la page avec template, et prévient un handler', c: L => { const d = A.yaml(L, 'accueil.yml'); return !!d && uses(d, 'template').length > 0 && names(d).some(t => t.notify) && (d[0].handlers || []).length > 0; } },
    { t: 'Les cinq pages affichent les informations de leur site', c: L => A.exists(L, 'templates/accueil.html.j2') && ALL.every(h => pageOk(L, h)) },
    { t: 'nginx ne donne plus son numéro de version, nulle part', c: L => ALL.every(h => caché(L, h)) },
    { t: 'Relancé, accueil.yml affiche changed=0 partout', c: L => A.quiet(L, 'accueil.yml', ALL) && uses(A.yaml(L, 'accueil.yml'), 'template').length > 0 },
    { t: 'Le dossier pages n\'existe plus, et tout est dans un commit sur une branche', c: L => !A.exists(L, 'pages') && A.clean(L) && L.git.branch !== 'main' && 'templates/accueil.html.j2' in A.headTree(L) },
  ],
  hints: ['Commence par lire : <code>cat host_vars/*</code>. Une des feuilles de Hugo n\'a pas de guillemets autour des heures. Souviens-toi de ce que YAML fait de <code>10:00</code>.', 'Le modèle est la page, où chaque valeur propre au site devient <code>{{ nom_de_la_variable }}</code>. Tout le reste ne bouge pas.', 'La tâche nginx se termine par <code>notify: Recharger nginx</code>, au niveau de <code>name</code>. En bas du play, <code>handlers:</code> est au même niveau que <code>tasks:</code>, et contient une tâche qui porte exactement ce nom, avec <code>state: reloaded</code>.', 'Pour finir : <code>git switch -c modele</code>, <code>git rm -r pages</code>, <code>git add .</code>, <code>git commit -m "Remplace les pages par un modèle"</code>. La branche garde main intacte, <code>git rm</code> supprime et prépare la suppression, <code>git add .</code> choisit tout le reste.'],
  solutionSteps: ['Remettre les guillemets dans <code>host_vars/info-boutique.yml</code>, ajouter le stade et le labo.', 'Écrire le modèle et le nouveau <code>accueil.yml</code>, avec son handler.', 'Appliquer au labo, puis partout, deux fois. Regarder les pages.', 'Supprimer <code>pages</code> et faire le commit sur une branche.'],
  solution: `git switch -c modele\ncat host_vars/info-boutique.yml\nsed -i 's/ouverture: .*/ouverture: "10:00"/' host_vars/info-boutique.yml\nsed -i 's/fermeture: .*/fermeture: "19:00"/' host_vars/info-boutique.yml\n${w('host_vars/info-stade.yml', F.hv('info-stade'))}\n${w('host_vars/info-labo.yml', F.hv('info-labo'))}\nansible-inventory --host info-stade\nmkdir templates\n${w('templates/accueil.html.j2', F.tpl)}\n${w('accueil.yml', F.accueil5)}\nansible-playbook accueil.yml --limit labo --diff\ncurl http://info-labo\nansible-playbook accueil.yml\nansible-playbook accueil.yml\ncurl http://info-boutique\ncurl -I http://info-stade\ngit rm -r pages\ngit add .\ngit commit -m "Remplace les cinq pages par un modèle"` }),
// ===================================================================== 6
lab({ id: 'btsauto-6', n: 6, title: 'Samedi, 14 heures', level: 'Avancé', mins: 45, day: 11, route: 'mr',
  setup: L => { apres5(L); mergeOf(L, 'entete-nginx', { 'accueil.yml': F.accueilHugo }, 'Ajoute un en-tête de sécurité à nginx', 'Interdit d\'afficher nos pages à l\'intérieur d\'un autre site.', 'hugo'); CD.issue(L, 'Message pour le match de samedi', 'Sur l\'écran du stade seulement :\n\nMatch samedi : ouverture des portes à 14 h\n\nLes autres sites ne changent pas. Sylvie', 'lea', { labels: ['horaires'], iid: 24 }); },
  review: (L, mr, { tree }) => { const r = [], d = A.yamlOf(tree['accueil.yml']); if (/add_headers/.test(tree['accueil.yml'] || '')) r.push({ body: 'La ligne add_headers de Hugo est toujours là. Elle casse nginx au labo : annule son commit avec git revert.', path: 'accueil.yml', line: 28 }); if (!d || !d[0] || d[0].serial == null) r.push({ body: 'Il manque serial: 1. Sans lui, les cinq serveurs changent en même temps.', path: 'accueil.yml', line: 4 }); if (!/14 h/.test(tree['host_vars/info-stade.yml'] || '')) r.push({ body: 'Je ne vois pas le message du match dans les variables du stade.' }); return r; },
  brief: `<p>Vendredi. Le ticket <b>#24</b> demande un message pour le match de demain, <b>au stade seulement</b>. Et Quentin veut que les prochains déploiements se fassent <b>un serveur à la fois</b>, avec une vérification.</p>
<ol><li>Récupère <code>main</code> : Hugo a fait fusionner un changement hier soir. Crée une branche.</li><li>Ajoute la variable <code>message</code> au stade : <b>Match samedi : ouverture des portes à 14 h</b>.</li><li>Dans <code>accueil.yml</code>, ajoute <code>serial: 1</code>, et une <code>post_tasks</code> qui vérifie avec le module <code>uri</code> que la page répond 200.</li><li>Fais un commit, puis essaie <b>au labo</b>. S'il se passe quelque chose, <b>arrête-toi, lis, et cherche quel commit en est la cause</b>. Annule ce commit avec <code>git revert</code>.</li><li>Quand le labo est bon : push, requête de fusion, <code>main</code> à jour, puis déploiement partout.</li></ol>${tools([['git log --oneline', 'les derniers commits'], ['git show numéro', 'ce qu\'un commit a changé'], ['git revert numéro', 'crée un commit qui fait l\'inverse'], ['ansible labo -b -a "nginx -t"', 'demande à nginx de relire ses réglages']])}${reset}`,
  objectives: [
    { t: 'Le message du match est dans les variables du stade', c: L => { const v = (A.inv(L) || { vars: () => null }).vars('info-stade') || {}; return /14 h/.test(v.message || '') && !((A.inv(L).vars('info-siege') || {}).message); } },
    { t: 'accueil.yml avance un serveur à la fois et vérifie la page avec uri', c: L => { const d = A.yaml(L, 'accueil.yml'); return !!d && Number(d[0].serial) === 1 && (d[0].post_tasks || []).some(t => /uri$/.test(mod(t) || '')); } },
    { t: 'Le commit fautif est annulé par un commit inverse, et l\'historique garde les deux', c: L => { const l = A.mainLog(L); return l.some(c => /^Revert "/.test(c.msg)) && l.some(c => /en-tête de sécurité/.test(c.msg) && !/^Revert/.test(c.msg)) && !/add_headers/.test(A.main(L)['accueil.yml'] || ''); } },
    { t: 'Le labo est réparé : nginx accepte ses réglages', c: L => A.nginxOk(L, 'info-labo') && caché(L, 'info-labo') && A.ev(L, 'playbook', e => !e.check && e.stats['info-labo']) },
    { t: 'Aucun site n\'a jamais reçu le réglage fautif', c: L => !L.siteBroken && A.ev(L, 'playbook', e => !e.check && e.stats['info-labo']) },
    { t: 'Ta requête de fusion est acceptée et ton main est à jour', c: L => !!A.mr(L, m => m.author === 'alternant' && m.state === 'merged' && m.iid > 14) && A.synced(L) && A.clean(L) },
    { t: 'Le stade affiche le message, les autres sites non, et le déploiement s\'est fait un par un', c: L => /14 h/.test(A.page(L, 'info-stade')) && ALL.filter(h => h !== 'info-stade').every(h => pageOk(L, h) && !/14 h/.test(A.page(L, h))) && A.ev(L, 'playbook', e => !e.check && e.code === 0 && SITES.every(h => e.stats[h]) && e.batches[0] && e.batches[0].every(b => b.length === 1)) },
  ],
  hints: ['<code>git pull</code> d\'abord, puis <code>git log --oneline</code> : que s\'est-il passé hier ? Ensuite seulement, crée ta branche.', '<code>serial: 1</code> se place à côté de <code>hosts</code>. <code>post_tasks:</code> est au même niveau que <code>tasks:</code>. Pour <code>uri</code>, l\'adresse est <code>"http://{{ inventory_hostname }}/"</code>, avec les guillemets.', 'Au labo, le handler échoue. Ne relance pas : lis. <code>ansible labo -b -a "nginx -t"</code> donne le fichier et le mot inconnu. Cherche dans <code>git log --oneline</code> le commit de Hugo, vérifie avec <code>git show</code>.', '<code>git revert</code> suivi du numéro du commit de Hugo « Ajoute un en-tête… » crée le commit inverse. Il refuse si tu as du travail non enregistré : fais ton commit avant. Puis relance au labo, envoie, ouvre la requête, récupère main, et déploie partout.'],
  solutionSteps: ['Récupérer main, créer une branche, écrire le message, <code>serial</code> et la vérification, faire le commit.', 'Essayer au labo : nginx refuse. <code>nginx -t</code> et <code>git log</code> désignent le commit de Hugo.', 'L\'annuler avec <code>git revert</code>, réessayer au labo.', 'Envoyer, faire relire, récupérer main, déployer partout.'],
  solution: L => `git pull
git log --oneline -n 4
git switch -c match-samedi
echo 'message: "Match samedi : ouverture des portes à 14 h"' >> host_vars/info-stade.yml
${w('accueil.yml', accueil(['server_tokens off;', 'add_headers X-Frame-Options SAMEORIGIN;'], true, true))}
git diff
git add .
git commit -m "Annonce le match et déploie un serveur à la fois"
ansible-playbook accueil.yml --limit labo
ansible labo -b -a "nginx -t"
git log --oneline -n 5
git show ${sha(L, /en-tête de sécurité/)}
git revert ${sha(L, /en-tête de sécurité/)}
ansible-playbook accueil.yml --limit labo
ansible labo -b -a "nginx -t"
git push -u origin match-samedi
glab mr create --title "Annonce le match et déploie un serveur à la fois" --description "Message au stade pour samedi. Le commit de Hugo cassait nginx au labo : annulé. Essai au labo réussi. Closes #24"
git switch main
git pull
ansible-playbook accueil.yml
curl http://info-stade
curl http://info-siege` }),
// ===================================================================== 7
lab({ id: 'btsauto-7', n: 7, title: 'Ce que l\'équipe saura sans toi', level: 'Avancé', mins: 50, day: 15, route: 'issues',
  setup: L => {
    apres6(L); CD.hist(L, { 'group_vars/all/commun.yml': F.all0, 'supervision.yml': F.sup, 'templates/supervision.conf.j2': F.supT }, 'Envoie l\'état des serveurs à la supervision', 'remi'); play(L, 'supervision.yml');
    FS.write(L.fs, CD.HOME + '/.coffre-accueil', 'quatre-velos-sous-la-pluie\n', '0600');
    CD.issue(L, 'Le jeton de la supervision est en clair dans le dépôt', `Karim l'a vu en lisant commun.yml. Toute personne qui a accès au dépôt peut le lire.\n\nJ'ai désactivé l'ancien jeton. Le nouveau : ${J1}\n\nLa phrase du coffre est dans ~/.coffre-accueil, sur poste-adm. Quentin`, 'quentin', { labels: ['sécurité'], iid: 26 });
    CD.issue(L, 'Personne ne sait changer un horaire à part toi', 'Tu es en cours une semaine sur deux. Il nous faut une procédure pour l\'équipe, et une page simple pour les responsables de site, qui ne connaissent pas nos outils. Karim', 'karim', { labels: ['documentation'], iid: 27 });
  },
  review: (L, mr, { tree }) => { const r = []; for (const [f, s] of Object.entries(tree)) if (!A.isVault(s)) { const i = s.split('\n').findIndex(l => l.includes(J0) || l.includes(J1)); if (i >= 0) r.push({ body: 'Le jeton est lisible ici. Il doit être dans un fichier chiffré.', path: f, line: i + 1 }); } if (!Object.values(tree).some(s => A.isVault(s))) r.push({ body: 'Je ne trouve pas de fichier chiffré avec ansible-vault.' }); if (!docOk(tree['docs/changer-horaires.md'])) r.push({ body: 'docs/changer-horaires.md : il me faut des étapes numérotées (quatre au moins), la commande ansible-playbook, l\'essai au labo, un contrôle et un retour arrière.' }); if (!userOk(tree['docs/demander-un-changement.md'])) r.push({ body: 'docs/demander-un-changement.md s\'adresse à Sylvie : des étapes simples, qui contacter, et aucun mot de notre métier (Git, Ansible, playbook, commit, YAML…).' }); if (!readOk(tree['README.md'])) r.push({ body: 'Le README doit dire comment lancer, comment vérifier et à qui demander de l\'aide.' }); return r; },
  brief: `<p>Deux tickets avant ta semaine de cours.</p>
<ol><li><b>#26, le secret.</b> Le jeton de la supervision, une sorte de mot de passe pour programme, est écrit en clair dans <code>group_vars/all/commun.yml</code>. Quentin l'a déjà remplacé ; le nouveau est dans le ticket. Retire l'ancien, mets le nouveau dans <code>group_vars/all/coffre.yml</code>, <b>chiffre</b> ce fichier, puis applique <code>supervision.yml</code>.</li><li><b>#27, la documentation.</b> Complète <code>README.md</code> (lancer, vérifier, demander de l'aide). Écris <code>docs/changer-horaires.md</code> pour l'équipe, et <code>docs/demander-un-changement.md</code> pour les responsables de site, sans un mot de technique.</li></ol><p>Le tout sur une branche, dans une requête de fusion qui ferme les deux tickets.</p>${tools([['glab issue view 26', 'lit le ticket'], ['vault_password_file = ~/.coffre-accueil', 'à ajouter dans <code>ansible.cfg</code>, sous <code>[defaults]</code>'], ['ansible-vault encrypt fichier', 'chiffre, <code>ansible-vault view</code> relit'], ['mkdir docs', 'crée le dossier']])}${reset}`,
  objectives: [
    { t: 'Sur main, aucun fichier lisible ne contient de jeton', c: L => { const t = A.main(L); return Object.keys(t).length > 0 && !Object.values(t).some(s => !A.isVault(s) && (s.includes(J0) || s.includes(J1))); } },
    { t: 'Le nouveau jeton est dans un fichier chiffré, que la phrase du coffre ouvre', c: L => Object.values(A.main(L)).some(s => (A.plain(L, s) || '').includes(J1)) },
    { t: 'La phrase du coffre n\'est dans aucun commit', c: L => Object.values(A.main(L)).some(s => A.isVault(s)) && !Object.values(L.objs).some(o => Object.values(o.tree).some(s => s.includes('quatre-velos'))) },
    { t: 'Les cinq serveurs ont le nouveau jeton, dans un fichier que root seul peut lire', c: L => ALL.every(h => (A.hfile(L, h, '/etc/aurora/supervision.conf') || '').includes(J1) && A.mode(L, h, '/etc/aurora/supervision.conf') === '0600') },
    { t: 'Le README explique comment lancer, vérifier et demander de l\'aide', c: L => readOk(A.main(L)['README.md']) },
    { t: 'La procédure de l\'équipe a ses étapes, un essai au labo, un contrôle et un retour arrière', c: L => docOk(A.main(L)['docs/changer-horaires.md']) },
    { t: 'La page des responsables de site se lit sans connaître nos outils', c: L => userOk(A.main(L)['docs/demander-un-changement.md']) },
    { t: 'Les tickets #26 et #27 sont fermés par ta requête', c: L => [26, 27].every(n => (A.issue(L, n) || {}).state === 'closed') },
  ],
  hints: ['Commence par le secret. Retire la ligne <code>jeton_supervision</code> de <code>commun.yml</code>, puis crée <code>group_vars/all/coffre.yml</code> avec la même variable et la nouvelle valeur.', 'Dans <code>ansible.cfg</code>, ajoute <code>vault_password_file = ~/.coffre-accueil</code>. Ensuite <code>ansible-vault encrypt group_vars/all/coffre.yml</code> ne demande plus rien. Vérifie avec <code>cat</code>, puis avec <code>ansible-vault view</code>.', 'Une procédure : des étapes numérotées, la commande exacte à chaque étape, puis « Contrôle » et « Retour arrière ». Pour Sylvie : qui appeler, quoi dire, quand, et comment voir que c\'est fait. Ni Git, ni Ansible.', 'La description de la requête peut fermer deux tickets : <code>Closes #26</code> et <code>Closes #27</code>, un par ligne ou séparés par une virgule. Si Quentin demande une correction, corrige sur la même branche, puis <code>git push</code>.'],
  solutionSteps: ['Déclarer la phrase du coffre dans <code>ansible.cfg</code>, sortir le jeton de <code>commun.yml</code>, chiffrer <code>coffre.yml</code>.', 'Appliquer <code>supervision.yml</code>, au labo puis partout.', 'Écrire le README, la procédure et la page des responsables.', 'Commit, push, requête qui ferme les deux tickets.'],
  solution: `glab issue view 26\nglab issue view 27\ngit switch -c coffre-et-docs\necho "vault_password_file = ~/.coffre-accueil" >> ansible.cfg\nsed -i '/jeton_supervision/d' group_vars/all/commun.yml\n${w('group_vars/all/coffre.yml', F.coffre)}\nansible-vault encrypt group_vars/all/coffre.yml\ncat group_vars/all/coffre.yml\nansible-vault view group_vars/all/coffre.yml\nansible-playbook supervision.yml --limit labo\nansible-playbook supervision.yml\nansible all -b -a "ls -l /etc/aurora"\nmkdir docs\ncat >> README.md <<'FIN'\n${F.use.replace(/\n$/, '')}\nFIN\n${w('docs/changer-horaires.md', F.proc)}\n${w('docs/demander-un-changement.md', F.user)}\ngit add .\ngit status\ngit commit -m "Chiffre le jeton et documente les changements d'horaires"\ngit push -u origin coffre-et-docs\nglab mr create --title "Chiffre le jeton et écrit la documentation" --description "Le jeton était lisible par toute personne ayant accès au dépôt. Nouveau jeton appliqué et vérifié sur les cinq serveurs. Closes #26, closes #27"\ngit switch main\ngit pull` }),
// ===================================================================== 8
lab({ id: 'btsauto-8', n: 8, title: 'Le gymnase ouvre samedi', level: 'Avancé', mins: 60, day: 17, route: 'issues',
  setup: L => {
    apres6(L); CD.hist(L, { 'README.md': F.readme([row('info-siege'), row('info-boutique'), row('info-stade'), row('info-atelier')], F.use), 'docs/changer-horaires.md': F.proc, 'docs/demander-un-changement.md': F.user }, 'Documente les changements d\'horaires', 'alternant');
    // la branche commencée hier par l'apprenant, puis main qui avance
    const g = L.git, rows = [row('info-siege'), row('info-boutique'), row('info-stade'), row('info-atelier'), row('info-gymnase')]; g.branch = 'gymnase'; g.refs.gymnase = g.refs.main;
    CD.hist(L, { 'README.md': F.readme(rows, F.use), 'host_vars/info-gymnase.yml': F.hv('info-gymnase', { 1: '9:00' }).replace('"9:00"', '9:00').replace('"22:00"', '22:00') }, 'Prépare le gymnase', 'alternant', { pub: false }); g.up.gymnase = 'origin/gymnase'; g.rt['origin/gymnase'] = g.refs.gymnase; L.gl.refs.gymnase = g.refs.gymnase;
    mergeOf(L, 'horaires-atelier', { 'README.md': F.readme([row('info-siege'), row('info-boutique'), row('info-stade'), '| info-atelier | Atelier | 08:00 - 17:00 |'], F.use), 'host_vars/info-atelier.yml': F.hv('info-atelier', { 1: '08:00' }) }, 'Avance l\'ouverture de l\'atelier à 08:00', 'Demande de l\'atelier, à partir de lundi.', 'quentin');
    L.H['info-gymnase'].up = true; const H = L.H['info-atelier']; CD.nginx.svc(H, 'nginx', 'stop'); FS.write(H.fs, '/var/www/html/index.html', '<h1>Fermé</h1>\n');
    CD.issue(L, 'Le nouveau gymnase ouvre samedi', 'Le serveur info-gymnase est posé et branché. Il est vide.\n\nIl nous faut :\n- le même réglage que les autres sites ;\n- sa page : Gymnase, 09:00 à 22:00, 01 99 00 75 10 ;\n- une procédure « ouvrir un nouveau site », pour le prochain.\n\nKarim', 'karim', { labels: ['projet'], iid: 30 }); CD.issue(L, 'L\'écran de l\'atelier est noir', 'Depuis ce matin. Je crois que quelqu\'un a voulu afficher « Fermé » pendant les travaux. Léa', 'lea', { labels: ['incident'], iid: 31 });
  },
  review: (L, mr, { tree }) => { const r = []; if (!/^info-gymnase\b/m.test(tree['inventaire.ini'] || '')) r.push({ body: 'info-gymnase n\'est pas dans l\'inventaire : personne ne le mettra à jour.', path: 'inventaire.ini', line: 6 }); const v = A.yamlOf(tree['host_vars/info-gymnase.yml']) || {}; if (v.ouverture !== '09:00' || v.fermeture !== '22:00') r.push({ body: 'Les heures du gymnase ne sont pas entre guillemets, ou pas au format 09:00.', path: 'host_vars/info-gymnase.yml', line: 3 }); if (!/info-atelier \| Atelier \| 08:00/.test(tree['README.md'] || '') || !/info-gymnase \| Gymnase \| 09:00 - 22:00/.test(tree['README.md'] || '')) r.push({ body: 'Le tableau du README doit garder la ligne de l\'atelier (08:00) et ajouter celle du gymnase (09:00 - 22:00).', path: 'README.md', line: 12 }); if (!openOk(tree['docs/ouvrir-un-site.md'])) r.push({ body: 'docs/ouvrir-un-site.md : des étapes numérotées, l\'inventaire, les variables, un contrôle, et comment revenir en arrière.' }); return r; },
  brief: `<p>Jeudi. Quentin est en congé demain, et le gymnase ouvre <b>samedi</b>. Tout est dans les tickets <b>#30</b> et <b>#31</b>.</p>
<p>Où tu en es : hier, tu as commencé la branche <code>gymnase</code>. Depuis, <code>main</code> a avancé, sur les mêmes lignes du README.</p><p>À la fin, il faut :</p><ul><li>le gymnase dans l'inventaire, réglé comme les autres, avec sa page ;</li><li>l'écran de l'atelier rétabli, avec ses horaires à jour ;</li><li>la procédure <code>docs/ouvrir-un-site.md</code> ;</li><li>une requête fusionnée qui ferme les deux tickets, et tous les serveurs conformes au dépôt.</li></ul><p>Le labo passe toujours en premier. L'ordre du reste, c'est toi qui le choisis.</p>${tools([['git fetch', 'reçoit les nouveautés de la forge, sans toucher à tes fichiers'], ['git merge origin/main', 'apporte le main reçu dans ta branche'], ['git status', 'dit à tout moment où tu en es'], ['ansible-playbook … --check --diff', 'cherche les écarts avant d\'agir']])}${reset}`,
  objectives: [
    { t: 'Le gymnase est dans le groupe sites, avec les bonnes variables', c: L => { const v = (A.inv(L) || { vars: () => null }).vars('info-gymnase') || {}; return A.group(L, 'sites').includes('info-gymnase') && v.ouverture === '09:00' && v.fermeture === '22:00'; } },
    { t: 'Le conflit du README est réglé : l\'atelier et le gymnase y sont, sans marqueur', c: L => { const s = A.main(L)['README.md'] || ''; return noMark(s) && /info-atelier \| Atelier \| 08:00 - 17:00/.test(s) && /info-gymnase \| Gymnase \| 09:00 - 22:00/.test(s); } },
    { t: 'Le gymnase a le socle, sa page, et une version de nginx cachée', c: L => A.up(L, 'info-gymnase', 'chrony') && A.up(L, 'info-gymnase', 'fail2ban') && pageOk(L, 'info-gymnase') && caché(L, 'info-gymnase') },
    { t: 'L\'écran de l\'atelier est rétabli, et ouvre à 08:00', c: L => A.up(L, 'info-atelier', 'nginx') && /de 08:00 à 17:00/.test(A.page(L, 'info-atelier')) },
    { t: 'accueil.yml est passé au labo avant les sites', c: L => laboFirst(L, 'accueil.yml') },
    { t: 'La procédure d\'ouverture d\'un site est sur main', c: L => openOk(A.main(L)['docs/ouvrir-un-site.md']) },
    { t: 'Ta requête est fusionnée et ferme les tickets #30 et #31', c: L => [30, 31].every(n => (A.issue(L, n) || {}).state === 'closed') && !!A.mr(L, m => m.src === 'gymnase' && m.state === 'merged') },
    { t: 'main est à jour chez toi, et les deux playbooks affichent changed=0 sur les six serveurs', c: L => A.synced(L) && A.clean(L) && A.quiet(L, 'socle.yml', ALL.concat('info-gymnase')) && A.quiet(L, 'accueil.yml', ALL.concat('info-gymnase')) },
  ],
  hints: ['Regarde d\'abord : <code>git status</code>, <code>git log --oneline --graph --all</code>, puis les deux tickets. Commence par apporter main dans ta branche : <code>git fetch</code>, <code>git merge origin/main</code>.', 'Dans le README, garde la ligne de l\'atelier venue de main <b>et</b> ta ligne du gymnase. Retire les trois lignes de marqueurs, puis <code>git add README.md</code> et <code>git commit</code>. Relis aussi les variables du gymnase : les guillemets !', 'Pour l\'atelier, <code>--check --diff</code> montre la page changée, mais <b>pas</b> que nginx est arrêté : aucune tâche d\'<code>accueil.yml</code> ne dit que nginx doit tourner. Ajoute-la, avec <code>state: started</code> et <code>enabled: true</code>, juste après l\'installation. C\'est une vraie correction : elle protège tous les sites.', 'L\'ordre de la solution : fusion de main, inventaire et variables, tâche « Démarrer nginx », procédure, commit, <code>ansible-playbook accueil.yml --limit labo</code>, <code>git push</code>, requête avec <code>glab mr create --title "…" --description "… Closes #30, closes #31"</code>, retour sur main avec <code>git switch main</code>, <code>git pull</code>, puis <code>socle.yml</code> et <code>accueil.yml</code> partout, deux fois. La seconde fois prouve que les serveurs et le dépôt disent la même chose.'],
  solutionSteps: ['Apporter main dans la branche, régler le conflit du README.', 'Corriger les variables, compléter l\'inventaire, ajouter la tâche qui démarre nginx, écrire la procédure.', 'Essayer au labo, envoyer, faire relire.', 'Récupérer main, appliquer les deux playbooks partout, deux fois.'],
  solution: () => `git status
glab issue view 30
glab issue view 31
git fetch
git merge origin/main
git diff
sed -i '/Atelier | 09:00 - 17:00/d' README.md
sed -i '/^<<<<<<</d' README.md
sed -i '/^=======/d' README.md
sed -i '/^>>>>>>>/d' README.md
cat README.md
git add README.md
git commit -m "Réunit main et la branche gymnase"
echo "info-gymnase" >> inventaire.ini
ansible-inventory --graph
ansible info-gymnase -m ping
sed -i 's/ouverture: .*/ouverture: "09:00"/' host_vars/info-gymnase.yml
sed -i 's/fermeture: .*/fermeture: "22:00"/' host_vars/info-gymnase.yml
ansible-playbook accueil.yml --check --diff --limit info-atelier
ansible info-atelier -a "systemctl is-active nginx"
${w('accueil.yml', F.accueil8)}
${w('docs/ouvrir-un-site.md', F.open)}
git add .
git commit -m "Ajoute le gymnase et garde nginx démarré"
ansible-playbook socle.yml --limit labo
ansible-playbook accueil.yml --limit labo
git push
glab mr create --title "Ouvre le gymnase et répare l'écran de l'atelier" --description "Nouveau serveur dans l'inventaire, procédure écrite, nginx maintenant démarré par le playbook. Essai au labo réussi. Closes #30, closes #31"
git switch main
git pull
ansible-playbook socle.yml
ansible-playbook accueil.yml
ansible-playbook socle.yml
ansible-playbook accueil.yml
curl http://info-gymnase
curl http://info-atelier` }),
];
function docOk(s) { return steps(s) >= 4 && /ansible-playbook/.test(s) && /labo/.test(s) && /contr[ôo]le|v[ée]rifi/i.test(s) && /retour arri[èe]re|revert/i.test(s); }
function openOk(s) { return steps(s) >= 4 && /inventaire/.test(s) && /host_vars|variable/.test(s) && /contr[ôo]le|v[ée]rifi/i.test(s) && /retour arri[èe]re|retirer|revert/i.test(s); }
function userOk(s) { return steps(s) >= 3 && /support|4200/.test(s) && !/\b(git|ansible|playbook|commit|yaml|branche|d[ée]p[ôo]t|serveur|variable)/i.test(s); }
function readOk(s) { return /##\s*Lancer/i.test(s || '') && /ansible-playbook/.test(s) && /##\s*V[ée]rifier/i.test(s) && /##\s*(Demander de l'aide|Aide|Contact)/i.test(s) && /info-gymnase|info-atelier/.test(s); }
CD.docs = { docOk, openOk, userOk, readOk, steps };
})(typeof window !== 'undefined' ? window : globalThis);
