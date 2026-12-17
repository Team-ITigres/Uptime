(function (G) {
'use strict';

const T0 = Date.UTC(2026, 11, 12, 19, 30) / 1000;
const text = (value, label, max = 180) => {
  const result = String(value ?? '').trim();
  if (!result || result.length > max) throw Error(label + ' est obligatoire ou dépasse ' + max + ' caractères.');
  return result;
};
const number = (value, label, low, high, integer = false) => {
  const n = Number(value);
  if (value === '' || value == null || !Number.isFinite(n) || n < low || n > high || (integer && !Number.isInteger(n))) {
    throw Error(label + ' doit être compris entre ' + low + ' et ' + high + (integer ? ' (entier).' : '.'));
  }
  return n;
};
const id = value => {
  const name = text(value, 'Identifiant', 48);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name) || ['constructor', 'prototype', '__proto__'].includes(name)) throw Error('Identifiant invalide.');
  return name;
};
const choose = (value, values, label) => {
  if (!values.includes(value)) throw Error(label + ' invalide.');
  return value;
};
const clone = value => JSON.parse(JSON.stringify(value));
const states = ['OK', 'WARNING', 'CRITICAL', 'UNKNOWN'];
const sites = ['Siège', 'Stade', 'Boutique', 'Paris'];
const teams = ['Réseau', 'Plateforme', 'Service Desk', 'DSI'];
const periods = {
  '24x7': { label: '24 h/24, 7 j/7', days: [0,1,2,3,4,5,6], start: 0, end: 1440 },
  bureau: { label: 'Lun–ven, 08 h–18 h', days: [1,2,3,4,5], start: 480, end: 1080 },
  match: { label: 'Samedi, 17 h–23 h', days: [6], start: 1020, end: 1380 }
};
const profiles = {
  ping: { label: 'ICMP', metric: 'ping_ms', unit: 'ms', warning: 60, critical: 120, baseline: 5, noise: 1 },
  http: { label: 'HTTPS', metric: 'http_probe_ms', unit: 'ms', warning: 350, critical: 750, baseline: 170, noise: 29 },
  cpu: { label: 'CPU', metric: 'host_cpu_percent', unit: '%', warning: 75, critical: 90, baseline: 38, noise: 9 },
  disk: { label: 'Stockage', metric: 'host_disk_used_percent', unit: '%', warning: 80, critical: 92, baseline: 65, noise: 0.3 },
  link: { label: 'Utilisation du lien', metric: 'interface_used_percent', unit: '%', warning: 75, critical: 90, baseline: 34, noise: 6 },
  loss: { label: 'Perte de paquets', metric: 'packet_loss_percent', unit: '%', warning: 2, critical: 5, baseline: 0.1, noise: 0.1 },
  queue: { label: 'File de paiement', metric: 'queue_depth', unit: 'messages', warning: 55, critical: 120, baseline: 17, noise: 5 },
  auth: { label: 'Échecs d’authentification', metric: 'auth_failed_per_minute', unit: 'év./min', warning: 12, critical: 30, baseline: 3, noise: 2 },
  agent: { label: 'Dernier résultat passif', metric: 'passive_result_code', unit: 'code', warning: 1, critical: 2, baseline: 0, noise: 0 }
};
const inventory = [
  ['mon01', '10.20.0.45', 'Siège', 'Plateforme', 'Collecteur Centreon', '', ['ping','cpu','disk']],
  ['fw01', '10.99.0.2', 'Siège', 'Réseau', 'Pare-feu PA-3410', '', ['ping','link','loss']],
  ['sw-core01', '10.99.0.11', 'Siège', 'Réseau', 'Commutateur de distribution', 'fw01', ['ping','link']],
  ['sw-stade01', '10.99.10.11', 'Stade', 'Réseau', 'Commutateur du stade', 'fw01', ['ping','link','loss']],
  ['web01', '172.16.10.10', 'Stade', 'Plateforme', 'Billetterie publique', 'sw-stade01', ['ping','http','cpu','queue']],
  ['srv-ad01', '10.20.0.10', 'Siège', 'Plateforme', 'Annuaire aurora.local', 'sw-core01', ['ping','auth']],
  ['srv-nps01', '10.20.0.11', 'Siège', 'Plateforme', 'Authentification réseau', 'sw-core01', ['ping','auth','agent']],
  ['srv-fichiers01', '10.20.0.20', 'Siège', 'Plateforme', 'Partages internes', 'sw-core01', ['ping','disk','agent']],
  ['bastion', '10.50.0.12', 'Siège', 'Réseau', 'Bastion d’administration', 'fw01', ['ping','auth']],
  ['store01', '10.40.10.21', 'Boutique', 'Service Desk', 'Terminal de vente', 'fw01', ['ping','http']],
  ['backup01', '10.20.0.50', 'Siège', 'Plateforme', 'Sauvegarde hors site', 'sw-core01', ['ping','disk','agent']],
  ['api-paris01', '10.80.1.12', 'Paris', 'Plateforme', 'Relais applicatif eu-west-3', '', ['ping','http','cpu']]
];

