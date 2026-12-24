/* Uptime · Relier les sites et les télétravailleurs (BTS SIO SISR) — adaptateur window.ENGINE : création d'une mission (routeurs
   Cisco, machines Debian, poste Windows), sauvegarde, sessions bash et IOS, aide en français, lecture de l'état par les
   objectifs, schéma du réseau. */
(function (G) {
'use strict';
const X = G.BVP, V = X.ios;
const { BUILTIN, BreakSig, CMD, ExitSig, PATHDIRS, PK, ShErr, can, gids, gname, gr, installBins, isEnabled, isSudoer, kids, lev, mkc, mountUsed, node, norm, openWriter, parse, pw, real, runNode, unitFiles, unitName } = X._;
const { HOTES, INET, flux, ifaceDe, lien, seen, ip4 } = X, f4 = V.n2ip;

// ===================================================================== création d'une mission
/* spec.net() -> { ios: { rn: { ifs, cfg } }, wan: { rn: 'Gi0/0/0' }, cgnat, linux: [...], win: { nom: { tun } }, prep(L, Hp), apres(L, Hp), reg, journal } */
const Hp = X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: H.boot }, o); }, dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: H.boot }; }, edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); }, wg: X.poserWg, lien: X.enLink,
  // une clé SSH déjà posée : privée sur la machine de départ, publique chez les autres
  cle(L, H, u, pass, cibles) { const P = pw(H, u), pub = X._.fakeB64('ssh' + H.name + u + '1', 43); H.nssh = 1; Hp.write(H, P.home + '/.ssh/id_ed25519', '-----BEGIN OPENSSH PRIVATE KEY-----\n' + X._.fakeB64('priv' + pub, 70) + '\n-----END OPENSSH PRIVATE KEY-----\n', 0o600, P.uid, P.gid, { cle: { pub, pass } }); Hp.write(H, P.home + '/.ssh/id_ed25519.pub', X.pubTxt(pub, `${u}@${H.name}`) + '\n', 0o644, P.uid, P.gid); for (const n of cibles) { const D = L.H[n], Q = pw(D, u), d = Q.home + '/.ssh'; if (!D.fs[d]) Hp.dir(D, d, 0o700, Q.uid, Q.gid); const f = d + '/authorized_keys'; Hp.write(D, f, ((D.fs[f] || {}).c || '') + X.pubTxt(pub, `${u}@${H.name}`) + '\n', 0o600, Q.uid, Q.gid); } return pub; },
};
const specIos = N => ({ routers: N.ios, wan: N.wan, cgnat: N.cgnat, inet: INET, hosts: Object.entries(HOTES).filter(([, h]) => h.r && N.ios[h.r]).map(([name, h]) => ({ name, ip: h.ip, r: h.r })) });
const attacher = L => { Object.defineProperty(L.V, 'mute', { get: () => !!L.mute, set() {}, configurable: true }); for (const rn of Object.keys(L.V.R)) L.R[rn] = L.V.R[rn]; for (const n of Object.keys(L.spec.routers || {})) if (!L.R[n]) L.R[n] = { out: [] }; };
function createLab(spec) {
  const t0 = spec.t0 || X.T0, N = spec.net(), L = { spec, t0, now: t0, boot: t0 - (4 * 864e5 + 2 * 36e5 + 13 * 6e4), H: {}, W: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480, cap: null, ui: {}, reg: N.reg ? JSON.parse(JSON.stringify(N.reg)) : [], srv: { nla: true, journal: [] }, jour: N.journal ? N.journal(t0) : [], pf: N.ios['fw-annecy'] ? X.pfNeuf() : null, mute: true };
  L.V = V.createLab(specIos(N), L); L.V.quiet = true; for (const n of N.linux || []) L.H[n] = X.makeHost(L, n); for (const [n, w] of Object.entries(N.win || {})) L.W[n] = { nom: n, tun: {}, log: [], nk: 0, ...w };
  if (N.prep) N.prep(L, Hp); for (const n in L.H) X.bootHost(L, L.H[n]); L.now = t0; if (N.apres) N.apres(L, Hp); L.V.quiet = false; V.compute(L.V); for (const r of Object.values(L.V.R)) r.out.length = 0; X.reveil(L);
  for (const n in L.H) { const H = L.H[n]; H.journal.sort((a, b) => a.t - b.t); for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } } L.st = { cmds: {} }; L.mute = false; attacher(L); return L;
}
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs, L: undefined }); } return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, V: V.snapshot(L.V), H: HS, W: L.W, st: L.st, job: L.job, cap: L.cap, reg: L.reg, srv: L.srv, jour: L.jour, pf: L.pf, ui: L.ui, sess: L.sessions.map(S => ({ name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) })) }); }
function restore(spec, json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json, L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, W: o.W, st: o.st, job: o.job, cap: o.cap, reg: o.reg, srv: o.srv, jour: o.jour, pf: o.pf, ui: o.ui || {}, R: {}, sessions: [], saved: {}, mute: true }; for (const s of o.sess || []) L.saved[s.name] = s;
  for (const n in L.H) for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 6 * 864e5, true); L.V = V.restore(specIos(spec.net()), o.V, L); L.mute = false; attacher(L); return L;
}
X.createLab = createLab; X.snapshot = snapshot; X.restore = restore;
// exécution d'une ligne sans terminal (ssh machine commande, jeux, essais)
function runAs(L, host, user, line, cwd) { const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' }, io = { out: t => { out += t; }, err: t => { out += t; }, inp: null }, pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 }; const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; } return { out, code }; }
X.runAs = runAs;

// ===================================================================== lecture de l'état par les objectifs (sans laisser de trace)
const quiet = (L, f) => { const m = L.mute, a = L.st, n = L.now, c = L.cap; L.mute = true; L.st = JSON.parse(JSON.stringify(a)); L.cap = null; try { return f(); } finally { L.mute = m; L.st = a; L.now = n; L.cap = c; } };
const fluxQ = (L, de, ip, pr, port) => quiet(L, () => flux(L, de, ip, pr, port, { muet: true }));
const api = X.api = {
  X, seen, quiet, host: (L, n) => L.H[n], file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? x.c || '' : null; }, node: (L, n, p) => node(L.H[n], p), pkg: (L, n, p) => !!L.H[n].pkgs[p], active: (L, n, u) => (L.H[n].svc[unitName(u)] || {}).active === 'active', enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)) === 'enabled',
  flux: fluxQ, joint: (L, de, ip, pr, port) => fluxQ(L, de, ip, pr, port).ok, wg: ifaceDe, lien: (L, n) => quiet(L, () => { const k = lien(L, n); return { ok: k.ok, why: k.why }; }), pub: (L, n) => { const t = ifaceDe(L, n); return t ? X.pubDe(t.priv) : null; },
  R: (L, rn) => L.V.R[rn], sa: (L, a, b) => V.api.sa(L.V, a, b), saved: (L, rn) => V.api.saved(L.V, rn), tun: (L, rn, i) => V.api.tunUp(L.V, rn, i), ping: (L, rn, d, s) => V.api.ping(L.V, rn, d, s), route: (L, rn, ip) => V.api.route(L.V, rn, ip), fort: (L, rn) => { const p = V.api.props(L.V, rn); return p.length > 0 && !p.some(V.api.weak); }, ip4, f4,
  run: runAs, clone: L => restore(L.spec, snapshot(L)), ssh: (L, n, u, m) => quiet(L, () => X.sshEssai(L, n, u, m)), cleSsh: (L, n, u) => { const x = node(L.H[n], (pw(L.H[n], u) || {}).home + '/.ssh/id_ed25519'); return x && x.cle ? { pub: x.cle.pub, pass: !!x.cle.pass, droits: !(x.m & 0o077) } : null; },
};

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/^Line unrecognized: `Adress/m, () => 'une faute de frappe : le mot attendu est Address, avec deux « d ».'], [/^Line unrecognized/m, () => 'WireGuard ne connaît pas ce mot. Vérifie l\'orthographe, et la section : [Interface] ou [Peer].'],
  [/Key is not the correct length or format/m, () => 'une clé fait 44 caractères et finit par « = ». Il en manque un morceau.'], [/wg-quick: `(\S+)' already exists/, () => 'le tunnel est déjà allumé. wg-quick down wg0, puis up, pour relire le fichier.'], [/wg-quick: .* does not exist/, () => 'ce fichier manque. Le tunnel wg0 se règle dans /etc/wireguard/wg0.conf.'], [/wg-quick must be run as root|Unable to access interface \w+: Operation not permitted/, () => 'il faut les droits d\'administrateur : ajoute sudo devant, ou ouvre une session avec sudo -i.'],
  [/world accessible/, () => 'ce fichier contient une clé privée et tout le monde peut le lire. chmod 600 corrige.'], [/Destination address required/, () => 'le tunnel est allumé, mais il ne sait pas où joindre l\'autre bout : regarde la ligne Endpoint.'],
  [/^ssh: connect .*timed out|^nc: .*timed out|^curl: \(28\)/m, () => 'aucune réponse : un filtrage jette la demande, ou le chemin manque.'], [/Connection refused|^curl: \(7\)/m, () => 'la machine répond, mais aucun service n\'attend sur ce port.'], [/Permission denied \(publickey\)/, () => 'ce serveur n\'accepte que les clés, et la tienne n\'y est pas déposée pour ce compte.'], [/Permission denied, please try again/, () => 'compte ou mot de passe incorrect.'], [/Name or service not known|Could not resolve host/, () => 'ce nom est inconnu d\'ici. Un nom interne ne se résout qu\'à l\'intérieur du réseau : utilise l\'adresse IP, ou /etc/hosts.'],
  [/^\/etc\/nftables\.conf:\d+/m, () => 'nft montre la ligne et souligne le mot en cause. Compare avec une règle qui fonctionne.'], [/Bad configuration option/, () => 'ce mot n\'existe pas dans ce fichier. Vérifie l\'orthographe.'], [/^bash: syntax error/m, () => 'la ligne est mal construite. Cherche un symbole en trop ou oublié : | & ; ( ) >'], [/sysctl: permission denied/, () => 'ce réglage touche le noyau : il faut sudo.'],
];
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'curl', 'echo', 'sort', 'find', 'apt', 'ping', 'ss', 'nc', 'ip', 'wg', 'wg-quick', 'nft', 'sysctl', 'umask', 'ssh', 'ssh-keygen', 'ssh-copy-id', 'diff']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
function aide(out, line) { if (/(systemctl\s+(status|--)|journalctl)/.test(line || '')) { if (/^\s+Active: active/m.test(out)) return null; out = out.trimEnd().split('\n').slice(-6).join('\n'); } for (const [re, f] of AIDES) { const m = re.exec(out); if (m) return '(aide) ' + f(m); } const m = /^bash: (\S+): command not found/m.exec(out); if (m) { const p = near(m[1]); return '(aide) ' + (/^wg/.test(m[1]) ? 'WireGuard n\'est pas installé sur cette machine : apt install wireguard.' : p ? `commande inconnue. Voulais-tu écrire ${p} ?` : 'commande inconnue : faute de frappe, ou logiciel absent.'); } return null; }

