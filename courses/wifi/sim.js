/* Wi-Fi entreprise — modèle du réseau sans fil d'Aurora (sans DOM).
   Contrôleur Catalyst 9800-40 « wlc01 » (IOS XE 17.15), AP du siège, du stade et de la boutique,
   propagation radio, RRM (DCA/TPC), interférences co-canal, clients et itinérance, chemin RADIUS. */
(function (G) {
'use strict';
const W = (G.WF = {});
const clone = x => JSON.parse(JSON.stringify(x));
const r1 = x => Math.round(x * 10) / 10;
W.clone = clone;

// ------------------------------------------------------------------ radio : bandes, canaux, propagation
// Domaine réglementaire ETSI (France) : 5 GHz = 36-64 et 100-140, 6 GHz = 5945-6425 MHz (canaux 1 à 93, LPI).
const C5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140];
const C6 = Array.from({ length: 24 }, (_, i) => 1 + 4 * i);
const BAND = {
  24: { key: '24', cli: '24ghz', label: '2,4 GHz', slot: 0, pl1: 40.05, noise: -92, max: 20, chans: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], dca: [1, 6, 11], radio: '802.11ax - 2.4 GHz' },
  5: { key: '5', cli: '5ghz', label: '5 GHz', slot: 1, pl1: 46.4, noise: -95, max: 20, chans: C5, dca: C5.slice(), radio: '802.11ax - 5 GHz' },
  6: { key: '6', cli: '6ghz', label: '6 GHz', slot: 2, pl1: 47.9, noise: -96, max: 18, chans: C6, dca: [5, 21, 37, 53, 69, 85], radio: '802.11ax - 6 GHz' },
};
const G5 = {
  40: [[36, 40], [44, 48], [52, 56], [60, 64], [100, 104], [108, 112], [116, 120], [124, 128], [132, 136]],
  80: [[36, 48], [52, 64], [100, 112], [116, 128]],
  160: [[36, 64], [100, 128]],
};
const RATES = {
  24: ['1', '2', '5.5', '11', '6', '9', '12', '18', '24', '36', '48', '54'],
  5: ['6', '9', '12', '18', '24', '36', '48', '54'],
  6: ['6', '9', '12', '18', '24', '36', '48', '54'],
};
// SNR minimal (dB) pour tenir un débit de base : un client sous ce seuil ne peut plus rester associé
const SNR_RATE = { 1: 0, 2: 3, 5.5: 6, 11: 9, 6: 5, 9: 6, 12: 8, 18: 10, 24: 17, 36: 20, 48: 24, 54: 25 };
// Débits HE (802.11ax) en Mb/s, 1 flux spatial, GI 0,8 µs, par largeur — MCS 0 à 11 ; SNR requis
const HE = {
  20: [8.6, 17.2, 25.8, 34.4, 51.6, 68.8, 77.4, 86.0, 103.2, 114.7, 129.0, 143.4],
  40: [17.2, 34.4, 51.6, 68.8, 103.2, 137.6, 154.9, 172.1, 206.5, 229.4, 258.1, 286.8],
  80: [36.0, 72.1, 108.1, 144.1, 216.2, 288.2, 324.3, 360.3, 432.4, 480.4, 540.4, 600.4],
  160: [72.1, 144.1, 216.2, 288.2, 432.4, 576.5, 648.5, 720.6, 864.7, 960.8, 1080.9, 1201.0],
};
const SNR_MCS = [5, 8, 11, 14, 18, 21, 23, 25, 29, 31, 34, 37];
const isDfs = ch => ch >= 52 && ch <= 144;
const isWeather = ch => ch >= 120 && ch <= 128;
const isPsc = ch => (ch - 5) % 16 === 0;
const freq = (b, ch) => b === '24' ? 2407 + 5 * ch : b === '5' ? 5000 + 5 * ch : 5950 + 5 * ch;
function block(b, ch, w) {
  if (b === '24' || w <= 20) return [ch, ch];
  if (b === '5') return (G5[w] || []).find(([a, z]) => ch >= a && ch <= z) || null;
  const n = w / 20, k = (ch - 1) / 4, s = Math.floor(k / n) * n, first = 1 + 4 * s, last = first + 4 * (n - 1);
  return last <= 93 ? [first, last] : null;
}
function fitWidth(b, ch, w) {
  if (b === '24') return 20;
  for (const x of [160, 80, 40, 20]) if (x <= w && block(b, ch, x)) return x;
  return 20;
}
function span(b, ch, w) {
  if (b === '24') { const f = freq(b, ch); return [f - 11, f + 11]; }
  const [a, z] = block(b, ch, w) || [ch, ch];
  return [freq(b, a) - 10, freq(b, z) + 10];
}
const overlap = (a, b) => a[0] < b[1] && b[0] < a[1];
const pathLoss = (b, d, n) => BAND[b].pl1 + 10 * n * Math.log10(Math.max(d, 1));
const levelDbm = (b, lv) => BAND[b].max - 3 * (lv - 1);
function dbmLevel(b, dbm) { for (let lv = 1; lv <= 8; lv++) if (levelDbm(b, lv) <= dbm + 0.01) return lv; return 8; }
function mcsFor(snr) { let m = -1; SNR_MCS.forEach((s, i) => { if (snr >= s) m = i; }); return m; }
function phyRate(c, w, snr) {
  const m = mcsFor(snr); if (m < 0) return { mcs: -1, rate: 6 };
  const width = Math.min(w, c.maxW || 80), nss = snr >= 20 ? (c.nss || 1) : 1;
  return { mcs: m, rate: r1(HE[width][m] * nss), nss, width };
}
Object.assign(W, { BAND, C5, C6, G5, RATES, SNR_RATE, HE, SNR_MCS, isDfs, isWeather, isPsc, freq, block, fitWidth, span, overlap, pathLoss, levelDbm, dbmLevel, mcsFor, phyRate });

// ------------------------------------------------------------------ lieux et sous-réseaux
const FLOORS = {
  siege: { name: 'Siège · 2e étage', w: 60, h: 26, n: 3.3,
    rooms: [[0, 0, 22, 14, 'Open space Ventes'], [22, 0, 16, 14, 'Direction'], [38, 0, 22, 14, 'DSI'], [0, 14, 22, 12, 'Accueil'], [22, 14, 22, 12, 'Salles de réunion'], [44, 14, 16, 12, 'Local technique']] },
  stade: { name: 'Stade Aurora · coursive nord, niveau 1', w: 76, h: 30, n: 3.0,
    rooms: [[0, 0, 16, 15, 'Porte A'], [16, 0, 28, 15, 'Coursive · buvette nord'], [44, 0, 16, 15, 'Porte B'], [60, 0, 16, 15, 'Loges'], [0, 15, 32, 15, 'Vomitoire N2'], [32, 15, 26, 15, 'Vomitoire N5'], [58, 15, 18, 15, 'Tribune presse']] },
  boutique: { name: 'Boutique Aurora · centre-ville', w: 30, h: 20, n: 3.0,
    rooms: [[0, 0, 20, 20, 'Surface de vente'], [20, 0, 10, 10, 'Réserve'], [20, 10, 10, 10, 'Caisses']] },
};
const SUBNETS = { 20: '10.20.0.0/24', 25: '10.25.0.0/22', 30: '10.30.0.0/22', 60: '10.60.0.0/24', 100: '10.100.0.0/24', 120: '10.120.0.0/24', 199: '10.199.0.0/21' };
W.FLOORS = FLOORS; W.SUBNETS = SUBNETS;

// ------------------------------------------------------------------ fabriques
function radio(b, ch, w, lv) { return { band: b, admin: true, chMode: 'auto', ch, width: w, pwrMode: 'auto', level: lv || 4, dca: ch }; }
function mkAp(name, model, mac, ip, floor, x, y, loc, bands, tags) {
  const rad = {};
  bands.forEach(b => { rad[b] = radio(b, BAND[b].dca[0], 20); });
  return { name, model, eth: mac, rmac: mac.replace(/^(\w{4}\.\w{2})\w{2}/, (m, a) => a + 'd2'), ip, floor, x, y, loc, joined: true,
    ptag: tags[0], stag: tags[1], rtag: tags[2], src: 'Static', radios: rad, crowd: 0, uptime: 0 };
}
function mkWlan(name, id, ssid) {
  return { name, id, ssid, enabled: false, radio: { 24: true, 5: true, 6: true },
    sec: { wpa: true, wpa2: true, wpa3: false, akm: { dot1x: true }, pmf: 'disabled', psk: '', ft: false, ftds: false, authList: '', webauth: false, pmap: '', waList: '' },
    k: false, kDual: false, bss: true, peer: '', hidden: false };
}
function mkPolicy(name, vlan) {
  return { name, desc: '', vlan: String(vlan), central: true, centralDhcp: true, aaaOverride: false, nac: false, session: 1800, idle: 300, enabled: false };
}
function mkRf(name, b) {
  const rates = {};
  RATES[b].forEach(r => { rates[r] = b === '24' ? (['1', '2', '5.5', '11'].includes(r) ? 'mandatory' : 'supported') : (['6', '12', '24'].includes(r) ? 'mandatory' : 'supported'); });
  return { name, band: b, desc: '', enabled: false, channels: BAND[b].dca.slice(), width: b === '24' ? 20 : 20, txMin: -10, txMax: 30, rates, builtin: false };
}
function mkClient(id, name, o) {
  return Object.assign({ id, name, mac: '', os: 'Android 14', kind: 'Smartphone', floor: 'siege', x: 0, y: 0, on: true,
    bands: ['24', '5'], maxW: 80, nss: 2, wifi: 6, wpa3: true, pmf: true, ft: true, k: true, v: true, roam: -75, tx: 15,
    profile: null, user: '', cert: true, consented: false,
    ap: null, band: null, wlan: null, state: 'Probing', why: '', ip: '', vlan: 0, akm: '', rssi: 0, snr: 0, rate: 0, mcs: -1,
    since: 0, roams: [], force: null, server: '' }, o);
}
const MACS = ['0a1b.2c3d', '0c7a.15e2', '3e91.a0b4', '7a22.4c10', 'ae5f.33c1', 'd6e8.9b02'];

