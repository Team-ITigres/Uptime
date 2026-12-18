/* Uptime · Ansible et CI/CD — récit, chapitres, cartes de révision et succès (G.COURSE, G.CHAPTERS).
   Fil rouge : décembre 2026, Aurora reprend la main sur ses serveurs installés à la main (billetterie web, PostgreSQL,
   serveur de fichiers Windows) avec Ansible, puis fait passer chaque modification par une requête de fusion et un pipeline
   GitLab jusqu'à la production. Le cours « Automatisation réseau » (auto) a posé les bases de YAML, d'Ansible pour les
   équipements réseau et de git ; « Terraform » crée l'infrastructure ; « Conteneurs » la plateforme applicative. */
(function (G) {
'use strict';
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, x) => Object.assign({ k: 'quiz', q, o, a, e }, x || {});
const game = (g, t, b, opts) => ({ k: 'game', g, t, b, opts: opts || {} });
const explore = (lab, t, b, goal) => ({ k: 'explore', lab, console: 'gitlab', t, b, goal });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });
const R = (L, r) => (L.ui && L.ui.route) === r;
const ev = (L, n, f) => (L.ev || []).some(e => e.n === n && (!f || f(e)));

G.COURSE = {
  termBanner: 'Debian 13 · dépôt ~/infra-serveurs relié à GitLab · nano disponible',
  ach: [
    ['cicd-inv', 'Le parc recensé', 'Écrire les inventaires de recette et de production et joindre chaque serveur.'],
    ['cicd-idem', 'Deux fois, zéro changement', 'Prouver l\'idempotence d\'un playbook après une simulation --check --diff.'],
    ['cicd-role', 'Un code, deux environnements', 'Factoriser le frontal dans un rôle et porter les différences par l\'inventaire.'],
    ['cicd-vault', 'Le secret au coffre', 'Chiffrer avec ansible-vault et renouveler un mot de passe qui avait fuité.'],
    ['cicd-pipe', 'Premier pipeline vert', 'Livrer la recette par requête de fusion et pipeline GitLab CI.'],
    ['cicd-chain', 'Chaîne durcie', 'Réparer un pipeline rouge et verrouiller branche, variables et fusions.'],
    ['cicd-prod', 'Retour arrière maîtrisé', 'Approuver un déploiement protégé, contenir l\'échec et revenir à la version stable.'],
    ['cicd-boss', 'Tout passe par le pipeline', 'Intégrer le serveur Windows, livrer par le pipeline et décrire l\'équivalent GitHub Actions.'],
  ],
  missionAch: { 'cicd-1': 'cicd-inv', 'cicd-2': 'cicd-idem', 'cicd-3': 'cicd-role', 'cicd-4': 'cicd-vault', 'cicd-5': 'cicd-pipe', 'cicd-6': 'cicd-chain', 'cicd-7': 'cicd-prod', 'cicd-8': 'cicd-boss' },
};

