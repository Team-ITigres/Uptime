/* Uptime · Datacenter physique — les 8 missions (G.LABS).
   Missions 1, 4, 5 et 6 : entièrement au terminal (solution rejouée par ENGINE.exec).
   Missions 2, 3 et 7 : console DCIM (solutionSteps + solve). Mission 8 : terminal + console.
   Les objectifs lisent l'état réel du modèle (sim.js), jamais la frappe ; L.ev ne sert qu'aux observations. */
(function (G) {
'use strict';
const DC = G.DCX;
const A = DC.api;
const ev = (L, k, f) => DC.ev(L, k, f);
const outletOff = (L, ref) => { const r = DC.parseRef(ref); return !!r && L.pdu[r.dev] && !L.pdu[r.dev].outlets[r.n - 1].on; };
const lastEv = (L, k, f) => { const e = (L.ev || []).filter(x => x.k === k && (!f || f(x))); return e.length ? e[e.length - 1] : null; };
const ATS_IN = (L, n) => { const d = L.dev[n]; if (!d) return []; return ['Entrée A', 'Entrée B'].map(p => d.power[p] && A.sideOf(L, d.power[p])); };

const LABS = [
// ------------------------------------------------------------------------------------------- 1
{
  id: 'dc-1', n: 1, title: 'Le relevé des onduleurs', level: 'Fondation', mins: 25,
  routers: { 'adm-ql01': {} }, consoles: ['netbox'], firstWindow: 't:adm-ql01',
  brief: `<p>Lundi 4 janvier 2027, 8 h 40. Karim te confie l'exploitation de la salle S1. Avant de toucher quoi que ce soit, tu fais le tour de la <b>chaîne électrique</b> depuis ton poste <code>adm-ql01</code>, sur le réseau hors bande (VLAN 98).</p>
<ul><li>NUT tourne sur ton poste et surveille les deux onduleurs Galaxy VS 40 kW (<code>ups-a</code>, <code>ups-b</code>) en SNMPv3. Les identifiants sont dans <code>~/README-salle.txt</code>.</li>
<li>La batterie de <code>ups-b</code> date de juin 2021 : lance un <b>test rapide</b> et lis le verdict, en NUT et en SNMP (PowerNet-MIB).</li>
<li>Les serveurs doivent s'arrêter proprement avant la fin des batteries : porte le seuil <code>battery.runtime.low</code> à <b>600 s</b> sur les deux onduleurs.</li>
<li>En R02, les PDU <code>pdu-r02-a</code> et <code>pdu-r02-b</code> gardent les seuils d'usine (13 A / 16 A). En 2N, une voie ne doit jamais dépasser 40 % de son calibre en temps normal : règle une <b>préalarme à 7 A</b> et une <b>surcharge à 12 A</b> sur les trois phases des deux PDU.</li>
<li>Termine par l'onduleur du stade, surveillé par apcupsd sur <code>srv-lt01</code>.</li></ul>`,
  objectives: [
    { t: 'Les deux onduleurs interrogés avec NUT (upsc ups-a et upsc ups-b)', c: L => ev(L, 'upsc', e => e.ups === 'ups-a') && ev(L, 'upsc', e => e.ups === 'ups-b') },
    { t: 'Test rapide de batterie lancé sur ups-b et résultat disponible (ups.test.result)', c: L => L.ups['ups-b'].test !== 'No test initiated' && ev(L, 'ups-test', e => e.ups === 'ups-b' && e.kind === 'quick') },
    { t: 'Indicateur de remplacement batterie de ups-b lu en SNMP (upsAdvBatteryReplaceIndicator)', c: L => ev(L, 'snmp', e => e.host === 'ups-b' && (e.oids || []).some(o => /^upsAdvBattery/.test(o || ''))) },
    { t: 'battery.runtime.low = 600 s sur ups-a et sur ups-b', c: L => L.ups['ups-a'].lowRt === 600 && L.ups['ups-b'].lowRt === 600 },
    { t: 'pdu-r02-a et pdu-r02-b : préalarme 7 A et surcharge 12 A sur L1, L2 et L3', c: L => ['pdu-r02-a', 'pdu-r02-b'].every(p => L.pdu[p].near.every(x => x === 7) && L.pdu[p].over.every(x => x === 12)) },
    { t: 'Autonomie de l\'onduleur du stade relevée avec apcaccess', c: L => ev(L, 'apcaccess', e => e.host === 'srv-lt01' || e.host === '10.30.10.5') },
  ],
  hints: [
    'Commence par <code>cat ~/README-salle.txt</code>, puis <code>upsc -l</code> et <code>upsc ups-b</code>. Regarde <code>battery.date</code>, <code>ups.status</code> et <code>ups.test.result</code>.',
    'Les commandes instantanées se listent avec <code>upscmd -l ups-b</code>. Le test rapide : <code>upscmd -u upsadmin -p … ups-b test.battery.start.quick</code>. Côté SNMP, la MIB PowerNet est déjà chargée par <code>~/.snmp/snmp.conf</code> : <code>snmpget ups-b upsAdvBatteryReplaceIndicator.0</code>.',
    'Les variables modifiables se listent avec <code>upsrw ups-a</code>, et se règlent avec <code>upsrw -s battery.runtime.low=600 -u upsadmin -p … ups-a</code> (même chose pour ups-b).',
    'Seuils PDU : <code>snmpwalk pdu-r02-a rPDU2PhaseConfigTable</code>. L\'agent refuse une préalarme supérieure à la surcharge : règle les deux dans le même <code>snmpset</code>, phase par phase : <code>snmpset pdu-r02-a rPDU2PhaseConfigNearOverloadCurrentThreshold.1 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.1 i 12</code>, puis .2 et .3, puis pdu-r02-b. Enfin <code>apcaccess status srv-lt01</code>.',
  ],
  solution: { 'adm-ql01': [
    'cat ~/README-salle.txt',
    'upsc -l',
    'upsc ups-a',
    'upsc ups-b',
    'upsc ups-b battery.date',
    'upscmd -l ups-b',
    'upscmd -u upsadmin -p Ups-Aurora-2026 ups-b test.battery.start.quick',
    'upsc ups-b ups.test.result',
    'upsc ups-b ups.status',
    'snmpget ups-b upsAdvBatteryReplaceIndicator.0 upsBasicBatteryLastReplaceDate.0',
    'snmpwalk ups-b upsBattery',
    'upsrw ups-a',
    'upsrw -s battery.runtime.low=600 -u upsadmin -p Ups-Aurora-2026 ups-a',
    'upsrw -s battery.runtime.low=600 -u upsadmin -p Ups-Aurora-2026 ups-b',
    'snmpwalk pdu-r02-a rPDU2PhaseStatusTable',
    'snmpwalk pdu-r02-a rPDU2PhaseConfigTable',
    'snmpset pdu-r02-a rPDU2PhaseConfigNearOverloadCurrentThreshold.1 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.1 i 12',
    'snmpset pdu-r02-a rPDU2PhaseConfigNearOverloadCurrentThreshold.2 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.2 i 12',
    'snmpset pdu-r02-a rPDU2PhaseConfigNearOverloadCurrentThreshold.3 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.3 i 12',
    'snmpset pdu-r02-b rPDU2PhaseConfigNearOverloadCurrentThreshold.1 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.1 i 12',
    'snmpset pdu-r02-b rPDU2PhaseConfigNearOverloadCurrentThreshold.2 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.2 i 12',
    'snmpset pdu-r02-b rPDU2PhaseConfigNearOverloadCurrentThreshold.3 i 7 rPDU2PhaseConfigOverloadCurrentThreshold.3 i 12',
    'snmpwalk -Oq pdu-r02-b rPDU2PhaseConfigTable',
    'apcaccess status srv-lt01',
    'apcaccess -h srv-lt01 -p TIMELEFT',
  ].join('\n') },
},
// ------------------------------------------------------------------------------------------- 2
{
  id: 'dc-2', n: 2, title: 'Rééquilibrer la baie R03', level: 'Fondation', mins: 25,
  routers: {}, consoles: ['netbox'], firstWindow: 'c:netbox',
  brief: `<p>Lundi 18 janvier. En préparant la mise hors service de l'ancien cluster VMware, Hugo a photographié l'arrière de <b>R03</b>. Le constat est mauvais : tout est branché sur les huit premières prises de <code>pdu-r03-a</code>, donc sur la <b>phase L1</b>, et le budget de cette phase dépasse ce que la règle des 80 % autorise.</p>
<ul><li><code>esx03</code> a ses <b>deux</b> alimentations sur la voie A : la redondance n'existe que sur le papier.</li>
<li><code>backup01</code> n'a qu'une alimentation : il dépend entièrement de la voie A.</li>
<li>Un commutateur de transfert <code>ats-r03</code> (2 entrées C20, 8 prises C13) attend en stock.</li></ul>
<p>Dans la console DCIM, corrige le câblage d'alimentation : chaque serveur double alimentation sur A <b>et</b> B, les charges réparties sur L1, L2 et L3 (prises 1–8 = L1, 9–16 = L2, 17–24 = L3), l'ATS en baie (U6 est libre) et <code>backup01</code> derrière lui.</p>`,
  objectives: [
    { t: 'esx03 alimenté par les deux voies (une alimentation sur pdu-r03-a, l\'autre sur pdu-r03-b)', c: L => A.fedAB(L, 'esx03') && Object.values(L.dev.esx03.power).every(Boolean) },
    { t: 'ats-r03 installé dans R03, actif, entrée A sur pdu-r03-a et entrée B sur pdu-r03-b', c: L => { const d = L.dev['ats-r03']; const s = ATS_IN(L, 'ats-r03'); return !!d && d.rack === 'R03' && d.pos != null && d.status === 'active' && s[0] === 'A' && s[1] === 'B'; } },
    { t: 'backup01 (une seule alimentation) branché derrière ats-r03', c: L => A.viaAts(L, 'backup01') && A.fedAB(L, 'backup01') },
    { t: 'Aucune phase de R03-A ni de R03-B au-delà de 100 % de sa puissance disponible (règle des 80 % comprise)', c: L => A.legsOk(L, 'R03') },
    { t: 'Écart entre phases ≤ 35 % sur R03-A et R03-B (charge répartie sur L1, L2, L3)', c: L => { const c = DC.compute(L); return c.feed['R03-A'].imbalance <= 35 && c.feed['R03-B'].imbalance <= 35; } },
  ],
  hints: [
    'Ouvre <b>Alimentation › Arrivées d\'alimentation › R03-A</b> : le tableau par phase montre L1 au-delà de 100 %. Puis <b>Équipements › pdu-r03-a › Prises d\'alimentation</b> pour voir qui est branché où.',
    'Sur la fiche d\'un serveur, onglet <b>Ports d\'alimentation</b>, le bouton <b>Connecter</b> permet de choisir un PDU et une prise : rebrancher un port le déplace. Les prises 9–16 sont en L2, 17–24 en L3.',
    'L\'ATS se met en baie depuis sa fiche : <b>Modifier</b>, baie R03, position 6, face avant, statut Actif. Ses ports « Entrée A » et « Entrée B » se raccordent comme ceux d\'un serveur, chacun sur un PDU différent.',
    'Répartition qui fonctionne : esx01 sur les prises 1 (A et B), esx02 sur 9, esx03 sur 17 des deux PDU ; ATS Entrée A sur pdu-r03-a prise 2, Entrée B sur pdu-r03-b prise 10 ; backup01 PSU1 sur ats-r03 prise 1.',
  ],
  solutionSteps: [
    'Ouvrir Équipements › esx02 › Ports d\'alimentation : connecter PSU1 à pdu-r03-a prise 9 et PSU2 à pdu-r03-b prise 9 (phase L2).',
    'Ouvrir esx03 : connecter PSU1 à pdu-r03-a prise 17 et PSU2 à pdu-r03-b prise 17 (phase L3, une alimentation par voie).',
    'Ouvrir ats-r03 › Modifier : baie R03, position U6, face avant, statut Actif, puis Enregistrer.',
    'ats-r03 › Ports d\'alimentation : Entrée A sur pdu-r03-a prise 2, Entrée B sur pdu-r03-b prise 10.',
    'backup01 › Ports d\'alimentation : connecter PSU1 à ats-r03 prise 1.',
    'Vérifier Alimentation › Arrivées › R03-A et R03-B : aucune phase au-delà de 100 %, écart entre phases faible.',
  ],
  solve: L => {
    const act = (op, a) => DC.act(L, op, a);
    act('power.connect', { device: 'esx02', port: 'PSU1', src: 'pdu-r03-a', outlet: 9 });
    act('power.connect', { device: 'esx02', port: 'PSU2', src: 'pdu-r03-b', outlet: 9 });
    act('power.connect', { device: 'esx03', port: 'PSU1', src: 'pdu-r03-a', outlet: 17 });
    act('power.connect', { device: 'esx03', port: 'PSU2', src: 'pdu-r03-b', outlet: 17 });
    act('device.edit', { name: 'ats-r03', rack: 'R03', pos: 6, face: 'front', status: 'active' });
    act('power.connect', { device: 'ats-r03', port: 'Entrée A', src: 'pdu-r03-a', outlet: 2 });
    act('power.connect', { device: 'ats-r03', port: 'Entrée B', src: 'pdu-r03-b', outlet: 10 });
    act('power.connect', { device: 'backup01', port: 'PSU1', src: 'ats-r03', outlet: 1 });
  },
},
// ------------------------------------------------------------------------------------------- 3
{
  id: 'dc-3', n: 3, title: 'Mettre pve04 en baie', level: 'Intermédiaire', mins: 25,
  routers: {}, consoles: ['netbox'], firstWindow: 'c:netbox',
  brief: `<p>Lundi 1er février. Le quatrième nœud du cluster Proxmox est arrivé : un <b>Dell PowerEdge R760</b> (2U, 28,6 kg), numéro de série <code>7XK2Q34</code>, étiquette d'inventaire <code>AUR-SRV-0144</code>. Avant que Hugo ne le monte, tu le <b>documentes</b> dans la DCIM : c'est elle qui fait foi pour l'énergie, les U et les ports.</p>
<ul><li>Baie <b>R02</b>, face avant, sans déborder au-dessus de <b>U30</b> : au-delà, les sondes montrent un air d'entrée plus chaud en haut de baie.</li>
<li>Les PDU de R02 sont déjà chargés sur L1 (pve01, pve02) et L2 (pve03) : place les deux alimentations sur la <b>phase la moins chargée</b>, une par voie.</li>
<li>L'iDRAC se raccorde au commutateur hors bande <code>sw-oob01</code> (R01) sur un port libre. Convention d'étiquette : <code>R02-U&lt;position&gt;-BMC</code> (ex. <code>R02-U20-BMC</code> pour pve01).</li></ul>`,
  objectives: [
    { t: 'pve04 créé : PowerEdge R760, rôle Hyperviseur, site Siège, statut Actif', c: L => { const d = L.dev.pve04; return !!d && d.type === 'r760' && d.role === 'hyp' && d.site === 'siege' && d.status === 'active'; } },
    { t: 'pve04 en R02, face avant, entièrement sous U30 (aucun chevauchement)', c: L => { const d = L.dev.pve04; return !!d && d.rack === 'R02' && d.face === 'front' && d.pos != null && d.pos + 1 <= 30; } },
    { t: 'PSU1 sur pdu-r02-a et PSU2 sur pdu-r02-b, toutes deux sur la phase L3', c: L => { const d = L.dev.pve04; return !!d && A.sideOf(L, d.power.PSU1) === 'A' && A.sideOf(L, d.power.PSU2) === 'B' && A.legOf(L, d.power.PSU1) === 'L3' && A.legOf(L, d.power.PSU2) === 'L3' && d.power.PSU1.startsWith('pdu-r02-a') && d.power.PSU2.startsWith('pdu-r02-b'); } },
    { t: 'iDRAC de pve04 câblé sur un port de sw-oob01, étiquette R02-U<position>-BMC', c: L => { const d = L.dev.pve04; const cb = d && DC.cableOf(L, 'pve04', 'iDRAC'); if (!cb) return false; const peer = cb.a.dev === 'pve04' ? cb.b : cb.a; return peer.dev === 'sw-oob01' && cb.label === 'R02-U' + d.pos + '-BMC'; } },
    { t: 'Numéro de série 7XK2Q34 et numéro d\'inventaire AUR-SRV-0144 renseignés', c: L => { const d = L.dev.pve04; return !!d && d.serial === '7XK2Q34' && d.asset === 'AUR-SRV-0144'; } },
  ],
  hints: [
    'Regarde d\'abord <b>Baies › R02</b> : l\'élévation montre les U libres, le tableau des arrivées montre L1 à 61 %, L2 à 30 %, L3 vide.',
    '<b>Équipements › Ajouter</b> : nom <code>pve04</code>, rôle Hyperviseur, type PowerEdge R760, site Siège, baie R02, face avant, position 26 (occupe U26–U27), statut Actif, série et inventaire.',
    'Sur la fiche de pve04, onglet <b>Ports d\'alimentation</b> : PSU1 sur pdu-r02-a et PSU2 sur pdu-r02-b, une prise entre 17 et 24 (phase L3).',
    'Onglet <b>Interfaces</b> : <b>Connecter</b> l\'interface iDRAC à sw-oob01, port Gi1/0/4 (libre, réservé au nœud 4), étiquette <code>R02-U26-BMC</code> si tu l\'as posé en U26.',
  ],
  solutionSteps: [
    'Équipements › Ajouter un équipement : nom pve04, rôle Hyperviseur, type Dell PowerEdge R760, site Siège — salle S1, baie R02, face avant, position U26, statut Actif, numéro de série 7XK2Q34, numéro d\'inventaire AUR-SRV-0144. Créer.',
    'pve04 › Ports d\'alimentation › PSU1 › Connecter : pdu-r02-a, prise 17 (L3).',
    'pve04 › Ports d\'alimentation › PSU2 › Connecter : pdu-r02-b, prise 17 (L3).',
    'pve04 › Interfaces › iDRAC › Connecter : sw-oob01, Gi1/0/4, câble Cat 6A bleu, étiquette R02-U26-BMC.',
  ],
  solve: L => {
    const act = (op, a) => DC.act(L, op, a);
    act('device.create', { name: 'pve04', type: 'r760', role: 'hyp', site: 'siege', rack: 'R02', pos: 26, face: 'front', status: 'active', serial: '7XK2Q34', asset: 'AUR-SRV-0144' });
    act('power.connect', { device: 'pve04', port: 'PSU1', src: 'pdu-r02-a', outlet: 17 });
    act('power.connect', { device: 'pve04', port: 'PSU2', src: 'pdu-r02-b', outlet: 17 });
    act('iface.connect', { device: 'pve04', port: 'iDRAC', peer: 'sw-oob01', peerPort: 'Gi1/0/4', type: 'cat6a', label: 'R02-U26-BMC', color: 'bleu' });
  },
},
// ------------------------------------------------------------------------------------------- 4
{
  id: 'dc-4', n: 4, title: 'Le BMC de pve04', level: 'Intermédiaire', mins: 30,
  routers: { pve04: {}, 'adm-ql01': {} }, solOrder: ['pve04', 'adm-ql01'], consoles: ['netbox'], firstWindow: 't:pve04',
  brief: `<p>Mercredi 3 février. pve04 est monté, câblé et démarré sur Proxmox VE 9.1. Son contrôleur de gestion (iDRAC9) sort pourtant d'usine : <b>DHCP</b> sur un VLAN hors bande qui n'en a pas, compte <code>root</code> d'usine actif, et une configuration IPMI réinitialisée par le revendeur qui accepte la <b>suite de chiffrement 0</b> — une session sans authentification.</p>
<p>Tu as un shell root sur pve04 : configure le BMC <b>par l'interface locale</b> (KCS, <code>/dev/ipmi0</code>), puis vérifie depuis <code>adm-ql01</code>.</p>
<ul><li>Adresse fixe <code>10.98.0.24/24</code>, passerelle <code>10.98.0.1</code> (sans passerelle, ton poste en 10.10.10.0/24 ne pourra pas lui répondre).</li>
<li>Compte n° 3 <code>quentin</code>, administrateur sur le canal 1, mot de passe du coffre (<code>Oob-Aurora-2026</code>, le même que <code>$IPMI_PASSWORD</code> sur ton poste).</li>
<li>Compte d'usine n° 2 désactivé, suite 0 interdite (garde la suite 3 en ADMIN), reprise après coupure sur <code>previous</code>.</li></ul>`,
  objectives: [
    { t: 'BMC de pve04 en adresse fixe 10.98.0.24/24, passerelle 10.98.0.1', c: L => { const b = A.bmc(L, 'pve04'); return !!b && b.src === 'static' && b.ip === '10.98.0.24' && b.mask === '255.255.255.0' && b.gw === '10.98.0.1'; } },
    { t: 'Compte IPMI n° 3 « quentin » actif, ADMINISTRATOR sur le canal 1, mot de passe du coffre', c: L => { const b = A.bmc(L, 'pve04'); const u = b && b.users.find(x => x.id === 3); return !!u && u.name === 'quentin' && u.on && u.ipmi && u.chPriv === 4 && u.pw === 'Oob-Aurora-2026'; } },
    { t: 'Compte d\'usine n° 2 (root) désactivé', c: L => { const b = A.bmc(L, 'pve04'); const u = b && b.users.find(x => x.id === 2); return !!u && !u.on; } },
    { t: 'Suite de chiffrement 0 interdite, suite 3 conservée pour l\'administration', c: L => { const b = A.bmc(L, 'pve04'); return !!b && b.cipher[0] === 'X' && b.cipher[3] === 'a'; } },
    { t: 'Politique de reprise après coupure : previous', c: L => { const b = A.bmc(L, 'pve04'); return !!b && b.policy === 'previous'; } },
    { t: 'Session IPMI v2 (lanplus) réussie depuis adm-ql01 avec le compte quentin', c: L => ev(L, 'ipmi', e => e.dev === 'pve04' && e.user === 'quentin' && e.from === 'adm-ql01') },
  ],
  hints: [
    'Sur pve04, <code>ipmitool lan print 1</code> échoue : le pilote qui crée <code>/dev/ipmi0</code> n\'est pas chargé. <code>lsmod | grep ipmi</code> puis <code>modprobe ipmi_devintf</code>.',
    'Réseau : <code>ipmitool lan set 1 ipsrc static</code>, puis <code>ipaddr</code>, <code>netmask</code> et <code>defgw ipaddr</code>. Vérifie avec <code>ipmitool lan print 1</code>.',
    'Comptes : <code>ipmitool user set name 3 quentin</code>, <code>user set password 3 …</code>, <code>user priv 3 4 1</code>, <code>channel setaccess 1 3 link=on ipmi=on callin=on privilege=4</code>, <code>user enable 3</code>, puis <code>user disable 2</code>.',
    'Chiffrement : la chaîne <code>cipher_privs</code> a 15 positions (suites 0 à 14) : <code>ipmitool lan set 1 cipher_privs XXXaXXXXXXXXXXX</code>. Reprise : <code>ipmitool chassis policy previous</code>. Depuis adm-ql01 : <code>ipmitool -I lanplus -H pve04-bmc -U quentin -E chassis status</code>.',
  ],
  solution: {
    pve04: [
      'ipmitool lan print 1',
      'lsmod | grep ipmi',
      'modprobe ipmi_devintf',
      'ls -l /dev/ipmi0',
      'ipmitool mc info',
      'ipmitool lan print 1',
      'ipmitool lan set 1 ipsrc static',
      'ipmitool lan set 1 ipaddr 10.98.0.24',
      'ipmitool lan set 1 netmask 255.255.255.0',
      'ipmitool lan set 1 defgw ipaddr 10.98.0.1',
      'ipmitool user list 1',
      'ipmitool user set name 3 quentin',
      'ipmitool user set password 3 Oob-Aurora-2026',
      'ipmitool user priv 3 4 1',
      'ipmitool channel setaccess 1 3 link=on ipmi=on callin=on privilege=4',
      'ipmitool user enable 3',
      'ipmitool user disable 2',
      'ipmitool lan set 1 cipher_privs XXXaXXXXXXXXXXX',
      'ipmitool chassis policy previous',
      'ipmitool user list 1',
    ].join('\n'),
    'adm-ql01': [
      'ping -c 2 pve04-bmc',
      'ipmitool -I lanplus -H pve04-bmc -U quentin -E chassis status',
      'ipmitool -I lanplus -C 0 -H pve04-bmc -U root -P x chassis power status',
      'ipmitool -I lanplus -H pve04-bmc -U quentin -E sdr type Temperature',
    ].join('\n'),
  },
},
// ------------------------------------------------------------------------------------------- 5
{
  id: 'dc-5', n: 5, title: 'Point chaud en R05', level: 'Intermédiaire', mins: 30,
  routers: { 'adm-ql01': {} }, consoles: ['netbox'], firstWindow: 'topo',
  brief: `<p>Mardi 22 juin 2027, 15 h 40, 37 °C dehors. Le climatiseur <b>CLIM-2</b> s'est arrêté sur défaut haute pression ; le technicien arrive dans deux heures. <b>CLIM-1</b>, seul et en pleine chaleur, ne fournit plus que 82 % de sa puissance. Les sondes d'entrée d'air de <b>R05</b> dépassent 27 °C, la limite haute de l'enveloppe recommandée par l'ASHRAE.</p>
<p>Il faut faire baisser la chaleur produite <b>sans toucher à la production</b>. Les trois anciens hôtes VMware de R03 (<code>esx01</code> à <code>esx03</code>) sont vides depuis la migration vers Proxmox : ce sont eux que tu arrêtes, proprement, par leur BMC, avant de couper leurs prises pour que personne ne les relance.</p>
<ul><li>Mesure d'abord, par Redfish et IPMI : quelles machines, quelles températures ?</li>
<li>Aligne ensuite l'alerte « Inlet Temp » de <code>hv01</code> et <code>hv02</code> sur 27 °C : à 38 °C, l'alarme arrive trop tard.</li></ul>`,
  objectives: [
    { t: 'Températures d\'entrée d\'un serveur de R05 relevées par Redfish (Thermal ou ThermalSubsystem)', c: L => ev(L, 'redfish', e => ['hv01', 'hv02', 'sql-bil01'].includes(e.dev) && /Thermal|EnvironmentMetrics/.test(e.path)) },
    { t: 'esx01, esx02 et esx03 arrêtés proprement (arrêt logiciel, pas de coupure brutale)', c: L => ['esx01', 'esx02', 'esx03'].every(n => L.dev[n].chassis === 'off' && L.dev[n].offHow === 'graceful') },
    { t: 'Prises de esx01–esx03 coupées sur pdu-r03-a et pdu-r03-b (consignation)', c: L => ['esx01', 'esx02', 'esx03'].every(n => Object.values(L.dev[n].power).every(r => r && outletOff(L, r))) },
    { t: 'Plus aucun serveur de la salle S1 au-delà de 27 °C en entrée d\'air', c: L => A.maxInlet(L, 'siege') <= 27 },
    { t: 'Seuil « Inlet Temp » non critique de hv01 et hv02 abaissé à 27 °C', c: L => A.bmc(L, 'hv01').unc === 27 && A.bmc(L, 'hv02').unc === 27 },
    { t: 'Production intacte : pve01–03, hv01, hv02, sql-bil01, nas01 et fw01 toujours en marche', c: L => ['pve01', 'pve02', 'pve03', 'hv01', 'hv02', 'sql-bil01', 'nas01', 'fw01'].every(n => A.running(L, n)) && ev(L, 'power') },
  ],
  hints: [
    'Mesure : <code>curl -sk -u quentin:$IPMI_PASSWORD https://hv02-bmc/redfish/v1/Chassis/System.Embedded.1/Thermal | jq \'.Temperatures[] | {Name, ReadingCelsius}\'</code>, ou <code>ipmitool -I lanplus -H hv02-bmc -U quentin -E sdr type Temperature</code>.',
    'Un arrêt propre passe par l\'ACPI : <code>ipmitool … chassis power soft</code> ou Redfish <code>ResetType: GracefulShutdown</code>. <code>power off</code> coupe brutalement : à proscrire sur un hyperviseur.',
    'Les prises se trouvent avec <code>snmpwalk pdu-r03-a rPDU2OutletSwitchedStatusName</code> : esx01 en 1, esx02 en 9, esx03 en 17, sur les deux PDU. Coupure : <code>snmpset pdu-r03-a rPDU2OutletSwitchedControlCommand.1 i immediateOff</code>. Coupe <b>après</b> l\'arrêt : sans courant, le BMC ne répond plus.',
    'Seuil : <code>ipmitool -I lanplus -H hv01-bmc -U quentin -E sensor thresh "Inlet Temp" unc 27</code> (les guillemets sont nécessaires). Vérifie ensuite avec <code>sdr type Temperature</code> que tout est revenu sous 27 °C.',
  ],
  solution: { 'adm-ql01': [
    'curl -sk -u quentin:$IPMI_PASSWORD https://hv02-bmc/redfish/v1/Chassis/System.Embedded.1/Thermal | jq \'.Temperatures[] | {Name, ReadingCelsius}\'',
    'ipmitool -I lanplus -H hv01-bmc -U quentin -E sdr type Temperature',
    'ipmitool -I lanplus -H sql-bil01-bmc -U quentin -E sdr type Temperature',
    'curl -sk -u quentin:$IPMI_PASSWORD https://pve01-bmc/redfish/v1/Chassis/System.Embedded.1/EnvironmentMetrics | jq .TemperatureCelsius.Reading',
    'ipmitool -I lanplus -H esx01-bmc -U quentin -E dcmi power reading',
    'ipmitool -I lanplus -H esx01-bmc -U quentin -E chassis power soft',
    'ipmitool -I lanplus -H esx02-bmc -U quentin -E chassis power soft',
    'curl -sk -u quentin:$IPMI_PASSWORD -X POST -H \'Content-Type: application/json\' -d \'{"ResetType":"GracefulShutdown"}\' https://esx03-bmc/redfish/v1/Systems/System.Embedded.1/Actions/ComputerSystem.Reset',
    'ipmitool -I lanplus -H esx03-bmc -U quentin -E chassis power status',
    'snmpwalk pdu-r03-a rPDU2OutletSwitchedStatusName',
    'snmpset pdu-r03-a rPDU2OutletSwitchedControlCommand.1 i immediateOff rPDU2OutletSwitchedControlCommand.9 i immediateOff rPDU2OutletSwitchedControlCommand.17 i immediateOff',
    'snmpset pdu-r03-b rPDU2OutletSwitchedControlCommand.1 i immediateOff rPDU2OutletSwitchedControlCommand.9 i immediateOff rPDU2OutletSwitchedControlCommand.17 i immediateOff',
    'snmpwalk pdu-r03-b rPDU2OutletSwitchedStatusState',
    'ipmitool -I lanplus -H hv01-bmc -U quentin -E sensor thresh "Inlet Temp" unc 27',
    'ipmitool -I lanplus -H hv02-bmc -U quentin -E sensor thresh "Inlet Temp" unc 27',
    'ipmitool -I lanplus -H hv02-bmc -U quentin -E sensor get "Inlet Temp"',
    'ipmitool -I lanplus -H hv02-bmc -U quentin -E sdr type Temperature',
  ].join('\n') },
},
// ------------------------------------------------------------------------------------------- 6
{
  id: 'dc-6', n: 6, title: 'L\'alimentation fantôme de sql-bil01', level: 'Avancé', mins: 30,
  routers: { 'adm-ql01': {} }, consoles: ['netbox'], firstWindow: 't:adm-ql01',
  brief: `<p>Mardi 9 mars, 8 h. Centreon signale depuis deux jours « <i>Power Supply Redundancy Lost</i> » sur <code>sql-bil01</code>, le serveur de la base de billetterie (HPE ProLiant DL380 Gen11, iLO 6). Personne n'a rien remarqué : le serveur tourne… sur une seule alimentation.</p>
<p>Ta méthode doit être propre et traçable, comme pour un outil d'automatisation :</p>
<ul><li>ouvre une <b>session Redfish</b> (jeton <code>X-Auth-Token</code>) plutôt que d'envoyer ton mot de passe à chaque requête, et <b>ferme-la</b> en partant ;</li>
<li>trouve pourquoi PSU2 ne reçoit plus de courant, et corrige la cause, pas le symptôme ;</li>
<li><b>sauvegarde</b> le journal SEL dans ton répertoire avant de l'effacer, pour que le prochain incident ne soit pas noyé dans l'ancien ;</li>
<li>inscris le numéro d'inventaire <code>AUR-SRV-0117</code> dans le BMC (propriété Redfish <code>AssetTag</code>).</li></ul>`,
  objectives: [
    { t: 'Session Redfish ouverte sur l\'iLO de sql-bil01 (POST /redfish/v1/SessionService/Sessions)', c: L => ev(L, 'rf-session', e => e.dev === 'sql-bil01' && e.op === 'create') },
    { t: 'Cause corrigée : prise 17 de pdu-r05-b rallumée, les deux alimentations de sql-bil01 sous tension', c: L => L.pdu['pdu-r05-b'].outlets[16].on && DC.compute(L).dev['sql-bil01'].redundant },
    { t: 'Journal SEL de sql-bil01 sauvegardé dans un fichier de /home/quentin avant effacement', c: L => { const s = lastEv(L, 'sel-save', e => e.dev === 'sql-bil01' && e.n >= 4 && e.file.startsWith('/home/quentin/')); return !!s && A.file(L, 'adm-ql01', s.file) != null; } },
    { t: 'SEL effacé après la sauvegarde (il ne reste que « Log area reset/cleared »)', c: L => { const s = lastEv(L, 'sel-save', e => e.dev === 'sql-bil01' && e.n >= 4); const c = lastEv(L, 'sel-clear', e => e.dev === 'sql-bil01'); return !!s && !!c && c.id > s.id && A.bmc(L, 'sql-bil01').sel.length <= 2; } },
    { t: 'AssetTag « AUR-SRV-0117 » inscrit dans le BMC par Redfish', c: L => A.bmc(L, 'sql-bil01').asset === 'AUR-SRV-0117' },
    { t: 'Session Redfish fermée (DELETE) : plus aucune session ouverte sur sql-bil01', c: L => ev(L, 'rf-session', e => e.dev === 'sql-bil01' && e.op === 'delete') && !Object.keys(L.sessions['sql-bil01'] || {}).length },
  ],
  hints: [
    'Une session : <code>curl -sk -i -X POST -H \'Content-Type: application/json\' -d \'{"UserName":"quentin","Password":"…"}\' https://sql-bil01-bmc/redfish/v1/SessionService/Sessions</code>. Le jeton est dans l\'en-tête <code>X-Auth-Token</code> ; capture-le avec <code>export TOKEN=$(… | grep -i \'^X-Auth-Token\' | cut -d\' \' -f2)</code>.',
    'L\'iLO numérote ses ressources <code>/Systems/1</code> et <code>/Chassis/1</code>. <code>…/Chassis/1/Power | jq \'.PowerSupplies[] | {MemberId, LineInputVoltage, Status}\'</code> montre une alimentation sans tension d\'entrée : le bloc est sain, c\'est le courant qui manque.',
    'Côté PDU : <code>snmpwalk pdu-r05-b rPDU2OutletSwitchedStatusState</code> et <code>…StatusName</code>. Rallume avec <code>rPDU2OutletSwitchedControlCommand.17 i immediateOn</code>. Puis <code>ipmitool … sel save ~/sel-sql-bil01-20270309.txt</code> et <code>sel clear</code>.',
    'AssetTag : <code>curl -sk -H "X-Auth-Token: $TOKEN" -X PATCH -H \'Content-Type: application/json\' -d \'{"AssetTag":"AUR-SRV-0117"}\' https://sql-bil01-bmc/redfish/v1/Systems/1</code>. Pour fermer : récupère l\'URI de ta session dans <code>/SessionService/Sessions</code> et envoie un <code>DELETE</code> dessus.',
  ],
  solution: { 'adm-ql01': [
    'ipmitool -I lanplus -H sql-bil01-bmc -U quentin -E sel elist',
    'export TOKEN=$(curl -sk -i -X POST -H \'Content-Type: application/json\' -d \'{"UserName":"quentin","Password":"Oob-Aurora-2026"}\' https://sql-bil01-bmc/redfish/v1/SessionService/Sessions | grep -i \'^X-Auth-Token\' | cut -d\' \' -f2)',
    'curl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/Systems/1 | jq \'{Model, SerialNumber, AssetTag, Status}\'',
    'curl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/Chassis/1/Power | jq \'.PowerSupplies[] | {MemberId, LineInputVoltage, Status}\'',
    'snmpwalk pdu-r05-b rPDU2OutletSwitchedStatusName',
    'snmpget pdu-r05-b rPDU2OutletSwitchedStatusState.17',
    'snmpset pdu-r05-b rPDU2OutletSwitchedControlCommand.17 i immediateOn',
    'curl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/Chassis/1/Power | jq -r \'.Redundancy[0].Status.Health\'',
    'ipmitool -I lanplus -H sql-bil01-bmc -U quentin -E sel save ~/sel-sql-bil01-20270309.txt',
    'ipmitool -I lanplus -H sql-bil01-bmc -U quentin -E sel clear',
    'curl -sk -H "X-Auth-Token: $TOKEN" -X PATCH -H \'Content-Type: application/json\' -d \'{"AssetTag":"AUR-SRV-0117"}\' https://sql-bil01-bmc/redfish/v1/Systems/1',
    'curl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/Systems/1 | jq -r .AssetTag',
    'SID=$(curl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/SessionService/Sessions | jq -r \'.Members[0]."@odata.id"\')',
    'curl -sk -X DELETE -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc$SID',
    'ls -l ~',
  ].join('\n') },
},
// ------------------------------------------------------------------------------------------- 7
{
  id: 'dc-7', n: 7, title: 'La cage de Saint-Denis', level: 'Avancé', mins: 35,
  routers: {}, consoles: ['netbox'], firstWindow: 'c:netbox',
  brief: `<p>Lundi 12 avril. Le site de secours d'Aurora grandit : deux nœuds Proxmox (<code>pve-dr01</code>, <code>pve-dr02</code>) et un serveur de sauvegarde (<code>backup02</code>) viennent d'être livrés au quai de chargement d'<b>Ondalis</b>, à Saint-Denis. Ils sont enregistrés « en inventaire » dans la DCIM. Les techniciens d'Ondalis les monteront (<i>remote hands</i>) d'après ton plan.</p>
<p>Le contrat de la cage C12 engage <b>3 kW par baie</b> sur deux arrivées monophasées 16 A (voies A et B). Au-delà, Ondalis facture le dépassement et peut refuser l'installation.</p>
<ul><li>Les deux nœuds Proxmox dans <b>deux baies différentes</b> (une baie perdue ne doit pas emporter le cluster).</li>
<li>Chaque nouvel équipement alimenté par les deux voies, et aucune baie au-delà des 3 kW engagés.</li>
<li>Réserve <b>4 U</b> en C12-02 pour l'extension de stockage prévue fin 2027.</li>
<li>Enregistre l'interconnexion (cross-connect) commandée à Ondalis vers la cage de l'opérateur <b>Telvia</b> : référence <code>OND-XC-55821</code>, terminée sur le tiroir optique <code>pp-c12-01</code>.</li>
<li>Trace la demande d'intervention <i>remote hands</i> dans le journal de <code>pve-dr01</code>.</li></ul>`,
  objectives: [
    { t: 'pve-dr01 et pve-dr02 installés dans deux baies différentes de la cage C12, statut Actif', c: L => { const a = L.dev['pve-dr01'], b = L.dev['pve-dr02']; return !!a && !!b && /^C12-0[12]$/.test(a.rack || '') && /^C12-0[12]$/.test(b.rack || '') && a.rack !== b.rack && a.pos != null && b.pos != null && a.status === 'active' && b.status === 'active'; } },
    { t: 'backup02 installé dans la cage C12, statut Actif', c: L => { const d = L.dev.backup02; return !!d && /^C12-0[12]$/.test(d.rack || '') && d.pos != null && d.status === 'active'; } },
    { t: 'pve-dr01, pve-dr02 et backup02 alimentés par la voie A et la voie B', c: L => ['pve-dr01', 'pve-dr02', 'backup02'].every(n => A.fedAB(L, n) && Object.values(L.dev[n].power).every(Boolean)) },
    { t: 'Chaque baie ≤ 3 kW alloués (contrat) et aucune arrivée au-delà de 100 % disponible', c: L => { const c = DC.compute(L); return ['C12-01', 'C12-02'].every(r => c.rack[r].alloc <= 3000 && ['A', 'B'].every(s => c.feed['SDN2-' + r + '-' + s].pct <= 100)); } },
    { t: 'Réservation d\'au moins 4 U en C12-02 pour l\'extension 2027', c: L => L.reservations.some(r => r.rack === 'C12-02' && r.units.length >= 4) },
    { t: 'Cross-connect OND-XC-55821 (Ondalis) enregistré, terminé sur pp-c12-01', c: L => { const x = L.circuits['OND-XC-55821']; return !!x && x.provider === 'ondalis' && x.type === 'cross-connect' && !!x.termA && x.termA.dev === 'pp-c12-01'; } },
    { t: 'Entrée de journal sur pve-dr01 traçant la demande remote hands', c: L => L.journal.some(j => j.obj === 'device:pve-dr01' && /remote hands|intervention/i.test(j.comment)) },
  ],
  hints: [
    'Ouvre <b>Plugins › Capacité</b> (ou la fiche de chaque baie) : C12-01 a déjà 2,04 kW alloués, C12-02 est vide. Un R760 compte 900 W, le R760xd2 600 W.',
    'Pour chaque équipement en inventaire : <b>Modifier</b> → baie, position, face avant, statut Actif. pve-dr01 en C12-01 (U26 est libre), pve-dr02 et backup02 en C12-02.',
    'Les PDU de la cage sont monophasés : toutes les prises sont sur la même phase, choisis simplement une prise libre sur <code>pdu-c12-0x-a</code> et la même sur <code>-b</code>. <b>Baies › Réservations › Ajouter</b> pour les 4 U (ex. <code>30-33</code>).',
    '<b>Circuits › Ajouter</b> : CID OND-XC-55821, fournisseur Ondalis, type Cross-connect, terminaison A sur pp-c12-01 port FP1, extrémité Z « Telvia, MMR SDN2 ». Puis, sur pve-dr01, onglet <b>Journal</b> : une entrée « info » mentionnant la demande remote hands.',
  ],
  solutionSteps: [
    'pve-dr01 › Modifier : baie C12-01, position U26, face avant, statut Actif.',
    'pve-dr01 › Ports d\'alimentation : PSU1 sur pdu-c12-01-a prise 10, PSU2 sur pdu-c12-01-b prise 10.',
    'pve-dr02 › Modifier : baie C12-02, position U20, face avant, statut Actif ; PSU1 sur pdu-c12-02-a prise 1, PSU2 sur pdu-c12-02-b prise 1.',
    'backup02 › Modifier : baie C12-02, position U10, face avant, statut Actif ; PSU1 sur pdu-c12-02-a prise 2, PSU2 sur pdu-c12-02-b prise 2.',
    'Baies › Réservations › Ajouter : baie C12-02, unités 30-33, description « Extension stockage fin 2027 ».',
    'Circuits › Ajouter : CID OND-XC-55821, fournisseur Ondalis, type Cross-connect, terminaison A pp-c12-01 FP1, extrémité Z « Telvia, MMR SDN2, baie M12 ».',
    'pve-dr01 › Journal › Ajouter : type Info, « Demande d\'intervention remote hands Ondalis RH-20427 : montage pve-dr01, pve-dr02, backup02 selon le plan DCIM ».',
  ],
  solve: L => {
    const act = (op, a) => DC.act(L, op, a);
    act('device.edit', { name: 'pve-dr01', rack: 'C12-01', pos: 26, face: 'front', status: 'active' });
    act('power.connect', { device: 'pve-dr01', port: 'PSU1', src: 'pdu-c12-01-a', outlet: 10 });
    act('power.connect', { device: 'pve-dr01', port: 'PSU2', src: 'pdu-c12-01-b', outlet: 10 });
    act('device.edit', { name: 'pve-dr02', rack: 'C12-02', pos: 20, face: 'front', status: 'active' });
    act('power.connect', { device: 'pve-dr02', port: 'PSU1', src: 'pdu-c12-02-a', outlet: 1 });
    act('power.connect', { device: 'pve-dr02', port: 'PSU2', src: 'pdu-c12-02-b', outlet: 1 });
    act('device.edit', { name: 'backup02', rack: 'C12-02', pos: 10, face: 'front', status: 'active' });
    act('power.connect', { device: 'backup02', port: 'PSU1', src: 'pdu-c12-02-a', outlet: 2 });
    act('power.connect', { device: 'backup02', port: 'PSU2', src: 'pdu-c12-02-b', outlet: 2 });
    act('reservation.add', { rack: 'C12-02', units: '30-33', desc: 'Extension stockage fin 2027' });
    act('circuit.add', { cid: 'OND-XC-55821', provider: 'ondalis', type: 'cross-connect', site: 'stdenis', termDev: 'pp-c12-01', termPort: 'FP1', termZ: 'Telvia, MMR SDN2, baie M12', desc: 'Fibre OS2 vers la cage Telvia' });
    act('journal.add', { obj: 'device:pve-dr01', kind: 'info', comment: 'Demande d\'intervention remote hands Ondalis RH-20427 : montage pve-dr01, pve-dr02, backup02 selon le plan DCIM.' });
  },
},
// ------------------------------------------------------------------------------------------- 8
{
  id: 'dc-8', n: 8, title: 'La nuit de l\'essai groupe', level: 'Avancé', mins: 45,
  routers: { 'adm-ql01': {} }, consoles: ['netbox'], firstWindow: 'c:netbox',
  brief: `<p>Samedi 18 septembre 2027, 7 h 20. À 7 h 30, Enedis coupe l'arrivée du siège pour un essai de bascule sur le <b>groupe électrogène</b> : dix secondes sur batteries, puis le groupe reprend la salle pendant trente minutes. Karim a validé l'essai à une condition : <b>aucun équipement ne s'éteint</b>.</p>
<p>Le tour de salle de 7 h 05 laisse trois doutes :</p>
<ul><li><code>ups-b</code> a reçu ses batteries neuves mardi ; le technicien l'aurait laissé en <b>by-pass</b>.</li>
<li>Un serveur de R04 n'apparaîtrait plus que sur une voie.</li>
<li>R05 n'a toujours pas ses <b>obturateurs</b> : pendant les trois minutes où les climatiseurs redémarrent sur le groupe, l'air chaud recircule.</li></ul>
<p>Corrige, prouve par la <b>simulation de panne</b> (perte de la voie A, puis de la voie B) que la salle tient, lance l'<b>essai de bascule</b> dans le module Énergie et froid, et consigne le compte rendu dans le journal du site.</p>`,
  objectives: [
    { t: 'ups-b sorti du by-pass : de nouveau en double conversion', c: L => L.ups['ups-b'].mode === 'online' },
    { t: 'nas01 de nouveau alimenté par la voie A et par la voie B', c: L => A.fedAB(L, 'nas01') && Object.values(L.dev.nas01.power).every(Boolean) },
    { t: 'R05 : un obturateur sur chaque U libre', c: L => DC.openUnits(L, 'R05').length === 0 },
    { t: 'Simulations « perte de la voie A » et « perte de la voie B » au vert (dernier passage de chacune)', c: L => ['voie-a', 'voie-b'].every(k => { const e = lastEv(L, 'whatif', x => x.key === k); return !!e && e.ok; }) },
    { t: 'Essai de bascule secteur → groupe réussi : aucun équipement éteint, aucun pic au-delà de 29 °C', c: L => L.tests.length > 0 && L.tests[L.tests.length - 1].ok },
    { t: 'Compte rendu de l\'essai dans le journal du site Siège (entrée de type Succès)', c: L => L.journal.some(j => j.obj === 'site:siege' && j.kind === 'success' && /essai|bascule|groupe/i.test(j.comment)) },
  ],
  hints: [
    'Le tableau de bord <b>Énergie et froid</b> montre ups-b en orange. Au terminal : <code>upsc ups-b ups.status</code> (<code>OL BYPASS</code>) et <code>snmpget ups-b upsOutputSource.0</code>. En by-pass, l\'onduleur ne protège plus rien : la moindre coupure passe directement.',
    'Sortie du by-pass : <code>upscmd -u upsadmin -p … ups-b bypass.stop</code>, puis vérifie <code>ups.status</code>. Dans la DCIM, <b>Baies › R04</b> : le tableau des ports d\'alimentation de nas01 montre PSU1 « non raccordé ».',
    'nas01 › Ports d\'alimentation › PSU1 › Connecter sur pdu-r04-a prise 1. Pour R05, la fiche de la baie propose <b>Poser des obturateurs</b> sur les U libres.',
    '<b>Énergie et froid › Simulation de panne</b> : lance « Perte de la voie A » puis « Perte de la voie B ». Quand les deux sont vertes, <b>Essai de bascule</b> › Lancer l\'essai. Termine par <b>Sites › Siège › Journal</b>, type Succès.',
  ],
  solution: { 'adm-ql01': [
    'upsc ups-a ups.status',
    'upsc ups-b ups.status',
    'snmpget ups-b upsOutputSource.0 upsBatteryStatus.0',
    'upscmd -u upsadmin -p Ups-Aurora-2026 ups-b bypass.stop',
    'upsc ups-b ups.status',
    'snmpwalk -Oq pdu-r04-b rPDU2OutletSwitchedStatusName',
  ].join('\n') },
  solutionSteps: [
    'Terminal adm-ql01 : upscmd -u upsadmin -p Ups-Aurora-2026 ups-b bypass.stop, puis upsc ups-b ups.status doit afficher OL.',
    'DCIM › Équipements › nas01 › Ports d\'alimentation : connecter PSU1 à pdu-r04-a prise 1.',
    'DCIM › Baies › R05 › Poser des obturateurs sur tous les U libres.',
    'Énergie et froid › Simulation de panne : lancer « Perte de la voie A » puis « Perte de la voie B » ; les deux doivent être vertes.',
    'Énergie et froid › Essai de bascule : Lancer l\'essai. Résultat attendu : aucun équipement éteint.',
    'Sites › Siège › Journal › Ajouter : type Succès, « Essai de bascule groupe du 18/09 réussi, aucun équipement éteint, ups-b remis en double conversion ».',
  ],
  solve: L => {
    const act = (op, a) => DC.act(L, op, a);
    L.ups['ups-b'].mode = 'online'; DC.log(L, 'upscmd', { ups: 'ups-b', cmd: 'bypass.stop' });
    act('power.connect', { device: 'nas01', port: 'PSU1', src: 'pdu-r04-a', outlet: 1 });
    act('rack.blanks', { rack: 'R05', units: 'all' });
    act('whatif', { key: 'voie-a' }); act('whatif', { key: 'voie-b' });
    act('genset.test', {});
    act('journal.add', { obj: 'site:siege', kind: 'success', comment: 'Essai de bascule groupe du 18/09 réussi : aucun équipement éteint, ups-b remis en double conversion, R05 obturée.' });
  },
},
];

G.LABS = LABS;
DC.LABS = LABS; // référence conservée : app/loader.js supprime G.LABS après chargement
})(typeof window !== 'undefined' ? window : globalThis);