// ------------------------------------------------------------------ état de référence (réseau cible)
function reference() {
  const T = (p, s, r) => [p, s, r];
  const aps = [
    mkAp('AP-SIE-01', 'C9136I-E', 'a4b4.39c1.0a10', '10.25.0.11', 'siege', 10, 7, 'Siège · open space Ventes', ['24', '5', '6'], T('PT-SIEGE', 'ST-SIEGE', 'default-rf-tag')),
    mkAp('AP-SIE-02', 'C9136I-E', 'a4b4.39c1.0b20', '10.25.0.12', 'siege', 30, 7, 'Siège · direction', ['24', '5', '6'], T('PT-SIEGE', 'ST-SIEGE', 'default-rf-tag')),
    mkAp('AP-SIE-03', 'C9136I-E', 'a4b4.39c1.0c30', '10.25.0.13', 'siege', 50, 7, 'Siège · DSI', ['24', '5', '6'], T('PT-SIEGE', 'ST-SIEGE', 'default-rf-tag')),
    mkAp('AP-SIE-04', 'C9136I-E', 'a4b4.39c1.0d40', '10.25.0.14', 'siege', 30, 20, 'Siège · salles de réunion', ['24', '5', '6'], T('PT-SIEGE', 'ST-SIEGE', 'default-rf-tag')),
    mkAp('AP-STA-01', 'CW9176I', '6c8d.77a0.1a00', '10.25.1.21', 'stade', 8, 8, 'Stade · porte A, contrôle d\'accès', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-STA-02', 'CW9176I', '6c8d.77a0.1b00', '10.25.1.22', 'stade', 30, 8, 'Stade · buvette nord', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-STA-03', 'CW9176I', '6c8d.77a0.1c00', '10.25.1.23', 'stade', 52, 8, 'Stade · porte B, tribune nord', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-STA-04', 'CW9176I', '6c8d.77a0.1d00', '10.25.1.24', 'stade', 70, 10, 'Stade · loges partenaires', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-STA-05', 'CW9176I', '6c8d.77a0.1e00', '10.25.1.25', 'stade', 19, 22, 'Stade · vomitoire N2', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-STA-06', 'CW9176I', '6c8d.77a0.1f00', '10.25.1.26', 'stade', 44, 22, 'Stade · vomitoire N5', ['24', '5', '6'], T('PT-STADE', 'ST-STADE', 'RT-STADE')),
    mkAp('AP-BTQ-01', 'C9120AXI-E', '00a7.42b1.5c60', '10.100.0.21', 'boutique', 15, 10, 'Boutique · centre-ville', ['24', '5'], T('PT-BOUTIQUE', 'ST-BOUTIQUE', 'default-rf-tag')),
  ];
  aps.forEach((a, i) => { a.uptime = 86400 * 6 + 3600 * (i + 2) + 97 * i; if (a.floor === 'stade') a.crowd = 120; });
  ['AP-STA-02', 'AP-STA-04', 'AP-STA-06'].forEach(n => { aps.find(a => a.name === n).radios['24'].admin = false; });

  const wlans = {};
  const wi = wlans['Aurora-Interne'] = mkWlan('Aurora-Interne', 1, 'Aurora-Interne');
  Object.assign(wi.sec, { wpa2: false, wpa3: true, akm: { 'dot1x-sha256': true, 'ft-dot1x': true }, pmf: 'mandatory', ft: true, authList: 'AUTH-DOT1X' });
  Object.assign(wi, { enabled: true, k: true, bss: true });
  const wp = wlans['Aurora-Public'] = mkWlan('Aurora-Public', 2, 'Aurora-Public');
  Object.assign(wp.sec, { wpa: false, wpa2: false, wpa3: false, akm: {}, pmf: 'disabled', webauth: true, pmap: 'PM-INVITES' });
  Object.assign(wp, { enabled: true, peer: 'drop', radio: { 24: true, 5: true, 6: false } });
  const wb = wlans['Aurora-Billet'] = mkWlan('Aurora-Billet', 3, 'Aurora-Billet');
  Object.assign(wb.sec, { wpa2: false, wpa3: true, akm: { sae: true }, pmf: 'mandatory', psk: 'Guichet-Aurora-2026' });
  Object.assign(wb, { enabled: true, radio: { 24: false, 5: true, 6: true } });
  const wc = wlans['Aurora-Caisse'] = mkWlan('Aurora-Caisse', 4, 'Aurora-Caisse');
  Object.assign(wc.sec, { wpa2: true, wpa3: true, akm: { psk: true, sae: true }, pmf: 'optional', psk: 'Caisse-Btq-7731' });
  Object.assign(wc, { enabled: true, radio: { 24: false, 5: true, 6: false } });

  const pol = {};
  const pd = pol['default-policy-profile'] = mkPolicy('default-policy-profile', 1); pd.enabled = true; pd.desc = 'default policy profile';
  const pi = pol['PP-INTERNE'] = mkPolicy('PP-INTERNE', 30); Object.assign(pi, { desc: 'Personnel Aurora - 802.1X', aaaOverride: true, nac: true, session: 28800, enabled: true });
  const pp = pol['PP-PUBLIC'] = mkPolicy('PP-PUBLIC', 199); Object.assign(pp, { desc: 'Invites stade', session: 14400, idle: 300, enabled: true });
  const pb = pol['PP-BILLET'] = mkPolicy('PP-BILLET', 120); Object.assign(pb, { desc: 'Scanners billetterie', session: 43200, enabled: true });
  const pc = pol['PP-CAISSE'] = mkPolicy('PP-CAISSE', 'VLAN0060'); Object.assign(pc, { desc: 'TPE boutique - commutation locale', central: false, centralDhcp: false, session: 86400, enabled: true });

  const L = {
    v: 0, time: 0, serial: 0, ev: [], seen: {}, ui: { route: 'dashboard', floor: 'stade', band: '5', sel: '', layer: 'coverage' }, R: {},
    labId: '', match: true, saved: '', obs: {},
    wlc: {
      hostname: 'wlc01', model: 'C9800-40-K9', version: '17.15.3', mgmt: '10.20.0.12', country: 'FR',
      vlans: { 1: 'default', 20: 'MGMT', 25: 'AP', 30: 'PERSONNEL', 120: 'BILLETTERIE', 199: 'INVITES' },
      trunk: { 'Port-channel1': { desc: 'Uplink vers sw-coeur01', native: 20, allowed: [20, 25, 30, 120, 199] } },
      aaa: {
        newModel: true,
        servers: { 'SRV-NPS01': { ip: '10.20.0.21', auth: 1812, acct: 1813, key: 'Radio-26' }, 'SRV-NPS02': { ip: '10.20.0.22', auth: 1812, acct: 1813, key: 'Radio-26' } },
        groups: { 'RG-NPS': ['SRV-NPS02', 'SRV-NPS01'] },
        authn: { 'AUTH-DOT1X': 'RG-NPS' }, authz: { 'AUTHZ-NET': 'RG-NPS' }, acct: { 'ACCT-ID': 'RG-NPS' },
        coa: { '10.20.0.21': 'Radio-26', '10.20.0.22': 'Radio-26' },
        stats: {},
      },
      wlans, policies: pol,
      ptags: {
        'default-policy-tag': [],
        'PT-SIEGE': [['Aurora-Interne', 'PP-INTERNE']],
        'PT-STADE': [['Aurora-Interne', 'PP-INTERNE'], ['Aurora-Public', 'PP-PUBLIC'], ['Aurora-Billet', 'PP-BILLET']],
        'PT-BOUTIQUE': [['Aurora-Caisse', 'PP-CAISSE']],
      },
      stags: {
        'default-site-tag': { ap: 'default-ap-profile', local: true, flex: 'default-flex-profile', desc: 'default site tag' },
        'ST-SIEGE': { ap: 'AP-PROF-AURORA', local: true, flex: 'default-flex-profile', desc: 'Siege' },
        'ST-STADE': { ap: 'AP-PROF-AURORA', local: true, flex: 'default-flex-profile', desc: 'Stade Aurora' },
        'ST-BOUTIQUE': { ap: 'AP-PROF-AURORA', local: false, flex: 'FP-BOUTIQUE', desc: 'Boutique centre-ville' },
      },
      rtags: {
        'default-rf-tag': { 24: '', 5: '', 6: '', desc: 'default RF tag' },
        'RT-STADE': { 24: 'RF-STADE-24', 5: 'RF-STADE-5', 6: '', desc: 'Stade - haute densite' },
      },
      rfp: {},
      apProfiles: { 'default-ap-profile': { ssh: false, ntp: '' }, 'AP-PROF-AURORA': { ssh: true, ntp: '10.20.0.5' } },
      flex: {
        'default-flex-profile': { native: 1, vlans: {}, desc: 'default flex profile' },
        'FP-BOUTIQUE': { native: 100, vlans: { VLAN0060: 60 }, desc: 'Boutique centre-ville' },
      },
      pmaps: { global: { type: 'webauth', vip: '192.0.2.1' }, 'PM-INVITES': { type: 'consent', vip: '' } },
      global: { 24: { channels: [1, 6, 11], width: 20 }, 5: { channels: C5.filter(c => !isWeather(c)), width: 20 }, 6: { channels: BAND[6].dca.slice(), width: 20 } },
    },
    nps: {
      'SRV-NPS01': { ip: '10.20.0.21', up: true, keys: { '10.20.0.12': 'Radio-26' }, cert: 'srv-nps01.aurora.local', days: 212 },
      'SRV-NPS02': { ip: '10.20.0.22', up: true, keys: { '10.20.0.12': 'Radio-26' }, cert: 'srv-nps02.aurora.local', days: 331 },
    },
    sw: {
      'sw-btq01': { ports: { 'Gi1/0/1': { desc: 'Uplink SD-WAN', mode: 'trunk', native: 1, allowed: 'all' }, 'Gi1/0/8': { desc: 'AP-BTQ-01', mode: 'trunk', native: 100, allowed: [60, 100] } },
        vlans: { 1: 'default', 60: 'PAIEMENT', 100: 'BTQ-MGMT' }, saved: '' },
    },
    aps: Object.fromEntries(aps.map(a => [a.name, a])),
    clients: {},
    hosts: {},
  };
  const rfp = L.wlc.rfp;
  ['24', '5', '6'].forEach(b => {
    const t = rfp['Typical_Client_Density_rf_' + b + 'gh'] = mkRf('Typical_Client_Density_rf_' + b + 'gh', b); t.enabled = true; t.builtin = true;
    const h = rfp['High_Client_Density_rf_' + b + 'gh'] = mkRf('High_Client_Density_rf_' + b + 'gh', b); h.enabled = true; h.builtin = true; h.txMin = 7;
  });
  const s5 = rfp['RF-STADE-5'] = mkRf('RF-STADE-5', '5');
  Object.assign(s5, { desc: 'Stade 5 GHz haute densite', enabled: true, channels: C5.filter(c => !isWeather(c)), width: 20, txMax: 17 });
  Object.assign(s5.rates, { 6: 'disable', 9: 'disable', 12: 'mandatory', 24: 'mandatory' });
  const s24 = rfp['RF-STADE-24'] = mkRf('RF-STADE-24', '24');
  Object.assign(s24, { desc: 'Stade 2.4 GHz - 802.11b off', enabled: true, txMax: 11 });
  Object.assign(s24.rates, { 1: 'disable', 2: 'disable', 5.5: 'disable', 11: 'disable', 6: 'disable', 9: 'disable', 12: 'mandatory', 24: 'mandatory' });

  // ---- clients nommés (adresses MAC fictives, administrées localement)
  const cl = [];
  const add = (name, o) => { const i = cl.length + 1; const c = mkClient(i, name, o); c.mac = c.mac || (MACS[i % MACS.length] + '.' + (0x1000 + i * 37).toString(16).slice(-4)); cl.push(c); return c; };
  add('lt-ql01', { os: 'Ubuntu 24.04', kind: 'Portable', user: 'quentin@aurora-sport.fr', floor: 'siege', x: 48, y: 10, bands: ['24', '5', '6'], maxW: 160, nss: 2, roam: -70, mac: 'a2c4.1f3e.77d1',
    profile: { ssid: 'Aurora-Interne', sec: 'eap' } });
  add('PC-LEA', { os: 'Windows 11 24H2', kind: 'Portable', user: 'lea@aurora-sport.fr', floor: 'siege', x: 12, y: 10, bands: ['24', '5', '6'], maxW: 160, roam: -72, mac: '5e10.88a2.3b04',
    profile: { ssid: 'Aurora-Interne', sec: 'eap' } });
  add('LT-THOMAS', { os: 'Windows 11 24H2', kind: 'Portable', user: 'thomas@aurora-sport.fr', floor: 'siege', x: 15, y: 5, maxW: 80, roam: -72, profile: { ssid: 'Aurora-Interne', sec: 'eap' } });
  add('IPH-HUGO', { os: 'iOS 18', kind: 'Smartphone', user: 'hugo@aurora-sport.fr', floor: 'siege', x: 27, y: 19, bands: ['24', '5', '6'], roam: -70, profile: { ssid: 'Aurora-Interne', sec: 'eap' } });
  add('SCAN-01', { os: 'Android 14 (TC58)', kind: 'Scanner', floor: 'stade', x: 9, y: 11, bands: ['5', '6'], nss: 2, roam: -80, profile: { ssid: 'Aurora-Billet', sec: 'sae', psk: 'Guichet-Aurora-2026' } });
  add('SCAN-02', { os: 'Android 14 (TC58)', kind: 'Scanner', floor: 'stade', x: 51, y: 12, bands: ['5', '6'], nss: 2, roam: -80, profile: { ssid: 'Aurora-Billet', sec: 'sae', psk: 'Guichet-Aurora-2026' } });
  add('SCAN-03', { os: 'Android 14 (TC58)', kind: 'Scanner', floor: 'stade', x: 31, y: 11, bands: ['5', '6'], nss: 2, roam: -80, profile: { ssid: 'Aurora-Billet', sec: 'sae', psk: 'Guichet-Aurora-2026' } });
  add('TAB-SEC-04', { os: 'Android 13', kind: 'Tablette', user: 'steward04@aurora-sport.fr', floor: 'stade', x: 49, y: 13, bands: ['5'], nss: 1, roam: -82, tx: 14, profile: { ssid: 'Aurora-Interne', sec: 'eap' } });
  for (let i = 1; i <= 6; i++) {
    const a = aps[3 + i];
    add('GST-' + String(i).padStart(2, '0'), { os: i % 2 ? 'iOS 18' : 'Android 15', kind: 'Invité', floor: 'stade', x: a.x + (i % 3) * 2 - 2, y: a.y + 3, bands: ['24', '5'], nss: 2, roam: -75, profile: { ssid: 'Aurora-Public', sec: 'open' }, consented: i % 3 === 0 });
  }
  add('TPE-01', { os: 'Telium TETRA', kind: 'TPE', floor: 'boutique', x: 24, y: 14, bands: ['24', '5'], nss: 1, wpa3: false, pmf: false, ft: false, k: false, v: false, roam: -78, maxW: 20, profile: { ssid: 'Aurora-Caisse', sec: 'psk', psk: 'Caisse-Btq-7731' } });
  add('TPE-02', { os: 'Telium TETRA', kind: 'TPE', floor: 'boutique', x: 26, y: 16, bands: ['24', '5'], nss: 1, wpa3: false, pmf: false, ft: false, k: false, v: false, roam: -78, maxW: 20, profile: { ssid: 'Aurora-Caisse', sec: 'psk', psk: 'Caisse-Btq-7731' } });
  add('TAB-BTQ', { os: 'iPadOS 18', kind: 'Tablette', floor: 'boutique', x: 8, y: 6, bands: ['24', '5', '6'], roam: -72, profile: { ssid: 'Aurora-Caisse', sec: 'sae', psk: 'Caisse-Btq-7731' } });
  L.clients = Object.fromEntries(cl.map(c => [c.name, c]));

  // ---- postes avec terminal : profils réseau locaux
  L.hosts = {
    'lt-ql01': { client: 'lt-ql01', ifname: 'wlp0s20f3', user: 'quentin', conns: {
      'Aurora-Interne': { name: 'Aurora-Interne', uuid: '6f1d2c8a-41e0-4c55-9d3e-7a2b51c0e114', ssid: 'Aurora-Interne', mgmt: 'wpa-eap', eap: 'tls', identity: 'quentin@aurora-sport.fr', ca: '/etc/ssl/certs/aurora-root-ca.pem', domain: 'aurora.local', pmf: 'default', auto: true },
    }, active: 'Aurora-Interne', curl: [] },
    'PC-LEA': { client: 'PC-LEA', profiles: ['Aurora-Interne'], auto: true },
  };
  return L;
}

// ------------------------------------------------------------------ accès dérivés
const aps = L => Object.values(L.aps).filter(a => a.joined).sort((a, b) => a.name.localeCompare(b.name));
const tagP = (L, a) => L.wlc.ptags[a.ptag] ? a.ptag : 'default-policy-tag';
const tagS = (L, a) => L.wlc.stags[a.stag] ? a.stag : 'default-site-tag';
const tagR = (L, a) => L.wlc.rtags[a.rtag] ? a.rtag : 'default-rf-tag';
function rfProfile(L, a, b) {
  const t = L.wlc.rtags[tagR(L, a)]; const n = t && t[b]; const p = n && L.wlc.rfp[n];
  return p && p.enabled && p.band === b ? p : null;
}
function bandCfg(L, a, b) {
  const p = rfProfile(L, a, b), g = L.wlc.global[b];
  return { channels: (p ? p.channels : g.channels).filter(c => BAND[b].chans.includes(c)), width: p ? p.width : g.width,
    txMin: p ? p.txMin : -10, txMax: p ? p.txMax : 30, rates: p ? p.rates : defaultRates(b), profile: p ? p.name : '' };
}
const DEF_RATES = {};
function defaultRates(b) {
  if (!DEF_RATES[b]) { const r = mkRf('x', b).rates; DEF_RATES[b] = r; }
  return DEF_RATES[b];
}
function minRate(rates, b) {
  const m = RATES[b].filter(r => rates[r] === 'mandatory').map(Number);
  const s = RATES[b].filter(r => rates[r] !== 'disable').map(Number);
  return { basic: m.length ? Math.min(...m) : (s.length ? Math.min(...s) : 6), lowest: s.length ? Math.min(...s) : 6 };
}
function isFlex(L, a) { const s = L.wlc.stags[tagS(L, a)]; return !!s && !s.local; }
function apMode(L, a) { return isFlex(L, a) ? 'Flex' : 'Local'; }
// Entrées WLAN -> profil du tag de stratégie d'un AP (le default-policy-tag mappe implicitement les WLAN 1 à 16)
function tagEntries(L, a) {
  const n = tagP(L, a);
  if (n === 'default-policy-tag' && !L.wlc.ptags[n].length)
    return Object.values(L.wlc.wlans).filter(w => w.id <= 16).map(w => [w.name, 'default-policy-profile']);
  return L.wlc.ptags[n];
}
function wpa3Only(w) { return w.sec.wpa && w.sec.wpa3 && !w.sec.wpa2; }
function sixOk(w) {
  const s = w.sec;
  if (!s.wpa) return false;
  if (s.akm.owe) return s.pmf === 'mandatory';
  return wpa3Only(w) && s.pmf === 'mandatory' && !s.akm.psk && !s.akm.dot1x && !s.akm['ft-psk'];
}
function bcast(L, a, b) {
  const out = [];
  for (const [wn, pn] of tagEntries(L, a)) {
    const w = L.wlc.wlans[wn], p = L.wlc.policies[pn];
    if (!w || !p || !w.enabled || !p.enabled || !w.radio[b]) continue;
    if (b === '6' && !sixOk(w)) continue;
    out.push({ wlan: wn, policy: pn });
  }
  return out;
}
Object.assign(W, { mkWlan, mkPolicy, mkRf, aps, tagP, tagS, tagR, rfProfile, bandCfg, minRate, isFlex, apMode, tagEntries, bcast, wpa3Only, sixOk, reference });

// ------------------------------------------------------------------ RRM : DCA et TPC
function rssiAt(L, a, b, dbm, x, y) {
  const f = FLOORS[a.floor];
  return dbm - pathLoss(b, Math.hypot(a.x - x, a.y - y), f.n);
}
function activeRadios(L, b) {
  return aps(L).filter(a => a.radios[b] && a.radios[b].admin);
}
function tpc(L, a, b) {
  const r = a.radios[b], cfg = bandCfg(L, a, b);
  if (r.pwrMode !== 'auto') return { level: r.level, dbm: levelDbm(b, r.level) };
  const others = activeRadios(L, b).filter(o => o !== a && o.floor === a.floor);
  let target = BAND[b].max;
  if (others.length) {
    const d = Math.min(...others.map(o => Math.hypot(o.x - a.x, o.y - a.y)));
    target = -70 + pathLoss(b, d, FLOORS[a.floor].n);
  }
  target = Math.min(target, cfg.txMax, BAND[b].max); target = Math.max(target, cfg.txMin);
  const lv = dbmLevel(b, target);
  return { level: lv, dbm: levelDbm(b, lv) };
}
function effWidth(L, a, b) {
  const r = a.radios[b];
  const w = r.chMode === 'auto' ? bandCfg(L, a, b).width : r.width;
  return fitWidth(b, r.chMode === 'auto' ? r.dca : r.ch, w === 'best' ? 40 : w);
}
const effCh = (a, b) => a.radios[b].chMode === 'auto' ? a.radios[b].dca : a.radios[b].ch;
function dcaOne(L, a, b) {
  const r = a.radios[b], cfg = bandCfg(L, a, b);
  const wanted = cfg.width === 'best' ? 40 : cfg.width;
  const me = tpc(L, a, b).dbm;
  let best = null;
  const seen = new Set();
  for (const ch of cfg.channels) {
    const w = fitWidth(b, ch, wanted), blk = block(b, ch, w) || [ch, ch], key = blk.join('-');
    if (seen.has(key)) continue; seen.add(key);
    const prim = b === '24' ? ch : blk[0], sp = span(b, prim, w);
    let cost = 0;
    for (const o of activeRadios(L, b)) {
      if (o === a || o.floor !== a.floor || parked(o, b)) continue;
      const ow = effWidth(L, o, b), oc = effCh(o, b);
      if (!overlap(sp, span(b, oc, ow))) continue;
      const rs = Math.max(rssiAt(L, o, b, tpc(L, o, b).dbm, a.x, a.y), rssiAt(L, a, b, me, o.x, o.y));
      if (rs > -90) cost += Math.pow(10, rs / 10);
    }
    if (b === '5' && isDfs(prim)) cost += 1e-12;
    if (!best || cost < best.cost - 1e-15) best = { ch: prim, cost };
  }
  if (best) r.dca = best.ch;
}
function dca(L, b) {
  const list = activeRadios(L, b).filter(a => a.radios[b].chMode === 'auto');
  list.forEach(a => { a.radios[b].dca = -1; });
  for (const a of list) dcaOne(L, a, b);
  return list.length;
}
// les radios « parquées » (dca = -1) pendant un recalcul n'interfèrent avec personne
const parked = (a, b) => a.radios[b].chMode === 'auto' && a.radios[b].dca === -1;
W.dca = dca; W.dcaOne = dcaOne; W.tpc = tpc;

// ------------------------------------------------------------------ vue RF dérivée (voisins, CCI, utilisation)
const CACHE = new WeakMap();
function rf(L) {
  const hit = CACHE.get(L);
  if (hit && hit.v === L.v) return hit.data;
  const R = {};
  for (const b of ['24', '5', '6']) for (const a of activeRadios(L, b)) {
    if (parked(a, b)) continue;
    const ch = effCh(a, b), w = effWidth(L, a, b), p = tpc(L, a, b), cfg = bandCfg(L, a, b);
    R[a.name + '|' + b] = { ap: a.name, a, band: b, ch, width: w, dbm: p.dbm, level: p.level, auto: a.radios[b].chMode === 'auto', pauto: a.radios[b].pwrMode === 'auto',
      span: span(b, ch, w), ss: bcast(L, a, b), rates: cfg.rates, min: minRate(cfg.rates, b), profile: cfg.profile, nb: [], cci: [], clients: [], util: 0 };
  }
  const list = Object.values(R);
  for (const x of list) for (const y of list) {
    if (x === y || x.band !== y.band || x.a.floor !== y.a.floor) continue;
    const rs = r1(rssiAt(L, y.a, y.band, y.dbm, x.a.x, x.a.y));
    if (rs < -90) continue;
    x.nb.push({ ap: y.ap, rssi: rs, ch: y.ch, ip: y.a.ip, mac: y.a.rmac });
    if (rs >= -82 && overlap(x.span, y.span)) x.cci.push({ ap: y.ap, rssi: rs, ch: y.ch });
  }
  for (const c of Object.values(L.clients)) if (c.ap && R[c.ap + '|' + c.band]) R[c.ap + '|' + c.band].clients.push(c.name);
  // utilisation : beacons (débit de base) + trafic des clients + foule un soir de match, partagés dans le domaine co-canal
  const own = x => {
    const beacon = x.ss.length * ((2800 / (x.min.basic * 1e6) + 0.000192) * 9.77 * 100);
    const crowd = (L.match && x.band === '5' ? x.a.crowd : 0) * 0.24;
    const named = x.clients.reduce((s, n) => s + 0.6 + (L.clients[n].kind === 'Scanner' ? 0.4 : 0), 0);
    return beacon + crowd + named;
  };
  for (const x of list) {
    let u = own(x);
    for (const c of x.cci) u += own(R[c.ap + '|' + x.band]) * (c.rssi >= -72 ? 1 : 0.7);
    if (x.band === '24' && x.a.name === 'AP-STA-02' && L.match) u += 14;
    x.util = Math.min(100, Math.round(u));
    x.rx = Math.round(x.util * 0.28); x.tx = Math.round(x.util * 0.42);
  }
  CACHE.set(L, { v: L.v, data: R });
  return R;
}
W.rf = rf;
W.radiosOf = (L, b) => Object.values(rf(L)).filter(x => x.band === b).sort((x, y) => x.ap.localeCompare(y.ap));
W.cciPairs = (L, b, floor) => {
  const out = [];
  for (const x of W.radiosOf(L, b)) if (!floor || x.a.floor === floor) for (const c of x.cci) if (x.ap < c.ap) out.push([x.ap, c.ap, c.rssi, x.ch]);
  return out;
};

// ------------------------------------------------------------------ chemin d'authentification
function akmFor(w, c) {
  const s = w.sec, p = c.profile; if (!p) return null;
  if (s.pmf === 'mandatory' && !c.pmf) return null;
  if (p.sec === 'open') return !s.wpa ? 'Open' : null;
  if (!s.wpa) return null;
  if (p.sec === 'owe') return s.akm.owe ? 'OWE' : null;
  if (p.sec === 'eap') {
    if (s.ft && s.akm['ft-dot1x'] && c.ft) return 'FT-802.1X';
    if (s.akm['dot1x-sha256'] && c.wpa3) return '802.1X-SHA256';
    if (s.akm.dot1x && s.wpa2) return '802.1X';
    return null;
  }
  if (p.sec === 'sae') {
    if (p.psk !== s.psk) return 'BADKEY';
    if (s.ft && s.akm['ft-sae'] && c.ft) return 'FT-SAE';
    if (s.akm.sae && c.wpa3 && s.pmf !== 'disabled') return 'SAE';
    return null;
  }
  if (p.sec === 'psk') {
    if (!s.wpa2) return null;
    if (p.psk !== s.psk) return 'BADKEY';
    if (s.ft && s.akm['ft-psk'] && c.ft) return 'FT-PSK';
    return s.akm.psk ? 'PSK' : null;
  }
  return null;
}
function radiusPath(L, listName) {
  const A = L.wlc.aaa;
  if (!A.newModel) return { ok: false, reason: 'AAA désactivé (no aaa new-model)', tried: [] };
  const g = A.authn[listName];
  if (!listName || !g) return { ok: false, reason: 'Liste de méthodes ' + (listName || '(aucune)') + ' introuvable', tried: [] };
  const members = g === 'radius' ? Object.keys(A.servers) : (A.groups[g] || []);
  const tried = [];
  for (const sn of members) {
    const s = A.servers[sn]; if (!s) continue;
    const ext = Object.values(L.nps).find(n => n.ip === s.ip);
    if (!ext || !ext.up || s.auth !== 1812) { tried.push({ server: sn, ip: s.ip, res: 'timeout' }); continue; }
    if (ext.keys[L.wlc.mgmt] !== s.key) { tried.push({ server: sn, ip: s.ip, res: 'timeout', bad: true }); continue; }
    tried.push({ server: sn, ip: s.ip, res: 'answer', ext });
    return { ok: true, server: sn, ext, tried };
  }
  return { ok: false, reason: members.length ? 'Aucun serveur RADIUS ne répond' : 'Groupe ' + g + ' vide', tried };
}
function authenticate(L, w, akm, c) {
  if (akm === 'BADKEY') return { ok: false, reason: 'Échec de la poignée de main (clé incorrecte)', code: 'key' };
  if (!/802\.1X/.test(akm)) return { ok: true };
  const p = radiusPath(L, w.sec.authList);
  if (!p.ok) return { ok: false, reason: p.reason, code: 'aaa' };
  if (p.ext.days < 0) return { ok: false, reason: 'EAP-TLS : certificat du serveur ' + p.ext.cert + ' expiré, refusé par le client', code: 'cert', server: p.server };
  if (!c.cert) return { ok: false, reason: 'Certificat client absent', code: 'ccert', server: p.server };
  return { ok: true, server: p.server };
}
W.akmFor = akmFor; W.radiusPath = radiusPath; W.authenticate = authenticate;

// ------------------------------------------------------------------ VLAN et adressage
function vlanId(L, v, flex) {
  if (/^\d+$/.test(String(v))) return +v;
  if (flex) return flex.vlans[v] || 0;
  const e = Object.entries(L.wlc.vlans).find(([, n]) => n === v);
  if (e) return +e[0];
  const m = /^VLAN0*(\d+)$/i.exec(v); return m ? +m[1] : 0;
}
function vlanPath(L, a, prof) {
  if (prof.central || !isFlex(L, a)) {
    const id = vlanId(L, prof.vlan);
    const t = L.wlc.trunk['Port-channel1'];
    const ok = !!L.wlc.vlans[id] && (t.allowed === 'all' || t.allowed.includes(id)) && !!SUBNETS[id];
    return { id, ok, why: !L.wlc.vlans[id] ? 'VLAN ' + id + ' absent du contrôleur' : !SUBNETS[id] ? 'Pas de DHCP dans le VLAN ' + id : !ok ? 'VLAN ' + id + ' non autorisé sur Port-channel1' : '' };
  }
  const fp = L.wlc.flex[L.wlc.stags[tagS(L, a)].flex] || L.wlc.flex['default-flex-profile'];
  let id = vlanId(L, prof.vlan, fp);
  if (!id) id = fp.native;
  const port = L.sw['sw-btq01'] && a.floor === 'boutique' ? L.sw['sw-btq01'].ports['Gi1/0/8'] : null;
  const onTrunk = !port || port.allowed === 'all' || port.allowed.includes(id) || port.native === id;
  const ok = onTrunk && !!SUBNETS[id] && !prof.centralDhcp;
  return { id, ok, local: true, why: !onTrunk ? 'VLAN ' + id + ' absent du trunk Gi1/0/8 de sw-btq01' : !SUBNETS[id] ? 'Pas de DHCP dans le VLAN ' + id : !ok ? 'DHCP central impossible en commutation locale' : '' };
}
function ipFor(c, vid) {
  const net = SUBNETS[vid]; if (!net) return '';
  const o = net.split('.'); const third = vid === 199 ? 2 + (c.id % 5) : vid === 30 ? 1 : 0;
  return o[0] + '.' + o[1] + '.' + third + '.' + (20 + c.id * 3);
}
W.vlanId = vlanId; W.vlanPath = vlanPath;

// ------------------------------------------------------------------ association, itinérance et états des clients
function event(L, type, data) {
  const e = Object.assign({ id: ++L.serial, t: L.time, type }, data);
  L.ev.push(e); if (L.ev.length > 600) L.ev.splice(0, 100);
  return e;
}
W.event = event;
function disconnect(c, why) {
  c.ap = null; c.band = null; c.wlan = null; c.state = 'Probing'; c.ip = ''; c.vlan = 0; c.akm = ''; c.rssi = 0; c.snr = 0; c.rate = 0; c.why = why || ''; c.server = '';
}
function settle(L) {
  L.v++;
  const R = rf(L);
  const list = Object.values(L.clients).sort((a, b) => a.id - b.id);
  for (const c of list) {
    const prev = c.ap ? { ap: c.ap, band: c.band, wlan: c.wlan, state: c.state } : null;
    if (!c.on || !c.profile) { if (prev) event(L, 'leave', { client: c.name }); disconnect(c, c.on ? 'Aucun profil' : 'Wi-Fi désactivé'); continue; }
    const w = Object.values(L.wlc.wlans).find(x => x.ssid === c.profile.ssid);
    const radios = Object.values(R).filter(r => r.a.floor === c.floor && c.bands.includes(r.band) && w && r.ss.some(s => s.wlan === w.name));
    if (!w || !radios.length) { disconnect(c, 'SSID ' + c.profile.ssid + ' non diffusé ici'); continue; }
    const akm = akmFor(w, c);
    if (!akm) { disconnect(c, 'Sécurité incompatible avec le profil du client'); event(L, 'assocfail', { client: c.name, wlan: w.name }); continue; }
    const cands = [];
    for (const r of radios) {
      const rs = r1(rssiAt(L, r.a, r.band, r.dbm, c.x, c.y)), snr = r1(rs - BAND[r.band].noise);
      if (rs < -82 || snr < SNR_RATE[r.min.basic]) continue;
      cands.push({ r, rssi: rs, snr, score: rs + (r.band === '6' ? 10 : r.band === '5' ? 8 : 0) });
    }
    if (!cands.length) { disconnect(c, 'Signal insuffisant pour le débit de base'); continue; }
    cands.sort((x, y) => y.score - x.score || x.r.ap.localeCompare(y.r.ap));
    let pick = cands[0];
    const cur = prev && prev.wlan === w.name ? cands.find(x => x.r.ap === prev.ap && x.r.band === prev.band) : null;
    if (c.force) { const f = cands.find(x => x.r.ap === c.force.ap && x.r.band === c.force.band); if (f) pick = f; c.force = null; }
    else if (cur && cur !== pick && cur.rssi >= c.roam) pick = cur;
    else if (cur && cur !== pick && pick.rssi < cur.rssi + 6) pick = cur;
    const moved = prev && prev.wlan === w.name && (prev.ap !== pick.r.ap || prev.band !== pick.r.band) && prev.state !== 'Probing';
    c.ap = pick.r.ap; c.band = pick.r.band; c.wlan = w.name; c.rssi = pick.rssi; c.snr = pick.snr; c.akm = akm; c.ch = pick.r.ch; c.width = pick.r.width;
    const ph = phyRate(c, pick.r.width, pick.snr); c.rate = ph.rate; c.mcs = ph.mcs; c.nssUsed = ph.nss || 1;
    c.uplink = r1(c.tx - pathLoss(pick.r.band, Math.hypot(pick.r.a.x - c.x, pick.r.a.y - c.y), FLOORS[c.floor].n));
    if (moved) {
      const type = /^FT-/.test(akm) ? '802.11r (FT)' : akm === 'SAE' ? 'SAE (PMK cache)' : /802\.1X/.test(akm) ? '802.1X complet' : 'Réassociation';
      const ms = /^FT-/.test(akm) ? 22 : akm === 'SAE' ? 64 : /802\.1X/.test(akm) ? 410 : 48;
      c.roams.unshift({ t: L.time, from: prev.ap, to: pick.r.ap, band: pick.r.band, type, ms, k: !!(w.k && c.k), v: !!(w.bss && c.v) });
      c.roams = c.roams.slice(0, 6);
      event(L, 'roam', { client: c.name, from: prev.ap, to: pick.r.ap, type, ms });
    }
    const au = authenticate(L, w, akm, c);
    c.server = au.server || '';
    if (!au.ok) { c.state = 'Authenticating'; c.why = au.reason; c.ip = ''; c.vlan = 0; if (!prev || prev.state !== 'Authenticating') event(L, 'authfail', { client: c.name, wlan: w.name, reason: au.reason, code: au.code }); continue; }
    const ent = tagEntries(L, pick.r.a).find(e => e[0] === w.name);
    const prof = L.wlc.policies[ent[1]];
    const vp = vlanPath(L, pick.r.a, prof);
    c.vlan = vp.id; c.policy = prof.name; c.local = !!vp.local;
    if (!vp.ok) { c.state = 'IP Learn'; c.why = vp.why; c.ip = ''; continue; }
    c.ip = ipFor(c, vp.id); c.why = '';
    const state = w.sec.webauth && !c.consented ? 'Webauth Pending' : 'Run';
    if (c.state !== state || !prev) { if (state === 'Run') event(L, 'run', { client: c.name, wlan: w.name, ap: c.ap }); c.since = L.time; }
    c.state = state;
  }
  CACHE.delete(L);
  return L;
}
W.settle = settle;

// ------------------------------------------------------------------ configuration (texte « show running-config »)
const RNAME = { 1: 'RATE_1M', 2: 'RATE_2M', 5.5: 'RATE_5_5M', 11: 'RATE_11M', 6: 'RATE_6M', 9: 'RATE_9M', 12: 'RATE_12M', 18: 'RATE_18M', 24: 'RATE_24M', 36: 'RATE_36M', 48: 'RATE_48M', 54: 'RATE_54M' };
W.RNAME = RNAME;
function configText(L) {
  const C = L.wlc, A = C.aaa, o = [];
  o.push('Building configuration...', '', 'Current configuration : 18734 bytes', '!', '! Last configuration change at 17:30:02 CET Wed Dec 16 2026 by adm-ql01', '!', 'version 17.15', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', 'platform punt-keepalive disable-kernel-core', '!', 'hostname ' + C.hostname, '!', 'vrf definition Mgmt-intf', '!');
  o.push(A.newModel ? 'aaa new-model' : 'no aaa new-model', '!', '!');
  for (const [g, m] of Object.entries(A.groups)) { o.push('aaa group server radius ' + g); m.forEach(s => o.push(' server name ' + s)); o.push(' ip radius source-interface Vlan20', '!'); }
  for (const [n, g] of Object.entries(A.authn)) o.push('aaa authentication dot1x ' + n + ' group ' + g);
  for (const [n, g] of Object.entries(A.authz)) o.push('aaa authorization network ' + n + ' group ' + g);
  for (const [n, g] of Object.entries(A.acct)) o.push('aaa accounting identity ' + n + ' start-stop group ' + g);
  o.push('!');
  if (Object.keys(A.coa).length) { o.push('aaa server radius dynamic-author'); for (const [ip, k] of Object.entries(A.coa)) o.push(' client ' + ip + ' server-key 7 ' + enc7(k)); o.push('!'); }
  o.push('aaa session-id common', '!');
  o.push('dot1x system-auth-control', '!');
  for (const [id, n] of Object.entries(C.vlans)) if (+id !== 1) o.push('vlan ' + id, ' name ' + n, '!');
  for (const [n, t] of Object.entries(C.trunk)) {
    o.push('interface ' + n, ' description ' + t.desc, ' switchport trunk native vlan ' + t.native, ' switchport trunk allowed vlan ' + (t.allowed === 'all' ? 'all' : vlist(t.allowed)), ' switchport mode trunk', '!');
  }
  o.push('interface TenGigabitEthernet0/1/0', ' switchport trunk native vlan 20', ' switchport mode trunk', ' channel-group 1 mode active', '!', 'interface TenGigabitEthernet0/1/1', ' switchport trunk native vlan 20', ' switchport mode trunk', ' channel-group 1 mode active', '!');
  o.push('interface Vlan20', ' ip address 10.20.0.12 255.255.255.0', '!', 'ip default-gateway 10.20.0.1', 'ip http server', 'ip http authentication local', 'ip http secure-server', '!');
  for (const [n, p] of Object.entries(C.pmaps)) {
    o.push('parameter-map type webauth ' + n, ' type ' + p.type);
    if (p.vip) o.push(' virtual-ip ipv4 ' + p.vip);
    o.push('!');
  }
  for (const [n, s] of Object.entries(A.servers)) o.push('radius server ' + n, ' address ipv4 ' + s.ip + ' auth-port ' + s.auth + ' acct-port ' + s.acct, ' key 7 ' + enc7(s.key), '!');
  o.push('wireless management interface Vlan20', '!');
  for (const [n, f] of Object.entries(C.flex)) {
    if (n === 'default-flex-profile') continue;
    o.push('wireless profile flex ' + n, ' description "' + f.desc + '"', ' native-vlan-id ' + f.native);
    for (const [vn, id] of Object.entries(f.vlans)) o.push(' vlan-name ' + vn, '  vlan-id ' + id);
    o.push('!');
  }
  for (const [n, p] of Object.entries(C.policies)) {
    if (n === 'default-policy-profile') { o.push('wireless profile policy default-policy-profile', ' autoqos mode voice', ' description "default policy profile"', p.enabled ? ' no shutdown' : ' shutdown', '!'); continue; }
    o.push('wireless profile policy ' + n);
    if (p.aaaOverride) o.push(' aaa-override');
    if (p.accounting) o.push(' accounting-list ' + p.accounting);
    if (!p.central) o.push(' no central switching');
    if (!p.centralDhcp) o.push(' no central dhcp');
    if (p.desc) o.push(' description "' + p.desc + '"');
    if (p.idle !== 300) o.push(' idle-timeout ' + p.idle);
    if (p.nac) o.push(' nac');
    if (p.session !== 1800) o.push(' session-timeout ' + p.session);
    o.push(' vlan ' + p.vlan, p.enabled ? ' no shutdown' : ' shutdown', '!');
  }
  for (const [n, t] of Object.entries(C.ptags)) { if (n === 'default-policy-tag') continue; o.push('wireless tag policy ' + n); t.forEach(([w, p]) => o.push(' wlan ' + w + ' policy ' + p)); o.push('!'); }
  for (const [n, t] of Object.entries(C.stags)) { if (n === 'default-site-tag') continue; o.push('wireless tag site ' + n, ' ap-profile ' + t.ap); if (!t.local) o.push(' flex-profile ' + t.flex, ' no local-site'); if (t.desc) o.push(' description "' + t.desc + '"'); o.push('!'); }
  for (const [n, t] of Object.entries(C.rtags)) { if (n === 'default-rf-tag') continue; o.push('wireless tag rf ' + n); if (t[24]) o.push(' 24ghz-rf-policy ' + t[24]); if (t[5]) o.push(' 5ghz-rf-policy ' + t[5]); if (t[6]) o.push(' 6ghz-rf-policy ' + t[6]); if (t.desc) o.push(' description "' + t.desc + '"'); o.push('!'); }
  for (const p of Object.values(C.rfp)) {
    if (p.builtin) continue;
    o.push('ap dot11 ' + BAND[p.band].cli + ' rf-profile ' + p.name);
    const def = BAND[p.band].dca;
    def.filter(c => !p.channels.includes(c)).forEach(c => o.push(' channel remove ' + c));
    p.channels.filter(c => !def.includes(c)).forEach(c => o.push(' channel add ' + c));
    if (p.band !== '24' && p.width !== 20) o.push(' channel chan-width ' + p.width);
    if (p.desc) o.push(' description "' + p.desc + '"');
    const dr = defaultRates(p.band);
    RATES[p.band].forEach(r => { if (p.rates[r] !== dr[r]) o.push(' rate ' + RNAME[r] + ' ' + p.rates[r]); });
    if (p.txMax !== 30) o.push(' tx-power max ' + p.txMax);
    if (p.txMin !== -10) o.push(' tx-power min ' + p.txMin);
    o.push(p.enabled ? ' no shutdown' : ' shutdown', '!');
  }
  for (const a of Object.values(L.aps).sort((x, y) => x.eth.localeCompare(y.eth))) {
    if (a.src !== 'Static') continue;
    o.push('ap ' + a.eth);
    if (a.ptag !== 'default-policy-tag') o.push(' policy-tag ' + a.ptag);
    if (a.rtag !== 'default-rf-tag') o.push(' rf-tag ' + a.rtag);
    if (a.stag !== 'default-site-tag') o.push(' site-tag ' + a.stag);
    o.push('!');
  }
  o.push('ap country FR', '!');
  for (const w of Object.values(C.wlans).sort((x, y) => x.id - y.id)) {
    const s = w.sec;
    o.push('wlan ' + w.name + ' ' + w.id + ' ' + w.ssid);
    if (w.k) o.push(' assisted-roaming neighbor-list');
    if (w.kDual) o.push(' assisted-roaming dual-list');
    if (!w.bss) o.push(' no bss-transition');
    if (w.hidden) o.push(' no broadcast-ssid');
    if (w.peer) o.push(' peer-blocking ' + w.peer);
    ['24', '5', '6'].forEach(b => { if (!w.radio[b]) o.push(' no radio policy dot11 ' + BAND[b].cli); });
    if (!s.wpa) o.push(' no security wpa', ' no security wpa wpa2', ' no security wpa akm dot1x');
    else {
      if (s.psk) o.push(' security wpa psk set-key ascii 8 ' + enc7(s.psk));
      if (!s.akm.dot1x) o.push(' no security wpa akm dot1x');
      for (const k of ['dot1x-sha256', 'psk', 'sae', 'owe', 'ft-dot1x', 'ft-sae', 'ft-psk']) if (s.akm[k]) o.push(' security wpa akm ' + k.replace('ft-', 'ft '));
      if (!s.wpa2) o.push(' no security wpa wpa2');
      if (s.wpa3) o.push(' security wpa wpa3');
    }
    if (s.ft) o.push(' security ft'); if (s.ftds) o.push(' security ft over-the-ds');
    if (s.pmf !== 'disabled') o.push(' security pmf ' + s.pmf);
    if (s.authList) o.push(' security dot1x authentication-list ' + s.authList);
    if (s.webauth) { o.push(' security web-auth'); if (s.pmap) o.push(' security web-auth parameter-map ' + s.pmap); if (s.waList) o.push(' security web-auth authentication-list ' + s.waList); }
    o.push(w.enabled ? ' no shutdown' : ' shutdown', '!');
  }
  o.push('line con 0', ' stopbits 1', 'line vty 0 15', ' transport input ssh', '!', 'end');
  return o.join('\n');
}
function enc7(s) { let h = '0' + (s.length % 9 + 1); for (let i = 0; i < s.length; i++) h += ((s.charCodeAt(i) ^ 'dsfd;kfoA,.iyewrkldJKD'.charCodeAt(i % 22)) & 0xff).toString(16).toUpperCase().padStart(2, '0'); return h; }
function vlist(a) {
  const s = [...a].sort((x, y) => x - y), out = [];
  for (let i = 0; i < s.length; i++) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++; out.push(j > i + 1 ? s[i] + '-' + s[j] : j === i + 1 ? s[i] + ',' + s[j] : String(s[i])); i = j; }
  return out.join(',');
}
W.configText = configText; W.vlist = vlist; W.enc7 = enc7;
const body = t => t.split('\n').filter(l => !/^(Building|Current configuration|! Last)/.test(l)).join('\n');
W.dirty = L => body(configText(L)) !== body(L.saved || '');
W.swText = (L, n) => JSON.stringify(L.sw[n].ports) + JSON.stringify(L.sw[n].vlans);
W.save = L => { L.saved = configText(L); event(L, 'save', { dev: 'wlc01' }); };

// ------------------------------------------------------------------ sorties « show » du contrôleur (IOS XE 17.15)
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const colon = m => m.replace(/\./g, '').replace(/(..)(?!$)/g, '$1:');
function bssid(a, b, id) {
  const h = a.rmac.replace(/\./g, ''); const last = (parseInt(h.slice(10), 16) + BAND[b].slot * 16 + (id - 1)) & 0xff;
  return colon(h.slice(0, 10) + last.toString(16).padStart(2, '0'));
}
const dotted = m => m.replace(/:/g, '').replace(/(....)(?!$)/g, '$1.');
function clock(L) {
  const d = new Date(Date.UTC(2026, 11, 16, 16, 30, 0) + L.time * 1000);
  const p2 = n => String(n).padStart(2, '0');
  return { hms: p2((d.getUTCHours() + 1) % 24) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds()), date: 'Wed Dec 16 2026', d };
}
const dur = s => { s = Math.max(0, Math.floor(s)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + ' days, ' : '') + h + ' hours, ' + m + ' minutes'; };
const findAp = (L, n) => L.aps[n] || Object.values(L.aps).find(a => a.name.toLowerCase() === String(n).toLowerCase());
const findClient = (L, m) => { const k = String(m).toLowerCase().replace(/[^0-9a-f]/g, ''); return Object.values(L.clients).find(c => c.mac.replace(/\./g, '') === k || c.name.toLowerCase() === String(m).toLowerCase()); };
const secStr = w => {
  const s = w.sec; if (!s.wpa) return s.webauth ? '[open],[Web Auth]' : '[open]';
  const v = [s.wpa2 && 'WPA2', s.wpa3 && 'WPA3'].filter(Boolean).map(x => '[' + x + ']').join('');
  const ak = { dot1x: '802.1x', 'dot1x-sha256': '802.1x-SHA256', psk: 'PSK', sae: 'SAE', owe: 'OWE', 'ft-dot1x': 'FT + 802.1x', 'ft-sae': 'FT + SAE', 'ft-psk': 'FT + PSK' };
  return v + Object.keys(s.akm).filter(k => s.akm[k]).map(k => '[' + ak[k] + ']').join('') + '[AES]' + (s.webauth ? ',[Web Auth]' : '');
};
W.bssid = bssid; W.colon = colon; W.dotted = dotted; W.clock = clock; W.findAp = findAp; W.findClient = findClient; W.secStr = secStr;

