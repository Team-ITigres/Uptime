(function (G) {
'use strict';
/* Uptime · Windows Server au quotidien — le modèle, partie 3 : services, disques, quotas, clichés, accès à distance, DFS,
   second contrôleur de domaine, LAPS, délégation, mises à jour et tâches planifiées. */
const W = G.SWX, { low, same, copy, GB, MB } = W, op = W.op, two = W.two;
const F1 = W.F1, F2 = W.F2, DP = W.DP, WS = 'SRV-WSUS01', A1 = 'SRV-AD01', A2 = 'SRV-AD02';
const AUTHU = 'Utilisateurs authentifiés';

// ================================================================ rôles et services Windows
// nom technique, nom affiché, niveau
W.FEATURES = [
  ['AD-Domain-Services', 'Services AD DS', 0], ['DHCP', 'Serveur DHCP', 0], ['DNS', 'Serveur DNS', 0], ['FileAndStorage-Services', 'Services de fichiers et de stockage', 0], ['File-Services', 'Services de fichiers et iSCSI', 1], ['FS-FileServer', 'Serveur de fichiers', 2],
  ['FS-DFS-Namespace', 'Espaces de noms DFS', 2], ['FS-Resource-Manager', 'Gestionnaire de ressources du serveur de fichiers', 2], ['FS-DFS-Replication', 'Réplication DFS', 2], ['Web-Server', 'Serveur Web (IIS)', 0], ['UpdateServices', 'Services WSUS (Windows Server Update Services)', 0],
  ['GPMC', 'Gestion des stratégies de groupe', 0], ['RSAT', 'Outils d’administration de serveur distant', 0], ['RSAT-AD-PowerShell', 'Module Active Directory pour Windows PowerShell', 2], ['RSAT-ADDS', 'Outils AD DS', 2], ['RSAT-DFS-Mgmt-Con', 'Outils de gestion DFS', 2], ['RSAT-FSRM-Mgmt', 'Outils du Gestionnaire de ressources du serveur de fichiers', 2], ['RSAT-DHCP', 'Outils du serveur DHCP', 2], ['UpdateServices-RSAT', 'Outils WSUS', 2],
];
W.TOOLS = { 'AD-Domain-Services': ['RSAT-AD-PowerShell', 'RSAT-ADDS', 'GPMC'], 'FS-DFS-Namespace': ['RSAT-DFS-Mgmt-Con'], 'FS-DFS-Replication': ['RSAT-DFS-Mgmt-Con'], 'FS-Resource-Manager': ['RSAT-FSRM-Mgmt'], DHCP: ['RSAT-DHCP'], UpdateServices: ['UpdateServices-RSAT'] };
W.feat = (L, h, f) => (L.feat[W.host(h)] || []).some((x) => same(x, f));
op.addFeature = (L, h, names, tools) => { const done = []; for (const n of names) { const f = W.FEATURES.find((x) => same(x[0], n)); if (!f) return { bad: n }; for (const x of [f[0]].concat(tools ? W.TOOLS[f[0]] || [] : [])) if (!W.feat(L, h, x)) { L.feat[h].push(x); done.push(W.FEATURES.find((y) => y[0] === x)[1]); } } W.log(L, 'feature', { h, names }); return { done }; };
// nom : [nom affiché, démarrage, présent sur h ?]
const isSrv = (L, h) => /^SRV/.test(h), hasF = (f) => (L, h) => W.feat(L, h, f);
W.SVC = {
  DFSR: ['Réplication DFS', 'Automatic', hasF('FS-DFS-Replication')], Dfs: ['Espace de noms DFS', 'Automatic', hasF('FS-DFS-Namespace')], DHCPServer: ['Serveur DHCP', 'Automatic', hasF('DHCP')], DNS: ['Serveur DNS', 'Automatic', hasF('DNS')], gpsvc: ['Client de stratégie de groupe', 'Automatic', () => true],
  LanmanServer: ['Serveur', 'Automatic', () => true], Netlogon: ['Netlogon', 'Automatic', () => true], NTDS: ['Services de domaine Active Directory', 'Automatic', (L, h) => W.isDc(L, h)], Spooler: ['Spouleur d’impression', 'Automatic', () => true], SrmSvc: ['Gestionnaire de ressources du serveur de fichiers', 'Automatic', hasF('FS-Resource-Manager')],
  TermService: ['Services Bureau à distance', 'Manual', () => true], VSS: ['Cliché instantané des volumes', 'Manual', () => true], W32Time: ['Temps Windows', 'Automatic', () => true], WinRM: ['Gestion à distance de Windows (Gestion WSM)', 'Automatic', isSrv], WsusService: ['Service WSUS', 'Automatic', hasF('UpdateServices')], wuauserv: ['Windows Update', 'Manual', () => true],
};
W.svcKey = (L, h, n) => { const k = Object.keys(W.SVC).find((x) => same(x, n) || same(W.SVC[x][0], n)); return k && W.SVC[k][2](L, W.host(h)) ? k : null; };
W.svc = (L, h, n) => { const k = W.svcKey(L, h, n); if (!k) return null; const s = (L.svc[W.host(h)] || {})[k]; return s || (['VSS', 'wuauserv'].includes(k) ? 'Stopped' : 'Running'); };
W.svcStart = (L, h, k) => ((L.svcMode[W.host(h)] || {})[k]) || W.SVC[k][1];
op.svc = (L, h, n, verb) => {
  const k = W.svcKey(L, h, n); if (!k) return 'nosvc'; if (!W.isAdminOn(L, L.who, h)) return 'svcdenied';
  if (verb !== 'stop' && W.svcStart(L, h, k) === 'Disabled') return 'svcoff';
  (L.svc[h] = L.svc[h] || {})[k] = verb === 'stop' ? 'Stopped' : 'Running'; W.log(L, 'svc', { h, k, verb });
  if (verb !== 'stop' && ['DFSR', 'LanmanServer'].includes(k)) W.dfsrSync(L); return null;
};
// Services en démarrage automatique qui ne tournent pas : ce que le Gestionnaire de serveur montre en rouge
W.broken = (L, h) => Object.keys(W.SVC).filter((k) => W.svcKey(L, h, k) && W.svcStart(L, h, k) === 'Automatic' && W.svc(L, h, k) !== 'Running');
// Qui administre une machine ? Le groupe local Administrateurs ; sur un contrôleur de domaine, les administrateurs du domaine
W.isAdminOn = (L, who, h) => { h = W.host(h); if (!h) return false; if (W.isDc(L, h)) return W.isDa(L, who); return L.loc[h].some((m) => same(m, who) || (L.ad.groups[m] && W.allMembers(L, m).includes(who))); };

// ================================================================ disques, quotas, filtres, clichés
W.volUsed = (L, h, v) => { const fs = L.fs[h], x = L.vols[h][v]; return x.base + (fs ? Object.keys(fs.files).filter((p) => p.startsWith(v)).reduce((a, p) => a + fs.files[p].len, 0) : 0); };
W.volFree = (L, h, v) => L.vols[h][v].size - W.volUsed(L, h, v);
W.usage = (L, h, p) => { const fs = L.fs[h], q = low(W.normPath(p)); return Object.keys(fs.files).filter((k) => low(k).startsWith(q + '\\')).reduce((a, k) => a + fs.files[k].len, 0); };
W.sizeFr = (b) => (b >= GB ? (Math.round(b / GB * 10) / 10).toLocaleString('fr-FR') + ' Go' : b >= MB ? (Math.round(b / MB * 10) / 10).toLocaleString('fr-FR') + ' Mo' : b >= 1024 ? Math.round(b / 1024) + ' Ko' : b + ' octets');
W.FGROUPS = {
  'Fichiers audio et vidéo': ['*.aac', '*.avi', '*.flac', '*.m4a', '*.mkv', '*.mov', '*.mp3', '*.mp4', '*.mpeg', '*.wav', '*.wma', '*.wmv'], 'Fichiers compressés': ['*.7z', '*.cab', '*.gz', '*.rar', '*.tar', '*.zip'],
  'Fichiers exécutables': ['*.bat', '*.cmd', '*.com', '*.exe', '*.js', '*.msi', '*.pif', '*.ps1', '*.scr', '*.vb', '*.vbs', '*.wsf'], 'Fichiers image': ['*.bmp', '*.gif', '*.jpeg', '*.jpg', '*.png', '*.psd', '*.tif'], 'Fichiers temporaires': ['*.temp', '*.tmp', '~*'],
};
W.QTEMPL = [['Limite de 100 Mo', 100 * MB, false], ['Limite de 200 Mo avec rapport à l’utilisateur', 200 * MB, false], ['Limite de 2 Go', 2 * GB, false], ['Limite de 10 Go', 10 * GB, false], ['Analyser l’utilisation du volume de 200 Go', 200 * GB, true], ['Analyser un partage de 500 Mo', 500 * MB, true]];
const wild = (f, pat) => new RegExp('^' + pat.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(f);
W.screenedBy = (L, h, p) => { const fs = L.fs[h], n = W.base(p), par = low(W.parentOf(p)); return fs.screens.filter((s) => s.active && (par === low(s.path) || par.startsWith(low(s.path) + '\\'))).find((s) => s.groups.some((g) => W.FGROUPS[g].some((x) => wild(n, x)))) || null; };
W.fsrmStop = (L, h, p, delta) => {
  const fs = L.fs[h]; if (!W.feat(L, h, 'FS-Resource-Manager') || W.svc(L, h, 'SrmSvc') !== 'Running') return W.volFree(L, h, p.slice(0, 2)) < delta ? 'full' : null; if (W.screenedBy(L, h, p)) return 'screen';
  if (delta > 0) for (const q of fs.quotas) if (!q.soft && (low(p).startsWith(low(q.path) + '\\')) && W.usage(L, h, q.path) + delta > q.size) return 'quota';
  return W.volFree(L, h, p.slice(0, 2)) < delta ? 'full' : null;
};
Object.assign(W.ERR, {
  nosvc: ['Impossible de trouver un service assorti du nom demandé.', 'ObjectNotFound', 'NoServiceFoundForGivenName', 'Get-Service sans nom liste tous les services de la machine.'], svcdenied: ['Impossible d’ouvrir le service sur l’ordinateur demandé : accès refusé.', 'PermissionDenied', 'CouldNotSetService', 'Ton compte n’administre pas cette machine.'], svcoff: ['Impossible de démarrer le service : il est désactivé.', 'OpenError', 'CouldNotStartService', 'Change d’abord son démarrage : Set-Service <nom> -StartupType Automatic'],
  qexists: ['L’objet spécifié existe déjà.', 'ResourceExists', 'HRESULT 0x80045303', 'Un réglage existe déjà sur ce dossier : modifie-le.'], qnone: ['L’objet demandé est introuvable.', 'ObjectNotFound', 'HRESULT 0x80045301', 'Vérifie le chemin et le nom, accents compris.'], qsize: ['La limite de quota doit être spécifiée.', 'InvalidArgument', 'HRESULT 0x80045306', 'Ajoute -Size 20GB, ou un modèle avec -Template.'],
  nofeat: ['Le service demandé n’est pas installé sur ce serveur.', 'ObjectNotFound', 'HRESULT 0x80045302', 'Installe d’abord le rôle avec Install-WindowsFeature.'], novss: ['Aucun espace de stockage n’est réservé aux clichés sur ce volume.', 'InvalidOperation', 'NoShadowStorage', 'Active d’abord les clichés instantanés.'],
});
op.quota = (L, h, p, f) => { const fs = L.fs[h], k = W.dirKey(fs, p); if (!W.feat(L, h, 'FS-Resource-Manager')) return 'nofeat'; if (!k) return 'nodir'; if (fs.quotas.some((q) => same(q.path, k))) return 'qexists'; const t = f.tmpl && W.QTEMPL.find((x) => same(x[0], f.tmpl)); if (f.tmpl && !t) return 'qnone'; const size = f.size || (t && t[1]); if (!size) return 'qsize'; fs.quotas.push({ path: k, size, soft: f.soft != null ? f.soft : t ? t[2] : false, tmpl: t ? t[0] : '', desc: f.desc || '' }); W.log(L, 'quota', { h, p: k }); return null; };
op.setQuota = (L, h, p, f) => { const q = L.fs[h].quotas.find((x) => same(x.path, W.normPath(p))); if (!q) return 'qnone'; Object.assign(q, f, { tmpl: '' }); W.log(L, 'quota', { h, p: q.path }); return null; };
op.delQuota = (L, h, p) => { const fs = L.fs[h], n = fs.quotas.length; fs.quotas = fs.quotas.filter((x) => !same(x.path, W.normPath(p))); return n === fs.quotas.length ? 'qnone' : null; };
op.screen = (L, h, p, groups, active) => { const fs = L.fs[h], k = W.dirKey(fs, p); if (!W.feat(L, h, 'FS-Resource-Manager')) return 'nofeat'; if (!k) return 'nodir'; if (fs.screens.some((q) => same(q.path, k))) return 'qexists'; const g = groups.map((x) => Object.keys(W.FGROUPS).find((y) => same(y, x))); if (!g.length || g.some((x) => !x)) return 'qnone'; fs.screens.push({ path: k, groups: g, active: active !== false }); W.log(L, 'screen', { h, p: k }); return null; };
op.delScreen = (L, h, p) => { const fs = L.fs[h], n = fs.screens.length; fs.screens = fs.screens.filter((x) => !same(x.path, W.normPath(p))); return n === fs.screens.length ? 'qnone' : null; };
op.vssOn = (L, h, pct) => { L.fs[h].vss.max = pct; W.log(L, 'vss', { h, pct }); return null; };
op.shadow = (L, h, at) => { const fs = L.fs[h]; if (fs.vss.max == null) return 'novss'; const files = {}; for (const [p, f] of Object.entries(fs.files)) if (/^D:/.test(p) && f.len < 60000) files[p] = copy(f); fs.vss.shadows.push({ id: W.guid(h + (at || W.now(L)) + fs.vss.shadows.length), at: at || W.now(L), files }); W.log(L, 'shadow', { h }); return null; };
// Versions précédentes d'un fichier ou des fichiers disparus d'un dossier
W.versions = (L, h, p) => L.fs[h].vss.shadows.filter((s) => s.files[p]).map((s) => ({ at: s.at, f: s.files[p] })).reverse();
W.lost = (L, h, dir) => { const fs = L.fs[h], out = {}; for (const s of fs.vss.shadows) for (const p of Object.keys(s.files)) if (same(W.parentOf(p), dir) && !fs.files[p]) out[p] = s; return Object.keys(out); };
op.revert = (L, h, p, at, who) => { const v = W.versions(L, h, p).find((x) => x.at === at); if (!v) return 'qnone'; L.fs[h].files[p] = Object.assign(copy(v.f), { at: W.now(L), by: who }); W.log(L, 'revert', { h, p, u: who }); W.dfsrPush(L, h, p); return null; };

// ================================================================ administration à distance : WinRM, Bureau à distance, pare-feu local
const inNet = (ip, c) => { if (/^(any|n’importe lequel)$/i.test(c)) return true; const [n, b] = c.split('/'), num = (x) => x.split('.').reduce((a, y) => a * 256 + +y, 0); if (!b) return n === ip; const m = 2 ** (32 - +b); return Math.floor(num(ip) / m) === Math.floor(num(n) / m); };
W.inNet = inNet;
W.fwOk = (L, h, name, fromIp) => { const r = L.fw[h].find((x) => x.name === name); return !!r && r.on && r.remote.some((c) => inNet(fromIp, c)); };
W.fwRule = (L, h, n) => L.fw[h].find((r) => same(r.name, n) || same(r.disp, n));
// proto : 'winrm' | 'rdp'. Rend null si la porte s'ouvre, sinon la raison.
W.reach = (L, from, to, proto = 'winrm', who = L.who) => {
  const h = W.host(to); if (!h || !L.ad.comps[h]) return 'noname'; if (h === W.host(from)) return null; if (!W.up(L, h)) return 'down'; const ip = W.info(from).ip;
  if (proto === 'winrm') { if (!/^SRV/.test(h) && !L.rem[h].winrm) return 'winrm'; if (!L.rem[h].winrm || (L.svc[h] || {}).WinRM === 'Stopped') return 'winrm'; if (!W.fwOk(L, h, 'WINRM-HTTP-In-TCP', ip)) return 'down'; }
  else { if (!L.rem[h].rdp) return 'rdpoff'; if (!W.fwOk(L, h, 'RemoteDesktop-UserMode-In-TCP', ip)) return 'down'; }
  return W.isAdminOn(L, who, h) ? null : 'denied';
};
W.nla = (L, h) => { const p = W.pol(L, h, 'nla'); return p != null ? p === 1 : L.rem[h].nla; };

// ================================================================ DFS : espaces de noms et réplication
const uncN = (p) => String(p).replace(/\//g, '\\').replace(/(.)\\+$/, '$1');
W.uncN = uncN;
W.shareOk = (L, p) => { const u = W.unc(p), h = u && W.host(u.srv); return !!h && !!u.share && !!L.fs[h] && !!W.share(L, h, u.share); };
W.dfsRoot = (L, p) => { const k = Object.keys(L.dfsn.roots).find((x) => same(x, uncN(p))); return k ? Object.assign({ path: k }, L.dfsn.roots[k]) : null; };
W.dfsFolder = (L, p) => { const k = Object.keys(L.dfsn.folders).find((x) => same(x, uncN(p))); return k ? Object.assign({ path: k }, L.dfsn.folders[k]) : null; };
const live = (L, t) => { const h = W.host(W.unc(t.path).srv); return t.state === 'Online' && W.up(L, h) && W.svc(L, h, 'LanmanServer') === 'Running' && W.shareOk(L, t.path); };
// Les cibles proposées à un poste : son site d'abord
W.referral = (L, path, client) => { const f = W.dfsFolder(L, path) || W.dfsRoot(L, path); if (!f) return []; const site = W.info(client).site; return f.targets.filter((t) => t.state === 'Online').map((t) => { const h = W.host(W.unc(t.path).srv); return { path: t.path, h, near: W.info(h).site === site, live: live(L, t) }; }).sort((a, b) => (b.near ? 1 : 0) - (a.near ? 1 : 0)); };
W.dfsResolve = (L, path, client) => {
  const p = uncN(path), u = W.unc(p); if (!u.share) return { shares: Object.keys(L.dfsn.roots).map((r) => W.unc(r).share) };
  const root = W.dfsRoot(L, '\\\\aurora.local\\' + u.share); if (!root) return { err: 'noshare' }; if (!root.targets.some((t) => live(L, t))) return { err: 'nohost' };
  if (!u.sub) return { ok: true, dirs: Object.keys(L.dfsn.folders).filter((f) => low(f).startsWith(low(root.path) + '\\')).map((f) => f), files: [], path: root.path, dfs: true };
  const names = Object.keys(L.dfsn.folders).filter((f) => { const rel = low(f.slice(root.path.length + 1)); return low(u.sub) === rel || low(u.sub).startsWith(rel + '\\'); }).sort((a, b) => b.length - a.length); if (!names.length) return { err: 'nopath' };
  const t = W.referral(L, names[0], client).find((x) => x.live); if (!t) return { err: 'nohost' }; const rest = u.sub.slice(names[0].length - root.path.length - 1); return { unc: t.path + rest, via: names[0], h: t.h };
};
Object.assign(W.ERR, {
  dfsold: ['Un élément portant ce nom existe déjà dans l’espace de noms.', 'ResourceExists', 'Windows System Error 183', 'Regarde ce qui existe : Get-DfsnRoot, puis Get-DfsnFolder "\\\\aurora.local\\Partages\\*".'], dfsnone: ['Cet élément est introuvable dans l’espace de noms.', 'ObjectNotFound', 'Windows System Error 1168', 'Le chemin commence par \\\\aurora.local\\, puis le nom de la racine.'], dfstgt: ['Le chemin cible n’est pas un partage existant ou joignable.', 'NotSpecified', 'Windows System Error 2662', 'La cible est un partage réel : \\\\serveur\\partage. Crée-le d’abord.'],
  dfsrole: ['Le service Espaces de noms DFS n’est pas installé sur ce serveur.', 'NotSpecified', 'Windows System Error 1060', 'Install-WindowsFeature FS-DFS-Namespace, FS-DFS-Replication -IncludeManagementTools'], rgold: ['Ce groupe de réplication existe déjà.', 'ResourceExists', 'DfsrReplicationGroup.AlreadyExists', ''], rgnone: ['Ce groupe de réplication, ce dossier ou ce membre est introuvable.', 'ObjectNotFound', 'DfsrReplicationGroup.NotFound', 'Get-DfsReplicationGroup et Get-DfsrMember montrent ce qui existe.'], rgpath: ['Le chemin d’accès au contenu n’existe pas sur ce membre.', 'ObjectNotFound', 'DfsrMembership.ContentPathNotFound', 'Crée le dossier sur le serveur avant de l’ajouter.'], rgrole: ['Le service Réplication DFS n’est pas installé sur ce serveur.', 'ObjectNotFound', 'DfsrMember.ServiceNotInstalled', 'Install-WindowsFeature FS-DFS-Replication -IncludeManagementTools'],
});
op.dfsRoot = (L, path, target) => { const p = uncN(path), u = W.unc(p), h = W.unc(target) && W.host(W.unc(target).srv); if (!u || !same(u.srv, 'aurora.local') || u.sub) return 'dfsnone'; if (W.dfsRoot(L, p)) return 'dfsold'; if (!h || !W.shareOk(L, target)) return 'dfstgt'; if (!W.feat(L, h, 'FS-DFS-Namespace')) return 'dfsrole'; L.dfsn.roots['\\\\aurora.local\\' + u.share] = { type: 'Domain V2', targets: [{ path: uncN(target), state: 'Online' }] }; W.log(L, 'dfsn', { p }); return null; };
op.dfsRootTarget = (L, path, target) => { const r = W.dfsRoot(L, path), h = W.unc(target) && W.host(W.unc(target).srv); if (!r) return 'dfsnone'; if (!h || !W.shareOk(L, target)) return 'dfstgt'; if (!W.feat(L, h, 'FS-DFS-Namespace')) return 'dfsrole'; if (r.targets.some((t) => same(t.path, uncN(target)))) return 'dfsold'; L.dfsn.roots[r.path].targets.push({ path: uncN(target), state: 'Online' }); W.log(L, 'dfsn', { p: r.path }); return null; };
op.dfsFolder = (L, path, target) => { const p = uncN(path), u = W.unc(p); if (!u || !u.sub || !W.dfsRoot(L, '\\\\' + u.srv + '\\' + u.share)) return 'dfsnone'; if (W.dfsFolder(L, p)) return 'dfsold'; if (!W.shareOk(L, target)) return 'dfstgt'; L.dfsn.folders['\\\\aurora.local\\' + u.share + '\\' + u.sub] = { targets: [{ path: uncN(target), state: 'Online' }] }; W.log(L, 'dfsn', { p }); return null; };
op.dfsTarget = (L, path, target) => { const f = W.dfsFolder(L, path); if (!f) return 'dfsnone'; if (!W.shareOk(L, target)) return 'dfstgt'; if (f.targets.some((t) => same(t.path, uncN(target)))) return 'dfsold'; L.dfsn.folders[f.path].targets.push({ path: uncN(target), state: 'Online' }); W.log(L, 'dfsn', { p: f.path }); return null; };
op.dfsState = (L, path, target, state) => { const f = W.dfsFolder(L, path); if (!f) return 'dfsnone'; const t = L.dfsn.folders[f.path].targets.find((x) => same(x.path, uncN(target))); if (!t) return 'dfsnone'; t.state = state; W.log(L, 'dfsn', { p: f.path, state }); return null; };
op.dfsDrop = (L, path, target) => { const f = W.dfsFolder(L, path); if (!f) return 'dfsnone'; const x = L.dfsn.folders[f.path], n = x.targets.length; x.targets = x.targets.filter((t) => !same(t.path, uncN(target))); return n === x.targets.length ? 'dfsnone' : null; };
// --- réplication
W.rg = (L, n) => { const k = Object.keys(L.dfsr).find((x) => same(x, n)); return k ? L.dfsr[k] : null; };
W.rgState = (L, g, h) => { const m = g.memb[h]; if (!m || !m.path || !g.polled.includes(h)) return 'Uninitialized'; if (W.svc(L, h, 'DFSR') !== 'Running' || !W.up(L, h)) return 'Stopped'; if (m.primary || m.done) return 'Normal'; return 'Waiting'; };
op.rgNew = (L, n) => { if (W.rg(L, n)) return 'rgold'; L.dfsr[n] = { name: n, folder: null, dfsn: '', memb: {}, conn: false, polled: [] }; W.log(L, 'dfsr', { n }); return null; };
op.rgFolder = (L, n, f, dfsn) => { const g = W.rg(L, n); if (!g) return 'rgnone'; g.folder = f; g.dfsn = dfsn || ''; return null; };
op.rgMember = (L, n, h) => { const g = W.rg(L, n); if (!g || !W.host(h)) return 'rgnone'; h = W.host(h); if (!W.feat(L, h, 'FS-DFS-Replication')) return 'rgrole'; if (!g.memb[h]) g.memb[h] = { path: null, primary: false, done: false }; return null; };
op.rgConn = (L, n, a, b) => { const g = W.rg(L, n); if (!g || !g.memb[W.host(a)] || !g.memb[W.host(b)]) return 'rgnone'; g.conn = true; W.dfsrSync(L); return null; };
op.rgPath = (L, n, h, f) => { const g = W.rg(L, n); h = W.host(h); if (!g || !g.memb[h]) return 'rgnone'; const m = g.memb[h]; if (f.path) { const k = W.dirKey(L.fs[h], f.path); if (!k) return 'rgpath'; m.path = k; } if (f.primary != null) { if (f.primary) for (const x of Object.values(g.memb)) x.primary = false; m.primary = f.primary; } W.log(L, 'dfsr', { n: g.name }); return null; };
op.rgPoll = (L, h) => { for (const g of Object.values(L.dfsr)) if (g.memb[h] && !g.polled.includes(h)) g.polled.push(h); W.log(L, 'poll', { h }); W.dfsrSync(L); return null; };
const relOf = (root, p) => p.slice(root.length);
const inDir = (root, p) => low(p) === low(root) || low(p).startsWith(low(root) + '\\');
// Fait converger les membres : la première fois, le membre principal fait foi ; ensuite, la version la plus récente gagne
W.dfsrSync = (L) => {
  for (const g of Object.values(L.dfsr)) {
    const hs = Object.keys(g.memb), prim = hs.find((h) => g.memb[h].primary); if (!g.conn || hs.length < 2 || !prim) continue; if (hs.some((h) => ['Uninitialized', 'Stopped'].includes(W.rgState(L, g, h)))) continue;
    for (const h of hs) if (h !== prim && !g.memb[h].done) { const a = L.fs[prim], b = L.fs[h], ra = g.memb[prim].path, rb = g.memb[h].path; for (const k of Object.keys(b.files)) if (inDir(rb, k)) delete b.files[k]; for (const k of Object.keys(a.dirs)) if (inDir(ra, k)) b.dirs[rb + relOf(ra, k)] = copy(a.dirs[k]); for (const k of Object.keys(a.files)) if (inDir(ra, k)) b.files[rb + relOf(ra, k)] = copy(a.files[k]); g.memb[h].done = true; W.log(L, 'dfsrinit', { h, n: g.name }); }
    for (const d of (g.wait || []).splice(0)) for (const h of hs) { const p = g.memb[h].path + d; delete L.fs[h].files[p]; delete L.fs[h].dirs[p]; }
    for (const a of hs) for (const b of hs) if (a !== b) { const fa = L.fs[a], fb = L.fs[b], ra = g.memb[a].path, rb = g.memb[b].path; for (const k of Object.keys(fa.dirs)) if (inDir(ra, k) && !fb.dirs[rb + relOf(ra, k)]) fb.dirs[rb + relOf(ra, k)] = copy(fa.dirs[k]); for (const k of Object.keys(fa.files)) if (inDir(ra, k)) { const o = fb.files[rb + relOf(ra, k)]; if (!o || o.at < fa.files[k].at) fb.files[rb + relOf(ra, k)] = copy(fa.files[k]); } }
  }
};
W.dfsrPush = (L, h, p, del) => { for (const g of Object.values(L.dfsr)) { const m = g.memb[h]; if (!m || !m.path || !inDir(m.path, p)) continue; if (del) (g.wait = g.wait || []).push(relOf(m.path, p)); } W.dfsrSync(L); };
W.backlog = (L, g, a, b) => { const x = g.memb[a], y = g.memb[b]; if (!x || !y || !x.path || !y.path) return null; const fa = L.fs[a].files, fb = L.fs[b].files; return Object.keys(fa).filter((k) => inDir(x.path, k)).filter((k) => { const o = fb[y.path + relOf(x.path, k)]; return !o || o.at < fa[k].at; }).map((k) => W.base(k)).concat((g.wait || []).map((d) => W.base(d))); };

// ================================================================ contrôleurs de domaine
const ntds = (L, h) => W.isDc(L, h) && W.up(L, h) && W.svc(L, h, 'NTDS') === 'Running';
W.ntdsUp = ntds;
W.dnsUp = (L, ip, from) => { const h = ip === '127.0.0.1' ? W.host(from) : W.byIp(ip); return h && W.isDc(L, h) && W.up(L, h) && W.svc(L, h, 'DNS') === 'Running' ? h : null; };
// Le contrôleur que trouve une machine : il lui faut un DNS du domaine qui répond, puis un annuaire en marche
W.findDc = (L, h) => { h = W.host(h); if (!h || !L.nic[h]) return null; if (ntds(L, h)) return h; if (!L.nic[h].dns.some((ip) => W.dnsUp(L, ip, h))) return null; return L.dom.dcs.find((d) => ntds(L, d)) || null; };
W.resolveName = (L, h, name) => { const n = low(name).replace(/\.$/, ''), full = n.includes('.') ? n : n + '.' + L.dom.dns; if (!(L.nic[W.host(h)] || { dns: [] }).dns.some((ip) => W.dnsUp(L, ip, h))) return null; if (full === L.dom.dns) return W.info(L.dom.dcs[0]).ip; const x = W.host(full.split('.')[0]); return x && L.ad.comps[x] && full.endsWith(L.dom.dns) ? W.info(x).ip : null; };
Object.assign(W.ERR, { dcrole: ['Le rôle Services AD DS n’est pas installé sur ce serveur.', 'ObjectNotFound', 'RoleNotInstalled', 'Install-WindowsFeature AD-Domain-Services -IncludeManagementTools'], dcalready: ['Ce serveur est déjà un contrôleur de domaine.', 'NotSpecified', 'Test.VerifyDcPromo', 'Rien à refaire : vérifie la réplication.'], dccred: ['La vérification des autorisations de l’utilisateur a échoué. Vous devez fournir un compte membre du groupe Admins du domaine.', 'NotSpecified', 'Test.VerifyUserCredentialPermissions.DCPromo.General.25', 'Cette opération demande le compte d’intervention ouvert par Karim : int-alternant.'], dcdns: ['Un contrôleur de domaine Active Directory pour le domaine « aurora.local » n’a pas pu être contacté.', 'NotSpecified', 'Test.VerifyDomainContact', 'Le serveur interroge-t-il un DNS du domaine ? Get-DnsClientServerAddress'], dcsite: ['Le site spécifié n’existe pas.', 'InvalidArgument', 'Test.VerifySite', 'Les sites d’Aurora : Siege et Boutique.'] });
op.promote = (L, h, f) => {
  if (!W.feat(L, h, 'AD-Domain-Services')) return 'dcrole'; if (W.isDc(L, h)) return 'dcalready'; if (!W.findDc(L, h)) return 'dcdns'; if (!W.isDa(L, f.cred || L.who)) return 'dccred'; if (f.site && !['Siege', 'Boutique'].some((s) => same(s, f.site))) return 'dcsite';
  L.dom.dcs.push(h); L.ad.comps[h].ou = 'OU=Domain Controllers,' + L.dom.dn; if (f.dns !== false && !W.feat(L, h, 'DNS')) L.feat[h].push('DNS'); if (!W.feat(L, h, 'FS-DFS-Replication')) L.feat[h].push('FS-DFS-Replication');
  L.nic[h].dns = L.nic[h].dns.filter((x) => x !== '127.0.0.1').concat(f.dns !== false ? ['127.0.0.1'] : []); L.repl = { at: W.now(L) }; L.boot[h] = W.now(L); W.gpupdate(L, h, 'computer', 'boot'); W.log(L, 'promote', { h }); return null;
};
W.replOk = (L, from, to) => ntds(L, from) && ntds(L, to);
op.fsmo = (L, h, roles) => { if (!W.isDa(L, L.who)) return 'denied'; if (!W.isDc(L, h)) return 'nopath'; for (const r of roles) L.dom.roles[r] = W.host(h); W.log(L, 'fsmo', { h, roles }); return null; };
W.ROLES = [['SchemaMaster', 'Contrôleur de schéma'], ['DomainNamingMaster', 'Maître des noms de domaine'], ['PDCEmulator', 'Contrôleur domaine princip.'], ['RIDMaster', 'Gestionnaire du pool RID'], ['InfrastructureMaster', 'Maître d’infrastructure']];

// ================================================================ LAPS et délégation
const covers = (L, l, h) => l.some((ou) => W.under(L.ad.comps[h].ou, ou));
const inGrp = (L, who, g) => { const n = W.short(g); return same(n, who) || (L.ad.groups[n] && W.allMembers(L, n).includes(who)); };
const KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789+-!#%=';
const rndPw = (seed) => { let x = 11; for (const c of seed) x = (Math.imul(x, 33) + c.charCodeAt(0)) >>> 0; let s = ''; for (let i = 0; i < 14; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += KEYS[(x >>> 16) % KEYS.length]; } return s; };
W.lapsRun = (L, h) => {
  const c = L.ad.comps[h]; if (W.pol(L, h, 'lapsdir') !== 2) return; if (!covers(L, L.laps.self, h)) { L.laps.err[h] = W.now(L); return; } delete L.laps.err[h];
  const age = W.pol(L, h, 'lapspw') || 30, dec = W.pol(L, h, 'lapsdec') || 'AURORA\\Admins du domaine'; if (c.laps && c.laps.exp > W.now(L) && c.laps.dec === dec) return;
  c.laps = { pw: rndPw(h + W.now(L)), at: W.now(L), exp: W.now(L) + age * W.DAY, dec }; W.log(L, 'laps', { h });
};
// Rend { pw } si la personne peut lire ET déchiffrer, sinon la raison
W.lapsRead = (L, who, h) => { const c = L.ad.comps[W.host(h)]; if (!c || !c.laps) return { why: 'none' }; if (!W.isDa(L, who) && !L.laps.read.some((r) => W.under(c.ou, r.ou) && inGrp(L, who, r.g))) return { why: 'read' }; if (!inGrp(L, who, c.laps.dec)) return { why: 'dec' }; return { pw: c.laps.pw, x: c.laps }; };
op.lapsSelf = (L, ou) => { const c = W.container(L, ou); if (!c) return 'nopath'; if (!W.canAdmin(L, c.dn)) return 'denied'; if (!L.laps.self.includes(c.dn)) L.laps.self.push(c.dn); W.log(L, 'lapsself', { ou: c.dn }); return null; };
op.lapsReadGrant = (L, ou, g) => { const c = W.container(L, ou), n = W.resolve(L, g); if (!c) return 'nopath'; if (!n) return 'nomap'; if (!W.canAdmin(L, c.dn)) return 'denied'; if (!L.laps.read.some((r) => r.ou === c.dn && r.g === n)) L.laps.read.push({ ou: c.dn, g: n }); W.log(L, 'lapsread', { ou: c.dn, g: n }); return null; };
op.delegate = (L, ou, g, right) => { const c = W.container(L, ou), n = W.resolve(L, g); if (!c) return 'nopath'; if (!n) return 'nomap'; if (!W.canAdmin(L, c.dn)) return 'denied'; if (!L.deleg.some((d) => d.ou === c.dn && d.g === n && d.right === right)) L.deleg.push({ ou: c.dn, g: n, right }); W.log(L, 'deleg', { ou: c.dn, g: n, right }); return null; };
op.undelegate = (L, ou, g) => { const c = W.container(L, ou), n = W.resolve(L, g); if (!c || !n) return 'nopath'; if (!W.canAdmin(L, c.dn)) return 'denied'; L.deleg = L.deleg.filter((d) => !(d.ou === c.dn && d.g === n)); W.log(L, 'undeleg', { ou: c.dn, g: n }); return null; };
// Cette personne peut-elle réinitialiser le mot de passe de ce compte ?
W.canReset = (L, who, sam) => { const u = W.user(L, sam); return !!u && (W.isDa(L, who) || L.deleg.some((d) => (d.right === 'reset' || d.right === 'full') && W.under(u.ou, d.ou) && inGrp(L, who, d.g))); };
W.RIGHTS = { groups: 'Modifier l’appartenance à un groupe', link: 'Gérer les liens de stratégie de groupe', reset: 'Réinitialiser le mot de passe', pwdlast: 'Lire et écrire pwdLastSet', lockout: 'Lire et écrire lockoutTime', full: 'Contrôle total' };

// ================================================================ mises à jour (numéros de KB inventés pour l'exercice)
const UPD = [
  ['KB5099101', '2028-02 Mise à jour cumulative pour Windows Server 2025 pour les systèmes x64 (KB5099101)', 'Security Updates', 'Windows Server 2025', '', 3],
  ['KB5096240', '2028-01 Mise à jour cumulative pour Windows Server 2025 pour les systèmes x64 (KB5096240)', 'Security Updates', 'Windows Server 2025', 'KB5099101', 3],
  ['KB5099118', '2028-02 Mise à jour cumulative de .NET Framework 3.5 et 4.8.1 pour Windows Server 2025 (KB5099118)', 'Security Updates', 'Windows Server 2025', '', 3],
  ['KB5099125', '2028-02 Mise à jour critique du service d’impression pour Windows Server 2025 (KB5099125)', 'Critical Updates', 'Windows Server 2025', '', 3],
  ['KB5099134', '2028-02 Mise à jour cumulative pour Windows 11 Version 25H2 pour les systèmes x64 (KB5099134)', 'Security Updates', 'Windows 11', '', 8],
  ['KB5096251', '2028-01 Mise à jour cumulative pour Windows 11 Version 25H2 pour les systèmes x64 (KB5096251)', 'Security Updates', 'Windows 11', 'KB5099134', 8],
  ['KB890830', 'Outil de suppression de logiciels malveillants Windows x64 - v5.154 (KB890830)', 'Update Rollups', 'Windows Server 2025', '', 0],
  ['KB2267602', 'Mise à jour de l’intelligence de sécurité pour Microsoft Defender Antivirus - KB2267602', 'Definition Updates', 'Microsoft Defender Antivirus', '', 0],
];
W.CLSFR = { 'Security Updates': 'Mises à jour de la sécurité', 'Critical Updates': 'Mises à jour critiques', 'Update Rollups': 'Correctifs cumulatifs', 'Definition Updates': 'Mises à jour de définitions' };
W.upd = (L, kb) => L.wsus.updates.find((u) => same(u.kb, String(kb).replace(/^(\d)/, 'KB$1')));
Object.assign(W.ERR, { nowsus: ['Le nom distant n’a pas pu être résolu ou le service WSUS ne répond pas.', 'NotSpecified', 'System.Net.WebException', 'Ces commandes se lancent sur SRV-WSUS01.'], wgrp: ['Le groupe d’ordinateurs cible n’existe pas.', 'ObjectNotFound', 'TargetGroupNotFound', 'Groupes d’Aurora : Pilote, Serveurs, Postes.'] });
op.approve = (L, kb, grp, action = 'Install') => { const u = W.upd(L, kb), g = L.wsus.groups.find((x) => same(x, grp)); if (!u) return 'qnone'; if (!g) return 'wgrp'; if (action === 'NotApproved') delete u.appr[g]; else { u.appr[g] = action; u.declined = false; } W.log(L, 'approve', { kb: u.kb, g, action }); return null; };
op.decline = (L, kb) => { const u = W.upd(L, kb); if (!u) return 'qnone'; u.declined = true; u.appr = {}; W.log(L, 'decline', { kb: u.kb }); return null; };
op.wsusMove = (L, comp, grp) => { const c = L.wsus.comps.find((x) => same(x.name.split('.')[0], String(comp).split('.')[0])), g = L.wsus.groups.find((x) => same(x, grp)); if (!c) return 'qnone'; if (!g) return 'wgrp'; c.group = g; W.log(L, 'wsusmove', { c: c.name, g }); return null; };

// ================================================================ tâches planifiées
W.JOURS = { Monday: 'lundi', Tuesday: 'mardi', Wednesday: 'mercredi', Thursday: 'jeudi', Friday: 'vendredi', Saturday: 'samedi', Sunday: 'dimanche' };
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
W.taskNext = (L, t) => { const n = W.now(L), d0 = Math.floor(n / W.DAY) * W.DAY + (t.trig.h * 60 + t.trig.m) * 60000; for (let i = 0; i < 8; i++) { const x = d0 + i * W.DAY; if (x > n && (t.trig.kind === 'Daily' || DOW[new Date(x).getUTCDay()] === t.trig.day)) return x; } return null; };
W.trigFr = (t) => (t.kind === 'Daily' ? 'Tous les jours' : 'Chaque ' + W.JOURS[t.day]) + ' à ' + two(t.h) + ':' + two(t.m);
W.task = (L, n) => L.tasks.find((t) => same(t.name, n));

// ================================================================ temps qui passe, redémarrages, événements
W.tick = (L, dt) => { const b = Object.values(L.down).filter((x) => x > W.now(L)).length; L.clock += Math.round(dt / 1000); return b !== Object.values(L.down).filter((x) => x > W.now(L)).length ? (L.rev++, true) : false; };
op.restart = (L, h) => { h = W.host(h); if (!W.isAdminOn(L, L.who, h)) return 'svcdenied'; L.down[h] = W.now(L) + 240000; L.boot[h] = L.down[h]; L.svc[h] = {}; for (const [k, m] of Object.entries(L.svcMode[h] || {})) if (m !== 'Automatic') L.svc[h][k] = 'Stopped'; W.log(L, 'restart', { h }); return null; };
W.events = (L, h, log) => {
  const out = [], n = W.now(L), ev = (at, id, lvl, prov, msg) => out.push({ at, id, lvl, prov, msg });
  if (same(log, 'System')) { for (const e of (L.sysev[h] || [])) ev(e.at, e.id, e.lvl, e.prov, e.msg); for (const e of L.ev) if (e.kind === 'svc' && e.h === h) ev(L.t0 + e.at * 1000, 7036, 'Information', 'Service Control Manager', 'Le service ' + W.SVC[e.k][0] + ' est entré dans l’état : ' + (e.verb === 'stop' ? 'arrêté.' : 'en cours d’exécution.')); ev(L.boot[h], 6005, 'Information', 'EventLog', 'Le service d’Enregistrement d’événement a démarré.'); }
  else if (same(log, 'Microsoft-Windows-GroupPolicy/Operational')) { const a = L.applied[h]; if (a) { ev(a.at, 8004, 'Information', 'Microsoft-Windows-GroupPolicy', 'Fin du traitement de la stratégie d’ordinateur pour AURORA\\' + h + '$.'); ev(a.at - 1000, 5312, 'Information', 'Microsoft-Windows-GroupPolicy', 'Liste des objets de stratégie de groupe applicables : ' + a.c.applied.map((x) => x.n).join(', ')); ev(a.at - 1000, 5313, 'Information', 'Microsoft-Windows-GroupPolicy', 'Objets non applicables, car filtrés : ' + a.c.denied.map((x) => x.n + ' (' + W.WHY[x.why] + ')').join(', ')); } }
  else if (same(log, 'Microsoft-Windows-LAPS/Operational')) { if (L.laps.err[h]) ev(L.laps.err[h], 10005, 'Error', 'Microsoft-Windows-LAPS', 'LAPS n’a pas pu mettre à jour Active Directory avec le nouveau mot de passe. L’ordinateur n’a pas l’autorisation d’écrire son mot de passe.'); const c = L.ad.comps[h]; if (c && c.laps) ev(c.laps.at, 10018, 'Information', 'Microsoft-Windows-LAPS', 'LAPS a correctement mis à jour Active Directory avec le nouveau mot de passe.'); }
  else if (same(log, 'DFS Replication')) { for (const g of Object.values(L.dfsr)) if (g.memb[h]) { const s = W.rgState(L, g, h), p = g.memb[h].path; if (s === 'Normal') ev(n - 60000, g.memb[h].primary ? 4112 : 4104, 'Information', 'DFSR', 'La réplication initiale du dossier ' + p + ' est terminée. Groupe : ' + g.name + '.'); if (s === 'Waiting') ev(n - 60000, 4102, 'Warning', 'DFSR', 'Le dossier ' + p + ' attend la réplication initiale depuis le membre principal.'); } }
  else return null;
  return out.sort((a, b) => b.at - a.at);
};
W.baseRoles = (L) => {
  L.svc = {}; L.svcMode = {}; L.vols = {}; L.rem = {}; L.fw = {}; L.boot = {}; L.sysev = {}; L.dfsn = { roots: {}, folders: {} }; L.dfsr = {}; L.laps = { self: [], read: [], err: {} }; L.deleg = []; L.tasks = []; L.repl = null; L.hot = {}; L.polx = {};
  L.dom.roles = {}; for (const [r] of W.ROLES) L.dom.roles[r] = A1;
  const S = ['FileAndStorage-Services', 'File-Services', 'FS-FileServer'], T = ['GPMC', 'RSAT', 'RSAT-AD-PowerShell', 'RSAT-ADDS', 'RSAT-DFS-Mgmt-Con', 'RSAT-FSRM-Mgmt', 'RSAT-DHCP', 'UpdateServices-RSAT'];
  L.feat = { [A1]: S.concat('AD-Domain-Services', 'DNS', 'DHCP', 'FS-DFS-Replication', 'RSAT', 'RSAT-AD-PowerShell', 'RSAT-ADDS', 'GPMC', 'RSAT-DHCP'), [A2]: S.slice(0, 1), [F1]: S.slice(), [F2]: S.slice(), [WS]: ['FileAndStorage-Services', 'Web-Server', 'UpdateServices', 'UpdateServices-RSAT', 'RSAT', 'RSAT-AD-PowerShell'], 'PC-ADMIN': T };
  const size = { [F1]: [500, 214], [F2]: [500, 11], [WS]: [300, 96], [A1]: [60, 4], [A2]: [60, 1] };
  Object.keys(W.HOSTS).forEach((h, i) => {
    const srv = /^SRV/.test(h); L.vols[h] = { 'C:': { label: srv ? 'Système' : 'Windows', size: (srv ? 100 : 237) * GB, base: Math.round((srv ? 31 + i * 1.7 : 92 + i * 3.1) * GB) } }; if (size[h]) L.vols[h]['D:'] = { label: 'Données', size: size[h][0] * GB, base: size[h][1] * GB };
    L.rem[h] = { winrm: srv, rdp: srv, nla: true }; L.boot[h] = L.t0 - (srv ? 27 : 1) * W.DAY - 5400000 * (i + 1);
    L.fw[h] = [{ name: 'FPS-SMB-In-TCP', disp: 'Partage de fichiers et d’imprimantes (SMB-Entrant)', port: '445', on: true, remote: ['Any'] }, { name: 'RemoteDesktop-UserMode-In-TCP', disp: 'Bureau à distance - Mode utilisateur (TCP-Entrant)', port: '3389', on: srv, remote: ['Any'] }, { name: 'WINRM-HTTP-In-TCP', disp: 'Gestion à distance de Windows (HTTP-Entrée)', port: '5985', on: srv, remote: ['Any'] }];
    L.hot[h] = srv ? [['KB5093377', 'Security Update', 58], ['KB5093390', 'Update', 58]] : [['KB5096251', 'Security Update', 24]];
  });
  L.dhcp = { '10.10.10.0': { name: 'Siege-Postes', start: '10.10.10.50', end: '10.10.10.220', router: '10.10.10.1', dns: ['10.10.20.10'] }, '10.10.30.0': { name: 'Boutique', start: '10.10.30.20', end: '10.10.30.120', router: '10.10.30.1', dns: ['10.10.20.10'] } };
  L.wsus = { groups: ['Pilote', 'Serveurs', 'Postes', 'Ordinateurs non attribués'], comps: W.servers.concat(W.pcsAll).map((h) => ({ name: low(h) + '.aurora.local', group: h === F2 || h === 'PC-TEST' ? 'Pilote' : /^SRV/.test(h) ? 'Serveurs' : 'Postes' })), updates: UPD.map(([kb, title, cls, prod, by, need]) => ({ kb, title, cls, prod, by, need, appr: {}, declined: false })) };
};
// Les postes reçoivent leur liste de DNS par le DHCP
op.dhcpDns = (L, scope, dns) => { const s = L.dhcp[scope]; if (!s) return 'qnone'; if (!W.isDa(L, L.who)) return 'svcdenied'; s.dns = dns; const pre = scope.replace(/0$/, ''); for (const h of W.pcsAll) if (W.info(h).ip.startsWith(pre)) L.nic[h].dns = dns.slice(); W.log(L, 'dhcp', { scope }); return null; };
})(typeof window !== 'undefined' ? window : globalThis);
