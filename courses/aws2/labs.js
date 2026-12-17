/* Uptime · AWS 2 — missions (window.LABS). Le terminal adm-ql01 (AWS CLI v2) et la console AWS partagent le même état ;
   chaque objectif vérifie l'état réel de l'organisation simulée (décision SCP calculée, livraison CloudTrail, santé des cibles, résolution DNS…). */
(function (G) {
'use strict';
const X = G.AWS2; const Q = X.q;
const { MGMT, PROD, LOGS, AUDIT, SANDBOX } = X;
const acct = (L, id) => L.accts[id] || null;
const ou = (L, n) => L.org ? Q.ouByName(L, n, L.org.root.id) : null;
const parentName = (L, id) => { if (!L.org || !L.org.accounts[id]) return null; const p = L.org.accounts[id].parent; return p === L.org.root.id ? 'Root' : (Q.ou(L, p) || {}).name; };
const pol = (L, n) => Q.policyByName(L, n);
const attachedTo = (L, n, target) => { const p = pol(L, n); return !!p && !!target && Q.targets(L, p.id).includes(target); };
const PU = { k: 'user', acct: PROD, name: 'quentin.lemaire' };
const PA = { k: 'sso', acct: PROD, pset: 'AuroraAdmin', session: 'quentin.lemaire@aurora-sport.fr' };
const LR = { k: 'role', acct: LOGS, role: 'OrganizationAccountAccessRole', session: 'quentin' };
const dec = (L, who, a, r) => X.decision(L, who, a, r);
const scpDeny = (L, who, a, r) => { const d = dec(L, who, a, r); return d.d === 'explicitDeny' && d.by === 'scp'; };
const allow = (L, who, a, r) => dec(L, who, a, r).d === 'allow';
const prodA = L => acct(L, PROD);
const asg = L => Q.asg(prodA(L), 'aurora-web-asg');
const tg = L => Q.tg(prodA(L), 'aurora-web-tg');
const alb = L => Q.lb(prodA(L), 'aurora-web-alb');
const db = L => Q.db(prodA(L), 'aurora-boutique-db');
const zone = L => prodA(L).r53.zones[0];
const wwwRecs = L => zone(L).records.filter(r => r.Name === 'www.aurora-sport.fr.' && r.Type === 'A');
const asgAzs = L => { const g = asg(L); return g ? new Set(g.subnets.map(s => (Q.subnet(prodA(L), s) || {}).az)) : new Set(); };
const healthyAzs = L => { const t = tg(L); if (!t) return new Set(); const A = prodA(L); return new Set(X.healthyTargets(A, t).map(id => Q.inst(A, id).az)); };
const allHealthy = L => { const t = tg(L); if (!t) return false; const A = prodA(L); const ids = X.tgTargets(A, t); return ids.length > 0 && ids.every(id => X.targetHealth(A, t, id).State === 'healthy'); };
const orgTrail = L => Q.orgTrail(L);
const trailOk = L => { const t = orgTrail(L); return !!t && t.logging && X.trailDelivery(L, t).ok && !!t.lastDelivery; };
const ev = (L, n, f) => L.ev.some(e => e.name === n && (!f || f(e)));
const sandboxSetup = L => X.mkSandbox(L);

// rejoue une solution terminal (bouton « Appliquer la solution » des missions mixtes)
const replay = (lab) => (L) => { const E = X.engine || G.ENGINE; const S = E.session(L, 'adm-ql01'); for (const l of String(lab.solution['adm-ql01']).split('\n')) E.exec(S, l); };
const T = { 'adm-ql01': {} };

const LABS = [
// ======================================================================= 1
{ id: 'aws2-1', n: 1, title: 'Une organisation, pas un compte', level: 'Fondation', mins: 25, tag: 'Organizations',
  routers: T, firstWindow: 't:adm-ql01', console: { start: 'org' },
  brief: `<p>Karim a ouvert un compte AWS neuf, <b>aurora-gestion</b> (<code>${MGMT}</code>), qui ne portera <b>aucune charge de travail</b> : il servira de compte de gestion de l'organisation. Le compte historique du site, <b>aurora-prod</b> (<code>${PROD}</code>), vit toujours seul.</p>
  <p>Depuis ton poste <code>adm-ql01</code>, avec le profil <code>gestion</code> (clé d'accès temporaire de <code>quentin.lemaire</code>, à supprimer en mission 3) :</p>
  <ol><li>crée l'organisation avec <b>toutes les fonctionnalités</b> ;</li><li>crée deux comptes neufs : <code>aurora-log-archive</code> (<code>aws-logs@aurora-sport.fr</code>) et <code>aurora-audit</code> (<code>aws-audit@aurora-sport.fr</code>) ;</li><li>crée les OU <code>Security</code>, <code>Workloads</code> et <code>Sandbox</code> sous la racine ;</li><li><b>invite</b> aurora-prod, puis accepte l'invitation <b>depuis</b> aurora-prod (profil <code>prod-legacy</code>) ;</li><li>range chaque compte : log-archive et audit dans <code>Security</code>, prod dans <code>Workloads</code>. Seul le compte de gestion reste à la racine.</li></ol>
  <p class="tip">La création d'un compte est <b>asynchrone</b> : <code>create-account</code> rend un identifiant de requête <code>car-…</code>, le compte n'apparaît dans <code>list-accounts</code> qu'une fois l'état <code>SUCCEEDED</code>.</p>`,
  objectives: [
    { t: 'L\'organisation existe, en mode « toutes fonctionnalités », avec aurora-gestion comme compte de gestion', c: L => !!L.org && L.org.feature === 'ALL' && L.org.mgmt === MGMT },
    { t: 'Les OU Security, Workloads et Sandbox existent directement sous la racine', c: L => ['Security', 'Workloads', 'Sandbox'].every(n => !!ou(L, n)) },
    { t: 'aurora-prod a accepté l\'invitation et se trouve dans l\'OU Workloads', c: L => Q.inOrg(L, PROD) && L.org.accounts[PROD].joined === 'INVITED' && parentName(L, PROD) === 'Workloads' },
    { t: 'aurora-log-archive est créé et rangé dans Security', c: L => Q.inOrg(L, LOGS) && parentName(L, LOGS) === 'Security' },
    { t: 'aurora-audit est créé et rangé dans Security', c: L => Q.inOrg(L, AUDIT) && parentName(L, AUDIT) === 'Security' },
    { t: 'Aucun compte membre ne reste à la racine (seul aurora-gestion y est)', c: L => !!L.org && Object.keys(L.org.accounts).length >= 4 && Object.entries(L.org.accounts).every(([id, a]) => id === MGMT || a.parent !== L.org.root.id) },
  ],
  hints: [
    'Sans profil, la CLI ne trouve aucun identifiant : <code>export AWS_PROFILE=gestion</code>, puis vérifie qui tu es avec <code>aws sts get-caller-identity</code>.',
    'Ordre conseillé : <code>aws organizations create-organization --feature-set ALL</code>, puis lance tout de suite les deux <code>aws organizations create-account --email … --account-name …</code> : pendant leur création, tu feras le reste.',
    'L\'identifiant de la racine se récupère avec <code>ROOT_ID=$(aws organizations list-roots --query \'Roots[0].Id\' --output text)</code>. Une OU : <code>aws organizations create-organizational-unit --parent-id $ROOT_ID --name Security</code>. Invitation : <code>aws organizations invite-account-to-organization --target Id=418275930162,Type=ACCOUNT</code> (garde l\'Id <code>h-…</code>), puis <code>aws organizations accept-handshake --handshake-id h-… --profile prod-legacy</code>.',
    'Pour déplacer : <code>aws organizations move-account --account-id &lt;id&gt; --source-parent-id $ROOT_ID --destination-parent-id &lt;ou-…&gt;</code>. Les ID se capturent avec des filtres JMESPath, par exemple <code>--query "Accounts[?Name==\'aurora-audit\'].Id" --output text</code>.',
  ],
  solution: { 'adm-ql01': `aws sts get-caller-identity
export AWS_PROFILE=gestion
aws sts get-caller-identity
aws organizations create-organization --feature-set ALL
aws organizations create-account --email aws-logs@aurora-sport.fr --account-name aurora-log-archive
aws organizations create-account --email aws-audit@aurora-sport.fr --account-name aurora-audit
ROOT_ID=$(aws organizations list-roots --query 'Roots[0].Id' --output text)
aws organizations create-organizational-unit --parent-id $ROOT_ID --name Security
aws organizations create-organizational-unit --parent-id $ROOT_ID --name Workloads
aws organizations create-organizational-unit --parent-id $ROOT_ID --name Sandbox
HS=$(aws organizations invite-account-to-organization --target Id=418275930162,Type=ACCOUNT --notes "Rattachement du compte de production" --query Handshake.Id --output text)
aws organizations accept-handshake --handshake-id $HS --profile prod-legacy --query Handshake.State
aws organizations list-create-account-status --query 'CreateAccountStatuses[].[AccountName,State,AccountId]' --output table
SEC=$(aws organizations list-organizational-units-for-parent --parent-id $ROOT_ID --query "OrganizationalUnits[?Name=='Security'].Id" --output text)
WL=$(aws organizations list-organizational-units-for-parent --parent-id $ROOT_ID --query "OrganizationalUnits[?Name=='Workloads'].Id" --output text)
LOGS_ID=$(aws organizations list-accounts --query "Accounts[?Name=='aurora-log-archive'].Id" --output text)
AUDIT_ID=$(aws organizations list-accounts --query "Accounts[?Name=='aurora-audit'].Id" --output text)
aws organizations move-account --account-id $LOGS_ID --source-parent-id $ROOT_ID --destination-parent-id $SEC
aws organizations move-account --account-id $AUDIT_ID --source-parent-id $ROOT_ID --destination-parent-id $SEC
aws organizations move-account --account-id 418275930162 --source-parent-id $ROOT_ID --destination-parent-id $WL
aws organizations list-children --parent-id $ROOT_ID --child-type ACCOUNT
aws organizations list-accounts --query 'Accounts[].[Name,Id,JoinedMethod]' --output table` },
},
// ======================================================================= 2
{ id: 'aws2-2', n: 2, title: 'Les garde-fous', level: 'Fondation', mins: 25, tag: 'SCP',
  routers: T, firstWindow: 't:adm-ql01', base: ['org'], console: { start: 'org/policies' },
  brief: `<p>L'organisation est en place. Karim veut deux garde-fous <b>qu'aucun administrateur d'un compte membre ne puisse contourner</b> :</p>
  <ol><li><b>Régions</b> : les comptes de l'OU <code>Workloads</code> ne travaillent qu'en <b>Paris (eu-west-3)</b> et <b>Irlande (eu-west-1)</b>, sans casser les services globaux (IAM, Organizations, Route 53…) ;</li><li><b>Socle</b> : à la racine, personne ne peut quitter l'organisation, couper la journalisation CloudTrail, désactiver GuardDuty, ni utiliser l'utilisateur racine d'un compte membre.</li></ol>
  <p>Ondalis a rédigé les deux documents dans <code>~/landing-zone/scp/</code>. <b>Rien n'a été testé.</b> Active le type de stratégie SCP, crée les deux stratégies, attache-les, puis <b>prouve</b> leur effet depuis le compte prod (profil <code>prod-legacy</code>).</p>
  <p class="tip">Un brouillon qui « passe » la validation JSON n'est pas une stratégie juste. Teste aussi ce qui doit <b>rester autorisé</b>.</p>`,
  objectives: [
    { t: 'Les stratégies de contrôle des services (SCP) sont activées sur la racine', c: L => Q.scpOn(L) },
    { t: 'AuroraRegionsAutorisees est attachée à Workloads : un lancement d\'instance en us-east-1 depuis prod est refusé par SCP', c: L => attachedTo(L, 'AuroraRegionsAutorisees', (ou(L, 'Workloads') || {}).id) && scpDeny(L, PU, 'ec2:RunInstances', 'us-east-1') },
    { t: 'Rien n\'est cassé : en prod, EC2 à Paris et en Irlande et IAM (service global) restent autorisés', c: L => allow(L, PU, 'ec2:DescribeInstances', 'eu-west-3') && allow(L, PU, 'ec2:RunInstances', 'eu-west-1') && allow(L, PU, 'iam:ListRoles', 'us-east-1') },
    { t: 'AuroraProtectionSocle est attachée à la racine : quitter l\'organisation et arrêter CloudTrail sont refusés aux comptes membres', c: L => !!L.org && attachedTo(L, 'AuroraProtectionSocle', L.org.root.id) && scpDeny(L, PU, 'organizations:LeaveOrganization') && scpDeny(L, LR, 'cloudtrail:StopLogging', 'eu-west-3') },
    { t: 'Tu as constaté en CLI un refus « explicit deny in a service control policy » depuis le compte prod', c: L => ev(L, 'denied', e => e.acct === PROD && e.by === 'scp' && e.d === 'explicitDeny') },
  ],
  hints: [
    'Lis les brouillons : <code>cd ~/landing-zone/scp</code> puis <code>cat regions-autorisees.json</code>. Que se passe-t-il pour une requête vers eu-west-3 avec l\'opérateur de condition utilisé ?',
    'Activation : <code>aws organizations enable-policy-type --root-id $ROOT_ID --policy-type SERVICE_CONTROL_POLICY</code>. Création : <code>aws organizations create-policy --name AuroraRegionsAutorisees --type SERVICE_CONTROL_POLICY --description "…" --content file://regions-autorisees.json</code>.',
    'Le brouillon refuse quand la région <b>est</b> Paris ou l\'Irlande (<code>StringEquals</code>) : c\'est l\'inverse. Corrige avec <code>sed -i \'s/"StringEquals"/"StringNotEquals"/\' regions-autorisees.json</code>, puis <code>aws organizations update-policy --policy-id p-… --content file://regions-autorisees.json</code> si elle existe déjà.',
    'Attache : <code>aws organizations attach-policy --policy-id &lt;p-…&gt; --target-id &lt;ou-… de Workloads&gt;</code> et l\'autre sur <code>$ROOT_ID</code>. Tests : <code>aws ec2 describe-instances --region us-east-1 --profile prod-legacy</code> (refusé), <code>--region eu-west-3</code> (autorisé), <code>aws iam list-roles --profile prod-legacy</code>, <code>aws organizations leave-organization --profile prod-legacy</code>.',
  ],
  solution: { 'adm-ql01': `export AWS_PROFILE=gestion
cd ~/landing-zone/scp
cat regions-autorisees.json
ROOT_ID=$(aws organizations list-roots --query 'Roots[0].Id' --output text)
aws organizations enable-policy-type --root-id $ROOT_ID --policy-type SERVICE_CONTROL_POLICY
aws organizations list-policies-for-target --target-id $ROOT_ID --filter SERVICE_CONTROL_POLICY --query 'Policies[].Name'
sed -i 's/"StringEquals"/"StringNotEquals"/' regions-autorisees.json
grep -n '"StringNotEquals"' regions-autorisees.json
REG=$(aws organizations create-policy --name AuroraRegionsAutorisees --type SERVICE_CONTROL_POLICY --description "Paris et Irlande uniquement, hors services globaux" --content file://regions-autorisees.json --query Policy.PolicySummary.Id --output text)
PROT=$(aws organizations create-policy --name AuroraProtectionSocle --type SERVICE_CONTROL_POLICY --description "Journalisation, detection et appartenance protegees" --content file://protection-socle.json --query Policy.PolicySummary.Id --output text)
WL=$(aws organizations list-organizational-units-for-parent --parent-id $ROOT_ID --query "OrganizationalUnits[?Name=='Workloads'].Id" --output text)
aws organizations attach-policy --policy-id $REG --target-id $WL
aws organizations attach-policy --policy-id $PROT --target-id $ROOT_ID
aws organizations list-targets-for-policy --policy-id $REG --query 'Targets[].[Name,Type]' --output text
aws ec2 describe-instances --region us-east-1 --profile prod-legacy
aws ec2 describe-instances --region eu-west-3 --profile prod-legacy --query 'Reservations[].Instances[].InstanceId' --output text
aws iam list-roles --profile prod-legacy --query 'Roles[].RoleName'
aws organizations leave-organization --profile prod-legacy` },
},
// ======================================================================= 3
{ id: 'aws2-3', n: 3, title: 'Une seule identité', level: 'Intermédiaire', mins: 30, tag: 'IAM Identity Center',
  routers: T, firstWindow: 'c:aws', base: ['org', 'scp'], console: { start: 'sso' },
  setup: L => { L.shell.files[X.HOME + '/.aws/config'] = X.cfgM3(); },
  brief: `<p>Aujourd'hui, chacun a un utilisateur IAM <b>par compte</b>, avec ses mots de passe et ses clés. Karim veut une seule porte d'entrée : <b>IAM Identity Center</b>, fédéré à l'<b>Entra ID</b> d'Aurora (MFA, départs gérés par les RH, groupes existants).</p>
  <ol><li><b>Console</b> (compte de gestion) : active Identity Center (instance d'organisation, région Paris), choisis <b>Entra ID comme fournisseur d'identité externe</b> (métadonnées SAML), active l'<b>approvisionnement automatique SCIM</b>, puis synchronise ;</li>
  <li>crée deux <b>ensembles d'autorisations</b> : <code>AuroraAdmin</code> (AdministratorAccess, session de <b>4 h au plus</b>) et <code>AuroraLecture</code> pour le Service Desk : voir les ressources <b>sans lire les données</b> ;</li>
  <li>affecte <code>GG-AWS-Admins</code> → AuroraAdmin sur gestion, prod, log-archive et audit, et <code>GG-AWS-Lecture</code> → AuroraLecture sur prod ;</li>
  <li><b>Terminal</b> : bascule ton profil <code>gestion</code> sur Identity Center (<code>aws configure set</code>), connecte-toi (<code>aws sso login</code>) puis <b>supprime</b> ta clé d'accès longue durée dans aurora-gestion.</li></ol>`,
  objectives: [
    { t: 'Identity Center est activé (instance d\'organisation) avec Entra ID comme fournisseur d\'identité externe', c: L => !!L.sso.instance && L.sso.instance.source === 'EXTERNAL_IDP' },
    { t: 'L\'approvisionnement SCIM est actif et les groupes Entra sont synchronisés', c: L => !!L.sso.instance && L.sso.instance.scim && !!Q.group(L, 'GG-AWS-Admins') && !!Q.group(L, 'GG-AWS-Lecture') },
    { t: 'AuroraAdmin : AdministratorAccess, durée de session de 4 h au plus', c: L => { const p = Q.pset(L, 'AuroraAdmin'); if (!p) return false; const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(p.duration) || []; return p.managed.includes(X.MANAGED.AdministratorAccess.arn) && (+(m[1] || 0)) * 60 + (+(m[2] || 0)) <= 240; } },
    { t: 'AuroraLecture : ViewOnlyAccess uniquement (pas ReadOnlyAccess, qui lit les données)', c: L => { const p = Q.pset(L, 'AuroraLecture'); return !!p && p.managed.length === 1 && p.managed[0] === X.MANAGED.ViewOnlyAccess.arn; } },
    { t: 'GG-AWS-Admins a AuroraAdmin, provisionné et à jour, sur gestion, prod, log-archive et audit', c: L => [MGMT, PROD, LOGS, AUDIT].every(a => X.ssoAccess(L, 'quentin.lemaire', a, 'AuroraAdmin') && Q.pset(L, 'AuroraAdmin').prov[a] === Q.pset(L, 'AuroraAdmin').ver) },
    { t: 'GG-AWS-Lecture a AuroraLecture sur prod (Léa peut consulter, sans rien modifier)', c: L => X.ssoAccess(L, 'lea.martin', PROD, 'AuroraLecture') && Q.pset(L, 'AuroraLecture').prov[PROD] === Q.pset(L, 'AuroraLecture').ver && !X.can(L, { k: 'sso', acct: PROD, pset: 'AuroraLecture' }, 's3:GetObject') },
    { t: 'Le profil CLI gestion passe par Identity Center et la clé longue durée de quentin.lemaire est supprimée', c: L => { const s = X.ini.parse(L.shell.files[X.HOME + '/.aws/config'] || '')['profile gestion'] || {}; const u = Q.user(acct(L, MGMT), 'quentin.lemaire'); return s.sso_session === 'aurora' && s.sso_account_id === MGMT && s.sso_role_name === 'AuroraAdmin' && !!u && u.keys.length === 0; } },
  ],
  hints: [
    'Console AWS (en haut à droite, tu es <code>quentin.lemaire</code> sur aurora-gestion) &gt; <b>IAM Identity Center</b> &gt; <b>Activer</b>. Puis <b>Paramètres</b> &gt; onglet <b>Source d\'identité</b> &gt; <b>Actions</b> &gt; <b>Modifier la source d\'identité</b> &gt; <b>Fournisseur d\'identité externe</b> (l\'assistant importe les métadonnées SAML de l\'application Entra ID).',
    'Dans la même page, <b>Approvisionnement automatique</b> &gt; Activer, puis <b>Synchroniser maintenant</b> : les groupes GG-AWS-* arrivent d\'Entra. Les ensembles d\'autorisations se créent dans le menu du même nom (ou en CLI avec <code>aws sso-admin create-permission-set</code>).',
    'Le Service Desk doit <b>voir</b> sans <b>lire</b> : <code>ReadOnlyAccess</code> autorise <code>s3:GetObject</code> (donc les sauvegardes et exports), <code>job-function/ViewOnlyAccess</code> non. Affectations : menu <b>Comptes AWS</b> &gt; sélectionne les comptes &gt; Affecter des utilisateurs ou des groupes.',
    'Terminal : <code>aws configure set profile.gestion.sso_session aurora</code>, idem pour <code>sso_account_id 731296548820</code> et <code>sso_role_name AuroraAdmin</code> ; <code>aws sso login --sso-session aurora</code> ; puis <code>aws iam list-access-keys --user-name quentin.lemaire --profile gestion</code> et <code>aws iam delete-access-key …</code>.',
  ],
  solutionSteps: [
    'Console, compte aurora-gestion : IAM Identity Center > Activer (instance d\'organisation, région Europe (Paris)).',
    'Paramètres > Source d\'identité > Actions > Modifier la source d\'identité > Fournisseur d\'identité externe : importer les métadonnées SAML de l\'application d\'entreprise Entra ID « AWS IAM Identity Center », puis confirmer en saisissant ACCEPTER.',
    'Approvisionnement automatique > Activer (copier le point de terminaison SCIM et le jeton dans Entra), puis Synchroniser maintenant.',
    'Ensembles d\'autorisations > Créer un ensemble d\'autorisations (prédéfini) : AuroraAdmin (AdministratorAccess, durée de session 4 heures) et AuroraLecture (ViewOnlyAccess, 8 heures).',
    'Comptes AWS : cocher les comptes > Affecter des utilisateurs ou des groupes (groupe, puis ensemble d\'autorisations, puis Soumettre). GG-AWS-Admins → AuroraAdmin sur aurora-gestion, aurora-prod, aurora-log-archive, aurora-audit ; GG-AWS-Lecture → AuroraLecture sur aurora-prod.',
    'Terminal : aws configure set profile.gestion.sso_session aurora ; aws configure set profile.gestion.sso_account_id 731296548820 ; aws configure set profile.gestion.sso_role_name AuroraAdmin',
    'aws sso login --sso-session aurora ; aws sts get-caller-identity --profile gestion',
    'aws iam list-access-keys --user-name quentin.lemaire --profile gestion ; aws iam update-access-key … --status Inactive ; aws iam delete-access-key --user-name quentin.lemaire --access-key-id AKIA… --profile gestion',
  ],
  solve: L => X.SOL.m3(L),
},
// ======================================================================= 4
{ id: 'aws2-4', n: 4, title: 'La boîte noire', level: 'Intermédiaire', mins: 35, tag: 'CloudTrail · KMS · S3',
  routers: T, firstWindow: 't:adm-ql01', base: ['org', 'scp', 'sso'], console: { start: 'cloudtrail' },
  brief: `<p>Si un compte est compromis, ses journaux ne doivent pas l'être avec lui. Tu poses une <b>piste CloudTrail d'organisation</b>, créée dans le compte de gestion, qui écrit les journaux de <b>tous les comptes</b> dans un compartiment du compte <b>aurora-log-archive</b>, chiffrés par une <b>clé KMS</b> de ce même compte.</p>
  <ol><li>ajoute un profil <code>logs</code> qui <b>assume</b> <code>OrganizationAccountAccessRole</code> dans log-archive depuis le profil <code>gestion</code> ;</li><li>dans log-archive : une clé KMS (alias <code>alias/aurora-cloudtrail</code>, rotation automatique) avec la stratégie <code>~/landing-zone/logs/key-policy.json</code>, et le compartiment <code>aurora-org-trail-&lt;id log-archive&gt;</code> à Paris : versionné, accès public bloqué, stratégie <code>trail-bucket-policy.json</code> ;</li><li>depuis gestion : la piste <code>aurora-org-trail</code>, d'organisation, multirégion, avec validation d'intégrité, chiffrée par ta clé ; démarre-la et vérifie que les journaux du compte prod arrivent.</li></ol>
  <p class="tip">Les brouillons contiennent des espaces réservés (<code>LOGS_ACCOUNT_ID</code>, <code>AUDIT_ACCOUNT_ID</code>, <code>o-XXXXXXXXXX</code>). Ta session Identity Center a expiré : commence par <code>aws sso login</code>.</p>`,
  objectives: [
    { t: 'L\'accès approuvé (trusted access) de CloudTrail est activé dans Organizations', c: L => !!L.org && !!L.org.svcAccess['cloudtrail.amazonaws.com'] },
    { t: 'Clé KMS de log-archive : alias alias/aurora-cloudtrail, rotation automatique activée', c: L => { const k = Q.key(L, acct(L, LOGS), 'alias/aurora-cloudtrail', 'eu-west-3'); return !!k && k.rotation && k.state === 'Enabled'; } },
    { t: 'Compartiment aurora-org-trail-<log-archive> à Paris : versionné, les 4 blocages d\'accès public actifs', c: L => { const b = (acct(L, LOGS) || { s3: [] }).s3.find(x => x.name === 'aurora-org-trail-' + LOGS); return !!b && b.region === 'eu-west-3' && b.versioning === 'Enabled' && !!b.pab && Object.values(b.pab).every(Boolean); } },
    { t: 'Piste aurora-org-trail : d\'organisation, multirégion, validation d\'intégrité, chiffrée par la clé de log-archive', c: L => { const t = orgTrail(L); const k = Q.key(L, acct(L, LOGS), 'alias/aurora-cloudtrail', 'eu-west-3'); return !!t && t.name === 'aurora-org-trail' && t.multi && t.validation && !!k && t.kms === k.arn && t.bucket === 'aurora-org-trail-' + LOGS; } },
    { t: 'La piste journalise et la livraison réussit (stratégies du compartiment et de la clé correctes)', c: L => trailOk(L) },
    { t: 'Les journaux du compte prod arrivent dans log-archive (AWSLogs/<organisation>/418275930162/)', c: L => { const b = (acct(L, LOGS) || { s3: [] }).s3.find(x => x.name === 'aurora-org-trail-' + LOGS); return !!b && b.objects.some(o => o[0].startsWith(`AWSLogs/${X.ORG_ID}/${PROD}/CloudTrail/`)); } },
  ],
  hints: [
    '<code>aws sso login --sso-session aurora</code>, <code>export AWS_PROFILE=gestion</code>, puis récupère trois valeurs dans des variables : <code>ORG_ID</code> (<code>describe-organization</code>), <code>LOGS_ID</code> et <code>AUDIT_ID</code> (<code>list-accounts</code> avec un filtre <code>--query</code>).',
    'Profil à rôle assumé : <code>aws configure set profile.logs.role_arn arn:aws:iam::${LOGS_ID}:role/OrganizationAccountAccessRole</code>, puis <code>profile.logs.source_profile gestion</code> et <code>profile.logs.region eu-west-3</code>. Vérifie avec <code>aws sts get-caller-identity --profile logs</code>.',
    'Remplace les espaces réservés en une commande : <code>sed -i -e "s/LOGS_ACCOUNT_ID/$LOGS_ID/g" -e "s/AUDIT_ACCOUNT_ID/$AUDIT_ID/g" -e "s/o-XXXXXXXXXX/$ORG_ID/g" key-policy.json trail-bucket-policy.json</code>. Hors us-east-1, <code>create-bucket</code> exige <code>--create-bucket-configuration LocationConstraint=eu-west-3</code>.',
    'La piste : <code>aws cloudtrail create-trail --name aurora-org-trail --s3-bucket-name … --is-organization-trail --is-multi-region-trail --enable-log-file-validation --kms-key-id arn:aws:kms:eu-west-3:${LOGS_ID}:alias/aurora-cloudtrail</code>. Si elle refuse, lis le nom de l\'exception : il te dit quoi activer (<code>aws organizations enable-aws-service-access --service-principal cloudtrail.amazonaws.com</code>). Puis <code>start-logging</code> et <code>get-trail-status</code>.',
  ],
  solution: { 'adm-ql01': `aws sso login --sso-session aurora
export AWS_PROFILE=gestion
cd ~/landing-zone/logs
ORG_ID=$(aws organizations describe-organization --query Organization.Id --output text)
LOGS_ID=$(aws organizations list-accounts --query "Accounts[?Name=='aurora-log-archive'].Id" --output text)
AUDIT_ID=$(aws organizations list-accounts --query "Accounts[?Name=='aurora-audit'].Id" --output text)
aws configure set profile.logs.role_arn arn:aws:iam::\${LOGS_ID}:role/OrganizationAccountAccessRole
aws configure set profile.logs.source_profile gestion
aws configure set profile.logs.region eu-west-3
aws sts get-caller-identity --profile logs
sed -i -e "s/LOGS_ACCOUNT_ID/$LOGS_ID/g" -e "s/AUDIT_ACCOUNT_ID/$AUDIT_ID/g" -e "s/o-XXXXXXXXXX/$ORG_ID/g" key-policy.json trail-bucket-policy.json
KEY_ID=$(aws kms create-key --description "Journaux CloudTrail de l'organisation" --profile logs --query KeyMetadata.KeyId --output text)
aws kms create-alias --alias-name alias/aurora-cloudtrail --target-key-id $KEY_ID --profile logs
aws kms enable-key-rotation --key-id $KEY_ID --profile logs
aws kms put-key-policy --key-id $KEY_ID --policy-name default --policy file://key-policy.json --profile logs
aws s3api create-bucket --bucket aurora-org-trail-$LOGS_ID --create-bucket-configuration LocationConstraint=eu-west-3 --profile logs
aws s3api put-public-access-block --bucket aurora-org-trail-$LOGS_ID --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true --profile logs
aws s3api put-bucket-versioning --bucket aurora-org-trail-$LOGS_ID --versioning-configuration Status=Enabled --profile logs
aws s3api put-bucket-policy --bucket aurora-org-trail-$LOGS_ID --policy file://trail-bucket-policy.json --profile logs
aws organizations enable-aws-service-access --service-principal cloudtrail.amazonaws.com
aws cloudtrail create-trail --name aurora-org-trail --s3-bucket-name aurora-org-trail-$LOGS_ID --is-organization-trail --is-multi-region-trail --enable-log-file-validation --kms-key-id arn:aws:kms:eu-west-3:\${LOGS_ID}:alias/aurora-cloudtrail
aws cloudtrail start-logging --name aurora-org-trail
aws cloudtrail get-trail-status --name aurora-org-trail --query '[IsLogging,LatestDeliveryTime]'
aws s3 ls s3://aurora-org-trail-$LOGS_ID/AWSLogs/$ORG_ID/ --profile logs
aws kms get-key-rotation-status --key-id alias/aurora-cloudtrail --profile logs` },
},
// ======================================================================= 5
{ id: 'aws2-5', n: 5, title: 'Le compte Audit voit tout', level: 'Intermédiaire', mins: 30, tag: 'GuardDuty · quarantaine',
  routers: T, firstWindow: 'c:aws', base: ['org', 'scp', 'sso', 'logs'], console: { start: 'guardduty' }, setup: sandboxSetup,
  brief: `<p>Marion (contrôle interne) veut que la <b>détection</b> soit pilotée depuis <b>aurora-audit</b>, pas depuis chaque compte. Thomas a obtenu la semaine dernière un compte <b>aurora-sandbox</b> pour « tester des trucs ».</p>
  <ol><li>depuis le compte de gestion, désigne <b>aurora-audit</b> comme <b>administrateur délégué GuardDuty</b> ;</li><li>dans aurora-audit, active GuardDuty <b>automatiquement pour tous les comptes</b> de l'organisation (existants et futurs), avec la <b>protection S3</b> ;</li><li>traite les constats qui apparaissent : le constat critique impose une <b>mise en quarantaine</b> (OU <code>Suspended</code> avec une SCP qui refuse tout) et l'<b>arrêt</b> de la ressource en cause ; le constat attendu sur le serveur web public est <b>archivé</b>.</li></ol>
  <p class="tip">En console, le menu du compte (en haut à droite) permet de passer d'un compte à l'autre par le portail Identity Center, ou de <b>changer de rôle</b> (<code>OrganizationAccountAccessRole</code>) vers un compte créé par l'organisation.</p>`,
  objectives: [
    { t: 'aurora-audit est l\'administrateur délégué GuardDuty de l\'organisation', c: L => Q.gdAdmin(L) === AUDIT },
    { t: 'Activation automatique pour TOUS les comptes de l\'organisation (ALL)', c: L => L.gdOrg.autoEnable === 'ALL' },
    { t: 'Chaque compte membre a un détecteur actif rattaché à aurora-audit', c: L => !!L.org && Object.keys(L.org.accounts).filter(id => id !== AUDIT).every(id => { const d = acct(L, id).gd.detector; return !!d && d.status === 'ENABLED' && d.master === AUDIT; }) },
    { t: 'La protection S3 est activée automatiquement pour l\'organisation', c: L => L.gdOrg.s3 && !!acct(L, AUDIT).gd.detector && acct(L, AUDIT).gd.detector.features.S3_DATA_EVENTS === 'ENABLED' },
    { t: 'OU Suspended créée, SCP « tout refuser » attachée, aurora-sandbox placé en quarantaine dedans', c: L => { const s = ou(L, 'Suspended'); if (!s || parentName(L, SANDBOX) !== 'Suspended') return false; return Q.attached(L, s.id).some(p => { const d = X.parseDoc(p.doc); return d && [].concat(d.Statement).some(st => st.Effect === 'Deny' && st.Action === '*' && !st.Condition); }); } },
    { t: 'L\'instance qui mine de la cryptomonnaie dans le bac à sable est arrêtée ou résiliée', c: L => { const A = acct(L, SANDBOX); return !!A && A.ec2.instances.filter(i => i.miner).every(i => i.state !== 'running'); } },
    { t: 'Le constat de sondage de port sur le serveur web public est archivé ; le constat critique reste visible', c: L => { const all = [].concat(...Object.values(L.accts).map(A => A.gd.findings)); const pp = all.filter(f => f.type === 'Recon:EC2/PortProbeUnprotectedPort'); const cc = all.filter(f => /^CryptoCurrency/.test(f.type)); return pp.length > 0 && pp.every(f => f.archived) && cc.length > 0 && cc.every(f => !f.archived); } },
  ],
  hints: [
    'Compte aurora-gestion &gt; <b>GuardDuty</b> &gt; Paramètres &gt; <b>Administrateur délégué</b> : saisis l\'ID d\'aurora-audit. En CLI : <code>aws guardduty enable-organization-admin-account --admin-account-id &lt;id&gt; --profile gestion</code>.',
    'Passe ensuite sur aurora-audit (menu du compte &gt; portail d\'accès &gt; aurora-audit / AuroraAdmin) : GuardDuty &gt; <b>Comptes</b> &gt; Configuration automatique &gt; <b>Modifier</b> : <b>Activer pour tous les comptes</b>, avec la protection S3. CLI : <code>aws guardduty update-organization-configuration --detector-id … --auto-enable-organization-members ALL --features Name=S3_DATA_EVENTS,AutoEnable=ALL --profile audit-admin</code>.',
    'Les constats arrivent dès que les détecteurs voient l\'activité. Le minage dans aurora-sandbox est grave : on <b>contient</b> d\'abord (arrêt de l\'instance via un changement de rôle vers le bac à sable <b>depuis aurora-gestion</b>, seul compte approuvé par <code>OrganizationAccountAccessRole</code>, puis quarantaine du compte), on <b>n\'archive pas</b> la preuve.',
    'Organizations &gt; Comptes AWS : sélectionne Root &gt; <b>Actions</b> &gt; <b>Créer nouveau</b> (OU <code>Suspended</code>) ; Stratégies &gt; Stratégies de contrôle des services &gt; <b>Créer une stratégie</b> (bouton <b>Importer une stratégie</b> : <code>~/landing-zone/scp/tout-refuser.json</code>), puis onglet <b>Cibles</b> &gt; <b>Attacher</b> à Suspended ; enfin aurora-sandbox &gt; <b>Actions</b> &gt; <b>Déplacer</b>. Le sondage du port 443 sur aurora-web est attendu (site public) : GuardDuty &gt; Résultats &gt; <b>Actions</b> &gt; <b>Archiver</b>.',
  ],
  solutionSteps: [
    'Console aurora-gestion > GuardDuty > Paramètres > Administrateur délégué : aurora-audit.',
    'Portail d\'accès > aurora-audit (AuroraAdmin) > GuardDuty > Comptes > Configuration automatique > Modifier : activer pour tous les comptes (ALL), protection S3 incluse.',
    'Revenir sur aurora-gestion, puis menu du compte > Changer de rôle vers aurora-sandbox (OrganizationAccountAccessRole, approuvé uniquement par le compte de gestion) > EC2 > Instances : sélectionner test-thomas > État de l\'instance > Arrêter l\'instance.',
    'aurora-gestion > Organizations > Comptes AWS : sélectionner Root > Actions > Créer nouveau (OU Suspended) ; Stratégies > Stratégies de contrôle des services > Créer une stratégie (Importer une stratégie : tout-refuser.json), onglet Cibles > Attacher à Suspended ; enfin sélectionner aurora-sandbox > Actions > Déplacer vers Suspended.',
    'aurora-audit > GuardDuty > Résultats : sélectionner Recon:EC2/PortProbeUnprotectedPort (aurora-web, port 443 public attendu) > Actions > Archiver. Garder le résultat CryptoCurrency comme preuve.',
  ],
  solve: L => X.SOL.m5(L),
},
// ======================================================================= 6
{ id: 'aws2-6', n: 6, title: 'Trois zones, zéro panique', level: 'Avancé', mins: 40, tag: 'ALB · Auto Scaling',
  routers: T, firstWindow: 't:adm-ql01', base: ['org', 'scp', 'sso', 'logs', 'gd'], console: { start: 'ec2/lbs' },
  brief: `<p>La billetterie du <b>Trail des Crêtes</b> ouvre jeudi. Le site tourne encore sur <b>une seule instance</b> dans une seule zone de disponibilité. Tu le passes derrière un <b>Application Load Balancer</b> avec un groupe <b>Auto Scaling</b> réparti sur les <b>trois zones</b> de Paris, dans le compte prod (profil <code>prod-admin</code>).</p>
  <ul><li>l'ALB <code>aurora-web-alb</code>, public, sur les trois sous-réseaux <code>public</code>, avec le groupe de sécurité <code>aurora-alb-sg</code> ;</li><li>HTTPS 443 avec le certificat ACM de <code>www.aurora-sport.fr</code> et une politique TLS 1.3, vers le groupe cible <code>aurora-web-tg</code> (HTTP 80, contrôle de santé <code>/health</code>) ; HTTP 80 <b>redirige</b> vers HTTPS (301) ;</li><li>le groupe <code>aurora-web-asg</code> (modèle <code>aurora-web-lt</code>) dans les trois sous-réseaux <code>app</code> privés, <b>3 instances minimum</b>, contrôles de santé <b>ELB</b>, suivi de cible CPU 50 % ;</li><li>les serveurs n'acceptent le trafic <b>que de l'ALB</b>, et l'IMDSv2 est obligatoire.</li></ul>
  <p class="tip">Brouillons dans <code>~/landing-zone/web/</code> : relis-les avant de t'en servir.</p>`,
  objectives: [
    { t: 'ALB aurora-web-alb : public (internet-facing), sur les 3 sous-réseaux publics de 3 zones, groupe aurora-alb-sg', c: L => { const l = alb(L); if (!l) return false; const A = prodA(L); return l.scheme === 'internet-facing' && Q.lbAzs(A, l).length === 3 && l.subnets.every(s => Q.subnet(A, s).tier === 'public') && l.sgs.includes(Q.sgByName(A, 'aurora-alb-sg').id); } },
    { t: 'Écouteur HTTPS 443 : certificat ACM www, politique TLS 1.3, transfert vers aurora-web-tg', c: L => { const l = alb(L), t = tg(L); if (!l || !t) return false; const ls = prodA(L).elb.listeners.find(x => x.lb === l.arn && x.port === 443); return !!ls && ls.proto === 'HTTPS' && ls.certs.length > 0 && /TLS13/.test(ls.ssl || '') && ls.actions[0].Type === 'forward' && ls.actions[0].TargetGroupArn === t.arn; } },
    { t: 'Écouteur HTTP 80 : redirection permanente (301) vers HTTPS', c: L => { const l = alb(L); if (!l) return false; const ls = prodA(L).elb.listeners.find(x => x.lb === l.arn && x.port === 80); const a = ls && ls.actions[0]; return !!a && a.Type === 'redirect' && a.RedirectConfig.Protocol === 'HTTPS' && a.RedirectConfig.StatusCode === 'HTTP_301'; } },
    { t: 'aurora-web-asg : 3 zones (sous-réseaux app), minimum 3, contrôles de santé ELB, attaché au groupe cible', c: L => { const g = asg(L), t = tg(L); if (!g || !t) return false; const A = prodA(L); return asgAzs(L).size === 3 && g.subnets.every(s => Q.subnet(A, s).tier === 'app') && g.min >= 3 && g.hc === 'ELB' && g.tgs.includes(t.arn); } },
    { t: 'Toutes les cibles sont saines, au moins une par zone', c: L => allHealthy(L) && healthyAzs(L).size === 3 },
    { t: 'aurora-app-sg n\'accepte plus rien d\'Internet : HTTP 80 uniquement depuis aurora-alb-sg', c: L => { const A = prodA(L); const g = Q.sgByName(A, 'aurora-app-sg'), a = Q.sgByName(A, 'aurora-alb-sg'); return !g.in.some(r => r.src === '0.0.0.0/0') && g.in.some(r => r.src === a.id && r.from <= 80 && r.to >= 80); } },
    { t: 'Les instances du groupe exigent IMDSv2 (HttpTokens = required)', c: L => { const A = prodA(L); const is = A.ec2.instances.filter(i => i.asg === 'aurora-web-asg' && i.state === 'running'); return is.length >= 3 && is.every(i => i.imds === 'required'); } },
    { t: 'Une stratégie de suivi de cible (CPU moyen 50 %) est attachée au groupe', c: L => prodA(L).asg.policies.some(p => p.asg === 'aurora-web-asg' && p.type === 'TargetTrackingScaling' && p.tt.PredefinedMetricSpecification.PredefinedMetricType === 'ASGAverageCPUUtilization') },
  ],
  hints: [
    'Récupère les identifiants au lieu de les recopier : <code>VPC=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-vpc --query \'Vpcs[0].VpcId\' --output text)</code>, puis les sous-réseaux par étiquette <code>Name=tag:Tier,Values=public</code> (ou <code>app</code>). Astuce JMESPath pour une liste séparée par des virgules : <code>--query \'join(`,`, Subnets[].SubnetId)\'</code>.',
    'Lis <code>lt-data.json</code> et <code>aws ec2 describe-security-groups --filters Name=group-name,Values=aurora-app-sg</code> : un groupe de sécurité réservé (<code>sg-APP</code>), l\'IMDS en <code>optional</code>, et une règle 8080 ouverte au monde. Corrige avec <code>sed -i</code>, <code>revoke-security-group-ingress</code> et <code>authorize-security-group-ingress --source-group</code>.',
    'Ordre : modèle de lancement, groupe cible (<code>--health-check-path /health</code>), ALB (<code>--subnets</code> accepte plusieurs valeurs), écouteurs (<code>--certificates CertificateArn=…</code>, <code>--default-actions Type=forward,TargetGroupArn=…</code> ; redirection : <code>\'Type=redirect,RedirectConfig={Protocol=HTTPS,Port=443,StatusCode=HTTP_301}\'</code>), puis le groupe Auto Scaling.',
    '<code>aws autoscaling create-auto-scaling-group --auto-scaling-group-name aurora-web-asg --launch-template \'LaunchTemplateName=aurora-web-lt,Version=$Latest\' --min-size 3 --max-size 9 --desired-capacity 3 --vpc-zone-identifier "$APP" --target-group-arns $TG --health-check-type ELB</code>, puis <code>put-scaling-policy … --target-tracking-configuration file://cpu50.json</code>. Vérifie avec <code>describe-target-health</code> et <code>curl</code>.',
  ],
  solution: { 'adm-ql01': `aws sso login --sso-session aurora
export AWS_PROFILE=prod-admin
cd ~/landing-zone/web
cat lt-data.json
VPC=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-vpc --query 'Vpcs[0].VpcId' --output text)
PUB=$(aws ec2 describe-subnets --filters Name=vpc-id,Values=$VPC Name=tag:Tier,Values=public --query 'Subnets[].SubnetId' --output text)
APP=$(aws ec2 describe-subnets --filters Name=vpc-id,Values=$VPC Name=tag:Tier,Values=app --query 'join(\`,\`, Subnets[].SubnetId)' --output text)
ALB_SG=$(aws ec2 describe-security-groups --filters Name=group-name,Values=aurora-alb-sg --query 'SecurityGroups[0].GroupId' --output text)
APP_SG=$(aws ec2 describe-security-groups --filters Name=group-name,Values=aurora-app-sg --query 'SecurityGroups[0].GroupId' --output text)
aws ec2 revoke-security-group-ingress --group-id $APP_SG --protocol tcp --port 8080 --cidr 0.0.0.0/0
aws ec2 authorize-security-group-ingress --group-id $APP_SG --protocol tcp --port 80 --source-group $ALB_SG
sed -i -e "s/sg-APP/$APP_SG/" -e 's/"HttpTokens": "optional"/"HttpTokens": "required"/' lt-data.json
aws ec2 create-launch-template --launch-template-name aurora-web-lt --launch-template-data file://lt-data.json
TG=$(aws elbv2 create-target-group --name aurora-web-tg --protocol HTTP --port 80 --vpc-id $VPC --health-check-path /health --target-type instance --query 'TargetGroups[0].TargetGroupArn' --output text)
ALB=$(aws elbv2 create-load-balancer --name aurora-web-alb --type application --scheme internet-facing --subnets $PUB --security-groups $ALB_SG --query 'LoadBalancers[0].LoadBalancerArn' --output text)
CERT=$(aws acm list-certificates --query "CertificateSummaryList[?DomainName=='www.aurora-sport.fr'].CertificateArn" --output text)
aws elbv2 create-listener --load-balancer-arn $ALB --protocol HTTPS --port 443 --certificates CertificateArn=$CERT --ssl-policy ELBSecurityPolicy-TLS13-1-2-2021-06 --default-actions Type=forward,TargetGroupArn=$TG
aws elbv2 create-listener --load-balancer-arn $ALB --protocol HTTP --port 80 --default-actions 'Type=redirect,RedirectConfig={Protocol=HTTPS,Port=443,StatusCode=HTTP_301}'
aws autoscaling create-auto-scaling-group --auto-scaling-group-name aurora-web-asg --launch-template 'LaunchTemplateName=aurora-web-lt,Version=$Latest' --min-size 3 --max-size 9 --desired-capacity 3 --vpc-zone-identifier "$APP" --target-group-arns $TG --health-check-type ELB --health-check-grace-period 300
aws autoscaling put-scaling-policy --auto-scaling-group-name aurora-web-asg --policy-name cpu-50 --policy-type TargetTrackingScaling --target-tracking-configuration file://cpu50.json
aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names aurora-web-asg --query 'AutoScalingGroups[0].Instances[].[AvailabilityZone,HealthStatus]' --output table
aws elbv2 describe-target-health --target-group-arn $TG --query 'TargetHealthDescriptions[].[Target.AvailabilityZone,TargetHealth.State]' --output table
DNS=$(aws elbv2 describe-load-balancers --names aurora-web-alb --query 'LoadBalancers[0].DNSName' --output text)
curl -sI http://$DNS/
curl -sk https://$DNS/health` },
},
// ======================================================================= 7
{ id: 'aws2-7', n: 7, title: 'Le plan B', level: 'Avancé', mins: 35, tag: 'RDS Multi-AZ · Route 53',
  routers: T, firstWindow: 't:adm-ql01', base: ['org', 'scp', 'sso', 'logs', 'gd', 'web'], console: { start: 'rds' },
  brief: `<p>Le frontal tient la perte d'une zone. Il reste deux points uniques de défaillance :</p>
  <ol><li>la base <code>aurora-boutique-db</code> (PostgreSQL) : <b>une seule zone</b>, <b>publique</b>, sauvegardes conservées <b>1 jour</b>, aucune protection contre la suppression. Rends-la <b>Multi-AZ</b>, privée, avec <b>14 jours</b> de sauvegardes et la protection contre la suppression, puis <b>teste la bascule</b> ;</li>
  <li>le DNS : <code>www.aurora-sport.fr</code> pointe encore sur l'IP de l'ancienne instance. Remplace-le par un routage de <b>basculement</b> Route 53 : <b>primaire</b> = alias vers l'ALB <b>en évaluant sa santé</b>, <b>secours</b> = la page de maintenance du site web S3 <code>www.aurora-sport.fr</code> en Irlande.</li></ol>
  <p class="tip">Le lot de modifications <code>~/landing-zone/dns/failover-www.json</code> a été écrit de mémoire par Ondalis. Route 53 applique un lot <b>entièrement ou pas du tout</b>.</p>`,
  objectives: [
    { t: 'aurora-boutique-db est Multi-AZ, effectivement (aucune modification en attente)', c: L => { const d = db(L); return d.multiAZ && !d.pending.MultiAZ && !!d.az2; } },
    { t: 'La base n\'est plus accessible publiquement', c: L => db(L).public === false },
    { t: 'Sauvegardes conservées 7 jours ou plus, protection contre la suppression active', c: L => db(L).retention >= 7 && db(L).delProt === true },
    { t: 'Une bascule Multi-AZ a été testée (reboot avec failover)', c: L => db(L).failovers >= 1 },
    { t: 'www : enregistrement PRIMARY en alias vers l\'ALB, avec évaluation de la santé de la cible', c: L => wwwRecs(L).some(r => r.Failover === 'PRIMARY' && r.AliasTarget && r.AliasTarget.EvaluateTargetHealth === true && !!X.albByDns(L, r.AliasTarget.DNSName)) },
    { t: 'www : enregistrement SECONDARY en alias vers le site web S3 de maintenance (eu-west-1)', c: L => wwwRecs(L).some(r => r.Failover === 'SECONDARY' && r.AliasTarget && r.AliasTarget.HostedZoneId === X.S3W_ZONE && /s3-website[-.]eu-west-1/.test(r.AliasTarget.DNSName)) },
    { t: 'www.aurora-sport.fr résout désormais vers l\'ALB (l\'ancien enregistrement simple a disparu)', c: L => !wwwRecs(L).some(r => !r.SetIdentifier) && X.resolve(L, 'www.aurora-sport.fr').via === 'alb' },
  ],
  hints: [
    'État des lieux : <code>aws rds describe-db-instances --db-instance-identifier aurora-boutique-db --query \'DBInstances[0].[MultiAZ,PubliclyAccessible,BackupRetentionPeriod,DeletionProtection]\'</code>.',
    'Une seule commande suffit : <code>aws rds modify-db-instance --db-instance-identifier aurora-boutique-db --multi-az --no-publicly-accessible --backup-retention-period 14 --deletion-protection --apply-immediately</code>. Sans <code>--apply-immediately</code>, le passage en Multi-AZ attend la fenêtre de maintenance. Ensuite : <code>aws rds reboot-db-instance … --force-failover</code> et <code>aws rds describe-events --source-identifier aurora-boutique-db --source-type db-instance</code>.',
    'Avant d\'envoyer le lot, compare-le à la réalité : <code>aws route53 list-resource-record-sets --hosted-zone-id $ZONE --query "ResourceRecordSets[?Name==\'www.aurora-sport.fr.\']"</code>. Un DELETE doit reprendre <b>exactement</b> les valeurs actuelles (TTL compris).',
    'Corrections avec sed : le nom DNS de l\'ALB (<code>s/ALB_DNS_NAME/$DNS/</code>), le TTL, et l\'évaluation de santé uniquement sur la ligne de l\'ALB : <code>sed -i \'/dualstack/s/"EvaluateTargetHealth": false/"EvaluateTargetHealth": true/\' failover-www.json</code>. Puis <code>aws route53 change-resource-record-sets --hosted-zone-id $ZONE --change-batch file://failover-www.json</code>, <code>get-change</code> et <code>dig +short www.aurora-sport.fr</code>.',
  ],
  solution: { 'adm-ql01': `aws sso login --sso-session aurora
export AWS_PROFILE=prod-admin
aws rds describe-db-instances --db-instance-identifier aurora-boutique-db --query 'DBInstances[0].[MultiAZ,PubliclyAccessible,BackupRetentionPeriod,DeletionProtection,AvailabilityZone]' --output text
aws rds modify-db-instance --db-instance-identifier aurora-boutique-db --multi-az --no-publicly-accessible --backup-retention-period 14 --deletion-protection --apply-immediately --query 'DBInstance.[DBInstanceStatus,MultiAZ]'
aws rds wait db-instance-available --db-instance-identifier aurora-boutique-db
aws rds reboot-db-instance --db-instance-identifier aurora-boutique-db --force-failover --query 'DBInstance.DBInstanceStatus'
aws rds describe-events --source-identifier aurora-boutique-db --source-type db-instance --duration 60 --query 'Events[].[Date,Message]' --output text
ZONE=$(aws route53 list-hosted-zones-by-name --dns-name aurora-sport.fr --query 'HostedZones[0].Id' --output text)
aws route53 list-resource-record-sets --hosted-zone-id $ZONE --query "ResourceRecordSets[?Name=='www.aurora-sport.fr.']"
DNS=$(aws elbv2 describe-load-balancers --names aurora-web-alb --query 'LoadBalancers[0].DNSName' --output text)
cd ~/landing-zone/dns
sed -i -e "s/ALB_DNS_NAME/$DNS/" -e 's/"TTL": 300/"TTL": 60/' failover-www.json
sed -i '/dualstack/s/"EvaluateTargetHealth": false/"EvaluateTargetHealth": true/' failover-www.json
grep -n '"TTL"\\|EvaluateTargetHealth' failover-www.json
aws s3api get-bucket-website --bucket www.aurora-sport.fr --region eu-west-1
CHG=$(aws route53 change-resource-record-sets --hosted-zone-id $ZONE --change-batch file://failover-www.json --query ChangeInfo.Id --output text)
aws route53 get-change --id $CHG --query ChangeInfo.Status
dig +short www.aurora-sport.fr
curl -sS -o /dev/null -w '%{http_code}\\n' https://www.aurora-sport.fr/` },
},
// ======================================================================= 8
{ id: 'aws2-8', n: 8, title: 'Boss : lundi, 9 h 30', level: 'Avancé', mins: 45, tag: 'Audit et incident',
  routers: T, firstWindow: 't:adm-ql01', base: ['org', 'scp', 'sso', 'logs', 'gd', 'web', 'data'], console: { start: 'home' },
  setup: L => X.sabotage(L),
  brief: `<p>Lundi 14 décembre, 9 h 30. La billetterie ouvre jeudi. Au café, trois mauvaises nouvelles :</p>
  <ul><li>la <b>détection d'anomalies de coûts</b> signale une dépense EC2 inhabituelle dans le compte prod… en <b>Virginie du Nord</b> ;</li><li>vendredi, Ondalis a demandé à Sofiane de « débrayer deux ou trois contrôles » pour une migration qui ne s'est pas faite ;</li><li>le tableau de bord montre toutes les instances web dans <b>une seule zone</b>.</li></ul>
  <p>Mène l'enquête avec CloudTrail, <b>contiens</b>, puis <b>remets chaque garde-fou en place</b>, sans couper le site. Tout est faisable au terminal, et tout l'est aussi en console (portail d'accès vers aurora-prod, sélecteur de région, IAM, CloudTrail…).</p>
  <p class="tip">L'ordre compte : certaines corrections t'empêcheront d'en faire d'autres si tu les poses trop tôt.</p>`,
  objectives: [
    { t: 'Les instances lancées illégitimement en us-east-1 dans le compte prod sont résiliées', c: L => prodA(L).ec2.instances.filter(i => i.region === 'us-east-1').every(i => i.state === 'terminated') },
    { t: 'La clé d\'accès fuitée d\'ondalis-deploy n\'est plus active', c: L => Q.user(prodA(L), 'ondalis-deploy').keys.every(k => k.status !== 'Active') },
    { t: 'AuroraRegionsAutorisees est de nouveau attachée à Workloads (lancer en us-east-1 depuis prod est refusé)', c: L => attachedTo(L, 'AuroraRegionsAutorisees', (ou(L, 'Workloads') || {}).id) && scpDeny(L, PA, 'ec2:RunInstances', 'us-east-1') },
    { t: 'La piste d\'organisation journalise de nouveau, livraison réussie', c: L => trailOk(L) && orgTrail(L).startT > X.T0 },
    { t: 'aurora-web-asg est revenu sur les 3 zones, au moins une cible saine par zone', c: L => asgAzs(L).size === 3 && healthyAzs(L).size === 3 },
    { t: 'aurora-boutique-db est de nouveau Multi-AZ, effectivement', c: L => { const d = db(L); return d.multiAZ && !d.pending.MultiAZ; } },
    { t: 'Le site n\'a jamais cessé de répondre : www résout vers l\'ALB, qui a des cibles saines', c: L => { const r = X.resolve(L, 'www.aurora-sport.fr'); return r.via === 'alb' && X.albHealthy(L, prodA(L), alb(L)); } },
  ],
  hints: [
    'Commence par les faits : <code>aws cloudtrail lookup-events --region us-east-1 --lookup-attributes AttributeKey=EventName,AttributeValue=RunInstances --profile prod-admin</code>. Qui ? Avec quelle clé ? Puis, côté gestion : <code>DetachPolicy</code> (journalisé en us-east-1, Organizations est global) et <code>StopLogging</code> (eu-west-3).',
    'Contiens d\'abord : résilie les instances de us-east-1 (<code>aws ec2 terminate-instances --region us-east-1 --instance-ids …</code>) et désactive la clé (<code>aws iam update-access-key --user-name ondalis-deploy --access-key-id AKIA… --status Inactive</code>, ou en console : IAM &gt; Utilisateurs &gt; ondalis-deploy &gt; <b>Informations d\'identification de sécurité</b> &gt; Clé d\'accès 1 &gt; <b>Actions</b> &gt; <b>Désactiver</b>). <b>Avant</b> de rattacher la SCP des régions : une fois posée, ton rôle AuroraAdmin ne pourra plus rien faire en us-east-1.',
    'Garde-fous (profil <code>gestion</code>) : <code>aws organizations attach-policy --policy-id &lt;AuroraRegionsAutorisees&gt; --target-id &lt;Workloads&gt;</code> et <code>aws cloudtrail start-logging --name aurora-org-trail</code>. Note au passage : la SCP de protection n\'a pas empêché l\'arrêt de la piste. Pourquoi ?',
    'Résilience (profil <code>prod-admin</code>) : <code>aws autoscaling update-auto-scaling-group --auto-scaling-group-name aurora-web-asg --vpc-zone-identifier "$APP"</code> (les trois sous-réseaux app, séparés par des virgules) et <code>aws rds modify-db-instance --db-instance-identifier aurora-boutique-db --multi-az --apply-immediately</code>. Vérifie avec <code>describe-target-health</code> et <code>dig</code>.',
  ],
  solution: { 'adm-ql01': `aws sso login --sso-session aurora
export AWS_PROFILE=prod-admin
aws cloudtrail lookup-events --region us-east-1 --lookup-attributes AttributeKey=EventName,AttributeValue=RunInstances --query 'Events[].[EventTime,Username,EventName]' --output table
IDS=$(aws ec2 describe-instances --region us-east-1 --filters Name=instance-state-name,Values=running --query 'Reservations[].Instances[].InstanceId' --output text)
aws ec2 terminate-instances --region us-east-1 --instance-ids $IDS --query 'TerminatingInstances[].CurrentState.Name'
aws iam list-access-keys --user-name ondalis-deploy
KEY=$(aws iam list-access-keys --user-name ondalis-deploy --query 'AccessKeyMetadata[0].AccessKeyId' --output text)
aws iam get-access-key-last-used --access-key-id $KEY
aws iam update-access-key --user-name ondalis-deploy --access-key-id $KEY --status Inactive
export AWS_PROFILE=gestion
aws cloudtrail lookup-events --region us-east-1 --lookup-attributes AttributeKey=EventName,AttributeValue=DetachPolicy --query 'Events[].[EventTime,Username]' --output text
aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=StopLogging --query 'Events[].[EventTime,Username]' --output text
ROOT_ID=$(aws organizations list-roots --query 'Roots[0].Id' --output text)
WL=$(aws organizations list-organizational-units-for-parent --parent-id $ROOT_ID --query "OrganizationalUnits[?Name=='Workloads'].Id" --output text)
REG=$(aws organizations list-policies --filter SERVICE_CONTROL_POLICY --query "Policies[?Name=='AuroraRegionsAutorisees'].Id" --output text)
aws organizations attach-policy --policy-id $REG --target-id $WL
aws cloudtrail start-logging --name aurora-org-trail
aws cloudtrail get-trail-status --name aurora-org-trail --query IsLogging
export AWS_PROFILE=prod-admin
APP=$(aws ec2 describe-subnets --filters Name=tag:Tier,Values=app --query 'join(\`,\`, Subnets[].SubnetId)' --output text)
aws autoscaling update-auto-scaling-group --auto-scaling-group-name aurora-web-asg --vpc-zone-identifier "$APP"
aws rds modify-db-instance --db-instance-identifier aurora-boutique-db --multi-az --apply-immediately --query 'DBInstance.MultiAZ'
TG=$(aws elbv2 describe-target-groups --names aurora-web-tg --query 'TargetGroups[0].TargetGroupArn' --output text)
aws elbv2 describe-target-health --target-group-arn $TG --query 'TargetHealthDescriptions[].[Target.AvailabilityZone,TargetHealth.State]' --output text
aws ec2 describe-instances --region us-east-1 --profile prod-admin --query 'Reservations[].Instances[].State.Name'
dig +short www.aurora-sport.fr` },
  solutionSteps: [
    'Enquête : CloudTrail lookup-events (us-east-1 pour RunInstances et pour DetachPolicy, Organizations étant global ; eu-west-3 pour StopLogging).',
    'Contenir : résilier les instances us-east-1 du compte prod (console : région USA Est (Virginie du Nord) > EC2 > Instances > État de l\'instance > Résilier), désactiver la clé d\'ondalis-deploy (console : IAM > Utilisateurs > ondalis-deploy > Informations d\'identification de sécurité > Actions > Désactiver), avant de rattacher la SCP des régions.',
    'Garde-fous : rattacher AuroraRegionsAutorisees à Workloads, relancer la piste aurora-org-trail.',
    'Résilience : remettre les trois sous-réseaux app dans aurora-web-asg, repasser aurora-boutique-db en Multi-AZ immédiatement.',
    'Vérifier : santé des cibles par zone, dig +short www.aurora-sport.fr.',
  ],
},
];
// mission 8 : « Appliquer la solution » rejoue le script terminal
LABS[7].solve = replay(LABS[7]);
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
