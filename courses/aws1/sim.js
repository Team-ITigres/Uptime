/* Uptime · AWS 1 — modèle d'état du compte AWS simulé d'Aurora (sans DOM).
   Journal d'opérations rejouable (snapshot/restore), évaluation IAM (Deny explicite > Allow > refus implicite),
   moteur d'accessibilité réseau (IP publique, route vers IGW, NACL, SG, service), statut public S3, coûts indicatifs. */
(function (G) {
'use strict';
const X = G.AWS1 = {};
const ACCT = '418275930162', REGION = 'eu-west-3';
const D = 86400000, H = 3600000, MIN = 60000;
X.ACCT = ACCT; X.REGION = REGION; X.DOMAIN = 'aurora-sport.fr';
X.OFFICE_IP = '203.0.113.10'; X.NET_IP = '198.51.100.7';
X.REGIONS = [['us-east-1', 'USA Est (Virginie du Nord)'], ['us-east-2', 'USA Est (Ohio)'], ['us-west-2', 'USA Ouest (Oregon)'], ['eu-west-1', 'Europe (Irlande)'], ['eu-west-2', 'Europe (Londres)'], ['eu-west-3', 'Europe (Paris)'], ['eu-central-1', 'Europe (Francfort)'], ['eu-south-2', 'Europe (Espagne)'], ['eu-north-1', 'Europe (Stockholm)'], ['ap-northeast-1', 'Asie-Pacifique (Tokyo)']];
X.regionName = r => (X.REGIONS.find(x => x[0] === r) || [r, r])[1];
X.AZS = [['eu-west-3a', 'euw3-az1'], ['eu-west-3b', 'euw3-az2'], ['eu-west-3c', 'euw3-az3']];

// ===================================================================== utilitaires
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const hex = (seed, n) => { let h = hash(seed), s = ''; while (s.length < n) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; h ^= h >>> 16; s += (h >>> 0).toString(16).padStart(8, '0'); } return s.slice(0, n); };
const ip2n = ip => String(ip).split('.').reduce((a, b) => a * 256 + (+b), 0);
const n2ip = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');
const cidr = c => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(String(c || '').trim()); if (!m || m.slice(1, 5).some(x => +x > 255) || +m[5] > 32) return null; const bits = +m[5], size = 2 ** (32 - bits), n = ip2n(m.slice(1, 5).join('.')); return { base: n - (n % size), raw: n, bits, size, aligned: n % size === 0, str: n2ip(n - (n % size)) + '/' + bits }; };
const inCidr = (c, ip) => { const k = cidr(c); if (!k) return false; const n = ip2n(ip); return n >= k.base && n < k.base + k.size; };
const within = (inner, outer) => { const a = cidr(inner), b = cidr(outer); return !!a && !!b && a.base >= b.base && a.base + a.size <= b.base + b.size; };
const overlap = (x, y) => { const a = cidr(x), b = cidr(y); return !!a && !!b && a.base < b.base + b.size && b.base < a.base + a.size; };
const wild = (pat, s, ci) => { const re = new RegExp('^' + String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', ci ? 'i' : ''); return re.test(String(s)); };
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
X.util = { clone, hash, hex, ip2n, n2ip, cidr, inCidr, within, overlap, wild, arr, D, H, MIN };
const now = L => L._clock || Date.now();
X.now = now;

class AwsError extends Error { constructor(code, msg, http) { super(msg); this.code = code; this.http = http || 400; } }
X.AwsError = AwsError;
const fail = (code, msg) => { throw new AwsError(code, msg); };

// ===================================================================== stratégies gérées par AWS (extraits fidèles, simplifiés quand la vraie liste est immense)
const P = (Statement) => ({ Version: '2012-10-17', Statement });
X.MANAGED = {
  AdministratorAccess: { desc: 'Provides full access to AWS services and resources.', doc: P([{ Effect: 'Allow', Action: '*', Resource: '*' }]) },
  PowerUserAccess: { desc: 'Provides full access to AWS services and resources, but does not allow management of Users and groups.', doc: P([{ Effect: 'Allow', NotAction: ['iam:*', 'organizations:*', 'account:*'], Resource: '*' }, { Effect: 'Allow', Action: ['account:GetAccountInformation', 'account:GetPrimaryEmail', 'account:ListRegions', 'iam:CreateServiceLinkedRole', 'iam:DeleteServiceLinkedRole', 'iam:ListRoles', 'organizations:DescribeOrganization'], Resource: '*' }]) },
  ReadOnlyAccess: { desc: 'Provides read-only access to AWS services and resources.', short: true, doc: P([{ Effect: 'Allow', Action: ['ec2:Describe*', 'ec2:Get*', 's3:Get*', 's3:List*', 'iam:Get*', 'iam:List*', 'iam:GenerateCredentialReport', 'cloudwatch:Describe*', 'cloudwatch:Get*', 'cloudwatch:List*', 'budgets:View*', 'budgets:Describe*', 'ce:Get*', 'ce:Describe*', 'sns:Get*', 'sns:List*', 'sts:GetCallerIdentity'], Resource: '*' }]) },
  IAMFullAccess: { desc: 'Provides full access to IAM via the AWS Management Console.', doc: P([{ Effect: 'Allow', Action: ['iam:*', 'organizations:DescribeAccount', 'organizations:DescribeOrganization', 'organizations:DescribeOrganizationalUnit', 'organizations:DescribePolicy', 'organizations:ListChildren', 'organizations:ListParents', 'organizations:ListPoliciesForTarget', 'organizations:ListRoots', 'organizations:ListPolicies', 'organizations:ListTargetsForPolicy'], Resource: '*' }]) },
  IAMReadOnlyAccess: { desc: 'Provides read only access to IAM via the AWS Management Console.', doc: P([{ Effect: 'Allow', Action: ['iam:GenerateCredentialReport', 'iam:GenerateServiceLastAccessedDetails', 'iam:Get*', 'iam:List*', 'iam:SimulateCustomPolicy', 'iam:SimulatePrincipalPolicy'], Resource: '*' }]) },
  IAMUserChangePassword: { desc: 'Provides the ability for an IAM user to change their own password.', doc: P([{ Effect: 'Allow', Action: ['iam:ChangePassword'], Resource: ['arn:aws:iam::*:user/${aws:username}'] }, { Effect: 'Allow', Action: ['iam:GetAccountPasswordPolicy'], Resource: '*' }]) },
  AmazonEC2FullAccess: { desc: 'Provides full access to Amazon EC2 via the AWS Management Console.', doc: P([{ Action: 'ec2:*', Effect: 'Allow', Resource: '*' }, { Effect: 'Allow', Action: 'elasticloadbalancing:*', Resource: '*' }, { Effect: 'Allow', Action: 'cloudwatch:*', Resource: '*' }, { Effect: 'Allow', Action: 'autoscaling:*', Resource: '*' }]) },
  AmazonEC2ReadOnlyAccess: { desc: 'Provides read only access to Amazon EC2 via the AWS Management Console.', doc: P([{ Effect: 'Allow', Action: 'ec2:Describe*', Resource: '*' }, { Effect: 'Allow', Action: 'elasticloadbalancing:Describe*', Resource: '*' }, { Effect: 'Allow', Action: ['cloudwatch:ListMetrics', 'cloudwatch:GetMetricStatistics', 'cloudwatch:Describe*'], Resource: '*' }, { Effect: 'Allow', Action: 'autoscaling:Describe*', Resource: '*' }]) },
  AmazonVPCFullAccess: { desc: 'Provides full access to Amazon VPC via the AWS Management Console.', short: true, doc: P([{ Effect: 'Allow', Action: ['ec2:*Vpc*', 'ec2:*Subnet*', 'ec2:*Route*', 'ec2:*Gateway*', 'ec2:*NetworkAcl*', 'ec2:*SecurityGroup*', 'ec2:*Address*', 'ec2:Describe*', 'ec2:CreateTags', 'ec2:DeleteTags'], Resource: '*' }]) },
  AmazonS3FullAccess: { desc: 'Provides full access to all buckets via the AWS Management Console.', doc: P([{ Effect: 'Allow', Action: ['s3:*', 's3-object-lambda:*'], Resource: '*' }]) },
  AmazonS3ReadOnlyAccess: { desc: 'Provides read only access to all buckets via the AWS Management Console.', doc: P([{ Effect: 'Allow', Action: ['s3:Get*', 's3:List*', 's3:Describe*', 's3-object-lambda:Get*', 's3-object-lambda:List*'], Resource: '*' }]) },
  CloudWatchFullAccess: { desc: 'Provides full access to CloudWatch.', short: true, doc: P([{ Effect: 'Allow', Action: ['cloudwatch:*', 'logs:*', 'sns:*', 'autoscaling:Describe*'], Resource: '*' }]) },
  CloudWatchReadOnlyAccess: { desc: 'Provides read only access to CloudWatch.', short: true, doc: P([{ Effect: 'Allow', Action: ['cloudwatch:Describe*', 'cloudwatch:Get*', 'cloudwatch:List*', 'logs:Get*', 'logs:Describe*', 'sns:Get*', 'sns:List*'], Resource: '*' }]) },
  Billing: { desc: 'Grants permissions for billing and cost management.', short: true, doc: P([{ Effect: 'Allow', Action: ['aws-portal:*', 'billing:*', 'budgets:*', 'ce:*', 'cur:*', 'freetier:*', 'invoicing:*', 'payments:*', 'tax:*', 'pricing:*'], Resource: '*' }]) },
  AWSBillingReadOnlyAccess: { desc: 'Allows users to view bills on the Billing Console.', short: true, doc: P([{ Effect: 'Allow', Action: ['aws-portal:View*', 'billing:Get*', 'billing:List*', 'budgets:View*', 'budgets:Describe*', 'ce:Get*', 'ce:Describe*', 'ce:List*', 'freetier:Get*'], Resource: '*' }]) },
  AWSCloudShellFullAccess: { desc: 'Grants full access to AWS CloudShell.', doc: P([{ Effect: 'Allow', Action: ['cloudshell:*'], Resource: '*' }]) },
  AmazonSSMManagedInstanceCore: { desc: 'The policy for Amazon EC2 Role to enable AWS Systems Manager service core functionality.', short: true, doc: P([{ Effect: 'Allow', Action: ['ssm:DescribeAssociation', 'ssm:GetDocument', 'ssm:UpdateInstanceInformation', 'ssmmessages:*', 'ec2messages:*'], Resource: '*' }]) },
};
X.managedArn = n => `arn:aws:iam::aws:policy/${n === 'Billing' ? 'job-function/' : ''}${n}`;
X.isAwsManaged = arn => /^arn:aws:iam::aws:policy\//.test(arn);
X.policyNameOf = arn => String(arn).split('/').pop();

// AMI du catalogue (eu-west-3, identifiants simulés)
X.AMIS = [
  { id: 'ami-0e8c4f2b7a91d3e65', name: 'Amazon Linux 2023 AMI', desc: 'Amazon Linux 2023 (kernel-6.12) · 2023.9.20261117', os: 'Amazon Linux', user: 'ec2-user', arch: 'x86_64', free: true, owner: 'amazon', listen: [22] },
  { id: 'ami-04a7c1d9e2f5b8036', name: 'Ubuntu Server 24.04 LTS (HVM), SSD Volume Type', desc: 'Canonical, Ubuntu, 24.04, amd64 noble image', os: 'Ubuntu', user: 'ubuntu', arch: 'x86_64', free: true, owner: 'amazon', listen: [22] },
  { id: 'ami-09f3b6e1c4d7a2058', name: 'Microsoft Windows Server 2025 Base', desc: 'Microsoft Windows Server 2025 Full Locale English AMI', os: 'Windows', user: 'Administrator', arch: 'x86_64', free: true, owner: 'amazon', listen: [3389] },
  { id: 'ami-0b5d2e8f1a3c6e947', name: 'Red Hat Enterprise Linux 10', desc: 'Red Hat Enterprise Linux 10 (HVM), SSD Volume Type', os: 'Red Hat', user: 'ec2-user', arch: 'x86_64', free: true, owner: 'amazon', listen: [22] },
  { id: 'ami-07c2a9e4b1f6d3058', name: 'aurora-web-2026.12', desc: 'Frontal web Aurora : nginx + certificat TLS, durci (AMI privée)', os: 'Amazon Linux', user: 'ec2-user', arch: 'x86_64', free: false, owner: ACCT, mine: true, listen: [22, 80, 443] },
];
X.TYPES = [
  { t: 't3.micro', vcpu: 2, mem: 1, h: 0.0118, free: true }, { t: 't3.small', vcpu: 2, mem: 2, h: 0.0236, free: true }, { t: 't4g.micro', vcpu: 2, mem: 1, h: 0.0094, free: true, arm: true },
  { t: 't3.medium', vcpu: 2, mem: 4, h: 0.0472 }, { t: 'm7i-flex.large', vcpu: 2, mem: 8, h: 0.1005, free: true }, { t: 'c7i-flex.large', vcpu: 2, mem: 4, h: 0.0893, free: true },
  { t: 'm7i.large', vcpu: 2, mem: 8, h: 0.1176 }, { t: 'r7i.xlarge', vcpu: 4, mem: 32, h: 0.3108 },
];
X.PRICE = { natH: 0.048, ipv4H: 0.005, ebsGB: 0.0928, s3GB: 0.024, hoursMonth: 730 };
X.SERVICE_PORTS = { 22: 'SSH', 80: 'HTTP', 443: 'HTTPS', 3389: 'RDP', 3306: 'MYSQL/Aurora', 5432: 'PostgreSQL', 1433: 'MSSQL', 53: 'DNS (TCP)', 25: 'SMTP' };

// ===================================================================== monde de départ
function nid(L, prefix, key) { return `${prefix}-0${hex(key != null ? 'k:' + key : prefix + ':' + (L.seq++), 16)}`; }
X.nid = nid;
function pubIp(L, key) { const h = hash('pub' + key); return `15.${236 + (h % 2)}.${(h >>> 8) % 250 + 2}.${(h >>> 16) % 250 + 2}`; }
function nextPriv(L, sn) { const c = cidr(sn.cidr); const used = new Set(L.ec2.instances.filter(i => i.subnet === sn.id && i.state !== 'terminated').map(i => i.privIp).concat(L.ec2.nats.filter(n => n.subnet === sn.id).map(n => n.privIp))); for (let k = 4 + (hash(sn.id) % 40); k < c.size - 1; k++) { const ip = n2ip(c.base + k); if (!used.has(ip)) return ip; } fail('InsufficientFreeAddressesInSubnet', 'There are not enough free addresses in subnet \'' + sn.id + '\' to satisfy the requested number of instances.'); }
X.nextPriv = nextPriv;

function buildBase(L) {
  const t0 = L.t0;
  L.region = REGION; L.who = { type: 'root' };
  L.acct = { id: ACCT, alias: 'aurora-sport', name: 'Aurora Sport', email: 'aws-root@aurora-sport.fr', created: t0 - 1460 * D,
    root: { mfa: [], keys: [{ id: 'AKIAWEXAMPLEROOT7Q2X', status: 'Active', created: t0 - 1210 * D, lastUsed: t0 - 3 * D, lastSvc: 's3' }], lastSignIn: t0 - 2 * MIN } };
  L.iam = { users: [], groups: [], roles: [], policies: [], pwdPolicy: null };
  L.iam.roles.push({ name: 'AWSServiceRoleForSupport', path: '/aws-service-role/support.amazonaws.com/', created: t0 - 1460 * D, trust: P([{ Effect: 'Allow', Principal: { Service: 'support.amazonaws.com' }, Action: 'sts:AssumeRole' }]), policies: [], svc: true, desc: 'Enables resource access for AWS to provide billing, administrative and support services' });
  L.iam.roles.push({ name: 'AWSServiceRoleForTrustedAdvisor', path: '/aws-service-role/trustedadvisor.amazonaws.com/', created: t0 - 1460 * D, trust: P([{ Effect: 'Allow', Principal: { Service: 'trustedadvisor.amazonaws.com' }, Action: 'sts:AssumeRole' }]), policies: [], svc: true, desc: 'Access for the AWS Trusted Advisor Service to help reduce cost, increase performance, and improve security of your AWS environment.' });
  mkUser(L, { name: 'svc-veeam-backup', console: false, created: t0 - 640 * D, policies: [X.managedArn('AmazonS3FullAccess')], keys: [{ age: 640, last: 1, svc: 's3' }], tags: { Usage: 'Sauvegarde Veeam vers S3' } });
  L.ec2 = { vpcs: [], subnets: [], igws: [], rts: [], nats: [], eips: [], nacls: [], sgs: [], keys: [], instances: [], volumes: [], endpoints: [], analyses: [] };
  // VPC par défaut (172.31.0.0/16, un sous-réseau /20 par AZ, passerelle Internet, IP publiques auto)
  const v = { id: nid(L, 'vpc', 'default'), cidr: '172.31.0.0/16', name: '', isDefault: true, dnsHostnames: true, dnsSupport: true, tenancy: 'default', created: t0 - 1460 * D };
  L.ec2.vpcs.push(v);
  const igw = { id: nid(L, 'igw', 'default'), name: '', vpc: v.id }; L.ec2.igws.push(igw);
  X.AZS.forEach(([az], i) => L.ec2.subnets.push({ id: nid(L, 'subnet', 'default' + i), vpc: v.id, cidr: `172.31.${i * 16}.0/20`, az, name: '', mapPublic: true, isDefault: true }));
  L.ec2.rts.push({ id: nid(L, 'rtb', 'default'), vpc: v.id, name: '', main: true, routes: [{ dest: '172.31.0.0/16', target: 'local' }, { dest: '0.0.0.0/0', target: igw.id }], assoc: [] });
  L.ec2.nacls.push(defaultNacl(L, v, 'default'));
  L.ec2.sgs.push(defaultSg(L, v, 'default'));
  L.ec2.keys.push({ name: 'aurora-admin-2024', type: 'ed25519', id: nid(L, 'key', 'k1'), fp: 'SHA256:3vQ0Ylk8h0pZ9Wm2c4rTf1o7n6uXbKjE5aS0dGq1Lz8', created: t0 - 700 * D });
  L.s3 = { accountBpa: { BlockPublicAcls: false, IgnorePublicAcls: false, BlockPublicPolicy: false, RestrictPublicBuckets: false }, buckets: [] };
  mkBucket(L, { name: 'aurora-site-vitrine-assets', created: t0 - 820 * D, objects: [['index.html', 18422], ['css/site.css', 9120], ['img/hero-trail.webp', 412880], ['img/logo-aurora.svg', 3120]] });
  mkBucket(L, { name: `aurora-cloudtrail-${ACCT}`, created: t0 - 1200 * D, versioning: 'Enabled', objects: [[`AWSLogs/${ACCT}/CloudTrail/eu-west-3/2026/12/01/trail.json.gz`, 88123]] });
  L.cw = { alarms: [], topics: [] };
  L.billing = { prefs: { receiveAlerts: false, freeTierAlerts: true, pdfEmail: false }, budgets: [], base: [['Amazon Simple Storage Service', 3.12], ['AWS CloudTrail', 0], ['Amazon Route 53', 1.5], ['AWS Key Management Service', 1.0], ['Tax', 0]] };
  L.shell = { files: { 'sauvegarde-ad-2026-12-01.tar.gz': { size: 52428800, text: null }, 'rapport-couts-nov.csv': { size: 512, text: 'Service,Montant USD\nAmazon EC2,41.20\nAmazon VPC,36.10\nAmazon S3,3.12\nRoute 53,1.50\n' }, 'index.html': { size: 1820, text: '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>Aurora Sport</title></head>\n<body><h1>Aurora Sport</h1><p>Équipement de trail et de montagne.</p></body></html>' } }, env: {}, history: [] };
  L.events = [];
}
function defaultNacl(L, v, key) { return { id: nid(L, 'acl', key + v.id), vpc: v.id, name: '', isDefault: true, in: [{ n: 100, proto: '-1', from: 0, to: 65535, cidr: '0.0.0.0/0', action: 'allow' }], out: [{ n: 100, proto: '-1', from: 0, to: 65535, cidr: '0.0.0.0/0', action: 'allow' }], assoc: [] }; }
function defaultSg(L, v, key) { const id = nid(L, 'sg', key + v.id); return { id, name: 'default', desc: 'default VPC security group', vpc: v.id, in: [{ proto: '-1', from: -1, to: -1, src: id, desc: '' }], out: [{ proto: '-1', from: -1, to: -1, src: '0.0.0.0/0', desc: '' }] }; }
function mkUser(L, o) {
  const u = { name: o.name, id: 'AIDA' + hex('uid' + o.name, 16).toUpperCase().replace(/[^A-Z0-9]/g, 'X'), created: o.created || now(L), groups: o.groups || [], policies: o.policies || [], inline: o.inline || {}, console: !!o.console, pwdReset: !!o.pwdReset, pwdSet: o.console ? (o.created || now(L)) : null, mfa: [], keys: [], tags: o.tags || {}, lastConsole: o.lastConsole || null };
  for (const k of o.keys || []) u.keys.push({ id: 'AKIA' + hex('key' + o.name + u.keys.length, 16).toUpperCase(), status: k.status || 'Active', created: now(L) - (k.age || 0) * D, lastUsed: k.last != null ? now(L) - k.last * D : null, lastSvc: k.svc || null });
  for (const g of u.groups) { const gg = L.iam.groups.find(x => x.name === g); if (!gg) fail('NoSuchEntity', `The group with name ${g} cannot be found.`); }
  L.iam.users.push(u); return u;
}
function mkBucket(L, o) {
  const b = { name: o.name, region: o.region || REGION, created: o.created || now(L), bpa: Object.assign({ BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true }, o.bpa || {}), ownership: o.ownership || 'BucketOwnerEnforced', versioning: o.versioning || 'Disabled', enc: o.enc || { type: 'AES256', key: null, bucketKey: false }, policy: o.policy || null, objects: [], tags: o.tags || {} };
  for (const [k, s] of o.objects || []) b.objects.push({ key: k, size: s, mod: b.created + 3 * D, cls: 'STANDARD', versions: 1, etag: hex('etag' + o.name + k, 32) });
  L.s3.buckets.push(b); return b;
}
X.mkUser = mkUser; X.mkBucket = mkBucket;

// ===================================================================== requêtes
const Q = X.q = {
  user: (L, n) => L.iam.users.find(u => u.name === n) || null,
  group: (L, n) => L.iam.groups.find(g => g.name === n) || null,
  role: (L, n) => L.iam.roles.find(r => r.name === n) || null,
  policy: (L, arnOrName) => { if (X.isAwsManaged(arnOrName) || X.MANAGED[arnOrName]) { const n = X.policyNameOf(arnOrName); const m = X.MANAGED[n]; return m ? { name: n, arn: X.managedArn(n), doc: m.doc, desc: m.desc, aws: true, short: m.short } : null; } return L.iam.policies.find(p => p.arn === arnOrName || p.name === arnOrName) || null; },
  vpc: (L, id) => L.ec2.vpcs.find(v => v.id === id || (v.name && v.name === id)) || null,
  subnet: (L, id) => L.ec2.subnets.find(s => s.id === id || (s.name && s.name === id)) || null,
  sg: (L, id) => L.ec2.sgs.find(s => s.id === id) || null,
  sgByName: (L, n, vpc) => L.ec2.sgs.find(s => s.name === n && (!vpc || s.vpc === vpc)) || null,
  igw: (L, id) => L.ec2.igws.find(i => i.id === id) || null,
  rt: (L, id) => L.ec2.rts.find(r => r.id === id) || null,
  nacl: (L, id) => L.ec2.nacls.find(n => n.id === id) || null,
  nat: (L, id) => L.ec2.nats.find(n => n.id === id) || null,
  inst: (L, id) => L.ec2.instances.find(i => i.id === id || (i.name === id && i.state !== 'terminated')) || null,
  instByName: (L, n) => L.ec2.instances.find(i => i.name === n && i.state !== 'terminated') || null,
  bucket: (L, n) => L.s3.buckets.find(b => b.name === n) || null,
  rtOf: (L, subnetId) => { const sn = Q.subnet(L, subnetId); if (!sn) return null; return L.ec2.rts.find(r => r.assoc.includes(sn.id)) || L.ec2.rts.find(r => r.vpc === sn.vpc && r.main) || null; },
  naclOf: (L, subnetId) => { const sn = Q.subnet(L, subnetId); if (!sn) return null; return L.ec2.nacls.find(n => n.assoc.includes(sn.id)) || L.ec2.nacls.find(n => n.vpc === sn.vpc && n.isDefault) || null; },
  eipOf: (L, instId) => L.ec2.eips.find(e => e.inst === instId) || null,
  publicIp: (L, inst) => { if (!inst || inst.state !== 'running') return null; const e = Q.eipOf(L, inst.id); return e ? e.ip : inst.pubIp || null; },
  isPublicSubnet: (L, subnetId) => { const rt = Q.rtOf(L, subnetId); return !!rt && rt.routes.some(r => r.dest === '0.0.0.0/0' && /^igw-/.test(r.target)); },
  routeState: (L, rt, r) => { if (r.target === 'local') return 'active'; if (/^igw-/.test(r.target)) { const g = Q.igw(L, r.target); return g && g.vpc === rt.vpc ? 'active' : 'blackhole'; } if (/^nat-/.test(r.target)) { const n = Q.nat(L, r.target); return n && n.state === 'available' ? 'active' : 'blackhole'; } if (/^vpce-/.test(r.target)) return 'active'; return 'blackhole'; },
  nameOf: (L, id) => { const o = [].concat(L.ec2.vpcs, L.ec2.subnets, L.ec2.igws, L.ec2.rts, L.ec2.nats, L.ec2.nacls, L.ec2.instances).find(x => x.id === id); return o ? o.name || '' : ''; },
  userGroups: (L, u) => u.groups.map(g => Q.group(L, g)).filter(Boolean),
  identityArn: (L, who) => { who = who || L.who; return who.type === 'root' ? `arn:aws:iam::${ACCT}:root` : who.type === 'role' ? `arn:aws:sts::${ACCT}:assumed-role/${who.name}/${who.session || 'session'}` : `arn:aws:iam::${ACCT}:user/${who.name}`; },
};

// ===================================================================== évaluation IAM
// Contexte par défaut : TLS, depuis le siège, MFA présente pour une session console d'un utilisateur ayant un appareil MFA.
function condOk(cond, ctx) {
  if (!cond) return true;
  for (const op in cond) {
    for (const key in cond[op]) {
      const want = arr(cond[op][key]); const kk = key.toLowerCase(); let have = ctx[kk];
      const ifExists = /IfExists$/.test(op); const base = op.replace(/IfExists$/, '');
      if (have === undefined) { if (base === 'Null') { if (!want.some(w => String(w) === 'true')) return false; continue; } if (ifExists) continue; if (/^(StringNot|ArnNot|NotIpAddress)/.test(base)) continue; return false; }
      const hs = arr(have).map(String);
      let ok;
      switch (base) {
        case 'Bool': ok = want.some(w => String(w).toLowerCase() === String(have).toLowerCase()); break;
        case 'StringEquals': case 'ArnEquals': ok = hs.some(h => want.some(w => String(w) === h)); break;
        case 'StringEqualsIgnoreCase': ok = hs.some(h => want.some(w => String(w).toLowerCase() === h.toLowerCase())); break;
        case 'StringNotEquals': case 'ArnNotEquals': ok = !hs.some(h => want.some(w => String(w) === h)); break;
        case 'StringLike': case 'ArnLike': ok = hs.some(h => want.some(w => wild(w, h))); break;
        case 'StringNotLike': case 'ArnNotLike': ok = !hs.some(h => want.some(w => wild(w, h))); break;
        case 'IpAddress': ok = want.some(w => inCidr(String(w).includes('/') ? w : w + '/32', have)); break;
        case 'NotIpAddress': ok = !want.some(w => inCidr(String(w).includes('/') ? w : w + '/32', have)); break;
        case 'NumericLessThan': ok = +have < +want[0]; break; case 'NumericGreaterThan': ok = +have > +want[0]; break;
        case 'NumericLessThanEquals': ok = +have <= +want[0]; break; case 'NumericGreaterThanEquals': ok = +have >= +want[0]; break;
        case 'Null': ok = want.some(w => String(w) === 'false'); break;
        default: ok = false;
      }
      if (!ok) return false;
    }
  }
  return true;
}
const subst = (s, ctx) => String(s).replace(/\$\{aws:username\}/g, ctx['aws:username'] || '').replace(/\$\{aws:userid\}/g, ctx['aws:userid'] || '');
function stmtMatches(st, action, resource, ctx, principalCheck) {
  if (principalCheck && !principalCheck(st)) return false;
  const act = s => wild(subst(s, ctx), action, true);
  if (st.Action != null && !arr(st.Action).some(act)) return false;
  if (st.NotAction != null && arr(st.NotAction).some(act)) return false;
  if (st.Action == null && st.NotAction == null) return false;
  const res = r => r === '*' || wild(subst(r, ctx), resource);
  if (st.Resource != null && !arr(st.Resource).some(res)) return false;
  if (st.NotResource != null && arr(st.NotResource).some(res)) return false;
  return condOk(st.Condition, ctx);
}
function docOf(d) { if (!d) return null; if (typeof d === 'string') { try { return JSON.parse(d); } catch (e) { return null; } } return d; }
// renvoie la liste des stratégies d'identité [{name, src, doc}]
function identityPolicies(L, who) {
  const out = [];
  if (who.type === 'user') {
    const u = Q.user(L, who.name); if (!u) return out;
    for (const a of u.policies) { const p = Q.policy(L, a); if (p) out.push({ name: p.name, src: 'Directement attachée', doc: p.doc, arn: p.arn }); }
    for (const n in u.inline) out.push({ name: n, src: 'Intégrée (utilisateur)', doc: docOf(u.inline[n]) });
    for (const g of Q.userGroups(L, u)) { for (const a of g.policies) { const p = Q.policy(L, a); if (p) out.push({ name: p.name, src: 'Groupe ' + g.name, doc: p.doc, arn: p.arn }); } for (const n in g.inline || {}) out.push({ name: n, src: 'Intégrée (groupe ' + g.name + ')', doc: docOf(g.inline[n]) }); }
  } else if (who.type === 'role') {
    const r = Q.role(L, who.name); if (!r) return out;
    for (const a of r.policies) { const p = Q.policy(L, a); if (p) out.push({ name: p.name, src: 'Rôle ' + r.name, doc: p.doc, arn: p.arn }); }
  }
  return out;
}
X.identityPolicies = identityPolicies;
function ctxFor(L, who, extra) {
  const u = who.type === 'user' ? Q.user(L, who.name) : null;
  return Object.assign({ 'aws:securetransport': 'true', 'aws:sourceip': X.OFFICE_IP, 'aws:requestedregion': L.region || REGION, 'aws:username': u ? u.name : undefined, 'aws:userid': u ? u.id : undefined, 'aws:multifactorauthpresent': who.via === 'cli' ? undefined : String(!!(u ? u.mfa.length : true)), 'aws:principalaccount': ACCT, 'aws:principalarn': Q.identityArn(L, who) }, lowerKeys(extra || {}));
}
const lowerKeys = o => { const r = {}; for (const k in o) r[k.toLowerCase()] = o[k]; return r; };
function resourcePolicyFor(L, resource) { const m = /^arn:aws:s3:::([^/]+)/.exec(resource || ''); if (!m) return null; const b = Q.bucket(L, m[1]); return b && b.policy ? { name: 'Politique du compartiment ' + b.name, doc: docOf(b.policy) } : null; }
function principalMatches(L, who, p) {
  if (p === '*') return true; if (!p || typeof p !== 'object') return false;
  const aws = arr(p.AWS); const me = Q.identityArn(L, who);
  return aws.some(a => a === '*' || a === me);
}
// evaluate(L, who, action, resource, extraCtx) → { decision: 'allow'|'explicitDeny'|'implicitDeny', matched: [{name, src, sid, effect}], reason }
function evaluate(L, who, action, resource, extra) {
  who = typeof who === 'string' ? (who === 'root' ? { type: 'root' } : { type: 'user', name: who }) : (who || L.who);
  resource = resource || '*';
  if (who.type === 'anonymous') {
    const rp = resourcePolicyFor(L, resource); const ctx = lowerKeys(Object.assign({ 'aws:securetransport': 'true', 'aws:sourceip': X.NET_IP }, extra || {}));
    const b = (/^arn:aws:s3:::([^/]+)/.exec(resource) || [])[1]; const bk = b && Q.bucket(L, b);
    if (bk && (bk.bpa.RestrictPublicBuckets || L.s3.accountBpa.RestrictPublicBuckets) && rp && policyIsPublic(rp.doc)) return { decision: 'implicitDeny', matched: [], reason: 'Le blocage de l\'accès public (RestrictPublicBuckets) ignore les autorisations publiques.' };
    if (!rp) return { decision: 'implicitDeny', matched: [] };
    const sts = arr(rp.doc && rp.doc.Statement).filter(st => stmtMatches(st, action, resource, ctx, st2 => st2.Principal === '*' || (st2.Principal && arr(st2.Principal.AWS).includes('*'))));
    if (sts.some(s => s.Effect === 'Deny')) return { decision: 'explicitDeny', matched: sts.map(s => ({ name: rp.name, sid: s.Sid, effect: s.Effect })) };
    if (sts.some(s => s.Effect === 'Allow')) return { decision: 'allow', matched: sts.map(s => ({ name: rp.name, sid: s.Sid, effect: s.Effect })) };
    return { decision: 'implicitDeny', matched: [] };
  }
  if (who.type === 'user' && !Q.user(L, who.name)) return { decision: 'implicitDeny', matched: [], reason: 'Utilisateur inexistant' };
  const ctx = ctxFor(L, who, extra);
  const matched = [];
  const consider = (pol, src, principalCheck) => { for (const [i, st] of arr(pol.doc && pol.doc.Statement).entries()) if (stmtMatches(st, action, resource, ctx, principalCheck)) matched.push({ name: pol.name, src, sid: st.Sid || ('Statement ' + (i + 1)), effect: st.Effect, resourceBased: !!principalCheck }); };
  if (who.type !== 'root') for (const p of identityPolicies(L, who)) consider(p, p.src);
  const rp = resourcePolicyFor(L, resource); if (rp) consider(rp, 'Stratégie basée sur les ressources', st => principalMatches(L, who, st.Principal));
  if (matched.some(m => m.effect === 'Deny')) return { decision: 'explicitDeny', matched };
  if (who.type === 'root') return { decision: 'allow', matched: [{ name: 'Utilisateur racine', src: 'Accès complet au compte', effect: 'Allow' }] };
  if (matched.some(m => m.effect === 'Allow')) return { decision: 'allow', matched };
  return { decision: 'implicitDeny', matched };
}
X.evaluate = evaluate; X.condOk = condOk;
X.can = (L, action, resource, who) => evaluate(L, who || L.who, action, resource).decision === 'allow';
function policyIsPublic(doc) {
  doc = docOf(doc); if (!doc) return false;
  const restrictKeys = /^(aws:sourceip|aws:sourcevpc|aws:sourcevpce|aws:principalorgid|aws:principalaccount|aws:sourceaccount|aws:principalarn|aws:sourcearn|aws:userid)$/i;
  return arr(doc.Statement).some(st => st.Effect === 'Allow' && (st.Principal === '*' || (st.Principal && arr(st.Principal.AWS).includes('*'))) && !(st.Condition && Object.values(st.Condition).some(c => Object.keys(c).some(k => restrictKeys.test(k)))));
}
X.policyIsPublic = policyIsPublic;
X.bucketPolicyPublic = (L, b) => !!b.policy && policyIsPublic(b.policy);
X.effectiveBpa = (L, b) => { const r = {}; for (const k of ['BlockPublicAcls', 'IgnorePublicAcls', 'BlockPublicPolicy', 'RestrictPublicBuckets']) r[k] = !!(b.bpa[k] || L.s3.accountBpa[k]); return r; };
X.objectPublic = (L, bucket, key) => { const b = Q.bucket(L, bucket); if (!b) return false; if (b.ownership !== 'BucketOwnerEnforced' && !X.effectiveBpa(L, b).IgnorePublicAcls && (b.objects.find(o => o.key === key) || {}).acl === 'public-read') return true; return evaluate(L, { type: 'anonymous' }, 's3:GetObject', `arn:aws:s3:::${bucket}/${key}`).decision === 'allow'; };
X.bucketAccess = (L, b) => { const pub = X.bucketPolicyPublic(L, b) || b.objects.some(o => o.acl === 'public-read' && b.ownership !== 'BucketOwnerEnforced'); const e = X.effectiveBpa(L, b); if (pub && !e.RestrictPublicBuckets) return 'public'; if (pub) return 'restricted'; if (Object.values(e).every(Boolean)) return 'notpublic'; return 'maybe'; };
X.policyErrors = (txt) => { let d; try { d = JSON.parse(txt); } catch (e) { return ['JSON non valide : ' + e.message.replace(/^JSON\.parse: /, '')]; } const errs = []; if (!d || typeof d !== 'object') return ['Le document doit être un objet JSON.']; if (d.Version && !['2012-10-17', '2008-10-17'].includes(d.Version)) errs.push('Version non prise en charge : utilisez « 2012-10-17 ».'); if (!d.Statement) errs.push('Élément Statement manquant.'); for (const st of arr(d.Statement)) { if (!['Allow', 'Deny'].includes(st.Effect)) errs.push('Effect doit valoir « Allow » ou « Deny ».'); if (st.Action == null && st.NotAction == null) errs.push('Chaque instruction doit contenir Action ou NotAction.'); if (st.Resource == null && st.NotResource == null && st.Principal == null) errs.push('Chaque instruction doit contenir Resource ou NotResource.'); for (const a of arr(st.Action).concat(arr(st.NotAction))) if (a !== '*' && !/^[a-z0-9-]+:[A-Za-z0-9*?]+$/.test(a)) errs.push(`Action non valide : « ${a} ».`); } return errs; };

// ===================================================================== accessibilité réseau
const ruleMatch = (r, proto, port) => r.proto === '-1' || (r.proto === proto && (r.from === -1 || (port >= r.from && port <= r.to)));
function naclEval(rules, proto, port, ip) { const s = rules.slice().sort((a, b) => a.n - b.n); for (const r of s) if (ruleMatch(r, proto, port) && inCidr(r.cidr, ip)) return { ok: r.action === 'allow', rule: r }; return { ok: false, rule: { n: '*', action: 'deny', cidr: '0.0.0.0/0', proto: '-1' } }; }
function sgAllows(L, inst, proto, port, ip, dir = 'in') { for (const sid of inst.sgs) { const sg = Q.sg(L, sid); if (!sg) continue; for (const r of sg[dir]) if (ruleMatch(r, proto, port) && /\//.test(r.src) && inCidr(r.src, ip)) return { ok: true, sg, rule: r }; } return { ok: false }; }
function bestRoute(rt, ip) { let best = null; for (const r of rt.routes) { if (/:/.test(r.dest) || /^pl-/.test(r.dest)) continue; if (inCidr(r.dest, ip)) { const b = cidr(r.dest).bits; if (!best || b > cidr(best.dest).bits) best = r; } } return best; }
// reach(L, instRef, port, {proto, from}) → { ok, steps: [{k, t, ok, d}] }
function reach(L, ref, port, o = {}) {
  const proto = o.proto || 'tcp', from = o.from || X.NET_IP; const steps = []; let ok = true;
  const add = (k, t, good, d) => { steps.push({ k, t, ok: good, d }); if (!good) ok = false; return good; };
  const inst = typeof ref === 'object' ? ref : Q.inst(L, ref);
  if (!add('inst', 'Instance', !!inst && inst.state === 'running', !inst ? 'Instance introuvable.' : inst.state === 'running' ? `${inst.id} (${inst.name || 'sans nom'}) est en cours d'exécution.` : `L'instance est à l'état « ${STATE_FR[inst.state] || inst.state} ».`)) return { ok, steps, port };
  const ip = Q.publicIp(L, inst);
  if (!add('ip', 'Adresse IPv4 publique', !!ip, ip ? `${ip}${Q.eipOf(L, inst.id) ? ' (IP Elastic)' : ''} → ${inst.privIp}` : 'Aucune adresse IPv4 publique : depuis Internet, l\'instance n\'a pas d\'adresse joignable.')) return { ok, steps, port };
  const rt = Q.rtOf(L, inst.subnet); const r = rt && bestRoute(rt, from); const st = r ? Q.routeState(L, rt, r) : null;
  add('route', 'Table de routage', !!r && /^igw-/.test(r.target) && st === 'active', !r ? `${rt ? rt.id : '?'} : aucune route vers ${from}. Le trafic de retour ne peut pas sortir vers Internet.` : /^igw-/.test(r.target) ? (st === 'active' ? `${rt.id} : ${r.dest} → ${r.target} (active).` : `${rt.id} : ${r.dest} → ${r.target} est un trou noir (blackhole) : la passerelle n'est plus attachée au VPC.`) : `${rt.id} : ${r.dest} → ${r.target}. Ce n'est pas une passerelle Internet : un sous-réseau privé n'est pas joignable depuis Internet.`);
  const nacl = Q.naclOf(L, inst.subnet);
  const ni = naclEval(nacl.in, proto, port, from); add('naclIn', 'ACL réseau · entrant', ni.ok, `${nacl.id} : règle ${ni.rule.n} (${ni.rule.action === 'allow' ? 'Autoriser' : 'Refuser'}) pour ${proto.toUpperCase()} ${port} depuis ${from}.`);
  const sg = sgAllows(L, inst, proto, port, from); add('sg', 'Groupe de sécurité · entrant', sg.ok, sg.ok ? `${sg.sg.id} (${sg.sg.name}) autorise ${proto.toUpperCase()} ${sg.rule.from === -1 ? 'tout' : sg.rule.from === sg.rule.to ? sg.rule.from : sg.rule.from + '-' + sg.rule.to} depuis ${sg.rule.src}.` : `Aucune règle entrante des groupes ${inst.sgs.join(', ')} n'autorise ${proto.toUpperCase()} ${port} depuis ${from}.`);
  const eph = 49152 + (hash(from + port) % 16000);
  const no = naclEval(nacl.out, proto, eph, from); add('naclOut', 'ACL réseau · sortant (retour)', no.ok, `${nacl.id} : la réponse part vers ${from}:${eph} (port éphémère) — règle ${no.rule.n} (${no.rule.action === 'allow' ? 'Autoriser' : 'Refuser'}). Les ACL sont sans état.`);
  const ami = X.AMIS.find(a => a.id === inst.ami) || { listen: [22] }; const listen = inst.listen || ami.listen;
  add('svc', 'Service sur l\'instance', listen.includes(port), listen.includes(port) ? `Un service écoute sur ${port}.` : `Rien n'écoute sur le port ${port} (ports ouverts sur l'OS : ${listen.join(', ')}).`);
  return { ok, steps, port, ip };
}
X.reach = reach;
X.reachable = (L, ref, port, o) => reach(L, ref, port, o).ok;
const STATE_FR = { pending: 'En attente', running: 'En cours d\'exécution', stopping: 'Arrêt en cours', stopped: 'Arrêtée', 'shutting-down': 'Résiliation en cours', terminated: 'Résiliée' };
X.STATE_FR = STATE_FR;
X.openToWorld = (L, inst) => { const res = []; for (const sid of inst.sgs) { const sg = Q.sg(L, sid); if (!sg) continue; for (const r of sg.in) if (r.src === '0.0.0.0/0' || r.src === '::/0') res.push(r.proto === '-1' ? 'tout' : r.from === r.to ? r.from : r.from + '-' + r.to); } return res; };

// ===================================================================== coûts (indicatifs, eu-west-3)
function costs(L) {
  const lines = []; const M = X.PRICE.hoursMonth;
  for (const i of L.ec2.instances) { if (i.state === 'running') { const t = X.TYPES.find(x => x.t === i.type) || X.TYPES[0]; lines.push({ svc: 'Amazon Elastic Compute Cloud', what: `${i.name || i.id} (${i.type})`, m: t.h * M, id: i.id }); } if (i.state !== 'terminated') lines.push({ svc: 'Amazon Elastic Compute Cloud', what: `EBS gp3 ${i.disk || 8} Gio (${i.name || i.id})`, m: (i.disk || 8) * X.PRICE.ebsGB, id: i.id }); if (i.state === 'running' && i.pubIp && !Q.eipOf(L, i.id)) lines.push({ svc: 'Amazon Virtual Private Cloud', what: `IPv4 publique ${i.pubIp}`, m: X.PRICE.ipv4H * M, id: i.id }); }
  for (const n of L.ec2.nats) if (n.state === 'available') lines.push({ svc: 'Amazon Virtual Private Cloud', what: `Passerelle NAT ${n.name || n.id}`, m: X.PRICE.natH * M + 4.8, id: n.id });
  for (const e of L.ec2.eips) lines.push({ svc: 'Amazon Virtual Private Cloud', what: `IP Elastic ${e.ip}${e.inst ? '' : ' (non associée)'}`, m: X.PRICE.ipv4H * M, id: e.alloc });
  for (const b of L.s3.buckets) { const gb = b.objects.reduce((s, o) => s + o.size * (o.versions || 1), 0) / 1073741824; if (gb > 0.001) lines.push({ svc: 'Amazon Simple Storage Service', what: b.name, m: gb * X.PRICE.s3GB, id: b.name }); }
  for (const [s, m] of L.billing.base) if (m) lines.push({ svc: s, what: 'Utilisation de base', m });
  const total = lines.reduce((s, l) => s + l.m, 0);
  const day = new Date(now(L)).getDate(); const frac = Math.max(0.1, Math.min(1, day / 30));
  return { lines, monthly: total, mtd: total * frac, forecast: total, frac };
}
X.costs = costs;

// ===================================================================== autorisations par opération
const arnI = (t, id) => `arn:aws:ec2:${REGION}:${ACCT}:${t}/${id}`;
const arnU = n => `arn:aws:iam::${ACCT}:user/${n}`, arnG = n => `arn:aws:iam::${ACCT}:group/${n}`, arnS3 = (b, k) => `arn:aws:s3:::${b}${k != null ? '/' + k : ''}`;
X.arn = { inst: arnI, user: arnU, group: arnG, s3: arnS3 };
const PERM = {
  'root.mfa.add': () => [['iam:EnableMFADevice', `arn:aws:iam::${ACCT}:root`]], 'root.key.delete': () => [['iam:DeleteAccessKey', `arn:aws:iam::${ACCT}:root`]], 'root.key.status': () => [['iam:UpdateAccessKey', `arn:aws:iam::${ACCT}:root`]],
  'iam.user.create': a => [['iam:CreateUser', arnU(a.name)]].concat(a.console ? [['iam:CreateLoginProfile', arnU(a.name)]] : []), 'iam.user.delete': a => [['iam:DeleteUser', arnU(a.name)]],
  'iam.user.addGroup': a => [['iam:AddUserToGroup', arnG(a.group)]], 'iam.user.removeGroup': a => [['iam:RemoveUserFromGroup', arnG(a.group)]],
  'iam.user.attach': a => [['iam:AttachUserPolicy', arnU(a.user)]], 'iam.user.detach': a => [['iam:DetachUserPolicy', arnU(a.user)]],
  'iam.user.putInline': a => [['iam:PutUserPolicy', arnU(a.user)]], 'iam.user.deleteInline': a => [['iam:DeleteUserPolicy', arnU(a.user)]],
  'iam.user.mfa': a => [['iam:EnableMFADevice', arnU(a.user)]], 'iam.user.console': a => [['iam:CreateLoginProfile', arnU(a.user)]],
  'iam.key.create': a => [['iam:CreateAccessKey', arnU(a.user)]], 'iam.key.status': a => [['iam:UpdateAccessKey', arnU(a.user)]], 'iam.key.delete': a => [['iam:DeleteAccessKey', arnU(a.user)]],
  'iam.group.create': a => [['iam:CreateGroup', arnG(a.name)]], 'iam.group.attach': a => [['iam:AttachGroupPolicy', arnG(a.group)]], 'iam.group.detach': a => [['iam:DetachGroupPolicy', arnG(a.group)]], 'iam.group.delete': a => [['iam:DeleteGroup', arnG(a.name)]],
  'iam.policy.create': a => [['iam:CreatePolicy', `arn:aws:iam::${ACCT}:policy/${a.name}`]], 'iam.policy.update': a => [['iam:CreatePolicyVersion', a.arn]], 'iam.policy.delete': a => [['iam:DeletePolicy', a.arn]],
  'iam.role.create': a => [['iam:CreateRole', `arn:aws:iam::${ACCT}:role/${a.name}`]], 'iam.pwdpolicy': () => [['iam:UpdateAccountPasswordPolicy', '*']],
  'ec2.vpc.create': () => [['ec2:CreateVpc', '*']], 'ec2.vpc.wizard': () => [['ec2:CreateVpc', '*'], ['ec2:CreateSubnet', '*'], ['ec2:CreateInternetGateway', '*'], ['ec2:CreateRouteTable', '*']], 'ec2.vpc.delete': a => [['ec2:DeleteVpc', arnI('vpc', a.id)]], 'ec2.vpc.dns': a => [['ec2:ModifyVpcAttribute', arnI('vpc', a.id)]],
  'ec2.subnet.create': () => [['ec2:CreateSubnet', '*']], 'ec2.subnet.modify': a => [['ec2:ModifySubnetAttribute', arnI('subnet', a.id)]], 'ec2.subnet.delete': a => [['ec2:DeleteSubnet', arnI('subnet', a.id)]],
  'ec2.igw.create': () => [['ec2:CreateInternetGateway', '*']], 'ec2.igw.attach': a => [['ec2:AttachInternetGateway', arnI('internet-gateway', a.id)]], 'ec2.igw.detach': a => [['ec2:DetachInternetGateway', arnI('internet-gateway', a.id)]], 'ec2.igw.delete': a => [['ec2:DeleteInternetGateway', arnI('internet-gateway', a.id)]],
  'ec2.rt.create': () => [['ec2:CreateRouteTable', '*']], 'ec2.rt.routes': a => [['ec2:CreateRoute', arnI('route-table', a.id)]], 'ec2.rt.assoc': a => [['ec2:AssociateRouteTable', arnI('route-table', a.id)]], 'ec2.route.create': a => [['ec2:CreateRoute', arnI('route-table', a.rt)]], 'ec2.route.delete': a => [['ec2:DeleteRoute', arnI('route-table', a.rt)]], 'ec2.rt.assocOne': a => [['ec2:AssociateRouteTable', arnI('route-table', a.id)]],
  'ec2.nat.create': () => [['ec2:CreateNatGateway', '*']], 'ec2.nat.delete': a => [['ec2:DeleteNatGateway', arnI('natgateway', a.id)]],
  'ec2.eip.alloc': () => [['ec2:AllocateAddress', '*']], 'ec2.eip.assoc': a => [['ec2:AssociateAddress', arnI('elastic-ip', a.alloc)]], 'ec2.eip.disassoc': a => [['ec2:DisassociateAddress', arnI('elastic-ip', a.alloc)]], 'ec2.eip.release': a => [['ec2:ReleaseAddress', arnI('elastic-ip', a.alloc)]],
  'ec2.nacl.entries': a => [['ec2:ReplaceNetworkAclEntry', arnI('network-acl', a.id)]], 'ec2.nacl.entry': a => [[a.replace ? 'ec2:ReplaceNetworkAclEntry' : 'ec2:CreateNetworkAclEntry', arnI('network-acl', a.id)]], 'ec2.nacl.entry.delete': a => [['ec2:DeleteNetworkAclEntry', arnI('network-acl', a.id)]], 'ec2.nacl.assoc': a => [['ec2:ReplaceNetworkAclAssociation', arnI('network-acl', a.id)]],
  'ec2.sg.create': () => [['ec2:CreateSecurityGroup', '*']], 'ec2.sg.rules': a => [[a.dir === 'in' ? 'ec2:AuthorizeSecurityGroupIngress' : 'ec2:AuthorizeSecurityGroupEgress', arnI('security-group', a.id)]], 'ec2.sg.ingress.add': a => [['ec2:AuthorizeSecurityGroupIngress', arnI('security-group', a.id)]], 'ec2.sg.ingress.revoke': a => [['ec2:RevokeSecurityGroupIngress', arnI('security-group', a.id)]], 'ec2.sg.delete': a => [['ec2:DeleteSecurityGroup', arnI('security-group', a.id)]], 'ec2.inst.sgs': a => [['ec2:ModifyInstanceAttribute', arnI('instance', a.id)]],
  'ec2.key.create': () => [['ec2:CreateKeyPair', '*']], 'ec2.key.delete': () => [['ec2:DeleteKeyPair', '*']],
  'ec2.run': () => [['ec2:RunInstances', '*']], 'ec2.inst.state': a => [[{ stop: 'ec2:StopInstances', start: 'ec2:StartInstances', terminate: 'ec2:TerminateInstances', reboot: 'ec2:RebootInstances' }[a.to], arnI('instance', (a.ids || [])[0])]], 'ec2.tags': () => [['ec2:CreateTags', '*']],
  'ec2.analysis': () => [['ec2:StartNetworkInsightsAnalysis', '*']],
  's3.bucket.create': a => [['s3:CreateBucket', arnS3(a.name)]], 's3.bucket.delete': a => [['s3:DeleteBucket', arnS3(a.name)]], 's3.bpa': a => [['s3:PutBucketPublicAccessBlock', arnS3(a.bucket)]], 's3.accountBpa': () => [['s3:PutAccountPublicAccessBlock', '*']],
  's3.versioning': a => [['s3:PutBucketVersioning', arnS3(a.bucket)]], 's3.enc': a => [['s3:PutEncryptionConfiguration', arnS3(a.bucket)]], 's3.policy.put': a => [['s3:PutBucketPolicy', arnS3(a.bucket)]], 's3.policy.delete': a => [['s3:DeleteBucketPolicy', arnS3(a.bucket)]],
  's3.obj.put': a => [['s3:PutObject', arnS3(a.bucket, a.key)]], 's3.obj.delete': a => [['s3:DeleteObject', arnS3(a.bucket, a.key)]], 's3.ownership': a => [['s3:PutBucketOwnershipControls', arnS3(a.bucket)]],
  'cw.alarm.create': () => [['cloudwatch:PutMetricAlarm', '*']], 'cw.alarm.delete': () => [['cloudwatch:DeleteAlarms', '*']], 'sns.topic.create': () => [['sns:CreateTopic', '*']], 'sns.subscribe': () => [['sns:Subscribe', '*']],
  'billing.prefs': () => [['billing:UpdateBillingPreferences', '*']], 'budget.create': () => [['budgets:ModifyBudget', '*']], 'budget.delete': () => [['budgets:ModifyBudget', '*']],
};
X.PERM = PERM;
function denyMsg(L, action, resource, r) {
  const who = Q.identityArn(L); const why = r.decision === 'explicitDeny' ? 'with an explicit deny in an identity-based policy' : 'because no identity-based policy allows the ' + action + ' action';
  return `User: ${who} is not authorized to perform: ${action} on resource: ${resource === '*' ? '*' : resource} ${why}`;
}
X.denyMsg = denyMsg;
function authorize(L, op, a) {
  if (L.who.type === 'root' || L._setup) return;
  const f = PERM[op]; if (!f) return;
  for (const [action, res] of f(a)) { const r = evaluate(L, L.who, action, res); if (r.decision !== 'allow') { const svc = action.split(':')[0]; const e = new AwsError(svc === 'ec2' ? 'UnauthorizedOperation' : 'AccessDenied', svc === 'ec2' ? 'You are not authorized to perform this operation. ' + denyMsg(L, action, res, r) + '. Encoded authorization failure message: ' + hex('enc' + action + L.seq, 64) : denyMsg(L, action, res, r), 403); e.action = action; throw e; } }
}
X.authorize = authorize;

// ===================================================================== opérations (toutes les mutations passent ici)
const OPS = {};
const tagsOf = o => Object.entries(o.tags || {}).map(([Key, Value]) => ({ Key, Value }));
X.tagsOf = tagsOf;
OPS['event'] = (L, a) => { L.events.push(Object.assign({ t: now(L) }, a)); };
OPS['session.switch'] = (L, a) => { if (a.to === 'root') { L.who = { type: 'root' }; L.acct.root.lastSignIn = now(L); return; } const u = Q.user(L, a.to); if (!u) fail('NoSuchEntity', `L'utilisateur ${a.to} n'existe pas.`); if (!u.console) fail('AccessDenied', `L'utilisateur ${a.to} n'a pas d'accès à la console (aucun mot de passe).`); L.who = { type: 'user', name: u.name }; u.lastConsole = now(L); };
OPS['region'] = (L, a) => { if (!X.REGIONS.some(r => r[0] === a.region)) fail('InvalidParameterValue', 'Région inconnue'); L.region = a.region; };
// --- racine
OPS['root.mfa.add'] = (L, a) => { const r = L.acct.root; if (r.mfa.length >= 8) fail('LimitExceeded', 'Cannot exceed quota for MFA devices per user: 8'); r.mfa.push({ name: a.name || 'root-mfa', type: a.type || 'passkey', created: now(L), serial: `arn:aws:iam::${ACCT}:mfa/${a.name || 'root-mfa'}` }); };
OPS['root.key.delete'] = (L, a) => { const r = L.acct.root; const k = r.keys.find(k => k.id === a.id); if (!k) fail('NoSuchEntity', 'The Access Key with id ' + a.id + ' cannot be found.'); r.keys = r.keys.filter(x => x !== k); };
OPS['root.key.status'] = (L, a) => { const k = L.acct.root.keys.find(k => k.id === a.id); if (!k) fail('NoSuchEntity', 'The Access Key with id ' + a.id + ' cannot be found.'); k.status = a.status; };
// --- IAM
const nameOk = (n, what) => { if (!/^[\w+=,.@-]{1,64}$/.test(n || '')) fail('ValidationError', `1 validation error detected: Value '${n || ''}' at '${what}' failed to satisfy constraint: Member must satisfy regular expression pattern: [\\w+=,.@-]+`); };
OPS['iam.user.create'] = (L, a) => { nameOk(a.name, 'userName'); if (Q.user(L, a.name)) fail('EntityAlreadyExists', `User with name ${a.name} already exists.`); const u = mkUser(L, { name: a.name, console: a.console, pwdReset: a.pwdReset, groups: a.groups || [], policies: a.policies || [], tags: a.tags }); return u; };
OPS['iam.user.delete'] = (L, a) => { const u = Q.user(L, a.name); if (!u) fail('NoSuchEntity', `The user with name ${a.name} cannot be found.`); if (!a.force && (u.policies.length || Object.keys(u.inline).length || u.groups.length || u.keys.length || u.mfa.length)) fail('DeleteConflict', 'Cannot delete entity, must detach all policies first.'); L.iam.users = L.iam.users.filter(x => x !== u); if (L.who.type === 'user' && L.who.name === u.name) L.who = { type: 'root' }; };
OPS['iam.user.addGroup'] = (L, a) => { const u = Q.user(L, a.user), g = Q.group(L, a.group); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); if (!g) fail('NoSuchEntity', `The group with name ${a.group} cannot be found.`); if (!u.groups.includes(g.name)) u.groups.push(g.name); };
OPS['iam.user.removeGroup'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); if (!u.groups.includes(a.group)) fail('NoSuchEntity', `The user with name ${a.user} is not a member of group ${a.group}.`); u.groups = u.groups.filter(g => g !== a.group); };
const needPolicy = (L, arn) => { const p = Q.policy(L, arn); if (!p) fail('NoSuchEntity', `Policy ${arn} does not exist or is not attachable.`); return p; };
OPS['iam.user.attach'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); const p = needPolicy(L, a.arn); if (!u.policies.includes(p.arn)) u.policies.push(p.arn); };
OPS['iam.user.detach'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); if (!u.policies.includes(a.arn)) fail('NoSuchEntity', `Policy ${a.arn} was not found.`); u.policies = u.policies.filter(x => x !== a.arn); };
OPS['iam.user.putInline'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); const e = X.policyErrors(typeof a.doc === 'string' ? a.doc : JSON.stringify(a.doc)); if (e.length) fail('MalformedPolicyDocument', e[0]); u.inline[a.name] = docOf(a.doc); };
OPS['iam.user.deleteInline'] = (L, a) => { const u = Q.user(L, a.user); if (!u || !u.inline[a.name]) fail('NoSuchEntity', `The user policy with name ${a.name} cannot be found.`); delete u.inline[a.name]; };
OPS['iam.user.mfa'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); u.mfa.push({ name: a.name || a.user + '-mfa', type: a.type || 'passkey', created: now(L), serial: `arn:aws:iam::${ACCT}:mfa/${a.name || a.user}` }); };
OPS['iam.user.console'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); if (a.on && u.console) fail('EntityAlreadyExists', `Login Profile for user ${a.user} already exists.`); u.console = !!a.on; u.pwdSet = a.on ? now(L) : null; u.pwdReset = !!a.reset; };
OPS['iam.key.create'] = (L, a) => { const u = Q.user(L, a.user); if (!u) fail('NoSuchEntity', `The user with name ${a.user} cannot be found.`); if (u.keys.length >= 2) fail('LimitExceeded', 'Cannot exceed quota for AccessKeysPerUser: 2'); const k = { id: 'AKIA' + hex('k' + u.name + L.seq++, 16).toUpperCase(), secret: hex('s' + L.seq, 40), status: 'Active', created: now(L), lastUsed: null, lastSvc: null }; u.keys.push(k); return k; };
OPS['iam.key.status'] = (L, a) => { const u = Q.user(L, a.user); const k = u && u.keys.find(k => k.id === a.id); if (!k) fail('NoSuchEntity', `The Access Key with id ${a.id} cannot be found.`); k.status = a.status; };
OPS['iam.key.delete'] = (L, a) => { const u = Q.user(L, a.user); const k = u && u.keys.find(k => k.id === a.id); if (!k) fail('NoSuchEntity', `The Access Key with id ${a.id} cannot be found.`); u.keys = u.keys.filter(x => x !== k); };
OPS['iam.group.create'] = (L, a) => { nameOk(a.name, 'groupName'); if (Q.group(L, a.name)) fail('EntityAlreadyExists', `Group with name ${a.name} already exists.`); const g = { name: a.name, id: 'AGPA' + hex('g' + a.name, 16).toUpperCase(), created: now(L), policies: [], inline: {} }; for (const p of a.policies || []) g.policies.push(needPolicy(L, p).arn); L.iam.groups.push(g); for (const u of a.users || []) OPS['iam.user.addGroup'](L, { user: u, group: g.name }); return g; };
OPS['iam.group.attach'] = (L, a) => { const g = Q.group(L, a.group); if (!g) fail('NoSuchEntity', `The group with name ${a.group} cannot be found.`); const p = needPolicy(L, a.arn); if (!g.policies.includes(p.arn)) g.policies.push(p.arn); };
OPS['iam.group.detach'] = (L, a) => { const g = Q.group(L, a.group); if (!g || !g.policies.includes(a.arn)) fail('NoSuchEntity', `Policy ${a.arn} was not found.`); g.policies = g.policies.filter(x => x !== a.arn); };
OPS['iam.group.delete'] = (L, a) => { const g = Q.group(L, a.name); if (!g) fail('NoSuchEntity', `The group with name ${a.name} cannot be found.`); if (L.iam.users.some(u => u.groups.includes(g.name)) || g.policies.length) fail('DeleteConflict', 'Cannot delete entity, must remove users from group first.'); L.iam.groups = L.iam.groups.filter(x => x !== g); };
OPS['iam.policy.create'] = (L, a) => { nameOk(a.name, 'policyName'); const txt = typeof a.doc === 'string' ? a.doc : JSON.stringify(a.doc); const e = X.policyErrors(txt); if (e.length) fail('MalformedPolicyDocument', e[0]); const arn = `arn:aws:iam::${ACCT}:policy/${a.name}`; if (L.iam.policies.some(p => p.arn === arn)) fail('EntityAlreadyExists', `A policy called ${a.name} already exists. Duplicate names are not allowed.`); const p = { name: a.name, arn, id: 'ANPA' + hex('p' + a.name, 16).toUpperCase(), doc: JSON.parse(txt), desc: a.desc || '', created: now(L), version: 1 }; L.iam.policies.push(p); return p; };
OPS['iam.policy.update'] = (L, a) => { const p = L.iam.policies.find(x => x.arn === a.arn || x.name === a.arn); if (!p) fail('NoSuchEntity', `Policy ${a.arn} was not found.`); const txt = typeof a.doc === 'string' ? a.doc : JSON.stringify(a.doc); const e = X.policyErrors(txt); if (e.length) fail('MalformedPolicyDocument', e[0]); p.doc = JSON.parse(txt); p.version++; };
OPS['iam.policy.delete'] = (L, a) => { const p = L.iam.policies.find(x => x.arn === a.arn); if (!p) fail('NoSuchEntity', `Policy ${a.arn} was not found.`); if (L.iam.users.some(u => u.policies.includes(p.arn)) || L.iam.groups.some(g => g.policies.includes(p.arn)) || L.iam.roles.some(r => r.policies.includes(p.arn))) fail('DeleteConflict', 'Cannot delete a policy attached to entities.'); L.iam.policies = L.iam.policies.filter(x => x !== p); };
OPS['iam.role.create'] = (L, a) => { nameOk(a.name, 'roleName'); if (Q.role(L, a.name)) fail('EntityAlreadyExists', `Role with name ${a.name} already exists.`); const trust = a.trust === 'ec2' ? P([{ Effect: 'Allow', Principal: { Service: 'ec2.amazonaws.com' }, Action: 'sts:AssumeRole' }]) : docOf(a.trust); const r = { name: a.name, path: '/', created: now(L), trust, policies: (a.policies || []).map(p => needPolicy(L, p).arn), desc: a.desc || '' }; L.iam.roles.push(r); return r; };
OPS['iam.role.attach'] = (L, a) => { const r = Q.role(L, a.role); if (!r) fail('NoSuchEntity', `The role with name ${a.role} cannot be found.`); const p = needPolicy(L, a.arn); if (!r.policies.includes(p.arn)) r.policies.push(p.arn); };
OPS['iam.pwdpolicy'] = (L, a) => { L.iam.pwdPolicy = Object.assign({ min: 14, upper: true, lower: true, num: true, sym: true, maxAge: 0, reuse: 24, change: true }, a.cfg || {}); };
// --- VPC
const vpcCidrOk = c => { const k = cidr(c); if (!k || !k.aligned) fail('InvalidParameterValue', `Value (${c}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`); if (k.bits < 16 || k.bits > 28) fail('InvalidVpc.Range', `The CIDR '${c}' is invalid.`); return k; };
function createVpc(L, a) { const k = vpcCidrOk(a.cidr); const v = { id: nid(L, 'vpc'), cidr: k.str, name: a.name || '', isDefault: false, dnsHostnames: a.dnsHostnames !== false && a.wizard ? true : !!a.dnsHostnames, dnsSupport: true, tenancy: a.tenancy || 'default', created: now(L) }; L.ec2.vpcs.push(v); L.ec2.rts.push({ id: nid(L, 'rtb'), vpc: v.id, name: '', main: true, routes: [{ dest: v.cidr, target: 'local' }], assoc: [] }); L.ec2.nacls.push(defaultNacl(L, v, 'n' + L.seq++)); L.ec2.sgs.push(defaultSg(L, v, 's' + L.seq++)); return v; }
OPS['ec2.vpc.create'] = (L, a) => createVpc(L, a);
function createSubnet(L, a) { const v = Q.vpc(L, a.vpc); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.vpc}' does not exist`); const k = cidr(a.cidr); if (!k || !k.aligned) fail('InvalidParameterValue', `Value (${a.cidr}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`); if (!within(k.str, v.cidr) || k.bits > 28) fail('InvalidSubnet.Range', `The CIDR '${a.cidr}' is invalid.`); const c = L.ec2.subnets.find(s => s.vpc === v.id && overlap(s.cidr, k.str)); if (c) fail('InvalidSubnet.Conflict', `The CIDR '${a.cidr}' conflicts with another subnet`); const az = a.az || X.AZS[0][0]; if (!X.AZS.some(z => z[0] === az)) fail('InvalidParameterValue', `Value (${az}) for parameter availabilityZone is invalid. Subnets can currently only be created in the following availability zones: eu-west-3a, eu-west-3b, eu-west-3c.`); const s = { id: nid(L, 'subnet'), vpc: v.id, cidr: k.str, az, name: a.name || '', mapPublic: !!a.mapPublic, isDefault: false }; L.ec2.subnets.push(s); return s; }
OPS['ec2.subnet.create'] = (L, a) => createSubnet(L, a);
OPS['ec2.subnet.modify'] = (L, a) => { const s = Q.subnet(L, a.id); if (!s) fail('InvalidSubnetID.NotFound', `The subnet ID '${a.id}' does not exist`); if (a.mapPublic != null) s.mapPublic = !!a.mapPublic; if (a.name != null) s.name = a.name; };
OPS['ec2.subnet.delete'] = (L, a) => { const s = Q.subnet(L, a.id); if (!s) fail('InvalidSubnetID.NotFound', `The subnet ID '${a.id}' does not exist`); if (L.ec2.instances.some(i => i.subnet === s.id && i.state !== 'terminated') || L.ec2.nats.some(n => n.subnet === s.id && n.state !== 'deleted')) fail('DependencyViolation', `The subnet '${s.id}' has dependencies and cannot be deleted.`); L.ec2.subnets = L.ec2.subnets.filter(x => x !== s); for (const r of L.ec2.rts) r.assoc = r.assoc.filter(x => x !== s.id); for (const n of L.ec2.nacls) n.assoc = n.assoc.filter(x => x !== s.id); };
OPS['ec2.vpc.dns'] = (L, a) => { const v = Q.vpc(L, a.id); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.id}' does not exist`); if (a.hostnames != null) v.dnsHostnames = !!a.hostnames; };
OPS['ec2.vpc.delete'] = (L, a) => { const v = Q.vpc(L, a.id); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.id}' does not exist`); if (L.ec2.subnets.some(s => s.vpc === v.id) || L.ec2.igws.some(g => g.vpc === v.id)) fail('DependencyViolation', `The vpc '${v.id}' has dependencies and cannot be deleted.`); L.ec2.vpcs = L.ec2.vpcs.filter(x => x !== v); L.ec2.rts = L.ec2.rts.filter(r => r.vpc !== v.id); L.ec2.nacls = L.ec2.nacls.filter(n => n.vpc !== v.id); L.ec2.sgs = L.ec2.sgs.filter(s => s.vpc !== v.id); };
OPS['ec2.igw.create'] = (L, a) => { const g = { id: nid(L, 'igw'), name: a.name || '', vpc: null }; L.ec2.igws.push(g); return g; };
OPS['ec2.igw.attach'] = (L, a) => { const g = Q.igw(L, a.id); if (!g) fail('InvalidInternetGatewayID.NotFound', `The internetGateway ID '${a.id}' does not exist`); const v = Q.vpc(L, a.vpc); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.vpc}' does not exist`); if (g.vpc) fail('Resource.AlreadyAssociated', `resource ${g.id} is already attached to network ${g.vpc}`); if (L.ec2.igws.some(x => x.vpc === v.id)) fail('InvalidParameterValue', `Network ${v.id} already has an internet gateway attached`); g.vpc = v.id; };
OPS['ec2.igw.detach'] = (L, a) => { const g = Q.igw(L, a.id); if (!g) fail('InvalidInternetGatewayID.NotFound', `The internetGateway ID '${a.id}' does not exist`); if (!g.vpc) fail('Gateway.NotAttached', `resource ${g.id} is not attached to network ${a.vpc || ''}`.trim()); g.vpc = null; };
OPS['ec2.igw.delete'] = (L, a) => { const g = Q.igw(L, a.id); if (!g) fail('InvalidInternetGatewayID.NotFound', `The internetGateway ID '${a.id}' does not exist`); if (g.vpc) fail('DependencyViolation', `The internetGateway '${g.id}' has dependencies and cannot be deleted.`); L.ec2.igws = L.ec2.igws.filter(x => x !== g); };
OPS['ec2.rt.create'] = (L, a) => { const v = Q.vpc(L, a.vpc); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.vpc}' does not exist`); const r = { id: nid(L, 'rtb'), vpc: v.id, name: a.name || '', main: false, routes: [{ dest: v.cidr, target: 'local' }], assoc: [] }; L.ec2.rts.push(r); return r; };
const targetOk = (L, rt, t) => { if (/^igw-/.test(t)) { const g = Q.igw(L, t); if (!g) fail('InvalidInternetGatewayID.NotFound', `The gateway ID '${t}' does not exist`); if (g.vpc !== rt.vpc) fail('InvalidParameterValue', `route table ${rt.id} and network gateway ${t} belong to different networks`); return; } if (/^nat-/.test(t)) { if (!Q.nat(L, t)) fail('InvalidNatGatewayID.NotFound', `The natGateway ID '${t}' does not exist`); return; } if (t === 'local') return; fail('InvalidParameterValue', `Invalid target: ${t}`); };
OPS['ec2.route.create'] = (L, a) => { const rt = Q.rt(L, a.rt); if (!rt) fail('InvalidRouteTableID.NotFound', `The routeTable ID '${a.rt}' does not exist`); const k = cidr(a.dest); if (!k) fail('InvalidParameterValue', `Value (${a.dest}) for parameter destinationCidrBlock is invalid. This is not a valid CIDR block.`); targetOk(L, rt, a.target); if (rt.routes.some(r => r.dest === k.str)) { if (!a.replace) fail('RouteAlreadyExists', `The route identified by ${k.str} already exists.`); rt.routes = rt.routes.filter(r => r.dest !== k.str); } rt.routes.push({ dest: k.str, target: a.target }); };
OPS['ec2.route.delete'] = (L, a) => { const rt = Q.rt(L, a.rt); if (!rt) fail('InvalidRouteTableID.NotFound', `The routeTable ID '${a.rt}' does not exist`); const r = rt.routes.find(r => r.dest === a.dest); if (!r) fail('InvalidRoute.NotFound', `no route with destination-cidr-block ${a.dest} in route table ${rt.id}`); if (r.target === 'local') fail('InvalidParameterValue', 'cannot remove local route ' + a.dest + ' in route table ' + rt.id); rt.routes = rt.routes.filter(x => x !== r); };
OPS['ec2.rt.routes'] = (L, a) => { const rt = Q.rt(L, a.id); if (!rt) fail('InvalidRouteTableID.NotFound', `The routeTable ID '${a.id}' does not exist`); const keep = rt.routes.filter(r => r.target === 'local'); const nr = []; for (const r of a.routes) { if (r.target === 'local') continue; const k = cidr(r.dest); if (!k) fail('InvalidParameterValue', `Value (${r.dest}) for parameter destinationCidrBlock is invalid. This is not a valid CIDR block.`); targetOk(L, rt, r.target); if (nr.concat(keep).some(x => x.dest === k.str)) fail('RouteAlreadyExists', `The route identified by ${k.str} already exists.`); nr.push({ dest: k.str, target: r.target }); } rt.routes = keep.concat(nr); };
OPS['ec2.rt.assoc'] = (L, a) => { const rt = Q.rt(L, a.id); if (!rt) fail('InvalidRouteTableID.NotFound', `The routeTable ID '${a.id}' does not exist`); for (const s of a.subnets) { const sn = Q.subnet(L, s); if (!sn || sn.vpc !== rt.vpc) fail('InvalidParameterValue', `Subnet ${s} not in vpc ${rt.vpc}`); } for (const r of L.ec2.rts) if (r !== rt) r.assoc = r.assoc.filter(s => !a.subnets.includes(s)); rt.assoc = a.subnets.slice(); };
OPS['ec2.rt.assocOne'] = (L, a) => { const rt = Q.rt(L, a.id); if (!rt) fail('InvalidRouteTableID.NotFound', `The routeTable ID '${a.id}' does not exist`); const sn = Q.subnet(L, a.subnet); if (!sn) fail('InvalidSubnetID.NotFound', `The subnet ID '${a.subnet}' does not exist`); if (sn.vpc !== rt.vpc) fail('InvalidParameterValue', `Subnet ${sn.id} and route table ${rt.id} belong to different networks`); const cur = L.ec2.rts.find(r => r.assoc.includes(sn.id)); if (cur && !a.replace) fail('Resource.AlreadyAssociated', `the specified association for route table ${cur.id} conflicts with an existing association`); for (const r of L.ec2.rts) r.assoc = r.assoc.filter(s => s !== sn.id); rt.assoc.push(sn.id); return 'rtbassoc-0' + hex('as' + rt.id + sn.id, 16); };
OPS['ec2.nat.create'] = (L, a) => { const sn = Q.subnet(L, a.subnet); if (!sn) fail('InvalidSubnetID.NotFound', `The subnet ID '${a.subnet}' does not exist`); let e = a.alloc ? L.ec2.eips.find(x => x.alloc === a.alloc) : null; if (!e) { e = OPS['ec2.eip.alloc'](L, {}); } e.nat = true; e.inst = null; const n = { id: 'nat-0' + hex('nat' + L.seq++, 16), subnet: sn.id, vpc: sn.vpc, name: a.name || '', state: 'available', eip: e.alloc, pubIp: e.ip, privIp: nextPriv(L, sn), created: now(L), mode: a.mode || 'zonal' }; e.assocNat = n.id; L.ec2.nats.push(n); return n; };
OPS['ec2.nat.delete'] = (L, a) => { const n = Q.nat(L, a.id); if (!n) fail('NatGatewayNotFound', `The Nat Gateway ${a.id} was not found`); L.ec2.nats = L.ec2.nats.filter(x => x !== n); const e = L.ec2.eips.find(x => x.alloc === n.eip); if (e) { e.assocNat = null; e.nat = false; } };
OPS['ec2.eip.alloc'] = (L, a) => { const k = 'eip' + L.seq++; const e = { alloc: 'eipalloc-0' + hex(k, 16), ip: pubIp(L, k), inst: null, name: a.name || '' }; L.ec2.eips.push(e); return e; };
OPS['ec2.eip.assoc'] = (L, a) => { const e = L.ec2.eips.find(x => x.alloc === a.alloc || x.ip === a.alloc); if (!e) fail('InvalidAllocationID.NotFound', `The allocation ID '${a.alloc}' does not exist`); const i = Q.inst(L, a.inst); if (!i) fail('InvalidInstanceID.NotFound', `The instance ID '${a.inst}' does not exist`); if (e.assocNat) fail('Resource.AlreadyAssociated', `Elastic IP address ${e.ip} is already associated with ${e.assocNat}`); for (const x of L.ec2.eips) if (x.inst === i.id) x.inst = null; e.inst = i.id; i.pubIp = null; return 'eipassoc-0' + hex('ea' + e.alloc + i.id, 16); };
OPS['ec2.eip.disassoc'] = (L, a) => { const e = L.ec2.eips.find(x => x.alloc === a.alloc); if (!e) fail('InvalidAllocationID.NotFound', `The allocation ID '${a.alloc}' does not exist`); e.inst = null; };
OPS['ec2.eip.release'] = (L, a) => { const e = L.ec2.eips.find(x => x.alloc === a.alloc); if (!e) fail('InvalidAllocationID.NotFound', `The allocation ID '${a.alloc}' does not exist`); if (e.inst || e.assocNat) fail('InvalidIPAddress.InUse', `Address ${e.ip} is in use.`); L.ec2.eips = L.ec2.eips.filter(x => x !== e); };
const protoNorm = p => { p = String(p == null ? '-1' : p).toLowerCase(); return p === 'all' || p === '-1' ? '-1' : p === '6' ? 'tcp' : p === '17' ? 'udp' : p === '1' ? 'icmp' : p; };
X.protoNorm = protoNorm;
const ruleNorm = (r, isNacl) => { const proto = protoNorm(r.proto); const from = proto === '-1' ? (isNacl ? 0 : -1) : r.from == null ? -1 : +r.from; const to = proto === '-1' ? (isNacl ? 65535 : -1) : r.to == null ? from : +r.to; if (!['-1', 'tcp', 'udp', 'icmp'].includes(proto)) fail('InvalidParameterValue', `Invalid value '${r.proto}' for IP protocol. Unknown protocol.`); if (proto !== '-1' && proto !== 'icmp' && (isNaN(from) || isNaN(to) || from < 0 || to > 65535 || from > to)) fail('InvalidParameterValue', `Invalid port range: ${from}-${to}`); return { proto, from, to }; };
OPS['ec2.nacl.entries'] = (L, a) => { const n = Q.nacl(L, a.id); if (!n) fail('InvalidNetworkAclID.NotFound', `The networkAcl ID '${a.id}' does not exist`); const out = []; for (const r of a.rules) { const nn = +r.n; if (!(nn >= 1 && nn <= 32766)) fail('InvalidParameterValue', `Invalid rule number ${r.n}. Rule numbers must be between 1 and 32766.`); if (out.some(x => x.n === nn)) fail('NetworkAclEntryAlreadyExists', `The network acl entry identified by ${nn} already exists.`); const k = cidr(r.cidr); if (!k) fail('InvalidParameterValue', `Value (${r.cidr}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`); out.push(Object.assign({ n: nn, cidr: k.str, action: r.action === 'deny' ? 'deny' : 'allow' }, ruleNorm(r, true))); } n[a.dir] = out.sort((x, y) => x.n - y.n); };
OPS['ec2.nacl.entry'] = (L, a) => { const n = Q.nacl(L, a.id); if (!n) fail('InvalidNetworkAclID.NotFound', `The networkAcl ID '${a.id}' does not exist`); const list = n[a.dir]; const ex = list.find(r => r.n === +a.n); if (ex && !a.replace) fail('NetworkAclEntryAlreadyExists', `The network acl entry identified by ${a.n} already exists.`); if (!ex && a.replace) fail('InvalidNetworkAclEntry.NotFound', `The network acl entry identified by ${a.n} does not exist.`); const k = cidr(a.cidr); if (!k) fail('InvalidParameterValue', `Value (${a.cidr}) for parameter cidrBlock is invalid. This is not a valid CIDR block.`); const r = Object.assign({ n: +a.n, cidr: k.str, action: a.action === 'deny' ? 'deny' : 'allow' }, ruleNorm(a, true)); n[a.dir] = list.filter(x => x.n !== r.n).concat([r]).sort((x, y) => x.n - y.n); };
OPS['ec2.nacl.entry.delete'] = (L, a) => { const n = Q.nacl(L, a.id); if (!n) fail('InvalidNetworkAclID.NotFound', `The networkAcl ID '${a.id}' does not exist`); if (!n[a.dir].some(r => r.n === +a.n)) fail('InvalidNetworkAclEntry.NotFound', `The network acl entry identified by ${a.n} does not exist.`); n[a.dir] = n[a.dir].filter(r => r.n !== +a.n); };
OPS['ec2.nacl.create'] = (L, a) => { const v = Q.vpc(L, a.vpc); if (!v) fail('InvalidVpcID.NotFound', `The vpc ID '${a.vpc}' does not exist`); const n = { id: nid(L, 'acl'), vpc: v.id, name: a.name || '', isDefault: false, in: [], out: [], assoc: [] }; L.ec2.nacls.push(n); return n; };
OPS['ec2.nacl.assoc'] = (L, a) => { const n = Q.nacl(L, a.id); if (!n) fail('InvalidNetworkAclID.NotFound', `The networkAcl ID '${a.id}' does not exist`); for (const s of a.subnets) for (const x of L.ec2.nacls) x.assoc = x.assoc.filter(y => y !== s); n.assoc = n.assoc.concat(a.subnets.filter(s => !n.isDefault)); };
const sgRule = r => { const n = ruleNorm(r, false); let src = String(r.src || '').trim(); if (!/^sg-/.test(src)) { const k = cidr(src.includes('/') ? src : src + '/32'); if (!k) fail('InvalidParameterValue', `CIDR block ${src} is malformed`); src = k.str; } return Object.assign(n, { src, desc: r.desc || '' }); };
const sameRule = (a, b) => a.proto === b.proto && a.from === b.from && a.to === b.to && a.src === b.src;
const ruleStr = r => `peer: ${r.src}, ${r.proto === '-1' ? 'ALL' : r.proto.toUpperCase()}, from port: ${r.from}, to port: ${r.to}, ALLOW`;
OPS['ec2.sg.create'] = (L, a) => { const v = Q.vpc(L, a.vpc || (L.ec2.vpcs.find(x => x.isDefault) || {}).id); if (!v) fail('VPCIdNotSpecified', 'No default VPC for this user'); if (!a.name || /^sg-/.test(a.name)) fail('InvalidParameterValue', 'Invalid value \'' + (a.name || '') + '\' for groupName. Group names may not be in the format sg-*'); if (!a.desc) fail('MissingParameter', 'The request must contain the parameter groupDescription'); if (Q.sgByName(L, a.name, v.id)) fail('InvalidGroup.Duplicate', `The security group '${a.name}' already exists for VPC '${v.id}'`); const sg = { id: nid(L, 'sg'), name: a.name, desc: a.desc, vpc: v.id, in: [], out: [{ proto: '-1', from: -1, to: -1, src: '0.0.0.0/0', desc: '' }], tags: a.tags || {} }; for (const r of a.in || []) sg.in.push(sgRule(r)); if (a.out) sg.out = a.out.map(sgRule); L.ec2.sgs.push(sg); return sg; };
OPS['ec2.sg.rules'] = (L, a) => { const sg = Q.sg(L, a.id); if (!sg) fail('InvalidGroup.NotFound', `The security group '${a.id}' does not exist`); const out = []; for (const r of a.rules) { const n = sgRule(r); if (out.some(x => sameRule(x, n))) fail('InvalidPermission.Duplicate', `the specified rule "${ruleStr(n)}" already exists`); out.push(n); } sg[a.dir] = out; };
OPS['ec2.sg.ingress.add'] = (L, a) => { const sg = Q.sg(L, a.id); if (!sg) fail('InvalidGroup.NotFound', `The security group '${a.id}' does not exist`); const add = a.rules.map(sgRule); for (const n of add) if (sg[a.dir || 'in'].some(x => sameRule(x, n))) fail('InvalidPermission.Duplicate', `the specified rule "${ruleStr(n)}" already exists`); sg[a.dir || 'in'].push(...add); return add.map((r, i) => Object.assign({ id: 'sgr-0' + hex('r' + sg.id + L.seq++ + i, 16) }, r)); };
OPS['ec2.sg.ingress.revoke'] = (L, a) => { const sg = Q.sg(L, a.id); if (!sg) fail('InvalidGroup.NotFound', `The security group '${a.id}' does not exist`); const rm = a.rules.map(sgRule); const list = sg[a.dir || 'in']; const miss = rm.find(n => !list.some(x => sameRule(x, n))); if (miss) fail('InvalidPermission.NotFound', `The specified rule does not exist in this security group.`); sg[a.dir || 'in'] = list.filter(x => !rm.some(n => sameRule(x, n))); };
OPS['ec2.sg.delete'] = (L, a) => { const sg = Q.sg(L, a.id); if (!sg) fail('InvalidGroup.NotFound', `The security group '${a.id}' does not exist`); if (sg.name === 'default') fail('CannotDelete', 'the specified group: "' + sg.id + '" name: "default" cannot be deleted by a user'); if (L.ec2.instances.some(i => i.state !== 'terminated' && i.sgs.includes(sg.id))) fail('DependencyViolation', `resource ${sg.id} has a dependent object`); L.ec2.sgs = L.ec2.sgs.filter(x => x !== sg); };
OPS['ec2.inst.sgs'] = (L, a) => { const i = Q.inst(L, a.id); if (!i) fail('InvalidInstanceID.NotFound', `The instance ID '${a.id}' does not exist`); for (const s of a.sgs) { const sg = Q.sg(L, s); if (!sg) fail('InvalidGroup.NotFound', `The security group '${s}' does not exist`); if (sg.vpc !== i.vpc) fail('InvalidGroup.NotFound', `The security group '${s}' does not exist in VPC '${i.vpc}'`); } if (!a.sgs.length) fail('InvalidParameterValue', 'You must specify at least one security group'); i.sgs = a.sgs.slice(); };
OPS['ec2.key.create'] = (L, a) => { if (!a.name) fail('MissingParameter', 'The request must contain the parameter KeyName'); if (L.ec2.keys.some(k => k.name === a.name)) fail('InvalidKeyPair.Duplicate', `The keypair already exists`); const k = { name: a.name, type: a.type || 'ed25519', id: nid(L, 'key'), fp: 'SHA256:' + hex('fp' + a.name, 43).replace(/[0-9a-f]{3}/g, m => m.toUpperCase().slice(0, 1) + m.slice(1)), created: now(L) }; L.ec2.keys.push(k); return k; };
OPS['ec2.key.delete'] = (L, a) => { L.ec2.keys = L.ec2.keys.filter(k => k.name !== a.name); };
OPS['ec2.run'] = (L, a) => {
  const ami = X.AMIS.find(x => x.id === a.ami); if (!ami) fail('InvalidAMIID.NotFound', `The image id '[${a.ami}]' does not exist`);
  if (!X.TYPES.some(t => t.t === a.type)) fail('InvalidParameterValue', `Invalid value '${a.type}' for InstanceType.`);
  let sn = a.subnet ? Q.subnet(L, a.subnet) : L.ec2.subnets.find(s => s.isDefault && s.az === X.AZS[0][0]);
  if (!sn) fail(a.subnet ? 'InvalidSubnetID.NotFound' : 'VPCIdNotSpecified', a.subnet ? `The subnet ID '${a.subnet}' does not exist` : 'No default VPC for this user. GroupName is only supported for EC2-Classic and default VPC.');
  if (a.key && !L.ec2.keys.some(k => k.name === a.key)) fail('InvalidKeyPair.NotFound', `The key pair '${a.key}' does not exist`);
  let sgs = (a.sgs || []).slice();
  if (a.newSg) { const s = OPS['ec2.sg.create'](L, Object.assign({ vpc: sn.vpc }, a.newSg)); sgs.push(s.id); }
  if (!sgs.length) sgs = [L.ec2.sgs.find(s => s.vpc === sn.vpc && s.name === 'default').id];
  for (const s of sgs) { const sg = Q.sg(L, s); if (!sg) fail('InvalidGroup.NotFound', `The security group '${s}' does not exist`); if (sg.vpc !== sn.vpc) fail('InvalidParameter', `Security group ${s} and subnet ${sn.id} belong to different networks.`); }
  const wantPub = a.publicIp == null ? sn.mapPublic : !!a.publicIp;
  const res = []; const n = Math.max(1, +a.count || 1);
  for (let k = 0; k < n; k++) {
    const key = 'i' + L.seq++; const i = { id: 'i-0' + hex(key, 16), name: a.name || '', ami: ami.id, type: a.type, subnet: sn.id, vpc: sn.vpc, az: sn.az, sgs: sgs.slice(), key: a.key || null, state: 'running', privIp: nextPriv(L, sn), pubIp: wantPub ? pubIp(L, key) : null, launched: now(L), disk: +a.disk || 8, tags: Object.assign({}, a.tags || {}, a.name ? { Name: a.name } : {}), imdsv2: true, role: a.role || null, userData: a.userData || '', listen: a.listen || null, monitoring: false };
    L.ec2.instances.push(i); res.push(i);
  }
  return res;
};
OPS['ec2.inst.state'] = (L, a) => { for (const id of a.ids) { const i = Q.inst(L, id); if (!i) fail('InvalidInstanceID.NotFound', `The instance ID '${id}' does not exist`); if (i.state === 'terminated') { if (a.to === 'terminate') continue; fail('IncorrectInstanceState', `The instance '${id}' is not in a state from which it can be ${a.to === 'start' ? 'started' : 'stopped'}.`); } if (a.to === 'stop') { i.state = 'stopped'; i.pubIp = null; } else if (a.to === 'start') { if (i.state !== 'running') { i.state = 'running'; const sn = Q.subnet(L, i.subnet); if (sn.mapPublic && !Q.eipOf(L, i.id) && i.hadPub !== false) i.pubIp = pubIp(L, 'restart' + L.seq++); } } else if (a.to === 'terminate') { i.state = 'terminated'; i.pubIp = null; for (const e of L.ec2.eips) if (e.inst === i.id) e.inst = null; } } };
OPS['ec2.tags'] = (L, a) => { const all = [].concat(L.ec2.vpcs, L.ec2.subnets, L.ec2.igws, L.ec2.rts, L.ec2.nats, L.ec2.nacls, L.ec2.instances, L.ec2.sgs); for (const id of a.ids) { const o = all.find(x => x.id === id); if (!o) fail('InvalidID', `The ID '${id}' is not valid`); for (const k in a.tags) { if (k === 'Name') o.name = a.tags[k]; else { o.tags = o.tags || {}; o.tags[k] = a.tags[k]; } } } };
OPS['ec2.analysis'] = (L, a) => { const r = reach(L, a.inst, +a.port, { proto: a.proto || 'tcp' }); const an = { id: 'nia-0' + hex('nia' + L.seq++, 16), path: 'nip-0' + hex('nip' + a.inst + a.port, 16), src: a.src || 'Internet', inst: a.inst, port: +a.port, proto: a.proto || 'tcp', ok: r.ok, steps: r.steps, t: now(L) }; L.ec2.analyses.unshift(an); return an; };
OPS['ec2.vpc.wizard'] = (L, a) => {
  const name = a.name || 'project'; const azs = X.AZS.slice(0, a.azs || 2).map(z => z[0]);
  const v = createVpc(L, { cidr: a.cidr || '10.0.0.0/16', name: a.auto === false ? name : name + '-vpc', wizard: true });
  v.dnsHostnames = a.dnsHostnames !== false;
  const k = cidr(v.cidr); const plan = X.wizardPlan(v.cidr, azs.length, a.pub, a.priv);
  const created = { vpc: v, pub: [], priv: [], rtPriv: [], nats: [] };
  plan.pub.forEach((c, i) => created.pub.push(createSubnet(L, { vpc: v.id, cidr: (a.pubCidrs || [])[i] || c, az: azs[i % azs.length], name: `${name}-subnet-public${i + 1}-${azs[i % azs.length]}` })));
  plan.priv.forEach((c, i) => created.priv.push(createSubnet(L, { vpc: v.id, cidr: (a.privCidrs || [])[i] || c, az: azs[i % azs.length], name: `${name}-subnet-private${i + 1}-${azs[i % azs.length]}` })));
  if (created.pub.length) {
    const g = OPS['ec2.igw.create'](L, { name: name + '-igw' }); g.vpc = v.id; created.igw = g;
    const rp = OPS['ec2.rt.create'](L, { vpc: v.id, name: name + '-rtb-public' }); rp.routes.push({ dest: '0.0.0.0/0', target: g.id }); rp.assoc = created.pub.map(s => s.id); created.rtPub = rp;
  }
  if (a.nat === '1az' || a.nat === 'peraz') { const n = a.nat === '1az' ? 1 : azs.length; for (let i = 0; i < n && created.pub[i]; i++) created.nats.push(OPS['ec2.nat.create'](L, { subnet: created.pub[i].id, name: `${name}-nat-public${i + 1}-${created.pub[i].az}` })); }
  created.priv.forEach((s, i) => { const r = OPS['ec2.rt.create'](L, { vpc: v.id, name: `${name}-rtb-private${i + 1}-${s.az}` }); r.assoc = [s.id]; const nat = created.nats.find(n => Q.subnet(L, n.subnet).az === s.az) || created.nats[0]; if (nat) r.routes.push({ dest: '0.0.0.0/0', target: nat.id }); created.rtPriv.push(r); });
  if (a.s3ep) { const ep = { id: 'vpce-0' + hex('vpce' + L.seq++, 16), vpc: v.id, svc: 'com.amazonaws.eu-west-3.s3', type: 'Gateway', name: name + '-vpce-s3', rts: created.rtPriv.map(r => r.id) }; L.ec2.endpoints.push(ep); for (const r of created.rtPriv) r.routes.push({ dest: 'pl-6da54004', target: ep.id }); }
  return created;
};
// découpe automatique de l'assistant « VPC et plus » (comme la console : /20 dans un /16, en commençant par les publics)
X.wizardPlan = (vpcCidr, nAz, nPub, nPriv) => { const k = cidr(vpcCidr); if (!k) return { pub: [], priv: [] }; const bits = Math.min(28, k.bits + 4); const sz = 2 ** (32 - bits); const pub = [], priv = []; let i = 0; for (let j = 0; j < (nPub || 0); j++) pub.push(n2ip(k.base + sz * i++) + '/' + bits); const privStart = Math.max(i, 8); i = (k.size / sz) >= 16 ? privStart : i; for (let j = 0; j < (nPriv || 0); j++) priv.push(n2ip(k.base + sz * i++) + '/' + bits); return { pub, priv }; };
// --- S3
const bucketNameErr = n => { if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(n || '') || /\.\./.test(n) || /^\d+\.\d+\.\d+\.\d+$/.test(n) || /^xn--/.test(n) || /-s3alias$/.test(n)) return 'The specified bucket is not valid.'; return null; };
X.bucketNameErr = bucketNameErr;
const TAKEN = ['backups', 'aurora', 'aurora-backups', 'test', 'logs', 'sauvegardes', 'aurora-sport'];
OPS['s3.bucket.create'] = (L, a) => { const e = bucketNameErr(a.name); if (e) fail('InvalidBucketName', e); if (Q.bucket(L, a.name)) fail('BucketAlreadyOwnedByYou', 'Your previous request to create the named bucket succeeded and you already own it.'); if (TAKEN.includes(a.name)) fail('BucketAlreadyExists', 'The requested bucket name is not available. The bucket namespace is shared by all users of the system. Please select a different name and try again.'); return mkBucket(L, { name: a.name, region: a.region || L.region, bpa: a.bpa, versioning: a.versioning, enc: a.enc, ownership: a.ownership, tags: a.tags }); };
OPS['s3.bucket.delete'] = (L, a) => { const b = Q.bucket(L, a.name); if (!b) fail('NoSuchBucket', 'The specified bucket does not exist'); if (b.objects.length) fail('BucketNotEmpty', 'The bucket you tried to delete is not empty'); L.s3.buckets = L.s3.buckets.filter(x => x !== b); };
const needBucket = (L, n) => { const b = Q.bucket(L, n); if (!b) fail('NoSuchBucket', 'The specified bucket does not exist'); return b; };
OPS['s3.bpa'] = (L, a) => { const b = needBucket(L, a.bucket); b.bpa = Object.assign({}, b.bpa, a.cfg); };
OPS['s3.accountBpa'] = (L, a) => { L.s3.accountBpa = Object.assign({}, L.s3.accountBpa, a.cfg); };
OPS['s3.versioning'] = (L, a) => { const b = needBucket(L, a.bucket); if (!['Enabled', 'Suspended'].includes(a.status)) fail('MalformedXML', 'The XML you provided was not well-formed or did not validate against our published schema'); if (a.status === 'Suspended' && b.versioning === 'Disabled') return; b.versioning = a.status; };
OPS['s3.enc'] = (L, a) => { const b = needBucket(L, a.bucket); if (!['AES256', 'aws:kms', 'aws:kms:dsse'].includes(a.type)) fail('MalformedXML', 'The XML you provided was not well-formed or did not validate against our published schema'); b.enc = { type: a.type, key: a.type === 'AES256' ? null : a.key || `arn:aws:kms:${REGION}:${ACCT}:alias/aws/s3`, bucketKey: a.type === 'aws:kms' ? !!a.bucketKey : false }; };
OPS['s3.policy.put'] = (L, a) => { const b = needBucket(L, a.bucket); const txt = typeof a.doc === 'string' ? a.doc : JSON.stringify(a.doc); let d; try { d = JSON.parse(txt); } catch (e) { fail('MalformedPolicy', 'Policies must be valid JSON and the first byte must be \'{\''); } for (const st of arr(d.Statement)) { if (!st.Principal) fail('MalformedPolicy', 'Missing required field Principal'); for (const r of arr(st.Resource)) if (!new RegExp('^arn:aws:s3:::' + b.name.replace(/\./g, '\\.') + '(/.*)?$').test(r)) fail('MalformedPolicy', 'Policy has invalid resource'); for (const ac of arr(st.Action)) if (!/^s3:[A-Za-z*]+$/.test(ac) && ac !== '*' && ac !== 's3:*') fail('MalformedPolicy', 'Policy has invalid action'); } if (policyIsPublic(d) && X.effectiveBpa(L, b).BlockPublicPolicy) { const e = new AwsError('AccessDenied', `User: ${Q.identityArn(L)} is not authorized to perform: s3:PutBucketPolicy on resource: "arn:aws:s3:::${b.name}" because public policies are blocked by the BlockPublicPolicy block public access setting.`, 403); throw e; } b.policy = JSON.stringify(d, null, 2); };
OPS['s3.policy.delete'] = (L, a) => { const b = needBucket(L, a.bucket); b.policy = null; };
OPS['s3.obj.put'] = (L, a) => { const b = needBucket(L, a.bucket); if (!a.key) fail('InvalidArgument', 'Key is required'); const ex = b.objects.find(o => o.key === a.key); if (ex) { ex.size = a.size || ex.size; ex.mod = now(L); if (b.versioning === 'Enabled') ex.versions = (ex.versions || 1) + 1; } else b.objects.push({ key: a.key, size: a.size || 1024, mod: now(L), cls: a.cls || 'STANDARD', versions: 1, etag: hex('etag' + b.name + a.key + L.seq++, 32) }); };
OPS['s3.obj.delete'] = (L, a) => { const b = needBucket(L, a.bucket); b.objects = b.objects.filter(o => o.key !== a.key); };
OPS['s3.ownership'] = (L, a) => { const b = needBucket(L, a.bucket); b.ownership = a.value; };
// --- CloudWatch / SNS / Billing
OPS['sns.topic.create'] = (L, a) => { const region = a.region || L.region; const arn = `arn:aws:sns:${region}:${ACCT}:${a.name}`; let t = L.cw.topics.find(x => x.arn === arn); if (!t) { t = { arn, name: a.name, region, subs: [] }; L.cw.topics.push(t); } return t; };
OPS['sns.subscribe'] = (L, a) => { const t = L.cw.topics.find(x => x.arn === a.topic); if (!t) fail('NotFound', 'Topic does not exist'); if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(a.endpoint || '')) fail('InvalidParameter', 'Invalid parameter: Email address'); if (!t.subs.some(s => s.endpoint === a.endpoint)) t.subs.push({ proto: 'email', endpoint: a.endpoint, confirmed: a.confirmed !== false, arn: t.arn + ':' + hex('sub' + a.endpoint, 8) + '-' + hex('sub2' + a.endpoint, 4) }); };
OPS['cw.alarm.create'] = (L, a) => { if (!a.name) fail('ValidationError', 'AlarmName is required'); const region = a.region || L.region; const al = { name: a.name, ns: a.ns, metric: a.metric, dims: a.dims || {}, stat: a.stat || 'Maximum', period: +a.period || 21600, cmp: a.cmp || 'GreaterThanThreshold', threshold: +a.threshold, actions: a.actions || [], region, state: 'INSUFFICIENT_DATA', created: now(L) }; if (al.ns === 'AWS/Billing' && region !== 'us-east-1') al.state = 'INSUFFICIENT_DATA'; else if (al.ns === 'AWS/Billing') { const c = costs(L); al.state = c.mtd > al.threshold ? 'ALARM' : 'OK'; } L.cw.alarms = L.cw.alarms.filter(x => !(x.name === al.name && x.region === region)).concat([al]); return al; };
OPS['cw.alarm.delete'] = (L, a) => { L.cw.alarms = L.cw.alarms.filter(x => x.name !== a.name); };
OPS['billing.prefs'] = (L, a) => { Object.assign(L.billing.prefs, a.prefs || {}); };
OPS['budget.create'] = (L, a) => { if (!a.name) fail('InvalidParameterException', 'Budget name is required'); if (L.billing.budgets.some(b => b.name === a.name)) fail('DuplicateRecordException', `Error creating budget: ${a.name} - the budget already exists.`); if (!(+a.amount > 0) && a.kind !== 'zero') fail('InvalidParameterException', 'Budget amount must be greater than zero'); const b = { name: a.name, kind: a.kind || 'cost', amount: a.kind === 'zero' ? 0.01 : +a.amount, period: a.period || 'MONTHLY', alerts: (a.alerts || []).map(x => ({ pct: +x.pct, type: x.type || 'ACTUAL', emails: arr(x.emails) })), created: now(L) }; L.billing.budgets.push(b); return b; };
OPS['budget.delete'] = (L, a) => { L.billing.budgets = L.billing.budgets.filter(b => b.name !== a.name); };
X.OPS = OPS;

