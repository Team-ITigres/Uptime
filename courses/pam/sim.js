(function (G) {
'use strict';
/* Comptes à privilèges — modèle métier pur (sans DOM).
   Un seul état L partagé par les terminaux (PowerShell sur PAW-QL01, bash sur bastion et web01)
   et par les deux consoles (coffre-fort PAM, Privileged Identity Management). */
const P = G.PAM = {};
const clone = o => JSON.parse(JSON.stringify(o));
const low = s => String(s == null ? '' : s).toLowerCase();
const same = (a, b) => low(a) === low(b);
const uniq = a => [...new Set(a)];
P.clone = clone; P.low = low; P.same = same; P.uniq = uniq;

/* ---------- Hachage et pseudo-aléa déterministes ---------- */
function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let x = hash(seed) || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 1000000007) / 1000000007; };
}
P.hash = hash; P.rng = rng;
const HEX = '0123456789abcdef';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
P.guid = seed => {
  const r = rng('guid:' + seed), h = n => Array.from({ length: n }, () => HEX[Math.floor(r() * 16)]).join('');
  return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(r() * 4)]}${h(3)}-${h(12)}`;
};
P.b64 = (seed, n) => { const r = rng('b64:' + seed); return Array.from({ length: n }, () => B64[Math.floor(r() * 64)]).join(''); };
P.fp = seed => 'SHA256:' + P.b64('fp' + seed, 43);
/* Identifiant d'attribution de rôle au format renvoyé par Microsoft Graph */
P.aid = seed => P.b64('aid' + seed, 43).replace(/\+/g, '-').replace(/\//g, '_') + '-1-e';

/* ---------- Horloge simulée : minutes depuis le lundi 14 décembre 2026, 10:10 (Paris) ; les valeurs négatives sont dans le passé ---------- */
const T0 = Date.UTC(2026, 11, 14, 9, 10, 0);
const DAY = 1440, HOUR = 60;
P.DAY = DAY; P.HOUR = HOUR;
const pad = n => String(n).padStart(2, '0');
function parts(m) {
  const d = new Date(T0 + Math.round(m) * 60000 + 3600000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay() };
}
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
P.fr = m => { const p = parts(m); return `${pad(p.d)}/${pad(p.mo)}/${p.y} ${pad(p.h)}:${pad(p.mi)}:${pad(hash(((Math.round(m) % 1440) + 1440) % 1440) % 60)}`; };
P.frDate = m => { const p = parts(m); return `${pad(p.d)}/${pad(p.mo)}/${p.y}`; };
P.frShort = m => { const p = parts(m); return `${pad(p.d)}/${pad(p.mo)} ${pad(p.h)}:${pad(p.mi)}`; };
P.frLong = m => { const p = parts(m); return `${JOURS[p.wd]} ${p.d} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][p.mo - 1]} ${p.y} ${pad(p.h)}:${pad(p.mi)}:00`; };
P.iso = m => new Date(T0 + Math.round(m) * 60000).toISOString().replace('.000Z', 'Z');
P.local = m => { const p = parts(m); return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}:00`; };
P.syslog = m => { const p = parts(m); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.mo - 1]} ${String(p.d).padStart(2, ' ')} ${pad(p.h)}:${pad(p.mi)}:${pad(hash('s' + m) % 60)}`; };
P.ago = (L, m) => {
  const d = L.now - m;
  if (d < 2) return 'à l’instant';
  if (d < HOUR) return `il y a ${Math.round(d)} min`;
  if (d < DAY) return `il y a ${Math.round(d / HOUR)} h`;
  return `il y a ${Math.round(d / DAY)} j`;
};
P.tick = (L, m = 1) => { L.now += m; };
/* Durées ISO 8601 (PT8H, P180D, PT30M) */
P.isoDur = s => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/i.exec(String(s || '').trim());
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return (+m[1] || 0) * DAY + (+m[2] || 0) * HOUR + (+m[3] || 0);
};
P.durLabel = mins => mins % DAY === 0 ? `${mins / DAY} j` : mins % HOUR === 0 ? `${mins / HOUR} h` : `${mins} min`;

/* ---------- Journal d'événements (observations et actions) ---------- */
P.log = (L, kind, data = {}) => {
  const e = Object.assign({ seq: ++L.seq, t: L.now, kind }, data);
  L.ev.push(e);
  if (L.ev.length > 600) L.ev.splice(0, L.ev.length - 600);
  return e;
};
P.ev = (L, kind, test) => L.ev.some(e => e.kind === kind && (!test || test(e)));

/* =====================================================================
   ACTIVE DIRECTORY — aurora.local
   ===================================================================== */
const DOM = 'DC=aurora,DC=local';
const OU = {
  root: DOM,
  users: 'CN=Users,' + DOM,
  builtin: 'CN=Builtin,' + DOM,
  t0: 'OU=Comptes,OU=Tier0,' + DOM,
  paw: 'OU=PAW,OU=Tier0,' + DOM,
  tier0: 'OU=Tier0,' + DOM,
  dc: 'OU=Domain Controllers,' + DOM,
  srv: 'OU=Serveurs,' + DOM,
  pc: 'OU=Postes,' + DOM,
  dsi: 'OU=DSI,OU=Personnel,' + DOM,
  com: 'OU=Commerce,OU=Personnel,' + DOM,
  sd: 'OU=ServiceDesk,OU=Personnel,' + DOM,
  pers: 'OU=Personnel,' + DOM,
  ext: 'OU=Prestataires,' + DOM,
  svc: 'OU=Comptes-Service,' + DOM,
  grp: 'OU=Groupes,' + DOM,
  msa: 'CN=Managed Service Accounts,' + DOM,
};
P.DOM = DOM; P.OU = OU;
P.OUS = [OU.tier0, OU.t0, OU.paw, OU.dc, OU.srv, OU.pc, OU.pers, OU.dsi, OU.com, OU.sd, OU.ext, OU.svc, OU.grp];
/* Groupes protégés par AdminSDHolder (Windows Server 2016 et ultérieur) */
const PROTECTED = ['Account Operators', 'Administrators', 'Backup Operators', 'Domain Admins', 'Domain Controllers',
  'Enterprise Admins', 'Enterprise Key Admins', 'Key Admins', 'Print Operators', 'Read-only Domain Controllers',
  'Replicator', 'Schema Admins', 'Server Operators'];
P.PROTECTED = PROTECTED;
P.SIDBASE = 'S-1-5-21-3623811015-3361044348-30300820-';
const LAPSKEY = 'HKLM\\Software\\Microsoft\\Policies\\LAPS';
const KDCKEY = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\KDC\\Parameters';
const KERBKEY = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Kerberos\\Parameters';
P.LAPSKEY = LAPSKEY; P.KDCKEY = KDCKEY; P.KERBKEY = KERBKEY;

function user(sam, name, ou, rid, o = {}) {
  return Object.assign({
    sam, name, ou, rid, enabled: true, logon: -DAY, pwdSet: -60 * DAY, pne: false, desc: '', spn: [], adminCount: 0,
    aclProt: false, notDeleg: false, enc: 'AES128_HMAC_SHA1, AES256_HMAC_SHA1', silo: '', authPolicy: '', given: '', sn: '',
  }, o);
}
function computer(name, ou, os, rid, o = {}) {
  return Object.assign({ name, ou, os, rid, enabled: true, silo: '', authPolicy: '', token: [], laps: null, services: {}, armor: false, ntlmOnly: false, logon: -HOUR }, o);
}
function group(name, ou, sid, scope, members, desc = '') {
  return { name, ou, sid, scope, members, desc, category: 'Security' };
}

function adWorld() {
  const u = {};
  [
    user('Administrator', 'Administrator', OU.users, 500, { logon: -162 * DAY, pwdSet: -162 * DAY, pne: true, desc: 'Compte de secours T0 — mot de passe sous enveloppe scellée (coffre, bris de glace)' }),
    user('krbtgt', 'krbtgt', OU.users, 502, { enabled: false, logon: null, pwdSet: -95 * DAY, desc: 'Key Distribution Center Service Account' }),
    user('adm-ql01', 'Quentin Lemaire (adm T0)', OU.t0, 1104, { logon: -40, pwdSet: -20 * DAY, given: 'Quentin', sn: 'Lemaire' }),
    user('adm-sb01', 'Sofiane Benali (adm T0)', OU.t0, 1105, { logon: -2 * DAY, pwdSet: -35 * DAY, given: 'Sofiane', sn: 'Benali' }),
    user('adm-ff01', 'François Fabre (adm T0)', OU.t0, 1106, { logon: -214 * DAY, pwdSet: -301 * DAY, desc: 'Administrateur systèmes — a quitté Aurora en mai 2026', given: 'François', sn: 'Fabre' }),
    user('ondalis-adm', 'Ondalis Support (adm)', OU.ext, 1131, { logon: -3 * DAY, pwdSet: -540 * DAY, pne: true, desc: 'Prestataire Ondalis — astreinte infogérance' }),
    user('quentin', 'Quentin Lemaire', OU.dsi, 1201, { logon: -30, given: 'Quentin', sn: 'Lemaire' }),
    user('sofiane', 'Sofiane Benali', OU.dsi, 1202, { logon: -3 * HOUR, given: 'Sofiane', sn: 'Benali' }),
    user('karim', 'Karim Belkacem', OU.dsi, 1203, { logon: -5 * HOUR, desc: 'DSI', given: 'Karim', sn: 'Belkacem' }),
    user('thomas', 'Thomas Morel', OU.com, 1310, { logon: -2 * HOUR, desc: 'Commercial billetterie', given: 'Thomas', sn: 'Morel' }),
    user('lea', 'Léa Fontaine', OU.sd, 1320, { logon: -HOUR, desc: 'Service Desk', given: 'Léa', sn: 'Fontaine' }),
    user('hugo', 'Hugo Bernard', OU.sd, 1321, { logon: -50, desc: 'Technicien systèmes N2', given: 'Hugo', sn: 'Bernard' }),
    user('svc-billet', 'svc-billet', OU.svc, 1402, { logon: -10, pwdSet: -2190 * DAY, pne: true, spn: ['HTTP/billet.aurora.local', 'HTTP/billet'], enc: 'RC4_HMAC_MD5', desc: 'Service BilletSync — créé par Ondalis en 2020' }),
    user('svc-backup', 'svc-backup', OU.svc, 1403, { logon: -6 * HOUR, pwdSet: -400 * DAY, pne: true, desc: 'Agent de sauvegarde' }),
    user('svc-scan', 'svc-scan', OU.svc, 1404, { logon: -20 * DAY, pwdSet: -1500 * DAY, pne: true, desc: 'Copieur scan-to-mail (accueil)' }),
  ].forEach(x => { u[x.sam] = x; });

  const c = {};
  const W22 = 'Windows Server 2022 Datacenter', W22S = 'Windows Server 2022 Standard', W25 = 'Windows Server 2025 Standard', W11 = 'Windows 11 Entreprise';
  [
    computer('SRV-AD01', OU.dc, W22, 1001, { dc: true }),
    computer('SRV-AD02', OU.dc, W22, 1002, { dc: true }),
    computer('PAW-QL01', OU.paw, W11, 1011),
    computer('PAW-SB01', OU.paw, W11, 1012),
    computer('SRV-VENTE01', OU.srv, W22S, 1021),
    computer('SRV-BILLET01', OU.srv, W25, 1022),
    computer('SRV-SQL01', OU.srv, W22S, 1023),
    computer('SRV-FICHIERS01', OU.srv, W22S, 1024),
    computer('SRV-NPS01', OU.srv, 'Windows Server 2019 Standard', 1025, { ntlmOnly: true }),
    computer('PC-LEA', OU.pc, W11, 1101),
    computer('PC-HUGO', OU.pc, W11, 1102),
    computer('PC-TH01', OU.pc, W11, 1103),
  ].forEach(x => { c[x.name] = x; });
  c['SRV-BILLET01'].services.BilletSync = { name: 'BilletSync', display: 'Synchronisation billetterie', account: 'AURORA\\svc-billet', status: 'Running', start: 'AUTO_START', path: 'C:\\Program Files\\Aurora\\BilletSync\\BilletSync.exe' };
  c['SRV-BILLET01'].services.W3SVC = { name: 'W3SVC', display: 'Service de publication World Wide Web', account: 'LocalSystem', status: 'Running', start: 'AUTO_START', path: 'C:\\Windows\\system32\\svchost.exe -k iissvcs' };

  const g = {};
  [
    group('Administrators', OU.builtin, 'S-1-5-32-544', 'DomainLocal', ['g:Domain Admins', 'g:Enterprise Admins', 'u:Administrator', 'g:Support-N2']),
    group('Account Operators', OU.builtin, 'S-1-5-32-548', 'DomainLocal', ['u:svc-scan']),
    group('Server Operators', OU.builtin, 'S-1-5-32-549', 'DomainLocal', []),
    group('Print Operators', OU.builtin, 'S-1-5-32-550', 'DomainLocal', []),
    group('Backup Operators', OU.builtin, 'S-1-5-32-551', 'DomainLocal', ['u:svc-backup']),
    group('Replicator', OU.builtin, 'S-1-5-32-552', 'DomainLocal', []),
    group('Domain Admins', OU.users, P.SIDBASE + 512, 'Global', ['u:Administrator', 'u:adm-ql01', 'u:adm-sb01', 'u:adm-ff01', 'u:ondalis-adm']),
    group('Domain Controllers', OU.users, P.SIDBASE + 516, 'Global', ['c:SRV-AD01', 'c:SRV-AD02']),
    group('Schema Admins', OU.users, P.SIDBASE + 518, 'Universal', ['u:Administrator', 'u:adm-ql01']),
    group('Enterprise Admins', OU.users, P.SIDBASE + 519, 'Universal', ['u:Administrator', 'u:adm-ql01', 'u:adm-ff01']),
    group('Read-only Domain Controllers', OU.users, P.SIDBASE + 521, 'Global', []),
    group('Protected Users', OU.users, P.SIDBASE + 525, 'Global', []),
    group('Key Admins', OU.users, P.SIDBASE + 526, 'Global', []),
    group('Enterprise Key Admins', OU.users, P.SIDBASE + 527, 'Universal', []),
    group('Support-N2', OU.grp, P.SIDBASE + 2101, 'Global', ['u:thomas', 'u:lea', 'u:hugo'], 'Assistance N2 — créé en 2019 pour le dépannage de la boutique'),
    group('Ops-T1', OU.grp, P.SIDBASE + 2102, 'Global', ['u:hugo', 'u:quentin'], 'Administration des serveurs membres (Tier 1)'),
    group('Ops-T2', OU.grp, P.SIDBASE + 2103, 'Global', ['u:lea', 'u:hugo'], 'Administration des postes (Tier 2)'),
    group('LAPS-Postes-Lecture', OU.grp, P.SIDBASE + 2104, 'Global', ['g:Ops-T2'], 'Lecture et déchiffrement Windows LAPS — postes'),
    group('LAPS-Serveurs-Lecture', OU.grp, P.SIDBASE + 2105, 'Global', ['g:Ops-T1'], 'Lecture et déchiffrement Windows LAPS — serveurs membres'),
    group('Direction', OU.grp, P.SIDBASE + 2106, 'Global', ['u:karim'], 'Comité de direction'),
    group('Commerce', OU.grp, P.SIDBASE + 2107, 'Global', ['u:thomas'], 'Équipe commerciale'),
  ].forEach(x => { g[x.name] = x; });

  const gpo = {};
  const mk = (name, links, values = {}, comment = '') => { gpo[name] = { name, id: P.guid('gpo' + name).toUpperCase(), links, values, comment, created: -400 * DAY, modified: -30 * DAY }; };
  mk('Default Domain Policy', [DOM]);
  mk('Default Domain Controllers Policy', [OU.dc]);
  mk('T0-PAW', [OU.paw], {}, 'Durcissement des postes d’administration T0');
  mk('Durcissement-Serveurs', [OU.srv], {}, 'Référentiel de sécurité des serveurs membres');
  mk('LAPS-Postes', [OU.pc], {
    [LAPSKEY + '\\BackupDirectory']: { type: 'DWord', value: 2 },
    [LAPSKEY + '\\PasswordAgeDays']: { type: 'DWord', value: 30 },
    [LAPSKEY + '\\PasswordLength']: { type: 'DWord', value: 16 },
    [LAPSKEY + '\\PasswordComplexity']: { type: 'DWord', value: 4 },
    [LAPSKEY + '\\ADPasswordEncryptionEnabled']: { type: 'DWord', value: 1 },
    [LAPSKEY + '\\ADPasswordEncryptionPrincipal']: { type: 'String', value: 'AURORA\\LAPS-Postes-Lecture' },
  }, 'Windows LAPS — postes de travail');

  const ad = {
    domain: 'aurora.local', netbios: 'AURORA', dfl: 2016, ffl: 2016, users: u, computers: c, groups: g,
    authPolicies: {}, silos: {}, kds: [], gmsa: {},
    tombstone: [],
  };
  return { ad, gpo };
}

/* ---------- Résolution des identités ---------- */
P.key = (type, name) => type[0] + ':' + name;
P.find = (L, id) => {
  if (id && typeof id === 'object') id = id.SamAccountName || id.Name || id.DistinguishedName || id.name;
  let s = String(id == null ? '' : id).trim().replace(/^["']|["']$/g, '');
  if (!s) return null;
  s = s.replace(/^aurora\\/i, '').replace(/@aurora\.local$/i, '');
  const ad = L.ad;
  const cn = /^CN=([^,]+),/i.exec(s);
  const byDn = cn && s.includes('=');
  for (const x of Object.values(ad.users)) if ((byDn ? same(P.dn(L, 'u:' + x.sam), s) : same(x.sam, s) || same(x.name, s) || same(P.SIDBASE + x.rid, s))) return { type: 'user', key: 'u:' + x.sam, o: x };
  for (const x of Object.values(ad.gmsa)) if (byDn ? same(P.dn(L, 'm:' + x.name), s) : same(x.name, s) || same(x.name + '$', s)) return { type: 'msDS-GroupManagedServiceAccount', key: 'm:' + x.name, o: x };
  for (const x of Object.values(ad.computers)) if (byDn ? same(P.dn(L, 'c:' + x.name), s) : same(x.name, s) || same(x.name + '$', s)) return { type: 'computer', key: 'c:' + x.name, o: x };
  for (const x of Object.values(ad.groups)) if (byDn ? same(P.dn(L, 'g:' + x.name), s) : same(x.name, s) || same(x.sid, s)) return { type: 'group', key: 'g:' + x.name, o: x };
  return null;
};
P.dn = (L, key) => {
  const [t, n] = [key[0], key.slice(2)];
  if (t === 'u') { const x = L.ad.users[n]; return x ? `CN=${x.name},${x.ou}` : ''; }
  if (t === 'c') { const x = L.ad.computers[n]; return x ? `CN=${x.name},${x.ou}` : ''; }
  if (t === 'g') { const x = L.ad.groups[n]; return x ? `CN=${x.name},${x.ou}` : ''; }
  if (t === 'm') return `CN=${n},${OU.msa}`;
  return '';
};
P.label = key => key.slice(2);
P.ouOf = (L, key) => { const f = P.find(L, key.slice(2)); return f ? f.o.ou : ''; };
/* Appartenance transitive : renvoie l'ensemble des groupes atteints par une identité */
P.memberOf = (L, key) => {
  const out = new Set(), todo = [key];
  while (todo.length) {
    const k = todo.pop();
    for (const gr of Object.values(L.ad.groups)) if (gr.members.includes(k) && !out.has(gr.name)) { out.add(gr.name); todo.push('g:' + gr.name); }
  }
  return out;
};
P.inGroup = (L, key, gname) => P.memberOf(L, key).has(Object.keys(L.ad.groups).find(n => same(n, gname)) || gname);
/* Membres effectifs (récursifs) d'un groupe, sous forme de clés u:/c:/m: */
P.members = (L, gname, recursive = true) => {
  const gr = L.ad.groups[Object.keys(L.ad.groups).find(n => same(n, gname))];
  if (!gr) return [];
  if (!recursive) return gr.members.slice();
  const out = [], seen = new Set([gr.name]), todo = gr.members.slice();
  while (todo.length) {
    const k = todo.shift();
    if (k[0] === 'g') { const n = k.slice(2); if (!seen.has(n) && L.ad.groups[n]) { seen.add(n); todo.push(...L.ad.groups[n].members); } }
    else if (!out.includes(k)) out.push(k);
  }
  return out;
};
P.isProtected = (L, key) => {
  if (key === 'u:Administrator' || key === 'u:krbtgt') return true;
  const m = P.memberOf(L, key);
  return PROTECTED.some(n => m.has(n));
};
/* SDProp : toutes les 60 minutes, le PDC applique le descripteur d'AdminSDHolder aux membres des groupes protégés.
   Il marque adminCount=1 et coupe l'héritage, mais ne remet jamais rien en place quand le compte sort du groupe. */
P.sdprop = L => {
  for (const x of Object.values(L.ad.users)) if (P.isProtected(L, 'u:' + x.sam)) { x.adminCount = 1; x.aclProt = true; }
  L.ad.lastSdProp = L.now;
};
P.addMember = (L, gname, key) => {
  const gr = L.ad.groups[gname];
  if (!gr.members.includes(key)) gr.members.push(key);
  P.sdprop(L);
};
P.removeMember = (L, gname, key) => {
  const gr = L.ad.groups[gname];
  gr.members = gr.members.filter(k => k !== key);
};
/* Comptes humains à privilèges effectifs : membres récursifs des groupes protégés */
P.privileged = L => uniq(PROTECTED.flatMap(n => P.members(L, n))).filter(k => k[0] === 'u');
P.orphans = L => Object.values(L.ad.users).filter(x => x.adminCount === 1 && !P.isProtected(L, 'u:' + x.sam)).map(x => x.sam);

/* Objet présenté par les cmdlets (propriétés par défaut + étendues) */
P.adObject = (L, key, extra = true) => {
  const f = P.find(L, key.slice(2));
  if (!f) return null;
  const o = f.o, dn = P.dn(L, f.key);
  if (f.type === 'user') {
    const base = {
      DistinguishedName: dn, Enabled: o.enabled, GivenName: o.given || null, Name: o.name, ObjectClass: 'user',
      ObjectGUID: P.guid('u' + o.sam), SamAccountName: o.sam, SID: P.SIDBASE + o.rid, Surname: o.sn || null,
      UserPrincipalName: o.sam === 'krbtgt' ? null : o.sam + '@aurora.local',
    };
    if (!extra) return base;
    return Object.assign(base, {
      adminCount: o.adminCount || null, Description: o.desc || null, LastLogonDate: o.logon == null ? null : P.fr(o.logon),
      PasswordLastSet: P.fr(o.pwdSet), PasswordNeverExpires: o.pne, ServicePrincipalName: o.spn.slice(),
      AccountNotDelegated: o.notDeleg, 'msDS-SupportedEncryptionTypes': o.enc, MemberOf: L.ad && Object.values(L.ad.groups).filter(gr => gr.members.includes(f.key)).map(gr => P.dn(L, 'g:' + gr.name)),
      'msDS-AssignedAuthNPolicySilo': o.silo ? `CN=${o.silo},CN=AuthN Silos,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${DOM}` : null,
      'msDS-AssignedAuthNPolicy': o.authPolicy ? `CN=${o.authPolicy},CN=AuthN Policies,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,${DOM}` : null,
      InheritanceBlocked: o.aclProt, ObjectCategory: 'Person', LogonAge: o.logon == null ? 99999 : Math.round(-o.logon / DAY),
    });
  }
  if (f.type === 'computer') {
    const base = {
      DistinguishedName: dn, DNSHostName: o.name.toLowerCase() + '.aurora.local', Enabled: o.enabled, Name: o.name, ObjectClass: 'computer',
      ObjectGUID: P.guid('c' + o.name), SamAccountName: o.name + '$', SID: P.SIDBASE + o.rid, UserPrincipalName: null,
    };
    if (!extra) return base;
    const lp = o.laps;
    return Object.assign(base, {
      OperatingSystem: o.os, Description: null, 'msLAPS-PasswordExpirationTime': lp && lp.expires != null ? P.fr(lp.expires) : null,
      'msDS-AssignedAuthNPolicySilo': o.silo || null, MemberOf: Object.values(L.ad.groups).filter(gr => gr.members.includes(f.key)).map(gr => P.dn(L, 'g:' + gr.name)),
      LastLogonDate: P.fr(o.logon),
    });
  }
  if (f.type === 'group') {
    return {
      DistinguishedName: dn, GroupCategory: o.category, GroupScope: o.scope, Name: o.name, ObjectClass: 'group',
      ObjectGUID: P.guid('g' + o.name), SamAccountName: o.name, SID: o.sid, Description: o.desc || null,
      Members: o.members.map(k => P.dn(L, k)), adminCount: PROTECTED.includes(o.name) ? 1 : null,
    };
  }
  return {
    DistinguishedName: dn, Enabled: true, Name: o.name, ObjectClass: 'msDS-GroupManagedServiceAccount', ObjectGUID: P.guid('m' + o.name),
    SamAccountName: o.name + '$', SID: P.SIDBASE + o.rid, UserPrincipalName: null, DNSHostName: o.dns,
    PrincipalsAllowedToRetrieveManagedPassword: o.principals.map(k => P.dn(L, k)), ServicePrincipalNames: o.spn.slice(),
    'msDS-SupportedEncryptionTypes': o.enc, ManagedPasswordIntervalInDays: o.interval,
  };
};
P.memberRow = (L, key) => {
  const o = P.adObject(L, key, false);
  return { distinguishedName: o.DistinguishedName, name: o.Name, objectClass: o.ObjectClass, objectGUID: o.ObjectGUID, SamAccountName: o.SamAccountName, SID: o.SID };
};

/* ---------- Filtre -Filter des cmdlets AD (sous-ensemble du langage PowerShell Expression Language) ---------- */
P.adFilter = (expr) => {
  const src = String(expr || '').trim();
  if (src === '*' || src === '') return () => true;
  const toks = [];
  const re = /\s*(\(|\)|-and\b|-or\b|-not\b|-eq\b|-ne\b|-like\b|-notlike\b|-gt\b|-ge\b|-lt\b|-le\b|'[^']*'|"[^"]*"|\$true|\$false|\$null|[^\s()]+)/gi;
  let m, last = 0;
  while ((m = re.exec(src))) { if (m.index !== last && src.slice(last, m.index).trim()) throw new Error('parse'); toks.push(m[1]); last = re.lastIndex; }
  let i = 0;
  const peek = () => low(toks[i]);
  const val = t => {
    if (/^'.*'$|^".*"$/.test(t)) return t.slice(1, -1);
    if (same(t, '$true')) return true;
    if (same(t, '$false')) return false;
    if (same(t, '$null')) return null;
    if (/^-?\d+$/.test(t)) return Number(t);
    return t;
  };
  function cmp(obj, prop, op, v) {
    const k = Object.keys(obj).find(x => same(x, prop));
    if (k === undefined) throw new Error('prop:' + prop);
    let a = obj[k];
    if (Array.isArray(a)) return a.some(x => cmp({ x }, 'x', op, v));
    if (typeof v === 'boolean') a = a === true || same(a, 'true');
    const s = x => low(x);
    const glob = p => new RegExp('^' + String(p).split('*').map(z => z.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
    switch (op) {
      case '-eq': return typeof v === 'boolean' ? a === v : v === null ? a == null : (typeof v === 'number' ? Number(a) === v : s(a) === s(v));
      case '-ne': return typeof v === 'boolean' ? a !== v : v === null ? a != null : (typeof v === 'number' ? Number(a) !== v : s(a) !== s(v));
      case '-like': return a != null && glob(v).test(String(a));
      case '-notlike': return a == null || !glob(v).test(String(a));
      case '-gt': return Number(a) > Number(v);
      case '-ge': return Number(a) >= Number(v);
      case '-lt': return Number(a) < Number(v);
      case '-le': return Number(a) <= Number(v);
    }
    throw new Error('op');
  }
  function primary() {
    if (peek() === '(') { i++; const f = or(); if (peek() !== ')') throw new Error('paren'); i++; return f; }
    if (peek() === '-not') { i++; const f = primary(); return o => !f(o); }
    const prop = toks[i++], op = low(toks[i++]), v = val(toks[i++]);
    if (!prop || !op || toks[i - 1] === undefined || !/^-(eq|ne|like|notlike|gt|ge|lt|le)$/.test(op)) throw new Error('parse');
    return o => cmp(o, prop, op, v);
  }
  function and() { let f = primary(); while (peek() === '-and') { i++; const a = f, b = primary(); f = o => a(o) && b(o); } return f; }
  function or() { let f = and(); while (peek() === '-or') { i++; const a = f, b = and(); f = o => a(o) || b(o); } return f; }
  const f = or();
  if (i < toks.length) throw new Error('parse');
  return f;
};

/* =====================================================================
   STRATÉGIES DE GROUPE et WINDOWS LAPS
   ===================================================================== */
P.gpoFind = (L, name) => L.gpo[Object.keys(L.gpo).find(n => same(n, name))];
/* Valeur de registre effective pour un ordinateur : GPO liées au domaine, puis aux OU parentes, la plus proche l'emporte */
P.gpValue = (L, comp, key, valueName) => {
  const dn = P.dn(L, 'c:' + comp.name), chain = [];
  let rest = dn.slice(dn.indexOf(',') + 1);
  while (rest) { chain.unshift(rest); const i = rest.indexOf(','); if (!/^(OU|CN)=/i.test(rest) || i < 0) break; rest = rest.slice(i + 1); if (same(rest, DOM)) { chain.unshift(DOM); break; } }
  let found;
  for (const scope of uniq(chain)) for (const gp of Object.values(L.gpo)) {
    if (!gp.links.some(l => same(l, scope)) || gp.disabled) continue;
    const k = Object.keys(gp.values).find(x => same(x, key + '\\' + valueName));
    if (k) found = gp.values[k].value;
  }
  return found;
};
P.lapsPolicy = (L, comp) => {
  const v = n => P.gpValue(L, comp, LAPSKEY, n);
  const dir = v('BackupDirectory');
  if (dir === undefined) return null;
  return {
    dir: Number(dir), age: Number(v('PasswordAgeDays') ?? 30), len: Number(v('PasswordLength') ?? 14), cx: Number(v('PasswordComplexity') ?? 4),
    enc: Number(v('ADPasswordEncryptionEnabled') ?? 1) === 1, principal: String(v('ADPasswordEncryptionPrincipal') ?? 'AURORA\\Domain Admins'),
    hist: Number(v('ADEncryptedPasswordHistorySize') ?? 0), dsrm: Number(v('ADBackupDSRMPassword') ?? 0) === 1,
    paa: Number(v('PostAuthenticationActions') ?? 3), pad: Number(v('PostAuthenticationResetDelay') ?? 24),
    account: v('AdministratorAccountName') ? String(v('AdministratorAccountName')) : 'Administrator',
    protect: Number(v('PasswordExpirationProtectionEnabled') ?? 1) === 1,
  };
};
P.lapsValid = pol => {
  const errs = [];
  if (pol.age < 1 || pol.age > 365) errs.push('PasswordAgeDays');
  if (pol.len < 8 || pol.len > 64) errs.push('PasswordLength');
  if (pol.cx < 1 || pol.cx > 8) errs.push('PasswordComplexity');
  if (pol.hist < 0 || pol.hist > 12) errs.push('ADEncryptedPasswordHistorySize');
  if (pol.pad < 0 || pol.pad > 24) errs.push('PostAuthenticationResetDelay');
  if (![0, 1, 3, 5, 11].includes(pol.paa)) errs.push('PostAuthenticationActions');
  return errs;
};
/* Droits délégués sur une OU (Set-LapsADComputerSelfPermission & co) : on cherche l'OU de l'ordinateur ou une OU parente */
P.ouRight = (L, map, comp) => {
  const dn = P.dn(L, 'c:' + comp.name);
  return Object.keys(map).filter(ou => low(dn).endsWith(',' + low(ou)) && map[ou] && (map[ou] === true || map[ou].length)).map(ou => map[ou]);
};
const CHARS = { up: 'ABCDEFGHJKLMNPQRSTUVWXYZ', lo: 'abcdefghijkmnopqrstuvwxyz', nu: '23456789', sp: '!#%+,-./:=@[]^_{}~' };
const WORDS = ['bruyere', 'tribune', 'falaise', 'verger', 'boussole', 'marelle', 'girouette', 'cerisier', 'lanterne', 'orage', 'pelouse', 'sablier', 'tempete', 'virage', 'horizon', 'tramway'];
P.genPassword = (seed, len, cx) => {
  const r = rng(seed);
  if (cx >= 6) { const n = cx === 6 ? 3 : cx === 7 ? 4 : 6; return Array.from({ length: n }, () => WORDS[Math.floor(r() * WORDS.length)]).map((w, i) => cx === 8 || i ? w[0].toUpperCase() + w.slice(1) : w).join(''); }
  const sets = cx === 1 ? [CHARS.up] : cx === 2 ? [CHARS.up, CHARS.lo] : cx === 3 ? [CHARS.up, CHARS.lo, CHARS.nu] : [CHARS.up, CHARS.lo, CHARS.nu, CHARS.sp];
  const pool = sets.join('');
  const out = sets.map(s => s[Math.floor(r() * s.length)]);
  while (out.length < len) out.push(pool[Math.floor(r() * pool.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
};
P.lapsRotate = (L, comp, pol, why) => {
  const lp = comp.laps || (comp.laps = { history: [] });
  if (lp.pwd && pol.enc && pol.hist) { lp.history.unshift({ pwd: lp.pwd, updated: lp.updated, principal: lp.principal }); lp.history = lp.history.slice(0, pol.hist); }
  if (!pol.hist) lp.history = [];
  lp.ver = (lp.ver || 0) + 1;
  lp.pwd = P.genPassword(comp.name + ':' + lp.ver + ':' + L.now, pol.len, pol.cx);
  lp.updated = L.now;
  lp.expires = L.now + pol.age * DAY;
  lp.encrypted = pol.enc;
  lp.principal = pol.principal;
  lp.len = pol.len; lp.cx = pol.cx;
  lp.account = comp.dc ? 'DSRM' : pol.account;
  lp.dir = pol.dir;
  lp.why = why;
  return lp;
};
/* Traitement de la stratégie par le client Windows LAPS (cycle d'une heure ou gpupdate / Invoke-LapsPolicyProcessing) */
P.lapsProcess = (L, name, force = false) => {
  const comp = L.ad.computers[Object.keys(L.ad.computers).find(n => same(n, name))];
  const evs = [];
  const say = (id, level, msg) => { evs.push({ id, level, msg, t: L.now }); };
  if (!comp) return evs;
  say(10003, 'Information', 'LAPS policy processing is now starting.');
  const pol = P.lapsPolicy(L, comp);
  comp.lapsEvents = comp.lapsEvents || [];
  const done = () => { comp.lapsEvents.unshift(...evs.slice().reverse()); comp.lapsEvents = comp.lapsEvents.slice(0, 30); return evs; };
  if (!pol || pol.dir === 0) { say(10022, 'Information', 'LAPS is not configured: no backup directory is specified in the current policy.'); return done(); }
  const bad = P.lapsValid(pol);
  if (bad.length) { say(10012, 'Error', `The current LAPS policy is invalid: setting ${bad[0]} is out of range.`); return done(); }
  if (pol.dir === 1) { say(10032, 'Error', 'This device is not joined to Microsoft Entra ID: the Entra backup directory cannot be used.'); return done(); }
  if (!L.laps.schema) { say(10056, 'Error', 'LAPS failed to find the msLAPS schema attributes in Active Directory. Run Update-LapsADSchema.'); return done(); }
  if (comp.dc && !pol.dsrm) { say(10031, 'Warning', 'This machine is a domain controller: only the DSRM account can be managed (ADBackupDSRMPassword is not enabled).'); return done(); }
  if (comp.dc && !pol.enc) { say(10065, 'Error', 'DSRM password backup requires ADPasswordEncryptionEnabled.'); return done(); }
  if (pol.enc && L.ad.dfl < 2016) { say(10049, 'Error', 'Password encryption requires a domain functional level of Windows Server 2016 or later.'); return done(); }
  if (!P.ouRight(L, L.laps.self, comp).length) {
    say(10017, 'Error', 'LAPS failed to update Active Directory with the new password. The current password has not been modified.\n Error code: 0x80070005 (Access is denied.)');
    return done();
  }
  const lp = comp.laps;
  const changed = !lp || !lp.pwd || lp.encrypted !== pol.enc || !same(lp.principal, pol.principal) || lp.len !== pol.len || lp.cx !== pol.cx || (comp.dc && lp.account !== 'DSRM');
  const expired = lp && lp.expires != null && L.now >= lp.expires;
  const postAuth = lp && lp.authAt != null && pol.paa && L.now >= lp.authAt + pol.pad * HOUR && lp.updated < lp.authAt;
  if (force || changed || expired || postAuth) {
    P.lapsRotate(L, comp, pol, force ? 'manuel' : postAuth ? 'post-auth' : changed ? 'stratégie' : 'expiration');
    say(10020, 'Information', `LAPS successfully updated the ${comp.dc ? 'DSRM' : 'local admin'} account with the new password.`);
    say(10018, 'Information', 'LAPS successfully updated Active Directory with the new password.');
    P.log(L, 'laps-rotate', { host: comp.name, why: comp.laps.why });
  } else {
    lp.encrypted = pol.enc; lp.principal = pol.principal;
  }
  say(10004, 'Information', 'LAPS policy processing succeeded.');
  return done();
};
/* Le demandeur peut-il lire / déchiffrer la sauvegarde ? */
P.lapsAccess = (L, callerKey, comp) => {
  const lp = comp.laps;
  const m = P.memberOf(L, callerKey);
  const isDA = m.has('Domain Admins') || m.has('Enterprise Admins') || m.has('Administrators');
  const readers = P.ouRight(L, L.laps.read, comp).flat();
  const inPrincipal = p => { const f = P.find(L, p); return !!f && (f.key === callerKey || (f.type === 'group' && m.has(f.o.name))); };
  const read = isDA || readers.some(inPrincipal);
  const decrypt = !!lp && (!lp.encrypted || inPrincipal(lp.principal));
  return { read, decrypt };
};
P.lapsCanReset = (L, callerKey, comp) => {
  const m = P.memberOf(L, callerKey);
  return m.has('Domain Admins') || P.ouRight(L, L.laps.reset, comp).flat().some(p => { const f = P.find(L, p); return f && (f.key === callerKey || m.has(f.o.name)); });
};
/* Connexion avec le compte LAPS : déclenche l'action post-authentification après le délai */
P.lapsUse = (L, name, who) => {
  const comp = L.ad.computers[name];
  if (comp && comp.laps) { comp.laps.authAt = L.now; comp.laps.authBy = who; }
};

/* =====================================================================
   TIER 0 : Protected Users, stratégies et silos d'authentification
   ===================================================================== */
P.siloSddl = silo => `O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "${silo}"))`;
P.sddlSilo = sddl => { const m = /@USER\.ad:\/\/ext\/AuthenticationSilo\s*==\s*"([^"]+)"/i.exec(String(sddl || '')); return m ? m[1] : ''; };
P.kdcClaims = L => Object.values(L.ad.computers).filter(c => c.dc).every(c => Number(P.gpValue(L, c, KDCKEY, 'EnableCbacAndArmor')) === 1 && Number(P.gpValue(L, c, KDCKEY, 'CbacAndArmorLevel') ?? 1) >= 1);
P.clientArmor = (L, comp) => Number(P.gpValue(L, comp, KERBKEY, 'EnableCbacAndArmor')) === 1;
P.siloOf = (L, key) => {
  const f = P.find(L, key.slice(2));
  if (!f || !f.o.silo) return null;
  const s = L.ad.silos[f.o.silo];
  return s && s.access.includes(f.key) ? s : null;
};
/* Une ouverture de session interactive de sam sur host est-elle acceptée par le KDC ? */
P.canLogon = (L, sam, host) => {
  const u = L.ad.users[Object.keys(L.ad.users).find(n => same(n, sam))];
  const c = L.ad.computers[Object.keys(L.ad.computers).find(n => same(n, host))];
  if (!u || !c) return { ok: false, why: 'Objet introuvable' };
  if (!u.enabled) return { ok: false, why: 'Compte désactivé (4768 : 0x12 KDC_ERR_CLIENT_REVOKED)' };
  const pu = P.inGroup(L, 'u:' + u.sam, 'Protected Users');
  if (pu && c.ntlmOnly) return { ok: false, why: 'Protected Users : NTLM refusé, l’application ne parle que NTLM' };
  const silo = P.siloOf(L, 'u:' + u.sam);
  if (silo && silo.enforce) {
    const pol = L.ad.authPolicies[silo.userPolicy];
    const target = pol && pol.enforce && P.sddlSilo(pol.allowedFrom);
    if (target) {
      if (!P.kdcClaims(L)) return { ok: true, why: 'Restriction non évaluée : le KDC ne prend pas en charge les revendications', weak: true };
      if (!P.clientArmor(L, c)) return { ok: false, why: 'Poste sans blindage Kerberos : revendication d’appareil absente (4820)' };
      const cs = P.siloOf(L, 'c:' + c.name);
      if (!cs || !same(cs.name, target)) return { ok: false, why: `Appareil hors du silo ${target} (4820 sur le contrôleur de domaine)` };
    }
  }
  return { ok: true, why: pu ? 'Kerberos AES, TGT de ' + P.tgtLifetime(L, u.sam) + ' min' : 'Kerberos' };
};
P.tgtLifetime = (L, sam) => {
  const silo = P.siloOf(L, 'u:' + sam);
  const pol = silo && silo.enforce ? L.ad.authPolicies[silo.userPolicy] : null;
  if (pol && pol.enforce && pol.userTGT) return pol.userTGT;
  return P.inGroup(L, 'u:' + sam, 'Protected Users') ? 240 : 600;
};

/* =====================================================================
   COMPTES DE SERVICE ADMINISTRÉS DE GROUPE (gMSA)
   ===================================================================== */
P.kdsReady = L => L.ad.kds.some(k => L.now >= k.effective + 10 * HOUR);
/* Le jeton Kerberos de l'ordinateur ne change qu'au redémarrage ou après klist purge -li 0x3e7 */
P.refreshToken = (L, name) => { const c = L.ad.computers[name]; c.token = [...P.memberOf(L, 'c:' + name)]; };
P.gmsaCan = (L, host, gname) => {
  const m = L.ad.gmsa[Object.keys(L.ad.gmsa).find(n => same(n, gname))];
  const c = L.ad.computers[Object.keys(L.ad.computers).find(n => same(n, host))];
  if (!m || !c || !P.kdsReady(L)) return false;
  return m.principals.some(k => k === 'c:' + c.name || (k[0] === 'g' && c.token.includes(k.slice(2))));
};
P.spnOwners = (L, spn) => {
  const out = [];
  for (const u of Object.values(L.ad.users)) if (u.spn.some(s => same(s, spn))) out.push('u:' + u.sam);
  for (const m of Object.values(L.ad.gmsa)) if (m.spn.some(s => same(s, spn))) out.push('m:' + m.name);
  return out;
};
/* Démarrage d'un service Windows avec son compte d'ouverture de session */
P.startService = (L, host, svcName) => {
  const c = L.ad.computers[host], s = c && c.services[Object.keys(c.services).find(n => same(n, svcName))];
  if (!s) return { ok: false, err: 1060 };
  const acct = s.account.replace(/^aurora\\/i, '').replace(/^\.\\/, '');
  if (/^(LocalSystem|NT AUTHORITY\\)/i.test(s.account)) { s.status = 'Running'; return { ok: true }; }
  if (acct.endsWith('$')) {
    if (!P.gmsaCan(L, host, acct.slice(0, -1))) { s.status = 'Stopped'; return { ok: false, err: 1069 }; }
    s.status = 'Running'; return { ok: true };
  }
  const u = L.ad.users[acct];
  if (!u || !u.enabled) { s.status = 'Stopped'; return { ok: false, err: 1069 }; }
  s.status = 'Running';
  return { ok: true };
};

/* =====================================================================
   MICROSOFT ENTRA ID — Privileged Identity Management
   ===================================================================== */
const ROLES = {
  '62e90394-69f5-4237-9190-012177145e10': ['Global Administrator', 'Administrateur général'],
  'e8611ab8-c189-46e8-94e1-60213ab1f814': ['Privileged Role Administrator', 'Administrateur de rôle privilégié'],
  '7be44c8a-adaf-4e2a-84d6-ab2649e08a13': ['Privileged Authentication Administrator', 'Administrateur d’authentification privilégié'],
  '194ae4cb-b126-40b2-bd5b-6091b380977d': ['Security Administrator', 'Administrateur de la sécurité'],
  'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9': ['Conditional Access Administrator', 'Administrateur de l’accès conditionnel'],
  'fe930be7-5e62-47db-91af-98c3a49a38b1': ['User Administrator', 'Administrateur d’utilisateurs'],
  '729827e3-9c14-49f7-bb1b-9608f156bbb8': ['Helpdesk Administrator', 'Administrateur du support technique'],
  '3a2c62db-5318-420d-8d74-23affee5d9d5': ['Intune Administrator', 'Administrateur Intune'],
  '29232cdf-9323-42fd-ade2-1d097af3e4de': ['Exchange Administrator', 'Administrateur Exchange'],
  'f2ef992c-3afb-46b9-b7cf-a126ee74c451': ['Global Reader', 'Lecteur général'],
  '5d6b6bb7-de71-4623-b4af-96380a352509': ['Security Reader', 'Lecteur de sécurité'],
};
P.ROLES = ROLES;
P.GA = '62e90394-69f5-4237-9190-012177145e10';
P.PRA = 'e8611ab8-c189-46e8-94e1-60213ab1f814';
P.SECADM = '194ae4cb-b126-40b2-bd5b-6091b380977d';
P.HELPDESK = '729827e3-9c14-49f7-bb1b-9608f156bbb8';
P.TENANT = 'f5a2c1d8-3e6b-4a97-8c04-b19e7d2f6a53';
P.ID = {
  q: '3f2b8c1e-5d4a-4e7b-9c61-2a7f0d9e4b13', s: '7c9e1f04-2b6d-4a85-8e3f-c51d0a6b9e27', k: 'd41a6e93-8c07-4f2b-b5d8-0e9c3a71f648',
  l: 'a5c3e8f1-7d20-4b9e-8a14-6f2d0c9b3e75', h: '91f7b2d4-0c3e-4a6f-b8d1-2e5a7c9f0b46', o: 'e6f30b27-9a4c-4d18-a2e5-7b1c08d4f9a3',
  u1: '0b5d7e2a-4f19-4c83-9e6a-d27c1f8a0b34', u2: 'c2e9a4f6-1b7d-4e05-a3c8-58f0d6b2e917',
};
P.roleName = id => (ROLES[id] || [id])[0];
P.roleFr = id => (ROLES[id] || [null, id])[1];
P.policyId = roleId => 'DirectoryRole_' + P.TENANT + '_' + P.guid('pol' + roleId);
function defaultSettings() {
  return { maxDur: 'PT8H', mfa: true, justif: true, ticket: false, approval: false, approvers: [], permElig: true, eligMax: 'P365D', permActive: true, activeMax: 'P180D', activeMfa: false, activeJustif: true, notifyAdmins: true };
}
function entraWorld() {
  const I = P.ID;
  const U = (id, upn, name, o = {}) => Object.assign({ id, upn, name, enabled: true, cloud: false, methods: ['microsoftAuthenticator'], lastSignIn: -DAY, dept: '' }, o);
  const users = {};
  [
    U(I.q, 'adm-ql01@aurora-sport.fr', 'Quentin Lemaire (admin)', { cloud: true, methods: ['fido2'], lastSignIn: -30 }),
    U(I.s, 'adm-sb01@aurora-sport.fr', 'Sofiane Benali (admin)', { cloud: true, methods: ['fido2'], lastSignIn: -3 * HOUR }),
    U(I.k, 'karim.belkacem@aurora-sport.fr', 'Karim Belkacem', { methods: ['microsoftAuthenticator', 'fido2'], lastSignIn: -2 * HOUR, dept: 'Direction' }),
    U(I.l, 'lea.fontaine@aurora-sport.fr', 'Léa Fontaine', { lastSignIn: -HOUR, dept: 'Service Desk' }),
    U(I.h, 'hugo.bernard@aurora-sport.fr', 'Hugo Bernard', { lastSignIn: -50, dept: 'DSI' }),
    U(I.o, 'adm-ondalis@aurora-sport.fr', 'Ondalis Support (admin)', { cloud: true, methods: ['microsoftAuthenticator'], lastSignIn: -3 * DAY, dept: 'Prestataire' }),
    U(I.u1, 'urgence01@aurorasport.onmicrosoft.com', 'Accès d’urgence 01', { cloud: true, methods: ['fido2'], lastSignIn: -38 * DAY }),
    U(I.u2, 'urgence02@aurorasport.onmicrosoft.com', 'Accès d’urgence 02', { cloud: true, methods: ['fido2'], lastSignIn: -38 * DAY }),
  ].forEach(x => { users[x.id] = x; });
  const A = (seed, p, r, kind, o = {}) => Object.assign({ id: P.aid(seed), principalId: p, roleId: r, kind, start: -200 * DAY, end: null, via: 'direct', justification: '' }, o);
  const assign = [
    A('ga-q', I.q, P.GA, 'active'), A('ga-s', I.s, P.GA, 'active'), A('ga-u1', I.u1, P.GA, 'active', { start: -700 * DAY }),
    A('ga-u2', I.u2, P.GA, 'active', { start: -700 * DAY }), A('ga-k', I.k, P.GA, 'active', { start: -900 * DAY }),
    A('ga-o', I.o, P.GA, 'active', { start: -420 * DAY }),
    A('pra-q', I.q, P.PRA, 'active', { start: -300 * DAY }),
    A('sec-s', I.s, P.SECADM, 'eligible', { via: 'pim', start: -60 * DAY, end: 300 * DAY }),
    A('hd-l', I.l, P.HELPDESK, 'eligible', { via: 'pim', start: -30 * DAY, end: 335 * DAY }),
    A('hd-h', I.h, P.HELPDESK, 'eligible', { via: 'pim', start: -30 * DAY, end: 335 * DAY }),
  ];
  const settings = {};
  Object.keys(ROLES).forEach(r => { settings[r] = defaultSettings(); });
  return { tenant: 'aurorasport.onmicrosoft.com', tenantId: P.TENANT, users, assign, settings, requests: [], reviews: [], connected: null, me: I.q };
}
P.euser = (L, id) => L.entra.users[id] || Object.values(L.entra.users).find(u => same(u.upn, id) || same(u.name, id));
P.eligible = (L, roleId) => L.entra.assign.filter(a => a.roleId === roleId && a.kind === 'eligible' && (a.end == null || a.end > L.now));
P.active = (L, roleId) => L.entra.assign.filter(a => a.roleId === roleId && a.kind === 'active' && (a.end == null || a.end > L.now));
P.permanentActive = (L, roleId) => P.active(L, roleId).filter(a => a.end == null);
P.hasRole = (L, pid, roleId, kind) => L.entra.assign.some(a => a.principalId === pid && a.roleId === roleId && (!kind || a.kind === kind) && (a.end == null || a.end > L.now));
P.addAssign = (L, pid, roleId, kind, end, justification, by) => {
  const id = P.aid('n' + pid + roleId + kind + L.now + L.seq);
  L.entra.assign = L.entra.assign.filter(a => !(a.principalId === pid && a.roleId === roleId && a.kind === kind));
  const a = { id, principalId: pid, roleId, kind, start: L.now, end: end == null ? null : end, via: 'pim', justification: justification || '' };
  L.entra.assign.push(a);
  P.log(L, 'pim-assign', { principal: pid, role: roleId, kindA: kind, by: by || L.entra.me, end: a.end });
  return a;
};
P.removeAssign = (L, pid, roleId, kind, by) => {
  const before = L.entra.assign.length;
  L.entra.assign = L.entra.assign.filter(a => !(a.principalId === pid && a.roleId === roleId && (!kind || a.kind === kind)));
  if (L.entra.assign.length !== before) P.log(L, 'pim-remove', { principal: pid, role: roleId, kindA: kind || 'all', by: by || L.entra.me });
  return before - L.entra.assign.length;
};
/* Demande d'activation juste à temps */
P.activate = (L, pid, roleId, mins, justification, ticket, mfaDone = true) => {
  const st = L.entra.settings[roleId];
  if (!P.hasRole(L, pid, roleId, 'eligible')) return { err: 'RoleAssignmentDoesNotExist', msg: 'The role assignment was not found.' };
  const max = P.isoDur(st.maxDur);
  if (mins > max) return { err: 'ExpirationRule', msg: `The duration exceeds the maximum allowed (${st.maxDur}).` };
  if (st.justif && !String(justification || '').trim()) return { err: 'JustificationRule', msg: 'Justification is required.' };
  if (st.ticket && !String(ticket || '').trim()) return { err: 'TicketingRule', msg: 'Ticket information is required.' };
  if (st.mfa && !mfaDone) return { err: 'MfaRule', msg: 'RoleAssignmentRequestAcrsValidationFailed: MFA is required.' };
  const req = { id: P.guid('req' + pid + roleId + L.now + L.seq), principalId: pid, roleId, action: 'selfActivate', mins, justification: justification || '', ticket: ticket || '', created: L.now, status: st.approval ? 'PendingApproval' : 'Provisioned', approver: null, reviewNote: '' };
  L.entra.requests.push(req);
  if (!st.approval) P.addAssign(L, pid, roleId, 'active', L.now + mins, justification, pid);
  P.log(L, 'pim-request', { principal: pid, role: roleId, status: req.status, id: req.id });
  return { req };
};
P.decide = (L, reqId, approverId, approve, note) => {
  const r = L.entra.requests.find(x => x.id === reqId);
  if (!r || r.status !== 'PendingApproval') return { err: 'Cette demande n’est plus en attente.' };
  const st = L.entra.settings[r.roleId];
  if (approverId === r.principalId) return { err: 'Un demandeur ne peut pas approuver sa propre demande.' };
  if (!st.approvers.includes(approverId)) return { err: 'Vous ne faites pas partie des approbateurs de ce rôle.' };
  if (!String(note || '').trim()) return { err: 'Une justification est obligatoire pour approuver ou refuser.' };
  r.status = approve ? 'Provisioned' : 'Denied';
  r.approver = approverId; r.reviewNote = note; r.decided = L.now;
  if (approve) P.addAssign(L, r.principalId, r.roleId, 'active', L.now + r.mins, r.justification, approverId);
  P.log(L, approve ? 'pim-approve' : 'pim-deny', { id: r.id, principal: r.principalId, role: r.roleId, by: approverId });
  return { req: r };
};
/* Règles de stratégie de rôle telles que les expose Microsoft Graph */
P.rules = (L, roleId) => {
  const s = L.entra.settings[roleId], target = (caller, level) => ({ Caller: caller, Operations: ['All'], Level: level, InheritableSettings: [], EnforcedSettings: [] });
  return [
    { Id: 'Expiration_EndUser_Assignment', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyExpirationRule', IsExpirationRequired: true, MaximumDuration: s.maxDur, Target: target('EndUser', 'Assignment') },
    { Id: 'Enablement_EndUser_Assignment', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyEnablementRule', EnabledRules: [s.mfa && 'MultiFactorAuthentication', s.justif && 'Justification', s.ticket && 'Ticketing'].filter(Boolean), Target: target('EndUser', 'Assignment') },
    { Id: 'Approval_EndUser_Assignment', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyApprovalRule', Setting: { IsApprovalRequired: s.approval, ApprovalMode: 'SingleStage', ApprovalStages: [{ ApprovalStageTimeOutInDays: 1, IsApproverJustificationRequired: true, PrimaryApprovers: s.approvers.map(id => ({ '@odata.type': '#microsoft.graph.singleUser', UserId: id })) }] }, Target: target('EndUser', 'Assignment') },
    { Id: 'Expiration_Admin_Eligibility', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyExpirationRule', IsExpirationRequired: !s.permElig, MaximumDuration: s.eligMax, Target: target('Admin', 'Eligibility') },
    { Id: 'Expiration_Admin_Assignment', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyExpirationRule', IsExpirationRequired: !s.permActive, MaximumDuration: s.activeMax, Target: target('Admin', 'Assignment') },
    { Id: 'Enablement_Admin_Assignment', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyEnablementRule', EnabledRules: [s.activeMfa && 'MultiFactorAuthentication', s.activeJustif && 'Justification'].filter(Boolean), Target: target('Admin', 'Assignment') },
    { Id: 'Notification_Admin_Admin_Eligibility', '@odata.type': '#microsoft.graph.unifiedRoleManagementPolicyNotificationRule', NotificationType: 'Email', RecipientType: 'Admin', NotificationLevel: 'All', IsDefaultRecipientsEnabled: s.notifyAdmins, Target: target('Admin', 'Eligibility') },
  ];
};
/* Application d'une règle reçue par Update-MgPolicyRoleManagementPolicyRule */
P.applyRule = (L, roleId, ruleId, body) => {
  const s = L.entra.settings[roleId];
  const get = (o, k) => { if (!o || typeof o !== 'object') return undefined; const key = Object.keys(o).find(x => same(x, k)); return key === undefined ? undefined : o[key]; };
  const type = String(get(body, '@odata.type') || '');
  switch (ruleId) {
    case 'Expiration_EndUser_Assignment': {
      if (!/ExpirationRule$/i.test(type)) return 'The rule type does not match the rule identifier.';
      const d = get(body, 'MaximumDuration');
      const mins = P.isoDur(d);
      if (mins == null || mins < 30 || mins > 24 * HOUR) return 'MaximumDuration must be between PT30M and PT24H.';
      s.maxDur = String(d).toUpperCase(); return null;
    }
    case 'Enablement_EndUser_Assignment': {
      if (!/EnablementRule$/i.test(type)) return 'The rule type does not match the rule identifier.';
      const r = [].concat(get(body, 'EnabledRules') || []).map(String);
      const okNames = ['MultiFactorAuthentication', 'Justification', 'Ticketing'];
      if (r.some(x => !okNames.some(n => same(n, x)))) return 'EnabledRules contains an unsupported value.';
      s.mfa = r.some(x => same(x, 'MultiFactorAuthentication')); s.justif = r.some(x => same(x, 'Justification')); s.ticket = r.some(x => same(x, 'Ticketing'));
      return null;
    }
    case 'Approval_EndUser_Assignment': {
      if (!/ApprovalRule$/i.test(type)) return 'The rule type does not match the rule identifier.';
      const set = get(body, 'Setting') || {};
      const req = get(set, 'IsApprovalRequired');
      const stages = [].concat(get(set, 'ApprovalStages') || []);
      const ids = stages.flatMap(st => [].concat(get(st, 'PrimaryApprovers') || [])).map(a => String(get(a, 'UserId') || get(a, 'GroupId') || ''));
      if (req === true && !ids.length) return 'At least one approver is required when approval is required.';
      if (ids.some(id => !L.entra.users[id])) return 'Resource \'' + ids.find(id => !L.entra.users[id]) + '\' does not exist or one of its queried reference-property objects are not present.';
      s.approval = req === true; s.approvers = req === true ? ids : [];
      return null;
    }
    case 'Expiration_Admin_Eligibility': {
      const req = get(body, 'IsExpirationRequired'), d = get(body, 'MaximumDuration');
      if (P.isoDur(d) == null) return 'MaximumDuration is invalid.';
      s.permElig = req !== true; s.eligMax = String(d).toUpperCase(); return null;
    }
    case 'Expiration_Admin_Assignment': {
      const req = get(body, 'IsExpirationRequired'), d = get(body, 'MaximumDuration');
      if (P.isoDur(d) == null) return 'MaximumDuration is invalid.';
      s.permActive = req !== true; s.activeMax = String(d).toUpperCase(); return null;
    }
    case 'Enablement_Admin_Assignment': {
      const r = [].concat(get(body, 'EnabledRules') || []).map(String);
      s.activeMfa = r.some(x => same(x, 'MultiFactorAuthentication')); s.activeJustif = r.some(x => same(x, 'Justification')); return null;
    }
  }
  return 'Rule ' + ruleId + ' was not found.';
};
/* Revues d'accès */
P.newReview = (L, def) => {
  const r = Object.assign({ id: P.guid('rev' + L.now + L.seq), status: 'InProgress', created: L.now, decisions: {}, applied: false }, def);
  r.instanceEnd = L.now + (r.duration || 14) * DAY;
  /* Les candidats : attributions éligibles et actives du rôle à la création */
  r.subjects = uniq(L.entra.assign.filter(a => a.roleId === r.roleId).map(a => a.principalId));
  L.entra.reviews.push(r);
  P.log(L, 'review-create', { id: r.id, role: r.roleId });
  return r;
};
P.reviewDecide = (L, id, pid, decision, by, why) => {
  const r = L.entra.reviews.find(x => x.id === id);
  if (!r || r.status !== 'InProgress') return 'Cette revue n’accepte plus de décision.';
  if (!r.reviewers.includes(by)) return 'Vous n’êtes pas relecteur de cette revue.';
  r.decisions[pid] = { decision, by, why: why || '', t: L.now };
  P.log(L, 'review-decision', { id, principal: pid, decision });
  return null;
};
P.reviewApply = (L, id) => {
  const r = L.entra.reviews.find(x => x.id === id);
  if (!r) return 'Revue introuvable.';
  r.status = 'Completed';
  for (const pid of r.subjects) {
    const d = r.decisions[pid];
    const deny = d ? d.decision === 'Deny' : (r.defaultEnabled && r.defaultDecision === 'Deny');
    if (deny && r.autoApply !== false) P.removeAssign(L, pid, r.roleId, null, 'review');
  }
  r.applied = true;
  P.log(L, 'review-apply', { id });
  return null;
};

/* =====================================================================
   LINUX — bastion et web01 (Debian 13)
   ===================================================================== */
const F = (c, o = {}) => Object.assign({ c, mode: '0644', owner: 'root', group: 'root' }, o);
P.F = F;
P.keyLine = (type, seed, comment) => `${type === 'rsa' ? 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQ' : 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI'}${P.b64('k' + seed, type === 'rsa' ? 60 : 43)} ${comment}`;
const SSHD_DEBIAN = [
  '# This is the sshd server system-wide configuration file.  See',
  '# sshd_config(5) for more information.',
  '',
  'Include /etc/ssh/sshd_config.d/*.conf',
  '',
  '#Port 22',
  'PermitRootLogin prohibit-password',
  '#PubkeyAuthentication yes',
  '#AuthorizedKeysFile	.ssh/authorized_keys .ssh/authorized_keys2',
  'PasswordAuthentication no',
  'KbdInteractiveAuthentication no',
  'UsePAM yes',
  'X11Forwarding yes',
  'PrintMotd no',
  'AcceptEnv LANG LC_* COLORTERM NO_COLOR',
  'Subsystem	sftp	/usr/lib/openssh/sftp-server',
  '',
].join('\n');
const SUDOERS_DEBIAN = [
  '#',
  '# This file MUST be edited with the \'visudo\' command as root.',
  '#',
  '# Please consider adding local content in /etc/sudoers.d/ instead of',
  '# directly modifying this file.',
  '#',
  '# See the man page for details on how to write a sudoers file.',
  '#',
  'Defaults	env_reset',
  'Defaults	mail_badpass',
  'Defaults	secure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"',
  '',
  '# This fixes CVE-2005-4890 and possibly breaks some versions of kdesu',
  '# (#1011624, https://bugs.kde.org/show_bug.cgi?id=452532)',
  'Defaults	use_pty',
  '',
  '# User privilege specification',
  'root	ALL=(ALL:ALL) ALL',
  '',
  '# Allow members of group sudo to execute any command',
  '%sudo	ALL=(ALL:ALL) ALL',
  '',
  '# See sudoers(5) for more information on "@include" directives:',
  '',
  '@includedir /etc/sudoers.d',
  '',
].join('\n');
function host(name, users, groups, files, dirs) {
  return { name, users, groups, files, dirs, journal: [], ssh: { active: null, running: true, pid: 600 + (hash(name) % 300) }, services: { ssh: 'active', nginx: name === 'web01' ? 'active' : 'inactive', cron: 'active' } };
}
function linuxWorld() {
  const qKey = P.keyLine('ed25519', 'quentin-bastion', 'quentin@bastion');
  const oKey = P.keyLine('rsa', 'ondalis-laptop', 'ondalis@PC-ONDALIS-2023');
  const users = (extra) => Object.assign({
    root: { uid: 0, home: '/root', shell: '/bin/bash' },
    quentin: { uid: 1000, home: '/home/quentin', shell: '/bin/bash' },
  }, extra);
  const bastion = host('bastion', users({ ondalis: { uid: 1002, home: '/home/ondalis', shell: '/bin/bash' } }),
    { root: [], sudo: ['quentin'], quentin: ['quentin'], ondalis: ['ondalis'], 'ssh-ca': ['quentin'] },
    {
      '/etc/hostname': F('bastion\n'),
      '/etc/os-release': F('PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n'),
      '/etc/ssh/sshd_config': F(SSHD_DEBIAN),
      '/etc/sudoers': F(SUDOERS_DEBIAN, { mode: '0440' }),
      '/etc/sudoers.d/README': F('#\n# Files in /etc/sudoers.d are parsed in sorted lexical order.\n# Files with names containing a \'.\' or ending in \'~\' are skipped.\n#\n', { mode: '0440' }),
      '/home/quentin/.ssh/id_ed25519': F('-----BEGIN OPENSSH PRIVATE KEY-----\n' + P.b64('priv-q', 64) + '\n-----END OPENSSH PRIVATE KEY-----\n', { mode: '0600', owner: 'quentin', group: 'quentin', meta: { kind: 'priv', type: 'ed25519', fp: P.fp('quentin-bastion'), comment: 'quentin@bastion' } }),
      '/home/quentin/.ssh/id_ed25519.pub': F(qKey + '\n', { owner: 'quentin', group: 'quentin', meta: { kind: 'pub', type: 'ed25519', fp: P.fp('quentin-bastion'), comment: 'quentin@bastion' } }),
      '/etc/pamctl/pamctl.conf': F('# Client du coffre-fort PAM d’Aurora\nurl = "https://pam.aurora.local"\ntenant = "aurora"\nauth = "kerberos"\nrecord_local_shell = false\n'),
    },
    ['/', '/etc', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/sudoers.d', '/etc/pamctl', '/home', '/home/quentin', '/home/quentin/.ssh', '/home/ondalis', '/root', '/tmp', '/var', '/var/lib', '/var/log', '/usr', '/usr/bin', '/usr/sbin']);
  const web01 = host('web01', users({
    ines: { uid: 1001, home: '/home/ines', shell: '/bin/bash' },
    ondalis: { uid: 1002, home: '/home/ondalis', shell: '/bin/bash' },
    hugo: { uid: 1003, home: '/home/hugo', shell: '/bin/bash' },
    'www-data': { uid: 33, home: '/var/www', shell: '/usr/sbin/nologin' },
  }), { root: [], sudo: ['quentin'], 'dev-web': ['ines', 'ondalis'], 'web-ops': ['quentin', 'hugo'], quentin: ['quentin'], ines: ['ines'], ondalis: ['ondalis'], hugo: ['hugo'], 'www-data': ['www-data'] },
  {
    '/etc/hostname': F('web01\n'),
    '/etc/os-release': F('PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n'),
    '/etc/ssh/sshd_config': F(SSHD_DEBIAN),
    '/etc/sudoers': F(SUDOERS_DEBIAN, { mode: '0440' }),
    '/etc/sudoers.d/README': F('#\n# Files in /etc/sudoers.d are parsed in sorted lexical order.\n# Files with names containing a \'.\' or ending in \'~\' are skipped.\n#\n', { mode: '0440' }),
    '/etc/sudoers.d/90-dev': F('# Ajouté en urgence pendant la migration de 2023 — à revoir\n%dev-web ALL=(ALL) NOPASSWD: ALL\nondalis ALL=(root) NOPASSWD: /usr/bin/vim /etc/nginx/sites-available/*\n', { mode: '0440' }),
    '/home/quentin/.ssh/authorized_keys': F(qKey + '\n', { mode: '0600', owner: 'quentin', group: 'quentin' }),
    '/home/ondalis/.ssh/authorized_keys': F(oKey + '\n', { mode: '0600', owner: 'ondalis', group: 'ondalis' }),
    '/etc/nginx/sites-available/billetterie': F('server {\n    listen 443 ssl;\n    server_name billetterie.aurora-sport.fr;\n    root /var/www/billetterie;\n}\n'),
    '/etc/nginx/nginx.conf': F('user www-data;\nworker_processes auto;\ninclude /etc/nginx/sites-enabled/*;\n'),
  },
  ['/', '/etc', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/sudoers.d', '/etc/nginx', '/etc/nginx/sites-available', '/home', '/home/quentin', '/home/quentin/.ssh', '/home/ines', '/home/ondalis', '/home/ondalis/.ssh', '/home/hugo', '/root', '/tmp', '/var', '/var/log', '/var/www', '/usr', '/usr/bin', '/usr/sbin']);
  const lx = { bastion, web01, serial: 1000 };
  for (const h of [bastion, web01]) h.ssh.active = P.sshdParse({ lx }, h.name).cfg;
  return lx;
}
P.lxHost = (L, name) => L.lx[name];
P.fileExists = (L, h, p) => !!L.lx[h].files[p];
P.dirExists = (L, h, p) => L.lx[h].dirs.includes(p.replace(/\/+$/, '') || '/');
P.parentDir = p => p.replace(/\/[^/]*$/, '') || '/';
P.writeFile = (L, h, p, c, o = {}) => {
  const H = L.lx[h], prev = H.files[p];
  H.files[p] = Object.assign(prev ? { mode: prev.mode, owner: prev.owner, group: prev.group } : { mode: '0644', owner: 'root', group: 'root' }, o, { c });
  if (prev && prev.meta && !o.meta && o.keepMeta) H.files[p].meta = prev.meta;
  return H.files[p];
};
/* Glob shell minimal (*, ?) sur les fichiers et répertoires d'un hôte */
P.glob = (L, h, pattern) => {
  const re = new RegExp('^' + pattern.split('').map(ch => ch === '*' ? '[^/]*' : ch === '?' ? '[^/]' : ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('') + '$');
  const H = L.lx[h];
  return uniq([...Object.keys(H.files), ...H.dirs]).filter(p => re.test(p)).sort();
};
P.ls = (L, h, dir) => {
  const H = L.lx[h], d = dir.replace(/\/+$/, '') || '/';
  const pre = d === '/' ? '/' : d + '/';
  const names = new Set();
  for (const p of [...Object.keys(H.files), ...H.dirs]) if (p !== d && p.startsWith(pre)) names.add(p.slice(pre.length).split('/')[0]);
  return [...names].sort();
};

/* ---------- sudoers : analyse et évaluation (sudo 1.9) ---------- */
P.sudoersFiles = (L, h) => {
  const H = L.lx[h];
  const out = ['/etc/sudoers'];
  const main = H.files['/etc/sudoers'] ? H.files['/etc/sudoers'].c : '';
  const m = /^[@#]includedir\s+(\S+)/m.exec(main);
  if (m) {
    const dir = m[1].replace(/\/+$/, '');
    P.ls(L, h, dir).filter(n => !n.includes('.') && !n.endsWith('~') && H.files[dir + '/' + n]).forEach(n => out.push(dir + '/' + n));
  }
  return out;
};
P.sudoParse = (L, h) => {
  const H = L.lx[h], files = P.sudoersFiles(L, h);
  const res = { errors: [], perms: [], rules: [], defaults: [], aliases: {}, files, skipped: [] };
  const dir = '/etc/sudoers.d';
  P.ls(L, h, dir).filter(n => n.includes('.') || n.endsWith('~')).forEach(n => res.skipped.push(dir + '/' + n));
  for (const f of files) {
    const file = H.files[f];
    if (!file) continue;
    if (file.mode !== '0440' && file.mode !== '0400') res.perms.push({ file: f, mode: file.mode });
    if (file.owner !== 'root') res.perms.push({ file: f, owner: file.owner });
    const lines = file.c.split('\n');
    let buf = '', start = 0;
    lines.forEach((raw, i) => {
      if (!buf) start = i + 1;
      const line = raw.replace(/\s+$/, '');
      if (line.endsWith('\\')) { buf += line.slice(0, -1) + ' '; return; }
      const full = (buf + line).trim(); buf = '';
      if (!full || /^#(?!include)/.test(full)) return;
      if (/^[@#]include(dir)?\s+\S+/.test(full)) return;
      const err = msg => res.errors.push({ file: f, line: start, text: raw, msg });
      if (/^Defaults/.test(full)) {
        const m = /^Defaults([:@!>][^\s]+)?\s+(.+)$/.exec(full);
        if (!m) return err('syntax error');
        m[2].split(/,\s*/).forEach(d => res.defaults.push({ scope: m[1] || '', v: d.trim(), file: f }));
        return;
      }
      const am = /^(Cmnd_Alias|User_Alias|Host_Alias|Runas_Alias)\s+([A-Z][A-Z0-9_]*)\s*=\s*(.+)$/.exec(full);
      if (am) {
        const items = am[3].split(/\s*,\s*/).map(s => s.trim()).filter(Boolean);
        if (am[1] === 'Cmnd_Alias' && items.some(c => !/^(!?\/\S+|sudoedit\s+\/\S+|ALL)(\s|$)/.test(c))) return err('syntax error');
        res.aliases[am[2]] = { type: am[1], items };
        return;
      }
      if (/^(Cmnd_Alias|User_Alias|Host_Alias|Runas_Alias)\b/.test(full)) return err('syntax error');
      const rm = /^(\S+(?:\s*,\s*\S+)*)\s+(\S+)\s*=\s*(?:\(([^)]*)\)\s*)?(.+)$/.exec(full);
      if (!rm) return err('syntax error');
      const who = rm[1].split(/\s*,\s*/);
      const rest = rm[4].trim();
      const tags = {};
      const cmds = [];
      for (const part of rest.split(/\s*,\s*/)) {
        let p = part.trim();
        let tm;
        while ((tm = /^(NOPASSWD|PASSWD|NOEXEC|EXEC|SETENV|NOSETENV|LOG_INPUT|LOG_OUTPUT|NOLOG_OUTPUT|NOLOG_INPUT|INTERCEPT|NOINTERCEPT)\s*:\s*/.exec(p))) { tags[tm[1]] = true; p = p.slice(tm[0].length); }
        if (!p) return err('syntax error');
        if (!/^(!?\/\S+|sudoedit\s+\/\S+|ALL|!?[A-Z][A-Z0-9_]*)(\s|$)/.test(p)) return err('syntax error');
        if (/^!?[A-Z][A-Z0-9_]*$/.test(p) && p !== 'ALL' && !res.aliases[p.replace(/^!/, '')]) return err('syntax error');
        cmds.push({ spec: p, tags: Object.assign({}, tags) });
      }
      res.rules.push({ who, hostSpec: rm[2], runas: rm[3] == null ? 'root' : rm[3], cmds, file: f, line: start });
    });
  }
  return res;
};
const globRe = p => new RegExp('^' + p.split('*').map(z => z.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
P.sudoCmdMatch = (spec, cmd, aliases) => {
  const neg = spec.startsWith('!');
  const s = neg ? spec.slice(1) : spec;
  if (s === 'ALL') return true;
  if (aliases[s]) return aliases[s].items.some(x => P.sudoCmdMatch(x, cmd, aliases));
  const [sp, ...sa] = s.split(/\s+/), [cp, ...ca] = cmd.trim().split(/\s+/);
  if (sp === 'sudoedit') return cp === 'sudoedit' && globRe(sa.join(' ')).test(ca.join(' '));
  if (!globRe(sp).test(cp)) return false;
  if (!sa.length) return true;
  if (sa.length === 1 && sa[0] === '""') return !ca.length;
  return globRe(sa.join(' ')).test(ca.join(' '));
};
/* Les règles sont évaluées dans l'ordre : la dernière qui correspond l'emporte */
P.sudoAllowed = (L, h, user, cmd) => {
  const r = P.sudoParse(L, h);
  if (r.errors.length) return { ok: false, broken: true };
  const H = L.lx[h];
  const groupsOf = u => Object.keys(H.groups).filter(g => H.groups[g].includes(u));
  const whoMatch = w => w === 'ALL' || w === user || (w.startsWith('%') && groupsOf(user).includes(w.slice(1))) || (r.aliases[w] && r.aliases[w].items.some(whoMatch));
  let res = { ok: false, nopasswd: false, rule: null };
  for (const rule of r.rules) {
    if (!rule.who.some(whoMatch)) continue;
    for (const c of rule.cmds) {
      const neg = c.spec.startsWith('!');
      if (P.sudoCmdMatch(neg ? c.spec.slice(1) : c.spec, cmd, r.aliases)) res = { ok: !neg, nopasswd: !!c.tags.NOPASSWD, rule };
    }
  }
  return res;
};
P.sudoDefault = (L, h, name) => P.sudoParse(L, h).defaults.some(d => !d.scope && (d.v === name || d.v.startsWith(name + '=')));
/* Commandes donnant un shell root : interpréteurs, éditeurs, pagers, systemctl edit… */
P.ESCAPES = ['/bin/bash', '/usr/bin/bash', '/bin/sh', '/usr/bin/su -', '/usr/bin/vim /etc/nginx/sites-available/billetterie', '/usr/bin/less /var/log/nginx/error.log', '/usr/bin/systemctl edit nginx', '/usr/bin/find / -exec /bin/sh ;'];
P.rootShell = (L, h, user) => P.ESCAPES.some(c => P.sudoAllowed(L, h, user, c).ok);

/* ---------- sshd : configuration effective (première valeur lue gagne) ---------- */
const SSHD_KEYS = ['port', 'permitrootlogin', 'pubkeyauthentication', 'authorizedkeysfile', 'passwordauthentication', 'kbdinteractiveauthentication', 'usepam', 'x11forwarding', 'printmotd', 'acceptenv', 'subsystem', 'include', 'trustedusercakeys', 'authorizedprincipalsfile', 'revokedkeys', 'loglevel', 'maxauthtries', 'allowgroups', 'allowusers', 'clientaliveinterval', 'hostkey', 'hostcertificate', 'permitemptypasswords', 'pubkeyacceptedalgorithms', 'casignaturealgorithms', 'listenaddress', 'logingracetime', 'banner', 'denyusers', 'denygroups', 'allowtcpforwarding', 'allowagentforwarding'];
P.sshdParse = (L, h) => {
  const H = L.lx[h], cfg = {}, errors = [];
  const read = (path, depth) => {
    const f = H.files[path];
    if (!f) return;
    f.c.split('\n').forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const m = /^(\S+)\s+(.+)$/.exec(line);
      if (!m) { errors.push(`${path} line ${i + 1}: missing argument.`); return; }
      const k = m[1].toLowerCase();
      if (!SSHD_KEYS.includes(k)) { errors.push(`${path}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
      if (k === 'include') { if (depth < 4) m[2].split(/\s+/).forEach(pat => P.glob(L, h, pat).forEach(p => read(p, depth + 1))); return; }
      if (k === 'acceptenv' || k === 'hostkey' || k === 'hostcertificate') { (cfg[k] = cfg[k] || []).push(m[2]); return; }
      if (!(k in cfg)) cfg[k] = m[2].trim();
    });
  };
  read('/etc/ssh/sshd_config', 0);
  return { cfg, errors };
};
P.sshdTest = (L, h) => {
  const r = P.sshdParse(L, h);
  const out = r.errors.slice();
  if (out.length) out.push(`/etc/ssh/sshd_config: terminating, ${r.errors.length} bad configuration options`);
  return out;
};
P.sshdReload = (L, h) => {
  const r = P.sshdParse(L, h);
  if (r.errors.length) return false;
  L.lx[h].ssh.active = r.cfg;
  L.lx[h].ssh.reloaded = L.now;
  return true;
};
/* Certificat SSH : métadonnées stockées sur le fichier -cert.pub */
P.certMeta = (L, h, path) => { const f = L.lx[h].files[path]; return f && f.meta && f.meta.kind === 'cert' ? f.meta : null; };
P.krlRevoked = (L, h, path, meta, keyFp) => {
  const f = L.lx[h].files[path];
  if (!f || !f.meta || f.meta.kind !== 'krl') return null;
  const k = f.meta;
  return k.keys.includes(keyFp) || (meta && k.serials.some(s => s.ca === meta.caFp && s.serial === meta.serial)) || (meta && k.ids.some(s => s.ca === meta.caFp && s.id === meta.keyId));
};
/* Authentification SSH : clé publique statique ou certificat signé par une AC de confiance */
P.sshAuth = (L, h, login, cred) => {
  const H = L.lx[h], cfg = H.ssh.active || {};
  const usr = H.users[login];
  if (!usr) return { ok: false, why: `Invalid user ${login} from 10.20.0.5 port 51822` };
  const revoked = cfg.revokedkeys;
  if (revoked && revoked !== 'none') {
    const rf = H.files[revoked];
    if (!rf || !rf.meta || rf.meta.kind !== 'krl') return { ok: false, why: `error: Error checking authentication key ${cred.type === 'rsa' ? 'RSA' : 'ED25519'} ${cred.keyFp}: No such file or directory` };
    if (P.krlRevoked(L, h, revoked, cred.cert, cred.keyFp)) return { ok: false, why: `error: Authentication key ${cred.cert ? (cred.type === 'rsa' ? 'RSA-CERT' : 'ED25519-CERT') : 'RSA'} ${cred.keyFp} revoked by file ${revoked}` };
  }
  if (cred.cert) {
    const c = cred.cert;
    const ca = cfg.trustedusercakeys && H.files[cfg.trustedusercakeys];
    if (ca && ca.meta && ca.meta.fp === c.caFp) {
      if (L.now < c.from || L.now >= c.to) return { ok: false, why: 'error: Certificate invalid: expired' };
      let allowed;
      if (cfg.authorizedprincipalsfile && cfg.authorizedprincipalsfile !== 'none') {
        const pf = H.files[cfg.authorizedprincipalsfile.replace('%u', login).replace('%h', usr.home)];
        allowed = pf ? pf.c.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')) : [];
      } else allowed = [login];
      if (!c.principals.some(p => allowed.includes(p))) return { ok: false, why: `error: Certificate does not contain an authorized principal` };
      return { ok: true, method: 'cert', how: `Accepted publickey for ${login} from 10.20.0.5 port 51822 ssh2: ${cred.type === 'rsa' ? 'RSA-CERT' : 'ED25519-CERT'} ${cred.keyFp} ID ${c.keyId} (serial ${c.serial}) CA ED25519 ${c.caFp}` };
    }
  }
  const akf = (cfg.authorizedkeysfile || '.ssh/authorized_keys .ssh/authorized_keys2').split(/\s+/).map(p => p.startsWith('/') ? p.replace('%u', login) : usr.home + '/' + p);
  for (const p of akf) {
    const f = H.files[p];
    if (f && cred.pubBody && f.c.split('\n').some(l => l.includes(cred.pubBody))) return { ok: true, method: 'key', how: `Accepted publickey for ${login} from 10.20.0.5 port 51822 ssh2: ${cred.type === 'rsa' ? 'RSA' : 'ED25519'} ${cred.keyFp}` };
  }
  return { ok: false, why: `Connection closed by authenticating user ${login} 10.20.0.5 port 51822 [preauth]` };
};
/* Identifiants SSH connus : la clé de Quentin sur le bastion (avec son certificat éventuel) et la clé du portable d'Ondalis */
P.cred = (L, who, withCert = true) => {
  if (who === 'quentin') {
    const f = L.lx.bastion.files['/home/quentin/.ssh/id_ed25519.pub'];
    return { keyFp: P.fp('quentin-bastion'), type: 'ed25519', pubBody: f ? f.c.split(' ')[1] : '', cert: withCert ? P.certMeta(L, 'bastion', '/home/quentin/.ssh/id_ed25519-cert.pub') : null };
  }
  const line = P.keyLine('rsa', 'ondalis-laptop', 'x');
  return { keyFp: P.fp('ondalis-laptop'), type: 'rsa', pubBody: line.split(' ')[1], cert: withCert ? (L.lx.ondalisCert || null) : null };
};
P.journal = (L, h, unit, msg) => { L.lx[h].journal.push({ t: L.now, unit, msg }); if (L.lx[h].journal.length > 200) L.lx[h].journal.shift(); };

