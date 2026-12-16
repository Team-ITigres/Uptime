(function (G) {
'use strict';

const MIN = 60000;
const START = Date.UTC(2026, 11, 15, 8);
const clone = value => JSON.parse(JSON.stringify(value));
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const byId = (rows, id) => rows.find(row => row.id === id);
const replace = (rows, row) => {
  const index = rows.findIndex(item => item.id === row.id);
  if (index < 0) rows.push(row);
  else rows[index] = row;
};
const required = (condition, message) => {
  if (!condition) throw new Error(message);
};
const instant = time => new Date(time).toISOString();
const contexts = ['siege', 'distance', 'stade'];
const postures = ['any', 'managed', 'compliant'];
const protocols = ['https', 'tcp'];
const risks = ['low', 'medium', 'high'];
const groups = {
  it: 'Infrastructure', support: 'Service Desk', sales: 'Commerce',
  ticketing: 'Billetterie', vendor: 'Prestataires Ondalis', staff: 'Personnel'
};
const names = {
  allow: 'Autorisé', deny: 'Refusé', challenge: 'MFA requise',
  unavailable: 'Indisponible', monitor: 'Observé', active: 'Actif',
  disabled: 'Désactivé', revoked: 'Révoqué', expired: 'Expiré',
  siege: 'Siège', distance: 'À distance', stade: 'Stade',
  any: 'Indifférent', managed: 'Géré', compliant: 'Conforme',
  low: 'Faible', medium: 'Modéré', high: 'Élevé'
};
const label = key => Object.hasOwn(names, key) ? names[key] : key;
const hostPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const identifier = /^[a-z][a-z0-9-]{1,39}$/;
const https = (id, name, fqdn, origin, pool, owner) => ({
  id, name, fqdn, origin, port: 443, protocol: 'https', pool, owner, enabled: true
});
const identity = (id, name, memberships, end = null) => ({
  id, name, groups: memberships, active: true, end, risk: 'low'
});
const device = (id, user, context, managed) => ({
  id, user, context, managed, encrypted: managed, edr: managed, firewall: managed,
  patched: managed, agent: managed, internet: true, dns: true, trust: managed,
  attested: START, mfaUntil: 0, mfaUser: null
});
const connector = (id, pool, site, reachable, latency) => ({
  id, pool, site, reachable, online: true, drained: false, latency, heartbeat: START
});
const rule = (id, app, group, options = {}) => ({
  id, title: id, app, group, action: 'allow', enabled: true, posture: 'any',
  context: 'any', mfa: false, risk: 'high', ttl: 30, ...options
});

function createLab(spec) {
  const config = {
    apps: [
      https('intranet', 'Intranet', 'intranet.aurora-sport.fr', 'srv-web01.aurora.local', 'paris', 'Infrastructure'),
      https('billetterie', 'Billetterie', 'billetterie.aurora-sport.fr', 'tickets01.aurora.local', 'stade', 'Billetterie'),
      https('maintenance', 'Portail maintenance', 'maintenance.aurora-sport.fr', 'atelier01.aurora.local', 'stade', 'Infrastructure'),
      { ...https('bastion', 'Bastion', 'bastion.aurora-sport.fr', 'bastion.aurora.local', 'paris', 'Infrastructure'), protocol: 'tcp', port: 22 }
    ],
    rules: [
      rule('intranet-personnel', 'intranet', 'staff', { posture: 'managed' }),
      rule('bastion-infra', 'bastion', 'it', { posture: 'compliant', mfa: true, risk: 'low', ttl: 15 })
    ],
    tls: { enabled: false, categories: ['travail'], exclusions: [], exceptionUntil: null },
    web: { blocked: [], sanctioned: ['espace'], dlp: 'off' },
    segments: [{ id: 'suivi', from: 'billetterie', to: 'mon01', port: 443 }],
    legacy: { enabled: true, applications: ['intranet', 'billetterie', 'bastion'], ticket: '', until: null }
  };
  const L = {
    lab: spec.id, now: START, active: config, draft: clone(config), version: 1, rev: 0,
    history: [{ version: 1, time: START, note: 'État initial', config: clone(config) }],
    users: [
      identity('quentin', 'Quentin', ['it', 'staff']),
      identity('lea', 'Léa', ['support', 'staff', 'ticketing']),
      identity('thomas', 'Thomas', ['sales', 'staff']),
      identity('ondalis', 'Ondalis', ['vendor'], START + 120 * MIN)
    ],
    devices: [
      device('adm-ql01', 'quentin', 'siege', true),
      device('sd-lea01', 'lea', 'stade', true),
      device('pc-th01', 'thomas', 'distance', true),
      device('ext-on01', 'ondalis', 'distance', false)
    ],
    connectors: [
      connector('ct-par01', 'paris', 'Siège', ['intranet', 'bastion'], 27),
      connector('ct-par02', 'paris', 'Paris', ['intranet', 'bastion'], 38),
      connector('ct-sta01', 'stade', 'Stade', ['billetterie', 'maintenance'], 31),
      connector('ct-sta02', 'stade', 'Stade', ['billetterie', 'maintenance'], 47)
    ],
    health: { idp: true, pdp: true, pep: true },
    sessions: [], log: [], ev: [], R: {}, ui: { route: 'overview' }, seq: 0
  };
  spec.setup?.(L);
  return L;
}

function record(L, kind, data = {}) {
  const event = { ...clone(data), id: ++L.seq, kind, time: L.now };
  L.ev.push(event);
  if (L.ev.length > 500) L.ev.shift();
  L.rev++;
  return event;
}

function snapshot(L) {
  return JSON.stringify({ schema: 1, data: L });
}

function restore(spec, raw) {
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : clone(raw);
    if (saved.schema === 1 && saved.data.lab === spec.id &&
      Array.isArray(saved.data.history) && Array.isArray(saved.data.sessions)) return saved.data;
  } catch {
    // Une sauvegarde incomplète peut être abandonnée sans modifier le scénario.
  }
  return createLab(spec);
}

function appByName(config, name) {
  const key = String(name).toLowerCase().replace(/\.$/, '');
  return config.apps.find(app => app.id === key || app.fqdn === key);
}

function posture(L, endpoint) {
  if (!endpoint) return { state: 'unknown', failed: ['device'], age: null };
  const age = Math.max(0, L.now - endpoint.attested);
  const failed = ['managed', 'encrypted', 'edr', 'patched'].filter(key => !endpoint[key]);
  if (age >= 20 * MIN) failed.push('freshness');
  return {
    state: failed.length === 0 ? 'compliant' : endpoint.managed ? 'managed' : 'unmanaged',
    failed, age
  };
}

function connectorEligible(L, node, app) {
  return node.pool === app.pool && node.online && !node.drained &&
    L.now - node.heartbeat < 5 * MIN && node.reachable.includes(app.id);
}

function candidates(L, app) {
  return L.connectors.filter(node => connectorEligible(L, node, app))
    .sort((a, b) => a.latency - b.latency || a.id.localeCompare(b.id));
}

function clockStatus(L, endpoint, user) {
  return !!endpoint && endpoint.mfaUser === user && endpoint.mfaUntil > L.now;
}

function checkRule(policy, app, actor, observed, context) {
  return [
    { field: 'enabled', pass: policy.enabled, expected: true, actual: policy.enabled },
    { field: 'app', pass: policy.app === app.id, expected: policy.app, actual: app.id },
    { field: 'group', pass: actor.groups.includes(policy.group), expected: policy.group, actual: actor.groups.join(', ') },
    { field: 'posture', pass: policy.posture === 'any' || policy.posture === observed.state ||
      (policy.posture === 'managed' && observed.state === 'compliant'), expected: policy.posture, actual: observed.state },
    { field: 'context', pass: policy.context === 'any' || policy.context === context, expected: policy.context, actual: context },
    { field: 'risk', pass: risks.indexOf(actor.risk) <= risks.indexOf(policy.risk), expected: policy.risk, actual: actor.risk }
  ];
}

const reasons = {
  APP_UNKNOWN: 'Application absente du catalogue.',
  APP_DISABLED: 'Publication désactivée.',
  DEVICE_UNKNOWN: 'Poste absent de l’inventaire.',
  DEVICE_BINDING: 'Le sujet ne correspond pas à la session du poste.',
  IDENTITY_INACTIVE: 'Identité désactivée ou inconnue.',
  IDENTITY_EXPIRED: 'Habilitation arrivée à échéance.',
  IDP_DOWN: 'Fournisseur d’identité indisponible.',
  PDP_DOWN: 'Point de décision indisponible.',
  PEP_DOWN: 'Point d’application indisponible.',
  AGENT_REQUIRED: 'Le protocole TCP exige un agent.',
  DEFAULT_DENY: 'Aucune règle ne correspond.',
  RULE_DENY: 'La première règle correspondante refuse l’accès.',
  MFA_REQUIRED: 'Une preuve MFA fraîche est exigée.',
  NO_CONNECTOR: 'Aucun connecteur éligible ne joint l’origine.',
  NETWORK_DOWN: 'Le poste ne joint pas le service.',
  DNS_FAILURE: 'Le poste ne peut pas résoudre le nom.',
  ALLOW: 'La politique autorise l’accès et le chemin est disponible.',
  SESSION_EXPIRED: 'Durée maximale de la session atteinte.',
  SESSION_CLOSED: 'Session fermée par un opérateur.',
  CONNECTOR_LOST: 'Le chemin de la session existante est perdu.'
};

function decide(L, request, config = L.active, options = {}) {
  const app = appByName(config, request.app);
  const user = byId(L.users, request.user);
  const endpoint = byId(L.devices, request.device);
  const observed = posture(L, endpoint);
  const context = (options.hypothetical ? request.context : undefined) ?? endpoint?.context ?? 'unknown';
  const mfa = (options.hypothetical ? request.mfa : undefined) ?? clockStatus(L, endpoint, request.user);
  const result = {
    app: app?.id ?? String(request.app), user: request.user, device: request.device,
    context, mfa, posture: observed, version: L.version, trace: [], rule: null,
    connector: null, latency: null, authorization: 'deny', route: null, ttl: null
  };
  const finish = (verdict, code) => ({ ...result, verdict, code, reason: reasons[code] });
  if (!app) return finish('deny', 'APP_UNKNOWN');
  if (!app.enabled) return finish('deny', 'APP_DISABLED');
  if (!endpoint) return finish('deny', 'DEVICE_UNKNOWN');
  if (!options.hypothetical && endpoint.user !== request.user) return finish('deny', 'DEVICE_BINDING');
  if (!user?.active) return finish('deny', 'IDENTITY_INACTIVE');
  if (user.end !== null && user.end <= L.now) return finish('deny', 'IDENTITY_EXPIRED');
  if (!L.health.idp) return finish('unavailable', 'IDP_DOWN');
  if (!L.health.pdp) return finish('unavailable', 'PDP_DOWN');
  for (const policy of config.rules) {
    const checks = checkRule(policy, app, user, observed, context);
    const match = checks.every(check => check.pass);
    result.trace.push({ id: policy.id, action: policy.action, checks, match });
    if (!match) continue;
    result.rule = policy.id;
    if (policy.action === 'deny') return finish('deny', 'RULE_DENY');
    if (policy.mfa && !mfa) return finish('challenge', 'MFA_REQUIRED');
    result.authorization = 'allow';
    result.ttl = policy.ttl;
    break;
  }
  if (result.authorization !== 'allow') return finish('deny', 'DEFAULT_DENY');
  if (!endpoint.internet) return finish('unavailable', 'NETWORK_DOWN');
  if (!endpoint.dns) return finish('unavailable', 'DNS_FAILURE');
  if (!L.health.pep) return finish('unavailable', 'PEP_DOWN');
  if (app.protocol === 'tcp' && !endpoint.agent) return finish('unavailable', 'AGENT_REQUIRED');
  const node = candidates(L, app)[0];
  if (!node) return finish('unavailable', 'NO_CONNECTOR');
  result.connector = node.id;
  result.route = endpoint.agent ? 'agent' : 'browser';
  result.latency = node.latency + (endpoint.context === 'distance' ? 39 : 12);
  return finish('allow', 'ALLOW');
}

function appendLog(L, channel, fields) {
  const row = record(L, channel, fields);
  L.log.push(row);
  if (L.log.length > 300) L.log.shift();
  return row;
}

function preview(L, request, draft = false) {
  const verdict = decide(L, request, draft ? L.draft : L.active, { hypothetical: true });
  record(L, 'simulation', { ...verdict, draft });
  return verdict;
}

function connect(L, deviceId, appName) {
  const endpoint = byId(L.devices, deviceId);
  required(endpoint, 'Poste inconnu.');
  const result = decide(L, { user: endpoint.user, device: deviceId, app: appName });
  let session = null;
  if (result.verdict === 'allow') {
    session = {
      id: 'S-' + (L.seq + 1), user: endpoint.user, device: deviceId, app: result.app,
      connector: result.connector, version: result.version,
      created: L.now, expires: L.now + result.ttl * MIN, state: 'active', end: null, reason: null
    };
    L.sessions.push(session);
    if (L.sessions.length > 200) {
      const oldestClosed = L.sessions.findIndex(item => item.state !== 'active');
      if (oldestClosed !== -1) L.sessions.splice(oldestClosed, 1);
    }
  }
  return appendLog(L, 'access', { ...result, session: session?.id ?? null });
}

function finishSession(L, item, code, state) {
  item.state = state;
  item.end = L.now;
  item.reason = code;
  appendLog(L, 'termination', {
    app: item.app, user: item.user, device: item.device, session: item.id,
    version: L.version, connector: item.connector, verdict: state,
    code, reason: reasons[code]
  });
}

function reevaluate(L) {
  let stopped = 0;
  for (const item of L.sessions) {
    if (item.state !== 'active') continue;
    const decision = decide(L, item);
    const app = appByName(L.active, item.app);
    const node = byId(L.connectors, item.connector);
    const currentLimit = item.created + (decision.ttl ?? Infinity) * MIN;
    if (L.now >= Math.min(item.expires, currentLimit)) {
      finishSession(L, item, 'SESSION_EXPIRED', 'expired');
    } else if (decision.verdict !== 'allow') {
      finishSession(L, item, decision.code, 'revoked');
    } else if (!node || !connectorEligible(L, node, app)) {
      finishSession(L, item, 'CONNECTOR_LOST', 'revoked');
    } else continue;
    stopped++;
  }
  return stopped;
}

function closeSession(L, id) {
  const item = byId(L.sessions, id);
  required(item?.state === 'active', 'La session n’est plus active.');
  finishSession(L, item, 'SESSION_CLOSED', 'revoked');
}

function updateEndpoint(L, id, patch) {
  const endpoint = byId(L.devices, id);
  required(endpoint, 'Poste inconnu.');
  const boolean = ['internet', 'dns', 'agent', 'trust', 'managed', 'edr', 'encrypted', 'patched'];
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'context') required(contexts.includes(value), 'Contexte inconnu.');
    else required(boolean.includes(key) && typeof value === 'boolean', 'Signal invalide.');
  }
  Object.assign(endpoint, patch);
  record(L, 'endpoint', { device: id, fields: Object.keys(patch) });
  reevaluate(L);
  return endpoint;
}

