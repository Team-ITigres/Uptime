/* Uptime · Identité numérique et preuve électronique — terminal bash de la machine d'entraînement « labo » (Debian 13)
   et adaptateur window.ENGINE. Analyse lexicale reprise du cours « pki », allégée. Les messages sont ceux des vrais outils
   (coreutils, dig, whois, curl, OpenSSL 3.5) ; une ligne « Aide » en français suit les erreurs les plus fréquentes. */
(function (G) {
'use strict';
const X = G.IDN; const { fmt, sha256, bytes, hexOf, b64, unb64, fromUtf8, utf8, p2, H, D } = X.util; const FS = X.fs, HOME = X.HOME, K = X.keys, C = X.certs;
const HOST = 'labo', USER = 'alternant';

// ===================================================================== analyse d'une ligne
const OPS = ['&&', '||', '2>&1', '2>>', '2>', '>>', '<<', '|', ';', '>', '<'];
function lex(line, env) {
  const out = []; let i = 0, cur = null; const s = String(line);
  const push = () => { if (cur) { out.push(Object.assign({ t: 'w' }, cur)); cur = null; } };
  const variable = j => { const m = /^\$(?:\{(\w+)\}|(\w+)|\?)/.exec(s.slice(j)); return m ? [m[0].length, m[0] === '$?' ? String(env.code) : ({ HOME, USER, PWD: env.cwd, HOSTNAME: HOST })[m[1] || m[2]] || ''] : null; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '#' && !cur) break;
    if (c === '\'') { const j = s.indexOf('\'', i + 1); if (j < 0) throw new Error('quote'); cur = cur || { v: '' }; cur.v += s.slice(i + 1, j); cur.q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1; cur = cur || { v: '' }; while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && /["\\$`]/.test(s[j + 1] || '')) { cur.v += s[j + 1]; j += 2; continue; } const v = s[j] === '$' ? variable(j) : null; if (v) { cur.v += v[1]; j += v[0]; continue; } cur.v += s[j++]; } if (j >= s.length) throw new Error('quote'); cur.q = true; i = j + 1; continue; }
    if (c === '\\' && i + 1 < s.length) { cur = cur || { v: '' }; cur.v += s[i + 1]; cur.q = true; i += 2; continue; }
    if (c === '$') { const v = variable(i); if (v) { cur = cur || { v: '' }; cur.v += v[1]; i += v[0]; continue; } }
    const op = OPS.find(o => s.startsWith(o, i) && (o[0] !== '2' || !cur));
    if (op) { push(); out.push({ t: 'op', v: op }); i += op.length; continue; }
    cur = cur || { v: '' }; if (c === '~' && cur.v === '' && !cur.q && /^~(\/|\s|$)/.test(s.slice(i))) { cur.v += HOME; i++; continue; }
    if (/[*?]/.test(c)) cur.g = true; cur.v += c; i++;
  }
  push(); return out;
}
class Syn extends Error {}
function parse(toks) {
  const groups = []; let pipe = [], cmd = { w: [], r: [] }, sep = null;
  const endCmd = tok => { if (!cmd.w.length && !cmd.r.length) throw new Syn(tok); pipe.push(cmd); cmd = { w: [], r: [] }; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'w') { cmd.w.push(t); continue; }
    if (t.v === '|') { endCmd('|'); if (i === toks.length - 1) throw new Syn('newline'); continue; }
    if (['&&', '||', ';'].includes(t.v)) { endCmd(t.v); groups.push({ sep, pipe }); pipe = []; sep = t.v; continue; }
    if (t.v === '2>&1') { cmd.r.push({ op: t.v }); continue; }
    const nx = toks[++i]; if (!nx || nx.t !== 'w') throw new Syn(nx ? nx.v : 'newline'); cmd.r.push({ op: t.v, f: nx.v });
  }
  if (cmd.w.length || cmd.r.length) endCmd(''); if (pipe.length) groups.push({ sep, pipe }); else if (sep && sep !== ';') throw new Syn('newline');
  return groups;
}
const abs = (S, p) => FS.norm(String(p).startsWith('/') ? p : S.cwd + '/' + p);
const globRe = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
const expand = (S, w) => { if (!w.g || w.q) return [w.v]; const i = w.v.lastIndexOf('/'), pre = w.v.slice(0, i + 1), re = globRe(w.v.slice(i + 1)); const m = FS.list(S.L, abs(S, pre || '.')).map(e => e[0]).filter(n => re.test(n) && (!n.startsWith('.') || w.v.slice(i + 1).startsWith('.'))); return m.length ? m.map(n => pre + n) : [w.v]; };

// ===================================================================== résultats et saisies
const ok = (o = '', extra) => Object.assign({ o, c: 0 }, extra);
const fail = (e, c = 1, aide) => ({ e, c, aide });
const need = (prompt, k, secret) => ({ need: { prompt, k, secret: !!secret } });
const then = (r, f) => r.need ? { need: Object.assign({}, r.need, { k: v => then(r.need.k(v), f) }) } : f(r);
const NOENT = 'No such file or directory';
const readF = (x, f) => { const p = abs(x.S, f); if (FS.isDir(x.L, p)) return { err: 'Is a directory' }; const c = FS.read(x.L, p); if (c == null) return { err: NOENT }; if (!(x.L.fs[p].m & 0o400)) return { err: 'Permission denied' }; return { p, c }; };
const saveF = (x, f, c, o) => { const p = abs(x.S, f); if (p === '/dev/null') return null; if (FS.isDir(x.L, p)) return 'Is a directory'; if (!FS.isDir(x.L, FS.dirOf(p))) return NOENT; const old = x.L.fs[p]; if (old && !(old.m & 0o200)) return 'Permission denied'; if (!p.startsWith(HOME + '/') && !p.startsWith('/tmp/')) return 'Permission denied'; FS.write(x.L, p, c, o); return null; };
const split = (args, withVal = '') => { const f = {}, rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; if (/^-[A-Za-z]/.test(a)) { for (let k = 1; k < a.length; k++) { if (withVal.includes(a[k])) { f[a[k]] = a.slice(k + 1) || args[++i]; break; } f[a[k]] = true; } } else if (a.startsWith('--')) f[a.slice(2)] = true; else rest.push(a); } return { f, rest }; };
const H_FILE = 'Le nom du fichier ne correspond à rien ici. Regarde avec « ls », et complète avec la touche Tab.';

// ===================================================================== commandes de base
const CMD = {};
CMD.help = () => ok(`Commandes de l'atelier (bash, Debian 13) :
  se repérer    pwd, ls -l, cd, tree, history, clear, date, whoami
  fichiers      cat, less, head, tail, grep, wc, diff, cp, mv, rm, mkdir, touch, chmod, nano, echo "texte" > fichier
  noms et DNS   whois <nom>, dig <nom> [A|MX|NS|TXT] [+short], host <nom>
  web           curl -sI <adresse>, curl -o <fichier> <adresse>
  empreintes    sha256sum <fichier>, sha256sum -c <liste>, base64
  OpenSSL       openssl dgst | genpkey | pkey | enc | x509 | s_client | ts | rand | version
Une commande te manque ? « man <commande> » donne un résumé en français. Flèche haut : commande précédente. Tab : compléter.`);
CMD.pwd = x => ok(x.S.cwd); CMD.whoami = () => ok(USER); CMD.hostname = () => ok(HOST); CMD.id = () => ok('uid=1000(alternant) gid=1000(alternant) groups=1000(alternant),27(sudo)');
CMD.true = () => ok(); CMD.false = () => ({ c: 1 }); CMD.clear = () => ({ c: 0, clear: true });
CMD.date = (x, a) => a[0] === '+%F' ? ok(fmt.iso(x.L.now + H)) : ok(fmt.date(x.L.now));
CMD.history = x => ok(x.S.hist.map((h, i) => String(i + 1).padStart(5) + '  ' + h).join('\n'));
CMD.cd = (x, a) => { const p = a[0] === '-' ? x.S.old || x.S.cwd : abs(x.S, a[0] || HOME); if (!FS.isDir(x.L, p)) return fail(`bash: cd: ${a[0]}: ${FS.read(x.L, p) != null ? 'Not a directory' : NOENT}`, 1, 'Le dossier n’existe pas à cet endroit. « ls » montre ce qui se trouve ici, « cd » seul te ramène chez toi.'); x.S.old = x.S.cwd; x.S.cwd = p; return ok(); };
const mode = (m, d) => (d ? 'd' : '-') + [6, 3, 0].map(k => { const v = m >> k & 7; return (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-'); }).join('');
CMD.ls = (x, a) => {
  const { f, rest } = split(a); const T = rest.length ? rest : ['.']; const out = []; let e = '', c = 0;
  const long = rows => { const w = Math.max(1, ...rows.map(r => String(r[2]).length)); return rows.map(r => `${r[0]} ${r[4] ? 2 : 1} alternant alternant ${String(r[2]).padStart(w)} ${fmt.ls(r[3])} ${r[1]}`); };
  const row = (n, p, d) => d ? [mode(0o755, true), n, 4096, x.L.t0, true] : [mode(x.L.fs[p].m), n, FS.size(x.L.fs[p].c), x.L.fs[p].t];
  for (const t of T) {
    const p = abs(x.S, t);
    if (x.L.fs[p]) { out.push(f.l ? long([row(t, p)])[0] : t); continue; }
    if (!FS.isDir(x.L, p)) { e += (e ? '\n' : '') + `ls: cannot access '${t}': ${NOENT}`; c = 2; continue; }
    const en = FS.list(x.L, p).filter(([n]) => f.a || !n.startsWith('.')); if (T.length > 1) out.push(t + ':');
    if (f.l) { out.push('total ' + en.length * 4); out.push(...long(en.map(([n, k]) => row(n, p === '/' ? '/' + n : p + '/' + n, k === 'd')))); } else if (en.length) out.push(en.map(([n]) => n).join('  '));
  }
  return { o: out.join('\n'), e, c, aide: e ? H_FILE : '' };
};
CMD.tree = (x, a) => { const r = abs(x.S, a[0] || '.'); if (!FS.isDir(x.L, r)) return fail(`${a[0]}  [error opening dir]`); const out = [a[0] || '.']; let nd = 0, nf = 0; const walk = (p, pre) => FS.list(x.L, p).forEach(([n, k], i, all) => { const last = i === all.length - 1; out.push(pre + (last ? '└── ' : '├── ') + n); if (k === 'd') { nd++; walk(p + '/' + n, pre + (last ? '    ' : '│   ')); } else nf++; }); walk(r, ''); out.push('', `${nd} director${nd === 1 ? 'y' : 'ies'}, ${nf} file${nf === 1 ? '' : 's'}`); return ok(out.join('\n')); };
const each = (x, name, files, f) => { let o = [], e = [], c = 0, raw = null; for (const n of files) { const r = readF(x, n); if (r.err) { e.push(`${name}: ${n}: ${r.err}`); c = 1; continue; } if (typeof r.c !== 'string') raw = r.c; o.push(f(FS.text(r.c), n, r.c)); X.ev(x.L, 'lire', { p: r.p }); } return { o: o.join('\n'), e: e.join('\n'), c, raw: files.length === 1 ? raw : null, aide: c ? H_FILE : '' }; };
const chomp = s => s.replace(/\n$/, '');
CMD.cat = (x, a) => { const files = a.filter(s => !/^-[nA]+$/.test(s)); if (!files.length) return ok(chomp(FS.text(x.in || '')), { raw: x.in && typeof x.in !== 'string' ? x.in : null }); return each(x, 'cat', files, t => a.includes('-n') ? chomp(t).split('\n').map((l, i) => String(i + 1).padStart(6) + '\t' + l).join('\n') : chomp(t)); };
CMD.less = CMD.more = CMD.cat;
const cut = (x, a, from) => { let n = 10; const files = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = Math.abs(+a[++i]); else if (/^-n?\d+$/.test(a[i])) n = +a[i].replace(/\D/g, ''); else files.push(a[i]); } const f = t => { const l = chomp(t).split('\n'); return (from ? l.slice(0, n) : l.slice(-n)).join('\n'); }; return files.length ? each(x, from ? 'head' : 'tail', files, f) : ok(f(FS.text(x.in || ''))); };
CMD.head = (x, a) => cut(x, a, true); CMD.tail = (x, a) => cut(x, a, false);
CMD.wc = (x, a) => { const { f, rest } = split(a); const cnt = (t, n, r) => { const v = [t.split('\n').length - 1, t.split(/\s+/).filter(Boolean).length, r == null ? utf8(t).length : FS.size(r)]; const s = f.l ? [v[0]] : f.w ? [v[1]] : f.c ? [v[2]] : v; return s.join(' ') + (n ? ' ' + n : ''); }; return rest.length ? each(x, 'wc', rest, (t, n, r) => cnt(t, n, r)) : ok(cnt(FS.text(x.in || ''), '')); };
CMD.grep = (x, a) => {
  const { f, rest } = split(a, 'ABC'); const pat = rest.shift(); if (pat == null) return fail('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', 2);
  let re; try { re = new RegExp(f.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : f.E ? pat : pat.replace(/\\\|/g, '|'), f.i ? 'i' : ''); } catch (e) { return fail(`grep: Invalid regular expression`, 2); }
  let hit = false; const g = (t, n) => { const L0 = chomp(t).split('\n'); const keep = new Set(); L0.forEach((l, i) => { if (re.test(l) !== !!f.v) { hit = true; for (let k = Math.max(0, i - (+f.B || +f.C || 0)); k <= Math.min(L0.length - 1, i + (+f.A || +f.C || 0)); k++) keep.add(k); } }); const pre = rest.length > 1 ? n + ':' : ''; return f.c ? pre + keep.size : [...keep].map(k => pre + (f.n ? k + 1 + ':' : '') + L0[k]).join('\n'); };
  if (!rest.length) { const o = g(FS.text(x.in || ''), ''); return { o, c: hit ? 0 : 1 }; }
  const r = each(x, 'grep', rest, g); r.o = r.o.split('\n').filter((l, i, all) => l || all.length === 1).join('\n'); r.raw = null; if (!r.c) r.c = hit ? 0 : 1; return r;
};
CMD.echo = (x, a) => { let nl = true, esc = false; while (/^-[ne]+$/.test(a[0] || '')) { const s = a.shift(); if (s.includes('n')) nl = false; if (s.includes('e')) esc = true; } const t = a.join(' '); return { o: esc ? t.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : t, c: 0, nl }; };
CMD.printf = (x, a) => { const f = (a.shift() || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); let o = ''; do { o += f.replace(/%s/g, () => a.length ? a.shift() : ''); } while (a.length && /%s/.test(f)); return { o, c: 0, nl: false }; };
CMD.touch = (x, a) => { for (const f of a) { const p = abs(x.S, f); if (x.L.fs[p]) x.L.fs[p].t = x.L.now; else { const e = saveF(x, f, ''); if (e) return fail(`touch: cannot touch '${f}': ${e}`); } } return ok(); };
CMD.mkdir = (x, a) => { const { f, rest } = split(a); if (!rest.length) return fail('mkdir: missing operand\nTry \'mkdir --help\' for more information.'); for (const d of rest) { const p = abs(x.S, d); if (FS.isDir(x.L, p)) { if (f.p) continue; return fail(`mkdir: cannot create directory ‘${d}’: File exists`, 1, 'Le dossier existe déjà : tu peux t’en servir tel quel.'); } if (!f.p && !FS.isDir(x.L, FS.dirOf(p))) return fail(`mkdir: cannot create directory ‘${d}’: ${NOENT}`, 1, 'Le dossier parent manque. L’option -p crée toute la suite de dossiers.'); if (!p.startsWith(HOME)) return fail(`mkdir: cannot create directory ‘${d}’: Permission denied`); FS.mkdirp(x.L, p); } return ok(); };
const cpmv = (nm, x, a) => {
  const { rest } = split(a); if (rest.length < 2) return fail(rest.length ? `${nm}: missing destination file operand after '${rest[0]}'` : `${nm}: missing file operand`, 1, 'Il faut deux noms : le fichier de départ, puis l’arrivée.');
  const dst = rest.pop(), dp = abs(x.S, dst), dd = FS.isDir(x.L, dp); if (rest.length > 1 && !dd) return fail(`${nm}: target '${dst}': ${NOENT}`);
  for (const s of rest) { const sp = abs(x.S, s); const n = x.L.fs[sp]; if (!n) return fail(`${nm}: ${FS.isDir(x.L, sp) ? `-r not specified; omitting directory '${s}'` : `cannot stat '${s}': ${NOENT}`}`, 1, H_FILE); const e = saveF(x, dd ? dst + '/' + FS.baseOf(sp) : dst, n.c, { m: n.m, t: nm === 'mv' ? n.t : x.L.now }); if (e) return fail(`${nm}: cannot create regular file '${dst}': ${e}`); if (nm === 'mv') FS.del(x.L, sp); }
  return ok();
};
CMD.cp = (x, a) => cpmv('cp', x, a); CMD.mv = (x, a) => cpmv('mv', x, a);
CMD.rm = (x, a) => { const { f, rest } = split(a); if (!rest.length) return fail('rm: missing operand'); for (const s of rest) { const p = abs(x.S, s); if (x.L.fs[p]) { FS.del(x.L, p); continue; } if (FS.isDir(x.L, p)) { if (!f.r && !f.R) return fail(`rm: cannot remove '${s}': Is a directory`); if (!p.startsWith(HOME + '/')) return fail(`rm: cannot remove '${s}': Permission denied`); x.L.dirs = x.L.dirs.filter(d => d !== p && !d.startsWith(p + '/')); for (const k in x.L.fs) if (k.startsWith(p + '/')) FS.del(x.L, k); continue; } if (!f.f) return fail(`rm: cannot remove '${s}': ${NOENT}`, 1, H_FILE); } return ok(); };
CMD.chmod = (x, a) => { if (a.length < 2) return fail('chmod: missing operand', 1, 'Exemple : chmod 600 fichier (toi seul peux lire et écrire).'); const [m, ...files] = a; for (const f of files) { const p = abs(x.S, f); const n = x.L.fs[p]; if (!n) return fail(`chmod: cannot access '${f}': ${NOENT}`, 1, H_FILE); if (/^[0-7]{3,4}$/.test(m)) n.m = parseInt(m, 8) & 0o777; else { const k = /^([ugoa]*)([+=-])([rwx]*)$/.exec(m); if (!k) return fail(`chmod: invalid mode: ‘${m}’`); const w = k[1] && !k[1].includes('a') ? k[1] : 'ugo'; const b = [...k[3]].reduce((s, c) => s | { r: 4, w: 2, x: 1 }[c], 0); for (const c of w) { const sh = { u: 6, g: 3, o: 0 }[c]; if (k[2] === '=') n.m &= ~(7 << sh); if (k[2] === '-') n.m &= ~(b << sh); else n.m |= b << sh; } } } return ok(); };
CMD.diff = (x, a) => {
  const { rest } = split(a); if (rest.length < 2) return fail(`diff: missing operand after '${rest[0] || 'diff'}'`, 2); const A = readF(x, rest[0]), B = readF(x, rest[1]); for (const [r, n] of [[A, rest[0]], [B, rest[1]]]) if (r.err) return fail(`diff: ${n}: ${r.err}`, 2, H_FILE);
  X.ev(x.L, 'diff', { a: A.p, b: B.p }); if (FS.shaOf(A.c) === FS.shaOf(B.c)) return ok(); if (typeof A.c !== 'string' || typeof B.c !== 'string') return { o: `Binary files ${rest[0]} and ${rest[1]} differ`, c: 2 };
  const u = chomp(A.c).split('\n'), v = chomp(B.c).split('\n'); const n = u.length, m = v.length; const T = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = u[i] === v[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const out = []; let i = 0, j = 0; const rg = (s, e) => e - s > 1 ? `${s + 1},${e}` : String(e - s ? s + 1 : s);
  while (i < n || j < m) { if (i < n && j < m && u[i] === v[j]) { i++; j++; continue; } const i0 = i, j0 = j; while ((i < n || j < m) && !(i < n && j < m && u[i] === v[j])) { if (j >= m || (i < n && T[i + 1][j] >= T[i][j + 1])) i++; else j++; } const k = i > i0 && j > j0 ? 'c' : i > i0 ? 'd' : 'a'; out.push(rg(i0, i) + k + rg(j0, j), ...u.slice(i0, i).map(l => '< ' + l)); if (k === 'c') out.push('---'); out.push(...v.slice(j0, j).map(l => '> ' + l)); }
  return { o: out.join('\n'), c: 1 };
};
CMD.sort = (x, a) => { const { f, rest } = split(a); const s = t => { let l = chomp(t).split('\n').sort(); if (f.u) l = [...new Set(l)]; if (f.r) l.reverse(); return l.join('\n'); }; return rest.length ? each(x, 'sort', rest, s) : ok(s(FS.text(x.in || ''))); };
CMD.tee = (x, a) => { const { f, rest } = split(a); for (const n of rest) { const e = saveF(x, n, f.a ? (FS.read(x.L, abs(x.S, n)) || '') + (x.in || '') : x.in || ''); if (e) return fail(`tee: ${n}: ${e}`); } return ok(chomp(FS.text(x.in || ''))); };
CMD.file = (x, a) => each(x, 'file', a, (t, n, c) => `${n}: ${typeof c !== 'string' ? c.bin === 'enc' ? 'openssl enc\'d data with salted password' : 'data' : /^%PDF/.test(t) ? 'PDF document, version 1.7' : /BEGIN CERTIFICATE/.test(t) ? 'PEM certificate' : /BEGIN PRIVATE KEY/.test(t) ? 'OpenSSH private key (no password)'.replace('OpenSSH', 'PEM') : /BEGIN PUBLIC KEY/.test(t) ? 'ASCII text' : /^<!doctype html/i.test(t) ? 'HTML document, Unicode text, UTF-8 text' : t ? 'Unicode text, UTF-8 text' : 'empty'}`);
CMD.nano = () => fail('[Simulation] nano s’ouvre depuis le terminal de la mission : tape « nano » suivi du nom du fichier, seul sur la ligne.');
CMD.sudo = () => fail('[Simulation] Rien ici ne demande les droits d’administrateur : retape la commande sans sudo.');
CMD.exit = CMD.logout = () => ok('[Simulation] La session reste ouverte.');
CMD.ping = (x, a) => { const n = a.find(s => !s.startsWith('-') && !/^\d+$/.test(s)); const r = n && X.dns.resolve(x.L, n, 'A').ans[0]; if (!r) return fail(`ping: ${n || ''}: Name or service not known`, 2); return ok(`PING ${n} (${r.data}) 56(84) bytes of data.\n` + [1, 2, 3].map(i => `64 bytes from ${r.data}: icmp_seq=${i} ttl=56 time=${11 + i}.${i * 3 % 10} ms`).join('\n') + `\n\n--- ${n} ping statistics ---\n3 packets transmitted, 3 received, 0% packet loss, time 2003ms`); };

// ===================================================================== noms de domaine et DNS
CMD.whois = (x, a) => { const q = a.find(s => !s.startsWith('-')); if (!q) return fail('Usage: whois [OPTION]... OBJECT...', 1, 'Donne le nom à chercher, par exemple : whois aurora-sport.fr'); const w = X.names.whois(x.L, q.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')); X.ev(x.L, 'whois', { q: q.toLowerCase() }); return { o: w.out, c: w.none ? 1 : 0, aide: w.none ? 'Aucune fiche : ce nom n’appartient à personne. Vérifie l’orthographe avant de conclure.' : '' }; };
const TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT', 'CNAME', 'SOA', 'ANY'];
CMD.dig = (x, a) => {
  let name = null, type = 'A', short = false, only = false, srv = '10.20.30.1'; for (const s of a) { if (s === '+short') short = true; else if (s === '+noall') only = true; else if (s.startsWith('+')) continue; else if (s.startsWith('@')) srv = s.slice(1); else if (TYPES.includes(s.toUpperCase())) type = s.toUpperCase(); else if (s === '-t') continue; else name = s; }
  if (!name) return fail('[Simulation] Donne un nom à chercher, par exemple : dig aurora-sport.fr MX'); name = name.replace(/\.$/, '').toLowerCase();
  const r = X.dns.resolve(x.L, name, type); X.ev(x.L, 'dig', { n: name, type }); const dataOf = d => type === 'TXT' ? (d.match(/.{1,255}/g) || ['']).map(s => `"${s}"`).join(' ') : /MX|NS/.test(type) ? d + '.' : d;
  if (short) return ok(r.ans.map(z => dataOf(z.data)).join('\n'), { aide: r.ans.length ? '' : `Réponse vide : ${r.status === 'NXDOMAIN' ? 'ce nom n’existe pas dans le DNS' : `le nom existe, mais sans enregistrement ${type}`}.` });
  const rows = r.ans.map(z => `${(z.name + '.').padEnd(23)} ${z.ttl}\tIN\t${type}\t${dataOf(z.data)}`); if (only) return ok(rows.join('\n'));
  return ok(`\n; <<>> DiG 9.20.11-4-Debian <<>> ${a.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${r.status}, id: ${20000 + parseInt(sha256(name + type).slice(0, 4), 16) % 40000}\n;; flags: qr rd ra; QUERY: 1, ANSWER: ${r.ans.length}, AUTHORITY: ${r.ans.length ? 0 : 1}, ADDITIONAL: 1\n\n;; QUESTION SECTION:\n;${(name + '.').padEnd(30)} IN\t${type}\n${rows.length ? `\n;; ANSWER SECTION:\n${rows.join('\n')}\n` : ''}\n;; Query time: 14 msec\n;; SERVER: ${srv}#53(${srv}) (UDP)\n;; WHEN: ${fmt.date(x.L.now)}\n;; MSG SIZE  rcvd: ${60 + rows.join('').length}\n`);
};
CMD.host = (x, a) => { const i = a.indexOf('-t'); const type = i >= 0 ? a.splice(i, 2)[1].toUpperCase() : null; const n = (a[0] || '').toLowerCase(); if (!n) return fail('Usage: host [-t type] name'); const L1 = []; for (const t of type ? [type] : ['A', 'MX']) for (const z of X.dns.resolve(x.L, n, t).ans) { X.ev(x.L, 'dig', { n, type: t }); L1.push(t === 'A' ? `${n} has address ${z.data}` : t === 'MX' ? `${n} mail is handled by ${z.data}.` : t === 'TXT' ? `${n} descriptive text "${z.data}"` : `${n} name server ${z.data}.`); } return L1.length ? ok(L1.join('\n')) : fail(`Host ${n} not found: 3(NXDOMAIN)`); };
CMD.nslookup = (x, a) => { const n = (a.find(s => !s.startsWith('-')) || '').toLowerCase(); const r = X.dns.resolve(x.L, n, 'A'); X.ev(x.L, 'dig', { n, type: 'A' }); return r.ans.length ? ok(`Server:\t\t10.20.30.1\nAddress:\t10.20.30.1#53\n\nNon-authoritative answer:\n${r.ans.map(z => `Name:\t${n}\nAddress: ${z.data}`).join('\n')}`) : { o: `Server:\t\t10.20.30.1\nAddress:\t10.20.30.1#53\n\n** server can't find ${n}: NXDOMAIN`, c: 1 }; };

// ===================================================================== curl
CMD.curl = (x, a) => {
  let out = null, head = false, verb = false, silent = false, insec = false, data = null, url = null, O = false; const hd = [];
  for (let i = 0; i < a.length; i++) { const s = a[i]; if (s === '-o' || s === '--output') out = a[++i]; else if (s === '-H' || s === '--header') hd.push(a[++i]); else if (s === '--data-binary' || s === '-d') data = a[++i]; else if (s === '--head') head = true; else if (/^-[a-zA-Z]+$/.test(s)) { for (const c of s.slice(1)) { if (c === 'I') head = true; else if (c === 'v') verb = true; else if (c === 's') silent = true; else if (c === 'k') insec = true; else if (c === 'O') O = true; else if (c === 'o') out = a[++i]; else if (!'SfL'.includes(c)) return fail(`curl: option -${c}: is unknown\ncurl: try 'curl --help' for more information`, 2); } } else if (!s.startsWith('-')) url = s; }
  if (!url) return fail('curl: (2) no URL specified\ncurl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  const m = /^(?:(https?):\/\/)?([^/:]+)(\/[^\s]*)?$/.exec(url); if (!m) return fail(`curl: (3) URL rejected: Malformed input to a URL function`, 3); const host = m[2].toLowerCase(), path = m[3] || '/', tls = m[1] === 'https'; const site = C.SITES[host]; const bought = !site && x.L.domains.some(d => d.name === host);
  if (bought) return ok(head ? `HTTP/2 301 \r\nlocation: https://www.aurora-sport.fr/\r`.replace(/\r/g, '') : ''); if (!site || (site.fraud && x.L.promoDown)) return fail(`curl: (6) Could not resolve host: ${host}`, 6, 'Ce nom n’a pas d’adresse dans le DNS : vérifie l’orthographe.');
  if (!tls) return ok(head ? `HTTP/1.1 301 Moved Permanently\nServer: nginx\nLocation: https://${host}${path}\nContent-Length: 162` : '<html>\n<head><title>301 Moved Permanently</title></head>\n<body>\n<center><h1>301 Moved Permanently</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>', { aide: 'Le site renvoie vers https : relance avec https:// devant l’adresse.' });
  const cert = C.siteCert(x.L, host), v = C.checkCert(x.L, cert, host); X.ev(x.L, 'tls', { host, ok: v.ok, why: v.why || null });
  const vb = verb ? [`* Host ${host}:443 was resolved.`, `* IPv4: ${site.ip}`, `*   Trying ${site.ip}:443...`, '* ALPN: curl offers h2,http/1.1', '* TLSv1.3 (OUT), TLS handshake, Client hello (1):', '*  CAfile: /etc/ssl/certs/ca-certificates.crt', '* TLSv1.3 (IN), TLS handshake, Certificate (11):'] : [];
  if (!v.ok && !insec) return fail(vb.concat(v.why === 'nom' ? `curl: (60) SSL: no alternative certificate subject name matches target hostname '${host}'` : `curl: (60) SSL certificate problem: ${v.ssl}`, 'More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the webpage mentioned above.').filter(() => !silent || verb).join('\n'), 60, { date: 'Le certificat du site est périmé.', nom: 'Le certificat a été délivré pour un autre nom.', autorite: 'Le site a signé lui-même son certificat : aucune autorité connue ne s’en porte garante.' }[v.why]);
  if (verb) vb.push(`* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / x25519 / RSASSA-PSS`, '* Server certificate:', `*  subject: ${cert.subj.replace(/, /g, '; ')}`, `*  start date: ${fmt.gmt(cert.nb)}`, `*  expire date: ${fmt.gmt(cert.na)}`, v.why === 'nom' ? '*  subjectAltName does not match hostname' : `*  subjectAltName: host "${host}" matched cert's "${host}"`, `*  issuer: ${cert.iss.replace(/, /g, '; ')}`, `*  SSL certificate verify ${v.ok ? 'ok' : 'result: ' + v.ssl + ' (' + v.code + '), continuing anyway'}.`);
  let r;
  if (site.page === 'tsa' && path === '/tsr') { const f = data && data.startsWith('@') ? readF(x, data.slice(1)) : null; if (!f || f.err) return fail(data ? `curl: option --data-binary: error encountered when reading a file\ncurl: try 'curl --help' or 'curl --manual' for more information` : 'HTTP/2 405', 26, 'Le service attend ta requête .tsq : --data-binary @fichier.tsq'); if (!f.c || f.c.bin !== 'tsq') return fail('[Simulation] Le service répond « badRequest » : le fichier envoyé n’est pas une requête d’horodatage (.tsq).', 22); if (!hd.some(h => /application\/timestamp-query/i.test(h || ''))) return fail('[Simulation] Le service répond 415 : ajoute l’en-tête -H "Content-Type: application/timestamp-query".', 22); r = { type: 'application/timestamp-reply', c: X.ts.reply(x.L, f.c) }; X.ev(x.L, 'tsa', { sha: f.c.sha }); }
  else r = X.fetch(x.L, host, path);
  const code = r.status || 200; X.ev(x.L, 'curl', { host, path, head });
  if (head) return { o: `HTTP/2 ${code} \nserver: nginx\ncontent-type: ${r.type}${r.type === 'text/html' ? '; charset=utf-8' : ''}\ncontent-length: ${FS.size(r.c)}${host.endsWith('aurora-sport.fr') ? '\nstrict-transport-security: max-age=31536000' : ''}\n`, e: vb.join('\n'), c: 0 };
  if (O) out = path.split('/').pop() || 'curl_response';
  if (out) { const e = saveF(x, out, r.c); if (e) return fail(`curl: (23) client returned ERROR on write, 0 of ${FS.size(r.c)} bytes written`, 23, 'Le dossier d’arrivée n’existe pas : crée-le d’abord avec mkdir.'); const n = String(FS.size(r.c)); return { o: '', e: vb.concat(silent ? [] : ['  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current', '                                 Dload  Upload   Total   Spent    Left  Speed', `100 ${n.padStart(5)}  100 ${n.padStart(5)}    0     0  ${String(FS.size(r.c) * 9).padStart(6)}      0 --:--:-- --:--:-- --:--:-- ${String(FS.size(r.c) * 9).padStart(6)}`]).join('\n'), c: 0 }; }
  if (typeof r.c !== 'string') return fail('Warning: Binary output can mess up your terminal. Use "--output -" to tell curl to output it to your terminal anyway, or consider "--output <FILE>" to save to a file.', 23, 'La réponse est un fichier binaire : ajoute -o nom-du-fichier.');
  return { o: chomp(r.c), e: vb.join('\n'), c: 0 };
};

// ===================================================================== empreintes et base64
CMD.sha256sum = (x, a) => {
  const { f, rest } = split(a);
  if (f.c || f.check) {
    const file = rest[0]; if (!file) return fail('[Simulation] Indique la liste : sha256sum -c SHA256SUMS'); const r = readF(x, file); if (r.err) return fail(`sha256sum: ${file}: ${r.err}`, 1, H_FILE);
    const out = [], e = []; let bad = 0, miss = 0, lu = 0; for (const l of FS.text(r.c).split('\n')) { const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(l); if (!m) continue; lu++; const g = readF(x, m[2]); if (g.err) { e.push(`sha256sum: ${m[2]}: ${g.err}`); out.push(`${m[2]}: FAILED open or read`); miss++; continue; } const same = FS.shaOf(g.c) === m[1]; if (!same) bad++; out.push(`${m[2]}: ${same ? 'OK' : 'FAILED'}`); }
    if (!lu) return fail(`sha256sum: ${file}: no properly formatted checksum lines found`, 1, 'Ce fichier n’est pas une liste d’empreintes.');
    if (miss) e.push(`sha256sum: WARNING: ${miss} listed file${miss > 1 ? 's' : ''} could not be read`); if (bad) e.push(`sha256sum: WARNING: ${bad} computed checksum${bad > 1 ? 's' : ''} did NOT match`);
    X.ev(x.L, 'sumc', { p: r.p, bad, miss, n: lu }); return { o: out.join('\n'), e: e.join('\n'), eLast: true, c: bad || miss ? 1 : 0, aide: miss ? 'La liste contient des noms relatifs : place-toi dans le dossier des fichiers avant de vérifier.' : '' };
  }
  if (!rest.length) return ok(`${FS.shaOf(x.in || '')}  -`);
  const o = [], e = []; for (const n of rest) { const r = readF(x, n); if (r.err) { e.push(`sha256sum: ${n}: ${r.err}`); continue; } X.ev(x.L, 'sha', { p: r.p }); o.push(`${FS.shaOf(r.c)}  ${n}`); } return { o: o.join('\n'), e: e.join('\n'), c: e.length ? 1 : 0, aide: e.length ? H_FILE : '' };
};
CMD.md5sum = CMD.sha1sum = () => fail('[Simulation] MD5 et SHA-1 ne protègent plus contre une falsification : utilise sha256sum.');
CMD.base64 = (x, a) => { const { f, rest } = split(a, 'w'); let c = x.in || ''; if (rest.length) { const r = readF(x, rest[0]); if (r.err) return fail(`base64: ${rest[0]}: ${r.err}`, 1, H_FILE); c = r.c; } if (f.d || f.decode) return ok(chomp(fromUtf8(unb64(FS.text(c))))); const s = b64(FS.raw(c)); return ok(f.w === '0' ? s : (s.match(/.{1,76}/g) || []).join('\n')); };

// ===================================================================== openssl
class OErr extends Error {}
const OPF = '80970462E3700000';
const opt = (a, spec, name) => { const o = { _: [] }; for (let i = 0; i < a.length; i++) { if (!/^-./.test(a[i])) { o._.push(a[i]); continue; } const k = a[i].replace(/^--?/, ''); if (!(k in spec)) throw new OErr(`${name}: Unknown option or cipher: ${k}\n${name}: Use -help for summary.`); if (!spec[k]) o[k] = true; else { if (a[i + 1] === undefined) throw new OErr(`${name}: Option -${k} needs a value\n${name}: Use -help for summary.`); const v = a[++i]; if (spec[k] === 2) (o[k] = o[k] || []).push(v); else o[k] = v; } } return o; };
const inF = (x, f, quoi) => { const r = readF(x, f); if (r.err) throw Object.assign(new OErr(`Can't open "${f}" for reading, ${r.err}\n${OPF}:error:80000002:system library:BIO_new_file:${r.err}:../crypto/bio/bss_file.c:67:calling fopen(${f}, rb)`), { aide: `${quoi || 'Le fichier'} est introuvable. ` + H_FILE }); return r; };
const keyF = (x, f, priv) => { const r = readF(x, f); if (r.err) throw Object.assign(new OErr(`Could not open file or uri for loading ${priv ? 'private key' : 'public key'} from ${f}: ${r.err}`), { aide: H_FILE }); const k = K.findKey(x.L, r.c); if (!k || (priv && !k.priv)) throw Object.assign(new OErr(`Could not find ${priv ? 'private key' : 'public key'} of ${priv ? 'signing' : 'verifying'} key from ${f}`), { aide: priv ? 'Il faut ici la clé privée, celle qui commence par BEGIN PRIVATE KEY.' : 'Il faut ici la clé publique, celle qui commence par BEGIN PUBLIC KEY.' }); return k; };
const outF = (x, f, c, o) => { const e = saveF(x, f, c, o); if (e) throw Object.assign(new OErr(`Can't open "${f}" for writing, ${e}`), { aide: 'Le dossier d’arrivée n’existe pas, ou le fichier est protégé en écriture.' }); };
const dots = '.....+.........+..+...+....+..+.+++++++++++++++++++++++++++++++++++++++*.+......+..+.......+...+..+++++++++++++++++++++++++++++++++++++++*......+...+.....+';
const O = {};
O.version = () => ok('OpenSSL 3.5.4 30 Sep 2025 (Library: OpenSSL 3.5.4 30 Sep 2025)');
O.help = () => ok('help:\n\nStandard commands (extrait utile au cours)\ndgst              enc               genpkey           pkey\npkeyutl           rand              s_client          ts\nversion           x509');
O.rand = (x, a) => { const o = opt(a, { hex: 0, base64: 0, out: 1 }, 'rand'); const n = +o._[0]; if (!n) throw new OErr('rand: Use -help for summary.'); const s = 'rand|' + (++x.L.seq); const v = o.base64 ? b64(bytes(s, n)) : hexOf(s, n); if (o.out) { outF(x, o.out, v + '\n', { m: 0o644 }); return ok(); } return ok(v); };
O.dgst = (x, a) => {
  const o = opt(a, { sha256: 0, sha512: 0, sha1: 0, md5: 0, sign: 1, verify: 1, signature: 1, out: 1, r: 0, hex: 0 }, 'dgst');
  if (o.md5 || o.sha1 || o.sha512) return fail('[Simulation] Ce cours s’en tient à SHA-256 : openssl dgst -sha256 …');
  if (o.sign) { const k = keyF(x, o.sign, true); if (!o._[0]) throw new OErr('[Simulation] Il manque le fichier à signer, en fin de commande.'); const r = inF(x, o._[0], 'Le fichier à signer'); const s = K.sign(k.k, r.c); X.ev(x.L, 'signer', { p: r.p, key: k.k.id }); if (!o.out) return { o: FS.text(s), c: 0, raw: s, aide: 'La signature est binaire : ajoute -out fichier.sig pour la garder.' }; outF(x, o.out, s); return ok(); }
  if (o.verify) {
    if (!o.signature) return fail('No signature to verify: use the -signature option', 1, 'Indique la signature à contrôler : -signature fichier.sig'); const s = readF(x, o.signature); if (s.err) return fail(`Error opening signature file ${o.signature}\n${OPF}:error:80000002:system library:BIO_new_file:${s.err}:../crypto/bio/bss_file.c:67:calling fopen(${o.signature}, rb)`, 1, H_FILE);
    const k = keyF(x, o.verify, false); const r = inF(x, o._[0] || '', 'Le fichier signé'); const good = K.verifySig(k.k, s.c, r.c); X.ev(x.L, 'verifier', { p: r.p, sig: s.p, key: k.k.id, ok: good });
    return good ? ok('Verified OK') : { o: 'Verification failure', e: `${OPF}:error:02000068:rsa routines:ossl_rsa_verify:bad signature:../crypto/rsa/rsa_sign.c:442:\n${OPF}:error:1C880004:Provider routines:rsa_verify_directly:RSA lib:../providers/implementations/signature/rsa_sig.c:1041:`, c: 1, aide: 'La signature ne correspond pas : le fichier a changé, ou la clé publique n’est pas celle du signataire.' };
  }
  if (!o._.length) return ok(`SHA2-256(stdin)= ${FS.shaOf(x.in || '')}`); return ok(o._.map(f => { const r = inF(x, f); X.ev(x.L, 'sha', { p: r.p }); return `SHA2-256(${f})= ${FS.shaOf(r.c)}`; }).join('\n'));
};
O.genpkey = (x, a) => { const o = opt(a, { algorithm: 1, pkeyopt: 2, out: 1, quiet: 0 }, 'genpkey'); if (!o.algorithm) throw new OErr('genpkey: Error: Use -algorithm or -paramfile\ngenpkey: Use -help for summary.'); if (!/^rsa$/i.test(o.algorithm)) return fail(`[Simulation] Ici, une seule famille de clés : -algorithm RSA.`); const b = (o.pkeyopt || []).map(s => /^rsa_keygen_bits:(\d+)$/.exec(s)).filter(Boolean)[0]; const bits = b ? +b[1] : 2048; if (![2048, 3072, 4096].includes(bits)) return fail(bits < 2048 ? '[Simulation] Une clé RSA de moins de 2048 bits est trop faible. Prends 3072.' : `[Simulation] Taille non prévue : 2048, 3072 ou 4096.`); const k = K.newKey(x.L, bits); if (!o.out) return ok(chomp(K.privPem(k)), { e: dots }); outF(x, o.out, K.privPem(k), { m: 0o600 }); X.ev(x.L, 'cle', { id: k.id, p: abs(x.S, o.out) }); return { o: '', e: o.quiet ? '' : dots, c: 0 }; };
O.pkey = (x, a) => { const o = opt(a, { in: 1, out: 1, pubout: 0, pubin: 0, noout: 0, text: 0, check: 0 }, 'pkey'); if (!o.in) return fail('[Simulation] Indique la clé : -in cle-privee.pem'); const k = keyF(x, o.in, !o.pubin); const res = []; if (o.check) res.push('Key is valid'); if (o.text) res.push(`${o.pubin ? 'Public' : 'Private'}-Key: (${k.k.bits} bit${o.pubin ? '' : ', 2 primes'})\n[Simulation] nombres masqués`); if (o.noout) return ok(res.join('\n')); const p = o.pubout || o.pubin ? K.pubPem(k.k) : K.privPem(k.k); if (o.out) { outF(x, o.out, p, { m: o.pubout ? 0o644 : 0o600 }); return ok(res.join('\n')); } return ok(res.concat(chomp(p)).join('\n')); };
O.enc = (x, a) => {
  const o = opt(a, { e: 0, d: 0, 'aes-256-cbc': 0, 'aes-128-cbc': 0, pbkdf2: 0, salt: 0, in: 1, out: 1, pass: 1, k: 1, a: 0, base64: 0, iter: 1 }, 'enc'); if (!o['aes-256-cbc'] && !o['aes-128-cbc']) return fail('[Simulation] Précise l’algorithme : -aes-256-cbc'); const src = o.in ? inF(x, o.in).c : x.in || ''; const cipher = o['aes-256-cbc'] ? 'aes-256-cbc' : 'aes-128-cbc'; const warn = o.pbkdf2 ? '' : '*** WARNING : deprecated key derivation used.\nUsing -iter or -pbkdf2 would be better.';
  const finish = pw => {
    if (o.d) { if (!src || src.bin !== 'enc') return fail('bad magic number', 1, 'Ce fichier n’a pas été chiffré par « openssl enc ».'); if (src.pass !== pw || src.cipher !== cipher || src.kdf !== !!o.pbkdf2) return fail(`${warn ? warn + '\n' : ''}bad decrypt\n${OPF}:error:1C800064:Provider routines:ossl_cipher_unpadblock:bad decrypt:../providers/implementations/ciphers/ciphercommon_block.c:107:`, 1, 'Mauvais mot de passe, ou options différentes de celles du chiffrement.'); X.ev(x.L, 'dechiffrer', {}); if (o.out) { outF(x, o.out, src.pt); return { o: '', e: warn, c: 0 }; } return { o: chomp(src.pt), e: warn, c: 0 }; }
    if (typeof src !== 'string') return fail('[Simulation] Ici, chiffre un fichier texte ou PDF.'); const c = { bin: 'enc', cipher, kdf: !!o.pbkdf2, salt: hexOf('salt|' + (++x.L.seq), 8), pass: pw, pt: src }; X.ev(x.L, 'chiffrer', { kdf: !!o.pbkdf2 }); if (o.out) { outF(x, o.out, c); return { o: '', e: warn, c: 0 }; } return { o: FS.text(c), raw: c, c: 0, e: warn, aide: 'Le résultat est binaire : ajoute -out fichier.enc' };
  };
  const P = o.pass || (o.k ? 'pass:' + o.k : null); if (P) { if (P.startsWith('pass:')) return finish(P.slice(5)); if (P.startsWith('file:')) return finish(FS.text(inF(x, P.slice(5), 'Le fichier du mot de passe').c).split('\n')[0]); return fail(`Invalid password argument, starting with "${P.slice(0, 5)}"\nError getting password`); }
  return need(`enter ${cipher.toUpperCase()} ${o.d ? 'decryption' : 'encryption'} password:`, v => o.d ? finish(v) : need(`Verifying - enter ${cipher.toUpperCase()} encryption password:`, w => v !== w ? fail('Verify failure\nbad password read', 1, 'Les deux saisies diffèrent. Relance la commande.') : finish(v), true), true);
};
O.pkeyutl = (x, a) => { const o = opt(a, { encrypt: 0, decrypt: 0, pubin: 0, inkey: 1, in: 1, out: 1 }, 'pkeyutl'); if (!o.inkey || !o.in) return fail('[Simulation] Il faut -inkey (la clé) et -in (le fichier).'); const k = keyF(x, o.inkey, !o.pubin), src = inF(x, o.in).c; if (o.encrypt) { if (typeof src !== 'string') return fail('[Simulation] Fichier texte attendu.'); if (utf8(src).length > k.k.bits / 8 - 11) return fail(`Public Key operation error\n${OPF}:error:0200006E:rsa routines:ossl_rsa_padding_add_PKCS1_type_2_ex:data too large for key size:../crypto/rsa/rsa_pk1.c:133:`, 1, 'RSA ne chiffre que de très petits contenus : on s’en sert pour protéger une clé, pas un document.'); const c = { bin: 'rsa', key: k.k.id, pt: src }; if (!o.out) return ok(FS.text(c), { raw: c }); outF(x, o.out, c); return ok(); } if (o.decrypt) { if (!src || src.bin !== 'rsa' || src.key !== k.k.id) return fail(`Public Key operation error\n${OPF}:error:0200009F:rsa routines:RSA_padding_check_PKCS1_type_2:pkcs decoding error`, 1, 'Seule la clé privée qui va avec la clé publique utilisée peut déchiffrer.'); if (o.out) { outF(x, o.out, src.pt); return ok(); } return ok(chomp(src.pt)); } return fail('[Simulation] Choisis -encrypt ou -decrypt.'); };
const certText = c => `Certificate:\n    Data:\n        Version: 3 (0x2)\n        Serial Number:\n            ${c.serial.match(/../g).join(':')}\n        Signature Algorithm: sha256WithRSAEncryption\n        Issuer: ${c.iss}\n        Validity\n            Not Before: ${fmt.gmt(c.nb)}\n            Not After : ${fmt.gmt(c.na)}\n        Subject: ${c.subj}\n        Subject Public Key Info:\n            Public Key Algorithm: rsaEncryption\n                Public-Key: (2048 bit)\n                Exponent: 65537 (0x10001)\n        X509v3 extensions:\n            X509v3 Extended Key Usage: \n                TLS Web Server Authentication\n            X509v3 Basic Constraints: critical\n                CA:FALSE\n            X509v3 Subject Alternative Name: \n                ${c.san.map(s => 'DNS:' + s).join(', ')}\n    Signature Algorithm: sha256WithRSAEncryption`;
O.x509 = (x, a) => {
  const o = opt(a, { in: 1, out: 1, noout: 0, text: 0, subject: 0, issuer: 0, dates: 0, enddate: 0, startdate: 0, fingerprint: 0, sha256: 0, serial: 0, ext: 1, checkend: 1, checkhost: 1, pubkey: 0 }, 'x509'); const src = o.in ? inF(x, o.in, 'Le certificat').c : x.in || ''; const c = C.findCert(src);
  if (!c) return fail(`Could not find certificate from ${o.in || '<stdin>'}`, 1, o.in ? 'Ce fichier ne contient pas de bloc BEGIN CERTIFICATE.' : 'Rien n’est arrivé par le tube : la commande précédente a-t-elle affiché un certificat ?');
  X.ev(x.L, 'x509', { id: c.id }); const r = []; if (o.text) r.push(certText(c)); if (o.subject) r.push('subject=' + c.subj); if (o.issuer) r.push('issuer=' + c.iss); if (o.serial) r.push('serial=' + c.serial.toUpperCase()); if (o.dates || o.startdate) r.push('notBefore=' + fmt.gmt(c.nb)); if (o.dates || o.enddate) r.push('notAfter=' + fmt.gmt(c.na)); if (o.fingerprint) r.push('sha256 Fingerprint=' + c.fp); if (o.ext) r.push(/subjectAltName/.test(o.ext) ? 'X509v3 Subject Alternative Name: \n    ' + c.san.map(s => 'DNS:' + s).join(', ') : 'No extensions matching'); if (o.checkhost) r.push(`Hostname ${o.checkhost} does ${C.nameOK(c, o.checkhost) ? '' : 'NOT '}match certificate`);
  let code = 0; if (o.checkend) { const bad = c.na < x.L.now + o.checkend * 1000; r.push(`Certificate will ${bad ? '' : 'not '}expire`); code = bad ? 1 : 0; } if (o.out) { outF(x, o.out, c.pem); return ok(r.join('\n')); } if (!o.noout && !o.text) r.push(chomp(c.pem)); else if (o.text && !o.noout) r.push(chomp(c.pem)); return { o: r.join('\n'), c: code };
};
O.s_client = (x, a) => {
  const o = opt(a, { connect: 1, servername: 1, showcerts: 0, brief: 0, verify_return_error: 0, quiet: 0 }, 's_client'); const t = o.connect || o._[0]; if (!t) return fail('s_client: -connect takes a value: host:port', 1, 'Exemple : openssl s_client -connect www.aurora-sport.fr:443'); const [host, port] = t.split(':'); const s = C.SITES[host]; if (!port) return fail(`${OPF}:error:10000089:BIO routines:BIO_connect:no port specified`, 1, 'Ajoute le port : ' + host + ':443');
  if (!s) return fail(`${OPF}:error:10080002:BIO routines:BIO_lookup_ex:system lib:../crypto/bio/bio_addr.c:758:Name or service not known\nconnect:errno=22`, 1, 'Ce nom n’a pas d’adresse dans le DNS.'); if (port !== '443') return fail(`${OPF}:error:8000006F:system library:BIO_connect:Connection refused:../crypto/bio/bio_sock2.c:178:calling connect()\nconnect:errno=111`);
  const name = o.servername || host, c = C.siteCert(x.L, C.SITES[name] ? name : host), v = C.checkCert(x.L, c, null), vn = C.checkCert(x.L, c, host); X.ev(x.L, 'tls', { host, ok: vn.ok, why: vn.why || null });
  const dep = [`Connecting to ${s.ip}`]; if (!c.self) dep.push('depth=2 ' + C.DN.root, 'verify return:1', 'depth=1 ' + c.iss, 'verify return:1'); dep.push('depth=0 ' + c.subj); if (!v.ok) dep.push(`verify error:num=${v.code}:${v.ssl}`); if (v.why === 'date') dep.push('notAfter=' + fmt.gmt(c.na)); dep.push('verify return:1');
  const chain = [` 0 s:${c.subj}\n   i:${c.iss}\n   a:PKEY: RSA, 2048 (bit); sigalg: sha256WithRSAEncryption\n   v:NotBefore: ${fmt.gmt(c.nb)}; NotAfter: ${fmt.gmt(c.na)}`]; if (!c.self) chain.push(` 1 s:${c.iss}\n   i:${C.DN.root}\n   a:PKEY: RSA, 3072 (bit); sigalg: sha256WithRSAEncryption\n   v:NotBefore: Mar 10 00:00:00 2025 GMT; NotAfter: Mar  9 23:59:59 2035 GMT`);
  return { e: dep.join('\n') + (x.inSet ? '\nDONE' : ''), o: `CONNECTED(00000003)\n---\nCertificate chain\n${chain.join('\n')}\n---\nServer certificate\n${chomp(c.pem)}\nsubject=${c.subj}\nissuer=${c.iss}\n---\nNo client certificate CA names sent\nPeer signing digest: SHA256\nPeer signature type: rsa_pss_rsae_sha256\nPeer Temp Key: X25519, 253 bits\n---\nVerification${v.ok ? ': OK' : ' error: ' + v.ssl}\n---\nNew, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384\nProtocol: TLSv1.3\nServer public key is 2048 bit\nVerify return code: ${v.code} (${v.ssl})\n---`, c: 0, aide: x.inSet ? vn.why === 'nom' ? `s_client ne compare pas le nom à lui seul : ce certificat ne contient pas ${host}.` : '' : '[Simulation] La vraie commande attendrait ta saisie (Ctrl+C pour quitter). Ajoute </dev/null à la fin pour qu’elle rende la main.' };
};
const hexdump = h => [0, 1].map(k => { const b = h.slice(k * 32, k * 32 + 32).match(/../g); return `    00${k}0 - ${b.slice(0, 8).join(' ')}-${b.slice(8).join(' ')}   ${b.map(z => { const n = parseInt(z, 16); return n >= 32 && n < 127 ? String.fromCharCode(n) : '.'; }).join('')}`; }).join('\n');
O.ts = (x, a) => {
  const o = opt(a, { query: 0, reply: 0, verify: 0, data: 1, sha256: 0, cert: 0, out: 1, in: 1, text: 0, CAfile: 1, queryfile: 1, no_nonce: 0 }, 'ts'); const cfg = 'Using configuration from /usr/lib/ssl/openssl.cnf';
  if (o.query) { if (o.in) { const q = inF(x, o.in).c; if (!q || q.bin !== 'tsq') return fail('[Simulation] Ce fichier n’est pas une requête d’horodatage.'); return { e: cfg, o: `Version: 1\nHash Algorithm: sha256\nMessage data:\n${hexdump(q.sha)}\nPolicy OID: unspecified\nNonce: ${q.nonce}\nCertificate required: ${q.cert ? 'yes' : 'no'}\nExtensions:`, c: 0 }; } if (!o.data) return fail('[Simulation] Indique le fichier à dater : -data fichier'); const r = inF(x, o.data, 'Le fichier à dater'); const q = X.ts.query(x.L, r.c, o.cert); X.ev(x.L, 'tsq', { p: r.p }); if (!o.out) return ok(FS.text(q), { raw: q, aide: 'La requête est binaire : ajoute -out fichier.tsq' }); outF(x, o.out, q); return { o: '', e: cfg, c: 0 }; }
  const tsr = f => { const r = inF(x, f, 'Le jeton'); if (!r.c || r.c.bin !== 'tsr') throw Object.assign(new OErr(`${cfg}\n${OPF}:error:0688010A:asn1 encoding routines:asn1_d2i_read_bio:nested asn1 error`), { aide: 'Ce fichier n’est pas une réponse d’horodatage (.tsr).' }); return r.c; };
  if (o.reply) { if (!o.in) return fail('[Simulation] Indique la réponse : -in fichier.tsr'); const r = tsr(o.in); X.ev(x.L, 'tsr-lu', {}); return { e: cfg, o: `Status info:\nStatus: Granted.\nStatus description: unspecified\nFailure info: unspecified\n\nTST info:\nVersion: 1\nPolicy OID: 1.3.6.1.4.1.99999.1.3\nHash Algorithm: sha256\nMessage data:\n${hexdump(r.sha)}\nSerial number: ${r.serial}\nTime stamp: ${fmt.gmt(r.t)}\nAccuracy: 0x01 seconds, unspecified millis, unspecified micros\nOrdering: no\nNonce: ${r.nonce}\nTSA: DirName:/${r.tsa.replace(/, /g, '/')}\nExtensions:`, c: 0 }; }
  if (o.verify) { if (!o.in || !o.data) return fail('[Simulation] Il faut -data (le fichier) et -in (le jeton .tsr).'); const r = tsr(o.in), d = inF(x, o.data, 'Le fichier daté'); if (!o.CAfile) return fail(`${cfg}\nVerification: FAILED\n${OPF}:error:17800064:time stamp routines:ts_verify_cert:certificate verify error:../crypto/ts/ts_rsp_verify.c:190:Verify error:unable to get local issuer certificate`, 1, 'Indique à qui tu fais confiance : -CAfile ~/ca/certalis-tsa.pem'); const ca = inF(x, o.CAfile, 'Le certificat du service').c; if (ca !== X.ts.PEM) return fail(`${cfg}\nVerification: FAILED\n${OPF}:error:17800064:time stamp routines:ts_verify_cert:certificate verify error`, 1, 'Ce certificat n’est pas celui du service d’horodatage.'); const good = X.ts.check(r, d.c); X.ev(x.L, 'ts-verif', { p: d.p, ok: good }); return good ? { e: cfg, o: 'Verification: OK', c: 0 } : { e: `${cfg}\n${OPF}:error:17800067:time stamp routines:ts_check_imprints:message imprint mismatch:../crypto/ts/ts_rsp_verify.c:512:`, o: 'Verification: FAILED', c: 1, aide: 'Le jeton date une autre version du fichier : celui-ci a changé depuis.' }; }
  return fail('ts: Must give one of -query, -reply, or -verify\nts: Use -help for summary.');
};
CMD.openssl = (x, a) => { const s = a[0]; if (!s) return O.help(); if (!O[s]) return fail(`Invalid command '${s}'; type "help" for a list.`, 1, 'La sous-commande vient juste après « openssl » : dgst, genpkey, x509, ts…'); try { return O[s](x, a.slice(1)); } catch (e) { if (e instanceof OErr) return fail(e.message, 1, e.aide || (/Unknown option/.test(e.message) ? 'Une option est mal écrite. « man openssl » rappelle celles du cours.' : '')); throw e; } };

// ===================================================================== aide en français
const MAN = {
  whois: 'whois <nom ou adresse IP>\n  Lit la fiche publique d’un nom de domaine : bureau d’enregistrement (registrar), dates, serveurs de noms, contacts.\n  whois aurora-sport.fr\n  whois 192.0.2.66        (qui héberge cette adresse)',
  dig: 'dig <nom> [TYPE] [+short]\n  Interroge le DNS. Sans type, dig cherche une adresse (A).\n  A : adresse IPv4    MX : serveurs de courrier    NS : serveurs de noms    TXT : textes (SPF, DKIM, DMARC)\n  +short : la réponse seule, sans l’habillage',
  sha256sum: 'sha256sum <fichier>…       calcule une empreinte par fichier\nsha256sum <fichiers> > SHA256SUMS   garde la liste\nsha256sum -c SHA256SUMS    recalcule et compare : OK ou FAILED',
  curl: 'curl <adresse>             affiche la page\n  -I  les en-têtes seulement      -s  sans barre de progression\n  -v  les détails, certificat compris   -o <fichier>  enregistre\n  -H "…"  ajoute un en-tête       --data-binary @fichier  envoie un fichier',
  openssl: 'openssl dgst -sha256 <fichier>                                   empreinte\nopenssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out cle.pem    paire de clés\nopenssl pkey -in cle.pem -pubout -out cle.pub                    clé publique\nopenssl dgst -sha256 -sign cle.pem -out doc.sig doc.txt          signer\nopenssl dgst -sha256 -verify cle.pub -signature doc.sig doc.txt  vérifier\nopenssl enc -aes-256-cbc -pbkdf2 -in doc -out doc.enc            chiffrer (-d pour déchiffrer)\nopenssl s_client -connect site:443 </dev/null                    certificat d’un site\nopenssl x509 -noout -subject -issuer -dates -in cert.pem         lire un certificat\nopenssl ts -query -data doc -sha256 -cert -out doc.tsq           demander une date\nopenssl ts -verify -data doc -in doc.tsr -CAfile ~/ca/certalis-tsa.pem   contrôler la date',
  chmod: 'chmod <droits> <fichier>\n  600 : toi seul lis et écris    400 : toi seul, lecture seule    644 : tout le monde lit',
  diff: 'diff <fichier1> <fichier2>\n  Montre les lignes différentes : « < » pour le premier, « > » pour le second. Rien ne s’affiche s’ils sont identiques.',
  grep: 'grep <texte> <fichier>\n  Garde les lignes qui contiennent le texte.  -i : sans tenir compte des majuscules   -A 2 : avec les 2 lignes suivantes', base64: 'base64 <fichier>      écrit le contenu avec 64 caractères simples   base64 -d : l’inverse\n  Ce n’est pas un chiffrement : tout le monde peut revenir en arrière.',
};
CMD.man = (x, a) => a[0] ? MAN[a[0].replace(/^openssl-.*/, 'openssl')] ? ok(MAN[a[0].replace(/^openssl-.*/, 'openssl')]) : CMD[a[0]] ? ok(`${a[0]} : commande vue dans le cours « Linux : premières commandes ». Tape help pour la liste.`) : fail(`No manual entry for ${a[0]}`, 16) : fail('What manual page do you want?\nFor example, try \'man man\'.');

// ===================================================================== exécution
function runCmd(S, cmd, input, inSet) {
  const L = S.L; const argv = cmd.w.flatMap(w => expand(S, w)); let inp = input;
  for (const r of cmd.r) if (r.op === '<') { inSet = true; if (r.f === '/dev/null') { inp = ''; continue; } const f = readF({ S, L }, r.f); if (f.err) return { e: `bash: ${r.f}: ${f.err}`, c: 1, aide: H_FILE }; inp = f.c; } else if (r.op === '<<') return { e: '[Simulation] Pour écrire plusieurs lignes, utilise nano ou plusieurs echo avec >>.', c: 2 };
  let res; if (!argv.length) res = ok(); else { const f = Object.prototype.hasOwnProperty.call(CMD, argv[0]) ? CMD[argv[0]] : null; const x = { S, L, in: inp, inSet }; res = f ? f(x, argv.slice(1)) : fail(`bash: ${argv[0]}: command not found`, 127, 'Commande inconnue ici : vérifie l’orthographe, ou tape help.'); }
  return then(res, r0 => {
    const r = Object.assign({}, r0); r.o = r.o || ''; r.e = r.e || '';
    for (const d of cmd.r) {
      if (d.op === '2>&1') { r.o = [r.eLast ? r.o : r.e, r.eLast ? r.e : r.o].filter(Boolean).join('\n'); r.e = ''; continue; }
      if (d.op === '2>' || d.op === '2>>') { if (d.f !== '/dev/null') { const old = d.op === '2>>' ? FS.read(L, abs(S, d.f)) || '' : ''; const e = saveF({ S, L }, d.f, old + (r.e ? r.e + '\n' : '')); if (e) return { e: `bash: ${d.f}: ${e}`, c: 1 }; } r.e = ''; r.aide = ''; continue; }
      if (d.op === '>' || d.op === '>>') { if (d.f !== '/dev/null') { const p = abs(S, d.f); const old = d.op === '>>' ? FS.read(L, p) : null; const c = r.raw && !old ? r.raw : (typeof old === 'string' ? old : '') + r.o + (r.o && r.nl !== false && !r.o.endsWith('\n') ? '\n' : ''); const e = saveF({ S, L }, d.f, c); if (e) return { e: `bash: ${d.f}: ${e}`, c: 1, aide: e === NOENT ? 'Le dossier d’arrivée n’existe pas : crée-le avec mkdir -p.' : e === 'Permission denied' ? 'Le fichier est en lecture seule, ou hors de ton dossier.' : '' }; } r.o = ''; r.raw = null; }
    }
    return r;
  });
}
function runPipe(S, cmds, i, input, errs) { return then(runCmd(S, cmds[i], input, i > 0), r => { if (i === cmds.length - 1) return Object.assign({}, r, { e: errs.concat(r.e || []).filter(Boolean).join('\n') }); const o = r.raw || (r.o ? r.o + (r.nl === false || r.o.endsWith('\n') ? '' : '\n') : ''); return runPipe(S, cmds, i + 1, o, errs.concat(r.e || [])); }); }
function runGroups(S, gs, i, acc) {
  if (i >= gs.length) return acc; const g = gs[i]; if ((g.sep === '&&' && S.code) || (g.sep === '||' && !S.code)) return runGroups(S, gs, i + 1, acc);
  return then(runPipe(S, g.pipe, 0, '', []), r => { S.code = r.c || 0; const o = String(r.o || '').replace(/\n$/, ''), e = r.e || ''; const part = (r.eLast ? [o, e] : [e, o]).filter(Boolean).join('\n'); return runGroups(S, gs, i + 1, { o: [acc.o, part, r.aide ? 'Aide : ' + r.aide : ''].filter(Boolean).join('\n'), clear: acc.clear || r.clear }); });
}
const finish = (S, r) => { if (r.need) { S.pending = r.need; return { out: '', ask: r.need.prompt, secret: r.need.secret }; } S.pending = null; return { out: r.o || '', clear: r.clear }; };
function exec(S, line) {
  line = String(line); if (S.pending) { const k = S.pending.k; S.pending = null; return finish(S, k(line)); } if (!line.trim()) return { out: '' };
  S.hist.push(line); S.L.now += 15000;
  let gs; try { gs = parse(lex(line, S)); } catch (e) { S.code = 2; return { out: e instanceof Syn ? `bash: syntax error near unexpected token \`${e.message}'` : e.message === 'quote' ? '[Simulation] Un guillemet est ouvert mais pas refermé : bash attendrait la suite. Complète la ligne.' : 'bash: syntax error' }; }
  return finish(S, runGroups(S, gs, 0, { o: '' }));
}
const session = (L, name) => { L.R = L.R || {}; L.R[name] = { out: [] }; return { L, name, cwd: HOME, code: 0, pending: null, hist: [], noHelpKey: true }; };
const prompt = S => S.pending ? S.pending.prompt : `${USER}@${HOST}:${S.cwd === HOME ? '~' : S.cwd.startsWith(HOME + '/') ? '~' + S.cwd.slice(HOME.length) : S.cwd}$ `;
const NAMES = Object.keys(CMD).sort(), SUBS = Object.keys(O).sort(), HOSTN = ['aurora-sport.fr', 'aurora-sport-promo.fr'].concat(Object.keys(C.SITES));
const OSOPT = { dgst: ['-sha256', '-sign', '-verify', '-signature', '-out'], genpkey: ['-algorithm', '-pkeyopt', '-out'], pkey: ['-in', '-pubout', '-out'], enc: ['-aes-256-cbc', '-pbkdf2', '-in', '-out', '-d'], x509: ['-noout', '-subject', '-issuer', '-dates', '-fingerprint', '-in', '-ext', '-text'], s_client: ['-connect', '-servername'], ts: ['-query', '-reply', '-verify', '-data', '-sha256', '-cert', '-out', '-in', '-text', '-CAfile'] };
function complete(S, line) {
  const w = /(\S*)$/.exec(line)[1], pre = line.slice(0, line.length - w.length), seg = pre.split(/[|;]|&&/).pop().trim().split(/\s+/).filter(Boolean); let pool;
  const at = /^(.*[@=])?(.*)$/.exec(w), lead = at[1] && at[1].endsWith('@') ? at[1] : '', q = w.slice(lead.length); const i = q.lastIndexOf('/'), dp = q.slice(0, i + 1); const files = FS.list(S.L, abs(S, (dp || '.').replace(/^~/, HOME))).map(([n, k]) => lead + dp + n + (k === 'd' ? '/' : ''));
  if (!seg.length) pool = NAMES; else if (seg[0] === 'openssl' && seg.length === 1) pool = SUBS; else if (seg[0] === 'openssl' && w.startsWith('-')) pool = OSOPT[seg[1]] || []; else if (/^(whois|dig|host|nslookup|ping)$/.test(seg[0])) pool = [...new Set(HOSTN)].concat(['+short', 'MX', 'NS', 'TXT']); else if (seg[0] === 'curl' && /^https?:/.test(w)) pool = Object.keys(C.SITES).map(h => 'https://' + h + '/'); else if (seg[seg.length - 1] === '-connect') pool = Object.keys(C.SITES).map(h => h + ':443'); else pool = files;
  const c = pool.filter(p => p.startsWith(w) && p !== w); if (!c.length) return null; if (c.length === 1) return pre + c[0] + (/[/]$/.test(c[0]) ? '' : ' '); let p = c[0]; for (const s of c) while (!s.startsWith(p)) p = p.slice(0, -1); return p.length > w.length ? pre + p : null;
}
const classify = l => /^Aide : /.test(l) ? 'sys' : /^\[Simulation\]/.test(l) ? 'sys'
  : /(^bash: |^(ls|cat|cp|mv|rm|mkdir|grep|diff|chmod|touch|sha256sum|base64|curl|ping|head|tail|wc): |: FAILED|^Verification(:| f| error)(?!: OK).*(FAILED|failure|error)|^Could not|^Can't open|^bad decrypt|^verify error|:error:|^Error |Verify return code: [1-9]|^Invalid command|^No signature|^Verify failure)/.test(l) ? 'err'
  : /(: OK$|^Verified OK|^Verify return code: 0|does match certificate|^Status: Granted)/.test(l) ? 'okk' : /^-----(BEGIN|END)/.test(l) ? 'ps' : /^(;; (ANSWER|QUESTION) SECTION|depth=|Certificate chain|Server certificate|TST info)/.test(l) ? 'pb' : null;

// ===================================================================== adaptateur ENGINE
const api = { has: X.has, ev: X.ev };
const script = (L, lines) => { const S = session(L, '_s'); for (const l of String(lines).split('\n')) exec(S, l); delete L.R._s; return L; };
X.script = script;
function createLab(spec) { const L = X.base(); Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false }); if (spec && spec.setup) spec.setup(L, api); L.ev = []; return L; }
G.ENGINE = {
  createLab, api, session, exec, prompt, complete, classify, noHelpKey: true, help: () => 'Tape « help » pour la liste des commandes.',
  tabInfo: () => ({ ok: true, label: 'bash · Debian 13' }),
  consoles: L => { const want = (L.spec && L.spec.consoles) || []; return (X.consoleDefs || []).filter(c => want.includes(c.id)); },
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => { const L = createLab(spec); return X.restoreInto(L, snap); },
  writeText: (S, file, value) => { const e = saveF({ S, L: S.L }, String(file).replace(/^~/, HOME), value); if (e) throw Error(`Error writing ${file}: ${e}`); },
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
