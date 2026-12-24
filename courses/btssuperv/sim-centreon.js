/* Uptime · Superviser (BTS SIO SISR) — simulateur, partie 7 : la plateforme Centreon de mon01.
   Deux configurations, comme sur le vrai : celle qu'on modifie dans l'interface (cfg) et celle que le collecteur applique (run),
   séparées par l'export. Les contrôles interrogent les machines simulées ; états confirmés ou non, notifications, disponibilité. */
(function (G) {
'use strict';
const X = G.BSU;
const { KINDS, clone, fmt, hash, loc, mkProc, node } = X._;
const { ETAT, SONDE, mesure, disqueAt, ev, dev, resolve, isIp, jlog } = X;

// ===================================================================== modèles fournis avec la plateforme
const HT = X.HT = {
  'generic-active-host-custom': { fr: 'une machine dont on teste seulement la réponse', sv: ['Base-Ping-LAN-custom'] },
  'OS-Linux-SNMP-custom': { fr: 'un serveur Linux interrogé en SNMP', sv: ['Base-Ping-LAN-custom', 'OS-Linux-Cpu-SNMP-custom', 'OS-Linux-Load-SNMP-custom', 'OS-Linux-Memory-SNMP-custom'] },
  'OS-Windows-SNMP-custom': { fr: 'un serveur Windows interrogé en SNMP', sv: ['Base-Ping-LAN-custom', 'OS-Windows-Cpu-SNMP-custom', 'OS-Windows-Memory-SNMP-custom'] },
  'Net-Cisco-Standard-SNMP-custom': { fr: 'un switch ou un routeur Cisco interrogé en SNMP', sv: ['Base-Ping-LAN-custom', 'Net-Cisco-Standard-Cpu-SNMP-custom'] },
};
const ST = X.ST = {
  'Base-Ping-LAN-custom': { d: 'Ping', mode: 'ping', w: '200,20%', c: '400,50%', u: 'ms', fr: 'la machine répond-elle ?', aide: 'temps en millisecondes, pertes en %' },
  'OS-Linux-Cpu-SNMP-custom': { d: 'Cpu', mode: 'cpu', w: '80', c: '90', u: '%', fr: 'occupation du processeur', aide: 'en % d\'occupation' },
  'OS-Linux-Load-SNMP-custom': { d: 'Load', mode: 'load', w: '4,3,2', c: '6,5,4', u: '', fr: 'charge moyenne du système', aide: 'trois nombres : 1, 5 et 15 minutes' },
  'OS-Linux-Memory-SNMP-custom': { d: 'Memory', mode: 'memory', w: '80', c: '90', u: '%', fr: 'mémoire occupée', aide: 'en % d\'occupation' },
  'OS-Linux-Disk-Generic-Name-SNMP-custom': { d: 'Disk-', mode: 'storage', w: '80', c: '90', u: '%', mac: 'DISKNAME', macd: '/', fr: 'place prise sur un disque', aide: 'en % de place prise' },
  'App-Protocol-HTTP-Response-custom': { d: 'Http', mode: 'http', w: '1', c: '3', u: 's', mac: 'HOSTNAME', macd: '', fr: 'un site web répond-il, et en combien de temps ?', aide: 'en secondes' },
  'Net-Cisco-Standard-Cpu-SNMP-custom': { d: 'Cpu', mode: 'cpu', w: '80', c: '90', u: '%', fr: 'processeur de l\'équipement', aide: 'en % d\'occupation' },
  'Net-Cisco-Standard-Traffic-Generic-Name-SNMP-custom': { d: 'Traffic-', mode: 'interfaces', w: '80', c: '90', u: '%', mac: 'INTERFACENAME', macd: 'TenGigabitEthernet1/1/1', fr: 'état et débit d\'un port', aide: 'en % de la vitesse du port' },
  'OS-Windows-Cpu-SNMP-custom': { d: 'Cpu', mode: 'cpu', w: '80', c: '90', u: '%', fr: 'occupation du processeur', aide: 'en % d\'occupation' },
  'OS-Windows-Memory-SNMP-custom': { d: 'Memory', mode: 'memory', w: '80', c: '90', u: '%', fr: 'mémoire occupée', aide: 'en % d\'occupation' },
  'OS-Windows-Disk-Generic-Name-SNMP-custom': { d: 'Disk-', mode: 'storage', w: '80', c: '90', u: '%', mac: 'DISKNAME', macd: 'C:', fr: 'place prise sur un disque', aide: 'en % de place prise' },
};
const PER = X.PER = { '24x7': { fr: 'Tout le temps', j: [0, 1, 2, 3, 4, 5, 6], h: [0, 24] }, workhours: { fr: 'Du lundi au vendredi, de 8 h à 18 h', j: [1, 2, 3, 4, 5], h: [8, 18] }, nonworkhours: { fr: 'Le soir, la nuit et le week-end', inv: 'workhours' }, none: { fr: 'Jamais', j: [], h: [0, 0] } };
const ouvert = X.ouvert = (p, t) => { const P = PER[p]; if (!P) return true; if (P.inv) return !ouvert(P.inv, t); const d = loc(t), h = d.getUTCHours() + d.getUTCMinutes() / 60; return P.j.includes(d.getUTCDay()) && h >= P.h[0] && h < P.h[1]; };
const CRIT = X.CRIT = { 1: 'Vitale', 2: 'Importante', 3: 'Confort' };
const hd = X.hd = k => { const i = k.indexOf('/'); return i < 0 ? [k, undefined] : [k.slice(0, i), k.slice(i + 1)]; };
const key = X.cle = (h, d) => d == null ? h : `${h}/${d}`;

// ===================================================================== configuration
const NHOST = X.NHOST = { on: true, tpl: 'generic-active-host-custom', com: '', ver: '2c', extra: '', crit: '', nt: true, cg: ['Administrateurs'], nper: 'workhours', nint: 0, ndel: 0, opt: { d: true, r: true }, parent: '' };
const NSVC = X.NSVC = { on: true, max: 3, int: 5, re: 1, per: '24x7', crit: '', nt: true, cg: ['Administrateurs'], nper: 'workhours', nint: 0, ndel: 0, opt: { w: true, u: true, c: true, r: true } };
const mkSvc = X.mkSvc = (h, t, o = {}) => { const T = ST[t], mac = o.mac != null ? o.mac : T.macd; return Object.assign({ h, t, d: T.d + (T.mode === 'storage' || T.mode === 'interfaces' ? mac : ''), w: T.w, c: T.c }, clone(NSVC), T.mac ? { mac } : {}, o); };
function ajoute(cfg, id, alias, ip, tpl, o = {}, sv = {}) { cfg.hosts[id] = Object.assign({ id, alias, ip }, clone(NHOST), { tpl }, o); for (const t of HT[tpl].sv) { const s = mkSvc(id, t, sv[ST[t].d] || {}); cfg.svcs[key(id, s.d)] = s; } }
X.cenAjoute = ajoute; X.cenSvc = (cfg, h, t, o) => { const s = mkSvc(h, t, o); cfg.svcs[key(h, s.d)] = s; return s; };
// la plateforme telle qu'Ondalis l'a livrée : quelques machines, réglages d'origine
function base() {
  const c = { hosts: {}, svcs: {}, contacts: {}, groups: {}, periods: Object.keys(PER) };
  for (const [id, n, m, r] of [['quentin', 'Quentin', 1, 'administrateur système'], ['sofiane', 'Sofiane', 1, 'administrateur réseau'], ['lea', 'Léa', 0, 'centre de services'], ['hugo', 'Hugo', 0, 'centre de services'], ['karim', 'Karim', 0, 'directeur informatique'], ['alternant', 'Toi', 0, 'en alternance']]) c.contacts[id] = { id, nom: n, mail: id === 'alternant' ? 'alternance@aurora-sport.fr' : `${id}@aurora-sport.fr`, sms: !!m, per: '24x7', role: r, on: true };
  c.groups = { Administrateurs: { id: 'Administrateurs', fr: 'Ceux qui réparent', m: ['quentin', 'sofiane'] }, Support: { id: 'Support', fr: 'Ceux qui répondent aux utilisateurs', m: ['lea', 'hugo'] }, Astreinte: { id: 'Astreinte', fr: 'Joignables jour et nuit, par SMS', m: ['quentin'], sms: true }, Direction: { id: 'Direction', fr: 'Informée des arrêts graves', m: ['karim'] } };
  ajoute(c, 'mon01', 'Supervision Centreon', '127.0.0.1', 'OS-Linux-SNMP-custom', { com: 'Aurora-lect-28' }); ajoute(c, 'fw01', 'Pare-feu', '10.20.99.1', 'generic-active-host-custom', { crit: '1' }); ajoute(c, 'srv-ad01', 'Annuaire', '10.20.10.10', 'OS-Windows-SNMP-custom', { com: 'Aurora-lect-28', crit: '1' }); ajoute(c, 'srv-fichiers01', 'Partages de fichiers', '10.20.10.20', 'OS-Windows-SNMP-custom', { com: 'Aurora-lect-28', crit: '2' });
  X.cenSvc(c, 'srv-fichiers01', 'OS-Windows-Disk-Generic-Name-SNMP-custom', { mac: 'D:' }); ajoute(c, 'sw-stade01', 'Switch du stade', '10.20.99.21', 'Net-Cisco-Standard-SNMP-custom', { com: 'Aurora-lect-28', crit: '2', parent: 'fw01' }); ajoute(c, 'imp-compta', 'Imprimante de la comptabilité', '10.20.30.8', 'generic-active-host-custom', { crit: '3' });
  return c;
}
X.cenNew = L => { const cfg = base(); L.C = { cfg, run: null, rt: {}, ev: [], mail: [], dts: [], dash: {}, audit: [], pas: {}, n: 0, exp: null, sale: false }; return L.C; };
// identifiants SNMP d'un hôte, tels que la commande de contrôle les transmet
const cred = h => { if (h.ver !== '3') return { v: h.ver, com: h.com }; const g = n => (new RegExp(`--${n}=(?:'([^']*)'|"([^"]*)"|(\\S+))`).exec(h.extra || '') || []).slice(1).find(x => x != null) || ''; const A = g('authpassphrase'), P = g('privpassphrase'); return { v: '3', user: g('snmp-username'), lvl: P ? 'authPriv' : A ? 'authNoPriv' : 'noAuthNoPriv', a: g('authprotocol') || 'MD5', A, x: g('privprotocol') || 'DES', X: P }; };
const nums = s => String(s == null ? '' : s).split(',').map(x => x.trim()).filter(x => x !== '').map(x => parseFloat(x));
// lance le contrôle d'un service ou d'un hôte (d = null) : même résultat que la sonde lancée à la main sur mon01
function controle(L, cfg, h, s) { const M = L.H.mon01, r = isIp(h.ip) ? { ip: h.ip } : resolve(L, M, h.ip); if (!r) return { st: s ? 3 : 2, v: null, out: `check: Invalid hostname/address - ${h.ip}`, perf: '' }; if (!s) return SONDE.ping(L, M, r.ip, {}); const T = ST[s.t], w = nums(s.w), c = nums(s.c);
  if (T.mode === 'ping') return SONDE.ping(L, M, r.ip, { w: w.length > 1 ? w : [w[0], 20], c: c.length > 1 ? c : [c[0], 50] }); if (T.mode === 'http') return SONDE.http(L, M, r.ip, { host: s.mac || null, w: w[0], c: c[0] }); return SONDE.snmp(L, M, r.ip, { mode: T.mode, cred: cred(h), name: s.mac, w: T.mode === 'load' ? w : w[0], c: T.mode === 'load' ? c : c[0] }); }
X.controle = controle;

// ===================================================================== le moteur : contrôles, états, notifications
const res = (cfg, k) => cfg.svcs[k] || cfg.hosts[k] || null;
const enArret = X.enArret = (L, k, t = L.now) => L.C.dts.find(d => t >= d.de && t < d.a && !d.off && (d.k === k || (d.svcs !== false && k.split('/')[0] === d.k)));
const nomEtat = X.nomEtat = (k, st) => st == null ? 'PENDING' : k.includes('/') ? ETAT[st] : st === 0 ? 'UP' : 'DOWN';
function note(L, e) { L.C.ev.push(Object.assign({ t: L.now, i: ++L.C.n }, e)); if (L.C.ev.length > 700) L.C.ev.splice(0, 100); }
function courriers(L, k, o, type, st) {
  const R = L.C.run, r = L.C.rt[k], [h, d] = X.hd(k); let n = 0; for (const g of o.cg) { const Gp = R.groups[g]; if (!Gp) continue; for (const id of Gp.m) { const c = R.contacts[id]; if (!c || !c.on || !ouvert(c.per, L.now)) continue; const via = Gp.sms && c.sms ? 'sms' : 'mail'; if (L.C.mail.some(m => m.t === L.now && m.to === id && m.k === k && m.via === via)) continue; L.C.mail.push({ t: L.now, i: ++L.C.n, to: id, via, type, k, st, out: r.out, g }); n++; note(L, { k: 'notif', h, d, st, hard: true, out: r.out, who: c.nom, via }); } } if (L.C.mail.length > 400) L.C.mail.splice(0, 100); return n; }
function notifie(L, k) {
  const R = L.C.run, o = res(R, k), r = L.C.rt[k], sv = k.includes('/'), h = R.hosts[k.split('/')[0]], hr = L.C.rt[h.id]; if (!r.hard || r.st == null) return;
  if (r.st === 0) { if (r.nt && o.opt.r && r.nst) courriers(L, k, o, 'RECOVERY', 0); r.nt = null; r.nst = 0; r.first = null; return; }
  if (r.first == null) r.first = L.now; if (!o.nt || r.ack || enArret(L, k) || (sv && hr.st === 1 && hr.hard)) return; if (!ouvert(o.nper, L.now)) return; const f = sv ? ['r', 'w', 'c', 'u'][r.st] : 'd'; if (!o.opt[f]) return; if (L.now - r.first < o.ndel * 6e4) return;
  if (r.nt && r.nst === r.st && !(o.nint > 0 && L.now - r.nt >= o.nint * 6e4)) return; if (courriers(L, k, o, 'PROBLEM', r.st)) { r.nt = L.now; r.nst = r.st; }
}
function enregistre(L, k, z, force) {
  const R = L.C.run, o = res(R, k), sv = k.includes('/'), r = L.C.rt[k], max = sv ? +o.max : 3, st = sv ? z.st : z.st === 2 ? 1 : 0, av = r.st, avH = r.hard; const [h, d] = X.hd(k);
  r.out = z.out; r.perf = z.perf; r.v = z.v; r.last = L.now; (r.hist = r.hist || []).push([L.now, z.v == null ? null : +(+z.v).toFixed(3)]); if (r.hist.length > 360) r.hist.shift();
  if (force || r.st == null) { r.n = 1; r.st = st; r.hard = force || st === 0 || max <= 1; r.since = r.since && force ? r.since : L.now; } else if (st === 0) { r.n = 1; r.hard = true; } else if (av === 0) { r.n = 1; r.hard = max <= 1; } else if (!r.hard) { r.n = Math.min(max, r.n + 1); r.hard = r.n >= max; } else r.n = max;
  if (force && st) r.n = max; if (!force) { r.st = st; if (av !== st) { r.since = L.now; if (st === 0 || !(r.ack && r.ack.sticky)) r.ack = st === 0 ? null : r.ack && r.ack.sticky ? r.ack : null; } if (av !== st || avH !== r.hard || (st && !r.hard)) note(L, { k: 'etat', h, d, st, av, hard: r.hard, n: r.n, max, out: z.out }); }
  if (r.hard) r.hs = { st, t: r.hs && r.hs.st === st ? r.hs.t : L.now }; r.next = L.now + (r.hard || st === 0 ? (sv ? o.int : 1) : (sv ? o.re : 1)) * 6e4; if (!force) notifie(L, k);
}
function un(L, k, force) { const R = L.C.run, [h, d] = X.hd(k), H = R.hosts[h]; if (!H || !H.on) return; const s = d != null ? R.svcs[k] : null; if (d != null && (!s || !s.on)) return; if (s && !force && !ouvert(s.per, L.now)) { L.C.rt[k].next = L.now + s.int * 6e4; return; } enregistre(L, k, controle(L, R, H, s), force); }
const toutes = c => [...Object.keys(c.hosts).filter(k => c.hosts[k].on), ...Object.keys(c.svcs).filter(k => c.svcs[k].on && c.hosts[c.svcs[k].h] && c.hosts[c.svcs[k].h].on)]; X.toutes = toutes;
// au début d'une mission : tout a déjà été contrôlé, les états sont confirmés
X.cenDemarre = (L, o = {}) => { const C = L.C; C.run = clone(C.cfg); C.exp = L.t0 - 20 * 864e5; for (const k of toutes(C.run)) { C.rt[k] = { st: null, hard: true, n: 1, since: (o.depuis || {})[k] || L.t0 - (6 + hash(k) % 30) * 864e5, last: null, next: 0, out: '', ack: null, vieux: true }; un(L, k, true); const r = C.rt[k]; r.next = L.now + (hash(k) % 240 + 20) * 1000; if (r.st) { r.nt = r.since; r.nst = r.st; r.first = r.since; } if (k.includes('/') && ST[C.run.svcs[k].t].mode === 'storage') r.d0 = r.v; } };
function croit(L, ms) { for (const H of Object.values(L.H)) for (const g of H.croit || []) { if (g.si && !(H.app || {})[g.si]) continue; const n = node(H, g.p); if (!n) continue; if (X.disk.diskFull(L, H, g.p, 'root')) continue; n.sz = (n.sz != null ? n.sz : (n.c || '').length) + g.oh * ms / 36e5; n.mt = L.now; } }
// fait avancer l'horloge : c'est le seul moyen de faire passer du temps, avec « sleep » au terminal
X.advance = (L, sec) => { const fin = L.now + sec * 1000, pas = sec > 7200 ? 6e4 : 15e3; while (L.now < fin) { const p = Math.min(pas, fin - L.now); L.now += p; croit(L, p); if (L.spec && L.spec.temps) L.spec.temps(L, p); if (!L.C || !L.C.run) continue; const K = toutes(L.C.run); for (const k of K) { const r = L.C.rt[k]; if (r && r.next <= L.now) un(L, k); else if (r && r.st && r.hard && !r.nt) notifie(L, k); else if (r && r.st && r.nt) notifie(L, k); } for (const d of L.C.dts) { if (!d.vu && L.now >= d.de) { d.vu = 1; note(L, { k: 'arret', h: hd(d.k)[0], d: hd(d.k)[1], out: `Début de la plage de maintenance : ${d.txt}`, who: d.who }); } } } L.ver = (L.ver || 0) + 1; };
KINDS['centengine.service'] = X._.simpleKind('centengine', '/usr/sbin/centengine /etc/centreon-engine/centengine.cfg', { user: 'centreo+', rss: 61400, mem: 0.8, cpu: 1.2 }); X.UNIT['centengine.service'] = ['Centreon Engine', 'https://docs.centreon.com', '/usr/sbin/centengine /etc/centreon-engine/centengine.cfg', 'multi-user.target'];
// petite application web d'Ondalis sur srv-app01 : son réglage « debug » la rend bavarde
X.UNIT['materiel.service'] = ['Site de prêt de matériel (Ondalis)', 'file:/opt/materiel/LISEZMOI', '/opt/materiel/bin/materiel --conf /etc/materiel/materiel.conf', 'multi-user.target'];
KINDS['materiel.service'] = { ident: 'materiel', start(L, H, name) { const c = String((node(H, '/etc/materiel/materiel.conf') || {}).c || ''), dbg = /^\s*debug\s*=\s*(1|true|on|yes)\s*$/mi.test(c); H.app = { debug: dbg }; const p = mkProc(H, { user: 'www-data', cmd: '/opt/materiel/bin/materiel --conf /etc/materiel/materiel.conf', comm: 'materiel', svc: name, rss: 88400, mem: 2.2, cpu: 3.1 }); jlog(L, H, 'materiel', `démarrage, niveau de détail : ${dbg ? 'debug (tout est écrit dans /var/log/materiel/debug.log)' : 'normal'}`, 6, { unit: name, pid: p.pid }); return { ok: true, pid: p.pid }; } };

// ===================================================================== actions de l'interface
const A = X.cen = {
  trace: (L, o, a) => { const J = L.C.audit = L.C.audit || []; J.push({ t: L.now, who: 'alternant', a, o }); if (J.length > 80) J.shift(); },
  verifie: (L, ks) => { for (const k of ks) if (L.C.rt[k]) un(L, k); ev(L, 'cen', { a: 'check', ks }); },
  ack: (L, ks, o) => { for (const k of ks) { const r = L.C.rt[k]; if (!r || !r.st) continue; r.ack = { t: L.now, txt: o.txt, sticky: o.sticky !== false, who: 'Toi' }; const [h, d] = X.hd(k); note(L, { k: 'ack', h, d, st: r.st, out: o.txt, who: 'Toi' }); } },
  unack: (L, k) => { L.C.rt[k].ack = null; const [h, d] = X.hd(k); note(L, { k: 'ack', h, d, out: 'Acquittement retiré', who: 'Toi' }); },
  arret: (L, ks, o) => { for (const k of ks) L.C.dts.push({ i: ++L.C.n, k, de: o.de, a: o.a, txt: o.txt, who: 'Toi', cree: L.now, svcs: o.svcs !== false }); }, annule: (L, i) => { const d = L.C.dts.find(x => x.i === i); if (d) d.off = true; },
  sauveHote: (L, h, o = {}) => { const c = L.C.cfg, neuf = !c.hosts[h.id]; c.hosts[h.id] = h; if (o.svcs) for (const t of HT[h.tpl].sv) { const s = mkSvc(h.id, t), k = key(h.id, s.d); if (!c.svcs[k]) c.svcs[k] = s; } L.C.sale = true; A.trace(L, h.id, neuf ? 'Hôte ajouté' : 'Hôte modifié'); return neuf; },
  sauveSvc: (L, s, old) => { const c = L.C.cfg; if (old && old !== key(s.h, s.d)) delete c.svcs[old]; A.trace(L, key(s.h, s.d), c.svcs[key(s.h, s.d)] || old ? 'Service modifié' : 'Service ajouté'); c.svcs[key(s.h, s.d)] = s; L.C.sale = true; }, supprime: (L, k) => { const c = L.C.cfg; if (c.svcs[k]) delete c.svcs[k]; else { delete c.hosts[k]; for (const s of Object.keys(c.svcs)) if (c.svcs[s].h === k) delete c.svcs[s]; } L.C.sale = true; A.trace(L, k, 'Suppression'); },
  sauveGroupe: (L, g) => { L.C.cfg.groups[g.id] = g; L.C.sale = true; A.trace(L, g.id, 'Groupe modifié'); }, sauveContact: (L, c) => { L.C.cfg.contacts[c.id] = c; L.C.sale = true; A.trace(L, c.nom, 'Contact modifié'); },
  // contrôle avant export : renvoie { err, warn, txt }, à la manière de « centengine -v »
  debogue: L => { const c = L.C.cfg, err = [], warn = []; for (const h of Object.values(c.hosts)) { if (!h.ip) err.push(`Host '${h.id}' has no address`); if (h.on && h.nt && !h.cg.length) warn.push(`Host '${h.id}' has no default contacts or contactgroups defined!`); } for (const k in c.svcs) { const s = c.svcs[k]; if (!c.hosts[s.h]) err.push(`Service '${s.d}': host '${s.h}' not found`); if (s.on && s.nt && !s.cg.length) warn.push(`Service '${s.d}' on host '${s.h}' has no default contacts or contactgroups defined!`); for (const g of s.cg) if (!c.groups[g]) err.push(`Contact group '${g}' specified in service '${k}' is not defined anywhere!`); } return { err, warn, txt: `Reading main configuration file '/var/cache/centreon/config/engine/1/centengine.DEBUG'.\nChecking objects...\n\tChecked ${Object.keys(c.svcs).length} services.\n\tChecked ${Object.keys(c.hosts).length} hosts.\n\tChecked ${Object.keys(c.contacts).length} contacts.\n\tChecked ${Object.keys(c.groups).length} contact groups.\n${warn.map(w => 'Warning: ' + w).concat(err.map(e => 'Error: ' + e)).join('\n')}${warn.length || err.length ? '\n' : ''}Total Warnings: ${warn.length}\nTotal Errors:   ${err.length}` }; },
  exporte: L => { const C = L.C, d = A.debogue(L); if (d.err.length) return d; C.run = clone(C.cfg); C.exp = L.now; C.sale = false; A.trace(L, 'Central', 'Configuration exportée'); const K = toutes(C.run); for (const k of Object.keys(C.rt)) if (!K.includes(k)) delete C.rt[k]; for (const k of K) if (!C.rt[k]) C.rt[k] = { st: null, hard: false, n: 1, since: L.now, last: null, next: L.now + (10 + hash(k) % 80) * 1000, out: '', ack: null, ne: L.now }; note(L, { k: 'cfg', h: 'Central', out: 'Configuration exportée, moteur redémarré', who: 'Toi' }); X.startUnit && jlog(L, L.H.mon01, 'centengine', 'Configuration reloaded, main loop continuing.', 6, { unit: 'centengine.service' }); ev(L, 'cen', { a: 'export' }); L.ver = (L.ver || 0) + 1; return d; },
};

// ===================================================================== mesures dans le temps, disponibilité
X.serie = (L, k, de, a, n = 120) => {
  const s = L.C.run.svcs[k] || L.C.cfg.svcs[k], hid = k.split('/')[0], h = L.C.run.hosts[hid] || L.C.cfg.hosts[hid]; if (!h) return []; const D = dev(L, hid) || X.devByIp(L, h.ip), mode = s ? ST[s.t].mode : 'ping', r = L.C.rt[k] || {}, P = L.C.pas[k] || [], PH = L.C.pas[hid] || []; if (!D) return [];
  return Array.from({ length: n + 1 }, (_, i) => { const t = de + (a - de) * i / n; if (t > L.now || (r.ne && t < r.ne)) return [t, null]; if (t >= L.t0 && r.hist && r.hist.length) { let b = null; for (const x of r.hist) if (Math.abs(x[0] - t) < Math.max((a - de) / n, 36e4) && (!b || Math.abs(x[0] - t) < Math.abs(b[0] - t))) b = x; if (b) return [t, b[1]]; } if (PH.some(x => x.st && !x.plan && t >= x.de && t < x.a) || (mode === 'http' && P.some(x => x.st === 2 && t >= x.de && t < x.a))) return [t, null];
    let v = mode === 'cpu' ? mesure.cpu(D, t) : mode === 'memory' ? mesure.mem(D, t) : mode === 'ping' ? mesure.rta(D, t) : mode === 'http' ? mesure.web(D, t) : mode === 'load' ? X.charge(D, t)[1] : mode === 'interfaces' ? mesure.net(D, t, 'in', (X.cartes(D).find(p => p.n === s.mac) || { i: 1 }).i) : null; if (mode === 'storage') { v = disqueAt(L, D, s.mac, t); if (v != null && r.d0 != null) { const c = X.disques(D).find(x => x.mp === s.mac); v = Math.max(0, v + r.d0 - c.pct); } } return [t, v == null ? null : +v.toFixed(3)]; });
};
// durées passées dans chaque état entre deux dates : le passé connu, puis les changements confirmés vus en direct
X.dispo = (L, k, de, a = L.now) => { const pas = (L.C.pas[k] || []).slice(), E = L.C.ev.filter(e => e.k === 'etat' && key(e.h, e.d) === k && e.hard), pts = []; const r = L.C.rt[k] || {}; for (const p of pas) pts.push({ t: p.de, st: p.st, plan: p.plan }, { t: Math.min(p.a, L.now), st: 0 }); if (!E.length && r.st && !pas.some(p => p.a >= L.t0)) pts.push({ t: Math.max(r.since, r.ne || 0), st: r.st }); for (const e of E) pts.push({ t: e.t, st: e.st }); pts.sort((x, y) => x.t - y.t);
  const o = { 0: 0, 1: 0, 2: 0, 3: 0, plan: 0, seg: [] }; let cur = { t: de, st: 0 }; const add = (x, y, st, plan) => { if (y <= x) return; const pl = plan || !!L.C.dts.find(d => !d.off && x >= d.de && x < d.a && (d.k === k || d.k === k.split('/')[0])); if (pl) o.plan += y - x; else o[st] += y - x; const z = o.seg[o.seg.length - 1]; if (z && z.st === st && z.plan === pl) z.a = y; else o.seg.push({ de: x, a: y, st, plan: pl }); }; for (const p of pts) { if (p.t <= de) { cur = { t: de, st: p.st, plan: p.plan }; continue; } if (p.t >= a) break; add(cur.t, p.t, cur.st, cur.plan); cur = p; } add(Math.max(de, cur.t), a, cur.st, cur.plan); o.tot = a - de; o.ko = k.includes('/') ? o[2] : o[1]; o.mes = o.tot - o.plan; o.taux = o.mes ? 100 * (o.mes - o.ko) / o.mes : 100; o.n = o.seg.filter(s => !s.plan && (k.includes('/') ? s.st === 2 : s.st === 1)).length; return o; };
X.compte = L => { const R = L.C.run, o = { h: { up: 0, down: 0, wait: 0 }, s: { ok: 0, w: 0, c: 0, u: 0, p: 0 }, ouv: 0 }; for (const k of toutes(R)) { const r = L.C.rt[k]; if (!k.includes('/')) o.h[r.st == null ? 'wait' : r.st ? 'down' : 'up']++; else o.s[r.st == null ? 'p' : ['ok', 'w', 'c', 'u'][r.st]]++; if (r.st && !r.ack && !enArret(L, k)) o.ouv++; } return o; };
})(typeof window !== 'undefined' ? window : globalThis);