function attest(L, id) {
  const endpoint = byId(L.devices, id);
  required(endpoint?.managed && endpoint.agent && endpoint.internet, 'Agent connecté et poste géré requis.');
  endpoint.attested = L.now;
  record(L, 'attestation', { device: id, posture: posture(L, endpoint) });
  reevaluate(L);
  return posture(L, endpoint);
}

function authenticate(L, id) {
  const endpoint = byId(L.devices, id);
  const user = endpoint && byId(L.users, endpoint.user);
  required(user?.active && (user.end === null || user.end > L.now), 'Identité inactive ou expirée.');
  required(endpoint.internet && endpoint.dns && L.health.idp, 'Fournisseur d’identité inaccessible.');
  endpoint.mfaUser = user.id;
  endpoint.mfaUntil = L.now + 15 * MIN;
  record(L, 'mfa', { device: id, user: user.id, until: endpoint.mfaUntil });
  return endpoint.mfaUntil;
}

function signout(L, id) {
  const endpoint = byId(L.devices, id);
  required(endpoint, 'Poste inconnu.');
  endpoint.mfaUntil = 0;
  endpoint.mfaUser = null;
  record(L, 'signout', { device: id });
  for (const item of L.sessions) {
    if (item.device === id && item.state === 'active') finishSession(L, item, 'SESSION_CLOSED', 'revoked');
  }
}

function updateIdentity(L, id, patch) {
  const user = byId(L.users, id);
  required(user, 'Identité inconnue.');
  for (const [key, value] of Object.entries(patch)) {
    const valid = {
      active: typeof value === 'boolean',
      risk: risks.includes(value),
      end: value === null || Number.isFinite(value),
      groups: Array.isArray(value) && value.every(group => Object.hasOwn(groups, group))
    };
    required(Object.hasOwn(valid, key) && valid[key], 'Modification d’identité invalide.');
  }
  Object.assign(user, clone(patch));
  record(L, 'identity', { user: id, fields: Object.keys(patch) });
  reevaluate(L);
  return user;
}

function updateConnector(L, id, patch) {
  const node = byId(L.connectors, id);
  required(node, 'Connecteur inconnu.');
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'reachable') required(Array.isArray(value) && value.every(app => appByName(L.draft, app) || appByName(L.active, app)), 'Origine inconnue.');
    else if (key === 'latency') required(Number.isFinite(value) && value >= 1 && value <= 3000, 'Latence hors bornes.');
    else required(['online', 'drained'].includes(key) && typeof value === 'boolean', 'État du connecteur invalide.');
  }
  const next = clone(patch);
  if (next.reachable) next.reachable = [...new Set(next.reachable.map(name =>
    (appByName(L.draft, name) ?? appByName(L.active, name)).id))];
  Object.assign(node, next);
  if (node.online) node.heartbeat = L.now;
  record(L, 'connector', { connector: id, fields: Object.keys(patch), online: node.online,
    drained: node.drained, reachable: node.reachable });
  reevaluate(L);
  return node;
}

function updateHealth(L, service, online) {
  required(Object.hasOwn(L.health, service) && typeof online === 'boolean', 'Service inconnu.');
  L.health[service] = online;
  record(L, 'health', { service, online });
  reevaluate(L);
}

function advance(L, minutes) {
  required(Number.isInteger(minutes) && minutes > 0 && minutes <= 1440, 'Avance comprise entre 1 et 1 440 minutes.');
  L.now += minutes * MIN;
  for (const node of L.connectors) {
    if (node.online) node.heartbeat = L.now;
  }
  record(L, 'clock', { minutes });
  reevaluate(L);
}

function validateApp(L, config, app) {
  required(identifier.test(app.id), 'Identifiant attendu : 2 à 40 caractères, lettres minuscules, chiffres et tirets.');
  required(app.name?.trim() && app.owner?.trim(), 'Nom et propriétaire requis.');
  required(hostPattern.test(app.fqdn) && hostPattern.test(app.origin), 'Hôtes DNS complets exigés.');
  required(app.fqdn !== app.origin, 'Les noms publié et d’origine doivent être distincts.');
  required(!config.apps.some(item => item.id !== app.id && item.fqdn === app.fqdn), 'Nom publié déjà utilisé.');
  required(protocols.includes(app.protocol), 'Protocole non pris en charge.');
  required(Number.isInteger(app.port) && app.port >= 1 && app.port <= 65535, 'Port hors plage.');
  required(L.connectors.some(node => node.pool === app.pool), 'Groupe de connecteurs inconnu.');
}