function hash(input) {
  let seed = 2166136261;
  for (const c of String(input)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  return seed >>> 0;
}
const noise = (key, step) => hash(key + '|' + step) / 4294967295;
const round = (n, precision = 2) => +n.toFixed(precision);
const values = dictionary => Object.values(dictionary);
function get(dictionary, key, label) {
  if (!Object.hasOwn(dictionary, key)) throw Error(label + ' introuvable : ' + key);
  return dictionary[key];
}
const svcKey = (host, service) => host + '/' + service;
const hostBy = (L, input) => values(L.hosts).find(h => h.id.toLowerCase() === String(input).toLowerCase() || h.ip === input);
function log(L, kind, source, level, message, fields = {}, time = L.now) {
  const event = { id: ++L.seq, time, kind, source, level, message, fields };
  L.ev.push(event);
  if (L.ev.length > 1800) L.ev.shift();
  return event;
}
function observe(L, kind, key, fields = {}) {
  L.observed[kind + ':' + key] = { time: L.now, ...fields };
  log(L, 'observation', 'mon01', 'info', key, { observation: kind, ...fields });
  L.ver++;
}
function periodOpen(L, period, time = L.now) {
  const p = get(L.periods, period, 'Période');
  const date = new Date((time + L.utcOffset * 3600) * 1000);
  const day = date.getUTCDay();
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  return p.days.includes(day) && minute >= p.start && minute < p.end;
}
function makeHost(row) {
  const [name, ip, site, team, label, parent, checks] = row;
  return { id: name, ip, site, team, label, parent, enabled: true, checks: [...checks], reachable: true };
}
function makeService(host, profile, name = profile) {
  const p = profiles[profile];
  return { id: svcKey(host, name), host, name, profile, enabled: true, mode: profile === 'agent' ? 'passive' : 'active',
    warning: p.warning, critical: p.critical, attempts: 3, interval: 60, retry: 30, freshness: 180, period: '24x7',
    dependency: '', hard: 'PENDING', soft: 'PENDING', count: 0, next: T0, checked: null, transitioned: null,
    history: [], flap: false, value: null, output: 'Aucun résultat', ack: null, passive: null, notified: null };
}
function hostState(L, host, seen = new Set()) {
  if (seen.has(host.id)) return 'UNKNOWN';
  if (!host.enabled) return 'DISABLED';
  seen.add(host.id);
  if (host.parent && hostState(L, get(L.hosts, host.parent, 'Parent'), seen) !== 'UP') return 'UNREACHABLE';
  return host.reachable ? 'UP' : 'DOWN';
}
// Un acquittement Centreon n'expire pas : il tombe au retour à OK (sticky) ou au premier changement d'état (non sticky).
// Le champ until n'existe que dans les anciens instantanés et reste respecté.
const ackActive = (ack, time) => !!ack && (ack.until == null || ack.until > time);
function maintenance(L, service, time = L.now) {
  return values(L.windows).find(w => w.start <= time && time < w.end && (w.target === service.id || w.target === service.host));
}
function suppression(L, s, time = L.now) {
  if (!s.enabled) return 'Contrôle désactivé';
  if (ackActive(s.ack, time)) return 'Acquitté';
  if (maintenance(L, s, time)) return 'Maintenance';
  if (s.flap) return 'Instabilité';
  if (!periodOpen(L, s.period, time)) return 'Hors période';
  if (hostState(L, L.hosts[s.host]) !== 'UP') return 'Hôte indisponible';
  const visited = new Set([s.id]);
  let parent = s.dependency;
  while (parent && !visited.has(parent)) {
    visited.add(parent);
    const dependency = L.services[parent];
    if (!dependency || !dependency.enabled) return 'Dépendance indisponible';
    if (dependency.hard !== 'OK' || hostState(L, L.hosts[dependency.host]) !== 'UP') return 'Dépendance ' + parent;
    parent = dependency.dependency;
  }
  return '';
}
function signal(L, s, time) {
  const step = Math.floor((time - T0) / 30);
  const p = profiles[s.profile];
  const wave = Math.sin(step / 19 + (hash(s.host) % 9)) * p.noise / 2;
  const variation = (noise(s.id, step) - 0.5) * p.noise;
  const condition = L.conditions[s.id] || {};
  let value = p.baseline + wave + variation + ((time >= (condition.since ?? T0)) ? (condition.delta || 0) : 0);
  if (s.profile === 'disk') value += (time - T0) / 86400 * 0.22;
  if (condition.alternate && time >= (condition.since ?? T0) && step % 2 === 0) value += condition.alternate;
  return round(Math.max(0, p.unit === '%' ? Math.min(value, 100) : value));
}
function activeResult(L, s, time, thresholds = s) {
  if (hostState(L, L.hosts[s.host]) !== 'UP') return { state: 'CRITICAL', value: null, output: 'No route to monitored host' };
  const value = signal(L, s, time);
  const state = value >= thresholds.critical ? 'CRITICAL' : value >= thresholds.warning ? 'WARNING' : 'OK';
  return { state, value, output: profiles[s.profile].label + ' ' + value + ' ' + profiles[s.profile].unit };
}
function currentResult(L, s, time = L.now) {
  if (s.mode === 'active') return activeResult(L, s, time);
  if (!s.passive || time - s.passive.time >= s.freshness) return { state: 'UNKNOWN', value: null, output: 'Aucun résultat passif frais' };
  return s.passive;
}
function recordCheck(L, s, result, time) {
  const old = s.hard;
  const same = result.state === s.soft;
  s.count = same ? Math.min(s.attempts, s.count + 1) : 1;
  s.checked = time;
  s.value = result.value;
  s.output = result.output;
  s.soft = result.state;
  if (s.soft === 'OK' || s.count >= s.attempts) s.hard = s.soft;
  s.history.push({ time, state: s.soft, value: s.value });
  if (s.history.length > 21) s.history.shift();
  const changes = s.history.slice(1).filter((x, i) => x.state !== s.history[i].state).length;
  const ratio = changes / 20;
  if (ratio >= 0.35) s.flap = true;
  if (ratio < 0.2) s.flap = false;
  if (old !== s.hard) {
    s.transitioned = time;
    if (s.hard === 'OK' || !s.ack?.sticky) s.ack = null;
    log(L, 'check', s.host, s.hard === 'OK' ? 'info' : s.hard === 'CRITICAL' ? 'error' : 'warning',
      s.name + ' ' + old + ' → ' + s.hard, { service: s.id, previous: old, state: s.hard, value: s.value, attempt: s.count, output: s.output }, time);
  }
  s.next = time + (s.hard === s.soft ? s.interval : s.retry);
}
function serviceView(L, s) {
  return { ...s, hostStatus: hostState(L, L.hosts[s.host]), suppressed: suppression(L, s), flapChanges: s.history.slice(1).filter((x, i) => x.state !== s.history[i].state).length };
}
function evaluateRules(L, time) {
  for (const rule of values(L.rules)) {
    const s = L.services[rule.target];
    const record = L.alerts[rule.id];
    const actual = s && s.hard === rule.state;
    const active = rule.enabled && actual;
    if (!active) {
      if (record && record.since !== null) {
        if (record.sent !== null) log(L, 'notification', rule.team, 'info', 'Résolution : ' + rule.id, { target: rule.target, state: 'OK', output: L.services[rule.target]?.output }, time);
        delete L.alerts[rule.id];
      }
      continue;
    }
    const a = record || (L.alerts[rule.id] = { since: time, sent: null, escalated: null });
    if (time - a.since < rule.hold || suppression(L, s, time) || !periodOpen(L, rule.period, time)) continue;
    if (a.sent === null) {
      a.sent = time;
      const contact = onCall(L,rule.team,time);
      log(L, 'notification', rule.team, 'error', 'Notification : ' + rule.id, { target: rule.target, state: rule.state, output: s.output, runbook: rule.runbook, contact:contact?.contact || null }, time);
    } else if (a.escalated === null && rule.escalate && time - a.sent >= rule.escalateAfter) {
      a.escalated = time;
      log(L, 'notification', rule.escalate, 'error', 'Escalade : ' + rule.id, { target: rule.target, state: rule.state, output: s.output, runbook: rule.runbook }, time);
    }
  }
}
function advance(L, seconds) {
  const target = L.now + number(seconds, 'Avance', 1, 86400, true);
  while (L.now < target) {
    L.now = Math.min(target, L.now + 15);
    for (const s of values(L.services)) {
      if (s.ack && !ackActive(s.ack, L.now)) s.ack = null;
      if (!s.enabled || s.next > L.now) continue;
      if (!periodOpen(L, s.period, L.now)) { s.next = L.now + s.interval; continue; }
      recordCheck(L, s, currentResult(L, s, L.now), L.now);
    }
    processTraps(L,L.now);
    evaluateRules(L, L.now);
  }
}
function thresholdPair(args, unit) {
  const max = unit === '%' ? 100 : 10000000;
  const warning = number(args.warning, 'Warning', 0, max);
  const critical = number(args.critical, 'Critical', 0, max);
  if (warning >= critical) throw Error('Warning doit être inférieur à Critical.');
  return { warning, critical };
}
function entityChain(dictionary, start, forbidden, property, label) {
  for (let cursor = start; cursor; cursor = get(dictionary, cursor, label)[property]) {
    if (cursor === forbidden) throw Error('Cette configuration créerait un cycle.');
  }
}
function networkAddress(value) {
  const ip = text(value, 'Adresse IPv4');
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || ip.split('.').some(p => +p > 255 || String(+p) !== p)) throw Error('Adresse IPv4 invalide.');
  return ip;
}
function serviceConfig(L, args) {
  const host = get(L.hosts, args.host, 'Hôte');
  const name = id(args.name);
  const key = svcKey(host.id, name);
  const profile = choose(args.profile, Object.keys(profiles), 'Profil');
  const current = L.services[key];
  const next = { ...(current || makeService(host.id, profile, name)), profile,
    ...thresholdPair(args, profiles[profile].unit),
    mode: choose(args.mode, ['active', 'passive'], 'Mode'),
    period: choose(args.period, Object.keys(L.periods), 'Période'),
    attempts: number(args.attempts, 'Tentatives', 1, 10, true),
    interval: number(args.interval, 'Intervalle', 15, 3600, true),
    retry: number(args.retry, 'Nouvelle tentative', 15, 3600, true),
    freshness: number(args.freshness, 'Fraîcheur', 30, 86400, true),
    dependency: String(args.dependency || ''),
    enabled: args.enabled !== false };
  if (next.retry > next.interval) throw Error('La nouvelle tentative doit être au plus égale à l’intervalle normal.');
  entityChain(L.services, next.dependency, key, 'dependency', 'Service parent');
  if (current && (next.mode !== current.mode || next.profile !== current.profile)) {
    Object.assign(next, { hard: 'PENDING', soft: 'PENDING', count: 0, passive: null, ack: null, history: [], flap: false,
      value: null, output: 'En attente du premier résultat', checked: null, transitioned: null });
  }
  next.next = L.now;
  L.services[key] = next;
  if (!host.checks.includes(name)) host.checks.push(name);
  return key;
}
function hostConfig(L, args) {
  const key = id(args.id).toLowerCase();
  const ip = networkAddress(args.ip);
  if (values(L.hosts).some(h => h.id !== key && h.ip === ip)) throw Error('Adresse déjà utilisée.');
  const parent = String(args.parent || '');
  entityChain(L.hosts, parent, key, 'parent', 'Hôte parent');
  L.hosts[key] = { ...(L.hosts[key] || { reachable: true, checks: [] }), id: key, ip,
    site: choose(args.site, sites, 'Site'), team: choose(args.team, teams, 'Équipe'),
    label: text(args.label, 'Description'), parent, enabled: args.enabled !== false };
  return key;
}
function parsePeriod(args) {
  const days = [...new Set(String(args.days).split(',').map(d => number(d.trim(), 'Jour', 0, 6, true)))];
  function minute(input, label, end) {
    if (!/^\d{2}:\d{2}$/.test(input)) throw Error(label + ' attend HH:MM.');
    const [h,m] = input.split(':').map(Number);
    if (h === 24 && m === 0 && end) return 1440;
    return number(h, label, 0, 23, true) * 60 + number(m, label, 0, 59, true);
  }
  const start = minute(args.start, 'Début', false), end = minute(args.end, 'Fin', true);
  if (start >= end) throw Error('La fin doit suivre le début. Scinde les plages passant minuit en deux.');
  return { label: text(args.label, 'Libellé'), days, start, end };
}
function ruleConfig(L, args) {
  const key = id(args.id);
  get(L.services, args.target, 'Service');
  const rule = { id: key, target: args.target, state: choose(args.state, states.slice(1), 'État'),
    hold: number(args.hold, 'Temporisation', 0, 3600, true), period: choose(args.period, Object.keys(L.periods), 'Période'),
    team: choose(args.team, teams, 'Destination'), escalate: choose(args.escalate || '', ['', ...teams], 'Escalade'),
    escalateAfter: number(args.escalateAfter || 0, 'Délai d’escalade', 0, 86400, true),
    runbook: text(args.runbook, 'Action à entreprendre', 360), enabled: args.enabled !== false };
  if (rule.escalate && (rule.team === rule.escalate || rule.escalateAfter < 60)) throw Error('Choisis une autre équipe et un délai d’au moins 60 secondes.');
  L.rules[key] = rule;
  delete L.alerts[key];
  return key;
}
const operations = {
  host: hostConfig,
  service: serviceConfig,
  period(L, a) { const key = id(a.id); L.periods[key] = parsePeriod(a); return key; },
  rule: ruleConfig,
  check(L, a) {
    const s = get(L.services, a.id, 'Service');
    if (!s.enabled || s.mode !== 'active') throw Error('Ce service ne peut pas être contrôlé à la demande.');
    if (s.checked === L.now) throw Error('Un contrôle a déjà été enregistré à cette seconde.');
    recordCheck(L, s, currentResult(L, s), L.now);
    evaluateRules(L, L.now);
    return s.id;
  },
  passive(L, a) {
    const s = get(L.services, a.id, 'Service');
    if (!s.enabled || s.mode !== 'passive') throw Error('Ce service n’accepte pas les résultats passifs.');
    const code = number(a.code, 'Code de sortie', 0, 3, true);
    s.passive = { time: L.now, state: states[code], value: code, output: text(a.output, 'Sortie du contrôle', 400) };
    recordCheck(L, s, s.passive, L.now);
    evaluateRules(L, L.now);
    return s.id;
  },
  ack(L, a) {
    const s = get(L.services, a.id, 'Service');
    if (!states.slice(1).includes(s.hard)) throw Error('Seul un incident confirmé peut être acquitté.');
    const until = a.duration === undefined || a.duration === '' ? null : L.now + number(a.duration, 'Durée', 60, 86400, true);
    s.ack = { text: text(a.text, 'Commentaire'), time: L.now, until, author: String(a.author || 'admin').slice(0, 40),
      sticky: a.sticky !== false, notify: a.notify === true, persistent: a.persistent !== false };
    const [host, svc] = s.id.split('/');
    log(L, 'command', 'mon01', 'info', 'ACKNOWLEDGE_SVC_PROBLEM;' + host + ';' + svc + ';' + (s.ack.sticky ? 2 : 1) + ';' + (+s.ack.notify) + ';' +
      (+s.ack.persistent) + ';' + s.ack.author + ';' + s.ack.text, { service: s.id, command: 'ACKNOWLEDGE_SVC_PROBLEM' });
    return s.id;
  },
  unack(L, a) {
    const s = get(L.services, a.id, 'Service');
    s.ack = null;
    const [host, svc] = s.id.split('/');
    log(L, 'command', 'mon01', 'info', 'REMOVE_SVC_ACKNOWLEDGEMENT;' + host + ';' + svc, { service: s.id, command: 'REMOVE_SVC_ACKNOWLEDGEMENT' });
    evaluateRules(L, L.now);
    return s.id;
  },
  window(L, a) {
    if (!Object.hasOwn(L.services, a.target) && !Object.hasOwn(L.hosts, a.target)) throw Error('Cible inconnue.');
    const start = L.now + number(a.delay, 'Délai', 0, 86400, true);
    const end = start + number(a.duration, 'Durée', 60, 86400, true);
    const key = 'maintenance-' + (L.seq + 1);
    L.windows[key] = { id: key, target: a.target, start, end, reason: text(a.reason, 'Motif'), author: String(a.author || 'admin').slice(0, 40), fixed: a.fixed !== false };
    const [host, svc] = a.target.split('/');
    log(L, 'command', 'mon01', 'info', (svc ? 'SCHEDULE_SVC_DOWNTIME;' + host + ';' + svc : 'SCHEDULE_HOST_DOWNTIME;' + host) + ';' + start + ';' + end + ';' +
      (L.windows[key].fixed ? 1 : 0) + ';0;' + (end - start) + ';' + L.windows[key].author + ';' + L.windows[key].reason, { target: a.target, command: 'SCHEDULE_DOWNTIME' });
    return key;
  },
  cancelWindow(L, a) { get(L.windows, a.id, 'Maintenance'); delete L.windows[a.id]; return a.id; },
  time(L, a) { advance(L, a.seconds); return L.now; },
  snmp(L, a) {
    const host = get(L.hosts, a.host, 'Hôte');
    const version = choose(a.version, ['2c', '3'], 'Version SNMP');
    if (!L.snmp[host.id]) throw Error('Aucun agent SNMP sur cet équipement.');
    const profile = L.snmp[host.id];
    profile.pollVersion = version;
    return host.id;
  },
  collector(L, a) {
    const host = get(L.hosts, a.host, 'Hôte');
    const c = get(L.collectors, host.id, 'Exportateur de flux');
    const protocol = choose(a.protocol, ['NetFlow v9', 'IPFIX', 'sFlow'], 'Protocole');
    const sampling = number(a.sampling, 'Échantillonnage', 1, 8192, true);
    Object.assign(c, { protocol, sampling, enabled: a.enabled !== false, configuredAt: L.now });
    return host.id;
  },
  target(L, a) {
    get(L.hosts, a.host, 'Hôte');
    const port = number(a.port, 'Port', 1, 65535, true);
    const job = id(a.job);
    const key = a.host + ':' + port;
    const interval = number(a.interval, 'Intervalle', 15, 300, true);
    const path = text(a.path, 'Chemin');
    if (!/^\/[a-zA-Z0-9_/-]*$/.test(path)) throw Error('Chemin HTTP invalide.');
    const target = { id: key, host: a.host, port, job, interval, path, enabled: a.enabled !== false };
    const history = L.targetHistory[key] || (L.targetHistory[key]=[]);
    const seed = a.seed === true && !history.length;
    const time = seed ? T0-90*86400 : L.now;
    if (history.at(-1)?.time===time) history.pop();
    history.push({time,...target});
    L.targets[key] = target;
    return key;
  },
  slo(L, a) {
    const key = id(a.id);
    get(L.hosts, a.host, 'Hôte');
    const next = { id: key, host: a.host, title: text(a.title, 'Libellé'), goal: number(a.goal, 'Objectif (%)', 50, 99.999),
      window: number(a.window, 'Fenêtre (jours)', 1, 90, true), type: choose(a.type, ['success', 'latency'], 'Indicateur'),
      limit: number(a.limit || 0.5, 'Limite (s)', 0.001, 15), owner: choose(a.owner, teams, 'Équipe') };
    L.slos[key] = next;
    return key;
  },
  dashboard(L, a) {
    const key = id(a.id);
    const audience = choose(a.audience, ['operations', 'direction'], 'Public');
    const panels = [...new Set(a.panels || [])];
    if (!panels.length || panels.some(p => !dashboardPanels[p])) throw Error('Sélectionne au moins un panneau valable.');
    L.boards[key] = { id: key, title: text(a.title, 'Titre du tableau'), audience, panels,
      horizon: number(a.horizon, 'Fenêtre (heures)', 1, 720, true) };
    return key;
  },
  trapRoute, trapReceive, incidentOpen, incidentUpdate, incidentClose, rotationConfig, counterCapture, counterReset,
  note(L, a) {
    const key = id(a.id);
    L.notes[key] = { id: key, topic: choose(a.topic, ['investigation','capacity','handoff'], 'Catégorie'),
      title: text(a.title, 'Titre'), body: text(a.body, 'Contenu', 1800), updated: L.now };
    return key;
  }
};
function act(L, op, args, actor = 'console') {
  const method = get(operations, op, 'Action');
  const result = method(L, args);
  log(L, 'audit', actor, 'info', op + ' · ' + result, { op, target: result });
  L.ver++;
  return result;
}
const scalarOids = [
  ['SNMPv2-MIB::sysDescr.0', '1.3.6.1.2.1.1.1.0', 'STRING', h => h.id === 'fw01' ? 'Palo Alto Networks PA-3400 series firewall' :
    'Cisco IOS Software [Dublin], Catalyst L3 Switch Software (CAT9K_IOSXE), Version 17.12.4, RELEASE SOFTWARE (fc1)'],
  ['SNMPv2-MIB::sysObjectID.0', '1.3.6.1.2.1.1.2.0', 'OID', h => h.id === 'fw01' ? '.1.3.6.1.4.1.25461.2.3.52' : '.1.3.6.1.4.1.9.1.2494'],
  ['DISMAN-EVENT-MIB::sysUpTimeInstance', '1.3.6.1.2.1.1.3.0', 'Timeticks', (h,L) => '(' + (8640000 + (L.now - T0) * 100) + ')'],
  ['SNMPv2-MIB::sysName.0', '1.3.6.1.2.1.1.5.0', 'STRING', h => h.id + '.aurora.local'],
  ['IF-MIB::ifNumber.0', '1.3.6.1.2.1.2.1.0', 'INTEGER', (h,L) => L.snmp[h.id].interfaces.length]
];
const columns = [
  ['ifIndex','1.3.6.1.2.1.2.2.1.1','INTEGER', i => i.index],
  ['ifDescr','1.3.6.1.2.1.2.2.1.2','STRING', i => i.name],
  ['ifSpeed','1.3.6.1.2.1.2.2.1.5','Gauge32', i => Math.min(i.speed, 4294967295)],
  ['ifAdminStatus','1.3.6.1.2.1.2.2.1.7','INTEGER', i => i.admin ? 'up(1)' : 'down(2)'],
  ['ifOperStatus','1.3.6.1.2.1.2.2.1.8','INTEGER', i => i.oper ? 'up(1)' : 'down(2)'],
  ['ifInOctets','1.3.6.1.2.1.2.2.1.10','Counter32', i => i.inOctets % 4294967296],
  ['ifInErrors','1.3.6.1.2.1.2.2.1.14','Counter32', i => i.errors],
  ['ifOutOctets','1.3.6.1.2.1.2.2.1.16','Counter32', i => i.outOctets % 4294967296],
  ['ifName','1.3.6.1.2.1.31.1.1.1.1','STRING', i => i.name],
  ['ifHCInOctets','1.3.6.1.2.1.31.1.1.1.6','Counter64', i => i.inOctets],
  ['ifHCOutOctets','1.3.6.1.2.1.31.1.1.1.10','Counter64', i => i.outOctets],
  ['ifHighSpeed','1.3.6.1.2.1.31.1.1.1.15','Gauge32', i => i.speed / 1000000],
  ['ifAlias','1.3.6.1.2.1.31.1.1.1.18','STRING', i => i.alias],
  ['ifCounterDiscontinuityTime','1.3.6.1.2.1.31.1.1.1.19','Timeticks', i => i.discontinuity]
];
const oidAliases = { 'system': '1.3.6.1.2.1.1', 'interfaces': '1.3.6.1.2.1.2', 'ifTable': '1.3.6.1.2.1.2.2',
  'ifXTable': '1.3.6.1.2.1.31.1.1', sysUpTime: '1.3.6.1.2.1.1.3', sysName: '1.3.6.1.2.1.1.5' };
