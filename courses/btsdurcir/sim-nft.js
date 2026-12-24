/* Uptime · Durcir et vérifier la conformité — pare-feu local : analyse, affichage et évaluation des règles nftables
   (repris du cours « btsparefeu »). X.fwOk dit si une demande venue du réseau passe. */
(function (G) {
'use strict';
const X = G.DUR; const { clone } = X._;
const isIP = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every(x => +x < 256);
const ip2n = s => s.split('.').reduce((a, x) => a * 256 + +x, 0);
const cidr = s => { const m = /^([\d.]+)(?:\/(\d+))?$/.exec(s); return !!m && isIP(m[1]) && +(m[2] || 32) <= 32; };
const inNet = (ip, s) => { const [n, b] = s.split('/'), k = 2 ** (32 - +(b == null ? 32 : b)); return Math.floor(ip2n(ip) / k) === Math.floor(ip2n(n) / k); };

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
    else if (t.t === 'iif' || t.t === 'iifname' || t.t === 'oif' || t.t === 'oifname') { i++; m.push(Object.assign({ k: t.t }, values(x => { if (x.p) bad(x); if (!x.q && !/^[\w*.-]+$/.test(x.t)) bad(x); if (t.t === 'iif' && !/^(lo|eth0)$/.test(x.t)) bad(x, 'Interface does not exist'); return x.t; }))); }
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
        if (x.k === 'ct') return any(s => s === f.state); if (x.k === 'iif' || x.k === 'iifname') return any(s => s === f.iif); if (x.k === 'oif' || x.k === 'oifname') return any(s => s === 'eth0');
        if (x.k === 'saddr' || x.k === 'daddr') { const ip = x.k === 'saddr' ? f.src : f.dst; return any(s => /-/.test(s) ? ip2n(ip) >= ip2n(s.split('-')[0]) && ip2n(ip) <= ip2n(s.split('-')[1]) : inNet(ip, s)); }
        if (x.k === 'l4') return any(s => s === f.proto); if (x.k === 'dport') return x.pr === f.proto && any(s => rg(+f.dport, s)); if (x.k === 'sport') return x.pr === f.proto && any(s => rg(+f.sport, s)); if (x.k === 'icmp') return !x.v6 && f.proto === 'icmp' && any(s => s === 'echo-request' || s === '8'); return false; });
      if (!ok) continue; if (r.log != null) logs.push(r.log); if (r.v) { v = r.v; break; }
    }
    if (!v || v === 'return') v = c.policy; if (v !== 'accept') return { v, logs };
    if (logs.length) return { v, logs };
  }
  return { v: 'accept', logs: [] };
};

// une nouvelle connexion TCP vers cette machine est-elle acceptée par son pare-feu local ?
X.fwOk = (H, port, src = '10.20.30.51') => X.nftEval(H.nft || [], 'input', { iif: 'eth0', src, dst: H.ip, proto: 'tcp', dport: port, state: 'new' }).v === 'accept';
X.fwStrict = H => (H.nft || []).some(t => t.chains.some(c => c.hook === 'input' && c.policy === 'drop')) && !X.fwOk(H, 9999);
})(typeof window !== 'undefined' ? window : globalThis);