function validateRule(config, policy) {
  required(identifier.test(policy.id), 'Identifiant de règle invalide.');
  required(policy.title?.trim(), 'Libellé de règle requis.');
  required(config.apps.some(app => app.id === policy.app), 'Application inconnue.');
  required(Object.hasOwn(groups, policy.group), 'Groupe inconnu.');
  required(['allow', 'deny'].includes(policy.action), 'Effet inconnu.');
  required(postures.includes(policy.posture), 'Posture inconnue.');
  required(policy.context === 'any' || contexts.includes(policy.context), 'Contexte inconnu.');
  required(risks.includes(policy.risk), 'Niveau de risque inconnu.');
  required(Number.isInteger(policy.ttl) && policy.ttl >= 1 && policy.ttl <= 120, 'Durée entre 1 et 120 minutes.');
}

function stageApp(L, patch) {
  const old = byId(L.draft.apps, patch.id);
  const item = { enabled: true, ...old, ...patch };
  validateApp(L, L.draft, item);
  replace(L.draft.apps, item);
  record(L, 'draft-app', { app: item.id });
  return item;
}

function stageRule(L, patch) {
  const old = byId(L.draft.rules, patch.id);
  const item = { ...rule(patch.id, patch.app, patch.group), ...old, ...patch };
  validateRule(L.draft, item);
  replace(L.draft.rules, item);
  record(L, 'draft-rule', { rule: item.id });
  return item;
}

function removeRule(L, id) {
  required(byId(L.draft.rules, id), 'Règle absente du brouillon.');
  L.draft.rules = L.draft.rules.filter(item => item.id !== id);
  record(L, 'draft-remove-rule', { rule: id });
}

function moveRule(L, id, target) {
  const index = L.draft.rules.findIndex(item => item.id === id);
  required(index >= 0 && Number.isInteger(target) && target >= 0 && target < L.draft.rules.length, 'Position invalide.');
  const [item] = L.draft.rules.splice(index, 1);
  L.draft.rules.splice(target, 0, item);
  record(L, 'draft-order', { rule: id, target });
}

const categories = ['travail', 'sante', 'banque', 'partage', 'inconnu'];
const destinations = [
  { id: 'espace', display: 'Espace projets', host: 'espace.aurora-sport.fr', category: 'travail', pinned: false },
  { id: 'coffre', display: 'Coffre à certificat épinglé', host: 'coffre.aurora-sport.fr', category: 'travail', pinned: true },
  { id: 'mutuelle', display: 'Portail mutuelle', host: 'mutuelle.example', category: 'sante', pinned: false },
  { id: 'banque', display: 'Banque', host: 'banque.example', category: 'banque', pinned: false },
  { id: 'depot', display: 'Partage externe', host: 'depot.example', category: 'partage', pinned: false },
  { id: 'annuaire', display: 'Annuaire externe', host: 'annuaire.example', category: 'inconnu', pinned: false }
];
const dataClasses = ['public', 'interne', 'restreint'];

function stageTls(L, patch) {
  const tls = { ...L.draft.tls, ...clone(patch) };
  required(Array.isArray(tls.categories) && tls.categories.every(key => categories.includes(key)), 'Catégorie TLS inconnue.');
  required(Array.isArray(tls.exclusions) && tls.exclusions.every(key => byId(destinations, key)), 'Destination TLS inconnue.');
  required(tls.exceptionUntil === null || Number.isFinite(tls.exceptionUntil), 'Échéance TLS invalide.');
  L.draft.tls = tls;
  record(L, 'draft-tls', {});
}

function stageWeb(L, patch) {
  const web = { ...L.draft.web, ...clone(patch) };
  required(Array.isArray(web.blocked) && web.blocked.every(key => categories.includes(key)), 'Catégorie web inconnue.');
  required(Array.isArray(web.sanctioned) && web.sanctioned.every(key => byId(destinations, key)), 'Service cloud inconnu.');
  required(['off', 'monitor', 'enforce'].includes(web.dlp), 'Mode DLP inconnu.');
  L.draft.web = web;
  record(L, 'draft-web', {});
}

const workloads = ['billetterie', 'tickets-db', 'mon01', 'maintenance', 'sauvegarde'];
function stageSegment(L, segment) {
  required(identifier.test(segment.id) && workloads.includes(segment.from) && workloads.includes(segment.to) &&
    segment.from !== segment.to && Number.isInteger(segment.port) && segment.port >= 1 &&
    segment.port <= 65535, 'Flux intercharges invalide.');
  replace(L.draft.segments, clone(segment));
  record(L, 'draft-segment', { segment: segment.id });
}

function removeSegment(L, id) {
  required(byId(L.draft.segments, id), 'Flux absent du brouillon.');
  L.draft.segments = L.draft.segments.filter(item => item.id !== id);
  record(L, 'draft-remove-segment', { segment: id });
}

function segmentDecision(L, from, to, port, config = L.active) {
  const match = config.segments.find(item => item.from === from && item.to === to && item.port === port);
  return { from, to, port, verdict: match ? 'allow' : 'deny', rule: match?.id ?? null, version: L.version };
}

function segmentTest(L, from, to, port) {
  required(workloads.includes(from) && workloads.includes(to) && Number.isInteger(port), 'Flux de test invalide.');
  return appendLog(L, 'segment', segmentDecision(L, from, to, port));
}

function stageLegacy(L, patch) {
  const vpn = { ...L.draft.legacy, ...clone(patch) };
  required(Array.isArray(vpn.applications) && vpn.applications.every(id => byId(L.draft.apps, id)), 'Application VPN inconnue.');
  required(vpn.until === null || Number.isFinite(vpn.until), 'Fin de dérogation invalide.');
  L.draft.legacy = vpn;
  record(L, 'draft-legacy', {});
}

function vpnDecision(L, name, config = L.active) {
  const state = config.legacy;
  return state.enabled && state.applications.includes(name) && (state.until === null || state.until > L.now);
}

function dnsProbe(L, id, name) {
  const endpoint = byId(L.devices, id);
  required(endpoint, 'Poste inconnu.');
  const app = appByName(L.active, name);
  const management = name === 'acces.aurora-sport.fr';
  const destination = destinations.find(item => item.host === name);
  const address = endpoint.internet && endpoint.dns && (
    (app?.enabled || management) ? '192.0.2.42' : destination ? '198.51.100.27' : null);
  return record(L, 'dns', { device: id, name, address: address || null, status: address ? 'NOERROR' : endpoint.dns && endpoint.internet ? 'NXDOMAIN' : 'TIMEOUT' });
}

function webDecision(L, request, config = L.active) {
  const endpoint = byId(L.devices, request.device);
  const destination = byId(destinations, request.destination);
  required(endpoint && destination, 'Poste ou destination inconnus.');
  required(dataClasses.includes(request.data) && ['visit', 'upload'].includes(request.operation), 'Opération web inconnue.');
  const { tls, web } = config;
  const result = {
    ...request, user: endpoint.user, category: destination.category, host: destination.host,
    sanctioned: web.sanctioned.includes(destination.id), inspection: 'bypass', version: L.version,
    dlp: 'not-applicable'
  };
  const finish = (verdict, code) => ({ ...result, verdict, code });
  if (!endpoint.internet || !endpoint.dns || !L.health.pep) return finish('unavailable', 'EDGE_UNREACHABLE');
  if (web.blocked.includes(destination.category)) return finish('deny', 'SWG_CATEGORY');
  const excluded = tls.exclusions.includes(destination.id) && (tls.exceptionUntil === null || tls.exceptionUntil > L.now);
  const sensitive = ['sante', 'banque'].includes(destination.category);
  if (tls.enabled && tls.categories.includes(destination.category) && !sensitive && !excluded) {
    if (!endpoint.managed) result.inspection = 'unmanaged';
    else if (!endpoint.trust) return finish('unavailable', 'TLS_UNTRUSTED');
    else if (destination.pinned) return finish('unavailable', 'TLS_PINNING');
    else result.inspection = 'inspected';
  } else if (sensitive) result.inspection = 'privacy';
  else if (excluded) result.inspection = 'exception';
  if (request.operation !== 'upload') return finish('allow', 'WEB_OK');
  if (result.inspection !== 'inspected') {
    result.dlp = 'no-visibility';
    if (web.dlp === 'enforce' && !result.sanctioned) return finish('deny', 'CASB_UNSANCTIONED');
    return finish('allow', 'WEB_NO_CONTENT');
  }
  if (request.data === 'restreint' && !result.sanctioned) {
    if (web.dlp === 'enforce') {
      result.dlp = 'blocked';
      return finish('deny', 'DLP_RESTRICTED');
    }
    if (web.dlp === 'monitor') result.dlp = 'observed';
  } else result.dlp = 'clear';
  return finish('allow', 'WEB_OK');
}

function webTest(L, request) {
  return appendLog(L, 'web', webDecision(L, request));
}

function validateConfig(L, config = L.draft) {
  const errors = [];
  const warnings = [];
  const check = (scope, fn) => {
    try { fn(); }
    catch (error) { errors.push({ scope, text: error.message }); }
  };
  for (const app of config.apps) {
    check(app.id, () => validateApp(L, config, app));
    if (app.enabled && !candidates(L, app).length) warnings.push({ scope: app.id, text: 'Aucun chemin actif vers l’origine.' });
  }
  for (const [index, policy] of config.rules.entries()) {
    check(policy.id, () => validateRule(config, policy));
    if (policy.enabled) {
      const prior = config.rules.slice(0, index).find(item => item.enabled &&
        item.app === policy.app && item.group === policy.group &&
        (item.posture === 'any' || item.posture === policy.posture ||
          (item.posture === 'managed' && policy.posture === 'compliant')) &&
        (item.context === 'any' || item.context === policy.context) &&
        risks.indexOf(item.risk) >= risks.indexOf(policy.risk));
      if (prior) warnings.push({ scope: policy.id, text: 'Règle masquée par ' + prior.id + '.' });
    }
  }
  if (config.tls.enabled && config.tls.categories.some(key => ['sante', 'banque'].includes(key))) {
    errors.push({ scope: 'tls', text: 'Les catégories sensibles doivent sortir du périmètre d’inspection.' });
  }
  if (L.version > 1 && config.legacy.enabled && config.legacy.applications.length &&
      (!config.legacy.ticket.trim() || config.legacy.until === null)) {
    warnings.push({ scope: 'vpn', text: 'Le maintien du VPN doit être rattaché à un ticket et borné dans le temps.' });
  }
  return { errors, warnings };
}