for (const [symbol, oid] of scalarOids) {
  const name = symbol.split('::')[1];
  oidAliases[name] = oid;
  if (name.endsWith('.0')) oidAliases[name.slice(0, -2)] = oid.slice(0, -2);
}
for (const [name, oid] of columns) oidAliases[name] = oid;
function resolveOid(input) {
  const bare = String(input).replace(/^\./, '').replace(/^[\w-]+::/, '');
  if (/^\d+(\.\d+)*$/.test(bare)) return bare;
  const [name, ...suffix] = bare.split('.');
  if (!Object.hasOwn(oidAliases, name)) throw Error(input + ': Unknown Object Identifier');
  return [oidAliases[name], ...suffix].join('.');
}
function oidCompare(a, b) {
  const aa = a.split('.').map(Number), bb = b.split('.').map(Number);
  for (let i = 0; i < Math.min(aa.length, bb.length); i++) if (aa[i] !== bb[i]) return aa[i] - bb[i];
  return aa.length - bb.length;
}
function interfaces(L, host, at = L.now) {
  const agent = get(L.snmp, host, 'Agent SNMP');
  const s = L.services[svcKey(host, 'link')];
  return agent.interfaces.map(i => {
    const now = Math.max(0, at - T0 + 86400);
    const utilisation = (s ? signal(L, s, at) : 15) / 100 / i.index;
    const base = i.speed / 8 * profiles.link.baseline / 100 / i.index;
    const activeSince = Math.max(0, (L.conditions[s?.id]?.since ?? T0) - T0 + 86400);
    const before = Math.min(now, activeSince);
    const after = now - before;
    const currentRate = i.speed / 8 * Math.max(0, Math.min(1, (profiles.link.baseline + (L.conditions[s?.id]?.delta || 0)) / 100 / i.index));
    const reset = (L.counterEvents?.[host] || []).filter(t=>t<=at).at(-1);
    const resetAge = reset == null ? 0 : Math.max(0, reset - T0 + 86400);
    const resetBefore = Math.min(before, resetAge);
    const resetAfter = Math.max(0, resetAge - activeSince);
    const adjusted = base * (before-resetBefore) + currentRate * (after-resetAfter);
    return { ...i, utilisation: round(utilisation * 100), inOctets: Math.floor(adjusted), outOctets: Math.floor(adjusted * 0.64),
      errors: Math.floor((now-resetAge) / (i.index === 1 ? 900 : 2700)), discontinuity: reset == null ? 0 : (reset - T0 + 86400) * 100 };
  });
}
function snmpRows(L, host) {
  const h = get(L.hosts, host, 'Hôte');
  return scalarOids.map(([name, oid, type, fn]) => ({ name, oid, type, value: fn(h, L) }))
    .concat(columns.flatMap(([symbol, oid, type, fn]) => interfaces(L, host).map(i => ({
      name: 'IF-MIB::' + symbol + '.' + i.index, oid: oid + '.' + i.index, type, value: fn(i)
    })))).sort((a,b) => oidCompare(a.oid, b.oid));
}
function snmpQuery(L, host, opts) {
  const h = hostBy(L, host);
  const agent = h && L.snmp[h.id];
  if (!agent || hostState(L, h) !== 'UP') throw Error('Timeout: No Response from ' + host);
  if (opts.version === '2c') {
    if (!agent.v2 || opts.community !== 'aurora-read-lab') throw Error('Timeout: No Response from ' + host);
  } else {
    if (opts.user !== 'mon-read') throw Error('Unknown user name');
    if (opts.level !== 'authPriv') throw Error('Unsupported security level');
    if (!['SHA','SHA-256'].includes(opts.auth) || opts.priv !== 'AES') throw Error('Authentication failure (incorrect protocol)');
    if (opts.authKey !== 'atelier-auth' || opts.privKey !== 'atelier-priv') throw Error('Authentication failure (incorrect password, community or key)');
  }
  const rows = snmpRows(L, h.id);
  const oid = resolveOid(opts.oid);
  const result = opts.walk ? rows.filter(r => r.oid.startsWith(oid + '.')) : rows.filter(r => r.oid === oid);
  if (result.length) observe(L, 'snmp', h.id + '/' + opts.version + '/' + oid, { host: h.id, version: opts.version, oid, count: result.length });
  return result;
}

