/* Uptime · PowerShell — moteur, partie 4/4 : interpréteur PowerShell 7.5 pédagogique + adaptateur officiel G.ENGINE.
   Supporte : pipeline d'objets typés, variables/portées, tableaux, hashtables, PSCustomObject, splatting @params,
   if/elseif/else, foreach, for, while, switch, try/catch/finally, throw, return, fonctions avancées
   ([CmdletBinding(SupportsShouldProcess)], param([Parameter(Mandatory,ValueFromPipeline)][ValidateSet(...)])),
   invocation de scripts .ps1/.psm1 avec vérification ExecutionPolicy + signature Authenticode,
   remoting WinRM & SSH (New-PSSession, Enter-PSSession, Invoke-Command), module ActiveDirectory,
   Microsoft Graph PowerShell SDK, SecretManagement, JEA, ScheduledTasks, CSV/JSON/HTML et topologie SVG.
   Ce fichier : exécution d'une commande (runCmd), boucle exec, session, prompt, complétion, topologie,
   API d'inspection et cycle de vie. Le reste du moteur est dans engine-lang.js, engine-cmdlets.js et engine-admin.js. */
(function (G) {
'use strict';
const PW = G.PW;
const { isWinHost, normPath, baseName, fsNode, fsRead, fsList } = PW.fs;
const Q = PW.q;
const K = PW.core;
const {
  PSError, parseScript, parse, isObj, toStr, Scope, hostOf, runStatement, evArg, bindArgs, pget, execScriptBody,
  fmtObj, render, C, DOC_BY_NAME, parseCsvText, ALIASES, checkPolicyForFile, errText
} = K;

function runCmd(sc, node, input) {
  const S = sc.S;
  let rawName = node.name;
  if (rawName === '__dyn__' && node.dynTarget) {
    rawName = toStr(evArg(sc, node.dynTarget));
  }

  // Restriction JEA si la session courante est sur un endpoint JEA restreint
  if (S.jeaConfig) {
    const check = PW.simulateJeaCheck(S.L, S.host, S.jeaConfig, 'lea.martin', rawName);
    if (!check.ok && check.reason === 'CommandNotVisible') {
      throw new PSError(`The term '${rawName}' is not recognized as the name of a cmdlet, function, script file, or operable program in constrained JEA session '${S.jeaConfig}'.`, { cmd: rawName, id: 'CommandNotFoundException' });
    }
  }

  // Commandes système simples utiles en remoting multi-OS
  if (/^hostname$/i.test(rawName)) return [S.host.toLowerCase()];
  if (/^whoami$/i.test(rawName)) return [isWinHost(S.L, S.host) ? `aurora\\${S.L.me}` : 'quentin'];
  const notFound = name => new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: name, id: 'CommandNotFoundException' });
  if (/^uname$/i.test(rawName)) {
    const h = hostOf(S);
    if (h.os.platform !== 'Unix') throw notFound(rawName);
    return [node.args.length ? `Linux ${S.host.toLowerCase()} ${h.os.version}-amd64 GNU/Linux` : 'Linux'];
  }
  // systemctl (systemd) sur les hôtes Linux : sortie texte et code de sortie dans $LASTEXITCODE
  if (/^systemctl$/i.test(rawName)) {
    const h = hostOf(S);
    if (h.os.platform !== 'Unix') throw notFound(rawName);
    const args = (node.args || []).map(a => a.k === 'param' ? '-' + a.n + (a.v !== undefined ? ':' + toStr(evArg(sc, a.v)) : '') : a.k === 'arg' ? toStr(evArg(sc, a.v)) : '');
    const verb = (args.find(a => !a.startsWith('-')) || '').toLowerCase();
    const units = args.filter(a => !a.startsWith('-')).slice(1).map(u => u.replace(/\.service$/i, ''));
    const quiet = args.includes('--quiet') || args.includes('-q');
    const svc = u => (h.services || []).find(x => x.Name.toLowerCase() === u.toLowerCase());
    let out = [], code = 0;
    if (verb === 'is-active' || verb === 'is-enabled') {
      if (!units.length) { out = ['Too few arguments.']; code = 1; }
      for (const u of units) {
        const x = svc(u);
        const st = verb === 'is-active'
          ? (x ? (x.Status === 'Running' ? 'active' : 'inactive') : 'inactive')
          : (x ? (x.StartType === 'Disabled' ? 'disabled' : 'enabled') : 'not-found');
        if (!/^(active|enabled)$/.test(st)) code = verb === 'is-active' ? 3 : 1;
        if (!quiet) out.push(st);
      }
    } else {
      out = [`Unknown command verb '${verb}'.`]; code = 1;
    }
    PW.ev(S.L, 'native', { host: S.host, cmd: 'systemctl ' + args.join(' '), code });
    S.rootScope.set('LASTEXITCODE', code);
    S.lastOk = code === 0;
    return out;
  }
  if (/^pwsh(\.exe)?$/i.test(rawName)) {
    const b = bindArgs(sc, node);
    const f = pget(b, 'File') ?? b.pos.find(x => /\.ps1$/i.test(toStr(x)));
    if (f) return invokeScriptFile(sc, toStr(f), node, input, false);
    return ['PowerShell 7.5.4'];
  }

  // 1. Fonction utilisateur ou de module importé ?
  const fn = S.funcs[rawName.toLowerCase()];
  if (fn) {
    const extraSw = new Set((fn.body.params || []).filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
    const b = bindArgs(sc, node, extraSw);
    const fnScope = new Scope(S, fn.closure || S.rootScope, {});
    return execScriptBody(fnScope, fn.body, b, input, fn.name);
  }

  // 2. Fichier script .ps1 ?
  if (/\.ps1$/i.test(rawName) || /^[.\\/]|[A-Za-z]:\\/.test(rawName)) {
    const candidate = /\.ps1$/i.test(rawName) ? rawName : rawName + '.ps1';
    if (fsNode(S.L, S.host, candidate, S.cwd)) {
      return invokeScriptFile(sc, candidate, node, input, !!node.dotSource);
    }
  }

  // 3. Cmdlet intégrée ou alias
  const key = ALIASES[rawName.toLowerCase()] || rawName.toLowerCase();
  const c = C[key];
  if (!c) {
    if (/^(exit|logout)$/i.test(rawName)) {
      if (S.remoteStack.length) return C['exit-pssession'].f(S);
      return [fmtObj('[Simulation] La session principale ADM-QL01 reste active.')];
    }
    throw new PSError(`The term '${rawName}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: rawName, id: 'CommandNotFoundException' });
  }
  // Cmdlets propres à Windows : absentes de PowerShell 7 sous Linux (WEB01)
  if (WIN_ONLY.has(key) && !isWinHost(S.L, S.host)) throw notFound(rawName);
  const b = bindArgs(sc, node);
  S.lastOk = true;
  return c.f(S, b, input, sc) || [];
}
const WIN_ONLY = new Set(['get-service', 'start-service', 'stop-service', 'restart-service', 'set-service', 'get-ciminstance', 'get-scheduledtask', 'register-scheduledtask']);

function invokeScriptFile(sc, scriptPath, node, input, dotSource) {
  const S = sc.S;
  const fp = normPath(S.L, S.host, scriptPath, S.cwd);
  const txt = fsRead(S.L, S.host, fp, S.cwd);
  if (txt == null) throw new PSError(`The term '${scriptPath}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: scriptPath, id: 'CommandNotFoundException' });
  checkPolicyForFile(S, fp, txt, scriptPath);
  const body = parseScript(txt);
  const extraSw = new Set((body.params || []).filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
  const b = bindArgs(sc, node, extraSw);
  const dir = PW.fs.parentPath(S.L, S.host, fp);
  const targetScope = dotSource ? sc : new Scope(S, S.rootScope, {});
  targetScope.set('PSScriptRoot', dir, true);
  targetScope.set('PSCommandPath', fp, true);
  PW.ev(S.L, 'run-script', { host: S.host, path: fp, dotSource, whatIf: !!pget(b, 'WhatIf') });
  return execScriptBody(targetScope, body, b, input, baseName(fp));
}

// ===================================================================== boucle exec(S, line)
function syncSessionToLab(S) {
  // Persister les variables sérialisables de rootScope dans S.L.psVars pour snapshot/restore & partage console
  const out = {};
  for (const [k, v] of Object.entries(S.rootScope.v)) {
    if (v && v.__sb) continue;
    if (isObj(v) && v.__t === 'PSCmdlet') continue;
    try { JSON.stringify(v); out[k] = v; } catch (e) { /* ignorer objets circulaires */ }
  }
  S.L.psVars = out;
}

function exec(S, line) {
  let src = String(line == null ? '' : line);
  if (S.here) {
    if (src === '#annuler') { delete S.here; return { out: 'Saisie annulée.' }; }
    S.here.lines.push(src);
    if (src.trimEnd() !== S.here.end) return { out: '' };
    src = S.here.lines.join('\n');
    delete S.here;
  } else if (!src.includes('\n') && /(?:^|\s)@['"]$/.test(src)) {
    S.here = { lines: [src], end: src.slice(-1) + '@' };
    return { out: '' };
  }
  if (!src.trim()) return { out: '' };
  S.hist.push(src);
  S.L.psHistory = (S.L.psHistory || []).concat([src]).slice(-250);
  S.clear = false;
  S.sideOut = [];
  S.sideErr = [];

  let ast;
  try {
    ast = parse(src);
  } catch (e) {
    S.errors.push(e);
    S.lastOk = false;
    return { out: errText(e), err: true };
  }

  const outs = [];
  try {
    for (const st of ast) {
      const r = runStatement(S.rootScope, st);
      if (S.sideOut.length) { outs.push(S.sideOut.join('\n')); S.sideOut = []; }
      if (S.sideErr.length) { outs.push(S.sideErr.join('\n')); S.sideErr = []; }
      if (st.k !== 'assign' && st.k !== 'func' && st.k !== 'inc' && r && r.length) {
        const txt = render(r);
        if (txt) outs.push(txt);
      }
    }
    syncSessionToLab(S);
  } catch (e) {
    const pe = e instanceof PSError ? e : new PSError(e && e.message ? e.message : String(e));
    S.errors.push(pe);
    S.lastOk = false;
    if (S.sideOut.length) outs.push(S.sideOut.join('\n'));
    if (S.sideErr.length) outs.push(S.sideErr.join('\n'));
    outs.push(errText(pe));
    syncSessionToLab(S);
    return { out: outs.filter(Boolean).join('\n'), err: true, clear: S.clear || undefined };
  }

  const out = outs.filter(Boolean).join('\n').replace(/\n+$/, '');
  return { out, clear: S.clear || undefined };
}

// ===================================================================== session, prompt, complétion Tab, coloration, topologie SVG
function session(L, routerName) {
  L.R = L.R || {};
  L.R[routerName] = L.R[routerName] || { out: [] };
  if (L._mainSession && routerName === 'ADM-QL01') return L._mainSession;
  const hostKey = Object.keys(L.hosts).find(k => k.toLowerCase() === String(routerName || 'ADM-QL01').toLowerCase()) || 'ADM-QL01';
  const h = L.hosts[hostKey];
  const S = {
    L,
    name: routerName || hostKey,
    host: hostKey,
    cwd: isWinHost(L, hostKey) ? 'C:\\Scripts' : h.home,
    remoteStack: [],
    jeaConfig: null,
    sessions: [],
    nextSessId: 0,
    hist: (L.psHistory || []).slice(),
    errors: [],
    funcs: {},
    userModules: {},
    sideOut: [],
    sideErr: [],
    lastOk: true,
    clear: false,
    noHelpKey: true,
  };
  S.rootScope = new Scope(S, null, Object.assign({}, L.psVars || {}));
  if (hostKey === 'ADM-QL01') L._mainSession = S;
  return S;
}

function prompt(S) {
  if (S.here) return '>> ';
  const prefix = S.remoteStack && S.remoteStack.length ? `[${S.host.toLowerCase()}${S.jeaConfig ? ':' + S.jeaConfig : ''}] ` : '';
  return `${prefix}PS ${S.cwd}> `;
}

function allCommandNames(S) {
  return Object.values(C).map(c => c.name).concat(Object.values((S && S.funcs) || {}).map(f => f.name));
}

function complete(S, line) {
  const m = /(^|[\s|;({])([-$]?[\w.\\/:~-]*)$/.exec(line || '');
  if (!m) return null;
  const frag = m[2];
  const head = line.slice(0, line.length - frag.length);
  let cands = [];
  if (frag.startsWith('$')) {
    const vars = Object.keys(S.rootScope.v).concat(['true', 'false', 'null', 'PSVersionTable', 'HOME', 'PWD', 'Error', 'ErrorActionPreference', '_']);
    cands = Array.from(new Set(vars)).filter(v => v.toLowerCase().startsWith(frag.slice(1).toLowerCase())).map(v => '$' + v);
  } else if (frag.startsWith('-')) {
    const cm = /([A-Za-z]+-[A-Za-z0-9]+)(?![\s\S]*\|)[^|]*$/.exec(head);
    const cmdKey = cm && (ALIASES[cm[1].toLowerCase()] || cm[1].toLowerCase());
    const c = cmdKey && C[cmdKey];
    const doc = cmdKey && DOC_BY_NAME[cmdKey];
    const syn = (doc && doc.syn) || (c && c.help && c.help.syn) || '';
    const params = (syn.match(/-[A-Za-z]+/g) || []).concat(['-ErrorAction', '-WhatIf', '-Verbose']);
    const ops = ['-eq', '-ne', '-gt', '-ge', '-lt', '-le', '-like', '-notlike', '-match', '-and', '-or', '-not', '-contains', '-in'];
    cands = Array.from(new Set(cm ? params : ops)).filter(p => p.toLowerCase().startsWith(frag.toLowerCase()));
  } else if (/^[.\\/~]|[A-Za-z]:\\/i.test(frag)) {
    const sep = isWinHost(S.L, S.host) ? '\\' : '/';
    const idx = Math.max(frag.lastIndexOf('\\'), frag.lastIndexOf('/'));
    const dirPart = idx >= 0 ? frag.slice(0, idx + 1) : '';
    const nameFrag = idx >= 0 ? frag.slice(idx + 1) : frag;
    const list = fsList(S.L, S.host, dirPart || '.', S.cwd, false);
    cands = list.map(n => dirPart + baseName(n.path) + (n.t === 'd' ? sep : '')).filter(p => p.toLowerCase().startsWith((dirPart + nameFrag).toLowerCase()));
  } else {
    cands = allCommandNames(S).concat(Object.keys(ALIASES)).filter(c => c.toLowerCase().startsWith(frag.toLowerCase()));
  }
  if (!cands.length) return null;
  if (cands.length === 1) return head + cands[0] + (frag.startsWith('$') || cands[0].endsWith('\\') || cands[0].endsWith('/') ? '' : ' ');
  let pre = cands[0];
  for (const c of cands) {
    while (pre && !c.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1);
  }
  return pre.length > frag.length ? head + pre : head + cands.sort()[0];
}

function help(S, line) {
  const m = /([A-Za-z]+-[A-Za-z0-9]+)/.exec(line || '');
  if (m) {
    const k = ALIASES[m[1].toLowerCase()] || m[1].toLowerCase();
    const doc = DOC_BY_NAME[k] || (C[k] && { name: C[k].name, syn: C[k].help.syn, desc: C[k].help.d });
    if (doc) return `${doc.name}\n  ${doc.syn}\n  ${doc.desc}`;
  }
  return 'Utilise Get-Help <Cmdlet> -Examples, Get-Command -Noun AD* ou <Cmdlet> | Get-Member.';
}

// Couleurs de $PSStyle (PowerShell 7.2+) : en-têtes de tableau en vert, erreurs en rouge, avertissements en jaune.
// Les en-têtes sont repérés par decorate() avec un espace sans chasse (U+200B) invisible à l'écran.
const HD = '\u200b';
function decorate(out) {
  if (!out || out.indexOf('\n-') < 0 && out.indexOf('\n ') < 0) return out;
  const ls = out.split('\n');
  for (let i = 1; i < ls.length; i++) {
    const d = ls[i], h = ls[i - 1];
    if (!/^[ -]*-[ -]*$/.test(d) || !h.trim() || h.startsWith(HD)) continue;
    // chaque groupe de tirets commence sous un mot de l'en-tête
    let ok = true;
    d.replace(/-+/g, (m, k) => { if (!h[k] || h[k] === ' ') ok = ok && h.slice(k, k + m.length).trim().length > 0; return m; });
    if (ok) { ls[i - 1] = HD + h; ls[i] = HD + d; }
  }
  return ls.join('\n');
}

function classify(line) {
  const t = String(line || '');
  if (t.startsWith(HD)) return 'pshd';
  if (/^(ParserError:|Line \||\s+\d+ \||\s+\||Status: [45]|ErrorCode: |Check the spelling of the name|[A-Za-z][\w.-]+: .*(cannot|failed|not recognized|not found|denied|invalid|missing|insufficient|disabled|tampered|expired|attempted|must|unable|already exists|does not exist|needed|privileges|unsupported|not supported|not valid))/i.test(t)) return 'pserr';
  if (/^(RuntimeException|Exception|\[[\w.-]+\] Connecting to remote server|\[[\w.-]+\] The background process)/.test(t)) return 'pserr';
  if (/^What if: /i.test(t)) return 'chg';
  if (/^WARNING: /i.test(t)) return 'chg';
  if (/^VERBOSE: /i.test(t)) return 'chg';
  if (/^(Welcome to Microsoft Graph!|Signature verified|Valid\b)/i.test(t)) return 'okk';
  if (/^\[Simulation\]/.test(t)) return 'sys';
  return 'pso'; // sortie ordinaire : évite la coloration « diff » par défaut des lignes « -a--- »
}

// Topologie SVG interactive de l'infrastructure hybride Aurora (viewBox="0 0 760 300").
// Classes préfixées (k-*, l-*) : « cloud », « win »… sont déjà stylés par le kit commun.
const TOPO_LEGEND = '<span class="pw-leg"><i class="k-paw"></i>PAW PowerShell 7.5</span><span class="pw-leg"><i class="k-win"></i>WinRM / CIM (5985)</span><span class="pw-leg"><i class="k-ssh"></i>SSH PowerShell 7 (22)</span><span class="pw-leg"><i class="k-cloud"></i>HTTPS Graph REST (443)</span>';

function drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc) {
  if (!svgEl) return;
  const sel = (selectedRouter || 'ADM-QL01').toUpperCase();
  const gOk = L.graph && L.graph.connected;
  const adLocked = L.ad.users.filter(u => u.lockedOut).length;
  const box = (x, y, w, h, title, sub, kind, rAttr) => {
    const active = rAttr && rAttr.toUpperCase() === sel;
    return `<g class="pw-tnode k-${kind} ${active ? 'sel' : ''}" ${rAttr ? `data-r="${esc(rAttr)}" style="cursor:pointer"` : ''}>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>
      <text x="${x + 12}" y="${y + 22}" class="pw-tt">${esc(title)}</text>
      <text x="${x + 12}" y="${y + 39}" class="pw-ts">${esc(sub)}</text>
    </g>`;
  };
  const rKeys = Object.keys((lab && lab.routers) || { 'ADM-QL01': {} });
  const rTag = name => rKeys.find(k => k.toUpperCase() === name.toUpperCase()) || null;
  const down = h => (L.hosts[h] && L.hosts[h].services || []).filter(s => s.StartType === 'Automatic' && s.Status !== 'Running').length;
  const subOf = (h, base) => { const n = down(h); return n ? `${base} · ${n} svc arrêté${n > 1 ? 's' : ''}` : base; };

  svgEl.innerHTML = `
    <g class="pw-tlinks">
      <line x1="192" y1="150" x2="300" y2="50" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="118" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="186" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="254" class="l-ssh"/>
      <path d="M107 118 V12 H662 V40" fill="none" class="l-cloud ${gOk ? 'on' : ''}"/>
      <line x1="470" y1="50" x2="580" y2="66" class="l-sync"/>
    </g>
    <text x="200" y="104" class="pw-tlbl">WinRM 5985</text>
    <text x="218" y="230" class="pw-tlbl">SSH 22</text>
    <text x="300" y="10" class="pw-tlbl">HTTPS 443 · Microsoft Graph</text>
    <text x="482" y="44" class="pw-tlbl">Entra Connect</text>
    ${box(22, 118, 170, 64, 'ADM-QL01 (PAW)', `pwsh 7.5 · ${PW.effectiveExecutionPolicy(L, 'ADM-QL01')}`, 'paw', rTag('ADM-QL01'))}
    ${box(300, 24, 170, 52, 'SRV-AD01', `DC · ${L.ad.users.length} comptes${adLocked ? ' · ' + adLocked + ' verr.' : ''}`, 'win', rTag('SRV-AD01'))}
    ${box(300, 92, 170, 52, 'SRV-FILE01', subOf('SRV-FILE01', 'Partages SMB'), 'win', rTag('SRV-FILE01'))}
    ${box(300, 160, 170, 52, 'SRV-APP01', subOf('SRV-APP01', 'Billetterie · ERP'), 'win', rTag('SRV-APP01'))}
    ${box(300, 228, 170, 52, 'WEB01', 'Debian 13 · pwsh sur SSH', 'ssh', rTag('WEB01'))}
    ${box(580, 40, 165, 74, 'Entra ID', gOk ? `Graph connecté · ${L.graph.scopes.length} portée${L.graph.scopes.length > 1 ? 's' : ''}` : 'Graph : non connecté', gOk ? 'cloud on' : 'cloud', null)}
    ${box(580, 186, 165, 64, 'Coffres et certificats', `${L.vaults.length} coffre(s) · CodeSigning`, 'sec', null)}
  `;
}

// ===================================================================== API d'inspection pour labs.js & consoles
const api = {
  ev: (L, kind, pred) => PW.hasEv(L, kind, pred),
  seen: (L, key) => !!(L.seen && L.seen[key]),
  file: (L, path, host = 'ADM-QL01') => fsRead(L, host, path, isWinHost(L, host) ? 'C:\\Scripts' : '/home/quentin'),
  exists: (L, path, host = 'ADM-QL01') => !!fsNode(L, host, path, isWinHost(L, host) ? 'C:\\Scripts' : '/home/quentin'),
  csv: (L, path, host = 'ADM-QL01', delim = ',') => {
    const txt = fsRead(L, host, path, 'C:\\Scripts');
    return txt ? parseCsvText(txt, delim) : [];
  },
  sig: (L, path, host = 'ADM-QL01') => {
    const txt = fsRead(L, host, path, 'C:\\Scripts');
    return txt == null ? { status: 'NotFound' } : PW.sig.verifySignature(L, txt);
  },
  execPolicy: (L, host = 'ADM-QL01') => PW.effectiveExecutionPolicy(L, host),
  adUser: (L, id) => Q.adUser(L, id),
  adGroup: (L, id) => Q.adGroup(L, id),
  adGroupHas: (L, groupName, sam) => {
    const g = Q.adGroup(L, groupName), u = Q.adUser(L, sam);
    return !!(g && u && g.members.some(dn => dn.toLowerCase() === u.dn.toLowerCase()));
  },
  mgUser: (L, id) => Q.mgUser(L, id),
  mgGroup: (L, id) => Q.mgGroup(L, id),
  vault: (L, name) => L.vaults.find(v => v.name.toLowerCase() === String(name).toLowerCase()) || null,
  secret: (L, name, vaultName) => {
    const list = vaultName ? L.vaults.filter(v => v.name.toLowerCase() === String(vaultName).toLowerCase()) : L.vaults;
    for (const v of list) {
      const k = Object.keys(v.secrets).find(x => x.toLowerCase() === String(name).toLowerCase());
      if (k) return v.secrets[k];
    }
    return null;
  },
  task: (L, name, host = 'ADM-QL01') => (L.hosts[host] && L.hosts[host].tasks || []).find(t => t.TaskName.toLowerCase() === String(name).toLowerCase()) || null,
  endpoint: (L, name, host = 'SRV-AD01') => (L.hosts[host] && L.hosts[host].remoting.endpoints[name]) || null,
  jeaCheck: (L, host, cfg, userSam, cmd) => PW.simulateJeaCheck(L, host, cfg, userSam, cmd),
  runPs: (L, code, host = 'ADM-QL01') => {
    const S = session(L, host);
    return exec(S, code);
  },
  cloneLab: L => {
    const L2 = PW.buildBase();
    PW.restoreInto(L2, PW.snapshot(L));
    return L2;
  }
};
PW.api = api;
PW.shell = { parse, parseScript, exec, session, prompt, complete, help, classify, render, parseCsvText, C, ALIASES, PSError };

// ===================================================================== Cycle de vie G.ENGINE
function createLab(spec) {
  const L = PW.buildBase();
  Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false });
  if (spec && typeof spec.setup === 'function') spec.setup(L, api);
  L.ev = [];
  L.seen = {};
  L.ui = {};
  L.R = {};
  delete L._mainSession;
  if (spec && typeof spec.after === 'function') spec.after(L, api);
  return L;
}

function restore(spec, snap) {
  const L = PW.buildBase();
  Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false });
  PW.restoreInto(L, snap);
  delete L._mainSession;
  return L;
}

PW.engine = G.ENGINE = {
  createLab,
  api,
  session,
  exec: (S, line) => { const r = exec(S, line); if (r && r.out) r.out = decorate(r.out); return r; },
  prompt,
  complete,
  help,
  classify,
  noHelpKey: true,
  tabInfo: (L, routerName) => {
    const ep = PW.effectiveExecutionPolicy(L, routerName);
    const g = L.graph && L.graph.connected ? ' · MgGraph OK' : '';
    return { ok: true, label: `pwsh 7.5 · ${ep}${g}` };
  },
  termBanner: 'PowerShell 7.5.4\nTab complète, ↑↓ rappelle l’historique, Get-Help <Cmdlet> -Examples montre des exemples.',
  consoles: L => {
    const all = PW.consoleDefs ? PW.consoleDefs(L) : [];
    const want = L && L.spec && Array.isArray(L.spec.consoles) ? L.spec.consoles : null;
    return want ? all.filter(c => want.includes(c.id)) : all;
  },
  drawTopo,
  legend: TOPO_LEGEND,
  snapshot: L => PW.snapshot(L),
  restore,
};

Object.assign(K, {
  runCmd
});

if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
