/* Uptime · Réseau cloud — modèle du réseau hybride d'Aurora (sans DOM).
   AWS (VPC, TGW, VPN, Direct Connect, Route 53 Resolver), Azure (VNet, peering, passerelle VPN, UDR) et le routeur
   du siège rt-siege (Cisco IOS XE). Les tables effectives, les sessions IPsec/BGP et les chemins de bout en bout
   sont recalculés à partir de l'état : aucun objectif ne regarde la frappe. Namespace unique : G.CN. */
(function (G) {
'use strict';

// ===================================================================== adresses IPv4
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.trim().split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const lmask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
function pc(c) {
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/.exec(String(c == null ? '' : c).trim()); if (!m) return null;
  const n = ip2n(m[1]), len = +m[2]; if (n == null || len > 32) return null; const mask = lmask(len);
  return { n: (n & mask) >>> 0, raw: n, len, mask, s: n2ip((n & mask) >>> 0) + '/' + len, host: ((n & mask) >>> 0) !== n };
}
const inC = (ip, c) => { const x = typeof c === 'string' ? pc(c) : c; const n = typeof ip === 'number' ? ip : ip2n(ip); return !!x && n != null && ((n & x.mask) >>> 0) === x.n; };
const ovl = (a, b) => { const x = pc(a), y = pc(b); if (!x || !y) return false; const m = x.len < y.len ? x.mask : y.mask; return ((x.n & m) >>> 0) === ((y.n & m) >>> 0); };
const within = (inner, outer) => { const i = pc(inner), o = pc(outer); return !!i && !!o && i.len >= o.len && ((i.n & o.mask) >>> 0) === o.n; };
const m2len = s => { const n = ip2n(s); if (n == null) return -1; const inv = (~n) >>> 0; if (((inv + 1) & inv) !== 0) return -1; let c = 0, x = n; while (x) { c += x & 1; x >>>= 1; } return c; };
const len2m = l => n2ip(lmask(l));
const RFC1918 = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];
const isPriv = ip => RFC1918.concat(['100.64.0.0/10', '169.254.0.0/16', '127.0.0.0/8']).some(c => inC(ip, c));
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hex = (seed, n) => { let o = '', i = 0; while (o.length < n) o += hash(seed + '#' + i++).toString(16).padStart(8, '0'); return o.slice(0, n); };
const clone = o => JSON.parse(JSON.stringify(o));
const lpm = (routes, ip, key) => { let best = null, bl = -1; for (const r of routes) { const c = pc(key ? r[key] : r.p); if (c && inC(ip, c) && c.len > bl) { best = r; bl = c.len; } } return best; };
const T0 = Date.UTC(2026, 11, 4, 8, 30, 0);
const iso = L => new Date(T0 + (L.t || 0) * 7000).toISOString().replace(/\.\d{3}Z$/, '.000Z');
const tag = (o, k) => (((o && o.Tags) || []).find(t => t.Key === (k || 'Name')) || {}).Value || '';

// ===================================================================== identifiants déterministes
const ACCT = '412387650019', REGION = 'eu-west-3', SUB = 'b7e3c1a2-5d4f-4e8a-9c21-6f0a3d2e9b14';
const AZS = ['eu-west-3a', 'eu-west-3b', 'eu-west-3c'], AZID = { 'eu-west-3a': 'euw3-az1', 'eu-west-3b': 'euw3-az2', 'eu-west-3c': 'euw3-az3' };
function nid(L, pfx, len) { L.seq = (L.seq || 0) + 1; return pfx + '-0' + hex(pfx + ':' + L.seq, (len || 17) - 1); }
function uuid(L) { L.seq = (L.seq || 0) + 1; const h = hex('uuid:' + L.seq, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; }

// ===================================================================== monde initial
const ONP_HOSTS = [
  { name: 'adm-ql01', ip: '10.10.20.15', role: 'Poste d\'administration de Quentin' },
  { name: 'SRV-AD01', ip: '10.10.1.10', role: 'Contrôleur de domaine et DNS aurora.local', dns: true },
  { name: 'SRV-AD02', ip: '10.10.1.11', role: 'Contrôleur de domaine et DNS aurora.local', dns: true },
  { name: 'intranet', ip: '10.10.5.20', role: 'Intranet' },
  { name: 'mon01', ip: '10.10.6.30', role: 'Supervision Centreon' },
  { name: 'pos-stade01', ip: '10.12.1.20', role: 'Caisse de la billetterie du stade' },
];
const AURORA_LOCAL = { 'srv-ad01': '10.10.1.10', 'srv-ad02': '10.10.1.11', 'intranet': '10.10.5.20', 'mon01': '10.10.6.30', 'adm-ql01': '10.10.20.15', 'pos-stade01': '10.12.1.20' };
const PUBLIC_DNS = { 'www.aurora-sport.fr': '198.51.100.40', 'billetterie.aurora-sport.fr': '198.51.100.41', 's3.eu-west-3.amazonaws.com': '52.95.155.80', 'quad9.net': '9.9.9.9' };
const DX_CONN = { ownerAccount: ACCT, connectionId: 'dxcon-fgq3e2a1', connectionName: 'Ondalis-hosted-aurora-1G', connectionState: 'available', region: REGION, location: 'EqPA3', bandwidth: '1Gbps', vlan: 310, partnerName: 'Ondalis', awsDeviceV2: 'EqPA3-2x8f1k3d9a', awsLogicalDeviceId: 'EqPA3-2x8f1k3d9a', hasLogicalRedundancy: 'no', jumboFrameCapable: true, macSecCapable: false, encryptionMode: 'no_encrypt', tags: [] };
// adresses publiques attribuées par AWS aux tunnels, dans l'ordre de création des connexions VPN
const VPN_OUTSIDE = [['15.188.84.17', '35.181.12.203'], ['15.236.140.9', '35.180.201.66'], ['13.39.47.120', '13.37.188.5']];
const AZ_GW_IP = '20.199.40.15';

function world() {
  return {
    t: 0, seq: 0, ev: [], R: {}, ui: {},
    aws: { vpcs: [], subnets: [], igws: [], eips: [], nats: [], rtbs: [], pcx: [], vpce: [], sgs: [], insts: [], tgws: [], tatt: [], trtb: [], cgws: [], vpns: [], nip: [], nia: [] },
    dx: { conns: [clone(DX_CONN)], gws: [], vifs: [], assocs: [] },
    r53: { zones: [], eps: [], rules: [], rassoc: [] },
    az: { rgs: [{ name: 'rg-aurora-net', location: 'francecentral' }, { name: 'rg-aurora-rh', location: 'francecentral' }], vnets: [], rts: [], gws: [], lngs: [], conns: [], vms: [] },
    onp: { ios: iosBase(), fwd: [{ zone: 'aws.aurora-sport.fr', to: ['10.30.1.53', '10.30.2.53'] }] },
    shell: { env: {}, files: {}, hist: [] },
  };
}

// ===================================================================== ressources AWS (forme des réponses d'API)
const A = {};
A.vpc = (L, ref) => { if (!ref) return null; return L.aws.vpcs.find(x => x.VpcId === ref) || L.aws.vpcs.find(x => tag(x) === ref) || L.aws.vpcs.find(x => x.CidrBlock === ref) || null; };
A.sub = (L, ref) => L.aws.subnets.find(x => x.SubnetId === ref) || L.aws.subnets.find(x => tag(x) === ref) || null;
A.rtb = (L, ref) => L.aws.rtbs.find(x => x.RouteTableId === ref) || L.aws.rtbs.find(x => tag(x) === ref) || null;
const IDKEY = { vpcs: 'VpcId', subnets: 'SubnetId', igws: 'InternetGatewayId', eips: 'AllocationId', nats: 'NatGatewayId', rtbs: 'RouteTableId', pcx: 'VpcPeeringConnectionId', vpce: 'VpcEndpointId', sgs: 'GroupId', insts: 'InstanceId', tgws: 'TransitGatewayId', tatt: 'TransitGatewayAttachmentId', trtb: 'TransitGatewayRouteTableId', cgws: 'CustomerGatewayId', vpns: 'VpnConnectionId', nip: 'NetworkInsightsPathId', nia: 'NetworkInsightsAnalysisId' };
const PFX = { vpc: 'vpcs', subnet: 'subnets', igw: 'igws', eipalloc: 'eips', nat: 'nats', rtb: 'rtbs', pcx: 'pcx', vpce: 'vpce', sg: 'sgs', i: 'insts', tgw: 'tgws', cgw: 'cgws', vpn: 'vpns', nip: 'nip', nia: 'nia' };
A.byId = (L, id) => {
  id = String(id || ''); let tbl;
  if (/^tgw-attach-/.test(id)) tbl = 'tatt'; else if (/^tgw-rtb-/.test(id)) tbl = 'trtb'; else tbl = PFX[id.split('-')[0]];
  if (!tbl) return null; return L.aws[tbl].find(x => x[IDKEY[tbl]] === id) || null;
};
A.tags = (spec, type) => { const out = []; for (const s of spec || []) if (!type || !s.ResourceType || s.ResourceType === type) for (const t of s.Tags || []) out.push({ Key: String(t.Key), Value: String(t.Value == null ? '' : t.Value) }); return out; };
A.mainRtb = (L, vpcId) => L.aws.rtbs.find(r => r.VpcId === vpcId && r.Associations.some(a => a.Main));
A.rtbOf = (L, subnetId) => { const s = A.sub(L, subnetId); if (!s) return null; return L.aws.rtbs.find(r => r.Associations.some(a => a.SubnetId === subnetId)) || A.mainRtb(L, s.VpcId); };
A.sgDefault = (L, vpcId) => L.aws.sgs.find(g => g.VpcId === vpcId && g.GroupName === 'default');
// ressource « pending » qui devient disponible après quelques commandes (comme la vraie latence de provisionnement)
function pend(L, o, key, fin, steps) { o._p = { k: key, f: fin, at: (L.t || 0) + (steps == null ? 1 : steps) }; }
function settle(L) {
  let ch = false;
  const walk = arr => { for (const o of arr || []) if (o && o._p && (L.t || 0) >= o._p.at) { const { k, f } = o._p; if (k.includes('.')) { const [a, b] = k.split('.'); o[a][b] = f; } else o[k] = f; delete o._p; ch = true; } };
  Object.values(L.aws).forEach(walk); Object.values(L.dx).forEach(walk); Object.values(L.r53).forEach(walk); walk(L.az.gws); walk(L.az.conns);
  return ch;
}
A.mkVpc = (L, cidr, tags) => {
  const c = pc(cidr).s; const id = nid(L, 'vpc');
  const v = { CidrBlock: c, DhcpOptionsId: 'dopt-0c2e5a1b9d8f4e7a3', State: 'available', VpcId: id, OwnerId: ACCT, InstanceTenancy: 'default', CidrBlockAssociationSet: [{ AssociationId: nid(L, 'vpc-cidr-assoc'), CidrBlock: c, CidrBlockState: { State: 'associated' } }], IsDefault: false, Tags: tags || [], _dns: { sup: true, host: false } };
  L.aws.vpcs.push(v);
  const rt = { Associations: [], PropagatingVgws: [], RouteTableId: nid(L, 'rtb'), Routes: [{ DestinationCidrBlock: c, GatewayId: 'local', Origin: 'CreateRouteTable', State: 'active' }], Tags: [], VpcId: id, OwnerId: ACCT };
  rt.Associations.push({ Main: true, RouteTableAssociationId: nid(L, 'rtbassoc'), RouteTableId: rt.RouteTableId, AssociationState: { State: 'associated' } });
  L.aws.rtbs.push(rt);
  const sg = { Description: 'default VPC security group', GroupName: 'default', IpPermissions: [], OwnerId: ACCT, GroupId: nid(L, 'sg'), IpPermissionsEgress: [{ IpProtocol: '-1', IpRanges: [{ CidrIp: '0.0.0.0/0' }] }], VpcId: id, Tags: [] };
  sg.IpPermissions.push({ IpProtocol: '-1', IpRanges: [], UserIdGroupPairs: [{ GroupId: sg.GroupId, UserId: ACCT }] });
  L.aws.sgs.push(sg);
  return v;
};
A.mkSubnet = (L, vpc, cidr, az, tags) => {
  const c = pc(cidr); const id = nid(L, 'subnet');
  const s = { AvailabilityZone: az, AvailabilityZoneId: AZID[az], AvailableIpAddressCount: Math.pow(2, 32 - c.len) - 5, CidrBlock: c.s, DefaultForAz: false, MapPublicIpOnLaunch: false, State: 'available', SubnetId: id, VpcId: vpc.VpcId, OwnerId: ACCT, Tags: tags || [], SubnetArn: `arn:aws:ec2:${REGION}:${ACCT}:subnet/${id}` };
  L.aws.subnets.push(s); return s;
};
A.mkSg = (L, vpc, name, desc, rules) => {
  const g = { Description: desc || name, GroupName: name, IpPermissions: [], OwnerId: ACCT, GroupId: nid(L, 'sg'), IpPermissionsEgress: [{ IpProtocol: '-1', IpRanges: [{ CidrIp: '0.0.0.0/0' }] }], VpcId: vpc.VpcId, Tags: [{ Key: 'Name', Value: name }] };
  for (const r of rules || []) g.IpPermissions.push({ IpProtocol: r[0], FromPort: r[1], ToPort: r[2], IpRanges: [{ CidrIp: r[3] }], UserIdGroupPairs: [] });
  L.aws.sgs.push(g); return g;
};
A.mkInst = (L, sub, ip, name, sgIds, publicIp) => {
  const id = nid(L, 'i');
  const i = { InstanceId: id, ImageId: 'ami-0f3a1c9d2b7e65a40', InstanceType: 't3.medium', PrivateIpAddress: ip, SubnetId: sub.SubnetId, VpcId: sub.VpcId, State: { Code: 16, Name: 'running' }, SecurityGroups: sgIds.map(g => ({ GroupId: g, GroupName: (L.aws.sgs.find(x => x.GroupId === g) || {}).GroupName })), Placement: { AvailabilityZone: sub.AvailabilityZone, Tenancy: 'default' }, LaunchTime: iso(L), Tags: [{ Key: 'Name', Value: name }], NetworkInterfaces: [{ NetworkInterfaceId: nid(L, 'eni'), PrivateIpAddress: ip, SubnetId: sub.SubnetId }] };
  if (publicIp) i.PublicIpAddress = publicIp;
  L.aws.insts.push(i); return i;
};
// état effectif d'une route VPC : blackhole si la cible n'existe plus ou n'est pas utilisable
A.routeState = (L, r) => {
  if (r.GatewayId === 'local') return 'active';
  if (r.GatewayId && /^igw-/.test(r.GatewayId)) { const g = A.byId(L, r.GatewayId); return g && g.Attachments.length ? 'active' : 'blackhole'; }
  if (r.GatewayId && /^vpce-/.test(r.GatewayId)) return A.byId(L, r.GatewayId) ? 'active' : 'blackhole';
  if (r.NatGatewayId) { const n = A.byId(L, r.NatGatewayId); return n && n.State !== 'deleted' && n.State !== 'failed' ? 'active' : 'blackhole'; }
  if (r.VpcPeeringConnectionId) { const p = A.byId(L, r.VpcPeeringConnectionId); return p && p.Status.Code === 'active' ? 'active' : 'blackhole'; }
  if (r.TransitGatewayId) { const t = A.byId(L, r.TransitGatewayId); return t && t.State !== 'deleted' ? 'active' : 'blackhole'; }
  return 'blackhole';
};
A.routesOf = (L, rt) => rt.Routes.map(r => Object.assign({}, r, { State: A.routeState(L, r) }));

// ===================================================================== Azure (forme de la sortie az CLI)
const AZR = {};
const azId = (rg, type, name, child) => `/subscriptions/${SUB}/resourceGroups/${rg}/providers/Microsoft.Network/${type}/${name}${child || ''}`;
AZR.vnet = (L, name) => L.az.vnets.find(v => v.name.toLowerCase() === String(name || '').toLowerCase()) || null;
AZR.vnetById = (L, id) => { const s = String(id || '').toLowerCase(); return L.az.vnets.find(v => v.id.toLowerCase() === s || v.name.toLowerCase() === s) || null; };
AZR.rt = (L, name) => { const s = String(name || '').toLowerCase(); return L.az.rts.find(v => v.name.toLowerCase() === s || v.id.toLowerCase() === s) || null; };
AZR.mkVnet = (L, rg, name, prefixes, loc) => { const v = { addressSpace: { addressPrefixes: prefixes.slice() }, enableDdosProtection: false, etag: 'W/"' + uuid(L) + '"', id: azId(rg, 'virtualNetworks', name), location: loc || 'francecentral', name, provisioningState: 'Succeeded', resourceGroup: rg, resourceGuid: uuid(L), subnets: [], type: 'Microsoft.Network/virtualNetworks', virtualNetworkPeerings: [] }; L.az.vnets.push(v); return v; };
AZR.mkSubnet = (v, name, prefix) => { const s = { addressPrefix: pc(prefix).s, id: v.id + '/subnets/' + name, name, privateEndpointNetworkPolicies: 'Disabled', privateLinkServiceNetworkPolicies: 'Enabled', provisioningState: 'Succeeded', resourceGroup: v.resourceGroup, type: 'Microsoft.Network/virtualNetworks/subnets' }; v.subnets.push(s); return s; };
AZR.mkVm = (L, rg, name, vnet, subnet, ip) => { const vm = { name, resourceGroup: rg, location: 'francecentral', size: 'Standard_B2s', osType: 'Linux', image: 'Canonical:ubuntu-24_04-lts:server:latest', nic: name + '-nic', ip, vnet, subnet, powerState: 'VM running' }; L.az.vms.push(vm); return vm; };
AZR.where = (L, ip) => { for (const v of L.az.vnets) for (const s of v.subnets) if (inC(ip, s.addressPrefix)) return { v, s }; return null; };

// ===================================================================== routeur du siège (Cisco IOS XE 17.12)
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tunnel', 'Tu', 'Tunnel'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t || '').trim()); if (!m) return null;
  const k = m[1].toLowerCase(); const hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][2] + m[2] : null;
}
const shortIf = n => { const x = IFT.find(i => n.startsWith(i[2])); return x ? x[1] + n.slice(x[2].length) : n; };
function iosBase() {
  return {
    host: 'rt-siege', saved: true,
    ifs: {
      'GigabitEthernet0/0': { desc: 'Lien Internet (FAI fibre)', ip: '203.0.113.10', mask: '255.255.255.248', shut: false },
      'GigabitEthernet0/1': { desc: 'Remise Direct Connect Ondalis (port 1G)', ip: null, mask: null, shut: false },
      'GigabitEthernet0/2': { desc: 'LAN siege (coeur de reseau)', ip: '10.10.0.1', mask: '255.255.0.0', shut: false },
      'Loopback0': { desc: 'Router-ID', ip: '10.10.255.1', mask: '255.255.255.255', shut: false },
    },
    routes: [{ p: '0.0.0.0', m: '0.0.0.0', nh: '203.0.113.9', ifn: null, ad: 1 }, { p: '10.12.0.0', m: '255.255.0.0', nh: '10.10.0.254', ifn: null, ad: 1 }],
    pl: {}, rm: {}, ike: { props: {}, pols: {}, krs: {}, profs: {} }, ipsec: { ts: {}, profs: {} }, bgp: null, log: [],
  };
}
const AWS_DH = [2, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], AWS_ENC = ['aes-cbc-128', 'aes-cbc-256', 'aes-gcm-128', 'aes-gcm-256'];
const AWS_INT = ['sha1', 'sha256', 'sha384', 'sha512'];

