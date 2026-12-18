/* Uptime · Azure — mini-jeux propres au cours : portée RBAC, évaluation de NSG, découpage de sous-réseaux Azure,
   calcul de SLA composite, construction de commandes az. Chacun appelle solve() quand l'objectif est atteint. */
(function (G) {
'use strict';
const K = G.GAMEKIT; const { esc, shuffle, rounds, fb } = K;
const btn = (label, attrs, cls) => `<button type="button" class="az-g-b ${cls || ''}" ${attrs || ''}>${label}</button>`;

// ----------------------------------------------------------------- 1. Quelle portée pour cette attribution ?
const SCOPES = [['/', 'Racine (/) — accès élevé du locataire'], ['root', 'Tenant Root Group'], ['mg-aurora', 'mg-aurora'], ['mg-landingzones', 'mg-landingzones'], ['sub', 'Abonnement sub-aurora-prod'], ['rg', 'rg-billetterie-prod-frc'], ['vm', 'VM vm-bil-app01'], ['kv', 'Coffre kv-bil-prod-frc01']];
const SCOPE_ROUNDS = [
  { p: 'La direction, la finance et le commerce doivent <b>tout voir</b> dans Azure, y compris les abonnements créés l\'an prochain.', a: 'mg-aurora', w: 'Reader sur <b>mg-aurora</b> : un seul point d\'attribution, hérité par tous les abonnements présents et futurs rangés dessous. La racine du locataire marcherait aussi, mais elle contient aussi ce qui n\'est pas à Aurora-métier (et on réserve la racine aux comptes d\'urgence).' },
  { p: 'L\'équipe d\'exploitation de la billetterie gère <b>les VM de la billetterie</b>, pas celles de la boutique.', a: 'rg', w: 'Le groupe de ressources est l\'unité de cycle de vie de la billetterie : Virtual Machine Contributor sur <b>rg-billetterie-prod-frc</b>. Sur l\'abonnement, Léa toucherait aussi à la boutique.' },
  { p: 'L\'application de <b>vm-bil-app01</b> doit lire <b>un</b> secret (le mot de passe de sa base), rangé dans le coffre de secrets <b>kv-bil-prod-frc01</b>.', a: 'kv', w: 'Key Vault Secrets User sur <b>le coffre</b> (voire sur le secret lui-même). Au niveau du groupe, l\'application lirait tous les coffres présents et futurs du groupe. Le compte machine qui porte ce rôle, l\'<b>identité managée</b> de la VM, arrive au chapitre 8.' },
  { p: 'Ondalis doit pouvoir <b>redémarrer vm-bil-app01</b> pendant ses astreintes, et seulement elle.', a: 'vm', w: 'Le rôle d\'opérateur à la portée de <b>la VM</b> : c\'est le plus petit périmètre qui couvre le besoin. Le groupe de ressources serait acceptable si le besoin couvrait toutes les VM de la billetterie.' },
  { p: 'Une stratégie qui interdit de créer quoi que ce soit hors de France, pour <b>la production et le développement</b>, mais pas pour le bac à sable.', a: 'mg-landingzones', w: 'Sur <b>mg-landingzones</b> : les deux abonnements y sont rangés, le bac à sable est à côté. C\'est exactement à ça que sert la hiérarchie : regrouper ce qui partage les mêmes règles.' },
];
G.GAMES.azScope = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || SCOPE_ROUNDS, (b, r, done) => {
  b.innerHTML = `<p class="az-g-p">${r.p}</p><div class="az-g-scopes" role="group" aria-label="Portées possibles">${SCOPES.map(([k, l], i) => btn(`<span class="az-g-lvl" style="--i:${i}"></span>${esc(l)}`, `data-k="${k}"`, 'az-g-scope')).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.done) return; b.dataset.done = 1; b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (x.dataset.k === r.a) x.classList.add('az-g-good'); }); if (t.dataset.k !== r.a) t.classList.add('az-g-bad'); done(t.dataset.k === r.a, r.w); });
}, solve, o.intro || 'Clique la portée la plus <b>étroite</b> qui couvre entièrement le besoin. Une attribution s\'hérite vers le bas, jamais vers le haut.');

// ----------------------------------------------------------------- 2. Quelle règle de NSG décide ?
const DEF_IN = [[65000, 'AllowVnetInBound', 'VirtualNetwork', '*', 'Allow'], [65001, 'AllowAzureLoadBalancerInBound', 'AzureLoadBalancer', '*', 'Allow'], [65500, 'DenyAllInBound', '*', '*', 'Deny']];
const NSG_ROUNDS = [
  { rules: [[100, 'Allow-HTTPS-Internet', 'Internet', '443', 'Allow'], [110, 'Allow-SSH-Bastion', '10.40.1.0/26', '22', 'Allow']], flow: 'Internet (203.0.113.10) → TCP 22', a: 'DenyAllInBound', w: 'Aucune règle personnalisée ne correspond (22 n\'est autorisé que depuis 10.40.1.0/26) ; l\'adresse n\'est pas dans VirtualNetwork : c\'est <b>DenyAllInBound</b> (65500) qui refuse.' },
  { rules: [[100, 'Allow-8080-Web', '10.41.1.0/24', '8080', 'Allow'], [4000, 'Deny-VNet-Inbound', 'VirtualNetwork', '*', 'Deny']], flow: 'vm-bil-web01 (10.41.1.4) → TCP 22', a: 'Deny-VNet-Inbound', w: 'Le frontal est dans VirtualNetwork, 22 ne correspond pas à Allow-8080-Web : <b>Deny-VNet-Inbound</b> (4000) refuse avant que la règle par défaut AllowVnetInBound (65000) ne soit atteinte.' },
  { rules: [[100, 'Allow-8080-Web', '10.41.1.0/24', '8080', 'Allow']], flow: 'Bastion (10.40.1.5, VNet appairé) → TCP 22', a: 'AllowVnetInBound', w: 'Piège classique : sans règle de refus, <b>AllowVnetInBound</b> laisse passer tout le trafic venant de l\'espace VirtualNetwork, qui inclut les VNet appairés. Le Bastion entre… mais aussi n\'importe quelle VM du hub ou d\'un autre spoke.' },
  { rules: [[200, 'Deny-All-Internet', 'Internet', '*', 'Deny'], [300, 'Allow-HTTPS-Internet', 'Internet', '443', 'Allow']], flow: 'Internet (198.51.100.7) → TCP 443', a: 'Deny-All-Internet', w: 'La priorité la plus <b>petite</b> est évaluée d\'abord : 200 refuse tout avant que 300 n\'autorise HTTPS. L\'ordre de création ne compte pas, seule la priorité compte.' },
  { rules: [[100, 'Allow-HTTPS-Internet', 'Internet', '443', 'Allow']], flow: 'Sonde de l\'équilibreur (168.63.129.16) → TCP 443', a: 'AllowAzureLoadBalancerInBound', w: '168.63.129.16 n\'est pas « Internet » au sens des étiquettes de service : c\'est l\'adresse virtuelle de la plateforme. <b>AllowAzureLoadBalancerInBound</b> laisse passer les sondes : ne la masque jamais par un Deny * mal placé.' },
];
G.GAMES.azNsg = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || NSG_ROUNDS, (b, r, done) => {
  const all = r.rules.concat(DEF_IN);
  b.innerHTML = `<p class="az-g-p">Flux entrant : <b>${esc(r.flow)}</b></p><table class="az-g-t"><thead><tr><th>Prio.</th><th>Nom</th><th>Source</th><th>Port</th><th>Action</th><th></th></tr></thead><tbody>${all.map(([p, n, s, port, a]) => `<tr class="${p >= 65000 ? 'az-g-def' : ''}"><td>${p}</td><td>${esc(n)}</td><td>${esc(s)}</td><td>${esc(port)}</td><td class="${a === 'Allow' ? 'az-g-ok' : 'az-g-ko'}">${a === 'Allow' ? 'Autoriser' : 'Refuser'}</td><td>${btn('C\'est elle', `data-k="${esc(n)}" aria-label="La règle ${esc(n)} décide"`, 'az-g-sm')}</td></tr>`).join('')}</tbody></table>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.done) return; b.dataset.done = 1; b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (x.dataset.k === r.a) x.closest('tr').classList.add('az-g-good'); }); if (t.dataset.k !== r.a) t.closest('tr').classList.add('az-g-bad'); done(t.dataset.k === r.a, r.w); });
}, solve, o.intro || 'Désigne la règle qui <b>décide</b> du sort du paquet : la première, par priorité croissante, dont la source, le port et le protocole correspondent.');

