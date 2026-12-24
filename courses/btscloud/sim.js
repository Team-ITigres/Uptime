/* Uptime · Cloud et conteneurs (BTS SIO SISR) — modèle sans affichage. 1. le fournisseur de cloud (groupes de ressources, réseau,
   filtrage, machines, disques, tarifs, facture) ; 2. les machines d'Aurora et celles qu'elle loue ; 3. la joignabilité d'un service.
   Le portail (console*.js), le terminal (engine*.js) et les objectifs des missions lisent et modifient ce même état. */
(function (G) {
'use strict';
const X = G.BCL = {};
// =====================================================================================  outils
function h32(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function fmix(h) { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
function hex(s, n) { let o = '', k = 0, x = h32(s); while (o.length < n) { x = fmix(x + Math.imul(++k, 0x9e3779b9)); o += x.toString(16).padStart(8, '0'); } return o.slice(0, n); }
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
function dAgo(sec) { // go-units HumanDuration, utilisé par docker ps
  sec = Math.max(0, Math.floor(sec));
  if (sec < 1) return 'Less than a second';
  if (sec === 1) return '1 second';
  if (sec < 60) return sec + ' seconds';
  const m = Math.round(sec / 60);
  if (m === 1) return 'About a minute';
  if (m < 60) return m + ' minutes';
  const h = Math.round(sec / 3600);
  if (h === 1) return 'About an hour';
  if (h < 48) return h + ' hours';
  const d = Math.round(sec / 86400);
  if (d < 14) return d + ' days';
  return Math.round(d / 7) + ' weeks';
}
function dSize(mb) { // tailles décimales façon docker images (kB, MB, GB)
  const b = mb * 1e6;
  if (b < 1e3) return Math.round(b) + 'B';
  if (b < 1e6) return +(b / 1e3).toPrecision(3) + 'kB';
  if (b < 1e9) return +(b / 1e6).toPrecision(3) + 'MB';
  return +(b / 1e9).toPrecision(3) + 'GB';
}
function table(rows, gap = 3) { // colonnes alignées façon kubectl (tabwriter)
  if (!rows.length) return '';
  const w = []; rows.forEach(r => r.forEach((c, i) => { w[i] = Math.max(w[i] || 0, String(c).length); }));
  return rows.map(r => r.map((c, i) => i === r.length - 1 ? String(c) : String(c).padEnd(w[i] + gap)).join('')).join('\n');
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8(s) { const o = []; for (const ch of String(s)) { let c = ch.codePointAt(0); if (c < 0x80) o.push(c); else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return o; }
function b64e(s) { const b = utf8(s); let o = ''; for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0); o += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < b.length ? B64[n >> 6 & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '='); } return o; }
X.util = { h32, hex, clone, isObj, dAgo, dSize, table, b64e };

function norm(p, cwd) {
  if (!p) return cwd;
  if (p === '~' || p.startsWith('~/')) p = '/home/alternant' + p.slice(1);
  if (!p.startsWith('/')) p = (cwd === '/' ? '' : cwd) + '/' + p;
  const out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return '/' + out.join('/');
}
const parent = p => p === '/' ? '/' : (p.slice(0, p.lastIndexOf('/')) || '/');
const base = p => p.slice(p.lastIndexOf('/') + 1);
const H = (L, host) => L.hosts[host];
const fsGet = (L, host, p) => H(L, host).fs[p];
function fsRead(L, host, p) { const e = fsGet(L, host, p); return e && !e.dir ? e.c : null; }
function fsWrite(L, host, p, c, append) {
  const fs = H(L, host).fs;
  if (!fs[parent(p)] || !fs[parent(p)].dir) return 'nodir';
  if (fs[p] && fs[p].dir) return 'isdir';
  fs[p] = { c: append && fs[p] ? fs[p].c + c : c, mode: fs[p] ? fs[p].mode : 0o644, t: L.clock };
  return null;
}
function fsList(L, host, dir) {
  const fs = H(L, host).fs, pre = dir === '/' ? '/' : dir + '/';
  return Object.keys(fs).filter(k => k !== dir && k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => k.slice(pre.length)).sort();
}
function fsSize(L, host, p) { // Mo
  const fs = H(L, host).fs, e = fs[p]; if (!e) return 0;
  if (!e.dir) return e.c.length / 1e6;
  return Object.keys(fs).filter(k => k.startsWith(p + '/') && !fs[k].dir).reduce((a, k) => a + fs[k].c.length / 1e6, 0);
}
X.fs = { norm, parent, base, get: fsGet, read: fsRead, write: fsWrite, list: fsList, size: fsSize };

// =====================================================================================  adresses et préfixes (IPv4)
const ip2n = s => { const p = String(s).trim().split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0); };
const n2ip = n => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join('.');
function cidr(s) { const m = String(s == null ? '' : s).trim().match(/^([\d.]+)(?:\/(\d{1,2}))?$/); if (!m) return null; const n = ip2n(m[1]), bits = m[2] == null ? 32 : +m[2]; if (n == null || bits > 32) return null; const size = 2 ** (32 - bits), first = Math.floor(n / size) * size; return { first, last: first + size - 1, size, bits, ok: first === n, text: n2ip(first) + '/' + bits }; }
const inC = (ip, c) => { const k = cidr(c), n = ip2n(ip); return !!k && n != null && n >= k.first && n <= k.last; };
const within = (a, b) => { const x = cidr(a), y = cidr(b); return !!x && !!y && x.first >= y.first && x.last <= y.last; };
const overlap = (a, b) => { const x = cidr(a), y = cidr(b); return !!x && !!y && x.first <= y.last && y.first <= x.last; };
X.ip = { ip2n, n2ip, cidr, inC, within, overlap };

// =====================================================================================  catalogue du fournisseur (tarifs d'exercice, hors taxes)
const TENANT = { name: 'Aurora', domain: 'aurora-sport.fr', sub: 'Aurora - Projets', subId: '7c1f0b52-3a8e-4d61-9b0a-5e2c77d0a914', tid: 'f3a8c2d1-6b4e-4c7a-9e21-5d0b7a3c8e14', user: 'alternant@aurora-sport.fr' };
const REGIONS = { francecentral: ['France Central', 'région parisienne', 'Union européenne'], francesouth: ['France South', 'Marseille', 'Union européenne'], westeurope: ['West Europe', 'Pays-Bas', 'Union européenne'], northeurope: ['North Europe', 'Irlande', 'Union européenne'], swedencentral: ['Sweden Central', 'Gävle, Suède', 'Union européenne'], uksouth: ['UK South', 'Londres', 'Royaume-Uni'], eastus: ['East US', 'Virginie', 'États-Unis'] };
const SIZES = { // prix à l'heure en euros, arrondis pour l'exercice
  Standard_B2ts_v2: { cpu: 2, mem: 1, h: 0.011, note: 'petits besoins, très peu de mémoire' }, Standard_B2ls_v2: { cpu: 2, mem: 4, h: 0.045, note: 'un petit site, une petite base' }, Standard_B2s_v2: { cpu: 2, mem: 8, h: 0.09, note: 'charge irrégulière, plus de mémoire' },
  Standard_B4ls_v2: { cpu: 4, mem: 8, h: 0.17, note: 'charge irrégulière, plus de calcul' }, Standard_D2s_v5: { cpu: 2, mem: 8, h: 0.115, note: 'charge continue' }, Standard_D4s_v5: { cpu: 4, mem: 16, h: 0.23, note: 'charge continue, serveur moyen' }, Standard_D8s_v5: { cpu: 8, mem: 32, h: 0.46, note: 'charge continue, gros serveur' },
};
const IMAGES = { Ubuntu2404: { urn: 'Canonical:ubuntu-24_04-lts:server:latest', name: 'Ubuntu Server 24.04 LTS', os: 'Linux' }, Debian13: { urn: 'Debian:debian-13:13-gen2:latest', name: 'Debian 13', os: 'Linux' }, Win2025Datacenter: { urn: 'MicrosoftWindowsServer:WindowsServer:2025-datacenter-g2:latest', name: 'Windows Server 2025 Datacenter', os: 'Windows', h: 0.085 } };
const DISK = g => g <= 32 ? 2.4 : g <= 64 ? 4.8 : g <= 128 ? 9.6 : g <= 256 ? 19.2 : 38.4;
const PIP_M = 3.36, HM = 730, EGRESS = { free: 100, gb: 0.08 };
const TYPES = { vnet: ['Microsoft.Network/virtualNetworks', 'Réseau virtuel', 'net', 'g'], nsg: ['Microsoft.Network/networkSecurityGroups', 'Groupe de sécurité réseau', 'wall', 'b'], pip: ['Microsoft.Network/publicIPAddresses', 'Adresse IP publique', 'globe', 'b'], nic: ['Microsoft.Network/networkInterfaces', 'Interface réseau', 'nic', 'g'], vm: ['Microsoft.Compute/virtualMachines', 'Machine virtuelle', 'vm', 'b'], disk: ['Microsoft.Compute/disks', 'Disque', 'disk', 'b'], asp: ['Microsoft.Web/serverfarms', 'Plan App Service', 'cols', 'b'], web: ['Microsoft.Web/sites', 'App Service', 'globe', 'g'] };
Object.assign(X, { TENANT, REGIONS, SIZES, IMAGES, TYPES, DISK, PIP_M, HM, EGRESS });
class Err extends Error { constructor(code, msg, aide) { super(msg); this.code = code; this.aide = aide; } }
X.Err = Err; const fail = (c, m, a) => { throw new Err(c, m, a); };
const lc = s => String(s == null ? '' : s).toLowerCase(), same = (a, b) => lc(a) === lc(b);

// recherche
const rgOf = (L, n) => L.d.rgs.find(g => same(g.name, n)) || null;
const res = (L, type, name, rg) => L.d.res.find(r => r.type === type && same(r.name, name) && (!rg || same(r.rg, rg))) || null;
const all = (L, type) => L.d.res.filter(r => r.type === type);
const needRg = (L, n) => rgOf(L, n) || fail('ResourceGroupNotFound', `Resource group '${n}' could not be found.`, 'ce groupe de ressources n\'existe pas. Vérifie le nom, ou crée-le d\'abord.');
const armId = r => r.type ? `/subscriptions/${TENANT.subId}/resourceGroups/${r.rg}/providers/${TYPES[r.type][0]}/${r.name}` : `/subscriptions/${TENANT.subId}/resourceGroups/${r.name}`;
const need = (L, type, name, rg) => { needRg(L, rg); return res(L, type, name, rg) || fail('ResourceNotFound', `The Resource '${TYPES[type][0]}/${name}' under resource group '${rg}' was not found. For more details please go to https://aka.ms/ARMResourceNotFoundFix`, 'cette ressource n\'existe pas dans ce groupe. « az resource list -o table » montre ce qui existe.'); };
const nicOf = (L, vm) => res(L, 'nic', vm.p.nic, vm.rg), pipOf = (L, vm) => { const n = nicOf(L, vm); return n && n.p.pip ? res(L, 'pip', n.p.pip, n.rg) : null; };
const vmByIp = (L, ip) => all(L, 'vm').find(v => { const p = pipOf(L, v); return p && p.p.ip === ip; }) || null;
Object.assign(X, { rgOf, res, all, armId, nicOf, pipOf, vmByIp, lc, same });

// journal : L.ev pour les objectifs d'observation, L.d.act pour la page « Journal d'activité »
const ev = (L, t, o) => { L.ev.push(Object.assign({ t }, o || {})); if (L.ev.length > 600) L.ev.splice(0, 100); };
const act = (L, op, name, st) => { L.d.act.unshift({ op, name, st: st || 'Réussi', t: L.clock, who: L.d.login ? TENANT.user : '' }); L.d.act.splice(60); };
X.ev = ev;
const NAME = { vm: /^[A-Za-z0-9]([A-Za-z0-9-]{0,62}[A-Za-z0-9])?$/, def: /^[A-Za-z0-9]([A-Za-z0-9._-]{0,78}[A-Za-z0-9_])?$/ };
const okName = (n, k) => (NAME[k] || NAME.def).test(n || '') || fail('InvalidResourceName', `Resource name ${n || "''"} is invalid. The name can be up to 80 characters long. It must begin with a word character, and it must end with a word character or with '_'.`, 'un nom de ressource n\'a ni espace ni accent : lettres, chiffres, tirets.');
const okReg = r => REGIONS[r] || fail('LocationNotAvailableForResourceType', `The provided location '${r}' is not available for resource type. List of available regions for the resource type is '${Object.keys(REGIONS).join(',')}'.`, 'les régions s\'écrivent en minuscules, sans espace : francecentral.');
function add(L, type, rg, name, region, p, tags) { const g = needRg(L, rg); okName(name, type); region = region || g.region; okReg(region); const old = res(L, type, name, rg); if (old) { Object.assign(old.p, p); if (tags) old.tags = tags; return old; } const r = { type, rg: g.name, name, region, tags: tags || {}, t: L.clock, p }; L.d.res.push(r); return r; }
const auth = L => L.d.login || fail('NotLoggedIn', 'Please run \'az login\' to setup account.', 'tape « az login » pour t\'identifier.');

const OP = {
  login(L) { L.d.login = true; ev(L, 'login-az'); },
  rgCreate(L, o) { auth(L); if (!/^[\p{L}0-9._()-]{1,89}[\p{L}0-9_()-]$/u.test(o.name || '')) fail('InvalidResourceGroup', `The provided resource group name '${o.name || ''}' has these invalid characters. The name can only be a letter, digit, '-', '.', '(', ')' or '_'.`, 'pas d\'espace dans le nom.'); okReg(o.region); const g = rgOf(L, o.name); if (g) { if (g.region !== o.region) fail('InvalidResourceGroupLocation', `Invalid resource group location '${o.region}'. The Resource group already exists in location '${g.region}'.`, 'un groupe ne change pas de région après sa création.'); if (o.tags) g.tags = o.tags; return g; } const n = { name: o.name, region: o.region, tags: o.tags || {}, t: L.clock }; L.d.rgs.push(n); act(L, 'Mettre à jour le groupe de ressources', n.name); ev(L, 'rg-create', { name: n.name }); return n; },
  rgDelete(L, name) { auth(L); const g = needRg(L, name); const gone = L.d.res.filter(r => same(r.rg, g.name)); gone.filter(r => r.type === 'vm').forEach(v => { delete L.hosts['vm:' + v.name]; delete L.docker['vm:' + v.name]; }); L.d.res = L.d.res.filter(r => !same(r.rg, g.name)); L.d.rgs = L.d.rgs.filter(x => x !== g); act(L, 'Supprimer le groupe de ressources', g.name); ev(L, 'rg-delete', { name: g.name, n: gone.length }); return gone.length; },
  vnetCreate(L, o) { auth(L); (o.space || []).forEach(s => { const c = cidr(s); if (!c || !c.ok) fail('InvalidAddressPrefixFormat', `Address prefix ${s} of resource ${o.name} is not formatted correctly. It should follow CIDR notation, for example 10.0.0.0/24.`, 'le préfixe doit commencer sur une adresse de réseau : 10.60.0.0/16, pas 10.60.0.5/16.'); }); const v = add(L, 'vnet', o.rg, o.name, o.region, { space: o.space, subnets: [] }, o.tags); act(L, 'Créer ou mettre à jour un réseau virtuel', v.name); ev(L, 'vnet-create', { name: v.name }); (o.subnets || []).forEach(s => OP.subnetSet(L, v, s)); return v; },
  subnetSet(L, v, s) { auth(L); const old = v.p.subnets.find(x => same(x.name, s.name)); if (s.prefix) { const c = cidr(s.prefix); if (!c || !c.ok) fail('InvalidAddressPrefixFormat', `Address prefix ${s.prefix} of resource ${s.name} is not formatted correctly. It should follow CIDR notation, for example 10.0.0.0/24.`, 'écris le réseau et son masque : 10.60.1.0/24.'); if (!v.p.space.some(x => within(s.prefix, x))) fail('NetcfgSubnetRangeOutsideVnet', `Subnet '${s.name}' is not valid because its IP address range is outside the IP address range of virtual network '${v.name}'.`, `le sous-réseau doit tenir dans ${v.p.space.join(', ')}.`); const h = v.p.subnets.find(x => x !== old && overlap(x.prefix, s.prefix)); if (h) fail('NetcfgSubnetRangesOverlap', `Subnet '${s.name}' is not valid because its IP address range overlaps with that of an existing subnet in virtual network '${v.name}'.`, `« ${h.name} » occupe déjà ${h.prefix}.`); } else if (!old) fail('MissingArgument', 'the following arguments are required: --address-prefixes'); okName(s.name); if (s.nsg && !res(L, 'nsg', s.nsg, v.rg)) need(L, 'nsg', s.nsg, v.rg); const n = old || { name: s.name, nsg: null }; if (s.prefix) n.prefix = s.prefix; if (s.nsg !== undefined) n.nsg = s.nsg || null; if (!old) v.p.subnets.push(n); act(L, 'Créer ou mettre à jour un sous-réseau', `${v.name}/${n.name}`); ev(L, 'subnet', { name: n.name }); return n; },
  subnetDelete(L, v, name) { auth(L); const u = all(L, 'nic').find(n => same(n.p.vnet, v.name) && same(n.p.subnet, name)); if (u) fail('InUseSubnetCannotBeDeleted', `Subnet ${name} is in use by ${armId(u)}/ipConfigurations/ipconfig1 and cannot be deleted.`, 'une carte réseau y est encore branchée.'); v.p.subnets = v.p.subnets.filter(s => !same(s.name, name)); act(L, 'Supprimer un sous-réseau', `${v.name}/${name}`); },
  nsgCreate(L, o) { auth(L); const g = res(L, 'nsg', o.name, o.rg) || add(L, 'nsg', o.rg, o.name, o.region, { rules: [] }, o.tags); act(L, 'Créer ou mettre à jour un groupe de sécurité réseau', g.name); ev(L, 'nsg-create', { name: g.name }); return g; },
  ruleSet(L, g, r) { auth(L); if (!r.name) fail('MissingArgument', 'the following arguments are required: --name/-n'); if (!(r.prio >= 100 && r.prio <= 4096)) fail('SecurityRuleInvalidPriority', `Security rule has invalid Priority. Value provided: ${r.prio || 0} Allowed range 100-4096.`, 'la priorité est un nombre de 100 à 4096.'); const dir = r.dir || 'Inbound', o = g.p.rules.find(x => !same(x.name, r.name) && x.prio === r.prio && x.dir === dir); if (o) fail('SecurityRuleConflict', `Security rule ${r.name} conflicts with rule ${o.name}. Rules cannot have the same Priority and Direction. To learn more, see aka.ms/nsgrules.`, 'deux règles ne peuvent pas porter le même numéro.'); const src = r.src || '*'; if (!/^(\*|Any|Internet|VirtualNetwork|AzureLoadBalancer)$/i.test(src) && !src.split(',').every(s => cidr(s.trim()))) fail('SecurityRuleInvalidAddressPrefix', `Security rule has invalid Address prefix. Value provided: ${src}`, 'une source est une adresse, un réseau (198.51.100.10/32), Internet ou *.'); if (!/^(\*|\d{1,5}(-\d{1,5})?(,\s*\d{1,5}(-\d{1,5})?)*)$/.test(String(r.port || '*'))) fail('SecurityRuleInvalidPortRange', `Security rule has invalid Port range. Value provided: ${r.port}. Value should be an integer OR integer range with '-' delimiter. Valid range 0-65535.`); const n = { name: r.name, prio: +r.prio, dir, access: r.access || 'Allow', proto: r.proto || '*', src, port: String(r.port || '*').replace(/\s/g, ''), desc: r.desc || '' }; g.p.rules = g.p.rules.filter(x => !same(x.name, r.name)).concat(n).sort((a, b) => a.prio - b.prio); act(L, 'Créer ou mettre à jour une règle de sécurité', `${g.name}/${n.name}`); ev(L, 'rule', { nsg: g.name, name: n.name }); return n; },
  ruleDel(L, g, name) { auth(L); if (!g.p.rules.some(x => same(x.name, name))) fail('ResourceNotFound', `Rule '${name}' was not found.`); g.p.rules = g.p.rules.filter(x => !same(x.name, name)); act(L, 'Supprimer une règle de sécurité', `${g.name}/${name}`); ev(L, 'rule-del', { nsg: g.name, name }); },
  pipCreate(L, o) { auth(L); const p = res(L, 'pip', o.name, o.rg) || add(L, 'pip', o.rg, o.name, o.region, { ip: '203.0.113.' + (40 + L.d.seq++), sku: 'Standard' }, o.tags); act(L, 'Créer ou mettre à jour une adresse IP publique', p.name); return p; },
  vmCreate(L, o) {
    auth(L); const g = needRg(L, o.rg); if (!NAME.vm.test(o.name || '')) fail('InvalidParameter', `The specified computer name '${o.name || ''}' is not valid.`, 'lettres, chiffres et tirets seulement.'); if (res(L, 'vm', o.name, g.name)) fail('PropertyChangeNotAllowed', `Changing property 'osProfile' is not allowed.`, 'une machine porte déjà ce nom dans ce groupe.'); const S = SIZES[o.size]; if (!S) fail('InvalidParameter', `The value ${o.size} provided for the VM size is not valid. The valid sizes in the current region are: ${Object.keys(SIZES).join(', ')}.`, 'respecte les majuscules : Standard_B2ls_v2.'); const I = IMAGES[o.image]; if (!I) fail('ImageNotFound', `Invalid image "${o.image}". Use a valid image URN, custom image name, custom image id, VHD blob URI, or pick an image from ['CentOS85Gen2', 'Debian11', 'Ubuntu2204', 'Ubuntu2404', 'Win2022Datacenter', 'Win2025Datacenter'].`, 'dans ce cours : Ubuntu2404.');
    const region = o.region || g.region; okReg(region); if (I.os === 'Linux' && !o.key && !o.pwd) fail('InvalidParameter', 'An RSA or Ed25519 key file or key value must be supplied to SSH Key Value.', 'donne ta clé publique.'); let v = null, sn = null;
    if (o.vnet) { v = res(L, 'vnet', o.vnet, g.name) || need(L, 'vnet', o.vnet, g.name); if (v.region !== region) fail('InvalidResourceReference', `Resource ${armId(v)} referenced by resource ${o.name}VMNic was not found. Please make sure that the referenced resource exists, and that both resources are in the same region.`, 'la machine et son réseau doivent être dans la même région.'); sn = v.p.subnets.find(s => same(s.name, o.subnet)); if (!sn) fail('InvalidResourceReference', `Resource ${armId(v)}/subnets/${o.subnet || ''} referenced by resource ${o.name}VMNic was not found.`, `sous-réseaux de ${v.name} : ${v.p.subnets.map(s => s.name).join(', ') || 'aucun'}.`); }
    else { v = OP.vnetCreate(L, { rg: g.name, name: o.name + 'VNET', region, space: ['10.0.0.0/16'], subnets: [{ name: o.name + 'Subnet', prefix: '10.0.0.0/24' }] }); sn = v.p.subnets[0]; }
    let ng = null; if (o.nsg === undefined) { ng = OP.nsgCreate(L, { rg: g.name, name: o.name + 'NSG', region }); OP.ruleSet(L, ng, { name: 'default-allow-ssh', prio: 1000, port: '22', proto: 'Tcp', src: '*' }); } else if (o.nsg) ng = res(L, 'nsg', o.nsg, g.name) || need(L, 'nsg', o.nsg, g.name);
    const pip = o.pip === false ? null : OP.pipCreate(L, { rg: g.name, name: typeof o.pip === 'string' && o.pip ? o.pip : o.name + (o.portal ? '-ip' : 'PublicIP'), region, tags: o.tags }); const c = cidr(sn.prefix); let k = 4; const used = all(L, 'nic').map(n => n.p.ip); while (used.includes(n2ip(c.first + k))) k++;
    const nic = add(L, 'nic', g.name, o.name + (o.portal ? '-nic' : 'VMNic'), region, { vnet: v.name, subnet: sn.name, nsg: ng ? ng.name : null, pip: pip ? pip.name : null, ip: n2ip(c.first + k), vm: o.name }, o.tags); if (pip) pip.p.nic = nic.name;
    const dk = add(L, 'disk', g.name, `${o.name}_OsDisk_1_${hex(o.name + 'disk', 32)}`, region, { gb: I.os === 'Windows' ? 128 : o.gb || 30, sku: 'StandardSSD_LRS', vm: o.name }, o.tags); const vm = add(L, 'vm', g.name, o.name, region, { size: o.size, image: o.image, admin: o.admin || 'azureuser', key: o.key || null, power: 'running', nic: nic.name, disk: dk.name }, o.tags);
    if (I.os === 'Linux') L.hosts['vm:' + vm.name] = X.cloudHost(L, vm); act(L, 'Créer ou mettre à jour une machine virtuelle', vm.name); ev(L, 'vm-create', { name: vm.name }); return vm;
  },
  vmPower(L, vm, a) { auth(L); const h = L.hosts['vm:' + vm.name], was = vm.p.power, to = { start: 'running', restart: 'running', stop: 'stopped', deallocate: 'deallocated' }[a]; if (a === 'restart' && was !== 'running') fail('OperationNotAllowed', `Cannot restart VM '${vm.name}' because it is not running.`); vm.p.power = to; if (h && (was === 'running') !== (to === 'running') || a === 'restart') { if (to === 'running' && h) { h.boots++; X.hostBoot(L, 'vm:' + vm.name); } } act(L, { start: 'Démarrer la machine virtuelle', restart: 'Redémarrer la machine virtuelle', stop: 'Mettre hors tension la machine virtuelle', deallocate: 'Désallouer la machine virtuelle' }[a], vm.name); ev(L, 'power', { name: vm.name, a }); },
  vmResize(L, vm, size) { auth(L); if (!SIZES[size]) fail('InvalidParameter', `The value ${size} provided for the VM size is not valid.`, `tailles proposées : ${Object.keys(SIZES).join(', ')}.`); const on = vm.p.power === 'running'; vm.p.size = size; if (on) { L.hosts['vm:' + vm.name] && L.hosts['vm:' + vm.name].boots++; X.hostBoot(L, 'vm:' + vm.name); } act(L, 'Redimensionner la machine virtuelle', vm.name); ev(L, 'resize', { name: vm.name, size }); },
  del(L, r) {
    auth(L); if (r.type === 'pip' && r.p.nic) fail('PublicIPAddressCannotBeDeleted', `Public IP address ${armId(r)} can not be deleted since it is still allocated to resource ${armId({ type: 'nic', rg: r.rg, name: r.p.nic })}/ipConfigurations/ipconfig1.`, 'cette adresse sert encore à une machine.'); if (r.type === 'disk' && r.p.vm) fail('OperationNotAllowed', `Disk ${r.name} is attached to VM ${armId({ type: 'vm', rg: r.rg, name: r.p.vm })}.`, 'ce disque est branché à une machine.'); if (r.type === 'nic' && r.p.vm) fail('NicInUse', `Network Interface ${armId(r)} is used by existing resource ${armId({ type: 'vm', rg: r.rg, name: r.p.vm })}.`, 'une machine utilise cette carte réseau.');
    if (r.type === 'vnet') { const n = all(L, 'nic').find(x => same(x.p.vnet, r.name)); if (n) fail('InUseSubnetCannotBeDeleted', `Subnet ${n.p.subnet} is in use by ${armId(n)}/ipConfigurations/ipconfig1 and cannot be deleted.`, 'une carte réseau y est encore branchée.'); } if (r.type === 'nsg') { if (all(L, 'vnet').some(v => v.p.subnets.some(s => same(s.nsg, r.name))) || all(L, 'nic').some(n => same(n.p.nsg, r.name))) fail('InUseNetworkSecurityGroupCannotBeDeleted', `Network security group ${armId(r)} cannot be deleted because it is in use.`, 'détache-le d\'abord de son sous-réseau.'); } if (r.type === 'asp' && all(L, 'web').some(w => w.p.plan === r.name)) fail('Conflict', `Server farm '${r.name}' cannot be deleted because it has web app(s) assigned to it.`, 'un site tourne encore sur ce plan.');
    if (r.type === 'vm') { all(L, 'nic').concat(all(L, 'disk')).filter(x => same(x.p.vm, r.name)).forEach(x => { x.p.vm = null; }); delete L.hosts['vm:' + r.name]; delete L.docker['vm:' + r.name]; } if (r.type === 'nic' && r.p.pip) { const p = res(L, 'pip', r.p.pip, r.rg); if (p) p.p.nic = null; } L.d.res = L.d.res.filter(x => x !== r); act(L, 'Supprimer : ' + TYPES[r.type][1].toLowerCase(), r.name); ev(L, 'del', { type: r.type, name: r.name });
  },
  tags(L, r, t) { auth(L); r.tags = t; act(L, 'Mettre à jour les balises', r.name); ev(L, 'tags', { name: r.name }); },
  budget(L, b) { auth(L); if (!NAME.def.test(b.name || '')) fail('BudgetNameInvalid', 'Le nom du budget ne contient que des lettres, des chiffres, des tirets et des traits de soulignement.'); if (!(b.amount > 0)) fail('BudgetAmountInvalid', 'Le montant du budget doit être supérieur à zéro.'); L.d.budgets = L.d.budgets.filter(x => !same(x.name, b.name)).concat(b); act(L, 'Créer ou mettre à jour un budget', b.name); ev(L, 'budget', { name: b.name }); },
};
X.op = OP;

// =====================================================================================  facture : ce que chaque ressource coûte pour un mois entier (730 heures)
function monthly(L, r) {
  if (r.type === 'vm') { if (r.p.power === 'deallocated') return 0; const S = SIZES[r.p.size], I = IMAGES[r.p.image] || {}; return (S.h + (I.h ? I.h * S.cpu / 2 : 0)) * HM; }
  if (r.type === 'disk') return DISK(r.p.gb); if (r.type === 'pip') return PIP_M; if (r.type === 'asp') return r.p.m; return 0;
}
const SERVICE = { vm: 'Machines virtuelles', disk: 'Stockage', pip: 'Réseau virtuel', asp: 'App Service' };
const lines = L => L.d.res.map(r => ({ r, m: monthly(L, r), svc: SERVICE[r.type] })).filter(x => x.svc);
const total = L => lines(L).reduce((a, x) => a + x.m, 0);
const daysIn = L => { const d = new Date(L.clock * 1000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); };
const dayOf = L => new Date(L.clock * 1000).getUTCDate();
// dépense déjà faite ce mois-ci : figée à l'ouverture de la mission (le passé ne change pas), puis prévision au rythme actuel
const freezePast = L => { const d = dayOf(L); L.d.past = {}; lines(L).forEach(x => { const from = Math.max(1, x.r.t >= L.t0 - d * 86400 ? new Date(x.r.t * 1000).getUTCDate() : 1); const n = Math.max(0, d - from); if (n) L.d.past[x.r.type + ':' + x.r.name] = { name: x.r.name, type: x.r.type, rg: x.r.rg, tags: clone(x.r.tags), from, day: x.m / daysIn(L) }; }); };
const spent = L => Object.values(L.d.past || {}).reduce((a, x) => a + x.day * (dayOf(L) - x.from), 0);
const forecast = L => spent(L) + total(L) / daysIn(L) * (daysIn(L) - dayOf(L) + 1);
const eur = (n, d = 2) => Number(n).toFixed(d).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €';
X.cost = { monthly, lines, total, spent, forecast, dayOf, daysIn, SERVICE, eur };

// =====================================================================================  filtrage et joignabilité
const DEFRULES = [{ name: 'AllowVnetInBound', prio: 65000, src: 'VirtualNetwork', port: '*', proto: '*', access: 'Allow', dir: 'Inbound' }, { name: 'AllowAzureLoadBalancerInBound', prio: 65001, src: 'AzureLoadBalancer', port: '*', proto: '*', access: 'Allow', dir: 'Inbound' }, { name: 'DenyAllInBound', prio: 65500, src: '*', port: '*', proto: '*', access: 'Deny', dir: 'Inbound' }];
const portIn = (p, n) => p === '*' || String(p).split(',').some(x => { const [a, b] = x.split('-').map(Number); return n >= a && n <= (b || a); });
const srcIn = (s, ip) => s === '*' || /^any$/i.test(s) || (/^internet$/i.test(s) ? !/^10\./.test(ip) : /^virtualnetwork$/i.test(s) ? /^10\./.test(ip) : /^azureloadbalancer$/i.test(s) ? false : s.split(',').some(x => inC(ip, x.trim())));
const decide = (g, ip, port) => g.p.rules.filter(r => r.dir === 'Inbound' && !/^udp$/i.test(r.proto)).concat(DEFRULES).find(r => srcIn(r.src, ip) && portIn(r.port, port));
const nsgsOf = (L, vm) => { const n = nicOf(L, vm); if (!n) return []; const v = res(L, 'vnet', n.p.vnet, n.rg), s = v && v.p.subnets.find(x => same(x.name, n.p.subnet)); return [s && s.nsg, n.p.nsg].filter(Boolean).map(x => res(L, 'nsg', x, n.rg)).filter(Boolean); };
const AURORA = '198.51.100.10', PHONE = '192.0.2.55';
// from : adresse publique du visiteur. Une IP publique Standard refuse tout si aucun NSG n'autorise le flux.
function reach(L, from, ip, port) {
  const vm = vmByIp(L, ip); if (!vm) return { st: 'timeout', why: 'ip' }; if (vm.p.power !== 'running') return { st: 'timeout', why: 'power', vm }; const G2 = nsgsOf(L, vm); if (!G2.length) return { st: 'timeout', why: 'nonsg', vm };
  for (const g of G2) { const r = decide(g, from, port); if (r.access !== 'Allow') return { st: 'timeout', why: 'nsg', rule: r.name, nsg: g.name, vm }; } const k = 'vm:' + vm.name; if (port === 22) return { st: 'ok', vm, key: k }; return X.listens(L, k, port) ? { st: 'ok', vm, key: k } : { st: 'refused', vm, key: k };
}
Object.assign(X, { reach, decide, DEFRULES, nsgsOf, AURORA, PHONE });

// =====================================================================================  les machines : poste de l'alternant, srv-docker, machines louées
const PW = 'Stages-2028!', REG = 'registre.aurora-sport.fr', HOME = '/home/alternant';
const PUB = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK7vQ2mZr0xWcT5hJ9nLb4uYe8PfSgDd1aXo6iRkMt3B alternant@poste';
const osRel = o => o === 'ubuntu' ? 'PRETTY_NAME="Ubuntu 24.04.4 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.4 LTS (Noble Numbat)"\nVERSION_CODENAME=noble\nID=ubuntu\nID_LIKE=debian\n' : 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n';
function mkHost(name, os, user, ip, o = {}) {
  const fs = {}, h = { name, os, user, ip, fs, groups: o.groups || [user, 'sudo'], pk: Object.assign({ curl: 1, ssh: 1, nano: 1 }, o.pk || {}), svc: {}, boots: 1, upd: !!o.upd, cpu: o.cpu || 2, mem: o.mem || 4 };
  ['/', '/etc', '/home', '/home/' + user, '/home/' + user + '/.ssh', '/tmp', '/usr', '/usr/bin', '/var', '/var/log', '/var/www', '/srv', '/root'].forEach(d => { fs[d] = { dir: true }; });
  fs['/etc/hostname'] = { c: name + '\n' }; fs['/etc/os-release'] = { c: osRel(os) }; return h;
}
const put = (h, p, c, mode) => { const parts = p.split('/').slice(1, -1); let a = ''; parts.forEach(x => { a += '/' + x; if (!h.fs[a]) h.fs[a] = { dir: true }; }); h.fs[p] = { c, mode: mode || 0o644 }; };
X.put = put;
function cloudHost(L, vm) { const n = nicOf(L, vm), S = SIZES[vm.p.size]; const h = mkHost(vm.name, vm.p.image === 'Debian13' ? 'debian' : 'ubuntu', vm.p.admin, n ? n.p.ip : '10.0.0.4', { cpu: S.cpu, mem: S.mem }); if (vm.p.key) put(h, `/home/${vm.p.admin}/.ssh/authorized_keys`, vm.p.key + '\n', 0o600); return h; }
X.cloudHost = cloudHost;

const PAGE_ATT = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Stages Aurora</title><link rel="stylesheet" href="style.css"></head>
<body>
  <h1>Les inscriptions ouvrent lundi à 9 heures</h1>
  <p>Stages de printemps : football, escalade, danse.</p>
</body>
</html>
`;
const CSS_ATT = 'body { font-family: sans-serif; text-align: center; background: #0b2545; color: #fff; }\nh1 { margin-top: 20vh; }\n';
const COMPOSE_DEBUT = `services:
  web:
    image: ${REG}/stages/inscriptions:1.0
    ports:
      - "80:80"
`;
const COMPOSE_BON = `services:
  web:
    image: ${REG}/stages/inscriptions:\${VERSION}
    ports:
      - "80:80"
    environment:
      BDD_HOTE: base
      BDD_NOM: stages
      BDD_UTILISATEUR: stages
      BDD_MOT_DE_PASSE: \${BDD_MOT_DE_PASSE}
    depends_on:
      base:
        condition: service_healthy
    restart: unless-stopped

  base:
    image: mariadb:11.8
    environment:
      MARIADB_DATABASE: stages
      MARIADB_USER: stages
      MARIADB_PASSWORD: \${BDD_MOT_DE_PASSE}
      MARIADB_RANDOM_ROOT_PASSWORD: "yes"
    volumes:
      - donnees:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 10s
      retries: 5
    restart: unless-stopped

volumes:
  donnees:
`;
Object.assign(X, { PW, REG, HOME, PUB, PAGE_ATT, COMPOSE_BON, COMPOSE_DEBUT });

function newState(spec) {
  const t0 = spec.t0 || Date.UTC(2028, 1, 14, 8, 5) / 1000;
  const L = { id: spec.id || '', n: spec.n || 0, t0, clock: t0, ev: [], seen: {}, ui: {}, R: {}, d: { login: false, seq: 0, rgs: [], res: [], act: [], budgets: [], past: {} }, hosts: {}, docker: {}, registry: {}, dossier: null };
  const p = L.hosts.poste = mkHost('poste', 'debian', 'alternant', '10.10.30.24', { pk: { az: 1, git: 1 }, upd: true });
  put(p, HOME + '/.ssh/id_ed25519', '-----BEGIN OPENSSH PRIVATE KEY-----\n(clé privée : elle ne quitte jamais ce poste)\n-----END OPENSSH PRIVATE KEY-----\n', 0o600); put(p, HOME + '/.ssh/id_ed25519.pub', PUB + '\n');
  put(p, HOME + '/NOTES.md', `# Notes de Quentin\n- Le compte Azure est déjà relié à ton adresse : az login suffit.\n- Adresse publique d'Aurora, vue d'internet : ${AURORA}\n- Serveur Docker de l'atelier : ssh alternant@srv-docker (10.10.20.90)\n- Registre d'images : ${REG}, compte alternant\n`);
  const s = L.hosts['srv-docker'] = mkHost('srv-docker', 'debian', 'alternant', '10.10.20.90', { cpu: 4, mem: 8, groups: ['alternant', 'sudo', 'docker'], pk: { docker: 1, compose: 1 }, upd: true });
  put(s, HOME + '/.ssh/authorized_keys', PUB + '\n', 0o600); s.svc.docker = { on: true, en: true };
  put(s, HOME + '/vitrine/index.html', '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Vitrine</title></head>\n<body><h1>Bienvenue au club</h1></body></html>\n');
  L.docker['srv-docker'] = X.newEngine('docker'); X.seedRegistry(L); return L;
}
// abonnement de départ : un site déjà en ligne et un essai oublié
function seedCloud(L, H) {
  const day = 86400, back = n => { L.clock = L.t0 - n * day; }; const keep = L.clock; L.d.login = true;
  back(410); OP.rgCreate(L, { name: 'rg-vitrine', region: 'francecentral', tags: { projet: 'vitrine', proprietaire: 'sofiane' } });
  add(L, 'asp', 'rg-vitrine', 'plan-actus', 'francecentral', { sku: 'B1', m: 12, os: 'Linux' }, { projet: 'vitrine', proprietaire: 'sofiane' }); add(L, 'web', 'rg-vitrine', 'aurora-actus', 'francecentral', { plan: 'plan-actus', runtime: 'PHP 8.4', url: 'https://aurora-actus.azurewebsites.net' }, { projet: 'vitrine', proprietaire: 'sofiane' });
  back(73); OP.rgCreate(L, { name: 'rg-essais', region: 'francecentral' }); OP.vnetCreate(L, { rg: 'rg-essais', name: 'vnet-essais', space: ['10.50.0.0/16'], subnets: [{ name: 'default', prefix: '10.50.0.0/24' }] });
  const v = OP.vmCreate(L, { rg: 'rg-essais', name: 'vm-essai-video', size: 'Standard_D4s_v5', image: 'Ubuntu2404', admin: 'ondalis', key: 'ssh-ed25519 AAAA…ondalis', vnet: 'vnet-essais', subnet: 'default', portal: true, gb: 128 }); v.p.cpuAvg = 0.4;
  L.clock = keep; L.d.act = L.d.act.slice(0, 12); L.d.login = !!(H && H.login);
}
// le réseau du projet, tel que la mission 3 le demande
function seedNet(L) {
  const rg = 'rg-stages', tags = { projet: 'stages', proprietaire: 'alternant' }; OP.rgCreate(L, { name: rg, region: 'francecentral', tags }); const v = OP.vnetCreate(L, { rg, name: 'vnet-stages', space: ['10.60.0.0/16'], subnets: [{ name: 'snet-web', prefix: '10.60.1.0/24' }, { name: 'snet-bdd', prefix: '10.60.2.0/24' }] });
  const g = OP.nsgCreate(L, { rg, name: 'nsg-web' }); OP.ruleSet(L, g, { name: 'allow-http', prio: 100, port: '80', proto: 'Tcp', src: 'Internet' }); OP.ruleSet(L, g, { name: 'allow-ssh-aurora', prio: 200, port: '22', proto: 'Tcp', src: AURORA + '/32' }); OP.subnetSet(L, v, { name: 'snet-web', nsg: 'nsg-web' });
}
const helpers = { seedCloud, seedNet, put, op: OP, add, mkHost };
function createLab(spec) {
  spec = spec || {}; const L = newState(spec), was = L.clock; seedCloud(L, { login: spec.login }); if (spec.prep) { const lg = L.d.login; L.d.login = true; spec.prep(L, helpers); L.d.login = lg; } L.clock = was; freezePast(L);
  L.ev = []; L.seen = {}; L.ui = {}; L.R = {}; return L;
}
const snapshot = L => { const R = L.R; L.R = {}; const s = JSON.stringify(L); L.R = R; return s; };
const restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); L.R = {}; L.ui = L.ui || {}; L.ev = L.ev || []; return L; };
Object.assign(X, { createLab, snapshot, restore, helpers });

