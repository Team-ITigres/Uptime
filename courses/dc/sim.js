/* Uptime · Datacenter physique — modèle de la salle S1 du siège, de la cage C12 de Saint-Denis et du local du stade.
   Modèle pur, sans DOM : sites, baies, équipements, PDU, arrivées, onduleurs, froid, BMC, câbles, circuits, journal.
   Le terminal (engine.js) et la console DCIM (console.js) lisent et modifient le même état L par cette API. */
(function (G) {
'use strict';

const DC = G.DCX = {};
const clone = v => JSON.parse(JSON.stringify(v));
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
function hash(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const jitter = (k, spread) => 1 - spread + 2 * spread * (hash(k) % 1000) / 999;
class DcError extends Error { constructor(m) { super(m); this.dc = true; } }
const fail = m => { throw new DcError(m); };
DC.hash = hash; DC.r1 = r1; DC.r2 = r2; DC.clone = clone; DC.fail = fail;

// ------------------------------------------------------------------ catalogue des types d'équipements (fabricant / modèle réels, sans logo)
// meas = consommation mesurée typique (W), alloc = puissance allouée au budget (W) : ce que chaque alimentation doit pouvoir porter seule.
const TYPES = {
  r760:    { mfr: 'Dell', model: 'PowerEdge R760', slug: 'dell-poweredge-r760', u: 2, depth: 772, kg: 28.6, psu: ['PSU1', 'PSU2'], psuW: 1400, meas: 610, alloc: 900, bmc: 'iDRAC9', mgmt: 'iDRAC', rf: 'dell', fw: '7.10.70.00', bios: '2.3.5', cpu: '2 × Intel Xeon Gold 6430', ram: 1024 },
  r740:    { mfr: 'Dell', model: 'PowerEdge R740', slug: 'dell-poweredge-r740', u: 2, depth: 715, kg: 28.2, psu: ['PSU1', 'PSU2'], psuW: 1100, meas: 480, alloc: 750, bmc: 'iDRAC9', mgmt: 'iDRAC', rf: 'dell', fw: '7.00.00.173', bios: '2.21.2', cpu: '2 × Intel Xeon Silver 4214', ram: 384 },
  r760xd2: { mfr: 'Dell', model: 'PowerEdge R760xd2', slug: 'dell-poweredge-r760xd2', u: 2, depth: 853, kg: 36.4, psu: ['PSU1', 'PSU2'], psuW: 1400, meas: 390, alloc: 600, bmc: 'iDRAC9', mgmt: 'iDRAC', rf: 'dell', fw: '7.10.70.00', bios: '1.4.2', cpu: '1 × Intel Xeon Silver 4510', ram: 128 },
  r360:    { mfr: 'Dell', model: 'PowerEdge R360', slug: 'dell-poweredge-r360', u: 1, depth: 597, kg: 13.2, psu: ['PSU1'], psuW: 700, meas: 160, alloc: 260, bmc: 'iDRAC9', mgmt: 'iDRAC', rf: 'dell', fw: '7.10.50.10', bios: '1.6.1', cpu: '1 × Intel Xeon E-2488', ram: 64 },
  r660:    { mfr: 'Dell', model: 'PowerEdge R660', slug: 'dell-poweredge-r660', u: 1, depth: 822, kg: 18.9, psu: ['PSU1', 'PSU2'], psuW: 1100, meas: 330, alloc: 520, bmc: 'iDRAC9', mgmt: 'iDRAC', rf: 'dell', fw: '7.10.70.00', bios: '2.3.5', cpu: '2 × Intel Xeon Silver 4416+', ram: 256 },
  dl380:   { mfr: 'HPE', model: 'ProLiant DL380 Gen11', slug: 'hpe-proliant-dl380-gen11', u: 2, depth: 730, kg: 27.4, psu: ['PSU1', 'PSU2'], psuW: 1000, meas: 500, alloc: 800, bmc: 'iLO 6', mgmt: 'iLO', rf: 'hpe', fw: '1.62', bios: 'U54 v2.36', cpu: '2 × Intel Xeon Gold 5418Y', ram: 512 },
  pa3410:  { mfr: 'Palo Alto Networks', model: 'PA-3410', slug: 'pa-3410', u: 1, depth: 508, kg: 9.1, psu: ['PSU1', 'PSU2'], psuW: 650, meas: 190, alloc: 300, net: true },
  c9500:   { mfr: 'Cisco', model: 'Catalyst C9500-24Y4C', slug: 'c9500-24y4c', u: 1, depth: 457, kg: 8.6, psu: ['PS1', 'PS2'], psuW: 650, meas: 235, alloc: 350, net: true },
  c9300:   { mfr: 'Cisco', model: 'Catalyst C9300-24T', slug: 'c9300-24t', u: 1, depth: 445, kg: 7.4, psu: ['PS1', 'PS2'], psuW: 350, meas: 120, alloc: 200, net: true },
  c9200l:  { mfr: 'Cisco', model: 'Catalyst C9200L-48T-4G', slug: 'c9200l-48t-4g', u: 1, depth: 295, kg: 4.3, psu: ['PS1'], psuW: 125, meas: 46, alloc: 70, net: true, ports: 48 },
  pp24:    { mfr: 'Générique', model: 'Panneau de brassage 24 × RJ45 Cat 6A', slug: 'pp-24-cat6a', u: 1, depth: 120, kg: 1.6, psu: [], passive: true, ports: 24 },
  pplc:    { mfr: 'Générique', model: 'Tiroir optique 12 × LC duplex OS2', slug: 'tiroir-lc-os2', u: 1, depth: 300, kg: 2.1, psu: [], passive: true, ports: 12 },
  pdu3:    { mfr: 'APC', model: 'Rack PDU 2G MBO Switched 0U, 3Ø 400 V 16 A, 24 prises', slug: 'apc-rpdu2g-3ph-16a', u: 0, depth: 0, kg: 7.2, psu: ['Entrée'], pdu: true, phases: 3, volts: 400, amps: 16, outlets: 24 },
  pdu1:    { mfr: 'APC', model: 'Rack PDU 2G MBO Switched 0U, 1Ø 230 V 16 A, 24 prises', slug: 'apc-rpdu2g-1ph-16a', u: 0, depth: 0, kg: 5.4, psu: ['Entrée'], pdu: true, phases: 1, volts: 230, amps: 16, outlets: 24 },
  ats:     { mfr: 'APC', model: 'Rack ATS AP4423A (16 A, 8 × C13)', slug: 'apc-rack-ats-16a', u: 1, depth: 280, kg: 4.1, psu: ['Entrée A', 'Entrée B'], ats: true, outlets: 8, meas: 8, alloc: 10 },
};
DC.TYPES = TYPES;
DC.ROLES = { hyp: 'Hyperviseur', srv: 'Serveur', sto: 'Stockage', bak: 'Sauvegarde', fw: 'Pare-feu', sw: 'Commutateur', oob: 'Commutateur OOB', pp: 'Brassage', pdu: 'PDU', ats: 'Commutateur de transfert', db: 'Base de données' };
DC.STATUS = { active: 'Actif', planned: 'Planifié', staged: 'En préparation', offline: 'Hors ligne', inventory: 'Inventaire', decommissioning: 'Mise hors service', failed: 'En panne' };
DC.PROVIDERS = { ondalis: 'Ondalis', telvia: 'Telvia', enedis: 'Enedis' };
DC.LEGS = ['L1', 'L2', 'L3'];
const PF = 0.95;           // facteur de puissance des alimentations serveur
const VPH = 230;           // tension phase-neutre
DC.PF = PF;

// ------------------------------------------------------------------ construction du monde
const SITES = {
  siege: { name: 'Siège — salle S1', slug: 'siege', facility: 'Aurora, bâtiment B, rez-de-chaussée', status: 'active', tz: 'Europe/Paris', region: 'Île-de-France', tenant: 'Aurora', desc: 'Salle serveurs principale : 6 baies, allée froide confinée, 2 climatiseurs in-row, 2 onduleurs 40 kW (voies A et B), groupe électrogène 250 kVA partagé avec le bâtiment.', floor: 1000 },
  stdenis: { name: 'Saint-Denis — Ondalis SDN2', slug: 'saint-denis', facility: 'Ondalis SDN2, salle 2, cage C12', status: 'active', tz: 'Europe/Paris', region: 'Île-de-France', tenant: 'Aurora', desc: 'Site de secours tiède en colocation : cage C12, 2 baies, 2 × 16 A monophasé par baie, 3 kW engagés par baie.', floor: 1200 },
  stade: { name: 'Stade — local technique LT-1', slug: 'stade', facility: 'Stade, tribune nord, niveau -1', status: 'active', tz: 'Europe/Paris', region: 'Île-de-France', tenant: 'Aurora', desc: 'Local réseau du stade : une baie, un onduleur Smart-UPS SRT 3000 surveillé par apcupsd sur srv-lt01.', floor: 500 },
};

function mkRack(id, site, row, extra) {
  return Object.assign({ id, site, loc: site === 'siege' ? 'Salle S1' : site === 'stdenis' ? 'Cage C12' : 'LT-1', row, u: 42, width: 600, depth: 1200, kg: 130,
    maxKg: 1500, floorKg: 720, status: 'active', role: 'Serveurs', blanks: [], desc: '', engagedKW: null, tenant: 'Aurora', airflow: 'front-to-rear' }, extra || {});
}
function mkPdu(L, name, rack, side, feed, type) {
  const T = TYPES[type];
  const outlets = [];
  for (let n = 1; n <= T.outlets; n++) outlets.push({ n, leg: T.phases === 3 ? DC.LEGS[Math.floor((n - 1) / 8)] : 'L1', on: true, name: 'Outlet ' + n, kind: n % 8 === 0 || n % 8 === 7 ? 'C19' : 'C13' });
  L.pdu[name] = { rack, side, feed, outlets, near: [13, 13, 13].slice(0, T.phases), over: [16, 16, 16].slice(0, T.phases) };
  L.dev[name] = mkDev(name, type, { rack, site: L.racks[rack].site, pos: null, face: 'rear', role: 'pdu', power: {}, serial: 'ZA' + (2100000000 + hash(name) % 99999999), ip: null });
}
function mkDev(name, type, o) {
  const T = TYPES[type];
  return Object.assign({ name, type, site: 'siege', rack: null, pos: null, face: 'front', role: 'srv', status: 'active', serial: '', asset: '',
    power: Object.fromEntries((T.psu || []).map(p => [p, null])), chassis: 'on', offHow: '', capW: null, capOn: false, ifaces: {}, comments: '', crit: false, ip: null }, o || {});
}
function mkBmc(L, name, ip, o) {
  const T = TYPES[L.dev[name].type];
  L.dev[name].bmc = Object.assign({
    ip, mask: '255.255.255.0', gw: '10.98.0.1', src: 'static', mac: mac(name), vlan: 0, access: true,
    cipher: T.rf === 'hpe' ? 'XXXaXXXXXXXXXXX' : 'XXXaXXXXXXXXXXX',
    users: [{ id: 1, name: '', on: false, priv: 0, pw: null }, { id: 2, name: T.rf === 'hpe' ? 'Administrator' : 'root', on: false, priv: 4, pw: 'usine' }, { id: 3, name: 'quentin', on: true, priv: 4, pw: 'Oob-Aurora-2026' }, { id: 4, name: 'supervision', on: true, priv: 2, pw: 'Oob-Aurora-2026' }],
    policy: 'previous', sel: [], identify: 0, unc: 38, ucr: 42, asset: '', loc: false, fw: T.fw,
  }, o || {});
  L.dev[name].bmc.users.forEach(u => { u.callin = true; u.link = !!u.on; u.ipmi = !!u.on; u.chPriv = u.on ? u.priv : 0; });
}
function mac(name) { const h = hash(name + 'mac'); return ['d0', '8e', '79', (h & 255).toString(16).padStart(2, '0'), ((h >> 8) & 255).toString(16).padStart(2, '0'), ((h >> 16) & 255).toString(16).padStart(2, '0')].join(':'); }
function plug(L, dev, port, ref) { L.dev[dev].power[port] = ref; }

function world() {
  const L = { v: 1, lab: '', n: 0, now: Date.UTC(2027, 0, 4, 7, 40) / 1000, seq: 0, ev: [], R: {}, ui: { route: 'home' }, ver: 0,
    sites: clone(SITES), racks: {}, dev: {}, pdu: {}, ats: {}, feeds: {}, panels: {}, ups: {}, cables: {}, circuits: {}, reservations: [], journal: [], changelog: [],
    grid: { mains: true, genset: { state: 'stopped', fuel: 86, kva: 250, model: 'Groupe électrogène 250 kVA (HVO)', lastTest: '2027-08-21' }, ats: 'normal' },
    cool: { units: { 'CLIM-1': { cap: 8, state: 'run', derate: 1, pos: 'Rangée A, entre R01 et R02' }, 'CLIM-2': { cap: 8, state: 'run', derate: 1, pos: 'Rangée B, entre R05 et R06' } }, setpoint: 22, outdoor: 9, door: 'closed', rh: 44 },
    stadeUps: { status: 'ONLINE', load: 38, charge: 100, timeleft: 21, selftest: 'OK', battdate: '2022-03-14', linev: 231 },
    sessions: {}, files: {}, mods: {}, whatif: null, tests: [], cableSeq: 100, journalSeq: 0, resSeq: 0, circSeq: 0 };
  // ----- siège : 6 baies en deux rangées autour d'une allée froide confinée
  const rowOf = id => ['R01', 'R02', 'R03'].includes(id) ? 'Rangée A' : 'Rangée B';
  const rackDesc = { R01: 'Réseau et sécurité', R02: 'Cluster Proxmox aurora-pve', R03: 'Héritage VMware et sauvegarde', R04: 'Stockage', R05: 'Windows et SQL', R06: 'Réserve' };
  for (const id of ['R01', 'R02', 'R03', 'R04', 'R05', 'R06']) {
    L.racks[id] = mkRack(id, 'siege', rowOf(id), { desc: rackDesc[id], serial: 'APC-AR3300-' + (hash(id) % 90000 + 10000) });
    for (const s of ['A', 'B']) {
      const f = id + '-' + s;
      L.feeds[f] = { name: f, panel: 'TD-OND-' + s, rack: id, volts: 400, amps: 16, phase: 'three', maxUtil: 80, type: s === 'A' ? 'primary' : 'redundant', status: 'active', supply: 'ac', cb: 'Q' + (id.slice(1) * 1 + (s === 'B' ? 10 : 0)) };
      mkPdu(L, 'pdu-' + id.toLowerCase() + '-' + s.toLowerCase(), id, s, f, 'pdu3');
    }
  }
  L.panels['TD-OND-A'] = { site: 'siege', loc: 'Salle S1', ups: 'ups-a', desc: 'Tableau divisionnaire en aval de l\'onduleur A' };
  L.panels['TD-OND-B'] = { site: 'siege', loc: 'Salle S1', ups: 'ups-b', desc: 'Tableau divisionnaire en aval de l\'onduleur B' };
  for (const [u, s] of [['ups-a', 'A'], ['ups-b', 'B']]) L.ups[u] = { name: u, side: s, model: 'Galaxy VS 40 kW', mfr: 'APC by Schneider Electric', kw: 40, mode: 'online', health: 1, charge: 100, lowRt: 300, test: 'No test initiated', beeper: 'enabled', battDate: '2023-05-22', serial: 'QD' + (2300000000 + hash(u) % 99999999), temp: 24.5, ip: s === 'A' ? '10.98.0.201' : '10.98.0.202', fw: 'UPS 09.4 / NMC 3.2.1' };
  // ----- équipements du siège
  const add = (name, type, rack, pos, role, o) => { L.dev[name] = mkDev(name, type, Object.assign({ rack, pos, role, site: L.racks[rack].site, serial: serialOf(name, type) }, o || {})); return L.dev[name]; };
  add('pp-r01-01', 'pp24', 'R01', 42, 'pp'); add('pp-r01-02', 'pplc', 'R01', 41, 'pp');
  add('fw01', 'pa3410', 'R01', 38, 'fw', { crit: true });
  add('sw-core01', 'c9500', 'R01', 36, 'sw', { crit: true }); add('sw-core02', 'c9500', 'R01', 35, 'sw', { crit: true });
  add('sw-oob01', 'c9200l', 'R01', 33, 'oob'); add('ats-r01', 'ats', 'R01', 31, 'ats');
  plug(L, 'fw01', 'PSU1', 'pdu-r01-a:1'); plug(L, 'fw01', 'PSU2', 'pdu-r01-b:1');
  plug(L, 'sw-core01', 'PS1', 'pdu-r01-a:9'); plug(L, 'sw-core01', 'PS2', 'pdu-r01-b:9');
  plug(L, 'sw-core02', 'PS1', 'pdu-r01-a:17'); plug(L, 'sw-core02', 'PS2', 'pdu-r01-b:17');
  plug(L, 'ats-r01', 'Entrée A', 'pdu-r01-a:2'); plug(L, 'ats-r01', 'Entrée B', 'pdu-r01-b:2');
  plug(L, 'sw-oob01', 'PS1', 'ats-r01:1');
  L.ats['ats-r01'] = { pref: 'A', outlets: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, on: true })) };
  for (const [n, u] of [['pve01', 20], ['pve02', 22], ['pve03', 24], ['pve04', 26]]) add(n, 'r760', 'R02', u, 'hyp', { crit: n !== 'pve04', asset: n === 'pve04' ? '' : 'AUR-SRV-01' + (40 + +n.slice(-1)) });
  plug(L, 'pve01', 'PSU1', 'pdu-r02-a:1'); plug(L, 'pve01', 'PSU2', 'pdu-r02-b:1');
  plug(L, 'pve02', 'PSU1', 'pdu-r02-a:2'); plug(L, 'pve02', 'PSU2', 'pdu-r02-b:2');
  plug(L, 'pve03', 'PSU1', 'pdu-r02-a:9'); plug(L, 'pve03', 'PSU2', 'pdu-r02-b:9');
  plug(L, 'pve04', 'PSU1', 'pdu-r02-a:17'); plug(L, 'pve04', 'PSU2', 'pdu-r02-b:17');
  for (const [n, u] of [['esx01', 10], ['esx02', 12], ['esx03', 14]]) add(n, 'r740', 'R03', u, 'hyp', { status: 'decommissioning', asset: 'AUR-SRV-00' + (60 + +n.slice(-1)) });
  add('backup01', 'r360', 'R03', 8, 'bak', { asset: 'AUR-SRV-0091' }); add('ats-r03', 'ats', 'R03', 6, 'ats');
  plug(L, 'esx01', 'PSU1', 'pdu-r03-a:1'); plug(L, 'esx01', 'PSU2', 'pdu-r03-b:1');
  plug(L, 'esx02', 'PSU1', 'pdu-r03-a:9'); plug(L, 'esx02', 'PSU2', 'pdu-r03-b:9');
  plug(L, 'esx03', 'PSU1', 'pdu-r03-a:17'); plug(L, 'esx03', 'PSU2', 'pdu-r03-b:17');
  plug(L, 'ats-r03', 'Entrée A', 'pdu-r03-a:2'); plug(L, 'ats-r03', 'Entrée B', 'pdu-r03-b:10');
  plug(L, 'backup01', 'PSU1', 'ats-r03:1');
  L.ats['ats-r03'] = { pref: 'A', outlets: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, on: true })) };
  add('nas01', 'dl380', 'R04', 10, 'sto', { crit: true, asset: 'AUR-SRV-0102' }); add('stor01', 'r760xd2', 'R04', 13, 'sto', { asset: 'AUR-SRV-0131' });
  plug(L, 'nas01', 'PSU1', 'pdu-r04-a:1'); plug(L, 'nas01', 'PSU2', 'pdu-r04-b:1');
  plug(L, 'stor01', 'PSU1', 'pdu-r04-a:9'); plug(L, 'stor01', 'PSU2', 'pdu-r04-b:9');
  add('hv01', 'r760', 'R05', 14, 'hyp', { crit: true, asset: 'AUR-SRV-0111' }); add('hv02', 'r760', 'R05', 16, 'hyp', { crit: true, asset: 'AUR-SRV-0112' });
  add('sql-bil01', 'dl380', 'R05', 18, 'db', { crit: true, asset: '' });
  plug(L, 'hv01', 'PSU1', 'pdu-r05-a:1'); plug(L, 'hv01', 'PSU2', 'pdu-r05-b:1');
  plug(L, 'hv02', 'PSU1', 'pdu-r05-a:9'); plug(L, 'hv02', 'PSU2', 'pdu-r05-b:9');
  plug(L, 'sql-bil01', 'PSU1', 'pdu-r05-a:17'); plug(L, 'sql-bil01', 'PSU2', 'pdu-r05-b:17');
  add('pp-r06-01', 'pp24', 'R06', 42, 'pp');
  // ----- obturateurs : toutes les baies sont comblées sauf R05 (point faible connu)
  for (const id of ['R01', 'R02', 'R03', 'R04', 'R06']) L.racks[id].blanks = freeUnits(L, id);
  L.racks.R05.blanks = freeUnits(L, 'R05').filter(u => u < 10 || u > 34);
  // ----- BMC (réseau hors bande VLAN 98, 10.98.0.0/24)
  const bmcIp = { pve01: 21, pve02: 22, pve03: 23, pve04: 24, esx01: 31, esx02: 32, esx03: 33, backup01: 35, nas01: 41, stor01: 42, hv01: 51, hv02: 52, 'sql-bil01': 53 };
  for (const [n, o] of Object.entries(bmcIp)) mkBmc(L, n, '10.98.0.' + o);
  L.pdu['pdu-r01-a'].ip = '10.98.0.101';
  Object.keys(L.pdu).forEach((p, i) => { L.pdu[p].ip = '10.98.0.' + (101 + i); });
  // ----- câbles de données : BMC vers sw-oob01, liaisons cœur
  let port = 1;
  for (const n of Object.keys(bmcIp)) { if (n === 'pve04') { port++; continue; } cable(L, { dev: n, port: TYPES[L.dev[n].type].mgmt }, { dev: 'sw-oob01', port: 'Gi1/0/' + port }, 'cat6a', L.dev[n].rack + '-U' + L.dev[n].pos + '-BMC', 'bleu'); port++; }
  cable(L, { dev: 'sw-core01', port: 'Te1/0/1' }, { dev: 'fw01', port: 'ethernet1/1' }, 'dac', 'R01-CORE01-FW01', 'noir');
  cable(L, { dev: 'sw-core02', port: 'Te1/0/1' }, { dev: 'fw01', port: 'ethernet1/2' }, 'dac', 'R01-CORE02-FW01', 'noir');
  // ----- Saint-Denis : cage C12 chez Ondalis
  for (const id of ['C12-01', 'C12-02']) {
    L.racks[id] = mkRack(id, 'stdenis', 'Cage C12', { width: 600, depth: 1070, floorKg: 900, maxKg: 1300, desc: id === 'C12-01' ? 'Production de secours' : 'Extension 2027', engagedKW: 3, tenant: 'Aurora (fournie par Ondalis)' });
    for (const s of ['A', 'B']) {
      const f = 'SDN2-' + id + '-' + s;
      L.feeds[f] = { name: f, panel: 'SDN2-TD-' + s, rack: id, volts: 230, amps: 16, phase: 'single', maxUtil: 80, type: s === 'A' ? 'primary' : 'redundant', status: 'active', supply: 'ac', cb: 'D' + (id.slice(-1) * 1) + s };
      mkPdu(L, 'pdu-' + id.toLowerCase() + '-' + s.toLowerCase(), id, s, f, 'pdu1');
    }
  }
  L.panels['SDN2-TD-A'] = { site: 'stdenis', loc: 'Cage C12', ups: null, src: 'Ondalis voie A (onduleurs 2N du site)', desc: 'Tableau Ondalis, voie A' };
  L.panels['SDN2-TD-B'] = { site: 'stdenis', loc: 'Cage C12', ups: null, src: 'Ondalis voie B (onduleurs 2N du site)', desc: 'Tableau Ondalis, voie B' };
  add('pp-c12-01', 'pplc', 'C12-01', 42, 'pp'); add('sw-dr01', 'c9300', 'C12-01', 40, 'sw');
  add('sql-bil02', 'dl380', 'C12-01', 20, 'db', { asset: 'AUR-SRV-0118' }); add('web-dr01', 'r660', 'C12-01', 23, 'srv', { asset: 'AUR-SRV-0151' }); add('web-dr02', 'r660', 'C12-01', 24, 'srv', { asset: 'AUR-SRV-0152' });
  plug(L, 'sw-dr01', 'PS1', 'pdu-c12-01-a:1'); plug(L, 'sw-dr01', 'PS2', 'pdu-c12-01-b:1');
  plug(L, 'sql-bil02', 'PSU1', 'pdu-c12-01-a:5'); plug(L, 'sql-bil02', 'PSU2', 'pdu-c12-01-b:5');
  plug(L, 'web-dr01', 'PSU1', 'pdu-c12-01-a:6'); plug(L, 'web-dr01', 'PSU2', 'pdu-c12-01-b:6');
  plug(L, 'web-dr02', 'PSU1', 'pdu-c12-01-a:9'); plug(L, 'web-dr02', 'PSU2', 'pdu-c12-01-b:9');
  for (const id of ['C12-01', 'C12-02']) L.racks[id].blanks = freeUnits(L, id);
  // ----- stade : une baie réseau
  L.racks['LT1-01'] = mkRack('LT1-01', 'stade', 'LT-1', { u: 24, depth: 800, width: 600, floorKg: 400, maxKg: 600, desc: 'Réseau du stade', role: 'Réseau' });
  add('sw-stade01', 'c9300', 'LT1-01', 20, 'sw');
  L.sites.siege.contacts = 'Quentin (exploitation), Karim (DSI)';
  return L;
}
function serialOf(name, type) {
  const h = hash(name + type);
  if (TYPES[type].mfr === 'Dell') return (h % 0xFFFFFFF).toString(36).toUpperCase().padStart(7, '7').slice(0, 7);
  if (TYPES[type].mfr === 'HPE') return 'CZ2' + (h % 100000000).toString().padStart(7, '0').slice(0, 7);
  if (TYPES[type].mfr === 'Cisco') return 'FOC' + (h % 1e8).toString().padStart(8, '0');
  if (TYPES[type].mfr === 'Palo Alto Networks') return '0240' + (h % 1e8).toString().padStart(8, '0');
  return '';
}
DC.serialOf = serialOf;

