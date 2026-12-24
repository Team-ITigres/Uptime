/* Uptime, cours btsqos « Qualité de service et téléphonie IP » (BTS SIO SISR, bloc 2) : le réseau d'Aurora, siège et stade.
   Modèle pur, sans affichage : deux routeurs et deux switchs Cisco, un serveur de téléphonie Asterisk, des téléphones IP,
   deux sondes Debian et les flux qui se partagent la liaison entre les sites. Le modèle de files d'attente (file unique,
   priorité, partage, limitation, mise en forme) calcule débit, pertes, délai, gigue et note MOS de chaque flux.
   Base : moteur du cours qos, copié puis réduit et adapté. La ligne de commande est dans engine.js. Espace : G.BTQ. */
(function (G) {
'use strict';
const Q = G.BTQ = {};

// ================================================================ étiquettes DSCP et codecs
const DSCPN = { default: 0, cs1: 8, af11: 10, af12: 12, af13: 14, cs2: 16, af21: 18, af22: 20, af23: 22, cs3: 24, af31: 26, af32: 28, af33: 30,
  cs4: 32, af41: 34, af42: 36, af43: 38, cs5: 40, ef: 46, cs6: 48, cs7: 56 };
const DSCPV = Object.fromEntries(Object.entries(DSCPN).map(([k, v]) => [v, k]));
const dscpName = n => DSCPV[n] || String(n);
// valeur DSCP depuis un nom ou un nombre de 0 à 63 ; null si elle n'existe pas
function dscpParse(w) {
  if (w == null) return null; const s = String(w).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DSCPN, s)) return DSCPN[s];
  return /^\d+$/.test(s) && +s <= 63 ? +s : null;
}
// codecs : débit utile et facteurs du modèle E de l'UIT-T (G.107), avec masquage des pertes
const CODEC = {
  g711: { label: 'G.711', kbps: 64, ie: 0, bpl: 25.1, max: 4.34 },
  g722: { label: 'G.722', kbps: 64, ie: 0, bpl: 25.1, max: 4.34 },
  g729: { label: 'G.729', kbps: 8, ie: 11, bpl: 19, max: 4.06 },
};
// débit d'un appel dans un sens (kbit/s), en-têtes compris : voix + 40 octets IP/UDP/RTP + couche 2
function callBw(codec, ptime = 20, l2 = 18) {
  const c = CODEC[codec] || CODEC.g711, pay = c.kbps * ptime / 8;
  return Math.round((pay + 40 + l2) * 8 / ptime * 10) / 10;
}

// ================================================================ matériel et adressage
const prop = 4; // propagation siège-stade, équipements de l'opérateur compris (ms, aller simple)
const g = n => 'GigabitEthernet' + n;
const RT = {
  'rt-siege': { site: 'siege', mac: 'd4e8.80a1.3c0', wan: g('0/0/4'), peer: 'rt-stade', far: '10.10.251.2',
    ifs: { [g('0/0/0')]: { role: 'internet', ip: '203.0.113.2/29', desc: 'Fibre operateur, Internet' }, [g('0/0/1')]: { role: 'lan', desc: 'sw-etage1 Gi1/0/24' },
      [g('0/0/1.10')]: { role: 'sub', dot1q: 10, ip: '10.10.10.1/24', desc: 'Utilisateurs du siege' }, [g('0/0/1.110')]: { role: 'sub', dot1q: 110, ip: '10.10.110.1/24', desc: 'Voix du siege' },
      [g('0/0/2')]: { role: 'lan', ip: '10.10.20.1/24', desc: 'Serveurs' }, [g('0/0/3')]: { role: 'site', ip: '10.10.250.1/24', desc: 'Liaison vers rt-boutique' }, [g('0/0/4')]: { role: 'wan', ip: '10.10.251.1/24', desc: 'Liaison vers rt-stade' } },
    pools: { VOIX: { net: '10.10.110.0', len: 24, gw: '10.10.110.1', opt66: '10.10.20.40' } } },
  'rt-stade': { site: 'stade', mac: 'd4e8.80a7.910', wan: g('0/0/0'), peer: 'rt-siege', far: '10.10.251.1',
    ifs: { [g('0/0/0')]: { role: 'wan', ip: '10.10.251.2/24', desc: 'Liaison vers rt-siege' }, [g('0/0/1')]: { role: 'lan', desc: 'sw-stade Gi1/0/24' },
      [g('0/0/1.40')]: { role: 'sub', dot1q: 40, ip: '10.10.40.1/25', desc: 'Billetterie' }, [g('0/0/1.140')]: { role: 'sub', dot1q: 140, ip: '10.10.140.1/24', desc: 'Voix du stade' },
      [g('0/0/2')]: { role: 'lan', ip: '10.10.40.129/26', desc: 'Cameras' }, [g('0/0/4')]: { role: 'site', ip: '10.10.252.2/30', desc: 'Liaison vers rt-boutique' } },
    pools: { VOIX: { net: '10.10.140.0', len: 24, gw: '10.10.140.1', opt66: '10.10.20.40' } } },
};
const SW = {
  'sw-etage1': { site: 'siege', data: 10, voix: 110, rt: 'rt-siege', vlans: { 1: 'default', 10: 'BUREAUX' }, mac: '70d3.79c4.1a',
    ports: { 9: 'pc:PC-COM07', 10: 'pc:PC-ACC01', 11: 'pc:PC-COM12', 12: 'pc:PC-RH02' } },
  'sw-stade': { site: 'stade', data: 40, voix: 140, rt: 'rt-stade', vlans: { 1: 'default', 40: 'BILLETTERIE' }, mac: '70d3.79c9.6b',
    ports: { 11: 'pc:PC-BILL01', 12: 'pc:PC-BILL02', 13: 'pc:PC-ATEL01', 21: 'pc:PC-PRESSE', 20: 'enc:ENC-ECRAN', 22: 'srv:sonde-stade', 23: 'srv:nas-stade' } },
};
const UP = g('1/0/24');
const HOSTS = {
  'srv-ipbx': { ip: '10.10.20.40', len: 24, gw: '10.10.20.1', site: 'siege', user: 'root', desc: 'serveur de téléphonie, Asterisk' },
  'sonde-siege': { ip: '10.10.20.50', len: 24, gw: '10.10.20.1', site: 'siege', user: 'alternant', desc: 'sonde de mesure du siège' },
  'sonde-stade': { ip: '10.10.40.50', len: 25, gw: '10.10.40.1', site: 'stade', user: 'alternant', sw: 'sw-stade', port: 22, desc: 'sonde de mesure du stade' },
};
// téléphones : numéro, prise, propriétaire, mot de passe tapé dans l'appareil
const TEL = {};
[['2101', 1, 'Accueil', 'Vague-7-Citron'], ['2102', 2, 'Karim', 'Brise-4-Menthe'], ['2103', 3, 'Lea', 'Dune-9-Safran'], ['2104', 4, 'Hugo', 'Roche-2-Cassis'], ['2105', 5, 'Thomas', 'Ecume-6-Anis'], ['2106', 6, 'Comptabilite', 'Marais-3-Prune']]
  .forEach(([n, p, qui, mdp], k) => { TEL[n] = { sw: 'sw-etage1', port: p, qui, mdp, mac: '805e.c0a1.2' + (0x100 + k * 7).toString(16) }; });
[['2141', 1, 'Guichet 1', 'Nacre-8-Fenouil'], ['2142', 2, 'Guichet 2', 'Galet-5-Sureau'], ['2143', 3, 'Regie', 'Sillage-1-Thym'], ['2144', 4, 'Securite', 'Phare-6-Olive'], ['2145', 5, 'Direction du stade', 'Balise-3-Poivre'], ['2146', 6, 'Agathe', 'Rayon-29-Cannelle']]
  .forEach(([n, p, qui, mdp], k) => { TEL[n] = { sw: 'sw-stade', port: p, qui, mdp, mac: '805e.c0b4.7' + (0x100 + k * 7).toString(16) }; });

