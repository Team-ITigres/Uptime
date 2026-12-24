/* Uptime · Le centre de services (BTS SIO SISR) — invite de commandes (cmd.exe d'un Windows 11 français) et adaptateur ENGINE.
   Une commande reçoit (S, a, c) : S la session { L, tok, cwd }, a les arguments sans guillemets, c = { raw, stdin }.
   Elle renvoie une chaîne (sortie normale) ou { out, err, tip, code, ask, secret, then } ; `tip` est l'aide en français du simulateur. */
(function (G) {
'use strict';
const WP = G.CSU.win, { low, has } = WP;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const bad = (err, tip, code = 1) => ({ err, tip: WP.TIPS[tip] || tip, code });
const SYNTAX = 'La syntaxe de la commande n\'est pas correcte.';
const DENIED = 'Accès refusé.';
const MSG = { denied: DENIED, notfound: 'Le fichier spécifié est introuvable.', nopath: 'Le chemin d\'accès spécifié est introuvable.', badname: 'La syntaxe du nom de fichier, de répertoire ou de volume est incorrecte.' };
const fsErr = r => bad(MSG[r.err] || MSG.notfound, r.err);
const isOpt = x => /^\/[a-z?]/i.test(x);
const split = a => ({ o: a.filter(isOpt).map(low), p: a.filter(x => !isOpt(x)) });
const P = (S, x) => WP.abs(S.cwd, x);
const count = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// ===================================================================== lecture d'une ligne
const env = S => { const L = S.L, h = WP.home(S.tok.u); return { userprofile: h, username: S.tok.u, computername: L.host, public: 'C:\\Users\\Public', programfiles: 'C:\\Program Files', programdata: 'C:\\ProgramData', systemroot: 'C:\\Windows', windir: 'C:\\Windows', systemdrive: 'C:', homedrive: 'C:', homepath: '\\Users\\' + S.tok.u, temp: 'C:\\Windows\\Temp', cd: S.cwd, date: WP.date(L.now), time: WP.time(L.now) + ':' + WP.secs(L.now) + ',00', errorlevel: String(S.code || 0), os: 'Windows_NT', ...S.vars }; };
const expand = (S, l) => { const e = env(S); return l.replace(/%([^%\s]+)%/g, (m, k) => has(e, low(k)) ? e[low(k)] : m); };
// Découpe en commandes séparées par &, &&, ||, | et isole les redirections, hors guillemets
function parse(line) {
  const seg = []; let cur = { raw: '', redir: [], op: '' }, q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { q = !q; cur.raw += c; continue; }
    if (!q && c === '^' && i + 1 < line.length) { cur.raw += line[++i]; continue; }
    if (!q && (c === '&' || c === '|')) { const two = line[i + 1] === c; if (two) i++; seg.push(cur); cur = { raw: '', redir: [], op: two ? c + c : c }; continue; }
    if (!q && c === '>') {
      const app = line[i + 1] === '>'; if (app) i++; let fd = 1; const m = /(^|\s)([12])$/.exec(cur.raw); if (m) { fd = +m[2]; cur.raw = cur.raw.slice(0, -1); }
      if (line[i + 1] === '&') { i += 2; cur.redir.push({ fd, to: '&' }); continue; }
      let t = '', qq = false; i++; while (line[i] === ' ') i++;
      for (; i < line.length; i++) { if (line[i] === '"') { qq = !qq; continue; } if (!qq && /[\s&|>]/.test(line[i])) { i--; break; } t += line[i]; }
      cur.redir.push({ fd, to: t, app }); continue;
    }
    cur.raw += c;
  }
  seg.push(cur); return seg;
}
const args = raw => { const out = []; let t = '', q = false, on = false; for (const c of raw) { if (c === '"') { q = !q; on = true; continue; } if (!q && /[\s;,]/.test(c) && c !== ',') { if (on) out.push(t); t = ''; on = false; continue; } t += c; on = true; } if (on) out.push(t); return out; };

function runSeg(S, s, stdin) {
  let raw = s.raw.trim().replace(/^@/, ''); if (!raw) return { out: '', code: S.code || 0 };
  if (/^[a-z]:$/i.test(raw)) { const d = low(raw); if (!S.L.fs[d]) return bad('Le lecteur spécifié est introuvable.', 'aucun disque ni clé USB ne porte cette lettre sur ce PC.'); S.dirs[low(S.cwd.slice(0, 2))] = S.cwd; S.cwd = S.dirs[d] || d.toUpperCase() + '\\'; return { out: '' }; }
  let m = /^(cd|chdir|md|mkdir|rd|rmdir|dir|echo|type|del|copy|move|ren)(?=[.\\/])(.*)$/i.exec(raw); if (m) raw = m[1] + ' ' + (low(m[1]) === 'echo' ? m[2].slice(1) : m[2]);
  const q = raw[0] === '"' ? /^"([^"]*)"\s*(.*)$/.exec(raw) : /^(\S+)\s*([\s\S]*)$/.exec(raw); if (!q) return bad(SYNTAX);
  const name = low(q[1]).replace(/\.exe$/, ''), rest = q[2]; const a = args(rest);
  if (has(ALIAS, name) || has(CMD, name)) { const k = ALIAS[name] || name; if (a.includes('/?') && HELP[k]) return HELP[k].slice(0, 2).join('\n\n'); return CMD[k](S, a, { raw: rest, stdin }); }
  const r = launch(S, q[1]); if (r) return r;
  if (KNOWN.has(name)) return { err: `[Simulation] « ${name} » existe dans Windows, mais ce cours ne s'en sert pas.`, code: 1 };
  return bad(`'${q[1]}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.`, 'Windows ne connaît pas ce mot. Vérifie l\'orthographe, ou tape help pour voir les commandes.', 9009);
}
const norm = r => typeof r === 'string' ? { out: r, code: 0 } : { out: '', code: r && r.err ? 1 : 0, ...r };
// Exécute les segments l'un après l'autre ; une question (ask) suspend la suite dans S.pend
function runAll(S, segs, i, buf, pipe) {
  for (; i < segs.length; i++) {
    const s = segs[i]; if (s.op === '&&' && S.code) continue; if (s.op === '||' && !S.code) continue;
    const r = norm(runSeg(S, s, s.op === '|' ? pipe : null));
    const done = finish(S, segs, i, buf, r); if (done.ask) return done; pipe = done.pipe;
  }
  return { out: buf.join('\n') };
}
function finish(S, segs, i, buf, r) {
  if (r.ask) { if (r.out) buf.push(r.out); S.pend = { segs, i, then: r.then }; return { out: buf.join('\n'), ask: r.ask, secret: !!r.secret }; }
  S.code = r.code || 0; const s = segs[i]; let out = r.out || '', err = r.err || '';
  for (const d of s.redir) {
    if (d.to === '&') { out = [out, err].filter(Boolean).join('\n'); err = ''; continue; }
    const txt = d.fd === 2 ? err : out; if (d.fd === 2) err = ''; else out = ''; if (low(d.to) === 'nul') continue;
    if (!d.to) { err = SYNTAX; continue; }
    const w = WP.write(S.L, S.tok, P(S, d.to), txt ? txt + '\n' : '', { append: d.app }); if (w.err) { const e = fsErr(w); err = e.err; r.tip = e.tip; S.code = 1; }
  }
  if (r.clear) { buf.length = 0; S.clear = true; }
  const piped = segs[i + 1] && segs[i + 1].op === '|';
  if (out && !piped) buf.push(out); if (err) buf.push(err); if (r.tip) buf.push('  → Aide : ' + r.tip[0].toUpperCase() + r.tip.slice(1)); return { pipe: out };
}

