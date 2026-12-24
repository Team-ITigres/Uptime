/* Uptime · Répondre à un incident (BTS SIO SISR) — simulateur, partie 6 : la sonde.
   Un vrai petit moteur de règles : il lit la syntaxe de Suricata 7, suit les connexions, applique seuils et exceptions, et juge les
   trames de sim-captures.js. Autour : suricata, suricata-update, suricatasc, tcpdump et jq. */
(function (G) {
'use strict';
const X = G.BRE, T = X.trames;
const { C, KINDS, PK, MB, SBIN, BIN, basename, can, dirname, fmt, fsz, hash, installBins, isRoot, kids, loc, lpad, mkProc, node, norm, openWriter, opts, p2, pad, pkg, readFile, real, svcOf } = X._;
const { ev, inNet, ip4, cidr, resolve, joint, svcOn, doc, UNIT, PF, jlog } = X;
const us = t => String(Math.round((t % 1) * 1e6)).padStart(6, '0');
const V = '7.0.10', VLONG = `Suricata version ${V} RELEASE`;

// ===================================================================== lire une règle
const CLASSES = X.CLASSES = { 'attempted-recon': ['Attempted Information Leak', 2], 'web-application-attack': ['Web Application Attack', 1], 'trojan-activity': ['A Network Trojan was detected', 1], 'command-and-control': ['Malware Command and Control Activity Detected', 1], 'domain-c2': ['Domain Observed Used for C2 Detected', 1], 'policy-violation': ['Potential Corporate Privacy Violation', 1], 'misc-activity': ['Misc activity', 3], 'bad-unknown': ['Potentially Bad Traffic', 2], 'attempted-admin': ['Attempted Administrator Privilege Gain', 1], 'attempted-user': ['Attempted User Privilege Gain', 1], 'not-suspicious': ['Not Suspicious Traffic', 3], 'network-scan': ['Detection of a Network Scan', 3], 'protocol-command-decode': ['Generic Protocol Command Decode', 3], 'unsuccessful-user': ['Unsuccessful User Privilege Gain', 1] };
const PROTOS = ['tcp', 'udp', 'icmp', 'ip', 'http', 'dns', 'tls', 'ssh'];
const BUFFERS = { 'http.uri': 'uri', http_uri: 'uri', 'http.method': 'method', http_method: 'method', 'http.host': 'host', http_host: 'host', 'http.user_agent': 'ua', http_user_agent: 'ua', 'http.header': 'head', 'http.request_body': 'post', http_client_body: 'post', 'http.stat_code': 'code', http_stat_code: 'code', 'http.response_body': 'body', 'file.data': 'body', 'dns.query': 'q', dns_query: 'q', 'tls.sni': 'sni', tls_sni: 'sni', 'ssh.proto': 'ssh', 'ssh.software': 'sshsoft', 'pkt_data': null };
const AVECVAL = ['msg', 'content', 'pcre', 'flow', 'flags', 'threshold', 'detection_filter', 'classtype', 'sid', 'rev', 'gid', 'reference', 'metadata', 'priority', 'dsize', 'bsize', 'urilen', 'itype', 'icode', 'depth', 'offset', 'distance', 'within', 'window', 'ack', 'seq', 'ttl', 'fragbits', 'target', 'flowbits', 'isdataat'];
const SANSVAL = ['nocase', 'fast_pattern', 'startswith', 'endswith', 'rawbytes', 'noalert', 'to_lowercase', 'dotprefix'];
function couper(s) { const o = []; let c = '', q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === '\\') { c += ch + (s[i + 1] || ''); i++; continue; } if (ch === '"') q = !q; if (ch === ';' && !q) { o.push(c.trim()); c = ''; continue; } c += ch; } return { o, reste: c.trim() }; }
const octetsDe = v => { let o = '', i = 0; while (i < v.length) { if (v[i] === '|') { const e = v.indexOf('|', i + 1); if (e < 0) return null; for (const h of v.slice(i + 1, e).trim().split(/\s+/)) { if (!/^[0-9a-f]{2}$/i.test(h)) return null; o += String.fromCharCode(parseInt(h, 16)); } i = e + 1; } else if (v[i] === '\\') { o += v[i + 1]; i += 2; } else o += v[i++]; } return o; };
function lireRegle(txt) {
  const bad = m => ({ err: m, txt }); const m = /^(\S+)\s+(\S+)\s+(\[[^\]]*\]|\S+)\s+(\[[^\]]*\]|\S+)\s+(\S+)\s+(\[[^\]]*\]|\S+)\s+(\[[^\]]*\]|\S+)\s*([^]*)$/.exec(txt.trim());
  if (!m) return bad('detect-parse: signature header is incomplete: expected "action proto src sport -> dst dport (options)"'); const [, act, pr, src, sp, dir, dst, dp, corps] = m;
  if (!['alert', 'drop', 'reject', 'pass'].includes(act)) return bad(`detect-parse: An invalid action "${act}" was given`); if (!PROTOS.includes(pr)) return bad(`detect-parse: protocol "${pr}" cannot be used in a signature.  Either detection for this protocol is not yet supported OR detection has been disabled for protocol through the yaml option app-layer.protocols.${pr}.detection-enabled`);
  if (dir !== '->' && dir !== '<>') return bad(`detect-parse: "${dir}" is not a valid direction modifier, "->" and "<>" are supported.`); if (corps[0] !== '(') return bad('detect-parse: no rule options.'); const k = corps.trimEnd(); if (!k.endsWith(')')) return bad('detect-parse: no closing parenthesis found at the end of the signature');
  const { o, reste } = couper(k.slice(1, -1)); if (reste) return bad('detect-parse: no terminating ";" found'); const R = { act, pr, src, sp, dir, dst, dp, txt: txt.trim(), msg: '', sid: null, rev: 0, cls: null, pri: 3, items: [] }; let buf = null, last = null;
  for (const x of o) {
    const i = x.indexOf(':'), key = (i < 0 ? x : x.slice(0, i)).trim(), v = i < 0 ? null : x.slice(i + 1).trim(); if (!key) continue;
    if (key in BUFFERS) { buf = BUFFERS[key]; last = null; R.items.push({ k: 'buf', b: buf }); continue; } if (!AVECVAL.includes(key) && !SANSVAL.includes(key)) return bad(`detect-parse: unknown rule keyword '${key}'.`);
    if (AVECVAL.includes(key) && (v == null || v === '')) return bad(`detect-parse: invalid formatting or malformed option to ${key} keyword: '${x}'`);
    if (key === 'msg' || key === 'content' || key === 'pcre') { const g = /^(!?)\s*"([^]*)"$/.exec(v); if (!g) return bad(`detect-parse: invalid formatting to '${key}' keyword: value must be double quoted '${v}'`); if (key === 'msg') { R.msg = g[2].replace(/\\(.)/g, '$1'); continue; } if (key === 'pcre') { const p = /^\/([^]*)\/([a-zA-Z]*)$/.exec(g[2]); let re; try { re = new RegExp(p[1], /i/.test(p[2]) ? 'i' : ''); } catch (e) { return bad(`detect-pcre: parse error, "${v}"`); } R.items.push({ k: 'pcre', re, neg: !!g[1], b: buf }); continue; } const c = octetsDe(g[2]); if (c == null || !c) return bad(`detect-content: Invalid hex code in content - ${g[2]}. Invalidating signature.`); last = { k: 'content', c, neg: !!g[1], b: buf }; R.items.push(last); continue; }
    if (['nocase', 'startswith', 'endswith', 'depth', 'offset', 'distance', 'within'].includes(key)) { if (!last) return bad(`detect-${key}: ${key} needs preceding content, uricontent option, http_client_body, http_server_body, http_header option, http_raw_header option, http_method option, http_cookie, http_raw_uri, http_stat_msg, http_stat_code, http_user_agent or file_data/dce_stub_data sticky buffer options`); last[key] = v == null ? true : +v; continue; }
    if (key === 'sid') { if (!/^\d+$/.test(v)) return bad(`detect-sid: "${v}" is not a valid sid`); R.sid = +v; continue; } if (key === 'rev') { R.rev = +v; continue; } if (key === 'gid') continue; if (key === 'priority') { R.pri = +v; continue; } if (key === 'classtype') { const c = CLASSES[v]; if (!c) R.warn = `detect-classtype: unknown classtype: "${v}", using default priority 3`; else { R.cls = c[0]; R.pri = c[1]; } continue; }
    if (key === 'threshold' || key === 'detection_filter') { const h = {}; for (const y of v.split(',')) { const w = y.trim().split(/\s+/); h[w[0]] = w[1]; } if (!/^by_(src|dst|rule|both)$/.test(h.track || '') || !(+h.count > 0) || !(+h.seconds > 0) || (key === 'threshold' && !/^(limit|threshold|both)$/.test(h.type || ''))) return bad(`detect-${key === 'threshold' ? 'threshold' : 'detection-filter'}: invalid ${key} option "${v}"`); R.thr = { type: key === 'threshold' ? h.type : 'filtre', track: h.track, count: +h.count, seconds: +h.seconds }; continue; }
    if (key === 'flow') { const w = v.split(',').map(y => y.trim()); const inc = w.find(y => !['established', 'not_established', 'stateless', 'to_server', 'from_client', 'to_client', 'from_server', 'only_stream', 'no_stream'].includes(y)); if (inc) return bad(`detect-flow: invalid flow option "${inc}"`); R.items.push({ k: 'flow', w }); continue; }
    if (key === 'flags') { const f = v.split(',')[0]; if (!/^[!*+]?[FSRPAU]+$/i.test(f)) return bad(`detect-tcp-flags: invalid flag value "${v}"`); R.items.push({ k: 'flags', f: f.toUpperCase() }); continue; }
    if (['dsize', 'bsize', 'urilen', 'itype', 'icode', 'window', 'ttl', 'ack', 'seq'].includes(key)) { if (!/^(<|>|!)?\s*\d+(<>\d+)?$/.test(v)) return bad(`detect-${key}: invalid ${key} value "${v}"`); R.items.push({ k: key, v: v.replace(/\s/g, ''), b: buf }); }
  }
  if (R.sid == null) return bad('detect-parse: Signature missing required value "sid".'); return R;
}
X.lireRegle = lireRegle;
// un fichier de règles entier : { regles, fautes: [{ err, ln, txt }] }
X.lireRegles = (txt, f, dup = new Set()) => { const o = { regles: [], fautes: [] }; String(txt || '').split('\n').forEach((l, i) => { const s = l.trim(); if (!s || s[0] === '#') return; const r = lireRegle(s); if (!r.err && dup.has(r.sid)) r.err = `detect-parse: Duplicate signature "${s}"`; if (r.err) o.fautes.push({ err: r.err, ln: i + 1, txt: s, f }); else { dup.add(r.sid); r.f = f; r.ln = i + 1; o.regles.push(r); } }); return o; };

