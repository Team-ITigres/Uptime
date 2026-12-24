/* Uptime · Concevoir une solution (BTS SIO SISR) — moteur de schéma réseau, sans DOM. RÉUTILISABLE PAR COPIE (module E6).
   À copier ensemble : sim-schema.js (ce fichier), console-schema.js (éditeur) et course-schema.css (styles .bc-s-*).
   Seule attache au cours : l'espace de noms G.BCC, créé ici. Changer ce nom dans les deux fichiers suffit.

   Un schéma D est du JSON pur :
     D.nodes  [{ id, type, name, x, y, n?, ip?, gws?, res?, ups?, svc? }]   équipements (types : S.TYPES)
     D.links  [{ id, a, b, m, v, len }]      m : cu cuivre, fo fibre, wi radio, op lien opérateur ; v : VLAN, ou liste (trunk)
     D.nets   [{ vlan, name, cidr, gw, d1, d2 }]                             plan d'adressage (d1 à d2 : plage DHCP)
     D.flows  ['10>30', '40>wan']            qui a le droit d'ouvrir une conversation vers qui, au passage du pare-feu
     D.zones  [{ id, name, x, y, w, h, k }]  cadres dessinés derrière les équipements

   S.op(D, nom, args)            seule façon de modifier un schéma ; une erreur d'usage lève une exception en français
   S.check(D)                    contrôles : [{ lv: 'ko'|'warn', t, ref }]
   S.reach(D, de, vers, panne)   un message passe-t-il ? { ok, nodes, links, why }
   S.outage / S.spof / S.power   durée d'arrêt d'un usage quand un élément, ou le courant, disparaît
   S.svg(D, options)             dessin ; S.describe(D) : la même chose en texte (lecteurs d'écran, dossier)              */