// ------------------------------------------------------------------ baies : U occupés, libres, obturateurs
function occupancy(L, rack) {
  const occ = {};
  for (const d of Object.values(L.dev)) {
    if (d.rack !== rack || d.pos == null) continue;
    const T = TYPES[d.type];
    for (let u = d.pos; u < d.pos + T.u; u++) occ[u] = d.name;
  }
  return occ;
}
function freeUnits(L, rack) { const occ = occupancy(L, rack), R = L.racks[rack], out = []; for (let u = 1; u <= R.u; u++) if (!occ[u]) out.push(u); return out; }
DC.occupancy = occupancy; DC.freeUnits = freeUnits;
DC.openUnits = (L, rack) => { const b = new Set(L.racks[rack].blanks || []); return freeUnits(L, rack).filter(u => !b.has(u)); };
function fits(L, rack, pos, type, ignore) {
  const R = L.racks[rack]; const T = TYPES[type];
  if (!R) return 'Baie inconnue : ' + rack;
  if (!T.u) return null;
  if (!Number.isInteger(pos) || pos < 1) return 'La position doit être un entier entre 1 et ' + R.u + '.';
  if (pos + T.u - 1 > R.u) return 'U' + pos + ' : un équipement de ' + T.u + 'U dépasse le haut de la baie (' + R.u + 'U).';
  if (T.depth > R.depth - 150) return 'Profondeur insuffisante : ' + T.model + ' (' + T.depth + ' mm) dans une baie de ' + R.depth + ' mm.';
  const occ = occupancy(L, rack);
  for (let u = pos; u < pos + T.u; u++) if (occ[u] && occ[u] !== ignore) return 'U' + u + ' est déjà occupé par ' + occ[u] + ' dans ' + rack + '.';
  return null;
}
DC.fits = fits;

// ------------------------------------------------------------------ calcul électrique et thermique
function mainsLive(L, o) { if (o && o.mains === false) return o.gensetRunning ? true : false; return L.grid.mains || (L.grid.genset.state === 'running' && L.grid.ats === 'secours'); }
function upsOut(L, name, o) {
  const u = L.ups[name]; if (!u) return false;
  if (o && o.upsDown && o.upsDown.includes(name)) return false;
  if (u.mode === 'off') return false;
  if (u.mode === 'bypass') return mainsLive(L, o);
  if (!mainsLive(L, o)) return u.charge > 0 && u.health > 0.05;
  return true;
}
function panelLive(L, p, o) { const P = L.panels[p]; if (!P) return false; if (o && o.panelDown && o.panelDown.includes(p)) return false; return P.ups ? upsOut(L, P.ups, o) : true; }
function feedLive(L, f, o) {
  const F = L.feeds[f]; if (!F) return false;
  if (o && o.feedDown && o.feedDown.some(x => f.endsWith('-' + x) || f === x)) return false;
  return F.status === 'active' && panelLive(L, F.panel, o);
}
function parseRef(ref) { if (!ref) return null; const i = ref.lastIndexOf(':'); return { dev: ref.slice(0, i), n: +ref.slice(i + 1) }; }
DC.parseRef = parseRef;
function refLive(L, ref, o, depth) {
  const r = parseRef(ref); if (!r || (depth || 0) > 3) return false;
  if (L.pdu[r.dev]) { const P = L.pdu[r.dev]; const out = P.outlets[r.n - 1]; return !!out && out.on && feedLive(L, P.feed, o); }
  if (L.ats[r.dev]) { const A = L.ats[r.dev]; const out = A.outlets[r.n - 1]; if (!out || !out.on) return false; const d = L.dev[r.dev]; return refLive(L, d.power['Entrée A'], o, (depth || 0) + 1) || refLive(L, d.power['Entrée B'], o, (depth || 0) + 1); }
  return false;
}
function measOf(L, d) { const T = TYPES[d.type]; let w = (T.meas || 0) * jitter(d.name, 0.07); if (d.capOn && d.capW) w = Math.min(w, d.capW); return w; }
DC.measOf = measOf;

