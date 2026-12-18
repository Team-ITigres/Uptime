/* Uptime · Ansible et CI/CD — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .cd-g-* dans course.css.
   Les jeux « ligne fautive » et « quelles tâches dans le pipeline ? » s'appuient sur le vrai moteur du cours
   (analyseur YAML, évaluation des rules GitLab) : les réponses sont calculées, pas écrites à la main. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const CD = G.CICD;
const { esc } = K;
// o.rounds remplace les manches ; o.only en garde un sous-ensemble (indices) pour poser chaque manche après sa notion.
const sel = (o, d) => o.rounds || (o.only ? o.only.map(i => d[i]) : d);
const opt = (r, b, done) => {
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
};

// ===================================================================== 1. Lire un PLAY RECAP
W.cdRecap = (el, o = {}, solve = () => {}) => {
  const R = sel(o, [
    { log: 'TASK [Configurer le site] ****\nchanged: [web-rec01]\n\nRUNNING HANDLER [Recharger nginx] ****\nchanged: [web-rec01]\n\nPLAY RECAP ****\nweb-rec01 : ok=8  changed=5  unreachable=0  failed=0  skipped=0', q: 'Premier passage du playbook sur web-rec01. Que conclure ?', o: ['Le serveur a été mis en conformité : cinq changements, dont le rechargement par le handler', 'Le playbook n\'est pas idempotent puisqu\'il a modifié cinq choses', 'Le handler a redémarré nginx, ce qui a coupé le service'], a: 0, w: 'Au premier passage, <code>changed</code> est normal : le serveur n\'était pas conforme. L\'idempotence se juge <b>au deuxième passage</b>. Le handler fait ce qu\'on lui demande (<code>reloaded</code>), pas un redémarrage.' },
    { log: 'PLAY RECAP ****\nweb-rec01 : ok=7  changed=1  unreachable=0  failed=0  skipped=0\n\n(deuxième passage, rien n\'a été modifié entre-temps)\nTASK [Vider le cache] ****\nchanged: [web-rec01]', q: 'Deuxième passage, aucune modification de code ni de serveur entre-temps. Diagnostic ?', o: ['Normal : un serveur bouge toujours un peu entre deux passages', 'Une tâche n\'est pas idempotente, probablement un command ou un shell sans changed_when', 'Ansible a détecté une dérive et l\'a corrigée, c\'est le rôle du deuxième passage'], a: 1, w: 'Rien n\'a changé, donc tout devait être <code>ok</code>. Une tâche qui rapporte <code>changed</code> à chaque fois est presque toujours un <code>command</code>/<code>shell</code> sans <code>changed_when</code> ni <code>creates</code> : ansible-lint la signale (<code>no-changed-when</code>). Une vraie dérive, elle, ne se corrige qu\'une fois.' },
    { log: 'PLAY RECAP ****\nweb01 : ok=5  changed=1  unreachable=0  failed=1  skipped=0\n\n(play avec serial: 1 et max_fail_percentage: 0 ; web02 absent du récapitulatif)', q: 'Pourquoi web02 n\'apparaît-il pas ?', o: ['web02 était injoignable, il aurait dû apparaître avec unreachable=1', 'Le premier lot (web01) a échoué : le seuil de 0 % est dépassé, le play s\'arrête avant le lot suivant', 'web02 n\'est pas dans le groupe web de l\'inventaire de production'], a: 1, w: 'Avec <code>serial: 1</code>, chaque serveur forme un lot. <code>max_fail_percentage: 0</code> arrête tout dès qu\'un lot échoue : web02 n\'a <b>jamais été touché</b>. C\'est exactement l\'objectif du déploiement progressif : limiter le rayon d\'impact.' },
    { log: 'fatal: [pg01]: UNREACHABLE! => {"changed": false, "msg": "Failed to connect to the host via ssh: quentin@10.20.0.70: Permission denied (publickey).", "unreachable": true}\n\nPLAY RECAP ****\npg01 : ok=0  changed=0  unreachable=1  failed=0', q: 'Que corriger en priorité ?', o: ['Le compte de connexion : Ansible se présente en quentin au lieu de ansible (ansible_user manquant pour ce groupe)', 'Le mot de passe sudo : ajoute -K à la commande', 'Le module : postgresql_user n\'est pas installé sur pg01'], a: 0, w: '<code>UNREACHABLE</code> arrive avant toute tâche : c\'est la connexion SSH qui échoue. Le message montre l\'utilisateur <code>quentin</code> refusé par clé : la variable <code>ansible_user: ansible</code> manque pour cet hôte (souvent un <code>group_vars/all.yml</code> oublié). <code>-K</code> concerne l\'élévation, qui vient après la connexion.' },
    { log: 'TASK [Créer la racine du site] ****\nchanged: [web-rec01]\nTASK [Déposer la page d\'accueil] ****\nfatal: [web-rec01]: FAILED! => {"changed": false, "msg": "Destination directory /var/www/billetterie does not exist"}\n\n(lancé avec --check --diff)', q: 'Ce passage en --check échoue. Le playbook est-il faux ?', o: ['Oui : la tâche copy doit créer le répertoire elle-même avec create: true', 'Oui : il faut inverser l\'ordre des deux tâches', 'Pas forcément : en --check, la tâche précédente n\'a rien créé, la suivante ne trouve donc pas le répertoire'], a: 2, w: 'Le mode <code>--check</code> <b>simule</b> : « Créer la racine » annonce <code>changed</code> sans créer le répertoire. La tâche suivante, elle, vérifie réellement la destination. C\'est une limite connue du mode vérification : on la documente, ou on marque la tâche avec <code>when: not ansible_check_mode</code> si elle gêne.' },
  ]); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="cd-g"><pre class="cd-g-log">${esc(r.log)}</pre><p class="cd-g-q">${r.q}</p><div class="cd-g-opts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
    opt(r, b, done);
  }, solve, o.intro || 'Chaque manche montre un extrait de sortie d\'<code>ansible-playbook</code>. Lis-le comme en production.');
};

// ===================================================================== 2. Qui gagne ? (précédence des variables)
W.cdPrecedence = (el, o = {}, solve = () => {}) => {
  const R = sel(o, [
    { h: 'web01', defs: [['roles/billetterie/defaults/main.yml', 'billetterie_max_body: 10m'], ['inventaires/prod/group_vars/all.yml', 'billetterie_max_body: 20m'], ['inventaires/prod/group_vars/web.yml', 'billetterie_max_body: 50m']], a: 2, w: 'Les <b>valeurs par défaut du rôle</b> sont tout en bas de la pile : n\'importe quelle variable d\'inventaire les écrase. Entre groupes, le groupe le plus spécifique (<code>web</code>, enfant de <code>all</code>) gagne sur <code>all</code>.' },
    { h: 'web02', defs: [['inventaires/prod/group_vars/web.yml', 'billetterie_server_name: billetterie.aurora-sport.fr'], ['inventaires/prod/host_vars/web02.yml', 'billetterie_server_name: www.billetterie-aurora.fr'], ['roles/billetterie/defaults/main.yml', 'billetterie_server_name: localhost']], a: 1, w: '<code>host_vars</code> passe avant <code>group_vars</code> : une exception pour un seul serveur. Pratique… et dangereux, parce qu\'invisible quand on lit les variables du groupe. À documenter.' },
    { h: 'web-rec01', defs: [['playbooks/web.yml (vars du play)', 'billetterie_root: /srv/billetterie'], ['inventaires/recette/group_vars/web.yml', 'billetterie_root: /var/www/billetterie'], ['ligne de commande', '-e billetterie_root=/tmp/test']], a: 2, w: 'Les <b>extra vars</b> (<code>-e</code>) gagnent toujours, sur tout. Excellent pour un test ponctuel, à proscrire dans un pipeline de production : la valeur ne vit nulle part dans le dépôt.' },
    { h: 'pg-recette', defs: [['inventaires/recette/group_vars/bdd/vars.yml', 'billetterie_db_password: "{{ vault_billetterie_db_password }}"'], ['inventaires/recette/group_vars/bdd/vault.yml (chiffré)', 'vault_billetterie_db_password: Kp4!…'], ['roles/billetterie/vars/main.yml', 'billetterie_db_password: changeme']], a: 2, w: 'Piège réel : les <code>vars/main.yml</code> d\'un rôle sont <b>très haut</b> dans la précédence, au-dessus de l\'inventaire. Un rôle qui y met une valeur la rend presque impossible à surcharger : c\'est pour ça que les valeurs modifiables vont dans <code>defaults/</code>.' },
    { h: 'web01', defs: [['inventaires/prod/hosts.yml (variable d\'hôte)', 'billetterie_max_body: 30m'], ['inventaires/prod/group_vars/web.yml', 'billetterie_max_body: 50m'], ['inventaires/prod/group_vars/all.yml', 'billetterie_max_body: 5m']], a: 0, w: 'Une variable posée sur l\'hôte dans l\'inventaire passe avant les variables de groupe, même si elle est écrite dans le même fichier que les groupes. D\'où la règle de la mission 1 : ce qui est commun se déclare une seule fois, dans <code>group_vars</code>.' },
  ]); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="cd-g"><p class="cd-g-q">Pour l'hôte <code>${esc(r.h)}</code>, quelle définition s'applique ?</p><div class="cd-g-opts">${r.defs.map(([src, v], j) => `<button type="button" class="opt cd-g-def" data-j="${j}"><small>${esc(src)}</small><code>${esc(v)}</code></button>`).join('')}</div></div>`;
    opt(r, b, done);
  }, solve, o.intro || 'Ansible fusionne les variables de plus de vingt sources dans un ordre fixe. Trouve celle qui gagne.');
};

// ===================================================================== 3. Quelles tâches dans ce pipeline ? (rules évaluées par le moteur)
const CI_DEMO = `stages: [lint, test, deploy]

ansible-lint:
  stage: lint
  script: [ansible-lint]

syntaxe:
  stage: test
  script: [ansible-playbook playbooks/web.yml --syntax-check]
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

deploy_recette:
  stage: deploy
  script: [ansible-playbook -i inventaires/recette playbooks/web.yml]
  environment: recette
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH

deploy_prod:
  stage: deploy
  script: [ansible-playbook -i inventaires/prod playbooks/site.yml]
  environment: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
    - if: $CI_COMMIT_TAG =~ /^v\\d+/
`;
W.cdRules = (el, o = {}, solve = () => {}) => {
  const src = o.ci || CI_DEMO; const cfg = CD.ci.load(src); const names = Object.keys(cfg.jobs);
  const CTX = o.rounds || [
    { t: 'Push sur la branche <code>feat/fail2ban</code>, sans requête de fusion ouverte', V: { CI_PIPELINE_SOURCE: 'push', CI_COMMIT_BRANCH: 'feat/fail2ban', CI_DEFAULT_BRANCH: 'main' } },
    { t: 'Pipeline de requête de fusion (<code>feat/fail2ban</code> → <code>main</code>)', V: { CI_PIPELINE_SOURCE: 'merge_request_event', CI_DEFAULT_BRANCH: 'main', CI_MERGE_REQUEST_SOURCE_BRANCH_NAME: 'feat/fail2ban' } },
    { t: 'Fusion dans <code>main</code> (pipeline de branche sur main)', V: { CI_PIPELINE_SOURCE: 'push', CI_COMMIT_BRANCH: 'main', CI_DEFAULT_BRANCH: 'main' } },
    { t: 'Étiquette <code>v2.4.0</code> poussée', V: { CI_PIPELINE_SOURCE: 'push', CI_COMMIT_TAG: 'v2.4.0', CI_DEFAULT_BRANCH: 'main' } },
  ];
  const expect = V => names.map(n => { const j = cfg.jobs[n]; if (!Array.isArray(j.rules)) return { n, in: true, when: 'on_success' }; for (const r of j.rules) { if (r.if == null || CD.ciExpr(r.if, V)) return { n, in: r.when !== 'never', when: r.when || 'on_success' }; } return { n, in: false }; });
  const R = CTX.map(c => ({ c, exp: expect(c.V) })); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    const sel = new Set();
    b.innerHTML = `<div class="cd-g cd-g-split"><pre class="cd-g-code">${esc(src)}</pre><div><p class="cd-g-q">${r.c.t} : coche les tâches qui apparaîtront dans le pipeline.</p><div class="cd-g-chips" role="group" aria-label="Tâches">${names.map(n => `<button type="button" class="cd-g-chip" data-n="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join('')}</div><button type="button" class="btn cd-g-ok">Valider</button></div></div>`;
    b.querySelector('.cd-g-chips').addEventListener('click', e => { const t = e.target.closest('[data-n]'); if (!t || b.dataset.lock) return; const n = t.dataset.n; if (sel.has(n)) sel.delete(n); else sel.add(n); t.setAttribute('aria-pressed', sel.has(n)); t.classList.toggle('cd-g-on', sel.has(n)); });
    b.querySelector('.cd-g-ok').addEventListener('click', () => {
      if (b.dataset.lock) return; b.dataset.lock = 1; const good = r.exp.filter(x => x.in).map(x => x.n); const ok = good.length === sel.size && good.every(n => sel.has(n));
      b.querySelectorAll('[data-n]').forEach(x => { x.disabled = true; const g = good.includes(x.dataset.n); x.classList.add(g ? 'cd-g-right' : sel.has(x.dataset.n) ? 'cd-g-wrong' : 'cd-g-off'); });
      const man = r.exp.filter(x => x.in && x.when === 'manual').map(x => `<code>${x.n}</code>`);
      done(ok, `Le moteur de règles donne : ${good.length ? good.map(n => `<code>${n}</code>`).join(', ') : 'aucune tâche (pas de pipeline)'}.${man.length ? ` ${man.join(', ')} y figure en tâche <b>manuelle</b> (bouton ▶).` : ''} Une tâche sans <code>rules</code> est toujours ajoutée ; avec <code>rules</code>, c'est la <b>première</b> règle vraie qui décide, et aucune règle vraie signifie « pas dans le pipeline ».`);
    });
  }, solve, o.intro || 'Le fichier ne change pas ; seul le contexte du pipeline change. Les règles sont évaluées par le même moteur que la console GitLab.');
};

// ===================================================================== 4. La ligne fautive (YAML analysé par le moteur)
W.cdYamlLine = (el, o = {}, solve = () => {}) => {
  const R = (o.rounds || [
    { f: 'playbooks/web.yml', s: '- name: Frontal\n  hosts: web\n  tasks:\n    - name: Installer nginx\n      ansible.builtin.apt:\n        name: nginx\n       state: present\n', w: 'La clé <code>state</code> est décalée d\'un espace à gauche de <code>name</code> : pour YAML, elle ne peut plus appartenir au même dictionnaire. PyYAML le dit à sa façon : « did not find expected key ».' },
    { f: '.gitlab-ci.yml', s: 'stages:\n  - lint\n  - deploy\n\nansible-lint:\n  stage: lint\n  script:\n    - ansible-lint\n  tags: [ansible\n', w: 'Le crochet de la liste en ligne <code>[ansible</code> n\'est jamais refermé : l\'analyseur atteint la fin du fichier en cherchant <code>,</code> ou <code>]</code>.' },
    { f: 'inventaires/recette/hosts.yml', s: 'all:\n  children:\n    web:\n      hosts:\n        web-rec01:\n          ansible_host: 10.10.21.80\n    bdd:\n\thosts:\n        pg-recette:\n', w: 'Une <b>tabulation</b> en début de ligne : YAML n\'accepte que des espaces pour l\'indentation. Les éditeurs mal réglés en insèrent sans prévenir ; <code>yamllint</code> et l\'éditeur de pipeline les repèrent.' },
    { f: 'playbooks/bdd.yml', s: '- name: Base\n  hosts: bdd\n  tasks:\n    - name: Créer le rôle\n      community.postgresql.postgresql_user:\n        name: billetterie\n        password: "{{ vault_billetterie_db_password }}\n      become_user: postgres\n', w: 'Le guillemet ouvert avant <code>{{</code> n\'est jamais fermé : tout le reste du fichier devient une seule chaîne, jusqu\'à la fin. L\'erreur est signalée loin de la cause : remonte toujours vers la dernière chaîne ouverte.' },
  ]).map(r => { let line = 0, msg = ''; try { CD.yaml.parse(r.s); } catch (e) { line = e.ctxLine && (e.kind === 'quote' || e.kind === 'flow') ? e.ctxLine : e.line; msg = e.py || e.message; } return Object.assign({ line, msg }, r); }); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    const ls = r.s.replace(/\n$/, '').split('\n');
    b.innerHTML = `<div class="cd-g"><p class="cd-g-q">Le chargement de <code>${esc(r.f)}</code> échoue. Clique sur la ligne <b>où se trouve l'erreur</b>.</p><div class="cd-g-lines" role="group" aria-label="Lignes du fichier">${ls.map((l, k) => `<button type="button" class="cd-g-line" data-l="${k + 1}"><i>${k + 1}</i><code>${esc(l.replace(/\t/g, '→   ')) || ' '}</code></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const k = +t.dataset.l; const target = r.line; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (+x.dataset.l === target) x.classList.add('cd-g-right'); else if (x === t) x.classList.add('cd-g-wrong'); }); done(k === target, `Message de l'analyseur : <code>${esc(r.msg)}</code> (ligne ${target}). ${r.w}`); });
  }, solve, o.intro || 'Les messages et numéros de ligne sont ceux que produit l\'analyseur YAML du cours, le même que celui d\'Ansible.');
};

// ===================================================================== 5. Idempotent ou pas ?
W.cdIdem = (el, o = {}, solve = () => {}) => {
  const CH = ['ok au deuxième passage (idempotent)', 'changed à chaque passage', 'dépend de ce qui est déjà sur le serveur'];
  const R = sel(o, [
    { t: '- name: Installer nginx\n  ansible.builtin.apt:\n    name: nginx\n    state: present', a: 0, w: '<code>state: present</code> décrit un <b>état</b> : si le paquet est là, rien à faire. C\'est la forme idempotente par excellence.' },
    { t: '- name: Redémarrer fail2ban\n  ansible.builtin.command: systemctl restart fail2ban', a: 1, w: '<code>command</code> ne sait pas ce que fait la commande : il exécute et rapporte <code>changed</code> à chaque fois. Remplace-le par un handler <code>ansible.builtin.service</code> notifié seulement quand la configuration change.' },
    { t: '- name: Mettre à jour les paquets\n  ansible.builtin.apt:\n    name: nginx\n    state: latest', a: 2, w: '<code>state: latest</code> change le jour où une nouvelle version sort : la sortie dépend du dépôt Debian, pas de ton code. ansible-lint le signale (<code>package-latest</code>) ; en production, on fige les versions et on met à jour volontairement.' },
    { t: '- name: Ajouter le serveur NTP\n  ansible.builtin.shell: echo "server ntp.aurora.local" >> /etc/chrony/chrony.conf', a: 1, w: 'Chaque passage ajoute une ligne de plus : non seulement <code>changed</code> à chaque fois, mais un fichier qui grossit. <code>ansible.builtin.lineinfile</code> fait la même chose de façon idempotente.' },
    { t: '- name: Générer la clé du site\n  ansible.builtin.command:\n    cmd: openssl genrsa -out /etc/ssl/private/site.key 4096\n    creates: /etc/ssl/private/site.key', a: 0, w: '<code>creates:</code> rend la commande idempotente : si le fichier existe, la tâche est sautée (<code>ok</code>). Même effet avec <code>removes:</code> pour l\'inverse.' },
    { t: '- name: Déposer la configuration\n  ansible.builtin.template:\n    src: billetterie.conf.j2\n    dest: /etc/nginx/conf.d/billetterie.conf\n    mode: "0644"', a: 0, w: 'Le module calcule le rendu et compare avec le fichier en place : <code>changed</code> seulement s\'il diffère. Attention aux templates qui contiennent une date ou un compteur : ils redeviendraient non idempotents.' },
    { t: '- name: Serveur NTP d\'Aurora\n  ansible.builtin.lineinfile:\n    path: /etc/chrony/chrony.conf\n    line: server ntp.aurora.local', a: 0, w: '<code>lineinfile</code> vérifie d\'abord si la ligne est déjà là : présente, il ne fait rien (<code>ok</code>). C\'est la version déclarative du <code>echo &gt;&gt;</code> : le fichier ne grossit jamais.' },
  ]); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="cd-g"><pre class="cd-g-code">${esc(r.t)}</pre><p class="cd-g-q">On lance deux fois de suite le playbook sur un serveur déjà conforme. Cette tâche rapporte…</p><div class="cd-g-opts">${CH.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
    opt(r, b, done);
  }, solve, o.intro || 'L\'idempotence est la propriété centrale d\'Ansible : relancer ne doit rien casser ni rien changer.');
};
// ===================================================================== 6. D'où vient ce pipeline ? (variables prédéfinies)
W.cdSource = (el, o = {}, solve = () => {}) => {
  const SRC = ['Pipeline de branche (un push sur une branche)', 'Pipeline de requête de fusion', 'Pipeline d\'étiquette (une version marquée)'];
  const RULE = ['Vraie : la tâche est ajoutée', 'Fausse : la tâche n\'est pas ajoutée'];
  const R = sel(o, [
    { log: 'CI_PIPELINE_SOURCE=push\nCI_COMMIT_BRANCH=feat/fail2ban\nCI_DEFAULT_BRANCH=main\nCI_COMMIT_SHORT_SHA=4be1c07', q: 'Hugo vient de pousser son travail. D\'où vient ce pipeline ?', o: SRC, a: 0, w: '<code>CI_PIPELINE_SOURCE=push</code> et <code>CI_COMMIT_BRANCH</code> est définie : c\'est un pipeline de <b>branche</b>, ici une branche de travail. <code>CI_DEFAULT_BRANCH</code> vaut toujours <code>main</code>, quel que soit le pipeline.' },
    { log: 'CI_PIPELINE_SOURCE=merge_request_event\nCI_MERGE_REQUEST_IID=2\nCI_MERGE_REQUEST_SOURCE_BRANCH_NAME=feat/fail2ban\nCI_MERGE_REQUEST_TARGET_BRANCH_NAME=main\nCI_DEFAULT_BRANCH=main', q: 'Même branche, après l\'ouverture de la requête de fusion !2. D\'où vient ce pipeline ?', o: SRC, a: 1, w: '<code>merge_request_event</code> : pipeline de <b>requête de fusion</b>. Remarque l\'absence de <code>CI_COMMIT_BRANCH</code> : la branche se lit dans <code>CI_MERGE_REQUEST_SOURCE_BRANCH_NAME</code>. Ce détail décide de bien des <code>rules</code>.' },
    { log: 'CI_PIPELINE_SOURCE=push\nCI_COMMIT_TAG=v2.4.0\nCI_DEFAULT_BRANCH=main\nCI_COMMIT_SHORT_SHA=9d03a1e', q: 'Karim a marqué une version. D\'où vient ce pipeline ?', o: SRC, a: 2, w: 'Une <b>étiquette</b> (tag git, ici <code>v2.4.0</code>) est un nom fixe posé sur un commit pour marquer une version. Son pipeline a <code>CI_COMMIT_TAG</code> et <b>pas</b> de <code>CI_COMMIT_BRANCH</code>.' },
    { log: 'rules:\n  - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH\n\n# pipeline de requête de fusion\nCI_PIPELINE_SOURCE=merge_request_event\nCI_MERGE_REQUEST_SOURCE_BRANCH_NAME=feat/fail2ban\nCI_DEFAULT_BRANCH=main', q: 'Cette règle est-elle vraie dans ce pipeline ?', o: RULE, a: 1, w: '<code>CI_COMMIT_BRANCH</code> n\'existe pas dans un pipeline de requête de fusion : la comparaison avec <code>main</code> est fausse, la tâche n\'est pas ajoutée.' },
    { log: 'rules:\n  - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH\n\n# après la fusion de !2 dans main\nCI_PIPELINE_SOURCE=push\nCI_COMMIT_BRANCH=main\nCI_DEFAULT_BRANCH=main', q: 'Et dans le pipeline qui suit la fusion ?', o: RULE, a: 0, w: 'La fusion crée un commit sur <code>main</code>, donc un pipeline de branche où <code>CI_COMMIT_BRANCH=main</code> : la règle est vraie. C\'est ainsi qu\'on réserve le déploiement au code fusionné.' },
  ]); el._cd = R;
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="cd-g"><pre class="cd-g-log">${esc(r.log)}</pre><p class="cd-g-q">${r.q}</p><div class="cd-g-opts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
    opt(r, b, done);
  }, solve, o.intro || 'Chaque manche montre les variables que GitLab a données à une tâche (comme un <code>env | grep ^CI_</code> dans son script).');
};
})(typeof window !== 'undefined' ? window : globalThis);