G.CHAPTERS = [
// ===================================================================== Prologue
{ id: 'c0', name: 'Prologue', title: 'Le vendredi des mises en production à la main', mins: 10,
  pitch: 'Deux frontaux censés être identiques ne le sont plus. Personne ne sait pourquoi, et la mise en production de ce soir se fera encore en SSH.',
  learn: ['Reconnaître la dérive de configuration et ses causes', 'Situer Ansible, le pipeline et la revue dans la chaîne de livraison', 'Découvrir le poste d\'administration, le dépôt et le projet GitLab d\'Aurora'],
  scenes: [
    say('Deux jumeaux qui ne se ressemblent plus', `<p>Vendredi 18 décembre 2026, 17 h 40. La billetterie ouvre demain matin les places du derby. Sofiane te montre deux fenêtres SSH côte à côte : <code>web01</code> et <code>web02</code>, les deux frontaux nginx de la production, installés « pareil » il y a deux ans.</p>
<pre class="cfgx"><span class="cm"># web01 : /etc/nginx/sites-available/billetterie</span>
server_name billetterie.aurora-sport.fr;
<span class="cm"># web02 : /etc/nginx/sites-available/billetterie</span>
server_name billetterie.aurora-sport.fr <span class="ch">www.billetterie-aurora.fr</span>;
<span class="ch">client_max_body_size 50m;</span></pre>
<p>Sur <code>web02</code>, quelqu'un a ajouté un nom et relevé une limite, un soir d'incident. Sur <code>web01</code>, non. Le répartiteur envoie la moitié des clients sur chacun : la moitié des téléversements de justificatifs échouent.</p>`),
    quiz('Intuition : quelle est la cause profonde la plus probable de cet écart entre web01 et web02 ?', ['Une panne matérielle de web02 qui a corrompu sa configuration', 'Des modifications faites à la main sur un seul serveur, sans trace ni répétition sur l\'autre', 'Une mise à jour automatique de Debian qui n\'a touché que web02'], 1, 'C\'est la <b>dérive de configuration</b> : chaque intervention manuelle, même juste, éloigne un serveur de son jumeau, et rien ne le signale. Une panne matérielle ne réécrit pas un fichier nginx proprement. Une mise à jour Debian ne modifie pas un fichier de site que tu as écrit toi-même (dpkg protège les fichiers de configuration modifiés).', { try: true }),
    say('Ce que Karim demande', `<p>Karim, le DSI, a tranché lundi : <b>plus aucune modification de serveur à la main</b>. L'état voulu de chaque serveur est décrit dans un dépôt git ; un outil l'applique et le vérifie ; chaque modification passe par une <b>requête de fusion</b> relue, puis par un pipeline qui contrôle, déploie en recette, et attend une approbation avant la production.</p>
<p>Une requête de fusion (<i>merge request</i>), c'est la demande d'intégrer une branche de travail dans <code>main</code> : on y voit le diff, on en discute, un collègue l'<b>approuve</b>. Et <code>main</code> est <b>protégée</b> : personne ne peut y pousser directement, il faut passer par là.</p>
<div class="idgrid"><div><b>Ansible</b><span>Décrit et applique l'état des serveurs Linux et Windows, sans agent, par SSH ou WinRM.</span></div><div><b>Git et GitLab</b><span>Gardent l'historique, imposent la relecture (requêtes de fusion, approbations).</span></div><div><b>Pipeline CI/CD</b><span>Contrôle automatiquement chaque modification et la livre, toujours de la même façon.</span></div></div>
<p>Tu as vu YAML, git et Ansible pour les équipements réseau dans le cours <b>Automatisation réseau</b>. Ici, Ansible gère des <b>serveurs</b>, et le pipeline les livre. Créer les machines elles-mêmes, c'est le rôle de <b>Terraform</b> ; faire tourner des applications en conteneurs, celui du cours <b>Conteneurs</b> : tu y viendras dans les deux cours suivants.</p>`),
    game('order', 'Le chemin d\'une modification', 'Remets dans l\'ordre le trajet d\'une modification, du poste de Quentin jusqu\'à la production.', { items: ['Modifier le code Ansible sur une branche de travail', 'Tester localement (--check --diff) en recette', 'Pousser la branche et ouvrir une requête de fusion', 'Le pipeline contrôle : lint, secrets, syntaxe', 'Un collègue relit et approuve', 'Fusion dans main : le pipeline déploie la recette', 'Un approbateur valide le déploiement en production', 'Le pipeline déploie la production, serveur par serveur'] }),
    say('Ton terrain de jeu', `<p>Tu travailles depuis le poste d'administration <code>adm-ql01</code> (Debian 13, compte <code>quentin</code>). Le dépôt <code>~/infra-serveurs</code> est relié au projet GitLab <code>infra/serveurs</code> sur <code>gitlab.aurora.local</code> (GitLab ${'19.6'}, instance interne).</p>
<div class="idgrid"><div><b>Recette</b><span><code>web-rec01</code> (10.10.21.80), <code>pg-recette</code> (10.20.0.71)</span></div><div><b>Production</b><span><code>web01</code>, <code>web02</code> (10.10.20.80-81), <code>pg01</code> (10.20.0.70), <code>SRV-FICHIERS01</code> (Windows Server 2025, 10.10.20.30)</span></div><div><b>Runners GitLab</b><span><code>runner-ansible</code> joint la recette ; <code>runner-prod</code> détiendra les accès à la production</span></div></div>
<p>Ansible y est installé en version <b>ansible-core 2.22</b> (novembre 2026), avec Python 3.13. Le terminal accepte les vraies commandes ; l'éditeur <code>nano</code> s'ouvre directement à l'invite.</p>`),
    quiz('Dans la chaîne voulue par Karim, qu\'est-ce qui garantit qu\'une modification a été relue par quelqu\'un d\'autre que son auteur avant d\'atteindre main ?', ['Le pipeline, parce qu\'il exécute ansible-lint sur chaque commit', 'Le fait que le dépôt soit privé sur l\'instance GitLab interne', 'La requête de fusion avec une approbation obligatoire et la branche main protégée'], 2, 'La relecture humaine passe par la <b>requête de fusion</b> : une règle d\'approbation l\'impose et la protection de <code>main</code> empêche de la contourner par un push direct. ansible-lint vérifie la forme, pas l\'intention. Un dépôt privé limite qui lit, pas qui modifie sans relecture.'),
    recap(['La dérive de configuration naît des modifications manuelles non répétées : invisible jusqu\'à l\'incident.', 'Ansible décrit l\'état des serveurs, git en garde l\'historique, la requête de fusion impose la relecture, le pipeline livre.', 'Ce cours : serveurs Linux et Windows d\'Aurora, recette puis production, GitLab CI et l\'équivalent GitHub Actions.']),
  ],
  cards: [
    ['Qu\'est-ce que la dérive de configuration ?', 'L\'écart progressif entre des serveurs censés être identiques, ou entre un serveur et sa description, causé par des modifications manuelles non répétées.'],
    ['Pourquoi interdire les modifications de serveur à la main ?', 'Elles ne laissent ni trace ni relecture, ne sont pas répétées sur les autres serveurs et créent de la dérive.'],
    ['Quels outils se partagent le travail : créer les machines, les configurer, livrer ?', 'Terraform crée l\'infrastructure, Ansible configure les serveurs, le pipeline CI/CD contrôle et livre les modifications.'],
    ['Quelle version d\'ansible-core est courante fin 2026 ?', 'ansible-core 2.22 (sortie début novembre 2026), le paquet « ansible » ajoutant les collections de la communauté.'],
    ['Qu\'apporte une requête de fusion par rapport à un push direct ?', 'Une relecture tracée, des approbations, un pipeline exécuté avant la fusion et une discussion attachée au changement.'],
  ] },

// ===================================================================== Chapitre 1
{ id: 'c1', name: 'Chapitre 1', title: 'Industrialiser l\'administration', mins: 28,
  pitch: 'Avant d\'écrire une ligne, comprendre ce qu\'Ansible fait vraiment : un moteur sans agent qui rapproche des serveurs d\'un état décrit.',
  learn: ['Expliquer le fonctionnement sans agent d\'Ansible (SSH, WinRM, Python côté cible)', 'Distinguer approche déclarative et impérative, et ce qu\'est l\'idempotence', 'Distinguer ansible-core, le paquet ansible, les collections et la plateforme AAP', 'Lire l\'organisation du dépôt infra-serveurs et de ansible.cfg'],
  scenes: [
    say('Un moteur sans agent', `<p>Ansible ne s'installe que sur le poste qui pilote : le <b>nœud de contrôle</b> (ici <code>adm-ql01</code>, ou un conteneur de pipeline). Pour chaque tâche, il se connecte au serveur cible, y dépose un petit programme (le <b>module</b>), l'exécute et récupère un résultat JSON : <code>ok</code>, <code>changed</code> ou <code>failed</code>.</p>
<div class="duo"><div><h4>Linux</h4><p>Connexion <b>SSH</b> avec une clé, Python 3 sur la cible (Debian 13 fournit Python 3.13). L'élévation passe par <code>become</code> (sudo par défaut).</p></div><div><h4>Windows</h4><p>Connexion <b>WinRM</b> (HTTPS, port 5986) ou <b>PSRP</b>, modules écrits en PowerShell, sans Python côté cible. OpenSSH sur Windows Server 2025 est une autre option.</p></div></div>
<p>Pas de démon à maintenir sur 400 machines, pas de port supplémentaire à ouvrir : c'est la grande force d'Ansible face aux outils à agent (Puppet, Chef, Salt en mode agent).</p>`),
    say('Décrire un état, pas une suite d\'ordres', `<p>Un script shell dit <b>quoi faire</b> : « ajoute cette ligne, redémarre ». Une tâche Ansible dit <b>ce qui doit être vrai</b> : « le paquet nginx est présent », « ce fichier a ce contenu ». Le module compare l'état réel à l'état voulu et n'agit que s'il y a un écart.</p>
<pre class="cfgx"><span class="cm"># impératif : ajoute une ligne de plus à chaque exécution</span>
echo "server ntp.aurora.local" >> /etc/chrony/chrony.conf
<span class="cm"># déclaratif : la ligne est présente, une seule fois</span>
- name: Serveur NTP d'Aurora
  ansible.builtin.lineinfile:
    path: /etc/chrony/chrony.conf
    line: server ntp.aurora.local</pre>
<p>C'est l'<b>idempotence</b> : appliquer une fois ou dix fois donne le même résultat, et le deuxième passage rapporte <code>changed=0</code>. C'est ce qui permet de relancer un playbook sans crainte, et de s'en servir pour <b>détecter</b> la dérive.</p>`),
    game('cdIdem', 'Idempotent ou pas ?', 'Pour chaque tâche, prévois ce que rapporte un deuxième passage sur un serveur déjà conforme. <code>apt</code> gère les paquets, comme <code>apt install</code> à la main.', { only: [0, 3, 6, 2] }),
    say('Ce qu\'on installe vraiment', `<div class="idgrid"><div><b>ansible-core</b><span>Le moteur et les modules <code>ansible.builtin.*</code> : apt, template, copy, file, service, user, uri… Version 2.22 ici.</span></div><div><b>Collections</b><span>Paquets de modules par domaine, publiés sur Ansible Galaxy : <code>ansible.windows</code>, <code>community.postgresql</code>, <code>ansible.posix</code>…</span></div><div><b>Paquet « ansible »</b><span>ansible-core plus une sélection de collections de la communauté, avec une version majeure par version d'ansible-core. Pratique, mais lourd et moins maîtrisé.</span></div><div><b>Red Hat AAP / AWX</b><span>Une plateforme autour du moteur : interface, droits, planification, journaux centralisés. On en reparle au chapitre 10.</span></div></div>
<p>Chez Aurora, on installe <b>ansible-core</b> et on déclare exactement les collections utilisées dans <code>collections/requirements.yml</code>, avec leur version : le pipeline installera les mêmes.</p>`),
    quiz('Un collègue propose d\'installer un agent Ansible sur chaque serveur « pour qu\'il se mette à jour tout seul ». Que lui réponds-tu ?', ['Bonne idée : l\'agent ansible-pull est le mode recommandé pour les serveurs Linux', 'Il n\'y a pas d\'agent Ansible : le nœud de contrôle se connecte en SSH ou WinRM et exécute les modules à la demande', 'Il faut un agent seulement pour les serveurs Windows, à cause de PowerShell'], 1, 'Ansible est <b>sans agent</b> : il pousse ses modules par SSH (Linux) ou WinRM/PSRP (Windows) au moment de l\'exécution. <code>ansible-pull</code> existe mais n\'est pas un agent : c\'est un mode marginal où le serveur clone un dépôt et se configure lui-même, peu adapté à une chaîne avec relecture et pipeline. Windows n\'a pas besoin d\'agent non plus : WinRM est natif.'),
    say('Le dépôt infra-serveurs', `<pre class="cfgx">infra-serveurs/
├── ansible.cfg              <span class="cm"># réglages du projet : inventaire par défaut, chemin des rôles</span>
├── collections/requirements.yml
├── inventaires/
│   ├── recette/hosts.yml  + group_vars/  <span class="cm"># un inventaire par environnement</span>
│   └── prod/hosts.yml     + group_vars/
├── playbooks/               <span class="cm"># web.yml, bdd.yml, fichiers.yml, site.yml</span>
├── roles/billetterie/       <span class="cm"># tâches, handlers, templates, valeurs par défaut</span>
└── .gitlab-ci.yml           <span class="cm"># le pipeline</span></pre>
<p><code>ansible.cfg</code> est lu dans le <b>répertoire courant</b> en priorité (puis <code>~/.ansible.cfg</code>, puis <code>/etc/ansible/ansible.cfg</code>) : lance tes commandes depuis la racine du dépôt. <code>ansible-config dump --only-changed</code> montre ce qui diffère des valeurs par défaut.</p>`),
    game('match', 'Le vocabulaire d\'Ansible', 'Associe chaque terme à sa définition.', { pairs: [['Inventaire', 'Liste des serveurs, rangés en groupes, avec leurs variables'], ['Module', 'Programme exécuté sur la cible pour atteindre un état (apt, template…)'], ['Tâche', 'Appel d\'un module avec ses arguments, nommé dans un playbook'], ['Playbook', 'Fichier YAML qui associe des groupes de serveurs à des tâches'], ['Handler', 'Tâche déclenchée seulement si une autre a rapporté changed'], ['Rôle', 'Paquet réutilisable de tâches, templates, handlers et valeurs par défaut'], ['Collection', 'Ensemble de modules et de rôles distribué par Galaxy']] }),
    quiz('Tu lances <code>ansible-playbook</code> depuis <code>~/infra-serveurs/playbooks</code> et Ansible n\'utilise pas l\'inventaire attendu. Pourquoi ?', ['ansible.cfg est cherché dans le répertoire courant : depuis playbooks/, celui de la racine du dépôt n\'est pas lu', 'L\'inventaire doit toujours être passé avec -i, ansible.cfg ne peut pas le définir', 'Les playbooks doivent obligatoirement se trouver à la racine du dépôt'], 0, 'L\'ordre de recherche est : variable <code>ANSIBLE_CONFIG</code>, <b>ansible.cfg du répertoire courant</b>, <code>~/.ansible.cfg</code>, <code>/etc/ansible/ansible.cfg</code>. Depuis un sous-répertoire, le fichier du projet est ignoré. ansible.cfg peut bien définir l\'inventaire (<code>inventory = …</code>), et les playbooks peuvent vivre dans un sous-dossier : c\'est même la convention ici.'),
    recap(['Ansible est sans agent : SSH et Python pour Linux, WinRM ou PSRP pour Windows.', 'Une tâche décrit un état ; le module n\'agit que s\'il y a un écart : c\'est l\'idempotence.', 'On installe ansible-core et les collections déclarées avec leur version dans requirements.yml.', 'ansible.cfg est lu dans le répertoire courant : travaille depuis la racine du dépôt.']),
  ],
  cards: [
    ['Comment Ansible exécute-t-il une tâche sur un serveur Linux ?', 'Il se connecte en SSH, dépose le module, l\'exécute avec Python et récupère un résultat JSON (ok, changed, failed).'],
    ['Quel transport utilise Ansible pour Windows ?', 'WinRM (HTTPS sur 5986) ou PSRP, avec des modules PowerShell ; OpenSSH est aussi possible sur Windows Server 2025.'],
    ['Qu\'est-ce que l\'idempotence ?', 'Appliquer une ou plusieurs fois donne le même état ; un deuxième passage sur un serveur conforme rapporte changed=0.'],
    ['Différence entre ansible-core et le paquet ansible ?', 'ansible-core est le moteur avec ansible.builtin ; le paquet ansible y ajoute une large sélection de collections de la communauté.'],
    ['Dans quel ordre Ansible cherche-t-il ansible.cfg ?', 'ANSIBLE_CONFIG, puis ./ansible.cfg, puis ~/.ansible.cfg, puis /etc/ansible/ansible.cfg.'],
  ] },

// ===================================================================== Chapitre 2
{ id: 'c2', name: 'Chapitre 2', title: 'Inventaires et variables d\'inventaire', mins: 32,
  pitch: 'Ansible ne connaît que ce qu\'on lui décrit : un inventaire par environnement, des groupes, et des variables posées au bon niveau.',
  learn: ['Écrire un inventaire YAML avec groupes, sous-groupes et ansible_host', 'Placer les variables communes dans group_vars et les exceptions dans host_vars', 'Comprendre les inventaires dynamiques (plugins proxmox, aws_ec2, constructed)', 'Interroger un inventaire et cibler des hôtes en ad hoc'],
  scenes: [
    say('Un inventaire YAML', `<p>L'inventaire liste les serveurs et les range en <b>groupes</b>. Deux groupes existent toujours : <code>all</code> (tout le monde) et <code>ungrouped</code>. Le format YAML est le plus lisible :</p>
<pre class="cfgx">all:
  children:
    web:
      hosts:
        web-rec01:
          ansible_host: 10.10.21.80   <span class="cm"># l'adresse à joindre</span>
    bdd:
      hosts:
        pg-recette:
          ansible_host: 10.20.0.71</pre>
<p>Le nom de l'hôte (<code>web-rec01</code>) est un identifiant pour Ansible ; <code>ansible_host</code> dit comment le joindre. Le format INI (<code>[web]</code> puis une ligne par hôte) existe toujours, mais il type mal les valeurs (tout y est chaîne) : on lui préfère YAML.</p>`),
    say('Un inventaire par environnement', `<p>Chez Aurora, la recette et la production ont chacune leur inventaire : <code>inventaires/recette/</code> et <code>inventaires/prod/</code>. Mêmes noms de groupes (<code>web</code>, <code>bdd</code>), serveurs différents. Ainsi, <b>le même playbook</b> s'applique à l'un ou à l'autre selon l'option <code>-i</code> : impossible de toucher la production « par erreur de groupe ».</p>
<p>Les variables vivent à côté de l'inventaire :</p>
<div class="idgrid"><div><b>group_vars/all.yml</b><span>Ce qui est commun à tout l'environnement : <code>ansible_user: ansible</code>.</span></div><div><b>group_vars/web.yml</b><span>Ce qui est propre aux frontaux : le nom du site.</span></div><div><b>host_vars/web02.yml</b><span>Une exception pour un seul serveur. À éviter et à documenter.</span></div></div>
<p>Un dossier <code>group_vars/bdd/</code> peut remplacer le fichier <code>group_vars/bdd.yml</code> : Ansible charge tous ses fichiers. Utile pour séparer les valeurs en clair et celles chiffrées (chapitre 6).</p>`),
    quiz('Tous les serveurs se joignent avec le compte <code>ansible</code>. Où déclarer <code>ansible_user</code> ?', ['Sur chaque hôte dans hosts.yml, pour être sûr qu\'aucun ne soit oublié', 'Dans ~/.ssh/config du poste, Ansible n\'a pas besoin de le connaître', 'Une fois par environnement, dans group_vars/all.yml à côté de l\'inventaire'], 2, '<code>group_vars/all.yml</code> s\'applique à tous les hôtes de l\'inventaire : une seule ligne, un seul endroit à modifier. Le répéter sur chaque hôte multiplie les oublis et les écarts. Le <code>~/.ssh/config</code> du poste n\'existe pas dans le conteneur du pipeline : la connexion échouerait en CI alors qu\'elle marche chez toi.'),
    say('Inventaires dynamiques', `<p>Recopier la CMDB à la main finit toujours par diverger. Un <b>plugin d'inventaire</b> interroge la source de vérité à chaque exécution : l'hyperviseur, le cloud, la CMDB.</p>
<pre class="cfgx"><span class="cm"># inventaires/prod/proxmox.yml (le nom doit finir par proxmox.yml)</span>
plugin: community.proxmox.proxmox
url: https://pve.aurora.local:8006
user: ansible@pve
token_id: inventaire
token_secret: "{{ lookup('ansible.builtin.env', 'PVE_TOKEN') }}"
want_facts: true
keyed_groups:
  - key: proxmox_tags_parsed
    prefix: tag</pre>
<p>Même principe avec <code>amazon.aws.aws_ec2</code> (groupes par étiquette, région <code>eu-west-3</code>). Le plugin <code>ansible.builtin.constructed</code> fabrique des groupes à partir des variables existantes (<code>groups</code>, <code>keyed_groups</code>, <code>compose</code>). Un répertoire d'inventaire peut mélanger fichiers statiques et plugins.</p>`),
    game('pick', 'Statique ou dynamique ?', 'Choisis la source d\'inventaire la plus adaptée à chaque situation.', { rounds: [
      { p: 'Six serveurs physiques et virtuels qui changent deux fois par an, décrits dans la CMDB.', o: ['Inventaire YAML statique versionné', 'Plugin aws_ec2', 'Script maison qui interroge l\'annuaire'], a: 0, w: 'Peu de serveurs, peu de changements : un fichier YAML relu en requête de fusion est le plus simple et le plus traçable.' },
      { p: 'Des machines de test créées et détruites par Terraform plusieurs fois par jour dans <code>eu-west-3</code>, étiquetées <code>Role=web</code>.', o: ['Mettre à jour hosts.yml après chaque terraform apply', 'Plugin amazon.aws.aws_ec2 avec keyed_groups sur l\'étiquette Role', 'Lister les adresses IP dans une variable de pipeline'], a: 1, w: 'Les machines éphémères doivent être découvertes au moment de l\'exécution : le plugin <code>aws_ec2</code> crée les groupes à partir des étiquettes posées par Terraform.' },
      { p: 'Tu veux un groupe <code>debian13</code> pour tous les serveurs dont la distribution est Debian 13, quel que soit leur rôle.', o: ['Ajouter chaque serveur à la main dans un groupe debian13', 'Créer un inventaire séparé pour Debian 13', 'Plugin constructed avec keyed_groups sur les faits de distribution'], a: 2, w: '<code>constructed</code> calcule des groupes à partir des variables et des faits : aucun risque d\'oubli quand un serveur est migré.' },
    ] }),
    say('Interroger et cibler', `<p>Avant toute exécution, regarde ce qu'Ansible a compris :</p>
<pre class="cfgx">ansible-inventory --graph                       <span class="cm"># arborescence des groupes</span>
ansible-inventory -i inventaires/prod --host web01  <span class="cm"># variables fusionnées d'un hôte</span>
ansible all -m ansible.builtin.ping             <span class="cm"># connexion + Python : "pong"</span>
ansible -i inventaires/prod web -m ansible.builtin.command -a "nginx -v"</pre>
<p>Les <b>motifs</b> ciblent finement : <code>web:bdd</code> (union), <code>web:&amp;prod</code> (intersection), <code>all:!web02</code> (exclusion), <code>web0*</code>. L'option <code>--limit</code> (<code>-l</code>) restreint un playbook à un sous-ensemble : <code>--limit web01</code> pour essayer sur un seul frontal.</p>
<div class="tip">Une commande ad hoc est parfaite pour <b>observer</b> (versions, espace disque, état d'un service). Pour <b>modifier</b>, écris une tâche : elle sera relue, rejouable et idempotente.</div>`),
    quiz('Sur l\'inventaire de production, quel motif vise tous les frontaux sauf web02 ?', ['web,web02', 'web:!web02', 'web:&web02'], 1, '<code>!</code> exclut : <code>web:!web02</code> donne web01. La virgule (ou <code>:</code>) fait une <b>union</b>, donc tous les frontaux plus web02 (déjà inclus). <code>&amp;</code> fait une <b>intersection</b> : seulement web02.'),
    mission('cicd-1', 'Recenser le parc', 'Écris les inventaires de recette et de production, place le compte de connexion au bon niveau et vérifie que chaque serveur répond.'),
    recap(['Un inventaire YAML range les hôtes en groupes ; ansible_host dit comment les joindre.', 'Un inventaire par environnement : le même playbook vise la recette ou la production selon -i.', 'group_vars pour le commun, host_vars pour l\'exception ; un dossier group_vars/groupe/ peut séparer clair et chiffré.', 'Les plugins (proxmox, aws_ec2, constructed) découvrent les hôtes à l\'exécution.', 'ansible-inventory --graph et --host montrent ce qu\'Ansible a compris avant d\'agir.']),
  ],
  cards: [
    ['Quelle est la différence entre le nom d\'un hôte dans l\'inventaire et ansible_host ?', 'Le nom identifie l\'hôte pour Ansible ; ansible_host donne l\'adresse ou le nom DNS à joindre.'],
    ['Pourquoi un inventaire par environnement ?', 'Le même playbook vise recette ou production selon -i, sans risque de mélanger les groupes des deux environnements.'],
    ['Où se placent group_vars et host_vars ?', 'À côté du fichier d\'inventaire (ou du playbook) ; Ansible les charge pour les groupes et hôtes correspondants.'],
    ['Que fait le plugin ansible.builtin.constructed ?', 'Il crée des groupes et des variables à partir des variables et faits existants (groups, keyed_groups, compose).'],
    ['Quelle commande affiche les variables fusionnées d\'un hôte ?', 'ansible-inventory -i <inventaire> --host <hôte>.'],
    ['Que signifie le motif web:!web02 ?', 'Tous les hôtes du groupe web sauf web02.'],
  ] },

// ===================================================================== Chapitre 3
{ id: 'c3', name: 'Chapitre 3', title: 'Playbooks, modules et handlers', mins: 35,
  pitch: 'Le premier playbook reprend la main sur un serveur installé à la main : simuler, appliquer, puis prouver qu\'un second passage ne change rien.',
  learn: ['Écrire un playbook avec des modules en nom complet (FQCN) et become', 'Choisir le bon module plutôt que command ou shell', 'Utiliser notify et les handlers pour recharger un service seulement si nécessaire', 'Simuler avec --check --diff et en connaître les limites'],
  scenes: [
    say('Anatomie d\'un playbook', `<pre class="cfgx">---
- name: Frontal de la billetterie       <span class="cm"># un play : des hôtes + des tâches</span>
  hosts: web
  become: true                          <span class="cm"># sudo pour toutes les tâches</span>
  vars:
    site_nom: billetterie-recette.aurora-sport.fr
  tasks:
    - name: Installer nginx
      <span class="ok">ansible.builtin.apt</span>:
        name: nginx
        state: present
        update_cache: true
  handlers:
    - name: Recharger nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded</pre>
<p>Chaque tâche a un <b>nom</b> qui dit l'intention (c'est lui qu'on lit dans la sortie) et appelle un module par son <b>nom complet</b> (FQCN) : <code>ansible.builtin.apt</code> plutôt que <code>apt</code>. Le nom court marche encore, mais il est ambigu dès que deux collections fournissent un module du même nom ; ansible-lint le refuse en profil <code>production</code>.</p>`),
    say('Les modules du quotidien', `<div class="idgrid"><div><b>apt / package</b><span>Paquets : <code>state: present</code>, <code>absent</code>. Évite <code>latest</code>.</span></div><div><b>template</b><span>Fichier généré par Jinja2 à partir de variables, avec <code>--diff</code> lisible.</span></div><div><b>copy / file</b><span>Fichier statique, répertoire, lien, droits (<code>mode: "0644"</code> entre guillemets).</span></div><div><b>service</b><span>État d'un service : <code>started</code>, <code>reloaded</code>, <code>enabled</code>.</span></div><div><b>lineinfile</b><span>Une ligne dans un fichier qu'on ne gère pas en entier.</span></div><div><b>uri</b><span>Appel HTTP : contrôle de santé après déploiement.</span></div></div>
<p><code>command</code> et <code>shell</code> exécutent n'importe quoi, mais ne savent pas si quelque chose a changé : ils rapportent <code>changed</code> à chaque fois. Réserve-les à ce qu'aucun module ne fait, avec <code>creates:</code>, <code>removes:</code> ou <code>changed_when:</code>.</p>
<div class="tip">Le mode s'écrit toujours entre guillemets : <code>mode: 0644</code> sans guillemets est lu comme l'entier octal 420… ou comme le décimal 644 selon les cas. ansible-lint signale <code>risky-octal</code>.</div>`),
    quiz('Il faut que <code>/etc/nginx/sites-enabled/default</code> n\'existe plus sur les frontaux. Quelle tâche choisir ?', ['ansible.builtin.file avec path: /etc/nginx/sites-enabled/default et state: absent', 'ansible.builtin.command: rm -f /etc/nginx/sites-enabled/default', 'ansible.builtin.shell: test -e /etc/nginx/sites-enabled/default && rm /etc/nginx/sites-enabled/default'], 0, 'Le module <code>file</code> avec <code>state: absent</code> décrit l\'état voulu : <code>changed</code> la première fois, <code>ok</code> ensuite, et un <code>--diff</code> lisible. Les deux variantes <code>command</code>/<code>shell</code> fonctionnent, mais rapportent <code>changed</code> à chaque passage (la seconde échoue même quand le fichier n\'existe plus, à cause du code retour de <code>test</code>).'),
    game('cdIdem', 'Idempotent ou pas ? (suite)', 'Les mêmes questions avec <code>command</code>, <code>creates:</code> et <code>template</code>, que tu viens de voir.', { only: [1, 4, 5] }),
    say('Handlers : recharger seulement si nécessaire', `<p>Une tâche qui modifie la configuration de nginx <b>notifie</b> un handler. Le handler ne s'exécute qu'une fois, <b>à la fin du play</b>, et seulement si au moins une tâche notifiante a rapporté <code>changed</code>.</p>
<pre class="cfgx">    - name: Configurer le site
      ansible.builtin.template:
        src: billetterie.conf.j2
        dest: /etc/nginx/conf.d/billetterie.conf
        mode: "0644"
      <span class="ch">notify: Recharger nginx</span></pre>
<p><code>reloaded</code> relit la configuration sans couper les connexions ; <code>restarted</code> coupe tout le monde. Pour un frontal en production, on recharge. Si une tâche échoue après une notification, les handlers ne partent pas (sauf <code>--force-handlers</code>) ; <code>ansible.builtin.meta: flush_handlers</code> les force au milieu du play.</p>`),
    say('Simuler avant d\'appliquer', `<p><code>--check</code> demande à chaque module ce qu'il <b>ferait</b>, sans rien modifier ; <code>--diff</code> montre les différences de contenu. Ensemble, c'est la revue de code appliquée aux serveurs :</p>
<pre class="cfgx">ansible-playbook playbooks/web.yml --syntax-check
ansible-playbook playbooks/web.yml --check --diff
ansible-playbook playbooks/web.yml --list-tasks</pre>
<p>Limites à connaître : une tâche qui dépend de l'effet d'une précédente peut échouer en simulation (le répertoire n'a pas été créé) ; <code>command</code> et <code>shell</code> sont simplement sautés ; un handler de service peut échouer si le paquet n'est pas encore installé. Une simulation verte n'est pas une garantie : c'est un filet.</p>`),
    game('cdRecap', 'Lire un PLAY RECAP', 'À la fin de chaque passage, <code>PLAY RECAP</code> compte par serveur les tâches <code>ok</code> (rien à faire), <code>changed</code> (modifié), <code>failed</code> (échec) et <code>unreachable</code> (connexion impossible). Les extraits viennent de vrais passages sur les serveurs d\'Aurora.', { only: [0, 1, 3, 4] }),
    quiz('Après un premier passage qui a tout mis en conformité, tu relances le playbook sans rien changer. Que doit montrer le PLAY RECAP ?', ['changed=0 et aucun handler exécuté', 'Le même nombre de changed qu\'au premier passage, puisque les tâches sont les mêmes', 'changed=1, à cause du handler qui recharge nginx à chaque fois'], 0, 'Un playbook idempotent ne trouve plus aucun écart : <code>changed=0</code>, et comme aucune tâche n\'a notifié, le handler ne s\'exécute pas. Retrouver les mêmes <code>changed</code> signifierait que des tâches ne sont pas idempotentes. Un handler n\'est pas joué « à chaque fois » : seulement sur notification d\'une tâche <code>changed</code>.'),
    mission('cicd-2', 'Premier playbook', 'Reprends la main sur web-rec01 : simulation, application, puis preuve d\'idempotence.'),
    recap(['Un play associe des hôtes à des tâches ; chaque tâche est nommée et appelle un module en FQCN.', 'Les modules décrivent un état ; command et shell sont le dernier recours, avec creates ou changed_when.', 'notify déclenche un handler à la fin du play, seulement si la tâche a changé quelque chose : on recharge, on ne redémarre pas.', '--check --diff simule et montre les écarts, avec des limites connues.', 'L\'idempotence se prouve au deuxième passage : changed=0.']),
  ],
  cards: [
    ['Pourquoi utiliser le nom complet (FQCN) d\'un module ?', 'Pour lever toute ambiguïté entre collections ; ansible-lint l\'exige en profil production (règle fqcn).'],
    ['Quand un handler s\'exécute-t-il ?', 'Une fois, à la fin du play, si au moins une tâche qui le notifie a rapporté changed.'],
    ['reloaded ou restarted pour nginx en production ?', 'reloaded : la configuration est relue sans couper les connexions en cours.'],
    ['Que font --check et --diff ?', '--check simule sans modifier ; --diff affiche les différences de contenu des fichiers.'],
    ['Pourquoi écrire mode: "0644" entre guillemets ?', 'Sans guillemets, YAML peut interpréter la valeur comme un entier et produire des droits inattendus (règle risky-octal).'],
    ['Comment rendre un command idempotent ?', 'Avec creates: ou removes:, ou un changed_when qui décrit quand la commande a vraiment modifié quelque chose.'],
  ] },

// ===================================================================== Chapitre 4
{ id: 'c4', name: 'Chapitre 4', title: 'Jinja2, variables et faits', mins: 30,
  pitch: 'Un seul template pour deux environnements : à condition de savoir d\'où vient chaque valeur.',
  learn: ['Écrire des templates Jinja2 avec filtres, conditions et boucles', 'Utiliser les faits, register, when et loop', 'Prévoir quelle définition d\'une variable l\'emporte', 'Choisir le bon endroit pour chaque variable'],
  scenes: [
    quiz('Intuition : <code>billetterie_max_body</code> vaut <code>10m</code> dans les valeurs par défaut du rôle et <code>50m</code> dans <code>inventaires/prod/group_vars/web.yml</code>. Quelle valeur reçoit web01 ?', ['10m, parce que le rôle est plus proche du code qui l\'utilise', '50m, parce que les variables d\'inventaire passent avant les valeurs par défaut du rôle', 'Ansible refuse de lancer le playbook à cause du conflit'], 1, 'Les <code>defaults</code> d\'un rôle sont faits pour être surchargés : ils sont <b>tout en bas</b> de la précédence. Toute variable d\'inventaire les écrase. Ansible ne signale jamais ce genre de « conflit » : il applique silencieusement l\'ordre de précédence, d\'où l\'importance de le connaître.', { try: true }),
    say('Jinja2 dans les templates', `<p>Un template est un fichier ordinaire où <code>{{ … }}</code> insère une valeur et <code>{% … %}</code> exprime une logique :</p>
<pre class="cfgx"># {{ ansible_managed }}
server {
    listen 80;
    server_name {{ billetterie_server_name }}{% for a in billetterie_alias | default([]) %} {{ a }}{% endfor %};
    client_max_body_size {{ billetterie_max_body }};
{% if billetterie_csp is defined %}
    add_header Content-Security-Policy "{{ billetterie_csp }}" always;
{% endif %}
}</pre>
<p>Filtres utiles : <code>default()</code>, <code>join(', ')</code>, <code>lower</code>, <code>bool</code>, <code>to_nice_yaml</code>, <code>regex_replace</code>. <code>{{ ansible_managed }}</code> rappelle à celui qui ouvre le fichier sur le serveur qu'il sera écrasé au prochain passage.</p>
<div class="tip">Une variable non définie fait <b>échouer la tâche</b> (<code>'x' is undefined</code>). C'est voulu : mieux vaut un échec franc qu'une configuration avec un champ vide. Le filtre <code>default()</code> sert aux variables vraiment facultatives.</div>`),
    say('Faits, register, conditions et boucles', `<p>Au début d'un play, Ansible collecte les <b>faits</b> de chaque serveur : <code>ansible_facts['distribution']</code>, mémoire, adresses, version de PowerShell… Ils se lisent comme des variables.</p>
<pre class="cfgx">- name: Lire la version de nginx
  ansible.builtin.command: nginx -v
  register: ngx
  changed_when: false          <span class="cm"># une lecture ne change rien</span>

- name: Alerter si la version est trop ancienne
  ansible.builtin.debug:
    msg: "nginx à mettre à jour sur {{ inventory_hostname }}"
  when: "'1.22' in ngx.stderr"

- name: Comptes d'administration
  ansible.builtin.user:
    name: "{{ item }}"
    groups: sudo
    append: true
  loop: [quentin, sofiane]</pre>
<p>Variables magiques : <code>inventory_hostname</code>, <code>group_names</code>, <code>groups['web']</code>, <code>hostvars['pg01']</code> (les variables d'un autre hôte).</p>`),
    say('La précédence, en version utile', `<p>La documentation liste 22 niveaux. Pour travailler, retiens cette échelle, du plus faible au plus fort :</p>
<ol class="must"><li>Valeurs par défaut des rôles (<code>roles/x/defaults/main.yml</code>)</li><li>Variables de groupe de l'inventaire : <code>all</code>, puis les groupes parents, puis les enfants</li><li>Variables d'hôte de l'inventaire, puis <code>host_vars/</code></li><li>Faits de l'hôte</li><li>Variables du play (<code>vars:</code>, <code>vars_files:</code>)</li><li>Variables du rôle (<code>roles/x/vars/main.yml</code>) et paramètres du rôle</li><li><code>set_fact</code> et <code>register</code></li><li>Variables en ligne de commande (<code>-e</code>) : elles gagnent toujours</li></ol>
<p>Règle d'équipe : ce qu'on veut pouvoir changer par environnement va dans <code>defaults</code> du rôle et se surcharge dans <code>group_vars</code> ; on n'écrit jamais dans <code>vars/</code> d'un rôle ce qu'un environnement devrait modifier ; on ne met pas de <code>-e</code> dans un pipeline de production.</p>`),
    game('cdPrecedence', 'Qui gagne ?', 'Pour chaque hôte, trouve la définition qui l\'emporte.'),
    quiz('Sofiane a mis <code>billetterie_root: /srv/www</code> dans <code>roles/billetterie/vars/main.yml</code>. En recette, <code>group_vars/web.yml</code> définit <code>/var/www/billetterie</code>. Que se passe-t-il ?', ['La recette utilise /var/www/billetterie, l\'inventaire passe avant le rôle', 'Ansible fusionne les deux chemins en une liste', 'La recette utilise /srv/www : les vars d\'un rôle passent avant les variables d\'inventaire'], 2, 'Les <code>vars/</code> d\'un rôle sont <b>au-dessus</b> de l\'inventaire : c\'est le piège classique. Seuls les <code>defaults/</code> sont surchargeables simplement. Ansible ne fusionne pas des chaînes en liste (et même les dictionnaires sont remplacés, pas fusionnés, par défaut).'),
    game('sort', 'Où ranger cette variable ?', 'Classe chaque variable à l\'endroit où l\'équipe doit la définir.', { cats: ['defaults du rôle', 'group_vars de l\'environnement', 'Coffre (vault)'], items: [['Taille maximale d\'envoi par défaut : 10m', 0, 'Une valeur raisonnable pour tous, que chaque environnement peut changer.'], ['Nom du site en production : billetterie.aurora-sport.fr', 1, 'Propre à un environnement, connu de tous : inventaire de production.'], ['Mot de passe du rôle PostgreSQL billetterie', 2, 'Un secret ne vit jamais en clair, même dans group_vars.'], ['Racine du site : /var/www/billetterie', 0, 'Même valeur partout, mais modifiable : défaut du rôle.'], ['Compte de connexion ansible_user', 1, 'Commun à un environnement : group_vars/all.yml.'], ['Jeton du canal de supervision', 2, 'Un jeton est un secret : il se chiffre.']] }),
    quiz('Pourquoi éviter <code>-e</code> (extra vars) dans le script d\'une tâche de déploiement en production ?', ['Parce que -e est désactivé quand Ansible tourne dans un conteneur', 'Parce que la valeur gagne sur tout et ne vit pas dans le dépôt relu : elle échappe à la revue et à l\'historique', 'Parce que -e ne fonctionne qu\'avec des chaînes, jamais avec des nombres'], 1, 'Les extra vars écrasent toutes les autres définitions et n\'apparaissent que dans le fichier du pipeline ou la commande : la valeur réelle de production n\'est plus dans l\'inventaire relu. -e fonctionne très bien en conteneur et accepte JSON ou YAML (donc des nombres et des listes).'),
    recap(['Jinja2 : {{ }} pour les valeurs, {% %} pour la logique, filtres comme default() ; une variable indéfinie fait échouer la tâche.', 'Faits, register, when et loop rendent un playbook adaptatif sans quitter le déclaratif.', 'Précédence : defaults du rôle tout en bas, inventaire, play, vars du rôle, set_fact, -e tout en haut.', 'Ce qui varie par environnement : defaults du rôle surchargés par group_vars ; les secrets au coffre.']),
  ],
  cards: [
    ['Que se passe-t-il si un template utilise une variable non définie ?', 'La tâche échoue avec « \'x\' is undefined », sauf si on utilise le filtre default().'],
    ['À quoi sert register ?', 'À enregistrer le résultat d\'une tâche dans une variable (stdout, rc, changed…) pour l\'utiliser ensuite.'],
    ['Quelle variable donne le nom de l\'hôte courant dans l\'inventaire ?', 'inventory_hostname.'],
    ['Qui gagne entre les defaults d\'un rôle et group_vars ?', 'group_vars : les defaults d\'un rôle sont au plus bas de la précédence.'],
    ['Qui gagne entre les vars/ d\'un rôle et group_vars ?', 'Les vars/ du rôle : elles sont au-dessus de l\'inventaire, d\'où la règle de n\'y mettre que des constantes.'],
    ['Quelle source de variable gagne toujours ?', 'Les extra vars passées par -e en ligne de commande.'],
  ] },

// ===================================================================== Chapitre 5
{ id: 'c5', name: 'Chapitre 5', title: 'Rôles, collections et qualité du code', mins: 34,
  pitch: 'Un rôle bien découpé sert la recette comme la production ; ansible-lint et Molecule disent s\'il est digne de confiance.',
  learn: ['Structurer un rôle (tasks, handlers, templates, files, defaults, meta)', 'Déclarer et installer des collections avec requirements.yml', 'Appliquer ansible-lint et yamllint, utiliser tags et --limit', 'Situer Molecule dans le test des rôles'],
  scenes: [
    say('Anatomie d\'un rôle', `<pre class="cfgx">roles/billetterie/
├── defaults/main.yml    <span class="cm"># variables modifiables (précédence la plus basse)</span>
├── vars/main.yml        <span class="cm"># constantes internes (précédence haute)</span>
├── tasks/main.yml       <span class="cm"># une LISTE de tâches, sans hosts:</span>
├── handlers/main.yml
├── templates/billetterie.conf.j2
├── files/index.html
└── meta/main.yml        <span class="cm"># auteur, version minimale, dépendances</span></pre>
<p><code>ansible-galaxy role init roles/billetterie</code> crée ce squelette. Dans un rôle, <code>src: index.html</code> est cherché dans <code>files/</code>, <code>src: billetterie.conf.j2</code> dans <code>templates/</code>. Le playbook se réduit alors à :</p>
<pre class="cfgx">- name: Frontal de la billetterie
  hosts: web
  become: true
  roles:
    - billetterie</pre>`),
    say('Collections et requirements.yml', `<p>Les modules hors <code>ansible.builtin</code> viennent de collections. On les déclare <b>dans le dépôt</b>, avec une contrainte de version, pour que ton poste et le pipeline installent la même chose :</p>
<pre class="cfgx">---
collections:
  - name: community.postgresql
    version: ">=4.1.0"
  - name: ansible.windows
    version: "3.2.0"           <span class="cm"># figé : mise à jour volontaire, par requête de fusion</span></pre>
<pre class="cfgx">ansible-galaxy collection install -r collections/requirements.yml
ansible-galaxy collection list</pre>
<p>Le chemin d'installation suit <code>collections_path</code> de ansible.cfg. Dans un pipeline, chaque tâche démarre dans un <b>conteneur neuf</b> : soit l'image contient déjà les collections, soit chaque tâche qui en a besoin les installe. Les entreprises qui ont AAP s'appuient sur un hub privé (Automation Hub) plutôt que sur Galaxy en direct.</p>`),
    quiz('Le pipeline échoue avec <code>couldn\'t resolve module/action \'ansible.windows.win_feature\'</code> alors que tout marche depuis ton poste. Cause la plus probable ?', ['La collection est installée sur ton poste mais pas dans le conteneur de la tâche de déploiement', 'Le module win_feature a été retiré d\'ansible-core 2.22', 'Le runner n\'a pas les droits d\'administrateur sur SRV-FICHIERS01'], 0, 'Chaque tâche de pipeline part d\'une image propre : ce que tu as installé avec ansible-galaxy sur adm-ql01 n\'y est pas. Installe la collection dans la tâche (<code>ansible-galaxy collection install -r …</code>) ou dans l\'image. <code>win_feature</code> n\'a jamais fait partie d\'ansible-core : il vit dans <code>ansible.windows</code>. Un problème de droits donnerait une erreur à l\'exécution, pas une erreur de chargement du module.'),
    say('Contrôler la qualité', `<p><b>yamllint</b> vérifie la forme YAML (indentation, espaces en fin de ligne, valeurs booléennes). <b>ansible-lint</b> connaît Ansible : noms de tâches, FQCN, <code>command</code> au lieu d'un module, droits de fichiers, <code>latest</code>… Ses règles sont regroupées en profils cumulatifs : <code>min</code>, <code>basic</code>, <code>moderate</code>, <code>safety</code>, <code>shared</code>, <code>production</code>.</p>
<pre class="cfgx">ansible-lint                       <span class="cm"># tout le dépôt, profil configuré (production chez Aurora)</span>
ansible-lint playbooks/web.yml
yamllint .</pre>
<p>Pour cibler une exécution : <code>--tags config</code> ne joue que les tâches étiquetées <code>config</code> (<code>always</code> et <code>never</code> sont des étiquettes spéciales), <code>--limit web01</code> un seul serveur. Les deux combinés donnent un correctif chirurgical… à condition qu'il soit dans le code.</p>`),
    game('order', 'Un test Molecule', 'Molecule teste un rôle dans des machines ou conteneurs jetables. Remets dans l\'ordre les étapes principales de <code>molecule test</code>.', { items: ['dependency : installer les collections et rôles requis', 'syntax : vérifier la syntaxe du playbook de test', 'create : créer les instances de test', 'converge : appliquer le rôle', 'idempotence : rejouer et exiger changed=0', 'verify : vérifier l\'état obtenu (tests)', 'destroy : supprimer les instances'] }),
    quiz('ansible-lint signale <code>name[play]</code> dans <code>roles/billetterie/tests/test.yml</code>, un fichier créé par ansible-galaxy role init. Quelle est la bonne réaction ?', ['Désactiver la règle name pour tout le dépôt dans .ansible-lint', 'Passer le profil d\'ansible-lint de production à min', 'Supprimer ce dossier de test inutile, ou nommer le play s\'il sert vraiment'], 2, 'Le squelette de Galaxy contient un play de test sans nom. S\'il ne sert pas (Molecule a ses propres scénarios), on le supprime ; sinon on le corrige. Désactiver la règle partout ou baisser le profil affaiblit le contrôle sur tout le reste du code pour un fichier sans intérêt.'),
    mission('cicd-3', 'Un rôle, deux environnements', 'Factorise le frontal en rôle, porte les différences par l\'inventaire, et mesure l\'écart avec la production sans la toucher.'),
    recap(['Un rôle regroupe tâches, handlers, templates, fichiers et valeurs par défaut ; le playbook ne fait plus que l\'appeler.', 'Les collections se déclarent avec leur version dans requirements.yml ; chaque tâche de pipeline les installe ou les trouve dans l\'image.', 'yamllint contrôle la forme, ansible-lint les bonnes pratiques Ansible par profils.', '--tags et --limit ciblent une exécution ; Molecule teste un rôle de bout en bout, idempotence comprise.']),
  ],
  cards: [
    ['Quelle différence entre defaults/ et vars/ dans un rôle ?', 'defaults/ : valeurs modifiables, précédence la plus basse ; vars/ : constantes internes, précédence haute.'],
    ['Que contient collections/requirements.yml ?', 'La liste des collections nécessaires au dépôt, avec leurs contraintes de version, pour ansible-galaxy collection install -r.'],
    ['Quels sont les profils d\'ansible-lint ?', 'min, basic, moderate, safety, shared et production, du moins au plus exigeant.'],
    ['À quoi servent les étiquettes always et never ?', 'always : tâche jouée même avec --tags ; never : tâche jouée seulement si on demande explicitement son étiquette.'],
    ['Que vérifie l\'étape idempotence de Molecule ?', 'Qu\'un second passage du rôle ne rapporte aucune tâche changed.'],
  ] },

// ===================================================================== Chapitre 6
{ id: 'c6', name: 'Chapitre 6', title: 'Secrets et serveurs Windows', mins: 34,
  pitch: 'Un mot de passe commité est un mot de passe compromis. Le coffre d\'Ansible, puis les serveurs Windows qui en ont besoin.',
  learn: ['Chiffrer des fichiers et des valeurs avec ansible-vault (fichier, encrypt_string, vault-id)', 'Organiser variables en clair et chiffrées, protéger les sorties avec no_log', 'Détecter les secrets avec gitleaks et savoir quand renouveler', 'Connecter Ansible à Windows Server 2025 (WinRM, PSRP) et utiliser ansible.windows'],
  scenes: [
    say('Le secret qui a fuité', `<p>Sofiane a commité <code>billetterie_db_password: Rct-4f9!kq2x</code> dans <code>group_vars/bdd.yml</code>. Le supprimer dans un nouveau commit ne sert à rien : il reste dans l'<b>historique</b>, sur chaque clone, et demain dans le miroir GitHub d'Ondalis. <code>gitleaks git</code> le retrouve en quelques millisecondes.</p>
<p>La seule réponse sérieuse : <b>considérer le secret comme compromis et le renouveler</b>, puis faire en sorte que le nouveau ne soit jamais en clair. Réécrire l'historique (<code>git filter-repo</code>) peut s'ajouter, mais ne remplace jamais le renouvellement : les copies existent déjà.</p>`),
    say('ansible-vault', `<p>Le coffre d'Ansible chiffre en AES256 avec un mot de passe. Deux usages :</p>
<div class="duo"><div><h4>Un fichier entier</h4><p><code>ansible-vault encrypt group_vars/bdd/vault.yml</code>, puis <code>view</code>, <code>decrypt</code>, <code>rekey</code>. Le fichier commence par <code>$ANSIBLE_VAULT;1.1;AES256</code>.</p></div><div><h4>Une seule valeur</h4><p><code>ansible-vault encrypt_string 'valeur' --name cle</code> produit un bloc <code>cle: !vault |</code> à coller dans un fichier en clair.</p></div></div>
<p>Le motif recommandé sépare les deux mondes : <code>vars.yml</code> en clair déclare <code>billetterie_db_password: "{{ vault_billetterie_db_password }}"</code>, et <code>vault.yml</code> chiffré contient la vraie valeur. On voit ainsi quelles variables existent sans ouvrir le coffre.</p>
<pre class="cfgx">echo '…' > .vault_pass && chmod 600 .vault_pass   <span class="cm"># jamais versionné (.gitignore)</span>
ansible-playbook playbooks/bdd.yml --vault-password-file .vault_pass
ansible-vault encrypt --vault-id prod@prompt group_vars/…  <span class="cm"># étiquette : format 1.2</span></pre>`),
    quiz('Quel est l\'intérêt du motif <code>vars.yml</code> (en clair) + <code>vault.yml</code> (chiffré) plutôt qu\'un seul fichier chiffré ?', ['On voit quelles variables existent et où elles servent sans déchiffrer, et la relecture reste possible', 'ansible-vault ne sait chiffrer que des fichiers qui contiennent une seule variable', 'Le fichier en clair accélère le déchiffrement au moment de l\'exécution'], 0, 'Un fichier entièrement chiffré est opaque en requête de fusion : on ne sait même pas quelles variables il définit. Avec l\'indirection, les noms restent lisibles et grep-ables, seules les valeurs sont chiffrées. ansible-vault chiffre n\'importe quel fichier, et le motif n\'a aucun effet sur les performances.'),
    say('Ne pas laisser fuir à l\'exécution', `<p>Chiffrer au repos ne suffit pas : un module qui échoue peut afficher ses arguments, mot de passe compris, dans la sortie… et donc dans le journal du pipeline. <code>no_log: true</code> remplace le résultat de la tâche par un message neutre :</p>
<pre class="cfgx">    - name: Créer le rôle applicatif
      community.postgresql.postgresql_user:
        name: billetterie
        password: "{{ billetterie_db_password }}"
      become_user: postgres
      <span class="ch">no_log: true</span></pre>
<p>Côté dépôt, <code>gitleaks dir .</code> (fichiers) et <code>gitleaks git</code> (historique) cherchent les motifs de secrets ; on les lance en local et dans le pipeline. Le <code>.gitignore</code> exclut <code>.vault_pass*</code> : le mot de passe du coffre ne doit exister que sur les postes autorisés et dans une variable protégée du pipeline.</p>`),
    game('pick', 'Où va ce secret ?', 'Pour chaque situation, choisis la réponse d\'un responsable d\'infrastructure.', { rounds: [
      { p: 'Le mot de passe PostgreSQL de production, utilisé par un rôle.', o: ['En clair dans group_vars/bdd.yml, le dépôt est privé', 'Dans group_vars/bdd/vault.yml chiffré, référencé par vars.yml', 'Dans une extra var -e passée à la main à chaque exécution'], a: 1, w: 'Chiffré dans le dépôt, avec l\'indirection vars/vault : versionné, relu, utilisable par le pipeline. Un dépôt privé reste lu par des dizaines de personnes et copié partout.' },
      { p: 'Le mot de passe du coffre lui-même, pour le pipeline. (GitLab sait garder des <b>variables CI/CD</b> hors du dépôt : de type <b>Fichier</b>, la valeur arrive dans un fichier temporaire ; <b>protégée</b>, seules les branches verrouillées comme main la reçoivent ; <b>masquée</b>, elle est cachée dans les journaux. Tu les régleras aux chapitres 7 et 8.)', o: ['Dans .vault_pass commité, puisque tout le reste est chiffré', 'Dans le script du .gitlab-ci.yml', 'Dans une variable CI/CD de type Fichier, protégée et masquée'], a: 2, w: 'Le pipeline le reçoit sous forme de fichier temporaire, seulement sur les branches protégées, et la valeur est masquée dans les journaux. Commité, il annule tout le chiffrement.' },
      { p: 'Un jeton déjà commité en clair il y a trois semaines sur une branche fusionnée.', o: ['Le renouveler, chiffrer le nouveau, et seulement ensuite envisager de nettoyer l\'historique', 'Supprimer la ligne dans un nouveau commit', 'Réécrire l\'historique avec git filter-repo et forcer le push'], a: 0, w: 'Trois semaines de clones, de caches et de journaux : le jeton est compromis. Le renouvellement est obligatoire ; le nettoyage d\'historique est un complément, jamais une solution.' },
    ] }),
    say('Les serveurs Windows', `<p><code>SRV-FICHIERS01</code> tourne sous Windows Server 2025. Ansible s'y connecte par <b>WinRM</b> en HTTPS (port 5986), avec un compte de service du domaine ; les modules viennent de la collection <code>ansible.windows</code> (et <code>community.windows</code> pour le reste).</p>
<pre class="cfgx"><span class="cm"># inventaires/prod/group_vars/windows/vars.yml</span>
ansible_connection: winrm
ansible_port: 5986
ansible_winrm_transport: ntlm          <span class="cm"># kerberos si le nœud de contrôle est intégré au domaine</span>
ansible_winrm_server_cert_validation: validate
ansible_user: svc-ansible@AURORA.LOCAL
ansible_password: "{{ vault_ansible_password }}"</pre>
<p>Pas de <code>become</code> ni de Python : les modules sont en PowerShell. <code>ansible.windows.win_ping</code> teste la connexion ; <code>win_feature</code>, <code>win_service</code>, <code>win_file</code>, <code>win_copy</code>, <code>win_reboot</code> couvrent l'essentiel. <code>ansible_connection: psrp</code> est une alternative plus rapide ; OpenSSH, présent dans Windows Server 2025, en est une autre.</p>`),
    quiz('<code>win_ping</code> sur SRV-FICHIERS01 renvoie <code>ntlm: the specified credentials were rejected by the server</code>. Que vérifies-tu en premier ?', ['Que Python 3 est bien installé sur le serveur Windows', 'Que le port 22 est ouvert sur le pare-feu du serveur', 'Le compte et le mot de passe utilisés, donc que le coffre est bien déchiffré avec le bon mot de passe'], 2, 'L\'erreur vient de l\'authentification WinRM : la connexion réseau fonctionne, ce sont les identifiants qui sont refusés (souvent un <code>--vault-password-file</code> oublié ou un mot de passe expiré). Windows n\'a pas besoin de Python pour Ansible, et WinRM n\'utilise pas le port 22.'),
    mission('cicd-4', 'Le secret au coffre', 'Constate la fuite, installe les collections, chiffre et renouvelle le mot de passe PostgreSQL, et prouve qu\'aucun secret ne reste en clair.'),
    recap(['Un secret commité est compromis : on le renouvelle, puis on chiffre le nouveau.', 'ansible-vault chiffre un fichier ou une valeur (encrypt_string) ; l\'indirection vars.yml / vault.yml garde les noms lisibles.', 'Le mot de passe du coffre ne se versionne jamais ; no_log protège les sorties ; gitleaks surveille fichiers et historique.', 'Windows : WinRM en HTTPS (5986) ou PSRP, modules ansible.windows, mot de passe du compte de service au coffre.']),
  ],
  cards: [
    ['Que faire d\'un secret découvert dans l\'historique git ?', 'Le considérer comme compromis et le renouveler ; nettoyer l\'historique n\'est qu\'un complément.'],
    ['Que produit ansible-vault encrypt_string ?', 'Une valeur chiffrée au format cle: !vault | à placer dans un fichier YAML en clair.'],
    ['À quoi sert le motif vars.yml / vault.yml ?', 'Garder lisibles les noms des variables (vars.yml) en ne chiffrant que les valeurs (vault.yml, préfixe vault_).'],
    ['Que fait no_log: true ?', 'Il masque les arguments et le résultat de la tâche dans la sortie, journaux de pipeline compris.'],
    ['Quel port et quelle collection pour gérer Windows en WinRM HTTPS ?', 'Le port 5986, avec les modules de la collection ansible.windows.'],
    ['Quelle différence entre gitleaks dir et gitleaks git ?', 'dir analyse les fichiers présents ; git analyse tout l\'historique des commits.'],
  ] },

// ===================================================================== Chapitre 7
{ id: 'c7', name: 'Chapitre 7', title: 'Git et GitLab CI', mins: 38,
  pitch: 'Chaque modification devient une branche, une requête de fusion et un pipeline : la recette se déploie toute seule après la fusion.',
  learn: ['Appliquer le flux branche, requête de fusion, fusion', 'Écrire un .gitlab-ci.yml : stages, jobs, script, image, tags, rules, environment', 'Distinguer artefacts et cache, utiliser needs et les variables prédéfinies', 'Comprendre le rôle des runners et de leurs étiquettes'],
  scenes: [
    say('Le flux de travail', `<p>Les bases de git (commit, branche, diff) ont été vues dans <b>Automatisation réseau</b>. Ici, la règle est simple : <code>main</code> reflète ce qui doit tourner ; on n'y pousse jamais directement.</p>
<pre class="cfgx">git switch -c ci/pipeline            <span class="cm"># une branche par modification</span>
git add .gitlab-ci.yml && git commit -m "Pipeline GitLab CI"
git push -u origin ci/pipeline -o merge_request.create -o merge_request.title="Pipeline GitLab CI"
glab mr view 1                        <span class="cm"># ou la console GitLab</span>
glab mr merge 1 --yes</pre>
<p>Les <b>options de push</b> (<code>-o merge_request.create</code>, <code>merge_request.target</code>, <code>ci.skip</code>…) sont propres à GitLab. <code>glab</code>, la CLI officielle, fait le reste : <code>glab ci lint</code> (fait valider <code>.gitlab-ci.yml</code> par GitLab avant de pousser), <code>glab ci status</code> (état du pipeline, <code>--branch main</code> pour une autre branche), <code>glab ci trace &lt;tâche&gt;</code> (journal d'une tâche), <code>glab mr list</code>, <code>glab mr approve</code>, <code>glab variable set</code>. Après une fusion, <code>git switch main</code> puis <code>git pull</code> ramènent ta copie locale à jour.</p>`),
    say('Anatomie de .gitlab-ci.yml', `<pre class="cfgx">stages: [lint, test, deploy]          <span class="cm"># ordre des étapes</span>

default:
  image: registry.aurora.local/outils/ansible:2.22   <span class="cm"># image de conteneur : Debian + Ansible prêts</span>
  tags: [ansible]                     <span class="cm"># runner qui porte cette étiquette</span>

ansible-lint:
  stage: lint
  script:
    - ansible-galaxy collection install -r collections/requirements.yml
    - ansible-lint

deploy_recette:
  stage: deploy
  script:
    - ansible-playbook -i inventaires/recette playbooks/web.yml
  environment:                        <span class="cm"># inscrit le déploiement dans l'historique « recette »</span>
    name: recette
    url: http://billetterie-recette.aurora-sport.fr
  rules:                              <span class="cm"># condition : seulement sur main (écran suivant)</span>
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH</pre>
<p>Chaque <b>tâche</b> (job) s'exécute dans un conteneur neuf, avec une copie du dépôt au commit voulu. Les tâches d'une même étape tournent en parallèle ; une étape ne démarre que si la précédente a réussi. Une ligne de <code>script</code> qui renvoie un code non nul fait échouer la tâche.</p>`),
    say('D\'où part un pipeline', `<p>Un même <code>.gitlab-ci.yml</code> sert dans trois situations : un <b>push</b> sur une branche (pipeline de branche), l'ouverture ou la mise à jour d'une <b>requête de fusion</b> (pipeline de requête de fusion), et la pose d'une <b>étiquette</b> git qui marque une version (<code>v2.4.0</code>).</p>
<p>Pour qu'une tâche sache où elle est, GitLab lui fournit des <b>variables prédéfinies</b>, lisibles dans le script et dans les <code>rules</code> avec un <code>$</code> : <code>CI_PIPELINE_SOURCE</code>, <code>CI_COMMIT_BRANCH</code>, <code>CI_COMMIT_TAG</code>, <code>CI_DEFAULT_BRANCH</code> (<code>main</code> ici). Toutes ne sont pas définies partout : lis-les en situation.</p>`),
    game('cdSource', 'D\'où vient ce pipeline ?', 'Lis les variables reçues par la tâche et déduis la situation.'),
    quiz('Le pipeline de la requête de fusion n\'a pas lancé <code>deploy_recette</code>. Pourquoi est-ce le comportement voulu ?', ['La règle n\'ajoute la tâche que si CI_COMMIT_BRANCH vaut la branche par défaut, ce qui n\'est vrai qu\'après la fusion dans main', 'Les tâches de déploiement ne s\'exécutent jamais tant qu\'un environnement n\'est pas créé à la main', 'Le runner ansible refuse les tâches qui contiennent le mot-clé environment'], 0, 'Dans un pipeline de requête de fusion, <code>CI_COMMIT_BRANCH</code> n\'est même pas définie (on a <code>CI_MERGE_REQUEST_SOURCE_BRANCH_NAME</code>), et sur une branche de travail elle ne vaut pas <code>main</code> : la règle est fausse, la tâche n\'est pas ajoutée. Un environnement est créé automatiquement au premier déploiement, et un runner n\'a aucune règle sur le mot-clé environment.'),
    say('rules, needs, artefacts et cache', `<div class="idgrid"><div><b>rules</b><span>Liste de conditions évaluées dans l'ordre ; la <b>première</b> vraie décide. Elle peut préciser <code>when: manual</code> (tâche ajoutée mais lancée à la main, bouton ▶) ou <code>never</code>. Aucune vraie : la tâche n'est pas dans le pipeline. <code>=~ /^v\\d+/</code> teste une expression régulière (« commence par v puis un chiffre »). Remplace <code>only/except</code>, déconseillés.</span></div><div><b>workflow:rules</b><span>Décide si le pipeline entier est créé : utile pour éviter les doublons branche + requête de fusion.</span></div><div><b>needs</b><span>Une tâche démarre dès que celles qu'elle cite sont finies, sans attendre toute l'étape : un graphe (DAG) plutôt qu'une file.</span></div><div><b>artifacts</b><span>Fichiers produits par une tâche, conservés et transmis aux étapes suivantes (rapport ansible-lint, plan).</span></div><div><b>cache</b><span>Accélération entre pipelines (collections téléchargées) ; jamais garanti, jamais pour transmettre un résultat.</span></div><div><b>Variables prédéfinies</b><span><code>CI_COMMIT_SHA</code>, <code>CI_PIPELINE_SOURCE</code>, <code>CI_DEFAULT_BRANCH</code>, <code>CI_ENVIRONMENT_NAME</code>…</span></div></div>`),
    game('cdRules', 'Quelles tâches dans ce pipeline ?', 'Même fichier, quatre contextes : coche les tâches que GitLab ajoutera.'),
    say('Les runners', `<p>GitLab ne fait qu'orchestrer : ce sont les <b>runners</b> (le programme <code>gitlab-runner</code>, version 19.6 ici) qui exécutent les tâches. Chez Aurora, ils utilisent l'exécuteur <b>docker</b> : chaque tâche dans un conteneur jetable, à partir de l'image indiquée.</p>
<p>Un runner prend une tâche si <b>toutes</b> les étiquettes de la tâche figurent dans les siennes (ou s'il accepte les tâches non étiquetées). <code>runner-ansible</code> (étiquette <code>ansible</code>) joint le réseau de recette ; il ne voit pas la production. On crée un runner depuis l'interface (<b>Paramètres › CI/CD › Runners</b>), qui fournit un jeton d'authentification <code>glrt-…</code> ; l'ancien jeton d'enregistrement partagé est déprécié.</p>
<div class="tip">Une tâche « en attente » indéfiniment, c'est presque toujours une étiquette qu'aucun runner en ligne ne porte, ou un runner protégé face à une branche qui ne l'est pas.</div>`),
    explore('cicd-8', 'Le pipeline qui a livré la recette', 'La console GitLab montre l\'historique réel du projet. Son menu de gauche te servira dans toutes les missions : <b>Code</b> (requêtes de fusion, dépôt, branches, commits), <b>Compilation</b> (pipelines, tâches, éditeur de pipeline), <b>Opérer</b> (environnements) et <b>Paramètres</b> (dépôt, requêtes de fusion, CI/CD). Retrouve comment la recette a été déployée.', { t: 'Dans Compilation › Tâches, ouvre le journal d\'une tâche deploy_recette réussie', c: L => ev(L, 'job-view', e => e.name === 'deploy_recette' && e.status === 'success') }),
    quiz('Une tâche reste « En attente » avec le message « aucun runner en ligne ne correspond ». Elle porte <code>tags: [prod]</code> et tourne sur une branche de travail. <code>runner-prod</code> est en ligne, protégé, étiqueté <code>prod</code>. Explication ?', ['Le runner est surchargé : il faut augmenter sa concurrence', 'Un runner protégé ne prend que les tâches des branches protégées : la branche de travail ne l\'est pas', 'Les étiquettes sont sensibles à la casse et prod doit s\'écrire PROD'], 1, 'C\'est exactement l\'effet recherché par la protection : les accès à la production ne servent qu\'au code fusionné dans <code>main</code>. Un runner surchargé met les tâches en file, il ne les déclare pas sans correspondance. Les étiquettes sont comparées telles quelles, et ici elles sont identiques.'),
    mission('cicd-5', 'Premier pipeline', 'Écris le pipeline sur une branche, fais-le passer par une requête de fusion, et vérifie que main déploie la recette.'),
    recap(['On n\'écrit jamais directement sur main : branche, requête de fusion, pipeline, fusion.', '.gitlab-ci.yml : stages, jobs avec script, image, tags ; chaque tâche dans un conteneur neuf.', 'rules décide de la présence d\'une tâche (première règle vraie) ; needs crée un graphe ; artefacts pour transmettre, cache pour accélérer.', 'Les runners exécutent ; les étiquettes et la protection décident lequel prend quelle tâche.']),
  ],
  cards: [
    ['Que fait l\'option git push -o merge_request.create ?', 'Elle demande à GitLab de créer une requête de fusion pour la branche poussée.'],
    ['Comment GitLab évalue-t-il une liste de rules ?', 'Dans l\'ordre : la première règle vraie décide ; si aucune n\'est vraie, la tâche n\'est pas ajoutée.'],
    ['Différence entre artifacts et cache ?', 'Les artefacts transmettent des fichiers produits aux étapes suivantes ; le cache accélère des pipelines sans garantie.'],
    ['À quoi sert needs ?', 'À démarrer une tâche dès que ses dépendances sont terminées, sans attendre toute l\'étape précédente.'],
    ['Quand un runner prend-il une tâche étiquetée ?', 'Quand toutes les étiquettes de la tâche figurent parmi les siennes et, s\'il est protégé, que la branche est protégée.'],
    ['Quelle commande suit le pipeline de la branche courante ?', 'glab ci status (et glab ci trace <tâche> pour le journal).'],
  ] },

// ===================================================================== Chapitre 8
{ id: 'c8', name: 'Chapitre 8', title: 'Qualité et sécurité de la chaîne', mins: 38,
  pitch: 'Un pipeline qui peut déployer en production est une cible : on le lit, on le répare, on le verrouille.',
  learn: ['Lire le journal d\'une tâche en échec et en déduire la correction', 'Protéger branches, variables et runners selon le moindre privilège', 'Imposer pipeline vert et approbation avant fusion', 'Sécuriser la chaîne d\'approvisionnement : images, versions, signature'],
  scenes: [
    say('Lire un pipeline rouge', `<p>Un pipeline rouge n'est pas une panne : c'est un contrôle qui a fait son travail. La méthode :</p>
<ol class="must"><li>Repérer la <b>première</b> tâche en échec dans le graphe : les suivantes sont souvent ignorées par conséquence.</li><li>Ouvrir son journal et aller à la fin : la dernière commande (<code>$ …</code>) et son code de sortie (<code>ERROR: Job failed: exit code 2</code>).</li><li>Remonter au message de l'outil : règle ansible-lint et fichier:ligne, secret détecté par gitleaks, erreur YAML.</li><li>Corriger <b>sur la branche</b>, pousser : un nouveau pipeline se lance. Relancer sans rien changer ne sert qu'aux échecs transitoires (réseau, registre).</li></ol>
<p><code>allow_failure: true</code> laisse passer une tâche en échec avec un avertissement : acceptable pour un contrôle informatif, jamais pour les contrôles de sécurité.</p>`),
    game('cdYamlLine', 'La ligne fautive', 'Le pipeline refuse de démarrer ou ansible-playbook ne charge pas le fichier : trouve la ligne en cause.'),
    say('Le moindre privilège dans GitLab', `<div class="idgrid"><div><b>Branche protégée</b><span><code>main</code> : « Autorisé à pousser et fusionner : Personne », « Autorisé à fusionner : Mainteneurs », push forcé interdit. Tout passe par une requête de fusion. <i>Paramètres › Dépôt › Branches protégées.</i></span></div><div><b>Variable protégée</b><span>Exposée seulement aux pipelines des branches et étiquettes protégées : une branche de travail ne peut pas l'exfiltrer. <i>Paramètres › CI/CD › Variables</i>, comme les deux suivantes.</span></div><div><b>Variable masquée</b><span>Remplacée par <code>[MASKED]</code> dans les journaux (8 caractères minimum). « Masquée et cachée » : jamais réaffichée.</span></div><div><b>Type Fichier</b><span>La valeur est écrite dans un fichier temporaire, la variable contient son chemin : idéal pour <code>--vault-password-file</code>.</span></div><div><b>Runner protégé</b><span>Ne prend que les tâches des branches protégées. C'est lui qui porte la clé SSH de la production. <i>Paramètres › CI/CD › Runners.</i></span></div><div><b>Revue obligatoire</b><span>« Les pipelines doivent réussir » et au moins une approbation, auteur exclu. <i>Paramètres › Requêtes de fusion.</i></span></div></div>`),
    explore('cicd-6', 'Le contrôle de secrets qui bloque', 'La requête de fusion de Hugo est rouge. Lis ce que dit la tâche de détection de secrets.', { t: 'Ouvre le journal de la tâche gitleaks en échec', c: L => ev(L, 'job-view', e => e.name === 'gitleaks' && e.status === 'failed') }),
    quiz('Hugo ouvre une requête de fusion depuis une branche de travail et ajoute <code>echo $ANSIBLE_VAULT_PASSWORD</code> dans un script. La variable est protégée. Que voit-il dans le journal ?', ['Le contenu du mot de passe, puisque la variable est de type Fichier', 'La valeur remplacée par [MASKED], mais le fichier est bien fourni à la tâche', 'Rien d\'utile : une variable protégée n\'est pas exposée aux pipelines d\'une branche non protégée'], 2, 'La protection agit en amont : la variable n\'est pas injectée du tout dans un pipeline de branche non protégée, la ligne affiche une chaîne vide. Le masquage, lui, ne concerne que les pipelines qui reçoivent la variable. Et pour une variable de type Fichier, <code>echo</code> afficherait un chemin, pas le contenu.'),
    explore('cicd-6', 'Où se règlent les verrous', 'Avant de durcir le projet en mission, repère les pages. Rien n\'est encore verrouillé : <code>main</code> n\'a aucune protection et une requête de fusion peut être fusionnée sans approbation.', { t: 'Ouvre Paramètres › Dépôt et trouve la section Branches protégées', c: L => R(L, 'set-repo') }),
    say('La chaîne d\'approvisionnement', `<p>Le pipeline exécute du code venu d'ailleurs : image de conteneur, collections, actions. Chaque maillon doit être maîtrisé :</p>
<ul><li><b>Images</b> : registre interne, version précise et idéalement <b>digest</b> (<code>…/ansible@sha256:…</code>) plutôt que <code>latest</code> ; reconstruites régulièrement pour les correctifs.</li><li><b>Dépendances</b> : collections figées dans <code>requirements.yml</code>, mises à jour par requête de fusion.</li><li><b>Signature et provenance</b> : signer les images (Sigstore cosign) et vérifier la signature avant usage ; les attestations de provenance (SLSA) disent quel pipeline a produit quoi.</li><li><b>Secrets</b> : gitleaks dans le pipeline, variables protégées, durée de vie courte quand c'est possible (OIDC, chapitre 10).</li><li><b>Revue</b> : approbations, et un fichier <code>CODEOWNERS</code> pour exiger l'avis de l'équipe concernée sur certains chemins (<code>inventaires/prod/</code>).</li></ul>`),
    quiz('Pourquoi désigner l\'image du pipeline par son digest (<code>@sha256:…</code>) plutôt que par l\'étiquette <code>ansible:2.22</code> ?', ['Une étiquette peut être déplacée vers une autre image ; un digest désigne un contenu unique et vérifiable', 'Le digest télécharge l\'image plus vite parce qu\'il est plus court', 'Le runner docker refuse les images désignées par une étiquette depuis GitLab 19'], 0, 'Une étiquette est un pointeur modifiable : quelqu\'un (ou une compromission du registre) peut la faire pointer ailleurs. Le digest est l\'empreinte du contenu : même image, toujours. Il n\'accélère rien, et les étiquettes restent acceptées par le runner.'),
    explore('cicd-8', 'Le runner qui détient la production', 'Ouvre les paramètres du runner qui exécute les déploiements de production et vérifie sa configuration.', { t: 'Ouvre la page de modification de runner-prod', c: L => R(L, 'runners/9') }),
    mission('cicd-6', 'Pipeline rouge et chaîne durcie', 'Lis les journaux, répare la branche de Hugo, verrouille le projet, puis fusionne proprement.'),
    recap(['Lire un pipeline : première tâche en échec, fin du journal, message de l\'outil, correction sur la branche.', 'Branche main protégée (personne ne pousse), pipelines obligatoires, au moins une approbation hors auteur.', 'Variables protégées (seulement les branches protégées), masquées dans les journaux, de type Fichier pour les mots de passe.', 'Runners protégés pour la production ; images par digest, dépendances figées, signatures vérifiées.']),
  ],
  cards: [
    ['Quelle est la première chose à lire dans un pipeline rouge ?', 'Le journal de la première tâche en échec, en partant de la fin : dernière commande et message de l\'outil.'],
    ['Qu\'est-ce qu\'une variable CI/CD protégée ?', 'Une variable exposée uniquement aux pipelines des branches et étiquettes protégées.'],
    ['Que fait une variable de type Fichier ?', 'GitLab écrit la valeur dans un fichier temporaire et place son chemin dans la variable.'],
    ['Pourquoi protéger le runner qui déploie en production ?', 'Pour qu\'il ne prenne que les tâches des branches protégées, et que du code non relu ne puisse pas utiliser ses accès.'],
    ['Quels réglages empêchent de fusionner du code non contrôlé ?', '« Les pipelines doivent réussir » et une règle d\'approbation, avec main protégée contre le push.'],
    ['Pourquoi désigner une image par digest ?', 'Le digest identifie un contenu unique ; une étiquette peut être déplacée vers une autre image.'],
  ] },

// ===================================================================== Chapitre 9
{ id: 'c9', name: 'Chapitre 9', title: 'Livrer en production, revenir en arrière', mins: 38,
  pitch: 'La production se mérite : environnement protégé, approbation, déploiement serveur par serveur, et un retour arrière répété avant d\'en avoir besoin.',
  learn: ['Configurer un environnement protégé avec approbation des déploiements', 'Déployer progressivement avec serial, max_fail_percentage et contrôles de santé', 'Choisir entre redéploiement, git revert et correctif vers l\'avant', 'Éviter les déploiements concurrents (resource_group)'],
  scenes: [
    say('Environnements protégés et approbations', `<p>Un <b>environnement</b> GitLab garde l'historique des déploiements : quel commit, quand, par qui, avec quel résultat. Protéger <code>production</code> (<b>Paramètres › CI/CD › Environnements protégés</b>) ajoute deux verrous :</p>
<div class="duo"><div><h4>Qui peut déployer</h4><p>Seuls les mainteneurs peuvent lancer une tâche qui cible cet environnement.</p></div><div><h4>Approbations</h4><p>Chaque déploiement attend <b>N approbations</b> d'approbateurs désignés ; celui qui l'a déclenché ne peut pas s'approuver lui-même.</p></div></div>
<pre class="cfgx">deploy_prod:
  stage: deploy
  needs: [deploy_recette]
  tags: [prod]                       <span class="cm"># runner-prod, protégé</span>
  resource_group: production         <span class="cm"># un seul déploiement à la fois</span>
  environment:
    name: production
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual</pre>`),
    say('Déployer serveur par serveur', `<p>Même approuvé, un déploiement peut casser. On limite le <b>rayon d'impact</b> dans le playbook :</p>
<pre class="cfgx">- name: Frontal de la billetterie
  hosts: web
  become: true
  serial: 1                     <span class="cm"># un lot = un serveur ; aussi "30%" ou [1, 5, "50%"]</span>
  max_fail_percentage: 0        <span class="cm"># un échec dans un lot arrête tout</span>
  roles:
    - billetterie
  post_tasks:
    - name: Vérifier que le site répond
      ansible.builtin.uri:
        url: "http://{{ ansible_host }}/"
        status_code: 200</pre>
<p>Le contrôle de santé <b>après chaque lot</b> transforme « le site ne répond plus » en échec de déploiement, qui arrête la suite. Avec un répartiteur de charge, on retire le serveur du pool avant (<code>pre_tasks</code> avec <code>delegate_to</code>) et on le remet après.</p>`),
    quiz('Deux frontaux, <code>serial: 1</code>, <code>max_fail_percentage: 0</code>. La tâche template échoue sur web01. Que devient web02 ?', ['Il est mis à jour quand même, max_fail_percentage ne compte que les serveurs injoignables', 'Il n\'est pas touché : le lot de web01 a échoué, le play s\'arrête avant le lot suivant', 'Il est mis à jour, puis Ansible revient automatiquement en arrière sur les deux'], 1, 'Avec un serveur par lot, l\'échec de web01 représente 100 % du lot, au-delà de 0 % : le play s\'interrompt et web02 garde sa version. <code>max_fail_percentage</code> compte les échecs de tâches comme les hôtes injoignables. Ansible n\'a pas de retour arrière automatique : c\'est à la chaîne de livraison de le prévoir.'),
    say('Revenir en arrière proprement', `<div class="idgrid"><div><b>Redéployer</b><span>Sur la page de l'environnement, relancer la tâche du dernier déploiement réussi. Rapide, sans nouveau commit. Soumis aux mêmes approbations.</span></div><div><b>git revert</b><span>Nouveau commit qui annule le fautif, par requête de fusion : main redevient fidèle à la production.</span></div><div><b>Correctif vers l'avant</b><span>Corriger et livrer une nouvelle version, quand le retour est impossible ou plus risqué.</span></div></div>
<p>Ce qu'on ne fait jamais : corriger à la main sur le serveur, réécrire <code>main</code> par un push forcé, ou désactiver la protection « juste ce soir ». Le retour arrière se <b>répète</b> en recette avant d'en avoir besoin.</p>`),
    game('pick', 'Quelle stratégie de retour ?', 'La production vient de recevoir une version défectueuse. Choisis la réponse adaptée.', { rounds: [
      { p: 'Le déploiement de 18 h a échoué sur web01 (variable manquante en production). web02 n\'a pas été touché. Il est 18 h 05, la vente ouvre à 20 h.', o: ['Corriger le fichier nginx de web01 en SSH pour gagner du temps', 'Redéployer le dernier déploiement réussi depuis la page de l\'environnement', 'Attendre la vente et corriger demain'], a: 1, w: 'Le redéploiement rejoue la tâche qui avait livré la version stable : connu, tracé, approuvé. Le correctif en SSH recrée exactement la dérive qu\'on combat, et sera écrasé au prochain passage.' },
      { p: 'Le redéploiement a rétabli le service. Le commit fautif est toujours le dernier de main.', o: ['git revert du commit fautif par requête de fusion, ou correctif vers l\'avant relu', 'git reset --hard sur le commit précédent et push forcé sur main', 'Rien : le redéploiement suffit'], a: 0, w: 'main doit refléter ce qui tourne : sinon le prochain déploiement repousse la version fautive. <code>git revert</code> crée un commit inverse, sans réécrire l\'historique (le push forcé est d\'ailleurs interdit sur main).' },
      { p: 'Une migration de schéma PostgreSQL a déjà transformé des données quand l\'application échoue.', o: ['Redéployer l\'ancienne version de l\'application immédiatement', 'Restaurer la sauvegarde de la nuit sans prévenir personne', 'Corriger vers l\'avant, en suivant le plan de retour prévu pour la migration'], a: 2, w: 'Quand l\'état a changé (données, schéma), revenir au code précédent peut aggraver les choses. Les changements irréversibles se préparent avec leur propre plan de retour ; le retour arrière « simple » ne concerne que la configuration sans état.' },
    ] }),
    explore('cicd-7', 'Un déploiement en attente', 'La version de Sofiane attend son passage en production. Va voir l\'environnement.', { t: 'Dans Opérer › Environnements, ouvre la page de l\'environnement production', c: L => R(L, 'envs/production') }),
    quiz('Tu viens de déclencher toi-même le pipeline de production. Le déploiement attend une approbation et tu es mainteneur. Peux-tu l\'approuver ?', ['Non, par défaut celui qui déclenche un déploiement ne peut pas l\'approuver : il faut un autre approbateur', 'Oui, un mainteneur peut toujours approuver ses propres déploiements', 'Oui, à condition de laisser un commentaire de justification'], 0, 'C\'est le principe des quatre yeux : par défaut, GitLab refuse que le déclencheur approuve (« You cannot approve your own deployment »). Le réglage existe pour le permettre, mais il annule l\'intérêt de l\'approbation. Un commentaire ne change rien à la règle.'),
    mission('cicd-7', 'Mise en production', 'Protège l\'environnement et le runner, approuve le déploiement de Sofiane, contiens l\'échec et reviens à la version stable.'),
    recap(['Environnement protégé : seuls les mainteneurs déploient, avec des approbations hors déclencheur.', 'serial, max_fail_percentage et un contrôle de santé après chaque lot limitent le rayon d\'impact.', 'Retour arrière : redéployer le dernier déploiement réussi, puis git revert ou correctif vers l\'avant sur main.', 'resource_group empêche deux déploiements simultanés du même environnement.']),
  ],
  cards: [
    ['Que garantit un environnement protégé avec approbations ?', 'Seuls les utilisateurs autorisés déploient, et chaque déploiement attend des approbations d\'autres personnes que le déclencheur.'],
    ['Que fait serial: 1 dans un play ?', 'Il traite les hôtes un par un : chaque lot doit terminer avant le suivant.'],
    ['Que fait max_fail_percentage: 0 ?', 'Il arrête le play dès qu\'un lot contient un échec, avant de traiter les lots suivants.'],
    ['Qu\'est-ce que « Redéployer » sur un environnement GitLab ?', 'Relancer la tâche d\'un déploiement réussi précédent : un retour arrière vers ce commit.'],
    ['Pourquoi git revert plutôt que git reset sur main ?', 'revert ajoute un commit inverse sans réécrire l\'historique ; reset impose un push forcé, interdit sur une branche protégée.'],
    ['À quoi sert resource_group ?', 'À garantir qu\'une seule tâche d\'un même groupe (un environnement) s\'exécute à la fois.'],
  ] },

// ===================================================================== Chapitre 10
{ id: 'c10', name: 'Chapitre 10', title: 'GitHub Actions, AWX et GitOps', mins: 32,
  pitch: 'Ondalis travaille sur GitHub, l\'équipe grandit, Kubernetes arrive : les mêmes principes, d\'autres outils.',
  learn: ['Traduire un pipeline GitLab CI en workflow GitHub Actions', 'Remplacer les secrets longue durée par OIDC et des permissions minimales', 'Situer AWX et Red Hat AAP (contrôleur, environnements d\'exécution, EDA)', 'Expliquer le principe GitOps et ce qui le distingue d\'un pipeline qui pousse'],
  scenes: [
    say('Le même pipeline en GitHub Actions', `<pre class="cfgx">name: Ansible
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read                     <span class="cm"># le jeton GITHUB_TOKEN ne peut que lire</span>
jobs:
  lint:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v5
      - run: pip install ansible-core==2.22.1 ansible-lint
      - run: ansible-lint
  deploy:
    needs: lint
    if: github.ref == 'refs/heads/main'
    runs-on: [self-hosted, prod]     <span class="cm"># runner auto-hébergé dans le réseau d'Aurora</span>
    environment: production          <span class="cm"># règles de protection, relecteurs requis</span>
    steps:
      - uses: actions/checkout@v5
      - env:
          VAULT_PASS: <span class="ch">\${{ secrets.ANSIBLE_VAULT_PASSWORD }}</span>
        run: …</pre>
<p>Un <b>workflow</b> est un fichier de <code>.github/workflows/</code>. <code>on:</code> liste ses <b>déclencheurs</b> ; chaque job tourne sur un runner (<code>runs-on</code>) en <code>steps</code> : <code>uses</code> appelle une action publiée, <code>run</code> une commande. Les <b>secrets</b> se rangent dans les réglages du dépôt ou d'un environnement GitHub et se lisent par <code>\${{ secrets.NOM }}</code>. <code>actionlint</code> vérifie un workflow comme ansible-lint un playbook.</p>`),
    game('match', 'Lire un workflow', 'Associe chaque clé du workflow de l\'écran précédent à son rôle.', { pairs: [['on:', 'Les déclencheurs : pull_request, push sur main'], ['jobs:', 'Les tâches du workflow'], ['runs-on:', 'Le runner qui exécute la tâche'], ['steps:', 'Les étapes successives d\'une tâche'], ['uses:', 'Appelle une action publiée, comme actions/checkout'], ['run:', 'Exécute une commande dans le shell du runner'], ['needs:', 'Attend la fin d\'un autre job avant de démarrer'], ['secrets.NOM', 'Lit un secret rangé dans les réglages GitHub']] }),
    say('OIDC : plus de secret longue durée', `<p>Stocker une clé d'accès cloud dans une variable de pipeline, c'est une clé valable des mois, copiable par n'importe quelle tâche qui la reçoit. Avec <b>OIDC</b>, la plateforme de CI délivre à chaque tâche un jeton signé, valable quelques minutes, qui dit <b>qui</b> elle est (dépôt, branche, environnement). Le fournisseur cloud l'échange contre des droits temporaires si les conditions sont remplies.</p>
<pre class="cfgx"><span class="cm"># GitHub Actions</span>
permissions:
  id-token: write
  contents: read
<span class="cm"># GitLab CI</span>
id_tokens:
  AWS_TOKEN:
    aud: sts.amazonaws.com</pre>
<p>Côté AWS, la politique d'approbation du rôle IAM n'accepte que le sujet attendu, par exemple <code>repo:aurora/infra-serveurs:environment:production</code>. Même logique avec Azure (identités fédérées) et HashiCorp Vault.</p>
<div class="tip">Autre règle GitHub : référencer les actions tierces par <b>SHA de commit</b> complet, pas par une étiquette déplaçable.</div>`),
    game('match', 'GitLab CI ↔ GitHub Actions', 'Associe chaque notion GitLab à son équivalent GitHub.', { pairs: [['.gitlab-ci.yml', '.github/workflows/*.yml'], ['rules: if', 'on: et if: au niveau du job'], ['stage + ordre des étapes', 'needs: entre jobs'], ['runner étiqueté', 'runs-on: [self-hosted, prod]'], ['Variable CI/CD protégée', 'Secret d\'environnement'], ['Environnement protégé + approbations', 'environment: avec relecteurs requis'], ['id_tokens: (jeton OIDC GitLab)', 'permissions: id-token: write (OIDC)']] }),
    quiz('Pourquoi <code>permissions: contents: read</code> en tête du workflow ?', ['Parce que GitHub refuse un workflow sans bloc permissions', 'Pour que le jeton automatique de la tâche n\'ait que le droit de lire le dépôt, même si une étape est compromise', 'Pour empêcher les relecteurs de modifier le workflow'], 1, 'Le <code>GITHUB_TOKEN</code> reçoit les droits listés : en les réduisant au strict nécessaire, une action compromise ne peut ni pousser du code ni créer de version. Le bloc est facultatif (les droits par défaut dépendent des réglages du dépôt), et il ne concerne pas les relecteurs, gérés par les règles de branche.'),
    say('AWX et Red Hat AAP', `<p>Quand l'équipe grandit, lancer Ansible depuis des postes et des pipelines dispersés montre ses limites. <b>Red Hat Ansible Automation Platform</b> (AAP, branche 2.x) et son projet amont <b>AWX</b> ajoutent :</p>
<div class="idgrid"><div><b>Contrôleur</b><span>Interface et API : modèles de tâches, inventaires, identifiants stockés et jamais révélés, droits fins (RBAC), planification, journaux centralisés.</span></div><div><b>Environnements d'exécution</b><span>Images de conteneur avec ansible-core et les collections, construites par <code>ansible-builder</code> : la même exécution partout.</span></div><div><b>Event-Driven Ansible</b><span>Déclenche des playbooks sur des événements (alerte de supervision, webhook) : remédiation automatique encadrée.</span></div><div><b>Automation Hub</b><span>Collections certifiées et hub privé pour les contenus internes.</span></div></div>
<p>Le pipeline GitLab peut alors simplement appeler un modèle de tâche du contrôleur (collection <code>ansible.controller</code>), qui détient les accès à la production.</p>`),
    quiz('Quel intérêt majeur un contrôleur AAP/AWX apporte-t-il à Aurora par rapport à des playbooks lancés depuis les postes ?', ['Il remplace git : les playbooks sont édités directement dans l\'interface', 'Il rend Ansible capable d\'agir sans connexion SSH ni WinRM', 'Il centralise identifiants, droits et journaux : on peut lancer un déploiement sans jamais voir le mot de passe de production'], 2, 'Le contrôleur stocke les identifiants chiffrés et les injecte à l\'exécution : un opérateur peut lancer un modèle de tâche autorisé sans connaître le secret, et tout est journalisé. Les playbooks restent dans git (le contrôleur synchronise un projet), et les connexions restent SSH ou WinRM.'),
    say('GitOps, en ouverture', `<p>Notre pipeline <b>pousse</b> les changements vers les serveurs. Le modèle <b>GitOps</b> inverse le sens : un agent dans la plateforme (Argo CD, Flux pour Kubernetes) <b>tire</b> en continu l'état décrit dans git et réconcilie toute dérive. Git devient la seule source de vérité, et le pipeline n'a plus d'accès à la production : il se contente de mettre à jour le dépôt.</p>
<p>Ce modèle convient surtout aux plateformes déclaratives comme Kubernetes (cours <b>Conteneurs</b>). Pour des serveurs classiques, on s'en rapproche avec un passage Ansible planifié en mode <code>--check --diff</code> qui alerte sur la dérive, ou avec Event-Driven Ansible.</p>`),
    explore('cicd-8', 'Valider un pipeline sans le lancer', 'L\'éditeur de pipeline valide la syntaxe avec le même moteur que GitLab. Essaie-le.', { t: 'Dans Compilation › Éditeur de pipeline, clique sur Valider', c: L => ev(L, 'ci-lint', e => e.console) }),
    quiz('Qu\'est-ce qui distingue fondamentalement GitOps d\'un pipeline de déploiement classique ?', ['Un agent dans la cible tire l\'état décrit dans git et corrige en continu la dérive, sans que le pipeline ait accès à la production', 'GitOps impose GitHub alors qu\'un pipeline classique peut utiliser GitLab', 'GitOps supprime la requête de fusion : on pousse directement sur main'], 0, 'La différence est le sens et la continuité : réconciliation permanente tirée par un agent, au lieu d\'un envoi ponctuel par le pipeline. GitOps marche avec n\'importe quel hébergeur git, et la requête de fusion reste le point de contrôle humain, encore plus important puisque fusionner, c\'est déployer.'),
    recap(['GitHub Actions : on, jobs, needs, runs-on, environment, secrets, permissions ; actionlint pour vérifier.', 'OIDC remplace les clés longue durée par des jetons de quelques minutes liés au dépôt et à l\'environnement.', 'AAP/AWX centralise identifiants, droits, journaux et environnements d\'exécution ; EDA réagit aux événements.', 'GitOps : un agent tire l\'état de git et réconcilie en continu ; surtout pour Kubernetes.']),
  ],
  cards: [
    ['Équivalent GitHub Actions d\'un runner GitLab étiqueté prod ?', 'runs-on: [self-hosted, prod] avec un runner auto-hébergé portant ces libellés.'],
    ['Quelle permission permet à un workflow GitHub d\'obtenir un jeton OIDC ?', 'permissions: id-token: write.'],
    ['Pourquoi référencer une action tierce par SHA ?', 'Une étiquette peut être déplacée ; un SHA de commit désigne un code précis et immuable.'],
    ['Que sont les environnements d\'exécution d\'AAP ?', 'Des images de conteneur contenant ansible-core et les collections, construites avec ansible-builder.'],
    ['Qu\'est-ce que GitOps ?', 'Un modèle où un agent tire en continu l\'état décrit dans git et réconcilie la cible, git étant la seule source de vérité.'],
    ['Que vérifie actionlint ?', 'La syntaxe et la cohérence des workflows GitHub Actions : clés, needs, permissions, formats d\'actions, expressions dangereuses.'],
  ] },

// ===================================================================== Finale
{ id: 'c11', name: 'Finale', title: 'Tout passe par le pipeline', mins: 50,
  pitch: 'Le serveur de fichiers Windows entre dans le code, la production ne se touche plus qu\'au travers du pipeline, et Ondalis reçoit son workflow.',
  learn: ['Combiner inventaire Windows, coffre et collections dans une livraison complète', 'Respecter la règle : simulation locale, application par le pipeline uniquement', 'Livrer avec relecture, approbation et non-régression vérifiée', 'Fournir à un prestataire un workflow GitHub Actions équivalent et sûr'],
  scenes: [
    say('Ce que tu sais faire', `<p>En quelques semaines, Aurora est passée de « on se connecte en SSH et on fait attention » à une chaîne que tu sais décrire à un auditeur :</p>
<ol class="must"><li>L'état des serveurs est dans un dépôt : inventaires par environnement, rôles, variables, secrets chiffrés.</li><li>Toute modification passe par une branche, une requête de fusion relue et un pipeline qui contrôle forme, bonnes pratiques et secrets.</li><li>La recette se déploie automatiquement après fusion ; la production attend une approbation, part serveur par serveur et vérifie la santé du service.</li><li>Le retour arrière est connu, rapide et tracé.</li><li>Les accès à la production ne sont détenus que par un runner protégé et une variable protégée.</li></ol>`),
    quiz('Le jour du boss, tu as testé <code>fichiers.yml</code> en <code>--check</code> depuis adm-ql01 et tout est vert. Karim est en réunion. Que fais-tu ?', ['Tu appliques depuis ton poste : la simulation est verte et Karim approuvera après coup', 'Tu pousses ta branche, ouvres la requête de fusion et attends relecture, pipeline et approbation', 'Tu appliques sur SRV-FICHIERS01 seulement, puisque ce serveur n\'est pas encore dans le pipeline'], 1, 'La règle n\'a pas d\'exception « parce que c\'est vert » : la simulation locale est un outil de mise au point, l\'application en production passe par le pipeline, avec relecture et approbation. Un serveur pas encore intégré est justement celui qu\'on intègre maintenant par le bon chemin.'),
    game('sort', 'Poste, pipeline ou personne ?', 'Classe chaque action selon l\'endroit où elle doit se faire dans la chaîne d\'Aurora.', { cats: ['Sur le poste (mise au point)', 'Dans le pipeline', 'Décision humaine'], items: [['ansible-playbook --check --diff sur la production', 0, 'Observer sans modifier : outil de mise au point, depuis le poste.'], ['ansible-playbook sans --check sur la production', 1, 'Seul le pipeline applique en production, avec le runner protégé.'], ['Approuver le déploiement de production', 2, 'Une personne autre que le déclencheur.'], ['ansible-lint et gitleaks', 1, 'Contrôles systématiques sur chaque requête de fusion (et en local avant de pousser).'], ['Relire la requête de fusion', 2, 'La relecture est humaine, appuyée par le pipeline.'], ['win_ping sur SRV-FICHIERS01', 0, 'Test de connexion, sans effet : mise au point.']] }),
    say('Deux pièces de plus pour la finale', `<p>Pour livrer web et fichiers d'un seul coup, un playbook peut en <b>importer</b> d'autres :</p>
<pre class="cfgx"><span class="cm"># playbooks/site.yml</span>
- name: Frontaux
  ansible.builtin.import_playbook: web.yml
- name: Serveur de fichiers
  ansible.builtin.import_playbook: fichiers.yml</pre>
<p>La tâche <code>deploy_prod</code> joue alors <code>site.yml</code>. Et la tâche manuelle se lance aussi du terminal : <code>glab ci trigger deploy_prod --branch main</code> (l'approbation reste exigée), puis <code>glab ci trace deploy_prod --branch main</code> pour lire son journal.</p>`),
    say('La mission finale', `<p>Karim a déposé le mot de passe du compte <code>svc-ansible</code> chiffré dans le dépôt. Sofiane relira ta requête de fusion ; Karim est d'astreinte pour approuver le déploiement de production. Ondalis attend un workflow GitHub Actions validé.</p>
<div class="tip">Indice d'ancien : chaque tâche de pipeline démarre dans un conteneur neuf. Ce que tu as installé sur ton poste n'y est pas.</div>`),
    mission('cicd-8', 'Le serveur de fichiers passe au pipeline', 'Inventaire Windows, collection, playbook simulé, livraison par site.yml, workflow GitHub Actions, relecture, approbation et non-régression.'),
    quiz('Six mois plus tard, un auditeur demande « qui a modifié la configuration nginx de production le 3 mars, et qui l\'a autorisé ? ». Où trouves-tu la réponse ?', ['Dans l\'historique bash des serveurs web01 et web02', 'Dans les journaux d\'nginx, qui tracent les rechargements', 'Dans GitLab : le commit, la requête de fusion et ses approbations, puis le déploiement de production et son approbation'], 2, 'C\'est tout l\'intérêt de la chaîne : chaque changement de production correspond à un commit relu, une requête de fusion approuvée et un déploiement approuvé, horodatés et attribués. L\'historique bash est incomplet et modifiable ; les journaux nginx disent qu\'un rechargement a eu lieu, pas qui l\'a décidé ni pourquoi.'),
    recap(['Simulation locale pour mettre au point, application par le pipeline uniquement.', 'Windows, Linux, secrets, recette et production suivent la même chaîne : branche, requête de fusion, pipeline, approbation.', 'Les journaux de GitLab répondent à l\'audit : qui a changé quoi, qui l\'a relu, qui l\'a approuvé.', 'Prochaines marches : AAP pour centraliser, OIDC pour supprimer les secrets longue durée, GitOps pour Kubernetes.']),
  ],
  cards: [
    ['Quelles étapes suit un changement de production chez Aurora ?', 'Branche, requête de fusion relue, pipeline vert, fusion, déploiement recette, approbation, déploiement progressif en production.'],
    ['Où trouver qui a autorisé un changement de production ?', 'Dans GitLab : approbations de la requête de fusion et approbation du déploiement de l\'environnement production.'],
    ['Pourquoi un import_playbook dans site.yml ?', 'Pour livrer en une seule exécution tous les playbooks de l\'environnement (web, fichiers…) depuis la tâche de déploiement.'],
    ['Qu\'est-ce qui reste sur le poste d\'administration ?', 'La mise au point : écriture, lint, --check --diff, tests de connexion ; jamais l\'application en production.'],
    ['Quelles sont les prochaines marches après ce cours ?', 'Centraliser avec AAP/AWX, remplacer les secrets longue durée par OIDC, adopter GitOps pour Kubernetes.'],
  ] },
];
})(typeof window !== 'undefined' ? window : globalThis);
