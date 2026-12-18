/* Uptime · Automatisation réseau — interpréteurs et adaptateur G.ENGINE (contrat STANDARD §1.5 B).
   CLI Cisco IOS XE des switches (modes, abréviations, ?, Tab, pipes include/section/begin, do, no), shell bash du poste
   CTRL (guillemets, variables, pipes, redirections, heredocs, && || ;), utilitaires de fichiers, ansible, ansible-playbook,
   ansible-inventory, ansible-doc, ansible-lint, ansible-galaxy, ansible-config, yamllint, git, curl (RESTCONF des switches
   et API NetBox), gnmic (gNMI) et jq. Tout passe par le modèle G.AUTO (sim.js). */
(function (G) {
'use strict';
const AU = G.AUTO;
const { HOME, NB_HOST, pad, lpad, clone, MON, yparse, ymsg, offending, evalE, cond, render, tmplVal, normIf, longIf, runCfg, cfgLines, lcsDiff, udiff, ndiff, saved, save, emit, norm, fileList, isDir, writeF, ev, nbApi, loadY, cfgInv, inventory, hostVars, pattern, invNow, createLab, snapshot, restore, api } = AU;

// ---------------------------------------------------------------- CLI des switches
const MODES = { exec: '>', priv: '#', conf: '(config)#', vlan: '(config-vlan)#', if: '(config-if)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, ph: o.ph || null });
const tok = s => s.trim().split(/\s+/).filter(Boolean);
const D_ = S => S.L.R[S.rn];
const SW_SHOW = [
  C_('show running-config', (S, a) => { const t = runCfg(D_(S)); if (!a.length) return t; const k = a[0].toLowerCase(); if ('interface'.startsWith(k) && k.length >= 2) { const n = normIf(a.slice(1).join('')); if (!n || !D_(S).ifs[n]) return INV; const ls = t.split('\n'); const i = ls.indexOf('interface ' + longIf(n)); const o = ['Building configuration...', '', `Current configuration : ${60 + (D_(S).ifs[n].desc || '').length} bytes`, '!']; for (let j = i; j < ls.length && (j === i || /^ /.test(ls[j])); j++) o.push(ls[j]); o.push('end'); return o.join('\n'); } return INV; }, { rest: 1 }),
  C_('show interfaces status', S => { const d = D_(S); return ['Port         Name               Status       Vlan       Duplex  Speed  Type', ...Object.entries(d.ifs).filter(([, i]) => !i.svi).map(([n, i]) => pad(n, 13) + pad((i.desc || '').slice(0, 18), 19) + pad(i.shut ? 'disabled' : n === 'Gi1/0/3' ? 'notconnect' : 'connected', 13) + pad(i.mode === 'trunk' ? 'trunk' : String(i.vlan), 11) + pad(i.shut || n === 'Gi1/0/3' ? 'auto' : 'a-full', 8) + pad(i.shut || n === 'Gi1/0/3' ? 'auto' : n === 'Gi1/0/24' ? 'a-1000' : 'a-100', 7) + '10/100/1000BaseTX')].join('\n'); }),
  C_('show inventory', S => { const d = D_(S); return `NAME: "c92xxL Stack", DESCR: "c92xxL Stack"\nPID: ${d.model}     , VID: V05  , SN: ${d.serial}\n\nNAME: "Switch 1", DESCR: "${d.model.replace(/^C/, 'Catalyst ').replace(/-.*/, '')} 24-port PoE+ 4x1G uplink Switch"\nPID: ${d.model}     , VID: V05  , SN: ${d.serial}\n\nNAME: "Switch 1 - Power Supply A", DESCR: "Switch 1 - Power Supply A"\nPID: PWR-C5-600WAC     , VID: V02  , SN: DCB2532P0${d.name.slice(-1)}Q`; }),
  C_('show cdp neighbors', S => { const d = D_(S); return `Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge\n                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,\n                  D - Remote, C - CVTA, M - Two-port Mac Relay\n\nDevice ID        Local Intrfce     Holdtme    Capability  Platform  Port ID\nCORE1.aurora-sport.fr\n                 Gig 1/0/24        151             R S I  C9300-48P Gig 1/0/${10 + +d.name.slice(-1)}\nSEP001E7A3B44${d.name.slice(-1)}0  Gig 1/0/2         163              H P   IP Phone  Port 1\n\nTotal cdp entries displayed : 2`; }),
  C_('show archive log config all', S => { const d = D_(S); const rows = []; let k = 0; for (const s of d.cfglog || []) for (const c of s.cmds) rows.push(`${lpad(++k, 6)}${lpad(s.sid, 6)}${lpad(s.user + '@' + s.line, 18)}       |${c}`); return rows.length ? ' idx   sess           user@line      Logged command\n' + rows.join('\n') : ' idx   sess           user@line      Logged command'; }),
  C_('show users', S => `    Line       User       Host(s)              Idle       Location\n*  1 vty 0     ${pad(D_(S).user, 10)} idle                 00:00:00 10.0.0.5\n\n  Interface    User               Mode         Idle     Peer Address`),
  C_('show ip ssh', () => 'SSH Enabled - version 2.0\nAuthentication methods:publickey,keyboard-interactive,password\nAuthentication Publickey Algorithms:rsa-sha2-512,rsa-sha2-256,ecdsa-sha2-nistp256\nHostkey Algorithms:rsa-sha2-512,rsa-sha2-256\nEncryption Algorithms:aes256-gcm,aes128-gcm,aes256-ctr,aes192-ctr,aes128-ctr\nMAC Algorithms:hmac-sha2-256-etm@openssh.com,hmac-sha2-512-etm@openssh.com,hmac-sha2-256,hmac-sha2-512\nKEX Algorithms:ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group14-sha256\nAuthentication timeout: 120 secs; Authentication retries: 3\nMinimum expected Diffie Hellman key size : 2048 bits\nIOS Keys in SECSH format(ssh-rsa, base64 encoded): TP-self-signed-1462834771'),
  C_('show platform software yang-management process', S => { const p = [['confd', 'Running'], ['nesd', 'Running'], ['syncfd', 'Running'], ['ncsshd', 'Running'], ['dmiauthd', 'Running'], ['nginx', D_(S).restconf ? 'Running' : 'Not Running'], ['ndbmand', 'Running'], ['pubd', 'Running'], ['gnmib', D_(S).gnmi ? 'Running' : 'Not Running']]; return p.map(([n, s]) => pad(n, 16) + ': ' + s).join('\n'); }),
  C_('show vlan brief', S => { const d = D_(S); const o = ['VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------']; for (const id of Object.keys(d.vlans).map(Number).sort((a, b) => a - b)) { const ports = Object.entries(d.ifs).filter(([n, i]) => !i.svi && i.mode === 'access' && i.vlan === id).map(([n]) => n).join(', '); o.push(pad(id, 5) + pad(d.vlans[id], 33) + pad('active', 10) + ports); } for (const id of [1002, 1003, 1004, 1005]) o.push(pad(id, 5) + pad(['fddi-default', 'token-ring-default', 'fddinet-default', 'trnet-default'][id - 1002], 33) + 'act/unsup'); return o.join('\n'); }),
  C_('show interfaces description', S => ['Interface                      Status         Protocol Description', ...Object.entries(D_(S).ifs).map(([n, i]) => pad(n, 31) + pad(i.shut ? 'admin down' : 'up', 15) + pad(i.shut ? 'down' : 'up', 9) + i.desc)].join('\n')),
  C_('show ip interface brief', S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.entries(D_(S).ifs).map(([n, i]) => pad(longIf(n), 23) + pad(i.ip || 'unassigned', 16) + 'YES ' + pad(i.ip ? 'NVRAM' : 'unset', 7) + pad(i.shut ? 'administratively down' : 'up', 22) + (i.shut ? 'down' : 'up'))].join('\n')),
  C_('show ntp associations', S => { const d = D_(S); if (!d.ntp.length) return '%NTP is not enabled.'; return ['  address         ref clock       st   when   poll reach  delay  offset   disp', ...d.ntp.map((s, k) => `${k ? '+' : '*'}~${pad(s, 16)}.GPS.            1     12     64   377  1.204  -0.311  0.892`), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n'); }),
  C_('show logging', S => ['Syslog logging: enabled', '', 'Log Buffer (8192 bytes):', ...D_(S).log].join('\n')),
  C_('show version', S => { const d = D_(S); return `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], Catalyst L3 Switch Software (CAT9K_LITE_IOSXE), Version 17.12.4, RELEASE SOFTWARE (fc5)\nTechnical Support: http://www.cisco.com/techsupport\nCopyright (c) 1986-2024 by Cisco Systems, Inc.\n\nROM: IOS-XE ROMMON\nBOOTLDR: System Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)\n\n${d.host} uptime is 41 days, 3 hours, 12 minutes\nSystem returned to ROM by Reload Command\nSystem image file is "flash:packages.conf"\n\ncisco ${d.model} (ARM64) processor with 1193784K/6147K bytes of memory.\nProcessor board ID ${d.serial}\n28 Gigabit Ethernet interfaces\n2048K bytes of non-volatile configuration memory.\n\nSwitch Ports Model              SW Version        SW Image\n------ ----- -----              ----------        ----------\n*    1 28    ${pad(d.model, 18)} 17.12.04          CAT9K_LITE_IOSXE\n\nConfiguration register is 0x102`; }),
  C_('show startup-config', S => { const d = D_(S); return d.startup ? 'Using ' + (d.startup.length + 412) + ' out of 2097152 bytes\n!\n' + d.startup : 'startup-config is not present'; }),
  C_('show clock', () => { const d = new Date(), p = x => String(x).padStart(2, '0'); return `*${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')} CET ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`; }),
  C_('show archive config differences', S => { const d = D_(S); const a = d.startup.split('\n'), b = runCfg(d).split('\n').slice(4); const dd = lcsDiff(a, b).filter(x => x[0] !== ' '); return dd.length ? '!Contextual Config Diffs:\n' + dd.map(x => x[0] + x[1]).join('\n') : '!No changes were found'; }),
];
const SWE = [...SW_SHOW, C_('exit', S => { S.mode = 'exec'; return ''; }), C_('terminal length', () => '', { rest: 1 })];
const CMD = {};
CMD.exec = [...SWE, C_('enable', S => { S.mode = 'priv'; return ''; })];
CMD.priv = [...SWE, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), C_('write memory', S => { save(D_(S)); return 'Building configuration...\n[OK]'; }), C_('copy running-config startup-config', S => { save(D_(S)); return 'Destination filename [startup-config]? \nBuilding configuration...\n[OK]'; })];
const ENDC = [C_('end', S => { S.mode = 'priv'; S.L._dirty && cfgLog(S); return ''; })];
function cfgLog(S) { const d = D_(S); S.L._dirty = false; emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from ${S.via || 'console by console'}`); }
const vlanIdOk = a => { const v = +a; return Number.isInteger(v) && v >= 1 && v <= 4094 ? v : null; };
const vlanId = a => { const v = +a; return Number.isInteger(v) && v >= 1 && v <= 4094 ? v : null; };
CMD.conf = [
  C_('hostname', (S, a, n) => { D_(S).host = n ? D_(S).name : (a[0] || D_(S).host); return ''; }, { rest: 1, ph: 'WORD' }),
  C_('vlan', (S, a, n) => { const id = vlanId(a[0]); if (id == null) return INV; const d = D_(S); if (n) { if (id === 1) return '%Default VLAN 1 may not be deleted.'; delete d.vlans[id]; return ''; } if (!d.vlans[id]) d.vlans[id] = 'VLAN' + String(id).padStart(4, '0'); S.mode = 'vlan'; S.ctx.vlan = id; return ''; }, { rest: 1, ph: '<1-4094>' }),
  C_('interface', (S, a) => { const n = normIf(a.join('')); if (!n || !D_(S).ifs[n]) return INV; S.mode = 'if'; S.ctx.ifn = n; return ''; }, { rest: 1, ph: 'GigabitEthernet1/0/x' }),
  C_('ntp server', (S, a, n) => { const ip = a[0]; if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip || '')) return INV; const d = D_(S); d.ntp = d.ntp.filter(x => x !== ip); if (!n) d.ntp.push(ip); return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('ip ssh version', () => '', { rest: 1 }), C_('restconf', () => ''), C_('gnmi-yang', () => '', { rest: 1 }), C_('netconf-yang', () => ''),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; S.L._dirty && cfgLog(S); return ''; }),
];
CMD.vlan = [C_('name', (S, a, n) => { const d = D_(S); d.vlans[S.ctx.vlan] = n ? 'VLAN' + String(S.ctx.vlan).padStart(4, '0') : (a[0] || ''); return a.length > 1 && !n ? '' : ''; }, { rest: 1, ph: 'WORD' }), C_('exit', S => { S.mode = 'conf'; return ''; }), ...ENDC];
CMD.if = [
  C_('description', (S, a, n) => { D_(S).ifs[S.ctx.ifn].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
  C_('switchport access vlan', (S, a, n) => { const id = vlanId(a[0]); const i = D_(S).ifs[S.ctx.ifn]; if (i.svi) return INV; if (n) { i.vlan = 1; return ''; } if (id == null) return INV; i.vlan = id; if (!D_(S).vlans[id]) { D_(S).vlans[id] = 'VLAN' + String(id).padStart(4, '0'); return `% Access VLAN does not exist. Creating vlan ${id}`; } return ''; }, { rest: 1, ph: '<1-4094>' }),
  C_('switchport mode', (S, a) => { const i = D_(S).ifs[S.ctx.ifn]; const m = (a[0] || '').toLowerCase(); if (i.svi || !['access', 'trunk'].some(x => x.startsWith(m)) || !m) return INV; i.mode = 'access'.startsWith(m) ? 'access' : 'trunk'; return ''; }, { rest: 1, ph: 'access|trunk' }),
  C_('shutdown', (S, a, n) => { D_(S).ifs[S.ctx.ifn].shut = !n; return ''; }),
  C_('exit', S => { S.mode = 'conf'; return ''; }), ...ENDC];
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  return partial ? { err: 'inc' } : { err: 'inv', pos: maxI };
}
function caret(pl, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(pl + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\]/g, '\\$&'), 'i'); if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } } return lines.join('\n'); }
function swExec(S, line) {
  const cmdText = line.split('|')[0];
  const [cmd, ...pp] = line.split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = swExec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); S.mode = sv; S.ctx = ctx; return r; }
  let neg = false; if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  let res = resolveCmd(CMD[mode], t);
  if (!res.c && ['vlan', 'if'].includes(mode)) { const r2 = resolveCmd(CMD.conf, t); if (r2.c && !['exit', 'end'].includes(r2.c.w[0])) { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, t); if (r3.c) return { out: '% Commande disponible en mode privilégié : tape « enable » d\'abord.' }; }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(swPrompt(S).length, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)), bad: 1 }; }
  const before = isCfg(mode) ? runCfg(D_(S)) : null;
  let o = res.c.f(S, res.args, neg); if (o === INV) return { out: caret(swPrompt(S).length, cmd, t.length - 1 + (neg ? 1 : 0)), bad: 1 };
  if (before != null && before !== runCfg(D_(S))) S.L._dirty = true;
  if (isCfg(mode) && !S.L.quiet && !['end', 'exit'].includes(res.c.w[0])) { const d = D_(S); S.sid ||= (d.sessN = (d.sessN || 1) + 1); const last = (d.cfglog ||= [])[d.cfglog.length - 1]; const who = S.via ? `${S.via.split(' by ')[1] || 'netops'}` : 'netops', vty = S.via ? 'vty0' : 'vty1'; const cmd = (mode === 'vlan' || mode === 'if') && res.c && !CMD.conf.includes(res.c) ? ' ' + cmdText.trim() : cmdText.trim(); if (last && last.sid === S.sid) last.cmds.push(cmd); else d.cfglog.push({ sid: S.sid, user: who, line: vty, cmds: [cmd] }); if (d.cfglog.length > 60) d.cfglog.shift(); }
  o = o || ''; if (pp.length && o) o = pipes(o, pp);
  return { out: o };
}
function swPrompt(S) { return D_(S).host + MODES[S.mode]; }
function swWords(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); const list = CMD[S.mode];
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) o.set(c.w[prev.length], ''); } else if (c.rest && prev.length === c.w.length && c.ph && !part) o.set(c.ph, ''); if (prev.length === c.w.length && !part && !c.ph) o.set('<cr>', ''); }
  return o;
}


// ================================================================ shell du poste CTRL (bash, utilisateur netops)
// Lexer : guillemets simples (littéraux), doubles (avec $VAR), échappements, opérateurs | > >> << && ; et 2>&1.
function expand(s, env) { return s.replace(/\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)|\$\?/g, (m, a, b) => m === '$?' ? String(env['?'] ?? 0) : (env[a || b] ?? '')); }
function shTok(s, env = {}) { // -> [{w, q}] avec opérateurs
  const o = []; let cur = '', q = null, has = false, quoted = false;
  const push = () => { if (has) o.push({ w: cur, q: quoted }); cur = ''; has = false; quoted = false; };
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q === "'") { if (c === q) q = null; else cur += c; continue; }
    if (q === '"') { if (c === q) q = null; else if (c === '\\' && /["\\$`]/.test(s[i + 1] || '')) cur += s[++i]; else if (c === '$') { const m = /^\$(\{[A-Za-z_]\w*\}|[A-Za-z_]\w*|\?)/.exec(s.slice(i)); if (m) { cur += expand(m[0], env); i += m[0].length - 1; } else cur += c; } else cur += c; continue; }
    if (c === '"' || c === "'") { q = c; has = true; quoted = true; continue; }
    if (c === '\\' && i + 1 < s.length) { cur += s[++i]; has = true; continue; }
    if (c === '#' && !has) break;
    if (c === '$') { const m = /^\$(\{[A-Za-z_]\w*\}|[A-Za-z_]\w*|\?)/.exec(s.slice(i)); if (m) { cur += expand(m[0], env); has = true; i += m[0].length - 1; continue; } }
    if (/\s/.test(c)) { push(); continue; }
    if (c === '2' && s.slice(i, i + 4) === '2>&1' && !has) { i += 3; continue; }
    if (c === '>' || c === '<' || c === '|' || c === '&' || c === ';') { push(); let op = c; while (s[i + 1] === c || (op === '<' && s[i + 1] === '<')) op += s[++i]; if (op === '||') op = '||'; o.push({ op }); continue; }
    cur += c; has = true; }
  if (q) return { err: `bash: erreur inattendue de fin de fichier lors de la recherche du « ${q} » correspondant` };
  push(); return o;
}
function shExec(S, line) {
  const L = S.L;
  if (S.here) { const h = S.here; if (line.trim() === h.tag) { S.here = null; const txt = h.lines.join('\n') + (h.lines.length ? '\n' : ''); writeF(L, h.file, txt, h.app); return { out: '' }; } h.lines.push(h.raw ? line : expand(line, L.env)); return { out: '', ask: '> ' }; }
  AU.setEnv(L.env); AU.setVault(null);
  if (S.pending) { const fn = S.pending; S.pending = null; const r = fn(line) || { out: '' }; return { out: r.out || r.err || '', ask: r.ask, secret: r.secret }; }
  if (line.trim()) (S.hist ||= []).push(line);
  const tk = shTok(line, L.env); if (tk.err) return { out: tk.err };
  if (!tk.length) return { out: '' };
  // séquences &&, || et ;
  const seqs = []; let cur = []; for (const t of tk) { if (t.op === '&&' || t.op === ';' || t.op === '||') { seqs.push([cur, t.op]); cur = []; } else cur.push(t); } seqs.push([cur, null]);
  const outs = []; let prev = null, code = 0;
  for (const [part, op] of seqs) {
    if (!part.length) { if (op && op !== ';') return { out: `bash: erreur de syntaxe près du symbole inattendu « ${op} »` }; prev = op; continue; }
    const run = !prev || prev === ';' || (prev === '&&' && !code) || (prev === '||' && code);
    if (run) { const r = pipeline(S, part); if (r.out) outs.push(r.out); code = r.code || 0; L.env['?'] = String(code); if (r.ask) return { out: outs.join('\n'), ask: r.ask, secret: r.secret }; }
    prev = op;
  }
  return { out: outs.join('\n') };
}
function pipeline(S, toks) {
  const L = S.L;
  const segs = [[]]; for (const t of toks) { if (t.op === '|') segs.push([]); else segs[segs.length - 1].push(t); }
  let input = null, last = { out: '', code: 0 };
  for (let si = 0; si < segs.length; si++) {
    let words = [], red = null, here = null; const sg = segs[si];
    if (!sg.length) return { out: 'bash: erreur de syntaxe près du symbole inattendu « | »', code: 2 };
    for (let i = 0; i < sg.length; i++) { const t = sg[i]; if (t.op === '>' || t.op === '>>') { red = { app: t.op === '>>', f: sg[i + 1] && sg[i + 1].w }; i++; } else if (t.op === '<<') { here = sg[i + 1] && { tag: sg[i + 1].w, raw: sg[i + 1].q }; i++; } else if (t.op === '<') { const f = sg[i + 1] && sg[i + 1].w; i++; const p = f ? norm(L, f) : ''; if (L.fs[p] == null) return { out: `bash: ${f}: Aucun fichier ou dossier de ce type`, code: 1 }; input = L.fs[p]; } else if (t.op) return { out: `bash: erreur de syntaxe près du symbole inattendu « ${t.op} »`, code: 2 }; else words.push(t.w); }
    if (red && !red.f) return { out: 'bash: erreur de syntaxe près du symbole inattendu « newline »', code: 2 };
    if (here) { if (words[0] !== 'cat' || !red) return { out: 'Ce simulateur gère le heredoc sous la forme : cat > fichier <<EOF (ou >>), puis les lignes, puis EOF.', code: 1 }; S.here = { tag: here.tag, raw: here.raw, file: norm(L, red.f), app: red.app, lines: [] }; return { out: '', ask: '> ' }; }
    if (!words.length) { last = { out: '', code: 0 }; continue; }
    // Affectation simple VAR=valeur (sans export : variable du shell, visible par echo $VAR)
    if (words.length === 1 && /^[A-Za-z_]\w*=/.test(words[0])) { const k = words[0].indexOf('='); L.env[words[0].slice(0, k)] = words[0].slice(k + 1); last = { out: '', code: 0 }; continue; }
    const r = shCmd(S, words, input);
    if (r.ask) return { out: r.out || '', ask: r.ask, secret: r.secret, code: 0 };
    if (red) { const p = norm(L, red.f); if (!p) return { out: `bash: ${red.f}: est un dossier`, code: 1 }; if (!writeF(L, p, (r.out ?? '') + (r.out ? '\n' : ''), red.app)) return { out: `bash: ${red.f}: Aucun fichier ou dossier de ce type`, code: 1 }; last = { out: r.err || '', code: r.code || 0 }; input = ''; }
    else { last = { out: [r.out, r.err].filter(x => x).join('\n'), code: r.code || 0 }; input = r.out ?? ''; }
  }
  return last;
}
const SHC = ['ls', 'cat', 'echo', 'sed', 'grep', 'mv', 'cp', 'rm', 'mkdir', 'pwd', 'cd', 'tree', 'head', 'tail', 'ansible', 'ansible-playbook', 'ansible-inventory', 'ansible-doc', 'yamllint', 'git', 'curl', 'python3', 'help', 'clear', 'nano', 'vi', 'vim', 'ssh', 'whoami', 'hostname', 'diff', 'wc', 'env', 'printenv', 'export', 'unset', 'jq', 'gnmic', 'ansible-lint', 'ansible-galaxy', 'ansible-config', 'ansible-vault', 'netconf-console2', 'date', 'history'];
function shCmd(S, w, input) {
  const L = S.L, c = w[0], a = w.slice(1);
  const nf = f => ({ err: `${c}: ${f}: Aucun fichier ou dossier de ce type`, code: 1 });
  switch (c) {
    case 'help': return { out: 'Commandes disponibles dans ce simulateur :\n  ls, tree, cat, head, tail, grep, wc, diff, echo … > fichier, cat > fichier <<EOF, sed -i, mv, cp, rm, mkdir\n  env, export VAR=valeur, echo $VAR, jq (filtres JSON), date\n  ansible, ansible-playbook, ansible-inventory, ansible-doc, ansible-lint, ansible-galaxy, ansible-config, yamllint\n  git (status, diff, add, mv, commit, log, show, restore, push)\n  curl (RESTCONF des switches, API NetBox), gnmic (gNMI)\nLes switches se pilotent aussi en direct via leurs onglets.' };
    case 'env': case 'printenv': { const E0 = S.L.env; if (c === 'printenv' && a[0]) return E0[a[0]] != null ? { out: E0[a[0]] } : { out: '', code: 1 }; return { out: Object.keys(E0).filter(k => /^[A-Za-z_]/.test(k)).sort().map(k => k + '=' + E0[k]).join('\n') }; }
    case 'export': { for (const x of a) { const m = /^([A-Za-z_]\w*)=(.*)$/.exec(x); if (m) S.L.env[m[1]] = m[2]; else if (!/^[A-Za-z_]\w*$/.test(x)) return { err: `bash: export: « ${x} » : identifiant non valable`, code: 1 }; } if (!a.length) return { out: Object.keys(S.L.env).filter(k => /^[A-Za-z_]/.test(k)).sort().map(k => `declare -x ${k}="${S.L.env[k]}"`).join('\n') }; return { out: '' }; }
    case 'unset': { for (const x of a) delete S.L.env[x]; return { out: '' }; }
    case 'date': { const d = new Date(); return { out: d.toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }) }; }
    case 'history': return { out: (S.hist || []).map((l, i) => lpad(i + 1, 5) + '  ' + l).join('\n') };
    case 'jq': return jq(S, a, input);
    case 'gnmic': return gnmic(S, a);
    case 'ansible-lint': return ansibleLint(S, a);
    case 'ansible-galaxy': return ansibleGalaxy(S, a);
    case 'ansible-config': return ansibleConfig(S, a);
    case 'ansible-vault': return ansibleVault(S, a);
    case 'netconf-console2': return netconfConsole(S, a);
    case 'pwd': return { out: HOME };
    case 'whoami': return { out: 'netops' }; case 'hostname': return { out: 'ctrl' };
    case 'clear': return { out: '' };
    case 'cd': return a[0] && !['.', '~/netops', HOME, '~'].includes(a[0]) ? { err: 'Reste dans ~/netops pour ces missions : les chemins comme host_vars/SW1.yml fonctionnent depuis ici.', code: 1 } : { out: '' };
    case 'nano': case 'vi': case 'vim': return { err: `${c} : pas d'éditeur plein écran dans ce simulateur. Utilise :\n  sed -i 's/ancien/nouveau/' fichier     (remplacer)\n  echo "ligne" >> fichier                (ajouter une ligne)\n  cat > fichier <<EOF … EOF               (réécrire tout le fichier)`, code: 1 };
    case 'ssh': return { err: 'Pour une session interactive, clique sur l\'onglet du switch (SW1, SW2…) : c\'est une session SSH ouverte avec le compte netops.', code: 1 };
    case 'python3': return a[0] === '--version' || a[0] === '-V' ? { out: 'Python 3.12.3' } : { err: 'python3 : les scripts Python sont étudiés au chapitre 7 ; les missions utilisent Ansible, curl, gnmic et Git.', code: 1 };
    case 'echo': { let n = false, b = a; if (b[0] === '-n') { n = true; b = b.slice(1); } if (b[0] === '-e') b = b.slice(1); return { out: b.join(' ') }; }
    case 'ls': case 'tree': {
      const flags = a.filter(x => x.startsWith('-')).join(''), args = a.filter(x => !x.startsWith('-'));
      const dir = args[0] ? norm(L, args[0]) : '';
      if (dir && L.fs[dir] != null) return { out: dir };
      if (!isDir(L, dir)) return nf(args[0]);
      const pre = dir ? dir + '/' : ''; const ents = new Set(); for (const f of fileList(L)) if (f.startsWith(pre)) { const r = f.slice(pre.length); ents.add(r.includes('/') ? r.split('/')[0] + '/' : r); } for (const d of L.dirs || []) if (d.startsWith(pre) && d !== dir) { const r = d.slice(pre.length); ents.add(r.split('/')[0] + '/'); }
      if (c === 'tree') { const o = ['.']; const rec = (p, ind) => { const kids = [...new Set(fileList(L).filter(f => f.startsWith(p)).map(f => f.slice(p.length).split('/')[0] + (f.slice(p.length).includes('/') ? '/' : '')))]; kids.forEach((k, i) => { const lastK = i === kids.length - 1; o.push(ind + (lastK ? '└── ' : '├── ') + k.replace(/\/$/, '')); if (k.endsWith('/')) rec(p + k, ind + (lastK ? '    ' : '│   ')); }); }; rec(pre, ''); return { out: o.join('\n') }; }
      const list = [...ents].sort(); if (/l/.test(flags)) return { out: 'total ' + list.length * 4 + '\n' + list.map(e => e.endsWith('/') ? `drwxr-xr-x 2 netops netops 4096 Dec  3 09:12 ${e.slice(0, -1)}` : `-rw-r--r-- 1 netops netops ${lpad((L.fs[pre + e] || '').length, 4)} Dec  3 09:12 ${e}`).join('\n') }; return { out: list.join('  ') };
    }
    case 'cat': case 'head': case 'tail': { const fl = a.filter(x => !x.startsWith('-')); if (!fl.length) return { out: input ?? '' }; const o = []; for (const f of fl) { const p = norm(L, f); if (L.fs[p] == null) return isDir(L, p) ? { err: `${c}: ${f}: Est un dossier`, code: 1 } : nf(f); let t = L.fs[p].replace(/\n$/, ''); if (/-n/.test(a.join(' ')) && c === 'cat') t = t.split('\n').map((l, i) => lpad(i + 1, 6) + '\t' + l).join('\n'); if (c !== 'cat') { const ls = t.split('\n'); t = (c === 'head' ? ls.slice(0, 10) : ls.slice(-10)).join('\n'); } o.push(t); } return { out: o.join('\n') }; }
    case 'wc': { const p = a.filter(x => !x.startsWith('-'))[0]; const t = p ? L.fs[norm(L, p)] : input; if (t == null) return nf(p); return { out: `${t.split('\n').length - 1} ${p || ''}` }; }
    case 'grep': { const fl = a.filter(x => x.startsWith('-')).join(''), args = a.filter(x => !x.startsWith('-')); if (!args.length) return { err: 'Utilisation : grep [OPTION]... MOTIFS [FICHIER]...', code: 2 }; let re; try { re = new RegExp(args[0], /i/.test(fl) ? 'i' : ''); } catch (e) { return { err: 'grep: motif invalide', code: 2 }; } const files = args.slice(1); const o = []; if (!files.length) { (input || '').split('\n').forEach(l => re.test(l) && o.push(l)); } else { const all = /r/.test(fl) ? fileList(L).filter(f => files.some(x => { const p = norm(L, x); return p === '' || p === '.' || f === p || f.startsWith(p + '/'); })) : files.map(x => norm(L, x)); for (const f of all) { if (L.fs[f] == null) return nf(f); L.fs[f].split('\n').forEach((l, i) => re.test(l) && o.push((all.length > 1 || /r/.test(fl) ? f + ':' : '') + (/n/.test(fl) ? (i + 1) + ':' : '') + l)); } } return { out: o.join('\n'), code: o.length ? 0 : 1 }; }
    case 'diff': { const [x, y] = a.filter(v => !v.startsWith('-')).map(v => norm(L, v)); if (L.fs[x] == null || L.fs[y] == null) return nf(L.fs[x] == null ? x : y); const dd = lcsDiff(L.fs[x].replace(/\n$/, '').split('\n'), L.fs[y].replace(/\n$/, '').split('\n')); const u = a.includes('-u'); const lines = u ? udiff(dd) : ndiff(dd); return { out: (u && lines.length ? [`--- ${x}`, `+++ ${y}`] : []).concat(lines).join('\n'), code: lines.length ? 1 : 0 }; }
    case 'mkdir': { for (const d of a.filter(x => !x.startsWith('-'))) { const p = norm(L, d); (L.dirs ||= []).includes(p) || L.dirs.push(p); } return { out: '' }; }
    case 'rm': { for (const f of a.filter(x => !x.startsWith('-'))) { const p = norm(L, f); if (L.fs[p] == null) return { err: `rm: impossible de supprimer '${f}': Aucun fichier ou dossier de ce type`, code: 1 }; delete L.fs[p]; } return { out: '' }; }
    case 'mv': case 'cp': { const [x, y] = a.filter(v => !v.startsWith('-')); if (!x || !y) return { err: `${c}: opérande manquant`, code: 1 }; const p = norm(L, x); let q = norm(L, y); if (L.fs[p] == null) return { err: `${c}: impossible d'évaluer '${x}': Aucun fichier ou dossier de ce type`, code: 1 }; if (isDir(L, q) && L.fs[q] == null) q = (q ? q + '/' : '') + p.split('/').pop(); const dir = q.includes('/') ? q.slice(0, q.lastIndexOf('/')) : ''; if (dir && !isDir(L, dir)) return { err: `${c}: impossible de créer '${y}': Aucun fichier ou dossier de ce type`, code: 1 }; L.fs[q] = L.fs[p]; if (c === 'mv' && q !== p) delete L.fs[p]; return { out: '' }; }
    case 'sed': return sed(L, a);
    case 'yamllint': { const o = []; for (const f of a.filter(x => !x.startsWith('-'))) { const p = norm(L, f); if (L.fs[p] == null) return nf(f); try { yparse(L.fs[p]); } catch (e) { if (!e.yaml) throw e; const pm = ymsg(e.yaml.msg).split('\n')[0].replace('mapping values are not allowed in this context', 'mapping values are not allowed here'); o.push(`${f}\n  ${pad(e.yaml.ln + ':' + e.yaml.col, 10)}error    syntax error: ${pm} (syntax)`); } } ev(L, 'yamllint', { files: a.filter(x => !x.startsWith('-')).map(f => norm(L, f)), n: o.length }); return { out: o.join('\n\n'), code: o.length ? 1 : 0 }; }
    case 'ansible-playbook': return ansiblePlaybook(S, a);
    case 'ansible': return ansibleAdhoc(S, a);
    case 'ansible-inventory': return ansibleInv(S, a);
    case 'ansible-doc': return ansibleDoc(a);
    case 'git': return git(S, a);
    case 'curl': return curl(S, a);
    case 'true': return { out: '' }; case 'false': return { out: '', code: 1 };
    default: return { err: `bash: ${c} : commande introuvable\n(tape « help » pour la liste des commandes de ce simulateur)`, code: 127 };
  }
}
function sed(L, a) {
  let inplace = false; const ex = []; const files = [];
  for (let i = 0; i < a.length; i++) { if (a[i] === '-i') inplace = true; else if (a[i] === '-e') ex.push(a[++i]); else if (a[i].startsWith('-')) continue; else if (!ex.length) ex.push(a[i]); else files.push(a[i]); }
  if (!ex.length) return { err: 'Utilisation : sed [OPTION]... {script} [fichier]...', code: 1 };
  const cmds = [];
  for (const e of ex) { const m = /^(\d+)?\s*s(.)(.*)$/.exec(e); const md = /^(\d+)(?:,(\d+))?d$/.exec(e); const mi = /^(\d+)([ia])\\?\s?(.*)$/.exec(e);
    if (md) { cmds.push({ k: 'd', a: +md[1], b: +(md[2] || md[1]) }); continue; }
    if (mi) { cmds.push({ k: mi[2], a: +mi[1], t: mi[3] }); continue; }
    if (!m) return { err: `sed: -e expression n°1, caractère 1: commande inconnue : « ${e[0]} »`, code: 1 };
    const d = m[2], parts = []; let cur = '', esc = false; for (const ch of m[3]) { if (esc) { cur += (ch === d ? '' : '\\') + ch; esc = false; } else if (ch === '\\') esc = true; else if (ch === d) { parts.push(cur); cur = ''; } else cur += ch; } parts.push(cur);
    if (parts.length < 3) return { err: `sed: -e expression n°1, caractère ${e.length}: commande « s » inachevée`, code: 1 };
    let re; try { re = new RegExp(parts[0].replace(/\\\(/g, '(').replace(/\\\)/g, ')'), parts[2].includes('g') ? 'g' : ''); } catch (x) { return { err: 'sed: expression régulière invalide', code: 1 }; }
    cmds.push({ k: 's', line: m[1] ? +m[1] : null, re, to: parts[1].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&') }); }
  if (!files.length) return { err: 'sed: aucun fichier (utilise : sed -i \'s/a/b/\' fichier)', code: 1 };
  const outs = [];
  for (const f of files) { const p = norm(L, f); if (L.fs[p] == null) return { err: `sed: impossible de lire ${f}: Aucun fichier ou dossier de ce type`, code: 2 };
    const hadNl = L.fs[p].endsWith('\n'); let ls = L.fs[p].replace(/\n$/, '').split('\n'); const res = [];
    ls.forEach((l, i) => { const n = i + 1; let del = false, pre = [], post = []; for (const c of cmds) { if (c.k === 's' && (c.line == null || c.line === n)) l = l.replace(c.re, c.to); else if (c.k === 'd' && n >= c.a && n <= c.b) del = true; else if (c.k === 'i' && n === c.a) pre.push(c.t); else if (c.k === 'a' && n === c.a) post.push(c.t); } res.push(...pre); if (!del) res.push(l); res.push(...post); });
    const txt = res.join('\n') + (hadNl ? '\n' : '');
    if (inplace) L.fs[p] = txt; else outs.push(txt.replace(/\n$/, '')); }
  return { out: outs.join('\n') };
}


// ================================================================ Ansible (ansible-core 2.20, collections cisco.ios, ansible.netcommon, netbox.netbox)
const MOD = {
  'cisco.ios.ios_vlans': 'vlans', 'cisco.ios.ios_config': 'config', 'cisco.ios.ios_command': 'command', 'cisco.ios.ios_interfaces': 'interfaces',
  'cisco.ios.ios_ntp_global': 'ntp', 'cisco.ios.ios_facts': 'facts',
  'ansible.builtin.debug': 'debug', 'ansible.builtin.ping': 'ping', 'ansible.netcommon.net_ping': 'ping', 'ansible.builtin.assert': 'assert', 'ansible.builtin.set_fact': 'set_fact',
};
// Noms courts : acceptés par ansible-core (résolution par collections/ansible.legacy), signalés par ansible-lint.
const SHORT = { ios_vlans: 'cisco.ios.ios_vlans', ios_config: 'cisco.ios.ios_config', ios_command: 'cisco.ios.ios_command', ios_interfaces: 'cisco.ios.ios_interfaces', ios_ntp_global: 'cisco.ios.ios_ntp_global', ios_facts: 'cisco.ios.ios_facts', debug: 'ansible.builtin.debug', ping: 'ansible.builtin.ping', assert: 'ansible.builtin.assert', set_fact: 'ansible.builtin.set_fact' };
const modOf = k => MOD[k] || MOD[SHORT[k]] || null;
const TASKKW = ['name', 'register', 'when', 'loop', 'ignore_errors', 'tags', 'vars', 'check_mode', 'diff', 'become', 'delegate_to', 'changed_when', 'failed_when', 'no_log', 'notify', 'run_once', 'environment'];
const PLAYKW = ['name', 'hosts', 'gather_facts', 'tasks', 'vars', 'serial', 'max_fail_percentage', 'connection', 'become', 'any_errors_fatal', 'tags', 'collections', 'handlers', 'pre_tasks', 'post_tasks', 'environment'];
const STATES = { vlans: ['merged', 'replaced', 'overridden', 'deleted', 'gathered', 'rendered'], ntp: ['merged', 'replaced', 'overridden', 'deleted', 'gathered', 'rendered'], interfaces: ['merged', 'replaced', 'overridden', 'deleted', 'gathered', 'rendered'] };
const COLL = [['ansible.netcommon', '8.1.0'], ['ansible.utils', '6.0.0'], ['cisco.ios', '11.1.0'], ['netbox.netbox', '3.22.0']];
const star = s => s + ' ' + '*'.repeat(Math.max(3, 79 - s.length));
const jsonA = (o, ind = 4) => JSON.stringify(o, null, ind);
// JSON sur une ligne au format de Python (json.dumps) : « , » et « : » suivis d'un espace, comme dans la sortie -v d'Ansible.
const pyJson = v => Array.isArray(v) ? '[' + v.map(pyJson).join(', ') + ']' : v && typeof v === 'object' ? '{' + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ': ' + pyJson(x)).join(', ') + '}' : JSON.stringify(v);
function connect(L, h, V) {
  let vv; try { vv = tmplVal({ c: V.ansible_connection, os: V.ansible_network_os, host: V.ansible_host, user: V.ansible_user, pwd: V.ansible_password }, V); } catch (e) { return { fail: `{"msg": "The field 'password' has an invalid value, which includes an undefined variable. The error was: ${e.message}"}` }; }
  const conn = vv.c, os = vv.os;
  if (!conn || /local|ssh/.test(conn) && !/network_cli|netconf|httpapi/.test(conn)) return { fail: `{"changed": false, "msg": "Connection type ${conn || 'ssh'} is not valid for this module"}` };
  if (!os) return { fail: '{"msg": "Unable to automatically determine host network os. Please manually configure ansible_network_os value for this host"}' };
  if (!/(^|\.)ios$/.test(os)) return { fail: `{"msg": "network os ${os} is not supported"}` };
  const addr = vv.host || h; const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === addr);
  if (!d) return { unreach: `{"changed": false, "msg": "ssh connect failed: ${/^\d/.test(addr) ? 'Connection timed out' : 'Failed to resolve hostname ' + addr + ': Name or service not known'}", "unreachable": true}` };
  if (vv.user !== d.user || String(vv.pwd) !== d.pwd) return { fail: `{"changed": false, "msg": "ssh connection failed: ssh connect failed: Failed to authenticate public key: Access denied for 'publickey'. Authentication that can continue: publickey,keyboard-interactive,password"}` };
  return { d };
}
function swSess(L, d) { return { L, rn: d.name, mode: 'priv', ctx: {}, via: `vty0 (10.0.0.5) by ${d.user}` }; }
function applyLines(L, d, lines, parents) { const S = swSess(L, d); S.mode = 'conf'; const errs = []; const run = l => { const r = swExec(S, l); if (r.bad || /^%\s*(Invalid|Incomplete|Ambiguous)/.test(r.out || '')) errs.push(`${l}\r\n${(r.out || '').split('\n').slice(-1)[0]}`); }; for (const p of parents || []) run(p); for (const l of lines) run(l); return errs; }
// Données « ressource » lues sur l'équipement (state: gathered) et commandes calculées (state: rendered / clé commands).
const vlanFacts = d => Object.keys(d.vlans).map(Number).sort((a, b) => a - b).map(id => ({ vlan_id: id, name: d.vlans[id], state: 'active', shutdown: 'disabled', mtu: 1500 }));
const ntpFacts = d => d.ntp.length ? { servers: d.ntp.map(s => ({ server: s })) } : {};
function vlanCmds(d, cfg, st) {
  const want = {}; for (const v of cfg) want[+v.vlan_id] = v.name != null ? String(v.name) : null; const o = [];
  if (st === 'deleted') { for (const id of Object.keys(want)) if (+id !== 1 && d.vlans[id] != null) o.push('no vlan ' + id); return o; }
  if (st === 'overridden') for (const id of Object.keys(d.vlans).map(Number)) if (id !== 1 && !(id in want)) o.push('no vlan ' + id);
  for (const [id, nm] of Object.entries(want)) { const cur = d.vlans[id]; if (st === 'rendered' || cur == null || (nm != null && cur !== nm)) { o.push('vlan ' + id); if (nm != null) o.push('name ' + nm); } }
  return o;
}
function ntpCmds(d, cfg, st) {
  const want = [].concat((cfg && cfg.servers) || []).map(s => String(s.server)); const o = [];
  if (st === 'deleted') { for (const s of d.ntp) o.push('no ntp server ' + s); return o; }
  if (st === 'overridden' || st === 'replaced') for (const s of d.ntp) if (!want.includes(s)) o.push('no ntp server ' + s);
  for (const s of want) if (st === 'rendered' || !d.ntp.includes(s)) o.push('ntp server ' + s);
  return o;
}
function backupName(h) { const d = new Date(), p = x => String(x).padStart(2, '0'); return `backup/${h}_config.${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}@${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
function modRun(L, task, d, V, opt) {
  const args = tmplVal(task.args == null ? {} : task.args, V);
  if (task.mod === 'debug') { if (args.msg !== undefined) return { ok: true, msg: args.msg }; if (args.var) { let v; try { v = evalE(args.var, V); } catch (e) { v = 'VARIABLE IS NOT DEFINED!'; } return { ok: true, var: [args.var, v] }; } return { ok: true, msg: 'Hello world!' }; }
  if (task.mod === 'ping') return { ok: true, ping: 'pong' };
  if (task.mod === 'set_fact') { for (const [k, v] of Object.entries(args)) V[k] = v; return { ok: true, changed: false }; }
  if (task.mod === 'assert') {
    const that = [].concat(args.that || []); if (!that.length) return { failed: true, msg: 'missing required arguments: that' };
    for (const t of that) { let ok; try { ok = typeof t === 'boolean' ? t : cond(String(t), V); } catch (e) { return { failed: true, msg: `The conditional check '${t}' failed. The error was: ${e.message}` }; } if (!ok) return { failed: true, assertion: String(t), evaluated_to: false, msg: args.fail_msg || args.msg || 'Assertion failed' }; }
    return { ok: true, changed: false, quiet: !!args.quiet, msg: args.success_msg || 'All assertions passed' };
  }
  if (task.mod === 'command') {
    const cmds = [].concat(args.commands || []); if (!cmds.length) return { failed: true, msg: 'missing required arguments: commands' };
    const S = swSess(L, d); const out = [];
    for (const c of cmds) { const line = typeof c === 'object' ? c.command : String(c); if (/^\s*conf(igure)?\b/i.test(line)) return { failed: true, msg: 'ios_command does not support running config mode commands.  Please use ios_config instead' }; const r = swExec(S, line); if (r.bad) return { failed: true, msg: `command timeout triggered, timeout value is 30 secs.\nSee the timeout setting options in the Network Debug and Troubleshooting Guide.` }; out.push(r.out || ''); }
    ev(L, 'show', { host: d.name, cmds: cmds.map(String), out });
    return { ok: true, changed: false, stdout: out, stdout_lines: out.map(o => o.split('\n')) };
  }
  if (task.mod === 'facts') {
    const f = { ansible_net_api: 'cliconf', ansible_net_gather_network_resources: [], ansible_net_gather_subset: ['default'], ansible_net_hostname: d.host, ansible_net_image: 'flash:packages.conf', ansible_net_model: d.model, ansible_net_operatingmode: 'autonomous', ansible_net_python_version: '3.12.3', ansible_net_serialnum: d.serial, ansible_net_system: 'ios', ansible_net_version: '17.12.04', ansible_network_resources: {} };
    for (const k of Object.keys(f)) V[k] = f[k]; ev(L, 'facts', { host: d.name, version: f.ansible_net_version });
    return { ok: true, changed: false, facts: f };
  }
  const before = cfgLines(d), keep = clone({ host: d.host, vlans: d.vlans, ntp: d.ntp, ifs: d.ifs, startup: d.startup });
  let extra = {}, saveIt = false;
  if (task.mod === 'vlans' || task.mod === 'ntp' || task.mod === 'interfaces') {
    const st = args.state || 'merged'; if (!STATES[task.mod].includes(st)) return { failed: true, msg: `value of state must be one of: ${STATES[task.mod].join(', ')}, got: ${st}` };
    if (st === 'gathered') return { ok: true, changed: false, gathered: task.mod === 'vlans' ? vlanFacts(d) : task.mod === 'ntp' ? ntpFacts(d) : Object.entries(d.ifs).filter(([, i]) => !i.svi).map(([n, i]) => ({ name: longIf(n), description: i.desc || undefined, enabled: !i.shut })) };
    if (task.mod === 'vlans') {
      const cfg = [].concat(args.config || []); for (const v of cfg) if (!v || v.vlan_id == null) return { failed: true, msg: 'missing required arguments: vlan_id found in config' };
      if (st !== 'deleted' && !cfg.length) return { failed: true, msg: `value of config parameter must not be empty for state ${st}` };
      const cmds = vlanCmds(d, cfg, st); if (st === 'rendered') return { ok: true, changed: false, rendered: cmds };
      const errs = applyLines(L, d, cmds.flatMap(c => c.startsWith('name ') ? [' ' + c] : [c]).map(x => x.trim()));
      if (errs.length) { Object.assign(d, clone(keep)); return { failed: true, msg: errs[0] }; } extra.commands = cmds;
    } else if (task.mod === 'ntp') {
      const cfg = args.config || {}; if (cfg.servers != null && !Array.isArray(cfg.servers)) return { failed: true, msg: "argument 'servers' is of type <class 'dict'> and we were unable to convert to list: <class 'dict'> cannot be converted to a list" };
      for (const s of [].concat(cfg.servers || [])) if (!s || !s.server) return { failed: true, msg: 'missing required arguments: server found in config -> servers' };
      const cmds = ntpCmds(d, cfg, st); if (st === 'rendered') return { ok: true, changed: false, rendered: cmds };
      const errs = applyLines(L, d, cmds); if (errs.length) { Object.assign(d, clone(keep)); return { failed: true, msg: errs[0] }; } extra.commands = cmds;
    } else {
      for (const c of [].concat(args.config || [])) { const n = normIf(c.name || ''); if (!n || !d.ifs[n]) return { failed: true, msg: `interface ${c.name} not found` }; if (st === 'rendered') continue; if (c.description != null) d.ifs[n].desc = String(c.description); else if (st === 'replaced' || st === 'overridden') d.ifs[n].desc = ''; if (c.enabled != null) d.ifs[n].shut = !c.enabled; }
      if (st === 'rendered') return { ok: true, changed: false, rendered: [].concat(args.config || []).flatMap(c => ['interface ' + longIf(normIf(c.name) || c.name), ...(c.description != null ? ['description ' + c.description] : []), ...(c.enabled === false ? ['shutdown'] : c.enabled ? ['no shutdown'] : [])]) };
    }
  } else if (task.mod === 'config') {
    let lines = args.lines != null ? [].concat(args.lines).map(String) : null;
    if (args.src) { const p = norm(L, args.src.startsWith('templates/') || L.fs[args.src] != null ? args.src : 'templates/' + args.src); if (L.fs[p] == null) return { failed: true, msg: `Could not find or access '${args.src}'\nSearched in:\n\t${HOME}/templates/${args.src}\n\t${HOME}/${args.src} on the Ansible Controller.\nIf you are using a module and expect the file to exist on the remote, see the remote_src option` }; try { lines = render(L.fs[p], V).split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim() && !/^!/.test(l.trim())); } catch (e) { return { failed: true, msg: e.undef ? `AnsibleUndefinedVariable: '${e.undef}' is undefined. '${e.undef}' is undefined` : e.message }; } }
    if (args.backup && !opt.check) { const f = backupName(d.host); if (!isDir(L, 'backup')) (L.dirs ||= []).push('backup'); L.fs[f] = runCfg(d) + '\n'; extra.backup_path = `${HOME}/${f}`; }
    if (lines && lines.length) { const errs = applyLines(L, d, lines, args.parents != null ? [].concat(args.parents) : []); if (errs.length) { Object.assign(d, clone(keep)); return { failed: true, msg: errs[0] }; } }
    const sw = args.save_when || 'never'; if (!['always', 'never', 'modified', 'changed'].includes(sw)) return { failed: true, msg: `value of save_when must be one of: always, never, modified, changed, got: ${sw}` };
    saveIt = sw;
    // diff_against : comparer la running-config à la startup-config (configuration non sauvegardée), sans rien modifier
    if (args.diff_against != null) { if (!['startup', 'running', 'intended'].includes(args.diff_against)) return { failed: true, msg: `value of diff_against must be one of: startup, intended, running, got: ${args.diff_against}` }; if (args.diff_against === 'startup') { const a0 = d.startup.split('\n'), b0 = cfgLines(d); const dd = lcsDiff(a0, b0); if (dd.some(x => x[0] !== ' ')) extra.diffOnly = ['--- startup-config', '+++ running-config', ...udiff(dd)]; } }
  }
  const after = cfgLines(d); let changed = after.join('\n') !== before.join('\n');
  if (saveIt && saveIt !== 'never') { const need = saveIt === 'always' || (saveIt === 'modified' && !saved(d)) || (saveIt === 'changed' && changed); if (need) { if (!opt.check) save(d); changed = true; } }
  if (opt.check) { Object.assign(d, clone(keep)); }
  else if (after.join('\n') !== before.join('\n')) { const S = swSess(L, d); emit(L, d.name, `%SYS-5-CONFIG_I: Configured from ${S.via}`); }
  L._dirty = false;
  return { changed, diff: after.join('\n') !== before.join('\n') ? ['--- before', '+++ after', ...udiff(lcsDiff(before, after))] : [], ...extra };
}
// Lit le playbook et vérifie sa structure comme ansible-playbook le fait avant d'exécuter quoi que ce soit.
function loadPlaybook(L, pf, label) {
  if (L.fs[pf] == null) return { err: `ERROR! the playbook: ${label} could not be found`, code: 1 };
  const pr = loadY(L, pf); if (pr.err) return { err: pr.err, code: 4 };
  const plays = pr.v; if (!Array.isArray(plays)) return { err: `ERROR! A playbook must be a list of plays, got a ${plays && typeof plays === 'object' ? 'dict' : 'string'} instead\n\nThe error appears to be in '${HOME}/${pf}': line 1, column 1, but may\nbe elsewhere in the file depending on the exact syntax problem.`, code: 4 };
  for (const pl of plays) {
    if (!pl || typeof pl !== 'object' || pl.hosts == null) return { err: `ERROR! the field 'hosts' is required but was not set`, code: 4 };
    for (const k of Object.keys(pl)) if (!PLAYKW.includes(k)) return { err: `ERROR! '${k}' is not a valid attribute for a Play\n\nThe error appears to be in '${HOME}/${pf}': line ${pl.__ln || 1}, column 3, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\n${offending(L.fs[pf], pl.__ln || 1, 3)}`, code: 4 };
    for (const t of pl.tasks || []) {
      const ks = Object.keys(t || {}).filter(k => !TASKKW.includes(k));
      const where = `\n\nThe error appears to be in '${HOME}/${pf}': line ${t && t.__ln || '?'}, column 7, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\n${offending(L.fs[pf], t && t.__ln, 7)}`;
      if (ks.length !== 1) return { err: `ERROR! ${ks.length ? 'conflicting action statements: ' + ks.join(', ') : 'no module/action detected in task.'}${where}`, code: 4 };
      if (!modOf(ks[0])) return { err: `ERROR! couldn't resolve module/action '${ks[0]}'. This often indicates a misspelling, missing collection, or incorrect module path.${where}`, code: 4 };
    }
  }
  return { plays };
}
function ansiblePlaybook(S, a, vaultPw) {
  const L = S.L; const opt = { check: false, diff: false, limit: null, inv: null, syntax: false, listHosts: false, vaultPw }; const files = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-C' || x === '--check') opt.check = true; else if (x === '-D' || x === '--diff') opt.diff = true; else if (x === '-CD' || x === '-DC') opt.check = opt.diff = true; else if (x === '-i' || x === '--inventory') opt.inv = a[++i]; else if (x.startsWith('--inventory=')) opt.inv = x.split('=')[1]; else if (x === '-l' || x === '--limit') opt.limit = a[++i]; else if (x.startsWith('--limit=')) opt.limit = x.split('=')[1]; else if (x === '--syntax-check') opt.syntax = true; else if (/^-v+$/.test(x)) opt.v = x.length - 1; else if (x === '--list-hosts') opt.listHosts = true; else if (x === '--list-tasks') opt.listTasks = true; else if (x === '-t' || x === '--tags') opt.tags = (a[++i] || '').split(','); else if (x === '--skip-tags') opt.skipTags = (a[++i] || '').split(','); else if (x.startsWith('--tags=')) opt.tags = x.slice(7).split(','); else if (/^-v+$/.test(x)) continue; else if (x === '--version') return { out: versionText() }; else if (x === '--ask-vault-pass' || x === '-J' || x === '--ask-vault-password') opt.askVault = true; else if (x === '--vault-password-file' || x === '--vault-pass-file') opt.vaultFile = a[++i]; else if (x.startsWith('-')) return { err: `usage: ansible-playbook [-h] [--version] [-v] [-k] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT] [-C] [-D]\n                        [-i INVENTORY] [--list-hosts] [-l SUBSET] [--syntax-check]\n                        playbook [playbook ...]\nansible-playbook: error: unrecognized arguments: ${x}`, code: 2 }; else files.push(x); }
  if (!files.length) return { err: 'usage: ansible-playbook [-h] [--version] [-v] [-i INVENTORY] [--check] [--diff] [--limit SUBSET] playbook [playbook ...]\nansible-playbook: error: the following arguments are required: playbook', code: 2 };
  if (opt.askVault && opt.vaultPw == null) return askSecret(S, 'Vault password: ', pw => ansiblePlaybook(S, a, pw));
  if (opt.vaultFile) { const p = norm(L, opt.vaultFile); if (L.fs[p] == null) return { err: `ERROR! The vault password file ${HOME}/${p} was not found`, code: 1 }; opt.vaultPw = L.fs[p].split('\n')[0]; }
  AU.setVault(opt.vaultPw ?? null);
  try { return playbookRun(S, a, opt, files); } finally { AU.setVault(null); }
}
function playbookRun(S, a, opt, files) {
  const L = S.L;
  const pf = norm(L, files[0]); const lp = loadPlaybook(L, pf, files[0]); if (lp.err) return lp;
  const plays = lp.plays;
  if (opt.syntax) { ev(L, 'syntax', { file: pf, ok: true }); return { out: `\nplaybook: ${files[0]}` }; }
  const invF = norm(L, opt.inv || cfgInv(L));
  const ir = inventory(L, invF); if (ir.err) return { out: ir.err + '\n[WARNING]: provided hosts list is empty, only localhost is available. Note that the implicit localhost does not match \'all\'', code: 0 };
  const inv = ir.inv; const o = opt.v ? [`Using ${HOME}/ansible.cfg as config file`] : []; const recap = {}; const run = { file: pf, check: opt.check, diff: opt.diff, hosts: {}, t: Date.now(), limit: opt.limit || null };
  const tagsOf = t => [].concat(t.tags || []).map(String); const keep = t => { const tg = tagsOf(t); if (tg.includes('always')) return !(opt.skipTags || []).some(x => tg.includes(x)); if (opt.tags && !opt.tags.includes('all') && !opt.tags.some(x => tg.includes(x))) return false; if (opt.skipTags && opt.skipTags.some(x => tg.includes(x))) return false; return true; };
  if (opt.listTasks) { const out = ['', `playbook: ${files[0]}`]; plays.forEach((pl, k) => { out.push('', `  play #${k + 1} (${pl.hosts}): ${pl.name || pl.hosts}\tTAGS: []`, '    tasks:'); for (const t of (pl.tasks || []).filter(keep)) { const mk = Object.keys(t).find(x => !TASKKW.includes(x)); out.push(`      ${t.name || mk}\tTAGS: [${tagsOf(t).join(', ')}]`); } }); return { out: out.join('\n') }; }
  if (opt.listHosts) { const out = ['', `playbook: ${files[0]}`]; for (const pl of plays) { let { hosts } = pattern(inv, pl.hosts); if (opt.limit) { const lm = pattern(inv, opt.limit).hosts; hosts = hosts.filter(h => lm.includes(h)); } out.push('', `  play #${plays.indexOf(pl) + 1} (${pl.hosts}): ${pl.name || pl.hosts}\tTAGS: []`, `    pattern: ['${pl.hosts}']`, `    hosts (${hosts.length}):`, ...hosts.map(h => '      ' + h)); } return { out: out.join('\n') }; }
  for (const pl of plays) {
    let { hosts, bad } = pattern(inv, pl.hosts);
    for (const b of bad) o.push(`[WARNING]: Could not match supplied host pattern, ignoring: ${b}`);
    if (opt.limit) { const lm = pattern(inv, opt.limit).hosts; hosts = hosts.filter(h => lm.includes(h)); }
    if (!hosts.length) { o.push('', star(`PLAY [${pl.name || pl.hosts}]`), 'skipping: no hosts matched'); continue; }
    // serial : par vagues (entier ou pourcentage), max_fail_percentage : arrêt du play au-delà du seuil
    let size = hosts.length; if (pl.serial != null) { const sv = String(pl.serial); size = /%$/.test(sv) ? Math.max(1, Math.floor(hosts.length * parseFloat(sv) / 100)) : Math.max(1, parseInt(sv, 10) || hosts.length); }
    const batches = []; for (let i = 0; i < hosts.length; i += size) batches.push(hosts.slice(i, i + size));
    const HV = {}; let stop = false;
    for (const h of hosts) { try { HV[h] = { ...hostVars(L, inv, h), ...(pl.vars || {}), ansible_check_mode: opt.check, ansible_diff_mode: opt.diff }; } catch (e) { if (e.yamlFile) return { err: e.yamlFile, code: 4 }; throw e; } }
    for (const batch of batches) {
      if (stop) break;
      o.push('', star(`PLAY [${pl.name || pl.hosts}]`));
      for (const h of batch) recap[h] ||= { ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 };
      const alive = Object.fromEntries(batch.map(h => [h, true])); const devOf = {};
      for (const t of (pl.tasks || []).filter(keep)) {
        const mk = Object.keys(t).find(k => !TASKKW.includes(k)); const task = { mod: modOf(mk), args: t[mk] };
        if (!batch.some(h => alive[h])) break;
        o.push('', star(`TASK [${t.name || mk}]`));
        for (const h of batch) {
          if (!alive[h]) continue; const V = HV[h];
          if (t.when != null) { let ok; try { ok = [].concat(t.when).every(w => typeof w === 'boolean' ? w : cond(String(w), V)); } catch (e) { o.push(`fatal: [${h}]: FAILED! => {"msg": "The conditional check '${t.when}' failed. The error was: ${e.message}"}`); recap[h].failed++; alive[h] = false; continue; } if (!ok) { o.push(`skipping: [${h}]`); recap[h].skipped++; continue; } }
          const local = ['debug', 'assert', 'set_fact'].includes(task.mod);
          if (!local && !devOf[h]) { const c = connect(L, h, V); L.st.contact[c.d ? c.d.name : (Object.values(L.R).find(r => r.kind === 'sw' && r.name === h) || {}).name || h] = c.d ? 'ok' : 'fail'; if (c.unreach) { o.push(`fatal: [${h}]: UNREACHABLE! => ${c.unreach}`); recap[h].unreachable++; alive[h] = false; continue; } if (c.fail) { o.push(`fatal: [${h}]: FAILED! => ${c.fail}`); recap[h].failed++; alive[h] = false; continue; } devOf[h] = c.d; }
          let items; try { items = t.loop != null ? tmplVal(t.loop, V) : [undefined]; } catch (e) { o.push(`fatal: [${h}]: FAILED! => {"msg": "'${e.undef || e.message}' is undefined"}`); recap[h].failed++; alive[h] = false; continue; }
          let anyCh = false, fail = null; const diffs = []; let last = null;
          for (const it of [].concat(items)) { const V2 = it === undefined ? V : { ...V, item: it }; let r; try { r = modRun(L, task, devOf[h] || {}, V2, opt); } catch (e) { r = { failed: true, msg: e.undef ? `Task failed: Finalization of task args for '${mk}' failed: Error while resolving value for '${Object.keys(t[mk] || {})[0] || mk}': '${e.undef}' is undefined` : e.message }; }
            last = r; if (r.failed) { fail = r; break; } if (r.changed) { anyCh = true; diffs.push(...(r.diff || [])); } else if (r.diffOnly) diffs.push(...r.diffOnly); }
          if (t.changed_when === false || t.changed_when === 'false') anyCh = false;
          if (fail) {
            const body = fail.assertion != null ? jsonA({ assertion: fail.assertion, changed: false, evaluated_to: false, msg: fail.msg }) : `{"changed": false, "msg": ${JSON.stringify(fail.msg)}}`;
            o.push(`fatal: [${h}]: FAILED! => ${body}`);
            if (t.ignore_errors) { o.push('...ignoring'); recap[h].ignored++; recap[h].ok++; if (t.register) V[t.register] = { failed: true, changed: false, msg: fail.msg }; continue; }
            recap[h].failed++; alive[h] = false; continue;
          }
          if (t.register) V[t.register] = { changed: anyCh, failed: false, ...(last.stdout ? { stdout: last.stdout, stdout_lines: last.stdout_lines } : {}), ...(last.gathered ? { gathered: last.gathered } : {}), ...(last.rendered ? { rendered: last.rendered } : {}), ...(last.commands ? { commands: last.commands } : {}), ...(last.facts ? { ansible_facts: last.facts } : {}) };
          if (opt.diff && diffs.length) o.push(...diffs.map(l => l === '@@' ? '' : l));
          if (task.mod === 'debug') { o.push(`ok: [${h}] => {`, last.var ? `    "${last.var[0]}": ${JSON.stringify(last.var[1], null, 4).split('\n').join('\n    ')}` : `    "msg": ${JSON.stringify(last.msg, null, 4).split('\n').join('\n    ')}`, '}'); recap[h].ok++; continue; }
          if (task.mod === 'assert') { if (last.quiet) o.push(`ok: [${h}]`); else o.push(`ok: [${h}] => {`, '    "changed": false,', `    "msg": ${JSON.stringify(last.msg)}`, '}'); recap[h].ok++; continue; }
          const vres = opt.v ? ' => ' + pyJson({ changed: anyCh, ...(last.commands ? { commands: last.commands } : {}), ...(last.gathered ? { gathered: last.gathered } : {}), ...(last.rendered ? { rendered: last.rendered } : {}), ...(last.stdout ? { stdout: last.stdout } : {}), ...(last.backup_path ? { backup_path: last.backup_path } : {}) }) : '';
          o.push(`${anyCh ? 'changed' : 'ok'}: [${h}]${vres}`); recap[h].ok++; if (anyCh) recap[h].changed++;
        }
      }
      const failedN = batch.filter(h => recap[h].failed || recap[h].unreachable).length;
      if (pl.max_fail_percentage != null && failedN * 100 / batch.length > +pl.max_fail_percentage) { o.push('', 'NO MORE HOSTS LEFT ' + '*'.repeat(61)); stop = true; }
      else if (pl.any_errors_fatal && failedN) { o.push('', 'NO MORE HOSTS LEFT ' + '*'.repeat(61)); stop = true; }
    }
  }
  o.push('', star('PLAY RECAP'));
  for (const [h, r] of Object.entries(recap)) { o.push(`${pad(h, 27)}: ok=${pad(r.ok, 4)} changed=${pad(r.changed, 4)} unreachable=${pad(r.unreachable, 4)} failed=${pad(r.failed, 4)} skipped=${pad(r.skipped, 4)} rescued=${pad(r.rescued, 4)} ignored=${r.ignored}`); run.hosts[h] = r; }
  L.st.runs.push(run);
  return { out: o.join('\n').replace(/^\n/, ''), code: Object.values(recap).some(r => r.failed || r.unreachable) ? 2 : 0 };
}
function argsKV(s) { const o = {}; const re = /(\w+)=(?:'([^']*)'|"([^"]*)"|(\S+))/g; let m; while ((m = re.exec(s))) o[m[1]] = m[2] ?? m[3] ?? m[4]; return o; }
function versionText() { return `ansible [core 2.20.1]\n  config file = ${HOME}/ansible.cfg\n  configured module search path = ['/home/netops/.ansible/plugins/modules', '/usr/share/ansible/plugins/modules']\n  ansible python module location = /home/netops/.local/lib/python3.12/site-packages/ansible\n  ansible collection location = /home/netops/.ansible/collections:/usr/share/ansible/collections\n  executable location = /home/netops/.local/bin/ansible\n  python version = 3.12.3 (main, Nov  6 2025, 13:44:16) [GCC 13.3.0] (/usr/bin/python3)\n  jinja version = 3.1.6\n  pyyaml version = 6.0.2 (with libyaml v0.2.5)`; }
function ansibleAdhoc(S, a) {
  const L = S.L; let pat = null, mod = 'command', arg = '', invF = null, check = false;
  if (a.includes('--version')) return { out: versionText() };
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-m' || x === '--module-name') mod = a[++i]; else if (x === '-a' || x === '--args') arg = a[++i] || ''; else if (x === '-i' || x === '--inventory') invF = a[++i]; else if (x === '-C' || x === '--check') check = true; else if (/^-v+$/.test(x)) continue; else if (x.startsWith('-')) return { err: `usage: ansible [-h] [--version] [-v] [-b] [-i INVENTORY] [-C] [-D] [-m MODULE_NAME] [-a MODULE_ARGS] pattern\nansible: error: unrecognized arguments: ${x}`, code: 2 }; else pat = x; }
  if (!pat) return { err: 'usage: ansible [-h] [-i INVENTORY] [-m MODULE_NAME] [-a MODULE_ARGS] pattern\nansible: error: the following arguments are required: pattern', code: 2 };
  const ir = inventory(L, norm(L, invF || cfgInv(L))); if (ir.err) return { out: ir.err + `\n[WARNING]: Could not match supplied host pattern, ignoring: ${pat}`, code: 0 };
  const inv = ir.inv; const { hosts, bad } = pattern(inv, pat); const o = bad.map(b => `[WARNING]: Could not match supplied host pattern, ignoring: ${b}`);
  if (!hosts.length) { o.push('[WARNING]: No hosts matched, nothing to do'); L.st.adhoc.push({ pat, mod, res: {} }); return { out: o.join('\n') }; }
  const m = modOf(mod); if (!m) return { err: `ERROR! couldn't resolve module/action '${mod}'. This often indicates a misspelling, missing collection, or incorrect module path.`, code: 1 };
  if (mod === 'command' || mod === 'shell' || mod === 'ansible.builtin.command') return { err: 'Sur un équipement réseau, le module command de Linux ne sert à rien : utilise -m cisco.ios.ios_command -a "commands=\'show vlan brief\'".', code: 1 };
  const res = {};
  for (const h of hosts) { let V; try { V = hostVars(L, inv, h); } catch (e) { if (e.yamlFile) return { err: e.yamlFile, code: 4 }; throw e; }
    const c = connect(L, h, V); L.st.contact[c.d ? c.d.name : h] = c.d ? 'ok' : 'fail';
    if (c.unreach) { o.push(`${h} | UNREACHABLE! => ${jsonA(JSON.parse(c.unreach))}`); res[h] = 'unreachable'; continue; }
    if (c.fail) { o.push(`${h} | FAILED! => ${jsonA(JSON.parse(c.fail))}`); res[h] = 'failed'; continue; }
    if (m === 'ping') { o.push(`${h} | SUCCESS => {\n    "changed": false,\n    "ping": "pong"\n}`); res[h] = 'ok'; continue; }
    const kv = argsKV(arg); let args = kv;
    if (m === 'command') args = { commands: [kv.commands || arg.replace(/^commands=/, '').replace(/^['"]|['"]$/g, '')] };
    else if (m === 'config') { args = { ...kv }; if (kv.lines) args.lines = [kv.lines]; }
    else if (m === 'vlans' || m === 'ntp' || m === 'interfaces') args = { state: kv.state || 'gathered' };
    const r = modRun(L, { mod: m, args }, c.d, V, { check });
    if (r.failed) { o.push(`${h} | FAILED! => {\n    "changed": false,\n    "msg": ${JSON.stringify(r.msg)}\n}`); res[h] = 'failed'; continue; }
    const body = { changed: !!r.changed };
    if (r.facts) body.ansible_facts = r.facts; if (r.stdout) { body.stdout = r.stdout; body.stdout_lines = r.stdout_lines; } if (r.gathered) body.gathered = r.gathered; if (r.commands) body.commands = r.commands;
    const ord = r.facts ? { ansible_facts: body.ansible_facts, changed: body.changed } : body;
    o.push(`${h} | ${r.changed ? 'CHANGED' : 'SUCCESS'} => ${jsonA(ord)}`); res[h] = 'ok';
  }
  L.st.adhoc.push({ pat, mod: m, res, args: arg });
  return { out: o.join('\n') };
}
function ansibleInv(S, a) {
  const L = S.L; let invF = null; for (let i = 0; i < a.length; i++) if (a[i] === '-i' || a[i] === '--inventory') invF = a[++i];
  if (!a.some(x => ['--graph', '--list', '--host', '-y', '--yaml'].includes(x))) return { err: 'usage: ansible-inventory [-h] [--version] [-v] [-i INVENTORY] [--list] [--host HOST] [--graph] [-y] [group]\nansible-inventory: error: No action selected, at least one of --host, --graph or --list needs to be specified.', code: 2 };
  const vp = vaultPassFrom(S, a); if (vp.err) return vp; AU.setVault(vp.pw ?? null);
  const file = norm(L, invF || cfgInv(L));
  const ir = inventory(L, file); if (ir.err) { if (a.includes('--graph')) return { out: ir.err + '\n@all:\n  |--@ungrouped:' }; if (a.includes('--list')) return { err: ir.err, out: '{\n    "_meta": {\n        "hostvars": {}\n    },\n    "all": {\n        "children": [\n            "ungrouped"\n        ]\n    }\n}' }; return { out: ir.err }; }
  const inv = ir.inv;
  if (a.includes('--host')) { const h = a[a.indexOf('--host') + 1]; if (!inv.hosts[h]) return { err: `ERROR! You must pass a single valid host to --host parameter`, code: 1 }; try { const V = hostVars(L, inv, h); const shown = Object.fromEntries(Object.entries(V).filter(([k]) => !['groups', 'group_names', 'inventory_hostname'].includes(k)).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0)); ev(L, 'inv-host', { host: h, vars: clone(shown) }); return { out: jsonA(shown) }; } catch (e) { return { err: e.yamlFile, code: 1 }; } }
  if (a.includes('--list')) { const o = { _meta: { hostvars: {} } }; for (const [g, G0] of Object.entries(inv.groups)) o[g] = { ...(G0.hosts.length && g !== 'all' ? { hosts: G0.hosts } : {}), ...(G0.kids ? { children: G0.kids } : {}) }; o.all.children = ['ungrouped', ...Object.keys(inv.groups).filter(g => inv.groups[g].parent === 'all' && g !== 'ungrouped')]; for (const h of Object.keys(inv.hosts)) o._meta.hostvars[h] = inv.hosts[h].vars; ev(L, 'inv-list', { hosts: Object.keys(inv.hosts) }); return { out: jsonA(o) }; }
  const o = ['@all:']; const rec = (g, dp) => { const G0 = inv.groups[g]; const ind = '  |'.repeat(dp); for (const k of [...(G0.kids || [])].sort()) { o.push(`${ind}--@${k}:`); rec(k, dp + 1); } for (const h of [...G0.hosts].sort()) o.push(`${ind}--${h}`); };
  const top = Object.keys(inv.groups).filter(g => inv.groups[g].parent === 'all'); top.sort((x, y) => (x !== 'ungrouped') - (y !== 'ungrouped') || x.localeCompare(y));
  for (const g of top) { o.push(`  |--@${g}:`); rec(g, 2); }
  ev(L, 'inv-graph', { groups: Object.fromEntries(Object.keys(inv.groups).map(g => [g, inv.members(g)])), file });
  return { out: o.join('\n') };
}
const DOC = {
  'cisco.ios.ios_vlans': 'Resource module to configure VLANs.\n\nOPTIONS (= is mandatory):\n\n- config\n        A dictionary of VLANs options\n        elements: dict  type: list\n        - vlan_id   (int, mandatory)  ID of the VLAN. Range 1-4094\n        - name      (str)             Ascii name of the VLAN\n        - state     (str)             active | suspend\n        - shutdown  (str)             enabled | disabled\n\n- state\n        The state the configuration should be left in\n        choices: [merged, replaced, overridden, deleted, rendered, gathered, parsed]\n        default: merged\n          merged     : ajoute ou modifie, ne supprime rien\n          replaced   : remplace entièrement les VLAN cités\n          overridden : la liste devient LA vérité, le reste est supprimé\n          gathered   : lit la configuration de l\'équipement (rien n\'est modifié)\n          rendered   : calcule les commandes sans se connecter',
  'cisco.ios.ios_ntp_global': 'Resource module to configure NTP.\n\nOPTIONS (= is mandatory):\n\n- config\n        A dict of ntp configuration\n        type: dict\n        - servers   (list)  liste de { server, prefer, version, vrf, key_id }\n        - peers, access_group, authenticate, source, update_calendar …\n\n- state\n        choices: [merged, replaced, overridden, deleted, rendered, gathered, parsed]\n        default: merged',
  'cisco.ios.ios_config': 'Manage Cisco IOS configuration sections (idempotent : compare avec la running-config).\n\nOPTIONS:\n\n- lines       liste de lignes de configuration\n- parents     ligne(s) parentes (ex. interface GigabitEthernet1/0/1)\n- src         template Jinja2 (cherché dans templates/)\n- backup      true : copie la running-config dans backup/ avant de modifier\n- save_when   always | never (défaut) | modified | changed\n                modified : sauvegarde si running-config ≠ startup-config',
  'cisco.ios.ios_command': 'Run commands on remote devices running Cisco IOS (lecture : show …).\n\nOPTIONS:\n\n= commands    liste de commandes\n- wait_for    conditions à attendre dans la sortie\n\nRETURN VALUES: stdout (liste), stdout_lines (liste de listes)',
  'cisco.ios.ios_interfaces': 'Resource module to configure interfaces.\n\nOPTIONS:\n\n- config      liste de { name, description, enabled, mtu, speed, duplex }\n- state       merged | replaced | overridden | deleted | gathered | rendered',
  'cisco.ios.ios_facts': 'Collect facts from remote devices running Cisco IOS.\n\nOPTIONS:\n\n- gather_subset               all | min | hardware | config | interfaces (défaut : min)\n- gather_network_resources    vlans, interfaces, ntp_global …\n\nFAITS : ansible_net_hostname, ansible_net_version, ansible_net_model, ansible_net_serialnum …',
  'ansible.builtin.assert': 'Asserts given expressions are true.\n\nOPTIONS:\n\n= that         liste d\'expressions (Jinja2, sans accolades) qui doivent être vraies\n- fail_msg     message en cas d\'échec\n- success_msg  message en cas de succès\n- quiet        true : n\'affiche pas le détail en cas de succès',
  'ansible.builtin.debug': 'Print statements during execution.\n\nOPTIONS:\n\n- msg   texte à afficher\n- var   nom de variable à afficher',
  'netbox.netbox.nb_inventory': 'NetBox inventory source (plugin d\'inventaire).\n\nLe fichier doit se terminer par netbox_inventory.yml ou netbox_inventory.yaml.\n\nOPTIONS:\n\n- api_endpoint            URL de NetBox (ou variable NETBOX_API)\n- token                   jeton d\'API (ou variable NETBOX_TOKEN)\n- validate_certs          vérifier le certificat (défaut : true)\n- config_context          récupérer les contextes de configuration (défaut : true)\n- flatten_config_context  remonter les clés du contexte au niveau des variables d\'hôte (défaut : false)\n- group_by                site, role, platform, status, tags …\n- group_names_raw         false (défaut) : groupes nommés <critère>_<valeur>, ex. site_siege\n- query_filters           filtres de l\'API, ex. - role: access',
};
function ansibleDoc(a) { const t = a.includes('-t') ? a[a.indexOf('-t') + 1] : null; const m = a.filter((x, i) => !x.startsWith('-') && a[i - 1] !== '-t')[0]; if (a.includes('-l') || a.includes('--list')) return { out: Object.keys(DOC).filter(k => t === 'inventory' ? k.endsWith('_inventory') : !k.endsWith('_inventory')).map(k => pad(k, 32) + DOC[k].split('\n')[0]).join('\n') }; if (!m) return { err: 'ERROR! Incorrect options passed', code: 5 }; const k = Object.keys(DOC).find(x => x === m || x.endsWith('.' + m)); return k ? { out: `> ${k.toUpperCase()}  (/home/netops/.ansible/collections/ansible_collections/${k.split('.').slice(0, 2).join('/')}/plugins/${k.endsWith('_inventory') ? 'inventory' : 'modules'}/${k.split('.').pop()}.py)\n\n${DOC[k]}` } : { err: `[WARNING]: module ${m} not found in:\n/home/netops/.ansible/plugins/modules:/usr/share/ansible/plugins/modules:/home/netops/.local/lib/python3.12/site-packages/ansible/modules`, code: 1 }; }
function ansibleGalaxy(S, a) {
  if (a[0] === 'collection' && a[1] === 'list') { const w = Math.max(...COLL.map(c => c[0].length)); return { out: `\n# /home/netops/.ansible/collections/ansible_collections\n${pad('Collection', w)} Version\n${'-'.repeat(w)} -------\n${COLL.map(([n, v]) => pad(n, w) + ' ' + v).join('\n')}` }; }
  if (a[0] === 'collection' && a[1] === 'install') return { out: 'Starting galaxy collection install process\nNothing to do. All requested collections are already installed. If you want to reinstall them, consider using `--force`.' };
  return { err: 'usage: ansible-galaxy [-h] [--version] [-v] TYPE ...\n(ici : ansible-galaxy collection list | collection install -r requirements.yml)', code: 2 };
}
function ansibleConfig(S, a) {
  const L = S.L;
  if (a[0] === 'dump' && a.includes('--only-changed')) { const c = L.fs['ansible.cfg']; if (c == null) return { out: 'CONFIG_FILE() = None' }; const o = [`CONFIG_FILE() = ${HOME}/ansible.cfg`]; const inv = /^\s*inventory\s*=\s*(\S+)/m.exec(c); if (inv) o.push(`DEFAULT_HOST_LIST(${HOME}/ansible.cfg) = ['${HOME}/${inv[1]}']`); if (/host_key_checking\s*=\s*False/i.test(c)) o.push(`HOST_KEY_CHECKING(${HOME}/ansible.cfg) = False`); return { out: o.join('\n') }; }
  if (a[0] === 'view') return L.fs['ansible.cfg'] != null ? { out: L.fs['ansible.cfg'].replace(/\n$/, '') } : { err: 'ERROR! The provided configuration file is missing or not accessible: /etc/ansible/ansible.cfg', code: 1 };
  return { err: 'usage: ansible-config [-h] [--version] [-v] {list,dump,view,init,validate} ...\n(ici : ansible-config dump --only-changed | ansible-config view)', code: 2 };
}
// ansible-lint : règles les plus fréquentes du profil « production » (syntaxe, FQCN, noms, YAML).
function ansibleLint(S, a) {
  const L = S.L; let files = a.filter(x => !x.startsWith('-')).map(f => norm(L, f));
  if (!files.length) files = fileList(L).filter(f => /\.ya?ml$/.test(f) && !/^(group_vars|host_vars)\//.test(f) && (() => { try { const v = yparse(L.fs[f]); return Array.isArray(v) && v.some(p => p && p.hosts != null); } catch (e) { return false; } })());
  const V = []; const add = (rule, msg, file, ln, det) => V.push({ rule, msg, file, ln, det });
  for (const f of files) {
    if (L.fs[f] == null) return { err: `CRITICAL Failed to load ${f}: No such file or directory`, code: 2 };
    const raw = L.fs[f].split('\n');
    raw.forEach((l, i) => { if (/\s+$/.test(l) && l.trim()) add('yaml[trailing-spaces]', 'Trailing spaces', f, i + 1); const m = /:\s+(yes|no|Yes|No|True|False|on|off)\s*(#.*)?$/.exec(l); if (m) add('yaml[truthy]', 'Truthy value should be one of [false, true]', f, i + 1); });
    let v; try { v = yparse(L.fs[f]); } catch (e) { add('load-failure[yaml]', 'Failed to load YAML file', f, e.yaml ? e.yaml.ln : 1, e.yaml ? ymsg(e.yaml.msg) : e.message); continue; }
    if (!Array.isArray(v)) continue;
    for (const pl of v) {
      if (!pl || typeof pl !== 'object') continue;
      if (!pl.name) add('name[play]', 'All plays should be named.', f, pl.__ln || 1);
      else if (/^[a-zà-ÿ]/.test(pl.name)) add('name[casing]', 'All names should start with an uppercase letter.', f, pl.__ln || 1, `Play: ${pl.name}`);
      for (const t of pl.tasks || []) {
        const mk = Object.keys(t || {}).find(k => !TASKKW.includes(k)); if (!mk) continue;
        if (!modOf(mk)) { add('syntax-check[specific]', `couldn't resolve module/action '${mk}'. This often indicates a misspelling, missing collection, or incorrect module path.`, f, t.__ln || 1); continue; }
        if (SHORT[mk]) { const b = SHORT[mk].startsWith('ansible.builtin.'); add(b ? 'fqcn[action-core]' : 'fqcn[action]', b ? `Use FQCN for builtin module actions (${mk}).` : `Use FQCN for module actions, such \`${SHORT[mk]}\`.`, f, t.__ln || 1, b ? `Use \`${SHORT[mk]}\` or \`ansible.legacy.${mk}\` instead.` : `Action \`${mk}\` is not FQCN.`); }
        if (!t.name) add('name[missing]', 'All tasks should be named.', f, t.__ln || 1, `Task/Handler: ${mk}`);
        else if (/^[a-zà-ÿ]/.test(t.name)) add('name[casing]', 'All names should start with an uppercase letter.', f, t.__ln || 1, `Task/Handler: ${t.name}`);
      }
    }
  }
  ev(L, 'lint', { files, n: V.length });
  if (!V.length) return { out: `\nPassed: 0 failure(s), 0 warning(s) in ${files.length} files processed of ${files.length} encountered. Last profile that met the validation criteria was 'production'.` };
  const o = [`WARNING  Listing ${V.length} violation(s) that are fatal`]; for (const x of V) o.push(`${x.rule}: ${x.msg}`, `${x.file}:${x.ln}${x.det ? ' ' + x.det : ''}`, '');
  const tags = { 'yaml[': 'formatting yaml', 'fqcn[': 'formatting', 'name[': 'idiom', 'syntax': 'core unskippable', 'load-': 'core unskippable' };
  const sum = {}; for (const x of V) { const r = x.rule.split('[')[0]; sum[r] = (sum[r] || 0) + 1; }
  o.push('Read documentation for instructions on how to ignore specific rule violations.', '', '# Rule Violation Summary', '', ...Object.entries(sum).map(([r, n]) => `${lpad(n, 3)} ${r} profile:${r === 'yaml' ? 'basic' : r === 'name' ? 'basic' : r === 'fqcn' ? 'production' : 'min'} tags:${Object.entries(tags).find(([k]) => (r + '[').startsWith(k) || r.startsWith(k))?.[1] || 'idiom'}`), '');
  o.push(`Failed: ${V.length} failure(s), 0 warning(s) in ${files.length} files processed of ${files.length} encountered. Last profile that met the validation criteria was '${V.some(x => /^(syntax|load)/.test(x.rule)) ? 'none' : 'min'}'.`);
  return { out: o.join('\n'), code: 2 };
}
// ================================================================ Git
function git(S, a) {
  const L = S.L, G0 = L.git; if (!G0) return { err: 'fatal: not a git repository (or any of the parent directories): .git', code: 128 };
  const sub = a[0], rest = a.slice(1);
  const head = () => G0.commits.length ? G0.commits[G0.commits.length - 1].files : {};
  const short = c => c.id.slice(0, 7), full = c => (c.id + 'e4c19a0f2b7d83a65c0e1f94b2d7a83c6e05b1').slice(0, 40);
  const lines = t => t == null ? [] : t.replace(/\n$/, '').split('\n');
  const blob = t => { let h = 0; for (const ch of String(t ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(16).padStart(7, '0').slice(0, 7); };
  const ahead = () => G0.commits.length - G0.pushed;
  const track = () => ahead() > 0 ? `Your branch is ahead of 'origin/main' by ${ahead()} commit${ahead() > 1 ? 's' : ''}.\n  (use "git push" to publish your local commits)\n` : 'Your branch is up to date with \'origin/main\'.\n';
  const gdate = t => { const d = new Date(t), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], z = -d.getTimezoneOffset(), p = x => String(x).padStart(2, '0'); return `${D[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getFullYear()} ${z < 0 ? '-' : '+'}${p(Math.floor(Math.abs(z) / 60))}${p(Math.abs(z) % 60)}`; };
  const st = () => { const H = head(), I = G0.index, W = L.fs; const staged = [], unstaged = [], untracked = []; for (const f of new Set([...Object.keys(H), ...Object.keys(I)])) { if (!(f in I)) staged.push(['deleted', f]); else if (!(f in H)) staged.push(['new file', f]); else if (H[f] !== I[f]) staged.push(['modified', f]); } for (const f of Object.keys(I)) { if (!(f in W)) unstaged.push(['deleted', f]); else if (W[f] !== I[f]) unstaged.push(['modified', f]); } for (const f of Object.keys(W)) if (!(f in I)) untracked.push(f); return { staged, unstaged, untracked }; };
  switch (sub) {
    case 'status': { const s = st(); const o = ['On branch main', track().replace(/\n$/, '')]; if (s.staged.length || s.unstaged.length || s.untracked.length) o.push(''); if (s.staged.length) o.push('Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)', ...s.staged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`), ''); if (s.unstaged.length) o.push('Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)', '  (use "git restore <file>..." to discard changes in working directory)', ...s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`), ''); if (s.untracked.length) o.push('Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...s.untracked.map(f => '\t' + f), ''); if (!s.staged.length && !s.unstaged.length && !s.untracked.length) o.push('', 'nothing to commit, working tree clean'); else if (!s.staged.length) o.push(s.unstaged.length ? 'no changes added to commit (use "git add" and/or "git commit -a")' : 'nothing added to commit but untracked files present (use "git add" to track)'); return { out: o.join('\n') }; }
    case 'add': { const fs = rest.filter(x => !x.startsWith('-')); const all = rest.includes('-A') || rest.includes('--all') || fs.includes('.'); const targets = all ? [...new Set([...Object.keys(L.fs), ...Object.keys(G0.index)])] : fs.map(f => norm(L, f)).flatMap(p => L.fs[p] != null || G0.index[p] != null ? [p] : [...Object.keys(L.fs), ...Object.keys(G0.index)].filter(f => f.startsWith(p + '/'))); if (!targets.length) return { err: `fatal: pathspec '${fs[0] || ''}' did not match any files`, code: 128 }; for (const f of targets) { if (f in L.fs) G0.index[f] = L.fs[f]; else delete G0.index[f]; } return { out: '' }; }
    case 'commit': { let msg = null; for (let i = 0; i < rest.length; i++) { if (rest[i] === '-m') msg = rest[++i]; else if (rest[i] === '-am' || rest[i] === '-a') { for (const f of Object.keys(G0.index)) { if (f in L.fs) G0.index[f] = L.fs[f]; else delete G0.index[f]; } if (rest[i] === '-am') msg = rest[++i]; } } if (!msg) return { err: 'Ce simulateur n\'ouvre pas d\'éditeur : utilise git commit -m "message"', code: 1 }; const s = st(); if (!s.staged.length) return { out: `On branch main\n${track()}\n${s.unstaged.length ? 'Changes not staged for commit:\n' + s.unstaged.map(([k, f]) => `\t${pad(k + ':', 12)}${f}`).join('\n') + '\n\nno changes added to commit (use "git add" and/or "git commit -a")' : s.untracked.length ? 'nothing added to commit but untracked files present (use "git add" to track)' : 'nothing to commit, working tree clean'}`, code: 1 };
      const H = head(); let ins = 0, del = 0;
      // Détection des renommages, comme Git : un fichier supprimé et un fichier créé dont le contenu est similaire à 50 % ou plus.
      const ren = []; const gone = s.staged.filter(([k]) => k === 'deleted').map(([, f]) => f), born = s.staged.filter(([k]) => k === 'new file').map(([, f]) => f);
      for (const g of gone) { let best = null; for (const b of born) { if (ren.some(r => r[1] === b)) continue; const a = lines(H[g]), c = lines(G0.index[b]); const same = lcsDiff(a, c).filter(x => x[0] === ' ').length, sim = Math.round(100 * same / Math.max(a.length, c.length, 1)); if (sim >= 50 && (!best || sim > best[2])) best = [g, b, sim]; } if (best) ren.push(best); }
      const pairs = s.staged.map(([k, f]) => { const r = ren.find(x => x[1] === f); if (r) return [H[r[0]], G0.index[f]]; if (ren.some(x => x[0] === f)) return null; return [H[f], G0.index[f]]; }).filter(Boolean);
      for (const [x0, y0] of pairs) for (const x of lcsDiff(lines(x0), lines(y0))) { if (x[0] === '+') ins++; else if (x[0] === '-') del++; }
      const id = Array.from({ length: 40 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); G0.commits.push({ id, msg, files: clone(G0.index), t: Date.now() });
      const n = s.staged.length - ren.length; return { out: `[main ${id.slice(0, 7)}] ${msg}\n ${n} file${n > 1 ? 's' : ''} changed${ins ? `, ${ins} insertion${ins > 1 ? 's' : ''}(+)` : ''}${del ? `, ${del} deletion${del > 1 ? 's' : ''}(-)` : ''}${ren.map(([a0, b0, p]) => `\n rename ${a0} => ${b0} (${p}%)`).join('')}${born.filter(f => !ren.some(r => r[1] === f)).map(f => `\n create mode 100644 ${f}`).join('')}${gone.filter(f => !ren.some(r => r[0] === f)).map(f => `\n delete mode 100644 ${f}`).join('')}` }; }
    case 'log': { const n = rest.find(x => /^-\d+$/.test(x)); const patch = rest.includes('-p') || rest.includes('--patch'); const list = G0.commits.slice().reverse().slice(0, n ? +n.slice(1) : undefined);
      const pdiff = c => { const i = G0.commits.indexOf(c), P = i > 0 ? G0.commits[i - 1].files : {}; const o = []; for (const f of [...new Set([...Object.keys(P), ...Object.keys(c.files)])].sort()) { if (P[f] === c.files[f]) continue; const nw = !(f in P), gone = !(f in c.files); o.push(`diff --git a/${f} b/${f}`, ...(nw ? ['new file mode 100644'] : gone ? ['deleted file mode 100644'] : []), `index ${nw ? '0000000' : blob(P[f])}..${gone ? '0000000' : blob(c.files[f])}${nw || gone ? '' : ' 100644'}`, nw ? '--- /dev/null' : `--- a/${f}`, gone ? '+++ /dev/null' : `+++ b/${f}`, ...udiff(lcsDiff(lines(P[f]), lines(c.files[f])))); } return o.join('\n'); };
      return { out: list.map((c) => { const k = G0.commits.length - 1 - G0.commits.indexOf(c); const ref = k === 0 ? (ahead() ? ' (HEAD -> main)' : ' (HEAD -> main, origin/main)') : (G0.commits.indexOf(c) === G0.pushed - 1 && ahead() ? ' (origin/main)' : ''); return rest.includes('--oneline') ? `${short(c)}${ref} ${c.msg}` : `commit ${full(c)}${ref}\nAuthor: ${c.author || 'Quentin <netops@aurora-sport.fr>'}\nDate:   ${gdate(c.t)}\n\n    ${c.msg}\n${patch && G0.commits.indexOf(c) > 0 ? '\n' + pdiff(c) + '\n' : ''}`; }).join('\n').replace(/\n$/, '') }; }
    case 'revert': { if (st().staged.length || st().unstaged.length) return { err: 'error: your local changes would be overwritten by revert.\nhint: commit your changes or stash them to proceed.\nfatal: revert failed', code: 128 };
      const ref = rest.find(x => !x.startsWith('-')) || 'HEAD'; let i = G0.commits.length - 1; const m = /^HEAD(~(\d+))?$/.exec(ref); if (m) i -= +(m[2] || 0); else i = G0.commits.findIndex(c => c.id.startsWith(ref)); if (i <= 0) return { err: i === 0 ? 'error: commit has no parent: impossible de revenir sur le commit initial dans ce simulateur' : `fatal: bad revision '${ref}'`, code: 128 };
      const c = G0.commits[i], P = G0.commits[i - 1].files, H = head(), nf = clone(H); let ins = 0, del = 0; const touched = [];
      for (const f of new Set([...Object.keys(P), ...Object.keys(c.files)])) { if (P[f] === c.files[f]) continue; if (H[f] !== c.files[f]) return { err: `error: could not revert ${short(c)}... ${c.msg}\nhint: after resolving the conflicts, mark the corrected paths\nhint: with 'git add <paths>' or 'git rm <paths>'`, code: 1 }; touched.push(f); for (const x of lcsDiff(lines(c.files[f]), lines(P[f]))) { if (x[0] === '+') ins++; else if (x[0] === '-') del++; } if (f in P) nf[f] = P[f]; else delete nf[f]; }
      for (const f of touched) { if (f in nf) L.fs[f] = nf[f]; else delete L.fs[f]; } G0.index = clone(nf);
      const id = Array.from({ length: 40 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); const msg = `Revert "${c.msg}"`; G0.commits.push({ id, msg, files: clone(nf), t: Date.now() });
      return { out: `[main ${id.slice(0, 7)}] ${msg}\n ${touched.length} file${touched.length > 1 ? 's' : ''} changed${ins ? `, ${ins} insertion${ins > 1 ? 's' : ''}(+)` : ''}${del ? `, ${del} deletion${del > 1 ? 's' : ''}(-)` : ''}` }; }
    case 'diff': { const cached = rest.includes('--cached') || rest.includes('--staged'); const only = rest.filter(x => !x.startsWith('-')).map(f => norm(L, f)); const A = cached ? head() : G0.index, B = cached ? G0.index : L.fs; const o = []; for (const f of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) { if (only.length && !only.includes(f)) continue; if (!cached && !(f in A)) continue; if (A[f] === B[f]) continue; const nw = !(f in A), gone = !(f in B); o.push(`diff --git a/${f} b/${f}`, ...(nw ? ['new file mode 100644'] : gone ? ['deleted file mode 100644'] : []), `index ${nw ? '0000000' : blob(A[f])}..${gone ? '0000000' : blob(B[f])}${nw || gone ? '' : ' 100644'}`, nw ? '--- /dev/null' : `--- a/${f}`, gone ? '+++ /dev/null' : `+++ b/${f}`, ...udiff(lcsDiff(lines(A[f]), lines(B[f])))); } return { out: o.join('\n') }; }
    case 'restore': case 'checkout': { const fs = rest.filter(x => !x.startsWith('-') && x !== '--').map(f => norm(L, f)); if (rest.includes('--staged')) { for (const f of fs) { const H = head(); if (f in H) G0.index[f] = H[f]; else delete G0.index[f]; } return { out: '' }; } for (const f of fs) { if (!(f in G0.index)) return { err: `error: pathspec '${f}' did not match any file(s) known to git`, code: 1 }; L.fs[f] = G0.index[f]; } return { out: sub === 'checkout' && fs.length ? `Updated ${fs.length} path${fs.length > 1 ? 's' : ''} from the index` : '' }; }
    case 'push': { if (G0.commits.length <= G0.pushed) return { out: 'Everything up-to-date' }; const k = G0.commits.length - G0.pushed, from = G0.commits[G0.pushed - 1], to = G0.commits[G0.commits.length - 1]; G0.pushed = G0.commits.length; const obj = 3 * k + 2; return { out: `Enumerating objects: ${obj}, done.\nCounting objects: 100% (${obj}/${obj}), done.\nDelta compression using up to 4 threads\nCompressing objects: 100% (${2 * k}/${2 * k}), done.\nWriting objects: 100% (${2 * k + 1}/${2 * k + 1}), 412 bytes | 412.00 KiB/s, done.\nTotal ${2 * k + 1} (delta 1), reused 0 (delta 0), pack-reused 0\nTo gitlab.aurora.local:netops/reseau.git\n   ${from ? short(from) : '0000000'}..${short(to)}  main -> main` }; }
    case 'pull': return { out: 'Already up to date.' };
    case 'mv': { const [x, y] = rest.filter(v => !v.startsWith('-')).map(f => norm(L, f)); if (!x || !y) return { err: 'usage: git mv [<options>] <source>... <destination>', code: 129 }; if (!(x in G0.index)) return { err: `fatal: not under version control, source=${x}, destination=${y}`, code: 128 }; if (L.fs[x] == null) return { err: `fatal: bad source, source=${x}, destination=${y}`, code: 128 }; L.fs[y] = L.fs[x]; delete L.fs[x]; G0.index[y] = L.fs[y]; delete G0.index[x]; return { out: '' }; }
    case 'show': { const c = G0.commits[G0.commits.length - 1]; const P = G0.commits[G0.commits.length - 2]; const pf = P ? P.files : {}; const o = [`commit ${full(c)} (HEAD -> main${ahead() ? '' : ', origin/main'})`, `Author: ${c.author || 'Quentin <netops@aurora-sport.fr>'}`, `Date:   ${gdate(c.t)}`, '', '    ' + c.msg, '']; for (const f of [...new Set([...Object.keys(pf), ...Object.keys(c.files)])].sort()) { if (pf[f] === c.files[f]) continue; const nw = !(f in pf), gone = !(f in c.files); o.push(`diff --git a/${f} b/${f}`, ...(nw ? ['new file mode 100644'] : gone ? ['deleted file mode 100644'] : []), `index ${nw ? '0000000' : blob(pf[f])}..${gone ? '0000000' : blob(c.files[f])}${nw || gone ? '' : ' 100644'}`, nw ? '--- /dev/null' : `--- a/${f}`, gone ? '+++ /dev/null' : `+++ b/${f}`, ...udiff(lcsDiff(lines(pf[f]), lines(c.files[f])))); } return { out: o.join('\n') }; }
    default: return { err: `git: '${sub || ''}' is not a git command. See 'git --help'.\n(Commandes gérées ici : status, diff, add, mv, commit, log, show, revert, restore, push.)`, code: 1 };
  }
}

// ================================================================ curl / RESTCONF
function curl(S, a) {
  const L = S.L; let m = 'GET', user = null, url = null, data = null, insecure = false, inc = false, outF = null, fail = false; const H = {};
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-X' || x === '--request') m = (a[++i] || '').toUpperCase(); else if (x === '-u' || x === '--user') user = a[++i]; else if (x === '-H' || x === '--header') { const h = a[++i] || ''; const k = h.indexOf(':'); if (k > 0) H[h.slice(0, k).trim().toLowerCase()] = h.slice(k + 1).trim(); } else if (x === '-d' || x === '--data' || x === '--data-raw') { data = a[++i]; if (m === 'GET') m = 'POST'; } else if (x === '-k' || x === '--insecure') insecure = true; else if (x === '-i' || x === '--include') inc = true; else if (x === '-o' || x === '--output') outF = a[++i]; else if (x === '-f' || x === '--fail') fail = true; else if (/^-[sSkivf]+$/.test(x)) { if (x.includes('k')) insecure = true; if (x.includes('i')) inc = true; if (x.includes('f')) fail = true; } else if (x === '-G' || x === '--get') m = 'GET'; else if (!x.startsWith('-')) url = x; }
  if (!url) return { err: 'curl: no URL specified!\ncurl: try \'curl --help\' for more information', code: 2 };
  const um = /^(https?):\/\/([^/:?#]+)(?::\d+)?(\/[^?#]*)?(?:\?([^#]*))?/.exec(url); if (!um) return { err: `curl: (3) URL using bad/illegal format or missing URL`, code: 3 };
  if (um[2] === NB_HOST) return nbCurl(S, { m, url, um, H, data, inc, outF, fail });
  const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === um[2]);
  if (!d) return { err: `curl: (28) Failed to connect to ${um[2]} port 443 after 10000 ms: Timeout was reached`, code: 28 };
  if (um[1] === 'http') return { err: `curl: (7) Failed to connect to ${um[2]} port 80 after 3 ms: Couldn't connect to server`, code: 7 };
  if (!insecure) return { err: `curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. (Certificat auto-signé du switch : ajoute -k en labo.)`, code: 60 };
  const path = um[3] || '/'; const json = /json/.test(H.accept || '');
  const rec = { host: d.name, m, path, code: 0 };
  const resp = (code, body, extra = '') => { rec.code = code; L.st.api.push(rec); const st = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 415: 'Unsupported Media Type' }[code]; const head = `HTTP/1.1 ${code} ${st}\nServer: openresty\nDate: ${new Date().toUTCString()}\n${code === 204 ? 'Content-Length: 0' : `Content-Type: application/yang-data+${json ? 'json' : 'xml'}\nTransfer-Encoding: chunked`}\nConnection: keep-alive\nCache-Control: private, no-cache, must-revalidate, proxy-revalidate\nPragma: no-cache${extra}\n`; return { out: (inc ? head + '\n' : '') + (body || ''), code: code >= 400 ? 22 : 0 }; };
  const errB = (tag, msg) => json ? JSON.stringify({ errors: { error: [{ 'error-tag': tag, 'error-type': 'application', 'error-message': msg }] } }, null, 2) : `<errors xmlns="urn:ietf:params:xml:ns:yang:ietf-restconf">\n  <error>\n    <error-tag>${tag}</error-tag>\n    <error-message>${msg}</error-message>\n  </error>\n</errors>`;
  if (!user) return resp(401, errB('access-denied', 'authentication required (-u utilisateur:motdepasse)'));
  const [u, p] = user.split(':'); if (u !== d.user || p !== d.pwd) return resp(401, errB('access-denied', 'access denied'));
  if (!/^\/restconf/.test(path)) return resp(404, errB('invalid-value', 'uri path not found (les ressources commencent par /restconf/data/…)'));
  const toXml = (o, ind = '') => Object.entries(o).map(([k, v]) => Array.isArray(v) ? v.map(x => `${ind}<${k}>\n${toXml(x, ind + '  ')}\n${ind}</${k}>`).join('\n') : v && typeof v === 'object' ? `${ind}<${k.split(':').pop()}>\n${toXml(v, ind + '  ')}\n${ind}</${k.split(':').pop()}>` : `${ind}<${k}>${v}</${k}>`).join('\n');
  const out = o => json ? JSON.stringify(o, null, 2) : toXml(o);
  const ifObj = (n, i) => ({ name: longIf(n), description: i.desc || undefined, type: n.startsWith('Vl') ? 'iana-if-type:propVirtual' : 'iana-if-type:ethernetCsmacd', enabled: !i.shut });
  const clean = o => JSON.parse(JSON.stringify(o));
  const seg = path.replace(/^\/restconf\/data\/?/, '');
  if (path === '/restconf' || path === '/restconf/') return resp(200, out({ 'ietf-restconf:restconf': { data: {}, operations: {}, 'yang-library-version': '2016-06-21' } }));
  if (!seg) return resp(400, errB('invalid-value', 'précise une ressource, par exemple ietf-interfaces:interfaces'));
  let mm;
  if (seg === 'ietf-interfaces:interfaces' || seg === 'ietf-interfaces:interfaces/interface') { if (m !== 'GET') return resp(405, errB('operation-not-supported', 'method not allowed on this resource')); return resp(200, out(clean({ 'ietf-interfaces:interfaces': { interface: Object.entries(d.ifs).map(([n, i]) => ifObj(n, i)) } }))); }
  if ((mm = /^ietf-interfaces:interfaces\/interface=([^/]+)(\/description)?$/.exec(seg))) {
    const name = decodeURIComponent(mm[1]); const n = normIf(name); const i = n && d.ifs[n];
    if (!i || longIf(n) !== name) return resp(404, errB('invalid-value', `uri keypath not found${/%2F/i.test(mm[1]) ? '' : ' (dans une URL, le « / » du nom d\'interface s\'écrit %2F)'}`));
    if (m === 'GET') return resp(200, out(clean(mm[2] ? { 'ietf-interfaces:description': i.desc } : { 'ietf-interfaces:interface': ifObj(n, i) })));
    if (m === 'PATCH' || m === 'PUT') {
      if (!/yang-data\+json|application\/json/.test(H['content-type'] || '')) return resp(415, errB('invalid-value', 'Content-Type attendu : application/yang-data+json'));
      let body; try { body = JSON.parse(data || ''); } catch (e) { return resp(400, errB('malformed-message', 'JSON invalide : ' + e.message.replace(/ in JSON.*$/, ''))); }
      const obj = mm[2] ? { description: body['ietf-interfaces:description'] ?? body.description } : (body['ietf-interfaces:interface'] || body.interface || (Array.isArray(body['ietf-interfaces:interface']) ? body['ietf-interfaces:interface'][0] : null));
      if (!obj || typeof obj !== 'object') return resp(400, errB('malformed-message', 'objet attendu : {"ietf-interfaces:interface": {…}}'));
      if (obj.name && obj.name !== longIf(n)) return resp(400, errB('invalid-value', 'le nom dans le corps ne correspond pas à l\'URL'));
      const before = runCfg(d); if (obj.description != null) i.desc = String(obj.description); else if (m === 'PUT') i.desc = ''; if (obj.enabled != null) i.shut = !obj.enabled;
      if (runCfg(d) !== before) emit(L, d.name, `%DMI-5-CONFIG_I: Configured from NETCONF/RESTCONF by ${u}, transaction-id 42${L.st.api.length}`);
      return resp(204, '');
    }
    if (m === 'DELETE' && mm[2]) { const before = runCfg(d); i.desc = ''; if (runCfg(d) !== before) { changed(`no description`, longIf(n)); return resp(204, ''); } return resp(404, errB('data-missing', 'uri keypath not found')); }
    return resp(405, errB('operation-not-supported', `méthode ${m} non gérée ici`));
  }
  // Modèle natif Cisco-IOS-XE : nom d'hôte et VLAN, en lecture et en écriture (POST crée, PUT remplace, PATCH fusionne, DELETE supprime).
  const body = () => { if (!/yang-data\+json|application\/json/.test(H['content-type'] || '')) return { err: resp(415, errB('invalid-value', 'Content-Type attendu : application/yang-data+json')) }; try { return { v: JSON.parse(data || '') }; } catch (e) { return { err: resp(400, errB('malformed-message', 'JSON invalide : ' + e.message.replace(/ in JSON.*$/, ''))) }; } };
  function changed(what, ctx) { emit(L, d.name, `%DMI-5-CONFIG_I: Configured from NETCONF/RESTCONF by ${u}, transaction-id 42${L.st.api.length}`); (d.cfglog ||= []).push({ user: u, line: 'NETCONF/RESTCONF', cmds: [ctx ? ctx : null, what].filter(Boolean) }); }
  if (seg === 'Cisco-IOS-XE-native:native/hostname') {
    if (m === 'GET') return resp(200, out({ 'Cisco-IOS-XE-native:hostname': d.host }));
    if (m === 'PATCH' || m === 'PUT') { const b = body(); if (b.err) return b.err; const h = b.v['Cisco-IOS-XE-native:hostname'] ?? b.v.hostname; if (typeof h !== 'string' || !/^[A-Za-z][\w-]{0,62}$/.test(h)) return resp(400, errB('invalid-value', 'invalid value for: hostname')); if (h !== d.host) { d.host = h; changed('hostname ' + h); } return resp(204, ''); }
    return resp(405, errB('operation-not-supported', 'hostname ne se supprime pas : utilise PATCH'));
  }
  if (seg === 'Cisco-IOS-XE-native:native/vlan' || seg === 'Cisco-IOS-XE-native:native/vlan/vlan-list' || seg === 'Cisco-IOS-XE-native:native/vlan/Cisco-IOS-XE-vlan:vlan-list') {
    const list = () => Object.keys(d.vlans).filter(x => +x !== 1).map(id => ({ id: +id, name: d.vlans[id] }));
    if (m === 'GET') return resp(200, out({ 'Cisco-IOS-XE-native:vlan': { 'Cisco-IOS-XE-vlan:vlan-list': list() } }));
    if (m === 'POST' || m === 'PATCH') { const b = body(); if (b.err) return b.err; const items = [].concat(b.v['Cisco-IOS-XE-vlan:vlan-list'] || (b.v['Cisco-IOS-XE-native:vlan'] || {})['Cisco-IOS-XE-vlan:vlan-list'] || []); if (!items.length || items.some(x => !x || vlanIdOk(x.id) == null)) return resp(400, errB('invalid-value', 'objet attendu : {"Cisco-IOS-XE-vlan:vlan-list": [{"id": 40, "name": "CAMERAS"}]}'));
      if (m === 'POST' && items.some(x => d.vlans[x.id] != null)) return resp(409, errB('data-exists', 'object already exists: /native/vlan/vlan-list[id=\'' + items.find(x => d.vlans[x.id] != null).id + '\']'));
      for (const x of items) { d.vlans[x.id] = x.name != null ? String(x.name) : (d.vlans[x.id] || 'VLAN' + String(x.id).padStart(4, '0')); changed('name ' + d.vlans[x.id], 'vlan ' + x.id); }
      return resp(m === 'POST' ? 201 : 204, '', m === 'POST' ? `\nLocation: https://${d.mgmt}/restconf/data/Cisco-IOS-XE-native:native/vlan/Cisco-IOS-XE-vlan:vlan-list=${items[0].id}` : '');
    }
    return resp(405, errB('operation-not-supported', `méthode ${m} : vise un VLAN précis (…/vlan-list=40)`));
  }
  if ((mm = /^Cisco-IOS-XE-native:native\/vlan\/(?:Cisco-IOS-XE-vlan:)?vlan-list=(\d+)$/.exec(seg))) {
    const id = +mm[1]; if (vlanIdOk(id) == null) return resp(400, errB('invalid-value', `invalid value for: id`));
    if (m === 'GET') return d.vlans[id] != null && id !== 1 ? resp(200, out({ 'Cisco-IOS-XE-vlan:vlan-list': { id, name: d.vlans[id] } })) : resp(404, errB('invalid-value', 'uri keypath not found'));
    if (m === 'DELETE') { if (id === 1) return resp(400, errB('invalid-value', '%Default VLAN 1 may not be deleted.')); if (d.vlans[id] == null) return resp(404, errB('data-missing', 'uri keypath not found')); delete d.vlans[id]; changed('no vlan ' + id); return resp(204, ''); }
    if (m === 'PUT' || m === 'PATCH') { const b = body(); if (b.err) return b.err; const x = [].concat(b.v['Cisco-IOS-XE-vlan:vlan-list'] || [])[0]; if (!x || +x.id !== id) return resp(400, errB('invalid-value', 'l\'identifiant du corps doit correspondre à l\'URL (vlan-list=' + id + ')')); const nm = x.name != null ? String(x.name) : m === 'PUT' ? 'VLAN' + String(id).padStart(4, '0') : (d.vlans[id] || 'VLAN' + String(id).padStart(4, '0')); const created = d.vlans[id] == null; if (d.vlans[id] !== nm) { d.vlans[id] = nm; changed('name ' + nm, 'vlan ' + id); } return resp(created && m === 'PUT' ? 201 : 204, ''); }
    return resp(405, errB('operation-not-supported', `méthode ${m} non gérée ici`));
  }
  if (seg === 'Cisco-IOS-XE-native:native/ntp') return resp(200, out({ 'Cisco-IOS-XE-native:ntp': { 'Cisco-IOS-XE-ntp:server': { 'server-list': d.ntp.map(ip => ({ 'ip-address': ip })) } } }));
  return resp(404, errB('invalid-value', /^ietf-interfaces:interfaces\/interface=/.test(seg) ? 'uri keypath not found (dans une URL, le « / » du nom d\'interface s\'écrit %2F)' : 'uri keypath not found'));
}


// ================================================================ curl vers NetBox (API REST, JSON compact comme le vrai serveur)
function nbCurl(S, q) {
  const L = S.L, { m, um, H, inc, outF, fail } = q;
  if (!L.nb) return { err: `curl: (6) Could not resolve host: ${NB_HOST}`, code: 6 };
  if (um[1] === 'http') return { out: (inc ? `HTTP/1.1 301 Moved Permanently\nServer: nginx\nLocation: https://${NB_HOST}${um[3] || '/'}\n\n` : '') + '<html>\r\n<head><title>301 Moved Permanently</title></head>\r\n<body>\r\n<center><h1>301 Moved Permanently</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>' };
  const query = {}; for (const kv of String(um[4] || '').split('&').filter(Boolean)) { const [k, v = ''] = kv.split('='); const key = decodeURIComponent(k), val = decodeURIComponent(v.replace(/\+/g, ' ')); query[key] = query[key] == null ? val : [].concat(query[key], val); }
  const path = um[3] || '/';
  const r = nbApi(L.nb, { m, path, query, auth: H.authorization || '' });
  ev(L, 'nb-api', { m, path, query, code: r.code });
  const st = { 200: 'OK', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed' }[r.code] || 'OK';
  if (fail && r.code >= 400) return { err: `curl: (22) The requested URL returned error: ${r.code}`, code: 22 };
  const body = /^\/api\//.test(path) ? JSON.stringify(r.body) : '<!DOCTYPE html>\n<html lang="en">… (interface web de NetBox : ajoute /api/ au chemin pour parler à l\'API)';
  const head = `HTTP/1.1 ${r.code} ${st}\nServer: nginx\nDate: ${new Date().toUTCString()}\nContent-Type: application/json\nContent-Length: ${body.length}\nConnection: keep-alive\nAllow: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, TRACE\nAPI-Version: 4.4\nVary: HX-Request, Cookie, Origin\nX-Content-Type-Options: nosniff\nReferrer-Policy: same-origin\nCross-Origin-Opener-Policy: same-origin\n`;
  if (outF) { const p = norm(L, outF); if (!writeF(L, p, body + '\n')) return { err: `curl: (23) Failure writing output to destination, passed ${body.length} returned 0`, code: 23 }; return { out: inc ? head : '' }; }
  return { out: (inc ? head + '\n' : '') + body };
}

// ================================================================ gnmic (gNMI, gRPC sur TLS, port 9339 sur IOS XE)
// IOS XE n'accepte que l'encodage JSON_IETF : « -e json_ietf » est obligatoire.
function gnmiVal(d, path) {
  const m = /^\/?interfaces\/interface\[name=([^\]]+)\]\/(state|config)(?:\/(.+))?$/.exec(path);
  const h = s => { let x = 7; for (const c of s) x = (x * 33 + c.charCodeAt(0)) >>> 0; return x; };
  if (m) { const n = normIf(m[1]), i = n && d.ifs[n]; if (!i || longIf(n) !== m[1]) return null;
    const hc = k => h(d.name + n + k); const counters = { 'in-octets': String(9e8 + hc('io') % 7e8), 'in-unicast-pkts': String(4e6 + hc('iu') % 3e6), 'in-broadcast-pkts': String(1200 + hc('ib') % 900), 'in-multicast-pkts': String(36000 + hc('im') % 9000), 'in-discards': '0', 'in-errors': '0', 'out-octets': String(6e8 + hc('oo') % 5e8), 'out-unicast-pkts': String(3e6 + hc('ou') % 2e6), 'out-discards': '0', 'out-errors': '0', 'last-clear': '2026-11-06T08:00:12.000000+00:00' };
    const state = { name: longIf(n), type: 'iana-if-type:ethernetCsmacd', mtu: 1500, description: i.desc, enabled: !i.shut, 'admin-status': i.shut ? 'DOWN' : 'UP', 'oper-status': i.shut ? 'DOWN' : 'UP', counters };
    const config = { name: longIf(n), type: 'iana-if-type:ethernetCsmacd', mtu: 1500, description: i.desc, enabled: !i.shut };
    const obj = m[2] === 'state' ? state : config; if (!m[3]) return obj; const leaf = m[3].split('/').reduce((o, k) => o == null ? undefined : o[k], obj); return leaf === undefined ? null : leaf; }
  if (/^\/?system\/(config|state)\/hostname$/.test(path)) return d.host;
  if (/^\/?system\/state\/software-version$/.test(path)) return '17.12.04';
  return null;
}
function gnmic(S, a) {
  const L = S.L; let addr = null, user = null, pwd = null, tls = null, enc = 'json', cmd = null; const paths = [];
  for (let i = 0; i < a.length; i++) { const x = a[i];
    if (x === '-a' || x === '--address') addr = a[++i]; else if (x === '-u' || x === '--username') user = a[++i]; else if (x === '-p' || x === '--password') pwd = a[++i];
    else if (x === '--insecure') tls = 'none'; else if (x === '--skip-verify') tls = 'skip'; else if (x === '--tls-ca') { tls = 'ca'; i++; } else if (x === '-e' || x === '--encoding') enc = (a[++i] || '').toLowerCase();
    else if (x === '--path') paths.push(a[++i] || ''); else if (x === '--version' || x === 'version') return { out: 'version : 0.42.1\n commit : 6c2b9f1\n   date : 2025-10-07T11:52:19Z\n gitURL : https://github.com/openconfig/gnmic\n   docs : https://gnmic.openconfig.net' };
    else if (/^(get|capabilities|subscribe|set)$/.test(x) && !cmd) cmd = x; else if (x === '--mode' || x === '--stream-mode' || x === '--sample-interval' || x === '--update-path' || x === '--update-value' || x === '--port') i++;
    else if (x.startsWith('-')) return { err: `Error: unknown flag: ${x}`, code: 1 }; }
  if (!cmd) return { out: 'run gnmic --help to see available commands\n\nUsage:\n  gnmic [command]\n\nAvailable Commands:\n  capabilities query targets gnmi capabilities\n  get          run gnmi get on targets\n  set          run gnmi set on targets\n  subscribe    subscribe to gnmi updates on targets' };
  if (!addr) return { err: 'Error: no targets found', code: 1 };
  const [host, port = '57400'] = addr.split(':'); const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === host);
  const tgt = `${host}:${port}`;
  if (!d) return { err: `target "${tgt}", ${cmd} request failed: failed to create a gRPC client for target "${tgt}" : ${tgt}: context deadline exceeded`, code: 1 };
  if (port !== '9339') return { err: `target "${tgt}", ${cmd} request failed: failed to create a gRPC client for target "${tgt}" : ${tgt}: context deadline exceeded\n(IOS XE : gNMI sécurisé écoute sur le port 9339)`, code: 1 };
  if (!tls) return { err: `target "${tgt}", ${cmd} request failed: failed to create a gRPC client for target "${tgt}" : tls: failed to verify certificate: x509: certificate signed by unknown authority`, code: 1 };
  if (tls === 'none') return { err: `target "${tgt}", ${cmd} request failed: failed to create a gRPC client for target "${tgt}" : ${tgt}: context deadline exceeded\n(le serveur attend du TLS : --insecure désactive le chiffrement, utilise --skip-verify en labo)`, code: 1 };
  if (user !== d.user || pwd !== d.pwd) return { err: `target "${tgt}", ${cmd} request failed: "${tgt}" ${cmd === 'get' ? 'GetRequest' : 'CapabilityRequest'} failed: rpc error: code = Unauthenticated desc = Authentication failed`, code: 1 };
  if (cmd === 'capabilities') { ev(L, 'gnmi', { host: d.name, cmd, ok: true }); return { out: `gNMI version: 0.7.0\nsupported models:\n  - Cisco-IOS-XE-native, Cisco Systems, Inc., 2024-07-01\n  - Cisco-IOS-XE-interfaces-oper, Cisco Systems, Inc., 2024-07-01\n  - openconfig-interfaces, OpenConfig working group, 3.6.0\n  - openconfig-system, OpenConfig working group, 2.0.0\n  - openconfig-vlan, OpenConfig working group, 3.2.2\n  - ietf-interfaces, IETF NETMOD (Network Modeling) Working Group, 2018-02-20\nsupported encodings:\n  - JSON_IETF\n  - PROTO` }; }
  if (cmd === 'subscribe' || cmd === 'set') return { err: `Ce simulateur gère « gnmic capabilities » et « gnmic get ». Le streaming (subscribe) est décrit au chapitre final.`, code: 1 };
  if (!paths.length) return { err: 'Error: missing flag \'--path\'', code: 1 };
  if (enc !== 'json_ietf') return { err: `target "${tgt}", get request failed: "${tgt}" GetRequest failed: rpc error: code = Unimplemented desc = Encoding ${enc.toUpperCase()} is not supported (supported: JSON_IETF, PROTO)`, code: 1 };
  const t = Date.now(); const ups = [];
  for (const p of paths) { const v = gnmiVal(d, p); if (v == null) return { err: `target "${tgt}", get request failed: "${tgt}" GetRequest failed: rpc error: code = NotFound desc = path not found: ${p}`, code: 1 }; ups.push({ Path: p.replace(/^\//, ''), values: { [p.replace(/^\//, '').replace(/\[[^\]]*\]/g, '')]: v } }); }
  ev(L, 'gnmi', { host: d.name, cmd, paths, ok: true });
  return { out: JSON.stringify([{ source: tgt, timestamp: t * 1e6, time: new Date(t).toISOString().replace('Z', '000000+00:00'), updates: ups }], null, 2) };
}

// ================================================================ jq (sous-ensemble : chemins, [], |, select, map, length, keys, construction d'objets)
function jqSplit(s, sep) { const o = []; let d = 0, q = false, cur = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"' && s[i - 1] !== '\\') q = !q; if (!q) { if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (c === sep && !d) { o.push(cur.trim()); cur = ''; continue; } } cur += c; } o.push(cur.trim()); return o; }
function jqLit(s) { s = s.trim(); if (/^".*"$/.test(s)) return JSON.parse(s); if (/^-?\d+(\.\d+)?$/.test(s)) return +s; if (s === 'true') return true; if (s === 'false') return false; if (s === 'null') return null; return undefined; }
function jqRun(f, xs) { // f : filtre ; xs : liste d'entrées -> liste de sorties
  f = f.trim(); if (!f || f === '.') return xs;
  const pipe = jqSplit(f, '|'); if (pipe.length > 1) return pipe.reduce((acc, p) => jqRun(p, acc), xs);
  const comma = jqSplit(f, ','); if (comma.length > 1 && !/^\{/.test(f)) return xs.flatMap(x => comma.flatMap(c => jqRun(c, [x])));
  let m;
  if (f === 'length') return xs.map(x => x == null ? 0 : Array.isArray(x) || typeof x === 'string' ? x.length : typeof x === 'object' ? Object.keys(x).length : Math.abs(x));
  if (f === 'keys') return xs.map(x => Object.keys(x || {}).sort());
  if ((m = /^select\((.+)\)$/.exec(f))) return xs.filter(x => { const r = jqCond(m[1], x); return r; });
  if ((m = /^map\((.+)\)$/.exec(f))) return xs.map(x => (Array.isArray(x) ? x : Object.values(x || {})).flatMap(y => jqRun(m[1], [y])));
  if ((m = /^\{(.*)\}$/.exec(f))) return xs.map(x => { const o = {}; for (const part of jqSplit(m[1], ',')) { if (!part) continue; const kv = /^"?([\w-]+)"?\s*:\s*(.+)$/.exec(part); if (kv) o[kv[1]] = jqRun(kv[2], [x])[0]; else o[part.replace(/^\./, '')] = x == null ? null : x[part.replace(/^\./, '')]; } return o; });
  const lit = jqLit(f); if (lit !== undefined) return xs.map(() => lit);
  if (!f.startsWith('.')) throw new Error(`jq: error: ${f.split(/\W/)[0]}/0 is not defined at <top-level>, line 1:\n${f}\njq: 1 compile error`);
  const steps = f.slice(1).match(/\[\]|\[\d+\]|\["[^"]*"\]|[\w-]+/g) || [];
  let cur = xs;
  for (const st of steps) {
    if (st === '[]') cur = cur.flatMap(x => { if (x == null) return []; if (typeof x !== 'object') throw new Error(`jq: error (at <stdin>:0): Cannot iterate over ${typeof x === 'string' ? 'string (' + JSON.stringify(x) + ')' : typeof x}`); return Array.isArray(x) ? x : Object.values(x); });
    else if (/^\[\d+\]$/.test(st)) cur = cur.map(x => Array.isArray(x) ? (x[+st.slice(1, -1)] ?? null) : null);
    else { const k = st.startsWith('[') ? JSON.parse(st.slice(1, -1)) : st; cur = cur.map(x => { if (x != null && typeof x !== 'object') throw new Error(`jq: error (at <stdin>:0): Cannot index ${typeof x} with "${k}"`); return x == null ? null : (x[k] ?? null); }); }
  }
  return cur;
}
function jqCond(c, x) { const m = /^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(c); if (m) { const a = jqRun(m[1], [x])[0], b = jqRun(m[3], [x])[0]; return { '==': JSON.stringify(a) === JSON.stringify(b), '!=': JSON.stringify(a) !== JSON.stringify(b), '>=': a >= b, '<=': a <= b, '>': a > b, '<': a < b }[m[2]]; } if ((m = /^(.+?)\s*\|\s*test\("(.*)"\)$/.exec(c))) return new RegExp(m[2]).test(String(jqRun(m[1], [x])[0] ?? '')); const v = jqRun(c, [x])[0]; return v !== false && v != null; }
function jq(S, a, input) {
  const L = S.L; let raw = false, compact = false, filt = null; const files = [];
  for (const x of a) { if (x === '-r' || x === '--raw-output') raw = true; else if (x === '-c' || x === '--compact-output') compact = true; else if (/^-[rc]+$/.test(x)) { raw = raw || x.includes('r'); compact = compact || x.includes('c'); } else if (x.startsWith('-')) return { err: `jq: Unknown option: ${x}\nUse jq --help for help with command-line options,\nor see the jq manpage, or online docs  at https://jqlang.org`, code: 2 }; else if (filt == null) filt = x; else files.push(x); }
  if (filt == null) return { err: 'Usage:\tjq [OPTIONS] FILTER [FILES...]', code: 2 };
  let txt = input; if (files.length) { const p = norm(L, files[0]); if (L.fs[p] == null) return { err: `jq: error: Could not open ${files[0]}: No such file or directory`, code: 2 }; txt = L.fs[p]; }
  if (txt == null || !String(txt).trim()) return { out: '' };
  let data; try { data = JSON.parse(txt); } catch (e) { return { err: 'jq: error (at <stdin>:1): Cannot parse input as JSON (ici : envoie une réponse JSON dans jq, par exemple curl … | jq .)', code: 5 }; }
  let res; try { res = jqRun(filt, [data]); } catch (e) { return { err: e.message, code: e.message.includes('compile') ? 3 : 5 }; }
  ev(L, 'jq', { filt });
  return { out: res.map(v => raw && typeof v === 'string' ? v : JSON.stringify(v, null, compact ? 0 : 2)).join('\n') };
}

// ================================================================ ansible-vault (encrypt, decrypt, view, rekey) et mots de passe de coffre
// Les invites de mot de passe passent par S.pending : la ligne suivante tapée au terminal est la réponse (frappe masquée).
function askSecret(S, prompt, fn) { S.pending = fn; return { out: '', ask: prompt, secret: true }; }
function vaultPassFrom(S, a) { const L = S.L; const i = a.findIndex(x => x === '--vault-password-file' || x === '--vault-pass-file'); const eq = a.find(x => /^--vault-pass(word)?-file=/.test(x)); const f = i >= 0 ? a[i + 1] : eq ? eq.split('=')[1] : null; if (!f) return { none: true }; const p = norm(L, f); if (L.fs[p] == null) return { err: `ERROR! The vault password file ${HOME}/${p} was not found`, code: 1 }; return { pw: L.fs[p].split('\n')[0] }; }
function ansibleVault(S, a) {
  const L = S.L, sub = a[0], files = a.slice(1).filter((x, i, arr) => !x.startsWith('-') && !/^--vault-pass/.test(arr[i - 1] || '')).map(f => norm(L, f));
  const USAGE = 'usage: ansible-vault [-h] [--version] [-v] {create,decrypt,edit,view,encrypt,encrypt_string,rekey} ...';
  if (!sub || sub.startsWith('-')) return { err: `${USAGE}\nansible-vault: error: the following arguments are required: action`, code: 2 };
  if (!['encrypt', 'decrypt', 'view', 'rekey'].includes(sub)) return { err: sub === 'edit' || sub === 'create' ? 'Pas d\'éditeur plein écran dans ce simulateur : écris le fichier en clair (cat > … <<EOF), puis ansible-vault encrypt.' : `${USAGE}\nansible-vault: error: argument action: invalid choice: '${sub}'`, code: 2 };
  if (!files.length) return { err: `ERROR! ansible-vault ${sub} requires at least one filename as an argument`, code: 5 };
  for (const f of files) if (L.fs[f] == null) return { err: `ERROR! [Errno 2] No such file or directory: '${f}'`, code: 1 };
  const pf = vaultPassFrom(S, a); if (pf.err) return pf;
  const run = pw => {
    if (sub === 'encrypt') { for (const f of files) if (AU.isVault(L.fs[f])) return { err: `ERROR! input is already encrypted`, code: 1 }; for (const f of files) L.fs[f] = AU.vaultEnc(L.fs[f], pw); ev(L, 'vault', { op: 'encrypt', files }); return { out: 'Encryption successful' }; }
    const plain = []; for (const f of files) { if (!AU.isVault(L.fs[f])) return { err: `ERROR! input is not vault encrypted data for ${f}`, code: 1 }; const p = AU.vaultDec(L.fs[f], pw); if (p == null) return { err: 'ERROR! Decryption failed (no vault secrets were found that could decrypt)', code: 1 }; plain.push([f, p]); }
    if (sub === 'view') { ev(L, 'vault', { op: 'view', files }); return { out: plain.map(([, p]) => p.replace(/\n$/, '')).join('\n') }; }
    if (sub === 'decrypt') { for (const [f, p] of plain) L.fs[f] = p; ev(L, 'vault', { op: 'decrypt', files }); return { out: 'Decryption successful' }; }
    return askSecret(S, 'New Vault password: ', n1 => askSecret(S, 'Confirm New Vault password: ', n2 => { if (n1 !== n2) return { out: 'ERROR! Passwords do not match' }; for (const [f, p] of plain) L.fs[f] = AU.vaultEnc(p, n1); return { out: 'Rekey successful' }; }));
  };
  if (pf.pw != null) return run(pf.pw);
  if (sub === 'encrypt') return askSecret(S, 'New Vault password: ', p1 => askSecret(S, 'Confirm New Vault password: ', p2 => p1 !== p2 ? { out: 'ERROR! Passwords do not match' } : run(p1)));
  return askSecret(S, 'Vault password: ', p => run(p));
}

// ================================================================ netconf-console2 (NETCONF 1.1 sur SSH, port 830)
const NC_CAPS = ['urn:ietf:params:netconf:base:1.0', 'urn:ietf:params:netconf:base:1.1', 'urn:ietf:params:netconf:capability:writable-running:1.0', 'urn:ietf:params:netconf:capability:rollback-on-error:1.0', 'urn:ietf:params:netconf:capability:validate:1.0', 'urn:ietf:params:netconf:capability:validate:1.1', 'urn:ietf:params:netconf:capability:xpath:1.0', 'urn:ietf:params:netconf:capability:notification:1.0', 'urn:ietf:params:netconf:capability:with-defaults:1.0?basic-mode=explicit&amp;also-supported=report-all-tagged,report-all', 'http://cisco.com/ns/yang/Cisco-IOS-XE-native?module=Cisco-IOS-XE-native&amp;revision=2024-07-01', 'urn:ietf:params:xml:ns:yang:ietf-interfaces?module=ietf-interfaces&amp;revision=2018-02-20', 'http://openconfig.net/yang/interfaces?module=openconfig-interfaces&amp;revision=2023-11-06'];
function netconfConsole(S, a) {
  const L = S.L; let host = null, port = '830', user = null, pwd = null, op = null, xp = null;
  for (let i = 0; i < a.length; i++) { const x = a[i]; const kv = /^--(host|port|user|password)=(.*)$/.exec(x);
    if (kv) { ({ host: () => host = kv[2], port: () => port = kv[2], user: () => user = kv[2], password: () => pwd = kv[2] })[kv[1]](); }
    else if (x === '--host') host = a[++i]; else if (x === '--port') port = a[++i]; else if (x === '-u' || x === '--user') user = a[++i]; else if (x === '-p' || x === '--password') pwd = a[++i];
    else if (x === '--hello') op = 'hello'; else if (x === '--get-config') op = 'get-config'; else if (x === '--get') op = 'get'; else if (x === '-x' || x === '--xpath') xp = a[++i];
    else return { err: `netconf-console2: error: unrecognized arguments: ${x}`, code: 2 }; }
  if (!host) return { err: 'netconf-console2: error: --host est requis (ex. --host 10.0.0.11 --port 830 -u netops -p … --hello)', code: 2 };
  const d = Object.values(L.R).find(r => r.kind === 'sw' && r.mgmt === host);
  if (!d || port !== '830') return { err: `Failed to connect to ${host}:${port}: [Errno 111] Connection refused`, code: 1 };
  if (user !== d.user || pwd !== d.pwd) return { err: 'Authentication failed.', code: 1 };
  ev(L, 'netconf', { host: d.name, op: op || 'hello', xp });
  if (!op || op === 'hello') return { out: `<?xml version="1.0" encoding="UTF-8"?>\n<hello xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">\n  <capabilities>\n${NC_CAPS.map(c => `    <capability>${c}</capability>`).join('\n')}\n  </capabilities>\n  <session-id>${2100 + L.ev.length}</session-id>\n</hello>` };
  const wrap = inner => `<?xml version="1.0" encoding="UTF-8"?>\n<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0" message-id="urn:uuid:3f6a1c52-8e0b-4d7a-9c21-5b8e7f0d4a19">\n  <data>\n${inner}\n  </data>\n</rpc-reply>`;
  const ifs = Object.entries(d.ifs).filter(([, i]) => !i.svi);
  const ifXml = list => `    <interfaces xmlns="urn:ietf:params:xml:ns:yang:ietf-interfaces">\n${list.map(([n, i]) => `      <interface>\n        <name>${longIf(n)}</name>\n${i.desc ? `        <description>${i.desc}</description>\n` : ''}        <type xmlns:ianaift="urn:ietf:params:xml:ns:yang:iana-if-type">ianaift:ethernetCsmacd</type>\n        <enabled>${!i.shut}</enabled>\n      </interface>`).join('\n')}\n    </interfaces>`;
  if (!xp) return { out: wrap(`    <native xmlns="http://cisco.com/ns/yang/Cisco-IOS-XE-native">\n      <version>17.12</version>\n      <hostname>${d.host}</hostname>\n    </native>\n${ifXml(ifs)}`) };
  let m;
  if (/^\/native\/hostname$/.test(xp)) return { out: wrap(`    <native xmlns="http://cisco.com/ns/yang/Cisco-IOS-XE-native">\n      <hostname>${d.host}</hostname>\n    </native>`) };
  if (/^\/native\/vlan$/.test(xp)) return { out: wrap(`    <native xmlns="http://cisco.com/ns/yang/Cisco-IOS-XE-native">\n      <vlan>\n${Object.keys(d.vlans).filter(x => +x !== 1).map(id => `        <vlan-list xmlns="http://cisco.com/ns/yang/Cisco-IOS-XE-vlan">\n          <id>${id}</id>\n          <name>${d.vlans[id]}</name>\n        </vlan-list>`).join('\n')}\n      </vlan>\n    </native>`) };
  if (/^\/interfaces(\/interface)?$/.test(xp)) return { out: wrap(ifXml(ifs)) };
  if ((m = /^\/interfaces\/interface\[name=['"]?([^'"\]]+)['"]?\]$/.exec(xp))) { const n = normIf(m[1]); const i = n && d.ifs[n]; return { out: i && longIf(n) === m[1] ? wrap(ifXml([[n, i]])) : `<?xml version="1.0" encoding="UTF-8"?>\n<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0" message-id="urn:uuid:3f6a1c52-8e0b-4d7a-9c21-5b8e7f0d4a19">\n  <data/>\n</rpc-reply>` }; }
  return { out: `<?xml version="1.0" encoding="UTF-8"?>\n<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0" message-id="urn:uuid:3f6a1c52-8e0b-4d7a-9c21-5b8e7f0d4a19">\n  <rpc-error>\n    <error-type>application</error-type>\n    <error-tag>invalid-value</error-tag>\n    <error-severity>error</error-severity>\n    <error-message xml:lang="en">XPath non reconnu par ce simulateur : essaie /native/hostname, /native/vlan ou /interfaces</error-message>\n  </rpc-error>\n</rpc-reply>`, code: 1 };
}

// ================================================================ adaptateur G.ENGINE
AU.boot = (L, d, cfg) => { const S = swSess(L, d); S.mode = 'conf'; for (const l of cfg.split('\n')) if (l.trim() && l.trim() !== '!') swExec(S, l.trim()); };
function session(L, rn) { return L.R[rn].kind === 'ctrl' ? { L, rn, ctrl: true, here: null, hist: [] } : { L, rn, mode: 'exec', ctx: {} }; }
function exec(S, line) {
  if (S.ctrl) return shExec(S, line);
  const r = swExec(S, line); const t = tok(line.split('|')[0]).map(x => x.toLowerCase());
  if (!r.bad && t[0] && 'show'.startsWith(t[0]) && t[0].length >= 2) ev(S.L, 'cli-show', { host: S.rn, line: line.trim(), out: r.out || '' });
  return r;
}
function prompt(S) { return S.ctrl ? (S.here ? '> ' : 'netops@ctrl:~/netops$ ') : swPrompt(S); }
const SUBHELP = {
  git: '  status  diff  add  mv  commit -m "…"  log --oneline  log -p  show  revert  restore  push',
  ansible: '  MOTIF -m MODULE -a "ARGS"   -i inventaire   --check   --version',
  'ansible-playbook': '  FICHIER.yml   --check   --diff   --limit HÔTE   --syntax-check   --list-hosts   -i inventaire',
  'ansible-inventory': '  --graph   --list   --host HÔTE   -i inventaire',
  'ansible-galaxy': '  collection list   collection install -r requirements.yml',
  'ansible-config': '  dump --only-changed   view',
  'ansible-lint': '  [FICHIER.yml …]   (sans argument : tous les playbooks)',
  curl: '  -k  -s  -i  -u user:mdp  -X VERBE  -H "En-tête: valeur"  -d \'JSON\'  -o fichier  URL',
  gnmic: '  -a ADRESSE:9339 -u USER -p MDP --skip-verify -e json_ietf  capabilities | get --path CHEMIN',
  jq: '  [-r] [-c] FILTRE [FICHIER]    ex. .results[].name   .count   .results[] | select(.vid == 40)',
};
function help(S, line) {
  if (S.ctrl) { const t = tok(line); if (!t.length || (t.length === 1 && !/\s$/.test(line))) return SHC.filter(c => c.startsWith(t[0] || '')).join('  '); return SUBHELP[t[0]] || '  (aide : tape « help »)'; }
  const o = swWords(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); return ks.map(k => '  ' + k).join('\n');
}
const SUBCMD = { git: ['status', 'diff', 'add', 'mv', 'commit', 'log', 'show', 'revert', 'restore', 'push', 'pull'], 'ansible-galaxy': ['collection'], 'ansible-config': ['dump', 'view'], gnmic: ['capabilities', 'get'] };
function complete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  if (S.ctrl) {
    const t = line.split(/\s+/); const last = t[t.length - 1]; let cands;
    if (t.length === 1) cands = SHC.filter(c => c.startsWith(last));
    else if (t.length === 2 && SUBCMD[t[0]] && !last.includes('/')) cands = SUBCMD[t[0]].filter(c => c.startsWith(last));
    else if (last.startsWith('$')) cands = Object.keys(S.L.env).map(k => '$' + k).filter(k => k.startsWith(last));
    else if (last.startsWith('--')) cands = ['--check', '--diff', '--limit', '--syntax-check', '--list-hosts', '--graph', '--list', '--host', '--skip-verify', '--path', '--encoding', '--only-changed', '--oneline', '--staged', '--cached'].filter(c => c.startsWith(last));
    else { const L = S.L; const dir = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : ''; const ents = new Set(); for (const f of [...fileList(L), ...(L.dirs || []).map(d => d + '/x')]) if (f.startsWith(dir)) { const r = f.slice(dir.length); ents.add(dir + (r.includes('/') ? r.split('/')[0] + '/' : r)); } cands = [...ents].filter(e => e.startsWith(last) && !e.endsWith('/x')); }
    if (cands.length === 1) return line.slice(0, line.length - last.length) + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
    if (cands.length > 1) { let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); if (pfx.length > last.length) return line.slice(0, line.length - last.length) + pfx; } return null;
  }
  const o = [...swWords(S, line).keys()].filter(k => !/^[<A-Z[]/.test(k)); const t = tok(line), last = t[t.length - 1]; return o.length === 1 ? line.slice(0, line.length - last.length) + o[0] + ' ' : null;
}
// Coloration des sorties : réussite, modification, erreur, avertissement, journal système.
function classify(line) {
  if (/^(fatal|FAILED|ERROR!|.*\| (FAILED|UNREACHABLE)!)|^% (Invalid|Incomplete|Ambiguous|Unrecognized)|^curl: \(\d+\)|^jq: error|^bash: |rpc error|^Failed: \d+ failure|^error: |^fatal: |^\s+\d+:\d+\s+error|request failed/.test(line)) return 'err';
  if (/^changed: |\| CHANGED|changed=[1-9]|^\+(?!\+\+)|^HTTP\/1\.1 20[14]/.test(line)) return 'chg';
  if (/^ok: |\| SUCCESS|^Passed: |^HTTP\/1\.1 200|^\[OK\]|"ping": "pong"|^\s*\[main [0-9a-f]{7}\]/.test(line)) return 'okk';
  if (/^\[WARNING\]|^WARNING |^skipping: |^-(?!--)/.test(line)) return 'pb';
  if (/^%[A-Z]+-\d-|^\*[A-Z][a-z]{2} /.test(line)) return 'sys';
  return null;
}
function tabInfo(L, rn) { const r = L.R[rn]; if (r.kind === 'ctrl') return { ok: true, label: L.nb ? 'Ansible · NetBox · Git' : 'Ansible · Git' }; const c = L.st.contact[rn]; return { ok: c === 'ok' && saved(r), label: `${r.mgmt}${saved(r) ? '' : ' · non sauvegardé'}` }; }
const legend = '<span class="full">contacté par Ansible / API</span><span class="stuck">échec (injoignable ou refusé)</span><span class="idle">pas encore contacté</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos; let s = '';
  for (const a of lab.ases || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="26" class="tar ${a.cls || 'a1'}"/><text x="${a.x + 16}" y="${a.y + 24}" class="tarl" style="font-size:13px">${esc(a.label)}</text>`;
  const ctrl = Object.keys(P).find(n => L.R[n] && L.R[n].kind === 'ctrl');
  if (L.nb && lab.nbPos) { const [nx, ny] = lab.nbPos, [cx, cy] = P[ctrl]; const used = (L.ev || []).some(e => e.k === 'nb-api' && e.code === 200) || !!invNow(L);
    s += `<path d="M${cx},${cy - 40} L${nx},${ny + 30}" class="lk ${used ? 'full' : 'idle'}" fill="none" stroke-dasharray="5 5"/><g class="au-nb" aria-label="NetBox, source de vérité"><rect x="${nx - 74}" y="${ny - 26}" width="148" height="52" rx="12" class="au-nbbox"/><text x="${nx}" y="${ny - 4}" class="tnm" style="font-size:15px">NetBox</text><text x="${nx}" y="${ny + 14}" class="trid" style="font-size:12px">source de vérité</text></g>`; }
  for (const [rn, [x, y]] of Object.entries(P)) { if (rn === ctrl || !L.R[rn]) continue; const [cx, cy] = P[ctrl]; const c = L.st.contact[rn]; s += `<path d="M${cx + 62},${cy} C${(cx + x) / 2},${cy} ${(cx + x) / 2},${y} ${x - 30},${y}" class="lk ${c === 'ok' ? 'full' : c === 'fail' ? 'stuck' : 'idle'}" fill="none"/>`; }
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r) continue; const on = sel === rn ? 'sel' : '';
    if (r.kind === 'ctrl') s += `<g class="tnode ${on}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal ${rn}"><rect x="${x - 62}" y="${y - 40}" width="124" height="74" rx="12" class="ctrlbox"/><text x="${x - 48}" y="${y - 12}" class="ctrlp" style="font-size:13px">netops$</text><text x="${x - 48}" y="${y + 10}" class="ctrlp dim" style="font-size:13px">ansible _</text><text x="${x}" y="${y + 58}" class="tnm" style="font-size:17px">${rn}</text><text x="${x}" y="${y + 76}" class="trid" style="font-size:13px">poste d'automatisation</text></g>`;
    else { const sv = saved(r); s += `<g class="tnode ${on}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="40" fill="transparent"/>${RT(x, y, 22, L.st.contact[rn] === 'ok' ? 'asbr' : '')}<text x="${x + 36}" y="${y + 4}" class="tnm" style="text-anchor:start;font-size:18px">${esc(r.host)}</text><text x="${x + 36}" y="${y + 22}" class="trid" style="text-anchor:start;font-size:14px">${r.mgmt} · ${Object.keys(r.vlans).length - 1} VLAN${sv ? '' : ' · ✱'}</text></g>`; } }
  svg.innerHTML = s;
}
G.ENGINE = { createLab, snapshot, restore, session, exec, help, complete, prompt, classify, api, tabInfo, legend, drawTopo, n2ip: x => x, ip2n: x => x, yparse, render };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