// ================================================================ flux entre les deux sites
// dir : routeur qui les envoie sur la liaison. kbps : débit constant. el : flux TCP qui prend ce qu'il trouve
// (nf connexions, cap : plafond de l'application en kbit/s, null = « tout ce qu'il y a »). ing : port d'entrée du routeur.
const FLOWS = {
  V1: { n: 'Voix, siège vers stade', app: 'voix', dir: 'rt-siege', proto: 'udp', src: '10.10.20.40', sp: 14200, dst: '10.10.140.101', dp: 11780, dscp: 0, codec: 'g711', calls: 5, ing: g('0/0/2') },
  S1: { n: 'Signalisation SIP du serveur', app: 'sig', dir: 'rt-siege', proto: 'udp', src: '10.10.20.40', sp: 5060, dst: '10.10.140.101', dp: 5060, dscp: 0, kbps: 24, ing: g('0/0/2') },
  M1: { n: 'Billetterie, réponses', app: 'metier', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.80', sp: 443, dst: '10.10.40.11', dp: 51544, dscp: 0, el: true, cap: 2500, nf: 10, ing: g('0/0/2') },
  B1: { n: 'Copie de sauvegarde vers le stade', app: 'bkp', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.30', sp: 49822, dst: '10.10.40.30', dp: 873, dscp: 0, el: true, cap: null, nf: 8, ing: g('0/0/2') },
  N1: { n: 'Partage de fichiers', app: 'autre', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.11', sp: 445, dst: '10.10.40.12', dp: 52114, dscp: 0, el: true, cap: 1500, nf: 6, ing: g('0/0/2') },
  V2: { n: 'Voix, stade vers siège', app: 'voix', dir: 'rt-stade', proto: 'udp', src: '10.10.140.101', sp: 11780, dst: '10.10.20.40', dp: 14200, dscp: 46, codec: 'g711', calls: 5, sw: 'sw-stade', ports: [1, 6], ing: g('0/0/1.140') },
  S2: { n: 'Signalisation SIP des téléphones', app: 'sig', dir: 'rt-stade', proto: 'udp', src: '10.10.140.101', sp: 5060, dst: '10.10.20.40', dp: 5060, dscp: 24, kbps: 24, sw: 'sw-stade', ports: [1, 6], ing: g('0/0/1.140') },
  M2: { n: 'Billetterie, demandes', app: 'metier', dir: 'rt-stade', proto: 'tcp', src: '10.10.40.11', sp: 51544, dst: '10.10.20.80', dp: 443, dscp: 0, el: true, cap: 700, nf: 10, sw: 'sw-stade', ports: [11, 12], ing: g('0/0/1.40') },
  E2: { n: 'Vidéo de l\'écran géant', app: 'video', dir: 'rt-stade', proto: 'udp', src: '10.10.40.77', sp: 9000, dst: '10.10.20.77', dp: 9000, dscp: 46, kbps: 4000, sw: 'sw-stade', ports: [20, 20], ing: g('0/0/1.40') },
  C2: { n: 'Copie des images des caméras', app: 'bkp', dir: 'rt-stade', proto: 'tcp', src: '10.10.40.140', sp: 50112, dst: '10.10.20.30', dp: 445, dscp: 0, el: true, cap: null, nf: 8, ing: g('0/0/2') },
  P2: { n: 'Envoi des photos de presse', app: 'autre', dir: 'rt-stade', proto: 'tcp', src: '10.10.40.90', sp: 50480, dst: '198.51.100.25', dp: 443, dscp: 46, el: true, cap: null, nf: 12, sw: 'sw-stade', ports: [21, 21], ing: g('0/0/1.40') },
};
const flowKbps = f => f.el ? 0 : f.app === 'voix' ? f.calls * callBw(f.codec) : f.kbps;

// ================================================================ adresses et noms d'interface
const ip2n = s => { const m = String(s).match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const len2mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const mask2len = m => { const n = ip2n(m); if (n == null) return null; let l = 0, x = n; while (x & 0x80000000) { l++; x = (x << 1) >>> 0; } return x === 0 ? l : null; };
const inNet = (ip, net, l) => (ip2n(ip) & len2mask(l)) >>> 0 === (ip2n(net) & len2mask(l)) >>> 0;
function normIf(t) {
  if (!t) return null; const m = String(t).replace(/\s+/g, '').match(/^(g|gi|gig|giga|gigabit|gigabitethernet)(\d+(?:\/\d+){2}(?:\.\d+)?)$/i);
  return m ? 'GigabitEthernet' + m[2] : null;
}
const shortIf = n => String(n).replace('GigabitEthernet', 'Gi');
const swPort = p => g('1/0/' + p);

// ================================================================ fabrique des équipements
const nif = o => Object.assign({ role: 'empty', ip: null, desc: '', shut: false, speed: 1000000, bw: null, sp: { in: null, out: null }, load: 300 }, o);
const ios = (name, plat, site, ifs) => ({ kind: 'ios', plat, name, host: name, site, ifs, cmaps: {}, pmaps: {}, acls: {}, log: [], saved: true, att: {} });
function mkRouter(name, port) {
  const h = RT[name], ifs = {}; for (const [k, v] of Object.entries(h.ifs)) ifs[k] = nif(v);
  ifs[h.wan].speed = port; return Object.assign(ios(name, 'rt', h.site, ifs), { sla: {}, sched: {}, responder: false, pools: JSON.parse(JSON.stringify(h.pools)) });
}
function mkSwitch(name) {
  const h = SW[name], ifs = {};
  for (let p = 1; p <= 24; p++) {
    const [role, who] = p === 24 ? ['uplink'] : String(h.ports[p] || 'empty').split(':');
    ifs[swPort(p)] = nif({ role, who: who || null, mode: p === 24 ? 'trunk' : 'access', vlan: h.data, vvlan: null, allowed: p === 24 ? [h.data] : null, poe: true, desc: p === 24 ? 'vers ' + h.rt : '' });
  }
  return Object.assign(ios(name, 'sw', h.site, ifs), { sw: true, vlans: Object.assign({}, h.vlans), lldp: false });
}
const mkHost = name => Object.assign({ kind: 'linux', name, host: name, fs: {}, hist: [] }, HOSTS[name], name === 'sonde-stade' ? { iperfSrv: true } : {});

// ================================================================ serveur Asterisk : fichiers de configuration, comptes et appels
const CONF = Q.CONF = {
  pjsip: `; /etc/asterisk/pjsip.conf : les comptes SIP d'Aurora
[transport-udp]
type=transport
protocol=udp
bind=0.0.0.0:5060
allow_reload=yes

; --- modeles : ce qui est commun a tous les postes
[poste](!)
type=endpoint
context=interne
disallow=all
allow=alaw
direct_media=no

[compte](!)
type=auth
auth_type=userpass

[place](!)
type=aor
max_contacts=1
qualify_frequency=60

; --- les postes
`,
  ext: `; /etc/asterisk/extensions.conf : que faire quand on compose un numero ?
[interne]
; un poste, au siege (210x) ou au stade (214x)
exten => _21XX,1,Dial(PJSIP/\${EXTEN},20)
 same => n,Hangup()

; 200 : le groupe de la billetterie
exten => 200,1,Dial(PJSIP/2141&PJSIP/2142,20)
 same => n,Hangup()
`,
};
const compte = Q.compte = (n, qui, mdp) => `[${n}](poste)
auth=${n}
aors=${n}
callerid=${qui} <${n}>
[${n}](compte)
username=${n}
password=${mdp}
[${n}](place)
`;
const PJ = '/etc/asterisk/pjsip.conf', EXT = '/etc/asterisk/extensions.conf';
// lit un fichier .conf d'Asterisk : sections, modèles (!), héritage
function readConf(txt) {
  const out = [], tpl = {}, bad = []; let cur = null;
  String(txt || '').split('\n').forEach((raw, k) => {
    const s = raw.replace(/;.*$/, '').trim(); if (!s) return;
    const m = s.match(/^\[([^\]]*)\]\s*(?:\(([^)]*)\))?\s*(.*)$/);
    if (m) {
      const opt = (m[2] || '').split(',').map(x => x.trim()).filter(Boolean), kv = {}; cur = { name: m[1], tpl: opt.includes('!'), kv, line: k + 1 };
      for (const o of opt) if (o !== '!') { if (tpl[o]) Object.assign(kv, tpl[o].kv); else bad.push({ line: k + 1, t: `Inheritance requested, but category '${o}' does not exist, line ${k + 1} of %f` }); }
      if (cur.tpl) tpl[cur.name] = cur; else out.push(cur); return;
    }
    const e = s.match(/^([A-Za-z0-9_]+)\s*=>?\s*(.*)$/);
    if (!e) { bad.push({ line: k + 1, t: `No '=' (equal sign) in line ${k + 1} of %f` }); return; }
    if (!cur) { bad.push({ line: k + 1, t: `parse error: No category context for line ${k + 1} of %f` }); return; }
    cur.kv[e[1].toLowerCase()] = e[2].trim();
  });
  return { out, bad };
}
function loadPj(txt) {
  const r = readConf(txt), run = { ep: {}, auth: {}, aor: {}, tr: {}, bad: r.bad.map(b => b.t.replace('%f', PJ)) };
  for (const s of r.out) {
    const t = s.kv.type, k = { endpoint: 'ep', auth: 'auth', aor: 'aor', transport: 'tr' }[t];
    if (!k) { run.bad.push(`Could not find sorcery object type for section '${s.name}', type '${t || ''}'`); continue; }
    if (k === 'ep' && s.kv.tos_audio && dscpParse(s.kv.tos_audio) == null && !/^\d+$/.test(s.kv.tos_audio)) { run.bad.push(`Error parsing tos_audio=${s.kv.tos_audio} at line ${s.line} of ${PJ}`); continue; }
    run[k][s.name] = s.kv;
  }
  return run;
}
function loadExt(txt) {
  const ctx = {}; let cur = null, ext = null; String(txt || '').split('\n').forEach((raw, k) => {
    const s = raw.replace(/;.*$/, '').trim(); if (!s) return; const m = s.match(/^\[([^\]]+)\]/); if (m) { cur = ctx[m[1]] = ctx[m[1]] || []; ext = null; return; }
    if (!cur) return; const e = s.match(/^exten\s*=>?\s*([^,\s]+)\s*,\s*(\d+|n)\s*,\s*(.+)$/i), n = s.match(/^same\s*=>?\s*(n|\d+)\s*,\s*(.+)$/i);
    if (e) { let x = cur.find(z => z.num === e[1]); if (!x) { x = { num: e[1], app: [], line: [] }; cur.push(x); } x.app.push(e[3].trim()); x.line.push(k + 1); ext = x; } else if (n && ext) { ext.app.push(n[2].trim()); ext.line.push(k + 1); }
  });
  return ctx;
}
const patRe = p => new RegExp('^' + p.slice(1).replace(/[.*+?^$(){}|\\]/g, c => c === '.' ? '.+' : '\\' + c).replace(/X/gi, '\\d').replace(/Z/gi, '[1-9]').replace(/N/gi, '[2-9]') + '$');
// postes que fait sonner un numéro composé dans un contexte
function dial(L, ctx, num) {
  const l = L.D['srv-ipbx'].run.ctx[ctx] || []; const x = l.find(z => z.num === num) || l.find(z => z.num[0] === '_' && patRe(z.num).test(num)); if (!x) return null;
  const d = x.app.find(a => /^Dial\(/i.test(a)); if (!d) return [];
  return d.replace(/^Dial\(/i, '').split(',')[0].replace(/\)$/, '').split('&').map(t => t.trim().replace(/\$\{EXTEN\}/g, num)).filter(t => /^PJSIP\//i.test(t)).map(t => t.slice(6));
}
function reloadPj(L) { const h = L.D['srv-ipbx'], r = loadPj(h.fs[PJ]); Object.assign(h.run, r); h.run.dirty = false; return r.bad; }
function reloadExt(L) { const h = L.D['srv-ipbx']; h.run.ctx = loadExt(h.fs[EXT]); }

// ================================================================ téléphones : alimentation, VLAN, adresse, enregistrement
const vlOn = (d, v) => !!d.vlans[v];
function telState(L, n) {
  const t = L.P[n]; if (!t || t.off) return { on: false, why: 'débranché' }; const d = L.D[t.sw], i = d.ifs[swPort(t.port)], h = SW[t.sw], r = L.D[h.rt], up = d.ifs[UP];
  if (i.shut) return { on: false, why: 'port éteint' }; if (!i.poe) return { on: false, why: 'pas de courant' };
  const voix = d.lldp && i.vvlan && vlOn(d, i.vvlan), v = voix ? i.vvlan : i.vlan, o = { on: true, vlan: v, voix };
  const pass = !up.shut && up.mode === 'trunk' && (!up.allowed || up.allowed.includes(v)) && vlOn(d, v); if (!pass) return Object.assign(o, { why: 'VLAN coupé avant le routeur' });
  const gw = Object.values(r.ifs).find(x => x.dot1q === v && x.ip && !x.shut); if (!gw || r.ifs[g('0/0/1')].shut) return Object.assign(o, { why: 'pas de passerelle' });
  const [gip, gl] = gw.ip.split('/'), base = gip.split('.').slice(0, 3).join('.');
  if (v !== h.data && !Object.values(r.pools).some(p => p.net && inNet(gip, p.net, p.len) && p.gw === gip)) return Object.assign(o, { why: 'pas de serveur DHCP dans ce VLAN' });
  return Object.assign(o, { ip: base + '.' + (v === h.data ? (+gl === 25 ? 60 : 160) + t.port : 100 + t.port), gw: gip });
}
function regState(L, n) {
  const s = telState(L, n), t = L.P[n], h = L.D['srv-ipbx']; if (!s.ip) return Object.assign(s, { reg: false });
  if (h.stopped) return Object.assign(s, { reg: false, why: 'Asterisk est arrêté' });
  const ep = h.run.ep[n]; if (!ep) return Object.assign(s, { reg: false, why: 'compte inconnu', log: 'No matching endpoint found' });
  const a = h.run.auth[ep.auth]; if (ep.auth && (!a || a.username !== n || a.password !== t.mdp)) return Object.assign(s, { reg: false, why: 'mot de passe refusé', log: 'Failed to authenticate' });
  const o = h.run.aor[ep.aors]; if (!o || !(+o.max_contacts >= 1) || ep.aors !== n) return Object.assign(s, { reg: false, why: 'aucune place pour ce compte', log: 'aor' });
  return Object.assign(s, { reg: true });
}

// ================================================================ création, sauvegarde
/* spec.net = { ios: { nom: 'config' }, port: kbit/s du port vers l'opérateur, wan: { cir, buf }, flows: { V1: {…}, B1: null },
   tel: { 2146: {…} }, sans: ['2146'] comptes absents du serveur, pj: texte ajouté, tpl: fn(texte) => texte, ext, init(L) } */
function createLab(spec) {
  const net = (typeof (spec || {}).net === 'function' ? spec.net() : (spec || {}).net) || {}, port = net.port || 10000;
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, F: {}, P: {}, wan: Object.assign({ cir: 1e9, buf: 220, nom: '10 Mbit/s' }, net.wan || {}), quiet: true, c: null };
  for (const n of Object.keys(RT)) L.D[n] = mkRouter(n, port); for (const n of Object.keys(SW)) L.D[n] = mkSwitch(n); for (const n of Object.keys(HOSTS)) L.D[n] = mkHost(n);
  for (const n of new Set(Object.keys(TEL).concat(Object.keys(net.tel || {})))) L.P[n] = Object.assign({}, TEL[n], (net.tel || {})[n]);
  for (const [n, t] of Object.entries(L.P)) { const i = L.D[t.sw].ifs[swPort(t.port)]; if (i.role === 'empty') { i.role = 'tel'; i.who = n; } }
  for (const [id, f] of Object.entries(FLOWS)) { const o = (net.flows || {})[id]; if (o === undefined || o === null) continue; L.F[id] = Object.assign({ id }, f, o); }
  const h = L.D['srv-ipbx']; let pj = CONF.pjsip + Object.entries(TEL).filter(([n]) => !(net.sans || ['2146']).includes(n)).map(([n, t]) => compte(n, t.qui, t.mdp)).join('\n') + (net.pj || '');
  if (net.tpl) pj = net.tpl(pj); h.fs = { [PJ]: pj, [EXT]: net.ext || CONF.ext }; h.run = { ep: {}, auth: {}, aor: {}, tr: {}, ctx: {} }; reloadPj(L); reloadExt(L);
  for (const [n, cfg] of Object.entries(net.ios || {})) Q.boot(L, n, cfg);
  if (net.init) net.init(L);
  for (const d of Object.values(L.D)) if (d.kind === 'ios') { d.log = []; d.att = {}; d.saved = Q.sig(L, d); }
  L.quiet = false; L.t = 0; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.ev = []; return L;
}
const snapshot = L => JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, F: L.F, P: L.P, wan: L.wan });
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L; L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.F = s.F || L.F; L.P = s.P || L.P; L.wan = s.wan || L.wan;
  compute(L); for (const r of Object.values(L.R)) r.out.length = 0; return L;
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 250) L.ev.splice(0, L.ev.length - 250); };
function emit(L, dn, line) { const d = L.D[dn]; if (!d) return; if (d.log) { d.log.push(line); if (d.log.length > 120) d.log.splice(0, d.log.length - 120); } if (!L.quiet && L.R[dn]) L.R[dn].out.push(line); }
function tick(L, dt) { L.t += Math.max(0, Math.min(dt, 5000)) / 1000; return false; }
const two = n => String(n).padStart(2, '0');
const T0 = Date.UTC(2028, 2, 6, 13, 2, 0); // lundi 6 mars 2028, 14 h 02 à Paris
const clk = L => { const d = new Date(T0 + Math.floor(L.t) * 1000 + 3600000); return { h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: (L.seq * 137) % 1000 }; };
const hms = L => { const c = clk(L); return `${two(c.h)}:${two(c.m)}:${two(c.s)}`; };
const stamp = L => `*Mar  6 ${hms(L)}.${String(clk(L).ms).padStart(3, '0')}`;

