/* Uptime · PKI et certificats — terminal bash simulé (adm-ql01, ssh vers srv-web01 et web-billetterie) avec OpenSSL 3.5,
   et adaptateur window.ENGINE. Les fichiers PEM sont du vrai texte (cat, echo, sed, heredoc), retrouvés par leur contenu.
   Invites interactives (phrases de passe masquées, [y/n] d'openssl ca, champs du DN) gérées par continuation. */
(function (G) {
'use strict';
const PK = G.PK; const { gmt, fr, frDay, colon, hexOf, hash, MIN, D, pad, utcT } = PK.util;
const HOME = '/home/quentin';
const OSSL_VER = 'OpenSSL 3.5.10 1 Dec 2026 (Library: OpenSSL 3.5.10 1 Dec 2026)';
const ERRPFX = '40D7C5A1E37F0000';

// ===================================================================== analyse lexicale
function lex(line) {
  const out = []; let i = 0, cur = null; const s = String(line);
  const push = () => { if (cur !== null) { out.push({ t: 'w', v: cur.v, q: cur.q }); cur = null; } };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { push(); i++; continue; }
    if (c === '\'' ) { const j = s.indexOf('\'', i + 1); if (j < 0) throw new Error('unterminated'); cur = cur || { v: '', q: true }; cur.v += s.slice(i + 1, j); cur.q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && j + 1 < s.length && /["\\$`]/.test(s[j + 1])) { v += s[j + 1]; j += 2; continue; } v += s[j++]; } if (j >= s.length) throw new Error('unterminated'); cur = cur || { v: '', q: true }; cur.v += v; cur.q = true; i = j + 1; continue; }
    if (c === '\\' && i + 1 < s.length) { cur = cur || { v: '' }; cur.v += s[i + 1]; i += 2; continue; }
    const ops = ['&&', '||', '2>&1', '2>>', '2>', '>>', '<<', '|', ';', '>', '<'];
    const op = ops.find(o => s.startsWith(o, i) && (o !== '2>' && o !== '2>>' && o !== '2>&1' || cur === null));
    if (op) { push(); out.push({ t: 'op', v: op }); i += op.length; continue; }
    cur = cur || { v: '' }; cur.v += c; i++;
  }
  push(); return out;
}
// → groupes [{ sep, pipe: [{ argv, redir: [{op, target}] }] }]
function parse(toks) {
  const groups = []; let pipe = [], cmd = { argv: [], redir: [] }, sep = null;
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  const endGroup = s => { endCmd(); if (pipe.length) groups.push({ sep, pipe }); pipe = []; sep = s; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'w') { cmd.argv.push(t.v); continue; }
    if (t.v === '|') { endCmd(); continue; }
    if (t.v === '&&' || t.v === '||' || t.v === ';') { endGroup(t.v); continue; }
    if (t.v === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
    const nx = toks[i + 1]; if (!nx || nx.t !== 'w') throw new SyntaxError(t.v);
    cmd.redir.push({ op: t.v, target: nx.v, q: nx.q }); i++;
  }
  endGroup(null); return groups;
}

// ===================================================================== utilitaires de session
const short = (S, p) => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
const abs = (S, p) => { p = String(p || ''); if (p === '~' || p.startsWith('~/')) p = HOME + p.slice(1); return PK.norm(p.startsWith('/') ? p : S.cwd + '/' + p); };
const ok = (o = '') => ({ o, c: 0 });
const fail = (e, c = 1) => ({ e, c });
const fsize = f => f == null ? 0 : typeof f === 'string' ? f.length : f.p12 ? 2733 : f.der === 'crl' ? 712 : f.db ? 120 : 1350;
const GARB = '0\uFFFD\u00061\uFFFD0\uFFFD\u0005\uFFFD\u0003\u0002\u0001\u0002\u0002\u0010N\uFFFD\uFFFDf\uFFFD9\u0017\uFFFD';
const readText = (L, h, p) => { const f = PK.fsRead(L, h, p); if (f == null) return null; if (typeof f === 'string') return f; if (f.db) return PK.dbText(L, f); return GARB; };
// besoin d'une saisie : { need: { out, prompt, secret, k } }
const need = (prompt, k, o = {}) => ({ need: { prompt, k, secret: !!o.secret, out: o.out || '' } });
// enchaîne un résultat (éventuellement suspendu) avec une suite
const then = (r, f) => r && r.need ? { need: Object.assign({}, r.need, { k: v => then(r.need.k(v), f) }) } : f(r);

// ===================================================================== commandes shell
const CMDS = {};
const HOSTS = ['adm-ql01', 'srv-web01', 'web-billetterie'];
CMDS.help = () => ok(`Commandes disponibles (simulation bash) :
  fichiers   ls [-l] [-a], cd, pwd, cat, head, tail, less, cp, mv, rm, mkdir -p, touch, file, find, tree, grep, sed -i, wc, echo, chmod
  réseau     curl, ssh <hôte> [commande], scp, nslookup, ping
  distants   ssh admin@fw01 (CLI PAN-OS : show system info, scp export certificate)
             ssh srv-nps01 | PC-QL-0042 | PC-KH-0007 (PowerShell : certutil, Get-ChildItem Cert:\, Get-WinEvent, netsh wlan)
  services   systemctl reload|status nginx, nginx -t, update-ca-certificates
  PKI        openssl (version, genpkey, req, x509, ca, verify, s_client, crl, pkcs12, ocsp, pkey, dgst, list, rand)
  divers     clear, history, whoami, hostname, date, sudo, exit
Hôtes : adm-ql01 (ce poste), srv-web01 (intranet + pki.aurora-sport.fr), web-billetterie (DMZ). Partage IT monté sur /mnt/it.
« man openssl-x509 » (ou une autre sous-commande) affiche un résumé.`);
CMDS.pwd = (x) => ok(x.S.cwd);
CMDS.whoami = () => ok('quentin');
CMDS.hostname = (x) => ok(x.S.host);
CMDS.id = () => ok('uid=1000(quentin) gid=1000(quentin) groupes=1000(quentin),4(adm),27(sudo),33(www-data)');
CMDS.true = () => ok(); CMDS.false = () => ({ c: 1 });
CMDS.date = (x) => { const d = new Date(PK.util.paris(x.L.now)); const J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], M = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']; const summer = PK.util.paris(x.L.now) - x.L.now === 2 * 3600000; return ok(`${J[d.getUTCDay()]} ${pad(d.getUTCDate())} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${summer ? 'CEST' : 'CET'}`); };
CMDS.clear = () => ({ c: 0, clear: true });
CMDS.history = (x) => ok(x.S.hist.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n'));
CMDS.cd = (x, a) => { const p = abs(x.S, a[0] || '~'); if (!PK.isDir(x.L, x.h, p)) return fail(`bash: cd: ${a[0]}: Aucun fichier ou dossier de ce type`); x.S.cwd = p; return ok(); };
CMDS.ls = (x, a) => {
  const fl = a.filter(s => s.startsWith('-')).join(''); const paths = a.filter(s => !s.startsWith('-')); const long = /l/.test(fl), all = /a/.test(fl);
  const targets = paths.length ? paths : ['.']; const out = []; let code = 0;
  for (const t of targets) {
    const p = abs(x.S, t); const f = PK.fsRead(x.L, x.h, p);
    if (f != null) { out.push(long ? lsl(x, p.split('/').pop(), f) : t); continue; }
    if (!PK.isDir(x.L, x.h, p)) { out.push(`ls: impossible d'accéder à '${t}': Aucun fichier ou dossier de ce type`); code = 2; continue; }
    const ents = PK.ls(x.L, x.h, p).filter(([n]) => all || !n.startsWith('.'));
    if (targets.length > 1) out.push(`${t}:`);
    if (long) { out.push(`total ${ents.length * 4}`); for (const [n, k] of ents) out.push(k === 'd' ? `drwxr-xr-x 2 quentin quentin  4096 ${lsDate(x)} ${n}` : lsl(x, n, PK.fsRead(x.L, x.h, p + '/' + n))); }
    else out.push(ents.map(([n, k]) => k === 'd' ? n + '/' : n).join('  '));
  }
  return { o: out.join('\n'), c: code };
};
const lsDate = x => { const d = new Date(PK.util.paris(x.L.now)); const M = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']; return `${M[d.getUTCMonth()].padEnd(5)} ${String(d.getUTCDate()).padStart(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const lsl = (x, n, f) => { const key = typeof f === 'string' && /PRIVATE KEY/.test(f); return `${key ? '-rw-------' : '-rw-r--r--'} 1 quentin quentin ${String(fsize(f)).padStart(5)} ${lsDate(x)} ${n}`; };
CMDS.tree = (x, a) => { const root = abs(x.S, a[0] || '.'); if (!PK.isDir(x.L, x.h, root)) return fail(`${a[0]} [error opening dir]`); const out = [short(x.S, root) === '~' ? '.' : a[0] || '.']; let nd = 0, nf = 0; const walk = (p, pre) => { const e = PK.ls(x.L, x.h, p); e.forEach(([n, k], i) => { const last = i === e.length - 1; out.push(`${pre}${last ? '└── ' : '├── '}${n}`); if (k === 'd') { nd++; walk(p + '/' + n, pre + (last ? '    ' : '│   ')); } else nf++; }); }; walk(root, ''); out.push('', `${nd} directories, ${nf} files`); return ok(out.join('\n')); };
CMDS.cat = (x, a) => { if (!a.length) return { o: String(x.stdin || '').replace(/\n$/, ''), raw: x.stdin || '', c: 0 }; let o = '', e = '', c = 0; for (const f of a.filter(s => s !== '-')) { const p = abs(x.S, f); if (PK.isDir(x.L, x.h, p)) { e += `cat: ${f}: est un dossier\n`; c = 1; continue; } const t = readText(x.L, x.h, p); if (t == null) { e += `cat: ${f}: Aucun fichier ou dossier de ce type\n`; c = 1; continue; } o += t; } return { o: o.replace(/\n$/, ''), e: e.trim(), c, raw: o }; };
CMDS.less = CMDS.more = CMDS.cat;
CMDS.head = (x, a) => { let n = 10; const f = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else f.push(a[i]); } const r = f.length ? CMDS.cat(x, f) : ok(x.stdin || ''); return Object.assign({}, r, { o: String(r.o || '').split('\n').slice(0, n).join('\n') }); };
CMDS.tail = (x, a) => { let n = 10; const f = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else f.push(a[i]); } const r = f.length ? CMDS.cat(x, f) : ok(x.stdin || ''); return Object.assign({}, r, { o: String(r.o || '').split('\n').slice(-n).join('\n') }); };
CMDS.wc = (x, a) => { const f = a.filter(s => !s.startsWith('-')); const t = f.length ? (readText(x.L, x.h, abs(x.S, f[0])) || '') : (x.stdin || ''); const l = t.split('\n').length - (t.endsWith('\n') ? 1 : 0); return ok(a.includes('-l') ? `${l}${f[0] ? ' ' + f[0] : ''}` : `${l} ${t.split(/\s+/).filter(Boolean).length} ${t.length}${f[0] ? ' ' + f[0] : ''}`); };
CMDS.grep = (x, a) => { let fl = '', pat = null; const files = []; for (const s of a) { if (/^-[ivEcnr]+$/.test(s)) fl += s.slice(1); else if (pat === null) pat = s; else files.push(s); } if (pat === null) return fail('Utilisation : grep [OPTION]... MOTIFS [FICHIER]...', 2); let re; try { re = new RegExp(pat.replace(/\\\|/g, '|'), /i/.test(fl) ? 'i' : ''); } catch (e) { return fail('grep: motif invalide', 2); } const src = files.length ? files.map(f => [f, readText(x.L, x.h, abs(x.S, f))]) : [[null, x.stdin || '']]; const out = []; let n = 0; for (const [f, t] of src) { if (t == null) { out.push(`grep: ${f}: Aucun fichier ou dossier de ce type`); continue; } t.split('\n').forEach((l, i) => { if (re.test(l) !== /v/.test(fl)) { n++; if (!/c/.test(fl)) out.push(`${files.length > 1 ? f + ':' : ''}${/n/.test(fl) ? (i + 1) + ':' : ''}${l}`); } }); } if (/c/.test(fl)) return ok(String(n)); return { o: out.join('\n'), c: n ? 0 : 1 }; };
CMDS.echo = (x, a) => { const n = a[0] === '-n'; const e = a[0] === '-e'; const t = a.slice(n || e ? 1 : 0).join(' '); return { o: e ? t.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : t, c: 0, nl: !n }; };
CMDS.printf = (x, a) => ({ o: (a[0] || '').replace(/\\n/g, '\n').replace(/%s/g, () => a.splice(1, 1)[0] || ''), c: 0, nl: false });
CMDS.tee = (x, a) => { const app = a.includes('-a'); const t = x.stdin || ''; for (const f of a.filter(s => !s.startsWith('-'))) { const p = abs(x.S, f); if (!PK.isDir(x.L, x.h, PK.dirOf(p))) return fail(`tee: ${f}: Aucun fichier ou dossier de ce type`); PK.fsWrite(x.L, x.h, p, (app ? (readText(x.L, x.h, p) || '') : '') + t); PK.ev(x.L, 'write', { host: x.h, path: p }); } return { o: t.replace(/\n$/, ''), raw: t, c: 0 }; };
CMDS.touch = (x, a) => { for (const f of a) { const p = abs(x.S, f); if (PK.fsRead(x.L, x.h, p) == null) PK.fsWrite(x.L, x.h, p, ''); } return ok(); };
CMDS.mkdir = (x, a) => { const p = a.includes('-p'); for (const d of a.filter(s => !s.startsWith('-'))) { const q = abs(x.S, d); if (!p && !PK.isDir(x.L, x.h, PK.dirOf(q))) return fail(`mkdir: impossible de créer le répertoire « ${d} »: Aucun fichier ou dossier de ce type`); if (!p && PK.isDir(x.L, x.h, q)) return fail(`mkdir: impossible de créer le répertoire « ${d} »: Le fichier existe`); PK.mkdir(x.L, x.h, q); } return ok(); };
CMDS.chmod = (x, a) => a.length < 2 ? fail('chmod: opérande manquant') : ok();
CMDS.chown = CMDS.chmod;
const cpmv = (x, a, mv) => {
  const args = a.filter(s => !s.startsWith('-')); if (args.length < 2) return fail(`${mv ? 'mv' : 'cp'}: opérande de fichier manquant`);
  const dst = abs(x.S, args[args.length - 1]); const srcs = args.slice(0, -1); const dIsDir = PK.isDir(x.L, x.h, dst);
  if (srcs.length > 1 && !dIsDir) return fail(`${mv ? 'mv' : 'cp'}: la cible '${args[args.length - 1]}' n'est pas un répertoire`);
  for (const s of srcs) {
    const sp = abs(x.S, s); const f = PK.fsRead(x.L, x.h, sp);
    if (f == null) { if (PK.isDir(x.L, x.h, sp)) return fail(`${mv ? 'mv' : 'cp'}: -r non spécifié ; omission du répertoire '${s}'`); return fail(`${mv ? 'mv' : 'cp'}: impossible d'évaluer '${s}': Aucun fichier ou dossier de ce type`); }
    const tp = dIsDir ? dst + '/' + sp.split('/').pop() : dst; if (!PK.isDir(x.L, x.h, PK.dirOf(tp))) return fail(`${mv ? 'mv' : 'cp'}: impossible de créer le fichier standard '${args[args.length - 1]}': Aucun fichier ou dossier de ce type`);
    PK.fsWrite(x.L, x.h, tp, typeof f === 'object' ? JSON.parse(JSON.stringify(f)) : f); if (mv) PK.fsDel(x.L, x.h, sp);
    PK.ev(x.L, mv ? 'mv' : 'cp', { host: x.h, from: sp, to: tp });
  }
  return ok();
};
CMDS.cp = (x, a) => cpmv(x, a, false); CMDS.mv = (x, a) => cpmv(x, a, true);
CMDS.rm = (x, a) => { const f = a.filter(s => !s.startsWith('-')); const force = a.some(s => /^-.*f/.test(s)); const rec = a.some(s => /^-.*r/i.test(s)); for (const s of f) { const p = abs(x.S, s); if (PK.fsRead(x.L, x.h, p) != null) { PK.fsDel(x.L, x.h, p); PK.ev(x.L, 'rm', { host: x.h, path: p }); continue; } if (PK.isDir(x.L, x.h, p)) { if (!rec) return fail(`rm: impossible de supprimer '${s}': est un dossier`); for (const k of Object.keys(x.L.hosts[x.h].fs)) if (k.startsWith(p + '/')) PK.fsDel(x.L, x.h, k); for (const k of Object.keys(x.L.hosts[x.h].dirs)) if (k === p || k.startsWith(p + '/')) delete x.L.hosts[x.h].dirs[k]; continue; } if (!force) return fail(`rm: impossible de supprimer '${s}': Aucun fichier ou dossier de ce type`); } return ok(); };
CMDS.file = (x, a) => ok(a.map(s => { const f = PK.fsRead(x.L, x.h, abs(x.S, s)); if (f == null) return `${s}: cannot open \`${s}' (No such file or directory)`; if (typeof f === 'object') return `${s}: ${f.p12 ? 'data' : f.db ? 'ASCII text' : 'Certificate, Version=3'}`; if (/BEGIN CERTIFICATE-----[\s\S]*BEGIN CERTIFICATE-----/.test(f)) return `${s}: PEM certificate`; if (/BEGIN CERTIFICATE-/.test(f)) return `${s}: PEM certificate`; if (/BEGIN CERTIFICATE REQUEST/.test(f)) return `${s}: PEM certificate request`; if (/BEGIN ENCRYPTED PRIVATE KEY/.test(f)) return `${s}: OpenSSH private key (encrypted)`.replace('OpenSSH', 'PEM'); if (/BEGIN PRIVATE KEY/.test(f)) return `${s}: ASCII text`; if (/BEGIN X509 CRL/.test(f)) return `${s}: PEM X.509 CRL`; return `${s}: ${f.length ? 'ASCII text' : 'empty'}`; }).join('\n'));
CMDS.find = (x, a) => { const base = abs(x.S, a[0] && !a[0].startsWith('-') ? a[0] : '.'); const i = a.indexOf('-name'); const pat = i >= 0 ? a[i + 1] : '*'; const re = new RegExp('^' + String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); const out = []; for (const p of Object.keys(x.L.hosts[x.h].fs).sort()) if ((p.startsWith(base + '/') || p === base) && re.test(p.split('/').pop())) out.push(p.replace(base, a[0] && !a[0].startsWith('-') ? a[0].replace(/\/$/, '') : '.')); return ok(out.join('\n')); };
CMDS.sed = (x, a) => {
  const inplace = a.some(s => s === '-i' || s.startsWith('-i')); const args = a.filter(s => !s.startsWith('-i') && s !== '-e'); const expr = args[0]; const files = args.slice(1);
  const m = expr && /^s(.)(.*?)\1(.*?)\1([gI]*)$/.exec(expr); if (!m) return fail(`sed: -e expression n°1, caractère ${expr ? expr.length : 0}: commande inconnue`);
  let re; try { re = new RegExp(m[2].replace(/\\\(/g, '(').replace(/\\\)/g, ')'), (m[4].includes('g') ? 'g' : '') + (m[4].includes('I') ? 'i' : '')); } catch (e) { return fail('sed: expression régulière invalide'); }
  const rep = m[3].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&');
  if (!files.length) return ok((x.stdin || '').split('\n').map(l => l.replace(re, rep)).join('\n'));
  const outs = [];
  for (const f of files) { const p = abs(x.S, f); const t = PK.fsRead(x.L, x.h, p); if (typeof t !== 'string') return fail(`sed: impossible de lire ${f}: Aucun fichier ou dossier de ce type`, 2); const n = t.split('\n').map(l => l.replace(re, rep)).join('\n'); if (inplace) { PK.fsWrite(x.L, x.h, p, n); PK.ev(x.L, 'sed', { host: x.h, path: p }); } else outs.push(n.replace(/\n$/, '')); }
  return ok(outs.join('\n'));
};
CMDS.nslookup = (x, a) => { const n = String(a[0] || '').toLowerCase(); const s = PK.SITES[n]; if (!s) return { o: `Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n\n** server can't find ${n}: NXDOMAIN`, c: 1 }; return ok(`Server:\t\t127.0.0.53\nAddress:\t127.0.0.53#53\n\nNon-authoritative answer:\nName:\t${n}\nAddress: ${s.ip || '151.101.2.' + (hash(n) % 200)}`); };
CMDS.ping = (x, a) => { const n = a.filter(s => !s.startsWith('-') && !/^\d+$/.test(s))[0]; const s = PK.SITES[n] || (PK.HOSTS[n] ? { ip: PK.HOSTS[n].ip } : null); if (!s) return fail(`ping: ${n}: Nom ou service inconnu`, 2); const ip = s.ip || '151.101.2.' + (hash(n) % 200); return ok(`PING ${n} (${ip}) 56(84) octets de données.\n${[1, 2, 3].map(i => `64 octets de ${ip}: icmp_seq=${i} ttl=${s.pub ? 56 : 63} temps=${(s.pub ? 11 : 0.4) + i * 0.1} ms`).join('\n')}\n\n--- statistiques ping ${n} ---\n3 paquets transmis, 3 reçus, 0 % paquets perdus, temps 2003 ms`); };
CMDS.man = (x, a) => { const k = String(a[0] || '').replace(/^openssl-?/, ''); const M = MAN[k]; return M ? ok(M) : fail(`Aucune entrée de manuel pour ${a[0] || ''}`, 16); };
CMDS.exit = CMDS.logout = (x) => { if (!x.S.stack.length) return ok('[Simulation] Tu es sur ton poste adm-ql01 : la session reste ouverte.'); const p = x.S.stack.pop(); const from = x.S.host; x.S.host = p.host; x.S.cwd = p.cwd; return ok(`déconnexion\nConnection to ${from} closed.`); };
CMDS.sudo = (x, a) => { if (!a.length) return fail('usage: sudo commande'); if (a[0] === '-i' || a[0] === 'su' || a[0] === '-s') return fail('[Simulation] Pas de shell root ici : préfixe simplement tes commandes par sudo.'); return runArgv(x, a); };
CMDS.systemctl = (x, a) => {
  const [verb, unit] = a; const u = String(unit || '').replace(/\.service$/, '');
  if (u !== 'nginx') return fail(u ? `Failed to ${verb} ${unit}.service: Unit ${u}.service not found.` : 'Too few arguments.');
  if (!x.L.hosts[x.h].nginx && !PK.nginxParse(x.L, x.h).length) return fail('Failed to reload nginx.service: Unit nginx.service not found.');
  if (verb === 'status') { const ng = x.L.hosts[x.h].nginx; return ok(`● nginx.service - A high performance web server and a reverse proxy server\n     Loaded: loaded (/usr/lib/systemd/system/nginx.service; enabled; preset: enabled)\n     Active: active (running) since ${fr(ng ? ng.t : x.L.now)}; il y a quelques instants\n       Docs: man:nginx(8)\n   Main PID: 1182 (nginx)\n      Tasks: 3 (limit: 9381)\n     Memory: 6.1M (peak: 7.0M)\n     CGroup: /system.slice/nginx.service\n             ├─1182 "nginx: master process /usr/sbin/nginx -g daemon on; master_process on;"\n             └─4410 "nginx: worker process"`); }
  if (verb === 'reload' || verb === 'restart') { const r = PK.nginxReload(x.L, x.h); PK.ev(x.L, 'reload', { host: x.h, ok: r.ok }); if (!r.ok) return fail(`Job for nginx.service failed because the control process exited with error code.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.${verb === 'reload' ? '\n(nginx garde l\'ancienne configuration chargée : corrige l\'erreur révélée par « sudo nginx -t ».)' : ''}`); return ok(); }
  if (verb === 'start' || verb === 'stop') return ok();
  return fail(`Unknown command verb ${verb}.`);
};
CMDS.nginx = (x, a) => { if (a[0] !== '-t' && a[0] !== '-T') return fail('nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\n[Simulation] Utilise « sudo nginx -t » puis « sudo systemctl reload nginx ».'); const r = PK.nginxTest(x.L, x.h); PK.ev(x.L, 'nginx-t', { host: x.h, ok: r.ok }); return r.ok ? { e: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful', c: 0 } : { e: r.errs.join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed', c: 1 }; };
CMDS['update-ca-certificates'] = (x) => {
  const H2 = x.L.hosts[x.h]; const before = (H2.trust || []).length; const ids = [];
  for (const p of Object.keys(H2.fs).filter(p => p.startsWith('/usr/local/share/ca-certificates/'))) { if (!/\.crt$/.test(p)) continue; const o = PK.objs(x.L, x.h, p).filter(o => o.t === 'cert' && !o.der); if (o.length === 1) ids.push(o[0].id); }
  H2.trust = [...new Set(ids)]; const added = Math.max(0, H2.trust.length - before), removed = Math.max(0, before - H2.trust.length);
  PK.ev(x.L, 'update-ca', { host: x.h, n: H2.trust.length });
  const skipped = Object.keys(H2.fs).filter(p => p.startsWith('/usr/local/share/ca-certificates/') && !/\.crt$/.test(p));
  return ok(`Updating certificates in /etc/ssl/certs...\nrehash: warning: skipping ca-certificates.crt,it does not contain exactly one certificate or CRL\n${added} added, ${removed} removed; done.\nRunning hooks in /etc/ca-certificates/update.d...\ndone.${skipped.length ? `\n[Simulation] Ignoré(s) : ${skipped.map(s => s.split('/').pop()).join(', ')} — seuls les fichiers PEM en .crt sont pris en compte.` : ''}`);
};
// --- ssh / scp
CMDS.ssh = (x, a) => {
  const args = a.filter(s => !s.startsWith('-')); let host = String(args[0] || '').replace(/^.*@/, '').replace(/\.aurora\.local$/, ''); const rest = args.slice(1);
  if (!host) return fail('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] destination [command [argument ...]]', 255);
  if (host === 'fw01' || WINH[host.toLowerCase()]) return remoteOpen(x, host, args[0], rest);
  if (!HOSTS.includes(host)) return fail(`ssh: Could not resolve hostname ${args[0]}: Name or service not known`, 255);
  if (host === x.h) return fail('[Simulation] Tu es déjà sur ' + host + '.');
  if (rest.length) { const sub = { S: Object.assign({}, x.S, { host, cwd: HOME, stack: [] }), L: x.L, h: host }; const r = runLineIn(sub, rest.join(' ')); return r; }
  x.S.stack.push({ host: x.h, cwd: x.S.cwd }); x.S.host = host; x.S.cwd = HOME; PK.ev(x.L, 'ssh', { host });
  const info = PK.HOSTS[host];
  return ok(`Welcome to ${info.os} (GNU/Linux 6.14.0-37-generic x86_64)\n\n * ${info.desc}\n\nLast login: ${fr(x.L.now - 3 * 3600000)} from 10.10.2.15`);
};
CMDS.scp = (x, a) => {
  const args = a.filter(s => !s.startsWith('-')); if (args.length < 2) return fail('usage: scp [-346ABCOpqRrsTv] source ... target', 1);
  const loc = s => { const m = /^(?:[\w.-]+@)?([\w.-]+):(.*)$/.exec(s); if (m && !/^\//.test(s)) { const h = m[1].replace(/\.aurora\.local$/, ''); return { h, p: m[2] ? (m[2].startsWith('/') ? PK.norm(m[2]) : PK.norm(HOME + '/' + m[2])) : HOME, remote: true, raw: s }; } return { h: x.h, p: abs(x.S, s), raw: s }; };
  const dst = loc(args[args.length - 1]); const out = [];
  if (dst.remote && dst.h === 'srv-nps01') return fail(`ssh: connect to host srv-nps01 port 22: Connection refused\nscp: Connection closed\n[Simulation] Pour SRV-NPS01 et les postes Windows, copie le fichier sur le partage IT : cp fichier /mnt/it/`, 255);
  if (!HOSTS.includes(dst.h)) return fail(`ssh: Could not resolve hostname ${dst.h}: Name or service not known\nscp: Connection closed`, 255);
  for (const s of args.slice(0, -1)) {
    const src = loc(s); if (!HOSTS.includes(src.h)) return fail(`ssh: Could not resolve hostname ${src.h}: Name or service not known`, 255);
    const f = PK.fsRead(x.L, src.h, src.p); if (f == null) return fail(`scp: ${src.remote ? src.p : s}: No such file or directory`);
    let tp = dst.p; if (PK.isDir(x.L, dst.h, tp)) tp = tp + '/' + src.p.split('/').pop(); else if (!PK.isDir(x.L, dst.h, PK.dirOf(tp))) return fail(`scp: dest open "${tp}": No such file or directory\nscp: failed to upload file ${s} to ${dst.raw}`);
    PK.fsWrite(x.L, dst.h, tp, typeof f === 'object' ? JSON.parse(JSON.stringify(f)) : f); PK.ev(x.L, 'scp', { from: src.h, to: dst.h, path: tp });
    out.push(`${src.p.split('/').pop().padEnd(40)} 100% ${String(fsize(f)).padStart(5)}   ${(fsize(f) / 900).toFixed(1)}KB/s   00:00`);
  }
  return ok(out.join('\n'));
};
// --- curl
CMDS.curl = (x, a) => {
  let out = null, O = false, silent = false, fl = false, head = false, url = null;
  for (let i = 0; i < a.length; i++) { const s = a[i]; if (s === '-o' || s === '--output') out = a[++i]; else if (/^-[sSLfOIkv]+$/.test(s)) { if (s.includes('O')) O = true; if (s.includes('s')) silent = true; if (s.includes('f')) fl = true; if (s.includes('I')) head = true; } else if (s === '--fail') fl = true; else if (!s.startsWith('-')) url = s; }
  if (!url) return fail('curl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  if (!/^https?:\/\//.test(url)) url = 'http://' + url;
  const host = (/^https?:\/\/([^/:]+)/.exec(url) || [])[1]; const site = PK.SITES[host];
  if (!site) return fail(`curl: (6) Could not resolve host: ${host}`, 6);
  if (/^https:/.test(url)) {
    const sv = PK.served(x.L, host); if (!sv || sv.err) return fail(`curl: (7) Failed to connect to ${host} port 443 after 3 ms: Couldn't connect to server`, 7);
    const v = PK.verify(x.L, sv.chain[0], { anchors: trustOf(x.L, x.h), untrusted: sv.chain.slice(1), host, purpose: 'sslserver' });
    PK.ev(x.L, 'curl', { url, ok: v.ok });
    if (!v.ok) { const e = v.err; return fail(e.code === 62 ? `curl: (60) SSL: no alternative certificate subject name matches target host name '${host}'\nMore details here: https://curl.se/docs/sslcerts.html` : `curl: (60) SSL certificate problem: ${e.code === 21 || e.code === 20 ? 'unable to get local issuer certificate' : e.msg}\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.`, 60); }
    const html = `<!DOCTYPE html>\n<html lang="fr"><head><title>${host.startsWith('vpn') ? 'GlobalProtect Portal' : host.startsWith('intranet') ? 'Intranet Aurora' : 'Billetterie Aurora'}</title></head>\n<body>…</body></html>`;
    if (head) return ok(`HTTP/2 200 \nserver: ${sv.server.split(' ')[0]}\ncontent-type: text/html; charset=utf-8\nstrict-transport-security: max-age=31536000`);
    return ok(html);
  }
  const r = PK.fetch(x.L, url); PK.ev(x.L, 'curl', { url, ok: !!r.obj });
  if (r.err === 'conn') return fail(`curl: (7) Failed to connect to ${host} port 80 after 2 ms: Couldn't connect to server`, 7);
  if (r.err === 404) { if (fl) return fail('curl: (22) The requested URL returned error: 404', 22); const page = '<html>\r\n<head><title>404 Not Found</title></head>\r\n<body>\r\n<center><h1>404 Not Found</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>'; if (out || O) { PK.fsWrite(x.L, x.h, abs(x.S, out || url.split('/').pop()), page); } return ok(out || O ? '' : page); }
  if (head) return ok(`HTTP/1.1 200 OK\nContent-Type: ${r.type}\nContent-Length: ${r.size}\nCache-Control: max-age=3600`);
  const meter = `  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n100  ${String(r.size).padStart(5)}  100  ${String(r.size).padStart(5)}    0     0  ${String(r.size * 12).padStart(6)}      0 --:--:-- --:--:-- --:--:-- ${String(r.size * 12).padStart(6)}`;
  if (out || O) { const p = abs(x.S, out || decodeURIComponent(url.split('/').pop())); if (!PK.isDir(x.L, x.h, PK.dirOf(p))) return fail(`curl: (23) Failure writing output to destination, passed ${r.size} returned 0`, 23); PK.fsWrite(x.L, x.h, p, r.obj); PK.ev(x.L, 'download', { host: x.h, path: p, url }); return { e: silent ? '' : meter, c: 0 }; }
  if (typeof r.obj === 'object') return { o: '', e: 'Warning: Binary output can mess up your terminal. Use "--output -" to tell curl to output it to your terminal anyway, or consider "--output <FILE>" to save to a file.', c: 23 };
  return ok(r.obj);
};
CMDS.wget = (x, a) => { const url = a.find(s => !s.startsWith('-')); const r = CMDS.curl(x, ['-sO', url]); if (r.c) return r; return ok(`--${fr(x.L.now)}--  ${url}\nRésolution de ${(/\/\/([^/]+)/.exec(url) || [])[1]}… OK\nrequête HTTP transmise, en attente de la réponse… 200 OK\nSauvegardé : « ${decodeURIComponent(url.split('/').pop())} »`); };
const trustOf = (L, h) => (L.hosts[h].trust || []).concat([L.pub.r46]);

// ===================================================================== OpenSSL : options et chargement
class OErr extends Error {}
const ferr = (what, file) => new OErr(`Could not open file or uri for loading ${what} from ${file}\n${ERRPFX}:error:80000002:system library:file_open:No such file or directory:../providers/implementations/storemgmt/file_store.c:263:calling stat(${file})`);
function opts(argv, spec, cmd) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('-') && a.length > 1) {
      const k = a.replace(/^--?/, ''); const ar = spec[k];
      if (ar === undefined) throw new OErr(`${cmd}: Unknown option: ${a}\n${cmd}: Use -help for summary.`);
      if (ar === 0) o[k] = true; else if (ar === 'm') { if (argv[i + 1] === undefined) throw new OErr(`${cmd}: Option -${k} needs a value\n${cmd}: Use -help for summary.`); (o[k] = o[k] || []).push(argv[++i]); }
      else { if (argv[i + 1] === undefined) throw new OErr(`${cmd}: Option -${k} needs a value\n${cmd}: Use -help for summary.`); o[k] = argv[++i]; }
    } else o._.push(a);
  }
  return o;
};
const MDS = ['sha1', 'sha256', 'sha384', 'sha512', 'sha3-256'];
const mdOf = o => MDS.find(m => o[m]) || null;
const loadObjs = (x, file, what) => { const p = abs(x.S, file); const f = PK.fsRead(x.L, x.h, p); if (f == null) throw ferr(what, file); return { p, objs: PK.parse(x.L, f), raw: f }; };
const loadCert = (x, file) => { const r = loadObjs(x, file, 'certificate'); const c = r.objs.find(o => o.t === 'cert'); if (!c) throw new OErr(`Could not find certificate from ${file}\n${ERRPFX}:error:1608010C:STORE routines:ossl_store_handle_load_result:unsupported:../crypto/store/store_result.c:151:\nUnable to load certificate`); return c.id; };
const loadCerts = (x, file) => { const r = loadObjs(x, file, 'certificates'); return r.objs.filter(o => o.t === 'cert').map(o => o.id); };
const loadCsr = (x, file) => { const r = loadObjs(x, file, 'X509 request'); const c = r.objs.find(o => o.t === 'csr'); if (!c) throw new OErr(`Could not find X509 request from ${file}\nUnable to load X509 request`); return c.id; };
const loadCrl = (x, file) => { const r = loadObjs(x, file, 'CRL'); const c = r.objs.find(o => o.t === 'crl'); if (!c) throw new OErr(`Could not find CRL from ${file}\nUnable to load CRL`); return c.id; };
// clé privée, avec demande de phrase de passe si elle est chiffrée
const passOf = s => s == null ? null : /^pass:/.test(s) ? s.slice(5) : /^env:/.test(s) ? '' : /^file:/.test(s) ? '' : s;
const loadKey = (x, file, passin, f) => {
  const r = loadObjs(x, file, 'private key'); const k = r.objs.find(o => o.t === 'key');
  if (!k) throw new OErr(`Could not find private key from ${file}\n${ERRPFX}:error:1608010C:STORE routines:ossl_store_handle_load_result:unsupported:../crypto/store/store_result.c:151:`);
  if (k.enc == null) return f(k.id);
  const check = v => { if (v !== k.pass) return { e: `Could not read private key from ${file}\n${ERRPFX}:error:1C800064:Provider routines:ossl_cipher_unpadblock:bad decrypt:../providers/implementations/ciphers/ciphercommon_block.c:107:\n${ERRPFX}:error:11800074:PKCS12 routines:PKCS12_pbe_crypt_ex:pkcs12 cipherfinal error:../crypto/pkcs12/p12_decr.c:92:maybe wrong password`, c: 1 }; return f(k.id); };
  const pi = passOf(passin); if (pi != null) return check(pi);
  return need(`Enter pass phrase for ${file}:`, check, { secret: true });
};
// nouvelle phrase de passe (deux saisies)
const newPass = (passout, f, label = 'PEM pass phrase') => {
  const po = passOf(passout); if (po != null) return po.length < 4 ? { e: 'Error: Password must be at least 4 characters', c: 1 } : f(po);
  return need(`Enter ${label}:`, v1 => { if (v1.length < 4 && label === 'PEM pass phrase') return { e: 'Error: Password must be at least 4 characters\nbad password read', c: 1 }; return need(`Verifying - Enter ${label}:`, v2 => v1 !== v2 ? { e: 'Verify failure\nbad password read', c: 1 } : f(v1), { secret: true }); }, { secret: true });
};
const writeOut = (x, file, content, cmd) => { const p = abs(x.S, file); if (!PK.isDir(x.L, x.h, PK.dirOf(p))) throw new OErr(`${cmd}: Can't open "${file}" for writing, No such file or directory`); PK.fsWrite(x.L, x.h, p, content); return p; };
const keyPem = (x, keyId, pass) => { if (pass == null) return PK.pemOf(x.L, 'key', keyId); const k = x.L.keys[keyId]; let i = k.encs.indexOf(pass); if (i < 0) { k.encs.push(pass); i = k.encs.length - 1; x.L.ver++; } return PK.pemOf(x.L, 'key', keyId, i); };
const encFlag = o => o.aes256 || o['aes-256-cbc'] || o.aes128 || o.des3 || o['aes-128-cbc'] || o.camellia256;

// ===================================================================== OpenSSL : rendu texte d'un certificat
const bytes = (seed, n) => colon(hexOf(seed, n));
const wrapHex = (hx, per, ind) => { const b = hx.match(/../g) || []; const out = []; for (let i = 0; i < b.length; i += per) out.push(ind + b.slice(i, i + per).join(':') + (i + per < b.length ? ':' : '')); return out.join('\n'); };
const serialTxt = s => { const n = parseInt(s, 16); return s.length <= 8 && n < 0x7fffffff ? `${n} (0x${n.toString(16)})` : null; };
const pubBlock = (L, kid, ind) => {
  const k = L.keys[kid] || { alg: 'RSA', bits: 2048 }; const I = ind;
  if (k.alg === 'RSA') return `${I}Public Key Algorithm: rsaEncryption\n${I}    Public-Key: (${k.bits} bit)\n${I}    Modulus:\n${wrapHex('00' + hexOf('mod|' + kid, k.bits / 8), 15, I + '        ')}\n${I}    Exponent: 65537 (0x10001)`;
  if (k.alg === 'EC') return `${I}Public Key Algorithm: id-ecPublicKey\n${I}    Public-Key: (${k.bits} bit)\n${I}    pub:\n${wrapHex('04' + hexOf('pub|' + kid, k.bits / 4), 15, I + '        ')}\n${I}    ASN1 OID: ${{ 'P-256': 'prime256v1', 'P-384': 'secp384r1', 'P-521': 'secp521r1' }[k.curve]}\n${I}    NIST CURVE: ${k.curve}`;
  return `${I}Public Key Algorithm: ${k.alg}\n${I}    ${k.alg} Public-Key:\n${I}    pub:\n${wrapHex(hexOf('pub|' + kid, Math.min(96, k.bits / 8)), 15, I + '        ')}\n${I}        [… ${k.bits / 8} octets au total]`;
};
const extLines = (L, e, ind) => {
  const I = ind, J = ind + '    '; const out = [];
  if (e.bc) out.push(`${I}X509v3 Basic Constraints:${e.bc.crit ? ' critical' : ''}\n${J}CA:${e.bc.ca ? 'TRUE' : 'FALSE'}${e.bc.pl != null ? ', pathlen:' + e.bc.pl : ''}`);
  if (e.ku) out.push(`${I}X509v3 Key Usage:${e.ku.crit ? ' critical' : ''}\n${J}${e.ku.v.map(k => PK.KUN[k] || k).join(', ')}`);
  if (e.eku) out.push(`${I}X509v3 Extended Key Usage:${e.ekuCrit ? ' critical' : ''} \n${J}${e.eku.map(k => (PK.EKU[k] || [k])[0]).join(', ')}`);
  if (e.ski) out.push(`${I}X509v3 Subject Key Identifier: \n${J}${colon(e.ski, true)}`);
  if (e.aki) out.push(`${I}X509v3 Authority Key Identifier: \n${J}${colon(e.aki, true)}`);
  if (e.san) out.push(`${I}X509v3 Subject Alternative Name: \n${J}${e.san.map(s => s.startsWith('IP:') ? 'IP Address:' + s.slice(3) : s.startsWith('UPN:') ? 'othername: UPN::' + s.slice(4) : s).join(', ')}`);
  if (e.nc) out.push(`${I}X509v3 Name Constraints:${e.nc.crit ? ' critical' : ''}\n${e.nc.permit.length ? `${J}Permitted:\n${e.nc.permit.map(d => `${J}  DNS:${d}`).join('\n')}` : ''}${e.nc.exclude.length ? `\n${J}Excluded:\n${e.nc.exclude.map(d => `${J}  DNS:${d}`).join('\n')}` : ''}`);
  if (e.pol) out.push(`${I}X509v3 Certificate Policies: \n${e.pol.map(p => `${J}Policy: ${p}`).join('\n')}`);
  if (e.cdp) out.push(`${I}X509v3 CRL Distribution Points: \n${e.cdp.map(u => `${J}Full Name:\n${J}  URI:${u}`).join('\n')}`);
  if (e.aia) out.push(`${I}Authority Information Access: \n${e.aia.ca.map(u => `${J}CA Issuers - URI:${u}`).concat(e.aia.ocsp.map(u => `${J}OCSP - URI:${u}`)).join('\n')}`);
  if (e.sct) out.push(`${I}CT Precertificate SCTs: \n${J}Signed Certificate Timestamp:\n${J}    Version   : v1 (0x0)\n${J}    Log ID    : ${bytes('log|1', 16).toUpperCase()}:\n${J}                ${bytes('log|2', 16).toUpperCase()}\n${J}    Timestamp : Sep 14 07:58:12.411 2026 GMT\n${J}    Extensions: none\n${J}    Signature : ecdsa-with-SHA256`);
  return out.join('\n');
};
const certText = (L, id) => {
  const c = L.certs[id]; const sk = L.keys[c.sig.by] || { bits: 2048, alg: 'RSA' }; const st = serialTxt(c.serial);
  const ext = extLines(L, c.ext, '            ');
  const sigLen = sk.alg === 'RSA' ? sk.bits / 8 : sk.alg === 'EC' ? 71 : 96;
  return `Certificate:\n    Data:\n        Version: ${ext ? '3 (0x2)' : '1 (0x0)'}\n        Serial Number:${st ? ' ' + st : '\n            ' + colon(c.serial)}\n        Signature Algorithm: ${c.sig.alg}\n        Issuer: ${PK.dn(c.iss)}\n        Validity\n            Not Before: ${gmt(c.nb)}\n            Not After : ${gmt(c.na)}\n        Subject: ${PK.dn(c.subj)}\n        Subject Public Key Info:\n${pubBlock(L, c.key, '            ')}\n${ext ? `        X509v3 extensions:\n${ext}\n` : ''}    Signature Algorithm: ${c.sig.alg}\n    Signature Value:\n${wrapHex(hexOf('sig|' + id, sigLen), 18, '        ')}`;
};
const csrText = (L, id) => { const r = L.csrs[id]; const ext = extLines(L, r.ext, '                '); return `Certificate Request:\n    Data:\n        Version: 1 (0x0)\n        Subject: ${PK.dn(r.subj)}\n        Subject Public Key Info:\n${pubBlock(L, r.key, '            ')}\n        Attributes:\n${ext ? `            Requested Extensions:\n${ext}` : '            (none)\n            Requested Extensions:'}\n    Signature Algorithm: ${PK.sigAlg(L.keys[r.key] || { alg: 'RSA' }, r.md)}\n    Signature Value:\n${wrapHex(hexOf('csig|' + id, 64), 18, '        ')}\n        [...]`; };
const REASONS = { unspecified: 'Unspecified', keyCompromise: 'Key Compromise', CACompromise: 'CA Compromise', affiliationChanged: 'Affiliation Changed', superseded: 'Superseded', cessationOfOperation: 'Cessation Of Operation', certificateHold: 'Certificate Hold', removeFromCRL: 'Remove From CRL' };
const crlText = (L, id) => { const r = L.crls[id]; const num = r.num; return `Certificate Revocation List (CRL):\n        Version 2 (0x1)\n        Signature Algorithm: ${PK.sigAlg(L.keys[r.by] || { alg: 'RSA' }, r.md)}\n        Issuer: ${PK.dn(r.iss)}\n        Last Update: ${gmt(r.tu)}\n        Next Update: ${gmt(r.nu)}\n        CRL extensions:\n            X509v3 Authority Key Identifier: \n                ${colon(r.aki, true)}\n            X509v3 CRL Number: \n                ${num}\n${r.rev.length ? 'Revoked Certificates:\n' + r.rev.map(v => `    Serial Number: ${v.serial.toUpperCase()}\n        Revocation Date: ${gmt(v.t)}${v.reason ? `\n        CRL entry extensions:\n            X509v3 CRL Reason Code: \n                ${REASONS[v.reason] || v.reason}` : ''}`).join('\n') : 'No Revoked Certificates.'}\n    Signature Algorithm: ${PK.sigAlg(L.keys[r.by] || { alg: 'RSA' }, r.md)}\n    Signature Value:\n${wrapHex(hexOf('crlsig|' + id, 48), 18, '        ')}\n        [...]`; };
PK.certText = certText; PK.crlText = crlText;
const fp = (id, alg) => colon(hexOf(alg + '|fp|' + id, alg === 'sha1' ? 20 : alg === 'sha512' ? 64 : 32), true);
PK.fp = fp;

// ===================================================================== OpenSSL : configuration (.cnf)
const readCnf = (x, file) => {
  const p = abs(x.S, file); const t = PK.fsRead(x.L, x.h, p); if (typeof t !== 'string') throw new OErr(`Can't open "${file}" for reading, No such file or directory\n${ERRPFX}:error:80000002:system library:BIO_new_file:No such file or directory:../crypto/bio/bss_file.c:67:calling fopen(${file}, r)`);
  const secs = { default: [] }; let cur = 'default'; const vars = {};
  t.split('\n').forEach((raw, i) => { const l = raw.replace(/#.*$/, '').trim(); if (!l) return; const m = /^\[\s*([\w.-]+)\s*\]$/.exec(l); if (m) { cur = m[1]; secs[cur] = secs[cur] || []; return; } const kv = /^([\w.-]+)\s*=\s*(.*)$/.exec(l); if (!kv) throw new OErr(`${ERRPFX}:error:07000065:configuration file routines:def_load_bio:missing equal sign:../crypto/conf/conf_def.c:513:HERE-->${l} in ${file} at line ${i + 1}`); let v = kv[2].trim().replace(/\$(\w+)/g, (mm, n) => (vars[cur + '.' + n] !== undefined ? vars[cur + '.' + n] : vars['default.' + n] !== undefined ? vars['default.' + n] : mm)); vars[cur + '.' + kv[1]] = v; secs[cur].push([kv[1], v]); });
  const sec = n => secs[n]; const get = (s, k) => { const e = (secs[s] || []).find(x => x[0] === k); return e ? e[1] : undefined; };
  return { p, sec, get, secs };
};

// ===================================================================== OpenSSL : sous-commandes
const OS = {};
OS.version = (x, a) => ok(a.includes('-a') ? `${OSSL_VER}\nbuilt on: Mon Dec  1 10:12:44 2026 UTC\nplatform: debian-amd64\noptions:  bn(64,64)\ncompiler: gcc -fPIC -pthread -m64 -Wa,--noexecstack -Wall -O3\nOPENSSLDIR: "/usr/lib/ssl"\nENGINESDIR: "/usr/lib/x86_64-linux-gnu/engines-3"\nMODULESDIR: "/usr/lib/x86_64-linux-gnu/ossl-modules"\nSeeding source: os-specific\nCPUINFO: OPENSSL_ia32cap=0x7ffaf3ffffebffff:0x29c67af` : OSSL_VER);
OS.help = () => ok(`help:\n\nStandard commands\nasn1parse         ca                ciphers           cmp\ncms               crl               crl2pkcs7         dgst\ndhparam           dsa               dsaparam          ec\necparam           enc               engine            errstr\ngendsa            genpkey           genrsa            help\ninfo              kdf               list              mac\nnseq              ocsp              passwd            pkcs12\npkcs7             pkcs8             pkey              pkeyparam\npkeyutl           prime             rand              rehash\nreq               rsa               rsautl            s_client\ns_server          s_time            sess_id           skeyutl\nsmime             speed             spkac             srp\nstoreutl          ts                verify            version\nx509\n\n[Simulation] Pris en charge ici : version, genpkey, genrsa, req, x509, ca, verify, s_client, crl, pkcs12, ocsp, pkey, dgst, list, rand.`);
OS.rand = (x, a) => { const o = opts(a, { hex: 0, base64: 0, out: 1 }, 'rand'); const n = +o._[0] || 16; return ok(o.hex ? hexOf('rand|' + x.L.seq + '|' + Date.now() % 1000, n) : hexOf('r64|' + n, n)); };
OS.list = (x, a) => {
  if (a.includes('-kem-algorithms')) return ok('  { 1.2.840.113549.1.1.1, 2.5.8.1.1, RSA, rsaEncryption } @ default\n  { 1.2.840.10045.2.1, EC, id-ecPublicKey } @ default\n  { 1.3.101.110, X25519 } @ default\n  { 1.3.101.111, X448 } @ default\n  { 2.16.840.1.101.3.4.4.1, id-alg-ml-kem-512, ML-KEM-512, MLKEM512 } @ default\n  { 2.16.840.1.101.3.4.4.2, id-alg-ml-kem-768, ML-KEM-768, MLKEM768 } @ default\n  { 2.16.840.1.101.3.4.4.3, id-alg-ml-kem-1024, ML-KEM-1024, MLKEM1024 } @ default\n  X25519MLKEM768 @ default\n  X448MLKEM1024 @ default\n  SecP256r1MLKEM768 @ default\n  SecP384r1MLKEM1024 @ default');
  if (a.includes('-signature-algorithms')) return ok('  { 1.2.840.113549.1.1.1, 2.5.8.1.1, RSA, rsaEncryption } @ default\n  { 1.2.840.10045.2.1, EC, id-ecPublicKey } @ default\n  ED25519 @ default\n  ED448 @ default\n  { 2.16.840.1.101.3.4.3.17, id-ml-dsa-44, ML-DSA-44, MLDSA44 } @ default\n  { 2.16.840.1.101.3.4.3.18, id-ml-dsa-65, ML-DSA-65, MLDSA65 } @ default\n  { 2.16.840.1.101.3.4.3.19, id-ml-dsa-87, ML-DSA-87, MLDSA87 } @ default\n  { 2.16.840.1.101.3.4.3.20, id-slh-dsa-sha2-128s, SLH-DSA-SHA2-128s } @ default\n  […] (11 autres variantes SLH-DSA)');
  return ok('Utilise : openssl list -kem-algorithms | -signature-algorithms');
};
OS.dgst = (x, a) => { const o = opts(a, { sha256: 0, sha384: 0, sha512: 0, sha1: 0, 'sha3-256': 0, r: 0 }, 'dgst'); const md = mdOf(o) || 'sha256'; const lab = { sha256: 'SHA2-256', sha384: 'SHA2-384', sha512: 'SHA2-512', sha1: 'SHA1', 'sha3-256': 'SHA3-256' }[md]; if (!o._.length) return ok(`${lab}(stdin)= ${hexOf(md + '|' + (x.stdin || ''), md === 'sha512' ? 64 : md === 'sha384' ? 48 : md === 'sha1' ? 20 : 32)}`); return ok(o._.map(f => { const t = readText(x.L, x.h, abs(x.S, f)); if (t == null) throw new OErr(`dgst: Can't open "${f}" for reading, No such file or directory`); return `${lab}(${f})= ${hexOf(md + '|' + t, md === 'sha512' ? 64 : md === 'sha384' ? 48 : md === 'sha1' ? 20 : 32)}`; }).join('\n')); };
// --- clés
const DOTS = '..+......+.+...+...........+++++++++++++++++++++++++++++++++++++++*..+.....+....+..+...+.+.....+++++++++++++++++++++++++++++++++++++++*......';
OS.genpkey = (x, a) => {
  const o = opts(a, { algorithm: 1, pkeyopt: 'm', out: 1, aes256: 0, 'aes-256-cbc': 0, aes128: 0, des3: 0, pass: 1, quiet: 0, outform: 1, text: 0 }, 'genpkey');
  if (!o.algorithm) throw new OErr('genpkey: Option -algorithm is required (ou -paramfile)\ngenpkey: Use -help for summary.');
  const alg = o.algorithm.toUpperCase().replace(/^RSA-PSS$/, 'RSA'); let kalg, bits, curve;
  const po = Object.fromEntries((o.pkeyopt || []).map(s => s.split(':')));
  if (alg === 'RSA') { kalg = 'RSA'; bits = +(po.rsa_keygen_bits || 2048); if (![1024, 2048, 3072, 4096, 8192].includes(bits)) throw new OErr(`genpkey: Error setting rsa_keygen_bits:${bits} parameter:`); if (bits < 2048) return { o: '', e: `${DOTS}\n[Simulation] Clé RSA de ${bits} bits générée… mais à 1024 bits elle est trop faible : ni les CA publiques ni Windows ne l'acceptent plus.`, c: 0, k: kgen(x, o, 'RSA', bits) }; }
  else if (alg === 'EC') { kalg = 'EC'; curve = { 'P-256': 'P-256', prime256v1: 'P-256', 'P-384': 'P-384', secp384r1: 'P-384', 'P-521': 'P-521', secp521r1: 'P-521' }[po.ec_paramgen_curve || 'P-256']; if (!curve) throw new OErr(`genpkey: Error setting ec_paramgen_curve:${po.ec_paramgen_curve} parameter`); }
  else if (/^(ED25519|ML-DSA-(44|65|87)|ML-KEM-(512|768|1024))$/.test(alg)) kalg = alg;
  else if (/^SLH-DSA/.test(alg)) kalg = alg;
  else throw new OErr(`genpkey: Algorithm ${o.algorithm} not found\n${ERRPFX}:error:0308010C:digital envelope routines:inner_evp_generic_fetch:unsupported:../crypto/evp/evp_fetch.c:375:Global default library context, Algorithm (${o.algorithm} : 0), Properties (<null>)`);
  const go = pass => { const k = PK.newKey(x.L, kalg, { bits, curve, where: x.h }); const pem = keyPem(x, k, pass); if (o.out) { const p = writeOut(x, o.out, pem, 'genpkey'); PK.ev(x.L, 'genkey', { host: x.h, path: p, key: k, enc: pass != null }); return { o: '', e: kalg === 'RSA' && !o.quiet ? DOTS : '', c: 0 }; } return { o: pem.trimEnd(), e: kalg === 'RSA' && !o.quiet ? DOTS : '', c: 0 }; };
  if (encFlag(o)) return newPass(o.pass, go);
  return go(null);
};
const kgen = (x, o, alg, bits) => { const k = PK.newKey(x.L, alg, { bits, where: x.h }); if (o.out) writeOut(x, o.out, PK.pemOf(x.L, 'key', k), 'genpkey'); return k; };
OS.genrsa = (x, a) => { const o = opts(a, { out: 1, aes256: 0, 'aes-256-cbc': 0, des3: 0, passout: 1, quiet: 0 }, 'genrsa'); const bits = +(o._[0] || 2048); const go = pass => { const k = PK.newKey(x.L, 'RSA', { bits, where: x.h }); const pem = keyPem(x, k, pass); if (o.out) { const p = writeOut(x, o.out, pem, 'genrsa'); PK.ev(x.L, 'genkey', { host: x.h, path: p, key: k, enc: pass != null }); return { e: DOTS, c: 0 }; } return { o: pem.trimEnd(), e: DOTS, c: 0 }; }; return encFlag(o) ? newPass(o.passout, go) : go(null); };
OS.pkey = OS.rsa = OS.ec = (x, a) => {
  const o = opts(a, { in: 1, out: 1, noout: 0, text: 0, pubout: 0, passin: 1, passout: 1, check: 0, aes256: 0, 'aes-256-cbc': 0, traditional: 0, inform: 1, outform: 1 }, 'pkey');
  if (!o.in) throw new OErr('pkey: [Simulation] précise le fichier : -in fichier.key');
  return loadKey(x, o.in, o.passin, kid => {
    const k = x.L.keys[kid]; const out = [];
    if (o.check) out.push('Key is valid');
    if (o.text) out.push(`Private-Key: (${k.bits} bit${k.alg === 'RSA' ? ', 2 primes' : ''})\n[Simulation] (contenu de la clé privée masqué)`);
    if (o.pubout) { const pub = `-----BEGIN PUBLIC KEY-----\n${(hexOf('pub64|' + kid, 40).match(/.{1,64}/g) || []).join('\n')}\n-----END PUBLIC KEY-----`; if (o.out) { writeOut(x, o.out, pub + '\n', 'pkey'); } else out.push(pub); }
    else if (!o.noout && !o.text && !o.check) { const go = pass => { const pem = keyPem(x, kid, pass); if (o.out) { writeOut(x, o.out, pem, 'pkey'); return ok(''); } return ok(pem.trimEnd()); }; return encFlag(o) ? newPass(o.passout, go) : go(null); }
    return ok(out.join('\n'));
  });
};
// --- demandes de certificat (et autosignés -x509)
const DNQ = [['C', 'Country Name (2 letter code) [AU]:', 'AU'], ['ST', 'State or Province Name (full name) [Some-State]:', 'Some-State'], ['L', 'Locality Name (eg, city) []:', ''], ['O', 'Organization Name (eg, company) [Internet Widgits Pty Ltd]:', 'Internet Widgits Pty Ltd'], ['OU', 'Organizational Unit Name (eg, section) []:', ''], ['CN', 'Common Name (e.g. server FQDN or YOUR name) []:', ''], ['emailAddress', 'Email Address []:', '']];
const askDN = (f, intro) => { const vals = []; const step = i => { if (i >= DNQ.length) { const dn = DNQ.map(([k], j) => [k, vals[j]]).filter(([k, v]) => v && v !== '.'); return f(dn); } return need(DNQ[i][1], v => { vals[i] = v === '' ? DNQ[i][2] : v; return step(i + 1); }, { out: i === 0 ? intro : '' }); }; return step(0); };
const DN_INTRO = `You are about to be asked to enter information that will be incorporated\ninto your certificate request.\nWhat you are about to enter is what is called a Distinguished Name or a DN.\nThere are quite a few fields but you can leave some blank\nFor some fields there will be a default value,\nIf you enter '.', the field will be left blank.\n-----`;
OS.req = (x, a) => {
  const o = opts(a, { new: 0, x509: 0, key: 1, newkey: 1, keyout: 1, nodes: 0, noenc: 0, out: 1, in: 1, subj: 1, addext: 'm', days: 1, config: 1, extensions: 1, reqexts: 1, noout: 0, text: 0, verify: 0, passin: 1, passout: 1, sha256: 0, sha384: 0, sha512: 0, sha1: 0, set_serial: 1, batch: 0, pkeyopt: 'm', subject: 0, outform: 1, copy_extensions: 1 }, 'req');
  // lecture d'une CSR existante
  if (o.in && !o.x509) {
    const id = loadCsr(x, o.in); const r = x.L.csrs[id]; const out = [];
    if (o.verify) out.push('Certificate request self-signature verify OK');
    if (o.subject) out.push('subject=' + PK.dn(r.subj));
    if (o.text) { out.push(csrText(x.L, id)); PK.ev(x.L, 'csr-text', { csr: id }); }
    if (!o.noout && !o.text) out.push(PK.pemOf(x.L, 'csr', id).trimEnd());
    return ok(out.join('\n'));
  }
  if (!o.new && !o.x509 && !o.newkey) throw new OErr('req: [Simulation] utilise -new (nouvelle demande), -x509 (autosigné) ou -in fichier.csr -noout -text');
  const cnf = o.config ? readCnf(x, o.config) : null;
  const md = mdOf(o) || (cnf && cnf.get('req', 'default_md')) || 'sha256';
  const withKey = f => {
    if (o.key) return loadKey(x, o.key, o.passin, f);
    if (o.newkey) {
      const m = /^(rsa|ec|ed25519|ML-DSA-\d+)(?::(.+))?$/i.exec(o.newkey); if (!m) throw new OErr(`req: Unknown algorithm ${o.newkey}`);
      const alg = /^rsa$/i.test(m[1]) ? 'RSA' : /^ec$/i.test(m[1]) ? 'EC' : m[1].toUpperCase(); const bits = alg === 'RSA' ? +(m[2] || (cnf && cnf.get('req', 'default_bits')) || 2048) : undefined;
      const po = Object.fromEntries((o.pkeyopt || []).map(s => s.split(':'))); const curve = alg === 'EC' ? ({ prime256v1: 'P-256', 'P-256': 'P-256', secp384r1: 'P-384', 'P-384': 'P-384' }[po.ec_paramgen_curve || 'P-256'] || 'P-256') : undefined;
      const mk = pass => { const k = PK.newKey(x.L, alg, { bits, curve, where: x.h }); const kp = writeOut(x, o.keyout || 'privkey.pem', keyPem(x, k, pass), 'req'); PK.ev(x.L, 'genkey', { host: x.h, path: kp, key: k, enc: pass != null }); return then(f(k), r => Object.assign({}, r, { e: ((alg === 'RSA' ? DOTS + '\n' : '') + `-----\n${r.e || ''}`).trim() })); };
      return (o.nodes || o.noenc) ? mk(null) : newPass(o.passout, mk);
    }
    throw new OErr('req: [Simulation] précise la clé : -key fichier.key, ou -newkey rsa:2048 -keyout fichier.key -noenc');
  };
  const sectionExt = name => { if (!name) return {}; const s = cnf && cnf.sec(name); if (!s) throw new OErr(`Error checking extension section ${name}\n${ERRPFX}:error:11000079:X509 V3 routines:v2i_extensions:no config database`); try { return PK.extFromSection(s, cnf.sec); } catch (e) { throw new OErr(`Error checking ${o.x509 ? 'x509' : 'request'} extension section ${name}\n${ERRPFX}:error:11000080:X509 V3 routines:X509V3_EXT_nconf_int:error in extension:../crypto/x509/v3_conf.c:48:section=${name}, name=?, value=?\n${e.message}`); } };
  const addExt = ext => { for (const s of o.addext || []) { const i = s.indexOf('='); if (i < 1) throw new OErr(`req: Error parsing -addext ${s}`); try { PK.applyExt(ext, s.slice(0, i).trim(), s.slice(i + 1).trim(), cnf && cnf.sec); } catch (e) { throw new OErr(`Error adding extensions from section default\n${ERRPFX}:error:11000080:X509 V3 routines:X509V3_EXT_nconf_int:error in extension:../crypto/x509/v3_conf.c:48:name=${s.slice(0, i).trim()}, value=${s.slice(i + 1).trim()}\n${e.message}`); } } return ext; };
  const finish = (kid, dn) => {
    if (o.x509) {
      const ext = addExt(Object.assign({}, sectionExt(o.extensions || (cnf && cnf.get('req', 'x509_extensions')))));
      if (!o.extensions && !(cnf && cnf.get('req', 'x509_extensions'))) { if (!ext.bc) ext.bc = { ca: true, crit: true }; }
      const id = PK.mkCert(x.L, { subj: dn, key: kid, nb: x.L.now, na: x.L.now + (+o.days || 30) * D, md, ext, origin: 'openssl' });
      const p = o.out ? writeOut(x, o.out, PK.pemOf(x.L, 'cert', id), 'req') : null;
      PK.ev(x.L, 'selfsign', { host: x.h, cert: id, path: p });
      return { o: [o.text ? certText(x.L, id) : '', p ? '' : PK.pemOf(x.L, 'cert', id).trimEnd()].filter(Boolean).join('\n'), c: 0 };
    }
    const ext = addExt(Object.assign({}, sectionExt(o.reqexts || (cnf && cnf.get('req', 'req_extensions')))));
    const id = PK.mkCsr(x.L, dn, kid, ext, md);
    const p = o.out ? writeOut(x, o.out, PK.pemOf(x.L, 'csr', id), 'req') : null;
    PK.ev(x.L, 'csr', { host: x.h, csr: id, path: p });
    return { o: [o.text ? csrText(x.L, id) : '', p ? '' : PK.pemOf(x.L, 'csr', id).trimEnd()].filter(Boolean).join('\n'), c: 0 };
  };
  return withKey(kid => {
    let dn = null;
    if (o.subj) { try { dn = PK.parseSubj(o.subj); } catch (e) { throw new OErr(`req: ${e.message}`); } }
    else if (cnf && cnf.get('req', 'prompt') === 'no') { const s = cnf.sec(cnf.get('req', 'distinguished_name') || 'req_distinguished_name') || []; dn = s.map(([k, v]) => [k.replace(/^\d+\./, ''), v]); }
    if (dn) return finish(kid, dn);
    return askDN(d => d.length ? need('\nPlease enter the following \'extra\' attributes\nto be sent with your certificate request\nA challenge password []:', () => need('An optional company name []:', () => finish(kid, d))) : { e: 'Error making certificate request : no objects specified in config file', c: 1 }, DN_INTRO);
  });
};
// --- x509 : lecture, conversion, signature d'une CSR
OS.x509 = (x, a) => {
  const o = opts(a, { in: 1, out: 1, inform: 1, outform: 1, noout: 0, text: 0, subject: 0, issuer: 0, dates: 0, startdate: 0, enddate: 0, serial: 0, fingerprint: 0, sha1: 0, sha256: 0, sha384: 0, sha512: 0, checkend: 1, ext: 1, purpose: 0, req: 0, CA: 1, CAkey: 1, CAcreateserial: 0, CAserial: 1, set_serial: 1, days: 1, extfile: 1, extensions: 1, copy_extensions: 1, passin: 1, signkey: 1, key: 1, pubkey: 0, nameopt: 1, email: 0, ocsp_uri: 0, hash: 0, subject_hash: 0, modulus: 0 }, 'x509');
  if (o.req) return x509sign(x, o);
  const file = o.in || null; if (!file) { if (!x.stdin) throw new OErr('x509: [Simulation] précise le fichier : -in fichier.pem'); }
  let id; if (file) id = loadCert(x, file); else { const c = PK.parse(x.L, x.stdin).find(z => z.t === 'cert'); if (!c) throw new OErr('Could not find certificate from <stdin>\nUnable to load certificate'); id = c.id; }
  const c = x.L.certs[id]; const out = []; const L = x.L;
  const md = mdOf(o) || 'sha1';
  // ordre des sorties : celui d'OpenSSL (options dans l'ordre de la ligne de commande)
  for (const raw of a) {
    const k = raw.replace(/^-+/, '');
    if (k === 'subject') out.push('subject=' + PK.dn(c.subj));
    else if (k === 'issuer') out.push('issuer=' + PK.dn(c.iss));
    else if (k === 'serial') out.push('serial=' + c.serial.toUpperCase());
    else if (k === 'dates') out.push(`notBefore=${gmt(c.nb)}\nnotAfter=${gmt(c.na)}`);
    else if (k === 'startdate') out.push(`notBefore=${gmt(c.nb)}`);
    else if (k === 'enddate') { out.push(`notAfter=${gmt(c.na)}`); PK.ev(L, 'enddate', { cert: id }); }
    else if (k === 'fingerprint') { out.push(`${md.toUpperCase()} Fingerprint=${fp(id, md)}`); PK.ev(L, 'fingerprint', { cert: id, md }); }
    else if (k === 'email') out.push((c.ext.san || []).filter(s => s.startsWith('email:')).map(s => s.slice(6)).join('\n'));
    else if (k === 'ocsp_uri') out.push(((c.ext.aia || {}).ocsp || []).join('\n'));
    else if (k === 'modulus') out.push('Modulus=' + hexOf('mod|' + c.key, 16).toUpperCase() + '…');
    else if (k === 'pubkey') out.push(`-----BEGIN PUBLIC KEY-----\n${(hexOf('pub64|' + c.key, 40).match(/.{1,64}/g) || []).join('\n')}\n-----END PUBLIC KEY-----`);
    else if (k === 'hash' || k === 'subject_hash') out.push(hexOf('sh|' + PK.dnKey(c.subj), 4));
    else if (k === 'purpose') out.push(`Certificate purposes:\nSSL client : ${PK.hasEku(c, 'clientAuth') && !PK.isCA(c) ? 'Yes' : 'No'}\nSSL client CA : ${PK.isCA(c) && PK.hasEku(c, 'clientAuth') ? 'Yes' : 'No'}\nSSL server : ${PK.hasEku(c, 'serverAuth') && !PK.isCA(c) ? 'Yes' : 'No'}\nSSL server CA : ${PK.isCA(c) && PK.hasEku(c, 'serverAuth') ? 'Yes' : 'No'}\nS/MIME signing : ${PK.hasEku(c, 'emailProtection') && !PK.isCA(c) ? 'Yes' : 'No'}\nS/MIME signing CA : ${PK.isCA(c) ? 'Yes' : 'No'}\nCRL signing : ${c.ext.ku && c.ext.ku.v.includes('cRLSign') ? 'Yes' : 'No'}\nAny Purpose : Yes\nAny Purpose CA : Yes\nOCSP helper : Yes\nOCSP helper CA : ${PK.isCA(c) ? 'Yes' : 'No'}`);
    else if (k === 'text') { out.push(certText(L, id)); PK.ev(L, 'text', { cert: id, file: file && abs(x.S, file) }); }
    else if (k === 'ext') { const names = String(o.ext).split(',').map(s => s.trim()); const map = { subjectAltName: 'san', keyUsage: 'ku', extendedKeyUsage: 'eku', basicConstraints: 'bc', crlDistributionPoints: 'cdp', authorityInfoAccess: 'aia', subjectKeyIdentifier: 'ski', authorityKeyIdentifier: 'aki', nameConstraints: 'nc', certificatePolicies: 'pol' }; const sub = {}; for (const n of names) { if (!map[n]) throw new OErr(`Invalid extension name: ${n}\nx509: Use -help for summary.`); if (c.ext[map[n]] !== undefined) sub[map[n]] = c.ext[map[n]]; if (n === 'extendedKeyUsage') sub.ekuCrit = c.ext.ekuCrit; } const t = extLines(L, sub, '    ').replace(/^    /gm, ''); out.push(t ? t.split('\n').map(l => l.startsWith('X509') || l.startsWith('Authority') ? l : '    ' + l.trim()).join('\n') : 'No extensions in certificate'); PK.ev(L, 'ext', { cert: id, names }); }
    else if (k === 'checkend') { const sec = +o.checkend; const will = c.na < L.now + sec * 1000; out.push(will ? 'Certificate will expire' : 'Certificate will not expire'); PK.ev(L, 'checkend', { cert: id, sec, will, file: file && abs(x.S, file) }); if (will) { out.code = 1; } }
  }
  if (!o.noout || o.out) {
    const form = String(o.outform || 'PEM').toUpperCase();
    const content = form === 'DER' ? { der: 'cert', id } : PK.pemOf(L, 'cert', id);
    if (o.out) { const p = writeOut(x, o.out, content, 'x509'); PK.ev(L, 'x509-out', { cert: id, path: p, form }); }
    else if (!o.noout) out.push(form === 'DER' ? GARB : content.trimEnd());
  }
  return { o: out.join('\n'), c: out.code || 0 };
};
// x509 -req : signature « à la main » (sans base d'autorité)
function x509sign(x, o) {
  if (!o.in) throw new OErr('x509: [Simulation] -req attend -in fichier.csr');
  const rid = loadCsr(x, o.in); const r = x.L.csrs[rid];
  const md = mdOf(o) || 'sha256';
  let ext = {};
  if (o.extfile) { const cnf = readCnf(x, o.extfile); const s = o.extensions ? cnf.sec(o.extensions) : cnf.sec('default'); if (!s) throw new OErr(`Error loading extension section ${o.extensions}`); try { ext = PK.extFromSection(s, cnf.sec); } catch (e) { throw new OErr(`Error checking extension section ${o.extensions || 'default'}\n${e.message}`); } }
  if (o.copy_extensions && /copy/.test(o.copy_extensions)) { for (const [k, v] of Object.entries(r.ext)) if (ext[k] === undefined || o.copy_extensions === 'copyall') ext[k] = JSON.parse(JSON.stringify(v)); }
  const sign = (caId, kid) => {
    if (caId) { const ca = x.L.certs[caId]; if (ca.key !== kid) return { e: `x509: CA certificate and CA private key do not match\n${ERRPFX}:error:05800074:x509 certificate routines:X509_check_private_key:key values mismatch`, c: 1 }; }
    let serial = o.set_serial ? (/^0x/i.test(o.set_serial) ? o.set_serial.slice(2) : (+o.set_serial).toString(16)) : null;
    if (caId && !serial) { const sp = abs(x.S, o.CAserial || String(o.CA).replace(/\.[^./]+$/, '') + '.srl'); const cur = PK.fsRead(x.L, x.h, sp); if (typeof cur === 'string' && /^[0-9A-Fa-f]+\s*$/.test(cur)) serial = (BigInt('0x' + cur.trim()) + 1n).toString(16).toUpperCase(); else serial = hexOf('srl|' + rid + x.L.seq, 20).replace(/^[89a-f]/, '3').toUpperCase(); if (o.CAcreateserial || typeof cur === 'string') PK.fsWrite(x.L, x.h, sp, serial + '\n'); }
    const id = PK.mkCert(x.L, { subj: r.subj, key: r.key, signer: caId || null, signKey: kid, nb: x.L.now, na: x.L.now + (+o.days || 30) * D, md, ext, serial: serial ? serial.toLowerCase() : undefined, origin: 'openssl' });
    const p = o.out ? writeOut(x, o.out, PK.pemOf(x.L, 'cert', id), 'x509') : null;
    PK.ev(x.L, 'x509-sign', { cert: id, ca: caId, path: p });
    return { o: p ? '' : PK.pemOf(x.L, 'cert', id).trimEnd(), e: `Certificate request self-signature ok\nsubject=${PK.dn(r.subj)}`, c: 0 };
  };
  if (o.CA) { const caId = loadCert(x, o.CA); if (!o.CAkey) throw new OErr('x509: [Simulation] -CA demande aussi -CAkey fichier.key'); return loadKey(x, o.CAkey, o.passin, kid => sign(caId, kid)); }
  if (o.signkey || o.key) return loadKey(x, o.signkey || o.key, o.passin, kid => sign(null, kid));
  throw new OErr('x509: [Simulation] -req attend -CA/-CAkey (signer par une autorité) ou -key (autosigné)');
}
// --- ca : autorité avec base (index.txt, serial, crlnumber)
OS.ca = (x, a) => {
  const o = opts(a, { config: 1, name: 1, extensions: 1, days: 1, in: 1, out: 1, notext: 0, batch: 0, revoke: 1, crl_reason: 1, gencrl: 0, crldays: 1, crlhours: 1, keyfile: 1, cert: 1, passin: 1, md: 1, policy: 1, subj: 1, selfsign: 0, extfile: 1, startdate: 1, enddate: 1, status: 1, updatedb: 0, crlexts: 1, infiles: 0, outdir: 1, create_serial: 0 }, 'ca');
  if (!o.config) throw new OErr('ca: [Simulation] précise la configuration : -config ~/pki/issuing-ca.cnf (ou root-ca.cnf)');
  const cnf = readCnf(x, o.config); const caName = o.name || cnf.get('ca', 'default_ca'); const g = k => cnf.get(caName, k);
  const dir = g('dir'); const db = dir && PK.dbFor(x.L, dir); const head = `Using configuration from ${cnf.p}`;
  if (!db) throw new OErr(`${head}\n${ERRPFX}:error:...:[Simulation] base d'autorité introuvable pour dir = ${dir}`);
  const keyFile = o.keyfile || g('private_key'); const certFile = o.cert || g('certificate');
  let caId = null; try { caId = loadCert(x, certFile); } catch (e) { if (!o.selfsign) throw new OErr(`${head}\nCould not open file or uri for loading CA certificate from ${certFile}\n${ERRPFX}:error:80000002:system library:file_open:No such file or directory:../providers/implementations/storemgmt/file_store.c:263:calling stat(${certFile})`); }
  const ca = caId && x.L.certs[caId];
  // révocation
  if (o.revoke) {
    const cid = loadCert(x, o.revoke); const c = x.L.certs[cid];
    return loadKey(x, keyFile, o.passin, kid => {
      if (ca && ca.key !== kid) return { e: `${head}\nCA certificate and CA private key do not match`, c: 1 };
      const reason = o.crl_reason || ''; if (reason && !REASONS[reason]) return { e: `${head}\nUnknown CRL reason ${reason}`, c: 1 };
      let extra = ''; if (!db.rows.some(r => r.serial === c.serial.toUpperCase())) { PK.dbAdd(x.L, dir, cid); extra = `Adding Entry with serial number ${c.serial.toUpperCase()} to DB for ${PK.dnSlash(c.subj)}\n`; }
      const r = PK.dbRevoke(x.L, dir, c.serial, reason);
      if (r === 'already') return { e: `${head}\nERROR:Already revoked, serial number ${c.serial.toUpperCase()}`, c: 1 };
      PK.ev(x.L, 'ca-revoke', { dir, cert: cid, serial: c.serial, reason });
      return ok(`${head}\n${extra}Revoking Certificate ${c.serial.toUpperCase()}.\nDatabase updated`);
    }, true);
  }
  // CRL
  if (o.gencrl) {
    return loadKey(x, keyFile, o.passin, kid => {
      if (ca.key !== kid) return { e: `${head}\nCA certificate and CA private key do not match`, c: 1 };
      const hrs = o.crlhours ? +o.crlhours : (+(o.crldays || g('default_crl_days') || 30)) * 24;
      const rev = db.rows.filter(r => r.st === 'R').map(r => ({ serial: r.serial.toLowerCase(), t: r.rev, reason: r.reason }));
      const num = db.crlnum; db.crlnum++;
      const id = PK.mkCrl(x.L, caId, { tu: x.L.now, nu: x.L.now + hrs * 3600000, num, rev, md: o.md || g('default_md') || 'sha256' });
      const pem = PK.pemOf(x.L, 'crl', id); let p = null; if (o.out) p = writeOut(x, o.out, pem, 'ca');
      PK.ev(x.L, 'gencrl', { dir, crl: id, path: p });
      return { o: p ? '' : pem.trimEnd(), e: head, c: 0 };
    });
  }
  // signature d'une CSR (ou -selfsign)
  if (!o.in) throw new OErr(`${head}\n[Simulation] précise la demande : -in fichier.csr`);
  const rid = loadCsr(x, o.in); const r = x.L.csrs[rid];
  const exts = o.extensions || g('x509_extensions');
  let ext = {};
  if (exts) { const s = o.extfile ? readCnf(x, o.extfile).sec(exts) : cnf.sec(exts); if (!s) return { e: `${head}\nError checking certificate extensions from extfile section ${exts}\n${ERRPFX}:error:11000079:X509 V3 routines:X509V3_get_section:operation not defined:../crypto/x509/v3_conf.c:440:section=${exts}`, c: 1 }; try { ext = PK.extFromSection(s, cnf.sec); } catch (e) { return { e: `${head}\nError checking certificate extension config section ${exts}\n${e.message}`, c: 1 }; } }
  const copy = g('copy_extensions') || 'none';
  if (copy !== 'none') for (const [k, v] of Object.entries(r.ext)) if (ext[k] === undefined || copy === 'copyall') ext[k] = JSON.parse(JSON.stringify(v));
  const days = +(o.days || g('default_days') || 365);
  return loadKey(x, keyFile, o.passin, kid => {
    const signer = o.selfsign ? null : ca;
    if (signer && signer.key !== kid) return { e: `${head}\nCA certificate and CA private key do not match\n${ERRPFX}:error:05800074:x509 certificate routines:X509_check_private_key:key values mismatch`, c: 1 };
    let pre = `${head}\nCheck that the request matches the signature\nSignature ok\n`;
    // politique
    const pol = cnf.sec(o.policy || g('policy')) || [];
    for (const [f, rule] of pol) { const k = { countryName: 'C', organizationName: 'O', commonName: 'CN', organizationalUnitName: 'OU', stateOrProvinceName: 'ST', localityName: 'L', emailAddress: 'emailAddress' }[f] || f; const rv = (r.subj.find(z => z[0] === k) || [])[1]; const cv = signer ? (signer.subj.find(z => z[0] === k) || [])[1] : rv; if (rule === 'supplied' && !rv) return { e: pre + `The ${f} field needed to be supplied and was missing`, c: 1 }; if (rule === 'match' && rv !== cv) return { e: pre + (rv ? `The ${f} field is different between\nCA certificate (${cv}) and the request (${rv})` : `The mandatory ${f} field was missing`), c: 1 }; }
    // sujet unique
    const uniq = (cnf.get(caName, 'unique_subject') || 'yes') !== 'no';
    const subjS = PK.dnSlash(r.subj);
    if (uniq && db.rows.some(z => z.st === 'V' && z.subj === subjS && z.exp > x.L.now)) return { e: pre + `ERROR:There is already a certificate for ${subjS}\nThe matching entry has the following details\nType          :Valid\nExpires on    :${utcT(db.rows.find(z => z.st === 'V' && z.subj === subjS).exp)}\nSerial Number :${db.rows.find(z => z.st === 'V' && z.subj === subjS).serial}\nFile name     :unknown\nSubject Name  :${subjS}\n[Simulation] Révoque d'abord l'ancien (openssl ca -revoke … -crl_reason superseded) ou mets unique_subject = no dans la configuration.`, c: 1 };
    const serial = db.serial.toString(16).toUpperCase(); const st = serialTxt(serial.toLowerCase());
    const nb = x.L.now, na = x.L.now + days * D;
    const sigN = signer || { subj: r.subj };
    const details = `Certificate Details:\n        Serial Number: ${st}\n        Validity\n            Not Before: ${gmt(nb)}\n            Not After : ${gmt(na)}\n        Subject:\n${r.subj.map(([k, v]) => `            ${({ C: 'countryName', O: 'organizationName', OU: 'organizationalUnitName', CN: 'commonName', ST: 'stateOrProvinceName', L: 'localityName', emailAddress: 'emailAddress' }[k] || k).padEnd(26)}= ${v}`).join('\n')}\n${Object.keys(ext).length ? '        X509v3 extensions:\n' + extLines(x.L, Object.assign({}, ext, { ski: ext.skiMode ? PK.ski(x.L, r.key) : undefined, aki: ext.akiMode ? (signer ? (signer.ext.ski || PK.ski(x.L, signer.key)) : PK.ski(x.L, r.key)) : undefined }), '            ') + '\n' : ''}Certificate is to be certified until ${gmt(na)} (${days} days)`;
    if (signer && na > signer.na) pre += '';
    const commit = () => {
      const e2 = Object.assign({}, ext); if (!e2.skiMode) e2.skiMode = 'none'; if (!e2.akiMode) e2.akiMode = 'none';
      const id = PK.mkCert(x.L, { subj: r.subj, key: r.key, signer: signer ? signer.id : null, signKey: kid, nb, na, md: o.md || g('default_md') || 'sha256', ext: e2, serial: serial.toLowerCase(), origin: 'openssl' });
      db.serial++; PK.dbAdd(x.L, dir, id);
      PK.fsWrite(x.L, x.h, `${dir}/newcerts/${serial}.pem`, PK.pemOf(x.L, 'cert', id));
      let p = null; if (o.out) p = writeOut(x, o.out, (o.notext ? '' : certText(x.L, id) + '\n') + PK.pemOf(x.L, 'cert', id), 'ca');
      PK.ev(x.L, 'ca-sign', { dir, cert: id, ext: exts || '', path: p });
      return { o: p ? '' : PK.pemOf(x.L, 'cert', id).trimEnd(), e: `Write out database with 1 new entries\nDatabase updated`, c: 0 };
    };
    if (o.batch) return then({}, () => { const res = commit(); return Object.assign(res, { e: pre + details + '\n' + res.e }); });
    return need('Sign the certificate? [y/n]:', v => { if (!/^y/i.test(v)) return { o: '\n\n1 out of 1 certificate requests certified, commit? [y/n]', e: 'CERTIFICATE WILL NOT BE CERTIFIED', c: 1 }; return need('\n\n1 out of 1 certificate requests certified, commit? [y/n]', w => /^y/i.test(w) ? commit() : { e: 'CERTIFICATION CANCELED', c: 1 }); }, { out: pre + details });
  });
};
// --- verify
OS.verify = (x, a) => {
  const o = opts(a, { CAfile: 1, CApath: 1, untrusted: 1, crl_check: 0, crl_check_all: 0, CRLfile: 'm', purpose: 1, verify_hostname: 1, show_chain: 0, partial_chain: 0, attime: 1, x509_strict: 0, 'no-CAfile': 0, 'no-CApath': 0, verbose: 0, trusted: 1 }, 'verify');
  const anchors = o.CAfile || o.trusted ? loadCerts(x, o.CAfile || o.trusted) : trustOf(x.L, x.h);
  const untrusted = o.untrusted ? loadCerts(x, o.untrusted) : [];
  const crls = (o.CRLfile || []).map(f => loadCrl(x, f));
  const files = o._.length ? o._ : []; if (!files.length) throw new OErr('verify: [Simulation] précise le certificat à vérifier : openssl verify -CAfile racine.pem certificat.pem');
  const out = []; let code = 0;
  for (const f of files) {
    const id = loadCert(x, f);
    const v = PK.verify(x.L, id, { anchors, untrusted, purpose: o.purpose, host: o.verify_hostname, crl: o.crl_check_all ? 'all' : o.crl_check ? 'leaf' : 'none', crls, partial: !!o.partial_chain, t: o.attime ? +o.attime * 1000 : undefined });
    PK.ev(x.L, 'verify', { cert: id, ok: v.ok, code: v.err ? v.err.code : 0, crl: !!(o.crl_check || o.crl_check_all), anchors, file: abs(x.S, f) });
    if (v.ok) { out.push(`${f}: OK`); if (o.show_chain) { out.push('Chain:'); v.chain.forEach((cid, i) => out.push(`depth=${i}: ${PK.dn(x.L.certs[cid].subj)}${anchors.includes(cid) ? '' : ' (untrusted)'}`)); } }
    else { const e = v.err; out.push(`${PK.dn(x.L.certs[e.cert || id].subj)}\nerror ${e.code} at ${e.depth} depth lookup: ${e.msg}\nerror ${f}: verification failed`); code = 2; }
  }
  return { o: out.join('\n'), c: code };
};
// --- s_client
OS.s_client = (x, a) => {
  const o = opts(a, { connect: 1, servername: 1, showcerts: 0, CAfile: 1, CApath: 1, verify_return_error: 0, brief: 0, verify_hostname: 1, crlf: 0, quiet: 0, 'no-CAfile': 0, tls1_2: 0, tls1_3: 0, groups: 1, status: 0, verify: 1, cert: 1, key: 1, ign_eof: 0 }, 's_client');
  const target = o.connect || o._[0]; if (!target) throw new OErr('s_client: [Simulation] précise la cible : -connect hôte:443');
  const [host, port] = String(target).split(':'); const site = PK.SITES[host.toLowerCase()];
  if (!site) return { e: `${ERRPFX}:error:10080002:BIO routines:BIO_lookup_ex:system lib:../crypto/bio/bio_addr.c:738:Name or service not known\nconnect:errno=0`, c: 1 };
  if ((port || '443') !== '443' || !site.tls) return { e: `${ERRPFX}:error:8000006F:system library:BIO_connect:Connection refused:../crypto/bio/bio_sock2.c:178:calling connect()\n${ERRPFX}:error:10000067:BIO routines:BIO_connect:connect error:../crypto/bio/bio_sock2.c:180:\nconnect:errno=111`, c: 1 };
  const sv = PK.served(x.L, host.toLowerCase()); if (!sv || sv.err) return { e: `CONNECTED(00000003)\n${ERRPFX}:error:0A000126:SSL routines:ssl3_read_n:unexpected eof while reading:../ssl/record/rec_layer_s3.c:692:\n---\nno peer certificate available\n---`, c: 1 };
  const anchors = (o.CAfile ? loadCerts(x, o.CAfile) : []).concat(trustOf(x.L, x.h));
  const hostName = o.verify_hostname || null;
  const v = PK.verify(x.L, sv.chain[0], { anchors, untrusted: sv.chain.slice(1), purpose: 'sslserver', host: hostName });
  const L = x.L; const leaf = L.certs[sv.chain[0]];
  const last = v.errs.length ? v.errs[v.errs.length - 1] : null; const code = last ? last.code : 0;
  PK.ev(L, 's_client', { host: host.toLowerCase(), code, chain: sv.chain.slice(), cafile: o.CAfile ? abs(x.S, o.CAfile) : null, anchors });
  // lignes depth= (du haut de la chaîne vers la feuille, comme le rappel de vérification d'OpenSSL)
  const lines = [];
  for (let i = v.chain.length - 1; i >= 0; i--) { const c = L.certs[v.chain[i]]; const es = v.errs.filter(e => e.depth === i); if (!es.length) lines.push(`depth=${i} ${PK.dn(c.subj)}`, 'verify return:1'); else for (const e of es) lines.push(`depth=${i} ${PK.dn(c.subj)}`, `verify error:num=${e.code}:${e.msg}`, 'verify return:1'); }
  if (!v.errs.length || true) lines.push(`depth=0 ${PK.dn(leaf.subj)}`, 'verify return:1');
  // déduplique la dernière ligne si déjà présente
  const dl = lines.slice(); if (dl.length >= 4 && dl[dl.length - 2] === dl[dl.length - 4] && dl[dl.length - 1] === dl[dl.length - 3]) dl.splice(-2);
  if (o.brief) return { o: `CONNECTION ESTABLISHED\nProtocol version: TLSv1.3\nCiphersuite: TLS_AES_256_GCM_SHA384\nPeer certificate: ${PK.dn(leaf.subj)}\nHash used: SHA256\nSignature type: rsa_pss_rsae_sha256\n${code ? `Verification error: ${PK.vmsg(code)}` : "Verification: OK"}\nNegotiated TLS1.3 group: ${sv.group}\nDONE`, c: code && o.verify_return_error ? 1 : 0 };
  if (code && o.verify_return_error) return { o: `CONNECTED(00000003)\n${dl.slice(0, 3).join('\n')}`, e: `${ERRPFX}:error:0A000086:SSL routines:tls_post_process_server_certificate:certificate verify failed:../ssl/statem/statem_clnt.c:2124:\n---\nno peer certificate available\n---`, c: 1 };
  const ch = sv.chain.map((id, i) => { const c = L.certs[id]; const k = L.keys[c.key] || {}; return ` ${i} s:${PK.dn(c.subj)}\n   i:${PK.dn(c.iss)}\n   a:PKEY: ${k.alg === 'EC' ? 'EC, (' + k.curve + ')' : k.alg === 'RSA' ? 'RSA' : k.alg}, ${k.bits} (bit); sigalg: ${c.sig.alg}\n   v:NotBefore: ${gmt(c.nb)}; NotAfter: ${gmt(c.na)}${o.showcerts ? '\n' + PK.pemOf(L, 'cert', id).trimEnd() : ''}`; }).join('\n');
  const verifyLine = code ? `Verification error: ${PK.vmsg(code)}` : `Verification: OK${hostName ? `\nVerified peername: ${hostName}` : ''}`;
  const k0 = L.keys[leaf.key] || { bits: 2048 };
  const out = `CONNECTED(00000003)\n${dl.join('\n')}\n---\nCertificate chain\n${ch}\n---\nServer certificate\n${o.showcerts ? '' : PK.pemOf(L, 'cert', sv.chain[0])}subject=${PK.dn(leaf.subj)}\nissuer=${PK.dn(leaf.iss)}\n---\nNo client certificate CA names sent\nPeer signing digest: SHA256\nPeer signature type: rsa_pss_rsae_sha256\nNegotiated TLS1.3 group: ${sv.group}\n---\nSSL handshake has read ${1400 + sv.chain.length * 1450} bytes and written ${sv.group.includes('MLKEM') ? 1600 : 400} bytes\n${verifyLine}\n---\nNew, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384\nProtocol: TLSv1.3\nServer public key is ${k0.bits} bit\nThis TLS version forbids renegotiation.\nCompression: NONE\nExpansion: NONE\nNo ALPN negotiated\nEarly data was not sent\nVerify return code: ${code} (${code ? PK.vmsg(code) : 'ok'})\n---\nDONE`;
  return { o: out.replace(/\nServer certificate\nsubject/, '\nServer certificate\nsubject'), c: 0 };
};
// --- crl
OS.crl = (x, a) => {
  const o = opts(a, { in: 1, inform: 1, out: 1, outform: 1, noout: 0, text: 0, nextupdate: 0, lastupdate: 0, issuer: 0, hash: 0, CAfile: 1, crlnumber: 0, verify: 0 }, 'crl');
  if (!o.in) throw new OErr('crl: [Simulation] précise le fichier : -in fichier.crl');
  const id = loadCrl(x, o.in); const r = x.L.crls[id]; const out = [];
  if (o.verify || o.CAfile) { const cas = o.CAfile ? loadCerts(x, o.CAfile) : []; const ok2 = cas.some(c => x.L.certs[c].key === r.by); out.push(ok2 ? 'verify OK' : 'verify failure'); }
  for (const raw of a) { const k = raw.replace(/^-+/, ''); if (k === 'issuer') out.push('issuer=' + PK.dn(r.iss)); else if (k === 'lastupdate') out.push('lastUpdate=' + gmt(r.tu)); else if (k === 'nextupdate') out.push('nextUpdate=' + gmt(r.nu)); else if (k === 'crlnumber') out.push('crlNumber=0x' + r.num.toString(16).toUpperCase()); else if (k === 'text') { out.push(crlText(x.L, id)); PK.ev(x.L, 'crl-text', { crl: id }); } }
  if (o.out) { const form = String(o.outform || 'PEM').toUpperCase(); writeOut(x, o.out, form === 'DER' ? { der: 'crl', id } : PK.pemOf(x.L, 'crl', id), 'crl'); PK.ev(x.L, 'crl-out', { crl: id, form }); }
  else if (!o.noout && !o.text) out.push(String(o.outform || '').toUpperCase() === 'DER' ? GARB : PK.pemOf(x.L, 'crl', id).trimEnd());
  return ok(out.join('\n'));
};
// --- pkcs12
OS.pkcs12 = (x, a) => {
  const o = opts(a, { export: 0, in: 1, inkey: 1, certfile: 1, out: 1, name: 1, passout: 1, passin: 1, info: 0, noout: 0, nodes: 0, noenc: 0, legacy: 0, nokeys: 0, nocerts: 0, clcerts: 0, cacerts: 0, chain: 0, CAfile: 1, aes256: 0 }, 'pkcs12');
  if (o.export) {
    if (!o.in) throw new OErr('pkcs12: [Simulation] -export attend -in certificat.pem -inkey cle.key');
    const r = loadObjs(x, o.in, 'certificates'); const certs = r.objs.filter(z => z.t === 'cert').map(z => z.id); if (!certs.length) throw new OErr(`Could not find certificate from ${o.in}`);
    const chain = certs.slice(1).concat(o.certfile ? loadCerts(x, o.certfile) : []);
    const keyFile = o.inkey || o.in;
    return loadKey(x, keyFile, o.passin, kid => {
      const leaf = certs.find(c => x.L.certs[c].key === kid);
      if (!leaf) return { e: `No certificate matches private key\n${ERRPFX}:error:05800074:x509 certificate routines:X509_check_private_key:key values mismatch`, c: 1 };
      return newPass(o.passout, pass => { const content = { p12: true, cert: leaf, key: kid, chain: [...new Set(chain.filter(c => c !== leaf))], pass, name: o.name || '' }; if (!o.out) return { e: 'Warning: Output is binary : utilise -out fichier.pfx', c: 1 }; const p = writeOut(x, o.out, content, 'pkcs12'); PK.ev(x.L, 'p12', { path: p, cert: leaf, chain: content.chain }); return ok(''); }, 'Export Password').valueOf();
    }, true);
  }
  if (!o.in) throw new OErr('pkcs12: [Simulation] -in fichier.pfx');
  const f = PK.fsRead(x.L, x.h, abs(x.S, o.in)); if (f == null) throw ferr('PKCS12', o.in);
  if (!f || !f.p12) return { e: `Could not read PKCS12 file from ${o.in}\nUnable to load PKCS12 structure`, c: 1 };
  const chk = v => {
    if (v !== f.pass) return { e: `Mac verify error: invalid password?`, c: 1 };
    if (o.info) return ok(`MAC: sha256, Iteration 2048\nMAC length: 32, salt length: 8\nPKCS7 Encrypted data: PBES2, PBKDF2, AES-256-CBC, Iteration 2048, PRF hmacWithSHA256\nCertificate bag${(f.chain || []).map(() => '\nCertificate bag').join('')}\nPKCS7 Data\nShrouded Keybag: PBES2, PBKDF2, AES-256-CBC, Iteration 2048, PRF hmacWithSHA256`);
    const certsPem = (o.nocerts ? [] : [f.cert].concat(o.clcerts ? [] : f.chain || [])).map(id => `Bag Attributes\n    localKeyID: ${colon(hexOf('lk|' + f.cert, 20), true)}\nsubject=${PK.dn(x.L.certs[id].subj)}\nissuer=${PK.dn(x.L.certs[id].iss)}\n${PK.pemOf(x.L, 'cert', id)}`).join('');
    const mk = kp => { const body = certsPem + (o.nokeys ? '' : `Bag Attributes\n    localKeyID: ${colon(hexOf('lk|' + f.cert, 20), true)}\nKey Attributes: <No Attributes>\n${keyPem(x, f.key, kp)}`); if (o.out) { writeOut(x, o.out, body, 'pkcs12'); return ok(''); } return ok(body.trimEnd()); };
    if (o.nokeys || o.nodes || o.noenc) return mk(null);
    return newPass(o.passout, mk);
  };
  const pi = passOf(o.passin); return pi != null ? chk(pi) : need('Enter Import Password:', chk, { secret: true });
};
// --- ocsp (client)
OS.ocsp = (x, a) => {
  const o = opts(a, { issuer: 1, cert: 'm', url: 1, CAfile: 1, resp_text: 0, text: 0, noverify: 0, serial: 1, no_nonce: 0, header: 1 }, 'ocsp');
  if (!o.issuer || !o.cert || !o.url) throw new OErr('ocsp: [Simulation] usage : openssl ocsp -issuer emettrice.pem -cert certificat.pem -url http://…');
  const is = loadCert(x, o.issuer); const certs = o.cert.map(f => [f, loadCert(x, f)]);
  const host = (/^https?:\/\/([^/:]+)/.exec(o.url) || [])[1];
  if (!PK.SITES[host]) return { e: `Error creating connect BIO\n${ERRPFX}:error:10080002:BIO routines:BIO_lookup_ex:system lib:../crypto/bio/bio_addr.c:738:Name or service not known`, c: 1 };
  if (host !== 'ocsp.sectigo.com') return { e: `Error querying OCSP responder\n${ERRPFX}:error:1E800076:HTTP routines:OSSL_HTTP_REQ_CTX_nbio:unexpected content type:../crypto/http/http_client.c:1033:expected=application/ocsp-response, actual=text/html\n${ERRPFX}:error:1E800067:HTTP routines:OSSL_HTTP_REQ_CTX_exchange:error receiving:../crypto/http/http_client.c:1123:server=${o.url}\n[Simulation] Aucun répondeur OCSP à cette adresse : la PKI d'Aurora publie des CRL, pas d'OCSP.`, c: 1 };
  const out = ['Response verify OK'];
  for (const [f, id] of certs) { const c = x.L.certs[id]; const ok2 = PK.dnKey(c.iss) === PK.dnKey(x.L.certs[is].subj); out.push(`${f}: ${ok2 ? 'good' : 'unknown'}\n\tThis Update: ${gmt(x.L.now - 3 * 3600000)}\n\tNext Update: ${gmt(x.L.now + 4 * D)}`); }
  PK.ev(x.L, 'ocsp', { url: o.url });
  return ok(out.join('\n'));
};

const MAN = {
  x509: 'openssl x509 — afficher, convertir et signer des certificats\n  -in f -noout -text            tout le contenu\n  -subject -issuer -serial -dates -enddate\n  -fingerprint -sha256         empreinte\n  -ext subjectAltName,keyUsage  extensions choisies\n  -checkend N                  expire dans moins de N secondes ? (code retour 1 si oui)\n  -inform DER -outform PEM     conversion\n  -req -in d.csr -CA ca.pem -CAkey ca.key -days N -extfile f -extensions s   signer une demande',
  req: 'openssl req — demandes de certificat (CSR) et certificats autosignés\n  -new -key k -subj "/C=FR/O=Aurora/CN=nom" -addext "subjectAltName=DNS:nom" -out d.csr\n  -new -newkey rsa:2048 -noenc -keyout k -subj … -out d.csr\n  -x509 -new -key k -days N -subj … -addext … -out c.pem   (autosigné)\n  -config f.cnf -extensions section\n  -in d.csr -noout -text        lire une demande',
  ca: 'openssl ca — autorité avec base (index.txt, serial, crlnumber)\n  -config f.cnf -extensions server_cert -in d.csr -out c.pem [-days N] [-notext] [-batch]\n  -config f.cnf -revoke c.pem -crl_reason keyCompromise|superseded|cessationOfOperation…\n  -config f.cnf -gencrl -out crl/x.crl.pem [-crldays N]',
  verify: 'openssl verify — vérifier une chaîne\n  -CAfile racine.pem -untrusted intermediaires.pem certificat.pem\n  -purpose sslserver|sslclient  -verify_hostname nom  -show_chain\n  -crl_check | -crl_check_all  -CRLfile liste.crl',
  s_client: 'openssl s_client — client TLS de diagnostic\n  -connect hôte:443 [-servername hôte] [-showcerts] [-CAfile racine.pem] [-verify_hostname hôte] [-brief]\n  Astuce : ajoute « </dev/null » pour fermer la connexion aussitôt.',
  genpkey: 'openssl genpkey — générer une clé privée\n  -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out k.key [-aes256]\n  -algorithm EC -pkeyopt ec_paramgen_curve:P-384 -out k.key\n  -algorithm ML-DSA-65 -out pq.key   (post-quantique, OpenSSL 3.5+)',
  pkcs12: 'openssl pkcs12 — paquets .pfx / .p12 (clé + certificat + chaîne)\n  -export -in c.pem -inkey k.key -certfile chaine.pem -out x.pfx [-name nom]\n  -in x.pfx -info -noout',
  crl: 'openssl crl — listes de révocation\n  -in x.crl -noout -text  |  -nextupdate  |  -inform DER\n  -in x.crl.pem -outform DER -out x.crl',
  ocsp: 'openssl ocsp — interroger un répondeur OCSP\n  -issuer emettrice.pem -cert c.pem -url http://ocsp…',
};

// ===================================================================== exécution d'une ligne
function runArgv(x, argv) {
  const [cmd, ...a] = argv;
  if (cmd === 'openssl') {
    const sub = a[0]; if (!sub) return ok('[Simulation] openssl attend une sous-commande : « openssl help » pour la liste.');
    const f = OS[sub.replace(/^-/, '')]; if (!f) return fail(`Invalid command '${sub}'; type "help" for a list.`);
    try { const r = f(x, a.slice(1)); return r; } catch (e) { if (e instanceof OErr) return fail(e.message); if (e instanceof Error && /Unknown|requires|expected|invalid|unsupported|introuvable|attend|subject name|empty subject/i.test(e.message)) return fail(`${sub}: ${e.message}`); console.error(e); return fail(`${sub}: erreur interne du simulateur (${e.message})`); }
  }
  const f = CMDS[cmd]; if (!f) return fail(`${cmd} : commande introuvable`, 127);
  try { return f(x, a); } catch (e) { if (e instanceof OErr) return fail(e.message); console.error(e); return fail(`${cmd}: erreur interne du simulateur (${e.message})`); }
}
// exécute un pipeline (sans suspension), applique les redirections
function runPipe(x, pipe) {
  let stdin = null, res = { c: 0 }; let errAll = '';
  for (let i = 0; i < pipe.length; i++) {
    const cmd = pipe[i]; let toFile = null, append = false, dropErr = false, mergeErr = false;
    for (const r of cmd.redir) {
      if (r.op === '<') { if (r.target === '/dev/null') stdin = ''; else { const t = readText(x.L, x.h, abs(x.S, r.target)); if (t == null) return { e: `bash: ${r.target}: Aucun fichier ou dossier de ce type`, c: 1 }; stdin = t; } }
      else if (r.op === '>' || r.op === '>>') { toFile = r.target; append = r.op === '>>'; }
      else if (r.op === '2>' || r.op === '2>>') { if (r.target === '/dev/null') dropErr = true; }
      else if (r.op === '2>&1') mergeErr = true;
      else if (r.op === '<<') { stdin = cmd.heredoc || ''; }
    }
    const xx = Object.assign({}, x, { stdin });
    res = runArgv(xx, cmd.argv);
    if (res && res.need) return res;
    let o = res.raw !== undefined ? res.raw : (res.o == null ? '' : res.o + (res.o !== '' && res.nl !== false ? '\n' : ''));
    if (res.raw === undefined && res.nl === false) o = res.o || '';
    let e = dropErr ? '' : (res.e || '');
    if (mergeErr && e) { o = o + e + '\n'; e = ''; }
    if (toFile) { if (toFile === '/dev/null') o = ''; else { const p = abs(x.S, toFile); if (!PK.isDir(x.L, x.h, PK.dirOf(p))) return { e: `bash: ${toFile}: Aucun fichier ou dossier de ce type`, c: 1 }; const prev = append ? (readText(x.L, x.h, p) || '') : ''; PK.fsWrite(x.L, x.h, p, prev + o); PK.ev(x.L, 'write', { host: x.h, path: p }); o = ''; } }
    if (e) errAll += (errAll ? '\n' : '') + e.replace(/\n$/, '');
    stdin = o; res = Object.assign({}, res, { out: o });
    if (i === pipe.length - 1) return { o: o.replace(/\n$/, ''), e: errAll, c: res.c || 0, clear: res.clear };
  }
  return { c: 0 };
}
// exécute des groupes (&&, ||, ;) avec suspension possible (invite)
function runGroups(x, groups, acc, prev) {
  let last = prev || { c: 0 };
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if ((i > 0 || prev) && ((g.sep === '&&' && last.c !== 0) || (g.sep === '||' && last.c === 0))) continue;
    const r = runPipe(x, g.pipe);
    if (r && r.need) return { need: r.need, after: groups.slice(i + 1), acc };
    acc.push(...[r.o, r.e].filter(s => s !== undefined && s !== ''));
    if (r.clear) acc.clear = true;
    last = r;
  }
  return { done: true, acc, c: last.c };
}
// commande ssh « non interactive »
function runLineIn(x, line) { let groups; try { groups = parse(lex(line)); } catch (e) { return fail('bash: erreur de syntaxe'); } const r = runGroups(x, groups, []); if (r.need) return { o: (r.acc || []).join('\n'), e: '[Simulation] Les invites interactives ne passent pas par « ssh hôte commande » : connecte-toi d\'abord (ssh ' + x.h + ').', c: 1 }; return { o: r.acc.join('\n'), c: r.c }; }

function suspend(S, r) {
  S.pending = { k: r.need.k, after: r.after, prompt: r.need.prompt, secret: r.need.secret };
  const out = (r.acc || []).concat(r.need.out ? [r.need.out] : []).join('\n');
  return { out, ask: r.need.prompt, secret: r.need.secret };
}
function exec(S, line) {
  const L = S.L; const x = { S, L, get h() { return S.host; } };
  // invite en cours
  if (S.pending) {
    const p = S.pending; S.pending = null;
    if (p.kind === 'heredoc') {
      if (line.trim() === p.tag) { const g = p.groups; g[0].pipe[g[0].pipe.length - 1].heredoc = p.lines.join('\n') + '\n'; const r = runGroups(x, g, []); if (r.need) return suspend(S, r); return { out: r.acc.join('\n'), clear: r.acc.clear }; }
      p.lines.push(line); S.pending = p; return { out: '', ask: '> ' };
    }
    let r; try { r = p.k(line); } catch (e) { r = e instanceof OErr ? fail(e.message) : (console.error(e), fail('erreur interne du simulateur')); }
    if (r && r.need) { S.pending = { k: r.need.k, after: p.after, prompt: r.need.prompt, secret: r.need.secret }; return { out: r.need.out || '', ask: r.need.prompt, secret: r.need.secret }; }
    const acc = [r.o, r.e].filter(s => s !== undefined && s !== '');
    const rest = p.after && p.after.length ? runGroups(x, p.after, acc, { c: r.c || 0 }) : { acc };
    if (rest.need) return suspend(S, rest);
    return { out: rest.acc.join('\n') };
  }
  const t = String(line).trim(); if (!t) return { out: '' };
  S.hist.push(t); if (S.hist.length > 300) S.hist.shift();
  if (t.startsWith('#')) return { out: '' };
  if (S.remote) return remoteExec(S, t);
  let groups; try { groups = parse(lex(t)); } catch (e) { return { out: /unterminated/.test(e.message) ? 'bash: erreur de syntaxe : guillemet non fermé' : `bash: erreur de syntaxe près du symbole inattendu « ${e.message} »` }; }
  // heredoc : la dernière commande du premier groupe porte « << FIN »
  const hd = groups.length && groups[0].pipe.map(c => c.redir.find(r => r.op === '<<')).find(Boolean);
  if (hd) { S.pending = { kind: 'heredoc', tag: hd.target, lines: [], groups }; return { out: '', ask: '> ' }; }
  const r = runGroups(x, groups, []);
  if (r.need) return suspend(S, r);
  return { out: r.acc.join('\n'), clear: !!r.acc.clear };
}

// ===================================================================== shells distants : CLI PAN-OS (fw01) et PowerShell (Windows, OpenSSH)
// Les serveurs et postes Windows ont le serveur OpenSSH activé par GPO, avec PowerShell comme shell par défaut.
const WINH = {
  'srv-nps01': { t: 'nps', name: 'SRV-NPS01', os: 'Windows Server 2025 Datacenter' }, 'nps': { t: 'nps', name: 'SRV-NPS01', os: 'Windows Server 2025 Datacenter' },
  'pc-ql-0042': { t: 'PC-QL-0042' }, 'pc-kh-0007': { t: 'PC-KH-0007' }, 'pc-tg-0219': { t: 'PC-TG-0219' }, 'pc-pilote-07': { t: 'PC-PILOTE-07' },
};
const PS_HOME = 'C:\\Users\\quentin.lemaire';
function remoteOpen(x, host, raw, rest) {
  const L = x.L, S = x.S;
  if (x.h !== 'adm-ql01') return fail(`ssh: Could not resolve hostname ${raw}: Temporary failure in name resolution\n[Simulation] Les sessions vers fw01 et les machines Windows partent de ton poste adm-ql01 (exit d'abord).`, 255);
  if (host === 'fw01') {
    if (rest.length) return fail('Invalid syntax.\n[Simulation] PAN-OS n\'exécute pas de commande passée en argument : « ssh admin@fw01 » puis tape la commande.', 1);
    S.stack.push({ host: x.h, cwd: S.cwd }); S.remote = { os: 'panos', name: 'fw01' }; PK.ev(L, 'ssh', { host: 'fw01' });
    return ok(`Last login: ${fr(L.now - 26 * 3600000)} from 10.10.2.15\n\nNumber of failed attempts since last successful login: 0\n\n[Simulation] CLI PAN-OS de fw01 (mode opérationnel). « ? » liste les commandes utiles, « exit » pour revenir.`);
  }
  const w = WINH[host.toLowerCase()];
  const dev = w.t === 'nps' ? null : L.devices[w.t];
  if (dev && dev.stolen) return fail(`ssh: connect to host ${raw.replace(/^.*@/, '').toLowerCase()} port 22: Connection timed out`, 255);
  if (dev && !dev.ad) return fail(`ssh: Could not resolve hostname ${raw.replace(/^.*@/, '').toLowerCase()}: Name or service not known\n[Simulation] ${w.t} est joint à Entra ID seul : il n'est ni dans le DNS de l'AD ni joignable en SSH. On le gère par Intune.`, 255);
  if (rest.length) return fail('[Simulation] Ouvre la session (ssh ' + host + ') puis tape les commandes PowerShell.', 1);
  S.stack.push({ host: x.h, cwd: S.cwd }); S.remote = { os: 'ps', t: w.t, name: w.name || w.t, cwd: PS_HOME }; PK.ev(L, 'ssh', { host: w.t });
  return ok(`Windows PowerShell\nCopyright (C) Microsoft Corporation. Tous droits réservés.\n\nInstallez la dernière version de PowerShell pour de nouvelles fonctionnalités et améliorations ! https://aka.ms/PSWindows\n`);
}
function remoteClose(S) { const p = S.stack.pop(); const from = S.remote.name; S.remote = null; if (p) { S.host = p.host; S.cwd = p.cwd; } return { out: `Connection to ${from.toLowerCase()} closed.` }; }
const toks = line => { const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m; while ((m = re.exec(line))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]); return out; };

// --- PAN-OS (mode opérationnel)
function panosExec(S, line) {
  const L = S.L, t = toks(line), w = t.join(' ');
  if (w === 'exit' || w === 'quit') return remoteClose(S);
  if (w === '?') return { out: '  exit           Exit this session\n  scp            Use scp to import/export files\n  show           Show operational information\n  [Simulation] Dans ce cours : show system info, scp export certificate …' };
  if (w === 'show system info') return { out: `\nhostname: fw01\nip-address: 10.99.0.1\nnetmask: 255.255.255.0\ndefault-gateway: 10.99.0.254\nmac-address: 00:86:9c:4e:21:0a\ntime: ${gmt(L.now)}\nuptime: 41 days, 3:12:55\nfamily: 400\nmodel: PA-440\nserial: 0210012345${(hash('fw') % 90 + 10)}\nsw-version: 11.2.4-h4\nglobal-protect-client-package-version: 6.3.2\napp-version: 8945-9312\nav-version: 0\nthreat-version: 0\nurl-filtering-version: 20261207.20113\nmulti-vsys: off\noperational-mode: normal\ndevice-certificate-status: Valid` };
  if (t[0] === 'scp' && t[1] === 'export' && t[2] === 'certificate') {
    const kv = {}; for (let i = 3; i < t.length; i += 2) { if (t[i + 1] === undefined) return { out: `Invalid syntax.` }; kv[t[i]] = t[i + 1]; }
    const bad = Object.keys(kv).find(k => !['certificate-name', 'format', 'include-key', 'passphrase', 'to', 'remote-port', 'source-ip'].includes(k)); if (bad) return { out: `\n  ${bad} unexpected here\nInvalid syntax.` };
    if (!kv['certificate-name'] || !kv.format || !kv.to) return { out: 'Invalid syntax.\n[Simulation] Il manque certificate-name, format ou to.' };
    const fmt = kv.format; if (!['pem', 'der', 'pkcs12'].includes(fmt)) return { out: `\n  ${fmt} is an invalid value for format (pem, der, pkcs12)\nInvalid syntax.` };
    const withKey = kv['include-key'] === 'yes';
    const m = /^([\w.-]+)@([\w.-]+):(.*)$/.exec(kv.to); if (!m) return { out: 'Invalid syntax.\n[Simulation] « to » attend utilisateur@hôte:chemin, par exemple quentin@10.10.2.15:/home/quentin/Téléchargements/' };
    const dh = m[2].replace(/\.aurora\.local$/, ''); if (dh !== 'adm-ql01' && dh !== PK.HOSTS['adm-ql01'].ip) return { out: `ssh: connect to host ${m[2]} port 22: Connection timed out\nlost connection` };
    const e = L.fw.cand.certs.find(c => c.name === kv['certificate-name']); if (!e) return { out: `Server error : Export failed. Certificate ${kv['certificate-name']} not found.` };
    if ((withKey || fmt === 'pkcs12') && !kv.passphrase) return { out: 'Server error : Export failed. Passphrase is required when exporting the private key.' };
    if (fmt === 'pkcs12' && !withKey) return { out: 'Server error : Export failed. include-key yes is required for format pkcs12.' };
    let dest = (m[3] || HOME).replace(/^~(?=\/|$)/, HOME); if (!dest.startsWith('/')) dest = HOME + '/' + dest; dest = PK.norm(dest);
    const fname = `cert_${e.name}.${fmt === 'pkcs12' ? 'p12' : fmt === 'der' ? 'der' : 'crt'}`;
    if (PK.isDir(L, 'adm-ql01', dest)) dest = dest + '/' + fname; else if (!PK.isDir(L, 'adm-ql01', PK.dirOf(dest))) return { out: `scp: ${dest}: No such file or directory\nServer error : scp export failed` };
    const ask = `${m[1]}@${m[2]}'s password: `;
    return { need: { prompt: ask, secret: true, k: pw => {
      if (!pw) return fail('Permission denied, please try again.\nServer error : scp export failed');
      const r = PK.fwExport(L, e.name, fmt, withKey, kv.passphrase, dest); if (r.err) return fail('Server error : Export failed. ' + r.err);
      const f = PK.fsRead(L, 'adm-ql01', dest); return ok(`${dest.split('/').pop().padEnd(40)} 100% ${String(fsize(f)).padStart(5)}   ${(fsize(f) / 900).toFixed(1)}KB/s   00:00`);
    } } };
  }
  if (t[0] === 'configure') return { out: '[Simulation] Le mode configuration de fw01 n\'est pas simulé dans ce cours : utilise l\'interface web (onglet fw01) pour importer, affecter et commiter.' };
  return { out: `Unknown command: ${t[0]}\nInvalid syntax.` };
}

// --- PowerShell sur Windows (NPS, postes)
const thumb = id => fp(id, 'sha1').replace(/:/g, '');
const winDate = t => { const d = new Date(PK.util.paris(t)); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const winDn = c => PK.dnWin(c.subj);
const psErr = (cmd, line) => ({ out: `${cmd} : Le terme «${cmd}» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l'orthographe du nom, ou si un chemin d'accès existe, vérifiez que le chemin d'accès est correct et réessayez.\nAu caractère Ligne:1 : 1\n+ ${line}\n+ ${'~'.repeat(cmd.length)}\n    + CategoryInfo          : ObjectNotFound: (${cmd}:String) [], CommandNotFoundException\n    + FullyQualifiedErrorId : CommandNotFoundException` });
// magasins : LocalMachine\My, \Root, \CA ; CurrentUser\My
const psStore = (L, r, loc, name) => {
  const S2 = PK.winStore(L, r.t); name = name.toLowerCase();
  if (name === 'my') return loc === 'user' ? (S2.umy || []).map(x => x.c) : S2.my.map(x => x.c);
  if (name === 'root') return S2.root.slice(); if (name === 'ca') return S2.ca.slice(); return null;
};
// le voleur, garé devant le siège, retente sa connexion en boucle : chaque lecture du journal NPS montre sa dernière tentative
const thiefRetry = L => { for (const d of Object.values(L.devices)) if (d.stolen && d.wifi) PK.testWifi(L, d.name); };
const EVMSG = { 6272: 'Le serveur NPS a accordé l\'accès à un utilisateur.', 6273: 'Le serveur NPS a refusé l\'accès à un utilisateur.' };
const evFull = e => `TimeCreated : ${winDate(e.t)}\nProviderName : Microsoft-Windows-Security-Auditing\nId : ${e.evid}\nMessage : ${EVMSG[e.evid]}\n\n          Utilisateur :\n          \tID de sécurité :\t\t\t${/^host\//.test(e.user) ? 'NULL SID' : 'AURORA\\' + String(e.user).replace(/^AURORA\\/, '').split('@')[0]}\n          \tNom du compte :\t\t\t${e.user}\n          Client NAS :\n          \tNom du NAS :\t\t\t\t${e.nas}\n          \tAdresse IPv4 du NAS :\t\t${e.nasIp}\n          Détails de l'authentification :\n          \tNom de la stratégie de demande de connexion :\t${e.crp}\n          \tNom de la stratégie réseau :\t\t${e.np}\n          \tType d'authentification :\t\tEAP\n          \tType EAP :\t\t\t${e.eapType}\n          \tCode de raison :\t\t\t${e.code}\n          \tRaison :\t\t\t\t${e.code ? e.reason : 'L\'opération a réussi.'}`;
function psExec(S, line) {
  const L = S.L, r = S.remote; const segs = line.split('|').map(s => s.trim()); const t = toks(segs[0]); const cmd = t[0] || ''; const lc = cmd.toLowerCase();
  const fl = segs.slice(1).some(s => /^(format-list|fl)\b/i.test(s));
  const dev = r.t === 'nps' ? null : L.devices[r.t];
  if (lc === 'exit') return remoteClose(S);
  if (lc === 'hostname') return { out: r.name };
  if (lc === 'whoami') return { out: 'aurora\\quentin.lemaire' };
  if (lc === 'pwd' || lc === 'get-location') return { out: `\nPath\n----\n${r.cwd}\n` };
  if (lc === 'cls' || lc === 'clear' || lc === 'clear-host') return { out: '', clear: true };
  if (lc === 'certutil' || lc === 'certutil.exe') {
    const a = t.slice(1); const op = (a[0] || '').toLowerCase();
    if (op === '-urlcache') {
      const what = (a[1] || '*').toLowerCase(), del = (a[2] || '').toLowerCase() === 'delete' || (a[1] || '').toLowerCase() === 'delete';
      const cache = r.t === 'nps' ? L.nps.cache : {}; const urls = Object.keys(cache).filter(u => what === '*' || what === 'crl' || what === 'delete' || u.toLowerCase() === what);
      const lines = urls.map(u => { const c = L.crls[cache[u]]; return `  ${u}\n    ${c ? `CRL n° ${c.num}, émise le ${winDate(c.tu)}, prochaine mise à jour : ${winDate(c.nu)}` : ''}`; });
      if (del) { for (const u of urls) delete cache[u]; if (r.t === 'nps') PK.ev(L, 'nps-cache-clear', { n: urls.length }); }
      return { out: `WinHttp Cache entries: ${urls.length}\n\n${lines.join('\n\n')}${urls.length ? '\n\n' : ''}${del && urls.length ? `${urls.length} entrée(s) supprimée(s).\n` : ''}CertUtil: -URLCache La commande s'est terminée correctement.` };
    }
    if (op === '-setreg' && /^chain\\chaincacheresyncfiletime$/i.test(a[1] || '') && (a[2] || '').toLowerCase() === '@now') {
      if (r.t === 'nps') { L.nps.cache = {}; PK.ev(L, 'nps-cache-clear', { n: -1 }); }
      return { out: `SOFTWARE\\Microsoft\\Cryptography\\OID\\EncodingType 0\\CertDllCreateCertificateChainEngine\\Config:\n\nAncienne valeur :\n  ChainCacheResyncFiletime REG_BINARY = (non défini)\n\nNouvelle valeur :\n  ChainCacheResyncFiletime REG_BINARY = ${winDate(L.now)}\nCertUtil: -setreg La commande s'est terminée correctement.\nLe service CertSvc devra peut-être être redémarré pour que les modifications prennent effet.` };
    }
    if (op === '-store') {
      const user = (a[1] || '').toLowerCase() === '-user'; const name = (user ? a[2] : a[1]) || 'My';
      const ids = psStore(L, r, user ? 'user' : 'machine', name); if (!ids) return { out: `CertUtil: -store La commande a échoué : 0x80070002 (WIN32: 2 ERROR_FILE_NOT_FOUND)\nCertUtil: Le fichier spécifié est introuvable.` };
      const blocks = ids.map((id, i) => { const c = L.certs[id]; return `================ Certificat ${i} ================\nNuméro de série : ${c.serial}\nÉmetteur: ${PK.dnWin(c.iss)}\n NotBefore: ${winDate(c.nb)}\n NotAfter: ${winDate(c.na)}\nObjet: ${winDn(c)}\n${PK.isCA(c) ? 'Autorité de certification : Oui' : 'Certificat non racine'}\nHachage de cert(sha1): ${thumb(id).toLowerCase()}`; });
      return { out: `${name}\n${blocks.join('\n')}\nCertUtil: -store La commande s'est terminée correctement.` };
    }
    return { out: `CertUtil: Verbe inconnu : ${a[0] || ''}\n\nCertUtil -? -- Affiche la liste des verbes\n[Simulation] Verbes simulés : -urlcache [crl|*] [delete], -setreg chain\\ChainCacheResyncFiletime @now, -store [-user] My|Root|CA.` };
  }
  if (lc === 'get-childitem' || lc === 'dir' || lc === 'ls' || lc === 'gci') {
    const m = /^cert:\\(localmachine|currentuser)\\(my|root|ca)$/i.exec(t[1] || '');
    if (!m) return { out: `[Simulation] Seul le fournisseur de certificats est simulé : Get-ChildItem Cert:\\LocalMachine\\My (ou Root, CA), Cert:\\CurrentUser\\My.` };
    const ids = psStore(L, r, m[1].toLowerCase() === 'currentuser' ? 'user' : 'machine', m[2]);
    if (fl) return { out: ids.map(id => { const c = L.certs[id]; return `Subject      : ${winDn(c)}\nIssuer       : ${PK.dnWin(c.iss)}\nThumbprint   : ${thumb(id)}\nFriendlyName : \nNotBefore    : ${winDate(c.nb)}\nNotAfter     : ${winDate(c.na)}\nExtensions   : {${[c.ext.bc && 'System.Security.Cryptography.Oid', c.ext.ku && 'System.Security.Cryptography.Oid', c.ext.eku && 'System.Security.Cryptography.Oid', c.ext.san && 'System.Security.Cryptography.Oid'].filter(Boolean).join(', ')}}\nEnhancedKeyUsageList : {${(c.ext.eku || []).map(e => `${PK.ekuFr(e)} (${PK.EKU[e] ? PK.EKU[e][0] : e})`).join(', ')}}`; }).join('\n\n') };
    return { out: `\n   PSParentPath: Microsoft.PowerShell.Security\\Certificate::${m[1]}\\${m[2]}\n\nThumbprint                                Subject\n----------                                -------\n${ids.map(id => `${thumb(id)}  ${winDn(L.certs[id])}`).join('\n')}\n` };
  }
  if (lc === 'get-winevent') {
    if (r.t !== 'nps') return { out: '[Simulation] Les événements 6272/6273 se lisent sur le serveur NPS (ssh srv-nps01).' };
    const ids = (/Id\s*=\s*([\d,\s]+)/i.exec(segs[0]) || [])[1]; const want = ids ? ids.split(',').map(s => +s.trim()).filter(Boolean) : [6272, 6273];
    if (!/LogName\s*=\s*'?Security'?/i.test(segs[0]) && !/-LogName\s+Security/i.test(segs[0])) return { out: 'Get-WinEvent : Aucun événement ne correspond aux critères de sélection spécifiés.\n[Simulation] Les événements NPS sont dans le journal Security : -FilterHashtable @{LogName=\'Security\'; Id=6273}' };
    const maxE = +((/-MaxEvents\s+(\d+)/i.exec(segs[0]) || [])[1] || 0) || 10;
    thiefRetry(L);
    const evs = L.nps.log.filter(e => want.includes(e.evid)).slice(-maxE).reverse();
    if (!evs.length) return { out: 'Get-WinEvent : Aucun événement ne correspond aux critères de sélection spécifiés.\nAu caractère Ligne:1 : 1\n    + CategoryInfo          : ObjectNotFound: (:) [Get-WinEvent], Exception\n    + FullyQualifiedErrorId : NoMatchingEventsFound,Microsoft.PowerShell.Commands.GetWinEventCommand' };
    for (const e of evs) PK.ev(L, 'nps-view', { code: e.code, id: e.id, dev: e.dev });
    if (fl) return { out: '\n' + evs.map(evFull).join('\n\n') + '\n' };
    return { out: `\n   ProviderName: Microsoft-Windows-Security-Auditing\n\nTimeCreated                      Id LevelDisplayName Message\n-----------                      -- ---------------- -------\n${evs.map(e => `${winDate(e.t).padEnd(28)} ${String(e.evid).padStart(6)} Information      ${EVMSG[e.evid].slice(0, 30)}...`).join('\n')}\n\n[Simulation] Ajoute « | Format-List » pour lire le compte et le code de raison.` };
  }
  if (lc === 'netsh') {
    const a = t.slice(1).map(s => s.toLowerCase());
    if (a[0] !== 'wlan') return { out: `La commande suivante est introuvable : ${t.slice(1).join(' ')}.` };
    if (!dev) return { out: 'Le service de configuration automatique WLAN (wlansvc) n\'est pas en cours d\'exécution.' };
    if (a[1] === 'connect') {
      const nm = (/name=("?)([^"]+)\1/i.exec(segs[0]) || [])[2]; if (!nm) return { out: 'Le paramètre name est obligatoire : netsh wlan connect name=<profil>' };
      if (!dev.wifi || nm.trim().toLowerCase() !== dev.wifi.ssid.toLowerCase()) return { out: `Aucun profil « ${nm.trim()} » n'est attribué à l'interface spécifiée.` };
      const res = PK.testWifi(L, dev.name); dev.wlan = { ok: res.ok, at: L.now, client: res.client };
      return { out: 'La demande de connexion a été effectuée correctement.' };
    }
    if (a[1] === 'show' && /^interfaces?$/.test(a[2] || '')) {
      const st = dev.wlan || { ok: false }; const conn = !!st.ok;
      return { out: `\nIl existe 1 interface sur le système :\n\n    Nom                    : Wi-Fi\n    Description            : Intel(R) Wi-Fi 7 BE200 320MHz\n    Adresse physique       : ${colon(hexOf('mac|' + dev.name, 6))}\n    Type d'interface       : Principal\n    État                   : ${conn ? 'connecté' : 'déconnecté'}${conn ? `\n    SSID                   : ${dev.wifi.ssid}\n    BSSID                  : ${colon(hexOf('bssid', 6))}\n    Type de réseau         : Infrastructure\n    Type de radio          : 802.11ax\n    Authentification       : WPA3-Entreprise\n    Chiffrement            : GCMP-256\n    Mode de connexion      : Profil\n    Canal                  : 36\n    Réception (Mbits/s)    : 1201\n    Transmission (Mbits/s) : 1201\n    Signal                 : 92%\n    Profil                 : ${dev.wifi.ssid}` : ''}\n\n    État du réseau hébergé  : Non disponible${!conn && st.client ? `\n\n[Simulation] Dernière tentative : ${st.client}` : ''}` };
    }
    if (a[1] === 'show' && a[2] === 'profiles') return { out: `\nProfils sur l'interface Wi-Fi :\n\nProfils de stratégie de groupe (lecture seule)\n---------------------------------\n${dev.wifi && /GPO/.test(dev.wifi.source) ? '    ' + dev.wifi.ssid : '    <Aucun>'}\n\nProfils utilisateurs\n-------------------\n${dev.wifi && !/GPO/.test(dev.wifi.source) ? '    Profil Tous les utilisateurs     : ' + dev.wifi.ssid : '    <Aucun>'}` };
    return { out: `La commande suivante est introuvable : ${t.slice(1).join(' ')}.\n[Simulation] Simulé : netsh wlan connect name=<profil>, netsh wlan show interfaces, netsh wlan show profiles.` };
  }
  if (!cmd) return { out: '' };
  return psErr(cmd, line);
}
function remoteExec(S, line) {
  const r = S.remote.os === 'panos' ? panosExec(S, line) : psExec(S, line);
  if (r.need) { S.pending = { k: r.need.k, after: null, prompt: r.need.prompt, secret: r.need.secret }; return { out: r.need.out || '', ask: r.need.prompt, secret: r.need.secret }; }
  return r;
}

// ===================================================================== complétion, aide, coloration
const CMDLIST = Object.keys(CMDS).concat(['openssl']).sort();
const OSUB = Object.keys(OS).sort();
function complete(S, line) {
  if (S.remote) return null;
  const m = /(\S*)$/.exec(line); const w = m[1]; const pre = line.slice(0, line.length - w.length); const toks = pre.trim().split(/\s+/).filter(Boolean);
  let pool;
  if (!toks.length || (toks.length === 1 && toks[0] === 'sudo')) pool = CMDLIST;
  else if (toks[toks.length - 1] === 'openssl' || (toks.length === 1 && toks[0] === 'openssl')) pool = OSUB;
  else if (/^(ssh|scp)$/.test(toks[0]) && !w.includes('/')) pool = HOSTS.concat(fileCands(S, w));
  else pool = fileCands(S, w);
  const c = pool.filter(x => x.startsWith(w) && x !== w);
  if (!c.length) return null;
  if (c.length === 1) return pre + c[0] + (c[0].endsWith('/') ? '' : ' ');
  let p = c[0]; for (const x of c) { let i = 0; while (i < p.length && i < x.length && p[i] === x[i]) i++; p = p.slice(0, i); }
  return p.length > w.length ? pre + p : null;
}
function fileCands(S, w) { const L = S.L; const di = w.lastIndexOf('/'); const dpart = di >= 0 ? w.slice(0, di + 1) : ''; const dir = abs(S, dpart || '.'); if (!PK.isDir(L, S.host, dir)) return []; return PK.ls(L, S.host, dir).map(([n, k]) => dpart + n + (k === 'd' ? '/' : '')); }
function help(S, line) { return 'Tape « help » pour la liste des commandes, « man openssl-x509 » (req, ca, verify, s_client, pkcs12, crl, ocsp, genpkey) pour un résumé.'; }
function classify(l) {
  if (/^(Unknown command:|Invalid syntax\.|Server error :|Permission denied|.* : Le terme «|Get-WinEvent : |CertUtil: -\w+ La commande a échoué)/.test(l)) return 'err';
  if (/(CertUtil: -\w+ La commande s'est terminée correctement|^La demande de connexion a été effectuée correctement|^\s+État\s+: connecté)/.test(l)) return 'okk';
  if (/^(error |error:|verify error:|Could not |Unable to |curl: \(|nginx: \[emerg\]|bash: |ssh: |scp: |sed: |grep: |ls: |cat: |cp: |mv: |rm: |mkdir: |Job for |Failed to |Invalid command|Mac verify error|No certificate matches|ERROR:|The \w+ field|CERTIFICATE WILL NOT|Verify failure|bad password|Error |.*verification failed$|[0-9A-F]{16}:error:|\S+: Unknown option|.*Verify return code: [1-9]|Verification error:|Certificate will expire)/.test(l)) return /Certificate will expire/.test(l) ? 'chg' : 'err';
  if (/(: OK$|^Verify return code: 0 \(ok\)|^Verification: OK|test is successful|syntax is ok|^Certificate will not expire|^Database updated|^Signature ok|^Response verify OK|: good$|added, 0 removed; done|^Key is valid|Certificate request self-signature (verify )?ok)/i.test(l)) return 'okk';
  if (/^\[Simulation\]/.test(l)) return 'sys';
  if (/^(depth=|---$|Certificate chain|Server certificate|CONNECTED\()/.test(l)) return 'pb';
  if (/^-----(BEGIN|END) /.test(l)) return 'ps';
  return null;
}

// ===================================================================== adaptateur ENGINE
const api = {
  ev: (L, k, pred) => PK.hasEv(L, k, pred),
  seen: (L, re) => Object.keys(L.seen || {}).some(k => re.test(k)),
};
PK.api = api;
// prépare l'état d'une mission : missions précédentes réussies (setup + solve rejoués), puis setup de la mission
function createLab(spec) {
  const L = PK.base(); Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false });
  const labs = PK.LABS || G.LABS || []; const idx = spec ? labs.findIndex(l => l.id === spec.id) : -1;
  for (let i = 0; i < idx; i++) { const lb = labs[i]; if (lb.setup) lb.setup(L); if (lb.solve) lb.solve(L, api); }
  if (idx >= 0 && spec.setup) spec.setup(L);
  L.ev = []; L.seen = {}; L.ui = {}; L.clip = ''; L.R = {};
  return L;
}
// rejoue des lignes de terminal (pour les solve et les tests)
PK.script = (L, lines, host) => { const S = session(L, '_script'); if (host) S.host = host; const outs = []; for (const l of String(lines).split('\n')) { const r = exec(S, l); outs.push(r.out || ''); } delete L.R._script; return outs; };
function session(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, mode: 'exec', host: 'adm-ql01', cwd: HOME, stack: [], pending: null, hist: [], noHelpKey: true }; }
function prompt(S) { if (S.pending) return S.pending.kind === 'heredoc' ? '> ' : S.pending.prompt; if (S.remote) return S.remote.os === 'panos' ? 'admin@fw01> ' : `PS ${S.remote.cwd}> `; return `quentin@${S.host}:${short(S, S.cwd)}$ `; }
G.ENGINE = {
  createLab, api,
  session, exec: (S, line) => exec(S, line), prompt, help, complete, classify, noHelpKey: true,
  tabInfo: (L, name) => ({ ok: true, label: 'bash · OpenSSL 3.5' }),
  termBanner: 'Poste d\'administration adm-ql01 (Ubuntu 26.04 LTS, OpenSSL 3.5.10, simulé). Tab complète, ↑↓ historique, « help » liste les commandes. ssh vers srv-web01 et web-billetterie, admin@fw01 (CLI PAN-OS), srv-nps01 et les PC (PowerShell) ; partage IT sur /mnt/it.',
  consoles: L => { const want = (L.spec && L.spec.consoles) || ['fw', 'intune', 'lab', 'note']; const all = PK.consoleDefs ? PK.consoleDefs(L) : []; return all.filter(c => want.includes(c.id)); },
  snapshot: L => PK.snapshot(L),
  restore: (spec, json) => { const L = createLab(null); Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false }); PK.restoreInto(L, json); return L; },
};
PK.shell = { exec, session, lex, parse, complete, classify };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