function commit(L, note) {
  required(typeof note === 'string' && note.trim().length >= 5, 'Justification de publication requise (5 caractères minimum).');
  const validation = validateConfig(L);
  required(validation.errors.length === 0, validation.errors.map(row => row.text).join(' '));
  required(JSON.stringify(L.active) !== JSON.stringify(L.draft), 'Brouillon identique à la politique active.');
  L.active = clone(L.draft);
  L.version++;
  L.history.push({ version: L.version, note: note.trim(), time: L.now, config: clone(L.active) });
  record(L, 'publish', { version: L.version, note: note.trim() });
  reevaluate(L);
  return L.version;
}

function rollback(L, version) {
  const entry = L.history.find(item => item.version === version);
  required(entry, 'Révision inconnue.');
  L.draft = clone(entry.config);
  record(L, 'draft-rollback', { version });
  return version;
}

function discard(L) {
  L.draft = clone(L.active);
  record(L, 'draft-discard', {});
}

function changes(L) {
  return Object.keys(L.active).flatMap(section => {
    const before = L.active[section];
    const after = L.draft[section];
    if (JSON.stringify(before) === JSON.stringify(after)) return [];
    if (!Array.isArray(before)) return [{ section, id: section, type: 'update', before, after }];
    const ids = [...new Set([...before, ...after].map(row => row.id))];
    const rows = ids.flatMap(id => {
      const a = byId(before, id);
      const b = byId(after, id);
      if (JSON.stringify(a) === JSON.stringify(b)) return [];
      return [{ section, id, type: !a ? 'add' : !b ? 'remove' : 'update', before: a, after: b }];
    });
    if (section === 'rules' && before.map(row => row.id).filter(id => byId(after, id)).join() !==
        after.map(row => row.id).filter(id => byId(before, id)).join()) {
      rows.push({ section, id: 'ordre', type: 'reorder', before: before.map(row => row.id), after: after.map(row => row.id) });
    }
    return rows;
  });
}

function metrics(L, minutes = 60) {
  const events = L.log.filter(row => row.time >= L.now - minutes * MIN && row.kind === 'access');
  const allowed = events.filter(row => row.verdict === 'allow');
  const latency = allowed.map(row => row.latency).sort((a, b) => a - b);
  const byApp = L.active.apps.map(app => {
    const rows = events.filter(row => row.app === app.id);
    return {
      id: app.id, total: rows.length, allowed: rows.filter(row => row.verdict === 'allow').length,
      denied: rows.filter(row => row.verdict === 'deny').length,
      challenged: rows.filter(row => row.verdict === 'challenge').length,
      unavailable: rows.filter(row => row.verdict === 'unavailable').length
    };
  });
  return {
    total: events.length, allowed: allowed.length, denied: events.filter(row => row.verdict === 'deny').length,
    challenged: events.filter(row => row.verdict === 'challenge').length,
    unavailable: events.filter(row => row.verdict === 'unavailable').length,
    p95: latency.length ? latency[Math.ceil(0.95 * latency.length) - 1] : null,
    byApp, active: L.sessions.filter(item => item.state === 'active').length,
    published: L.active.apps.filter(app => app.enabled).length,
    vpn: L.active.apps.filter(app => vpnDecision(L, app.id)).length
  };
}

function matrix(L, rows, draft = false) {
  const config = draft ? L.draft : L.active;
  return rows.map(({ expected, ...request }) => {
    const result = decide(L, request, config, { hypothetical: true });
    const pass = expected === result.verdict;
    return { ...result, expected, pass };
  });
}

function saveMatrix(L, rows, draft = false) {
  required(rows.length > 0 && rows.length <= 30, 'Prévois de 1 à 30 cas de validation.');
  const results = matrix(L, rows, draft);
  return record(L, 'matrix', { draft, version: L.version, results });
}


// Les trajets SASE partagent le même registre d’applications et les mêmes contrôles SSE.
// Les capacités sont exprimées en Mbit/s et les mesures de chemin en millisecondes.
const sites = [
  { id: 'siege', name: 'Siège', cohort: 'Postes et applications internes' },
  { id: 'stade', name: 'Stade', cohort: 'Billetterie et exploitation jour de match' },
  { id: 'boutique', name: 'Boutique', cohort: 'Terminaux de vente et services cloud' }
];

const serviceProfiles = [
  {
    id: 'vente', name: 'Vente au guichet', device: 'sd-lea01', app: 'billetterie',
    transport: 'private', class: 'interactive', maxLatency: 150, maxJitter: 28,
    maxLoss: 1.5, bandwidth: 4, minimum: 1, owner: 'Billetterie'
  },
  {
    id: 'projets', name: 'Espace projets', device: 'pc-th01', destination: 'espace',
    transport: 'web', class: 'standard', maxLatency: 250, maxJitter: 60,
    maxLoss: 3, bandwidth: 12, minimum: 2, owner: 'Commerce'
  },
  {
    id: 'admin', name: 'Administration privée', device: 'adm-ql01', app: 'bastion',
    transport: 'private', class: 'interactive', maxLatency: 180, maxJitter: 35,
    maxLoss: 2, bandwidth: 2, minimum: 1, owner: 'Infrastructure'
  },
  {
    id: 'synchronisation', name: 'Synchronisation de fichiers', device: 'pc-th01', destination: 'espace',
    transport: 'web', class: 'bulk', maxLatency: 480, maxJitter: 125,
    maxLoss: 5, bandwidth: 36, minimum: 5, owner: 'Commerce'
  },
  {
    id: 'suivi', name: 'Supervision intersites', device: 'adm-ql01', to: 'stade',
    transport: 'intersite', class: 'standard', maxLatency: 160, maxJitter: 60,
    maxLoss: 3, bandwidth: 5, minimum: 1, owner: 'Service Desk'
  }
];

const edges = [
  { id: 'paris', name: 'Paris', region: 'eu-west-3', jurisdiction: 'France' },
  { id: 'francfort', name: 'Francfort', region: 'eu-central-1', jurisdiction: 'Union européenne' }
];

const linkTypes = {
  fibre: 'Fibre principale',
  secours: 'Internet secondaire',
  cellulaire: 'Cellulaire de secours'
};

const queueClasses = {
  interactive: 'Interactif',
  standard: 'Standard',
  bulk: 'Volumineux'
};

const trafficOrder = { interactive: 0, standard: 1, bulk: 2 };

function makeFabric() {
  const links = sites.flatMap((site, index) => [
    { id: site.id + '-fibre', site: site.id, type: 'fibre', edge: 'paris',
      online: true, carrier: 'Transit A', capacity: 100 - index * 20,
      busy: 24 + index * 5, latency: 13 + index * 3, jitter: 4 + index, loss: .2 },
    { id: site.id + '-internet', site: site.id, type: 'secours', edge: 'francfort',
      online: true, carrier: 'Transit B', capacity: 66 - index * 10,
      busy: 12 + index * 5, latency: 43 + index * 4, jitter: 12 + index, loss: .7 },
    { id: site.id + '-cellulaire', site: site.id, type: 'cellulaire', edge: 'paris',
      online: true, carrier: 'Mobile C', capacity: 21 - index * 2,
      busy: 6 + index, latency: 48 + index * 4, jitter: 25 + index, loss: 1.4 }
  ]);
  return {
    links, points: edges.map(edge => ({ id: edge.id, online: true, inspected: true, load: 18 })),
    plans: [], observations: [], revision: 1
  };
}

function fabric(L) {
  return L.fabric ?? makeFabric();
}

function fabricForUpdate(L) {
  L.fabric ??= makeFabric();
  return L.fabric;
}

function fabricNumber(value, min, max, title) {
  required(Number.isFinite(value) && value >= min && value <= max,
    title + ' doit être compris entre ' + min + ' et ' + max + '.');
}

function linkPatch(L, id, patch) {
  const active = fabric(L);
  const old = byId(active.links, id);
  required(old, 'Liaison inconnue.');
  const fields = {
    online: [0, 0, 'État'],
    capacity: [1, 10000, 'Capacité'],
    busy: [0, 10000, 'Charge de fond'],
    latency: [1, 4000, 'Latence'],
    jitter: [0, 2000, 'Variation du délai'],
    loss: [0, 100, 'Perte']
  };
  for (const [key, value] of Object.entries(patch)) {
    required(Object.hasOwn(fields, key), 'Propriété de liaison inconnue.');
    if (key === 'online') required(typeof value === 'boolean', 'État de liaison invalide.');
    else fabricNumber(value, ...fields[key]);
  }
  const next = { ...old, ...patch };
  required(next.busy <= next.capacity, 'La charge de fond dépasse la capacité de la liaison.');
  const target = fabricForUpdate(L);
  replace(target.links, next);
  target.revision++;
  record(L, 'fabric-link', { link: id, before: old, after: next, revision: target.revision });
  return next;
}

function edgePatch(L, id, patch) {
  const old = byId(fabric(L).points, id);
  required(old, 'Point de présence inconnu.');
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'load') fabricNumber(value, 0, 100, 'Occupation');
    else required(['online', 'inspected'].includes(key) && typeof value === 'boolean', 'État de point de présence invalide.');
  }
  const target = fabricForUpdate(L);
  const next = { ...old, ...patch };
  replace(target.points, next);
  target.revision++;
  record(L, 'fabric-edge', { edge: id, before: old, after: next, revision: target.revision });
  return next;
}

const fabricMessages = {
  LINK_DOWN: 'La liaison locale ne transporte plus de trafic.',
  EDGE_DOWN: 'Le point de présence associé ne répond pas.',
  EDGE_SATURATED: 'La file du point de présence est saturée.',
  INSPECTION_DOWN: 'L’inspection demandée est indisponible sur ce point de présence.',
  DESTINATION_DOWN: 'Le site destinataire ne dispose d’aucune liaison vers ce point de présence.',
  LATENCY: 'Le délai total excède l’objectif du parcours.',
  JITTER: 'La variation du délai dépasse la tolérance.',
  LOSS: 'La perte composée dépasse la tolérance.',
  CAPACITY: 'La capacité résiduelle ne permet pas le débit demandé.'
};

