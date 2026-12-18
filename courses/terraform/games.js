/* Uptime · Terraform — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .tf-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const TF = G.TF;
const { esc } = K;
const $ = (r, s) => r.querySelector(s);
const hl = s => (TF && TF.hlHcl ? TF.hlHcl(s) : esc(s));

// ===================================================================== 1. Lire le symbole du plan
const SYMS = [['+', 'création'], ['~', 'modification en place'], ['-/+', 'remplacement'], ['-', 'destruction'], ['=', 'aucun changement']];
W.tfSymbol = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { a: 'resource "aws_s3_bucket" "logs" {\n  bucket = "aurora-logs"\n}', b: 'resource "aws_s3_bucket" "logs" {\n  bucket = "aurora-logs-2026"\n}', s: '-/+', w: 'Le nom d\'un compartiment ne se modifie pas : <code>bucket</code> est marqué <code># forces replacement</code>. Terraform supprime l\'ancien (s\'il est vide !) et en crée un nouveau. Sur un compartiment de données, c\'est presque toujours une erreur.' },
    { a: 'resource "aws_instance" "web" {\n  instance_type = "t3.small"\n}', b: 'resource "aws_instance" "web" {\n  instance_type = "t3.medium"\n}', s: '~', w: 'Changer le gabarit d\'une instance EC2 est une mise à jour <b>en place</b> : le fournisseur arrête l\'instance, change le type et la redémarre. Même identifiant, mais une coupure : à planifier.' },
    { a: 'resource "aws_instance" "web" {\n  ami = "ami-07e2b8d4a1c95f630"\n}', b: 'resource "aws_instance" "web" {\n  ami = "ami-0c1f3a9e7d42b5168"\n}', s: '-/+', w: 'L\'image (AMI) est le disque de démarrage : la changer impose une nouvelle instance. Avec <code>create_before_destroy</code>, le symbole devient <code>+/-</code> et la nouvelle est créée d\'abord.' },
    { a: '# (rien)', b: 'resource "aws_s3_bucket_versioning" "logs" {\n  bucket = aws_s3_bucket.logs.id\n  versioning_configuration {\n    status = "Enabled"\n  }\n}', s: '+', w: 'Un bloc qui n\'a pas encore d\'objet réel dans l\'état : création. Depuis le fournisseur v4, le versionnement est une ressource à part.' },
    { a: 'resource "aws_vpc" "old" {\n  cidr_block = "10.9.0.0/16"\n}', b: '# bloc supprimé du code', s: '-', w: 'Ce qui sort du code mais reste dans l\'état est <b>détruit</b> au prochain apply. Pour l\'oublier sans le supprimer : bloc <code>removed</code> avec <code>destroy = false</code>.' },
    { a: 'resource "aws_vpc" "main" {\n  cidr_block = "10.40.0.0/16"\n  tags = { Name = "vpc-prod" }\n}', b: 'resource "aws_vpc" "main" {\n  tags = { Name = "vpc-prod" }\n  cidr_block = "10.40.0.0/16"\n}', s: '=', w: 'L\'ordre des arguments n\'a aucune importance : Terraform compare des valeurs, pas du texte. <code>terraform fmt</code> ne change pas non plus le plan.' },
  ];
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="tf-g"><p class="tf-g-q">Quel symbole affichera <code>terraform plan</code> pour ce changement de code (après un apply réussi de la version « avant ») ?</p>
      <div class="tf-g-duo"><div><h4>Avant</h4><pre class="tf-g-code">${hl(r.a)}</pre></div><div><h4>Après</h4><pre class="tf-g-code">${hl(r.b)}</pre></div></div>
      <div class="tf-g-syms" role="group" aria-label="Symboles du plan">${SYMS.map(([s, l]) => `<button type="button" class="tf-g-sym" data-s="${s}"><b>${s}</b><small>${l}</small></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('.tf-g-sym'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const ok = t.dataset.s === r.s; t.classList.add(ok ? 'right' : 'wrong'); if (!ok) b.querySelector(`[data-s="${r.s}"]`).classList.add('right'); b.querySelectorAll('.tf-g-sym').forEach(x => { x.disabled = true; }); done(ok, `<div class="tf-g-why">${r.w}</div>`); });
  }, solve, o.intro || 'Six changements de code. Pour chacun, prédis ce que fera Terraform. Savoir lire un plan avant de taper « yes », c\'est le métier.');
};

// ===================================================================== 2. Trouver la ligne fautive (erreurs HCL authentiques)
W.tfBug = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { code: 'resource "aws_s3_bucket" "logs" {\n  bucket_name = "aurora-sport-logs"\n}', bad: 2, err: 'Error: Unsupported argument\n\n  on main.tf line 2, in resource "aws_s3_bucket" "logs":\n   2:   bucket_name = "aurora-sport-logs"\n\nAn argument named "bucket_name" is not expected here.', w: 'L\'argument s\'appelle <code>bucket</code>. Le schéma du fournisseur est la référence : <code>terraform validate</code> le vérifie sans contacter AWS.' },
    { code: 'variable "env" {\n  type = string\n}\n\nresource "aws_vpc" "main" {\n  cidr_block = "10.40.0.0/16"\n  tags = { Name = "vpc-${env}" }\n}', bad: 7, err: 'Error: Unknown variable\n\n  on main.tf line 7, in resource "aws_vpc" "main":\n   7:   tags = { Name = "vpc-${env}" }\n\nThere is no variable named "env".', w: 'Une variable se lit avec le préfixe <code>var.</code> : <code>"vpc-${var.env}"</code>. Sans préfixe, Terraform cherche un symbole qui n\'existe pas.' },
    { code: 'resource "aws_subnet" "app" {\n  for_each   = ["a", "b"]\n  vpc_id     = aws_vpc.main.id\n  cidr_block = "10.40.1.0/24"\n}', bad: 2, err: 'Error: Invalid for_each argument\n\n  on main.tf line 2, in resource "aws_subnet" "app":\n   2:   for_each   = ["a", "b"]\n\nThe given "for_each" argument value is unsuitable: the "for_each" argument\nmust be a map, or set of strings, and you have provided a value of type tuple.', w: '<code>for_each</code> veut une map ou un ensemble : <code>toset(["a", "b"])</code>. Une liste pourrait contenir des doublons et n\'a pas de clé stable.' },
    { code: 'resource "aws_instance" "web" {\n  count         = 2\n  ami           = "ami-0c1f3a9e7d42b5168"\n  instance_type = "t3.small"\n}\n\noutput "web_id" {\n  value = aws_instance.web.id\n}', bad: 8, err: 'Error: Missing resource instance key\n\n  on main.tf line 8, in output "web_id":\n   8:   value = aws_instance.web.id\n\nBecause aws_instance.web has "count" set, its attributes must be accessed on\nspecific instances.', w: 'Avec <code>count</code>, la ressource est une liste : <code>aws_instance.web[0].id</code>, ou toutes les valeurs avec <code>aws_instance.web[*].id</code>.' },
    { code: 'terraform {\n  backend "s3" {\n    bucket = "aurora-tfstate"\n    key    = "${var.projet}/terraform.tfstate"\n    region = "eu-west-3"\n  }\n}', bad: 4, err: 'Error: Variables not allowed\n\n  on backend.tf line 4, in terraform:\n   4:     key    = "${var.projet}/terraform.tfstate"\n\nVariables may not be used here.', w: 'Le backend est lu <b>avant</b> l\'évaluation des variables. Valeurs littérales uniquement, ou configuration partielle : <code>terraform init -backend-config="key=…"</code>.' },
    { code: 'output "db_password" {\n  value = random_password.db.result\n}', bad: 1, err: 'Error: Output refers to sensitive values\n\n  on outputs.tf line 1:\n   1: output "db_password" {\n\nTo reduce the risk of accidentally exporting sensitive data that was\nintended to be only internal, Terraform requires that any root module\noutput containing sensitive data be explicitly marked as sensitive.', w: 'Il manque <code>sensitive = true</code> dans le bloc <code>output</code>. La valeur restera masquée dans les plans et la liste des sorties, mais elle est <b>toujours en clair dans l\'état</b>.' },
  ];
  const RR = Array.isArray(o.only) ? o.only.map(i => R[i]).filter(Boolean) : R;
  K.rounds(el, RR, (b, r, done) => {
    const ls = r.code.split('\n');
    b.innerHTML = `<div class="tf-g"><p class="tf-g-q">Clique sur la ligne que Terraform va refuser.</p><div class="tf-g-lines" role="group" aria-label="Lignes du fichier">${ls.map((l, i) => `<button type="button" class="tf-g-ln" data-i="${i + 1}"><span class="tf-g-no">${i + 1}</span><code>${hl(l) || ' '}</code></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('.tf-g-ln'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const ok = Number(t.dataset.i) === r.bad; t.classList.add(ok ? 'right' : 'wrong'); if (!ok) b.querySelector(`[data-i="${r.bad}"]`).classList.add('right'); b.querySelectorAll('.tf-g-ln').forEach(x => { x.disabled = true; }); done(ok, `<pre class="tf-g-err">${esc(r.err)}</pre><div class="tf-g-why">${r.w}</div>`); });
  }, solve, o.intro || 'Chaque extrait contient une erreur que terraform validate ou terraform plan signalera. Repère la ligne, puis lis le vrai message.');
  // o.only : indices des manches à jouer (chaque chapitre ne pose que ce qu'il a déjà enseigné)
};

// ===================================================================== 3. Le bon outil pour changer sans casser
const TOOLS = [['moved', 'bloc moved', 'renommer, déplacer dans un module'], ['import', 'bloc import', 'adopter un objet existant'], ['removed', 'bloc removed', 'ne plus gérer, sans supprimer'], ['replace', 'plan -replace=ADDR', 'forcer une recréation'], ['refresh', 'apply -refresh-only', 'accepter une dérive dans l\'état'], ['ignore', 'ignore_changes', 'ignorer un attribut géré ailleurs'], ['unlock', 'force-unlock ID', 'lever un verrou orphelin'], ['upgrade', 'init -upgrade', 'monter de version de fournisseur']];
W.tfTool = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { p: 'Tu renommes <code>aws_instance.web1</code> en <code>aws_instance.front</code> pour la lisibilité. L\'instance est en production.', a: 'moved', w: 'Un <code>moved { from = aws_instance.web1  to = aws_instance.front }</code> : le plan affiche « has moved to », 0 destruction. Le bloc reste dans le code comme documentation du refactoring (et pour les autres copies de l\'état).' },
    { p: 'Le compartiment <code>aurora-billetterie-exports</code> a été créé à la main il y a deux ans et contient des données comptables.', a: 'import', w: 'Un bloc <code>import</code> (Terraform ≥ 1.5) : relisible en revue, prévisualisé par le plan, et <code>-generate-config-out</code> écrit le code. Recréer le compartiment ferait perdre les données.' },
    { p: 'Le projet « vitrine » va être confié à l\'équipe web : leur Terraform reprendra le compartiment de journaux. Toi, tu dois arrêter de le gérer, sans le supprimer.', a: 'removed', w: 'Bloc <code>removed { from = aws_s3_bucket.logs  lifecycle { destroy = false } }</code> (Terraform ≥ 1.7) : le plan annonce « will no longer be managed by Terraform ». Supprimer simplement le bloc resource le <b>détruirait</b>.' },
    { p: 'L\'instance srv-web01 est corrompue (disque plein, démarrage instable). Le code est correct ; tu veux une machine neuve identique.', a: 'replace', w: '<code>terraform plan -replace=aws_instance.web</code> puis apply : remplacement d\'une instance précise, visible dans le plan. C\'est le successeur de <code>terraform taint</code>, déconseillé.' },
    { p: 'Karim a validé hier soir, par écrit, le passage de srv-app en t3.large fait dans la console. Le code sera aligné dans le même ticket ; il faut d\'abord que l\'état reflète la réalité.', a: 'refresh', w: '<code>terraform apply -refresh-only</code> enregistre la réalité dans l\'état sans toucher aux objets. Puis on met le code à jour : sinon le plan suivant redescendra en t3.small.' },
    { p: 'Chaque nuit, l\'outil de sauvegarde pose l\'étiquette <code>DerniereSauvegarde</code> sur les instances. Chaque plan propose de l\'enlever.', a: 'ignore', w: '<code>lifecycle { ignore_changes = [tags["DerniereSauvegarde"]] }</code> : Terraform ne corrige plus cet attribut. Cible précise : ignorer <code>tags</code> en entier masquerait d\'autres dérives.' },
    { p: 'Le pipeline CI a été tué pendant un apply hier soir. Depuis, tous les plans échouent sur « Error acquiring the state lock ». Sofiane confirme qu\'aucun job ne tourne.', a: 'unlock', w: '<code>terraform force-unlock &lt;ID&gt;</code>, avec l\'identifiant du message d\'erreur. Jamais sans avoir vérifié que le détenteur est vraiment mort : deux écritures simultanées corrompent l\'état.' },
    { p: 'Le code passe de <code>version = "~> 5.0"</code> à <code>"~> 6.0"</code> pour le fournisseur AWS. Le plan échoue : la version verrouillée ne correspond plus.', a: 'upgrade', w: '<code>terraform init -upgrade</code> choisit une nouvelle version dans la contrainte et met à jour <code>.terraform.lock.hcl</code>, à committer avec le changement de code. Lire les notes de version d\'une majeure avant !' },
  ];
  const RR = Array.isArray(o.only) ? o.only.map(i => R[i]).filter(Boolean) : R;
  K.rounds(el, RR, (b, r, done) => {
    b.innerHTML = `<div class="tf-g"><p class="tf-g-q">${r.p}</p><div class="tf-g-tools" role="group" aria-label="Outils">${TOOLS.map(([k, c, d]) => `<button type="button" class="tf-g-tool" data-k="${k}"><code>${esc(c)}</code><span>${esc(d)}</span></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('.tf-g-tool'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const ok = t.dataset.k === r.a; t.classList.add(ok ? 'right' : 'wrong'); if (!ok) b.querySelector(`[data-k="${r.a}"]`).classList.add('right'); b.querySelectorAll('.tf-g-tool').forEach(x => { x.disabled = true; }); done(ok, `<div class="tf-g-why">${r.w}</div>`); });
  }, solve, o.intro || 'Huit situations réelles de la vie d\'un code Terraform. Choisis l\'outil qui obtient le résultat voulu sans rien détruire par accident.');
};

// ===================================================================== 4. Ordre de création (graphe de dépendances)
W.tfOrder = (el, o = {}, solve = () => {}) => {
  const N = o.nodes || [
    ['aws_vpc.main', []], ['aws_subnet.app', ['aws_vpc.main']], ['aws_security_group.web', ['aws_vpc.main']], ['aws_vpc_security_group_ingress_rule.https', ['aws_security_group.web']],
    ['aws_instance.web', ['aws_subnet.app', 'aws_security_group.web']], ['aws_s3_bucket.logs', []], ['aws_s3_bucket_versioning.logs', ['aws_s3_bucket.logs']],
  ];
  const deps = Object.fromEntries(N); const order = []; let bad = 0;
  const shuffled = K.shuffle(N.map(n => n[0]));
  const draw = msg => {
    el.innerHTML = `<div class="game tf-g"><p class="tf-g-q">${esc(o.intro || 'Clique les ressources dans un ordre de création que Terraform pourrait suivre : une ressource n\'est créée qu\'une fois ses dépendances disponibles. Plusieurs ordres sont justes.')}</p>
      <ul class="tf-g-deps">${N.filter(n => n[1].length).map(([k, d]) => `<li><code>${esc(k)}</code> référence ${d.map(x => `<code>${esc(x)}</code>`).join(' et ')}</li>`).join('')}</ul>
      <div class="tf-g-nodes" role="group" aria-label="Ressources">${shuffled.map(k => { const i = order.indexOf(k); return `<button type="button" class="tf-g-node" data-k="${esc(k)}"${i >= 0 ? ' disabled' : ''}><i>${i >= 0 ? i + 1 : '·'}</i>${esc(k)}</button>`; }).join('')}</div>
      <div class="tf-g-go"><button type="button" class="btn ghost" data-reset>Recommencer</button></div><div class="gfb" aria-live="polite"></div></div>`;
    if (msg) K.fb(el, msg[0], msg[1]);
  };
  draw();
  el.addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) { order.length = 0; draw(); return; }
    const t = e.target.closest('.tf-g-node'); if (!t || t.disabled) return; const k = t.dataset.k;
    const missing = deps[k].filter(d => !order.includes(d));
    if (missing.length) { bad++; t.classList.add('bad'); setTimeout(() => t.classList.remove('bad'), 400); K.fb(el, false, `<code>${esc(k)}</code> a besoin de ${missing.map(m => `<code>${esc(m)}</code>`).join(' et ')} : son identifiant n'est connu qu'après leur création (<i>known after apply</i>).`); return; }
    order.push(k);
    if (order.length === N.length) { draw([true, `Ordre valide${bad ? ` (après ${bad} faux départ${bad > 1 ? 's' : ''})` : ''}. Terraform n'impose pas cet ordre ligne à ligne : il crée en parallèle tout ce qui est indépendant (ici le compartiment et le VPC partent ensemble) et détruit dans l'ordre inverse.`]); solve(); return; }
    draw();
  });
};

// ===================================================================== 5. Contraintes de version
W.tfVersion = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { c: '~> 6.0', vs: ['5.100.0', '6.0.0', '6.18.0', '6.25.0', '7.0.0'], w: '<code>~&gt; 6.0</code> autorise 6.0 et tout ce qui suit dans la majeure 6 (6.x), mais jamais 7.0 : on accepte les nouveautés compatibles, pas les ruptures.' },
    { c: '~> 6.18.0', vs: ['6.18.0', '6.18.3', '6.19.0', '6.25.0', '6.17.9'], w: 'Avec trois composantes, <code>~&gt;</code> ne laisse bouger que la dernière : 6.18.x seulement, correctifs uniquement.' },
    { c: '>= 5.0, < 6.0', vs: ['4.67.0', '5.0.0', '5.99.1', '5.100.0', '6.0.0'], w: 'Deux bornes explicites : toute la majeure 5. Équivalent à <code>~&gt; 5.0</code>. Utile pour rester en v5 le temps de lire le guide de migration vers la v6.' },
    { c: '= 3.7.2', vs: ['3.7.1', '3.7.2', '3.7.3', '3.8.0'], w: 'Version exacte : rarement utile dans un module (cela bloque tous les appelants), parfois dans une racine. Le fichier de verrouillage joue déjà ce rôle pour la reproductibilité.' },
  ];
  K.rounds(el, R, (b, r, done) => {
    const sel = new Set();
    b.innerHTML = `<div class="tf-g"><p class="tf-g-q">Contrainte <code>version = "${esc(r.c)}"</code> : coche toutes les versions qu'elle autorise.</p><div class="tf-g-vers" role="group" aria-label="Versions">${r.vs.map(v => `<label class="tf-g-ver"><input type="checkbox" value="${v}"> ${v}</label>`).join('')}</div><div class="tf-g-go"><button type="button" class="btn" data-ok>Valider</button></div></div>`;
    b.addEventListener('change', e => { if (e.target.type === 'checkbox') { if (e.target.checked) sel.add(e.target.value); else sel.delete(e.target.value); } });
    b.addEventListener('click', e => { if (!e.target.closest('[data-ok]') || b.dataset.lock) return; b.dataset.lock = 1; let ok = true;
      b.querySelectorAll('.tf-g-ver').forEach(lab => { const v = lab.querySelector('input').value; const want = TF ? TF.vmatch(v, r.c) : false; const got = sel.has(v); lab.querySelector('input').disabled = true; if (want && got) lab.classList.add('right'); else if (!want && got) { lab.classList.add('wrong'); ok = false; } else if (want && !got) { lab.classList.add('miss'); ok = false; } });
      e.target.closest('[data-ok]').disabled = true; done(ok, `<div class="tf-g-why">${r.w}</div>`); });
  }, solve, o.intro || 'Les contraintes de version protègent d\'une mise à jour majeure surprise. Le fichier .terraform.lock.hcl fige ensuite la version exacte choisie.');
};
})(typeof window !== 'undefined' ? window : globalThis);