// ================================================================ listes de filtrage et classes : ce flux correspond-il ?
function aclAddrMatch(a, ip) { if (!a || a.any) return true; const n = ip2n(ip); if (n == null) return false; const w = a.w >>> 0; return ((n & ~w) >>> 0) === ((a.n & ~w) >>> 0); }
function aclPortMatch(p, port) {
  if (!p) return true; if (port == null) return false; if (p.op === 'eq') return p.v.includes(port); if (p.op === 'neq') return !p.v.includes(port);
  if (p.op === 'gt') return port > p.v[0]; if (p.op === 'lt') return port < p.v[0]; return port >= p.v[0] && port <= p.v[1];
}
function aclEval(acl, f, dscp) {
  if (!acl) return false;
  for (const r of acl.rules) {
    if (r.remark || (r.proto !== 'ip' && r.proto !== f.proto) || !aclAddrMatch(r.src, f.src) || !aclAddrMatch(r.dst, f.dst) || !aclPortMatch(r.sport, f.sp) || !aclPortMatch(r.dport, f.dp) || (r.dscp != null && r.dscp !== dscp)) continue;
    return r.act === 'permit';
  }
  return false;
}
const matchOne = (d, m, f, dscp) => m.t === 'any' ? true : m.t === 'dscp' ? m.v.includes(dscp) : m.t === 'acl' ? aclEval(d.acls[m.v], f, dscp) : false;
function cmapMatch(d, name, f, dscp) {
  if (name === 'class-default') return true; const cm = d.cmaps[name]; if (!cm) return false;
  if (!cm.m.length) return false; const r = cm.m.map(m => matchOne(d, m, f, dscp)); return cm.any ? r.some(Boolean) : r.every(Boolean);
}
const mkPolClass = name => ({ name, prio: null, bw: null, bwr: null, fq: false, ql: null, police: null, set: null, shape: null, child: null });
const polClasses = pm => pm.cls.find(c => c.name === 'class-default') ? pm.cls : pm.cls.concat([mkPolClass('class-default')]);
const isQueuing = c => !!(c.prio || c.bw || c.bwr || c.fq || c.ql || c.shape || c.child);
const polHasQueuing = (d, name) => !!d.pmaps[name] && polClasses(d.pmaps[name]).some(isQueuing);
// marquage à l'entrée d'un port : première classe qui correspond, puis set
function markIn(d, i, f, dscp) { const pm = i && i.sp.in && d.pmaps[i.sp.in]; if (!pm) return { d: dscp, cls: null }; const c = polClasses(pm).find(x => cmapMatch(d, x.name, f, dscp)); return { d: c && c.set != null ? c.set : dscp, cls: c }; }
// un switch Catalyst 9000 garde l'étiquette reçue, sauf si une politique d'entrée la réécrit
function accFlow(L, f, dscp) { if (!f.sw) return dscp; const d = L.D[f.sw]; let out = dscp; for (let p = f.ports[0]; p <= f.ports[1]; p++) { const i = d.ifs[swPort(p)]; if (i.role === 'empty' || i.shut) continue; const v = markIn(d, i, f, dscp).d; if (v !== dscp) out = v; } return out; }
// ================================================================ modèle de files d'attente
const MSS = 1460, PKT = 1500;
const ser = C => PKT * 8 / C * 1000;                       // sérialisation d'un paquet de 1500 octets (ms)
const qlDefault = r => Math.max(64, Math.round(r * 0.05 / (PKT * 8)));  // IOS-XE : 50 ms au débit de la classe
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// taux de perte qui ramène une connexion TCP Reno/CUBIC au débit thr (formule de Mathis) ; rtt en ms
const mathis = (rttMs, thr) => thr <= 0 ? 0.2 : clamp(Math.pow(1.22 * MSS * 8 / ((rttMs / 1000) * thr), 2), 0.00005, 0.1);
// partage pondéré avec demandes (remplissage par niveau)
function waterfill(cls, R) {
  let rem = R; cls.forEach(c => { c.a = Math.min(c.d, c.g || 0); rem -= c.a; });
  if (rem < 0) { const tot = cls.reduce((s, c) => s + c.a, 0) || 1; cls.forEach(c => { c.a = c.a * R / tot; }); return; }
  let act = cls.filter(c => c.a < c.d && c.w > 0);
  for (let k = 0; k < 40 && rem > 1 && act.length; k++) {
    const W = act.reduce((s, c) => s + c.w, 0); let used = 0; const sat = [];
    act.forEach(c => { const give = rem * c.w / W; const need = c.d - c.a; if (need <= give) { c.a = c.d; used += need; sat.push(c); } });
    if (!sat.length) { act.forEach(c => { c.a += rem * c.w / W; }); rem = 0; break; }
    rem -= used; act = act.filter(c => !sat.includes(c));
  }
}
const itemDemand = it => it.el ? (it.ecap == null ? Infinity : it.ecap) : it.kin;
// partage d'un débit entre flux TCP élastiques (poids = nombre de connexions)
function shareElastic(els, avail) {
  const cls = els.map(it => ({ it, d: it.ecap == null ? Infinity : it.ecap, g: 0, w: it.nf || 1 }));
  waterfill(cls, Math.max(0, avail)); cls.forEach(c => { c.it.thrR = c.a; });
}
// file d'une classe (ou FIFO d'interface) : délai, gigue et pertes pour un débit alloué a
function classQueue(items, a, cl, C) {
  const inel = items.filter(it => !it.el), els = items.filter(it => it.el);
  const I = inel.reduce((s, it) => s + it.kin, 0), E = els.reduce((s, it) => s + itemDemand(it), 0), D = I + E;
  const ql = cl && cl.ql || qlDefault(a || C);
  const res = { ql, a, D, depth: 0, backlog: false };
  if (a <= 0) {
    items.forEach(it => { it.lossR = 1; it.qR = 0; it.jR = 0; it.thrR = 0; it.pR = 0.2; });
    res.light = { q: 0, j: 0, loss: 1 }; res.depth = ql; return res;
  }
  if (D <= a * 0.97) {
    const u = D / a, q = ser(C) * (1 + 2 * u * u) + 0.2;
    items.forEach(it => { it.qR = q; it.jR = q * 0.5; it.lossR = it.lossPol || 0; it.pR = 0; if (it.el) it.thrR = it.ecap; });
    res.light = { q, j: q * 0.5, loss: 0 }; return res;
  }
  res.backlog = true;
  if (cl && cl.fq) {
    // fair-queue : partage max-min entre flux, les petits flux sont servis sans attendre derrière les gros
    const sub = [];
    inel.forEach(it => { const n = it.calls || 1; for (let k = 0; k < n; k++) sub.push({ it, d: it.kin / n, g: 0, w: 1 }); });
    els.forEach(it => { const n = it.nf || 1; for (let k = 0; k < n; k++) sub.push({ it, d: it.ecap == null ? Infinity : it.ecap / n, g: 0, w: 1 }); });
    waterfill(sub, a);
    const n = sub.length, qL = Math.min(12, n * PKT * 8 / a * 1000 * 0.25) + ser(C), qE = Math.min(600, ql * 0.6 * PKT * 8 / a * 1000);
    inel.forEach(it => { const got = sub.filter(s => s.it === it).reduce((s, x) => s + x.a, 0); const ls = it.kin > 0 ? clamp(1 - got / it.kin, 0, 1) : 0;
      it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = ls > 0.001 ? qE : qL; it.jR = ls > 0.001 ? qE * 0.4 : qL * 0.6; it.pR = 0; });
    els.forEach(it => { it.thrR = sub.filter(s => s.it === it).reduce((s, x) => s + x.a, 0);
      if (it.ecap != null && it.thrR >= it.ecap * 0.995) { it.qR = qL; it.jR = qL * 0.6; it.pR = 0; it.lossR = 0; return; }
      it.qR = qE; it.jR = qE * 0.4; const pf = it.thrR / (it.nf || 1); it.pR = mathis(2 * prop + qE, pf); it.lossR = it.pR; });
    res.light = { q: qL, j: qL * 0.6, loss: 0 }; res.depth = Math.round(ql * 0.6); return res;
  }
  const qpk = ql * 0.9;
  const q = Math.min(2000, qpk * PKT * 8 / a * 1000), j = q * 0.45;
  res.depth = Math.round(qpk);
  if (I >= a) {
    const ls = 1 - a / I;
    inel.forEach(it => { it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = j; it.pR = 0; });
    els.forEach(it => { it.thrR = 0; it.qR = q; it.jR = j; it.pR = 0.2; it.lossR = 0.2; });
    res.light = { q, j, loss: ls }; return res;
  }
  shareElastic(els, a - I);
  let pmax = 0;
  const unc = els.filter(it => !(it.ecap != null && it.thrR >= it.ecap * 0.995));
  unc.forEach(it => { const pf = it.thrR / (it.nf || 1); it.pR = mathis(2 * prop + q, pf); pmax = Math.max(pmax, it.pR); });
  els.forEach(it => { if (!unc.includes(it)) it.pR = pmax; it.lossR = it.pR; it.qR = q; it.jR = j; });
  const li = els.length ? Math.min(0.08, pmax * 4 + 0.015) : 0;
  inel.forEach(it => { it.lossR = 1 - (1 - li) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = j; it.pR = 0; });
  res.light = { q, j, loss: li }; return res;
}
// police (seau à jetons) : conform → transmit, exceed → drop ou remarquage
function applyPolice(items, pol, C) {
  const P = pol.pct != null ? C * pol.pct / 100 : pol.cir;
  const I = items.filter(it => !it.el).reduce((s, it) => s + it.kin, 0);
  const els = items.filter(it => it.el), E = els.reduce((s, it) => s + itemDemand(it), 0), D = I + E;
  const st = { P, off: D, conf: Math.min(D, P), exc: Math.max(0, D - P), act: pol.exceed };
  if (D <= P) return st;
  if (pol.exceed.a === 'drop') {
    if (I >= P) { const ls = 1 - P / I; items.forEach(it => { if (it.el) it.ecap = 0; else { it.lossPol = 1 - (1 - (it.lossPol || 0)) * (1 - ls); it.kin *= (1 - ls); } }); }
    else {
      // TCP face à un policer : rafales coupées net, le débit utile plafonne vers 75 % du reste
      const share = (P - I) * 0.75; const cls = els.map(it => ({ it, d: it.ecap == null ? Infinity : it.ecap, g: 0, w: it.nf || 1 })); waterfill(cls, share);
      cls.forEach(c => { c.it.ecap = c.a; c.it.polDrop = true; });
      items.filter(it => !it.el).forEach(it => { if (els.length) { it.lossPol = 1 - (1 - (it.lossPol || 0)) * 0.96; it.kin *= 0.96; } });
    }
    st.exc = Math.max(0, D - P);
  } else if (pol.exceed.a === 'set-dscp-transmit') {
    const frac = 1 - P / D; items.forEach(it => { it.remark = { to: pol.exceed.v, frac }; });
  }
  return st;
}
// une politique (récursive) appliquée à un débit C
function runPol(d, pname, C, items, depth) {
  const pm = d.pmaps[pname]; const node = { name: pname, C, classes: [] };
  if (!pm || depth > 2) { const r = classQueue(items, C, null, C); node.fifo = r; return node; }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [], a: 0, child: null, pst: null }));
  items.forEach(it => { const k = cls.find(c => cmapMatch(d, c.name, it.f, it.d)); (k || cls[cls.length - 1]).items.push(it); it.path = (it.path ? it.path + ' > ' : '') + (k || cls[cls.length - 1]).name; });
  for (const c of cls) {
    if (c.cl.set != null) c.items.forEach(it => { it.d = c.cl.set; });
    if (c.cl.police) c.pst = applyPolice(c.items, c.cl.police, C);
  }
  const queuing = cls.some(c => isQueuing(c.cl));
  if (!queuing) { node.fifo = classQueue(items, C, null, C); node.classes = cls; return node; }
  // demandes
  cls.forEach(c => { c.D = c.items.reduce((s, it) => s + itemDemand(it), 0); if (c.cl.shape) c.D = Math.min(c.D, c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg); });
  const tot = cls.reduce((s, c) => s + c.D, 0), cong = tot > C;
  let served = 0;
  for (const c of cls.filter(x => x.cl.prio)) {
    const pr = c.cl.prio; const rate = pr.kbps ? pr.kbps * 1000 : pr.pct ? C * pr.pct / 100 : Infinity;
    const s = Math.min(c.D, cong ? rate : c.D, C - served); c.a = s; served += s; c.prate = rate;
    const ls = c.D > 0 ? clamp(1 - s / c.D, 0, 1) : 0; const q = ser(C) + 0.4;
    c.items.forEach(it => { if (it.el) { it.thrR = it.ecap == null ? s / Math.max(1, c.items.length) : Math.min(it.ecap, s); it.lossR = ls; it.pR = ls > 0 ? 0.05 : 0; } else it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = 0.6; });
    c.light = { q, j: 0.6, loss: ls }; c.q = { ql: 512, depth: 0, D: c.D, a: s };
  }
  const R = Math.max(0, C - served);
  const np = cls.filter(x => !x.cl.prio);
  const pctW = np.some(c => c.cl.bwr && c.cl.bwr.pct != null), ratW = np.some(c => c.cl.bwr && c.cl.bwr.ratio != null);
  const sumPct = np.reduce((s, c) => s + (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : 0), 0), nUn = np.filter(c => !(c.cl.bwr && c.cl.bwr.pct != null)).length;
  np.forEach(c => {
    c.d = c.D; c.g = c.cl.bw ? (c.cl.bw.kbps ? c.cl.bw.kbps * 1000 : C * c.cl.bw.pct / 100) : 0;
    c.w = pctW ? (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : Math.max(0.5, (100 - sumPct) / Math.max(1, nUn))) : ratW ? (c.cl.bwr && c.cl.bwr.ratio != null ? c.cl.bwr.ratio : 1) : 1;
  });
  waterfill(np, R);
  for (const c of np) {
    if (c.cl.child) { const sub = runPol(d, c.cl.child, c.cl.shape ? Math.min(c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg, C) : Math.max(c.a, 1), c.items, depth + 1); c.child = sub; continue; }
    let cap = c.cl.shape ? Math.min(c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg, c.a) : c.a;
    if (c.D > 0 && c.a >= c.D * 0.999 && !c.cl.shape) cap = Math.max(c.a, c.D / 0.7);
    const r = classQueue(c.items, cap, c.cl, C); c.q = r; c.light = r.light;
  }
  node.classes = cls; return node;
}
// étage opérateur : CIR du lien EVC, file profonde si on lui envoie plus que le contrat
function providerStage(L, items) {
  const cir = L.wan.cir, buf = L.wan.buf;
  const inel = items.filter(it => !it.el), els = items.filter(it => it.el);
  const I = inel.reduce((s, it) => s + it.kin * (1 - it.lossR), 0);
  const Ed = els.reduce((s, it) => s + (it.thrR == null ? 0 : it.thrR), 0);
  const st = { cir, S: I + Ed, bloat: false, q: 0, j: 0, loss: 0 };
  if (I + Ed <= cir * 0.985) { items.forEach(it => { it.qP = 0.1; it.jP = 0.1; it.lossP = 0; it.thr = it.el ? it.thrR : it.kin * (1 - it.lossR); }); return st; }
  st.bloat = true; st.q = buf; st.j = buf * 0.18;
  if (I >= cir) {
    const ls = 1 - cir / I; st.loss = ls;
    inel.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = ls; it.thr = it.kin * (1 - it.lossR) * (1 - ls); });
    els.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = 0.2; it.thr = 0; });
    return st;
  }
  const cl = els.map(it => ({ it, d: it.thrR, g: 0, w: it.nf || 1 })); waterfill(cl, cir - I);
  let pmax = 0;
  cl.forEach(c => { const it = c.it; it.thr = c.a; it.qP = buf; it.jP = st.j; it.lossP = mathis(2 * prop + buf, c.a / (it.nf || 1)); pmax = Math.max(pmax, it.lossP); });
  st.loss = Math.min(0.03, pmax * 2 + 0.005);
  inel.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = st.loss; it.thr = it.kin * (1 - it.lossR) * (1 - st.loss); });
  return st;
}
// qualité vocale : modèle E simplifié (G.107) + tampon de gigue adaptatif
function voiceScore(codec, qms, jms, loss) {
  const c = CODEC[codec] || CODEC.g711;
  const jb = clamp(2.2 * jms, 20, 160), late = 2.2 * jms > 160 ? clamp((2.2 * jms - 160) / (4 * jms), 0, 0.3) : 0;
  const tot = 1 - (1 - loss) * (1 - late);
  const d = prop + qms + jb + 25 + (codec === 'g729' ? 10 : 0);
  const Ppl = tot * 100, ie = c.ie + (95 - c.ie) * Ppl / (Ppl + c.bpl);
  const Id = 0.024 * d + (d > 177.3 ? 0.11 * (d - 177.3) : 0);
  const R = clamp(93.2 - Id - ie, 0, 100);
  const mos = R <= 0 ? 1 : Math.min(c.max, 1 + 0.035 * R + 7e-6 * R * (R - 60) * (100 - R));
  return { mos: Math.round(mos * 100) / 100, R: Math.round(R * 10) / 10, icpif: Math.max(1, Math.round(Id + ie)), d: Math.round(d), late, jb: Math.round(jb), loss: tot };
}

