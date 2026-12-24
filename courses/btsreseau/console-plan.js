/* Uptime — cours « Le réseau, de zéro » : le schéma du réseau (partagé avec l'onglet Topologie) et la console « Plan » :
   câblage du coffret à manipuler, trajet animé des trames, table du switch. Tout lit et modifie l'état L de sim.js. */
(function (G) {
'use strict';
const X = G.RZ;
if (!X || !X.createLab) throw new Error('btsreseau : sim.js doit être chargé avant console-plan.js');
const esc = X.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const calme = () => { try { return G.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
X.calme = calme;

// ================================================================ pictogrammes (centrés sur 0,0)
const PICTO = {
  pc: '<rect x="-22" y="-17" width="44" height="28" rx="3"/><path d="M-9 17H9M0 11v6"/><path class="fin" d="M-15 -9h14M-15 -3h20"/>',
  caisse: '<path d="M-20 16h40v-10h-40zM-14 6v-20h22v20"/><path class="fin" d="M-9 -9h12M-9 -3h12M-6 11h12"/><circle class="plein" cx="15" cy="-8" r="2.5"/>',
  imprimante: '<rect x="-22" y="-6" width="44" height="18" rx="3"/><path d="M-13 -6v-11h26v11M-13 7h26v10h-26z"/><circle class="plein" cx="15" cy="0" r="2"/>',
  ecran: '<rect x="-24" y="-16" width="48" height="26" rx="2"/><path d="M-10 17l4-7M10 17l-4-7"/><path class="fin" d="M-6 -9l12 6-12 6z"/>',
  tel: '<rect x="-10" y="-19" width="20" height="38" rx="4"/><path class="fin" d="M-3 14h6"/>',
  switch: '<rect x="-34" y="-13" width="68" height="26" rx="4"/><path class="fin" d="M-22 -4h30l-5 -4M22 5h-30l5 4"/>',
  box: '<rect x="-26" y="-9" width="52" height="22" rx="5"/><path d="M-16 -9v-10M16 -9v-10"/><circle class="plein" cx="-14" cy="2" r="2"/><circle class="plein" cx="-6" cy="2" r="2"/><path class="fin" d="M4 2h13"/>',
  routeur: '<circle r="19"/><path class="fin" d="M-11 -4h9l-3 -3M11 4h-9l3 3M4 -11v9l3 -3M-4 11v-9l-3 3"/>',
  parefeu: '<rect x="-20" y="-16" width="40" height="32" rx="2"/><path class="fin" d="M-20 -5h40M-20 6h40M-6 -16v11M8 -16v11M1 -5v11M-12 -5v11M-6 6v10M8 6v10"/>',
  serveur: '<rect x="-15" y="-19" width="30" height="12" rx="2"/><rect x="-15" y="-6" width="30" height="12" rx="2"/><rect x="-15" y="7" width="30" height="12" rx="2"/><circle class="plein" cx="-9" cy="-13" r="1.7"/><circle class="plein" cx="-9" cy="0" r="1.7"/><circle class="plein" cx="-9" cy="13" r="1.7"/>',
};
const TYPE = { 'PC-GERANTE': 'pc', 'CAISSE-01': 'caisse', 'IMP-BOUTIQUE': 'imprimante', 'ECRAN-PUB': 'ecran', 'TEL-LEA': 'tel', 'SW-BOUT': 'switch', 'BOX-BOUT': 'box', 'BOITIER-WIFI': 'box', FW01: 'parefeu', WEB01: 'serveur', 'WEB-TEXTILE': 'serveur', 'DNS-FAI': 'serveur' };
const picto = X.picto = (nom, x, y, cl = '') => `<g class="rz-pic ${cl}" transform="translate(${x} ${y})">${PICTO[TYPE[nom] || 'routeur']}</g>`;

// ================================================================ schéma logique
X.VUE = '0 0 960 390';
const POS = { 'PC-GERANTE': [80, 76], 'CAISSE-01': [80, 192], 'IMP-BOUTIQUE': [80, 308], 'SW-BOUT': [250, 192], 'ECRAN-PUB': [250, 318], 'BOITIER-WIFI': [250, 72], 'BOX-BOUT': [400, 192], 'TEL-LEA': [400, 76], 'FAI-1': [530, 192], 'DNS-FAI': [530, 318], 'FAI-2': [650, 192], FW01: [768, 100], WEB01: [886, 100], 'FAI-3': [700, 318], 'RTR-TEXTILE': [796, 318], 'WEB-TEXTILE': [896, 318] };
const PETIT = { 'FAI-1': 'Opérateur 1', 'FAI-2': 'Opérateur 1', 'FAI-3': 'Opérateur 2', 'RTR-TEXTILE': 'Routeur', 'WEB-TEXTILE': 'Textile Nord', 'DNS-FAI': 'Annuaire DNS', FW01: 'Pare-feu', WEB01: 'Site d\'Aurora' };
function liens(L) {
  const r = []; const vus = {};
  for (const d of Object.values(L.D)) { if (d.kind === 'passif' || !POS[d.nom]) continue; for (const p of d.ports) { const k = X.lien(L, d.nom, p); if (!k.d || !POS[k.d]) continue; const c = [d.nom, k.d].sort().join('|'); if (vus[c]) continue; vus[c] = 1; const f = k.cables.some(x => x.type === 'fibre'), w = k.cables.some(x => x.type === 'radio'); r.push({ c, a: d.nom, b: k.d, ok: k.ok, type: !k.ok ? 'down' : w ? 'idle' : f && !k.cables[0].loin ? 'ext' : 'full' }); } } return r;
}
X.schema = (L, o = {}) => {
  let s = `<g class="rz-zones"><rect x="8" y="8" width="452" height="374" rx="16"/><text x="24" y="30">La boutique : réseau local</text><rect class="net" x="472" y="8" width="480" height="374" rx="16"/><text x="488" y="30">Internet</text><rect class="dmz" x="712" y="36" width="228" height="130" rx="12"/><text x="724" y="54" class="pt">Siège d'Aurora, zone publique (DMZ)</text></g>`;
  for (const l of liens(L)) { const [x1, y1] = POS[l.a], [x2, y2] = POS[l.b]; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${l.type} ${o.chauds && o.chauds.has(l.c) ? 'rz-chaud' : ''}"/>`; }
  for (const d of Object.values(L.D)) {
    const P = POS[d.nom]; if (!P) continue; const [x, y] = P, t = (o.terminaux || []).includes(d.nom); const c = d.nic ? X.conf(d) : null, loin = PETIT[d.nom], up = !d.nic || X.lienDe(L, d.nom).ok;
    const ip = c ? (up ? c.ip || 'pas d\'adresse' : 'débranché') : d.nom === 'BOX-BOUT' || d.nom === 'BOITIER-WIFI' ? d.ifs.lan.ip : d.kind === 'switch' ? 'pas d\'adresse IP' : Object.values(d.ifs)[0].ip;
    s += `<g class="tnode rz-n ${o.sel === d.nom ? 'sel' : ''} ${t ? 'term' : ''} ${!d.on ? 'eteint' : ''} ${c && (!up || c.source === 'apipa' || !c.ip) ? 'souci' : ''}" ${t ? `data-r="${d.nom}" tabindex="0" role="button" aria-label="Terminal de ${d.nom}"` : ''}><circle cx="${x}" cy="${y}" r="33" class="rz-halo"/>${picto(d.nom, x, y)}<text x="${x}" y="${y + 40}" class="rz-nom">${esc(loin || d.nom)}</text><text x="${x}" y="${y + 54}" class="rz-ip">${esc(ip)}</text></g>`;
  }
  return s + (o.dessus || '');
};

// ================================================================ outils communs aux consoles
const K = X.kit = {};
K.poste = (L, id) => { const k = (L.ui.poste || {})[id]; return k && L.D[k] ? k : L.postes[0]; };
K.setPoste = (L, id, n) => { (L.ui.poste ||= {})[id] = n; };
// Quels postes l'apprenant peut-il utiliser ? Ceux de la mission.
K.choix = (L, id) => { const p = K.poste(L, id); return L.postes.length < 2 ? `<span class="rz-poste">Poste : <b>${p}</b></span>` : `<label class="rz-poste">Poste : <select data-poste>${L.postes.map(n => `<option ${n === p ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`; };
// Chaque console a sa propre route, préfixée par son nom : l'état L.ui.route est partagé par toutes les fenêtres
K.nav = (ctx, route, url) => { ctx.L.ui.route = route; ctx.setUrl(url); };
K.fait = (ctx, route) => { ctx.L.ui.route = route; ctx.changed(); };
K.monter = (el, classe) => { el.innerHTML = `<div class="rz-root ${classe}"></div>`; return el.firstChild; };

// ================================================================ câblage : la vue du coffret
const DEV = [['PC-GERANTE', 44], ['CAISSE-01', 148], ['IMP-BOUTIQUE', 252], ['ECRAN-PUB', 356], ['BOITIER-WIFI', 460]];
const posPort = (d, p) => {
  const i = DEV.findIndex(x => x[0] === d); if (i >= 0) return [204, DEV[i][1] + 42]; if (d === 'MUR') return [318, 74 + (+p.slice(1) - 1) * 84]; if (d === 'PANNEAU') return [510 + (+p - 1) * 72, 108];
  if (d === 'SW-BOUT') return [500 + (+p - 1) * 54, 292]; if (d === 'BOX-BOUT') return p === 'FIBRE' ? [838, 478] : p === 'WIFI' ? null : [532 + (+p.slice(3) - 1) * 62, 478]; if (d === 'FAI-1') return [942, 548]; return null;
};
const TEINTE = { cat5e: 'gris', cat6: 'bleu', fibre: 'jaune', rj11: 'rose' };
const nomPort = (d, p) => d === 'MUR' ? `prise murale ${p}` : d === 'PANNEAU' ? `port ${p} du panneau` : d === 'SW-BOUT' ? `port ${p} du switch` : d === 'BOX-BOUT' ? `port ${p} de la box` : d === 'FAI-1' ? 'réseau de l\'opérateur' : `carte réseau de ${d}`;
X.nomPort = nomPort;
function courbe(a, b, da, db) { const v = [[a, da], [b, db]].map(([p, d]) => /^(PANNEAU|SW-BOUT|BOX-BOUT|FAI-1)$/.test(d) ? [0, d === 'PANNEAU' ? 70 : d === 'SW-BOUT' ? (p === a && b[1] > a[1]) || (p === b && a[1] > b[1]) ? 70 : -70 : d === 'FAI-1' ? 0 : -60] : [d === 'MUR' ? -48 : 48, 0]); return `M${a[0]} ${a[1]} C${a[0] + v[0][0]} ${a[1] + v[0][1]} ${b[0] + v[1][0]} ${b[1] + v[1][1]} ${b[0]} ${b[1]}`; }
function boutLibre(L, c) { const o = c.a || c.b; if (!o) return null; const p = posPort(o.d, o.p); if (!p) return null; return /^(PANNEAU|SW-BOUT)$/.test(o.d) ? [p[0] + 16, p[1] + 66] : o.d === 'BOX-BOUT' ? [p[0] + 18, p[1] - 62] : o.d === 'MUR' ? [p[0] - 46, p[1] + 34] : [p[0] + 40, p[1] + 32]; }

// Ce câble fait-il partie d'une liaison complète entre deux appareils allumés ?
const etabli = (L, c) => Object.values(L.D).some(d => d.kind !== 'passif' && d.ports.some(p => { const l = X.lien(L, d.nom, p); return l.ok && l.cables.includes(c); }));
const COURT = { 'PC-GERANTE': 'Poste de Marie', 'ECRAN-PUB': 'Écran vitrine', 'BOITIER-WIFI': 'Boîtier inconnu' };
function vueCablage(L) {
  const main = L.ui.main, sel = L.ui.cable; let s = `<rect class="piece" x="8" y="8" width="296" height="566" rx="14"/><text class="tz" x="24" y="30">La boutique</text><rect class="mur" x="304" y="8" width="28" height="566"/><text class="tz mu" transform="translate(323 566) rotate(-90)">MUR</text><rect class="coffret" x="452" y="8" width="500" height="566" rx="14"/><text class="tz" x="468" y="30">Le coffret réseau (arrière-boutique)</text>`;
  for (let i = 0; i < 6; i++) { const y = 74 + i * 84, x = 510 + i * 72; s += `<path class="gaine" d="M334 ${y}H${366 + i * 11}V${40 + i * 3}H${x}V96"/>`; }
  s += `<rect class="app" x="474" y="66" width="456" height="66" rx="6"/><text class="ta" x="486" y="82">Panneau de brassage</text><rect class="app" x="474" y="246" width="456" height="70" rx="6"/><text class="ta fin" x="918" y="263">SW-BOUT · switch 8 ports</text><rect class="app box" x="474" y="424" width="456" height="78" rx="10"/><text class="ta mil" x="702" y="443">BOX-BOUT · box opérateur</text><text class="tp" x="838" y="446">fibre</text><text class="tp" x="872" y="566">vers la rue</text>`;
  for (const [d, y] of DEV) if (L.D[d]) { const D = L.D[d], on = D.on, up = X.lien(L, d, D.ports[0]).ok; s += `<g class="dev ${L.ui.etiq === d ? 'sel' : ''} ${on ? '' : 'off'}" data-dev="${d}" role="button" tabindex="0" aria-label="${esc(D.label)} ${d}"><rect x="22" y="${y}" width="182" height="84" rx="10"/>${picto(d, 54, y + 42)}<text x="86" y="${y + 36}" class="td">${d}</text><text x="86" y="${y + 53}" class="ts">${COURT[d] || esc(D.label)}</text><circle class="led ${up ? 'on' : ''}" cx="194" cy="${y + 20}" r="4.5"/></g>`; }
  const port = (d, p, t, ox = 0, oy = 0) => { const [x, y] = posPort(d, p), c = X.cableA(L, d, p), up = /^(SW-BOUT|BOX-BOUT)$/.test(d) && X.lien(L, d, p).ok, f = p === 'FIBRE'; return `<g class="port ${c ? 'pris' : 'libre'} ${main && !c ? 'cible' : ''} ${f ? 'fib' : ''}" data-port="${d}/${p}" role="button" tabindex="0" aria-label="${esc(nomPort(d, p))}, ${c ? 'occupé' : 'libre'}"><rect class="zone" x="${x - 21}" y="${y - 21}" width="42" height="42"/><rect class="trou" x="${x - 11}" y="${y - 10}" width="22" height="20" rx="3"/><path class="ergot" d="M${x - 5} ${y + 10}v3h10v-3"/>${/^(SW-BOUT|BOX-BOUT)$/.test(d) ? `<circle class="led ${up ? 'on' : ''}" cx="${x + 8}" cy="${y - 17}" r="3.6"/>` : ''}<text class="np" x="${x + ox}" y="${y + oy}">${t}</text></g>`; };
  for (let i = 1; i <= 6; i++) s += port('MUR', 'P' + i, 'P' + i, 0, -16) + port('PANNEAU', String(i), i, -18, 5); for (let i = 1; i <= 8; i++) s += port('SW-BOUT', String(i), i, -9, -14); for (let i = 1; i <= 4; i++) s += port('BOX-BOUT', 'LAN' + i, 'LAN' + i, -12, -14); s += port('BOX-BOUT', 'FIBRE', '', 0, 0);
  for (const [d] of DEV) if (L.D[d]) s += port(d, L.D[d].ports[0], '', 0, 0);
  for (const c of L.C) {
    if (c.type === 'radio' || c.loin || (!c.a && !c.b)) continue; const lib = !c.a || !c.b, o = c.a || c.b, p1 = posPort(o.d, o.p); if (!p1) continue; const p2 = lib ? boutLibre(L, c) : posPort(c.b.d, c.b.p); if (!p2) continue;
    const d = lib ? `M${p1[0]} ${p1[1]} Q${(p1[0] + p2[0]) / 2} ${p2[1] + 14} ${p2[0]} ${p2[1]}` : courbe(p1, p2, c.a.d, c.b.d), t = TEINTE[c.type], cl = `${t} ${sel === c.id ? 'sel' : ''}`;
    s += `<g class="cable ${cl}" data-cable="${c.id}" role="button" tabindex="0" aria-label="${esc(X.CABLES[c.type].nom)}"><path class="prise-c" d="${d}"/><path class="bord" d="${d}"/><path class="gain" d="${d}"/></g><rect class="fiche ${t}" x="${p1[0] - 7}" y="${p1[1] - 6}" width="14" height="13" rx="2"/>`;
    if (lib) { const b = c.a ? 'b' : 'a', m = main && main.id === c.id; s += `<g class="bout ${m ? 'main' : ''}" data-bout="${c.id}/${b}" role="button" tabindex="0" aria-label="Bout de câble libre"><circle cx="${p2[0]}" cy="${p2[1]}" r="19"/><rect class="fiche ${t}" x="${p2[0] - 8}" y="${p2[1] - 7}" width="16" height="15" rx="2"/></g>`; } else s += `<rect class="fiche ${t}" x="${p2[0] - 7}" y="${p2[1] - 6}" width="14" height="13" rx="2"/>`;
  }
  return `<svg viewBox="0 0 960 582" class="rz-cab" role="group" aria-label="Câblage de la boutique">${s}</svg>`;
}
function panneauCable(L) {
  const m = L.ui.main, c = L.C.find(x => x.id === L.ui.cable), e = L.ui.etiq && L.D[L.ui.etiq]; let h = '';
  if (m) h += `<div class="enmain"><b>Tu tiens un bout de câble.</b><p>Clique sur un port libre : ils sont entourés.</p><button type="button" class="b" data-do="poser">Le poser</button></div>`;
  if (c) { const T = L.ui.test && L.ui.test.id === c.id ? L.ui.test : null, bt = b => { const o = c[b]; return `<li><span>${o ? esc(nomPort(o.d, o.p)) : 'bout libre'}</span>${o && !c.loin && o.d !== 'FAI-1' ? `<button type="button" class="b" data-do="debrancher" data-b="${b}">Débrancher</button>` : ''}</li>`; };
    h += `<h4>Ce câble</h4><p>${esc(X.CABLES[c.type].nom)}</p><ul class="bouts">${bt('a')}${bt('b')}</ul><div class="act"><button type="button" class="b" data-do="tester">Tester le câble</button>${!c.a && !c.b ? '<button type="button" class="b" data-do="jeter">Mettre au rebut</button>' : ''}</div>${T ? `<div class="testeur ${T.bon && T.fils.every(Boolean) ? 'ok' : 'ko'}" role="status"><div class="diodes">${T.fils.map((v, i) => `<span class="${v ? 'on' : ''}"><i></i>${i + 1}</span>`).join('')}</div><p>${!T.bon ? 'Les fils 3 et 6 ne passent pas : ce câble est coupé à l\'intérieur. Il faut le remplacer.' : T.fils.length === 8 && !T.fils.every(Boolean) ? 'Quatre fils seulement : c\'est un cordon de téléphone.' : T.fils.length === 2 ? 'La lumière passe dans les deux brins : la fibre est bonne.' : 'Les huit fils passent : ce câble est bon.'}</p></div>` : ''}`; }
  if (e) h += `<h4>Étiquette</h4><dl><dt>Nom</dt><dd>${e.nom}</dd><dt>Appareil</dt><dd>${esc(e.label)}</dd><dt>Adresse MAC</dt><dd><code>${(e.nic ? e.nic.mac : e.ifs.lan.mac).toUpperCase()}</code></dd></dl><button type="button" class="b" data-do="courant">${e.on ? 'Éteindre' : 'Allumer'}</button>`;
  if (!h) h = '<p class="mu">Clique sur un câble, un port ou un appareil. Pour débrancher, choisis d\'abord le câble.</p>'; const libres = L.C.filter(x => !x.a && !x.b);
  return `${h}<h4>Boîte à câbles</h4><div class="stock"><button type="button" class="b" data-neuf="cat6"><i class="bleu"></i>Cordon RJ45, catégorie 6</button><button type="button" class="b" data-neuf="rj11"><i class="rose"></i>Cordon de téléphone RJ11</button><button type="button" class="b" data-neuf="fibre"><i class="jaune"></i>Cordon de fibre optique</button></div>${libres.length ? `<h4>Posés sur le comptoir</h4><div class="stock">${libres.map(x => `<button type="button" class="b" data-libre="${x.id}"><i class="${TEINTE[x.type]}"></i>${esc(X.CABLES[x.type].nom)}${x.bon ? '' : ' (celui du coffret)'}</button>`).join('')}</div>` : ''}<p class="mu">Voyant vert : le lien est établi. Voyant éteint : aucun signal.</p>`;
}

// ================================================================ trajet : l'animation rejoue les trames que la dernière commande a vraiment envoyées
const FAMI = { arp: 'ARP', icmp: 'Ping', dhcp: 'DHCP', dns: 'DNS', http: 'HTTP', https: 'HTTPS', tcp: 'TCP', ip: 'IP' };
const DEMOS = [['ping', 'Ping vers', [['192.168.1.1', 'la box'], ['192.168.1.20', 'l\'imprimante'], ['192.168.1.77', '192.168.1.77'], ['www.aurora-sport.fr', 'www.aurora-sport.fr'], ['commande.textile-nord.example', 'Textile Nord']]], ['dhcp', 'Redemander une adresse', []], ['web', 'Ouvrir la page', [['http://horaires.aurora-sport.fr', 'horaires.aurora-sport.fr'], ['https://www.aurora-sport.fr', 'www.aurora-sport.fr']]]];
const groupes = tr => { const G2 = []; const i = {}; for (const p of (tr && tr.pas) || []) { if (i[p.v] == null) { i[p.v] = G2.length; G2.push([]); } G2[i[p.v]].push(p); } return G2; };
X.groupes = groupes;
function lancerDemo(L, poste, quoi, cible) {
  const d = L.D[poste]; if (quoi === 'ping') { X.suivre(L, `ping ${cible}, depuis ${poste}`); const r = X.resoudre(L, poste, cible); if (!r.ip) { X.ev(L, 'ping', { d: poste, cible, ok: false, etat: 'nom' }); return `Le nom ${cible} n'a pas été trouvé.`; } const p = X.ping(L, poste, r.ip); X.ev(L, 'ping', { d: poste, cible, ip: r.ip, ok: p.etat === 'reponse', etat: p.etat }); return p.etat === 'reponse' ? `Réponse reçue en ${Math.max(1, Math.round(p.ms))} ms.` : 'Aucune réponse de la destination.'; }
  if (quoi === 'dhcp') { X.suivre(L, `demande d'adresse de ${poste}`); if (d.nic.mode !== 'dhcp') return 'Cette carte est réglée à la main : elle ne demande rien.'; X.rendre(L, d); const r = X.bail(L, d, { complet: true }); return r.ok ? `Adresse obtenue : ${r.bail.ip}.` : 'Personne n\'a répondu.'; }
  X.suivre(L, `ouverture de ${cible}, depuis ${poste}`); const r = X.visiter(L, poste, cible); return r.err ? 'La page n\'a pas pu s\'ouvrir.' : `Page reçue, code ${r.code}.`;
}
X.lancerDemo = lancerDemo;

function monterPlan(el, ctx) {
  const L = ctx.L, R = K.monter(el, 'rz-plan'); let k = -1, brin = 0, anim = 0, joue = false, sig = L.tr; const TOUTES = [['cable', 'Câblage', 'cablage'], ['trajet', 'Trajet des trames', 'trajet'], ['table', 'Table du switch', 'table-du-switch'], ['catalogue', 'Câbles et connecteurs', 'connecteurs'], ['zones', 'Périmètres', 'perimetres']], VUES = TOUTES.filter(v => ((L.libre && L.spec.vuesLibres) || (L.spec && L.spec.vues) || ['cable', 'trajet', 'table']).includes(v[0]));
  if (!VUES.some(v => v[0] === L.ui.plan)) L.ui.plan = VUES[0][0];
  const url = () => K.nav(ctx, 'plan:' + L.ui.plan, `https://plan.boutique.aurora-sport.fr/${VUES.find(v => v[0] === L.ui.plan)[2]}`), fait = () => K.fait(ctx, 'plan:' + L.ui.plan);
  const G2 = () => groupes(L.tr);
  function dessiner() {
    const v = L.ui.plan; let c = ''; stop();
    if (v === 'cable') c = `<div class="deux"><div class="toile">${vueCablage(L)}</div><aside>${panneauCable(L)}</aside></div>`;
    else if (v === 'trajet') { const d = L.ui.demo ||= { q: 'ping', c: '192.168.1.1' }, D = DEMOS.find(x => x[0] === d.q); c = `<div class="barre"><label>Depuis <select data-dp="p">${['PC-GERANTE', 'CAISSE-01'].map(n => `<option ${n === (d.p || L.postes[0]) ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Action <select data-dp="q">${DEMOS.map(x => `<option value="${x[0]}" ${x[0] === d.q ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>${D[2].length ? `<label>Cible <select data-dp="c">${D[2].map(x => `<option value="${x[0]}" ${x[0] === d.c ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label>` : ''}<button type="button" class="b pri" data-do="envoyer">Envoyer</button></div><div class="deux"><div class="toile"><svg viewBox="${X.VUE}" class="tsvg rz-traj" role="img" aria-label="Schéma animé"></svg></div><aside class="pas"></aside></div>`; } else c = v === 'table' ? tableSwitch(L) : v === 'zones' ? X.vuePerimetres(L) : X.vueCatalogue(L);
    R.innerHTML = `<nav class="rz-onglets" role="tablist">${VUES.map(x => `<button type="button" role="tab" aria-selected="${x[0] === v}" data-v="${x[0]}">${x[1]}</button>`).join('')}</nav><div class="corps">${c}</div>`; if (v === 'trajet') { k = -1; dessinerTraj(); }
  }
  function dessinerTraj(points = '') {
    const g = G2(), svg = R.querySelector('.rz-traj'), a = R.querySelector('.pas'); if (!svg) return; const ch = new Set((g[k] || []).map(p => [p.a, p.b].sort().join('|'))); svg.innerHTML = X.schema(L, { chauds: ch, dessus: points }); if (points) return; const y = a.scrollTop;
    a.innerHTML = g.length ? `<h4>${esc(L.tr.titre)}</h4>${L.ui.bilan ? `<p class="bilan" role="status">${esc(L.ui.bilan)}</p>` : ''}<div class="act"><button type="button" class="b" data-do="avant" ${k <= 0 ? 'disabled' : ''}>Étape précédente</button><button type="button" class="b pri" data-do="apres" ${k >= g.length - 1 ? 'disabled' : ''}>Étape suivante</button><button type="button" class="b" data-do="jouer">${joue ? 'Pause' : 'Tout jouer'}</button></div><ol>${g.map((x, i) => `<li class="${i === k ? 'on' : ''} ${i < k ? 'vu' : ''}"><button type="button" data-k="${i}"><i class="f-${x[0].k}">${FAMI[x[0].k]}</i><span><b>${x[0].a} → ${x.length > 1 ? 'tous les autres ports' : x[0].b}</b>${esc(x[0].txt)}</span></button></li>`).join('')}</ol>` : '<p class="mu">Choisis une action, puis « Envoyer ». Ou tape une commande dans le terminal : son trajet s\'affichera ici.</p>'; const on = a.querySelector('.on'); a.scrollTop = on ? Math.max(0, on.offsetTop - a.offsetTop - 90) : y;
  }
  function stop() { joue = false; brin++; if (anim) cancelAnimationFrame(anim); anim = 0; }
  function etape(i, fin) {
    const g = G2(); if (!g[i]) return; const moi = ++brin; k = i; dessinerTraj(); if (i === g.length - 1) { X.ev(L, 'trajet-vu', { titre: L.tr.titre }); fait(); } if (calme()) { fin && fin(); return; } const t0 = performance.now(), D = 620;
    const pas = t => { if (moi !== brin || !R.isConnected) return; const q = Math.min(1, (t - t0) / D), e = q < 0.5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; dessinerTraj(g[i].map(p => { const A = POS[p.a], B = POS[p.b]; if (!A || !B) return ''; const x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e; return `<g class="rz-pt f-${p.k}" transform="translate(${x} ${y})"><rect x="-15" y="-10" width="30" height="20" rx="3"/><path d="M-15 -9L0 3 15 -9"/></g>`; }).join('')); if (q < 1) anim = requestAnimationFrame(pas); else { dessinerTraj(' '); fin && fin(); } }; anim = requestAnimationFrame(pas);
  }
  const jouer = () => { const g = G2(); if (k >= g.length - 1) k = -1; joue = true; const suite = () => { if (!joue || !R.isConnected) return; if (k < g.length - 1) { etape(k + 1, () => setTimeout(suite, calme() ? 0 : 260)); } else { joue = false; dessinerTraj(); } }; suite(); };
  const faire = (r, ok) => { if (r && r.err) ctx.toast(esc(r.err)); else if (ok) ctx.toast(ok); };
  const redessiner = e => { const t = e.target.closest('input,select,button'), q = t && [...t.attributes].find(a => /^data-/.test(a.name)), y = R.querySelector('.corps').scrollTop; dessiner(); fait(); R.querySelector('.corps').scrollTop = y; const f = q && R.querySelector(`[${q.name}="${q.value}"]`); if (f) f.focus({ preventScroll: true }); };
  function clic(e) {
    if (X.geste(L, e)) { redessiner(e); return; }
    const t = e.target.closest('[data-v],[data-do],[data-neuf],[data-libre],[data-bout],[data-port],[data-cable],[data-dev],[data-k]'); if (!t) return; const d = t.dataset, u = L.ui;
    if (d.v) { u.plan = d.v; X.ev(L, 'plan-vue', { v: d.v }); url(); } else if (d.k) { joue = false; etape(+d.k); return; } else if (d.neuf) { const c = X.nouveauCable(L, d.neuf); u.main = { id: c.id, bout: 'a' }; u.cable = c.id; u.etiq = null; } else if (d.libre) { u.main = { id: d.libre, bout: 'a' }; u.cable = d.libre; u.etiq = null; } else if (d.bout) { const [id, b] = d.bout.split('/'); u.main = { id, bout: b }; u.cable = id; u.etiq = null; } else if (d.port) {
      const [D, p] = d.port.split('/'), c = X.cableA(L, D, p); if (u.main && !c) { const r = X.brancher(L, u.main.id, u.main.bout, D, p); if (r.ok) { const x = L.C.find(y => y.id === u.main.id), reste = !x.a ? 'a' : !x.b ? 'b' : null; u.main = reste ? { id: x.id, bout: reste } : null; if (!reste) { faire(null, etabli(L, x) ? 'Le voyant s\'allume : lien établi.' : 'Branché, mais aucun signal pour l\'instant.'); } } else faire(r); } else if (c) { if (c.type !== 'radio') u.cable = c.id; u.etiq = null; } else { ctx.toast(`${esc(nomPort(D, p))} : libre. Prends d'abord un bout de câble.`); return; }
    } else if (d.cable) { u.cable = d.cable; u.etiq = null; } else if (d.dev) { u.etiq = d.dev; u.cable = null; X.ev(L, 'etiquette', { d: d.dev }); } else if (d.do) {
      const c = L.C.find(x => x.id === u.cable); if (d.do === 'poser') u.main = null; else if (d.do === 'debrancher') { const r = X.debrancher(L, u.cable, d.b); if (r.ok) u.main = { id: c.id, bout: d.b }; faire(r); } else if (d.do === 'tester') { const r = X.tester(L, u.cable); u.test = Object.assign({ id: u.cable }, r); } else if (d.do === 'jeter') { faire(X.jeter(L, u.cable)); u.cable = null; u.main = null; } else if (d.do === 'courant') X.alimenter(L, u.etiq, !L.D[u.etiq].on);
      else if (d.do === 'envoyer') { const q = u.demo; u.bilan = lancerDemo(L, q.p || L.postes[0], q.q, q.c); sig = L.tr; dessiner(); fait(); jouer(); return; } else if (d.do === 'jouer') { if (joue) { joue = false; dessinerTraj(); } else jouer(); return; } else if (d.do === 'apres') { joue = false; etape(k + 1); return; } else if (d.do === 'avant') { joue = false; etape(k - 1); return; } else if (d.do === 'vider') { L.D['SW-BOUT'].table = {}; }
    }
    const cle = Object.keys(d)[0], val = d[cle]; dessiner(); fait(); const f = R.querySelector(`[data-${cle}="${val}"]`); if (f && f.focus) f.focus({ preventScroll: true });
  }
  R.addEventListener('click', clic); R.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[role=button]')) { e.preventDefault(); clic(e); } });
  R.addEventListener('change', e => { if (X.geste(L, e)) { redessiner(e); return; } const q = e.target.dataset.dp; if (!q) return; L.ui.demo[q] = e.target.value; if (q === 'q') { const D = DEMOS.find(x => x[0] === e.target.value); L.ui.demo.c = D[2].length ? D[2][0][0] : ''; dessiner(); } });
  dessiner(); url(); const veille = setInterval(() => { if (!R.isConnected) return; if (L.ui.plan === 'trajet' && L.tr !== sig) { sig = L.tr; L.ui.bilan = ''; k = -1; stop(); dessinerTraj(); } }, 700);
  return { destroy() { stop(); clearInterval(veille); }, go(r) { const v = String(r).split(':'); if (v[0] === 'plan' && VUES.some(x => x[0] === v[1])) { L.ui.plan = v[1]; dessiner(); } } };
}
function tableSwitch(L) {
  const s = L.D['SW-BOUT'], E = Object.entries(s.table).sort((a, b) => a[1] - b[1]); return `<div class="tablesw"><h3>Ce que SW-BOUT a appris</h3><p>À chaque trame qui entre, le switch note l'adresse MAC de l'expéditeur et le port d'arrivée. Un petit switch de boutique n'a pas d'écran : c'est le simulateur qui te montre sa mémoire.</p><div class="ports">${s.ports.map(p => { const m = E.filter(x => +x[1] === +p); const up = X.lien(L, 'SW-BOUT', p).ok; return `<div class="${up ? 'on' : ''}"><b><i></i>Port ${p}</b>${m.length ? m.map(x => `<code>${x[0].toUpperCase()}</code>`).join('') : `<span>${up ? 'rien appris' : 'aucun lien'}</span>`}</div>`; }).join('')}</div><button type="button" class="b" data-do="vider">Vider la mémoire</button></div>`;
}
X.monterPlan = monterPlan;
})(typeof window !== 'undefined' ? window : globalThis);