// compute(L, o) : o = scénario de simulation { feedDown:['A'], upsDown:[], panelDown:[], mains:false }
function compute(L, o) {
  const c = { dev: {}, pdu: {}, feed: {}, ups: {}, rack: {}, site: {}, cool: {}, ats: {} };
  for (const [p, P] of Object.entries(L.pdu)) c.pdu[p] = { live: feedLive(L, P.feed, o), legs: (TYPES[L.dev[p].type].phases === 3 ? DC.LEGS : ['L1']).map(l => ({ leg: l, w: 0, a: 0, alloc: 0 })), outlets: P.outlets.map(x => ({ w: 0, a: 0, alloc: 0, dev: null, port: null })), w: 0 };
  const legIdx = l => DC.LEGS.indexOf(l);
  const pushOutlet = (ref, w, alloc, dev, port) => {
    const r = parseRef(ref); if (!r || !c.pdu[r.dev]) return;
    const P = L.pdu[r.dev], out = P.outlets[r.n - 1]; if (!out) return;
    const slot = c.pdu[r.dev].outlets[r.n - 1]; slot.w += w; slot.alloc += alloc; slot.dev = dev; slot.port = port;
    const leg = c.pdu[r.dev].legs[Math.max(0, legIdx(out.leg))]; leg.w += w; leg.alloc += alloc; c.pdu[r.dev].w += w;
  };
  // 1. équipements terminaux (hors ATS et PDU)
  const atsLoad = {};
  for (const d of Object.values(L.dev)) {
    const T = TYPES[d.type]; if (T.pdu || T.ats || T.passive) continue;
    const ports = Object.keys(d.power || {});
    const live = ports.filter(p => d.power[p] && refLive(L, d.power[p], o));
    const powered = live.length > 0, running = powered && d.chassis === 'on';
    const draw = running ? measOf(L, d) : powered && !T.net ? 12 : 0;
    const share = live.length ? draw / live.length : 0;
    c.dev[d.name] = { powered, running, live, ports: {}, draw, redundant: live.length >= 2, connected: ports.filter(p => d.power[p]).length };
    for (const p of ports) {
      const ref = d.power[p]; const isLive = live.includes(p); c.dev[d.name].ports[p] = { ref, live: isLive, w: isLive ? share : 0 };
      if (!ref) continue;
      const r = parseRef(ref);
      if (L.ats[r.dev]) { const a = atsLoad[r.dev] ||= { w: 0, alloc: 0, devs: [] }; a.w += isLive ? share : 0; a.alloc += T.alloc; a.devs.push(d.name); }
      else pushOutlet(ref, isLive ? share : 0, T.alloc, d.name, p);
    }
  }
  // 2. ATS : la charge aval passe par l'entrée préférée si elle est sous tension, sinon par l'autre
  for (const [name, A] of Object.entries(L.ats)) {
    const d = L.dev[name]; const load = atsLoad[name] || { w: 0, alloc: 0, devs: [] };
    const aLive = !!d.power['Entrée A'] && refLive(L, d.power['Entrée A'], o), bLive = !!d.power['Entrée B'] && refLive(L, d.power['Entrée B'], o);
    const active = (A.pref === 'A' ? (aLive ? 'A' : bLive ? 'B' : null) : (bLive ? 'B' : aLive ? 'A' : null));
    const w = active ? load.w + TYPES.ats.meas : 0;
    c.ats[name] = { aLive, bLive, active, w, devs: load.devs };
    c.dev[name] = { powered: !!active, running: !!active, live: [aLive && 'Entrée A', bLive && 'Entrée B'].filter(Boolean), ports: {}, draw: w, redundant: aLive && bLive, connected: ['Entrée A', 'Entrée B'].filter(p => d.power[p]).length };
    for (const p of ['Entrée A', 'Entrée B']) {
      const ref = d.power[p]; const isAct = active === p.slice(-1);
      c.dev[name].ports[p] = { ref, live: p === 'Entrée A' ? aLive : bLive, w: isAct ? w : 0 };
      if (ref) pushOutlet(ref, isAct ? w : 0, load.alloc + TYPES.ats.alloc, name, p);
    }
  }
  // 3. PDU, phases et arrivées
  for (const [p, P] of Object.entries(L.pdu)) {
    const cp = c.pdu[p];
    cp.legs.forEach((g, i) => { g.a = r1(g.w / PF / VPH); g.near = P.near[i]; g.over = P.over[i]; g.state = g.a >= P.over[i] ? 'overload' : g.a >= P.near[i] ? 'nearOverload' : g.a < 0.5 ? 'lowLoad' : 'normal'; });
    cp.outlets.forEach(x => { x.a = r1(x.w / PF / VPH); });
    const F = L.feeds[P.feed]; if (!F) continue;
    const avail = F.phase === 'three' ? F.volts * F.amps * Math.sqrt(3) * F.maxUtil / 100 : F.volts * F.amps * F.maxUtil / 100;
    const perLeg = F.phase === 'three' ? avail / 3 : avail;
    const legs = cp.legs.map(g => ({ leg: g.leg, a: g.a, w: g.w, alloc: g.alloc, pct: Math.round(100 * g.alloc / perLeg), apct: Math.round(100 * g.a / F.amps) }));
    const alloc = legs.reduce((s, g) => s + g.alloc, 0);
    c.feed[P.feed] = { live: cp.live, pdu: p, avail: Math.round(avail), perLeg: Math.round(perLeg), legs, w: cp.w, alloc, pct: Math.round(100 * alloc / avail), maxLegPct: Math.max(...legs.map(g => g.pct)), maxA: Math.max(...legs.map(g => g.a)) };
    const vals = legs.map(g => g.alloc); const mx = Math.max(...vals), mn = Math.min(...vals);
    c.feed[P.feed].imbalance = legs.length === 3 && mx > 0 ? Math.round(100 * (mx - mn) / perLeg) : 0;
  }
  // 4. onduleurs
  for (const [u, U] of Object.entries(L.ups)) {
    const feeds = Object.values(L.feeds).filter(f => L.panels[f.panel] && L.panels[f.panel].ups === u);
    const w = feeds.reduce((s, f) => s + (c.feed[f.name] ? c.feed[f.name].w : 0), 0);
    const phases = [0, 1, 2].map(i => feeds.reduce((s, f) => s + (c.feed[f.name] && c.feed[f.name].legs[i] ? c.feed[f.name].legs[i].w : 0), 0));
    const load = Math.round(100 * w / (U.kw * 1000));
    const runtime = upsOut(L, u, o) && U.mode !== 'bypass' ? Math.round(Math.min(7200, 600 * Math.pow(U.kw * 1000 / Math.max(w, 2000), 1.15) * U.health * U.charge / 100)) : 0;
    c.ups[u] = { w, load, runtime, out: upsOut(L, u, o), phases, phaseA: phases.map(x => r1(x / PF / VPH)) };
  }
  // 5. baies et sites
  for (const [id, R] of Object.entries(L.racks)) {
    const devs = Object.values(L.dev).filter(d => d.rack === id);
    const occ = occupancy(L, id); const used = Object.keys(occ).length;
    const kg = R.kg + devs.reduce((s, d) => s + TYPES[d.type].kg, 0) + (R.blanks || []).length * 0.3;
    const w = devs.reduce((s, d) => s + (c.dev[d.name] && !TYPES[d.type].ats ? c.dev[d.name].draw : 0), 0);
    const alloc = devs.reduce((s, d) => s + (!TYPES[d.type].pdu && !TYPES[d.type].passive ? (TYPES[d.type].alloc || 0) : 0), 0);
    const open = DC.openUnits(L, id).length;
    c.rack[id] = { used, free: R.u - used, kg: r1(kg), w, alloc, open, devs: devs.map(d => d.name) };
  }
  // 6. froid du siège
  const it = Object.values(c.rack).filter((x, i) => L.racks[Object.keys(c.rack)[i]].site === 'siege').reduce((s, x) => s + x.w, 0) / 1000;
  const units = Object.entries(L.cool.units);
  const cap = units.reduce((s, [, u]) => s + (u.state === 'run' ? u.cap * u.derate : 0), 0);
  const capN1 = units.filter(([, u]) => u.state === 'run').map(([, u]) => u.cap * u.derate).sort((a, b) => b - a).slice(1).reduce((s, x) => s + x, 0);
  const deficit = Math.max(0, it - cap);
  const supply = L.cool.setpoint + deficit * 4.5 + (L.cool.door === 'open' ? 1.5 : 0);
  c.cool = { it: r2(it), cap: r2(cap), capN1: r2(capN1), deficit: r2(deficit), supply: r1(supply), n1: it <= capN1 + 1e-9 };
  for (const [id, R] of Object.entries(L.racks)) {
    if (R.site !== 'siege') { c.rack[id].inlet = 23.0; continue; }
    const rec = Math.min(c.rack[id].open, 15) * 0.2 * (c.rack[id].w > 0 ? 1 : 0);
    c.rack[id].inlet = r1(supply + rec);
  }
  for (const d of Object.values(L.dev)) {
    if (!c.dev[d.name] || d.pos == null) continue;
    const R = L.racks[d.rack]; const base = c.rack[d.rack] ? c.rack[d.rack].inlet : 23;
    const top = R && R.site === 'siege' && c.rack[d.rack].open ? Math.max(0, (d.pos - 8) / 34) * 1.0 : 0;
    const T = TYPES[d.type];
    c.dev[d.name].inlet = r1(base + top + (hash(d.name) % 7) / 10);
    c.dev[d.name].exhaust = r1(c.dev[d.name].inlet + (c.dev[d.name].running ? 9 + 8 * (c.dev[d.name].draw / (T.alloc || 1)) : 1));
  }
  // 7. énergie et PUE (siège)
  const ups = (c.ups['ups-a'] ? c.ups['ups-a'].w : 0) + (c.ups['ups-b'] ? c.ups['ups-b'].w : 0);
  const losses = Object.entries(L.ups).reduce((s, [u, U]) => s + (c.ups[u].w * (U.mode === 'online' ? 0.04 : U.mode === 'bypass' ? 0.005 : 0.02)), 0) / 1000;
  const coolKw = Math.min(it, cap) / 2.6 + units.filter(([, u]) => u.state === 'run').length * 0.35;
  const facility = it + losses + coolKw + 0.45;
  c.site.siege = { it: r2(it), ups: r2(ups / 1000), losses: r2(losses), cool: r2(coolKw), misc: 0.45, facility: r2(facility), pue: r2(facility / Math.max(it, 0.1)) };
  for (const s of ['stdenis', 'stade']) c.site[s] = { it: r2(Object.entries(c.rack).filter(([id]) => L.racks[id].site === s).reduce((t, [, x]) => t + x.w, 0) / 1000) };
  return c;
}
DC.compute = compute;
DC.feedLive = feedLive; DC.refLive = refLive; DC.upsOut = upsOut; DC.mainsLive = mainsLive;

// ------------------------------------------------------------------ simulation de panne (perte d'une voie, d'un onduleur, du secteur)
DC.scenarios = {
  'voie-a': { label: 'Perte de la voie A (onduleur A ou TD-OND-A hors service)', o: { feedDown: ['A'] }, site: 'siege' },
  'voie-b': { label: 'Perte de la voie B (onduleur B ou TD-OND-B hors service)', o: { feedDown: ['B'] }, site: 'siege' },
  'clim-1': { label: 'Arrêt du climatiseur CLIM-1', cool: 'CLIM-1', site: 'siege' },
  'clim-2': { label: 'Arrêt du climatiseur CLIM-2', cool: 'CLIM-2', site: 'siege' },
  'sdn-a': { label: 'Perte de la voie A d\'Ondalis (cage C12)', o: { feedDown: ['A'] }, site: 'stdenis' },
};
function whatIf(L, key) {
  const S = DC.scenarios[key]; if (!S) fail('Scénario inconnu : ' + key);
  let c;
  if (S.cool) { const M = clone(L); M.cool.units[S.cool].state = 'off'; c = compute(M); }
  else c = compute(L, S.o);
  const site = S.site;
  const lost = Object.entries(c.dev).filter(([n, x]) => L.dev[n].site === site && !TYPES[L.dev[n].type].passive && !x.powered && L.dev[n].status !== 'inventory' && L.dev[n].chassis === 'on' && L.dev[n].rack).map(([n]) => n);
  const over = [];
  for (const [f, F] of Object.entries(c.feed)) {
    if (L.racks[L.feeds[f].rack].site !== site || !F.live) continue;
    F.legs.forEach(g => { if (g.a > L.feeds[f].amps * L.feeds[f].maxUtil / 100) over.push(f + ' ' + g.leg + ' : ' + g.a + ' A'); });
  }
  const hot = site === 'siege' ? Object.entries(c.dev).filter(([n, x]) => L.dev[n].site === 'siege' && x.running && x.inlet > 27).map(([n, x]) => n + ' (' + x.inlet + ' °C)') : [];
  const res = { key, label: S.label, time: L.now, lost, over, hot, ok: !lost.length && !over.length && !hot.length, it: c.cool.it };
  L.whatif = res; log(L, 'whatif', res);
  return res;
}
DC.whatIf = whatIf;

// ------------------------------------------------------------------ essai de bascule secteur → groupe → secteur (mission finale)
function gensetTest(L) {
  if (L.grid.genset.state !== 'stopped') fail('Un essai est déjà en cours.');
  const c0 = compute(L);
  const transfer = compute(L, { mains: false, gensetRunning: false });
  const dropped = Object.entries(transfer.dev).filter(([n, x]) => L.dev[n].site === 'siege' && c0.dev[n] && c0.dev[n].running && !x.powered).map(([n]) => n);
  const upsIssues = Object.entries(L.ups).filter(([, U]) => U.mode !== 'online').map(([u, U]) => u + ' en mode ' + U.mode);
  const hotPeak = Object.entries(c0.dev).filter(([n, x]) => L.dev[n].site === 'siege' && x.running && x.inlet + 3.5 > 29).map(([n, x]) => n + ' (pic ' + r1(x.inlet + 3.5) + ' °C)');
  const ok = !dropped.length && !hotPeak.length;
  const res = { time: L.now, ok, dropped, upsIssues, hotPeak, steps: [
    '07:30:00 Ouverture de l\'arrivée Enedis (essai sur charge réelle)',
    '07:30:00 Onduleurs : ' + Object.entries(L.ups).map(([u, U]) => u + (U.mode === 'online' ? ' sur batterie' : ' en ' + U.mode + ' : sortie coupée')).join(', '),
    '07:30:09 Groupe électrogène démarré, tension et fréquence stables (400 V, 50 Hz)',
    '07:30:11 Inverseur de sources sur SECOURS, climatiseurs en redémarrage temporisé (180 s)',
    '07:33:20 Climatiseurs relancés, températures d\'entrée en baisse',
    '08:00:00 Retour sur Enedis, groupe en refroidissement 5 min puis arrêt',
  ] };
  if (dropped.length) {
    for (const n of dropped) { L.dev[n].bmc && L.dev[n].bmc.sel.push(selEntry(L, 'Power Unit', 'Power off/down', 'Asserted')); }
    res.steps.splice(2, 0, '07:30:00 PERTE D\'ALIMENTATION : ' + dropped.join(', '));
  }
  L.tests.push(res); log(L, 'genset-test', { ok, dropped });
  L.grid.genset.lastTest = new Date(L.now * 1000).toISOString().slice(0, 10);
  for (const U of Object.values(L.ups)) if (U.mode === 'online') { U.charge = 96; }
  return res;
}
DC.gensetTest = gensetTest;

// ------------------------------------------------------------------ journal d'événements et changelog
function log(L, k, f) { L.ev.push(Object.assign({ k, t: L.now, id: ++L.seq }, f || {})); if (L.ev.length > 600) L.ev.shift(); L.ver++; }
DC.log = log;
DC.ev = (L, k, f) => (L.ev || []).some(e => e.k === k && (!f || f(e)));
function change(L, action, type, obj, msg) { L.changelog.unshift({ time: L.now, user: 'quentin', action, type, obj, msg: msg || '', id: L.changelog.length + 1 }); if (L.changelog.length > 200) L.changelog.pop(); L.ver++; }
DC.change = change;
function selEntry(L, sensor, desc, dir) {
  const d = new Date(L.now * 1000);
  return { date: String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + String(d.getUTCDate()).padStart(2, '0') + '/' + d.getUTCFullYear(), time: d.toISOString().slice(11, 19), sensor, desc, dir: dir || 'Asserted' };
}
DC.selEntry = selEntry;

// ------------------------------------------------------------------ actions (console et terminal passent toutes par ici)
function cable(L, a, b, type, label, color) {
  const id = ++L.cableSeq;
  L.cables[id] = { id, a, b, type, label: label || '', color: color || '', status: 'connected', length: null };
  return L.cables[id];
}
DC.cableOf = (L, dev, port) => Object.values(L.cables).find(x => (x.a.dev === dev && x.a.port === port) || (x.b.dev === dev && x.b.port === port)) || null;
DC.portsOf = (L, dev) => {
  const d = L.dev[dev]; if (!d) return [];
  const T = TYPES[d.type];
  if (dev === 'sw-oob01' || T.model.indexOf('C9200L') >= 0) return Array.from({ length: 48 }, (_, i) => 'Gi1/0/' + (i + 1));
  if (T.passive) return Array.from({ length: T.ports }, (_, i) => (T.model.indexOf('LC') >= 0 ? 'FP' : 'P') + (i + 1));
  if (T.net) return T.model.indexOf('PA-') === 0 ? ['mgmt', 'ethernet1/1', 'ethernet1/2', 'ethernet1/3', 'ethernet1/4'] : ['Gi0/0', 'Te1/0/1', 'Te1/0/2', 'Te1/0/3', 'Te1/0/4'];
  if (T.mgmt) return [T.mgmt, 'NIC1', 'NIC2', 'NIC3', 'NIC4'];
  return [];
};
const VALID_NAME = /^[a-z0-9][a-z0-9.-]{1,40}$/;