// ===================================================================== calcul : IPsec, BGP, tables
// compute() reconstruit l'état réseau à partir de la configuration ; mis en cache tant que la configuration ne change pas.
function ckey(L) { const i = L.onp.ios; return JSON.stringify([L.t, L.aws, L.dx, L.r53, L.az, i.ifs, i.routes, i.pl, i.rm, i.ike, i.ipsec, i.bgp]); }
function compute(L) {
  settle(L);
  const k = ckey(L);
  if (L.__c && L.__c.k === k) return L.__c.v;
  const v = compute0(L);
  try { Object.defineProperty(L, '__c', { value: { k, v }, enumerable: false, configurable: true, writable: true }); } catch (e) { /* objet non extensible */ }
  return v;
}
// pairs IPsec distants vus depuis rt-siege : tunnels AWS et passerelle Azure
function remotePeers(L) {
  const out = [];
  L.aws.vpns.forEach(v => {
    if (v.State === 'deleted') return; const cg = L.aws.cgws.find(c => c.CustomerGatewayId === v.CustomerGatewayId);
    v.Options.TunnelOptions.forEach((t, i) => out.push({ kind: 'aws', vpn: v, idx: i, ip: t.OutsideIpAddress, psk: t.PreSharedKey, cgwIp: cg ? cg.IpAddress : null, cgwAsn: cg ? +cg.BgpAsn : null, inside: t.TunnelInsideCidr, pending: v.State !== 'available' }));
  });
  L.az.conns.forEach(c => {
    const gw = L.az.gws.find(g => g.name === c.gw); const lng = L.az.lngs.find(g => g.name === c.lng); if (!gw || !lng) return;
    out.push({ kind: 'azure', conn: c, gw, lng, ip: gw.publicIp, psk: c.sharedKey, cgwIp: lng.gatewayIpAddress, cgwAsn: lng.bgpSettings ? lng.bgpSettings.asn : null, pending: c.provisioningState !== 'Succeeded' });
  });
  return out;
}
function ifIp(ios, name) { const i = ios.ifs[name]; return i && i.ip && !i.shut ? i.ip : null; }
function tunnelEval(L, ios, name, peers) {
  const i = ios.ifs[name]; const r = { name, up: false, ike: false, why: '', peer: null };
  if (!i.tun) { r.why = 'no tunnel config'; return r; }
  if (i.shut) { r.why = 'administratively down'; return r; }
  const src = i.tun.src ? (ip2n(i.tun.src) != null ? i.tun.src : ifIp(ios, i.tun.src)) : null;
  if (!src) { r.why = 'tunnel source missing or down'; return r; }
  if (!i.tun.dst) { r.why = 'tunnel destination missing'; return r; }
  const peer = peers.find(p => p.ip === i.tun.dst); r.peer = peer || null;
  if (i.tun.mode !== 'ipsec ipv4') { r.why = 'tunnel mode ' + (i.tun.mode || 'gre ip') + ' : le pair attend de l\'IPsec natif (VTI)'; return r; }
  if (!peer) { r.why = 'no IKE response from ' + i.tun.dst; return r; }
  if (peer.pending) { r.why = 'peer not ready'; return r; }
  if (peer.cgwIp !== src) { r.why = `peer expects ${peer.cgwIp}, got ${src}`; r.ikeErr = 'AUTHENTICATION_FAILED'; return r; }
  const prof = i.tun.prot && ios.ipsec.profs[i.tun.prot];
  if (!prof) { r.why = 'no tunnel protection'; return r; }
  const ikp = prof.ike && ios.ike.profs[prof.ike];
  if (!ikp) { r.why = 'IKEv2 profile not set on IPsec profile'; r.ikeErr = 'no IKEv2 profile'; return r; }
  if (!(ikp.matchRemote || []).some(a => a === i.tun.dst || a === '0.0.0.0')) { r.why = 'IKEv2 profile does not match identity'; r.ikeErr = 'Failed to locate an item in the database'; return r; }
  if (!ikp.authLocal || !ikp.authRemote) { r.why = 'authentication methods missing'; r.ikeErr = 'AUTH method not configured'; return r; }
  const kr = ikp.keyring && ios.ike.krs[ikp.keyring];
  const kp = kr && Object.values(kr.peers).find(p => p.addr === i.tun.dst || p.addr === '0.0.0.0');
  if (!kp || !kp.psk) { r.why = 'no pre-shared key for peer'; r.ikeErr = 'Failed to locate an item in the database'; return r; }
  if (kp.psk !== peer.psk) { r.why = 'pre-shared key mismatch'; r.ikeErr = 'AUTHENTICATION_FAILED'; return r; }
  // proposition IKEv2 : politique explicite sinon « smart defaults » (AES-CBC-256 / SHA512 / groupe 19)
  const props = Object.values(ios.ike.pols).flatMap(p => p.props.map(n => ios.ike.props[n]).filter(Boolean));
  const ok = pr => (pr.enc || []).some(e => AWS_ENC.includes(e)) && ((pr.enc || []).every(e => /gcm/.test(e)) || (pr.int || []).some(x => AWS_INT.includes(x))) && (pr.grp || []).some(g => AWS_DH.includes(g));
  const chosen = props.length ? props.find(ok) : { enc: ['aes-cbc-256'], int: ['sha512'], grp: [19], def: true };
  if (!chosen) { r.why = 'no proposal chosen'; r.ikeErr = 'NO_PROPOSAL_CHOSEN'; return r; }
  const ts = prof.ts ? ios.ipsec.ts[prof.ts] : { t: ['esp-aes', '256', 'esp-sha-hmac'] };
  if (prof.ts && !ts) { r.why = 'transform-set missing'; return r; }
  if (ts.t.some(x => /3des|md5|^esp-des$/.test(x))) { r.why = 'ESP proposal refused'; r.ikeErr = 'NO_PROPOSAL_CHOSEN (child SA)'; return r; }
  r.ike = true; r.up = true; r.prop = chosen; r.src = src; return r;
}
// à quel pair correspond un voisin BGP configuré sur rt-siege
function bgpPeerFor(L, ios, nip, tuns) {
  for (const t of Object.values(tuns)) {
    if (!t.up || !t.peer) continue; const i = ios.ifs[t.name]; if (!i.ip) continue;
    if (t.peer.kind === 'aws') { const c = pc(t.peer.inside); if (c && n2ip(c.n + 1) === nip) return { kind: 'aws', t, ifn: t.name, asn: +t.peer.vpn._asn, expAsn: t.peer.cgwAsn, vpn: t.peer.vpn, idx: t.peer.idx, okIp: i.ip === n2ip(c.n + 2) && m2len(i.mask) === 30 }; }
    if (t.peer.kind === 'azure') { const g = t.peer.gw.bgpSettings; const apipa = g.bgpPeeringAddresses[0].customBgpIpAddresses[0]; if (nip === apipa || nip === g.bgpPeeringAddress) return { kind: 'azure', t, ifn: t.name, asn: g.asn, expAsn: t.peer.cgwAsn, conn: t.peer.conn, lng: t.peer.lng, gw: t.peer.gw, needMh: nip === g.bgpPeeringAddress, okIp: !!(t.peer.lng.bgpSettings && t.peer.lng.bgpSettings.bgpPeeringAddress === i.ip) }; }
  }
  for (const vif of L.dx.vifs) {
    if (vif.amazonAddress.split('/')[0] !== nip || vif.virtualInterfaceState === 'deleted') continue;
    const conn = L.dx.conns.find(c => c.connectionId === vif.connectionId);
    const sub = Object.entries(ios.ifs).find(([n, i]) => /^GigabitEthernet0\/1\.\d+$/.test(n) && i.enc === vif.vlan && !i.shut && i.ip === vif.customerAddress.split('/')[0]);
    const parent = ios.ifs['GigabitEthernet0/1'];
    const gw = L.dx.gws.find(g => g.directConnectGatewayId === vif.directConnectGatewayId);
    return { kind: 'dx', vif, conn, gw, l2: !!(sub && parent && !parent.shut && conn && conn.connectionState === 'available'), ifn: sub ? sub[0] : null, asn: gw ? +gw.amazonSideAsn : null, expAsn: vif.asn, okIp: !!sub };
  }
  return null;
}
function pfxListOk(ios, name, p) {
  const pl = ios.pl[name]; if (!pl) return true; // liste inexistante référencée : IOS laisse passer
  const c = pc(p); for (const e of pl.slice().sort((a, b) => a.seq - b.seq)) { const x = pc(e.p); if (!x) continue; const ge = e.ge || x.len, le = e.le || (e.ge ? 32 : x.len); if (((c.n & x.mask) >>> 0) === x.n && c.len >= Math.max(x.len, ge) && c.len <= le) return e.act === 'permit'; }
  return false; // deny implicite en fin de liste
}
function applyRm(ios, name, route) {
  if (!name) return route; const rm = ios.rm[name]; if (!rm) return null; // route-map inexistante : rien ne passe
  for (const e of rm.slice().sort((a, b) => a.seq - b.seq)) {
    const m = !e.match.pl || !e.match.pl.length || e.match.pl.some(n => ios.pl[n] && pfxListOk(ios, n, route.p));
    if (!m) continue; if (e.act === 'deny') return null;
    const r = Object.assign({}, route, { path: route.path.slice() }); if (e.set.lp != null) r.lp = e.set.lp; if (e.set.med != null) r.med = e.set.med; if (e.set.prepend) r.path = e.set.prepend.concat(r.path); return r;
  }
  return null;
}
function iosRib0(ios) { // connectées, locales et statiques
  const rib = [];
  for (const [n, i] of Object.entries(ios.ifs)) if (i.ip && !i.shut && (!i.tun || i._up) && (!/\.\d+$/.test(n) || i.enc)) { const len = m2len(i.mask); rib.push({ p: n2ip((ip2n(i.ip) & lmask(len)) >>> 0) + '/' + len, code: 'C', ifn: n, ad: 0 }); if (len < 32) rib.push({ p: i.ip + '/32', code: 'L', ifn: n, ad: 0 }); }
  for (const r of ios.routes) { const len = m2len(r.m); const p = r.p + '/' + len; const via = r.nh ? rib.find(x => x.code === 'C' && inC(r.nh, x.p)) : null; const ifOk = r.ifn ? ios.ifs[r.ifn] && !ios.ifs[r.ifn].shut && (!ios.ifs[r.ifn].tun || ios.ifs[r.ifn]._up) : true; if ((r.nh && !r.ifn ? via : true) && ifOk) rib.push({ p, code: 'S', nh: r.nh, ifn: r.ifn || (via ? via.ifn : null), ad: r.ad || 1 }); }
  return rib;
}
function compute0(L) {
  const ios = L.onp.ios; const peers = remotePeers(L);
  const tuns = {}; for (const n of Object.keys(ios.ifs)) if (/^Tunnel/.test(n)) { tuns[n] = tunnelEval(L, ios, n, peers); ios.ifs[n]._up = tuns[n].up; }
  const bgp = ios.bgp; const nbrs = {};
  if (bgp) for (const [nip, nb] of Object.entries(bgp.nbrs)) {
    const p = bgpPeerFor(L, ios, nip, tuns); const s = { ip: nip, cfg: nb, peer: p, state: 'Active', why: '' };
    const act = nb.act != null ? nb.act : !bgp.noDef;
    if (nb.ras == null) s.why = 'remote-as manquant';
    else if (nb.shut) { s.state = 'Idle (Admin)'; s.why = 'neighbor shutdown'; }
    else if (!p) s.why = 'aucun pair ne répond à cette adresse';
    else if (p.kind === 'dx' && !p.l2) s.why = 'pas de liaison 802.1Q vers le VIF (sous-interface, VLAN ou adresse)';
    else if (!p.okIp) s.why = 'adresse locale incorrecte pour ce pair';
    else if (p.kind === 'azure' && p.needMh && !nb.mh) s.why = 'pair à plusieurs sauts : ebgp-multihop requis';
    else if (+nb.ras !== +p.asn) { s.why = `remote-as ${nb.ras} configuré, le pair est dans l'AS ${p.asn}`; s.notif = `%BGP-3-NOTIFICATION: sent to neighbor ${nip} passive 2/2 (peer in wrong AS) 2 bytes ${(+p.asn).toString(16).toUpperCase().padStart(4, '0')}`; }
    else if (+bgp.asn !== +p.expAsn) { s.why = `le pair attend l'AS ${p.expAsn}, rt-siege annonce ${bgp.asn}`; s.notif = `%BGP-3-NOTIFICATION: received from neighbor ${nip} active 2/2 (peer in wrong AS) 2 bytes ${(+bgp.asn).toString(16).toUpperCase().padStart(4, '0')}`; }
    else if (p.kind === 'dx' && (p.vif.authKey || '') !== (nb.pw || '')) { s.why = 'mot de passe MD5 différent'; s.notif = `%TCP-6-BADAUTH: ${nb.pw ? 'Invalid' : 'No'} MD5 digest from ${nip}(179) to ${p.vif.customerAddress.split('/')[0]}(${(hash(nip) % 30000) + 20000}) tableid - 0`; s.state = 'Idle'; }
    else if (!act) { s.why = 'neighbor non activé dans address-family ipv4'; s.state = 'Idle'; }
    else s.state = 'Established';
    nbrs[nip] = s;
  }
  const adv = {}; let rcv = {}; let res = null;
  for (let it = 0; it < 5; it++) {
    const rib0 = iosRib0(ios); const paths = {};
    for (const [nip, s] of Object.entries(nbrs)) {
      if (s.state !== 'Established') continue;
      for (const r0 of rcv[nip] || []) {
        if (r0.path.includes(+bgp.asn)) continue;
        let r = { p: r0.p, nh: nip, path: r0.path.slice(), lp: 100, med: r0.med, origin: 'i', from: nip, kind: s.peer.kind };
        if (s.cfg.plIn && !pfxListOk(ios, s.cfg.plIn, r.p)) continue;
        if (s.cfg.rmIn) { r = applyRm(ios, s.cfg.rmIn, r); if (!r) continue; }
        (paths[r.p] = paths[r.p] || []).push(r);
      }
    }
    if (bgp) for (const n of bgp.nets) { const p = n.p + '/' + m2len(n.m); if (rib0.some(x => x.p === p && x.code !== 'L')) (paths[p] = paths[p] || []).push({ p, nh: '0.0.0.0', path: [], lp: 100, med: 0, origin: 'i', local: true, weight: 32768 }); }
    for (const p of Object.keys(paths)) { const ps = paths[p]; ps.sort((a, b) => (b.weight || 0) - (a.weight || 0) || b.lp - a.lp || a.path.length - b.path.length || (a.med || 0) - (b.med || 0) || ip2n(a.nh) - ip2n(b.nh)); ps.forEach((x, i) => { x.best = i === 0; x.multi = false; }); const mp = (bgp && bgp.maxPaths) || 1; if (mp > 1) ps.forEach((x, i) => { if (i > 0 && i < mp && !x.local && x.lp === ps[0].lp && x.path.length === ps[0].path.length && x.path[0] === ps[0].path[0]) x.multi = true; }); }
    for (const [nip, s] of Object.entries(nbrs)) {
      adv[nip] = []; if (s.state !== 'Established') continue;
      for (const [p, ps] of Object.entries(paths)) {
        const b = ps[0]; if (b.from === nip) continue; if (b.path.includes(+s.peer.asn)) continue;
        let r = { p, path: [+bgp.asn].concat(b.path), med: 0 };
        if (s.cfg.plOut && !pfxListOk(ios, s.cfg.plOut, p)) continue;
        if (s.cfg.rmOut) { const rr = applyRm(ios, s.cfg.rmOut, { p, path: b.path.slice(), lp: 100 }); if (!rr) continue; r = { p, path: [+bgp.asn].concat(rr.path), med: rr.med || 0 }; }
        adv[nip].push(r);
      }
    }
    res = computeAws(L, nbrs, adv);
    res.az = computeAzure(L, nbrs, adv);
    const nr = {};
    for (const [nip, s] of Object.entries(nbrs)) {
      if (s.state !== 'Established') continue; const p = s.peer;
      if (p.kind === 'aws') nr[nip] = (res.vpnAdv[p.vpn.VpnConnectionId] || []).map(x => ({ p: x.p, path: x.path, med: 100 }));
      else if (p.kind === 'dx') nr[nip] = (res.dxAdv[p.vif.directConnectGatewayId] || []).map(x => ({ p: x, path: [+p.asn] }));
      else if (p.kind === 'azure') nr[nip] = res.az.adv.map(x => ({ p: x.p, path: x.path }));
    }
    const same = JSON.stringify(nr) === JSON.stringify(rcv); rcv = nr;
    res.ios = { tuns, nbrs, paths, rib0, adv: JSON.parse(JSON.stringify(adv)), rcv };
    if (same && it > 0) break;
  }
  res.ios.rib = iosRib(ios, res.ios);
  return res;
}
function iosRib(ios, st) {
  const rib = st.rib0.slice();
  for (const [p, ps] of Object.entries(st.paths)) { const b = ps[0]; if (b.local) continue; if (rib.some(x => x.p === p && x.ad < 20)) continue; const s = st.nbrs[b.from]; rib.push({ p, code: 'B', nh: b.nh, ifn: s && s.peer ? s.peer.ifn : null, ad: 20, kind: b.kind, alt: ps.filter(x => x.multi).map(x => ({ nh: x.nh, ifn: st.nbrs[x.from] && st.nbrs[x.from].peer.ifn })) }); }
  return rib;
}
// ----------------------------------------------------------------- AWS : télémétrie VPN, tables du TGW, annonces
function computeAws(L, nbrs, adv) {
  const out = { tgw: {}, vpnTel: {}, vpnAdv: {}, dxAdv: {}, vifBgp: {} };
  for (const v of L.aws.vpns) {
    out.vpnTel[v.VpnConnectionId] = v.Options.TunnelOptions.map((t, i) => {
      const s = Object.values(nbrs).find(x => x.peer && x.peer.kind === 'aws' && x.peer.vpn === v && x.peer.idx === i);
      const ipsec = v.State === 'available' && Object.values(L.onp.ios.ifs).some(f => f._up && f.tun && f.tun.dst === t.OutsideIpAddress);
      const up = ipsec && (v.Options.StaticRoutesOnly || (s && s.state === 'Established'));
      const n = s && s.state === 'Established' ? (adv[s.ip] || []).length : 0;
      return { AcceptedRouteCount: n, LastStatusChange: iso(L), OutsideIpAddress: t.OutsideIpAddress, Status: up ? 'UP' : 'DOWN', StatusMessage: up ? `${n} BGP ROUTES` : ipsec ? 'IPSEC IS UP' : '' };
    });
  }
  for (const vif of L.dx.vifs) { const s = Object.values(nbrs).find(x => x.peer && x.peer.kind === 'dx' && x.peer.vif === vif); out.vifBgp[vif.virtualInterfaceId] = { up: !!(s && s.state === 'Established'), l2: !!(s && s.peer.l2), routes: s && s.state === 'Established' ? (adv[s.ip] || []) : [] }; }
  for (const rt of L.aws.trtb) {
    if (rt.State === 'deleted') continue; const cand = {};
    const push = (p, c) => { (cand[p] = cand[p] || []).push(c); };
    for (const st of rt._static) push(st.p, { type: 'static', att: st.att, bh: !st.att, pri: 0, len: 0 });
    for (const aid of rt._prop) {
      const a = L.aws.tatt.find(x => x.TransitGatewayAttachmentId === aid); if (!a || a.State !== 'available') continue;
      if (a.ResourceType === 'vpc') { const v = A.byId(L, a.ResourceId); if (v) v.CidrBlockAssociationSet.forEach(c => push(c.CidrBlock, { type: 'propagated', att: aid, pri: 1, len: 0 })); }
      if (a.ResourceType === 'direct-connect-gateway') for (const vif of L.dx.vifs.filter(x => x.directConnectGatewayId === a.ResourceId)) { const b = out.vifBgp[vif.virtualInterfaceId]; if (b && b.up) b.routes.filter(r => !r.path.includes(+((L.aws.tgws.find(t => t.TransitGatewayId === rt.TransitGatewayId) || { Options: {} }).Options.AmazonSideAsn))).forEach(r => push(r.p, { type: 'propagated', att: aid, pri: 2, len: r.path.length })); }
      if (a.ResourceType === 'vpn') {
        const v = L.aws.vpns.find(x => x.VpnConnectionId === a.ResourceId); if (!v) continue; const seen = {};
        for (const s of Object.values(nbrs)) if (s.peer && s.peer.kind === 'aws' && s.peer.vpn === v && s.state === 'Established') for (const r of adv[s.ip] || []) { if (r.path.includes(+v._asn)) continue; if (seen[r.p] == null || seen[r.p] > r.path.length) seen[r.p] = r.path.length; }
        Object.entries(seen).forEach(([p, l]) => push(p, { type: 'propagated', att: aid, pri: 3, len: l }));
      }
    }
    const routes = [];
    for (const [p, cs] of Object.entries(cand)) { cs.sort((a, b) => a.pri - b.pri || a.len - b.len); const b = cs[0]; routes.push({ p, type: b.type, att: b.att, state: b.bh ? 'blackhole' : 'active', alts: cs.slice(1) }); }
    routes.sort((a, b) => pc(a.p).n - pc(b.p).n || pc(a.p).len - pc(b.p).len);
    out.tgw[rt.TransitGatewayRouteTableId] = routes;
  }
  for (const v of L.aws.vpns) {
    const a = L.aws.tatt.find(x => x.ResourceType === 'vpn' && x.ResourceId === v.VpnConnectionId && x.State === 'available');
    const rt = a && a.Association && a.Association.State === 'associated' ? out.tgw[a.Association.TransitGatewayRouteTableId] : null;
    out.vpnAdv[v.VpnConnectionId] = rt ? rt.filter(r => r.state === 'active' && r.att !== a.TransitGatewayAttachmentId).map(r => ({ p: r.p, path: [+v._asn] })) : [];
  }
  for (const g of L.dx.gws) { const as = L.dx.assocs.filter(x => x.directConnectGatewayId === g.directConnectGatewayId && x.associationState === 'associated'); out.dxAdv[g.directConnectGatewayId] = [...new Set(as.flatMap(x => x.allowedPrefixesToDirectConnectGateway.map(y => y.cidr)))]; }
  return out;
}
// ----------------------------------------------------------------- Azure : routes apprises et annoncées par la passerelle VPN
function computeAzure(L, nbrs, adv) {
  const gw = L.az.gws[0]; const res = { learned: [], adv: [], conn: {} };
  if (!gw) return res;
  const hub = AZR.vnet(L, gw.vnet);
  for (const c of L.az.conns) {
    const s = Object.values(nbrs).find(x => x.peer && x.peer.kind === 'azure' && x.peer.conn === c);
    const ipsec = Object.values(L.onp.ios.ifs).some(f => f._up && f.tun && f.tun.dst === gw.publicIp);
    res.conn[c.name] = { status: ipsec ? 'Connected' : 'NotConnected', bgp: !!(s && s.state === 'Established') };
    const lng = L.az.lngs.find(x => x.name === c.lng);
    if (ipsec && c.enableBgp && s && s.state === 'Established') for (const r of adv[s.ip] || []) res.learned.push({ p: r.p, nh: s.ip, path: r.path, origin: 'EBgp', src: s.ip });
    if (ipsec && lng && !c.enableBgp) for (const p of lng.localNetworkAddressSpace.addressPrefixes) res.learned.push({ p, nh: lng.gatewayIpAddress, path: [], origin: 'Network', src: lng.gatewayIpAddress });
  }
  if (hub) {
    const pre = hub.addressSpace.addressPrefixes.slice();
    for (const pe of hub.virtualNetworkPeerings) { const rv = AZR.vnetById(L, pe.remoteVirtualNetwork.id); if (!rv || pe.peeringState !== 'Connected' || !pe.allowGatewayTransit) continue; const back = rv.virtualNetworkPeerings.find(x => AZR.vnetById(L, x.remoteVirtualNetwork.id) === hub); if (back && back.useRemoteGateways && back.peeringState === 'Connected') pre.push(...rv.addressSpace.addressPrefixes); }
    res.adv = pre.map(p => ({ p, path: [gw.bgpSettings.asn] }));
  }
  return res;
}
// routes effectives d'un sous-réseau Azure (même logique que « az network nic show-effective-route-table »)
function azEffective(L, vnetName, subnetName) {
  const c = compute(L); const v = AZR.vnet(L, vnetName); if (!v) return [];
  const s = v.subnets.find(x => x.name === subnetName); const out = [];
  v.addressSpace.addressPrefixes.forEach(p => out.push({ source: 'Default', state: 'Active', addressPrefix: [p], nextHopType: 'VnetLocal', nextHopIpAddress: [] }));
  for (const pe of v.virtualNetworkPeerings) if (pe.peeringState === 'Connected' && pe.allowVirtualNetworkAccess) { const rv = AZR.vnetById(L, pe.remoteVirtualNetwork.id); if (rv) rv.addressSpace.addressPrefixes.forEach(p => out.push({ source: 'Default', state: 'Active', addressPrefix: [p], nextHopType: 'VNetPeering', nextHopIpAddress: [] })); }
  const rt = s && s.routeTable ? AZR.rt(L, s.routeTable.id) : null;
  const gw = L.az.gws[0]; let gwOk = false;
  if (gw) {
    if (gw.vnet === v.name) gwOk = true;
    else { const hub = AZR.vnet(L, gw.vnet); const pe = v.virtualNetworkPeerings.find(x => x.useRemoteGateways && x.peeringState === 'Connected' && AZR.vnetById(L, x.remoteVirtualNetwork.id) === hub); if (pe && hub) { const back = hub.virtualNetworkPeerings.find(x => AZR.vnetById(L, x.remoteVirtualNetwork.id) === v); gwOk = !!(back && back.allowGatewayTransit); } }
  }
  if (gwOk && !(rt && rt.disableBgpRoutePropagation)) { const seen = new Set(); for (const r of c.az.learned) if (!seen.has(r.p)) { seen.add(r.p); out.push({ source: 'VirtualNetworkGateway', state: 'Active', addressPrefix: [r.p], nextHopType: 'VirtualNetworkGateway', nextHopIpAddress: [gw.bgpSettings.bgpPeeringAddress] }); } }
  out.push({ source: 'Default', state: 'Active', addressPrefix: ['0.0.0.0/0'], nextHopType: 'Internet', nextHopIpAddress: [] });
  for (const p of ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10']) out.push({ source: 'Default', state: 'Active', addressPrefix: [p], nextHopType: 'None', nextHopIpAddress: [] });
  if (rt) for (const r of rt.routes) out.push({ source: 'User', state: 'Active', addressPrefix: [r.addressPrefix], nextHopType: r.nextHopType, nextHopIpAddress: r.nextHopIpAddress ? [r.nextHopIpAddress] : [], name: r.name });
  for (const r of out) {
    if (r.source !== 'User' && out.some(x => x.source === 'User' && x.addressPrefix[0] === r.addressPrefix[0])) r.state = 'Invalid';
    if (r.source === 'Default' && out.some(x => x.source === 'VirtualNetworkGateway' && x.addressPrefix[0] === r.addressPrefix[0])) r.state = 'Invalid';
  }
  return out;
}

// ===================================================================== hôtes et parcours des paquets
function hosts(L) {
  const h = ONP_HOSTS.map(x => ({ name: x.name, ip: x.ip, dom: 'onp' }));
  for (const i of L.aws.insts) if (i.State.Name === 'running') h.push({ name: tag(i) || i.InstanceId, ip: i.PrivateIpAddress, dom: 'aws', subnet: i.SubnetId, vpc: i.VpcId, sgs: i.SecurityGroups.map(g => g.GroupId), id: i.InstanceId });
  for (const e of L.r53.eps) if (e.Status === 'OPERATIONAL') for (const a of e._ips) { const s = A.sub(L, a.SubnetId); if (s) h.push({ name: e.Name || e.Id, ip: a.Ip, dom: 'aws', subnet: s.SubnetId, vpc: s.VpcId, sgs: e.SecurityGroupIds, resolver: e.Direction }); }
  for (const vm of L.az.vms) h.push({ name: vm.name, ip: vm.ip, dom: 'az', vnet: vm.vnet, subnet: vm.subnet });
  const fwv = L.az.vnets.find(v => v.subnets.some(s => s.name === 'AzureFirewallSubnet'));
  if (fwv) h.push({ name: 'afw-hub', ip: '10.60.0.4', dom: 'az', vnet: fwv.name, subnet: 'AzureFirewallSubnet', nva: true });
  return h;
}
const hostByIp = (L, ip) => hosts(L).find(h => h.ip === ip) || null;
const hostByName = (L, n) => { n = String(n || '').toLowerCase().replace(/\.aurora\.local\.?$/, ''); return hosts(L).find(h => h.name.toLowerCase() === n || h.ip === n) || null; };
function sgAllows(L, sgIds, proto, port, src) {
  return (sgIds || []).some(id => { const g = L.aws.sgs.find(x => x.GroupId === id); if (!g) return false; return g.IpPermissions.some(p => (p.IpProtocol === '-1' || p.IpProtocol === proto) && (p.IpProtocol === '-1' || proto === 'icmp' || (port >= p.FromPort && port <= p.ToPort)) && ((p.IpRanges || []).some(r => inC(src, r.CidrIp)) || (p.UserIdGroupPairs || []).some(u => hosts(L).some(h => h.ip === src && (h.sgs || []).includes(u.GroupId))))); });
}
function locOf(L, h) {
  if (h.dom === 'onp') return { k: 'onp-host' };
  if (h.dom === 'aws') return { k: 'sub', id: h.subnet };
  if (h.dom === 'az') return h.nva ? { k: 'nva' } : { k: 'azs', vnet: h.vnet, subnet: h.subnet };
  return { k: 'inet' };
}
// fait avancer un paquet de saut en saut ; renvoie { ok, hops, why, fw, via }
function forward(L, start, dst, o) {
  o = o || {}; const c = compute(L); const hops = []; const via = new Set(); let loc = start, fw = false;
  const proto = o.proto || 'icmp', port = o.port || 0, src = o.src;
  const fail = why => ({ ok: false, hops, why, fw, via: [...via] });
  const deliver = h => ({ ok: true, hops, host: h, fw, via: [...via] });
  const awsDeliver = vpcId => {
    const h = hosts(L).find(x => x.ip === dst && x.vpc === vpcId); if (!h) return fail('aucune interface ' + dst + ' dans ' + vpcId);
    if (proto !== 'reply' && h.sgs && !sgAllows(L, h.sgs, proto, port, src)) return fail('groupe de sécurité de ' + h.name + ' : ' + proto + (port ? '/' + port : '') + ' depuis ' + src + ' refusé');
    hops.push({ n: h.name, ip: h.ip }); return deliver(h);
  };
  for (let n = 0; n < 24; n++) {
    if (loc.k === 'onp-host') { const h = hostByIp(L, dst); if (h && h.dom === 'onp' && inC(dst, '10.10.0.0/16') && inC(src || '10.10.0.0', '10.10.0.0/16')) return deliver(h); hops.push({ n: 'rt-siege', ip: '10.10.0.1' }); loc = { k: 'onp' }; continue; }
    if (loc.k === 'onp') {
      const ios = L.onp.ios; if (Object.values(ios.ifs).some(i => i.ip === dst && !i.shut)) return deliver({ name: 'rt-siege', ip: dst });
      const r = lpm(c.ios.rib, dst); if (!r) return fail('rt-siege : pas de route vers ' + dst);
      if (r.code === 'C') { const h = hostByIp(L, dst); return h && h.dom === 'onp' ? deliver(h) : fail('rt-siege : aucun hôte ' + dst + ' sur ' + r.ifn); }
      if (r.code === 'S' && r.nh === '10.10.0.254') { hops.push({ n: 'cœur de réseau / MPLS stade', ip: '10.10.0.254' }); const h = hostByIp(L, dst); return h && h.dom === 'onp' ? deliver(h) : fail('hôte ' + dst + ' inconnu côté stade'); }
      if (r.p === '0.0.0.0/0') { if (isPriv(dst)) return fail('rt-siege : ' + dst + ' suit la route par défaut vers le FAI (préfixe privé non appris)'); hops.push({ n: 'FAI', ip: '203.0.113.9' }); return deliver({ name: 'internet', ip: dst }); }
      const t = c.ios.tuns[r.ifn]; const s = r.code === 'B' ? c.ios.nbrs[r.nh] : null;
      if (t && t.peer && t.peer.kind === 'aws') { const v = t.peer.vpn; const a = L.aws.tatt.find(x => x.ResourceType === 'vpn' && x.ResourceId === v.VpnConnectionId); via.add('vpn'); hops.push({ n: 'VPN ' + v.VpnConnectionId + ' tunnel ' + (t.peer.idx + 1), ip: n2ip(pc(t.peer.inside).n + 1) }); if (!a || a.State !== 'available') return fail('attachement VPN du TGW indisponible'); loc = { k: 'tgw', att: a.TransitGatewayAttachmentId }; continue; }
      if (t && t.peer && t.peer.kind === 'azure') { via.add('azure'); hops.push({ n: 'Azure VPN Gateway', ip: t.peer.gw.bgpSettings.bgpPeeringAddresses[0].customBgpIpAddresses[0] }); loc = { k: 'azgw' }; continue; }
      if (s && s.peer && s.peer.kind === 'dx') { via.add('dx'); hops.push({ n: 'Direct Connect ' + s.peer.vif.virtualInterfaceId, ip: s.ip }); if (!(c.dxAdv[s.peer.vif.directConnectGatewayId] || []).some(p => inC(dst, p))) return fail('passerelle Direct Connect : ' + dst + ' hors des préfixes autorisés'); const a = L.aws.tatt.find(x => x.ResourceType === 'direct-connect-gateway' && x.ResourceId === s.peer.vif.directConnectGatewayId && x.State === 'available'); if (!a) return fail('passerelle Direct Connect sans attachement TGW'); loc = { k: 'tgw', att: a.TransitGatewayAttachmentId }; continue; }
      return fail('rt-siege : prochain saut inutilisable pour ' + dst);
    }
    if (loc.k === 'tgw') {
      const a = L.aws.tatt.find(x => x.TransitGatewayAttachmentId === loc.att);
      if (!a || !a.Association || a.Association.State !== 'associated') return fail('attachement ' + loc.att + ' associé à aucune table du TGW : paquet jeté');
      const rtid = a.Association.TransitGatewayRouteTableId; hops.push({ n: 'TGW ' + a.TransitGatewayId + ' (' + rtid + ')' });
      const r = lpm(c.tgw[rtid] || [], dst);
      if (!r) return fail('table ' + rtid + ' : aucune route vers ' + dst);
      if (r.state === 'blackhole') return fail('table ' + rtid + ' : route ' + r.p + ' en blackhole');
      const b = L.aws.tatt.find(x => x.TransitGatewayAttachmentId === r.att);
      if (b.ResourceType === 'vpc') { const v = A.byId(L, b.ResourceId); if (!v.CidrBlockAssociationSet.some(cc => inC(dst, cc.CidrBlock))) return fail('le TGW livre dans ' + v.VpcId + ' mais ' + dst + ' n\'y est pas'); return awsDeliver(v.VpcId); }
      if (b.ResourceType === 'vpn') { const v = L.aws.vpns.find(x => x.VpnConnectionId === b.ResourceId); const tl = (c.vpnTel[v.VpnConnectionId] || []).findIndex(x => x.Status === 'UP'); if (tl < 0) return fail('VPN ' + v.VpnConnectionId + ' : aucun tunnel UP'); via.add('vpn'); hops.push({ n: 'VPN ' + v.VpnConnectionId + ' tunnel ' + (tl + 1) }); loc = { k: 'onp' }; continue; }
      if (b.ResourceType === 'direct-connect-gateway') { const vif = L.dx.vifs.find(x => x.directConnectGatewayId === b.ResourceId && c.vifBgp[x.virtualInterfaceId] && c.vifBgp[x.virtualInterfaceId].up); if (!vif) return fail('Direct Connect : aucun VIF opérationnel'); via.add('dx'); hops.push({ n: 'Direct Connect ' + vif.virtualInterfaceId, ip: vif.customerAddress.split('/')[0] }); loc = { k: 'onp' }; continue; }
      return fail('type d\'attachement non géré');
    }
    if (loc.k === 'sub') {
      const s = A.sub(L, loc.id); if (!s) return fail('sous-réseau introuvable'); const rt = A.rtbOf(L, s.SubnetId);
      const r = lpm(A.routesOf(L, rt).filter(x => x.DestinationCidrBlock), dst, 'DestinationCidrBlock');
      if (!r) return fail('table ' + rt.RouteTableId + ' : aucune route vers ' + dst);
      if (r.State === 'blackhole') return fail('table ' + rt.RouteTableId + ' : route ' + r.DestinationCidrBlock + ' en blackhole');
      if (r.GatewayId === 'local') return awsDeliver(s.VpcId);
      if (r.NatGatewayId) { const ng = A.byId(L, r.NatGatewayId); if (ng.State !== 'available') return fail('passerelle NAT ' + ng.NatGatewayId + ' : état ' + ng.State); if (isPriv(dst)) return fail('passerelle NAT publique : destination privée ' + dst); hops.push({ n: 'NAT ' + ng.NatGatewayId, ip: ng.NatGatewayAddresses[0].PrivateIp }); via.add('nat'); loc = { k: 'sub', id: ng.SubnetId, nat: true }; continue; }
      if (r.GatewayId && /^igw-/.test(r.GatewayId)) { if (isPriv(dst)) return fail('passerelle Internet : destination privée ' + dst); const inst = L.aws.insts.find(i => i.PrivateIpAddress === src && i.SubnetId === s.SubnetId); if (!loc.nat && !(inst && inst.PublicIpAddress)) return fail('passerelle Internet : la source n\'a pas d\'IPv4 publique (sous-réseau privé sans NAT ?)'); hops.push({ n: 'IGW ' + r.GatewayId }); via.add('igw'); return deliver({ name: 'internet', ip: dst }); }
      if (r.VpcPeeringConnectionId) { const p = A.byId(L, r.VpcPeeringConnectionId); const other = p.RequesterVpcInfo.VpcId === s.VpcId ? p.AccepterVpcInfo.VpcId : p.RequesterVpcInfo.VpcId; const ov = A.byId(L, other); hops.push({ n: 'peering ' + p.VpcPeeringConnectionId }); via.add('pcx'); if (!ov || !ov.CidrBlockAssociationSet.some(cc => inC(dst, cc.CidrBlock))) return fail('peering ' + p.VpcPeeringConnectionId + ' : routage de transit non pris en charge (' + dst + ' n\'est pas dans le VPC pair)'); return awsDeliver(other); }
      if (r.GatewayId && /^vpce-/.test(r.GatewayId)) { hops.push({ n: 'point de terminaison ' + r.GatewayId }); return deliver({ name: 's3', ip: dst }); }
      if (r.TransitGatewayId) { const a = L.aws.tatt.find(x => x.ResourceType === 'vpc' && x.ResourceId === s.VpcId && x.TransitGatewayId === r.TransitGatewayId && x.State === 'available'); if (!a) return fail('le VPC ' + s.VpcId + ' n\'a pas d\'attachement disponible sur ' + r.TransitGatewayId); const azs = a._subnets.map(id => (A.sub(L, id) || {}).AvailabilityZone); if (!azs.includes(s.AvailabilityZone)) return fail('attachement TGW sans sous-réseau dans ' + s.AvailabilityZone + ' : le trafic de cette AZ ne peut pas entrer dans le TGW'); via.add('tgw'); loc = { k: 'tgw', att: a.TransitGatewayAttachmentId }; continue; }
      return fail('cible de route non gérée');
    }
    if (loc.k === 'azs' || loc.k === 'nva' || loc.k === 'azgw') {
      const vn = loc.k === 'azs' ? loc.vnet : (L.az.gws[0] || {}).vnet; const sn = loc.k === 'azs' ? loc.subnet : loc.k === 'nva' ? 'AzureFirewallSubnet' : 'GatewaySubnet';
      if (loc.k === 'nva') { fw = true; via.add('fw'); }
      const eff = azEffective(L, vn, sn).filter(r => r.state === 'Active').map(x => Object.assign({ p: x.addressPrefix[0] }, x));
      const r = lpm(eff, dst);
      if (!r || r.nextHopType === 'None') return fail('Azure ' + vn + '/' + sn + ' : aucune route vers ' + dst + ' (saut « None »)');
      if (r.nextHopType === 'VnetLocal' || r.nextHopType === 'VNetPeering') { const h = hostByIp(L, dst); if (!h || h.dom !== 'az') return fail('Azure : aucune interface ' + dst); hops.push({ n: h.name, ip: h.ip }); return deliver(h); }
      if (r.nextHopType === 'VirtualAppliance') { if (loc.k === 'nva') return fail('boucle : le pare-feu se renvoie le trafic'); hops.push({ n: 'afw-hub (Azure Firewall)', ip: r.nextHopIpAddress[0] }); loc = { k: 'nva' }; continue; }
      if (r.nextHopType === 'VirtualNetworkGateway') { if (loc.k === 'azgw') return fail('boucle sur la passerelle'); const t = Object.values(c.ios.tuns).find(x => x.up && x.peer && x.peer.kind === 'azure'); if (!t) return fail('passerelle VPN Azure : tunnel vers le siège indisponible'); via.add('azure'); hops.push({ n: 'Azure VPN Gateway', ip: r.nextHopIpAddress[0] }); loc = { k: 'onp' }; continue; }
      if (r.nextHopType === 'Internet') { if (isPriv(dst)) return fail('Azure : ' + dst + ' sortirait vers Internet'); hops.push({ n: 'Internet' }); return deliver({ name: 'internet', ip: dst }); }
      return fail('type de saut Azure non géré');
    }
    if (loc.k === 'inet') return deliver({ name: 'internet', ip: dst });
  }
  return fail('boucle de routage (TTL expiré)');
}
// ping : aller, retour, et cohérence vis-à-vis d'un pare-feu à états (Azure Firewall)
function ping(L, from, dst, o) {
  o = o || {}; const src = o.src || from.ip; const h = hostByIp(L, dst);
  const f = forward(L, from.loc || locOf(L, from), dst, { src, proto: o.proto || 'icmp', port: o.port });
  if (!f.ok) return { ok: false, fwd: f, why: f.why };
  if (!h || !isPriv(dst)) return { ok: true, fwd: f };
  const back = forward(L, locOf(L, h), src, { src: dst, proto: 'reply' });
  if (!back.ok) return { ok: false, fwd: f, back, why: 'retour : ' + back.why };
  if (f.fw !== back.fw) return { ok: false, fwd: f, back, why: 'routage asymétrique : le pare-feu Azure ne voit qu\'un sens du flux et rejette le reste (session inconnue)' };
  return { ok: true, fwd: f, back };
}

// ===================================================================== DNS hybride
function resolveFrom(L, fromHost, name, server) {
  name = String(name || '').toLowerCase().replace(/\.$/, '');
  const answerAws = (vpcId, n) => {
    const zones = L.r53.zones.filter(z => z.Config.PrivateZone && z._vpcs.some(v => v.VPCId === vpcId) && (n === z.Name.replace(/\.$/, '') || n.endsWith('.' + z.Name.replace(/\.$/, ''))));
    if (!zones.length) return null; const z = zones.sort((a, b) => b.Name.length - a.Name.length)[0];
    const r = z._rr.filter(x => x.Name.replace(/\.$/, '') === n && x.Type === 'A');
    return r.length ? { ok: true, ips: r[0].ResourceRecords.map(x => x.Value), ttl: r[0].TTL, by: 'phz', zone: z.Name } : { ok: false, rcode: 'NXDOMAIN', by: 'phz', zone: z.Name };
  };
  const onpAnswer = n => { if (n === 'aurora.local' || n.endsWith('.aurora.local')) { const k = n.replace(/\.aurora\.local$/, ''); return AURORA_LOCAL[k] ? { ok: true, ips: [AURORA_LOCAL[k]], ttl: 1200, by: 'ad' } : { ok: false, rcode: 'NXDOMAIN', by: 'ad' }; } return null; };
  const pub = n => PUBLIC_DNS[n] ? { ok: true, ips: [PUBLIC_DNS[n]], ttl: 300, by: 'public' } : { ok: false, rcode: 'NXDOMAIN', by: 'public' };
  const viaServer = (srvIp, fromLoc, srcIp, depth) => {
    const sh = hostByIp(L, srvIp); if (!sh) return { ok: false, timeout: true, why: 'aucun serveur DNS à ' + srvIp };
    const p = ping(L, { ip: srcIp, loc: fromLoc }, srvIp, { proto: 'udp', port: 53, src: srcIp });
    if (!p.ok) return { ok: false, timeout: true, why: p.why };
    if (sh.dom === 'onp' && /^SRV-AD/.test(sh.name)) {
      const a = onpAnswer(name); if (a) return a;
      const f = L.onp.fwd.find(z => name === z.zone || name.endsWith('.' + z.zone));
      if (f && !depth) { for (const t of f.to) { const r = viaServer(t, { k: 'onp-host' }, srvIp, 1); if (!r.timeout) return Object.assign(r, { fwd: t }); } return { ok: false, rcode: 'SERVFAIL', by: 'forwarder', why: 'redirecteur conditionnel ' + f.zone + ' sur ' + sh.name + ' : aucun serveur joignable (' + f.to.join(', ') + ')' }; }
      return pub(name);
    }
    if (sh.resolver === 'INBOUND') { const a = answerAws(sh.vpc, name); if (a) return a; return depth ? pub(name) : resolveAws(sh.vpc, name, 1); }
    return { ok: false, timeout: true, why: srvIp + ' n\'est pas un serveur DNS' };
  };
  const resolveAws = (vpcId, n, depth) => {
    const a = answerAws(vpcId, n); if (a) return a;
    const rules = L.r53.rassoc.filter(x => x.VPCId === vpcId && x.Status === 'COMPLETE').map(x => L.r53.rules.find(r => r.Id === x.ResolverRuleId)).filter(Boolean).filter(r => { const d = r.DomainName.replace(/\.$/, ''); return n === d || n.endsWith('.' + d); }).sort((x, y) => y.DomainName.length - x.DomainName.length);
    if (rules.length && !depth) {
      const r = rules[0]; const ep = L.r53.eps.find(e => e.Id === r.ResolverEndpointId);
      if (!ep || ep.Status !== 'OPERATIONAL') return { ok: false, rcode: 'SERVFAIL', why: 'point de terminaison sortant indisponible' };
      for (const t of r.TargetIps) for (const ipa of ep._ips) { const res = viaServer(t.Ip, { k: 'sub', id: ipa.SubnetId }, ipa.Ip, 1); if (!res.timeout) return Object.assign(res, { via: 'rule', rule: r.Id }); }
      return { ok: false, rcode: 'SERVFAIL', why: 'règle ' + r.Id + ' : cibles ' + r.TargetIps.map(x => x.Ip).join(', ') + ' injoignables depuis le point de terminaison sortant' };
    }
    if (n === 'aurora.local' || n.endsWith('.aurora.local')) return { ok: false, rcode: 'NXDOMAIN', by: 'public', why: 'aurora.local est inconnu du résolveur du VPC (aucune règle de transfert associée à ce VPC)' };
    return pub(n);
  };
  if (fromHost.dom === 'aws') return server ? viaServer(server, { k: 'sub', id: fromHost.subnet }, fromHost.ip) : resolveAws(fromHost.vpc, name);
  if (fromHost.dom === 'onp') return viaServer(server || '10.10.1.10', { k: 'onp-host' }, fromHost.ip);
  if (fromHost.dom === 'az') return (name.endsWith('.aurora.local') || server) ? viaServer(server || '10.10.1.10', { k: 'azs', vnet: fromHost.vnet, subnet: fromHost.subnet }, fromHost.ip) : pub(name);
  return pub(name);
}


// ===================================================================== interpréteur Cisco IOS XE (rt-siege)
const IOS_PROMPT = { user: '>', exec: '#', conf: '(config)#', if: '(config-if)#', subif: '(config-subif)#', bgp: '(config-router)#', af: '(config-router-af)#', ikprop: '(config-ikev2-proposal)#', ikpol: '(config-ikev2-policy)#', ikkr: '(config-ikev2-keyring)#', ikpeer: '(config-ikev2-keyring-peer)#', ikprof: '(config-ikev2-profile)#', ts: '(cfg-crypto-trans)#', ipsp: '(ipsec-profile)#', rm: '(config-route-map)#' };
const PARENT = { if: 'conf', subif: 'conf', bgp: 'conf', af: 'bgp', ikprop: 'conf', ikpol: 'conf', ikkr: 'conf', ikpeer: 'ikkr', ikprof: 'conf', ts: 'conf', ipsp: 'conf', rm: 'conf' };
const iosPrompt = S => S.pending ? '' : S.L.onp.ios.host + IOS_PROMPT[S.mode];
function kw(tok, words) { if (tok == null) return null; const t = tok.toLowerCase(); const ex = words.find(w => w.toLowerCase() === t); if (ex) return ex; const h = words.filter(w => w.toLowerCase().startsWith(t)); return h.length === 1 ? h[0] : (h.length > 1 ? { amb: h } : null); }
class IosErr extends Error { constructor(kind, pos, msg) { super(msg || kind); this.kind = kind; this.pos = pos; this.msg = msg; } }
const INV = pos => { throw new IosErr('invalid', pos); };
const INC = () => { throw new IosErr('incomplete'); };
const IMSG = m => { throw new IosErr('msg', 0, m); };
function K(t, i, words) { const r = kw(t[i], words); if (r == null) { if (t[i] == null) INC(); INV(i); } if (r.amb) throw new IosErr('ambiguous', i); return r; }
function ipA(t, i) { if (t[i] == null) INC(); if (ip2n(t[i]) == null) INV(i); return t[i]; }
function numA(t, i, lo, hi) { if (t[i] == null) INC(); if (!/^\d+$/.test(t[i]) || +t[i] < lo || +t[i] > hi) INV(i); return +t[i]; }
function strA(t, i) { if (t[i] == null) INC(); return t[i]; }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function logIos(L, msg) { const ios = L.onp.ios; const d = new Date(T0 + (L.t || 0) * 7000); ios.log.push(`*${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}.${String((L.t * 137) % 1000).padStart(3, '0')}: ${msg}`); if (ios.log.length > 120) ios.log.shift(); }
function iosSession(L, name) { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return { L, name, kind: 'ios', mode: 'user', ctx: {}, noHelpKey: false, pending: null }; }
function iosSnap(L) { const c = compute(L); const t = {}, n = {}, nf = {}; for (const [k, v] of Object.entries(c.ios.tuns)) t[k] = v.up; for (const [k, v] of Object.entries(c.ios.nbrs)) { n[k] = v.state; nf[k] = v.notif; } return { t, n, nf }; }
// changements d'état (tunnels, voisins BGP) → messages syslog affichés sur la console, comme sur le vrai routeur
function iosEvents(L, b) {
  const c = compute(L); const out = [];
  const say = m => { out.push(m); logIos(L, m); };
  for (const [n, t] of Object.entries(c.ios.tuns)) { const was = b.t[n]; if ((was === undefined && t.up) || (was !== undefined && was !== t.up)) { say(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${t.up ? 'up' : 'down'}`); if (t.up) say(`%IKEV2-5-SA_UP: SA UP (local 203.0.113.10/500, remote ${L.onp.ios.ifs[n].tun.dst}/500)`); } if (!t.up && t.ikeErr && b.t[n] !== undefined && !was) { /* pas de répétition */ } }
  for (const [ip, s] of Object.entries(c.ios.nbrs)) {
    const was = b.n[ip]; const up = s.state === 'Established';
    if (up && was !== 'Established') say(`%BGP-5-ADJCHANGE: neighbor ${ip} Up `);
    else if (!up && was === 'Established') say(`%BGP-5-ADJCHANGE: neighbor ${ip} Down ${s.cfg.shut ? 'Admin. shutdown' : 'Peer closed the session'}`);
    if (!up && s.notif && b.nf[ip] !== s.notif) say(s.notif);
  }
  return out;
}
function iosExec(S, raw) {
  const L = S.L; const line = String(raw == null ? '' : raw).replace(/\s+$/, '');
  if (S.pending) { const p = S.pending; S.pending = null; return { out: p(line.trim()) || '' }; }
  if (!line.trim() || /^\s*!/.test(line)) return { out: '' };
  L.t = (L.t || 0) + 1;
  const b = iosSnap(L); let out;
  try { out = iosRun(S, line.trim()); }
  catch (e) {
    if (!(e instanceof IosErr)) throw e;
    const t = line.trim().split(/\s+/);
    if (e.kind === 'incomplete') out = '% Incomplete command.\n';
    else if (e.kind === 'ambiguous') out = `% Ambiguous command:  "${line.trim()}"`;
    else if (e.kind === 'unknown') out = `Translating "${t[0]}"...domain server (255.255.255.255)\n (255.255.255.255)\nTranslating "${t[0]}"...domain server (255.255.255.255)\n\n% Bad IP address or host name\n% Unknown command or computer name, or unable to find computer address`;
    else if (e.kind === 'msg') out = e.msg;
    else { const pre = t.slice(0, e.pos || 0).join(' '); const pos = iosPrompt(S).length + pre.length + (e.pos ? 1 : 0); out = ' '.repeat(Math.max(0, pos)) + '^\n% Invalid input detected at \'^\' marker.\n'; }
  }
  const res = typeof out === 'object' && out ? out : { out: out || '' };
  const ev = iosEvents(L, b); if (ev.length) res.out = (res.out ? res.out.replace(/\n+$/, '') + '\n' : '') + ev.join('\n');
  return res;
}
function iosRun(S, line) {
  const L = S.L, ios = L.onp.ios;
  let pipe = null; const pi = line.indexOf('|');
  if (pi > 0) { pipe = line.slice(pi + 1).trim(); line = line.slice(0, pi).trim(); }
  const t = line.split(/\s+/);
  if (S.mode === 'user' || S.mode === 'exec') return iosFilter(iosExecCmd(S, t), pipe);
  if (/^do$/i.test(t[0])) { if (!t[1]) INC(); return iosFilter(iosExecCmd(S, t.slice(1), true), pipe); }
  if (/^end$/i.test(t[0])) { S.mode = 'exec'; S.ctx = {}; logIos(L, '%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.20.15)'); return ''; }
  if (/^exit$/i.test(t[0]) || (/^exit-address-family$/i.test(t[0]) && S.mode === 'af')) { if (S.mode === 'conf') { S.mode = 'exec'; logIos(L, '%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.20.15)'); } else S.mode = PARENT[S.mode] || 'conf'; return ''; }
  ios.saved = false;
  let m = S.mode;
  const prev = S.mode;
  while (m) {
    S.mode = m; const r = IOS_MODES[m](S, t);
    if (r !== NOMATCH) return r || '';
    S.mode = prev; m = PARENT[m] || (m === 'conf' ? null : 'conf');
  }
  INV(0);
}
const NOMATCH = { nomatch: true };
function iosFilter(out, pipe) {
  if (!pipe) return out; const txt = typeof out === 'object' ? out.out : out; if (typeof txt !== 'string') return out;
  const m = /^(\S+)\s*(.*)$/.exec(pipe); if (!m) INC();
  const k = kw(m[1], ['include', 'exclude', 'begin', 'section', 'count']); if (!k || k.amb) IMSG('                    ^\n% Invalid input detected at \'^\' marker.\n'); if (!m[2]) INC();
  let re; try { re = new RegExp(m[2]); } catch (e) { re = new RegExp(m[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
  const lines = txt.split('\n'); let r;
  if (k === 'include') r = lines.filter(l => re.test(l)).join('\n');
  else if (k === 'exclude') r = lines.filter(l => !re.test(l)).join('\n');
  else if (k === 'count') r = `Number of lines which match regexp = ${lines.filter(l => re.test(l)).length}`;
  else if (k === 'begin') { const i = lines.findIndex(l => re.test(l)); r = i < 0 ? '' : lines.slice(i).join('\n'); }
  else { const res = []; let on = false; for (const l of lines) { if (/^\S/.test(l)) on = re.test(l); if (on) res.push(l); } r = res.join('\n'); }
  return typeof out === 'object' ? Object.assign({}, out, { out: r }) : r;
}
const neg = t => /^no$/i.test(t[0]) ? { no: true, t: t.slice(1), o: 1 } : { no: false, t, o: 0 };
const VIRT = /^(Tunnel\d+|Loopback\d+|GigabitEthernet0\/1\.\d+)$/;
const PHYS = ['GigabitEthernet0/0', 'GigabitEthernet0/1', 'GigabitEthernet0/2'];
const IOS_MODES = {};
IOS_MODES.conf = (S, t0) => {
  const ios = S.L.onp.ios; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['hostname', 'interface', 'ip', 'router', 'crypto', 'route-map', 'service', 'logging', 'banner', 'line', 'username', 'enable']);
  if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'hostname') { if (no) { ios.host = 'Router'; return ''; } const h = strA(t, 1); if (!/^[A-Za-z][\w-]{0,62}$/.test(h)) INV(o + 1); ios.host = h; return ''; }
  if (w === 'service' || w === 'logging' || w === 'banner' || w === 'line' || w === 'username' || w === 'enable') IMSG(`% La commande « ${w} » n'est pas utile dans ce laboratoire (configuration de base déjà en place).`);
  if (w === 'interface') {
    const raw = t.slice(1).join(''); if (!raw) INC(); const n = normIf(raw); if (!n) INV(o + 1);
    if (!ios.ifs[n]) { if (!VIRT.test(n)) INV(o + 1); if (no) IMSG('% Invalid interface ' + n); if (/^GigabitEthernet0\/1\./.test(n) || VIRT.test(n)) ios.ifs[n] = { desc: '', ip: null, mask: null, shut: false }; if (/^Tunnel/.test(n)) ios.ifs[n].tun = { src: null, dst: null, mode: 'gre ip', prot: null }; }
    if (no) { if (PHYS.includes(n)) IMSG('% Removal of physical interfaces is not permitted'); delete ios.ifs[n]; Object.values(ios.ifs).forEach(i => { if (i.tun && i.tun.src === n) i.tun.src = null; }); return ''; }
    S.ctx.ifn = n; S.mode = /\.\d+$/.test(n) ? 'subif' : 'if'; return '';
  }
  if (w === 'ip') {
    const x = K(t, 1, ['route', 'prefix-list', 'domain', 'name-server', 'routing', 'cef', 'ssh']);
    if (x === 'route') {
      const p = ipA(t, 2), m = ipA(t, 3); if (m2len(m) < 0) INV(o + 3); if (((ip2n(p) & ip2n(m)) >>> 0) !== ip2n(p)) IMSG('%Inconsistent address and mask');
      let i = 4, nh = null, ifn = null, ad = 1;
      if (t[i] == null) INC();
      if (ip2n(t[i]) != null) nh = t[i++]; else { ifn = normIf(t[i] + (t[i + 1] && /^\d/.test(t[i + 1]) ? t[++i] : '')); if (!ifn || !ios.ifs[ifn]) INV(o + i); i++; if (t[i] && ip2n(t[i]) != null) nh = t[i++]; }
      if (t[i] != null) ad = numA(t, i, 1, 255);
      const same = r => r.p === p && r.m === m && (no ? (!nh || r.nh === nh) : (r.nh === nh && r.ifn === ifn));
      if (no) { const before = ios.routes.length; ios.routes = ios.routes.filter(r => !same(r)); if (before === ios.routes.length) IMSG('%No matching route to delete'); return ''; }
      ios.routes = ios.routes.filter(r => !same(r)); ios.routes.push({ p, m, nh, ifn, ad }); return '';
    }
    if (x === 'prefix-list') {
      const name = strA(t, 2);
      if (no && t.length === 3) { delete ios.pl[name]; return ''; }
      let i = 3, seq = null; if (/^seq$/i.test(t[i] || '')) { seq = numA(t, i + 1, 1, 4294967294); i += 2; }
      if (/^description$/i.test(t[i] || '')) return '';
      const act = K(t, i, ['permit', 'deny']); const c = pc(t[i + 1]); if (!t[i + 1]) INC(); if (!c) INV(o + i + 1);
      if (c.host) IMSG(`% Invalid prefix range for ${t[i + 1]}, make sure: len < ge-value <= le-value`);
      let ge = null, le = null, j = i + 2; while (t[j]) { const g = K(t, j, ['ge', 'le']); const v = numA(t, j + 1, 1, 32); if (g === 'ge') ge = v; else le = v; j += 2; }
      if ((ge && ge <= c.len) || (le && le < c.len) || (ge && le && ge > le)) IMSG(`% Invalid prefix range for ${c.s}, make sure: len < ge-value <= le-value`);
      const pl = ios.pl[name] = ios.pl[name] || [];
      if (no) { ios.pl[name] = pl.filter(e => !(e.p === c.s && e.act === act && (!seq || e.seq === seq))); if (!ios.pl[name].length) delete ios.pl[name]; return ''; }
      if (seq == null) seq = pl.length ? Math.max(...pl.map(e => e.seq)) + 5 : 5;
      ios.pl[name] = pl.filter(e => e.seq !== seq); ios.pl[name].push({ seq, act, p: c.s, ge, le }); ios.pl[name].sort((a, b) => a.seq - b.seq); return '';
    }
    IMSG(`% « ip ${x} » est déjà configuré sur rt-siege ; ce laboratoire ne le modifie pas.`);
  }
  if (w === 'router') {
    K(t, 1, ['bgp', 'ospf', 'eigrp']) === 'bgp' || IMSG('% Seul BGP est utilisé sur rt-siege dans ce laboratoire.');
    const asn = numA(t, 2, 1, 4294967295);
    if (no) { if (ios.bgp && ios.bgp.asn === asn) ios.bgp = null; else IMSG('% BGP not running with AS ' + asn); return ''; }
    if (ios.bgp && ios.bgp.asn !== asn) IMSG(`% BGP is already running; AS is ${ios.bgp.asn}`);
    if (!ios.bgp) ios.bgp = { asn, rid: null, log: false, nbrs: {}, nets: [], noDef: false, maxPaths: 1 };
    S.mode = 'bgp'; return '';
  }
  if (w === 'crypto') {
    const x = K(t, 1, ['ikev2', 'ipsec', 'isakmp', 'map', 'pki']);
    if (x === 'isakmp' || x === 'map' || x === 'pki') IMSG(`% crypto ${x} : IKEv1 et les crypto maps ne sont pas utilisés ici. Les pairs AWS et Azure sont configurés en IKEv2 avec des interfaces de tunnel virtuelles (VTI).`);
    if (x === 'ikev2') {
      const y = K(t, 2, ['proposal', 'policy', 'keyring', 'profile']); const name = strA(t, 3);
      const tbl = { proposal: 'props', policy: 'pols', keyring: 'krs', profile: 'profs' }[y];
      if (no) { delete ios.ike[tbl][name]; return ''; }
      if (!ios.ike[tbl][name]) ios.ike[tbl][name] = { proposal: { enc: [], int: [], grp: [] }, policy: { props: [] }, keyring: { peers: {} }, profile: { matchRemote: [], authLocal: null, authRemote: null, keyring: null, life: 86400, dpd: null } }[y];
      S.ctx.ike = name; S.mode = { proposal: 'ikprop', policy: 'ikpol', keyring: 'ikkr', profile: 'ikprof' }[y]; return '';
    }
    const y = K(t, 2, ['transform-set', 'profile', 'security-association']);
    if (y === 'security-association') return '';
    const name = strA(t, 3);
    if (y === 'transform-set') {
      if (no) { delete ios.ipsec.ts[name]; return ''; }
      const tr = t.slice(4); if (!tr.length) INC();
      const ok = ['esp-aes', 'esp-gcm', 'esp-gmac', 'esp-3des', 'esp-des', 'esp-sha-hmac', 'esp-sha256-hmac', 'esp-sha384-hmac', 'esp-sha512-hmac', 'esp-md5-hmac', '128', '192', '256'];
      tr.forEach((x2, k) => { if (!ok.includes(x2.toLowerCase())) INV(o + 4 + k); });
      ios.ipsec.ts[name] = { t: tr.map(x2 => x2.toLowerCase()), mode: 'tunnel' }; S.ctx.ts = name; S.mode = 'ts'; return '';
    }
    if (no) { delete ios.ipsec.profs[name]; return ''; }
    if (!ios.ipsec.profs[name]) ios.ipsec.profs[name] = { ts: null, ike: null, pfs: null };
    S.ctx.ipsp = name; S.mode = 'ipsp'; return '';
  }
  if (w === 'route-map') {
    const name = strA(t, 1); let act = 'permit', seq = 10;
    if (t[2]) act = K(t, 2, ['permit', 'deny']); if (t[3]) seq = numA(t, 3, 0, 65535);
    if (no) { if (t[3]) { ios.rm[name] = (ios.rm[name] || []).filter(e => e.seq !== seq); if (!ios.rm[name].length) delete ios.rm[name]; } else delete ios.rm[name]; return ''; }
    const rm = ios.rm[name] = ios.rm[name] || []; let e = rm.find(x2 => x2.seq === seq);
    if (!e) { e = { seq, act, match: { pl: [] }, set: {} }; rm.push(e); rm.sort((a, b) => a.seq - b.seq); } else e.act = act;
    S.ctx.rm = name; S.ctx.rmSeq = seq; S.mode = 'rm'; return '';
  }
  return NOMATCH;
};
IOS_MODES.if = IOS_MODES.subif = (S, t0) => {
  const ios = S.L.onp.ios; const n = S.ctx.ifn; const i = ios.ifs[n]; if (!i) { S.mode = 'conf'; return NOMATCH; }
  const { no, t, o } = neg(t0);
  const w = kw(t[0], ['description', 'ip', 'shutdown', 'tunnel', 'encapsulation', 'bandwidth', 'mtu', 'bfd', 'load-interval', 'negotiation']);
  if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'description') { i.desc = no ? '' : t.slice(1).join(' '); return ''; }
  if (w === 'shutdown') { i.shut = !no; if (!no) logIos(S.L, `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down`); return ''; }
  if (w === 'bandwidth' || w === 'load-interval' || w === 'bfd' || w === 'negotiation') return '';
  if (w === 'mtu') { if (!no) numA(t, 1, 64, 9216); return ''; }
  if (w === 'encapsulation') {
    if (!/\.\d+$/.test(n)) INV(o);
    K(t, 1, ['dot1Q']); if (no) { i.enc = null; i.ip = null; i.mask = null; return ''; }
    const v = numA(t, 2, 1, 4094); const other = Object.entries(ios.ifs).find(([k, x]) => k !== n && x.enc === v); if (other) IMSG(`Configuration of multiple subinterfaces of the same main\ninterface with the same VID (${v}) is not permitted.\nThis VID is already configured on ${other[0]}.`);
    i.enc = v; return '';
  }
  if (w === 'ip') {
    if (!kw(t[1], ['address', 'tcp', 'mtu', 'ospf', 'nat', 'access-group']) && t[1]) return NOMATCH;
    const x = K(t, 1, ['address', 'tcp', 'mtu', 'ospf', 'nat', 'access-group']);
    if (x === 'address') {
      if (no) { i.ip = null; i.mask = null; return ''; }
      const a = ipA(t, 2), m = ipA(t, 3); const len = m2len(m); if (len < 0 || len === 0) IMSG(`Bad mask /${len < 0 ? '?' : len} for address ${a}`);
      const net = (ip2n(a) & lmask(len)) >>> 0; if (len < 31 && (ip2n(a) === net || ip2n(a) === (net | (~lmask(len) >>> 0)) >>> 0)) IMSG(`Bad mask /${len} for address ${a}`);
      if (/\.\d+$/.test(n) && !i.enc) IMSG('% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.');
      for (const [k, x2] of Object.entries(ios.ifs)) { if (k === n || !x2.ip) continue; const l2 = m2len(x2.mask); const ml = Math.min(len, l2); if (((ip2n(x2.ip) & lmask(ml)) >>> 0) === ((ip2n(a) & lmask(ml)) >>> 0)) IMSG(`% ${n2ip(net)} overlaps with ${k}`); }
      i.ip = a; i.mask = m; return '';
    }
    if (x === 'tcp') { K(t, 2, ['adjust-mss']); if (no) { i.mss = null; return ''; } i.mss = numA(t, 3, 500, 1460); return ''; }
    if (x === 'mtu') { if (no) { i.mtu = null; return ''; } i.mtu = numA(t, 2, 68, 9216); return ''; }
    return '';
  }
  if (w === 'tunnel') {
    if (!i.tun) INV(o);
    const x = K(t, 1, ['source', 'destination', 'mode', 'protection', 'path-mtu-discovery', 'key']);
    if (x === 'source') { if (no) { i.tun.src = null; return ''; } const raw = t.slice(2).join(''); if (!raw) INC(); if (ip2n(raw) != null) { i.tun.src = raw; return ''; } const f = normIf(raw); if (!f || !ios.ifs[f]) INV(o + 2); if (f === n) IMSG('% Tunnel source cannot be the tunnel itself'); i.tun.src = f; return ''; }
    if (x === 'destination') { if (no) { i.tun.dst = null; return ''; } const d = ipA(t, 2); const dup = Object.entries(ios.ifs).find(([k, x2]) => k !== n && x2.tun && x2.tun.dst === d && x2.tun.src === i.tun.src); if (dup) IMSG(`% Tunnel destination ${d} already used by ${dup[0]} with the same source`); i.tun.dst = d; return ''; }
    if (x === 'mode') { if (no) { i.tun.mode = 'gre ip'; return ''; } const y = K(t, 2, ['ipsec', 'gre']); if (y === 'ipsec') { K(t, 3, ['ipv4']); i.tun.mode = 'ipsec ipv4'; } else { K(t, 3, ['ip']); i.tun.mode = 'gre ip'; } return ''; }
    if (x === 'protection') { if (no) { i.tun.prot = null; return ''; } K(t, 2, ['ipsec']); K(t, 3, ['profile']); const p = strA(t, 4); if (!ios.ipsec.profs[p]) IMSG(`IPSEC profile ${p} not found`); i.tun.prot = p; return ''; }
    return '';
  }
  return NOMATCH;
};
IOS_MODES.bgp = (S, t0) => {
  const ios = S.L.onp.ios; const b = ios.bgp; if (!b) { S.mode = 'conf'; return NOMATCH; }
  const { no, t, o } = neg(t0);
  const w = kw(t[0], ['bgp', 'neighbor', 'network', 'address-family', 'maximum-paths', 'timers', 'redistribute']);
  if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'bgp') {
    const x = K(t, 1, ['router-id', 'log-neighbor-changes', 'default', 'bestpath', 'graceful-restart']);
    if (x === 'router-id') { b.rid = no ? null : ipA(t, 2); return ''; }
    if (x === 'log-neighbor-changes') { b.log = !no; return ''; }
    if (x === 'default') { K(t, 2, ['ipv4-unicast']); b.noDef = no; return ''; }
    return '';
  }
  if (w === 'redistribute') IMSG('% Préfère des instructions « network » : on annonce explicitement ce que le siège possède, rien de plus.');
  if (w === 'timers') return '';
  if (w === 'maximum-paths') { b.maxPaths = no ? 1 : numA(t, 1, 1, 32); return ''; }
  if (w === 'network') return bgpNetwork(S, t, no, o);
  if (w === 'address-family') { const x = K(t, 1, ['ipv4', 'ipv6', 'vpnv4']); if (x !== 'ipv4') IMSG('% Seule la famille ipv4 unicast est utilisée ici.'); if (t[2]) K(t, 2, ['unicast']); S.mode = 'af'; return ''; }
  return bgpNeighbor(S, t, no, o, false);
};
function bgpNetwork(S, t, no, o) {
  const b = S.L.onp.ios.bgp; const p = ipA(t, 1); let m;
  if (t[2] != null) { K(t, 2, ['mask', 'route-map', 'backdoor']); m = ipA(t, 3); if (m2len(m) < 0) INV(o + 3); }
  else { const a = ip2n(p) >>> 24; m = a < 128 ? '255.0.0.0' : a < 192 ? '255.255.0.0' : '255.255.255.0'; }
  if (((ip2n(p) & ip2n(m)) >>> 0) !== ip2n(p)) IMSG(`% Network ${p} is not a valid network, mask ${m}`);
  if (no) { b.nets = b.nets.filter(x => !(x.p === p && x.m === m)); return ''; }
  if (!b.nets.some(x => x.p === p && x.m === m)) b.nets.push({ p, m }); return '';
}
function bgpNeighbor(S, t, no, o, inAf) {
  const b = S.L.onp.ios.bgp; const nip = ipA(t, 1); const nb = b.nbrs[nip];
  const words = inAf ? ['activate', 'route-map', 'prefix-list', 'soft-reconfiguration', 'send-community', 'next-hop-self', 'remote-as', 'description', 'password', 'timers', 'shutdown', 'ebgp-multihop', 'update-source'] : ['remote-as', 'description', 'password', 'timers', 'shutdown', 'ebgp-multihop', 'update-source', 'activate', 'route-map', 'prefix-list', 'soft-reconfiguration', 'fall-over', 'send-community'];
  if (t[2] == null && no) { delete b.nbrs[nip]; return ''; }
  const x = K(t, 2, words);
  if (inAf && ['remote-as', 'description', 'password', 'timers', 'shutdown', 'ebgp-multihop', 'update-source'].includes(x)) return NOMATCH;
  if (x === 'remote-as') { if (no) { delete b.nbrs[nip]; return ''; } const a = numA(t, 3, 1, 4294967295); if (nb) nb.ras = a; else b.nbrs[nip] = { ras: a, desc: '', pw: null, act: null, rmIn: null, rmOut: null, plIn: null, plOut: null, shut: false, mh: null, upd: null, soft: false, timers: null }; return ''; }
  if (!nb) IMSG('% Specify remote-as or peer-group commands first');
  if (x === 'description') { nb.desc = no ? '' : t.slice(3).join(' '); return ''; }
  if (x === 'password') { if (no) { nb.pw = null; return ''; } let i = 3; if (/^[07]$/.test(t[i] || '') && t[i + 1]) i++; nb.pw = strA(t, i); return ''; }
  if (x === 'timers') { if (no) { nb.timers = null; return ''; } nb.timers = [numA(t, 3, 0, 65535), numA(t, 4, 0, 65535)]; if (nb.timers[1] && nb.timers[1] < 3) IMSG('% Hold time must be 0 or at least 3 seconds'); return ''; }
  if (x === 'shutdown') { nb.shut = !no; return ''; }
  if (x === 'ebgp-multihop') { nb.mh = no ? null : (t[3] ? numA(t, 3, 1, 255) : 255); return ''; }
  if (x === 'update-source') { if (no) { nb.upd = null; return ''; } const f = normIf(t.slice(3).join('')); if (!f || !S.L.onp.ios.ifs[f]) INV(o + 3); nb.upd = f; return ''; }
  if (x === 'activate') { nb.act = !no; return ''; }
  if (x === 'soft-reconfiguration') { K(t, 3, ['inbound']); nb.soft = !no; return ''; }
  if (x === 'send-community' || x === 'next-hop-self' || x === 'fall-over') return '';
  if (x === 'route-map' || x === 'prefix-list') {
    const name = strA(t, 3); const dir = K(t, 4, ['in', 'out']); const key = (x === 'route-map' ? 'rm' : 'pl') + (dir === 'in' ? 'In' : 'Out');
    nb[key] = no ? null : name; return '';
  }
  return '';
}
IOS_MODES.af = (S, t0) => {
  const { no, t, o } = neg(t0);
  const w = kw(t[0], ['network', 'neighbor', 'maximum-paths']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'network') return bgpNetwork(S, t, no, o);
  if (w === 'maximum-paths') { S.L.onp.ios.bgp.maxPaths = no ? 1 : numA(t, 1, 1, 32); return ''; }
  return bgpNeighbor(S, t, no, o, true);
};
IOS_MODES.ikprop = (S, t0) => {
  const p = S.L.onp.ios.ike.props[S.ctx.ike]; if (!p) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['encryption', 'integrity', 'group', 'prf']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  const vals = t.slice(1).map(x => x.toLowerCase()); if (!vals.length && !no) INC();
  if (w === 'encryption') { vals.forEach((v, k) => { if (!['aes-cbc-128', 'aes-cbc-192', 'aes-cbc-256', 'aes-gcm-128', 'aes-gcm-256', '3des', 'des'].includes(v)) INV(o + 1 + k); }); p.enc = no ? [] : vals; return ''; }
  if (w === 'integrity') { vals.forEach((v, k) => { if (!['sha1', 'sha256', 'sha384', 'sha512', 'md5'].includes(v)) INV(o + 1 + k); }); p.int = no ? [] : vals; return ''; }
  if (w === 'group') { vals.forEach((v, k) => { if (!['1', '2', '5', '14', '15', '16', '19', '20', '21', '24'].includes(v)) INV(o + 1 + k); }); p.grp = no ? [] : vals.map(Number); return ''; }
  return '';
};
IOS_MODES.ikpol = (S, t0) => {
  const p = S.L.onp.ios.ike.pols[S.ctx.ike]; if (!p) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['proposal', 'match']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'match') return '';
  const n = strA(t, 1); if (no) { p.props = p.props.filter(x => x !== n); return ''; }
  if (!S.L.onp.ios.ike.props[n]) IMSG(`% IKEv2 proposal ${n} not found`);
  if (!p.props.includes(n)) p.props.push(n); return '';
};
IOS_MODES.ikkr = (S, t0) => {
  const k = S.L.onp.ios.ike.krs[S.ctx.ike]; if (!k) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['peer']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  const n = strA(t, 1); if (no) { delete k.peers[n]; return ''; }
  k.peers[n] = k.peers[n] || { addr: null, psk: null, desc: '' }; S.ctx.peer = n; S.mode = 'ikpeer'; return '';
};
IOS_MODES.ikpeer = (S, t0) => {
  const k = S.L.onp.ios.ike.krs[S.ctx.ike]; const p = k && k.peers[S.ctx.peer]; if (!p) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['address', 'pre-shared-key', 'description', 'identity']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'address') { p.addr = no ? null : ipA(t, 1); return ''; }
  if (w === 'description') { p.desc = no ? '' : t.slice(1).join(' '); return ''; }
  if (w === 'identity') return '';
  if (no) { p.psk = null; return ''; }
  let i = 1; if (/^(local|remote)$/i.test(t[i] || '')) i++; if (/^[06]$/.test(t[i] || '') && t[i + 1]) i++;
  p.psk = strA(t, i); return '';
};
IOS_MODES.ikprof = (S, t0) => {
  const p = S.L.onp.ios.ike.profs[S.ctx.ike]; if (!p) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['match', 'identity', 'authentication', 'keyring', 'lifetime', 'dpd']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'match') { K(t, 1, ['identity']); K(t, 2, ['remote']); K(t, 3, ['address']); const a = ipA(t, 4); if (t[5]) ipA(t, 5); if (no) p.matchRemote = p.matchRemote.filter(x => x !== a); else if (!p.matchRemote.includes(a)) p.matchRemote.push(a); return ''; }
  if (w === 'identity') { K(t, 1, ['local']); K(t, 2, ['address']); p.idLocal = no ? null : ipA(t, 3); return ''; }
  if (w === 'authentication') { const d = K(t, 1, ['local', 'remote']); K(t, 2, ['pre-share']); p[d === 'local' ? 'authLocal' : 'authRemote'] = no ? null : 'pre-share'; return ''; }
  if (w === 'keyring') { K(t, 1, ['local']); if (no) { p.keyring = null; return ''; } const n = strA(t, 2); if (!S.L.onp.ios.ike.krs[n]) IMSG(`% IKEv2 keyring ${n} not found`); p.keyring = n; return ''; }
  if (w === 'lifetime') { p.life = no ? 86400 : numA(t, 1, 120, 86400); return ''; }
  if (w === 'dpd') { if (no) { p.dpd = null; return ''; } p.dpd = [numA(t, 1, 10, 3600), numA(t, 2, 2, 60), K(t, 3, ['on-demand', 'periodic'])]; return ''; }
  return '';
};
IOS_MODES.ts = (S, t0) => {
  const ts = S.L.onp.ios.ipsec.ts[S.ctx.ts]; if (!ts) return NOMATCH; const { t, o } = neg(t0);
  const w = kw(t[0], ['mode']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  ts.mode = K(t, 1, ['tunnel', 'transport']); return '';
};
IOS_MODES.ipsp = (S, t0) => {
  const ios = S.L.onp.ios; const p = ios.ipsec.profs[S.ctx.ipsp]; if (!p) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['set', 'description']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'description') return '';
  const x = K(t, 1, ['transform-set', 'ikev2-profile', 'pfs', 'security-association']);
  if (x === 'transform-set') { if (no) { p.ts = null; return ''; } const n = strA(t, 2); if (!ios.ipsec.ts[n]) IMSG(`% Transform set ${n} does not exist.`); p.ts = n; return ''; }
  if (x === 'ikev2-profile') { if (no) { p.ike = null; return ''; } const n = strA(t, 2); if (!ios.ike.profs[n]) IMSG(`% IKEv2 profile ${n} does not exist`); p.ike = n; return ''; }
  if (x === 'pfs') { if (no) { p.pfs = null; return ''; } const g = K(t, 2, ['group2', 'group14', 'group15', 'group16', 'group19', 'group20', 'group21', 'group24']); p.pfs = g; return ''; }
  return '';
};
IOS_MODES.rm = (S, t0) => {
  const ios = S.L.onp.ios; const e = (ios.rm[S.ctx.rm] || []).find(x => x.seq === S.ctx.rmSeq); if (!e) return NOMATCH; const { no, t, o } = neg(t0);
  const w = kw(t[0], ['match', 'set', 'description', 'continue']); if (!w) return NOMATCH; if (w.amb) throw new IosErr('ambiguous', o);
  if (w === 'description' || w === 'continue') return '';
  if (w === 'match') { K(t, 1, ['ip']); K(t, 2, ['address']); K(t, 3, ['prefix-list']); const names = t.slice(4); if (!names.length) INC(); e.match.pl = no ? e.match.pl.filter(x => !names.includes(x)) : [...new Set(e.match.pl.concat(names))]; return ''; }
  const x = K(t, 1, ['local-preference', 'as-path', 'metric', 'weight', 'community']);
  if (x === 'local-preference') { if (no) { delete e.set.lp; return ''; } e.set.lp = numA(t, 2, 0, 4294967295); return ''; }
  if (x === 'metric') { if (no) { delete e.set.med; return ''; } e.set.med = numA(t, 2, 0, 4294967295); return ''; }
  if (x === 'as-path') { K(t, 2, ['prepend']); if (no) { delete e.set.prepend; return ''; } const a = t.slice(3); if (!a.length) INC(); a.forEach((v, k) => { if (!/^\d+$/.test(v)) INV(o + 3 + k); }); e.set.prepend = a.map(Number); return ''; }
  IMSG(`% « set ${x} » n'est pas évalué par ce laboratoire.`);
};

