/* Uptime · AWS 2 — modèle, fin (après sim-services.js) : poste d'administration adm-ql01 (fichiers de départ, brouillons),
   solutions de référence (bases des missions suivantes et des solve()), laboratoire, horloge, persistance, API des objectifs. */
(function (G) {
'use strict';
const X = G.AWS2; const Q = X.q;
const { clone, hash, hex, b36, D, H, MIN } = X.util;
const { T0, MGMT, PROD, LOGS, AUDIT, SANDBOX, ORG_ID, REGION, IC_START, ALB_ZONE, S3W_ZONE, S3W_EP, LEGACY_IP, acctId, akid, buildBase, advance, finishCreate, uuid, reconcile, resolve, trailDelivery, dbEv } = X;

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
