/* Wi-Fi entreprise — les 8 missions. Chaque objectif lit l'état réel du réseau simulé (contrôleur, radio, clients). */
(function (G) {
'use strict';
const W = G.WF;
const wl = (L, n) => L.wlc.wlans[n];
const cl = (L, n) => L.clients[n];
const pol = (L, n) => L.wlc.policies[n];
const onFloor = (L, f) => Object.values(L.aps).filter(a => a.floor === f && a.joined);
const mapped = (L, tag, w, p) => (L.wlc.ptags[tag] || []).some(e => e[0] === w && e[1] === p);
const run = c => !!c && c.state === 'Run';
const replay = lab => (L) => W.replay(L, Object.fromEntries((lab.solOrder || Object.keys(lab.solution)).map(k => [k, lab.solution[k]])));
const macOf = (L, n) => L.clients[n].mac;
function toStade(L, x, y) { const c = L.clients['lt-ql01']; c.floor = 'stade'; c.x = x || 47; c.y = y || 12; c.ap = null; }
function onlySiege(L) {
  for (const a of Object.values(L.aps)) if (a.floor !== 'siege') delete L.aps[a.name];
  for (const c of Object.values(L.clients)) if (c.floor !== 'siege') delete L.clients[c.name];
  const C = L.wlc;
  ['PT-SIEGE', 'PT-STADE', 'PT-BOUTIQUE'].forEach(n => delete C.ptags[n]);
  ['ST-SIEGE', 'ST-STADE', 'ST-BOUTIQUE'].forEach(n => delete C.stags[n]);
  delete C.rtags['RT-STADE']; delete C.rfp['RF-STADE-5']; delete C.rfp['RF-STADE-24']; delete C.flex['FP-BOUTIQUE'];
  Object.keys(C.policies).filter(n => n !== 'default-policy-profile').forEach(n => delete C.policies[n]);
  Object.keys(C.wlans).filter(n => n !== 'Aurora-Interne').forEach(n => delete C.wlans[n]);
  for (const a of Object.values(L.aps)) Object.assign(a, { ptag: 'default-policy-tag', stag: 'default-site-tag', rtag: 'default-rf-tag', src: 'Default' });
}
const STA = ['AP-STA-01', 'AP-STA-02', 'AP-STA-03', 'AP-STA-04', 'AP-STA-05', 'AP-STA-06'];
const STA_MAC = ['6c8d.77a0.1a00', '6c8d.77a0.1b00', '6c8d.77a0.1c00', '6c8d.77a0.1d00', '6c8d.77a0.1e00', '6c8d.77a0.1f00'];
const SIE_MAC = ['a4b4.39c1.0a10', 'a4b4.39c1.0b20', 'a4b4.39c1.0c30', 'a4b4.39c1.0d40'];
const util5ok = L => W.radiosOf(L, '5').filter(x => x.a.floor === 'stade').every(x => x.util < 50) && W.radiosOf(L, '5').filter(x => x.a.floor === 'stade').length === 6;

const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'wifi-1', n: 1, title: 'Des AP qui diffusent dans le vide', level: 'Fondation', mins: 25, floor: 'siege',
  routers: { wlc01: {} }, consoles: ['wlc'], firstWindow: 't:wlc01',
  brief: `<p>Ondalis a remplacé les quatre bornes du siège par des <b>C9136I</b>. Ils ont rejoint <code>wlc01</code> et diffusent bien <b>Aurora-Interne</b>… mais Léa, Thomas et Hugo s'associent sans jamais obtenir d'adresse IP.</p>
<p>Les AP portent les tags par défaut : le <code>default-policy-tag</code> associe implicitement chaque WLAN au <code>default-policy-profile</code>, donc au VLAN 1, sans DHCP. À toi de poser la chaîne complète « Tags &amp; Profiles » :</p>
<ul><li>un profil de stratégie <b>PP-INTERNE</b> (VLAN 30, AAA override, NAC, session de 8 h) ;</li><li>un tag de stratégie <b>PT-SIEGE</b> (Aurora-Interne → PP-INTERNE) ;</li><li>un tag de site <b>ST-SIEGE</b> qui porte le profil de jonction <b>AP-PROF-AURORA</b> (SSH, NTP) ;</li><li>l'affectation statique des deux tags aux quatre AP, par leur adresse MAC Ethernet, puis la sauvegarde.</li></ul>`,
  setup(L) { onlySiege(L); },
  objectives: [
    { t: 'PP-INTERNE est actif, en commutation centrale sur le VLAN 30', c: L => { const p = pol(L, 'PP-INTERNE'); return !!p && p.enabled && p.central && W.vlanId(L, p.vlan) === 30; } },
    { t: 'PT-SIEGE associe Aurora-Interne au profil PP-INTERNE', c: L => mapped(L, 'PT-SIEGE', 'Aurora-Interne', 'PP-INTERNE') },
    { t: 'Les 4 AP du siège portent le tag de stratégie PT-SIEGE', c: L => onFloor(L, 'siege').length === 4 && onFloor(L, 'siege').every(a => a.ptag === 'PT-SIEGE') },
    { t: 'Les 4 AP du siège portent ST-SIEGE, qui utilise AP-PROF-AURORA', c: L => !!L.wlc.stags['ST-SIEGE'] && L.wlc.stags['ST-SIEGE'].ap === 'AP-PROF-AURORA' && onFloor(L, 'siege').every(a => a.stag === 'ST-SIEGE') },
    { t: 'Tous les postes du siège sont en Run avec une adresse 10.30.x.x', c: L => { const l = Object.values(L.clients).filter(c => c.floor === 'siege' && c.on); return l.length >= 4 && l.every(c => run(c) && /^10\.30\./.test(c.ip)); } },
    { t: 'La configuration est sauvegardée (startup = running)', c: L => !!L.wlc.ptags['PT-SIEGE'] && !W.dirty(L) },
  ],
  hints: [
    'Commence par observer : <code>show ap tag summary</code> (colonne <i>Tag Source</i> à « Default ») puis <code>show wireless client summary</code> : les clients restent en <b>IP Learn</b>.',
    'L\'ordre du modèle 9800 : profil de stratégie → tag de stratégie → tag de site → affectation aux AP. En configuration : <code>wireless profile policy PP-INTERNE</code>, <code>vlan 30</code>, <code>aaa-override</code>, <code>nac</code>, <code>session-timeout 28800</code>, <code>no shutdown</code>.',
    'Puis <code>wireless tag policy PT-SIEGE</code> / <code>wlan Aurora-Interne policy PP-INTERNE</code>, et <code>wireless tag site ST-SIEGE</code> / <code>ap-profile AP-PROF-AURORA</code>.',
    'L\'affectation se fait par MAC Ethernet (relevée dans <code>show ap summary</code>) : <code>ap a4b4.39c1.0a10</code> puis <code>policy-tag PT-SIEGE</code> et <code>site-tag ST-SIEGE</code>, pour chacun des quatre AP. Termine par <code>write memory</code>.',
  ],
  solution: {
    wlc01: ['show ap summary', 'show ap tag summary', 'show wireless client summary', 'configure terminal',
      'wireless profile policy PP-INTERNE', ' description "Personnel Aurora - 802.1X"', ' vlan 30', ' aaa-override', ' nac', ' session-timeout 28800', ' no shutdown', 'exit',
      'wireless tag policy PT-SIEGE', ' wlan Aurora-Interne policy PP-INTERNE', 'exit',
      'wireless tag site ST-SIEGE', ' ap-profile AP-PROF-AURORA', ' description "Siege"', 'exit']
      .concat(...SIE_MAC.map(m => ['ap ' + m, ' policy-tag PT-SIEGE', ' site-tag ST-SIEGE', 'exit']))
      .concat(['end', 'show ap tag summary', 'show wireless client summary', 'write memory']).join('\n'),
  },
  solutionSteps: [
    'Configuration » Tags & Profiles » Policy : + Add, nom PP-INTERNE, VLAN 30 ; puis dans la fiche, cocher AAA Override et NAC, Session Timeout 28800, Status Enabled.',
    'Configuration » Tags & Profiles » Tags » Policy : + Add PT-SIEGE, puis mapper Aurora-Interne → PP-INTERNE.',
    'Tags » Site : + Add ST-SIEGE, AP Join Profile = AP-PROF-AURORA, Local Site activé.',
    'Monitoring » Wireless » AP Statistics : pour chacun des 4 AP du siège, onglet General, Policy = PT-SIEGE, Site = ST-SIEGE, « Update & Apply to Device ».',
    'Icône disquette en haut à droite : Save Configuration.',
  ],
},
// ------------------------------------------------------------------ 2
{
  id: 'wifi-2', n: 2, title: 'Billetterie en WPA3-SAE', level: 'Fondation', mins: 25, floor: 'stade',
  routers: { wlc01: {}, 'lt-ql01': {} }, consoles: ['wlc'], firstWindow: 't:wlc01',
  brief: `<p>Les trois terminaux de contrôle des billets (SCAN-01 à 03) ont été préparés par le MDM avec un profil <b>Aurora-Billet</b> en <b>WPA3-Personal (SAE)</b>, phrase secrète <code>Guichet-Aurora-2026</code>, 5 et 6 GHz uniquement. Le SSID n'existe pas encore.</p>
<ul><li>Crée le WLAN <b>Aurora-Billet</b>, ID 3, en <b>WPA3 seul</b> avec SAE, PMF <b>obligatoire</b>, sans 2,4 GHz ;</li><li>crée le profil <b>PP-BILLET</b> (VLAN 120, session de 12 h) et ajoute le couple au tag <b>PT-STADE</b> ;</li><li>vérifie depuis le portable de Quentin (<code>lt-ql01</code>, en coursive) en créant une connexion SAE avec <code>nmcli</code>.</li></ul>
<p class="tip">Un WLAN se crée à l'état <i>shutdown</i>, en WPA2 + 802.1X par défaut : retire ce qui ne doit pas y être avant de l'activer.</p>`,
  setup(L) {
    delete L.wlc.wlans['Aurora-Billet']; delete L.wlc.policies['PP-BILLET'];
    L.wlc.ptags['PT-STADE'] = L.wlc.ptags['PT-STADE'].filter(e => e[0] !== 'Aurora-Billet');
    toStade(L);
  },
  objectives: [
    { t: 'Le WLAN Aurora-Billet (ID 3, SSID Aurora-Billet) est actif', c: L => { const w = wl(L, 'Aurora-Billet'); return !!w && w.id === 3 && w.ssid === 'Aurora-Billet' && w.enabled; } },
    { t: 'Sécurité WPA3 seule, AKM SAE uniquement (ni PSK ni 802.1X)', c: L => { const w = wl(L, 'Aurora-Billet'); if (!w) return false; const s = w.sec; return s.wpa && s.wpa3 && !s.wpa2 && s.akm.sae && !s.akm.psk && !s.akm.dot1x && !s.akm['dot1x-sha256']; } },
    { t: 'PMF (802.11w) obligatoire', c: L => { const w = wl(L, 'Aurora-Billet'); return !!w && w.sec.pmf === 'mandatory'; } },
    { t: 'Diffusé en 5 et 6 GHz, jamais en 2,4 GHz', c: L => { const w = wl(L, 'Aurora-Billet'); return !!w && !w.radio[24] && w.radio[5] && w.radio[6]; } },
    { t: 'PT-STADE associe Aurora-Billet à PP-BILLET (VLAN 120, actif)', c: L => { const p = pol(L, 'PP-BILLET'); return mapped(L, 'PT-STADE', 'Aurora-Billet', 'PP-BILLET') && !!p && p.enabled && W.vlanId(L, p.vlan) === 120; } },
    { t: 'Les 3 scanners sont en Run en SAE avec une adresse 10.120.x.x', c: L => ['SCAN-01', 'SCAN-02', 'SCAN-03'].every(n => run(cl(L, n)) && /SAE/.test(cl(L, n).akm) && /^10\.120\./.test(cl(L, n).ip)) },
    { t: 'lt-ql01 est connecté à Aurora-Billet en SAE', c: L => { const c = cl(L, 'lt-ql01'); return run(c) && c.wlan === 'Aurora-Billet' && /SAE/.test(c.akm); } },
  ],
  hints: [
    '<code>wireless profile policy PP-BILLET</code> : <code>vlan 120</code>, <code>session-timeout 43200</code>, <code>no shutdown</code>.',
    '<code>wlan Aurora-Billet 3 Aurora-Billet</code> crée le WLAN. Retire l\'existant : <code>no security wpa akm dot1x</code>, <code>no security wpa wpa2</code> ; ajoute <code>security wpa wpa3</code>, <code>security wpa akm sae</code>, <code>security pmf mandatory</code>.',
    'La clé : <code>security wpa psk set-key ascii 0 Guichet-Aurora-2026</code>. Le 2,4 GHz se retire avec <code>no radio policy dot11 24ghz</code>. Puis <code>no shutdown</code> et, dans <code>wireless tag policy PT-STADE</code>, <code>wlan Aurora-Billet policy PP-BILLET</code>.',
    'Sur lt-ql01 : <code>nmcli connection add type wifi con-name Aurora-Billet ifname wlp0s20f3 ssid Aurora-Billet wifi-sec.key-mgmt sae wifi-sec.psk Guichet-Aurora-2026</code> puis <code>nmcli connection up Aurora-Billet</code> et <code>wpa_cli status</code>.',
  ],
  solution: {
    wlc01: ['show wlan summary', 'configure terminal', 'wireless profile policy PP-BILLET', ' description "Scanners billetterie"', ' vlan 120', ' session-timeout 43200', ' no shutdown', 'exit',
      'wlan Aurora-Billet 3 Aurora-Billet', ' no security wpa akm dot1x', ' no security wpa wpa2', ' security wpa wpa3', ' security wpa akm sae', ' security wpa psk set-key ascii 0 Guichet-Aurora-2026', ' security pmf mandatory', ' no radio policy dot11 24ghz', ' no shutdown', 'exit',
      'wireless tag policy PT-STADE', ' wlan Aurora-Billet policy PP-BILLET', 'end', 'show wlan name Aurora-Billet', 'show wireless client summary', 'write memory'].join('\n'),
    'lt-ql01': ['nmcli device wifi list', 'nmcli connection add type wifi con-name Aurora-Billet ifname wlp0s20f3 ssid Aurora-Billet wifi-sec.key-mgmt sae wifi-sec.psk Guichet-Aurora-2026', 'nmcli connection up Aurora-Billet', 'iw dev wlp0s20f3 link', 'wpa_cli status'].join('\n'),
  },
  solOrder: ['wlc01', 'lt-ql01'],
},
// ------------------------------------------------------------------ 3
{
  id: 'wifi-3', n: 3, title: '802.1X vers deux serveurs RADIUS', level: 'Intermédiaire', mins: 35, floor: 'siege',
  routers: { wlc01: {}, 'PC-LEA': {} }, consoles: ['wlc'], firstWindow: 't:wlc01',
  brief: `<p>Aurora-Interne tourne encore en <b>WPA2-Enterprise</b> avec la liste de méthodes historique <code>AUTH-OLD</code> (« group radius ») et un seul serveur, <b>SRV-NPS01</b>. La sécurité demande de passer en <b>WPA3-Enterprise</b> et d'ajouter le second serveur NPS, <b>SRV-NPS02</b> (10.20.0.22, secret de laboratoire <code>Radio-26</code>).</p>
<ul><li>déclare SRV-NPS02 et un groupe <b>RG-NPS</b> (NPS01 puis NPS02) ;</li><li>crée les listes <b>AUTH-DOT1X</b> (dot1x), <b>AUTHZ-NET</b> (network) et <b>ACCT-ID</b> (comptabilité start-stop) vers RG-NPS ;</li><li>autorise les deux serveurs à envoyer des <b>CoA</b> ;</li><li>active AAA override et NAC sur <b>PP-INTERNE</b> ;</li><li>bascule Aurora-Interne en WPA3 seul (802.1X-SHA256, PMF obligatoire) sur AUTH-DOT1X, puis teste RADIUS et vérifie le poste de Léa.</li></ul>`,
  setup(L) {
    const A = L.wlc.aaa;
    delete A.servers['SRV-NPS02']; A.groups = {}; A.authn = { 'AUTH-OLD': 'radius' }; A.authz = {}; A.acct = {}; A.coa = {};
    const w = wl(L, 'Aurora-Interne');
    Object.assign(w.sec, { wpa2: true, wpa3: false, akm: { dot1x: true }, pmf: 'optional', ft: false, authList: 'AUTH-OLD' }); w.k = false;
    Object.assign(pol(L, 'PP-INTERNE'), { aaaOverride: false, nac: false });
  },
  objectives: [
    { t: 'SRV-NPS02 est déclaré (10.20.0.22, ports 1812/1813, bon secret)', c: L => { const s = L.wlc.aaa.servers['SRV-NPS02']; return !!s && s.ip === '10.20.0.22' && s.auth === 1812 && s.acct === 1813 && s.key === 'Radio-26'; } },
    { t: 'Le groupe RG-NPS interroge SRV-NPS01 puis SRV-NPS02', c: L => JSON.stringify(L.wlc.aaa.groups['RG-NPS']) === JSON.stringify(['SRV-NPS01', 'SRV-NPS02']) },
    { t: 'AUTH-DOT1X et AUTHZ-NET pointent sur RG-NPS, ACCT-ID en start-stop', c: L => { const A = L.wlc.aaa; return A.authn['AUTH-DOT1X'] === 'RG-NPS' && A.authz['AUTHZ-NET'] === 'RG-NPS' && A.acct['ACCT-ID'] === 'RG-NPS'; } },
    { t: 'CoA acceptés de 10.20.0.21 et 10.20.0.22 avec le bon secret', c: L => L.wlc.aaa.coa['10.20.0.21'] === 'Radio-26' && L.wlc.aaa.coa['10.20.0.22'] === 'Radio-26' },
    { t: 'PP-INTERNE : AAA override et NAC activés', c: L => { const p = pol(L, 'PP-INTERNE'); return p.aaaOverride && p.nac; } },
    { t: 'Aurora-Interne actif en WPA3-Enterprise seul (802.1X-SHA256, PMF obligatoire, AUTH-DOT1X)', c: L => { const w = wl(L, 'Aurora-Interne'), s = w.sec; return w.enabled && s.wpa3 && !s.wpa2 && s.akm['dot1x-sha256'] && !s.akm.dot1x && s.pmf === 'mandatory' && s.authList === 'AUTH-DOT1X'; } },
    { t: 'Test RADIUS réussi depuis wlc01 sur le groupe RG-NPS', c: L => L.ev.some(e => e.type === 'aaatest' && e.group === 'RG-NPS' && e.ok) },
    { t: 'PC-LEA est en Run en WPA3-Enterprise dans le VLAN 30', c: L => { const c = cl(L, 'PC-LEA'); return run(c) && /SHA256|FT-802/.test(c.akm) && c.vlan === 30; } },
  ],
  hints: [
    'Regarde l\'existant : <code>show aaa servers</code>, <code>show running-config | section aaa</code>, <code>show wlan name Aurora-Interne</code>.',
    '<code>radius server SRV-NPS02</code> → <code>address ipv4 10.20.0.22 auth-port 1812 acct-port 1813</code> → <code>key Radio-26</code>. Puis <code>aaa group server radius RG-NPS</code> avec deux lignes <code>server name</code> : l\'ordre de saisie est l\'ordre d\'interrogation.',
    'Les listes : <code>aaa authentication dot1x AUTH-DOT1X group RG-NPS</code>, <code>aaa authorization network AUTHZ-NET group RG-NPS</code>, <code>aaa accounting identity ACCT-ID start-stop group RG-NPS</code>. Le CoA : <code>aaa server radius dynamic-author</code> puis <code>client 10.20.0.21 server-key Radio-26</code> (et .22).',
    'Le WLAN doit être <code>shutdown</code> avant toute modification de sécurité : <code>no security wpa akm dot1x</code>, <code>security wpa akm dot1x-sha256</code>, <code>no security wpa wpa2</code>, <code>security wpa wpa3</code>, <code>security pmf mandatory</code>, <code>security dot1x authentication-list AUTH-DOT1X</code>, <code>no shutdown</code>. Teste avec <code>test aaa group RG-NPS probe-user Probe-26 new-code</code>.',
  ],
  solution: {
    wlc01: ['show aaa servers', 'show wlan name Aurora-Interne', 'configure terminal',
      'radius server SRV-NPS02', ' address ipv4 10.20.0.22 auth-port 1812 acct-port 1813', ' key Radio-26', 'exit',
      'aaa group server radius RG-NPS', ' server name SRV-NPS01', ' server name SRV-NPS02', ' ip radius source-interface Vlan20', 'exit',
      'aaa authentication dot1x AUTH-DOT1X group RG-NPS', 'aaa authorization network AUTHZ-NET group RG-NPS', 'aaa accounting identity ACCT-ID start-stop group RG-NPS',
      'aaa server radius dynamic-author', ' client 10.20.0.21 server-key Radio-26', ' client 10.20.0.22 server-key Radio-26', 'exit',
      'wireless profile policy PP-INTERNE', ' aaa-override', ' nac', 'exit',
      'wlan Aurora-Interne', ' shutdown', ' no security wpa akm dot1x', ' security wpa akm dot1x-sha256', ' no security wpa wpa2', ' security wpa wpa3', ' security pmf mandatory', ' security dot1x authentication-list AUTH-DOT1X', ' no shutdown',
      'end', 'test aaa group RG-NPS probe-user Probe-26 new-code', 'show aaa servers', 'show wireless client summary', 'write memory'].join('\n'),
    'PC-LEA': ['netsh wlan show interfaces', 'ipconfig'].join('\n'),
  },
  solOrder: ['wlc01', 'PC-LEA'],
},
// ------------------------------------------------------------------ 4
{
  id: 'wifi-4', n: 4, title: 'Plan de canaux du stade', level: 'Intermédiaire', mins: 40, floor: 'stade',
  routers: { wlc01: {} }, consoles: ['wlc'], firstWindow: 'topo',
  brief: `<p>Mercredi, coup d'envoi à 21 h : la coursive nord accueillera environ 700 smartphones par vague. Pour « aller vite », l'intégrateur a figé les six AP du stade : <b>5 GHz sur le canal 36 en 80 MHz à pleine puissance</b>, et les six radios 2,4 GHz actives sur 1/6/11 à 20 dBm. Le plan d'étage parle de lui-même.</p>
<ul><li>crée <b>RF-STADE-5</b> : 20 MHz, sans les canaux radar météo 120-128, débits 6 et 9 Mb/s coupés (12 et 24 obligatoires), puissance max 17 dBm ;</li><li>crée <b>RF-STADE-24</b> : 802.11b coupé (1, 2, 5,5, 11 Mb/s) ainsi que 6 et 9 Mb/s, 12 Mb/s obligatoire, puissance max 11 dBm ;</li><li>regroupe-les dans le tag RF <b>RT-STADE</b> posé sur les six AP ;</li><li>rends canaux et puissances au RRM (DCA/TPC) et ne garde que trois radios 2,4 GHz (AP-STA-01, 03 et 05).</li></ul>
<p>Objectif mesurable : aucune interférence co-canal et moins de 50 % d'utilisation de canal en 5 GHz, charge du soir de match comprise.</p>`,
  setup(L) {
    delete L.wlc.rtags['RT-STADE']; delete L.wlc.rfp['RF-STADE-5']; delete L.wlc.rfp['RF-STADE-24'];
    STA.forEach((n, i) => {
      const a = L.aps[n]; a.rtag = 'default-rf-tag';
      Object.assign(a.radios['5'], { chMode: 'custom', ch: 36, width: 80, pwrMode: 'custom', level: 1 });
      Object.assign(a.radios['24'], { admin: true, chMode: 'custom', ch: [1, 6, 11][i % 3], pwrMode: 'custom', level: 1 });
    });
    L.match = true;
  },
  objectives: [
    { t: 'RF-STADE-5 actif : 20 MHz, canaux 120 à 128 exclus de la liste DCA', c: L => { const p = L.wlc.rfp['RF-STADE-5']; return !!p && p.enabled && p.band === '5' && p.width === 20 && !p.channels.some(W.isWeather) && p.channels.length >= 12; } },
    { t: 'RF-STADE-24 actif, débits 802.11b (1, 2, 5,5 et 11 Mb/s) désactivés', c: L => { const p = L.wlc.rfp['RF-STADE-24']; return !!p && p.enabled && p.band === '24' && ['1', '2', '5.5', '11'].every(r => p.rates[r] === 'disable'); } },
    { t: 'RT-STADE (RF-STADE-24 + RF-STADE-5) est posé sur les 6 AP du stade', c: L => { const t = L.wlc.rtags['RT-STADE']; return !!t && t[24] === 'RF-STADE-24' && t[5] === 'RF-STADE-5' && STA.every(n => L.aps[n].rtag === 'RT-STADE'); } },
    { t: '5 GHz : les 6 radios du stade en canal et puissance automatiques (DCA / TPC)', c: L => STA.every(n => L.aps[n].radios['5'].chMode === 'auto' && L.aps[n].radios['5'].pwrMode === 'auto') },
    { t: '5 GHz : aucune interférence co-canal entre AP du stade', c: L => W.radiosOf(L, '5').filter(x => x.a.floor === 'stade').length === 6 && W.cciPairs(L, '5', 'stade').length === 0 },
    { t: '2,4 GHz : 3 radios actives au plus, sur 1, 6 et 11, sans co-canal', c: L => { const r = W.radiosOf(L, '24').filter(x => x.a.floor === 'stade'); return r.length >= 2 && r.length <= 3 && r.every(x => [1, 6, 11].includes(x.ch)) && W.cciPairs(L, '24', 'stade').length === 0; } },
    { t: 'Utilisation de canal 5 GHz sous 50 % sur chaque AP du stade (soir de match)', c: util5ok },
  ],
  hints: [
    'Mesure d\'abord : <code>show ap dot11 5ghz summary</code> (six fois le canal 36, largeur 80) et <code>show ap auto-rf dot11 5ghz</code> (utilisation de canal, voisins sur le même canal).',
    'Profil RF : <code>ap dot11 5ghz rf-profile RF-STADE-5</code>, puis <code>channel remove 120</code> (et 124, 128), <code>channel chan-width 20</code>, <code>rate RATE_6M disable</code>, <code>tx-power max 17</code>, <code>no shutdown</code>. En 2,4 GHz, déclare d\'abord <code>rate RATE_12M mandatory</code> avant de couper les débits bas : il faut toujours un débit obligatoire.',
    '<code>wireless tag rf RT-STADE</code> → <code>24ghz-rf-policy RF-STADE-24</code> et <code>5ghz-rf-policy RF-STADE-5</code> ; puis <code>ap 6c8d.77a0.1a00</code> → <code>rf-tag RT-STADE</code> pour chaque AP du stade.',
    'En mode EXEC : <code>ap name AP-STA-01 dot11 5ghz channel auto</code> et <code>… txpower auto</code> pour les six AP ; <code>ap name AP-STA-02 dot11 24ghz shutdown</code> (et 04, 06) ; puis <code>ap dot11 5ghz rrm channel-update</code>. Vérifie le plan et sauvegarde.',
  ],
  solution: {
    wlc01: ['show ap dot11 5ghz summary', 'show ap auto-rf dot11 5ghz', 'configure terminal',
      'ap dot11 5ghz rf-profile RF-STADE-5', ' description "Stade 5 GHz haute densite"', ' channel remove 120', ' channel remove 124', ' channel remove 128', ' channel chan-width 20', ' rate RATE_6M disable', ' rate RATE_9M disable', ' rate RATE_12M mandatory', ' rate RATE_24M mandatory', ' tx-power max 17', ' no shutdown', 'exit',
      'ap dot11 24ghz rf-profile RF-STADE-24', ' description "Stade 2.4 GHz - 802.11b off"', ' rate RATE_12M mandatory', ' rate RATE_24M mandatory', ' rate RATE_1M disable', ' rate RATE_2M disable', ' rate RATE_5_5M disable', ' rate RATE_11M disable', ' rate RATE_6M disable', ' rate RATE_9M disable', ' tx-power max 11', ' no shutdown', 'exit',
      'wireless tag rf RT-STADE', ' 24ghz-rf-policy RF-STADE-24', ' 5ghz-rf-policy RF-STADE-5', ' description "Stade - haute densite"', 'exit']
      .concat(...STA_MAC.map(m => ['ap ' + m, ' rf-tag RT-STADE', 'exit'])).concat(['end'])
      .concat(...STA.map(n => ['ap name ' + n + ' dot11 5ghz channel auto', 'ap name ' + n + ' dot11 5ghz txpower auto']))
      .concat(['ap name AP-STA-02 dot11 24ghz shutdown', 'ap name AP-STA-04 dot11 24ghz shutdown', 'ap name AP-STA-06 dot11 24ghz shutdown'])
      .concat(...['AP-STA-01', 'AP-STA-03', 'AP-STA-05'].map(n => ['ap name ' + n + ' dot11 24ghz channel auto', 'ap name ' + n + ' dot11 24ghz txpower auto']))
      .concat(['ap dot11 5ghz rrm channel-update', 'ap dot11 24ghz rrm channel-update', 'show ap dot11 5ghz summary', 'show ap dot11 24ghz summary', 'show ap auto-rf dot11 5ghz', 'write memory']).join('\n'),
  },
  solutionSteps: [
    'Configuration » Tags & Profiles » RF/Radio : + Add RF-STADE-5 (5 GHz) ; dans la fiche, décocher 120, 124 et 128, largeur 20 MHz, débits 6 et 9 « Disabled », 12 et 24 « Mandatory », TPC max 17 dBm.',
    '+ Add RF-STADE-24 (2.4 GHz) : 12 Mb/s Mandatory, puis 1, 2, 5.5, 11, 6 et 9 Mb/s Disabled, TPC max 11 dBm.',
    'Tags » RF : + Add RT-STADE, 5 GHz = RF-STADE-5, 2.4 GHz = RF-STADE-24. Puis, pour chaque AP du stade (AP Statistics » General), RF = RT-STADE.',
    'Monitoring » Wireless » RF Map (Stade) : pour chaque AP, canal et puissance en « Global » ; radios 2,4 GHz d\'AP-STA-02, 04 et 06 désactivées.',
    'Configuration » Radio Configurations » RRM » 5 GHz : « Invoke Channel Update once », puis Save Configuration.',
  ],
},
// ------------------------------------------------------------------ 5
{
  id: 'wifi-5', n: 5, title: 'Itinérance collante dans la coursive', level: 'Intermédiaire', mins: 35, floor: 'stade',
  routers: { wlc01: {}, 'lt-ql01': {} }, consoles: ['wlc'], firstWindow: 't:lt-ql01',
  brief: `<p>Les stewards se plaignent : la tablette <b>TAB-SEC-04</b>, postée devant la porte B, coupe la radio de sécurité toutes les deux minutes. Elle est toujours associée à <b>AP-STA-01</b>, à 40 mètres, alors qu'AP-STA-03 est juste au-dessus d'elle.</p>
<p>Quelqu'un a figé AP-STA-01 à pleine puissance en 5 GHz « pour couvrir la porte A ». La tablette entend donc encore cet AP à -75 dBm et ne déclenche jamais son itinérance (seuil à -82 dBm), alors que l'AP, lui, l'entend bien plus mal. Ajoute à cela un WLAN sans 802.11r/k/v et des débits de base hérités.</p>
<ul><li>diagnostique depuis <code>lt-ql01</code> (iw, wpa_cli) et depuis le contrôleur ;</li><li>active <b>802.11r</b> (FT en mode over-the-air, AKM FT-802.1X), <b>802.11k</b> et <b>802.11v</b> sur Aurora-Interne ;</li><li>coupe 6 et 9 Mb/s dans RF-STADE-5 et rends AP-STA-01 à TPC ;</li><li>démontre une itinérance rapide (FT) de lt-ql01 vers AP-STA-06 en 6 GHz.</li></ul>`,
  setup(L, W) {
    const w = wl(L, 'Aurora-Interne'); w.sec.ft = false; delete w.sec.akm['ft-dot1x']; w.k = false; w.bss = false;
    const p = L.wlc.rfp['RF-STADE-5']; p.rates = W.mkRf('x', '5').rates;
    Object.assign(L.aps['AP-STA-01'].radios['5'], { pwrMode: 'custom', level: 1 });
    toStade(L);
  },
  after(L, W) { const c = L.clients['TAB-SEC-04']; c.force = { ap: 'AP-STA-01', band: '5' }; W.settle(L); W.settle(L); },
  objectives: [
    { t: 'Aurora-Interne : 802.11r actif (FT + AKM FT-802.1X), WLAN en service', c: L => { const w = wl(L, 'Aurora-Interne'); return w.enabled && w.sec.ft && !!w.sec.akm['ft-dot1x']; } },
    { t: 'Aurora-Interne : 802.11k (neighbor list) et 802.11v (BSS transition) actifs', c: L => { const w = wl(L, 'Aurora-Interne'); return w.k && w.bss; } },
    { t: 'AP-STA-01 : puissance 5 GHz rendue au TPC', c: L => L.aps['AP-STA-01'].radios['5'].pwrMode === 'auto' },
    { t: 'RF-STADE-5 : débits 6 et 9 Mb/s désactivés, 12 Mb/s minimum obligatoire', c: L => { const p = L.wlc.rfp['RF-STADE-5']; return p.rates['6'] === 'disable' && p.rates['9'] === 'disable' && p.rates['12'] === 'mandatory'; } },
    { t: 'TAB-SEC-04 est en Run sur un AP reçu à -67 dBm ou mieux', c: L => { const c = cl(L, 'TAB-SEC-04'); return run(c) && c.rssi >= -67; } },
    { t: 'lt-ql01 a réalisé une itinérance 802.11r (FT) vers AP-STA-06', c: L => { const c = cl(L, 'lt-ql01'); return run(c) && !!c.roams[0] && /FT/.test(c.roams[0].type) && c.roams.some(r => r.to === 'AP-STA-06' && /FT/.test(r.type)); } },
  ],
  hints: [
    'Côté client : <code>iw dev wlp0s20f3 link</code>, <code>wpa_cli signal_poll</code>, <code>wpa_cli scan</code> puis <code>wpa_cli scan_results</code>. Côté contrôleur : <code>show wireless client mac-address 3e91.a0b4.1128 detail</code> (la tablette) et <code>show ap dot11 5ghz summary</code>.',
    'Les trois amendements se règlent dans le WLAN, qu\'il faut passer en <code>shutdown</code> pour la partie sécurité : <code>security ft</code>, <code>security wpa akm ft dot1x</code>, <code>assisted-roaming neighbor-list</code>, <code>bss-transition</code>, puis <code>no shutdown</code>.',
    '<code>ap dot11 5ghz rf-profile RF-STADE-5</code> → <code>rate RATE_6M disable</code>, <code>rate RATE_9M disable</code>. En EXEC : <code>ap name AP-STA-01 dot11 5ghz txpower auto</code>.',
    'Pour l\'itinérance de démonstration : relève le BSSID 6 GHz d\'AP-STA-06 dans <code>wpa_cli scan_results</code> (6c:8d:77:d2:1f:20) puis <code>wpa_cli roam 6c:8d:77:d2:1f:20</code> ; <code>journalctl -u wpa_supplicant</code> montre l\'échange FT.',
  ],
  solution: {
    wlc01: ['show wireless client mac-address 3e91.a0b4.1128 detail', 'show ap dot11 5ghz summary', 'show ap name AP-STA-01 auto-rf dot11 5ghz', 'configure terminal',
      'wlan Aurora-Interne', ' shutdown', ' security ft', ' security wpa akm ft dot1x', ' assisted-roaming neighbor-list', ' bss-transition', ' no shutdown', 'exit',
      'ap dot11 5ghz rf-profile RF-STADE-5', ' rate RATE_6M disable', ' rate RATE_9M disable', 'exit', 'end',
      'ap name AP-STA-01 dot11 5ghz txpower auto', 'show wireless client mac-address 3e91.a0b4.1128 detail', 'write memory'].join('\n'),
    'lt-ql01': ['iw dev wlp0s20f3 link', 'wpa_cli signal_poll', 'wpa_cli scan', 'wpa_cli scan_results', 'wpa_cli roam 6c:8d:77:d2:1f:20', 'wpa_cli status', 'journalctl -u wpa_supplicant'].join('\n'),
  },
  solOrder: ['wlc01', 'lt-ql01'],
},
// ------------------------------------------------------------------ 6
{
  id: 'wifi-6', n: 6, title: 'Réseau invités et portail captif', level: 'Avancé', mins: 35, floor: 'stade',
  routers: { wlc01: {}, 'lt-ql01': {} }, consoles: ['wlc'], firstWindow: 'c:wlc',
  brief: `<p>Le club veut ouvrir <b>Aurora-Public</b> aux spectateurs : un SSID ouvert, une page de consentement aux conditions d'utilisation, aucune communication entre spectateurs et un VLAN dédié (199) qui ne mène qu'à Internet via <code>fw01</code>.</p>
<ul><li>parameter map <b>global</b> avec l'IP virtuelle <code>192.0.2.1</code>, et une parameter map <b>PM-INVITES</b> de type <i>consent</i> ;</li><li>profil <b>PP-PUBLIC</b> : VLAN 199, session de 4 h, inactivité 5 min ;</li><li>WLAN <b>Aurora-Public</b>, ID 2 : sans WPA, web-auth via PM-INVITES, <b>peer-blocking drop</b>, pas de 6 GHz (un réseau ouvert y est interdit) ;</li><li>mapping dans PT-STADE, puis test depuis <code>lt-ql01</code> : la première requête HTTP doit être redirigée vers le portail.</li></ul>`,
  setup(L) {
    delete L.wlc.wlans['Aurora-Public']; delete L.wlc.policies['PP-PUBLIC'];
    L.wlc.ptags['PT-STADE'] = L.wlc.ptags['PT-STADE'].filter(e => e[0] !== 'Aurora-Public');
    L.wlc.pmaps.global.vip = ''; delete L.wlc.pmaps['PM-INVITES'];
    toStade(L);
  },
  objectives: [
    { t: 'Parameter map global : IP virtuelle 192.0.2.1', c: L => L.wlc.pmaps.global.vip === '192.0.2.1' },
    { t: 'Parameter map PM-INVITES de type consent', c: L => !!L.wlc.pmaps['PM-INVITES'] && L.wlc.pmaps['PM-INVITES'].type === 'consent' },
    { t: 'Aurora-Public (ID 2) actif : ouvert, web-auth PM-INVITES, absent du 6 GHz', c: L => { const w = wl(L, 'Aurora-Public'); return !!w && w.id === 2 && w.enabled && !w.sec.wpa && w.sec.webauth && w.sec.pmap === 'PM-INVITES' && !w.radio[6]; } },
    { t: 'Isolation des clients : peer-blocking drop', c: L => { const w = wl(L, 'Aurora-Public'); return !!w && w.peer === 'drop'; } },
    { t: 'PT-STADE : Aurora-Public → PP-PUBLIC (VLAN 199, session ≤ 4 h)', c: L => { const p = pol(L, 'PP-PUBLIC'); return mapped(L, 'PT-STADE', 'Aurora-Public', 'PP-PUBLIC') && !!p && p.enabled && W.vlanId(L, p.vlan) === 199 && p.session <= 14400; } },
    { t: 'Les invités du stade obtiennent une adresse 10.199.x.x', c: L => { const g = Object.values(L.clients).filter(c => c.kind === 'Invité'); return g.length === 6 && g.every(c => /^10\.199\./.test(c.ip) && (c.state === 'Webauth Pending' || c.state === 'Run')); } },
    { t: 'Redirection vers https://192.0.2.1 constatée depuis lt-ql01', c: L => !!L.obs.portal && L.obs.portal.vip === '192.0.2.1' && L.obs.portal.client === 'lt-ql01' },
  ],
  hints: [
    '<code>parameter-map type webauth global</code> → <code>virtual-ip ipv4 192.0.2.1</code>. Puis <code>parameter-map type webauth PM-INVITES</code> → <code>type consent</code>.',
    '<code>wireless profile policy PP-PUBLIC</code> : <code>vlan 199</code>, <code>session-timeout 14400</code>, <code>idle-timeout 300</code>, <code>no shutdown</code>.',
    '<code>wlan Aurora-Public 2 Aurora-Public</code> → <code>no security wpa</code>, <code>no radio policy dot11 6ghz</code>, <code>security web-auth</code>, <code>security web-auth parameter-map PM-INVITES</code>, <code>peer-blocking drop</code>, <code>no shutdown</code>. N\'oublie pas le mapping dans <code>wireless tag policy PT-STADE</code>.',
    'Sur lt-ql01 : <code>nmcli device wifi connect Aurora-Public</code> puis <code>curl -s http://neverssl.com</code> : la page renvoyée pointe vers <code>https://192.0.2.1/login.html</code>.',
  ],
  solution: {
    wlc01: ['configure terminal', 'parameter-map type webauth global', ' virtual-ip ipv4 192.0.2.1', 'exit', 'parameter-map type webauth PM-INVITES', ' type consent', 'exit',
      'wireless profile policy PP-PUBLIC', ' description "Invites stade"', ' vlan 199', ' session-timeout 14400', ' idle-timeout 300', ' no shutdown', 'exit',
      'wlan Aurora-Public 2 Aurora-Public', ' no security wpa', ' no radio policy dot11 6ghz', ' security web-auth', ' security web-auth parameter-map PM-INVITES', ' peer-blocking drop', ' no shutdown', 'exit',
      'wireless tag policy PT-STADE', ' wlan Aurora-Public policy PP-PUBLIC', 'end', 'show wlan name Aurora-Public', 'show wireless client summary', 'write memory'].join('\n'),
    'lt-ql01': ['nmcli device wifi list', 'nmcli device wifi connect Aurora-Public', 'curl -sI http://neverssl.com', 'curl -s http://neverssl.com', 'ping -c 4 10.20.0.21'].join('\n'),
  },
  solOrder: ['wlc01', 'lt-ql01'],
  solutionSteps: [
    'Configuration » Security » Web Auth : ouvrir « global », Virtual IPv4 Address = 192.0.2.1 ; + Add PM-INVITES, type consent.',
    'Configuration » Tags & Profiles » Policy : + Add PP-PUBLIC, VLAN 199 ; Session Timeout 14400, Idle 300, Status Enabled.',
    'WLANs : + Add Aurora-Public, ID 2. Security » Layer2 : None ; Layer3 : Web Policy + PM-INVITES ; General : décocher 6 GHz ; Advanced : P2P Blocking = Drop ; activer le WLAN.',
    'Tags » Policy » PT-STADE : mapper Aurora-Public → PP-PUBLIC.',
    'Depuis lt-ql01 : nmcli device wifi connect Aurora-Public puis curl -s http://neverssl.com.',
  ],
},
// ------------------------------------------------------------------ 7
{
  id: 'wifi-7', n: 7, title: 'Boutique en FlexConnect', level: 'Avancé', mins: 35, floor: 'boutique',
  routers: { wlc01: {}, 'sw-btq01': {} }, consoles: ['wlc'], firstWindow: 't:wlc01',
  brief: `<p>La boutique du centre-ville est reliée au siège par un lien SD-WAN. Son AP, <b>AP-BTQ-01</b>, est en mode <i>Local</i> : tout le trafic des TPE remonte en CAPWAP jusqu'à <code>wlc01</code>… où le VLAN 60 n'existe pas. Résultat : les deux terminaux de paiement restent en <b>IP Learn</b>, et une coupure du WAN arrêterait de toute façon les encaissements.</p>
<ul><li>profil Flex <b>FP-BOUTIQUE</b> : VLAN natif 100 (gestion de l'AP) et correspondance <code>VLAN0060</code> → 60 ;</li><li><b>PP-CAISSE</b> en commutation et DHCP locaux ;</li><li>tag de site <b>ST-BOUTIQUE</b> sans <i>local-site</i>, avec FP-BOUTIQUE : l'AP redémarre en FlexConnect ;</li><li>sur <code>sw-btq01</code>, autoriser le VLAN 60 sur le trunk de l'AP (Gi1/0/8), puis sauvegarder les deux équipements.</li></ul>`,
  setup(L) {
    L.wlc.stags['ST-BOUTIQUE'].local = true;
    Object.assign(L.wlc.flex['FP-BOUTIQUE'], { native: 1, vlans: {} });
    Object.assign(pol(L, 'PP-CAISSE'), { central: true, centralDhcp: true });
    L.sw['sw-btq01'].ports['Gi1/0/8'].allowed = [100];
  },
  objectives: [
    { t: 'AP-BTQ-01 en FlexConnect : ST-BOUTIQUE sans local-site, profil FP-BOUTIQUE', c: L => W.isFlex(L, L.aps['AP-BTQ-01']) && L.wlc.stags['ST-BOUTIQUE'].flex === 'FP-BOUTIQUE' },
    { t: 'FP-BOUTIQUE : VLAN natif 100 et VLAN0060 → 60', c: L => { const f = L.wlc.flex['FP-BOUTIQUE']; return f.native === 100 && f.vlans.VLAN0060 === 60; } },
    { t: 'PP-CAISSE en commutation et DHCP locaux, VLAN VLAN0060, actif', c: L => { const p = pol(L, 'PP-CAISSE'); return !p.central && !p.centralDhcp && p.vlan === 'VLAN0060' && p.enabled; } },
    { t: 'sw-btq01 : VLAN 60 autorisé sur le trunk Gi1/0/8, VLAN natif 100', c: L => { const p = L.sw['sw-btq01'].ports['Gi1/0/8']; return (p.allowed === 'all' || p.allowed.includes(60)) && p.native === 100 && p.mode === 'trunk'; } },
    { t: 'TPE-01 et TPE-02 en Run, adresse 10.60.0.x, commutation locale', c: L => ['TPE-01', 'TPE-02'].every(n => run(cl(L, n)) && /^10\.60\.0\./.test(cl(L, n).ip) && cl(L, n).local) },
    { t: 'Configurations sauvegardées sur wlc01 et sw-btq01', c: L => !L.wlc.stags['ST-BOUTIQUE'].local && !W.dirty(L) && L.sw['sw-btq01'].saved === W.swText(L, 'sw-btq01') && L.sw['sw-btq01'].ports['Gi1/0/8'].allowed.includes(60) },
  ],
  hints: [
    '<code>show ap name AP-BTQ-01 config general</code> (AP Mode), <code>show wireless client summary</code> (les TPE en IP Learn), <code>show wireless profile flex detailed FP-BOUTIQUE</code>.',
    '<code>wireless profile flex FP-BOUTIQUE</code> → <code>native-vlan-id 100</code> → <code>vlan-name VLAN0060</code> → <code>vlan-id 60</code>.',
    'Le profil de stratégie doit être désactivé pour changer la commutation : <code>shutdown</code>, <code>no central switching</code>, <code>no central dhcp</code>, <code>no shutdown</code>. Puis <code>wireless tag site ST-BOUTIQUE</code> → <code>no local-site</code>.',
    'Sur sw-btq01 : <code>show interfaces trunk</code>, puis <code>interface GigabitEthernet1/0/8</code> → <code>switchport trunk allowed vlan add 60</code> (le mot-clé <i>add</i> évite d\'écraser la liste). <code>write memory</code> sur les deux équipements.',
  ],
  solution: {
    wlc01: ['show ap name AP-BTQ-01 config general', 'show wireless client summary', 'show wireless profile flex detailed FP-BOUTIQUE', 'configure terminal',
      'wireless profile flex FP-BOUTIQUE', ' description "Boutique centre-ville"', ' native-vlan-id 100', ' vlan-name VLAN0060', '  vlan-id 60', ' exit', 'exit',
      'wireless profile policy PP-CAISSE', ' shutdown', ' no central switching', ' no central dhcp', ' vlan VLAN0060', ' no shutdown', 'exit',
      'wireless tag site ST-BOUTIQUE', ' flex-profile FP-BOUTIQUE', ' no local-site', 'end', 'show ap name AP-BTQ-01 config general', 'write memory'].join('\n'),
    'sw-btq01': ['show cdp neighbors', 'show interfaces trunk', 'configure terminal', 'interface GigabitEthernet1/0/8', ' switchport trunk allowed vlan add 60', 'end', 'show interfaces trunk', 'write memory'].join('\n'),
  },
  solOrder: ['wlc01', 'sw-btq01'],
},
// ------------------------------------------------------------------ 8
{
  id: 'wifi-8', n: 8, title: 'Boss : soir de match', level: 'Avancé', mins: 45, floor: 'stade',
  routers: { wlc01: {}, 'lt-ql01': {} }, consoles: ['wlc'], firstWindow: 'topo',
  brief: `<p>20 h 05, coup d'envoi à 21 h. Karim t'appelle : « Les stewards n'arrivent plus à se connecter, les spectateurs ont du Wi-Fi mais pas d'Internet, et la buvette dit que ça rame. » Tu es en coursive nord avec <code>lt-ql01</code>.</p>
<ul><li>le personnel échoue en 802.1X : trouve pourquoi <b>côté client</b> et rétablis le service sans désactiver la validation du certificat ;</li><li>les invités restent bloqués sans adresse : trouve le maillon manquant ;</li><li>un AP a été « réglé à la main » cet après-midi : remets-le dans le rang ;</li><li>la billetterie doit rester opérationnelle de bout en bout et la configuration doit être sauvegardée.</li></ul>
<p class="tip">Méthode : un client à la fois, couche par couche (radio, clés, RADIUS, VLAN/DHCP). Le journal du supplicant dit souvent ce que le contrôleur ne voit pas.</p>`,
  setup(L) {
    L.nps['SRV-NPS01'].days = -2;
    L.wlc.aaa.groups['RG-NPS'] = ['SRV-NPS01', 'SRV-NPS02'];
    const r06 = L.aps['AP-STA-06'].radios['5'];
    Object.assign(L.aps['AP-STA-03'].radios['5'], { chMode: 'custom', ch: r06.dca, width: 20, pwrMode: 'custom', level: 1 });
    L.wlc.trunk['Port-channel1'].allowed = L.wlc.trunk['Port-channel1'].allowed.filter(v => v !== 199);
    toStade(L, 46, 13);
    L.match = true;
  },
  objectives: [
    { t: 'Cause du refus EAP lue sur le client (journal du supplicant : certificat expiré)', c: L => !!L.obs.certSeen },
    { t: 'RG-NPS interroge d\'abord SRV-NPS02 (certificat valide), SRV-NPS01 reste en secours', c: L => { const g = L.wlc.aaa.groups['RG-NPS'] || []; return g[0] === 'SRV-NPS02' && g.includes('SRV-NPS01'); } },
    { t: 'Personnel rétabli : lt-ql01 et TAB-SEC-04 en Run sur Aurora-Interne', c: L => ['lt-ql01', 'TAB-SEC-04'].every(n => run(cl(L, n)) && cl(L, n).wlan === 'Aurora-Interne') },
    { t: 'AP-STA-03 : canal et puissance 5 GHz rendus au RRM, aucune CCI 5 GHz au stade', c: L => { const r = L.aps['AP-STA-03'].radios['5']; return r.chMode === 'auto' && r.pwrMode === 'auto' && W.cciPairs(L, '5', 'stade').length === 0; } },
    { t: 'Utilisation de canal 5 GHz sous 50 % sur chaque AP du stade', c: util5ok },
    { t: 'VLAN 199 autorisé sur Port-channel1 : les invités obtiennent une adresse 10.199.x.x', c: L => { const t = L.wlc.trunk['Port-channel1']; return (t.allowed === 'all' || t.allowed.includes(199)) && Object.values(L.clients).filter(c => c.kind === 'Invité').every(c => /^10\.199\./.test(c.ip)); } },
    { t: 'Billetterie intacte : les 3 scanners en Run', c: L => ['SCAN-01', 'SCAN-02', 'SCAN-03'].every(n => run(cl(L, n))) },
    { t: 'Configuration sauvegardée', c: L => (L.wlc.aaa.groups['RG-NPS'] || [])[0] === 'SRV-NPS02' && !W.dirty(L) },
  ],
  hints: [
    'Sur lt-ql01 : <code>wpa_cli status</code> (EAP state=FAILURE) puis <code>journalctl -u wpa_supplicant</code>. Sur wlc01 : <code>show logging | include DOT1X</code> et <code>show aaa servers</code> : le serveur répond, il n\'est pas DEAD.',
    'Un certificat expiré n\'est pas une panne RADIUS : NPS01 répond, le client refuse. Aucune bascule automatique n\'aura lieu. Remets NPS02 en tête de RG-NPS : <code>no server name SRV-NPS01</code> puis <code>server name SRV-NPS01</code> le replace en fin de liste (et préviens l\'équipe PKI).',
    'Invités en IP Learn : <code>show interfaces trunk</code> sur wlc01. <code>interface Port-channel1</code> → <code>switchport trunk allowed vlan add 199</code>.',
    'Plan RF : <code>show ap dot11 5ghz summary</code> et <code>show ap auto-rf dot11 5ghz</code> désignent AP-STA-03 (custom, 20 dBm, même canal qu\'AP-STA-06). <code>ap name AP-STA-03 dot11 5ghz channel auto</code> et <code>… txpower auto</code>, puis <code>write memory</code>.',
  ],
  solution: {
    'lt-ql01': ['wpa_cli status', 'journalctl -u wpa_supplicant', 'iw dev wlp0s20f3 link'].join('\n'),
    wlc01: ['show wireless client summary', 'show logging | include DOT1X|SESSION_MGR', 'show aaa servers', 'configure terminal',
      'aaa group server radius RG-NPS', ' no server name SRV-NPS01', ' server name SRV-NPS01', 'exit',
      'interface Port-channel1', ' switchport trunk allowed vlan add 199', 'exit', 'end',
      'show ap dot11 5ghz summary', 'ap name AP-STA-03 dot11 5ghz channel auto', 'ap name AP-STA-03 dot11 5ghz txpower auto', 'show ap auto-rf dot11 5ghz',
      'show interfaces trunk', 'show wireless client summary', 'write memory'].join('\n'),
  },
  solOrder: ['lt-ql01', 'wlc01'],
},
];

LABS.forEach(l => { if (l.solutionSteps && !l.solve) l.solve = replay(l); });
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