function act(L, op, a = {}) {
  const f = OPS[op]; if (!f) throw new Error('Opération inconnue : ' + op);
  authorize(L, op, a);
  const rec = { op, a: clone(a), t: L._replay ? L._replay : L._setup ? L._clock : Date.now(), who: clone(L.who) };
  const save = L._clock; L._clock = rec.t;
  try { const r = f(L, a); if (!L._replaying && !L._setup) L.ops.push(rec); L.rev = (L.rev || 0) + 1; return r; }
  finally { L._clock = save; }
}
X.act = act;

// ===================================================================== laboratoire
function createLab(spec = {}, opts = {}) {
  const L = { spec, ops: [], seq: 1, t0: opts.t0 || Date.now(), ui: { route: (spec.console && spec.console.start) || 'home' }, rev: 0, R: {} };
  const save = L._clock; L._clock = L.t0 - 5 * MIN;
  buildBase(L);
  L._setup = true;
  if (spec.base) for (const b of [].concat(spec.base)) (X.BASES[b] || (() => {}))(L);
  if (typeof spec.setup === 'function') spec.setup(L, X);
  L._setup = false; L._clock = save; L.seq = Math.max(L.seq, 1000);
  return L;
}
X.createLab = createLab;
X.snapshot = L => JSON.stringify({ v: 1, t0: L.t0, ops: L.ops, route: L.ui && L.ui.route, region: L.region, sh: L.shell ? { files: Object.fromEntries(Object.entries(L.shell.files).filter(([k, f]) => f.user)), env: L.shell.env, history: L.shell.history.slice(-200) } : null });
X.restore = (spec, json) => {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return createLab(spec); }
  if (!d || d.v !== 1) return createLab(spec);
  const L = createLab(spec, { t0: d.t0 });
  L._replaying = true;
  for (const r of d.ops || []) { try { L._replay = r.t; if (r.who) L.who = clone(r.who); act(L, r.op, r.a); L.ops.push(r); } catch (e) { /* opération devenue invalide : ignorée */ } }
  L._replaying = false; delete L._replay;
  if (d.route) L.ui.route = d.route;
  if (d.region) L.region = d.region;
  if (d.sh && L.shell) { Object.assign(L.shell.files, d.sh.files || {}); L.shell.env = d.sh.env || {}; L.shell.history = d.sh.history || []; }
  return L;
};