// ----------------------------------------------------------------- commandes d'exécution
function iosExecCmd(S, t, fromConf) {
  const L = S.L, ios = L.onp.ios; const priv = S.mode !== 'user';
  const words = ['enable', 'disable', 'configure', 'show', 'ping', 'traceroute', 'clear', 'write', 'copy', 'terminal', 'exit', 'logout', 'debug', 'undebug', 'reload'];
  const w = kw(t[0], words); if (!w) throw new IosErr(fromConf ? 'invalid' : 'unknown', 0); if (w.amb) throw new IosErr('ambiguous', 0);
  if (w === 'enable') { if (!fromConf) S.mode = 'exec'; return ''; }
  if (w === 'disable') { S.mode = 'user'; return ''; }
  if (w === 'exit' || w === 'logout') { if (S.mode === 'exec' || S.mode === 'user') { S.mode = 'user'; return '\n' + ios.host + ' con0 is now available\n\nPress RETURN to get started.'; } return ''; }
  if (w === 'show') return iosShow(S, t);
  if (w === 'ping') return iosPing(S, t);
  if (w === 'traceroute') return iosTrace(S, t);
  if (!priv) INV(0);
  if (w === 'configure') { if (t[1]) K(t, 1, ['terminal']); if (fromConf) return ''; S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }
  if (w === 'terminal') { K(t, 1, ['length', 'monitor', 'width']); return ''; }
  if (w === 'debug' || w === 'undebug') IMSG('% Utilise plutôt les commandes show et le journal (show logging) : le débogage en production se fait avec parcimonie.');
  if (w === 'reload') IMSG('% Reload refusé : rt-siege porte tout le trafic du siège. Utilise « clear ip bgp » ou « shutdown / no shutdown » sur une interface.');
  if (w === 'write') { if (t[1]) K(t, 1, ['memory', 'terminal']); ios.saved = true; return 'Building configuration...\n[OK]'; }
  if (w === 'copy') { K(t, 1, ['running-config']); K(t, 2, ['startup-config']); S.pending = () => { ios.saved = true; return 'Building configuration...\n[OK]'; }; return { out: '', ask: 'Destination filename [startup-config]? ' }; }
  if (w === 'clear') {
    const x = K(t, 1, ['ip', 'crypto']);
    if (x === 'crypto') { K(t, 2, ['session', 'sa', 'ikev2']); logIos(L, '%IKEV2-5-SA_DOWN: SA DOWN (sessions cleared by operator)'); return ''; }
    K(t, 2, ['bgp']); const a = strA(t, 3); if (a !== '*' && ip2n(a) == null) INV(3);
    if (t[4]) K(t, 4, ['soft', 'in', 'out']);
    if (!t[4]) Object.keys((ios.bgp || {}).nbrs || {}).filter(n => a === '*' || n === a).forEach(n => logIos(L, `%BGP-5-ADJCHANGE: neighbor ${n} Down User reset`));
    return '';
  }
  INV(0);
}
function iosShow(S, t) {
  const L = S.L, ios = L.onp.ios; const c = compute(L);
  const x = K(t, 1, ['running-config', 'startup-config', 'ip', 'interfaces', 'crypto', 'version', 'logging', 'clock', 'route-map', 'history', 'users', 'bgp']);
  if (x === 'running-config' || x === 'startup-config') return runningConfig(L);
  if (x === 'version') return `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)\nTechnical Support: http://www.cisco.com/techsupport\n\nROM: 17.12(1r)\n\n${ios.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes\nSystem image file is "bootflash:c8000be-universalk9.17.12.04.SPA.bin"\n\ncisco C8300-1N1S-4T2X (1RU) processor with 3693274K/6147K bytes of memory.\nProcessor board ID FDO2713M1QZ\n4 Gigabit Ethernet interfaces\n32768K bytes of non-volatile configuration memory.\n8388608K bytes of physical memory.\n\nConfiguration register is 0x2102`;
  if (x === 'clock') { const d = new Date(T0 + (L.t || 0) * 7000 + 3600000); return `*${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}.${String((L.t * 37) % 1000).padStart(3, '0')} CET Fri Dec ${d.getUTCDate()} 2026`; }
  if (x === 'logging') return `Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)\n    Console logging: level debugging, ${ios.log.length} messages logged\n    Buffer logging:  level debugging, ${ios.log.length} messages logged\n\nLog Buffer (65536 bytes):\n` + ios.log.join('\n');
  if (x === 'history' || x === 'users') return '';
  if (x === 'route-map') { const names = t[2] ? [t[2]] : Object.keys(ios.rm); return names.filter(n => ios.rm[n]).map(n => ios.rm[n].map(e => `route-map ${n}, ${e.act}, sequence ${e.seq}\n  Match clauses:\n${e.match.pl.length ? `    ip address prefix-lists: ${e.match.pl.join(' ')}\n` : ''}  Set clauses:\n${e.set.lp != null ? `    local-preference ${e.set.lp}\n` : ''}${e.set.prepend ? `    as-path prepend ${e.set.prepend.join(' ')}\n` : ''}${e.set.med != null ? `    metric ${e.set.med}\n` : ''}  Policy routing matches: 0 packets, 0 bytes`).join('\n')).join('\n') || '';
  }
  if (x === 'interfaces') return showInterfaces(S, t.slice(2), c);
  if (x === 'crypto') return showCrypto(S, t, c);
  if (x === 'bgp') return showBgp(S, ['show', 'ip', 'bgp'].concat(t.slice(2)), c);
  const y = K(t, 2, ['interface', 'route', 'bgp', 'prefix-list', 'protocols', 'cef']);
  if (y === 'interface') { if (t[3]) K(t, 3, ['brief']); else IMSG('% Utilise « show ip interface brief » ou « show interfaces <nom> ».'); return ipIntBrief(L, c); }
  if (y === 'route') return showRoute(S, t, c);
  if (y === 'bgp') return showBgp(S, t, c);
  if (y === 'prefix-list') { const names = t[3] ? [t[3]] : Object.keys(ios.pl); return names.filter(n => ios.pl[n]).map(n => `ip prefix-list ${n}: ${ios.pl[n].length} entries\n` + ios.pl[n].map(e => `   seq ${e.seq} ${e.act} ${e.p}${e.ge ? ' ge ' + e.ge : ''}${e.le ? ' le ' + e.le : ''}`).join('\n')).join('\n'); }
  if (y === 'protocols') return `*** IP Routing is NSF aware ***\n\nRouting Protocol is "bgp ${ios.bgp ? ios.bgp.asn : '(non configuré)'}"\n  Outgoing update filter list for all interfaces is not set\n  Incoming update filter list for all interfaces is not set\n  IGP synchronization is disabled\n  Automatic route summarization is disabled\n  Maximum path: ${ios.bgp ? ios.bgp.maxPaths : 1}\n  Routing Information Sources:\n    Gateway         Distance      Last Update\n` + Object.values(c.ios.nbrs).filter(s => s.state === 'Established').map(s => `    ${s.ip.padEnd(16)}      20      00:0${(hash(s.ip) % 9)}:${String(hash(s.ip) % 59).padStart(2, '0')}`).join('\n') + '\n  Distance: external 20 internal 200 local 200';
  if (y === 'cef') { const ip = ipA(t, 3); const r = lpm(c.ios.rib, ip); if (!r) return '0.0.0.0/0\n  no route'; return `${r.p}\n  nexthop ${r.nh || 'attached'} ${r.ifn || ''}`; }
  return '';
}
function ifStatus(L, n, i) { if (i.shut) return ['administratively down', 'down']; if (i.tun) return ['up', i._up ? 'up' : 'down']; if (/\.\d+$/.test(n)) { const p = L.onp.ios.ifs['GigabitEthernet0/1']; return p && !p.shut ? ['up', 'up'] : ['down', 'down']; } return ['up', 'up']; }
function ipIntBrief(L, c) {
  const ios = L.onp.ios; const rows = ['Interface              IP-Address      OK? Method Status                Protocol'];
  const ord = Object.keys(ios.ifs).sort((a, b) => { const r = n => n.startsWith('Gig') ? 0 : n.startsWith('Loop') ? 2 : 1; return r(a) - r(b) || a.localeCompare(b, 'en', { numeric: true }); });
  for (const n of ord) { const i = ios.ifs[n]; const [s, p] = ifStatus(L, n, i); rows.push(`${n.padEnd(23)}${(i.ip || 'unassigned').padEnd(16)}YES ${(i.ip ? 'manual' : 'unset').padEnd(7)}${s.padEnd(22)}${p}`); }
  return rows.join('\n');
}
function showInterfaces(S, rest, c) {
  const L = S.L, ios = L.onp.ios; let names = Object.keys(ios.ifs);
  if (rest.length) { const n = normIf(rest.join('')); if (!n || !ios.ifs[n]) INV(2); names = [n]; }
  return names.map(n => {
    const i = ios.ifs[n]; const [s, p] = ifStatus(L, n, i); const ty = n.startsWith('Tunnel') ? 'Tunnel' : n.startsWith('Loop') ? 'Loopback' : 'C8300-1N1S-4T2X';
    let o = `${n} is ${s}, line protocol is ${p}\n  Hardware is ${ty}${i.desc ? `\n  Description: ${i.desc}` : ''}\n  Internet address is ${i.ip ? i.ip + '/' + m2len(i.mask) : 'not set'}\n  MTU ${i.tun ? 9976 : 1500} bytes, BW ${i.tun ? 100 : 1000000} Kbit/sec, DLY ${i.tun ? 50000 : 10} usec,\n     reliability 255/255, txload 1/255, rxload 1/255`;
    if (/\.\d+$/.test(n)) o += `\n  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${i.enc || '(non configuré)'}.`;
    if (i.tun) { const tt = c.ios.tuns[n] || {}; o += `\n  Encapsulation TUNNEL, loopback not set\n  Tunnel source ${i.tun.src ? i.tun.src + (ip2n(i.tun.src) == null ? ` (${ios.ifs[i.tun.src] ? ios.ifs[i.tun.src].ip : '?'})` : '') : 'not set'}, destination ${i.tun.dst || 'not set'}\n  Tunnel protocol/transport ${i.tun.mode === 'ipsec ipv4' ? 'IPSEC/IP' : 'GRE/IP'}\n  Tunnel TTL 255\n  Tunnel transport MTU 1438 bytes\n  Tunnel protection via IPSec (profile "${i.tun.prot || 'none'}")${i.mss ? `\n  TCP MSS adjusted to ${i.mss}` : ''}${!tt.up && tt.why ? `\n  ! état du tunnel : ${tt.why}` : ''}`; }
    return o;
  }).join('\n');
}
function showCrypto(S, t, c) {
  const L = S.L, ios = L.onp.ios; const x = K(t, 2, ['ikev2', 'ipsec', 'session']);
  const tuns = Object.values(c.ios.tuns).filter(z => ios.ifs[z.name].tun);
  if (x === 'ikev2') {
    const y = K(t, 3, ['sa', 'profile', 'proposal', 'policy']);
    if (y === 'proposal') { const all = Object.entries(ios.ike.props); return (all.length ? all : [['default', { enc: ['aes-cbc-256', 'aes-cbc-192', 'aes-cbc-128'], int: ['sha512', 'sha384', 'sha256', 'sha1', 'md5'], grp: [19, 20, 14, 21] }]]).map(([n, p]) => ` IKEv2 proposal: ${n}\n     Encryption : ${p.enc.map(e => e.toUpperCase()).join(' ')}\n     Integrity  : ${(p.int || []).map(e => e.toUpperCase()).join(' ')}\n     PRF        : ${(p.int || []).map(e => e.toUpperCase()).join(' ')}\n     DH Group   : ${(p.grp || []).map(g => 'DH_GROUP_' + g).join(' ')}`).join('\n\n'); }
    if (y === 'policy') return Object.entries(ios.ike.pols).map(([n, p]) => `IKEv2 policy : ${n}\n      Match fvrf : global\n      Match fvrf : any\n      Proposal    : ${p.props.join(' ')}`).join('\n\n') || 'IKEv2 policy : default\n      Match fvrf : any\n      Match address local : any\n      Proposal    : default';
    if (y === 'profile') return Object.entries(ios.ike.profs).map(([n, p]) => `IKEv2 profile: ${n}\n Ref Count: ${tuns.filter(z => ios.ipsec.profs[ios.ifs[z.name].tun.prot] && ios.ipsec.profs[ios.ifs[z.name].tun.prot].ike === n).length}\n Match criteria:\n  Fvrf: global\n  Local address/interface: none\n  Identities:\n${p.matchRemote.map(a => `   address ${a} 255.255.255.255`).join('\n')}\n Local identifier: ${p.idLocal ? 'address ' + p.idLocal : 'none'}\n Remote identifier: none\n Local authentication method: ${p.authLocal || 'none'}\n Remote authentication method(s): ${p.authRemote || 'none'}\n Keyring: ${p.keyring || 'none'}\n Lifetime: ${p.life} seconds\n DPD: ${p.dpd ? `interval ${p.dpd[0]} retry-interval ${p.dpd[1]}, ${p.dpd[2]}` : 'disabled'}`).join('\n\n');
    const up = tuns.filter(z => z.up);
    let o = ' IPv4 Crypto IKEv2  SA \n\nTunnel-id Local                 Remote                fvrf/ivrf            Status \n';
    up.forEach((z, k) => { const p = z.prop; o += `${String(k + 1).padEnd(10)}${(z.src + '/500').padEnd(22)}${(ios.ifs[z.name].tun.dst + '/500').padEnd(22)}${'none/none'.padEnd(21)}READY  \n      Encr: ${p.enc[0].replace(/-(\d+)$/, '').toUpperCase()}, keysize: ${(p.enc[0].match(/\d+$/) || ['256'])[0]}, PRF: ${(p.int[0] || 'sha256').toUpperCase()}, Hash: ${(p.int[0] || 'sha256').toUpperCase()}, DH Grp:${p.grp[0]}, Auth sign: PSK, Auth verify: PSK\n      Life/Active Time: 28800/${(hash(z.name) % 9000) + 300} sec\n\n`; });
    const down = tuns.filter(z => !z.up && z.ikeErr);
    if (down.length) o += down.map(z => `! ${z.name} → ${ios.ifs[z.name].tun.dst} : négociation IKEv2 en échec (${z.ikeErr})`).join('\n');
    return o.replace(/\n+$/, '');
  }
  if (x === 'session') return 'Crypto session current status\n\n' + tuns.map(z => `Interface: ${z.name}\nProfile: ${(ios.ipsec.profs[ios.ifs[z.name].tun.prot] || {}).ike || 'none'}\nSession status: ${z.up ? 'UP-ACTIVE' : 'DOWN'}\nPeer: ${ios.ifs[z.name].tun.dst || '?'} port 500 \n  Session ID: ${hash(z.name) % 900 + 1}  \n  IKEv2 SA: local ${z.src || '203.0.113.10'}/500 remote ${ios.ifs[z.name].tun.dst}/500 ${z.up ? 'Active' : 'Inactive'}\n  IPSEC FLOW: permit ip 0.0.0.0/0.0.0.0 0.0.0.0/0.0.0.0 \n        Active SAs: ${z.up ? 2 : 0}, origin: crypto map`).join('\n\n');
  return tuns.map(z => `interface: ${z.name}\n    Crypto map tag: ${z.name}-head-0, local addr ${z.src || '203.0.113.10'}\n\n   protected vrf: (none)\n   local  ident (addr/mask/prot/port): (0.0.0.0/0.0.0.0/0/0)\n   remote ident (addr/mask/prot/port): (0.0.0.0/0.0.0.0/0/0)\n   current_peer ${ios.ifs[z.name].tun.dst} port 500\n     PERMIT, flags={origin_is_acl,}\n    #pkts encaps: ${z.up ? 1200 + hash(z.name) % 5000 : 0}, #pkts encrypt: ${z.up ? 1200 + hash(z.name) % 5000 : 0}, #pkts digest: ${z.up ? 1200 + hash(z.name) % 5000 : 0}\n    #pkts decaps: ${z.up ? 1100 + hash(z.name) % 4800 : 0}, #pkts decrypt: ${z.up ? 1100 + hash(z.name) % 4800 : 0}, #pkts verify: ${z.up ? 1100 + hash(z.name) % 4800 : 0}\n\n     inbound esp sas:\n${z.up ? `      spi: 0x${hex(z.name + 'in', 8).toUpperCase()}(${parseInt(hex(z.name + 'in', 7), 16)})\n        transform: esp-256-aes esp-sha-hmac ,\n        in use settings ={Tunnel, }\n        Status: ACTIVE(ACTIVE)` : ''}\n\n     outbound esp sas:\n${z.up ? `      spi: 0x${hex(z.name + 'out', 8).toUpperCase()}(${parseInt(hex(z.name + 'out', 7), 16)})\n        transform: esp-256-aes esp-sha-hmac ,\n        in use settings ={Tunnel, }\n        Status: ACTIVE(ACTIVE)` : ''}`).join('\n\n');
}
const CODES = 'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP\n       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area \n       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2\n       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP\n       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA\n       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2\n       ia - IS-IS inter area, * - candidate default, U - per-user static route\n       H - NHRP, G - NHRP registered, g - NHRP registration summary\n       o - ODR, P - periodic downloaded static route, l - LISP\n       a - application route\n       + - replicated route, % - next hop override, p - overrides from PfR\n       & - replicated local route overrides by connected\n';
function showRoute(S, t, c) {
  const rib = c.ios.rib.slice().sort((a, b) => pc(a.p).n - pc(b.p).n || pc(a.p).len - pc(b.p).len);
  const age = r => { const s = (hash(r.p + r.nh) % 3000) + 60; return `${String(s / 3600 | 0).padStart(2, '0')}:${String((s / 60 | 0) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const fmt = r => { const code = r.code === 'S' && r.p === '0.0.0.0/0' ? 'S*' : r.code; if (r.code === 'C' || r.code === 'L') return `${code.padEnd(9)}${r.p} is directly connected, ${r.ifn}`; const ad = r.code === 'B' ? '[20/0]' : `[${r.ad}/0]`; const lines = [`${code.padEnd(9)}${r.p} ${ad} via ${r.nh}${r.code === 'B' ? ', ' + age(r) : ''}${r.code === 'S' && r.ifn && !r.nh ? ' is directly connected, ' + r.ifn : ''}`]; (r.alt || []).forEach(a => lines.push(`${' '.repeat(9 + r.p.length)} ${ad} via ${a.nh}, ${age(r)}`)); return lines.join('\n'); };
  if (t[3] != null) {
    const k = kw(t[3], ['bgp', 'static', 'connected', 'summary']);
    if (k && !k.amb) { const code = { bgp: 'B', static: 'S', connected: 'C' }[k]; if (k === 'summary') return `IP routing table name is default (0x0)\nIP routing table maximum-paths is 32\nRoute Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)\nconnected       0           ${rib.filter(r => r.code === 'C' || r.code === 'L').length}           0           0           0\nstatic          1           ${rib.filter(r => r.code === 'S').length - 1}           0           0           0\nbgp ${(S.L.onp.ios.bgp || { asn: '-' }).asn}       0           ${rib.filter(r => r.code === 'B').length}           0           0           0\nTotal           1           ${rib.length - 1}           0           0           0`; return CODES + '\n' + gwLine(rib) + '\n' + rib.filter(r => r.code === code || (code === 'C' && r.code === 'L')).map(fmt).join('\n'); }
    const ip = ipA(t, 3); const r = lpm(rib, ip); if (!r) return '% Network not in table';
    const s = r.code === 'B' ? c.ios.nbrs[r.nh] : null;
    return `Routing entry for ${r.p}\n  Known via "${{ C: 'connected', L: 'connected', S: 'static', B: 'bgp ' + (S.L.onp.ios.bgp || {}).asn }[r.code]}", distance ${r.code === 'B' ? 20 : r.ad}, metric 0${r.code === 'B' ? '\n  Tag ' + (s && s.peer ? s.peer.asn : '') + ', type external\n  Last update from ' + r.nh + ' ' + age(r) + ' ago' : ''}\n  Routing Descriptor Blocks:\n  * ${r.nh || 'directly connected'}${r.ifn ? ', via ' + r.ifn : ''}${r.code === 'B' ? ', ' + age(r) + ' ago' : ''}\n      Route metric is 0, traffic share count is 1${r.code === 'B' ? '\n      AS Hops ' + ((c.ios.paths[r.p] || [{ path: [] }])[0].path.length) + '\n      Route tag ' + (s && s.peer ? s.peer.asn : '') + '\n      MPLS label: none' : ''}`;
  }
  return CODES + '\n' + gwLine(rib) + '\n' + rib.map(fmt).join('\n');
}
function gwLine(rib) { const d = rib.find(r => r.p === '0.0.0.0/0'); return d ? `Gateway of last resort is ${d.nh} to network 0.0.0.0\n` : 'Gateway of last resort is not set\n'; }
function showBgp(S, t, c) {
  const L = S.L, ios = L.onp.ios; const b = ios.bgp;
  if (!b) return '% BGP not active';
  const rid = b.rid || '10.10.255.1';
  const tv = 1 + Object.keys(c.ios.paths).length * 2;
  if (t[3] == null || /^(\||ipv4|unicast)$/.test(t[3] || '')) return bgpTable(L, c, Object.keys(c.ios.paths), rid, tv);
  const k = kw(t[3], ['summary', 'neighbors', 'regexp']);
  if (k && k.amb) throw new IosErr('ambiguous', 3);
  if (k === 'summary') {
    const ests = Object.values(c.ios.nbrs);
    let o = `BGP router identifier ${rid}, local AS number ${b.asn}\nBGP table version is ${tv}, main routing table version ${tv}\n${Object.keys(c.ios.paths).length} network entries using ${Object.keys(c.ios.paths).length * 248} bytes of memory\n${Object.values(c.ios.paths).reduce((a, p) => a + p.length, 0)} path entries using ${Object.values(c.ios.paths).reduce((a, p) => a + p.length, 0) * 136} bytes of memory\n${new Set(Object.values(c.ios.paths).flat().map(p => p.path.join(' '))).size} BGP AS-PATH entries using ${48 * 3} bytes of memory\n0 BGP route-map cache entries using 0 bytes of memory\n0 BGP filter-list cache entries using 0 bytes of memory\nBGP using ${Object.keys(c.ios.paths).length * 248 + 2400} total bytes of memory\nBGP activity ${Object.keys(c.ios.paths).length + 4}/4 prefixes, ${Object.values(c.ios.paths).reduce((a, p) => a + p.length, 0) + 6}/6 paths, scan interval 60 secs\n${Object.keys(c.ios.paths).length} networks peaked at 09:12:44 Dec 4 2026 CET (00:42:10.101 ago)\n\nNeighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd\n`;
    for (const s of ests) { const up = s.state === 'Established'; const pfx = up ? Object.values(c.ios.paths).flat().filter(p => p.from === s.ip).length : 0; const m = (hash(s.ip) % 80) + 20; o += `${s.ip.padEnd(16)}4${String(s.cfg.ras || '?').padStart(13)}${String(up ? m : 0).padStart(8)}${String(up ? m + 3 : 0).padStart(8)}${String(up ? tv : 1).padStart(9)}    0    0 ${(up ? '00:' + String(hash(s.ip) % 59).padStart(2, '0') + ':' + String(hash(s.ip + 's') % 59).padStart(2, '0') : 'never').padEnd(8)} ${up ? String(pfx).padStart(8) : s.state}\n`; }
    return o.replace(/\n$/, '');
  }
  if (k === 'neighbors') {
    const nip = t[4]; const list = nip ? [c.ios.nbrs[nip]].filter(Boolean) : Object.values(c.ios.nbrs);
    if (nip && !list.length) return `% No such neighbor or address family`;
    if (nip && t[5]) {
      const sub = K(t, 5, ['advertised-routes', 'received-routes', 'routes']); const s = list[0];
      if (sub === 'received-routes' && !s.cfg.soft) return `% Inbound soft reconfiguration not enabled on ${nip}`;
      let entries;
      if (sub === 'advertised-routes') entries = (c.ios.adv[nip] || []).map(r => ({ p: r.p, nh: '0.0.0.0', path: r.path.slice(1), lp: null, med: 0, best: true, local: !(c.ios.paths[r.p] || [{}])[0].nh || (c.ios.paths[r.p] || [{}])[0].local, weight: (c.ios.paths[r.p] || [{}])[0].local ? 32768 : 0, ownPath: r.path }));
      else if (sub === 'received-routes') entries = (c.ios.rcv[nip] || []).map(r => ({ p: r.p, nh: nip, path: r.path, lp: null, med: r.med, best: false }));
      else entries = Object.values(c.ios.paths).flat().filter(p => p.from === nip);
      const body = bgpRows(entries, sub === 'advertised-routes');
      return bgpHeader(rid, tv) + body + `\n\nTotal number of prefixes ${entries.length} `;
    }
    return list.map(s => { const up = s.state === 'Established'; return `BGP neighbor is ${s.ip},  remote AS ${s.cfg.ras}, external link\n${s.cfg.desc ? ` Description: ${s.cfg.desc}\n` : ''}  BGP version 4, remote router ID ${up ? (s.peer.kind === 'azure' ? s.ip : s.ip) : '0.0.0.0'}\n  BGP state = ${up ? 'Established, up for 00:' + String(hash(s.ip) % 59).padStart(2, '0') + ':12' : s.state}${!up && s.why ? `\n  ! ${s.why}` : ''}\n  Last read 00:00:0${hash(s.ip) % 9}, last write 00:00:0${hash(s.ip + 'w') % 9}, hold time is ${s.cfg.timers ? s.cfg.timers[1] : 180}, keepalive interval is ${s.cfg.timers ? s.cfg.timers[0] : 60} seconds\n${s.cfg.pw ? '  Connection is MD5 authenticated (password set)\n' : ''}  Neighbor sessions:\n    1 active, is not multisession capable (disabled)\n For address family: IPv4 Unicast\n  Session: ${s.ip}\n  BGP table version ${tv}, neighbor version ${up ? tv : 1}/0\n  Output queue size : 0\n  Index 1, Advertise bit 0\n${s.cfg.rmIn ? `  Route map for incoming advertisements is ${s.cfg.rmIn}\n` : ''}${s.cfg.rmOut ? `  Route map for outgoing advertisements is ${s.cfg.rmOut}\n` : ''}${s.cfg.plIn ? `  Incoming update prefix filter list is ${s.cfg.plIn}\n` : ''}${s.cfg.plOut ? `  Outgoing update prefix filter list is ${s.cfg.plOut}\n` : ''}${s.cfg.soft ? '  Inbound soft reconfiguration allowed\n' : ''}  ${up ? Object.values(c.ios.paths).flat().filter(p => p.from === s.ip).length : 0} accepted prefixes consume ${up ? Object.values(c.ios.paths).flat().filter(p => p.from === s.ip).length * 80 : 0} bytes\n  Prefixes advertised: ${(c.ios.adv[s.ip] || []).length}\n  External BGP neighbor may be up to ${s.cfg.mh || 1} hop${(s.cfg.mh || 1) > 1 ? 's' : ''} away.`; }).join('\n\n');
  }
  if (k === 'regexp') return '';
  // show ip bgp <préfixe>
  const arg = t[3]; let p = arg.includes('/') ? pc(arg) && pc(arg).s : null; if (!p) { if (ip2n(arg) == null) INV(3); const cands = Object.keys(c.ios.paths).filter(x => inC(arg, x)).sort((a, z) => pc(z).len - pc(a).len); p = cands.find(x => x.split('/')[0] === arg) || cands[0]; }
  if (!p || !c.ios.paths[p]) return '% Network not in table';
  const ps = c.ios.paths[p];
  return `BGP routing table entry for ${p}, version ${tv - 1}\nPaths: (${ps.length} available, best #1, table default)\n  Advertised to update-groups:\n     ${Object.values(c.ios.adv).filter(a => a.some(r => r.p === p)).length || 0}\n  Refresh Epoch 1\n` + ps.map((x, i) => `  ${x.local ? 'Local' : x.path.join(' ')}${x.local ? '' : ''}\n    ${x.nh} ${x.local ? '' : 'from ' + x.nh + ' (' + x.nh + ')'}\n      Origin IGP, metric ${x.med || 0}, localpref ${x.lp}, ${x.local ? 'weight 32768, sourced, local, ' : ''}valid, external${x.best ? ', best' : ''}${x.multi ? ', multipath' : ''}\n      rx pathid: 0, tx pathid: ${x.best ? '0x0' : '0'}`).join('\n  Refresh Epoch 1\n');
}
function bgpHeader(rid, tv) { return `BGP table version is ${tv}, local router ID is ${rid}\nStatus codes: s suppressed, d damped, h history, * valid, > best, i - internal, \n              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter, \n              x best-external, a additional-path, c RIB-compressed, \n              t secondary path, L long-lived-stale,\nOrigin codes: i - IGP, e - EGP, ? - incomplete\nRPKI validation codes: V valid, I invalid, N Not found\n\n     Network          Next Hop            Metric LocPrf Weight Path\n`; }
function bgpRows(entries, adv) {
  const rows = []; let last = null;
  for (const e of entries) {
    const st = (e.best ? ' *>' : e.multi ? ' *m' : ' * ') + '  ';
    const net = e.p === last ? ''.padEnd(17) : e.p.padEnd(17); last = e.p;
    rows.push(`${st}${net}${e.nh.padEnd(20)}${(e.med != null && e.med !== '' ? String(e.med) : '').padStart(6)}${(e.lp != null && e.lp !== 100 ? String(e.lp) : e.lp === 100 && !adv ? '' : '').padStart(7)}${String(e.weight || (e.local ? 32768 : 0)).padStart(7)} ${(e.path || []).join(' ')}${(e.path || []).length ? ' ' : ''}i`);
  }
  return rows.join('\n');
}
function bgpTable(L, c, prefixes, rid, tv) {
  const entries = [];
  prefixes.sort((a, b) => pc(a).n - pc(b).n || pc(a).len - pc(b).len).forEach(p => c.ios.paths[p].forEach(x => entries.push(Object.assign({}, x, { lp: x.lp !== 100 ? x.lp : (x.local ? null : null), med: x.local ? 0 : (x.med != null ? x.med : '') }))));
  return bgpHeader(rid, tv) + bgpRows(entries);
}
function runningConfig(L) {
  const ios = L.onp.ios; const o = ['Building configuration...', '', `Current configuration : ${4000 + JSON.stringify(ios).length % 3000} bytes`, '!', '! Last configuration change at 09:02:11 CET Fri Dec 4 2026 by quentin', '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', 'platform qfp utilization monitor load 80', '!', `hostname ${ios.host}`, '!', 'boot-start-marker', 'boot-end-marker', '!', 'vrf definition Mgmt-intf', ' address-family ipv4', ' exit-address-family', '!', 'logging buffered 65536', 'no logging console', 'aaa new-model', '!', 'ip domain name aurora.local', 'ip name-server 10.10.1.10 10.10.1.11', '!', 'login on-success log', 'subscriber templating', '!'];
  for (const [n, p] of Object.entries(ios.ike.props)) { o.push(`crypto ikev2 proposal ${n} `); if (p.enc.length) o.push(` encryption ${p.enc.join(' ')}`); if (p.int.length) o.push(` integrity ${p.int.join(' ')}`); if (p.grp.length) o.push(` group ${p.grp.join(' ')}`); o.push('!'); }
  for (const [n, p] of Object.entries(ios.ike.pols)) { o.push(`crypto ikev2 policy ${n} `); p.props.forEach(x => o.push(` proposal ${x}`)); o.push('!'); }
  for (const [n, k] of Object.entries(ios.ike.krs)) { o.push(`crypto ikev2 keyring ${n}`); for (const [pn, p] of Object.entries(k.peers)) { o.push(` peer ${pn}`); if (p.desc) o.push(`  description ${p.desc}`); if (p.addr) o.push(`  address ${p.addr}`); if (p.psk) o.push(`  pre-shared-key 6 ${hex('psk' + p.psk, 40).replace(/[0-9]/g, d => 'AHMRZbcfjk'[d]).slice(0, 40)}`); o.push(' !'); } o.push('!'); }
  for (const [n, p] of Object.entries(ios.ike.profs)) { o.push(`crypto ikev2 profile ${n}`); p.matchRemote.forEach(a => o.push(` match identity remote address ${a} 255.255.255.255 `)); if (p.idLocal) o.push(` identity local address ${p.idLocal}`); if (p.authRemote) o.push(' authentication remote pre-share'); if (p.authLocal) o.push(' authentication local pre-share'); if (p.keyring) o.push(` keyring local ${p.keyring}`); if (p.life !== 86400) o.push(` lifetime ${p.life}`); if (p.dpd) o.push(` dpd ${p.dpd.join(' ')}`); o.push('!'); }
  for (const [n, s] of Object.entries(ios.ipsec.ts)) { o.push(`crypto ipsec transform-set ${n} ${s.t.join(' ')} `); o.push(` mode ${s.mode}`); o.push('!'); }
  for (const [n, p] of Object.entries(ios.ipsec.profs)) { o.push(`crypto ipsec profile ${n}`); if (p.ts) o.push(` set transform-set ${p.ts} `); if (p.pfs) o.push(` set pfs ${p.pfs}`); if (p.ike) o.push(` set ikev2-profile ${p.ike}`); o.push('!'); }
  const ord = Object.keys(ios.ifs).sort((a, b) => { const r = n => n.startsWith('Loop') ? 0 : n.startsWith('Tun') ? 1 : 2; return r(a) - r(b) || a.localeCompare(b, 'en', { numeric: true }); });
  for (const n of ord) { const i = ios.ifs[n]; o.push(`interface ${n}`); if (i.desc) o.push(` description ${i.desc}`); if (i.enc) o.push(` encapsulation dot1Q ${i.enc}`); o.push(i.ip ? ` ip address ${i.ip} ${i.mask}` : ' no ip address'); if (i.mtu) o.push(` ip mtu ${i.mtu}`); if (i.mss) o.push(` ip tcp adjust-mss ${i.mss}`); if (i.shut) o.push(' shutdown'); if (/^Gig/.test(n) && !/\./.test(n)) o.push(' negotiation auto'); if (i.tun) { if (i.tun.src) o.push(` tunnel source ${i.tun.src}`); if (i.tun.mode !== 'gre ip') o.push(` tunnel mode ${i.tun.mode}`); if (i.tun.dst) o.push(` tunnel destination ${i.tun.dst}`); if (i.tun.prot) o.push(` tunnel protection ipsec profile ${i.tun.prot}`); } o.push('!'); }
  if (ios.bgp) {
    const b = ios.bgp; o.push(`router bgp ${b.asn}`); if (b.rid) o.push(` bgp router-id ${b.rid}`); if (b.log) o.push(' bgp log-neighbor-changes'); if (b.noDef) o.push(' no bgp default ipv4-unicast');
    for (const [ip, n] of Object.entries(b.nbrs)) { o.push(` neighbor ${ip} remote-as ${n.ras}`); if (n.desc) o.push(` neighbor ${ip} description ${n.desc}`); if (n.pw) o.push(` neighbor ${ip} password 7 ${hex('pw' + n.pw, 20).toUpperCase()}`); if (n.mh) o.push(` neighbor ${ip} ebgp-multihop ${n.mh}`); if (n.upd) o.push(` neighbor ${ip} update-source ${n.upd}`); if (n.timers) o.push(` neighbor ${ip} timers ${n.timers.join(' ')}`); if (n.shut) o.push(` neighbor ${ip} shutdown`); }
    o.push(' !', ' address-family ipv4'); b.nets.forEach(x => o.push(`  network ${x.p} mask ${x.m}`));
    for (const [ip, n] of Object.entries(b.nbrs)) { const act = n.act != null ? n.act : !b.noDef; if (act) o.push(`  neighbor ${ip} activate`); if (n.soft) o.push(`  neighbor ${ip} soft-reconfiguration inbound`); if (n.plIn) o.push(`  neighbor ${ip} prefix-list ${n.plIn} in`); if (n.plOut) o.push(`  neighbor ${ip} prefix-list ${n.plOut} out`); if (n.rmIn) o.push(`  neighbor ${ip} route-map ${n.rmIn} in`); if (n.rmOut) o.push(`  neighbor ${ip} route-map ${n.rmOut} out`); }
    if (b.maxPaths > 1) o.push(`  maximum-paths ${b.maxPaths}`);
    o.push(' exit-address-family', '!');
  }
  o.push('ip forward-protocol nd', 'no ip http server', 'ip http secure-server');
  for (const r of ios.routes) o.push(`ip route ${r.p} ${r.m}${r.ifn ? ' ' + r.ifn : ''}${r.nh ? ' ' + r.nh : ''}${r.ad !== 1 ? ' ' + r.ad : ''}`);
  o.push('ip ssh version 2', '!');
  for (const [n, pl] of Object.entries(ios.pl)) pl.forEach(e => o.push(`ip prefix-list ${n} seq ${e.seq} ${e.act} ${e.p}${e.ge ? ' ge ' + e.ge : ''}${e.le ? ' le ' + e.le : ''}`));
  if (Object.keys(ios.pl).length) o.push('!');
  for (const [n, rm] of Object.entries(ios.rm)) { for (const e of rm) { o.push(`route-map ${n} ${e.act} ${e.seq} `); if (e.match.pl.length) o.push(` match ip address prefix-list ${e.match.pl.join(' ')}`); if (e.set.lp != null) o.push(` set local-preference ${e.set.lp}`); if (e.set.med != null) o.push(` set metric ${e.set.med}`); if (e.set.prepend) o.push(` set as-path prepend ${e.set.prepend.join(' ')}`); o.push('!'); } }
  o.push('line con 0', ' exec-timeout 15 0', ' stopbits 1', 'line vty 0 4', ' transport input ssh', '!', 'end');
  return o.join('\n');
}
// ----------------------------------------------------------------- ping et traceroute depuis rt-siege
function srcFromArgs(S, t, i) {
  const ios = S.L.onp.ios; if (!/^source$/i.test(t[i] || '')) return null;
  const raw = t.slice(i + 1).join(''); if (!raw) INC();
  if (ip2n(raw) != null) { if (!Object.values(ios.ifs).some(x => x.ip === raw)) IMSG(`% Invalid source address- IP address not on any of our up interfaces`); return raw; }
  const n = normIf(raw); if (!n || !ios.ifs[n]) INV(i + 1); if (!ios.ifs[n].ip) IMSG(`% Invalid source interface - IP not enabled or interface is down`); return ios.ifs[n].ip;
}
function egressIp(L, dst) { const c = compute(L); const r = lpm(c.ios.rib, dst); if (!r) return null; const i = L.onp.ios.ifs[r.ifn]; return i && i.ip ? i.ip : '203.0.113.10'; }
function iosPing(S, t) {
  const L = S.L; const dst = t[1]; if (!dst) INC();
  let d = ip2n(dst) != null ? dst : null; if (!d) { const h = hostByName(L, dst); if (h) d = h.ip; else throw new IosErr('unknown', 1); }
  let i = 2, rep = 5; const src0 = srcFromArgs(S, t, t.findIndex(x => /^source$/i.test(x)) >= 0 ? t.findIndex(x => /^source$/i.test(x)) : 99);
  const ri = t.findIndex(x => /^repeat$/i.test(x)); if (ri > 0) rep = numA(t, ri + 1, 1, 2147483647);
  const src = src0 || egressIp(L, d) || '203.0.113.10';
  const p = ping(L, { ip: src, loc: { k: 'onp' } }, d, { src });
  L.ev.push({ k: 'ping', from: 'rt-siege', src, dst: d, ok: p.ok, via: p.fwd ? p.fwd.via : [] });
  const ms = 8 + hash(d) % 9;
  return `Type escape sequence to abort.\nSending ${rep}, 100-byte ICMP Echos to ${d}, timeout is 2 seconds:${src0 ? `\nPacket sent with a source address of ${src}` : ''}\n${p.ok ? '!'.repeat(Math.min(rep, 70)) : '.'.repeat(Math.min(rep, 70))}\nSuccess rate is ${p.ok ? 100 : 0} percent (${p.ok ? rep : 0}/${rep})${p.ok ? `, round-trip min/avg/max = ${ms}/${ms + 1}/${ms + 3} ms` : ''}`;
}
function iosTrace(S, t) {
  const L = S.L; const dst = t[1]; if (!dst) INC();
  let d = ip2n(dst) != null ? dst : null; if (!d) { const h = hostByName(L, dst); if (h) d = h.ip; else throw new IosErr('unknown', 1); }
  const si = t.findIndex(x => /^source$/i.test(x)); const src0 = si > 0 ? srcFromArgs(S, t, si) : null;
  const src = src0 || egressIp(L, d) || '203.0.113.10';
  const p = ping(L, { ip: src, loc: { k: 'onp' } }, d, { src });
  const f = p.fwd; L.ev.push({ k: 'traceroute', from: 'rt-siege', src, dst: d, ok: p.ok, via: f.via });
  const lines = ['Type escape sequence to abort.', `Tracing the route to ${d}`, 'VRF info: (vrf in name/id, vrf out name/id)'];
  let n = 1; const hp = f.hops.filter(h => h.n !== 'rt-siege');
  for (const h of hp) { if (/^TGW/.test(h.n)) { lines.push(`  ${n++} *  *  *`); continue; } if (h.ip) { const ms = 6 + hash(h.ip) % 12; lines.push(`  ${n++} ${h.ip} ${ms} msec ${ms + 1} msec ${ms} msec`); } }
  if (!p.ok) for (let k = 0; k < 3; k++) lines.push(`  ${n++} *  *  *`);
  return lines.join('\n');
}

// ----------------------------------------------------------------- aide « ? » et complétion Tab
const IOS_HELP = {
  user: [['enable', 'Turn on privileged commands'], ['ping', 'Send echo messages'], ['show', 'Show running system information'], ['traceroute', 'Trace route to destination'], ['exit', 'Exit from the EXEC']],
  exec: [['clear', 'Reset functions'], ['configure', 'Enter configuration mode'], ['copy', 'Copy from one file to another'], ['disable', 'Turn off privileged commands'], ['exit', 'Exit from the EXEC'], ['ping', 'Send echo messages'], ['show', 'Show running system information'], ['terminal', 'Set terminal line parameters'], ['traceroute', 'Trace route to destination'], ['write', 'Write running configuration to memory, network, or terminal']],
  conf: [['crypto', 'Encryption module'], ['do', 'To run exec commands in config mode'], ['end', 'Exit from configure mode'], ['exit', 'Exit from configure mode'], ['hostname', 'Set system\'s network name'], ['interface', 'Select an interface to configure'], ['ip', 'Global IP configuration subcommands'], ['no', 'Negate a command or set its defaults'], ['route-map', 'Create route-map or enter route-map command mode'], ['router', 'Enable a routing process']],
  if: [['description', 'Interface specific description'], ['encapsulation', 'Set encapsulation type for an interface'], ['exit', 'Exit from interface configuration mode'], ['ip', 'Interface Internet Protocol config commands'], ['no', 'Negate a command or set its defaults'], ['shutdown', 'Shutdown the selected interface'], ['tunnel', 'protocol-over-protocol tunneling']],
  bgp: [['address-family', 'Enter Address Family command mode'], ['bgp', 'BGP specific commands'], ['exit', 'Exit from routing protocol configuration mode'], ['maximum-paths', 'Forward packets over multiple paths'], ['neighbor', 'Specify a neighbor router'], ['network', 'Specify a network to announce via BGP'], ['no', 'Negate a command or set its defaults']],
  af: [['exit-address-family', 'Exit from Address Family configuration mode'], ['maximum-paths', 'Forward packets over multiple paths'], ['neighbor', 'Specify a neighbor router'], ['network', 'Specify a network to announce via BGP'], ['no', 'Negate a command or set its defaults']],
  ikprop: [['encryption', 'Set encryption algorithm(s)'], ['group', 'Set the Diffie-Hellman group(s)'], ['integrity', 'Set integrity hash algorithm(s)'], ['exit', 'Exit from IKEv2 proposal sub mode']],
  ikpol: [['proposal', 'Specify Proposal'], ['match', 'Match values of local fields'], ['exit', 'Exit from IKEv2 policy sub mode']],
  ikkr: [['peer', 'Configure a Peer and associated keys'], ['exit', 'Exit from crypto ikev2 keyring sub mode']],
  ikpeer: [['address', 'IPv4 or IPv6 Address'], ['description', 'Specify a description of this peer'], ['pre-shared-key', 'specify the keys'], ['exit', 'Exit from crypto ikev2 keyring peer sub mode']],
  ikprof: [['authentication', 'Set authentication method'], ['dpd', 'Enable IKE liveness check for peers'], ['identity', 'Specify IKE identity to use'], ['keyring', 'Specify keyring to use'], ['lifetime', 'Set lifetime for ikev2 SA'], ['match', 'Match values of peer'], ['exit', 'Exit from crypto ikev2 profile sub mode']],
  ts: [['mode', 'encapsulation mode (transport/tunnel)'], ['exit', 'Exit from crypto transform configuration mode']],
  ipsp: [['set', 'Set a command for this profile'], ['description', 'Profile description'], ['exit', 'Exit from crypto ipsec profile mode']],
  rm: [['match', 'Match values from routing table'], ['set', 'Set values in destination routing protocol'], ['description', 'Route-map comment'], ['exit', 'Exit from route-map configuration mode']],
};
IOS_HELP.subif = IOS_HELP.if;
const IOS_SUB = {
  show: ['running-config', 'ip', 'interfaces', 'crypto', 'version', 'logging', 'clock', 'route-map'],
  'show ip': ['interface', 'route', 'bgp', 'prefix-list', 'protocols', 'cef'],
  'show ip bgp': ['summary', 'neighbors'],
  'show ip interface': ['brief'],
  'show crypto': ['ikev2', 'ipsec', 'session'], 'show crypto ikev2': ['sa', 'profile', 'proposal', 'policy'], 'show crypto ipsec': ['sa'],
  configure: ['terminal'], ip: ['route', 'prefix-list', 'address', 'tcp', 'mtu'], 'ip tcp': ['adjust-mss'],
  crypto: ['ikev2', 'ipsec'], 'crypto ikev2': ['proposal', 'policy', 'keyring', 'profile'], 'crypto ipsec': ['transform-set', 'profile'],
  router: ['bgp'], tunnel: ['source', 'destination', 'mode', 'protection'], 'tunnel mode': ['ipsec', 'gre'], 'tunnel mode ipsec': ['ipv4'], 'tunnel protection': ['ipsec'], 'tunnel protection ipsec': ['profile'],
  bgp: ['router-id', 'log-neighbor-changes', 'default'], 'address-family': ['ipv4'], 'address-family ipv4': ['unicast'],
  authentication: ['local', 'remote'], 'authentication local': ['pre-share'], 'authentication remote': ['pre-share'], keyring: ['local'], match: ['identity', 'ip'], 'match identity': ['remote'], 'match identity remote': ['address'], 'match ip': ['address'], 'match ip address': ['prefix-list'],
  set: ['transform-set', 'ikev2-profile', 'pfs', 'local-preference', 'as-path', 'metric'], 'set as-path': ['prepend'], encapsulation: ['dot1Q'], clear: ['ip'], 'clear ip': ['bgp'], write: ['memory'], copy: ['running-config'], 'copy running-config': ['startup-config'],
  encryption: ['aes-cbc-128', 'aes-cbc-256', 'aes-gcm-128', 'aes-gcm-256'], integrity: ['sha256', 'sha384', 'sha512', 'sha1'], group: ['14', '19', '20', '21'],
};
const NB_SUB = ['remote-as', 'description', 'password', 'timers', 'activate', 'route-map', 'prefix-list', 'soft-reconfiguration', 'ebgp-multihop', 'update-source', 'shutdown'];
function iosCands(S, words) {
  const ios = S.L.onp.ios; const m = S.mode === 'user' || S.mode === 'exec' ? S.mode : S.mode; let w = words.slice(); if (/^no$/i.test(w[0])) w = w.slice(1); if (/^do$/i.test(w[0])) w = w.slice(1);
  const top = (IOS_HELP[m] || []).map(x => x[0]).concat(m !== 'user' && m !== 'exec' ? (IOS_HELP.conf || []).map(x => x[0]) : []);
  if (!w.length) return [...new Set(top)];
  const full = w.map((x, i) => { const cand = i === 0 ? top : (IOS_SUB[w.slice(0, i).map((y, j) => j === 0 ? (kw(y, top) || y) : y).join(' ')] || []); const r = kw(x, cand); return typeof r === 'string' ? r : x; });
  const key = full.join(' ');
  if (full[0] === 'interface' || (full[0] === 'tunnel' && full[1] === 'source') || (full[0] === 'show' && full[1] === 'interfaces')) return Object.keys(ios.ifs);
  if (full[0] === 'neighbor' && full.length === 1) return Object.keys((ios.bgp || { nbrs: {} }).nbrs);
  if (full[0] === 'neighbor' && full.length === 2) return NB_SUB;
  if (full[0] === 'neighbor' && full.length === 4 && /route-map|prefix-list/.test(full[2])) return ['in', 'out'];
  if (key === 'set transform-set') return Object.keys(ios.ipsec.ts);
  if (key === 'set ikev2-profile') return Object.keys(ios.ike.profs);
  if (key === 'keyring local') return Object.keys(ios.ike.krs);
  if (key === 'tunnel protection ipsec profile') return Object.keys(ios.ipsec.profs);
  if (key === 'proposal') return Object.keys(ios.ike.props);
  if (key === 'match ip address prefix-list') return Object.keys(ios.pl);
  return IOS_SUB[key] || [];
}
function iosComplete(S, line) {
  const m = /^(.*?)(\S*)$/.exec(line); const head = m[1], last = m[2]; const words = head.trim().split(/\s+/).filter(Boolean);
  const c = iosCands(S, words).filter(x => x.toLowerCase().startsWith(last.toLowerCase()));
  if (c.length === 1) return head + c[0] + ' ';
  if (c.length > 1) { let p = c[0]; for (const x of c) while (!x.toLowerCase().startsWith(p.toLowerCase())) p = p.slice(0, -1); return p.length > last.length ? head + p : null; }
  return null;
}
function iosHelp(S, line) {
  const m = /^(.*?)(\S*)$/.exec(line); const head = m[1], last = m[2]; const words = head.trim().split(/\s+/).filter(Boolean);
  const all = iosCands(S, words); const desc = Object.fromEntries([].concat(...Object.values(IOS_HELP)));
  if (last) { const c = all.filter(x => x.toLowerCase().startsWith(last.toLowerCase())); return c.length ? c.join('  ') : '% Unrecognized command'; }
  if (!all.length) return '  <cr>    <cr>';
  return all.map(x => `  ${x.padEnd(22)}${desc[x] || ''}`).join('\n');
}
function iosApply(L, text) { const S = iosSession(L, '__cfg'); S.mode = 'exec'; for (const l of String(text).split('\n')) iosExec(S, l); delete L.R.__cfg; }

G.CN = { ip2n, n2ip, pc, inC, ovl, within, m2len, len2m, lmask, isPriv, hash, hex, clone, lpm, iso, tag, nid, uuid, ACCT, REGION, SUB, AZS, AZID, ONP_HOSTS, AURORA_LOCAL, PUBLIC_DNS, VPN_OUTSIDE, AZ_GW_IP, DX_CONN, world, A, AZR, azId, pend, settle, compute, remotePeers, azEffective, hosts, hostByIp, hostByName, sgAllows, locOf, forward, ping, resolveFrom, normIf, shortIf, iosBase, pfxListOk, AWS_DH, AWS_ENC, AWS_INT,
  ios: { session: iosSession, exec: iosExec, prompt: iosPrompt, complete: iosComplete, help: iosHelp, apply: iosApply, runningConfig } };
})(typeof window !== 'undefined' ? window : globalThis);
