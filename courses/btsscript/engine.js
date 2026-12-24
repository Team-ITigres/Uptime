/* Uptime · Premiers scripts d'administration (BTS SIO SISR) — PowerShell, partie 4/4, puis l'adaptateur window.ENGINE du cours.
   Exécution d'une commande et d'un script .ps1, boucle de la session, complétion, aide en français, relecture façon PSScriptAnalyzer.
   L'adaptateur réunit les deux machines : srv-outils (bash, window.BSX.SH) et ADM-ALT01 (PowerShell, window.BSX.PW), avec la même horloge. */
(function (G) {
'use strict';
const X = G.BSX, SH = X.SH, PW = X.PW, K = PW.core, Q = PW.q;
const { normPath, baseName, fsNode, fsRead, fsList, fsWrite, parentPath } = PW.fs;
const { PSError, parseScript, parse, T, isObj, toStr, Scope, runStatements, evArg, bindArgs, pget, execScriptBody, fmtObj, render, C, DOC_BY_NAME, parseCsvText, ALIASES, checkPolicyForFile, errText, emit, ReturnSignal, ExitSignal, AskSignal } = K;
const HOST = PW.HOST;

// ===================================================================== exécution d'une commande
const notFound = name => new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: name, id: 'CommandNotFoundException' });
const switchesOf = body => new Set((body.params || []).filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
function runCmd(sc, node, input) {
  const S = sc.S; let raw = node.name; if (raw === '__dyn__' && node.dynTarget) { const t = evArg(sc, node.dynTarget); if (t && t.__sb) return execScriptBody(new Scope(S, t.sc || sc, {}), t.body, bindArgs(sc, node), input, 'ScriptBlock'); raw = toStr(t); }
  if (/^hostname(\.exe)?$/i.test(raw)) return [HOST]; if (/^whoami(\.exe)?$/i.test(raw)) return [`aurora\\${PW.USER}`];
  if (/^(pwsh|powershell)(\.exe)?$/i.test(raw)) { const b = bindArgs(sc, node), f = pget(b, 'File') ?? b.pos.find(x => /\.ps1$/i.test(toStr(x))); if (f) return invokeScript(sc, toStr(f), Object.assign({}, node, { args: node.args.slice(node.args.findIndex(a => a.k === 'arg' && /\.ps1$/i.test(String(a.v.v))) + 1) }), input, false); return [/^pwsh/i.test(raw) ? 'PowerShell 7.6.0' : 'Windows PowerShell\nCopyright (C) Microsoft Corporation. Tous droits réservés.']; }
  if (/^(code|notepad)(\.exe)?$/i.test(raw)) return [fmtObj('[Simulation] Ouvre plutôt l\'onglet « Éditeur » : il montre les fichiers des deux machines.')];
  const fn = S.funcs[raw.toLowerCase()];
  if (fn) { const at = S.frame && S.frame.at; try { return execScriptBody(new Scope(S, fn.closure || S.rootScope, {}), fn.body, bindArgs(sc, node, switchesOf(fn.body)), input, fn.name); } finally { if (S.frame) S.frame.at = at; } }
  if (/\.ps1$/i.test(raw) || /^[.\\/]|[A-Za-z]:\\/.test(raw)) { const f = /\.ps1$/i.test(raw) ? raw : raw + '.ps1'; if (/[\\/]/.test(raw) && fsNode(S.L, HOST, f, S.cwd)) return invokeScript(sc, f, node, input, !!node.dotSource); if (/\.ps1$/i.test(raw) && fsNode(S.L, HOST, f, S.cwd)) { const e = notFound(raw); e.here = true; throw e; } }
  const key = ALIASES[raw.toLowerCase()] || raw.toLowerCase(), c = C[key]; if (!c) throw notFound(raw);
  const b = bindArgs(sc, node); S.lastOk = true; if (key !== 'foreach-object') S.stream = false; return c.f(S, b, input, sc) || [];
}
function invokeScript(sc, sp, node, input, dot) {
  const S = sc.S, fp = normPath(S.L, HOST, sp, S.cwd), txt = fsRead(S.L, HOST, fp); if (txt == null) throw notFound(sp);
  if (!S.bypass) checkPolicyForFile(S, fp, txt, baseName(fp)); let body; try { body = parseScript(txt); } catch (e) { e.file = fp; throw e; }
  const b = bindArgs(sc, node, switchesOf(body)), scope = dot ? sc : new Scope(S, S.rootScope, {}); scope.set('PSScriptRoot', parentPath(S.L, HOST, fp), true); scope.set('PSCommandPath', fp, true);
  const rec = { p: fp, by: S.by || 'main', wi: !!pget(b, 'WhatIf'), c: null, params: Object.keys(b.named).filter(k => !k.startsWith('__')) }; PW.ev(S.L, 'run', rec); const ev = S.L.ev[S.L.ev.length - 1];
  const f0 = S.frame; S.frame = { file: fp, at: null }; const e0 = S.errors.length;
  try { const r = execScriptBody(scope, body, b, input, baseName(fp)); ev.c = 0; ev.errs = S.errors.length - e0; if (S.stream) { emit(S, r); return []; } return r; }
  catch (e) { if (e instanceof ExitSignal) { ev.c = e.code; ev.errs = S.errors.length - e0; S.rootScope.set('LASTEXITCODE', e.code); return []; } if (e instanceof PSError && !e.text) { e.text = errText(e, S); ev.c = 1; ev.errs = S.errors.length - e0 + 1; } throw e; }
  finally { S.frame = f0; }
}
Object.assign(K, { runCmd });

// ===================================================================== ce qui s'affiche, dans l'ordre où le script l'a produit
function flush(S) {
  let out = [], objs = [], glue = false; const put = t => { if (glue && out.length) out[out.length - 1] += t; else out.push(t); }; const pour = () => { if (!objs.length) return; const t = render(objs); if (t) put(t); objs = []; glue = false; };
  for (const x of S.side) { if (x && x.o !== undefined) { objs.push(x.o); continue; } pour(); const t = typeof x === 'string' ? x : x.t; put(t); glue = !!(x && x.nn); } pour(); return out.join('\n').replace(/\n+$/, '');
}
function newSession(L, o = {}) { const S = { L, ps: true, name: o.name || HOST, host: HOST, cwd: o.cwd || 'C:\\Scripts', hist: [], errors: [], funcs: {}, side: [], lastOk: true, clear: false, noHelpKey: true, stream: false, tryDepth: 0, more: null, pend: null, by: o.by || 'main', as: o.as || null, mode: 'exec' }; S.rootScope = new Scope(S, null, Object.assign({}, o.vars)); return S; }
// lance un script sans terminal : tâche planifiée, éditeur, essai d'un objectif
K.runFile = (L, o) => {
  const S = newSession(L, { by: o.by, as: o.as, cwd: o.cwd || (o.by === 'task' ? 'C:\\Windows\\System32' : 'C:\\Scripts') }); S.bypass = o.bypass; S.ask = o.by === 'task' ? null : { given: o.given || [], i: 0 }; S.stream = true; if (o.trace) S.tr = { S: [], len: () => flush(S).length };
  const keep = S.ask ? X.freeze(L) : null; const line = `& '${o.p.replace(/'/g, "''")}' ${o.line || ''}`; let code = 0; L.now += o.by === 'task' ? 0 : 1000;
  try { S.stream = true; for (const st of parse(line)) runTop(S, st); const r = S.rootScope.get('LASTEXITCODE'); if (r != null) code = r; } catch (e) { if (e instanceof AskSignal) { X.thaw(L, keep); return { out: flush(S), ask: e.q, secret: e.secret, T: S.tr }; } const pe = e instanceof PSError ? e : new PSError(String((e && e.message) || e)); S.side.push({ t: pe.text || errText(pe, S) }); code = 1; }
  if (S.tr) S.tr.S.push({ ln: 0, end: true, vars: S.tr.S.length ? S.tr.S[S.tr.S.length - 1].vars : {}, out: flush(S).length }); return { out: flush(S), code, T: S.tr, S };
};
function runTop(S, st) { try { emit(S, K.runStatement(S.rootScope, st)); } catch (e) { if (e instanceof ExitSignal) { S.rootScope.set('LASTEXITCODE', e.code); return; } if (e instanceof ReturnSignal) { emit(S, e.val || []); return; } throw e; } }

// ===================================================================== aide en français, à côté du message d'origine
const AIDES = [
  [/running scripts is disabled/, () => 'cette machine refuse tous les scripts. Get-ExecutionPolicy montre la règle ; RemoteSigned accepte ceux que tu écris.'],
  [/is not digitally signed/, () => 'ce fichier vient d\'Internet ou d\'un message : Windows l\'a marqué. Lis-le en entier. S\'il est sain, Unblock-File retire la marque.'],
  [/The term '([^']+)' is not recognized/, m => /\.ps1$/i.test(m[1]) && !/[\\/]/.test(m[1]) ? `pour lancer un script du dossier où tu es, écris .\\${m[1]}. Le point désigne « ici ».` : /^(sudo|chmod|useradd|crontab|grep|nano)$/i.test(m[1]) ? `${m[1]} est une commande Linux. Ici, tu es dans PowerShell, sur ADM-ALT01.` : /^\w+$/.test(m[1]) ? `« ${m[1]} » n'est pas une commande. Si c'est une variable, il manque le $ devant.` : 'vérifie l\'orthographe : un verbe, un tiret, un nom au singulier. Get-Command *mot* aide à chercher.'],
  [/missing the terminator/, () => 'un guillemet ouvert n\'est jamais fermé.'], [/Missing closing '\}'/, () => 'un bloc { n\'est jamais refermé. Compte les accolades.'], [/Unexpected token '(.*?)'/, m => `PowerShell ne s'attendait pas à trouver « ${m[1]} » ici. Le problème est souvent juste avant.`],
  [/specified account already exists/, () => 'ce compte existe déjà. Un bon script cherche d\'abord avec Get-ADUser -Filter.'], [/password does not meet/, () => 'le compte est créé, mais désactivé : il faut un mot de passe d\'au moins 12 caractères, avec majuscules, minuscules et chiffres ou signes.'], [/Directory object not found/, () => 'le chemin de l\'unité d\'organisation (-Path) est faux. Recopie-le depuis Get-ADOrganizationalUnit -Filter *.'],
  [/Cannot find an object with identity: '([^']*)'/, m => m[1] ? `« ${m[1]} » n'existe pas dans l'annuaire. Pour vérifier sans erreur : Get-ADUser -Filter "SamAccountName -eq '${m[1]}'".` : 'la valeur est vide : la colonne du CSV a-t-elle le bon nom, et le bon -Delimiter ?'],
  [/Insufficient access rights/, () => 'le compte qui exécute n\'a pas de droits dans l\'annuaire. SYSTEM commande ce PC, pas le domaine.'], [/Cannot convert value "" to type/, () => 'la valeur est vide. La colonne du CSV a-t-elle ce nom exact, et le fichier le séparateur annoncé par -Delimiter ?'], [/not recognized as a valid DateTime/, () => '[datetime] lit mois/jour/année. Écris les dates en année-mois-jour : 2027-09-30.'], [/type "System.Security.SecureString"/, () => 'un mot de passe ne se donne pas en texte simple. Utilise Read-Host -AsSecureString.'],
  [/NonInteractive mode/, () => 'personne n\'est devant l\'écran pour répondre : un script planifié ne pose pas de question.'], [/Could not find file|Cannot find path/, () => 'ce chemin n\'existe pas. Vérifie avec Test-Path ou Get-ChildItem.'], [/Cannot create a file when that file already exists/, () => 'une tâche porte déjà ce nom. -Force la remplace.'], [/already exists/, () => 'ce nom est déjà pris.'], [/null-valued expression/, () => 'la variable est vide : elle n\'a jamais été remplie, ou la recherche n\'a rien trouvé.'],
];
const aide = out => { for (const [re, f] of AIDES) { const m = re.exec(out); if (m) return '(aide) ' + f(m); } return null; };