DC.act = function act(L, op, a) {
  a = a || {};
  const dev = n => L.dev[n] || fail('Équipement introuvable : ' + n);
  switch (op) {
    case 'device.create': {
      const name = String(a.name || '').trim().toLowerCase();
      if (!VALID_NAME.test(name)) fail('Nom : minuscules, chiffres, points et tirets (2 à 41 caractères).');
      if (L.dev[name]) fail('Un équipement nommé « ' + name + ' » existe déjà sur ce site.');
      if (!TYPES[a.type]) fail('Type d\'équipement obligatoire.');
      if (!DC.ROLES[a.role]) fail('Rôle obligatoire.');
      const site = a.site || 'siege'; if (!L.sites[site]) fail('Site obligatoire.');
      const d = mkDev(name, a.type, { site, role: a.role, status: a.status || 'active', serial: String(a.serial || '').trim(), asset: String(a.asset || '').trim(), face: a.face || 'front', comments: a.comments || '' });
      if (d.asset && Object.values(L.dev).some(x => x.asset === d.asset)) fail('Le numéro d\'inventaire ' + d.asset + ' est déjà utilisé.');
      if (a.rack) {
        if (!L.racks[a.rack] || L.racks[a.rack].site !== site) fail('La baie ' + a.rack + ' n\'appartient pas au site sélectionné.');
        const pos = a.pos === '' || a.pos == null ? null : Number(a.pos);
        if (pos != null) { const e = fits(L, a.rack, pos, a.type); if (e) fail(e); }
        d.rack = a.rack; d.pos = pos;
      }
      L.dev[name] = d;
      if (TYPES[a.type].mgmt) mkBmc(L, name, '0.0.0.0', { src: 'dhcp' });
      if (TYPES[a.type].ats) L.ats[name] = { pref: 'A', outlets: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, on: true })) };
      if (d.rack && d.pos) L.racks[d.rack].blanks = L.racks[d.rack].blanks.filter(u => u < d.pos || u >= d.pos + TYPES[d.type].u);
      change(L, 'Créé', 'Équipement', name, TYPES[a.type].model);
      return d;
    }
    case 'device.edit': {
      const d = dev(a.name); const T = TYPES[d.type];
      const rack = a.rack !== undefined ? (a.rack || null) : d.rack;
      const pos = a.pos !== undefined ? (a.pos === '' || a.pos == null ? null : Number(a.pos)) : d.pos;
      const site = a.site || d.site;
      if (rack && (!L.racks[rack] || L.racks[rack].site !== site)) fail('La baie ' + rack + ' n\'appartient pas au site ' + L.sites[site].name + '.');
      if (rack && pos != null) { const e = fits(L, rack, pos, d.type, d.name); if (e) fail(e); }
      if (a.asset !== undefined && a.asset && Object.values(L.dev).some(x => x.asset === a.asset && x.name !== d.name)) fail('Le numéro d\'inventaire ' + a.asset + ' est déjà utilisé.');
      if (a.status && !DC.STATUS[a.status]) fail('Statut invalide.');
      if (a.status === 'active' && !rack && !T.pdu) fail('Un équipement actif doit être installé dans une baie.');
      if (rack !== d.rack || pos !== d.pos) {
        if (d.rack && d.pos && rack !== d.rack) for (const p of Object.keys(d.power)) d.power[p] = null;
        d.rack = rack; d.pos = rack ? pos : null;
        if (rack && pos) L.racks[rack].blanks = L.racks[rack].blanks.filter(u => u < pos || u >= pos + T.u);
      }
      d.site = site;
      for (const k of ['serial', 'asset', 'face', 'status', 'comments', 'role']) if (a[k] !== undefined) d[k] = typeof a[k] === 'string' ? a[k].trim() : a[k];
      change(L, 'Modifié', 'Équipement', d.name, Object.keys(a).filter(k => k !== 'name').join(', '));
      return d;
    }
    case 'device.delete': {
      const d = dev(a.name); if (Object.values(L.dev).some(x => Object.values(x.power || {}).some(r => r && parseRef(r).dev === d.name))) fail('Impossible de supprimer ' + d.name + ' : des équipements y sont raccordés.');
      for (const [id, cb] of Object.entries(L.cables)) if (cb.a.dev === d.name || cb.b.dev === d.name) delete L.cables[id];
      delete L.dev[d.name]; delete L.pdu[d.name]; delete L.ats[d.name];
      change(L, 'Supprimé', 'Équipement', a.name); return true;
    }
    case 'power.connect': {
      const d = dev(a.device); if (!(a.port in d.power)) fail('Port d\'alimentation inconnu : ' + a.port);
      const src = dev(a.src); const ST = TYPES[src.type];
      if (!ST.pdu && !ST.ats) fail(a.src + ' n\'est ni un PDU ni un ATS.');
      const n = Number(a.outlet); const max = ST.outlets;
      if (!Number.isInteger(n) || n < 1 || n > max) fail('Prise ' + a.outlet + ' inexistante sur ' + a.src + ' (1 à ' + max + ').');
      if (!d.rack) fail(d.name + ' n\'est pas installé dans une baie : impossible de le raccorder.');
      if (src.rack !== d.rack) fail('Le cordon ne traverse pas les baies : ' + a.src + ' est dans ' + src.rack + ', ' + d.name + ' dans ' + d.rack + '.');
      if (src.name === d.name) fail('Un équipement ne peut pas s\'alimenter lui-même.');
      const ref = a.src + ':' + n;
      const taken = Object.values(L.dev).find(x => Object.entries(x.power || {}).some(([p, r]) => r === ref && !(x.name === d.name && p === a.port)));
      if (taken) fail('La prise ' + n + ' de ' + a.src + ' est déjà utilisée par ' + taken.name + '.');
      if (ST.ats && TYPES[d.type].ats) fail('On ne cascade pas un ATS derrière un autre ATS.');
      d.power[a.port] = ref;
      change(L, 'Créé', 'Câble d\'alimentation', d.name + ' ' + a.port + ' → ' + a.src + ' prise ' + n);
      return ref;
    }
    case 'power.disconnect': {
      const d = dev(a.device); if (!d.power[a.port]) fail('Ce port n\'est pas raccordé.');
      const was = d.power[a.port]; d.power[a.port] = null;
      change(L, 'Supprimé', 'Câble d\'alimentation', d.name + ' ' + a.port + ' (' + was + ')'); return true;
    }
    case 'iface.connect': {
      const d = dev(a.device), o = dev(a.peer);
      if (!DC.portsOf(L, d.name).includes(a.port)) fail('Interface inconnue sur ' + d.name + ' : ' + a.port);
      if (!DC.portsOf(L, o.name).includes(a.peerPort)) fail('Interface inconnue sur ' + o.name + ' : ' + a.peerPort);
      if (DC.cableOf(L, d.name, a.port)) fail(d.name + ' ' + a.port + ' est déjà câblé.');
      if (DC.cableOf(L, o.name, a.peerPort)) fail(o.name + ' ' + a.peerPort + ' est déjà occupé.');
      const label = String(a.label || '').trim();
      if (label && Object.values(L.cables).some(x => x.label === label)) fail('L\'étiquette ' + label + ' existe déjà : deux câbles ne partagent jamais la même étiquette.');
      const cb = cable(L, { dev: d.name, port: a.port }, { dev: o.name, port: a.peerPort }, a.type || 'cat6a', label, a.color || '');
      change(L, 'Créé', 'Câble', '#' + cb.id + ' ' + d.name + ' ' + a.port + ' ↔ ' + o.name + ' ' + a.peerPort); return cb;
    }
    case 'cable.edit': {
      const cb = L.cables[a.id] || fail('Câble introuvable.');
      if (a.label !== undefined) { const label = String(a.label).trim(); if (label && Object.values(L.cables).some(x => x.label === label && x.id !== cb.id)) fail('L\'étiquette ' + label + ' existe déjà.'); cb.label = label; }
      if (a.color !== undefined) cb.color = a.color; if (a.type) cb.type = a.type;
      change(L, 'Modifié', 'Câble', '#' + cb.id); return cb;
    }
    case 'cable.delete': { const cb = L.cables[a.id] || fail('Câble introuvable.'); delete L.cables[a.id]; change(L, 'Supprimé', 'Câble', '#' + cb.id); return true; }
    case 'rack.blanks': {
      const R = L.racks[a.rack] || fail('Baie introuvable.');
      const free = freeUnits(L, a.rack); const set = new Set(R.blanks);
      const units = a.units === 'all' ? free : (a.units || []).map(Number);
      for (const u of units) { if (!free.includes(u)) fail('U' + u + ' est occupé : impossible d\'y poser un obturateur.'); if (a.remove) set.delete(u); else set.add(u); }
      R.blanks = [...set].sort((x, y) => x - y);
      change(L, 'Modifié', 'Baie', a.rack, (a.remove ? 'obturateurs retirés : ' : 'obturateurs posés : ') + units.length + ' U'); return R.blanks.length;
    }
    case 'reservation.add': {
      const R = L.racks[a.rack] || fail('Baie introuvable.');
      const units = String(a.units || '').split(/[,\s]+/).filter(Boolean).flatMap(x => { const m = x.match(/^(\d+)-(\d+)$/); if (m) { const o = []; for (let u = +m[1]; u <= +m[2]; u++) o.push(u); return o; } return [Number(x)]; });
      if (!units.length || units.some(u => !Number.isInteger(u) || u < 1 || u > R.u)) fail('Unités invalides : indique par exemple « 30-33 ».');
      const occ = occupancy(L, a.rack); const busy = units.filter(u => occ[u]); if (busy.length) fail('U' + busy.join(', U') + ' déjà occupé(s).');
      const clash = L.reservations.find(r => r.rack === a.rack && r.units.some(u => units.includes(u))); if (clash) fail('Chevauchement avec la réservation #' + clash.id + '.');
      const desc = String(a.desc || '').trim(); if (desc.length < 4) fail('La description est obligatoire.');
      const r = { id: ++L.resSeq, rack: a.rack, units: units.sort((x, y) => x - y), desc, user: 'quentin', tenant: a.tenant || 'Aurora', created: L.now };
      L.reservations.push(r); change(L, 'Créé', 'Réservation de baie', a.rack + ' U' + units[0] + '–U' + units[units.length - 1]); return r;
    }
    case 'reservation.delete': { const i = L.reservations.findIndex(r => r.id === Number(a.id)); if (i < 0) fail('Réservation introuvable.'); L.reservations.splice(i, 1); change(L, 'Supprimé', 'Réservation de baie', '#' + a.id); return true; }
    case 'circuit.add': {
      const cid = String(a.cid || '').trim(); if (!/^[A-Z0-9][A-Z0-9-]{3,30}$/.test(cid)) fail('Identifiant de circuit (CID) : majuscules, chiffres et tirets, tel que fourni par le prestataire.');
      if (L.circuits[cid]) fail('Le circuit ' + cid + ' existe déjà.');
      if (!DC.PROVIDERS[a.provider]) fail('Fournisseur obligatoire.');
      const c = { cid, provider: a.provider, type: a.type || 'cross-connect', status: a.status || 'active', site: a.site || 'stdenis', desc: String(a.desc || '').trim(), commit: Number(a.commit) || null, termA: null, termZ: String(a.termZ || '').trim(), install: new Date(L.now * 1000).toISOString().slice(0, 10) };
      if (a.termDev) {
        const d = dev(a.termDev); if (!DC.portsOf(L, d.name).includes(a.termPort)) fail('Port inconnu sur ' + d.name + ' : ' + a.termPort);
        if (DC.cableOf(L, d.name, a.termPort) || Object.values(L.circuits).some(x => x.termA && x.termA.dev === d.name && x.termA.port === a.termPort)) fail(d.name + ' ' + a.termPort + ' est déjà occupé.');
        c.termA = { dev: d.name, port: a.termPort, label: String(a.label || '').trim() };
      }
      L.circuits[cid] = c; change(L, 'Créé', 'Circuit', cid); return c;
    }
    case 'journal.add': {
      const kinds = ['info', 'success', 'warning', 'danger']; if (!kinds.includes(a.kind)) fail('Type d\'entrée invalide.');
      const txt = String(a.comment || '').trim(); if (txt.length < 10) fail('Le commentaire doit faire au moins 10 caractères.');
      const [ot, on] = String(a.obj || '').split(':');
      if (!(ot === 'site' ? L.sites[on] : ot === 'device' ? L.dev[on] : ot === 'rack' ? L.racks[on] : null)) fail('Objet introuvable.');
      const j = { id: ++L.journalSeq, obj: a.obj, kind: a.kind, comment: txt, time: L.now, user: 'quentin' };
      L.journal.unshift(j); change(L, 'Créé', 'Entrée de journal', a.obj); return j;
    }
    case 'whatif': return whatIf(L, a.key);
    case 'genset.test': return gensetTest(L);
    case 'ats.pref': { const A = L.ats[a.name] || fail('ATS introuvable.'); if (!['A', 'B'].includes(a.pref)) fail('Source préférée : A ou B.'); A.pref = a.pref; change(L, 'Modifié', 'Équipement', a.name, 'source préférée ' + a.pref); return A; }
    default: fail('Action inconnue : ' + op);
  }
};

// ------------------------------------------------------------------ opérations « hors DCIM » utilisées par le terminal (BMC, PDU, UPS)
DC.outletSet = (L, pdu, n, on) => { const P = L.pdu[pdu]; const o = P && P.outlets[n - 1]; if (!o) fail('Prise inconnue'); o.on = !!on; log(L, 'outlet', { pdu, n, on: !!on }); };
DC.powerAction = (L, name, action, via) => {
  const d = L.dev[name]; const c = compute(L).dev[name];
  if (!c || !c.powered) return 'nopower';
  if (action === 'soft' || action === 'GracefulShutdown') { if (d.chassis === 'on') { d.chassis = 'off'; d.offHow = 'graceful'; } }
  else if (action === 'off' || action === 'ForceOff') { if (d.chassis === 'on') { d.chassis = 'off'; d.offHow = 'hard'; } }
  else if (action === 'on' || action === 'On') { d.chassis = 'on'; d.offHow = ''; }
  else if (action === 'cycle' || action === 'reset' || action === 'ForceRestart' || action === 'GracefulRestart') { d.chassis = 'on'; d.offHow = ''; }
  log(L, 'power', { dev: name, action, via });
  return 'ok';
};
DC.bmcHost = (L, host) => {
  const h = String(host || '').toLowerCase().replace(/\.oob\.aurora\.local$/, '');
  for (const d of Object.values(L.dev)) if (d.bmc && (d.bmc.ip === h || d.name + '-bmc' === h) && d.bmc.ip !== '0.0.0.0') return d;
  return null;
};
DC.pduHost = (L, host) => { const h = String(host || '').toLowerCase(); for (const [n, P] of Object.entries(L.pdu)) if (n === h || P.ip === h) return n; return null; };
DC.upsHost = (L, host) => { const h = String(host || '').toLowerCase(); for (const [n, U] of Object.entries(L.ups)) if (n === h || U.ip === h) return n; return null; };