// ===================================================================== sessions interactives
function session(L, name) {
  const home = name, user = 'alternant';
  const S = { L, name, home, cur: { host: home, user, cwd: (pw(L.H[home], user) || {}).home || '/', umask: 0o022 }, stack: [], hist: [], sudo: {}, vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.hist = sv.hist || []; S.sudo = sv.sudo || {}; }
  L.sessions = L.sessions.filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] }; return S;
}
// la ligne contient-elle un sudo qui demandera le mot de passe ?
function usesSudo(n) { if (!n || typeof n !== 'object') return false; if (n.k === 'simple') return n.words[0] === 'sudo' && n.words.length > 1 && !/^-[kKVh]/.test(n.words[1]); return Object.values(n).some(v => Array.isArray(v) ? v.some(usesSudo) : usesSudo(v)); }
const LECTURE = '\nWe trust you have received the usual lecture from the local System\nAdministrator. It usually boils down to these three things:\n\n    #1) Respect the privacy of others.\n    #2) Think before you type.\n    #3) With great power comes great responsibility.\n\nFor security reasons, the password you type will not be visible.\n\n';
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null }; const R = L.R[S.name] = L.R[S.name] || { out: [] }; R.out = [];
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); L.st.here = `${S.cur.host}:${S.cur.cwd}`; const h = aide(out, S.ln) || S.doc; S.doc = null; if (h) R.out.push(h); return Object.assign({ out }, extra); };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const from = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${from} closed.\n` : k === 'sudo' || k === 'su' ? 'logout\n' : ''); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  const handle = (r, ctx) => { if (r && typeof r === 'object' && r.ask) { S.pend = r; S.pctx = ctx; return fin(r.secret ? { ask: r.ask, secret: true } : { ask: r.ask }); } if (typeof r === 'number') { S.last = r; if (S.rec) { S.rec.c = r; S.rec = null; } } if (ctx) post(ctx); return fin(); };
  const run = (ast, text) => {
    const H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, args: ['-bash'], funcs: S.funcs, last: S.last, umask: S.cur.umask, top: true, exp: S.exp || (S.exp = {}), oldpwd: S.oldpwd };
    const it = ast.items; const one = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && it[0].cmds[0].k === 'simple' ? it[0].cmds[0] : null; ctx.interactive = !!one && !it[0].neg;
    if (one && !one.redir.length && (one.words[0] === 'clear' || one.words[0] === 'reset')) return fin({ clear: true });
    if (one) { const w = one.words, n = w[0] === 'man' ? w[w.length - 1] : w.includes('--help') ? w[0] === 'sudo' ? w[1] : w[0] : null; if (n && X.DOC[n]) S.doc = '(aide) ' + X.DOC[n].fr; }
    const rec = { h: S.cur.host, u: S.cur.user, l: text, c: null }; L.st.lines = (L.st.lines || []).concat(rec).slice(-300); let code = 0;
    try { code = runNode(ast, ctx, io); } catch (e) { if (e instanceof ExitSig) ctx.exitReq = e.code; else if (e instanceof ShErr) { outs.push(e.msg + '\n'); code = e.code; } else if (e instanceof BreakSig) code = 0; else { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); code = 1; } }
    S.cur.cwd = ctx.cwd; S.oldpwd = ctx.oldpwd; S.cur.umask = ctx.umask; S.last = ctx.last = code; rec.c = code;
    if (ctx.pending) { const p = ctx.pending; ctx.pending = null; rec.c = null; S.rec = rec; return handle(p, ctx); } post(ctx); return fin();
  };
  L.now += 2000;
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, p.direct ? { outs, fin, run } : io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return p.direct ? r : handle(r, S.pctx); }
  const text = S.more != null ? S.more + '\n' + line : line; if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text); if (pr.incomplete) { S.more = text; S.doc = /<<-?\s*\S/.test(text) ? null : '(aide) la ligne n\'est pas finie, sans doute un guillemet oublié. Complète-la, ou abandonne avec Ctrl C.'; return fin({ ask: '> ' }); }
  S.more = null; S.ln = text; S.hist.push(text); if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  const key = `${S.cur.host}:${S.cur.user}`, H0 = L.H[S.cur.host];
  if (S.cur.user !== 'root' && usesSudo(pr.ast) && !(S.sudo[key] > L.now - 15 * 6e4)) {
    let tries = 0; H0.lect = H0.lect || {}; if (!H0.lect[S.cur.user]) { outs.push(LECTURE); H0.lect[S.cur.user] = 1; }
    // K : sorties de l'appel en cours (chaque saisie est un nouvel appel d'exec)
    const ask = K => { S.pend = { direct: true, cont: (l, K2) => { if (l && l === (H0.pw || {})[S.cur.user]) { if (isSudoer(H0, S.cur.user)) S.sudo[key] = L.now; return K2.run(pr.ast, text); } if (++tries >= 3) { K2.outs.push('sudo: 3 incorrect password attempts\n'); S.last = 1; return K2.fin(); } K2.outs.push('Sorry, try again.\n'); return ask(K2); } }; return K.fin({ ask: `[sudo] password for ${S.cur.user}: `, secret: true }); };
    return ask({ outs, fin, run });
  }
  return run(pr.ast, text);
}
// écriture par l'éditeur nano de l'application (app/term.js)
function writeText(S, file, value) { const L = S.L, H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, umask: S.cur.umask }; const p = file.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home); const c = mkc(ctx, { out() {}, err() {} }, ['nano'], {}); L.R[S.name].out = []; const w = openWriter(c, p, false); if (w.err) throw Error(`Error writing ${file}: ${w.err}`); w.write(value && !value.endsWith('\n') ? value + '\n' : value); w.close(); L.now += 2000; L.st.nano = (L.st.nano || 0) + 1; }
function prompt(S) { const H = S.L.H[S.cur.host], u = S.cur.user, home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host]; const last = /([^\s|;&]*)$/.exec(line)[1], before = line.slice(0, line.length - last.length); const su = /(^|\s)sudo\s+$/.test(before); const first = !before.trim() || /[|;&]\s*$/.test(before) || su || /(^|\s)(which|man|type)\s+$/.test(before); let cands;
  if (first && !last.includes('/')) { const bins = new Set(Object.keys(BUILTIN).filter(x => /^[a-z]{2,}$/.test(x))); for (const d of PATHDIRS) if (S.cur.user === 'root' || su || !d.endsWith('sbin')) { const r = real(H, d); for (const k of kids(H, r)) bins.add(k); } cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled)(\s+--now)?\s+$|journalctl(\s+\S+)*\s+-u\s+$/.test(before)) cands = unitFiles(H).filter(u => u.startsWith(last));
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dp = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dp.length); const r = real(H, norm(dp || '.', S.cur.cwd)); if (!r || !H.fs[r] || H.fs[r].t !== 'd' || !can(H, S.cur.user, r, 'r')) return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null; if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); return pfx.length > last.length ? before + pfx : null;
}
// ===================================================================== routeurs Cisco
const AIDEI = [
  [/^% Ambiguous command/m, () => 'plusieurs commandes commencent ainsi. Écris une ou deux lettres de plus.'], [/^% Incomplete command/m, () => 'la commande n\'est pas finie. Tape un espace puis « ? » pour voir la suite.'],
  [/^% Invalid input/m, (S, l) => /^\s*(interface|crypto|ip route|tunnel|ip access|ip nat)/i.test(l) && !V.isCfg(S.mode) ? 'cette commande se tape en mode configuration : configure terminal d\'abord.' : /^\s*(show|ping|write|debug|clear)/i.test(l) && V.isCfg(S.mode) ? 'cette commande se tape hors du mode configuration : end, ou « do » devant.' : /^\s*(show run|conf|debug|write|clear)/i.test(l) && S.mode === 'exec' ? 'il faut d\'abord enable, pour passer de « > » à « # ».' : 'le chapeau ^ montre le mot refusé. « ? » à cet endroit montre ce qui est possible.'],
  [/NO_PROPOSAL_CHOSEN/, () => 'les deux routeurs n\'ont aucune protection en commun. Compare leurs propositions.'], [/AUTHENTICATION_FAILED|Failed to verify peer's authentication|Failed to locate an item in the database/, () => 'les protections conviennent, mais l\'identité n\'est pas prouvée : clé partagée, adresse du pair ou profil.'], [/TS_UNACCEPTABLE/, () => 'les deux bouts ne sont pas d\'accord sur le trafic à protéger, ou l\'autre n\'a pas de tunnel vers toi.'], [/Maximum number of retransmissions/, () => 'l\'autre routeur ne répond pas : adresse, route, ou filtrage du port UDP 500.'],
];
const iosExec = (S, line) => { const L = S.top; L.now += 2000; const r = V.exec(S, line) || {}, R = L.R[S.name]; for (const x of [r.out || '', R.out.join('\n')]) { const a = AIDEI.find(z => z[0].test(x)); if (a) { R.out.push('(aide) ' + a[1](S, line)); break; } } const l = V.tok(line).join(' '); X.ev(L, 'ios', { h: S.name, l }); X.reveil(L); return r; };
const iosSession = (L, n) => { const S = V.session(L.V, n); S.kind = 'ios'; S.top = L; S.name = n; S.hist = []; S.noHelpKey = false; return S; };
const isI = (L, n) => !!L.V.R[n];
const session2 = (L, n) => isI(L, n) ? iosSession(L, n) : session(L, n), exec2 = (S, l) => S.kind === 'ios' ? iosExec(S, l) : exec(S, l), prompt2 = S => S.kind === 'ios' ? V.prompt(S) : prompt(S), complete2 = (S, l) => S.kind === 'ios' ? V.complete(S, l) : complete(S, l);
function classify(t) {
  if (/^\(aide\)/.test(t)) return 'bvp-aide'; if (/^\(simulation/.test(t)) return 'sys'; const i = V.classify(t); if (i) return i;
  if (/^●|^\s+Active: active|^interface: wg|^\s+latest handshake|Connection to .* succeeded|^64 bytes from|^Setting up |^Created symlink|^Number of key/.test(t)) return 'bvp-ok'; if (/^×|^\s+Active: failed|100% packet loss|^wg-quick: |^Line unrecognized|^Key is not|^Configuration parsing|^(bash|ssh|nc|curl|sudo|nft|wg|sysctl|mkdir|cat|cp|mv|rm|ls|chmod|chown): |^Error: |^Job for |^Unable to |^channel \d+: open failed|Permission denied|^\/etc\/\S+:\d+|^\/etc\/ssh\S+:? line|^\/usr\/bin\/ssh-copy-id: ERROR|^Host key verification/.test(t)) return 'err';
  if (/^Warning|^○|^\s+Active: inactive|^The authenticity|^@/.test(t)) return 'bvp-warn'; if (/^\[#\]|^(Installing|Summary:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'bvp-dim'; if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(Failed|error|fatal|refus|Bad)/.test(t) ? 'err' : /(Accepted|Started)/.test(t) ? 'bvp-ok' : 'bvp-dim'; return 'bvp-n';
}

// ===================================================================== onglets et schéma
function tabInfo(L, n) {
  if (isI(L, n)) { const N = L.V.c.sa.filter(s => s.a === n || s.b === n).length, g = Object.keys(L.V.c.gre).filter(k => k.startsWith(n + '|') && L.V.c.gre[k].peer).length; return { ok: N > 0, label: N ? `${N} tunnel${N > 1 ? 's' : ''} IPsec` : g ? 'tunnel GRE, en clair' : 'aucun tunnel' }; }
  const w = ifaceDe(L, n), H = L.H[n]; if (n === 'vpn01') return { ok: !!w, label: w ? `wg0, ${w.peers.length} pair${w.peers.length > 1 ? 's' : ''}` : 'WireGuard arrêté' }; if (H && !HOTES[n].r) { const k = w && lien(L, n).ok; return { ok: !!k, label: w ? (k ? 'tunnel relié' : 'tunnel sans réponse') : 'tunnel arrêté' }; } return { ok: true, label: HOTES[n].ip };
}
const legend = '<span class="bvp-lg esp">tunnel chiffré</span><span class="bvp-lg gre">tunnel en clair</span><span class="bvp-lg ko">tunnel en panne</span><span class="idle">Internet</span>';
const ICO = { srv: 'M-8,-9h16v7h-16zM-8,1h16v7h-16zM-4,-5.500h.1M-4,4.500h.1', pc: 'M-9,-8h18v12h-18zM-4,8h8M0,4v4', nomade: 'M-7,-7h14v10h-14zM-10,6h20', caisse: 'M-8,-2h16v9h-16zM-5,-8h7v6' };
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}), S = [], Y = {}, act = n => tabs.includes(n) ? `data-r="${esc(n)}" tabindex="0" role="button" aria-label="Terminal de ${esc(n)}"` : '';
  const boite = (n, x, y, ic, st = '') => { const h = HOTES[n]; Y[n] = [x, y]; return `<g class="bvp-tn ${tabs.includes(n) ? 'cl' : ''} ${sel === n ? 'sel' : ''} ${st}" ${act(n)}><rect x="${x - 74}" y="${y - 21}" width="148" height="42" rx="10"/><path class="ic" transform="translate(${x - 56},${y})" d="${ICO[ic]}"/><text x="${x - 38}" y="${y - 2}" class="nm">${esc(n)}</text><text x="${x - 38}" y="${y + 13}" class="ad">${h.ip}</text></g>`; };
  const rout = (n, x, y) => { Y[n] = [x, y]; return `<g class="bvp-tr ${tabs.includes(n) ? 'cl' : ''} ${sel === n ? 'sel' : ''}" ${act(n)}><circle cx="${x}" cy="${y}" r="23"/><path d="M${x - 12},${y - 5}h16m-5,-5l5,5l-5,5M${x + 12},${y + 6}h-16m5,-5l-5,5l5,5"/><text x="${x}" y="${y + 38}" class="nm">${esc(n)}</text></g>`; };
  const gauche = ['srv-web01', 'SRV-FICHIERS', 'vpn01', 'bastion01'].filter(n => n === 'SRV-FICHIERS' || L.H[n] || (n === 'srv-web01' && L.V.R['rt-lyon'])), droite = [['rt-lyon', 'PC-LOG01', 'pc'], ['fw-annecy', 'CAISSE-ANN01', 'caisse'], ['PC-THOMAS', null], ['PC-MAYA', null], ['PC-FANNY', null], ['poste-alt', null]].filter(([n]) => L.V.R[n] || L.H[n] || L.W[n]), H0 = 300, gy = i => 34 + (H0 - 92) * (gauche.length > 1 ? i / (gauche.length - 1) : 0.5), dy = i => droite.length > 1 ? 40 + (H0 - 96) * i / (droite.length - 1) : 140;
  S.push(`<rect x="6" y="6" width="292" height="${H0 - 12}" rx="16" class="bvp-tz"/><text x="284" y="26" class="bvp-tzt" text-anchor="end">Siège</text>`); const y0 = gy(0), y1 = gy(gauche.length - 1), my = 140; S.push(`<path class="bvp-tl" d="M182 ${Math.min(y0, my)}V${Math.max(y1, my)}M182 ${my}H222"/>`, ...gauche.map((n, i) => `<path class="bvp-tl" d="M160 ${gy(i)}H182"/>`));
  S.push(`<path class="bvp-tl" d="M268 ${my}H330"/>`); droite.forEach(([n, p], i) => S.push(`<path class="bvp-tl" d="M430 ${my}L${p ? 510 : 560} ${dy(i)}"/>`)); S.push(`<ellipse cx="380" cy="${my}" rx="56" ry="30" class="bvp-ti"/><text x="380" y="${my + 5}" class="bvp-tit">Internet</text>`);
  const nds = [rout('rt-siege', 245, my), ...gauche.map((n, i) => boite(n, 86, gy(i), 'srv'))]; droite.forEach(([n, p, ic], i) => { if (p) nds.push(`<path class="bvp-tl" d="M553 ${dy(i)}H608"/>`, rout(n, 530, dy(i)), boite(p, 682, dy(i), ic)); else nds.push(boite(n, 634, dy(i), 'nomade')); });
  const arc = (a, b, k, t, bas) => { const [ax, ay] = Y[a], [bx0, by] = Y[b], bx = HOTES[b] ? bx0 - 74 : bx0 - 24, sx = a === 'vpn01' ? ax + 74 : ax + 24, c1 = `${sx + 70},${ay + (bas ? 46 : -58)}`, c2 = `${bx - 70},${by + (bas ? 14 : -22)}`, d = `M${sx},${ay} C${c1} ${c2} ${bx},${by}`; S.push(`<path class="bvp-tt ${k}" d="${d}"/>`); if (k !== 'ko' && k !== 'off') S.push(`<circle r="4.500" class="bvp-tp ${k}"><animateMotion dur="2.4s" repeatCount="indefinite" path="${d}"/></circle>`); const tx = (sx + 3 * (sx + 70) + 3 * (bx - 70) + bx) / 8, ty = (ay + 3 * (ay + (bas ? 46 : -58)) + 3 * (by + (bas ? 14 : -22)) + by) / 8; const w = t.length * 6.300 + 14; nds.push(`<g class="bvp-tlb ${k}"><rect x="${tx - w / 2}" y="${ty - 10}" width="${w}" height="20" rx="10"/><text x="${tx}" y="${ty + 4}">${esc(t)}</text></g>`); };
  for (const [n] of droite) { if (L.V.R[n]) { const sa = V.api.sa(L.V, 'rt-siege', n), g = Object.keys(L.V.c.gre).some(k => k.startsWith('rt-siege|') && L.V.c.gre[k].peer === n), p = ['rt-siege', n].some(r => Object.values(L.V.R[r].ifs).some(i => i.name.startsWith('Tu') && i.tun.dst != null && (V.owner(L.V, i.tun.dst) || {}).rn === (r === n ? 'rt-siege' : n))); if (sa || g || p) arc('rt-siege', n, sa ? 'esp' : g ? 'gre' : 'ko', sa ? (sa.nt ? 'IPsec, UDP 4500' : 'IPsec') : g ? 'GRE en clair' : 'tunnel en panne'); } else { const w = ifaceDe(L, n); if (w && Y.vpn01) { const k = lien(L, n).ok; arc('vpn01', n, k ? 'esp' : 'ko', k ? 'WireGuard' : 'sans réponse', true); } } }
  svg.innerHTML = S.join('') + nds.join('');
}

// ===================================================================== contrat ENGINE
X.engine = { createLab, snapshot, restore, api, session: session2, exec: exec2, prompt: prompt2, complete: complete2, classify, writeText, tabInfo, legend, drawTopo, help: (S, l) => S.kind === 'ios' ? V.help(S, l) : X.HELP };
G.ENGINE = Object.assign({ consoles: L => X.consoles ? X.consoles(L) : [] }, X.engine);
})(typeof window !== 'undefined' ? window : globalThis);