// ===================================================================== la session interactive
function session(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; const S = newSession(L, { name, vars: L.psVars }); S.hist = (L.psHistory || []).slice(); S.cwd = (L.ui && L.ui.pscwd) || S.cwd; return S; }
function keepVars(S) { const o = {}; for (const [k, v] of Object.entries(S.rootScope.v)) { if (v && (v.__sb || v.__t === 'PSCmdlet' || v.__t === 'SecureString')) continue; if (v === null || typeof v !== 'object') o[k] = v; } S.L.psVars = o; S.L.ui.pscwd = S.cwd; }
const open = (src, e) => /@['"]\s*$/.test(src) || (/missing the terminator|missing terminator|Missing closing|Missing '\)'|empty pipe element/.test(e.message) && (/terminator/.test(e.message) || e.pos == null || e.pos >= src.trimEnd().length));
function exec(S, line) {
  const L = S.L; let src = String(line == null ? '' : line); const R = L.R[S.name] = L.R[S.name] || { out: [] }; R.out = []; const help = t => { const h = aide(t); if (h) R.out.push(h); };
  if (S.pend) { const p = S.pend; S.pend = null; return run(p.src, p.ast, [...p.given, src], p.len); }
  if (S.more != null) src = S.more + '\n' + src; if (!src.trim()) { S.more = null; return { out: '' }; } L.now += 2000;
  let ast; try { ast = parse(src); } catch (e) { if (e instanceof PSError && open(src, e)) { S.more = src; return { out: '', ask: '>> ' }; } S.more = null; S.hist.push(src); S.lastOk = false; const t = errText(e, S); help(t); return { out: t }; }
  S.more = null; S.hist.push(src); L.psHistory = (L.psHistory || []).concat(src).slice(-120); return run(src, ast, [], 0);
  function run(src, ast, given, printed) {
    const keep = /\.ps1|read-host|&/i.test(src) ? X.freeze(L) : null, vars = Object.assign({}, S.rootScope.v); S.side = []; S.clear = false; S.stream = true; S.tryDepth = 0; S.ask = { given, i: 0 }; S.frame = null; let bad = '';
    try { for (const st of ast) runTop(S, st); } catch (e) {
      if (e instanceof AskSignal && keep) { const o = flush(S); X.thaw(L, keep); S.rootScope.v = vars; S.pend = { src, ast, given, len: o.length + (o ? 1 : 0) }; return { out: o.slice(printed).replace(/^\n/, ''), ask: e.q, secret: e.secret || undefined }; }
      const pe = e instanceof PSError ? e : new PSError(e && e.isAsk ? 'Read-Host doit être seul sur sa ligne, ou dans un script.' : String((e && e.message) || e)); if (!(e instanceof PSError)) console.error(e); S.errors.push(pe); S.lastOk = false; S.side.push({ t: bad = pe.text || errText(pe, S) }); if (pe.here) bad = `The term '${pe.cmd}' is not recognized`; }
    S.stream = false; const full = flush(S); let out = full; if (given.length) { out = full.slice(printed); const nl = out.indexOf('\n'); out = nl < 0 ? '' : out.slice(nl + 1); }
    (L.st.pl = L.st.pl || []).push({ l: src, e: S.errors.length }); if (L.st.pl.length > 200) L.st.pl.shift(); keepVars(S); help(aide(bad) ? bad : out); if (S.transcript) { fsWrite(L, HOST, S.transcript, fsRead(L, HOST, S.transcript) + `PS ${S.cwd}> ${src}\n${out}${out ? '\n' : ''}`); if (S.stopTr) S.transcript = S.stopTr = null; }
    return { out: decorate(out), clear: S.clear || undefined };
  }
}
const prompt = S => `PS ${S.cwd}> `;
function complete(S, line) {
  if (S.pend || S.more != null) return null; const m = /(^|[\s|;({'"])([-$]?[\w.\\/:~-]*)$/.exec(line || ''); if (!m) return null; const frag = m[2], head = line.slice(0, line.length - frag.length); let cands = [];
  if (frag.startsWith('$')) cands = [...new Set(Object.keys(S.rootScope.v).concat(['true', 'false', 'null', 'PSVersionTable', 'HOME']))].map(v => '$' + v);
  else if (/^-[A-Za-z]*$/.test(frag)) { const cm = /([A-Za-z]+-[A-Za-z]+)(?![\s\S]*\|)[^|]*$/.exec(head), k = cm && cm[1].toLowerCase(), syn = (DOC_BY_NAME[k] && DOC_BY_NAME[k].syn) || (C[k] && C[k].help.syn) || ''; cands = [...new Set((syn.match(/-[A-Z][A-Za-z]+(?=[\s\]])/g) || []).concat(cm ? ['-ErrorAction'] : ['-eq', '-ne', '-gt', '-lt', '-like', '-and', '-or', '-not']))]; }
  else if (/[\\/]|^[A-Za-z]:|^\./.test(frag)) { const i = Math.max(frag.lastIndexOf('\\'), frag.lastIndexOf('/')), dir = i >= 0 ? frag.slice(0, i + 1) : ''; cands = fsList(S.L, HOST, dir || '.', S.cwd, false).map(n => dir + baseName(n.path) + (n.t === 'd' ? '\\' : '')); }
  else cands = Object.values(C).map(c => c.name).concat(Object.values(S.funcs).map(f => f.name));
  cands = cands.filter(c => c.toLowerCase().startsWith(frag.toLowerCase())).sort(); if (!cands.length) return null; if (cands.length === 1) return head + cands[0] + (/\\$/.test(cands[0]) ? '' : ' '); let pre = cands[0]; for (const c of cands) while (!c.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1); return pre.length > frag.length ? head + pre : null;
}
// en-têtes de tableau : repérés par un espace sans chasse, invisible, pour la couleur
const HD = '\u200b';
function decorate(out) { if (!out || out.indexOf('\n-') < 0 && out.indexOf('\n ') < 0) return out; const ls = out.split('\n'); for (let i = 1; i < ls.length; i++) { if (!/^[ -]*-[ -]*$/.test(ls[i]) || !ls[i - 1].trim() || ls[i - 1].startsWith(HD)) continue; ls[i - 1] = HD + ls[i - 1]; ls[i] = HD + ls[i]; } return ls.join('\n'); }
function classify(t) { if (/^\(aide\)/.test(t)) return 'bsx-aide'; if (/^\[Simulation\]/.test(t)) return 'sys'; if (t.startsWith(HD)) return 'pshd'; if (/^(ParserError:|Line \||\s+\d+ \|  |\s+\| |[A-Z][A-Za-z]+-[A-Za-z]+: |(RuntimeException|Exception|InvalidOperation): |Check the spelling of|\S+: The term ')/.test(t)) return 'pserr'; if (/^(What if: |WARNING: |VERBOSE: )/.test(t)) return 'bsx-warn'; return 'bsx-n'; }

// ===================================================================== relecture d'un script : quelques règles de PSScriptAnalyzer
function lint(src) {
  const out = [], add = (ln, col, end, code, lvl, msg, fr) => out.push({ ln, col, end, code, lvl, msg, fr }); try { parseScript(src); } catch (e) { const at = Math.min(e.pos || 0, src.length), ln = src.slice(0, at).split('\n').length; add(ln, 1, Math.max(2, (src.split('\n')[ln - 1] || '').length + 1), 'ParserError', 'error', e.message, (aide(e.message) || '(aide) La structure du script est cassée.').slice(7)); return out; }
  const used = {}, set = {}; src.split('\n').forEach((l0, i) => { const l = l0.replace(/(^|\s)#.*$/, ''); let m;
    if ((m = /ConvertTo-SecureString\s+(?:-String\s+)?(['"])/i.exec(l)) || (m = /\$\w*(?:mdp|motdepasse|password|pwd)\w*\s*=\s*(['"])[^'"]+\1/i.exec(l))) add(i + 1, m.index + 1, l.length + 1, 'PSAvoidUsingConvertToSecureStringWithPlainText', 'error', 'File uses ConvertTo-SecureString with plaintext.', 'Mot de passe écrit en clair : toute personne qui lit ce fichier le connaît. Demande-le avec Read-Host -AsSecureString.');
    for (const a of l.matchAll(/(?:^|[|;{(]\s*|^\s+)(%|\?|ls|dir|cat|gc|echo|cp|rm|del|cd|select|where|sort|ft|fl)(?=\s)/g)) { const full = C[ALIASES[a[1]]]; if (full) { const c = a.index + a[0].length - a[1].length + 1; add(i + 1, c, c + a[1].length, 'PSAvoidUsingCmdletAliases', 'warning', `'${a[1]}' is an alias of '${full.name}'. Alias can introduce possible problems and make scripts hard to maintain.`, `Écris le nom complet, ${full.name} : le script sera lu par d'autres.`); } }
    if (/\bcatch\s*\{\s*\}/.test(l)) add(i + 1, l.indexOf('catch') + 1, l.length + 1, 'PSAvoidUsingEmptyCatchBlock', 'warning', 'Empty catch block is used.', 'Ce catch vide cache les erreurs. Écris au moins une ligne dans le journal.');
    if ((m = /\bif\s*\(\s*\$\w+(?:\.\w+)*\s*=\s*[^=]/.exec(l))) add(i + 1, m.index + 1, m.index + m[0].length + 1, 'PSPossibleIncorrectUsageOfAssignmentOperator', 'warning', 'Did you mean to use the assignment operator \'=\'? The equality operator in PowerShell is \'eq\'.', 'Un seul = donne une valeur. Pour comparer, écris -eq.');
    if ((m = /^\s*\$(\w+)\s*=(?!=)/.exec(l))) set[m[1].toLowerCase()] = set[m[1].toLowerCase()] || [i + 1, m[1], l.indexOf('$') + 1]; for (const v of l.replace(/^\s*\$\w+\s*=(?!=)/, '').matchAll(/[$@](?:\{)?(\w+)/g)) used[v[1].toLowerCase()] = 1; });
  for (const k in set) if (!used[k] && !/^(erroractionpreference|whatifpreference|null)$/.test(k)) add(set[k][0], set[k][2], set[k][2] + set[k][1].length + 1, 'PSUseDeclaredVarsMoreThanAssignments', 'warning', `The variable '${set[k][1]}' is assigned but never used.`, `$${set[k][1]} est remplie, mais jamais lue. Faute de frappe plus loin ?`);
  return out.sort((a, b) => a.ln - b.ln || a.col - b.col);
}
Object.assign(PW, { shell: { session, exec, prompt, complete, classify, C, ALIASES, parseCsvText }, lint, aide, runFile: K.runFile });

// ===================================================================== lecture de l'état par les objectifs, des deux côtés
const clone = L => { const M = SH.unpack({}, JSON.parse(JSON.stringify(SH.pack(L)))); PW.attach(M, JSON.parse(JSON.stringify(X.packWin(L)))); return M; };
const api = X.api = Object.assign({}, SH.api, {
  wfile: (L, p) => fsRead(L, HOST, p), wnode: (L, p) => fsNode(L, HOST, p), adUser: (L, id) => Q.adUser(L, id), inGroup: (L, g, id) => { const a = Q.adGroup(L, g), u = Q.adUser(L, id); return !!(a && u && a.members.some(d => d.toLowerCase() === u.dn.toLowerCase())); }, sais: L => L.ad.users.filter(u => u.dn.endsWith(PW.OU_SAIS)),
  task: (L, name) => L.hosts[HOST].tasks.find(t => t.TaskName.toLowerCase() === name.toLowerCase()) || null, tasks: L => L.hosts[HOST].tasks, wev: (L, k, f) => (L.ev || []).filter(e => e.k === k && (!f || f(e))), wruns: (L, p, f) => (L.ev || []).filter(e => e.k === 'run' && e.p.toLowerCase() === p.toLowerCase() && (!f || f(e))), pran: (L, re) => (L.st.pl || []).some(x => re.test(x.l)), clone,
  trial: (L, line, o = {}) => { const M = clone(L); if (o.before) o.before(M); const r = SH.runAs(M, 'srv-outils', o.user || 'alternant', line); return { out: r.out, code: r.code, L: M }; },
  wtrial: (L, p, o = {}) => { const M = clone(L); if (o.before) o.before(M); const r = K.runFile(M, { p, line: o.line, by: o.by || 'essai', as: o.as, given: o.given }); return { out: r.out, code: r.code, ask: r.ask, errs: r.S ? r.S.errors.length : 1, L: M }; },
});

// ===================================================================== le contrat de l'application
const isPS = n => n === HOST, eng = S => (S && S.ps ? PW.shell : SH.shell);
function createLab(spec) { const L = SH.createLab(spec); PW.init(L, spec); return L; }
const snapshot = L => JSON.stringify(Object.assign(SH.pack(L), { win: X.packWin(L) }));
function restore(spec, snap) { const o = typeof snap === 'string' ? JSON.parse(snap) : snap; const L = SH.unpack(spec, o); PW.attach(L, o.win || {}); return L; }
const clockOf = L => { const d = new Date(L.wnow), J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], M = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']; return `${J[d.getUTCDay()]} ${d.getUTCDate()} ${M[d.getUTCMonth()]}, ${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`; };
X.clockOf = clockOf;
const tabInfo = (L, n) => isPS(n) ? { ok: true, label: 'PowerShell 7.6 · Windows 11' } : { ok: !Object.values(L.H['srv-outils'].svc).some(s => s.active === 'failed'), label: 'bash · Debian 13' };
const legend = '<span class="full">machine en service</span><span class="idle">hors de la mission</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}), jobs = SH.cron.cronJobs(L.H['srv-outils']).filter(j => !/run-parts/.test(j.cmd)).length, tk = L.hosts[HOST].tasks.length, nx = SH.api.users(L).length, ns = api.sais(L).length;
  const box = (n, x, os, l1, l2) => { const on = tabs.includes(n); return `<g class="bsx-tn ${on ? 'up' : 'idle'} ${sel === n ? 'here' : ''}" ${on ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}><rect x="${x - 125}" y="92" width="250" height="136" rx="16" class="bsx-tbox"/><rect x="${x - 107}" y="110" width="34" height="42" rx="5" class="bsx-tsrv"/><text x="${x - 90}" y="137" class="bsx-tps" text-anchor="middle">${isPS(n) ? '&gt;_' : '$'}</text><text x="${x - 62}" y="127" class="bsx-tnm">${esc(n)}</text><text x="${x - 62}" y="148" class="bsx-tip">${os}</text><path d="M${x - 107} 166h214" class="bsx-tsep"/><text x="${x - 107}" y="188" class="bsx-tsub">${l1}</text><text x="${x - 107}" y="210" class="bsx-tsub">${l2}</text></g>`; };
  const s = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  svg.innerHTML = `<path d="M285 160H475" class="bsx-tl"/><text x="380" y="148" class="bsx-tsub" text-anchor="middle">réseau d'Aurora</text>${box('srv-outils', 160, 'Debian 13 · bash', s(nx, 'compte Linux', 'comptes Linux'), s(jobs, 'tâche cron', 'tâches cron'))}${box(HOST, 600, 'Windows 11 · PowerShell', s(ns, 'saisonnier dans l\'annuaire', 'saisonniers dans l\'annuaire'), s(tk, 'tâche planifiée', 'tâches planifiées'))}<text x="380" y="52" class="bsx-tck" text-anchor="middle">${clockOf(L)}</text><text x="380" y="272" class="bsx-tsub" text-anchor="middle">Les deux machines partagent la même heure. sleep et Start-Sleep la font avancer.</text>`;
}
const engine = X.engine = {
  session: (L, n) => (isPS(n) ? PW.shell : SH.shell).session(L, n), exec: (S, l) => eng(S).exec(S, l), prompt: S => eng(S).prompt(S), complete: (S, l) => eng(S).complete(S, l), writeText: (S, f, v) => { if (S.ps) throw Error('nano est un éditeur de Linux'); return SH.shell.writeText(S, f, v); },
  classify: t => (/^(\(aide\)|\[Simulation\])/.test(t) || t.startsWith(HD) || /^(ParserError:|Line \||\s+\d+ \|  |\s+\| |[A-Z][A-Za-z]+-[A-Za-z]+: |(RuntimeException|Exception|InvalidOperation): |Check the spelling of|What if: |WARNING: |VERBOSE: |\S+: The term ')/.test(t) ? classify(t) : SH.shell.classify(t)),
  tabInfo, noHelpKey: true, help: () => SH.HELP };
G.ENGINE = Object.assign({}, engine, { createLab, snapshot, restore, legend, drawTopo, api, consoles: L => { const all = X.consoleDefs ? X.consoleDefs(L) : [], want = L && L.spec && L.spec.consoles; return want ? all.filter(c => want.includes(c.id)) : all; } });
Object.assign(X, { createLab, snapshot, restore });
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