const S = W.show = {};
S.version = L => [
  'Cisco IOS XE Software, Version 17.15.3',
  'Cisco IOS Software [IOSXE], C9800 Software (C9800_IOSXE-K9), Version 17.15.3, RELEASE SOFTWARE (fc4)',
  'Technical Support: http://www.cisco.com/techsupport',
  'Copyright (c) 1986-2025 by Cisco Systems, Inc.', '',
  'ROM: 16.12(3r)', '',
  'wlc01 uptime is 6 weeks, 2 days, 4 hours, 11 minutes',
  'Uptime for this control processor is 6 weeks, 2 days, 4 hours, 13 minutes',
  'System returned to ROM by Reload Command',
  'System image file is "bootflash:packages.conf"', '',
  'cisco C9800-40-K9 (KATAR) processor (revision KATAR) with 3758891K/6147K bytes of memory.',
  'Processor board ID TTM2614012Y',
  '2 Virtual Ethernet interfaces', '4 Ten Gigabit Ethernet interfaces',
  '32768K bytes of non-volatile configuration memory.',
  '16106336K bytes of physical memory.', '',
  'Configuration register is 0x2102'].join('\n');
S.clock = L => '*' + clock(L).hms + '.412 CET ' + clock(L).date;
S.wirelessSummary = L => {
  const list = aps(L), rad = list.reduce((n, a) => n + Object.values(a.radios).length, 0);
  const cl = Object.values(L.clients).filter(c => c.ap).length;
  return ['Max APs supported         : 2000', 'Max clients supported     : 32000', '',
    'Number of APs             : ' + list.length, 'Number of radios          : ' + rad, 'Number of WLANs           : ' + Object.keys(L.wlc.wlans).length,
    'Number of Clients         : ' + cl, '', 'Wireless management interface : Vlan20 (10.20.0.12)', 'Country code              : FR (France)'].join('\n');
};
S.apSummary = L => {
  const list = aps(L);
  const o = ['Number of APs: ' + list.length, '', 'CC = Country Code', 'RD = Regulatory Domain', '',
    pad('AP Name', 33) + pad('Slots', 6) + pad('AP Model', 22) + pad('Ethernet MAC', 16) + pad('Radio MAC', 16) + pad('CC', 5) + pad('RD', 5) + pad('IP Address', 17) + pad('State', 13) + 'Location', '-'.repeat(160)];
  for (const a of list) o.push(pad(a.name, 33) + pad(Object.keys(a.radios).length, 6) + pad(a.model, 22) + pad(a.eth, 16) + pad(a.rmac, 16) + pad('FR', 5) + pad(a.model.endsWith('-E') ? '-E' : '-ROW', 5) + pad(a.ip, 17) + pad('Registered', 13) + a.loc);
  return o.join('\n');
};
S.apTagSummary = L => {
  const list = aps(L);
  const o = ['Number of APs: ' + list.length, '', pad('AP Name', 34) + pad('AP Mac', 17) + pad('Site Tag Name', 34) + pad('Policy Tag Name', 34) + pad('RF Tag Name', 34) + pad('Misconfigured', 17) + 'Tag Source', '-'.repeat(186)];
  for (const a of list) {
    const mis = !L.wlc.ptags[a.ptag] || !L.wlc.stags[a.stag] || !L.wlc.rtags[a.rtag] || tagEntries(L, a).some(([w, p]) => !L.wlc.wlans[w] || !L.wlc.policies[p]);
    o.push(pad(a.name, 34) + pad(a.eth, 17) + pad(a.stag, 34) + pad(a.ptag, 34) + pad(a.rtag, 34) + pad(mis ? 'Yes' : 'No', 17) + (a.ptag === 'default-policy-tag' && a.stag === 'default-site-tag' && a.rtag === 'default-rf-tag' ? 'Default' : a.src));
  }
  return o.join('\n');
};
S.apTagInfo = (L, n) => {
  const a = findAp(L, n); if (!a) return '% AP ' + n + ' not found';
  const o = ['AP Name : ' + a.name, 'AP Mac  : ' + a.eth, 'Tag Type                  Tag Name', '-----------------------------------', 'Policy Tag                ' + a.ptag, 'RF Tag                    ' + a.rtag, 'Site Tag                  ' + a.stag, '', 'Policy tag mapping', '------------------', pad('WLAN Profile Name', 33) + 'Policy Name', '-'.repeat(60)];
  tagEntries(L, a).forEach(([w, p]) => o.push(pad(w, 33) + p));
  const st = L.wlc.stags[tagS(L, a)];
  o.push('', 'Site tag mapping', '----------------', 'Flex Profile              : ' + (st.local ? 'default-flex-profile' : st.flex), 'AP Profile                : ' + st.ap, 'Local-site                : ' + (st.local ? 'Yes' : 'No'));
  const rt = L.wlc.rtags[tagR(L, a)];
  o.push('', 'RF tag mapping', '--------------', '5ghz RF Policy            : ' + (rt[5] || 'Global Config'), '2.4ghz RF Policy          : ' + (rt[24] || 'Global Config'), '6ghz RF Policy            : ' + (rt[6] || 'Global Config'));
  return o.join('\n');
};
S.apGeneral = (L, n) => {
  const a = findAp(L, n); if (!a) return '% AP ' + n + ' not found';
  const st = L.wlc.stags[tagS(L, a)];
  return ['Cisco AP Name                                   : ' + a.name, '=================================================', '',
    'Cisco AP Identifier                             : ' + a.rmac, 'Country Code                                    : FR', 'Regulatory Domain Allowed by Country            : 802.11bg:-E   802.11a:-E   802.11 6GHz:-E',
    'AP Country Code                                 : FR  - France', 'MAC Address                                     : ' + a.eth, 'IP Address Configuration                        : DHCP', 'IP Address                                      : ' + a.ip,
    'CAPWAP Path MTU                                 : 1485', 'Primary Cisco Controller Name                   : wlc01', 'Primary Cisco Controller IP Address             : 10.20.0.12',
    'AP Mode                                         : ' + (st.local ? 'Local' : 'FlexConnect'), 'AP VLAN tagging state                           : Disabled', 'AP Location                                     : ' + a.loc,
    'Site Tag Name                                   : ' + a.stag, 'RF Tag Name                                     : ' + a.rtag, 'Policy Tag Name                                 : ' + a.ptag,
    'AP join Profile                                 : ' + st.ap, 'Flex Profile                                    : ' + (st.local ? 'default-flex-profile' : st.flex),
    'Primary Controller Name                         : wlc01', 'AP Model                                        : ' + a.model, 'IOS Version                                     : 17.15.3.42',
    'AP Up Time                                      : ' + dur(a.uptime + L.time), 'AP CAPWAP Up Time                               : ' + dur(a.uptime + L.time - 37), 'Join Date and Time                              : 12/10/2026 13:04:52',
    'Ethernet Port Duplex                            : Auto', 'Ethernet Port Speed                             : Auto', 'Power Type                                      : PoE/Full Power (normal mode)'].join('\n');
};
S.dot11Summary = (L, b) => {
  const o = [pad('AP Name', 33) + pad('Mac Address', 16) + pad('Slot', 6) + pad('Admin State', 15) + pad('Oper State', 14) + pad('Width', 7) + pad('Txpwr', 18) + pad('Channel', 23) + 'Mode', '-'.repeat(150)];
  for (const a of aps(L)) {
    const r = a.radios[b]; if (!r) continue;
    const x = rf(L)[a.name + '|' + b];
    const mode = isFlex(L, a) ? 'Flex' : 'Local';
    if (!x) { o.push(pad(a.name, 33) + pad(a.rmac, 16) + pad(BAND[b].slot, 6) + pad('Disabled', 15) + pad('Down', 14) + pad(20, 7) + pad('*1/8 (' + BAND[b].max + ' dBm)', 18) + pad('(' + effCh(a, b) + ')', 23) + mode); continue; }
    const blk = block(b, x.ch, x.width) || [x.ch, x.ch];
    const chs = x.width > 20 ? '(' + blk[0] + ',' + blk[1] + ')' : '(' + x.ch + ')';
    o.push(pad(a.name, 33) + pad(a.rmac, 16) + pad(BAND[b].slot, 6) + pad('Enabled', 15) + pad('Up', 14) + pad(x.width, 7) + pad((x.pauto ? '*' : '') + x.level + '/8 (' + x.dbm + ' dBm)', 18) + pad(chs + (x.auto ? '*' : ''), 23) + mode);
  }
  return o.join('\n');
};
S.autoRf = (L, b, only) => {
  const list = W.radiosOf(L, b).filter(x => !only || x.ap.toLowerCase() === only.toLowerCase());
  if (only && !list.length) return findAp(L, only) ? '% Radio ' + BAND[b].cli + ' of AP ' + only + ' is disabled' : '% AP ' + only + ' not found';
  const o = ['Number of APs                                   : ' + list.length, ''];
  for (const x of list) {
    const load = x.util >= 70 ? 'Failed' : 'Passed';
    o.push('AP Name                                         : ' + x.ap, 'MAC Address                                     : ' + x.a.rmac, '  Slot ID                                       : ' + BAND[b].slot,
      '  Radio Type                                    : ' + BAND[b].radio, '  Subband Type                                  : All', '  Noise Information',
      '    Noise Profile                               : Passed', '    Channel ' + lpad(x.ch, 3) + '                                 : ' + (BAND[b].noise + (x.a.name === 'AP-STA-02' && b === '24' && L.match ? 9 : 0)) + ' dBm',
      '  Interference Information', '    Interference Profile                        : ' + (x.cci.length ? 'Failed' : 'Passed'));
    x.cci.forEach(c => o.push('    Channel ' + lpad(c.ch, 3) + '                                 : ' + c.rssi + ' dBm @ ' + Math.min(99, Math.round(30 + (c.rssi + 90) * 2)) + '% busy'));
    if (b === '24' && x.a.name === 'AP-STA-02' && L.match) o.push('    Non-Wi-Fi interferer (micro-ondes, buvette)  : canaux 8-11, duty cycle 31%');
    o.push('  Load Information', '    Load Profile                                : ' + load, '    Receive Utilization                         : ' + x.rx + '%',
      '    Transmit Utilization                        : ' + x.tx + '%', '    Channel Utilization                         : ' + x.util + '%',
      '    Attached Clients                            : ' + (x.clients.length + (L.match && b === '5' ? x.a.crowd : 0)) + ' clients',
      '  Coverage Information', '    Coverage Profile                            : Passed', '    Failed Clients                              : 0 clients',
      '  Nearby APs');
    x.nb.slice().sort((p, q) => q.rssi - p.rssi).forEach(n => o.push('    AP ' + n.mac + ' slot ' + BAND[b].slot + '                  : ' + lpad(Math.round(n.rssi), 4) + ' dBm on ' + lpad(n.ch, 3) + ' (' + n.ip + ')'));
    if (!x.nb.length) o.push('    (none)');
    o.push('  Radar Information', '    (none)', '  Channel Assignment Information',
      '    Current Channel Average Energy              : ' + (x.cci.length ? Math.round(Math.max(...x.cci.map(c => c.rssi))) : -95) + ' dBm',
      '    Assignment Method                           : ' + (x.auto ? 'Global (DCA)' : 'Custom'),
      '    Channel Width                               : ' + x.width + ' MHz', '    Tx Power                                    : ' + x.dbm + ' dBm (level ' + x.level + (x.pauto ? ', TPC' : ', Custom') + ')',
      '    RF Profile                                  : ' + (x.profile || 'Global Config'), '');
  }
  return o.join('\n');
};
S.rfProfileSummary = L => {
  const list = Object.values(L.wlc.rfp);
  const o = ['Number of RF-profiles: ' + list.length, '', pad('RF Profile Name', 35) + pad('Band', 7) + pad('Description', 32) + 'State', '-'.repeat(84)];
  list.forEach(p => o.push(pad(p.name, 35) + pad(p.band === '24' ? '2.4 GHz' : p.band + ' GHz', 7) + pad(p.desc ? p.desc.slice(0, 30) : '', 32) + (p.enabled ? 'Up' : 'Down')));
  return o.join('\n');
};
S.rfProfileDetail = (L, n) => {
  const p = L.wlc.rfp[n]; if (!p) return '% RF profile ' + n + ' does not exist';
  const o = ['Description                              : ' + p.desc, 'RF Profile Name                          : ' + p.name, 'Band                                     : ' + BAND[p.band].label.replace(',', '.'),
    'Transmit Power Threshold v1              : -70 dBm', 'Min Transmit Power                       : ' + p.txMin + ' dBm', 'Max Transmit Power                       : ' + p.txMax + ' dBm', 'Operational Rates'];
  RATES[p.band].forEach(r => o.push('  ' + pad(RNAME[r].replace('RATE_', '802.11 ').replace('_', '.'), 39) + ': ' + (p.rates[r] === 'disable' ? 'Disabled' : p.rates[r] === 'mandatory' ? 'Mandatory' : 'Supported')));
  o.push('DCA Channel List                         : ' + p.channels.join(','), 'DCA Foreign AP Contribution              : Enabled', 'Channel Width                            : ' + (p.band === '24' ? '20 MHz' : p.width + ' MHz'), 'State                                    : ' + (p.enabled ? 'Up' : 'Down'));
  return o.join('\n');
};
S.wlanSummary = L => {
  const list = Object.values(L.wlc.wlans).sort((a, b) => a.id - b.id);
  const o = ['Number of WLANs: ' + list.length, '', pad('ID', 5) + pad('Profile Name', 33) + pad('SSID', 33) + pad('Status', 7) + 'Security', '-'.repeat(121)];
  list.forEach(w => o.push(pad(w.id, 5) + pad(w.name, 33) + pad(w.ssid, 33) + pad(w.enabled ? 'UP' : 'DOWN', 7) + secStr(w)));
  return o.join('\n');
};
S.wlanName = (L, n) => {
  const w = L.wlc.wlans[n] || Object.values(L.wlc.wlans).find(x => x.id === +n);
  if (!w) return '% WLAN ' + n + ' does not exist';
  const s = w.sec, yes = b => b ? 'Enabled' : 'Disabled';
  return ['WLAN Profile Name     : ' + w.name, '================================================', 'Identifier                                     : ' + w.id,
    'Network Name (SSID)                            : ' + w.ssid, 'Status                                         : ' + yes(w.enabled), 'Broadcast SSID                                 : ' + yes(!w.hidden),
    'Radio Policy                                   :', '    802.11 2.4GHz                              : ' + yes(w.radio[24]), '    802.11 5GHz                                : ' + yes(w.radio[5]), '    802.11 6GHz                                : ' + yes(w.radio[6]) + (w.radio[6] && !sixOk(w) ? ' (not broadcast: WPA3/OWE + PMF required)' : ''),
    'Security', '    802.11 Authentication                      : Open System',
    '    WPA Policy                                 : ' + yes(s.wpa && false), '    WPA2 Policy                                : ' + yes(s.wpa && s.wpa2), '    WPA3 Policy                                : ' + yes(s.wpa && s.wpa3),
    '    Auth Key Management', '        802.1x                                 : ' + yes(s.akm.dot1x), '        PSK                                    : ' + yes(s.akm.psk), '        FT dot1x                               : ' + yes(s.akm['ft-dot1x']),
    '        FT PSK                                 : ' + yes(s.akm['ft-psk']), '        Dot1x-SHA256                           : ' + yes(s.akm['dot1x-sha256']), '        SAE                                    : ' + yes(s.akm.sae), '        FT SAE                                 : ' + yes(s.akm['ft-sae']), '        OWE                                    : ' + yes(s.akm.owe),
    '    CCMP-128 Cipher                            : ' + yes(s.wpa), '    PMF', '        Protected Management Frame             : ' + (s.pmf === 'mandatory' ? 'Required' : s.pmf === 'optional' ? 'Optional' : 'Disabled'),
    '    FT Support                                 : ' + yes(s.ft), '        FT Over-The-DS mode                    : ' + yes(s.ftds),
    '    802.1x Authentication List                 : ' + (s.authList || 'Not configured'),
    '    Webauth On-mac-filter Failure              : Disabled', '    Webauth Authentication List Name           : ' + (s.waList || 'Disabled'), '    Webauth Parameter Map                      : ' + (s.webauth ? (s.pmap || 'global') : 'Disabled'), '    Web Based Authentication                   : ' + yes(s.webauth),
    'Assisted-Roaming', '    Neighbor List                              : ' + yes(w.k), '    Prediction List                            : Disabled', '    Dual Band Support                          : ' + yes(w.kDual),
    '802.11v BSS Transition                         : ' + yes(w.bss), '802.11v DMS Policy                             : Disabled',
    'Peer-to-Peer Blocking Action                   : ' + (w.peer === 'drop' ? 'Drop' : w.peer === 'forward-upstream' ? 'Forward Upstream' : 'Disabled')].join('\n');
};
const PROTO = (c) => c.band === '6' ? '11ax(6)' : c.band === '5' ? '11ax(5)' : '11ax(2.4)';
const METHOD = c => /802\.1X/.test(c.akm) ? 'Dot1x' : c.akm === 'Open' ? 'None' : c.akm === 'SAE' || c.akm === 'FT-SAE' ? 'SAE' : c.akm === 'OWE' ? 'OWE' : 'PSK';
S.clientSummary = L => {
  const list = Object.values(L.clients).filter(c => c.ap).sort((a, b) => a.mac.localeCompare(b.mac));
  const o = ['Number of Clients: ' + list.length, '', pad('MAC Address', 15) + pad('AP Name', 33) + pad('Type', 5) + pad('ID', 5) + pad('State', 18) + pad('Protocol', 9) + pad('Method', 11) + 'Role', '-'.repeat(105)];
  list.forEach(c => o.push(pad(c.mac, 15) + pad(c.ap, 33) + pad('WLAN', 5) + pad(L.wlc.wlans[c.wlan].id, 5) + pad(c.state, 18) + pad(PROTO(c), 9) + pad(METHOD(c), 11) + (c.local ? 'Local' : 'Local')));
  const n = Object.values(L.aps).filter(a => a.floor === 'stade').reduce((s, a) => s + (L.match && a.joined ? a.crowd : 0), 0);
  if (n) o.push('', '(' + n + ' terminaux du public en itinérance sur Aurora-Public non détaillés : utilise « show ap auto-rf dot11 5ghz » pour la charge)');
  return o.join('\n');
};
S.clientDetail = (L, m) => {
  const c = findClient(L, m); if (!c) return '% Client ' + m + ' not found';
  if (!c.ap) return 'Client MAC Address : ' + c.mac + '\nClient state       : not associated (' + (c.why || 'probing') + ')';
  const a = L.aps[c.ap], w = L.wlc.wlans[c.wlan];
  const o = ['Client MAC Address : ' + c.mac, 'Client MAC Type : Locally Administered Address', 'Client DUID: NA', 'Client IPv4 Address : ' + (c.ip || '0.0.0.0'), 'Client Username : ' + (c.user && /802/.test(c.akm) ? c.user : 'N/A'),
    'AP MAC Address : ' + a.rmac, 'AP Name: ' + a.name, 'AP slot : ' + BAND[c.band].slot, 'Client State : Associated', 'Policy Profile : ' + (c.policy || 'N/A'), 'Flex Profile : ' + (isFlex(L, a) ? L.wlc.stags[tagS(L, a)].flex : 'N/A'),
    'Wireless LAN Id: ' + w.id, 'WLAN Profile Name: ' + w.name, 'Wireless LAN Network Name (SSID): ' + w.ssid, 'BSSID : ' + dotted(bssid(a, c.band, w.id)),
    'Connected For : ' + Math.max(1, L.time - c.since + 412) + ' seconds', 'Protocol : 802.11ax - ' + BAND[c.band].label.replace(',', '.'), 'Channel : ' + c.ch, 'Client IIF-ID : 0xa0000011',
    'Association Id : ' + (c.id + 1), 'Authentication Algorithm : ' + (/SAE/.test(c.akm) ? 'Simultaneous Authentication of Equals (SAE)' : 'Open System'),
    'Session Timeout : ' + (L.wlc.policies[c.policy] ? L.wlc.policies[c.policy].session : 1800) + ' sec', 'Input Policy Name  : ', 'Output Policy Name  : ',
    'WMM Support : Enabled', 'U-APSD Support : Disabled', 'Fastlane Support : Disabled',
    'Power Save : OFF', 'Supported Rates : ' + RATES[c.band].filter(r => a && rf(L)[a.name + '|' + c.band] && rf(L)[a.name + '|' + c.band].rates[r] !== 'disable').join(','),
    'Mobility:', '  Move Count                  : ' + c.roams.length, '  Mobility Role               : Local', '  Mobility Roam Type          : None',
    'Client Join Time:', '  Join Time Of Client : 12/16/2026 ' + clock(L).hms + ' CET',
    'Client State Servers : None', 'Client ACLs : None', 'Policy Manager State: ' + c.state, 'Last Policy Manager State : ' + (c.state === 'Run' ? 'IP Learn Complete' : c.state === 'IP Learn' ? 'L2 Authentication Complete' : 'Associated'),
    'Client Entry Create Time : ' + Math.max(1, L.time - c.since + 412) + ' seconds', 'Policy Type : ' + (c.akm === 'Open' ? 'N/A' : w.sec.wpa3 && !w.sec.wpa2 ? 'WPA3' : 'WPA2'),
    'Encryption Cipher : ' + (c.akm === 'Open' ? 'None' : 'CCMP (AES)'), 'Authentication Key Management : ' + c.akm,
    'Protected Management Frame - 802.11w : ' + (c.pmf && w.sec.pmf !== 'disabled' ? 'Yes' : 'No'),
    'EAP Type : ' + (/802\.1X/.test(c.akm) ? 'EAP-TLS' : 'Not Applicable'), 'VLAN Override after Webauth : No', 'VLAN : ' + (c.vlan ? (L.wlc.vlans[c.vlan] || 'VLAN' + String(c.vlan).padStart(4, '0')) : 'default'),
    'Multicast VLAN : 0', 'WiFi to Cellular Steering : Not implemented', 'Cellular Network Type: N/A',
    'Session Manager:', '  Point of Attachment : capwap_9000001' + (c.id % 10), '  IIF ID             : 0x9000001' + (c.id % 10), '  Authorized         : ' + (c.state === 'Run' ? 'TRUE' : 'FALSE'),
    '  Session timeout    : ' + (L.wlc.policies[c.policy] ? L.wlc.policies[c.policy].session : 1800), '  Common Session ID: 0C14140A00000' + (100 + c.id) + 'A6B3C2D1',
    '  Acct Session ID  : 0x00000' + (c.id + 10).toString(16), '  Last Tried Aaa Server Details:', '        Server IP : ' + (c.server ? L.wlc.aaa.servers[c.server].ip : 'N/A'),
    '  Auth Method Status List', '        Method : ' + (/802\.1X/.test(c.akm) ? 'Dot1x' : c.akm === 'Open' ? (w.sec.webauth ? 'Web Auth' : 'None') : 'Not Applicable'),
    '                SM State         : ' + (c.state === 'Authenticating' ? 'AUTHENTICATING' : 'AUTHENTICATED'),
    '                SM Bend State    : ' + (c.state === 'Authenticating' ? 'RESPONSE' : 'IDLE'),
    '  Local Policies:', '        Service Template : wlan_svc_' + (c.policy || 'default-policy-profile') + ' (priority 254)', '                VLAN             : ' + (c.vlan || 1),
    'Fast BSS Transition (802.11r) : ' + (/^FT-/.test(c.akm) ? 'Enabled' : 'Not supported/disabled'),
    '11v BSS Transition : ' + (w.bss && c.v ? 'Implemented' : 'Not implemented'), '11v DMS Capable : No', '11k Neighbor List : ' + (w.k && c.k ? 'Sent on association' : 'Not sent'),
    'FlexConnect Data Switching : ' + (c.local ? 'Local' : 'Central'), 'FlexConnect Dhcp Status : ' + (c.local ? 'Local' : 'Central'), 'FlexConnect Authentication : Central',
    'Client Statistics:', '  Number of Bytes Received from Client : ' + (183274 + c.id * 77123), '  Number of Bytes Sent to Client : ' + (902334 + c.id * 254317),
    '  Number of Packets Received from Client : ' + (2210 + c.id * 311), '  Number of Packets Sent to Client : ' + (4120 + c.id * 503),
    '  Number of Policy Errors : 0', '  Radio Signal Strength Indicator : ' + Math.round(c.rssi) + ' dBm', '  Signal to Noise Ratio : ' + Math.round(c.snr) + ' dB',
    '  Current Rate : m' + Math.max(0, c.mcs) + ' ss' + (c.nssUsed || 1), '  Uplink RSSI (AP side) : ' + Math.round(c.uplink) + ' dBm',
    'Fabric status : Disabled', 'Radio Measurement Enabled Capabilities', '  Capabilities: Link Measurement, Neighbor Report, Repeated Measurements, Passive Beacon Measurement, Active Beacon Measurement, Table Beacon Measurement',
    'Client Scan Report Time : Timer not running', 'Client Scan Reports', 'Assisted Roaming Neighbor List'];
  if (w.k && c.k) {
    const nbs = Object.values(rf(L)).filter(r => r.band === c.band && r.ap !== c.ap && r.a.floor === c.floor && r.ss.some(s => s.wlan === w.name)).map(r => [r, rssiAt(L, r.a, r.band, r.dbm, c.x, c.y)]).sort((p, q) => q[1] - p[1]).slice(0, 6);
    nbs.forEach(([r, rs]) => o.push('  ' + r.a.rmac + ' ' + pad(r.ap, 12) + ' Channel: ' + lpad(r.ch, 3) + '  RSSI: ' + Math.round(rs)));
  } else o.push('  (not enabled on this WLAN)');
  if (c.roams.length) { o.push('Client Roaming History:', '  Timestamp         From AP        To AP          Roam type          Duration'); c.roams.forEach(r => o.push('  ' + pad(clockAt(r.t), 18) + pad(r.from, 15) + pad(r.to, 15) + pad(r.type, 19) + r.ms + ' ms')); }
  return o.join('\n');
};
function clockAt(t) { return clock({ time: t }).hms; }
S.policySummary = L => {
  const list = Object.values(L.wlc.policies);
  const o = ['Number of Policy Profiles: ' + list.length, '', pad('Profile Name', 34) + pad('Description', 36) + 'Status', '-'.repeat(80)];
  list.forEach(p => o.push(pad(p.name, 34) + pad(p.desc.slice(0, 34), 36) + (p.enabled ? 'ENABLED' : 'DISABLED')));
  return o.join('\n');
};
S.policyDetailed = (L, n) => {
  const p = L.wlc.policies[n]; if (!p) return '% Policy profile ' + n + ' does not exist';
  const yn = b => b ? 'ENABLED' : 'DISABLED';
  return ['Policy Profile Name                 : ' + p.name, 'Description                         : ' + p.desc, 'Status                              : ' + yn(p.enabled),
    'VLAN                                : ' + p.vlan, 'Multicast VLAN                      : 0', 'Wireless management interface VLAN  : 20',
    'Idle Timeout                        : ' + p.idle, 'Session Timeout                     : ' + p.session, 'Passive Client                      : DISABLED',
    'WLAN Switching Policy', '  Flex Central Switching            : ' + yn(p.central), '  Flex Central Authentication       : ENABLED', '  Flex Central DHCP                 : ' + yn(p.centralDhcp),
    '  Flex NAT PAT                      : DISABLED', '  Flex Central Assoc                : DISABLED',
    'AAA Policy Params', '  AAA Override                      : ' + yn(p.aaaOverride), '  NAC                               : ' + yn(p.nac), '  AAA Policy name                   : default-aaa-policy',
    '  Accounting list                   : ' + (p.accounting || 'Not Configured')].join('\n');
};
S.tagSummary = (L, kind) => {
  const T = kind === 'policy' ? L.wlc.ptags : kind === 'site' ? L.wlc.stags : L.wlc.rtags;
  const o = ['Number of ' + kind[0].toUpperCase() + kind.slice(1) + ' Tags: ' + Object.keys(T).length, '', pad(kind[0].toUpperCase() + kind.slice(1) + ' Tag Name', 34) + 'Description', '-'.repeat(70)];
  Object.entries(T).forEach(([n, t]) => o.push(pad(n, 34) + (kind === 'policy' ? (n === 'default-policy-tag' ? 'default policy-tag' : '') : (t.desc || ''))));
  return o.join('\n');
};
S.tagDetailed = (L, kind, n) => {
  if (kind === 'policy') {
    const t = L.wlc.ptags[n]; if (!t) return '% Policy tag ' + n + ' does not exist';
    const o = ['Policy Tag Name : ' + n, 'Description     : ', '', 'Number of WLAN-POLICY maps: ' + t.length, 'WLAN Profile Name                     Policy Name', '------------------------------------------------------------------------'];
    t.forEach(([w, p]) => o.push(pad(w, 38) + p));
    return o.join('\n');
  }
  if (kind === 'site') {
    const t = L.wlc.stags[n]; if (!t) return '% Site tag ' + n + ' does not exist';
    return ['Site Tag Name        : ' + n, 'Description          : ' + t.desc, '----------------------------------------', 'AP Profile           : ' + t.ap, 'Local-site           : ' + (t.local ? 'Yes' : 'No'), 'Image Download Profile: default-me-image-download-profile', 'Fabric Control Plane Name :', 'Flex Profile         : ' + (t.local ? 'default-flex-profile' : t.flex)].join('\n');
  }
  const t = L.wlc.rtags[n]; if (!t) return '% RF tag ' + n + ' does not exist';
  return ['Tag Name                 : ' + n, 'Description              : ' + t.desc, '----------------------------------------', '5ghz RF Policy           : ' + (t[5] || 'Global Config'), '2.4ghz RF Policy         : ' + (t[24] || 'Global Config'), '6ghz RF Policy           : ' + (t[6] || 'Global Config')].join('\n');
};
S.flexSummary = L => {
  const o = ['Number of Flex Profiles: ' + Object.keys(L.wlc.flex).length, '', pad('Flex Profile Name', 33) + 'Description', '-'.repeat(70)];
  Object.entries(L.wlc.flex).forEach(([n, f]) => o.push(pad(n, 33) + f.desc));
  return o.join('\n');
};
S.flexDetailed = (L, n) => {
  const f = L.wlc.flex[n]; if (!f) return '% Flex profile ' + n + ' does not exist';
  const o = ['Flex Profile Name                 : ' + n, 'Description                       : ' + f.desc, 'Local Auth', '  RADIUS                          : Disabled', 'Fallback Radio shut               : Disabled',
    'ARP caching                       : Enabled', 'Efficient Image Upgrade           : Enabled', 'OfficeExtend AP                   : Disabled', 'Join min latency                  : Disabled',
    'Policy ACL                        :', 'VLAN Name - VLAN ID mapping       :'];
  const v = Object.entries(f.vlans); if (!v.length) o.push('  (none)'); v.forEach(([k, id]) => o.push('  ' + pad(k, 32) + id));
  o.push('Native VLAN ID                    : ' + f.native, 'HTTP-Proxy IP Address             : 0.0.0.0');
  return o.join('\n');
};
S.aaaServers = L => {
  const A = L.wlc.aaa, o = [];
  Object.entries(A.servers).forEach(([n, s], i) => {
    const ext = Object.values(L.nps).find(x => x.ip === s.ip);
    const up = ext && ext.up && ext.keys[L.wlc.mgmt] === s.key;
    const st = A.stats[n] || { req: 0, acc: 0, rej: 0, to: 0 };
    o.push('RADIUS: id ' + (i + 1) + ', priority 1, host ' + s.ip + ', auth-port ' + s.auth + ', acct-port ' + s.acct + ', hostname ' + n,
      '     State: current ' + (up ? 'UP' : 'DEAD') + ', duration ' + (up ? 518400 + L.time : 120 + L.time) + 's, previous duration 0s',
      '     Dead: total time ' + (up ? 0 : 120 + L.time) + 's, count ' + (up ? 0 : 3),
      '     Platform State from SMD: current ' + (up ? 'UP' : 'DEAD') + ', duration ' + (up ? 518400 + L.time : 120 + L.time) + 's, previous duration 0s',
      '     SMD Platform Dead: total time ' + (up ? 0 : 120) + 's, count ' + (up ? 0 : 3),
      '     Quarantined: No',
      '     Authen: request ' + st.req + ', timeouts ' + st.to + ', failover 0, retransmission ' + st.to * 2,
      '             Response: accept ' + st.acc + ', reject ' + st.rej + ', challenge ' + st.acc * 4,
      '             Response: unexpected 0, server error 0, incorrect 0, time 23ms',
      '             Transaction: success ' + (st.acc + st.rej) + ', failure ' + st.to,
      '             Throttled: transaction 0, timeout 0, failure 0',
      '     Author: request 0, timeouts 0, failover 0, retransmission 0',
      '     Account: request ' + st.acc + ', timeouts 0, failover 0, retransmission 0',
      '     Elapsed time since counters last cleared: 6d', '');
  });
  if (!o.length) return 'No AAA servers configured';
  return o.join('\n');
};
S.vlanBrief = L => {
  const o = [pad('VLAN', 5) + pad('Name', 33) + pad('Status', 10) + 'Ports', '---- -------------------------------- --------- -------------------------------'];
  Object.entries(L.wlc.vlans).forEach(([id, n]) => o.push(pad(id, 5) + pad(n, 33) + pad('active', 10) + (id === '1' ? '' : '')));
  o.push('1002 fddi-default                     act/unsup', '1003 token-ring-default               act/unsup', '1004 fddinet-default                  act/unsup', '1005 trnet-default                    act/unsup');
  return o.join('\n');
};
S.interfacesTrunk = L => {
  const t = L.wlc.trunk['Port-channel1'];
  const al = t.allowed === 'all' ? '1-4094' : vlist(t.allowed);
  const act = t.allowed === 'all' ? Object.keys(L.wlc.vlans).join(',') : vlist(t.allowed.filter(v => L.wlc.vlans[v]));
  return [pad('Port', 10) + pad('Mode', 13) + pad('Encapsulation', 15) + pad('Status', 14) + 'Native vlan', pad('Po1', 10) + pad('on', 13) + pad('802.1q', 15) + pad('trunking', 14) + t.native, '',
    pad('Port', 10) + 'Vlans allowed on trunk', pad('Po1', 10) + al, '', pad('Port', 10) + 'Vlans allowed and active in management domain', pad('Po1', 10) + act, '',
    pad('Port', 10) + 'Vlans in spanning tree forwarding state and not pruned', pad('Po1', 10) + act].join('\n');
};
S.logging = L => {
  const o = ['Syslog logging: enabled (0 messages dropped, 2 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (102400 bytes):', ''];
  const ts = t => '*Dec 16 ' + clockAt(t) + '.' + String(100 + (t * 37) % 900);
  for (const e of L.ev.slice(-60)) {
    const c = e.client && L.clients[e.client];
    if (e.type === 'run') o.push(ts(e.t) + ': %CLIENT_ORCH_LOG-6-CLIENT_ADDED_TO_RUN_STATE: Chassis 1 R0/0: wncd: Username entry (' + (c && c.user || c.mac) + ') joined with ssid (' + L.wlc.wlans[e.wlan].ssid + ') for device with MAC: ' + (c && c.mac));
    else if (e.type === 'authfail' && e.code === 'cert') o.push(ts(e.t) + ': %DOT1X-5-FAIL: Chassis 1 R0/0: sessmgrd: Authentication failed for client (' + c.mac + ') with reason (Fail) on Interface capwap_90000015 AuditSessionID 0C14140A0000012F8A6B3C2D Username: ' + (c.user || 'anonymous'), ts(e.t) + ': %SESSION_MGR-5-FAIL: Chassis 1 R0/0: sessmgrd: Authorization failed or unapplied for client (' + c.mac + ') on Interface capwap_90000015 AuditSessionID 0C14140A0000012F8A6B3C2D. Failure reason: Authc fail. Authc failure reason: EAP Fail.');
    else if (e.type === 'authfail' && e.code === 'aaa') o.push(ts(e.t) + ': %DOT1X-5-FAIL: Chassis 1 R0/0: sessmgrd: Authentication failed for client (' + c.mac + ') with reason (AAA Server Down) on Interface capwap_90000015', ts(e.t) + ': %RADIUS-4-RADIUS_DEAD: Chassis 1 R0/0: sessmgrd: RADIUS server ' + (e.reason || '') + ' is not responding.');
    else if (e.type === 'authfail') o.push(ts(e.t) + ': %CLIENT_ORCH_LOG-4-CLIENT_FAILED: Chassis 1 R0/0: wncd: Client ' + c.mac + ' failed key exchange on ssid ' + e.wlan + ' (reason: 4-way handshake timeout)');
    else if (e.type === 'roam') o.push(ts(e.t) + ': %CLIENT_ORCH_LOG-6-CLIENT_ROAM: Chassis 1 R0/0: wncd: Client ' + (c && c.mac) + ' roamed from ' + e.from + ' to ' + e.to + ' (' + e.type + ', ' + e.ms + ' ms)');
    else if (e.type === 'join') o.push(ts(e.t) + ': %CAPWAPAC_SMGR_TRACE_MESSAGE-5-AP_JOIN_DISJOIN: Chassis 1 R0/0: wncmgrd: AP Event: AP Name: ' + e.ap + ', MAC: ' + (L.aps[e.ap] ? L.aps[e.ap].rmac : '') + ' Joined');
    else if (e.type === 'disjoin') o.push(ts(e.t) + ': %CAPWAPAC_SMGR_TRACE_MESSAGE-5-AP_JOIN_DISJOIN: Chassis 1 R0/0: wncmgrd: AP Event: AP Name: ' + e.ap + ', MAC: ' + (L.aps[e.ap] ? L.aps[e.ap].rmac : '') + ' Disjoined');
    else if (e.type === 'config') o.push(ts(e.t) + ': %SYS-5-CONFIG_I: Configured from console by adm-ql01 on vty0 (10.20.0.40)');
    else if (e.type === 'save') o.push(ts(e.t) + ': %SYS-6-PRIVCFG_ENCRYPT_SUCCESS: Successfully encrypted private config file');
    else if (e.type === 'dca') o.push(ts(e.t) + ': %RRM_CLIENT-6-CHANNEL_CHANGE: Chassis 1 R0/0: rrmmgr: ' + e.band + ' GHz DCA update requested by adm-ql01: ' + e.n + ' radios evaluated');
  }
  return o.join('\n');
};
S.testAaa = (L, g, user, pw) => {
  const A = L.wlc.aaa;
  if (!A.groups[g] && g !== 'radius') return '% Server group ' + g + ' does not exist';
  const members = g === 'radius' ? Object.keys(A.servers) : A.groups[g];
  const o = ['Sending password'];
  for (const sn of members) {
    const s = A.servers[sn]; if (!s) continue;
    const st = A.stats[sn] = A.stats[sn] || { req: 0, acc: 0, rej: 0, to: 0 }; st.req++;
    const ext = Object.values(L.nps).find(n => n.ip === s.ip);
    if (!ext || !ext.up || ext.keys[L.wlc.mgmt] !== s.key) { st.to++; o.push('% Server ' + s.ip + ' timed out, trying next server'); event(L, 'aaatest', { group: g, server: sn, ok: false }); continue; }
    if (user === 'probe-user' && pw === 'Probe-26') {
      st.acc++; event(L, 'aaatest', { group: g, server: sn, ok: true });
      return o.concat(['User successfully authenticated', '', 'USER ATTRIBUTES', '', 'username             0   "probe-user"', 'Reply-Message        0   "Aurora NPS ' + sn + '"']).join('\n');
    }
    st.rej++; event(L, 'aaatest', { group: g, server: sn, ok: false, reject: true });
    return o.concat(['User rejected']).join('\n');
  }
  return o.concat(['User rejected (no server response)']).join('\n');
};