function readIntent(intent) {
  const site = byId(sites, intent.site);
  const profile = byId(serviceProfiles, intent.profile);
  const endpoint = intent.endpoint || profile?.device;
  required(site && profile, 'Site ou parcours SASE inconnu.');
  const mode = intent.mode ?? 'strict';
  required(['strict', 'degraded'].includes(mode), 'Mode de sélection inconnu.');
  const bandwidth = intent.bandwidth ?? profile.bandwidth;
  fabricNumber(bandwidth, profile.minimum, 1000, 'Débit demandé');
  const exclusions = intent.exclusions ?? [];
  required(Array.isArray(exclusions) && exclusions.every(id => byId(edges, id)), 'Exclusion de point de présence invalide.');
  return { site: site.id, profile: profile.id, mode, bandwidth, endpoint, exclusions: [...new Set(exclusions)] };
}

function destinationTransit(state, intent, profile, source) {
  if (profile.transport !== 'intersite') return null;
  const target = profile.to === intent.site ? 'siege' : profile.to;
  return state.links.filter(link => link.site === target && link.edge === source.edge && link.online)
    .sort((a, b) => a.latency - b.latency || b.capacity - b.busy - (a.capacity - a.busy) || a.id.localeCompare(b.id))[0];
}

function applicationOutcome(L, intent, profile) {
  if (profile.transport === 'intersite') return { verdict: 'allow', code: 'INTERSITE', latency: 10 };
  if (profile.transport === 'web') {
    const verdict = webDecision(L, { device: intent.endpoint, destination: profile.destination, operation: 'visit', data: 'public' });
    return { ...verdict, latency: verdict.inspection === 'inspected' ? 39 : 27 };
  }
  const endpoint = byId(L.devices, intent.endpoint);
  const decision = decide(L, { device: intent.endpoint, user: endpoint?.user, app: profile.app });
  // Le délai du moteur ZTNA inclut déjà un trajet poste–point de présence.
  const node = byId(L.connectors, decision.connector);
  return { ...decision, latency: node?.latency ?? null };
}

function combineLoss(a, b) {
  return Number((100 * (1 - (1 - a / 100) * (1 - b / 100))).toFixed(2));
}

function measureCandidate(state, intent, profile, auth, source, reservations) {
  const point = byId(state.points, source.edge);
  const remote = destinationTransit(state, intent, profile, source);
  const inUse = id => reservations[id] ?? 0;
  const baseHeadroom = source.capacity - source.busy - inUse(source.id);
  const headroom = remote ? Math.min(baseHeadroom, remote.capacity - remote.busy - inUse(remote.id)) : baseHeadroom;
  const edgeDelay = Math.round(point.load * .45);
  const latency = source.latency + edgeDelay + (remote?.latency ?? 0) + (auth.latency ?? 0);
  const jitter = source.jitter + (remote?.jitter ?? 0) + Math.round(point.load * .08);
  const loss = combineLoss(source.loss, remote?.loss ?? 0);
  const blocks = [];
  if (!source.online) blocks.push('LINK_DOWN');
  if (!point.online) blocks.push('EDGE_DOWN');
  if (point.load >= 98) blocks.push('EDGE_SATURATED');
  if (auth.inspection === 'inspected' && !point.inspected) blocks.push('INSPECTION_DOWN');
  if (profile.transport === 'intersite' && !remote) blocks.push('DESTINATION_DOWN');
  if (intent.exclusions.includes(point.id)) blocks.push('EDGE_EXCLUDED');
  const serviceGaps = [];
  if (latency > profile.maxLatency) serviceGaps.push('LATENCY');
  if (jitter > profile.maxJitter) serviceGaps.push('JITTER');
  if (loss > profile.maxLoss) serviceGaps.push('LOSS');
  if (headroom < intent.bandwidth) serviceGaps.push('CAPACITY');
  return {
    link: source.id, carrier: source.carrier, edge: point.id, remote: remote?.id ?? null,
    latency, jitter, loss, headroom, blocks, serviceGaps,
    hardPass: !blocks.length,
    strictPass: !blocks.length && !serviceGaps.length,
    usable: !blocks.length && headroom >= profile.minimum && loss < 100
  };
}

function pathRank(a, b) {
  return a.latency - b.latency || a.jitter - b.jitter || a.loss - b.loss ||
    b.headroom - a.headroom || a.link.localeCompare(b.link);
}

function evaluateFabric(L, request, explicitState = fabric(L), reservations = {}) {
  const intent = readIntent(request);
  const profile = byId(serviceProfiles, intent.profile);
  const application = applicationOutcome(L, intent, profile);
  const candidates = explicitState.links.filter(link => link.site === intent.site).map(link =>
    measureCandidate(explicitState, intent, profile, application, link, reservations)).sort(pathRank);
  const normal = candidates.find(row => row.strictPass);
  const reserve = intent.mode === 'degraded' && candidates.find(row => row.usable);
  const chosen = normal ?? (reserve || null);
  const allowed = application.verdict === 'allow';
  return {
    intent, application, profile: profile.name, owner: profile.owner,
    network: !chosen ? 'unavailable' : normal ? 'allow' : 'monitor',
    verdict: !allowed ? application.verdict : !chosen ? 'unavailable' : normal ? 'allow' : 'monitor',
    code: !allowed ? application.code : !chosen ? 'NO_ELIGIBLE_PATH' : normal ? 'FABRIC_OK' : 'FABRIC_DEGRADED',
    chosen, candidates,
    demand: intent.bandwidth,
    allocated: allowed && chosen ? Math.min(chosen.headroom, intent.bandwidth) : 0,
    policyVersion: L.version, fabricRevision: explicitState.revision
  };
}

function observeFabric(L, request) {
  const result = evaluateFabric(L, request);
  const state = fabricForUpdate(L);
  const item = record(L, 'fabric-probe', { result });
  state.observations.push(item);
  if (state.observations.length > 100) state.observations.shift();
  return item;
}

function fabricPlan(L, raw) {
  const state = fabric(L);
  const id = String(raw.id ?? '').trim();
  const description = String(raw.description ?? '').trim();
  required(identifier.test(id), 'Identifiant de scénario invalide.');
  required(description.length > 2 && description.length <= 160, 'Description entre 3 et 160 caractères.');
  required(Array.isArray(raw.flows) && raw.flows.length > 0 && raw.flows.length <= 20, 'Prévois de 1 à 20 demandes.');
  required(byId(state.plans, id) || state.plans.length < 20, 'Le nombre de scénarios est limité à 20.');
  const flowIds = new Set();
  const flows = raw.flows.map(flow => {
    required(identifier.test(flow.id) && !flowIds.has(flow.id), 'Identifiant de demande vide ou déjà utilisé.');
    flowIds.add(flow.id);
    return { ...readIntent(flow), id: flow.id };
  });
  const result = { id, description, flows, updated: L.now };
  replace(fabricForUpdate(L).plans, result);
  record(L, 'fabric-plan', { plan: id, count: flows.length });
  return result;
}

function removeFabricPlan(L, id) {
  const current = fabric(L);
  required(byId(current.plans, id), 'Scénario inconnu.');
  fabricForUpdate(L).plans = current.plans.filter(item => item.id !== id);
  record(L, 'fabric-remove-plan', { plan: id });
}

function runFabricPlan(L, id, out = {}) {
  const active = fabric(L);
  const plan = byId(active.plans, id);
  required(plan, 'Scénario inconnu.');
  const unavailable = out.links ?? [];
  const exclude = out.edges ?? [];
  required(Array.isArray(unavailable) && unavailable.every(id => byId(active.links, id)), 'Interruption de liaison invalide.');
  required(Array.isArray(exclude) && exclude.every(id => byId(active.points, id)), 'Interruption de présence invalide.');
  const state = {
    ...active,
    links: active.links.map(link => unavailable.includes(link.id) ? { ...link, online: false } : link),
    points: active.points.map(point => exclude.includes(point.id) ? { ...point, online: false } : point)
  };
  const reservations = {};
  const sequence = [...plan.flows].sort((a, b) =>
    trafficOrder[byId(serviceProfiles, a.profile).class] - trafficOrder[byId(serviceProfiles, b.profile).class]);
  const results = sequence.map(flow => {
    const result = evaluateFabric(L, flow, state, reservations);
    if (result.allocated > 0) {
      for (const link of [result.chosen.link, result.chosen.remote].filter(Boolean)) {
        reservations[link] = (reservations[link] ?? 0) + result.allocated;
      }
    }
    return { id: flow.id, ...result };
  });
  return {
    plan: id, outage: { links: [...unavailable], edges: [...exclude] }, results, reservations,
    totalRequested: results.reduce((sum, item) => sum + item.demand, 0),
    totalAllocated: results.reduce((sum, item) => sum + item.allocated, 0),
    policyVersion: L.version, fabricRevision: state.revision
  };
}

function captureFabricPlan(L, id, out) {
  const report = runFabricPlan(L, id, out);
  const state = fabricForUpdate(L);
  const item = record(L, 'fabric-study', { report });
  state.observations.push(item);
  if (state.observations.length > 100) state.observations.shift();
  return item;
}

function compareFabricReports(base, degraded) {
  const ids = [...new Set([...base.results, ...degraded.results].map(row => row.id))];
  return ids.map(id => {
    const before = byId(base.results, id);
    const after = byId(degraded.results, id);
    return {
      id, before: before?.verdict ?? null, after: after?.verdict ?? null,
      from: before?.chosen?.link ?? null, to: after?.chosen?.link ?? null,
      latencyDelta: before?.chosen && after?.chosen ? after.chosen.latency - before.chosen.latency : null,
      allocationDelta: (after?.allocated ?? 0) - (before?.allocated ?? 0),
      changed: before?.code !== after?.code || before?.chosen?.link !== after?.chosen?.link
    };
  });
}