const definitions = {
  up: ['gauge', 'Succès du dernier scrape'],
  node_cpu_seconds_total: ['counter', 'Secondes CPU cumulées par mode'],
  node_filesystem_size_bytes: ['gauge', 'Taille du système de fichiers'],
  node_filesystem_avail_bytes: ['gauge', 'Octets disponibles sur le système de fichiers'],
  http_requests_total: ['counter', 'Requêtes HTTP par code de réponse'],
  http_request_duration_seconds_bucket: ['counter', 'Observations cumulées sous une borne de latence'],
  http_request_duration_seconds_count: ['counter', 'Nombre total d’observations'],
  http_request_duration_seconds_sum: ['counter', 'Somme des durées observées, en secondes'],
  queue_depth: ['gauge', 'Messages en attente'],
  probe_success: ['gauge', 'Résultat du parcours synthétique']
};
function endpoint(L, host, port, path) {
  const h = get(L.hosts, host, 'Hôte');
  if (hostState(L, h) !== 'UP') return { status: 0, kind: '' };
  const ports = L.endpoints[host] || {};
  if (!ports[port]) return { status: 0, kind: '' };
  if (path !== '/metrics') return { status: 404, kind: '' };
  return { status: 200, kind: ports[port] };
}
function httpProfile(L, host, at) {
  const s = L.services[svcKey(host, 'http')];
  const elapsed = Math.max(0, at - T0 + 86400 * 100);
  const anomaly = L.conditions[svcKey(host, 'http')] || {};
  const duration = Math.max(0, at - (anomaly.since ?? T0));
  const recent = anomaly.delta ? duration : 0;
  const ratio = anomaly.errorRatio || 0.027;
  const all = Math.floor(elapsed * 19 + Math.max(0, recent) * 12);
  const failed = Math.floor(elapsed * 0.019 + Math.max(0, recent) * 31 * ratio);
  const latency = s ? signal(L, s, at) / 1000 : 0.12;
  return { all, failed, elapsed, recent, latency, success: 1 - failed / Math.max(1, all) };
}
function httpBuckets(p) {
  const profile = [['0.1',0.08],['0.25',0.58],['0.5',0.97],['1',0.995],['2.5',1],['+Inf',1]];
  const incident = [0.02,0.12,0.55,0.88,0.995,1];
  return profile.map(([le, fraction], index) => {
    const baseline = p.elapsed * 19;
    const good = (p.all - p.recent * 31);
    return [le, Math.floor(Math.max(0, Math.min(good, baseline)) * fraction + Math.max(0, p.recent * 31) * incident[index])];
  }).map(([le,n]) => [le, le === '+Inf' ? p.all : n]);
}
function samplesAt(L, target, at) {
  const result = [];
  const labels = { instance: target.id, job: target.job };
  const add = (name, value, extra = {}) => result.push({ name, labels: { ...labels, ...extra }, value: round(value, 6) });
  const reply = endpoint(L, target.host, target.port, target.path);
  add('up', reply.status === 200 ? 1 : 0);
  if (reply.status !== 200) return result;
  const elapsed = Math.max(0, at - T0 + 86400);
  if (reply.kind === 'node') {
    const disk = L.services[svcKey(target.host, 'disk')];
    const size = 800 * 1024 ** 3;
    const used = disk ? signal(L, disk, at) / 100 : 0.52;
    add('node_filesystem_size_bytes', size, { mountpoint: '/' });
    add('node_filesystem_avail_bytes', size * (1 - used), { mountpoint: '/' });
    for (let cpu = 0; cpu < 4; cpu++) {
      const idle = 0.67 - cpu * 0.03;
      add('node_cpu_seconds_total', elapsed * idle, { cpu: String(cpu), mode: 'idle' });
      add('node_cpu_seconds_total', elapsed * (1 - idle) * 0.82, { cpu: String(cpu), mode: 'user' });
      add('node_cpu_seconds_total', elapsed * (1 - idle) * 0.18, { cpu: String(cpu), mode: 'system' });
    }
  }
  if (reply.kind === 'app') {
    const p = httpProfile(L, target.host, at);
    add('http_requests_total', p.all - p.failed, { status: '200', route: '/billets' });
    add('http_requests_total', p.failed, { status: '503', route: '/billets' });
    for (const [le, value] of httpBuckets(p)) add('http_request_duration_seconds_bucket', value, { le, route: '/billets' });
    add('http_request_duration_seconds_count', p.all, { route: '/billets' });
    add('http_request_duration_seconds_sum', p.elapsed * 19 * 0.19 + p.recent * 12 * 0.57, { route: '/billets' });
    const q = L.services[svcKey(target.host, 'queue')];
    if (q) add('queue_depth', signal(L, q, at));
    add('probe_success', p.latency < 0.75 ? 1 : 0);
  }
  return result;
}
const labelString = labels => Object.entries(labels).map(([k,v]) => k + '=' + JSON.stringify(v)).join(',');
function exposition(L, host, port, path) {
  const e = endpoint(L, host, port, path);
  if (e.status !== 200) return { status: e.status, body: '' };
  const rows = samplesAt(L, { id: host + ':' + port, host, port, path, job: 'direct' }, L.now).filter(s => s.name !== 'up');
  const announced = new Set();
  const out = [];
  for (const row of rows) {
    const { instance, job, ...labels } = row.labels;
    const base = row.name.startsWith('http_request_duration_seconds_') ? 'http_request_duration_seconds' : row.name;
    if (!announced.has(base)) {
      announced.add(base);
      const [type, help] = definitions[row.name];
      out.push('# HELP ' + base + ' ' + (base === row.name ? help : 'Durées des requêtes HTTP'), '# TYPE ' + base + ' ' + (base === row.name ? type : 'histogram'));
    }
    out.push(row.name + (Object.keys(labels).length ? '{' + labelString(labels) + '}' : '') + ' ' + row.value);
  }
  return { status: 200, body: out.join('\n') + '\n' };
}

