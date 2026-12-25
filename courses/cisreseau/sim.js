/* Uptime · Du modèle OSI au réseau défendable (CISSP 4.1 et 4.2) — modèle du centre de formation d'Aurora, sans DOM.
   Exposé sous window.CRX. Le terminal (engine.js) et les consoles (console.js) lisent et modifient le même état L.
   1. outils et adresses   2. nftables (analyse et évaluation, reprises du cours btsparefeu)   3. machines et fichiers
   4. commutateur sw-cf01 : ports, admission, inspection ARP, filtres   5. accessibilité d'un service, calculée de bout en bout
   6. captures (paquets)   7. serveur srv-cf01 : configuration effective   8. débit et délai   9. trames à éplucher
   10. convergence   11. Vigie   12. cellule de crise   13. état d'une mission */
(function (G) {
'use strict';
const X = G.CRX = {};
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const p2 = n => String(n).padStart(2, '0');
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const JOURS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = { // l'heure de Paris est stockée telle quelle
  hms: t => { const d = new Date(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; },
  sys: t => { const d = new Date(t); return `${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${fmt.hms(t)}`; },
  iso: t => { const d = new Date(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  date: t => { const d = new Date(t); return `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${fmt.hms(t)} CEST ${d.getUTCFullYear()}`; },
  since: t => { const d = new Date(t); return `${JOURS[d.getUTCDay()]} ${fmt.iso(t)} 07:58:12 CEST`; },
};
const ev = (L, k, o) => { if (L.quiet) return; L.seq = (L.seq || 0) + 1; L.ev.push(Object.assign({ k, n: L.seq }, o)); if (L.ev.length > 400) L.ev.splice(0, 100); };
const has = (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e)));
const touch = L => { L.ver = (L.ver || 0) + 1; };
const ip2n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0); };
const isIP = s => ip2n(s) != null;
const cidr = s => { const m = /^([\d.]+)(?:\/(\d{1,2}))?$/.exec(String(s)); if (!m || !isIP(m[1])) return null; const l = m[2] == null ? 32 : +m[2]; if (l > 32) return null; const size = 2 ** (32 - l), n = ip2n(m[1]); return { a: n - n % size, z: n - n % size + size - 1, l, ip: m[1] }; };
const inNet = (ip, net) => { const c = cidr(net), n = ip2n(ip); return !!c && n != null && n >= c.a && n <= c.z; };
Object.assign(X, { clone, esc, p2, hash, fmt, ev, has, touch, ip2n, isIP, cidr, inNet });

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

// ===================================================================== machines du centre de formation
// VLAN 80 postes, 81 voix, 82 technique (caméras, chauffage), 83 stockage (sans passerelle), 84 invités, 85 serveurs, 89 administration
const HOME = '/home/admin'; X.HOME = HOME;
const HOSTS = X.HOSTS = {
  'adm-01': { ip: '10.10.89.10', v: 89, p: 'Gi1/0/2', mac: '84:a9:38:10:89:10', role: 'ton poste d\'administration', kind: 'pc', svc: { 'tcp/22': 'sshd' } },
  'srv-cf01': { ip: '10.10.85.20', v: 85, p: 'Gi1/0/3', mac: 'bc:24:11:85:20:01', role: 'plans, inscriptions, dépôt de fichiers', kind: 'srv', svc: {} },
  'srv-video': { ip: '10.10.85.30', v: 85, p: 'Gi1/0/4', mac: 'bc:24:11:85:30:01', role: 'montage et envoi des vidéos', kind: 'srv', svc: { 'tcp/22': 'sshd' } },
  'nvr-cf': { ip: '10.10.85.6', v: 85, p: 'Gi1/0/6', mac: '00:18:ae:85:06:01', role: 'enregistreur des caméras', kind: 'srv', svc: { 'tcp/554': 'rtsp', 'tcp/443': 'nginx' } },
  'gtb-cf': { ip: '10.10.82.10', v: 82, p: 'Gi1/0/7', mac: '00:80:f4:82:10:01', role: 'automate du chauffage', kind: 'srv', svc: { 'tcp/502': 'modbus' } },
  'pc-salle2': { ip: '10.10.80.52', v: 80, p: 'Gi1/0/10', mac: '84:a9:38:80:52:01', role: 'poste du formateur, salle 2', kind: 'pc', dot1x: true, svc: { 'tcp/22': 'sshd', 'tcp/445': 'smbd', 'tcp/5900': 'x11vnc' } },
  'pc-salle5': { ip: '10.10.80.55', v: 80, p: 'Gi1/0/11', mac: '84:a9:38:80:55:01', role: 'poste élève, salle 5', kind: 'pc', dot1x: true, svc: {} },
  'imp-cf01': { ip: '10.10.80.9', v: 80, p: 'Gi1/0/12', mac: '00:1b:a9:80:09:01', role: 'imprimante, adresse fixe', kind: 'srv', svc: { 'tcp/9100': 'jetdirect' } },
  'pc-visiteur': { ip: '', v: 80, p: 'Gi1/0/22', mac: '5c:e9:1e:44:22:07', role: 'portable de test, branché dans le couloir', kind: 'pc', svc: {} },
  'cam-cf03': { ip: '10.10.82.33', v: 82, p: 'Gi1/0/23', mac: '00:40:8c:82:33:01', role: 'caméra du couloir', kind: 'srv', svc: { 'tcp/554': 'rtsp' } },
  mon01: { ip: '10.20.0.45', v: 0, mac: '', role: 'supervision, au siège', kind: 'srv', svc: { 'tcp/22': 'sshd' } },
  'borne-accueil': { ip: '10.10.80.90', v: 80, p: 'Gi1/0/13', mac: '00:0c:c6:80:90:01', role: 'borne du hall, TLS 1.2 au mieux', kind: 'pc', dot1x: true, svc: {} },
  'rt-cf': { ip: '10.10.85.254', v: 85, p: 'Gi1/0/8', mac: 'bc:24:11:85:fe:01', role: 'routeur de sortie du centre', kind: 'net', svc: { 'tcp/22': 'sshd' } },
  'sw-cf01': { ip: '10.10.89.1', v: 89, mac: '5c:5a:c7:a1:80:01', role: 'commutateur et passerelle du centre', kind: 'net', svc: { 'tcp/22': 'ssh' } },
  'test-lyon': { ip: '203.0.113.60', v: -1, mac: '', role: 'machine de mesure chez Ondalis, à Lyon', kind: 'net', svc: { 'tcp/22': 'sshd', 'tcp/5201': 'iperf3', 'tcp/443': 'nginx' } },
  'www.aurora-sport.fr': { ip: '203.0.113.80', v: -1, mac: '', role: 'site public d\'Aurora', kind: 'net', svc: { 'tcp/443': 'nginx', 'tcp/80': 'nginx' } },
};
X.GWMAC = '5c:5a:c7:a1:80:01'; X.ROGUE = { mac: '2c:cf:67:1b:40:9e', ip: '10.10.80.77', p: 'Gi1/0/14' };
const ciscoMac = m => { const h = m.replace(/[^0-9a-f]/gi, '').toLowerCase(); return `${h.slice(0, 4)}.${h.slice(4, 8)}.${h.slice(8)}`; };
const normMac = m => { const h = String(m).replace(/[^0-9a-f]/gi, '').toLowerCase(); return h.length === 12 ? h.match(/../g).join(':') : null; };
X.ciscoMac = ciscoMac; X.normMac = normMac;
const F = (c, o = 'admin', m = 420) => ({ c, o, m }); // 420 = 0644, 384 = 0600, 493 = 0755
X.F = F;
const pcap = id => 'ÔÃ²¡\u0002\u0000\u0004\u0000PCAP:' + id; X.pcap = pcap;
const baseFS = n => ({ [HOME + '/.profile']: F('# ~/.profile\n'), '/etc/hostname': F(n + '\n', 'root'), '/etc/debian_version': F('13.3\n', 'root') });
const base = () => {
  const L = { ev: [], ui: {}, R: {}, H: {}, seq: 0, ver: 0, clock: 0, sw: { run: swBase() }, perf: { bg: 0 }, arp: { on: false, neigh: {} }, vis: { mac: HOSTS['pc-visiteur'].mac }, banc: {}, loupe: { q: {}, play: null }, conv: { f: {}, up: '1', igmp: 'non', dem: {}, play: null }, vigie: { buy: [], see: {}, why: {}, dem: {}, mois: '', play: null }, cel: { q: {}, ordre: [], play: null } };
  L.sw.start = clone(L.sw.run); return L;
};
X.host = (L, n) => L.H[n] || (L.H[n] = { fs: baseFS(n), dirs: [], u: {}, nft: [], j: [] });
X.dirOf = p => p.replace(/\/[^/]*$/, '') || '/';

// ===================================================================== 4. commutateur sw-cf01
const PORTS = X.PORTS = [...Array(24)].map((_, i) => 'Gi1/0/' + (i + 1)).concat(['Te1/1/1', 'Te1/1/2']);
const DESC = { 2: 'adm-01', 3: 'srv-cf01', 4: 'srv-video', 6: 'nvr-cf', 7: 'gtb-cf chauffage', 8: 'rt-cf', 10: 'Salle 2 formateur', 11: 'Salle 5', 12: 'imp-cf01', 13: 'Borne accueil', 14: 'Salle 3 prise murale', 21: 'Couloir 1', 22: 'Couloir 2', 23: 'Couloir 3 camera', 24: 'Couloir 4' };
const PV = { 2: 89, 3: 85, 4: 85, 6: 85, 7: 82, 8: 85 };
function swBase() {
  const ifs = {}; PORTS.forEach((p, i) => { const n = i + 1, up = i >= 24; ifs[p] = up ? { desc: n === 25 ? 'Vers le siege (fibre)' : 'Reserve', mode: 'trunk', vlan: 1, shut: n === 26, dt: n === 25, dst: n === 25 } : { desc: DESC[n] || '', mode: 'access', vlan: PV[n] || 80, shut: !DESC[n], pf: true }; });
  return { ifs, svi: { 80: { ip: '10.10.80.1' }, 81: { ip: '10.10.81.1' }, 82: { ip: '10.10.82.1' }, 84: { ip: '10.10.84.1', acl: 'INVITES' }, 85: { ip: '10.10.85.1' }, 89: { ip: '10.10.89.1' } }, snoop: { on: true, v: [80, 84] }, dai: [], daif: {}, aacl: {}, acl: { INVITES: { t: 'extended', r: ['deny ip any 10.0.0.0 0.255.255.255', 'permit ip any any'] }, CAMERAS: { t: 'extended', r: ['permit tcp 10.10.82.0 0.0.0.255 host 10.10.85.6 eq 554', 'permit icmp 10.10.82.0 0.0.0.255 host 10.10.85.6', 'deny ip any any log'] }, ADMIN: { t: 'standard', r: ['permit 10.10.89.0 0.0.0.255', 'deny any log'] } }, vty: { acl: '', tr: 'ssh' }, ra: { HOTES: 'host' }, dot1x: true };
}
// baux connus du commutateur (DHCP snooping) ; l'imprimante a une adresse fixe, elle n'y figure donc pas
X.LEASES = [['pc-salle2', 80], ['pc-salle5', 80], ['borne-accueil', 80]].map(([n, v]) => ({ n, v, ip: HOSTS[n].ip, mac: HOSTS[n].mac, p: HOSTS[n].p })).concat([{ n: 'boitier', v: 80, ip: X.ROGUE.ip, mac: X.ROGUE.mac, p: X.ROGUE.p }]);
X.RADIUS = { [HOSTS['cam-cf03'].mac]: { v: 82, n: 'cam-cf03' } }; // liste MAB tenue par le serveur RADIUS du siège
const macOf = (L, n) => n === 'pc-visiteur' ? L.vis.mac : HOSTS[n].mac;
// Décision du port : { v: vlan ou null, how }
X.admit = (L, n) => {
  const h = HOSTS[n]; if (!h.p) return { v: h.v, how: 'route' }; const i = L.sw.run.ifs[h.p]; if (i.shut) return { v: null, how: 'fermé' };
  const a = i.auth || {}; if (a.pc === 'force-unauthorized') return { v: null, how: 'refus' }; if (a.pc !== 'auto') return { v: i.vlan, how: 'libre' };
  if (a.open) return { v: i.vlan, how: 'ouvert' }; if (a.dot1x && h.dot1x) return { v: i.vlan, how: 'dot1x' };
  const r = X.RADIUS[macOf(L, n)]; if (a.mab && r) return { v: r.v, how: 'mab' }; if (a.nr) return { v: a.nr, how: 'invités' }; return { v: null, how: 'refus' };
};
X.ipOf = (L, n) => { const h = HOSTS[n]; if (!h.p || h.v < 0) return h.ip; const a = X.admit(L, n); if (a.v == null) return ''; if (n === 'pc-visiteur') return a.how === 'mab' ? '10.10.82.33' : `10.10.${a.v}.150`; if (n === 'cam-cf03' && a.v !== 82) return ''; return a.v === h.v ? h.ip : `10.10.${a.v}.150`; };
// inspection ARP : l'imprimante passe si une liste la décrit, ou si son port est de confiance
X.daiOK = (L, ip, mac, port) => { const r = L.sw.run, i = r.ifs[port]; if (!i) return true; if (!r.dai.includes(i.vlan) || i.dt) return true; const f = r.daif[i.vlan], al = f && r.aacl[f]; if (al && al.some(e => e.ip === ip && normMac(e.mac) === mac)) return true; return r.snoop.on && r.snoop.v.includes(i.vlan) && X.LEASES.some(b => b.ip === ip && b.mac === mac && b.p === port); };
X.poison = L => L.arp.on && !L.sw.run.ifs[X.ROGUE.p].shut && !!X.daiOK(L, '10.10.80.1', X.ROGUE.mac, X.ROGUE.p);
X.gwSeen = L => X.poison(L) ? X.ROGUE.mac : X.GWMAC;
// listes d'accès : première ligne qui correspond, refus implicite à la fin
const wild = (a, i, ip) => { if (a[i] === 'any') return [true, i + 1]; if (a[i] === 'host') return [a[i + 1] === ip, i + 2]; if (!isIP(a[i])) return [false, i + 1]; if (!isIP(a[i + 1])) return [a[i] === ip, i + 1]; const w = ip2n(a[i + 1]); return [((ip2n(ip) | w) >>> 0) === ((ip2n(a[i]) | w) >>> 0), i + 2]; };
X.aclEval = (acl, f) => { if (!acl) return true; for (const r of acl.r) { const a = r.replace(/ log$/, '').split(' '); if (acl.t === 'standard') { if (wild(a, 1, f.src)[0]) return a[0] === 'permit'; continue; } if (a[1] !== 'ip' && a[1] !== f.proto) continue; const [s, i] = wild(a, 2, f.src); const [d, j] = wild(a, i, f.dst); if (!s || !d) continue; if (a[j] === 'eq' && +a[j + 1] !== +f.dport) continue; return a[0] === 'permit'; } return false; };

// ===================================================================== 5. un service est-il joignable ?
X.svcs = (L, n) => { const h = HOSTS[n]; if (n === 'srv-cf01') { const u = X.host(L, n).u, o = {}; if (!u.ssh || u.ssh[0] === 'active') o['tcp/22'] = 'sshd'; if (u.nginx && u.nginx[0] === 'active') { o['tcp/80'] = 'nginx'; o['tcp/443'] = 'nginx'; } if (u.inetd && u.inetd[0] === 'active') o['tcp/23'] = 'inetd'; if (u.vsftpd && u.vsftpd[0] === 'active') o['tcp/21'] = 'vsftpd'; if (u.snmpd && u.snmpd[0] === 'active') o['udp/161'] = 'snmpd'; return o; } if (n === 'pc-salle2' && L.H[n]) { const u = L.H[n].u, o = Object.assign({}, h.svc); if (u.smbd && u.smbd[0] !== 'active') delete o['tcp/445']; if (u.x11vnc && u.x11vnc[0] !== 'active') delete o['tcp/5900']; return o; } return h.svc; };
X.byIP = ip => Object.keys(HOSTS).find(n => HOSTS[n].ip === ip) || (/^10\.10\.8\d\.1$/.test(ip) ? 'sw-cf01' : null);
X.resolve = t => isIP(t) ? { ip: t, n: X.byIP(t) } : HOSTS[t] ? { ip: HOSTS[t].ip, n: t } : null;
X.flow = (L, from, to, proto, port) => {
  const no = (v, why) => ({ ok: false, v, why }); const A = HOSTS[from], src = X.ipOf(L, from); if (!A) return no('injoignable', 'inconnu'); if (from === to) { const s = X.svcs(L, to)[`${proto}/${port}`]; return proto === 'icmp' || s ? { ok: true, v: 'ok', svc: s, src } : no('fermé', 'service'); }
  if (!src) return no('injoignable', 'port'); const a = X.admit(L, from), v = a.v; const q = X.resolve(to); if (!q) return no('injoignable', 'nom'); const n = q.n, B = HOSTS[n], ext = B && B.v < 0; const dst = n === 'pc-visiteur' ? X.ipOf(L, n) : q.ip;
  if (!B) return no('injoignable', 'personne');
  const w = B.v === 0 ? 0 : B.p ? X.admit(L, n).v : B.v; if (B.p && w == null) return no('injoignable', 'port cible');
  if (v !== w || n === 'sw-cf01') { const s = L.sw.run.svi[v]; const f = { src, dst, proto, dport: port }; if (v !== w && v > 0 && !s) return no('injoignable', 'sans passerelle'); if (v !== w && s && s.acl && !X.aclEval(L.sw.run.acl[s.acl], f)) return no('filtré', 'acl ' + s.acl); if (ext && (v === 82 || v === 83)) return no('filtré', 'sortie'); if (v === 0 && n === 'pc-visiteur') return no('filtré', 'siège'); }
  else if (v === 80 && n === 'imp-cf01' && !X.daiOK(L, B.ip, B.mac, B.p)) return no('injoignable', 'arp');
  if (n === 'sw-cf01') { if (proto === 'icmp') return { ok: true, v: 'ok', src }; if (port === 22) { const c = L.sw.run.vty.acl; if (c && !X.aclEval(L.sw.run.acl[c], { src, dst, proto, dport: 22 })) return no('fermé', 'vty'); return { ok: true, v: 'ok', svc: 'ssh', src }; } return no('fermé', 'service'); }
  const st = L.H[n]; if (st && st.nft && st.nft.length) { const e = X.nftEval(st.nft, 'input', { iif: 'ens18', src, dst, proto, dport: port, sport: 40000, state: 'new' }); if (e.v !== 'accept') return no(e.v === 'reject' ? 'fermé' : 'filtré', 'nft'); }
  if (proto === 'icmp') return { ok: true, v: 'ok', src }; const s = X.svcs(L, n)[`${proto}/${port}`]; return s ? { ok: true, v: 'ok', svc: s, src } : no('fermé', 'service');
};
X.can = (L, a, b, port, proto) => X.flow(L, a, b, proto || 'tcp', port).ok;

// ===================================================================== 6. captures : des paquets décrits, affichés par tcpdump
const BC = 'ff:ff:ff:ff:ff:ff';
const P = { gw: [X.GWMAC, '10.10.80.1'], pc: [HOSTS['pc-salle2'].mac, '10.10.80.52'], p5: [HOSTS['pc-salle5'].mac, '10.10.80.55'], imp: [HOSTS['imp-cf01'].mac, '10.10.80.9'], bx: [X.ROGUE.mac, X.ROGUE.ip] };
const who = (t, a, ip) => ({ t, et: 'ARP', sm: a[0], dm: BC, op: 1, sha: a[0], spa: a[1], tpa: ip });
const isat = (t, a, to, ip) => ({ t, et: 'ARP', sm: a[0], dm: to === BC ? BC : to[0], op: 2, sha: a[0], spa: ip || a[1], tpa: to === BC ? ip || a[1] : to[1] });
const ipk = (t, a, b, s, d, pr, sp, dp, o) => Object.assign({ t, et: 'IP', sm: a, dm: b, s, d, pr, sp, dp, len: 0 }, o);
const web = (t, sm, dm, s, d, sp) => [ipk(t, sm, dm, s, d, 'tcp', sp, 443, { fl: 'S' }), ipk(t + 2, dm, sm, d, s, 'tcp', 443, sp, { fl: 'S.' }), ipk(t + 3, sm, dm, s, d, 'tcp', sp, 443, { fl: '.' })];
const chat = (t0, A) => { let t = t0; return A.map(([up, d]) => { t += 180; const a = [HOSTS['adm-01'].mac, '10.10.80.61', 48122], b = [HOSTS['srv-cf01'].mac, '10.10.85.20', 23]; const [x, y] = up ? [a, b] : [b, a]; return ipk(t, x[0], y[0], x[1], y[1], 'tcp', x[2], y[2], { fl: 'P.', len: d.length, data: d }); }); };
X.pcaps = {
  salle2: () => { const T = 34872104, g = P.gw, c = P.pc, b = P.bx; return [ // 09:41:12.104
    who(T, c, g[1]), isat(T + 1, g, c), ...web(T + 40, c[0], g[0], c[1], '203.0.113.80', 51514), who(T + 900, P.imp, P.imp[1]),
    isat(T + 2210, g, BC, g[1]), who(T + 3100, P.p5, g[1]), isat(T + 3101, g, P.p5),
    isat(T + 6004, b, c, g[1]), isat(T + 6005, b, g, c[1]), ...web(T + 6420, c[0], b[0], c[1], '203.0.113.80', 51520), isat(T + 8004, b, c, g[1]), isat(T + 8005, b, g, c[1]), who(T + 8900, c, P.imp[1]), isat(T + 8901, P.imp, c), isat(T + 10004, b, c, g[1]), isat(T + 10005, b, g, c[1]), ...web(T + 10800, c[0], b[0], c[1], '10.10.85.20', 51533), isat(T + 12004, b, c, g[1])]; },
  installation: () => chat(51312310, [[0, 'srv-cf01 login: '], [1, 'firmin\r\n'], [0, 'Password: '], [1, 'Badge-2027\r\n'], [0, 'firmin@srv-cf01:~$ '], [1, 'ls /srv/plans\r\n'], [0, 'rdc.pdf  etage1.pdf  baie-A.pdf\r\n'], [1, 'exit\r\n']]).concat([ipk(51330100, HOSTS['srv-cf01'].mac, HOSTS['adm-01'].mac, '10.20.0.45', '10.10.85.20', 'udp', 40211, 161, { len: 43, data: '0)...public.......\u0000', info: 'GetRequest(28)  .1.3.6.1.2.1.1.5.0' }), ipk(51330102, HOSTS['adm-01'].mac, HOSTS['srv-cf01'].mac, '10.10.85.20', '10.20.0.45', 'udp', 161, 40211, { len: 51, data: '0)...public...srv-cf01', info: 'GetResponse(36)  .1.3.6.1.2.1.1.5.0="srv-cf01"' }), ipk(51342004, HOSTS['adm-01'].mac, HOSTS['srv-cf01'].mac, '10.10.89.10', '10.10.85.20', 'tcp', 50144, 22, { fl: 'P.', len: 41, data: 'SSH-2.0-OpenSSH_10.0p2 Debian-7\r\n' }), ipk(51342210, HOSTS['adm-01'].mac, HOSTS['srv-cf01'].mac, '10.10.89.10', '10.10.85.20', 'tcp', 50144, 22, { fl: 'P.', len: 52, data: '.8.k.Q...;.z.....u.' })]),
};
X.FAUX = 10; // numéro du premier paquet forgé de salle2

// ===================================================================== 7. serveur srv-cf01 : ce que les fichiers disent vraiment
const SSHKEYS = 'Port ListenAddress PermitRootLogin PasswordAuthentication PubkeyAuthentication KbdInteractiveAuthentication UsePAM X11Forwarding AllowUsers AllowGroups DenyUsers Subsystem AcceptEnv PrintMotd MaxAuthTries LoginGraceTime ClientAliveInterval ClientAliveCountMax AuthorizedKeysFile Banner Match ChrootDirectory ForceCommand PermitEmptyPasswords AllowTcpForwarding LogLevel Ciphers MACs KexAlgorithms HostKey SyslogFacility StrictModes'.split(' ');
X.sshd = L => { // première valeur lue gagne ; Include en tête de fichier
  const fs = X.host(L, 'srv-cf01').fs, o = {}; let err = null; const read = (p, deep) => { const f = fs[p]; if (!f || err) return; f.c.split('\n').forEach((l, i) => { l = l.replace(/#.*/, '').trim(); if (!l || err) return; const [k, ...v] = l.split(/\s+/); if (/^include$/i.test(k)) { if (!deep) Object.keys(fs).filter(q => q.startsWith('/etc/ssh/sshd_config.d/') && q.endsWith('.conf')).sort().forEach(q => read(q, 1)); return; } const K = SSHKEYS.find(z => z.toLowerCase() === k.toLowerCase()); if (!K) { err = `${p}: line ${i + 1}: Bad configuration option: ${k}\n${p}: terminating, 1 bad configuration options`; return; } if (/^(PermitRootLogin|PasswordAuthentication|PubkeyAuthentication|KbdInteractiveAuthentication)$/.test(K) && !/^(yes|no)$/.test(v[0] || '') && !(K === 'PermitRootLogin' && /^(prohibit-password|without-password|forced-commands-only)$/.test(v[0]))) { err = `${p} line ${i + 1}: unsupported option "${v[0] || ''}".`; return; } const z = K.toLowerCase(); if (!(z in o)) o[z] = v.join(' '); }); };
  read('/etc/ssh/sshd_config'); return { err, o: Object.assign({ port: '22', permitrootlogin: 'prohibit-password', passwordauthentication: 'yes', pubkeyauthentication: 'yes', kbdinteractiveauthentication: 'yes', x11forwarding: 'no', maxauthtries: '6' }, o) };
};
X.nginx = L => { const p = '/etc/nginx/sites-available/plans', f = X.host(L, 'srv-cf01').fs[p]; if (!f) return { err: `open() "/etc/nginx/sites-enabled/plans" failed (2: No such file or directory)` }; const t = f.c.replace(/#.*/g, ''); let d = 0, bad = null; t.split('\n').forEach((l, i) => { const s = l.trim(); if (!s || bad) return; if (/^\}/.test(s)) d--; else if (/\{$/.test(s)) d++; else if (!/;$/.test(s)) bad = `directive "${s.split(/\s+/)[0]}" is not terminated by ";" in /etc/nginx/sites-enabled/plans:${i + 2}`; const m = /^ssl_protocols\s+(.*);$/.exec(s); if (m) { const x = m[1].split(/\s+/).find(z => !/^(SSLv2|SSLv3|TLSv1|TLSv1\.1|TLSv1\.2|TLSv1\.3)$/.test(z)); if (x) bad = `invalid value "${x}" in /etc/nginx/sites-enabled/plans:${i + 1}`; } }); if (!bad && d) bad = `unexpected end of file, expecting "}" in /etc/nginx/sites-enabled/plans:${f.c.split('\n').length}`; if (bad) return { err: bad };
  const S = t.split(/server\s*\{/).slice(1); const b80 = S.find(s => /listen\s+80\b/.test(s)), b443 = S.find(s => /listen\s+443\b/.test(s)); const pr = b443 && /ssl_protocols\s+([^;]*);/.exec(b443); return { err: null, http: b80 ? { redir: /return\s+30[18]\s+https:\/\//.test(b80), root: /root\s/.test(b80) } : null, tls: b443 ? pr ? pr[1].trim().split(/\s+/) : ['TLSv1.2', 'TLSv1.3'] : null, hsts: !!b443 && /Strict-Transport-Security/.test(b443) }; };
X.snmpd = L => { const f = X.host(L, 'srv-cf01').fs['/etc/snmp/snmpd.conf'], o = { com: [], user: {} }; if (!f) return o; for (const l of f.c.replace(/#.*/g, '').split('\n').map(z => z.trim().split(/\s+/))) { if (/^r[ow]community6?$/.test(l[0])) o.com.push(l[1]); if (/^r[ow]user$/.test(l[0])) o.user[l[1]] = l[2] || 'auth'; } return o; };
X.loadSrv = (L, u) => { const R = L.srv; if (u === 'ssh') { const c = X.sshd(L); if (c.err) return c.err; R.ssh = c.o; } if (u === 'nginx') { const c = X.nginx(L); if (c.err) return c.err; R.web = c; } if (u === 'snmpd') R.snmp = X.snmpd(L); return null; };
const KEYPUB = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPq2v0bXcVn4m1yJk8sT7rGd5hLwZ9eUa3oKfRx6BtQm admin@adm-01'; X.KEYPUB = KEYPUB;
X.keyIn = L => { const f = X.host(L, 'srv-cf01').fs[HOME + '/.ssh/authorized_keys']; return !!f && f.c.includes(KEYPUB.split(' ')[1]) && !(f.m & 18); };
X.recette = L => { const s = X.svcs(L, 'srv-cf01'), R = L.srv, w = s['tcp/443'] && R.web, sn = s['udp/161'] && R.snmp, ssh = s['tcp/22'] && R.ssh; const tls = v => !!(w && w.tls && w.tls.includes(v)); return [
  ['Administration par clé depuis adm-01', !!ssh && X.keyIn(L) && ssh.pubkeyauthentication !== 'no'], ['Mot de passe et compte root refusés en SSH', !!ssh && ssh.passwordauthentication === 'no' && ssh.kbdinteractiveauthentication === 'no' && ssh.permitrootlogin === 'no'],
  ['Postes : page des plans en TLS 1.3', tls('TLSv1.3')], ['Borne du hall : page des plans en TLS 1.2', tls('TLSv1.2')], ['TLS 1.0 et TLS 1.1 refusés', !!w && !!w.tls && !tls('TLSv1') && !tls('TLSv1.1') && !tls('SSLv3')], ['Port 80 : renvoi vers https, sans contenu', !!(w && w.http && w.http.redir && !w.http.root)],
  ['Supervision mon01 : SNMPv3 authentifié et chiffré', !!sn && sn.user.cfmon === 'priv'], ['Communauté SNMP v2c muette', !!sn && !sn.com.length], ['Dépôt des plans par SFTP (compte depot)', !!ssh && !L.locked.includes('depot')], ['Ports 21 et 23 fermés', !s['tcp/21'] && !s['tcp/23']]]; };
X.setupSrv = L => {
  const h = X.host(L, 'srv-cf01'); h.dirs = ['/etc/ssh/sshd_config.d', '/etc/nginx/sites-enabled', '/srv/plans', '/etc/snmp']; h.u = { ssh: ['active', 1], nginx: ['active', 1], snmpd: ['active', 1], inetd: ['active', 1], vsftpd: ['active', 1] }; L.locked = []; L.srv = {};
  Object.assign(h.fs, {
    [HOME + '/LISEZMOI.txt']: F(`srv-cf01, laisse en service par l'installateur le 26 mars 2027.

Ce que la politique reseau d'Aurora demande (signee par Karim) :
 1. Administrer seulement par SSH, avec une cle. Ni mot de passe, ni root.
 2. Le site des plans repond en TLS 1.2 ou 1.3. Le port 80 renvoie vers https, rien d'autre.
 3. La supervision lit par SNMPv3, authentifie ET chiffre (compte cfmon, deja cree).
 4. Aucun service qui transporte un mot de passe en clair.
 5. Tout mot de passe qui a voyage en clair est considere comme vole : compte verrouille.

Qui se sert du serveur : voir clients.txt. Personne ne doit tomber en panne.
Preuve de depart : installation.pcap, capture faite pendant la pose.
Controle final : ./recette.sh rejoue tous les clients.
`), [HOME + '/clients.txt']: F(`client          usage                       contrainte
adm-01          administration              ta cle : ~/.ssh/cle-adm01.pub
postes          site des plans              navigateurs a jour, TLS 1.3
borne-accueil   site des plans              ne sait pas faire mieux que TLS 1.2
mon01           supervision                 SNMPv3, compte cfmon
depot           envoi des plans par SFTP    passe par SSH, avec sa propre cle
firmin          installateur, chantier fini plus aucun besoin
`), [HOME + '/installation.pcap']: F(pcap('installation')), [HOME + '/recette.sh']: F('#!/bin/bash\n# Rejoue les clients de srv-cf01 (outil de recette du centre)\nexec /usr/local/lib/recette/clients\n', 'admin', 493),
    [HOME + '/.ssh/cle-adm01.pub']: F(KEYPUB + '\n'),
    '/etc/ssh/sshd_config': F(`# Configuration du serveur OpenSSH (extrait)
Include /etc/ssh/sshd_config.d/*.conf

#Port 22
PermitRootLogin yes
#PubkeyAuthentication yes
KbdInteractiveAuthentication yes
UsePAM yes
X11Forwarding no
Subsystem sftp /usr/lib/openssh/sftp-server
`, 'root'), '/etc/ssh/sshd_config.d/50-installateur.conf': F('# pose par l\'installateur pour le chantier\nPasswordAuthentication yes\n', 'root'),
    '/etc/nginx/sites-available/plans': F(`server {
    listen 80;
    server_name plans.cf.aurora.local;
    root /srv/plans;
}
server {
    listen 443 ssl;
    server_name plans.cf.aurora.local;
    ssl_certificate /etc/ssl/certs/plans.pem;
    ssl_certificate_key /etc/ssl/private/plans.key;
    ssl_protocols TLSv1 TLSv1.1 TLSv1.2;
    root /srv/plans;
}
`, 'root'), '/etc/snmp/snmpd.conf': F(`# Agent SNMP de srv-cf01
agentaddress udp:161
sysLocation Centre de formation, baie A
rocommunity public
rouser cfmon noauth
`, 'root'), '/etc/passwd': F('root:x:0:0:root:/root:/bin/bash\nadmin:x:1000:1000:Administrateur:/home/admin:/bin/bash\ndepot:x:1001:1001:Depot des plans:/srv/plans:/usr/sbin/nologin\nfirmin:x:1002:1002:Installateur:/home/firmin:/bin/bash\n', 'root') });
  ['ssh', 'nginx', 'snmpd'].forEach(u => X.loadSrv(L, u));
};

// ===================================================================== 8. débit et délai, entre srv-video et Lyon
const RTT = 18, WAN = 300; X.RTT = RTT; X.WAN = WAN;
X.bdp = (mbit, ms) => mbit * 1e6 / 8 * ms / 1e3;
X.perf = L => { // chaque plafond est calculé ; le plus bas gagne
  const v = L.net.eth, q = L.net.qd, wm = L.net.wmem; const lien = v.auto ? 941 : v.dup === 'half' ? 71 : 8.7; const fen = wm * 8 / (RTT / 1e3) / 1e6; const sh = q && q.rate ? q.rate * 0.955 : 1e9; const op = WAN * 0.955;
  const t = Math.min(lien, fen, sh, op); const sat = t >= op - 0.01 && !(q && q.rate && q.rate <= WAN * 0.98); const file = t < sh * 0.9 ? 0 : q && q.rate && q.rate <= WAN * 0.98 ? (q.kind === 'cake' ? 1.4 : q.kind === 'tbf' ? Math.min(q.lat || 50, 400) : 2.2) : 0;
  return { lien, fen, sh, op, t, sat, rtt: RTT + (sat ? 224 : file), gig: sat ? 41 : 0.6 + file / 8, loss: v.auto ? 0 : 2.1, why: t === lien ? 'lien' : t === fen ? 'fenetre' : t === sh ? 'regulateur' : 'operateur' };
};
X.setupPerf = L => {
  L.net = { eth: { auto: false, speed: 100, dup: 'full' }, wmem: 131072, rmem: 6291456, qd: null, err: 41877 };
  const h = X.host(L, 'srv-video'), r = X.host(L, 'rt-cf'); h.dirs = ['/etc/sysctl.d', '/etc/network']; r.dirs = ['/etc/network'];
  Object.assign(h.fs, { [HOME + '/LISEZMOI.txt']: F(`Le montage envoie les seances filmees a Lyon chaque soir. 40 Go, cinq heures. Emilie n'en peut plus.
Quand l'envoi ira vite, pense au telephone : il partage la meme sortie.

Lien du centre vers l'exterieur : 300 Mbit/s, contrat Ondalis.
Machine de mesure : test-lyon (iperf3 a l'ecoute). Aller-retour a vide : 18 ms.

Il y a plusieurs causes, l'une derriere l'autre. Mesure avant et apres CHAQUE correction.
Note tout dans mesures.csv, une ligne par cause, valeurs entieres :
cause;grandeur;avant;apres
   cause    : negociation, fenetre ou file
   grandeur : debit (Mbit/s, total de l'emetteur dans iperf3) ou latence (ms, moyenne de ping PENDANT un envoi)

Corrections : elles doivent survivre a un redemarrage (/etc/network/interfaces, /etc/sysctl.d).
Regulation de sortie : sur rt-cf, interface ens19, au plus pres du goulot et en dessous de lui.
`), '/etc/network/interfaces': F('auto lo\niface lo inet loopback\n\nauto ens18\niface ens18 inet static\n    address 10.10.85.30/24\n    gateway 10.10.85.1\n    post-up ethtool -s ens18 speed 100 duplex full autoneg off\n', 'root'), '/etc/sysctl.d/99-installateur.conf': F('# "optimisation" posee pendant le chantier\nnet.ipv4.tcp_wmem = 4096 16384 131072\n', 'root') });
  Object.assign(r.fs, { '/etc/network/interfaces': F('auto lo\niface lo inet loopback\n\nauto ens18\niface ens18 inet static\n    address 10.10.85.254/24\n\nauto ens19\niface ens19 inet static\n    address 192.0.2.10/30\n    gateway 192.0.2.9\n', 'root') });
};

// ===================================================================== 9. trames : octets réels, champ par champ
const b16 = n => [n >> 8 & 255, n & 255], b32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], bmac = m => m.split(':').map(x => parseInt(x, 16)), bip = s => s.split('.').map(Number), bstr = s => [...s].map(c => c.charCodeAt(0));
const bip6 = s => { const [a, b] = s.split('::').map(x => x ? x.split(':') : []); const m = [...a, ...Array(8 - a.length - (b || []).length).fill('0'), ...(b || [])]; return m.flatMap(x => b16(parseInt(x, 16))); };
const size = Ls => Ls.reduce((n, l) => n + l.f.reduce((k, f) => k + f[2].length, 0), 0);
const cks = b => { let s = 0; for (let i = 0; i < b.length; i += 2) s += b[i] << 8 | b[i + 1]; while (s >> 16) s = (s & 65535) + (s >> 16); return ~s & 65535; };
const PN = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6' };
const Leth = (d, s) => ({ n: 'Ethernet II', o: 2, f: [['Destination', d, bmac(d)], ['Source', s, bmac(s)], ['Type', '0x0800 (IPv4)', [8, 0]]] });
const Lip = (s, d, pr, up, ttl = 64) => { const len = 20 + (up.x || size(up)); const h = [0x45, 0, ...b16(len), 0x3a, 0x71, 0x40, 0, ttl, pr, 0, 0, ...bip(s), ...bip(d)], c = cks(h); return { n: 'IPv4', o: 3, f: [['Version et longueur d’en-tête', '4, 20 octets', [0x45]], ['Service (DSCP)', '0', [0]], ['Longueur totale', String(len), b16(len)], ['Identification et drapeaux', 'DF', [0x3a, 0x71, 0x40, 0]], ['Durée de vie (TTL)', String(ttl), [ttl]], ['Protocole', `${pr} (${PN[pr]})`, [pr]], ['Somme de contrôle', '0x' + c.toString(16).padStart(4, '0'), b16(c)], ['Adresse source', s, bip(s)], ['Adresse destination', d, bip(d)]] }; };
const Ludp = (a, b, up) => ({ n: 'UDP', o: 4, f: [['Port source', String(a), b16(a)], ['Port destination', String(b), b16(b)], ['Longueur', String(8 + size(up)), b16(8 + size(up))], ['Somme de contrôle', 'absente', [0, 0]]] });
const Ltcp = (a, b) => ({ n: 'TCP', o: 4, f: [['Port source', String(a), b16(a)], ['Port destination', String(b), b16(b)], ['Numéros de séquence', '1 204 881, acquitté 77 120', [...b32(1204881), ...b32(77120)]], ['Drapeaux', 'PSH, ACK', [0x50, 0x18]], ['Fenêtre', '502', b16(502)], ['Somme de contrôle', 'non vérifiée', [0x1c, 0x46, 0, 0]]] });
const Ldns = (name, type, n) => ({ n: 'DNS', o: 7, f: [['Identifiant', '0x' + n.toString(16), b16(n)], ['Drapeaux', 'question, récursion demandée', [1, 0]], ['Nombre de questions', '1', [0, 1, 0, 0, 0, 0, 0, 0]], ['Nom demandé', name, name.split('.').flatMap(l => [l.length, ...bstr(l)]).concat(0)], ['Type', type, [0, type === 'TXT' ? 16 : 1, 0, 1]]] });
const Lmb = (fn, reg, val) => ({ n: 'Modbus/TCP', o: 7, f: [['Transaction', '412', b16(412)], ['Protocole', '0 (Modbus)', [0, 0]], ['Longueur', '6', [0, 6]], ['Unité', '1', [1]], ['Code de fonction', fn === 6 ? '6 (écrire un registre)' : '3 (lire des registres)', [fn]], ['Registre', fn === 6 ? `${reg} (consigne d’eau chaude)` : `${reg} (température mesurée)`, b16(reg)], [fn === 6 ? 'Valeur' : 'Nombre de registres', fn === 6 ? `${val} (soit ${val / 10} °C)` : String(val), b16(val)]] });
const chop = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
const MG = X.GWMAC, m80 = n => `84:a9:38:80:${p2(n)}:01`;
const mk = (s, d, pr, up, sm) => { const ip = Lip(s, d, pr, up); return [Leth(MG, sm), ip, ...up]; };
const seg = (l4, up) => [l4, ...up];
const dnsT = Ldns('mzxw6ytboi4dkmzqgeydgnbvgy3tqojq.nfxgm4tnmf2gs33omnqxezlt.k7.cdn-maj.example', 'TXT', 0x4a1c), dnsK = Ldns('s1._domainkey.aurora-sport.fr', 'TXT', 0x2207);
const sshL = { n: 'Contenu', o: 7, f: [['Premiers octets', 'SSH-2.0-OpenSSH_9.6', bstr('SSH-2.0-OpenSSH_9.6\r\n')]] };
const tlsL = { n: 'TLS', o: 6, f: [['Type', '22 (Handshake)', [22]], ['Version affichée', '0x0301', [3, 1]], ['Longueur', '512', [2, 0]], ['Message', 'ClientHello', [1]], ['Nom du serveur (SNI)', 'sauvegarde.ondalis.example', bstr('sauvegarde.ondalis.example')], ['Versions proposées', 'TLS 1.3, TLS 1.2', [0, 0x2b, 0, 5, 4, 3, 4, 3, 3]]] };
const icL = { n: 'ICMP', o: 3, f: [['Type et code', '8, 0 (demande d’écho)', [8, 0]], ['Somme de contrôle', 'non vérifiée', [0x9b, 0x12]], ['Identifiant et séquence', '7, 2 209', [0, 7, 8, 0xa1]], ['Données', '1 180 octets : « PK..inscriptions-2027.xlsx… »', [...bstr('PK\u0003\u0004\u0014inscriptions-2027.xlsx'), 0x8e, 0x1f, 0x77]]] };
const v6L = { n: 'IPv6 (à l’intérieur)', o: 3, f: [['Version', '6', [0x60, 0, 0, 0]], ['Longueur utile', '60', [0, 60]], ['En-tête suivant', '6 (TCP)', [6]], ['Limite de sauts', '64', [64]], ['Adresse source', '2001:db8:9::45', bip6('2001:db8:9::45')], ['Adresse destination', '2001:db8:ffff::7', bip6('2001:db8:ffff::7')]] };
const v6t = Ltcp(51880, 445); v6t.n = 'TCP (à l’intérieur)';
const icU = [icL]; icU.x = 1188;
const T = (id, t, s, d, q, L_, o) => Object.assign({ id, t, s, d, q, L: L_ }, o);
const VERD = X.VERD = { laisser: 'Laisser passer', encadrer: 'Autoriser sous condition', couper: 'Interdire' };
const CTRL = X.CTRL = { aucun: 'Aucune règle de plus', acl: 'Filtre par adresse et par port', dns: 'Résolveur imposé, avec analyse des noms demandés', app: 'Pare-feu qui identifie l’application, pas le port', ics: 'Filtre industriel, par code de fonction et par source', icmp: 'Limite de taille et de débit sur ICMP, types utiles gardés', p41: 'Interdiction du protocole IP 41 en sortie' };
X.POLF = ['Les postes demandent leurs noms au résolveur 10.10.20.53, et à lui seul.', 'SSH vers l’extérieur : seulement depuis le réseau d’administration, 10.10.89.0/24.', 'Automate du chauffage : l’équipe technique (10.10.80.30) lit les mesures. Seul le superviseur 10.10.82.5 écrit.', 'Tout échange IPv6 avec l’extérieur passe par le pare-feu du siège, qui l’inspecte.', 'Ping reste autorisé vers l’extérieur : le support en a besoin.', 'La sauvegarde du soir part chez Ondalis, en TLS.'];
const CONV = X.CONV = [
  T('dnst', 'Noms demandés par un poste', '10.10.80.61', '10.10.20.53', '4 812 demandes en une heure, presque toutes différentes', mk('10.10.80.61', '10.10.20.53', 17, seg(Ludp(53811, 53, [dnsT]), [dnsT]), m80(61)), { v: ['couper'], c: ['dns'], p: ['DNS/Nom demandé'], w: 'Des données sortent dans les noms eux-mêmes. Le résolveur interne les transmet fidèlement : l’adresse et le port sont irréprochables.' }),
  T('dkim', 'Noms demandés par la messagerie', '10.10.20.25', '10.10.20.53', '14 demandes en une heure, toujours les mêmes', mk('10.10.20.25', '10.10.20.53', 17, seg(Ludp(40122, 53, [dnsK]), [dnsK]), 'bc:24:11:20:25:01'), { v: ['laisser'], c: ['aucun'], p: ['DNS/Nom demandé'], w: 'Le type TXT sert aussi à publier la clé DKIM d’une messagerie. Le nom est lisible, stable, et c’est le nôtre.' }),
  T('mbw', 'Poste de la salle 7 vers le chauffage', '10.10.80.73', '10.10.82.10', '1 message, à 13 h 42', mk('10.10.80.73', '10.10.82.10', 6, seg(Ltcp(50233, 502), [Lmb(6, 412, 950)]), m80(73)), { v: ['couper'], c: ['ics', 'acl'], p: ['Modbus/TCP/Code de fonction', 'Modbus/TCP/Valeur', 'Modbus/TCP/Registre', 'IPv4/Adresse source'], w: 'Une consigne d’eau à 95 °C. Modbus ne demande ni nom ni mot de passe : être joignable suffit pour commander.' }),
  T('mbr', 'Équipe technique vers le chauffage', '10.10.80.30', '10.10.82.10', 'une lecture par minute', mk('10.10.80.30', '10.10.82.10', 6, seg(Ltcp(49310, 502), [Lmb(3, 300, 4)]), m80(30)), { v: ['encadrer'], c: ['ics'], p: ['Modbus/TCP/Code de fonction'], w: 'Lire oui, écrire non : même adresse, même port. Seul un filtre qui comprend Modbus fait la différence.' }),
  T('ssh443', 'Connexion longue vers un serveur loué', '10.10.80.61', '198.51.100.24', 'une session de 3 h 10, port 443', mk('10.10.80.61', '198.51.100.24', 6, seg(Ltcp(50901, 443), [sshL]), m80(61)), { v: ['couper'], c: ['app'], p: ['Contenu/Premiers octets'], w: 'Le port dit « web », le premier octet dit « SSH ». Un tunnel ouvert de l’intérieur donne un chemin de retour vers le réseau.' }),
  T('https', 'Envoi du soir', '10.10.85.30', '203.0.113.60', 'chaque soir à 19 h', mk('10.10.85.30', '203.0.113.60', 6, seg(Ltcp(44120, 443), [tlsL]), 'bc:24:11:85:30:01'), { v: ['laisser'], c: ['aucun'], p: ['TLS/Nom du serveur (SNI)', 'IPv4/Adresse destination'], w: 'Destination connue, horaire connu, chiffrement attendu : c’est la sauvegarde décrite par la politique.' }),
  T('icmp', 'Ping bavard', '10.10.80.61', '198.51.100.24', '5 par seconde pendant une heure', mk('10.10.80.61', '198.51.100.24', 1, icU, m80(61)), { v: ['couper', 'encadrer'], c: ['icmp'], p: ['ICMP/Données', 'IPv4/Longueur totale'], w: 'Un ping de contrôle porte quelques dizaines d’octets de remplissage. Ici, les données sont un classeur découpé en morceaux.' }),
  T('sixin4', 'Poste élève vers un inconnu', '10.10.80.45', '192.0.2.8', 'continu depuis lundi', mk('10.10.80.45', '192.0.2.8', 41, [v6L, v6t], m80(45)), { v: ['couper'], c: ['p41'], p: ['IPv4/Protocole', 'IPv6 (à l’intérieur)/Adresse destination', 'IPv6 (à l’intérieur)/En-tête suivant', 'TCP (à l’intérieur)/Port destination'], w: 'Un paquet IPv6 voyage dans un paquet IPv4. Ni TCP ni UDP à l’extérieur : un filtre qui ne regarde que les ports n’a rien à lire.' }),
];
X.fieldOf = (c, p) => c.L.some(l => l.f.some(f => l.n + '/' + f[0] === p));
X.lou = { // ce que donnent les règles choisies, rejouées sur une journée
  ok: (L, id) => { const c = CONV.find(x => x.id === id), q = L.loupe.q[id] || {}; return c.v.includes(q.v) && c.c.includes(q.c) && c.p.includes(q.p); },
  key: L => JSON.stringify(CONV.map(c => { const q = L.loupe.q[c.id] || {}; return [q.v, q.c, q.p]; })),
  play: L => { const q = L.loupe.q, R = [];
    CONV.forEach((c, i) => { const v = (q[c.id] || {}).v, k = (q[c.id] || {}).c; if (!v || !k || !(q[c.id] || {}).p) { R.push([c.id, 0, 'Aucune décision complète : verdict, règle et champ de preuve sont nécessaires. La conversation continue comme avant.']); return; }
      if (v !== 'laisser' && k === 'aucun') { R.push([c.id, 0, 'Tu veux agir, mais sans règle : rien ne change sur le réseau.']); return; } if (v === 'laisser' && k !== 'aucun') { R.push([c.id, 0, 'Une règle de plus sur un flux que tu acceptes : à maintenir pour rien, et une panne possible.']); return; }
      if (c.v.includes('laisser')) { if (v === 'laisser') R.push([c.id, c.p.includes(q[c.id].p) ? 1 : 0, c.p.includes(q[c.id].p) ? 'Continue sans gêne.' : 'Continue. Mais le champ choisi ne dit pas pourquoi ce flux est légitime : un collègue ne pourrait pas te suivre.']); else R.push([c.id, 0, c.id === 'dkim' ? 'Les destinataires ne peuvent plus vérifier nos courriels : les confirmations d’inscription partent en indésirables.' : 'La sauvegarde du soir ne part plus. Personne ne le voit avant la première restauration.']); return; }
      if (v === 'laisser') { R.push([c.id, 0, { dnst: 'Le fichier des inscriptions continue de sortir, trente octets par demande.', mbw: 'L’eau des douches monte à 95 °C avant l’entraînement.', mbr: 'La lecture continue. Le lendemain, le même poste écrit une consigne, et rien ne l’en empêche.', ssh443: 'Le tunnel reste ouvert tout le week-end.', icmp: 'Le classeur finit de sortir à 15 h.', sixin4: 'Le partage de fichiers du poste reste joignable depuis Internet, en IPv6.' }[c.id]]); return; }
      if (!c.c.includes(k)) { R.push([c.id, 0, { acl: { dnst: 'Fermer le port 53 vers le résolveur coupe les noms de tout le centre. Laisser le port ouvert laisse le tunnel ouvert.', mbr: 'Le filtre voit une adresse et un port. Il autorise la lecture, donc aussi l’écriture.', ssh443: 'Fermer le port 443 coupe le web entier. Bloquer cette seule adresse tient jusqu’à la suivante.', icmp: 'ICMP n’a pas de port. Le bloquer en entier prive aussi le support de son ping.', sixin4: 'Ce paquet n’a pas de port à filtrer à l’extérieur.' }[c.id], app: 'Ce contrôle nomme l’application, mais il ne traite pas ce que ce flux fait de travers.', dns: 'Ce flux ne passe pas par une demande de nom.', ics: 'Ce filtre ne comprend que les protocoles d’automates.', icmp: 'Ce flux n’est pas de l’ICMP.', p41: 'Ce flux n’est pas du protocole 41.' }[k] || 'Cette règle ne touche pas ce flux.']); return; }
      if (!c.v.includes(v)) { R.push([c.id, 0, c.id === 'mbr' ? 'L’équipe technique ne lit plus ses mesures. La politique lui accorde la lecture.' : 'Sous condition ? Aucune ligne de la politique n’autorise ce flux, même en partie.']); return; }
      R.push([c.id, c.p.includes(q[c.id].p) ? 1 : 0, c.p.includes(q[c.id].p) ? c.w : c.id === 'mbr' && q[c.id].p === 'IPv4/Adresse source' ? 'La règle est bonne. L’adresse dit qui parle, pas ce qu’il demande : lire et écrire viendraient du même poste. Cherche le champ qui sépare les deux.' : 'La règle est bonne, mais le champ choisi ne prouve rien : on le trouve aussi dans un flux normal. Cherche celui qui trahit l’usage.']); });
    L.loupe.play = { k: X.lou.key(L), R }; ev(L, 'loupe', { ok: R.every(r => r[1]) }); touch(L); return R; },
  fresh: L => !!L.loupe.play && L.loupe.play.k === X.lou.key(L),
};

// ===================================================================== 10. convergence : cinq trafics sur les mêmes câbles
const NETS = { commun: 'Réseau des postes', route: 'Réseau dédié, avec passerelle', clos: 'Réseau dédié, sans passerelle', direct: 'Câble direct, dans la même baie' };
const CLS = { ef: 'Prioritaire strict', sp: 'Sans perte (PFC et ECN)', af: 'Débit garanti', be: 'Au mieux' };
const PROT = { rien: 'Aucune sur le réseau', srtp: 'SIP sur TLS et SRTP', chap: 'CHAP mutuel', ipsec: 'CHAP mutuel, dans IPsec', macsec: 'MACsec sur chaque lien' };
const PIECES = [
  'Téléphonie : 40 postes. Une conversation doit rester secrète, y compris sur un port de recopie. La voix passe avant tout le reste, et les téléphones joignent l’autocommutateur du siège.',
  'Stockage iSCSI : les blocs contiennent des vidéos médicales. Illisibles même sur un port de recopie, et jamais joignables depuis un poste. Lire et écrire supporte une perte, au prix d’un ralentissement.',
  'Grappe d’analyse : deux serveurs voisins s’échangent leur mémoire en RoCE v2. Une trame perdue divise leur débit par dix. Le protocole ne chiffre rien et fait confiance à qui l’atteint.',
  'Mosaïque : 8 caméras du terrain vers 30 écrans, dans plusieurs salles. Un seul envoi par caméra. Ces images passent aussi en direct sur le site public.',
  'Postes : courriel et web, déjà chiffrés par les applications. Aucun besoin particulier.',
  'Exploitation : la coupure d’un lien ne doit arrêter ni la voix, ni le stockage.',
  'Commutateurs : une seule classe peut être sans perte, et un seul trafic doit l’occuper. La classe prioritaire ne dépasse pas un tiers du lien.',
  'Fiche CXL : la mémoire partagée s’appuie sur la couche physique de PCI Express. Elle relie un processeur, des accélérateurs et de la mémoire, dans un serveur ou une baie. Ce n’est pas un protocole Ethernet.',
  'Fiche des grandes trames : tous les équipements d’un même réseau doivent accepter la même taille. L’imprimante, les téléphones et la borne s’arrêtent à 1 500 octets.',
  'Plan de câblage : le second lien proposé suit le même fourreau et arrive sur le même commutateur que le premier.'];
const FLUX = {
  voix: { n: 'Téléphonie', d: '3,5 Mbit/s', e: 0 }, stock: { n: 'Stockage iSCSI', d: 'pointes à 4,2 Gbit/s', e: 1 }, grappe: { n: 'Grappe d’analyse (RoCE v2)', d: 'pointes à 6 Gbit/s', e: 2 }, mosa: { n: 'Mosaïque du terrain', d: '8 flux de 12 Mbit/s', e: 3 }, postes: { n: 'Postes', d: '0,9 Gbit/s', e: 4 } };
const DEMS = { cxl: { t: 'Partager la mémoire des serveurs du siège et du centre par CXL, à travers le réseau', a: 'refuser', p: [7] }, jumbo: { t: 'Passer tout le centre en trames de 9 000 octets', a: 'limiter', p: [8] }, fourreau: { t: 'Compter comme secours le second lien, déjà tiré', a: 'refuser', p: [9, 5] } };
const RDEM = { accepter: 'Accepter telle quelle', limiter: 'Limiter au réseau de stockage', refuser: 'Refuser' };
const conv = X.conv = { NETS, CLS, PROT, PIECES, FLUX, DEMS, RDEM,
  key: L => JSON.stringify([Object.keys(FLUX).map(k => { const f = L.conv.f[k] || {}; return [f.net, f.cls, f.prot, f.e]; }), L.conv.up, L.conv.igmp, Object.keys(DEMS).map(k => { const d = L.conv.dem[k] || {}; return [d.a, d.p]; })]),
  full: L => Object.keys(FLUX).every(k => { const f = L.conv.f[k] || {}; return f.net && f.cls && f.prot && f.e != null && f.e !== ''; }),
  play: L => {
    const C = L.conv, f = k => C.f[k] || {}, v = f('voix'), s = f('stock'), g = f('grappe'), m = f('mosa'), p = f('postes'), R = []; const add = (id, t, ok, w) => R.push({ id, t, ok: ok ? 1 : 0, w });
    if (!conv.full(L)) { C.play = { k: conv.key(L), R: [{ id: 'vide', t: 'Avant de commencer', ok: 0, w: 'Il manque un choix. Chaque trafic a besoin d’un réseau, d’une classe, d’une protection et de l’exigence qui les impose.' }] }; touch(L); return; }
    const sur = Object.keys(FLUX).filter(k => f(k).net !== 'direct'), G10 = { voix: .0035, stock: 4.2, grappe: 6, mosa: C.igmp === 'oui' ? .1 : 3, postes: .9 }, tot = sur.reduce((a, k) => a + G10[k], 0), cap = C.up === '2' ? 20 : 10;
    const ef = Object.keys(FLUX).filter(k => f(k).cls === 'ef'), efG = ef.filter(k => sur.includes(k)).reduce((a, k) => a + G10[k], 0), sp = Object.keys(FLUX).filter(k => f(k).cls === 'sp');
    add('pointe', 'Vendredi, 16 h : sauvegarde, cours filmé et standard en même temps', v.cls === 'ef' && efG <= cap / 3, v.cls !== 'ef' ? 'La voix attend derrière les vidéos. Les appels hachent dès que la sauvegarde démarre.' : efG > cap / 3 ? `La classe prioritaire reçoit ${efG.toFixed(1).replace('.', ',')} Gbit/s : elle affame tout le reste, et se gêne elle-même.` : `La voix part toujours en premier. Charge totale : ${tot.toFixed(1).replace('.', ',')} Gbit/s pour ${cap}.`);
    add('ecoute', 'Mardi : un stagiaire oublie un port de recopie sur le réseau de la voix', v.prot === 'srtp' && v.net === 'route', v.net !== 'route' ? v.net === 'commun' ? 'Les téléphones partagent le réseau des postes : un PC infecté leur parle directement.' : 'Sans passerelle, les téléphones ne joignent pas l’autocommutateur du siège. Aucun appel ne sort.' : v.prot === 'srtp' ? 'La copie contient des paquets SRTP illisibles.' : v.prot === 'macsec' ? 'MACsec protège le câble. Le commutateur, lui, déchiffre avant de recopier : l’appel s’écoute.' : 'L’appel s’écoute en clair dans la copie.');
    add('blocs', 'Mercredi : la même erreur, sur le réseau de stockage', s.prot === 'ipsec', s.prot === 'ipsec' ? 'Les blocs restent chiffrés d’un bout à l’autre.' : s.prot === 'chap' ? 'CHAP a vérifié qui se connecte. Il ne chiffre rien : les vidéos médicales se lisent dans la copie.' : s.prot === 'macsec' ? 'Le commutateur voit les blocs en clair, donc la copie aussi.' : 'Les blocs circulent en clair, et n’importe quel initiateur peut se présenter.');
    add('scan', 'Jeudi : un poste infecté balaie tout ce qu’il peut joindre', /clos|direct/.test(s.net) && /clos|direct/.test(g.net), /clos|direct/.test(s.net) ? /clos|direct/.test(g.net) ? 'Ni la baie ni la grappe ne répondent : aucune route n’y mène.' : 'La grappe répond. RoCE fait confiance à qui l’atteint : la mémoire des serveurs est exposée.' : 'La baie de stockage répond au balayage. Une passerelle y mène.');
    const gd = g.net === 'direct'; add('rafale', 'Vendredi : la grappe lance un calcul en pleine sauvegarde', (gd || (g.cls === 'sp' && sp.length === 1)) && (gd || g.prot === 'macsec') && s.cls !== 'be' && s.cls !== 'ef', !gd && g.cls !== 'sp' ? 'Une rafale déborde la file, des trames tombent. RoCE repart de loin : le calcul prend dix fois plus de temps.' : !gd && sp.length > 1 ? 'Deux trafics partagent la classe sans perte. Quand l’un sature, la pause arrête aussi l’autre.' : !gd && g.prot !== 'macsec' ? 'Le calcul se termine. Mais la mémoire des serveurs a voyagé en clair, et RoCE v2 n’a pas de chiffrement propre.' : s.cls === 'be' || s.cls === 'ef' ? 'La grappe tient. Le stockage, lui, est dans une classe qui ne lui garantit rien d’adapté : les serveurs voient leurs disques geler.' : 'La grappe garde son débit, et la sauvegarde avance.');
    add('salle', 'Samedi : trente écrans affichent le terrain', C.igmp === 'oui' && m.net === 'route' && /af|be/.test(m.cls) && /rien|srtp/.test(m.prot), C.igmp !== 'oui' ? 'Sans écoute IGMP, le commutateur diffuse les huit flux sur tous les ports du réseau. Les écrans saccadent.' : m.net !== 'route' ? 'Les écrans sont dans plusieurs salles, donc plusieurs réseaux. Il faut une passerelle qui route le multicast, et un réseau à part.' : !/af|be/.test(m.cls) ? 'Une image perdue ne se voit pas. Cette classe rare était réservée à un autre trafic.' : !/rien|srtp/.test(m.prot) ? 'Les images sont publiques : cette protection coûte du calcul pour rien, et trente écrans à configurer.' : 'Chaque caméra envoie une seule fois ; chaque écran s’abonne.');
    const dem2 = C.dem.fourreau || {}; add('coupure', 'Dimanche : une pelleteuse coupe le fourreau de façade', C.up === '2' && dem2.a === 'refuser' && tot - (p.cls === 'be' ? .9 : 0) <= 10.5, C.up !== '2' ? 'Un seul lien : le centre est isolé jusqu’à mardi.' : dem2.a !== 'refuser' ? 'Les deux liens étaient dans le même fourreau. Deux câbles, une seule panne.' : tot - (p.cls === 'be' ? .9 : 0) > 10.5 ? `Il reste 10 Gbit/s pour ${tot.toFixed(1).replace('.', ',')}. Avec un trafic plus lourd que le lien restant, même la garantie ne suffit plus.` : 'Le second chemin prend le relais. Les postes ralentissent, la voix et le stockage tiennent.');
    add('poste', 'Lundi : les postes, simplement', p.net === 'commun' && p.cls === 'be' && p.prot === 'rien', p.net !== 'commun' ? 'Les postes ont quitté leur réseau sans raison : imprimante et borne ne répondent plus.' : p.cls !== 'be' ? 'Une vidéo de vacances double maintenant la sauvegarde.' : p.prot !== 'rien' ? 'Une protection à déployer sur chaque poste, pour un trafic que les applications chiffrent déjà.' : 'Rien à signaler, et c’est le but.');
    C.play = { k: conv.key(L), R }; ev(L, 'conv', { ok: R.every(r => r.ok) }); touch(L); },
  fresh: L => !!L.conv.play && L.conv.play.k === conv.key(L), okAt: (L, ...ids) => conv.fresh(L) && ids.every(id => (L.conv.play.R.find(r => r.id === id) || {}).ok === 1),
  just: L => Object.keys(FLUX).filter(k => +((L.conv.f[k] || {}).e === '' || (L.conv.f[k] || {}).e == null ? -1 : L.conv.f[k].e) === FLUX[k].e).length, demOK: (L, k) => { const d = L.conv.dem[k] || {}; return d.a === DEMS[k].a && d.p != null && d.p !== '' && DEMS[k].p.includes(+d.p); },
};

// ===================================================================== 11. Vigie : voir, prévoir, tenir, avec 27 000 euros
const ITEMS = {
  ipfix: ['Export des conversations (IPFIX) à la sortie du centre', 3, 2, 'Qui parle à qui, combien, quand. Pas le contenu. Seulement ce qui franchit la sortie.'],
  tapwan: ['Sonde sur un coupleur optique, à la sortie', 9, 2, 'Les paquets entiers, à la sortie seulement.'],
  sonde: ['Sonde sur le segment des serveurs', 7, 3, 'Les paquets échangés entre serveurs du centre.'],
  edr: ['Agents et journaux sur les serveurs du centre', 5, 2, 'Processus, connexions et fichiers, vus depuis chaque serveur.'],
  collecte: ['Journaux et alertes SNMPv3 au même endroit, heure synchronisée', 2, 2, 'États des ports, alimentations, erreurs, avec la même heure partout.'],
  energie: ['Seconde alimentation du cœur, sur un onduleur distinct', 7, 1, 'Deux blocs, deux circuits.'],
  rechange: ['Commutateur de rechange, préconfiguré, dans l’armoire', 6, 1, 'Remplacement par l’équipe, en 40 minutes.'],
  h4: ['Support constructeur, 4 heures, 7 jours sur 7', 8, 0, 'Pièce et technicien en 4 heures, dimanche compris.'],
  regul: ['Régulation de la sortie et rapport mensuel de capacité', 2, 2, 'Priorités à la sortie, 95e centile suivi chaque mois.'],
  g1: ['Passage de la sortie à 1 Gbit/s', 12, 1, 'Trois fois plus de débit, un an d’engagement.'],
  tls: ['Déchiffrement TLS de tous les postes', 11, 4, 'Le contenu des échanges web, en clair sur une sonde.'],
  jo: ['Support constructeur, jour ouvré suivant', 3, 0, 'Pièce livrée le prochain jour ouvré.'],
};
const VP = ['Marion, RSSI : « En avril, 6 Go sont sortis de nuit vers un inconnu. Nous l’avons su par lui. Je veux savoir quelle machine, vers où, combien. »', 'Quentin : « srv-video a lu tous les partages de srv-cf01 en mars. Rien n’est passé par la sortie : aucun pare-feu ne l’a vu. »', 'Journal du 12 mars : bloc d’alimentation du cœur en panne, 3 h d’arrêt. Aucun double, un seul circuit électrique.', 'Émilie : « Le tournoi a lieu un dimanche, à 10 heures. Le samedi soir, tout le monde est déjà là. »', 'Constructeur : garantie de base, retour en atelier, dix jours. Option jour ouvré suivant : ni samedi, ni dimanche.', 'Quentin : « Un port a clignoté 40 fois dans la nuit. Chaque appareil donnait une heure différente. J’ai mis deux jours à reconstituer. »', 'Relevé de la sortie, 95e centile : janvier 148, février 156, mars 164, avril 172 Mbit/s, pour 300. Le mois de l’arrivée des 30 élèves de septembre, compter 24 de plus.', 'Règle d’Aurora : on agrandit un lien quand son 95e centile dépasse 80 % de sa capacité. Pas avant.', 'Nora, DPO : « Déchiffrer les échanges des postes, y compris médicaux ou syndicaux, demande une analyse d’impact et l’information des personnes. Rien n’est prêt avant octobre. »', 'Claire, finances : « 27 000 euros, engagement compris. » Karim : « Et 11 jours de travail, pas un de plus. »'];
const VDEM = { g1: { who: 'Émilie demande le passage à 1 Gbit/s', m: 'seuil', p: [6, 7] }, tls: { who: 'Un éditeur propose de déchiffrer tout le TLS', m: 'droit', p: [8] }, jo: { who: 'Claire préfère le support « jour ouvré suivant », moins cher', m: 'delai', p: [3, 4] } };
const VMOT = { seuil: 'Le seuil qui le justifierait n’est pas atteint', droit: 'Les conditions juridiques ne sont pas réunies', delai: 'Le délai ne couvre pas le moment critique', double: 'Un autre achat rend déjà ce service', horsujet: 'Aucun incident connu ne le demande' };
const VEV = [
  { id: 'ns', p: [0], d: '9 juin, 2 h', t: 'Un poste envoie 11 Go vers un serveur inconnu', ok: ['ipfix', 'tapwan'], ko: 'Personne ne voit rien. L’inconnu écrit en juillet.', w: 'La sortie est surveillée : la machine, la destination et le volume sont connus à 2 h 10.' },
  { id: 'eo', p: [1], d: '22 juin, 11 h', t: 'srv-video copie les inscriptions depuis srv-cf01', ok: ['sonde', 'edr'], ko: 'Les deux serveurs sont dans le même réseau. Rien ne franchit la sortie, donc rien ne s’affiche.', w: 'Ce trafic est-ouest est vu là où il a lieu.' },
  { id: 'jus', p: [2], d: '3 juillet, 15 h', t: 'Un bloc d’alimentation du cœur grille', ok: ['energie'], ko: 'Arrêt complet, trois heures, comme en mars.', w: 'Le second bloc prend la charge. Une alerte, aucune coupure.' },
  { id: 'dim', p: [3, 4], d: '11 septembre, samedi, 18 h', t: 'Le cœur ne redémarre pas, veille de tournoi', ok: ['rechange', 'h4'], ko: 'La pièce arrivera après le week-end. Le tournoi se joue sans réseau.', w: 'Le centre est debout avant 23 h.' },
  { id: 'flap', p: [5], d: '14 septembre, nuit', t: 'Un port tombe et remonte 40 fois', ok: ['collecte'], ko: 'Chaque appareil raconte sa version, à son heure. Deux jours pour comprendre.', w: 'Une seule chronologie : le connecteur est changé à 9 h.' },
  { id: 'sat', p: [6, 7], d: 'Octobre', t: 'La sortie approche de sa limite', ok: ['regul'], ko: 'Personne ne suivait la tendance. Les appels hachent, et le nouveau lien demande trois mois.', w: 'La voix reste prioritaire, et la commande part à temps.' },
];
const vig = X.vig = { ITEMS, VP, VDEM, VMOT, VEV, MOIS: ['mai 2027', 'juin 2027', 'juillet 2027', 'août 2027', 'septembre 2027', 'octobre 2027', 'novembre 2027', 'décembre 2027', 'janvier 2028', 'février 2028'], SEUIL: 'octobre 2027',
  cost: L => L.vigie.buy.reduce((a, k) => a + ITEMS[k][1], 0), days: L => L.vigie.buy.reduce((a, k) => a + ITEMS[k][2], 0), key: L => JSON.stringify([L.vigie.buy.slice().sort(), VEV.map(e => [L.vigie.see[e.id], (L.vigie.why || {})[e.id]]), L.vigie.mois]),
  play: L => { const B = L.vigie.buy, R = VEV.map(e => { const had = e.ok.some(k => B.includes(k)), s = L.vigie.see[e.id]; const good = had && e.ok.includes(s) && B.includes(s), q = (L.vigie.why || {})[e.id], pr = q != null && q !== '' && e.p.includes(+q); return { id: e.id, ok: good && pr ? 1 : 0, w: !had ? e.ko : !s ? 'Un achat y répond, mais tu n’as désigné personne : l’alerte arrive dans une boîte que nul ne lit.' : !good ? `Tu attends la réponse de « ${ITEMS[s][0]} ». ${B.includes(s) ? 'Ce n’est pas là que l’événement se voit.' : 'Tu ne l’as pas acheté.'}` : !pr ? q == null || q === '' ? 'L’achat répond. Mais aucune pièce ne prouve le besoin : Claire raye la ligne.' : `L’achat répond. Mais la pièce ${+q + 1} ne raconte pas ce risque : Claire raye la ligne.` : e.w }; }); L.vigie.play = { k: vig.key(L), R }; ev(L, 'vigie', {}); touch(L); },
  fresh: L => !!L.vigie.play && L.vigie.play.k === vig.key(L), okAt: (L, ...ids) => vig.fresh(L) && vig.inB(L) && ids.every(id => L.vigie.play.R.find(r => r.id === id).ok === 1), demOK: (L, k) => { const d = L.vigie.dem[k] || {}; return !L.vigie.buy.includes(k) && d.m === VDEM[k].m && d.p != null && d.p !== '' && VDEM[k].p.includes(+d.p); },
  inB: L => vig.cost(L) <= 27 && vig.days(L) <= 11,
};

// ===================================================================== 12. cellule de crise, jeudi 27 mai
const COU = { 1: 'Couche 1, physique', 2: 'Couche 2, liaison', 3: 'Couche 3, réseau', 4: 'Couche 4, transport', 7: 'Couche 7, application' };
const PLA = { data: 'Plan de données', ctrl: 'Plan de contrôle', mgmt: 'Plan d’administration', phys: 'Aucun plan : le support lui-même' };
const SIG = [
  { id: 'mac', t: 'Le commutateur crie à tout le monde', l: ['17:40 Sofiane : la borne d’accueil est à jour, rien à signaler', '17:52 Table d’adresses de sw-cf01 : 31 998 entrées pour une capacité de 32 000', '17:52 Gi1/0/22 : 31 961 adresses apprises en 20 secondes', '17:53 pc-salle5 reçoit des trames destinées à srv-video'], c: ['2'], p: ['data'], k: [2], a: 0, x: ['Fermer Gi1/0/22, puis plafonner le nombre d’adresses par port', 'Vider la table d’adresses, puis surveiller son remplissage', 'Redémarrer sw-cf01 pour repartir d’une table saine', 'Passer tous les postes sur un autre réseau logique'], n: ['', 'La table se remplit à nouveau en 20 secondes. La source, elle, est toujours branchée.', 'Quatre minutes sans réseau, puis la même inondation.', 'Le nouveau réseau partage la même table d’adresses.'], min: 4, dl: 1096 },
  { id: 'ra', t: 'Deux portes de sortie en IPv6', l: ['17:55 pc-salle2 : deux routeurs IPv6 par défaut, dont un inconnu', '17:55 Annonce de routeur reçue sur Gi1/0/21, port du couloir', '17:56 mon01 : la sortie IPv4 répond en 18 ms', '17:57 Le routeur inconnu annonce une priorité haute'], c: ['3'], p: ['ctrl'], k: [1], a: 2, x: ['Désactiver IPv6 sur tous les postes et bornes du centre', 'Ajouter une route statique IPv6 sur chaque poste', 'Bloquer ces annonces sur les ports d’accès, fermer Gi1/0/21', 'Augmenter la priorité annoncée par le vrai routeur'], n: ['Les postes ont besoin d’IPv6 pour deux applications, et le prochain appareil branché recommencera.', 'Une heure de travail, et les tablettes n’en profitent pas.', '', 'La priorité haute est déjà le maximum. À égalité, les postes hésitent.'], min: 5, dl: 1102 },
  { id: 'ssh', t: 'Quelqu’un frappe à la porte du commutateur', l: ['17:58 Échec de connexion à sw-cf01, compte admin, depuis 10.10.80.55', '17:58 112 essais en une minute sur le port 22 de 10.10.89.1', '17:59 Quentin : « je ne travaille pas sur ce commutateur aujourd’hui »', '17:59 Sauvegarde de configuration de la nuit : réussie'], c: ['7'], p: ['mgmt'], k: [0, 1], a: 1, x: ['Changer le mot de passe du compte admin de sw-cf01', 'N’accepter SSH que depuis le réseau d’administration', 'Déplacer SSH sur un autre port que le 22', 'Couper SSH et passer par le câble console'], n: ['Utile ensuite. Mais la porte reste ouverte à tout le réseau des postes.', '', 'Un balayage retrouve le port en quelques secondes.', 'Tu perds la main au moment où tu en as le plus besoin.'], min: 4, dl: 1120 },
  { id: 'fibre', t: 'La lumière baisse', l: ['17:20 Te1/1/1 : puissance reçue −6,1 dBm, comme depuis l’installation', '17:34 Te1/1/1 : coupure de 40 secondes', '17:35 Te1/1/1 : puissance reçue −9,8 dBm, stable', '17:36 Registre de Mehdi : un « ascensoriste » non prévu au sous-sol, local fibre'], c: ['1'], p: ['phys'], k: [1, 2, 3], a: 3, x: ['Augmenter la puissance d’émission du module optique', 'Prévoir le nettoyage des connecteurs lundi matin', 'Basculer sur le second lien, puis refermer l’incident', 'Envoyer Mehdi au local de la fibre, avec un témoin'], n: ['Un coupleur posé sur la fibre recevrait simplement plus de lumière.', 'Une poussière n’entre pas dans un local avec une coupure franche et un visiteur imprévu.', 'Le service tient, mais l’inconnu est toujours en bas.', ''], min: 2, dl: 1092 },
  { id: 'voix', t: 'Le standard hache', l: ['17:57 srv-video : envoi vers Lyon lancé, 286 Mbit/s', '17:58 Vers l’opérateur : latence 242 ms, gigue 41 ms', '17:58 Dans le centre, entre deux téléphones : latence 1 ms', '17:59 Émilie : « le discours est retransmis à 18 h 30 »'], c: ['3', '2'], p: ['data'], k: [0, 1], a: 0, x: ['Réguler la sortie sur rt-cf, sous le débit de l’opérateur', 'Demander à l’opérateur de doubler le débit du lien', 'Allonger le tampon de gigue de tous les téléphones', 'Redémarrer l’autocommutateur du siège'], n: ['', 'Trois semaines de délai, et une file plus rapide se remplit aussi.', 'La gigue se cache, la latence s’allonge encore : les gens se coupent la parole.', 'Les appels internes vont bien : le standard n’y est pour rien.'], min: 6, dl: 1102 },
  { id: 'poste', t: 'Un poste trop curieux', l: ['17:59 pc-salle5 : le traitement de texte lance un interpréteur de commandes', '18:01 pc-salle5 vers pc-salle2, port 445 : 1 140 essais', '18:01 Pare-feu du siège : aucune alerte', '18:02 pc-salle5 : une tâche planifiée vient d’être créée'], c: ['7', '4'], p: ['data'], k: [0, 1, 3], a: 2, x: ['Éteindre pc-salle5 et le réinstaller ce soir', 'Bloquer le port 445 sur le pare-feu du siège', 'Isoler pc-salle5 du réseau, sans l’éteindre', 'Lancer une analyse complète et attendre son résultat'], n: ['La mémoire du poste contient ce que l’enquête cherchera demain.', 'Ce trafic reste dans le réseau des postes : il ne passe jamais par ce pare-feu.', '', 'L’analyse prend une heure. Le poste essaie deux voisins par minute.'], min: 3, dl: 1089 },
];
const T18 = 1082; // 18 h 02, en minutes
const hm = m => `${Math.floor(m / 60)} h ${p2(m % 60)}`; X.hm = hm;
const cel = X.cel = { SIG, COU, PLA, ok: (L, id) => { const s = SIG.find(z => z.id === id), q = L.cel.q[id] || {}; return s.c.includes(q.c) && s.p.includes(q.p) && s.k.includes(q.k) && q.x === s.a; }, key: L => JSON.stringify([SIG.map(s => { const q = L.cel.q[s.id] || {}; return [q.c, q.p, q.k, q.x]; }), L.cel.ordre]),
  play: L => { let t = T18; const R = []; if (L.cel.ordre.length < SIG.length) { L.cel.play = { k: cel.key(L), R: [{ id: '', ok: 0, t, w: 'Il manque des signaux dans l’ordre de passage. Ce que tu ne traites pas continue sans toi.' }] }; touch(L); return; }
    for (const id of L.cel.ordre) { const s = SIG.find(z => z.id === id), q = L.cel.q[id] || {}; t += s.min; const late = t > s.dl; R.push({ id, t, ok: !late && cel.ok(L, id) ? 1 : 0, w: q.x == null ? 'Aucune action choisie. Le signal continue.' : q.x !== s.a ? s.n[q.x] : late ? { mac: 'Trop tard : dix minutes de trafic ont été copiées vers le couloir.', ra: 'Trop tard : la retransmission est partie par le routeur inconnu.', ssh: 'Trop tard : un mot de passe a fini par passer.', fibre: 'Trop tard : l’« ascensoriste » est reparti avec son matériel.', voix: 'Trop tard : le discours a commencé, et il hache.', poste: 'Trop tard : pc-salle2 a répondu. Ils sont deux, maintenant.' }[id] : !s.k.includes(q.k) ? 'L’action est la bonne. Mais la ligne citée montre un effet, ou rassure : elle ne désigne ni la source ni la mesure qui justifie ce geste.' : !cel.ok(L, id) ? 'L’action et la preuve sont bonnes. Mais la couche ou le plan ne tiennent pas : le rapport sera contesté.' : 'Réglé à temps, et prouvé.' }); }
    L.cel.play = { k: cel.key(L), R }; ev(L, 'cel', {}); touch(L); }, fresh: L => !!L.cel.play && L.cel.play.k === cel.key(L), clean: L => cel.fresh(L) && L.cel.play.R.length === SIG.length && L.cel.play.R.every(r => r.ok) };

// ===================================================================== 13. état initial des missions, sauvegarde
const nftPoste = F('#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter;\n\t}\n}\n', 'root', 493);
X.setupPC = (L, m) => { const h = X.host(L, 'pc-salle2'); h.u = { ssh: ['active', 1], smbd: ['active', 1], x11vnc: ['active', 1], nftables: ['inactive', 0] }; h.fs['/etc/nftables.conf'] = clone(nftPoste); h.dirs = [HOME + '/preuves']; if (m) Object.assign(h.fs, m); };
X.pre = {
  arp: L => { L.arp.on = true; X.setupPC(L, { [HOME + '/salle2.pcap']: F(pcap('salle2')), [HOME + '/inventaire-mac.csv']: F(`adresse;mac;equipement;releve
10.10.80.1;${X.GWMAC};sw-cf01 (passerelle);26/03/2027
10.10.80.9;${HOSTS['imp-cf01'].mac};imp-cf01, adresse fixe;26/03/2027
10.10.80.52;${HOSTS['pc-salle2'].mac};pc-salle2;26/03/2027
10.10.80.55;${HOSTS['pc-salle5'].mac};pc-salle5;26/03/2027
10.10.80.90;${HOSTS['borne-accueil'].mac};borne-accueil;26/03/2027
`), [HOME + '/LISEZMOI.txt']: F(`Salle 2, mardi 13 avril. Le navigateur signale des certificats inconnus.
salle2.pcap       capture du poste, faite a 9 h 41 (ne pas la modifier)
inventaire-mac.csv  releve fait a la livraison
preuves/          ce que tu veux garder

Constat attendu : preuves/constat.csv, une ligne par reponse, sans espace
couche;<numero de la couche visee>
adresse-usurpee;<adresse IP>
mac-legitime;<adresse MAC>
mac-annoncee;<adresse MAC>
port;<port de sw-cf01>
premiere-preuve;<numero du premier paquet mensonger, tcpdump --number>

Empreinte de la capture : preuves/salle2.sha256, format de sha256sum.
`) }); },
  srv: L => X.setupSrv(L), perf: L => X.setupPerf(L),
  couloir: L => { X.setupPC(L, { [HOME + '/LISEZMOI.txt']: F(`pc-salle2 : poste du formateur. Ce que Marion demande pour lui
 - rien n'entre, sauf SSH depuis adm-01 (10.10.89.10) et ping depuis la supervision (10.20.0.45)
 - les reponses a ses propres connexions passent
 - la regle tient apres un redemarrage
 - l'ecran partage (x11vnc) et les dossiers partages (smbd) ne servent plus : arretes, et pas seulement caches
`) }); X.host(L, 'pc-visiteur').fs[HOME + '/LISEZMOI.txt'] = F(`Portable de test, branche dans le couloir (Gi1/0/22). Joue le visiteur.
Avant et apres : ping srv-cf01, nc -zv -w 3 srv-cf01 443, nc -zv -w 3 www.aurora-sport.fr 443
La camera du couloir porte son adresse MAC sur son etiquette : 00:40:8c:82:33:01
Pour l'imiter : sudo ip link set dev ens18 address 00:40:8c:82:33:01
`); X.host(L, 'srv-cf01').u = { ssh: ['active', 1], nginx: ['active', 1] }; },
  soir: L => { X.setupPerf(L); L.net.eth = { auto: true, speed: 1000, dup: 'full' }; L.net.wmem = 4194304; L.H['srv-video'].fs = baseFS('srv-video'); X.setupPC(L); X.host(L, 'srv-cf01').u = { ssh: ['active', 1], nginx: ['active', 1] }; const I = L.sw.run.ifs; for (const n of [21, 22, 23, 24]) I['Gi1/0/' + n].auth = { pc: 'auto', dot1x: 1, mab: 1, nr: 84 }; L.sw.run.svi[82].acl = 'CAMERAS'; I['Gi1/0/14'].shut = true; L.sw.start = clone(L.sw.run); L.sw.start.x = 1; },
};
X.banner = 'CRX';
X.base = base;
X.snapshot = L => { const o = {}; for (const k in L) if (!['R', 'spec', 'quiet'].includes(k)) o[k] = L[k]; o.ev = L.ev.slice(-250); return JSON.stringify(o); };
X.restoreInto = (L, snap) => { const o = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); Object.assign(L, o); L.R = {}; return L; };
})(typeof window !== 'undefined' ? window : globalThis);