// Le portefeuille de migration est distinct des routes effectivement publiées.
const migrationWaves = {
  inventory: 'Inventaire',
  pilot: 'Pilote',
  dual: 'Coexistence',
  ready: 'Retrait admissible',
  retired: 'Retirée'
};
const migrationChecks = {
  inventory: 'Dépendances et usage identifiés',
  service: 'Parcours métier sur la publication',
  negative: 'Accès hors périmètre refusé',
  degraded: 'Solution de continuité validée',
  support: 'Procédure et propriétaire confirmés'
};

function migrationBase() {
  return { entries: [], checkpoints: [] };
}

function migrationDetail(L, id) {
  const app = byId(L.active.apps, id) ?? byId(L.draft.apps, id);
  required(app, 'Application absente du portefeuille.');
  const item = byId(L.migration?.entries ?? [], id);
  return item ?? {
    id, wave: 'inventory', owner: app.owner, ticket: '', fallback: '',
    checks: {}, dependencies: [], updated: L.now
  };
}

function updateMigration(L, id, raw) {
  const previous = migrationDetail(L, id);
  const owner = String(raw.owner ?? previous.owner).trim();
  const ticket = String(raw.ticket ?? previous.ticket).trim();
  const fallback = String(raw.fallback ?? previous.fallback).trim();
  const dependencies = raw.dependencies ?? previous.dependencies;
  required(owner.length >= 2 && owner.length <= 70, 'Propriétaire entre 2 et 70 caractères.');
  required(ticket.length <= 24, 'Référence de changement trop longue.');
  required(fallback.length <= 330, 'Procédure de retour limitée à 330 caractères.');
  required(Array.isArray(dependencies) && dependencies.length <= 12, 'Douze dépendances maximum par application.');
  const normalized = [...new Set(dependencies.map(value => String(value).trim()).filter(Boolean))];
  required(normalized.every(value => value.length <= 75), 'Une dépendance doit tenir en 75 caractères.');
  const next = { ...previous, owner, ticket, fallback, dependencies: normalized, updated: L.now };
  L.migration ??= migrationBase();
  replace(L.migration.entries, next);
  record(L, 'migration-edit', { app: id, owner, ticket, dependencies: normalized.length });
  return next;
}

function proofAccess(L, id, eventId, expected) {
  return L.log.find(row => row.id === eventId && row.kind === 'access' && row.app === id && row.verdict === expected);
}

function migrationProof(L, id, check, raw = {}) {
  const previous = migrationDetail(L, id);
  required(Object.hasOwn(migrationChecks, check), 'Contrôle de migration inconnu.');
  const reference = Number(raw.reference || 0);
  const comment = String(raw.comment ?? '').trim();
  let version = L.version;
  if (check === 'service' || check === 'negative') {
    const proof = proofAccess(L, id, reference, check === 'service' ? 'allow' : 'deny');
    required(proof, 'La référence ne correspond pas à la transaction attendue.');
    version = proof.version;
  } else {
    required(comment.length >= 10, 'Décris la vérification en dix caractères au minimum.');
  }
  required(comment.length <= 300, 'Le commentaire est limité à 300 caractères.');
  const next = {
    ...previous, updated: L.now,
    checks: { ...previous.checks, [check]: { reference, comment, time: L.now, version } }
  };
  L.migration ??= migrationBase();
  replace(L.migration.entries, next);
  record(L, 'migration-proof', { app: id, check, reference, version });
  return next;
}

function migrationGates(L, id) {
  const item = migrationDetail(L, id);
  const active = byId(L.active.apps, id);
  const proofVersion = item.checks.service?.version;
  const changesAfter = proofVersion !== undefined && L.history.some((entry, index) => {
    if (entry.version <= proofVersion) return false;
    const before = L.history[index - 1]?.config;
    if (!before) return true;
    const resource = config => [byId(config.apps, id), config.rules.filter(rule => rule.app === id)];
    return JSON.stringify(resource(entry.config)) !== JSON.stringify(resource(before));
  });
  return [
    { id: 'published', title: 'Ressource publiée', pass: !!active?.enabled, detail: active?.fqdn ?? 'Publication absente' },
    { id: 'fallback', title: 'Repli identifié', pass: item.ticket.length > 2 && item.fallback.length > 10, detail: item.ticket },
    ...Object.entries(migrationChecks).map(([key, title]) => {
      const row = item.checks[key];
      const reusable = row && (!(key === 'service' || key === 'negative') || row.version === proofVersion && !changesAfter);
      return { id: key, title, pass: !!reusable, detail: row ? 'v' + row.version : 'À produire' };
    }),
    { id: 'legacy', title: 'Route VPN effectivement retirée', pass: !vpnDecision(L, id), detail: item.wave }
  ];
}

function advanceMigration(L, id, next) {
  const current = migrationDetail(L, id);
  required(Object.hasOwn(migrationWaves, next), 'Vague inconnue.');
  const order = Object.keys(migrationWaves);
  const index = order.indexOf(next);
  const before = order.indexOf(current.wave);
  required(index === before + 1 || index === before - 1, 'Choisis l’étape adjacente.');
  const gates = migrationGates(L, id);
  const check = gate => gates.find(row => row.id === gate)?.pass;
  if (index > before) {
    if (next === 'pilot') required(check('inventory'), 'Confirme l’inventaire avant d’ouvrir le pilote.');
    if (next === 'dual') required(check('published') && check('service'), 'Prouve la publication et une tentative favorable.');
    if (next === 'ready') required(gates.filter(row => row.id !== 'legacy').every(row => row.pass),
      'Le dossier contient encore des contrôles non validés.');
    if (next === 'retired') required(gates.every(row => row.pass), 'Prouve le retrait effectif et complète le dossier.');
  }
  const item = { ...current, updated: L.now, wave: next };
  L.migration ??= migrationBase();
  replace(L.migration.entries, item);
  const step = record(L, 'migration-wave', { app: id, from: current.wave, to: next, gates });
  L.migration.checkpoints.push(step);
  if (L.migration.checkpoints.length > 100) L.migration.checkpoints.shift();
  return item;
}

function migrationReport(L) {
  const apps = [...new Set([...L.active.apps, ...L.draft.apps].map(row => row.id))];
  const rows = apps.map(id => {
    const item = migrationDetail(L, id);
    const gates = migrationGates(L, id);
    return { ...item, gates, vpn: vpnDecision(L, id), ready: gates.filter(row => row.id !== 'legacy').every(row => row.pass) };
  });
  return {
    rows, target: rows.length, verified: rows.filter(row => row.ready).length,
    retired: rows.filter(row => !row.vpn && row.wave === 'retired').length, residual: rows.filter(row => row.vpn).length
  };
}


// L’assurance de politique compare des décisions avec les mêmes signaux et
// sépare les changements d’autorisation des changements de disponibilité.
function policyRevision(L, key) {
  if (key === 'active') return { version: L.version, config: L.active, tag: 'active' };
  if (key === 'draft') return { version: L.version, config: L.draft, tag: 'draft' };
  const entry = L.history.find(row => row.version === Number(key));
  required(entry, 'Révision de comparaison inconnue.');
  return { version: entry.version, config: entry.config, tag: String(entry.version) };
}

function policyFingerprint(config) {
  // Sert à détecter une modification du brouillon entre recette et publication.
  // Une chaîne JSON complète évite de traiter une collision comme une approbation.
  return JSON.stringify(config);
}

function accessScope(L, selected, config) {
  const filter = selected ?? {};
  const applications = [...new Set(config.flatMap(entry => entry.apps.map(app => app.id)))];
  const chosen = filter.apps?.length ? filter.apps : applications;
  const endpoints = filter.devices?.length ? filter.devices : L.devices.map(device => device.id);
  const known = chosen.every(app => applications.includes(app)) && endpoints.every(id => byId(L.devices, id));
  required(known, 'La portée contient une application ou un poste inconnu.');
  const contextList = filter.contexts?.length ? filter.contexts : ['actual'];
  required(contextList.every(context => context === 'actual' || contexts.includes(context)), 'Contexte de recette inconnu.');
  const mfaList = filter.mfa === 'both' ? [false, true] : [undefined];
  const variants = contextList.length * mfaList.length * endpoints.length * chosen.length;
  required(variants <= 350, 'La comparaison est limitée à 350 combinaisons par étude.');
  return chosen.flatMap(app => endpoints.flatMap(id => contextList.flatMap(context => mfaList.map(mfa => {
    const endpoint = byId(L.devices, id);
    return {
      app, device: id, user: endpoint.user,
      ...(context === 'actual' ? {} : { context }),
      ...(mfa === undefined ? {} : { mfa })
    };
  }))));
}

function summarizeComparison(old, next) {
  if (old.verdict === next.verdict && old.code === next.code && old.rule === next.rule &&
      old.connector === next.connector && old.ttl === next.ttl) return 'stable';
  if (old.authorization !== next.authorization) {
    return next.authorization === 'allow' ? 'granted' : 'removed';
  }
  if (old.verdict === 'allow' && next.verdict !== 'allow') return 'regression';
  if (old.verdict !== 'allow' && next.verdict === 'allow') return 'restored';
  if (old.verdict !== next.verdict || old.code !== next.code) return 'decision';
  return 'path';
}

function comparePolicy(L, before, after, scope) {
  const first = policyRevision(L, before);
  const second = policyRevision(L, after);
  const requests = accessScope(L, scope, [first.config, second.config]);
  const rows = requests.map((request, index) => {
    const source = decide(L, request, first.config, { hypothetical: true });
    const target = decide(L, request, second.config, { hypothetical: true });
    return {
      id: index + 1, request, type: summarizeComparison(source, target),
      before: {
        verdict: source.verdict, code: source.code, rule: source.rule, connector: source.connector,
        ttl: source.ttl, posture: source.posture.state, authorization: source.authorization
      },
      after: {
        verdict: target.verdict, code: target.code, rule: target.rule, connector: target.connector,
        ttl: target.ttl, posture: target.posture.state, authorization: target.authorization
      }
    };
  });
  const counts = rows.reduce((acc, row) => {
    acc[row.type] = (acc[row.type] ?? 0) + 1;
    return acc;
  }, {});
  const deltas = rows.filter(row => row.type !== 'stable');
  return {
    before: first.tag, after: second.tag, counts, deltas,
    total: rows.length, version: L.version, time: L.now
  };
}

