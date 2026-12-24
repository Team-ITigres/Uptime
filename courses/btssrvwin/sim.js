(function (G) {
'use strict';
/* Uptime · Windows Server au quotidien — le modèle, partie 1 : temps, machines, annuaire, dossiers, sessions (sans DOM).
   Socle repris du cours « Comptes, groupes et droits », étendu à plusieurs serveurs, deux sites et deux contrôleurs de domaine.
   Suite dans sim-gpo.js (stratégies de groupe) et sim-roles.js (rôles, réplication, mises à jour, tâches).
   La console et PowerShell passent par les mêmes opérations : même état, mêmes refus. */
const W = (G.SWX = {});
const low = (s) => String(s == null ? '' : s).toLowerCase();
const same = (a, b) => low(a) === low(b);
const copy = (o) => JSON.parse(JSON.stringify(o));
const two = (n) => String(n).padStart(2, '0');
const find = (list, x) => list.find((k) => same(k, x)) || null;
Object.assign(W, { low, same, copy, KB: 1024, MB: 1048576, GB: 1073741824 });
W.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
W.plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ================================================================ temps
W.at = (y, m, d, h = 8, mn = 0) => Date.UTC(y, m - 1, d, h, mn, 0);
W.now = (L) => L.t0 + L.clock * 1000;
W.day = (ms) => { const d = new Date(ms); return two(d.getUTCDate()) + '/' + two(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); };
W.stamp = (ms, sec) => { const d = new Date(ms); return W.day(ms) + ' ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + (sec ? ':' + two(d.getUTCSeconds()) : ''); };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
W.longDate = (ms) => { const d = new Date(ms); return JOURS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ':' + two(d.getUTCSeconds()); };
// Dates saisies : 26/02/2027, 2027-02-26, avec ou sans heure. Rend un instant ou null.
W.parseDate = (s) => {
  const t = String(s).trim(); let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?/.exec(t), y, mo, d;
  if (m) [d, mo, y] = [+m[1], +m[2], +m[3]];
  else { m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(t); if (!m) return null; [y, mo, d] = [+m[1], +m[2], +m[3]]; }
  const ms = Date.UTC(y, mo - 1, d, +(m[4] || 0), +(m[5] || 0)); const c = new Date(ms);
  return c.getUTCDate() === d && c.getUTCMonth() === mo - 1 ? ms : null;
};

// ================================================================ machines
// nom : [adresse, système, rôle affiché, genre, site, version]   genre : dc | srv | adm | pc
const S25 = 'Windows Server 2025 Standard', W11 = 'Windows 11 Entreprise', V25 = '10.0.26100', V11 = '10.0.26200';
W.HOSTS = {
  'SRV-AD01': ['10.10.20.10', S25, 'Contrôleur de domaine, DNS et DHCP du siège', 'dc', 'Siege', V25],
  'SRV-AD02': ['10.10.20.11', S25, 'Serveur neuf, membre du domaine', 'srv', 'Siege', V25],
  'SRV-FICHIERS01': ['10.10.20.30', S25, 'Serveur de fichiers du siège', 'srv', 'Siege', V25],
  'SRV-FICHIERS02': ['10.10.30.30', S25, 'Serveur de fichiers de la boutique', 'srv', 'Boutique', V25],
  'SRV-WSUS01': ['10.10.20.40', S25, 'Mises à jour (WSUS) et scripts d’administration', 'srv', 'Siege', V25],
  'PC-ADMIN': ['10.10.10.60', W11, 'Poste d’administration, avec les outils serveur', 'adm', 'Siege', V11],
  'PC-SUPPORT': ['10.10.10.61', W11, 'Ton poste de tous les jours', 'pc', 'Siege', V11],
  'PC-TEST': ['10.10.10.62', W11, 'Poste pilote du service informatique', 'pc', 'Siege', V11],
  'PC-ACCUEIL': ['10.10.10.71', W11, 'Poste de l’accueil', 'pc', 'Siege', V11],
  'PC-COMM01': ['10.10.10.74', W11, 'Poste du commerce', 'pc', 'Siege', V11],
  'PC-COMPTA02': ['10.10.10.83', W11, 'Poste de la comptabilité', 'pc', 'Siege', V11],
  'PC-BILL01': ['10.10.10.91', W11, 'Poste de la billetterie', 'pc', 'Siege', V11],
  'PC-DIR01': ['10.10.10.95', W11, 'Poste de la direction', 'pc', 'Siege', V11],
  'PC-BOUT02': ['10.10.30.22', W11, 'Poste de la boutique', 'pc', 'Boutique', V11],
};
W.host = (n) => find(Object.keys(W.HOSTS), String(n || '').replace(/\..*$/, '').replace(/^\\\\/, '').replace(/\$$/, ''));
W.byIp = (ip) => Object.keys(W.HOSTS).find((k) => W.HOSTS[k][0] === ip) || null;
W.info = (n) => { const k = W.host(n); if (!k) return null; const h = W.HOSTS[k]; return { name: k, ip: h[0], os: h[1], role: h[2], kind: h[3], site: h[4], ver: h[5], srv: /^(dc|srv)$/.test(h[3]) }; };
W.isDc = (L, h) => !!L.dom && L.dom.dcs.includes(W.host(h));
W.servers = Object.keys(W.HOSTS).filter((h) => /^SRV/.test(h));
W.pcsAll = Object.keys(W.HOSTS).filter((h) => /^PC/.test(h));
W.up = (L, h) => { const d = L.down[W.host(h)]; return !!W.host(h) && !(d === true || d > W.now(L)); };

// ================================================================ annuaire
const DN = 'DC=aurora,DC=local';
W.DELEG = 'OU=Aurora,' + DN; // l'alternant administre cette branche, et elle seule
W.PATHS = (() => {
  const u = (x) => 'OU=' + x + ',OU=Utilisateurs,' + W.DELEG;
  return { root: W.DELEG, users: 'OU=Utilisateurs,' + W.DELEG, groups: 'OU=Groupes,' + W.DELEG, left: 'OU=Departs,' + W.DELEG, u };
})();
const SERVICES = [['Accueil', 'Accueil et standard'], ['Billetterie', 'Vente des places et des abonnements'], ['Boutique', 'Vendeurs de la boutique'], ['Commerce', 'Offres et partenaires'], ['Compta', 'Comptabilité et paie'], ['Direction', 'Direction générale'], ['Formation', 'Centre de formation'], ['Informatique', 'Service informatique']];
W.SERVICES = SERVICES;
const ouRec = (dn, desc, prot = true) => ({ dn, name: W.leaf(dn), desc: desc || '', prot });
W.leaf = (dn) => { const m = /^(?:OU|CN|DC)=((?:\\,|[^,])+)/i.exec(dn); return m ? m[1].replace(/\\,/g, ',') : dn; };
W.parentDn = (dn) => dn.replace(/^(?:OU|CN)=(?:\\,|[^,])+,/i, '');
W.normDn = (dn) => String(dn).trim().replace(/\s*,\s*/g, ',').replace(/\s*=\s*/g, '=');
W.under = (dn, base) => same(dn, base) || low(dn).endsWith(',' + low(base));

const BUILTIN = {
  'Administrateurs': 'BUILTIN', 'Utilisateurs': 'BUILTIN', 'Système': 'AUTORITE NT', 'Utilisateurs authentifiés': 'AUTORITE NT', 'INTERACTIF': 'AUTORITE NT',
  'Tout le monde': '', 'CREATEUR PROPRIETAIRE': '', 'ENTERPRISE DOMAIN CONTROLLERS': 'AUTORITE NT',
};
W.BUILTIN = BUILTIN;
W.qual = (L, n) => (n in BUILTIN ? (BUILTIN[n] ? BUILTIN[n] + '\\' + n : n) : /^S-1-/.test(n) ? n : L.dom.nb + '\\' + n);
W.short = (p) => String(p).replace(/^[^\\]+\\/, '').replace(/@.*$/, '');
const RID0 = 'S-1-5-21-2718281828-3141592653-1618033988-';
W.sid = (o) => RID0 + o.rid;

W.user = (L, x) => { const k = find(Object.keys(L.ad.users), W.short(W.cnToSam(L, x))); return k ? L.ad.users[k] : null; };
W.group = (L, x) => { const k = find(Object.keys(L.ad.groups), W.short(W.cnToSam(L, x))); return k ? L.ad.groups[k] : null; };
W.comp = (L, x) => { const k = find(Object.keys(L.ad.comps), W.short(W.cnToSam(L, x)).replace(/\$$/, '')); return k ? L.ad.comps[k] : null; };
// Une identité peut être un nom de compte, un DN ou un SID
W.cnToSam = (L, x) => {
  const s = String(x == null ? '' : x).trim();
  if (/^CN=/i.test(s)) { const o = W.objects(L).find((q) => same(q.dn, W.normDn(s))); return o ? o.id : s; }
  if (/^S-1-5-21-/.test(s)) { const o = W.objects(L).find((q) => q.rid && RID0 + q.rid === s); return o ? o.id : s; }
  return s;
};
W.userDn = (u) => 'CN=' + u.cn + ',' + u.ou;
W.groupDn = (g) => 'CN=' + g.name + ',' + g.ou;
W.compDn = (c) => 'CN=' + c.name + ',' + c.ou;
W.dnOf = (L, id) => { const u = W.user(L, id); if (u) return W.userDn(u); const g = W.group(L, id); if (g) return W.groupDn(g); const c = W.comp(L, id); return c ? W.compDn(c) : null; };
W.ou = (L, dn) => L.ad.ous.find((o) => same(o.dn, W.normDn(dn))) || null;
W.containers = (L) => L.dom ? [{ dn: L.dom.dn, name: L.dom.dns, desc: '', root: true }].concat(['CN=Computers', 'CN=Users'].map((c) => ({ dn: c + ',' + L.dom.dn, name: W.leaf(c), desc: c === 'CN=Users' ? 'Default container for upgraded user accounts' : 'Default container for upgraded computer accounts', cn: true })), L.ad.ous) : [];
W.container = (L, dn) => W.containers(L).find((o) => same(o.dn, W.normDn(dn))) || null;
// Tous les objets, sous une forme commune
W.objects = (L) => [].concat(
  Object.values(L.ad.users).map((u) => ({ k: 'user', id: u.sam, name: u.cn, dn: W.userDn(u), ou: u.ou, desc: u.desc, rid: u.rid, off: !u.on })),
  Object.values(L.ad.groups).map((g) => ({ k: 'group', id: g.name, name: g.name, dn: W.groupDn(g), ou: g.ou, desc: g.desc, rid: g.rid })),
  Object.values(L.ad.comps).map((c) => ({ k: 'computer', id: c.name + '$', name: c.name, dn: W.compDn(c), ou: c.ou, desc: c.desc, rid: c.rid, off: !c.on })));
W.childrenOf = (L, dn) => ({ ous: W.containers(L).filter((o) => !o.root && same(W.parentDn(o.dn), dn)), objs: W.objects(L).filter((o) => same(o.ou, dn)) });
W.canon = (L, dn) => { const parts = []; let d = dn; while (d && !/^DC=/i.test(d)) { parts.unshift(W.leaf(d)); d = W.parentDn(d); } return [L.dom.dns].concat(parts).join('/'); };

// Toutes les identités dont une session porte le nom : elle-même, ses groupes, et les groupes de ses groupes.
// Une liste de distribution ne donne jamais d'accès : elle ne sert qu'à écrire à plusieurs personnes.
W.groupsOf = (L, sam) => {
  const set = new Set(['Tout le monde', 'Utilisateurs authentifiés']), pc = /\$$/.test(String(sam)) && W.comp(L, sam);
  if (pc) { set.add(pc.name + '$'); set.add(W.isDc(L, pc.name) ? 'Contrôleurs de domaine' : 'Ordinateurs du domaine'); let go = true; while (go) { go = false; for (const g of Object.values(L.ad.groups)) if (!set.has(g.name) && g.m.some((x) => set.has(x))) { set.add(g.name); go = true; } } return set; }
  const u = W.user(L, sam);
  if (!u) return set;
  set.add(u.sam); set.add('Utilisateurs du domaine'); set.add('INTERACTIF');
  let more = true;
  while (more) { more = false; for (const g of Object.values(L.ad.groups)) if (g.cat === 'Security' && !set.has(g.name) && g.m.some((x) => set.has(x))) { set.add(g.name); more = true; } }
  set.add('Utilisateurs'); if (set.has('Admins du domaine')) set.add('Administrateurs');
  if (set.has('GG-Support-Admin')) set.add('Administrateurs');
  return set;
};
W.directGroups = (L, id) => Object.values(L.ad.groups).filter((g) => g.m.some((x) => same(x, id)));
// Membres réels d'un groupe, en ouvrant les groupes rangés dedans
W.allMembers = (L, name, seen = new Set()) => { const g = W.group(L, name); if (!g || seen.has(g.name)) return []; seen.add(g.name); return [...new Set(g.m.flatMap((x) => (L.ad.groups[x] ? W.allMembers(L, x, seen) : [x])))]; };
// Le chemin qui mène d'une personne à un groupe : [personne, groupe, groupe, …]
W.why = (L, sam, target) => {
  const q = [[sam]], seen = new Set([sam]);
  while (q.length) { const p = q.shift(), at = p[p.length - 1]; if (same(at, target)) return p; for (const g of Object.values(L.ad.groups)) if (g.cat === 'Security' && !seen.has(g.name) && g.m.includes(at)) { seen.add(g.name); q.push(p.concat(g.name)); } }
  return null;
};
// Un nom saisi par l'utilisateur devient une identité connue, ou null
W.resolve = (L, name) => {
  let s = String(name || '').trim().replace(/^["']|["']$/g, ''); if (!s) return null;
  if (/^S-1-5-21-/.test(s) && s === W.cnToSam(L, s)) return s;
  const pre = /^([^\\]+)\\/.exec(s); s = s.replace(/^[^\\]+\\/, '');
  const b = find(Object.keys(BUILTIN), s) || ({ system: 'Système', everyone: 'Tout le monde', administrators: 'Administrateurs', users: 'Utilisateurs', 'authenticated users': 'Utilisateurs authentifiés', systeme: 'Système' })[low(s)];
  if (b && !(pre && L.dom && same(pre[1], L.dom.nb))) return b;
  const g = W.group(L, s); if (g) return g.name;
  const u = W.user(L, s); if (u) return u.sam;
  const byName = Object.values(L.ad.users).filter((x) => same(x.cn, s)); if (byName.length === 1) return byName[0].sam;
  const c = W.comp(L, s); return c ? c.name + '$' : null;
};
// Recherche par début de nom, comme le bouton « Vérifier les noms »
W.search = (L, text, kinds) => { const t = low(text).trim(); return W.objects(L).filter((o) => (!kinds || kinds.includes(o.k)) && (!t || low(o.name).includes(t) || low(o.id).startsWith(t) || W.plain(low(o.name)).includes(W.plain(t)))); };

// ================================================================ mots de passe
W.POLICY = { min: 12, history: 24, maxAge: 0, lock: 5, lockMin: 30 };
W.pwKinds = (p) => [/[a-zà-ÿ]/, /[A-ZÀ-Þ]/, /\d/, /[^A-Za-zÀ-ÿ0-9]/].filter((r) => r.test(p)).length;
W.pwBad = (u, p) => {
  if (String(p).length < W.POLICY.min) return 'court';
  if (W.pwKinds(p) < 3) return 'simple';
  const parts = [u.sam].concat(String(u.cn || '').split(/[\s,.\-_#]+/)).filter((x) => x.length >= 3);
  if (parts.some((x) => low(p).includes(low(x)))) return 'nom';
  if ((u.hist || []).includes(p) || u.pw === p) return 'deja';
  return null;
};
W.PWWHY = { court: 'il fait moins de ' + 12 + ' caractères', simple: 'il lui faut trois sortes de caractères parmi minuscules, majuscules, chiffres et signes', nom: 'il contient le nom de la personne', deja: 'il a déjà servi pour ce compte' };

// ================================================================ fichiers : droits NTFS et partages
W.R = { R: 1, X: 2, W: 4, D: 8, P: 16, O: 32 };
W.MASK = { F: 63, M: 15, RX: 3, R: 1, W: 4 };
W.maskName = (m) => (m === 63 ? 'F' : m === 15 ? 'M' : m === 3 ? 'RX' : m === 1 ? 'R' : m === 4 ? 'W' : m === 7 ? 'RX,W' : m === 5 ? 'R,W' : 'S');
W.PSR = { F: 'FullControl', M: 'Modify, Synchronize', RX: 'ReadAndExecute, Synchronize', R: 'Read, Synchronize', W: 'Write, Synchronize', 'RX,W': 'Write, ReadAndExecute, Synchronize', 'R,W': 'Write, Read, Synchronize', S: 'Synchronize' };
W.FR = { F: 'Contrôle total', M: 'Modification', RX: 'Lecture et exécution', R: 'Lecture', W: 'Écriture', 'RX,W': 'Lecture et exécution, écriture', 'R,W': 'Lecture, écriture', S: 'Spéciales' };
W.SHARE = { Full: 63, Change: 15, Read: 3 };
W.SHARE_FR = { Full: 'Contrôle total', Change: 'Modifier', Read: 'Lecture' };
const ace = (p, r, o) => Object.assign({ p, m: typeof r === 'number' ? r : W.MASK[r], t: 'A', kids: true, me: true }, o);
W.ace = ace;
W.normPath = (p) => { let s = String(p).replace(/\//g, '\\').replace(/(.)\\+/g, '$1\\').replace(/\\+$/, ''); if (/^[a-z]:$/i.test(s)) s += '\\'; return s.replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':'); };
W.fs = (L, h) => L.fs[W.host(h)] || null;
W.dirKey = (fs, p) => { const n = W.normPath(p); return find(Object.keys(fs.dirs), n); };
W.fileKey = (fs, p) => find(Object.keys(fs.files), W.normPath(p));
W.parentOf = (p) => { const s = W.normPath(p); if (/^[A-Z]:\\$/.test(s)) return null; const i = s.lastIndexOf('\\'), q = s.slice(0, i); return /^[A-Z]:$/.test(q) ? q + '\\' : q; };
W.base = (p) => p.slice(p.lastIndexOf('\\') + 1);
W.join = (a, b) => (/\\$/.test(a) ? a + b : a + '\\' + b);
W.subdirs = (fs, p) => Object.keys(fs.dirs).filter((k) => W.parentOf(k) && same(W.parentOf(k), p)).sort((a, b) => a.localeCompare(b, 'fr'));
W.filesIn = (fs, p) => Object.keys(fs.files).filter((k) => same(W.parentOf(k), p)).sort((a, b) => a.localeCompare(b, 'fr'));
// Lignes d'un dossier : les siennes, puis celles reçues du parent tant que l'héritage n'est pas coupé
W.acl = (fs, p) => {
  const k = W.dirKey(fs, p); if (!k) { const f = W.fileKey(fs, p); return f ? W.acl(fs, W.parentOf(f)).filter((a) => a.kids).map((a) => Object.assign({}, a, { inh: true, me: true })) : null; }
  const d = fs.dirs[k], own = d.aces.map((a) => Object.assign({}, a, { inh: false })), up = W.parentOf(k);
  if (d.prot || !up) return own;
  return own.concat((W.acl(fs, up) || []).filter((a) => a.kids).map((a) => Object.assign({}, a, { inh: true, me: a.p !== 'CREATEUR PROPRIETAIRE' })));
};
// Refus avant autorisations, et réglages du dossier avant réglages hérités
const add = (list, set) => {
  const mine = list.filter((a) => a.me && set.has(a.p)); let ok = 0, no = 0;
  for (const inh of [false, true]) { for (const a of mine.filter((x) => !!x.inh === inh && x.t === 'D')) no |= a.m & ~ok; for (const a of mine.filter((x) => !!x.inh === inh && x.t === 'A')) ok |= a.m & ~no; }
  return ok;
};
const setOf = (L, who) => (who instanceof Set ? who : W.groupsOf(L, who));
W.ntfs = (L, h, p, who) => { const fs = W.fs(L, h), l = fs && W.acl(fs, p); return l ? add(l, setOf(L, who)) : 0; };
W.shareKey = (L, h, n) => { const fs = W.fs(L, h); return fs ? find(Object.keys(fs.shares), n) : null; };
W.share = (L, h, n) => { const k = W.shareKey(L, h, n); return k ? Object.assign({ name: k }, W.fs(L, h).shares[k]) : null; };
W.shareMask = (L, h, n, who) => { const s = W.share(L, h, n); if (!s) return 0; const set = setOf(L, who); let ok = 0, no = 0; for (const a of s.acc) if (set.has(a.p)) { if (a.t === 'D') no |= W.SHARE[a.r]; else ok |= W.SHARE[a.r]; } return ok & ~no; };
// Par le réseau, il faut passer les deux portes : le partage ET les droits du dossier
W.eff = (L, h, n, sub, who) => { const s = W.share(L, h, n); if (!s) return 0; return W.shareMask(L, h, n, who) & W.ntfs(L, h, sub ? W.join(s.path, sub) : s.path, who); };
W.canRead = (m) => (m & 1) === 1;
W.canWrite = (m) => (m & 13) === 13; // lire, écrire et supprimer : « Modification »
W.level = (m) => (m === 63 ? 'Contrôle total' : W.canWrite(m) ? 'Modification' : m & 4 ? 'Écriture partielle' : W.canRead(m) ? 'Lecture' : 'Aucun');
// Qui doit faire quoi : rend vrai si la personne a exactement ce niveau sur \\serveur\partage\sous-dossier
W.has = (L, sam, n, sub, lvl, h = 'SRV-FICHIERS01') => { const m = W.eff(L, h, n, sub, sam); return lvl === '-' ? !(m & 5) : lvl === 'L' ? W.canRead(m) && !(m & 12) : W.canWrite(m) && !(m & 16); };
W.unc = (p) => { const m = /^\\\\([^\\]+)(?:\\([^\\]+))?(?:\\(.*))?$/.exec(String(p).replace(/\//g, '\\').replace(/(.)\\+$/, '$1')); return m ? { srv: m[1], share: m[2] || null, sub: (m[3] || '').replace(/\\+$/, '') } : null; };

// ================================================================ sessions et accès par le réseau
W.sess = (L, pc) => L.sess[W.host(pc)] || null;
// Ouvrir une session, c'est recevoir un jeton : la liste de ses groupes À CET INSTANT. Un groupe ajouté ensuite n'y est pas.
W.logon = (L, pc, who, pw, o = {}) => {
  const h = W.host(pc), c = L.ad.comps[h];
  if (!L.dom || !c) return 'nodom';
  const no = (why, u) => { W.log(L, 'logon', { pc: h, u: u || String(who), ok: false, why }); return why; };
  const dc = W.findDc(L, h); if (!dc) return no('nodc');
  const u = W.user(L, who); if (!u) return no('bad');
  if (u.lock) return no('locked', u.sam);
  if (pw !== u.pw) { u.bad = (u.bad || 0) + 1; if (u.bad >= W.POLICY.lock) u.lock = W.now(L); return no(u.lock ? 'locked' : 'bad', u.sam); }
  if (!u.on) return no('disabled', u.sam);
  if (u.exp && u.exp <= W.now(L)) return no('expired', u.sam);
  u.bad = 0;
  if (u.must) return no('must', u.sam);
  if (!o.dry) W.open(L, h, u.sam);
  W.log(L, 'logon', { pc: h, u: u.sam, ok: true, dc }); return null;
};
// Ouvre vraiment la session : jeton neuf, puis stratégies de l'utilisateur
W.open = (L, h, sam) => { L.sess[h] = { pc: h, u: sam, set: [...W.groupsOf(L, sam)] }; W.user(L, sam).last = W.now(L); if (W.gpupdate) W.gpupdate(L, h, 'user', 'logon'); };
W.logoff = (L, pc) => { L.sess[W.host(pc)] = null; };
W.changePw = (L, who, old, nw) => { const u = W.user(L, who); if (!u || u.pw !== old) return 'bad'; const w = W.pwBad(u, nw); if (w) return 'pw:' + w; (u.hist = u.hist || []).push(u.pw); u.pw = nw; u.must = false; u.pwAt = W.now(L); W.log(L, 'changepw', { u: u.sam }); return null; };
W.LOGERR = {
  bad: 'Le nom d’utilisateur ou le mot de passe est incorrect. Réessayez.',
  locked: 'Le compte référencé est actuellement verrouillé et ne peut pas être utilisé pour se connecter.',
  disabled: 'Votre compte a été désactivé. Contactez votre administrateur système.',
  expired: 'Le compte de l’utilisateur a expiré.',
  must: 'Le mot de passe de l’utilisateur doit être changé avant de se connecter.',
  nodc: 'Nous ne pouvons pas vous connecter avec ces informations d’identification, car votre domaine n’est pas disponible.',
  nodom: 'Le domaine spécifié n’existe pas ou n’a pas pu être contacté.',
};
// Un geste sur \\serveur\partage\… ou \\aurora.local\espace\… au nom de la session : list, read, new, write, add, del, mkdir
W.net = (L, pc, path, act, text, o = {}) => {
  const s = pc && typeof pc === 'object' ? pc : W.sess(L, pc); if (!s || !s.set) return { err: 'nosess' };
  let u = W.unc(path), via = null; const from = s.pc || W.host(pc) || 'PC-ADMIN';
  if (u && L.dom && (same(u.srv, L.dom.dns) || same(u.srv, L.dom.nb))) {
    const r = W.dfsResolve(L, path, from); if (r.err) return r; if (r.dirs || r.shares) { W.log(L, 'net', { u: s.u, pc: from, share: 'dfs', sub: '', act, ok: true, via: String(path) }); return r; }
    via = r.via; u = W.unc(r.unc);
  }
  const h = u && W.host(u.srv), set = new Set(s.set);
  if (!u || !h || !L.fs[h] || !W.up(L, h) || W.svc(L, h, 'LanmanServer') !== 'Running') return { err: 'nohost' };
  if (!u.share) return { shares: Object.keys(L.fs[h].shares).filter((n) => !/\$$/.test(n)) };
  const sh = W.share(L, h, u.share); if (!sh) return { err: 'noshare' };
  const fs = L.fs[h], full = u.sub ? W.join(sh.path, u.sub) : sh.path, sm = W.shareMask(L, h, sh.name, set);
  const log = (ok, why) => W.log(L, 'net', { u: s.u, pc: from, h, share: sh.name, sub: u.sub, act, ok, via, why });
  const done = (ok, extra) => { log(ok, ok ? null : 'denied'); return ok ? Object.assign({ ok: true, host: h, path: full, share: sh.name, via }, extra) : { err: 'denied', share: sh.name, by: sm & need ? 'ntfs' : 'partage' }; };
  let need = 1;
  const isDir = W.dirKey(fs, full), isFile = W.fileKey(fs, full), par = W.parentOf(full);
  const m = (p) => sm & W.ntfs(L, h, p, set);
  if (act === 'list') { if (!sm) return done(false); if (!isDir) return isFile ? done(W.canRead(m(isFile)), { file: isFile }) : { err: 'nopath' }; if (!W.canRead(m(isDir))) return done(false); return done(true, { dirs: W.subdirs(fs, isDir).filter((d) => !sh.abe || W.canRead(m(d))), files: W.filesIn(fs, isDir) }); }
  if (act === 'read') { if (!isFile) return W.canRead(m(W.dirKey(fs, par) || full)) ? { err: 'nopath' } : done(false); return done(W.canRead(m(isFile)), { text: fs.files[isFile].t }); }
  if (act === 'del') { need = 8; if (!isFile && !isDir) return { err: 'nopath' }; if (!(m(isFile || isDir) & 8)) return done(false); if (isFile) delete fs.files[isFile]; else if (W.subdirs(fs, isDir).length || W.filesIn(fs, isDir).length) return { err: 'notempty' }; else delete fs.dirs[isDir]; W.dfsrPush(L, h, isFile || isDir, true); return done(true); }
  need = 4;
  const into = W.dirKey(fs, par); if (!into) return { err: 'nopath' };
  if (!(m(into) & 4)) return done(false);
  if (act === 'mkdir') { if (isDir) return { err: 'exists' }; fs.dirs[full] = { aces: [], prot: false, owner: s.u }; W.dfsrPush(L, h, full); return done(true); }
  if (isDir) return { err: 'denied' };
  const old = isFile && fs.files[isFile]; if (act === 'new' && old) return { err: 'exists' };
  const t = act === 'add' && old ? old.t + text : text || '', len = o.len || new Blob8(t).size;
  const stop = W.fsrmStop(L, h, full, len - (old ? old.len : 0)); if (stop) { log(false, stop); W.log(L, 'fsrm', { h, p: full, why: stop, u: s.u }); return { err: stop, share: sh.name }; }
  fs.files[isFile || full] = { t, by: s.u, at: W.now(L), len }; W.dfsrPush(L, h, isFile || full); return done(true);
};
function Blob8(t) { let n = 0; for (const c of t) n += c.codePointAt(0) > 127 ? 2 : 1; this.size = n; }
W.size = (t) => new Blob8(t).size;

// Explique un accès comme on le raconterait à un collègue : quelle ligne s'applique, par quel groupe, et quelle porte limite
W.explain = (L, sam, h, path) => {
  const fs = W.fs(L, h), k = fs && W.dirKey(fs, path); if (!k || !W.user(L, sam)) return null;
  const set = W.groupsOf(L, sam), lines = W.acl(fs, k).filter((a) => a.me && set.has(a.p)).map((a) => ({ p: a.p, m: a.m, t: a.t, inh: !!a.inh, chain: W.why(L, W.user(L, sam).sam, a.p) || [W.user(L, sam).sam, a.p] }));
  const n = Object.keys(fs.shares).filter((x) => { const s = fs.shares[x].path; return same(s, k) || low(k).startsWith(low(s) + '\\'); }).sort((a, b) => fs.shares[b].path.length - fs.shares[a].path.length)[0];
  const ntfs = W.ntfs(L, h, k, set), sm = n ? W.shareMask(L, h, n, set) : null;
  return { path: k, share: n || null, lines, ntfs, sm, eff: sm == null ? ntfs : sm & ntfs, by: sm == null ? null : (sm & ntfs) === ntfs ? (ntfs === sm ? null : 'ntfs') : 'partage' };
};

// ================================================================ messages d'erreur : ce que dit l'outil, et l'aide d'Uptime
// code : [message, catégorie PowerShell, identifiant, aide]
W.ERR = {
  denied: ['Droits d’accès insuffisants pour effectuer l’opération', 'PermissionDenied', 'ActiveDirectoryServer:8344', 'Ton compte n’administre que la branche OU=Aurora. Le reste demande un administrateur du domaine : signale, ne force pas.'],
  exists: ['Le compte spécifié existe déjà', 'ResourceExists', 'ActiveDirectoryServer:1316', 'Ce nom d’ouverture de session est pris. Vérifie si la personne a déjà un compte avant d’en inventer un autre.'],
  gexists: ['Le groupe spécifié existe déjà', 'ResourceExists', 'ActiveDirectoryServer:1318', 'Un groupe porte déjà ce nom. Regarde ses membres : c’est peut-être celui qu’il te faut.'],
  cnexists: ['Une tentative d’ajout d’un objet dans l’annuaire avec un nom déjà utilisé s’est produite', 'ResourceExists', 'ActiveDirectoryServer:8305', 'Deux objets d’une même unité d’organisation ne peuvent pas porter le même nom complet.'],
  nopath: ['Objet d’annuaire non trouvé', 'ObjectNotFound', 'ActiveDirectoryCmdlet:ADIdentityNotFoundException', 'Le chemin -Path doit exister. Copie-le depuis Get-ADOrganizationalUnit -Filter *.'],
  longsam: ['Le nom fourni n’est pas un nom de compte correctement formé.', 'NotSpecified', 'ActiveDirectoryServer:1315', 'Le nom d’ouverture de session « antérieur à Windows 2000 » compte 20 caractères au plus, sans ces signes : " / \\ [ ] : ; | = , + * ? < >'],
  pw: ['Le mot de passe ne répond pas aux spécifications de longueur, de complexité ou d’historique du domaine.', 'InvalidData', 'ActiveDirectoryServer:1325', 'Règle d’Aurora : 12 caractères au moins, trois sortes de caractères, et pas le nom de la personne.'],
  nopw: ['Le mot de passe ne répond pas aux spécifications de longueur, de complexité ou d’historique du domaine.', 'InvalidData', 'ActiveDirectoryServer:1325', 'Un compte sans mot de passe reste désactivé. Donne-lui d’abord un mot de passe provisoire.'],
  member: ['Le compte de membre spécifié appartient déjà au groupe', 'ResourceExists', 'ActiveDirectoryServer:1320', 'Rien à faire : la personne est déjà dans ce groupe.'],
  notmember: ['Le compte de membre spécifié n’appartient pas au groupe', 'ObjectNotFound', 'ActiveDirectoryServer:1321', 'Cette personne n’est pas membre directe. Elle y est peut-être par un autre groupe.'],
  gldl: ['Un groupe global ne peut pas avoir de groupe local comme membre.', 'InvalidOperation', 'ActiveDirectoryServer:8517', 'Le sens est toujours : la personne, puis le groupe global (GG), puis le groupe de domaine local (DL).'],
  loop: ['Un groupe ne peut pas être son propre membre.', 'InvalidOperation', 'ActiveDirectoryServer:8335', 'Relis les deux noms : tu as donné deux fois le même groupe.'],
  prot: ['Accès refusé', 'PermissionDenied', 'ActiveDirectoryServer:5', 'Cette unité d’organisation est protégée des suppressions accidentelles.'],
  notempty: ['L’annuaire peut effectuer l’opération demandée uniquement sur un objet feuille.', 'InvalidOperation', 'ActiveDirectoryServer:8213', 'L’unité contient encore des objets : déplace-les d’abord.'],
  nomap: ['Le mappage entre les noms de compte et les ID de sécurité n’a pas été effectué.', 'InvalidArgument', 'Windows System Error 1332', 'Aucun compte ni groupe ne porte ce nom. Vérifie l’orthographe, et les guillemets si le nom contient une espace.'],
  shared: ['Le nom a déjà été partagé.', 'ResourceExists', 'Windows System Error 2118', 'Un partage porte déjà ce nom : Get-SmbShare les liste tous.'],
  nodir: ['Le fichier spécifié est introuvable.', 'ObjectNotFound', 'Windows System Error 2', 'Le dossier doit exister avant d’être partagé.'],
  noshare: ['Aucun objet MSFT_SMBShare trouvé avec la propriété « Name » égale à la valeur demandée.', 'ObjectNotFound', 'CmdletizationQuery_NotFound_Name', 'Ce partage n’existe pas sur ce serveur : Get-SmbShare les liste tous.'],
  acl: ['Accès refusé.', 'PermissionDenied', 'UnauthorizedAccess', 'Il faut le contrôle total sur un dossier pour en changer les droits.'],
  direxists: ['Un élément avec le nom spécifié existe déjà.', 'ResourceExists', 'DirectoryExist', 'Le dossier est déjà là : inutile de le recréer.'],
  date: ['La date indiquée n’est pas valide.', 'InvalidArgument', 'ParameterArgumentTransformationError', 'Écris la date jour/mois/année, par exemple 26/02/2027.'],
};
W.uiErr = (code) => { const k = String(code).split(':')[0], e = W.ERR[k]; const why = /^pw:/.test(code) ? ' Ici, ' + W.PWWHY[code.slice(3)] + '.' : ''; return e ? { m: e[0], tip: e[3] + why } : { m: String(code), tip: '' }; };

// ================================================================ opérations d'administration. Rendent null si tout va bien, sinon un code d'erreur.
// Qui agit ? Un membre d'Admins du domaine peut tout ; le compte de l'alternant, seulement la branche Aurora
W.isDa = (L, u) => W.allMembers(L, 'Admins du domaine').includes(u);
W.canAdmin = (L, dn) => W.isDa(L, L.who) || (W.under(dn, W.DELEG) && !W.under(dn, 'OU=Informatique,' + W.PATHS.users));
const op = (W.op = {});
const rid = (L) => ++L.ad.rid;
const badSam = (s) => !s || s.length > 20 || /["/\\[\]:;|=,+*?<>@]/.test(s);
op.newOu = (L, name, parent, desc = '', prot = true) => {
  const p = W.container(L, parent || L.dom.dn); if (!p) return 'nopath'; if (!W.canAdmin(L, p.dn)) return 'denied';
  const dn = 'OU=' + name.trim() + ',' + p.dn; if (W.ou(L, dn)) return 'cnexists';
  L.ad.ous.push({ dn, name: name.trim(), desc, prot }); W.log(L, 'newou', { dn }); return null;
};
op.delOu = (L, dn) => { const o = W.ou(L, dn); if (!o) return 'nopath'; if (!W.canAdmin(L, o.dn)) return 'denied'; if (o.prot) return 'prot'; const c = W.childrenOf(L, o.dn); if (c.ous.length || c.objs.length) return 'notempty'; L.ad.ous = L.ad.ous.filter((x) => x !== o); return null; };
op.setOu = (L, dn, f) => { const o = W.ou(L, dn); if (!o) return 'nopath'; if (!W.canAdmin(L, o.dn)) return 'denied'; Object.assign(o, f); return null; };
// f : sam, gn, sn, cn, upn, ou, pw, on, must, never, cant, exp, desc, title, dept, office, phone, mgr
op.newUser = (L, f) => {
  const ou = W.container(L, f.ou || 'CN=Users,' + L.dom.dn); if (!ou) return 'nopath'; if (!W.canAdmin(L, ou.dn)) return 'denied';
  const sam = String(f.sam || '').trim(); if (badSam(sam)) return 'longsam';
  if (W.user(L, sam) || L.ad.groups[sam]) return 'exists';
  if (W.objects(L).some((o) => same(o.ou, ou.dn) && same(o.name, f.cn))) return 'cnexists';
  if (f.mgr && !W.user(L, f.mgr)) return 'nopath';
  const u = { sam, gn: f.gn || '', sn: f.sn || '', cn: f.cn, upn: f.upn || '', ou: ou.dn, desc: f.desc || '', title: f.title || '', dept: f.dept || '', office: f.office || '', phone: f.phone || '', mail: f.mail || '', mgr: f.mgr ? W.user(L, f.mgr).sam : '', on: false, pw: null, must: !!f.must, never: !!f.never, cant: !!f.cant, exp: f.exp || null, lock: 0, bad: 0, last: null, at: W.now(L), rid: rid(L), hist: [], fresh: true };
  L.ad.users[sam] = u; W.log(L, 'newuser', { u: sam });
  if (f.pw) { const b = W.pwBad(u, f.pw); if (b) return 'pw:' + b; u.pw = f.pw; u.pwAt = W.now(L); }
  if (f.on) { if (!u.pw) return 'nopw'; u.on = true; }
  return null;
};
op.setUser = (L, sam, f) => {
  const u = W.user(L, sam); if (!u) return 'nopath'; if (!W.canAdmin(L, u.ou)) return 'denied';
  if (f.mgr) { const m = W.user(L, f.mgr); if (!m) return 'nopath'; f.mgr = m.sam; }
  if (f.sam && !same(f.sam, u.sam)) { if (badSam(f.sam)) return 'longsam'; if (W.user(L, f.sam)) return 'exists'; const old = u.sam; delete L.ad.users[old]; u.sam = f.sam; L.ad.users[u.sam] = u; rename(L, old, u.sam); }
  if (f.on && !u.pw) return 'nopw';
  Object.assign(u, f); W.log(L, 'setuser', { u: u.sam, f: Object.keys(f) }); return null;
};
op.setPw = (L, sam, pw) => { const u = W.user(L, sam); if (!u) return 'nopath'; if (!W.canAdmin(L, u.ou)) return 'denied'; const b = W.pwBad(u, pw); if (b) return 'pw:' + b; if (u.pw) (u.hist = u.hist || []).push(u.pw); u.pw = pw; u.pwAt = W.now(L); u.forgot = false; W.log(L, 'setpw', { u: u.sam }); return null; };
op.enable = (L, sam, on) => { const u = W.user(L, sam), c = !u && W.comp(L, sam), o = u || c; if (!o) return 'nopath'; if (!W.canAdmin(L, o.ou)) return 'denied'; if (on && u && !u.pw) return 'nopw'; o.on = on; W.log(L, on ? 'enable' : 'disable', { u: u ? u.sam : c.name }); return null; };
op.unlock = (L, sam) => { const u = W.user(L, sam); if (!u) return 'nopath'; if (!W.canAdmin(L, u.ou)) return 'denied'; u.lock = 0; u.bad = 0; W.log(L, 'unlock', { u: u.sam }); return null; };
// Supprimer un compte ou un groupe laisse son numéro (SID) sur les dossiers : le nom, lui, n'existe plus
function rename(L, from, to) {
  for (const g of Object.values(L.ad.groups)) g.m = g.m.map((x) => (x === from ? to : x)).filter(Boolean);
  for (const fs of Object.values(L.fs)) { for (const d of Object.values(fs.dirs)) for (const a of d.aces) if (a.p === from && to) a.p = to; for (const s of Object.values(fs.shares)) for (const a of s.acc) if (a.p === from && to) a.p = to; }
}
const orphan = (L, name, r) => { for (const g of Object.values(L.ad.groups)) g.m = g.m.filter((x) => x !== name); for (const fs of Object.values(L.fs)) { for (const d of Object.values(fs.dirs)) for (const a of d.aces) if (a.p === name) a.p = RID0 + r; for (const s of Object.values(fs.shares)) for (const a of s.acc) if (a.p === name) a.p = RID0 + r; } };
op.del = (L, id) => {
  const u = W.user(L, id), g = !u && W.group(L, id), c = !u && !g && W.comp(L, id), o = u || g || c; if (!o) return 'nopath'; if (!W.canAdmin(L, o.ou)) return 'denied';
  if (u) { delete L.ad.users[u.sam]; orphan(L, u.sam, u.rid); W.log(L, 'del', { u: u.sam }); } else if (g) { delete L.ad.groups[g.name]; orphan(L, g.name, g.rid); W.log(L, 'del', { g: g.name }); } else { delete L.ad.comps[c.name]; W.log(L, 'del', { c: c.name }); }
  return null;
};
op.newGroup = (L, f) => {
  const ou = W.container(L, f.ou || 'CN=Users,' + L.dom.dn); if (!ou) return 'nopath'; if (!W.canAdmin(L, ou.dn)) return 'denied';
  const n = String(f.name || '').trim(); if (!n || /["/\\[\]:;|=,+*?<>]/.test(n)) return 'longsam'; if (W.group(L, n) || W.user(L, n) || n in BUILTIN) return 'gexists';
  L.ad.groups[n] = { name: n, scope: f.scope || 'Global', cat: f.cat || 'Security', ou: ou.dn, desc: f.desc || '', m: [], rid: rid(L), at: W.now(L) }; W.log(L, 'newgroup', { g: n }); return null;
};
op.setGroup = (L, name, f) => { const g = W.group(L, name); if (!g) return 'nopath'; if (!W.canAdmin(L, g.ou)) return 'denied'; Object.assign(g, f); return null; };
op.addMember = (L, name, id) => {
  const g = W.group(L, name); if (!g) return 'nopath'; const m = W.group(L, id) || W.user(L, id) || W.comp(L, id); if (!m) return 'nopath'; if (!W.canAdmin(L, g.ou)) return 'denied';
  const key = m.sam || (m.scope ? m.name : m.name + '$'); if (key === g.name) return 'loop'; if (g.m.includes(key)) return 'member';
  if (m.scope === 'DomainLocal' && g.scope !== 'DomainLocal') return 'gldl';
  g.m.push(key); W.log(L, 'addmember', { g: g.name, m: key }); return null;
};
op.delMember = (L, name, id) => { const g = W.group(L, name); if (!g) return 'nopath'; const m = W.group(L, id) || W.user(L, id) || W.comp(L, id); if (!m) return 'nopath'; if (!W.canAdmin(L, g.ou)) return 'denied'; const key = m.sam || (m.scope ? m.name : m.name + '$'); if (!g.m.includes(key)) return 'notmember'; g.m = g.m.filter((x) => x !== key); W.log(L, 'delmember', { g: g.name, m: key }); return null; };
op.move = (L, id, to) => { const c = W.container(L, to); if (!c) return 'nopath'; const o = W.user(L, id) || W.group(L, id) || W.comp(L, id); if (!o) return 'nopath'; if (!W.canAdmin(L, o.ou) || !W.canAdmin(L, c.dn)) return 'denied'; o.ou = c.dn; W.log(L, 'move', { id: o.sam || o.name, to: c.dn }); return null; };

// --- serveur de fichiers (l'administrateur du serveur garde toujours la main : il est propriétaire des dossiers)
op.mkdir = (L, h, p) => { const fs = W.fs(L, h), n = W.normPath(p); if (!fs) return 'nodir'; if (W.dirKey(fs, n)) return 'direxists'; const up = []; let q = n; while (q && !W.dirKey(fs, q)) { up.unshift(q); q = W.parentOf(q); } if (!q) return 'nodir'; for (const x of up) fs.dirs[x] = { aces: [], prot: false, owner: 'Administrateurs', at: W.now(L) }; W.log(L, 'mkdir', { h: W.host(h), p: n }); return null; };
op.rmdir = (L, h, p, rec) => { const fs = W.fs(L, h), k = fs && W.dirKey(fs, p); if (!k) return 'nodir'; const kids = Object.keys(fs.dirs).filter((x) => low(x).startsWith(low(k) + '\\')), files = Object.keys(fs.files).filter((x) => low(x).startsWith(low(k) + '\\')); if ((kids.length || files.length) && !rec) return 'notempty'; for (const x of kids.concat(k)) delete fs.dirs[x]; for (const x of files) delete fs.files[x]; return null; };
op.newShare = (L, h, f) => {
  const fs = W.fs(L, h), k = fs && W.dirKey(fs, f.path); if (!k) return 'nodir'; if (W.shareKey(L, h, f.name)) return 'shared';
  const acc = []; for (const a of f.acc || []) { const p = W.resolve(L, a[0]); if (!p) return 'nomap'; acc.push({ p, r: a[1], t: a[2] || 'A' }); }
  fs.shares[f.name] = { path: k, desc: f.desc || '', abe: !!f.abe, acc: acc.length ? acc : [{ p: 'Tout le monde', r: 'Read', t: 'A' }] }; W.log(L, 'newshare', { n: f.name }); return null;
};
op.setShare = (L, h, n, f) => { const k = W.shareKey(L, h, n); if (!k) return 'noshare'; Object.assign(W.fs(L, h).shares[k], f); W.log(L, 'setshare', { n: k }); return null; };
op.delShare = (L, h, n) => { const k = W.shareKey(L, h, n); if (!k) return 'noshare'; delete W.fs(L, h).shares[k]; W.log(L, 'delshare', { n: k }); return null; };
op.shareGrant = (L, h, n, who, r, t = 'A') => { const k = W.shareKey(L, h, n); if (!k) return 'noshare'; const p = W.resolve(L, who); if (!p) return 'nomap'; const s = W.fs(L, h).shares[k]; s.acc = s.acc.filter((a) => !(a.p === p && a.t === t)).concat({ p, r, t }); W.log(L, 'shareacc', { n: k }); return null; };
op.shareRevoke = (L, h, n, who) => { const k = W.shareKey(L, h, n); if (!k) return 'noshare'; const p = W.resolve(L, who); if (!p) return 'nomap'; const s = W.fs(L, h).shares[k]; s.acc = s.acc.filter((a) => a.p !== p); W.log(L, 'shareacc', { n: k }); return null; };
op.grant = (L, h, path, who, m, o = {}) => {
  const fs = W.fs(L, h), k = fs && W.dirKey(fs, path); if (!k) return 'nodir'; const p = W.resolve(L, who); if (!p) return 'nomap'; const d = fs.dirs[k], t = o.t || 'A', kids = o.kids !== false;
  if (o.replace) d.aces = d.aces.filter((a) => !(a.p === p && a.t === t));
  const old = d.aces.find((a) => a.p === p && a.t === t && a.kids === kids); if (old) old.m |= m; else d.aces.push(ace(p, m, { t, kids }));
  W.log(L, 'acl', { p: k }); return null;
};
op.revoke = (L, h, path, who, t) => { const fs = W.fs(L, h), k = fs && W.dirKey(fs, path); if (!k) return 'nodir'; const p = W.resolve(L, who); if (!p) return 'nomap'; const d = fs.dirs[k]; d.aces = d.aces.filter((a) => !(a.p === p && (!t || a.t === t))); W.log(L, 'acl', { p: k }); return null; };
// Fixe la ligne d'une identité, cases cochées dans l'onglet Sécurité ; masque 0 : la ligne disparaît
op.put = (L, h, path, p, m, t = 'A') => { const fs = W.fs(L, h), k = fs && W.dirKey(fs, path); if (!k) return 'nodir'; const d = fs.dirs[k], old = d.aces.find((a) => a.p === p && a.t === t); if (old) { old.m = m; if (!m) d.aces.splice(d.aces.indexOf(old), 1); } else if (m) d.aces.push(ace(p, m, { t })); W.log(L, 'acl', { p: k }); return null; };
// mode : 'd' coupe l'héritage en recopiant les lignes, 'r' coupe en les retirant, 'e' le rétablit
op.inherit = (L, h, path, mode) => { const fs = W.fs(L, h), k = fs && W.dirKey(fs, path); if (!k) return 'nodir'; const d = fs.dirs[k]; if (mode === 'e') d.prot = false; else { if (mode === 'd' && !d.prot) for (const a of W.acl(fs, k).filter((x) => x.inh)) { const o = d.aces.find((x) => x.p === a.p && x.t === a.t); if (o) o.m |= a.m; else d.aces.push(ace(a.p, a.m, { t: a.t, kids: a.kids })); } d.prot = true; } W.log(L, 'acl', { p: k, mode }); return null; };

// ================================================================ construction d'un monde
const DAY = 86400000;
W.DAY = DAY;
function person(L, sam, gn, sn, f = {}) { return Object.assign({ sam, gn, sn, cn: gn + ' ' + sn, upn: sam + '@' + L.dom.dns, ou: '', desc: '', title: '', dept: '', office: '', phone: '', mail: '', mgr: '', on: true, pw: 'x', must: false, never: false, cant: false, exp: null, lock: 0, bad: 0, last: L.t0 - DAY * 4, at: L.t0 - DAY * 500, rid: f.rid || rid(L), hist: [] }, f); }
W.addPerson = (L, sam, gn, sn, f) => (L.ad.users[sam] = person(L, sam, gn, sn, f));
function baseGroups(L) {
  const g = (n, scope, desc, m = [], r) => { L.ad.groups[n] = { name: n, scope, cat: 'Security', ou: 'CN=Users,' + L.dom.dn, desc, m, rid: r, at: L.t0 - DAY * 900 }; };
  g('Admins du domaine', 'Global', 'Administrateurs désignés du domaine', [], 512); g('Utilisateurs du domaine', 'Global', 'Tous les utilisateurs du domaine', [], 513); g('Invités du domaine', 'Global', 'Tous les invités du domaine', [], 514); g('Ordinateurs du domaine', 'Global', 'Toutes les stations de travail et les serveurs joints au domaine', [], 515); g('Contrôleurs de domaine', 'Global', 'Tous les contrôleurs de domaine du domaine', [], 516);
  g('Administrateurs clés', 'Global', 'Peuvent gérer les objets clés du domaine', [], 526); g('Propriétaires créateurs de la stratégie de groupe', 'Global', 'Les membres de ce groupe peuvent créer des stratégies de groupe', ['adm-alternant'], 520);
}
const PWP = (sam) => 'Perso-' + sam.length + '-' + W.plain(sam).split('').reverse().join('').toUpperCase().slice(0, 4) + '!' + sam.length * 37;
// Personnes d'Aurora en février 2028 : compte, prénom, nom, service, fonction, bureau, téléphone, responsable
const TEAM = [
  ['ines.morel', 'Inès', 'Morel', 'Accueil', 'Agente d’accueil', 'Hall nord', '205', 'claire.dubois'], ['sonia.pereira', 'Sonia', 'Pereira', 'Boutique', 'Responsable de la boutique', 'Boutique', '240', 'gerard.blanc'],
  ['thomas.vidal', 'Thomas', 'Vidal', 'Commerce', 'Chargé des partenaires', '1er étage', '251', 'gerard.blanc'], ['claire.dubois', 'Claire', 'Dubois', 'Compta', 'Directrice administrative et financière', '2e étage', '231', 'gerard.blanc'],
  ['marc.olive', 'Marc', 'Olive', 'Compta', 'Comptable', '2e étage', '232', 'claire.dubois'], ['maud.perrin', 'Maud', 'Perrin', 'Compta', 'Comptable', '2e étage', '233', 'claire.dubois'],
  ['antoine.renaud', 'Antoine', 'Renaud', 'Billetterie', 'Responsable de la billetterie', 'Guichets', '230', 'gerard.blanc'], ['paul.rey', 'Paul', 'Rey', 'Billetterie', 'Guichetier', 'Guichets', '234', 'antoine.renaud'],
  ['carla.costa', 'Carla', 'Costa', 'Billetterie', 'Guichetière', 'Guichets', '235', 'antoine.renaud'], ['emilie.garnier', 'Émilie', 'Garnier', 'Formation', 'Responsable du centre', 'Centre', '260', 'gerard.blanc'], ['gerard.blanc', 'Gérard', 'Blanc', 'Direction', 'Président et directeur général', '3e étage', '301', ''],
];
const IT = [['karim.haddad', 'Karim', 'Haddad', 'DSI', '211'], ['lea.martin', 'Léa', 'Martin', 'Centre de services', '210'], ['hugo.bernard', 'Hugo', 'Bernard', 'Centre de services', '212'], ['alternant', 'Alternant', 'Support', 'Alternance BTS SIO SISR', '213']];
const vol = () => [ace('Administrateurs', 'F'), ace('Système', 'F'), ace('CREATEUR PROPRIETAIRE', 'F', { me: false }), ace('Utilisateurs', 'RX')];
W.dir = (aces, o) => Object.assign({ aces: aces || [], prot: false, owner: 'Administrateurs' }, o);
W.closed = (...more) => W.dir([ace('Administrateurs', 'F'), ace('Système', 'F'), ...more], { prot: true });
W.file = (L, fs, p, t, by, back = 6, len) => { fs.files[p] = { t, by: by || 'Administrateurs', at: L.t0 - DAY * back, len: len || W.size(t) }; };
W.newFs = () => ({ dirs: { 'C:\\': W.dir(vol(), { prot: true }), 'D:\\': W.dir(vol(), { prot: true }), 'D:\\Partages': W.dir() }, files: {}, shares: {}, quotas: [], screens: [], vss: { max: null, shadows: [] } });
const F1 = 'SRV-FICHIERS01', F2 = 'SRV-FICHIERS02', DP = 'D:\\Partages\\';
W.F1 = F1; W.F2 = F2; W.DP = DP;
W.AUTH = () => [{ p: 'Utilisateurs authentifiés', r: 'Change', t: 'A' }];
// Un dossier rangé dans les règles d'Aurora : GG dans DL, DL sur le dossier, partage ouvert aux utilisateurs authentifiés
W.service = (L, h, name, ggM, ggL, desc, path) => {
  const p = path || DP + name, l = [ace('DL-' + name + '-M', 'M')]; if (!L.ad.groups['DL-' + name + '-M']) W.addGroup(L, 'DL-' + name + '-M', ggM, { desc: 'Modification sur ' + name });
  if (ggL && ggL.length) { if (!L.ad.groups['DL-' + name + '-L']) W.addGroup(L, 'DL-' + name + '-L', ggL, { desc: 'Lecture sur ' + name }); l.push(ace('DL-' + name + '-L', 'RX')); }
  L.fs[h].dirs[p] = W.closed(...l); L.fs[h].shares[name] = { path: p, desc: desc || '', abe: false, acc: W.AUTH() };
};
W.addGroup = (L, n, m = [], f = {}) => (L.ad.groups[n] = Object.assign({ name: n, scope: /^DL-/.test(n) ? 'DomainLocal' : 'Global', cat: 'Security', ou: W.PATHS.groups, desc: '', m, rid: rid(L), at: L.t0 - DAY * 200 }, f));
W.addTeam = (L, svc, extra = []) => W.addGroup(L, 'GG-' + svc, Object.values(L.ad.users).filter((u) => u.ou === W.PATHS.u(svc)).map((u) => u.sam).concat(extra), { desc: (SERVICES.find((s) => s[0] === svc) || [])[1] || '' });
W.POSTES = 'OU=Postes,' + W.DELEG; W.SRVOU = 'OU=Serveurs,' + W.DELEG; W.PILOTE = 'OU=Pilote,' + W.POSTES; W.BUREAUX = 'OU=Bureaux,' + W.POSTES; W.POUT = 'OU=Boutique,' + W.POSTES;
function aurora(L) {
  L.dom = { dns: 'aurora.local', dn: DN, nb: 'AURORA', dcs: ['SRV-AD01'], fsmo: 'SRV-AD01' };
  L.ad = { rid: 2600, ous: [], users: {}, groups: {}, comps: {} };
  const ou = (dn, d, prot) => L.ad.ous.push({ dn, name: W.leaf(dn), desc: d || '', prot: prot !== false }), P = W.PATHS;
  ou('OU=Domain Controllers,' + DN, 'Default container for domain controllers', false); ou('OU=Administration,' + DN, 'Comptes d’administration : réservé à Karim'); ou(W.DELEG, 'Personnes, groupes et machines d’Aurora');
  ou(P.users, 'Un dossier par service'); for (const [n, d] of SERVICES) ou(P.u(n), d); ou(P.groups, 'Groupes GG (qui est qui) et DL (qui peut quoi)'); ou(W.POSTES, 'Ordinateurs des utilisateurs'); ou(W.PILOTE, 'Postes qui reçoivent les réglages en premier'); ou(W.BUREAUX, 'Postes du siège'); ou(W.POUT, 'Postes de la boutique'); ou(W.SRVOU, 'Serveurs membres du domaine'); ou(P.left, 'Comptes désactivés, en attente de suppression');
  baseGroups(L);
  for (const [s, g, n, svc, ti, of, ph, mg] of TEAM) W.addPerson(L, s, g, n, { ou: P.u(svc), title: ti, dept: svc, office: of, phone: ph, mgr: mg, pw: PWP(s) });
  for (const [s, g, n, ti, ph] of IT) W.addPerson(L, s, g, n, { ou: P.u('Informatique'), title: ti, dept: 'Informatique', office: '1er étage', phone: ph, mgr: s === 'karim.haddad' ? 'gerard.blanc' : 'karim.haddad', pw: PWP(s) });
  L.ad.users.alternant.cn = 'Alternant (toi)';
  const adm = (s, n, d, o) => W.addPerson(L, s, n, 'Administration', Object.assign({ cn: n + ' (administration)', ou: 'OU=Administration,' + DN, desc: d, pw: PWP(s) }, o));
  adm('adm-alternant', 'Alternant', 'Administre la branche Aurora et les serveurs membres'); adm('adm-lea', 'Léa', 'Administre les postes'); adm('adm-hugo', 'Hugo', 'Administre les postes'); adm('adm-karim', 'Karim', 'Compte d’administration du domaine');
  adm('int-alternant', 'Alternant', 'Compte d’intervention, ouvert par Karim le temps d’un chantier', { cn: 'Alternant (intervention)', on: false });
  W.addPerson(L, 'Administrateur', '', '', { cn: 'Administrateur', ou: 'CN=Users,' + DN, desc: 'Compte d’utilisateur d’administration', pw: PWP('admin'), rid: 500, last: L.t0 - DAY * 610 });
  L.ad.groups['Admins du domaine'].m.push('Administrateur', 'adm-karim', 'int-alternant');
  W.addGroup(L, 'GG-Support-Admin', ['adm-alternant'], { ou: 'OU=Administration,' + DN, desc: 'Administre les serveurs membres et la branche Aurora' });
  W.addGroup(L, 'GG-Admin-Postes', ['adm-lea', 'adm-hugo', 'adm-alternant'], { ou: 'OU=Administration,' + DN, desc: 'Administre les postes des utilisateurs' });
  for (const [s] of SERVICES) W.addTeam(L, s);
  const comp = (h, o, d) => { L.ad.comps[h] = { name: h, ou: o, desc: d == null ? W.HOSTS[h][2] : d, on: true, rid: rid(L) }; };
  comp('SRV-AD01', 'OU=Domain Controllers,' + DN, ''); for (const h of W.servers) if (h !== 'SRV-AD01') comp(h, W.SRVOU);
  for (const h of W.pcsAll) comp(h, h === 'PC-TEST' ? W.PILOTE : h === 'PC-BOUT02' ? W.POUT : W.BUREAUX);
  for (const h of [F1, F2, 'SRV-WSUS01', 'SRV-AD02', 'SRV-AD01']) L.fs[h] = W.newFs();
  const f = L.fs[F1];
  W.service(L, F1, 'Commun', ['GG-Accueil', 'GG-Billetterie', 'GG-Boutique', 'GG-Commerce', 'GG-Compta', 'GG-Direction', 'GG-Formation', 'GG-Informatique'], [], 'Espace commun');
  W.service(L, F1, 'Compta', ['GG-Compta'], ['GG-Direction'], 'Comptabilité et paie'); W.service(L, F1, 'Boutique', ['GG-Boutique'], ['GG-Direction'], 'Plannings et tarifs de la boutique'); W.service(L, F1, 'Billetterie', ['GG-Billetterie'], ['GG-Direction'], 'Ventes et abonnements'); W.service(L, F1, 'Direction', ['GG-Direction'], [], 'Direction générale'); W.service(L, F1, 'Informatique', ['GG-Informatique'], [], 'Outils du service informatique');
  W.file(L, f, DP + 'Commun\\Annuaire-telephonique.txt', 'Accueil 205 · Boutique 240 · Billetterie 230 · Informatique 210\n', 'ines.morel', 40);
  W.file(L, f, DP + 'Compta\\Budget-2028.txt', 'Budget 2028, version de travail : 14 lignes validées.\n', 'claire.dubois', 2); W.file(L, f, DP + 'Boutique\\Tarifs.txt', 'Tarifs d’hiver 2028 : écharpe 19 €, maillot 79 €.\n', 'sonia.pereira', 9); W.file(L, f, DP + 'Boutique\\Planning.txt', 'Planning de février 2028.\n', 'sonia.pereira', 3); W.file(L, f, DP + 'Informatique\\Convention-de-noms.txt', W.CONVENTION, 'karim.haddad', 300);
  for (const h of Object.keys(W.HOSTS)) { L.nic[h] = { dns: h === 'SRV-AD01' ? ['127.0.0.1'] : ['10.10.20.10'] }; L.loc[h] = ['Administrateur', 'Admins du domaine', /^SRV/.test(h) ? 'GG-Support-Admin' : 'GG-Admin-Postes']; }
}
W.CONVENTION = 'Convention de noms d\'Aurora\n\nPersonnes : prenom.nom.  Groupes de personnes : GG-Service.\nGroupes d\'accès : DL-Dossier-L (lecture), DL-Dossier-M (modification).\nComptes d\'administration : adm-prenom, jamais pour le courrier ni pour le web.\nStratégies de groupe : GPO-Cible-Objet (exemple : GPO-Postes-Verrouillage).\n';
W.CR = 'Fait : \nPourquoi : \nVérifié : \n';
W.create = (spec) => {
  const w = spec.world || {}; const L = { id: spec.id || 'jeu', t0: w.now || W.at(2028, 2, 7, 8, 40), clock: 0, rev: 0, who: 'adm-alternant', dom: null, ad: null, fs: {}, feat: {}, nic: {}, loc: {}, down: {}, sess: {}, files: {}, dirs: [], ev: [], ui: {}, R: {}, pcs: w.pcs || [], near: w.near || [], cons: spec.consoles || null, docs: [] };
  L.ev = []; L.mute1 = true; aurora(L); W.baseRoles(L); W.baseGp(L);
  if (spec.setup) spec.setup(L);
  const open = { 'PC-ADMIN': 'adm-alternant', 'PC-SUPPORT': 'alternant', 'PC-TEST': 'lea.martin', 'SRV-WSUS01': 'adm-alternant', 'SRV-FICHIERS01': 'adm-alternant', 'SRV-FICHIERS02': 'adm-alternant', 'SRV-AD02': 'adm-alternant' };
  for (const h of Object.keys(L.ad.comps)) W.gpupdate(L, h, 'computer', 'boot');
  for (const [pc, u] of Object.entries(Object.assign(open, w.sess || {}))) if (u && L.ad.comps[pc]) { W.open(L, pc, u); if (w.sess && w.sess[pc] && /^PC/.test(pc) && !L.pcs.includes(pc)) L.pcs.push(pc); }
  for (const [n, t] of w.docs || []) { L.files['moi|documents\\' + low(n)] = { n, t }; L.docs.push(n); }
  L.files['moi|documents\\compte-rendu.txt'] = { n: 'Compte-rendu.txt', t: W.CR };
  if (spec.late) spec.late(L);
  delete L.mute1; L.ev = []; return L;
};
W.quiet = (L, f) => { L.mute1 = true; try { return f(); } finally { delete L.mute1; } }; // lire sans laisser de trace
W.log = (L, kind, data) => { if (L.mute1) return; L.ev.push(Object.assign({ kind, at: L.clock }, data || {})); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
W.seen = (L, kind, pred) => L.ev.some((e) => e.kind === kind && (!pred || pred(e)));
W.lastAt = (L, kind, pred) => { for (let i = L.ev.length - 1; i >= 0; i--) if (L.ev[i].kind === kind && (!pred || pred(L.ev[i]))) return i; return -1; };
W.touch = (L) => { L.rev++; };
W.snapshot = (L) => JSON.stringify(Object.assign({}, L, { R: {} }));
W.restore = (spec, s) => { const L = typeof s === 'string' ? JSON.parse(s) : s; L.R = L.R || {}; L.ui = L.ui || {}; return L; };

// ================================================================ compte rendu : trois lignes, une vraie phrase chacune
const CRK = 'moi|documents\\compte-rendu.txt';
W.crText = (L) => (L.files[CRK] || { t: '' }).t;
W.crSet = (L, t) => { L.files[CRK] = { n: 'Compte-rendu.txt', t }; W.log(L, 'cr', {}); };
W.crLine = (L, k) => { const m = new RegExp('^\\s*"?' + k + '\\s*:[ \\t]*(.*)$', 'im').exec(W.crText(L)); return m ? m[1].trim() : ''; };
W.report = (L) => ['Fait', 'Pourquoi', 'V[ée]rifi[ée]'].every((k) => W.crLine(L, k).length >= 12);

// Document à remplir, par exemple un plan de déploiement : L.forms[nom] = [[ligne, aide], …]
W.formLine = (L, n, k) => { const l = W.doc(L, n).split('\n').find((x) => low(W.plain(x)).replace(/^\s*"?/, '').startsWith(low(W.plain(k)) + ' :') || low(W.plain(x)).startsWith(low(W.plain(k)) + ':')); return l ? l.slice(l.indexOf(':') + 1).trim() : ''; };
W.formSet = (L, n, t) => { L.files['moi|documents\\' + low(n)] = { n, t }; W.log(L, 'form', { n }); };
W.formOk = (L, n) => !!(L.forms || {})[n] && L.forms[n].every(([k]) => W.formLine(L, n, k).length >= 12);

// ================================================================ lectures utiles aux objectifs
W.doc = (L, n) => (L.files['moi|documents\\' + low(n)] || { t: '' }).t;
W.chk = {
  in: (L, g, id) => { const x = W.group(L, g); return !!x && x.m.includes(id); },
  tried: (L, u, share, act, ok, f) => W.seen(L, 'net', (e) => e.u === u && same(e.share, share) && (!act || act.split('|').includes(e.act)) && e.ok === ok && (!f || f(e))),
  tidy: (L, h, path, dls) => { const fs = L.fs[h], k = W.dirKey(fs, path); if (!k || !fs.dirs[k].prot) return false; const l = W.acl(fs, k); return ['Administrateurs', 'Système'].every((p) => l.some((a) => a.p === p && a.m === 63)) && dls.every((d) => l.some((a) => a.p === d)) && l.every((a) => ['Administrateurs', 'Système', 'CREATEUR PROPRIETAIRE'].includes(a.p) || dls.includes(a.p)); },
};
// ================================================================ commandes classiques de Windows, en français
W.installNatives = ({ NATIVE, here, locate, me, token, isAdm, Ask, ipcfg }) => {
  const nat = (n, fn) => { NATIVE[n] = fn; }, OKN = 'La commande s’est terminée correctement.';
  const done = (k, e) => k + ' fichiers correctement traités ; échec du traitement de ' + e + ' fichiers';
  nat('hostname', (S) => here(S));
  nat('whoami', (S, a) => {
    const L = S.L, u = me(S), full = (L.dom ? L.dom.nb : here(S)).toLowerCase() + '\\' + low(u), k = low(a[0] || ''), t = S.remote ? null : token(S), sid = L.dom && W.user(L, u) ? W.sid(W.user(L, u)) : 'S-1-5-21-1111-2222-3333-500';
    if (k === '/user') return ['', 'Informations sur l’utilisateur', '------------------------------', '', 'Nom d’utilisateur'.padEnd(26) + 'SID', '='.repeat(25) + ' ' + '='.repeat(48), full.padEnd(26) + sid];
    if (k !== '/groups') return full;
    const set = t ? t.set : [...W.groupsOf(L, u)], rows = set.filter((g) => !same(g, u)).map((g) => [W.qual(L, g), g in BUILTIN ? (BUILTIN[g] === 'BUILTIN' ? 'Alias' : 'Groupe bien connu') : (W.group(L, g) || {}).scope === 'DomainLocal' ? 'Alias' : 'Groupe']), w = Math.max(16, ...rows.map((r) => r[0].length));
    W.log(L, 'whoami', { u }); return ['', 'Informations de groupe', '----------------------', '', 'Nom du groupe'.padEnd(w) + ' ' + 'Type'.padEnd(18) + 'Attributs', '='.repeat(w) + ' ' + '='.repeat(17) + ' ' + '='.repeat(47)].concat(rows.map((r) => r[0].padEnd(w) + ' ' + r[1].padEnd(18) + 'Groupe obligatoire, Activé par défaut, Activé'));
  });
  // Fermer la session et la rouvrir : la seule façon d'obtenir un jeton à jour
  nat('logoff', (S) => {
    const L = S.L; if (S.as) return ['[Uptime] Tape exit pour quitter cette fenêtre ouverte avec runas.']; const s = W.sess(L, S.host), u = s && W.user(L, s.u); if (!s) return ['Aucune session à fermer.'];
    if (!u || !u.on || u.lock || (u.exp && u.exp <= W.now(L))) { L.sess[S.host] = null; W.log(L, 'logon', { pc: S.host, u: s.u, ok: false, why: !u || !u.on ? 'disabled' : u.lock ? 'locked' : 'expired' }); return ['[Uptime] La session de ' + s.u + ' est fermée. À la réouverture : ' + W.LOGERR[!u ? 'bad' : !u.on ? 'disabled' : u.lock ? 'locked' : 'expired']]; }
    if (!W.findDc(L, S.host)) { L.sess[S.host] = null; W.log(L, 'logon', { pc: S.host, u: s.u, ok: false, why: 'nodc' }); return ['[Uptime] La session de ' + s.u + ' est fermée. À la réouverture : ' + W.LOGERR.nodc]; }
    W.open(L, S.host, s.u); S.cwd = S.home; W.log(L, 'logon', { pc: S.host, u: s.u, ok: true, dc: W.findDc(L, S.host) });
    return ['[Uptime] La session de ' + s.u + ' est fermée, puis rouverte : son jeton contient maintenant ses groupes actuels.'];
  });
  nat('runas', (S, a) => {
    const w = a.find((x) => /^\/user:/i.test(x)), prog = a.filter((x) => !/^\//.test(x))[0]; if (!w || !prog) return ['Syntaxe de RUNAS :', '', 'RUNAS /user:<nom_utilisateur> programme', '', 'Exemple :', '   runas /user:LABO\\essai.un powershell'];
    const who = w.slice(6); throw new Ask([], 'Entrez le mot de passe de ' + who + ' : ', (p) => {
      const L = S.L, e = W.logon(L, S.host, who, p, { dry: true }), code = { bad: '1326', must: '1907', disabled: '1331', locked: '1909', expired: '1793', nodom: '1311' }[e];
      if (e) return ['Tentative de lancement de ' + prog + ' en tant qu’utilisateur "' + who + '"...', 'Erreur de RUNAS : Impossible d’exécuter - ' + prog, code + ': ' + W.LOGERR[e]];
      const u = W.user(L, who); S.stack.push({ as: S.as, home: S.home, cwd: S.cwd }); S.as = { u: u.sam, set: [...W.groupsOf(L, u.sam)], pc: S.host }; S.home = 'C:\\Users\\' + u.sam; S.cwd = 'C:\\Windows\\system32'; u.last = W.now(L); W.log(L, 'runas', { u: u.sam, pc: S.host });
      return ['Tentative de lancement de ' + prog + ' en tant qu’utilisateur "' + who + '"...', '[Uptime] La nouvelle fenêtre prend ici la place de l’ancienne. Tape exit pour revenir à ton compte.'];
    }, true);
  });
  nat('exit', () => []);
  nat('ipconfig', (S, a) => { const c = ipcfg(S), all = low(a[0] || '') === '/all', L = S.L, d = L.dom && L.ad.comps[c.h] ? L.dom.dns : ''; const o = ['', 'Configuration IP de Windows', '']; if (all) o.push('   Nom de l’hôte . . . . . . . . . . : ' + c.h, '   Suffixe DNS principal . . . . . . : ' + d, ''); o.push('Carte Ethernet Ethernet :', '', '   Suffixe DNS propre à la connexion. . . : ', '   Adresse IPv4. . . . . . . . . . . . . .: ' + c.ip, '   Masque de sous-réseau. . . . . . . . . : 255.255.255.0', '   Passerelle par défaut. . . . . . . . . : ' + c.ip.replace(/\d+$/, '1')); if (all) o.push('   Serveurs DNS. . .  . . . . . . . . . . : ' + c.dns.join(', ')); return o; });
  // icacls : les droits NTFS. Sous PowerShell, la partie nom:(OI)(CI)droit se met entre guillemets.
  nat('icacls', (S, a) => {
    const L = S.L; if (!a.length) return ['ICACLS nom /grant[:r] Sid:perm   accorde un droit (:r remplace le droit déjà accordé)', 'ICACLS nom /remove Sid           retire toutes les lignes de ce nom', 'ICACLS nom /inheritance:e|d|r    e rétablit l’héritage, d le coupe en copiant, r le coupe en retirant', '', '   (OI)(CI) : le droit vaut aussi pour les fichiers et les sous-dossiers', '   F contrôle total, M modification, RX lecture et exécution, R lecture, W écriture'];
    const loc = locate(S, a[0]), l = loc && W.acl(loc.fs, loc.p), t = a[0]; if (!l) return [t + ': Le fichier spécifié est introuvable.', done(0, 1)]; const rest = a.slice(1).filter((x) => !/^\/[tcql]$/i.test(x));
    const mask = loc.net ? W.shareMask(L, loc.h, W.unc(loc.net).share, new Set((token(S) || { set: [] }).set)) & W.ntfs(L, loc.h, loc.p, new Set((token(S) || { set: [] }).set)) : isAdm(S) ? 63 : 0;
    if (!rest.length) { if (!(mask & 1)) return [t + ': Accès refusé.', done(0, 1)]; W.log(L, 'readacl', { p: loc.p }); const pad = ' '.repeat(t.length + 1), nm = (m) => ({ 'RX,W': 'RX,W', 'R,W': 'R,W' })[W.maskName(m)] || W.maskName(m); return l.map((x, i) => (i ? pad : t + ' ') + W.qual(L, x.p) + ':' + (x.inh ? '(I)' : '') + (x.kids ? '(OI)(CI)' : '') + (x.me ? '' : '(IO)') + (x.t === 'D' ? '(DENY)' : '') + '(' + nm(x.m) + ')').concat(['', done(1, 0)]); }
    if (!(mask & 16)) return [t + ': Accès refusé.', done(0, 1)]; let mode = null;
    const todo = []; for (const x of rest) {
      const k = low(x); if (/^\/(grant(:r)?|deny|remove(:[gd])?)$/.test(k)) { mode = k; continue; } if (/^\/inheritance:[edr]$/.test(k)) { todo.push(() => W.op.inherit(L, loc.h, loc.p, k.slice(-1))); continue; } if (k === '/reset') { todo.push(() => { const d = loc.fs.dirs[W.dirKey(loc.fs, loc.p)]; d.aces = []; d.prot = false; W.log(L, 'acl', { p: loc.p }); }); continue; }
      if (!mode) return ['Paramètre non valide "' + x + '"']; if (/^\/remove/.test(mode)) { if (!W.resolve(L, x)) return [x + ': Le mappage entre les noms de compte et les ID de sécurité n’a pas été effectué.', done(0, 1)]; const md = mode; todo.push(() => W.op.revoke(L, loc.h, loc.p, x, md.endsWith(':g') ? 'A' : md.endsWith(':d') ? 'D' : null)); continue; }
      const m = /^(.+?):((?:\((?:OI|CI|IO|NP)\))*)\(?(F|M|RX|R|W)\)?$/i.exec(x); if (!m) return ['Paramètre non valide "' + x + '"', '  Aide d’Uptime : La forme attendue, entre guillemets : "GG-Compta:(OI)(CI)M"']; if (!W.resolve(L, m[1])) return [m[1] + ': Le mappage entre les noms de compte et les ID de sécurité n’a pas été effectué.', done(0, 1)];
      const md = mode; todo.push(() => W.op.grant(L, loc.h, loc.p, m[1], W.MASK[m[3].toUpperCase()], { t: md === '/deny' ? 'D' : 'A', replace: md === '/grant:r', kids: /OI/i.test(m[2]) || /CI/i.test(m[2]) }));
    }
    todo.forEach((f) => f()); return ['fichier traité : ' + t, done(1, 0)];
  });
  nat('net', (S, a) => {
    const L = S.L, k = low(a[0] || ''), t = token(S), wide = (l) => { const o = []; for (let i = 0; i < l.length; i += 3) o.push(l.slice(i, i + 3).map((x) => x.padEnd(25)).join('').trimEnd()); return o; }, bar = '-'.repeat(79), dom = a.some((x) => /^\/domain$/i.test(x));
    if (k === 'share') { if (!isAdm(S)) return ['L’erreur système 5 s’est produite.', '', 'Accès refusé.']; const fs = L.fs[here(S)]; return ['', 'Nom partage  Ressource                       Remarque', '', bar].concat(W.DEFSH.map((x) => x[0].padEnd(13) + x[1].padEnd(32) + x[2]), fs ? Object.entries(fs.shares).map(([n, s]) => n.padEnd(13) + s.path.padEnd(32) + s.desc) : [], [OKN]); }
    if (k === 'view') { const h = W.host(a[1]); const r = W.net(L, t || {}, '\\\\' + (h || 'x'), 'list'); if (!r.shares) return ['L’erreur système 53 s’est produite.', '', 'Le chemin réseau n’a pas été trouvé.']; return ['Ressources partagées de ' + a[1], '', 'Nom du partage  Type    Utilisé comme  Commentaire', '', bar].concat(r.shares.map((n) => n.padEnd(16) + 'Disque'.padEnd(23) + L.fs[h].shares[n].desc), [OKN]); }
    if (k === 'use') { const p = a.find((x) => /^\\\\/.test(x)); if (!p) return ['Les nouvelles connexions seront mémorisées.', '', 'La liste est vide.', '']; const r = W.net(L, t || {}, p, 'list'); return r.ok ? [OKN] : r.err === 'denied' ? ['L’erreur système 5 s’est produite.', '', 'Accès refusé.'] : ['L’erreur système 67 s’est produite.', '', 'Nom de réseau introuvable.']; }
    if (!L.dom && dom) return ['Le domaine spécifié n’existe pas ou n’a pas pu être contacté.'];
    if (k === 'user') { if (!dom) return ['', 'comptes d’utilisateurs de \\\\' + here(S), '', bar, 'Administrateur           DefaultAccount           Invité', OKN, '', '  Aide d’Uptime : Ce sont les comptes de CE poste. Ajoute /domain pour interroger l’annuaire.']; const n = a.slice(1).find((x) => !/^\//.test(x)); if (!n) return ['', 'comptes d’utilisateurs de \\\\' + L.dom.dcs[0] + '.' + L.dom.dns, '', bar].concat(wide(Object.keys(L.ad.users)), [OKN]); const u = W.user(L, n); if (!u) return ['Le nom d’utilisateur est introuvable.', '', 'Vous obtiendrez une aide supplémentaire en entrant NET HELPMSG 2221.']; const gs = W.directGroups(L, u.sam), row = (x, v) => x.padEnd(45) + v; W.log(L, 'memberof', { u: u.sam }); return [row('Nom d’utilisateur', u.sam), row('Nom complet', u.cn), row('Commentaires', u.desc), row('Compte : actif', u.lock ? 'Verrouillé' : u.on ? 'Oui' : 'Non'), row('Le compte expire', u.exp ? W.stamp(u.exp) : 'Jamais'), '', row('Mot de passe : dernier changmt.', u.must ? 'Jamais' : W.stamp(u.pwAt || u.at)), row('Dernier accès', u.last ? W.stamp(u.last) : 'Jamais'), '', row('Appartient aux groupes locaux', gs.filter((g) => g.scope === 'DomainLocal').map((g) => '*' + g.name).join('  ')), row('Appartient aux groupes globaux', gs.filter((g) => g.scope !== 'DomainLocal').map((g) => '*' + g.name).concat('*Utilisateurs du domaine').join('  ')), OKN]; }
    if (k === 'group') { const n = a.slice(1).find((x) => !/^\//.test(x)); if (!dom) return ['Cette commande ne peut être utilisée que sur un contrôleur de domaine Windows.', '', '  Aide d’Uptime : ajoute /domain à la fin.']; if (!n) return ['', 'Comptes de groupe de \\\\' + L.dom.dcs[0] + '.' + L.dom.dns, '', bar].concat(Object.values(L.ad.groups).filter((g) => g.scope === 'Global').map((g) => '*' + g.name), [OKN]); const g = W.group(L, n); if (!g) return ['Le nom de groupe est introuvable.']; W.log(L, 'members', { g: g.name }); return ['Nom de groupe     ' + g.name, 'Commentaire       ' + g.desc, '', 'Membres', '', bar].concat(wide(g.m), [OKN]); }
    return ['La syntaxe de cette commande est :', '', 'NET [ GROUP | SHARE | USE | USER | VIEW ]'];
  });
};
})(typeof window !== 'undefined' ? window : globalThis);
