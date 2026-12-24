/* Uptime — cours btsvlan : ligne de commande IOS XE 17.12 des commutateurs et du routeur. Copie allégée du moteur du cours
   « l2 » (résolution des abréviations, marqueur « ^ », aide « ? », complétion), complétée pour ce cours : mots de passe,
   comptes, clé RSA, lignes console et vty, redémarrage. Les sorties « show » sont dans engine-show.js ; les postes, le
   schéma et l'adaptateur G.ENGINE dans engine.js. Après une erreur, le message de l'outil reste intact : une ligne
   [Aide] l'explique en français. */
(function (G) {
'use strict';
const X = G.BVL;
if (!X) throw new Error('btsvlan : sim.js doit être chargé avant engine-ios.js');
const { ERRC, ALLV, compute, ev, emit, hash, hms, ip2n, isMask, lenOf, n2ip, longIf, normIf, mkPort, pad4, parseVlans, fmtVlans, sameNet, bidPrio, saveCfg, reboot } = X;

// ================================================================ modes, aide « ? », résolution des abréviations
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', subif: '(config-subif)#', vlan: '(config-vlan)#', line: '(config-line)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__', INC = '% Incomplete command.\n';
const aide = t => '\n[Aide] ' + t;
function iosSession(L, rn, o = {}) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: o.mode || 'exec', ifs: [], ctx: null, pending: null, via: o.via || 'con', user: o.user || null, from: o.from || null, dev: L.D[rn] }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', clear: 'Reset functions', exit: 'Exit from the EXEC',
  end: 'Exit from configure mode', copy: 'Copy from one file to another', write: 'Write running configuration to memory, network, or terminal', reload: 'Halt and perform a cold restart', erase: 'Erase a filesystem', delete: 'Delete a file',
  terminal: 'Set terminal line parameters', interface: 'Select an interface to configure', range: 'interface range command', hostname: 'Set system\'s network name', vlan: 'Vlan commands', 'spanning-tree': 'Spanning Tree Subsystem', switchport: 'Set switching mode characteristics',
  'channel-group': 'Etherchannel/port bundling configuration', 'port-channel': 'EtherChannel configuration', 'load-balance': 'Load Balancing method', errdisable: 'Error disable', ip: 'Global IP configuration subcommands', shutdown: 'Shutdown the selected interface', description: 'Interface specific description',
  mode: 'Set trunking mode of the interface', access: 'Set access mode characteristics of the interface', trunk: 'Set trunking characteristics of the interface', nonegotiate: 'Device will not engage in negotiation protocol on this interface', native: 'Set trunking native characteristics when interface is in trunking mode',
  allowed: 'Set allowed VLAN characteristics when interface is in trunking mode', encapsulation: 'Set encapsulation type for an interface', address: 'Set the IP address of an interface', 'helper-address': 'Specify a destination address for UDP broadcasts', name: 'Ascii name of the VLAN',
  'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', version: 'System hardware and software status', clock: 'Display the system clock', logging: 'Show the contents of logging buffers', interfaces: 'Interface status and configuration', status: 'Show interface line status',
  etherchannel: 'EtherChannel information', summary: 'One-line summary per channel-group', lacp: 'LACP information', neighbor: 'Neighbor information', mac: 'MAC configuration', 'address-table': 'MAC forwarding table', cdp: 'CDP information', neighbors: 'CDP neighbor entries', processes: 'Active process statistics', brief: 'Brief summary',
  username: 'Establish User Name Authentication', crypto: 'Encryption module', key: 'Long term key operations', generate: 'Generate new keys', rsa: 'Generate RSA keys', line: 'Configure a terminal line', console: 'Primary terminal line', vty: 'Virtual terminal', login: 'Enable password checking', password: 'Set a password',
  transport: 'Define transport protocols for line', input: 'Define which protocols to use when connecting to the terminal server', 'exec-timeout': 'Set the EXEC timeout', synchronous: 'Synchronized message output', banner: 'Define a login banner', motd: 'Set Message of the Day banner', secret: 'Assign the privileged level secret',
  service: 'Modify use of network based services', 'password-encryption': 'Encrypt system passwords', users: 'Display information about terminal lines', ssh: 'Status of SSH server connections', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults',
};
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, sw: o.sw, rt: o.rt }; }
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase());
  const exact = w => w.filter((x, k) => x === lt[k]).length;
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length || (w.length === best.w.length && exact(w) > exact(best.w)))) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) return { err: 'inc' };
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.\n';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re;
    try { re = new RegExp(t.slice(1).join(' '), 'i'); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
    else if ('count'.startsWith(k)) lines = ['Number of lines which match regexp = ' + lines.length];
  }
  return lines.join('\n');
}
function iosPrompt(S) { sync(S); return R(S).host.slice(0, 20) + PMODE[S.mode]; }
// après un redémarrage, l'équipement est un objet neuf : la session repart du début
function sync(S) { if (S.dev !== R(S)) { S.dev = R(S); S.mode = 'exec'; S.ifs = []; S.ctx = null; S.pending = null; } }
const SV = S => R(S).kind === 'sw' ? null : INV;
const setVlan = (d, v) => { d.vlans[v] = d.vlans[v] || { name: 'VLAN' + pad4(v) }; };