// ------------------------------------------------------------------ côté client : iw, wpa_cli, nmcli, netsh
const C = W.cli = {};
const linkOf = (L, c) => c.ap ? { a: L.aps[c.ap], w: L.wlc.wlans[c.wlan], x: rf(L)[c.ap + '|' + c.band] } : null;
function heard(L, c) {
  const out = [];
  for (const x of Object.values(rf(L))) {
    if (x.a.floor !== c.floor || !c.bands.includes(x.band)) continue;
    const rs = r1(rssiAt(L, x.a, x.band, x.dbm, c.x, c.y)); if (rs < -88) continue;
    for (const s of x.ss) { const w = L.wlc.wlans[s.wlan]; if (w.hidden) continue; out.push({ x, w, rssi: rs, bssid: bssid(x.a, x.band, w.id), f: freq(x.band, x.ch) }); }
  }
  return out.sort((p, q) => q.rssi - p.rssi);
}
const wpaFlags = w => {
  const s = w.sec; if (!s.wpa) return '[ESS]';
  const ak = []; if (s.akm.dot1x) ak.push('EAP'); if (s.akm['dot1x-sha256']) ak.push('EAP-SHA256'); if (s.akm['ft-dot1x'] && s.ft) ak.push('FT/EAP');
  if (s.akm.psk) ak.push('PSK'); if (s.akm.sae) ak.push('SAE'); if (s.akm['ft-sae'] && s.ft) ak.push('FT/SAE'); if (s.akm.owe) ak.push('OWE');
  return '[WPA2-' + ak.join('+') + '-CCMP][ESS]';
};
const nmSec = w => { const s = w.sec; if (!s.wpa) return '--'; const t = []; if (s.wpa2 && (s.akm.dot1x || s.akm.psk)) t.push(s.akm.dot1x ? 'WPA2 802.1X' : 'WPA2'); if (s.wpa3 && (s.akm.sae || s.akm['dot1x-sha256'] || s.akm['ft-dot1x'] || s.akm['ft-sae'])) t.push(s.akm.sae || s.akm['ft-sae'] ? 'WPA3' : 'WPA3 802.1X'); if (s.akm.owe) t.push('OWE'); return t.join(' ') || 'WPA2'; };
const pct = rs => Math.max(0, Math.min(100, 2 * (rs + 100)));
const bars = p => p > 80 ? '▂▄▆█' : p > 55 ? '▂▄▆_' : p > 30 ? '▂▄__' : p > 5 ? '▂___' : '____';
const keyMgmt = akm => ({ '802.1X-SHA256': 'WPA2-EAP-SHA256', 'FT-802.1X': 'FT-EAP', '802.1X': 'WPA2/IEEE 802.1X/EAP', SAE: 'SAE', 'FT-SAE': 'FT-SAE', PSK: 'WPA2-PSK', 'FT-PSK': 'FT-PSK', OWE: 'OWE', Open: 'NONE' })[akm] || 'NONE';
function bitrate(c, up) {
  const r = up ? Math.max(6, r1(c.rate * 0.92)) : c.rate;
  return r + ' MBit/s ' + (c.width > 20 ? c.width + 'MHz ' : '') + 'HE-MCS ' + Math.max(0, c.mcs - (up ? 1 : 0)) + ' HE-NSS ' + (c.nssUsed || 1) + ' HE-GI 0 HE-DCM 0';
}
C.iwDev = (L, h) => {
  const c = L.clients[h.client], k = linkOf(L, c);
  const o = ['phy#0', '\tUnnamed/non-netdev interface', '\t\twdev 0x2', '\t\taddr ' + colon(c.mac), '\t\ttype P2P-device', '\t\ttxpower 0.00 dBm', '\tInterface ' + h.ifname, '\t\tifindex 3', '\t\twdev 0x1', '\t\taddr ' + colon(c.mac)];
  if (k) { const blk = block(c.band, c.ch, c.width) || [c.ch, c.ch]; o.push('\t\tssid ' + k.w.ssid, '\t\ttype managed', '\t\tchannel ' + c.ch + ' (' + freq(c.band, c.ch) + ' MHz), width: ' + c.width + ' MHz, center1: ' + ((freq(c.band, blk[0]) + freq(c.band, blk[1])) / 2) + ' MHz'); }
  else o.push('\t\ttype managed');
  o.push('\t\ttxpower 22.00 dBm', '\t\tmulticast TXQ:', '\t\t\tqsz-byt\tqsz-pkt\tflows\tdrops\tmarks\toverlmt\thashcol\ttx-bytes\ttx-packets', '\t\t\t0\t0\t0\t0\t0\t0\t0\t0\t\t0');
  return o.join('\n');
};
C.iwLink = (L, h) => {
  const c = L.clients[h.client], k = linkOf(L, c);
  if (!k || c.state === 'Authenticating') return 'Not connected.';
  return ['Connected to ' + bssid(k.a, c.band, k.w.id) + ' (on ' + h.ifname + ')', '\tSSID: ' + k.w.ssid, '\tfreq: ' + freq(c.band, c.ch) + '.0', '\tRX: ' + (18273645 + L.time * 913) + ' bytes (' + (24512 + L.time) + ' packets)', '\tTX: ' + (2837465 + L.time * 211) + ' bytes (' + (8123 + L.time) + ' packets)',
    '\tsignal: ' + Math.round(c.rssi) + ' dBm', '\trx bitrate: ' + bitrate(c), '\ttx bitrate: ' + bitrate(c, true), '\tbss flags: short-slot-time', '\tdtim period: 1', '\tbeacon int: 100'].join('\n');
};
C.iwStation = (L, h) => {
  const c = L.clients[h.client], k = linkOf(L, c);
  if (!k || c.state === 'Authenticating') return '';
  return ['Station ' + bssid(k.a, c.band, k.w.id) + ' (on ' + h.ifname + ')', '\tinactive time:\t12 ms', '\trx bytes:\t' + (18273645 + L.time * 913), '\trx packets:\t' + (24512 + L.time), '\ttx bytes:\t' + (2837465 + L.time * 211), '\ttx packets:\t' + (8123 + L.time),
    '\ttx retries:\t' + Math.round(8123 * Math.max(0.02, (25 - c.snr) / 60)), '\ttx failed:\t' + (c.snr < 15 ? 37 : 0), '\tbeacon loss:\t' + (c.rssi < -75 ? 4 : 0), '\tbeacon rx:\t' + (4211 + L.time * 10),
    '\trx drop misc:\t0', '\tsignal:  \t' + Math.round(c.rssi) + ' [' + Math.round(c.rssi - 2) + ', ' + Math.round(c.rssi - 3) + '] dBm', '\tsignal avg:\t' + Math.round(c.rssi + 1) + ' [' + Math.round(c.rssi - 1) + ', ' + Math.round(c.rssi - 2) + '] dBm',
    '\tbeacon signal avg:\t' + Math.round(c.rssi) + ' dBm', '\ttx bitrate:\t' + bitrate(c, true), '\ttx duration:\t' + (812343 + L.time) + ' us', '\trx bitrate:\t' + bitrate(c), '\trx duration:\t0 us',
    '\tauthorized:\tyes', '\tauthenticated:\tyes', '\tassociated:\tyes', '\tpreamble:\tlong', '\tWMM/WME:\tyes', '\tMFP:\t\t' + (k.w.sec.pmf !== 'disabled' && c.pmf ? 'yes' : 'no'), '\tTDLS peer:\tno', '\tDTIM period:\t1', '\tbeacon interval:100',
    '\tshort slot time:yes', '\tconnected time:\t' + (L.time - c.since + 412) + ' seconds', '\tassociated at [boottime]:\t' + (8123.442 + c.since).toFixed(3) + 's', '\tcurrent time:\t1797442210118 ms'].join('\n');
};
C.iwScan = (L, h) => {
  const c = L.clients[h.client], o = [];
  for (const n of heard(L, c)) {
    const s = n.w.sec, assoc = c.ap === n.x.ap && c.band === n.x.band && c.wlan === n.w.name;
    o.push('BSS ' + n.bssid + '(on ' + h.ifname + ')' + (assoc ? ' -- associated' : ''), '\tlast seen: 212 ms ago', '\tTSF: 0 usec (0d, 00:00:00)', '\tfreq: ' + n.f + '.0', '\tbeacon interval: 100 TUs', '\tcapability: ESS Privacy SpectrumMgmt ShortSlotTime RadioMeasure (0x1511)',
      '\tsignal: ' + n.rssi.toFixed(2) + ' dBm', '\tlast seen: 212 ms ago', '\tSSID: ' + n.w.ssid, '\tSupported rates: ' + RATES[n.x.band].filter(r => n.x.rates[r] !== 'disable').map(r => r + (n.x.rates[r] === 'mandatory' ? '*' : '')).join(' '),
      '\tDS Parameter set: channel ' + n.x.ch);
    if (s.wpa) {
      const suites = []; if (s.akm.dot1x) suites.push('IEEE 802.1X'); if (s.akm.psk) suites.push('PSK'); if (s.akm['ft-dot1x'] && s.ft) suites.push('FT/IEEE 802.1X'); if (s.akm['dot1x-sha256']) suites.push('IEEE 802.1X/SHA-256'); if (s.akm.sae) suites.push('SAE'); if (s.akm['ft-sae'] && s.ft) suites.push('FT/SAE'); if (s.akm.owe) suites.push('OWE');
      o.push('\tRSN:\t * Version: 1', '\t\t * Group cipher: CCMP', '\t\t * Pairwise ciphers: CCMP', '\t\t * Authentication suites: ' + suites.join(' '), '\t\t * Capabilities: 16-PTKSA-RC 1-GTKSA-RC' + (s.pmf === 'mandatory' ? ' MFP-required MFP-capable' : s.pmf === 'optional' ? ' MFP-capable' : '') + ' (0x' + (s.pmf === 'mandatory' ? '00cc' : s.pmf === 'optional' ? '008c' : '000c') + ')');
    }
    o.push('\tBSS Load:', '\t\t * station count: ' + (n.x.clients.length + (L.match && n.x.band === '5' ? n.x.a.crowd : 0)), '\t\t * channel utilisation: ' + Math.round(n.x.util * 2.55) + '/255', '\t\t * available admission capacity: 0 [*32us]');
    if (n.w.k) o.push('\tRM enabled capabilities:', '\t\tCapabilities: 0x73 0xd0 0x00 0x00 0x0c', '\t\t\tLink Measurement', '\t\t\tNeighbor Report', '\t\t\tBeacon Passive Measurement', '\t\t\tBeacon Active Measurement', '\t\t\tBeacon Table Measurement');
    if (n.w.sec.ft) o.push('\tMobility domain: 0x' + (0xa0 + n.w.id).toString(16) + 'c1 (over-the-' + (n.w.sec.ftds ? 'DS' : 'air') + ')');
    o.push('\tExtended capabilities:', '\t\t * Extended Channel Switching', '\t\t * Proxy ARP Service' + (n.w.bss ? '\n\t\t * BSS Transition' : ''), '\t\t * Operating Mode Notification');
  }
  return o.join('\n') || '';
};
C.iwReg = () => ['global', 'country FR: DFS-ETSI', '\t(2400 - 2483 @ 40), (N/A, 20), (N/A)', '\t(5150 - 5250 @ 80), (N/A, 23), (N/A), NO-OUTDOOR, AUTO-BW', '\t(5250 - 5350 @ 80), (N/A, 20), (0 ms), NO-OUTDOOR, DFS, AUTO-BW',
  '\t(5470 - 5725 @ 160), (N/A, 26), (0 ms), DFS', '\t(5725 - 5875 @ 80), (N/A, 13), (N/A)', '\t(5945 - 6425 @ 320), (N/A, 23), (N/A), NO-OUTDOOR', '\t(57000 - 66000 @ 2160), (N/A, 40), (N/A)', '', 'phy#0 (self-managed)', 'country FR: DFS-ETSI', '\t(2402 - 2482 @ 40), (6, 22), (N/A), AUTO-BW, NO-HT40MINUS, NO-80MHZ, NO-160MHZ',
  '\t(5170 - 5250 @ 80), (6, 22), (N/A), NO-OUTDOOR, AUTO-BW, IR-CONCURRENT, NO-160MHZ', '\t(5250 - 5330 @ 80), (6, 22), (0 ms), NO-OUTDOOR, DFS, AUTO-BW, NO-160MHZ, PASSIVE-SCAN', '\t(5490 - 5730 @ 160), (6, 22), (0 ms), DFS, AUTO-BW, PASSIVE-SCAN', '\t(5945 - 6425 @ 320), (6, 22), (N/A), NO-OUTDOOR, AUTO-BW, PASSIVE-SCAN'].join('\n');