// ================================================================ calcul complet du réseau
const wanOf = d => RT[d.name || d].wan, peerOf = rn => RT[rn].peer;
const effRate = (d, pname, C) => { const pm = d.pmaps[pname]; let r = C; if (pm) for (const c of polClasses(pm)) if (c.name === 'class-default') { if (c.shape) r = Math.min(r, shapeRate(c, C)); if (c.police && !isQueuing(c)) r = Math.min(r, c.police.cir); } return r; };
const shapeRate = (cl, C) => Math.round(cl.shape.pct != null ? C * cl.shape.pct / 100 : cl.shape.avg);
// si le goulot est chez l'opérateur, TCP s'y cale : les flux « sans plafond » n'offrent au routeur que leur part du contrat
function downstreamCap(L, mine, eff) {
  if (eff <= L.wan.cir * 0.985) return; const unc = mine.filter(it => it.el && it.ecap == null); if (!unc.length) return;
  const fixed = mine.reduce((s, it) => s + (it.el ? (it.ecap == null ? 0 : it.ecap) : it.kin), 0), room = Math.max(L.wan.cir * 0.05, L.wan.cir * 1.03 - fixed), nf = unc.reduce((s, it) => s + (it.nf || 1), 0);
  unc.forEach(it => { it.ecap = room * (it.nf || 1) / nf; });
}
// étiquettes posées par le serveur Asterisk : tos_audio des postes du stade, tos du transport
function ipbxTos(L, f) {
  if (f.force != null) return f.force;
  const h = L.D['srv-ipbx'], v = x => { const n = x == null ? 0 : /^\d+$/.test(x) ? +x >> 2 : dscpParse(x); return n || 0; };
  if (f.id === 'V1') { const l = Object.keys(L.P).filter(n => L.P[n].sw === 'sw-stade' && h.run.ep[n]).map(n => v(h.run.ep[n].tos_audio)); return l.length ? Math.min(...l) : 0; }
  if (f.id === 'S1') { const t = Object.values(h.run.tr)[0]; return t ? v(t.tos) : 0; } return f.dscp;
}
function compute(L) {
  const c = { fl: {}, eg: {}, ing: {} }, items = [];
  const tel = Object.keys(L.P).find(n => L.P[n].sw === 'sw-stade'), ts = tel && telState(L, tel), voixSt = !ts || !ts.ip || ts.vlan === SW['sw-stade'].voix;
  for (const f of Object.values(L.F)) {
    const r = L.D[f.dir]; if (ts && ts.ip && (f.app === 'voix' || f.app === 'sig')) { if (f.dir === 'rt-siege') f.dst = ts.ip; else { f.src = ts.ip; f.ing = voixSt ? g('0/0/1.140') : g('0/0/1.40'); } }
    const it = { f, id: f.id, el: !!f.el, nf: f.nf || 1, calls: f.app === 'voix' ? f.calls : 1, kin: flowKbps(f) * 1000, ecap: f.el ? (f.cap == null ? null : f.cap * 1000) : null, lossPol: 0 };
    it.d0 = ipbxTos(L, f); it.d = it.dAcc = accFlow(L, f, it.d0); const ing = r.ifs[f.ing], m = ing ? markIn(r, ing, f, it.d) : { d: it.d }; it.d = it.dIn = m.d; it.inCl = m.cls ? m.cls.name : null; items.push(it);
  }
  for (const rn of Object.keys(RT)) { // limitation éventuelle à l'entrée d'un routeur, classe par classe
    const r = L.D[rn]; for (const [ifn, i] of Object.entries(r.ifs)) { const pm = i.sp.in && r.pmaps[i.sp.in]; if (!pm) continue; const mine = items.filter(it => it.f.dir === rn && it.f.ing === ifn);
      c.ing[rn + '|' + ifn] = polClasses(pm).map(cl => { const l = mine.filter(it => it.inCl === cl.name); return { name: cl.name, cl, items: l, pst: cl.police ? applyPolice(l, cl.police, i.speed * 1000) : null }; }); }
  }
  for (const rn of Object.keys(RT)) {
    const mine = items.filter(it => it.f.dir === rn), r = L.D[rn], w = r.ifs[wanOf(r)], other = L.D[peerOf(rn)], C = w.speed * 1000, down = w.shut || other.ifs[wanOf(other)].shut; let node, prov;
    if (down) { mine.forEach(it => { Object.assign(it, { lossR: 1, qR: 0, jR: 0, thrR: 0, dWan: it.d, qP: 0, jP: 0, lossP: 1, thr: 0 }); }); node = { down: true, classes: [] }; prov = { cir: L.wan.cir, S: 0, bloat: false, q: 0, j: 0, loss: 1 }; }
    else { const pn = w.sp.out && r.pmaps[w.sp.out] ? w.sp.out : null; downstreamCap(L, mine, pn ? effRate(r, pn, C) : C); node = pn ? runPol(r, pn, C, mine, 0) : { fifo: classQueue(mine, C, null, C), name: null, C, classes: [] }; mine.forEach(it => { it.dWan = it.d; }); prov = providerStage(L, mine); }
    c.eg[rn] = { node, prov, C, items: mine };
  }
  for (const it of items) {
    const q = (it.qR || 0) + (it.qP || 0), j = (it.jR || 0) + (it.jP || 0), loss = 1 - (1 - (it.lossR || 0)) * (1 - (it.lossP || 0)), f = it.f;
    const o = { id: it.id, n: f.n, app: f.app, dir: f.dir, d0: it.d0, dAcc: it.dAcc, dIn: it.dIn, dWan: it.dWan, path: it.path || 'file unique', kbps: it.el ? null : flowKbps(f), thr: Math.round((it.thr || 0) / 1000), loss, q: Math.round(q * 10) / 10, j: Math.round(j * 10) / 10, el: it.el };
    if (f.app === 'voix') Object.assign(o, voiceScore(f.codec, q, j, loss)); c.fl[it.id] = o;
  }
  L.c = c; return c;
}
// sonde de mesure : un petit flux étiqueté qui suit le même chemin que les autres, sans rien perturber
function probe(L, o) {
  if (!L.c) compute(L); const rn = o.dir, r = L.D[rn], f = { proto: o.proto || 'udp', src: o.src, dst: o.dst, sp: o.sp || 50000, dp: o.dp || 5201 }; let d = o.dscp;
  if (o.sw) d = markIn(L.D[o.sw], L.D[o.sw].ifs[swPort(o.port)], f, d).d; if (o.ing) d = markIn(r, r.ifs[o.ing], f, d).d;
  const eg = L.c.eg[rn]; if (eg.node.down) return { loss: 1, q: 0, j: 0, d, path: 'liaison coupée' };
  let node = eg.node, light = null, dd = d; const path = [];
  for (let k = 0; k < 3 && node; k++) {
    if (node.fifo && !node.classes.length) { light = node.fifo.light; path.push('file unique'); break; }
    const cl = node.classes.find(x => cmapMatch(r, x.name, f, dd)) || node.classes[node.classes.length - 1]; path.push(cl.name); if (cl.cl.set != null) dd = cl.cl.set;
    if (node.fifo) { light = node.fifo.light; break; } if (cl.child) { node = cl.child; continue; } light = cl.light; break;
  }
  light = light || { q: 1, j: .5, loss: 0 }; const p = eg.prov, b = p.bloat;
  return { q: light.q + (b ? p.q : .1), j: light.j + (b ? p.j : .1), loss: 1 - (1 - light.loss) * (1 - (b ? p.loss : 0)), d: dd, dIn: d, path: path.join(' > ') };
}
// aller et retour entre deux machines, une par site
function rtProbe(L, a, b, dscp, o = {}) {
  const out = h => ({ dir: h.site === 'siege' ? 'rt-siege' : 'rt-stade', src: h.ip, sw: h.sw, port: h.port, ing: h.sw ? g('0/0/1.40') : g('0/0/2') });
  const go = probe(L, Object.assign({ dscp, dst: b.ip }, out(a), o)), back = probe(L, Object.assign({ dscp: go.d, dst: a.ip }, out(b), o));
  return { go, back, rtt: 2 * prop + go.q + back.q + .4, j: go.j + back.j, loss: 1 - (1 - go.loss) * (1 - back.loss) };
}

