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
  id, user, context, managed, encrypted: managed, edr: managed,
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
  const context = request.context ?? endpoint?.context ?? 'unknown';
  const mfa = request.mfa ?? clockStatus(L, endpoint, request.user);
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
  Object.assign(node, clone(patch));
  if (node.online) node.heartbeat = L.now;
  record(L, 'connector', { connector: id, fields: Object.keys(patch), online: node.online });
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

G.ZT = {
  MIN, START, clone, esc, byId, required, instant, contexts, postures, protocols, risks, groups, label,
  https, rule, createLab, snapshot, restore, record, appByName, posture, candidates, clockStatus,
  decide, preview, connect, closeSession, updateEndpoint, attest, authenticate, signout, updateIdentity,
  updateConnector, updateHealth, advance, stageApp, stageRule, removeRule, moveRule, categories,
  destinations, dataClasses, stageTls, stageWeb, workloads, stageSegment, removeSegment, segmentDecision,
  segmentTest, stageLegacy, vpnDecision, dnsProbe, webDecision, webTest, validateConfig, commit, rollback,
  discard, changes, metrics, saveMatrix, matrix, connectorEligible, reasons
};
})(typeof window !== 'undefined' ? window : globalThis);
