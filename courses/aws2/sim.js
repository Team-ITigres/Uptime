/* Uptime · AWS 2 : l'architecture — modèle d'état de l'organisation AWS d'Aurora (sans DOM).
   Plusieurs comptes (gestion, prod, log-archive, audit, bac à sable), AWS Organizations et SCP, IAM Identity Center,
   CloudTrail d'organisation, KMS, GuardDuty délégué, ALB / Auto Scaling multi-AZ, RDS Multi-AZ, Route 53 en bascule.
   Toutes les opérations passent par X.call(L, qui, service, opération, paramètres, région) : contrôle IAM + SCP réel,
   réponses au format de l'API, erreurs au format AWS. L'état est sérialisable en JSON (snapshot / restore). */
(function (G) {
'use strict';
const X = G.AWS2 = {};

// ===================================================================== utilitaires
const clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const hex = (seed, n) => { let h = hash(seed), s = ''; while (s.length < n) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; h ^= h >>> 16; s += (h >>> 0).toString(16).padStart(8, '0'); } return s.slice(0, n); };
const b36 = (seed, n) => { let s = ''; let k = 0; while (s.length < n) { s += parseInt(hex(seed + ':' + k++, 8), 16).toString(36); } return s.slice(0, n); };
const digits = (seed, n) => { let s = ''; let k = 0; while (s.length < n) s += String(parseInt(hex(seed + '#' + k++, 8), 16)); return s.slice(0, n); };
const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
const ip2n = ip => String(ip).split('.').reduce((a, b) => a * 256 + (+b), 0);
const n2ip = n => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');
const cidr = c => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(String(c || '').trim()); if (!m || m.slice(1, 5).some(x => +x > 255) || +m[5] > 32) return null; const bits = +m[5], size = 2 ** (32 - bits), n = ip2n(m.slice(1, 5).join('.')); return { base: n - (n % size), bits, size, str: n2ip(n - (n % size)) + '/' + bits }; };
const inCidr = (c, ip) => { const k = cidr(c); if (!k) return false; const n = ip2n(ip); return n >= k.base && n < k.base + k.size; };
const reEsc = s => String(s).replace(/[.+^${}()|[\]\\]/g, '\\$&');
const wild = (pat, s, ci) => new RegExp('^' + reEsc(pat).replace(/\*/g, '.*').replace(/\?/g, '.') + '$', ci ? 'i' : '').test(String(s));
const D = 86400000, H = 3600000, MIN = 60000;
X.util = { clone, hash, hex, b36, digits, arr, ip2n, n2ip, cidr, inCidr, wild, D, H, MIN };

// ===================================================================== constantes du monde d'Aurora
const T0 = Date.UTC(2026, 11, 14, 8, 30, 0);           // lundi 14 décembre 2026, 9 h 30 à Paris
const MGMT = '731296548820', PROD = '418275930162';
const acctId = name => '2' + digits('acct:' + name, 11);
const LOGS = acctId('aurora-log-archive'), AUDIT = acctId('aurora-audit'), SANDBOX = acctId('aurora-sandbox');
const ORG_ID = 'o-' + b36('org:aurora', 10);
const ROOT_ID = 'r-' + b36('root:aurora', 4);
const REGION = 'eu-west-3';
const AZS = [['eu-west-3a', 'euw3-az1'], ['eu-west-3b', 'euw3-az2'], ['eu-west-3c', 'euw3-az3']];
const REGIONS = [['us-east-1', 'USA Est (Virginie du Nord)'], ['us-east-2', 'USA Est (Ohio)'], ['us-west-2', 'USA Ouest (Oregon)'], ['eu-west-1', 'Europe (Irlande)'], ['eu-west-2', 'Europe (Londres)'], ['eu-west-3', 'Europe (Paris)'], ['eu-central-1', 'Europe (Francfort)'], ['eu-north-1', 'Europe (Stockholm)'], ['ap-northeast-1', 'Asie-Pacifique (Tokyo)']];
const GLOBAL_SVC = ['iam', 'organizations', 'route53', 'cloudfront', 'support', 'budgets', 'ce', 'account', 'health'];
const IC_STORE = 'd-' + hex('ic:aurora', 10);
const IC_START = 'https://' + IC_STORE + '.awsapps.com/start';
const IC_ARN = 'arn:aws:sso:::instance/ssoins-' + hex('ssoins:aurora', 16);
const ALB_ZONE = 'Z3Q77PNBQS71R4';           // zone hébergée des Application Load Balancer, eu-west-3
const S3W_ZONE = 'Z1BKCTXD74EZPE';           // zone hébergée des sites web S3, eu-west-1
const S3W_EP = 's3-website-eu-west-1.amazonaws.com';
const LEGACY_IP = '15.236.' + (hash('ip:web') % 200 + 20) + '.' + (hash('ip:web2') % 200 + 20);
Object.assign(X, { T0, MGMT, PROD, LOGS, AUDIT, SANDBOX, ORG_ID, ROOT_ID, REGION, AZS, REGIONS, GLOBAL_SVC, IC_START, IC_STORE, IC_ARN, ALB_ZONE, S3W_ZONE, S3W_EP, LEGACY_IP, acctId, DOMAIN: 'aurora-sport.fr' });
X.regionName = r => (REGIONS.find(x => x[0] === r) || [r, r])[1];
X.ACCT_NAMES = { [MGMT]: 'aurora-gestion', [PROD]: 'aurora-prod', [LOGS]: 'aurora-log-archive', [AUDIT]: 'aurora-audit', [SANDBOX]: 'aurora-sandbox' };

class AwsError extends Error { constructor(code, msg, http) { super(msg); this.code = code; this.http = http || 400; } }
X.AwsError = AwsError;
const fail = (code, msg, http) => { throw new AwsError(code, msg, http); };
const now = L => L.clock;
X.now = now;
const iso = t => new Date(t).toISOString().replace(/Z$/, '000+00:00');
const isoZ = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, '+00:00');
X.iso = iso; X.isoZ = isoZ;

// ===================================================================== stratégies gérées (extraits fidèles ; les vraies listes d'actions sont bien plus longues)
const P = (Statement) => ({ Version: '2012-10-17', Statement });
const RO_SVC = ['acm', 'autoscaling', 'cloudtrail', 'ec2', 'elasticloadbalancing', 'guardduty', 'iam', 'identitystore', 'kms', 'organizations', 'rds', 'route53', 's3', 'sso', 'sts'];
X.MANAGED = {
  AdministratorAccess: { arn: 'arn:aws:iam::aws:policy/AdministratorAccess', desc: 'Provides full access to AWS services and resources.', doc: P([{ Effect: 'Allow', Action: '*', Resource: '*' }]) },
  PowerUserAccess: { arn: 'arn:aws:iam::aws:policy/PowerUserAccess', desc: 'Provides full access to AWS services and resources, but does not allow management of Users and groups.', doc: P([{ Effect: 'Allow', NotAction: ['iam:*', 'organizations:*', 'account:*'], Resource: '*' }, { Effect: 'Allow', Action: ['iam:CreateServiceLinkedRole', 'iam:DeleteServiceLinkedRole', 'iam:ListRoles', 'organizations:DescribeOrganization', 'account:ListRegions'], Resource: '*' }]) },
  ReadOnlyAccess: { arn: 'arn:aws:iam::aws:policy/ReadOnlyAccess', desc: 'Provides read-only access to AWS services and resources.', doc: P([{ Effect: 'Allow', Action: [].concat(...RO_SVC.map(s => [s + ':Describe*', s + ':Get*', s + ':List*'])).concat(['cloudtrail:LookupEvents']), Resource: '*' }]) },
  ViewOnlyAccess: { arn: 'arn:aws:iam::aws:policy/job-function/ViewOnlyAccess', desc: 'This policy grants permissions to view resources and basic metadata across all AWS services.', doc: P([{ Effect: 'Allow', Action: [].concat(...RO_SVC.filter(s => s !== 's3' && s !== 'kms').map(s => [s + ':Describe*', s + ':List*'])).concat(['s3:ListAllMyBuckets', 's3:GetBucketLocation', 's3:ListBucket', 'kms:ListAliases', 'kms:ListKeys', 'kms:DescribeKey', 'cloudtrail:LookupEvents', 'route53:GetHealthCheckStatus']), Resource: '*' }]) },
  SecurityAudit: { arn: 'arn:aws:iam::aws:policy/SecurityAudit', desc: 'The security audit template grants access to read security configuration metadata.', doc: P([{ Effect: 'Allow', Action: [].concat(...RO_SVC.map(s => [s + ':Describe*', s + ':List*'])).concat(['s3:GetBucketPolicy', 's3:GetBucketVersioning', 's3:GetBucketPublicAccessBlock', 'kms:GetKeyPolicy', 'kms:GetKeyRotationStatus', 'cloudtrail:GetTrailStatus', 'cloudtrail:GetEventSelectors', 'guardduty:Get*', 'iam:Get*']), Resource: '*' }]) },
};
X.managedByArn = arn => Object.values(X.MANAGED).find(m => m.arn === arn) || null;
X.managedName = arn => { const m = Object.entries(X.MANAGED).find(([, v]) => v.arn === arn); return m ? m[0] : String(arn).split('/').pop(); };
const FULL_ACCESS = { id: 'p-FullAWSAccess', name: 'FullAWSAccess', desc: 'Allows access to every operation', aws: true, type: 'SERVICE_CONTROL_POLICY', doc: JSON.stringify(P({ Effect: 'Allow', Action: '*', Resource: '*' }), null, 4) };
X.policyArn = (p) => p.aws ? `arn:aws:organizations::aws:policy/service_control_policy/${p.id}` : `arn:aws:organizations::${MGMT}:policy/${ORG_ID}/service_control_policy/${p.id}`;