/* =====================================================================
   COFFRE-FORT PAM (console « Coffre » et CLI pamctl)
   ===================================================================== */
P.PERMS = [['list', 'Lister'], ['use', 'Utiliser (session)'], ['retrieve', 'Afficher le secret'], ['manage', 'Gérer les comptes'], ['approve', 'Approuver les demandes'], ['audit', 'Consulter l’audit'], ['admin', 'Gérer le coffre']];
P.PERSONAS = { quentin: 'Quentin Lemaire', hugo: 'Hugo Bernard', sofiane: 'Sofiane Benali', karim: 'Karim Belkacem', ondalis: 'Ondalis Support', lea: 'Léa Fontaine' };
function vaultWorld() {
  const plat = (id, name, kind, o) => Object.assign({ id, name, kind, rotate: 90, verify: 30, oneTime: false, exclusive: false, maxMins: 480, record: false, minLen: 20, reconcile: true }, o);
  const acc = (id, safe, platform, address, user, o = {}) => Object.assign({ id, safe, platform, address, user, ver: 1, rotated: -40 * DAY, verified: -2 * DAY, status: 'ok', checkout: null, history: [] }, o);
  return {
    me: 'quentin', seq: 100,
    platforms: {
      'win-domain': plat('win-domain', 'Compte de domaine Windows', 'Windows', { rotate: 60, verify: 7, maxMins: 240, record: true, minLen: 24 }),
      'win-local': plat('win-local', 'Administrateur local Windows (hors LAPS)', 'Windows', { rotate: 30, verify: 7, maxMins: 240, record: true }),
      'linux-ssh': plat('linux-ssh', 'Unix via SSH', 'Unix', { rotate: 30, verify: 7, maxMins: 240, record: true }),
      panos: plat('panos', 'Pare-feu PAN-OS — administrateur local', 'Réseau', { rotate: 90, verify: 30 }),
      mssql: plat('mssql', 'Microsoft SQL Server — connexion SQL', 'Base de données', { rotate: 90, verify: 30 }),
      vcenter: plat('vcenter', 'VMware vCenter SSO', 'Virtualisation', { rotate: 90, verify: 30 }),
    },
    safes: {
      Reseau: { name: 'Reseau', desc: 'Équipements réseau du siège et du stade', approval: false, approvers: [], created: -500 * DAY, members: [
        { who: 'g:Ops-T1', perms: ['list', 'use', 'retrieve'], until: null },
        { who: 'u:ondalis', perms: ['list', 'use', 'retrieve'], until: null, note: 'Contrat d’infogérance 2023' },
        { who: 'u:quentin', perms: ['list', 'use', 'retrieve', 'manage', 'audit', 'admin'], until: null }] },
      'Linux-Prod': { name: 'Linux-Prod', desc: 'Serveurs Linux de production', approval: false, approvers: [], created: -420 * DAY, members: [
        { who: 'g:Ops-T1', perms: ['list', 'use'], until: null },
        { who: 'u:quentin', perms: ['list', 'use', 'retrieve', 'manage', 'audit', 'admin'], until: null }] },
      'Partage-DSI': { name: 'Partage-DSI', desc: 'Import du classeur « mots de passe.xlsx » (2024) — à ventiler', approval: false, approvers: [], created: -730 * DAY, members: [
        { who: 'g:Ops-T2', perms: ['list', 'use', 'retrieve', 'manage'], until: null },
        { who: 'u:quentin', perms: ['list', 'use', 'retrieve', 'manage', 'audit', 'admin'], until: null }] },
      Tier0: { name: 'Tier0', desc: 'Comptes de contrôle de l’annuaire — double contrôle', approval: true, approvers: ['sofiane', 'karim'], created: -300 * DAY, members: [
        { who: 'u:quentin', perms: ['list', 'use', 'retrieve', 'manage', 'audit', 'admin', 'approve'], until: null },
        { who: 'u:sofiane', perms: ['list', 'use', 'retrieve', 'approve'], until: null },
        { who: 'u:karim', perms: ['list', 'approve', 'audit'], until: null }] },
    },
    accounts: {
      'fw01-admin': acc('fw01-admin', 'Reseau', 'panos', 'fw01.aurora.local', 'admin', { ver: 14, rotated: -75 * DAY }),
      'sw-core-admin': acc('sw-core-admin', 'Reseau', 'panos', 'sw-core01.aurora.local', 'admin', { ver: 6, rotated: -60 * DAY }),
      'web01-root': acc('web01-root', 'Linux-Prod', 'linux-ssh', 'web01.aurora.local', 'root', { ver: 31, rotated: -12 * DAY }),
      'bastion-root': acc('bastion-root', 'Linux-Prod', 'linux-ssh', 'bastion.aurora.local', 'root', { ver: 22, rotated: -9 * DAY }),
      'vcsa-sso': acc('vcsa-sso', 'Partage-DSI', 'vcenter', 'vcsa.aurora.local', 'administrator@vsphere.local', { ver: 1, rotated: -412 * DAY, verified: -412 * DAY, status: 'drift' }),
      'nas-admin': acc('nas-admin', 'Partage-DSI', 'linux-ssh', 'nas01.aurora.local', 'admin', { ver: 1, rotated: -690 * DAY, verified: -30 * DAY, status: 'failed' }),
      'ad-svc-backup': acc('ad-svc-backup', 'Tier0', 'win-domain', 'aurora.local', 'AURORA\\svc-backup', { ver: 9, rotated: -50 * DAY }),
    },
    requests: [], sessions: [],
    bg: {
      urgence01: { id: 'urgence01', account: 'urgence01@aurorasport.onmicrosoft.com', kind: 'Entra ID — administrateur général', ver: 3, sealed: true, sealedAt: -40 * DAY, sealedBy: ['karim', 'quentin'], tested: -40 * DAY, opened: null, report: '', where: 'Coffre ignifugé, salle serveurs du siège + double chez le notaire' },
      urgence02: { id: 'urgence02', account: 'urgence02@aurorasport.onmicrosoft.com', kind: 'Entra ID — administrateur général', ver: 3, sealed: true, sealedAt: -40 * DAY, sealedBy: ['karim', 'quentin'], tested: -40 * DAY, opened: null, report: '', where: 'Coffre du PC sécurité du stade' },
      'ad-administrator': { id: 'ad-administrator', account: 'AURORA\\Administrator', kind: 'Active Directory — RID 500', ver: 7, sealed: true, sealedAt: -162 * DAY, sealedBy: ['karim', 'sofiane'], tested: -162 * DAY, opened: null, report: '', where: 'Coffre ignifugé, salle serveurs du siège' },
    },
  };
}
P.vSafe = (L, name) => L.vault.safes[Object.keys(L.vault.safes).find(n => same(n, name))];
P.vAccount = (L, id) => L.vault.accounts[Object.keys(L.vault.accounts).find(n => same(n, id))];
P.vMemberMatch = (L, who, m) => m.who === 'u:' + who || (m.who[0] === 'g' && L.ad.users[who] && P.inGroup(L, 'u:' + who, m.who.slice(2)));
P.vPerms = (L, who, safe) => {
  const s = P.vSafe(L, safe);
  if (!s) return [];
  return uniq(s.members.filter(m => (m.until == null || m.until > L.now) && P.vMemberMatch(L, who, m)).flatMap(m => m.perms));
};
P.vCan = (L, who, safe, perm) => P.vPerms(L, who, safe).includes(perm);
const vfail = msg => { const e = new Error(msg); e.vault = true; throw e; };
P.vfail = vfail;
P.vCreateSafe = (L, by, o) => {
  const name = String(o.name || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,27}$/.test(name)) vfail('Nom de coffre invalide : 3 à 28 caractères, lettres, chiffres, tiret ou souligné.');
  if (P.vSafe(L, name)) vfail(`Le coffre « ${name} » existe déjà.`);
  if (o.approval && !(o.approvers || []).length) vfail('Désigne au moins un approbateur avant d’exiger le double contrôle.');
  L.vault.safes[name] = { name, desc: String(o.desc || ''), approval: !!o.approval, approvers: o.approvers || [], created: L.now, members: [{ who: 'u:' + by, perms: ['list', 'use', 'retrieve', 'manage', 'audit', 'admin'], until: null }] };
  P.log(L, 'vault-safe', { safe: name, by });
  return L.vault.safes[name];
};
P.vSetSafe = (L, by, name, patch) => {
  const s = P.vSafe(L, name);
  if (!s) vfail('Coffre introuvable.');
  if (!P.vCan(L, by, s.name, 'admin')) vfail('Droit « Gérer le coffre » requis.');
  if (patch.approval && !(patch.approvers || s.approvers).length) vfail('Désigne au moins un approbateur avant d’exiger le double contrôle.');
  Object.assign(s, patch);
  P.log(L, 'vault-safe-edit', { safe: s.name, by, approval: s.approval });
  return s;
};
P.vSetMember = (L, by, safe, who, perms, until) => {
  const s = P.vSafe(L, safe);
  if (!s) vfail('Coffre introuvable.');
  if (!P.vCan(L, by, s.name, 'admin')) vfail('Droit « Gérer le coffre » requis.');
  if (!/^[ug]:/.test(who)) vfail('Membre invalide.');
  if (perms.includes('retrieve') && !perms.includes('list')) vfail('« Afficher le secret » nécessite « Lister ».');
  if (perms.includes('use') && !perms.includes('list')) vfail('« Utiliser » nécessite « Lister ».');
  s.members = s.members.filter(m => m.who !== who);
  if (perms.length) s.members.push({ who, perms: uniq(perms), until: until == null ? null : until });
  P.log(L, 'vault-member', { safe: s.name, who, perms: perms.join(','), until, by });
};
P.vPlatform = (L, by, id, patch) => {
  const p = L.vault.platforms[id];
  if (!p) vfail('Plateforme introuvable.');
  if (patch.rotate != null && (!(patch.rotate >= 1) || patch.rotate > 365)) vfail('La période de rotation doit être comprise entre 1 et 365 jours.');
  if (patch.verify != null && (!(patch.verify >= 1) || patch.verify > 365)) vfail('La période de vérification doit être comprise entre 1 et 365 jours.');
  if (patch.maxMins != null && (!(patch.maxMins >= 15) || patch.maxMins > 1440)) vfail('La durée d’emprunt doit être comprise entre 15 et 1440 minutes.');
  if (patch.minLen != null && (!(patch.minLen >= 12) || patch.minLen > 64)) vfail('Longueur minimale entre 12 et 64 caractères.');
  Object.assign(p, patch);
  P.log(L, 'vault-platform', { platform: id, by });
};
P.vOnboard = (L, by, o) => {
  const s = P.vSafe(L, o.safe);
  if (!s) vfail('Coffre introuvable.');
  if (!P.vCan(L, by, s.name, 'manage')) vfail('Droit « Gérer les comptes » requis sur ce coffre.');
  if (!L.vault.platforms[o.platform]) vfail('Plateforme inconnue.');
  if (!/^[a-z0-9.-]+$/i.test(o.address || '')) vfail('Adresse invalide.');
  if (!String(o.user || '').trim()) vfail('Nom d’utilisateur obligatoire.');
  const id = o.id || (String(o.address).split('.')[0] + '-' + String(o.user).replace(/[^a-z0-9]/gi, '')).toLowerCase();
  if (P.vAccount(L, id)) vfail(`Un compte « ${id} » existe déjà.`);
  L.vault.accounts[id] = { id, safe: s.name, platform: o.platform, address: o.address, user: o.user, ver: 1, rotated: L.now, verified: L.now, status: 'ok', checkout: null, history: [], onboarded: L.now };
  P.log(L, 'vault-onboard', { account: id, safe: s.name, by });
  return L.vault.accounts[id];
};
P.vRequest = (L, who, accountId, reason, ticket, mins) => {
  const a = P.vAccount(L, accountId);
  if (!a) vfail('Compte introuvable.');
  if (!P.vCan(L, who, a.safe, 'list')) vfail('Accès refusé au coffre.');
  if (!String(reason || '').trim()) vfail('Motif obligatoire.');
  if (!/^(INC|CHG|RITM)-\d{4,}$/.test(String(ticket || ''))) vfail('Référence de ticket attendue (INC-, CHG- ou RITM- suivi de chiffres).');
  const r = { id: 'REQ-' + (++L.vault.seq), who, account: a.id, reason, ticket, mins: mins || 120, status: 'En attente', created: L.now, approver: null };
  L.vault.requests.push(r);
  P.log(L, 'vault-request', { id: r.id, who, account: a.id });
  return r;
};
P.vDecide = (L, approver, reqId, ok, note) => {
  const r = L.vault.requests.find(x => x.id === reqId);
  if (!r || r.status !== 'En attente') vfail('Demande introuvable ou déjà traitée.');
  const a = P.vAccount(L, r.account), s = P.vSafe(L, a.safe);
  if (approver === r.who) vfail('Double contrôle : le demandeur ne peut pas approuver sa propre demande.');
  if (!P.vCan(L, approver, s.name, 'approve') && !s.approvers.includes(approver)) vfail('Vous n’êtes pas approbateur de ce coffre.');
  r.status = ok ? 'Approuvée' : 'Refusée'; r.approver = approver; r.note = note || ''; r.decided = L.now; r.validUntil = L.now + r.mins;
  P.log(L, ok ? 'vault-approve' : 'vault-deny', { id: r.id, by: approver, who: r.who, account: a.id });
  return r;
};
P.vApproved = (L, who, accountId) => L.vault.requests.find(r => r.who === who && r.account === accountId && r.status === 'Approuvée' && r.validUntil > L.now && !r.used);
P.vCheckout = (L, who, accountId, reason) => {
  const a = P.vAccount(L, accountId);
  if (!a) vfail('Compte introuvable.');
  const s = P.vSafe(L, a.safe), p = L.vault.platforms[a.platform];
  if (!P.vCan(L, who, s.name, 'retrieve')) vfail('Droit « Afficher le secret » requis.');
  if (a.checkout && a.checkout.by !== who && p.exclusive) vfail(`Compte emprunté en exclusivité par ${P.PERSONAS[a.checkout.by] || a.checkout.by} depuis ${P.fr(a.checkout.at)}.`);
  let req = null;
  if (s.approval) { req = P.vApproved(L, who, a.id); if (!req) vfail('Ce coffre exige une demande approuvée (double contrôle).'); req.used = true; }
  a.checkout = { by: who, at: L.now, until: L.now + p.maxMins, reason: reason || (req && req.reason) || '', req: req && req.id };
  P.log(L, 'vault-checkout', { account: a.id, by: who, req: req && req.id, ver: a.ver });
  return a;
};
P.vRotate = (L, accountId, by, why) => {
  const a = P.vAccount(L, accountId);
  if (!a) vfail('Compte introuvable.');
  a.history.unshift({ ver: a.ver, at: a.rotated });
  a.history = a.history.slice(0, 10);
  a.ver += 1; a.rotated = L.now; a.verified = L.now; a.status = 'ok';
  P.log(L, 'vault-rotate', { account: a.id, by, why: why || 'manuel', ver: a.ver });
  return a;
};
P.vCheckin = (L, who, accountId) => {
  const a = P.vAccount(L, accountId);
  if (!a) vfail('Compte introuvable.');
  if (!a.checkout) vfail('Ce compte n’est pas emprunté.');
  if (a.checkout.by !== who && !P.vCan(L, who, a.safe, 'manage')) vfail('Seul l’emprunteur ou un gestionnaire peut restituer.');
  const by = a.checkout.by;
  a.checkout = null;
  P.log(L, 'vault-checkin', { account: a.id, by: who, holder: by });
  if (L.vault.platforms[a.platform].oneTime) P.vRotate(L, a.id, 'système', 'usage unique');
  return a;
};
P.vConnect = (L, who, accountId, target) => {
  const a = P.vAccount(L, accountId);
  if (!a) vfail('Compte introuvable.');
  if (!P.vCan(L, who, a.safe, 'use')) vfail('Droit « Utiliser » requis.');
  const p = L.vault.platforms[a.platform];
  const s = { id: 'SES-' + (++L.vault.seq), who, account: a.id, target: target || a.address, start: L.now, end: null, live: true, recorded: !!p.record, cmds: [] };
  L.vault.sessions.unshift(s);
  P.log(L, 'vault-session', { id: s.id, who, account: a.id });
  return s;
};
P.vTerminate = (L, by, sid) => {
  const s = L.vault.sessions.find(x => x.id === sid);
  if (!s || !s.live) vfail('Session introuvable ou déjà terminée.');
  const a = P.vAccount(L, s.account);
  if (!P.vCan(L, by, a.safe, 'manage') && !P.vCan(L, by, a.safe, 'audit')) vfail('Droit « Gérer les comptes » ou « Consulter l’audit » requis.');
  s.live = false; s.end = L.now; s.terminatedBy = by;
  P.log(L, 'vault-terminate', { id: sid, by, account: a.id });
  return s;
};
/* Bris de glace : ouverture tracée, puis rotation, double rescellement et rapport */
P.bgOpen = (L, by, id, reason) => {
  const b = L.vault.bg[id];
  if (!b) vfail('Enveloppe inconnue.');
  if (!b.sealed) vfail('Enveloppe déjà ouverte.');
  if (!String(reason || '').trim()) vfail('Motif obligatoire.');
  b.sealed = false; b.opened = { by, at: L.now, reason }; b.sealBy = []; b.rotatedAfter = false;
  P.log(L, 'bg-open', { id, by });
};
P.bgRotate = (L, by, id) => {
  const b = L.vault.bg[id];
  if (!b || b.sealed) vfail('Le renouvellement se fait après ouverture de l’enveloppe.');
  b.ver += 1; b.rotatedAfter = true; b.rotatedAt = L.now;
  P.log(L, 'bg-rotate', { id, by, ver: b.ver });
};
P.bgSeal = (L, by, id) => {
  const b = L.vault.bg[id];
  if (!b || b.sealed) vfail('Enveloppe déjà scellée.');
  if (!b.rotatedAfter) vfail('Renouvelle le secret avant de resceller : l’ancien a été vu.');
  if (!['karim', 'quentin', 'sofiane'].includes(by)) vfail('Seuls les dépositaires désignés peuvent sceller.');
  b.sealBy = uniq([...(b.sealBy || []), by]);
  if (b.sealBy.length >= 2) { b.sealed = true; b.sealedAt = L.now; b.sealedBy = b.sealBy.slice(); b.tested = L.now; }
  P.log(L, 'bg-seal', { id, by, done: b.sealed });
};
P.bgReport = (L, by, id, text) => {
  const b = L.vault.bg[id];
  if (!b) vfail('Enveloppe inconnue.');
  if (String(text || '').trim().length < 30) vfail('Le rapport post-incident doit décrire l’usage (30 caractères minimum).');
  b.report = String(text).trim(); b.reportBy = by; b.reportAt = L.now;
  P.log(L, 'bg-report', { id, by });
};