// Le parseur conserve la distinction scalaire/vecteur et refuse les constructions hors du sous-ensemble.
function tokenizeProm(source) {
  const tokens = [];
  const re = /\s+|"(?:[^"\\]|\\.)*"|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[a-zA-Z_:][a-zA-Z_0-9:]*|=~|!~|!=|==|>=|<=|[(){},\[\]+*/%\-<>=]/gy;
  for (let i = 0; i < source.length;) {
    re.lastIndex = i;
    const match = re.exec(source);
    if (!match) throw Error('parse error: unexpected character at position ' + (i + 1));
    if (match[0].trim()) tokens.push(match[0]);
    i = re.lastIndex;
  }
  return tokens;
}
function parseProm(input) {
  const tokens = tokenizeProm(text(input, 'Expression PromQL', 500));
  let index = 0;
  const peek = () => tokens[index];
  const pop = () => tokens[index++];
  const accept = value => peek() === value && (++index > 0);
  const need = value => { if (!accept(value)) throw Error('parse error: expected ' + value + ', got ' + (peek() || 'EOF')); };
  const identifier = () => {
    const value = pop();
    if (!value || !/^[a-zA-Z_:][a-zA-Z_0-9:]*$/.test(value)) throw Error('parse error: expected identifier');
    return value;
  };
  const precedence = { '==':1, '!=':1, '>':1, '<':1, '>=':1, '<=':1, '+':2, '-':2, '*':3, '/':3, '%':3 };
  function group() {
    const labels = [];
    need('(');
    if (!accept(')')) {
      do { labels.push(identifier()); } while (accept(',') && peek() !== ')');
      need(')');
    }
    return labels;
  }
  function primary(depth) {
    if (depth > 30) throw Error('parse error: expression nested too deeply');
    if (accept('(')) { const body = expression(0, depth + 1); need(')'); return body; }
    if (accept('-')) return { kind: 'binary', op: '*', a: { kind: 'number', value: -1 }, b: primary(depth + 1) };
    if (/^\d/.test(peek() || '')) return { kind: 'number', value: Number(pop()) };
    const name = peek() === '{' ? '' : identifier();
    let grouping = null;
    if (['by','without'].includes(peek())) grouping = { mode: pop(), labels: group() };
    if (accept('(')) {
      const args = [];
      if (!accept(')')) {
        do { args.push(expression(0, depth + 1)); } while (accept(','));
        need(')');
      }
      if (!grouping && ['by','without'].includes(peek())) grouping = { mode: pop(), labels: group() };
      return { kind: 'call', name, args, grouping };
    }
    if (grouping) throw Error('parse error: missing aggregation expression');
    const filters = [];
    if (accept('{') && !accept('}')) {
      do {
        const label = identifier(), operator = pop();
        if (!['=','!=','=~','!~'].includes(operator)) throw Error('parse error: expected label matching operator');
        const literal = pop();
        if (!literal || !literal.startsWith('"')) throw Error('parse error: label value must be quoted');
        const value = JSON.parse(literal);
        if (operator.endsWith('~') && (value.length > 100 || /[(){}\\]/.test(value))) throw Error('parse error: expression régulière hors du sous-ensemble simulé');
        filters.push({ label, operator, value });
      } while (accept(',') && peek() !== '}');
      need('}');
    }
    if (!name && !filters.length) throw Error('parse error: empty selector');
    let range = null;
    if (accept('[')) {
      const duration = Number(pop()), unit = pop();
      const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[unit];
      if (!multiplier || !Number.isInteger(duration)) throw Error('parse error: invalid duration');
      range = number(duration * multiplier, 'Fenêtre', 1, 86400, true);
      need(']');
    }
    return { kind: 'selector', name, filters, range };
  }
  function expression(min, depth) {
    let a = primary(depth);
    while (precedence[peek()] >= min) {
      const op = pop();
      const bool = ['==','!=','>','<','>=','<='].includes(op) && accept('bool');
      a = { kind: 'binary', op, bool, a, b: expression(precedence[op] + 1, depth + 1) };
    }
    return a;
  }
  const tree = expression(1, 0);
  if (peek()) throw Error('parse error: unexpected ' + peek());
  return tree;
}
function matches(sample, f) {
  const value = f.label === '__name__' ? sample.name : (sample.labels[f.label] || '');
  if (f.operator === '=') return value === f.value;
  if (f.operator === '!=') return value !== f.value;
  const test = new RegExp('^(?:' + f.value + ')$').test(value);
  return f.operator === '=~' ? test : !test;
}
function selectorData(L, s, when) {
  if (!s.name && s.filters.every(f => matches({ labels: {}, name: '' }, f))) throw Error('parse error: vector selector must contain at least one non-empty matcher');
  const rows = [];
  for (const target of values(L.targets)) {
    const history = (L.targetHistory[target.id] || [{...target,time:T0-90*86400}]).filter(t=>t.time<=when);
    const effective = history.at(-1);
    if (!effective) continue;
    const select = (config, at) => samplesAt(L, config, at).filter(x => (!s.name || s.name === x.name) && s.filters.every(f => matches(x, f)));
    const scrapeTime = (config,end) => config.time + Math.floor((end-config.time)/config.interval)*config.interval;
    if (!s.range) {
      if (effective.enabled) rows.push(...select(effective,scrapeTime(effective,when)));
      continue;
    }
    const group = new Map(), lower=when-s.range;
    for (let i=0;i<history.length;i++) {
      const config=history[i], next=history[i+1];
      if (!config.enabled) continue;
      const end=next?Math.min(next.time-1,when):when;
      for (let time=scrapeTime(config,end);time>lower&&time>=config.time;time-=config.interval) {
        for (const sample of select(config,time)) {
          const key=sample.name+labelString(sample.labels);
          if (!group.has(key)) group.set(key,{name:sample.name,labels:sample.labels,points:[]});
          group.get(key).points.push([time,sample.value]);
        }
      }
    }
    for (const row of group.values()) row.points.sort((left,right)=>left[0]-right[0]);
    rows.push(...group.values());
  }
  return { kind: s.range ? 'matrix' : 'vector', rows };
}
const vector = rows => ({ kind: 'vector', rows });
const scalar = value => ({ kind: 'scalar', value });
const item = (value, labels = {}, name = '') => ({ labels, name, value });
const sortedLabels = labels => labelString(Object.fromEntries(Object.entries(labels).sort(([a],[b]) => a.localeCompare(b))));
function counterChange(points, counter) {
  let delta = 0;
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1][1], current = points[i][1];
    delta += counter && current < previous ? current : current - previous;
  }
  return delta;
}
function counterFunction(n, row, end, range) {
  const pts = row.points;
  if (pts.length < 2) return null;
  const first = pts[0], last = pts[pts.length - 1];
  if (n === 'irate') {
    const endPoints = pts.slice(-2);
    return counterChange(endPoints, true) / (endPoints[1][0] - endPoints[0][0]);
  }
  const counter = n !== 'delta';
  const span = last[0] - first[0];
  const average = span / (pts.length - 1);
  const change = counterChange(pts, counter);
  let startGap = first[0] - (end - range);
  const endGap = end - last[0];
  if (counter && change > 0 && first[1] >= 0) startGap = Math.min(startGap, span * first[1] / change);
  const extra = gap => gap >= average * 1.1 ? average / 2 : gap;
  const result = change * (span + extra(startGap) + extra(endGap)) / span;
  return n === 'rate' ? result / range : result;
}
const aggregators = {
  sum: a => a.reduce((x,y) => x+y, 0), avg: a => aggregators.sum(a) / a.length,
  min: a => Math.min(...a), max: a => Math.max(...a), count: a => a.length, group: () => 1,
  stddev: a => Math.sqrt(aggregators.avg(a.map(x => (x - aggregators.avg(a)) ** 2)))
};
function groupVector(rows, grouping) {
  const group = new Map();
  for (const sample of rows) {
    const labels = !grouping ? {} : Object.fromEntries(Object.entries(sample.labels).filter(([label]) =>
      grouping.labels.includes(label) === (grouping.mode === 'by')));
    const key = sortedLabels(labels);
    if (!group.has(key)) group.set(key, { labels, members: [] });
    group.get(key).members.push(sample);
  }
  return [...group.values()];
}
function quantile(q, buckets) {
  if (q < 0) return -Infinity;
  if (q > 1) return Infinity;
  const byBound = new Map();
  for (const [bound, value] of buckets) byBound.set(bound, (byBound.get(bound) || 0) + value);
  const sorted = [...byBound].sort((a,b) => a[0] - b[0]);
  if (sorted.length < 2 || sorted.at(-1)[0] !== Infinity) return NaN;
  let previous = 0;
  for (const b of sorted) { b[1] = Math.max(previous, b[1]); previous = b[1]; }
  if (!previous) return NaN;
  const rank = q * previous;
  const index = sorted.findIndex(b => b[1] >= rank);
  if (index >= sorted.length - 1) return sorted.at(-2)[0];
  const [upper, total] = sorted[index];
  if (index === 0 && upper <= 0) return upper;
  const [lower, count] = sorted[index - 1] || [0, 0];
  return total === count ? lower : lower + (upper - lower) * (rank - count) / (total - count);
}
const math = {
  '+': (a,b) => a+b, '-': (a,b) => a-b, '*': (a,b) => a*b, '/': (a,b) => a/b, '%': (a,b) => a%b,
  '==': (a,b) => a===b, '!=': (a,b) => a!==b, '>': (a,b) => a>b, '<': (a,b) => a<b, '>=': (a,b) => a>=b, '<=': (a,b) => a<=b
};
function evaluateProm(L, node, when) {
  if (node.kind === 'number') return scalar(node.value);
  if (node.kind === 'selector') return selectorData(L, node, when);
  if (node.kind === 'binary') {
    const a = evaluateProm(L, node.a, when), b = evaluateProm(L, node.b, when);
    if ([a.kind,b.kind].includes('matrix')) throw Error('parse error: binary expression requires scalar or instant vector');
    const comparison = ['==','!=','>','<','>=','<='].includes(node.op);
    const op = math[node.op];
    if (a.kind === 'scalar' && b.kind === 'scalar') {
      if (comparison && !node.bool) throw Error('parse error: scalar comparison requires bool');
      return scalar(+op(a.value,b.value));
    }
    const lhs = a.kind === 'vector' ? a.rows : b.rows;
    const rhs = a.kind === 'vector' && b.kind === 'vector' ? b.rows : [];
    const key = row => sortedLabels(row.labels);
    for (const rows of [lhs,rhs]) {
      if (a.kind === 'vector' && b.kind === 'vector' && new Set(rows.map(key)).size !== rows.length) throw Error('many-to-many matching not allowed');
    }
    const right = new Map(rhs.map(row => [key(row), row]));
    const out = [];
    for (const row of lhs) {
      const v1 = a.kind === 'scalar' ? a.value : row.value;
      const v2 = b.kind === 'scalar' ? b.value : a.kind === 'scalar' ? row.value : right.get(key(row))?.value;
      if (v2 === undefined) continue;
      const value = op(v1, v2);
      if (comparison && !node.bool) { if (value) out.push(row); }
      else out.push(item(+value, row.labels));
    }
    return vector(out);
  }
  const { name, args, grouping } = node;
  const data = args.map(a => evaluateProm(L, a, when));
  function types(...expected) {
    if (data.length !== expected.length || data.some((d, i) => d.kind !== expected[i])) throw Error('parse error: ' + name + ' attend ' + expected.join(', '));
  }
  if (Object.hasOwn(aggregators, name)) {
    types('vector');
    return vector(groupVector(data[0].rows, grouping).map(g => item(aggregators[name](g.members.map(s => s.value)), g.labels)));
  }
  if (['topk','bottomk'].includes(name)) {
    types('scalar','vector');
    const n = Math.max(0, Math.trunc(data[0].value));
    const direction = name === 'topk' ? -1 : 1;
    return vector(groupVector(data[1].rows, grouping).flatMap(g => g.members.sort((a,b) => direction * (a.value - b.value)).slice(0,n)));
  }
  if (grouping) throw Error('parse error: grouping applies to aggregation operators');
  if (['rate','irate','increase','delta','resets','changes','avg_over_time','max_over_time','min_over_time','count_over_time','last_over_time','sum_over_time'].includes(name)) {
    types('matrix');
    const reducers = { avg_over_time: aggregators.avg, max_over_time: aggregators.max, min_over_time: aggregators.min,
      count_over_time: aggregators.count, last_over_time: values => values.at(-1), sum_over_time: aggregators.sum };
    return vector(data[0].rows.flatMap(row => {
      const pts = row.points;
      let value;
      if (Object.hasOwn(reducers, name)) value = reducers[name](pts.map(p => p[1]));
      else if (name === 'resets') value = pts.slice(1).filter((p,i) => p[1] < pts[i][1]).length;
      else if (name === 'changes') value = pts.slice(1).filter((p,i) => p[1] !== pts[i][1]).length;
      else value = counterFunction(name, row, when, args[0].range);
      return value === null ? [] : [item(value, row.labels)];
    }));
  }
  if (name === 'histogram_quantile') {
    types('scalar','vector');
    const bucket = data[1].rows.filter(row => row.labels.le !== undefined);
    return vector(groupVector(bucket, { mode: 'without', labels: ['le'] }).map(g =>
      item(quantile(data[0].value, g.members.map(r => [r.labels.le === '+Inf' ? Infinity : +r.labels.le,r.value])), g.labels)));
  }
  if (name === 'absent') {
    types('vector');
    const labels = Object.fromEntries((args[0].filters || []).filter(f => f.operator === '=' && f.label !== '__name__').map(f => [f.label, f.value]));
    return vector(data[0].rows.length ? [] : [item(1, labels)]);
  }
  if (name === 'vector') { types('scalar'); return vector([item(data[0].value)]); }
  if (name === 'scalar') { types('vector'); return scalar(data[0].rows.length === 1 ? data[0].rows[0].value : NaN); }
  if (name === 'time') { types(); return scalar(when); }
  const unary = { abs: Math.abs, sqrt: Math.sqrt, ceil: Math.ceil, floor: Math.floor, ln: Math.log };
  if (Object.hasOwn(unary, name)) { types('vector'); return vector(data[0].rows.map(r => item(unary[name](r.value), r.labels))); }
  throw Error('parse error: unknown function with name ' + JSON.stringify(name));
}
function promQuery(L, expression, opts = {}) {
  const parsed = parseProm(expression);
  const end = opts.end ?? L.now;
  if (!opts.start && opts.start !== 0) return evaluateProm(L, parsed, end);
  const step = number(opts.step, 'Pas', 1, 86400, true);
  if (end < opts.start || (end - opts.start) / step > 240) throw Error('La plage doit couvrir au plus 241 points.');
  const series = new Map();
  for (let when = opts.start; when <= end; when += step) {
    const result = evaluateProm(L, parsed, when);
    if (result.kind === 'matrix') throw Error('invalid expression type "range vector" for range query');
    for (const row of result.kind === 'scalar' ? [item(result.value)] : result.rows) {
      const key = row.name + sortedLabels(row.labels);
      if (!series.has(key)) series.set(key, { name: row.name, labels: row.labels, points: [] });
      series.get(key).points.push([when,row.value]);
    }
  }
  return { kind: 'matrix', rows: [...series.values()] };
}
function promJSON(result, when) {
  const metric = r => ({ ...(r.name ? { __name__: r.name } : {}), ...r.labels });
  const value = ([t,n]) => [t,String(n)];
  const resultType = result.kind;
  return { status: 'success', data: { resultType, result: resultType === 'scalar' ? value([when,result.value]) :
    result.rows.map(r => resultType === 'vector' ? { metric: metric(r), value: value([when,r.value]) } :
      { metric: metric(r), values: r.points.map(value) }) } };
}