// ===================================================================== langage de stratégie : validation et évaluation
const COND_OPS = ['StringEquals', 'StringNotEquals', 'StringEqualsIgnoreCase', 'StringNotEqualsIgnoreCase', 'StringLike', 'StringNotLike', 'ArnEquals', 'ArnNotEquals', 'ArnLike', 'ArnNotLike', 'Bool', 'Null', 'NumericEquals', 'NumericLessThan', 'NumericLessThanEquals', 'NumericGreaterThan', 'NumericGreaterThanEquals', 'IpAddress', 'NotIpAddress', 'DateLessThan', 'DateGreaterThan'];
// kind : 'scp' | 'identity' | 'resource'
function policyErrors(text, kind) {
  let d; try { d = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return ['This policy contains invalid Json']; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['This policy contains invalid Json'];
  const errs = [];
  if (d.Version && !['2012-10-17', '2008-10-17'].includes(d.Version)) errs.push(`The policy contains an invalid version: ${d.Version}`);
  if (!d.Statement) return errs.concat(['Missing required field Statement']);
  for (const s of arr(d.Statement)) {
    if (!s || typeof s !== 'object') { errs.push('Syntax errors in policy.'); continue; }
    if (!['Allow', 'Deny'].includes(s.Effect)) errs.push(`Invalid effect: ${s.Effect == null ? 'null' : s.Effect}`);
    if (!s.Action && !s.NotAction) errs.push('Policy statement must contain actions.');
    if (s.Action && s.NotAction) errs.push('Statement cannot contain both Action and NotAction.');
    for (const a of arr(s.Action || s.NotAction)) if (a !== '*' && !/^[a-z0-9-]+:[A-Za-z0-9*?]+$/.test(a)) errs.push(`Actions/Conditions must be prefaced by a vendor, e.g., iam, sdb, ec2, etc. (invalid action: ${a})`);
    if (kind === 'scp' && (s.Principal || s.NotPrincipal)) errs.push('Principal is not supported in service control policies.');
    if (kind === 'identity' && (s.Principal || s.NotPrincipal)) errs.push('Policy document should not specify a principal.');
    if (kind === 'resource' && !s.Principal && !s.NotPrincipal) errs.push('Missing required field Principal');
    if (s.Condition) for (const op of Object.keys(s.Condition)) { const base = op.replace(/IfExists$/, '').replace(/^For(Any|All)Value:/, ''); if (!COND_OPS.includes(base)) errs.push(`Invalid Condition type : ${op}.`); }
  }
  return errs;
}
X.policyErrors = policyErrors;
const parseDoc = d => { if (d == null) return null; if (typeof d === 'object') return d; try { return JSON.parse(d); } catch (e) { return null; } };
X.parseDoc = parseDoc;
function ctxVal(ctx, k) { const key = Object.keys(ctx || {}).find(x => x.toLowerCase() === String(k).toLowerCase()); return key == null ? undefined : ctx[key]; }
function condOk(cond, ctx) {
  for (const [rawOp, kv] of Object.entries(cond || {})) {
    let op = rawOp; const ifx = /IfExists$/.test(op); if (ifx) op = op.slice(0, -8);
    const forAll = /^ForAllValues:/.test(op), forAny = /^ForAnyValue:/.test(op); op = op.replace(/^For(Any|All)Value:/, '');
    for (const [k, vals] of Object.entries(kv || {})) {
      const v = ctxVal(ctx, k); const V = arr(vals).map(String);
      if (op === 'Null') { const isNull = v === undefined; if (String(V[0]) === 'true' ? !isNull : isNull) return false; continue; }
      if (v === undefined) { if (ifx || forAll || /Not/.test(op)) continue; return false; }
      const vs = arr(v).map(String);
      const eq = (x, y, ci) => ci ? x.toLowerCase() === y.toLowerCase() : x === y;
      const one = (x) => {
        switch (op) {
          case 'StringEquals': case 'ArnEquals': return V.some(y => eq(x, y));
          case 'StringEqualsIgnoreCase': return V.some(y => eq(x, y, true));
          case 'StringNotEquals': case 'ArnNotEquals': return !V.some(y => eq(x, y));
          case 'StringNotEqualsIgnoreCase': return !V.some(y => eq(x, y, true));
          case 'StringLike': case 'ArnLike': return V.some(p => wild(p, x));
          case 'StringNotLike': case 'ArnNotLike': return !V.some(p => wild(p, x));
          case 'Bool': return V.some(y => eq(x, y, true));
          case 'NumericEquals': return V.some(y => +x === +y);
          case 'NumericLessThan': return V.some(y => +x < +y);
          case 'NumericLessThanEquals': return V.some(y => +x <= +y);
          case 'NumericGreaterThan': return V.some(y => +x > +y);
          case 'NumericGreaterThanEquals': return V.some(y => +x >= +y);
          case 'IpAddress': return V.some(c => inCidr(c, x));
          case 'NotIpAddress': return !V.some(c => inCidr(c, x));
          default: return false;
        }
      };
      const ok = forAll ? vs.every(one) : /Not/.test(op) && !forAny ? vs.every(one) : vs.some(one);
      if (!ok) return false;
    }
  }
  return true;
}
function principalMatch(pr, who) {
  if (pr === '*') return true;
  if (!pr || typeof pr !== 'object') return false;
  if (pr.Service && who.service) return arr(pr.Service).includes(who.service);
  if (pr.AWS && !who.service) return arr(pr.AWS).some(a => a === '*' || a === who.acct || a === `arn:aws:iam::${who.acct}:root` || a === who.arn || a === who.roleArn);
  return false;
}
function stmtMatch(s, action, resource, ctx, who) {
  const acts = arr(s.Action || s.NotAction); const am = acts.some(a => wild(a, action, true));
  if (s.Action ? !am : am) return false;
  if (s.Resource || s.NotResource) { const rs = arr(s.Resource || s.NotResource); const rm = rs.some(r => r === '*' || wild(r, resource || '*')); if (s.Resource ? !rm : rm) return false; }
  if (who && (s.Principal || s.NotPrincipal)) { const pm = principalMatch(s.Principal || s.NotPrincipal, who); if (s.Principal ? !pm : pm) return false; }
  if (s.Condition && !condOk(s.Condition, ctx)) return false;
  return true;
}
// Évalue une liste de documents : 'explicitDeny' | 'allow' | 'implicitDeny'
function evalDocs(docs, action, resource, ctx, who) {
  let allow = false, deny = null;
  for (const d0 of docs) { const d = parseDoc(d0); if (!d) continue; for (const s of arr(d.Statement)) { if (!s) continue; if (stmtMatch(s, action, resource, ctx, who)) { if (s.Effect === 'Deny') deny = deny || s.Sid || 'Deny'; else if (s.Effect === 'Allow') allow = true; } } }
  return deny ? { d: 'explicitDeny', sid: deny } : allow ? { d: 'allow' } : { d: 'implicitDeny' };
}
X.evalDocs = evalDocs; X.condOk = condOk;

// ===================================================================== monde de départ
const mkAcct = (L, id, name, email, joined) => {
  const a = { id, name, email, created: joined || T0 - 400 * D,
    iam: { users: [], roles: [] },
    s3: [], kms: [], trails: [], acm: [],
    ec2: { vpcs: [], subnets: [], sgs: [], instances: [], lts: [], igws: [], nats: [] },
    elb: { lbs: [], tgs: [], listeners: [] }, asg: { groups: [], policies: [] },
    rds: { dbs: [], sngs: [], events: [] }, r53: { zones: [], hcs: [], changes: [] },
    gd: { detector: null, findings: [] }, config: { recorder: false }, ct: [] };
  L.accts[id] = a; return a;
};
X.mkAcct = mkAcct;
const akid = seed => 'AKIA' + b36('ak:' + seed, 16).toUpperCase();
const mkUser = (A, o) => { const u = { name: o.name, id: 'AIDA' + b36('uid:' + A.id + o.name, 17).toUpperCase(), created: o.created || T0 - 200 * D, policies: o.policies || [], keys: (o.keys || []).map((k, i) => ({ id: k.id || akid(A.id + o.name + i), status: k.status || 'Active', created: k.created || T0 - 30 * D, lastUsed: k.lastUsed || T0 - 2 * H, svc: k.svc || 'organizations' })), console: !!o.console, mfa: !!o.mfa, tags: o.tags || {} }; A.iam.users.push(u); return u; };
const mkRole = (A, o) => { const r = { name: o.name, id: 'AROA' + b36('rid:' + A.id + o.name, 17).toUpperCase(), path: o.path || '/', created: o.created || T0, trust: o.trust, policies: o.policies || [], inline: o.inline || null, desc: o.desc || '', sso: o.sso || null }; A.iam.roles.push(r); return r; };
X.mkUser = mkUser; X.mkRole = mkRole; X.akid = akid;
const trustAcct = acct => JSON.stringify(P([{ Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${acct}:root` }, Action: 'sts:AssumeRole' }]));
X.orgAccessRole = (A, t) => mkRole(A, { name: 'OrganizationAccountAccessRole', trust: trustAcct(MGMT), policies: [X.MANAGED.AdministratorAccess.arn], created: t || T0 });
const defaultKeyPolicy = acct => JSON.stringify({ Version: '2012-10-17', Id: 'key-default-1', Statement: [{ Sid: 'Enable IAM User Permissions', Effect: 'Allow', Principal: { AWS: `arn:aws:iam::${acct}:root` }, Action: 'kms:*', Resource: '*' }] }, null, 4);
X.defaultKeyPolicy = defaultKeyPolicy;

function buildProdNetwork(L, A) {
  const id = (p, s, n = 17) => p + '-0' + hex(A.id + ':' + s, n - 1);
  const vpc = { id: id('vpc', 'vpc'), cidr: '10.20.0.0/16', name: 'aurora-vpc', region: REGION, tags: { Name: 'aurora-vpc', Environnement: 'prod' } };
  A.ec2.vpcs.push(vpc);
  const tiers = [['public', 0, true], ['app', 10, false], ['data', 20, false]];
  for (const [tier, b, pub] of tiers) AZS.forEach(([az], i) => {
    const nm = `aurora-${tier}-${az.slice(-1)}`;
    A.ec2.subnets.push({ id: id('subnet', nm), name: nm, cidr: `10.20.${b + i}.0/24`, az, vpc: vpc.id, tier, mapPublic: pub, tags: { Name: nm, Tier: tier } });
  });
  A.ec2.igws.push({ id: id('igw', 'igw'), vpc: vpc.id, tags: { Name: 'aurora-igw' } });
  AZS.forEach(([az]) => { const sn = A.ec2.subnets.find(s => s.tier === 'public' && s.az === az); A.ec2.nats.push({ id: 'nat-0' + hex(A.id + 'nat' + az, 16), subnet: sn.id, az, vpc: vpc.id, state: 'available', name: 'aurora-nat-' + az.slice(-1) }); });
  const sg = (name, desc, inn) => { const g = { id: id('sg', name), name, desc, vpc: vpc.id, in: inn, out: [{ proto: '-1', from: null, to: null, src: '0.0.0.0/0' }], tags: { Name: name } }; A.ec2.sgs.push(g); return g; };
  sg('default', 'default VPC security group', []);
  sg('aurora-web-sg', 'Frontal web historique : HTTPS depuis Internet', [{ proto: 'tcp', from: 443, to: 443, src: '0.0.0.0/0', desc: 'HTTPS public' }]);
  sg('aurora-alb-sg', 'ALB public : HTTP et HTTPS depuis Internet', [{ proto: 'tcp', from: 443, to: 443, src: '0.0.0.0/0', desc: 'HTTPS public' }, { proto: 'tcp', from: 80, to: 80, src: '0.0.0.0/0', desc: 'HTTP (redirection)' }]);
  const app = sg('aurora-app-sg', 'Serveurs applicatifs web (brouillon Ondalis)', [{ proto: 'tcp', from: 8080, to: 8080, src: '0.0.0.0/0', desc: 'test Ondalis' }]);
  sg('aurora-db-sg', 'Base boutique : PostgreSQL depuis les serveurs applicatifs', [{ proto: 'tcp', from: 5432, to: 5432, src: app.id, desc: 'PostgreSQL depuis aurora-app-sg' }]);
  const pubA = A.ec2.subnets.find(s => s.name === 'aurora-public-a');
  A.ec2.instances.push({ id: 'i-0' + hex(A.id + 'legacy-web', 16), name: 'aurora-web', type: 't3.micro', az: 'eu-west-3a', subnet: pubA.id, vpc: vpc.id, sgs: [A.ec2.sgs.find(s => s.name === 'aurora-web-sg').id], state: 'running', region: REGION, launched: T0 - 120 * D, ami: 'ami-07c2a9e4b1f6d3058', privIp: '10.20.0.37', pubIp: LEGACY_IP, imds: 'required', tags: { Name: 'aurora-web', Role: 'web-historique' } });
  A.acm.push({ arn: `arn:aws:acm:eu-west-3:${A.id}:certificate/${hex('cert-www', 8)}-${hex('c2', 4)}-${hex('c3', 4)}-${hex('c4', 4)}-${hex('c5', 12)}`, domain: 'www.aurora-sport.fr', sans: ['www.aurora-sport.fr', 'aurora-sport.fr'], status: 'ISSUED', region: REGION, type: 'AMAZON_ISSUED', notAfter: T0 + 300 * D });
  A.rds.sngs.push({ name: 'aurora-data', desc: 'Sous-réseaux data des trois zones', vpc: vpc.id, subnets: A.ec2.subnets.filter(s => s.tier === 'data').map(s => s.id) });
  A.rds.dbs.push({ id: 'aurora-boutique-db', engine: 'postgres', version: '17.6', cls: 'db.m7g.large', multiAZ: false, az: 'eu-west-3a', az2: null, public: true, retention: 1, delProt: false, encrypted: true, kms: `arn:aws:kms:eu-west-3:${A.id}:key/${hex('rdskey', 8)}-${hex('r2', 4)}-${hex('r3', 4)}-${hex('r4', 4)}-${hex('r5', 12)}`, sng: 'aurora-data', sgs: [A.ec2.sgs.find(s => s.name === 'aurora-db-sg').id], status: 'available', storage: 100, stype: 'gp3', master: 'aurora_admin', created: T0 - 90 * D, pending: {}, failovers: 0, region: REGION, dbname: 'boutique', window: 'sun:02:00-sun:03:00' });
  A.rds.events.push({ t: T0 - 90 * D, msg: 'DB instance created', cat: ['creation'] });
  const zone = { id: 'Z0' + b36('zone:aurora', 19).toUpperCase(), name: 'aurora-sport.fr.', comment: 'Zone publique Aurora', records: [
    { Name: 'aurora-sport.fr.', Type: 'NS', TTL: 172800, ResourceRecords: ['ns-1291.awsdns-33.org.', 'ns-1801.awsdns-33.co.uk.', 'ns-312.awsdns-39.com.', 'ns-898.awsdns-48.net.'].map(Value => ({ Value })) },
    { Name: 'aurora-sport.fr.', Type: 'SOA', TTL: 900, ResourceRecords: [{ Value: 'ns-1291.awsdns-33.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400' }] },
    { Name: 'aurora-sport.fr.', Type: 'MX', TTL: 3600, ResourceRecords: [{ Value: '0 aurorasport-fr0i.mail.protection.outlook.com.' }] },
    { Name: 'aurora-sport.fr.', Type: 'TXT', TTL: 3600, ResourceRecords: [{ Value: '"v=spf1 include:spf.protection.outlook.com -all"' }] },
    { Name: 'www.aurora-sport.fr.', Type: 'A', TTL: 60, ResourceRecords: [{ Value: LEGACY_IP }] },
    { Name: 'billetterie.aurora-sport.fr.', Type: 'CNAME', TTL: 300, ResourceRecords: [{ Value: 'aurora.ticketing-partner.example.' }] },
  ] };
  A.r53.zones.push(zone);
  A.s3.push({ name: 'www.aurora-sport.fr', region: 'eu-west-1', created: T0 - 20 * D, versioning: '', pab: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: false, RestrictPublicBuckets: false }, policy: JSON.stringify(P([{ Sid: 'LecturePublique', Effect: 'Allow', Principal: '*', Action: 's3:GetObject', Resource: 'arn:aws:s3:::www.aurora-sport.fr/*' }])), website: { index: 'index.html', error: 'maintenance.html' }, objects: [['index.html', 2380], ['maintenance.html', 2380]] });
  A.s3.push({ name: `aurora-sauvegardes-${A.id}`, region: REGION, created: T0 - 100 * D, versioning: 'Enabled', pab: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true }, policy: null, website: null, objects: [['ad/sauvegarde-ad-2026-12-13.tar.gz', 51380224]] });
  A.config.recorder = true;
}

function buildBase(L) {
  L.accts = {};
  const M = mkAcct(L, MGMT, 'aurora-gestion', 'aws-gestion@aurora-sport.fr', T0 - 14 * D);
  mkUser(M, { name: 'quentin.lemaire', console: true, mfa: true, created: T0 - 13 * D, policies: [X.MANAGED.AdministratorAccess.arn], keys: [{ created: T0 - 13 * D, lastUsed: T0 - 3 * D }], tags: { Service: 'Infrastructure' } });
  const Pr = mkAcct(L, PROD, 'aurora-prod', 'aws-root@aurora-sport.fr', T0 - 1500 * D);
  mkUser(Pr, { name: 'quentin.lemaire', console: true, mfa: true, created: T0 - 400 * D, policies: [X.MANAGED.AdministratorAccess.arn], keys: [{ created: T0 - 60 * D }], tags: { Service: 'Infrastructure' } });
  mkUser(Pr, { name: 'ondalis-deploy', console: false, created: T0 - 250 * D, policies: [X.MANAGED.PowerUserAccess.arn], keys: [{ created: T0 - 250 * D, lastUsed: T0 - 1 * D, svc: 'ec2' }], tags: { Prestataire: 'Ondalis' } });
  mkUser(Pr, { name: 'marion.lefebvre', console: true, mfa: true, created: T0 - 200 * D, policies: [], tags: { Service: 'Contrôle interne' } });
  buildProdNetwork(L, Pr);
  L.org = null;
  L.sso = { instance: null, users: [], groups: [], psets: [], assigns: [], logged: false };
  L.gdOrg = { autoEnable: 'NONE', s3: false };
}

// Annuaire Entra ID (fédéré par SAML et SCIM quand la mission 3 le configure)
X.ENTRA = {
  tenant: 'aurorasport.onmicrosoft.com', tenantId: '6f1c2a7e-3b9d-4e55-9a10-c7d2f4b8e913',
  users: [['quentin.lemaire', 'Quentin Lemaire', 'Infrastructure'], ['sofiane.benali', 'Sofiane Benali', 'Infrastructure'], ['lea.martin', 'Léa Martin', 'Service Desk'], ['hugo.roux', 'Hugo Roux', 'Service Desk'], ['karim.haddad', 'Karim Haddad', 'DSI'], ['marion.lefebvre', 'Marion Lefebvre', 'Contrôle interne']],
  groups: [['GG-AWS-Admins', 'Administrateurs AWS (équipe infra)', ['quentin.lemaire', 'sofiane.benali']], ['GG-AWS-Lecture', 'Consultation AWS (Service Desk)', ['lea.martin', 'hugo.roux']], ['GG-AWS-Audit', 'Audit et sécurité', ['marion.lefebvre', 'karim.haddad']]],
};

// ===================================================================== requêtes
const Q = X.q = {
  acct: (L, id) => L.accts[id] || null,
  acctByName: (L, n) => Object.values(L.accts).find(a => a.name === n) || null,
  inOrg: (L, id) => !!(L.org && L.org.accounts[id]),
  ou: (L, id) => L.org ? L.org.ous.find(o => o.id === id) || null : null,
  ouByName: (L, n, parent) => L.org ? L.org.ous.find(o => o.name === n && (parent == null || o.parent === parent)) || null : null,
  parentOf: (L, id) => { if (!L.org) return null; if (L.org.accounts[id]) return L.org.accounts[id].parent; const o = Q.ou(L, id); return o ? o.parent : null; },
  path: (L, id) => { const p = []; let cur = id; let guard = 0; while (cur && guard++ < 10) { p.unshift(cur); if (cur === L.org.root.id) break; cur = Q.parentOf(L, cur); } return p; },
  policy: (L, id) => L.org ? L.org.policies.find(p => p.id === id) || null : null,
  policyByName: (L, n) => L.org ? L.org.policies.find(p => p.name === n) || null : null,
  attached: (L, target) => L.org ? L.org.policies.filter(p => (L.org.attach[p.id] || []).includes(target)) : [],
  targets: (L, pid) => L.org ? (L.org.attach[pid] || []) : [],
  scpOn: L => !!(L.org && L.org.root.types.SERVICE_CONTROL_POLICY),
  user: (A, n) => A ? A.iam.users.find(u => u.name === n) || null : null,
  role: (A, n) => A ? A.iam.roles.find(r => r.name === n) || null : null,
  bucket: (L, n) => { for (const A of Object.values(L.accts)) { const b = A.s3.find(x => x.name === n); if (b) return { A, b }; } return null; },
  key: (L, A, ref, region) => { if (!A || !ref) return null; ref = String(ref); let m = /^arn:aws:kms:([^:]+):(\d{12}):(key|alias)\/(.+)$/.exec(ref); let acct = A; if (m) { acct = L.accts[m[2]]; if (!acct) return null; ref = (m[3] === 'alias' ? 'alias/' : '') + m[4]; } if (/^alias\//.test(ref)) return acct.kms.find(k => k.aliases.includes(ref) && (!region || k.region === region)) || null; return acct.kms.find(k => k.id === ref) || null; },
  trail: (L, A, ref) => { if (!A) return null; const all = Q.visibleTrails(L, A); return all.find(t => t.name === ref || t.arn === ref) || null; },
  visibleTrails: (L, A) => { const own = A.trails.slice(); if (L.org && L.org.accounts[A.id] && A.id !== L.org.mgmt) for (const t of L.accts[L.org.mgmt].trails) if (t.org) own.push(t); return own; },
  orgTrail: L => L.org ? (L.accts[L.org.mgmt].trails.find(t => t.org) || null) : null,
  sg: (A, id) => A.ec2.sgs.find(s => s.id === id) || null,
  sgByName: (A, n) => A.ec2.sgs.find(s => s.name === n) || null,
  subnet: (A, id) => A.ec2.subnets.find(s => s.id === id) || null,
  subnetByName: (A, n) => A.ec2.subnets.find(s => s.name === n) || null,
  vpc: (A, id) => A.ec2.vpcs.find(v => v.id === id) || null,
  inst: (A, id) => A.ec2.instances.find(i => i.id === id) || null,
  lt: (A, ref) => A.ec2.lts.find(t => t.id === ref || t.name === ref) || null,
  tg: (A, ref) => A.elb.tgs.find(t => t.arn === ref || t.name === ref) || null,
  lb: (A, ref) => A.elb.lbs.find(l => l.arn === ref || l.name === ref) || null,
  asg: (A, n) => A.asg.groups.find(g => g.name === n) || null,
  db: (A, n) => A.rds.dbs.find(d => d.id === n) || null,
  zone: (A, ref) => A.r53.zones.find(z => z.id === String(ref).replace(/^\/hostedzone\//, '') || z.name === String(ref).replace(/\.?$/, '.')) || null,
  zoneAny: (L, name) => { for (const A of Object.values(L.accts)) { const z = A.r53.zones.find(x => (name + '.').endsWith('.' + x.name) || name + '.' === x.name); if (z) return { A, z }; } return null; },
  pset: (L, ref) => L.sso.psets.find(p => p.arn === ref || p.name === ref) || null,
  group: (L, ref) => L.sso.groups.find(g => g.id === ref || g.name === ref) || null,
  ssoUser: (L, ref) => L.sso.users.find(u => u.id === ref || u.name === ref || u.upn === ref) || null,
  gdAdmin: L => L.org ? (L.org.delegated.find(d => d.svc === 'guardduty.amazonaws.com') || {}).acct || null : null,
};
Q.lbAzs = (A, lb) => [...new Set(lb.subnets.map(s => (Q.subnet(A, s) || {}).az).filter(Boolean))];
Q.ssoRoleName = (pset, acct) => `AWSReservedSSO_${pset.name}_${hex(pset.arn + ':' + acct, 16)}`;

// ===================================================================== identités et décision d'autorisation (SCP puis stratégies d'identité)
// desc : { k: 'user'|'role'|'sso'|'root', acct, name?, role?, session?, pset?, user? }
function principal(L, desc) {
  const A = L.accts[desc.acct]; if (!A) return { err: ['InvalidClientTokenId', 'The security token included in the request is invalid.'] };
  const docOf = arn => { const m = X.managedByArn(arn); return m ? m.doc : null; };
  if (desc.k === 'root') return { acct: A.id, arn: `arn:aws:iam::${A.id}:root`, userId: A.id, docs: [X.MANAGED.AdministratorAccess.doc], root: true, label: 'racine ' + A.name };
  if (desc.k === 'user') { const u = Q.user(A, desc.name); if (!u) return { err: ['InvalidClientTokenId', 'The security token included in the request is invalid.'] }; return { acct: A.id, arn: `arn:aws:iam::${A.id}:user/${u.name}`, userId: u.id, docs: u.policies.map(docOf).filter(Boolean), label: u.name + ' @ ' + A.name, user: u.name }; }
  if (desc.k === 'role' || desc.k === 'sso') {
    let r;
    if (desc.k === 'sso') { const ps = Q.pset(L, desc.pset); r = ps ? A.iam.roles.find(x => x.sso === ps.arn) : null; if (!r) return { err: ['ForbiddenException', 'No access'] }; }
    else r = Q.role(A, desc.role);
    if (!r) return { err: ['AccessDenied', `User: ${desc.from || 'arn:aws:iam::' + MGMT + ':user/quentin.lemaire'} is not authorized to perform: sts:AssumeRole on resource: arn:aws:iam::${A.id}:role/${desc.role}`] };
    const sess = desc.session || 'botocore-session-' + (1765700000 + (hash(desc.role || '') % 99999));
    const roleArn = `arn:aws:iam::${A.id}:role${r.path === '/' ? '/' : r.path}${r.name}`;
    const docs = r.policies.map(docOf).filter(Boolean); if (r.inline) docs.push(r.inline);
    return { acct: A.id, arn: `arn:aws:sts::${A.id}:assumed-role/${r.name}/${sess}`, roleArn, userId: r.id + ':' + sess, docs, label: (desc.k === 'sso' ? desc.pset : r.name) + ' @ ' + A.name, role: r.name };
  }
  return { err: ['InvalidClientTokenId', 'The security token included in the request is invalid.'] };
}
X.principal = principal;
function scpDecision(L, acct, action, res, ctx) {
  if (!Q.inOrg(L, acct) || acct === L.org.mgmt || !Q.scpOn(L)) return null;
  for (const node of Q.path(L, acct)) {
    const docs = Q.attached(L, node).filter(p => p.type === 'SERVICE_CONTROL_POLICY').map(p => p.doc);
    const r = evalDocs(docs, action, res, ctx);
    if (r.d === 'explicitDeny') return { d: 'explicitDeny', by: 'scp', node, sid: r.sid };
    if (r.d === 'implicitDeny') return { d: 'implicitDeny', by: 'scp', node };
  }
  return null;
}
function evaluate(L, P, action, res, region) {
  if (/^sts:GetCallerIdentity$/i.test(action)) return { d: 'allow' };
  const ctx = { 'aws:RequestedRegion': region || REGION, 'aws:PrincipalArn': P.roleArn || P.arn, 'aws:PrincipalAccount': P.acct };
  if (Q.inOrg(L, P.acct)) ctx['aws:PrincipalOrgID'] = L.org.id;
  const s = scpDecision(L, P.acct, action, res || '*', ctx); if (s) return s;
  if (P.root) return { d: 'allow' };
  const r = evalDocs(P.docs, action, res || '*', ctx);
  return Object.assign({ by: 'identity' }, r);
}
X.evaluate = evaluate;
X.denyText = (P, action, res, r) => `User: ${P.arn} is not authorized to perform: ${action}${res && res !== '*' ? ' on resource: ' + res : ''} ` + (r.d === 'explicitDeny' ? (r.by === 'scp' ? 'with an explicit deny in a service control policy' : 'with an explicit deny in an identity-based policy') : (r.by === 'scp' ? `because no service control policy allows the ${action} action` : `because no identity-based policy allows the ${action} action`));
// test d'objectif : la décision pour un principal décrit
X.can = (L, desc, action, region) => { const P = principal(L, desc); if (P.err) return false; return evaluate(L, P, action, '*', region).d === 'allow'; };
X.decision = (L, desc, action, region) => { const P = principal(L, desc); if (P.err) return { d: 'noPrincipal' }; return evaluate(L, P, action, '*', region); };

// ===================================================================== journal, horloge, asynchrone
const ev = (L, name, data) => { L.ev.push(Object.assign({ name, t: L.clock }, data || {})); if (L.ev.length > 400) L.ev.shift(); };
X.ev = ev;
const ctLog = (L, acct, name, who, extra) => { const A = L.accts[acct]; if (!A) return; A.ct.push(Object.assign({ id: hex('ct' + L.clock + name + A.ct.length, 8) + '-' + hex('c' + A.ct.length, 4) + '-' + hex('d' + name, 4) + '-' + hex('e' + L.clock, 4) + '-' + hex('f' + A.ct.length + name, 12), t: L.clock, name, user: who || 'quentin.lemaire', src: extra && extra.src || 'organizations.amazonaws.com' }, extra || {})); if (A.ct.length > 200) A.ct.shift(); };
X.ctLog = ctLog;
// les événements des services globaux (IAM, Organizations, Route 53…) sont journalisés dans us-east-1
X.ctRegion = e => e.region || (GLOBAL_SVC.includes(String(e.src).split('.')[0]) ? 'us-east-1' : REGION);
function advance(L, ms) {
  L.clock += ms; let moved = false;
  if (L.org) for (const c of L.org.creates) if (c.state === 'IN_PROGRESS' && L.clock - c.t >= 20000) { finishCreate(L, c); moved = true; }
  for (const a of L.sso.assigns) if (a.state === 'IN_PROGRESS' && L.clock - a.t >= 3000) { a.state = 'SUCCEEDED'; moved = true; }
  for (const A of Object.values(L.accts)) for (const t of A.trails) if (t.logging && L.clock - (t.lastDelivery || 0) > 5 * MIN) { const r = trailDelivery(L, t); if (r.ok) { deliverLogs(L, t); moved = true; } }
  return moved;
}
X.advance = advance;

// ===================================================================== AWS Organizations
const acctArn = (L, id) => `arn:aws:organizations::${L.org.mgmt}:account/${L.org.id}/${id}`;
const ouArn = (L, id) => `arn:aws:organizations::${L.org.mgmt}:ou/${L.org.id}/${id}`;
const rootArn = L => `arn:aws:organizations::${L.org.mgmt}:root/${L.org.id}/${L.org.root.id}`;
const needOrg = L => { if (!L.org) fail('AWSOrganizationsNotInUseException', 'Your account is not a member of an organization.'); return L.org; };
const needMgmt = (L, C) => { needOrg(L); if (!Q.inOrg(L, C.A.id)) fail('AWSOrganizationsNotInUseException', 'Your account is not a member of an organization.'); if (C.A.id !== L.org.mgmt) fail('AccessDeniedException', 'You don\'t have permissions to access this resource.'); };
const orgView = L => ({ Id: L.org.id, Arn: `arn:aws:organizations::${L.org.mgmt}:organization/${L.org.id}`, FeatureSet: L.org.feature, MasterAccountArn: `arn:aws:organizations::${L.org.mgmt}:account/${L.org.id}/${L.org.mgmt}`, MasterAccountId: L.org.mgmt, MasterAccountEmail: L.accts[L.org.mgmt].email, AvailablePolicyTypes: [] });
const rootView = L => ({ Id: L.org.root.id, Arn: rootArn(L), Name: 'Root', PolicyTypes: Object.entries(L.org.root.types).filter(([, v]) => v).map(([Type]) => ({ Type, Status: 'ENABLED' })) });
const ouView = (L, o) => ({ Id: o.id, Arn: ouArn(L, o.id), Name: o.name });
const acctView = (L, id) => { const a = L.accts[id], m = L.org.accounts[id]; return { Id: id, Arn: acctArn(L, id), Email: a.email, Name: a.name, Status: m.state === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE', State: m.state || 'ACTIVE', JoinedMethod: m.joined, JoinedTimestamp: iso(m.t) }; };
const polSummary = (L, p) => ({ Id: p.id, Arn: X.policyArn(p), Name: p.name, Description: p.desc || '', Type: p.type, AwsManaged: !!p.aws });
X.view = { orgView, rootView, ouView, acctView, polSummary, acctArn, ouArn, rootArn };
const isTarget = (L, id) => id === L.org.root.id || !!Q.ou(L, id) || !!L.org.accounts[id];
const autoFull = (L, target) => { if (Q.scpOn(L)) { const a = L.org.attach['p-FullAWSAccess'] = L.org.attach['p-FullAWSAccess'] || []; if (!a.includes(target)) a.push(target); } };
function finishCreate(L, c) {
  if (Object.values(L.accts).some(a => a.email === c.email)) { c.state = 'FAILED'; c.reason = 'EMAIL_ALREADY_EXISTS'; c.done = L.clock; return; }
  const id = acctId(c.name); const A = mkAcct(L, id, c.name, c.email, L.clock);
  mkRole(A, { name: c.role || 'OrganizationAccountAccessRole', trust: trustAcct(L.org.mgmt), policies: [X.MANAGED.AdministratorAccess.arn], created: L.clock });
  L.org.accounts[id] = { parent: L.org.root.id, joined: 'CREATED', t: L.clock, state: 'ACTIVE' }; autoFull(L, id);
  c.state = 'SUCCEEDED'; c.acct = id; c.done = L.clock;
  ev(L, 'org.account.created', { acct: id, name: c.name });
}
X.finishCreate = finishCreate;
const createView = c => { const o = { Id: c.id, AccountName: c.name, State: c.state, RequestedTimestamp: iso(c.t) }; if (c.done) o.CompletedTimestamp = iso(c.done); if (c.acct) o.AccountId = c.acct; if (c.reason) o.FailureReason = c.reason; return o; };
const hsView = (L, h) => ({ Id: h.id, Arn: `arn:aws:organizations::${L.org.mgmt}:handshake/${L.org.id}/invite/${h.id}`, Parties: [{ Id: L.org.id.slice(2), Type: 'ORGANIZATION' }, { Id: h.target, Type: 'ACCOUNT' }], State: h.state, RequestedTimestamp: iso(h.t), ExpirationTimestamp: iso(h.t + 15 * D), Action: 'INVITE', Resources: [{ Value: L.org.id, Type: 'ORGANIZATION', Resources: [{ Value: L.accts[L.org.mgmt].email, Type: 'MASTER_EMAIL' }, { Value: L.accts[L.org.mgmt].name, Type: 'MASTER_NAME' }, { Value: 'ALL', Type: 'ORGANIZATION_FEATURE_SET' }] }, { Value: h.target, Type: 'ACCOUNT' }].concat(h.notes ? [{ Value: h.notes, Type: 'NOTES' }] : []) });
const scpCheck = (content, kind) => {
  const e = policyErrors(content, kind); if (e.length) fail('MalformedPolicyDocumentException', 'The provided policy document does not meet the requirements of the specified policy type.');
  if (String(content).length > 5120) fail('ConstraintViolationException', 'You attempted to create a policy that is larger than the maximum size allowed (POLICY_CONTENT_LIMIT_EXCEEDED).');
};
const parentCheck = (L, id, code) => { if (!(id === L.org.root.id || Q.ou(L, id))) fail(code || 'ParentNotFoundException', 'We can\'t find a root or OU with the ParentId that you specified.'); };

const API = X.API = {};
const def = (svc, op, o) => { (API[svc] = API[svc] || {})[op] = o; };
const req = (p, k, flag) => { if (p[k] == null || p[k] === '') { const e = new AwsError('ParamValidation', `the following arguments are required: --${flag || k}`); e.usage = true; throw e; } return p[k]; };
X.req = req;

def('organizations', 'CreateOrganization', { r: (L, C, p) => {
  if (L.org) fail('AlreadyInOrganizationException', 'The AWS account is already a member of an organization.');
  const fs = p.featureset || 'ALL'; if (!['ALL', 'CONSOLIDATED_BILLING'].includes(fs)) fail('InvalidInputException', `You provided a value that does not match the required pattern.`);
  L.org = { id: ORG_ID, mgmt: C.A.id, created: L.clock, feature: fs, root: { id: ROOT_ID, types: { SERVICE_CONTROL_POLICY: false } }, ous: [], accounts: { [C.A.id]: { parent: ROOT_ID, joined: 'CREATED', t: L.clock, state: 'ACTIVE' } }, policies: [clone(FULL_ACCESS)], attach: {}, handshakes: [], creates: [], svcAccess: {}, delegated: [] };
  ev(L, 'org.created', { feature: fs }); ctLog(L, C.A.id, 'CreateOrganization', C.P.user || C.P.role);
  return { Organization: orgView(L) };
} });
def('organizations', 'DescribeOrganization', { r: (L, C) => { needOrg(L); if (!Q.inOrg(L, C.A.id)) fail('AWSOrganizationsNotInUseException', 'Your account is not a member of an organization.'); return { Organization: orgView(L) }; } });
def('organizations', 'ListRoots', { r: (L, C) => { needMgmt(L, C); return { Roots: [rootView(L)] }; } });
def('organizations', 'CreateOrganizationalUnit', { r: (L, C, p) => {
  needMgmt(L, C); const parent = req(p, 'parentid', 'parent-id'), name = req(p, 'name');
  parentCheck(L, parent);
  if (!/^[\s\S]{1,128}$/.test(name)) fail('InvalidInputException', 'You provided a value that does not match the required pattern.');
  if (L.org.ous.some(o => o.parent === parent && o.name === name)) fail('DuplicateOrganizationalUnitException', 'An OU with the same name already exists.');
  const depth = Q.path(L, parent).length; if (depth >= 6) fail('ConstraintViolationException', 'You have exceeded the maximum allowed OU depth (OU_DEPTH_LIMIT_EXCEEDED).');
  const o = { id: `ou-${L.org.root.id.slice(2)}-${b36('ou:' + parent + ':' + name, 8)}`, name, parent, created: L.clock }; L.org.ous.push(o); autoFull(L, o.id);
  ev(L, 'org.ou.created', { ou: o.id, name }); ctLog(L, C.A.id, 'CreateOrganizationalUnit', C.P.user || C.P.role);
  return { OrganizationalUnit: ouView(L, o) };
} });
def('organizations', 'DeleteOrganizationalUnit', { r: (L, C, p) => { needMgmt(L, C); const o = Q.ou(L, req(p, 'organizationalunitid', 'organizational-unit-id')); if (!o) fail('OrganizationalUnitNotFoundException', 'We can\'t find an OU with the OrganizationalUnitId that you specified.'); if (L.org.ous.some(x => x.parent === o.id) || Object.values(L.org.accounts).some(a => a.parent === o.id)) fail('OrganizationalUnitNotEmptyException', 'The specified OU is not empty. Move all accounts to another root or to other OUs, remove all child OUs, and try the operation again.'); L.org.ous = L.org.ous.filter(x => x !== o); for (const k in L.org.attach) L.org.attach[k] = L.org.attach[k].filter(t => t !== o.id); return ''; } });
def('organizations', 'UpdateOrganizationalUnit', { r: (L, C, p) => { needMgmt(L, C); const o = Q.ou(L, req(p, 'organizationalunitid', 'organizational-unit-id')); if (!o) fail('OrganizationalUnitNotFoundException', 'We can\'t find an OU with the OrganizationalUnitId that you specified.'); if (p.name) o.name = p.name; return { OrganizationalUnit: ouView(L, o) }; } });
def('organizations', 'DescribeOrganizationalUnit', { r: (L, C, p) => { needMgmt(L, C); const o = Q.ou(L, req(p, 'organizationalunitid', 'organizational-unit-id')); if (!o) fail('OrganizationalUnitNotFoundException', 'We can\'t find an OU with the OrganizationalUnitId that you specified.'); return { OrganizationalUnit: ouView(L, o) }; } });
def('organizations', 'ListOrganizationalUnitsForParent', { r: (L, C, p) => { needMgmt(L, C); const parent = req(p, 'parentid', 'parent-id'); parentCheck(L, parent); return { OrganizationalUnits: L.org.ous.filter(o => o.parent === parent).map(o => ouView(L, o)) }; } });
def('organizations', 'ListAccounts', { r: (L, C) => { needMgmt(L, C); return { Accounts: Object.keys(L.org.accounts).sort((a, b) => L.org.accounts[a].t - L.org.accounts[b].t).map(id => acctView(L, id)) }; } });
def('organizations', 'ListAccountsForParent', { r: (L, C, p) => { needMgmt(L, C); const parent = req(p, 'parentid', 'parent-id'); parentCheck(L, parent); return { Accounts: Object.keys(L.org.accounts).filter(id => L.org.accounts[id].parent === parent).map(id => acctView(L, id)) }; } });
def('organizations', 'ListChildren', { r: (L, C, p) => { needMgmt(L, C); const parent = req(p, 'parentid', 'parent-id'), t = req(p, 'childtype', 'child-type'); parentCheck(L, parent); if (t === 'ACCOUNT') return { Children: Object.keys(L.org.accounts).filter(id => L.org.accounts[id].parent === parent).map(Id => ({ Id, Type: 'ACCOUNT' })) }; if (t === 'ORGANIZATIONAL_UNIT') return { Children: L.org.ous.filter(o => o.parent === parent).map(o => ({ Id: o.id, Type: 'ORGANIZATIONAL_UNIT' })) }; fail('InvalidInputException', 'You provided a value that does not match the required pattern.'); } });
def('organizations', 'ListParents', { r: (L, C, p) => { needMgmt(L, C); const id = req(p, 'childid', 'child-id'); const par = Q.parentOf(L, id); if (!par) fail('ChildNotFoundException', 'We can\'t find an organizational unit (OU) or AWS account with the ChildId that you specified.'); return { Parents: [{ Id: par, Type: par === L.org.root.id ? 'ROOT' : 'ORGANIZATIONAL_UNIT' }] }; } });
def('organizations', 'DescribeAccount', { r: (L, C, p) => { needMgmt(L, C); const id = req(p, 'accountid', 'account-id'); if (!L.org.accounts[id]) fail('AccountNotFoundException', 'You specified an account that doesn\'t exist.'); return { Account: acctView(L, id) }; } });
def('organizations', 'InviteAccountToOrganization', { r: (L, C, p) => {
  needMgmt(L, C); const t = p.target || {}; const id = String(t.Id || ''); const type = t.Type || 'ACCOUNT';
  if (!id) { const e = new AwsError('ParamValidation', 'the following arguments are required: --target'); e.usage = true; throw e; }
  if (type === 'EMAIL') fail('InvalidInputException', 'You provided a value that does not match the required pattern.');
  if (!/^\d{12}$/.test(id)) fail('InvalidInputException', 'You provided a value that does not match the required pattern.');
  if (L.org.accounts[id]) fail('DuplicateAccountException', 'That account is already present in the specified destination.');
  if (!L.accts[id]) fail('HandshakeConstraintViolationException', 'The requested operation would violate the constraint identified in the reason code. (INVITE_DISABLED_DURING_ENABLE_ALL_FEATURES)');
  if (L.org.handshakes.some(h => h.target === id && h.state === 'OPEN')) fail('DuplicateHandshakeException', 'A handshake with the same action and target already exists.');
  const h = { id: 'h-' + b36('hs:' + id + L.org.handshakes.length, 10), target: id, state: 'OPEN', t: L.clock, notes: p.notes || '' }; L.org.handshakes.push(h);
  ev(L, 'org.invite', { acct: id }); return { Handshake: hsView(L, h) };
} });
def('organizations', 'AcceptHandshake', { r: (L, C, p) => {
  const hid = req(p, 'handshakeid', 'handshake-id'); const h = L.org && L.org.handshakes.find(x => x.id === hid);
  if (!h || h.target !== C.A.id) fail('HandshakeNotFoundException', 'We can\'t find a handshake with the HandshakeId that you specified.');
  if (h.state !== 'OPEN') fail('InvalidHandshakeTransitionException', `You can't perform the operation on the handshake in its current state.`);
  h.state = 'ACCEPTED'; L.org.accounts[C.A.id] = { parent: L.org.root.id, joined: 'INVITED', t: L.clock, state: 'ACTIVE' }; autoFull(L, C.A.id);
  ev(L, 'org.joined', { acct: C.A.id }); ctLog(L, C.A.id, 'AcceptHandshake', C.P.user || C.P.role);
  return { Handshake: hsView(L, h) };
} });
def('organizations', 'DeclineHandshake', { r: (L, C, p) => { const h = L.org && L.org.handshakes.find(x => x.id === p.handshakeid); if (!h || h.target !== C.A.id) fail('HandshakeNotFoundException', 'We can\'t find a handshake with the HandshakeId that you specified.'); h.state = 'DECLINED'; return { Handshake: hsView(L, h) }; } });
def('organizations', 'CancelHandshake', { r: (L, C, p) => { needMgmt(L, C); const h = L.org.handshakes.find(x => x.id === p.handshakeid); if (!h) fail('HandshakeNotFoundException', 'We can\'t find a handshake with the HandshakeId that you specified.'); h.state = 'CANCELED'; return { Handshake: hsView(L, h) }; } });
def('organizations', 'ListHandshakesForOrganization', { r: (L, C) => { needMgmt(L, C); return { Handshakes: L.org.handshakes.map(h => hsView(L, h)) }; } });
def('organizations', 'ListHandshakesForAccount', { r: (L, C) => ({ Handshakes: L.org ? L.org.handshakes.filter(h => h.target === C.A.id).map(h => hsView(L, h)) : [] }) });
def('organizations', 'CreateAccount', { r: (L, C, p) => {
  needMgmt(L, C); const email = req(p, 'email'), name = req(p, 'accountname', 'account-name');
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) fail('InvalidInputException', 'You provided a value that does not match the required pattern.');
  const c = { id: 'car-' + hex('car:' + name + email + L.org.creates.length, 32), name, email, role: p.rolename || 'OrganizationAccountAccessRole', state: 'IN_PROGRESS', t: L.clock };
  L.org.creates.push(c); ev(L, 'org.account.requested', { name }); ctLog(L, C.A.id, 'CreateAccount', C.P.user || C.P.role);
  return { CreateAccountStatus: createView(c) };
} });
def('organizations', 'DescribeCreateAccountStatus', { r: (L, C, p) => { needMgmt(L, C); const c = L.org.creates.find(x => x.id === req(p, 'createaccountrequestid', 'create-account-request-id')); if (!c) fail('CreateAccountStatusNotFoundException', 'We can\'t find an create account request with the CreateAccountRequestId that you specified.'); return { CreateAccountStatus: createView(c) }; } });
def('organizations', 'ListCreateAccountStatus', { r: (L, C, p) => { needMgmt(L, C); const st = arr(p.states); return { CreateAccountStatuses: L.org.creates.filter(c => !st.length || st.includes(c.state)).map(createView) }; } });
def('organizations', 'MoveAccount', { r: (L, C, p) => {
  needMgmt(L, C); const id = req(p, 'accountid', 'account-id'), src = req(p, 'sourceparentid', 'source-parent-id'), dst = req(p, 'destinationparentid', 'destination-parent-id');
  if (!L.org.accounts[id]) fail('AccountNotFoundException', 'You specified an account that doesn\'t exist.');
  parentCheck(L, src, 'SourceParentNotFoundException'); parentCheck(L, dst, 'DestinationParentNotFoundException');
  if (L.org.accounts[id].parent !== src) fail('AccountNotFoundException', 'You specified an account that doesn\'t exist.');
  if (src === dst) fail('DuplicateAccountException', 'That account is already present in the specified destination.');
  L.org.accounts[id].parent = dst; ev(L, 'org.moved', { acct: id, to: dst }); ctLog(L, C.A.id, 'MoveAccount', C.P.user || C.P.role); return '';
} });
def('organizations', 'EnablePolicyType', { r: (L, C, p) => {
  needMgmt(L, C); const rid = req(p, 'rootid', 'root-id'), t = req(p, 'policytype', 'policy-type');
  if (rid !== L.org.root.id) fail('RootNotFoundException', 'We can\'t find a root with the RootId that you specified.');
  if (!['SERVICE_CONTROL_POLICY', 'RESOURCE_CONTROL_POLICY', 'TAG_POLICY', 'BACKUP_POLICY', 'AISERVICES_OPT_OUT_POLICY', 'DECLARATIVE_POLICY_EC2'].includes(t)) fail('InvalidInputException', 'You provided a value that does not match the required pattern.');
  if (L.org.feature !== 'ALL') fail('ConstraintViolationException', 'You can enable this policy type only in an organization with all features enabled.');
  if (L.org.root.types[t]) fail('PolicyTypeAlreadyEnabledException', 'The specified policy type is already enabled.');
  L.org.root.types[t] = true;
  if (t === 'SERVICE_CONTROL_POLICY') L.org.attach['p-FullAWSAccess'] = [L.org.root.id].concat(L.org.ous.map(o => o.id), Object.keys(L.org.accounts));
  ev(L, 'org.policytype', { t }); ctLog(L, C.A.id, 'EnablePolicyType', C.P.user || C.P.role);
  return { Root: rootView(L) };
} });
def('organizations', 'DisablePolicyType', { r: (L, C, p) => { needMgmt(L, C); const t = req(p, 'policytype', 'policy-type'); if (!L.org.root.types[t]) fail('PolicyTypeNotEnabledException', 'This operation can be performed only for enabled policy types.'); L.org.root.types[t] = false; if (t === 'SERVICE_CONTROL_POLICY') for (const pol of L.org.policies) if (pol.type === t) L.org.attach[pol.id] = []; return { Root: rootView(L) }; } });
def('organizations', 'CreatePolicy', { r: (L, C, p) => {
  needMgmt(L, C); const name = req(p, 'name'), type = req(p, 'type'), content = req(p, 'content'), desc = req(p, 'description');
  if (type !== 'SERVICE_CONTROL_POLICY') fail('PolicyTypeNotAvailableForOrganizationException', 'You can\'t use the specified policy type with the feature set currently enabled for this organization.');
  if (L.org.policies.some(x => x.name === name && x.type === type)) fail('DuplicatePolicyException', 'A policy with the same name already exists.');
  scpCheck(content, 'scp');
  const pol = { id: 'p-' + b36('pol:' + name, 8), name, desc, type, doc: String(content), aws: false, created: L.clock }; L.org.policies.push(pol);
  ev(L, 'org.policy.created', { id: pol.id, name }); ctLog(L, C.A.id, 'CreatePolicy', C.P.user || C.P.role);
  return { Policy: { PolicySummary: polSummary(L, pol), Content: pol.doc } };
} });
def('organizations', 'UpdatePolicy', { r: (L, C, p) => {
  needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')); if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.');
  if (pol.aws) fail('PolicyChangesInProgressException', 'You can\'t modify an AWS managed policy.');
  if (p.content != null) { scpCheck(p.content, 'scp'); pol.doc = String(p.content); }
  if (p.name) pol.name = p.name; if (p.description != null) pol.desc = p.description;
  ev(L, 'org.policy.updated', { id: pol.id }); ctLog(L, C.A.id, 'UpdatePolicy', C.P.user || C.P.role);
  return { Policy: { PolicySummary: polSummary(L, pol), Content: pol.doc } };
} });
def('organizations', 'DescribePolicy', { r: (L, C, p) => { needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')); if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.'); return { Policy: { PolicySummary: polSummary(L, pol), Content: pol.doc } }; } });
def('organizations', 'DeletePolicy', { r: (L, C, p) => { needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')); if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.'); if ((L.org.attach[pol.id] || []).length) fail('PolicyInUseException', 'The policy is attached to one or more entities. You must detach it from all roots, OUs, and accounts before performing this operation.'); L.org.policies = L.org.policies.filter(x => x !== pol); return ''; } });
def('organizations', 'ListPolicies', { r: (L, C, p) => { needMgmt(L, C); const f = req(p, 'filter'); return { Policies: L.org.policies.filter(x => x.type === f).map(x => polSummary(L, x)) }; } });
def('organizations', 'ListPoliciesForTarget', { r: (L, C, p) => { needMgmt(L, C); const t = req(p, 'targetid', 'target-id'), f = req(p, 'filter'); if (!isTarget(L, t)) fail('TargetNotFoundException', 'We can\'t find a root, OU, account, or email address with the TargetId that you specified.'); return { Policies: Q.attached(L, t).filter(x => x.type === f).map(x => polSummary(L, x)) }; } });
def('organizations', 'ListTargetsForPolicy', { r: (L, C, p) => { needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')); if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.'); return { Targets: Q.targets(L, pol.id).map(t => t === L.org.root.id ? { TargetId: t, Arn: rootArn(L), Name: 'Root', Type: 'ROOT' } : Q.ou(L, t) ? { TargetId: t, Arn: ouArn(L, t), Name: Q.ou(L, t).name, Type: 'ORGANIZATIONAL_UNIT' } : { TargetId: t, Arn: acctArn(L, t), Name: L.accts[t].name, Type: 'ACCOUNT' }) }; } });
def('organizations', 'AttachPolicy', { r: (L, C, p) => {
  needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')), t = req(p, 'targetid', 'target-id');
  if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.');
  if (!isTarget(L, t)) fail('TargetNotFoundException', 'We can\'t find a root, OU, account, or email address with the TargetId that you specified.');
  if (!L.org.root.types[pol.type]) fail('PolicyTypeNotEnabledException', 'This operation can be performed only for enabled policy types.');
  const a = L.org.attach[pol.id] = L.org.attach[pol.id] || [];
  if (a.includes(t)) fail('DuplicatePolicyAttachmentException', 'A policy with the same name is already attached to the target.');
  if (Q.attached(L, t).filter(x => x.type === pol.type).length >= 5) fail('ConstraintViolationException', 'You attempted to exceed the number of policies of a certain type that can be attached to an entity (MAX_POLICY_TYPE_ATTACHMENT_LIMIT_EXCEEDED).');
  a.push(t); ev(L, 'org.attach', { pol: pol.id, t }); ctLog(L, C.A.id, 'AttachPolicy', C.P.user || C.P.role, { detail: pol.name + ' → ' + t }); return '';
} });
def('organizations', 'DetachPolicy', { r: (L, C, p) => {
  needMgmt(L, C); const pol = Q.policy(L, req(p, 'policyid', 'policy-id')), t = req(p, 'targetid', 'target-id');
  if (!pol) fail('PolicyNotFoundException', 'We can\'t find a policy with the PolicyId that you specified.');
  const a = L.org.attach[pol.id] || []; if (!a.includes(t)) fail('PolicyNotAttachedException', 'The policy isn\'t attached to the specified target in the specified root.');
  if (pol.type === 'SERVICE_CONTROL_POLICY' && Q.attached(L, t).filter(x => x.type === pol.type).length <= 1) fail('ConstraintViolationException', 'You attempted to remove the last service control policy (SCP) that is attached to the target (MIN_POLICY_TYPE_ATTACHMENT_LIMIT_EXCEEDED).');
  L.org.attach[pol.id] = a.filter(x => x !== t); ev(L, 'org.detach', { pol: pol.id, t }); ctLog(L, C.A.id, 'DetachPolicy', C.P.user || C.P.role, { detail: pol.name + ' ← ' + t }); return '';
} });
def('organizations', 'EnableAWSServiceAccess', { r: (L, C, p) => { needMgmt(L, C); const s = req(p, 'serviceprincipal', 'service-principal'); if (!/\.amazonaws\.com$/.test(s)) fail('InvalidInputException', 'You provided a value that does not match the required pattern.'); L.org.svcAccess[s] = L.clock; ev(L, 'org.svcaccess', { s }); ctLog(L, C.A.id, 'EnableAWSServiceAccess', C.P.user || C.P.role, { detail: s }); return ''; } });
def('organizations', 'DisableAWSServiceAccess', { r: (L, C, p) => { needMgmt(L, C); delete L.org.svcAccess[req(p, 'serviceprincipal', 'service-principal')]; return ''; } });
def('organizations', 'ListAWSServiceAccessForOrganization', { r: (L, C) => { needMgmt(L, C); return { EnabledServicePrincipals: Object.entries(L.org.svcAccess).map(([ServicePrincipal, t]) => ({ ServicePrincipal, DateEnabled: iso(t) })) }; } });
def('organizations', 'RegisterDelegatedAdministrator', { r: (L, C, p) => { needMgmt(L, C); const id = req(p, 'accountid', 'account-id'), s = req(p, 'serviceprincipal', 'service-principal'); if (!L.org.accounts[id]) fail('AccountNotFoundException', 'You specified an account that doesn\'t exist.'); if (id === L.org.mgmt) fail('ConstraintViolationException', 'You cannot register the management account of the organization as a delegated administrator for an AWS service (CANNOT_REGISTER_MASTER_AS_DELEGATED_ADMINISTRATOR).'); if (L.org.delegated.some(d => d.acct === id && d.svc === s)) fail('AccountAlreadyRegisteredException', 'The provided account is already a delegated administrator for your organization.'); L.org.delegated.push({ acct: id, svc: s, t: L.clock }); return ''; } });
def('organizations', 'ListDelegatedAdministrators', { r: (L, C) => { needMgmt(L, C); const ids = [...new Set(L.org.delegated.map(d => d.acct))]; return { DelegatedAdministrators: ids.map(id => Object.assign(acctView(L, id), { DelegationEnabledDate: iso(L.org.delegated.find(d => d.acct === id).t) })) }; } });
def('organizations', 'ListDelegatedServicesForAccount', { r: (L, C, p) => { needMgmt(L, C); const id = req(p, 'accountid', 'account-id'); return { DelegatedServices: L.org.delegated.filter(d => d.acct === id).map(d => ({ ServicePrincipal: d.svc, DelegationEnabledDate: iso(d.t) })) }; } });
def('organizations', 'LeaveOrganization', { r: (L, C) => { needOrg(L); if (C.A.id === L.org.mgmt) fail('ConstraintViolationException', 'You cannot remove the management account from an organization (MASTER_ACCOUNT_MISSING_CONTACT_INFO).'); delete L.org.accounts[C.A.id]; ev(L, 'org.left', { acct: C.A.id }); return ''; } });