// ------------------------------------------------------------------ scénarios des missions
const T0 = { 1: [2027, 0, 4, 7, 40], 2: [2027, 0, 18, 8, 15], 3: [2027, 1, 1, 8, 50], 4: [2027, 1, 3, 9, 5], 5: [2027, 5, 22, 13, 40], 6: [2027, 2, 9, 7, 55], 7: [2027, 3, 12, 8, 30], 8: [2027, 8, 18, 5, 20] };
function setupLab(L, n) {
  L.now = Date.UTC(...T0[n]) / 1000;
  const pve04Unplaced = () => {
    for (const cb of Object.keys(L.cables)) if (L.cables[cb].a.dev === 'pve04' || L.cables[cb].b.dev === 'pve04') delete L.cables[cb];
    delete L.dev.pve04; L.racks.R02.blanks = freeUnits(L, 'R02');
  };
  if (n <= 3) {
    // avant la mission 3, pve04 n'est pas documenté (il attend dans son carton)
    pve04Unplaced();
    // R02 : deux nœuds sur L1, un sur L2 (état réel relevé par Hugo)
  }
  if (n === 1) {
    L.ups['ups-b'].health = 0.48; L.ups['ups-b'].battDate = '2021-06-14'; L.ups['ups-b'].charge = 100;
  }
  if (n === 2) {
    // R03 tel que trouvé : tout sur la phase L1 du PDU A, esx03 câblé deux fois sur A, backup01 directement sur A, ATS en stock
    for (const x of ['esx01', 'esx02', 'esx03']) L.dev[x].power = { PSU1: null, PSU2: null };
    plug(L, 'esx01', 'PSU1', 'pdu-r03-a:1'); plug(L, 'esx01', 'PSU2', 'pdu-r03-b:1');
    plug(L, 'esx02', 'PSU1', 'pdu-r03-a:2'); plug(L, 'esx02', 'PSU2', 'pdu-r03-b:2');
    plug(L, 'esx03', 'PSU1', 'pdu-r03-a:3'); plug(L, 'esx03', 'PSU2', 'pdu-r03-a:4');
    plug(L, 'backup01', 'PSU1', 'pdu-r03-a:5');
    const a = L.dev['ats-r03']; a.rack = null; a.pos = null; a.status = 'inventory'; a.power = { 'Entrée A': null, 'Entrée B': null };
    L.racks.R03.blanks = freeUnits(L, 'R03');
    L.dev.esx01.status = L.dev.esx02.status = L.dev.esx03.status = 'active';
  }
  if (n === 4) {
    const b = L.dev.pve04.bmc;
    Object.assign(b, { ip: '0.0.0.0', mask: '0.0.0.0', gw: '0.0.0.0', src: 'dhcp', cipher: 'aaaaXXaaaXXaaXX', policy: 'always-off' });
    b.users = [{ id: 1, name: '', on: false, priv: 0, pw: null }, { id: 2, name: 'root', on: true, priv: 4, pw: 'usine' }, { id: 3, name: '', on: false, priv: 0, pw: null }];
    b.users.forEach(u => { u.callin = true; u.link = !!u.on; u.ipmi = !!u.on; u.chPriv = u.on ? u.priv : 0; });
    L.mods.pve04 = ['ipmi_si', 'ipmi_msghandler'];
  }
  if (n === 5) {
    L.cool.outdoor = 37; L.cool.units['CLIM-2'].state = 'alarm'; L.cool.units['CLIM-2'].alarm = 'Défaut haute pression compresseur (HP)'; L.cool.units['CLIM-1'].derate = 0.82;
    L.dev.esx01.status = L.dev.esx02.status = L.dev.esx03.status = 'decommissioning';
    for (const h of ['hv01', 'hv02', 'sql-bil01']) L.dev[h].bmc.unc = 38;
  }
  if (n === 6) {
    L.pdu['pdu-r05-b'].outlets[16].on = false;
    const b = L.dev['sql-bil01'].bmc; b.asset = '';
    L.now -= 86400 * 2 + 3600 * 5;
    b.sel = [selEntry(L, 'Power Supply 2', 'Power Supply AC lost', 'Asserted'), selEntry(L, 'Power Supply 2', 'Failure detected', 'Asserted')];
    L.now -= 86400 * 20; b.sel.unshift(selEntry(L, 'Event Logging Disabled', 'Log area reset/cleared', 'Asserted'));
    L.now = Date.UTC(...T0[6]) / 1000;
    b.sel.push(selEntry(L, 'Power Supply', 'Redundancy Lost', 'Asserted'));
  }
  if (n === 7) {
    for (const [nm, t, as] of [['pve-dr01', 'r760', 'AUR-SRV-0161'], ['pve-dr02', 'r760', 'AUR-SRV-0162'], ['backup02', 'r760xd2', 'AUR-SRV-0163']]) {
      L.dev[nm] = mkDev(nm, t, { site: 'stdenis', role: t === 'r760' ? 'hyp' : 'bak', status: 'inventory', serial: serialOf(nm, t), asset: as, comments: 'Reçu au quai de chargement Ondalis, bon de livraison BL-88412.' });
      mkBmc(L, nm, '10.98.12.' + (nm === 'backup02' ? 30 : 20 + +nm.slice(-1)));
    }
  }
  if (n === 8) {
    L.ups['ups-b'].mode = 'bypass'; L.ups['ups-b'].battDate = '2027-09-14'; L.ups['ups-b'].health = 1;
    L.dev.nas01.power.PSU1 = null;
    L.grid.genset.fuel = 91;
  }
  if (!L.mods.pve04) L.mods.pve04 = ['ipmi_devintf', 'ipmi_si', 'ipmi_msghandler'];
  L.files['adm-ql01'] = admFiles(L); L.files.pve04 = { '/root/.bashrc': '# ~/.bashrc: executed by bash(1) for non-login shells.\nexport LS_OPTIONS=\'--color=auto\'\n' };
}
function admFiles(L) {
  return {
    '/home/quentin/.bashrc': '# ~/.bashrc — poste d\'administration adm-ql01\nexport EDITOR=nano\n# Secret OOB chargé depuis le coffre au login (bw get password oob-bmc)\nexport IPMI_PASSWORD=\'Oob-Aurora-2026\'\nexport BMC_USER=quentin\n',
    '/home/quentin/.snmp/snmp.conf': '# Valeurs par défaut Net-SNMP pour le réseau hors bande (VLAN 98)\ndefVersion 3\ndefSecurityName nms-aurora\ndefSecurityLevel authPriv\ndefAuthType SHA-256\ndefAuthPassphrase Snmp-Oob-Auth-2026\ndefPrivType AES\ndefPrivPassphrase Snmp-Oob-Priv-2026\nmibs +PowerNet-MIB:UPS-MIB\n',
    '/etc/hosts': '127.0.0.1\tlocalhost\n10.10.10.42\tadm-ql01.aurora.local adm-ql01\n# Réseau hors bande VLAN 98 (BMC, PDU, onduleurs)\n' +
      Object.values(L.dev).filter(d => d.bmc && d.bmc.ip !== '0.0.0.0' && d.name !== 'pve04').map(d => d.bmc.ip + '\t' + d.name + '-bmc.oob.aurora.local ' + d.name + '-bmc').join('\n') + '\n10.98.0.24\tpve04-bmc.oob.aurora.local pve04-bmc\n' +
      Object.entries(L.pdu).filter(([, p]) => L.racks[p.rack].site === 'siege').map(([n, p]) => p.ip + '\t' + n + '.oob.aurora.local ' + n).join('\n') + '\n' +
      Object.values(L.ups).map(u => u.ip + '\t' + u.name + '.oob.aurora.local ' + u.name).join('\n') + '\n10.30.10.5\tsrv-lt01.aurora.local srv-lt01\n',
    '/etc/nut/ups.conf': '# NUT — onduleurs de la salle S1 (pilote snmp-ups, SNMPv3)\nmaxretry = 3\n\n[ups-a]\n\tdriver = snmp-ups\n\tport = 10.98.0.201\n\tmibs = apcc\n\tsnmp_version = v3\n\tsecLevel = authPriv\n\tsecName = nms-aurora\n\tauthProtocol = SHA256\n\tprivProtocol = AES\n\tdesc = "Galaxy VS 40 kW, voie A"\n\n[ups-b]\n\tdriver = snmp-ups\n\tport = 10.98.0.202\n\tmibs = apcc\n\tsnmp_version = v3\n\tsecLevel = authPriv\n\tsecName = nms-aurora\n\tauthProtocol = SHA256\n\tprivProtocol = AES\n\tdesc = "Galaxy VS 40 kW, voie B"\n',
    '/etc/nut/upsd.users': null,
    '/home/quentin/README-salle.txt': 'Salle S1 — mémo d\'exploitation (Quentin)\n=========================================\nBMC        : https://<serveur>-bmc  (VLAN 98, compte « quentin », secret dans $IPMI_PASSWORD)\nPDU        : pdu-r01-a … pdu-r06-b (SNMPv3, valeurs par défaut dans ~/.snmp/snmp.conf)\nOnduleurs  : ups-a, ups-b (NUT local : upsc, upscmd, upsrw ; compte upsd « upsadmin »)\nupsadmin   : mot de passe Ups-Aurora-2026 (à passer en coffre, ticket CHG-2027-014)\nStade      : apcupsd sur srv-lt01 (apcaccess, port NIS 3551)\nCA OOB     : /usr/local/share/ca-certificates/aurora-oob-ca.crt\n',
    '/usr/local/share/ca-certificates/aurora-oob-ca.crt': '-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIUQ3VyaW9zaXTDqSDDqSBmYWl0IHVuIGNlcnRpZmljYXQ=\n-----END CERTIFICATE-----\n',
  };
}

function createLab(spec) {
  const L = world();
  const n = spec && spec.n ? spec.n : +(String(spec && spec.id || '').split('-').pop()) || 1;
  L.lab = spec && spec.id || 'dc-' + n; L.n = n;
  setupLab(L, n);
  L.ev = []; L.ver = 0; L.R = {};
  L.ui = { route: n === 7 ? 'dcim/sites/saint-denis' : 'home' };
  return L;
}
DC.createLab = createLab;
DC.snapshot = L => JSON.stringify(Object.assign({}, L, { R: {} }));
DC.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); L.R = {}; L.ui = L.ui || { route: 'home' }; return L; };

// ------------------------------------------------------------------ aides aux objectifs (api)
const api = {
  c: L => compute(L),
  dev: (L, n) => L.dev[n] || null,
  feed: (L, f) => compute(L).feed[f] || null,
  legsOk: (L, rack) => ['A', 'B'].every(s => { const f = compute(L).feed[rack + '-' + s]; return f && f.legs.every(g => g.pct <= 100); }),
  fedAB: (L, n) => {
    const d = L.dev[n]; if (!d) return false;
    const sides = new Set();
    for (const ref of Object.values(d.power)) { if (!ref) continue; const r = parseRef(ref); if (L.pdu[r.dev]) sides.add(L.pdu[r.dev].side); else if (L.ats[r.dev]) { const a = L.dev[r.dev]; for (const x of ['Entrée A', 'Entrée B']) if (a.power[x] && L.pdu[parseRef(a.power[x]).dev]) sides.add(L.pdu[parseRef(a.power[x]).dev].side); } }
    return sides.has('A') && sides.has('B');
  },
  viaAts: (L, n) => { const d = L.dev[n]; return !!d && Object.values(d.power).some(r => r && L.ats[parseRef(r).dev]); },
  ev: DC.ev,
  inlet: (L, n) => { const c = compute(L).dev[n]; return c ? c.inlet : null; },
  maxInlet: (L, site) => { const c = compute(L); return Math.max(...Object.entries(c.dev).filter(([n, x]) => L.dev[n].site === (site || 'siege') && x.running && x.inlet != null).map(([, x]) => x.inlet)); },
  ups: (L, u) => L.ups[u],
  bmc: (L, n) => L.dev[n] && L.dev[n].bmc,
  user: (L, n, name) => { const b = L.dev[n] && L.dev[n].bmc; return b && b.users.find(u => u.name === name) || null; },
  running: (L, n) => { const c = compute(L).dev[n]; return !!(c && c.running); },
  file: (L, host, path) => (L.files[host] || {})[path],
  legOf: (L, ref) => { const r = parseRef(ref); return r && L.pdu[r.dev] ? L.pdu[r.dev].outlets[r.n - 1].leg : null; },
  sideOf: (L, ref) => { const r = parseRef(ref); return r && L.pdu[r.dev] ? L.pdu[r.dev].side : null; },
  rackAlloc: (L, rack) => compute(L).rack[rack].alloc,
};
DC.api = api;