const conversations = [
  ['10.20.0.50','198.51.100.40',6,443,'Sauvegarde hors site','backup'],
  ['172.16.10.10','198.51.100.75',6,443,'Prestataire de paiement','payment'],
  ['10.10.1.42','10.20.0.20',6,445,'Partage de fichiers','files'],
  ['10.20.0.45','10.99.0.2',17,161,'Collecte SNMP','snmp'],
  ['10.10.2.31','10.20.0.10',17,53,'Résolution DNS','dns'],
  ['10.40.10.21','10.80.1.12',6,443,'Point de vente','store'],
  ['10.30.0.21','203.0.113.180',6,443,'Portail invités','guest']
];
function flowRecords(L, opts = {}) {
  const end = opts.end ?? L.now;
  const start = opts.start ?? (end - 900);
  if (start >= end || end - start > 86400) throw Error('La période des flux doit être comprise entre 1 seconde et 24 heures.');
  const collectors = values(L.collectors).filter(c => c.enabled && (!opts.exporter || c.host === opts.exporter) && (!opts.protocol || c.protocol === opts.protocol));
  const records = [];
  const last = Math.floor(end / 60) * 60;
  for (const exporter of collectors) {
    if (hostState(L, L.hosts[exporter.host]) !== 'UP') continue;
    for (let t = last; t > start; t -= 60) {
      for (let j = 0; j < conversations.length; j++) {
        const [src,dst,proto,dport,app,group] = conversations[j];
        const seed = noise(exporter.host + ':' + group, t / 60);
        const overlap = Math.min(60, t - start);
        const condition = L.conditions['fw01/link'];
        const spike = group === 'backup' && t >= (condition?.since ?? Infinity) && condition?.delta > 25;
        const offered = (seed * 0.8 + 0.4) * overlap * (spike ? 48000000 : group === 'snmp' || group === 'dns' ? 3500 : 520000 + j * 74000);
        const sample = exporter.sampling;
        const estimate = Math.floor(offered / 850 / sample);
        if (!estimate) continue;
        const packets = estimate * sample;
        records.push({ time: t, exporter: exporter.host, protocol: exporter.protocol, sample, src, dst, proto,
          sport: 41000 + Math.floor(seed * 21000), dport, app, group, observedPackets: estimate, packets, bytes: packets * 850,
          interface: j % 3 + 1, direction: j % 2 ? 'in' : 'out' });
      }
    }
  }
  return records.filter(r =>
    (!opts.search || [r.src,r.dst,r.app,r.group].some(v => v.toLowerCase().includes(String(opts.search).toLowerCase()))) &&
    (!opts.transport || r.proto === +opts.transport) && (!opts.direction || opts.direction === r.direction) &&
    (!opts.port || r.dport === +opts.port));
}
function topTalkers(records, by = 'src', order = 'bytes') {
  choose(by, ['src','dst','app','conversation','exporter'], 'Regroupement');
  choose(order, ['bytes','packets','records'], 'Tri');
  const group = new Map();
  for (const r of records) {
    const key = by === 'conversation' ? r.src + ' → ' + r.dst : r[by];
    if (!group.has(key)) group.set(key, { key, bytes: 0, packets: 0, records: 0, sampled: false, exporters: [] });
    const g = group.get(key);
    g.bytes += r.bytes; g.packets += r.packets; g.records++;
    g.sampled ||= r.sample > 1;
    if (!g.exporters.includes(r.exporter)) g.exporters.push(r.exporter);
  }
  return [...group.values()].sort((a,b) => b[order] - a[order] || a.key.localeCompare(b.key));
}
function logSearch(L, filters = {}) {
  const term = String(filters.search || '').toLocaleLowerCase('fr');
  return L.ev.filter(e => (filters.start === undefined || e.time >= filters.start) && (filters.end === undefined || e.time <= filters.end) &&
    (!filters.kind || filters.kind === e.kind) && (!filters.level || filters.level === e.level) &&
    (!filters.source || filters.source === e.source) && (!term || [e.message,e.source,JSON.stringify(e.fields)].join(' ').toLocaleLowerCase('fr').includes(term)))
    .sort((a,b) => b.time - a.time || b.id - a.id);
}
function sloReport(L, spec) {
  const end = L.now, start = end - spec.window * 86400;
  const before = httpProfile(L,spec.host,start), after = httpProfile(L,spec.host,end);
  const total = after.all - before.all;
  let good = total - (after.failed - before.failed);
  let bound = null;
  if (spec.type === 'latency') {
    const indexes = httpBuckets(after);
    const entry = indexes.findIndex(b => b[0] !== '+Inf' && +b[0] === spec.limit);
    if (entry < 0) return { total, good: null, reason: 'La limite ne correspond à aucune borne instrumentée.' };
    bound = indexes[entry][0];
    good = indexes[entry][1] - httpBuckets(before)[entry][1];
  }
  const ratio = total ? good / total : null;
  const bad = total - good, budget = total * (1 - spec.goal / 100);
  return { total, good, bad, budget, ratio, bound, remaining: budget - bad, burn: budget ? bad / budget : null, start, end };
}
function serviceSeries(L, s, options = {}) {
  const end = options.end ?? L.now, minutes = options.minutes ?? 60;
  const count = options.count ?? 60;
  const step = minutes * 60 / count;
  return Array.from({ length: count + 1 }, (_, index) => {
    const at = Math.round(end - (count - index) * step);
    const currentHost = hostState(L,L.hosts[s.host]);
    const available = currentHost === 'UP' || at < (L.outages[s.host] ?? L.now);
    return [at, s.mode === 'active' && available ? signal(L, s, at) : null];
  });
}
function percentile(values, q) {
  const sorted = values.slice().sort((a,b) => a-b);
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * q;
  return sorted[Math.floor(index)] + (sorted[Math.ceil(index)] - sorted[Math.floor(index)]) * (index % 1);
}
function capacity(L, service, days = 30, limit = 85) {
  const series = serviceSeries(L, service, { minutes: days * 1440, count: days * 4 });
  const points = series.filter(([,v]) => v !== null);
  const n = points.length, vals = points.map(p => p[1]);
  if (n < 2) return { series, n, slope: null, daysUntil: null, p95: null, peak: null, last: vals[0] ?? null };
  const origin = points[0][0];
  const xs = points.map(p => (p[0] - origin) / 86400);
  const x = aggregators.avg(xs), y = aggregators.avg(vals);
  const den = aggregators.sum(xs.map(k => (k-x) ** 2));
  const slope = den ? aggregators.sum(vals.map((v,i) => (v-y)*(xs[i]-x))) / den : 0;
  const fitted = y + slope * (xs.at(-1) - x);
  const last = vals.at(-1);
  const error = Math.sqrt(aggregators.avg(vals.map((v,i) => (v - (y + slope * (xs[i]-x))) ** 2)));
  return { series, n, slope, error, last, fitted, p95: percentile(vals,0.95), peak: Math.max(...vals),
    daysUntil: last >= limit ? 0 : slope > 0.001 ? (limit - fitted) / slope : null };
}
const dashboardPanels = {
  health: 'Santé des contrôles', incidents: 'Incidents confirmés', flows: 'Principaux émetteurs',
  slo: 'Objectifs de service', capacity: 'Tendances de capacité', work: 'Suivi opérationnel', coverage: 'Couverture de collecte'
};




function resourceLoad(L, host, now=L.now) {
  const h=get(L.hosts,host,'Hôte');
  const cpu=L.services[svcKey(host,'cpu')] || {id:svcKey(host,'cpu'),host,profile:'cpu'};
  const cores=host==='web01'?8:4;
  const waiting=L.conditions[cpu.id]?.waiting || 0;
  const samples=[60,300,900].map(seconds=>{
    let weighted=0;
    let weights=0;
    for (let offset=0;offset<=3*seconds;offset+=15) {
      const t=now-offset;
      const utilisation=signal(L,cpu,t)/100;
      const since=L.conditions[cpu.id]?.since ?? T0;
      const weight=Math.exp(-offset/seconds);
      const queue=t>=since?waiting:0;
      weighted+=(utilisation*cores+queue)*weight;
      weights+=weight;
    }
    return round(weighted/weights,2);
  });
  return {host:h.id,cores,loads:samples,available:hostState(L,h)==='UP',asOf:now};
}
function probeQueue(L,host,now=L.now) {
  const key=svcKey(host,'queue');
  const s=get(L.services,key,'Contrôle de file');
  const current=signal(L,s,now);
  const recent=Array.from({length:11},(_,i)=>signal(L,s,now-(10-i)*30));
  const arrivals=recent.reduce((sum,v,i)=>i===0?0:sum+Math.max(0,v-recent[i-1]),0);
  const departures=recent.reduce((sum,v,i)=>i===0?0:sum+Math.max(0,recent[i-1]-v),0);
  return {id:key,now,current,netChange:round(current-recent[0]),positiveChanges:round(arrivals),
    negativeChanges:round(departures),window:300,warning:s.warning,critical:s.critical};
}
function validateThresholdRange(value,label) {
  const raw=String(value);
  let normalized=raw,inside=false;
  if (normalized.startsWith('@')) {inside=true;normalized=normalized.slice(1);}
  const parts=normalized.includes(':')?normalized.split(':'):['0',normalized];
  if (parts.length!==2) throw Error(label+' : plage de seuil invalide.');
  const decode=(field,fallback)=>{
    if (field==='') return fallback;
    if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(field)) throw Error(label+' : borne numérique attendue.');
    const parsed=Number(field);
    if (!Number.isFinite(parsed)) throw Error(label+' : borne numérique attendue.');
    return parsed;
  };
  const lower=parts[0]==='~'?-Infinity:decode(parts[0],0);
  const upper=decode(parts[1],Infinity);
  if (lower>upper) throw Error(label+' : intervalle inversé.');
  return {lower,upper,inside,raw};
}
function rangeAlert(value,range) {
  const contains = value>=range.lower&&value<=range.upper;
  return range.inside ? contains : !contains;
}
function pluginLoadResult(L,host,warning,critical,normalise=false) {
  const limits=(value,caption)=>{
    const parts=String(value).split(',');
    if (parts.length!==3) throw Error(caption+' requires three comma-separated ranges');
    return parts.map((part,index)=>validateThresholdRange(part,caption+' '+[1,5,15][index]+' min'));
  };
  const w=limits(warning,'Warning'),c=limits(critical,'Critical');
  const r=resourceLoad(L,host);
  if (!r.available) return {...r,code:3,reason:'Unable to read load average on target'};
  const values=r.loads.map(load=>normalise?round(load/r.cores,2):load);
  const code=values.some((n,i)=>rangeAlert(n,c[i]))?2:values.some((n,i)=>rangeAlert(n,w[i]))?1:0;
  return {...r,code,values,normalise,warning:w.map(x=>x.raw),critical:c.map(x=>x.raw)};
}