// ===================================================================== fichiers et dossiers
const wild = x => /[*?]/.test(x);
const rx = p => new RegExp('^' + (p === '*.*' ? '*' : p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
// Fichiers visés par un nom ou un motif (*.jpg) : [{ p: chemin, n: nœud }] ou null si le dossier n'existe pas
function glob(S, x, { hidden = false } = {}) {
  const full = P(S, x), b = WP.base(full); if (!wild(b)) { const n = WP.node(S.L, full); return n ? [{ p: WP.real_path(S.L, full), n }] : []; }
  const d = WP.parent(full), nd = WP.node(S.L, d); if (!nd || !nd.d) return null; const r = rx(b);
  return WP.kids(nd).filter(n => !n.d && r.test(n.n) && (hidden || !n.h)).map(n => ({ p: WP.join(WP.real_path(S.L, d), n.n), n }));
}
const stamp = n => `${WP.date(n.m)}  ${WP.time(n.m)}`;
const CMD = {}, HELP = {}, ALIAS = { chdir: 'cd', md: 'mkdir', rd: 'rmdir', rename: 'ren', erase: 'del' };
const def = (names, usage, text, f) => { const [n, ...al] = names.split(' '); CMD[n] = f; HELP[n] = [text, usage]; al.forEach(x => { ALIAS[x] = n; }); };

def('dir', 'DIR [lecteur:][chemin][fichier] [/A] [/B] [/S] [/O:N]\n\n  /A   Affiche aussi les fichiers cachés.\n  /B   Affiche les noms seulement.\n  /S   Descend dans tous les sous-dossiers.\n  /O:N Trie par nom (/O:D par date, /O:S par taille).', 'Affiche la liste des fichiers et des sous-répertoires d\'un répertoire.', (S, a) => {
  const { o, p } = split(a), L = S.L, bare = o.includes('/b'), all = o.some(x => x.startsWith('/a')), onlyH = o.some(x => /^\/a:?h/.test(x)), onlyD = o.some(x => /^\/a:?d/.test(x)), sub = o.includes('/s');
  const ord = (o.find(x => x.startsWith('/o')) || '').replace(/^\/o:?/, ''); const t = p[0] || '.'; let base = P(S, t), pat = '*'; const nd0 = WP.node(L, base);
  if (wild(t) || (nd0 && !nd0.d)) { pat = WP.base(base); base = WP.parent(base); }
  const root = WP.node(L, base); if (!L.fs[low(base.slice(0, 2))]) return bad('Le chemin d\'accès spécifié est introuvable.', 'nopath'); if (!root) return bad(wild(t) ? MSG.nopath : 'Fichier introuvable', 'notfound');
  if (!WP.can(L, S.tok, base, 'r')) { WP.ev(L, 'denied', { op: 'list', path: base, u: S.tok.u }); return bad('Fichier introuvable', 'ton compte n\'a pas le droit de lire ce dossier : Windows répond comme s\'il était vide.'); }
  const f = L.fs[low(base.slice(0, 2))], out = bare ? [] : [` Le volume dans le lecteur ${base[0]} ${f.label ? `s'appelle ${f.label}` : 'n\'a pas de nom.'}`, ` Le numéro de série du volume est ${f.serial}`]; const r = rx(pat); let nf = 0, nb = 0, nr = 0, any = false;
  const one = path => {
    const nd = WP.node(L, path); let k = WP.kids(nd).filter(n => r.test(n.n) && (all || !n.h) && (!onlyH || n.h) && (!onlyD || n.d)); if (!ord) k.sort((x, y) => low(x.n) < low(y.n) ? -1 : 1);
    if (ord) { k.sort((x, y) => ord.includes('d') ? x.m - y.m : ord.includes('s') ? WP.sizeOf(x) - WP.sizeOf(y) : low(x.n) < low(y.n) ? -1 : 1); if (ord.startsWith('-')) k.reverse(); }
    if (k.length || !sub) { if (k.length) any = true;
      if (bare) out.push(...k.map(n => sub ? WP.join(path, n.n) : n.n));
      else {
        const dots = pat === '*' && path.length > 3 && !onlyH ? 2 : 0; if (!k.length && !dots) return; any = true; out.push('', ` Répertoire de ${WP.real_path(L, path)}`, ''); let c = 0, b = 0;
        if (dots) out.push(`${stamp(nd)}    <DIR>          .`, `${stamp(nd)}    <DIR>          ..`);
        for (const n of k) { if (n.d) { out.push(`${stamp(n)}    <DIR>          ${n.n}`); nr++; } else { const z = WP.sizeOf(n); out.push(`${stamp(n)} ${lpad(WP.num(z), 17)} ${n.n}`); c++; b += z; } }
        nr += dots; nf += c; nb += b; out.push(`${lpad(c, 16)} fichier(s) ${lpad(WP.num(b), 16)} octets`);
      } }
    if (sub) WP.kids(nd).filter(n => n.d && (all || !n.h) && WP.can(L, S.tok, WP.join(path, n.n), 'r')).forEach(n => one(WP.join(path, n.n)));
  };
  one(base); WP.ev(L, 'dir', { path: base, u: S.tok.u, all }); if (!any) return bare && !out.length && pat === '*' ? '' : { out: bare ? '' : out.join('\n'), ...bad('Fichier introuvable', 'aucun élément visible ne correspond. dir /a montre aussi les éléments cachés.') };
  if (!bare) { if (sub) out.push('', '     Total des fichiers listés :', `${lpad(nf, 16)} fichier(s) ${lpad(WP.num(nb), 16)} octets`); out.push(`${lpad(nr, 16)} Rép(s)  ${WP.num(f.free)} octets libres`); } return out.join('\n');
});
def('cd chdir', 'CD [chemin]\nCD ..        remonte d\'un dossier\nCD \\         revient à la racine du lecteur\nCD /D D:\\x   change aussi de lecteur', 'Affiche le nom du répertoire en cours ou le modifie.', (S, a, c) => {
  let r = c.raw.trim(), d = false; if (/^\/d\s+/i.test(r)) { d = true; r = r.replace(/^\/d\s+/i, ''); } r = r.replace(/"/g, '').trim(); if (!r) return S.cwd;
  const p = P(S, r), n = WP.node(S.L, p); if (!n) return bad(MSG.nopath, 'nopath'); if (!n.d) return bad('Le nom de répertoire n\'est pas valide.', 'c\'est un fichier, pas un dossier : on n\'entre que dans un dossier.');
  if (!WP.can(S.L, S.tok, p, 'x')) { WP.ev(S.L, 'denied', { op: 'list', path: p, u: S.tok.u }); return bad(DENIED, 'denied'); }
  if (low(p[0]) !== low(S.cwd[0]) && !d) { S.dirs[low(p.slice(0, 2))] = WP.real_path(S.L, p); return { out: '', tip: `cd seul ne change pas de lecteur : tape ${p[0].toUpperCase()}: puis Entrée, ou cd /d.` }; }
  S.cwd = WP.real_path(S.L, p); WP.ev(S.L, 'cd', { path: S.cwd, u: S.tok.u }); return '';
});
def('mkdir md', 'MKDIR [lecteur:]chemin\nMD    [lecteur:]chemin\n\nUn nom avec une espace s\'écrit entre guillemets : mkdir "Mon dossier"', 'Crée un répertoire.', (S, a) => {
  const { p } = split(a); if (!p.length) return bad(SYNTAX); const e = [];
  for (const x of p) {
    const full = P(S, x); if (WP.node(S.L, full)) { e.push(`Un sous-répertoire ou un fichier ${x} existe déjà.`); continue; }
    const miss = []; let q = full; while (!WP.node(S.L, q) && q.length > 3) { miss.unshift(q); q = WP.parent(q); } if (!WP.node(S.L, q)) { e.push(MSG.nopath); continue; } // mkdir crée aussi les dossiers intermédiaires
    for (const m of miss) { const r = WP.mkdir(S.L, S.tok, m); if (r.err) { e.push(MSG[r.err] || SYNTAX); break; } }
  }
  if (e.length) return bad(e.join('\n'), e[0] === DENIED ? 'denied' : e[0].includes('existe') ? 'exists' : ''); return p.length > 1 ? { out: '', tip: `tu viens de créer ${p.length} dossiers. ${WP.TIPS.space}` } : '';
});
def('rmdir rd', 'RMDIR [/S] [/Q] chemin\n\n  /S   Supprime le dossier et tout ce qu\'il contient.\n  /Q   Ne demande pas de confirmation avec /S.', 'Supprime un répertoire.', (S, a) => {
  const { o, p } = split(a); if (!p.length) return bad(SYNTAX); const full = P(S, p[0]), n = WP.node(S.L, full); if (!n) return bad(p[0].includes('\\') ? MSG.nopath : MSG.notfound, 'notfound'); if (!n.d) return bad('Le nom de répertoire n\'est pas valide.');
  if ((low(S.cwd) + '\\').startsWith(low(full) + '\\')) return bad('Le processus ne peut pas accéder au fichier car ce fichier est utilisé par un autre processus.', 'tu es dans ce dossier. Remonte d\'abord avec cd ..');
  const go = tree => { const r = WP.remove(S.L, S.tok, full, { tree }); return r.err ? r.err === 'notempty' ? bad('Le répertoire n\'est pas vide.', 'rmdir refuse par prudence. Vide le dossier, ou ajoute /s si tu veux vraiment tout supprimer.') : fsErr(r) : ''; };
  if (o.includes('/s') && !o.includes('/q')) return { ask: `${p[0]}, êtes-vous sûr (O/N) ? `, then: (T, x) => /^o/i.test(x) ? go(true) : '' }; return go(o.includes('/s'));
});
// Copie ou déplace une liste, avec la question « Remplacer » de Windows quand la cible existe
function transfer(S, list, dest, verb, yes) {
  const L = S.L, dn = WP.node(L, dest), toDir = dn && dn.d; let i = 0, n = 0, nd = 0; const out = [], show = list.length > 1 || verb === 'move' && wild(S.last || '');
  const act = verb === 'copy' ? WP.copy : WP.move;
  const end = () => { if (verb === 'move') { if (nd) out.push(`        ${nd} répertoire(s) déplacé(s).`); if (n) out.push(`        ${n} fichier(s) déplacé(s).`); } else out.push(`        ${n} fichier(s) copié(s).`); return out.join('\n'); };
  const loop = over => {
    for (; i < list.length; i++) {
      const x = list[i], d = toDir ? dest : WP.parent(dest), name = toDir ? undefined : WP.base(dest); if (show && !over) out.push(x.p);
      const r = act(L, S.tok, x.p, d, { name, over: over || yes }); over = false;
      if (r.err === 'exists') return { out: out.splice(0).join('\n'), ask: `Remplacer ${WP.join(d, name || x.n.n)} (Oui/Non/Tous) : `, then: (T, v) => { if (/^t/i.test(v)) yes = true; if (/^[ot]/i.test(v)) return loop(true); i++; return loop(false); } };
      if (r.err === 'same') return bad('Le fichier ne peut être copié sur lui-même.\n        0 fichier(s) copié(s).', 'la source et la destination sont le même fichier.');
      if (r.err) { out.push(MSG[r.err] || MSG.notfound); const t = end(); return { out: '', err: t, tip: WP.TIPS[r.err], code: 1 }; }
      if (x.n.d) nd++; else n++;
    } return end();
  }; return loop(false);
}
def('copy', 'COPY [/Y] source destination\n\n  source        Fichier à copier ; *.jpg désigne tous les fichiers .jpg.\n  destination   Dossier, ou nouveau nom.\n  /Y            Ne demande pas confirmation avant de remplacer.', 'Copie un ou plusieurs fichiers.', (S, a) => {
  const { o, p } = split(a); if (!p.length) return bad(SYNTAX); if (p.length > 2) return bad(SYNTAX, 'space'); let l = glob(S, p[0], { hidden: false }); if (l === null) return bad(MSG.nopath, 'nopath');
  if (l.length === 1 && l[0].n.d) l = WP.kids(l[0].n).filter(n => !n.d).map(n => ({ p: WP.join(P(S, p[0]), n.n), n })); if (!l.length) return bad((WP.node(S.L, WP.parent(P(S, p[0]))) ? MSG.notfound : MSG.nopath) + '\n        0 fichier(s) copié(s).', 'notfound');
  const d = P(S, p[1] || '.'); if (!WP.node(S.L, d) && !WP.node(S.L, WP.parent(d))) return bad(MSG.nopath + '\n        0 fichier(s) copié(s).', 'nopath'); if (l.length > 1 && !(WP.node(S.L, d) || {}).d) return bad(MSG.nopath, 'pour copier plusieurs fichiers, la destination doit être un dossier qui existe déjà.');
  S.last = p[0]; const r = transfer(S, l, d, 'copy', o.includes('/y')); return r;
});
def('move', 'MOVE [/Y] source destination\n\nDéplace des fichiers, ou renomme un dossier.', 'Déplace un ou plusieurs fichiers d\'un répertoire à un autre.', (S, a) => {
  const { o, p } = split(a); if (!p.length || p.length > 2) return bad(SYNTAX, p.length > 2 ? 'space' : ''); const l = glob(S, p[0]); if (l === null || !l.length) return bad('Impossible de trouver le fichier spécifié.', 'notfound');
  const d = P(S, p[1] || '.'); if (!WP.node(S.L, d) && !WP.node(S.L, WP.parent(d))) return bad(MSG.nopath, 'nopath'); if (l.length > 1 && !(WP.node(S.L, d) || {}).d) return bad('Impossible de déplacer plusieurs fichiers vers un seul fichier.', 'crée d\'abord le dossier de destination avec mkdir.'); S.last = p[0]; return transfer(S, l, d, 'move', o.includes('/y'));
});
def('ren rename', 'REN [lecteur:][chemin]fichier1 fichier2\n\nLe second nom s\'écrit sans chemin : ren sert à renommer, pas à déplacer.', 'Renomme un ou plusieurs fichiers.', (S, a) => {
  const { p } = split(a); if (p.length !== 2) return bad(SYNTAX, p.length > 2 ? 'space' : ''); if (/[\\/:]/.test(p[1])) return bad(SYNTAX, 'écris seulement le nouveau nom, sans dossier.'); const l = glob(S, p[0]); if (!l || !l.length) return bad(MSG.notfound, 'notfound');
  for (const x of l) { const nn = p[1].startsWith('*.') ? WP.stem(x.n.n) + p[1].slice(1) : p[1]; const r = WP.rename(S.L, S.tok, x.p, nn); if (r.err === 'exists') return bad('Un nom de fichier en double existe, ou le fichier\nest introuvable.', 'exists'); if (r.err) return fsErr(r); } return '';
});
def('del erase', 'DEL [/P] [/F] [/S] [/Q] noms\n\n  /P   Demande confirmation pour chaque fichier.\n  /F   Force la suppression des fichiers en lecture seule.\n  /Q   N\'interroge pas pour un motif global.\n\nLes fichiers supprimés par DEL ne passent pas par la Corbeille.', 'Supprime un ou plusieurs fichiers.', (S, a) => {
  const { o, p } = split(a); if (!p.length) return bad(SYNTAX);
  const go = l => { for (const x of l) { if (o.includes('/f')) delete x.n.ro; const r = WP.remove(S.L, S.tok, x.p, {}); if (r.err) return bad(`${x.p}\n${DENIED}`, r.err === 'readonly' ? 'ce fichier est en lecture seule : ajoute /f si tu es sûr.' : 'denied'); } return ''; };
  for (const x of p) {
    const n = WP.node(S.L, P(S, x)); let l = n && n.d ? WP.kids(n).filter(k => !k.d).map(k => ({ p: WP.join(P(S, x), k.n), n: k })) : glob(S, x); if (!l || (!l.length && !(n && n.d))) return bad(`Impossible de trouver ${P(S, x)}`, 'notfound');
    if ((n && n.d || /^\*(\.\*)?$/.test(WP.base(P(S, x)))) && !o.includes('/q')) { if (!WP.can(S.L, S.tok, n && n.d ? P(S, x) : WP.parent(P(S, x)), 'x')) return bad(DENIED, 'denied'); return { ask: `${n && n.d ? P(S, x) + '\\*' : P(S, x)}, êtes-vous sûr (O/N) ? `, then: (T, v) => /^o/i.test(v) ? go(l) : '' }; }
    const r = go(l); if (r) return r;
  } return '';
});
def('type', 'TYPE [lecteur:][chemin]fichier', 'Affiche le contenu d\'un fichier texte.', (S, a) => {
  const { p } = split(a); if (!p.length) return bad(SYNTAX); if (p.length > 1 && !WP.node(S.L, P(S, p[0]))) return bad(MSG.notfound, 'space'); const out = [];
  for (const x of p) { const l = glob(S, x); if (!l || !l.length) return bad(MSG.notfound, 'notfound'); for (const f of l) { const r = WP.read(S.L, S.tok, f.p); if (r.err) return bad(DENIED, 'denied'); if (l.length > 1) out.push('', f.n.n, ''); out.push(r.text.replace(/\n$/, '')); } } return out.join('\n');
});
def('more', 'MORE [fichier]', 'Affiche la sortie écran par écran.', (S, a, c) => c.stdin != null ? c.stdin : CMD.type(S, a, c));
def('sort', 'commande | SORT [/R]', 'Trie les entrées.', (S, a, c) => { const r = c.stdin != null ? c.stdin : norm(CMD.type(S, a.filter(x => !isOpt(x)), c)).out; const l = r.split('\n').sort((x, y) => low(x) < low(y) ? -1 : 1); if (a.map(low).includes('/r')) l.reverse(); return l.join('\n'); });
const search = (S, a, c, names) => {
  const { o, p } = split(a); if (!p.length) return bad(`${names} : format incorrect de paramètre`); const [q, ...files] = p, ci = o.includes('/i'), inv = o.includes('/v'), cnt = o.includes('/c'), t = ci ? low(q) : q; const hit = l => { const y = ci ? low(l) : l; return (names === 'FINDSTR' && !o.some(x => x.startsWith('/c:')) ? t.split(' ').some(w => w && y.includes(w)) : y.includes(t)) !== inv; };
  if (c.stdin != null) { const r = c.stdin.split('\n').filter(hit); return { out: cnt ? String(r.length) : r.join('\n'), code: r.length ? 0 : 1 }; }
  if (!files.length) return bad(`${names} : donne un fichier, ou place la commande après une barre |.`); const out = []; let any = false;
  for (const f of files) { const l = glob(S, f); if (!l || !l.length) return bad(`${names === 'FIND' ? 'Fichier introuvable - ' + f.toUpperCase() : 'FINDSTR : Impossible d\'ouvrir ' + f}`, 'notfound'); for (const x of l) { const r = WP.read(S.L, S.tok, x.p); if (r.err) return bad(DENIED, 'denied'); const m = r.text.split('\n').filter(hit); if (m.length) any = true; if (names === 'FIND') out.push('', `---------- ${f.toUpperCase()}${cnt ? ': ' + m.length : ''}`, ...(cnt ? [] : m)); else out.push(...m.map(y => l.length > 1 ? `${x.n.n}:${y}` : y)); } } return { out: out.join('\n'), code: any ? 0 : 1 };
};
def('find', 'FIND [/I] [/V] [/C] "chaîne" [fichier]\n\n  /I   Ignore majuscules et minuscules.\n  /V   Affiche les lignes qui NE contiennent PAS la chaîne.', 'Recherche une chaîne de caractères dans un ou plusieurs fichiers.', (S, a, c) => { if (!c.raw.includes('"')) return bad('FIND : Le format du paramètre est incorrect', 'find veut son texte entre guillemets : find "mot" fichier.txt'); return search(S, a, c, 'FIND'); });
def('findstr', 'FINDSTR [/I] [/V] chaîne [fichier]', 'Recherche de chaînes dans les fichiers.', (S, a, c) => search(S, a, c, 'FINDSTR'));
def('tree', 'TREE [chemin] [/F]\n\n  /F   Affiche aussi les fichiers.', 'Affiche graphiquement l\'arborescence des dossiers d\'un lecteur ou d\'un chemin.', (S, a) => {
  const { o, p } = split(a), base = P(S, p[0] || '.'), nd = WP.node(S.L, base); if (!nd || !nd.d) return bad('Chemin d\'accès non valide - ' + base.slice(2).toUpperCase() + '\nAucun sous-dossier existant', 'nopath'); const f = o.includes('/f'); const out = ['Structure du dossier', `Le numéro de série du volume est ${S.L.fs[low(base.slice(0, 2))].serial}`, p[0] ? base.toUpperCase() : base.slice(0, 2) + '.']; let n = 0;
  const go = (path, pre) => { const k = WP.kids(WP.node(S.L, path)).filter(x => !x.h), D = k.filter(x => x.d && WP.can(S.L, S.tok, WP.join(path, x.n), 'x')), F = k.filter(x => !x.d); if (f) { F.forEach(x => out.push(`${pre}${D.length ? '│   ' : '    '}${x.n}`)); if (F.length) out.push(`${pre}${D.length ? '│' : ''}`); } D.forEach((x, i) => { n++; const last = i === D.length - 1; out.push(`${pre}${last ? '└───' : '├───'}${x.n}`); go(WP.join(path, x.n), pre + (last ? '    ' : '│   ')); }); };
  go(base, ''); if (!n) out.push('Aucun sous-dossier existant', ''); WP.ev(S.L, 'tree', { path: base }); return out.join('\n');
});
def('attrib', 'ATTRIB [+R | -R] [+H | -H] [fichier]\n\n  +H   Cache l\'élément.      -H   Le rend visible.\n  +R   Lecture seule.         -R   Autorise la modification.', 'Affiche ou modifie les attributs d\'un fichier.', (S, a) => {
  const ch = a.filter(x => /^[+-][rhsa]$/i.test(x)).map(low), p = a.filter(x => !/^[+-]/.test(x) && !isOpt(x)); const l = p.length ? glob(S, p[0], { hidden: true }) : glob(S, '*', { hidden: true }); if (!l || !l.length) return bad(`Fichier introuvable - ${p[0] || S.cwd}`, 'notfound');
  if (ch.length) { for (const x of l) for (const c of ch) { const k = { h: 'h', r: 'ro' }[c[1]]; if (!k) continue; if (c === '-r') delete x.n.ro; const r = WP.attr(S.L, S.tok, x.p, k, c[0] === '+'); if (r.err) return bad(`${DENIED.slice(0, -1)} - ${x.p}`, 'denied'); } return ''; }
  return l.map(x => `${x.n.d ? ' ' : 'A'}   ${x.n.h ? 'H' : ' '}${x.n.ro ? 'R' : ' '}               ${x.p}`).join('\n');
});
def('tar', 'TAR -xf archive.zip [-C dossier]\n\n  -x   Extrait.   -f   Nom de l\'archive.   -t   Liste le contenu.', 'Extrait une archive, y compris un fichier .zip.', (S, a) => {
  const o = a[0] || ''; const i = a.findIndex(x => x === '-C'), f = a[1]; if (!/^-?[xtvf]+$/.test(o) || !f) return bad('tar.exe: Must specify one of -c, -r, -t, -u, -x', 'la forme utile ici : tar -xf archive.zip'); const n = WP.node(S.L, P(S, f)); if (!n) return bad(`tar.exe: Error opening archive: Failed to open '${f}'`, 'notfound'); if (!n.zip) return bad('tar.exe: Error opening archive: Unrecognized archive format', 'ce fichier n\'est pas une archive.');
  const names = []; const w = (z, p) => { for (const [k, v] of Object.entries(z)) { names.push(p + k); if (k.endsWith('/')) w(v, p + k); } }; w(n.zip, ''); if (o.includes('t')) return names.join('\n'); const d = i > 0 ? P(S, a[i + 1] || '.') : S.cwd; if (!WP.node(S.L, d)) return bad(`tar.exe: could not chdir to '${a[i + 1]}'`, 'nopath'); const r = WP.unzip(S.L, S.tok, P(S, f), d); return r.err ? fsErr(r) : o.includes('v') ? names.map(x => 'x ' + x).join('\n') : '';
});
def('where', 'WHERE programme', 'Affiche l\'emplacement d\'un programme.', (S, a) => { const q = low(a[0] || '').replace(/\.exe$/, '') + '.exe'; const out = ['C:\\Windows\\System32', 'C:\\Windows'].filter(d => WP.node(S.L, WP.join(d, q))).map(d => WP.join(d, WP.node(S.L, WP.join(d, q)).n)); return out.length ? out.join('\n') : bad('INFORMATION : impossible de trouver des fichiers pour le(s) modèle(s) spécifié(s).'); });

// ===================================================================== écran, système
def('echo', 'ECHO [message]\n\n  echo Bonjour > note.txt    écrit dans un fichier (et remplace son contenu)\n  echo Suite >> note.txt     ajoute à la fin', 'Affiche des messages.', (S, a, c) => c.raw.trim() ? c.raw : 'Commande ECHO activée.');
def('cls', 'CLS', 'Efface l\'écran.', () => ({ out: '', clear: true }));
def('title', 'TITLE texte', 'Définit le titre de la fenêtre.', () => ''); def('color', 'COLOR attributs', 'Modifie les couleurs de la console.', () => ''); def('rem', 'REM commentaire', 'Insère un commentaire.', () => '');
def('ver', 'VER', 'Affiche le numéro de version de Windows.', () => `\nMicrosoft Windows [version ${WP.VERSION}]`);
def('vol', 'VOL [lecteur:]', 'Affiche le nom et le numéro de série du volume.', (S, a) => { const d = low(a[0] || S.cwd.slice(0, 2)), f = S.L.fs[d]; return f ? ` Le volume dans le lecteur ${d[0].toUpperCase()} ${f.label ? 's\'appelle ' + f.label : 'n\'a pas de nom.'}\n Le numéro de série du volume est ${f.serial}` : bad('Le lecteur spécifié est introuvable.'); });
def('hostname', 'HOSTNAME', 'Affiche le nom de l\'ordinateur.', S => { WP.ev(S.L, 'hostname'); return S.L.host; });
def('date', 'DATE /T', 'Affiche la date.', S => WP.date(S.L.now)); def('time', 'TIME /T', 'Affiche l\'heure.', S => WP.time(S.L.now));
def('set', 'SET [variable=valeur]', 'Affiche, définit ou supprime des variables d\'environnement.', (S, a, c) => { const m = /^"?([^=]+)=([^"]*)"?$/.exec(c.raw.trim()); if (m) { S.vars[low(m[1])] = m[2]; return ''; } const e = env(S); const l = Object.keys(e).filter(k => !['cd', 'date', 'time', 'errorlevel'].includes(k) && k.startsWith(low(c.raw.trim()))).sort().map(k => `${k.toUpperCase()}=${e[k]}`); return l.length ? l.join('\n') : bad(`La variable d'environnement ${c.raw.trim()} n'est pas définie`); });
def('whoami', 'WHOAMI [/GROUPS]', 'Affiche le compte utilisé dans cette fenêtre.', (S, a) => {
  WP.ev(S.L, 'whoami', { u: S.tok.u }); if (!a.map(low).includes('/groups')) return low(`${S.L.host}\\${S.tok.u}`);
  const rows = [['Tout le monde', 'Groupe bien connu', 'S-1-1-0'], ...WP.groupsOf(S.L, S.tok.u).map((g, i) => [longName(S.L, g), 'Alias', g === 'Administrateurs' ? 'S-1-5-32-544' : g === 'Utilisateurs' ? 'S-1-5-32-545' : 'S-1-5-21-…-10' + (12 + i)]), [`Étiquette obligatoire\\Niveau obligatoire ${S.tok.el ? 'élevé' : 'moyen'}`, 'Nom', S.tok.el ? 'S-1-16-12288' : 'S-1-16-8192']];
  return '\nInformations de groupe\n----------------------\n\n' + table(['Nom du groupe', 'Type', 'SID'], rows, '=');
});
const table = (h, rows, line = '-', gap = 1) => { const w = h.map((x, i) => Math.max(x.length, ...rows.map(r => String(r[i]).length))); const f = r => r.map((x, i) => i === r.length - 1 ? x : pad(x, w[i] + gap)).join(''); return [f(h), line === '=' ? w.map(x => '='.repeat(x)).join(' '.repeat(gap)) : '-'.repeat(w.reduce((a, x) => a + x + gap, -gap)), ...rows.map(f)].join('\n'); };
def('systeminfo', 'SYSTEMINFO', 'Affiche les informations de l\'ordinateur.', S => { const L = S.L, m = WP.load(L); WP.ev(L, 'systeminfo'); const r = [['Nom de l\'hôte', L.host], ['Nom du système d\'exploitation', 'Microsoft ' + WP.EDITION], ['Version du système', `${WP.VERSION.split('.').slice(0, 3).join('.')} N/A build ${WP.VERSION.split('.')[2]}`], ['Fabricant du système d\'exploitation', 'Microsoft Corporation'], ['Propriétaire enregistré', 'Aurora'], ['Type du système', 'x64-based PC'], ['Répertoire Windows', 'C:\\Windows'], ['Option régionale du système', 'fr;Français (France)'], ['Mémoire physique totale', WP.num(L.ram * 1024 - 210) + ' Mo'], ['Mémoire physique disponible', WP.num((L.ram * 1048576 - m.used) / 1024) + ' Mo'], ['Domaine', 'WORKGROUP'], ['Serveur d\'ouverture de session', '\\\\' + L.host]]; return '\n' + r.map(([k, v]) => pad(k + ':', 44) + v).join('\n'); });
def('assoc', 'ASSOC [.ext]', 'Affiche les associations des extensions de fichiers.', (S, a) => { const A = { '.txt': 'txtfilelegacy', '.pdf': 'MSEdgePDF', '.zip': 'CompressedFolder', '.exe': 'exefile', '.docx': 'LibreOffice.Docx', '.xlsx': 'LibreOffice.Xlsx', '.jpg': 'jpegfile', '.png': 'pngfile', '.bat': 'batfile', '.lnk': 'lnkfile' }; if (!a[0]) return Object.entries(A).map(x => x.join('=')).join('\n'); return A[low(a[0])] ? `${low(a[0])}=${A[low(a[0])]}` : bad(`Association de fichier introuvable pour l'extension ${a[0]}`); });
def('shutdown', 'SHUTDOWN /R [/T secondes]\n\n  /R   Redémarre l\'ordinateur.\n  /T   Délai avant le redémarrage (30 secondes par défaut).', 'Redémarre ou arrête l\'ordinateur.', (S, a) => { const o = a.map(low); if (o.includes('/r')) { WP.reboot(S.L, S.tok); S.cwd = WP.home(S.tok.u); return `[Simulation] ${S.L.host} redémarre… Windows est de nouveau prêt.`; } if (o.includes('/a')) return bad('Impossible d\'annuler l\'arrêt du système, car aucun arrêt du système n\'était en cours.(1116)'); return { out: HELP.shutdown[1], code: 1 }; });
def('exit', 'EXIT', 'Quitte l\'invite de commandes.', S => { S.cwd = S.el0 ? 'C:\\Windows\\System32' : WP.home(S.tok.u); return '[Simulation] La fenêtre se ferme, puis une nouvelle s\'ouvre dans son dossier de départ.'; });
def('pause', 'PAUSE', 'Attend une touche.', () => ({ ask: 'Appuyez sur une touche pour continuer... ', then: () => '' }));
def('help', 'HELP [commande]', 'Affiche des informations sur les commandes de Windows.', (S, a) => { const k = low(a[0] || ''), n = ALIAS[k] || k; if (k) return HELP[n] ? HELP[n].slice(0, 2).join('\n\n') : bad(`Cette commande n'est pas prise en charge par l'utilitaire d'aide. Essayez « ${k} /? ».`); return 'Pour plus d\'informations sur une commande spécifique, entrez HELP suivi de la\ncommande.\n' + Object.keys(HELP).sort().map(x => pad(x.toUpperCase(), 15) + HELP[x][0]).join('\n'); });

// ===================================================================== programmes ouverts depuis l'invite
const TOOLS = { notepad: 'notepad', explorer: 'explorer', taskmgr: 'taskmgr', eventvwr: 'events', 'eventvwr.msc': 'events', 'services.msc': 'services', 'lusrmgr.msc': 'users', 'ms-settings:': 'settings', cmd: 'cmd' };
const openTool = (S, app, arg) => { if (app === 'cmd') return { out: `Microsoft Windows [version ${WP.VERSION}]\n(c) Microsoft Corporation. Tous droits réservés.` }; const st = {}; if (app === 'notepad' && arg) st.path = P(S, arg); if (app === 'explorer') st.path = arg ? P(S, arg) : WP.join(WP.home(S.tok.u), 'Documents'); if (WP.openWin) WP.openWin(S.L, app, st, S.tok); WP.ev(S.L, 'tool', { app, u: S.tok.u }); return { out: `[Simulation] La fenêtre s'ouvre sur le bureau de ${S.L.host}.` }; };
function launch(S, x, arg) {
  const k = low(x).replace(/\.exe$/, ''); if (TOOLS[k]) return openTool(S, TOOLS[k], arg); const cand = [x, x + '.exe'].map(y => P(S, y)); let n = null, p = ''; for (const c of cand) { const m = WP.node(S.L, c); if (m && !m.d) { n = m; p = c; break; } } if (!n) return null;
  if (n.trap) { WP.ev(S.L, 'trap', { path: p, u: S.tok.u }); return { err: '[Simulation] Tu viens de lancer un programme piégé. Dans la vraie vie, débranche le réseau et préviens tout de suite Léa. Ici, rien n\'est cassé.', code: 1 }; }
  if (n.app) { const r = WP.run(S.L, S.tok, n.app); if (r.err === 'crash') return bad(`[Simulation] ${r.a.n} s'ouvre puis se ferme aussitôt.`, 'le programme a planté. Le journal Application garde une trace de l\'erreur.'); return `[Simulation] ${r.a ? r.a.n : 'Le programme'} s'ouvre normalement.`; }
  if (n.inst) return { err: 'Accès refusé.', tip: 'un programme d\'installation se lance depuis l\'Explorateur, ou s\'installe avec winget.', code: 1 }; if (n.tool) return openTool(S, n.tool, arg); if (WP.ext(n.n) === 'txt' || WP.ext(n.n) === 'log') return openTool(S, 'notepad', p); WP.ev(S.L, 'open', { path: p, u: S.tok.u }); return `[Simulation] « ${n.n} » s'ouvre avec son application.`;
}
def('start', 'START ["titre"] programme ou fichier', 'Lance une fenêtre pour exécuter un programme ou ouvrir un fichier.', (S, a, c) => { let l = a.filter(x => !isOpt(x)); if (/^\s*"/.test(c.raw) && l.length > 1) l = l.slice(1); if (!l.length || !l[0]) return bad(SYNTAX); const m = S.L.apps.find(x => low(x.exe).replace('.exe', '') === low(l[0]).replace('.exe', '')); return launch(S, m ? `C:\\Program Files\\${m.dir}\\${m.exe}` : l[0], l[1]) || bad(`Windows ne trouve pas « ${l[0]} ». Vérifiez que vous avez entré le nom correct, puis réessayez.`); });
['notepad', 'explorer', 'taskmgr', 'eventvwr'].forEach(k => def(k, k.toUpperCase(), { notepad: 'Ouvre le Bloc-notes.', explorer: 'Ouvre l\'Explorateur de fichiers.', taskmgr: 'Ouvre le Gestionnaire des tâches.', eventvwr: 'Ouvre l\'Observateur d\'événements.' }[k], (S, a) => openTool(S, TOOLS[k], a[0])));

// ===================================================================== processus
const psize = m => WP.num(m) + ' Ko';
def('tasklist', 'TASKLIST [/SVC] [/FI "filtre"]\n\n  /FI "IMAGENAME eq notepad.exe"   un programme précis\n  /FI "MEMUSAGE gt 100000"         plus de 100 000 Ko de mémoire', 'Affiche les tâches en cours d\'exécution, y compris les services.', (S, a) => {
  let l = S.L.procs.slice(); for (let i = 0; i < a.length; i++) if (low(a[i]) === '/fi') { const m = /^(\w+)\s+(eq|ne|gt|lt)\s+(.+)$/i.exec(a[++i] || ''); if (!m) return bad('Erreur : le filtre de recherche n\'est pas reconnu.'); const k = low(m[1]), v = low(m[3]), op = low(m[2]); const get = p => k === 'imagename' ? low(p.n) : k === 'memusage' ? p.mem : k === 'pid' ? p.pid : k === 'username' ? low(p.u) : ''; l = l.filter(p => { const x = get(p); return op === 'gt' ? x > +v : op === 'lt' ? x < +v : (v.endsWith('*') ? String(x).startsWith(v.slice(0, -1)) : String(x) === v) === (op === 'eq'); }); }
  WP.ev(S.L, 'tasklist', { u: S.tok.u }); if (!l.length) return 'Information : aucune tâche en service ne correspond aux critères spécifiés.'; const svc = a.map(low).includes('/svc');
  return svc ? '\n' + ['Nom de l\'image                 PID Services                                    ', '========================= ======== ============================================', ...l.map(p => `${pad(p.n.slice(0, 25), 25)} ${lpad(p.pid, 8)} ${p.n === 'spoolsv.exe' ? 'Spooler' : p.n === 'MsMpEng.exe' ? 'WinDefend' : p.n === 'lsass.exe' ? 'SamSs' : 'N/A'}`)].join('\n') : '\n' + ['Nom de l\'image                 PID Nom de la sessio Numéro de s Utilisation ', '========================= ======== ================ =========== ============', ...l.map(p => `${pad(p.n.slice(0, 25), 25)} ${lpad(p.pid, 8)} ${pad(p.ses || 'Console', 16)} ${lpad(p.ses ? 0 : 1, 11)} ${lpad(psize(p.mem), 12)}`)].join('\n');
});
def('taskkill', 'TASKKILL [/F] /IM programme.exe\nTASKKILL [/F] /PID numéro\n\n  /IM    Désigne le programme par son nom.\n  /PID   Désigne le processus par son numéro.\n  /F     Force l\'arrêt.', 'Arrête un processus.', (S, a) => {
  const o = a.map(low), f = o.includes('/f'), im = o.indexOf('/im'), pi = o.indexOf('/pid'); if (im < 0 && pi < 0) return bad('Erreur : syntaxe incorrecte. Ni /FI, ni /PID, ni /IM n\'ont été spécifiés.\nEntrez "TASKKILL /?" pour afficher la syntaxe.'); const v = a[(im < 0 ? pi : im) + 1] || '';
  const l = S.L.procs.filter(p => im >= 0 ? low(p.n) === low(v) : p.pid === +v); if (!l.length) return bad(`Erreur : le processus "${v}" est introuvable.`, im >= 0 && !/\.exe$/i.test(v) ? 'le nom doit finir par .exe, comme dans la première colonne de tasklist.' : 'vérifie le nom ou le numéro avec tasklist.', 128); const out = [];
  for (const p of l) { const r = WP.kill(S.L, S.tok, p.pid, f); if (r.err) return bad(`Erreur : le processus "${p.n}" de PID ${p.pid} n'a pas pu être arrêté.\nRaison : ${r.err === 'critical' ? 'il s\'agit d\'un processus système critique. Taskkill ne peut pas mettre fin à ce processus.' : r.err === 'stuck' ? 'ce processus ne peut être arrêté que de force (avec l\'option /F).' : DENIED}`, r.err === 'critical' ? 'ce processus fait partie de Windows : l\'arrêter ferait tomber le PC.' : r.err === 'stuck' ? '' : 'denied'); out.push(f ? `Opération réussie : le processus "${p.n}" de PID ${p.pid} a été terminé.` : `Opération réussie : un signal de fin a été envoyé au processus "${p.n}" de PID ${p.pid}.`); } return out.join('\n');
});

// ===================================================================== net : comptes, groupes, services
const OKNET = 'La commande s\'est terminée correctement.\n';
const nmsg = (t, n, tip) => bad(`${t}\n\nVous obtiendrez une aide supplémentaire en entrant NET HELPMSG ${n}.\n`, tip, 2);
const sys5 = () => bad(`Erreur système 5.\n\n${DENIED}\n`, 'il faut une fenêtre ouverte en tant qu\'administrateur pour modifier les comptes et les services.', 2);
const LINE = '-'.repeat(79); const cols = (l, w = 25) => { const o = []; for (let i = 0; i < l.length; i += 3) o.push(l.slice(i, i + 3).map(x => pad(x, w)).join('')); return o.join('\n'); };
const yes = v => /^(yes|oui|y|o)$/i.test(v);
const HM = { 2182: 'Le service demandé a déjà été démarré.', 2185: 'Le nom de service n\'est pas valide.', 2221: 'Le nom d\'utilisateur est introuvable.', 2224: 'Le compte existe déjà.', 2245: 'Le mot de passe ne correspond pas aux critères de la stratégie de mot de passe. Vérifiez la longueur minimale du mot de passe, la complexité du mot de passe et les critères d\'historique du mot de passe.', 3521: 'Le service n\'est pas démarré.', 5: DENIED };
function netUser(S, a) {
  const L = S.L, name = a.find(x => !isOpt(x)), o = {}; a.filter(isOpt).forEach(x => { const m = /^\/([a-z]+)(?::(.*))?$/i.exec(x); if (m) o[low(m[1])] = m[2] == null ? true : m[2]; });
  if (!name) { WP.ev(L, 'netuser', { n: '', u: S.tok.u }); return `\ncomptes d'utilisateurs de \\\\${L.host}\n\n${LINE}\n${cols(Object.values(L.users).map(u => u.n).sort((x, y) => low(x) < low(y) ? -1 : 1))}\n${OKNET}`; }
  const pws = a.filter(x => !isOpt(x)).slice(1), u = WP.user(L, name);
  if (pws.length > 1) return bad('La syntaxe de cette commande est :\n\nNET USER\n[utilisateur [mot_de_passe | *] [options]] [/DOMAIN]\n         utilisateur {mot_de_passe | *} /ADD [options] [/DOMAIN]\n         utilisateur [/DELETE] [/DOMAIN]', 'space');
  if (o.delete || o.del) { if (!S.tok.el) return sys5(); const r = WP.userDel(L, S.tok, name); return r.err === 'nouser' ? nmsg(HM[2221], 2221, 'net user, tout seul, affiche la liste des comptes.') : r.err ? bad('Impossible d\'effectuer cette opération sur des comptes intégrés.\n') : OKNET; }
  const opts = () => { const x = {}; if (has(o, 'fullname')) x.full = o.fullname === true ? '' : o.fullname; if (has(o, 'comment')) x.desc = o.comment === true ? '' : o.comment; if (has(o, 'active')) x.on = yes(o.active); if (has(o, 'logonpasswordchg')) x.chg = yes(o.logonpasswordchg); if (has(o, 'passwordchg')) x.nochg = !yes(o.passwordchg); if (has(o, 'expires')) x.exp = o.expires; return x; };
  const known = ['add', 'fullname', 'comment', 'active', 'logonpasswordchg', 'passwordchg', 'passwordreq', 'expires', 'times', 'y', 'delete', 'domain']; const unk = Object.keys(o).find(k => !known.includes(k)); if (unk) return bad(`L'option /${unk.toUpperCase()} est inconnue.\n`, 'net user /? montre les options.'); if (o.domain) return bad('Erreur système 1355.\n\nLe domaine spécifié n\'existe pas ou n\'a pas pu être contacté.\n', 'ce PC est hors domaine : ses comptes sont locaux.');
  const apply = pw => { const x = opts(); if (pw != null) x.pw = pw; const r = o.add ? WP.userAdd(L, S.tok, name, pw || '', (({ pw: _, ...y }) => y)(x)) : WP.userSet(L, S.tok, name, x); if (r.err === 'policy') return nmsg(HM[2245], 2245, 'policy'); if (r.err === 'exists') return nmsg(HM[2224], 2224, 'exists'); if (r.err === 'badname') return nmsg('Le nom d\'utilisateur ou le mot de passe n\'est pas valide.', 2202, 'un nom de compte a 20 caractères au plus, sans signe comme / ou :.'); return r.err ? sys5() : OKNET; };
  if (!o.add && !u) return nmsg(HM[2221], 2221, 'net user, tout seul, affiche la liste des comptes.');
  if (!pws.length && !Object.keys(o).length) {
    WP.ev(L, 'netuser', { n: u.n, u: S.tok.u }); const k = (x, v) => pad(x, 47) + v, d = t => t ? `${WP.date(t)} ${WP.time(t)}:${WP.secs(t)}` : 'Jamais', g = WP.groupsOf(L, u.n).map(x => pad('*' + x, 22));
    return [k('Nom d\'utilisateur', u.n), k('Nom complet', u.full), k('Commentaire', u.desc), k('Commentaires utilisateur', ''), k('Code du pays ou de la région', '000 (Valeur par défaut du système)'), k('Compte : actif', u.on ? 'Oui' : 'Non'), k('Le compte expire', 'Jamais'), '', k('Mot de passe : dernier changmt.', u.chg ? 'Jamais' : d(u.set)), k('Le mot de passe expire', u.never ? 'Jamais' : u.chg ? 'Immédiatement' : d(u.set + L.pol.max * 86400000)), k('Le mot de passe modifiable', d(u.set)), k('Mot de passe exigé', 'Oui'), k('L\'utilisateur peut changer de mot de passe', u.nochg ? 'Non' : 'Oui'), '', k('Stations autorisées', 'Tout'), k('Script d\'ouverture de session', ''), k('Profil d\'utilisateur', ''), k('Répertoire de base', ''), k('Dernier accès', d(u.last)), '', k('Heures d\'accès autorisé', 'Tout'), '', k('Appartient aux groupes locaux', g.slice(0, 2).join('')), ...(g.length > 2 ? [k('', g.slice(2).join(''))] : []), k('Appartient aux groupes globaux', '*Aucun'), OKNET].join('\n');
  }
  if (!S.tok.el) return sys5();
  if (pws[0] === '*') return { ask: `Entrez un mot de passe pour l'utilisateur : `, secret: true, then: (T, p1) => ({ ask: 'Entrez le mot de passe à nouveau pour confirmer : ', secret: true, then: (V, p2) => p1 !== p2 ? bad('Les mots de passe ne correspondent pas.\n') : apply(p1) }) };
  if (pws[0] && pws[0].length > 14 && !o.y) return { ask: 'Le mot de passe entré a plus de 14 caractères. Les ordinateurs dotés d\'une version de Windows antérieure à Windows 2000 ne pourront pas utiliser ce compte. Voulez-vous continuer ? (O/N) [O] : ', then: (T, v) => /^n/i.test(v) ? bad('Aucune opération effectuée.\n') : apply(pws[0]) };
  if (o.add && !pws.length) return nmsg(HM[2245], 2245, 'il manque le mot de passe. Écris * à sa place : Windows te le demandera sans l\'afficher.'); return apply(pws.length ? pws[0] : null);
}
function netGroup(S, a) {
  const L = S.L, w = a.filter(x => !isOpt(x)), o = a.filter(isOpt).map(low), add = o.includes('/add'), del = o.includes('/delete') || o.includes('/del'); if (!w.length) { WP.ev(L, 'netgroup', { n: '' }); return `\nAlias de \\\\${L.host}\n\n${LINE}\n${Object.values(L.groups).map(g => '*' + g.n).sort().join('\n')}\n${OKNET}`; }
  const g = WP.group(L, w[0]), com = a.find(x => /^\/comment:/i.test(x)); const miss = () => bad('Erreur système 1376.\n\nLe groupe local spécifié n\'existe pas.\n', 'net localgroup, tout seul, affiche la liste des groupes. Sur un Windows français : Administrateurs, avec un s.');
  if (!add && !del) { if (!g) return miss(); WP.ev(L, 'netgroup', { n: g.n, u: S.tok.u }); return `Nom alias       ${g.n}\nCommentaire     ${g.desc}\n\nMembres\n\n${LINE}\n${g.m.join('\n')}${g.m.length ? '\n' : ''}${OKNET}`; }
  if (!S.tok.el) return sys5(); if (w.length === 1) { const r = add ? WP.groupAdd(L, S.tok, w[0], com ? com.slice(9) : '') : WP.groupDel(L, S.tok, w[0]); return r.err === 'exists' ? bad('Erreur système 1379.\n\nLe groupe local spécifié existe déjà.\n', 'exists') : r.err === 'nogroup' ? miss() : r.err ? bad('Erreur système 1371.\n\nImpossible d\'effectuer cette opération sur des comptes intégrés.\n') : OKNET; }
  for (const n of w.slice(1)) { const r = WP.member(L, S.tok, w[0], n, add); if (r.err === 'nogroup') return miss(); if (r.err === 'nouser') return bad(add ? `Il n'y a pas d'utilisateur global ou de groupe ${n}.\n` : 'Erreur système 1377.\n\nLe nom de compte spécifié n\'est pas membre du groupe.\n', 'vérifie le nom du compte avec net user.'); if (r.err === 'already') return bad('Erreur système 1378.\n\nLe nom de compte spécifié est déjà membre du groupe.\n'); if (r.err === 'notmember') return bad('Erreur système 1377.\n\nLe nom de compte spécifié n\'est pas membre du groupe.\n'); if (r.err) return bad('Erreur système 1371.\n\nImpossible d\'effectuer cette opération sur des comptes intégrés.\n'); } return OKNET;
}
const svcOut = (S, n, on) => { const r = on ? WP.svcStart(S.L, S.tok, n) : WP.svcStop(S.L, S.tok, n), s = r.s; if (r.err === 'nosvc') return nmsg(HM[2185], 2185, 'écris le nom court du service : spooler pour l\'impression.'); if (r.err === 'denied') return sys5(); if (r.err === 'running') return nmsg(HM[2182], 2182); if (r.err === 'stopped') return nmsg(`Le service ${s.d} n'est pas démarré.`, 3521); if (r.err === 'disabled') return bad('Erreur système 1058.\n\nLe service ne peut pas être démarré parce qu\'il est désactivé ou qu\'aucun périphérique activé ne lui est associé.\n', 'son type de démarrage est « Désactivé ». Change-le d\'abord avec sc config.'); if (r.err === 'vital') return bad(`Le service ${s.d} n'a pas pu être arrêté.\n`, 'Windows protège ce service.'); return on ? `Le service ${s.d} démarre.\nLe service ${s.d} a démarré.\n` : `Le service ${s.d} s'arrête.\nLe service ${s.d} a été arrêté.\n`; };
def('net', 'NET USER [compte] [mot de passe | *] [/ADD] [/DELETE] [/ACTIVE:{NO | YES}] [/FULLNAME:"nom"] [/LOGONPASSWORDCHG:YES]\nNET LOCALGROUP [groupe] [compte] [/ADD] [/DELETE]\nNET ACCOUNTS\nNET START [service]\nNET STOP service\nNET HELPMSG numéro', 'Gère les comptes, les groupes locaux et les services.', (S, a) => {
  const k = low(a[0] || ''), r = a.slice(1); if (k === 'user' || k === 'users') return netUser(S, r); if (k === 'localgroup') return netGroup(S, r); if (k === 'stop') return r[0] ? svcOut(S, r.join(' '), false) : bad(SYNTAX);
  if (k === 'start') { if (r[0]) return svcOut(S, r.join(' '), true); return 'Ces services Windows sont lancés :\n\n' + Object.values(S.L.svcs).filter(s => s.st === 'run').map(s => '   ' + s.d).sort().join('\n') + '\n\n' + OKNET; }
  if (k === 'accounts') { const p = S.L.pol, l = (x, v) => pad(x, 63) + v; WP.ev(S.L, 'netaccounts'); return [l('Durée de déconnexion forcée après expiration :', 'Jamais'), l('Durée de vie minimale du mot de passe (jours) :', '0'), l('Durée de vie maximale du mot de passe (jours) :', p.max), l('Longueur minimale du mot de passe :', p.min), l('Nombre d\'anciens mots de passe conservés :', '5'), l('Seuil de verrouillage :', p.lock), l('Durée du verrouillage (min) :', '10'), l('Fenêtre d\'observation du verrouillage (min) :', '10'), l('Rôle de l\'ordinateur :', 'STATION DE TRAVAIL'), OKNET].join('\n'); }
  if (k === 'helpmsg') return HM[r[0]] ? `\n${HM[r[0]]}\n` : bad('Le numéro de message n\'est pas connu du simulateur.'); if (['use', 'view', 'share', 'group', 'config', 'statistics', 'session'].includes(k)) return { err: `[Simulation] « net ${k} » existe dans Windows, mais ce cours ne s'en sert pas.`, code: 1 }; return bad('La syntaxe de cette commande est :\n\nNET\n    [ ACCOUNTS | HELPMSG | LOCALGROUP | START | STOP | USER ]');
});
const MODES = { auto: '2   AUTO_START', demand: '3   DEMAND_START', disabled: '4   DISABLED' };
def('sc', 'SC QUERY [service]              état du service\nSC QC service                   sa configuration\nSC CONFIG service start= auto   démarrage automatique (demand : manuel, disabled : désactivé)\nSC START service\nSC STOP service', 'Interroge et configure les services.', (S, a) => {
  const L = S.L, k = low(a[0] || ''), n = a[1], s = n && WP.svc(L, n), F = (op, c, t, tip) => bad(`[SC] ${op} échec(s) ${c} :\n\n${t}\n`, tip); const st = x => `\nSERVICE_NAME: ${n && x.n === low(n) ? n : x.n}\n${n ? '' : `DISPLAY_NAME: ${x.d}\n`}        TYPE               : ${x.n === 'spooler' ? '110  WIN32_OWN_PROCESS  (interactive)' : '30  WIN32'}\n        STATE              : ${x.st === 'run' ? '4  RUNNING' : '1  STOPPED'}\n${x.st === 'run' ? `                                (${x.vital ? 'NOT_STOPPABLE' : 'STOPPABLE'}, NOT_PAUSABLE, ACCEPTS_PRESHUTDOWN)\n` : ''}        WIN32_EXIT_CODE    : ${x.st === 'run' ? '0  (0x0)' : x.mode === 'disabled' ? '1077  (0x435)' : '0  (0x0)'}\n        SERVICE_EXIT_CODE  : 0  (0x0)\n        CHECKPOINT         : 0x0\n        WAIT_HINT          : 0x0`; const NO = 'Le service spécifié n\'existe pas en tant que service installé.';
  if (k === 'query') { if (!n || /^(type|state)=/i.test(n)) return Object.values(L.svcs).filter(x => x.st === 'run' || low(a.join(' ')).includes('all')).map(st).join('\n'); if (!s) return F('EnumQueryServicesStatus:OpenService', 1060, NO); WP.ev(L, 'scquery', { n: s.n, u: S.tok.u }); return st(s); }
  if (k === 'qc') { if (!s) return F('OpenService', 1060, NO); WP.ev(L, 'scqc', { n: s.n, u: S.tok.u }); return `[SC] QueryServiceConfig réussite(s)\n\nSERVICE_NAME: ${n}\n        TYPE               : 110  WIN32_OWN_PROCESS (interactive)\n        START_TYPE         : ${MODES[s.mode]}\n        ERROR_CONTROL      : 1   NORMAL\n        BINARY_PATH_NAME   : ${s.exe}\n        LOAD_ORDER_GROUP   :\n        TAG                : 0\n        DISPLAY_NAME       : ${s.d}\n        DEPENDENCIES       : RPCSS\n        SERVICE_START_NAME : LocalSystem`; }
  if (k === 'config') { if (!s) return F('OpenService', 1060, NO); const j = low(a.slice(2).join(' ')), m = /^start=\s+(auto|demand|disabled|delayed-auto)$/.exec(j); if (!m) return bad('DESCRIPTION :\n        Modifie l\'entrée d\'un service dans le Registre et dans la base de données des services.\nUTILISATION :\n        sc <serveur> config [nom du service] <option1> <option2>...', 'l\'espace après « start= » est obligatoire : sc config spooler start= auto', 1639); if (WP.svcMode(L, S.tok, n, m[1] === 'delayed-auto' ? 'auto' : m[1]).err) return F('OpenService', 5, DENIED, 'denied'); return '[SC] ChangeServiceConfig réussite(s)'; }
  if (k === 'start' || k === 'stop') { if (!s) return F('StartService: OpenService', 1060, NO); const r = k === 'start' ? WP.svcStart(L, S.tok, n) : WP.svcStop(L, S.tok, n); const M = { denied: [5, DENIED, 'denied'], running: [1056, 'Une instance du service s\'exécute déjà.'], stopped: [1062, 'Le service n\'a pas été démarré.'], disabled: [1058, 'Le service ne peut pas être démarré parce qu\'il est désactivé ou qu\'aucun périphérique activé ne lui est associé.', 'change son type de démarrage avec sc config.'], vital: [1052, 'Le contrôle demandé n\'est pas valide pour ce service.'] }[r.err]; return M ? F(k === 'start' ? 'StartService' : 'ControlService', ...M) : st(s).replace(k === 'start' ? '4  RUNNING' : '1  STOPPED', k === 'start' ? '2  START_PENDING' : '3  STOP_PENDING'); } return bad('DESCRIPTION :\n        SC est un programme de ligne de commande utilisé pour\n        communiquer avec le Gestionnaire de contrôle des services.', 'sc /? montre les formes utiles.');
});

// ===================================================================== icacls : droits sur les dossiers
const longName = (L, n) => ({ Administrateurs: 'BUILTIN\\Administrateurs', Utilisateurs: 'BUILTIN\\Utilisateurs', 'Invités': 'BUILTIN\\Invités', 'Système': 'AUTORITE NT\\Système', 'Utilisateurs authentifiés': 'AUTORITE NT\\Utilisateurs authentifiés', 'Tout le monde': 'Tout le monde' })[n] || `${L.host}\\${n}`;
WP.longName = longName;
const done = (k, e) => `${k} fichiers correctement traités ; échec du traitement de ${e} fichiers`;
def('icacls', 'ICACLS dossier                              affiche les droits\nICACLS dossier /grant groupe:(OI)(CI)M      autorise (F contrôle total, M modification, RX lecture et exécution, R lecture, W écriture)\nICACLS dossier /grant:r groupe:(OI)(CI)RX   remplace le droit déjà donné à ce groupe\nICACLS dossier /remove groupe               retire toutes les lignes de ce groupe\nICACLS dossier /inheritance:d | :r | :e     coupe l\'héritage en copiant, coupe en retirant, rétablit\n\n  (OI)(CI)   le droit s\'applique aussi aux fichiers et aux sous-dossiers.', 'Affiche ou modifie les droits d\'accès des fichiers et des dossiers.', (S, a) => {
  const L = S.L; if (!a.length) return HELP.icacls[1]; const t = a[0], p = P(S, t), n = WP.node(L, p); if (!n) return bad(`${t}: ${MSG.notfound}\n${done(0, 1)}`, 'notfound');
  if (a.length === 1) { const l = WP.aclOf(L, p); if (!l) return `${t} Tout le monde:(F)\n\n${done(1, 0)}`; if (!WP.can(L, S.tok, p, 'r') && !WP.can(L, S.tok, p, 'p')) return bad(`${t}: ${DENIED}\n${done(0, 1)}`, 'denied'); WP.ev(L, 'icacls', { path: p, u: S.tok.u }); const ln = l.map(e => `${longName(L, e.w)}:${e.inh ? '(I)' : ''}${n.d && !e.solo ? '(OI)(CI)' : ''}${e.t === 'D' ? '(DENY)' : ''}(${e.p})`); return `${t} ${ln.join('\n' + ' '.repeat(t.length + 1))}\n\n${done(1, 0)}`; }
  const fail = (x, tip) => bad(`${x}\n${done(0, 1)}`, tip); let mode = null, did = 0;
  for (let i = 1; i < a.length; i++) {
    const x = low(a[i]); if (/^\/(grant(:r)?|deny|remove(:[gd])?)$/.test(x)) { mode = x; continue; } if (/^\/[tcqL]$/i.test(x)) continue;
    if (x.startsWith('/inheritance:')) { const r = WP.inherit(L, S.tok, p, x.slice(13)); if (r.err) return fail(`${t}: ${DENIED}`, 'denied'); did++; continue; } if (x === '/reset') { if (!WP.can(L, S.tok, p, 'p')) return fail(`${t}: ${DENIED}`, 'denied'); delete n.acl; WP.ev(L, 'inherit', { path: p, mode: 'reset', u: S.tok.u }); did++; continue; }
    if (!mode) return bad(`Paramètre non valide "${a[i]}"`, 'icacls /? montre les formes utiles.'); if (mode.startsWith('/remove')) { const r = WP.revoke(L, S.tok, p, a[i]); if (r.err === 'nomap') return fail(`${a[i]}: Le mappage entre les noms de compte et les ID de sécurité n'a pas été effectué.`, 'ce compte ou ce groupe n\'existe pas sur ce PC.'); if (r.err) return fail(`${t}: ${DENIED}`, 'denied'); did++; continue; }
    const m = /^(.+?):((?:\((?:OI|CI|IO|NP)\))*)\(?(F|M|RX|R|W)\)?$/i.exec(a[i]); if (!m) return bad(`Paramètre non valide "${a[i]}"`, 'la forme attendue est nom:(OI)(CI)droit, par exemple Boutique:(OI)(CI)M'); const r = WP.grant(L, S.tok, p, m[1], m[3].toUpperCase(), { type: mode === '/deny' ? 'D' : 'A', replace: mode === '/grant:r', solo: n.d && !/OI/i.test(m[2]) });
    if (r.err === 'nomap') return fail(`${m[1]}: Le mappage entre les noms de compte et les ID de sécurité n'a pas été effectué.`, 'ce compte ou ce groupe n\'existe pas sur ce PC. Un nom avec une espace s\'écrit entre guillemets.'); if (r.err) return fail(`${t}: ${DENIED}`, 'denied'); did++;
  } return `fichier traité : ${t}\n${done(1, 0)}`;
});

// ===================================================================== winget
const WGHELP = 'Gestionnaire de package Windows v1.28\n\nutilisation : winget [<commande>] [<options>]\n\nLes commandes suivantes sont disponibles :\n  install    Installe le package indiqué\n  show       Affiche des informations sur un package\n  search     Trouver et afficher des informations de base sur les packages\n  list       Afficher les packages installés\n  upgrade    Affiche et effectue les mises à niveau disponibles\n  uninstall  Désinstalle le package indiqué';
const wgFind = q => Object.entries(WP.REPO).filter(([id, m]) => [id, m.n, m.tag].some(x => low(x).includes(low(q))));
const LIC = 'La licence d\'utilisation de cette application vous est octroyée par son propriétaire.\nMicrosoft n\'est pas responsable des paquets tiers et n\'accorde pas de licences à ceux-ci.';
def('winget', WGHELP, 'Installe, met à jour et retire des applications.', (S, a) => {
  const L = S.L, k = low(a[0] || ''); if (!k || k === '--help' || k === '-?') return WGHELP; if (k === '--version' || k === '-v') return 'v1.28.190'; let q = null, ver = null, all = false, exact = false; const words = [];
  for (let i = 1; i < a.length; i++) { const x = a[i]; if (['--id', '--name', '-q', '--query', '--moniker'].includes(x)) q = a[++i]; else if (x === '--version' || x === '-v') ver = a[++i]; else if (x === '--all' || x === '-r') all = true; else if (x === '-e' || x === '--exact') exact = true; else if (x === '--source' || x === '-s') i++; else if (/^-/.test(x)) continue; else words.push(x); } if (!q) q = words.join(' ');
  const inst = q && WP.findApp(L, q), src = id => (WP.REPO[id] ? WP.REPO[id].src || 'winget' : ''); const NOPE = 'Aucun package correspondant aux critères d\'entrée n\'a été trouvé.', NOINST = 'Aucun package installé correspondant aux critères d\'entrée n\'a été trouvé.';
  // Les installations modifient tout le PC : hors fenêtre administrateur, Windows demande une confirmation (UAC)
  const elev = go => { if (S.tok.el) return go(S.tok); if (!WP.isAdmin(L, S.tok.u)) return bad('Échec du programme d\'installation avec le code de sortie : 1602', 'ton compte n\'est pas administrateur : Windows refuse d\'installer pour tout le PC.'); return { ask: '[Contrôle de compte d\'utilisateur] Autoriser cette application à apporter des modifications à l\'appareil ? (O/N) : ', then: (T, v) => /^o/i.test(v) ? go({ u: S.tok.u, el: true }) : bad('Échec du programme d\'installation avec le code de sortie : 1602') }; };
  if (k === 'search' || k === 'find') { const l = q ? wgFind(q) : []; WP.ev(L, 'wgsearch', { q }); return l.length ? table(['Nom', 'ID', 'Version', 'Source'], l.map(([id, m]) => [m.n, id, m.v, m.src || 'winget'])) : bad(NOPE, 'essaie un mot plus court, par exemple winget search vlc'); }
  const pick = () => { const l = Object.entries(WP.REPO).filter(([id, m]) => low(id) === low(q) || (!exact && (low(m.n) === low(q) || low(m.tag) === low(q)))); return l[0] || (!exact && wgFind(q).length === 1 ? wgFind(q)[0] : null); };
  if (k === 'show') { const f = q && pick(); if (!f) return bad(NOPE); const [id, m] = f; WP.ev(L, 'wgshow', { id }); return `Trouvé ${m.n} [${id}]\nVersion : ${m.v}\nÉditeur : ${m.pub}\nPage d'accueil : ${m.url}\nLicence : ${m.lic}\nProgramme d'installation :\n  Type d'installateur : exe\n  Taille : ${String(m.sz).replace('.', ',')} Mo`; }
  const down = (id, m) => `Trouvé ${m.n} [${id}] Version ${ver || m.v}\n${LIC}\nTéléchargement en cours ${m.url}\n  ██████████████████████████████  ${m.sz} MB / ${m.sz} MB\nLe code de hachage de l'installation a été vérifié avec succès\nDémarrage du package d'installation...`;
  if (k === 'install' || k === 'add') { if (!q) return bad('Le nom d\'argument requis n\'a pas été fourni : « query »'); const f = pick(); if (!f) { const l = wgFind(q); return l.length ? bad('Plusieurs packages correspondent aux critères d\'entrée. Veuillez affiner l\'entrée.\n' + table(['Nom', 'ID', 'Source'], l.map(([id, m]) => [m.n, id, m.src || 'winget'])), 'recopie l\'ID exact après --id.') : bad(NOPE, 'cherche d\'abord le nom exact avec winget search.'); } const [id, m] = f, h = WP.app(L, id); if (h && WP.vcmp(h.v, m.v) >= 0) return 'Package existant déjà installé trouvé. Tentative de mise à niveau du package installé...\nAucune mise à niveau disponible n\'a été trouvée.\nAucune version de package plus récente n\'est disponible à partir des sources configurées.'; return elev(tok => { WP.setup(L, tok, id, ver); return down(id, m) + '\nInstallé correctement'; }); }
  if (k === 'uninstall' || k === 'remove' || k === 'rm') { if (!q) return bad('Le nom d\'argument requis n\'a pas été fourni : « query »'); if (!inst) return bad(NOINST, 'winget list montre les noms et les ID installés.'); if (inst.sys) return bad('Échec de la désinstallation avec le code de sortie : 93', 'cette application fait partie de Windows.'); return elev(tok => { WP.uninstall(L, tok, inst.id); return `Trouvé ${inst.n} [${inst.id}]\nDémarrage de la désinstallation du package...\nDésinstallé correctement`; }); }
  const rows = l => l.map(x => [x.n, x.id, x.v, WP.REPO[x.id] && WP.vcmp(x.v, WP.REPO[x.id].v) < 0 ? WP.REPO[x.id].v : '', src(x.id)]);
  if (k === 'list' || k === 'ls') { const l = q ? L.apps.filter(x => low(x.n + x.id).includes(low(q))) : L.apps; WP.ev(L, 'wglist', { u: S.tok.u }); return l.length ? table(['Nom', 'ID', 'Version', 'Disponible', 'Source'], rows(l)) : bad(NOINST); }
  if (k === 'upgrade' || k === 'update') { const o = WP.outdated(L); if (!q && !all) { WP.ev(L, 'wgupgrade', {}); return o.length ? table(['Nom', 'ID', 'Version', 'Disponible', 'Source'], rows(o)) + `\n${count(o.length, 'mise à niveau disponible.', 'mises à niveau disponibles.')}` : 'Aucun package installé ne dispose d\'une mise à niveau.'; } const l = all ? o : inst ? o.filter(x => x === inst) : null; if (!l) return bad(NOINST); if (!l.length) return 'Aucune mise à niveau disponible n\'a été trouvée.\nAucune version de package plus récente n\'est disponible à partir des sources configurées.'; return elev(tok => l.map(x => { ver = null; WP.setup(L, tok, x.id); return down(x.id, WP.REPO[x.id]) + '\nInstallé correctement'; }).join('\n\n')); } return bad(`Commande non reconnue : « ${k} »\n\n${WGHELP}`);
});

// ===================================================================== wevtutil : lire les journaux
const LV = { 1: 'Critique', 2: 'Erreur', 3: 'Avertissement', 4: 'Information' };
const LOGS = { system: 'System', 'système': 'System', application: 'Application' };
def('wevtutil', 'WEVTUTIL QE journal [/C:nombre] [/RD:true] [/F:text] [/Q:"requête"]\nWEVTUTIL EL\n\n  qe         lit les événements (query-events) d\'un journal : System ou Application\n  /c:5       cinq événements au plus\n  /rd:true   du plus récent au plus ancien\n  /f:text    en texte lisible (sinon en XML)\n  /q:"*[System[(Level=2)]]"        seulement les erreurs\n  /q:"*[System[(EventID=1000)]]"   seulement ce numéro', 'Lit les journaux d\'événements.', (S, a) => {
  const L = S.L, k = low(a[0] || ''); if (k === 'el' || k === 'enum-logs') return 'Application\nHardwareEvents\nInternet Explorer\nSecurity\nSetup\nSystem\nWindows PowerShell'; if (k !== 'qe' && k !== 'query-events') return HELP.wevtutil[1]; const nm = low(a[1] || ''); if (nm === 'security') return bad(S.tok.el ? '[Simulation] Le journal Security n\'est pas rempli dans ce cours.' : 'Échec de lecture des événements. Accès refusé.', S.tok.el ? '' : 'denied'); const J = LOGS[nm]; if (!J) return bad('Échec de l\'ouverture de la requête d\'événement.\nLe canal spécifié est introuvable.', 'les noms sont System et Application, en anglais.');
  const o = {}; a.slice(2).forEach(x => { const m = /^\/([a-z]+):([\s\S]*)$/i.exec(x); if (m) o[low(m[1])] = m[2]; }); let l = L.log[J].map((e, i) => ({ ...e, i })).sort((x, y) => x.at - y.at || x.i - y.i); if (o.q) { const id = [...o.q.matchAll(/EventID\s*=\s*(\d+)/gi)].map(m => +m[1]), lv = [...o.q.matchAll(/Level\s*=\s*(\d)/gi)].map(m => LV[m[1]]); if (!id.length && !lv.length) return bad('Échec de lecture des événements. La requête spécifiée est non valide.', 'recopie la forme /q:"*[System[(Level=2)]]"'); if (id.length) l = l.filter(e => id.includes(e.id)); if (lv.length) l = l.filter(e => lv.includes(e.lv)); }
  if (/^true$/i.test(o.rd || '')) l.reverse(); if (o.c) l = l.slice(0, +o.c || 0); WP.ev(L, 'wevt', { log: J, ids: l.map(e => e.id), lvs: l.map(e => e.lv), u: S.tok.u }); const iso = t => new Date(t).toISOString().replace('Z', '0000Z');
  return l.map((e, i) => low(o.f) === 'text' ? `Event[${i}]\n  Log Name: ${J}\n  Source: ${e.src}\n  Date: ${iso(e.at)}\n  Event ID: ${e.id}\n  Task: N/A\n  Level: ${e.lv}\n  Opcode: Informations\n  Keyword: Classique\n  User: N/A\n  User Name: N/A\n  Computer: ${L.host}\n  Description: \n${e.msg}\n` : `<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='${e.src}'/><EventID>${e.id}</EventID><Level>${Object.keys(LV).find(x => LV[x] === e.lv)}</Level><TimeCreated SystemTime='${iso(e.at)}'/><Computer>${L.host}</Computer></System></Event>`).join('\n');
});
// Commandes réelles que le cours ne simule pas : le message le dit, au lieu de prétendre qu'elles n'existent pas
const KNOWN = new Set('ipconfig ping tracert nslookup arp netstat robocopy xcopy powershell pwsh runas reg regedit diskpart format chkdsk sfc dism gpupdate gpresult takeown fc comp label path prompt for if call goto setlocal wmic driverquery schtasks msinfo32 mmc control compmgmt.msc devmgmt.msc gpedit.msc mstsc calc mspaint write clip print openfiles cipher ftp ssh curl'.split(' '));
KNOWN.delete('for');

// ===================================================================== adaptateur ENGINE
const session = (L, name) => { const o = (L.terms || {})[name] || {}; const tok = { u: o.as || L.user, el: !!o.el }; L.R[name] = { out: [] }; WP.profile0(L, tok.u); return { L, name, tok, el0: tok.el, cwd: o.cwd || (tok.el ? 'C:\\Windows\\System32' : WP.home(tok.u)), dirs: {}, vars: {}, code: 0, pend: null, noHelpKey: true }; };
WP.profile0 = (L, u) => { if (!WP.node(L, WP.home(u))) WP.profile(L, u); };
const exec = (S, line) => {
  line = String(line == null ? '' : line); let r;
  if (S.pend) { const p = S.pend; S.pend = null; const buf = [], d = finish(S, p.segs, p.i, buf, norm(p.then(S, line.trim()))); r = d.ask ? d : runAll(S, p.segs, p.i + 1, buf, d.pipe); }
  else { if (!line.trim()) return { out: '' }; r = runAll(S, parse(expand(S, line)), 0, [], null); }
  if (S.clear) { S.clear = false; r.clear = true; } return r;
};
const NAMES = { net: ['user', 'localgroup', 'accounts', 'start', 'stop', 'helpmsg'], sc: ['query', 'qc', 'config', 'start', 'stop'], winget: ['search', 'show', 'install', 'list', 'upgrade', 'uninstall'], wevtutil: ['qe', 'el'] };
function complete(S, line) {
  const m = /^(.*?)("[^"]*|\S*)$/s.exec(line), pre = m[1], w = m[2].replace(/^"/, ''), first = !pre.trim(), cmd = low(pre.trim().split(/\s+/)[0] || ''), nth = pre.trim() ? pre.trim().split(/\s+/).length : 0; const hit = l => l.filter(x => low(x).startsWith(low(w)) && low(x) !== low(w)); const q = x => /\s/.test(x) ? `"${x}"` : x;
  if (first && !/[\\.]/.test(w)) { const c = hit([...Object.keys(CMD), ...Object.keys(ALIAS)].sort()); return c.length ? pre + c[0] : null; } if (NAMES[cmd] && nth === 1) { const c = hit(NAMES[cmd]); return c.length ? pre + c[0] : null; }
  const L = S.L, sub = low(pre.trim().split(/\s+/)[1] || ''); let pool = null; if (cmd === 'net' && sub === 'user') pool = Object.values(L.users).map(u => u.n); else if (cmd === 'net' && sub === 'localgroup') pool = nth === 2 ? Object.values(L.groups).map(g => g.n) : Object.values(L.users).map(u => u.n); else if ((cmd === 'net' && /start|stop/.test(sub)) || cmd === 'sc') pool = Object.keys(L.svcs); else if (cmd === 'taskkill') pool = [...new Set(L.procs.map(p => p.n))]; else if (cmd === 'winget') pool = [...Object.keys(WP.REPO), ...L.apps.map(x => x.id)]; if (pool && w && !w.startsWith('/')) { const c = hit(pool); return c.length ? pre + q(c[0]) : null; }
  const i = w.lastIndexOf('\\'), d = i >= 0 ? w.slice(0, i + 1) : '', b = w.slice(i + 1), nd = WP.node(L, P(S, d || '.')); if (!nd || !nd.d) return null; const c = WP.kids(nd).filter(n => !n.h && low(n.n).startsWith(low(b)) && (!/^(cd|chdir|rd|rmdir)$/.test(cmd) || n.d)).sort((x, y) => low(x.n) < low(y.n) ? -1 : 1); if (!c.length) return null; const cur = c.findIndex(n => low(n.n) === low(b)); return pre + q(d + c[(cur + 1) % c.length].n);
}
const ERR = /^(Erreur|Accès refusé|Le chemin d'accès spécifié|Fichier introuvable|Le fichier spécifié|Impossible|La syntaxe d|Un sous-répertoire|Un nom de fichier|est introuvable|'.*' n'est pas reconnu|ou externe, un programme|Le répertoire n'est|Le lecteur spécifié|Échec|Aucun package|\[SC\] .*échec|tar\.exe:|Le nom de répertoire|Raison :|Paramètre non valide|Le compte existe|Le nom d'utilisateur (est|ou)|Le mot de passe ne|Il n'y a pas|Le groupe local|\S+: (Accès|Le (fichier|mappage)))/;
const classify = l => ERR.test(l) ? 'err' : /^ {2}→ Aide : /.test(l) ? 'csuw-t-tip' : /^\[Simulation\]/.test(l) ? 'sys' : /<DIR>/.test(l) ? 'csuw-t-dir' : /(correctement\.?$|^Opération réussie|réussite\(s\)|^Installé|^Désinstallé|a démarré\.$)/.test(l) ? 'okk' : null;
const E = {
  noHelpKey: true, session, exec, complete, classify, help: () => '',
  prompt: S => S.cwd + '>', tabInfo: (L, n) => { const o = (L.terms || {})[n] || {}; return { ok: true, label: o.el ? 'administrateur' : o.as || L.user }; },
  createLab(lab) { const L = WP.world({ ...lab.world, routers: lab.routers }); if (lab.setup) lab.setup(L); L.ev = []; L.R = {}; return L; },
  snapshot(L) { return JSON.stringify(L, (k, v) => k === 'R' ? {} : v); },
  restore(lab, s) { const L = typeof s === 'string' ? JSON.parse(s) : JSON.parse(JSON.stringify(s)); L.R = {}; L.terms = lab.routers || {}; return L; },
  consoles: L => WP.desktop ? [{ id: 'bureau', label: 'Bureau de ' + L.host, url: `https://postes.aurora.local/${L.host}/bureau`, icon: WP.ICO ? WP.ICO.pc : '', mount: WP.desktop }] : [],
};
// Rejoue une solution { terminal: 'lignes' } : même chemin que l'apprenant au clavier
WP.replay = (L, sol, order) => { for (const r of order || Object.keys(sol)) { const S = session(L, r); for (const l of String(sol[r]).split('\n')) exec(S, l); } };
E.api = WP; WP.engine = E; WP.HELP = HELP; WP.def = def; WP.bad = bad; WP.lpad = lpad; WP.pad = pad; WP.CMD = CMD; WP.KNOWN = KNOWN;
})(typeof window !== 'undefined' ? window : globalThis);
