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
    const verdict = c => { const p = CN.pc(c); const clash = ex.filter(([, e]) => CN.ovl(e, c)); const size = Math.pow(2, 32 - p.len); const aws = p.len >= 16 && p.len <= 28; if (clash.length) return [false, `${c} chevauche ${clash.map(x => x[0] + ' (' + x[1] + ')').join(', ')} : impossible à router proprement ou à appairer.`]; if (!aws) return [false, `${c} est hors des tailles admises pour un VPC ou un sous-réseau AWS (de /16 à /28).`]; if (size < r.min) return [false, `${c} ne donne que ${size.toLocaleString('fr-FR')} adresses : trop petit pour le besoin.`]; if (!CN.inC(p.n, '10.0.0.0/8') && !CN.inC(p.n, '172.16.0.0/12') && !CN.inC(p.n, '192.168.0.0/16')) return [false, `${c} n'est pas dans une plage RFC 1918 : à éviter pour un réseau privé d'entreprise.`]; return [true, `${c} ne chevauche aucune plage existante, reste dans le RFC 1918 et offre ${size.toLocaleString('fr-FR')} adresses.`]; };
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
  const trip = TRIPS[o.trip || 'dx']; let k = 0, errs = 0;
  const draw = () => {
    const s = trip.steps[k];
    const opts = K.shuffle([s[0]].concat(s[2]));
    $(el, '.cn-g-path').innerHTML = trip.steps.slice(0, k).map((x, i) => `<li class="done"><b>${i + 1}.</b> ${esc(x[0])}</li>`).join('') + `<li class="cur"><b>${k + 1}.</b> ?</li>`;
    $(el, '.cn-g-opts').innerHTML = opts.map(x => `<button type="button" class="cn-g-opt" data-v="${esc(x)}">${esc(x)}</button>`).join('');
  };
  el.innerHTML = `<div class="game cn-g"><p class="cn-g-q">${esc(o.intro || trip.t)}</p><ol class="cn-g-path" aria-live="polite"></ol><div class="cn-g-opts"></div><div class="gfb" aria-live="polite"></div></div>`;
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-v]'); if (!t || k >= trip.steps.length) return; const s = trip.steps[k];
    if (t.dataset.v === s[0]) { fb(el, true, `<b>Oui.</b> ${s[1]}`); k++; if (k === trip.steps.length) { $(el, '.cn-g-path').innerHTML = trip.steps.map((x, i) => `<li class="done"><b>${i + 1}.</b> ${esc(x[0])}</li>`).join(''); $(el, '.cn-g-opts').innerHTML = ''; fb(el, true, `<b>Chemin complet${errs ? ` (${errs} hésitation${errs > 1 ? 's' : ''})` : ''}.</b> ${s[1]} Retiens la méthode : à chaque saut, une seule table décide, celle de l'équipement où se trouve le paquet.`); solve(); } else draw(); }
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
})(typeof window !== 'undefined' ? window : globalThis);