function counterRead(L, host, index, at = L.now) {
  const agent=get(L.snmp,host,'Agent SNMP');
  if (hostState(L,L.hosts[host])!=='UP') throw Error('Agent SNMP injoignable.');
  if (agent.pollVersion==='2c'&&!agent.v2) throw Error('Le profil de collecte et la version de l’agent ne correspondent pas.');
  const i=interfaces(L,host,at).find(i=>i.index===+index);
  if (!i) throw Error('Interface absente de la table IF-MIB.');
  return {host,index:i.index,name:i.name,alias:i.alias,speed:i.speed,oper:i.oper,time:at,inOctets:i.inOctets,outOctets:i.outOctets,
    errors:i.errors,discontinuity:i.discontinuity,version:agent.pollVersion};
}
function counterDelta(older,newer) {
  if (older.host!==newer.host||older.index!==newer.index||older.name!==newer.name) return {status:'identity',reason:'Les relevés portent sur des interfaces différentes.'};
  const elapsed=newer.time-older.time;
  if (elapsed<=0) return {status:'time',reason:'Le deuxième relevé doit être strictement postérieur au premier.'};
  if (older.discontinuity!==newer.discontinuity||newer.inOctets<older.inOctets||newer.outOctets<older.outOctets) {
    return {status:'reset',elapsed,reason:'Une discontinuité de compteur invalide la paire.'};
  }
  if (older.speed!==newer.speed||!newer.oper||!older.oper) return {status:'link',elapsed,reason:'La référence de capacité a changé ou le lien est indisponible.'};
  const inbound=(newer.inOctets-older.inOctets)*8/elapsed;
  const outbound=(newer.outOctets-older.outOctets)*8/elapsed;
  if (inbound>1.01*newer.speed||outbound>1.01*newer.speed) return {status:'capacity',elapsed,reason:'Le delta excède la capacité de référence du port.'};
  return { status:'ok',elapsed,inbound,outbound,inPercent:100*inbound/newer.speed,outPercent:100*outbound/newer.speed,
    errorRate:(newer.errors-older.errors)/elapsed };
}
function counterCapture(L,a) {
  const host=get(L.hosts,a.host,'Hôte').id;
  const index=number(a.index,'ifIndex',1,2147483647,true);
  const point=counterRead(L,host,index);
  const key=host+'/'+index;
  const captures=L.counterCaptures[key] || (L.counterCaptures[key]=[]);
  if (captures.at(-1)?.time===point.time) throw Error('Un relevé existe déjà à cet instant. Avance l’horloge du scénario.');
  captures.push(point);
  if (captures.length>80) captures.shift();
  return key;
}
function counterReset(L,a) {
  const host=get(L.hosts,a.host,'Hôte').id;
  get(L.snmp,host,'Agent');
  if (hostState(L,L.hosts[host])!=='UP') throw Error('Agent SNMP injoignable.');
  const timeline=L.counterEvents[host] || (L.counterEvents[host]=[]);
  if (timeline.at(-1)===L.now) throw Error('Une discontinuité est déjà enregistrée à cet instant.');
  timeline.push(L.now);
  log(L,'network',host,'warning','Discontinuité des compteurs IF-MIB (scénario)',{host,indexes:L.snmp[host].interfaces.map(i=>i.index)});
  return host;
}
function counterTimeline(L,host,index) {
  const readings=L.counterCaptures[host+'/'+index]||[];
  const deltas=readings.slice(1).map((current,i)=>({...counterDelta(readings[i],current),start:readings[i].time,time:current.time}));
  const plot=(field)=>deltas.map(row=>[row.time,row.status==='ok'?row[field]:null]);
  return {readings,deltas,inbound:plot('inbound'),outbound:plot('outbound')};
}
function capacityPlan(L,s,opts={}) {
  const days=number(opts.days??30,'Historique',1,90,true);
  const limit=number(opts.limit??85,'Garde-fou',1,100);
  const lead=number(opts.lead??60,'Mise en service',1,365,true);
  const review=number(opts.review??7,'Revue',1,90,true);
  const horizon=number(opts.horizon??120,'Projection',1,365,true);
  const multiplier=number(opts.multiplier??1.5,'Coefficient haut',1,4);
  const c=capacity(L,s,days,limit);
  const scenarios=[];
  if (c.slope==null) return {current:c,scenarios,decision:'unknown',review,lead,limit,horizon};
  const reference=c.fitted ?? c.last;
  for (const [id,factor] of [['low',0.75],['base',1],['high',multiplier]]) {
    const slope=c.slope*factor;
    const daysUntil=c.last>=limit?0:slope>0.001?Math.max(0,(limit-reference)/slope):null;
    const decision=daysUntil==null?'unknown':daysUntil<=lead?'start':daysUntil<=lead+review?'review':'watch';
    const count=Math.min(90,horizon);
    const projection=Array.from({length:count+1},(_,i)=>{
      const daysAhead=i/count*horizon;
      return [L.now+daysAhead*86400,Math.max(0,Math.min(100,reference+slope*daysAhead))];
    });
    scenarios.push({id,slope,daysUntil,decision,projection,latestStart:daysUntil==null?null:L.now+(daysUntil-lead)*86400});
  }
  const decision=scenarios.some(s=>s.decision==='start')?'start':scenarios.some(s=>s.decision==='review')?'review':
    scenarios.some(s=>s.decision==='watch')?'watch':'unknown';
  return {current:c,scenarios,decision,review,lead,limit,horizon};
}
function compareCoverage(L,host) {
  const h=get(L.hosts,host,'Hôte');
  const channels=coverageReport(L).filter(r=>r.host===host);
  const services=values(L.services).filter(s=>s.host===host);
  const expected=channels.filter(c=>c.status!=='disabled').length;
  const issues=channels.filter(c=>!['healthy','disabled'].includes(c.status));
  const pending=services.filter(s=>s.enabled&&s.hard==='PENDING');
  const unavailable=services.filter(s=>s.enabled&&['CRITICAL','UNKNOWN'].includes(s.hard));
  const recent=L.ev.filter(e=>e.source===h.id && e.time>=L.now-3600).slice(-20).reverse();
  return {host:h,expected,channels,issues,pending,unavailable,recent,state:hostState(L,h),ratio:expected?(expected-issues.length)/expected:null};
}

const trapCatalog = {
  linkDown: { oid:'1.3.6.1.6.3.1.1.5.3', title:'Lien déclaré hors service', indexed:true, code:2 },
  linkUp: { oid:'1.3.6.1.6.3.1.1.5.4', title:'Lien déclaré en service', indexed:true, code:0 },
  coldStart: { oid:'1.3.6.1.6.3.1.1.5.1', title:'Redémarrage de l’agent', indexed:false, code:1 }
};
function seedOperations(L) {
  L.trapSources['sw-stade01']={ version:'3', accepted:true };
  L.trapSources['sw-core01']={ version:'3', accepted:true };
  L.trapSources.fw01={ version:'3', accepted:true };
  const names = { Réseau:'Sofiane', Plateforme:'Quentin', 'Service Desk':'Léa', DSI:'Karim' };
  for (const [team,contact] of Object.entries(names)) {
    const key='permanence-'+Object.keys(names).indexOf(team);
    const start=T0-86400,end=T0+86400;
    L.rotations[key]={id:key,team,contact,start,end,channel:team==='DSI'?'appel':'astreinte'};
  }
}
function trapRoute(L,a) {
  const key=id(a.id);
  const h=get(L.hosts,a.host,'Agent');
  get(L.snmp,h.id,'Agent SNMP');
  const event=choose(a.event,Object.keys(trapCatalog),'Notification');
  const index=trapCatalog[event].indexed ? number(a.index,'ifIndex',1,2147483647,true) : null;
  if (index!==null && !L.snmp[h.id].interfaces.some(i=>i.index===index)) throw Error('ifIndex absent de l’agent.');
  const s=get(L.services,a.target,'Service récepteur');
  if (s.host!==h.id || s.mode!=='passive') throw Error('Le récepteur doit être un service passif du même équipement.');
  if (values(L.trapRoutes).some(r=>r.id!==key&&r.enabled&&r.host===h.id&&r.event===event&&r.index===index)) {
    throw Error('Une règle active traite déjà ce type et cet index.');
  }
  L.trapRoutes[key]={id:key,host:h.id,event,index,target:s.id,enabled:a.enabled!==false};
  return key;
}
function trapReceive(L,a) {
  const host=get(L.hosts,a.host,'Agent').id;
  const agent=get(L.snmp,host,'Agent SNMP');
  const event=choose(a.event,Object.keys(trapCatalog),'Notification');
  const entry=trapCatalog[event];
  const index=entry.indexed ? number(a.index,'ifIndex',1,2147483647,true) : null;
  if (index!==null && !agent.interfaces.some(i=>i.index===index)) throw Error('ifIndex absent de l’agent.');
  const version=choose(a.version,['2c','3'],'Version de la notification');
  const delay=number(a.delay || 0,'Délai',0,86400,true);
  const packet={id:'trap-'+(L.seq+1),host,event,oid:entry.oid,index,version,time:L.now+delay,status:'queued',target:null};
  if (L.traps.length>=300) {
    const oldest=L.traps.findIndex(t=>t.status!=='queued');
    if (oldest<0) throw Error('File de réception pleine : avance l’horloge avant de programmer une nouvelle notification.');
    L.traps.splice(oldest,1);
  }
  L.traps.push(packet);
  if (!delay) processTraps(L,L.now);
  return packet.id;
}
function processTraps(L,time) {
  const pending=L.traps.filter(p=>p.status==='queued'&&p.time<=time).sort((a,b)=>a.time-b.time);
  for (const packet of pending) {
    const policy=L.trapSources[packet.host];
    const rule=values(L.trapRoutes).find(r=>r.enabled&&r.host===packet.host&&r.event===packet.event&&r.index===packet.index);
    const target=rule && L.services[rule.target];
    const entry=trapCatalog[packet.event];
    if (!policy?.accepted || policy.version!==packet.version) packet.status='rejected';
    else if (!target || !target.enabled || target.mode!=='passive') packet.status='unmapped';
    else {
      packet.status='delivered';
      packet.target=target.id;
      const output=entry.title+(packet.index==null?'':' · ifIndex '+packet.index);
      target.passive={time:packet.time,state:states[entry.code],value:entry.code,output};
      recordCheck(L,target,target.passive,time);
    }
    log(L,'trap',packet.host,packet.status==='delivered'?'info':'warning',
      packet.event+' · '+packet.status,{...packet},time);
  }
}
function trapView(L,opts={}) {
  return L.traps.filter(t=>(!opts.host||t.host===opts.host)&&(!opts.status||t.status===opts.status)&&(!opts.event||t.event===opts.event))
    .sort((a,b)=>b.time-a.time || b.id.localeCompare(a.id,'en',{numeric:true}));
}

function incidentOpen(L,a) {
  const key=id(a.id);
  if (Object.hasOwn(L.incidents,key)) throw Error('Un incident porte déjà cet identifiant.');
  const service=get(L.services,a.target,'Service');
  const team=choose(a.team,teams,'Équipe responsable');
  L.incidents[key]={id:key,target:service.id,team,title:text(a.title,'Intitulé'),severity:choose(a.severity,['P1','P2','P3'],'Priorité'),
    opened:L.now,updated:L.now,closed:null,owner:text(a.owner,'Responsable'),timeline:[],status:'investigating'};
  return key;
}
function incidentUpdate(L,a) {
  const r=get(L.incidents,a.id,'Incident');
  if (r.closed!==null) throw Error('Incident clôturé.');
  const message=text(a.message,'Point de situation',1400);
  const status=choose(a.status,['investigating','mitigating','watching'],'Étape');
  r.status=status;
  r.timeline.push({time:L.now,status,message});
  r.updated=L.now;
  return r.id;
}
function incidentClose(L,a) {
  const r=get(L.incidents,a.id,'Incident');
  if (r.closed!==null) throw Error('Incident déjà clôturé.');
  const s=get(L.services,r.target,'Service');
  if (s.hard!=='OK'||s.soft!=='OK') throw Error('Le service est encore en défaut. Confirme son rétablissement avant de clôturer.');
  const summary=text(a.summary,'Résumé de résolution',1400);
  r.closed=L.now;
  r.updated=L.now;
  r.status='closed';
  r.timeline.push({time:L.now,status:r.status,message:summary});
  return r.id;
}
function incidentView(L,opts={}) {
  return values(L.incidents).filter(r=>(!opts.status||r.status===opts.status)&&(!opts.team||r.team===opts.team)&&(!opts.severity||r.severity===opts.severity))
    .sort((a,b)=>a.severity.localeCompare(b.severity)||b.updated-a.updated).map(r=>{
      const s=L.services[r.target];
      return {...r,hard:s.hard,suppressed:suppression(L,s),duration:(r.closed ?? L.now)-r.opened,contact:onCall(L,r.team)?.contact};
    });
}

