/* Uptime — cours btsparefeu : modèle du réseau du stade d'Aurora, sans DOM. Exposé sous window.BPF.
   - fw-stade : pare-feu à zones de type pfSense CE 2.9.2 (simulé). Configuration enregistrée (L.cfg) et configuration
     appliquée (L.act) sont distinctes, comme dans l'outil réel : « Enregistrer » ne suffit pas, il faut « Appliquer ».
   - Décision : zone d'arrivée, table des états, transfert de port, règles dans l'ordre (la première qui correspond gagne),
     refus par défaut journalisé, puis pare-feu local (nftables) et service de la machine visée.
   - web01 et proxy01 : jeux de règles nftables et configuration Squid réellement analysés, puis évalués.
   Le terminal (engine.js) et les consoles (console.js) lisent et modifient le même état L. */
(function (G) {
'use strict';
const X = G.BPF = {};
const clone = o => JSON.parse(JSON.stringify(o));
const p2 = n => String(n).padStart(2, '0');
const MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const T0 = Date.UTC(2027, 11, 13, 9, 5, 0); // lundi 13 décembre 2027, 9 h 05 (heure de Paris, stockée telle quelle)
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const fmt = {
  hms: t => { const d = new Date(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; },
  sys: t => { const d = new Date(t); return `${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${fmt.hms(t)}`; },
  iso: t => { const d = new Date(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  sl: t => { const d = new Date(t); return `${d.getUTCFullYear()}/${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())} ${fmt.hms(t)}`; },
  http: t => { const d = new Date(t - 36e5); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]}, ${p2(d.getUTCDate())} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${fmt.hms(d.getTime())} GMT`; },
  boot: t => { const d = new Date(t); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${fmt.iso(t)} 07:58:12 CET`; },
  fr: t => { const d = new Date(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${fmt.hms(t)}`; },
};
Object.assign(X, { clone, hash, rng, fmt, p2, T0, VERSION: '2.9.2-RELEASE' });

// ===================================================================== adresses
const ip2n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0); };
const n2ip = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const isIP = s => ip2n(s) != null;
const cidr = s => { const m = /^([\d.]+)(?:\/(\d{1,2}))?$/.exec(String(s)); if (!m || !isIP(m[1])) return null; const l = m[2] == null ? 32 : +m[2]; if (l > 32) return null; const size = 2 ** (32 - l), n = ip2n(m[1]); return { a: n - n % size, z: n - n % size + size - 1, l, ip: m[1] }; };
const inNet = (ip, net) => { const c = cidr(net), n = ip2n(ip); return !!c && n != null && n >= c.a && n <= c.z; };
const isPriv = ip => ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8'].some(n => inNet(ip, n));
const portOk = p => /^\d{1,5}$/.test(p) && +p >= 1 && +p <= 65535;
const portIn = (p, spec) => { const m = /^(\d+)(?::(\d+))?$/.exec(spec); return !!m && +p >= +m[1] && +p <= +(m[2] || m[1]); };
Object.assign(X, { ip2n, n2ip, isIP, cidr, inNet, isPriv, portOk });
X.PORTS = { 20: 'FTP-DATA', 21: 'FTP', 22: 'SSH', 25: 'SMTP', 53: 'DNS', 80: 'HTTP', 123: 'NTP', 443: 'HTTPS', 445: 'MS DS', 514: 'syslog', 3128: 'Squid', 3306: 'MariaDB', 3389: 'MS RDP' };
X.SVCNAME = { 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain', 80: 'http', 123: 'ntp', 443: 'https', 445: 'microsoft-ds', 514: 'shell', 3128: 'squid-http', 3306: 'mysql', 3389: 'ms-wbt-server', 8080: 'http-proxy' };

// ===================================================================== machines du stade et d'Internet
// dev : prise réseau (igcN) ou 'wan' pour une machine située sur Internet. svc : services à l'écoute.
const S_ = (n, u) => ({ n, u });
const HOSTS = {
  'adm-stade': { ip: '10.10.44.10', dev: 'igc4', role: 'ton poste d\'administration', kind: 'pc', svc: { 'tcp/22': S_('ssh', 'sshd') } },
  guichet01: { ip: '10.10.40.21', dev: 'igc1', role: 'guichet de vente', kind: 'pc', svc: { 'tcp/22': S_('ssh', 'sshd') } },
  guichet02: { ip: '10.10.40.22', dev: 'igc1', role: 'guichet de vente', kind: 'pc', svc: {} },
  'srv-billets': { ip: '10.10.41.10', dev: 'igc2', role: 'application et base de la billetterie', kind: 'srv', svc: { 'tcp/22': S_('ssh', 'sshd'), 'tcp/443': S_('https', 'nginx'), 'tcp/3306': S_('mysql', 'mariadbd') } },
  'srv-fichiers': { ip: '10.10.41.20', dev: 'igc2', role: 'dossiers partagés', kind: 'srv', svc: { 'tcp/22': S_('ssh', 'sshd'), 'tcp/445': S_('microsoft-ds', 'smbd') } },
  log01: { ip: '10.10.41.30', dev: 'igc2', role: 'journaux centralisés', kind: 'srv', svc: { 'tcp/22': S_('ssh', 'sshd'), 'udp/514': S_('syslog', 'rsyslogd') } },
  'portable-invite': { ip: '10.10.42.57', dev: 'igc3', role: 'ton portable de test, sur le Wi-Fi des visiteurs', kind: 'pc', svc: {} },
  'tel-visiteur': { ip: '10.10.42.88', dev: 'igc3', role: 'téléphone d\'un visiteur', kind: 'tel', svc: {} },
  web01: { ip: '10.10.43.10', dev: 'igc5', role: 'site public de la billetterie', kind: 'srv', svc: { 'tcp/22': S_('ssh', 'sshd'), 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx'), 'tcp/8080': S_('http-proxy', 'python3') } },
  proxy01: { ip: '10.10.43.20', dev: 'igc5', role: 'serveur mandataire (proxy)', kind: 'srv', svc: { 'tcp/22': S_('ssh', 'sshd'), 'tcp/3128': S_('squid-http', 'squid') } },
  'test-ondalis': { ip: '192.0.2.50', dev: 'wan', role: 'machine de test d\'Ondalis, sur Internet', kind: 'net', svc: { 'tcp/22': S_('ssh', 'sshd'), 'tcp/443': S_('https', 'nginx') } },
  'www.aurora-sport.fr': { ip: '203.0.113.80', dev: 'wan', role: 'site d\'Aurora', kind: 'net', svc: { 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx') } },
  'paiement.banque.example': { ip: '203.0.113.120', dev: 'wan', role: 'paiement par carte', kind: 'net', svc: { 'tcp/443': S_('https', 'nginx') } },
  'meteo.example': { ip: '203.0.113.140', dev: 'wan', role: 'site de météo', kind: 'net', svc: { 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx') } },
  'paris-en-ligne.example': { ip: '203.0.113.150', dev: 'wan', role: 'site de paris', kind: 'net', svc: { 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx') } },
  'streaming-foot.example': { ip: '203.0.113.160', dev: 'wan', role: 'matchs piratés', kind: 'net', svc: { 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx') } },
  'deb.debian.org': { ip: '203.0.113.200', dev: 'wan', role: 'mises à jour de Debian', kind: 'net', svc: { 'tcp/80': S_('http', 'nginx'), 'tcp/443': S_('https', 'nginx') } },
};
X.HOSTS = HOSTS;
X.WANIP = '198.51.100.66';
const NAMES = Object.fromEntries(Object.entries(HOSTS).map(([n, h]) => [/\./.test(n) ? n : n + '.stade.aurora.local', h.ip]));
Object.assign(NAMES, { 'fw-stade.stade.aurora.local': '10.10.44.1', 'billetterie.aurora-sport.fr': X.WANIP });
X.NAMES = NAMES;
X.byIP = ip => Object.keys(HOSTS).find(n => HOSTS[n].ip === ip) || null;
const DEVS = { igc0: '00:08:a2:12:4e:10', igc1: '00:08:a2:12:4e:11', igc2: '00:08:a2:12:4e:12', igc3: '00:08:a2:12:4e:13', igc4: '00:08:a2:12:4e:14', igc5: '00:08:a2:12:4e:15' };
X.DEVS = DEVS;
X.cable = { igc0: 'box de l\'opérateur', igc1: 'switch des guichets', igc2: 'baie des serveurs', igc3: 'borne Wi-Fi des visiteurs', igc4: 'bureau informatique', igc5: 'switch isolé : web01, proxy01' };

// ===================================================================== configuration du pare-feu
let seq = 0;
const rule = (ifk, act, proto, src, dst, dport, desc, o = {}) => Object.assign({ id: 'r' + (++seq), tr: 1700000000 + seq * 137, if: ifk, act, proto, src, sn: false, sport: '', dst, dn: false, dport: dport || '', log: false, dis: false, desc: desc || '', nat: '' }, o);
X.rule = rule;
const itf = (k, dev, name, ip, l, o = {}) => Object.assign({ k, dev, name, en: true, ip, l, gw: '', priv: false, bogon: false }, o);
X.itf = itf;
function baseCfg() {
  seq = 100;
  return {
    host: 'fw-stade', dom: 'stade.aurora.local',
    ifs: [itf('wan', 'igc0', 'WAN', X.WANIP, 29, { gw: '198.51.100.65', priv: true, bogon: true }), itf('lan', 'igc1', 'GUICHETS', '10.10.40.1', 25), itf('opt1', 'igc2', 'SERVEURS', '10.10.41.1', 24), itf('opt2', 'igc3', 'INVITES', '10.10.42.1', 24), itf('opt3', 'igc4', 'ADMIN', '10.10.44.1', 24)],
    aliases: [],
    rules: [
      rule('lan', 'pass', 'any', 'net:lan', 'any', '', 'Default allow LAN to any rule'),
      rule('opt1', 'pass', 'any', 'net:opt1', 'any', '', 'Serveurs vers partout (provisoire, 2023)'),
      rule('opt2', 'pass', 'any', 'net:opt2', 'any', '', 'Wi-Fi visiteurs : Internet'),
      rule('opt3', 'pass', 'any', 'net:opt3', 'any', '', 'Administration vers partout'),
    ],
    nat: [], outbound: 'automatic',
    sys: { antilock: true, webport: 443, sshd: true, logdef: true, rlog: true, rsrv: '10.10.41.30', user: 'admin', lang: 'fr_FR' },
  };
}
X.ifBy = (c, k) => c.ifs.find(i => i.k === k) || null;
X.ifName = (c, k) => (X.ifBy(c, k) || { name: k }).name;
X.ifNet = i => i && i.ip ? `${i.ip}/${i.l}` : '';
const ifOfIP = (c, ip) => c.ifs.find(i => i.en && i.ip && inNet(ip, X.ifNet(i))) || null;
const selfIP = (c, ip) => c.ifs.some(i => i.en && i.ip === ip);
X.aliasBy = (c, n) => c.aliases.find(a => a.name === n) || null;

// Une adresse de règle : any, self, net:<if>, ip:<if>, adresse, réseau ou nom d'alias
X.addrMatch = (c, spec, ip) => {
  if (spec === 'any') return true; if (spec === 'self') return selfIP(c, ip);
  const m = /^(net|ip):(\w+)$/.exec(spec); if (m) { const i = X.ifBy(c, m[2]); return !!i && !!i.ip && (m[1] === 'ip' ? i.ip === ip : inNet(ip, X.ifNet(i))); }
  if (cidr(spec)) return inNet(ip, spec);
  const a = X.aliasBy(c, spec); return !!a && a.type !== 'port' && a.vals.some(v => X.addrMatch(c, X.NAMES[v[0]] || v[0], ip));
};
X.portMatch = (c, spec, p) => { if (!spec) return true; if (/^\d+(:\d+)?$/.test(spec)) return portIn(p, spec); const a = X.aliasBy(c, spec); return !!a && a.type === 'port' && a.vals.some(v => X.portMatch(c, v[0], p)); };
X.addrLabel = (c, spec) => { if (spec === 'any') return '*'; if (spec === 'self') return 'Ce pare-feu'; const m = /^(net|ip):(\w+)$/.exec(spec); return m ? `${X.ifName(c, m[2])} ${m[1] === 'net' ? 'subnets' : 'address'}` : spec; };
const protoOk = (r, p) => r.proto === 'any' || r.proto === p || (r.proto === 'tcp/udp' && (p === 'tcp' || p === 'udp'));
const ruleHit = (c, r, f) => !r.dis && protoOk(r, f.proto) && X.addrMatch(c, r.src, f.src) !== !!r.sn && X.addrMatch(c, r.dst, f.dst) !== !!r.dn && (r.proto === 'any' || f.proto === 'icmp' || (X.portMatch(c, r.sport, f.sport) && X.portMatch(c, r.dport, f.dport)));
X.rulesOf = (c, k) => c.rules.filter(r => r.if === k);
// Règles intégrées, affichées en tête d'onglet et non modifiables
X.builtins = (c, k) => { const i = X.ifBy(c, k), o = []; if (!i) return o; if (i.priv) o.push({ id: 'b-priv', act: 'block', src: 'RFC 1918 networks', dst: '*', desc: 'Block private networks', tr: 12001 }); if (i.bogon) o.push({ id: 'b-bogon', act: 'block', src: 'Reserved, Not assigned by IANA', dst: '*', desc: 'Block bogon networks', tr: 11001 }); if (k === 'lan' && c.sys.antilock) o.push({ id: 'b-lock', act: 'pass', src: '*', dst: `${i.name} address`, dport: [c.sys.webport, 80], desc: 'Anti-Lockout Rule', tr: 10001 }); return o; };

// ===================================================================== nftables : analyse et évaluation
// Renvoie { ok, tables } ou { err: { l, c, c2, m } }, comme l'outil réel (un seul défaut signalé à la fois ici).
class NftErr extends Error { constructor(l, c, n, m) { super(m); this.l = l; this.c = c; this.n = n; } }
function nftLex(txt) {
  const out = []; txt.split('\n').forEach((ln, li) => { let i = 0; while (i < ln.length) { const ch = ln[i]; if (/\s/.test(ch)) { i++; continue; } if (ch === '#') break; if (ch === '"') { const j = ln.indexOf('"', i + 1); if (j < 0) throw new NftErr(li + 1, i + 1, 1, 'syntax error, unexpected junk'); out.push({ t: ln.slice(i + 1, j), q: 1, l: li + 1, c: i + 1, n: j - i + 1 }); i = j + 1; continue; } if (/[{};,]/.test(ch)) { out.push({ t: ch, l: li + 1, c: i + 1, n: 1, p: 1 }); i++; continue; } if (ch === '!' && ln[i + 1] === '=') { out.push({ t: '!=', l: li + 1, c: i + 1, n: 2 }); i += 2; continue; } let j = i; while (j < ln.length && !/[\s{};,"#]/.test(ln[j])) j++; out.push({ t: ln.slice(i, j), l: li + 1, c: i + 1, n: j - i }); i = j; } out.push({ t: '\n', nl: 1, l: li + 1, c: ln.length + 1, n: 1 }); }); return out;
}
const SVC2P = { ssh: 22, http: 80, https: 443, domain: 53, mysql: 3306, ntp: 123, 'http-alt': 8080, smtp: 25, ftp: 21, syslog: 514 };
function nftRule(T, i, end) { // analyse une règle entre i et end
  const bad = (k, m) => { const t = k || T[Math.min(end, T.length - 1)]; throw new NftErr(t.l, t.c, t.n, m || `syntax error, unexpected ${t.nl ? 'newline' : t.t === ';' ? 'semicolon' : t.t === '{' ? "'{'" : t.t === '}' ? "'}'" : /^\d+$/.test(t.t) ? 'number' : 'string'}`); };
  const m = [], s = []; let v = null; const at = k => (k < end ? T[k] : null); const need = k => at(k) || bad(T[end]);
  const values = ok => { let neg = false; if (at(i) && at(i).t === '!=') { neg = true; i++; } else if (at(i) && at(i).t === '==') i++; const vs = []; if (need(i).t === '{') { i++; while (need(i).t !== '}') { if (T[i].t === ',' || T[i].nl) { i++; continue; } vs.push(ok(T[i])); i++; } i++; if (!vs.length) bad(T[i - 1]); return { neg, vs, set: 1 }; } do { while (at(i) && at(i).t === ',') i++; vs.push(ok(need(i))); i++; } while (at(i) && at(i).t === ','); return { neg, vs }; };
  const port = t => { const x = t.t.replace(/[a-z][a-z-]*/g, w => SVC2P[w] || w); if (!/^\d+(-\d+)?$/.test(x)) bad(t, /^\w+$/.test(t.t) ? 'Could not resolve service: Servname not supported for ai_socktype' : null); if (x.split('-').some(q => +q > 65535)) bad(t, 'Value ' + x + ' exceeds valid range 0-65535'); return x; };
  const addr = t => { const r = /^([\d.]+)-([\d.]+)$/.exec(t.t); if (r && isIP(r[1]) && isIP(r[2])) return t.t; if (!cidr(t.t)) bad(t, 'Could not resolve hostname: Name or service not known'); return t.t; };
  while (i < end) {
    const t = T[i]; if (v) bad(t, 'Statement after terminal statement has no effect');
    if (t.t === 'ct') { if (need(i + 1).t !== 'state') bad(T[i + 1]); i += 2; m.push(Object.assign({ k: 'ct' }, values(x => { if (!/^(established|related|new|invalid|untracked)$/.test(x.t)) bad(x, `Could not parse conntrack state`); return x.t; }))); }
    else if (t.t === 'iif' || t.t === 'iifname' || t.t === 'oif' || t.t === 'oifname') { i++; m.push(Object.assign({ k: t.t }, values(x => { if (x.p) bad(x); if (!x.q && !/^[\w*.-]+$/.test(x.t)) bad(x); if (t.t === 'iif' && !/^(lo|ens18)$/.test(x.t)) bad(x, 'Interface does not exist'); return x.t; }))); }
    else if (t.t === 'ip') { const f = need(i + 1); if (f.t !== 'saddr' && f.t !== 'daddr' && f.t !== 'protocol') bad(f); i += 2; m.push(Object.assign({ k: f.t === 'protocol' ? 'l4' : f.t, w: f.t === 'protocol' ? 'ip protocol' : 'ip ' + f.t }, values(f.t === 'protocol' ? x => { if (!/^(tcp|udp|icmp)$/.test(x.t)) bad(x); return x.t; } : addr))); }
    else if (t.t === 'ip6') { i += 2; m.push(Object.assign({ k: 'v6', w: 'ip6 ' + need(i - 1).t }, values(x => x.t))); }
    else if (t.t === 'meta') { if (need(i + 1).t !== 'l4proto') bad(T[i + 1]); i += 2; m.push(Object.assign({ k: 'l4', w: 'meta l4proto' }, values(x => { if (!/^(tcp|udp|icmp|ipv6-icmp|icmpv6)$/.test(x.t)) bad(x); return x.t; }))); }
    else if (t.t === 'tcp' || t.t === 'udp') { const f = need(i + 1); if (f.t !== 'dport' && f.t !== 'sport') bad(f); i += 2; m.push(Object.assign({ k: f.t, pr: t.t }, values(port))); }
    else if (t.t === 'icmp' || t.t === 'icmpv6') { if (need(i + 1).t !== 'type') bad(T[i + 1]); i += 2; m.push(Object.assign({ k: 'icmp', w: t.t + ' type', v6: t.t === 'icmpv6' }, values(x => x.t))); }
    else if (t.t === 'limit') { if (need(i + 1).t !== 'rate') bad(T[i + 1]); const q = need(i + 2); if (!/^\d+\/(second|minute|hour|day)$/.test(q.t)) bad(q); s.push('limit rate ' + q.t); i += 3; }
    else if (t.t === 'log') { i++; let p = null; if (at(i) && at(i).t === 'prefix') { const q = need(i + 1); if (!q.q) bad(q); p = q.t; i += 2; } s.push('log' + (p != null ? ` prefix "${p}"` : '')); m.log = p == null ? '' : p; }
    else if (t.t === 'counter') { s.push('counter packets 0 bytes 0'); i++; }
    else if (t.t === 'comment') { s.push(`comment "${need(i + 1).t}"`); i += 2; }
    else if (t.t === 'accept' || t.t === 'drop' || t.t === 'return') { v = t.t; i++; }
    else if (t.t === 'reject') { v = 'reject'; i++; if (at(i) && at(i).t === 'with') i = end; }
    else bad(t);
  }
  if (!v && !s.length) bad(T[end]);
  const w = { ct: 'ct state', iif: 'iif', iifname: 'iifname', oif: 'oif', oifname: 'oifname' }; const q = k => /^(iif|oif)/.test(k);
  const txt = m.map(x => `${x.w || (x.pr ? `${x.pr} ${x.k}` : w[x.k])} ${x.neg ? '!= ' : ''}${x.set && x.vs.length > 1 ? `{ ${x.vs.join(', ')} }` : x.vs.map(z => q(x.k) ? `"${z}"` : z).join(',')}`).concat(s.filter(z => !/^comment/.test(z)), v || [], s.filter(z => /^comment/.test(z))).join(' ');
  return { m: m.map(x => clone(x)), log: m.log == null ? null : m.log, v, txt };
}
const HOOKS = ['input', 'forward', 'output', 'prerouting', 'postrouting'];
const PRIO = { filter: 0, '0': 0 };
X.nftParse = (txt, old) => {
  const tables = old ? clone(old) : []; let h = 1 + Math.max(0, ...tables.flatMap(t => t.chains.flatMap(c => [c.h, ...c.rules.map(r => r.h)])));
  let T, i = 0; const err = (t, m) => { const k = t || T[T.length - 1]; throw new NftErr(k.l, k.c, k.n, m || `syntax error, unexpected ${k.nl ? 'newline' : k.p ? `'${k.t}'` : 'string'}`); };
  const skip = () => { while (T[i] && (T[i].nl || T[i].t === ';')) i++; };
  const tab = (f, n) => tables.find(t => t.fam === f && t.name === n); const FAM = /^(ip|ip6|inet|arp|bridge|netdev)$/;
  const famName = () => { let f = 'ip'; if (T[i] && FAM.test(T[i].t)) f = T[i++].t; const n = T[i]; if (!n || n.nl || n.p) err(n); i++; return [f, n.t, n]; };
  const eol = () => { let j = i, d = 0; while (T[j] && !(d === 0 && (T[j].nl || T[j].t === ';' || T[j].t === '}'))) { if (T[j].t === '{') d++; if (T[j].t === '}') d--; j++; } return j; };
  const chainBody = c => { // après « { »
    for (;;) { skip(); const t = T[i]; if (!t) err(null, 'syntax error, unexpected end of file'); if (t.t === '}') { i++; return; }
      if (t.t === 'type') { const ty = T[i + 1], hk = T[i + 3], pr = T[i + 5]; if (!ty || !/^(filter|nat|route)$/.test(ty.t)) err(ty, ty && !ty.nl ? 'unknown chain type' : null); if (!T[i + 2] || T[i + 2].t !== 'hook') err(T[i + 2]); if (!hk || !HOOKS.includes(hk.t)) err(hk, hk && !hk.nl ? 'unknown chain hook' : null); if (!T[i + 4] || T[i + 4].t !== 'priority') err(T[i + 4]); if (!pr || pr.nl || !(pr.t in PRIO || /^-?\d+$/.test(pr.t))) err(pr); Object.assign(c, { type: ty.t, hook: hk.t, prio: pr.t === '0' ? 'filter' : pr.t }); i += 6; if (!T[i] || T[i].t !== ';') err(T[i]); i++; continue; }
      if (t.t === 'policy') { const p = T[i + 1]; if (!p || !/^(accept|drop)$/.test(p.t)) err(p, p && !p.nl ? 'syntax error, unexpected string, expecting accept or drop or \'$\'' : null); c.policy = p.t; i += 2; if (!T[i] || !(T[i].t === ';' || T[i].nl)) err(T[i]); i++; continue; }
      const e = eol(); const r = nftRule(T, i, e); r.h = h++; c.rules.push(r); i = e; } };
  const newChain = (t, n) => { let c = t.chains.find(x => x.name === n); if (!c) { c = { name: n, type: '', hook: '', prio: '', policy: 'accept', rules: [], h: h++ }; t.chains.push(c); } return c; };
  try {
    T = nftLex(txt); skip();
    while (i < T.length) {
      const t = T[i];
      if (t.t === 'flush') { i++; if (T[i] && T[i].t === 'ruleset') { tables.length = 0; i++; } else if (T[i] && T[i].t === 'chain') { i++; const [f, n, k] = famName(); const c = T[i++]; const tb = tab(f, n), ch = tb && tb.chains.find(x => x.name === c.t); if (!ch) err(k, 'No such file or directory'); ch.rules = []; } else err(T[i]); }
      else if (t.t === 'table') { i++; const [f, n] = famName(); if (!T[i] || T[i].t !== '{') err(T[i]); i++; let tb = tab(f, n); if (!tb) { tb = { fam: f, name: n, chains: [] }; tables.push(tb); } for (;;) { skip(); const k = T[i]; if (!k) err(null, 'syntax error, unexpected end of file'); if (k.t === '}') { i++; break; } if (k.t !== 'chain') err(k); const nm = T[i + 1]; if (!nm || nm.nl || nm.p) err(nm); if (!T[i + 2] || T[i + 2].t !== '{') err(T[i + 2]); i += 3; chainBody(newChain(tb, nm.t)); } }
      else if (t.t === 'add' || t.t === 'insert' || t.t === 'delete' || t.t === 'create') {
        const o = T[++i]; if (!o || o.nl) err(o); i++;
        if (o.t === 'table') { const [f, n, k] = famName(); if (t.t === 'delete') { const x = tables.findIndex(y => y.fam === f && y.name === n); if (x < 0) err(k, 'No such file or directory'); tables.splice(x, 1); } else if (!tab(f, n)) tables.push({ fam: f, name: n, chains: [] }); }
        else if (o.t === 'chain') { const [f, n, k] = famName(); const tb = tab(f, n); if (!tb) err(k, 'No such file or directory'); const c = T[i++]; if (!c || c.nl) err(c); if (t.t === 'delete') tb.chains = tb.chains.filter(x => x.name !== c.t); else { const ch = newChain(tb, c.t); if (T[i] && T[i].t === '{') { i++; chainBody(ch); } } }
        else { if (o.t !== 'rule') i--; const [f, n, k] = famName(); const tb = tab(f, n); if (!tb) err(k, 'No such file or directory' + (tables.length ? `; did you mean table ‘${tables[0].name}’ in family ${tables[0].fam}?` : '')); const c = T[i++]; const ch = c && tb.chains.find(x => x.name === c.t); if (!ch) err(c, c && !c.nl ? 'No such file or directory' : null); if (t.t === 'delete') { if (!T[i] || T[i].t !== 'handle') err(T[i]); const hd = T[i + 1], x = ch.rules.findIndex(r => hd && r.h === +hd.t); if (x < 0) err(hd, 'Could not process rule: No such file or directory'); ch.rules.splice(x, 1); i += 2; } else { const e = eol(); const r = nftRule(T, i, e); r.h = h++; if (t.t === 'insert') ch.rules.unshift(r); else ch.rules.push(r); i = e; } } }
      else err(t);
      if (T[i] && !T[i].nl && T[i].t !== ';') err(T[i]); skip();
    }
    return { ok: true, tables };
  } catch (e) { if (e instanceof NftErr) return { ok: false, err: { l: e.l, c: e.c, n: e.n, m: e.message } }; throw e; }
};
X.nftText = (tables, handles) => tables.map(t => `table ${t.fam} ${t.name} {${t.chains.map((c, i) => `${i ? '\n' : ''}\n\tchain ${c.name} {${handles ? ` # handle ${c.h}` : ''}${c.hook ? `\n\t\ttype ${c.type} hook ${c.hook} priority ${c.prio}; policy ${c.policy};` : ''}${c.rules.map(r => `\n\t\t${r.txt}${handles ? ` # handle ${r.h}` : ''}`).join('')}\n\t}`).join('')}\n}`).join('\n');
X.nftErrText = (file, txt, e) => { const ln = txt.split('\n')[e.l - 1] || ''; return `${file}:${e.l}:${e.c}-${e.c + e.n - 1}: Error: ${e.m}\n${ln.replace(/\t/g, ' ')}\n${' '.repeat(e.c - 1)}${'^'.repeat(e.n)}`; };
// f = { iif, src, dst, proto, dport, state } → { v, log }
X.nftEval = (tables, hook, f) => {
  for (const t of tables || []) for (const c of t.chains) {
    if (c.hook !== hook) continue; let v = null; const logs = [];
    for (const r of c.rules) {
      const ok = r.m.every(x => { const any = fn => x.vs.some(fn) !== !!x.neg; const rg = (p, s) => { const [a, b] = s.split('-').map(Number); return p >= a && p <= (b || a); };
        if (x.k === 'ct') return any(s => s === f.state); if (x.k === 'iif' || x.k === 'iifname') return any(s => s === f.iif); if (x.k === 'oif' || x.k === 'oifname') return any(s => s === 'ens18');
        if (x.k === 'saddr' || x.k === 'daddr') { const ip = x.k === 'saddr' ? f.src : f.dst; return any(s => /-/.test(s) ? ip2n(ip) >= ip2n(s.split('-')[0]) && ip2n(ip) <= ip2n(s.split('-')[1]) : inNet(ip, s)); }
        if (x.k === 'l4') return any(s => s === f.proto); if (x.k === 'dport') return x.pr === f.proto && any(s => rg(+f.dport, s)); if (x.k === 'sport') return x.pr === f.proto && any(s => rg(+f.sport, s)); if (x.k === 'icmp') return !x.v6 && f.proto === 'icmp' && any(s => s === 'echo-request' || s === '8'); return false; });
      if (!ok) continue; if (r.log != null) logs.push(r.log); if (r.v) { v = r.v; break; }
    }
    if (!v || v === 'return') v = c.policy; if (v !== 'accept') return { v, logs };
    if (logs.length) return { v, logs };
  }
  return { v: 'accept', logs: [] };
};

// ===================================================================== Squid : analyse et décision
const SQ_ACL = ['src', 'dst', 'dstdomain', 'dstdom_regex', 'port', 'method', 'proto', 'url_regex', 'urlpath_regex', 'time', 'localport', 'myportname', 'proxy_auth', 'maxconn', 'arp'];
const SQ_DIR = ['cache_mem', 'cache_dir', 'cache_mgr', 'cache_log', 'cache', 'access_log', 'logformat', 'logfile_rotate', 'coredump_dir', 'refresh_pattern', 'dns_nameservers', 'visible_hostname', 'error_directory', 'maximum_object_size', 'forwarded_for', 'via', 'deny_info', 'error_default_language', 'pid_filename', 'shutdown_lifetime', 'request_header_access', 'half_closed_clients'];
const BUILTIN = ['all', 'manager', 'localhost', 'to_localhost', 'to_linklocal', 'CONNECT'];
// read(path) → texte ou null ; list(motif) → chemins. Renvoie { ok, acls, access, port, out[], err }
X.squidParse = (file, read, list) => {
  const R = { ok: true, acls: {}, access: [], port: 3128, out: [], err: null, files: [] }; const say = m => R.out.push(m);
  const doFile = (path, depth) => {
    const txt = read(path); if (txt == null) { R.ok = false; R.err = `FATAL: Unable to open configuration file: ${path}: (2) No such file or directory`; return; }
    say(`Processing Configuration File: ${path} (depth ${depth})`); R.files.push(path);
    const L = txt.split('\n');
    for (let n = 0; n < L.length && R.ok; n++) {
      const ln = L[n].replace(/(^|\s)#.*$/, '').trim(); if (!ln) continue; const w = ln.match(/"[^"]*"|\S+/g); const bung = why => { if (why) say(why); R.ok = false; R.err = `FATAL: Bungled ${path} line ${n + 1}: ${ln}`; R.at = { path, n: n + 1, ln }; };
      say(`Processing: ${ln}`);
      if (w[0] === 'include') { for (const p of list(w[1])) { doFile(p, depth + 1); if (!R.ok) return; } continue; }
      if (w[0] === 'acl') {
        const [, name, type, ...vals] = w; if (!name || !type) { bung('ERROR: aclParseAclLine: missing ACL name or type'); continue; } if (!SQ_ACL.includes(type)) { bung(`ERROR: Invalid ACL type '${type}'`); continue; }
        const a = R.acls[name]; if (a && a.type !== type) { bung(`ERROR: ACL '${name}' already exists with different type.`); continue; }
        const V = []; for (const v of vals) { if (v[0] === '-') continue; if (v[0] === '"') { const f = v.slice(1, -1), c = read(f); if (c == null) { bung(`ERROR: Can not open file ${f} for reading`); break; } R.files.push(f); V.push(...c.split('\n').map(x => x.replace(/#.*$/, '').trim()).filter(Boolean)); } else V.push(v); } if (!R.ok) continue;
        if (type === 'src' || type === 'dst') { const k = V.find(v => !cidr(v.replace(/\/255.*$/, '')) && !/^(all|[\da-f:]+(\/\d+)?|[\d.]+-[\d.]+(\/\d+)?)$/i.test(v)); if (k) { bung(`ERROR: Unknown host '${k}'`); continue; } }
        if (type === 'port' && V.some(v => !/^\d+(-\d+)?$/.test(v))) { bung(`ERROR: Invalid port value`); continue; }
        if (!V.length) say(`WARNING: empty ACL: acl ${name} ${type}`); if (a) a.vals.push(...V); else R.acls[name] = { type, vals: V }; continue;
      }
      if (w[0] === 'http_access') { if (w[1] !== 'allow' && w[1] !== 'deny') { bung(`ERROR: aclParseAccessLine: ${path} line ${n + 1}: expecting 'allow' or 'deny', got '${w[1] || ''}'.`); continue; } const names = w.slice(2); if (!names.length) { say('aclParseAccessLine: Access line contains no ACL\'s, skipping'); continue; } const k = names.find(x => !R.acls[x.replace(/^!/, '')] && !BUILTIN.includes(x.replace(/^!/, ''))); if (k) { bung(`ERROR: ACL not found: ${k.replace(/^!/, '')}`); continue; } R.access.push({ act: w[1], names, path, n: n + 1, ln }); continue; }
      if (w[0] === 'http_port') { const m = /(\d+)$/.exec(w[1] || ''); if (!m) { bung(); continue; } R.port = +m[1]; continue; }
      if (!SQ_DIR.includes(w[0])) say(`${path}:${n + 1} unrecognized: '${w[0]}'`);
    }
  };
  doFile(file, 0); return R;
};
const JOUR = 'SMTWHFA';
X.squidDecide = (R, q) => { // q = { src, host, port, method, t }
  const dom = (v, h) => v[0] === '.' ? h === v.slice(1) || h.endsWith(v) : h === v;
  const hit = n => { const neg = n[0] === '!', k = n.replace(/^!/, ''); let r; const a = R.acls[k];
    if (k === 'all') r = true; else if (k === 'CONNECT') r = q.method === 'CONNECT'; else if (k === 'localhost') r = q.src === '127.0.0.1'; else if (!a) r = false;
    else if (a.type === 'src') r = a.vals.some(v => v === 'all' || (cidr(v) ? inNet(q.src, v) : (/^[\d.]+-[\d.]+/.test(v) && ip2n(q.src) >= ip2n(v.split('-')[0]) && ip2n(q.src) <= ip2n(v.split('-')[1].split('/')[0])))); else if (a.type === 'dstdomain') r = a.vals.some(v => dom(v, q.host)); else if (a.type === 'dst') r = a.vals.some(v => inNet(X.NAMES[q.host] || q.host, v));
    else if (a.type === 'port') r = a.vals.some(v => { const [x, y] = v.split('-').map(Number); return q.port >= x && q.port <= (y || x); }); else if (a.type === 'method') r = a.vals.includes(q.method); else if (a.type === 'url_regex' || a.type === 'dstdom_regex') r = a.vals.some(v => { try { return new RegExp(v, 'i').test(q.host); } catch (e) { return false; } });
    else if (a.type === 'time') { const d = new Date(q.t), j = JOUR[d.getUTCDay()], hm = d.getUTCHours() * 60 + d.getUTCMinutes(); const days = a.vals.find(v => /^[SMTWHFAD]+$/.test(v)), rg = a.vals.find(v => /-/.test(v)); const m = s => { const [x, y] = s.split(':').map(Number); return x * 60 + y; }; r = (!days || days.includes(j) || (/D/.test(days) && !/[SA]/.test(j))) && (!rg || (hm >= m(rg.split('-')[0]) && hm <= m(rg.split('-')[1]))); } else r = false;
    return neg ? !r : r; };
  for (const a of R.access) if (a.names.every(hit)) return { ok: a.act === 'allow', by: a };
  const last = R.access[R.access.length - 1]; return { ok: !!last && last.act === 'deny', by: null }; // sans règle finale, Squid inverse la dernière
};

// ===================================================================== fichiers des serveurs
const SQUIDCONF = `# Configuration de Squid 6.13 (extrait, Debian 13)
acl SSL_ports port 443
acl Safe_ports port 80
acl Safe_ports port 21
acl Safe_ports port 443
acl Safe_ports port 1025-65535

http_access deny !Safe_ports
http_access deny CONNECT !SSL_ports
http_access allow localhost manager
http_access deny manager

# Tes regles vont dans un fichier a part, lu ici :
include /etc/squid/conf.d/*.conf

http_access allow localhost
http_access deny all

http_port 3128
coredump_dir /var/spool/squid
`;
const NFTDEF = '#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter;\n\t}\n\tchain forward {\n\t\ttype filter hook forward priority filter;\n\t}\n\tchain output {\n\t\ttype filter hook output priority filter;\n\t}\n}\n';
const HOME = '/home/alternant';
X.HOME = HOME;
const F = (c, o = 'root', m = 420) => ({ c, o, m }); // 420 = 0644, 416 = 0640
function baseFS(n) {
  const h = HOSTS[n] || { ip: '' };
  const fs = { [HOME + '/.profile']: F('# ~/.profile\n', 'alternant'), '/etc/hostname': F(n + '\n'), '/etc/hosts': F(`127.0.0.1\tlocalhost\n127.0.1.1\t${n}.stade.aurora.local\t${n}\n`) };
  if (n === 'web01') Object.assign(fs, { '/etc/nftables.conf': F(NFTDEF, 'root', 493), '/var/www/html/index.html': F('<h1>Billetterie du stade</h1>\n') });
  if (n === 'proxy01') Object.assign(fs, { '/etc/squid/squid.conf': F(SQUIDCONF), '/etc/squid/conf.d/debian.conf': F('#\n# Squid configuration settings for Debian\n#\n\n# Logs are managed by logrotate on Debian\nlogfile_rotate 0\n'), '/var/log/squid/access.log': F('', 'proxy', 416), '/etc/nftables.conf': F(NFTDEF, 'root', 493) });
  if (n === 'log01') fs['/var/log/fw-stade/filter.log'] = { dyn: 'nuit', c: '', o: 'root', m: 420 };
  if (n === 'fw-stade') return { '/var/log/filter.log': { dyn: 'jour', c: '', o: 'root', m: 384 }, '/root/.profile': F('# .profile\n') };
  return fs;
}
let nuit = null;
X.readFile = (L, h, p) => { const f = L.H[h].fs[p]; if (!f) return null; if (!f.dyn) return f.c; const live = L.log.map(e => X.rawLog(e, L.act)).join('\n'); return (f.dyn === 'nuit' ? (nuit ||= X.nightLog()) : '') + (live ? live + '\n' : ''); };
const dirOf = p => p.replace(/\/[^/]*$/, '') || '/';
X.dirOf = dirOf;
X.baseFS = baseFS;

// ===================================================================== état d'une mission
X.base = () => {
  const cfg = baseCfg();
  const L = { clock: T0, cfg, act: clone(cfg), dirty: {}, H: {}, log: [], paq: [], states: [], hits: {}, ev: [], ui: {}, seen: {}, R: {}, hist: [{ t: T0 - 864e5 * 211, d: 'Mise à jour du système (Ondalis)' }], D: { tests: [], sch: null, notes: {}, backups: [] }, klog: {}, id: 1000, ver: 0 };
  for (const n of ['adm-stade', 'guichet01', 'portable-invite', 'web01', 'proxy01', 'log01', 'test-ondalis', 'fw-stade']) L.H[n] = { fs: baseFS(n), nft: [], u: {} };
  L.H.web01.u = { nginx: ['active', 1], nftables: ['inactive', 0], ssh: ['active', 1], 'outil-photo': ['active', 1] };
  L.H.proxy01.u = { squid: ['active', 1], nftables: ['inactive', 0], ssh: ['active', 1] };
  L.H.log01.u = { rsyslog: ['active', 1], ssh: ['active', 1] };
  X.squidLoad(L);
  return L;
};
X.ev = (L, k, d) => { if (!L.quiet) { L.ev.push(Object.assign({ k }, d)); if (L.ev.length > 600) L.ev.splice(0, L.ev.length - 600); } };
X.has = (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e)));
const touch = L => { L.ver++; };
X.touch = touch;
X.snapshot = L => { const o = {}; for (const k of ['clock', 'cfg', 'act', 'dirty', 'H', 'log', 'paq', 'states', 'hits', 'ev', 'ui', 'seen', 'hist', 'D', 'id', 'squid', 'klog']) o[k] = L[k]; return JSON.stringify(o); };
X.restoreInto = (L, snap) => { const o = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); Object.assign(L, o); L.R = {}; L.ver = 0; return L; };
X.squidRead = L => ({ read: p => { const f = L.H.proxy01.fs[p]; return f ? f.c : null; }, list: g => { const re = new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$'); return Object.keys(L.H.proxy01.fs).filter(p => re.test(p)).sort(); } });
X.squidLoad = L => { const r = X.squidRead(L), R = X.squidParse('/etc/squid/squid.conf', r.read, r.list); L.squid = R.ok ? { acls: R.acls, access: R.access, port: R.port } : null; return R; };

// ===================================================================== le trajet d'une connexion
// flow(L, 'guichet01', '10.10.41.10', 'tcp', 443, { commit }) → { v, ok, why, steps, rule, iface, nat, final }
//   v : 'ouvert' (service joint), 'fermé' (machine jointe, rien n'écoute), 'filtré' (silence), 'rejeté', 'injoignable'
X.flow = (L, from, dst, proto = 'tcp', dport = 0, o = {}) => {
  const H = HOSTS[from]; const c = L.act; const src = H ? H.ip : from; const dev = H ? H.dev : 'wan'; const sport = 32768 + hash(from + dst + dport + L.clock) % 28000;
  const steps = []; const out = (v, why, x = {}) => { const r = Object.assign({ v, ok: v === 'ouvert', why, steps, from, src, dst, proto, dport, sport }, x); if (o.commit) { commit(L, r); } return r; };
  const deliver = (hn, viaSrc, x) => {
    const T = HOSTS[hn]; const st = L.H[hn]; const p = x.port != null ? x.port : dport;
    if (T.dev !== 'wan' && st && st.nft && st.nft.length) { const e = X.nftEval(st.nft, 'input', { iif: 'ens18', src: viaSrc, dst: T.ip, proto, dport: p, sport, state: 'new' }); if (e.logs.length) x.nlog = [hn, e.logs[0], p]; steps.push({ k: 'hôte', ok: e.v === 'accept', t: `${hn} : pare-feu local (nftables) ${e.v === 'accept' ? 'laisse entrer' : 'refuse'}` }); if (e.v === 'drop') return out('filtré', 'nft', x); if (e.v === 'reject') return out('rejeté', 'nft', x); }
    if (proto === 'icmp') { steps.push({ k: 'service', ok: true, t: `${hn} répond` }); return out('ouvert', 'ok', x); }
    const s = T.svc[proto + '/' + p]; const live = s && !(hn === 'proxy01' && p === 3128 && (L.H.proxy01.u.squid || [])[0] !== 'active') && !(hn === 'web01' && p === 8080 && (L.H.web01.u['outil-photo'] || [])[0] !== 'active') && !(hn === 'web01' && (p === 80 || p === 443) && L.H.web01.u.nginx[0] !== 'active');
    steps.push({ k: 'service', ok: !!live, t: live ? `${hn} : ${s.u} écoute sur le port ${p}` : `${hn} : rien n'écoute sur le port ${p}` }); return live ? out('ouvert', 'ok', Object.assign({ svc: s.n }, x)) : out('fermé', 'noservice', x);
  };
  if (H && dst === src) return deliver(from, src, { local: 1, final: dst });
  // même réseau : le switch suffit, le pare-feu ne voit rien
  const nb = X.byIP(dst); if (nb && H && HOSTS[nb].dev === dev && dev !== 'wan') { steps.push({ k: 'switch', ok: true, t: `${from} et ${nb} sont dans le même réseau : le pare-feu n'est pas traversé` }); return deliver(nb, src, { direct: 1, final: dst }); }
  if (dev === 'wan' && nb && HOSTS[nb].dev === 'wan') return deliver(nb, src, { direct: 1, final: dst });
  const I = c.ifs.find(i => i.dev === (dev === 'wan' ? 'igc0' : dev));
  if (!I || !I.en || !I.ip) { steps.push({ k: 'zone', ok: false, t: `Le port ${dev} du pare-feu n'est pas configuré : pas de passerelle` }); return out('injoignable', 'nogw'); }
  if (dev === 'wan' && isPriv(dst)) { steps.push({ k: 'route', ok: false, t: `${dst} est une adresse privée : Internet ne sait pas la joindre` }); return out('filtré', 'prive'); }
  if (dev === 'wan' && dst !== I.ip) { steps.push({ k: 'route', ok: false, t: `Personne ne répond à ${dst}` }); return out('filtré', 'nohost'); }
  steps.push({ k: 'zone', ok: true, t: `Arrivée sur l'interface ${I.name}` });
  const f = { src, dst, proto, dport, sport }; const x = { iface: I.k, final: dst };
  if (I.k === 'wan' && I.priv && isPriv(src)) { steps.push({ k: 'règle', ok: false, t: 'Règle intégrée : Block private networks' }); return out('filtré', 'rule', Object.assign(x, { rule: 'b-priv', act: 'block', logged: true })); }
  const nat = c.nat.find(n => !n.dis && n.if === I.k && protoOk(n, proto) && proto !== 'icmp' && X.addrMatch(c, n.src, src) && X.addrMatch(c, n.dst, dst) && X.portMatch(c, n.dport, dport));
  if (nat) { f.dst = nat.tip; f.dport = +nat.tport || dport; x.nat = nat.id; x.final = f.dst; x.port = f.dport; steps.push({ k: 'nat', ok: true, t: `Transfert de port : ${dst}:${dport} devient ${f.dst}:${f.dport}` }); }
  let hit = null; if (I.k === 'lan' && c.sys.antilock && proto === 'tcp' && f.dst === I.ip && (f.dport === c.sys.webport || f.dport === 80)) hit = { id: 'b-lock', act: 'pass', desc: 'Anti-Lockout Rule' };
  if (!hit) hit = X.rulesOf(c, I.k).find(r => ruleHit(c, r, f)) || null;
  x.rule = hit ? hit.id : 'default'; x.act = hit ? hit.act : 'block'; x.logged = hit ? !!hit.log : c.sys.logdef;
  const lab = hit ? `« ${hit.desc || 'règle sans description'} »` : '« Default deny rule IPv4 » (aucune règle ne correspond)';
  steps.push({ k: 'règle', ok: x.act === 'pass', t: `${x.act === 'pass' ? 'Autorisé' : x.act === 'reject' ? 'Rejeté' : 'Bloqué'} par ${lab}` });
  if (x.act === 'block') return out('filtré', 'rule', x); if (x.act === 'reject') return out('rejeté', 'rule', x);
  if (selfIP(c, f.dst)) { const p = f.dport; const ok = proto === 'icmp' || (p === 53 && (proto === 'udp' || proto === 'tcp')) || (proto === 'tcp' && (p === c.sys.webport || p === 80)) || (proto === 'tcp' && p === 22 && c.sys.sshd) || (proto === 'udp' && p === 123); steps.push({ k: 'service', ok, t: ok ? `Le pare-feu lui-même répond${proto === 'icmp' ? '' : ` sur le port ${p}`}` : `Le pare-feu n'écoute pas sur le port ${p}` }); return ok ? out('ouvert', 'ok', Object.assign(x, { self: 1, svc: X.SVCNAME[p] })) : out('fermé', 'noservice', Object.assign(x, { self: 1 })); }
  const O = ifOfIP(c, f.dst); if (O && O.k !== 'wan') { const hn = X.byIP(f.dst); x.oif = O.k; if (!hn || HOSTS[hn].dev !== O.dev) { steps.push({ k: 'route', ok: false, t: `Personne ne porte l'adresse ${f.dst} dans ${O.name}` }); return out('injoignable', 'nohost', x); } steps.push({ k: 'route', ok: true, t: `Sortie par l'interface ${O.name}` }); return deliver(hn, src, x); }
  if (isPriv(f.dst)) { steps.push({ k: 'route', ok: false, t: `Aucune interface du pare-feu ne porte le réseau de ${f.dst}` }); return out('filtré', 'noroute', x); }
  const hn = X.byIP(f.dst); x.oif = 'wan'; steps.push({ k: 'route', ok: true, t: `Sortie par WAN, avec l'adresse publique ${X.WANIP}` }); if (!hn) { steps.push({ k: 'service', ok: false, t: `${f.dst} ne répond pas` }); return out('filtré', 'nohost', x); }
  return deliver(hn, X.WANIP, x);
};
function commit(L, r) {
  L.clock += 1000 + hash(r.dst + r.dport) % 4000;
  if (r.iface) { const dev = (X.ifBy(L.act, r.iface) || {}).dev; if (r.rule && r.rule !== 'default') { const h = L.hits[r.rule] = L.hits[r.rule] || { n: 0, b: 0 }; h.n++; h.b += r.act === 'pass' ? 1500 + hash(r.dst + r.dport) % 9000 : 60; }
    L.paq.push({ t: L.clock, if: r.iface, oif: r.act === 'pass' ? r.oif || '' : '', act: r.act, src: r.src, sport: r.sport, dst: r.dst, fin: r.final || r.dst, dport: r.dport, fport: r.port || r.dport, proto: r.proto, v: r.v }); if (L.paq.length > 40) L.paq.shift();
    if (r.logged) { L.log.push({ t: L.clock, dev, if: r.iface, act: r.act === 'pass' ? 'pass' : 'block', src: r.src, sport: r.proto === 'icmp' ? 0 : r.sport, dst: r.final || r.dst, dport: r.proto === 'icmp' ? 0 : r.port || r.dport, proto: r.proto, rule: r.rule }); if (L.log.length > 400) L.log.shift(); }
    if (r.act === 'pass') { L.states.push({ if: r.iface, oif: r.oif, proto: r.proto, src: r.src, sport: r.sport, dst: r.final || r.dst, dport: r.port || r.dport, orig: r.nat ? r.dst : '', st: r.v === 'ouvert' ? (r.proto === 'tcp' ? 'ESTABLISHED:ESTABLISHED' : r.proto === 'udp' ? 'MULTIPLE:SINGLE' : '0:0') : r.v === 'fermé' ? 'CLOSED:SYN_SENT' : 'CLOSED:SYN_SENT', t: L.clock }); if (L.states.length > 60) L.states.shift(); } }
  if (r.nlog) { const [hn, pfx, p] = r.nlog, K = L.klog[hn] = L.klog[hn] || [], s = hash(r.src + r.sport + L.clock); K.push(`${fmt.sys(L.clock)} ${hn} kernel: ${pfx}IN=ens18 OUT= MAC=bc:24:11:43:00:10:bc:24:11:43:00:${r.direct ? '20' : '01'}:08:00 SRC=${r.src} DST=${HOSTS[hn].ip} LEN=60 TOS=0x00 PREC=0x00 TTL=${r.direct ? 64 : 63} ID=${s % 65000} DF PROTO=${r.proto.toUpperCase()}${r.proto === 'icmp' ? ' TYPE=8 CODE=0' : ` SPT=${r.sport} DPT=${p} WINDOW=64240 RES=0x00 SYN URGP=0`}`); if (K.length > 60) K.shift(); }
  touch(L);
}
X.commit = commit;
// Un flux de retour vers une machine qui a posé un pare-feu local : la réponse doit être acceptée (état « established »)
X.reply = (L, from, r) => { const st = L.H[from]; if (!r.ok || !st || !st.nft || !st.nft.length || HOSTS[from].dev === 'wan') return true; return X.nftEval(st.nft, 'input', { iif: r.local ? 'lo' : 'ens18', src: r.dst, dst: HOSTS[from].ip, proto: r.proto, dport: r.sport, sport: r.dport, state: 'established' }).v === 'accept'; };
X.gwOf = n => { const h = HOSTS[n]; const m = { igc1: '10.10.40.1', igc2: '10.10.41.1', igc3: '10.10.42.1', igc4: '10.10.44.1', igc5: '10.10.43.1', wan: '192.0.2.1' }; return h ? m[h.dev] : null; };
X.resolve = (L, from, name, o = {}) => { if (isIP(name)) return { ip: name }; const h = HOSTS[from]; if (name === 'localhost' || name === from) return { ip: name === 'localhost' ? '127.0.0.1' : h.ip }; const full = NAMES[name] ? name : NAMES[name + '.stade.aurora.local'] ? name + '.stade.aurora.local' : null;
  if (h.dev !== 'wan') { const r = X.flow(L, from, X.gwOf(from), 'udp', 53, o); if (!r.ok || !X.reply(L, from, r)) return { err: 'dns', r }; } else if (full && /aurora\.local$/.test(full)) return { err: 'nx' }; return full ? { ip: NAMES[full], name: full } : { err: 'nx' }; };
// Raccourcis des objectifs : évaluation sur la configuration appliquée, sans rien journaliser
X.can = (L, from, dst, port, proto = 'tcp') => X.flow(L, from, HOSTS[dst] ? HOSTS[dst].ip : dst, proto, port).ok;
X.passes = (L, from, dst, port, proto = 'tcp') => { const v = X.flow(L, from, HOSTS[dst] ? HOSTS[dst].ip : dst, proto, port).v; return v === 'ouvert' || v === 'fermé'; };
X.dnsOk = (L, from) => X.flow(L, from, X.gwOf(from), 'udp', 53).ok;

// requête web par le proxy : { v:'ok'|'deny'|'down'|'dns'|'egress' }
X.viaProxy = (L, from, host, port, o = {}) => {
  const f = X.flow(L, from, HOSTS.proxy01.ip, 'tcp', 3128, o); if (!f.ok) return { v: 'down', f }; if (!L.squid) return { v: 'down', f };
  const method = port === 443 ? 'CONNECT' : 'GET', d = X.squidDecide(L.squid, { src: HOSTS[from].ip, host, port, method, t: L.clock }); const lg = (code, st, h) => { if (o.commit) { const file = L.H.proxy01.fs['/var/log/squid/access.log']; file.c += `${(L.clock / 1000 - 3600).toFixed(0)}.${String(hash(host + L.clock) % 1000).padStart(3, '0')} ${String(20 + hash(host) % 300).padStart(6)} ${HOSTS[from].ip} ${code}/${st} ${3000 + hash(host + st) % 7000} ${method} ${port === 443 ? host + ':443' : `http://${host}/`} - ${h}/${h === 'HIER_NONE' ? '-' : NAMES[host] || '-'} ${code === 'TCP_TUNNEL' ? '-' : 'text/html'}\n`; } };
  if (!d.ok) { lg('TCP_DENIED', 403, 'HIER_NONE'); return { v: 'deny', by: d.by, f }; }
  const r = X.resolve(L, 'proxy01', host, o); if (r.err) { lg(method === 'CONNECT' ? 'NONE_NONE' : 'TCP_MISS', 503, 'HIER_NONE'); return { v: 'dns', f }; }
  const e = X.flow(L, 'proxy01', r.ip, 'tcp', port, o); if (!e.ok) { lg(method === 'CONNECT' ? 'NONE_NONE' : 'TCP_MISS', 503, 'HIER_NONE'); return { v: 'egress', f, e }; }
  lg(method === 'CONNECT' ? 'TCP_TUNNEL' : 'TCP_MISS', 200, 'HIER_DIRECT'); return { v: 'ok', f, e };
};

// ===================================================================== journal brut (filterlog)
const PNUM = { tcp: 6, udp: 17, icmp: 1 };
const RNUM = { default: 4, 'b-priv': 21, 'b-lock': 14 }, TRK = { default: 1000000103, 'b-priv': 12001, 'b-lock': 10001 };
X.rawLog = (e, cfg) => { const r = cfg && cfg.rules.find(x => x.id === e.rule); const s = hash(e.src + e.dst + e.t + e.dport); const head = `${fmt.sys(e.t)} fw-stade filterlog[52413]: ${RNUM[e.rule] || (r ? 80 + cfg.rules.indexOf(r) : 4)},,,${TRK[e.rule] || (r ? r.tr : 1000000103)},${e.dev},match,${e.act},in,4,0x0,,${50 + s % 14},${s % 65000},0,${e.proto === 'tcp' ? 'DF' : 'none'},${PNUM[e.proto]},${e.proto},${e.proto === 'tcp' ? 60 : e.proto === 'udp' ? 76 : 84},${e.src},${e.dst}`; return e.proto === 'tcp' ? `${head},${e.sport},${e.dport},0,S,${s},,64240,,mss;sackOK;TS;nop;wscale` : e.proto === 'udp' ? `${head},${e.sport},${e.dport},56` : `${head},request,${s % 60000},1`; };
// Journal de la nuit, reçu par log01 : bruit d'Internet, un balayage de ports, des visiteurs curieux et une machine interne suspecte
X.nightLog = () => {
  const r = rng(20261213), E = []; const pick = a => a[Math.floor(r() * a.length)]; const d0 = Date.UTC(2027, 11, 15, 22, 0, 0); const add = (t, dev, src, dst, dport, proto = 'tcp', act = 'block', rule = 'default') => E.push({ t: d0 + Math.floor(t * 1000), dev, act, src, sport: 32768 + Math.floor(r() * 28000), dst, dport, proto, rule });
  for (let i = 0; i < 80; i++) add(r() * 36000, 'igc0', `${pick(['198.51.100', '203.0.113', '192.0.2'])}.${130 + Math.floor(r() * 120)}`, X.WANIP, pick([22, 23, 23, 25, 445, 3389, 5060, 8080, 8443]), 'tcp');
  const scan = [21, 22, 23, 25, 53, 110, 111, 135, 139, 143, 389, 445, 465, 587, 993, 995, 1433, 1521, 2049, 2222, 3000, 3128, 3306, 3389, 5000, 5432, 5900, 5985, 6379, 8000, 8008, 8080, 8081, 8443, 8888, 9000, 9090, 9200, 10000, 11211, 27017]; scan.forEach((p, i) => { for (let k = 0; k < 3; k++) add(15720 + i * 7 + k * 1.5 + r(), 'igc0', '192.0.2.77', X.WANIP, p); });
  for (let i = 0; i < 24; i++) add(r() * 9000, 'igc3', pick(['10.10.42.88', '10.10.42.91', '10.10.42.103']), pick(['10.10.41.10', '10.10.40.21']), pick([80, 443, 445]));
  for (let i = 0; i < 37; i++) add(18600 + i * 300 + r() * 20, 'igc5', '10.10.43.10', '10.10.41.20', 445);
  for (let i = 0; i < 40; i++) add(r() * 36000, 'igc0', `203.0.113.${10 + Math.floor(r() * 90)}`, '10.10.43.10', 443, 'tcp', 'pass', 'nuit');
  return E.sort((a, b) => a.t - b.t).map(e => X.rawLog(e, null)).join('\n') + '\n';
};
X.NIGHT = { scan: '192.0.2.77', ports: 41, interne: '10.10.43.10', cible: '10.10.41.20' };

// ===================================================================== actions sur la configuration (consoles et terminal)
class Bad extends Error { constructor(list) { super(list.join('\n')); this.list = list; } }
X.Bad = Bad;
const mark = (L, k, d) => { L.dirty[k] = 1; L.hist.unshift({ t: L.clock, d }); if (L.hist.length > 30) L.hist.pop(); L.clock += 4000; touch(L); };
X.dirty = L => Object.keys(L.dirty);
X.apply = L => { L.act = clone(L.cfg); L.dirty = {}; L.clock += 2000; X.ev(L, 'apply', {}); touch(L); };
const addrOk = (c, s) => s === 'any' || s === 'self' || /^(net|ip):/.test(s) || !!cidr(s) || !!(X.aliasBy(c, s) && X.aliasBy(c, s).type !== 'port');
const portSpecOk = (c, s) => { if (!s) return true; const m = /^(\d+)(?::(\d+))?$/.exec(s); if (m) return portOk(m[1]) && (!m[2] || (portOk(m[2]) && +m[2] >= +m[1])); const a = X.aliasBy(c, s); return !!a && a.type === 'port'; };
X.checkRule = (L, r) => {
  const c = L.cfg, e = []; if (!X.ifBy(c, r.if)) e.push('Le champ Interface est requis.');
  if (!addrOk(c, r.src)) e.push(`« ${r.src || ''} » n'est pas une adresse source IP valide ni un alias.`); if (!addrOk(c, r.dst)) e.push(`« ${r.dst || ''} » n'est pas une adresse de destination IP valide ni un alias.`);
  const pr = /tcp|udp/.test(r.proto); if (!pr && (r.dport || r.sport)) e.push('Un port ne peut être indiqué que pour les protocoles TCP et UDP.');
  if (pr && !portSpecOk(c, r.dport)) e.push(`« ${r.dport} » n'est pas un port destination de début valide. Il doit être un alias de port ou un nombre entier entre 1 et 65535.`); if (pr && !portSpecOk(c, r.sport)) e.push(`« ${r.sport} » n'est pas un port source de début valide. Il doit être un alias de port ou un nombre entier entre 1 et 65535.`);
  if (String(r.desc || '').length > 52) e.push('La description ne peut pas dépasser 52 caractères.'); return e;
};
X.saveRule = (L, r, o = {}) => { // r.id absent : nouvelle règle ; o.at : 'top' | 'bottom' | id de la règle après laquelle insérer
  const e = X.checkRule(L, r); if (e.length) throw new Bad(e); const R = L.cfg.rules; const i = r.id ? R.findIndex(x => x.id === r.id) : -1;
  if (i >= 0) { const old = R[i]; if (old.nat && ['src', 'dst', 'dport', 'proto', 'if'].some(k => old[k] !== r[k])) throw new Bad(['Cette règle est associée à une règle de NAT : modifie le transfert de port, pas la règle.']); R[i] = Object.assign({}, old, r); mark(L, 'filter', 'Pare-feu : règle modifiée'); return R[i]; }
  const n = Object.assign(rule(r.if, 'pass', 'tcp', 'any', 'any', '', ''), r, { id: 'r' + (++L.id), tr: 1765700000 + L.id }); const same = R.map((x, k) => x.if === n.if ? k : -1).filter(k => k >= 0); let at = same.length ? same[same.length - 1] + 1 : R.length; if (o.at === 'top' && same.length) at = same[0]; else if (o.at && o.at !== 'bottom') { const k = R.findIndex(x => x.id === o.at); if (k >= 0) at = k + 1; }
  R.splice(at, 0, n); mark(L, 'filter', 'Pare-feu : règle ajoutée'); return n;
};
X.delRule = (L, id) => { const r = L.cfg.rules.find(x => x.id === id); if (!r) return; if (r.nat) { const n = L.cfg.nat.find(x => x.id === r.nat); if (n) n.rid = ''; } L.cfg.rules = L.cfg.rules.filter(x => x.id !== id); mark(L, 'filter', 'Pare-feu : règle supprimée'); };
X.toggleRule = (L, id) => { const r = L.cfg.rules.find(x => x.id === id); if (r) { r.dis = !r.dis; mark(L, 'filter', `Pare-feu : règle ${r.dis ? 'désactivée' : 'activée'}`); } };
X.moveRule = (L, id, to) => { // to : -1 / +1, ou id de la règle devant laquelle se placer
  const R = L.cfg.rules, i = R.findIndex(x => x.id === id); if (i < 0) return; const same = R.map((x, k) => x.if === R[i].if ? k : -1).filter(k => k >= 0); if (to === -1 || to === 1) { const p = same.indexOf(i) + to; if (p < 0 || p >= same.length) return; const j = same[p]; const t = R[i]; R[i] = R[j]; R[j] = t; } else { const [r] = R.splice(i, 1); const j = to === 'end' ? -1 : R.findIndex(x => x.id === to); if (j < 0) { let k = R.length; for (let q = R.length - 1; q >= 0; q--) if (R[q].if === r.if) { k = q + 1; break; } R.splice(k, 0, r); } else R.splice(j, 0, r); } mark(L, 'filter', 'Pare-feu : règles réordonnées');
};
const aliasUsers = (c, n) => c.rules.filter(r => [r.src, r.dst, r.dport, r.sport].includes(n)).map(r => r.desc || 'règle sans description').concat(c.nat.filter(x => [x.src, x.dst, x.dport, x.tip, x.tport].includes(n)).map(x => x.desc || 'NAT'), c.aliases.filter(a => a.name !== n && a.vals.some(v => v[0] === n)).map(a => a.name));
X.aliasUsers = aliasUsers;
X.saveAlias = (L, a, old) => {
  const c = L.cfg, e = []; if (!/^\w{1,31}$/.test(a.name || '')) e.push('Le nom de l\'alias ne peut contenir que les caractères « a-z, A-Z, 0-9 et _ ».'); else if (/^\d+$/.test(a.name)) e.push('Le nom de l\'alias ne peut pas être composé uniquement de chiffres.'); if (['any', 'self', 'wan', 'lan', 'tcp', 'udp', 'icmp', 'pass'].includes(String(a.name).toLowerCase()) || c.ifs.some(i => i.name === a.name)) e.push(`Impossible d'utiliser un mot réservé comme alias : ${a.name}`); if (a.name !== old && X.aliasBy(c, a.name)) e.push('Un alias portant ce nom existe déjà.');
  const V = (a.vals || []).filter(v => String(v[0]).trim()).map(v => [String(v[0]).trim(), v[1] || '']); if (!V.length) e.push('Ajoute au moins une valeur.');
  for (const [v] of V) { if (a.type === 'port' ? !(portSpecOk(c, v)) : a.type === 'network' ? !/\//.test(v) || !cidr(v) : !(isIP(v) || /^[\w-]+(\.[\w-]+)+$/.test(v) && !/^[\d.]+$/.test(v) || (X.aliasBy(c, v) && v !== a.name))) e.push(a.type === 'port' ? `${v} n'est pas un port ou une plage de port valide.` : a.type === 'network' ? `« ${v} » n'est pas un réseau valide (exemple : 10.10.40.0/25).` : `« ${v} » n'est pas une adresse valide, un nom de domaine ou un alias.`); }
  if (e.length) throw new Bad(e); const n = { name: a.name, type: a.type, vals: V, desc: a.desc || '' }; const i = old ? c.aliases.findIndex(x => x.name === old) : -1;
  if (i >= 0) { c.aliases[i] = n; if (old !== a.name) { for (const r of c.rules) for (const k of ['src', 'dst', 'dport', 'sport']) if (r[k] === old) r[k] = a.name; for (const r of c.nat) for (const k of ['src', 'dst', 'dport', 'tip', 'tport']) if (r[k] === old) r[k] = a.name; } } else c.aliases.push(n); mark(L, 'aliases', `Alias ${i >= 0 ? 'modifié' : 'ajouté'} : ${a.name}`); return n;
};
X.delAlias = (L, n) => { const u = aliasUsers(L.cfg, n); if (u.length) throw new Bad([`Impossible de supprimer cet alias. Actuellement utilisé par ${u[0]}.`]); L.cfg.aliases = L.cfg.aliases.filter(a => a.name !== n); mark(L, 'aliases', `Alias supprimé : ${n}`); };
X.saveNat = (L, n) => {
  const c = L.cfg, e = []; if (!portSpecOk(c, n.dport) || !n.dport) e.push('Un numéro de port valide doit être spécifié pour la destination.'); if (!isIP(n.tip) && !(X.aliasBy(c, n.tip) && X.aliasBy(c, n.tip).type === 'host')) e.push(`« ${n.tip || ''} » n'est pas une adresse IP ou un alias d'hôte de destination valide.`); if (!portSpecOk(c, n.tport) || !n.tport) e.push('Un numéro de port valide doit être spécifié pour la redirection.'); if (!addrOk(c, n.src)) e.push(`« ${n.src} » n'est pas une adresse source IP valide ni un alias.`);
  const clash = c.nat.find(x => x.id !== n.id && !x.dis && !n.dis && x.if === n.if && x.dst === n.dst && x.dport === n.dport && (x.proto === n.proto || /\//.test(x.proto + n.proto))); if (clash) e.push('La plage de ports de destination chevauche une entrée existante.'); if (e.length) throw new Bad(e);
  const i = n.id ? c.nat.findIndex(x => x.id === n.id) : -1; const N = Object.assign({ id: '', if: 'wan', proto: 'tcp', src: 'any', dst: 'ip:wan', dport: '', tip: '', tport: '', desc: '', dis: false, rid: '' }, i >= 0 ? c.nat[i] : {}, n); if (i < 0) { N.id = 'n' + (++L.id); c.nat.push(N); } else c.nat[i] = N;
  const R = N.rid && c.rules.find(r => r.id === N.rid); const up = { if: N.if, proto: N.proto, src: N.src, dst: N.tip, dport: N.tport, desc: ('NAT ' + N.desc).slice(0, 52), dis: N.dis, nat: N.id };
  if (R) Object.assign(R, up); else if (n.assoc) { const r = rule(N.if, 'pass', N.proto, N.src, N.tip, N.tport, '', {}); Object.assign(r, up, { id: 'r' + (++L.id), tr: 1765700000 + L.id }); c.rules.push(r); N.rid = r.id; } delete N.assoc; mark(L, 'nat', 'NAT : transfert de port enregistré'); return N;
};
X.delNat = (L, id) => { const n = L.cfg.nat.find(x => x.id === id); if (!n) return; if (n.rid) L.cfg.rules = L.cfg.rules.filter(r => r.id !== n.rid); L.cfg.nat = L.cfg.nat.filter(x => x.id !== id); mark(L, 'nat', 'NAT : transfert de port supprimé'); };
X.toggleNat = (L, id) => { const n = L.cfg.nat.find(x => x.id === id); if (!n) return; n.dis = !n.dis; const r = n.rid && L.cfg.rules.find(x => x.id === n.rid); if (r) r.dis = n.dis; mark(L, 'nat', `NAT : transfert ${n.dis ? 'désactivé' : 'activé'}`); };
X.assignIf = (L, dev) => { if (!DEVS[dev] || L.cfg.ifs.some(i => i.dev === dev)) throw new Bad(['Ce port réseau est déjà affecté.']); let n = 1; while (X.ifBy(L.cfg, 'opt' + n)) n++; const i = itf('opt' + n, dev, 'OPT' + n, '', 24, { en: false }); L.cfg.ifs.push(i); L.act.ifs.push(clone(i)); L.hist.unshift({ t: L.clock, d: `Interface affectée : ${dev}` }); touch(L); return i; };
X.saveIf = (L, k, v) => {
  const c = L.cfg, i = X.ifBy(c, k), e = []; if (!/^\w{1,22}$/.test(v.name || '')) e.push('La description de l\'interface ne peut contenir que les caractères « a-z, A-Z, 0-9 et _ ».'); if (c.ifs.some(x => x.k !== k && x.name.toLowerCase() === String(v.name).toLowerCase())) e.push('Une interface avec cette description existe déjà.');
  if (v.type === 'static') { if (!isIP(v.ip)) e.push('Une adresse IPv4 valide doit être spécifiée.'); else { const n = cidr(`${v.ip}/${v.l}`); if (+v.l < 31 && (ip2n(v.ip) === n.a || ip2n(v.ip) === n.z)) e.push(`Cette adresse IPv4 est ${ip2n(v.ip) === n.a ? 'l\'adresse du réseau' : 'l\'adresse de diffusion'} et ne peut pas être utilisée.`); const o = c.ifs.find(x => x.k !== k && x.ip && (() => { const m = cidr(X.ifNet(x)); return !(n.z < m.a || n.a > m.z); })()); if (o) e.push(`L'adresse IPv4 ${v.ip}/${v.l} est utilisée par ou chevauche : ${o.name} (${X.ifNet(o)})`); } }
  if (e.length) throw new Bad(e); Object.assign(i, { name: v.name, en: !!v.en, ip: v.type === 'static' ? v.ip : '', l: +v.l || 24, priv: !!v.priv, bogon: !!v.bogon }); mark(L, 'interfaces', `Interface modifiée : ${v.name}`);
};
X.setSys = (L, k, v) => { L.cfg.sys[k] = v; if (k !== 'lang') { L.act.sys[k] = v; } L.hist.unshift({ t: L.clock, d: 'Système : réglage avancé modifié' }); touch(L); };
X.backup = L => { L.D.backups.push({ t: L.clock, dirty: X.dirty(L).length > 0, sum: hash(JSON.stringify(L.cfg)) }); X.ev(L, 'backup', { dirty: X.dirty(L).length > 0 }); L.hist.unshift({ t: L.clock, d: 'Sauvegarde téléchargée' }); touch(L); };
// EasyRule : même effet que la commande et que le bouton du journal
X.easyBlock = (L, ifk, ip) => { const c = L.cfg, al = 'EasyRuleBlockHosts' + ifk.toUpperCase(), v = /\//.test(ip) ? ip : ip + '/32'; let a = X.aliasBy(c, al); if (a && a.vals.some(x => x[0] === v)) return 'Block entry already exists.'; if (!a) { a = { name: al, type: 'network', vals: [], desc: 'Blocked via EasyRule' }; c.aliases.push(a); } a.vals.push([v, 'Entry added']); if (!c.rules.some(r => r.if === ifk && r.src === al)) { const r = rule(ifk, 'block', 'any', al, 'any', '', 'Blocked via EasyRule', { log: false }); r.id = 'r' + (++L.id); const i = c.rules.findIndex(x => x.if === ifk); c.rules.splice(i < 0 ? c.rules.length : i, 0, r); } L.hist.unshift({ t: L.clock, d: `Blocked ${ip} via EasyRule` }); X.apply(L); return 'Block added successfully'; };
X.easyUnblock = (L, ifk, ip) => { const a = X.aliasBy(L.cfg, 'EasyRuleBlockHosts' + ifk.toUpperCase()), v = /\//.test(ip) ? ip : ip + '/32'; if (!a) return `No entries are blocked on interface: ${ifk}`; if (!a.vals.some(x => x[0] === v)) return `Entry is not on block list: ${ip}`; a.vals = a.vals.filter(x => x[0] !== v); if (!a.vals.length) { L.cfg.rules = L.cfg.rules.filter(r => r.src !== a.name); L.cfg.aliases = L.cfg.aliases.filter(x => x !== a); } X.apply(L); return 'Entry unblocked successfully'; };

// ===================================================================== segmentation : ce que le pare-feu autorise vraiment
X.ZONES = [['wan', 'Internet'], ['lan', 'Guichets'], ['srv', 'Serveurs'], ['inv', 'Invités'], ['adm', 'Administration'], ['dmz', 'DMZ']];
const ZDEV = { wan: 'wan', lan: 'igc1', srv: 'igc2', inv: 'igc3', adm: 'igc4', dmz: 'igc5' };
X.ZDEV = ZDEV;
X.zoneOf = n => Object.keys(ZDEV).find(z => HOSTS[n] && ZDEV[z] === HOSTS[n].dev);
const INZ = z => Object.keys(HOSTS).filter(n => HOSTS[n].dev === ZDEV[z]);
// 'rien' | 'limite' | 'tout' : calculé en essayant les services connus et un port quelconque
X.pair = (L, a, b) => {
  let some = false, all = false; const T = INZ(b);
  if (a === 'wan') { for (const p of [22, 80, 443, 3128, 3306, 3389, 445, 8080, 4444]) { const r = X.flow(L, 'test-ondalis', X.WANIP, 'tcp', p); if (r.act === 'pass' && !r.self && r.final && X.byIP(r.final) && HOSTS[X.byIP(r.final)].dev === ZDEV[b]) { some = true; if (p === 4444) all = true; } } }
  else for (const s of INZ(a)) for (const t of T) { const pass = p => X.flow(L, s, HOSTS[t].ip, 'tcp', p).act === 'pass'; if (pass(4444)) all = true; if ([22, 80, 443, 445, 3128, 3306, 3389, 8080].some(pass)) some = true; }
  return all ? 'tout' : some ? 'limite' : 'rien';
};
// Le schéma de l'apprenant : place = { machine: zone }, fl = { 'lan>srv': 'limite' }
X.schema = L => (L.D.sch ||= { place: {}, fl: {}, pub: null });
X.SCHM = ['guichet01', 'srv-billets', 'srv-fichiers', 'log01', 'portable-invite', 'adm-stade', 'web01', 'proxy01'];
X.PAIRS = [['lan', 'wan'], ['lan', 'srv'], ['lan', 'dmz'], ['inv', 'wan'], ['inv', 'srv'], ['inv', 'dmz'], ['dmz', 'srv'], ['dmz', 'adm'], ['dmz', 'wan'], ['wan', 'dmz'], ['adm', 'dmz'], ['wan', 'srv']];
X.schemaGaps = L => { const s = X.schema(L), g = []; for (const m of X.SCHM) { const z = s.place[m]; if (!z) g.push(`${m} n'est placé dans aucune zone.`); else if (z !== X.zoneOf(m)) g.push(`${m} n'est pas dans la bonne zone : regarde son adresse, ${HOSTS[m].ip}.`); } const nm = Object.fromEntries(X.ZONES); const W = { rien: 'aucun flux', limite: 'certains flux', tout: 'tout' }; for (const [a, b] of X.PAIRS) { const v = s.fl[a + '>' + b] || 'rien', r = X.pair(L, a, b); if (v !== r) g.push(`${nm[a]} vers ${nm[b]} : ton schéma dit « ${W[v]} », le pare-feu autorise « ${W[r]} ».`); } return g; };
X.publish = L => { const g = X.schemaGaps(L); X.ev(L, 'schema', { ok: !g.length }); if (!g.length) L.D.sch.pub = { t: L.clock, sum: X.schemaSum(L) }; touch(L); return g; };
X.schemaSum = L => X.PAIRS.map(([a, b]) => X.pair(L, a, b)[0]).join('');
X.schemaOk = L => !!(L.D.sch && L.D.sch.pub) && !X.schemaGaps(L).length;
X.test = (L, from, dst, port, proto) => { let ip = dst, r; if (!isIP(dst)) { const q = X.resolve(L, from, dst, { commit: false }); if (q.err) r = { v: 'injoignable', ok: false, why: 'dns', steps: [{ k: 'dns', ok: false, t: q.err === 'dns' ? 'Le nom ne se traduit pas : le DNS du pare-feu est injoignable' : `Aucune adresse pour ${dst}` }], from, dst, proto, dport: port }; else ip = q.ip; } if (!r) r = X.flow(L, from, ip, proto, port, { commit: true }); L.D.tests.unshift({ t: L.clock, from, dst, port, proto, v: r.v }); if (L.D.tests.length > 24) L.D.tests.pop(); X.ev(L, 'flow', { d: from, dst: r.dst, port, proto, v: r.v, fin: r.final, via: 'testeur' }); return r; };
})(typeof window !== 'undefined' ? window : globalThis);