// ===================================================================== adresses et ports d'une règle
const listeDe = s => { const o = []; let p = 0, c = ''; for (const ch of s) { if (ch === '[') p++; if (ch === ']') p--; if (ch === ',' && !p) { o.push(c.trim()); c = ''; } else c += ch; } if (c.trim()) o.push(c.trim()); return o; };
function adrOk(s, ip, vars, prof = 0) {
  s = String(s).trim(); if (prof > 8) return false; if (s === 'any') return true; if (s[0] === '!') return !adrOk(s.slice(1), ip, vars, prof + 1); if (s[0] === '$') { const v = vars[s.slice(1)]; return v != null && adrOk(v, ip, vars, prof + 1); }
  if (s[0] === '[') { const L = listeDe(s.slice(1, -1)), pos = L.filter(x => x[0] !== '!'), neg = L.filter(x => x[0] === '!'); return (!pos.length || pos.some(x => adrOk(x, ip, vars, prof + 1))) && neg.every(x => adrOk(x, ip, vars, prof + 1)); } if (s.includes('/')) { const c = cidr(s); return !!c && inNet(ip, c.n, c.l); } return s === ip; }
function portOk(s, p, vars) { s = String(s).trim(); if (s === 'any') return true; if (s[0] === '!') return !portOk(s.slice(1), p, vars); if (s[0] === '$') return vars[s.slice(1)] != null && portOk(vars[s.slice(1)], p, vars); if (s[0] === '[') return listeDe(s.slice(1, -1)).some(x => portOk(x, p, vars)); const m = /^(\d*):(\d*)$/.exec(s); if (m) return p >= +(m[1] || 0) && p <= +(m[2] || 65535); return +s === p; }
// première variable inconnue, ou première adresse fausse
function adrFaute(s, vars, prof = 0) { s = String(s).trim(); if (prof > 8 || s === 'any') return null; if (s[0] === '!') return adrFaute(s.slice(1), vars, prof + 1); if (s[0] === '$') { const n = s.slice(1); return vars[n] == null ? `rule-vars: Variable "${n}" is not defined in configuration file` : adrFaute(vars[n], vars, prof + 1); } if (s[0] === '[') { if (!s.endsWith(']')) return `detect-engine-address: not every address block was properly closed in "${s}", 1 missing closing brackets (]).`; for (const x of listeDe(s.slice(1, -1))) { const e = adrFaute(x, vars, prof + 1); if (e) return e; } return null; } return (s.includes('/') ? cidr(s) : ip4(s) != null) ? null : `detect-engine-address: failed to parse address "${s}"`; }

// ===================================================================== juger des trames (déjà décodées par T.analyser)
const chaine = (o, a, b) => { let s = ''; for (let i = a; i < b; i++) s += String.fromCharCode(o[i]); return s; };
function vues(t) { // tampons d'une trame, préparés une seule fois
  if (t.vu) return t.vu; const f = t.champs, tr = t.couches.find(c => c.id === 'tcp' || c.id === 'udp'), ic = t.couches.find(c => c.id === 'icmp'), fin = t.couches[t.couches.length - 1]; const a = tr ? tr.off + tr.len : ic ? ic.off + 8 : 0, z = f.ip ? 14 + f['ip.len'][0] : 0; const pl = f.ip ? chaine(t.o, a, Math.max(a, z)) : '', v = { pl, http: !!f.http, dns: !!f.dns, tls: !!f.tls, ssh0: !!f.ssh }; const g = k => (f[k] ? String(f[k][0]) : null);
  if (f.http) { const rq = !!f['http.request']; let u = g('http.request.uri'); if (u != null) try { u = decodeURIComponent(u); } catch (e) { /* adresse mal codée : on la garde telle quelle */ } v.uri = u; v.method = g('http.request.method'); v.host = g('http.host'); v.ua = g('http.user_agent'); v.code = g('http.response.code'); v.head = pl.split('\r\n\r\n')[0]; const c = pl.split('\r\n\r\n').slice(1).join('\r\n\r\n'); if (rq) v.post = c; else v.body = c; }
  if (f.dns) { v.qr = f['dns.flags.response'][0]; if (!v.qr) v.q = g('dns.qry.name'); } if (f.tls) v.sni = g('tls.handshake.extensions_server_name'); if (f['ssh.protocol']) { v.ssh = g('ssh.protocol'); v.sshsoft = v.ssh.replace(/^SSH-2\.0-/, ''); } v.lgPl = pl.length; void fin; return (t.vu = v);
}
const cmpN = (s, n) => { const m = /^(<|>|!)?(\d+)(?:<>(\d+))?$/.exec(s); if (!m) return false; if (m[3]) return n > +m[2] && n < +m[3]; return m[1] === '<' ? n < +m[2] : m[1] === '>' ? n > +m[2] : m[1] === '!' ? n !== +m[2] : n === +m[2]; };
function contenuOk(R, v) { // contenus et tampons, dans l'ordre d'écriture
  let b = null, fin = 0; for (const it of R.items) {
    if (it.k === 'buf') { b = it.b; fin = 0; continue; } if (it.k !== 'content' && it.k !== 'pcre' && it.k !== 'bsize' && it.k !== 'urilen') continue; const s0 = it.k === 'urilen' ? v.uri : b ? v[b] : v.pl; if (s0 == null) return false;
    if (it.k === 'bsize' || it.k === 'urilen') { if (!cmpN(it.v, s0.length)) return false; continue; } if (it.k === 'pcre') { if (it.re.test(s0) === it.neg) return false; continue; }
    const s = it.nocase ? s0.toLowerCase() : s0, c = it.nocase ? it.c.toLowerCase() : it.c, rel = it.distance != null || it.within != null; let from = rel ? fin + (it.distance || 0) : it.offset || 0, to = rel ? (it.within != null ? fin + (it.distance || 0) + it.within : s.length) : it.depth != null ? (it.offset || 0) + it.depth : s.length; if (it.startswith) { from = 0; to = c.length; } let i = s.indexOf(c, Math.max(0, from)); if (it.endswith && i >= 0) i = s.endsWith(c) && s.length - c.length >= from ? s.length - c.length : -1; const ok = i >= 0 && i + c.length <= to; if (ok === it.neg) return false; if (ok) fin = i + c.length; } return true; }
