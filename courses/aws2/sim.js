/* Uptime · AWS 2 : l'architecture — modèle d'état de l'organisation AWS d'Aurora (sans DOM).
   Plusieurs comptes (gestion, prod, log-archive, audit, bac à sable), AWS Organizations et SCP, IAM Identity Center,
   CloudTrail d'organisation, KMS, GuardDuty délégué, ALB / Auto Scaling multi-AZ, RDS Multi-AZ, Route 53 en bascule.
   Toutes les opérations passent par X.call(L, qui, service, opération, paramètres, région) : contrôle IAM + SCP réel,
   réponses au format de l'API, erreurs au format AWS. L'état est sérialisable en JSON (snapshot / restore).
   Ce fichier : noyau du modèle (utilitaires, constantes, langage de stratégie, monde de départ, requêtes, autorisation,
   journal), Organizations, STS / IAM, IAM Identity Center et porte d'entrée X.call. Suite : sim-services.js (journalisation,
   sécurité, réseau, calcul, DNS) puis sim-lab.js (poste d'administration, solutions de référence, laboratoire). */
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

class AwsError extends Error { constructor(code, msg, http) { super(msg); this.code = code; this.http = http || 400; } }
X.AwsError = AwsError;
const fail = (code, msg, http) => { throw new AwsError(code, msg, http); };
X.fail = fail;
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
X.buildBase = buildBase;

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
  for (const A of Object.values(L.accts)) for (const t of A.trails) if (t.logging && L.clock - (t.lastDelivery || 0) > 5 * MIN) { const r = X.trailDelivery(L, t); if (r.ok) { X.deliverLogs(L, t); moved = true; } }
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
X.req = req; X.def = def; X.needMgmt = needMgmt;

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
})(typeof window !== 'undefined' ? window : globalThis);