// ===================================================================== bases réutilisées par les missions (« la mission N suppose les précédentes réussies »)
X.BASES = {
  // mission 1 réussie : racine sécurisée, groupe Admins, Quentin connecté en utilisateur IAM
  secured: (L) => {
    L.acct.root.mfa.push({ name: 'root-cle-yubikey', type: 'passkey', created: L.t0 - 20 * D, serial: `arn:aws:iam::${ACCT}:mfa/root-cle-yubikey` });
    L.acct.root.keys = [];
    OPS['iam.group.create'](L, { name: 'Admins', policies: [X.managedArn('AdministratorAccess')] });
    const u = mkUser(L, { name: 'quentin.lemaire', console: true, groups: ['Admins'], created: L.t0 - 20 * D, tags: { Service: 'Infrastructure' } });
    u.mfa.push({ name: 'quentin-passkey', type: 'passkey', created: L.t0 - 20 * D, serial: `arn:aws:iam::${ACCT}:mfa/quentin-passkey` });
    L.who = { type: 'user', name: 'quentin.lemaire' };
  },
  // mission 2 réussie : VPC d'Aurora
  vpc: (L) => { OPS['ec2.vpc.wizard'](L, { name: 'aurora', cidr: '10.20.0.0/16', azs: 2, pub: 2, priv: 2, nat: 'none' }); },
  // mission 3 réussie : serveur web dans le sous-réseau public, 443 seulement
  web: (L) => {
    const sn = Q.subnet(L, 'aurora-subnet-public1-eu-west-3a'); const v = Q.vpc(L, 'aurora-vpc');
    const sg = OPS['ec2.sg.create'](L, { name: 'aurora-web-sg', desc: 'Frontal web Aurora : HTTPS depuis Internet', vpc: v.id, in: [{ proto: 'tcp', from: 443, to: 443, src: '0.0.0.0/0', desc: 'HTTPS public' }] });
    OPS['ec2.run'](L, { name: 'aurora-web', ami: 'ami-07c2a9e4b1f6d3058', type: 't3.micro', subnet: sn.id, sgs: [sg.id], key: 'aurora-admin-2024', publicIp: true });
  },
};

// ===================================================================== API des objectifs
X.api = {
  q: Q, evaluate, reach, reachable: X.reachable, objectPublic: X.objectPublic, costs,
  can: (L, who, action, res) => evaluate(L, who, action, res).decision === 'allow',
  event: (L, name, pred) => L.events.some(e => e.name === name && (!pred || pred(e))),
  vpcByCidr: (L, c) => L.ec2.vpcs.find(v => v.cidr === c) || null,
  publicSubnets: (L, vpcId) => L.ec2.subnets.filter(s => s.vpc === vpcId && Q.isPublicSubnet(L, s.id)),
  privateSubnets: (L, vpcId) => L.ec2.subnets.filter(s => s.vpc === vpcId && !Q.isPublicSubnet(L, s.id)),
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
