/* Uptime · AWS 1 — missions (window.LABS). Console + CloudShell partagent le même état ; solve(L) applique la solution. */
(function (G) {
'use strict';
const X = G.AWS1; const Q = X.q; const { D } = X.util;
const act = (L, op, a) => X.act(L, op, a);
const BK = `aurora-sauvegardes-${X.ACCT}`;
const vpcA = L => L.ec2.vpcs.find(v => v.cidr === '10.20.0.0/16') || null;
const pubSubs = (L, v) => v ? L.ec2.subnets.filter(s => s.vpc === v.id && Q.isPublicSubnet(L, s.id)) : [];
const privSubs = (L, v) => v ? L.ec2.subnets.filter(s => s.vpc === v.id && !Q.isPublicSubnet(L, s.id)) : [];
const azs = l => new Set(l.map(s => s.az)).size;
const web = L => Q.instByName(L, 'aurora-web');
const worldPorts = (L, i) => X.openToWorld(L, i).map(String);
const sn = (L, n) => Q.subnet(L, n);
const lastEv = (L, name, f) => L.events.some(e => e.name === name && (!f || f(e)));
// mission 5 réussie (utilisée par les missions suivantes)
function backupDone(L) {
  if (!Q.user(L, 'marion.lefebvre')) X.mkUser(L, { name: 'marion.lefebvre', console: true, created: L.t0 - 200 * D, tags: { Service: 'Contrôle interne' } });
  if (Q.bucket(L, BK)) return;
  X.mkBucket(L, { name: BK, versioning: 'Enabled', enc: { type: 'aws:kms', key: `arn:aws:kms:eu-west-3:${X.ACCT}:alias/aws/s3`, bucketKey: true }, objects: [['ad/sauvegarde-ad-2026-11-30.tar.gz', 51380224]] });
  act(L, 's3.policy.put', { bucket: BK, doc: TLS(BK) });
  act(L, 'iam.policy.create', { name: 'AuroraSauvegardesLecture', desc: 'Lecture seule des sauvegardes', doc: READ(BK) });
  act(L, 'iam.user.attach', { user: 'marion.lefebvre', arn: `arn:aws:iam::${X.ACCT}:policy/AuroraSauvegardesLecture` });
}
const TLS = b => ({ Version: '2012-10-17', Statement: [{ Sid: 'DenyInsecureTransport', Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: [`arn:aws:s3:::${b}`, `arn:aws:s3:::${b}/*`], Condition: { Bool: { 'aws:SecureTransport': 'false' } } }] });
const READ = b => ({ Version: '2012-10-17', Statement: [{ Sid: 'ListerLesSauvegardes', Effect: 'Allow', Action: 's3:ListBucket', Resource: `arn:aws:s3:::${b}` }, { Sid: 'LireLesSauvegardes', Effect: 'Allow', Action: ['s3:GetObject', 's3:GetObjectVersion'], Resource: `arn:aws:s3:::${b}/*` }] });
X.LABDATA = { BK, TLS, READ, backupDone };
const CS = { CloudShell: {} };

G.LABS = [
// ======================================================================= 1
{ id: 'aws-1', n: 1, title: 'Les clés du royaume', level: 'Fondation', mins: 15, tag: 'Compte et IAM',
  console: { start: 'home' }, routers: {},
  brief: `<p>Karim, ton DSI, a ouvert le compte AWS d'Aurora il y a quatre ans avec l'adresse <code>aws-root@aurora-sport.fr</code>. Depuis, tout le monde se connecte… avec l'<b>utilisateur racine</b>. Aucune MFA, et une clé d'accès racine a servi il y a trois jours.</p>
  <p>Avant d'y construire quoi que ce soit, tu verrouilles le compte :</p>
  <ol><li>une <b>MFA</b> sur l'utilisateur racine (la clé de sécurité FIDO2 de l'équipe infra) ;</li><li>plus <b>aucune clé d'accès</b> racine ;</li><li>un groupe <code>Admins</code> avec la stratégie gérée <code>AdministratorAccess</code> ;</li><li>ton utilisateur IAM <code>quentin.lemaire</code> : accès console, membre d'<code>Admins</code>, avec sa propre MFA ;</li><li>et tu <b>arrêtes d'utiliser la racine</b> : reconnecte-toi avec <code>quentin.lemaire</code>.</li></ol>`,
  objectives: [
    { t: 'L\'utilisateur racine a un dispositif MFA', c: L => L.acct.root.mfa.length > 0 },
    { t: 'L\'utilisateur racine n\'a plus aucune clé d\'accès', c: L => L.acct.root.keys.length === 0 },
    { t: 'Le groupe Admins existe avec AdministratorAccess', c: L => { const g = Q.group(L, 'Admins'); return !!g && g.policies.includes(X.managedArn('AdministratorAccess')); } },
    { t: 'quentin.lemaire : accès console, membre d\'Admins, avec MFA', c: L => { const u = Q.user(L, 'quentin.lemaire'); return !!u && u.console && u.groups.includes('Admins') && u.mfa.length > 0; } },
    { t: 'Tu travailles désormais avec quentin.lemaire, plus avec la racine', c: L => L.who.type === 'user' && L.who.name === 'quentin.lemaire' },
  ],
  hints: ['Commence par le <b>tableau de bord IAM</b> : ses « Recommandations de sécurité » mènent directement à la MFA racine et aux clés d\'accès. Ou : menu du compte (en haut à droite) &gt; <b>Informations d\'identification de sécurité</b>.', 'Pour supprimer la clé racine : <b>Désactiver</b> d\'abord, puis <b>Supprimer</b> en recopiant l\'ID de la clé. Une clé désactivée ne sert plus, mais elle existe encore.', 'Groupes d\'utilisateurs &gt; <b>Créer un groupe</b> : nom <code>Admins</code>, coche <code>AdministratorAccess</code>. Puis Utilisateurs &gt; <b>Créer un utilisateur</b> : coche l\'accès console, choisis « Je souhaite créer un utilisateur IAM », ajoute-le au groupe.', 'La MFA de l\'utilisateur se pose sur sa fiche, onglet <b>Informations d\'identification de sécurité</b>. Enfin : menu du compte &gt; « Outil du labo » &gt; <b>Utilisateur IAM quentin.lemaire</b>.'],
  solutionSteps: ['Informations d\'identification de sécurité (racine) &gt; <b>Attribuer un dispositif MFA</b> &gt; Clé d\'accès ou clé de sécurité.', 'Clés d\'accès racine : <b>Désactiver</b> puis <b>Supprimer</b> <code>AKIAWEXAMPLEROOT7Q2X</code>.', 'IAM &gt; Groupes d\'utilisateurs &gt; <b>Créer un groupe</b> <code>Admins</code> + <code>AdministratorAccess</code>.', 'IAM &gt; Utilisateurs &gt; <b>Créer un utilisateur</b> <code>quentin.lemaire</code>, accès console, groupe Admins ; puis sa MFA.', 'Menu du compte &gt; se connecter en tant que <code>quentin.lemaire</code>.'],
  solve: (L) => {
    if (L.who.type !== 'root') act(L, 'session.switch', { to: 'root' });
    if (!L.acct.root.mfa.length) act(L, 'root.mfa.add', { name: 'root-cle-yubikey', type: 'passkey' });
    for (const k of L.acct.root.keys.slice()) act(L, 'root.key.delete', { id: k.id });
    if (!Q.group(L, 'Admins')) act(L, 'iam.group.create', { name: 'Admins', policies: [X.managedArn('AdministratorAccess')] }); else if (!Q.group(L, 'Admins').policies.includes(X.managedArn('AdministratorAccess'))) act(L, 'iam.group.attach', { group: 'Admins', arn: X.managedArn('AdministratorAccess') });
    let u = Q.user(L, 'quentin.lemaire'); if (!u) u = act(L, 'iam.user.create', { name: 'quentin.lemaire', console: true, pwdReset: true, groups: ['Admins'] });
    if (!u.console) act(L, 'iam.user.console', { user: u.name, on: true });
    if (!u.groups.includes('Admins')) act(L, 'iam.user.addGroup', { user: u.name, group: 'Admins' });
    if (!u.mfa.length) act(L, 'iam.user.mfa', { user: u.name, name: 'quentin-passkey', type: 'passkey' });
    act(L, 'session.switch', { to: 'quentin.lemaire' });
  } },
// ======================================================================= 2
{ id: 'aws-2', n: 2, title: 'Le VPC d\'Aurora', level: 'Fondation', mins: 15, tag: 'VPC et sous-réseaux', firstWindow: 'c:aws',
  base: ['secured'], console: { start: 'vpc' }, routers: CS, solOrder: ['CloudShell'],
  brief: `<p>Aurora veut héberger à Paris son site vitrine et, plus tard, une API interne. Le plan d'adressage validé avec Karim (il ne doit pas chevaucher le <code>10.10.0.0/16</code> du siège, routé par le Palo Alto) :</p>
  <ul><li>un VPC <b>10.20.0.0/16</b> dont le nom contient <code>aurora</code>, en <b>eu-west-3</b> ;</li><li><b>deux zones de disponibilité</b> ;</li><li>dans chacune, un sous-réseau <b>public</b> (route <code>0.0.0.0/0</code> vers une passerelle Internet) et un sous-réseau <b>privé</b> (aucune route vers Internet) ;</li><li>pas de passerelle NAT pour l'instant : elle coûte environ 35 USD par mois, même inutilisée.</li></ul>
  <p>Fais-le à la main (sous-réseaux, IGW, tables de routage), avec l'assistant <b>VPC et autres</b>, ou entièrement depuis l'onglet <b>CloudShell</b> avec l'AWS CLI : le résultat compte.</p>`,
  objectives: [
    { t: 'Un VPC 10.20.0.0/16 nommé « aurora… » existe', c: L => { const v = vpcA(L); return !!v && /aurora/i.test(v.name); } },
    { t: 'Une passerelle Internet est attachée à ce VPC', c: L => { const v = vpcA(L); return !!v && L.ec2.igws.some(g => g.vpc === v.id); } },
    { t: 'Deux sous-réseaux publics (route 0.0.0.0/0 → IGW) dans deux AZ', c: L => { const p = pubSubs(L, vpcA(L)); return p.length >= 2 && azs(p) >= 2; } },
    { t: 'Deux sous-réseaux privés (sans route vers l\'IGW) dans deux AZ', c: L => { const p = privSubs(L, vpcA(L)); return p.length >= 2 && azs(p) >= 2; } },
    { t: 'Aucune passerelle NAT facturée dans ce VPC', c: L => { const v = vpcA(L); return !!v && !L.ec2.nats.some(n => n.vpc === v.id); } },
  ],
  hints: ['VPC &gt; <b>Créer un VPC</b> &gt; Ressources à créer : <b>VPC et autres</b>. L\'aperçu à droite te montre tout ce qui sera créé.', 'Génération automatique de balise de nom : <code>aurora</code>. CIDR IPv4 : <code>10.20.0.0/16</code>. AZ : 2, publics : 2, privés : 2, <b>Passerelles NAT : Aucune</b>.', 'Ce qui rend un sous-réseau « public », ce n\'est pas son nom : c\'est sa <b>table de routage</b> (route <code>0.0.0.0/0</code> vers <code>igw-…</code>). Vérifie l\'onglet Carte des ressources de ton VPC.', 'Au terminal : <code>VPC=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16 … --query Vpc.VpcId --output text)</code>, puis quatre <code>aws ec2 create-subnet</code> (<code>--availability-zone eu-west-3a</code> / <code>eu-west-3b</code>), <code>create-internet-gateway</code> + <code>attach-internet-gateway</code>, <code>create-route-table</code>, <code>create-route --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW</code> et <code>associate-route-table</code> pour chaque sous-réseau.'],
  solutionSteps: ['VPC &gt; Créer un VPC &gt; <b>VPC et autres</b>, nom <code>aurora</code>, <code>10.20.0.0/16</code>.', '2 AZ, 2 sous-réseaux publics, 2 privés, passerelles NAT <b>Aucune</b>, point de terminaison <b>Aucune</b>.', '<b>Créer un VPC</b> : l\'assistant crée l\'IGW, la table <code>aurora-rtb-public</code> (0.0.0.0/0 → IGW) et une table privée par sous-réseau privé.'],
  solution: { CloudShell: [
    "aws ec2 describe-vpcs --query 'Vpcs[].[VpcId,CidrBlock,IsDefault]' --output table",
    "aws ec2 describe-availability-zones --query 'AvailabilityZones[].ZoneName' --output text",
    "VPC=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=aurora-vpc}]' --query Vpc.VpcId --output text)",
    'aws ec2 modify-vpc-attribute --vpc-id $VPC --enable-dns-hostnames \'{"Value":true}\'',
    "PUB1=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.0.0/20 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=aurora-subnet-public1-eu-west-3a}]' --query Subnet.SubnetId --output text)",
    "PUB2=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.16.0/20 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=aurora-subnet-public2-eu-west-3b}]' --query Subnet.SubnetId --output text)",
    "PRIV1=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.128.0/20 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=aurora-subnet-private1-eu-west-3a}]' --query Subnet.SubnetId --output text)",
    "PRIV2=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.144.0/20 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=aurora-subnet-private2-eu-west-3b}]' --query Subnet.SubnetId --output text)",
    "IGW=$(aws ec2 create-internet-gateway --tag-specifications 'ResourceType=internet-gateway,Tags=[{Key=Name,Value=aurora-igw}]' --query InternetGateway.InternetGatewayId --output text)",
    'aws ec2 attach-internet-gateway --internet-gateway-id $IGW --vpc-id $VPC',
    "RTPUB=$(aws ec2 create-route-table --vpc-id $VPC --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=aurora-rtb-public}]' --query RouteTable.RouteTableId --output text)",
    'aws ec2 create-route --route-table-id $RTPUB --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW',
    'aws ec2 associate-route-table --route-table-id $RTPUB --subnet-id $PUB1',
    'aws ec2 associate-route-table --route-table-id $RTPUB --subnet-id $PUB2',
    "RTPRIV1=$(aws ec2 create-route-table --vpc-id $VPC --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=aurora-rtb-private1-eu-west-3a}]' --query RouteTable.RouteTableId --output text)",
    'aws ec2 associate-route-table --route-table-id $RTPRIV1 --subnet-id $PRIV1',
    "RTPRIV2=$(aws ec2 create-route-table --vpc-id $VPC --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=aurora-rtb-private2-eu-west-3b}]' --query RouteTable.RouteTableId --output text)",
    'aws ec2 associate-route-table --route-table-id $RTPRIV2 --subnet-id $PRIV2',
    "aws ec2 describe-subnets --filters Name=vpc-id,Values=$VPC --query 'Subnets[].[Tags[?Key==`Name`]|[0].Value,AvailabilityZone,CidrBlock]' --output table",
    "aws ec2 describe-route-tables --filters Name=vpc-id,Values=$VPC --query 'RouteTables[].[Tags[?Key==`Name`]|[0].Value,Routes[?DestinationCidrBlock==`0.0.0.0/0`]|[0].GatewayId]' --output text",
    "aws ec2 describe-nat-gateways --filter Name=vpc-id,Values=$VPC --query 'length(NatGateways)'",
  ].join('\n') },
  solve: (L) => { if (!vpcA(L)) act(L, 'ec2.vpc.wizard', { name: 'aurora', cidr: '10.20.0.0/16', azs: 2, pub: 2, priv: 2, nat: 'none' }); } },
// ======================================================================= 3
{ id: 'aws-3', n: 3, title: 'Le site vitrine en 443', level: 'Intermédiaire', mins: 18, tag: 'EC2 et groupes de sécurité', firstWindow: 'c:aws',
  base: ['secured', 'vpc'], console: { start: 'ec2' }, routers: CS,
  brief: `<p>L'agence web a livré l'image du nouveau site : l'AMI privée <code>aurora-web-2026.12</code> (nginx, certificat TLS déjà installé, écoute en 22, 80 et 443). Lance le serveur <b>aurora-web</b> :</p>
  <ul><li>type <code>t3.micro</code>, AMI <code>aurora-web-2026.12</code> (onglet <b>Mes AMI</b>) ;</li><li>dans un <b>sous-réseau public</b> d'<code>aurora-vpc</code> — pas dans le VPC par défaut ;</li><li>avec une <b>adresse IPv4 publique</b> ;</li><li>joignable depuis Internet en <b>HTTPS (443) seulement</b> : ni SSH, ni HTTP ouverts au monde. L'administration passera par Session Manager.</li></ul>
  <p>Attention : l'assistant de lancement a des valeurs par défaut… généreuses.</p>`,
  objectives: [
    { t: 'aurora-web (t3.micro, AMI aurora-web-2026.12) tourne dans un sous-réseau public d\'aurora-vpc', c: L => { const i = web(L), v = vpcA(L); return !!i && !!v && i.state === 'running' && i.vpc === v.id && i.type === 't3.micro' && i.ami === 'ami-07c2a9e4b1f6d3058' && Q.isPublicSubnet(L, i.subnet); } },
    { t: 'Elle a une adresse IPv4 publique', c: L => { const i = web(L); return !!i && !!Q.publicIp(L, i); } },
    { t: 'Le site répond en HTTPS (443) depuis Internet', c: L => { const i = web(L); return !!i && X.reachable(L, i, 443); } },
    { t: 'Rien d\'autre n\'est ouvert au monde (ni 22, ni 80)', c: L => { const i = web(L); return !!i && worldPorts(L, i).every(p => p === '443') && !X.reachable(L, i, 22) && !X.reachable(L, i, 80); } },
  ],
  hints: ['EC2 &gt; <b>Lancer une instance</b>. Nom : <code>aurora-web</code>. Images : onglet <b>Mes AMI</b>.', 'Paramètres réseau &gt; <b>Modifier</b> : VPC <code>aurora-vpc</code>, sous-réseau <code>aurora-subnet-public1-eu-west-3a</code>. Le sous-réseau créé par l\'assistant n\'attribue pas d\'IP publique par défaut : passe « Attribuer automatiquement l\'adresse IP publique » à <b>Activer</b>.', 'Pare-feu : la règle 1 proposée est <b>SSH depuis 0.0.0.0/0</b>. Remplace son type par <b>HTTPS</b> (ou supprime-la et ajoute une règle HTTPS, Type de source « N\'importe où »).', 'Vérifie avec l\'Analyseur d\'accessibilité (VPC) ou depuis CloudShell : <code>curl -k https://&lt;IP&gt;</code> doit répondre, <code>nc -zv &lt;IP&gt; 22</code> doit expirer.', 'Au terminal : <code>aws ec2 describe-images --owners self</code> donne l\'ID de l\'AMI, <code>create-security-group</code> + <code>authorize-security-group-ingress --ip-permissions \'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]\'</code>, puis <code>run-instances … --associate-public-ip-address</code> et <code>aws ec2 wait instance-running</code>.'],
  solutionSteps: ['Lancer une instance : <code>aurora-web</code>, Mes AMI &gt; <code>aurora-web-2026.12</code>, <code>t3.micro</code>, paire de clés au choix.', 'Paramètres réseau &gt; Modifier : <code>aurora-vpc</code>, sous-réseau public 1, IP publique <b>Activer</b>.', 'Créer un groupe de sécurité <code>aurora-web-sg</code> avec une seule règle : <b>HTTPS</b>, N\'importe où (0.0.0.0/0).', 'Lancer l\'instance.'],
  solution: { CloudShell: [
    "VPC=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-vpc --query 'Vpcs[0].VpcId' --output text)",
    "SUB=$(aws ec2 describe-subnets --filters Name=vpc-id,Values=$VPC Name=tag:Name,Values=aurora-subnet-public1-eu-west-3a --query 'Subnets[0].SubnetId' --output text)",
    "aws ec2 describe-subnets --subnet-ids $SUB --query 'Subnets[0].[CidrBlock,MapPublicIpOnLaunch]' --output text",
    "AMI=$(aws ec2 describe-images --owners self --filters Name=name,Values=aurora-web-2026.12 --query 'Images[0].ImageId' --output text)",
    "aws ec2 describe-key-pairs --query 'KeyPairs[].KeyName' --output text",
    'SG=$(aws ec2 create-security-group --group-name aurora-web-sg --description "Frontal web Aurora : HTTPS depuis Internet" --vpc-id $VPC --query GroupId --output text)',
    "aws ec2 authorize-security-group-ingress --group-id $SG --ip-permissions 'IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0,Description=HTTPS-public}]'",
    "aws ec2 describe-security-groups --group-ids $SG --query 'SecurityGroups[0].IpPermissions[].[IpProtocol,FromPort,IpRanges[0].CidrIp]' --output text",
    "ID=$(aws ec2 run-instances --image-id $AMI --instance-type t3.micro --key-name aurora-admin-2024 --subnet-id $SUB --security-group-ids $SG --associate-public-ip-address --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=aurora-web}]' --query 'Instances[0].InstanceId' --output text)",
    'aws ec2 wait instance-running --instance-ids $ID',
    "aws ec2 describe-instance-status --instance-ids $ID --query 'InstanceStatuses[0].[InstanceState.Name,SystemStatus.Status,InstanceStatus.Status]' --output text",
    "IP=$(aws ec2 describe-instances --instance-ids $ID --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)",
    'curl -skI https://$IP',
    'curl -m 5 http://$IP',
    'nc -zv $IP 22',
  ].join('\n') },
  solve: (L) => { const s = sn(L, 'aurora-subnet-public1-eu-west-3a'); if (web(L)) return; act(L, 'ec2.run', { name: 'aurora-web', ami: 'ami-07c2a9e4b1f6d3058', type: 't3.micro', subnet: s.id, publicIp: true, key: 'aurora-admin-2024', newSg: { name: 'aurora-web-sg', desc: 'Frontal web Aurora : HTTPS depuis Internet', in: [{ proto: 'tcp', from: 443, to: 443, src: '0.0.0.0/0', desc: 'HTTPS public' }] } }); } },
// ======================================================================= 4
{ id: 'aws-4', n: 4, title: '« Le site ne répond plus »', level: 'Intermédiaire', mins: 20, tag: 'Dépannage réseau', firstWindow: 'c:aws',
  base: ['secured', 'vpc', 'web'], console: { start: 'ec2/instances' }, routers: CS,
  setup: (L) => {
    const i = web(L); const v = vpcA(L);
    act(L, 'ec2.inst.state', { ids: [i.id], to: 'stop' }); act(L, 'ec2.inst.state', { ids: [i.id], to: 'start' }); i.pubIp = null;
    const rt = Q.rt(L, (L.ec2.rts.find(r => r.name === 'aurora-rtb-public') || {}).id); rt.routes = rt.routes.filter(r => r.target === 'local');
    const sg = Q.sg(L, i.sgs[0]); sg.in = [{ proto: 'tcp', from: 443, to: 443, src: '10.0.0.0/8', desc: 'HTTPS (restreint par Yanis)' }, { proto: 'tcp', from: 22, to: 22, src: X.OFFICE_IP + '/32', desc: 'SSH depuis le siège' }];
    const n = act(L, 'ec2.nacl.create', { vpc: v.id, name: 'aurora-nacl-public' });
    n.in = [{ n: 100, proto: 'tcp', from: 443, to: 443, cidr: '0.0.0.0/0', action: 'allow' }, { n: 110, proto: 'tcp', from: 22, to: 22, cidr: X.OFFICE_IP + '/32', action: 'allow' }];
    n.out = [{ n: 100, proto: 'tcp', from: 443, to: 443, cidr: '0.0.0.0/0', action: 'allow' }];
    act(L, 'ec2.nacl.assoc', { id: n.id, subnets: pubSubs(L, v).map(s => s.id).concat([sn(L, 'aurora-subnet-public1-eu-west-3a').id, sn(L, 'aurora-subnet-public2-eu-west-3b').id]).filter((x, k, a) => a.indexOf(x) === k) });
  },
  brief: `<p>Lundi, 9 h 10. Le site vitrine ne répond plus, et le marketing lance une campagne à 10 h. Ce week-end, trois personnes sont « passées » sur le compte :</p>
  <ul><li>Yanis a « durci » le groupe de sécurité ;</li><li>quelqu'un a arrêté puis redémarré l'instance pour « libérer de la RAM » ;</li><li>et une ACL réseau toute neuve, <code>aurora-nacl-public</code>, est apparue sur les sous-réseaux publics.</li></ul>
  <p>Remets <b>aurora-web</b> en ligne en 443 depuis Internet, <b>sans</b> ouvrir le SSH au monde. Comme sur ton Palo Alto : remonte le chemin du paquet, élément par élément.</p>`,
  objectives: [
    { t: 'aurora-web a de nouveau une adresse IPv4 publique stable (IP Elastic)', c: L => { const i = web(L); return !!i && !!Q.eipOf(L, i.id); } },
    { t: 'Son sous-réseau a une route 0.0.0.0/0 vers la passerelle Internet', c: L => { const i = web(L); return !!i && Q.isPublicSubnet(L, i.subnet); } },
    { t: 'Le groupe de sécurité autorise le 443 depuis Internet', c: L => { const i = web(L); return !!i && i.sgs.some(s => (Q.sg(L, s) || { in: [] }).in.some(r => r.proto === 'tcp' && r.from <= 443 && r.to >= 443 && r.src === '0.0.0.0/0')); } },
    { t: 'L\'ACL réseau laisse passer la requête ET la réponse (ports éphémères)', c: L => { const i = web(L); if (!i) return false; const r = X.reach(L, i, 443); return r.steps.filter(s => /^nacl/.test(s.k)).length === 2 && r.steps.filter(s => /^nacl/.test(s.k)).every(s => s.ok); } },
    { t: 'Le site répond en 443 depuis Internet, et le 22 reste fermé au monde', c: L => { const i = web(L); return !!i && X.reachable(L, i, 443) && !X.reachable(L, i, 22); } },
  ],
  hints: ['VPC &gt; <b>Analyseur d\'accessibilité</b> : source Internet, destination aurora-web, port 443. Il désigne le premier composant bloquant. Corrige, relance, recommence.', 'Une instance arrêtée perd son IPv4 publique « automatique ». Pour une adresse stable : EC2 &gt; <b>Adresses IP Elastic</b> &gt; Allouer, puis Actions &gt; <b>Associer</b>.', 'La table <code>aurora-rtb-public</code> a perdu sa route : <b>Modifier les routes</b> &gt; <code>0.0.0.0/0</code> → Passerelle Internet <code>aurora-igw</code>.', 'Le groupe de sécurité accepte le 443 depuis <code>10.0.0.0/8</code> : ce n\'est pas Internet. Et l\'ACL est <b>sans état</b> : sa règle sortante n\'autorise que le port 443, or la réponse part vers le port <b>éphémère</b> du client (1024-65535).', 'Au terminal, remonte le chemin avec des filtres : <code>describe-route-tables --filters Name=association.subnet-id,Values=$SUB</code>, <code>describe-network-acls</code> (même filtre), <code>describe-security-groups --group-ids $SG</code>. Corrige avec <code>allocate-address</code>/<code>associate-address</code>, <code>create-route</code>, <code>revoke-</code>/<code>authorize-security-group-ingress</code> et <code>create-network-acl-entry --egress --port-range From=1024,To=65535</code>.'],
  solutionSteps: ['EC2 &gt; IP Elastic &gt; <b>Allouer</b>, puis <b>Associer</b> à aurora-web.', 'VPC &gt; Tables de routage &gt; <code>aurora-rtb-public</code> &gt; Modifier les routes : <code>0.0.0.0/0</code> → <code>aurora-igw</code>.', 'Groupe de sécurité <code>aurora-web-sg</code> &gt; Modifier les règles entrantes : HTTPS source <b>Anywhere-IPv4</b> (garder le SSH limité au siège).', 'ACL réseau <code>aurora-nacl-public</code> &gt; Règles sortantes : ajouter <b>110</b>, TCP <b>1024-65535</b>, 0.0.0.0/0, Autoriser.'],
  solution: { CloudShell: [
    "ID=$(aws ec2 describe-instances --filters Name=tag:Name,Values=aurora-web Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)",
    "aws ec2 describe-instances --instance-ids $ID --query 'Reservations[0].Instances[0].{Etat:State.Name,IPPublique:PublicIpAddress,Sousreseau:SubnetId,VPC:VpcId}' --output table",
    "ALLOC=$(aws ec2 allocate-address --domain vpc --query AllocationId --output text)",
    'aws ec2 associate-address --instance-id $ID --allocation-id $ALLOC',
    "SUB=$(aws ec2 describe-instances --instance-ids $ID --query 'Reservations[0].Instances[0].SubnetId' --output text)",
    "RT=$(aws ec2 describe-route-tables --filters Name=association.subnet-id,Values=$SUB --query 'RouteTables[0].RouteTableId' --output text)",
    "aws ec2 describe-route-tables --route-table-ids $RT --query 'RouteTables[0].Routes[].[DestinationCidrBlock,GatewayId]' --output text",
    "IGW=$(aws ec2 describe-internet-gateways --filters Name=tag:Name,Values=aurora-igw --query 'InternetGateways[0].InternetGatewayId' --output text)",
    'aws ec2 create-route --route-table-id $RT --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW',
    "SG=$(aws ec2 describe-instances --instance-ids $ID --query 'Reservations[0].Instances[0].SecurityGroups[0].GroupId' --output text)",
    "aws ec2 describe-security-groups --group-ids $SG --query 'SecurityGroups[0].IpPermissions[].[IpProtocol,FromPort,IpRanges[0].CidrIp]' --output text",
    'aws ec2 revoke-security-group-ingress --group-id $SG --protocol tcp --port 443 --cidr 10.0.0.0/8',
    'aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 443 --cidr 0.0.0.0/0',
    "NACL=$(aws ec2 describe-network-acls --filters Name=association.subnet-id,Values=$SUB --query 'NetworkAcls[0].NetworkAclId' --output text)",
    "aws ec2 describe-network-acls --network-acl-ids $NACL --query 'NetworkAcls[0].Entries[?Egress==`true`].[RuleNumber,Protocol,PortRange.From,PortRange.To,RuleAction]' --output table",
    'aws ec2 create-network-acl-entry --network-acl-id $NACL --egress --rule-number 110 --protocol tcp --port-range From=1024,To=65535 --cidr-block 0.0.0.0/0 --rule-action allow',
    "IP=$(aws ec2 describe-addresses --allocation-ids $ALLOC --query 'Addresses[0].PublicIp' --output text)",
    'curl -skI https://$IP',
    'nc -zv $IP 22',
  ].join('\n') },
  solve: (L) => {
    const i = web(L); if (!Q.eipOf(L, i.id)) { const e = act(L, 'ec2.eip.alloc', {}); act(L, 'ec2.eip.assoc', { alloc: e.alloc, inst: i.id }); }
    const rt = Q.rtOf(L, i.subnet); const igw = L.ec2.igws.find(g => g.vpc === i.vpc); if (!rt.routes.some(r => r.dest === '0.0.0.0/0' && r.target === igw.id)) act(L, 'ec2.route.create', { rt: rt.id, dest: '0.0.0.0/0', target: igw.id, replace: true });
    const sg = Q.sg(L, i.sgs[0]); act(L, 'ec2.sg.rules', { id: sg.id, dir: 'in', rules: [{ proto: 'tcp', from: 443, to: 443, src: '0.0.0.0/0', desc: 'HTTPS public' }, { proto: 'tcp', from: 22, to: 22, src: X.OFFICE_IP + '/32', desc: 'SSH depuis le siège' }] });
    const n = Q.naclOf(L, i.subnet); if (!X.reach(L, i, 443).steps.find(s => s.k === 'naclOut').ok) act(L, 'ec2.nacl.entry', { id: n.id, dir: 'out', n: 110, proto: 'tcp', from: 1024, to: 65535, cidr: '0.0.0.0/0', action: 'allow' });
  } },
// ======================================================================= 5
{ id: 'aws-5', n: 5, title: 'Le coffre des sauvegardes', level: 'Intermédiaire', mins: 20, tag: 'S3 et stratégies', firstWindow: 'c:aws',
  base: ['secured', 'vpc', 'web'], console: { start: 's3' }, routers: CS, solOrder: ['CloudShell'],
  setup: (L) => { X.mkUser(L, { name: 'marion.lefebvre', console: true, created: L.t0 - 200 * D, tags: { Service: 'Contrôle interne' } }); },
  brief: `<p>Les sauvegardes de l'AD et des serveurs Hyper-V d'Aurora doivent avoir une copie hors site. Tu crées le coffre S3 :</p>
  <ul><li>compartiment <code>${BK}</code> à <b>Paris</b> (suffixer par l'ID du compte évite les collisions dans l'espace de noms global) ;</li><li><b>tout</b> l'accès public bloqué ;</li><li><b>gestion des versions</b> activée (un rançongiciel qui écrase les fichiers ne détruit pas les versions précédentes) ;</li><li>chiffrement par défaut <b>SSE-KMS</b> ;</li><li>une stratégie de compartiment qui <b>refuse toute requête non chiffrée en transit</b> (HTTP) ;</li><li>Marion Lefebvre (contrôle interne, utilisatrice IAM <code>marion.lefebvre</code>) doit pouvoir <b>lister et lire</b> les sauvegardes, <b>rien d'autre</b> : ni écrire, ni supprimer, ni lire les autres compartiments.</li></ul>
  <p>Console S3 ou CloudShell (<code>aws s3api</code>, <code>aws iam</code>) : à toi de choisir.</p>`,
  objectives: [
    { t: `Le compartiment ${BK} existe à Paris`, c: L => { const b = Q.bucket(L, BK); return !!b && b.region === 'eu-west-3'; } },
    { t: 'Les 4 paramètres de blocage de l\'accès public sont activés', c: L => { const b = Q.bucket(L, BK); return !!b && Object.values(b.bpa).every(Boolean); } },
    { t: 'La gestion des versions est activée', c: L => (Q.bucket(L, BK) || {}).versioning === 'Enabled' },
    { t: 'Chiffrement par défaut SSE-KMS', c: L => ((Q.bucket(L, BK) || {}).enc || {}).type === 'aws:kms' },
    { t: 'Toute requête HTTP (non TLS) est refusée explicitement par la stratégie du compartiment', c: L => !!Q.bucket(L, BK) && X.evaluate(L, 'quentin.lemaire', 's3:GetObject', `arn:aws:s3:::${BK}/x`, { 'aws:SecureTransport': 'false' }).decision === 'explicitDeny' && X.evaluate(L, 'quentin.lemaire', 's3:GetObject', `arn:aws:s3:::${BK}/x`).decision === 'allow' },
    { t: 'marion.lefebvre peut lister et lire les sauvegardes, rien de plus', c: L => { const a = (act2, r) => X.evaluate(L, 'marion.lefebvre', act2, r).decision === 'allow'; return !!Q.bucket(L, BK) && a('s3:ListBucket', `arn:aws:s3:::${BK}`) && a('s3:GetObject', `arn:aws:s3:::${BK}/ad/sauvegarde.tar.gz`) && !a('s3:PutObject', `arn:aws:s3:::${BK}/ad/sauvegarde.tar.gz`) && !a('s3:DeleteObject', `arn:aws:s3:::${BK}/ad/sauvegarde.tar.gz`) && !a('s3:GetObject', 'arn:aws:s3:::aurora-site-vitrine-assets/index.html') && !a('s3:PutBucketPolicy', `arn:aws:s3:::${BK}`); } },
  ],
  hints: ['S3 &gt; <b>Créer un compartiment</b> : tout se règle dans le formulaire (blocage de l\'accès public, gestion des versions <b>Activer</b>, chiffrement <b>SSE-KMS</b>).', 'Compartiment &gt; onglet <b>Autorisations</b> &gt; Stratégie de compartiment &gt; Modifier : le bouton « Modèle : refuser HTTP » ajoute une instruction <code>Deny</code> avec la condition <code>"Bool": {"aws:SecureTransport": "false"}</code>.', 'Pour Marion : IAM &gt; Stratégies &gt; <b>Créer une stratégie</b> (JSON). <code>s3:ListBucket</code> porte sur le compartiment (<code>arn:aws:s3:::nom</code>), <code>s3:GetObject</code> sur les objets (<code>arn:aws:s3:::nom/*</code>). Attache-la à <code>marion.lefebvre</code>.', 'Vérifie avec IAM &gt; <b>Simulateur de stratégie</b> : GetObject autorisé, PutObject et DeleteObject refusés (implicitement). <code>AmazonS3ReadOnlyAccess</code> serait trop large : elle lit tous les compartiments.', 'Au terminal : <code>aws s3api create-bucket … --create-bucket-configuration LocationConstraint=eu-west-3</code> (obligatoire hors us-east-1), puis <code>put-public-access-block</code>, <code>put-bucket-versioning</code>, <code>put-bucket-encryption</code>, <code>put-bucket-policy --policy file://…</code> ; écris le JSON avec <code>echo \'…\' &gt; fichier.json</code>. Côté IAM : <code>create-policy</code>, <code>attach-user-policy</code>, et contrôle avec <code>simulate-principal-policy</code>.'],
  solutionSteps: [`Créer le compartiment <code>${BK}</code> : blocage total, versions activées, SSE-KMS (aws/s3), clé de compartiment activée.`, 'Stratégie de compartiment : <code>Deny</code> <code>s3:*</code> pour <code>Principal "*"</code> si <code>aws:SecureTransport</code> = <code>false</code>.', 'IAM : stratégie <code>AuroraSauvegardesLecture</code> (ListBucket sur le compartiment, GetObject/GetObjectVersion sur <code>/*</code>), attachée à <code>marion.lefebvre</code>.'],
  solution: { CloudShell: [
    "ACCT=$(aws sts get-caller-identity --query Account --output text)",
    "aws iam get-user --user-name marion.lefebvre --query 'User.[UserName,Arn]' --output text",
    'BK=aurora-sauvegardes-$ACCT',
    'aws s3api create-bucket --bucket $BK --region eu-west-3 --create-bucket-configuration LocationConstraint=eu-west-3',
    'aws s3 ls | grep sauvegardes',
    'aws s3api put-public-access-block --bucket $BK --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true',
    'aws s3api put-bucket-versioning --bucket $BK --versioning-configuration Status=Enabled',
    `aws s3api put-bucket-encryption --bucket $BK --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"aws:kms","KMSMasterKeyID":"alias/aws/s3"},"BucketKeyEnabled":true}]}'`,
    "aws s3api get-bucket-encryption --bucket $BK --query 'ServerSideEncryptionConfiguration.Rules[0].ApplyServerSideEncryptionByDefault' --output text",
    `echo '${JSON.stringify(TLS(BK))}' > refuser-http.json`,
    'aws s3api put-bucket-policy --bucket $BK --policy file://refuser-http.json',
    'aws s3api get-public-access-block --bucket $BK --output table',
    `echo '${JSON.stringify(READ(BK))}' > lecture-sauvegardes.json`,
    'POL=$(aws iam create-policy --policy-name AuroraSauvegardesLecture --description "Lecture seule des sauvegardes" --policy-document file://lecture-sauvegardes.json --query Policy.Arn --output text)',
    'aws iam attach-user-policy --user-name marion.lefebvre --policy-arn $POL',
    'aws iam list-attached-user-policies --user-name marion.lefebvre --output table',
    "aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::$ACCT:user/marion.lefebvre --action-names s3:ListBucket s3:GetObject s3:PutObject s3:DeleteObject --resource-arns arn:aws:s3:::$BK arn:aws:s3:::$BK/ad/sauvegarde.tar.gz --query 'EvaluationResults[].[EvalActionName,EvalResourceName,EvalDecision]' --output table",
    'aws s3api get-bucket-versioning --bucket $BK',
  ].join('\n') },
  solve: (L) => {
    if (!Q.bucket(L, BK)) act(L, 's3.bucket.create', { name: BK, region: 'eu-west-3', versioning: 'Enabled', enc: { type: 'aws:kms', key: `arn:aws:kms:eu-west-3:${X.ACCT}:alias/aws/s3`, bucketKey: true } });
    act(L, 's3.bpa', { bucket: BK, cfg: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true } });
    act(L, 's3.versioning', { bucket: BK, status: 'Enabled' }); act(L, 's3.enc', { bucket: BK, type: 'aws:kms', bucketKey: true });
    act(L, 's3.policy.put', { bucket: BK, doc: TLS(BK) });
    if (!Q.policy(L, 'AuroraSauvegardesLecture')) act(L, 'iam.policy.create', { name: 'AuroraSauvegardesLecture', desc: 'Lecture seule des sauvegardes', doc: READ(BK) });
    const arn = `arn:aws:iam::${X.ACCT}:policy/AuroraSauvegardesLecture`; if (!Q.user(L, 'marion.lefebvre').policies.includes(arn)) act(L, 'iam.user.attach', { user: 'marion.lefebvre', arn });
  } },
// ======================================================================= 6
{ id: 'aws-6', n: 6, title: 'Tout en ligne de commande', level: 'Avancé', mins: 25, tag: 'AWS CLI et CloudShell',
  base: ['secured', 'vpc', 'web'], console: { start: 'home' }, routers: CS, solOrder: ['CloudShell'],
  setup: (L) => backupDone(L),
  brief: `<p>Le prestataire de l'API interne arrive demain. Karim veut que tout soit <b>scripté</b>, pour pouvoir le rejouer et le relire en revue. Ouvre l'onglet <b>CloudShell</b> (identifiants de ta session, région Paris) et, sans toucher à la console :</p>
  <ol><li>vérifie <b>qui tu es</b> pour AWS ;</li><li>crée le groupe de sécurité <code>aurora-api-sg</code> dans <code>aurora-vpc</code>, qui n'autorise que le <b>TCP 443 depuis le VPC</b> (<code>10.20.0.0/16</code>) ;</li><li>lance l'instance <b>aurora-api</b> (<code>t3.micro</code>, Amazon Linux 2023) dans un <b>sous-réseau privé</b>, <b>sans IP publique</b>, avec ce groupe ;</li><li>dépose <code>rapport-couts-nov.csv</code> (dans ton dossier CloudShell) sous <code>rapports/</code> dans le coffre <code>${BK}</code> ;</li><li>affiche un <b>tableau</b> des instances avec leur ID, leur nom et leur IP privée grâce à <code>--query</code>.</li></ol>`,
  objectives: [
    { t: 'Identité vérifiée : aws sts get-caller-identity', c: L => lastEv(L, 'cli', e => e.svc === 'sts' && e.op === 'get-caller-identity') },
    { t: 'aurora-api-sg (aurora-vpc) n\'autorise que TCP 443 depuis 10.20.0.0/16', c: L => { const v = vpcA(L); const s = v && Q.sgByName(L, 'aurora-api-sg', v.id); return !!s && s.in.length === 1 && s.in[0].proto === 'tcp' && s.in[0].from === 443 && s.in[0].to === 443 && s.in[0].src === '10.20.0.0/16'; } },
    { t: 'aurora-api tourne dans un sous-réseau privé, sans IP publique, avec aurora-api-sg', c: L => { const i = Q.instByName(L, 'aurora-api'); const v = vpcA(L); const s = v && Q.sgByName(L, 'aurora-api-sg', v.id); return !!i && !!s && i.state === 'running' && i.vpc === v.id && !Q.isPublicSubnet(L, i.subnet) && !Q.publicIp(L, i) && i.sgs.includes(s.id); } },
    { t: `rapports/rapport-couts-nov.csv est dans ${BK}`, c: L => { const b = Q.bucket(L, BK); return !!b && b.objects.some(o => o.key === 'rapports/rapport-couts-nov.csv'); } },
    { t: 'Inventaire affiché avec --query et --output table', c: L => lastEv(L, 'cli', e => e.svc === 'ec2' && e.op === 'describe-instances' && !!e.q && e.o === 'table') },
  ],
  hints: ['<code>aws sts get-caller-identity</code>. Puis récupère l\'ID du VPC dans une variable : <code>VPC=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-vpc --query \'Vpcs[0].VpcId\' --output text)</code>.', '<code>SG=$(aws ec2 create-security-group --group-name aurora-api-sg --description "API interne" --vpc-id $VPC --query GroupId --output text)</code> puis <code>aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 443 --cidr 10.20.0.0/16</code>.', 'Sous-réseau privé : <code>SUB=$(aws ec2 describe-subnets --filters Name=tag:Name,Values=aurora-subnet-private1-eu-west-3a --query \'Subnets[0].SubnetId\' --output text)</code>. Lancement : <code>aws ec2 run-instances --image-id ami-0e8c4f2b7a91d3e65 --instance-type t3.micro --subnet-id $SUB --security-group-ids $SG --no-associate-public-ip-address --tag-specifications \'ResourceType=instance,Tags=[{Key=Name,Value=aurora-api}]\'</code>.', `<code>aws s3 cp rapport-couts-nov.csv s3://${BK}/rapports/</code>. Inventaire : <code>aws ec2 describe-instances --query 'Reservations[].Instances[].[InstanceId,Tags[?Key==\`Name\`]|[0].Value,PrivateIpAddress]' --output table</code>.`],
  solution: { CloudShell: [
    'aws sts get-caller-identity',
    "VPC=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-vpc --query 'Vpcs[0].VpcId' --output text)",
    'SG=$(aws ec2 create-security-group --group-name aurora-api-sg --description "API interne Aurora" --vpc-id $VPC --query GroupId --output text)',
    'aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 443 --cidr 10.20.0.0/16',
    "SUB=$(aws ec2 describe-subnets --filters Name=tag:Name,Values=aurora-subnet-private1-eu-west-3a --query 'Subnets[0].SubnetId' --output text)",
    "aws ec2 run-instances --image-id ami-0e8c4f2b7a91d3e65 --instance-type t3.micro --subnet-id $SUB --security-group-ids $SG --no-associate-public-ip-address --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=aurora-api}]' --query 'Instances[0].InstanceId'",
    `aws s3 cp rapport-couts-nov.csv s3://${BK}/rapports/`,
    "aws ec2 describe-instances --filters Name=instance-state-name,Values=running --query 'Reservations[].Instances[].[InstanceId,Tags[?Key==`Name`]|[0].Value,PrivateIpAddress]' --output table",
  ].join('\n') } },
// ======================================================================= 7
{ id: 'aws-7', n: 7, title: 'Pas de mauvaise surprise sur la facture', level: 'Intermédiaire', mins: 18, tag: 'Coûts et alertes',
  base: ['secured', 'vpc', 'web'], console: { start: 'bill' }, routers: {},
  setup: (L) => { backupDone(L); const s = sn(L, 'aurora-subnet-public2-eu-west-3b'); const n = act(L, 'ec2.nat.create', { subnet: s.id, name: 'nat-test-yanis' }); n.created = L.t0 - 40 * D; const e = act(L, 'ec2.eip.alloc', { name: 'ancien-vpn-ipsec' }); e.created = L.t0 - 300 * D; },
  brief: `<p>La facture de novembre a fait tiquer le contrôle de gestion : +36 USD sur « Amazon Virtual Private Cloud ». Karim veut deux choses :</p>
  <ul><li><b>des alertes</b> : un budget mensuel de <b>300 USD</b> avec une alerte par e-mail à <code>infra@aurora-sport.fr</code>, et une <b>alarme CloudWatch</b> sur les frais estimés (<code>EstimatedCharges</code>) au-delà de <b>250 USD</b>, notifiée à la même adresse ;</li><li><b>le ménage</b> : ce qui coûte sans servir doit disparaître. Regarde le détail des coûts.</li></ul>`,
  objectives: [
    { t: 'Un budget de coûts de 300 USD maximum alerte infra@aurora-sport.fr', c: L => L.billing.budgets.some(b => b.amount > 0 && b.amount <= 300 && b.alerts.some(a => a.emails.includes('infra@aurora-sport.fr'))) },
    { t: 'Les alertes de facturation CloudWatch sont activées', c: L => L.billing.prefs.receiveAlerts },
    { t: 'Une alarme EstimatedCharges > 250 USD (us-east-1) notifie infra@aurora-sport.fr', c: L => L.cw.alarms.some(a => a.ns === 'AWS/Billing' && a.metric === 'EstimatedCharges' && a.region === 'us-east-1' && a.threshold <= 250 && a.actions.some(arn => (L.cw.topics.find(t => t.arn === arn) || { subs: [] }).subs.some(s => s.endpoint === 'infra@aurora-sport.fr'))) },
    { t: 'La passerelle NAT de test oubliée est supprimée', c: L => !L.ec2.nats.length },
    { t: 'Aucune IP Elastic non associée n\'est facturée pour rien', c: L => L.ec2.eips.every(e => e.inst || e.assocNat) },
  ],
  hints: ['Billing and Cost Management &gt; <b>Budgets</b> &gt; Créer un budget &gt; modèle <b>Budget de dépenses mensuel</b> : 300 USD, destinataire <code>infra@aurora-sport.fr</code>.', 'Les frais estimés ne sont publiés dans CloudWatch qu\'après avoir coché <b>Recevoir des alertes de facturation CloudWatch</b> (Préférences de facturation &gt; Préférences d\'alerte).', 'Piège classique : la métrique <code>EstimatedCharges</code> n\'existe que dans <b>USA Est (Virginie du Nord)</b>. Change de région en haut à droite avant de créer l\'alarme (CloudWatch &gt; Créer une alarme &gt; Facturation).', 'Le ménage : VPC &gt; Passerelles NAT &gt; <code>nat-test-yanis</code> &gt; Supprimer. Puis EC2 &gt; IP Elastic : l\'IP de la NAT et <code>ancien-vpn-ipsec</code> ne sont associées à rien → <b>Libérer</b>.'],
  solutionSteps: ['Budget de dépenses mensuel : 300 USD, alertes à <code>infra@aurora-sport.fr</code>.', 'Préférences de facturation &gt; cocher « Recevoir des alertes de facturation CloudWatch ».', 'Région <b>us-east-1</b> &gt; CloudWatch &gt; Créer une alarme &gt; Facturation EstimatedCharges, &gt; 250, nouvelle rubrique SNS avec l\'e-mail.', 'Supprimer la passerelle NAT, puis libérer les IP Elastic non associées.'],
  solve: (L) => {
    if (!L.billing.budgets.length) act(L, 'budget.create', { name: 'Aurora-mensuel', amount: 300, alerts: [{ pct: 85, type: 'ACTUAL', emails: ['infra@aurora-sport.fr'] }, { pct: 100, type: 'FORECASTED', emails: ['infra@aurora-sport.fr'] }] });
    act(L, 'billing.prefs', { prefs: { receiveAlerts: true } });
    const t = act(L, 'sns.topic.create', { name: 'alerte-facturation-aurora', region: 'us-east-1' }); act(L, 'sns.subscribe', { topic: t.arn, endpoint: 'infra@aurora-sport.fr' });
    act(L, 'cw.alarm.create', { name: 'Facture-Aurora-250USD', ns: 'AWS/Billing', metric: 'EstimatedCharges', dims: { Currency: 'USD' }, stat: 'Maximum', period: 21600, cmp: 'GreaterThanThreshold', threshold: 250, actions: [t.arn], region: 'us-east-1' });
    for (const n of L.ec2.nats.slice()) act(L, 'ec2.nat.delete', { id: n.id });
    for (const e of L.ec2.eips.filter(e => !e.inst && !e.assocNat)) act(L, 'ec2.eip.release', { alloc: e.alloc });
  } },
// ======================================================================= 8
{ id: 'aws-8', n: 8, title: 'Boss : l\'audit de veille de lancement', level: 'Avancé', mins: 30, tag: 'Finale', firstWindow: 'c:aws',
  base: ['secured', 'vpc', 'web'], console: { start: 'home' }, routers: CS,
  setup: (L) => {
    backupDone(L);
    L.acct.root.keys.push({ id: 'AKIAWEXAMPLEROOT9M4K', status: 'Active', created: L.t0 - 12 * D, lastUsed: L.t0 - 2 * D, lastSvc: 'ec2' });
    const st = X.mkUser(L, { name: 'stagiaire-2023', console: true, created: L.t0 - 520 * D, policies: [X.managedArn('AdministratorAccess')], keys: [{ age: 410, last: 300, svc: 'ec2' }] }); st.lastConsole = L.t0 - 300 * D;
    const sg = Q.sg(L, web(L).sgs[0]); sg.in.push({ proto: 'tcp', from: 22, to: 22, src: '0.0.0.0/0', desc: 'temporaire debug' });
    const b = X.mkBucket(L, { name: 'aurora-exports-crm', bpa: { BlockPublicAcls: false, IgnorePublicAcls: false, BlockPublicPolicy: false, RestrictPublicBuckets: false }, objects: [['clients-2026.csv', 2843120], ['prospects-salon-trail.csv', 512300]] });
    b.policy = JSON.stringify({ Version: '2012-10-17', Statement: [{ Sid: 'PartageAgence', Effect: 'Allow', Principal: '*', Action: 's3:GetObject', Resource: 'arn:aws:s3:::aurora-exports-crm/*' }] }, null, 2);
    const rp = L.ec2.rts.find(r => r.name === 'aurora-rtb-private1-eu-west-3a'); rp.routes.push({ dest: '0.0.0.0/0', target: L.ec2.igws.find(g => g.vpc === vpcA(L).id).id });
  },
  brief: `<p>Demain, Aurora lance sa boutique en ligne sur AWS. Le RSSI d'un partenaire passe l'audit à 8 h. Marion t'a laissé une liste griffonnée :</p>
  <ul><li>« quelqu'un a recréé une clé pour la racine » ;</li><li>« le compte du stagiaire de 2023 est toujours admin, sa clé traîne » ;</li><li>« le SSH du serveur web a été ouvert pour un debug » ;</li><li>« l'export CRM partagé avec l'agence est lisible par n'importe qui » ;</li><li>« un sous-réseau privé a l'air… pas si privé » ;</li><li>« et toujours aucun budget ». </li></ul>
  <p>Corrige tout, sans casser le site (il doit toujours répondre en 443). Console ou CloudShell, comme tu veux.</p>`,
  objectives: [
    { t: 'L\'utilisateur racine n\'a aucune clé d\'accès active', c: L => !L.acct.root.keys.some(k => k.status === 'Active') },
    { t: 'stagiaire-2023 n\'a plus de droits d\'administration ni de clé active', c: L => { const u = Q.user(L, 'stagiaire-2023'); return !u || (X.evaluate(L, 'stagiaire-2023', 'iam:CreateUser', '*').decision !== 'allow' && !u.keys.some(k => k.status === 'Active')); } },
    { t: 'aurora-web n\'expose que le 443 au monde, et répond toujours', c: L => { const i = web(L); return !!i && worldPorts(L, i).every(p => p === '443') && X.reachable(L, i, 443); } },
    { t: 'Les exports CRM ne sont plus publics', c: L => !X.objectPublic(L, 'aurora-exports-crm', 'clients-2026.csv') && !X.objectPublic(L, 'aurora-exports-crm', 'prospects-salon-trail.csv') },
    { t: 'Aucun sous-réseau privé d\'aurora-vpc ne route vers la passerelle Internet', c: L => { const v = vpcA(L); return L.ec2.subnets.filter(s => s.vpc === v.id && /private/.test(s.name)).every(s => !Q.isPublicSubnet(L, s.id)); } },
    { t: 'Un budget mensuel avec alerte par e-mail existe', c: L => L.billing.budgets.some(b => b.alerts.some(a => a.emails.length)) },
  ],
  hints: ['Le tableau de bord IAM liste déjà deux des problèmes. La page <b>Utilisateurs</b> montre l\'âge des clés d\'accès.', 'Pour le stagiaire : <b>Désactiver</b> sa clé (ou la supprimer) et retirer <code>AdministratorAccess</code>, ou supprimer l\'utilisateur.', 'S3 &gt; <code>aurora-exports-crm</code> &gt; Autorisations : réactive le <b>blocage de tout l\'accès public</b> (avec RestrictPublicBuckets, la stratégie publique est neutralisée), voire supprime la stratégie et partage autrement.', 'VPC &gt; Tables de routage &gt; <code>aurora-rtb-private1-eu-west-3a</code> : supprime la route <code>0.0.0.0/0 → igw</code>. Groupe <code>aurora-web-sg</code> : supprime la règle SSH 0.0.0.0/0. Enfin un budget.'],
  solutionSteps: ['Racine : désactiver puis supprimer <code>AKIAWEXAMPLEROOT9M4K</code>.', '<code>stagiaire-2023</code> : désactiver la clé, détacher AdministratorAccess (ou supprimer l\'utilisateur).', '<code>aurora-web-sg</code> : supprimer la règle SSH 0.0.0.0/0.', '<code>aurora-exports-crm</code> : bloquer tout l\'accès public et supprimer la stratégie publique.', '<code>aurora-rtb-private1-eu-west-3a</code> : supprimer la route 0.0.0.0/0.', 'Créer un budget mensuel avec alerte e-mail.'],
  solve: (L) => {
    for (const k of L.acct.root.keys.slice()) act(L, 'root.key.delete', { id: k.id });
    const u = Q.user(L, 'stagiaire-2023'); if (u) { for (const k of u.keys.filter(k => k.status === 'Active')) act(L, 'iam.key.status', { user: u.name, id: k.id, status: 'Inactive' }); if (u.policies.includes(X.managedArn('AdministratorAccess'))) act(L, 'iam.user.detach', { user: u.name, arn: X.managedArn('AdministratorAccess') }); }
    const i = web(L); for (const sid of i.sgs) { const sg = Q.sg(L, sid); const bad = sg.in.filter(r => r.src === '0.0.0.0/0' && !(r.from === 443 && r.to === 443)); if (bad.length) act(L, 'ec2.sg.ingress.revoke', { id: sid, rules: bad }); }
    act(L, 's3.bpa', { bucket: 'aurora-exports-crm', cfg: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true } }); act(L, 's3.policy.delete', { bucket: 'aurora-exports-crm' });
    for (const r of L.ec2.rts.filter(r => /rtb-private/.test(r.name))) if (r.routes.some(x => x.dest === '0.0.0.0/0' && /^igw-/.test(x.target))) act(L, 'ec2.route.delete', { rt: r.id, dest: '0.0.0.0/0' });
    if (!L.billing.budgets.length) act(L, 'budget.create', { name: 'Aurora-mensuel', amount: 300, alerts: [{ pct: 85, type: 'ACTUAL', emails: ['infra@aurora-sport.fr'] }] });
  } },
];
})(typeof window !== 'undefined' ? window : globalThis);