function rotationConfig(L,a) {
  const key=id(a.id),team=choose(a.team,teams,'Équipe');
  const duration=number(a.duration,'Durée',60,86400*14,true);
  const starts=number(a.delay,'Décalage',0,86400*14,true);
  const start=L.now+starts,end=start+duration;
  const contact=text(a.contact,'Titulaire',80);
  const channel=choose(a.channel,['astreinte','appel','ticket'],'Canal');
  const overlap=values(L.rotations).some(r=>r.id!==key&&r.team===team&&r.start<end&&start<r.end);
  if (overlap) throw Error('Un autre créneau couvre déjà une partie de cette période pour l’équipe.');
  L.rotations[key]={id:key,start,end,team,contact,channel};
  return key;
}
function onCall(L,team,time=L.now) {
  return values(L.rotations).find(r=>r.team===team&&r.start<=time&&time<r.end) || null;
}

function availability(L,s,start,end=L.now) {
  if (!Number.isFinite(start)||!Number.isFinite(end)||start>=end) throw Error('Fenêtre de disponibilité invalide.');
  const all=L.ev.filter(e=>e.kind==='check'&&e.fields.service===s.id&&e.time<=end).sort((a,b)=>a.time-b.time||a.id-b.id);
  const previous=all.filter(e=>e.time<=start).at(-1)?.fields.state ?? 'PENDING';
  const transitions=all.filter(e=>e.time>start);
  const durations=Object.fromEntries(states.concat('PENDING').map(state=>[state,0]));
  const segments=[];
  let cursor=start,state=previous;
  function segment(to) {
    if (to<=cursor) return;
    durations[state]=(durations[state]||0)+(to-cursor);
    segments.push({start:cursor,end:to,state});
  }
  for (const event of transitions) {
    segment(event.time);
    state=event.fields.state;
    cursor=event.time;
  }
  segment(end);
  const unknown=durations.PENDING+durations.UNKNOWN;
  const known=end-start-unknown;
  return {start,end,durations,segments,known,unknown,ratio:known?durations.OK/known:null,coverage:known/(end-start)};
}
function burnWindows(L,s,minutesList=[5,30,60,360]) {
  const end=L.now, after=httpProfile(L,s.host,end);
  return minutesList.map(minutes=>{
    const from=end-minutes*60, before=httpProfile(L,s.host,from), total=after.all-before.all;
    let good=total-(after.failed-before.failed);
    if (s.type==='latency') {
      const now=httpBuckets(after).find(([bound])=>+bound===s.limit);
      const then=httpBuckets(before).find(([bound])=>+bound===s.limit);
      if (!now||!then) return {minutes,total,good:null,burn:null,ratio:null};
      good=now[1]-then[1];
    }
    const ratio=total?good/total:null;
    return {minutes,total,good,ratio,burn:ratio==null?null:(1-ratio)/(1-s.goal/100)};
  });
}
function coverageReport(L) {
  const statuses=values(L.targets).map(t=>{
    const check=endpoint(L,t.host,t.port,t.path);
    return {id:t.id,host:t.host,source:'scrape',status:!t.enabled?'disabled':check.status===200?'healthy':'failed',detail:'HTTP '+check.status};
  });
  for (const s of values(L.services).filter(s=>s.mode==='passive')) {
    const age=s.passive?L.now-s.passive.time:null;
    statuses.push({id:s.id,host:s.host,source:'passive',status:!s.enabled?'disabled':age==null?'missing':age>=s.freshness?'stale':'healthy',
      detail:age==null?'Aucun résultat':age+' s depuis la dernière réception'});
  }
  for (const [host,a] of Object.entries(L.snmp)) {
    const reachable=hostState(L,L.hosts[host])==='UP';
    statuses.push({id:host,host,source:'snmp',status:!reachable||a.pollVersion==='2c'&&!a.v2?'failed':'healthy',detail:'Profil '+a.pollVersion});
  }
  for (const c of values(L.collectors)) {
    statuses.push({id:c.host,host:c.host,source:'flows',status:!c.enabled?'disabled':hostState(L,L.hosts[c.host])==='UP'?'healthy':'failed',
      detail:c.protocol+' · 1/'+c.sampling});
  }
  return statuses;
}
function trafficReport(L,opts={}) {
  const end=opts.end??L.now,start=opts.start??end-900;
  const current=flowRecords(L,{...opts,start,end});
  const baseline=flowRecords(L,{...opts,start:start-(end-start),end:start});
  const group=opts.by??'src';
  const prev=new Map(topTalkers(baseline,group).map(r=>[r.key,r]));
  const summary=topTalkers(current,group).map(r=>{
    const old=prev.get(r.key)?.bytes||0;
    return {...r,previous:old,delta:r.bytes-old,multiple:old?r.bytes/old:null};
  });
  const volumes=new Map();
  for (const r of current) {
    if (!volumes.has(r.time)) volumes.set(r.time,{in:0,out:0});
    volumes.get(r.time)[r.direction]+=r.bytes;
  }
  const timeSeries={in:[],out:[]};
  for (let t=Math.floor(start/60)*60+60;t<=end;t+=60) {
    const v=volumes.get(t);
    for (const direction of ['in','out']) timeSeries[direction].push([t,v?v[direction]*8/Math.min(60,t-start):null]);
  }
  return {start,end,current,baseline,summary,timeSeries};
}

function makeLab(spec) {
  const L = { schema: 1, lab: spec.id, now: T0, utcOffset: 1, seq: 0, ver: 0, R: {},
    tlsExpiry: {web01:T0+47*86400},
    ui: { route: spec.start || 'home', graf: spec.grafStart || 'dashboard' }, hosts: {}, services: {}, periods: clone(periods), windows: {}, snmp: {},
    conditions: {}, outages: {}, traps: [], trapRoutes: {}, trapSources: {}, counterCaptures: {}, counterEvents: {}, targetHistory: {}, incidents: {}, rotations: {}, collectors: {}, rules: {}, alerts: {}, targets: {}, endpoints: {}, slos: {}, boards: {}, notes: {}, observed: {}, ev: [] };
  for (const row of inventory) {
    const h = makeHost(row);
    L.hosts[h.id] = h;
    for (const p of h.checks) {
      const s = makeService(h.id,p);
      L.services[s.id] = s;
    }
  }
  for (const host of ['fw01','sw-core01','sw-stade01']) {
    const nic = (index,name,alias,speed) => ({ index,name,alias,speed,admin:true,oper:true });
    L.snmp[host] = { v2: host !== 'sw-stade01', pollVersion: host === 'sw-stade01' ? '3' : '2c',
      interfaces: [nic(1, host === 'fw01' ? 'ethernet1/1' : 'Gi1/0/1', 'Uplink', 1000000000),
        nic(2,'Gi1/0/2','Serveurs',10000000000),nic(3,'Gi1/0/3','Gestion',1000000000)] };
  }
  for (const [host, protocol, sampling, enabled] of [['fw01','IPFIX',1,true],['sw-core01','NetFlow v9',1,true],['sw-stade01','sFlow',256,false]]) {
    L.collectors[host] = { host, protocol, sampling, enabled, configuredAt: T0 - 7200 };
  }
  for (const host of ['mon01','web01','srv-fichiers01','backup01','api-paris01']) L.endpoints[host] = { 9100:'node' };
  for (const host of ['web01','api-paris01']) L.endpoints[host][9187] = 'app';
  for (const [host,port,job] of [['mon01',9100,'node'],['web01',9187,'billetterie'],['srv-fichiers01',9100,'node']]) {
    operations.target(L, { host,port,job,interval:30,path:'/metrics',seed:true });
  }
  operations.dashboard(L,{ id:'exploitation', title:'Supervision Aurora', audience:'operations', panels:['health','incidents','coverage'], horizon:24 });
  operations.slo(L,{ id:'billets-dispo', host:'web01', title:'Succès billetterie', goal:99.9, window:30, type:'success', owner:'Plateforme' });
  seedOperations(L);
  if (spec.setup) spec.setup(L);
  for (const s of values(L.services)) {
    if (s.mode === 'passive' && !s.passive && !spec.passiveMissing?.includes(s.id)) s.passive = { time: L.now - 30, state:'OK', value:0, output:'Résultat initial reçu' };
    const result = currentResult(L,s);
    for (let i = 0; i < s.attempts; i++) recordCheck(L,s,result,L.now);
    s.history = s.history.slice(-1);
  }
  log(L,'system','mon01','info','Poller central opérationnel', { address: '10.20.0.45' }, T0 - 1100);
  log(L,'network','fw01','info','Modèle IPFIX reçu', { observationDomain: 10, template: 256 }, T0 - 700);
  log(L,'application','web01','info','Parcours de connexion contrôlé', { route: '/billets', status: 200 }, T0 - 620);
  if (spec.seedEvents) spec.seedEvents(L);
  return L;
}
function snapshot(L) { return JSON.stringify(L); }
function restore(spec, raw) {
  const recovered = typeof raw === 'string' ? JSON.parse(raw) : clone(raw);
  if (!recovered || recovered.schema !== 1 || recovered.lab !== spec.id) throw Error('Instantané incompatible avec cette mission.');
  recovered.R = {};
  for (const key of ['trapRoutes','trapSources','counterCaptures','counterEvents','targetHistory','incidents','rotations']) recovered[key] ||= {};
  recovered.traps ||= [];
  // Instantanés antérieurs : un acquittement sans drapeau était persistant jusqu'à son échéance.
  for (const s of Object.values(recovered.services || {})) {
    if (s.ack && s.ack.sticky === undefined) Object.assign(s.ack, { sticky: true, notify: false, persistent: true, author: 'admin' });
  }
  recovered.ui ||= {};
  return recovered;
}
function observation(L, kind, key) { return Object.hasOwn(L.observed, kind + ':' + key); }
const api = { act, ackActive, observe, observation, get, hostBy, hostState, serviceView, suppression, maintenance, periodOpen,
  activeResult, signal, interfaces, snmpQuery, snmpRows, resolveOid, endpoint, exposition, promQuery, promJSON, labelString,
  flowRecords, topTalkers, logSearch, sloReport, serviceSeries, capacity, percentile,
  trapCatalog, trapView, incidentView, coverageReport, availability, burnWindows, trafficReport, onCall,
  counterRead, counterDelta, counterTimeline, capacityPlan, compareCoverage, resourceLoad, probeQueue, pluginLoadResult };
// Routes servies par la console Grafana ; toutes les autres appartiennent à Centreon.
const grafRoutes = ['dashboard','metrics','flows','traffic','targets','slo','burn','alerting','contacts','rotations','incidents','notes'];
G.SUP = { api, T0, grafRoutes, states, sites, teams, profiles, definitions, dashboardPanels, clone, log, makeLab, snapshot, restore };
})(typeof window !== 'undefined' ? window : globalThis);
