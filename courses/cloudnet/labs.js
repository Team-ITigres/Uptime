/* Uptime · Réseau cloud — les 8 missions. Toutes se font au terminal : adm-ql01 (AWS CLI, Azure CLI, outils réseau)
   et rt-siege (Cisco IOS XE). Chaque mission reprend l'état exact laissé par les précédentes (createLab rejoue
   leurs solutions). Les objectifs lisent l'état calculé par le simulateur : tables effectives, sessions, chemins. */
(function (G) {
'use strict';
const CN = G.CN;
const T = (o, k) => CN.tag(o, k);
const subOk = (X, L, cidr, az) => { const s = X.sub(L, cidr); return !!s && s.AvailabilityZone === az; };
const rtHas = (L, rt, dst, key) => !!rt && CN.A.routesOf(L, rt).some(r => r.DestinationCidrBlock === dst && r.State === 'active' && (!key || r[key] || (key === 'igw' && /^igw-/.test(r.GatewayId || ''))));
const assocd = (rt, s) => !!rt && !!s && rt.Associations.some(a => a.SubnetId === s.SubnetId);
const noBlackhole = (L, X, cidrs) => cidrs.every(c => { const rt = X.rtbOf(L, c); return rt && CN.A.routesOf(L, rt).every(r => r.State !== 'blackhole'); });
const propNames = (L, X, rtName) => X.props(L, rtName).map(a => a.ResourceType === 'vpc' ? (CN.A.byId(L, a.ResourceId) || {}).CidrBlock : a.ResourceType);
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const vpnOf = L => L.aws.vpns.find(v => v.State === 'available');
const sgOpen = (L, sgId, proto, port, cidr) => { const g = L.aws.sgs.find(x => x.GroupId === sgId); return !!g && g.IpPermissions.some(p => (p.IpProtocol === proto || p.IpProtocol === '-1') && (proto === 'icmp' || p.IpProtocol === '-1' || (p.FromPort <= port && p.ToPort >= port)) && (p.IpRanges || []).some(r => CN.within(cidr, r.CidrIp))); };

const VPN_IOS = `enable
configure terminal
crypto ikev2 proposal AWS-PROP
 encryption aes-cbc-256
 integrity sha256
 group 14
crypto ikev2 policy AWS-POL
 proposal AWS-PROP
crypto ikev2 keyring KR-AWS
 peer aws-tun1
  address 15.188.84.17
  pre-shared-key Aurora.vpn1_2026siege
 peer aws-tun2
  address 35.181.12.203
  pre-shared-key Aurora.vpn2_2026siege
crypto ikev2 profile IKEV2-AWS
 match identity remote address 15.188.84.17 255.255.255.255
 match identity remote address 35.181.12.203 255.255.255.255
 authentication remote pre-share
 authentication local pre-share
 keyring local KR-AWS
 dpd 10 10 on-demand
crypto ipsec profile IPSEC-AWS
 set transform-set TS-AES256
 set pfs group14
 set ikev2-profile IKEV2-AWS
interface Tunnel1
 description AWS vpn-siege tunnel 1
 ip address 169.254.10.2 255.255.255.252
 ip tcp adjust-mss 1379
 tunnel source GigabitEthernet0/0
 tunnel mode ipsec ipv4
 tunnel destination 15.188.84.17
 tunnel protection ipsec profile IPSEC-AWS
interface Tunnel2
 description AWS vpn-siege tunnel 2
 ip address 169.254.11.2 255.255.255.252
 ip tcp adjust-mss 1379
 tunnel source GigabitEthernet0/0
 tunnel mode ipsec ipv4
 tunnel destination 35.181.12.203
 tunnel protection ipsec profile IPSEC-AWS
router bgp 65010
 neighbor 169.254.10.1 remote-as 64512
 neighbor 169.254.10.1 description AWS tgw-aurora tunnel 1
 neighbor 169.254.10.1 timers 10 30
 neighbor 169.254.11.1 remote-as 64512
 neighbor 169.254.11.1 description AWS tgw-aurora tunnel 2
 neighbor 169.254.11.1 timers 10 30
 address-family ipv4
  neighbor 169.254.10.1 activate
  neighbor 169.254.11.1 activate
  maximum-paths 2
 exit-address-family
end
show ip bgp summary
ping 10.20.11.15 source GigabitEthernet0/2
write memory`;

const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'cloudnet-1', n: 1, title: 'Le VPC de production, brique par brique', level: 'Fondation', mins: 25,
  routers: { 'adm-ql01': {} }, firstWindow: 't:adm-ql01',
  brief: `<p>La nouvelle billetterie d'Aurora part en production sur AWS (<code>eu-west-3</code>). Karim a validé le plan d'adressage : le VPC de production prend <b>10.20.0.0/16</b>, qui ne chevauche ni le siège (10.10.0.0/16), ni le stade (10.12.0.0/16), ni les VPC <code>aurora-shared</code> (10.30.0.0/16) et <code>aurora-dev</code> (10.40.0.0/16), ni Azure (10.60.0.0/15).</p>
<p>Construis le VPC <b>au terminal</b>, comme le ferait un script d'infrastructure :</p>
<ul><li>VPC <code>aurora-prod</code> en 10.20.0.0/16, noms DNS d'hôte activés ;</li>
<li>deux sous-réseaux publics (10.20.1.0/24 en <code>eu-west-3a</code>, 10.20.2.0/24 en <code>eu-west-3b</code>) et deux privés (10.20.11.0/24 en <code>3a</code>, 10.20.12.0/24 en <code>3b</code>) ;</li>
<li>une passerelle Internet et une table publique ; une passerelle NAT dans un sous-réseau <b>public</b> et une table privée qui sort par elle ;</li>
<li>un point de terminaison de passerelle S3 sur la table privée (les sauvegardes ne doivent pas payer la NAT) ;</li>
<li>le groupe de sécurité <code>sg-billet-app</code> et l'instance <code>billet-app01</code> en 10.20.11.15 ;</li>
<li>enfin, <b>prouve</b> avec Reachability Analyzer que <code>billet-app01</code> sort vers Internet en TCP/443.</li></ul>
<div class="tip">Astuce d'administrateur : capture les identifiants dans des variables, <code>VPC=$(aws ec2 create-vpc … --query Vpc.VpcId --output text)</code>, puis réutilise <code>$VPC</code>.</div>`,
  objectives: [
    { t: 'VPC aurora-prod en 10.20.0.0/16 avec les noms DNS d\'hôte activés', c: (L, X) => { const v = X.vpc(L, '10.20.0.0/16'); return !!v && T(v) === 'aurora-prod' && v._dns.host && v._dns.sup; } },
    { t: 'Quatre sous-réseaux : publics 10.20.1.0/24 (3a) et 10.20.2.0/24 (3b), privés 10.20.11.0/24 (3a) et 10.20.12.0/24 (3b)', c: (L, X) => subOk(X, L, '10.20.1.0/24', 'eu-west-3a') && subOk(X, L, '10.20.2.0/24', 'eu-west-3b') && subOk(X, L, '10.20.11.0/24', 'eu-west-3a') && subOk(X, L, '10.20.12.0/24', 'eu-west-3b') },
    { t: 'Passerelle Internet attachée ; les deux sous-réseaux publics (et eux seuls) sortent par 0.0.0.0/0 → IGW', c: (L, X) => { const ok = c => { const rt = X.rtbOf(L, c); return rtHas(L, rt, '0.0.0.0/0', 'igw'); }; return ok('10.20.1.0/24') && ok('10.20.2.0/24') && !ok('10.20.11.0/24') && !ok('10.20.12.0/24'); } },
    { t: 'Passerelle NAT disponible, avec IP élastique, placée dans un sous-réseau public', c: (L, X) => { const v = X.vpc(L, '10.20.0.0/16'); return !!v && L.aws.nats.some(n => n.VpcId === v.VpcId && n.State === 'available' && n.NatGatewayAddresses[0].PublicIp && ['10.20.1.0/24', '10.20.2.0/24'].includes((CN.A.byId(L, n.SubnetId) || {}).CidrBlock)); } },
    { t: 'Les deux sous-réseaux privés sortent par 0.0.0.0/0 → NAT (même table privée)', c: (L, X) => { const a = X.rtbOf(L, '10.20.11.0/24'), b = X.rtbOf(L, '10.20.12.0/24'); return !!a && a === b && !a.Associations.some(x => x.Main) && rtHas(L, a, '0.0.0.0/0', 'NatGatewayId'); } },
    { t: 'Point de terminaison de passerelle S3 sur la table privée', c: (L, X) => { const rt = X.rtbOf(L, '10.20.11.0/24'); return !!rt && L.aws.vpce.some(e => e.ServiceName === 'com.amazonaws.eu-west-3.s3' && e.RouteTableIds.includes(rt.RouteTableId)); } },
    { t: 'billet-app01 en 10.20.11.15 (privé 3a), sg-billet-app : ICMP depuis 10.0.0.0/8, SSH depuis le siège uniquement', c: (L, X) => { const i = X.inst(L, 'billet-app01'); if (!i || i.PrivateIpAddress !== '10.20.11.15' || (CN.A.byId(L, i.SubnetId) || {}).CidrBlock !== '10.20.11.0/24') return false; const g = L.aws.sgs.find(x => x.GroupId === i.SecurityGroups[0].GroupId); return !!g && g.GroupName === 'sg-billet-app' && sgOpen(L, g.GroupId, 'icmp', 0, '10.0.0.0/8') && sgOpen(L, g.GroupId, 'tcp', 22, '10.10.0.0/16') && !g.IpPermissions.some(p => (p.IpProtocol === 'tcp' || p.IpProtocol === '-1') && (p.IpProtocol === '-1' || (p.FromPort <= 22 && p.ToPort >= 22)) && (p.IpRanges || []).some(r => r.CidrIp === '0.0.0.0/0')); } },
    { t: 'Reachability Analyzer : chemin trouvé de billet-app01 vers la passerelle Internet (TCP/443)', c: (L, X) => { const i = X.inst(L, 'billet-app01'); return !!i && X.ev(L, 'nia', e => e.src === i.InstanceId && !!e.igw && e.found); } },
  ],
  hints: [
    'Ordre logique : VPC → sous-réseaux → passerelle Internet (créer <b>puis</b> attacher) → table publique et associations → IP élastique et NAT → table privée → point de terminaison S3 → groupe de sécurité → instance → analyse.',
    'Une table de routage ne s\'applique qu\'aux sous-réseaux qui lui sont <b>associés</b> (<code>aws ec2 associate-route-table</code>). Sans association explicite, un sous-réseau suit la table principale du VPC.',
    'La NAT se crée dans un sous-réseau <b>public</b> : <code>aws ec2 allocate-address --domain vpc</code> puis <code>aws ec2 create-nat-gateway --subnet-id $PUBA --allocation-id $EIP</code>, et <code>aws ec2 wait nat-gateway-available --nat-gateway-ids $NAT</code>.',
    'Preuve finale : <code>aws ec2 create-network-insights-path --source $APP --destination $IGW --protocol tcp --destination-port 443</code>, puis <code>start-network-insights-analysis</code> et <code>describe-network-insights-analyses --query \'NetworkInsightsAnalyses[0].NetworkPathFound\'</code>.',
  ],
  solution: { 'adm-ql01': `VPC=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=aurora-prod}]' --query Vpc.VpcId --output text)
aws ec2 modify-vpc-attribute --vpc-id $VPC --enable-dns-hostnames '{"Value":true}'
PUBA=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.1.0/24 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=prod-pub-a}]' --query Subnet.SubnetId --output text)
PUBB=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.2.0/24 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=prod-pub-b}]' --query Subnet.SubnetId --output text)
PRIVA=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.11.0/24 --availability-zone eu-west-3a --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=prod-priv-a}]' --query Subnet.SubnetId --output text)
PRIVB=$(aws ec2 create-subnet --vpc-id $VPC --cidr-block 10.20.12.0/24 --availability-zone eu-west-3b --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=prod-priv-b}]' --query Subnet.SubnetId --output text)
IGW=$(aws ec2 create-internet-gateway --tag-specifications 'ResourceType=internet-gateway,Tags=[{Key=Name,Value=igw-prod}]' --query InternetGateway.InternetGatewayId --output text)
aws ec2 attach-internet-gateway --internet-gateway-id $IGW --vpc-id $VPC
RTPUB=$(aws ec2 create-route-table --vpc-id $VPC --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=prod-pub}]' --query RouteTable.RouteTableId --output text)
aws ec2 create-route --route-table-id $RTPUB --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW
aws ec2 associate-route-table --route-table-id $RTPUB --subnet-id $PUBA
aws ec2 associate-route-table --route-table-id $RTPUB --subnet-id $PUBB
EIP=$(aws ec2 allocate-address --domain vpc --query AllocationId --output text)
NAT=$(aws ec2 create-nat-gateway --subnet-id $PUBA --allocation-id $EIP --tag-specifications 'ResourceType=natgateway,Tags=[{Key=Name,Value=nat-prod-a}]' --query NatGateway.NatGatewayId --output text)
aws ec2 wait nat-gateway-available --nat-gateway-ids $NAT
RTPRIV=$(aws ec2 create-route-table --vpc-id $VPC --tag-specifications 'ResourceType=route-table,Tags=[{Key=Name,Value=prod-priv}]' --query RouteTable.RouteTableId --output text)
aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 0.0.0.0/0 --nat-gateway-id $NAT
aws ec2 associate-route-table --route-table-id $RTPRIV --subnet-id $PRIVA
aws ec2 associate-route-table --route-table-id $RTPRIV --subnet-id $PRIVB
aws ec2 create-vpc-endpoint --vpc-id $VPC --service-name com.amazonaws.eu-west-3.s3 --route-table-ids $RTPRIV
SG=$(aws ec2 create-security-group --group-name sg-billet-app --description "Application billetterie" --vpc-id $VPC --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SG --protocol icmp --port -1 --cidr 10.0.0.0/8
aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 22 --cidr 10.10.0.0/16
aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 443 --cidr 10.0.0.0/8
APP=$(aws ec2 run-instances --image-id resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 --instance-type t3.medium --subnet-id $PRIVA --private-ip-address 10.20.11.15 --security-group-ids $SG --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=billet-app01}]' --query 'Instances[0].InstanceId' --output text)
aws ec2 describe-route-tables --filters Name=vpc-id,Values=$VPC --query 'RouteTables[].[Tags[0].Value,Routes[].DestinationCidrBlock]' --output text
NIP=$(aws ec2 create-network-insights-path --source $APP --destination $IGW --protocol tcp --destination-port 443 --query NetworkInsightsPath.NetworkInsightsPathId --output text)
aws ec2 start-network-insights-analysis --network-insights-path-id $NIP
aws ec2 describe-network-insights-analyses --network-insights-path-id $NIP --query 'NetworkInsightsAnalyses[0].NetworkPathFound'` },
},
// ------------------------------------------------------------------ 2
{
  id: 'cloudnet-2', n: 2, title: 'Peering : ce qu\'il relie et ce qu\'il ne relie pas', level: 'Fondation', mins: 20,
  routers: { 'adm-ql01': {} }, firstWindow: 't:adm-ql01',
  brief: `<p>La billetterie doit interroger le contrôleur de domaine <code>ad-dc-aws01</code> (10.30.1.10) du VPC <code>aurora-shared</code>. Le plus simple aujourd'hui : un <b>peering</b> entre <code>aurora-prod</code> et <code>aurora-shared</code>.</p>
<p>Il existe déjà un peering <code>pcx-dev-shared</code>. Sofiane, côté développement, se réjouit : « Une fois prod reliée à shared, on passera par shared pour atteindre la prod, non ? » Ta mission prouve que non, et que c'est très bien ainsi.</p>
<ul><li>crée et accepte le peering <code>pcx-prod-shared</code>, avec la résolution DNS des noms privés dans les deux sens ;</li>
<li>ajoute les routes des <b>deux côtés</b> (un peering sans route ne transporte rien) ;</li>
<li>prouve avec Reachability Analyzer que <code>billet-app01</code> joint <code>ad-dc-aws01</code> (TCP/389) et que <code>dev-ci01</code> ne joint <b>pas</b> <code>billet-app01</code>.</li></ul>`,
  objectives: [
    { t: 'Peering pcx-prod-shared actif entre aurora-prod et aurora-shared', c: L => L.aws.pcx.some(p => T(p) === 'pcx-prod-shared' && p.Status.Code === 'active') },
    { t: 'Table prod-priv : 10.30.0.0/16 → peering', c: (L, X) => rtHas(L, X.rtbOf(L, '10.20.11.0/24'), '10.30.0.0/16', 'VpcPeeringConnectionId') },
    { t: 'Table shared-priv : 10.20.0.0/16 → peering', c: (L, X) => rtHas(L, X.rtbOf(L, '10.30.1.0/24'), '10.20.0.0/16', 'VpcPeeringConnectionId') },
    { t: 'Résolution DNS des noms privés autorisée dans les deux sens du peering', c: L => { const p = L.aws.pcx.find(x => T(x) === 'pcx-prod-shared' && x.Status.Code === 'active'); return !!p && p.RequesterVpcInfo.PeeringOptions.AllowDnsResolutionFromRemoteVpc && p.AccepterVpcInfo.PeeringOptions && p.AccepterVpcInfo.PeeringOptions.AllowDnsResolutionFromRemoteVpc; } },
    { t: 'Analyse : chemin trouvé de billet-app01 vers ad-dc-aws01', c: (L, X) => X.ev(L, 'nia', e => e.dst === '10.30.1.10' && e.found) && X.reach(L, 'billet-app01', '10.30.1.10') },
    { t: 'Analyse : aucun chemin de dev-ci01 vers billet-app01 (le peering n\'est pas transitif) et la prod reste isolée du dev', c: (L, X) => X.ev(L, 'nia', e => e.dst === '10.20.11.15' && !e.found) && !X.reach(L, 'dev-ci01', '10.20.11.15') },
  ],
  hints: [
    'Un peering a deux temps : <code>create-vpc-peering-connection</code> (côté demandeur) puis <code>accept-vpc-peering-connection</code> (côté accepteur). Même compte, même région : tu fais les deux.',
    'Récupère les tables avec un filtre de tag : <code>aws ec2 describe-route-tables --filters Name=tag:Name,Values=prod-priv --query \'RouteTables[0].RouteTableId\' --output text</code>. Il faut une route dans chaque VPC.',
    'Options DNS : <code>aws ec2 modify-vpc-peering-connection-options --vpc-peering-connection-id $PCX --requester-peering-connection-options AllowDnsResolutionFromRemoteVpc=true --accepter-peering-connection-options AllowDnsResolutionFromRemoteVpc=true</code>.',
    'Deux chemins à analyser : source <code>billet-app01</code> → destination <code>ad-dc-aws01</code>, puis source <code>dev-ci01</code> → destination <code>billet-app01</code>. N\'ajoute surtout pas de route 10.20.0.0/16 côté dev : elle ne fonctionnerait pas et masquerait la leçon.',
  ],
  solution: { 'adm-ql01': `PROD=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-prod --query 'Vpcs[0].VpcId' --output text)
SHARED=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-shared --query 'Vpcs[0].VpcId' --output text)
aws ec2 describe-vpc-peering-connections --query 'VpcPeeringConnections[].[Tags[0].Value,Status.Code,RequesterVpcInfo.CidrBlock,AccepterVpcInfo.CidrBlock]' --output table
PCX=$(aws ec2 create-vpc-peering-connection --vpc-id $PROD --peer-vpc-id $SHARED --tag-specifications 'ResourceType=vpc-peering-connection,Tags=[{Key=Name,Value=pcx-prod-shared}]' --query VpcPeeringConnection.VpcPeeringConnectionId --output text)
aws ec2 accept-vpc-peering-connection --vpc-peering-connection-id $PCX
aws ec2 modify-vpc-peering-connection-options --vpc-peering-connection-id $PCX --requester-peering-connection-options AllowDnsResolutionFromRemoteVpc=true --accepter-peering-connection-options AllowDnsResolutionFromRemoteVpc=true
RTPRIV=$(aws ec2 describe-route-tables --filters Name=tag:Name,Values=prod-priv --query 'RouteTables[0].RouteTableId' --output text)
RTSH=$(aws ec2 describe-route-tables --filters Name=tag:Name,Values=shared-priv --query 'RouteTables[0].RouteTableId' --output text)
aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16 --vpc-peering-connection-id $PCX
aws ec2 create-route --route-table-id $RTSH --destination-cidr-block 10.20.0.0/16 --vpc-peering-connection-id $PCX
APP=$(aws ec2 describe-instances --filters Name=tag:Name,Values=billet-app01 --query 'Reservations[0].Instances[0].InstanceId' --output text)
DC=$(aws ec2 describe-instances --filters Name=tag:Name,Values=ad-dc-aws01 --query 'Reservations[0].Instances[0].InstanceId' --output text)
CI=$(aws ec2 describe-instances --filters Name=tag:Name,Values=dev-ci01 --query 'Reservations[0].Instances[0].InstanceId' --output text)
P1=$(aws ec2 create-network-insights-path --source $APP --destination $DC --protocol tcp --destination-port 389 --query NetworkInsightsPath.NetworkInsightsPathId --output text)
aws ec2 start-network-insights-analysis --network-insights-path-id $P1
P2=$(aws ec2 create-network-insights-path --source $CI --destination $APP --protocol tcp --destination-port 443 --query NetworkInsightsPath.NetworkInsightsPathId --output text)
aws ec2 start-network-insights-analysis --network-insights-path-id $P2
aws ec2 describe-network-insights-analyses --query 'NetworkInsightsAnalyses[].[NetworkInsightsPathId,NetworkPathFound]' --output table` },
},
// ------------------------------------------------------------------ 3
{
  id: 'cloudnet-3', n: 3, title: 'Transit Gateway : un hub et des domaines de routage', level: 'Intermédiaire', mins: 35,
  routers: { 'adm-ql01': {} }, firstWindow: 't:adm-ql01',
  brief: `<p>Trois VPC, deux peerings, et le siège qui arrive bientôt : le maillage ne tiendra pas. Tu poses un <b>Transit Gateway</b> <code>tgw-aurora</code> (ASN 64512) qui deviendra le cœur du réseau cloud.</p>
<p>Exigence de sécurité de Karim : <b>le dev ne voit jamais la prod</b>, mais tout le monde voit les services partagés. Tu construis donc trois domaines de routage :</p>
<ul><li><code>tgw-rt-prod</code> (associée à prod) : apprend shared ;</li><li><code>tgw-rt-dev</code> (associée à dev) : apprend shared ;</li><li><code>tgw-rt-shared</code> (associée à shared) : apprend prod et dev.</li></ul>
<p>Pour que ce soit toi qui décides, <b>désactive l'association et la propagation par défaut</b>. Chaque VPC envoie 10.0.0.0/8 vers le TGW depuis sa table privée. Enfin, supprime le peering prod–shared devenu redondant… sans laisser de route orpheline.</p>`,
  objectives: [
    { t: 'TGW disponible, ASN 64512, association et propagation par défaut désactivées', c: (L, X) => { const t = X.tgw(L); return !!t && t.Options.AmazonSideAsn === 64512 && t.Options.DefaultRouteTableAssociation === 'disable' && t.Options.DefaultRouteTablePropagation === 'disable'; } },
    { t: 'Trois attachements VPC disponibles (prod, shared, dev), chacun avec un sous-réseau dans 2 AZ', c: (L, X) => ['10.20.0.0/16', '10.30.0.0/16', '10.40.0.0/16'].every(c => { const a = X.att(L, c); return !!a && new Set(a._subnets.map(s => (CN.A.byId(L, s) || {}).AvailabilityZone)).size >= 2; }) },
    { t: 'Associations : prod → tgw-rt-prod, dev → tgw-rt-dev, shared → tgw-rt-shared', c: (L, X) => [['10.20.0.0/16', 'tgw-rt-prod'], ['10.40.0.0/16', 'tgw-rt-dev'], ['10.30.0.0/16', 'tgw-rt-shared']].every(([c, n]) => { const a = X.att(L, c), rt = X.trt(L, n); return !!a && !!rt && X.assocOf(L, a) === rt.TransitGatewayRouteTableId; }) },
    { t: 'Propagations : prod et dev n\'apprennent que shared ; shared apprend prod et dev', c: (L, X) => sameSet(propNames(L, X, 'tgw-rt-prod'), ['10.30.0.0/16']) && sameSet(propNames(L, X, 'tgw-rt-dev'), ['10.30.0.0/16']) && sameSet(propNames(L, X, 'tgw-rt-shared'), ['10.20.0.0/16', '10.40.0.0/16']) },
    { t: 'Tables privées de prod, shared et dev : 10.0.0.0/8 → TGW', c: (L, X) => ['10.20.11.0/24', '10.30.1.0/24', '10.40.1.0/24'].every(c => rtHas(L, X.rtbOf(L, c), '10.0.0.0/8', 'TransitGatewayId')) },
    { t: 'billet-app01 ↔ ad-dc-aws01 passe par le TGW ; dev-ci01 joint shared mais jamais la prod', c: (L, X) => { const p = X.path(L, 'billet-app01', '10.30.1.10'); return !!p && p.ok && p.fwd.via.includes('tgw') && X.reach(L, 'dev-ci01', '10.30.1.10') && !X.reach(L, 'dev-ci01', '10.20.11.15'); } },
    { t: 'Peering prod–shared supprimé, aucune route en blackhole dans prod-priv ni shared-priv', c: (L, X) => !L.aws.pcx.some(p => T(p) === 'pcx-prod-shared' && p.Status.Code === 'active') && noBlackhole(L, X, ['10.20.11.0/24', '10.30.1.0/24']) },
  ],
  hints: [
    'Crée le TGW avec ses options en une fois : <code>--options AmazonSideAsn=64512,DefaultRouteTableAssociation=disable,DefaultRouteTablePropagation=disable</code>. Si tu oublies, tous les attachements tomberaient dans une table commune : plus de segmentation.',
    'Un attachement VPC prend un sous-réseau <b>par AZ</b> : <code>--subnet-ids $(aws ec2 describe-subnets --filters Name=tag:Name,Values=prod-priv-a,prod-priv-b --query \'Subnets[].SubnetId\' --output text)</code>.',
    '<b>Association</b> = quelle table consulte le trafic qui <i>entre</i> par cet attachement. <b>Propagation</b> = dans quelle table les préfixes de cet attachement sont <i>appris</i>. Vérifie avec <code>aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_PROD --filters Name=type,Values=propagated</code>.',
    'Supprimer le peering met ses routes en <code>blackhole</code> : <code>aws ec2 delete-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16</code> (et l\'inverse côté shared). Le trafic bascule alors sur 10.0.0.0/8 → TGW.',
  ],
  solution: { 'adm-ql01': `PROD=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-prod --query 'Vpcs[0].VpcId' --output text)
SHARED=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-shared --query 'Vpcs[0].VpcId' --output text)
DEV=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-dev --query 'Vpcs[0].VpcId' --output text)
TGW=$(aws ec2 create-transit-gateway --description "Hub reseau Aurora eu-west-3" --options AmazonSideAsn=64512,DefaultRouteTableAssociation=disable,DefaultRouteTablePropagation=disable,VpnEcmpSupport=enable,DnsSupport=enable --tag-specifications 'ResourceType=transit-gateway,Tags=[{Key=Name,Value=tgw-aurora}]' --query TransitGateway.TransitGatewayId --output text)
A_PROD=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $PROD --subnet-ids $(aws ec2 describe-subnets --filters Name=tag:Name,Values=prod-priv-a,prod-priv-b --query 'Subnets[].SubnetId' --output text) --tag-specifications 'ResourceType=transit-gateway-attachment,Tags=[{Key=Name,Value=att-prod}]' --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)
A_SH=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $SHARED --subnet-ids $(aws ec2 describe-subnets --filters Name=tag:Name,Values=shared-priv-a,shared-priv-b --query 'Subnets[].SubnetId' --output text) --tag-specifications 'ResourceType=transit-gateway-attachment,Tags=[{Key=Name,Value=att-shared}]' --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)
A_DEV=$(aws ec2 create-transit-gateway-vpc-attachment --transit-gateway-id $TGW --vpc-id $DEV --subnet-ids $(aws ec2 describe-subnets --filters Name=tag:Name,Values=dev-priv-a,dev-priv-b --query 'Subnets[].SubnetId' --output text) --tag-specifications 'ResourceType=transit-gateway-attachment,Tags=[{Key=Name,Value=att-dev}]' --query TransitGatewayVpcAttachment.TransitGatewayAttachmentId --output text)
RT_PROD=$(aws ec2 create-transit-gateway-route-table --transit-gateway-id $TGW --tag-specifications 'ResourceType=transit-gateway-route-table,Tags=[{Key=Name,Value=tgw-rt-prod}]' --query TransitGatewayRouteTable.TransitGatewayRouteTableId --output text)
RT_DEV=$(aws ec2 create-transit-gateway-route-table --transit-gateway-id $TGW --tag-specifications 'ResourceType=transit-gateway-route-table,Tags=[{Key=Name,Value=tgw-rt-dev}]' --query TransitGatewayRouteTable.TransitGatewayRouteTableId --output text)
RT_SH=$(aws ec2 create-transit-gateway-route-table --transit-gateway-id $TGW --tag-specifications 'ResourceType=transit-gateway-route-table,Tags=[{Key=Name,Value=tgw-rt-shared}]' --query TransitGatewayRouteTable.TransitGatewayRouteTableId --output text)
aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_PROD
aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_DEV --transit-gateway-attachment-id $A_DEV
aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_SH
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_SH
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_DEV --transit-gateway-attachment-id $A_SH
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_PROD
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_DEV
RTPRIV=$(aws ec2 describe-route-tables --filters Name=tag:Name,Values=prod-priv --query 'RouteTables[0].RouteTableId' --output text)
RTSH=$(aws ec2 describe-route-tables --filters Name=tag:Name,Values=shared-priv --query 'RouteTables[0].RouteTableId' --output text)
RTDEV=$(aws ec2 describe-route-tables --filters Name=tag:Name,Values=dev-priv --query 'RouteTables[0].RouteTableId' --output text)
aws ec2 create-route --route-table-id $RTPRIV --destination-cidr-block 10.0.0.0/8 --transit-gateway-id $TGW
aws ec2 create-route --route-table-id $RTSH --destination-cidr-block 10.0.0.0/8 --transit-gateway-id $TGW
aws ec2 create-route --route-table-id $RTDEV --destination-cidr-block 10.0.0.0/8 --transit-gateway-id $TGW
PCX=$(aws ec2 describe-vpc-peering-connections --filters Name=tag:Name,Values=pcx-prod-shared Name=status-code,Values=active --query 'VpcPeeringConnections[0].VpcPeeringConnectionId' --output text)
aws ec2 delete-vpc-peering-connection --vpc-peering-connection-id $PCX
aws ec2 describe-route-tables --route-table-ids $RTPRIV --query 'RouteTables[0].Routes[?State==\`blackhole\`].DestinationCidrBlock'
aws ec2 delete-route --route-table-id $RTPRIV --destination-cidr-block 10.30.0.0/16
aws ec2 delete-route --route-table-id $RTSH --destination-cidr-block 10.20.0.0/16
aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_PROD --filters Name=type,Values=propagated,static --output table` },
},
// ------------------------------------------------------------------ 4
{
  id: 'cloudnet-4', n: 4, title: 'VPN site à site : IPsec et BGP jusqu\'au siège', level: 'Intermédiaire', mins: 40,
  routers: { 'adm-ql01': {}, 'rt-siege': {} }, solOrder: ['adm-ql01', 'rt-siege'], firstWindow: 't:adm-ql01',
  brief: `<p>Le siège doit atteindre le cloud. Tu montes une connexion <b>VPN site à site</b> entre le Transit Gateway et <code>rt-siege</code> (Catalyst 8300, IOS XE 17.12, IP publique 203.0.113.10, AS 65010).</p>
<p>Côté AWS (<code>adm-ql01</code>) :</p><ul><li>passerelle client (customer gateway) pour 203.0.113.10, ASN 65010 ;</li><li>connexion VPN <b>dynamique (BGP)</b> attachée au TGW, avec des paramètres de tunnel que tu fixes toi-même : 169.254.10.0/30 et 169.254.11.0/30, clés <code>Aurora.vpn1_2026siege</code> et <code>Aurora.vpn2_2026siege</code> ;</li><li>une quatrième table <code>tgw-rt-onprem</code>, associée à l'attachement VPN, qui apprend prod, shared et dev ;</li><li>l'attachement VPN est propagé dans les trois tables des VPC, pour qu'ils connaissent le siège.</li></ul>
<p>Côté siège (<code>rt-siege</code>) : IKEv2 (AES-256, SHA-256, groupe 14), deux interfaces de tunnel <b>VTI</b>, et deux voisins BGP. Le processus BGP 65010 existe déjà (il parle à Azure) : tu l'enrichis, tu ne le recrées pas.</p>
<p>Les adresses publiques des tunnels AWS se lisent dans <code>describe-vpn-connections</code> ; <code>get-vpn-connection-device-sample-configuration</code> te donne même un modèle de configuration IOS XE à adapter.</p>`,
  objectives: [
    { t: 'Passerelle client 203.0.113.10, ASN 65010', c: L => L.aws.cgws.some(c => c.IpAddress === '203.0.113.10' && c.BgpAsn === '65010' && c.State === 'available') },
    { t: 'Connexion VPN dynamique sur le TGW, tunnels 169.254.10.0/30 et 169.254.11.0/30', c: L => { const v = vpnOf(L); return !!v && !v.Options.StaticRoutesOnly && !!v.TransitGatewayId && v.Options.TunnelOptions.map(t => t.TunnelInsideCidr).join() === '169.254.10.0/30,169.254.11.0/30'; } },
    { t: 'Les deux tunnels IPsec sont montés sur rt-siege', c: L => { const v = vpnOf(L); if (!v) return false; const c = CN.compute(L); return v.Options.TunnelOptions.every(t => Object.values(c.ios.tuns).some(x => x.up && x.peer && x.peer.ip === t.OutsideIpAddress)); } },
    { t: 'Deux sessions BGP établies : la télémétrie AWS affiche les deux tunnels UP', c: (L, X) => { const v = vpnOf(L); return !!v && X.vpnTel(L, v).filter(t => t.Status === 'UP').length === 2; } },
    { t: 'tgw-rt-onprem associée au VPN, apprend prod, shared et dev ; le VPN est propagé dans les tables prod, dev et shared', c: (L, X) => { const a = X.attOfType(L, 'vpn'); const ro = X.trt(L, 'tgw-rt-onprem'); return !!a && !!ro && X.assocOf(L, a) === ro.TransitGatewayRouteTableId && ['10.20.0.0/16', '10.30.0.0/16', '10.40.0.0/16'].every(c => propNames(L, X, 'tgw-rt-onprem').includes(c)) && ['tgw-rt-prod', 'tgw-rt-dev', 'tgw-rt-shared'].every(n => X.props(L, n).includes(a)); } },
    { t: 'tgw-rt-prod connaît le siège et le stade (10.10.0.0/16 et 10.12.0.0/16 par le VPN)', c: (L, X) => ['10.10.0.0/16', '10.12.0.0/16'].every(p => { const r = X.tgwRoute(L, 'tgw-rt-prod', p); return !!r && r.rtype === 'vpn' && r.state === 'active'; }) },
    { t: 'rt-siege apprend 10.20.0.0/16 en BGP et joint billet-app01 depuis le LAN (ping source Gi0/2)', c: (L, X) => { const b = X.best(L, '10.20.0.0/16'); return !!b && b.kind === 'aws' && X.ev(L, 'ping', e => e.dst === '10.20.11.15' && e.ok) && X.reach(L, 'adm-ql01', '10.20.11.15'); } },
  ],
  hints: [
    'AWS d\'abord : <code>aws ec2 create-customer-gateway --type ipsec.1 --ip-address 203.0.113.10 --bgp-asn 65010</code>, puis <code>create-vpn-connection</code> avec <code>--options \'{"StaticRoutesOnly":false,"TunnelOptions":[{"TunnelInsideCidr":"169.254.10.0/30","PreSharedKey":"…"},{…}]}\'</code> et <code>aws ec2 wait vpn-connection-available</code>.',
    'L\'attachement VPN est créé automatiquement : retrouve-le avec <code>describe-transit-gateway-attachments --filters Name=resource-type,Values=vpn</code>. Les options par défaut étant désactivées, tu crées <code>tgw-rt-onprem</code>, tu y associes le VPN, tu y propages les trois VPC, puis tu propages le VPN dans les trois tables des VPC. Ne l\'associe pas à <code>tgw-rt-shared</code> : cette table n\'apprend pas shared lui-même, le siège n\'y trouverait pas 10.30.0.0/16.',
    'Sur rt-siege, la chaîne IKEv2 se lit de bas en haut : <code>interface Tunnel1</code> → <code>tunnel protection ipsec profile IPSEC-AWS</code> → <code>set ikev2-profile IKEV2-AWS</code> → <code>keyring local KR-AWS</code> → <code>peer</code> avec <code>address</code> et <code>pre-shared-key</code>. L\'adresse du tunnel est le <b>.2</b> du /30, AWS a le <b>.1</b>.',
    'BGP : <code>router bgp 65010</code>, <code>neighbor 169.254.10.1 remote-as 64512</code> (l\'ASN du TGW), idem pour .11.1, puis <code>address-family ipv4</code> / <code>neighbor … activate</code>. Vérifie avec <code>show ip bgp summary</code> et teste avec <code>ping 10.20.11.15 source GigabitEthernet0/2</code> : sans « source », le ping part de l\'adresse du tunnel, que personne ne connaît.',
  ],
  solution: {
    'adm-ql01': `TGW=$(aws ec2 describe-transit-gateways --filters Name=state,Values=available --query 'TransitGateways[0].TransitGatewayId' --output text)
CGW=$(aws ec2 create-customer-gateway --type ipsec.1 --ip-address 203.0.113.10 --bgp-asn 65010 --device-name rt-siege --tag-specifications 'ResourceType=customer-gateway,Tags=[{Key=Name,Value=cgw-siege}]' --query CustomerGateway.CustomerGatewayId --output text)
VPN=$(aws ec2 create-vpn-connection --type ipsec.1 --customer-gateway-id $CGW --transit-gateway-id $TGW --options '{"StaticRoutesOnly":false,"TunnelOptions":[{"TunnelInsideCidr":"169.254.10.0/30","PreSharedKey":"Aurora.vpn1_2026siege"},{"TunnelInsideCidr":"169.254.11.0/30","PreSharedKey":"Aurora.vpn2_2026siege"}]}' --tag-specifications 'ResourceType=vpn-connection,Tags=[{Key=Name,Value=vpn-siege}]' --query VpnConnection.VpnConnectionId --output text)
aws ec2 wait vpn-connection-available --vpn-connection-ids $VPN
aws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].Options.TunnelOptions[].[OutsideIpAddress,TunnelInsideCidr]' --output table
A_VPN=$(aws ec2 describe-transit-gateway-attachments --filters Name=resource-type,Values=vpn Name=resource-id,Values=$VPN --query 'TransitGatewayAttachments[0].TransitGatewayAttachmentId' --output text)
RT_PROD=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-prod --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
RT_DEV=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-dev --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
RT_SH=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-shared --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
RT_ONP=$(aws ec2 create-transit-gateway-route-table --transit-gateway-id $TGW --tag-specifications 'ResourceType=transit-gateway-route-table,Tags=[{Key=Name,Value=tgw-rt-onprem}]' --query TransitGatewayRouteTable.TransitGatewayRouteTableId --output text)
aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_ONP --transit-gateway-attachment-id $A_VPN
for A in $(aws ec2 describe-transit-gateway-attachments --filters Name=resource-type,Values=vpc --query 'TransitGatewayAttachments[].TransitGatewayAttachmentId' --output text); do aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_ONP --transit-gateway-attachment-id $A; done
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_VPN
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_DEV --transit-gateway-attachment-id $A_VPN
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_VPN
aws ec2 get-vpn-connection-device-sample-configuration --vpn-connection-id $VPN --vpn-connection-device-type-id 9005b6c1 --query VpnConnectionDeviceSampleConfiguration --output text | grep -E "address|pre-shared-key|neighbor"`,
    'rt-siege': VPN_IOS,
  },
},
// ------------------------------------------------------------------ 5
{
  id: 'cloudnet-5', n: 5, title: 'Direct Connect en principal, VPN en secours', level: 'Avancé', mins: 40,
  routers: { 'adm-ql01': {}, 'rt-siege': {} }, solOrder: ['adm-ql01', 'rt-siege'], firstWindow: 't:adm-ql01',
  brief: `<p>Ondalis a livré une <b>connexion hébergée Direct Connect</b> de 1 Gbit/s à Equinix PA3 : <code>dxcon-fgq3e2a1</code>, VLAN imposé <b>310</b>, remise sur le port <code>GigabitEthernet0/1</code> de rt-siege. Le VPN restera en <b>secours</b>.</p>
<ul><li>crée la passerelle Direct Connect <code>dxgw-aurora</code> (ASN <b>64600</b>, différent de celui du TGW) ;</li>
<li>crée l'interface virtuelle de <b>transit</b> <code>tvif-aurora-siege</code> : VLAN 310, ASN client 65010, MTU 8500, clé MD5 <code>Aurora-DX-md5-2026</code>, 169.254.100.1/30 côté AWS et .2 côté siège ;</li>
<li>associe la passerelle au TGW en n'autorisant <b>que</b> 10.20.0.0/16 et 10.30.0.0/16 (le dev reste sur le VPN) ;</li>
<li>associe l'attachement Direct Connect à <code>tgw-rt-onprem</code>, comme le VPN, et propage-le dans les tables prod et shared ;</li>
<li>sur rt-siege : sous-interface 802.1Q, voisin BGP authentifié, et une <code>route-map</code> qui donne une <i>local-preference</i> de 200 aux routes reçues par DX.</li></ul>
<p>Côté AWS, rien à régler : un Transit Gateway préfère d'office une route propagée par Direct Connect à la même route propagée par VPN.</p>`,
  objectives: [
    { t: 'Passerelle Direct Connect dxgw-aurora, ASN 64600, disponible', c: L => L.dx.gws.some(g => g.directConnectGatewayName === 'dxgw-aurora' && g.amazonSideAsn === 64600 && g.directConnectGatewayState === 'available') },
    { t: 'VIF de transit sur dxcon-fgq3e2a1, VLAN 310, session BGP « up »', c: (L, X) => { const v = X.vif(L); return !!v && v.virtualInterfaceType === 'transit' && v.vlan === 310 && v.connectionId === 'dxcon-fgq3e2a1' && X.vifUp(L, v); } },
    { t: 'Association au TGW avec exactement 10.20.0.0/16 et 10.30.0.0/16 en préfixes autorisés', c: L => { const a = L.dx.assocs.find(x => x.associationState === 'associated'); return !!a && sameSet(a.allowedPrefixesToDirectConnectGateway.map(x => x.cidr), ['10.20.0.0/16', '10.30.0.0/16']); } },
    { t: 'Attachement Direct Connect associé à tgw-rt-onprem et propagé dans tgw-rt-prod et tgw-rt-shared', c: (L, X) => { const a = X.attOfType(L, 'direct-connect-gateway'); const rs = X.trt(L, 'tgw-rt-onprem'); return !!a && !!rs && X.assocOf(L, a) === rs.TransitGatewayRouteTableId && X.props(L, 'tgw-rt-prod').includes(a) && X.props(L, 'tgw-rt-shared').includes(a); } },
    { t: 'tgw-rt-prod : 10.10.0.0/16 passe par Direct Connect, le VPN reste en alternative', c: (L, X) => { const r = X.tgwRoute(L, 'tgw-rt-prod', '10.10.0.0/16'); return !!r && r.rtype === 'direct-connect-gateway' && r.alts.length > 0; } },
    { t: 'rt-siege : meilleur chemin vers 10.20.0.0/16 via 169.254.100.1 (local-pref 200), sessions VPN toujours établies', c: (L, X) => { const b = X.best(L, '10.20.0.0/16'); return !!b && b.nh === '169.254.100.1' && b.lp === 200 && X.nbr(L, '169.254.10.1') === 'Established' && X.nbr(L, '169.254.11.1') === 'Established'; } },
    { t: 'traceroute depuis rt-siege (source Gi0/2) vers billet-app01 : le chemin emprunte Direct Connect', c: (L, X) => X.ev(L, 'traceroute', e => e.dst === '10.20.11.15' && e.ok && e.via.includes('dx')) },
  ],
  hints: [
    'Ordre : <code>aws directconnect create-direct-connect-gateway --direct-connect-gateway-name dxgw-aurora --amazon-side-asn 64600</code>, puis <code>create-transit-virtual-interface --connection-id dxcon-fgq3e2a1 --new-transit-virtual-interface "virtualInterfaceName=…,vlan=310,asn=65010,…,directConnectGatewayId=$DXGW"</code>.',
    'L\'association prend les préfixes un par un : <code>--add-allowed-prefixes-to-direct-connect-gateway cidr=10.20.0.0/16 cidr=10.30.0.0/16</code>. Ce sont <b>les préfixes que le siège apprendra</b> par DX : un agrégat trop large ferait perdre DX face aux /16 du VPN.',
    'L\'attachement de type <code>direct-connect-gateway</code> apparaît dans <code>describe-transit-gateway-attachments</code> : associe-le à <code>tgw-rt-onprem</code> et propage-le dans prod et shared.',
    'rt-siege : <code>interface GigabitEthernet0/1.310</code>, <code>encapsulation dot1Q 310</code> <b>avant</b> <code>ip address</code> ; <code>ip prefix-list AWS-DX</code> + <code>route-map DX-IN permit 10</code> / <code>set local-preference 200</code> ; <code>neighbor 169.254.100.1 password …</code> et <code>route-map DX-IN in</code> dans l\'address-family.',
  ],
  solution: {
    'adm-ql01': `TGW=$(aws ec2 describe-transit-gateways --filters Name=state,Values=available --query 'TransitGateways[0].TransitGatewayId' --output text)
aws directconnect describe-connections --query 'connections[0].[connectionId,partnerName,vlan,bandwidth,connectionState]' --output text
DXGW=$(aws directconnect create-direct-connect-gateway --direct-connect-gateway-name dxgw-aurora --amazon-side-asn 64600 --query directConnectGateway.directConnectGatewayId --output text)
aws directconnect create-transit-virtual-interface --connection-id dxcon-fgq3e2a1 --new-transit-virtual-interface "virtualInterfaceName=tvif-aurora-siege,vlan=310,asn=65010,mtu=8500,authKey=Aurora-DX-md5-2026,amazonAddress=169.254.100.1/30,customerAddress=169.254.100.2/30,addressFamily=ipv4,directConnectGatewayId=$DXGW"
aws directconnect create-direct-connect-gateway-association --direct-connect-gateway-id $DXGW --gateway-id $TGW --add-allowed-prefixes-to-direct-connect-gateway cidr=10.20.0.0/16 cidr=10.30.0.0/16
aws directconnect describe-direct-connect-gateway-associations --direct-connect-gateway-id $DXGW --query 'directConnectGatewayAssociations[0].[associationState,allowedPrefixesToDirectConnectGateway[].cidr]'
A_DX=$(aws ec2 describe-transit-gateway-attachments --filters Name=resource-type,Values=direct-connect-gateway --query 'TransitGatewayAttachments[0].TransitGatewayAttachmentId' --output text)
RT_PROD=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-prod --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
RT_SH=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-shared --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
RT_ONP=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-onprem --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
aws ec2 associate-transit-gateway-route-table --transit-gateway-route-table-id $RT_ONP --transit-gateway-attachment-id $A_DX
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_PROD --transit-gateway-attachment-id $A_DX
aws ec2 enable-transit-gateway-route-table-propagation --transit-gateway-route-table-id $RT_SH --transit-gateway-attachment-id $A_DX`,
    'rt-siege': `enable
configure terminal
interface GigabitEthernet0/1.310
 description DX Ondalis tvif-aurora-siege
 encapsulation dot1Q 310
 ip address 169.254.100.2 255.255.255.252
ip prefix-list AWS-DX seq 5 permit 10.20.0.0/16
ip prefix-list AWS-DX seq 10 permit 10.30.0.0/16
route-map DX-IN permit 10
 match ip address prefix-list AWS-DX
 set local-preference 200
router bgp 65010
 neighbor 169.254.100.1 remote-as 64600
 neighbor 169.254.100.1 description AWS dxgw-aurora
 neighbor 169.254.100.1 password Aurora-DX-md5-2026
 address-family ipv4
  neighbor 169.254.100.1 activate
  neighbor 169.254.100.1 route-map DX-IN in
 exit-address-family
end
show ip bgp 10.20.0.0
traceroute 10.20.11.15 source GigabitEthernet0/2
write memory`,
  },
},
// ------------------------------------------------------------------ 6
{
  id: 'cloudnet-6', n: 6, title: 'Azure : hub-and-spoke, transit de passerelle et pare-feu', level: 'Avancé', mins: 35,
  routers: { 'adm-ql01': {} }, firstWindow: 't:adm-ql01',
  brief: `<p>Le SIRH d'Aurora est hébergé par un éditeur dans le VNet <code>vnet-rh-frc</code> (10.61.0.0/16, groupe <code>rg-aurora-rh</code>), aujourd'hui <b>isolé</b>. Le hub <code>vnet-hub-frc</code> (10.60.0.0/16, <code>rg-aurora-net</code>) porte la passerelle VPN <code>vpngw-hub</code> (connectée à rt-siege en BGP depuis 2025) et le pare-feu <code>afw-hub</code> (10.60.0.4).</p>
<p>La RSSI exige que <b>tout</b> le trafic sortant du SIRH, y compris vers le siège, traverse le pare-feu. À toi, avec <code>az</code> :</p>
<ul><li>peering hub ↔ SIRH, avec transit de passerelle (le SIRH utilise la passerelle du hub) ;</li>
<li>table <code>rt-rh-app</code> sur <code>snet-app</code> : 0.0.0.0/0 <b>et</b> 10.0.0.0/8 vers le pare-feu, sans propagation des routes BGP ;</li>
<li>table <code>rt-gatewaysubnet</code> sur <code>GatewaySubnet</code> : le retour vers 10.61.0.0/16 repasse par le pare-feu (sinon, flux asymétrique) ;</li>
<li>vérifie les routes effectives de la carte réseau, puis prouve que <code>vm-rh-app01</code> joint <code>SRV-AD01</code>.</li></ul>`,
  objectives: [
    { t: 'Peering hub → SIRH connecté, avec transit de passerelle et trafic transféré autorisés', c: (L, X) => { const p = X.peering(L, 'vnet-hub-frc', 'vnet-rh-frc'); return !!p && p.peeringState === 'Connected' && p.allowGatewayTransit && p.allowForwardedTraffic; } },
    { t: 'Peering SIRH → hub connecté, qui utilise la passerelle distante', c: (L, X) => { const p = X.peering(L, 'vnet-rh-frc', 'vnet-hub-frc'); return !!p && p.peeringState === 'Connected' && p.useRemoteGateways && p.allowForwardedTraffic; } },
    { t: 'snet-app : rt-rh-app (propagation BGP désactivée), 0.0.0.0/0 et 10.0.0.0/8 → appliance 10.60.0.4', c: (L, X) => { const t = X.subnetRt(L, 'vnet-rh-frc', 'snet-app'); return !!t && t.disableBgpRoutePropagation && ['0.0.0.0/0', '10.0.0.0/8'].every(p => t.routes.some(r => r.addressPrefix === p && r.nextHopType === 'VirtualAppliance' && r.nextHopIpAddress === '10.60.0.4')); } },
    { t: 'GatewaySubnet : 10.61.0.0/16 → appliance 10.60.0.4 (retour symétrique)', c: (L, X) => { const t = X.subnetRt(L, 'vnet-hub-frc', 'GatewaySubnet'); return !!t && !t.disableBgpRoutePropagation && t.routes.some(r => r.addressPrefix === '10.61.0.0/16' && r.nextHopType === 'VirtualAppliance' && r.nextHopIpAddress === '10.60.0.4'); } },
    { t: 'rt-siege apprend 10.61.0.0/16 en BGP depuis Azure', c: (L, X) => { const b = X.best(L, '10.61.0.0/16'); return !!b && b.kind === 'azure'; } },
    { t: 'vm-rh-app01 ↔ SRV-AD01 fonctionne, dans les deux sens par le pare-feu (testé depuis la VM)', c: (L, X) => { const p = X.path(L, 'vm-rh-app01', '10.10.1.10'); return !!p && p.ok && p.fwd.fw && p.back.fw && X.ev(L, 'ping', e => e.from === 'vm-rh-app01' && e.ok); } },
    { t: 'Routes effectives de vm-rh-app01-nic consultées', c: (L, X) => X.ev(L, 'eff', e => e.nic === 'vm-rh-app01-nic') },
  ],
  hints: [
    'Les deux VNet sont dans des groupes de ressources différents : passe l\'<b>identifiant complet</b> à <code>--remote-vnet</code>, par exemple <code>RH=$(az network vnet show -g rg-aurora-rh -n vnet-rh-frc --query id -o tsv)</code>.',
    'Ordre imposé par Azure : d\'abord le peering côté hub avec <code>--allow-gateway-transit true</code>, ensuite le côté SIRH avec <code>--use-remote-gateways true</code>. Dans l\'autre ordre, la création est refusée.',
    'Pourquoi 10.0.0.0/8 en plus de 0.0.0.0/0 ? Azure crée des routes système 10.0.0.0/8 de type <b>None</b> (le paquet est jeté) : plus spécifiques que 0.0.0.0/0, elles gagneraient. Et sans <code>--disable-bgp-route-propagation true</code>, les /16 du siège appris en BGP contourneraient le pare-feu.',
    'Contrôle : <code>az network nic show-effective-route-table -g rg-aurora-rh -n vm-rh-app01-nic -o table</code>, <code>az network watcher show-next-hop …</code> et <code>az vm run-command invoke -g rg-aurora-rh -n vm-rh-app01 --command-id RunShellScript --scripts "ping -c 3 10.10.1.10"</code>.',
  ],
  solution: { 'adm-ql01': `HUB=$(az network vnet show -g rg-aurora-net -n vnet-hub-frc --query id -o tsv)
RH=$(az network vnet show -g rg-aurora-rh -n vnet-rh-frc --query id -o tsv)
az network vnet-gateway list-learned-routes -g rg-aurora-net -n vpngw-hub -o table
az network vnet peering create -g rg-aurora-net -n peer-hub-to-rh --vnet-name vnet-hub-frc --remote-vnet $RH --allow-vnet-access true --allow-forwarded-traffic true --allow-gateway-transit true
az network vnet peering create -g rg-aurora-rh -n peer-rh-to-hub --vnet-name vnet-rh-frc --remote-vnet $HUB --allow-vnet-access true --allow-forwarded-traffic true --use-remote-gateways true
az network route-table create -g rg-aurora-rh -n rt-rh-app --disable-bgp-route-propagation true
az network route-table route create -g rg-aurora-rh --route-table-name rt-rh-app -n defaut-via-afw --address-prefix 0.0.0.0/0 --next-hop-type VirtualAppliance --next-hop-ip-address 10.60.0.4
az network route-table route create -g rg-aurora-rh --route-table-name rt-rh-app -n prive-via-afw --address-prefix 10.0.0.0/8 --next-hop-type VirtualAppliance --next-hop-ip-address 10.60.0.4
az network vnet subnet update -g rg-aurora-rh --vnet-name vnet-rh-frc -n snet-app --route-table rt-rh-app
az network route-table create -g rg-aurora-net -n rt-gatewaysubnet
az network route-table route create -g rg-aurora-net --route-table-name rt-gatewaysubnet -n rh-via-afw --address-prefix 10.61.0.0/16 --next-hop-type VirtualAppliance --next-hop-ip-address 10.60.0.4
az network vnet subnet update -g rg-aurora-net --vnet-name vnet-hub-frc -n GatewaySubnet --route-table rt-gatewaysubnet
az network nic show-effective-route-table -g rg-aurora-rh -n vm-rh-app01-nic -o table
az network watcher show-next-hop -g rg-aurora-rh --vm vm-rh-app01 --source-ip 10.61.1.4 --dest-ip 10.10.1.10
az vm run-command invoke -g rg-aurora-rh -n vm-rh-app01 --command-id RunShellScript --scripts "ping -c 3 10.10.1.10" --query 'value[0].message' -o tsv` },
},
// ------------------------------------------------------------------ 7
{
  id: 'cloudnet-7', n: 7, title: 'DNS hybride : Route 53 Resolver dans les deux sens', level: 'Avancé', mins: 35,
  routers: { 'adm-ql01': {} }, firstWindow: 't:adm-ql01',
  brief: `<p>Le réseau passe, les noms pas encore. Deux besoins :</p>
<ul><li><b>du siège vers AWS</b> : les postes doivent résoudre <code>billetterie.aws.aurora-sport.fr</code> (10.20.11.15). Sofiane a déjà configuré sur SRV-AD01 et SRV-AD02 un <b>redirecteur conditionnel</b> <code>aws.aurora-sport.fr</code> vers <b>10.30.1.53</b> et <b>10.30.2.53</b> ;</li>
<li><b>d'AWS vers le siège</b> : la billetterie doit résoudre <code>srv-ad01.aurora.local</code> pour joindre l'annuaire.</li></ul>
<p>Construis :</p><ul><li>la zone hébergée <b>privée</b> <code>aws.aurora-sport.fr</code>, associée à prod et à shared, avec l'enregistrement de la billetterie ;</li>
<li>le groupe de sécurité <code>sg-r53-resolver</code> (DNS en UDP <b>et</b> TCP depuis 10.10.0.0/16) ;</li>
<li>un point de terminaison <b>entrant</b> dans shared (10.30.1.53 et 10.30.2.53), un point de terminaison <b>sortant</b> (10.30.1.54 et 10.30.2.54) ;</li>
<li>une règle de transfert <code>aurora.local</code> vers 10.10.1.10 et 10.10.1.11, associée à prod et à shared ;</li>
<li>et les deux preuves : <code>dig</code> depuis adm-ql01, <code>dig</code> depuis billet-app01 (par <code>ssh</code>).</li></ul>`,
  objectives: [
    { t: 'Zone privée aws.aurora-sport.fr associée aux VPC prod et shared', c: (L, X) => { const z = L.r53.zones.find(x => x.Name === 'aws.aurora-sport.fr.' && x.Config.PrivateZone); const p = X.vpc(L, '10.20.0.0/16'), s = X.vpc(L, '10.30.0.0/16'); return !!z && !!p && !!s && z._vpcs.some(v => v.VPCId === p.VpcId) && z._vpcs.some(v => v.VPCId === s.VpcId); } },
    { t: 'Enregistrement A billetterie.aws.aurora-sport.fr → 10.20.11.15', c: L => L.r53.zones.some(z => z._rr.some(r => r.Name === 'billetterie.aws.aurora-sport.fr.' && r.Type === 'A' && r.ResourceRecords.some(x => x.Value === '10.20.11.15'))) },
    { t: 'sg-r53-resolver autorise le DNS en UDP et en TCP depuis 10.10.0.0/16', c: L => { const g = L.aws.sgs.find(x => x.GroupName === 'sg-r53-resolver'); return !!g && sgOpen(L, g.GroupId, 'udp', 53, '10.10.0.0/16') && sgOpen(L, g.GroupId, 'tcp', 53, '10.10.0.0/16'); } },
    { t: 'Point de terminaison entrant opérationnel dans shared : 10.30.1.53 et 10.30.2.53 (deux AZ)', c: (L, X) => { const s = X.vpc(L, '10.30.0.0/16'); const e = L.r53.eps.find(x => x.Direction === 'INBOUND' && x.Status === 'OPERATIONAL'); return !!e && !!s && e.HostVPCId === s.VpcId && sameSet(e._ips.map(i => i.Ip), ['10.30.1.53', '10.30.2.53']); } },
    { t: 'Règle FORWARD aurora.local → 10.10.1.10 et 10.10.1.11 via un point sortant, associée à prod et shared', c: (L, X) => { const r = L.r53.rules.find(x => x.DomainName === 'aurora.local.' && x.RuleType === 'FORWARD'); if (!r) return false; const ep = L.r53.eps.find(e => e.Id === r.ResolverEndpointId); const ids = ['10.20.0.0/16', '10.30.0.0/16'].map(c => (X.vpc(L, c) || {}).VpcId); return !!ep && ep.Direction === 'OUTBOUND' && ep.Status === 'OPERATIONAL' && sameSet(r.TargetIps.map(t => t.Ip), ['10.10.1.10', '10.10.1.11']) && ids.every(id => L.r53.rassoc.some(a => a.ResolverRuleId === r.Id && a.VPCId === id && a.Status === 'COMPLETE')); } },
    { t: 'Depuis adm-ql01, billetterie.aws.aurora-sport.fr se résout en 10.20.11.15', c: (L, X) => X.ev(L, 'dig', e => e.from === 'adm-ql01' && e.name === 'billetterie.aws.aurora-sport.fr' && e.ok && e.ips.includes('10.20.11.15')) && X.dns(L, 'adm-ql01', 'billetterie.aws.aurora-sport.fr').ok },
    { t: 'Depuis billet-app01, srv-ad01.aurora.local se résout en 10.10.1.10', c: (L, X) => X.ev(L, 'dig', e => e.from === 'billet-app01' && e.name === 'srv-ad01.aurora.local' && e.ok) && X.dns(L, 'billet-app01', 'srv-ad01.aurora.local').ok },
  ],
  hints: [
    'Zone privée : <code>aws route53 create-hosted-zone --name aws.aurora-sport.fr --caller-reference … --vpc VPCRegion=eu-west-3,VPCId=$PROD --hosted-zone-config PrivateZone=true</code>, puis <code>associate-vpc-with-hosted-zone</code> pour shared. Le point entrant répond avec les zones <b>associées à son VPC</b>.',
    'L\'enregistrement passe par un lot de changements JSON : <code>aws route53 change-resource-record-sets --hosted-zone-id $ZID --change-batch \'{"Changes":[{"Action":"UPSERT","ResourceRecordSet":{…}}]}\'</code>.',
    'Points de terminaison : <code>aws route53resolver create-resolver-endpoint --direction INBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.53 SubnetId=$SB,Ip=10.30.2.53 …</code> (au moins deux adresses, idéalement dans deux AZ). Même chose en OUTBOUND.',
    'Règle : <code>create-resolver-rule --rule-type FORWARD --domain-name aurora.local --resolver-endpoint-id $OUT --target-ips "Ip=10.10.1.10,Port=53" "Ip=10.10.1.11,Port=53"</code>, puis <code>associate-resolver-rule</code> par VPC. Preuves : <code>dig billetterie.aws.aurora-sport.fr</code> et <code>ssh ec2-user@10.20.11.15 \'dig +short srv-ad01.aurora.local\'</code>.',
  ],
  solution: { 'adm-ql01': `PROD=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-prod --query 'Vpcs[0].VpcId' --output text)
SHARED=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-shared --query 'Vpcs[0].VpcId' --output text)
ZID=$(aws route53 create-hosted-zone --name aws.aurora-sport.fr --caller-reference phz-aws-aurora-2026-12 --vpc VPCRegion=eu-west-3,VPCId=$PROD --hosted-zone-config Comment="Zone privee AWS Aurora",PrivateZone=true --query HostedZone.Id --output text)
aws route53 associate-vpc-with-hosted-zone --hosted-zone-id $ZID --vpc VPCRegion=eu-west-3,VPCId=$SHARED
aws route53 change-resource-record-sets --hosted-zone-id $ZID --change-batch '{"Changes":[{"Action":"UPSERT","ResourceRecordSet":{"Name":"billetterie.aws.aurora-sport.fr","Type":"A","TTL":300,"ResourceRecords":[{"Value":"10.20.11.15"}]}}]}'
SG=$(aws ec2 create-security-group --group-name sg-r53-resolver --description "Route 53 Resolver - DNS hybride" --vpc-id $SHARED --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SG --protocol udp --port 53 --cidr 10.10.0.0/16
aws ec2 authorize-security-group-ingress --group-id $SG --protocol tcp --port 53 --cidr 10.10.0.0/16
SA=$(aws ec2 describe-subnets --filters Name=tag:Name,Values=shared-priv-a --query 'Subnets[0].SubnetId' --output text)
SB=$(aws ec2 describe-subnets --filters Name=tag:Name,Values=shared-priv-b --query 'Subnets[0].SubnetId' --output text)
IN=$(aws route53resolver create-resolver-endpoint --creator-request-id rslvr-in-aurora-2026-12 --name inbound-siege --direction INBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.53 SubnetId=$SB,Ip=10.30.2.53 --query ResolverEndpoint.Id --output text)
OUT=$(aws route53resolver create-resolver-endpoint --creator-request-id rslvr-out-aurora-2026-12 --name outbound-siege --direction OUTBOUND --security-group-ids $SG --ip-addresses SubnetId=$SA,Ip=10.30.1.54 SubnetId=$SB,Ip=10.30.2.54 --query ResolverEndpoint.Id --output text)
RULE=$(aws route53resolver create-resolver-rule --creator-request-id fwd-aurora-local-2026-12 --name fwd-aurora-local --rule-type FORWARD --domain-name aurora.local --resolver-endpoint-id $OUT --target-ips "Ip=10.10.1.10,Port=53" "Ip=10.10.1.11,Port=53" --query ResolverRule.Id --output text)
aws route53resolver associate-resolver-rule --resolver-rule-id $RULE --vpc-id $PROD --name fwd-aurora-local-prod
aws route53resolver associate-resolver-rule --resolver-rule-id $RULE --vpc-id $SHARED --name fwd-aurora-local-shared
aws route53resolver list-resolver-endpoints --query 'ResolverEndpoints[].[Name,Direction,Status,IpAddressCount]' --output table
dig billetterie.aws.aurora-sport.fr
ssh ec2-user@10.20.11.15 'dig +short srv-ad01.aurora.local'` },
},
// ------------------------------------------------------------------ 8
{
  id: 'cloudnet-8', n: 8, title: 'Boss : le vendredi où tout a lâché un peu', level: 'Avancé', mins: 45,
  routers: { 'adm-ql01': {}, 'rt-siege': {} }, solOrder: ['adm-ql01', 'rt-siege'], firstWindow: 't:rt-siege',
  brief: `<p>Vendredi 11 décembre 2026, 18 h 40, veille du derby. Plusieurs interventions « mineures » ont eu lieu cette semaine, et les symptômes s'accumulent :</p>
<ul><li>la supervision signale que <b>le VPN n'a plus qu'un tunnel</b> (la redondance est perdue) ;</li>
<li>les caisses du stade (10.12.0.0/16) ne joignent plus la billetterie, alors que le siège y arrive ;</li>
<li>Ondalis a « simplifié » les préfixes autorisés sur Direct Connect, et depuis, plus rien ne semble passer par DX ;</li>
<li>le SIRH sur Azure ne répond plus depuis le siège ;</li>
<li>la billetterie ne résout plus <code>srv-ad01.aurora.local</code>.</li></ul>
<p>Diagnostique et corrige <b>chaque cause</b>, au terminal, sans rien casser d'autre : le dev doit rester isolé de la prod. Termine par un <code>traceroute</code> depuis rt-siege vers billet-app01 qui prouve que DX porte de nouveau le trafic.</p>`,
  inject: {
    'rt-siege': 'enable\nconfigure terminal\nrouter bgp 65010\n neighbor 169.254.11.1 remote-as 64521\nend',
    'adm-ql01': `RTP=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-prod --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
aws ec2 create-transit-gateway-route --transit-gateway-route-table-id $RTP --destination-cidr-block 10.12.0.0/16 --blackhole
AS=$(aws directconnect describe-direct-connect-gateway-associations --direct-connect-gateway-id $(aws directconnect describe-direct-connect-gateways --query 'directConnectGateways[0].directConnectGatewayId' --output text) --query 'directConnectGatewayAssociations[0].associationId' --output text)
aws directconnect update-direct-connect-gateway-association --association-id $AS --add-allowed-prefixes-to-direct-connect-gateway cidr=10.16.0.0/12 --remove-allowed-prefixes-to-direct-connect-gateway cidr=10.20.0.0/16 cidr=10.30.0.0/16
az network vnet peering update -g rg-aurora-rh --vnet-name vnet-rh-frc -n peer-rh-to-hub --set useRemoteGateways=false
P=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-prod --query 'Vpcs[0].VpcId' --output text)
aws route53resolver disassociate-resolver-rule --vpc-id $P --resolver-rule-id $(aws route53resolver list-resolver-rules --query "ResolverRules[?Name=='fwd-aurora-local'].Id" --output text)`,
  },
  objectives: [
    { t: 'Redondance VPN rétablie : les deux tunnels UP avec BGP établi', c: (L, X) => { const v = vpnOf(L); return !!v && X.vpnTel(L, v).filter(t => t.Status === 'UP').length === 2 && X.nbr(L, '169.254.11.1') === 'Established'; } },
    { t: 'La billetterie joint de nouveau les caisses du stade (plus de blackhole dans tgw-rt-prod)', c: (L, X) => { const rt = X.trt(L, 'tgw-rt-prod'); return !!rt && !(CN.compute(L).tgw[rt.TransitGatewayRouteTableId] || []).some(r => r.state === 'blackhole') && X.reach(L, 'billet-app01', '10.12.1.20'); } },
    { t: 'Préfixes autorisés DX corrigés (10.20.0.0/16 et 10.30.0.0/16) : rt-siege repasse par DX pour 10.20.0.0/16', c: (L, X) => { const a = L.dx.assocs[0]; const b = X.best(L, '10.20.0.0/16'); return !!a && sameSet(a.allowedPrefixesToDirectConnectGateway.map(x => x.cidr), ['10.20.0.0/16', '10.30.0.0/16']) && !!b && b.nh === '169.254.100.1'; } },
    { t: 'SIRH de nouveau joignable : vm-rh-app01 ↔ SRV-AD01 par le pare-feu', c: (L, X) => { const p = X.path(L, 'vm-rh-app01', '10.10.1.10'); return !!p && p.ok && p.fwd.fw && p.back.fw; } },
    { t: 'billet-app01 résout de nouveau srv-ad01.aurora.local', c: (L, X) => X.dns(L, 'billet-app01', 'srv-ad01.aurora.local').ok },
    { t: 'Rien n\'est cassé : dev-ci01 ne joint toujours pas la prod, mais joint shared', c: (L, X) => !X.reach(L, 'dev-ci01', '10.20.11.15') && X.reach(L, 'dev-ci01', '10.30.1.10') },
    { t: 'Preuve finale : traceroute depuis rt-siege (source Gi0/2) vers billet-app01 par Direct Connect, après correction', c: (L, X) => X.ev(L, 'traceroute', e => e.dst === '10.20.11.15' && e.ok && e.via.includes('dx')) && X.best(L, '10.20.0.0/16') && X.best(L, '10.20.0.0/16').nh === '169.254.100.1' },
  ],
  hints: [
    'Commence par l\'état global : sur rt-siege, <code>show ip bgp summary</code> et <code>show logging | include BGP</code> ; sur adm-ql01, la télémétrie <code>describe-vpn-connections --query \'VpnConnections[0].VgwTelemetry\'</code>. Un message <code>peer in wrong AS</code> désigne une erreur de <code>remote-as</code>.',
    'Stade injoignable depuis la prod seulement : regarde la table du TGW associée à la prod avec <code>search-transit-gateway-routes --filters Name=state,Values=active,blackhole</code>. Une route statique gagne toujours sur une route propagée, même en blackhole.',
    'DX : un agrégat 10.16.0.0/12 perd face aux /16 appris par le VPN, quelle que soit la local-preference (préfixe le plus long d\'abord). Corrige avec <code>aws directconnect update-direct-connect-gateway-association</code> (ajout et retrait de préfixes).',
    'Azure : <code>az network vnet peering show … --query useRemoteGateways</code>, puis <code>--set useRemoteGateways=true</code>. DNS : <code>aws route53resolver list-resolver-rule-associations</code> montre qu\'une association a disparu ; réassocie la règle à la prod.',
  ],
  solution: {
    'adm-ql01': `VPN=$(aws ec2 describe-vpn-connections --filters Name=state,Values=available --query 'VpnConnections[0].VpnConnectionId' --output text)
aws ec2 describe-vpn-connections --vpn-connection-ids $VPN --query 'VpnConnections[0].VgwTelemetry[].[OutsideIpAddress,Status,StatusMessage]' --output table
RT_PROD=$(aws ec2 describe-transit-gateway-route-tables --filters Name=tag:Name,Values=tgw-rt-prod --query 'TransitGatewayRouteTables[0].TransitGatewayRouteTableId' --output text)
aws ec2 search-transit-gateway-routes --transit-gateway-route-table-id $RT_PROD --filters Name=state,Values=active,blackhole --output table
aws ec2 delete-transit-gateway-route --transit-gateway-route-table-id $RT_PROD --destination-cidr-block 10.12.0.0/16
DXGW=$(aws directconnect describe-direct-connect-gateways --query 'directConnectGateways[0].directConnectGatewayId' --output text)
ASSOC=$(aws directconnect describe-direct-connect-gateway-associations --direct-connect-gateway-id $DXGW --query 'directConnectGatewayAssociations[0].associationId' --output text)
aws directconnect describe-direct-connect-gateway-associations --direct-connect-gateway-id $DXGW --query 'directConnectGatewayAssociations[0].allowedPrefixesToDirectConnectGateway'
aws directconnect update-direct-connect-gateway-association --association-id $ASSOC --add-allowed-prefixes-to-direct-connect-gateway cidr=10.20.0.0/16 cidr=10.30.0.0/16 --remove-allowed-prefixes-to-direct-connect-gateway cidr=10.16.0.0/12
az network vnet peering show -g rg-aurora-rh --vnet-name vnet-rh-frc -n peer-rh-to-hub --query '{etat:peeringState,passerelle:useRemoteGateways}'
az network vnet peering update -g rg-aurora-rh --vnet-name vnet-rh-frc -n peer-rh-to-hub --set useRemoteGateways=true
PROD=$(aws ec2 describe-vpcs --filters Name=tag:Name,Values=aurora-prod --query 'Vpcs[0].VpcId' --output text)
aws route53resolver list-resolver-rule-associations --query 'ResolverRuleAssociations[].[Name,VPCId,Status]' --output table
RULE=$(aws route53resolver list-resolver-rules --query "ResolverRules[?Name=='fwd-aurora-local'].Id" --output text)
aws route53resolver associate-resolver-rule --resolver-rule-id $RULE --vpc-id $PROD --name fwd-aurora-local-prod
ssh ec2-user@10.20.11.15 'dig +short srv-ad01.aurora.local'
ssh ec2-user@10.20.11.15 'ping -c 2 10.12.1.20'
az vm run-command invoke -g rg-aurora-rh -n vm-rh-app01 --command-id RunShellScript --scripts "ping -c 2 10.10.1.10" --query 'value[0].message' -o tsv`,
    'rt-siege': `enable
show ip bgp summary
show logging | include BGP
configure terminal
router bgp 65010
 neighbor 169.254.11.1 remote-as 64512
end
show ip bgp 10.20.0.0
traceroute 10.20.11.15 source GigabitEthernet0/2
write memory`,
  },
},
];
G.LABS = LABS; CN.LABS = LABS; // référence durable pour createLab (G.LABS est supprimé par le chargeur)
})(typeof window !== 'undefined' ? window : globalThis);
