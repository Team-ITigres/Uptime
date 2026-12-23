/* Uptime — cours Catalyst SD-WAN : les 8 missions (G.LABS). Cinq se font entièrement au terminal (WAN Edges et Controllers),
   trois dans la console SD-WAN Manager. Chaque objectif lit l'overlay calculé par sim.js, jamais la frappe. */
(function (G) {
'use strict';
const NS = G.ENSW, { ip2n, n2ip, len2mask, FQDN, ORG, compile } = NS;
const j = (...a) => a.flat().filter(Boolean).join('\n');
const am = c => { const [a, l] = c.split('/'); return `${a} ${n2ip(len2mask(+l))}`; };
const IFN = { inet: 1, mpls: 2, lte: 6 }, COL = { inet: 'biz-internet', mpls: 'mpls', lte: 'lte' };

// ---------------------------------------------------------------- générateur de configuration d'un WAN Edge d'Aurora
// o : { host, sys, site, org, vbond, wan: { inet: { ip, gw, color, enc, tunShut, shut, nogw }, … }, lan: { 10: 'ip/len', … }, adv: { 10: [...] }, stat: [...] }
function edge(o) {
  const w = Object.entries(o.wan), L = ['hostname ' + o.host, 'system', ` system-ip ${o.sys}`, ` site-id ${o.site}`, ` organization-name "${o.org || ORG}"`, ` vbond ${o.vbond || FQDN}`, 'ip name-server 9.9.9.9'];
  for (const v of Object.keys(o.lan)) L.push('vrf definition ' + v, ' description ' + NS.VPNS[v], ' address-family ipv4');
  for (const [k, x] of w) { if (!x.nogw) L.push(`ip route 0.0.0.0 0.0.0.0 ${x.badgw || x.gw}`); L.push(`interface GigabitEthernet${IFN[k]}`, ` description ${{ inet: 'Internet', mpls: 'MPLS Ondalis', lte: 'Boitier 5G' }[k]}`, ' ip address ' + am(x.ip), x.shut ? ' shutdown' : ''); L.push(`interface Tunnel${IFN[k]}`, ` ip unnumbered GigabitEthernet${IFN[k]}`, ` tunnel source GigabitEthernet${IFN[k]}`, ' tunnel mode sdwan', x.tunShut ? ' shutdown' : ''); }
  for (const [v, ip] of Object.entries(o.lan)) L.push(`interface GigabitEthernet${{ 10: 3, 20: 4, 30: 5 }[v]}`, ` description LAN ${NS.VPNS[v]}`, ` vrf forwarding ${(o.vrfOf || {})[v] || v}`, ' ip address ' + am(ip));
  for (const s of o.stat || []) L.push('ip route vrf ' + s);
  L.push('sdwan'); for (const [k, x] of w) L.push(` interface GigabitEthernet${IFN[k]}`, '  tunnel-interface', `   encapsulation ${x.enc || 'ipsec'}`, `   color ${x.color || COL[k] + ' restrict'}`, '   allow-service icmp', '   allow-service sshd');
  L.push(' omp', '  graceful-restart'); for (const [v, a] of Object.entries(o.adv || Object.fromEntries(Object.keys(o.lan).map(v => [v, ['connected']])))) if (a.length) L.push(`  address-family ipv4 vrf ${v}`, ...a.map(x => '   advertise ' + x)); return j(L);
}
const uid = n => `C8K-${n}`;
const DB = {
  'SIEGE-E1': { id: { chassis: uid('5D1F0A77-0E6B-4C52-9A31-6E0C1B7F1001'), serial: '4F1A2B01' }, sys: '10.255.0.1', site: 100, wan: { inet: { ip: '198.51.100.2/29', gw: '198.51.100.1' }, mpls: { ip: '172.16.1.2/30', gw: '172.16.1.1' } }, lan: { 10: '10.1.10.2/24', 20: '10.1.20.2/24' }, perf: { inet: { lat: 6, jit: 2 }, mpls: { lat: 9, jit: 1 } } },
  'SIEGE-E2': { id: { chassis: uid('5D1F0A77-0E6B-4C52-9A31-6E0C1B7F1002'), serial: '4F1A2B02' }, sys: '10.255.0.2', site: 100, wan: { inet: { ip: '198.51.100.3/29', gw: '198.51.100.1' }, mpls: { ip: '172.16.1.6/30', gw: '172.16.1.5' } }, lan: { 10: '10.1.10.3/24', 20: '10.1.20.3/24' }, perf: { inet: { lat: 6, jit: 2 }, mpls: { lat: 9, jit: 1 } } },
  'STADE-E1': { id: { chassis: uid('9B7E2C10-51AD-4F0B-8E44-2A6D90C32001'), serial: '4F1A2B21' }, sys: '10.255.0.21', site: 200, wan: { inet: { ip: '198.51.100.18/29', gw: '198.51.100.17' }, mpls: { ip: '172.16.2.2/30', gw: '172.16.2.1' } }, lan: { 10: '10.2.10.1/24', 20: '10.2.20.1/24', 30: '10.2.30.1/24' }, perf: { inet: { lat: 11, jit: 4 }, mpls: { lat: 8, jit: 1 } } },
  'BOUT-E1': { id: { chassis: uid('C2A90F3E-77D4-4B19-A0C5-11F8E4D73001'), serial: '4F1A2B31' }, sys: '10.255.0.31', site: 300, wan: { inet: { ip: '192.168.1.2/24', gw: '192.168.1.1', nat: 'port-restricted', pub: '203.0.113.131' }, mpls: { ip: '172.16.3.2/30', gw: '172.16.3.1' } }, lan: { 10: '10.3.10.1/24', 20: '10.3.20.1/24', 30: '10.3.30.1/24' }, perf: { inet: { lat: 13, jit: 5 }, mpls: { lat: 10, jit: 2 } } },
  'ENTREPOT-E1': { id: { chassis: uid('E61B4D88-3C0F-4A7D-B2E9-70AA5C194001'), serial: '4F1A2B41' }, sys: '10.255.0.41', site: 400, wan: { inet: { ip: '198.51.100.34/29', gw: '198.51.100.33' }, mpls: { ip: '172.16.4.2/30', gw: '172.16.4.1' } }, lan: { 10: '10.4.10.1/24', 20: '10.4.20.1/24' }, perf: { inet: { lat: 15, jit: 6 }, mpls: { lat: 12, jit: 2 } } },
};
const ROOT = { n: 'root-ca-aurora.pem', s: 1842, ca: true }, FILES = [{ n: 'packages.conf', s: 8611 }, { n: 'c8000v-universalk9.17.15.03a.SPA.bin', s: 838274611 }, { n: 'ciscosdwan_cloud_init.cfg', s: 4127 }];
// Un équipement du monde : valeurs par défaut + retouches de la mission
function mk(n, o = {}) {
  const d = DB[n], wan = {}; for (const [k, x] of Object.entries(d.wan)) if (!(o.only && !o.only.includes(k))) wan[k] = { ...x, ...((o.wan || {})[k] || {}) }; const lan = o.lan || d.lan;
  const links = {}; for (const [k, x] of Object.entries(wan)) links['GigabitEthernet' + IFN[k]] = { net: k === 'mpls' ? 'mpls' : 'inet', gw: x.gw, nat: x.nat || null, pub: x.pub || null, block: x.block || [], perf: { ...(d.perf[k] || { lat: 32, jit: 9 }), ...((o.perf || {})[k] || {}) } }; for (const v of Object.keys(d.lan)) links['GigabitEthernet' + { 10: 3, 20: 4, 30: 5 }[v]] = { lan: 1, net: 'lan' };
  const cfg = o.cfg != null ? o.cfg : edge({ host: n, sys: d.sys, site: d.site, wan, lan, ...o.x }); return { ...d.id, links, cfg, files: [...FILES, ...(o.files || [])], ...o.st };
}
const world = (names, o = {}, more = {}) => () => ({ edges: Object.fromEntries(names.map(n => [n, mk(n, o[n])])), ...more });
// Le siège annonce une route par défaut vers le pare-feu fw01 dans ses deux VPN
const DEF = { stat: ['10 0.0.0.0 0.0.0.0 10.1.10.1', '20 0.0.0.0 0.0.0.0 10.1.20.1'], adv: { 10: ['connected', 'static'], 20: ['connected', 'static'] } };

// ---------------------------------------------------------------- listes et politiques du Manager
const LISTS = { site: { SIEGE: ['100'], SPOKES: ['200', '300', '400'] }, vpn: { METIER: ['10', '20'], BUREAUTIQUE: ['10'] }, app: { TELEPHONIE: ['rtp-audio', 'cisco-phone'] } };
const HUB = { name: 'Aurora-Hub-Spoke', desc: 'Les sites ne parlent qu\'au siège', topo: [{ kind: 'hub', name: 'HUB-SIEGE', vpn: 'METIER', hubs: 'SIEGE', spokes: 'SPOKES' }], aar: [], lists: LISTS, sla: {} };
const DT = `hostname {{hostname}}
system
 system-ip {{system_ip}}
 site-id {{site_id}}
 organization-name "${ORG}"
 vbond ${FQDN}
ip name-server 9.9.9.9
vrf definition 10
 description BUREAUTIQUE
 address-family ipv4
vrf definition 20
 description CAISSES
 address-family ipv4
ip route 0.0.0.0 0.0.0.0 {{inet_gw}}
ip route 0.0.0.0 0.0.0.0 {{mpls_gw}}
interface GigabitEthernet1
 description Internet
 ip address {{inet_ip}}
interface Tunnel1
 ip unnumbered GigabitEthernet1
 tunnel source GigabitEthernet1
 tunnel mode sdwan
interface GigabitEthernet2
 description MPLS Ondalis
 ip address {{mpls_ip}}
interface Tunnel2
 ip unnumbered GigabitEthernet2
 tunnel source GigabitEthernet2
 tunnel mode sdwan
interface GigabitEthernet3
 description LAN BUREAUTIQUE
 vrf forwarding 10
 ip address {{vpn10_ip}}
interface GigabitEthernet4
 description LAN CAISSES
 vrf forwarding 20
 ip address {{vpn20_ip}}
sdwan
 interface GigabitEthernet1
  tunnel-interface
   encapsulation ipsec
   color biz-internet restrict
   allow-service icmp
 interface GigabitEthernet2
  tunnel-interface
   encapsulation ipsec
   color mpls restrict
   allow-service icmp
 omp
  graceful-restart
  address-family ipv4 vrf 10
   advertise connected
  address-family ipv4 vrf 20
   advertise connected`;
const TPL = [{ name: 'DT-C8000v-Double-Lien', desc: 'Site standard : biz-internet et mpls, VPN 10 et 20', model: 'C8000v', text: DT }];
const VARS = { hostname: 'ENTREPOT-E1', system_ip: '10.255.0.41', site_id: '400', inet_ip: '198.51.100.34/29', inet_gw: '198.51.100.33', mpls_ip: '172.16.4.2/30', mpls_gw: '172.16.4.1', vpn10_ip: '10.4.10.1/24', vpn20_ip: '10.4.20.1/24' };
const OLD = { chassis: uid('0D44E7B2-9F18-4C63-8D20-AB3310FE3009'), serial: '4F1A2B39', host: 'BOUT-OLD', model: 'C8000v', valid: 'valid' };
const usedPath = (L, n, dst, app) => { const p = NS.path(L, n, 10, dst, { app }); return p.ok && p.legs[0] ? p.legs[0].tun.map(b => b.a.color) : []; };
const hubActive = L => NS.CTLS.every(k => { const P = L.st.ctl[k].cfg; return NS.applied(P, 200, 'control-policy').some(x => x.endsWith(' out')); });
const noDirect = (L, A) => { const S = ['STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].filter(n => L.st.edges[n]); return S.every(a => S.every(b => a === b || !A.anyBfd(L, a, b))); };
const PLAN = '<p><b>Plan de l\'overlay</b></p><ul><li>SIEGE-E1 : system-ip 10.255.0.1, site 100</li><li>STADE-E1 : 10.255.0.21, site 200</li><li>BOUT-E1 : 10.255.0.31, site 300</li><li>ENTREPOT-E1 : 10.255.0.41, site 400</li><li>Service VPN : 10 BUREAUTIQUE, 20 CAISSES, 30 INVITES ; réseaux 10.S.V.0/24 (S = 1 siège, 2 stade, 3 boutique, 4 entrepôt)</li></ul>';

G.LABS = [
// =================================================================== 1
{ id: 'encsdwan-1', n: 1, title: 'Faire entrer le stade', level: 'Fondation', mins: 25, routers: { 'STADE-E1': {}, 'SIEGE-E1': {} },
  brief: `<p>Le siège et la boutique sont déjà dans l'overlay. Le routeur du <b>stade</b> vient d'être posé : un Catalyst 8000V en mode controller, presque vide. Son LAN (VPN 10) est prêt. À toi de le faire entrer par son lien Internet.</p><ul><li>Nom : <b>STADE-E1</b> ; system-ip <b>10.255.0.21</b> ; site-id <b>200</b></li><li>organization-name <b>Aurora-Sport</b> ; Validator <b>${FQDN}</b></li><li>DNS : 9.9.9.9</li><li>GigabitEthernet1 : <b>198.51.100.18/29</b>, passerelle <b>198.51.100.17</b></li><li>TLOC : <b>Tunnel1</b>, encapsulation ipsec, color <b>biz-internet</b></li></ul><p>Le routeur est virtuel : il s'active avec un numéro de châssis et un jeton (OTP) fournis par le Manager.</p><p>chassis-number <code>${DB['STADE-E1'].id.chassis}</code><br>token <code>7d1c4f0a9be2</code></p>`,
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1'], { 'STADE-E1': { only: ['inet'], st: { active: false, token: '7d1c4f0a9be2' }, cfg: 'hostname Router\nvrf definition 10\n description BUREAUTIQUE\n address-family ipv4\ninterface GigabitEthernet1\n description Internet\ninterface GigabitEthernet3\n description LAN BUREAUTIQUE\n vrf forwarding 10\n ip address 10.2.10.1 255.255.255.0\nsdwan\n omp\n  graceful-restart\n  address-family ipv4 vrf 10\n   advertise connected' }, 'SIEGE-E1': { wan: { inet: { color: 'biz-internet' } } } }),
  objectives: [
    { t: 'Identité validée : system-ip 10.255.0.21, site-id 200, organisation et Validator', c: (L, A) => A.sys(L, 'STADE-E1', 'system-ip') === '10.255.0.21' && A.sys(L, 'STADE-E1', 'site-id') === '200' && A.sys(L, 'STADE-E1', 'organization-name') === ORG && A.sys(L, 'STADE-E1', 'vbond') === FQDN },
    { t: 'TLOC biz-internet en ipsec, portée par GigabitEthernet1 et Tunnel1', c: L => { const t = L.c.ctl['STADE-E1'].T[0]; return !!t && t.color === 'biz-internet' && !!t.encs.ipsec && t.up; } },
    { t: 'Le Validator est joignable et son nom est résolu', c: L => { const c = L.c.ctl['STADE-E1']; return c.vb === '203.0.113.10' && c.T.some(t => t.lan && t.route); } },
    { t: 'Routeur virtuel activé avec son châssis et son jeton', c: (L, A) => A.E(L, 'STADE-E1').active },
    { t: 'Connexion de contrôle montée avec le Manager', c: (L, A) => A.ctl(L, 'STADE-E1', 'vmanage') === 1 },
    { t: 'Session OMP montée avec les deux Controllers', c: (L, A) => A.omp(L, 'STADE-E1') === 2 },
    { t: 'Tunnels IPsec montés (BFD up) vers le siège et la boutique', c: (L, A) => A.bfd(L, 'STADE-E1', 'SIEGE-E1') > 0 && A.bfd(L, 'STADE-E1', 'BOUT-E1') > 0 },
    { t: 'SIEGE-E1 a appris 10.2.10.0/24 par OMP', c: (L, A) => !!A.route(L, 'SIEGE-E1', 10, '10.2.10.0/24') },
  ],
  hints: ['Cinq blocs, dans l\'ordre du chapitre : <code>system</code>, l\'adresse de GigabitEthernet1, la route et le DNS, l\'interface <code>Tunnel1</code>, puis le bloc <code>sdwan</code>. Rien n\'est actif avant <code>commit</code>.', 'Tunnel1 : <code>ip unnumbered GigabitEthernet1</code>, <code>tunnel source GigabitEthernet1</code>, <code>tunnel mode sdwan</code>. Sous <code>sdwan</code> puis <code>interface GigabitEthernet1</code> puis <code>tunnel-interface</code> : l\'encapsulation et la color.', 'Tout est configuré et rien ne monte ? <code>show sdwan control connection-history</code>. <code>BIDNTVRFD</code> côté distant : le Validator ne reconnaît pas ce routeur, il n\'est pas encore activé.', 'L\'activation se fait en mode privilégié : <code>request platform software sdwan vedge_cloud activate chassis-number … token …</code>. Contrôle ensuite dans l\'ordre : contrôle, OMP, BFD, routes.'],
  solutionSteps: ['Passer en <code>config-transaction</code> et donner l\'identité du routeur dans le bloc <code>system</code>.', 'Adresser GigabitEthernet1, poser la route par défaut et le serveur DNS : sans eux, le nom du Validator ne se résout pas.', 'Créer Tunnel1, puis déclarer la TLOC sous <code>sdwan</code>. <code>commit</code>.', 'Activer le routeur virtuel. Vérifier le contrôle, OMP, BFD, puis la route apprise au siège.'],
  solution: { 'STADE-E1': `enable\nconfig-transaction\nhostname STADE-E1\nsystem\n system-ip 10.255.0.21\n site-id 200\n organization-name Aurora-Sport\n vbond ${FQDN}\n exit\nip name-server 9.9.9.9\nip route 0.0.0.0 0.0.0.0 198.51.100.17\ninterface GigabitEthernet1\n ip address 198.51.100.18 255.255.255.248\n no shutdown\n exit\ninterface Tunnel1\n ip unnumbered GigabitEthernet1\n tunnel source GigabitEthernet1\n tunnel mode sdwan\n no shutdown\n exit\nsdwan\n interface GigabitEthernet1\n  tunnel-interface\n   encapsulation ipsec\n   color biz-internet\nshow configuration\ncommit\nend\nshow sdwan control connection-history\nrequest platform software sdwan vedge_cloud activate chassis-number ${DB['STADE-E1'].id.chassis} token 7d1c4f0a9be2\nshow sdwan control connections\nshow sdwan omp peers\nshow sdwan bfd sessions`, 'SIEGE-E1': 'enable\nshow ip route vrf 10 omp' }, solOrder: ['STADE-E1', 'SIEGE-E1'] },
// =================================================================== 2
{ id: 'encsdwan-2', n: 2, title: 'Trois sites, trois silences', level: 'Fondation', mins: 25, routers: { 'STADE-E1': {}, 'BOUT-E1': {}, 'ENTREPOT-E1': {} },
  brief: `<p>Lundi matin, Hugo appelle : « La boutique et l'entrepôt sont coupés du siège. Et le stade n'a plus qu'un lien sur deux. » Une équipe d'Ondalis est passée sur les trois routeurs pendant le week-end.</p><p>Trois pannes du <b>plan de contrôle</b>, trois causes différentes. Pour chaque routeur, lis l'historique des connexions, déduis la cause du <b>code d'erreur</b>, corrige.</p><ul><li>Organisation exacte : <b>Aurora-Sport</b></li><li>Passerelle Internet du stade : <b>198.51.100.17</b></li><li>Le certificat racine d'Aurora a été déposé en flash : <code>root-ca-aurora.pem</code></li></ul>${PLAN}`,
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'], { 'STADE-E1': { wan: { inet: { badgw: '198.51.100.71' } }, files: [ROOT] }, 'BOUT-E1': { x: { org: 'Aurora Sport' }, files: [ROOT] }, 'ENTREPOT-E1': { st: { rootca: false }, files: [ROOT] } }),
  objectives: [
    { t: 'Historique des connexions de contrôle lu sur les trois routeurs', c: (L, A) => ['STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].every(r => A.ran(L, r, /control connection-history/)) },
    { t: 'BOUT-E1 : organization-name identique à celui des contrôleurs', c: (L, A) => A.sys(L, 'BOUT-E1', 'organization-name') === ORG },
    { t: 'BOUT-E1 : deux Controllers sur chacun de ses deux liens', c: (L, A) => A.ctl(L, 'BOUT-E1', 'vsmart') === 4 },
    { t: 'ENTREPOT-E1 : certificat racine installé, Validator authentifié', c: (L, A) => A.E(L, 'ENTREPOT-E1').rootca && A.ctl(L, 'ENTREPOT-E1', 'vsmart') === 4 },
    { t: 'STADE-E1 : le Validator répond aussi par biz-internet', c: (L, A) => A.ctl(L, 'STADE-E1', 'vsmart') === 4 },
    { t: 'STADE-E1 : tunnel BFD up vers le siège par biz-internet et par mpls', c: (L, A) => A.bfd(L, 'STADE-E1', 'SIEGE-E1', 'biz-internet') > 0 && A.bfd(L, 'STADE-E1', 'SIEGE-E1', 'mpls') > 0 },
    { t: 'Boutique et entrepôt se joignent en VPN 20', c: L => NS.both(L, 'BOUT-E1', 'ENTREPOT-E1', 20, '10.3.20.10', '10.4.20.10').ok },
  ],
  hints: ['Même première commande partout : <code>show sdwan control connection-history</code>. Regarde les colonnes LOCAL ERROR, REMOTE ERROR et LOCAL COLOR.', '<code>CTORGNMMIS</code> : les noms d\'organisation diffèrent (espace, tiret, majuscule). <code>CRTVERFL</code> en erreur locale : ce routeur ne sait pas vérifier le certificat d\'en face. <code>DCONFAIL</code> : aucun paquet DTLS ne revient, cherche du côté du routage.', 'Pour l\'entrepôt : <code>show sdwan certificate root-ca-cert</code>, <code>dir bootflash:</code>, puis <code>request platform software sdwan root-cert-chain install bootflash:root-ca-aurora.pem</code>.', 'Pour le stade : <code>show sdwan running-config | include ip route</code>. Retire la mauvaise route (<code>no ip route 0.0.0.0 0.0.0.0 198.51.100.71</code>), pose la bonne, puis <code>commit</code>.'],
  solutionSteps: ['Boutique : <code>CTORGNMMIS</code>, l\'organisation est écrite avec un espace. La corriger dans <code>system</code>.', 'Entrepôt : <code>CRTVERFL</code> en erreur locale, la chaîne racine manque. L\'installer depuis la flash.', 'Stade : <code>DCONFAIL</code> sur biz-internet seulement, le MPLS va bien. La passerelle Internet est fausse.', 'Vérifier les Controllers, puis BFD.'],
  solution: {
    'BOUT-E1': 'enable\nshow sdwan control connections\nshow sdwan control connection-history\nconfig-transaction\nsystem\n organization-name Aurora-Sport\ncommit\nend\nshow sdwan control connections',
    'ENTREPOT-E1': 'enable\nshow sdwan control connection-history\nshow sdwan certificate root-ca-cert\ndir bootflash:\nrequest platform software sdwan root-cert-chain install bootflash:root-ca-aurora.pem\nshow sdwan control local-properties',
    'STADE-E1': 'enable\nshow sdwan control connections\nshow sdwan control connection-history\nping 198.51.100.71\nshow sdwan running-config | include ip route\nconfig-transaction\nno ip route 0.0.0.0 0.0.0.0 198.51.100.71\nip route 0.0.0.0 0.0.0.0 198.51.100.17\ncommit\nend\nshow sdwan bfd sessions',
  } },
// =================================================================== 3
{ id: 'encsdwan-3', n: 3, title: 'Montrer patte blanche', level: 'Intermédiaire', mins: 25, routers: { 'ENTREPOT-E1': {} }, consoles: ['mgr'], firstWindow: 'c:mgr',
  brief: '<p>Le nouveau routeur de l\'<b>entrepôt</b> est branché, avec une configuration d\'amorçage : il cherche le Validator, qui le refuse. Dans SD-WAN Manager, il attend ta décision.</p><p>Sofiane te rappelle un second dossier : l\'ancien routeur de la boutique (<b>BOUT-OLD</b>, n° de série <b>4F1A2B39</b>) est parti chez un reconditionneur. Il est toujours autorisé à rejoindre le réseau.</p><ol><li>Règle la validité des deux équipements, puis préviens les contrôleurs.</li><li>Attache le modèle <b>DT-C8000v-Double-Lien</b> à l\'entrepôt.</li></ol><p><b>Valeurs de l\'entrepôt</b></p><ul><li>Hostname ENTREPOT-E1, system IP 10.255.0.41, site 400</li><li>biz-internet : 198.51.100.34/29, passerelle 198.51.100.33</li><li>mpls : 172.16.4.2/30, passerelle 172.16.4.1</li><li>VPN 10 : 10.4.10.1/24 ; VPN 20 : 10.4.20.1/24</li></ul>',
  world: world(['SIEGE-E1', 'STADE-E1', 'ENTREPOT-E1'], { 'ENTREPOT-E1': { st: { valid: 'invalid' }, cfg: edge({ host: 'ENTREPOT-E1', sys: '10.255.0.41', site: 400, wan: { inet: DB['ENTREPOT-E1'].wan.inet }, lan: {}, adv: {} }) } }, { templates: TPL, extra: [OLD], ctlManaged: true }),
  objectives: [
    { t: 'ENTREPOT-E1 est à l\'état Valid', c: (L, A) => A.valid(L, DB['ENTREPOT-E1'].id.chassis) === 'valid' },
    { t: 'BOUT-OLD est à l\'état Invalid', c: (L, A) => A.valid(L, OLD.chassis) === 'invalid' },
    { t: 'La liste a été envoyée aux contrôleurs, qui l\'appliquent', c: (L, A) => A.synced(L) && L.st.mgr.pushed[OLD.chassis] === 'invalid' },
    { t: 'Modèle attaché à l\'entrepôt, avec les valeurs du plan', c: (L, A) => { const e = A.E(L, 'ENTREPOT-E1'); return !!e.managed && A.sys(L, 'ENTREPOT-E1', 'site-id') === '400' && A.sys(L, 'ENTREPOT-E1', 'system-ip') === '10.255.0.41'; } },
    { t: 'Tunnels BFD up entre l\'entrepôt et le siège, sur biz-internet et sur mpls', c: (L, A) => A.bfd(L, 'ENTREPOT-E1', 'SIEGE-E1', 'biz-internet') > 0 && A.bfd(L, 'ENTREPOT-E1', 'SIEGE-E1', 'mpls') > 0 },
    { t: 'Le siège reçoit les réseaux 10.4.10.0/24 et 10.4.20.0/24 par OMP', c: (L, A) => !!A.route(L, 'SIEGE-E1', 10, '10.4.10.0/24') && !!A.route(L, 'SIEGE-E1', 20, '10.4.20.0/24') },
  ],
  hints: ['La validité se règle dans <b>Configuration › Certificates</b>, onglet <b>WAN Edge List</b>. Chaque ligne porte trois boutons : Invalid, Staging, Valid.', 'Changer la validité ne suffit pas : tant que tu n\'as pas cliqué <b>Send to Controllers</b>, le Validator et les Controllers gardent l\'ancienne liste.', 'Le modèle s\'attache dans <b>Configuration › Templates</b>, onglet Device Templates : bouton « … » puis <b>Attach Devices</b>. Choisis l\'entrepôt, remplis les variables, puis Configure Devices.', 'Les champs IPv4 attendent une longueur de préfixe : 198.51.100.34/29. Vérifie ensuite dans <b>Monitor › Devices</b> ou au terminal avec <code>show sdwan bfd sessions</code>.'],
  solutionSteps: ['<b>Configuration › Certificates</b> : passer l\'entrepôt en Valid et BOUT-OLD en Invalid.', 'Cliquer <b>Send to Controllers</b> : le Validator et les Controllers reçoivent la nouvelle liste.', '<b>Configuration › Templates</b> : « Attach Devices » sur DT-C8000v-Double-Lien, choisir l\'entrepôt, saisir les valeurs du plan, puis <b>Configure Devices</b>.', 'Vérifier les tunnels dans <b>Monitor › Tunnels</b>.'],
  solve: (L, A) => { A.setValidity(L, DB['ENTREPOT-E1'].id.chassis, 'valid'); A.setValidity(L, OLD.chassis, 'invalid'); A.sendToControllers(L); A.attach(L, 'DT-C8000v-Double-Lien', 'ENTREPOT-E1', VARS); } },
// =================================================================== 4
{ id: 'encsdwan-4', n: 4, title: 'Les routes perdues', level: 'Intermédiaire', mins: 25, routers: { 'SIEGE-E1': {}, 'STADE-E1': {}, 'BOUT-E1': {} },
  brief: `<p>Le contrôle est monté, tous les tunnels sont verts, et pourtant : aucune <b>caisse</b> (VPN 20) ne joint le serveur du siège, <b>10.1.20.10</b>. La bureautique, elle, fonctionne partout.</p><p>Lis la table OMP de la VPN 20 sur les trois routeurs. Trois erreurs s'y cachent, une par site :</p><ul><li>la boutique et le stade doivent annoncer leur réseau de caisses (10.3.20.0/24 et 10.2.20.0/24) ;</li><li>le siège doit aussi annoncer sa <b>route par défaut</b> de la VPN 20, qui mène au pare-feu.</li></ul><p>Ne touche pas à la VPN 10.</p>${PLAN}`,
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1'], { 'SIEGE-E1': { x: { stat: DEF.stat, adv: { 10: ['connected', 'static'], 20: ['connected'] } } }, 'STADE-E1': { x: { vrfOf: { 20: 30 } } }, 'BOUT-E1': { x: { adv: { 10: ['connected'], 30: ['connected'] } } } }),
  objectives: [
    { t: 'Table OMP de la VPN 20 lue sur au moins deux routeurs', c: (L, A) => ['SIEGE-E1', 'STADE-E1', 'BOUT-E1'].filter(r => A.ran(L, r, /omp routes vpn 20/)).length >= 2 },
    { t: 'Le siège apprend 10.3.20.0/24 (boutique)', c: (L, A) => !!A.route(L, 'SIEGE-E1', 20, '10.3.20.0/24') },
    { t: 'Le siège apprend 10.2.20.0/24 (stade)', c: (L, A) => !!A.route(L, 'SIEGE-E1', 20, '10.2.20.0/24') },
    { t: 'Le stade et la boutique reçoivent la route par défaut de la VPN 20', c: (L, A) => ['STADE-E1', 'BOUT-E1'].every(r => !!A.route(L, r, 20, '0.0.0.0/0')) },
    { t: 'Les caisses de la boutique et du stade joignent 10.1.20.10, aller et retour', c: L => NS.both(L, 'BOUT-E1', 'SIEGE-E1', 20, '10.3.20.10', '10.1.20.10').ok && NS.both(L, 'STADE-E1', 'SIEGE-E1', 20, '10.2.20.10', '10.1.20.10').ok },
    { t: 'La VPN 30 (invités) du stade ne contient plus le réseau des caisses, et la VPN 10 marche toujours', c: (L, A) => !L.c.orig['STADE-E1'].some(r => r.vpn === 30 && NS.pfx(r.p, r.len) === '10.2.20.0/24') && NS.both(L, 'BOUT-E1', 'STADE-E1', 10, '10.3.10.10', '10.2.10.10').ok && !!A.route(L, 'SIEGE-E1', 20, '10.2.20.0/24') },
  ],
  hints: ['Compare ce que chaque routeur <b>envoie</b> (FROM PEER 0.0.0.0) et ce qu\'il <b>reçoit</b> : <code>show sdwan omp routes vpn 20</code>. Un réseau qui n\'a pas de ligne 0.0.0.0 chez lui n\'est annoncé à personne.', 'Sur BOUT-E1, l\'interface est correcte mais OMP n\'annonce rien pour la VPN 20 : <code>show sdwan running-config sdwan</code>. Compare avec la VPN 10.', 'Sur STADE-E1, <code>show vrf</code> : dans quelle VRF se trouve l\'interface des caisses ?', 'Sous <code>sdwan</code>, <code>omp</code>, <code>address-family ipv4 vrf 20</code> : <code>advertise connected</code> pour la boutique, <code>advertise static</code> pour le siège. Sous l\'interface Gi4 du stade : <code>vrf forwarding 20</code>. Et <code>commit</code>.'],
  solutionSteps: ['Boutique : OMP n\'annonce pas les réseaux connectés de la VPN 20. Ajouter <code>advertise connected</code>.', 'Stade : l\'interface des caisses est dans la VRF 30. La remettre dans la VRF 20.', 'Siège : la route par défaut est statique, or seule la famille « connected » est annoncée. Ajouter <code>advertise static</code>.', 'Contrôler avec <code>show ip route vrf 20 omp</code> et un ping.'],
  solution: {
    'BOUT-E1': 'enable\nshow sdwan omp routes vpn 20\nshow sdwan running-config sdwan\nconfig-transaction\nsdwan\n omp\n  address-family ipv4 vrf 20\n   advertise connected\ncommit\nend',
    'STADE-E1': 'enable\nshow sdwan omp routes vpn 20\nshow vrf\nshow ip interface brief\nconfig-transaction\ninterface GigabitEthernet4\n vrf forwarding 20\ncommit\nend',
    'SIEGE-E1': 'enable\nshow sdwan omp routes vpn 20\nshow ip route vrf 20\nconfig-transaction\nsdwan\n omp\n  address-family ipv4 vrf 20\n   advertise static\ncommit\nend\nshow ip route vrf 20 omp\nping vrf 20 10.3.20.1',
  }, solOrder: ['BOUT-E1', 'STADE-E1', 'SIEGE-E1'] },
// =================================================================== 5
{ id: 'encsdwan-5', n: 5, title: 'Les tunnels fantômes', level: 'Intermédiaire', mins: 25, routers: { 'SIEGE-E1': {}, 'STADE-E1': {}, 'BOUT-E1': {}, 'ENTREPOT-E1': {} },
  brief: `<p>Toutes les connexions de contrôle sont montées. Mais la carte des tunnels a des trous : le stade n'utilise que le MPLS, la boutique que l'Internet, l'entrepôt que l'Internet.</p><p>Convention d'Aurora : chaque routeur porte deux TLOC, <b>biz-internet</b> et <b>mpls</b>, toutes deux en <b>ipsec</b> et avec <code>restrict</code>.</p><p>Répare les trois sites. Une session restera pourtant <b>down</b> : boutique et entrepôt par Internet. L'opérateur de l'entrepôt fait un <b>NAT symétrique</b>, la box de la boutique un NAT à port restreint ; aucun réglage de tes routeurs n'y changera rien. Assure-toi seulement que ces deux sites se parlent par le MPLS.</p>${PLAN}`,
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'], { 'STADE-E1': { wan: { inet: { color: 'public-internet restrict' } } }, 'BOUT-E1': { wan: { mpls: { enc: 'gre' } } }, 'ENTREPOT-E1': { wan: { inet: { ip: '192.168.8.2/24', gw: '192.168.8.1', nat: 'symmetric', pub: '203.0.113.141' }, mpls: { tunShut: true } } } }),
  objectives: [
    { t: 'Sessions BFD affichées sur au moins trois routeurs', c: (L, A) => ['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].filter(r => A.ran(L, r, /bfd sessions/)).length >= 3 },
    { t: 'STADE-E1 : sa TLOC Internet porte la même color que les autres sites', c: (L, A) => { const t = A.tl(L, 'STADE-E1', 'biz-internet'); return !!t && t.restrict; } },
    { t: 'STADE-E1 et SIEGE-E1 : BFD up par biz-internet', c: (L, A) => A.bfd(L, 'STADE-E1', 'SIEGE-E1', 'biz-internet') > 0 },
    { t: 'BOUT-E1 : TLOC mpls en ipsec seulement, BFD up vers le siège', c: (L, A) => { const t = A.tl(L, 'BOUT-E1', 'mpls'); return !!t && !!t.encs.ipsec && !t.encs.gre && A.bfd(L, 'BOUT-E1', 'SIEGE-E1', 'mpls') > 0; } },
    { t: 'ENTREPOT-E1 : TLOC mpls de nouveau annoncée, BFD up vers le siège', c: (L, A) => A.bfd(L, 'ENTREPOT-E1', 'SIEGE-E1', 'mpls') > 0 },
    { t: 'Boutique et entrepôt se joignent en VPN 20, par le MPLS', c: L => { const r = NS.both(L, 'BOUT-E1', 'ENTREPOT-E1', 20, '10.3.20.10', '10.4.20.10'); return r.ok && r.x.legs.length === 1 && r.x.legs[0].use.a.color === 'mpls'; } },
  ],
  hints: ['Distingue deux cas : une session <b>down</b> (les deux TLOC se connaissent, le transport bloque) et une session <b>absente</b> (les TLOC ne sont pas compatibles, ou l\'une n\'est pas annoncée). Ici, il manque des lignes.', '<code>show sdwan omp tlocs | tab</code> montre les TLOC connues : color et encap de chaque site. Compare-les à la convention d\'Aurora.', 'Avec <code>restrict</code>, une TLOC ne monte de tunnel que vers la <b>même color</b>. Et deux TLOC sans encapsulation commune ne peuvent pas former de tunnel.', 'Stade : <code>color biz-internet restrict</code>. Boutique : <code>encapsulation ipsec</code> et <code>no encapsulation gre</code>. Entrepôt : <code>interface Tunnel2</code>, <code>no shutdown</code>.'],
  solutionSteps: ['Stade : la color est public-internet avec restrict. Personne d\'autre ne la porte : aucun tunnel n\'est tenté. La corriger.', 'Boutique : la TLOC mpls est en GRE, celles des autres en IPsec. Aligner l\'encapsulation.', 'Entrepôt : l\'interface Tunnel2 est arrêtée, la TLOC mpls n\'est donc pas annoncée. La relancer.', 'La session Internet entre la boutique et l\'entrepôt reste down : NAT symétrique contre NAT à port restreint. Le MPLS prend le relais.'],
  solution: {
    'SIEGE-E1': 'enable\nshow sdwan bfd sessions\nshow sdwan omp tlocs | tab',
    'STADE-E1': 'enable\nshow sdwan bfd sessions\nshow sdwan control local-properties\nconfig-transaction\nsdwan\n interface GigabitEthernet1\n  tunnel-interface\n   color biz-internet restrict\ncommit\nend\nshow sdwan bfd sessions',
    'BOUT-E1': 'enable\nshow sdwan bfd sessions\nconfig-transaction\nsdwan\n interface GigabitEthernet2\n  tunnel-interface\n   encapsulation ipsec\n   no encapsulation gre\ncommit\nend\nshow sdwan bfd sessions',
    'ENTREPOT-E1': 'enable\nshow ip interface brief\nconfig-transaction\ninterface Tunnel2\n no shutdown\ncommit\nend\nshow sdwan bfd sessions\nshow sdwan bfd summary\nping vrf 20 10.3.20.1',
  }, solOrder: ['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'] },
// =================================================================== 6
{ id: 'encsdwan-6', n: 6, title: 'Tout passe par le siège', level: 'Avancé', mins: 30, routers: { 'BOUT-E1': {}, 'ENTREPOT-E1': {} }, consoles: ['mgr'], firstWindow: 'c:mgr',
  brief: '<p>Karim : « La boutique et le stade se parlent en direct. L\'auditeur veut que tout flux entre deux sites traverse le pare-feu du siège. Et l\'entrepôt est tenu par un logisticien : il ne doit voir que la VPN des <b>caisses</b>. »</p><p>Écris une <b>politique centralisée</b> nommée <b>Aurora-Hub-Spoke</b> dans SD-WAN Manager, puis active-la.</p><ul><li>Listes de sites : <b>SIEGE</b> (100), <b>SPOKES</b> (200,300,400), <b>ENTREPOT</b> (400)</li><li>Listes de VPN : <b>METIER</b> (10,20), <b>CAISSES</b> (20)</li><li>Topologie <b>Hub-and-Spoke</b> pour METIER : hub SIEGE, spokes SPOKES</li><li><b>VPN Membership</b> : le site ENTREPOT ne reçoit que CAISSES</li></ul><p>Le siège annonce déjà une route par défaut dans les VPN 10 et 20 : c\'est elle qui mènera un site vers un autre.</p>',
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'], { 'SIEGE-E1': { x: DEF } }, { ctlManaged: true, templates: TPL, lists: { site: { SIEGE: ['100'] }, vpn: {}, app: {} } }),
  objectives: [
    { t: 'Listes SPOKES (200,300,400), ENTREPOT (400), METIER (10,20) et CAISSES (20) créées', c: L => { const l = L.st.mgr.lists, eq = (a, b) => !!a && a.slice().sort().join() === b; return eq(l.site.SPOKES, '200,300,400') && eq(l.site.ENTREPOT, '400') && eq(l.vpn.METIER, '10,20') && eq(l.vpn.CAISSES, '20'); } },
    { t: 'Une politique centralisée est active sur les deux Controllers', c: (L, A) => !!A.active(L) && hubActive(L) },
    { t: 'Plus aucun tunnel direct entre le stade, la boutique et l\'entrepôt', c: (L, A) => noDirect(L, A) },
    { t: 'Politique active, chaque site garde ses deux tunnels vers le siège', c: (L, A) => hubActive(L) && ['STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].every(n => A.bfd(L, n, 'SIEGE-E1') === 2) },
    { t: 'La boutique joint le stade en VPN 10 en passant par SIEGE-E1', c: L => { const r = NS.both(L, 'BOUT-E1', 'STADE-E1', 10, '10.3.10.10', '10.2.10.10'); return r.ok && r.x.hops.join() === 'BOUT-E1,SIEGE-E1,STADE-E1'; } },
    { t: 'L\'entrepôt joint les caisses du siège, mais ne reçoit aucune route de la VPN 10', c: L => NS.both(L, 'ENTREPOT-E1', 'SIEGE-E1', 20, '10.4.20.10', '10.1.20.10').ok && !L.c.routes['ENTREPOT-E1'].some(r => r.vpn === 10) },
  ],
  hints: ['Tout est dans <b>Configuration › Policies</b>, onglet <b>Centralized Policy</b>, bouton <b>Add Policy</b>. L\'assistant a quatre étapes : listes, topologie et VPN membership, règles de trafic, application aux sites.', 'Étape 1, <b>Create Groups of Interest</b> : choisis le type (Site, VPN) à gauche, puis « New … List ». Les valeurs se séparent par des virgules.', 'Étape 2 : « Add Topology › Hub-and-Spoke », puis l\'onglet <b>VPN Membership</b>. Étape 4 : une politique non <b>appliquée</b> à une liste de sites ne fait rien.', 'Enregistrer ne suffit pas : dans la liste, « … » puis <b>Activate</b>. Vérifie dans <b>Monitor › Tunnels</b>, ou au terminal avec <code>show sdwan bfd sessions</code>.'],
  solutionSteps: ['Créer les listes SPOKES, ENTREPOT, METIER et CAISSES.', 'Ajouter une topologie Hub-and-Spoke : VPN METIER, hub SIEGE, spokes SPOKES.', 'Ajouter un VPN Membership : ENTREPOT, liste CAISSES.', 'Passer l\'étape Traffic Rules, nommer la politique Aurora-Hub-Spoke, contrôler l\'aperçu, enregistrer, puis <b>Activate</b>.'],
  solve: (L, A) => { A.saveList(L, 'site', 'SPOKES', ['200', '300', '400']); A.saveList(L, 'site', 'ENTREPOT', ['400']); A.saveList(L, 'vpn', 'METIER', ['10', '20']); A.saveList(L, 'vpn', 'CAISSES', ['20']); A.savePolicy(L, { name: 'Aurora-Hub-Spoke', desc: '', topo: [{ kind: 'hub', name: 'HUB-SIEGE', vpn: 'METIER', hubs: 'SIEGE', spokes: 'SPOKES' }, { kind: 'member', name: 'ENTREPOT-CAISSES', vpn: 'CAISSES', sites: 'ENTREPOT' }], aar: [] }); A.activate(L, 'Aurora-Hub-Spoke'); } },
// =================================================================== 7
{ id: 'encsdwan-7', n: 7, title: 'La voix d\'abord', level: 'Avancé', mins: 30, routers: { 'STADE-E1': {}, 'BOUT-E1': {} }, consoles: ['mgr'], firstWindow: 'c:mgr',
  brief: '<p>Léa, au Service Desk : « À la boutique, la voix hache une fois sur deux. » Le MPLS de la boutique perd <b>3 %</b> des paquets depuis ce matin. Un routage classique n\'y voit rien : le lien est « up ».</p><p>Ajoute du <b>routage applicatif</b> (Application-Aware Routing). La politique <b>Aurora-Hub-Spoke</b> est déjà active et doit le rester : une seule politique centralisée peut être active à la fois, donc <b>modifie-la</b>.</p><ul><li>SLA class <b>VOIX</b> : Loss 1 %, Latency 150 ms, Jitter 30 ms</li><li>Politique <b>AAR-VOIX</b> pour la VPN list <b>BUREAUTIQUE</b> : application list <b>TELEPHONIE</b>, SLA class VOIX, preferred color <b>mpls</b></li><li>Appliquée à la liste de sites <b>SPOKES</b></li></ul><p>Attendu : au stade, la voix prend le MPLS ; à la boutique, elle passe par Internet tant que le MPLS est mauvais.</p>',
  world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1'], { 'SIEGE-E1': { x: DEF }, 'BOUT-E1': { perf: { mpls: { loss: 3 } } } }, { ctlManaged: true, templates: TPL, lists: LISTS, policies: [{ ...HUB, active: true }] }),
  objectives: [
    { t: 'SLA class VOIX : 1 % de pertes, 150 ms, 30 ms', c: L => { const s = L.st.mgr.sla.VOIX; return !!s && +s.loss === 1 && +s.latency === 150 && +s.jitter === 30; } },
    { t: 'Le stade et la boutique ont reçu la règle : TELEPHONIE, SLA VOIX, preferred-color mpls', c: L => ['STADE-E1', 'BOUT-E1'].every(n => { const k = L.c.omp[n][0], r = k && !L.c.ctl[n].staging && NS.aarRule(L.st.ctl[k].cfg, +NS.leaf(L.st.edges[n].cfg.system, 'site-id'), 10, { app: 'rtp-audio' }); return !!r && !!r.sla && r.sla.name === 'VOIX' && r.color === 'mpls'; }) },
    { t: 'Au stade, la voix vers le siège sort par le MPLS', c: L => usedPath(L, 'STADE-E1', '10.1.10.10', 'rtp-audio').join() === 'mpls' },
    { t: 'À la boutique, la voix évite le MPLS et sort par biz-internet', c: L => usedPath(L, 'BOUT-E1', '10.1.10.10', 'rtp-audio').join() === 'biz-internet' },
    { t: 'Le trafic web de la boutique reste réparti sur les deux liens, avec la règle voix en place', c: L => usedPath(L, 'BOUT-E1', '10.1.10.10', 'ssl').length === 2 && usedPath(L, 'BOUT-E1', '10.1.10.10', 'rtp-audio').length === 1 },
    { t: 'La topologie Hub-and-Spoke est toujours active, dans la même politique', c: (L, A) => hubActive(L) && noDirect(L, A) && !!A.active(L) && (A.active(L).def.aar || []).length > 0 },
  ],
  hints: ['Commence par mesurer : au terminal de BOUT-E1, <code>show sdwan app-route stats</code>. Les tunnels sont up, et l\'un des deux perd des paquets.', 'Dans <b>Configuration › Policies</b>, ouvre le menu « … » de Aurora-Hub-Spoke puis <b>Edit</b>. Crée d\'abord la SLA class dans les Groups of Interest.', 'Étape <b>Configure Traffic Rules</b>, onglet <b>Application-Aware Routing</b> : nomme la règle AAR-VOIX, choisis la VPN list, puis ajoute une séquence avec l\'application list, la SLA class et la preferred color.', 'Étape d\'application : associe AAR-VOIX à la liste SPOKES, puis enregistre. La politique étant active, le Manager pousse aussitôt la nouvelle version aux Controllers.'],
  solutionSteps: ['Créer la SLA class VOIX (1 / 150 / 30) dans les Groups of Interest.', 'Modifier Aurora-Hub-Spoke : dans Traffic Rules, ajouter AAR-VOIX pour la VPN list BUREAUTIQUE, avec TELEPHONIE, VOIX et la preferred color mpls.', 'Appliquer AAR-VOIX à SPOKES, enregistrer : la politique active est repoussée.', 'Contrôler avec <b>Simulate Flows</b> sur la boutique, ou <code>show sdwan policy service-path</code>.'],
  solve: (L, A) => { A.saveSla(L, 'VOIX', { loss: '1', latency: '150', jitter: '30' }); A.savePolicy(L, { ...HUB, aar: [{ name: 'AAR-VOIX', vpn: 'BUREAUTIQUE', sites: 'SPOKES', seqs: [{ app: 'TELEPHONIE', dscp: '', sla: 'VOIX', color: 'mpls', strict: false, backup: '' }] }] }); } },
// =================================================================== 8
{ id: 'encsdwan-8', n: 8, title: 'Une heure avant l\'ouverture', level: 'Avancé', mins: 40, routers: { 'SIEGE-E1': {}, 'SIEGE-E2': {}, 'STADE-E1': {}, 'BOUT-E1': {}, 'sdwan-ctl01': {}, 'sdwan-ctl02': {} },
  brief: '<p>19 h. Dans une heure, le stade ouvre ses portes. Un second routeur a été ajouté au siège, et la migration de l\'après-midi a laissé des traces. Pendant le chantier, tout est en mode CLI : tu travailles au terminal, <b>Controllers compris</b>.</p><p>Règles à respecter :</p><ul><li>le siège est <b>un seul site</b> (100) avec deux routeurs, qui ne montent pas de tunnel entre eux ;</li><li>le stade (200) et la boutique (300) sont des spokes : <b>aucun tunnel direct</b> entre eux, tout passe par le siège ;</li><li>chaque site utilise ses <b>deux</b> liens ;</li><li>les deux Controllers appliquent la <b>même</b> politique ;</li><li>les caisses (VPN 20) joignent 10.1.20.10 depuis partout.</li></ul><p>Cinq erreurs. Va du contrôle vers les données : contrôle, TLOC, BFD, OMP, politique.</p><p>SIEGE-E1 10.255.0.1 · SIEGE-E2 10.255.0.2 · STADE-E1 10.255.0.21 · BOUT-E1 10.255.0.31. Validator : ' + FQDN + '</p>',
  world: () => { const T = compile({ ...HUB, name: 'x' }), D = { x: DEF }; return { ...world(['SIEGE-E1', 'SIEGE-E2', 'STADE-E1', 'BOUT-E1'], { 'SIEGE-E1': D, 'SIEGE-E2': { x: { ...DEF, site: 101 } }, 'STADE-E1': { x: { vbond: 'validator.aurora-sport.com' } }, 'BOUT-E1': { wan: { mpls: { shut: true } }, x: { adv: { 10: ['connected'], 30: ['connected'] } } } })(), ctl: { 'sdwan-ctl01': T, 'sdwan-ctl02': T.replace('\n   site-id 300', '') } }; },
  objectives: [
    { t: 'SIEGE-E2 appartient au site 100 : aucune session BFD entre les deux routeurs du siège', c: (L, A) => A.sys(L, 'SIEGE-E2', 'site-id') === '100' && !A.anyBfd(L, 'SIEGE-E1', 'SIEGE-E2') },
    { t: 'STADE-E1 est dans l\'overlay, avec ses deux Controllers sur chaque lien', c: (L, A) => A.ctl(L, 'STADE-E1', 'vsmart') === 4 },
    { t: 'BOUT-E1 utilise ses deux liens : quatre tunnels vers les deux routeurs du siège', c: (L, A) => A.bfd(L, 'BOUT-E1', 'SIEGE-E1') === 2 && A.bfd(L, 'BOUT-E1', 'SIEGE-E2') === 2 },
    { t: 'Les deux Controllers classent la boutique et le stade dans SPOKES', c: L => NS.CTLS.every(k => { const P = L.st.ctl[k].cfg; return NS.siteIn(P, 'SPOKES', 200) && NS.siteIn(P, 'SPOKES', 300) && !NS.siteIn(P, 'SPOKES', 100); }) },
    { t: 'Aucune session BFD, même down, entre la boutique et le stade revenu en ligne', c: (L, A) => A.omp(L, 'STADE-E1') === 2 && noDirect(L, A) },
    { t: 'Les caisses de la boutique et du stade joignent 10.1.20.10, aller et retour', c: L => ['BOUT-E1', 'STADE-E1'].every((n, i) => ['SIEGE-E1', 'SIEGE-E2'].every(s => NS.both(L, n, s, 20, `10.${3 - i}.20.10`, '10.1.20.10').ok)) },
    { t: 'La boutique joint le stade en VPN 10 en passant par le siège', c: L => { const r = NS.both(L, 'BOUT-E1', 'STADE-E1', 10, '10.3.10.10', '10.2.10.10'); return r.ok && r.x.hops.length === 3 && /^SIEGE/.test(r.x.hops[1]); } },
  ],
  hints: ['Le stade n\'a <b>aucune</b> connexion de contrôle, et même aucune ligne dans l\'historique : avant de contacter le Validator, il faut résoudre son nom. <code>show sdwan control local-properties</code>, ligne number-vbond-peers.', 'SIEGE-E1 a une session BFD vers SIEGE-E2. Deux routeurs du même site n\'en montent jamais : compare leurs site-id. Sur la boutique, <code>show ip interface brief</code> puis <code>show sdwan omp routes vpn 20</code>.', 'Après réparation, la boutique affiche une session down vers le stade. Elle a appris ses TLOC d\'un Controller qui ne la filtre pas : compare <code>show running-config policy</code> sur sdwan-ctl01 et sdwan-ctl02.', 'Sur sdwan-ctl02 : <code>config</code>, <code>policy</code>, <code>lists</code>, <code>site-list SPOKES</code>, <code>site-id 300</code>, puis <code>commit and-quit</code>.'],
  solutionSteps: ['Stade : le nom du Validator finit par .com. Le corriger dans <code>system</code>.', 'SIEGE-E2 : site-id 101 au lieu de 100. Il montait des tunnels avec son propre voisin de baie, et la politique ne le reconnaissait pas comme hub.', 'Boutique : relancer GigabitEthernet2 et annoncer les réseaux connectés de la VPN 20.', 'sdwan-ctl02 : le site 300 manque dans SPOKES. Ce Controller envoyait donc tout à la boutique. L\'ajouter.', 'Vérifier BFD, puis les routes et un ping par VPN.'],
  solution: {
    'STADE-E1': `enable\nshow sdwan control connections\nshow sdwan control local-properties\nconfig-transaction\nsystem\n vbond ${FQDN}\ncommit\nend\nshow sdwan control summary`,
    'SIEGE-E2': 'enable\nshow sdwan bfd sessions\nconfig-transaction\nsystem\n site-id 100\ncommit\nend',
    'BOUT-E1': 'enable\nshow ip interface brief\nshow sdwan omp routes vpn 20\nconfig-transaction\ninterface GigabitEthernet2\n no shutdown\n exit\nsdwan\n omp\n  address-family ipv4 vrf 20\n   advertise connected\ncommit\nend\nshow sdwan bfd sessions',
    'sdwan-ctl01': 'show running-config policy',
    'sdwan-ctl02': 'show running-config policy\nconfig\npolicy\n lists\n  site-list SPOKES\n   site-id 300\ncommit and-quit\nshow omp peers',
    'SIEGE-E1': 'enable\nshow sdwan bfd sessions\nshow sdwan omp peers\nshow ip route vrf 20 omp\ntraceroute vrf 10 10.3.10.10',
  }, solOrder: ['STADE-E1', 'SIEGE-E2', 'BOUT-E1', 'sdwan-ctl01', 'sdwan-ctl02', 'SIEGE-E1'] },
];
Object.assign(NS, { DBASE: DB, VARS0: VARS });
})(typeof window !== 'undefined' ? window : globalThis);