function predicateStrength(policy) {
  const postureScore = postures.indexOf(policy.posture);
  const riskScore = risks.length - risks.indexOf(policy.risk) - 1;
  return { postureScore, riskScore, mfa: policy.mfa ? 1 : 0, context: policy.context === 'any' ? 0 : 1 };
}

function predicatesOverlap(a, b) {
  return a.app === b.app && (a.context === 'any' || b.context === 'any' || a.context === b.context);
}

function priorityFindings(L, config) {
  const notes = [];
  for (const [index, rule] of config.rules.entries()) {
    if (!rule.enabled || rule.action !== 'allow') continue;
    const strength = predicateStrength(rule);
    for (const next of config.rules.slice(index + 1)) {
      if (!next.enabled || !predicatesOverlap(rule, next)) continue;
      const overlap = L.users.filter(user => user.active && (user.end === null || user.end > L.now) &&
        user.groups.includes(rule.group) && user.groups.includes(next.group));
      if (!overlap.length) continue;
      const candidate = predicateStrength(next);
      const relaxed = Object.keys(strength).filter(key => strength[key] < candidate[key]);
      if (next.action === 'deny' || relaxed.length) {
        notes.push({
          code: next.action === 'deny' ? 'DENY_AFTER_ALLOW' : 'WEAK_RULE_FIRST',
          severity: 'warn', rule: rule.id, after: next.id, app: rule.app,
          users: overlap.map(user => user.id), conditions: relaxed,
          text: next.action === 'deny' ? 'Certains sujets appartiennent aux deux groupes. Le premier accès peut précéder le refus.' :
            'Une règle plus permissive précède un contrôle plus exigeant pour des sujets communs.'
        });
      }
    }
  }
  return notes;
}

function exposureFindings(L, config) {
  const findings = [];
  for (const rule of config.rules.filter(row => row.enabled && row.action === 'allow')) {
    const app = byId(config.apps, rule.app);
    if (!app?.enabled) continue;
    const privileged = app.id === 'bastion' || app.protocol === 'tcp';
    const external = rule.group === 'vendor';
    if (privileged && (!rule.mfa || rule.posture !== 'compliant' || rule.risk !== 'low')) {
      findings.push({
        code: 'PRIVILEGED_WITHOUT_STRONG_SIGNALS', severity: 'bad', app: app.id, rule: rule.id,
        text: 'Cette publication TCP demande une révision du MFA, de la conformité et du risque maximal.'
      });
    }
    if (external && (!rule.mfa || rule.ttl > 30 || rule.context === 'any')) {
      findings.push({
        code: 'VENDOR_WIDE_WINDOW', severity: 'warn', app: app.id, rule: rule.id,
        text: 'La politique externe laisse une condition de fenêtre, de contexte ou de MFA insuffisamment bornée.'
      });
    }
    if (external) {
      const unbounded = L.users.filter(user => user.active && user.groups.includes(rule.group) && user.end === null);
      if (unbounded.length) findings.push({
        code: 'VENDOR_NO_EXPIRY', severity: 'bad', app: app.id, rule: rule.id, users: unbounded.map(user => user.id),
        text: 'Une identité externe du groupe est active sans date de fin.'
      });
    }
  }
  for (const app of config.apps) {
    if (!app.enabled) continue;
    const nodes = candidates(L, app);
    if (!nodes.length) findings.push({
      code: 'ORIGIN_UNREACHABLE', severity: 'bad', app: app.id,
      text: 'Aucun connecteur actuellement éligible vers l’origine.'
    });
    else if (nodes.length === 1) findings.push({
      code: 'SINGLE_ORIGIN_PATH', severity: 'warn', app: app.id, node: nodes[0].id,
      text: 'Un seul connecteur éligible vers l’origine. Vérifie le traitement du mode dégradé.'
    });
  }
  return findings;
}

function auditPolicy(L, key = 'draft') {
  const { config, tag, version } = policyRevision(L, key);
  const checks = validateConfig(L, config);
  const rules = priorityFindings(L, config);
  const exposure = exposureFindings(L, config);
  const activeAccess = L.sessions.filter(row => row.state === 'active').map(item => {
    const result = decide(L, item, config);
    return {
      id: item.id, user: item.user, app: item.app, device: item.device,
      status: result.verdict, code: result.code, remaining: Math.max(0, item.expires - L.now)
    };
  });
  return { key: tag, version, ...checks, findings: [...rules, ...exposure], activeAccess };
}

function compileCoverage(result) {
  const groups = new Map();
  for (const row of result) {
    const current = groups.get(row.app) ?? { app: row.app, pass: 0, fail: 0, positive: 0, negative: 0, other: 0 };
    if (row.pass) current.pass++;
    else current.fail++;
    if (row.expected === 'allow') current.positive++;
    else if (row.expected === 'deny') current.negative++;
    else current.other++;
    groups.set(row.app, current);
  }
  return Array.from(groups.values());
}

function qualifyDraft(L, testRows, ticket) {
  const reference = String(ticket ?? '').trim();
  required(reference.length >= 5 && reference.length <= 48, 'Le ticket doit tenir entre 5 et 48 caractères.');
  required(Array.isArray(testRows) && testRows.length > 0 && testRows.length <= 30, 'Ajoute 1 à 30 cas de preuve.');
  const scope = testRows.map(row => {
    required(['allow', 'deny', 'challenge', 'unavailable'].includes(row.expected), 'Un verdict attendu est obligatoire.');
    required(byId(L.users, row.user) && byId(L.devices, row.device) && byId(L.draft.apps, row.app), 'Le cas référence un objet inconnu.');
    required(row.context === undefined || contexts.includes(row.context), 'Le contexte attendu est invalide.');
    required(row.mfa === undefined || typeof row.mfa === 'boolean', 'La preuve MFA hypothétique doit être explicite.');
    return { ...row };
  });
  const cases = matrix(L, scope, true);
  const coverage = compileCoverage(cases);
  const findings = auditPolicy(L, 'draft');
  const touched = [...new Set(changes(L).flatMap(row => {
    if (row.section === 'apps') return [row.id];
    if (row.section === 'rules') {
      if (row.type === 'reorder') return L.draft.rules.map(rule => rule.app);
      return [row.before?.app, row.after?.app].filter(Boolean);
    }
    return [];
  }))];
  const uncovered = touched.filter(id => byId(L.draft.apps, id)?.enabled &&
    !coverage.some(row => row.app === id && row.positive > 0 && row.negative > 0));
  const ok = cases.every(row => row.pass) && !findings.errors.length && !uncovered.length;
  const stored = record(L, 'draft-review', {
    ticket: reference, version: L.version, coverage, scope, touched, uncovered, ok,
    cases: cases.map(row => ({
      app: row.app, device: row.device, user: row.user, verdict: row.verdict, expected: row.expected,
      code: row.code, pass: row.pass
    })),
    fingerprint: policyFingerprint(L.draft)
  });
  L.changeReviews ??= [];
  L.changeReviews.push(stored);
  if (L.changeReviews.length > 12) L.changeReviews.shift();
  return stored;
}

function publishQualified(L, id, note) {
  const review = (L.changeReviews ?? []).find(row => row.id === id);
  required(review?.ok, 'Le relevé sélectionné ne satisfait pas tous les contrôles.');
  required(review.version === L.version && review.fingerprint === policyFingerprint(L.draft),
    'Le brouillon ou la politique active a changé depuis la recette.');
  const retest = matrix(L, review.scope, true);
  required(retest.every(row => row.pass), 'Un signal en direct a changé le résultat. Relance la recette.');
  const reason = String(note ?? '').trim();
  required(reason.length >= 5, 'Le motif de publication doit tenir en cinq caractères au minimum.');
  const version = commit(L, review.ticket + ' — ' + reason);
  record(L, 'qualified-publish', { review: id, ticket: review.ticket, version });
  return version;
}

// Le rapport de session associe l’instant et la version d’ouverture au motif de fin.
// Il reste utile si le journal glissant a purgé certaines transactions.
function sessionEvidence(L, id) {
  const item = byId(L.sessions, id);
  required(item, 'Session inconnue.');
  const transactions = L.log.filter(row => row.session === id).sort((a, b) => a.id - b.id);
  const opened = transactions.find(row => row.kind === 'access');
  const closed = transactions.find(row => row.kind === 'termination');
  const version = L.history.find(row => row.version === item.version);
  const endpoint = byId(L.devices, item.device);
  const current = decide(L, item);
  const lastChange = L.ev.filter(row => row.id > (opened?.id ?? 0) && [
    'publish', 'connector', 'endpoint', 'identity', 'health', 'clock', 'attestation', 'signout'
  ].includes(row.kind)).filter(row => {
    if (row.kind === 'connector') return row.connector === item.connector;
    if (['attestation', 'endpoint', 'signout'].includes(row.kind)) return row.device === item.device;
    if (row.kind === 'identity') return row.user === item.user;
    return row.time >= item.created && (item.end === null || row.time <= item.end);
  });
  const duration = (item.end ?? L.now) - item.created;
  return {
    item: clone(item), opening: opened ? {
      id: opened.id, time: opened.time, rule: opened.rule, posture: opened.posture, latency: opened.latency, code: opened.code
    } : null,
    termination: closed ? { id: closed.id, time: closed.time, code: closed.code, version: closed.version } : null,
    provenance: version ? { version: version.version, time: version.time, note: version.note } : null,
    changes: lastChange.map(row => ({
      id: row.id, kind: row.kind, time: row.time, fields: row.fields ?? [],
      device: row.device ?? null, connector: row.connector ?? null,
      user: row.user ?? null, version: row.version ?? null, service: row.service ?? null
    })),
    duration, expected: item.expires - item.created,
    current: { verdict: current.verdict, code: current.code, connector: current.connector, rule: current.rule },
    signals: { posture: posture(L, endpoint), mfa: clockStatus(L, endpoint, item.user) }
  };
}