// ===================================================================== STS et IAM
def('sts', 'GetCallerIdentity', { r: (L, C) => ({ UserId: C.P.userId, Account: C.P.acct, Arn: C.P.arn }) });
const userView = (A, u) => { const o = { Path: '/', UserName: u.name, UserId: u.id, Arn: `arn:aws:iam::${A.id}:user/${u.name}`, CreateDate: isoZ(u.created) }; if (u.console && u.keys[0]) o.PasswordLastUsed = isoZ(u.keys[0].lastUsed); return o; };
const roleView = (A, r) => ({ Path: r.path, RoleName: r.name, RoleId: r.id, Arn: `arn:aws:iam::${A.id}:role${r.path}${r.name}`, CreateDate: isoZ(r.created), AssumeRolePolicyDocument: parseDoc(r.trust), Description: r.desc || undefined, MaxSessionDuration: 3600 });
X.view.userView = userView; X.view.roleView = roleView;
const needUser = (A, n) => { const u = Q.user(A, n); if (!u) fail('NoSuchEntity', `The user with name ${n} cannot be found.`, 404); return u; };
def('iam', 'ListUsers', { r: (L, C) => ({ Users: C.A.iam.users.map(u => userView(C.A, u)) }) });
def('iam', 'GetUser', { r: (L, C, p) => { const n = p.username || C.P.user; if (!n) fail('ValidationError', 'Must specify userName when calling with non-User credentials'); return { User: userView(C.A, needUser(C.A, n)) }; } });
def('iam', 'ListAccessKeys', { r: (L, C, p) => { const n = p.username || C.P.user; const u = needUser(C.A, n); return { AccessKeyMetadata: u.keys.map(k => ({ UserName: u.name, AccessKeyId: k.id, Status: k.status, CreateDate: isoZ(k.created) })) }; } });
def('iam', 'GetAccessKeyLastUsed', { r: (L, C, p) => { const id = req(p, 'accesskeyid', 'access-key-id'); for (const u of C.A.iam.users) { const k = u.keys.find(x => x.id === id); if (k) return { UserName: u.name, AccessKeyLastUsed: { LastUsedDate: isoZ(k.lastUsed), ServiceName: k.svc, Region: k.region || REGION } }; } fail('NoSuchEntity', `The Access Key with id ${id} cannot be found.`, 404); } });
def('iam', 'UpdateAccessKey', { r: (L, C, p) => { const id = req(p, 'accesskeyid', 'access-key-id'), st = req(p, 'status'); if (!['Active', 'Inactive'].includes(st)) fail('ValidationError', `1 validation error detected: Value '${st}' at 'status' failed to satisfy constraint: Member must satisfy enum value set: [Active, Inactive]`); const u = p.username ? needUser(C.A, p.username) : C.A.iam.users.find(x => x.keys.some(k => k.id === id)); const k = u && u.keys.find(x => x.id === id); if (!k) fail('NoSuchEntity', `The Access Key with id ${id} cannot be found.`, 404); k.status = st; ev(L, 'iam.key.status', { acct: C.A.id, user: u.name, id, st }); ctLog(L, C.A.id, 'UpdateAccessKey', C.P.user || C.P.role, { src: 'iam.amazonaws.com' }); return ''; } });
def('iam', 'DeleteAccessKey', { r: (L, C, p) => { const id = req(p, 'accesskeyid', 'access-key-id'); const u = p.username ? needUser(C.A, p.username) : C.A.iam.users.find(x => x.keys.some(k => k.id === id)); const k = u && u.keys.find(x => x.id === id); if (!k) fail('NoSuchEntity', `The Access Key with id ${id} cannot be found.`, 404); u.keys = u.keys.filter(x => x !== k); ev(L, 'iam.key.deleted', { acct: C.A.id, user: u.name, id }); ctLog(L, C.A.id, 'DeleteAccessKey', C.P.user || C.P.role, { src: 'iam.amazonaws.com' }); return ''; } });
def('iam', 'ListRoles', { r: (L, C, p) => ({ Roles: C.A.iam.roles.filter(r => !p.pathprefix || r.path.startsWith(p.pathprefix)).map(r => roleView(C.A, r)) }) });
def('iam', 'GetRole', { r: (L, C, p) => { const r = Q.role(C.A, req(p, 'rolename', 'role-name')); if (!r) fail('NoSuchEntity', `The role with name ${p.rolename} cannot be found.`, 404); return { Role: roleView(C.A, r) }; } });
def('iam', 'ListAttachedRolePolicies', { r: (L, C, p) => { const r = Q.role(C.A, req(p, 'rolename', 'role-name')); if (!r) fail('NoSuchEntity', `The role with name ${p.rolename} cannot be found.`, 404); return { AttachedPolicies: r.policies.map(a => ({ PolicyName: X.managedName(a), PolicyArn: a })) }; } });
def('iam', 'ListAttachedUserPolicies', { r: (L, C, p) => { const u = needUser(C.A, req(p, 'username', 'user-name')); return { AttachedPolicies: u.policies.map(a => ({ PolicyName: X.managedName(a), PolicyArn: a })) }; } });
def('iam', 'ListAccountAliases', { r: (L, C) => ({ AccountAliases: [C.A.name] }) });

// ===================================================================== IAM Identity Center (sso-admin, identitystore) — l'instance d'organisation ne s'active que depuis la console
const needIc = (L, C, arn) => { if (!L.sso.instance) fail('ResourceNotFoundException', 'Instance does not exist'); if (arn != null && arn !== L.sso.instance.arn) fail('ValidationException', 'The value of InstanceArn is not valid.'); if (C && C.A.id !== L.org.mgmt && !(L.org.delegated || []).some(d => d.acct === C.A.id && d.svc === 'sso.amazonaws.com')) fail('AccessDeniedException', 'User is not authorized to perform this operation on the instance.'); return L.sso.instance; };
const psView = ps => ({ Name: ps.name, PermissionSetArn: ps.arn, Description: ps.desc || undefined, CreatedDate: iso(ps.created), SessionDuration: ps.duration });
const uuid = seed => `${hex(seed, 8)}-${hex(seed + 'b', 4)}-4${hex(seed + 'c', 3)}-a${hex(seed + 'd', 3)}-${hex(seed + 'e', 12)}`;
X.uuid = uuid;
const bumpPs = (L, ps) => { ps.ver = (ps.ver || 1) + 1; };
function provision(L, ps, acct) {
  const A = L.accts[acct]; if (!A) return;
  let r = A.iam.roles.find(x => x.sso === ps.arn);
  if (!r) r = mkRole(A, { name: Q.ssoRoleName(ps, acct), path: `/aws-reserved/sso.amazonaws.com/${REGION}/`, sso: ps.arn, created: L.clock, trust: JSON.stringify(P([{ Effect: 'Allow', Principal: { Federated: `arn:aws:iam::${acct}:saml-provider/AWSSSO_${hex('saml' + acct, 16)}_DO_NOT_DELETE` }, Action: ['sts:AssumeRoleWithSAML', 'sts:TagSession'], Condition: { StringEquals: { 'SAML:aud': 'https://signin.aws.amazon.com/saml' } } }])) });
  r.policies = ps.managed.slice(); r.inline = ps.inline || null; ps.prov = ps.prov || {}; ps.prov[acct] = ps.ver;
}
X.provision = provision;
def('sso-admin', 'ListInstances', { a: 'sso:ListInstances', r: (L, C) => ({ Instances: L.sso.instance ? [{ InstanceArn: L.sso.instance.arn, IdentityStoreId: L.sso.instance.store, OwnerAccountId: L.org.mgmt, Name: 'aurora', CreatedDate: iso(L.sso.instance.created), Status: 'ACTIVE' }] : [] }) });
def('sso-admin', 'CreateInstance', { a: 'sso:CreateInstance', r: (L, C) => { if (L.org && C.A.id === L.org.mgmt) fail('ValidationException', 'An organization instance of IAM Identity Center must be enabled from the IAM Identity Center console in the management account.'); if (L.sso.instance) fail('ConflictException', 'An instance of IAM Identity Center already exists for this organization.'); fail('ValidationException', 'Account instances are disabled for this organization by the management account.'); } });
def('sso-admin', 'CreatePermissionSet', { a: 'sso:CreatePermissionSet', r: (L, C, p) => {
  needIc(L, C, req(p, 'instancearn', 'instance-arn')); const name = req(p, 'name');
  if (!/^[\w+=,.@-]{1,32}$/.test(name)) fail('ValidationException', `1 validation error detected: Value '${name}' at 'name' failed to satisfy constraint: Member must satisfy regular expression pattern: [\\w+=,.@-]+`);
  if (L.sso.psets.some(x => x.name === name)) fail('ConflictException', `PermissionSet with name ${name} already exists.`);
  const d = p.sessionduration || 'PT1H'; const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(d); const mins = m ? (+(m[1] || 0)) * 60 + (+(m[2] || 0)) : 0;
  if (!m || mins < 60 || mins > 720) fail('ValidationException', 'The session duration must be between 1 and 12 hours, in ISO-8601 format (PT1H to PT12H).');
  const ps = { arn: `arn:aws:sso:::permissionSet/${L.sso.instance.arn.split('/').pop()}/ps-${hex('ps:' + name, 16)}`, name, desc: p.description || '', duration: d, created: L.clock, managed: [], inline: null, ver: 1, prov: {} };
  L.sso.psets.push(ps); ev(L, 'sso.ps.created', { name }); return { PermissionSet: psView(ps) };
} });
const needPs = (L, arn) => { const ps = Q.pset(L, arn); if (!ps) fail('ResourceNotFoundException', `Could not find PermissionSet with ID ${String(arn).split('/').pop()}.`); return ps; };
def('sso-admin', 'ListPermissionSets', { a: 'sso:ListPermissionSets', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); return { PermissionSets: L.sso.psets.map(x => x.arn) }; } });
def('sso-admin', 'DescribePermissionSet', { a: 'sso:DescribePermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); return { PermissionSet: psView(needPs(L, req(p, 'permissionsetarn', 'permission-set-arn'))) }; } });
def('sso-admin', 'UpdatePermissionSet', { a: 'sso:UpdatePermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); if (p.sessionduration) ps.duration = p.sessionduration; if (p.description != null) ps.desc = p.description; bumpPs(L, ps); return ''; } });
def('sso-admin', 'AttachManagedPolicyToPermissionSet', { a: 'sso:AttachManagedPolicyToPermissionSet', r: (L, C, p) => {
  needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); const arn = req(p, 'managedpolicyarn', 'managed-policy-arn');
  if (!X.managedByArn(arn)) fail('ResourceNotFoundException', `Could not find ManagedPolicy with ARN ${arn}.`);
  if (ps.managed.includes(arn)) fail('ConflictException', `The managed policy ${arn} is already attached to the permission set.`);
  if (ps.managed.length >= 20) fail('ServiceQuotaExceededException', 'The number of managed policies attached to the permission set exceeds the limit.');
  ps.managed.push(arn); bumpPs(L, ps); ev(L, 'sso.ps.policy', { name: ps.name, arn }); return '';
} });
def('sso-admin', 'DetachManagedPolicyFromPermissionSet', { a: 'sso:DetachManagedPolicyFromPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); const arn = req(p, 'managedpolicyarn', 'managed-policy-arn'); if (!ps.managed.includes(arn)) fail('ResourceNotFoundException', `Could not find ManagedPolicy with ARN ${arn} attached to the permission set.`); ps.managed = ps.managed.filter(x => x !== arn); bumpPs(L, ps); return ''; } });
def('sso-admin', 'ListManagedPoliciesInPermissionSet', { a: 'sso:ListManagedPoliciesInPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); return { AttachedManagedPolicies: ps.managed.map(Arn => ({ Name: X.managedName(Arn), Arn })) }; } });
def('sso-admin', 'PutInlinePolicyToPermissionSet', { a: 'sso:PutInlinePolicyToPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); const doc = req(p, 'inlinepolicy', 'inline-policy'); const e = policyErrors(doc, 'identity'); if (e.length) fail('ValidationException', 'The inline policy is not valid: ' + e[0]); ps.inline = String(doc); bumpPs(L, ps); return ''; } });
def('sso-admin', 'GetInlinePolicyForPermissionSet', { a: 'sso:GetInlinePolicyForPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); return { InlinePolicy: ps.inline || '' }; } });
def('sso-admin', 'CreateAccountAssignment', { a: 'sso:CreateAccountAssignment', r: (L, C, p) => {
  needIc(L, C, req(p, 'instancearn', 'instance-arn')); const acct = req(p, 'targetid', 'target-id'); const tt = req(p, 'targettype', 'target-type'); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn'));
  const pt = req(p, 'principaltype', 'principal-type'), pid = req(p, 'principalid', 'principal-id');
  if (tt !== 'AWS_ACCOUNT') fail('ValidationException', `1 validation error detected: Value '${tt}' at 'targetType' failed to satisfy constraint: Member must satisfy enum value set: [AWS_ACCOUNT]`);
  if (!Q.inOrg(L, acct)) fail('ValidationException', 'The target account is not part of the organization.');
  if (pt === 'GROUP' ? !Q.group(L, pid) || Q.group(L, pid).id !== pid : pt === 'USER' ? !L.sso.users.some(u => u.id === pid) : true) fail('ResourceNotFoundException', `${pt === 'USER' ? 'User' : 'Group'} ${pid} does not exist in the identity store.`);
  const reqId = uuid('asg:' + acct + ps.arn + pid);
  let a = L.sso.assigns.find(x => x.acct === acct && x.ps === ps.arn && x.pid === pid);
  if (!a) { a = { acct, ps: ps.arn, pt, pid, state: 'IN_PROGRESS', req: reqId, t: L.clock }; L.sso.assigns.push(a); }
  provision(L, ps, acct); ev(L, 'sso.assign', { acct, ps: ps.name, pid });
  return { AccountAssignmentCreationStatus: { Status: 'IN_PROGRESS', RequestId: reqId, TargetId: acct, TargetType: 'AWS_ACCOUNT', PermissionSetArn: ps.arn, PrincipalType: pt, PrincipalId: pid } };
} });
def('sso-admin', 'DescribeAccountAssignmentCreationStatus', { a: 'sso:DescribeAccountAssignmentCreationStatus', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const a = L.sso.assigns.find(x => x.req === req(p, 'accountassignmentcreationrequestid', 'account-assignment-creation-request-id')); if (!a) fail('ResourceNotFoundException', 'The specified request does not exist.'); a.state = 'SUCCEEDED'; return { AccountAssignmentCreationStatus: { Status: 'SUCCEEDED', RequestId: a.req, TargetId: a.acct, TargetType: 'AWS_ACCOUNT', PermissionSetArn: a.ps, PrincipalType: a.pt, PrincipalId: a.pid, CreatedDate: iso(a.t) } }; } });
def('sso-admin', 'ListAccountAssignments', { a: 'sso:ListAccountAssignments', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const acct = req(p, 'accountid', 'account-id'), ps = req(p, 'permissionsetarn', 'permission-set-arn'); return { AccountAssignments: L.sso.assigns.filter(a => a.acct === acct && a.ps === ps).map(a => ({ AccountId: a.acct, PermissionSetArn: a.ps, PrincipalType: a.pt, PrincipalId: a.pid })) }; } });
def('sso-admin', 'DeleteAccountAssignment', { a: 'sso:DeleteAccountAssignment', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const acct = req(p, 'targetid', 'target-id'), ps = req(p, 'permissionsetarn', 'permission-set-arn'), pid = req(p, 'principalid', 'principal-id'); const a = L.sso.assigns.find(x => x.acct === acct && x.ps === ps && x.pid === pid); if (!a) fail('ResourceNotFoundException', 'The specified account assignment does not exist.'); L.sso.assigns = L.sso.assigns.filter(x => x !== a); return { AccountAssignmentDeletionStatus: { Status: 'IN_PROGRESS', RequestId: uuid('del' + a.req), TargetId: acct, TargetType: 'AWS_ACCOUNT', PermissionSetArn: ps, PrincipalType: a.pt, PrincipalId: pid } }; } });
def('sso-admin', 'ProvisionPermissionSet', { a: 'sso:ProvisionPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); const tt = req(p, 'targettype', 'target-type'); const accts = tt === 'ALL_PROVISIONED_ACCOUNTS' ? Object.keys(ps.prov || {}) : [req(p, 'targetid', 'target-id')]; for (const a of accts) provision(L, ps, a); ev(L, 'sso.provision', { name: ps.name }); return { PermissionSetProvisioningStatus: { Status: 'IN_PROGRESS', RequestId: uuid('prov' + ps.arn + L.clock), PermissionSetArn: ps.arn } }; } });
def('sso-admin', 'ListAccountsForProvisionedPermissionSet', { a: 'sso:ListAccountsForProvisionedPermissionSet', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const ps = needPs(L, req(p, 'permissionsetarn', 'permission-set-arn')); const st = p.provisioningstatus; return { AccountIds: Object.entries(ps.prov || {}).filter(([, v]) => !st || (st === 'LATEST_PERMISSION_SET_PROVISIONED' ? v === ps.ver : v !== ps.ver)).map(([k]) => k) }; } });
def('sso-admin', 'ListPermissionSetsProvisionedToAccount', { a: 'sso:ListPermissionSetsProvisionedToAccount', r: (L, C, p) => { needIc(L, C, req(p, 'instancearn', 'instance-arn')); const acct = req(p, 'accountid', 'account-id'); return { PermissionSets: L.sso.psets.filter(ps => ps.prov && ps.prov[acct]).map(ps => ps.arn) }; } });
const storeCheck = (L, id) => { if (!L.sso.instance || id !== L.sso.instance.store) fail('ResourceNotFoundException', `IdentityStore ${id} does not exist`); };
const grpView = (L, g) => ({ GroupId: g.id, DisplayName: g.name, Description: g.desc, ExternalIds: g.ext ? [{ Issuer: `https://scim.${REGION}.amazonaws.com/${hex('scim', 8)}/scim/v2`, Id: g.ext }] : undefined, IdentityStoreId: L.sso.instance.store });
const usrView = (L, u) => ({ UserName: u.upn, UserId: u.id, Name: { FamilyName: u.display.split(' ').slice(1).join(' '), GivenName: u.display.split(' ')[0] }, DisplayName: u.display, Emails: [{ Value: u.upn, Type: 'work', Primary: true }], IdentityStoreId: L.sso.instance.store });
def('identitystore', 'ListGroups', { a: 'identitystore:ListGroups', r: (L, C, p) => { storeCheck(L, req(p, 'identitystoreid', 'identity-store-id')); let gs = L.sso.groups; const f = arr(p.filters)[0]; if (f && f.AttributeValue) gs = gs.filter(g => g.name === f.AttributeValue); return { Groups: gs.map(g => grpView(L, g)) }; } });
def('identitystore', 'GetGroupId', { a: 'identitystore:GetGroupId', r: (L, C, p) => { storeCheck(L, req(p, 'identitystoreid', 'identity-store-id')); const ai = p.alternateidentifier || {}; const u = ai.UniqueAttribute || {}; const g = L.sso.groups.find(x => x.name === u.AttributeValue); if (!g) fail('ResourceNotFoundException', 'GROUP not found.'); return { GroupId: g.id, IdentityStoreId: L.sso.instance.store }; } });
def('identitystore', 'ListUsers', { a: 'identitystore:ListUsers', r: (L, C, p) => { storeCheck(L, req(p, 'identitystoreid', 'identity-store-id')); return { Users: L.sso.users.map(u => usrView(L, u)) }; } });
def('identitystore', 'ListGroupMemberships', { a: 'identitystore:ListGroupMemberships', r: (L, C, p) => { storeCheck(L, req(p, 'identitystoreid', 'identity-store-id')); const g = Q.group(L, req(p, 'groupid', 'group-id')); if (!g) fail('ResourceNotFoundException', 'GROUP not found.'); return { GroupMemberships: g.members.map(m => ({ IdentityStoreId: L.sso.instance.store, MembershipId: uuid('mb' + g.id + m), GroupId: g.id, MemberId: { UserId: m } })) }; } });
// actions de console (aucune API publique équivalente pour l'instance d'organisation)
X.ic = {
  enable: (L) => { if (!L.org) fail('ValidationException', 'IAM Identity Center requires AWS Organizations.'); if (L.sso.instance) return; L.sso.instance = { arn: IC_ARN, store: IC_STORE, created: L.clock, source: 'IDENTITY_CENTER', scim: false, region: REGION, samlOk: false }; L.org.svcAccess['sso.amazonaws.com'] = L.clock; ev(L, 'sso.enabled'); },
  external: (L, meta) => { if (!L.sso.instance) fail('ValidationException', 'Enable IAM Identity Center first.'); if (!meta || !/login\.microsoftonline\.com\/6f1c2a7e/.test(meta)) fail('ValidationException', 'Les métadonnées du fournisseur d\'identité sont invalides : l\'URL de connexion SAML et le certificat de signature sont requis.'); L.sso.instance.source = 'EXTERNAL_IDP'; L.sso.instance.samlOk = true; L.sso.users = []; L.sso.groups = []; ev(L, 'sso.external'); },
  scim: (L) => { const i = L.sso.instance; if (!i || i.source !== 'EXTERNAL_IDP') fail('ValidationException', 'Automatic provisioning requires an external identity provider.'); i.scim = true; i.scimToken = { id: uuid('tok' + L.clock), created: L.clock, expires: L.clock + 365 * D }; ev(L, 'sso.scim'); },
  sync: (L) => { const i = L.sso.instance; if (!i || !i.scim) fail('ValidationException', 'Automatic provisioning is not enabled.'); for (const [n, d] of X.ENTRA.users) if (!L.sso.users.some(u => u.name === n)) L.sso.users.push({ id: uuid('u:' + n).replace(/^(.{8})/, m => m), name: n, upn: n + '@aurora-sport.fr', display: d, ext: uuid('entra:' + n) }); for (const [n, d, m] of X.ENTRA.groups) { let g = L.sso.groups.find(x => x.name === n); if (!g) { g = { id: uuid('g:' + n), name: n, desc: d, ext: uuid('entrag:' + n), members: [] }; L.sso.groups.push(g); } g.members = m.map(x => L.sso.users.find(u => u.name === x).id); } i.lastSync = L.clock; ev(L, 'sso.synced', { users: L.sso.users.length, groups: L.sso.groups.length }); },
};
// accès effectif d'un utilisateur du portail à (compte, ensemble d'autorisations)
X.ssoAccess = (L, userName, acct, psName) => { const u = Q.ssoUser(L, userName); const ps = Q.pset(L, psName); if (!u || !ps) return false; return L.sso.assigns.some(a => a.acct === acct && a.ps === ps.arn && (a.pt === 'USER' ? a.pid === u.id : (Q.group(L, a.pid) || { members: [] }).members.includes(u.id))) && !!(ps.prov && ps.prov[acct]); };
X.ssoPortal = (L, userName) => { const u = Q.ssoUser(L, userName); if (!u) return []; const out = []; for (const a of L.sso.assigns) { const ok = a.pt === 'USER' ? a.pid === u.id : (Q.group(L, a.pid) || { members: [] }).members.includes(u.id); const ps = Q.pset(L, a.ps); if (ok && ps && !out.some(o => o.acct === a.acct && o.ps === ps.name)) out.push({ acct: a.acct, ps: ps.name }); } return out; };

// ===================================================================== S3 (API s3api et commandes s3)
const s3Res = (b, k) => `arn:aws:s3:::${b}${k != null ? '/' + k : ''}`;
const ownBucket = (L, C, n) => { const r = Q.bucket(L, n); if (!r) fail('NoSuchBucket', 'The specified bucket does not exist', 404); if (r.A.id !== C.A.id) fail('AccessDenied', 'Access Denied', 403); return r.b; };
const isPublicDoc = d => { const doc = parseDoc(d); return !!doc && arr(doc.Statement).some(s => s.Effect === 'Allow' && (s.Principal === '*' || (s.Principal && arr(s.Principal.AWS).includes('*'))) && !s.Condition); };
X.isPublicDoc = isPublicDoc;
def('s3api', 'ListBuckets', { a: 's3:ListAllMyBuckets', r: (L, C) => ({ Buckets: C.A.s3.map(b => ({ Name: b.name, CreationDate: isoZ(b.created), BucketRegion: b.region })), Owner: { DisplayName: C.A.name, ID: hex('canon' + C.A.id, 64) } }) });
def('s3api', 'CreateBucket', { a: 's3:CreateBucket', r: (L, C, p) => {
  const n = req(p, 'bucket'); const lc = (p.createbucketconfiguration || {}).LocationConstraint;
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(n) || /\.\.|^\d+\.\d+\.\d+\.\d+$/.test(n)) fail('InvalidBucketName', 'The specified bucket is not valid.');
  if (C.region !== 'us-east-1' && lc !== C.region) fail('IllegalLocationConstraintException', `The ${lc ? lc : 'unspecified'} location constraint is incompatible for the region specific endpoint this request was sent to.`);
  const ex = Q.bucket(L, n); if (ex) fail(ex.A.id === C.A.id ? 'BucketAlreadyOwnedByYou' : 'BucketAlreadyExists', ex.A.id === C.A.id ? 'Your previous request to create the named bucket succeeded and you already own it.' : 'The requested bucket name is not available. The bucket namespace is shared by all users of the system. Please select a different name and try again.', 409);
  C.A.s3.push({ name: n, region: C.region, created: L.clock, versioning: '', pab: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true }, policy: null, website: null, objects: [] });
  ev(L, 's3.created', { acct: C.A.id, n }); return { Location: C.region === 'us-east-1' ? '/' + n : `http://${n}.s3.amazonaws.com/` };
} });
def('s3api', 'HeadBucket', { a: 's3:ListBucket', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); return { BucketRegion: b.region, AccessPointAlias: false }; } });
def('s3api', 'GetBucketLocation', { a: 's3:GetBucketLocation', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); return { LocationConstraint: b.region === 'us-east-1' ? null : b.region }; } });
def('s3api', 'PutBucketVersioning', { a: 's3:PutBucketVersioning', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); const st = (p.versioningconfiguration || {}).Status; if (!['Enabled', 'Suspended'].includes(st)) fail('MalformedXML', 'The XML you provided was not well-formed or did not validate against our published schema'); b.versioning = st; ev(L, 's3.versioning', { n: b.name, st }); return ''; } });
def('s3api', 'GetBucketVersioning', { a: 's3:GetBucketVersioning', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); return b.versioning ? { Status: b.versioning } : ''; } });
def('s3api', 'PutPublicAccessBlock', { a: 's3:PutBucketPublicAccessBlock', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); const c = req(p, 'publicaccessblockconfiguration', 'public-access-block-configuration'); const bool = v => v === true || /^true$/i.test(String(v)); b.pab = { BlockPublicAcls: bool(c.BlockPublicAcls), IgnorePublicAcls: bool(c.IgnorePublicAcls), BlockPublicPolicy: bool(c.BlockPublicPolicy), RestrictPublicBuckets: bool(c.RestrictPublicBuckets) }; ev(L, 's3.pab', { n: b.name }); return ''; } });
def('s3api', 'GetPublicAccessBlock', { a: 's3:GetBucketPublicAccessBlock', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); if (!b.pab) fail('NoSuchPublicAccessBlockConfiguration', 'The public access block configuration was not found', 404); return { PublicAccessBlockConfiguration: b.pab }; } });
def('s3api', 'PutBucketPolicy', { a: 's3:PutBucketPolicy', r: (L, C, p) => {
  const b = ownBucket(L, C, req(p, 'bucket')); const doc = req(p, 'policy'); const e = policyErrors(doc, 'resource');
  if (e.length) fail('MalformedPolicy', e[0] === 'This policy contains invalid Json' ? 'Policies must be valid JSON and the first byte must be \'{\'' : e[0]);
  const d = parseDoc(doc); for (const s of arr(d.Statement)) for (const r of arr(s.Resource)) if (!r.startsWith(`arn:aws:s3:::${b.name}`)) fail('MalformedPolicy', 'Policy has invalid resource');
  if (b.pab && b.pab.BlockPublicPolicy && isPublicDoc(doc)) fail('AccessDenied', `User: ${C.P.arn} is not authorized to perform: s3:PutBucketPolicy on resource: "arn:aws:s3:::${b.name}" because public policies are blocked by the BlockPublicPolicy block public access setting.`, 403);
  b.policy = String(doc); ev(L, 's3.policy', { n: b.name }); return '';
} });
def('s3api', 'GetBucketPolicy', { a: 's3:GetBucketPolicy', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); if (!b.policy) fail('NoSuchBucketPolicy', 'The bucket policy does not exist', 404); return { Policy: JSON.stringify(parseDoc(b.policy)) }; } });
def('s3api', 'DeleteBucketPolicy', { a: 's3:DeleteBucketPolicy', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); b.policy = null; return ''; } });
def('s3api', 'GetBucketWebsite', { a: 's3:GetBucketWebsite', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); if (!b.website) fail('NoSuchWebsiteConfiguration', 'The specified bucket does not have a website configuration', 404); return { IndexDocument: { Suffix: b.website.index }, ErrorDocument: { Key: b.website.error } }; } });
def('s3api', 'GetBucketEncryption', { a: 's3:GetEncryptionConfiguration', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); return { ServerSideEncryptionConfiguration: { Rules: [{ ApplyServerSideEncryptionByDefault: b.kms ? { SSEAlgorithm: 'aws:kms', KMSMasterKeyID: b.kms } : { SSEAlgorithm: 'AES256' }, BucketKeyEnabled: !!b.kms }] } }; } });
def('s3api', 'ListObjectsV2', { a: 's3:ListBucket', r: (L, C, p) => { const b = ownBucket(L, C, req(p, 'bucket')); const pre = p.prefix || ''; const objs = b.objects.filter(o => o[0].startsWith(pre)); return { Contents: objs.map(o => ({ Key: o[0], LastModified: isoZ(o[2] || b.created), ETag: '"' + hex('etag' + o[0], 32) + '"', Size: o[1], StorageClass: 'STANDARD' })), Name: b.name, Prefix: pre, KeyCount: objs.length, MaxKeys: 1000, IsTruncated: false }; } });