const DRAP = { F: 1, S: 2, R: 4, P: 8, A: 16, U: 32 };
// cfg = { vars, exc: [suppress/threshold], ips } ; renvoie { alertes, jetees: Set(n° de trame) }
X.juger = (regles, trames, cfg) => {
  const vars = cfg.vars || {}, flux = {}, cpt = {}, alertes = [], jetees = new Set(), morts = new Set();
  for (const t of trames) {
    const f = t.champs; if (!f.ip) continue; const s = f['ip.src'][0], d = f['ip.dst'][0], v = vues(t), pr = f.tcp ? 'tcp' : f.udp ? 'udp' : f.icmp ? 'icmp' : 'ip', sp = f[pr + '.srcport'] ? f[pr + '.srcport'][0] : 0, dp = f[pr + '.dstport'] ? f[pr + '.dstport'][0] : 0, id = [s + ':' + sp, d + ':' + dp].sort().join('|') + pr; const fl = f['tcp.flags'] ? f['tcp.flags'][0] : 0;
    let F = flux[id]; if (!F || (pr === 'tcp' && (fl & 18) === 2 && F.fini)) F = flux[id] = { cl: s + ':' + sp, e: 0 }; if (pr === 'tcp') { if ((fl & 18) === 2) { F.cl = s + ':' + sp; F.e = 1; } else if ((fl & 18) === 18) F.e = 2; else if (F.e === 2 && fl & 16) F.e = 3; if (fl & 5) F.fini = true; } else F.e = 3; const versSrv = F.cl === s + ':' + sp;
    if (cfg.passe && !cfg.passe(t, F)) continue; if (morts.has(id)) { jetees.add(t.n); continue; }
    for (const R of regles) {
      if (R.pr === 'tcp' || R.pr === 'udp' || R.pr === 'icmp') { if (pr !== R.pr) continue; } else if (R.pr === 'http' ? !v.http : R.pr === 'dns' ? !v.dns : R.pr === 'tls' ? !v.tls : R.pr === 'ssh' ? !v.ssh0 : false) continue;
      const sens = (a, ap, b, bp) => adrOk(R.src, a, vars) && portOk(R.sp, ap, vars) && adrOk(R.dst, b, vars) && portOk(R.dp, bp, vars); if (!(sens(s, sp, d, dp) || (R.dir === '<>' && sens(d, dp, s, sp)))) continue; let ok = true;
      for (const it of R.items) { if (it.k === 'flow') { for (const w of it.w) if ((w === 'established' && F.e < 3) || (w === 'not_established' && F.e >= 3) || (/^(to_server|from_client)$/.test(w) && !versSrv) || (/^(to_client|from_server)$/.test(w) && versSrv)) ok = false; } else if (it.k === 'flags') { if (pr !== 'tcp') ok = false; else { const m0 = [...it.f.replace(/^[!*+]/, '')].reduce((a, c) => a | DRAP[c], 0); if (it.f[0] === '+' ? (fl & m0) !== m0 : it.f[0] === '*' ? !(fl & m0) : it.f[0] === '!' ? !!(fl & m0) : fl !== m0) ok = false; } } else if (it.k === 'dsize') { if (!cmpN(it.v, v.lgPl)) ok = false; } else if (it.k === 'itype' || it.k === 'icode') { const x = f[it.k === 'itype' ? 'icmp.type' : 'icmp.code']; if (!x || !cmpN(it.v, x[0])) ok = false; } else if (it.k === 'window') { if (!f['tcp.window_size'] || !cmpN(it.v, f['tcp.window_size'][0])) ok = false; } else if (it.k === 'ttl') { if (!cmpN(it.v, f['ip.ttl'][0])) ok = false; } if (!ok) break; }
      if (!ok || !contenuOk(R, v)) continue; if (R.act === 'pass') break;
      const exc = (cfg.exc || []).filter(e => e.sid === R.sid), tait = exc.some(e => e.k === 'suppress' && (!e.track || adrOk(e.ip, e.track === 'by_src' ? s : d, vars))), H = exc.find(e => e.k === 'threshold') || R.thr; let crie = true;
      if (H) { const k = R.sid + (H.track === 'by_src' ? s : H.track === 'by_dst' ? d : H.track === 'by_both' ? s + d : ''); let c = cpt[k]; if (!c || t.t - c.t0 >= H.seconds) c = cpt[k] = { t0: t.t, n: 0 }; c.n++; crie = H.type === 'limit' ? c.n <= H.count : H.type === 'threshold' ? c.n % H.count === 0 : H.type === 'both' ? c.n === H.count : c.n > H.count; }
      const jette = cfg.ips && /^(drop|reject)$/.test(R.act) && crie; if (crie && !tait) alertes.push({ t: t.t, n: t.n, R, s, sp, d, dp, pr, v, jette }); if (jette) { jetees.add(t.n); morts.add(id); break; }
    } }
  return { alertes, jetees }; };

