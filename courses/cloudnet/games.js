/* Uptime · Réseau cloud — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .cn-g-* dans course.css.
   Chaque jeu calcule lui-même la bonne réponse (chevauchement CIDR, préfixe le plus long, sélection BGP, routes
   effectives Azure) : les explications sont produites à partir de la règle, pas d'une réponse figée. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, CN = G.CN;
const { fb, esc } = K;
const $ = (r, s) => r.querySelector(s);

// ===================================================================== 1. Plan d'adressage sans chevauchement
const EXIST = [['Siège', '10.10.0.0/16'], ['Stade', '10.12.0.0/16'], ['aurora-prod', '10.20.0.0/16'], ['aurora-shared', '10.30.0.0/16'], ['aurora-dev', '10.40.0.0/16'], ['Azure hub', '10.60.0.0/16'], ['Azure SIRH', '10.61.0.0/16'], ['VPN clients', '172.16.0.0/20']];
const CIDR_ROUNDS = [
  { need: 'Un VPC pour la future plateforme data, environ 20 000 adresses', min: 16384, o: ['10.20.128.0/17', '10.50.0.0/16', '10.0.0.0/8', '10.50.0.0/20'] },
  { need: 'Le VNet d\'un nouvel éditeur SaaS sur Azure, environ 1 000 adresses', min: 1000, o: ['10.61.4.0/22', '10.62.0.0/22', '192.168.1.0/24', '10.62.0.0/24'] },
  { need: 'Le VPC d\'Ondalis à relier en peering : ils proposent leur plan habituel', min: 4000, o: ['10.10.0.0/16', '172.16.8.0/21', '10.64.0.0/20', '10.12.128.0/17'] },
  { need: 'Un VPC d\'inspection (pare-feux) en eu-west-3, quelques dizaines d\'adresses mais extensible', min: 64, o: ['10.70.0.0/24', '10.70.0.0/29', '10.30.255.0/24', '100.64.0.0/24'] },
];
W.cnCidr = (el, o = {}, solve = () => {}) => {
  const ex = o.existing || EXIST;
  K.rounds(el, o.rounds || CIDR_ROUNDS, (b, r, done) => {
    b.innerHTML = `<div class="cn-g"><p class="cn-g-q">${esc(r.need)}</p><div class="cn-g-ex" aria-label="Plages déjà utilisées">${ex.map(([n, c]) => `<span><b>${esc(n)}</b> ${c}</span>`).join('')}</div><div class="cn-g-opts">${r.o.map((c, j) => `<button type="button" class="cn-g-opt" data-j="${j}"><code>${c}</code><small>${Math.pow(2, 32 - CN.pc(c).len).toLocaleString('fr-FR')} adresses</small></button>`).join('')}</div></div>`;
    const verdict = c => { const p = CN.pc(c); const clash = ex.filter(([, e]) => CN.ovl(e, c)); const size = Math.pow(2, 32 - p.len); const aws = p.len >= 16 && p.len <= 28; if (clash.length) return [false, `${c} chevauche ${clash.map(x => x[0] + ' (' + x[1] + ')').join(', ')} : impossible à router proprement ou à appairer.`]; if (!aws) return [false, `${c} est hors des tailles admises pour un VPC ou un sous-réseau AWS (de /16 à /28).`]; if (size < r.min) return [false, `${c} ne donne que ${size.toLocaleString('fr-FR')} adresses : trop petit pour le besoin.`]; if (CN.inC(p.n, '100.64.0.0/10')) return [false, `${c} est dans l'espace partagé 100.64.0.0/10 (RFC 6598) : on le garde pour des plages secondaires jamais routées vers le siège (des pods, par exemple), pas pour un VPC qu'il faut joindre.`]; if (!CN.inC(p.n, '10.0.0.0/8') && !CN.inC(p.n, '172.16.0.0/12') && !CN.inC(p.n, '192.168.0.0/16')) return [false, `${c} n'est pas dans une plage RFC 1918 : à éviter pour un réseau privé d'entreprise.`]; return [true, `${c} ne chevauche aucune plage existante, reste dans le RFC 1918 et offre ${size.toLocaleString('fr-FR')} adresses.`]; };
    const good = r.o.map(verdict); const a = good.findIndex(g => g[0]);
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === a, (j === a ? '' : verdict(r.o[j])[1] + ' ') + 'Bon choix : ' + good[a][1]); });
  }, solve, o.intro || 'Choisis la plage à attribuer. Les plages déjà utilisées chez Aurora sont rappelées à chaque manche.');
};

// ===================================================================== 2. Quelle route gagne ? (préfixe le plus long, puis priorités AWS)
const PRI = { local: 0, static: 1, vpc: 2, dx: 3, vpn: 4 };
const PRI_TXT = { local: 'route locale du VPC', static: 'route statique', vpc: 'propagation VPC', dx: 'propagation Direct Connect', vpn: 'propagation VPN' };
const LPM_ROUNDS = [
  { ctx: 'Table privée de aurora-prod (VPC)', dst: '10.30.1.53', rows: [['10.20.0.0/16', 'local', 'local'], ['0.0.0.0/0', 'nat-0a1b…', 'static'], ['10.0.0.0/8', 'tgw-0199…', 'static'], ['10.30.0.0/16', 'pcx-0c4d… (supprimé : blackhole)', 'static']], bh: [3] },
  { ctx: 'Table tgw-rt-prod (Transit Gateway)', dst: '10.10.1.10', rows: [['10.10.0.0/16', 'att VPN vpn-0b22…', 'vpn'], ['10.10.0.0/16', 'att DX dxgw-aurora', 'dx'], ['10.0.0.0/8', 'att VPN vpn-0b22…', 'vpn'], ['0.0.0.0/0', 'att inspection', 'static']] },
  { ctx: 'Table tgw-rt-prod pendant l\'incident du vendredi', dst: '10.12.1.20', rows: [['10.12.0.0/16', 'att DX dxgw-aurora', 'dx'], ['10.12.0.0/16', 'blackhole (statique)', 'static'], ['10.0.0.0/8', 'att VPN', 'vpn']], bh: [1] },
  { ctx: 'RIB de rt-siege', dst: '10.20.11.15', rows: [['10.16.0.0/12', 'B via 169.254.100.1 (DX, local-pref 200)', 'dx'], ['10.20.0.0/16', 'B via 169.254.10.1 (VPN, local-pref 100)', 'vpn'], ['0.0.0.0/0', 'S via 203.0.113.9', 'static']] },
  { ctx: 'Table privée de aurora-dev (VPC)', dst: '10.20.11.15', rows: [['10.40.0.0/16', 'local', 'local'], ['10.30.0.0/16', 'pcx-dev-shared', 'static'], ['10.0.0.0/8', 'tgw-0199…', 'static']] },
];
function lpmWinner(rows, dst) {
  let best = -1, bl = -1, bp = 99;
  rows.forEach((r, i) => { const c = CN.pc(r[0]); if (!CN.inC(dst, c)) return; const p = PRI[r[2]]; if (c.len > bl || (c.len === bl && p < bp)) { best = i; bl = c.len; bp = p; } });
  return best;
}
W.cnLpm = (el, o = {}, solve = () => {}) => {
  K.rounds(el, o.rounds || LPM_ROUNDS, (b, r, done) => {
    b.innerHTML = `<div class="cn-g"><p class="cn-g-q">${esc(r.ctx)} — destination <code>${r.dst}</code>. Quelle entrée est utilisée ?</p><table class="cn-g-tbl"><thead><tr><th scope="col">Destination</th><th scope="col">Cible</th><th scope="col">Origine</th></tr></thead><tbody>${r.rows.map((x, j) => `<tr><td><button type="button" class="cn-g-row" data-j="${j}"><code>${x[0]}</code></button></td><td>${esc(x[1])}</td><td>${PRI_TXT[x[2]]}</td></tr>`).join('')}</tbody></table></div>`;
    const a = lpmWinner(r.rows, r.dst); const w = r.rows[a]; const c = CN.pc(w[0]);
    const same = r.rows.filter((x, i) => i !== a && x[0] === w[0]);
    let why = `<code>${w[0]}</code> est le préfixe le plus long qui contient ${r.dst} (/${c.len}).`;
    if (same.length) why += ` À longueur égale, la ${PRI_TXT[w[2]]} l'emporte sur la ${same.map(x => PRI_TXT[x[2]]).join(' et la ')}.`;
    if ((r.bh || []).includes(a)) why += ' Elle est en <b>blackhole</b> : le paquet est jeté, sans repli sur une route moins précise. C\'est la panne.';
    if (r.ctx.startsWith('RIB')) why += ' La local-preference ne départage que des chemins vers le <b>même</b> préfixe : elle ne bat jamais un préfixe plus long.';
    if (r.ctx.includes('aurora-dev')) why += ' Le paquet part au TGW… dont la table dev ne connaît pas la prod : il y sera jeté. La segmentation tient.';
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.closest('tr').classList.add('right'); else if (k === j) x.closest('tr').classList.add('wrong'); }); done(j === a, why); });
  }, solve, o.intro || 'D\'abord le préfixe le plus long. À égalité seulement : statique avant propagée, puis VPC, Direct Connect, VPN (règle du Transit Gateway).');
};

// ===================================================================== 3. Le voyage du paquet (saut par saut)
const TRIPS = {
  dx: { t: 'adm-ql01 (10.10.20.15) → billet-app01 (10.20.11.15), réseau nominal', steps: [
    ['rt-siege (passerelle du LAN)', 'Le poste ne connaît que sa passerelle par défaut 10.10.0.1.', ['Azure VPN Gateway', 'Le FAI (route par défaut)']],
    ['VIF de transit Direct Connect (169.254.100.1)', 'rt-siege a deux chemins BGP vers 10.20.0.0/16 ; la route-map DX-IN donne local-pref 200 au chemin DX.', ['Tunnel1 vers AWS (VPN)', 'Tunnel3 vers Azure']],
    ['dxgw-aurora puis TGW, table tgw-rt-onprem', 'Le trafic entre dans le TGW par l\'attachement Direct Connect : c\'est la table <b>associée</b> à cet attachement qui décide.', ['TGW, table tgw-rt-prod', 'Directement dans le VPC prod']],
    ['Attachement VPC prod (sous-réseau de la même AZ)', 'tgw-rt-onprem a appris 10.20.0.0/16 par propagation de l\'attachement prod.', ['Peering pcx-prod-shared', 'Attachement VPC shared']],
    ['billet-app01 (groupe de sécurité : ICMP depuis 10.0.0.0/8)', 'La route locale du VPC livre le paquet ; le groupe de sécurité est vérifié à l\'entrée de l\'instance.', ['La passerelle NAT', 'La passerelle Internet']],
  ] },
  back: { t: 'Le retour : billet-app01 → adm-ql01', steps: [
    ['Table prod-priv : 10.0.0.0/8 → TGW', 'Le retour suit les tables du VPC source : la route 10.0.0.0/8 (plus longue que 0.0.0.0/0) envoie au TGW.', ['0.0.0.0/0 → NAT', 'Le peering dev']],
    ['TGW, table tgw-rt-prod', 'Entré par l\'attachement prod, le paquet consulte la table associée à prod.', ['TGW, table tgw-rt-onprem', 'TGW, table par défaut']],
    ['Attachement Direct Connect', 'Pour 10.10.0.0/16 propagé à la fois par DX et par VPN, le TGW préfère Direct Connect.', ['Attachement VPN', 'Blackhole']],
    ['rt-siege puis le LAN', 'rt-siege livre sur GigabitEthernet0/2, réseau directement connecté.', ['Tunnel3 vers Azure', 'La route par défaut']],
  ] },
  azure: { t: 'vm-rh-app01 (10.61.1.4) → SRV-AD01 (10.10.1.10)', steps: [
    ['Route utilisateur 10.0.0.0/8 → appliance 10.60.0.4', 'La propagation BGP est coupée sur rt-rh-app : la route utilisateur 10.0.0.0/8 bat 0.0.0.0/0 et remplace la route système « None ».', ['Route système 10.0.0.0/8 → None', 'VNetPeering vers le hub']],
    ['afw-hub (Azure Firewall) dans le hub', 'Le pare-feu inspecte puis réémet le paquet selon les routes de son propre sous-réseau.', ['La passerelle VPN directement', 'Internet']],
    ['Passerelle vpngw-hub (route apprise en BGP)', 'AzureFirewallSubnet a appris 10.10.0.0/16 de la passerelle : next hop VirtualNetworkGateway.', ['Le peering vers le SIRH', 'La route par défaut Internet']],
    ['Tunnel3 puis rt-siege, LAN du siège', 'IPsec jusqu\'à rt-siege, puis réseau connecté.', ['Direct Connect', 'Le TGW AWS']],
  ] },
};
W.cnPath = (el, o = {}, solve = () => {}) => {
  const trip = TRIPS[o.trip || 'dx']; let k = 0, errs = 0, opts = [];
  const draw = () => {
    const s = trip.steps[k];
    opts = K.shuffle([s[0]].concat(s[2]));
    $(el, '.cn-g-path').innerHTML = trip.steps.slice(0, k).map((x, i) => `<li class="done"><b>${i + 1}.</b> ${esc(x[0])}</li>`).join('') + `<li class="cur"><b>${k + 1}.</b> ?</li>`;
    $(el, '.cn-g-opts').innerHTML = opts.map((x, i) => `<button type="button" class="cn-g-opt" data-i="${i}">${esc(x)}</button>`).join('');
  };
  el.innerHTML = `<div class="game cn-g"><p class="cn-g-q">${esc(o.intro || trip.t)}</p><ol class="cn-g-path" aria-live="polite"></ol><div class="cn-g-opts"></div><div class="gfb" aria-live="polite"></div></div>`;
  el.addEventListener('click', e => {
    // Comparaison par index : l'application retouche la typographie du texte affiché (espaces avant « : »).
    const t = e.target.closest('[data-i]'); if (!t || t.disabled || k >= trip.steps.length) return; const s = trip.steps[k];
    if (opts[+t.dataset.i] === s[0]) { fb(el, true, `<b>Oui.</b> ${s[1]}`); k++; if (k === trip.steps.length) { $(el, '.cn-g-path').innerHTML = trip.steps.map((x, i) => `<li class="done"><b>${i + 1}.</b> ${esc(x[0])}</li>`).join(''); $(el, '.cn-g-opts').innerHTML = ''; fb(el, true, `<b>Chemin complet${errs ? ` (${errs} hésitation${errs > 1 ? 's' : ''})` : ''}.</b> ${s[1]} Retiens la méthode : à chaque saut, une seule table décide, celle de l'équipement où se trouve le paquet.`); solve(); } else draw(); }
    else { errs++; t.disabled = true; t.classList.add('wrong'); fb(el, false, `Pas ce saut. Demande-toi : quelle table de routage consulte l'équipement où se trouve le paquet, et quelle entrée correspond à la destination ?`); }
  });
  draw();
};

// ===================================================================== 4. Sélection du meilleur chemin BGP
const BGP_ROUNDS = [
  { p: '10.20.0.0/16 vu par rt-siege', paths: [{ nh: '169.254.10.1', w: 0, lp: 100, as: '64512', med: 100 }, { nh: '169.254.100.1', w: 0, lp: 200, as: '64600', med: 0 }, { nh: '169.254.11.1', w: 0, lp: 100, as: '64512', med: 100 }] },
  { p: '10.60.0.0/16 vu par rt-siege', paths: [{ nh: '169.254.21.1', w: 0, lp: 100, as: '65515', med: 0 }, { nh: '169.254.10.1', w: 0, lp: 100, as: '64512 65010 65515', med: 0 }] },
  { p: '10.40.0.0/16 vu par rt-siege (dev, pas annoncé par DX)', paths: [{ nh: '169.254.11.1', w: 0, lp: 100, as: '64512', med: 100 }, { nh: '169.254.10.1', w: 0, lp: 100, as: '64512', med: 100 }] },
  { p: '10.30.0.0/16 : un collègue a mis un weight sur le VPN', paths: [{ nh: '169.254.100.1', w: 0, lp: 200, as: '64600', med: 0 }, { nh: '169.254.10.1', w: 500, lp: 100, as: '64512', med: 100 }] },
  { p: '10.20.0.0/16 : Ondalis teste un AS-path prepend', paths: [{ nh: '169.254.100.1', w: 0, lp: 100, as: '64600 64600 64600', med: 0 }, { nh: '169.254.10.1', w: 0, lp: 100, as: '64512', med: 100 }] },
];
function bgpBest(ps) {
  const ip = s => CN.ip2n(s); const al = p => p.as.split(' ').length;
  const steps = [['weight', (a, b) => b.w - a.w, 'le <b>weight</b> (propre à Cisco, local au routeur) le plus élevé'], ['local-pref', (a, b) => b.lp - a.lp, 'la <b>local-preference</b> la plus élevée'], ['AS-path', (a, b) => al(a) - al(b), 'l\'<b>AS-path</b> le plus court'], ['MED', (a, b) => a.med - b.med, 'le <b>MED</b> le plus bas (comparé seulement entre chemins du même AS voisin, ici c\'est le cas)'], ['router-id', (a, b) => ip(a.nh) - ip(b.nh), 'à égalité parfaite, le plus ancien chemin ou le plus petit identifiant de voisin (ici l\'adresse la plus basse)']];
  let cand = ps.map((p, i) => i);
  for (const [, cmp, txt] of steps) { const s = cand.slice().sort((a, b) => cmp(ps[a], ps[b])); const top = s.filter(i => cmp(ps[i], ps[s[0]]) === 0); if (top.length < cand.length) { if (top.length === 1) return [top[0], txt]; cand = top; } }
  return [cand[0], steps[4][2]];
}
W.cnBgp = (el, o = {}, solve = () => {}) => {
  K.rounds(el, o.rounds || BGP_ROUNDS, (b, r, done) => {
    const [a, txt] = bgpBest(r.paths);
    b.innerHTML = `<div class="cn-g"><p class="cn-g-q">Préfixe <code>${esc(r.p)}</code>. Quel chemin rt-siege installe-t-il ?</p><table class="cn-g-tbl"><thead><tr><th scope="col">Next hop</th><th scope="col">Weight</th><th scope="col">LocPrf</th><th scope="col">MED</th><th scope="col">AS-path</th></tr></thead><tbody>${r.paths.map((p, j) => `<tr><td><button type="button" class="cn-g-row" data-j="${j}"><code>${p.nh}</code></button></td><td>${p.w}</td><td>${p.lp}</td><td>${p.med}</td><td><code>${p.as} i</code></td></tr>`).join('')}</tbody></table></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.closest('tr').classList.add('right'); else if (k === j) x.closest('tr').classList.add('wrong'); }); done(j === a, `Gagnant : <code>${r.paths[a].nh}</code>, départagé par ${txt}. Ordre de décision Cisco : weight, local-preference, origine locale, AS-path, origin, MED, eBGP avant iBGP, coût IGP, puis les critères de stabilité.`); });
  }, solve, o.intro || 'Applique l\'algorithme de sélection BGP dans l\'ordre : le premier critère qui départage décide, les suivants ne comptent plus.');
};

// ===================================================================== 5. Routes effectives Azure
const AZ_ROUNDS = [
  { title: 'snet-app sans table de routage, peering avec transit de passerelle', dst: '10.10.1.10', routes: [['Default', '10.61.0.0/16', 'VnetLocal'], ['Default', '10.60.0.0/16', 'VNetPeering'], ['VirtualNetworkGateway', '10.10.0.0/16', 'VirtualNetworkGateway'], ['Default', '0.0.0.0/0', 'Internet'], ['Default', '10.0.0.0/8', 'None']] },
  { title: 'rt-rh-app : 0.0.0.0/0 vers le pare-feu, propagation BGP désactivée, rien d\'autre', dst: '10.10.1.10', routes: [['Default', '10.61.0.0/16', 'VnetLocal'], ['Default', '10.60.0.0/16', 'VNetPeering'], ['User', '0.0.0.0/0', 'VirtualAppliance'], ['Default', '0.0.0.0/0', 'Internet'], ['Default', '10.0.0.0/8', 'None']] },
  { title: 'rt-rh-app complète : 0.0.0.0/0 et 10.0.0.0/8 vers le pare-feu', dst: '10.10.1.10', routes: [['Default', '10.61.0.0/16', 'VnetLocal'], ['Default', '10.60.0.0/16', 'VNetPeering'], ['User', '0.0.0.0/0', 'VirtualAppliance'], ['User', '10.0.0.0/8', 'VirtualAppliance'], ['Default', '0.0.0.0/0', 'Internet'], ['Default', '10.0.0.0/8', 'None']] },
  { title: 'Même table, mais propagation BGP oubliée (laissée active)', dst: '10.10.1.10', routes: [['Default', '10.61.0.0/16', 'VnetLocal'], ['User', '10.0.0.0/8', 'VirtualAppliance'], ['VirtualNetworkGateway', '10.10.0.0/16', 'VirtualNetworkGateway'], ['User', '0.0.0.0/0', 'VirtualAppliance'], ['Default', '10.0.0.0/8', 'None']] },
];
function azWinner(routes, dst) {
  const act = routes.map((r, i) => ({ r, i, inv: r[0] !== 'User' && routes.some(x => x[0] === 'User' && x[1] === r[1]) }));
  let best = null; for (const x of act) { if (x.inv) continue; const c = CN.pc(x.r[1]); if (!CN.inC(dst, c)) continue; if (!best || c.len > CN.pc(best.r[1]).len || (c.len === CN.pc(best.r[1]).len && x.r[0] === 'User')) best = x; }
  return { best, inv: act.filter(x => x.inv).map(x => x.i) };
}
W.cnAzEff = (el, o = {}, solve = () => {}) => {
  K.rounds(el, o.rounds || AZ_ROUNDS, (b, r, done) => {
    const { best, inv } = azWinner(r.routes, r.dst);
    b.innerHTML = `<div class="cn-g"><p class="cn-g-q">${esc(r.title)}. Un paquet de vm-rh-app01 vers <code>${r.dst}</code> : quelle route effective s'applique ?</p><table class="cn-g-tbl"><thead><tr><th scope="col">Source</th><th scope="col">État</th><th scope="col">Préfixe</th><th scope="col">Next hop</th></tr></thead><tbody>${r.routes.map((x, j) => `<tr class="${inv.includes(j) ? 'inv' : ''}"><td>${x[0]}</td><td>${inv.includes(j) ? 'Invalid' : 'Active'}</td><td><button type="button" class="cn-g-row" data-j="${j}"><code>${x[1]}</code></button></td><td>${x[2]}</td></tr>`).join('')}</tbody></table></div>`;
    const w = best.r; let why = `Route retenue : <code>${w[1]}</code> → <b>${w[2]}</b>. Le préfixe le plus long gagne parmi les routes <b>actives</b> ; une route utilisateur rend <i>Invalid</i> la route système de même préfixe.`;
    if (w[2] === 'None') why += ' Next hop None : le paquet est jeté. Une route 0.0.0.0/0 vers le pare-feu ne suffit pas, il faut aussi couvrir 10.0.0.0/8.';
    if (w[2] === 'VirtualNetworkGateway' && r.routes.some(x => x[0] === 'User')) why += ' La route BGP /16 est plus longue que la route utilisateur /8 : le trafic contourne le pare-feu. D\'où <code>--disable-bgp-route-propagation true</code>.';
    if (w[2] === 'VirtualAppliance') why += ' Le paquet part vers le pare-feu 10.60.0.4, qui l\'inspecte puis le transmet.';
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === best.i) x.closest('tr').classList.add('right'); else if (k === j) x.closest('tr').classList.add('wrong'); }); done(j === best.i, why); });
  }, solve, o.intro || 'Azure combine routes système, routes apprises par la passerelle (BGP) et routes utilisateur. Repère d\'abord les routes invalidées, puis applique le préfixe le plus long.');
};

// ===================================================================== 6. La commande juste (avant chaque mission)
// Chaque manche : un objectif, trois commandes réalistes qui ne diffèrent que par le point qui compte. Après le choix,
// la vraie sortie s'affiche et l'explication dit pourquoi les deux autres sont des erreurs de terrain.
const SH = 'quentin@adm-ql01:~$ ', IOS = 'rt-siege(config)# ';
const CLI = {
  vpc: { intro: 'Les commandes de la mission 1, une par une. Choisis celle qui atteint l\'objectif : la sortie réelle s\'affiche ensuite.', rounds: [
    { g: 'Créer le VPC de la prod et garder son identifiant dans la variable <code>$VPC</code>.', o: [
      `VPC=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16)`,
      `VPC=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16 --query Vpc.VpcId --output text)`,
      `VPC=$(aws ec2 create-subnet --cidr-block 10.20.0.0/16 --query Subnet.SubnetId --output text)`], a: 1,
      out: `echo $VPC\nvpc-0f3a9c2b7e1d45a60`,
      w: '<code>--query Vpc.VpcId</code> extrait le seul champ utile et <code>--output text</code> retire les guillemets : <code>$VPC</code> contient l\'identifiant, prêt à resservir. Sans eux, la variable reçoit tout le document JSON. Et <code>create-subnet</code> découpe un VPC existant, il n\'en crée pas. Le nom se pose au même moment : <code>--tag-specifications \'ResourceType=vpc,Tags=[{Key=Name,Value=aurora-prod}]\'</code>.' },
    { g: 'Activer les noms DNS d\'hôte du VPC (le support DNS est déjà actif par défaut).', o: [
      `aws ec2 modify-vpc-attribute --vpc-id $VPC --enable-dns-hostnames '{"Value":true}' --enable-dns-support '{"Value":true}'`,
      `aws ec2 create-vpc --vpc-id $VPC --enable-dns-hostnames`,
      `aws ec2 modify-vpc-attribute --vpc-id $VPC --enable-dns-hostnames '{"Value":true}'`], a: 2,
      out: `aws ec2 describe-vpc-attribute --vpc-id $VPC --attribute enableDnsHostnames --query EnableDnsHostnames.Value\ntrue`,
      w: '<code>modify-vpc-attribute</code> ne change <b>qu\'un attribut par appel</b> : en passer deux renvoie une erreur de paramètres. <code>create-vpc</code> ne modifie jamais un VPC existant. Les noms d\'hôte DNS servent ensuite aux zones privées et aux points de terminaison d\'interface.' },
    { g: 'Donner au VPC une passerelle Internet utilisable.', o: [
      `IGW=$(aws ec2 create-internet-gateway --query InternetGateway.InternetGatewayId --output text)\naws ec2 attach-internet-gateway --internet-gateway-id $IGW --vpc-id $VPC`,
      `aws ec2 create-internet-gateway --vpc-id $VPC`,
      `IGW=$(aws ec2 create-internet-gateway --query InternetGateway.InternetGatewayId --output text)\naws ec2 create-route --route-table-id $RTPUB --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW`], a: 0,
      out: `aws ec2 describe-internet-gateways --internet-gateway-ids $IGW --query 'InternetGateways[0].Attachments'\n[ { "State": "available", "VpcId": "vpc-0f3a9c2b7e1d45a60" } ]`,
      w: 'Une passerelle Internet naît <b>détachée</b> : on la crée, puis on l\'attache. <code>create-internet-gateway</code> ne connaît pas d\'option <code>--vpc-id</code>, et une route vers une passerelle non attachée est refusée (elle n\'appartient à aucun réseau). La route <code>0.0.0.0/0</code> de la table publique vient <b>après</b> l\'attachement.' },
    { g: 'Créer la passerelle NAT de la zone 3a, puis attendre qu\'elle soit prête.', o: [
      `NAT=$(aws ec2 create-nat-gateway --subnet-id $PUBA --connectivity-type private --query NatGateway.NatGatewayId --output text)\naws ec2 wait nat-gateway-available --nat-gateway-ids $NAT`,
      `EIP=$(aws ec2 allocate-address --domain vpc --query AllocationId --output text)\nNAT=$(aws ec2 create-nat-gateway --subnet-id $PRIVA --allocation-id $EIP --query NatGateway.NatGatewayId --output text)\naws ec2 wait nat-gateway-available --nat-gateway-ids $NAT`,
      `EIP=$(aws ec2 allocate-address --domain vpc --query AllocationId --output text)\nNAT=$(aws ec2 create-nat-gateway --subnet-id $PUBA --allocation-id $EIP --query NatGateway.NatGatewayId --output text)\naws ec2 wait nat-gateway-available --nat-gateway-ids $NAT`], a: 2,
      out: `echo $NAT\nnat-0a1b2c3d4e5f60718`,
      w: 'Une NAT publique prend une <b>IP élastique</b> (<code>allocate-address --domain vpc</code>) et se place dans un sous-réseau <b>public</b> ($PUBA). Dans $PRIVA, elle n\'aurait aucune route vers la passerelle Internet. Une NAT <code>private</code> traduit vers d\'autres réseaux privés, jamais vers Internet. <code>aws ec2 wait</code> rend la main quand l\'état passe à <code>available</code> : on ne route pas vers une NAT encore <code>pending</code>.' },
    { g: 'Faire passer les sauvegardes S3 des sous-réseaux privés hors de la NAT, sans frais.', o: [
      `aws ec2 create-vpc-endpoint --vpc-id $VPC --service-name com.amazonaws.eu-west-3.s3 --route-table-ids $RTPUB`,
      `aws ec2 create-vpc-endpoint --vpc-id $VPC --service-name com.amazonaws.eu-west-3.s3 --route-table-ids $RTPRIV`,
      `aws ec2 create-vpc-endpoint --vpc-id $VPC --vpc-endpoint-type Interface --service-name com.amazonaws.eu-west-3.s3 --subnet-ids $PRIVA`], a: 1,
      out: `aws ec2 describe-vpc-endpoints --query 'VpcEndpoints[0].[VpcEndpointType,State]' --output text\nGateway available`,
      w: 'Un point de terminaison de <b>passerelle</b> (type par défaut pour S3) s\'accroche à des <b>tables de routage</b> : il faut la table que suivent les sous-réseaux privés, <code>$RTPRIV</code>. Sur la table publique, les instances privées ne le verraient jamais. Le type <code>Interface</code> fonctionne aussi, mais se paie à l\'heure et au Go : pour S3 depuis le VPC lui-même, la passerelle gratuite suffit.' },
    { g: 'Prouver, sans attendre l\'application, que billet-app01 sort vers Internet en TCP/443.', o: [
      `aws ec2 start-network-insights-analysis --source $APP --destination $IGW --protocol tcp --destination-port 443`,
      `ping -c 3 $IGW`,
      `NIP=$(aws ec2 create-network-insights-path --source $APP --destination $IGW --protocol tcp --destination-port 443 --query NetworkInsightsPath.NetworkInsightsPathId --output text)\naws ec2 start-network-insights-analysis --network-insights-path-id $NIP\naws ec2 describe-network-insights-analyses --network-insights-path-id $NIP --query 'NetworkInsightsAnalyses[0].NetworkPathFound'`], a: 2,
      out: `true`,
      w: 'Reachability Analyzer travaille en deux temps : on <b>décrit le chemin</b> (source, destination, protocole, port), puis on <b>lance l\'analyse</b> de ce chemin et on lit <code>NetworkPathFound</code>. L\'analyse ne prend pas la source directement. Et <code>$IGW</code> est un identifiant AWS, pas une adresse : <code>ping</code> ne saurait qu\'en faire.' },
  ] },
  pcx: { intro: 'Les commandes de la mission 2. Repère à chaque fois le détail qui fait marcher (ou échouer) la commande.', rounds: [
    { g: 'Retrouver l\'identifiant du VPC aurora-shared à partir de son nom.', o: [
      `SHARED=$(aws ec2 describe-vpcs --filters Name=Name,Values=aurora-shared --query 'Vpcs[0].VpcId' --output text)`,
      `SHARED=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-shared --query 'Vpcs[0].VpcId' --output text)`,
      `SHARED=$(aws ec2 describe-vpcs --vpc-ids aurora-shared --query 'Vpcs[0].VpcId' --output text)`], a: 1,
      out: `echo $SHARED\nvpc-0c41d8e93a2b6f701`,
      w: 'Le nom affiché dans la console est une <b>étiquette</b> : on filtre sur <code>tag:Name</code>. Un filtre <code>Name=Name</code> n\'existe pas, et <code>--vpc-ids</code> attend un identifiant <code>vpc-…</code> (erreur <code>InvalidVpcID.Malformed</code>). La même forme sert pour les tables, sous-réseaux et instances.' },
    { g: 'Établir le peering prod–shared (même compte, même région).', o: [
      `PCX=$(aws ec2 create-vpc-peering-connection --vpc-id $PROD --peer-vpc-id $SHARED --query VpcPeeringConnection.VpcPeeringConnectionId --output text)\naws ec2 accept-vpc-peering-connection --vpc-peering-connection-id $PCX`,
      `PCX=$(aws ec2 create-vpc-peering-connection --vpc-id $PROD --peer-vpc-id $SHARED --query VpcPeeringConnection.VpcPeeringConnectionId --output text)`,
      `aws ec2 accept-vpc-peering-connection --vpc-id $SHARED --peer-vpc-id $PROD`], a: 0,
      out: `aws ec2 describe-vpc-peering-connections --vpc-peering-connection-ids $PCX --query 'VpcPeeringConnections[0].Status.Code' --output text\nactive`,
      w: 'La demande seule reste en <code>pending-acceptance</code> : rien ne passe tant que l\'accepteur ne l\'a pas acceptée, même dans ton propre compte. L\'acceptation vise l\'<b>identifiant du peering</b> (<code>pcx-…</code>), pas les VPC.' },
    { g: 'Qu\'un nom DNS public d\'instance du VPC pair se résolve en son adresse <b>privée</b>, dans les deux sens.', o: [
      `aws ec2 modify-vpc-attribute --vpc-id $PROD --enable-dns-support '{"Value":true}'`,
      `aws ec2 modify-vpc-peering-connection-options --vpc-peering-connection-id $PCX --requester-peering-connection-options AllowDnsResolutionFromRemoteVpc=true`,
      `aws ec2 modify-vpc-peering-connection-options --vpc-peering-connection-id $PCX --requester-peering-connection-options AllowDnsResolutionFromRemoteVpc=true --accepter-peering-connection-options AllowDnsResolutionFromRemoteVpc=true`], a: 2,
      out: `aws ec2 describe-vpc-peering-connections --vpc-peering-connection-ids $PCX --query 'VpcPeeringConnections[0].[RequesterVpcInfo.PeeringOptions.AllowDnsResolutionFromRemoteVpc,AccepterVpcInfo.PeeringOptions.AllowDnsResolutionFromRemoteVpc]' --output text\nTrue True`,
      w: 'Sans cette option, le nom public <code>ec2-….compute.amazonaws.com</code> d\'une instance du pair se résout en son IP publique : le trafic sortirait par Internet au lieu du peering. L\'option se règle <b>par côté</b> (demandeur et accepteur) : n\'en régler qu\'un ne couvre qu\'un sens. Le support DNS du VPC, lui, est déjà actif et ne concerne pas le peering.' },
    { g: 'Envoyer le trafic de la prod vers shared (10.30.0.0/16) par le peering.', o: [
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16 --vpc-peering-connection-id $PCX`,
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16 --gateway-id $PCX`,
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.20.0.0/16 --vpc-peering-connection-id $PCX`], a: 0,
      out: `{\n    "Return": true\n}`,
      w: 'Chaque type de cible a son option : <code>--gateway-id</code> pour une passerelle Internet, <code>--nat-gateway-id</code>, <code>--vpc-peering-connection-id</code>, <code>--transit-gateway-id</code>. Un <code>pcx-…</code> passé en <code>--gateway-id</code> est refusé. La destination est le CIDR du <b>pair</b> : 10.20.0.0/16 est la route locale de la prod. Même commande, en miroir, sur la table de shared vers 10.20.0.0/16.' },
    { g: 'Récupérer l\'identifiant d\'instance de billet-app01 pour une analyse de chemin.', o: [
      `APP=$(aws ec2 describe-instances --filters Name=tag:Name,Values=billet-app01 --query 'Instances[0].InstanceId' --output text)`,
      `APP=$(aws ec2 describe-instances --filters Name=tag:Name,Values=billet-app01 --query 'Reservations[0].Instances[0].InstanceId' --output text)`,
      `APP=$(aws ec2 describe-instances --instance-ids billet-app01 --query 'Reservations[0].Instances[0].InstanceId' --output text)`], a: 1,
      out: `echo $APP\ni-0e7d14b2c9a35f816`,
      w: '<code>describe-instances</code> range les instances dans des <b>réservations</b> (un lot par lancement) : le chemin est <code>Reservations[0].Instances[0]</code>. Sans ce niveau, la requête renvoie <code>None</code>. <code>--instance-ids</code> attend un <code>i-…</code>, pas un nom.' },
  ] },
  tgw: { intro: 'Les commandes de la mission 3 : créer, attacher, associer, propager, router, nettoyer.', rounds: [
    { g: 'Créer le Transit Gateway d\'Aurora, sans table commune où tout le monde verrait tout.', o: [
      `TGW=$(aws ec2 create-transit-gateway --options AmazonSideAsn=64512,DefaultRouteTableAssociation=disable,DefaultRouteTablePropagation=disable --query TransitGateway.TransitGatewayId --output text)`,
      `TGW=$(aws ec2 create-transit-gateway --options AmazonSideAsn=64512 --query TransitGateway.TransitGatewayId --output text)`,
      `TGW=$(aws ec2 create-transit-gateway --options AmazonSideAsn=65010,DefaultRouteTableAssociation=disable,DefaultRouteTablePropagation=disable --query TransitGateway.TransitGatewayId --output text)`], a: 0,
      out: `aws ec2 describe-transit-gateways --transit-gateway-ids $TGW --query 'TransitGateways[0].State' --output text\navailable`,
      w: 'Sans les deux <code>disable</code>, chaque attachement s\'associe et se propage dans la table par défaut : plus de segmentation. L\'ASN 65010 est celui de rt-siege : deux voisins eBGP dans le même AS refuseraient les routes l\'un de l\'autre. La mission ajoute aussi <code>VpnEcmpSupport=enable</code> (répartir sur les tunnels) et <code>DnsSupport=enable</code>.' },
    { g: 'Attacher le VPC de la prod au TGW, en couvrant ses deux zones.', o: [
      `A_PROD=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $PROD --subnet-ids $PRIVA --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)`,
      `A_PROD=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $PROD --subnet-ids $PRIVA $PUBA --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)`,
      `A_PROD=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $PROD --subnet-ids $PRIVA $PRIVB --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)`], a: 2,
      out: `echo $A_PROD\ntgw-attach-04b8e1c2d7a9f3065`,
      w: 'Un sous-réseau <b>par AZ</b> : $PRIVA (3a) et $PRIVB (3b). Avec 3a seule, les instances de 3b n\'entrent pas dans le TGW. $PRIVA et $PUBA sont tous deux en 3a : AWS refuse avec <code>DuplicateSubnetsInSameZone</code>. Astuce de la mission : <code>--subnet-ids $(aws ec2 describe-subnets --filters Name=tag:Name,Values=prod-priv-a,prod-priv-b --query \'Subnets[].SubnetId\' --output text)</code>.' },
    { g: 'Faire consulter tgw-rt-prod au trafic qui <b>entre</b> par l\'attachement de la prod.', o: [
      `aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_PROD`,
      `aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_PROD`,
      `aws ec2 associate-route-table --route-table-id $RT_PROD --subnet-id $PRIVA`], a: 1,
      out: `{\n    "Association": {\n        "TransitGatewayRouteTableId": "tgw-rtb-0d2e…",\n        "ResourceType": "vpc",\n        "State": "associating"\n    }\n}`,
      w: '« Quelle table consulte le trafic entrant » = <b>association</b>. La propagation, elle, rendrait la prod <i>connue</i> de cette table, ce qui ne sert à rien pour elle-même. <code>associate-route-table</code> concerne les tables de <b>VPC</b>, pas celles du TGW (<code>tgw-rtb-…</code>). La table se crée avant par <code>create-transit-gateway-route-table --transit-gateway-id $TGW</code>.' },
    { g: 'Que la table de la prod connaisse les services partagés.', o: [
      `aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_PROD`,
      `aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_SH`,
      `aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_SH`], a: 2,
      out: `aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_PROD --filters Name=type,Values=propagated --query 'Routes[].DestinationCidrBlock'\n[ "10.30.0.0/16" ]`,
      w: 'On propage <b>l\'attachement de shared</b> <b>dans la table de la prod</b>. L\'inverse (prod dans tgw-rt-shared) fait connaître la prod à shared : utile aussi, mais ce n\'est pas l\'objectif. Associer shared à tgw-rt-prod lui retirerait sa propre table : un attachement n\'a qu\'une association.' },
    { g: 'Envoyer vers le TGW tout le trafic privé de la prod qui ne reste pas dans le VPC.', o: [
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 0.0.0.0/0 --transit-gateway-id $TGW`,
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.0.0.0/8 --transit-gateway-id $TGW`,
      `aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.0.0.0/8 --gateway-id $TGW`], a: 1,
      out: `{\n    "Return": true\n}`,
      w: '10.0.0.0/8 couvre siège, stade et autres VPC ; la route locale /16 reste plus précise pour la prod elle-même. <code>0.0.0.0/0</code> existe déjà vers la NAT : AWS répondrait <code>RouteAlreadyExists</code>, et la remplacer enverrait toute la sortie Internet au TGW. Un TGW se vise avec <code>--transit-gateway-id</code>.' },
    { g: 'Le peering prod–shared vient d\'être supprimé. Retirer la route devenue blackhole dans la table de la prod.', o: [
      `aws ec2 delete-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16`,
      `aws ec2 delete-vpc-peering-connection --vpc-peering-connection-id $PCX`,
      `aws ec2 delete-route --route-table-id $RTPRIV --destination-cidr-block 10.0.0.0/8`], a: 0,
      out: `aws ec2 describe-route-tables --route-table-ids $RTPRIV --query 'RouteTables[0].Routes[].[DestinationCidrBlock,State]' --output text\n10.20.0.0/16    active\n0.0.0.0/0       active\n10.0.0.0/8      active`,
      w: 'Une route se supprime par sa <b>destination</b> dans sa table. Le peering est déjà supprimé : c\'est justement ce qui a laissé la route 10.30.0.0/16 en blackhole, qui gagnerait encore sur 10.0.0.0/8. Supprimer 10.0.0.0/8, c\'est couper le TGW. Vérification finale côté TGW : <code>aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_PROD --filters Name=type,Values=propagated,static</code> (le filtre y est obligatoire).' },
  ] },
  vpn: { intro: 'Côté AWS puis côté rt-siege : les commandes de la mission 4. La configuration IKEv2 d\'IOS XE est celle du cours VPN, adaptée à AWS.', rounds: [
    { g: 'Déclarer rt-siege à AWS comme customer gateway.', o: [
      `CGW=$(aws ec2 create-customer-gateway --type ipsec.1 --ip-address 10.10.0.1 --bgp-asn 65010 --query CustomerGateway.CustomerGatewayId --output text)`,
      `CGW=$(aws ec2 create-customer-gateway --type ipsec.1 --ip-address 203.0.113.10 --bgp-asn 64512 --query CustomerGateway.CustomerGatewayId --output text)`,
      `CGW=$(aws ec2 create-customer-gateway --type ipsec.1 --ip-address 203.0.113.10 --bgp-asn 65010 --query CustomerGateway.CustomerGatewayId --output text)`], a: 2,
      out: `echo $CGW\ncgw-07c3e5a91b2d48f60`,
      w: 'La customer gateway décrit ton routeur <b>vu d\'Internet</b> : son IP publique (203.0.113.10, pas son adresse LAN 10.10.0.1, injoignable depuis AWS) et <b>son</b> ASN (65010). 64512 est l\'ASN du TGW : avec le même AS des deux côtés, la session ne serait plus de l\'eBGP.' },
    { g: 'Créer la connexion VPN sur le TGW, en BGP, avec les /30 des tunnels choisis par Aurora.', o: [
      `VPN=$(aws ec2 create-vpn-connection --type ipsec.1 --customer-gateway-id $CGW --transit-gateway-id $TGW --options '{"StaticRoutesOnly":true,"TunnelOptions":[{"TunnelInsideCidr":"169.254.10.0/30"},{"TunnelInsideCidr":"169.254.11.0/30"}]}' --query VpnConnection.VpnConnectionId --output text)`,
      `VPN=$(aws ec2 create-vpn-connection --type ipsec.1 --customer-gateway-id $CGW --transit-gateway-id $TGW --options '{"StaticRoutesOnly":false,"TunnelOptions":[{"TunnelInsideCidr":"169.254.10.0/30"},{"TunnelInsideCidr":"169.254.11.0/30"}]}' --query VpnConnection.VpnConnectionId --output text)`,
      `VPN=$(aws ec2 create-vpn-connection --type ipsec.1 --customer-gateway-id $CGW --vpn-gateway-id $TGW --options '{"StaticRoutesOnly":false,"TunnelOptions":[{"TunnelInsideCidr":"169.254.10.0/30"},{"TunnelInsideCidr":"169.254.11.0/30"}]}' --query VpnConnection.VpnConnectionId --output text)`], a: 1,
      out: `aws ec2 wait vpn-connection-available --vpn-connection-ids $VPN\naws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].Options.TunnelOptions[].[OutsideIpAddress,TunnelInsideCidr]' --output table\n------------------------------------\n|      DescribeVpnConnections      |\n+----------------+-----------------+\n|  15.188.84.17  |  169.254.10.0/30|\n|  35.181.12.203 |  169.254.11.0/30|\n+----------------+-----------------+`,
      w: '<code>StaticRoutesOnly:false</code> = BGP : les routes se propagent et la bascule entre tunnels est automatique. <code>--vpn-gateway-id</code> vise une passerelle privée virtuelle, attachée à <b>un seul</b> VPC : ici, c\'est le TGW. Dans la mission, chaque tunnel reçoit aussi sa <code>PreSharedKey</code>. La sortie donne les deux IP publiques à mettre en <code>tunnel destination</code>.' },
    { g: 'Retrouver l\'attachement que le TGW a créé pour ce VPN, pour l\'associer et le propager.', o: [
      `A_VPN=$(aws ec2 describe-transit-gateway-attachments --filters Name=resource-type,Values=vpn Name=resource-id,Values=$VPN --query 'TransitGatewayAttachments[0].TransitGatewayAttachmentId' --output text)`,
      `A_VPN=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $VPN --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)`,
      `A_VPN=$(aws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].VpnConnectionId' --output text)`], a: 0,
      out: `echo $A_VPN\ntgw-attach-0f61a2b3c4d5e6f70`,
      w: 'Un VPN posé sur un TGW crée <b>tout seul</b> son attachement (type <code>vpn</code>) : on le retrouve, on ne le crée pas. L\'identifiant du VPN (<code>vpn-…</code>) n\'est pas celui de l\'attachement (<code>tgw-attach-…</code>). Pour propager tous les VPC d\'un coup, la mission utilise une boucle shell : <code>for A in $(…); do aws ec2 enable-transit-gateway-route-table-propagation …; done</code>.' },
    { g: 'Sur rt-siege, l\'interface du tunnel 1 (AWS a pris 169.254.10.1, IP publique 15.188.84.17).', host: 'ios', o: [
      `interface Tunnel1\n ip address 169.254.10.2 255.255.255.252\n tunnel source GigabitEthernet0/0\n tunnel mode ipsec ipv4\n tunnel destination 169.254.10.1\n tunnel protection ipsec profile IPSEC-AWS`,
      `interface Tunnel1\n ip address 169.254.10.2 255.255.255.252\n tunnel source GigabitEthernet0/0\n tunnel mode ipsec ipv4\n tunnel destination 15.188.84.17\n tunnel protection ipsec profile IPSEC-AWS`,
      `interface Tunnel1\n ip address 169.254.10.1 255.255.255.252\n tunnel source GigabitEthernet0/0\n tunnel mode ipsec ipv4\n tunnel destination 15.188.84.17\n tunnel protection ipsec profile IPSEC-AWS`], a: 1,
      out: `do show interfaces Tunnel1 | include line protocol\nTunnel1 is up, line protocol is up`,
      w: 'Dans le /30 du tunnel, AWS prend le .1 et <b>toi le .2</b>. La <code>tunnel destination</code> est l\'IP <b>publique</b> du tunnel AWS : 169.254.10.1 n\'existe qu\'à l\'intérieur. Le profil IPsec, le keyring et la proposition IKEv2 sont ceux du cours VPN ; AWS en fournit un modèle par <code>aws ec2 get-vpn-connection-device-sample-configuration</code>.' },
    { g: 'Sur rt-siege, monter la session BGP du tunnel 1 avec le TGW.', host: 'ios', o: [
      `router bgp 65010\n neighbor 169.254.10.1 remote-as 65010\n address-family ipv4\n  neighbor 169.254.10.1 activate`,
      `router bgp 65010\n neighbor 15.188.84.17 remote-as 64512\n address-family ipv4\n  neighbor 15.188.84.17 activate`,
      `router bgp 65010\n neighbor 169.254.10.1 remote-as 64512\n address-family ipv4\n  neighbor 169.254.10.1 activate`], a: 2,
      out: `do show ip bgp summary | begin Neighbor\nNeighbor        V    AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd\n169.254.10.1    4 64512      12      10        9    0    0 00:01:41        3`,
      w: 'Le voisin est l\'adresse <b>interne</b> du tunnel (169.254.10.1), et son AS est celui du TGW, <b>64512</b>. Avec 65010, la session deviendrait de l\'iBGP et serait refusée (<code>peer in wrong AS</code>). La session BGP vit <i>dans</i> le tunnel : l\'IP publique n\'est pas un voisin. Même chose pour 169.254.11.1, puis <code>maximum-paths 2</code>.' },
  ] },
  dx: { intro: 'Les commandes de la mission 5 : le service <code>aws directconnect</code>, puis la sous-interface et la préférence BGP sur rt-siege.', rounds: [
    { g: 'Lire la connexion hébergée livrée par Ondalis : identifiant, partenaire, VLAN, débit, état.', o: [
      `aws ec2 describe-connections --query 'connections[0].[connectionId,partnerName,vlan,bandwidth,connectionState]' --output text`,
      `aws directconnect describe-connections --query 'connections[0].[connectionId,partnerName,vlan,bandwidth,connectionState]' --output text`,
      `aws directconnect describe-virtual-interfaces --query 'virtualInterfaces[0].[connectionId,vlan]' --output text`], a: 1,
      out: `dxcon-fgq3e2a1  Ondalis  310  1Gbps  available`,
      w: 'Direct Connect est un service à part : <code>aws directconnect …</code>, avec des champs en minuscules (<code>connections</code>, <code>connectionId</code>). <code>aws ec2</code> ne le connaît pas. Aucune interface virtuelle n\'existe encore : la liste serait vide.' },
    { g: 'Créer la passerelle Direct Connect dxgw-aurora.', o: [
      `DXGW=$(aws directconnect create-direct-connect-gateway --direct-connect-gateway-name dxgw-aurora --amazon-side-asn 64512 --query directConnectGateway.directConnectGatewayId --output text)`,
      `DXGW=$(aws directconnect create-direct-connect-gateway --direct-connect-gateway-name dxgw-aurora --amazon-side-asn 65010 --query directConnectGateway.directConnectGatewayId --output text)`,
      `DXGW=$(aws directconnect create-direct-connect-gateway --direct-connect-gateway-name dxgw-aurora --amazon-side-asn 64600 --query directConnectGateway.directConnectGatewayId --output text)`], a: 2,
      out: `echo $DXGW\n5f0a7c3e-2b14-4d8e-9a61-c0f2b7e3d491`,
      w: 'L\'ASN de la DXGW doit <b>différer</b> de celui du TGW associé (64512) : 64600 dans le plan d\'Aurora. 65010 est l\'AS de rt-siege, ton voisin BGP : impossible. L\'identifiant d\'une DXGW est un UUID, pas un <code>xxx-…</code>.' },
    { g: 'Créer l\'interface virtuelle de transit sur la connexion hébergée.', o: [
      `aws directconnect create-transit-virtual-interface --connection-id dxcon-fgq3e2a1 --new-transit-virtual-interface "virtualInterfaceName=tvif-aurora-siege,vlan=310,asn=65010,amazonAddress=169.254.100.1/30,customerAddress=169.254.100.2/30,addressFamily=ipv4,directConnectGatewayId=$DXGW"`,
      `aws directconnect create-transit-virtual-interface --connection-id dxcon-fgq3e2a1 --new-transit-virtual-interface "virtualInterfaceName=tvif-aurora-siege,vlan=100,asn=65010,amazonAddress=169.254.100.1/30,customerAddress=169.254.100.2/30,addressFamily=ipv4,directConnectGatewayId=$DXGW"`,
      `aws directconnect create-private-virtual-interface --connection-id dxcon-fgq3e2a1 --new-private-virtual-interface "virtualInterfaceName=tvif-aurora-siege,vlan=310,asn=65010,amazonAddress=169.254.100.1/30,customerAddress=169.254.100.2/30,addressFamily=ipv4,directConnectGatewayId=$DXGW"`], a: 0,
      out: `aws directconnect describe-virtual-interfaces --query 'virtualInterfaces[0].[virtualInterfaceType,vlan,virtualInterfaceState]' --output text\ntransit  310  pending`,
      w: 'Sur une connexion <b>hébergée</b>, le VLAN est imposé par le partenaire : 310, pas un autre. Pour joindre un TGW à travers la DXGW, il faut une VIF de <b>transit</b> ; une VIF privée mène à une passerelle privée virtuelle ou à une DXGW sans TGW. <code>asn</code> est celui du siège (65010). La mission ajoute <code>mtu=8500</code> (trames jumbo) et <code>authKey=…</code>, le mot de passe MD5 de la session BGP.' },
    { g: 'Sur rt-siege, la sous-interface qui porte la VIF (VLAN 310 sur Gi0/1).', host: 'ios', o: [
      `interface GigabitEthernet0/1.310\n encapsulation dot1Q 310\n ip address 169.254.100.2 255.255.255.252`,
      `interface GigabitEthernet0/1\n ip address 169.254.100.2 255.255.255.252`,
      `interface GigabitEthernet0/1.310\n encapsulation dot1Q 310\n ip address 169.254.100.1 255.255.255.252`], a: 0,
      out: `do show ip interface brief | include 0/1.310\nGigabitEthernet0/1.310 169.254.100.2   YES manual up                    up`,
      w: 'Une sous-interface 802.1Q par VLAN, comme un routeur « sur un bâton » du cours L2 : <code>encapsulation dot1Q 310</code>, sinon les trames partent sans étiquette et Ondalis les jette. Tu prends l\'adresse <code>customerAddress</code> (.2), AWS a l\'.1.' },
    { g: 'Que rt-siege préfère les routes reçues par Direct Connect à celles du VPN (mêmes préfixes).', host: 'ios', o: [
      `route-map DX-IN permit 10\n match ip address prefix-list AWS-DX\n set local-preference 50\nrouter bgp 65010\n address-family ipv4\n  neighbor 169.254.100.1 route-map DX-IN in`,
      `route-map DX-IN permit 10\n match ip address prefix-list AWS-DX\n set local-preference 200\nrouter bgp 65010\n address-family ipv4\n  neighbor 169.254.100.1 route-map DX-IN out`,
      `route-map DX-IN permit 10\n match ip address prefix-list AWS-DX\n set local-preference 200\nrouter bgp 65010\n address-family ipv4\n  neighbor 169.254.100.1 route-map DX-IN in`], a: 2,
      out: `do show ip bgp 10.20.0.0 | include localpref\n      Origin IGP, metric 0, localpref 200, valid, external, best\n      Origin IGP, metric 100, localpref 100, valid, external`,
      w: 'La local-preference agit sur ce que rt-siege <b>reçoit</b> : route-map en <b>entrée</b> (<code>in</code>), et plus haute gagne (200 contre 100 par défaut). En sortie, elle modifierait ce que tu annonces ; à 50, le VPN gagnerait. La liste <code>ip prefix-list AWS-DX</code> (10.20.0.0/16 et 10.30.0.0/16) et le <code>neighbor … password</code> sont ceux du cours BGP.' },
  ] },
  az: { intro: 'Les commandes Azure de la mission 6. Rappel : <code>-g</code> est le groupe de ressources, <code>-o tsv</code> la sortie brute.', rounds: [
    { g: 'Mettre dans <code>$RH</code> de quoi désigner le VNet du SIRH depuis un peering créé dans un autre groupe de ressources.', o: [
      `RH=$(az network vnet show -g rg-aurora-rh -n vnet-rh-frc --query name -o tsv)`,
      `RH=$(az network vnet show -g rg-aurora-rh -n vnet-rh-frc --query id -o json)`,
      `RH=$(az network vnet show -g rg-aurora-rh -n vnet-rh-frc --query id -o tsv)`], a: 2,
      out: `echo $RH\n/subscriptions/…/resourceGroups/rg-aurora-rh/providers/Microsoft.Network/virtualNetworks/vnet-rh-frc`,
      w: 'Un VNet d\'un autre groupe (ou d\'un autre abonnement) se désigne par son <b>identifiant de ressource complet</b>. Le nom seul serait cherché dans le groupe du peering. <code>-o json</code> garderait les guillemets dans la variable.' },
    { g: 'Créer le peering côté <b>hub</b>, qui prête sa passerelle VPN au SIRH.', o: [
      `az network vnet peering create -g rg-aurora-net -n peer-hub-to-rh --vnet-name vnet-hub-frc --remote-vnet $RH --allow-vnet-access true --allow-forwarded-traffic true --allow-gateway-transit true`,
      `az network vnet peering create -g rg-aurora-net -n peer-hub-to-rh --vnet-name vnet-hub-frc --remote-vnet $RH --allow-vnet-access true --allow-forwarded-traffic true --use-remote-gateways true`,
      `az network vnet peering create -g rg-aurora-net -n peer-hub-to-rh --vnet-name vnet-hub-frc --remote-vnet vnet-rh-frc --allow-vnet-access true --allow-forwarded-traffic true --allow-gateway-transit true`], a: 0,
      out: `az network vnet peering show -g rg-aurora-net --vnet-name vnet-hub-frc -n peer-hub-to-rh --query peeringState -o tsv\nInitiated`,
      w: 'Le hub <b>autorise</b> (<code>--allow-gateway-transit</code>), le spoke <b>utilise</b> (<code>--use-remote-gateways</code>) : le hub a sa propre passerelle, il ne peut pas utiliser celle d\'un autre. Le nom seul du VNet distant ne serait pas trouvé dans rg-aurora-net. L\'état reste <code>Initiated</code> tant que l\'autre côté n\'existe pas.' },
    { g: 'Créer le peering côté <b>SIRH</b>, qui passe par la passerelle du hub et accepte le trafic relayé par le pare-feu.', o: [
      `az network vnet peering create -g rg-aurora-rh -n peer-rh-to-hub --vnet-name vnet-rh-frc --remote-vnet $HUB --allow-vnet-access true --allow-gateway-transit true`,
      `az network vnet peering create -g rg-aurora-rh -n peer-rh-to-hub --vnet-name vnet-rh-frc --remote-vnet $HUB --allow-vnet-access true --allow-forwarded-traffic true --use-remote-gateways true`,
      `az network vnet peering create -g rg-aurora-rh -n peer-rh-to-hub --vnet-name vnet-rh-frc --remote-vnet $HUB --allow-vnet-access true --use-remote-gateways true`], a: 1,
      out: `az network vnet peering list -g rg-aurora-rh --vnet-name vnet-rh-frc --query '[].[name,peeringState,useRemoteGateways]' -o tsv\npeer-rh-to-hub  Connected  True`,
      w: 'Le spoke <b>utilise</b> la passerelle distante. Et le trafic du siège lui arrive <b>relayé</b> par afw-hub : sans <code>--allow-forwarded-traffic</code>, ce trafic qui ne vient pas du hub lui-même serait refusé à l\'entrée du SIRH. Les deux côtés créés, l\'état passe à <code>Connected</code>.' },
    { g: 'Créer la table de routage du SIRH, qui n\'injecte pas les routes BGP de la passerelle.', o: [
      `az network route-table create -g rg-aurora-rh -n rt-rh-app --disable-bgp-route-propagation true`,
      `az network route-table create -g rg-aurora-rh -n rt-rh-app`,
      `az network route-table create -g rg-aurora-net -n rt-gatewaysubnet --disable-bgp-route-propagation true`], a: 0,
      out: `az network route-table show -g rg-aurora-rh -n rt-rh-app --query disableBgpRoutePropagation -o tsv\ntrue`,
      w: 'Sans l\'option, la route 10.10.0.0/16 apprise de la passerelle reste plus précise que 10.0.0.0/8 vers le pare-feu, et le trafic le contourne. La couper sur la table du <b>GatewaySubnet</b> est interdit par Azure : la passerelle a besoin de ses routes.' },
    { g: 'Ajouter à rt-rh-app la route 10.0.0.0/8 vers le pare-feu afw-hub (10.60.0.4).', o: [
      `az network route-table route create -g rg-aurora-rh --route-table-name rt-rh-app -n prive-via-afw --address-prefix 10.0.0.0/8 --next-hop-type VirtualNetworkGateway`,
      `az network route-table route create -g rg-aurora-rh --route-table-name rt-rh-app -n prive-via-afw --address-prefix 10.0.0.0/8 --next-hop-type VirtualAppliance`,
      `az network route-table route create -g rg-aurora-rh --route-table-name rt-rh-app -n prive-via-afw --address-prefix 10.0.0.0/8 --next-hop-type VirtualAppliance --next-hop-ip-address 10.60.0.4`], a: 2,
      out: `{\n  "addressPrefix": "10.0.0.0/8",\n  "nextHopIpAddress": "10.60.0.4",\n  "nextHopType": "VirtualAppliance",\n  "provisioningState": "Succeeded"\n}`,
      w: 'Un pare-feu est une <b>appliance virtuelle</b> : type <code>VirtualAppliance</code> <b>et</b> son adresse (sans elle, Azure refuse la route). <code>VirtualNetworkGateway</code> enverrait directement à la passerelle VPN, sans inspection. Même commande pour 0.0.0.0/0, puis pour 10.61.0.0/16 dans la table du GatewaySubnet (le retour).' },
    { g: 'Appliquer rt-rh-app au sous-réseau snet-app du SIRH.', o: [
      `az network nic update -g rg-aurora-rh -n vm-rh-app01-nic --route-table rt-rh-app`,
      `az network vnet subnet update -g rg-aurora-rh --vnet-name vnet-rh-frc -n snet-app --route-table rt-rh-app`,
      `az network route-table update -g rg-aurora-rh -n rt-rh-app --subnet snet-app`], a: 1,
      out: `az network nic show-effective-route-table -g rg-aurora-rh -n vm-rh-app01-nic -o table | grep User\nUser     Active   0.0.0.0/0       VirtualAppliance  10.60.0.4\nUser     Active   10.0.0.0/8      VirtualAppliance  10.60.0.4`,
      w: 'Comme sur AWS, une table s\'applique à un <b>sous-réseau</b>, et l\'association se règle sur le sous-réseau (<code>vnet subnet update --route-table</code>). Une carte réseau n\'a pas de table propre ; la table ne choisit pas ses sous-réseaux. La table effective de la carte confirme le résultat.' },
  ] },
  dns: { intro: 'Les commandes de la mission 7 : <code>aws route53</code> pour la zone, <code>aws route53resolver</code> pour les points de terminaison et les règles.', rounds: [
    { g: 'Créer la zone <b>privée</b> aws.aurora-sport.fr, visible de la prod.', o: [
      `ZID=$(aws route53 create-hosted-zone --name aws.aurora-sport.fr --caller-reference phz-aws-aurora-2026-12 --query HostedZone.Id --output text)`,
      `ZID=$(aws route53 create-hosted-zone --name aws.aurora-sport.fr --caller-reference phz-aws-aurora-2026-12 --vpc VPCRegion=eu-west-3,VPCId=$PROD --hosted-zone-config PrivateZone=true --query HostedZone.Id --output text)`,
      `ZID=$(aws route53 create-hosted-zone --name aurora.local --caller-reference phz-aws-aurora-2026-12 --vpc VPCRegion=eu-west-3,VPCId=$PROD --hosted-zone-config PrivateZone=true --query HostedZone.Id --output text)`], a: 1,
      out: `echo $ZID\n/hostedzone/Z0812345ABCDEFGHIJKL`,
      w: 'Sans <code>--vpc</code>, Route 53 crée une zone <b>publique</b>, servie sur Internet. Une zone privée naît associée à un VPC. <code>aurora.local</code> est le domaine de l\'Active Directory du siège : le recréer dans AWS masquerait les vrais enregistrements. <code>--caller-reference</code> est une chaîne unique qui évite de créer deux fois la zone si la commande est rejouée.' },
    { g: 'Rendre la zone visible du VPC shared aussi (le point entrant y sera).', o: [
      `aws route53resolver associate-resolver-rule --resolver-rule-id $ZID --vpc-id $SHARED`,
      `aws route53 create-hosted-zone --name aws.aurora-sport.fr --caller-reference phz-shared --vpc VPCRegion=eu-west-3,VPCId=$SHARED --hosted-zone-config PrivateZone=true`,
      `aws route53 associate-vpc-with-hosted-zone --hosted-zone-id $ZID --vpc VPCRegion=eu-west-3,VPCId=$SHARED`], a: 2,
      out: `{\n    "ChangeInfo": { "Status": "PENDING", "Comment": "" }\n}`,
      w: 'Une zone privée s\'<b>associe</b> à autant de VPC que nécessaire. Une deuxième zone du même nom ferait deux copies à tenir à jour. Une règle de résolveur est un autre objet : elle transfère un domaine, elle ne publie pas une zone.' },
    { g: 'Publier billetterie.aws.aurora-sport.fr → 10.20.11.15.', o: [
      `aws route53 change-resource-record-sets --hosted-zone-id $ZID --change-batch '{"Changes":[{"Action":"UPSERT","ResourceRecordSet":{"Name":"billetterie.aws.aurora-sport.fr","Type":"A","TTL":300,"ResourceRecords":[{"Value":"10.20.11.15"}]}}]}'`,
      `aws route53 change-resource-record-sets --hosted-zone-id $ZID --change-batch '{"Changes":[{"Action":"UPSERT","ResourceRecordSet":{"Name":"billetterie.aws.aurora-sport.fr","Type":"CNAME","TTL":300,"ResourceRecords":[{"Value":"10.20.11.15"}]}}]}'`,
      `aws route53 change-resource-record-sets --hosted-zone-id $ZID --change-batch '{"Changes":[{"Action":"UPSERT","ResourceRecordSet":{"Name":"billetterie.aws.aurora-sport.fr","Type":"A","TTL":300,"ResourceRecords":[{"Value":"billet-app01"}]}}]}'`], a: 0,
      out: `{\n    "ChangeInfo": { "Status": "PENDING" }\n}`,
      w: 'Un nom vers une adresse IPv4 : enregistrement <b>A</b>. Un CNAME pointe vers un autre <b>nom</b>, jamais vers une adresse. Et la valeur d\'un A est une adresse, pas un nom d\'hôte. <code>UPSERT</code> crée ou remplace : la commande peut être rejouée sans erreur.' },
    { g: 'Créer le point de terminaison <b>entrant</b>, interrogé par les DNS du siège.', o: [
      `IN=$(aws route53resolver create-resolver-endpoint --creator-request-id rslvr-in-aurora-2026-12 --name inbound-siege --direction INBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.53 --query ResolverEndpoint.Id --output text)`,
      `IN=$(aws route53resolver create-resolver-endpoint --creator-request-id rslvr-in-aurora-2026-12 --name inbound-siege --direction INBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.53 SubnetId=$SB,Ip=10.30.2.53 --query ResolverEndpoint.Id --output text)`,
      `IN=$(aws route53resolver create-resolver-endpoint --creator-request-id rslvr-in-aurora-2026-12 --name inbound-siege --direction OUTBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.53 SubnetId=$SB,Ip=10.30.2.53 --query ResolverEndpoint.Id --output text)`], a: 1,
      out: `aws route53resolver list-resolver-endpoints --query 'ResolverEndpoints[].[Name,Direction,Status,IpAddressCount]' --output table\n|  inbound-siege |  INBOUND  |  OPERATIONAL |  2  |`,
      w: 'Un point de terminaison exige <b>au moins deux adresses</b>, idéalement dans deux AZ. Le sens se lit depuis le VPC : <code>INBOUND</code> reçoit les requêtes qui viennent du siège. Le groupe <code>$SG</code> autorise le port 53 en UDP <b>et</b> en TCP depuis 10.10.0.0/16 (commandes déjà vues au cours AWS).' },
    { g: 'Faire résoudre aurora.local par les contrôleurs de domaine du siège.', o: [
      `RULE=$(aws route53resolver create-resolver-rule --creator-request-id fwd-aurora-local-2026-12 --name fwd-aurora-local --rule-type FORWARD --domain-name aurora.local --resolver-endpoint-id $IN --target-ips "Ip=10.10.1.10,Port=53" "Ip=10.10.1.11,Port=53" --query ResolverRule.Id --output text)`,
      `RULE=$(aws route53resolver create-resolver-rule --creator-request-id fwd-aurora-local-2026-12 --name fwd-aurora-local --rule-type SYSTEM --domain-name aurora.local --resolver-endpoint-id $OUT --query ResolverRule.Id --output text)`,
      `RULE=$(aws route53resolver create-resolver-rule --creator-request-id fwd-aurora-local-2026-12 --name fwd-aurora-local --rule-type FORWARD --domain-name aurora.local --resolver-endpoint-id $OUT --target-ips "Ip=10.10.1.10,Port=53" "Ip=10.10.1.11,Port=53" --query ResolverRule.Id --output text)`], a: 2,
      out: `echo $RULE\nrslvr-rr-3c5f8e1a9b2d4c60a`,
      w: 'Une règle <code>FORWARD</code> envoie le domaine vers des cibles, et le trafic part du point de terminaison <b>sortant</b> ($OUT). Le point entrant ne sait pas émettre. Une règle <code>SYSTEM</code> fait l\'inverse : elle force la résolution par le résolveur d\'AWS.' },
    { g: 'Appliquer la règle à la prod, puis le prouver depuis la prod elle-même.', o: [
      `aws route53resolver associate-resolver-rule --resolver-rule-id $RULE --vpc-id $PROD\ndig +short srv-ad01.aurora.local`,
      `aws route53resolver associate-resolver-rule --resolver-rule-id $RULE --vpc-id $PROD\nssh ec2-user@10.20.11.15 'dig +short srv-ad01.aurora.local'`,
      `aws route53 associate-vpc-with-hosted-zone --hosted-zone-id $RULE --vpc VPCRegion=eu-west-3,VPCId=$PROD\nssh ec2-user@10.20.11.15 'dig +short srv-ad01.aurora.local'`], a: 1,
      out: `10.10.1.10`,
      w: 'Une règle ne s\'applique qu\'aux VPC <b>associés</b>. La preuve doit venir de la prod : <code>dig</code> sur adm-ql01 interroge le DNS du siège, qui connaît déjà aurora.local, et ne prouve rien. <code>ssh</code> lance la commande sur billet-app01, qui interroge le résolveur de son VPC.' },
  ] },
  boss: { intro: 'La boîte à outils du dépannage, sur des exemples <b>différents</b> de ceux de la mission finale : à toi de retrouver où s\'en servir.', rounds: [
    { g: 'Lire l\'état de chacun des deux tunnels d\'une connexion VPN AWS.', o: [
      `aws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].VgwTelemetry[].[OutsideIpAddress,Status,StatusMessage]' --output table`,
      `aws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].State' --output text`,
      `aws ec2 describe-customer-gateways --query 'CustomerGateways[].State' --output text`], a: 0,
      out: `|  15.188.84.17  |  UP    |  3 BGP ROUTES |\n|  35.181.12.203 |  DOWN  |  IPSEC IS UP  |`,
      w: 'La <b>télémétrie</b> (<code>VgwTelemetry</code>) donne l\'état de <b>chaque</b> tunnel. L\'état de la connexion reste <code>available</code> même avec un tunnel tombé, et la customer gateway ne dit rien des tunnels. Ici, le tunnel 2 a IPsec mais pas BGP.' },
    { g: 'Dans la table tgw-rt-dev, une route statique 10.99.0.0/16 en blackhole, oubliée après un test, doit disparaître.', o: [
      `aws ec2 delete-route --route-table-id $RT_DEV --destination-cidr-block 10.99.0.0/16`,
      `aws ec2 disable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_DEV --transit-gateway-attachment-id $A_DEV`,
      `aws ec2 delete-transit-gateway-route --transit-gateway-route-table-id $RT_DEV --destination-cidr-block 10.99.0.0/16`], a: 2,
      out: `aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_DEV --filters Name=state,Values=blackhole --query 'Routes[]'\n[]`,
      w: 'Les routes d\'un TGW ont leurs commandes : <code>delete-transit-gateway-route</code>. <code>delete-route</code> ne vise que les tables de VPC. Couper une propagation retirerait des routes <b>propagées</b>, pas une statique. Pour les repérer : <code>search-transit-gateway-routes … --filters Name=state,Values=active,blackhole</code>.' },
    { g: 'Remplacer, sur une association DXGW–TGW, le préfixe autorisé 10.40.0.0/15 par 10.40.0.0/16.', o: [
      `aws directconnect update-direct-connect-gateway-association --association-id $ASSOC --remove-allowed-prefixes-to-direct-connect-gateway cidr=10.40.0.0/15`,
      `aws directconnect update-direct-connect-gateway-association --association-id $ASSOC --add-allowed-prefixes-to-direct-connect-gateway cidr=10.40.0.0/16 --remove-allowed-prefixes-to-direct-connect-gateway cidr=10.40.0.0/15`,
      `aws directconnect create-direct-connect-gateway-association --direct-connect-gateway-id $DXGW --gateway-id $TGW --add-allowed-prefixes-to-direct-connect-gateway cidr=10.40.0.0/16`], a: 1,
      out: `aws directconnect describe-direct-connect-gateway-associations --direct-connect-gateway-id $DXGW --query 'directConnectGatewayAssociations[0].allowedPrefixesToDirectConnectGateway'\n[ { "cidr": "10.40.0.0/16" } ]`,
      w: 'Une association existante se <b>met à jour</b> : ajout et retrait dans le même appel, sans fenêtre où rien n\'est annoncé. Retirer seulement laisserait la liste vide. Recréer l\'association échoue : elle existe déjà. <code>$ASSOC</code> se lit dans <code>describe-direct-connect-gateway-associations</code> (champ <code>associationId</code>).' },
    { g: 'Un peering de spoke Azure existe mais n\'utilise pas la passerelle du hub. Le corriger sans le recréer.', o: [
      `az network vnet peering update -g rg-spoke --vnet-name vnet-spoke -n peer-spoke-to-hub --set useRemoteGateways=true`,
      `az network vnet peering create -g rg-spoke --vnet-name vnet-spoke -n peer-spoke-to-hub --remote-vnet $HUB --use-remote-gateways true`,
      `az network vnet peering update -g rg-hub --vnet-name vnet-hub -n peer-hub-to-spoke --set useRemoteGateways=true`], a: 0,
      out: `az network vnet peering show -g rg-spoke --vnet-name vnet-spoke -n peer-spoke-to-hub --query '{etat:peeringState,passerelle:useRemoteGateways}'\n{ "etat": "Connected", "passerelle": true }`,
      w: '<code>update … --set propriété=valeur</code> modifie une ressource existante ; <code>create</code> échouerait sur un nom déjà pris. Côté hub, <code>useRemoteGateways</code> n\'a pas de sens : il a sa propre passerelle.' },
    { g: 'Voir à quels VPC chaque règle de résolveur est associée.', o: [
      `aws route53resolver list-resolver-rules --query 'ResolverRules[].[Name,DomainName]' --output table`,
      `aws route53resolver list-resolver-endpoints --query 'ResolverEndpoints[].[Name,Direction]' --output table`,
      `aws route53resolver list-resolver-rule-associations --query 'ResolverRuleAssociations[].[Name,VPCId,Status]' --output table`], a: 2,
      out: `|  fwd-aurora-local-shared |  vpc-0c41d8e93a2b6f701 |  COMPLETE |`,
      w: 'Les règles et leurs <b>associations</b> sont deux listes distinctes : une règle peut exister sans être appliquée nulle part. Les points de terminaison ne disent rien des associations. Pour retrouver l\'identifiant d\'une règle par son nom : <code>list-resolver-rules --query "ResolverRules[?Name==\'…\'].Id"</code>.' },
    { g: 'Sur un routeur, le journal affiche <code>%BGP-3-NOTIFICATION: sent to neighbor 192.0.2.9 passive 2/2 (peer in wrong AS)</code>. Le voisin est dans l\'AS 64999.', host: 'ios', o: [
      `do clear ip bgp 192.0.2.9`,
      `router bgp 65010\n neighbor 192.0.2.9 remote-as 64999`,
      `router bgp 64999\n neighbor 192.0.2.9 remote-as 65010`], a: 1,
      out: `do show ip bgp summary | include 192.0.2.9\n192.0.2.9       4 64999       8       7       12    0    0 00:00:21        4`,
      w: '<code>peer in wrong AS</code> : le <code>remote-as</code> configuré ne correspond pas à l\'AS que le voisin annonce. On corrige le <code>remote-as</code> dans <b>son propre</b> processus BGP (65010). Réinitialiser la session ne change rien à l\'erreur ; un second <code>router bgp</code> avec un autre numéro est refusé par IOS. On le trouve avec <code>show logging | include BGP</code>.' },
  ] },
};
W.cnCli = (el, o = {}, solve = () => {}) => {
  const set = CLI[o.set] || CLI.vpc;
  K.rounds(el, set.rounds, (b, r, done) => {
    const pr = r.host === 'ios' ? IOS : SH;
    b.innerHTML = `<div class="cn-g"><p class="cn-g-q"><b>Objectif :</b> ${r.g}</p><div class="cn-g-cmds">${r.o.map((c, j) => `<button type="button" class="cn-g-cmd" data-j="${j}"><code>${esc(c)}</code></button>`).join('')}</div><pre class="cn-g-term" hidden></pre></div>`;
    b.addEventListener('click', e => {
      const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j;
      b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); });
      // Shell : une invite par commande. IOS : une invite pour le bloc de configuration. Dans la sortie, seules les lignes de commande de vérification ont une invite.
      const P = `<span class="p">${esc(pr)}</span>`;
      const cmd = r.host === 'ios' ? P + esc(r.o[r.a]) : r.o[r.a].split('\n').map(l => P + esc(l)).join('\n');
      const out = r.out.split('\n').map(l => (/^(echo |aws |az |do |dig |ssh )/.test(l) ? P : '') + esc(l)).join('\n');
      const term = $(b, '.cn-g-term'); term.innerHTML = cmd + '\n' + out; term.hidden = false;
      done(j === r.a, r.w);
    });
  }, solve, o.intro || set.intro);
};
})(typeof window !== 'undefined' ? window : globalThis);