// ----------------------------------------------------------------- 3. Découpe le sous-réseau
const CIDR_ROUNDS = [
  { need: 'Le frontal web : 2 VM aujourd\'hui, jusqu\'à 20 instances en pic de billetterie', a: 27, why: '/27 = 32 adresses, dont 5 réservées par Azure : 27 utilisables, assez pour 20 instances avec de la marge. /28 n\'en offre que 11.' },
  { need: 'Le sous-réseau d\'Azure Bastion', a: 26, why: '<code>AzureBastionSubnet</code> exige <b>/26 au minimum</b>, quel que soit le nombre d\'instances : la plateforme y fait varier son nombre d\'unités.' },
  { need: 'Un pool de 59 VM de calcul, pas une de plus', a: 26, why: '/26 = 64 − 5 = <b>59</b> adresses utilisables : pile ce qu\'il faut. Le réflexe « 64 adresses donc 62 hôtes » vient du monde sur site ; Azure en garde 5 (réseau, passerelle .1, DNS .2 et .3, diffusion).' },
  { need: 'Un pool de 60 VM', a: 25, why: 'Une de plus que l\'exemple précédent, et /26 ne suffit plus (59) : il faut <b>/25</b> (123 utilisables). Toujours compter les 5 réservées.' },
  { need: 'Le sous-réseau de la passerelle VPN (GatewaySubnet)', a: 27, why: 'Microsoft recommande <b>/27</b> (ou plus grand) pour <code>GatewaySubnet</code> : assez pour une passerelle active-active et la coexistence avec ExpressRoute.' },
];
G.GAMES.azCidr = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || CIDR_ROUNDS, (b, r, done) => {
  const opts = [24, 25, 26, 27, 28, 29];
  b.innerHTML = `<p class="az-g-p">Besoin : <b>${r.need}</b>. Quel est le <b>plus petit</b> préfixe qui convient ?</p><div class="az-g-cidr">${opts.map(n => { const size = Math.pow(2, 32 - n); return btn(`<b>/${n}</b><span class="az-g-bar"><i style="width:${Math.max(4, size / 256 * 100)}%"></i></span><small>${size} adresses · ${size - 5} utilisables</small>`, `data-k="${n}"`, 'az-g-cb'); }).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.done) return; b.dataset.done = 1; b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === r.a) x.classList.add('az-g-good'); }); if (+t.dataset.k !== r.a) t.classList.add('az-g-bad'); done(+t.dataset.k === r.a, r.why); });
}, solve, o.intro || 'Azure réserve <b>5 adresses</b> dans chaque sous-réseau. Trop petit, tu redécouperas en production ; trop grand, tu gaspilles un espace d\'adressage qui doit aussi tenir le sur-site et les futurs spokes.');

// ----------------------------------------------------------------- 4. SLA composite
const SLA = { front: { one: [99.9, 'Une VM (SSD Premium)'], set: [99.95, 'Deux VM en groupe à haute disponibilité'], zones: [99.99, 'Deux VM dans deux zones'] }, lb: { none: [100, 'Pas d\'équilibreur (DNS vers une VM)'], std: [99.99, 'Équilibreur de charge Standard'] }, db: { vm: [99.9, 'SQL Server sur une VM'], gp: [99.99, 'Base managée, niveau usage général'], zr: [99.995, 'Base managée redondante entre zones'] } };
G.GAMES.azSla = (el, o = {}, solve = () => {}) => {
  const target = o.target || 99.95; const st = { front: 'one', lb: 'none', db: 'vm' }; let solved = false;
  el.innerHTML = `<div class="az-g az-g-sla"><p class="az-g-p">Objectif fixé par Karim pour la billetterie : <b>${String(target).replace('.', ',')} %</b> de disponibilité mensuelle. Les SLA s'enchaînent : la disponibilité d'une chaîne est le <b>produit</b> des disponibilités de ses maillons.</p><div class="az-g-slagrid"></div><div class="az-g-res" aria-live="polite"></div></div><div class="gfb"></div>`;
  const grid = el.querySelector('.az-g-slagrid'), res = el.querySelector('.az-g-res');
  const pct = x => x.toFixed(3).replace('.', ',') + ' %';
  const draw = () => {
    grid.innerHTML = Object.entries(SLA).map(([k, opts]) => `<fieldset class="az-g-fs"><legend>${{ front: 'Frontal', lb: 'Répartition', db: 'Données' }[k]}</legend>${Object.entries(opts).map(([v, [s, l]]) => btn(`${esc(l)}<small>${s === 100 ? '—' : pct(s)}</small>`, `data-c="${k}" data-v="${v}" aria-pressed="${st[k] === v}"`, st[k] === v ? 'az-g-on' : '')).join('')}</fieldset>`).join('');
    if (st.front !== 'one' && st.lb === 'none') { res.innerHTML = `<b>Architecture incohérente</b><span>Deux VM sans équilibreur : le trafic ne va que vers celle que vise le DNS. Ajoute une répartition.</span>`; res.className = 'az-g-res az-g-warn'; return; }
    const tot = [SLA.front[st.front][0], SLA.lb[st.lb][0], SLA.db[st.db][0]].reduce((a, x) => a * x / 100, 100);
    const down = (100 - tot) / 100 * 30 * 24 * 60;
    res.className = 'az-g-res ' + (tot >= target ? 'az-g-goodr' : 'az-g-badr');
    res.innerHTML = `<b>${pct(tot)}</b><span>soit jusqu'à ${Math.round(down)} min d'indisponibilité par mois de 30 jours</span>`;
    if (tot >= target && !solved) { solved = true; fb(el, true, `<b>Objectif tenu.</b> Deux VM réparties sur deux zones derrière un équilibreur Standard, avec une base managée : chaque maillon dépasse l'objectif, et leur produit aussi. Avec un groupe à haute disponibilité (99,95 %), le produit retombe sous l'objectif : il faut que chaque maillon soit <i>meilleur</i> que la cible.`); solve(); }
    else if (tot < target) fb(el, false, tot > 99.9 ? 'Presque : un seul maillon à 99,95 % suffit à faire tomber le total sous l\'objectif, car les autres ne sont pas à 100 %.' : 'Chaque composant à 99,9 % coûte environ 43 minutes par mois ; enchaînés, ils s\'additionnent.');
  };
  grid.addEventListener('click', e => { const t = e.target.closest('[data-c]'); if (!t) return; st[t.dataset.c] = t.dataset.v; draw(); });
  draw();
};

// ----------------------------------------------------------------- 5. Construis la commande
const CMD_ROUNDS = [
  { goal: 'Donner Virtual Machine Contributor au groupe d\'exploitation, sur le seul groupe de ressources de la billetterie.', toks: ['az role assignment create', '--assignee-object-id $GID', '--assignee-principal-type Group', '--role "Virtual Machine Contributor"', '--scope $RG'], decoys: ['--scope /subscriptions/$PROD', '--role Owner', 'az role definition create'], w: 'Groupe désigné par son ID d\'objet (et son type, pour éviter une recherche dans Graph), rôle le plus étroit qui couvre le besoin, portée = le groupe de ressources.' },
  { goal: 'Créer une VM sans IP publique ni NSG de carte, en zone 2, dans le sous-réseau applicatif.', toks: ['az vm create -g rg-billetterie-prod-frc -n vm-bil-app02', '--image Ubuntu2404 --size Standard_D2s_v5', '--zone 2', '--vnet-name vnet-billetterie-prod-frc --subnet snet-app', '--public-ip-address ""', '--nsg ""'], decoys: ['--public-ip-sku Standard', '--nsg-rule SSH', '--zone 1'], w: 'Par défaut, <code>az vm create</code> crée une IP publique et un NSG de carte avec SSH ouvert à tous : les deux chaînes vides l\'en empêchent.' },
  { goal: 'Interdire tout déploiement hors de France sous mg-aurora.', toks: ['az policy assignment create -n allowed-locations', '--scope /providers/Microsoft.Management/managementGroups/mg-aurora', '--policy e56962a6-4747-49cd-b67b-bf8b01975c4c', `--params '{"listOfAllowedLocations":{"value":["francecentral","francesouth"]}}'`], decoys: ['--enforcement-mode DoNotEnforce', '--scope /subscriptions/$PROD', `--params '{"locations":["france"]}'`], w: 'La définition intégrée « Allowed locations », attribuée au groupe d\'administration, avec le paramètre au format <code>{"nom":{"value":…}}</code>. DoNotEnforce n\'aurait fait qu\'auditer.' },
];
// o.pick : indices des manches par défaut à jouer (chacune n'arrive qu'une fois sa commande enseignée) ; o.rounds : manches propres à un écran.
G.GAMES.azCmd = (el, o = {}, solve = () => {}) => rounds(el, (o.pick ? o.pick.map(i => CMD_ROUNDS[i]) : []).concat(o.rounds || []).concat(o.pick || o.rounds ? [] : CMD_ROUNDS), (b, r, done) => {
  const pool = shuffle(r.toks.concat(r.decoys)); const picked = [];
  const draw = () => {
    b.innerHTML = `<p class="az-g-p">${r.goal}</p><pre class="az-g-cmd" aria-live="polite">${picked.length ? picked.map(esc).join(' \\\n    ') : '<span class="az-g-mut">(clique les morceaux dans l\'ordre)</span>'}</pre><div class="az-g-pool">${pool.map((t, i) => btn(esc(t), `data-i="${i}"${picked.includes(t) ? ' disabled' : ''}`, 'az-g-tok')).join('')}</div><div class="az-g-act">${btn('Effacer', 'data-x="clear"')}${btn('Exécuter', 'data-x="run"', 'az-g-pri')}</div>`;
  };
  draw();
  b.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || b.dataset.done) return;
    if (t.dataset.i != null) { picked.push(pool[+t.dataset.i]); draw(); return; }
    if (t.dataset.x === 'clear') { picked.length = 0; draw(); return; }
    if (t.dataset.x === 'run') { const ok = picked.length === r.toks.length && picked.every((x, i) => x === r.toks[i]); const intruder = picked.find(x => r.decoys.includes(x)); b.dataset.done = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); done(ok, ok ? r.w : (intruder ? `<code>${esc(intruder)}</code> n'a rien à faire ici. ` : 'Ordre ou morceau manquant. ') + 'Solution : <code>' + esc(r.toks.join(' ')) + '</code>. ' + r.w); }
  });
}, solve, o.intro || 'Assemble la commande en cliquant les morceaux dans l\'ordre ; certains sont des pièges réalistes.');
})(typeof window !== 'undefined' ? window : globalThis);
