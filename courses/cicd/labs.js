/* Uptime · Ansible et CI/CD — les 8 missions (G.LABS).
   Chaque mission part d'un état d'Aurora reconstruit de façon déterministe (étapes stage1..stage7 : les fichiers et les
   serveurs tels que les missions précédentes les ont laissés). Les missions 1 à 5 et 8 se résolvent entièrement au terminal
   adm-ql01 (champ solution rejoué par ENGINE.exec) ; les missions 6 et 7 se font dans la console GitLab ou au terminal (glab).
   Les objectifs lisent l'état réel : fichiers, dépôt git, serveurs gérés, projet GitLab (pipelines, environnements, réglages). */
(function (G) {
'use strict';
const CD = G.CICD; const A = CD.api; const { FS, REPO, HOME } = CD; const G0 = CD.git;
const RT = 'adm-ql01';
const VAULT_PW = CD.VAULT_PW = 'tR7#mQ2v-Aurora-Vault';
const ENG = G.ENGINE; // référence gardée : G.ENGINE est remplacé quand un autre cours se charge

// ===================================================================== contenus de référence (le dépôt « tel qu'il doit être »)
const K = CD.K = {};
K.CMDB = `nom;adresse;environnement;role;os;contact
web-rec01;10.10.21.80;recette;frontal billetterie;Debian 13;Sofiane
pg-recette;10.20.0.71;recette;PostgreSQL billetterie;Debian 13;Sofiane
web01;10.10.20.80;prod;frontal billetterie;Debian 13;Quentin
web02;10.10.20.81;prod;frontal billetterie;Debian 13;Quentin
pg01;10.20.0.70;prod;PostgreSQL billetterie;Debian 13;Quentin
SRV-FICHIERS01;10.10.20.30;prod;serveur de fichiers;Windows Server 2025;Karim
`;
K.INV_REC = `---
all:
  children:
    web:
      hosts:
        web-rec01:
          ansible_host: 10.10.21.80
    bdd:
      hosts:
        pg-recette:
          ansible_host: 10.20.0.71
`;
K.INV_PROD = `---
all:
  children:
    web:
      hosts:
        web01:
          ansible_host: 10.10.20.80
        web02:
          ansible_host: 10.10.20.81
    bdd:
      hosts:
        pg01:
          ansible_host: 10.20.0.70
`;
K.INV_PROD_WIN = K.INV_PROD + `    windows:
      hosts:
        srv-fichiers01:
          ansible_host: 10.10.20.30
`;
K.GV_ALL = `---
ansible_user: ansible
`;
K.INDEX = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Billetterie Aurora</title></head>
<body>
<h1>Billetterie Aurora</h1>
<p>Achetez vos places pour les matchs à domicile.</p>
</body>
</html>
`;
K.TPL_M2 = `# {{ ansible_managed }}
server {
    listen 80;
    server_name {{ site_nom }};
    root /var/www/billetterie;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
`;
K.PB_WEB_M2 = `---
- name: Frontal de la billetterie
  hosts: web
  become: true
  vars:
    site_nom: billetterie-recette.aurora-sport.fr

  tasks:
    - name: Installer nginx
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true

    - name: Créer la racine du site
      ansible.builtin.file:
        path: /var/www/billetterie
        state: directory
        mode: "0755"

    - name: Déposer la page d'accueil
      ansible.builtin.copy:
        src: index.html
        dest: /var/www/billetterie/index.html
        mode: "0644"

    - name: Configurer le site
      ansible.builtin.template:
        src: billetterie.conf.j2
        dest: /etc/nginx/conf.d/billetterie.conf
        mode: "0644"
      notify: Recharger nginx

    - name: Désactiver le site par défaut
      ansible.builtin.file:
        path: /etc/nginx/sites-enabled/default
        state: absent
      notify: Recharger nginx

    - name: Démarrer nginx au boot
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true

  handlers:
    - name: Recharger nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded
`;
// rôle billetterie (mission 3)
K.R_DEFAULTS = `---
billetterie_server_name: billetterie.aurora-sport.fr
billetterie_root: /var/www/billetterie
billetterie_max_body: 10m
`;
K.R_TASKS = `---
- name: Installer nginx
  ansible.builtin.apt:
    name: nginx
    state: present
    update_cache: true

- name: Créer la racine du site
  ansible.builtin.file:
    path: "{{ billetterie_root }}"
    state: directory
    mode: "0755"

- name: Déposer la page d'accueil
  ansible.builtin.copy:
    src: index.html
    dest: "{{ billetterie_root }}/index.html"
    mode: "0644"

- name: Configurer le site
  ansible.builtin.template:
    src: billetterie.conf.j2
    dest: /etc/nginx/conf.d/billetterie.conf
    mode: "0644"
  notify: Recharger nginx
  tags: config

- name: Désactiver le site par défaut
  ansible.builtin.file:
    path: /etc/nginx/sites-enabled/default
    state: absent
  notify: Recharger nginx
  tags: config

- name: Démarrer nginx au boot
  ansible.builtin.service:
    name: nginx
    state: started
    enabled: true
`;
K.R_HANDLERS = `---
- name: Recharger nginx
  ansible.builtin.service:
    name: nginx
    state: reloaded
`;
K.R_TPL = `# {{ ansible_managed }}
server {
    listen 80;
    server_name {{ billetterie_server_name }};
    root {{ billetterie_root }};
    index index.html;
    client_max_body_size {{ billetterie_max_body }};

    location / {
        try_files $uri $uri/ =404;
    }
}
`;
K.R_TPL_V2 = K.R_TPL.replace('    client_max_body_size {{ billetterie_max_body }};\n', '    client_max_body_size {{ billetterie_max_body }};\n    add_header Content-Security-Policy "{{ billetterie_csp }}" always;\n');
K.GV_WEB_REC = `---
billetterie_server_name: billetterie-recette.aurora-sport.fr
`;
K.GV_WEB_PROD = `---
billetterie_server_name: billetterie.aurora-sport.fr
`;
K.PB_WEB_M3 = `---
- name: Frontal de la billetterie
  hosts: web
  become: true
  roles:
    - billetterie
`;
K.PB_WEB_M7 = `---
- name: Frontal de la billetterie
  hosts: web
  become: true
  serial: 1
  max_fail_percentage: 0
  roles:
    - billetterie

  post_tasks:
    - name: Vérifier que le site répond
      ansible.builtin.uri:
        url: "http://{{ ansible_host }}/"
        status_code: 200
`;
// base de données (mission 4)
K.REQS = `---
collections:
  - name: community.postgresql
    version: ">=4.1.0"
  - name: ansible.posix
`;
K.REQS_WIN = K.REQS + `  - name: ansible.windows
`;
K.PB_BDD_SOF = `---
- name: Base de données de la billetterie
  hosts: bdd
  become: true
  tasks:
    - name: Installer le pilote Python de PostgreSQL
      ansible.builtin.apt:
        name: python3-psycopg2
        state: present

    - name: Créer le rôle applicatif
      community.postgresql.postgresql_user:
        name: billetterie
        password: "{{ billetterie_db_password }}"
      become_user: postgres
`;
K.PB_BDD = K.PB_BDD_SOF.replace('      become_user: postgres\n', '      become_user: postgres\n      no_log: true\n');
K.GV_BDD_CLAIR = `---
billetterie_db_password: Rct-4f9!kq2x
`;
K.DB_PW_NEW = 'Kp4!vXr8-Rct2026';
K.GV_BDD_VARS = `---
billetterie_db_password: "{{ vault_billetterie_db_password }}"
`;
K.GV_BDD_VAULT = `---
vault_billetterie_db_password: "${K.DB_PW_NEW}"
`;
// pipeline (missions 5 à 8)
const CI_HEAD = `stages:
  - lint
  - test
  - deploy

default:
  image: registry.aurora.local/outils/ansible:2.22
  tags:
    - ansible

yamllint:
  stage: lint
  script:
    - yamllint .

ansible-lint:
  stage: lint
  script:
    - ansible-galaxy collection install -r collections/requirements.yml
    - ansible-lint
`;
const CI_LEAKS = `
gitleaks:
  stage: lint
  script:
    - gitleaks dir . --redact --no-banner
`;
const CI_TEST = `
syntaxe:
  stage: test
  script:
    - ansible-playbook -i inventaires/recette playbooks/web.yml --syntax-check
`;
const CI_REC = v => `
deploy_recette:
  stage: deploy
  script:
    - ansible-playbook -i inventaires/recette playbooks/web.yml${v ? ' --vault-password-file "$ANSIBLE_VAULT_PASSWORD"' : ''}
  environment:
    name: recette
    url: http://billetterie-recette.aurora-sport.fr
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
`;
const CI_PROD = pb => `
deploy_prod:
  stage: deploy
  needs:
    - deploy_recette
  tags:
    - prod
  script:
${pb === 'site.yml' ? '    - ansible-galaxy collection install -r collections/requirements.yml\n' : ''}    - ansible-playbook -i inventaires/prod playbooks/${pb} --vault-password-file "$ANSIBLE_VAULT_PASSWORD"
  environment:
    name: production
    url: http://billetterie.aurora-sport.fr
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual
`;
K.CI_M5 = CI_HEAD + CI_TEST + CI_REC(false);
K.CI_M6 = CI_HEAD + CI_LEAKS + CI_TEST + CI_REC(true);
K.CI_M7 = K.CI_M6 + CI_PROD('web.yml');
K.CI_M8 = K.CI_M6 + CI_PROD('site.yml');
// fail2ban (mission 6)
K.PB_SECU_HUGO = `---
- name: Durcissement SSH avec fail2ban
  hosts: all
  become: true
  tasks:
    - name: Installer fail2ban
      ansible.builtin.apt:
        name: fail2ban
        state: present

    - name: Configurer la prison sshd
      ansible.builtin.copy:
        dest: /etc/fail2ban/jail.d/sshd.local
        content: |
          [sshd]
          enabled = true
          maxretry = 5
          bantime = 1h
        mode: "0644"

    - name: Prévenir le canal de supervision
      ansible.builtin.copy:
        dest: /etc/fail2ban/action.d/mattermost.local
        content: |
          [Init]
          token = {{ fail2ban_webhook_token }}
        mode: "0600"

    - name: Redémarrer fail2ban
      ansible.builtin.command: systemctl restart fail2ban
`;
K.PB_SECU = `---
- name: Durcissement SSH avec fail2ban
  hosts: all
  become: true
  tasks:
    - name: Installer fail2ban
      ansible.builtin.apt:
        name: fail2ban
        state: present

    - name: Configurer la prison sshd
      ansible.builtin.copy:
        dest: /etc/fail2ban/jail.d/sshd.local
        content: |
          [sshd]
          enabled = true
          maxretry = 5
          bantime = 1h
        mode: "0644"
      notify: Redémarrer fail2ban

    - name: Prévenir le canal de supervision
      ansible.builtin.copy:
        dest: /etc/fail2ban/action.d/mattermost.local
        content: |
          [Init]
          token = {{ fail2ban_webhook_token }}
        mode: "0600"
      no_log: true
      notify: Redémarrer fail2ban

  handlers:
    - name: Redémarrer fail2ban
      ansible.builtin.service:
        name: fail2ban
        state: restarted
`;
K.TOKEN_OLD = '8f3kq9zt2mxa7b1c5d0e';
K.TOKEN_NEW = 'w4Hn7c2LpQe9xZt1Kr6m';
// Windows et GitHub Actions (mission 8)
K.GV_WIN_VAULT = `---
vault_ansible_password: "${CD.WINPW}"
`;
K.GV_WIN = `---
ansible_connection: winrm
ansible_port: 5986
ansible_winrm_transport: ntlm
ansible_winrm_server_cert_validation: validate
ansible_user: svc-ansible@AURORA.LOCAL
ansible_password: "{{ vault_ansible_password }}"
`;
K.PB_FICHIERS = `---
- name: Serveur de fichiers du siège
  hosts: windows
  tasks:
    - name: Installer le gestionnaire de ressources du serveur de fichiers
      ansible.windows.win_feature:
        name: FS-Resource-Manager
        state: present
        include_management_tools: true

    - name: Créer le dossier partagé de la billetterie
      ansible.windows.win_file:
        path: 'D:\\Partages\\Billetterie'
        state: directory
`;
K.PB_SITE = `---
- name: Frontaux web
  ansible.builtin.import_playbook: web.yml

- name: Serveur de fichiers
  ansible.builtin.import_playbook: fichiers.yml
`;
K.GHA = `name: Ansible

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  lint:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v5
      - name: Installer les outils
        run: pip install ansible-core==2.22.1 ansible-lint
      - name: Contrôler le code Ansible
        run: ansible-lint

  deploy:
    needs: lint
    if: github.ref == 'refs/heads/main'
    runs-on: [self-hosted, prod]
    environment: production
    steps:
      - uses: actions/checkout@v5
      - name: Déployer
        env:
          VAULT_PASS: \${{ secrets.ANSIBLE_VAULT_PASSWORD }}
        run: |
          printf '%s' "$VAULT_PASS" > "$RUNNER_TEMP/vault"
          ansible-playbook -i inventaires/prod playbooks/site.yml --vault-password-file "$RUNNER_TEMP/vault"
`;

// ===================================================================== étapes : l'état d'Aurora après chaque mission
const conv = (L, pb, o) => CD.converge(L, pb, o);
const quiet = (L, fn) => { const ev = L.ev; fn(); L.ev = []; return ev; };
function stage1(L) {
  CD.histCommit(L, { 'docs/cmdb-serveurs.csv': K.CMDB }, 'Extrait de la CMDB pour l\'inventaire Ansible', 'karim', { dt: 3600 });
  CD.histCommit(L, { 'inventaires/recette/hosts.yml': K.INV_REC, 'inventaires/recette/group_vars/all.yml': K.GV_ALL, 'inventaires/prod/hosts.yml': K.INV_PROD, 'inventaires/prod/group_vars/all.yml': K.GV_ALL }, 'Inventaires de recette et de production', 'quentin');
}
function nginxByHand(L) { CD.aptInstall(L.H['web-rec01'], 'nginx'); }
function stage2(L) {
  CD.histCommit(L, { 'playbooks/files/index.html': K.INDEX }, 'Page d\'accueil de la billetterie', 'sofiane');
  CD.histCommit(L, { 'playbooks/web.yml': K.PB_WEB_M2, 'playbooks/templates/billetterie.conf.j2': K.TPL_M2 }, 'Playbook du frontal de la billetterie', 'quentin');
  conv(L, 'playbooks/web.yml');
}
function stage3(L) {
  CD.writeRepo(L, { 'playbooks/files': null, 'playbooks/templates': null });
  CD.histCommit(L, { 'roles/billetterie/defaults/main.yml': K.R_DEFAULTS, 'roles/billetterie/tasks/main.yml': K.R_TASKS, 'roles/billetterie/handlers/main.yml': K.R_HANDLERS, 'roles/billetterie/templates/billetterie.conf.j2': K.R_TPL, 'roles/billetterie/files/index.html': K.INDEX, 'roles/billetterie/meta/main.yml': '---\ngalaxy_info:\n  author: Équipe infrastructure Aurora\n  description: Frontal nginx de la billetterie\n  license: proprietary\n  min_ansible_version: "2.18"\ndependencies: []\n', 'inventaires/recette/group_vars/web.yml': K.GV_WEB_REC, 'inventaires/prod/group_vars/web.yml': K.GV_WEB_PROD, 'playbooks/web.yml': K.PB_WEB_M3, 'playbooks/files/index.html': null, 'playbooks/templates/billetterie.conf.j2': null }, 'Rôle billetterie et variables par environnement', 'quentin');
  conv(L, 'playbooks/web.yml', { inv: ['inventaires/recette'] });
}
function stage4pre(L) {
  CD.histCommit(L, { 'collections/requirements.yml': K.REQS, 'playbooks/bdd.yml': K.PB_BDD_SOF, 'inventaires/recette/group_vars/bdd.yml': K.GV_BDD_CLAIR }, 'Rôle PostgreSQL de la billetterie (recette)', 'sofiane');
}
function stage4(L) {
  FS.write(L.fs, REPO + '/.vault_pass', VAULT_PW + '\n', '0600');
  const vault = CD.vault.encrypt(L, K.GV_BDD_VAULT, VAULT_PW);
  CD.histCommit(L, { 'inventaires/recette/group_vars/bdd.yml': null, 'inventaires/recette/group_vars/bdd/vars.yml': K.GV_BDD_VARS, 'inventaires/recette/group_vars/bdd/vault.yml': vault, 'playbooks/bdd.yml': K.PB_BDD }, 'Mot de passe PostgreSQL chiffré avec ansible-vault et renouvelé', 'quentin');
  quiet(L, () => CD.galaxy.collInstall(L.fs, CD.loadCfg(L.fs, REPO, {}), [['community.postgresql'], ['ansible.posix']], { cwd: REPO }, null));
  conv(L, 'playbooks/bdd.yml', { inv: ['inventaires/recette'], vaultPws: [VAULT_PW] });
}
function stage5(L) {
  CD.histCommit(L, { '.gitlab-ci.yml': K.CI_M5 }, 'Pipeline GitLab CI : contrôle et déploiement de la recette', 'quentin');
  const sha = L.gl.refs.main; const mr = { iid: ++L.gl.seq.mr, title: 'Pipeline GitLab CI : contrôle et déploiement de la recette', desc: '', src: 'ci/pipeline', tgt: 'main', state: 'merged', author: 'quentin', at: CD.time.now(L) - 1800, updated: CD.time.now(L), approvals: [], pipes: [], sha, notes: [], mergedBy: 'quentin', mergeSha: sha, removeSource: true };
  L.gl.mrs.push(mr); const p = CD.createPipeline(L, 'main', sha, 'push', null, 'quentin'); if (p) mr.pipes.push(p.id);
  L.ev = [];
}
function stage6(L) {
  CD.histCommit(L, { '.gitlab-ci.yml': K.CI_M6 }, 'Pipeline : détection de secrets avec gitleaks', 'karim');
  CD.histCommit(L, { 'playbooks/securite.yml': K.PB_SECU, 'inventaires/recette/group_vars/all.yml': K.GV_ALL + 'fail2ban_webhook_token: ' + CD.vault.encrypt(L, K.TOKEN_NEW, VAULT_PW).replace(/\n$/, '').split('\n').reduce((s, l, i) => s + (i ? '\n' : '!vault |\n') + '  ' + l, '') + '\n' }, 'fail2ban sur tous les serveurs (jeton de supervision chiffré)', 'hugo');
  L.gl.mrs.push({ iid: ++L.gl.seq.mr, title: 'Ajout de fail2ban sur tous les serveurs', desc: '', src: 'feat/fail2ban', tgt: 'main', state: 'merged', author: 'hugo', at: CD.time.now(L) - 7200, updated: CD.time.now(L), approvals: ['quentin'], approvalsAtMerge: ['quentin'], pipes: [], sha: L.gl.refs.main, notes: [], mergedBy: 'quentin', mergeSha: L.gl.refs.main, pipeAtMerge: 'success', removeSource: true });
  Object.assign(L.gl.settings, { mustSucceed: true, approvals: 1 });
  L.gl.protected = [{ name: 'main', merge: 'maintainers', push: 'none', force: false }];
  L.gl.vars.push({ key: 'ANSIBLE_VAULT_PASSWORD', value: VAULT_PW, type: 'file', protected: true, masked: true, scope: '*', desc: 'Mot de passe ansible-vault de l\'équipe', hidden: false });
  CD.createPipeline(L, 'main', L.gl.refs.main, 'push', null, 'quentin'); L.ev = [];
}
const RUNNER_PROD = () => ({ id: 9, token: 't3_Pr0dWx', desc: 'runner-prod', tags: ['prod'], untagged: false, protected: false, paused: false, executor: 'docker', host: 'srv-runner02', reach: ['prod'], ip: '10.10.20.96', shared: false });
function stage7pre(L) {
  L.gl.runners.push(RUNNER_PROD());
  CD.histCommit(L, { '.gitlab-ci.yml': K.CI_M7, 'playbooks/web.yml': K.PB_WEB_M7 }, 'Déploiement progressif en production (serial: 1)', 'sofiane');
  const pA = CD.createPipeline(L, 'main', L.gl.refs.main, 'push', null, 'sofiane'); L.clock += 300;
  CD.jobPlay(L, CD.api.job(pA, 'deploy_prod').id, 'sofiane'); L.clock += 3600 * 20;
  return pA;
}
function stage7v2(L) {
  CD.histCommit(L, { 'roles/billetterie/templates/billetterie.conf.j2': K.R_TPL_V2, 'inventaires/recette/group_vars/web.yml': K.GV_WEB_REC + 'billetterie_csp: "default-src \'self\'"\n' }, 'Billetterie : en-tête Content-Security-Policy', 'sofiane');
  return CD.createPipeline(L, 'main', L.gl.refs.main, 'push', null, 'sofiane');
}
function stage7(L) {
  const pA = stage7pre(L);
  const pe = { name: 'production', deploy: 'maintainers', approvers: 'maintainers', required: 1 }; L.gl.protEnvs.push(pe);
  L.gl.runners.find(r => r.desc === 'runner-prod').protected = true;
  // correctif de Sofiane après le retour arrière : la variable existe aussi en production
  CD.histCommit(L, { 'roles/billetterie/templates/billetterie.conf.j2': K.R_TPL_V2, 'inventaires/recette/group_vars/web.yml': K.GV_WEB_REC + 'billetterie_csp: "default-src \'self\'"\n', 'inventaires/prod/group_vars/web.yml': K.GV_WEB_PROD + 'billetterie_csp: "default-src \'self\'"\n' }, 'Billetterie : en-tête CSP défini aussi en production', 'sofiane');
  const pC = CD.createPipeline(L, 'main', L.gl.refs.main, 'push', null, 'sofiane'); const j = CD.api.job(pC, 'deploy_prod');
  const d = CD.depById(L, j.dep); if (d && d.dep.status === 'blocked') CD.depApprove(L, d.dep.id, 'quentin', 'approved');
  CD.jobPlay(L, j.id, 'quentin'); L.clock += 3600 * 2; L.ev = []; return pA;
}
const STAGES = [stage1, s => { nginxByHand(s); stage2(s); }, stage3, s => { stage4pre(s); stage4(s); }, stage5, stage6, stage7];
const upTo = (L, n) => { for (let k = 0; k < n; k++) STAGES[k](L); L.ev = []; L.runs = 0; };
CD.stages = { upTo, stage7pre, stage7v2 };

// ===================================================================== prédicats utilitaires
const evs = (L, n, f) => A.evs(L, n, f);
const pbRuns = (L, file, f) => evs(L, 'playbook', e => e.file === file && !e.ci && (!f || f(e)));
const recapOK = e => Object.values(e.stats).every(s => !s.failed && !s.unreachable);
const changedSum = e => Object.values(e.stats).reduce((a, s) => a + s.changed, 0);
const hv = (L, inv, h) => { try { return A.inv(L, inv).hostVars(h) || {}; } catch (e) { return {}; } };
const grp = (L, inv, g) => { try { const r = A.inv(L, inv).inv; return r.groups[g] ? CD.inv.groupHosts(r, g) : []; } catch (e) { return []; } };
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const hostAddr = (L, inv, h) => { try { const r = A.inv(L, inv).inv; return r.hosts[h] && r.hosts[h].vars.ansible_host; } catch (e) { return null; } };
const tasksOf = (L, rel) => { const d = A.yaml(L, rel); if (!Array.isArray(d)) return []; const out = []; const walk = l => (l || []).forEach(t => { if (t && typeof t === 'object') { if (t.block) walk(t.block); else out.push(t); } }); d.forEach(pl => { if (pl && typeof pl === 'object') { walk(pl.tasks); walk(pl.pre_tasks); walk(pl.post_tasks); walk(pl.handlers); } }); return out; };
const actionOf = t => Object.keys(t).find(k => !CD._.TASK_KW.has(k));
const conf = (L, h) => FS.read(L.H[h].fs, '/etc/nginx/conf.d/billetterie.conf') || '';
const committedMain = (L, rel, re) => { const t = A.remoteTree(L, 'main'); return rel in t && (!re || re.test(t[rel])); };
const lastMainPipe = L => A.lastPipe(L, 'main', p => !p.mr);
const depOK = (L, env, f) => { const e = A.env(L, env); return !!e && e.deps.some(d => d.status === 'success' && (!f || f(d))); };

// ===================================================================== missions
const LABS = [
// ===================================================================== 1
{
  id: 'cicd-1', n: 1, title: 'Recenser le parc : les inventaires', level: 'Fondation', mins: 20,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) { CD.histCommit(L, { 'docs/cmdb-serveurs.csv': K.CMDB }, 'Extrait de la CMDB pour l\'inventaire Ansible', 'karim', { dt: 3600 }); },
  brief: `<p>Karim a déposé dans le dépôt <code>~/infra-serveurs</code> un extrait de la CMDB (<code>docs/cmdb-serveurs.csv</code>). Avant d'automatiser quoi que ce soit, Ansible doit savoir <b>quels serveurs existent et comment les joindre</b>.</p>
<ul><li>Un inventaire YAML par environnement : <code>inventaires/recette/hosts.yml</code> et <code>inventaires/prod/hosts.yml</code>, avec les groupes <code>web</code> et <code>bdd</code> et l'adresse de chaque serveur Linux (le serveur Windows viendra plus tard).</li>
<li>Le compte de connexion <code>ansible</code> est commun à tous les serveurs : déclare-le <b>une seule fois</b> par environnement dans <code>group_vars/all.yml</code>, pas sur chaque hôte.</li>
<li>Vérifie avec <code>ansible-inventory --graph</code>, puis teste la connexion avec le module <code>ansible.builtin.ping</code> sur les deux environnements.</li>
<li>Versionne les inventaires dans un commit sur <code>main</code> (pas encore de push).</li></ul>
<p>Écris les fichiers avec <code>nano</code> ou avec <code>cat &gt; fichier &lt;&lt;'EOF'</code>.</p>`,
  objectives: [
    { t: 'Inventaire de recette : groupe web = web-rec01, groupe bdd = pg-recette, avec leurs adresses', c: L => sameSet(grp(L, 'inventaires/recette/hosts.yml', 'web'), ['web-rec01']) && sameSet(grp(L, 'inventaires/recette/hosts.yml', 'bdd'), ['pg-recette']) && hostAddr(L, 'inventaires/recette/hosts.yml', 'web-rec01') === '10.10.21.80' && hostAddr(L, 'inventaires/recette/hosts.yml', 'pg-recette') === '10.20.0.71' },
    { t: 'Inventaire de production : web = web01 et web02, bdd = pg01, avec leurs adresses', c: L => sameSet(grp(L, 'inventaires/prod/hosts.yml', 'web'), ['web01', 'web02']) && sameSet(grp(L, 'inventaires/prod/hosts.yml', 'bdd'), ['pg01']) && hostAddr(L, 'inventaires/prod/hosts.yml', 'web01') === '10.10.20.80' && hostAddr(L, 'inventaires/prod/hosts.yml', 'web02') === '10.10.20.81' && hostAddr(L, 'inventaires/prod/hosts.yml', 'pg01') === '10.20.0.70' },
    { t: 'ansible_user: ansible déclaré une seule fois par environnement, dans group_vars/all.yml', c: L => ['recette', 'prod'].every(e => { const f = A.yaml(L, `inventaires/${e}/group_vars/all.yml`); const h = A.file(L, `inventaires/${e}/hosts.yml`) || ''; return f && f.ansible_user === 'ansible' && !/ansible_user/.test(h); }) && hv(L, 'inventaires/prod', 'web02').ansible_user === 'ansible' },
    { t: 'Connexion vérifiée : ping réussi sur les deux serveurs de recette', c: L => A.ev(L, 'adhoc', e => /ping$/.test(e.mod) && ['web-rec01', 'pg-recette'].every(h => e.results.some(r => r.h === h && r.ok))) },
    { t: 'Connexion vérifiée : ping réussi sur les trois serveurs Linux de production', c: L => A.ev(L, 'adhoc', e => /ping$/.test(e.mod) && ['web01', 'web02', 'pg01'].every(h => e.results.some(r => r.h === h && r.ok))) },
    { t: 'Les deux inventaires sont versionnés dans un commit sur main, arbre de travail propre', c: L => L.git.branch === 'main' && ['inventaires/recette/hosts.yml', 'inventaires/recette/group_vars/all.yml', 'inventaires/prod/hosts.yml', 'inventaires/prod/group_vars/all.yml'].every(f => A.committed(L, f)) && A.clean(L) },
  ],
  hints: [
    'Commence par lire la source : <code>cat docs/cmdb-serveurs.csv</code>. Le fichier <code>ansible.cfg</code> pointe déjà vers <code>inventaires/recette/hosts.yml</code> : c\'est l\'inventaire par défaut.',
    'Un inventaire YAML commence par <code>all:</code>, puis <code>children:</code> pour les groupes, chacun avec <code>hosts:</code> ; chaque hôte peut porter <code>ansible_host: &lt;adresse&gt;</code>. Indente avec des espaces, jamais des tabulations.',
    '<code>group_vars/all.yml</code> se place <b>à côté</b> de <code>hosts.yml</code> (dans <code>inventaires/recette/</code>) : Ansible le charge pour tous les hôtes de cet inventaire. Contenu : <code>ansible_user: ansible</code>.',
    'Tests : <code>ansible-inventory --graph</code>, <code>ansible all -m ansible.builtin.ping</code>, puis <code>ansible -i inventaires/prod all -m ansible.builtin.ping</code>. Enfin <code>git add inventaires</code> et <code>git commit -m "…"</code>.',
  ],
  solution: { [RT]: `cat docs/cmdb-serveurs.csv
cat ansible.cfg
mkdir -p inventaires/recette/group_vars inventaires/prod/group_vars
cat > inventaires/recette/hosts.yml <<'EOF'
${K.INV_REC}EOF
cat > inventaires/recette/group_vars/all.yml <<'EOF'
${K.GV_ALL}EOF
cat > inventaires/prod/hosts.yml <<'EOF'
${K.INV_PROD}EOF
cp inventaires/recette/group_vars/all.yml inventaires/prod/group_vars/all.yml
ansible-inventory --graph
ansible-inventory -i inventaires/prod --graph
ansible all -m ansible.builtin.ping
ansible -i inventaires/prod all -m ansible.builtin.ping
ansible -i inventaires/prod web -m ansible.builtin.command -a "nginx -v"
git status
git add inventaires
git commit -m "Inventaires de recette et de production"
git log --oneline` },
},
// ===================================================================== 2
{
  id: 'cicd-2', n: 2, title: 'Premier playbook : le frontal de recette', level: 'Fondation', mins: 25,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) { stage1(L); nginxByHand(L); CD.histCommit(L, { 'playbooks/files/index.html': K.INDEX }, 'Page d\'accueil de la billetterie', 'sofiane'); },
  brief: `<p>Sofiane a installé nginx à la main sur <code>web-rec01</code> la semaine dernière : il sert toujours la page « Welcome to nginx! ». On reprend la main <b>par le code</b>.</p>
<ul><li>Écris <code>playbooks/web.yml</code> (hôtes du groupe <code>web</code>, <code>become: true</code>) : nginx installé, racine <code>/var/www/billetterie</code>, page <code>index.html</code> (fournie dans <code>playbooks/files/</code>), configuration du site générée par un template Jinja2 <code>playbooks/templates/billetterie.conf.j2</code> vers <code>/etc/nginx/conf.d/billetterie.conf</code> pour le nom <code>billetterie-recette.aurora-sport.fr</code>, site par défaut désactivé.</li>
<li>Modules en nom complet (<code>ansible.builtin.…</code>), chaque tâche nommée. Les changements de configuration <b>notifient un handler</b> qui recharge nginx (jamais de redémarrage).</li>
<li>Avant d'appliquer : <code>--check --diff</code>. Après : relance le playbook pour prouver qu'il est <b>idempotent</b> (<code>changed=0</code>).</li>
<li>Termine par un commit.</li></ul>`,
  objectives: [
    { t: 'playbooks/web.yml : toutes les tâches sont nommées et utilisent des modules en nom complet (FQCN)', c: L => { const ts = tasksOf(L, 'playbooks/web.yml'); return ts.length >= 4 && ts.every(t => t.name && /^ansible\.builtin\./.test(actionOf(t) || '')); } },
    { t: 'Simulation --check --diff lancée avant la première application réelle', c: L => { const r = pbRuns(L, 'playbooks/web.yml'); const real = r.findIndex(e => !e.check && changedSum(e) > 0); const chk = r.findIndex(e => e.check && e.diff); return chk >= 0 && real >= 0 && chk < real; } },
    { t: 'web-rec01 sert la page de la billetterie pour billetterie-recette.aurora-sport.fr (HTTP 200)', c: L => { const r = A.http(L, 'web-rec01', '/', 'billetterie-recette.aurora-sport.fr'); return r.code === 200 && /Billetterie Aurora/.test(r.body) && /server_name\s+billetterie-recette\.aurora-sport\.fr/.test(conf(L, 'web-rec01')); } },
    { t: 'Site par défaut désactivé et configuration nginx valide sur web-rec01', c: L => !L.H['web-rec01'].fs['/etc/nginx/sites-enabled/default'] && A.nginxOk(L, 'web-rec01') && A.svcUp(L, 'web-rec01', 'nginx') },
    { t: 'nginx rechargé par le handler, jamais redémarré', c: L => L.H['web-rec01'].reloads >= 1 && L.H['web-rec01'].restarts === 0 },
    { t: 'Idempotence prouvée : une relance réelle du playbook termine avec changed=0', c: L => { const r = pbRuns(L, 'playbooks/web.yml', e => !e.check); const k = r.findIndex(e => changedSum(e) > 0); return k >= 0 && r.slice(k + 1).some(e => recapOK(e) && changedSum(e) === 0 && Object.keys(e.stats).includes('web-rec01')); } },
    { t: 'Playbook et template versionnés dans un commit', c: L => A.committed(L, 'playbooks/web.yml') && A.committed(L, 'playbooks/templates/billetterie.conf.j2') && A.clean(L) },
  ],
  hints: [
    'Regarde l\'existant : <code>curl -H "Host: billetterie-recette.aurora-sport.fr" http://web-rec01.aurora.local/</code> et <code>ssh web-rec01.aurora.local \'ls /etc/nginx/sites-enabled\'</code>.',
    'Squelette : <code>- name: …</code>, <code>hosts: web</code>, <code>become: true</code>, <code>vars:</code> (<code>site_nom</code>), <code>tasks:</code> puis <code>handlers:</code>. Modules : <code>ansible.builtin.apt</code>, <code>file</code>, <code>copy</code>, <code>template</code>, <code>service</code>.',
    'Le template contient un bloc <code>server { listen 80; server_name {{ site_nom }}; root /var/www/billetterie; … }</code>. Les tâches template et « Désactiver le site par défaut » (<code>file … state: absent</code> sur <code>/etc/nginx/sites-enabled/default</code>) portent <code>notify: Recharger nginx</code>.',
    'Ordre : <code>ansible-playbook playbooks/web.yml --check --diff</code>, puis <code>ansible-playbook playbooks/web.yml</code>, puis une seconde fois (attendu : <code>changed=0</code>). <code>git add playbooks</code>, <code>git commit -m "…"</code>.',
  ],
  solution: { [RT]: `curl -H "Host: billetterie-recette.aurora-sport.fr" http://web-rec01.aurora.local/
ssh web-rec01.aurora.local 'ls /etc/nginx/sites-enabled'
mkdir -p playbooks/templates
cat > playbooks/templates/billetterie.conf.j2 <<'EOF'
${K.TPL_M2}EOF
cat > playbooks/web.yml <<'EOF'
${K.PB_WEB_M2}EOF
ansible-playbook playbooks/web.yml --syntax-check
ansible-playbook playbooks/web.yml --check --diff
ansible-playbook playbooks/web.yml
ansible-playbook playbooks/web.yml
curl -H "Host: billetterie-recette.aurora-sport.fr" http://web-rec01.aurora.local/
git add playbooks
git commit -m "Playbook du frontal de la billetterie"` },
},
// ===================================================================== 3
{
  id: 'cicd-3', n: 3, title: 'Un rôle, deux environnements', level: 'Intermédiaire', mins: 30,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) { stage1(L); nginxByHand(L); stage2(L); },
  brief: `<p>Le playbook de la recette marche, mais le nom du site y est écrit en dur et la production attend son tour. Karim veut <b>un seul code pour deux environnements</b>.</p>
<ul><li>Crée le rôle <code>roles/billetterie</code> avec <code>ansible-galaxy role init</code> et déplaces-y tâches, handler, template et page. Variables par défaut dans <code>defaults/main.yml</code> : <code>billetterie_server_name</code>, <code>billetterie_root</code>, <code>billetterie_max_body: 10m</code> (nouvelle directive <code>client_max_body_size</code> dans le template).</li>
<li>Le nom du site vient de l'inventaire : <code>group_vars/web.yml</code> en recette (<code>billetterie-recette.aurora-sport.fr</code>) et en production (<code>billetterie.aurora-sport.fr</code>). <code>playbooks/web.yml</code> ne fait plus qu'appeler le rôle.</li>
<li><code>ansible-lint</code> ne doit plus rien signaler sur le dépôt.</li>
<li>Applique sur la recette. En production, <b>simulation seulement</b> (<code>--check --diff</code>) pour mesurer l'écart avec les serveurs installés à la main.</li>
<li>Commit.</li></ul>`,
  objectives: [
    { t: 'Rôle roles/billetterie : tâches, handler, template et valeurs par défaut (dont billetterie_max_body)', c: L => { const t = A.yaml(L, 'roles/billetterie/tasks/main.yml'); const h = A.yaml(L, 'roles/billetterie/handlers/main.yml'); const d = A.yaml(L, 'roles/billetterie/defaults/main.yml'); const tp = A.file(L, 'roles/billetterie/templates/billetterie.conf.j2') || ''; return Array.isArray(t) && t.length >= 4 && Array.isArray(h) && h.length >= 1 && d && d.billetterie_max_body === '10m' && d.billetterie_server_name && /client_max_body_size\s+\{\{\s*billetterie_max_body\s*\}\}/.test(tp) && A.exists(L, 'roles/billetterie/files/index.html'); } },
    { t: 'playbooks/web.yml n\'appelle plus que le rôle billetterie (aucune tâche en ligne)', c: L => { const d = A.yaml(L, 'playbooks/web.yml'); return Array.isArray(d) && d.length === 1 && Array.isArray(d[0].roles) && d[0].roles.some(r => (typeof r === 'string' ? r : r && r.role) === 'billetterie') && !d[0].tasks; } },
    { t: 'Nom du site porté par l\'inventaire : recette et production ont chacune leur group_vars/web.yml', c: L => hv(L, 'inventaires/recette', 'web-rec01').billetterie_server_name === 'billetterie-recette.aurora-sport.fr' && hv(L, 'inventaires/prod', 'web01').billetterie_server_name === 'billetterie.aurora-sport.fr' && !!A.yaml(L, 'inventaires/prod/group_vars/web.yml') && !/billetterie_server_name/.test(A.file(L, 'playbooks/web.yml') || '') },
    { t: 'ansible-lint : aucune violation sur le dépôt', c: L => A.lint(L).length === 0 && A.ev(L, 'lint', e => e.count === 0) },
    { t: 'Recette convergée par le rôle : client_max_body_size 10m en place, site en ligne', c: L => /client_max_body_size 10m;/.test(conf(L, 'web-rec01')) && A.ok200(L, 'web-rec01', '/', 'billetterie-recette.aurora-sport.fr') },
    { t: 'Production : écart mesuré par une simulation --check --diff, sans rien modifier', c: L => pbRuns(L, 'playbooks/web.yml', e => e.check && e.diff && e.inv.some(i => /inventaires\/prod/.test(i))).length > 0 && !conf(L, 'web01') && !conf(L, 'web02') },
    { t: 'Rôle et variables versionnés dans un commit, arbre propre', c: L => A.committed(L, 'roles/billetterie/tasks/main.yml') && A.committed(L, 'inventaires/prod/group_vars/web.yml') && A.clean(L) },
  ],
  hints: [
    '<code>ansible-galaxy role init roles/billetterie</code> crée le squelette. Déplace la page : <code>git mv playbooks/files/index.html roles/billetterie/files/index.html</code>.',
    'Dans un rôle, <code>tasks/main.yml</code> est une <b>liste de tâches</b> (pas de <code>hosts:</code>) ; <code>src: index.html</code> et <code>src: billetterie.conf.j2</code> sont cherchés dans <code>files/</code> et <code>templates/</code> du rôle.',
    'Le squelette de <code>ansible-galaxy</code> contient <code>tests/test.yml</code>, un play sans nom : <code>ansible-lint</code> le signale (<code>name[play]</code>). Supprime ce dossier de tests, inutile ici.',
    'Recette : <code>ansible-playbook -i inventaires/recette playbooks/web.yml</code>. Production : <code>ansible-playbook -i inventaires/prod playbooks/web.yml --check --diff</code>. Puis <code>git add -A</code>, <code>git commit</code>.',
  ],
  solution: { [RT]: `ansible-galaxy role init roles/billetterie
tree roles/billetterie
rm -r roles/billetterie/tests roles/billetterie/vars
cat > roles/billetterie/defaults/main.yml <<'EOF'
${K.R_DEFAULTS}EOF
cat > roles/billetterie/tasks/main.yml <<'EOF'
${K.R_TASKS}EOF
cat > roles/billetterie/handlers/main.yml <<'EOF'
${K.R_HANDLERS}EOF
cat > roles/billetterie/templates/billetterie.conf.j2 <<'EOF'
${K.R_TPL}EOF
git mv playbooks/files/index.html roles/billetterie/files/index.html
git rm -q playbooks/templates/billetterie.conf.j2
cat > inventaires/recette/group_vars/web.yml <<'EOF'
${K.GV_WEB_REC}EOF
cat > inventaires/prod/group_vars/web.yml <<'EOF'
${K.GV_WEB_PROD}EOF
cat > playbooks/web.yml <<'EOF'
${K.PB_WEB_M3}EOF
ansible-lint
cat > roles/billetterie/meta/main.yml <<'EOF'
---
galaxy_info:
  author: Équipe infrastructure Aurora
  description: Frontal nginx de la billetterie
  license: proprietary
  min_ansible_version: "2.18"
dependencies: []
EOF
ansible-lint
ansible-inventory -i inventaires/prod --host web01
ansible-playbook -i inventaires/recette playbooks/web.yml --check --diff
ansible-playbook -i inventaires/recette playbooks/web.yml
ansible-playbook -i inventaires/prod playbooks/web.yml --check --diff
git add -A
git status --short
git commit -m "Rôle billetterie et variables par environnement"` },
},
// ===================================================================== 4
{
  id: 'cicd-4', n: 4, title: 'Secrets : ansible-vault et PostgreSQL', level: 'Intermédiaire', mins: 30,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) { upTo(L, 3); stage4pre(L); },
  brief: `<p>Sofiane a ajouté le playbook <code>playbooks/bdd.yml</code> qui crée le rôle PostgreSQL <code>billetterie</code> sur <code>pg-recette</code>… et commité le mot de passe <b>en clair</b> dans <code>inventaires/recette/group_vars/bdd.yml</code>. Le dépôt sera bientôt lu par un pipeline et par un prestataire : on corrige maintenant.</p>
<ul><li>Constate la fuite dans l'historique (<code>gitleaks git</code>) : le mot de passe est compromis, il faut le <b>changer</b>, pas seulement le cacher.</li>
<li>Installe les collections listées dans <code>collections/requirements.yml</code>.</li>
<li>Mot de passe de coffre de l'équipe : <code>${VAULT_PW}</code>, dans <code>.vault_pass</code> (droits <code>600</code>, jamais versionné).</li>
<li>Range les variables du groupe <code>bdd</code> en deux fichiers : <code>group_vars/bdd/vault.yml</code> chiffré (variable <code>vault_billetterie_db_password</code>, nouveau mot de passe <code>${K.DB_PW_NEW}</code>) et <code>group_vars/bdd/vars.yml</code> en clair qui y fait référence.</li>
<li>La tâche qui manipule le mot de passe ne doit rien afficher (<code>no_log</code>). Applique, vérifie qu'aucun secret ne reste en clair, commit.</li></ul>`,
  objectives: [
    { t: 'Collections community.postgresql et ansible.posix installées depuis requirements.yml', c: L => A.coll(L, 'community.postgresql') && A.coll(L, 'ansible.posix') },
    { t: '.vault_pass présent, droits 600, ignoré par git et jamais commité', c: L => { const n = L.fs[REPO + '/.vault_pass']; return !!n && n.m === '0600' && n.c.trim() === VAULT_PW && CD.ignored(L, '.vault_pass') && !Object.values(L.git.objs).some(o => '.vault_pass' in o.tree) && !('.vault_pass' in L.git.index); } },
    { t: 'group_vars/bdd/vault.yml chiffré et group_vars/bdd/vars.yml qui y fait référence', c: L => { const v = A.file(L, 'inventaires/recette/group_vars/bdd/vault.yml'); const p = A.vaultPlain(L, 'inventaires/recette/group_vars/bdd/vault.yml', VAULT_PW); const vars = A.file(L, 'inventaires/recette/group_vars/bdd/vars.yml') || ''; return A.isVault(v) && /vault_billetterie_db_password/.test(p || '') && /billetterie_db_password:\s*["']?\{\{\s*vault_billetterie_db_password\s*\}\}/.test(vars) && !A.exists(L, 'inventaires/recette/group_vars/bdd.yml'); } },
    { t: 'Mot de passe renouvelé sur pg-recette : il vaut celui du coffre, plus l\'ancien', c: L => { const u = L.H['pg-recette'].pg.roles.billetterie; const p = A.vaultPlain(L, 'inventaires/recette/group_vars/bdd/vault.yml', VAULT_PW) || ''; return !!u && u.pw !== 'Rct-4f9!kq2x' && p.includes(u.pw); } },
    { t: 'La tâche qui crée le rôle PostgreSQL porte no_log: true', c: L => tasksOf(L, 'playbooks/bdd.yml').some(t => /postgresql_user$/.test(actionOf(t) || '') && t.no_log === true) },
    { t: 'gitleaks : plus aucun secret en clair dans les fichiers du dépôt', c: L => A.leaks(L).length === 0 && A.ev(L, 'gitleaks', e => e.mode === 'dir' && e.count === 0) },
    { t: 'Correction commitée : le dernier commit ne contient aucun secret en clair', c: L => A.clean(L) && A.leaks(L, A.head(L)).length === 0 && A.committed(L, 'inventaires/recette/group_vars/bdd/vault.yml') },
  ],
  hints: [
    '<code>gitleaks git --redact</code> parcourt tout l\'historique. Puis <code>ansible-galaxy collection install -r collections/requirements.yml</code>.',
    '<code>echo \'…\' &gt; .vault_pass</code> puis <code>chmod 600 .vault_pass</code>. Le <code>.gitignore</code> contient déjà <code>.vault_pass*</code> : <code>git status</code> ne doit pas le montrer.',
    'Un dossier <code>group_vars/bdd/</code> remplace le fichier <code>group_vars/bdd.yml</code> (<code>git rm</code> l\'ancien). Écris <code>vault.yml</code> en clair, puis <code>ansible-vault encrypt --vault-password-file .vault_pass …/vault.yml</code> ; <code>ansible-vault view</code> pour relire.',
    'Ajoute <code>no_log: true</code> à la tâche <code>postgresql_user</code>. Applique : <code>ansible-playbook playbooks/bdd.yml --vault-password-file .vault_pass</code>. Contrôle : <code>gitleaks dir .</code>, puis commit.',
  ],
  solution: { [RT]: `cat inventaires/recette/group_vars/bdd.yml
gitleaks git --redact
ansible-galaxy collection install -r collections/requirements.yml
ansible-galaxy collection list
echo '${VAULT_PW}' > .vault_pass
chmod 600 .vault_pass
git status --short
mkdir -p inventaires/recette/group_vars/bdd
git rm -q inventaires/recette/group_vars/bdd.yml
cat > inventaires/recette/group_vars/bdd/vault.yml <<'EOF'
${K.GV_BDD_VAULT}EOF
ansible-vault encrypt --vault-password-file .vault_pass inventaires/recette/group_vars/bdd/vault.yml
head -n 2 inventaires/recette/group_vars/bdd/vault.yml
ansible-vault view --vault-password-file .vault_pass inventaires/recette/group_vars/bdd/vault.yml
cat > inventaires/recette/group_vars/bdd/vars.yml <<'EOF'
${K.GV_BDD_VARS}EOF
sed -i 's/      become_user: postgres/      become_user: postgres\\n      no_log: true/' playbooks/bdd.yml
ansible-playbook playbooks/bdd.yml --vault-password-file .vault_pass --check
ansible-playbook playbooks/bdd.yml --vault-password-file .vault_pass
gitleaks dir .
ansible-lint
git add -A
git commit -m "Mot de passe PostgreSQL chiffré avec ansible-vault et renouvelé"
git show --stat` },
},
// ===================================================================== 5
{
  id: 'cicd-5', n: 5, title: 'Premier pipeline GitLab CI', level: 'Intermédiaire', mins: 35,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) { upTo(L, 4); },
  brief: `<p>Jusqu'ici, tout part du poste de Quentin. Désormais, <b>chaque modification passe par une requête de fusion et un pipeline</b> : contrôle automatique sur la branche, déploiement de la recette uniquement depuis <code>main</code>. Le runner <code>runner-ansible</code> (étiquette <code>ansible</code>) joint la recette.</p>
<ul><li>Travaille sur une branche <code>ci/pipeline</code>.</li>
<li><code>.gitlab-ci.yml</code> : étapes <code>lint</code>, <code>test</code>, <code>deploy</code> ; tâches <code>yamllint</code> et <code>ansible-lint</code> (après installation des collections), <code>syntaxe</code> (<code>--syntax-check</code> du playbook web), et <code>deploy_recette</code> dans l'environnement <code>recette</code>, <b>seulement sur la branche par défaut</b> (<code>rules</code>). Image <code>registry.aurora.local/outils/ansible:2.22</code>, étiquette <code>ansible</code>.</li>
<li>Valide le fichier (<code>glab ci lint</code>), pousse en créant la requête de fusion, suis le pipeline, fusionne quand il est vert.</li>
<li>Vérifie que le pipeline de <code>main</code> a déployé la recette, puis mets ta copie locale de <code>main</code> à jour.</li></ul>`,
  objectives: [
    { t: '.gitlab-ci.yml valide sur main : étapes lint, test et deploy', c: L => { const s = A.remoteTree(L, 'main')['.gitlab-ci.yml']; if (!s) return false; const r = A.ci(L, s); return !r.errors.length && ['lint', 'test', 'deploy'].every(x => r.stages.includes(x)); } },
    { t: 'Le changement est passé par une requête de fusion depuis une branche, pas par un push sur main', c: L => !!A.mr(L, m => m.state === 'merged' && m.src !== 'main' && m.author === 'quentin' && '.gitlab-ci.yml' in G0.tree(L, m.sha)) },
    { t: 'Pipeline de la requête de fusion vert, avec yamllint et ansible-lint, sans déploiement', c: L => A.pipes(L, p => !!p.mr && p.status === 'success' && ['yamllint', 'ansible-lint', 'syntaxe'].every(n => A.job(p, n) && A.job(p, n).status === 'success') && !A.job(p, 'deploy_recette')).length > 0 },
    { t: 'Pipeline de main après fusion : deploy_recette réussi dans l\'environnement recette', c: L => A.pipes(L, p => p.ref === 'main' && !p.mr && A.job(p, 'deploy_recette') && A.job(p, 'deploy_recette').status === 'success').length > 0 && depOK(L, 'recette') },
    { t: 'La recette répond toujours après le déploiement par le pipeline', c: L => A.ok200(L, 'web-rec01', '/', 'billetterie-recette.aurora-sport.fr') && A.ev(L, 'job', e => e.name === 'deploy_recette' && e.status === 'success') },
    { t: 'Copie locale à jour : main local = main sur GitLab', c: L => L.git.branch === 'main' && L.git.refs.main === L.gl.refs.main && A.ev(L, 'pull') },
  ],
  hints: [
    '<code>git switch -c ci/pipeline</code>, puis écris <code>.gitlab-ci.yml</code>. Clés de premier niveau : <code>stages:</code>, <code>default:</code> (<code>image</code>, <code>tags</code>), puis une entrée par tâche avec <code>stage:</code> et <code>script:</code>.',
    'Déploiement conditionnel : <code>rules:</code> puis <code>- if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH</code>. Environnement : <code>environment: { name: recette, url: … }</code>. <code>glab ci lint</code> valide la syntaxe côté GitLab.',
    'Pousse et crée la requête de fusion d\'un coup : <code>git push -u origin ci/pipeline -o merge_request.create -o merge_request.title="…"</code>. Suis : <code>glab ci status</code>, <code>glab mr view</code>.',
    'Fusion : <code>glab mr merge &lt;numéro&gt; --yes</code>. Puis <code>glab ci status --branch main</code>, <code>git switch main</code> et <code>git pull</code>.',
  ],
  solution: { [RT]: `git status
git switch -c ci/pipeline
cat > .gitlab-ci.yml <<'EOF'
${K.CI_M5}EOF
yamllint .gitlab-ci.yml
glab ci lint
git add .gitlab-ci.yml
git commit -m "Pipeline GitLab CI : contrôle et déploiement de la recette"
git push -u origin ci/pipeline -o merge_request.create -o merge_request.title="Pipeline GitLab CI"
glab ci status
glab mr list
glab mr view 1
glab mr merge 1 --yes
glab ci status --branch main
glab ci trace deploy_recette --branch main
git switch main
git pull
git log --oneline -n 3` },
},
// ===================================================================== 6
{
  id: 'cicd-6', n: 6, title: 'Pipeline rouge et chaîne durcie', level: 'Avancé', mins: 40,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 'c:gitlab', route: 'mr',
  setup(L) {
    upTo(L, 5);
    CD.histCommit(L, { '.gitlab-ci.yml': K.CI_M6 }, 'Pipeline : détection de secrets avec gitleaks', 'karim');
    CD.createPipeline(L, 'main', L.gl.refs.main, 'push', null, 'karim');
    // branche de Hugo : fail2ban avec un jeton en clair et une commande shell
    const base = L.gl.refs.main; L.git.branch = 'feat/fail2ban'; L.git.refs['feat/fail2ban'] = base;
    const sha = CD.gitCommitFiles(L, { 'playbooks/securite.yml': K.PB_SECU_HUGO, 'inventaires/recette/group_vars/all.yml': K.GV_ALL + `fail2ban_webhook_token: ${K.TOKEN_OLD}\n` }, 'Ajout de fail2ban sur tous les serveurs', 'hugo');
    // retour du poste sur main, propre
    const fs0 = G0.tree(L, sha), fsm = G0.tree(L, base); for (const f of Object.keys(fs0)) if (!(f in fsm)) FS.rm(L.fs, REPO + '/' + f); for (const [f, v] of Object.entries(fsm)) FS.write(L.fs, REPO + '/' + f, v);
    L.git.branch = 'main'; delete L.git.refs['feat/fail2ban']; L.git.index = Object.assign({}, fsm);
    L.gl.refs['feat/fail2ban'] = sha; L.clock += 600;
    CD.mrCreate(L, 'feat/fail2ban', 'main', 'Ajout de fail2ban sur tous les serveurs', 'Installe et configure fail2ban (prison sshd) partout, avec une alerte vers le canal de supervision.', 'hugo');
    FS.write(L.fs, REPO + '/.vault_pass', VAULT_PW + '\n', '0600');
  },
  brief: `<p>Lundi matin. Hugo a ouvert une requête de fusion « Ajout de fail2ban » et son pipeline est <b>rouge</b>. Karim a ajouté vendredi une tâche <code>gitleaks</code> au pipeline, mais rien n'empêche encore de fusionner un pipeline en échec, et n'importe quel développeur peut pousser sur <code>main</code>.</p>
<ul><li>Lis les journaux des tâches en échec (console GitLab : <b>Compilation › Pipelines</b>, ou <code>glab ci trace</code>).</li>
<li>Corrige la branche de Hugo : la commande shell devient un handler qui utilise un module ; le jeton de supervision (compromis : il est dans l'historique) est remplacé par <code>${K.TOKEN_NEW}</code>, <b>chiffré en ligne</b> avec <code>ansible-vault encrypt_string</code>.</li>
<li>Durcis le projet : <b>les pipelines doivent réussir</b> pour fusionner, <b>1 approbation</b> requise, branche <code>main</code> protégée avec <b>« Autorisé à pousser : Personne »</b>.</li>
<li>Crée la variable CI/CD <code>ANSIBLE_VAULT_PASSWORD</code> (type <b>Fichier</b>, <b>protégée</b>, <b>masquée</b>) : le déploiement de la recette en a besoin.</li>
<li>Approuve la requête de Hugo puis fusionne-la.</li></ul>`,
  objectives: [
    { t: 'Journal d\'une tâche en échec consulté (console ou glab ci trace)', c: L => A.ev(L, 'ci-trace', e => e.status === 'failed') || A.ev(L, 'job-view', e => e.status === 'failed') },
    { t: 'Requête de Hugo : dernier pipeline vert (lint, secrets et syntaxe)', c: L => { const m = A.mr(L, x => x.src === 'feat/fail2ban'); const p = m && A.mrPipe(L, m); return !!p && p.status === 'success' && ['ansible-lint', 'gitleaks', 'yamllint'].every(n => A.job(p, n) && A.job(p, n).status === 'success'); } },
    { t: 'Jeton renouvelé et chiffré en ligne (!vault), plus aucun secret en clair sur la branche', c: L => { const m = A.mr(L, x => x.src === 'feat/fail2ban'); if (!m) return false; const t = G0.tree(L, m.sha); const s = t['inventaires/recette/group_vars/all.yml'] || ''; const d = (() => { try { return CD.yaml.parse(s).doc; } catch (e) { return null; } })(); const v = d && d.fail2ban_webhook_token; let plain = null; try { plain = v && v.__vault ? CD.vault.decrypt(L, v.__vault, [VAULT_PW]) : null; } catch (e) { plain = null; } return plain === K.TOKEN_NEW && A.leaks(L, m.sha).length === 0; } },
    { t: 'Réglage du projet : fusion impossible si le pipeline échoue, 1 approbation requise', c: L => L.gl.settings.mustSucceed && L.gl.settings.approvals >= 1 },
    { t: 'Branche main protégée : personne ne peut y pousser, pas de push forcé', c: L => { const r = A.prot(L, 'main'); return !!r && r.push === 'none' && !r.force && r.merge === 'maintainers'; } },
    { t: 'Variable ANSIBLE_VAULT_PASSWORD : type Fichier, protégée, masquée, valeur correcte', c: L => { const v = A.v(L, 'ANSIBLE_VAULT_PASSWORD'); return !!v && v.type === 'file' && v.protected && v.masked && v.value.trim() === VAULT_PW; } },
    { t: 'Requête de Hugo approuvée par toi et fusionnée avec un pipeline vert', c: L => { const m = A.mr(L, x => x.src === 'feat/fail2ban'); return !!m && m.state === 'merged' && (m.approvalsAtMerge || []).includes('quentin') && m.pipeAtMerge === 'success'; } },
  ],
  hints: [
    'Console : <b>Code › Requêtes de fusion</b> puis l\'onglet <b>Pipelines</b>, clique sur une tâche rouge. Au terminal : <code>glab ci trace ansible-lint --branch feat/fail2ban</code> et <code>glab ci trace gitleaks --branch feat/fail2ban</code>.',
    'Récupère la branche : <code>git fetch</code> puis <code>git switch feat/fail2ban</code>. Dans <code>playbooks/securite.yml</code>, supprime la tâche <code>command: systemctl restart fail2ban</code> et ajoute un handler <code>ansible.builtin.service</code> (<code>state: restarted</code>) notifié par les tâches de configuration.',
    'Jeton : <code>sed -i \'/fail2ban_webhook_token/d\' …/all.yml</code> puis <code>ansible-vault encrypt_string --vault-password-file .vault_pass \'…\' --name fail2ban_webhook_token &gt;&gt; …/all.yml</code>. Vérifie avec <code>ansible-lint</code> et <code>gitleaks dir .</code>, commit, push.',
    'Console : <b>Paramètres › Requêtes de fusion</b> (pipelines obligatoires, approbations), <b>Paramètres › Dépôt › Branches protégées</b> (Autorisé à pousser : Personne), <b>Paramètres › CI/CD › Variables</b>. Puis <b>Approuver</b> et <b>Fusionner</b> sur la requête.',
  ],
  solutionSteps: [
    'Ouvre la requête !2 dans <b>Code › Requêtes de fusion</b>, onglet <b>Pipelines</b>, et clique sur les tâches <b>ansible-lint</b> et <b>gitleaks</b> pour lire leurs journaux.',
    'Au terminal : <code>git fetch</code>, <code>git switch feat/fail2ban</code>, réécris <code>playbooks/securite.yml</code> avec un handler <code>ansible.builtin.service</code> et <code>no_log: true</code> sur la tâche qui écrit le jeton.',
    'Remplace la ligne du jeton par <code>ansible-vault encrypt_string --vault-password-file .vault_pass \'' + K.TOKEN_NEW + '\' --name fail2ban_webhook_token</code> ajoutée au fichier ; <code>ansible-lint</code> et <code>gitleaks dir .</code> sont propres ; commit et <code>git push</code>.',
    '<b>Paramètres › Requêtes de fusion</b> : coche « Les pipelines doivent réussir », règle d\'approbation à 1, <b>Enregistrer les modifications</b>.',
    '<b>Paramètres › Dépôt › Branches protégées</b> : pour <code>main</code>, « Autorisé à pousser et fusionner » : <b>Personne</b>, « Autorisé à fusionner » : Mainteneurs, push forcé désactivé.',
    '<b>Paramètres › CI/CD › Variables › Ajouter une variable</b> : type Fichier, clé <code>ANSIBLE_VAULT_PASSWORD</code>, valeur = contenu de <code>.vault_pass</code>, cases <b>Protéger la variable</b> et <b>Masquée</b>.',
    'Sur la requête !2 : <b>Approuver</b>, puis <b>Fusionner</b> une fois le pipeline vert.',
  ],
  solution: { [RT]: `glab mr list
glab ci trace ansible-lint --branch feat/fail2ban
glab ci trace gitleaks --branch feat/fail2ban
git fetch
git switch feat/fail2ban
cat > playbooks/securite.yml <<'EOF'
${K.PB_SECU}EOF
sed -i '/fail2ban_webhook_token/d' inventaires/recette/group_vars/all.yml
ansible-vault encrypt_string --vault-password-file .vault_pass '${K.TOKEN_NEW}' --name fail2ban_webhook_token >> inventaires/recette/group_vars/all.yml
cat inventaires/recette/group_vars/all.yml
ansible-lint
gitleaks dir .
git add -A
git commit -m "fail2ban : handler au lieu de systemctl, jeton renouvelé et chiffré"
git push
glab ci status
glab api projects/:id -X PUT -f only_allow_merge_if_pipeline_succeeds=true
glab api projects/:id/approvals -X POST -f approvals_before_merge=1
glab api projects/:id/protected_branches/main -X DELETE
glab api projects/:id/protected_branches -X POST -f name=main -f push_access_level=0 -f merge_access_level=40 -f allow_force_push=false
glab variable set ANSIBLE_VAULT_PASSWORD --value "$(cat .vault_pass)" --type file --protected --masked
glab variable list
glab mr approve 2
glab mr merge 2 --yes
glab ci status --branch main` },
  solve(L) { replay(LABS[5])(L); L.ev.push({ n: 'job-view', status: 'failed' }); },
},
// ===================================================================== 7
{
  id: 'cicd-7', n: 7, title: 'Mise en production : approbation et retour arrière', level: 'Avancé', mins: 40,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 'c:gitlab', route: 'envs',
  setup(L) { upTo(L, 6); stage7pre(L); stage7v2(L); },
  brief: `<p>Le pipeline de <code>main</code> sait maintenant déployer en production (tâche manuelle <code>deploy_prod</code>, runner <code>runner-prod</code>, playbook en <code>serial: 1</code> avec <code>max_fail_percentage: 0</code> et contrôle HTTP après chaque serveur). Sofiane vient de fusionner la version qui ajoute un en-tête <code>Content-Security-Policy</code>, validée en recette. Ce soir, c'est toi qui tiens la mise en production.</p>
<ul><li>Avant tout : l'environnement <code>production</code> doit être <b>protégé</b> (déploiement par les mainteneurs, <b>1 approbation</b>) et le runner <code>runner-prod</code>, qui détient les accès à la production, ne doit servir <b>que les branches protégées</b>.</li>
<li>Approuve le déploiement demandé par Sofiane puis lance <code>deploy_prod</code>. Lis le journal.</li>
<li>Si la production n'accepte pas la version : <b>retour arrière</b> vers le dernier déploiement réussi depuis la page de l'environnement (et non un correctif à chaud).</li>
<li>À la fin, la billetterie doit répondre sur <code>web01</code> et <code>web02</code>.</li></ul>`,
  objectives: [
    { t: 'Environnement production protégé : déploiement par les mainteneurs, 1 approbation requise', c: L => { const p = A.protEnv(L, 'production'); return !!p && p.required >= 1 && p.deploy === 'maintainers'; } },
    { t: 'runner-prod protégé : il ne prend que les tâches des branches protégées', c: L => { const r = A.runner(L, 'runner-prod'); return !!r && r.protected && !r.paused; } },
    { t: 'Déploiement de la version CSP approuvé par toi (demandé par Sofiane)', c: L => { const e = A.env(L, 'production'); return !!e && e.deps.some(d => d.user === 'sofiane' && d.approvals.some(a => a.user === 'quentin' && a.status === 'approved') && /CSP|Content-Security/.test((L.git.objs[d.sha] || {}).msg || '')); } },
    { t: 'Échec contenu par serial: 1 — web02 n\'a jamais reçu la version défaillante', c: L => { const e = A.env(L, 'production'); return !!e && e.deps.some(d => d.status === 'failed') && !/Content-Security-Policy/.test(conf(L, 'web02')) && /billetterie\.aurora-sport\.fr/.test(conf(L, 'web02')); } },
    { t: 'Retour arrière : le dernier déploiement de production est un redéploiement réussi de la version précédente', c: L => { const e = A.env(L, 'production'); if (!e) return false; const ok = e.deps.filter(d => d.status === 'success'); const last = e.deps[e.deps.length - 1]; return ok.length >= 2 && last.status === 'success' && last.sha === ok[0].sha; } },
    { t: 'Billetterie en ligne sur web01 et web02 (HTTP 200)', c: L => ['web01', 'web02'].every(h => A.ok200(L, h, '/', 'billetterie.aurora-sport.fr')) },
  ],
  hints: [
    'Console : <b>Paramètres › CI/CD › Environnements protégés</b> (environnement <code>production</code>, rôle Mainteneurs, approbations : 1) et <b>Paramètres › CI/CD › Runners</b> : modifie <code>runner-prod</code> et coche <b>Protégé</b>.',
    '<b>Opérer › Environnements › production</b> : le déploiement en attente affiche <b>Approbation requise</b>. Approuve-le, puis lance la tâche manuelle <code>deploy_prod</code> (bouton ▶).',
    'Le journal montre <code>\'billetterie_csp\' is undefined</code> sur <code>web01</code> : la variable n\'existe qu\'en recette. Grâce à <code>serial: 1</code> et <code>max_fail_percentage: 0</code>, le play s\'est arrêté avant <code>web02</code>.',
    'Sur la page de l\'environnement, le déploiement réussi précédent a un bouton <b>Redéployer</b> : c\'est le retour arrière. Il demande lui aussi une approbation, puis un lancement.',
  ],
  solutionSteps: [
    '<b>Paramètres › CI/CD › Environnements protégés</b> : sélectionne <code>production</code>, autorisés à déployer : Mainteneurs, approbations requises : 1, <b>Protéger</b>.',
    '<b>Paramètres › CI/CD › Runners</b> : modifie <code>runner-prod</code>, coche <b>Protégé</b>, enregistre.',
    '<b>Opérer › Environnements › production</b> : sur le déploiement de Sofiane, <b>Approuver</b>, puis lance <code>deploy_prod</code>.',
    'Lis le journal : échec sur <code>web01</code> (variable <code>billetterie_csp</code> absente en production), <code>web02</code> épargné.',
    'Sur le déploiement réussi précédent : <b>Redéployer</b>, <b>Approuver</b>, puis lance la tâche. Vérifie que les deux frontaux répondent.',
  ],
  solve(L) {
    const pe = A.protEnv(L, 'production') || (L.gl.protEnvs.push({ name: 'production', deploy: 'maintainers', approvers: 'maintainers', required: 1 }), A.protEnv(L, 'production')); pe.required = 1; pe.deploy = 'maintainers';
    A.runner(L, 'runner-prod').protected = true;
    const e = A.env(L, 'production'); const p2 = A.lastPipe(L, 'main', p => !p.mr); const j = A.job(p2, 'deploy_prod');
    let r = CD.jobPlay(L, j.id, 'quentin'); if (r.err) { const d = CD.depById(L, j.dep); CD.depApprove(L, d.dep.id, 'quentin', 'approved'); r = CD.jobPlay(L, j.id, 'quentin'); }
    const good = e.deps.find(d => d.status === 'success'); const rr = CD.jobRetry(L, good.job, 'quentin');
    const d2 = CD.depById(L, rr.job.dep); if (d2.dep.status === 'blocked') CD.depApprove(L, d2.dep.id, 'quentin', 'approved'); CD.jobPlay(L, rr.job.id, 'quentin');
    L.ev.push({ n: 'job-view', status: 'failed' });
  },
},
// ===================================================================== 8
{
  id: 'cicd-8', n: 8, title: 'Boss : le serveur de fichiers passe au pipeline', level: 'Avancé', mins: 45,
  routers: { [RT]: {} }, consoles: ['gitlab'], firstWindow: 't:' + RT,
  setup(L) {
    upTo(L, 7);
    CD.histCommit(L, { 'inventaires/prod/group_vars/windows/vault.yml': CD.vault.encrypt(L, K.GV_WIN_VAULT, VAULT_PW) }, 'Compte de service svc-ansible pour SRV-FICHIERS01 (chiffré)', 'karim');
    L.git.rt['origin/main'] = L.gl.refs.main; L.gl.autoApprove = 'sofiane'; L.gl.deployApprover = 'karim';
  },
  brief: `<p>Dernière marche : le serveur de fichiers du siège <code>SRV-FICHIERS01</code> (Windows Server 2025, WinRM en HTTPS sur 5986) entre dans le code, et <b>la production ne se touche plus qu'au travers du pipeline</b>. Karim a déposé le mot de passe du compte de service <code>svc-ansible@AURORA.LOCAL</code> chiffré dans <code>inventaires/prod/group_vars/windows/vault.yml</code>. Ondalis, qui maintiendra une copie du dépôt sur GitHub, attend l'équivalent du pipeline en GitHub Actions.</p>
<ul><li>Inventaire de production : groupe <code>windows</code> (<code>srv-fichiers01</code>, 10.10.20.30) et <code>group_vars/windows/vars.yml</code> : connexion <code>winrm</code>, port 5986, utilisateur du compte de service, mot de passe tiré du coffre. Collection <code>ansible.windows</code> ajoutée à <code>requirements.yml</code> et installée. Test : <code>win_ping</code>.</li>
<li><code>playbooks/fichiers.yml</code> : rôle Windows <code>FS-Resource-Manager</code> installé, dossier <code>D:\\Partages\\Billetterie</code> créé. Simulation <code>--check</code> depuis ton poste, rien de plus.</li>
<li><code>playbooks/site.yml</code> importe <code>web.yml</code> et <code>fichiers.yml</code> ; <code>deploy_prod</code> joue <code>site.yml</code>.</li>
<li><code>.github/workflows/ansible.yml</code> : contrôle sur les <code>pull_request</code>, déploiement sur un runner auto-hébergé avec l'environnement <code>production</code>, permissions minimales ; <code>actionlint</code> doit être propre.</li>
<li>Requête de fusion, relecture de Sofiane, fusion, puis <code>deploy_prod</code> (Karim est d'astreinte pour l'approbation).</li></ul>`,
  objectives: [
    { t: 'Inventaire : groupe windows et variables WinRM (5986), mot de passe tiré du coffre', c: L => { const t = A.remoteTree(L, 'main'); const ok = s => s && /srv-fichiers01/.test(s); const vars = t['inventaires/prod/group_vars/windows/vars.yml'] || ''; let d = null; try { d = CD.yaml.parse(vars).doc; } catch (e) { d = null; } return ok(t['inventaires/prod/hosts.yml']) && !!d && ['winrm', 'psrp'].includes(d.ansible_connection) && Number(d.ansible_port) === 5986 && /svc-ansible/i.test(d.ansible_user || '') && /\{\{\s*vault_ansible_password\s*\}\}/.test(String(d.ansible_password || '')) && !Object.values(t).some(s => typeof s === 'string' && s.includes(CD.WINPW)); } },
    { t: 'Collection ansible.windows déclarée dans requirements.yml et installée ; win_ping réussi', c: L => /ansible\.windows/.test(A.remoteTree(L, 'main')['collections/requirements.yml'] || '') && A.coll(L, 'ansible.windows') && A.ev(L, 'adhoc', e => /win_ping$/.test(e.mod) && e.results.some(r => r.h === 'srv-fichiers01' && r.ok)) },
    { t: 'fichiers.yml simulé en --check depuis le poste, jamais appliqué à la main', c: L => pbRuns(L, 'playbooks/fichiers.yml', e => e.check).length > 0 && pbRuns(L, 'playbooks/fichiers.yml', e => !e.check).length === 0 && pbRuns(L, 'playbooks/site.yml', e => !e.check).length === 0 },
    { t: 'Workflow GitHub Actions valide (actionlint) : pull_request, permissions minimales, environnement production', c: L => { const t = A.remoteTree(L, 'main'); const s = t['.github/workflows/ansible.yml']; if (!s) return false; const fs = {}; FS.write(fs, REPO + '/.github/workflows/ansible.yml', s); if (CD.actionlint(fs, [REPO + '/.github/workflows/ansible.yml']).length) return false; let d; try { d = CD.yaml.parse(s).doc; } catch (e) { return false; } const on = d.on != null ? d.on : d.true; const jobs = d.jobs || {}; const dep = Object.values(jobs).find(j => j && j.environment && (j.environment === 'production' || j.environment.name === 'production')); return !!on && Object.keys(typeof on === 'object' ? on : { [on]: 1 }).includes('pull_request') && d.permissions && d.permissions.contents === 'read' && !!dep && [].concat(dep['runs-on']).includes('self-hosted') && [].concat(dep.needs || []).length > 0 && A.ev(L, 'actionlint', e => e.count === 0); } },
    { t: 'Requête de fusion relue (approbation de Sofiane) et fusionnée avec un pipeline vert', c: L => !!A.mr(L, m => m.state === 'merged' && m.author === 'quentin' && m.pipeAtMerge === 'success' && (m.approvalsAtMerge || []).includes('sofiane') && 'playbooks/site.yml' in G0.tree(L, m.sha)) },
    { t: 'deploy_prod (site.yml) réussi : FS-Resource-Manager installé et D:\\Partages\\Billetterie créé', c: L => { const H = L.H['srv-fichiers01']; return H.feat['FS-Resource-Manager'] === true && !!H.fs['d:\\partages\\billetterie'] && depOK(L, 'production', d => 'playbooks/site.yml' in G0.tree(L, d.sha)) && A.ev(L, 'job', e => e.name === 'deploy_prod' && e.status === 'success'); } },
    { t: 'Non-régression : la billetterie répond sur web01 et web02', c: L => ['web01', 'web02'].every(h => A.ok200(L, h, '/', 'billetterie.aurora-sport.fr')) },
  ],
  hints: [
    'Branche de travail : <code>git switch -c feat/fichiers</code>. Ajoute le groupe <code>windows</code> à <code>inventaires/prod/hosts.yml</code> et écris <code>inventaires/prod/group_vars/windows/vars.yml</code> (<code>ansible_connection: winrm</code>, <code>ansible_port: 5986</code>, <code>ansible_user</code>, <code>ansible_password: "{{ vault_ansible_password }}"</code>).',
    'Ajoute <code>- name: ansible.windows</code> à <code>collections/requirements.yml</code>, installe, puis <code>ansible -i inventaires/prod windows -m ansible.windows.win_ping --vault-password-file .vault_pass</code>.',
    'Modules : <code>ansible.windows.win_feature</code> (<code>name: FS-Resource-Manager</code>) et <code>ansible.windows.win_file</code> (<code>path: \'D:\\Partages\\Billetterie\'</code>, <code>state: directory</code>). <code>site.yml</code> : deux entrées <code>ansible.builtin.import_playbook</code>. Dans <code>.gitlab-ci.yml</code>, <code>deploy_prod</code> joue <code>playbooks/site.yml</code>.',
    'Workflow : <code>on: pull_request</code> et <code>push</code> sur <code>main</code>, <code>permissions: contents: read</code>, job <code>deploy</code> avec <code>needs: lint</code>, <code>runs-on: [self-hosted, prod]</code>, <code>environment: production</code>, secret passé par <code>env:</code>. <code>actionlint</code>, push avec <code>-o merge_request.create</code>, <code>glab mr merge</code>, puis <code>glab ci trigger deploy_prod --branch main</code>.',
  ],
  solution: { [RT]: `git switch -c feat/fichiers
cat > inventaires/prod/hosts.yml <<'EOF'
${K.INV_PROD_WIN}EOF
ansible-vault view --vault-password-file .vault_pass inventaires/prod/group_vars/windows/vault.yml
cat > inventaires/prod/group_vars/windows/vars.yml <<'EOF'
${K.GV_WIN}EOF
cat > collections/requirements.yml <<'EOF'
${K.REQS_WIN}EOF
ansible-galaxy collection install -r collections/requirements.yml
ansible-inventory -i inventaires/prod --graph --vault-password-file .vault_pass
ansible -i inventaires/prod windows -m ansible.windows.win_ping --vault-password-file .vault_pass
cat > playbooks/fichiers.yml <<'EOF'
${K.PB_FICHIERS}EOF
cat > playbooks/site.yml <<'EOF'
${K.PB_SITE}EOF
ansible-playbook -i inventaires/prod playbooks/fichiers.yml --vault-password-file .vault_pass --check --diff
grep -n "playbooks/" .gitlab-ci.yml
cat > .gitlab-ci.yml <<'EOF'
${K.CI_M8}EOF
git diff .gitlab-ci.yml
glab ci lint
mkdir -p .github/workflows
cat > .github/workflows/ansible.yml <<'EOF'
${K.GHA}EOF
actionlint
ansible-lint
gitleaks dir .
git add -A
git commit -m "Serveur de fichiers géré par Ansible, livraison par site.yml, workflow GitHub Actions"
git push -u origin feat/fichiers -o merge_request.create -o merge_request.title="SRV-FICHIERS01 dans le pipeline"
glab ci status
glab mr view 3
glab mr merge 3 --yes
glab ci status --branch main
glab ci trigger deploy_prod --branch main
glab ci trace deploy_prod --branch main
curl -s -o /dev/null -w "%{http_code}\\n" -H "Host: billetterie.aurora-sport.fr" http://web02.aurora.local/
git switch main
git pull` },
},
];
function replay(lab) { return L => { const E = ENG; for (const r of (lab.solOrder || Object.keys(lab.solution))) { const S = E.session(L, r); for (const ln of String(lab.solution[r]).split('\n')) E.exec(S, ln); } }; }
LABS.forEach(l => { l.route = l.route || 'projet'; l.cwd = REPO; });
CD.LABS = LABS;
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