/* =====================================================================
   FABRIQUE DES MISSIONS
   ===================================================================== */
function world() {
  const { ad, gpo } = adWorld();
  const L = {
    v: 1, now: 0, start: 0, seq: 0, ev: [], seen: {}, ui: { route: '', pim: '' }, R: {},
    ad, gpo, laps: { schema: true, self: { [OU.pc]: true }, read: { [OU.pc]: ['AURORA\\LAPS-Postes-Lecture'] }, reset: { [OU.pc]: ['AURORA\\LAPS-Postes-Lecture'] } },
    entra: entraWorld(), vault: vaultWorld(), win: { files: {}, cwd: 'C:\\Users\\adm-ql01' },
  };
  L.lx = linuxWorld();
  P.sdprop(L);
  for (const c of Object.values(L.ad.computers)) P.refreshToken(L, c.name);
  for (const c of Object.values(L.ad.computers)) if (c.ou === OU.pc) { const pol = P.lapsPolicy(L, c); P.lapsRotate(L, c, pol, 'stratégie'); c.laps.updated = L.now - 9 * DAY; c.laps.expires = L.now + 21 * DAY; }
  L.win.files['C:\\PAM\\LISEZMOI.txt'] = 'Dossier des livrables de la revue des comptes à privilèges (décembre 2026).\r\n';
  return L;
}
const SETUP = {
  'pam-1': () => {},
  'pam-2': L => {
    P.removeMember(L, 'Domain Admins', 'u:adm-ff01'); P.removeMember(L, 'Domain Admins', 'u:ondalis-adm');
  },
  'pam-3': L => { L.vault.me = 'quentin'; },
  'pam-4': L => {
    ['u:adm-ff01', 'u:ondalis-adm'].forEach(k => P.removeMember(L, 'Domain Admins', k));
    L.ad.users['adm-ff01'].enabled = false;
  },
  'pam-5': L => {
    L.ad.kds.push({ id: P.guid('kds-root'), created: -43 * DAY, effective: -43 * DAY });
  },
  'pam-6': () => {},
  'pam-7': () => {},
  'pam-8': L => {
    const lx = L.lx;
    /* Ce qui a été construit pendant les missions précédentes */
    P.removeMember(L, 'Domain Admins', 'u:adm-ff01');
    P.removeMember(L, 'Domain Admins', 'u:ondalis-adm');
    P.addMember(L, 'Ops-T1', 'u:ondalis-adm');
    L.ad.kds.push({ id: P.guid('kds-root'), created: -43 * DAY, effective: -43 * DAY });
    L.gpo['LAPS-Serveurs'] = { name: 'LAPS-Serveurs', id: P.guid('gpoLAPS-Serveurs').toUpperCase(), links: [OU.srv], comment: 'Windows LAPS — serveurs membres', created: -6 * DAY, modified: -6 * DAY, values: {
      [LAPSKEY + '\\BackupDirectory']: { type: 'DWord', value: 2 }, [LAPSKEY + '\\PasswordAgeDays']: { type: 'DWord', value: 30 },
      [LAPSKEY + '\\PasswordLength']: { type: 'DWord', value: 20 }, [LAPSKEY + '\\PasswordComplexity']: { type: 'DWord', value: 4 },
      [LAPSKEY + '\\ADPasswordEncryptionEnabled']: { type: 'DWord', value: 1 }, [LAPSKEY + '\\ADPasswordEncryptionPrincipal']: { type: 'String', value: 'AURORA\\LAPS-Serveurs-Lecture' },
      [LAPSKEY + '\\PostAuthenticationActions']: { type: 'DWord', value: 3 }, [LAPSKEY + '\\PostAuthenticationResetDelay']: { type: 'DWord', value: 8 } } };
    L.laps.self[OU.srv] = true; L.laps.read[OU.srv] = ['AURORA\\LAPS-Serveurs-Lecture']; L.laps.reset[OU.srv] = ['AURORA\\LAPS-Serveurs-Lecture'];
    for (const n of ['SRV-VENTE01', 'SRV-BILLET01', 'SRV-SQL01', 'SRV-FICHIERS01', 'SRV-NPS01']) {
      const c = L.ad.computers[n]; P.lapsRotate(L, c, P.lapsPolicy(L, c), 'stratégie'); c.laps.updated = L.now - 5 * DAY; c.laps.expires = L.now + 25 * DAY;
    }
    const billet = L.ad.computers['SRV-BILLET01'];
    billet.laps.authAt = L.now - 47; billet.laps.authBy = 'ondalis-adm (RDP depuis bastion)';
    /* AC SSH déjà en place sur web01 et bastion */
    const caFp = P.fp('aurora-user-ca');
    const caPub = P.keyLine('ed25519', 'aurora-user-ca', 'Aurora user CA 2026');
    lx.bastion.dirs.push('/etc/ssh/ca', '/var/lib/ssh-ca', '/var/lib/ssh-ca/issued');
    lx.bastion.files['/etc/ssh/ca/user_ca'] = F('-----BEGIN OPENSSH PRIVATE KEY-----\n' + P.b64('ca-priv', 64) + '\n-----END OPENSSH PRIVATE KEY-----\n', { mode: '0600', meta: { kind: 'priv', type: 'ed25519', fp: caFp, comment: 'Aurora user CA 2026' } });
    lx.bastion.files['/etc/ssh/ca/user_ca.pub'] = F(caPub + '\n', { meta: { kind: 'pub', type: 'ed25519', fp: caFp, comment: 'Aurora user CA 2026' } });
    const oCert = { kind: 'cert', type: 'user', keyId: 'ondalis-astreinte', serial: 2002, principals: ['web-ops'], from: L.now - 5 * DAY, to: L.now + 25 * DAY, caFp, keyFp: P.fp('ondalis-laptop'), ext: ['permit-pty', 'permit-port-forwarding', 'permit-agent-forwarding'], keyType: 'rsa' };
    lx.ondalisCert = oCert;
    lx.bastion.files['/var/lib/ssh-ca/issued/2002-ondalis-astreinte-cert.pub'] = F('ssh-rsa-cert-v01@openssh.com AAAAHHNzaC1yc2EtY2VydC12MDFAb3BlbnNzaC5jb20' + P.b64('oc', 60) + ' ondalis@PC-ONDALIS-2023\n', { meta: oCert });
    lx.bastion.files['/home/quentin/.ssh/id_ed25519-cert.pub'] = F('ssh-ed25519-cert-v01@openssh.com AAAAIHNzaC1lZDI1NTE5LWNlcnQtdjAxQG9wZW5zc2guY29t' + P.b64('qc', 60) + ' quentin@bastion\n', { owner: 'quentin', group: 'quentin', meta: { kind: 'cert', type: 'user', keyId: 'quentin-web-ops', serial: 2010, principals: ['web-ops'], from: L.now - HOUR, to: L.now + 7 * HOUR, caFp, keyFp: P.fp('quentin-bastion'), ext: ['permit-pty'] } });
    lx.serial = 2010;
    lx.web01.files['/etc/ssh/user_ca.pub'] = F(caPub + '\n', { meta: { kind: 'pub', type: 'ed25519', fp: caFp, comment: 'Aurora user CA 2026' } });
    lx.web01.files['/etc/ssh/sshd_config.d/50-aurora-ca.conf'] = F('TrustedUserCAKeys /etc/ssh/user_ca.pub\nAuthorizedPrincipalsFile /etc/ssh/auth_principals/%u\n');
    lx.web01.dirs.push('/etc/ssh/auth_principals');
    lx.web01.files['/etc/ssh/auth_principals/quentin'] = F('web-ops\n');
    lx.web01.files['/etc/ssh/auth_principals/ondalis'] = F('web-ops\n');
    delete lx.web01.files['/home/ondalis/.ssh/authorized_keys'];
    delete lx.web01.files['/etc/sudoers.d/90-dev'];
    lx.web01.files['/etc/sudoers.d/10-web-ops'] = F('Defaults log_output\nCmnd_Alias WEB_SVC = /usr/bin/systemctl reload nginx, /usr/bin/systemctl status nginx, /usr/sbin/nginx -t\n%web-ops ALL=(root) WEB_SVC, sudoedit /etc/nginx/sites-available/*\n', { mode: '0440' });
    lx.web01.groups['web-ops'].push('ondalis');
    P.sshdReload(L, 'web01');
    L.now -= 31;
    P.journal(L, 'web01', 'ssh', `Accepted publickey for ondalis from 10.20.0.5 port 50412 ssh2: RSA-CERT ${P.fp('ondalis-laptop')} ID ondalis-astreinte (serial 2002) CA ED25519 ${caFp}`);
    P.journal(L, 'web01', 'sudo', 'ondalis : TTY=pts/1 ; PWD=/home/ondalis ; USER=root ; COMMAND=/usr/bin/systemctl status nginx');
    L.now += 31;
    /* Entra : Ondalis éligible, demande d'activation en attente */
    L.entra.assign = L.entra.assign.filter(a => !(a.roleId === P.GA && [P.ID.q, P.ID.s, P.ID.k, P.ID.o].includes(a.principalId)));
    [P.ID.q, P.ID.s, P.ID.o].forEach(id => L.entra.assign.push({ id: P.aid('el' + id), principalId: id, roleId: P.GA, kind: 'eligible', start: -6 * DAY, end: 174 * DAY, via: 'pim', justification: 'Revue PAM décembre 2026' }));
    Object.assign(L.entra.settings[P.GA], { maxDur: 'PT4H', ticket: true, approval: true, approvers: [P.ID.k, P.ID.s] });
    L.entra.requests.push({ id: P.guid('req-ondalis'), principalId: P.ID.o, roleId: P.GA, action: 'selfActivate', mins: 240, justification: 'Intervention urgente billetterie', ticket: 'INC-48213', created: L.now - 12, status: 'PendingApproval', approver: null, reviewNote: '' });
    L.entra.me = P.ID.k;
    /* Coffre : session d'Ondalis en cours sur fw01, enveloppe urgence02 ouverte par Karim */
    L.vault.sessions.unshift({ id: 'SES-' + (++L.vault.seq), who: 'ondalis', account: 'fw01-admin', target: 'fw01.aurora.local', start: L.now - 26, end: null, live: true, recorded: true, cmds: [
      { t: L.now - 25, c: 'show system info' }, { t: L.now - 22, c: 'show config running | match nat' }, { t: L.now - 19, c: 'configure' },
      { t: L.now - 17, c: 'set rulebase security rules allow-ext-rdp from untrust to dmz destination any application ms-rdp action allow' },
      { t: L.now - 15, c: 'commit' }] });
    L.vault.accounts['fw01-admin'].checkout = { by: 'ondalis', at: L.now - 27, until: L.now + 453, reason: 'Contrôle NAT billetterie' };
    L.vault.platforms.panos.record = true;
    Object.assign(L.vault.bg.urgence02, { sealed: false, opened: { by: 'karim', at: L.now - 70, reason: 'Panne du service MFA : impossible d’activer un rôle via PIM' }, sealBy: [], rotatedAfter: false });
    L.vault.me = 'quentin';
  },
};
P.SETUP = SETUP;
P.create = lab => {
  const L = world();
  L.lab = lab.id;
  (SETUP[lab.id] || (() => {}))(L);
  P.sdprop(L);
  L.ev = []; L.seen = {}; L.R = {};
  L.ui = { route: '', pim: '' };
  L.init = { bg: clone(L.vault.bg), laps: Object.fromEntries(Object.values(L.ad.computers).map(c => [c.name, c.laps ? c.laps.ver : 0])), vver: Object.fromEntries(Object.values(L.vault.accounts).map(a => [a.id, a.ver])), t: L.now };
  return L;
};
P.snapshot = L => JSON.stringify(Object.assign({}, L, { R: {} }));
P.restore = (lab, snap) => {
  try {
    const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap);
    if (!L || !L.ad || !L.lx) return P.create(lab);
    L.R = {};
    return L;
  } catch (e) { return P.create(lab); }
};
})(typeof window !== 'undefined' ? window : globalThis);