// ===================================================================== configuration : /etc/suricata/suricata.yaml et ses voisins
const YAML = '/etc/suricata/suricata.yaml', SEUILS = '/etc/suricata/threshold.config', LOCAL = X.LOCAL = '/etc/suricata/rules/local.rules', TELE = '/var/lib/suricata/rules/suricata.rules', LOGS = '/var/log/suricata';
const yamlTxt = `%YAML 1.1
---

# Suricata configuration file (extrait : les lignes utiles à ce cours)
suricata-version: "7.0"

##
## Step 1: Inform Suricata about your network
##

vars:
  # more specific is better for alert accuracy and performance
  address-groups:
    HOME_NET: "[192.168.0.0/16,10.0.0.0/8,172.16.0.0/12]"
    #HOME_NET: "any"

    EXTERNAL_NET: "!$HOME_NET"

    HTTP_SERVERS: "$HOME_NET"
    SMTP_SERVERS: "$HOME_NET"
    DNS_SERVERS: "$HOME_NET"

  port-groups:
    HTTP_PORTS: "80"
    SSH_PORTS: "22"

##
## Step 2: Select outputs to enable
##

default-log-dir: /var/log/suricata/

outputs:
  # a line based alerts log similar to Snort's fast.log
  - fast:
      enabled: yes
      filename: fast.log
      append: yes

  # Extensible Event Format (nicknamed EVE) event log in JSON format
  - eve-log:
      enabled: yes
      filetype: regular
      filename: eve.json
      types:
        - alert
        - http
        - dns
        - tls
        - ssh

##
## Step 3: Configure common capture settings
##

# Linux high speed capture support
af-packet:
  - interface: eth0
    cluster-id: 99
    cluster-type: cluster_flow
    defrag: yes

##
## Configure Suricata to load Suricata-Update managed rules.
##

default-rule-path: /var/lib/suricata/rules

rule-files:
  - suricata.rules

classification-file: /etc/suricata/classification.config
reference-config-file: /etc/suricata/reference.config
threshold-file: /etc/suricata/threshold.config
`;
X.YAMLDEB = yamlTxt;
X.yamlAurora = (o = {}) => yamlTxt.replace('"[192.168.0.0/16,10.0.0.0/8,172.16.0.0/12]"', '"[10.20.0.0/16,172.16.10.0/24]"').replace('interface: eth0', 'interface: ens19').replace('  - suricata.rules\n', '  - suricata.rules\n' + (o.local === false ? '' : '  - ' + LOCAL + '\n'));
const seuilTxt = `# Thresholding:
#
# This feature is used to reduce the number of logged alerts for noisy rules.
#
# The syntax is the following:
#
# threshold gen_id <gen_id>, sig_id <sig_id>, type <limit|threshold|both>, \\
#   track <by_src|by_dst|by_rule|by_both>, count <n>, seconds <t>
#
# suppress gen_id <gid>, sig_id <sid>
# suppress gen_id <gid>, sig_id <sid>, track <by_src|by_dst|by_either>, ip <ip|subnet>
`;
function lireYaml(H, f) {
  const n = node(H, f); if (!n || n.t !== 'f') return { err: `suricata: failed to open file: ${f}: No such file or directory` }; const L = (n.c || '').split('\n'), c = { vars: {}, iface: null, files: [], dir: '/var/lib/suricata/rules', thr: null }; const tab = L.findIndex(l => /^\s*\t/.test(l) && !/^\s*#/.test(l)); if (tab >= 0) return { err: `conf-yaml-loader: Failed to parse configuration file at line ${tab + 1}: found character that cannot start any token` }; let bloc = '';
  for (let i = 0; i < L.length; i++) { const l = L[i].replace(/(^|\s)#.*$/, '').trimEnd(); if (!l.trim() || /^(%|---)/.test(l)) continue; const ind = l.length - l.trimStart().length; if (!ind) { const m = /^([\w-]+):\s*(.*)$/.exec(l); if (!m && !l.startsWith('- ')) return { err: `conf-yaml-loader: Failed to parse configuration file at line ${i + 2}: could not find expected ':'` }; if (m) { bloc = m[1]; if (bloc === 'default-rule-path') c.dir = m[2].replace(/"/g, ''); if (bloc === 'threshold-file') c.thr = m[2].replace(/"/g, ''); continue; } }
    if (bloc === 'vars') { const m = /^\s+([A-Z_]+):\s*(.+)$/.exec(l); if (m) { const v = m[2].trim(); if ((v[0] === '"') !== (v.length > 1 && v.endsWith('"'))) return { err: `conf-yaml-loader: Failed to parse configuration file at line ${i + 1}: found unexpected end of stream` }; c.vars[m[1]] = v.replace(/^"|"$/g, '').replace(/\s/g, ''); } else if (/^\s+[A-Z_]+\s*[^:]*$/.test(l)) return { err: `conf-yaml-loader: Failed to parse configuration file at line ${i + 2}: could not find expected ':'` }; }
    if (bloc === 'af-packet') { const m = /^\s*-\s*interface:\s*(\S+)/.exec(l); if (m && !c.iface) c.iface = m[1].replace(/"/g, ''); } if (bloc === 'rule-files') { const m = /^\s*-\s*(\S+)$/.exec(l); if (m) c.files.push(m[1].replace(/"/g, '')); else return { err: `conf-yaml-loader: Failed to parse configuration file at line ${i + 1}: did not find expected '-' indicator` }; } }
  for (const k in c.vars) if (!/PORTS$/.test(k)) { const e = adrFaute(c.vars[k], c.vars); if (e) return { err: `${e}\nError: detect-engine-address: failed to parse address var "${k}" with value "${c.vars[k]}". Please check its syntax` }; } return c;
}
function lireSeuils(txt) { const o = [], bad = []; String(txt || '').split('\n').forEach((l, i) => { const s = l.replace(/#.*/, '').trim(); if (!s) return; const k = /^(suppress|threshold|rate_filter)\s+/.exec(s), h = {}; if (k) for (const y of s.slice(k[0].length).split(',')) { const w = y.trim().split(/\s+/); h[w[0]] = w.slice(1).join(' '); } const sid = +h.sig_id; if (!k || h.gen_id == null || h.sig_id == null || !Number.isInteger(sid) || (k[1] === 'suppress' && h.track && (!/^by_(src|dst|either)$/.test(h.track) || !h.ip || adrFaute(h.ip, {}))) || (k[1] === 'threshold' && !(/^(limit|threshold|both)$/.test(h.type) && +h.count && +h.seconds && h.track))) { bad.push([i + 1, s]); return; } o.push({ k: k[1], sid, track: h.track, ip: h.ip, type: h.type, count: +h.count, seconds: +h.seconds }); }); return { o, bad }; }
const memo = {}; const compile = (txt, f) => { const k = hash(f + txt) + ':' + txt.length; return memo[k] || (memo[k] = X.lireRegles(txt, f)); };
// tout ce que Suricata charge : { cfg, regles, fautes, manque, exc } ou { err }
function charger(H, conf, o = {}) {
  const cfg = lireYaml(H, conf || YAML); if (cfg.err) return cfg; const fl = o.S ? [o.S] : [...cfg.files.map(f => (f[0] === '/' ? f : cfg.dir + '/' + f)), ...(o.s ? [o.s] : [])], out = { cfg, regles: [], fautes: [], manque: [], n: 0, exc: [], excBad: [], textes: [] }; const dup = new Set();
  for (const f of fl) { const n = node(H, f); if (!n || n.t !== 'f') { out.manque.push(f); continue; } out.n++; const r = compile(n.c || '', f); out.textes.push([f, n.c || '']); for (const x of r.fautes) out.fautes.push(x); for (const x of r.regles) { if (dup.has(x.sid)) { out.fautes.push({ err: `detect-parse: Duplicate signature "${x.txt}"`, ln: x.ln, txt: x.txt, f }); continue; } const e = adrFaute(x.src, cfg.vars) || adrFaute(x.dst, cfg.vars); if (e) { out.fautes.push({ err: e, ln: x.ln, txt: x.txt, f }); continue; } dup.add(x.sid); out.regles.push(x); } }
  if (cfg.thr) { const n = node(H, cfg.thr), s = lireSeuils(n ? n.c : ''); out.exc = s.o; out.excBad = s.bad; } return out; }
X.suriCharger = charger; X.lireYaml = lireYaml; X.lireSeuils = lireSeuils;
const dire = (r, vb) => { const o = [], I = m => { if (vb) o.push('Info: ' + m); }; I('cpu: CPUs/cores online: 2'); if (r.err) { o.push('Error: ' + r.err); return o; } I('suricata: Setting engine mode to IDS mode by default'); I('logopenfile: fast output device (regular) initialized: fast.log'); I('logopenfile: eve-log output device (regular) initialized: eve.json');
  for (const f of r.manque) o.push(`Warning: detect: No rule files match the pattern ${f}`); for (const x of r.fautes) o.push('Error: ' + x.err, `Error: detect: error parsing signature "${x.txt}" from file ${x.f} at line ${x.ln}`); for (const x of r.regles) if (x.warn) o.push('Warning: ' + x.warn); if (!r.regles.length) o.push(`Warning: detect: ${r.cfg.files.length} rule files specified, but no rules were loaded!`); else I(`detect: ${r.n} rule files processed. ${r.regles.length} rules successfully loaded, ${r.fautes.length} rules failed, 0`);
  for (const [n, s] of r.excBad) o.push(`Error: threshold-config: pcre_match parse error, line ${n}: "${s}"`); I(`threshold-config: Threshold config parsed: ${r.exc.length} rule(s) found`); return o; };

// ===================================================================== écrire les alertes : fast.log et eve.json
const EPO = (t0, t) => t0 + t * 1000;
const fastDate = (t0, t) => { const x = loc(EPO(t0, t)); return `${p2(x.getUTCMonth() + 1)}/${p2(x.getUTCDate())}/${x.getUTCFullYear()}-${fmt.hms(EPO(t0, t))}.${us(t0 / 1000 + t)}`; };
const isoT = (t0, t) => `${fmt.iso(EPO(t0, t))}T${fmt.hms(EPO(t0, t))}.${us(t0 / 1000 + t)}+0100`;
X.fastLigne = (t0, a) => `${fastDate(t0, a.t)}  ${a.jette ? '[Drop] ' : ''}[**] [1:${a.R.sid}:${a.R.rev}] ${a.R.msg || '(null)'} [**] [Classification: ${a.R.cls || '(null)'}] [Priority: ${a.R.pri}] {${a.pr.toUpperCase()}} ${a.s}:${a.pr === 'icmp' ? 8 : a.sp} -> ${a.d}:${a.pr === 'icmp' ? 0 : a.dp}`;
const fluxId = a => 1e15 + hash([a.s, a.sp, a.d, a.dp].sort().join()) * 99991;
X.eveLigne = (t0, a, ifc = 'ens19') => { const o = { timestamp: isoT(t0, a.t), flow_id: fluxId(a), in_iface: ifc, event_type: 'alert', src_ip: a.s, src_port: a.sp, dest_ip: a.d, dest_port: a.dp, proto: a.pr.toUpperCase(), alert: { action: a.jette ? 'blocked' : 'allowed', gid: 1, signature_id: a.R.sid, rev: a.R.rev, signature: a.R.msg, category: a.R.cls || '', severity: a.R.pri } }; if (a.pr === 'icmp') { delete o.src_port; delete o.dest_port; } if (a.v.http) { o.app_proto = 'http'; o.http = Object.assign({}, a.v.host ? { hostname: a.v.host } : {}, a.v.uri ? { url: a.v.uri, http_method: a.v.method, http_user_agent: a.v.ua } : {}, a.v.code ? { status: +a.v.code } : {}); } else if (a.v.dns) { o.app_proto = 'dns'; o.dns = { query: [{ type: 'query', rrname: a.v.q }] }; } else if (a.v.sni) { o.app_proto = 'tls'; o.tls = { sni: a.v.sni }; } return JSON.stringify(o); };
// événements de protocole, sans alerte : la matière première de l'analyse de comportement
const eveProto = (t0, t, ifc) => { const f = t.champs, v = vues(t); let x = null; if (v.dns && !v.qr) x = ['dns', { dns: { type: 'query', rrname: v.q, rrtype: 'A' } }]; else if (v.http && v.uri != null) x = ['http', { http: { hostname: v.host, url: v.uri, http_user_agent: v.ua, http_method: v.method } }]; else if (v.sni) x = ['tls', { tls: { sni: v.sni } }]; if (!x) return null; const pr = f.tcp ? 'tcp' : 'udp'; return JSON.stringify(Object.assign({ timestamp: isoT(t0, t.t), event_type: x[0], src_ip: f['ip.src'][0], src_port: f[pr + '.srcport'][0], dest_ip: f['ip.dst'][0], dest_port: f[pr + '.dstport'][0], proto: pr.toUpperCase(), in_iface: ifc }, x[1])); };
const ajouter = (H, f, L, max) => { if (!L.length) return; const n = H.fs[f] || (H.fs[f] = { t: 'f', m: 0o640, u: 0, g: 4, c: '', mt: 0 }); let l = (n.c + L.join('\n') + '\n').split('\n'); if (l.length > max + 1) l = l.slice(-(max + 1)); n.c = l.join('\n'); };
function ecrire(L, H, dir, t0, res, trames, o = {}) { ajouter(H, dir + '/fast.log', res.alertes.map(a => X.fastLigne(t0, a)), 240); const E = []; for (const a of res.alertes) E.push([a.t, X.eveLigne(t0, a, o.ifc)]); if (o.proto !== false) for (const t of trames) { const l = eveProto(t0, t, o.ifc || 'ens19'); if (l) E.push([t.t, l]); } E.sort((x, y) => x[0] - y[0]); ajouter(H, dir + '/eve.json', E.map(x => x[1]), 150); for (const f of ['fast.log', 'eve.json']) if (H.fs[dir + '/' + f]) H.fs[dir + '/' + f].mt = L.now; else H.fs[dir + '/' + f] = { t: 'f', m: 0o644, u: 0, g: 0, c: '', mt: L.now }; }
X.suriEcrire = ecrire;

// ===================================================================== les règles publiques (extrait d'Emerging Threats Open, jeu de règles libre)
const ET = X.ET = `alert ip any any -> any any (msg:"GPL ATTACK_RESPONSE id check returned root"; content:"uid=0|28|root|29|"; classtype:bad-unknown; sid:2100498; rev:7;)
alert tcp $EXTERNAL_NET any -> $HOME_NET 22 (msg:"ET SCAN Potential SSH Scan"; flow:to_server; flags:S,12; threshold: type both, track by_src, count 5, seconds 120; classtype:attempted-recon; sid:2001219; rev:20;)
alert tcp $HOME_NET any -> $EXTERNAL_NET 22 (msg:"ET SCAN Potential SSH Scan OUTBOUND"; flow:to_server; flags:S,12; threshold: type threshold, track by_src, count 5, seconds 120; classtype:attempted-recon; sid:2003068; rev:7;)
alert tcp $EXTERNAL_NET any -> $HOME_NET any (msg:"ET SCAN NMAP -sS window 1024"; dsize:0; flags:S,12; window:1024; threshold: type both, track by_dst, count 1, seconds 60; classtype:attempted-recon; sid:2009582; rev:3;)
alert tcp $EXTERNAL_NET any -> $HOME_NET 3306 (msg:"ET SCAN Suspicious inbound to mySQL port 3306"; flow:to_server; flags:S; threshold: type limit, count 5, seconds 60, track by_src; classtype:bad-unknown; sid:2010937; rev:3;)
alert http $EXTERNAL_NET any -> $HTTP_SERVERS any (msg:"ET WEB_SERVER Possible SQL Injection Attempt UNION SELECT"; flow:established,to_server; http.uri; content:"UNION"; nocase; content:"SELECT"; nocase; distance:0; classtype:web-application-attack; sid:2006446; rev:14;)
alert http $HOME_NET any -> $EXTERNAL_NET any (msg:"ET INFO GNU/Linux APT User-Agent Outbound likely related to package management"; flow:established,to_server; http.user_agent; content:"APT-HTTP|2f|"; classtype:not-suspicious; sid:2013504; rev:6;)
alert http $HOME_NET any -> $EXTERNAL_NET any (msg:"ET INFO curl User-Agent Outbound"; flow:established,to_server; http.user_agent; content:"curl/"; nocase; startswith; classtype:attempted-recon; sid:2013028; rev:7;)
`;
const majDate = L => { const x = loc(L.now); return `${x.getUTCDate()}/${x.getUTCMonth() + 1}/${x.getUTCFullYear()} -- ${fmt.hms(L.now)}`; };
C['suricata-update'] = (c, a) => {
  const L = c.L, H = c.H, i = m => c.out(`${majDate(L)} - <Info> -- ${m}\n`); if (a[0] && a[0] !== 'update' && a[0][0] !== '-') { if (a[0] === 'list-sources') { c.out('Name: et/open\n  Vendor: Proofpoint\n  Summary: Emerging Threats Open Ruleset\n  License: MIT\nName: oisf/trafficid\n  Vendor: OISF\n  Summary: Suricata Traffic ID ruleset\n  License: MIT\n'); return 0; } c.err(`(simulation) suricata-update ${a[0]} n'est pas reproduit. Sans argument, la commande télécharge les règles publiques.\n`); return 1; }
  i('Using data-directory /var/lib/suricata.'); if (!isRoot(c)) { c.err(`${majDate(L)} - <Error> -- Cannot create directory: Permission denied\n`); return 1; } i(`Using Suricata configuration ${YAML}`); i('Using /usr/share/suricata/rules for Suricata provided rules.'); i(`Found Suricata version ${V} at /usr/bin/suricata.`); i(`Loading ${YAML}`); i('No sources configured, will use Emerging Threats Open'); i(`Fetching https://rules.emergingthreats.net/open/suricata-${V}/emerging.rules.tar.gz.`); L.now += 9000;
  const n = ET.trim().split('\n').length, neuf = !H.fs[TELE]; c.out(' 100% - 4977263/4977263               \n'); i('Done.'); i(`Loaded ${n} rules.`); H.fs[TELE] = { t: 'f', m: 0o644, u: 0, g: 0, c: ET, mt: L.now }; i(`Writing rules to ${TELE}: total: ${n}; enabled: ${n}; added: ${neuf ? n : 0}; removed 0; modified: 0`); i('Writing /var/lib/suricata/rules/classification.config'); i('Testing with suricata -T.'); i('Done.'); c.err('(simulation) extrait de 8 règles. Le vrai jeu public en compte des dizaines de milliers.\n'); ev(L, 'suri-maj', { h: H.name }); return 0; };

// ===================================================================== la commande suricata
C.suricata = (c, a) => {
  const L = c.L, H = c.H, o = opts(a, 'cirSslkq'), F = o.f; if (F.has('V')) { c.out(`This is ${VLONG}\n`); return 0; } if (!a.length || F.has('h')) { c.out(`Suricata ${V}\nUSAGE: suricata [OPTIONS] [BPF FILTER]\n\n\t-c <path>                            : path to configuration file\n\t-T                                   : test configuration file (use with -c)\n\t-i <dev or ip>                       : run in pcap live mode\n\t-r <path>                            : run in pcap file/offline mode\n\t-q <qid[:qid]>                       : run in inline nfqueue mode\n\t-s <path>                            : path to signature file loaded in addition to suricata.yaml settings (optional)\n\t-S <path>                            : path to signature file loaded exclusively (optional)\n\t-l <dir>                             : default log directory\n\t-v                                   : be more verbose\n`); return a.length ? 0 : 1; }
  const mode = m => c.out(`Notice: suricata: This is ${VLONG} running in ${m} mode\n`), ab = f => (f ? norm(f, c.cwd) : null); const r = charger(H, ab(o.v.c), { S: ab(o.v.S), s: ab(o.v.s) }), vb = F.has('v'); if (!isRoot(c) && !r.err && F.has('T')) { mode('SYSTEM'); c.err(`Error: logopenfile: Error opening file: "${LOGS}//fast.log": Permission denied\n`); return 1; }
  if (F.has('T')) { mode('SYSTEM'); if (vb) c.out('Info: suricata: Running suricata under test mode\n'); const l = dire(r, vb), ko = r.err || r.fautes.length || r.excBad.length; if (l.length) c.err(l.join('\n') + '\n'); ev(L, 'suri-T', { h: H.name, ok: !ko, n: r.regles ? r.regles.length : 0 }); if (ko) { if (!r.err) c.err('Error: suricata: Loading signatures failed.\n'); return 1; } c.out('Notice: suricata: Configuration provided was successfully loaded. Exiting.\n'); return 0; }
  if (o.v.r) { mode('USER'); const f = ab(o.v.r), n = node(H, f), dir = ab(o.v.l) || LOGS; if (r.err) { c.err('Error: ' + r.err + '\n'); return 1; } const d = node(H, dir); if (!d || d.t !== 'd') { c.err(`Error: suricata: The logging directory "${o.v.l || dir}" supplied at command-line (-l ${o.v.l || dir}) doesn't exist. Shutting down the engine.\n`); return 1; } if (!can(H, c.user, real(H, dir), 'w')) { c.err(`Error: logopenfile: Error opening file: "${dir}/fast.log": Permission denied\n`); return 1; } if (!n) { c.err(`Error: suricata: ERROR: Failed to stat pcap file ${o.v.r}: No such file or directory\n`); return 1; } if (!n.pcap) { c.err(`Error: pcap: failed to open: unknown file format\n`); return 1; }
    const l = dire(r, vb); if (l.length) c.err(l.join('\n') + '\n'); const P = X.pcapPaquets(n), tr = n.garde ? T.analyser(P) : X.analyse(n.pcap), res = X.juger(r.regles, tr, { vars: r.cfg.vars, exc: r.exc }); ecrire(L, H, dir, X.capInfo(n.pcap).d, res, tr, { ifc: undefined }); ev(L, 'suri-r', { h: H.name, cap: n.pcap, dir, n: res.alertes.length, sids: [...new Set(res.alertes.map(x => x.R.sid))] }); c.out(`Notice: threads: Threads created -> RX: 1 W: 2 FM: 1 FR: 1   Engine started.\nNotice: suricata: Signal Received.  Stopping engine.\nNotice: pcap: read 1 file, ${P.length} packets, ${P.reduce((x, p) => x + p.o.length, 0)} bytes\n`); if (vb) c.out(`Info: counters: Alerts: ${res.alertes.length}\n`); return 0; }
  if (o.v.i || F.has('D') || o.v.q || a.some(x => /^--af-packet/.test(x))) { c.err('(simulation) ici, la sonde permanente se pilote comme un service : systemctl start suricata.\n'); return 1; } c.err('Error: suricata: no capture method specified. Try suricata -h\n'); return 1; };
const socket = (H, o) => JSON.stringify(o) + '\n';
C.suricatasc = (c, a) => { const H = c.H, L = c.L, i = a.indexOf('-c'), q = i >= 0 ? a[i + 1] : null; if (!isRoot(c)) { c.err('Unable to connect to socket /var/run/suricata-command.socket: Permission denied\n'); return 1; } if (!H.suri || !svcOn(H, 'suricata')) { c.err('Unable to connect to socket /var/run/suricata-command.socket: No such file or directory\n'); return 1; } if (!q) { c.err('(simulation) donne la question avec -c. Exemple : suricatasc -c ruleset-stats\n'); return 1; }
  if (/^(reload-rules|ruleset-reload-rules|ruleset-reload-nonblocking)$/.test(q)) { recharger(L, H); c.out(socket(H, { message: 'done', return: 'OK' })); return 0; } if (q === 'ruleset-stats') { c.out(socket(H, { message: [{ id: 0, rules_loaded: H.suri.n, rules_failed: H.suri.ko, rules_skipped: 0 }], return: 'OK' })); return 0; } if (q === 'ruleset-failed-rules') { c.out(socket(H, { message: H.suri.fautes || [], return: 'OK' })); return 0; } if (q === 'version') { c.out(socket(H, { message: V + ' RELEASE', return: 'OK' })); return 0; } if (q === 'uptime') { c.out(socket(H, { message: Math.round((L.now - H.suri.t) / 1000), return: 'OK' })); return 0; } c.out(socket(H, { message: 'Unknown command', return: 'NOK' })); return 1; };

// ===================================================================== le service : ses règles sont celles du dernier chargement réussi
const slog = (L, H, l) => ajouter(H, LOGS + '/suricata.log', l.map(m => `[${(H.svc['suricata.service'] || {}).mainPid || 1204} - Suricata-Main] ${fmt.isot(L.now)} ${m}`), 120);
function poserRegles(L, H, r) { H.suri.textes = r.textes; H.suri.vars = r.cfg.vars; H.suri.exc = r.exc; H.suri.n = r.regles.length; H.suri.ko = r.fautes.length; H.suri.fautes = r.fautes.map(x => ({ tenant_id: 0, rule: x.txt, filename: x.f, line: x.ln, error: x.err })); H.suri.due = true; }
function recharger(L, H) { const r = charger(H); slog(L, H, ['Notice: detect: rule reload starting', ...dire(r, true), r.err ? 'Error: detect: rule reload failed' : 'Notice: detect: rule reload complete']); if (!r.err) poserRegles(L, H, r); ev(L, 'suri-reload', { h: H.name, ok: !r.err && !r.fautes.length }); }
X.suriRegles = H => { const s = H.suri; if (!s) return []; const dup = new Set(), o = []; for (const [f, t] of s.textes) for (const r of compile(t, f).regles) if (!dup.has(r.sid) && !adrFaute(r.src, s.vars) && !adrFaute(r.dst, s.vars)) { dup.add(r.sid); o.push(r); } return o; };
X.suriOn = H => !!(H && H.suri && svcOn(H, 'suricata'));
const cartes = H => { const d = X.HOSTS[H.name] || {}; return ['lo', X.IF, ...(d.ecoute || d.lan ? ['ens19'] : [])]; };
KINDS['suricata.service'] = { ident: 'suricata', start(L, H, name, ini) {
  const q = /\s-q\s*(\d+)/.exec([].concat((ini.Service || {}).ExecStart || []).pop() || ''), r = charger(H), pid = H.nextPid, no = l => { H.nextPid++; slog(L, H, l); for (const m of l) if (/^Error/.test(m)) jlog(L, H, 'suricata', m, 3, { unit: name, pid }); H.suri = null; return { ok: false, control: true, code: '1/FAILURE', exec: { pid, exe: '/usr/bin/suricata -D', code: 1 } }; }; const tete = `Notice: suricata: This is ${VLONG} running in SYSTEM mode`;
  if (r.err) return no([tete, 'Error: ' + r.err]); if (!q && (!r.cfg.iface || !cartes(H).includes(r.cfg.iface))) return no([tete, `Error: af-packet: ${r.cfg.iface}: failed to find interface: No such device`, `Error: af-packet: ${r.cfg.iface}: failed to init socket for interface`]);
  H.suri = { mode: q ? 'nfqueue' : 'af-packet', q: q ? +q[1] : null, ifc: q ? 'nfq' : r.cfg.iface, t: L.now }; poserRegles(L, H, r); const p = mkProc(H, { cmd: q ? `/usr/bin/suricata -D -q ${q[1]} -c ${YAML} --pidfile /run/suricata.pid` : `/usr/bin/suricata -D --af-packet -c ${YAML} --pidfile /run/suricata.pid`, comm: 'suricata', svc: name, mem: 6.2, rss: 512000, cpu: 3.1 }); slog(L, H, [tete, ...dire(r, true), 'Notice: threads: Threads created -> W: 2 FM: 1 FR: 1   Engine started.']); return { ok: true, pid: p.pid }; },
  reload(L, H) { recharger(L, H); return { ok: true }; }, stop(L, H) { H.suri = null; slog(L, H, ['Notice: suricata: Signal Received.  Stopping engine.']); } };
pkg('libhtp2', '1:0.5.50-1', 'HTTP normalizer and parser library', [], { size: 210 }); pkg('suricata-update', '1.3.4-1', 'tool for updating Suricata rules', [BIN + 'suricata-update'], { size: 480 }); pkg('jq', '1.7.1-6+deb13u1', 'lightweight and flexible command-line JSON processor', [BIN + 'jq'], { size: 110 }); pkg('tcpdump', '4.99.5-2', 'command-line network traffic analyzer', [BIN + 'tcpdump'], { size: 1330 }); 
pkg('suricata', '1:7.0.10-1', 'Next Generation Intrusion Detection and Prevention Tool', [BIN + 'suricata', BIN + 'suricatasc'], { units: ['suricata.service'], size: 9240, deps: ['libhtp2', 'suricata-update'], conf: ['/etc/suricata'] });
UNIT['suricata.service'] = ['Suricata IDS/IDP daemon', 'man:suricata(8) man:suricatasc(8)', `/usr/bin/suricata -D --af-packet -c ${YAML} --pidfile /run/suricata.pid`, 'multi-user.target', `Type=forking\nPIDFile=/run/suricata.pid\nExecReload=/usr/bin/suricatasc -c reload-rules\n`];
PF.suricata = ({ D, F }) => { ['/etc/suricata', '/etc/suricata/rules', '/var/lib/suricata', '/var/lib/suricata/rules', LOGS].forEach(p => D(p)); F(YAML, yamlTxt); F(SEUILS, seuilTxt); F('/etc/suricata/classification.config', '# config classification:shortname,short description,priority\n' + Object.entries(CLASSES).map(([k, [d, p]]) => `config classification: ${k},${d},${p}`).join('\n') + '\n'); F('/etc/suricata/reference.config', 'config reference: cve http://cve.mitre.org/cgi-bin/cvename.cgi?name=\nconfig reference: url http://\n'); ['fast.log', 'eve.json', 'suricata.log'].forEach(f => F(LOGS + '/' + f, '', 0o640, 0, 4)); };

// ===================================================================== le temps passe : la sonde juge ce qui défile devant elle
X.jugerVif = (L, H, trames, t0, o = {}) => { if (!X.suriOn(H)) return null; const s = H.suri, res = X.juger(X.suriRegles(H), trames, { vars: s.vars, exc: s.exc, ips: s.mode === 'nfqueue', passe: o.passe }); ecrire(L, H, LOGS, t0, res, trames, { ifc: s.ifc, proto: o.proto }); if (X.siemSonde) X.siemSonde(L, H, t0, res.alertes); return res; };
X.vivreSonde = L => { for (const n in L.H) { const H = L.H[n]; if (n !== 'srv-sonde01' || !X.suriOn(H) || !H.suri.due) continue; H.suri.due = false; const cap = (L.spec || {}).flux; if (!cap || H.suri.ifc !== 'ens19') continue; const tr = X.analyse(cap), dur = tr[tr.length - 1].t + 4; L.now += dur * 1000; X.jugerVif(L, H, tr, L.now - (dur - 1) * 1000); ev(L, 'flux', { h: n, cap }); } };
// trafic produit par une commande de l'apprenant
const direct = (L, f, o) => { const S = L.H['srv-sonde01'], tr = T.analyser(f.fin()); if (S && X.suriOn(S) && S.suri.ifc === 'ens19') X.jugerVif(L, S, tr, L.now, { proto: false }); return tr; };
X.direct = direct;


// ===================================================================== tcpdump
const FL = f => { let s = ''; if (f & 2) s += 'S'; if (f & 1) s += 'F'; if (f & 4) s += 'R'; if (f & 8) s += 'P'; if (f & 16) s += '.'; return s || 'none'; };
function filtreBpf(src) {
  const J = (src.match(/tcp\[tcpflags\]|\(|\)|&&|\|\||!=|==|=|&|\||!|[^\s()&|=!]+/g) || []); let i = 0; const err = () => { throw new Error('syntax error'); }; const ou = () => { let a = et(); while (/^(or|\|\|)$/.test(J[i])) { i++; const x = a, y = et(); a = t => x(t) || y(t); } return a; }; const et = () => { let a = non(); while (i < J.length && !/^(or|\|\||\))$/.test(J[i])) { if (/^(and|&&)$/.test(J[i])) i++; const x = a, y = non(); a = t => x(t) && y(t); } return a; };
  const non = () => { if (J[i] === 'not' || J[i] === '!') { i++; const x = non(); return t => !x(t); } if (J[i] === '(') { i++; const x = ou(); if (J[i++] !== ')') err(); return x; } return un(); }; const TF = { 'tcp-syn': 2, 'tcp-ack': 16, 'tcp-fin': 1, 'tcp-rst': 4, 'tcp-push': 8 }, N = x => (TF[x] != null ? TF[x] : /^\d+$/.test(x || '') ? +x : err());
  const un = () => { let k = J[i++]; if (k == null) err(); if (k === 'tcp[tcpflags]') { let mq = 255; if (J[i] === '&') { i++; const p = J[i] === '('; if (p) i++; mq = N(J[i++]); while (J[i] === '|') { i++; mq |= N(J[i++]); } if (p && J[i++] !== ')') err(); } const op = J[i++]; if (!/^(=|==|!=)$/.test(op || '')) err(); const v = N(J[i++]); return t => !!t.champs.tcp && ((t.champs['tcp.flags'][0] & mq) === v) === (op !== '!='); }
    let sens = null, pr = null; if (/^(tcp|udp|icmp|arp|ip)$/.test(k)) { pr = k; if (!/^(src|dst|port|host|net)$/.test(J[i] || '')) return t => !!t.champs[pr]; k = J[i++]; } if (k === 'src' || k === 'dst') { sens = k; k = J[i++]; if (/^[\d.]+$/.test(k || '')) { i--; k = 'host'; } } const v = J[i++]; if (v == null) err(); const okP = t => !pr || !!t.champs[pr];
    if (k === 'host') { if (ip4(v) == null) throw new Error(`unknown host '${v}'`); return t => okP(t) && (t.champs['ip' + (sens ? '.' + sens : '.addr')] || (sens ? (sens === 'src' ? t.champs['arp.src.proto_ipv4'] : t.champs['arp.dst.proto_ipv4']) : [...(t.champs['arp.src.proto_ipv4'] || []), ...(t.champs['arp.dst.proto_ipv4'] || [])]) || []).includes(v); } if (k === 'port') { if (!/^\d+$/.test(v)) throw new Error(`unknown port '${v}'`); return t => okP(t) && ['tcp', 'udp'].some(q => (t.champs[q + (sens ? `.${sens}port` : '.port')] || []).includes(+v)); } if (k === 'net') { const c = cidr(v); if (!c) throw new Error('syntax error'); return t => okP(t) && (t.champs['ip' + (sens ? '.' + sens : '.addr')] || []).some(x => inNet(x, c.n, c.l)); } return err(); };
  if (!J.length) return () => true; const f = ou(); if (i < J.length) err(); return f; }
X.filtreBpf = filtreBpf;
X.tcpdumpLigne = (t, t0, o = {}) => { const f = t.champs, e = EPO(t0, t.t), h = `${fmt.hms(e)}.${us(t0 / 1000 + t.t)} ` + (o.e ? `${f['eth.src'][0]} > ${f['eth.dst'][0]}, ethertype ${f.arp ? 'ARP (0x0806)' : 'IPv4 (0x0800)'}, length ${t.len}: ` : ''); if (f.arp) return h + (f['arp.opcode'][0] === 1 ? `ARP, Request who-has ${f['arp.dst.proto_ipv4'][0]} tell ${f['arp.src.proto_ipv4'][0]}, length 28` : `ARP, Reply ${f['arp.src.proto_ipv4'][0]} is-at ${f['arp.src.hw_mac'][0]}, length 28`); const v = vues(t), S = f['ip.src'][0], D = f['ip.dst'][0]; if (f.icmp) return h + `IP ${S} > ${D}: ICMP echo ${f['icmp.type'][0] === 8 ? 'request' : 'reply'}, id ${f['icmp.ident'] ? f['icmp.ident'][0] : 0}, seq ${f['icmp.seq'] ? f['icmp.seq'][0] : 0}, length ${f['ip.len'][0] - 20}`;
  if (f.udp) { const n = f['udp.length'][0] - 8, a = `${h}IP ${S}.${f['udp.srcport'][0]} > ${D}.${f['udp.dstport'][0]}: `; if (!f.dns) return a + `UDP, length ${n}`; const ty = /type (\w+)/.exec(t.info) || /(?:response )?0x\w+ (?:[A-Z][\w ]* )?(A|TXT|AAAA|PTR|MX|CNAME) /.exec(t.info) || [0, 'A']; return a + (v.qr ? `${f['dns.id'][0]}${f['dns.flags.rcode'][0] === 3 ? ' NXDomain' : ''} ${f['dns.a'] ? f['dns.a'].length : f['dns.resp.name'] ? 1 : 0}/0/0${f['dns.a'] ? ' A ' + f['dns.a'].join(', A ') : f['dns.resp.name'] ? ` TXT "${f['dns.resp.name'][0]}"` : ''} (${n})` : `${f['dns.id'][0]}+ ${ty[1]}? ${v.q}. (${n})`); }
  const n = f['tcp.len'][0], sq = f['tcp.seq'][0], fl = f['tcp.flags'][0]; return `${h}IP ${S}.${f['tcp.srcport'][0]} > ${D}.${f['tcp.dstport'][0]}: Flags [${FL(fl)}], ${fl & 2 || n || fl & 5 ? `seq ${fl & 2 ? T.lis32(t.o, 38) : n ? `${sq}:${sq + n}` : sq}, ` : ''}${fl & 16 ? `ack ${fl & 2 ? T.lis32(t.o, 42) : f['tcp.ack'][0]}, ` : ''}win ${f['tcp.window_size'][0]}, ${fl & 2 ? 'options [mss 1460], ' : ''}length ${n}${v.http ? ': HTTP: ' + (v.pl.split('\r\n')[0]) : f['ssh.protocol'] ? ': SSH: ' + v.ssh : ''}`; };
const cat0 = C.cat; C.cat = (c, a) => { const f = a.find(x => x[0] !== '-' && (node(c.H, norm(x, c.cwd)) || {}).pcap); if (f) { c.err(`(simulation) ${f} est un fichier de capture, illisible en texte. Lis-le avec tcpdump -n -r ${f}\n`); return 1; } return cat0(c, a); };
const montre = s => [...s].map(ch => { const x = ch.charCodeAt(0); return ch === '\n' || (x > 31 && x < 127) ? ch : ch === '\r' ? '' : '.'; }).join('');
C.tcpdump = (c, a) => { const L = c.L, H = c.H, o = opts(a, 'rcwis'), F = o.f, exp = o.args.join(' ').replace(/^['"]|['"]$/g, ''); if (F.has('D')) { c.out(cartes(H).filter(x => x !== 'lo').map((x, i) => `${i + 1}.${x} [Up, Running, Connected]`).join('\n') + '\n3.any (Pseudo-device that captures on all interfaces) [Up, Running]\n4.lo [Up, Running, Loopback]\n'); return 0; } let test; try { test = filtreBpf(exp); } catch (e) { if (e.message[0] !== 's' && e.message[0] !== 'u') throw e; c.err(`tcpdump: ${e.message === 'syntax error' ? "can't parse filter expression: syntax error" : e.message}\n`); return 1; }
  let tr, t0, garde = null, src; if (o.v.r) { const f = norm(o.v.r, c.cwd), n = node(H, f); if (!n) { c.err(`tcpdump: ${o.v.r}: No such file or directory\n`); return 1; } if (!can(H, c.user, real(H, f), 'r')) { c.err(`tcpdump: ${o.v.r}: Permission denied\n`); return 1; } if (!n.pcap) { c.err('tcpdump: unknown file format\n'); return 1; } src = n.pcap; t0 = X.capInfo(src).d; tr = X.analyse(src); if (n.garde) { const g = new Set(n.garde); tr = tr.filter(t => g.has(t.n)); } c.err(`reading from file ${o.v.r}, link-type EN10MB (Ethernet), snapshot length 262144\n`); }
  else { if (!isRoot(c)) { c.err('tcpdump: ens18: You don\'t have permission to perform this capture on that device\n(socket: Operation not permitted)\n'); return 1; } const ifc = o.v.i || X.IF; if (ifc !== 'any' && !cartes(H).includes(ifc)) { c.err(`tcpdump: ${ifc}: No such device exists\n(No such device exists)\n`); return 1; } src = ifc === 'ens19' && H.name === 'srv-sonde01' ? (L.spec || {}).flux || 'matin' : null; tr = src ? X.analyse(src) : []; t0 = L.now; c.err(`${o.v.w ? '' : 'tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\n'}${o.v.w ? 'tcpdump: ' : ''}listening on ${ifc}, link-type EN10MB (Ethernet), snapshot length 262144 bytes\n`); if (!src) c.err('(simulation) rien ne passe sur cette carte pour l\'instant. Le port miroir est branché sur ens19.\n'); }
  let K = tr.filter(test); const vus = K.length; if (o.v.c) K = K.slice(0, +o.v.c); else if (!o.v.r && K.length > 40) K = K.slice(0, 40); ev(L, 'tcpdump', { h: H.name, cap: src, n: K.length, exp, w: o.v.w || null, vif: !o.v.r });
  if (o.v.w) { const f = norm(o.v.w, c.cwd), w = openWriter(c, o.v.w, false); if (w.err) { c.err(`tcpdump: ${o.v.w}: ${w.err}\n`); return 1; } w.close(); const m = H.fs[f] || {}; garde = K.map(t => t.n); H.fs[f] = src ? Object.assign(X.pcapNode(src, garde), { u: m.u || 0, g: m.g || 0, mt: L.now }) : m; } else c.out(K.map(t => X.tcpdumpLigne(t, t0, { e: F.has('e') }) + (F.has('A') && vues(t).pl ? '\n' + montre(vues(t).pl).trimEnd() : '')).join('\n') + (K.length ? '\n' : ''));
  if (!o.v.r) { if (src) L.now += Math.round((K.length ? K[K.length - 1].t : 0) * 1000); c.err(`${K.length} packets captured\n${vus} packets received by filter\n0 packets dropped by kernel\n`); } return 0; };

// ===================================================================== jq (sous-ensemble utile pour eve.json et alerts.json)
function jqLire(src) {
  let i = 0; const ws = () => { while (/\s/.test(src[i] || '')) i++; }, at = s => { ws(); return src.startsWith(s, i); }, prend = s => { if (!at(s)) return false; i += s.length; return true; }, err = () => { throw new Error(`syntax error, unexpected ${i >= src.length ? 'end of file' : `'${src[i]}'`} (Unix shell quoting issues?) at <top-level>, line 1:\n${src}`); };
  const tube = () => { let a = virg(); while (at('|') && !at('||')) { i++; const x = a, y = virg(); a = v => x(v).flatMap(y); } return a; }, virg = () => { const L = [ou()]; while (prend(',')) L.push(ou()); return L.length === 1 ? L[0] : v => L.flatMap(f => f(v)); }, ou = () => { let a = et(); while (at('or ')) { i += 3; const x = a, y = et(); a = v => [!!x(v)[0] || !!y(v)[0]]; } return a; }, et = () => { let a = cmp(); while (at('and ')) { i += 4; const x = a, y = cmp(); a = v => [!!x(v)[0] && !!y(v)[0]]; } return a; };
  const cmp = () => { const a = un(); ws(); const m = /^(==|!=|>=|<=|>|<)/.exec(src.slice(i)); if (!m) return a; i += m[0].length; const b = un(), F = { '==': (x, y) => x === y, '!=': (x, y) => x !== y, '>': (x, y) => x > y, '<': (x, y) => x < y, '>=': (x, y) => x >= y, '<=': (x, y) => x <= y }[m[0]]; return v => [F(a(v)[0], b(v)[0])]; };
  const un = () => { ws(); let m; if (prend('(')) { const x = tube(); if (!prend(')')) err(); return x; } if (prend('[')) { if (prend(']')) return () => [[]]; const x = tube(); if (!prend(']')) err(); return v => [x(v)]; } if ((m = /^"((?:[^"\\]|\\.)*)"/.exec(src.slice(i)))) { i += m[0].length; const s = JSON.parse(m[0]); return () => [s]; } if ((m = /^-?\d+(\.\d+)?/.exec(src.slice(i)))) { i += m[0].length; const n = +m[0]; return () => [n]; } if ((m = /^(select|test|startswith|contains|endswith)\(/.exec(src.slice(i)))) { i += m[0].length; const x = tube(); if (!prend(')')) err(); if (m[1] === 'select') return v => (x(v)[0] ? [v] : []); return v => { const y = x(v)[0]; if (v == null) return [false]; return [m[1] === 'test' ? new RegExp(y).test(v) : m[1] === 'contains' ? String(v).includes(y) : m[1] === 'startswith' ? String(v).startsWith(y) : String(v).endsWith(y)]; }; } if ((m = /^(@tsv|@csv|length|keys|not|null|true|false|empty)/.exec(src.slice(i)))) { i += m[0].length; return { '@tsv': v => [v.map(x => (x == null ? '' : String(x))).join('\t')], '@csv': v => [v.map(x => (typeof x === 'number' ? x : `"${x == null ? '' : x}"`)).join(',')], length: v => [v == null ? 0 : typeof v === 'object' ? Object.keys(v).length : String(v).length], keys: v => [Object.keys(v || {}).sort()], not: v => [!v], null: () => [null], true: () => [true], false: () => [false], empty: () => [] }[m[1]]; }
    if (src[i] === '.') { const K = []; let first = true; while (src[i] === '.' || src[i] === '[') { if (src[i] === '[') { const q = /^\["([^"]+)"\]|^\[(\d+)\]|^\[\]/.exec(src.slice(i)); if (!q) err(); i += q[0].length; K.push(q[1] != null ? q[1] : q[2] != null ? +q[2] : null); continue; } i++; const q = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i)); if (!q) { if (first) { first = false; continue; } err(); } i += q[0].length; K.push(q[0]); first = false; } if (src[i] === '?') i++; return v => { let S = [v]; for (const k of K) S = S.flatMap(x => (k === null ? (Array.isArray(x) ? x : Object.values(x || {})) : [x == null ? null : x[k] === undefined ? null : x[k]])); return S; }; } return err(); };
  const f = tube(); ws(); if (i < src.length) err(); return f; }
C.jq = (c, a) => { const raw = a.some(x => /^-[a-zA-Z]*r/.test(x)), comp = a.some(x => /^-[a-zA-Z]*c/.test(x)), w = a.filter(x => !/^-[a-zA-Z]+$/.test(x)); if (!w.length) { c.err('Usage:\tjq [OPTIONS] FILTER [FILES...]\n'); return 2; } let f; try { f = jqLire(w[0]); } catch (e) { c.err(`jq: error: ${e.message}\njq: 1 compile error\n`); return 3; } let txt = ''; if (w[1]) { for (const p of w.slice(1)) { const r = readFile(c, p); if (r.err) { c.err(`jq: error: Could not open ${p}: ${r.err}\n`); return 2; } txt += r.c; } } else txt = c.inp || ''; const V2 = [], t = txt.trim(); try { if (t[0] === '{' && /\n\s*\{/.test(t) && /^\{.*\}$/m.test(t)) for (const l of t.split('\n')) { if (l.trim()) V2.push(JSON.parse(l)); } else if (t) V2.push(JSON.parse(t)); } catch (e) { c.err(`jq: parse error: Invalid numeric literal at line ${V2.length + 1}, column 1\n`); return 2; } let out = ''; for (const v of V2) for (const x of f(v)) out += (raw && typeof x === 'string' ? x : JSON.stringify(x, null, comp ? 0 : 2)) + '\n'; c.out(out); ev(c.L, 'jq', { h: c.H.name, f: w[0], n: out ? out.split('\n').length - 1 : 0 }); return 0; };

// ===================================================================== aide
doc('suricata', 'Next Generation Intrusion Detection and Prevention Tool', ['suricata [OPTIONS] [BPF FILTER]'], 'suricata lit le trafic et le compare à des règles. -T vérifie la configuration, -v en dit plus, -r relit une capture, -S n\'utilise qu\'un fichier de règles, -l choisit le dossier des résultats.', [['-T', 'test configuration file'], ['-c <path>', 'path to configuration file'], ['-r <path>', 'run in pcap file/offline mode'], ['-S <path>', 'path to signature file loaded exclusively'], ['-l <dir>', 'default log directory']], 1);
doc('suricata-update', 'tool for updating Suricata rules', 'suricata-update', 'suricata-update télécharge les règles publiques et les range dans /var/lib/suricata/rules. Il faut ensuite recharger la sonde.', [], 1); doc('suricatasc', 'Suricata socket control', 'suricatasc -c COMMAND', 'suricatasc parle à la sonde pendant qu\'elle tourne. reload-rules : relire les règles. ruleset-stats : combien de règles sont chargées.', [['-c COMMAND', 'command to execute']], 1);
doc('tcpdump', 'dump traffic on a network', 'tcpdump [-n] [-e] [-A] [-c COUNT] [-i INTERFACE | -r FILE] [-w FILE] [EXPRESSION]', 'tcpdump montre les trames en texte. -n : ne pas traduire les adresses, -i : la carte à écouter, -r : relire un fichier, -w : écrire un fichier, -c : s\'arrêter après ce nombre, -e : montrer les adresses MAC, -A : montrer le contenu.', [['-n', 'Don\'t convert addresses to names'], ['-r file', 'Read packets from file'], ['-c count', 'Exit after receiving count packets'], ['-e', 'Print the link-level header on each dump line'], ['-A', 'Print each packet in ASCII']]);
doc('jq', 'Command-line JSON processor', 'jq [OPTIONS] FILTER [FILES...]', 'jq lit du JSON. .champ : prendre un champ, select(…) : garder certaines lignes, -r : sans guillemets, -c : une ligne par résultat.', [['-r', 'output strings without escapes and quotes'], ['-c', 'compact instead of pretty-printed output']], 1);
void PK; void MB; void installBins; void svcOf; void dirname; void basename; void lpad; void pad; void kids; void fsz;
})(typeof window !== 'undefined' ? window : globalThis);