// ================================================================ commandes d'interface et commandes globales de niveau 2
const ifArg = a => normIf(a.join(''));
function eachIf(S, f) { const d = R(S); const out = []; for (const n of S.ifs) if (d.ifs[n]) { const r = f(d.ifs[n], n); if (r) out.push(r); } return out.join('\n'); }
function eachL2(S, f) {
  const d = R(S); const out = [];
  for (const n of S.ifs) { const i = d.ifs[n]; if (!i) continue; const r = f(i, n); if (r) { out.push(r); continue; }
    if (n.startsWith('Po')) for (const [m, mi] of Object.entries(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === n) f(mi, m); }
  return out.join('\n');
}
function parseRange(d, txt) {
  const out = [];
  for (const raw of txt.split(',')) {
    const part = raw.trim().toLowerCase().replace(/\s*-\s*/g, '-').replace(/\s+/g, ''); if (!part) continue;
    const m = part.match(/^([a-z-]+?)(\d+(?:\/\d+)*\/)?(\d+)(?:-(\d+))?$/); if (!m) return null;
    const base = normIf(m[1] + (m[2] || '') + m[3]); if (!base) return null;
    const pre = base.slice(0, base.length - m[3].length), a = +m[3], b = m[4] != null ? +m[4] : a; if (b < a) return null;
    for (let k = a; k <= b; k++) { const n = pre + k; if (!d.ifs[n]) { if (n.startsWith('Vl')) continue; return null; } out.push(n); }
  }
  return out.length ? out : null;
}
function cfgSwitchport(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  if (n && !a.length) { if (!d.l3) return '% Command rejected: this platform does not support routed ports on these interfaces.'; return eachIf(S, i => { i.sw = false; i.mode = 'auto'; }); }
  if (!a.length) return eachIf(S, i => { i.sw = true; });
  return INV;
}
function cfgMode(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.mode = 'auto'; i.nonego = false; });
  const w = (a[0] || '').toLowerCase(); let m = null;
  if (w && 'access'.startsWith(w)) m = 'access'; else if (w && 'trunk'.startsWith(w)) m = 'trunk';
  else if (w && 'dynamic'.startsWith(w)) { const x = (a[1] || '').toLowerCase(); if (!x) return INC; m = 'auto'.startsWith(x) ? 'auto' : 'desirable'.startsWith(x) ? 'desirable' : null; if (!m) return { caret: 1 }; }
    if (!m) return w ? { caret: 0 } : INC;
  return eachL2(S, i => { if (!i.sw) return 'Command rejected: not a switching port.'; i.mode = m; if (m !== 'access' && m !== 'trunk') i.nonego = false; return ''; });
}
function cfgNonego(S, a, n) { if (SV(S)) return INV; return eachL2(S, i => { if (n) { i.nonego = false; return ''; } if (i.mode !== 'access' && i.mode !== 'trunk') return 'Conflict between \'nonegotiate\' and \'dynamic\' status.'; i.nonego = true; return ''; }); }
function cfgAccVlan(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.acc = 1; });
  const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 };
  let msg = '';
  if (!d.vlans[v]) { setVlan(d, v); msg = '% Access VLAN does not exist. Creating vlan ' + v; }
  eachL2(S, i => { i.acc = v; });
  return msg;
}
function cfgNative(S, a, n) { if (SV(S)) return INV; if (n) return eachL2(S, i => { i.native = 1; }); const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 }; return eachL2(S, i => { i.native = v; }); }
function cfgAllowed(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.allowed = null; });
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const op = ['add', 'remove', 'except', 'all', 'none'].find(x => x.startsWith(w) && w.length > 1);
  const list = op && op !== 'all' && op !== 'none' ? parseVlans(a.slice(1).join('')) : (!op ? parseVlans(a.join('')) : []);
  if (op !== 'all' && op !== 'none' && !list) return a.length < 2 && op ? INC : { caret: op ? 1 : 0 };
  return eachL2(S, i => {
    const cur = i.allowed ? i.allowed.slice() : ALLV.slice();
    if (!op) i.allowed = list;
    else if (op === 'all') i.allowed = null;
    else if (op === 'none') i.allowed = [];
    else if (op === 'add') { const s = new Set(cur.concat(list)); i.allowed = s.size >= 4094 ? null : [...s].sort((x, y) => x - y); }
    else if (op === 'remove') i.allowed = cur.filter(v => !list.includes(v));
    else if (op === 'except') i.allowed = ALLV.filter(v => !list.includes(v));
  });
}
function cfgChannel(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if (n) return eachIf(S, (i, ifn) => { i.cg = null; });
  const id = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(id) && id >= 1 && id <= 128)) return { caret: 0 };
  if ((a[1] || '').toLowerCase() !== 'mode' && !'mode'.startsWith((a[1] || '-').toLowerCase())) return a[1] ? { caret: 1 } : INC;
  const m = ['active', 'passive', 'on', 'desirable', 'auto'].find(x => x.startsWith((a[2] || '-').toLowerCase())); if (!m) return a[2] ? { caret: 2 } : INC;
  const po = 'Po' + id; const out = [];
  if (!d.ifs[po]) {
    const first = d.ifs[S.ifs[0]];
    d.ifs[po] = Object.assign(mkPort(), { mode: first.mode, nonego: first.nonego, acc: first.acc, native: first.native, allowed: first.allowed ? first.allowed.slice() : null, sw: first.sw });
    out.push(`Creating a port-channel interface Port-channel ${id}`);
  }
  eachIf(S, i => { i.cg = { id, mode: m }; });
  return out.join('\n');
}
const PF_WARN = '%Warning: portfast should only be enabled on ports connected to a single\n host. Connecting hubs, concentrators, switches, bridges, etc... to this\n interface  when portfast is enabled, can cause temporary bridging loops.\n Use with CAUTION';
function cfgIfStp(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['portfast', 'bpduguard', 'bpdufilter', 'guard', 'cost', 'port-priority', 'vlan', 'link-type'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const rest = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'portfast') {
    if (n) return eachIf(S, i => { i.stp.pf = null; });
    if (rest[0] && 'disable'.startsWith(rest[0])) return eachIf(S, i => { i.stp.pf = 'disable'; });
    const trunk = rest.includes('trunk') || rest.some(x => x.length > 1 && 'trunk'.startsWith(x));
    eachIf(S, i => { i.stp.pf = trunk ? 'trunk' : 'edge'; });
    const notAcc = S.ifs.filter(x => d.ifs[x] && d.ifs[x].mode !== 'access' && !trunk);
    return PF_WARN + (notAcc.length ? `\n\n%Portfast has been configured on ${longIf(notAcc[0])} but will only\n have effect when the interface is in a non-trunking mode.` : '');
  }
  if (kw === 'bpduguard' || kw === 'bpdufilter') {
    const key = kw === 'bpduguard' ? 'bg' : 'bf';
    if (n) return eachIf(S, i => { i.stp[key] = null; });
    const x = rest[0]; if (!x) return INC; const v = 'enable'.startsWith(x) ? 'enable' : 'disable'.startsWith(x) ? 'disable' : null; if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp[key] = v; });
  }
  if (kw === 'guard') {
    if (n) return eachIf(S, i => { i.stp.guard = null; });
    const x = rest[0]; if (!x) return INC; const v = ['root', 'loop', 'none'].find(z => z.startsWith(x)); if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp.guard = v; });
  }
  if (kw === 'link-type') return '';
  if (kw === 'cost' || kw === 'port-priority') {
    const k = kw === 'cost' ? 'cost' : 'prio';
    if (n) return eachIf(S, i => { delete i.stp[k].all; });
    const v = +rest[0]; if (!rest[0]) return INC;
    if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
    if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 1 };
    return eachIf(S, i => { i.stp[k].all = v; });
  }
  // spanning-tree vlan L cost|port-priority N
  const list = parseVlans(rest[0]); if (!rest[0]) return INC; if (!list) return { caret: 1 };
  const sub = ['cost', 'port-priority'].find(z => z.startsWith(rest[1] || '-')); if (!sub) return rest[1] ? { caret: 2 } : INC;
  const k = sub === 'cost' ? 'cost' : 'prio', pre = 'v';
  if (n) return eachIf(S, i => { for (const v of list) delete i.stp[k][pre + v]; });
  const v = +rest[2]; if (!rest[2]) return INC;
  if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
  if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 3 };
  return eachIf(S, i => { for (const x of list) i.stp[k][pre + x] = v; });
}
function cfgIpAddr(S, a, n) {
  const d = R(S);
  if (n) return eachIf(S, i => { i.ip = null; i.mask = null; });
  if (a.length < 2) return INC;
  const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null) return { caret: 0 }; if (m == null || !isMask(m)) return { caret: 1 };
  for (const ifn of S.ifs) {
    const i = d.ifs[ifn]; if (d.kind === 'sw' && !ifn.startsWith('Vl') && i.sw) return '% IP addresses may not be configured on L2 links.';
    if (d.kind === 'rt' && ifn.includes('.') && !i.encap) return '% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.';
    for (const [o, oi] of Object.entries(d.ifs)) if (o !== ifn && oi.ip != null && sameNet(oi.ip, ip, Math.min(oi.mask, m) >>> 0)) return `% ${n2ip((ip & m) >>> 0)} overlaps with ${longIf(o)}`;
    if (((ip & ~m) >>> 0) === 0 || ((ip | m) >>> 0) === 0xffffffff) return 'Bad mask /' + lenOf(m) + ' for address ' + a[0];
  }
  return eachIf(S, i => { i.ip = ip; i.mask = m; });
}
function cfgHelper(S, a, n) { const ip = ip2n(a[0] || ''); if (n) return eachIf(S, i => { i.helper = a[0] ? i.helper.filter(x => x !== ip) : []; }); if (ip == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { if (!i.helper.includes(ip)) i.helper.push(ip); }); }
function cfgEncap(S, a, n) {
  const d = R(S); if (d.kind !== 'rt' || !S.ifs[0].includes('.')) return INV;
  if (n) return eachIf(S, i => { i.encap = null; i.ip = null; i.mask = null; });
  if (!a[0] || !'dot1q'.startsWith(a[0].toLowerCase())) return a[0] ? { caret: 0 } : INC;
  const v = +a[1]; if (!a[1]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 1 };
  const nat = a[2] && 'native'.startsWith(a[2].toLowerCase());
  const ph = S.ifs[0].split('.')[0];
  for (const [o, oi] of Object.entries(d.ifs)) if (o !== S.ifs[0] && o.startsWith(ph + '.') && oi.encap && oi.encap.v === v) return `Configuration of multiple subinterfaces of the same main\ninterface with the same VID (${v}) is not permitted.\nThis VID is already configured on ${longIf(o)}.`;
  return eachIf(S, i => { i.encap = { v, native: !!nat }; });
}
function cfgShut(S, a, n) {
  const d = R(S);
  return eachIf(S, (i, ifn) => {
    if (!n) { i.shut = true; i.err = null; } else i.shut = false;
    if (ifn.startsWith('Po')) for (const mi of Object.values(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === ifn) { mi.shut = i.shut; if (!n) mi.err = null; }
  });
}
function cfgInterface(S, a) {
  const d = R(S); const ifn = ifArg(a); if (!ifn) return a.length ? INV : INC;
  if (!d.ifs[ifn]) {
    if (d.kind === 'sw' && ifn.startsWith('Vl')) { const v = +ifn.slice(2); if (!(v >= 1 && v <= 4094)) return INV; d.ifs[ifn] = Object.assign(mkPort(), { sw: false, svi: true }); }
    else if (d.kind === 'sw' && ifn.startsWith('Po')) { const k = +ifn.slice(2); if (!(k >= 1 && k <= 128)) return INV; d.ifs[ifn] = mkPort(); }
    else if (d.kind === 'rt' && /^Gi0\/0\/\d\.\d+$/.test(ifn) && d.ifs[ifn.split('.')[0]]) d.ifs[ifn] = { desc: '', shut: false, ip: null, mask: null, helper: [], encap: null };
    else return INV;
  }
  S.ifs = [ifn]; S.mode = ifn.includes('.') ? 'subif' : 'if'; return '';
}
function cfgRange(S, a) { const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? INV : INC; S.ifs = l; S.mode = 'ifr'; return ''; }
function cfgVlan(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const l = parseVlans(a.join('')); if (!a.length) return INC; if (!l) return { caret: 0 };
  if (n) { const out = []; for (const v of l) { if (v === 1 || (v >= 1002 && v <= 1005)) { out.push(`Default VLAN ${v} may not be deleted.`); continue; } delete d.vlans[v]; } return out.join('\n'); }
  for (const v of l) if (!d.vlans[v]) setVlan(d, v);
  S.ctx = l; S.mode = 'vlan'; return '';
}
function rootMacro(S, keys, which) {
  const d = R(S), c = S.L.c, out = [];
  for (const v of keys) {
    const t = (c.stp[d.name] || {})['v' + v]; let p = 28672;
    if (which === 'primary') { const rp = t ? bidPrio(t.root) - v : 32768; p = (t && t.root === t.bid) || rp > 24576 ? 24576 : Math.floor((rp - 1) / 4096) * 4096; if (p < 0) { out.push('% Failed to make the bridge root for vlan ' + v); continue; } }
    d.stp.prio[v] = p;
  }
  return out.join('\n');
}
const PRIO_ERR = '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';
function cfgStpGlobal(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['mode', 'vlan', 'portfast', 'loopguard', 'pathcost', 'extend', 'etherchannel'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const r = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'mode') { const m = n ? 'rapid-pvst' : ['pvst', 'rapid-pvst', 'mst'].find(x => x === r[0]) || ['rapid-pvst', 'mst', 'pvst'].find(x => x.startsWith(r[0] || '-')); if (!m) return r[0] ? { caret: 1 } : INC; if (m === 'mst') return aide('le mode mst existe, mais ce simulateur ne le connaît pas. Ce cours utilise rapid-pvst.').trim(); d.stp.mode = m; return ''; }
  if (kw === 'extend' || kw === 'etherchannel') return '';
  if (kw === 'loopguard') { if (!r[0] || !'default'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; d.stp.lgDef = !n; return ''; }
  if (kw === 'pathcost') { if (!r[0] || !'method'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; const m = n ? 'short' : ['long', 'short'].find(x => x.startsWith(r[1] || '-')); if (!m) return r[1] ? { caret: 2 } : INC; d.stp.pcm = m; return ''; }
  if (kw === 'portfast') {
    const rr = r.filter(x => x !== 'edge');
    if (!rr[0]) return INC;
    if ('default'.startsWith(rr[0])) { d.stp.pfDef = !n; return n ? '' : '%Warning: this command enables portfast by default on all interfaces. You\n should now disable portfast explicitly on switched ports leading to hubs,\n switches and bridges as they may create temporary bridging loops.'; }
    if ('bpduguard'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bgDef = !n; return ''; }
    if ('bpdufilter'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bfDef = !n; return ''; }
    return { caret: 1 };
  }
  const list = parseVlans(r[0]); if (!r[0]) return INC; if (!list) return { caret: 1 };
  if (!r[1]) { if (n) { for (const v of list) if (!d.stp.off.includes(v)) d.stp.off.push(v); } else d.stp.off = d.stp.off.filter(v => !list.includes(v)); return ''; }
  const sub = ['priority', 'root', 'forward-time', 'hello-time', 'max-age'].find(x => x.startsWith(r[1])); if (!sub) return { caret: 2 };
  const tab = d.stp.prio;
  if (sub === 'priority') { if (n) { for (const v of list) delete tab[v]; return ''; } const p = +r[2]; if (!r[2]) return INC; if (!(Number.isInteger(p) && p >= 0 && p <= 61440) || p % 4096) return PRIO_ERR; for (const v of list) tab[v] = p; return ''; }
  if (sub === 'root') { if (n) { for (const v of list) delete tab[v]; return ''; } const x = ['primary', 'secondary'].find(z => z.startsWith(r[2] || '-')); if (!x) return r[2] ? { caret: 3 } : INC; return rootMacro(S, list, x); }
  return '';
}
function cfgErrdis(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase();
  if ('detect'.startsWith(w) && w) return '';
  if (!w || !'recovery'.startsWith(w)) return w ? { caret: 0 } : INC;
  const k = (a[1] || '').toLowerCase(); if (!k) return INC;
  if ('interval'.startsWith(k)) { if (n) { d.err.interval = 300; return ''; } const v = +a[2]; if (!a[2]) return INC; if (!(Number.isInteger(v) && v >= 30 && v <= 86400)) return { caret: 2 }; d.err.interval = v; return ''; }
  if (!'cause'.startsWith(k)) return { caret: 1 };
  const x = (a[2] || '').toLowerCase(); if (!x) return INC;
  const cs = x === 'all' ? ERRC : ERRC.filter(z => z === x || (z.startsWith(x) && ERRC.filter(y => y.startsWith(x)).length === 1)); if (!cs.length) return { caret: 2 };
  if (n) d.err.causes = d.err.causes.filter(z => !cs.includes(z)); else for (const z of cs) if (!d.err.causes.includes(z)) d.err.causes.push(z);
  return '';
}
const LBS = ['dst-ip', 'dst-mac', 'dst-mixed-ip-port', 'dst-port', 'src-dst-ip', 'src-dst-mac', 'src-dst-mixed-ip-port', 'src-dst-port', 'src-ip', 'src-mac', 'src-mixed-ip-port', 'src-port'];
function cfgLb(S, a, n) { const d = R(S); if (d.kind !== 'sw') return INV; if (n) { d.lb = 'src-dst-mac'; return ''; } const x = (a[0] || '').toLowerCase(); if (!x) return INC; const m = LBS.find(z => z === x) || (LBS.filter(z => z.startsWith(x)).length === 1 ? LBS.find(z => z.startsWith(x)) : null); if (!m) return { caret: 0 }; d.lb = m; return ''; }
function defaultIf(S, a) {
  const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? caret(S, 'default interface ' + a.join(' '), 2).trim() : INC;
  for (const n of l) { if (d.kind === 'sw') { const keep = d.ifs[n].err; d.ifs[n] = Object.assign(mkPort(), n.startsWith('Vl') ? { sw: false, svi: true } : {}); d.ifs[n].err = keep; } }
  if (!S.L.boot) compute(S.L);
  return l.map(n => `Interface ${longIf(n)} set to default configuration`).join('\n');
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = cmdList(S);
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = cmdList(S, 'priv'); }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); }); if (c.ph && !part) opts.set(c.ph, ''); }
    if (prev.length === w.length && !part && !c.ph && !(c.sub && c.rest)) opts.set('<cr>', '');
  }
  return opts;
}
function iosHelp(S, line) {
  const o = iosWords(S, line); if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + k.padEnd(w) + (o.get(k) || '')).join('\n');
}
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const toks = tokenize(line), last = toks[toks.length - 1];
  const o = [...iosWords(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last && R(S).ifs[iff]) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  if (o.length > 1) { const common = o.reduce((acc, x) => { let k = 0; while (k < acc.length && acc[k] === x[k]) k++; return acc.slice(0, k); }); if (common.length > last.length) return line.slice(0, line.length - last.length) + common; }
  return null;
}