(function (G) {
'use strict';
const X = G.BCC = {}; const S = X.S = {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
class UseError extends Error { constructor(m) { super(m); this.use = true; } }
const err = m => { throw new UseError(m); };
X.UseError = UseError; X.err = err; X.esc = esc;

// ===================================================================== catalogue
// l2 : transmet dans un même VLAN ; l3 : passe d'un réseau à l'autre ; host : poste, serveur… ; many : groupe d'appareils
S.TYPES = {
  internet: { n: 'Internet', p: 'INTERNET', wan: 1, one: 1 },
  site: { n: 'Site distant', p: 'SITE', wan: 1 },
  box: { n: 'Box opérateur', p: 'BOX', wan: 1, act: 1 },
  fw: { n: 'Pare-feu', p: 'FW', l3: 1, wan: 1, filter: 1, ports: 8, act: 1 },
  rt: { n: 'Routeur', p: 'RT', l3: 1, wan: 1, ports: 4, act: 1 },
  sw: { n: 'Commutateur', p: 'SW', l2: 1, ports: 24, act: 1 },
  ap: { n: 'Borne Wi-Fi', p: 'AP', l2: 1, radio: 1, act: 1 },
  srv: { n: 'Serveur', p: 'SRV', host: 1, act: 1 },
  nas: { n: 'Stockage (NAS)', p: 'NAS', host: 1, act: 1 },
  pc: { n: 'Groupe de postes', p: 'PC', host: 1, many: 1 },
  prn: { n: 'Imprimante', p: 'IMP', host: 1 },
  mob: { n: 'Appareils Wi-Fi', p: 'WIFI', host: 1, many: 1, mobile: 1 },
};
S.MEDIA = { cu: 'Cuivre', fo: 'Fibre', wi: 'Radio (Wi-Fi)', op: 'Lien opérateur' };
S.RES = { '': 'Rien de prévu', rechange: 'Appareil de rechange sur place', double: 'Deux appareils, relais automatique' };
S.ZONES = { lieu: 'Lieu', secu: 'Zone de sécurité' };
S.W = 1000; S.H = 600; S.GRID = 20; S.SWAP = 30;   // S.SWAP : minutes pour mettre en service un appareil de rechange ou de secours

// ===================================================================== adresses IPv4
const ip2n = s => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || '').trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(v => v > 255) ? null : ((o[0] * 256 + o[1]) * 256 + o[2]) * 256 + o[3]; };
const n2ip = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
const cidr = s => { const m = /^([\d.]+)\s*\/\s*(\d{1,2})$/.exec(String(s || '').trim()); if (!m) return null; const a = ip2n(m[1]), l = +m[2]; if (a == null || l < 1 || l > 30) return null; const size = 2 ** (32 - l), net = Math.floor(a / size) * size; return { a, l, size, net, bc: net + size - 1, exact: a === net }; };
const inNet = (c, n) => c && n != null && n > c.net && n < c.bc;
const overlap = (a, b) => a && b && a.net <= b.bc && b.net <= a.bc;
S.ip = { ip2n, n2ip, cidr, inNet, overlap };

// ===================================================================== lecture
S.empty = (o = {}) => Object.assign({ v: 1, seq: 1, tag: '', nodes: [], links: [], nets: [], flows: [], zones: [] }, o);
S.node = (D, id) => D.nodes.find(n => n.id === id);
S.byName = (D, name) => D.nodes.find(n => n.name === name);
S.link = (D, id) => D.links.find(l => l.id === id);
S.linksOf = (D, id) => D.links.filter(l => l.a === id || l.b === id);
S.between = (D, a, b) => D.links.filter(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
S.net = (D, v) => D.nets.find(n => n.vlan === +v);
S.other = (l, id) => l.a === id ? l.b : l.a;
S.T = n => S.TYPES[n.type];
const carries = (l, v) => l.m === 'op' ? v === 'wan' : v !== 'wan' && (Array.isArray(l.v) ? l.v.includes(v) : l.v === v);
S.carries = carries;
// VLAN d'un poste ou d'un serveur : celui de son lien
S.vlanOf = (D, id) => { const l = S.linksOf(D, id).find(k => k.m !== 'op' && k.v != null); return l ? (Array.isArray(l.v) ? l.v[0] : l.v) : null; };
// ports occupés : un groupe de 12 postes occupe 12 ports du commutateur
S.portsUsed = (D, id) => S.linksOf(D, id).reduce((a, l) => { if (l.m === 'wi') return a; const o = S.node(D, S.other(l, id)); return a + (o && S.T(o).many ? Math.max(1, +o.n || 1) : 1); }, 0);
S.netName = (D, v) => { if (v === 'wan') return 'Internet'; const n = S.net(D, v); return n ? n.name : `VLAN ${v}`; };
S.label = (D, id) => { const n = S.node(D, id); if (n) return n.name; const l = S.link(D, id); return l ? `lien ${S.label(D, l.a)} – ${S.label(D, l.b)}` : id; };

// ===================================================================== modifications
const snap = (v, max) => Math.max(40, Math.min(max - 40, Math.round(v / S.GRID) * S.GRID));
const autoName = (D, t) => { const T = S.TYPES[t]; if (T.one) return T.n; for (let k = 1; ; k++) { const s = [T.p, D.tag, String(k).padStart(2, '0')].filter(Boolean).join('-'); if (!S.byName(D, s)) return s; } };
const need = (D, id) => S.node(D, id) || err('Cet équipement n\'est plus sur le schéma.');
const OPS = {
  add(D, a) {
    const T = S.TYPES[a.type] || err('Type d\'équipement inconnu.'); if (T.one && D.nodes.some(n => n.type === a.type)) err(`« ${T.n} » est déjà sur le schéma.`);
    const n = { id: 'n' + D.seq++, type: a.type, name: a.name || autoName(D, a.type), x: snap(a.x == null ? 500 : a.x, S.W), y: snap(a.y == null ? 300 : a.y, S.H) };
    while (D.nodes.some(o => Math.abs(o.x - n.x) < 60 && Math.abs(o.y - n.y) < 50) && n.y < S.H - 60) n.y += 60;   // ne pas poser un équipement sur un autre
    if (T.many) n.n = a.n || 1; if (T.l3) n.gws = []; D.nodes.push(n); return n.id;
  },
  move(D, a) { const n = need(D, a.id); n.x = snap(a.x, S.W); n.y = snap(a.y, S.H); },
  set(D, a) {
    const n = need(D, a.id), T = S.T(n); let v = a.v;
    if (a.k === 'name') { v = String(v).trim(); if (!v) err('Un équipement sans nom est introuvable le jour d\'une panne : donne-lui un nom.'); if (D.nodes.some(o => o.id !== n.id && o.name.toLowerCase() === v.toLowerCase())) err(`Le nom « ${v} » est déjà pris.`); }
    if (a.k === 'n') { v = Math.floor(+v); if (!(v >= 1 && v <= 500)) err('Le nombre d\'appareils va de 1 à 500.'); }
    if (a.k === 'ip') { v = String(v).trim(); if (v && ip2n(v) == null) err(`« ${v} » n'est pas une adresse IPv4 : quatre nombres de 0 à 255, séparés par des points.`); }
    if (a.k === 'res' && !(v in S.RES)) err('Secours inconnu.');
    if (a.k === 'ups') { v = !!v; if (!T.act) err('L\'onduleur alimente les équipements du local technique.'); }
    if (!['name', 'n', 'ip', 'res', 'ups', 'svc'].includes(a.k)) err('Réglage inconnu.');
    n[a.k] = v;
  },
  del(D, a) { need(D, a.id); D.nodes = D.nodes.filter(n => n.id !== a.id); D.links = D.links.filter(l => l.a !== a.id && l.b !== a.id); },
  link(D, a) {
    const A = need(D, a.a), B = need(D, a.b); if (A.id === B.id) err('Un lien relie deux équipements différents.');
    const TA = S.T(A), TB = S.T(B); const mobile = TA.mobile || TB.mobile;
    if (mobile && !(TA.radio || TB.radio)) err('Des appareils Wi-Fi se relient à une borne, par radio.');
    if (TA.host && TB.host) err('Deux appareils d\'extrémité ne se relient pas directement : passe par un commutateur.');
    const wan = TA.wan && TB.wan; if (!wan && ['internet', 'site', 'box'].some(t => A.type === t || B.type === t)) err('Une box ou Internet se relie au pare-feu ou au routeur, pas directement au réseau interne.');
    for (const [n, T] of [[A, TA], [B, TB]]) if (T.host && S.linksOf(D, n.id).length) err(`${n.name} est déjà relié. Retire d'abord son lien.`);
    const l = { id: 'l' + D.seq++, a: A.id, b: B.id, m: a.m || (wan ? 'op' : mobile ? 'wi' : 'cu'), v: null, len: a.len || (wan || mobile ? 0 : 20) };
    if (!wan && a.v != null) l.v = Array.isArray(a.v) ? a.v.slice() : a.v; D.links.push(l); return l.id;
  },
  lset(D, a) {
    const l = S.link(D, a.id) || err('Ce lien n\'existe plus.');
    if (a.k === 'm') { if (l.m === 'op' || l.m === 'wi') err('Le support de ce lien ne se choisit pas.'); if (!['cu', 'fo'].includes(a.v)) err('Choisis cuivre ou fibre.'); l.m = a.v; }
    else if (a.k === 'len') { const v = Math.round(+a.v); if (!(v >= 1 && v <= 40000)) err('Donne une longueur en mètres.'); l.len = v; }
    else if (a.k === 'v') { if (l.m === 'op') err('Un lien opérateur ne porte pas de VLAN interne.'); l.v = a.v === '' || a.v == null ? null : Array.isArray(a.v) ? [...new Set(a.v.map(Number))].sort((p, q) => p - q) : +a.v; }
    else err('Réglage inconnu.');
  },
  ldel(D, a) { D.links = D.links.filter(l => l.id !== a.id); },
  'net.add'(D, a) { const v = Math.floor(+a.vlan); if (!(v >= 2 && v <= 4094)) err('Choisis un numéro de VLAN de 2 à 4094 (le 1 est celui d\'origine : on évite de s\'en servir).'); if (S.net(D, v)) err(`Le VLAN ${v} existe déjà.`); D.nets.push({ vlan: v, name: String(a.name || '').trim() || 'Réseau ' + v, cidr: a.cidr || '', gw: a.gw || '', d1: a.d1 || '', d2: a.d2 || '' }); D.nets.sort((p, q) => p.vlan - q.vlan); return v; },
  'net.set'(D, a) { const n = S.net(D, a.vlan) || err('Réseau inconnu.'); if (!['name', 'cidr', 'gw', 'd1', 'd2'].includes(a.k)) err('Réglage inconnu.'); n[a.k] = String(a.v == null ? '' : a.v).trim(); },
  'net.del'(D, a) { const v = +a.vlan; D.nets = D.nets.filter(n => n.vlan !== v); D.links.forEach(l => { if (l.v === v) l.v = null; else if (Array.isArray(l.v)) l.v = l.v.filter(x => x !== v); }); D.nodes.forEach(n => { if (n.gws) n.gws = n.gws.filter(x => x !== v); }); D.flows = D.flows.filter(f => !f.split('>').includes(String(v))); },
  gw(D, a) { const n = need(D, a.id); if (!S.T(n).l3) err('Seul un routeur ou un pare-feu peut servir de passerelle.'); n.gws = (n.gws || []).filter(v => v !== +a.vlan); if (a.on) n.gws.push(+a.vlan); n.gws.sort((p, q) => p - q); },
  flow(D, a) { const k = `${a.f}>${a.t}`; D.flows = D.flows.filter(f => f !== k); if (a.on) D.flows.push(k); },
  'zone.add'(D, a) { const z = { id: 'z' + D.seq++, name: String(a.name || 'Zone').trim(), x: a.x == null ? 60 : a.x, y: a.y == null ? 60 : a.y, w: a.w || 240, h: a.h || 200, k: a.k || 'lieu' }; D.zones.push(z); return z.id; },
  'zone.set'(D, a) { const z = D.zones.find(q => q.id === a.id) || err('Cadre inconnu.'); for (const k of ['name', 'k']) if (a[k] != null && String(a[k]).trim()) z[k] = String(a[k]).trim(); const g = v => Math.round(v / S.GRID) * S.GRID; if (a.w != null) z.w = Math.max(100, Math.min(S.W - 10, g(a.w))); if (a.h != null) z.h = Math.max(80, Math.min(S.H - 10, g(a.h))); if (a.x != null) z.x = Math.max(0, Math.min(S.W - z.w, g(a.x))); if (a.y != null) z.y = Math.max(0, Math.min(S.H - z.h, g(a.y))); },
  'zone.del'(D, a) { D.zones = D.zones.filter(z => z.id !== a.id); },
};
S.op = (D, op, a = {}) => { const f = OPS[op]; if (!f) err('Action inconnue : ' + op); return f(D, a); };

// ===================================================================== un message passe-t-il ?
// Parcours en largeur sur des couples (équipement, réseau). Un commutateur garde le réseau ; un pare-feu ou un routeur en
// change, s'il est la passerelle des deux côtés et, pour un pare-feu, si la matrice de flux l'autorise. Les réponses à une
// conversation autorisée reviennent d'elles-mêmes : c'est ce que fait un pare-feu à états.
function walk(D, from, to, down, free) {
  const vF = S.vlanOf(D, from), tN = S.node(D, to), vT = S.T(tN).host ? S.vlanOf(D, to) : 'wan'; const seen = {}, prev = {}; const q = [];
  const pass = (l, v) => carries(l, v) || (free.vlan && l.m !== 'op' && v !== 'wan');
  const push = (id, v, p, l) => { const k = id + '|' + v; if (seen[k]) return; seen[k] = 1; prev[k] = [p, l]; q.push([id, v, k]); };
  const emit = (id, v, key, skip) => { for (const l of S.linksOf(D, id)) { if (l.id === skip || down.has(l.id) || !pass(l, v)) continue; const o = S.other(l, id); if (down.has(o)) continue; if (o === to) { if (v === vT || (free.vlan && v !== 'wan' && vT !== 'wan')) { prev.end = [key, l.id]; return true; } continue; } const T = S.T(S.node(D, o)); if (T.host) continue; if (v === 'wan' ? T.wan && S.node(D, o).type !== 'site' : T.l2 || T.l3) push(o, v, key, l.id); } return false; };
  const root = from + '|' + vF; seen[root] = 1; if (emit(from, vF, root)) return trace(prev, from);
  while (q.length) {
    const [id, v, key] = q.shift(); const n = S.node(D, id), T = S.T(n), inL = prev[key][1];
    if (T.l3) { const outs = (v === 'wan' ? [] : ['wan']).concat(n.gws || []); if (v !== 'wan' && !free.gw && !(n.gws || []).includes(v)) continue; for (const w of free.gw ? ['wan', ...D.nets.map(z => z.vlan)] : outs) { if (w === v || (T.filter && !free.flow && !D.flows.includes(`${v}>${w}`))) continue; const k2 = `${id}|${w}|out`; if (seen[k2]) continue; seen[k2] = 1; prev[k2] = [key, null]; if (emit(id, w, k2)) return trace(prev, from); } }
    else if (emit(id, v, key, inL)) return trace(prev, from);
  }
  return null;
}
const trace = (prev, from) => { const nodes = [], links = []; let [k, l] = prev.end; while (k) { nodes.unshift(k.split('|')[0]); if (l) links.unshift(l); const p = prev[k]; if (!p) break; [k, l] = p; } if (nodes[0] !== from) nodes.unshift(from); return { nodes: nodes.filter((n, i) => n !== nodes[i - 1]), links }; };
S.reach = (D, from, to, down) => {
  const dn = down instanceof Set ? down : new Set(down || []); const A = S.node(D, from), B = S.node(D, to); const ko = why => ({ ok: false, nodes: [], links: [], why });
  if (!A || !B) return ko('Un des deux équipements n\'est pas sur le schéma.'); if (dn.has(from)) return ko(`${A.name} est en panne.`); if (dn.has(to)) return ko(`${B.name} est en panne.`);
  if (!S.linksOf(D, from).length) return ko(`${A.name} n'est relié à rien.`); if (!S.linksOf(D, to).length) return ko(`${B.name} n'est relié à rien.`);
  if (S.vlanOf(D, from) == null) return ko(`Le lien de ${A.name} n'a pas de VLAN.`); if (S.T(B).host && S.vlanOf(D, to) == null) return ko(`Le lien de ${B.name} n'a pas de VLAN.`);
  const r = walk(D, from, to, dn, {}); if (r) return { ok: true, nodes: r.nodes.concat(to), links: r.links, why: '' };
  const vf = S.netName(D, S.vlanOf(D, from)), vt = S.T(B).host ? S.netName(D, S.vlanOf(D, to)) : 'Internet';
  if (walk(D, from, to, dn, { flow: 1 })) return { ...ko(`Le pare-feu bloque : la matrice de flux n'autorise pas « ${vf} » vers « ${vt} ».`), code: 'flow' };
  if (walk(D, from, to, dn, { flow: 1, gw: 1 })) return { ...ko('Aucune passerelle ne relie ces deux réseaux : coche-les sur le pare-feu.'), code: 'gw' };
  if (walk(D, from, to, dn, { flow: 1, gw: 1, vlan: 1 })) return { ...ko('Le câble existe, mais un lien en chemin ne transporte pas le bon VLAN.'), code: 'vlan' };
  return { ...ko(dn.size ? 'Aucun autre chemin quand cet élément manque.' : 'Aucun chemin ne relie ces deux équipements.'), code: 'path' };
};

// ===================================================================== pannes
// usage : { id, t, from: identifiant du groupe de postes, to: service } ; un service est rendu par le nœud dont svc = to, et au besoin par
// celui dont svc = to + '-bis' (copie qui prend le relais à la main). Résultat : minutes d'arrêt, ou null si l'arrêt dure.
S.outage = (D, use, down) => {
  const from = S.node(D, use.from); if (!from) return null; const raw = [...down];
  const real = new Set(raw.filter(id => { const n = S.node(D, id); return !(n && n.res === 'double'); }));
  const ok = s => D.nodes.some(n => (n.svc === s || (s === use.to && n.id === s) || (use.to === 'internet' && s === 'internet' && n.type === 'internet')) && S.reach(D, from.id, n.id, real).ok);
  if (ok(use.to)) return 0; if (ok(use.to + '-bis')) return S.SWAP;
  const fixable = [...real].every(id => { const n = S.node(D, id); if (n) return n.res === 'rechange'; const l = S.link(D, id); return !!l && l.m !== 'op'; });
  if (!fixable || raw.length > 1) return null;
  const none = new Set(); return D.nodes.some(n => (n.svc === use.to || (use.to === 'internet' && n.type === 'internet')) && S.reach(D, from.id, n.id, none).ok) ? S.SWAP : null;
};
// chaque équipement et chaque lien, retirés un par un : lesquels arrêtent un usage plus longtemps que permis ?
S.spof = (D, uses, max = 0) => {
  const out = []; const froms = new Set(uses.map(u => u.from)); const els = D.nodes.filter(n => S.T(n).act && !froms.has(n.id)).map(n => n.id).concat(D.links.filter(l => { return !froms.has(l.a) && !froms.has(l.b); }).map(l => l.id));
  for (const id of els) { const hit = uses.map(u => [u, S.outage(D, u, [id])]).filter(([, m]) => m == null || m > max); if (hit.length) out.push({ id, name: S.label(D, id), uses: hit.map(h => h[0].id), min: hit.some(h => h[1] == null) ? null : Math.max(...hit.map(h => h[1])) }); }
  return out;
};
// coupure de courant : tout équipement actif sans onduleur s'arrête (les postes concernés sont supposés portables)
S.power = (D, use) => { const off = D.nodes.filter(n => S.T(n).act && !n.ups).map(n => n.id); return { off, ok: S.outage({ ...D, nodes: D.nodes.map(n => ({ ...n, res: '' })) }, use, off) === 0 }; };

// ===================================================================== contrôles
S.check = D => {
  const out = []; const ko = (t, ref) => out.push({ lv: 'ko', t, ref }), wa = (t, ref) => out.push({ lv: 'warn', t, ref });
  for (const n of D.nodes) {
    const T = S.T(n), ls = S.linksOf(D, n.id); if (!ls.length) { ko(`${n.name} n'est relié à rien.`, n.id); continue; }
    if (T.ports && !T.radio) { const u = S.portsUsed(D, n.id); if (u > T.ports) ko(`${n.name} : ${u} prises occupées pour ${T.ports} ports. Répartis les appareils sur un deuxième commutateur.`, n.id); }
    if (T.host) { const v = S.vlanOf(D, n.id), net = v != null && S.net(D, v), c = net && cidr(net.cidr); if (net && !T.many) { const a = ip2n(n.ip); if (!n.ip) ko(`${n.name} n'a pas d'adresse : un serveur, un stockage ou une imprimante garde une adresse fixe.`, n.id); else if (c && !inNet(c, a)) ko(`${n.name} : ${n.ip} n'est pas une adresse utilisable dans ${net.cidr} (${net.name}).`, n.id); else { if (n.ip === net.gw) ko(`${n.name} porte l'adresse de la passerelle.`, n.id); const d1 = ip2n(net.d1), d2 = ip2n(net.d2); if (d1 != null && d2 != null && a >= d1 && a <= d2) ko(`${n.name} : ${n.ip} est dans la plage DHCP. Le serveur DHCP risque de la donner à un poste.`, n.id); } } }
    if (T.host && !T.many && n.ip) { const d = D.nodes.find(o => o.id > n.id && o.ip === n.ip); if (d) ko(`${n.name} et ${d.name} ont la même adresse, ${n.ip}.`, n.id); }
  }
  for (const l of D.links) {
    const a = S.node(D, l.a), b = S.node(D, l.b), nm = `${a.name} – ${b.name}`; const host = S.T(a).host || S.T(b).host;
    if (l.m === 'cu' && l.len > 100) ko(`${nm} : ${l.len} m en cuivre. La limite est de 100 m, passe en fibre.`, l.id);
    if (l.m !== 'op') { if (l.v == null || (Array.isArray(l.v) && !l.v.length)) ko(`${nm} : aucun VLAN sur ce lien.`, l.id); else { [].concat(l.v).filter(v => !S.net(D, v)).forEach(v => ko(`${nm} : le VLAN ${v} n'est pas dans le plan d'adressage.`, l.id)); if (host && Array.isArray(l.v) && l.v.length > 1) ko(`${nm} : un poste ou un serveur reçoit un seul VLAN, en mode accès.`, l.id); } }
  }
  const gws = {}; D.nodes.forEach(n => (n.gws || []).forEach(v => { (gws[v] = gws[v] || []).push(n); }));
  const nets = D.nets.map(n => [n, cidr(n.cidr)]);
  nets.forEach(([n, c], i) => {
    const r = 'v' + n.vlan; if (!n.cidr) { ko(`Réseau « ${n.name} » : il manque l'adresse et le masque.`, r); return; } if (!c) { ko(`Réseau « ${n.name} » : « ${n.cidr} » est illisible. Écris par exemple 10.20.10.0/24.`, r); return; }
    if (!c.exact) ko(`Réseau « ${n.name} » : ${n.cidr} n'est pas l'adresse du réseau. Avec /${c.l}, c'est ${n2ip(c.net)}/${c.l}.`, r);
    if (D.within) { const w = cidr(D.within); if (w && (c.net < w.net || c.bc > w.bc)) ko(`Réseau « ${n.name} » : ${n.cidr} sort du bloc réservé à ce site, ${D.within}.`, r); }
    nets.slice(i + 1).forEach(([m, d]) => { if (overlap(c, d)) ko(`« ${n.name} » et « ${m.name} » se chevauchent (${n.cidr} et ${m.cidr}).`, r); });
    const g = ip2n(n.gw); if (!n.gw) ko(`Réseau « ${n.name} » : il manque la passerelle.`, r); else if (!inNet(c, g)) ko(`Réseau « ${n.name} » : la passerelle ${n.gw} n'est pas une adresse utilisable de ${n.cidr}.`, r);
    if (!gws[n.vlan]) ko(`Réseau « ${n.name} » : aucun équipement ne porte sa passerelle. Coche-le sur le pare-feu.`, r); else if (gws[n.vlan].length > 1) ko(`Réseau « ${n.name} » : deux équipements portent la même passerelle.`, r);
    const hosts = D.nodes.filter(o => S.T(o).many && S.vlanOf(D, o.id) === n.vlan).reduce((a, o) => a + (+o.n || 1), 0); const d1 = ip2n(n.d1), d2 = ip2n(n.d2);
    if (n.d1 || n.d2) { if (d1 == null || d2 == null || !inNet(c, d1) || !inNet(c, d2) || d2 < d1) ko(`Réseau « ${n.name} » : la plage DHCP doit aller d'une adresse utilisable à une autre, dans ${n.cidr}.`, r); else { if (g != null && g >= d1 && g <= d2) ko(`Réseau « ${n.name} » : la passerelle est dans la plage DHCP.`, r); if (d2 - d1 + 1 < hosts) ko(`Réseau « ${n.name} » : ${d2 - d1 + 1} adresses distribuées pour ${hosts} appareils.`, r); else if (hosts && d2 - d1 + 1 < hosts * 1.2) wa(`Réseau « ${n.name} » : la plage DHCP convient de justesse. Garde de la place pour l'an prochain.`, r); } } else if (hosts) ko(`Réseau « ${n.name} » : ${hosts} appareils attendent une adresse, mais aucune plage DHCP n'est prévue.`, r);
    if (!D.links.some(l => l.m !== 'op' && [].concat(l.v).includes(n.vlan))) wa(`Réseau « ${n.name} » : aucun lien ne le transporte pour l'instant.`, r);
  });
  D.nodes.filter(n => S.T(n).l3).forEach(n => (n.gws || []).forEach(v => { if (!S.linksOf(D, n.id).some(l => carries(l, v))) ko(`${n.name} est passerelle de « ${S.netName(D, v)} », mais aucun de ses liens ne transporte ce VLAN.`, n.id); }));
  return out;
};
S.errors = D => S.check(D).filter(i => i.lv === 'ko');

// ===================================================================== dessin
const GL = { // pictogrammes au trait, centrés sur 0,0, environ 44 × 30
  internet: '<path d="M-14 9a8 8 0 0 1 1-15.5 11 11 0 0 1 21-2A8.5 8.5 0 0 1 12 9z"/>',
  site: '<path d="M-15 11V-5L0-13 15-5v16z"/><path d="M-6 11V2H6v9M-15-5h30"/>',
  box: '<rect x="-17" y="-3" width="34" height="13" rx="3"/><path d="M-10 3.5h.1M-4 3.5h.1M9-3v-9M4-9a7 7 0 0 1 10 0"/>',
  fw: '<rect x="-17" y="-12" width="34" height="24" rx="2"/><path d="M-17-4h34M-17 4h34M-6-12v8M7-12v8M0-4v8M-10-4v8M10-4v8M-6 4v8M7 4v8"/>',
  rt: '<circle r="14"/><path d="M-8-4h12l-3-3M8 4H-4l3 3"/>',
  sw: '<rect x="-20" y="-8" width="40" height="16" rx="3"/><path d="M-14-1h5v4h-5zM-5-1h5v4h-5zM4-1h5v4H4zM13.5 0v3"/>',
  ap: '<ellipse cy="8" rx="13" ry="4"/><path d="M-5-1a7 7 0 0 1 10 0M-9-5.5a13 13 0 0 1 18 0"/>',
  srv: '<rect x="-12" y="-15" width="24" height="9" rx="2"/><rect x="-12" y="-4" width="24" height="9" rx="2"/><rect x="-12" y="7" width="24" height="9" rx="2"/><path d="M-7-10.5h.1M-7 .5h.1M-7 11.5h.1M0-10.5h7M0 .5h7M0 11.5h7"/>',
  nas: '<rect x="-13" y="-13" width="26" height="26" rx="3"/><path d="M-7-8V5M0-8V5M7-8V5M-7 9.5h.1"/>',
  pc: '<rect x="-15" y="-12" width="30" height="19" rx="2"/><path d="M-6 13H6M0 7v6"/>',
  prn: '<path d="M-9-4v-9H9v9M-9 5h-5v-9h28v9H9M-9 1H9v11H-9z"/>',
  mob: '<rect x="-12" y="-13" width="13" height="25" rx="3"/><rect x="5" y="-7" width="10" height="19" rx="2"/><path d="M-6 8h1"/>',
};
S.glyph = t => `<g class="gl">${GL[t] || ''}</g>`;
S.icon = t => `<svg class="bc-s-ico" viewBox="-22 -18 44 36" aria-hidden="true">${S.glyph(t)}</svg>`;
S.vIdx = (D, v) => { const i = D.nets.findIndex(n => n.vlan === v); return i < 0 ? 'x' : i % 7; };
const sideOf = (D, l) => { const ps = S.between(D, l.a, l.b); const i = ps.indexOf(l); return ps.length < 2 ? 0 : (i - (ps.length - 1) / 2) * 14; };
// options : view 'log' (réseaux, adresses) ou 'phy' (supports, longueurs, secours) ; sel, from, down, path, live (nœuds manipulables)
S.svg = (D, o = {}) => {
  const phy = o.view === 'phy', down = new Set(o.down || []), pn = new Set((o.path || {}).nodes || []), pl = new Set((o.path || {}).links || []);
  const box = o.crop && D.nodes.length ? (() => { const xs = D.nodes.map(n => n.x).concat(D.zones.flatMap(z => [z.x + 40, z.x + z.w - 40])), ys = D.nodes.map(n => n.y).concat(D.zones.flatMap(z => [z.y + 30, z.y + z.h - 46])); const x = Math.min(...xs) - 74, y = Math.min(...ys) - 38; return [x, y, Math.max(...xs) + 74 - x, Math.max(...ys) + 56 - y]; })() : [0, 0, S.W, S.H];
  const zones = D.zones.map(z => `<g class="zn ${z.k} ${o.sel === z.id ? 'sel' : ''}" data-z="${z.id}" ${o.live ? `tabindex="0" role="button" aria-label="Cadre ${esc(z.name)}"` : ''}><rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="10"/><text x="${z.x + 12}" y="${z.y + 20}">${esc(z.name)}</text>${o.live && o.sel === z.id ? `<rect class="hd" data-zr="${z.id}" x="${z.x + z.w - 14}" y="${z.y + z.h - 14}" width="14" height="14" rx="3"/>` : ''}</g>`).join('');
  const links = D.links.map(l => {
    const a = S.node(D, l.a), b = S.node(D, l.b); if (!a || !b) return ''; const k = sideOf(D, l), dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; const ox = -dy / d * k, oy = dx / d * k; const x1 = a.x + ox, y1 = a.y + oy, x2 = b.x + ox, y2 = b.y + oy;
    const vs = l.m === 'op' ? [] : l.v == null ? null : [].concat(l.v); const c = l.m === 'op' ? 'op' : vs == null || !vs.length ? 'none' : vs.length > 1 ? 'tr' : 'c' + S.vIdx(D, vs[0]);
    const lb = phy ? (l.m === 'op' ? 'opérateur' : l.m === 'wi' ? 'radio' : `${S.MEDIA[l.m].toLowerCase()} ${l.len} m`) : l.m === 'op' ? '' : vs == null || !vs.length ? 'VLAN ?' : vs.join(', ');
    // l'étiquette est posée un peu plus près de l'équipement d'extrémité, pour que plusieurs liens d'un même commutateur restent lisibles
    const t = S.T(b).host ? .56 : S.T(a).host ? .44 : .5, mx = x1 + (x2 - x1) * t, my = y1 + (y2 - y1) * t, w = lb.length * 6.6 + 12;
    return `<g class="lk ${c} m-${l.m} ${o.sel === l.id ? 'sel' : ''} ${down.has(l.id) ? 'down' : ''} ${pl.has(l.id) ? 'path' : ''}" data-l="${l.id}" ${o.live ? `tabindex="0" role="button" aria-label="Lien ${esc(a.name)} – ${esc(b.name)}${lb ? ', ' + esc(lb) : ''}"` : ''}><line class="hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="ln" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>${lb ? `<rect class="lb" x="${mx - w / 2}" y="${my - 9}" width="${w}" height="18" rx="9"/><text x="${mx}" y="${my + 4}">${esc(lb)}</text>` : ''}${down.has(l.id) ? `<path class="xx" d="M${mx - 8} ${my - 8}l16 16m0-16l-16 16"/>` : ''}</g>`;
  }).join('');
  const nodes = D.nodes.map(n => {
    const T = S.T(n), v = T.host ? S.vlanOf(D, n.id) : null; const sub = phy ? (n.res === 'double' ? 'doublé' : n.res === 'rechange' ? 'rechange prêt' : T.many ? `× ${n.n || 1}` : '') : T.many ? `× ${n.n || 1}` : n.ip || (T.l3 && (n.gws || []).length ? 'passerelle ' + n.gws.join(', ') : '');
    return `<g class="nd ${T.host && v != null ? 'c' + S.vIdx(D, v) : ''} ${o.sel === n.id ? 'sel' : ''} ${o.from === n.id ? 'from' : ''} ${down.has(n.id) ? 'down' : ''} ${pn.has(n.id) ? 'path' : ''}" data-n="${n.id}" transform="translate(${n.x} ${n.y})" ${o.live || o.pick ? `tabindex="0" role="button" aria-label="${esc(T.n)} ${esc(n.name)}"` : ''}>${n.res === 'double' ? '<rect class="bk dbl" x="-25" y="-26" width="58" height="42" rx="9"/>' : ''}<rect class="bk" x="-29" y="-21" width="58" height="42" rx="9"/>${S.glyph(n.type)}${phy && n.ups ? '<g class="ups"><circle cx="27" cy="-19" r="9"/><path d="M28.5-25l-5 7h7l-4 6"/></g>' : ''}<text class="nm" y="36">${esc(n.name)}</text>${sub ? `<text class="sb" y="50">${esc(sub)}</text>` : ''}${down.has(n.id) ? '<path class="xx" d="M-18-14l36 28m0-28l-36 28"/>' : ''}</g>`;
  }).join('');
  return `<svg class="bc-s-svg ${phy ? 'phy' : 'log'} ${o.cls || ''}" viewBox="${box.join(' ')}" role="${o.live || o.pick ? 'group' : 'img'}" aria-label="${esc(o.label || 'Schéma réseau')}">${o.live ? `<rect class="bg" width="${S.W}" height="${S.H}"/>` : ''}${zones}${links}${nodes}</svg>`;
};
// le schéma en phrases : équivalent textuel du dessin
S.describe = D => D.links.map(l => { const vs = [].concat(l.v == null ? [] : l.v); return { a: S.label(D, l.a), b: S.label(D, l.b), m: S.MEDIA[l.m] + (l.len && l.m !== 'op' && l.m !== 'wi' ? `, ${l.len} m` : ''), v: l.m === 'op' ? 'Accès à Internet' : vs.map(v => `${v} (${S.netName(D, v)})`).join(', ') || 'aucun' }; });
})(typeof window !== 'undefined' ? window : globalThis);