C.wpaStatus = (L, h) => {
  const c = L.clients[h.client], k = linkOf(L, c);
  const base = ['address=' + colon(c.mac), 'uuid=2f1c7e6a-0b4d-5a3e-9c21-7d0e6b8f4a11'];
  if (!k) return ['wpa_state=SCANNING', 'p2p_device_address=' + colon(c.mac)].concat(base).join('\n');
  const o = ['bssid=' + bssid(k.a, c.band, k.w.id), 'freq=' + freq(c.band, c.ch), 'ssid=' + k.w.ssid, 'id=0', 'mode=station', 'wifi_generation=6', 'pairwise_cipher=' + (c.akm === 'Open' ? 'NONE' : 'CCMP'), 'group_cipher=' + (c.akm === 'Open' ? 'NONE' : 'CCMP'), 'key_mgmt=' + keyMgmt(c.akm)];
  if (c.state === 'Authenticating') { o.push('wpa_state=ASSOCIATED', 'p2p_device_address=' + colon(c.mac)); o.push(...base); if (/802/.test(c.akm)) o.push('Supplicant PAE state=HELD', 'suppPortStatus=Unauthorized', 'EAP state=FAILURE'); return o.join('\n'); }
  o.push('wpa_state=COMPLETED');
  if (c.ip) o.push('ip_address=' + c.ip);
  o.push('p2p_device_address=' + colon(c.mac)); o.push(...base);
  if (/802/.test(c.akm)) o.push('Supplicant PAE state=AUTHENTICATED', 'suppPortStatus=Authorized', 'EAP state=SUCCESS', 'selectedMethod=13 (EAP-TLS)', 'eap_tls_version=TLSv1.3', 'EAP TLS cipher=TLS_AES_256_GCM_SHA384', 'tls_session_reused=0', 'eap_session_id=0d9a…');
  if (/SAE/.test(c.akm)) o.push('sae_group=19', 'sae_h2e=1', 'sae_pk=0');
  return o.join('\n');
};
C.wpaSignal = (L, h) => {
  const c = L.clients[h.client];
  if (!c.ap || c.state === 'Authenticating') return 'FAIL';
  const blk = block(c.band, c.ch, c.width) || [c.ch, c.ch];
  return ['RSSI=' + Math.round(c.rssi), 'LINKSPEED=' + Math.round(c.rate), 'NOISE=' + BAND[c.band].noise, 'FREQUENCY=' + freq(c.band, c.ch), 'WIDTH=' + c.width + ' MHz', 'CENTER_FRQ1=' + (freq(c.band, blk[0]) + freq(c.band, blk[1])) / 2, 'AVG_RSSI=' + Math.round(c.rssi + 1), 'AVG_BEACON_RSSI=' + Math.round(c.rssi)].join('\n');
};
C.wpaScan = (L, h) => {
  const c = L.clients[h.client];
  return ['bssid / frequency / signal level / flags / ssid'].concat(heard(L, c).map(n => n.bssid + '\t' + n.f + '\t' + Math.round(n.rssi) + '\t' + wpaFlags(n.w) + '\t' + n.w.ssid)).join('\n');
};
C.nmList = (L, h) => {
  const c = L.clients[h.client];
  const o = [pad('IN-USE', 8) + pad('BSSID', 19) + pad('SSID', 16) + pad('MODE', 7) + pad('CHAN', 6) + pad('RATE', 12) + pad('SIGNAL', 8) + pad('BARS', 6) + 'SECURITY'];
  for (const n of heard(L, c)) {
    const p = pct(n.rssi), use = c.ap === n.x.ap && c.band === n.x.band && c.wlan === n.w.name;
    o.push(pad(use ? '*' : '', 8) + pad(n.bssid.toUpperCase(), 19) + pad(n.w.ssid, 16) + pad('Infra', 7) + pad(n.x.ch, 6) + pad((n.x.band === '24' ? 270 : n.x.width >= 80 ? 1201 : 573) + ' Mbit/s', 12) + pad(p, 8) + pad(bars(p), 6) + nmSec(n.w));
  }
  return o.join('\n');
};
C.netshIf = (L, c) => {
  const k = linkOf(L, c);
  const o = ['', 'There is 1 interface on the system:', '', '    Name                   : Wi-Fi', '    Description            : Intel(R) Wi-Fi 6E AX211 160MHz', '    GUID                   : 3f6b1d2e-8a0c-4e1b-9f57-0c2a7d9e4b61', '    Physical address       : ' + colon(c.mac), '    Interface type         : Primary'];
  if (!k || c.state === 'Authenticating') { o.push('    State                  : ' + (k ? 'authenticating' : 'disconnected'), '    Radio status           : Hardware On', '                             Software On', '', '    Hosted network status  : Not available'); return o.join('\n'); }
  const auth = c.akm === 'Open' ? 'Open' : /802/.test(c.akm) ? (k.w.sec.wpa3 && !k.w.sec.wpa2 ? 'WPA3-Enterprise' : 'WPA2-Enterprise') : /SAE/.test(c.akm) ? 'WPA3-Personal' : 'WPA2-Personal';
  o.push('    State                  : connected', '    SSID                   : ' + k.w.ssid, '    AP BSSID               : ' + bssid(k.a, c.band, k.w.id), '    Band                   : ' + BAND[c.band].label.replace(',', '.'), '    Channel                : ' + c.ch,
    '    Network type           : Infrastructure', '    Radio type             : 802.11ax', '    Authentication         : ' + auth, '    Cipher                 : ' + (c.akm === 'Open' ? 'None' : 'CCMP'), '    Connection mode        : Auto Connect',
    '    Receive rate (Mbps)    : ' + c.rate, '    Transmit rate (Mbps)   : ' + Math.max(6, r1(c.rate * 0.92)), '    Signal                 : ' + pct(c.rssi) + '%', '    Rssi                   : ' + Math.round(c.rssi), '    Profile                : ' + k.w.ssid,
    '    QoS MSCS Configured         : 0', '    QoS Map Configured          : 0', '    QoS Map Allowed by Policy   : 0', '', '    Hosted network status  : Not available');
  return o.join('\n');
};
C.netshNet = (L, c) => {
  const by = {}; heard(L, c).forEach(n => { (by[n.w.ssid] = by[n.w.ssid] || { w: n.w, l: [] }).l.push(n); });
  const o = ['', 'Interface name : Wi-Fi', 'There are ' + Object.keys(by).length + ' networks currently visible.', ''];
  let i = 1;
  for (const [ss, g] of Object.entries(by)) {
    const s = g.w.sec, auth = !s.wpa ? 'Open' : s.akm['dot1x-sha256'] || s.akm['ft-dot1x'] ? 'WPA3-Enterprise' : s.akm.dot1x ? 'WPA2-Enterprise' : s.akm.sae && s.akm.psk ? 'WPA2-Personal' : s.akm.sae ? 'WPA3-Personal' : s.akm.owe ? 'OWE' : 'WPA2-Personal';
    o.push('SSID ' + i++ + ' : ' + ss, '    Network type            : Infrastructure', '    Authentication          : ' + auth, '    Encryption              : ' + (s.wpa ? 'CCMP' : 'None'));
    g.l.forEach((n, j) => o.push('    BSSID ' + (j + 1) + '                 : ' + n.bssid, '         Signal             : ' + pct(n.rssi) + '%  ', '         Radio type         : 802.11ax', '         Band               : ' + BAND[n.x.band].label.replace(',', '.'), '         Channel            : ' + n.x.ch,
      '         Bss Load:', '             Connected Stations:        ' + (n.x.clients.length + (L.match && n.x.band === '5' ? n.x.a.crowd : 0)), '             Channel Utilization:       ' + Math.round(n.x.util * 2.55) + ' (' + n.x.util + ' %)', '             Medium Available Capacity: 0',
      '         Basic rates (Mbps) : ' + RATES[n.x.band].filter(r => n.x.rates[r] === 'mandatory').join(' '), '         Other rates (Mbps) : ' + RATES[n.x.band].filter(r => n.x.rates[r] === 'supported').join(' ')));
    o.push('');
  }
  return o.join('\n');
};
C.netshDrivers = () => ['', 'Interface name: Wi-Fi', '', '    Driver                    : Intel(R) Wi-Fi 6E AX211 160MHz', '    Vendor                    : Intel Corporation', '    Provider                  : Intel', '    Date                      : 15/09/2025', '    Version                   : 23.160.0.4',
  '    Type                      : Native Wi-Fi Driver', '    Radio types supported     : 802.11b 802.11g 802.11n 802.11a 802.11ac 802.11ax', '    FIPS 140-2 mode supported : Yes', '    802.11w Management Frame Protection supported : Yes', '    Number of supported bands : 3',
  '        2.4 GHz  [ 0 MHz - 0 MHz]', '        5 GHz    [ 0 MHz - 0 MHz]', '        6 GHz    [ 0 MHz - 0 MHz]', '    Authentication and cipher supported in infrastructure mode:', '                                Open            None', '                                WPA2-Enterprise CCMP',
  '                                WPA2-Personal   CCMP', '                                WPA3-Enterprise GCMP-256', '                                WPA3-Enterprise CCMP', '                                WPA3-Personal   CCMP', '                                OWE             CCMP', '    Wireless Display Supported: Yes (Graphics Driver: Yes, Wi-Fi Driver: Yes)'].join('\n');