// ================================================================ administration : comptes, SSH, lignes, routes
function cfgIpGlobal(S, a, n) {
  const d = R(S), w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const KW = ['default-gateway', 'domain', 'domain-name', 'http', 'name-server', 'route', 'routing', 'ssh']; const kw = KW.find(x => x === w) || KW.find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  let r = a.slice(1);
  if (kw === 'domain' || kw === 'domain-name') {
    if (kw === 'domain') { if (!r[0]) return INC; if ('lookup'.startsWith(r[0].toLowerCase())) return ''; if (!'name'.startsWith(r[0].toLowerCase())) return { caret: 1 }; r = r.slice(1); }
    if (n) { d.dom = null; return ''; } if (!r[0]) return INC; d.dom = r[0]; return '';
  }
  if (kw === 'http' || kw === 'name-server') return '';
  if (kw === 'ssh') { const s = (r[0] || '').toLowerCase(); if (!s) return INC; if (!'version'.startsWith(s)) return /^(time-out|authentication-retries)$/.test(s) ? '' : { caret: 1 }; if (n) { d.sshv = null; return ''; } if (!r[1]) return INC; if (r[1] !== '2') return { caret: 2 }; d.sshv = 2; return d.rsa ? '' : 'Please create RSA keys to enable SSH (and of atleast 2048 bits for SSH v2).'; }
  if (kw === 'routing') { if (d.kind === 'sw') d.routing = !n; return ''; }
  if (kw === 'default-gateway') { if (d.kind !== 'sw') return INV; if (n) { d.dgw = null; return ''; } const ip = ip2n(r[0] || ''); if (ip == null) return r[0] ? { caret: 1 } : INC; d.dgw = ip; return ''; }
  const net = ip2n(r[0] || ''), m = ip2n(r[1] || ''), nh = ip2n(r[2] || '');
  if (n && r.length === 2) { d.routes = d.routes.filter(x => !(x.net === net && x.mask === m)); return ''; } if (r[0] && net == null) return { caret: 1 }; if (r[1] && (m == null || !isMask(m))) return { caret: 2 }; if (r.length < 3) return INC; if (nh == null) return { caret: 3 };
  if (((net & ~m) >>> 0) !== 0) return '%Inconsistent address and mask';
  if (n) { d.routes = d.routes.filter(x => !(x.net === net && x.mask === m && x.nh === nh)); return ''; }
  if (!d.routes.some(x => x.net === net && x.mask === m && x.nh === nh)) d.routes.push({ net, mask: m, nh }); return '';
}
// username NOM [privilege N] secret MDP
function cfgUser(S, a, n) {
  const d = R(S), u = a[0]; if (!u) return INC; if (n) { delete d.users[u]; return ''; } let r = a.slice(1), priv = d.users[u] ? d.users[u].priv : 1; if (!r.length) { d.users[u] = d.users[u] || { pw: null, priv: 1 }; return ''; }
  let k = 1; if (r[0].length > 1 && 'privilege'.startsWith(r[0].toLowerCase()) && !/^pa/i.test(r[0])) { if (!r[1]) return INC; priv = +r[1]; if (!(priv >= 0 && priv <= 15)) return { caret: 2 }; r = r.slice(2); k = 3; if (!r.length) { d.users[u] = { pw: d.users[u] ? d.users[u].pw : null, priv }; return ''; } }
  const w = r[0].toLowerCase(); if (!('secret'.startsWith(w) || ('password'.startsWith(w) && w.length > 1))) return { caret: k }; if (!r[1]) return INC; const pw = /^[059]$/.test(r[1]) && r[2] ? r.slice(2).join(' ') : r.slice(1).join(' ');
  d.users[u] = { pw, priv, clair: 'password'.startsWith(w) && w.length > 1 }; return '';
}
function cfgEnable(S, a, n) { const d = R(S), w = (a[0] || '').toLowerCase(); if (!w) return INC; const s = 'secret'.startsWith(w), p = 'password'.startsWith(w); if (!s && !p) return { caret: 0 }; if (n) { d.enable = null; return ''; } if (!a[1]) return INC; d.enable = a.slice(1).join(' '); d.enClair = p && !s; return ''; }
const RSA_ASK = 'Choose the size of the key modulus in the range of 512 to 4096 for your\n  General Purpose Keys. Choosing a key modulus greater than 512 may take\n  a few minutes.\n\nHow many bits in the modulus [2048]: ';
function rsaGen(S, bits) {
  const d = R(S), L = S.L; const neuf = !d.rsa; d.rsa = bits; if (neuf) emit(L, S.rn, '%SSH-5-ENABLED: SSH 2.0 has been enabled');
  return `% The key modulus size is ${bits} bits\n% Generating ${bits} bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was ${bits > 2048 ? 7 : 1} seconds)` + (bits < 2048 ? aide('cette clé est trop courte : les clients SSH actuels la refusent. Recommence avec 2048.') : '');
}
function cfgRsa(S, a, n) {
  const d = R(S); if (n) { d.rsa = null; return ''; }
  if (d.host === (d.kind === 'sw' ? 'Switch' : 'Router')) return `% Please define a hostname other than ${d.host}.`; if (!d.dom) return '% Please define a domain-name first.';
  const lire = x => { const b = x === '' ? 2048 : +x; return Number.isInteger(b) && b >= 512 && b <= 4096 ? b : null; };
  const t = `The name for the keys will be: ${d.host}.${d.dom}\n`; const k = a.findIndex(x => x.length > 1 && 'modulus'.startsWith(x.toLowerCase())); let bits = null; if (k >= 0) { if (!a[k + 1]) return INC; bits = lire(a[k + 1]); if (!bits) return { caret: k + 1 }; }
  const suite = () => bits ? t + '\n' + rsaGen(S, bits) : { out: t.trimEnd(), ask: RSA_ASK, then: x => { const b = lire(x); return b ? rsaGen(S, b) : { out: '% A decimal number between 512 and 4096.', ask: 'How many bits in the modulus [2048]: ', then: y => rsaGen(S, lire(y) || 2048) }; } };
  if (d.rsa && !S.L.boot) return { out: `% You already have RSA keys defined named ${d.host}.${d.dom}.`, ask: '% Do you really want to replace them? [yes/no]: ', then: x => /^y/i.test(x) ? suite() : '' };
  return suite();
}
function cfgLine(S, a) {
  const w = (a[0] || '').toLowerCase(); if (!w) return INC; const t = 'console'.startsWith(w) ? 'con' : 'vty'.startsWith(w) ? 'vty' : null; if (!t) return { caret: 0 }; if (!a[1]) return INC; const x = +a[1], y = a[2] != null ? +a[2] : x; if (!(x >= 0 && x <= 97)) return { caret: 1 }; if (!(y >= x && y <= 97)) return { caret: 2 }; if (t === 'con' && (x || y)) return { caret: 1 };
  S.ctx = t; S.hors = t === 'vty' && x > 0; if (t === 'vty' && y >= 15 && !x) R(S).lines.vty.all = true; S.ifs = []; S.mode = 'line'; return '';
}
const LN = S => S.hors ? {} : R(S).lines[S.ctx];
const LINE_CMDS = () => [
  C_('password', (S, a, n) => { if (!n && !a[0]) return INC; LN(S).pw = n ? null : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
  C_('login', (S, a, n) => { const l = LN(S); if (n) { l.login = null; return ''; } const w = (a[0] || '').toLowerCase(); if (!w) { l.login = 'line'; return l.pw || S.L.boot ? '' : `% Login disabled on line ${S.ctx === 'con' ? 0 : 1}, until 'password' is set`; } if (!'local'.startsWith(w)) return { caret: 0 }; l.login = 'local'; return ''; }, { rest: 1, sub: [['local', 'Local password checking']] }),
  C_('transport input', (S, a, n) => { if (S.ctx === 'con') return INV; const l = LN(S); if (n) { l.transport = null; return ''; } if (!a[0]) return INC; const p = a.map(x => ['all', 'none', 'ssh', 'telnet'].find(z => z.startsWith(x.toLowerCase()))); if (p.includes(undefined)) return { caret: p.indexOf(undefined) }; l.transport = p.includes('ssh') && p.includes('telnet') ? 'telnet ssh' : p[0]; return ''; }, { rest: 1, sub: [['all', 'All protocols'], ['none', 'No protocols'], ['ssh', 'TCP/IP SSH protocol'], ['telnet', 'TCP/IP Telnet protocol']] }),
  C_('exec-timeout', (S, a, n) => { if (n) { LN(S).exec = 10; return ''; } if (!a[0]) return INC; const v = +a[0]; if (!(v >= 0 && v <= 35791)) return { caret: 0 }; LN(S).exec = v; return ''; }, { rest: 1, ph: '<0-35791>' }),
  C_('logging synchronous', (S, a, n) => { LN(S).sync = !n; return ''; }),
  C_('exit', S => { S.mode = 'conf'; S.ctx = null; return ''; }), C_('end', S => endCfg(S)),
];
// SSH est prêt quand quelqu'un peut vraiment ouvrir une session ; sinon, dire ce qui manque
function sshManque(L, dn) {
  const d = L.D[dn], v = d.lines.vty; if (!d.rsa) return 'cle'; if (/^(telnet|none)$/.test(v.transport || '')) return 'transport'; if (v.login !== 'local') return 'login'; if (!Object.values(d.users).some(u => u.pw)) return 'compte'; return null;
}

// ================================================================ redémarrage, effacement
const DEMARRE = d => `\n${d.kind === 'sw' ? 'Initializing Hardware...\n\nSystem Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)' : 'Initializing Hardware ...\n\nSystem integrity status: 0x610'}\n${d.model} platform with ${d.kind === 'sw' ? '2097152' : '8388608'} Kbytes of main memory\n\nboot: reading file packages.conf\n###########################################################################\n`;
function relancer(S, how) {
  const L = S.L, dn = S.rn; reboot(L, dn, how); const d = L.D[dn]; if (S.via === 'vty') return { fin: `Connection to ${n2ipOu(S)} closed by remote host.\nConnection to ${n2ipOu(S)} closed.` }; sync(S);
  if (d.startup) return DEMARRE(d) + '\nPress RETURN to get started!\n' + aide('l\'équipement a relu sa startup-config. Tout ce qui n\'y était pas a disparu.').trimStart();
  return { out: DEMARRE(d) + '\n         --- System Configuration Dialog ---\n', ask: 'Would you like to enter the initial configuration dialog? [yes/no]: ', then: () => '\nPress RETURN to get started!\n' + aide('aucune startup-config : l\'équipement est revenu à ses réglages d\'usine. Le questionnaire de démarrage se refuse toujours avec no.').trimStart() };
}
const n2ipOu = S => S.ip || R(S).host;
function doReload(S, a) {
  if (/^(in|at|cancel)$/i.test(a[0] || '')) return aide('le redémarrage programmé existe sur le vrai switch, mais ce simulateur ne le joue pas. Ici, tape reload tout court.').trim();
  if (a[0]) return { caret: 0 }; const conf = () => ({ ask: 'Proceed with reload? [confirm]', then: x => /^n/i.test(x) ? '' : relancer(S, 'reload') });
  return X.isSaved(S.L, S.rn) ? conf() : { ask: 'System configuration has been modified. Save? [yes/no]: ', then: x => { if (/^y/i.test(x)) { saveCfg(S.L, S.rn); return Object.assign({ out: 'Building configuration...\n[OK]' }, conf()); } return /^n/i.test(x) ? conf() : { out: '% Please answer \'yes\' or \'no\'.', ask: 'System configuration has been modified. Save? [yes/no]: ', then: y => { if (/^y/i.test(y)) saveCfg(S.L, S.rn); return conf(); } }; } };
}
const effacer = S => ({ ask: 'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]', then: x => { if (/^n/i.test(x)) return ''; R(S).startup = null; ev(S.L, 'erase', { d: S.rn }); return '[OK]\nErase of nvram: complete'; } });
const sauver = S => { saveCfg(S.L, S.rn); return 'Building configuration...\n[OK]'; };
// ouverture du mode privilégié
function doEnable(S) {
  const d = R(S); if (S.mode === 'priv') return ''; if (!d.enable) { if (S.via === 'vty') return '% No password set'; S.mode = 'priv'; return ''; }
  let k = 0; const dem = () => ({ ask: 'Password: ', secret: true, then: x => { if (x === d.enable) { S.mode = 'priv'; return ''; } return ++k < 3 ? dem() : '% Bad secrets\n'; } }); return dem();
}
// fermeture : la console redemande un nom si elle est protégée ; une session SSH rend la main au poste
function doExit(S) {
  const d = R(S), l = d.lines.con; if (S.via === 'vty') return { fin: `Connection to ${n2ipOu(S)} closed.` }; S.mode = 'exec'; const t = `\n${d.host} con0 is now available\n\nPress RETURN to get started.\n`;
  if (!l.login || (l.login === 'line' && !l.pw)) return t;
  const nom = () => ({ ask: 'Username: ', then: u => ({ ask: 'Password: ', secret: true, then: p => { const z = d.users[u]; if (z && z.pw === p) { S.user = u; S.mode = z.priv === 15 ? 'priv' : 'exec'; return ''; } return Object.assign({ out: '% Login invalid\n' }, nom()); } }) });
  const mdp = () => ({ ask: 'Password: ', secret: true, then: p => p === l.pw ? '' : mdp() });
  return Object.assign({ out: t + '\n' + (d.banner ? d.banner + '\n' : '') + 'User Access Verification\n' }, l.login === 'local' ? nom() : mdp());
}
function endCfg(S) { S.mode = 'priv'; S.ifs = []; S.ctx = null; if (!S.L.boot) emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from console by ${S.user || 'console'}${S.via === 'vty' ? ` on vty0 (${S.from})` : S.user ? ' on console' : ''}`); return ''; }

// ================================================================ tables de commandes
const SHOWS = []; // rempli par engine-show.js
const E_ = (t, d) => [t, d];
function buildCmds() {
  const IF_COM = [
    C_('ip address', (S, a, n) => cfgIpAddr(S, a, n), { rest: 1, ph: 'A.B.C.D A.B.C.D' }), C_('ip helper-address', (S, a, n) => cfgHelper(S, a, n), { rest: 1, ph: 'A.B.C.D' }),
    C_('shutdown', (S, a, n) => cfgShut(S, a, n)), C_('description', (S, a, n) => a[0] || n ? eachIf(S, i => { i.desc = n ? '' : a.join(' '); }) : INC, { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }), C_('end', S => endCfg(S)),
  ];
  const IF_SW = [...IF_COM,
    C_('switchport', (S, a, n) => cfgSwitchport(S, a, n)),
    C_('switchport mode', (S, a, n) => cfgMode(S, a, n), { rest: 1, sub: [E_('access', 'Set trunking mode to ACCESS unconditionally'), E_('dynamic', 'Set trunking mode to dynamically negotiate access or trunk mode'), E_('trunk', 'Set trunking mode to TRUNK unconditionally')] }),
    C_('switchport nonegotiate', (S, a, n) => cfgNonego(S, a, n)),
    C_('switchport access vlan', (S, a, n) => cfgAccVlan(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk native vlan', (S, a, n) => cfgNative(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk allowed vlan', (S, a, n) => cfgAllowed(S, a, n), { rest: 1, sub: [E_('WORD', 'VLAN IDs of the allowed VLANs when this port is in trunking mode'), E_('add', 'add VLANs to the current list'), E_('all', 'all VLANs'), E_('except', 'all VLANs except the following'), E_('none', 'no VLANs'), E_('remove', 'remove VLANs from the current list')] }),
    C_('channel-group', (S, a, n) => cfgChannel(S, a, n), { rest: 1, ph: '<1-128> mode {active | passive | on | desirable | auto}' }),
    C_('spanning-tree', (S, a, n) => cfgIfStp(S, a, n), { rest: 1, sub: [E_('bpdufilter', 'Don\'t send or receive BPDUs on this interface'), E_('bpduguard', 'Don\'t accept BPDUs on this interface'), E_('cost', 'Change an interface\'s spanning tree port path cost'), E_('guard', 'Change an interface\'s spanning tree guard mode'), E_('port-priority', 'Change an interface\'s spanning tree port priority'), E_('portfast', 'Portfast options for the interface'), E_('vlan', 'VLAN Switch Spanning Tree')] }),
    C_('speed', () => '', { rest: 1, sub: [E_('10', 'Force 10 Mbps operation'), E_('100', 'Force 100 Mbps operation'), E_('1000', 'Force 1000 Mbps operation'), E_('auto', 'Enable AUTO speed configuration')] }), C_('duplex', () => '', { rest: 1, sub: [E_('auto', 'Enable AUTO duplex configuration'), E_('full', 'Force full duplex operation'), E_('half', 'Force half-duplex operation')] }),
  ];
  const IF_RT = [...IF_COM, C_('encapsulation dot1q', (S, a, n) => cfgEncap(S, ['dot1q', ...a], n), { rest: 1, ph: '<1-4094> [native]' }), C_('negotiation auto', () => '')];
  const CONF = [
    C_('hostname', (S, a, n) => { const d = R(S); if (n) { d.host = d.kind === 'rt' ? 'Router' : 'Switch'; return ''; } if (!a[0]) return INC; if (a[1]) return { caret: 1 }; if (!/^[a-z]([a-z0-9_-]*[a-z0-9])?$/i.test(a[0])) return '% Hostname contains one or more illegal characters.'; d.host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a) => cfgInterface(S, a), { rest: 1, ph: '<interface>' }),
    C_('ip', (S, a, n) => cfgIpGlobal(S, a, n), { rest: 1, sub: [E_('default-gateway', 'Specify default gateway (if not routing IP)'), E_('domain', 'IP DNS Resolver'), E_('route', 'Establish static routes'), E_('routing', 'Enable IP routing'), E_('ssh', 'Configure ssh options')] }),
    C_('username', (S, a, n) => cfgUser(S, a, n), { rest: 1, ph: 'WORD' }), C_('enable', (S, a, n) => cfgEnable(S, a, n), { rest: 1, sub: [E_('password', 'Assign the privileged level password'), E_('secret', 'Assign the privileged level secret')] }),
    C_('crypto key generate rsa', (S, a) => cfgRsa(S, a), { rest: 1, sub: [E_('general-keys', 'Generate a general purpose RSA key pair for signing and encryption'), E_('modulus', 'Provide number of modulus bits on the command line')] }), C_('crypto key zeroize rsa', S => cfgRsa(S, [], true)),
    C_('line', (S, a) => cfgLine(S, a), { rest: 1, sub: [E_('console', 'Primary terminal line'), E_('vty', 'Virtual terminal')] }),
    C_('banner motd', (S, a, n) => { const t = a.join(' '); if (n) { R(S).banner = null; return ''; } if (!t) return INC; const c = t[0], e = t.indexOf(c, 1); if (e < 0) return aide('écris le message entre deux signes identiques, sur une seule ligne : banner motd #Acces reserve#').trim(); R(S).banner = t.slice(1, e); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('service password-encryption', (S, a, n) => { R(S).spe = !n; return ''; }), C_('cdp run', () => ''), C_('lldp run', () => ''),
    C_('end', S => endCfg(S)), C_('exit', S => endCfg(S)),
  ];
  const CONF_SW = [...CONF,
    C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }), C_('vlan', (S, a, n) => cfgVlan(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('vtp mode', (S, a) => { const d = R(S), m = ['server', 'transparent', 'off'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (!m) return a[0] ? { caret: 0 } : INC; const M = m[0].toUpperCase() + m.slice(1); if (d.vtp.mode === m) return `Device mode already VTP ${M} for VLANS.`; d.vtp.mode = m; return `Setting device to VTP ${M} mode for VLANS.`; }, { rest: 1, sub: [E_('off', 'Set the device to off mode.'), E_('server', 'Set the device to server mode.'), E_('transparent', 'Set the device to transparent mode.')] }),
    C_('spanning-tree', (S, a, n) => cfgStpGlobal(S, a, n), { rest: 1, sub: [E_('extend', 'Spanning Tree 802.1t extensions'), E_('mode', 'Spanning tree operating mode'), E_('pathcost', 'Spanning tree pathcost options'), E_('portfast', 'Spanning tree portfast options'), E_('vlan', 'VLAN Switch Spanning Tree')] }),
    C_('errdisable', (S, a, n) => cfgErrdis(S, a, n), { rest: 1, sub: [E_('detect', 'Error disable detection'), E_('recovery', 'Error disable recovery')] }),
    C_('port-channel load-balance', (S, a, n) => cfgLb(S, a, n), { rest: 1, sub: LBS.map(x => E_(x, '')) }),
  ];
  const COM = [...SHOWS, C_('ping', (S, a) => X.IOS.doPing(S, a), { rest: 1, ph: 'WORD' }), C_('terminal length', () => '', { rest: 1, ph: '<0-511>' }), C_('terminal monitor', () => ''), C_('enable', S => doEnable(S)), C_('exit', S => doExit(S)), C_('logout', S => doExit(S))];
  const PRIV = [...COM,
    C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear mac address-table dynamic', () => '', { rest: 1, sub: [E_('interface', 'interface keyword'), E_('vlan', 'vlan keyword')] }),
    C_('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: x => { if (!/^n/i.test(x)) R(S).log = []; return ''; } })),
    C_('copy running-config startup-config', S => ({ ask: 'Destination filename [startup-config]? ', then: () => sauver(S) })),
    C_('write memory', sauver), C_('write', sauver), C_('write erase', effacer), C_('erase startup-config', effacer), C_('reload', (S, a) => doReload(S, a), { rest: 1 }),
    C_('delete', (S, a) => { const f = (a[0] || '').toLowerCase(); if (!f) return INC; if (!/^(flash:)?\/?vlan\.dat$/.test(f)) return `%Error deleting ${f.includes(':') ? f : 'flash:/' + f} (No such file or directory)`; return { ask: 'Delete filename [vlan.dat]? ', then: () => ({ ask: 'Delete flash:/vlan.dat? [confirm]', then: x => { if (!/^n/i.test(x)) R(S).vlanDel = true; return ''; } }) }; }, { rest: 1, ph: 'flash:vlan.dat' }),
  ];
  const VLAN = [
    C_('name', (S, a, n) => { const d = R(S); if (!a[0] && !n) return INC; if (a[1]) return { caret: 1 }; if (a[0] && a[0].length > 32) return { caret: 0 }; const pris = !n && Object.entries(d.vlans).find(([v, x]) => x.name === a[0] && !S.ctx.includes(+v)); if (pris) return `%VLAN Name already in use by VLAN ${pris[0]}`; for (const v of S.ctx) d.vlans[v].name = n ? 'VLAN' + pad4(v) : a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('state', (S, a) => { const x = ['active', 'suspend'].find(z => z.startsWith((a[0] || '-').toLowerCase())); if (!x) return a[0] ? { caret: 0 } : INC; for (const v of S.ctx) R(S).vlans[v].suspended = x === 'suspend'; return ''; }, { rest: 1, sub: [E_('active', 'VLAN Active State'), E_('suspend', 'VLAN Suspended State')] }),
    C_('exit', S => { S.mode = 'conf'; S.ctx = null; return ''; }), C_('end', S => endCfg(S)),
  ];
  const line = LINE_CMDS();
  // la configuration ne se montre pas au premier venu : il faut le mode privilégié
  const EXE = COM.filter(c => !/^show (running|startup)-config$/.test(c.w.join(' ')));
  return { sw: { exec: EXE, priv: PRIV, conf: CONF_SW, if: IF_SW, ifr: IF_SW, vlan: VLAN, line }, rt: { exec: EXE, priv: PRIV, conf: CONF, if: IF_RT, subif: IF_RT, line } };
}
let CMDS = null;
const cmdList = (S, mode) => { CMDS ||= buildCmds(); return (R(S).kind === 'rt' ? CMDS.rt : CMDS.sw)[mode || S.mode] || []; };

// ================================================================ exécution d'une ligne
// mots-clés du mode exec d'un vrai IOS XE, pour signaler les abréviations ambiguës (« c », « re », « co »…)
const EXEC_KW = ['archive', 'cd', 'clear', 'clock', 'configure', 'connect', 'copy', 'debug', 'delete', 'dir', 'disable', 'disconnect', 'enable', 'erase', 'exit', 'logout', 'more', 'ping', 'reload', 'rename', 'send', 'set', 'setup', 'show', 'ssh', 'telnet', 'terminal', 'traceroute', 'undebug', 'verify', 'where', 'write'];
// une réponse est un texte, ou { out?, ask, secret?, then } quand l'équipement pose une question, ou { fin } quand la session se ferme
function rendre(S, o, texte) {
  if (o && typeof o === 'object') { if (o.fin != null) return { out: o.fin, fin: true }; if (o.then) S.pending = o.then; return { out: o.out || '', ask: o.ask, secret: !!o.secret }; }
  return { out: texte != null ? texte : o || '' };
}
function iosExec(S, line) {
  const L = S.L; sync(S);
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!L.boot) compute(L); return rendre(S, o); }
  const [cmd, ...pipes] = line.split('|'); let toks = tokenize(cmd); if (!toks.length || toks[0][0] === '!') return { out: '' }; const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do') {
    if (toks.length < 2) return { out: INC.trim() }; const g = { m: S.mode, i: S.ifs, c: S.ctx }, w = iosPrompt(S).length; S.mode = 'priv'; const dec = w - iosPrompt(S).length + line.length - line.replace(/^\s*do\s+/i, '').length; const l2 = line.replace(/^\s*do\s+/i, ''), r = iosExec(S, l2); if (/^\s*\^/.test(r.out)) r.out = ' '.repeat(dec) + r.out; if (S.mode === 'priv' && S.dev === R(S)) { S.mode = g.m; S.ifs = g.i; S.ctx = g.c; } return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC.trim() }; }
  if (toks[0].toLowerCase() === 'default' && isCfg(mode) && toks[1] && /^int/i.test(toks[1])) return { out: defaultIf(S, toks.slice(2)) };
  if (!isCfg(mode) && toks.length === 1 && toks[0].toLowerCase() !== 'wr' && EXEC_KW.filter(k => k.startsWith(toks[0].toLowerCase())).length > 1 && !EXEC_KW.includes(toks[0].toLowerCase())) return { out: `% Ambiguous command:  "${line.trim()}"` };
  const clean = (neg ? 'no ' : '') + toks.join(' '), mark = p => caret(S, clean, p + (neg ? 1 : 0)).replace(/\n$/, '');
  let res = resolveCmd(cmdList(S, mode), toks);
  if (!res.c && !['exec', 'priv', 'conf'].includes(mode)) { const r2 = resolveCmd(cmdList(S, 'conf'), toks); if (r2.c) { S.mode = 'conf'; S.ifs = []; S.ctx = null; res = r2; } }
  if (!res.c && mode === 'exec' && resolveCmd(cmdList(S, 'priv'), toks).c) return { out: mark(0) };
  if (!res.c) return { out: res.err === 'amb' ? `% Ambiguous command:  "${line.trim()}"` : res.err === 'inc' ? INC.trim() : mark(res.pos) };
  let o = res.c.f(S, res.args, neg);
  if (o && typeof o === 'object' && o.caret != null) o = mark(o.caret + res.c.w.length); if (o === INV) o = mark(Math.max(0, toks.length - 1));
  if (!isCfg(mode)) ev(L, 'cmd', { d: S.rn, c: res.c.w.join(' '), a: res.args.join(' ').toLowerCase(), ...(S.via === 'vty' ? { via: 'ssh' } : {}) });
  if (typeof o === 'string' && pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) && !L.boot) compute(L);
  return rendre(S, o);
}
// explication en français d'une erreur d'IOS ; le message d'origine n'est jamais modifié
const MODEN = { priv: 'du mode privilégié (nom#) : tape enable', conf: 'de la configuration générale (config)# : tape configure terminal', if: 'd\'une interface (config-if)# : tape d\'abord interface, puis son nom', vlan: 'd\'un VLAN (config-vlan)# : tape d\'abord vlan, puis son numéro', line: 'd\'une ligne (config-line)# : tape d\'abord line vty 0 15 ou line con 0' };
function iosAide(S, line, out, mode0) {
  if (!/(^|\n)(%|Bad mask|Command rejected|Conflict|\s*\^)/.test(out) || /\[Aide\]/.test(out)) return '';
  const l = line.trim();
  if (/^% Ambiguous/.test(out)) return aide('plusieurs commandes commencent ainsi. Tape quelques lettres de plus, ou « ? » juste après le mot.');
  if (/Incomplete/.test(out) && /\/\d+$/.test(l)) return aide('IOS n\'accepte pas la forme /24 ici : écris le masque en quatre nombres, 255.255.255.0.');
  if (/Incomplete/.test(out)) return aide('il manque la suite. Retape la commande, ajoute une espace puis « ? » : l\'équipement montre ce qu\'il attend.');
  if (/hostname other than/.test(out)) return aide('la clé porte le nom de l\'équipement : donne-lui d\'abord un nom avec hostname.');
  if (/domain-name first/.test(out)) return aide('la clé porte aussi le nom de domaine : ip domain name aurora.local');
  if (/Login disabled/.test(out)) return aide('login demande un mot de passe de ligne. Pour utiliser les comptes créés avec username, écris login local.');
  if (/Access VLAN does not exist/.test(out)) return aide('le VLAN n\'existait pas, IOS vient de le créer sans nom. Vérifie que ce n\'est pas une faute de frappe.');
  if (/portfast should only/.test(out)) return aide('ce n\'est pas une erreur : IOS rappelle que ce réglage est réservé aux ports qui mènent à un seul appareil.');
  if (/increments of 4096/.test(out)) return aide('la priorité avance par pas de 4096. Exemple : 4096, 8192, 24576.');
  if (/overlaps/.test(out)) return aide('une autre interface de cet équipement a déjà une adresse dans ce réseau.');
  if (/LAN subinterface/.test(out)) return aide('dis d\'abord quel VLAN cette sous-interface écoute : encapsulation dot1Q 10, puis l\'adresse.');
  if (/same VID/.test(out)) return aide('ce numéro de VLAN est déjà pris par une autre sous-interface du même port.');
  if (/L2 links/.test(out)) return aide('un port de switch ne porte pas d\'adresse. Elle se met sur une interface de VLAN : interface vlan 99.');
  if (/^Bad mask/.test(out)) return aide('ce masque ne convient pas à cette adresse : c\'est l\'adresse du réseau ou de diffusion.');
  if (/^%Inconsistent/.test(out)) return aide('la première valeur doit être le début du réseau. Exemple : 10.10.40.0 255.255.255.0');
  if (/Bad secrets/.test(out)) return aide('trois mots de passe faux. Vérifie la touche Majuscule, puis retape enable.');
  if (/No password set/.test(out)) return aide('à distance, enable exige un mot de passe enable secret sur l\'équipement.');
  if (/Name already in use/.test(out)) return aide('deux VLAN ne peuvent pas porter le même nom.');
  if (/hostname contains/i.test(out)) return aide('lettres, chiffres et tirets seulement, sans accent ni espace, et une lettre au début.');
  if (/Unrecognized host/.test(out)) return aide('ping attend une adresse IP : quatre nombres séparés par des points.');
  if (/Conflict between/.test(out)) return aide('règle d\'abord le port en mode access ou trunk.');
  if (!/Invalid input/.test(out)) return '';
  if (/^(ipconfig|tracert|arp -a|netsh|dir|cls)\b/i.test(l)) return aide('cette commande s\'utilise sur un poste Windows. Change d\'onglet.');
  if (/\/\d+$/.test(l) && /^ip /i.test(l)) return aide('IOS n\'accepte pas la forme /24 ici : écris le masque en quatre nombres, 255.255.255.0.');
  if (/^name .* /i.test(l)) return aide('un nom de VLAN s\'écrit en un seul mot, sans espace.');
  if (R(S).kind === 'rt' && /^(vlan|switchport|spanning-tree|interface range)/i.test(l)) return aide('cette commande est faite pour un switch. Ici, tu es sur le routeur.');
  if (R(S).kind === 'sw' && /^encap/i.test(l)) return aide('encapsulation dot1Q se règle sur une sous-interface de routeur. Sur ce switch, le trunk utilise toujours 802.1Q.');
  if (/^int\S* .*,/i.test(l) || /^int\S* \S+ ?- ?\d+/i.test(l)) return aide('pour plusieurs ports à la fois, ajoute range : interface range gi1/0/1-4');
  const t = tokenize(l.replace(/^(do|no)\s+/i, '')), list = m => (R(S).kind === 'rt' ? CMDS.rt : CMDS.sw)[m];
  const k = ['priv', 'conf', 'if', 'vlan', 'line'].find(x => x !== mode0 && list(x) && resolveCmd(list(x), t).c && !(x === 'conf' && isCfg(mode0)));
  if (k) return aide(isCfg(mode0) && k === 'priv' ? 'cette commande s\'utilise hors du mode configuration. Tape end, ou mets do devant.' : `cette commande existe, mais à l'étage ${MODEN[k]}.`);
  return aide('le signe ^ montre l\'endroit où l\'équipement ne comprend plus. Vérifie l\'orthographe, ou tape « ? » à cet endroit.');
}

// ================================================================ configuration en texte
const secret9 = s => { const A = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'; let h = hash(s), o = ''; for (let i = 0; i < 57; i++) { h = Math.imul(h ^ (h >>> 13), 1540483477) + i >>> 0; o += A[h % 64]; } return `$9$${o.slice(0, 14)}$${o.slice(14)}`; };
const pw7 = s => { let h = hash('7' + s); return '0' + (h % 9 + 1) + Array.from(s, (c, i) => ((c.charCodeAt(0) ^ (h >>> i % 24)) & 255).toString(16).toUpperCase().padStart(2, '0')).join(''); };
function runPort(d, ifn) {
  const i = d.ifs[ifn], o = [`interface ${longIf(ifn)}`]; if (i.desc) o.push(' description ' + i.desc);
  if (d.kind === 'rt' || ifn.startsWith('Vl') || !i.sw) {
    if (d.kind === 'sw' && !ifn.startsWith('Vl')) o.push(' no switchport'); if (i.encap) o.push(` encapsulation dot1Q ${i.encap.v}${i.encap.native ? ' native' : ''}`);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); for (const h of i.helper) o.push(' ip helper-address ' + n2ip(h));
    if (i.shut) o.push(' shutdown'); if (d.kind === 'rt' && !ifn.includes('.')) o.push(' negotiation auto'); return o;
  }
  if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc); if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native); if (i.allowed) o.push(' switchport trunk allowed vlan ' + fmtVlans(i.allowed));
  if (i.mode === 'access' || i.mode === 'trunk') o.push(' switchport mode ' + i.mode); else if (i.mode === 'desirable') o.push(' switchport mode dynamic desirable'); if (i.nonego) o.push(' switchport nonegotiate');
  if (i.shut) o.push(' shutdown'); if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}`);
  if (i.stp.pf) o.push(' spanning-tree portfast' + { edge: '', trunk: ' trunk', disable: ' disable' }[i.stp.pf]); if (i.stp.bf) o.push(' spanning-tree bpdufilter ' + i.stp.bf); if (i.stp.bg) o.push(' spanning-tree bpduguard ' + i.stp.bg); if (i.stp.guard) o.push(' spanning-tree guard ' + i.stp.guard);
  for (const [t, m] of [['cost', i.stp.cost], ['port-priority', i.stp.prio]]) for (const [k, v] of Object.entries(m)) o.push(k === 'all' ? ` spanning-tree ${t} ${v}` : ` spanning-tree vlan ${k.slice(1)} ${t} ${v}`);
  return o;
}
const parPrio = tab => { const by = {}; for (const [v, p] of Object.entries(tab)) (by[p] ||= []).push(+v); return Object.entries(by).sort((a, b) => Math.min(...a[1]) - Math.min(...b[1])); };
function runLines(d) {
  const mdp = l => l.pw ? [' password ' + (d.spe ? '7 ' + pw7(l.pw) : l.pw)] : [], log = l => l.login === 'local' ? [' login local'] : l.login === 'line' ? [' login'] : [];
  const com = l => [...(l.exec !== 10 ? [` exec-timeout ${l.exec} 0`] : []), ...mdp(l), ...(l.sync ? [' logging synchronous'] : []), ...log(l)]; const c = d.lines.con, v = d.lines.vty, vt = l => [...com(l), ...(l.login ? [] : [' no login']), ' transport input ' + (l.transport || 'ssh')];
  return ['line con 0', ...com(c), ' stopbits 1', 'line vty 0 4', ...vt(v), 'line vty 5 15', ...(v.all ? vt(v) : [' login', ' transport input ssh'])];
}
// configuration complète, sans date : deux textes égaux veulent dire deux configurations égales
function runText(L, dn) {
  const d = L.D[dn], sw = d.kind === 'sw', ord = Object.keys(d.ifs).sort(X.ifSort), o = ['version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', ...(d.spe ? ['service password-encryption'] : []), '!', 'hostname ' + d.host, '!'];
  if (d.enable) o.push(d.enClair ? 'enable password ' + (d.spe ? '7 ' + pw7(d.enable) : d.enable) : 'enable secret 9 ' + secret9('en' + d.enable)); o.push('!', 'no aaa new-model'); if (sw) o.push(`switch 1 provision ${d.model.toLowerCase()}`); if (sw && d.routing) o.push('ip routing'); o.push('!'); if (d.dom) o.push('ip domain name ' + d.dom, '!');
  for (const [u, x] of Object.entries(d.users)) o.push(`username ${u}${x.priv !== 1 ? ' privilege ' + x.priv : ''}${x.pw ? x.clair ? ' password ' + (d.spe ? '7 ' + pw7(x.pw) : '0 ' + x.pw) : ' secret 9 ' + secret9(u + x.pw) : ''}`);
  if (sw) {
    if (d.vtp.mode !== 'server') o.push('vtp mode ' + d.vtp.mode); for (const c of d.err.causes) o.push('errdisable recovery cause ' + c); if (d.err.interval !== 300) o.push('errdisable recovery interval ' + d.err.interval);
    o.push('!', 'spanning-tree mode ' + d.stp.mode); if (d.stp.lgDef) o.push('spanning-tree loopguard default'); if (d.stp.pfDef) o.push('spanning-tree portfast default'); if (d.stp.bgDef) o.push('spanning-tree portfast bpduguard default'); if (d.stp.bfDef) o.push('spanning-tree portfast bpdufilter default'); if (d.stp.pcm === 'long') o.push('spanning-tree pathcost method long');
    o.push('spanning-tree extend system-id'); if (d.stp.off.length) o.push('no spanning-tree vlan ' + fmtVlans(d.stp.off)); for (const [p, l] of parPrio(d.stp.prio)) o.push(`spanning-tree vlan ${fmtVlans(l)} priority ${p}`); if (d.lb !== 'src-dst-mac') o.push('port-channel load-balance ' + d.lb); o.push('!');
    if (d.vtp.mode !== 'server') for (const v of Object.keys(d.vlans).map(Number)) if (v !== 1 && !d.vlans[v].unsup) o.push('vlan ' + v, ...(d.vlans[v].name !== 'VLAN' + pad4(v) ? [' name ' + d.vlans[v].name] : []), '!');
  }
  for (const n of ord.filter(x => x.startsWith('Po'))) o.push(...runPort(d, n), '!'); if (sw) o.push('interface GigabitEthernet0/0', ' vrf forwarding Mgmt-vrf', ' no ip address', ' shutdown', '!'); for (const n of ord.filter(x => !x.startsWith('Po'))) o.push(...runPort(d, n), '!');
  if (sw && d.dgw != null) o.push('ip default-gateway ' + n2ip(d.dgw)); o.push('ip forward-protocol nd'); for (const r of d.routes) o.push(`ip route ${n2ip(r.net)} ${n2ip(r.mask)} ${n2ip(r.nh)}`); if (d.sshv) o.push('ip ssh version 2'); o.push('!'); if (d.banner) o.push(`banner motd ^C${d.banner}^C`, '!');
  o.push(...runLines(d), '!', 'end'); return o.join('\n');
}

X.IOS = { R, INV, INC, C_, SHOWS, ifArg, aide, iosHelp, iosComplete, iosPrompt, iosAide, runPort, sync, tokenize };
Object.assign(X, { iosSession, iosExec, runText, runPort, sshManque, sshPret: (L, dn) => !sshManque(L, dn) && L.D[dn].rsa >= 2048 });
})(typeof window !== 'undefined' ? window : globalThis);