// ================================================================ affichages IOS : outils
const R = S => S.L.D[S.rn], INC = '% Incomplete command.';
const num = (w, lo, hi) => { if (w == null || !/^\d+$/.test(w)) return null; const v = +w; return v >= lo && v <= hi ? v : null; };
const per = l => l < 60 ? l + ' second' : l / 60 + ' minute';
const fmtRate = b => { const v = Math.round(b / 1000) * 1000; return v === 0 ? '0000' : String(v); };
const pktSize = it => it.f.app === 'voix' ? 218 : it.f.app === 'sig' ? 420 : it.f.app === 'video' ? 1316 : 1400;
const offered = it => it.el ? (it.thr || 0) * (1 + (it.pR || 0)) : flowKbps(it.f) * 1000;
const dropped = it => it.el ? (it.thr || 0) * (it.pR || 0) : flowKbps(it.f) * 1000 * (it.lossR || 0);
const fmtVl = l => { const s = [...new Set(l)].sort((a, b) => a - b), o = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(j > i + 1 ? s[i] + '-' + s[j] : j === i + 1 ? s[i] + ',' + s[j] : s[i]); i = j; } return o.join(','); };
const ldOf = (d, key) => { const i = d.ifs[key.split('|')[0]]; return i ? i.load : 300; };
function matchLines(d, name) {
  if (name === 'class-default') return ['Match: any '];
  const cm = d.cmaps[name]; if (!cm) return [];
  return cm.m.map(m => 'Match: ' + (m.t === 'dscp' ? ' dscp ' + m.v.map(v => `${dscpName(v)} (${v})`).join(' ') : m.t === 'acl' ? 'access-group name ' + m.v : 'any '));
}
function policeLines(L, d, key, c, ind, el) {
  const p = c.cl.police, st = c.pst || { P: p.cir || 0, conf: 0, exc: 0 };
  const cir = Math.round(st.P), bc = p.bc || Math.round(cir / 32);
  const cf = Math.round(st.conf / 8 * el), ex = Math.round(st.exc / 8 * el);
  const act = a => a.a === 'set-dscp-transmit' ? `set-dscp-transmit ${dscpName(a.v)}` : a.a;
  return [`${ind}police:`, `${ind}    cir ${cir} bps, bc ${bc} bytes`, `${ind}  conformed ${Math.round(cf / 1200)} packets, ${cf} bytes; actions:`, `${ind}    ${act(p.conform)} `,
    `${ind}  exceeded ${Math.round(ex / 1200)} packets, ${ex} bytes; actions:`, `${ind}    ${act(p.exceed)} `, `${ind}  conformed ${fmtRate(st.conf)} bps, exceeded ${fmtRate(st.exc)} bps`];
}
function classBlock(L, d, key, c, C, ind) {
  const out = []; const el = Math.max(0, L.t - (d.att[key] || 0)) + 30;
  const off = c.items.reduce((s, it) => s + offered(it), 0), dr = c.items.reduce((s, it) => s + dropped(it), 0);
  const tb = Math.round(off / 8 * el), tp = c.items.reduce((s, it) => s + Math.round(offered(it) / 8 * el / pktSize(it)), 0);
  const cm = d.cmaps[c.name]; const typ = c.name === 'class-default' ? 'match-any' : cm && cm.any ? 'match-any' : 'match-all';
  out.push('', `${ind}Class-map: ${c.name} (${typ})  `, `${ind}  ${tp} packets, ${tb} bytes`, `${ind}  ${per(ldOf(d, key))} offered rate ${fmtRate(off)} bps, drop rate ${fmtRate(dr)} bps`);
  matchLines(d, c.name).forEach(m => out.push(`${ind}  ${m}`));
  const cl = c.cl; const i2 = ind + '  ';
  if (cl.set != null) out.push(`${i2}QoS Set`, `${i2}  dscp ${dscpName(cl.set)}`, `${i2}    Marker statistics: Disabled`);
  if (cl.police) out.push(...policeLines(L, d, key, c, i2, el));
  if (cl.prio) {
    const rate = cl.prio.kbps ? cl.prio.kbps : cl.prio.pct ? Math.round(C * cl.prio.pct / 100 / 1000) : null;
    const bd = Math.round(dr / 8 * el / Math.max(1, pktSize(c.items[0] || { f: { app: 'voix', codec: 'g711' } })));
    if (rate) out.push(`${i2}Priority: ${cl.prio.pct ? cl.prio.pct + '% (' + rate + ' kbps)' : rate + ' kbps'}, burst bytes ${Math.round(rate * 1000 * 0.2 / 8)}, b/w exceed drops: ${bd}`, '');
    else out.push(`${i2}Priority: Strict, b/w exceed drops: 0`, '');
    if (cl.prio.level) out.push(`${i2}Priority Level: ${cl.prio.level} `);
  } else if (isQueuing(cl) && !cl.child) {
    const q = c.q || { ql: 64, depth: 0 }; const tdp = c.items.reduce((s, it) => s + Math.round(dropped(it) / 8 * el / pktSize(it)), 0);
    const ob = c.items.reduce((s, it) => s + (it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))), 0);
    out.push(`${i2}Queueing`, `${i2}queue limit ${q.ql} packets`, (cl.fq ? `${i2}(queue depth/total drops/no-buffer drops/flowdrops) ${q.backlog ? q.depth : 0}/${tdp}/0/${tdp}` : `${i2}(queue depth/total drops/no-buffer drops) ${q.backlog ? q.depth : 0}/${tdp}/0`), `${i2}(pkts output/bytes output) ${Math.max(0, tp - tdp)}/${Math.round(ob / 8 * el)}`);
    if (cl.shape && !cl.child) out.push(`${i2}shape (average) cir ${shapeRate(cl, C)}, bc ${Math.round(shapeRate(cl, C) / 250)}, be ${Math.round(shapeRate(cl, C) / 250)}`, `${i2}target shape rate ${shapeRate(cl, C)}`);
    if (cl.bw) out.push(cl.bw.kbps ? `${i2}bandwidth ${cl.bw.kbps} (kbps)` : `${i2}bandwidth ${cl.bw.pct}% (${Math.round(C * cl.bw.pct / 100 / 1000)} kbps)`);
    if (cl.bwr) out.push(cl.bwr.pct != null ? `${i2}bandwidth remaining ${cl.bwr.pct}%` : `${i2}bandwidth remaining ratio ${cl.bwr.ratio} `);
    if (cl.fq) out.push(`${i2}Fair-queue: per-flow queue limit ${Math.max(1, Math.floor(q.ql / 4))} packets`);
  }
  if (cl.child) {
    const sr = cl.shape ? shapeRate(cl, C) : null;
    const tdp = 0;
    out.push(`${i2}Queueing`, `${i2}queue limit ${qlDefault(sr || C)} packets`, `${i2}(queue depth/total drops/no-buffer drops) 0/${tdp}/0`, `${i2}(pkts output/bytes output) ${tp}/${tb}`);
    if (sr) out.push(`${i2}shape (average) cir ${sr}, bc ${Math.round(sr / 250)}, be ${Math.round(sr / 250)}`, `${i2}target shape rate ${sr}`);
    out.push('', `${i2}Service-policy : ${cl.child}`);
    if (c.child) out.push(...policyBlock(L, d, key, c.child, ind + '    '));
  }
  return out;
}
function policyBlock(L, d, key, node, ind) {
  const out = [];
  const pr = (node.classes || []).filter(c => c.cl.prio);
  if (pr.length) {
    const el = Math.max(0, L.t - (d.att[key] || 0)) + 30;
    const ob = pr.reduce((s, c) => s + c.items.reduce((t, it) => t + (it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))), 0), 0);
    const pk = pr.reduce((s, c) => s + c.items.reduce((t, it) => t + Math.round((it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))) / 8 * el / pktSize(it)), 0), 0);
    out.push('', `${ind}queue stats for all priority classes:`, `${ind}  Queueing`, `${ind}  queue limit 512 packets`, `${ind}  (queue depth/total drops/no-buffer drops) 0/0/0`, `${ind}  (pkts output/bytes output) ${pk}/${Math.round(ob / 8 * el)}`);
  }
  for (const c of node.classes || []) out.push(...classBlock(L, d, key, c, node.C, ind));
  return out;
}
function showPmapIf(S, a) {
  const L = S.L, d = R(S); const out = []; let only = null, dir = null, cls = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if ('input'.startsWith(w) && w.length > 1) dir = 'in'; else if ('output'.startsWith(w) && w.length > 1) dir = 'out';
    else if ('class'.startsWith(w) && w.length > 2) { cls = a[++k]; if (!cls) return INC; }
    else { const n = normIf(a[k] + (a[k + 1] && /^\d/.test(a[k + 1]) ? a[++k] : '')); if (!n || !d.ifs[n]) return { caret: k }; only = n; }
  }
  ev(L, 'pmapif', { d: S.rn, i: only, dir });
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (only && ifn !== only) continue;
    const dirs = ['in', 'out'].filter(x => i.sp[x] && (!dir || dir === x)); if (!dirs.length) continue;
    out.push(` ${ifn} `);
    for (const x of dirs) {
      const node = nodeFor(L, S.rn, ifn, x); if (!node) continue;
      out.push('', `  Service-policy ${x === 'in' ? 'input' : 'output'}: ${i.sp[x]}`);
      const key = ifn + '|' + x;
      let blk = policyBlock(L, d, key, node, '    ');
      if (cls) { const s = blk.findIndex(l => l.includes(`Class-map: ${cls} (`)); if (s < 0) blk = []; else { let e = s + 1; while (e < blk.length && !/Class-map: /.test(blk[e])) e++; blk = blk.slice(s - 1, e); } }
      out.push(...blk);
    }
    out.push('');
  }
  return out.join('\n');
}
function fmtPolClass(cl, ind) {
  const o = [];
  if (cl.prio) o.push(cl.prio.kbps ? `${ind}priority ${cl.prio.kbps} (kbps)` + (cl.prio.burst ? ` ${cl.prio.burst} (bytes)` : '') : cl.prio.pct ? `${ind}priority ${cl.prio.pct} (%)` : `${ind}priority` + (cl.prio.level ? ` level ${cl.prio.level}` : ''));
  if (cl.bw) o.push(cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} (kbps)` : `${ind}bandwidth ${cl.bw.pct} (%)`);
  if (cl.bwr) o.push(cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct} (%)` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio}`);
  if (cl.shape) o.push(`${ind}Average Rate Traffic Shaping`, cl.shape.pct != null ? `${ind}cir ${cl.shape.pct}%` : `${ind}cir ${cl.shape.avg} (bps)`);
  if (cl.fq) o.push(`${ind}fair-queue`);
  if (cl.ql) o.push(`${ind}queue-limit ${cl.ql} packets`);
  if (cl.police) { const p = cl.police; o.push(`${ind}police ${p.pct != null ? 'cir percent ' + p.pct : 'cir ' + p.cir + ' bc ' + (p.bc || Math.round(p.cir / 32))}`, `${ind}  conform-action ${actTxt(p.conform)} `, `${ind}  exceed-action ${actTxt(p.exceed)} `); }
  if (cl.set != null) o.push(`${ind}set dscp ${dscpName(cl.set)}`);
  if (cl.child) o.push(`${ind}service-policy ${cl.child}`);
  return o;
}
const actTxt = a => a.a === 'set-dscp-transmit' ? 'set-dscp-transmit ' + dscpName(a.v) : a.a;
function showPmap(S, a) {
  const d = R(S); const names = a[0] ? [a[0]] : Object.keys(d.pmaps);
  if (a[0] && !d.pmaps[a[0]]) return `Policy Map ${a[0]} not found`;
  return names.map(n => { const pm = d.pmaps[n]; return [`  Policy Map ${n}`, ...pm.cls.flatMap(c => [`    Class ${c.name}`, ...fmtPolClass(c, '      ')])].join('\n'); }).join('\n\n');
}
function showCmap(S, a) {
  const d = R(S); const names = (a[0] ? [a[0]] : Object.keys(d.cmaps)); if (a[0] && !d.cmaps[a[0]] && a[0] !== 'class-default') return `Class-map ${a[0]} not found`;
  const out = [];
  names.forEach((n, k) => { const cm = d.cmaps[n]; out.push(` Class Map ${cm.any ? 'match-any' : 'match-all'} ${n} (id ${k + 1})`); if (cm.desc) out.push(`   Description: ${cm.desc}`); cm.m.forEach(m => out.push('   ' + matchLines(d, n)[cm.m.indexOf(m)].replace(/^Match:/, 'Match ').replace('Match  ', 'Match '))); out.push(''); });
  if (!a[0] || a[0] === 'class-default') out.push(' Class Map match-any class-default (id 0)', '   Match any ', '');
  return out.join('\n');
}
// ---------------------------------------------------------------- ACL
const PORTN = { www: 80, http: 80, domain: 53, ntp: 123, bootps: 67, bootpc: 68, snmp: 161, telnet: 23, ftp: 21, smtp: 25, pop3: 110, sip: 5060, isakmp: 500, syslog: 514, tftp: 69 };
const portVal = w => { if (w == null) return null; const s = w.toLowerCase(); if (/^\d+$/.test(s) && +s <= 65535) return +s; return Object.prototype.hasOwnProperty.call(PORTN, s) ? PORTN[s] : null; };
function parseAddr(t, k) {
  const w = (t[k] || '').toLowerCase();
  if (w === 'any') return { a: { any: true }, k: k + 1 };
  if (w === 'host') { const n = ip2n(t[k + 1] || ''); if (n == null) return { err: k + 1 }; return { a: { n, w: 0, txt: 'host ' + t[k + 1] }, k: k + 2 }; }
  const n = ip2n(t[k] || ''), wc = ip2n(t[k + 1] || ''); if (n == null) return { err: k }; if (wc == null) return { err: k + 1 };
  return { a: { n, w: wc, txt: t[k] + ' ' + t[k + 1] }, k: k + 2 };
}
function parsePort(t, k) {
  const w = (t[k] || '').toLowerCase();
  if (['eq', 'neq', 'gt', 'lt'].includes(w)) { const v = []; let j = k + 1; while (t[j] && portVal(t[j]) != null && (w === 'eq' || w === 'neq' || j === k + 1)) { v.push(portVal(t[j])); j++; } if (!v.length) return { err: k + 1 }; return { p: { op: w, v, txt: w + ' ' + t.slice(k + 1, j).join(' ') }, k: j }; }
  if (w === 'range') { const a = portVal(t[k + 1]), b = portVal(t[k + 2]); if (a == null || b == null) return { err: k + 1 }; return { p: { op: 'range', v: [a, b], txt: `range ${t[k + 1]} ${t[k + 2]}` }, k: k + 3 }; }
  return { p: null, k };
}
function parseAce(t) {
  const act = t[0].toLowerCase(); const proto = (t[1] || '').toLowerCase();
  if (!['ip', 'tcp', 'udp', 'icmp'].includes(proto)) return { err: 1 };
  const s = parseAddr(t, 2); if (s.err != null) return { err: s.err };
  let k = s.k, sp = null, dp = null;
  if (proto === 'tcp' || proto === 'udp') { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; sp = r.p; k = r.k; }
  const dd = parseAddr(t, k); if (dd.err != null) return { err: dd.err === t.length ? -1 : dd.err }; k = dd.k;
  if (proto === 'tcp' || proto === 'udp') { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; dp = r.p; k = r.k; }
  let dscp = null;
  if ((t[k] || '').toLowerCase() === 'dscp') { dscp = dscpParse(t[k + 1]); if (dscp == null) return { err: k + 1 }; k += 2; }
  if (k < t.length) return { err: k };
  return { r: { act, proto, src: s.a, dst: dd.a, sport: sp, dport: dp, dscp, txt: t.join(' ').replace(/\s+/g, ' ') } };
}
function aceText(r) {
  if (r.remark) return `remark ${r.remark}`;
  const a = x => x.any ? 'any' : x.txt; const p = x => x ? ' ' + x.txt : '';
  return `${r.act} ${r.proto} ${a(r.src)}${p(r.sport)} ${a(r.dst)}${p(r.dport)}${r.dscp != null ? ' dscp ' + dscpName(r.dscp) : ''}`;
}
function aclHits(L, d, name, r) {
  // correspondances estimées : paquets des flux du site qui touchent l'entrée la première
  const acl = d.acls[name]; let n = 0;
  for (const f of Object.values(L.F)) {
    if (f.dir !== d.name && !(d.sw && f.sw === d.name)) continue;
    const first = acl.rules.find(x => !x.remark && (x.proto === 'ip' || x.proto === f.proto) && aclAddrMatch(x.src, f.src) && aclAddrMatch(x.dst, f.dst) && aclPortMatch(x.sport, f.sp) && aclPortMatch(x.dport, f.dp));
    if (first === r) { const fl = L.c.fl[f.id]; const bps = f.el ? (fl ? fl.thr * 1000 : 0) : flowKbps(f) * 1000; n += Math.round(bps / 8 / 1200 * (L.t + 600)); }
  }
  return n;
}
function showAcl(S, a) {
  const d = R(S); const out = [];
  for (const [n, acl] of Object.entries(d.acls)) {
    if (a[0] && a[0] !== n) continue;
    out.push(`Extended IP access list ${n}`);
    for (const r of acl.rules) { if (r.remark) continue; const h = aclHits(S.L, d, n, r); out.push(`    ${r.seq} ${aceText(r)}${h ? ` (${h} matches)` : ''}`); }
  }
  return out.join('\n');
}
// ---------------------------------------------------------------- IP SLA
const CODECP = { g711alaw: { sz: 172, iv: 20 }, g711ulaw: { sz: 172, iv: 20 }, g729a: { sz: 32, iv: 20 } };
function slaRun(L, d, n) {
  const s = d.sla[n]; if (!s) return null;
  const peer = L.D[peerOf(d.name)], w = d.ifs[wanOf(d)], reach = Object.values(peer.ifs).some(i => i.ip && i.ip.split('/')[0] === s.dst);
  if (w.shut || peer.ifs[wanOf(peer)].shut || (!reach && s.type === 'icmp-echo' && !Object.values(HOSTS).some(h => h.ip === s.dst && h.site === peer.site))) return { code: 'Timeout' };
  if (s.type === 'udp-jitter' && !(reach && peer.responder)) return { code: 'No connection' };
  const src = w.ip.split('/')[0];
  const o = probe(L, { dir: d.name, dscp: s.tos >> 2, src, dst: s.dst, proto: s.type === 'udp-jitter' ? 'udp' : 'icmp', sp: 50505, dp: s.port || 0 });
  const b = probe(L, { dir: peer.name, dscp: s.tos >> 2, src: s.dst, dst: src, proto: s.type === 'udp-jitter' ? 'udp' : 'icmp', sp: s.port || 0, dp: 50505 });
  const sd = prop + o.q, ds = prop + b.q;
  const np = s.np || 1000; const lsd = Math.round(np * o.loss), lds = Math.round((np - lsd) * b.loss);
  const vs = voiceScore(/729/.test(s.codec || '') ? 'g729' : 'g711', (o.q + b.q) / 2, Math.max(o.j, b.j), (lsd + lds) / np);
  return { code: 'OK', sd, ds, rtt: sd + ds, jsd: o.j, jds: b.j, lsd, lds, np, mos: vs.mos, icpif: vs.icpif, cls: o.path, dscp: o.d };
}
function showSlaStats(S, a) {
  const L = S.L, d = R(S); const ids = a[0] ? [a[0]] : Object.keys(d.sla);
  if (a[0] && !d.sla[a[0]]) return '%No IPSLAs operation found with id ' + a[0];
  const out = ['IPSLAs Latest Operation Statistics', ''];
  for (const n of ids) {
    const s = d.sla[n]; const sc = d.sched[n];
    out.push(`IPSLA operation id: ${n}`);
    if (!sc) { out.push(`Type of operation: ${s.type}`, '        Latest RTT: NoConnection/Busy/Timeout', 'Latest operation start time: Unknown', 'Latest operation return code: Unknown', 'Number of successes: 0', 'Number of failures: 0', 'Operation time to live: 0', ''); continue; }
    const r = slaRun(L, d, n); const st = `${hms(L)} CET Mon Mar 6 2028`;
    const runs = Math.floor(Math.max(0, L.t - sc.start) / (s.freq || 60)) + 1;
    if (r.code !== 'OK') { out.push(`Type of operation: ${s.type}`, '        Latest RTT: NoConnection/Busy/Timeout', `Latest operation start time: ${st}`, `Latest operation return code: ${r.code}`, 'Number of successes: 0', `Number of failures: ${runs}`, 'Operation time to live: Forever', ''); continue; }
    ev(L, 'sla', { d: d.name, n: +n, mos: r.mos, tos: s.tos, cls: r.cls, type: s.type });
    const mn = x => Math.max(1, Math.round(x * 0.85)), mx = x => Math.round(x * 1.6 + 2);
    if (s.type === 'icmp-echo') { out.push('Type of operation: icmp-echo', `        Latest RTT: ${Math.round(r.rtt)} milliseconds`, `Latest operation start time: ${st}`, 'Latest operation return code: OK', `Number of successes: ${runs}`, 'Number of failures: 0', 'Operation time to live: Forever', ''); continue; }
    out.push('Type of operation: udp-jitter', `        Latest RTT: ${Math.round(r.rtt)} milliseconds`, `Latest operation start time: ${st}`, 'Latest operation return code: OK', 'RTT Values:',
      `        Number Of RTT: ${r.np - r.lsd - r.lds}             RTT Min/Avg/Max: ${mn(r.rtt)}/${Math.round(r.rtt)}/${mx(r.rtt)} milliseconds`, 'Latency one-way time:',
      `        Number of Latency one-way Samples: ${r.np - r.lsd - r.lds}`,
      `        Source to Destination Latency one way Min/Avg/Max: ${mn(r.sd)}/${Math.round(r.sd)}/${mx(r.sd)} milliseconds`,
      `        Destination to Source Latency one way Min/Avg/Max: ${mn(r.ds)}/${Math.round(r.ds)}/${mx(r.ds)} milliseconds`, 'Jitter Time:',
      `        Number of SD Jitter Samples: ${r.np - r.lsd - 1}`, `        Number of DS Jitter Samples: ${r.np - r.lsd - r.lds - 1}`,
      `        Source to Destination Jitter Min/Avg/Max: 0/${Math.round(r.jsd)}/${Math.round(r.jsd * 3 + 1)} milliseconds`,
      `        Destination to Source Jitter Min/Avg/Max: 0/${Math.round(r.jds)}/${Math.round(r.jds * 3 + 1)} milliseconds`, 'Over Threshold:',
      `        Number Of RTT Over Threshold: 0 (0%)`, 'Packet Loss Values:', `        Loss Source to Destination: ${r.lsd}`,
      `        Source to Destination Loss Periods Number: ${r.lsd ? Math.max(1, Math.round(r.lsd / 3)) : 0}`, `        Source to Destination Loss Period Length Min/Max: ${r.lsd ? 1 : 0}/${r.lsd ? Math.min(r.lsd, 6) : 0}`,
      `        Source to Destination Inter Loss Period Length Min/Max: ${r.lsd ? 2 : 0}/${r.lsd ? Math.round(r.np / Math.max(1, r.lsd)) * 2 : 0}`, `        Loss Destination to Source: ${r.lds}`,
      `        Destination to Source Loss Periods Number: ${r.lds ? Math.max(1, Math.round(r.lds / 3)) : 0}`, `        Destination to Source Loss Period Length Min/Max: ${r.lds ? 1 : 0}/${r.lds ? Math.min(r.lds, 6) : 0}`,
      `        Destination to Source Inter Loss Period Length Min/Max: ${r.lds ? 2 : 0}/${r.lds ? Math.round(r.np / Math.max(1, r.lds)) * 2 : 0}`,
      `        Out Of Sequence: 0      Tail Drop: 0`, `        Packet Late Arrival: 0  Packet Skipped: 0`, 'Voice Score Values:',
      `        Calculated Planning Impairment Factor (ICPIF): ${r.icpif}`, `        MOS score: ${r.mos.toFixed(2)}`, `Number of successes: ${runs}`, 'Number of failures: 0', 'Operation time to live: Forever', '');
  }
  return out.join('\n');
}
function showSlaSum(S) {
  const L = S.L, d = R(S); const out = ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '',
    'ID           Type        Destination       Stats       Return      Last', '                                                       Code        Run', '-----------------------------------------------------------------------'];
  for (const n of Object.keys(d.sla)) {
    const s = d.sla[n], sc = d.sched[n]; const r = sc ? slaRun(L, d, n) : null;
    out.push(`${(sc ? '*' : '^') + n}`.padEnd(13) + s.type.padEnd(12) + s.dst.padEnd(18) + (r && r.code === 'OK' ? 'RTT=' + Math.round(r.rtt) : '-').padEnd(12) + (r ? r.code : '-').padEnd(12) + (sc ? `${Math.round((L.t - sc.start) % (s.freq || 60))} seconds ago` : 'never'));
  }
  return out.join('\n');
}
function showSlaCfg(S, a) {
  const d = R(S); const ids = a[0] ? [a[0]] : Object.keys(d.sla); const out = ['IP SLAs Infrastructure Engine-III'];
  for (const n of ids) {
    const s = d.sla[n]; if (!s) return '%No IPSLAs operation found with id ' + n; const sc = d.sched[n]; const cp = CODECP[s.codec] || CODECP.g711alaw;
    out.push(`Entry number: ${n}`, 'Owner: ', 'Tag: ', `Operation timeout (milliseconds): ${s.to}`, `Type of operation to perform: ${s.type}`, `Target address/Source address: ${s.dst}/0.0.0.0`);
    if (s.type === 'udp-jitter') out.push(`Target port/Source port: ${s.port}/0`, `Type Of Service parameter: 0x${s.tos.toString(16).toUpperCase()}`, `Codec Type: ${s.codec || 'none'}`, `Codec Number Of Packets: ${s.np}`, `Codec Packet Size: ${cp.sz}`, `Codec Interval (milliseconds): ${cp.iv}`, 'Advantage Factor: 0', 'Verify data: No', 'Vrf Name: ', 'Control Packets: enabled');
    else out.push(`Type Of Service parameter: 0x${s.tos.toString(16).toUpperCase()}`, 'Request size (ARR data portion): 28', 'Verify data: No', 'Vrf Name: ');
    out.push('Schedule:', `   Operation frequency (seconds): ${s.freq}  (not considered if randomly scheduled)`, `   Next Scheduled Start Time: ${sc ? 'Start Time already passed' : 'Pending trigger'}`, '   Group Scheduled : FALSE', '   Randomly Scheduled : FALSE', `   Life (seconds): ${sc ? (sc.life === 'forever' ? 'Forever' : sc.life) : 3600}`, `Threshold (milliseconds): ${s.thr}`, '');
  }
  return out.join('\n');
}
// ---------------------------------------------------------------- show policy-map interface : quel trafic passe par ce port ?
function nodeFor(L, rn, ifn, dir) {
  const d = L.D[rn], i = d.ifs[ifn], pm = d.pmaps[i.sp[dir]]; if (!pm) return null;
  if (!d.sw && dir === 'out' && ifn === wanOf(d)) return L.c.eg[rn].node.down ? { C: i.speed * 1000, classes: polClasses(pm).map(cl => ({ name: cl.name, cl, items: [] })) } : L.c.eg[rn].node;
  if (!d.sw && dir === 'in') return { name: i.sp.in, C: i.speed * 1000, classes: L.c.ing[rn + '|' + ifn] || [] };
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [] }));
  if (d.sw && dir === 'in') { const p = +ifn.split('/').pop(); for (const f of Object.values(L.F)) if (f.sw === rn && p >= f.ports[0] && p <= f.ports[1]) { const fl = L.c.fl[f.id], n = f.ports[1] - f.ports[0] + 1, k = cls.find(c => cmapMatch(d, c.name, f, f.dscp)) || cls[cls.length - 1]; k.items.push({ f: Object.assign({}, f, { calls: (f.calls || 0) / n, kbps: (f.kbps || 0) / n }), el: !!f.el, thr: (fl ? fl.thr : 0) * 1000 / n, lossR: 0, pR: 0 }); } }
  return { name: i.sp[dir], C: i.speed * 1000, classes: cls };
}

// ---------------------------------------------------------------- show interfaces, brief, status, lldp, power, vlan, trunk
const ifUp = (L, d, n) => { const i = d.ifs[n]; if (i.shut) return 'off'; if (!d.sw) { const ph = d.ifs[n.split('.')[0]]; if (ph && ph.shut) return 'off'; if (i.role === 'wan') { const o = L.D[peerOf(d.name)]; return o.ifs[wanOf(o)].shut ? 'down' : 'up'; } return 'up'; }
  if (i.role === 'empty') return 'down'; if (i.role === 'tel') return i.poe && !L.P[i.who].off ? 'up' : 'down'; return 'up'; };
function ifRates(L, d, n) {
  const sum = (rn, f) => L.c.eg[rn].items.filter(f).reduce((s, it) => s + (it.thr || 0), 0); let inR = 0, outR = 0;
  if (!d.sw) { const w = wanOf(d), pe = peerOf(d.name); if (n === w) { outR = sum(d.name, () => true); inR = sum(pe, () => true); } else inR = L.c.eg[d.name].items.filter(it => it.f.ing === n).reduce((s, it) => s + offered(it), 0); }
  else { const p = +n.split('/').pop(); for (const f of Object.values(L.F)) if (f.sw === d.name) { const k = f.ports[1] - f.ports[0] + 1, v = (L.c.fl[f.id] || {}).thr * 1000 || 0; if (n === UP) outR += v; else if (p >= f.ports[0] && p <= f.ports[1] && ifUp(L, d, n) === 'up') inR += v / k; } }
  return { inR, outR };
}
function showIfs(S, a) {
  const L = S.L, d = R(S); let names = Object.keys(d.ifs); if (a.length) { const n = normIf(a.join('')); if (!n || !d.ifs[n]) return { caret: 0 }; names = [n]; }
  ev(L, 'showif', { d: d.name, i: names.length === 1 ? names[0] : null, load: names.length === 1 ? d.ifs[names[0]].load : 0 });
  return names.map((n, k) => {
    const i = d.ifs[n], u = ifUp(L, d, n), st = u === 'off' ? 'administratively down' : u, lp = u === 'up' ? 'up' : 'down', { inR, outR } = ifRates(L, d, n), bw = i.bw || i.speed, ld = x => Math.max(1, Math.min(255, Math.round(x / (bw * 1000) * 255)));
    const wan = !d.sw && n === wanOf(d), drops = wan ? Math.round(L.c.eg[d.name].items.reduce((s, it) => s + dropped(it), 0) / 8 / 1300 * (L.t + 60)) : 0, fifo = wan && !i.sp.out && L.c.eg[d.name].node.fifo, dep = fifo && fifo.backlog ? fifo.depth : 0;
    const mac = d.sw ? SW[d.name].mac + (0x10 + k).toString(16) : RT[d.name].mac + (k % 16).toString(16), pp = b => Math.round(b / 8 / 1100);
    return [`${n} is ${st}, line protocol is ${lp} ${d.sw ? `(${lp === 'up' ? 'connected' : u === 'off' ? 'disabled' : 'notconnect'}) ` : ''}`, `  Hardware is ${d.sw ? 'Gigabit Ethernet' : 'C8200-1N-4T'}, address is ${mac} (bia ${mac})`, ...(i.desc ? [`  Description: ${i.desc}`] : []), ...(i.ip ? [`  Internet address is ${i.ip}`] : []),
      `  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY ${i.speed >= 1e6 ? 10 : 1000} usec, `, `     reliability 255/255, txload ${ld(outR)}/255, rxload ${ld(inR)}/255`, `  Encapsulation ${i.dot1q ? `802.1Q Virtual LAN, Vlan ID  ${i.dot1q}.` : 'ARPA, loopback not set'}`, ...(i.dot1q ? [] : ['  Keepalive not supported ', `  Full Duplex, ${i.speed / 1000}Mbps, link type is auto, media type is RJ45`]),
      '  Last input 00:00:00, output 00:00:00, output hang never', '  Last clearing of "show interface" counters never', `  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: ${drops}`, `  Queueing strategy: ${i.sp.out && polHasQueuing(d, i.sp.out) ? 'Class-based queueing' : 'fifo'}`, `  Output queue: ${dep}/${fifo ? fifo.ql : 40} (size/max)`,
      `  ${per(i.load)} input rate ${Math.round(inR)} bits/sec, ${pp(inR)} packets/sec`, `  ${per(i.load)} output rate ${Math.round(outR)} bits/sec, ${pp(outR)} packets/sec`].join('\n');
  }).join('\n');
}
function showIpBrief(S) { const d = R(S), o = ['Interface              IP-Address      OK? Method Status                Protocol']; for (const [n, i] of Object.entries(d.ifs)) { const u = ifUp(S.L, d, n); o.push(n.padEnd(23) + (i.ip ? i.ip.split('/')[0] : 'unassigned').padEnd(16) + 'YES ' + (i.ip ? 'NVRAM  ' : 'unset  ') + (u === 'off' ? 'administratively down' : u).padEnd(22) + (u === 'up' ? 'up' : 'down')); } return o.join('\n'); }
function showIfStatus(S) { const d = R(S), o = ['', 'Port         Name               Status       Vlan       Duplex  Speed Type']; for (const [n, i] of Object.entries(d.ifs)) { const u = ifUp(S.L, d, n), con = u === 'up'; o.push(shortIf(n).padEnd(13) + (i.desc || '').slice(0, 18).padEnd(19) + (u === 'off' ? 'disabled' : con ? 'connected' : 'notconnect').padEnd(13) + (i.mode === 'trunk' && con ? 'trunk' : String(i.vlan)).padEnd(11) + (con ? 'a-full' : '  auto').padEnd(8) + (con ? 'a-1000' : '  auto') + ' 10/100/1000BaseTX'); } return o.join('\n'); }
function showVlan(S) {
  const d = R(S), o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const v of Object.keys(d.vlans).map(Number).sort((a, b) => a - b)) {
    const ps = Object.entries(d.ifs).filter(([, i]) => i.mode !== 'trunk' && (i.vlan === v || i.vvlan === v)).map(([n]) => shortIf(n)); o.push(`${String(v).padEnd(4)} ${d.vlans[v].padEnd(32)} active    ${ps.slice(0, 4).join(', ')}`.trimEnd()); for (let k = 4; k < ps.length; k += 4) o.push(' '.repeat(48) + ps.slice(k, k + 4).join(', '));
  }
  return o.concat(['1002 fddi-default                     act/unsup ', '1003 token-ring-default               act/unsup ', '1004 fddinet-default                  act/unsup ', '1005 trnet-default                    act/unsup ']).join('\n');
}
function showTrunk(S) {
  const d = R(S), ts = Object.entries(d.ifs).filter(([n, i]) => i.mode === 'trunk' && ifUp(S.L, d, n) === 'up'); if (!ts.length) return ''; const act = i => (i.allowed || Object.keys(d.vlans).map(Number)).filter(v => vlOn(d, v)), f = l => l.length ? fmtVl(l) : 'none', o = ['', 'Port        Mode             Encapsulation  Status        Native vlan'];
  ts.forEach(([n]) => o.push(`${shortIf(n).padEnd(11)} on               802.1q         trunking      1`)); o.push('', 'Port        Vlans allowed on trunk'); ts.forEach(([n, i]) => o.push(`${shortIf(n).padEnd(11)} ${i.allowed ? f(i.allowed) : '1-4094'}`));
  o.push('', 'Port        Vlans allowed and active in management domain'); ts.forEach(([n, i]) => o.push(`${shortIf(n).padEnd(11)} ${f(act(i))}`)); o.push('', 'Port        Vlans in spanning tree forwarding state and not pruned'); ts.forEach(([n, i]) => o.push(`${shortIf(n).padEnd(11)} ${f(act(i))}`)); return o.join('\n');
}
function showSwitchport(S, n) {
  const d = R(S), i = d.ifs[n], up = ifUp(S.L, d, n) === 'up', nm = v => `${v} (${d.vlans[v] || 'Inactive'})`; ev(S.L, 'swport', { d: d.name, i: n });
  return [`Name: ${shortIf(n)}`, 'Switchport: Enabled', `Administrative Mode: ${i.mode === 'trunk' ? 'trunk' : 'static access'}`, `Operational Mode: ${!up ? 'down' : i.mode === 'trunk' ? 'trunk' : 'static access'}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${i.mode === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${i.mode === 'trunk' ? 'On' : 'Off'}`, `Access Mode VLAN: ${nm(i.vlan)}`, 'Trunking Native Mode VLAN: 1 (default)', 'Administrative Native VLAN tagging: disabled', `Voice VLAN: ${i.vvlan ? nm(i.vvlan) : 'none'}`, `Trunking VLANs Enabled: ${i.allowed ? fmtVl(i.allowed) : 'ALL'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none'].join('\n');
}
// Un téléphone LLDP-MED se présente au switch, et le switch lui annonce son VLAN voix : il faut « lldp run »
function showLldp(S, a) {
  const L = S.L, d = R(S); if (!d.lldp) return '% LLDP is not enabled'; const l = Object.keys(L.P).filter(n => L.P[n].sw === d.name && telState(L, n).on); ev(L, 'lldp', { d: d.name });
  if (/^det/i.test(a[0] || '')) return l.map(n => { const t = L.P[n], s = telState(L, n); return ['------------------------------------------------', `Local Intf: ${shortIf(swPort(t.port))}`, `Chassis id: ${s.ip || '0.0.0.0'}`, `Port id: ${t.mac}`, 'Port Description: WAN PORT', `System Name: TEL-${n}`, '', 'System Description: ', 'IP Phone, SIP firmware 96.86', '', 'Time remaining: 104 seconds', 'System Capabilities: B,T', 'Enabled Capabilities: B,T', 'Management Addresses:', `    IP: ${s.ip || 'none'}`, `Vlan ID: ${s.voix ? s.vlan : '- not advertised'}`, '', 'MED Information:', '', '    MED Codes:', '          (NP) Network Policy, (LI) Location Identification', '    Device type: Endpoint Class III', `    Network Policy(Voice): ${s.voix ? `VLAN ${s.vlan}, tagged, Layer-2 priority: 5, DSCP: 46` : 'not advertised'}`].join('\n'); }).join('\n') + `\n\nTotal entries displayed: ${l.length}`;
  return ['Capability codes:', '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device', '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other', '', 'Device ID           Local Intf     Hold-time  Capability      Port ID', ...l.map(n => `TEL-${n}            ${shortIf(swPort(L.P[n].port)).padEnd(15)}120        B,T             ${L.P[n].mac}`), '', `Total entries displayed: ${l.length}`].join('\n');
}
function showPower(S, a) {
  const L = S.L, d = R(S), only = a.length ? normIf(a.join('')) : null; if (a.length && (!only || !d.ifs[only])) return { caret: 0 }; let used = 0; const rows = [];
  for (const [n, i] of Object.entries(d.ifs)) { if (n === UP) continue; const on = i.role === 'tel' && i.poe && !i.shut && !L.P[i.who].off; if (on) used += 6.3; if (only && only !== n) continue; rows.push(`${shortIf(n).padEnd(10)}${(i.poe ? 'auto' : 'off').padEnd(7)}${(on ? 'on' : 'off').padEnd(11)}${(on ? '6.3' : '0.0').padEnd(8)}${(on ? 'Ieee PD' : 'n/a').padEnd(20)}${(on ? '2' : 'n/a').padEnd(6)}30.0`); }
  return ['', ...(only ? [] : ['Module   Available     Used     Remaining', '          (Watts)     (Watts)    (Watts) ', '------   ---------   --------   ---------', `1           370.0       ${used.toFixed(1).padStart(4)}       ${(370 - used).toFixed(1)}`]), 'Interface Admin  Oper       Power   Device              Class Max', '                            (Watts)                            ', '--------- ------ ---------- ------- ------------------- ----- ----', ...rows].join('\n');
}
function showMac(S) {
  const L = S.L, d = R(S), rows = Object.keys(L.P).filter(n => L.P[n].sw === d.name && telState(L, n).on).map(n => [telState(L, n).vlan, L.P[n].mac, swPort(L.P[n].port)]);
  Object.entries(d.ifs).forEach(([n, i], k) => { if (['pc', 'srv', 'enc'].includes(i.role) && !i.shut) rows.push([i.vlan, 'b07b.2511.4e' + (0x20 + k).toString(16), n]); }); rows.push([SW[d.name].data, RT[SW[d.name].rt].mac + '1', UP]);
  return ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ...rows.sort((a, b) => a[0] - b[0]).map(r => `${String(r[0]).padStart(4)}    ${r[1]}    DYNAMIC     ${shortIf(r[2])}`), `Total Mac Addresses for this criterion: ${rows.length}`].join('\n');
}
function showDhcp(S) {
  const L = S.L, d = R(S), o = ['Bindings from all pools not associated with VRF:', 'IP address      Client-ID/              Lease expiration        Type       State      Interface', '                Hardware address/', '                User name'];
  for (const n of Object.keys(L.P)) { const s = telState(L, n); if (s.ip && SW[L.P[n].sw].rt === d.name && Object.values(d.pools).some(p => p.net && inNet(s.ip, p.net, p.len))) o.push(`${s.ip.padEnd(16)}01${L.P[n].mac.replace(/\./g, '').replace(/(..)(?=.)/g, '$1')}`.replace(/01(\w{12})/, (m, x) => ('01' + x).match(/.{1,4}/g).join('.')).padEnd(40) + 'Mar 07 2028 02:02 PM    Automatic  Active     ' + shortIf(g('0/0/1.' + s.vlan))); }
  ev(L, 'dhcp', { d: d.name, n: o.length - 3 }); return o.join('\n');
}
function showVersion(S) { const d = R(S); return ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.sw ? 'Catalyst L3 Switch Software (CAT9K_LITE_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc3)`, '', `${d.host} uptime is 11 weeks, 3 days, 6 hours, 21 minutes`, '', `cisco ${d.sw ? 'C9200L-24P-4G (ARM64)' : 'C8200-1N-4T (1RU)'} processor with ${d.sw ? '518K/3078K' : '3747220K/6147K'} bytes of memory.`, `${d.sw ? 24 : 6} Gigabit Ethernet interfaces`, 'Configuration register is 0x' + (d.sw ? '102' : '2102')].join('\n'); }
const showClock = S => `*${hms(S.L)}.${String((S.L.seq * 37) % 1000).padStart(3, '0')} CET Mon Mar 6 2028`;
const showLog = S => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (4096 bytes):', '', ...R(S).log].join('\n');

// ---------------------------------------------------------------- show running-config
function runCfg(L, d, onlyIf) {
  const o = [], blk = (n, i) => {
    const b = [`interface ${n}`], ro = !d.sw; if (i.desc) b.push(` description ${i.desc}`); if (i.dot1q) b.push(` encapsulation dot1Q ${i.dot1q}`);
    if (d.sw) { if (i.mode === 'trunk') { if (i.allowed) b.push(` switchport trunk allowed vlan ${fmtVl(i.allowed) || 'none'}`); b.push(' switchport mode trunk'); } else { b.push(` switchport access vlan ${i.vlan}`, ' switchport mode access'); if (i.vvlan) b.push(` switchport voice vlan ${i.vvlan}`); } if (!i.poe) b.push(' power inline never'); if (i.mode !== 'trunk') b.push(' spanning-tree portfast'); }
    else b.push(i.ip ? ` ip address ${i.ip.split('/')[0]} ${n2ip(len2mask(+i.ip.split('/')[1]))}` : ' no ip address');
    if (i.bw) b.push(` bandwidth ${i.bw}`); if (i.load !== 300) b.push(` load-interval ${i.load}`); if (i.shut) b.push(' shutdown'); if (ro && !i.dot1q) b.push(' negotiation auto'); if (i.sp.in) b.push(` service-policy input ${i.sp.in}`); if (i.sp.out) b.push(` service-policy output ${i.sp.out}`); return b;
  };
  const wrap = l => ['Building configuration...', '', `Current configuration : ${l.join('\n').length + 1} bytes`, ...l].join('\n'); if (onlyIf) return wrap(['!', ...blk(onlyIf, d.ifs[onlyIf]), 'end']);
  o.push('!', `! Last configuration change at ${hms(L)} CET Mon Mar 6 2028 by alternant`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${d.host}`, '!');
  if (!d.sw) for (const [n, p] of Object.entries(d.pools)) { o.push(`ip dhcp pool ${n}`); if (p.net) o.push(` network ${p.net} ${n2ip(len2mask(p.len))}`); if (p.gw) o.push(` default-router ${p.gw} `); if (p.opt66) o.push(` option 66 ascii ${p.opt66}`); o.push('!'); }
  if (d.lldp) o.push('lldp run', '!');
  for (const [n, cm] of Object.entries(d.cmaps)) { o.push(`class-map ${cm.any ? 'match-any' : 'match-all'} ${n}`); cm.m.forEach(m => o.push(m.t === 'dscp' ? ` match dscp ${m.v.map(dscpName).join(' ')} ` : m.t === 'acl' ? ` match access-group name ${m.v}` : ' match any ')); } if (Object.keys(d.cmaps).length) o.push('!');
  for (const [n, pm] of Object.entries(d.pmaps)) { o.push(`policy-map ${n}`); for (const c of pm.cls) {
    o.push(` class ${c.name}`); const x = []; if (c.prio) x.push(c.prio.kbps ? `priority ${c.prio.kbps}` : c.prio.pct ? `priority percent ${c.prio.pct}` : 'priority'); if (c.bw) x.push(c.bw.kbps ? `bandwidth ${c.bw.kbps}` : `bandwidth percent ${c.bw.pct}`); if (c.bwr) x.push(c.bwr.pct != null ? `bandwidth remaining percent ${c.bwr.pct}` : `bandwidth remaining ratio ${c.bwr.ratio}`);
    if (c.shape) x.push(c.shape.pct != null ? `shape average percent ${c.shape.pct}` : `shape average ${c.shape.avg}`); if (c.fq) x.push('fair-queue'); if (c.ql) x.push(`queue-limit ${c.ql} packets`); if (c.set != null) x.push(`set dscp ${dscpName(c.set)}`); if (c.police) x.push(`police cir ${c.police.cir}`, ` conform-action ${actTxt(c.police.conform)} `, ` exceed-action ${actTxt(c.police.exceed)} `); if (c.child) x.push(`service-policy ${c.child}`); x.forEach(l => o.push('  ' + l)); } } if (Object.keys(d.pmaps).length) o.push('!');
  if (d.sw) for (const v of Object.keys(d.vlans).map(Number)) if (v !== 1) o.push(`vlan ${v}`, ` name ${d.vlans[v]}`, '!');
  for (const [n, i] of Object.entries(d.ifs)) o.push(...blk(n, i), '!');
  if (!d.sw) o.push('router ospf 1', ` router-id ${d.name === 'rt-siege' ? '1.1.1.1' : '3.3.3.3'}`, ' network 10.10.0.0 0.0.255.255 area 0', ...(d.name === 'rt-siege' ? [' default-information originate'] : []), '!');
  for (const [n, a] of Object.entries(d.acls)) { o.push(`ip access-list extended ${n}`); a.rules.forEach(r => o.push(` ${r.seq} ${aceText(r)}`)); o.push('!'); }
  if (d.responder) o.push('ip sla responder'); for (const [n, s] of Object.entries(d.sla || {})) { o.push(`ip sla ${n}`, s.type === 'udp-jitter' ? ` udp-jitter ${s.dst} ${s.port}${s.codec ? ' codec ' + s.codec : ''}` : ` icmp-echo ${s.dst}`); if (s.tos) o.push(`  tos ${s.tos}`); if (s.freq !== 60) o.push(`  frequency ${s.freq}`); } for (const [n, sc] of Object.entries(d.sched || {})) o.push(`ip sla schedule ${n} life ${sc.life} start-time now`);
  return wrap(o.concat(['!', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end']));
}

// ================================================================ fonctions de lecture pour les objectifs
const api = Q.api = {
  fl: (L, id) => (L.c || compute(L)).fl[id] || {}, mos: (L, id) => api.fl(L, id).mos || 0, D: (L, n) => L.D[n], ifc: (L, d, n) => L.D[d].ifs[normIf(n)], port: (L, sw, p) => L.D[sw].ifs[swPort(p)],
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...n) => n.every(x => L.D[x].saved), tel: telState, reg: regState, dial,
  prov: (L, rn) => (L.c || compute(L)).eg[rn].prov, pol: (L, rn, ifn, dir) => { const i = L.D[rn].ifs[normIf(ifn)]; return i ? i.sp[dir] : null; }, shape: (L, rn) => { const d = L.D[rn], w = d.ifs[wanOf(d)], p = d.pmaps[w.sp.out], c = p && polClasses(p).find(x => x.shape); return c ? shapeRate(c, w.speed * 1000) : null; },
  inClass: (L, id, cls) => (api.fl(L, id).path || '').split(' > ').includes(cls), sla: (L, rn, n) => L.D[rn].sched[n] ? slaRun(L, L.D[rn], n) : null,
  // classe de sortie (dans la politique enfant s'il y en a une) qui reçoit ce flux
  leaf: (L, id) => { const f = api.fl(L, id); if (!f.path) return null; let node = L.c.eg[L.F[id].dir].node, cl = null; for (const nm of f.path.split(' > ')) { if (!node || !node.classes) break; cl = node.classes.find(c => c.name === nm); if (!cl) break; node = cl.child; } return cl ? cl.cl : null; },
  prio: (L, id) => { const c = api.leaf(L, id); if (!c || !c.prio) return 0; if (c.prio.kbps) return c.prio.kbps; const rn = L.F[id].dir, d = L.D[rn], b = (api.shape(L, rn) || d.ifs[wanOf(d)].speed * 1000) / 1000; return c.prio.pct ? b * c.prio.pct / 100 : 1e9; },
  // rejoue le réseau avec un changement, sur une copie : « et si la copie de sauvegarde démarrait ? »
  what: (L, change, test) => { const M = { D: JSON.parse(JSON.stringify(L.D)), F: JSON.parse(JSON.stringify(L.F)), P: JSON.parse(JSON.stringify(L.P)), wan: Object.assign({}, L.wan), R: {}, ev: [], t: L.t, seq: L.seq, quiet: true }; change(M); compute(M); return test(M); },
  flux: (L, id, o) => { L.F[id] = Object.assign({ id }, FLOWS[id], o); },
};

Object.assign(Q, { DSCPN, dscpName, dscpParse, CODEC, callBw, prop, RT, SW, UP, HOSTS, TEL, FLOWS, flowKbps, ip2n, n2ip, len2mask, mask2len, inNet, normIf, shortIf, swPort, gi: g, PJ, EXT, readConf, loadPj, loadExt, reloadPj, reloadExt, dial, telState, regState, createLab, snapshot, restore, ev, emit, tick, two, clk, hms, stamp, polClasses, mkPolClass, polHasQueuing, cmapMatch, voiceScore, compute, probe, rtProbe, wanOf, peerOf, shapeRate,
  R, INC, num, fmtVl, vlOn, ifUp, actTxt, parseAce, aceText, CODECP, mkSla: () => ({ codec: null, np: 1000, tos: 0, freq: 60, thr: 5000, to: 5000 }),
  show: { pmapIf: showPmapIf, pmap: showPmap, cmap: showCmap, acl: showAcl, slaStats: showSlaStats, slaSum: showSlaSum, slaCfg: showSlaCfg, ifs: showIfs, ipBrief: showIpBrief, status: showIfStatus, vlan: showVlan, trunk: showTrunk, swport: showSwitchport, lldp: showLldp, power: showPower, mac: showMac, dhcp: showDhcp, version: showVersion, clock: showClock, log: showLog, run: runCfg } });
if (typeof module !== 'undefined') module.exports = Q;
})(typeof window !== 'undefined' ? window : globalThis);