// ce qui se passe quand une machine redémarre : les services activés reviennent, les conteneurs selon leur politique
X.hostBoot = (L, key) => { const h = L.hosts[key]; if (!h) return; Object.values(h.svc).forEach(s => { s.on = !!s.en; }); const D = L.docker[key]; if (D) D.containers.forEach(c => { if (c.state !== 'running') return; if (/^(always|unless-stopped)/.test(c.restart)) X.evalContainer(L, key, D, c); else { c.state = 'exited'; c.exitCode = 255; c.finished = L.clock; } }); };
const ctrOn = (L, key, port) => { const D = L.docker[key]; return D && D.containers.find(c => c.state === 'running' && (c.ports || []).some(p => p.host === port)); };
X.listens = (L, key, port) => { const h = L.hosts[key]; return !!h && ((port === 80 && h.svc.nginx && h.svc.nginx.on) || !!ctrOn(L, key, port)); };
// réponse d'une machine sur un de ses ports, vue de l'extérieur (local = depuis la machine elle-même)
function httpHost(L, key, port, path, req, local) {
  const h = L.hosts[key], c = ctrOn(L, key, port);
  if (c) { const p = c.ports.find(x => x.host === port); if (p.ip === '127.0.0.1' && !local) return null; return X.httpIn(L, key, L.docker[key], c, null, p.cont, path, req) || { reset: true }; }
  if (port === 80 && h.svc.nginx && h.svc.nginx.on) { const f = '/var/www/html' + (path === '/' ? '/index.html' : path), e = h.fs[f] || (path === '/' ? h.fs['/var/www/html/index.nginx-debian.html'] : null); return e && !e.dir ? { code: 200, body: e.c, server: 'nginx/1.24.0 (Ubuntu)', type: 'text/html' } : { code: 404, body: '<html>\r\n<head><title>404 Not Found</title></head>\r\n<body>\r\n<center><h1>404 Not Found</h1></center>\r\n<hr><center>nginx/1.24.0 (Ubuntu)</center>\r\n</body>\r\n</html>', server: 'nginx/1.24.0 (Ubuntu)', type: 'text/html' }; }
  return null;
}
// requête web complète. from : clé d'une machine, ou 'phone' (un visiteur en 4G)
function httpGet(L, from, url, req) {
  const m = String(url).match(/^(?:(https?):\/\/)?([^/:?#]+)(?::(\d+))?([/?][^\s#]*)?$/); if (!m) return { err: 3, msg: 'curl: (3) URL rejected: Malformed input to a URL function' };
  const ssl = m[1] === 'https', h = lc(m[2]), port = +(m[3] || (ssl ? 443 : 80)), path = (m[4] || '/').split('?')[0]; let key = null; const refused = { err: 7, msg: `curl: (7) Failed to connect to ${h} port ${port} after ${from === 'phone' ? 40 : 2} ms: Couldn't connect to server` };
  const done = r => { ev(L, 'http', { from, h, port, path, code: r ? r.code || 0 : 0, key, post: !!(req && req.data) }); return r; };
  if (h === 'aurora-actus.azurewebsites.net') { key = 'web'; return done({ code: 200, body: '<!doctype html>\n<html lang="fr"><head><title>Aurora, les actus</title></head>\n<body><h1>Les actus du club</h1><p>Victoire 3 à 1 contre Rennes.</p></body></html>', type: 'text/html' }); }
  if (h === 'localhost' || h === '127.0.0.1' || (L.hosts[from] && h === L.hosts[from].ip)) key = from;
  else if ((h === 'srv-docker' || h === 'srv-docker.aurora.local' || h === '10.10.20.90') && (from === 'poste' || from === 'srv-docker')) key = 'srv-docker';
  if (key) { const r = L.hosts[key] && httpHost(L, key, port, path, req, key === from); if (!r) { done(null); return refused; } if (r.reset) { done(null); return { err: 56, msg: 'curl: (56) Recv failure: Connection reset by peer' }; } return done(r); }
  if (ip2n(h) == null) return { err: 6, msg: `curl: (6) Could not resolve host: ${h}` };
  const ip = from === 'phone' ? PHONE : from.startsWith('vm:') ? '203.0.113.9' : AURORA, R = reach(L, ip, h, port); if (R.vm) key = 'vm:' + R.vm.name;
  if (R.st === 'timeout') { done(null); return { err: 28, msg: `curl: (28) Failed to connect to ${h} port ${port} after 134012 ms: Couldn't connect to server`, why: R }; } if (R.st === 'refused') { done(null); return refused; }
  const r = httpHost(L, key, port, path, req); if (!r) { done(null); return refused; } if (r.reset) { done(null); return { err: 56, msg: 'curl: (56) Recv failure: Connection reset by peer' }; } return done(r);
}
X.http = httpGet;

// =====================================================================================  aides pour les objectifs
const has = (L, t, f) => L.ev.some(e => e.t === t && (!f || f(e)));
X.api = {
  ev: has, vm: (L, n) => res(L, 'vm', n), rg: (L, n) => rgOf(L, n), res: (L, t, n) => res(L, t, n), all: (L, t) => all(L, t), total, reach,
  after: (L, t, f, m) => { const i = L.ev.findIndex(m); return i >= 0 && L.ev.slice(i + 1).some(e => e.t === t && (!f || f(e))); },
  subnet: (L, v, n) => { const x = res(L, 'vnet', v); return x ? x.p.subnets.find(s => same(s.name, n)) || null : null; },
  ip: (L, n) => { const v = res(L, 'vm', n), p = v && pipOf(L, v); return p ? p.p.ip : ''; },
  open: (L, n, from, port) => { const v = res(L, 'vm', n), p = v && pipOf(L, v); return !!p && !['ip', 'power', 'nonsg', 'nsg'].includes(reach(L, from, p.p.ip, port).why); },
  file: (L, h, p) => { const e = L.hosts[h] && L.hosts[h].fs[p]; return e && !e.dir ? e.c : null; }, host: (L, h) => L.hosts[h] || null,
  ctr: (L, h, n) => { const D = L.docker[h]; return D ? D.containers.find(c => c.name === n) || null : null; }, D: (L, h) => L.docker[h] || null,
  svcOf: (L, h, s) => { const D = L.docker[h]; return D ? D.containers.find(c => c.compose && c.compose.service === s) || null : null; },
  img: (L, h, ref) => { const D = L.docker[h]; return D ? X.findImage(D, ref) : null; }, tagged: (o, ks) => !!o && ks.every(k => Object.keys(o.tags || {}).some(x => lc(x) === k && String(o.tags[x]).trim())),
};
})(typeof window !== 'undefined' ? window : globalThis);