// ===================================================================== modèles des appareils (BMC, Redfish, SNMP, NUT) et plan de salle
const T = TYPES;
function sensors(L, d) {
  const c = DC.compute(L).dev[d.name] || {}; const Tt = T[d.type]; const hpe = Tt.rf === 'hpe';
  const on = !!c.running; const inlet = c.inlet != null ? c.inlet : 23; const ex = c.exhaust != null ? c.exhaust : inlet + 1;
  const cpu = on ? Math.round(inlet + 24 + (DC.hash(d.name) % 9)) : null; const fan = on ? Math.round(4800 + (inlet - 20) * 420 + (DC.hash(d.name + 'f') % 400)) : null;
  const psus = Tt.psu.map((p, i) => ({ name: p, live: !!(c.ports && c.ports[p] && c.ports[p].live), w: c.ports && c.ports[p] ? c.ports[p].w : 0, idx: i + 1 }));
  const inletName = hpe ? '01-Inlet Ambient' : 'Inlet Temp', exName = hpe ? '14-Exhaust' : 'Exhaust Temp';
  const s = [
    { n: inletName, v: Math.round(inlet), u: 'degrees C', id: '04h', ent: '7.1', type: 'Temperature', thr: [null, -7, 3, d.bmc.unc, d.bmc.ucr, null] },
    { n: exName, v: Math.round(ex), u: 'degrees C', id: '01h', ent: '7.1', type: 'Temperature', thr: [null, 0, 8, 70, 75, null] },
    { n: hpe ? '02-CPU 1' : 'Temp', v: cpu, u: 'degrees C', id: '0Eh', ent: '3.1', type: 'Temperature', thr: [null, 3, 8, null, 98, null] },
    { n: hpe ? '03-CPU 2' : 'Temp', v: cpu == null ? null : cpu - 3, u: 'degrees C', id: '0Fh', ent: '3.2', type: 'Temperature', thr: [null, 3, 8, null, 98, null] },
  ];
  for (let i = 1; i <= 4; i++) s.push({ n: hpe ? 'Fan ' + i : 'Fan' + i, v: fan == null ? null : fan + i * 37, u: 'RPM', id: (0x30 + i).toString(16).toUpperCase() + 'h', ent: '7.1', type: 'Fan', thr: [null, 360, 600, null, null, null] });
  psus.forEach(p => {
    s.push({ n: hpe ? 'Power Supply ' + p.idx : 'Current ' + p.idx, v: p.live ? r1(p.w / DC.PF / 230) : 0, u: 'Amps', id: (0x6a + p.idx).toString(16).toUpperCase() + 'h', ent: '10.' + p.idx, type: 'Current', thr: [null, null, null, null, null, null] });
    s.push({ n: hpe ? 'PS ' + p.idx + ' Input' : 'Voltage ' + p.idx, v: p.live ? 230 : 0, u: 'Volts', id: (0x6c + p.idx).toString(16).toUpperCase() + 'h', ent: '10.' + p.idx, type: 'Voltage', thr: [null, null, null, null, null, null] });
  });
  s.push({ n: hpe ? 'Power Meter' : 'Pwr Consumption', v: Math.round(c.draw || 0), u: 'Watts', id: '77h', ent: '7.1', type: 'Current', thr: [null, null, null, Math.round(Tt.psuW * 0.9), Math.round(Tt.psuW * 0.98), null] });
  s.push({ n: hpe ? 'Power Supplies' : 'PS Redundancy', disc: psus.filter(p => p.live).length >= 2 ? 'Fully Redundant' : 'Redundancy Lost', ok: psus.filter(p => p.live).length >= 2, id: '74h', ent: '7.1', type: 'Power Supply' });
  psus.forEach(p => s.push({ n: hpe ? 'PSU ' + p.idx + ' Status' : 'Status', disc: p.live ? 'Presence detected' : 'Presence detected, Power Supply AC lost', ok: p.live, id: (0x62 + p.idx).toString(16).toUpperCase() + 'h', ent: '10.' + p.idx, type: 'Power Supply' }));
  return s;
}
const fmtNum = v => v == null ? 'na' : Number(v).toFixed(3);
function sensorStatus(x) {
  if (x.disc) return x.ok ? '0x01' : '0x0b';
  if (x.v == null) return 'na';
  const [, lcr, lnc, unc, ucr] = x.thr;
  if (ucr != null && x.v >= ucr) return 'cr'; if (unc != null && x.v >= unc) return 'nc';
  if (lcr != null && x.v <= lcr && x.u !== 'Amps') return 'cr'; if (lnc != null && x.v <= lnc && x.u !== 'Amps' && x.u !== 'Volts') return 'nc';
  return 'ok';
}
const ODT = (t, v) => '#' + t + '.' + v + '.' + t;
function rfIds(d) { const dell = T[d.type].rf === 'dell'; return { sys: dell ? 'System.Embedded.1' : '1', ch: dell ? 'System.Embedded.1' : '1', mgr: dell ? 'iDRAC.Embedded.1' : '1', dell }; }
function rfMsg(id, msg, sev, args) { return { '@odata.type': '#Message.v1_1_2.Message', Message: msg, MessageArgs: args || [], MessageId: id, RelatedProperties: [], Resolution: 'None', Severity: sev || 'OK' }; }
function rfError(code, id, msg) { return { status: code, body: { error: { code: id, message: msg, '@Message.ExtendedInfo': [rfMsg(id, msg, 'Critical')] } } }; }
function rfGet(L, d, path) {
  const I = rfIds(d); const Tt = T[d.type]; const b = d.bmc; const c = DC.compute(L).dev[d.name] || {};
  const base = '/redfish/v1'; const sysU = base + '/Systems/' + I.sys, chU = base + '/Chassis/' + I.ch, mgrU = base + '/Managers/' + I.mgr;
  const health = c.redundant || Tt.psu.length < 2 ? 'OK' : 'Warning';
  const psus = Tt.psu.map((p, i) => ({ p, i, live: !!(c.ports && c.ports[p] && c.ports[p].live), w: c.ports && c.ports[p] ? Math.round(c.ports[p].w) : 0, id: I.dell ? 'PSU.Slot.' + (i + 1) : String(i) }));
  const inletName = I.dell ? 'System Board Inlet Temp' : '01-Inlet Ambient';
  switch (path.replace(/\/$/, '')) {
    case base: return { '@odata.context': base + '/$metadata#ServiceRoot.ServiceRoot', '@odata.id': base, '@odata.type': ODT('ServiceRoot', 'v1_17_0'), AccountService: { '@odata.id': base + '/AccountService' }, Chassis: { '@odata.id': base + '/Chassis' }, Description: 'Root Service', EventService: { '@odata.id': base + '/EventService' }, Id: 'RootService', Links: { Sessions: { '@odata.id': base + '/SessionService/Sessions' } }, Managers: { '@odata.id': base + '/Managers' }, Name: 'Root Service', Product: I.dell ? 'Integrated Dell Remote Access Controller' : 'ProLiant DL380 Gen11', RedfishVersion: I.dell ? '1.20.1' : '1.18.0', SessionService: { '@odata.id': base + '/SessionService' }, Systems: { '@odata.id': base + '/Systems' }, UUID: uuid(d.name), Vendor: I.dell ? 'Dell' : 'HPE' };
    case base + '/Systems': return { '@odata.id': base + '/Systems', '@odata.type': '#ComputerSystemCollection.ComputerSystemCollection', Members: [{ '@odata.id': sysU }], 'Members@odata.count': 1, Name: 'Computer System Collection' };
    case sysU: return { '@odata.id': sysU, '@odata.type': ODT('ComputerSystem', 'v1_20_0'), Actions: { '#ComputerSystem.Reset': { 'ResetType@Redfish.AllowableValues': ['On', 'ForceOff', 'ForceRestart', 'GracefulRestart', 'GracefulShutdown', 'PushPowerButton', 'Nmi', 'PowerCycle'], target: sysU + '/Actions/ComputerSystem.Reset' } }, AssetTag: b.asset, BiosVersion: Tt.bios, HostName: d.name + '.aurora.local', Id: I.sys, Links: { Chassis: [{ '@odata.id': chU }], ManagedBy: [{ '@odata.id': mgrU }] }, LocationIndicatorActive: !!b.loc, Manufacturer: I.dell ? 'Dell Inc.' : 'HPE', MemorySummary: { TotalSystemMemoryGiB: Tt.ram, Status: { Health: 'OK', State: 'Enabled' } }, Model: Tt.model, Name: 'System', PowerState: c.running ? 'On' : 'Off', ProcessorSummary: { Count: +Tt.cpu[0], Model: Tt.cpu.replace(/^\d × /, '') }, SKU: I.dell ? d.serial : 'P52534-B21', SerialNumber: I.dell ? 'CN' + (DC.hash(d.name) % 1e10) : d.serial, Status: { Health: health, HealthRollup: health, State: 'Enabled' }, SystemType: 'Physical', UUID: uuid(d.name) };
    case base + '/Chassis': return { '@odata.id': base + '/Chassis', '@odata.type': '#ChassisCollection.ChassisCollection', Members: [{ '@odata.id': chU }], 'Members@odata.count': 1, Name: 'Chassis Collection' };
    case chU: return { '@odata.id': chU, '@odata.type': ODT('Chassis', 'v1_25_0'), AssetTag: b.asset, ChassisType: 'RackMount', EnvironmentMetrics: { '@odata.id': chU + '/EnvironmentMetrics' }, Id: I.ch, LocationIndicatorActive: !!b.loc, Manufacturer: I.dell ? 'Dell Inc.' : 'HPE', Model: Tt.model, Name: 'Computer System Chassis', Power: { '@odata.id': chU + '/Power' }, PowerState: c.running ? 'On' : 'Off', PowerSubsystem: { '@odata.id': chU + '/PowerSubsystem' }, SerialNumber: d.serial, Status: { Health: health, HealthRollup: health, State: 'Enabled' }, Thermal: { '@odata.id': chU + '/Thermal' }, ThermalSubsystem: { '@odata.id': chU + '/ThermalSubsystem' } };
    case chU + '/Power': return { '@odata.id': chU + '/Power', '@odata.type': ODT('Power', 'v1_7_1'), Id: 'Power', Name: 'Power', PowerControl: [{ '@odata.id': chU + '/Power#/PowerControl/0', MemberId: '0', Name: 'System Power Control', PowerAllocatedWatts: Tt.alloc, PowerCapacityWatts: Tt.psuW, PowerConsumedWatts: Math.round(c.draw || 0), PowerLimit: { LimitException: 'LogEventOnly', LimitInWatts: d.capOn ? d.capW : null }, PowerMetrics: { AverageConsumedWatts: Math.round((c.draw || 0) * 0.98), IntervalInMin: 60, MaxConsumedWatts: Math.round((c.draw || 0) * 1.14), MinConsumedWatts: Math.round((c.draw || 0) * 0.84) } }], PowerSupplies: psus.map(x => ({ '@odata.id': chU + '/Power#/PowerSupplies/' + x.i, FirmwareVersion: '00.1D.7D', LastPowerOutputWatts: x.w, LineInputVoltage: x.live ? 231 : 0, LineInputVoltageType: 'ACMidLine', Manufacturer: I.dell ? 'DELL' : 'HPE', MemberId: x.id, Model: I.dell ? 'PWR SPLY,' + Tt.psuW + 'W,RDNT,LTON' : Tt.psuW + 'W Flex Slot Platinum Hot Plug', Name: I.dell ? 'PS' + (x.i + 1) + ' Status' : 'HpeServerPowerSupply', PowerCapacityWatts: Tt.psuW, PowerSupplyType: 'AC', SerialNumber: 'PS' + (DC.hash(d.name + x.p) % 1e8), Status: { Health: x.live ? 'OK' : 'Critical', State: x.live ? 'Enabled' : 'UnavailableOffline' } })), Redundancy: [{ '@odata.id': chU + '/Power#/Redundancy/0', MaxNumSupported: 4, MemberId: '0', MinNumNeeded: 2, Mode: 'N+m', Name: 'System Board PS Redundancy', Status: { Health: c.redundant ? 'OK' : 'Critical', State: 'Enabled' } }] };
    case chU + '/Thermal': {
      const s = sensors(L, d);
      return { '@odata.id': chU + '/Thermal', '@odata.type': ODT('Thermal', 'v1_7_1'), Id: 'Thermal', Name: 'Thermal', Fans: s.filter(x => x.u === 'RPM').map((x, i) => ({ '@odata.id': chU + '/Thermal#/Fans/' + i, MemberId: String(i), Name: x.n, PhysicalContext: 'SystemBoard', Reading: x.v, ReadingUnits: 'RPM', Status: { Health: 'OK', State: x.v ? 'Enabled' : 'StandbyOffline' } })), Temperatures: s.filter(x => x.u === 'degrees C').map((x, i) => ({ '@odata.id': chU + '/Thermal#/Temperatures/' + i, MemberId: String(i), Name: i === 0 ? inletName : i === 1 ? (I.dell ? 'System Board Exhaust Temp' : '14-Exhaust') : (I.dell ? 'CPU' + (i - 1) + ' Temp' : x.n), PhysicalContext: i === 0 ? 'Intake' : i === 1 ? 'Exhaust' : 'CPU', ReadingCelsius: x.v, Status: { Health: sensorStatus(x) === 'ok' || x.v == null ? 'OK' : sensorStatus(x) === 'nc' ? 'Warning' : 'Critical', State: x.v == null ? 'StandbyOffline' : 'Enabled' }, UpperThresholdCritical: x.thr[4], UpperThresholdNonCritical: x.thr[3] })) };
    }
    case chU + '/ThermalSubsystem': return { '@odata.id': chU + '/ThermalSubsystem', '@odata.type': ODT('ThermalSubsystem', 'v1_3_1'), Fans: { '@odata.id': chU + '/ThermalSubsystem/Fans' }, Id: 'ThermalSubsystem', Name: 'Thermal Subsystem', Status: { Health: 'OK', State: 'Enabled' }, ThermalMetrics: { '@odata.id': chU + '/ThermalSubsystem/ThermalMetrics' } };
    case chU + '/ThermalSubsystem/ThermalMetrics': { const s = sensors(L, d); return { '@odata.id': chU + '/ThermalSubsystem/ThermalMetrics', '@odata.type': ODT('ThermalMetrics', 'v1_3_1'), Id: 'ThermalMetrics', Name: 'Chassis Thermal Metrics', TemperatureReadingsCelsius: [{ DataSourceUri: chU + '/Sensors/InletTemp', DeviceName: 'Intake', PhysicalContext: 'Intake', Reading: s[0].v }, { DataSourceUri: chU + '/Sensors/ExhaustTemp', DeviceName: 'Exhaust', PhysicalContext: 'Exhaust', Reading: s[1].v }] }; }
    case chU + '/EnvironmentMetrics': { const s = sensors(L, d); return { '@odata.id': chU + '/EnvironmentMetrics', '@odata.type': ODT('EnvironmentMetrics', 'v1_3_2'), Id: 'EnvironmentMetrics', Name: 'Chassis Environment Metrics', PowerWatts: { DataSourceUri: chU + '/Sensors/SystemBoardPwrConsumption', Reading: Math.round(c.draw || 0) }, TemperatureCelsius: { DataSourceUri: chU + '/Sensors/InletTemp', Reading: s[0].v } }; }
    case chU + '/PowerSubsystem': return { '@odata.id': chU + '/PowerSubsystem', '@odata.type': ODT('PowerSubsystem', 'v1_1_2'), Allocation: { AllocatedWatts: Tt.alloc, RequestedWatts: Tt.alloc }, CapacityWatts: Tt.psuW, Id: 'PowerSubsystem', Name: 'Power Subsystem', PowerSupplies: { '@odata.id': chU + '/PowerSubsystem/PowerSupplies' }, PowerSupplyRedundancy: [{ MaxSupportedInGroup: 2, MinNeededInGroup: 1, RedundancyGroup: psus.map(x => ({ '@odata.id': chU + '/PowerSubsystem/PowerSupplies/' + x.id })), RedundancyType: 'Failover', Status: { Health: c.redundant ? 'OK' : 'Critical', State: 'Enabled' } }], Status: { Health: health, HealthRollup: health, State: 'Enabled' } };
    case chU + '/PowerSubsystem/PowerSupplies': return { '@odata.id': chU + '/PowerSubsystem/PowerSupplies', '@odata.type': '#PowerSupplyCollection.PowerSupplyCollection', Members: psus.map(x => ({ '@odata.id': chU + '/PowerSubsystem/PowerSupplies/' + x.id })), 'Members@odata.count': psus.length, Name: 'Power Supply Collection' };
    case base + '/Managers': return { '@odata.id': base + '/Managers', '@odata.type': '#ManagerCollection.ManagerCollection', Members: [{ '@odata.id': mgrU }], 'Members@odata.count': 1, Name: 'Manager Collection' };
    case mgrU: return { '@odata.id': mgrU, '@odata.type': ODT('Manager', 'v1_19_0'), DateTime: new Date(L.now * 1000).toISOString().slice(0, 19) + '+00:00', FirmwareVersion: b.fw, Id: I.mgr, LogServices: { '@odata.id': mgrU + '/LogServices' }, ManagerType: 'BMC', Model: T[d.type].bmc, Name: 'Manager', PowerState: 'On', Status: { Health: 'OK', State: 'Enabled' } };
    case mgrU + '/LogServices': return { '@odata.id': mgrU + '/LogServices', '@odata.type': '#LogServiceCollection.LogServiceCollection', Members: [{ '@odata.id': mgrU + '/LogServices/Sel' }], 'Members@odata.count': 1, Name: 'Log Service Collection' };
    case mgrU + '/LogServices/Sel/Entries': return { '@odata.id': mgrU + '/LogServices/Sel/Entries', '@odata.type': '#LogEntryCollection.LogEntryCollection', Members: b.sel.map((e, i) => ({ '@odata.id': mgrU + '/LogServices/Sel/Entries/' + (i + 1), Created: e.date.slice(6) + '-' + e.date.slice(0, 2) + '-' + e.date.slice(3, 5) + 'T' + e.time + '+00:00', EntryType: 'SEL', Id: String(i + 1), Message: e.sensor + ' : ' + e.desc, Severity: /lost|Failure|Lost/.test(e.desc) ? 'Critical' : 'OK' })), 'Members@odata.count': b.sel.length, Name: 'Log Entry Collection' };
    case base + '/SessionService': return { '@odata.id': base + '/SessionService', '@odata.type': ODT('SessionService', 'v1_1_9'), Id: 'SessionService', Name: 'Session Service', ServiceEnabled: true, SessionTimeout: 1800, Sessions: { '@odata.id': base + '/SessionService/Sessions' } };
    case base + '/SessionService/Sessions': { const ss = Object.keys(L.sessions[d.name] || {}); return { '@odata.id': base + '/SessionService/Sessions', '@odata.type': '#SessionCollection.SessionCollection', Members: ss.map(id => ({ '@odata.id': base + '/SessionService/Sessions/' + id })), 'Members@odata.count': ss.length, Name: 'Session Collection' }; }
    case base + '/AccountService/Accounts': return { '@odata.id': base + '/AccountService/Accounts', '@odata.type': '#ManagerAccountCollection.ManagerAccountCollection', Members: b.users.filter(u => u.name).map(u => ({ '@odata.id': base + '/AccountService/Accounts/' + u.id })), Name: 'Accounts Collection' };
  }
  const sm = path.match(/^\/redfish\/v1\/SessionService\/Sessions\/([\w-]+)$/);
  if (sm && L.sessions[d.name] && L.sessions[d.name][sm[1]]) { const s = L.sessions[d.name][sm[1]]; return { '@odata.id': path, '@odata.type': ODT('Session', 'v1_7_1'), Id: sm[1], Name: 'User Session', UserName: s.user, CreatedTime: new Date(s.t * 1000).toISOString().slice(0, 19) + '+00:00' }; }
  const pm = path.match(/\/PowerSubsystem\/PowerSupplies\/([\w.]+)$/);
  if (pm && path.startsWith(chU)) { const x = psus.find(y => y.id === pm[1]); if (x) return { '@odata.id': path, '@odata.type': ODT('PowerSupply', 'v1_5_3'), Id: x.id, InputNominalVoltageType: 'AC200To240V', LineInputStatus: x.live ? 'Normal' : 'LossOfInput', Manufacturer: I.dell ? 'DELL' : 'HPE', Name: 'PS' + (x.i + 1), PowerCapacityWatts: Tt.psuW, PowerSupplyType: 'AC', Status: { Health: x.live ? 'OK' : 'Critical', State: x.live ? 'Enabled' : 'UnavailableOffline' } }; }
  return null;
}
function uuid(s) { const h = n => (DC.hash(s + n) >>> 0).toString(16).padStart(8, '0'); return (h(1) + h(2) + h(3) + h(4)).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-$3-$4-$5'); }
function rfRequest(L, d, method, path, body, auth, S) {
  const I = rfIds(d); const b = d.bmc;
  const sessPost = method === 'POST' && path.replace(/\/$/, '') === '/redfish/v1/SessionService/Sessions';
  const okPaths = ['/redfish/v1', '/redfish/v1/', '/redfish', '/redfish/'];
  let user = null;
  if (!sessPost && !okPaths.includes(path)) {
    if (auth.token) { for (const s of Object.values(L.sessions[d.name] || {})) if (s.token === auth.token) user = s.user; }
    else if (auth.basic) { const [u, ...p] = auth.basic.split(':'); const acc = b.users.find(x => x.name === u && x.on && x.pw === p.join(':') && x.priv >= 2); if (acc) user = acc.name; }
    if (!user) return { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="RedfishService"' }, body: { error: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.NoValidSession', 'There is no valid session established with the implementation.', 'Critical')], code: 'Base.1.18.GeneralError', message: 'A general error has occurred. See ExtendedInfo for more information' } } };
  }
  if (path === '/redfish' || path === '/redfish/') return { status: 200, body: { v1: '/redfish/v1/' } };
  if (method === 'GET') { const r = rfGet(L, d, path.replace(/#.*$/, '')); if (!r) return rfError(404, 'Base.1.18.ResourceMissingAtURI', 'The resource at the URI \'' + path + '\' was not found.'); DC.log(L, 'redfish', { dev: d.name, path, user }); return { status: 200, body: r, headers: { 'OData-Version': '4.0', ETag: 'W/"' + (DC.hash(JSON.stringify(r)) % 1e6) + '"' } }; }
  let data = null;
  if (body != null && body !== '') { try { data = JSON.parse(body); } catch (e) { return rfError(400, 'Base.1.18.MalformedJSON', 'The request body submitted was malformed JSON and could not be parsed by the receiving service.'); } }
  if (sessPost) {
    const acc = data && b.users.find(x => x.name === data.UserName && x.on && x.pw === data.Password && x.priv >= 2);
    if (!acc) return { status: 401, body: { error: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.SessionLimitExceeded'.replace('SessionLimitExceeded', 'NoValidSession'), 'There is no valid session established with the implementation.', 'Critical')], code: 'Base.1.18.GeneralError', message: 'A general error has occurred. See ExtendedInfo for more information' } } };
    const id = String(DC.hash(d.name + L.seq + 'sess') % 1e6 + 10);
    const token = (DC.hash(id + 'tok').toString(16) + DC.hash(id + 'tok2').toString(16) + DC.hash(id + 'tok3').toString(16)).slice(0, 32);
    L.sessions[d.name] = L.sessions[d.name] || {}; L.sessions[d.name][id] = { token, user: acc.name, t: L.now };
    DC.log(L, 'rf-session', { dev: d.name, id, op: 'create' });
    return { status: 201, headers: { Location: '/redfish/v1/SessionService/Sessions/' + id, 'X-Auth-Token': token, 'OData-Version': '4.0' }, body: rfGet(L, d, '/redfish/v1/SessionService/Sessions/' + id) };
  }
  const del = path.match(/^\/redfish\/v1\/SessionService\/Sessions\/([\w-]+)$/);
  if (method === 'DELETE' && del) { if (!L.sessions[d.name] || !L.sessions[d.name][del[1]]) return rfError(404, 'Base.1.18.ResourceMissingAtURI', 'The resource at the URI \'' + path + '\' was not found.'); delete L.sessions[d.name][del[1]]; DC.log(L, 'rf-session', { dev: d.name, id: del[1], op: 'delete' }); return { status: 200, body: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.Success', 'The request completed successfully.')] } }; }
  const sysU = '/redfish/v1/Systems/' + I.sys, chU = '/redfish/v1/Chassis/' + I.ch;
  if (method === 'POST' && path === sysU + '/Actions/ComputerSystem.Reset') {
    const rt = data && data.ResetType; const allowed = ['On', 'ForceOff', 'ForceRestart', 'GracefulRestart', 'GracefulShutdown', 'PushPowerButton', 'Nmi', 'PowerCycle'];
    if (!allowed.includes(rt)) return rfError(400, 'Base.1.18.ActionParameterValueNotInList', 'The value \'' + rt + '\' for the parameter ResetType is not in the list of acceptable values.');
    const c = DC.compute(L).dev[d.name];
    if ((rt === 'GracefulShutdown' || rt === 'ForceOff') && !c.running) return rfError(409, 'Base.1.18.ActionNotSupported', 'The server is already powered off.');
    DC.powerAction(L, d.name, rt, 'redfish'); return { status: 204, body: null };
  }
  if (method === 'PATCH' && (path === sysU || path === chU)) {
    if (!data || typeof data !== 'object') return rfError(400, 'Base.1.18.MalformedJSON', 'The request body submitted was malformed JSON and could not be parsed by the receiving service.');
    const RO = ['PowerState', 'Model', 'Manufacturer', 'SerialNumber', 'Id', 'Status', 'BiosVersion', 'UUID'];
    for (const k of Object.keys(data)) {
      if (RO.includes(k)) return rfError(400, 'Base.1.18.PropertyNotWritable', 'The property ' + k + ' is a read only property and cannot be assigned a value.');
      if (!['AssetTag', 'LocationIndicatorActive', 'IndicatorLED'].includes(k)) return rfError(400, 'Base.1.18.PropertyUnknown', 'The property ' + k + ' is not in the list of valid properties for the resource.');
    }
    if ('AssetTag' in data) { if (typeof data.AssetTag !== 'string' || data.AssetTag.length > 64) return rfError(400, 'Base.1.18.PropertyValueTypeError', 'The value for the property AssetTag is of a different type than the property can accept.'); b.asset = data.AssetTag; }
    if ('LocationIndicatorActive' in data) { if (typeof data.LocationIndicatorActive !== 'boolean') return rfError(400, 'Base.1.18.PropertyValueTypeError', 'The value for the property LocationIndicatorActive is of a different type than the property can accept.'); b.loc = data.LocationIndicatorActive; }
    if ('IndicatorLED' in data) b.loc = data.IndicatorLED !== 'Off';
    DC.log(L, 'rf-patch', { dev: d.name, path, keys: Object.keys(data) });
    if (I.dell) return { status: 200, body: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.Success', 'The request completed successfully.')] } };
    return { status: 200, body: { error: { code: 'iLO.0.10.ExtendedInfo', message: 'See @Message.ExtendedInfo for more information.', '@Message.ExtendedInfo': [{ MessageId: 'Base.1.18.Success' }] } } };
  }
  if (rfGet(L, d, path)) return { status: 405, headers: { Allow: 'GET' }, body: { error: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.OperationNotAllowed', 'The HTTP method is not allowed on this resource.', 'Critical')], code: 'Base.1.18.GeneralError', message: 'A general error has occurred. See ExtendedInfo for more information' } } };
  return rfError(404, 'Base.1.18.ResourceMissingAtURI', 'The resource at the URI \'' + path + '\' was not found.');
}
const UPS_GROUPS = { upsIdent: ['upsIdentManufacturer', 'upsIdentModel', 'upsIdentUPSSoftwareVersion', 'upsIdentAgentSoftwareVersion', 'upsIdentName'], upsBattery: ['upsBatteryStatus', 'upsSecondsOnBattery', 'upsEstimatedMinutesRemaining', 'upsEstimatedChargeRemaining', 'upsBatteryVoltage', 'upsBatteryTemperature'], upsInput: ['upsInputLineBads', 'upsInputNumLines', 'upsInputFrequency', 'upsInputVoltage'], upsOutput: ['upsOutputSource', 'upsOutputFrequency', 'upsOutputNumLines', 'upsOutputVoltage', 'upsOutputCurrent', 'upsOutputPower', 'upsOutputPercentLoad'], upsAlarm: ['upsAlarmsPresent'], upsConfig: ['upsConfigInputVoltage', 'upsConfigOutputVA', 'upsConfigOutputPower', 'upsConfigLowBattTime'] };
function agent(L, host) {
  const c = DC.compute(L); const rows = [];
  const add = (mib, name, idx, type, val, opt) => rows.push(Object.assign({ mib, name, idx: String(idx), type, val }, opt || {}));
  const sys = (descr, name, loc, oid) => { add('SNMPv2-MIB', 'sysDescr', 0, 'STRING', descr); add('SNMPv2-MIB', 'sysObjectID', 0, 'OID', oid); add('DISMAN-EVENT-MIB', 'sysUpTimeInstance', '', 'Timeticks', 1873400211); add('SNMPv2-MIB', 'sysContact', 0, 'STRING', 'exploitation@aurora-sport.fr'); add('SNMPv2-MIB', 'sysName', 0, 'STRING', name); add('SNMPv2-MIB', 'sysLocation', 0, 'STRING', loc); };
  const pn = DC.pduHost(L, host);
  if (pn) {
    const P = L.pdu[pn], cp = c.pdu[pn], R = L.racks[P.rack];
    sys('Schneider Electric Network Management Card, Rack PDU 2G (Metered-by-Outlet with Switching)', pn, 'Aurora ' + (R.site === 'siege' ? 'salle S1' : 'Ondalis SDN2 cage C12') + ' / ' + P.rack + ' / voie ' + P.side, 'PowerNet-MIB::rPDU2');
    add('PowerNet-MIB', 'rPDU2IdentName', 1, 'STRING', pn); add('PowerNet-MIB', 'rPDU2IdentLocation', 1, 'STRING', P.rack + ' voie ' + P.side);
    add('PowerNet-MIB', 'rPDU2DeviceStatusLoadState', 1, 'INTEGER', ['lowLoad', 'normal', 'nearOverload', 'overload'].indexOf(cp.legs.some(g => g.state === 'overload') ? 'overload' : cp.legs.some(g => g.state === 'nearOverload') ? 'nearOverload' : cp.w < 50 ? 'lowLoad' : 'normal') + 1, { enum: ['lowLoad', 'normal', 'nearOverload', 'overload'] });
    add('PowerNet-MIB', 'rPDU2DeviceStatusPower', 1, 'INTEGER', Math.round(cp.w / 10));
    add('PowerNet-MIB', 'rPDU2DeviceStatusEnergy', 1, 'INTEGER', 41000 + DC.hash(pn) % 9000);
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseStatusIndex', i + 1, 'INTEGER', i + 1));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseStatusLoadState', i + 1, 'INTEGER', ['lowLoad', 'normal', 'nearOverload', 'overload'].indexOf(g.state) + 1, { enum: ['lowLoad', 'normal', 'nearOverload', 'overload'] }));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseStatusCurrent', i + 1, 'INTEGER', Math.round(g.a * 10)));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseStatusVoltage', i + 1, 'INTEGER', cp.live ? 231 - i : 0));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseStatusPower', i + 1, 'INTEGER', Math.round(g.w / 10)));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseConfigLowLoadCurrentThreshold', i + 1, 'INTEGER', 0, { rw: 'low', ph: i }));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseConfigNearOverloadCurrentThreshold', i + 1, 'INTEGER', P.near[i], { rw: 'near', ph: i }));
    cp.legs.forEach((g, i) => add('PowerNet-MIB', 'rPDU2PhaseConfigOverloadCurrentThreshold', i + 1, 'INTEGER', P.over[i], { rw: 'over', ph: i }));
    const name = n => { const x = cp.outlets[n - 1]; return x.dev ? x.dev + ' ' + x.port : 'Outlet ' + n; };
    P.outlets.forEach(o => add('PowerNet-MIB', 'rPDU2OutletSwitchedStatusName', o.n, 'STRING', name(o.n)));
    P.outlets.forEach(o => add('PowerNet-MIB', 'rPDU2OutletSwitchedStatusState', o.n, 'INTEGER', o.on ? 2 : 1, { enum: ['off', 'on'] }));
    P.outlets.forEach(o => add('PowerNet-MIB', 'rPDU2OutletSwitchedControlCommand', o.n, 'INTEGER', o.on ? 1 : 2, { enum: ['immediateOn', 'immediateOff', 'immediateReboot', 'outletUnknown', 'delayedOn', 'delayedOff', 'delayedReboot', 'cancelPendingCommand'], rw: 'outlet', n: o.n }));
    P.outlets.forEach(o => add('PowerNet-MIB', 'rPDU2OutletMeteredStatusCurrent', o.n, 'INTEGER', Math.round(cp.outlets[o.n - 1].a * 10)));
    P.outlets.forEach(o => add('PowerNet-MIB', 'rPDU2OutletMeteredStatusPower', o.n, 'INTEGER', Math.round(cp.outlets[o.n - 1].w)));
    return { rows, kind: 'pdu', name: pn };
  }
  const un = DC.upsHost(L, host);
  if (un) {
    const U = L.ups[un], cu = c.ups[un]; const mains = DC.mainsLive(L);
    sys('Schneider Electric Galaxy VS 40kW, Network Management Card 4', un, 'Aurora salle S1, local onduleurs', 'PowerNet-MIB::galaxyVS');
    add('UPS-MIB', 'upsIdentManufacturer', 0, 'STRING', 'Schneider Electric'); add('UPS-MIB', 'upsIdentModel', 0, 'STRING', 'Galaxy VS 40kW'); add('UPS-MIB', 'upsIdentUPSSoftwareVersion', 0, 'STRING', 'UPS 09.4'); add('UPS-MIB', 'upsIdentAgentSoftwareVersion', 0, 'STRING', 'NMC 3.2.1'); add('UPS-MIB', 'upsIdentName', 0, 'STRING', un);
    const low = cu.runtime > 0 && cu.runtime < U.lowRt;
    add('UPS-MIB', 'upsBatteryStatus', 0, 'INTEGER', low ? 3 : 2, { enum: ['unknown', 'batteryNormal', 'batteryLow', 'batteryDepleted'] });
    add('UPS-MIB', 'upsSecondsOnBattery', 0, 'INTEGER', 0, { units: 'seconds' }); add('UPS-MIB', 'upsEstimatedMinutesRemaining', 0, 'INTEGER', Math.round(cu.runtime / 60), { units: 'minutes' }); add('UPS-MIB', 'upsEstimatedChargeRemaining', 0, 'INTEGER', U.charge, { units: 'percent' }); add('UPS-MIB', 'upsBatteryVoltage', 0, 'INTEGER', U.health < 0.6 ? 5310 : 5452, { units: '0.1 Volt DC' }); add('UPS-MIB', 'upsBatteryTemperature', 0, 'INTEGER', Math.round(U.temp), { units: 'degrees Centigrade' });
    add('UPS-MIB', 'upsInputLineBads', 0, 'Counter32', 3); add('UPS-MIB', 'upsInputNumLines', 0, 'INTEGER', 3);
    [1, 2, 3].forEach(i => add('UPS-MIB', 'upsInputFrequency', i, 'INTEGER', mains ? 500 : 0, { units: '0.1 Hertz' })); [1, 2, 3].forEach(i => add('UPS-MIB', 'upsInputVoltage', i, 'INTEGER', mains ? 232 - i : 0, { units: 'RMS Volts' }));
    add('UPS-MIB', 'upsOutputSource', 0, 'INTEGER', U.mode === 'bypass' ? 4 : U.mode === 'off' ? 2 : !mains ? 5 : 3, { enum: ['other', 'none', 'normal', 'bypass', 'battery', 'booster', 'reducer'] });
    add('UPS-MIB', 'upsOutputFrequency', 0, 'INTEGER', 500, { units: '0.1 Hertz' }); add('UPS-MIB', 'upsOutputNumLines', 0, 'INTEGER', 3);
    [1, 2, 3].forEach(i => add('UPS-MIB', 'upsOutputVoltage', i, 'INTEGER', U.mode === 'off' ? 0 : 230, { units: 'RMS Volts' }));
    [1, 2, 3].forEach(i => add('UPS-MIB', 'upsOutputCurrent', i, 'INTEGER', Math.round(cu.phaseA[i - 1] * 10), { units: '0.1 RMS Amp' }));
    [1, 2, 3].forEach(i => add('UPS-MIB', 'upsOutputPower', i, 'INTEGER', Math.round(cu.phases[i - 1]), { units: 'Watts' }));
    [1, 2, 3].forEach(i => add('UPS-MIB', 'upsOutputPercentLoad', i, 'INTEGER', Math.round(100 * cu.phases[i - 1] / (U.kw * 1000 / 3)), { units: 'percent' }));
    add('UPS-MIB', 'upsAlarmsPresent', 0, 'Gauge32', (U.mode !== 'online' ? 1 : 0) + (U.health < 0.6 && U.test === 'Failed' ? 1 : 0));
    add('UPS-MIB', 'upsConfigInputVoltage', 0, 'INTEGER', 400, { units: 'RMS Volts' }); add('UPS-MIB', 'upsConfigOutputVA', 0, 'INTEGER', 40000, { units: 'Volt-Amps' }); add('UPS-MIB', 'upsConfigOutputPower', 0, 'INTEGER', 40000, { units: 'Watts' });
    add('UPS-MIB', 'upsConfigLowBattTime', 0, 'INTEGER', Math.round(U.lowRt / 60), { units: 'minutes', rw: 'lowbatt' });
    add('PowerNet-MIB', 'upsBasicBatteryLastReplaceDate', 0, 'STRING', U.battDate.slice(5, 7) + '/' + U.battDate.slice(8, 10) + '/' + U.battDate.slice(0, 4));
    add('PowerNet-MIB', 'upsAdvBatteryRunTimeRemaining', 0, 'Timeticks', cu.runtime * 100);
    add('PowerNet-MIB', 'upsAdvBatteryReplaceIndicator', 0, 'INTEGER', U.health < 0.6 && U.test === 'Failed' ? 2 : 1, { enum: ['noBatteryNeedsReplacing', 'batteryNeedsReplacing'] });
    add('PowerNet-MIB', 'upsAdvTestDiagnostics', 0, 'INTEGER', 1, { enum: ['noTestDiagnostics', 'testDiagnostics'], rw: 'test' });
    add('PowerNet-MIB', 'upsAdvTestDiagnosticsResults', 0, 'INTEGER', U.test === 'No test initiated' ? 3 : U.test === 'Failed' ? 2 : 1, { enum: ['ok', 'failed', 'invalidTest', 'testInProgress'] });
    return { rows, kind: 'ups', name: un };
  }
  return null;
}
function nutVars(L, u) {
  const U = L.ups[u]; const c = DC.compute(L).ups[u]; const mains = DC.mainsLive(L);
  const st = U.mode === 'off' ? 'OFF' : U.mode === 'bypass' ? 'OL BYPASS' : !mains ? 'OB DISCHRG' : U.charge < 100 ? 'OL CHRG' : 'OL';
  const v = {
    'battery.charge': String(U.charge), 'battery.date': U.battDate.slice(5, 7) + '/' + U.battDate.slice(8, 10) + '/' + U.battDate.slice(0, 4), 'battery.runtime': String(c.runtime), 'battery.runtime.low': String(U.lowRt), 'battery.voltage': U.health < 0.6 ? '531.0' : '545.2',
    'device.mfr': 'APC', 'device.model': 'Galaxy VS 40kW', 'device.serial': U.serial, 'device.type': 'ups',
    'driver.name': 'snmp-ups', 'driver.parameter.mibs': 'apcc', 'driver.parameter.pollinterval': '2', 'driver.parameter.port': U.ip, 'driver.parameter.snmp_version': 'v3', 'driver.parameter.synchronous': 'auto', 'driver.version': '2.8.3', 'driver.version.data': 'apcc MIB 1.60', 'driver.version.internal': '1.31',
    'input.frequency': mains ? '50.0' : '0.0', 'input.phases': '3', 'input.voltage': mains ? '400.0' : '0.0',
    'output.frequency': '50.0', 'output.phases': '3', 'output.voltage': U.mode === 'off' ? '0.0' : '230.0',
    'output.L1.power.percent': String(Math.round(100 * c.phases[0] / (U.kw * 1000 / 3))), 'output.L2.power.percent': String(Math.round(100 * c.phases[1] / (U.kw * 1000 / 3))), 'output.L3.power.percent': String(Math.round(100 * c.phases[2] / (U.kw * 1000 / 3))),
    'ups.beeper.status': U.beeper, 'ups.firmware': 'UPS 09.4', 'ups.load': String(c.load), 'ups.mfr': 'APC', 'ups.mfr.date': '05/22/2023', 'ups.model': 'Galaxy VS 40kW', 'ups.power.nominal': '40000', 'ups.realpower': String(Math.round(c.w)), 'ups.serial': U.serial,
    'ups.status': st + (U.health < 0.6 && U.test === 'Failed' ? ' RB' : ''), 'ups.temperature': U.temp.toFixed(1), 'ups.test.result': U.test, 'ups.delay.shutdown': '90', 'ups.delay.start': '0',
  };
  return v;
}
function nutTest(L, u, kind) {
  const U = L.ups[u];
  if (kind === 'quick') U.test = U.health < 0.6 ? 'Failed' : 'Ok';
  else U.test = 'In progress';
  DC.log(L, 'ups-test', { ups: u, kind, result: U.test });
}
// ===================================================================== plan de salle (topologie SVG 760 × 300, partagé avec la console)
function plan(L, opts) {
  const esc = (opts && opts.esc) || (s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]));
  const c = DC.compute(L); const sel = opts && opts.sel; const nodes = (opts && opts.nodes) || [];
  let s = '<defs><pattern id="dcx-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" class="dcx-hl"/></pattern></defs>';
  // chaîne électrique à gauche
  const mains = DC.mainsLive(L);
  s += '<g class="dcx-pw"><rect x="10" y="12" width="94" height="30" rx="6" class="dcx-src ' + (L.grid.mains ? 'up' : 'down') + '"/><text x="57" y="31">Enedis 400 V</text>';
  s += '<rect x="10" y="52" width="94" height="30" rx="6" class="dcx-src ' + (L.grid.genset.state === 'running' ? 'up' : 'idle') + '"/><text x="57" y="71">Groupe 250 kVA</text>';
  s += '<rect x="22" y="94" width="70" height="26" rx="6" class="dcx-src ' + (mains ? 'up' : 'down') + '"/><text x="57" y="111">TGBT · ATS</text></g>';
  s += '<path d="M57,42v10M57,82v12" class="dcx-bus ' + (mains ? 'up' : 'down') + '"/>';
  const ups = [['ups-a', 'A', 140], ['ups-b', 'B', 214]];
  for (const [u, side, y] of ups) {
    const U = L.ups[u]; const cu = c.ups[u]; const st = !cu.out ? 'down' : U.mode !== 'online' ? 'warn' : 'up';
    s += '<path d="M57,120 V' + (y + 16) + ' H74" class="dcx-bus ' + (mains ? 'up' : 'down') + '"/>';
    s += '<g class="dcx-ups ' + st + '"><rect x="74" y="' + y + '" width="104" height="34" rx="7"/><text x="126" y="' + (y + 15) + '">' + u.toUpperCase() + ' · ' + cu.load + ' %</text><text x="126" y="' + (y + 28) + '" class="dcx-sm">' + (U.mode === 'online' ? 'double conversion' : U.mode === 'bypass' ? 'BYPASS' : U.mode === 'off' ? 'ARRÊT' : U.mode) + '</text></g>';
  }
  // salle S1 : deux rangées autour de l'allée froide
  s += '<rect x="196" y="14" width="330" height="270" rx="12" class="dcx-room"/><text x="210" y="32" class="dcx-zl">Salle S1 · ' + c.cool.it.toFixed(1).replace('.', ',') + ' kW IT · PUE ' + String(c.site.siege.pue).replace('.', ',') + '</text>';
  s += '<rect x="214" y="124" width="296" height="44" rx="6" class="dcx-cold ' + (L.cool.door === 'open' ? 'open' : '') + '"/><text x="362" y="150" class="dcx-alb">allée froide confinée · soufflage ' + String(c.cool.supply).replace('.', ',') + ' °C</text>';
  s += '<text x="490" y="68" class="dcx-hot">allée chaude</text><text x="490" y="234" class="dcx-hot">allée chaude</text>';
  const rowA = [['R01', 222], ['CLIM-1', 290], ['R02', 324], ['R03', 392]], rowB = [['R04', 222], ['R05', 290], ['CLIM-2', 358], ['R06', 392]];
  const drawRow = (row, y, up) => {
    for (const [id, x] of row) {
      if (id.startsWith('CLIM')) {
        const u = L.cool.units[id]; const st = u.state === 'run' ? (u.derate < 1 ? 'warn' : 'up') : 'down';
        s += '<g class="dcx-crac ' + st + '"><rect x="' + x + '" y="' + y + '" width="30" height="48" rx="4"/><text x="' + (x + 15) + '" y="' + (y + 27) + '" transform="rotate(-90 ' + (x + 15) + ' ' + (y + 24) + ')" class="dcx-cl">' + id + '</text></g>';
        continue;
      }
      const fa = c.feed[id + '-A'], fb = c.feed[id + '-B']; const r = c.rack[id];
      const pct = Math.max(fa ? fa.maxLegPct : 0, fb ? fb.maxLegPct : 0);
      const lost = (fa && !fa.live) || (fb && !fb.live);
      const hot = r.inlet > 27 && r.w > 0;
      const cls = 'dcx-rack' + (pct > 100 ? ' over' : pct > 80 ? ' warn' : '') + (hot ? ' hot' : '') + (lost ? ' lost' : '') + (sel === id ? ' sel' : '');
      s += '<g class="' + cls + '" data-rack="' + id + '"><rect x="' + x + '" y="' + y + '" width="62" height="48" rx="4"/>' + (r.open ? '<rect x="' + (x + 3) + '" y="' + (y + 3) + '" width="8" height="42" fill="url(#dcx-hatch)" class="dcx-open"><title>' + r.open + ' U sans obturateur</title></rect>' : '') + '<text x="' + (x + 34) + '" y="' + (y + 17) + '" class="dcx-rn">' + id + '</text><text x="' + (x + 34) + '" y="' + (y + 30) + '" class="dcx-sm">' + (r.w / 1000).toFixed(2).replace('.', ',') + ' kW</text><text x="' + (x + 34) + '" y="' + (y + 42) + '" class="dcx-sm ' + (hot ? 'dcx-hott' : '') + '">' + (r.w > 0 ? String(r.inlet).replace('.', ',') + ' °C' : '—') + '</text></g>';
      // voies A et B
      const ya = up ? 40 : 262, yb = up ? 50 : 272;
      s += '<line x1="' + (x + 18) + '" y1="' + (up ? y : y + 48) + '" x2="' + (x + 18) + '" y2="' + ya + '" class="dcx-feed a ' + (fa && fa.live ? (fa.maxLegPct > 100 ? 'over' : 'up') : 'down') + '"/>';
      s += '<line x1="' + (x + 44) + '" y1="' + (up ? y : y + 48) + '" x2="' + (x + 44) + '" y2="' + yb + '" class="dcx-feed b ' + (fb && fb.live ? (fb.maxLegPct > 100 ? 'over' : 'up') : 'down') + '"/>';
    }
  };
  drawRow(rowA, 72, true); drawRow(rowB, 178, false);
  // barres de distribution A et B
  const aLive = c.ups['ups-a'].out, bLive = c.ups['ups-b'].out;
  s += '<path d="M178,157 H186 M186,40 V262 M186,40 H460 M186,262 H460" class="dcx-busa ' + (aLive ? 'up' : 'down') + '"/><text x="464" y="43" class="dcx-sm dcx-la">voie A</text><text x="464" y="265" class="dcx-sm dcx-la">voie A</text>';
  s += '<path d="M178,231 H190 M190,50 V272 M190,50 H460 M190,272 H460" class="dcx-busb ' + (bLive ? 'up' : 'down') + '"/><text x="464" y="53" class="dcx-sm dcx-lb">voie B</text><text x="464" y="275" class="dcx-sm dcx-lb">voie B</text>';
  // cage de Saint-Denis
  s += '<rect x="540" y="14" width="210" height="122" rx="12" class="dcx-room coloc"/><text x="554" y="32" class="dcx-zl">Ondalis SDN2 · cage C12</text>';
  for (const [id, x] of [['C12-01', 560], ['C12-02', 650]]) {
    const r = c.rack[id]; const R = L.racks[id]; const alloc = r.alloc / 1000; const fa = c.feed['SDN2-' + id + '-A'], fb = c.feed['SDN2-' + id + '-B'];
    const over = alloc > R.engagedKW || (fa && fa.pct > 100) || (fb && fb.pct > 100);
    s += '<g class="dcx-rack' + (over ? ' over' : '') + (sel === id ? ' sel' : '') + '" data-rack="' + id + '"><rect x="' + x + '" y="44" width="78" height="52" rx="4"/><text x="' + (x + 39) + '" y="62" class="dcx-rn">' + id + '</text><text x="' + (x + 39) + '" y="76" class="dcx-sm">' + alloc.toFixed(2).replace('.', ',') + ' / ' + R.engagedKW + ' kW</text><text x="' + (x + 39) + '" y="89" class="dcx-sm">' + r.used + ' U occupés</text></g>';
  }
  s += '<text x="645" y="122" class="dcx-sm">par baie : arrivées A et B, 16 A mono</text>';
  // poste d'administration et nœud pve04 (terminaux)
  for (const n of nodes) {
    const [x, y] = n === 'adm-ql01' ? [600, 214] : [700, 214];
    const lbl = n === 'adm-ql01' ? 'poste d\'admin' : 'nœud Proxmox';
    s += '<g class="dcx-node' + (sel === n ? ' sel' : '') + '" data-r="' + n + '" tabindex="0" role="button" aria-label="Terminal de ' + n + '"><rect x="' + (x - 40) + '" y="' + (y - 26) + '" width="80" height="76" rx="8" class="dcx-hit"/>' + (n === 'adm-ql01' ? '<rect x="' + (x - 22) + '" y="' + (y - 18) + '" width="44" height="28" rx="3" class="dcx-pc"/><path d="M' + (x - 10) + ',' + (y + 16) + 'h20M' + x + ',' + (y + 10) + 'v6" class="dcx-pcl"/>' : '<rect x="' + (x - 24) + '" y="' + (y - 14) + '" width="48" height="12" rx="2" class="dcx-pc"/><rect x="' + (x - 24) + '" y="' + y + '" width="48" height="12" rx="2" class="dcx-pc"/>') + '<text x="' + x + '" y="' + (y + 30) + '" class="dcx-rn">' + n + '</text><text x="' + x + '" y="' + (y + 42) + '" class="dcx-sm">' + lbl + '</text></g>';
  }
  if (nodes.length) s += '<path d="M560,214 H526" class="dcx-oob"/><text x="600" y="181" class="dcx-sm">VLAN 98 · hors bande</text>';
  return s;
}
DC.plan = plan;
DC.sensors = sensors; DC.sensorStatus = sensorStatus; DC.fmtNum = fmtNum; DC.rfGet = rfGet; DC.rfRequest = rfRequest; DC.rfMsg = rfMsg; DC.rfError = rfError; DC.agent = agent; DC.UPS_GROUPS = UPS_GROUPS; DC.nutVars = nutVars; DC.nutTest = nutTest;
})(typeof window !== 'undefined' ? window : globalThis);