function percentile(values, ratio) {
  return values.length ? values[Math.ceil(values.length * ratio) - 1] : null;
}

function evidenceWindows(L, query) {
  const minutes = Number(query.minutes ?? 60);
  const bucket = Number(query.bucket ?? 10);
  required(Number.isInteger(minutes) && minutes > 0 && minutes <= 1440, 'Fenêtre de 1 à 1 440 minutes.');
  required(Number.isInteger(bucket) && bucket > 0 && bucket <= minutes && Math.ceil(minutes / bucket) <= 48,
    'Constitue au plus 48 intervalles à l’intérieur de la fenêtre.');
  const version = query.version === undefined || query.version === '' ? null : Number(query.version);
  required(version === null || L.history.some(row => row.version === version), 'Version de mesure inconnue.');
  const app = query.app || null;
  required(app === null || L.history.some(row => byId(row.config.apps, app)), 'Application de mesure inconnue.');
  return { minutes, bucket, version, app };
}

function evidenceOverview(L, query = {}) {
  const scope = evidenceWindows(L, query);
  const start = L.now - scope.minutes * MIN;
  const channels = ['access', 'termination'];
  const events = L.log.filter(row => channels.includes(row.kind) && row.time >= start &&
    (scope.version === null || row.version === scope.version) && (!scope.app || row.app === scope.app));
  const size = Math.ceil(scope.minutes / scope.bucket);
  const timeline = Array.from({ length: size }, (_, index) => {
    const from = start + index * scope.bucket * MIN;
    const to = Math.min(L.now, from + scope.bucket * MIN);
    return { from, to, access: 0, allow: 0, deny: 0, challenge: 0, unavailable: 0, termination: 0 };
  });
  const reasons = new Map();
  const pairings = new Map();
  const devices = new Set();
  const latencies = [];
  const users = new Set();
  for (const row of events) {
    const index = Math.min(size - 1, Math.floor((row.time - start) / (scope.bucket * MIN)));
    const interval = timeline[index];
    const reason = reasons.get(row.code) ?? { code: row.code, verdict: row.verdict, count: 0, apps: new Set() };
    reason.count++;
    reason.apps.add(row.app);
    reasons.set(row.code, reason);
    if (row.kind === 'termination') {
      interval.termination++;
      continue;
    }
    interval.access++;
    interval[row.verdict]++;
    devices.add(row.device);
    users.add(row.user);
    const key = row.user + ':' + row.device + ':' + row.app;
    const actor = pairings.get(key) ?? {
      user: row.user, device: row.device, app: row.app, count: 0,
      allowed: 0, last: null, first: row.time, reasons: new Set()
    };
    actor.count++;
    if (row.verdict === 'allow') actor.allowed++;
    actor.last = row.time;
    actor.reasons.add(row.code);
    pairings.set(key, actor);
    if (row.verdict === 'allow' && Number.isFinite(row.latency)) latencies.push(row.latency);
  }
  latencies.sort((a, b) => a - b);
  const terminal = events.filter(row => row.kind === 'termination');
  const revocations = terminal.filter(row => row.verdict === 'revoked').map(row => {
    const evidence = sessionEvidenceIfPresent(L, row.session);
    const trigger = evidence?.changes.at(-1);
    const elapsed = trigger && trigger.id < row.id ? row.time - trigger.time : null;
    return {
      id: row.session, app: row.app, code: row.code, connector: row.connector, time: row.time,
      trigger: trigger?.kind ?? null, elapsed
    };
  });
  return {
    scope, start, end: L.now, version: L.version, timeline, revocations,
    actors: [...pairings.values()].map(({ reasons, ...row }) => ({ ...row, reasons: [...reasons] })),
    codes: [...reasons.values()].map(({ apps, ...row }) => ({ ...row, apps: [...apps] })).sort((a, b) => b.count - a.count),
    coverage: { events: events.length, attempts: events.length - terminal.length, devices: devices.size, subjects: users.size },
    delays: { count: latencies.length, p50: percentile(latencies, .5), p95: percentile(latencies, .95), max: latencies.at(-1) ?? null },
    complete: !L.log.length || L.log.length < 300 || L.log[0].time <= start
  };
}

function sessionEvidenceIfPresent(L, id) {
  return byId(L.sessions, id) ? sessionEvidence(L, id) : null;
}

function captureEvidence(L, scope, reference) {
  const ticket = String(reference ?? '').trim();
  required(ticket.length >= 3 && ticket.length <= 48, 'Référence de relevé entre 3 et 48 caractères.');
  const evidence = evidenceOverview(L, scope);
  const capture = record(L, 'evidence-report', { ticket, evidence });
  L.evidence ??= [];
  L.evidence.push(capture);
  if (L.evidence.length > 12) L.evidence.shift();
  return capture;
}


const workloadRoles = {
  billetterie: 'Frontal de vente', 'tickets-db': 'Base des transactions', mon01: 'Supervision',
  maintenance: 'Portail du prestataire', sauvegarde: 'Traitement de sauvegarde'
};

function workloadMap(L, key, root, limit = 5) {
  const view = policyRevision(L, key);
  required(workloads.includes(root), 'Charge de travail inconnue.');
  required(Number.isInteger(limit) && limit >= 1 && limit <= 5, 'Profondeur comprise entre 1 et 5.');
  const flows = view.config.segments;
  const paths = [];
  const loops = [];
  let truncated = false;
  const reachable = new Map([[root, 0]]);
  function walk(current, nodes, transitions) {
    if (transitions.length === limit) return;
    for (const flow of flows.filter(row => row.from === current)) {
      if (paths.length + loops.length >= 500) { truncated = true; break; }
      const next = [...transitions, flow.id];
      const nextNodes = [...nodes, flow.to];
      if (nodes.includes(flow.to)) {
        loops.push({ nodes: nextNodes, transitions: next });
        continue;
      }
      const depth = reachable.get(flow.to);
      if (depth === undefined || depth > next.length) reachable.set(flow.to, next.length);
      paths.push({ nodes: nextNodes, transitions: next, ports: next.map(id => byId(flows, id).port) });
      walk(flow.to, nextNodes, next);
    }
  }
  walk(root, [root], []);
  return {
    root, version: view.version, view: view.tag, flows: clone(flows), paths, loops, truncated,
    dependencies: [...reachable.entries()].map(([id, depth]) => ({ id, depth, role: workloadRoles[id] })),
    incoming: flows.filter(row => row.to === root),
    isolated: workloads.filter(id => id !== root && !reachable.has(id))
  };
}

function workloadDiff(L, from, to) {
  const first = policyRevision(L, from).config.segments;
  const second = policyRevision(L, to).config.segments;
  const flowKey = flow => [flow.from, flow.to, flow.port].join(':');
  const before = new Map(first.map(flow => [flowKey(flow), flow]));
  const after = new Map(second.map(flow => [flowKey(flow), flow]));
  return [...new Set([...before.keys(), ...after.keys()])].map(key => {
    const a = before.get(key);
    const b = after.get(key);
    const row = a ?? b;
    return {
      from: row.from, to: row.to, port: row.port, before: a?.id ?? null, after: b?.id ?? null,
      state: !a ? 'added' : !b ? 'removed' : a.id !== b.id ? 'renamed' : 'stable'
    };
  });
}

function workloadRecipe(L, key, tests, reference) {
  const tag = String(reference ?? '').trim();
  required(tag.length >= 3 && tag.length <= 48, 'Référence de recette entre 3 et 48 caractères.');
  required(Array.isArray(tests) && tests.length > 0 && tests.length <= 30, 'Prévois 1 à 30 lignes de recette.');
  const view = policyRevision(L, key);
  const rows = tests.map(test => {
    const { from, to, port, expected } = test;
    required(workloads.includes(from) && workloads.includes(to) && from !== to, 'Dépendance de recette invalide.');
    required(Number.isInteger(port) && port > 0 && port <= 65535, 'Port de recette invalide.');
    required(['allow', 'deny'].includes(expected), 'Précise le verdict attendu.');
    const actual = segmentDecision(L, from, to, port, view.config);
    return { ...actual, expected, pass: actual.verdict === expected };
  });
  const result = record(L, 'workload-recipe', {
    tag, view: view.tag, configVersion: view.version, rows, passed: rows.filter(row => row.pass).length
  });
  L.workloadRecipes ??= [];
  L.workloadRecipes.push(result);
  if (L.workloadRecipes.length > 20) L.workloadRecipes.shift();
  return result;
}

G.ZT = {
  MIN, START, clone, esc, byId, required, instant, contexts, postures, protocols, risks, groups, label,
  https, rule, createLab, snapshot, restore, record, appByName, posture, candidates, clockStatus,
  decide, preview, connect, closeSession, updateEndpoint, attest, authenticate, signout, updateIdentity,
  updateConnector, updateHealth, advance, stageApp, stageRule, removeRule, moveRule, categories,
  destinations, dataClasses, stageTls, stageWeb, workloads, stageSegment, removeSegment, segmentDecision,
  segmentTest, stageLegacy, vpnDecision, dnsProbe, webDecision, webTest, validateConfig, commit, rollback,
  discard, changes, metrics, saveMatrix, matrix, connectorEligible, reasons,
  sites, serviceProfiles, edges, linkTypes, queueClasses, fabricMessages, fabric, linkPatch, edgePatch,
  evaluateFabric, observeFabric, fabricPlan, removeFabricPlan, runFabricPlan, captureFabricPlan, compareFabricReports,
  migrationWaves, migrationChecks, migrationDetail, updateMigration, migrationProof, migrationGates, advanceMigration, migrationReport,
  policyRevision, comparePolicy, auditPolicy, qualifyDraft, publishQualified, sessionEvidence,
  evidenceOverview, captureEvidence, workloadRoles, workloadMap, workloadDiff, workloadRecipe
};
})(typeof window !== 'undefined' ? window : globalThis);