W.heard = heard; W.pct = pct;

// ------------------------------------------------------------------ cycle de vie
W.createLab = function (lab) {
  const L = reference();
  ['24', '5', '6'].forEach(b => dca(L, b));
  settle(L);
  L.labId = lab ? lab.id : '';
  if (lab && lab.setup) lab.setup(L, W);
  settle(L); settle(L);
  L.saved = configText(L);
  L.sw['sw-btq01'].saved = W.swText(L, 'sw-btq01');
  if (lab && lab.after) lab.after(L, W);
  L.ev = []; L.serial = 0; L.obs = {}; L.time = 0;
  // historique visible dans « show logging » : les échecs déjà en cours à l'ouverture de la mission
  for (const c of Object.values(L.clients)) if (c.state === 'Authenticating') event(L, 'authfail', { client: c.name, wlan: c.wlan, reason: c.why, code: /certificat/.test(c.why) ? 'cert' : /clé/.test(c.why) ? 'key' : 'aaa' });
  return L;
};
W.restore = function (lab, snap) {
  try {
    const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap);
    if (!L || !L.wlc || (lab && L.labId !== lab.id)) return W.createLab(lab);
    return L;
  } catch (e) { return W.createLab(lab); }
};
W.snapshot = L => JSON.stringify(L);
})(typeof window !== 'undefined' ? window : globalThis);