// ===================================================================== KMS
const keyView = (k) => ({ AWSAccountId: k.acct, KeyId: k.id, Arn: k.arn, CreationDate: iso(k.created), Enabled: k.state === 'Enabled', Description: k.desc, KeyUsage: 'ENCRYPT_DECRYPT', KeyState: k.state, Origin: 'AWS_KMS', KeyManager: k.managed ? 'AWS' : 'CUSTOMER', CustomerMasterKeySpec: 'SYMMETRIC_DEFAULT', KeySpec: 'SYMMETRIC_DEFAULT', EncryptionAlgorithms: ['SYMMETRIC_DEFAULT'], MultiRegion: false, DeletionDate: k.deletion ? iso(k.deletion) : undefined });
X.view.keyView = keyView;
const keyAllows = (L, C, k, action) => { const who = { acct: C.P.acct, arn: C.P.arn, roleArn: C.P.roleArn }; return evalDocs([k.policy], action, k.arn, { 'aws:PrincipalArn': C.P.roleArn || C.P.arn, 'aws:PrincipalAccount': C.P.acct }, who).d === 'allow'; };
const needKey = (L, C, ref, action) => { const k = Q.key(L, C.A, ref, C.region); if (!k || k.region !== C.region) fail('NotFoundException', /^alias\//.test(String(ref)) ? `Alias arn:aws:kms:${C.region}:${C.A.id}:${ref} is not found.` : `Key 'arn:aws:kms:${C.region}:${C.A.id}:key/${ref}' does not exist`); if (k.acct !== C.A.id && action !== 'kms:DescribeKey') fail('AccessDeniedException', X.denyText(C.P, action, k.arn, { d: 'implicitDeny', by: 'resource' }).replace(/because no.*$/, 'because no resource-based policy allows the ' + action + ' action')); if (action && !keyAllows(L, C, k, action)) fail('AccessDeniedException', `User: ${C.P.arn} is not authorized to perform: ${action} on resource: ${k.arn} because no resource-based policy allows the ${action} action`); return k; };
def('kms', 'CreateKey', { a: 'kms:CreateKey', r: (L, C, p) => {
  const seed = 'key:' + C.A.id + ':' + C.A.kms.length + ':' + (p.description || ''); const id = uuid(seed);
  const k = { id, acct: C.A.id, arn: `arn:aws:kms:${C.region}:${C.A.id}:key/${id}`, desc: p.description || '', state: 'Enabled', created: L.clock, policy: p.policy ? String(p.policy) : defaultKeyPolicy(C.A.id), rotation: false, period: 365, aliases: [], region: C.region };
  if (p.policy) { const e = policyErrors(p.policy, 'resource'); if (e.length) fail('MalformedPolicyDocumentException', e[0]); }
  C.A.kms.push(k); ev(L, 'kms.created', { acct: C.A.id, id }); return { KeyMetadata: keyView(k) };
} });
def('kms', 'DescribeKey', { a: 'kms:DescribeKey', r: (L, C, p) => ({ KeyMetadata: keyView(needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:DescribeKey')) }) });
def('kms', 'ListKeys', { a: 'kms:ListKeys', r: (L, C) => ({ Keys: C.A.kms.filter(k => k.region === C.region).map(k => ({ KeyId: k.id, KeyArn: k.arn })), Truncated: false }) });
def('kms', 'ListAliases', { a: 'kms:ListAliases', r: (L, C) => ({ Aliases: [].concat(...C.A.kms.filter(k => k.region === C.region).map(k => k.aliases.map(a => ({ AliasName: a, AliasArn: `arn:aws:kms:${C.region}:${C.A.id}:${a}`, TargetKeyId: k.id, CreationDate: iso(k.created), LastUpdatedDate: iso(k.created) })))).concat([{ AliasName: 'alias/aws/s3', AliasArn: `arn:aws:kms:${C.region}:${C.A.id}:alias/aws/s3`, TargetKeyId: uuid('awss3' + C.A.id) }]) }) });
def('kms', 'CreateAlias', { a: 'kms:CreateAlias', r: (L, C, p) => { const n = req(p, 'aliasname', 'alias-name'); if (!/^alias\/[a-zA-Z0-9/_-]+$/.test(n)) fail('ValidationException', `1 validation error detected: Value '${n}' at 'aliasName' failed to satisfy constraint: Member must satisfy regular expression pattern: ^alias/[a-zA-Z0-9/_-]+$`); if (/^alias\/aws\//.test(n)) fail('NotAuthorizedException', 'Cannot create alias with prefix \'alias/aws/\''); if (C.A.kms.some(k => k.region === C.region && k.aliases.includes(n))) fail('AlreadyExistsException', `An alias with the name arn:aws:kms:${C.region}:${C.A.id}:${n} already exists`); const k = needKey(L, C, req(p, 'targetkeyid', 'target-key-id'), 'kms:CreateAlias'); k.aliases.push(n); ev(L, 'kms.alias', { n }); return ''; } });
def('kms', 'EnableKeyRotation', { a: 'kms:EnableKeyRotation', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:EnableKeyRotation'); if (/^alias\//.test(p.keyid)) fail('NotFoundException', `Invalid keyId ${p.keyid}`); const d = p.rotationperiodindays != null ? +p.rotationperiodindays : 365; if (d < 90 || d > 2560) fail('ValidationException', `1 validation error detected: Value '${d}' at 'rotationPeriodInDays' failed to satisfy constraint: Member must have value between 90 and 2560`); k.rotation = true; k.period = d; ev(L, 'kms.rotation', { id: k.id }); return ''; } });
def('kms', 'GetKeyRotationStatus', { a: 'kms:GetKeyRotationStatus', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:GetKeyRotationStatus'); return { KeyRotationEnabled: k.rotation, KeyId: k.arn, RotationPeriodInDays: k.rotation ? k.period : undefined, NextRotationDate: k.rotation ? iso(k.created + k.period * D) : undefined }; } });
def('kms', 'GetKeyPolicy', { a: 'kms:GetKeyPolicy', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:GetKeyPolicy'); return { Policy: k.policy, PolicyName: 'default' }; } });
def('kms', 'PutKeyPolicy', { a: 'kms:PutKeyPolicy', r: (L, C, p) => {
  const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:PutKeyPolicy'); const doc = req(p, 'policy'); if ((p.policyname || 'default') !== 'default') fail('ValidationException', 'Policy name must be default');
  const e = policyErrors(doc, 'resource'); if (e.length) fail('MalformedPolicyDocumentException', e[0] === 'This policy contains invalid Json' ? 'The new key policy will not allow you to update the key policy in the future.' : e[0]);
  const d = parseDoc(doc); for (const s of arr(d.Statement)) for (const a of [].concat(...arr(s.Principal && s.Principal.AWS).map(arr))) { const m = /^arn:aws:iam::([^:]+):/.exec(a); if (a !== '*' && (!m || !L.accts[m[1]])) fail('MalformedPolicyDocumentException', 'Policy contains a statement with one or more invalid principals.'); }
  if (!p.bypasspolicylockoutsafetycheck && evalDocs([doc], 'kms:PutKeyPolicy', k.arn, {}, { acct: C.P.acct, arn: C.P.arn, roleArn: C.P.roleArn }).d !== 'allow') fail('MalformedPolicyDocumentException', 'The new key policy will not allow you to update the key policy in the future.');
  k.policy = String(doc); ev(L, 'kms.policy', { id: k.id }); return '';
} });
def('kms', 'ScheduleKeyDeletion', { a: 'kms:ScheduleKeyDeletion', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:ScheduleKeyDeletion'); const d = p.pendingwindowindays != null ? +p.pendingwindowindays : 30; if (d < 7 || d > 30) fail('ValidationException', `1 validation error detected: Value '${d}' at 'pendingWindowInDays' failed to satisfy constraint: Member must have value between 7 and 30`); k.state = 'PendingDeletion'; k.deletion = L.clock + d * D; return { KeyId: k.arn, DeletionDate: iso(k.deletion), KeyState: 'PendingDeletion', PendingWindowInDays: d }; } });
def('kms', 'CancelKeyDeletion', { a: 'kms:CancelKeyDeletion', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:CancelKeyDeletion'); k.state = 'Disabled'; k.deletion = null; return { KeyId: k.arn }; } });
def('kms', 'EnableKey', { a: 'kms:EnableKey', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:EnableKey'); if (k.state === 'PendingDeletion') fail('KMSInvalidStateException', `${k.arn} is pending deletion.`); k.state = 'Enabled'; return ''; } });
def('kms', 'DisableKey', { a: 'kms:DisableKey', r: (L, C, p) => { const k = needKey(L, C, req(p, 'keyid', 'key-id'), 'kms:DisableKey'); k.state = 'Disabled'; return ''; } });

// ===================================================================== CloudTrail
// contrôle de livraison : la stratégie du compartiment (et de la clé KMS) doit autoriser le principal de service cloudtrail.amazonaws.com
function trailDelivery(L, t) {
  const r = Q.bucket(L, t.bucket); if (!r) return { ok: false, code: 'S3BucketDoesNotExistException', msg: `S3 bucket does not exist: ${t.bucket}`, err: 'NoSuchBucket' };
  const svc = { service: 'cloudtrail.amazonaws.com' }; const ctx = { 'aws:SourceArn': t.arn, 'aws:SourceAccount': t.owner, 's3:x-amz-acl': 'bucket-owner-full-control' };
  const pol = r.b.policy ? [r.b.policy] : [];
  const acl = evalDocs(pol, 's3:GetBucketAcl', s3Res(r.b.name), ctx, svc).d === 'allow';
  const pre = t.prefix ? t.prefix + '/' : '';
  const keys = [`${pre}AWSLogs/${t.owner}/CloudTrail/x`].concat(t.org ? [`${pre}AWSLogs/${L.org.id}/${PROD}/CloudTrail/x`] : []);
  const put = keys.every(k => evalDocs(pol, 's3:PutObject', s3Res(r.b.name, k), ctx, svc).d === 'allow');
  if (!acl || !put) return { ok: false, code: 'InsufficientS3BucketPolicyException', msg: `Incorrect S3 bucket policy is detected for bucket: ${t.bucket}`, err: 'AccessDenied' };
  if (t.kms) {
    const k = keyByArn(L, t.kms); if (!k || k.state !== 'Enabled') return { ok: false, code: 'KmsKeyNotFoundException', msg: `KMS key not found or not enabled: ${t.kms}`, err: 'KMS.NotFoundException' };
    const kctx = { 'aws:SourceArn': t.arn, 'aws:SourceAccount': t.owner, 'kms:EncryptionContext:aws:cloudtrail:arn': `arn:aws:cloudtrail:${REGION}:${t.owner}:trail/${t.name}` };
    if (evalDocs([k.policy], 'kms:GenerateDataKey', k.arn, kctx, svc).d !== 'allow' || evalDocs([k.policy], 'kms:DescribeKey', k.arn, kctx, svc).d !== 'allow') return { ok: false, code: 'InsufficientEncryptionPolicyException', msg: `Insufficient permissions to access S3 bucket ${t.bucket} or KMS key ${t.kms}.`, err: 'KMS.AccessDeniedException' };
  }
  return { ok: true, A: r.A, b: r.b };
}
X.trailDelivery = trailDelivery;
const keyByArn = (L, ref) => { const m = /^arn:aws:kms:([^:]+):(\d{12}):(key|alias)\/(.+)$/.exec(ref || ''); if (!m || !L.accts[m[2]]) return null; return Q.key(L, L.accts[m[2]], (m[3] === 'alias' ? 'alias/' : '') + m[4], m[1]); };
X.keyByArn = keyByArn;
function deliverLogs(L, t) {
  const r = trailDelivery(L, t); if (!r.ok) { t.lastError = r.err; return; }
  const d = new Date(L.clock); const ymd = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`; const stamp = d.toISOString().replace(/[-:]/g, '').slice(0, 13) + 'Z';
  const accts = t.org ? Object.keys(L.org.accounts) : [t.owner];
  for (const a of accts) {
    const base = t.org ? `AWSLogs/${L.org.id}/${a}` : `AWSLogs/${a}`;
    r.b.objects = r.b.objects.filter(o => !(o[0].startsWith(base + '/CloudTrail/') && o[2] < L.clock - 30 * MIN));
    r.b.objects.push([`${base}/CloudTrail/${REGION}/${ymd}/${a}_CloudTrail_${REGION}_${stamp}_${b36('obj' + a + L.clock, 16)}.json.gz`, 1800 + hash(a + L.clock) % 9000, L.clock]);
    if (t.validation && a === t.owner) r.b.objects.push([`${base}/CloudTrail-Digest/${REGION}/${ymd}/${a}_CloudTrail-Digest_${REGION}_${t.name}_${REGION}_${stamp}.json.gz`, 742, L.clock]);
  }
  if (r.b.objects.length > 40) r.b.objects = r.b.objects.slice(-40);
  t.lastDelivery = L.clock; t.lastError = null; if (t.validation) t.lastDigest = L.clock;
}
X.deliverLogs = deliverLogs;
const trailView = (L, t) => ({ Name: t.name, S3BucketName: t.bucket, S3KeyPrefix: t.prefix || undefined, IncludeGlobalServiceEvents: true, IsMultiRegionTrail: t.multi, HomeRegion: REGION, TrailARN: t.arn, LogFileValidationEnabled: t.validation, KmsKeyId: t.kms || undefined, HasCustomEventSelectors: false, HasInsightSelectors: false, IsOrganizationTrail: t.org });
X.view.trailView = trailView;
const needOwnTrail = (L, C, ref) => { const t = Q.trail(L, C.A, ref); if (!t || t.owner !== C.A.id) fail('TrailNotFoundException', `Unknown trail: arn:aws:cloudtrail:${C.region}:${C.A.id}:trail/${ref} for the user: ${C.A.id}`); return t; };
def('cloudtrail', 'CreateTrail', { a: 'cloudtrail:CreateTrail', r: (L, C, p) => {
  const name = req(p, 'name'), bucket = req(p, 's3bucketname', 's3-bucket-name');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,127}$/.test(name)) fail('InvalidTrailNameException', 'Trail name must starts with a letter or number.');
  if (C.A.trails.some(t => t.name === name)) fail('TrailAlreadyExistsException', `Trail ${name} already exists for customer: ${C.A.id}`);
  const org = !!p.isorganizationtrail;
  if (org) { if (!L.org || C.A.id !== L.org.mgmt) fail('NotOrganizationMasterAccountException', 'The request was rejected because the current account is not the management account of the organization.'); if (!L.org.svcAccess['cloudtrail.amazonaws.com']) fail('CloudTrailAccessNotEnabledException', 'This operation is not permitted because trusted access for AWS CloudTrail is not enabled in AWS Organizations. Enable trusted access, and then try again.'); if (L.org.feature !== 'ALL') fail('OrganizationNotInAllFeaturesModeException', 'This operation is not permitted when all features are not enabled in AWS Organizations.'); }
  let kms = p.kmskeyid || null;
  if (kms) { const k = /^arn:/.test(kms) ? keyByArn(L, kms) : Q.key(L, C.A, kms, C.region); if (!k) fail('KmsKeyNotFoundException', `KMS key not found: ${kms}`); kms = k.arn; }
  const t = { name, owner: C.A.id, arn: `arn:aws:cloudtrail:${C.region}:${C.A.id}:trail/${name}`, bucket, prefix: p.s3keyprefix || '', multi: !!p.ismultiregiontrail, org, validation: !!p.enablelogfilevalidation, kms, logging: false, created: L.clock, lastDelivery: null, startT: null, stopT: null };
  const d = trailDelivery(L, t); if (!d.ok) fail(d.code, d.msg);
  C.A.trails.push(t); ev(L, 'ct.created', { name, org }); ctLog(L, C.A.id, 'CreateTrail', C.P.user || C.P.role, { src: 'cloudtrail.amazonaws.com' });
  return trailView(L, t);
} });
def('cloudtrail', 'UpdateTrail', { a: 'cloudtrail:UpdateTrail', r: (L, C, p) => { const t = needOwnTrail(L, C, req(p, 'name')); const n = Object.assign({}, t); if (p.s3bucketname) n.bucket = p.s3bucketname; if (p.kmskeyid) { const k = /^arn:/.test(p.kmskeyid) ? keyByArn(L, p.kmskeyid) : Q.key(L, C.A, p.kmskeyid, C.region); if (!k) fail('KmsKeyNotFoundException', `KMS key not found: ${p.kmskeyid}`); n.kms = k.arn; } if (p.enablelogfilevalidation != null) n.validation = !!p.enablelogfilevalidation; if (p.ismultiregiontrail != null) n.multi = !!p.ismultiregiontrail; const d = trailDelivery(L, n); if (!d.ok) fail(d.code, d.msg); Object.assign(t, n); ctLog(L, C.A.id, 'UpdateTrail', C.P.user || C.P.role, { src: 'cloudtrail.amazonaws.com' }); return trailView(L, t); } });
def('cloudtrail', 'StartLogging', { a: 'cloudtrail:StartLogging', r: (L, C, p) => { const t = needOwnTrail(L, C, req(p, 'name')); t.logging = true; t.startT = L.clock; deliverLogs(L, t); ev(L, 'ct.start', { name: t.name }); ctLog(L, C.A.id, 'StartLogging', C.P.user || C.P.role, { src: 'cloudtrail.amazonaws.com' }); return ''; } });
def('cloudtrail', 'StopLogging', { a: 'cloudtrail:StopLogging', r: (L, C, p) => { const t = needOwnTrail(L, C, req(p, 'name')); t.logging = false; t.stopT = L.clock; ev(L, 'ct.stop', { name: t.name }); ctLog(L, C.A.id, 'StopLogging', C.P.user || C.P.role, { src: 'cloudtrail.amazonaws.com' }); return ''; } });
def('cloudtrail', 'DeleteTrail', { a: 'cloudtrail:DeleteTrail', r: (L, C, p) => { const t = needOwnTrail(L, C, req(p, 'name')); C.A.trails = C.A.trails.filter(x => x !== t); ctLog(L, C.A.id, 'DeleteTrail', C.P.user || C.P.role, { src: 'cloudtrail.amazonaws.com' }); return ''; } });
def('cloudtrail', 'DescribeTrails', { a: 'cloudtrail:DescribeTrails', r: (L, C, p) => ({ trailList: Q.visibleTrails(L, C.A).filter(t => !p.trailnamelist || arr(p.trailnamelist).includes(t.name) || arr(p.trailnamelist).includes(t.arn)).map(t => trailView(L, t)) }) });
def('cloudtrail', 'GetTrail', { a: 'cloudtrail:GetTrail', r: (L, C, p) => { const t = Q.trail(L, C.A, req(p, 'name')); if (!t) fail('TrailNotFoundException', `Unknown trail: arn:aws:cloudtrail:${C.region}:${C.A.id}:trail/${p.name} for the user: ${C.A.id}`); return { Trail: trailView(L, t) }; } });
def('cloudtrail', 'GetTrailStatus', { a: 'cloudtrail:GetTrailStatus', r: (L, C, p) => {
  const t = Q.trail(L, C.A, req(p, 'name')); if (!t) fail('TrailNotFoundException', `Unknown trail: arn:aws:cloudtrail:${C.region}:${C.A.id}:trail/${p.name} for the user: ${C.A.id}`);
  const o = { IsLogging: t.logging };
  if (t.lastDelivery) { o.LatestDeliveryTime = iso(t.lastDelivery); o.LatestDeliveryAttemptTime = isoZ(t.lastDelivery).replace('+00:00', 'Z'); o.LatestDeliveryAttemptSucceeded = isoZ(t.lastDelivery).replace('+00:00', 'Z'); }
  if (t.lastDigest) o.LatestDigestDeliveryTime = iso(t.lastDigest);
  if (t.lastError) o.LatestDeliveryError = t.lastError;
  if (t.startT) o.StartLoggingTime = iso(t.startT); if (t.stopT) o.StopLoggingTime = iso(t.stopT);
  o.TimeLoggingStarted = t.startT ? isoZ(t.startT).replace('+00:00', 'Z') : undefined; o.TimeLoggingStopped = t.stopT ? isoZ(t.stopT).replace('+00:00', 'Z') : undefined;
  return o;
} });
def('cloudtrail', 'LookupEvents', { a: 'cloudtrail:LookupEvents', r: (L, C, p) => {
  const la = arr(p.lookupattributes)[0]; let evs = C.A.ct.filter(e => X.ctRegion(e) === C.region);
  if (la) { const k = la.AttributeKey, v = la.AttributeValue; evs = evs.filter(e => k === 'EventName' ? e.name === v : k === 'Username' ? e.user === v : k === 'EventSource' ? e.src === v : k === 'ReadOnly' ? v === 'false' : true); }
  evs = evs.slice().reverse().slice(0, +(p.maxresults || 50));
  ev(L, 'ct.lookup', { acct: C.A.id, attr: la ? la.AttributeValue : null, region: C.region });
  return { Events: evs.map(e => ({ EventId: e.id, EventName: e.name, ReadOnly: 'false', AccessKeyId: e.key || 'ASIA' + b36('asia' + e.user, 16).toUpperCase(), EventTime: iso(e.t), EventSource: e.src, Username: e.user, Resources: e.res ? [{ ResourceType: e.res[0], ResourceName: e.res[1] }] : [], CloudTrailEvent: JSON.stringify({ eventVersion: '1.11', userIdentity: { type: e.utype || 'AssumedRole', principalId: 'AROA' + b36('p' + e.user, 17).toUpperCase() + ':' + e.user, arn: e.arn || `arn:aws:sts::${C.A.id}:assumed-role/${e.user}`, accountId: C.A.id }, eventTime: isoZ(e.t).replace('+00:00', 'Z'), eventSource: e.src, eventName: e.name, awsRegion: e.region || REGION, sourceIPAddress: e.ip || '203.0.113.10', userAgent: 'aws-cli/2.43.8 md/awscrt#0.28.4 ua/2.1 os/linux#6.12.57+deb13-amd64 md/arch#x86_64 lang/python#3.13.11 md/pyimpl#CPython', requestParameters: e.detail ? { detail: e.detail } : null, responseElements: null, readOnly: false, eventType: 'AwsApiCall', managementEvent: true, recipientAccountId: C.A.id, eventCategory: 'Management' }) })) };
} });

// ===================================================================== GuardDuty (administrateur délégué de l'organisation)
const detId = acct => hex('det:' + acct, 32);
const ensureDetector = (L, A) => { if (!A.gd.detector) A.gd.detector = { id: detId(A.id), status: 'ENABLED', created: L.clock, features: { CLOUD_TRAIL: 'ENABLED', DNS_LOGS: 'ENABLED', FLOW_LOGS: 'ENABLED', S3_DATA_EVENTS: 'DISABLED', EKS_AUDIT_LOGS: 'DISABLED', EBS_MALWARE_PROTECTION: 'DISABLED', RDS_LOGIN_EVENTS: 'DISABLED', RUNTIME_MONITORING: 'DISABLED', LAMBDA_NETWORK_LOGS: 'DISABLED' } }; else A.gd.detector.status = 'ENABLED'; return A.gd.detector; };
X.ensureDetector = ensureDetector;
const gdAdminOf = L => Q.gdAdmin(L);
const needDet = (L, C, id) => { const d = C.A.gd.detector; if (!d || (id && d.id !== id)) fail('BadRequestException', `The request is rejected because the input detectorId is not owned by the current account.`); return d; };
const needGdAdmin = (L, C) => { if (gdAdminOf(L) !== C.A.id) fail('BadRequestException', 'The request is rejected because the current account is not the delegated administrator account of the organization.'); };
// constats générés quand un détecteur actif « voit » une activité anormale
function gdScan(L) {
  for (const A of Object.values(L.accts)) {
    const d = A.gd.detector; if (!d || d.status !== 'ENABLED') continue;
    for (const i of A.ec2.instances) {
      if (i.state !== 'running' || (i.region || REGION) !== REGION) continue;
      if (i.miner) addFinding(L, A, { type: 'CryptoCurrency:EC2/BitcoinTool.B!DNS', sev: 8, inst: i, title: `EC2 instance ${i.id} is querying a domain name associated with Bitcoin-related activity.`, desc: `EC2 instance ${i.id} is querying a domain name that is associated with Bitcoin-related activity. If this is unexpected, your instance may be compromised.`, domain: 'xmr.pool.minergate.com' });
      if (i.pubIp && A.ec2.sgs.some(s => i.sgs.includes(s.id) && s.in.some(r => r.src === '0.0.0.0/0' && r.from <= 443 && r.to >= 443))) addFinding(L, A, { type: 'Recon:EC2/PortProbeUnprotectedPort', sev: 2, inst: i, title: `Unprotected port on EC2 instance ${i.id} is being probed.`, desc: `EC2 instance ${i.id} has an unprotected port 443 which is being probed by a known malicious host.`, port: 443 });
    }
  }
}
X.gdScan = gdScan;
function addFinding(L, A, f) {
  if (A.gd.findings.some(x => x.type === f.type && x.res === f.inst.id)) return;
  A.gd.findings.push({ id: hex('fd:' + A.id + f.type + f.inst.id, 32), type: f.type, sev: f.sev, res: f.inst.id, inst: { id: f.inst.id, type: f.inst.type, az: f.inst.az, tags: f.inst.tags }, title: f.title, desc: f.desc, t: L.clock - 9 * MIN, last: L.clock, count: f.sev >= 7 ? 37 : 4, archived: false, domain: f.domain, port: f.port });
  ev(L, 'gd.finding', { acct: A.id, type: f.type });
}
const findingView = (L, A, f) => ({ AccountId: A.id, Arn: `arn:aws:guardduty:${REGION}:${A.id}:detector/${A.gd.detector.id}/finding/${f.id}`, CreatedAt: isoZ(f.t).replace('+00:00', 'Z'), Description: f.desc, Id: f.id, Partition: 'aws', Region: REGION, Resource: { ResourceType: 'Instance', InstanceDetails: { InstanceId: f.inst.id, InstanceType: f.inst.type, AvailabilityZone: f.inst.az, Tags: Object.entries(f.inst.tags || {}).map(([Key, Value]) => ({ Key, Value })) } }, SchemaVersion: '2.0', Service: { Archived: f.archived, Count: f.count, DetectorId: A.gd.detector.id, EventFirstSeen: isoZ(f.t).replace('+00:00', 'Z'), EventLastSeen: isoZ(f.last).replace('+00:00', 'Z'), ServiceName: 'guardduty', Action: f.domain ? { ActionType: 'DNS_REQUEST', DnsRequestAction: { Domain: f.domain, Protocol: 'UDP', Blocked: false } } : { ActionType: 'PORT_PROBE', PortProbeAction: { Blocked: false, PortProbeDetails: [{ LocalPortDetails: { Port: f.port, PortName: 'HTTPS' }, RemoteIpDetails: { IpAddressV4: '198.51.100.23', Country: { CountryName: 'Unknown' } } }] } } }, Severity: f.sev, Title: f.title, Type: f.type, UpdatedAt: isoZ(f.last).replace('+00:00', 'Z') });
X.view.findingView = findingView;
X.gdVisible = (L, A) => { const admin = gdAdminOf(L); const accts = admin === A.id ? Object.values(L.accts).filter(x => x.gd.detector && (x.id === A.id || (x.gd.detector.master === A.id))) : [A]; return [].concat(...accts.filter(x => x.gd.detector).map(x => x.gd.findings.map(f => ({ A: x, f })))); };
def('guardduty', 'ListDetectors', { a: 'guardduty:ListDetectors', r: (L, C) => ({ DetectorIds: C.region === REGION && C.A.gd.detector ? [C.A.gd.detector.id] : [] }) });
def('guardduty', 'CreateDetector', { a: 'guardduty:CreateDetector', r: (L, C) => { if (C.region !== REGION) return { DetectorId: hex('det:' + C.A.id + C.region, 32) }; if (C.A.gd.detector) fail('BadRequestException', 'The request is rejected because a detector already exists for the current account.'); const d = ensureDetector(L, C.A); gdScan(L); return { DetectorId: d.id }; } });
def('guardduty', 'GetDetector', { a: 'guardduty:GetDetector', r: (L, C, p) => { const d = needDet(L, C, req(p, 'detectorid', 'detector-id')); return { CreatedAt: isoZ(d.created).replace('+00:00', 'Z'), FindingPublishingFrequency: 'SIX_HOURS', ServiceRole: `arn:aws:iam::${C.A.id}:role/aws-service-role/guardduty.amazonaws.com/AWSServiceRoleForAmazonGuardDuty`, Status: d.status, UpdatedAt: isoZ(L.clock).replace('+00:00', 'Z'), Features: Object.entries(d.features).map(([Name, Status]) => ({ Name, Status, UpdatedAt: isoZ(L.clock).replace('+00:00', 'Z') })) }; } });
def('guardduty', 'EnableOrganizationAdminAccount', { a: 'guardduty:EnableOrganizationAdminAccount', r: (L, C, p) => {
  needMgmt(L, C); const id = req(p, 'adminaccountid', 'admin-account-id');
  if (!L.org.accounts[id]) fail('BadRequestException', 'The request is rejected because the account is not a member of the organization.');
  if (id === L.org.mgmt) fail('BadRequestException', 'The request is rejected because the management account cannot be the delegated administrator.');
  if (gdAdminOf(L) && gdAdminOf(L) !== id) fail('BadRequestException', 'The request is rejected because an organization admin account is already enabled.');
  if (!L.org.delegated.some(d => d.svc === 'guardduty.amazonaws.com')) L.org.delegated.push({ acct: id, svc: 'guardduty.amazonaws.com', t: L.clock });
  L.org.svcAccess['guardduty.amazonaws.com'] = L.clock; L.org.svcAccess['malware-protection.guardduty.amazonaws.com'] = L.clock;
  ensureDetector(L, L.accts[id]); ev(L, 'gd.admin', { acct: id }); ctLog(L, C.A.id, 'EnableOrganizationAdminAccount', C.P.user || C.P.role, { src: 'guardduty.amazonaws.com' }); return '';
} });
def('guardduty', 'ListOrganizationAdminAccounts', { a: 'guardduty:ListOrganizationAdminAccounts', r: (L, C) => { needMgmt(L, C); const a = gdAdminOf(L); return { AdminAccounts: a ? [{ AdminAccountId: a, AdminStatus: 'ENABLED' }] : [] }; } });
const enableMember = (L, admin, id) => { const A = L.accts[id]; if (!A || id === admin) return; const d = ensureDetector(L, A); d.master = admin; if (L.gdOrg.s3) d.features.S3_DATA_EVENTS = 'ENABLED'; };
X.gdEnableMember = enableMember;
def('guardduty', 'UpdateOrganizationConfiguration', { a: 'guardduty:UpdateOrganizationConfiguration', r: (L, C, p) => {
  needDet(L, C, req(p, 'detectorid', 'detector-id')); needGdAdmin(L, C);
  const ae = p.autoenableorganizationmembers || (p.autoenable === true ? 'NEW' : p.autoenable === false ? 'NONE' : null);
  if (ae && !['NEW', 'ALL', 'NONE'].includes(ae)) fail('BadRequestException', `The request is rejected because the input autoEnableOrganizationMembers has an invalid value: ${ae}.`);
  if (ae) L.gdOrg.autoEnable = ae;
  for (const f of arr(p.features)) if (f.Name === 'S3_DATA_EVENTS') L.gdOrg.s3 = f.AutoEnable === 'ALL' || f.AutoEnable === 'NEW';
  const da = p.datasources && p.datasources.S3Logs; if (da) L.gdOrg.s3 = /true/i.test(String(da.AutoEnable));
  if (L.gdOrg.s3) C.A.gd.detector.features.S3_DATA_EVENTS = 'ENABLED';
  if (L.gdOrg.autoEnable === 'ALL') for (const id of Object.keys(L.org.accounts)) enableMember(L, C.A.id, id);
  for (const A of Object.values(L.accts)) if (A.gd.detector && A.gd.detector.master === C.A.id && L.gdOrg.s3 && (L.gdOrg.autoEnable === 'ALL')) A.gd.detector.features.S3_DATA_EVENTS = 'ENABLED';
  gdScan(L); ev(L, 'gd.orgconf', { ae: L.gdOrg.autoEnable, s3: L.gdOrg.s3 }); return '';
} });
def('guardduty', 'DescribeOrganizationConfiguration', { a: 'guardduty:DescribeOrganizationConfiguration', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); needGdAdmin(L, C); return { AutoEnable: L.gdOrg.autoEnable !== 'NONE', AutoEnableOrganizationMembers: L.gdOrg.autoEnable, MemberAccountLimitReached: false, Features: [{ Name: 'S3_DATA_EVENTS', AutoEnable: L.gdOrg.s3 ? L.gdOrg.autoEnable === 'NONE' ? 'NEW' : L.gdOrg.autoEnable : 'NONE' }, { Name: 'EKS_AUDIT_LOGS', AutoEnable: 'NONE' }, { Name: 'EBS_MALWARE_PROTECTION', AutoEnable: 'NONE' }, { Name: 'RDS_LOGIN_EVENTS', AutoEnable: 'NONE' }, { Name: 'RUNTIME_MONITORING', AutoEnable: 'NONE' }, { Name: 'LAMBDA_NETWORK_LOGS', AutoEnable: 'NONE' }] }; } });
def('guardduty', 'CreateMembers', { a: 'guardduty:CreateMembers', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); needGdAdmin(L, C); const un = []; for (const d of arr(p.accountdetails)) { if (!L.org.accounts[d.AccountId]) un.push({ AccountId: d.AccountId, Result: 'The request is rejected because the account is not a member of the organization.' }); else enableMember(L, C.A.id, d.AccountId); } gdScan(L); return { UnprocessedAccounts: un }; } });
def('guardduty', 'ListMembers', { a: 'guardduty:ListMembers', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); return { Members: Object.keys(L.org ? L.org.accounts : {}).filter(id => id !== C.A.id && gdAdminOf(L) === C.A.id).map(id => { const A = L.accts[id]; const d = A.gd.detector; const m = d && d.master === C.A.id; return { AccountId: id, DetectorId: m ? d.id : undefined, MasterId: C.A.id, AdministratorId: C.A.id, Email: A.email, RelationshipStatus: m ? 'Enabled' : 'Created', InvitedAt: undefined, UpdatedAt: isoZ(L.clock).replace('+00:00', 'Z') }; }).filter(m => p.onlyassociated === 'false' || m.RelationshipStatus === 'Enabled' || p.onlyassociated == null) }; } });
def('guardduty', 'ListFindings', { a: 'guardduty:ListFindings', r: (L, C, p) => {
  needDet(L, C, req(p, 'detectorid', 'detector-id')); let list = X.gdVisible(L, C.A);
  const crit = (p.findingcriteria || {}).Criterion || {}; const arch = crit['service.archived']; if (arch && arch.Eq) list = list.filter(x => String(x.f.archived) === String(arr(arch.Eq)[0])); else list = list.filter(x => !x.f.archived);
  const sev = crit.severity; if (sev && sev.Gte != null) list = list.filter(x => x.f.sev >= +sev.Gte); if (sev && sev.GreaterThanOrEqual != null) list = list.filter(x => x.f.sev >= +sev.GreaterThanOrEqual);
  const acct = crit.accountId; if (acct && acct.Eq) list = list.filter(x => arr(acct.Eq).includes(x.A.id));
  return { FindingIds: list.map(x => x.f.id) };
} });
def('guardduty', 'GetFindings', { a: 'guardduty:GetFindings', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); const ids = arr(req(p, 'findingids', 'finding-ids')); return { Findings: X.gdVisible(L, C.A).filter(x => ids.includes(x.f.id)).map(x => findingView(L, x.A, x.f)) }; } });
def('guardduty', 'ArchiveFindings', { a: 'guardduty:ArchiveFindings', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); const ids = arr(req(p, 'findingids', 'finding-ids')); for (const x of X.gdVisible(L, C.A)) if (ids.includes(x.f.id)) { x.f.archived = true; ev(L, 'gd.archived', { type: x.f.type }); } return ''; } });
def('guardduty', 'UnarchiveFindings', { a: 'guardduty:UnarchiveFindings', r: (L, C, p) => { needDet(L, C, req(p, 'detectorid', 'detector-id')); const ids = arr(req(p, 'findingids', 'finding-ids')); for (const x of X.gdVisible(L, C.A)) if (ids.includes(x.f.id)) x.f.archived = false; return ''; } });

// ===================================================================== EC2
const tagList = t => Object.entries(t || {}).map(([Key, Value]) => ({ Key, Value }));
const filt = (list, filters, getters) => { for (const f of arr(filters)) { const n = f.Name; const vals = arr(f.Values).map(String); const g = /^tag:/.test(n) ? (o => (o.tags || {})[n.slice(4)]) : getters[n]; if (!g) fail('InvalidParameterValue', `The filter '${n}' is invalid`); list = list.filter(o => { const v = arr(g(o)).map(String); return v.some(x => vals.some(p => wild(p, x))); }); } return list; };
const permView = rules => { const out = []; for (const r of rules) { let p = out.find(x => x.IpProtocol === r.proto && x.FromPort === (r.proto === '-1' ? undefined : r.from) && x.ToPort === (r.proto === '-1' ? undefined : r.to)); if (!p) { p = { IpProtocol: r.proto, IpRanges: [], Ipv6Ranges: [], PrefixListIds: [], UserIdGroupPairs: [] }; if (r.proto !== '-1') { p.FromPort = r.from; p.ToPort = r.to; } out.push(p); } if (/^sg-/.test(r.src)) p.UserIdGroupPairs.push(Object.assign({ GroupId: r.src, UserId: '' }, r.desc ? { Description: r.desc } : {})); else p.IpRanges.push(r.desc ? { CidrIp: r.src, Description: r.desc } : { CidrIp: r.src }); } return out; };
const sgView = (A, s) => ({ GroupId: s.id, IpPermissionsEgress: permView(s.out), Tags: s.name === 'default' ? undefined : tagList(s.tags), VpcId: s.vpc, SecurityGroupArn: `arn:aws:ec2:${REGION}:${A.id}:security-group/${s.id}`, OwnerId: A.id, GroupName: s.name, Description: s.desc, IpPermissions: permView(s.in).map(p => (p.UserIdGroupPairs.forEach(u => { u.UserId = A.id; }), p)) });
const instView = (A, i) => { const sn = Q.subnet(A, i.subnet); const o = { Architecture: /^[a-z]\d+g/.test(i.type) ? 'arm64' : 'x86_64', BlockDeviceMappings: [{ DeviceName: '/dev/xvda', Ebs: { AttachTime: isoZ(i.launched), DeleteOnTermination: true, Status: 'attached', VolumeId: 'vol-0' + hex('vol' + i.id, 16) } }], ClientToken: '', EbsOptimized: true, EnaSupport: true, Hypervisor: 'xen', NetworkInterfaces: [], RootDeviceName: '/dev/xvda', RootDeviceType: 'ebs', SecurityGroups: i.sgs.map(g => ({ GroupId: g, GroupName: (Q.sg(A, g) || { name: '?' }).name })), Tags: tagList(Object.assign({}, i.tags, i.asg ? { 'aws:autoscaling:groupName': i.asg } : {})), VirtualizationType: 'hvm', MetadataOptions: { State: 'applied', HttpTokens: i.imds, HttpPutResponseHopLimit: 2, HttpEndpoint: 'enabled', InstanceMetadataTags: 'disabled' }, InstanceId: i.id, ImageId: i.ami, State: { Code: { running: 16, stopped: 80, terminated: 48, stopping: 64, 'shutting-down': 32, pending: 0 }[i.state], Name: i.state }, PrivateDnsName: `ip-${String(i.privIp).replace(/\./g, '-')}.${i.region || REGION}.compute.internal`, PrivateIpAddress: i.privIp, InstanceType: i.type, LaunchTime: isoZ(i.launched), Placement: { AvailabilityZone: i.az, GroupName: '', Tenancy: 'default' }, Monitoring: { State: 'disabled' }, SubnetId: i.subnet, VpcId: i.vpc }; if (i.pubIp && i.state === 'running') { o.PublicIpAddress = i.pubIp; o.PublicDnsName = `ec2-${i.pubIp.replace(/\./g, '-')}.${i.region === 'us-east-1' ? 'compute-1' : (i.region || REGION) + '.compute'}.amazonaws.com`; } void sn; return o; };
X.view.instView = instView; X.view.sgView = sgView;
const subnetView = (A, s) => { const k = cidr(s.cidr); const used = A.ec2.instances.filter(i => i.subnet === s.id && i.state !== 'terminated').length; return { AvailabilityZone: s.az, AvailabilityZoneId: (AZS.find(z => z[0] === s.az) || [])[1], AvailableIpAddressCount: k.size - 5 - used, CidrBlock: s.cidr, DefaultForAz: false, MapPublicIpOnLaunch: s.mapPublic, State: 'available', SubnetId: s.id, VpcId: s.vpc, OwnerId: A.id, SubnetArn: `arn:aws:ec2:${REGION}:${A.id}:subnet/${s.id}`, Tags: tagList(s.tags) }; };
const regional = (C, list) => list.filter(o => (o.region || REGION) === C.region);
def('ec2', 'DescribeVpcs', { a: 'ec2:DescribeVpcs', r: (L, C, p) => { let l = regional(C, C.A.ec2.vpcs); if (p.vpcids) { const ids = arr(p.vpcids); l = l.filter(v => ids.includes(v.id)); } l = filt(l, p.filters, { 'vpc-id': v => v.id, 'cidr': v => v.cidr, 'cidr-block-association.cidr-block': v => v.cidr, 'state': () => 'available', 'is-default': () => 'false' }); return { Vpcs: l.map(v => ({ CidrBlock: v.cidr, DhcpOptionsId: 'dopt-0' + hex('dopt' + v.id, 16), State: 'available', VpcId: v.id, OwnerId: C.A.id, InstanceTenancy: 'default', IsDefault: false, Tags: tagList(v.tags) })) }; } });
def('ec2', 'DescribeSubnets', { a: 'ec2:DescribeSubnets', r: (L, C, p) => { let l = C.region === REGION ? C.A.ec2.subnets : []; if (p.subnetids) { const ids = arr(p.subnetids); const miss = ids.find(id => !l.some(s => s.id === id)); if (miss) fail('InvalidSubnetID.NotFound', `The subnet ID '${miss}' does not exist`); l = l.filter(s => ids.includes(s.id)); } l = filt(l, p.filters, { 'vpc-id': s => s.vpc, 'subnet-id': s => s.id, 'availability-zone': s => s.az, 'cidr-block': s => s.cidr, 'map-public-ip-on-launch': s => String(s.mapPublic) }); return { Subnets: l.map(s => subnetView(C.A, s)) }; } });
def('ec2', 'DescribeSecurityGroups', { a: 'ec2:DescribeSecurityGroups', r: (L, C, p) => { let l = C.region === REGION ? C.A.ec2.sgs : []; if (p.groupids) { const ids = arr(p.groupids); const miss = ids.find(id => !l.some(s => s.id === id)); if (miss) fail('InvalidGroup.NotFound', `The security group '${miss}' does not exist`); l = l.filter(s => ids.includes(s.id)); } if (p.groupnames) { const ns = arr(p.groupnames); fail('VPCIdNotSpecified', 'No default VPC for this user'); void ns; } l = filt(l, p.filters, { 'group-name': s => s.name, 'group-id': s => s.id, 'vpc-id': s => s.vpc, 'ip-permission.from-port': s => s.in.map(r => String(r.from)), 'ip-permission.cidr': s => s.in.map(r => r.src) }); return { SecurityGroups: l.map(s => sgView(C.A, s)) }; } });
def('ec2', 'DescribeInstances', { a: 'ec2:DescribeInstances', r: (L, C, p) => { let l = regional(C, C.A.ec2.instances).filter(i => i.state !== 'terminated' || L.clock - (i.termT || 0) < H); if (p.instanceids) { const ids = arr(p.instanceids); const miss = ids.find(id => !l.some(i => i.id === id)); if (miss) fail('InvalidInstanceID.NotFound', `The instance ID '${miss}' does not exist`); l = l.filter(i => ids.includes(i.id)); } l = filt(l, p.filters, { 'instance-state-name': i => i.state, 'instance-id': i => i.id, 'vpc-id': i => i.vpc, 'subnet-id': i => i.subnet, 'availability-zone': i => i.az, 'instance-type': i => i.type, 'instance.group-id': i => i.sgs, 'private-ip-address': i => i.privIp }); return { Reservations: l.map(i => ({ ReservationId: 'r-0' + hex('res' + i.id, 16), OwnerId: C.A.id, Groups: [], Instances: [instView(C.A, i)] })) }; } });
def('ec2', 'DescribeAvailabilityZones', { a: 'ec2:DescribeAvailabilityZones', r: (L, C) => ({ AvailabilityZones: (C.region === REGION ? AZS : [[C.region + 'a', 'use1-az1'], [C.region + 'b', 'use1-az2'], [C.region + 'c', 'use1-az4']]).map(([n, id]) => ({ OptInStatus: 'opt-in-not-required', Messages: [], RegionName: C.region, ZoneName: n, ZoneId: id, GroupName: C.region, NetworkBorderGroup: C.region, ZoneType: 'availability-zone', GroupLongName: X.regionName(C.region), State: 'available' })) }) });
def('ec2', 'DescribeRegions', { a: 'ec2:DescribeRegions', r: () => ({ Regions: REGIONS.map(([r]) => ({ OptInStatus: 'opt-in-not-required', RegionName: r, Endpoint: `ec2.${r}.amazonaws.com` })) }) });
const sgRule = (L, C, p) => {
  const g = Q.sg(C.A, req(p, 'groupid', 'group-id')); if (!g) fail('InvalidGroup.NotFound', `The security group '${p.groupid}' does not exist`);
  let rules = [];
  if (p.ippermissions) for (const ip of arr(p.ippermissions)) { const proto = String(ip.IpProtocol); for (const r of arr(ip.IpRanges)) rules.push({ proto, from: proto === '-1' ? null : +ip.FromPort, to: proto === '-1' ? null : +ip.ToPort, src: r.CidrIp, desc: r.Description }); for (const u of arr(ip.UserIdGroupPairs)) rules.push({ proto, from: +ip.FromPort, to: +ip.ToPort, src: u.GroupId, desc: u.Description }); }
  else { const proto = req(p, 'protocol'); const pr = proto === 'all' || proto === '-1' ? '-1' : proto; let from = null, to = null; if (pr !== '-1') { const port = String(req(p, 'port')); const m = /^(-?\d+)(?:-(\d+))?$/.exec(port); if (!m) fail('InvalidParameterValue', `Invalid value '${port}' for portRange.`); from = +m[1]; to = m[2] ? +m[2] : +m[1]; } const src = p.cidr || p.sourcegroup; if (!src) fail('MissingParameter', 'The request must contain the parameter ipPermissions'); if (p.sourcegroup && !Q.sg(C.A, p.sourcegroup)) fail('InvalidGroup.NotFound', `The security group '${p.sourcegroup}' does not exist`); if (p.cidr && !cidr(p.cidr)) fail('InvalidParameterValue', `CIDR block ${p.cidr} is malformed`); rules.push({ proto: pr, from, to, src: p.cidr ? cidr(p.cidr).str : p.sourcegroup }); }
  return { g, rules };
};
const sameRule = (a, b) => a.proto === b.proto && a.from === b.from && a.to === b.to && a.src === b.src;
def('ec2', 'AuthorizeSecurityGroupIngress', { a: 'ec2:AuthorizeSecurityGroupIngress', r: (L, C, p) => { const { g, rules } = sgRule(L, C, p); for (const r of rules) if (g.in.some(x => sameRule(x, r))) fail('InvalidPermission.Duplicate', `the specified rule "peer: ${r.src}, ${r.proto === '-1' ? 'ALL' : r.proto.toUpperCase()}, from port: ${r.from}, to port: ${r.to}, ALLOW" already exists`); g.in.push(...rules); ev(L, 'ec2.sg.in', { g: g.id }); return { Return: true, SecurityGroupRules: rules.map(r => ({ SecurityGroupRuleId: 'sgr-0' + hex('sgr' + g.id + r.src + r.from, 16), GroupId: g.id, GroupOwnerId: C.A.id, IsEgress: false, IpProtocol: r.proto, FromPort: r.from == null ? -1 : r.from, ToPort: r.to == null ? -1 : r.to, CidrIpv4: /^sg-/.test(r.src) ? undefined : r.src, ReferencedGroupInfo: /^sg-/.test(r.src) ? { GroupId: r.src, UserId: C.A.id } : undefined, SecurityGroupRuleArn: `arn:aws:ec2:${REGION}:${C.A.id}:security-group-rule/sgr-0${hex('sgr' + g.id + r.src + r.from, 16)}` })) }; } });
def('ec2', 'RevokeSecurityGroupIngress', { a: 'ec2:RevokeSecurityGroupIngress', r: (L, C, p) => { const { g, rules } = sgRule(L, C, p); const unknown = rules.filter(r => !g.in.some(x => sameRule(x, r))); if (unknown.length) return { Return: false, UnknownIpPermissions: permView(unknown) }; g.in = g.in.filter(x => !rules.some(r => sameRule(x, r))); ev(L, 'ec2.sg.revoke', { g: g.id }); return { Return: true }; } });
const ltData = (L, C, d) => { if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { fail('InvalidParameterValue', 'Error parsing parameter \'--launch-template-data\': Invalid JSON: ' + e.message); } } if (!d || typeof d !== 'object') fail('MissingParameter', 'The request must contain the parameter LaunchTemplateData'); const allowed = ['ImageId', 'InstanceType', 'SecurityGroupIds', 'IamInstanceProfile', 'MetadataOptions', 'UserData', 'TagSpecifications', 'KeyName', 'BlockDeviceMappings', 'Monitoring', 'NetworkInterfaces', 'EbsOptimized']; for (const k of Object.keys(d)) if (!allowed.includes(k)) fail('ParamValidation', `Parameter validation failed:\nUnknown parameter in LaunchTemplateData: "${k}", must be one of: ${allowed.join(', ')}`); if (d.MetadataOptions && d.MetadataOptions.HttpTokens && !['optional', 'required'].includes(d.MetadataOptions.HttpTokens)) fail('InvalidParameterValue', `Value (${d.MetadataOptions.HttpTokens}) for parameter httpTokens is invalid.`); return d; };
const ltView = (A, t) => ({ CreateTime: isoZ(t.created), CreatedBy: `arn:aws:sts::${A.id}:assumed-role/AWSReservedSSO_AuroraAdmin/quentin.lemaire@aurora-sport.fr`, DefaultVersionNumber: t.def, LatestVersionNumber: t.versions.length, LaunchTemplateId: t.id, LaunchTemplateName: t.name });
def('ec2', 'CreateLaunchTemplate', { a: 'ec2:CreateLaunchTemplate', r: (L, C, p) => { const n = req(p, 'launchtemplatename', 'launch-template-name'); if (C.A.ec2.lts.some(t => t.name === n)) fail('InvalidLaunchTemplateName.AlreadyExistsException', `Launch template name already in use.`); const d = ltData(L, C, req(p, 'launchtemplatedata', 'launch-template-data')); const t = { id: 'lt-0' + hex('lt' + C.A.id + n, 16), name: n, created: L.clock, def: 1, versions: [{ n: 1, data: d, desc: p.versiondescription || '' }] }; C.A.ec2.lts.push(t); ev(L, 'ec2.lt', { n }); return { LaunchTemplate: ltView(C.A, t) }; } });
def('ec2', 'CreateLaunchTemplateVersion', { a: 'ec2:CreateLaunchTemplateVersion', r: (L, C, p) => { const t = Q.lt(C.A, p.launchtemplatename || p.launchtemplateid); if (!t) fail('InvalidLaunchTemplateName.NotFoundException', 'The specified launch template, with template name ' + (p.launchtemplatename || p.launchtemplateid) + ', does not exist.'); let base = {}; if (p.sourceversion) { const v = t.versions[(p.sourceversion === '$Latest' ? t.versions.length : +p.sourceversion) - 1]; if (v) base = clone(v.data); } const d = Object.assign(base, ltData(L, C, req(p, 'launchtemplatedata', 'launch-template-data'))); const v = { n: t.versions.length + 1, data: d, desc: p.versiondescription || '' }; t.versions.push(v); ev(L, 'ec2.lt', { n: t.name }); return { LaunchTemplateVersion: { LaunchTemplateId: t.id, LaunchTemplateName: t.name, VersionNumber: v.n, VersionDescription: v.desc, CreateTime: isoZ(L.clock), DefaultVersion: false, LaunchTemplateData: d } }; } });
def('ec2', 'ModifyLaunchTemplate', { a: 'ec2:ModifyLaunchTemplate', r: (L, C, p) => { const t = Q.lt(C.A, p.launchtemplatename || p.launchtemplateid); if (!t) fail('InvalidLaunchTemplateName.NotFoundException', 'The specified launch template does not exist.'); const v = +req(p, 'defaultversion', 'default-version'); if (!t.versions[v - 1]) fail('InvalidLaunchTemplateId.VersionNotFound', `Could not find launch template version ${v}.`); t.def = v; return { LaunchTemplate: ltView(C.A, t) }; } });
def('ec2', 'DescribeLaunchTemplates', { a: 'ec2:DescribeLaunchTemplates', r: (L, C, p) => { let l = C.A.ec2.lts; if (p.launchtemplatenames) { const ns = arr(p.launchtemplatenames); l = l.filter(t => ns.includes(t.name)); } return { LaunchTemplates: l.map(t => ltView(C.A, t)) }; } });
def('ec2', 'DescribeLaunchTemplateVersions', { a: 'ec2:DescribeLaunchTemplateVersions', r: (L, C, p) => { const t = Q.lt(C.A, p.launchtemplatename || p.launchtemplateid); if (!t) fail('InvalidLaunchTemplateName.NotFoundException', 'At least one of the launch templates specified in the request does not exist.'); let vs = t.versions; if (p.versions) { const want = arr(p.versions).map(v => v === '$Latest' ? t.versions.length : v === '$Default' ? t.def : +v); vs = vs.filter(v => want.includes(v.n)); } return { LaunchTemplateVersions: vs.map(v => ({ LaunchTemplateId: t.id, LaunchTemplateName: t.name, VersionNumber: v.n, VersionDescription: v.desc || undefined, CreateTime: isoZ(t.created), DefaultVersion: v.n === t.def, LaunchTemplateData: v.data })) }; } });
const stateChange = (to) => (L, C, p) => { const ids = arr(req(p, 'instanceids', 'instance-ids')); const out = []; for (const id of ids) { const i = regional(C, C.A.ec2.instances).find(x => x.id === id); if (!i || i.state === 'terminated' && to !== 'terminated') fail('InvalidInstanceID.NotFound', `The instance ID '${id}' does not exist`); const prev = i.state; if (to === 'stopped' && i.asg) { /* l'ASG remplacera l'instance arrêtée */ } i.state = to; if (to === 'terminated') i.termT = L.clock; out.push({ InstanceId: id, CurrentState: { Code: { stopped: 64, terminated: 32, running: 0 }[to], Name: { stopped: 'stopping', terminated: 'shutting-down', running: 'pending' }[to] }, PreviousState: { Code: { running: 16, stopped: 80, terminated: 48 }[prev] || 16, Name: prev } }); ev(L, 'ec2.state', { acct: C.A.id, id, to, region: C.region }); ctLog(L, C.A.id, { stopped: 'StopInstances', terminated: 'TerminateInstances', running: 'StartInstances' }[to], C.P.user || C.P.role, { src: 'ec2.amazonaws.com', region: C.region, res: ['AWS::EC2::Instance', id] }); } for (const g of C.A.asg.groups) reconcile(L, C.A, g); return { [{ stopped: 'StoppingInstances', terminated: 'TerminatingInstances', running: 'StartingInstances' }[to]]: out }; };
def('ec2', 'StopInstances', { a: 'ec2:StopInstances', r: stateChange('stopped') });
def('ec2', 'TerminateInstances', { a: 'ec2:TerminateInstances', r: stateChange('terminated') });
def('ec2', 'StartInstances', { a: 'ec2:StartInstances', r: stateChange('running') });

// ===================================================================== Elastic Load Balancing v2 et Auto Scaling
const APP = { port: 80, paths: ['/health', '/'] };       // l'AMI aurora-web écoute en HTTP sur 80 et répond 200 sur / et /health
const tgTargets = (A, tg) => { const ids = tg.targets.map(t => t.id); for (const g of A.asg.groups) if (g.tgs.includes(tg.arn)) for (const i of A.ec2.instances) if (i.asg === g.name && i.state === 'running' && !ids.includes(i.id)) ids.push(i.id); return ids; };
X.tgTargets = tgTargets;
const lbsOfTg = (A, tg) => A.elb.listeners.filter(l => l.actions.some(a => a.Type === 'forward' && (a.TargetGroupArn === tg.arn || (a.ForwardConfig && arr(a.ForwardConfig.TargetGroups).some(x => x.TargetGroupArn === tg.arn))))).map(l => Q.lb(A, l.lb)).filter(Boolean);
const sgAllows = (A, inst, port, srcSgs, srcCidrs) => inst.sgs.map(g => Q.sg(A, g)).filter(Boolean).some(g => g.in.some(r => (r.proto === '-1' || (r.proto === 'tcp' && r.from <= port && r.to >= port)) && (srcSgs.includes(r.src) || (!/^sg-/.test(r.src) && srcCidrs.some(c => inCidr(r.src, c.split('/')[0]))))));
function targetHealth(A, tg, id) {
  const i = Q.inst(A, id); if (!i || i.state === 'terminated') return { State: 'unused', Reason: 'Target.InvalidState', Description: 'Target is in the stopped or terminated state' };
  if (i.state !== 'running') return { State: 'unused', Reason: 'Target.InvalidState', Description: 'Target is in the stopped or terminated state' };
  const lbs = lbsOfTg(A, tg); if (!lbs.length) return { State: 'unused', Reason: 'Target.NotInUse', Description: 'Target group is not configured to receive traffic from the load balancer' };
  const lb = lbs[0]; if (!Q.lbAzs(A, lb).includes(i.az)) return { State: 'unused', Reason: 'Target.NotInUse', Description: 'Target is in an Availability Zone that is not enabled for the load balancer' };
  const lbCidrs = lb.subnets.map(s => (Q.subnet(A, s) || {}).cidr).filter(Boolean);
  if (!sgAllows(A, i, tg.port, lb.sgs, lbCidrs)) return { State: 'unhealthy', Reason: 'Target.Timeout', Description: 'Request timed out' };
  if (tg.port !== APP.port) return { State: 'unhealthy', Reason: 'Target.FailedHealthChecks', Description: 'Health checks failed' };
  if (!APP.paths.includes(tg.hc.path)) return { State: 'unhealthy', Reason: 'Target.ResponseCodeMismatch', Description: 'Health checks failed with these codes: [404]' };
  return { State: 'healthy' };
}
X.targetHealth = targetHealth;
X.healthyTargets = (A, tg) => tgTargets(A, tg).filter(id => targetHealth(A, tg, id).State === 'healthy');
const tgView = (A, t) => ({ TargetGroupArn: t.arn, TargetGroupName: t.name, Protocol: t.proto, Port: t.port, VpcId: t.vpc, HealthCheckProtocol: t.hc.proto, HealthCheckPort: 'traffic-port', HealthCheckEnabled: true, HealthCheckIntervalSeconds: t.hc.interval, HealthCheckTimeoutSeconds: 5, HealthyThresholdCount: t.hc.healthy, UnhealthyThresholdCount: t.hc.unhealthy, HealthCheckPath: t.hc.path, Matcher: { HttpCode: t.hc.matcher }, LoadBalancerArns: lbsOfTg(A, t).map(l => l.arn), TargetType: t.type, ProtocolVersion: 'HTTP1', IpAddressType: 'ipv4' });
const lbIps = lb => Q.lbAzsRaw(lb).map((az, k) => '13.' + (36 + k) + '.' + (hash(lb.arn + az) % 200 + 10) + '.' + (hash(az + lb.arn) % 200 + 10));
Q.lbAzsRaw = lb => lb.azs || [];
X.lbIps = lbIps;
const lbView = (A, l) => ({ LoadBalancerArn: l.arn, DNSName: l.dns, CanonicalHostedZoneId: ALB_ZONE, CreatedTime: isoZ(l.created), LoadBalancerName: l.name, Scheme: l.scheme, VpcId: l.vpc, State: { Code: 'active' }, Type: 'application', AvailabilityZones: l.subnets.map(s => ({ ZoneName: (Q.subnet(A, s) || {}).az, SubnetId: s, LoadBalancerAddresses: [] })), SecurityGroups: l.sgs, IpAddressType: 'ipv4', EnablePrefixForIpv6SourceNat: 'off' });
const lsnView = l => { const o = { ListenerArn: l.arn, LoadBalancerArn: l.lb, Port: l.port, Protocol: l.proto, DefaultActions: l.actions }; if (l.certs.length) o.Certificates = l.certs.map(CertificateArn => ({ CertificateArn })); if (l.ssl) o.SslPolicy = l.ssl; return o; };
X.view.tgView = tgView; X.view.lbView = lbView; X.view.lsnView = lsnView;
const SSL_POLICIES = ['ELBSecurityPolicy-TLS13-1-2-2021-06', 'ELBSecurityPolicy-TLS13-1-2-Res-2021-06', 'ELBSecurityPolicy-TLS13-1-3-2021-06', 'ELBSecurityPolicy-TLS13-1-2-Ext1-2021-06', 'ELBSecurityPolicy-2016-08', 'ELBSecurityPolicy-TLS-1-2-2017-01'];
X.SSL_POLICIES = SSL_POLICIES;
def('elbv2', 'CreateTargetGroup', { a: 'elasticloadbalancing:CreateTargetGroup', r: (L, C, p) => {
  const n = req(p, 'name'); if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,30}[A-Za-z0-9])?$/.test(n)) fail('ValidationError', `Target group name '${n}' can only contain characters that are alphanumeric characters or hyphens(-)`);
  const ex = Q.tg(C.A, n); if (ex) fail('DuplicateTargetGroupName', 'A target group with the same name \'' + n + '\' exists, but with different settings');
  const proto = p.protocol || 'HTTP', port = +(p.port || 80); const vpc = req(p, 'vpcid', 'vpc-id'); if (!Q.vpc(C.A, vpc)) fail('ValidationError', `The VPC ID '${vpc}' is not found`);
  if (!['HTTP', 'HTTPS'].includes(proto)) fail('ValidationError', `Protocol '${proto}' is not supported for target groups used by an Application Load Balancer`);
  const t = { arn: `arn:aws:elasticloadbalancing:${REGION}:${C.A.id}:targetgroup/${n}/${hex('tg' + C.A.id + n, 16)}`, name: n, proto, port, vpc, type: p.targettype || 'instance', hc: { proto: p.healthcheckprotocol || proto, path: p.healthcheckpath || '/', interval: +(p.healthcheckintervalseconds || 30), healthy: +(p.healthythresholdcount || 5), unhealthy: +(p.unhealthythresholdcount || 2), matcher: (p.matcher && p.matcher.HttpCode) || '200' }, targets: [], created: L.clock };
  C.A.elb.tgs.push(t); ev(L, 'elb.tg', { n }); return { TargetGroups: [tgView(C.A, t)] };
} });
def('elbv2', 'ModifyTargetGroup', { a: 'elasticloadbalancing:ModifyTargetGroup', r: (L, C, p) => { const t = Q.tg(C.A, req(p, 'targetgrouparn', 'target-group-arn')); if (!t) fail('TargetGroupNotFound', `Target groups '${p.targetgrouparn}' not found`); if (p.healthcheckpath) t.hc.path = p.healthcheckpath; if (p.healthcheckintervalseconds) t.hc.interval = +p.healthcheckintervalseconds; if (p.healthythresholdcount) t.hc.healthy = +p.healthythresholdcount; if (p.matcher) t.hc.matcher = p.matcher.HttpCode || t.hc.matcher; ev(L, 'elb.tg.mod', { n: t.name }); return { TargetGroups: [tgView(C.A, t)] }; } });
def('elbv2', 'DescribeTargetGroups', { a: 'elasticloadbalancing:DescribeTargetGroups', r: (L, C, p) => { let l = C.A.elb.tgs; if (p.names) { const ns = arr(p.names); const miss = ns.find(n => !l.some(t => t.name === n)); if (miss) fail('TargetGroupNotFound', `One or more target groups not found`); l = l.filter(t => ns.includes(t.name)); } if (p.targetgrouparns) { const a = arr(p.targetgrouparns); l = l.filter(t => a.includes(t.arn)); } if (p.loadbalancerarn) l = l.filter(t => lbsOfTg(C.A, t).some(b => b.arn === p.loadbalancerarn)); return { TargetGroups: l.map(t => tgView(C.A, t)) }; } });
def('elbv2', 'RegisterTargets', { a: 'elasticloadbalancing:RegisterTargets', r: (L, C, p) => { const t = Q.tg(C.A, req(p, 'targetgrouparn', 'target-group-arn')); if (!t) fail('TargetGroupNotFound', `Target groups '${p.targetgrouparn}' not found`); for (const x of arr(req(p, 'targets'))) { const id = x.Id || x; if (!Q.inst(C.A, id)) fail('InvalidTarget', `The following targets are not in a running state and cannot be registered: '${id}'`); if (!t.targets.some(y => y.id === id)) t.targets.push({ id }); } return ''; } });
def('elbv2', 'DeregisterTargets', { a: 'elasticloadbalancing:DeregisterTargets', r: (L, C, p) => { const t = Q.tg(C.A, req(p, 'targetgrouparn', 'target-group-arn')); if (!t) fail('TargetGroupNotFound', `Target groups '${p.targetgrouparn}' not found`); const ids = arr(p.targets).map(x => x.Id || x); t.targets = t.targets.filter(y => !ids.includes(y.id)); return ''; } });
def('elbv2', 'DescribeTargetHealth', { a: 'elasticloadbalancing:DescribeTargetHealth', r: (L, C, p) => { const t = Q.tg(C.A, req(p, 'targetgrouparn', 'target-group-arn')); if (!t) fail('TargetGroupNotFound', `Target groups '${p.targetgrouparn}' not found`); ev(L, 'elb.health', { n: t.name }); return { TargetHealthDescriptions: tgTargets(C.A, t).map(id => ({ Target: { Id: id, Port: t.port, AvailabilityZone: (Q.inst(C.A, id) || {}).az }, HealthCheckPort: String(t.port), TargetHealth: targetHealth(C.A, t, id), AdministrativeOverride: { State: 'no_override', Reason: 'AdministrativeOverride.NoOverride', Description: 'No override is currently active on target' } })) }; } });
def('elbv2', 'CreateLoadBalancer', { a: 'elasticloadbalancing:CreateLoadBalancer', r: (L, C, p) => {
  const n = req(p, 'name'); if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,30}[A-Za-z0-9])?$/.test(n) || /^internal-/.test(n)) fail('ValidationError', `The load balancer name '${n}' cannot be longer than '32' characters`);
  if ((p.type || 'application') !== 'application') fail('ValidationError', 'Seuls les Application Load Balancer sont simulés dans ce cours.');
  const subs = arr(req(p, 'subnets')).map(s => { const x = Q.subnet(C.A, s); if (!x) fail('SubnetNotFound', `The subnet ID '${s}' is not valid`); return x; });
  const azs = [...new Set(subs.map(s => s.az))]; if (azs.length !== subs.length) fail('InvalidConfigurationRequest', 'A load balancer cannot be attached to multiple subnets in the same Availability Zone');
  if (azs.length < 2) fail('ValidationError', 'At least two subnets in two different Availability Zones must be specified');
  const sgs = arr(p.securitygroups); for (const g of sgs) if (!Q.sg(C.A, g)) fail('InvalidConfigurationRequest', `One or more security groups are invalid`);
  if (Q.lb(C.A, n)) fail('DuplicateLoadBalancerName', `A load balancer with the same name '${n}' exists, but with different settings`);
  const scheme = p.scheme || 'internet-facing'; const h = hex('lb' + C.A.id + n, 16);
  const l = { arn: `arn:aws:elasticloadbalancing:${REGION}:${C.A.id}:loadbalancer/app/${n}/${h}`, name: n, dns: `${scheme === 'internal' ? 'internal-' : ''}${n}-${digits('dns' + n, 10)}.${REGION}.elb.amazonaws.com`, scheme, vpc: subs[0].vpc, subnets: subs.map(s => s.id), azs, sgs: sgs.length ? sgs : [C.A.ec2.sgs.find(s => s.name === 'default').id], created: L.clock };
  C.A.elb.lbs.push(l); ev(L, 'elb.lb', { n }); return { LoadBalancers: [Object.assign(lbView(C.A, l), { State: { Code: 'provisioning' } })] };
} });
def('elbv2', 'SetSubnets', { a: 'elasticloadbalancing:SetSubnets', r: (L, C, p) => { const l = Q.lb(C.A, req(p, 'loadbalancerarn', 'load-balancer-arn')); if (!l) fail('LoadBalancerNotFound', 'One or more load balancers not found'); const subs = arr(req(p, 'subnets')).map(s => Q.subnet(C.A, s)).filter(Boolean); if (new Set(subs.map(s => s.az)).size < 2) fail('ValidationError', 'At least two subnets in two different Availability Zones must be specified'); l.subnets = subs.map(s => s.id); l.azs = [...new Set(subs.map(s => s.az))]; return { AvailabilityZones: lbView(C.A, l).AvailabilityZones }; } });
def('elbv2', 'DescribeLoadBalancers', { a: 'elasticloadbalancing:DescribeLoadBalancers', r: (L, C, p) => { let l = C.region === REGION ? C.A.elb.lbs : []; if (p.names) { const ns = arr(p.names); const miss = ns.find(n => !l.some(b => b.name === n)); if (miss) fail('LoadBalancerNotFound', `Load balancers '[${miss}]' not found`); l = l.filter(b => ns.includes(b.name)); } if (p.loadbalancerarns) { const a = arr(p.loadbalancerarns); l = l.filter(b => a.includes(b.arn)); } return { LoadBalancers: l.map(b => lbView(C.A, b)) }; } });
const checkActions = (L, C, lb, acts) => { for (const a of acts) { if (a.Type === 'forward') { const t = Q.tg(C.A, a.TargetGroupArn || ''); if (!t) fail('TargetGroupNotFound', `Target groups '${a.TargetGroupArn}' not found`); if (t.vpc !== lb.vpc) fail('ValidationError', 'The target group and the load balancer must be in the same VPC'); } else if (a.Type === 'redirect') { const r = a.RedirectConfig || {}; if (!r.StatusCode || !['HTTP_301', 'HTTP_302'].includes(r.StatusCode)) fail('ValidationError', 'A redirect status code must be specified (HTTP_301 or HTTP_302)'); } else if (a.Type === 'fixed-response') { if (!a.FixedResponseConfig || !a.FixedResponseConfig.StatusCode) fail('ValidationError', 'A fixed response status code must be specified'); } else fail('ValidationError', `Action type '${a.Type}' must be one of 'redirect,fixed-response,forward,authenticate-oidc,authenticate-cognito'`); } };
const normActions = acts => arr(acts).map((a, i) => { const o = Object.assign({}, a); if (o.Type === 'forward' && o.TargetGroupArn && !o.ForwardConfig) o.ForwardConfig = { TargetGroups: [{ TargetGroupArn: o.TargetGroupArn, Weight: 1 }], TargetGroupStickinessConfig: { Enabled: false } }; if (o.RedirectConfig) o.RedirectConfig = Object.assign({ Protocol: '#{protocol}', Port: '#{port}', Host: '#{host}', Path: '/#{path}', Query: '#{query}' }, o.RedirectConfig); o.Order = i + 1; return o; });
def('elbv2', 'CreateListener', { a: 'elasticloadbalancing:CreateListener', r: (L, C, p) => {
  const lb = Q.lb(C.A, req(p, 'loadbalancerarn', 'load-balancer-arn')); if (!lb) fail('LoadBalancerNotFound', 'One or more load balancers not found');
  const proto = req(p, 'protocol'), port = +req(p, 'port'); if (!['HTTP', 'HTTPS'].includes(proto)) fail('ValidationError', `Listener protocol '${proto}' must be one of 'HTTPS, HTTP'`);
  if (C.A.elb.listeners.some(l => l.lb === lb.arn && l.port === port)) fail('DuplicateListener', 'A listener already exists on this port for this load balancer');
  const certs = arr(p.certificates).map(c => c.CertificateArn).filter(Boolean);
  if (proto === 'HTTPS' && !certs.length) fail('CertificateNotFound', 'A certificate must be specified for HTTPS listeners');
  for (const c of certs) { const x = C.A.acm.find(k => k.arn === c); if (!x) fail('CertificateNotFound', `Certificate '${c}' not found`); if (x.status !== 'ISSUED') fail('UnsupportedCertificate', `The certificate '${c}' must have a status of 'ISSUED'`); }
  if (p.sslpolicy && !SSL_POLICIES.includes(p.sslpolicy)) fail('SSLPolicyNotFound', `SSL policy '${p.sslpolicy}' not found`);
  const acts = normActions(req(p, 'defaultactions', 'default-actions')); checkActions(L, C, lb, acts);
  const l = { arn: `arn:aws:elasticloadbalancing:${REGION}:${C.A.id}:listener/app/${lb.name}/${lb.arn.split('/').pop()}/${hex('lsn' + lb.arn + port, 16)}`, lb: lb.arn, proto, port, certs, ssl: proto === 'HTTPS' ? (p.sslpolicy || 'ELBSecurityPolicy-TLS13-1-2-2021-06') : null, actions: acts };
  C.A.elb.listeners.push(l); ev(L, 'elb.listener', { port }); return { Listeners: [lsnView(l)] };
} });
def('elbv2', 'ModifyListener', { a: 'elasticloadbalancing:ModifyListener', r: (L, C, p) => { const l = C.A.elb.listeners.find(x => x.arn === req(p, 'listenerarn', 'listener-arn')); if (!l) fail('ListenerNotFound', 'One or more listeners not found'); const lb = Q.lb(C.A, l.lb); if (p.defaultactions) { const acts = normActions(p.defaultactions); checkActions(L, C, lb, acts); l.actions = acts; } if (p.sslpolicy) { if (!SSL_POLICIES.includes(p.sslpolicy)) fail('SSLPolicyNotFound', `SSL policy '${p.sslpolicy}' not found`); l.ssl = p.sslpolicy; } if (p.certificates) l.certs = arr(p.certificates).map(c => c.CertificateArn); return { Listeners: [lsnView(l)] }; } });
def('elbv2', 'DeleteListener', { a: 'elasticloadbalancing:DeleteListener', r: (L, C, p) => { const id = req(p, 'listenerarn', 'listener-arn'); if (!C.A.elb.listeners.some(x => x.arn === id)) fail('ListenerNotFound', 'One or more listeners not found'); C.A.elb.listeners = C.A.elb.listeners.filter(x => x.arn !== id); return ''; } });
def('elbv2', 'DescribeListeners', { a: 'elasticloadbalancing:DescribeListeners', r: (L, C, p) => { let l = C.A.elb.listeners; if (p.loadbalancerarn) { if (!Q.lb(C.A, p.loadbalancerarn)) fail('LoadBalancerNotFound', 'One or more load balancers not found'); l = l.filter(x => x.lb === p.loadbalancerarn); } if (p.listenerarns) { const a = arr(p.listenerarns); l = l.filter(x => a.includes(x.arn)); } return { Listeners: l.map(lsnView) }; } });
def('elbv2', 'DescribeSSLPolicies', { a: 'elasticloadbalancing:DescribeSSLPolicies', r: () => ({ SslPolicies: SSL_POLICIES.map(Name => ({ Name, SslProtocols: /TLS13-1-3/.test(Name) ? ['TLSv1.3'] : /TLS13/.test(Name) ? ['TLSv1.2', 'TLSv1.3'] : /2016-08/.test(Name) ? ['TLSv1', 'TLSv1.1', 'TLSv1.2'] : ['TLSv1.2'], SupportedLoadBalancerTypes: ['application', 'network'] })) }) });

// --- Auto Scaling
const asgArn = (A, g) => `arn:aws:autoscaling:${REGION}:${A.id}:autoScalingGroup:${uuid('asg' + A.id + g.name)}:autoScalingGroupName/${g.name}`;
const ltVersion = (t, v) => { const n = v === '$Latest' || v == null && false ? t.versions.length : v === '$Default' || v == null ? t.def : +v; return t.versions[n - 1] || null; };
function launchOne(L, A, g, sub) {
  const t = Q.lt(A, g.lt.name || g.lt.id); const id = 'i-0' + hex('asg:' + A.id + g.name + L.seq, 16);
  const actv = (status, msg) => { g.acts.unshift({ id: uuid('act' + g.name + L.seq), t: L.clock, status, desc: status === 'Successful' ? `Launching a new EC2 instance: ${id}` : 'Launching a new EC2 instance.  Status Reason: ' + msg, cause: `At ${isoZ(L.clock).replace('+00:00', 'Z')} an instance was started in response to a difference between desired and actual capacity, increasing the capacity from ${A.ec2.instances.filter(i => i.asg === g.name && i.state === 'running').length} to ${g.desired}.`, msg }); g.acts = g.acts.slice(0, 20); };
  if (!t) { actv('Failed', `The specified launch template, with template name ${g.lt.name}, does not exist. Launching EC2 instance failed.`); return false; }
  const v = ltVersion(t, g.lt.version); if (!v) { actv('Failed', 'The launch template version does not exist. Launching EC2 instance failed.'); return false; }
  const d = v.data; const vpc = sub.vpc;
  if (!d.ImageId) { actv('Failed', 'The request must contain the parameter ImageId. Launching EC2 instance failed.'); return false; }
  for (const gid of arr(d.SecurityGroupIds)) { const s = Q.sg(A, gid); if (!s || s.vpc !== vpc) { actv('Failed', `The security group '${gid}' does not exist in VPC '${vpc}'. Launching EC2 instance failed.`); return false; } }
  L.seq++;
  const n = A.ec2.instances.filter(i => i.subnet === sub.id).length;
  const ip = n2ip(cidr(sub.cidr).base + 10 + n);
  A.ec2.instances.push({ id, name: 'aurora-web-asg', type: d.InstanceType || 't3.micro', az: sub.az, subnet: sub.id, vpc, sgs: arr(d.SecurityGroupIds), state: 'running', region: REGION, launched: L.clock, ami: d.ImageId, privIp: ip, pubIp: null, imds: (d.MetadataOptions && d.MetadataOptions.HttpTokens) || 'required', asg: g.name, lt: t.name, ltv: v.n, tags: { Name: 'aurora-web-asg' } });
  actv('Successful', ''); return true;
}
function reconcile(L, A, g) {
  const subs = g.subnets.map(s => Q.subnet(A, s)).filter(Boolean);
  for (const i of A.ec2.instances) if (i.asg === g.name && (i.state === 'stopped' || (i.state === 'running' && !g.subnets.includes(i.subnet)))) { i.state = 'terminated'; i.termT = L.clock; g.acts.unshift({ id: uuid('term' + i.id), t: L.clock, status: 'Successful', desc: `Terminating EC2 instance: ${i.id}`, cause: `At ${isoZ(L.clock).replace('+00:00', 'Z')} an instance was taken out of service in response to ${g.subnets.includes(i.subnet) ? 'an EC2 health check indicating it has been terminated or stopped' : 'a configuration change: its subnet is no longer part of the group'}.` }); }
  const mine = () => A.ec2.instances.filter(i => i.asg === g.name && i.state === 'running');
  let guard = 0;
  while (mine().length > g.desired && guard++ < 30) { const by = {}; for (const i of mine()) (by[i.az] = by[i.az] || []).push(i); const az = Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0]; const i = by[az][by[az].length - 1]; i.state = 'terminated'; i.termT = L.clock; g.acts.unshift({ id: uuid('scalein' + i.id), t: L.clock, status: 'Successful', desc: `Terminating EC2 instance: ${i.id}`, cause: 'an instance was taken out of service in response to a difference between desired and actual capacity.' }); }
  guard = 0;
  while (mine().length < g.desired && subs.length && guard++ < 30) { const cnt = az => mine().filter(i => i.az === az).length; const sub = subs.slice().sort((a, b) => cnt(a.az) - cnt(b.az) || a.az.localeCompare(b.az))[0]; if (!launchOne(L, A, g, sub)) break; }
  // rééquilibrage entre zones (AZRebalance)
  guard = 0;
  while (subs.length > 1 && guard++ < 10) { const azs = [...new Set(subs.map(s => s.az))]; const cnt = az => mine().filter(i => i.az === az).length; const mx = azs.slice().sort((a, b) => cnt(b) - cnt(a))[0], mn = azs.slice().sort((a, b) => cnt(a) - cnt(b))[0]; if (cnt(mx) - cnt(mn) <= 1) break; const sub = subs.find(s => s.az === mn); if (!launchOne(L, A, g, sub)) break; const victim = mine().filter(i => i.az === mx).pop(); victim.state = 'terminated'; victim.termT = L.clock; }
}
X.reconcile = reconcile;
const asgView = (A, g) => ({ AutoScalingGroupName: g.name, AutoScalingGroupARN: asgArn(A, g), LaunchTemplate: { LaunchTemplateId: (Q.lt(A, g.lt.name || g.lt.id) || {}).id, LaunchTemplateName: g.lt.name, Version: g.lt.version || '$Default' }, MinSize: g.min, MaxSize: g.max, DesiredCapacity: g.desired, DefaultCooldown: 300, AvailabilityZones: [...new Set(g.subnets.map(s => (Q.subnet(A, s) || {}).az))].sort(), LoadBalancerNames: [], TargetGroupARNs: g.tgs, HealthCheckType: g.hc, HealthCheckGracePeriod: g.grace, Instances: A.ec2.instances.filter(i => i.asg === g.name && i.state === 'running').map(i => ({ InstanceId: i.id, InstanceType: i.type, AvailabilityZone: i.az, LifecycleState: 'InService', HealthStatus: 'Healthy', LaunchTemplate: { LaunchTemplateId: (Q.lt(A, i.lt) || {}).id, LaunchTemplateName: i.lt, Version: String(i.ltv) }, ProtectedFromScaleIn: false })), CreatedTime: isoZ(g.created), SuspendedProcesses: [], VPCZoneIdentifier: g.subnets.join(','), EnabledMetrics: [], Tags: [], TerminationPolicies: ['Default'], NewInstancesProtectedFromScaleIn: false, ServiceLinkedRoleARN: `arn:aws:iam::${A.id}:role/aws-service-role/autoscaling.amazonaws.com/AWSServiceRoleForAutoScaling`, CapacityRebalance: false, TrafficSources: g.tgs.map(Identifier => ({ Identifier, Type: 'elbv2' })), AvailabilityZoneDistribution: { CapacityDistributionStrategy: 'balanced-best-effort' } });
X.view.asgView = asgView;
const asgSizes = (g, p) => { const min = p.minsize != null ? +p.minsize : g.min, max = p.maxsize != null ? +p.maxsize : g.max; let des = p.desiredcapacity != null ? +p.desiredcapacity : g.desired; if ([min, max].some(x => isNaN(x) || x < 0)) fail('ValidationError', 'Min and max size must be non-negative integers'); if (max < min) fail('ValidationError', `Max bound, ${max}, must be greater than or equal to min bound, ${min}`); if (des == null || isNaN(des)) des = min; if (des < min || des > max) fail('ValidationError', `Desired capacity:${des} must be between the specified min size:${min} and max size:${max}`); return { min, max, des }; };
const asgSubnets = (A, v) => { const ids = String(v || '').split(',').map(s => s.trim()).filter(Boolean); if (!ids.length) fail('ValidationError', 'At least one Availability Zone or VPC Subnet is required.'); for (const id of ids) if (!Q.subnet(A, id)) fail('ValidationError', `The subnet ID '${id}' does not exist`); const vpcs = new Set(ids.map(i => Q.subnet(A, i).vpc)); if (vpcs.size > 1) fail('ValidationError', 'The subnets must be in the same VPC.'); return ids; };
def('autoscaling', 'CreateAutoScalingGroup', { a: 'autoscaling:CreateAutoScalingGroup', r: (L, C, p) => {
  const n = req(p, 'autoscalinggroupname', 'auto-scaling-group-name'); if (Q.asg(C.A, n)) fail('AlreadyExists', `AutoScalingGroup by this name already exists - A group with the name ${n} already exists`);
  const lt = p.launchtemplate; if (!lt || !(lt.LaunchTemplateName || lt.LaunchTemplateId)) fail('ValidationError', 'Valid requests must contain either LaunchTemplate, LaunchConfigurationName, InstanceId or MixedInstancesPolicy parameter.');
  if (!Q.lt(C.A, lt.LaunchTemplateName || lt.LaunchTemplateId)) fail('ValidationError', `You must use a valid fully-formed launch template. The specified launch template, with template name ${lt.LaunchTemplateName || lt.LaunchTemplateId}, does not exist.`);
  if (p.minsize == null || p.maxsize == null) { const e = new AwsError('ParamValidation', 'the following arguments are required: --min-size, --max-size'); e.usage = true; throw e; }
  const s = asgSizes({}, p); const subs = asgSubnets(C.A, p.vpczoneidentifier);
  const tgs = arr(p.targetgrouparns); for (const t of tgs) if (!Q.tg(C.A, t)) fail('ValidationError', `Provided Target Groups may not be valid. Please ensure they exist and try again.`);
  const hc = p.healthchecktype || 'EC2'; if (!['EC2', 'ELB', 'VPC_LATTICE', 'EBS'].includes(hc)) fail('ValidationError', `Health check type ${hc} is not supported.`);
  const g = { name: n, lt: { name: lt.LaunchTemplateName || Q.lt(C.A, lt.LaunchTemplateId).name, version: lt.Version || '$Default' }, min: s.min, max: s.max, desired: s.des, subnets: subs, tgs, hc, grace: p.healthcheckgraceperiod != null ? +p.healthcheckgraceperiod : 300, created: L.clock, acts: [] };
  C.A.asg.groups.push(g); reconcile(L, C.A, g); ev(L, 'asg.created', { n }); return '';
} });
def('autoscaling', 'UpdateAutoScalingGroup', { a: 'autoscaling:UpdateAutoScalingGroup', r: (L, C, p) => { const g = Q.asg(C.A, req(p, 'autoscalinggroupname', 'auto-scaling-group-name')); if (!g) fail('ValidationError', `AutoScalingGroup name not found - null`); const s = asgSizes(g, p); g.min = s.min; g.max = s.max; g.desired = s.des; if (p.vpczoneidentifier) g.subnets = asgSubnets(C.A, p.vpczoneidentifier); if (p.healthchecktype) g.hc = p.healthchecktype; if (p.healthcheckgraceperiod != null) g.grace = +p.healthcheckgraceperiod; if (p.launchtemplate) g.lt = { name: p.launchtemplate.LaunchTemplateName || g.lt.name, version: p.launchtemplate.Version || g.lt.version }; reconcile(L, C.A, g); ev(L, 'asg.updated', { n: g.name }); ctLog(L, C.A.id, 'UpdateAutoScalingGroup', C.P.user || C.P.role, { src: 'autoscaling.amazonaws.com', region: REGION }); return ''; } });
def('autoscaling', 'SetDesiredCapacity', { a: 'autoscaling:SetDesiredCapacity', r: (L, C, p) => { const g = Q.asg(C.A, req(p, 'autoscalinggroupname', 'auto-scaling-group-name')); if (!g) fail('ValidationError', 'AutoScalingGroup name not found - null'); const d = +req(p, 'desiredcapacity', 'desired-capacity'); if (d < g.min || d > g.max) fail('ValidationError', `New SetDesiredCapacity value ${d} is below min value ${g.min} for the AutoScalingGroup.`); g.desired = d; reconcile(L, C.A, g); return ''; } });
def('autoscaling', 'AttachTrafficSources', { a: 'autoscaling:AttachTrafficSources', r: (L, C, p) => { const g = Q.asg(C.A, req(p, 'autoscalinggroupname', 'auto-scaling-group-name')); if (!g) fail('ValidationError', 'AutoScalingGroup name not found - null'); for (const t of arr(p.trafficsources)) if (!g.tgs.includes(t.Identifier)) g.tgs.push(t.Identifier); return ''; } });
def('autoscaling', 'DescribeAutoScalingGroups', { a: 'autoscaling:DescribeAutoScalingGroups', r: (L, C, p) => { let l = C.A.asg.groups; if (p.autoscalinggroupnames) { const ns = arr(p.autoscalinggroupnames); l = l.filter(g => ns.includes(g.name)); } return { AutoScalingGroups: l.map(g => asgView(C.A, g)) }; } });
def('autoscaling', 'DescribeScalingActivities', { a: 'autoscaling:DescribeScalingActivities', r: (L, C, p) => { const g = Q.asg(C.A, p.autoscalinggroupname || ''); const l = g ? g.acts : [].concat(...C.A.asg.groups.map(x => x.acts)); return { Activities: l.slice(0, +(p.maxitems || 10)).map(a => ({ ActivityId: a.id, AutoScalingGroupName: g ? g.name : '', Description: a.desc, Cause: a.cause, StartTime: isoZ(a.t).replace('+00:00', 'Z'), EndTime: isoZ(a.t + 30000).replace('+00:00', 'Z'), StatusCode: a.status, StatusMessage: a.status === 'Failed' ? a.msg : undefined, Progress: 100, Details: JSON.stringify({ Subnet: '', 'Availability Zone': '' }) })) }; } });
def('autoscaling', 'PutScalingPolicy', { a: 'autoscaling:PutScalingPolicy', r: (L, C, p) => {
  const g = Q.asg(C.A, req(p, 'autoscalinggroupname', 'auto-scaling-group-name')); if (!g) fail('ValidationError', 'AutoScalingGroup name not found - null');
  const n = req(p, 'policyname', 'policy-name'); const type = p.policytype || 'SimpleScaling'; if (type !== 'TargetTrackingScaling') fail('ValidationError', 'Dans ce cours, seules les stratégies de suivi de cible (TargetTrackingScaling) sont simulées.');
  const tt = p.targettrackingconfiguration; if (!tt || tt.TargetValue == null) fail('ValidationError', 'TargetTrackingConfiguration is required for policies of type TargetTrackingScaling');
  const pm = tt.PredefinedMetricSpecification || {}; const okTypes = ['ASGAverageCPUUtilization', 'ASGAverageNetworkIn', 'ASGAverageNetworkOut', 'ALBRequestCountPerTarget'];
  if (!okTypes.includes(pm.PredefinedMetricType)) fail('ValidationError', `1 validation error detected: Value '${pm.PredefinedMetricType}' at 'targetTrackingConfiguration.predefinedMetricSpecification.predefinedMetricType' failed to satisfy constraint: Member must satisfy enum value set: [${okTypes.join(', ')}]`);
  if (pm.PredefinedMetricType === 'ALBRequestCountPerTarget' && !pm.ResourceLabel) fail('ValidationError', 'ResourceLabel is required for predefined metric type ALBRequestCountPerTarget');
  const pol = { name: n, asg: g.name, type, tt, arn: `arn:aws:autoscaling:${REGION}:${C.A.id}:scalingPolicy:${uuid('pol' + n)}:autoScalingGroupName/${g.name}:policyName/${n}` };
  C.A.asg.policies = C.A.asg.policies.filter(x => !(x.name === n && x.asg === g.name)).concat([pol]); ev(L, 'asg.policy', { n });
  const al = k => ({ AlarmName: `TargetTracking-${g.name}-Alarm${k}-${uuid('al' + k + n)}`, AlarmARN: `arn:aws:cloudwatch:${REGION}:${C.A.id}:alarm:TargetTracking-${g.name}-Alarm${k}-${uuid('al' + k + n)}` });
  return { PolicyARN: pol.arn, Alarms: [al('High'), al('Low')] };
} });
def('autoscaling', 'DescribePolicies', { a: 'autoscaling:DescribePolicies', r: (L, C, p) => ({ ScalingPolicies: C.A.asg.policies.filter(x => !p.autoscalinggroupname || x.asg === p.autoscalinggroupname).map(x => ({ AutoScalingGroupName: x.asg, PolicyName: x.name, PolicyARN: x.arn, PolicyType: x.type, StepAdjustments: [], Alarms: [], TargetTrackingConfiguration: Object.assign({ DisableScaleIn: false }, x.tt), Enabled: true })) }) });

// ===================================================================== ACM
def('acm', 'ListCertificates', { a: 'acm:ListCertificates', r: (L, C) => ({ CertificateSummaryList: C.A.acm.filter(c => c.region === C.region).map(c => ({ CertificateArn: c.arn, DomainName: c.domain, SubjectAlternativeNameSummaries: c.sans, HasAdditionalSubjectAlternativeNames: false, Status: c.status, Type: c.type, KeyAlgorithm: 'RSA-2048', KeyUsages: ['DIGITAL_SIGNATURE', 'KEY_ENCIPHERMENT'], ExtendedKeyUsages: ['TLS_WEB_SERVER_AUTHENTICATION'], InUse: C.A.elb.listeners.some(l => l.certs.includes(c.arn)), RenewalEligibility: 'ELIGIBLE', NotAfter: isoZ(c.notAfter), CreatedAt: isoZ(T0 - 60 * D) })) }) });
def('acm', 'DescribeCertificate', { a: 'acm:DescribeCertificate', r: (L, C, p) => { const c = C.A.acm.find(x => x.arn === req(p, 'certificatearn', 'certificate-arn')); if (!c) fail('ResourceNotFoundException', `Could not find certificate ${p.certificatearn}.`); return { Certificate: { CertificateArn: c.arn, DomainName: c.domain, SubjectAlternativeNames: c.sans, Status: c.status, Type: c.type, InUseBy: C.A.elb.listeners.filter(l => l.certs.includes(c.arn)).map(l => l.lb), NotAfter: isoZ(c.notAfter), KeyAlgorithm: 'RSA-2048', RenewalEligibility: 'ELIGIBLE' } }; } });

// ===================================================================== RDS
const dbView = (A, d) => ({ DBInstanceIdentifier: d.id, DBInstanceClass: d.cls, Engine: d.engine, DBInstanceStatus: d.status, MasterUsername: d.master, DBName: d.dbname, Endpoint: { Address: `${d.id}.c${b36('rds' + A.id, 12)}.${REGION}.rds.amazonaws.com`, Port: 5432, HostedZoneId: 'ZMESEXB7ZGGQ3' }, AllocatedStorage: d.storage, InstanceCreateTime: isoZ(d.created).replace('+00:00', 'Z'), PreferredBackupWindow: '01:00-01:30', BackupRetentionPeriod: d.retention, VpcSecurityGroups: d.sgs.map(VpcSecurityGroupId => ({ VpcSecurityGroupId, Status: 'active' })), DBSubnetGroup: { DBSubnetGroupName: d.sng, VpcId: (A.rds.sngs.find(s => s.name === d.sng) || {}).vpc, SubnetGroupStatus: 'Complete' }, PreferredMaintenanceWindow: d.window, PendingModifiedValues: d.pending, LatestRestorableTime: isoZ(L0clock(A) - 5 * MIN).replace('+00:00', 'Z'), MultiAZ: d.multiAZ, EngineVersion: d.version, AutoMinorVersionUpgrade: true, PubliclyAccessible: d.public, StorageType: d.stype, StorageEncrypted: d.encrypted, KmsKeyId: d.kms, DbiResourceId: 'db-' + b36('dbi' + d.id, 26).toUpperCase(), DeletionProtection: d.delProt, AvailabilityZone: d.az, SecondaryAvailabilityZone: d.multiAZ ? d.az2 : undefined, DBInstanceArn: `arn:aws:rds:${REGION}:${A.id}:db:${d.id}`, CopyTagsToSnapshot: true, NetworkType: 'IPV4', StorageThroughput: 125, Iops: 3000 });
let _clock = T0; const L0clock = () => _clock;
X.view.dbView = dbView;
const needDb = (C, id) => { const d = Q.db(C.A, id); if (!d || C.region !== REGION) fail('DBInstanceNotFound', `DBInstance ${id} not found.`, 404); return d; };
const dbEv = (L, A, d, msg, cat) => { A.rds.events.push({ t: L.clock, msg, cat: cat || [], id: d.id }); if (A.rds.events.length > 60) A.rds.events.shift(); };
function applyDb(L, A, d, ch) {
  if (ch.multiAZ != null && ch.multiAZ !== d.multiAZ) { if (ch.multiAZ) { d.az2 = AZS.map(z => z[0]).find(z => z !== d.az); dbEv(L, A, d, 'Applying modification to convert to a Multi-AZ DB Instance', ['configuration change']); dbEv(L, A, d, 'Finished applying modification to convert to a Multi-AZ DB Instance', ['configuration change']); } else { dbEv(L, A, d, 'Finished applying modification to convert to a Single-AZ DB Instance', ['configuration change']); d.az2 = null; } d.multiAZ = ch.multiAZ; }
  if (ch.public != null) d.public = ch.public; if (ch.retention != null) { d.retention = ch.retention; dbEv(L, A, d, `Backup retention period changed to ${ch.retention} day(s)`, ['backup']); } if (ch.cls) d.cls = ch.cls;
}
def('rds', 'DescribeDBInstances', { a: 'rds:DescribeDBInstances', r: (L, C, p) => { _clock = L.clock; let l = C.region === REGION ? C.A.rds.dbs : []; if (p.dbinstanceidentifier) l = [needDb(C, p.dbinstanceidentifier)]; return { DBInstances: l.map(d => dbView(C.A, d)) }; } });
def('rds', 'DescribeDBSubnetGroups', { a: 'rds:DescribeDBSubnetGroups', r: (L, C) => ({ DBSubnetGroups: C.A.rds.sngs.map(s => ({ DBSubnetGroupName: s.name, DBSubnetGroupDescription: s.desc, VpcId: s.vpc, SubnetGroupStatus: 'Complete', Subnets: s.subnets.map(id => ({ SubnetIdentifier: id, SubnetAvailabilityZone: { Name: Q.subnet(C.A, id).az }, SubnetStatus: 'Active' })), SupportedNetworkTypes: ['IPV4'] })) }) });
def('rds', 'ModifyDBInstance', { a: 'rds:ModifyDBInstance', r: (L, C, p) => {
  _clock = L.clock; const d = needDb(C, req(p, 'dbinstanceidentifier', 'db-instance-identifier'));
  if (d.status !== 'available') fail('InvalidDBInstanceState', `Database instance is not in available state.`);
  const ch = {}; if (p.multiaz != null) ch.multiAZ = !!p.multiaz; if (p.publiclyaccessible != null) ch.public = !!p.publiclyaccessible;
  if (p.backupretentionperiod != null) { const r = +p.backupretentionperiod; if (isNaN(r) || r < 0 || r > 35) fail('InvalidParameterValue', 'Invalid backup retention period: must be a value from 0 to 35 days.'); if (r === 0 && (d.multiAZ || ch.multiAZ)) fail('InvalidParameterCombination', 'Automated backups cannot be turned off for a Multi-AZ DB instance.'); ch.retention = r; }
  if (p.dbinstanceclass) ch.cls = p.dbinstanceclass;
  if (p.deletionprotection != null) d.delProt = !!p.deletionprotection;
  if (p.applyimmediately) { applyDb(L, A_(C), d, Object.assign({}, d.pendingRaw || {}, ch)); d.pending = {}; d.pendingRaw = null; }
  else { d.pendingRaw = Object.assign({}, d.pendingRaw || {}, ch); const pv = {}; if (d.pendingRaw.multiAZ != null) pv.MultiAZ = d.pendingRaw.multiAZ; if (d.pendingRaw.cls) pv.DBInstanceClass = d.pendingRaw.cls; if (d.pendingRaw.retention != null) pv.BackupRetentionPeriod = d.pendingRaw.retention; if (d.pendingRaw.public != null) applyDb(L, A_(C), d, { public: d.pendingRaw.public }); d.pending = pv; }
  ev(L, 'rds.modified', { id: d.id, now: !!p.applyimmediately }); ctLog(L, C.A.id, 'ModifyDBInstance', C.P.user || C.P.role, { src: 'rds.amazonaws.com', region: REGION, res: ['AWS::RDS::DBInstance', d.id] });
  return { DBInstance: Object.assign(dbView(C.A, d), { DBInstanceStatus: p.applyimmediately && (ch.multiAZ != null || ch.cls) ? 'modifying' : d.status }) };
} });
const A_ = C => C.A;
def('rds', 'RebootDBInstance', { a: 'rds:RebootDBInstance', r: (L, C, p) => {
  _clock = L.clock; const d = needDb(C, req(p, 'dbinstanceidentifier', 'db-instance-identifier'));
  if (p.forcefailover && !d.multiAZ) fail('InvalidParameterCombination', 'Reboot with failover is only supported for Multi-AZ DB instances.');
  if (p.forcefailover) { dbEv(L, C.A, d, 'Multi-AZ instance failover started.', ['failover']); const a = d.az; d.az = d.az2; d.az2 = a; d.failovers++; dbEv(L, C.A, d, 'DB instance restarted', ['availability']); dbEv(L, C.A, d, 'Multi-AZ instance failover completed.', ['failover']); ev(L, 'rds.failover', { id: d.id, az: d.az }); }
  else { dbEv(L, C.A, d, 'DB instance restarted', ['availability']); ev(L, 'rds.reboot', { id: d.id }); }
  return { DBInstance: Object.assign(dbView(C.A, d), { DBInstanceStatus: 'rebooting' }) };
} });
def('rds', 'DescribeEvents', { a: 'rds:DescribeEvents', r: (L, C, p) => { const dur = +(p.duration || 60) * MIN; let l = C.A.rds.events.filter(e => L.clock - e.t <= dur); if (p.sourceidentifier) l = l.filter(e => (e.id || 'aurora-boutique-db') === p.sourceidentifier); ev(L, 'rds.events', {}); return { Events: l.map(e => ({ SourceIdentifier: e.id || 'aurora-boutique-db', SourceType: 'db-instance', Message: e.msg, EventCategories: e.cat, Date: isoZ(e.t).replace('+00:00', 'Z'), SourceArn: `arn:aws:rds:${REGION}:${C.A.id}:db:${e.id || 'aurora-boutique-db'}` })) }; } });

// ===================================================================== Route 53
const fqdn = n => String(n || '').toLowerCase().replace(/\.?$/, '.');
const zoneView = z => ({ Id: '/hostedzone/' + z.id, Name: z.name, CallerReference: 'aurora-' + hex('cr' + z.id, 8), Config: { Comment: z.comment, PrivateZone: false }, ResourceRecordSetCount: z.records.length });
const needZone = (C, id) => { const z = Q.zone(C.A, id); if (!z) fail('NoSuchHostedZone', `No hosted zone found with ID: ${String(id).replace(/^\/hostedzone\//, '')}`, 404); return z; };
const recKey = r => fqdn(r.Name) + '|' + r.Type + '|' + (r.SetIdentifier || '');
const normRec = r => { const o = clone(r); o.Name = fqdn(o.Name); if (o.AliasTarget) { o.AliasTarget.DNSName = fqdn(o.AliasTarget.DNSName); o.AliasTarget.EvaluateTargetHealth = o.AliasTarget.EvaluateTargetHealth === true || /^true$/i.test(String(o.AliasTarget.EvaluateTargetHealth)); } if (o.TTL != null) o.TTL = +o.TTL; return o; };
const sameRec = (a, b) => JSON.stringify([a.TTL == null ? null : +a.TTL, (a.ResourceRecords || []).map(x => x.Value).sort(), a.AliasTarget ? [a.AliasTarget.HostedZoneId, fqdn(a.AliasTarget.DNSName), !!a.AliasTarget.EvaluateTargetHealth] : null, a.Failover || null, a.HealthCheckId || null]) === JSON.stringify([b.TTL == null ? null : +b.TTL, (b.ResourceRecords || []).map(x => x.Value).sort(), b.AliasTarget ? [b.AliasTarget.HostedZoneId, fqdn(b.AliasTarget.DNSName), !!b.AliasTarget.EvaluateTargetHealth] : null, b.Failover || null, b.HealthCheckId || null]);
const albByDns = (L, dns) => { const d = fqdn(dns).replace(/^dualstack\./, '').replace(/\.$/, ''); for (const A of Object.values(L.accts)) { const l = A.elb.lbs.find(x => x.dns.toLowerCase() === d); if (l) return { A, l }; } return null; };
X.albByDns = albByDns;
function aliasCheck(L, r) {
  const at = r.AliasTarget, dns = fqdn(at.DNSName);
  const bad = () => fail('InvalidChangeBatch', `[Tried to create an alias that targets ${dns}, type ${r.Type} in zone ${at.HostedZoneId}, but the alias target name does not lie within the target zone]`);
  if (/\.elb\.amazonaws\.com\.$/.test(dns)) { if (at.HostedZoneId !== ALB_ZONE || !albByDns(L, dns)) bad(); return; }
  if (/^s3-website[-.]/.test(dns)) { if (at.HostedZoneId !== S3W_ZONE || !/eu-west-1/.test(dns)) bad(); return; }
  bad();
}
def('route53', 'ListHostedZones', { a: 'route53:ListHostedZones', r: (L, C) => ({ HostedZones: C.A.r53.zones.map(zoneView), IsTruncated: false, MaxItems: '100' }) });
def('route53', 'ListHostedZonesByName', { a: 'route53:ListHostedZonesByName', r: (L, C, p) => { const n = p.dnsname ? fqdn(p.dnsname) : null; const zs = C.A.r53.zones.slice().sort((a, b) => a.name.localeCompare(b.name)).filter(z => !n || z.name >= n); return { HostedZones: zs.map(zoneView), DNSName: n || undefined, IsTruncated: false, MaxItems: '100' }; } });
def('route53', 'GetHostedZone', { a: 'route53:GetHostedZone', r: (L, C, p) => { const z = needZone(C, req(p, 'id')); return { HostedZone: zoneView(z), DelegationSet: { NameServers: z.records.find(r => r.Type === 'NS').ResourceRecords.map(x => x.Value.replace(/\.$/, '')) } }; } });
def('route53', 'ListResourceRecordSets', { a: 'route53:ListResourceRecordSets', r: (L, C, p) => { const z = needZone(C, req(p, 'hostedzoneid', 'hosted-zone-id')); ev(L, 'r53.list', {}); return { ResourceRecordSets: z.records.slice().sort((a, b) => a.Name.split('.').reverse().join('.').localeCompare(b.Name.split('.').reverse().join('.')) || a.Type.localeCompare(b.Type)), IsTruncated: false, MaxItems: '300' }; } });
def('route53', 'ChangeResourceRecordSets', { a: 'route53:ChangeResourceRecordSets', r: (L, C, p) => {
  const z = needZone(C, req(p, 'hostedzoneid', 'hosted-zone-id')); const b = req(p, 'changebatch', 'change-batch');
  const changes = arr(b.Changes); if (!changes.length) fail('InvalidInput', '1 validation error detected: Value null at \'changeBatch.changes\' failed to satisfy constraint: Member must not be null');
  let recs = clone(z.records); const errs = [];
  for (const ch of changes) {
    const r = normRec(ch.ResourceRecordSet || {}); const act = ch.Action;
    if (!['CREATE', 'DELETE', 'UPSERT'].includes(act)) fail('InvalidInput', `Invalid XML ; cvc-enumeration-valid: Value '${act}' is not facet-valid with respect to enumeration '[CREATE, DELETE, UPSERT]'.`);
    if (!r.Name.endsWith(z.name)) { errs.push(`RRSet with DNS name ${r.Name} is not permitted in zone ${z.name}`); continue; }
    if (r.AliasTarget && (r.TTL != null || r.ResourceRecords)) fail('InvalidInput', `Invalid request: Expected exactly one of [AliasTarget, all of [TTL, and ResourceRecords], or TrafficPolicyInstanceId], but found more than one in Change with [Action=${act}, Name=${r.Name}, Type=${r.Type}, SetIdentifier=${r.SetIdentifier || 'null'}]`);
    if (!r.AliasTarget && act !== 'DELETE' && (r.TTL == null || !r.ResourceRecords)) fail('InvalidInput', `Invalid request: Expected exactly one of [AliasTarget, all of [TTL, and ResourceRecords], or TrafficPolicyInstanceId], but found none in Change with [Action=${act}, Name=${r.Name}, Type=${r.Type}, SetIdentifier=${r.SetIdentifier || 'null'}]`);
    if (r.Failover && !r.SetIdentifier) fail('InvalidInput', `Invalid request: Expected SetIdentifier to be present in Change with [Action=${act}, Name=${r.Name}, Type=${r.Type}]`);
    if (r.Failover && !['PRIMARY', 'SECONDARY'].includes(r.Failover)) fail('InvalidInput', `Invalid XML ; cvc-enumeration-valid: Value '${r.Failover}' is not facet-valid with respect to enumeration '[PRIMARY, SECONDARY]'.`);
    const cur = recs.find(x => recKey(x) === recKey(r));
    if (act === 'DELETE') { if (!cur) errs.push(`Tried to delete resource record set [name='${r.Name}', type='${r.Type}'${r.SetIdentifier ? `, set-identifier='${r.SetIdentifier}'` : ''}] but it was not found`); else if (!sameRec(cur, r)) errs.push(`Tried to delete resource record set [name='${r.Name}', type='${r.Type}'${r.SetIdentifier ? `, set-identifier='${r.SetIdentifier}'` : ''}] but the values provided do not match the current values`); else recs = recs.filter(x => x !== cur); continue; }
    if (act === 'CREATE' && cur) { errs.push(`Tried to create resource record set [name='${r.Name}', type='${r.Type}'${r.SetIdentifier ? `, set-identifier='${r.SetIdentifier}'` : ''}] but it already exists`); continue; }
    const same = recs.filter(x => fqdn(x.Name) === r.Name && x.Type === r.Type && x !== cur);
    if (same.some(x => !x.SetIdentifier) && r.SetIdentifier) { errs.push(`RRSet with DNS name ${r.Name}, type ${r.Type}, SetIdentifier ${r.SetIdentifier} cannot be created as a non-failover set exists with the same name and type.`); continue; }
    if (!r.SetIdentifier && same.some(x => x.SetIdentifier)) { errs.push(`RRSet with DNS name ${r.Name}, type ${r.Type} cannot be created as other RRsets exist with the same name and type.`); continue; }
    if (r.Failover && same.some(x => x.Failover === r.Failover)) { errs.push(`Tried to create resource record set [name='${r.Name}', type='${r.Type}', set-identifier='${r.SetIdentifier}'] with failover ${r.Failover} but another set with the same failover setting already exists`); continue; }
    if (r.AliasTarget) aliasCheck(L, r);
    if (r.HealthCheckId && !C.A.r53.hcs.some(h => h.id === r.HealthCheckId)) fail('NoSuchHealthCheck', `A health check with id ${r.HealthCheckId} does not exist.`);
    if (cur) recs = recs.filter(x => x !== cur);
    recs.push(r);
  }
  if (errs.length) fail('InvalidChangeBatch', '[' + errs.join(', ') + ']');
  z.records = recs; const id = 'C0' + b36('chg' + L.clock + z.records.length, 19).toUpperCase(); C.A.r53.changes.push({ id, t: L.clock }); ev(L, 'r53.changed', { zone: z.id }); ctLog(L, C.A.id, 'ChangeResourceRecordSets', C.P.user || C.P.role, { src: 'route53.amazonaws.com' });
  return { ChangeInfo: { Id: '/change/' + id, Status: 'PENDING', SubmittedAt: isoZ(L.clock).replace('+00:00', 'Z'), Comment: b.Comment } };
} });
def('route53', 'GetChange', { a: 'route53:GetChange', r: (L, C, p) => { const id = String(req(p, 'id')).replace(/^\/change\//, ''); const c = C.A.r53.changes.find(x => x.id === id); if (!c) fail('NoSuchChange', `A change with the specified change ID does not exist.`, 404); return { ChangeInfo: { Id: '/change/' + id, Status: L.clock - c.t > 0 ? 'INSYNC' : 'PENDING', SubmittedAt: isoZ(c.t).replace('+00:00', 'Z') } }; } });
def('route53', 'CreateHealthCheck', { a: 'route53:CreateHealthCheck', r: (L, C, p) => { const ref = req(p, 'callerreference', 'caller-reference'); const cfg = req(p, 'healthcheckconfig', 'health-check-config'); if (!['HTTP', 'HTTPS', 'HTTP_STR_MATCH', 'HTTPS_STR_MATCH', 'TCP'].includes(cfg.Type)) fail('InvalidInput', `Invalid XML ; cvc-enumeration-valid: Value '${cfg.Type}' is not facet-valid.`); if (C.A.r53.hcs.some(h => h.ref === ref)) fail('HealthCheckAlreadyExists', 'A health check with the specified CallerReference already exists.'); const h = { id: uuid('hc' + ref), ref, cfg: Object.assign({ Port: cfg.Type.startsWith('HTTPS') ? 443 : 80, RequestInterval: 30, FailureThreshold: 3, MeasureLatency: false, Inverted: false, Disabled: false, EnableSNI: cfg.Type.startsWith('HTTPS') }, cfg) }; C.A.r53.hcs.push(h); return { Location: `https://route53.amazonaws.com/2013-04-01/healthcheck/${h.id}`, HealthCheck: { Id: h.id, CallerReference: ref, HealthCheckConfig: h.cfg, HealthCheckVersion: 1 } }; } });
def('route53', 'ListHealthChecks', { a: 'route53:ListHealthChecks', r: (L, C) => ({ HealthChecks: C.A.r53.hcs.map(h => ({ Id: h.id, CallerReference: h.ref, HealthCheckConfig: h.cfg, HealthCheckVersion: 1 })), IsTruncated: false, MaxItems: '100' }) });
def('route53', 'GetHealthCheckStatus', { a: 'route53:GetHealthCheckStatus', r: (L, C, p) => { const h = C.A.r53.hcs.find(x => x.id === req(p, 'healthcheckid', 'health-check-id')); if (!h) fail('NoSuchHealthCheck', `A health check with id ${p.healthcheckid} does not exist.`, 404); const ok = hcHealthy(L, h); return { HealthCheckObservations: [['eu-west-1', '15.177.62.' + (hash('o1') % 200)], ['us-east-1', '15.177.2.' + (hash('o2') % 200)], ['ap-southeast-1', '15.177.82.' + (hash('o3') % 200)]].map(([Region, IPAddress]) => ({ Region, IPAddress, StatusReport: { Status: ok ? 'Success: HTTP Status Code 200, OK. Resolved IP: ' + IPAddress : 'Failure: HTTP Status Code 503, Service Unavailable. Resolved IP: ' + IPAddress, CheckedTime: isoZ(L.clock - 12000).replace('+00:00', 'Z') } })) }; } });
function hcHealthy(L, h) { const c = h.cfg; const host = c.FullyQualifiedDomainName || c.IPAddress; const r = X.http(L, `${c.Type.startsWith('HTTPS') ? 'https' : 'http'}://${host}:${c.Port}${c.ResourcePath || '/'}`, { insecure: true, probe: true }); return r.code >= 200 && r.code < 400; }

// ===================================================================== résolution DNS publique et requêtes HTTP (dig, curl, sondes Route 53)
function albHealthy(L, A, lb) { const tgs = []; for (const l of A.elb.listeners.filter(x => x.lb === lb.arn)) for (const a of l.actions) if (a.Type === 'forward') tgs.push(Q.tg(A, a.TargetGroupArn)); return tgs.filter(Boolean).some(t => X.healthyTargets(A, t).length > 0); }
X.albHealthy = albHealthy;
function aliasTarget(L, at) { const dns = fqdn(at.DNSName); const alb = albByDns(L, dns); if (alb) return { kind: 'alb', A: alb.A, lb: alb.l, healthy: albHealthy(L, alb.A, alb.l), ips: lbIps(alb.l) }; if (/^s3-website/.test(dns)) return { kind: 's3', healthy: true, ips: ['52.218.' + (hash('s3w1') % 200 + 20) + '.' + (hash('s3w2') % 200 + 20)] }; return { kind: 'none', healthy: false, ips: [] }; }
function resolve(L, name, type = 'A', depth = 0) {
  name = fqdn(name); const zr = Q.zoneAny(L, name.replace(/\.$/, '')); if (!zr) return { status: 'NXDOMAIN', ans: [] };
  const recs = zr.z.records.filter(r => fqdn(r.Name) === name && (r.Type === type || r.Type === 'CNAME'));
  if (!recs.length) return { status: zr.z.records.some(r => fqdn(r.Name) === name) ? 'NOERROR' : 'NXDOMAIN', ans: [], zone: zr.z };
  let rec = recs[0];
  if (recs.some(r => r.Failover)) { const prim = recs.find(r => r.Failover === 'PRIMARY'), sec = recs.find(r => r.Failover === 'SECONDARY'); const ok = r => { if (!r) return false; if (r.HealthCheckId) { const h = zr.A.r53.hcs.find(x => x.id === r.HealthCheckId); if (h && !hcHealthy(L, h)) return false; } if (r.AliasTarget && r.AliasTarget.EvaluateTargetHealth) return aliasTarget(L, r.AliasTarget).healthy; return true; }; rec = ok(prim) ? prim : sec && ok(sec) ? sec : prim || sec; }
  if (rec.Type === 'CNAME') return { status: 'NOERROR', ans: [{ name, type: 'CNAME', ttl: rec.TTL, v: rec.ResourceRecords[0].Value }], rec };
  if (rec.AliasTarget) { const t = aliasTarget(L, rec.AliasTarget); return { status: 'NOERROR', ans: t.ips.map(v => ({ name, type: 'A', ttl: 60, v })), rec, via: t.kind, target: t }; }
  return { status: 'NOERROR', ans: rec.ResourceRecords.map(x => ({ name, type: rec.Type, ttl: rec.TTL, v: x.Value })), rec, via: 'ip' };
}
X.resolve = resolve;
const ALB_503 = '<html>\r\n<head><title>503 Service Temporarily Unavailable</title></head>\r\n<body>\r\n<center><h1>503 Service Temporarily Unavailable</h1></center>\r\n</body>\r\n</html>';
const PAGE = '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>Aurora Sport — Équipement trail et montagne</title></head>\n<body><h1>Aurora Sport</h1><p>Billetterie du Trail des Crêtes : ouverture le 18 décembre.</p></body></html>';
const MAINT = '<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><title>Aurora Sport — maintenance</title></head>\n<body><h1>Nous revenons très vite</h1><p>Le site est en maintenance. La billetterie reste accessible par téléphone.</p></body></html>';
X.http = function (L, url, o = {}) {
  const m = /^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^\s]*)?$/.exec(url); if (!m) return { err: 3, msg: `curl: (3) URL rejected: Malformed input to a URL function` };
  const proto = m[1], host = m[2].toLowerCase(), port = m[3] ? +m[3] : proto === 'https' ? 443 : 80, path = m[4] || '/'; const sni = (o.host || host).toLowerCase();
  let ip = null, alb = null, s3 = false, inst = null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) ip = host;
  else if (/\.elb\.amazonaws\.com$/.test(host)) { const r = albByDns(L, host); if (!r) return { err: 6, msg: `curl: (6) Could not resolve host: ${host}` }; alb = r; }
  else if (/s3-website/.test(host)) s3 = true;
  else { const r = resolve(L, host); if (!r.ans.length) return { err: 6, msg: `curl: (6) Could not resolve host: ${host}` }; if (r.via === 'alb') alb = { A: r.target.A, l: r.target.lb }; else if (r.via === 's3') s3 = true; else ip = r.ans[0].v; }
  if (ip) { for (const A of Object.values(L.accts)) { inst = A.ec2.instances.find(i => i.pubIp === ip && i.state === 'running'); if (inst) { inst = { A, i: inst }; break; } } for (const A of Object.values(L.accts)) for (const lb of A.elb.lbs) if (lbIps(lb).includes(ip)) alb = { A, l: lb }; }
  const tlsFail = names => { if (proto !== 'https' || o.insecure) return null; if (names.some(n => n === sni || (n.startsWith('*.') && sni.endsWith(n.slice(1))))) return null; return { err: 60, msg: `curl: (60) SSL: no alternative certificate subject name matches target host name '${sni}'\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the web page mentioned above.` }; };
  if (s3) { if (proto === 'https') return { err: 7, msg: `curl: (7) Failed to connect to ${host} port 443 after 31 ms: Couldn't connect to server` }; return { code: 200, headers: ['HTTP/1.1 200 OK', 'x-amz-id-2: ' + b36('s3id', 40), 'x-amz-request-id: ' + b36('s3rq', 16).toUpperCase(), 'Date: ' + new Date(L.clock).toUTCString(), 'Last-Modified: ' + new Date(T0 - 20 * D).toUTCString(), 'ETag: "' + hex('maint', 32) + '"', 'Content-Type: text/html', 'Content-Length: 2380', 'Server: AmazonS3'], body: MAINT, via: 's3' }; }
  if (alb) {
    const { A, l } = alb; if (l.scheme !== 'internet-facing') return { err: 28, msg: `curl: (28) Failed to connect to ${host} port ${port} after 10002 ms: Timeout was reached` };
    const sgOk = l.sgs.map(g => Q.sg(A, g)).some(g => g && g.in.some(r => (r.proto === '-1' || (r.from <= port && r.to >= port)) && r.src === '0.0.0.0/0'));
    const pubOk = l.subnets.some(s => (Q.subnet(A, s) || {}).tier === 'public');
    const lsn = A.elb.listeners.find(x => x.lb === l.arn && x.port === port);
    if (!sgOk || !pubOk || !lsn) return { err: 28, msg: `curl: (28) Failed to connect to ${host} port ${port} after 10002 ms: Timeout was reached` };
    if (proto === 'https' && lsn.proto !== 'HTTPS') return { err: 35, msg: `curl: (35) OpenSSL/3.2.2: error:0A00010B:SSL routines::wrong version number` };
    if (proto === 'http' && lsn.proto === 'HTTPS') return { code: 400, headers: ['HTTP/1.1 400 Bad Request', 'Server: awselb/2.0', 'Content-Type: text/html'], body: '<html>\r\n<head><title>400 The plain HTTP request was sent to HTTPS port</title></head>\r\n</html>' };
    if (lsn.proto === 'HTTPS') { const c = A.acm.find(k => lsn.certs.includes(k.arn)); const f = tlsFail(c ? c.sans : []); if (f) return f; }
    const a = lsn.actions[0];
    if (a.Type === 'redirect') { const rc = a.RedirectConfig; const loc = `${(rc.Protocol === '#{protocol}' ? proto : rc.Protocol).toLowerCase()}://${o.host || host}:${rc.Port === '#{port}' ? port : rc.Port}${path}`; return { code: rc.StatusCode === 'HTTP_302' ? 302 : 301, headers: [`HTTP/1.1 ${rc.StatusCode === 'HTTP_302' ? '302 Found' : '301 Moved Permanently'}`, 'Server: awselb/2.0', 'Date: ' + new Date(L.clock).toUTCString(), 'Content-Type: text/html', 'Content-Length: 134', 'Connection: keep-alive', 'Location: ' + loc.replace(/:443\//, '/').replace(/:443$/, '')], body: '<html>\r\n<head><title>301 Moved Permanently</title></head>\r\n<body>\r\n<center><h1>301 Moved Permanently</h1></center>\r\n</body>\r\n</html>' }; }
    if (a.Type === 'fixed-response') { const fr = a.FixedResponseConfig; return { code: +fr.StatusCode, headers: [`HTTP/1.1 ${fr.StatusCode}`, 'Server: awselb/2.0', 'Content-Type: ' + (fr.ContentType || 'text/plain')], body: fr.MessageBody || '' }; }
    const tg = Q.tg(A, a.TargetGroupArn); const ok = tg && X.healthyTargets(A, tg).length > 0;
    if (!ok) return { code: 503, headers: ['HTTP/1.1 503 Service Temporarily Unavailable', 'Server: awselb/2.0', 'Date: ' + new Date(L.clock).toUTCString(), 'Content-Type: text/html', 'Content-Length: 162', 'Connection: keep-alive'], body: ALB_503 };
    const hc = path === '/health';
    return { code: 200, headers: ['HTTP/2 200', 'date: ' + new Date(L.clock).toUTCString(), 'content-type: ' + (hc ? 'application/json' : 'text/html; charset=utf-8'), 'server: nginx', 'strict-transport-security: max-age=31536000; includeSubDomains'], body: hc ? '{"status":"ok","app":"aurora-web","version":"2026.12.3"}' : PAGE, via: 'alb' };
  }
  if (inst) { const { A, i } = inst; const open = A.ec2.sgs.filter(s => i.sgs.includes(s.id)).some(s => s.in.some(r => r.src === '0.0.0.0/0' && (r.proto === '-1' || (r.from <= port && r.to >= port)))); if (!open) return { err: 28, msg: `curl: (28) Failed to connect to ${host} port ${port} after 10001 ms: Timeout was reached` }; if (port !== 443) return { err: 7, msg: `curl: (7) Failed to connect to ${host} port ${port} after 19 ms: Couldn't connect to server` }; const f = tlsFail(['www.aurora-sport.fr', 'aurora-sport.fr']); if (f) return f; return { code: 200, headers: ['HTTP/1.1 200 OK', 'Server: nginx/1.26.2', 'Content-Type: text/html'], body: PAGE, via: 'legacy' }; }
  return { err: 28, msg: `curl: (28) Failed to connect to ${host} port ${port} after 10002 ms: Timeout was reached` };
};

// ===================================================================== porte d'entrée unique : contrôle d'accès puis exécution de l'opération
const SVC_PREFIX = { elbv2: 'elasticloadbalancing', s3api: 's3', 'sso-admin': 'sso' };
const DENY_CODE = { ec2: 'UnauthorizedOperation', iam: 'AccessDenied', s3api: 'AccessDenied', rds: 'AccessDenied', elbv2: 'AccessDenied', autoscaling: 'AccessDenied', route53: 'AccessDenied', sts: 'AccessDenied' };
X.call = function (L, desc, svc, op, p, region) {
  const d = API[svc] && API[svc][op]; if (!d) fail('InvalidAction', `The action ${op} is not valid for this web service.`);
  const P = typeof desc === 'object' && desc.arn ? desc : principal(L, desc); if (P.err) fail(P.err[0], P.err[1], 403);
  const prefix = SVC_PREFIX[svc] || svc; const action = d.a || prefix + ':' + op;
  const global = GLOBAL_SVC.includes(prefix); const reqRegion = global ? 'us-east-1' : (region || REGION);
  const r = evaluate(L, P, action, '*', reqRegion);
  if (r.d !== 'allow') {
    ev(L, 'denied', { acct: P.acct, action, region: reqRegion, by: r.by, d: r.d });
    const code = DENY_CODE[svc] || 'AccessDeniedException'; const txt = X.denyText(P, action, '*', r);
    fail(code, svc === 'ec2' ? 'You are not authorized to perform this operation. ' + txt + (/^(Describe|Get|List)/.test(op) ? '' : '. Encoded authorization failure message: ' + b36('enc' + action + L.clock, 120)) : txt, 403);
  }
  const C = { L, P, A: L.accts[P.acct], region: global ? REGION : (region || REGION), desc };
  const res = d.r(L, C, p || {}); L.rev = (L.rev || 0) + 1; return res;
};

// ===================================================================== fichiers INI (~/.aws/config, ~/.aws/credentials)
X.ini = {
  parse: text => { const out = {}; let cur = null; for (const raw of String(text || '').split('\n')) { const l = raw.replace(/[#;].*$/, '').trim(); if (!l) continue; const m = /^\[([^\]]+)\]$/.exec(l); if (m) { cur = m[1].trim(); out[cur] = out[cur] || {}; continue; } const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(l); if (kv && cur) out[cur][kv[1].trim()] = kv[2].trim(); } return out; },
  set: (text, section, key, val) => { const lines = String(text || '').replace(/\n+$/, '').split('\n'); let i = lines.findIndex(l => l.trim() === `[${section}]`); if (i < 0) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); lines.push(`[${section}]`, `${key} = ${val}`); return lines.join('\n') + '\n'; } let j = i + 1; while (j < lines.length && !/^\[/.test(lines[j].trim())) { if (new RegExp('^\\s*' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=').test(lines[j])) { lines[j] = `${key} = ${val}`; return lines.join('\n') + '\n'; } j++; } let k = j; while (k > i + 1 && lines[k - 1].trim() === '') k--; lines.splice(k, 0, `${key} = ${val}`); return lines.join('\n') + '\n'; },
};

// ===================================================================== poste d'administration adm-ql01 : fichiers de départ
const HOME = '/home/quentin';
X.HOME = HOME;
const J = o => JSON.stringify(o, null, 2) + '\n';
const secret = seed => b36('sk:' + seed, 40).replace(/(.{8})/, '$1/').replace(/(.{20})/, '$1+').slice(0, 40);
X.cfgPre = () => `[default]\nregion = eu-west-3\noutput = json\n\n[profile gestion]\nregion = eu-west-3\noutput = json\n\n[profile prod-legacy]\nregion = eu-west-3\noutput = json\n`;
X.credPre = (L) => { const k = u => (u && u.keys[0] ? u.keys[0].id : akid('none')); return `[gestion]\naws_access_key_id = ${k(Q.user(L.accts[MGMT], 'quentin.lemaire'))}\naws_secret_access_key = ${secret('g')}\n\n[prod-legacy]\naws_access_key_id = ${k(Q.user(L.accts[PROD], 'quentin.lemaire'))}\naws_secret_access_key = ${secret('p')}\n`; };
X.cfgSso = (logs) => `[default]\nregion = eu-west-3\noutput = json\n\n[sso-session aurora]\nsso_start_url = ${IC_START}\nsso_region = eu-west-3\nsso_registration_scopes = sso:account:access\n\n[profile gestion]\nsso_session = aurora\nsso_account_id = ${MGMT}\nsso_role_name = AuroraAdmin\nregion = eu-west-3\noutput = json\n\n[profile prod-admin]\nsso_session = aurora\nsso_account_id = ${PROD}\nsso_role_name = AuroraAdmin\nregion = eu-west-3\noutput = json\n\n[profile prod-lecture]\nsso_session = aurora\nsso_account_id = ${PROD}\nsso_role_name = AuroraLecture\nregion = eu-west-3\noutput = json\n\n[profile audit-admin]\nsso_session = aurora\nsso_account_id = ${AUDIT}\nsso_role_name = AuroraAdmin\nregion = eu-west-3\noutput = json\n\n[profile prod-legacy]\nregion = eu-west-3\noutput = json\n` + (logs ? `\n[profile logs]\nrole_arn = arn:aws:iam::${LOGS}:role/OrganizationAccountAccessRole\nsource_profile = gestion\nregion = eu-west-3\n` : '');
X.cfgM3 = () => `[default]\nregion = eu-west-3\noutput = json\n\n# Préparé par Sofiane : la session SSO commune à tous les profils Identity Center\n[sso-session aurora]\nsso_start_url = ${IC_START}\nsso_region = eu-west-3\nsso_registration_scopes = sso:account:access\n\n[profile gestion]\nregion = eu-west-3\noutput = json\n\n[profile prod-admin]\nsso_session = aurora\nsso_account_id = ${PROD}\nsso_role_name = AuroraAdmin\nregion = eu-west-3\noutput = json\n\n[profile prod-lecture]\nsso_session = aurora\nsso_account_id = ${PROD}\nsso_role_name = AuroraLecture\nregion = eu-west-3\noutput = json\n\n[profile audit-admin]\nsso_session = aurora\nsso_account_id = ${AUDIT}\nsso_role_name = AuroraAdmin\nregion = eu-west-3\noutput = json\n\n[profile prod-legacy]\nregion = eu-west-3\noutput = json\n`;
const REGION_SCP = { Version: '2012-10-17', Statement: [{ Sid: 'RefuserHorsRegionsAurora', Effect: 'Deny', NotAction: ['a4b:*', 'account:*', 'acm:*', 'aws-portal:*', 'budgets:*', 'ce:*', 'cloudfront:*', 'cur:*', 'ec2:DescribeRegions', 'globalaccelerator:*', 'health:*', 'iam:*', 'identitystore:*', 'kms:*', 'organizations:*', 'pricing:*', 'route53:*', 'route53domains:*', 's3:GetAccountPublic*', 's3:ListAllMyBuckets', 's3:PutAccountPublic*', 'shield:*', 'sso:*', 'sts:*', 'support:*', 'tag:*', 'trustedadvisor:*', 'waf:*', 'wafv2:*'], Resource: '*', Condition: { StringEquals: { 'aws:RequestedRegion': ['eu-west-3', 'eu-west-1'] }, ArnNotLike: { 'aws:PrincipalArn': ['arn:aws:iam::*:role/AuroraBreakGlass'] } } }] };
const PROTECT_SCP = { Version: '2012-10-17', Statement: [{ Sid: 'RefuserSortieOrganisation', Effect: 'Deny', Action: 'organizations:LeaveOrganization', Resource: '*' }, { Sid: 'ProtegerJournalisation', Effect: 'Deny', Action: ['cloudtrail:StopLogging', 'cloudtrail:DeleteTrail', 'cloudtrail:UpdateTrail', 'cloudtrail:PutEventSelectors'], Resource: '*' }, { Sid: 'ProtegerDetection', Effect: 'Deny', Action: ['guardduty:DeleteDetector', 'guardduty:DisassociateFromAdministratorAccount', 'guardduty:UpdateDetector', 'guardduty:DeleteMembers'], Resource: '*' }, { Sid: 'RefuserRacineDesComptesMembres', Effect: 'Deny', Action: '*', Resource: '*', Condition: { StringLike: { 'aws:PrincipalArn': 'arn:aws:iam::*:root' } } }] };
const DENYALL_SCP = { Version: '2012-10-17', Statement: [{ Sid: 'ToutRefuser', Effect: 'Deny', Action: '*', Resource: '*' }] };
X.SCP = { REGION_SCP, PROTECT_SCP, DENYALL_SCP };
const TRAIL = 'aurora-org-trail';
const trailArn = `arn:aws:cloudtrail:eu-west-3:${MGMT}:trail/${TRAIL}`;
const bucketPolicyDraft = () => ({ Version: '2012-10-17', Statement: [
  { Sid: 'AWSCloudTrailAclCheck', Effect: 'Allow', Principal: { Service: 'cloudtrail.amazonaws.com' }, Action: 's3:GetBucketAcl', Resource: 'arn:aws:s3:::aurora-org-trail-LOGS_ACCOUNT_ID', Condition: { StringEquals: { 'aws:SourceArn': trailArn } } },
  { Sid: 'AWSCloudTrailWriteGestion', Effect: 'Allow', Principal: { Service: 'cloudtrail.amazonaws.com' }, Action: 's3:PutObject', Resource: `arn:aws:s3:::aurora-org-trail-LOGS_ACCOUNT_ID/AWSLogs/${MGMT}/*`, Condition: { StringEquals: { 's3:x-amz-acl': 'bucket-owner-full-control', 'aws:SourceArn': trailArn } } },
  { Sid: 'AWSCloudTrailWriteOrganisation', Effect: 'Allow', Principal: { Service: 'cloudtrail.amazonaws.com' }, Action: 's3:PutObject', Resource: 'arn:aws:s3:::aurora-org-trail-LOGS_ACCOUNT_ID/AWSLogs/o-XXXXXXXXXX/*', Condition: { StringEquals: { 's3:x-amz-acl': 'bucket-owner-full-control', 'aws:SourceArn': trailArn } } },
  { Sid: 'RefuserHorsTLS', Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: ['arn:aws:s3:::aurora-org-trail-LOGS_ACCOUNT_ID', 'arn:aws:s3:::aurora-org-trail-LOGS_ACCOUNT_ID/*'], Condition: { Bool: { 'aws:SecureTransport': 'false' } } }] });
const keyPolicyDraft = () => ({ Version: '2012-10-17', Id: 'aurora-cloudtrail-key', Statement: [
  { Sid: 'AdministrationParLeCompteLogArchive', Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::LOGS_ACCOUNT_ID:root' }, Action: 'kms:*', Resource: '*' },
  { Sid: 'ChiffrementParCloudTrail', Effect: 'Allow', Principal: { Service: 'cloudtrail.amazonaws.com' }, Action: 'kms:GenerateDataKey*', Resource: '*', Condition: { StringEquals: { 'aws:SourceArn': trailArn }, StringLike: { 'kms:EncryptionContext:aws:cloudtrail:arn': `arn:aws:cloudtrail:*:${MGMT}:trail/*` } } },
  { Sid: 'DescriptionParCloudTrail', Effect: 'Allow', Principal: { Service: 'cloudtrail.amazonaws.com' }, Action: 'kms:DescribeKey', Resource: '*' },
  { Sid: 'LectureDesJournauxParAudit', Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::AUDIT_ACCOUNT_ID:root' }, Action: ['kms:Decrypt', 'kms:ReEncryptFrom'], Resource: '*', Condition: { StringLike: { 'kms:EncryptionContext:aws:cloudtrail:arn': `arn:aws:cloudtrail:*:${MGMT}:trail/*` } } }] });
const fill = t => t.replace(/LOGS_ACCOUNT_ID/g, LOGS).replace(/AUDIT_ACCOUNT_ID/g, AUDIT).replace(/o-XXXXXXXXXX/g, ORG_ID);
X.DRAFTS = { bucketPolicyDraft, keyPolicyDraft, fill, TRAIL, trailArn };
const LT_DRAFT = { ImageId: 'ami-0a8f3c1d2e4b5a697', InstanceType: 't4g.small', SecurityGroupIds: ['sg-APP'], MetadataOptions: { HttpTokens: 'optional', HttpEndpoint: 'enabled', HttpPutResponseHopLimit: 2 }, TagSpecifications: [{ ResourceType: 'instance', Tags: [{ Key: 'Name', Value: 'aurora-web-asg' }, { Key: 'Environnement', Value: 'prod' }] }] };
const CPU50 = { PredefinedMetricSpecification: { PredefinedMetricType: 'ASGAverageCPUUtilization' }, TargetValue: 50.0 };
const failoverDraft = () => `{\n  "Comment": "Bascule www : ALB en primaire, page de maintenance S3 (Irlande) en secours",\n  "Changes": [\n    {\n      "Action": "DELETE",\n      "ResourceRecordSet": {\n        "Name": "www.aurora-sport.fr.", "Type": "A", "TTL": 300,\n        "ResourceRecords": [{ "Value": "${LEGACY_IP}" }]\n      }\n    },\n    {\n      "Action": "CREATE",\n      "ResourceRecordSet": {\n        "Name": "www.aurora-sport.fr.", "Type": "A", "SetIdentifier": "www-primaire", "Failover": "PRIMARY",\n        "AliasTarget": { "HostedZoneId": "${ALB_ZONE}", "DNSName": "dualstack.ALB_DNS_NAME.", "EvaluateTargetHealth": false }\n      }\n    },\n    {\n      "Action": "CREATE",\n      "ResourceRecordSet": {\n        "Name": "www.aurora-sport.fr.", "Type": "A", "SetIdentifier": "www-secours", "Failover": "SECONDARY",\n        "AliasTarget": { "HostedZoneId": "${S3W_ZONE}", "DNSName": "${S3W_EP}.", "EvaluateTargetHealth": false }\n      }\n    }\n  ]\n}\n`;
X.DRAFTS.failoverDraft = failoverDraft; X.DRAFTS.LT_DRAFT = LT_DRAFT; X.DRAFTS.CPU50 = CPU50;
const README = `# landing-zone — dépôt de l'équipe infra Aurora\n\nBrouillons préparés par Ondalis (prestataire) pendant l'atelier de cadrage du 2 décembre 2026.\nÀ RELIRE ET TESTER avant toute application : rien n'a été validé côté Aurora.\n\nscp/    stratégies de contrôle des services (SCP) de l'organisation\nlogs/   piste CloudTrail d'organisation : stratégie du compartiment, stratégie de clé KMS\nweb/    modèle de lancement et mise à l'échelle des serveurs web derrière l'ALB\ndns/    lot de modifications Route 53 pour la bascule de www\n\nLes valeurs en MAJUSCULES (LOGS_ACCOUNT_ID, o-XXXXXXXXXX, sg-APP…) sont des espaces réservés à remplacer.\n`;
function newShell(L) {
  const f = {};
  f[HOME + '/.aws/config'] = X.cfgPre(); f[HOME + '/.aws/credentials'] = X.credPre(L);
  f[HOME + '/landing-zone/README.md'] = README;
  f[HOME + '/landing-zone/scp/regions-autorisees.json'] = J(REGION_SCP);
  f[HOME + '/landing-zone/scp/protection-socle.json'] = J(PROTECT_SCP);
  f[HOME + '/landing-zone/scp/tout-refuser.json'] = J(DENYALL_SCP);
  f[HOME + '/landing-zone/logs/trail-bucket-policy.json'] = J(bucketPolicyDraft());
  f[HOME + '/landing-zone/logs/key-policy.json'] = J(keyPolicyDraft());
  f[HOME + '/landing-zone/web/lt-data.json'] = J(LT_DRAFT);
  f[HOME + '/landing-zone/web/cpu50.json'] = J(CPU50);
  f[HOME + '/landing-zone/dns/failover-www.json'] = failoverDraft();
  return { cwd: HOME, files: f, dirs: [HOME, HOME + '/.aws', HOME + '/landing-zone', HOME + '/landing-zone/scp', HOME + '/landing-zone/logs', HOME + '/landing-zone/web', HOME + '/landing-zone/dns'], env: {}, history: [] };
}
X.newShell = newShell;

// ===================================================================== solutions de référence (servent de bases aux missions suivantes et aux solve())
const QM = { k: 'user', acct: MGMT, name: 'quentin.lemaire' };
const SSO = acct => ({ k: 'sso', acct, pset: 'AuroraAdmin', session: 'quentin.lemaire@aurora-sport.fr' });
const OAAR = acct => ({ k: 'role', acct, role: 'OrganizationAccountAccessRole', session: 'quentin' });
X.who = { QM, SSO, OAAR };
const call = (L, who, svc, op, p, region) => X.call(L, who, svc, op, p, region);
const mgr = L => (Q.user(L.accts[MGMT], 'quentin.lemaire') && Q.user(L.accts[MGMT], 'quentin.lemaire').keys.length) ? QM : SSO(MGMT);
const ouId = (L, n) => (Q.ouByName(L, n, L.org.root.id) || {}).id;
const scpId = (L, n) => (Q.policyByName(L, n) || {}).id;
X.SOL = {
  m1: (L) => {
    if (!L.org) call(L, QM, 'organizations', 'CreateOrganization', { featureset: 'ALL' });
    for (const n of ['Security', 'Workloads', 'Sandbox']) if (!Q.ouByName(L, n, L.org.root.id)) call(L, QM, 'organizations', 'CreateOrganizationalUnit', { parentid: L.org.root.id, name: n });
    if (!Q.inOrg(L, PROD)) { const h = call(L, QM, 'organizations', 'InviteAccountToOrganization', { target: { Id: PROD, Type: 'ACCOUNT' }, notes: 'Rattachement du compte de production' }); call(L, { k: 'user', acct: PROD, name: 'quentin.lemaire' }, 'organizations', 'AcceptHandshake', { handshakeid: h.Handshake.Id }); }
    for (const [n, e] of [['aurora-log-archive', 'aws-logs@aurora-sport.fr'], ['aurora-audit', 'aws-audit@aurora-sport.fr']]) if (!L.accts[acctId(n)]) { call(L, QM, 'organizations', 'CreateAccount', { email: e, accountname: n }); }
    for (const c of L.org.creates) if (c.state === 'IN_PROGRESS') finishCreate(L, c);
    const mv = (id, ou) => { const par = L.org.accounts[id].parent; if (par !== ou) call(L, QM, 'organizations', 'MoveAccount', { accountid: id, sourceparentid: par, destinationparentid: ou }); };
    mv(LOGS, ouId(L, 'Security')); mv(AUDIT, ouId(L, 'Security')); mv(PROD, ouId(L, 'Workloads'));
  },
  m2: (L) => {
    const w = mgr(L); if (!Q.scpOn(L)) call(L, w, 'organizations', 'EnablePolicyType', { rootid: L.org.root.id, policytype: 'SERVICE_CONTROL_POLICY' });
    const reg = J(REGION_SCP).replace('"StringEquals"', '"StringNotEquals"');
    if (!Q.policyByName(L, 'AuroraRegionsAutorisees')) call(L, w, 'organizations', 'CreatePolicy', { name: 'AuroraRegionsAutorisees', type: 'SERVICE_CONTROL_POLICY', description: 'Paris et Irlande uniquement, hors services globaux', content: reg });
    else call(L, w, 'organizations', 'UpdatePolicy', { policyid: scpId(L, 'AuroraRegionsAutorisees'), content: reg });
    if (!Q.policyByName(L, 'AuroraProtectionSocle')) call(L, w, 'organizations', 'CreatePolicy', { name: 'AuroraProtectionSocle', type: 'SERVICE_CONTROL_POLICY', description: 'Journalisation, détection et appartenance à l\'organisation protégées', content: J(PROTECT_SCP) });
    const at = (n, t) => { if (!Q.targets(L, scpId(L, n)).includes(t)) call(L, w, 'organizations', 'AttachPolicy', { policyid: scpId(L, n), targetid: t }); };
    at('AuroraRegionsAutorisees', ouId(L, 'Workloads')); at('AuroraProtectionSocle', L.org.root.id);
  },
  m3: (L) => {
    X.ic.enable(L); if (L.sso.instance.source !== 'EXTERNAL_IDP') X.ic.external(L, 'https://login.microsoftonline.com/6f1c2a7e-3b9d-4e55-9a10-c7d2f4b8e913/saml2'); if (!L.sso.instance.scim) X.ic.scim(L); X.ic.sync(L);
    const w = QM.acct && Q.user(L.accts[MGMT], 'quentin.lemaire').keys.length ? QM : SSO(MGMT); const I = L.sso.instance.arn;
    const mk = (name, desc, dur, pol) => { let ps = Q.pset(L, name); if (!ps) { call(L, w, 'sso-admin', 'CreatePermissionSet', { instancearn: I, name, description: desc, sessionduration: dur }); ps = Q.pset(L, name); } else ps.duration = dur; for (const a of ps.managed.filter(x => x !== pol)) call(L, w, 'sso-admin', 'DetachManagedPolicyFromPermissionSet', { instancearn: I, permissionsetarn: ps.arn, managedpolicyarn: a }); if (!ps.managed.includes(pol)) call(L, w, 'sso-admin', 'AttachManagedPolicyToPermissionSet', { instancearn: I, permissionsetarn: ps.arn, managedpolicyarn: pol }); return ps; };
    const adm = mk('AuroraAdmin', 'Administration complète, équipe infra', 'PT4H', X.MANAGED.AdministratorAccess.arn);
    const lec = mk('AuroraLecture', 'Consultation sans accès aux données (Service Desk)', 'PT8H', X.MANAGED.ViewOnlyAccess.arn);
    const g = n => Q.group(L, n).id;
    for (const acct of [MGMT, PROD, LOGS, AUDIT]) call(L, w, 'sso-admin', 'CreateAccountAssignment', { instancearn: I, targetid: acct, targettype: 'AWS_ACCOUNT', permissionsetarn: adm.arn, principaltype: 'GROUP', principalid: g('GG-AWS-Admins') });
    call(L, w, 'sso-admin', 'CreateAccountAssignment', { instancearn: I, targetid: PROD, targettype: 'AWS_ACCOUNT', permissionsetarn: lec.arn, principaltype: 'GROUP', principalid: g('GG-AWS-Lecture') });
    for (const ps of [adm, lec]) call(L, w, 'sso-admin', 'ProvisionPermissionSet', { instancearn: I, permissionsetarn: ps.arn, targettype: 'ALL_PROVISIONED_ACCOUNTS' });
    for (const a of L.sso.assigns) a.state = 'SUCCEEDED';
    L.sso.logged = true;
    const u = Q.user(L.accts[MGMT], 'quentin.lemaire'); for (const k of u.keys.slice()) call(L, SSO(MGMT), 'iam', 'DeleteAccessKey', { username: 'quentin.lemaire', accesskeyid: k.id });
    const cf = HOME + '/.aws/config'; let t = L.shell.files[cf] || X.cfgM3();
    if (!/\[sso-session aurora\]/.test(t)) t = X.cfgM3();
    for (const [k, v] of [['sso_session', 'aurora'], ['sso_account_id', MGMT], ['sso_role_name', 'AuroraAdmin']]) t = X.ini.set(t, 'profile gestion', k, v);
    L.shell.files[cf] = t; L.con = SSO(MGMT);
  },
  m4: (L) => {
    const w = mgr(L); const LR = OAAR(LOGS);
    if (!L.org.svcAccess['cloudtrail.amazonaws.com']) call(L, w, 'organizations', 'EnableAWSServiceAccess', { serviceprincipal: 'cloudtrail.amazonaws.com' });
    let k = Q.key(L, L.accts[LOGS], 'alias/aurora-cloudtrail', REGION);
    if (!k) { const r = call(L, LR, 'kms', 'CreateKey', { description: 'Journaux CloudTrail de l\'organisation' }, REGION); call(L, LR, 'kms', 'CreateAlias', { aliasname: 'alias/aurora-cloudtrail', targetkeyid: r.KeyMetadata.KeyId }, REGION); k = Q.key(L, L.accts[LOGS], 'alias/aurora-cloudtrail', REGION); }
    if (!k.rotation) call(L, LR, 'kms', 'EnableKeyRotation', { keyid: k.id }, REGION);
    call(L, LR, 'kms', 'PutKeyPolicy', { keyid: k.id, policyname: 'default', policy: fill(J(keyPolicyDraft())) }, REGION);
    const B = 'aurora-org-trail-' + LOGS;
    if (!Q.bucket(L, B)) call(L, LR, 's3api', 'CreateBucket', { bucket: B, createbucketconfiguration: { LocationConstraint: REGION } }, REGION);
    call(L, LR, 's3api', 'PutPublicAccessBlock', { bucket: B, publicaccessblockconfiguration: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true } }, REGION);
    call(L, LR, 's3api', 'PutBucketVersioning', { bucket: B, versioningconfiguration: { Status: 'Enabled' } }, REGION);
    call(L, LR, 's3api', 'PutBucketPolicy', { bucket: B, policy: fill(J(bucketPolicyDraft())) }, REGION);
    if (!L.accts[MGMT].trails.some(t => t.name === TRAIL)) call(L, w, 'cloudtrail', 'CreateTrail', { name: TRAIL, s3bucketname: B, isorganizationtrail: true, ismultiregiontrail: true, enablelogfilevalidation: true, kmskeyid: `arn:aws:kms:eu-west-3:${LOGS}:alias/aurora-cloudtrail` }, REGION);
    call(L, w, 'cloudtrail', 'StartLogging', { name: TRAIL }, REGION);
    for (const f of ['trail-bucket-policy.json', 'key-policy.json']) { const p = HOME + '/landing-zone/logs/' + f; if (L.shell.files[p]) L.shell.files[p] = fill(L.shell.files[p]); }
  },
  m5: (L) => {
    const w = mgr(L); const AU = SSO(AUDIT);
    if (Q.gdAdmin(L) !== AUDIT) call(L, w, 'guardduty', 'EnableOrganizationAdminAccount', { adminaccountid: AUDIT }, REGION);
    call(L, AU, 'guardduty', 'UpdateOrganizationConfiguration', { detectorid: L.accts[AUDIT].gd.detector.id, autoenableorganizationmembers: 'ALL', features: [{ Name: 'S3_DATA_EVENTS', AutoEnable: 'ALL' }] }, REGION);
    if (!Q.ouByName(L, 'Suspended', L.org.root.id)) call(L, w, 'organizations', 'CreateOrganizationalUnit', { parentid: L.org.root.id, name: 'Suspended' });
    if (!Q.policyByName(L, 'AuroraToutRefuser')) call(L, w, 'organizations', 'CreatePolicy', { name: 'AuroraToutRefuser', type: 'SERVICE_CONTROL_POLICY', description: 'Quarantaine : aucune action autorisée', content: J(DENYALL_SCP) });
    if (!Q.targets(L, scpId(L, 'AuroraToutRefuser')).includes(ouId(L, 'Suspended'))) call(L, w, 'organizations', 'AttachPolicy', { policyid: scpId(L, 'AuroraToutRefuser'), targetid: ouId(L, 'Suspended') });
    if (L.accts[SANDBOX]) {
      for (const i of L.accts[SANDBOX].ec2.instances) if (i.miner && i.state === 'running') call(L, OAAR(SANDBOX), 'ec2', 'StopInstances', { instanceids: [i.id] }, REGION);
      const par = L.org.accounts[SANDBOX].parent; if (par !== ouId(L, 'Suspended')) call(L, w, 'organizations', 'MoveAccount', { accountid: SANDBOX, sourceparentid: par, destinationparentid: ouId(L, 'Suspended') });
    }
    const pp = X.gdVisible(L, L.accts[AUDIT]).filter(x => x.f.type === 'Recon:EC2/PortProbeUnprotectedPort' && !x.f.archived).map(x => x.f.id);
    if (pp.length) call(L, AU, 'guardduty', 'ArchiveFindings', { detectorid: L.accts[AUDIT].gd.detector.id, findingids: pp }, REGION);
  },
  m6: (L) => {
    const W = SSO(PROD); const A = L.accts[PROD]; const vpc = A.ec2.vpcs[0].id;
    const sub = t => A.ec2.subnets.filter(s => s.tier === t).map(s => s.id);
    const alb = Q.sgByName(A, 'aurora-alb-sg').id, app = Q.sgByName(A, 'aurora-app-sg');
    for (const r of app.in.filter(r => r.src === '0.0.0.0/0')) call(L, W, 'ec2', 'RevokeSecurityGroupIngress', { groupid: app.id, protocol: r.proto, port: String(r.from), cidr: r.src }, REGION);
    if (!app.in.some(r => r.src === alb && r.from === 80)) call(L, W, 'ec2', 'AuthorizeSecurityGroupIngress', { groupid: app.id, protocol: 'tcp', port: '80', sourcegroup: alb }, REGION);
    const lt = clone(LT_DRAFT); lt.SecurityGroupIds = [app.id]; lt.MetadataOptions.HttpTokens = 'required';
    if (!Q.lt(A, 'aurora-web-lt')) call(L, W, 'ec2', 'CreateLaunchTemplate', { launchtemplatename: 'aurora-web-lt', launchtemplatedata: lt }, REGION);
    if (!Q.tg(A, 'aurora-web-tg')) call(L, W, 'elbv2', 'CreateTargetGroup', { name: 'aurora-web-tg', protocol: 'HTTP', port: '80', vpcid: vpc, healthcheckpath: '/health', targettype: 'instance' }, REGION);
    const tg = Q.tg(A, 'aurora-web-tg'); if (tg.hc.path !== '/health') tg.hc.path = '/health';
    if (!Q.lb(A, 'aurora-web-alb')) call(L, W, 'elbv2', 'CreateLoadBalancer', { name: 'aurora-web-alb', type: 'application', scheme: 'internet-facing', subnets: sub('public'), securitygroups: [alb] }, REGION);
    const lb = Q.lb(A, 'aurora-web-alb'); const cert = A.acm.find(c => c.domain === 'www.aurora-sport.fr').arn;
    if (!A.elb.listeners.some(l => l.lb === lb.arn && l.port === 443)) call(L, W, 'elbv2', 'CreateListener', { loadbalancerarn: lb.arn, protocol: 'HTTPS', port: '443', certificates: [{ CertificateArn: cert }], sslpolicy: 'ELBSecurityPolicy-TLS13-1-2-2021-06', defaultactions: [{ Type: 'forward', TargetGroupArn: tg.arn }] }, REGION);
    if (!A.elb.listeners.some(l => l.lb === lb.arn && l.port === 80)) call(L, W, 'elbv2', 'CreateListener', { loadbalancerarn: lb.arn, protocol: 'HTTP', port: '80', defaultactions: [{ Type: 'redirect', RedirectConfig: { Protocol: 'HTTPS', Port: '443', StatusCode: 'HTTP_301' } }] }, REGION);
    if (!Q.asg(A, 'aurora-web-asg')) call(L, W, 'autoscaling', 'CreateAutoScalingGroup', { autoscalinggroupname: 'aurora-web-asg', launchtemplate: { LaunchTemplateName: 'aurora-web-lt', Version: '$Latest' }, minsize: '3', maxsize: '9', desiredcapacity: '3', vpczoneidentifier: sub('app').join(','), targetgrouparns: [tg.arn], healthchecktype: 'ELB', healthcheckgraceperiod: '300' }, REGION);
    call(L, W, 'autoscaling', 'PutScalingPolicy', { autoscalinggroupname: 'aurora-web-asg', policyname: 'cpu-50', policytype: 'TargetTrackingScaling', targettrackingconfiguration: CPU50 }, REGION);
  },
  m7: (L) => {
    const W = SSO(PROD); const A = L.accts[PROD];
    call(L, W, 'rds', 'ModifyDBInstance', { dbinstanceidentifier: 'aurora-boutique-db', multiaz: true, publiclyaccessible: false, backupretentionperiod: '14', deletionprotection: true, applyimmediately: true }, REGION);
    call(L, W, 'rds', 'RebootDBInstance', { dbinstanceidentifier: 'aurora-boutique-db', forcefailover: true }, REGION);
    const z = A.r53.zones[0]; const lb = Q.lb(A, 'aurora-web-alb');
    const cur = z.records.find(r => r.Name === 'www.aurora-sport.fr.' && r.Type === 'A' && !r.SetIdentifier);
    const ch = []; if (cur) ch.push({ Action: 'DELETE', ResourceRecordSet: clone(cur) });
    ch.push({ Action: 'UPSERT', ResourceRecordSet: { Name: 'www.aurora-sport.fr.', Type: 'A', SetIdentifier: 'www-primaire', Failover: 'PRIMARY', AliasTarget: { HostedZoneId: ALB_ZONE, DNSName: 'dualstack.' + lb.dns + '.', EvaluateTargetHealth: true } } });
    ch.push({ Action: 'UPSERT', ResourceRecordSet: { Name: 'www.aurora-sport.fr.', Type: 'A', SetIdentifier: 'www-secours', Failover: 'SECONDARY', AliasTarget: { HostedZoneId: S3W_ZONE, DNSName: S3W_EP + '.', EvaluateTargetHealth: false } } });
    call(L, W, 'route53', 'ChangeResourceRecordSets', { hostedzoneid: z.id, changebatch: { Comment: 'Bascule www', Changes: ch } });
  },
};

// mise en place du bac à sable de Thomas (avant la mission 5) et du sabotage du boss
X.mkSandbox = (L) => {
  if (L.accts[SANDBOX]) return;
  call(L, mgr(L), 'organizations', 'CreateAccount', { email: 'aws-sandbox@aurora-sport.fr', accountname: 'aurora-sandbox' });
  for (const c of L.org.creates) if (c.state === 'IN_PROGRESS') finishCreate(L, c);
  const A = L.accts[SANDBOX]; A.created = T0 - 9 * D; L.org.accounts[SANDBOX].t = T0 - 9 * D;
  call(L, mgr(L), 'organizations', 'MoveAccount', { accountid: SANDBOX, sourceparentid: L.org.root.id, destinationparentid: ouId(L, 'Sandbox') });
  const vpc = { id: 'vpc-0' + hex('sbx-vpc', 16), cidr: '172.31.0.0/16', name: 'default', region: REGION, tags: {} }; A.ec2.vpcs.push(vpc);
  const sn = { id: 'subnet-0' + hex('sbx-sn', 16), name: 'default-a', cidr: '172.31.16.0/20', az: 'eu-west-3a', vpc: vpc.id, tier: 'public', mapPublic: true, tags: {} }; A.ec2.subnets.push(sn);
  const sg = { id: 'sg-0' + hex('sbx-sg', 16), name: 'launch-wizard-1', desc: 'launch-wizard-1 created 2026-12-05T16:12:44.913Z', vpc: vpc.id, in: [{ proto: 'tcp', from: 22, to: 22, src: '0.0.0.0/0' }], out: [{ proto: '-1', from: null, to: null, src: '0.0.0.0/0' }], tags: {} }; A.ec2.sgs.push(sg);
  A.ec2.instances.push({ id: 'i-0' + hex('sbx-miner', 16), name: 'test-thomas', type: 'c7i.2xlarge', az: 'eu-west-3a', subnet: sn.id, vpc: vpc.id, sgs: [sg.id], state: 'running', region: REGION, launched: T0 - 9 * D, ami: 'ami-0c1f2e3d4b5a69788', privIp: '172.31.21.144', pubIp: '35.180.' + (hash('sbx1') % 200 + 20) + '.' + (hash('sbx2') % 200 + 20), imds: 'optional', miner: true, tags: { Name: 'test-thomas' } });
};
X.sabotage = (L) => {
  const A = L.accts[PROD]; const M = L.accts[MGMT]; const t = L.clock;
  // la zone d'atterrissage (missions 1 à 7) a été construite il y a neuf jours, pas ce lundi matin : on recale ses horodatages
  const back = 9 * D, fresh = x => x != null && x >= T0 - MIN;
  for (const B of Object.values(L.accts)) {
    for (const e of B.ct) if (fresh(e.t)) e.t -= back;
    for (const tr of B.trails) for (const k of ['created', 'startT', 'lastDelivery', 'lastDigest']) if (fresh(tr[k])) tr[k] -= back;
    for (const x of [].concat(B.asg.groups, B.elb.lbs, B.elb.tgs, B.kms)) if (fresh(x.created)) x.created -= back;
  }
  const reg = scpId(L, 'AuroraRegionsAutorisees'), wl = ouId(L, 'Workloads');
  L.org.attach[reg] = (L.org.attach[reg] || []).filter(x => x !== wl);
  const sof = `AWSReservedSSO_AuroraAdmin_${hex('sof', 16)}/sofiane.benali@aurora-sport.fr`;
  M.ct.push({ id: uuid('ct-detach'), t: t - 62 * H, name: 'DetachPolicy', user: 'sofiane.benali@aurora-sport.fr', src: 'organizations.amazonaws.com', detail: 'AuroraRegionsAutorisees ← ' + wl, arn: `arn:aws:sts::${MGMT}:assumed-role/${sof}` });
  const tr = M.trails.find(x => x.name === TRAIL); tr.logging = false; tr.stopT = t - 61 * H; tr.lastDelivery = tr.stopT - 4 * MIN; if (tr.lastDigest != null) tr.lastDigest = tr.stopT - 30 * MIN;
  M.ct.push({ id: uuid('ct-stop'), t: t - 61 * H, name: 'StopLogging', user: 'sofiane.benali@aurora-sport.fr', src: 'cloudtrail.amazonaws.com', region: REGION, arn: `arn:aws:sts::${MGMT}:assumed-role/${sof}`, res: ['AWS::CloudTrail::Trail', tr.arn] });
  const dv = { id: 'vpc-0' + hex('use1-vpc', 16) };
  for (let k = 0; k < 2; k++) { const id = 'i-0' + hex('rogue' + k, 16); A.ec2.instances.push({ id, name: '', type: 'c7i.8xlarge', az: 'us-east-1' + 'ab'[k], subnet: 'subnet-0' + hex('use1-sn' + k, 16), vpc: dv.id, sgs: ['sg-0' + hex('use1-sg', 16)], state: 'running', region: 'us-east-1', launched: t - 40 * H, ami: 'ami-0e2c8caa4b6378d8c', privIp: '172.31.' + (10 + k) + '.' + (40 + k), pubIp: '54.' + (160 + k) + '.' + (hash('r' + k) % 200 + 10) + '.' + (hash('s' + k) % 200 + 10), imds: 'optional', tags: {} }); A.ct.push({ id: uuid('ct-run' + k), t: t - 40 * H + k * 9000, name: 'RunInstances', user: 'ondalis-deploy', utype: 'IAMUser', arn: `arn:aws:iam::${PROD}:user/ondalis-deploy`, src: 'ec2.amazonaws.com', region: 'us-east-1', ip: '198.51.100.77', key: Q.user(A, 'ondalis-deploy').keys[0].id, res: ['AWS::EC2::Instance', id] }); }
  const od = Q.user(A, 'ondalis-deploy'); od.keys[0].lastUsed = t - 3 * H; od.keys[0].svc = 'ec2'; od.keys[0].region = 'us-east-1';
  const g = Q.asg(A, 'aurora-web-asg'); g.subnets = [A.ec2.subnets.find(s => s.name === 'aurora-app-a').id]; reconcile(L, A, g);
  A.ct.push({ id: uuid('ct-asg'), t: t - 60 * H, name: 'UpdateAutoScalingGroup', user: 'sofiane.benali@aurora-sport.fr', src: 'autoscaling.amazonaws.com', region: REGION, arn: `arn:aws:sts::${PROD}:assumed-role/${sof}` });
  const db = Q.db(A, 'aurora-boutique-db'); db.multiAZ = false; db.az2 = null; dbEv(L, A, db, 'Finished applying modification to convert to a Single-AZ DB Instance', ['configuration change']);
  A.ct.push({ id: uuid('ct-rds'), t: t - 60 * H + 600000, name: 'ModifyDBInstance', user: 'sofiane.benali@aurora-sport.fr', src: 'rds.amazonaws.com', region: REGION, arn: `arn:aws:sts::${PROD}:assumed-role/${sof}`, res: ['AWS::RDS::DBInstance', 'aurora-boutique-db'] });
  L.sso.logged = false;
};

X.BASES = {
  org: L => X.SOL.m1(L),
  scp: L => X.SOL.m2(L),
  sso: L => { X.SOL.m3(L); L.shell.files[HOME + '/.aws/config'] = X.cfgSso(false); L.shell.files[HOME + '/.aws/credentials'] = `[prod-legacy]\naws_access_key_id = ${Q.user(L.accts[PROD], 'quentin.lemaire').keys[0].id}\naws_secret_access_key = ${secret('p')}\n`; L.sso.logged = false; },
  logs: L => { X.SOL.m4(L); L.shell.files[HOME + '/.aws/config'] = X.cfgSso(true); },
  gd: L => { X.mkSandbox(L); X.SOL.m5(L); },
  web: L => X.SOL.m6(L),
  data: L => { X.SOL.m7(L); for (const f of ['failover-www.json']) { const p = HOME + '/landing-zone/dns/' + f; L.shell.files[p] = L.shell.files[p].replace('"TTL": 300', '"TTL": 60').replace('dualstack.ALB_DNS_NAME.", "EvaluateTargetHealth": false', 'dualstack.' + Q.lb(L.accts[PROD], 'aurora-web-alb').dns + '.", "EvaluateTargetHealth": true'); } },
};

// ===================================================================== laboratoire, horloge, persistance
function createLab(spec = {}) {
  const L = { clock: T0, ev: [], ui: { route: (spec.console && spec.console.start) || 'home' }, R: {}, rev: 0, seq: 1 };
  buildBase(L); L.shell = newShell(L); L.con = QM;
  for (const b of [].concat(spec.base || [])) X.BASES[b](L);
  if (typeof spec.setup === 'function') spec.setup(L, X);
  L.clock = T0 + 5 * MIN; L.ev = []; L.rev = 0;
  return L;
}
X.createLab = createLab;
X.tick = (L, ms) => { const moved = advance(L, Math.max(0, Math.min(ms || 0, 5000))); return moved; };
X.snapshot = L => { const o = {}; for (const k of Object.keys(L)) if (k !== 'R') o[k] = L[k]; return JSON.stringify({ v: 1, L: o }); };
X.restore = (spec, json) => {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return createLab(spec); }
  if (!d || d.v !== 1 || !d.L || !d.L.accts) return createLab(spec);
  const L = d.L; L.R = {}; L.ui = L.ui || { route: 'home' }; L.ev = L.ev || []; return L;
};

// ===================================================================== API des objectifs
X.api = {
  q: Q, can: X.can, decision: X.decision, resolve, http: X.http, ssoAccess: X.ssoAccess, trailDelivery, ini: X.ini,
  event: (L, name, pred) => L.ev.some(e => e.name === name && (!pred || pred(e))),
  file: (L, p) => L.shell.files[p.replace(/^~/, HOME)] || null,
  acct: (L, id) => L.accts[id] || null,
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
