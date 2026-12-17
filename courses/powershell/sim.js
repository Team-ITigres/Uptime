/* Uptime · PowerShell — modèle métier pur (sans DOM) : monde hybride d'Aurora.
   Namespace unique : G.PW.
   Modélise : serveurs Windows & Linux d'Aurora, systèmes de fichiers par machine, services, processus,
   journaux d'événements Windows, annuaire Active Directory (aurora.local), locataire Microsoft Entra ID / Graph
   (aurora-sport.fr), coffres SecretManagement, certificats CodeSigning, configurations JEA (.pssc/.psrc),
   tâches planifiées Windows, journal d'audit et sérialisation complète (snapshot / restore). */
(function (G) {
'use strict';
const PW = G.PW = G.PW || {};

// ===================================================================== utilitaires déterministes
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const T0 = Date.UTC(2026, 11, 15, 8, 30, 0); // Mardi 15 décembre 2026, 09:30 CET

function hash(s) {
  let h = 2166136261 >>> 0;
  s = String(s == null ? '' : s);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function gid(seed) {
  let h = hash(seed) || 1, o = '';
  for (let i = 0; i < 32; i++) {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    o += (h & 15).toString(16);
  }
  return `${o.slice(0, 8)}-${o.slice(8, 12)}-4${o.slice(13, 16)}-${'89ab'[hash(seed + '!') & 3]}${o.slice(17, 20)}-${o.slice(20, 32)}`;
}

function sidOf(rid) {
  return `S-1-5-21-2849104721-1938475610-3746192830-${rid}`;
}

function thumbOf(seed) {
  let h = hash('thumb:' + seed) || 17, o = '';
  for (let i = 0; i < 40; i++) {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    o += (h & 15).toString(16).toUpperCase();
  }
  return o;
}

function norm(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
function fmtFr(ms) {
  if (!ms) return '—';
  const d = new Date(ms + 3600000); // CET (hiver)
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function fmtIso(ms) {
  return new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
}

PW.util = { MIN, H, D, T0, hash, gid, sidOf, thumbOf, norm, slug, clone, pad, fmtFr, fmtIso };

// ===================================================================== constantes domaine Aurora
PW.DOMAIN_DNS = 'aurora.local';
PW.DOMAIN_NETBIOS = 'AURORA';
PW.DOMAIN_DN = 'DC=aurora,DC=local';
PW.UPN_SUFFIX = 'aurora-sport.fr';
PW.TENANT_ID = '9a4f7c12-58b1-4e23-91a4-7b2c8e90f4d1';
PW.TENANT_INIT = 'aurorasport.onmicrosoft.com';
PW.SKU_E3 = '05e9a617-0261-4cee-bb44-138d3ef5d965';
PW.SKU_P1 = '078d2b04-f1bd-4111-bbd4-b4b1b354cef4';
PW.SKU_F3 = '66b55226-6b4f-492c-910c-a3b7a3c9d993';

// ===================================================================== chemins Windows & Unix multi-hôtes
function isWinHost(L, host) {
  const h = L && L.hosts && L.hosts[host];
  return h ? h.os.platform === 'Win32NT' : !/^(web01|mon01|bastion)$/i.test(host);
}

function normPath(L, host, p, cwd) {
  const win = isWinHost(L, host);
  let s = String(p == null ? '' : p).trim();
  if (!win) {
    if (!s || s === '.') s = cwd || '/home/quentin';
    if (s === '~' || s.startsWith('~/')) s = '/home/quentin' + s.slice(1);
    s = s.replace(/\\/g, '/');
    if (!s.startsWith('/')) s = (cwd || '/home/quentin').replace(/\/$/, '') + '/' + s;
    const parts = [];
    for (const seg of s.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return '/' + parts.join('/');
  }
  const home = (L && L.hosts && L.hosts[host] && L.hosts[host].home) || 'C:\\Users\\adm-ql01';
  const base = cwd || home;
  if (!s || s === '.') return base;
  if (s === '~' || s.startsWith('~/') || s.startsWith('~\\')) s = home + s.slice(1);
  s = s.replace(/\//g, '\\');
  let drive = 'C:';
  let rest = s;
  if (/^[A-Za-z]:/.test(s)) {
    drive = s.slice(0, 2).toUpperCase();
    rest = s.slice(2);
    if (!rest.startsWith('\\')) {
      const bRest = /^[A-Za-z]:/i.test(base) && base.slice(0, 2).toUpperCase() === drive ? base.slice(2) : '\\';
      rest = bRest.replace(/\\$/, '') + '\\' + rest;
    }
  } else if (s.startsWith('\\\\')) {
    // UNC path \\SRV-FILE01\IT\... -> mappé proprement
    const clean = s.replace(/^\\\\+/, '').split('\\').filter(Boolean);
    return '\\\\' + clean.join('\\');
  } else if (s.startsWith('\\')) {
    drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
  } else {
    drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
    const bRest = base.slice(2) || '\\';
    rest = bRest.replace(/\\$/, '') + '\\' + rest;
  }
  const parts = [];
  for (const seg of rest.split('\\')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return drive + '\\' + parts.join('\\');
}

function fsKey(L, host, fullPath) {
  return isWinHost(L, host) ? fullPath.toLowerCase() : fullPath;
}

function parentPath(L, host, fullPath) {
  const win = isWinHost(L, host);
  if (!win) {
    if (fullPath === '/') return null;
    const i = fullPath.lastIndexOf('/');
    return i <= 0 ? '/' : fullPath.slice(0, i);
  }
  if (/^[A-Za-z]:\\$/i.test(fullPath)) return null;
  const i = fullPath.lastIndexOf('\\');
  if (i <= 2) return fullPath.slice(0, 2) + '\\';
  return fullPath.slice(0, i);
}

function baseName(fullPath) {
  const s = String(fullPath).replace(/[\\/]+$/, '');
  const m = /([^\\/]+)$/.exec(s);
  return m ? m[1] : s;
}

function fsNode(L, host, p, cwd) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  // Partage UNC \\SRV-FILE01\IT\... redirigé vers SRV-FILE01 C:\Shares\IT\...
  if (fp.startsWith('\\\\')) {
    const segs = fp.slice(2).split('\\');
    const srv = Object.keys(L.hosts).find(k => k.toLowerCase() === (segs[0] || '').toLowerCase());
    if (srv && (segs[1] || '').toLowerCase() === 'it') {
      const sub = segs.slice(2).join('\\');
      return fsNode(L, srv, 'C:\\Shares\\IT' + (sub ? '\\' + sub : ''), 'C:\\');
    }
    return null;
  }
  return h.fs[fsKey(L, host, fp)] || null;
}

function fsMkdir(L, host, p, cwd) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  if (fp.startsWith('\\\\')) {
    const segs = fp.slice(2).split('\\');
    const srv = Object.keys(L.hosts).find(k => k.toLowerCase() === (segs[0] || '').toLowerCase());
    if (srv && (segs[1] || '').toLowerCase() === 'it') {
      return fsMkdir(L, srv, 'C:\\Shares\\IT' + (segs.length > 2 ? '\\' + segs.slice(2).join('\\') : ''), 'C:\\');
    }
    return null;
  }
  const par = parentPath(L, host, fp);
  if (par && !fsNode(L, host, par)) fsMkdir(L, host, par);
  const k = fsKey(L, host, fp);
  if (!h.fs[k]) h.fs[k] = { t: 'd', path: fp, mtime: L.now };
  return h.fs[k];
}

function fsWrite(L, host, p, content, cwd, meta) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  if (fp.startsWith('\\\\')) {
    const segs = fp.slice(2).split('\\');
    const srv = Object.keys(L.hosts).find(k => k.toLowerCase() === (segs[0] || '').toLowerCase());
    if (srv && (segs[1] || '').toLowerCase() === 'it') {
      return fsWrite(L, srv, 'C:\\Shares\\IT\\' + segs.slice(2).join('\\'), content, 'C:\\', meta);
    }
    return null;
  }
  const par = parentPath(L, host, fp);
  if (par) fsMkdir(L, host, par);
  const k = fsKey(L, host, fp);
  const text = String(content == null ? '' : content);
  h.fs[k] = Object.assign({ t: 'f', path: fp, c: text, size: text.length, mtime: L.now }, meta || {});
  return h.fs[k];
}

function fsRead(L, host, p, cwd) {
  const n = fsNode(L, host, p, cwd);
  return n && n.t === 'f' ? n.c : null;
}

function fsDelete(L, host, p, cwd, recurse) {
  const h = L.hosts[host];
  if (!h) return false;
  const fp = normPath(L, host, p, cwd);
  const k = fsKey(L, host, fp);
  const n = h.fs[k];
  if (!n) return false;
  if (n.t === 'd') {
    const sep = isWinHost(L, host) ? '\\' : '/';
    const pref = k.endsWith(sep) ? k : k + sep;
    const kids = Object.keys(h.fs).filter(x => x.startsWith(pref));
    if (kids.length && !recurse) return false;
    kids.forEach(x => delete h.fs[x]);
  }
  delete h.fs[k];
  return true;
}

function fsList(L, host, p, cwd, recurse) {
  const h = L.hosts[host];
  if (!h) return [];
  const fp = normPath(L, host, p, cwd);
  if (fp.startsWith('\\\\')) {
    const segs = fp.slice(2).split('\\');
    const srv = Object.keys(L.hosts).find(k => k.toLowerCase() === (segs[0] || '').toLowerCase());
    if (srv && (segs[1] || '').toLowerCase() === 'it') {
      const sub = segs.slice(2).join('\\');
      return fsList(L, srv, 'C:\\Shares\\IT' + (sub ? '\\' + sub : ''), 'C:\\', recurse);
    }
    return [];
  }
  const k = fsKey(L, host, fp);
  const n = h.fs[k];
  if (!n) return [];
  if (n.t === 'f') return [n];
  const sep = isWinHost(L, host) ? '\\' : '/';
  const pref = k.endsWith(sep) ? k : k + sep;
  const out = [];
  for (const [key, node] of Object.entries(h.fs)) {
    if (!key.startsWith(pref) || key === k) continue;
    const rel = key.slice(pref.length);
    if (!recurse && rel.includes(sep)) continue;
    out.push(node);
  }
  return out.sort((a, b) => (a.t === b.t ? a.path.localeCompare(b.path) : a.t === 'd' ? -1 : 1));
}

PW.fs = { isWinHost, normPath, fsKey, parentPath, baseName, fsNode, fsMkdir, fsWrite, fsRead, fsDelete, fsList };

// ===================================================================== signature Authenticode simulée
function signBlock(cert, body) {
  const clean = stripSignature(body);
  const sigHash = thumbOf(cert.thumbprint + ':' + clean.trim());
  const b64 = BufferLikeB64(`${cert.thumbprint}:${sigHash}:AURORA-CODESIGN-2026`);
  return clean.replace(/\s*$/, '') + `\n\n# SIG # Begin signature block\n# MIIFhwYJKoZIhvcNAQcCoIIFeDCCBXQCAQExDzANBglghkgBZQMEAgEFADB5Bgor\n# CERT:${cert.thumbprint}\n# HASH:${sigHash}\n# ${b64}\n# SIG # End signature block\n`;
}

function BufferLikeB64(str) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '', i = 0;
  while (i < str.length) {
    const a = str.charCodeAt(i++) || 0, b = str.charCodeAt(i++) || 0, c = str.charCodeAt(i++) || 0;
    const n = (a << 16) | (b << 8) | c;
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + chars[(n >> 6) & 63] + chars[n & 63];
  }
  return out;
}

function stripSignature(text) {
  return String(text || '').replace(/\r?\n?# SIG # Begin signature block[\s\S]*?# SIG # End signature block\s*$/m, '');
}

function verifySignature(L, text) {
  const s = String(text || '');
  const m = /# SIG # Begin signature block[\s\S]*?# CERT:([0-9A-F]{40})\r?\n# HASH:([0-9A-F]{40})[\s\S]*?# SIG # End signature block\s*$/m.exec(s);
  if (!m) return { status: 'NotSigned', signer: null, message: 'The file is not digitally signed.' };
  const thumb = m[1], savedHash = m[2];
  const cert = (L.certs || []).find(c => c.thumbprint === thumb);
  if (!cert) return { status: 'UnknownError', signer: null, message: 'A certificate chain could not be built to a trusted root authority.' };
  if (!cert.eku || !cert.eku.includes('CodeSigning')) return { status: 'Incompatible', signer: cert, message: 'The certificate is not valid for the requested usage.' };
  if (cert.notAfter < L.now) return { status: 'UnknownError', signer: cert, message: 'A required certificate is not within its validity period.' };
  const clean = stripSignature(s);
  const actual = thumbOf(cert.thumbprint + ':' + clean.trim());
  if (actual !== savedHash) return { status: 'HashMismatch', signer: cert, message: 'The contents of file might have been changed by an unauthorized user or process, because the hash of the file does not match the hash stored in the digital signature.' };
  if (!cert.trustedPublisher) return { status: 'UnknownError', signer: cert, message: 'The signer certificate is not in TrustedPublisher.' };
  return { status: 'Valid', signer: cert, message: 'Signature verified.' };
}

PW.sig = { signBlock, stripSignature, verifySignature };

// ===================================================================== journal d'événements et aides de requêtes
function ev(L, kind, data) {
  L.ev = L.ev || [];
  L.ev.push(Object.assign({ k: kind, t: L.now }, data || {}));
  if (L.ev.length > 600) L.ev.splice(0, L.ev.length - 600);
}

function hasEv(L, kind, pred) {
  return (L.ev || []).some(e => e.k === kind && (!pred || pred(e)));
}

PW.ev = ev;
PW.hasEv = hasEv;

// ===================================================================== requêtes Active Directory & Entra ID
const Q = {
  adUser(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase();
    return L.ad.users.find(u =>
      u.sam.toLowerCase() === s ||
      u.dn.toLowerCase() === s ||
      u.sid.toLowerCase() === s ||
      u.guid.toLowerCase() === s ||
      (u.upn && u.upn.toLowerCase() === s) ||
      u.name.toLowerCase() === s
    ) || null;
  },
  adGroup(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase();
    return L.ad.groups.find(g =>
      g.sam.toLowerCase() === s ||
      g.dn.toLowerCase() === s ||
      g.sid.toLowerCase() === s ||
      g.guid.toLowerCase() === s ||
      g.name.toLowerCase() === s
    ) || null;
  },
  adComputer(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase().replace(/\$$/, '');
    return L.ad.computers.find(c =>
      c.name.toLowerCase() === s ||
      c.sam.toLowerCase().replace(/\$$/, '') === s ||
      c.dn.toLowerCase() === s ||
      c.sid.toLowerCase() === s ||
      c.guid.toLowerCase() === s
    ) || null;
  },
  adOU(L, dn) {
    if (!dn) return null;
    const s = String(dn).trim().toLowerCase();
    return L.ad.ous.find(o => o.dn.toLowerCase() === s || o.name.toLowerCase() === s) || null;
  },
  adObjectByDn(L, dn) {
    if (!dn) return null;
    const s = String(dn).trim().toLowerCase();
    return L.ad.users.find(x => x.dn.toLowerCase() === s) ||
           L.ad.groups.find(x => x.dn.toLowerCase() === s) ||
           L.ad.computers.find(x => x.dn.toLowerCase() === s) ||
           L.ad.ous.find(x => x.dn.toLowerCase() === s) || null;
  },
  mgUser(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase();
    return L.entra.users.find(u => !u.deleted && (u.id.toLowerCase() === s || u.upn.toLowerCase() === s || (u.mail && u.mail.toLowerCase() === s))) || null;
  },
  mgGroup(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase();
    return L.entra.groups.find(g => !g.deleted && (g.id.toLowerCase() === s || g.displayName.toLowerCase() === s || (g.mailNickname && g.mailNickname.toLowerCase() === s))) || null;
  },
  mgObject(L, id) {
    if (!id) return null;
    const s = String(id).trim().toLowerCase();
    return L.entra.users.find(u => !u.deleted && u.id.toLowerCase() === s) ||
           L.entra.groups.find(g => !g.deleted && g.id.toLowerCase() === s) ||
           L.entra.devices.find(d => d.id.toLowerCase() === s) || null;
  }
};
PW.q = Q;

// Synchronisation d'un compte AD vers Entra (si dans une OU synchronisée)
function syncAdToEntra(L) {
  for (const u of L.ad.users) {
    if (/OU=Comptes-Service|OU=Tier0|CN=Users/i.test(u.dn) && !/^adm-|^svc-sync/i.test(u.sam)) continue;
    let eu = L.entra.users.find(x => x.onPremSam === u.sam);
    if (!eu && u.sync !== false) {
      eu = {
        id: gid('mg-u-' + u.sam),
        displayName: u.displayName || u.name,
        givenName: u.givenName,
        surname: u.surname,
        upn: u.upn,
        mail: u.mail || u.upn,
        mailNickname: u.sam,
        jobTitle: u.title || '',
        department: u.department || '',
        office: u.office || 'Paris',
        city: u.city || 'Paris',
        country: 'France',
        usageLocation: u.usageLocation || 'FR',
        enabled: u.enabled,
        userType: 'Member',
        onPremSync: true,
        onPremSam: u.sam,
        onPremDn: u.dn,
        created: u.created || (T0 - 400 * D),
        lastSignIn: u.lastLogon || (T0 - 2 * D),
        licenses: u.licenses ? u.licenses.slice() : ['SPE_E3'],
      };
      L.entra.users.push(eu);
    } else if (eu) {
      eu.displayName = u.displayName || u.name;
      eu.department = u.department || eu.department;
      eu.jobTitle = u.title || eu.jobTitle;
      eu.office = u.office || eu.office;
      eu.city = u.city || eu.city;
      eu.enabled = u.enabled;
      eu.onPremDn = u.dn;
    }
  }
  L.entra.lastSync = L.now;
}
PW.syncAdToEntra = syncAdToEntra;

// Évaluateur de règle dynamique Entra simple (ex: user.department -eq "Logistique")
function evalDynamicGroups(L) {
  for (const g of L.entra.groups) {
    if (g.deleted || !g.groupTypes.includes('DynamicMembership') || !g.membershipRule || g.processingState !== 'On') continue;
    const rule = g.membershipRule.trim();
    const members = [];
    for (const u of L.entra.users) {
      if (u.deleted) continue;
      if (matchDynRule(rule, u)) members.push(u.id);
    }
    g.members = members;
  }
}

function matchDynRule(rule, u) {
  // Supporte (user.prop -op "val") combinés par -and / -or
  const clean = rule.replace(/^\(|\)$/g, '').trim();
  if (/\s+-or\s+/i.test(clean)) {
    return clean.split(/\s+-or\s+/i).some(part => matchDynRule(part, u));
  }
  if (/\s+-and\s+/i.test(clean)) {
    return clean.split(/\s+-and\s+/i).every(part => matchDynRule(part, u));
  }
  const m = /^user\.(\w+)\s+-(eq|ne|startsWith|contains|match|in)\s+(.+)$/i.exec(clean);
  if (!m) return false;
  const propMap = {
    department: u.department, jobtitle: u.jobTitle, city: u.city, country: u.country,
    accountenabled: u.enabled, usertype: u.userType, usagelocation: u.usageLocation,
    companyname: 'Aurora', userprincipalname: u.upn, mail: u.mail, displayname: u.displayName,
    officelocation: u.office
  };
  const actual = propMap[m[1].toLowerCase()];
  const op = m[2].toLowerCase();
  let raw = m[3].trim();
  if (op === 'in') {
    const arr = raw.replace(/^\[|\]$/g, '').split(',').map(x => x.trim().replace(/^["']|["']$/g, '').toLowerCase());
    return arr.includes(String(actual ?? '').toLowerCase());
  }
  let target = raw.replace(/^["']|["']$/g, '');
  if (/^(true|\$true)$/i.test(target)) return op === 'eq' ? actual === true : actual !== true;
  if (/^(false|\$false)$/i.test(target)) return op === 'eq' ? actual === false : actual !== false;
  if (/^null|\$null$/i.test(target)) return op === 'eq' ? !actual : !!actual;
  const aStr = String(actual ?? '').toLowerCase();
  const tStr = target.toLowerCase();
  if (op === 'eq') return aStr === tStr;
  if (op === 'ne') return aStr !== tStr;
  if (op === 'startswith') return aStr.startsWith(tStr);
  if (op === 'contains') return aStr.includes(tStr);
  if (op === 'match') {
    try { return new RegExp(target, 'i').test(String(actual ?? '')); } catch (e) { return false; }
  }
  return false;
}
PW.evalDynamicGroups = evalDynamicGroups;

// ===================================================================== construction de l'état initial Aurora
function buildBase() {
  const L = {
    now: T0,
    t0: T0,
    me: 'adm-ql01',
    hosts: {},
    ad: {
      domain: {
        Name: 'aurora',
        DNSRoot: 'aurora.local',
        NetBIOSName: 'AURORA',
        DistinguishedName: 'DC=aurora,DC=local',
        DomainMode: 'Windows2016Domain',
        DomainSID: 'S-1-5-21-2849104721-1938475610-3746192830',
        Forest: 'aurora.local',
        ParentDomain: null,
        ChildDomains: [],
        PDCEmulator: 'SRV-AD01.aurora.local',
        RIDMaster: 'SRV-AD01.aurora.local',
        InfrastructureMaster: 'SRV-AD01.aurora.local',
        ReplicaDirectoryServers: ['SRV-AD01.aurora.local'],
        ObjectClass: 'domainDNS',
        UsersContainer: 'CN=Users,DC=aurora,DC=local',
        ComputersContainer: 'CN=Computers,DC=aurora,DC=local',
        DomainControllersContainer: 'OU=Domain Controllers,DC=aurora,DC=local',
      },
      ous: [],
      users: [],
      groups: [],
      computers: [],
      nextRid: 2400,
    },
    entra: {
      tenantId: PW.TENANT_ID,
      displayName: 'Aurora Sport',
      defaultDomain: PW.UPN_SUFFIX,
      initialDomain: PW.TENANT_INIT,
      lastSync: T0 - 18 * MIN,
      skus: [
        { skuId: PW.SKU_E3, skuPartNumber: 'SPE_E3', friendly: 'Microsoft 365 E3', total: 320 },
        { skuId: PW.SKU_F3, skuPartNumber: 'SPE_F1', friendly: 'Microsoft 365 F3', total: 110 },
        { skuId: PW.SKU_P1, skuPartNumber: 'AAD_PREMIUM', friendly: 'Microsoft Entra ID P1', total: 420 },
      ],
      users: [],
      groups: [],
      devices: [],
      apps: [],
      signIns: [],
    },
    graph: {
      connected: false,
      account: null,
      scopes: [],
      authType: 'Delegated',
      clientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e',
      appName: 'Microsoft Graph Command Line Tools',
    },
    vaults: [],
    certs: [],
    ev: [],
    seen: {},
    ui: {},
    R: {},
  };

  // ---------------- Certificats CodeSigning disponibles sur ADM-QL01
  const csCert = {
    thumbprint: thumbOf('Aurora-CodeSigning-2026'),
    subject: 'CN=Aurora IT Code Signing, OU=Infra, O=Aurora Sport, C=FR',
    issuer: 'CN=Aurora Issuing CA 01, O=Aurora Sport, C=FR',
    notBefore: T0 - 90 * D,
    notAfter: T0 + 275 * D,
    eku: ['CodeSigning'],
    hasPrivateKey: true,
    store: 'CurrentUser\\My',
    trustedPublisher: true,
  };
  const expCert = {
    thumbprint: thumbOf('Aurora-OldCodeSign-2024'),
    subject: 'CN=Aurora Legacy Scripting, O=Aurora Sport, C=FR',
    issuer: 'CN=Aurora Root CA, O=Aurora Sport, C=FR',
    notBefore: T0 - 750 * D,
    notAfter: T0 - 20 * D,
    eku: ['CodeSigning'],
    hasPrivateKey: true,
    store: 'CurrentUser\\My',
    trustedPublisher: true,
  };
  const tlsCert = {
    thumbprint: thumbOf('adm-ql01-winrm-tls'),
    subject: 'CN=adm-ql01.aurora.local',
    issuer: 'CN=Aurora Issuing CA 01, O=Aurora Sport, C=FR',
    notBefore: T0 - 40 * D,
    notAfter: T0 + 325 * D,
    eku: ['ServerAuthentication'],
    hasPrivateKey: true,
    store: 'LocalMachine\\My',
    trustedPublisher: false,
  };
  L.certs.push(csCert, expCert, tlsCert);

  // ---------------- Coffres SecretManagement initiaux
  L.vaults.push({
    name: 'OldKeePassNote',
    moduleName: 'Microsoft.PowerShell.SecretStore',
    isDefault: false,
    unlocked: true,
    auth: 'Password',
    interaction: 'Prompt',
    secrets: {
      'LegacyFtpUser': { type: 'String', value: 'ftp-ondalis', created: T0 - 120 * D }
    }
  });

  // ---------------- Serveurs & postes d'Aurora
  const mkHost = (name, cfg) => {
    const win = cfg.platform !== 'Unix';
    const h = {
      name,
      fqdn: cfg.fqdn || `${name.toLowerCase()}.aurora.local`,
      ip: cfg.ip,
      role: cfg.role,
      home: win ? 'C:\\Users\\adm-ql01' : '/home/quentin',
      executionPolicy: Object.assign({
        MachinePolicy: 'Undefined',
        UserPolicy: 'Undefined',
        Process: 'Undefined',
        CurrentUser: 'Undefined',
        LocalMachine: win ? 'RemoteSigned' : 'Unrestricted',
      }, cfg.ep || {}),
      os: {
        caption: cfg.os,
        version: cfg.ver || (win ? '10.0.26100' : '6.12.18'),
        build: cfg.build || 26100,
        platform: win ? 'Win32NT' : 'Unix',
        psVersion: '7.5.4',
        lastBoot: T0 - (cfg.uptimeDays || 18) * D,
        cpuPct: cfg.cpuPct || 14,
        ramTotalGB: cfg.ramGB || 16,
        ramFreeGB: cfg.ramFreeGB || 9.4,
        diskTotalGB: cfg.diskGB || 120,
        diskFreeGB: cfg.diskFreeGB || 68.2,
      },
      remoting: Object.assign({
        winrm: win,
        ssh: !win,
        winrmPort: 5985,
        httpsPort: 5986,
        trustedHosts: '',
        endpoints: win ? {
          'Microsoft.PowerShell': { name: 'Microsoft.PowerShell', psVersion: '7.5', permission: 'BUILTIN\\Administrators', enabled: true, sessionType: 'Default', runAsVirtualAccount: false, transcripts: null, roleDefinitions: null },
        } : {},
      }, cfg.remoting || {}),
      services: (cfg.services || []).map(s => ({
        Name: s[0], DisplayName: s[1], Status: s[2], StartType: s[3], DependentServices: s[4] || []
      })),
      processes: (cfg.processes || []).map((p, idx) => ({
        Id: p[0] || (1100 + idx * 137), ProcessName: p[1], CPU: p[2], WS: p[3] * 1024 * 1024, Path: p[4] || (win ? `C:\\Windows\\System32\\${p[1]}.exe` : `/usr/sbin/${p[1]}`), StartTime: T0 - (12 - (idx % 9)) * H
      })),
      eventLogs: (cfg.events || []).map((e, idx) => ({
        Id: e.id, LogName: e.log || 'System', ProviderName: e.src, LevelDisplayName: e.lvl || 'Information', Level: e.lvl === 'Error' ? 2 : e.lvl === 'Warning' ? 3 : 4,
        TimeCreated: e.t || (T0 - (idx + 1) * 23 * MIN), Message: e.msg, MachineName: `${name}.aurora.local`
      })),
      tasks: (cfg.tasks || []).map(t => Object.assign({
        TaskPath: '\\Aurora\\', State: 'Ready', LastRunTime: T0 - 10 * H, LastTaskResult: 0, NextRunTime: T0 + 14 * H, Author: 'AURORA\\adm-ql01', Description: ''
      }, t)),
      jea: {},
      fs: {},
    };
    L.hosts[name] = h;
    if (win) {
      ['C:\\', 'C:\\Users', 'C:\\Users\\adm-ql01', 'C:\\Scripts', 'C:\\Scripts\\Modules', 'C:\\Reports', 'C:\\Logs', 'C:\\Temp', 'C:\\ProgramData\\JEAConfiguration'].forEach(d => fsMkdir(L, name, d, 'C:\\'));
    } else {
      ['/', '/home', '/home/quentin', '/home/quentin/scripts', '/var/log', '/etc/ssh'].forEach(d => fsMkdir(L, name, d, '/'));
    }
    return h;
  };

  mkHost('ADM-QL01', {
    ip: '10.20.0.42',
    role: 'PAW Administration (Windows 11 24H2)',
    os: 'Microsoft Windows 11 Entreprise 24H2',
    ver: '10.0.26100',
    ramGB: 32, ramFreeGB: 21.6, diskGB: 512, diskFreeGB: 340.5, uptimeDays: 4, cpuPct: 8,
    remoting: { winrm: true, ssh: true },
    services: [
      ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['sshd', 'OpenSSH SSH Server', 'Running', 'Automatic'],
      ['wuauserv', 'Windows Update', 'Running', 'Manual'],
      ['EventLog', 'Windows Event Log', 'Running', 'Automatic'],
      ['Schedule', 'Task Scheduler', 'Running', 'Automatic'],
      ['Spooler', 'Print Spooler', 'Stopped', 'Disabled'],
      ['Defender', 'Microsoft Defender Antivirus Service', 'Running', 'Automatic'],
      ['LanmanWorkstation', 'Workstation', 'Running', 'Automatic'],
    ],
    processes: [
      [4420, 'pwsh', 3.42, 118, 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'],
      [2180, 'svchost', 1.15, 64, 'C:\\Windows\\System32\\svchost.exe'],
      [5192, 'Code', 12.8, 620, 'C:\\Users\\adm-ql01\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe'],
      [3310, 'MsMpEng', 6.4, 310, 'C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\MsMpEng.exe'],
      [1840, 'lsass', 0.9, 48, 'C:\\Windows\\System32\\lsass.exe'],
      [6104, 'mstsc', 2.1, 95, 'C:\\Windows\\System32\\mstsc.exe'],
      [7890, 'explorer', 4.5, 185, 'C:\\Windows\\explorer.exe'],
    ],
    events: [
      { id: 4624, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 45 * MIN, msg: 'An account was successfully logged on. Account Name: adm-ql01. Logon Type: 2.' },
      { id: 4104, log: 'Microsoft-Windows-PowerShell/Operational', src: 'PowerShell', lvl: 'Warning', t: T0 - 2 * H, msg: 'Creating Scriptblock text (1 of 1): Invoke-Expression $legacyCmd' },
      { id: 7036, log: 'System', src: 'Service Control Manager', lvl: 'Information', t: T0 - 3 * H, msg: 'The WinRM service entered the running state.' },
    ],
    tasks: [
      {
        TaskName: 'Cleanup-TempLogs',
        TaskPath: '\\Aurora\\',
        State: 'Ready',
        Execute: 'pwsh.exe',
        Arguments: '-NoProfile -File C:\\Scripts\\Clear-OldTemp.ps1',
        Trigger: { Frequency: 'Weekly', At: '03:00', DaysOfWeek: ['Sunday'] },
        Principal: { UserId: 'NT AUTHORITY\\SYSTEM', LogonType: 'ServiceAccount', RunLevel: 'Highest' },
        LastRunTime: T0 - 2 * D,
        LastTaskResult: 0,
        Description: 'Purge hebdomadaire des journaux temporaires PAW.'
      }
    ]
  });

  mkHost('SRV-AD01', {
    ip: '10.20.10.10',
    role: 'Contrôleur de domaine principal (AD DS / DNS)',
    os: 'Microsoft Windows Server 2025 Datacenter',
    ver: '10.0.26100',
    ramGB: 16, ramFreeGB: 7.8, diskGB: 160, diskFreeGB: 94.1, uptimeDays: 41, cpuPct: 19,
    services: [
      ['NTDS', 'Active Directory Domain Services', 'Running', 'Automatic'],
      ['ADWS', 'Active Directory Web Services', 'Running', 'Automatic'],
      ['DNS', 'DNS Server', 'Running', 'Automatic'],
      ['Kdc', 'Kerberos Key Distribution Center', 'Running', 'Automatic'],
      ['Netlogon', 'Netlogon', 'Running', 'Automatic'],
      ['W32Time', 'Windows Time', 'Running', 'Automatic'],
      ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['DFSR', 'DFS Replication', 'Running', 'Automatic'],
      ['Spooler', 'Print Spooler', 'Stopped', 'Disabled'],
    ],
    processes: [
      [688, 'lsass', 18.4, 540, 'C:\\Windows\\System32\\lsass.exe'],
      [1420, 'dns', 4.9, 210, 'C:\\Windows\\System32\\dns.exe'],
      [1984, 'Microsoft.ActiveDirectory.WebServices', 2.6, 145, 'C:\\Windows\\ADWS\\Microsoft.ActiveDirectory.WebServices.exe'],
      [2512, 'dfsrs', 1.7, 112, 'C:\\Windows\\System32\\dfsrs.exe'],
      [3190, 'svchost', 2.2, 88, 'C:\\Windows\\System32\\svchost.exe'],
    ],
    events: [
      { id: 4740, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 38 * MIN, msg: 'A user account was locked out.\n\nSubject:\n\tSecurity ID:\t\tS-1-5-18\n\tAccount Name:\t\tSRV-AD01$\n\tAccount Domain:\t\tAURORA\n\tLogon ID:\t\t0x3E7\n\nAccount That Was Locked Out:\n\tSecurity ID:\t\tS-1-5-21-2849104721-1938475610-3746192830-1114\n\tAccount Name:\t\tthomas.dubois\n\nAdditional Information:\n\tCaller Computer Name:\tPC-VENTE-14' },
      { id: 4720, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 26 * H, msg: 'A user account was created.\n\nSubject:\n\tAccount Name:\t\tadm-sofiane\n\tAccount Domain:\t\tAURORA\n\nNew Account:\n\tAccount Name:\t\tstagiaire.test24\n\tAccount Domain:\t\tAURORA' },
      { id: 2087, log: 'Directory Service', src: 'Microsoft-Windows-ActiveDirectory_DomainService', lvl: 'Information', t: T0 - 4 * H, msg: 'Active Directory Domain Services replication completed without errors.' },
      { id: 4625, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 52 * MIN, msg: 'An account failed to log on.\n\nAccount For Which Logon Failed:\n\tAccount Name:\t\tsvc-legacy-erp\n\tAccount Domain:\t\tAURORA\n\nFailure Information:\n\tFailure Reason:\t\tUnknown user name or bad password.\n\tStatus:\t\t\t0xC000006D\n\tSub Status:\t\t0xC000006A' },
    ],
  });

  mkHost('SRV-FILE01', {
    ip: '10.20.10.25',
    role: 'Serveur de fichiers SMB & partages métiers',
    os: 'Microsoft Windows Server 2022 Standard',
    ver: '10.0.20348',
    ramGB: 16, ramFreeGB: 5.2, diskGB: 127, diskFreeGB: 58.3, uptimeDays: 63, cpuPct: 24,
    remoting: { winrm: true, ssh: false },
    services: [
      ['LanmanServer', 'Server', 'Running', 'Automatic'],
      ['DFSN', 'DFS Namespace', 'Running', 'Automatic'],
      ['FSRM', 'File Server Resource Manager', 'Running', 'Automatic'],
      ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['VSS', 'Volume Shadow Copy', 'Stopped', 'Manual'],
      ['Spooler', 'Print Spooler', 'Running', 'Automatic'], // À noter dans un audit !
      ['AuroraSyncAgent', 'Aurora ERP File Sync Agent', 'Stopped', 'Automatic'],
    ],
    processes: [
      [1120, 'svchost', 8.1, 290, 'C:\\Windows\\System32\\svchost.exe'],
      [2740, 'spoolsv', 1.3, 42, 'C:\\Windows\\System32\\spoolsv.exe'],
      [3412, 'srmsvc', 2.8, 96, 'C:\\Windows\\System32\\srmsvc.exe'],
    ],
    events: [
      { id: 7031, log: 'System', src: 'Service Control Manager', lvl: 'Error', t: T0 - 75 * MIN, msg: 'The Aurora ERP File Sync Agent service terminated unexpectedly. It has done this 2 time(s).' },
      { id: 2013, log: 'System', src: 'srv', lvl: 'Warning', t: T0 - 6 * H, msg: 'The D: disk is at or near capacity. Free space is below 21%.' },
      { id: 5145, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 15 * MIN, msg: 'A network share object was checked to see whether client can be granted desired access. Share Name: \\\\*\\DAF.' },
    ],
  });

  mkHost('SRV-APP01', {
    ip: '10.20.10.32',
    role: 'Serveur applicatif Billetterie & Connecteur ERP',
    os: 'Microsoft Windows Server 2025 Standard',
    ver: '10.0.26100',
    ramGB: 32, ramFreeGB: 11.0, diskGB: 250, diskFreeGB: 148.7, uptimeDays: 12, cpuPct: 37,
    remoting: { winrm: true, ssh: true },
    services: [
      ['W3SVC', 'World Wide Web Publishing Service', 'Running', 'Automatic'],
      ['AuroraTicketApi', 'Aurora Billetterie API (.NET 8)', 'Running', 'Automatic'],
      ['AuroraErpBridge', 'Aurora ERP Nightly Bridge', 'Stopped', 'Automatic'],
      ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['sshd', 'OpenSSH SSH Server', 'Running', 'Automatic'],
      ['Redis', 'Redis In-Memory Cache', 'Running', 'Automatic'],
    ],
    processes: [
      [4812, 'Aurora.TicketApi', 22.4, 780, 'C:\\Apps\\TicketApi\\Aurora.TicketApi.exe'],
      [2290, 'w3wp', 9.6, 410, 'C:\\Windows\\System32\\inetsrv\\w3wp.exe'],
      [3105, 'redis-server', 3.1, 260, 'C:\\Program Files\\Redis\\redis-server.exe'],
    ],
    events: [
      { id: 7034, log: 'System', src: 'Service Control Manager', lvl: 'Error', t: T0 - 95 * MIN, msg: 'The Aurora ERP Nightly Bridge service terminated unexpectedly.' },
      { id: 1026, log: 'Application', src: '.NET Runtime', lvl: 'Error', t: T0 - 95 * MIN, msg: 'Application: Aurora.ErpBridge.exe. Exception: System.Net.Http.HttpRequestException: Connection timeout to erp.ondalis.fr:443.' },
      { id: 1309, log: 'Application', src: 'ASP.NET 4.0.30319.0', lvl: 'Warning', t: T0 - 3 * H, msg: 'Event code: 3005. An unhandled exception has occurred on endpoint /legacy/export.' },
    ],
  });

  mkHost('SRV-NPS01', {
    ip: '10.20.10.18',
    role: 'Serveur RADIUS / Network Policy Server (802.1X)',
    os: 'Microsoft Windows Server 2022 Standard',
    ver: '10.0.20348',
    ramGB: 8, ramFreeGB: 4.9, diskGB: 80, diskFreeGB: 51.3, uptimeDays: 29, cpuPct: 11,
    services: [
      ['IAS', 'Network Policy Server', 'Running', 'Automatic'],
      ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['CertPropSvc', 'Certificate Propagation', 'Running', 'Automatic'],
    ],
    processes: [
      [1650, 'svchost', 4.2, 130, 'C:\\Windows\\System32\\svchost.exe'],
    ],
    events: [
      { id: 6272, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Information', t: T0 - 8 * MIN, msg: 'Network Policy Server granted access to a user. User: AURORA\\lea.martin. NAS: WLC-01.' },
      { id: 6273, log: 'Security', src: 'Microsoft-Windows-Security-Auditing', lvl: 'Warning', t: T0 - 25 * MIN, msg: 'Network Policy Server denied access to a user. Reason Code: 16 (Authentication failed due to a user credentials mismatch).' },
    ],
  });

  mkHost('WEB01', {
    ip: '10.20.10.21',
    fqdn: 'web01.aurora-sport.fr',
    platform: 'Unix',
    role: 'Serveur Intranet Linux (Debian 13 + PowerShell 7.5 SSH)',
    os: 'Debian GNU/Linux 13 (trixie)',
    ver: '6.12.117',
    ramGB: 8, ramFreeGB: 5.7, diskGB: 60, diskFreeGB: 42.8, uptimeDays: 54, cpuPct: 9,
    remoting: { winrm: false, ssh: true },
    services: [
      ['nginx', 'A high performance web server and a reverse proxy server', 'Running', 'Automatic'],
      ['aurora-api', 'Aurora Intranet Python FastAPI Service', 'Running', 'Automatic'],
      ['ssh', 'OpenBSD Secure Shell server', 'Running', 'Automatic'],
      ['cron', 'Regular background program processing daemon', 'Running', 'Automatic'],
    ],
    processes: [
      [812, 'nginx', 1.8, 52, '/usr/sbin/nginx'],
      [1140, 'gunicorn', 5.4, 168, '/opt/aurora-api/venv/bin/gunicorn'],
      [2910, 'pwsh', 1.2, 92, '/opt/microsoft/powershell/7/pwsh'],
    ],
    events: [
      { id: 1001, log: 'Syslog', src: 'systemd', lvl: 'Information', t: T0 - 12 * H, msg: 'Started aurora-api.service - Aurora Intranet API.' },
    ],
  });

  // ---------------- Fichiers initiaux sur ADM-QL01 & SRV-FILE01
  fsMkdir(L, 'SRV-FILE01', 'C:\\Shares\\IT', 'C:\\');
  fsMkdir(L, 'SRV-FILE01', 'C:\\Shares\\IT\\Arrivants', 'C:\\');
  fsMkdir(L, 'SRV-FILE01', 'C:\\Shares\\IT\\Rapports', 'C:\\');

  fsWrite(L, 'ADM-QL01', 'C:\\Scripts\\README-Aurora.txt',
`Atelier d'automatisation PowerShell 7 — Aurora Sport (décembre 2026)
====================================================================
Compte PAW : AURORA\\adm-ql01
Domaine AD : aurora.local (contrôleur : SRV-AD01)
Locataire Entra : aurora-sport.fr (ID : ${PW.TENANT_ID})
Serveurs gérés : SRV-AD01, SRV-FILE01, SRV-APP01, SRV-NPS01, WEB01 (SSH)
Partage IT : \\\\SRV-FILE01\\IT\\ (synchronisé dans C:\\Shares\\IT sur SRV-FILE01)

Règles d'équipe de Karim (DSI) :
1. Plus aucun mot de passe en clair dans C:\\Scripts (utiliser SecretManagement).
2. Tout script de production supporte -WhatIf (SupportsShouldProcess) et est signé.
3. Filtrer à gauche (-Filter serveur AD ou OData Graph) avant Where-Object.
`);

  fsWrite(L, 'ADM-QL01', 'C:\\Scripts\\arrivants-decembre.csv',
`Prenom,Nom,Service,Fonction,Site,Manager
Camille,Rousseau,Logistique,Coordinatrice transport,Lyon,hugo.bernard
Mehdi,Ziani,Billetterie,Analyste revenus stade,Paris,sarah.lambert
Clara,Fontaine,Boutique,Responsable merchandising,Paris,thomas.dubois
Baptiste,Morel,Logistique,Gestionnaire stock entrepot,Lyon,hugo.bernard`);

  fsWrite(L, 'ADM-QL01', 'C:\\Scripts\\Sync-LegacyErp.ps1',
`# Script hérité (prestataire Ondalis, 2023) — À REMÉDIER !
$ErpApiKey = "Ondalis-Prod-9f8e7d6c5b4a-SECRET!"
$ErpEndpoint = "https://erp.ondalis.fr/api/v2/stock"
Write-Output "Synchronisation ERP vers $ErpEndpoint..."
`);

  fsWrite(L, 'ADM-QL01', 'C:\\Scripts\\serveurs-aurora.txt',
`SRV-AD01
SRV-FILE01
SRV-APP01
SRV-NPS01
WEB01`);

  // ---------------- Structure d'unités d'organisation Active Directory
  const ous = [
    ['OU=Aurora,DC=aurora,DC=local', 'Aurora', 'Racine métier Aurora Sport'],
    ['OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Utilisateurs', 'Collaborateurs par direction'],
    ['OU=Direction,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Direction', 'Direction générale et DSI'],
    ['OU=IT,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'IT', 'Équipe Infrastructure et Support'],
    ['OU=Ventes,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Ventes', 'Équipe commerciale B2B'],
    ['OU=Boutique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Boutique', 'Boutiques officielles et e-commerce'],
    ['OU=Billetterie,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Billetterie', 'Billetterie stade et événements'],
    ['OU=Logistique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'Logistique', 'Entrepôt de Lyon et expéditions'],
    ['OU=DAF,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'DAF', 'Finance, comptabilité et achats'],
    ['OU=RH,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local', 'RH', 'Ressources humaines'],
    ['OU=Prestataires,OU=Aurora,DC=aurora,DC=local', 'Prestataires', 'Comptes externes à durée déterminée'],
    ['OU=Desactives,OU=Aurora,DC=aurora,DC=local', 'Desactives', 'Quarantaine des comptes sortis ou inactifs'],
    ['OU=Groupes,OU=Aurora,DC=aurora,DC=local', 'Groupes', 'Groupes de sécurité et de rôles AD'],
    ['OU=Serveurs,OU=Aurora,DC=aurora,DC=local', 'Serveurs', 'Serveurs membres Windows'],
    ['OU=Postes,OU=Aurora,DC=aurora,DC=local', 'Postes', 'Postes de travail joints au domaine'],
    ['OU=Tier0,OU=Aurora,DC=aurora,DC=local', 'Tier0', 'Comptes d\'administration privilégiés'],
    ['OU=Comptes-Service,OU=Aurora,DC=aurora,DC=local', 'Comptes-Service', 'Comptes de service et gMSA'],
  ];
  L.ad.ous = ous.map(([dn, name, desc]) => ({
    dn, name, description: desc, guid: gid('ou:' + dn), protectedFromAccidentalDeletion: true
  }));

  // ---------------- Utilisateurs Active Directory réalistes (~34 comptes ciblés + cohérents)
  let rid = 1101;
  const addAdUser = (sam, gn, sn, dept, title, ouRel, opts = {}) => {
    const r = rid++;
    const dn = `CN=${gn} ${sn},${ouRel},DC=aurora,DC=local`;
    const upn = opts.upn || `${sam}@${PW.UPN_SUFFIX}`;
    const u = {
      sam,
      name: `${gn} ${sn}`,
      displayName: opts.display || `${gn} ${sn}`,
      givenName: gn,
      surname: sn,
      upn,
      mail: opts.noMail ? null : (opts.mail || upn),
      department: dept,
      title,
      city: opts.city || (dept === 'Logistique' ? 'Lyon' : 'Paris'),
      office: opts.office || (dept === 'Logistique' ? 'Entrepôt Lyon-Corbas' : 'Siège Paris 11e'),
      company: opts.company || 'Aurora Sport',
      manager: opts.manager || null,
      dn,
      sid: sidOf(r),
      guid: gid('adu:' + sam),
      enabled: opts.enabled !== false,
      lockedOut: !!opts.lockedOut,
      passwordNeverExpires: !!opts.pwdNeverExpires,
      passwordExpired: !!opts.pwdExpired,
      lastLogon: opts.lastLogon !== undefined ? opts.lastLogon : (T0 - (1 + (r % 9)) * D),
      pwdLastSet: opts.pwdLastSet !== undefined ? opts.pwdLastSet : (T0 - (25 + (r % 60)) * D),
      accountExpirationDate: opts.expires || null,
      created: opts.created || (T0 - (200 + (r % 500)) * D),
      description: opts.desc || '',
      sync: opts.sync !== false,
      licenses: opts.licenses || ['SPE_E3'],
    };
    L.ad.users.push(u);
    return u;
  };

  // Équipe Direction & IT (personnages récurrents Aurora)
  const uKarim = addAdUser('karim.mansouri', 'Karim', 'Mansouri', 'Direction', 'Directeur des Systèmes d\'Information', 'OU=Direction,OU=Utilisateurs,OU=Aurora');
  addAdUser('quentin.lemaire', 'Quentin', 'Lemaire', 'IT', 'Ingénieur Infrastructure & Automatisation', 'OU=IT,OU=Utilisateurs,OU=Aurora', { manager: uKarim.dn });
  addAdUser('sofiane.benali', 'Sofiane', 'Benali', 'IT', 'Administrateur Réseau & Sécurité', 'OU=IT,OU=Utilisateurs,OU=Aurora', { manager: uKarim.dn });
  addAdUser('lea.martin', 'Léa', 'Martin', 'IT', 'Technicienne Service Desk N2', 'OU=IT,OU=Utilisateurs,OU=Aurora', { manager: uKarim.dn });
  addAdUser('hugo.petit', 'Hugo', 'Petit', 'IT', 'Technicien Service Desk N1', 'OU=IT,OU=Utilisateurs,OU=Aurora', { manager: uKarim.dn });
  addAdUser('marion.chevalier', 'Marion', 'Chevalier', 'Direction', 'RSSI', 'OU=Direction,OU=Utilisateurs,OU=Aurora');

  // Comptes d'administration Tier 0 / Tier 1 (non synchronisés vers Entra)
  addAdUser('adm-ql01', 'ADM Quentin', 'Lemaire', 'IT', 'Compte Admin Tier 0 - Quentin', 'OU=Tier0,OU=Aurora', { upn: 'adm-ql01@aurora.local', noMail: true, sync: false, lastLogon: T0 - 20 * MIN });
  addAdUser('adm-sofiane', 'ADM Sofiane', 'Benali', 'IT', 'Compte Admin Tier 0 - Sofiane', 'OU=Tier0,OU=Aurora', { upn: 'adm-sofiane@aurora.local', noMail: true, sync: false, lastLogon: T0 - 2 * D });
  addAdUser('adm-lea', 'ADM Léa', 'Martin', 'IT', 'Compte Admin Support N2 - Léa', 'OU=Tier0,OU=Aurora', { upn: 'adm-lea@aurora.local', noMail: true, sync: false, lastLogon: T0 - 1 * D });

  // Comptes de service
  addAdUser('svc-entrasync', 'Service', 'Entra Connect Sync', 'IT', 'Compte connecteur hybride', 'OU=Comptes-Service,OU=Aurora', { upn: 'svc-entrasync@aurora.local', noMail: true, sync: false, pwdNeverExpires: true, desc: 'Connecteur Entra Connect' });
  addAdUser('svc-legacy-erp', 'Service', 'ERP Legacy Ondalis', 'IT', 'Ancien connecteur ERP 2021', 'OU=Comptes-Service,OU=Aurora', { upn: 'svc-legacy-erp@aurora.local', noMail: true, sync: false, pwdNeverExpires: true, lastLogon: T0 - 142 * D, desc: 'Ancien service ERP Ondalis' });
  addAdUser('svc-sqlbackup', 'Service', 'SQL Backup Agent', 'IT', 'Sauvegarde SQL locale', 'OU=Comptes-Service,OU=Aurora', { upn: 'svc-sqlbackup@aurora.local', noMail: true, sync: false, pwdNeverExpires: true, lastLogon: T0 - 1 * D });

  // Métiers : Ventes, Logistique, Boutique, Billetterie, DAF, RH
  const uSarah = addAdUser('sarah.lambert', 'Sarah', 'Lambert', 'Ventes', 'Directrice Grands Comptes', 'OU=Ventes,OU=Utilisateurs,OU=Aurora');
  addAdUser('thomas.dubois', 'Thomas', 'Dubois', 'Ventes', 'Commercial Grands Comptes', 'OU=Ventes,OU=Utilisateurs,OU=Aurora', { manager: uSarah.dn, lockedOut: true, lastLogon: T0 - 1 * H });
  addAdUser('lucas.moreau', 'Lucas', 'Moreau', 'Ventes', 'Chargé de clientèle clubs', 'OU=Ventes,OU=Utilisateurs,OU=Aurora', { manager: uSarah.dn });
  addAdUser('emma.richard', 'Emma', 'Richard', 'Ventes', 'Commerciale B2B Est', 'OU=Ventes,OU=Utilisateurs,OU=Aurora', { manager: uSarah.dn });
  // Compte inactif (> 90 jours) toujours actif dans Ventes !
  addAdUser('paul.mercier', 'Paul', 'Mercier', 'Ventes', 'Commercial Sud-Ouest (départ sept.)', 'OU=Ventes,OU=Utilisateurs,OU=Aurora', { manager: uSarah.dn, lastLogon: T0 - 108 * D, pwdLastSet: T0 - 195 * D });

  const uHugoB = addAdUser('hugo.bernard', 'Hugo', 'Bernard', 'Logistique', 'Responsable Entrepôt Lyon', 'OU=Logistique,OU=Utilisateurs,OU=Aurora', { city: 'Lyon' });
  addAdUser('yanis.kader', 'Yanis', 'Kader', 'Logistique', 'Chef d\'équipe préparation', 'OU=Logistique,OU=Utilisateurs,OU=Aurora', { manager: uHugoB.dn, licenses: ['SPE_F1'] });
  addAdUser('nadia.haddad', 'Nadia', 'Haddad', 'Logistique', 'Gestionnaire expéditions', 'OU=Logistique,OU=Utilisateurs,OU=Aurora', { manager: uHugoB.dn, licenses: ['SPE_F1'] });
  // Compte inactif (> 90 jours) dans Logistique
  addAdUser('romain.garcia', 'Romain', 'Garcia', 'Logistique', 'Intérimaire saison été', 'OU=Logistique,OU=Utilisateurs,OU=Aurora', { manager: uHugoB.dn, lastLogon: T0 - 124 * D, licenses: ['SPE_F1'] });

  addAdUser('manon.leroy', 'Manon', 'Leroy', 'Boutique', 'Directrice Réseau Boutiques', 'OU=Boutique,OU=Utilisateurs,OU=Aurora');
  addAdUser('jules.simon', 'Jules', 'Simon', 'Boutique', 'Responsable Boutique Stade', 'OU=Boutique,OU=Utilisateurs,OU=Aurora', { licenses: ['SPE_F1'] });
  addAdUser('oceane.blanc', 'Océane', 'Blanc', 'Boutique', 'Conseillère vente textile', 'OU=Boutique,OU=Utilisateurs,OU=Aurora', { licenses: ['SPE_F1'] });

  addAdUser('antoine.dupont', 'Antoine', 'Dupont', 'Billetterie', 'Responsable Billetterie & Accès Stade', 'OU=Billetterie,OU=Utilisateurs,OU=Aurora');
  addAdUser('chloe.marchand', 'Chloé', 'Marchand', 'Billetterie', 'Chargée hospitalités VIP', 'OU=Billetterie,OU=Utilisateurs,OU=Aurora');
  addAdUser('maxime.faure', 'Maxime', 'Faure', 'Billetterie', 'Opérateur contrôle d\'accès', 'OU=Billetterie,OU=Utilisateurs,OU=Aurora', { licenses: ['SPE_F1'] });

  const uCeline = addAdUser('celine.fournier', 'Céline', 'Fournier', 'DAF', 'Directrice Administrative et Financière', 'OU=DAF,OU=Utilisateurs,OU=Aurora');
  addAdUser('olivier.guerin', 'Olivier', 'Guérin', 'DAF', 'Contrôleur de gestion', 'OU=DAF,OU=Utilisateurs,OU=Aurora', { manager: uCeline.dn });
  addAdUser('amandine.roussel', 'Amandine', 'Roussel', 'DAF', 'Comptable fournisseurs', 'OU=DAF,OU=Utilisateurs,OU=Aurora', { manager: uCeline.dn });

  const uHelene = addAdUser('helene.girard', 'Hélène', 'Girard', 'RH', 'Directrice des Ressources Humaines', 'OU=RH,OU=Utilisateurs,OU=Aurora');
  addAdUser('laura.bonnet', 'Laura', 'Bonnet', 'RH', 'Chargée de recrutement & paie', 'OU=RH,OU=Utilisateurs,OU=Aurora', { manager: uHelene.dn });

  // Prestataires Ondalis (dont un compte dormant > 90 jours et expiré)
  addAdUser('ext.ondalis.marc', 'Marc', 'Delattre (Ondalis)', 'Prestataires', 'Consultant ERP Ondalis', 'OU=Prestataires,OU=Aurora', { company: 'Ondalis', lastLogon: T0 - 115 * D, expires: T0 - 15 * D, sync: false, noMail: true, upn: 'ext.ondalis.marc@aurora.local' });
  addAdUser('ext.audit.sophie', 'Sophie', 'Vasseur (Audit)', 'Prestataires', 'Auditrice NIS2', 'OU=Prestataires,OU=Aurora', { company: 'Cabinet HexaSec', lastLogon: T0 - 4 * D, expires: T0 + 25 * D, sync: false, noMail: true, upn: 'ext.audit.sophie@aurora.local' });

  // Un compte déjà désactivé dans OU=Desactives pour le réalisme
  addAdUser('ancien.collab', 'Julien', 'Meyer', 'Ventes', 'Ancien commercial (sorti juin)', 'OU=Desactives,OU=Aurora', { enabled: false, lastLogon: T0 - 185 * D, desc: 'Désactivé le 30/06/2026 - Départ', sync: false });

  L.ad.nextRid = rid + 10;

  // ---------------- Groupes Active Directory
  const addAdGroup = (sam, scope, cat, desc, memberSams) => {
    const r = L.ad.nextRid++;
    const dn = `CN=${sam},OU=Groupes,OU=Aurora,DC=aurora,DC=local`;
    const members = (memberSams || []).map(s => (Q.adUser(L, s) || {}).dn).filter(Boolean);
    L.ad.groups.push({
      sam,
      name: sam,
      dn,
      sid: sidOf(r),
      guid: gid('adg:' + sam),
      groupScope: scope || 'Global',
      groupCategory: cat || 'Security',
      description: desc || '',
      members,
    });
  };

  addAdGroup('Domain Admins', 'Global', 'Security', 'Administrateurs du domaine aurora.local', ['adm-ql01', 'adm-sofiane']);
  addAdGroup('GRP-IT-Support', 'Global', 'Security', 'Techniciens Service Desk Aurora (délégation N1/N2)', ['lea.martin', 'hugo.petit', 'adm-lea']);
  addAdGroup('GRP-IT-Infra', 'Global', 'Security', 'Ingénieurs Infrastructure Aurora', ['quentin.lemaire', 'sofiane.benali', 'karim.mansouri']);
  addAdGroup('GRP-Ventes', 'Global', 'Security', 'Collaborateurs Direction Commerciale', ['sarah.lambert', 'thomas.dubois', 'lucas.moreau', 'emma.richard', 'paul.mercier']);
  addAdGroup('GRP-Logistique', 'Global', 'Security', 'Équipe Entrepôt Lyon & Transport', ['hugo.bernard', 'yanis.kader', 'nadia.haddad', 'romain.garcia']);
  addAdGroup('GRP-Boutique', 'Global', 'Security', 'Équipe Boutiques & Merchandising', ['manon.leroy', 'jules.simon', 'oceane.blanc']);
  addAdGroup('GRP-Billetterie', 'Global', 'Security', 'Équipe Billetterie Stade', ['antoine.dupont', 'chloe.marchand', 'maxime.faure']);
  addAdGroup('GRP-DAF', 'Global', 'Security', 'Direction Administrative et Financière', ['celine.fournier', 'olivier.guerin', 'amandine.roussel']);
  addAdGroup('GRP-RH', 'Global', 'Security', 'Ressources Humaines', ['helene.girard', 'laura.bonnet']);
  addAdGroup('GRP-VPN-Users', 'Global', 'Security', 'Accès VPN GlobalProtect autorisé', ['karim.mansouri', 'quentin.lemaire', 'sofiane.benali', 'sarah.lambert', 'thomas.dubois', 'hugo.bernard', 'celine.fournier']);
  addAdGroup('GRP-JEA-Helpdesk', 'Global', 'Security', 'Opérateurs autorisés sur le point de terminaison JEA Helpdesk', ['lea.martin', 'hugo.petit', 'adm-lea']);

  // ---------------- Ordinateurs Active Directory
  const comps = [
    ['SRV-AD01', 'OU=Domain Controllers', 'Windows Server 2025 Datacenter', '10.20.10.10', 0],
    ['SRV-FILE01', 'OU=Serveurs,OU=Aurora', 'Windows Server 2022 Standard', '10.20.10.25', 1],
    ['SRV-APP01', 'OU=Serveurs,OU=Aurora', 'Windows Server 2025 Standard', '10.20.10.32', 0],
    ['SRV-NPS01', 'OU=Serveurs,OU=Aurora', 'Windows Server 2022 Standard', '10.20.10.18', 2],
    ['ADM-QL01', 'OU=Postes,OU=Aurora', 'Windows 11 Entreprise 24H2', '10.20.0.42', 0],
    ['PC-VENTE-14', 'OU=Postes,OU=Aurora', 'Windows 11 Entreprise 24H2', '10.20.30.14', 1],
    ['PC-LYON-03', 'OU=Postes,OU=Aurora', 'Windows 11 Entreprise 23H2', '10.20.40.13', 3],
    ['PC-DAF-02', 'OU=Postes,OU=Aurora', 'Windows 11 Entreprise 24H2', '10.20.30.22', 0],
    ['PC-OLD-STADE01', 'OU=Postes,OU=Aurora', 'Windows 10 Pro 22H2', '10.20.50.88', 132],
  ];
  comps.forEach(([cn, ou, osName, ip, daysAgo]) => {
    const r = L.ad.nextRid++;
    L.ad.computers.push({
      name: cn,
      sam: cn + '$',
      dnsHostName: `${cn.toLowerCase()}.aurora.local`,
      dn: `CN=${cn},${ou},DC=aurora,DC=local`,
      sid: sidOf(r),
      guid: gid('adc:' + cn),
      operatingSystem: osName,
      ipv4Address: ip,
      enabled: true,
      lastLogon: T0 - daysAgo * D,
    });
  });

  // ---------------- Synchronisation initiale vers Entra ID + comptes Cloud purs
  syncAdToEntra(L);

  // Quelques comptes 100 % Cloud (prestataires B2B, urgences, nouveaux saisonniers cloud)
  const addCloudUser = (upnLocal, display, dept, title, opts = {}) => {
    const upn = opts.guest ? upnLocal : `${upnLocal}@${PW.UPN_SUFFIX}`;
    L.entra.users.push({
      id: gid('mg-cloud-' + upn),
      displayName: display,
      givenName: display.split(' ')[0],
      surname: display.split(' ').slice(1).join(' '),
      upn,
      mail: opts.mail || (opts.guest ? opts.guestMail : upn),
      mailNickname: upnLocal.replace(/[^a-zA-Z0-9._-]/g, '_'),
      jobTitle: title,
      department: dept,
      office: opts.office || 'Cloud / Télétravail',
      city: opts.city || 'Paris',
      country: opts.country || 'France',
      usageLocation: opts.usageLocation !== undefined ? opts.usageLocation : 'FR',
      enabled: opts.enabled !== false,
      userType: opts.guest ? 'Guest' : 'Member',
      onPremSync: false,
      onPremSam: null,
      onPremDn: null,
      created: opts.created || (T0 - 45 * D),
      lastSignIn: opts.lastSignIn !== undefined ? opts.lastSignIn : (T0 - 3 * D),
      licenses: opts.licenses || [],
    });
  };

  addCloudUser('bg-urgence-01', 'Compte Urgence BreakGlass 01', 'IT', 'Accès d\'urgence Entra', { usageLocation: 'FR', licenses: [], lastSignIn: T0 - 60 * D });
  addCloudUser('inès.kader', 'Inès Kader', 'Événementiel', 'Chargée d\'événements sportifs', { upnLocal: 'ines.kader', usageLocation: '', licenses: [], lastSignIn: T0 - 1 * D });
  // corrigeons l'UPN sans accent pour Inès + 2 collègues sans licence pour les labs Graph
  L.entra.users[L.entra.users.length - 1].upn = `ines.kader@${PW.UPN_SUFFIX}`;
  L.entra.users[L.entra.users.length - 1].mail = `ines.kader@${PW.UPN_SUFFIX}`;
  L.entra.users[L.entra.users.length - 1].mailNickname = 'ines.kader';

  addCloudUser('nicolas.ferrand', 'Nicolas Ferrand', 'Événementiel', 'Coordinateur fan-zone', { usageLocation: 'FR', licenses: [], lastSignIn: T0 - 2 * D });
  addCloudUser('zoé.martinez', 'Zoé Martinez', 'Événementiel', 'Graphiste digitale freelance', { usageLocation: '', licenses: [], lastSignIn: T0 - 1 * D });
  L.entra.users[L.entra.users.length - 1].upn = `zoe.martinez@${PW.UPN_SUFFIX}`;
  L.entra.users[L.entra.users.length - 1].mail = `zoe.martinez@${PW.UPN_SUFFIX}`;
  L.entra.users[L.entra.users.length - 1].mailNickname = 'zoe.martinez';

  addCloudUser('marc.delattre_ondalis.fr#EXT#', 'Marc Delattre (Invité Ondalis)', 'Prestataires', 'Consultant externe', {
    guest: true, guestMail: 'marc.delattre@ondalis.fr', usageLocation: 'FR', licenses: [], lastSignIn: T0 - 112 * D
  });
  L.entra.users[L.entra.users.length - 1].upn = `marc.delattre_ondalis.fr#EXT#@${PW.TENANT_INIT}`;

  // Groupes Entra ID
  const uidByUpn = prefix => (L.entra.users.find(u => u.upn.toLowerCase().startsWith(prefix.toLowerCase())) || {}).id;
  L.entra.groups.push(
    {
      id: gid('mgg:admins'),
      displayName: 'GRP-Entra-Admins',
      description: 'Administrateurs Cloud Aurora',
      mailNickname: 'grp-entra-admins',
      mailEnabled: false,
      securityEnabled: true,
      groupTypes: [],
      membershipRule: null,
      processingState: null,
      members: [uidByUpn('karim.mansouri'), uidByUpn('quentin.lemaire'), uidByUpn('sofiane.benali')].filter(Boolean),
    },
    {
      id: gid('mgg:m365-all'),
      displayName: 'GRP-Collaborateurs-M365',
      description: 'Tous les collaborateurs internes actifs avec licence M365',
      mailNickname: 'grp-collaborateurs-m365',
      mailEnabled: false,
      securityEnabled: true,
      groupTypes: ['DynamicMembership'],
      membershipRule: 'user.userType -eq "Member" -and user.accountEnabled -eq true',
      processingState: 'On',
      members: [],
    },
    {
      id: gid('mgg:stade-teams'),
      displayName: 'Équipe Organisation Matchs',
      description: 'Groupe Microsoft 365 Billetterie & Événementiel',
      mailNickname: 'organisation-matchs',
      mail: `organisation-matchs@${PW.UPN_SUFFIX}`,
      mailEnabled: true,
      securityEnabled: false,
      groupTypes: ['Unified'],
      membershipRule: null,
      processingState: null,
      members: [uidByUpn('antoine.dupont'), uidByUpn('chloe.marchand'), uidByUpn('ines.kader'), uidByUpn('nicolas.ferrand')].filter(Boolean),
    }
  );
  evalDynamicGroups(L);

  // Appareils Entra / Intune
  L.entra.devices.push(
    { id: gid('mgd:1'), displayName: 'ADM-QL01', os: 'Windows', osVersion: '10.0.26100.2454', trustType: 'ServerAd', isCompliant: true, isManaged: true, enabled: true, lastSignIn: T0 - 15 * MIN },
    { id: gid('mgd:2'), displayName: 'PC-VENTE-14', os: 'Windows', osVersion: '10.0.26100.2454', trustType: 'ServerAd', isCompliant: true, isManaged: true, enabled: true, lastSignIn: T0 - 2 * H },
    { id: gid('mgd:3'), displayName: 'PC-LYON-03', os: 'Windows', osVersion: '10.0.22631.4317', trustType: 'ServerAd', isCompliant: true, isManaged: true, enabled: true, lastSignIn: T0 - 1 * D },
    { id: gid('mgd:4'), displayName: 'LAPTOP-EVENT-01', os: 'Windows', osVersion: '10.0.26100.2454', trustType: 'AzureAd', isCompliant: true, isManaged: true, enabled: true, lastSignIn: T0 - 4 * H },
    { id: gid('mgd:5'), displayName: 'IPHONE-SARAH-15', os: 'iOS', osVersion: '18.2', trustType: 'Workplace', isCompliant: true, isManaged: true, enabled: true, lastSignIn: T0 - 35 * MIN },
    { id: gid('mgd:6'), displayName: 'PC-STAGIAIRE-2024', os: 'Windows', osVersion: '10.0.19045.4291', trustType: 'AzureAd', isCompliant: false, isManaged: true, enabled: true, lastSignIn: T0 - 140 * D }
  );

  // Applications Entra (App Registrations avec secrets proches d'expiration pour audits)
  L.entra.apps.push(
    {
      id: gid('mga:intranet'), appId: gid('appid:intranet'), displayName: 'Aurora-Intranet-SSO',
      signInAudience: 'AzureADMyOrg',
      secrets: [{ displayName: 'Prod-2026', hint: 'xK9', startDateTime: T0 - 200 * D, endDateTime: T0 + 165 * D }],
    },
    {
      id: gid('mga:erp-sync'), appId: gid('appid:erp-sync'), displayName: 'Aurora-ERP-GraphReader',
      signInAudience: 'AzureADMyOrg',
      secrets: [{ displayName: 'Secret-Ondalis-2025', hint: 'pQ2', startDateTime: T0 - 350 * D, endDateTime: T0 + 12 * D }],
    },
    {
      id: gid('mga:backup-report'), appId: gid('appid:backup'), displayName: 'Aurora-Backup-Mailer',
      signInAudience: 'AzureADMyOrg',
      secrets: [{ displayName: 'Expired-Key', hint: 'old', startDateTime: T0 - 410 * D, endDateTime: T0 - 45 * D }],
    }
  );

  // Journaux de connexion Entra
  L.entra.signIns.push(
    { id: gid('mgs:1'), time: T0 - 14 * MIN, user: 'Quentin Lemaire', upn: `quentin.lemaire@${PW.UPN_SUFFIX}`, app: 'Microsoft Graph Command Line Tools', ip: '185.44.210.12', city: 'Paris', country: 'FR', status: 0, caStatus: 'success' },
    { id: gid('mgs:2'), time: T0 - 42 * MIN, user: 'Sarah Lambert', upn: `sarah.lambert@${PW.UPN_SUFFIX}`, app: 'Office 365 Exchange Online', ip: '83.56.118.40', city: 'Barcelona', country: 'ES', status: 53003, caStatus: 'failure', reason: 'Access has been blocked by Conditional Access policies.' },
    { id: gid('mgs:3'), time: T0 - 2 * H, user: 'Inès Kader', upn: `ines.kader@${PW.UPN_SUFFIX}`, app: 'Microsoft Teams', ip: '185.44.210.12', city: 'Paris', country: 'FR', status: 0, caStatus: 'success' },
    { id: gid('mgs:4'), time: T0 - 5 * H, user: 'Paul Mercier', upn: `paul.mercier@${PW.UPN_SUFFIX}`, app: 'Office 365 Exchange Online', ip: '91.204.12.77', city: 'Bordeaux', country: 'FR', status: 50126, caStatus: 'notApplied', reason: 'Error validating credentials due to invalid username or password.' }
  );

  return L;
}

// ===================================================================== analyseur OData $filter (Microsoft Graph) & filtre Active Directory
function parseOData(src) {
  const s = String(src || '').trim();
  let i = 0;
  const err = () => new Error(`Invalid filter clause: Syntax error at position ${i} in '${s}'.`);
  const ws = () => { while (s[i] === ' ' || s[i] === '\t') i++; };
  const tok = () => {
    ws();
    const m = /^([A-Za-z_][\w/]*|'(?:[^']|'')*'|\d{4}-\d\d-\d\dT[\d:.]+Z?|-?\d+(?:\.\d+)?|\(|\)|,)/.exec(s.slice(i));
    if (!m) throw err();
    i += m[0].length;
    return m[0];
  };
  const valOf = t => {
    if (/^'/.test(t)) return t.slice(1, -1).replace(/''/g, "'");
    if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
    if (/^null$/i.test(t)) return null;
    if (/^\d{4}-\d\d-\d\dT/.test(t)) return new Date(t);
    if (/^-?\d/.test(t)) return Number(t);
    throw err();
  };
  const term = () => {
    ws();
    if (s[i] === '(') { i++; const e = parseOr(); ws(); if (s[i] !== ')') throw err(); i++; return e; }
    if (/^not\b/i.test(s.slice(i))) { i += 3; return { k: 'not', a: term(), adv: true }; }
    const fm = /^(startswith|endswith|contains)\(\s*([\w/]+)\s*,\s*'((?:[^']|'')*)'\s*\)/i.exec(s.slice(i));
    if (fm) {
      i += fm[0].length;
      return { k: 'fn', fn: fm[1].toLowerCase(), p: fm[2], v: fm[3].replace(/''/g, "'"), adv: /endswith|contains/i.test(fm[1]) };
    }
    const am = /^([\w/]+)\/any\(\s*(\w+)\s*:\s*\2(?:\s*\/\s*([\w]+))?\s+(eq|ne)\s+'([^']*)'\s*\)/i.exec(s.slice(i));
    if (am) {
      i += am[0].length;
      return { k: 'any', p: am[1], sub: am[3] || null, op: am[4].toLowerCase(), v: am[5] };
    }
    const cm = /^([\w/]+)\/\$count\s+(eq|ne|gt|ge|lt|le)\s+(\d+)/i.exec(s.slice(i));
    if (cm) {
      i += cm[0].length;
      return { k: 'cnt', p: cm[1], op: cm[2].toLowerCase(), v: Number(cm[3]), adv: true };
    }
    const p = tok();
    ws();
    const opm = /^(eq|ne|gt|ge|lt|le|in)\b/i.exec(s.slice(i));
    if (!opm) throw err();
    i += opm[0].length;
    const op = opm[1].toLowerCase();
    if (op === 'in') {
      ws(); if (s[i] !== '(') throw err(); i++;
      const vals = [];
      for (;;) {
        const t = tok();
        if (t === ')') break;
        if (t !== ',') vals.push(valOf(t));
      }
      return { k: 'in', p, vals };
    }
    const v = valOf(tok());
    return { k: 'cmp', p, op, v, adv: op === 'ne' || v === null };
  };
  const parseAnd = () => {
    let a = term();
    for (;;) { ws(); if (/^and\b/i.test(s.slice(i))) { i += 3; a = { k: 'and', a, b: term() }; } else return a; }
  };
  const parseOr = () => {
    let a = parseAnd();
    for (;;) { ws(); if (/^or\b/i.test(s.slice(i))) { i += 2; a = { k: 'or', a, b: parseAnd() }; } else return a; }
  };
  const ast = parseOr();
  ws();
  if (i < s.length) throw err();
  return ast;
}

function isAdvancedOData(ast) {
  if (!ast) return false;
  if (ast.adv) return true;
  return isAdvancedOData(ast.a) || isAdvancedOData(ast.b);
}

function evalOData(ast, getter) {
  const lc = v => typeof v === 'string' ? v.toLowerCase() : v;
  switch (ast.k) {
    case 'and': return evalOData(ast.a, getter) && evalOData(ast.b, getter);
    case 'or': return evalOData(ast.a, getter) || evalOData(ast.b, getter);
    case 'not': return !evalOData(ast.a, getter);
    case 'fn': {
      const a = String(getter(ast.p) ?? '').toLowerCase(), b = ast.v.toLowerCase();
      return ast.fn === 'startswith' ? a.startsWith(b) : ast.fn === 'endswith' ? a.endsWith(b) : a.includes(b);
    }
    case 'cnt': {
      const arr = getter(ast.p);
      const n = Array.isArray(arr) ? arr.length : 0;
      return ast.op === 'eq' ? n === ast.v : ast.op === 'ne' ? n !== ast.v : ast.op === 'gt' ? n > ast.v : ast.op === 'ge' ? n >= ast.v : ast.op === 'lt' ? n < ast.v : n <= ast.v;
    }
    case 'any': {
      const arr = getter(ast.p) || [];
      return arr.some(item => {
        const val = ast.sub && item && typeof item === 'object' ? item[ast.sub] : item;
        const eq = lc(val) === lc(ast.v);
        return ast.op === 'eq' ? eq : !eq;
      });
    }
    case 'in': {
      const a = lc(getter(ast.p));
      return ast.vals.some(v => lc(v) === a);
    }
    case 'cmp': {
      let a = getter(ast.p), b = ast.v;
      if (a instanceof Date || b instanceof Date || (typeof a === 'number' && b instanceof Date)) {
        const ta = a instanceof Date ? a.getTime() : typeof a === 'number' ? a : (a ? new Date(a).getTime() : null);
        const tb = b instanceof Date ? b.getTime() : typeof b === 'number' ? b : (b ? new Date(b).getTime() : null);
        a = ta; b = tb;
      } else {
        a = lc(a); b = lc(b);
      }
      if (ast.op === 'eq') return a === b || ((a === null || a === undefined || a === '') && b === null);
      if (ast.op === 'ne') return !(a === b || ((a === null || a === undefined || a === '') && b === null));
      if (a == null || b == null) return false;
      return ast.op === 'gt' ? a > b : ast.op === 'ge' ? a >= b : ast.op === 'lt' ? a < b : a <= b;
    }
  }
  return false;
}

PW.odata = { parseOData, isAdvancedOData, evalOData };

// Analyseur de fichiers PowerShell Data (.psd1 / .pssc / .psrc) pour JEA et manifestes de modules
function parsePsDataText(text) {
  const s = String(text || '');
  const out = {};
  const strField = k => {
    const m = new RegExp(`\\b${k}\\s*=\\s*['"]([^'"]*)['"]`, 'i').exec(s);
    return m ? m[1] : null;
  };
  const boolField = k => {
    const m = new RegExp(`\\b${k}\\s*=\\s*\\$(true|false)`, 'i').exec(s);
    return m ? m[1].toLowerCase() === 'true' : null;
  };
  const arrField = k => {
    const m = new RegExp(`\\b${k}\\s*=\\s*@?\\(([^)]*)\\)`, 'i').exec(s);
    if (m) return m[1].split(/[,;\n]/).map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    const m1 = new RegExp(`\\b${k}\\s*=\\s*['"]([^'"]+)['"]`, 'i').exec(s);
    return m1 ? [m1[1]] : [];
  };
  out.SchemaVersion = strField('SchemaVersion');
  out.GUID = strField('GUID');
  out.Author = strField('Author');
  out.SessionType = strField('SessionType');
  out.TranscriptDirectory = strField('TranscriptDirectory');
  out.RunAsVirtualAccount = boolField('RunAsVirtualAccount');
  out.RootModule = strField('RootModule');
  out.ModuleVersion = strField('ModuleVersion');
  out.VisibleCmdlets = arrField('VisibleCmdlets');
  out.VisibleFunctions = arrField('VisibleFunctions');
  out.VisibleExternalCommands = arrField('VisibleExternalCommands');
  out.FunctionsToExport = arrField('FunctionsToExport');
  // RoleDefinitions = @{ 'AURORA\GRP-JEA-Helpdesk' = @{ RoleCapabilities = 'Helpdesk' } }
  out.RoleDefinitions = {};
  const rdMatch = /RoleDefinitions\s*=\s*@\{([\s\S]*?)\}\s*(?:\r?\n|$|[A-Za-z])/i.exec(s + '\nEndMarker');
  if (rdMatch) {
    const blk = rdMatch[1] + '}';
    const entryRe = /['"]?([^'"=\s]+(?:[\s\\][^'"=]+)*)['"]?\s*=\s*@\{\s*RoleCapabilities\s*=\s*(?:@?\(([^)]*)\)|['"]([^'"]+)['"])\s*\}/gi;
    let em;
    while ((em = entryRe.exec(blk)) !== null) {
      const principal = em[1].trim().replace(/^['"]|['"]$/g, '');
      const caps = em[3] ? [em[3]] : (em[2] || '').split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
      out.RoleDefinitions[principal] = { RoleCapabilities: caps };
    }
  }
  return out;
}
PW.parsePsDataText = parsePsDataText;

// Politique d'exécution effective selon l'ordre de précédence officiel PowerShell :
// MachinePolicy > UserPolicy > Process > CurrentUser > LocalMachine
function effectiveExecutionPolicy(L, host) {
  const h = (L.hosts && L.hosts[host || 'ADM-QL01']) || L.hosts['ADM-QL01'];
  const ep = h.executionPolicy || {};
  for (const scope of ['MachinePolicy', 'UserPolicy', 'Process', 'CurrentUser', 'LocalMachine']) {
    if (ep[scope] && ep[scope] !== 'Undefined') return ep[scope];
  }
  return h.os.platform === 'Unix' ? 'Unrestricted' : 'RemoteSigned';
}
PW.effectiveExecutionPolicy = effectiveExecutionPolicy;

// Moteur CIM / WMI multi-serveurs (Win32_OperatingSystem, Win32_LogicalDisk, Win32_Service, Win32_ComputerSystem, Win32_BIOS)
function queryCimClass(L, hostName, className) {
  const key = Object.keys(L.hosts).find(k => k.toLowerCase() === String(hostName || 'ADM-QL01').toLowerCase().replace(/\.aurora\.local$|\.aurora-sport\.fr$/, ''));
  if (!key) return null;
  const h = L.hosts[key];
  const cn = String(className || '').toLowerCase();
  if (cn === 'win32_operatingsystem') {
    return [{
      __cim: 'Win32_OperatingSystem',
      PSComputerName: h.name,
      CSName: h.name,
      Caption: h.os.caption,
      Version: h.os.version,
      BuildNumber: String(h.os.build),
      SystemDirectory: 'C:\\Windows\\system32',
      Organization: 'Aurora Sport',
      RegisteredUser: 'Aurora IT',
      SerialNumber: '00454-' + thumbOf(h.name).slice(0, 5).replace(/[A-F]/g, '7') + '-00000-AA' + thumbOf(h.name).slice(5, 8).replace(/[A-F]/g, '3'),
      OSArchitecture: '64-bit',
      LastBootUpTime: new Date(h.os.lastBoot),
      TotalVisibleMemorySize: h.os.ramTotalGB * 1048576,
      FreePhysicalMemory: Math.round(h.os.ramFreeGB * 1048576),
    }];
  }
  if (cn === 'win32_logicaldisk') {
    const disks = [{
      __cim: 'Win32_LogicalDisk',
      PSComputerName: h.name,
      DeviceID: 'C:',
      DriveType: 3,
      VolumeName: 'OS',
      FileSystem: 'NTFS',
      Size: Math.round(h.os.diskTotalGB * 1073741824),
      FreeSpace: Math.round(h.os.diskFreeGB * 1073741824),
    }];
    if (h.name === 'SRV-FILE01') {
      disks.push({
        __cim: 'Win32_LogicalDisk',
        PSComputerName: h.name,
        DeviceID: 'D:',
        DriveType: 3,
        VolumeName: 'Shares-Aurora',
        FileSystem: 'NTFS',
        Size: Math.round(2048 * 1073741824),
        FreeSpace: Math.round(412 * 1073741824),
      });
    }
    return disks;
  }
  if (cn === 'win32_computersystem') {
    return [{
      __cim: 'Win32_ComputerSystem',
      PSComputerName: h.name,
      Name: h.name,
      Domain: PW.DOMAIN_DNS,
      PrimaryOwnerName: 'Aurora IT',
      Manufacturer: h.name === 'ADM-QL01' ? 'LENOVO' : 'Microsoft Corporation',
      Model: h.name === 'ADM-QL01' ? 'ThinkPad T14s Gen 5 PAW' : 'Virtual Machine (Hyper-V)',
      TotalPhysicalMemory: Math.round(h.os.ramTotalGB * 1073741824),
      NumberOfLogicalProcessors: h.os.ramTotalGB >= 32 ? 8 : 4,
    }];
  }
  if (cn === 'win32_bios') {
    return [{
      __cim: 'Win32_BIOS',
      PSComputerName: h.name,
      Manufacturer: h.name === 'ADM-QL01' ? 'LENOVO' : 'Microsoft Corporation',
      SMBIOSBIOSVersion: h.name === 'ADM-QL01' ? 'N42ET36W (1.18)' : 'Hyper-V UEFI Release v4.1',
      SerialNumber: 'AUR-' + thumbOf(h.name).slice(0, 8),
    }];
  }
  if (cn === 'win32_service') {
    return h.services.map(s => ({
      __cim: 'Win32_Service',
      PSComputerName: h.name,
      Name: s.Name,
      DisplayName: s.DisplayName,
      State: s.Status,
      StartMode: s.StartType === 'Automatic' ? 'Auto' : s.StartType,
      Status: 'OK',
      ProcessId: s.Status === 'Running' ? 1000 + (parseInt(thumbOf(h.name + s.Name).slice(0, 4), 16) % 8000) : 0,
      ExitCode: s.Status === 'Running' ? 0 : 1077,
      StartName: 'LocalSystem',
    }));
  }
  return [];
}
PW.queryCimClass = queryCimClass;

// Simulateur d'un test d'opérateur JEA (exécute une commande sous l'identité d'un membre du Service Desk sur un point JEA enregistré)
function simulateJeaCheck(L, hostName, configName, userSam, commandName) {
  const h = L.hosts[hostName];
  if (!h) return { ok: false, reason: 'HostNotFound' };
  const ep = h.remoting.endpoints[configName];
  if (!ep || !ep.enabled) return { ok: false, reason: 'EndpointNotRegistered' };
  if (ep.sessionType !== 'RestrictedRemoteServer') return { ok: false, reason: 'NotRestrictedRemoteServer' };
  if (!ep.runAsVirtualAccount) return { ok: false, reason: 'NoVirtualAccount' };
  // Vérifier que l'utilisateur appartient à un groupe autorisé dans RoleDefinitions
  const u = Q.adUser(L, userSam);
  if (!u) return { ok: false, reason: 'UserNotFound' };
  const userGroups = L.ad.groups.filter(g => g.members.some(dn => dn.toLowerCase() === u.dn.toLowerCase())).map(g => g.sam.toLowerCase());
  const rdefs = ep.roleDefinitions || {};
  let allowedCaps = [];
  for (const [prin, spec] of Object.entries(rdefs)) {
    const cleanP = prin.replace(/^AURORA\\/i, '').toLowerCase();
    if (cleanP === u.sam.toLowerCase() || userGroups.includes(cleanP)) {
      allowedCaps.push(...(spec.RoleCapabilities || []));
    }
  }
  if (!allowedCaps.length) return { ok: false, reason: 'AccessDenied' };
  // Collecter les cmdlets visibles depuis les fichiers .psrc connus sur l'hôte
  const visible = new Set(['exit-pssession', 'get-command', 'get-formatdata', 'get-help', 'measure-object', 'out-default', 'select-object']);
  for (const cap of allowedCaps) {
    const capInfo = h.jea[cap.toLowerCase()];
    if (capInfo && capInfo.VisibleCmdlets) {
      capInfo.VisibleCmdlets.forEach(c => visible.add(String(c).toLowerCase()));
    }
  }
  const cmdLc = String(commandName).toLowerCase();
  const allowed = Array.from(visible).some(pat => {
    if (pat.includes('*')) {
      const re = new RegExp('^' + pat.replace(/\*/g, '.*') + '$', 'i');
      return re.test(cmdLc);
    }
    return pat === cmdLc;
  });
  return { ok: allowed, reason: allowed ? 'Allowed' : 'CommandNotVisible', visible: Array.from(visible) };
}
PW.simulateJeaCheck = simulateJeaCheck;

// Documentation intégrée des cmdlets (partagée entre Get-Help dans engine.js et l'explorateur de référence dans console.js)
PW.CMD_DOCS = [
  { name: 'Get-Help', mod: 'Microsoft.PowerShell.Core', cat: 'Découverte', syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full] [-Detailed] [-Online]', desc: 'Affiche la documentation, la syntaxe, les paramètres et les exemples d\'une cmdlet ou d\'un concept PowerShell.', ex: ['Get-Help Get-ADUser -Examples', 'Get-Help Where-Object -Full'] },
  { name: 'Get-Command', mod: 'Microsoft.PowerShell.Core', cat: 'Découverte', syn: 'Get-Command [[-Name] <String>] [-Verb <String>] [-Noun <String>] [-Module <String>]', desc: 'Recherche les cmdlets, fonctions et alias chargés ou disponibles dans les modules installés.', ex: ['Get-Command -Verb Get -Noun AD*', 'Get-Command -Module Microsoft.Graph.Users'] },
  { name: 'Get-Member', mod: 'Microsoft.PowerShell.Utility', cat: 'Découverte', syn: 'Get-Member [[-Name] <String>] [-MemberType <PSMemberTypes>]', desc: 'Inspecte le type .NET exact (TypeName), les propriétés et les méthodes des objets qui traversent le pipeline.', ex: ['Get-Service | Get-Member', 'Get-ADUser thomas.dubois -Properties * | Get-Member -MemberType Property'] },
  { name: 'Where-Object', mod: 'Microsoft.PowerShell.Core', cat: 'Pipeline', syn: 'Where-Object [-Property] <String> -<Op> <Value>  |  Where-Object { <FilterScript> }', desc: 'Filtre les objets du pipeline selon une propriété ou un bloc de script utilisant $_ (ou $PSItem).', ex: ['Get-Service | Where-Object Status -eq "Stopped"', 'Get-Process | Where-Object { $_.WS -gt 200MB -and $_.CPU -gt 5 }'] },
  { name: 'Select-Object', mod: 'Microsoft.PowerShell.Utility', cat: 'Pipeline', syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Unique]', desc: 'Projette des propriétés choisies ou calculées (@{Name=...;Expression={...}}) ou extrait la valeur brute avec -ExpandProperty.', ex: ['Get-Process | Select-Object Name, Id, @{N="RAM_MB";E={[math]::Round($_.WS/1MB,1)}}', 'Get-ADGroupMember "GRP-IT-Infra" | Select-Object -ExpandProperty SamAccountName'] },
  { name: 'Sort-Object', mod: 'Microsoft.PowerShell.Utility', cat: 'Pipeline', syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', desc: 'Trie les objets selon une ou plusieurs propriétés typées (nombres, dates, chaînes) sans conversion texte préalable.', ex: ['Get-Process | Sort-Object WS -Descending | Select-Object -First 5'] },
  { name: 'ForEach-Object', mod: 'Microsoft.PowerShell.Core', cat: 'Pipeline', syn: 'ForEach-Object [-Process] <ScriptBlock> [-Begin <ScriptBlock>] [-End <ScriptBlock>]', desc: 'Exécute un traitement pour chaque objet reçu dans le pipeline.', ex: ['Import-Csv C:\\Scripts\\arrivants-decembre.csv | ForEach-Object { "$($_.Prenom).$($_.Nom)".ToLower() }'] },
  { name: 'Group-Object', mod: 'Microsoft.PowerShell.Utility', cat: 'Pipeline', syn: 'Group-Object [[-Property] <Object[]>] [-NoElement]', desc: 'Regroupe les objets partageant la même valeur de propriété et compte les occurrences (Count, Name, Group).', ex: ['Get-ADUser -Filter * -Properties Department | Group-Object Department -NoElement'] },
  { name: 'Measure-Object', mod: 'Microsoft.PowerShell.Utility', cat: 'Pipeline', syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]', desc: 'Calcule le nombre d\'éléments et des statistiques numériques sur une propriété.', ex: ['Get-Process | Measure-Object -Property WS -Sum -Average'] },
  { name: 'Format-Table', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', desc: 'Formate l\'affichage final en colonnes. Attention : produit des objets de mise en page, toujours le placer en fin de pipeline.', ex: ['Get-Service | Format-Table Name, Status, StartType -AutoSize'] },
  { name: 'Format-List', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'Format-List [[-Property] <Object[]>]', desc: 'Affiche chaque propriété d\'un objet sur une ligne dédiée (Format-List * montre toutes les propriétés chargées).', ex: ['Get-ADUser thomas.dubois -Properties * | Format-List Name, Enabled, LockedOut, LastLogonDate'] },
  { name: 'Export-Csv', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Encoding <String>]', desc: 'Sérialise des objets structurés dans un fichier CSV (sans en-tête #TYPE par défaut en PowerShell 7).', ex: ['Get-ADUser -Filter * -Properties Department | Select-Object Name, SamAccountName, Department | Export-Csv C:\\Reports\\users.csv -NoTypeInformation'] },
  { name: 'Import-Csv', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'Import-Csv [-Path] <String> [-Delimiter <Char>]', desc: 'Lit un fichier CSV et restitue chaque ligne sous forme de PSCustomObject doté des colonnes en propriétés.', ex: ['$rows = Import-Csv C:\\Scripts\\arrivants-decembre.csv'] },
  { name: 'ConvertTo-Html', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'ConvertTo-Html [[-Property] <Object[]>] [-Title <String>] [-Head <String>] [-PreContent <String>] [-PostContent <String>] [-Fragment]', desc: 'Transforme des objets PowerShell en page ou tableau HTML prêt pour un rapport d\'exploitation.', ex: ['Get-Service | Where-Object Status -eq "Stopped" | ConvertTo-Html -Title "Services arrêtés" | Set-Content C:\\Reports\\services.html'] },
  { name: 'ConvertTo-Json', mod: 'Microsoft.PowerShell.Utility', cat: 'Sortie & Export', syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]', desc: 'Sérialise les objets en JSON (profondeur par défaut : 2 ; penser à -Depth 5 sur des objets imbriqués).', ex: ['Get-MgContext | ConvertTo-Json -Depth 4'] },
  { name: 'Get-Service', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Get-Service [[-Name] <String[]>] [-ComputerName <String>]', desc: 'Récupère l\'état des services locaux (Status, StartType, Name, DisplayName).', ex: ['Get-Service WinRM, NTDS', 'Get-Service | Where-Object { $_.StartType -eq "Automatic" -and $_.Status -ne "Running" }'] },
  { name: 'Start-Service', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Start-Service [-Name] <String[]> [-PassThru] [-WhatIf]', desc: 'Démarre un ou plusieurs services arrêtés.', ex: ['Start-Service -Name AuroraErpBridge -PassThru'] },
  { name: 'Stop-Service', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Stop-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', desc: 'Arrête un ou plusieurs services en cours d\'exécution.', ex: ['Stop-Service -Name Spooler -Force -WhatIf'] },
  { name: 'Restart-Service', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Restart-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', desc: 'Redémarre proprement un service.', ex: ['Restart-Service -Name WinRM'] },
  { name: 'Set-Service', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Set-Service [-Name] <String> [-StartupType <Automatic|Manual|Disabled>] [-Status <Running|Stopped>] [-WhatIf]', desc: 'Modifie le mode de démarrage ou l\'état d\'un service.', ex: ['Set-Service -Name Spooler -StartupType Disabled'] },
  { name: 'Get-Process', mod: 'Microsoft.PowerShell.Management', cat: 'Système', syn: 'Get-Process [[-Name] <String[]>] [-Id <Int32[]>]', desc: 'Liste les processus actifs (Id, ProcessName, CPU, WS, Path).', ex: ['Get-Process | Sort-Object CPU -Descending | Select-Object -First 5'] },
  { name: 'Get-WinEvent', mod: 'Microsoft.PowerShell.Diagnostics', cat: 'Système', syn: 'Get-WinEvent [-FilterHashtable <Hashtable>] [-LogName <String>] [-MaxEvents <Int64>]', desc: 'Interroge les journaux d\'événements Windows modernes avec filtrage serveur haute performance (-FilterHashtable).', ex: ['Get-WinEvent -FilterHashtable @{ LogName="Security"; Id=4740 } -MaxEvents 10'] },
  { name: 'Get-CimInstance', mod: 'CimCmdlets', cat: 'Remoting & CIM', syn: 'Get-CimInstance [-ClassName] <String> [-ComputerName <String[]>] [-CimSession <CimSession[]>]', desc: 'Interroge les classes WMI/CIM (Win32_OperatingSystem, Win32_LogicalDisk, Win32_Service…) via WS-Man (port 5985/5986) au lieu de DCOM.', ex: ['Get-CimInstance -ClassName Win32_OperatingSystem -ComputerName SRV-AD01,SRV-FILE01'] },
  { name: 'New-PSSession', mod: 'Microsoft.PowerShell.Core', cat: 'Remoting & CIM', syn: 'New-PSSession [[-ComputerName] <String[]>] [-HostName <String[]>] [-UserName <String>] [-ConfigurationName <String>]', desc: 'Ouvre une session PowerShell distante persistante via WinRM (-ComputerName) ou SSH multi-OS (-HostName).', ex: ['$s = New-PSSession -ComputerName SRV-AD01, SRV-FILE01', '$linux = New-PSSession -HostName web01 -UserName quentin'] },
  { name: 'Invoke-Command', mod: 'Microsoft.PowerShell.Core', cat: 'Remoting & CIM', syn: 'Invoke-Command [-ComputerName <String[]>] [-Session <PSSession[]>] [-HostName <String[]>] [-ConfigurationName <String>] -ScriptBlock <ScriptBlock>', desc: 'Exécute un bloc de script en parallèle sur un ou plusieurs serveurs distants et rapatrie les objets désérialisés (avec PSComputerName).', ex: ['Invoke-Command -ComputerName SRV-AD01,SRV-FILE01,SRV-APP01 -ScriptBlock { Get-Service | Where-Object { $_.StartType -eq "Automatic" -and $_.Status -ne "Running" } }'] },
  { name: 'Enter-PSSession', mod: 'Microsoft.PowerShell.Core', cat: 'Remoting & CIM', syn: 'Enter-PSSession [-ComputerName <String>] [-Session <PSSession>] [-HostName <String>] [-ConfigurationName <String>]', desc: 'Bascule le prompt interactif vers un serveur distant (1-to-1). Quitter avec Exit-PSSession.', ex: ['Enter-PSSession -ComputerName SRV-AD01', 'Enter-PSSession -HostName web01 -UserName quentin'] },
  { name: 'Get-ExecutionPolicy', mod: 'Microsoft.PowerShell.Security', cat: 'Sécurité & JEA', syn: 'Get-ExecutionPolicy [-Scope <ExecutionPolicyScope>] [-List]', desc: 'Affiche la stratégie d\'exécution effective ou la table de précédence complète (-List).', ex: ['Get-ExecutionPolicy -List'] },
  { name: 'Set-ExecutionPolicy', mod: 'Microsoft.PowerShell.Security', cat: 'Sécurité & JEA', syn: 'Set-ExecutionPolicy [-ExecutionPolicy] <Policy> [-Scope <CurrentUser|LocalMachine|Process>] [-Force]', desc: 'Définit le garde-fou d\'exécution des scripts (AllSigned, RemoteSigned, Restricted, Bypass). Non opposable comme frontière de sécurité face à un attaquant, mais protège contre l\'exécution accidentelle de scripts non signés.', ex: ['Set-ExecutionPolicy -ExecutionPolicy AllSigned -Scope CurrentUser -Force'] },
  { name: 'Set-AuthenticodeSignature', mod: 'Microsoft.PowerShell.Security', cat: 'Sécurité & JEA', syn: 'Set-AuthenticodeSignature [-FilePath] <String> -Certificate <X509Certificate2>', desc: 'Signe numériquement un script .ps1/.psm1 avec un certificat CodeSigning et y appose le bloc # SIG #.', ex: ['$cert = Get-ChildItem Cert:\\CurrentUser\\My -CodeSigningCert | Select-Object -First 1', 'Set-AuthenticodeSignature -FilePath C:\\Scripts\\Audit.ps1 -Certificate $cert'] },
  { name: 'Get-AuthenticodeSignature', mod: 'Microsoft.PowerShell.Security', cat: 'Sécurité & JEA', syn: 'Get-AuthenticodeSignature [-FilePath] <String[]>', desc: 'Vérifie l\'intégrité cryptographique et la validité du certificat signataire d\'un script (Valid, HashMismatch, NotSigned…).', ex: ['Get-AuthenticodeSignature C:\\Scripts\\*.ps1'] },
  { name: 'Register-SecretVault', mod: 'Microsoft.PowerShell.SecretManagement', cat: 'Sécurité & JEA', syn: 'Register-SecretVault [-Name] <String> [-ModuleName] <String> [-DefaultVault]', desc: 'Enregistre un coffre local ou distant (SecretStore, KeePass, Azure Key Vault) dans SecretManagement.', ex: ['Register-SecretVault -Name AuroraVault -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault'] },
  { name: 'Set-Secret', mod: 'Microsoft.PowerShell.SecretManagement', cat: 'Sécurité & JEA', syn: 'Set-Secret [-Name] <String> [-Secret <Object>] [-SecureStringSecret <SecureString>] [-Vault <String>]', desc: 'Stocke un secret chiffré (clé API, mot de passe, PSCredential) dans le coffre sans jamais l\'écrire dans un script.', ex: ['Set-Secret -Name ErpApiKey -Secret "Ondalis-Prod-9f8e7d6c5b4a-SECRET!" -Vault AuroraVault'] },
  { name: 'Get-Secret', mod: 'Microsoft.PowerShell.SecretManagement', cat: 'Sécurité & JEA', syn: 'Get-Secret [-Name] <String> [-Vault <String>] [-AsPlainText]', desc: 'Récupère un secret depuis le coffre (renvoie un SecureString par défaut, ou la chaîne si -AsPlainText).', ex: ['$key = Get-Secret -Name ErpApiKey -AsPlainText'] },
  { name: 'New-PSSessionConfigurationFile', mod: 'Microsoft.PowerShell.Core', cat: 'Sécurité & JEA', syn: 'New-PSSessionConfigurationFile [-Path] <String> [-SessionType RestrictedRemoteServer] [-RunAsVirtualAccount] [-TranscriptDirectory <String>] [-RoleDefinitions <Hashtable>]', desc: 'Génère un fichier .pssc définissant un point de terminaison JEA (compte virtuel éphémère, transcription forcée, mappage groupes AD → rôles).', ex: ['New-PSSessionConfigurationFile -Path C:\\ProgramData\\JEAConfiguration\\AuroraHelpdesk.pssc -SessionType RestrictedRemoteServer -RunAsVirtualAccount -TranscriptDirectory C:\\Logs\\JEA -RoleDefinitions @{ "AURORA\\GRP-JEA-Helpdesk" = @{ RoleCapabilities = "Helpdesk" } }'] },
  { name: 'New-PSRoleCapabilityFile', mod: 'Microsoft.PowerShell.Core', cat: 'Sécurité & JEA', syn: 'New-PSRoleCapabilityFile [-Path] <String> [-VisibleCmdlets <Object[]>] [-VisibleFunctions <String[]>]', desc: 'Génère un fichier .psrc listant explicitement les seules cmdlets et paramètres autorisés pour un rôle JEA.', ex: ['New-PSRoleCapabilityFile -Path C:\\Scripts\\Modules\\AuroraJEA\\RoleCapabilities\\Helpdesk.psrc -VisibleCmdlets "Unlock-ADAccount","Get-ADUser","Restart-Service"'] },
  { name: 'Register-PSSessionConfiguration', mod: 'Microsoft.PowerShell.Core', cat: 'Sécurité & JEA', syn: 'Register-PSSessionConfiguration [-Name] <String> [-Path] <String> [-Force]', desc: 'Active un point de terminaison WinRM/JEA à partir de son fichier .pssc.', ex: ['Register-PSSessionConfiguration -Name AuroraHelpdesk -Path C:\\ProgramData\\JEAConfiguration\\AuroraHelpdesk.pssc -Force'] },
  { name: 'Get-ADUser', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Get-ADUser [-Identity <String> | -Filter <String>] [-SearchBase <String>] [-Properties <String[]>]', desc: 'Interroge les comptes utilisateurs Active Directory. Charge par défaut 10 propriétés de base ; utiliser -Properties Department,LastLogonDate,LockedOut… (éviter -Properties * en masse).', ex: ['Get-ADUser -Identity thomas.dubois -Properties LockedOut,LastLogonDate', 'Get-ADUser -Filter "Enabled -eq $true -and Department -eq \'Logistique\'" -Properties Department,City'] },
  { name: 'New-ADUser', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'New-ADUser [-Name] <String> -SamAccountName <String> -UserPrincipalName <String> [-Path <String>] [-Department <String>] [-Title <String>] [-AccountPassword <SecureString>] [-Enabled <Bool>] [-PassThru] [-WhatIf]', desc: 'Crée un nouvel utilisateur Active Directory dans l\'OU spécifiée par -Path.', ex: ['New-ADUser -Name "Camille Rousseau" -SamAccountName "camille.rousseau" -UserPrincipalName "camille.rousseau@aurora-sport.fr" -Path "OU=Logistique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local" -Department "Logistique" -Enabled $true -PassThru'] },
  { name: 'Set-ADUser', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Set-ADUser [-Identity] <ADUser> [-Department <String>] [-Title <String>] [-Description <String>] [-Manager <String>] [-City <String>] [-WhatIf]', desc: 'Met à jour les attributs d\'un utilisateur AD.', ex: ['Set-ADUser -Identity paul.mercier -Description "Désactivé audit 90j - 15/12/2026"'] },
  { name: 'Disable-ADAccount', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Disable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', desc: 'Désactive un compte utilisateur ou ordinateur Active Directory (supporte le pipeline et -WhatIf).', ex: ['Disable-ADAccount -Identity paul.mercier -WhatIf'] },
  { name: 'Enable-ADAccount', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Enable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', desc: 'Réactive un compte Active Directory désactivé.', ex: ['Enable-ADAccount -Identity paul.mercier'] },
  { name: 'Unlock-ADAccount', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Unlock-ADAccount [-Identity] <ADAccount> [-WhatIf]', desc: 'Déverrouille un compte AD bloqué suite à de mauvais mots de passe (événement 4740).', ex: ['Unlock-ADAccount -Identity thomas.dubois'] },
  { name: 'Move-ADObject', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Move-ADObject [-Identity] <ADObject> -TargetPath <String> [-PassThru] [-WhatIf]', desc: 'Déplace un objet AD (utilisateur, ordinateur) vers une autre Unité d\'Organisation (ex. quarantaine OU=Desactives).', ex: ['Get-ADUser paul.mercier | Move-ADObject -TargetPath "OU=Desactives,OU=Aurora,DC=aurora,DC=local"'] },
  { name: 'Search-ADAccount', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Search-ADAccount [-LockedOut] [-AccountInactive] [-AccountExpired] [-TimeSpan <TimeSpan>] [-UsersOnly] [-ComputersOnly] [-SearchBase <String>]', desc: 'Cmdlet spécialisée pour repérer rapidement les comptes verrouillés, expirés ou inactifs depuis X jours.', ex: ['Search-ADAccount -LockedOut -UsersOnly', 'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly'] },
  { name: 'Add-ADGroupMember', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Add-ADGroupMember [-Identity] <ADGroup> -Members <ADPrincipal[]> [-WhatIf]', desc: 'Ajoute un ou plusieurs comptes à un groupe de sécurité Active Directory (idempotent en script si testé).', ex: ['Add-ADGroupMember -Identity "GRP-Logistique" -Members "camille.rousseau"'] },
  { name: 'Get-ADGroupMember', mod: 'ActiveDirectory', cat: 'Active Directory', syn: 'Get-ADGroupMember [-Identity] <ADGroup> [-Recursive]', desc: 'Liste les membres directs (ou imbriqués avec -Recursive) d\'un groupe AD.', ex: ['Get-ADGroupMember -Identity "Domain Admins"'] },
  { name: 'Connect-MgGraph', mod: 'Microsoft.Graph.Authentication', cat: 'Microsoft Graph', syn: 'Connect-MgGraph [-Scopes <String[]>] [-TenantId <String>] [-NoWelcome]', desc: 'Ouvre une session Microsoft Graph avec les portées (Scopes) déléguées demandées selon le moindre privilège.', ex: ['Connect-MgGraph -Scopes "User.ReadWrite.All","Group.ReadWrite.All","Organization.Read.All" -NoWelcome'] },
  { name: 'Get-MgContext', mod: 'Microsoft.Graph.Authentication', cat: 'Microsoft Graph', syn: 'Get-MgContext', desc: 'Affiche le compte connecté, le TenantId, le type d\'authentification et la liste exacte des Scopes accordés.', ex: ['(Get-MgContext).Scopes'] },
  { name: 'Get-MgUser', mod: 'Microsoft.Graph.Users', cat: 'Microsoft Graph', syn: 'Get-MgUser [-UserId <String>] [-Filter <String>] [-All] [-Top <Int32>] [-Property <String[]>] [-ConsistencyLevel eventual] [-CountVariable <String>]', desc: 'Récupère les utilisateurs Entra ID via REST Graph. Toujours préciser -All pour paginer au-delà de 100 et -Property pour charger AssignedLicenses, Department, UsageLocation ou SignInActivity.', ex: ['Get-MgUser -Filter "department eq \'Événementiel\'" -All -Property Id,DisplayName,UserPrincipalName,Department,UsageLocation,AssignedLicenses'] },
  { name: 'Update-MgUser', mod: 'Microsoft.Graph.Users', cat: 'Microsoft Graph', syn: 'Update-MgUser -UserId <String> [-UsageLocation <String>] [-Department <String>] [-JobTitle <String>] [-AccountEnabled[:$false]]', desc: 'Met à jour un utilisateur Entra ID (ex. définir UsageLocation = "FR" avant d\'attribuer une licence M365).', ex: ['Update-MgUser -UserId ines.kader@aurora-sport.fr -UsageLocation "FR"'] },
  { name: 'Set-MgUserLicense', mod: 'Microsoft.Graph.Users.Actions', cat: 'Microsoft Graph', syn: 'Set-MgUserLicense -UserId <String> -AddLicenses <Hashtable[]> -RemoveLicenses <String[]>', desc: 'Attribue ou retire des licences SKU Microsoft 365 (exige un UsageLocation ISO-2 valide et User.ReadWrite.All).', ex: ['Set-MgUserLicense -UserId ines.kader@aurora-sport.fr -AddLicenses @(@{ SkuId = "05e9a617-0261-4cee-bb44-138d3ef5d965" }) -RemoveLicenses @()'] },
  { name: 'Get-MgSubscribedSku', mod: 'Microsoft.Graph.Identity.DirectoryManagement', cat: 'Microsoft Graph', syn: 'Get-MgSubscribedSku', desc: 'Liste les abonnements de licences du tenant (SkuPartNumber, SkuId, ConsumedUnits, PrepaidUnits.Enabled).', ex: ['Get-MgSubscribedSku | Select-Object SkuPartNumber, SkuId, ConsumedUnits, @{N="Total";E={$_.PrepaidUnits.Enabled}}'] },
  { name: 'New-MgGroup', mod: 'Microsoft.Graph.Groups', cat: 'Microsoft Graph', syn: 'New-MgGroup -DisplayName <String> -MailEnabled:$false -MailNickname <String> -SecurityEnabled [-GroupTypes <String[]>] [-MembershipRule <String>] [-MembershipRuleProcessingState "On"]', desc: 'Crée un groupe de sécurité ou dynamique dans Entra ID.', ex: ['New-MgGroup -DisplayName "GRP-Evenementiel" -MailEnabled:$false -MailNickname "grp-evenementiel" -SecurityEnabled -GroupTypes @("DynamicMembership") -MembershipRule \'user.department -eq "Événementiel"\' -MembershipRuleProcessingState "On"'] },
  { name: 'Register-ScheduledTask', mod: 'ScheduledTasks', cat: 'Planification', syn: 'Register-ScheduledTask [-TaskName] <String> [-TaskPath <String>] -Action <CimInstance> -Trigger <CimInstance> [-Principal <CimInstance>] [-User <String>] [-Force]', desc: 'Enregistre une tâche planifiée Windows exécutant pwsh.exe de manière autonome (SYSTEM ou gMSA).', ex: ['$act = New-ScheduledTaskAction -Execute "pwsh.exe" -Argument "-NoProfile -NonInteractive -File C:\\Scripts\\Invoke-MorningHealth.ps1"', '$trg = New-ScheduledTaskTrigger -Daily -At "06:30"', '$prn = New-ScheduledTaskPrincipal -UserId "NT AUTHORITY\\SYSTEM" -LogonType ServiceAccount -RunLevel Highest', 'Register-ScheduledTask -TaskName "Aurora-MorningHealth" -TaskPath "\\Aurora\\" -Action $act -Trigger $trg -Principal $prn -Force'] },
];

// ===================================================================== snapshot / restore
function snapshot(L) {
  const clean = {
    now: L.now,
    t0: L.t0,
    me: L.me,
    hosts: L.hosts,
    ad: L.ad,
    entra: L.entra,
    graph: L.graph,
    vaults: L.vaults,
    certs: L.certs,
    ev: L.ev,
    seen: L.seen,
    ui: L.ui,
    psVars: L.psVars || {},
    psFuncs: L.psFuncs || {},
    psHistory: L.psHistory || [],
  };
  return JSON.stringify(clean);
}

function restoreInto(L, snap) {
  const data = typeof snap === 'string' ? JSON.parse(snap) : snap;
  if (!data) return L;
  for (const k of ['now', 't0', 'me', 'hosts', 'ad', 'entra', 'graph', 'vaults', 'certs', 'ev', 'seen', 'ui', 'psVars', 'psFuncs', 'psHistory']) {
    if (data[k] !== undefined) L[k] = clone(data[k]);
  }
  L.R = {};
  return L;
}

PW.buildBase = buildBase;
PW.snapshot = snapshot;
PW.restoreInto = restoreInto;

})(typeof window !== 'undefined' ? window : globalThis);
