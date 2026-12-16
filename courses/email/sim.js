(function (G) {
  'use strict';

  const domain = 'aurora-sport.fr';
  const relay = 'mx01.' + domain;
  const supplier = 'ondalis.example';
  const bulk = 'billetterie.' + domain;
  const near = 'aurora-sports.example';
  const key = 'v=DKIM1; k=rsa; p=QUVST1JBLVNJTQ==';
  const baseTime = Date.UTC(2026, 11, 14, 8);
  const own = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
  const clone = obj => JSON.parse(JSON.stringify(obj));
  const fqdn = name => String(name || '').trim().toLowerCase().replace(/\.$/, '');
  const validName = name => name.length <= 253 && name.split('.').every(label =>
    /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i.test(label));
  const mailDomain = addr => fqdn(String(addr).split('@').pop());
  const below = (name, apex) => name === apex || name.endsWith('.' + apex);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function requireCondition(test, message) {
    if (!test) throw new Error(message);
  }
  function event(L, kind, fields = {}) {
    const row = { seq: ++L.seq, at: L.time, kind, ...fields };
    L.ev.push(row);
    return row;
  }

  function ipv4(text) {
    const parts = String(text).split('.');
    if (parts.length !== 4 || parts.some(p => !/^(?:0|[1-9]\d{0,2})$/.test(p) || +p > 255)) return null;
    return parts.reduce((value, part) => (value << 8n) + BigInt(part), 0n);
  }
  function ip(text) {
    const v4 = ipv4(text);
    if (v4 !== null) return { bits: 32, value: v4 };
    let value = String(text).toLowerCase();
    if (value.includes('.')) {
      const split = value.lastIndexOf(':');
      const embedded = ipv4(value.slice(split + 1));
      if (split < 0 || embedded === null) return null;
      value = value.slice(0, split + 1) + (embedded >> 16n).toString(16) + ':' + (embedded & 65535n).toString(16);
    }
    const halves = value.split('::');
    if (halves.length > 2) return null;
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const count = left.length + right.length;
    if (halves.length === 1 ? count !== 8 : count >= 8) return null;
    const words = halves.length === 1 ? left : [...left, ...Array(8 - count).fill('0'), ...right];
    if (words.some(word => !/^[0-9a-f]{1,4}$/.test(word))) return null;
    return { bits: 128, value: words.reduce((n, word) => (n << 16n) + BigInt('0x' + word), 0n) };
  }
  function cidr(text, expected) {
    const [address, prefix, extra] = String(text).split('/');
    const base = ip(address);
    if (!base || extra !== undefined || (expected && base.bits !== expected)) return null;
    if (prefix !== undefined && (!/^\d{1,3}$/.test(prefix) || +prefix > base.bits)) return null;
    return { ...base, prefix: prefix === undefined ? base.bits : +prefix };
  }
  function inNetwork(client, network) {
    if (!client || !network || client.bits !== network.bits) return false;
    const shift = BigInt(client.bits - network.prefix);
    return client.value >> shift === network.value >> shift;
  }

  const types = ['TXT', 'MX', 'A', 'AAAA', 'CNAME', 'TLSA', 'PTR'];
  function recordValue(type, input) {
    const value = String(input).trim();
    requireCondition(value && value.length <= 4096 && !/[\r\n\x00]/.test(value), 'Valeur DNS vide, trop longue ou multiligne.');
    if (type === 'TXT') return value;
    if (type === 'MX') {
      const [pref, raw, extra] = value.split(/\s+/);
      const target = fqdn(raw);
      requireCondition(/^\d{1,5}$/.test(pref) && +pref <= 65535 && !extra &&
        (validName(target) || (+pref === 0 && raw === '.')), 'MX attendu sous la forme « priorité hôte » ou « 0 . ».');
      return +pref + ' ' + (target || '.');
    }
    if (type === 'TLSA') {
      requireCondition(/^[0-3]\s+[01]\s+[012]\s+(?:[a-f0-9]{2})+$/i.test(value), 'TLSA attendu sous la forme « usage sélecteur type empreinte ».');
      const [usage, selector, match, digest] = value.toLowerCase().split(/\s+/);
      requireCondition(match === '0' || digest.length === (match === '1' ? 64 : 128), 'Longueur de l’empreinte TLSA incorrecte.');
      return [usage, selector, match, digest].join(' ');
    }
    if (type === 'A' || type === 'AAAA') {
      requireCondition(ip(value)?.bits === (type === 'A' ? 32 : 128), 'Adresse IP de famille incorrecte.');
      return value.toLowerCase();
    }
    requireCondition(validName(fqdn(value)), 'Cible DNS incorrecte.');
    return fqdn(value);
  }
  function putRecord(L, name, type, value, ttl = 300, id = null, quiet = false) {
    const owner = fqdn(name);
    type = String(type).toUpperCase();
    requireCondition(validName(owner), 'Nom DNS incorrect.');
    requireCondition(types.includes(type), 'Type DNS non pris en charge.');
    const zone = Object.keys(L.zones).filter(z => below(owner, z)).sort((a, b) => b.length - a.length)[0];
    requireCondition(zone, 'Le nom ne correspond à aucune zone de l’atelier.');
    ttl = Number(ttl);
    requireCondition(Number.isInteger(ttl) && ttl >= 0 && ttl <= 2147483647, 'TTL hors plage.');
    value = recordValue(type, value);
    const existing = id === null ? null : L.records.find(row => row.id === id);
    requireCondition(id === null || existing, 'Enregistrement introuvable.');
    const siblings = L.records.filter(row => row.name === owner && row.id !== id);
    requireCondition(!siblings.some(row => row.type === type && row.value === value), 'Enregistrement déjà présent.');
    requireCondition(!siblings.some(row => row.type === 'CNAME' || type === 'CNAME'), 'Un CNAME doit être seul à ce nom.');
    if (type === 'MX') requireCondition(!siblings.some(row => row.type === 'MX' &&
      (row.value.endsWith(' .') || value.endsWith(' .'))), 'Le MX nul doit être seul dans son RRset.');
    const row = { id: id ?? 'Z' + ++L.recordSeq, name: owner, type, value, ttl, zone };
    if (existing) Object.assign(existing, row);
    else L.records.push(row);
    if (!quiet) event(L, 'dns-write', { name: owner, type, id: row.id });
    return row;
  }
  function removeRecord(L, id) {
    const index = L.records.findIndex(row => row.id === id);
    requireCondition(index >= 0, 'Enregistrement introuvable.');
    const [row] = L.records.splice(index, 1);
    event(L, 'dns-delete', { id, name: row.name, type: row.type });
  }
  function lookup(L, name, type, authoritative = false, chain = []) {
    name = fqdn(name);
    type = String(type).toUpperCase();
    if (!validName(name)) return { code: 'FORMERR', rows: [], chain };
    if (chain.includes(name) || chain.length >= 8) return { code: 'SERVFAIL', rows: [], chain };
    const qkey = name + '/' + type;
    const cached = L.cache[qkey];
    if (!authoritative && cached && cached.until > L.time) {
      return { ...clone(cached.answer), cached: true, ttl: Math.ceil((cached.until - L.time) / 1000) };
    }
    const rows = L.records.filter(row => row.name === name);
    const selected = rows.filter(row => type === 'ANY' || row.type === type);
    const alias = rows.find(row => row.type === 'CNAME');
    let answer;
    if (!selected.length && alias) {
      const next = lookup(L, alias.value, type, authoritative, [...chain, name]);
      answer = { ...next, chain: [alias, ...next.chain], ttl: Math.min(alias.ttl, next.ttl ?? 0) };
    } else {
      const exists = rows.length > 0 || own(L.zones, name) || L.records.some(row => row.name.endsWith('.' + name));
      answer = {
        code: exists ? 'NOERROR' : 'NXDOMAIN',
        rows: clone(selected),
        chain: [],
        ttl: selected.length ? Math.min(...selected.map(row => row.ttl)) : 60
      };
    }
    if (!authoritative && answer.ttl > 0) {
      L.cache[qkey] = { until: L.time + answer.ttl * 1000, answer: clone(answer) };
    }
    return answer;
  }
  function mxTargets(L, dest, authoritative = false) {
    const result = lookup(L, dest, 'MX', authoritative);
    if (result.code !== 'NOERROR') return { code: result.code, hosts: [] };
    const hosts = result.rows.map(row => {
      const [pref, host] = row.value.split(' ');
      return { pref: +pref, host };
    }).sort((a, b) => a.pref - b.pref);
    if (hosts.some(entry => entry.host === '.')) return { code: 'NULLMX', hosts: [] };
    if (!hosts.length) hosts.push({ pref: 0, host: fqdn(dest), implicit: true });
    return { code: 'NOERROR', hosts };
  }
  function flush(L) {
    L.cache = {};
    event(L, 'dns-flush');
  }
  function txt(L, name, pattern, authoritative = false) {
    const result = lookup(L, name, 'TXT', authoritative);
    return { ...result, records: result.rows.map(row => row.value).filter(value => pattern.test(value)) };
  }

  // The evaluator follows the SPF DNS term budget across redirects and includes.
  // Exp and dynamic SPF macros are outside the DNS profile used in this atelier.
  function spf(L, identity, address) {
    const client = ip(address);
    const ctx = { count: 0, voids: 0, trace: [] };
    const qualifiers = { '+': 'pass', '-': 'fail', '~': 'softfail', '?': 'neutral' };
    const invalid = message => { throw { status: 'permerror', message }; };
    function query(name, type, countVoid = true) {
      if (!validName(name)) invalid('domaine DNS invalide');
      const answer = lookup(L, name, type);
      if (answer.code === 'SERVFAIL') throw { status: 'temperror', message: 'SERVFAIL ' + name };
      if (countVoid && !answer.rows.length && ++ctx.voids > 2) invalid('plus de deux recherches DNS sans réponse');
      return answer.rows.map(row => row.value);
    }
    function budget(mechanism, name) {
      ctx.count++;
      ctx.trace.push({ mechanism, name, count: ctx.count });
      if (ctx.count > 10) invalid('plus de dix termes SPF impliquant le DNS');
    }
    function visit(name, parents) {
      if (parents.includes(name)) invalid('référence SPF circulaire');
      const answers = query(name, 'TXT', parents.length > 0).filter(s => /^v=spf1(?:[ \t]|$)/i.test(s));
      if (!answers.length) return 'none';
      if (answers.length !== 1) invalid('plusieurs TXT SPF');
      const terms = answers[0].trim().split(/\s+/).slice(1);
      const chain = [...parents, name];
      let redirect = null;
      let sawExp = false;
      const parsed = terms.map(term => {
        const modifier = /^([a-z][a-z0-9_.-]*)=(.*)$/i.exec(term);
        if (modifier) {
          const field = modifier[1].toLowerCase();
          if (field === 'redirect') {
            if (redirect !== null || !modifier[2]) invalid('redirect SPF invalide ou dupliqué');
            redirect = fqdn(modifier[2]);
          }
          if (field === 'exp') {
            if (sawExp || !modifier[2]) invalid('exp SPF invalide ou dupliqué');
            sawExp = true;
          }
          return null;
        }
        const match = /^([+?~-]?)(all|include|a|mx|ip4|ip6|ptr|exists)(.*)$/i.exec(term);
        if (!match) invalid('mécanisme inconnu : ' + term);
        const [, qualifier, tag, args] = match;
        const mechanism = tag.toLowerCase();
        if (mechanism === 'all' && args) invalid('all ne prend aucun paramètre');
        if (/^ip[46]$/.test(mechanism)) {
          const network = args.startsWith(':') && cidr(args.slice(1), mechanism === 'ip4' ? 32 : 128);
          if (!network) invalid('préfixe IP invalide : ' + term);
          return { mechanism, qualifier, network };
        }
        if (['include', 'exists'].includes(mechanism) && !/^:[^/]+$/.test(args)) invalid('domaine attendu : ' + term);
        if (mechanism === 'ptr' && args && !/^:[^/]+$/.test(args)) invalid('domaine attendu : ' + term);
        const target = /^(?::([^/]+))?(?:\/(\d{1,3}))?(?:\/\/(\d{1,3}))?$/.exec(args);
        if (!target || (target[2] && +target[2] > 32) || (target[3] && +target[3] > 128)) invalid('syntaxe SPF invalide : ' + term);
        return { mechanism, qualifier, target: fqdn(target[1] || name), v4: +(target[2] ?? 32), v6: +(target[3] ?? 128) };
      });
      const family = client.bits === 32 ? 'A' : 'AAAA';
      function namedMatch(host, term) {
        const prefix = client.bits === 32 ? term.v4 : term.v6;
        return query(host, family).some(candidate => inNetwork(client, cidr(candidate + '/' + prefix)));
      }
      for (const term of parsed.filter(Boolean)) {
        const { mechanism, target, network, qualifier } = term;
        let matched = mechanism === 'all' || (network && inNetwork(client, network));
        if (['a', 'mx', 'ptr', 'exists', 'include'].includes(mechanism)) budget(mechanism, target);
        if (mechanism === 'include') {
          const nested = visit(target, chain);
          if (nested === 'none') invalid('include sans politique SPF : ' + target);
          matched = nested === 'pass';
        }
        if (mechanism === 'a') matched = namedMatch(target, term);
        if (mechanism === 'exists') matched = query(target, 'A').length > 0;
        if (mechanism === 'mx') {
          const hosts = query(target, 'MX');
          if (hosts.length > 10) invalid('plus de dix cibles MX');
          matched = hosts.some(entry => {
            const host = entry.split(' ')[1];
            return host !== '.' && namedMatch(host, term);
          });
        }
        if (mechanism === 'ptr') {
          const reverse = reverseName(address);
          const names = query(reverse, 'PTR').slice(0, 10);
          matched = names.some(host => below(host, target) && namedMatch(host, { v4: 32, v6: 128 }));
        }
        if (matched) {
          ctx.trace.push({ mechanism, name, match: true, qualifier: qualifier || '+' });
          return qualifiers[qualifier || '+'];
        }
      }
      if (redirect !== null) {
        budget('redirect', redirect);
        const value = visit(redirect, chain);
        if (value === 'none') invalid('redirect sans politique SPF : ' + redirect);
        return value;
      }
      return 'neutral';
    }
    const name = fqdn(identity);
    let status;
    let detail = '';
    try {
      if (!client || !validName(name)) invalid('identité ou adresse source invalide');
      status = visit(name, []);
    } catch (error) {
      if (!error.status) throw error;
      status = error.status;
      detail = error.message;
    }
    return { status, domain: name, lookups: ctx.count, voids: ctx.voids, trace: ctx.trace, detail };
  }
  function reverseName(address) {
    const parsed = ip(address);
    if (!parsed) return '';
    if (parsed.bits === 32) return address.split('.').reverse().join('.') + '.in-addr.arpa';
    return parsed.value.toString(16).padStart(32, '0').split('').reverse().join('.') + '.ip6.arpa';
  }

  function parseTags(value) {
    const tags = Object.create(null);
    for (const token of String(value).split(';')) {
      if (!token.trim()) continue;
      const tag = /^([a-z][0-9a-z_-]*)\s*=\s*(.*)$/i.exec(token.trim());
      if (!tag || own(tags, tag[1].toLowerCase())) return null;
      tags[tag[1].toLowerCase()] = tag[2].trim();
    }
    return tags;
  }
  function normalizeBody(value, mode) {
    const lines = String(value).split(/\r?\n/);
    if (mode === 'relaxed') {
      for (let i = 0; i < lines.length; i++) lines[i] = lines[i].replace(/[ \t]+$/g, '').replace(/[ \t]+/g, ' ');
    }
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (!lines.length && mode === 'relaxed') return '';
    return lines.join('\r\n') + '\r\n';
  }
  function normalizeHeader(name, value, mode) {
    if (mode === 'simple') return name + ':' + value;
    return name.toLowerCase() + ':' + String(value).replace(/\r?\n[ \t]+/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }
  // Evidence comparison models signature verification without holding private keys.
  function dkim(L, message) {
    return (message.signatures || []).map(sig => {
      const name = sig.selector + '._domainkey.' + sig.domain;
      const answer = txt(L, name, /^(?:v=DKIM1\s*;|[a-z]+\s*=)/i);
      const tags = answer.records.length === 1 ? parseTags(answer.records[0]) : null;
      const modes = (sig.canon || 'simple/simple').split('/');
      const headers = sig.headers || ['From', 'Subject'];
      const src = sig.original || message;
      let status = 'pass';
      let detail = 'Clé et éléments signés concordants';
      if (answer.code === 'SERVFAIL') [status, detail] = ['temperror', 'Erreur de résolution de la clé'];
      else if (!tags || !tags.p || (tags.v && tags.v !== 'DKIM1')) [status, detail] = ['permerror', 'Clé absente, invalide ou révoquée'];
      else if (!headers.some(h => h.toLowerCase() === 'from')) [status, detail] = ['permerror', 'From absent de la liste des champs signés'];
      else if (sig.key !== tags.p) [status, detail] = ['fail', 'Clé publiée différente de la clé de signature'];
      else if (normalizeBody(src.body, modes[1]) !== normalizeBody(message.body, modes[1])) [status, detail] = ['fail', 'Empreinte du corps modifiée'];
      else if (headers.some(h => normalizeHeader(h, src.fields[h] || '', modes[0]) !==
        normalizeHeader(h, message.fields[h] || '', modes[0]))) [status, detail] = ['fail', 'En-tête signé modifié'];
      return { status, detail, domain: sig.domain, selector: sig.selector, canon: sig.canon };
    });
  }
  function org(L, name) {
    const suffix = L.suffixes.filter(s => below(name, s)).sort((a, b) => b.length - a.length)[0];
    if (!suffix) return name;
    return name.split('.').slice(-(suffix.split('.').length + 1)).join('.');
  }
  function policyAt(L, owner) {
    const response = txt(L, '_dmarc.' + owner, /^v=DMARC1\s*(?:;|$)/, false);
    const tags = response.records.length === 1 ? parseTags(response.records[0]) : null;
    const modes = ['r', 's'];
    const actions = ['none', 'quarantine', 'reject'];
    const valid = tags && actions.includes(tags.p) &&
      ['sp', 'np'].every(k => !own(tags, k) || actions.includes(tags[k])) &&
      ['aspf', 'adkim'].every(k => !own(tags, k) || modes.includes(tags[k]));
    return { tags: valid ? tags : null, code: response.code, count: response.records.length };
  }
  function dmarc(L, message, spfResult, dkimResults) {
    const author = mailDomain(message.from);
    const parent = org(L, author);
    let policy = policyAt(L, author);
    let owner = author;
    if (!policy.count && policy.code !== 'SERVFAIL' && author !== parent) {
      owner = parent;
      policy = policyAt(L, parent);
    }
    if (!policy.tags) {
      const status = policy.code === 'SERVFAIL' ? 'temperror' : policy.count ? 'permerror' : 'none';
      return { status, author, owner, disposition: 'none', requested: 'none', spf: false, dkim: false };
    }
    const tags = policy.tags;
    function aligned(candidate, mode) {
      return candidate === author || (mode !== 's' && org(L, candidate) === parent);
    }
    const spfOK = spfResult.status === 'pass' && aligned(spfResult.domain, tags.aspf);
    const dkimOK = dkimResults.some(row => row.status === 'pass' && aligned(row.domain, tags.adkim));
    const requested = author !== owner ? tags.sp || tags.p : tags.p;
    const status = spfOK || dkimOK ? 'pass' : 'fail';
    return {
      status, author, owner, requested, spf: spfOK, dkim: dkimOK,
      disposition: status === 'pass' ? 'none' : requested,
      rua: (tags.rua || '').split(',').map(s => s.trim()).filter(Boolean),
      ruf: (tags.ruf || '').split(',').map(s => s.trim()).filter(Boolean)
    };
  }
  function aggregateTarget(L, owner, uri) {
    if (!/^mailto:[^@\s]+@[^@\s]+$/i.test(uri)) return false;
    const target = mailDomain(uri);
    if (org(L, owner) === org(L, target)) return true;
    const label = owner + '._report._dmarc.' + target;
    return txt(L, label, /^v=DMARC1\s*(?:;|$)/).records.length > 0;
  }
  function authentication(L, message) {
    const envelope = message.envelope ? mailDomain(message.envelope) : message.helo;
    const s = spf(L, envelope, message.ip);
    const k = dkim(L, message);
    const d = dmarc(L, message, s, k);
    const arc = message.arc || {};
    const trusted = arc.status === 'pass' && L.arcTrust.includes(arc.sealer);
    const override = trusted && arc.upstream === 'pass' && d.status === 'fail';
    return { spf: s, dkim: k, dmarc: d, arc: { ...arc, trusted, override } };
  }

  const ruleFields = ['domain', 'reply-domain', 'source-ip', 'url-domain', 'attachment-sha256', 'campaign'];
  const ruleActions = ['quarantine', 'reject', 'tag'];
  function saveRule(L, input, id = '') {
    const old = id ? L.rules.find(rule => rule.id === id) : null;
    requireCondition(!id || old, 'Règle introuvable.');
    const label = String(input.label || '').trim();
    const priority = Number(input.priority);
    const field = input.field;
    const action = input.action;
    const value = String(input.value || '').trim().toLowerCase();
    requireCondition(label.length >= 3 && label.length <= 80, 'Libellé de règle entre 3 et 80 caractères.');
    requireCondition(Number.isInteger(priority) && priority >= 1 && priority <= 999, 'Priorité de 1 à 999 attendue.');
    requireCondition(ruleFields.includes(field) && ruleActions.includes(action), 'Champ ou action inconnus.');
    requireCondition(!L.rules.some(rule => rule.priority === priority && rule !== old), 'Priorité déjà utilisée.');
    if (field === 'source-ip') requireCondition(cidr(value), 'Adresse IP ou réseau CIDR invalide.');
    else if (field === 'attachment-sha256') requireCondition(/^[a-f0-9]{64}$/.test(value), 'Empreinte SHA-256 invalide.');
    else if (field === 'campaign') requireCondition(/^[a-z0-9-]{2,40}$/.test(value), 'Identifiant de campagne invalide.');
    else requireCondition(validName(value), 'Domaine invalide.');
    const rule = { id: id || 'R' + ++L.ruleSeq, priority, label, field, value, action, enabled: input.enabled !== false };
    if (old) Object.assign(old, rule);
    else L.rules.push(rule);
    event(L, 'rule-write', { id: rule.id, label });
    return rule;
  }
  function ruleMatch(rule, message) {
    switch (rule.field) {
      case 'domain': return mailDomain(message.from) === rule.value;
      case 'reply-domain': return !!message.replyTo && mailDomain(message.replyTo) === rule.value;
      case 'source-ip': return inNetwork(ip(message.ip), cidr(rule.value));
      case 'url-domain': return message.urls.some(url => url.host === rule.value);
      case 'attachment-sha256': return message.attachments.some(file => file.hash === rule.value);
      case 'campaign': return message.campaign === rule.value;
      default: return false;
    }
  }
  function filter(L, message, auth) {
    const signals = [];
    const push = (label, score) => signals.push({ label, score });
    if (message.reputation < 30) push('Réputation de l’IP faible', 30);
    if (message.reputation >= 75) push('Source régulière', -8);
    if (message.replyTo && mailDomain(message.replyTo) !== mailDomain(message.from)) push('Reply-To sur un domaine tiers', 15);
    if (message.similar) push('Domaine visuellement proche', 35);
    if (message.externalDisplay) push('Nom affiché interne depuis une source externe', 20);
    if (message.urls.some(url => url.verdict === 'malicious')) push('Destination URL malveillante', 55);
    if (L.settings.sandbox && message.attachments.some(file => file.verdict === 'malicious')) push('Comportement dangereux observé en sandbox', 80);
    if (auth.dmarc.status === 'fail') push('Échec DMARC', 12);
    if (auth.arc.override) push('ARC de confiance, authentification amont alignée', 0);
    const score = Math.max(0, Math.min(100, signals.reduce((sum, item) => sum + item.score, 0)));
    const rule = L.rules.filter(r => r.enabled && ruleMatch(r, message)).sort((a, b) => a.priority - b.priority)[0];
    const disposition = auth.arc.override ? 'none' : auth.dmarc.disposition;
    const reject = rule?.action === 'reject' || (L.settings.enforceDmarc && disposition === 'reject');
    const senderBlocked = message.direction === 'in' && [message.from.toLowerCase(), mailDomain(message.from)].some(value => {
      const block = own(L.tenantSenderBlocks || {}, value) && L.tenantSenderBlocks[value];
      return block && (block.expires === null || block.expires > L.time);
    });
    if (senderBlocked) push('Expéditeur bloqué par le tenant Microsoft 365', 0);
    const quarantine = senderBlocked || rule?.action === 'quarantine' || (L.settings.enforceDmarc && disposition === 'quarantine') ||
      score >= L.settings.threshold;
    const action = reject ? 'rejected' : quarantine ? 'quarantined' : 'delivered';
    return {
      action, score, signals, rule: rule?.id || '', disposition,
      tagged: rule?.action === 'tag',
      rewritten: L.settings.rewrite ? message.urls.map(url => ({ ...url, proxy: 'liens.aurora.local/' + message.id + '/' + url.id })) : []
    };
  }
  function inspect(L, id, logged = true) {
    const message = getMessage(L, id);
    const auth = authentication(L, message);
    const result = { auth, filter: filter(L, message, auth) };
    if (logged) {
      L.analysis[id] = result;
      event(L, 'inspect', { id, status: auth.dmarc.status });
    }
    return result;
  }
  function getMessage(L, id) {
    const message = L.messages.find(m => m.id === id);
    requireCondition(message, 'Message introuvable : ' + id);
    return message;
  }
  function reportRow(L, message, analysis) {
    const a = analysis.auth;
    if (!a.dmarc.owner || !a.dmarc.rua?.some(uri => aggregateTarget(L, a.dmarc.owner, uri))) return;
    L.observations.push({
      time: L.time, reporter: 'mx01.aurora.local', domain: a.dmarc.owner, from: a.dmarc.author,
      ip: message.ip, disposition: L.settings.enforceDmarc ? analysis.filter.disposition : 'none',
      spf: a.dmarc.spf ? 'pass' : 'fail', dkim: a.dmarc.dkim ? 'pass' : 'fail',
      spfDomain: a.spf.domain, spfResult: a.spf.status,
      dkimDomain: a.dkim[0]?.domain || '', dkimResult: a.dkim[0]?.status || 'none',
      selector: a.dkim[0]?.selector || '',
      override: a.arc.override ? 'local_policy' : '', count: 1
    });
  }
  function processMessage(L, id) {
    const message = getMessage(L, id);
    requireCondition(message.status === 'queued' || message.status === 'deferred', 'Le message n’est plus en attente.');
    const result = inspect(L, id, false);
    L.analysis[id] = result;
    message.status = result.filter.action;
    message.handled = L.time;
    reportRow(L, message, result);
    event(L, 'delivery', { id, state: message.status, score: result.filter.score });
    return result;
  }
  function setStatus(L, id, state, reason) {
    const message = getMessage(L, id);
    reason = String(reason || '').trim();
    requireCondition(reason.length >= 8 && reason.length <= 250, 'Justification de 8 à 250 caractères requise.');
    const allowed = { delivered: ['quarantined', 'purged'], quarantined: ['delivered', 'purged'] };
    requireCondition(allowed[message.status]?.includes(state), 'Transition de message interdite.');
    if (state === 'delivered') requireCondition(inspect(L, id, false).filter.action === 'delivered',
      'La politique active bloquerait encore la distribution.');
    const before = message.status;
    message.status = state;
    event(L, 'disposition', { id, before, state, reason });
  }
  function reportUser(L, id, reason) {
    getMessage(L, id);
    requireCondition(['usurpation', 'lien', 'piece-jointe', 'paiement', 'autre'].includes(reason), 'Motif de signalement inconnu.');
    if (!L.tickets.some(ticket => ticket.id === id && ticket.reason === reason)) {
      L.tickets.push({ id, reason, state: 'open', time: L.time });
      event(L, 'user-report', { id, reason });
    }
  }
  function sourceHost(L, host) {
    return own(L.hosts, fqdn(host)) ? L.hosts[fqdn(host)] : null;
  }
  function transport(L, recipient, host, hostname = host) {
    recipient = fqdn(recipient);
    host = fqdn(host);
    const entry = sourceHost(L, host);
    const stsRecord = txt(L, '_mta-sts.' + recipient, /^v=STSv1\s*;/i);
    const stsId = stsRecord.records.length === 1 && parseTags(stsRecord.records[0])?.id;
    let cached = L.stsCache[recipient];
    if (cached && cached.until <= L.time) cached = null;
    const policy = own(L.sts, recipient) ? L.sts[recipient] : null;
    if (stsId && (!cached || cached.id !== stsId) && policy?.https) {
      cached = { ...clone(policy), id: stsId, until: L.time + policy.maxAge * 1000 };
      L.stsCache[recipient] = cached;
    }
    if (!cached) delete L.stsCache[recipient];
    const mode = cached?.mode || 'none';
    const trusted = !!entry?.starttls && entry.trusted && entry.names.includes(fqdn(hostname)) && entry.expires > L.time;
    const mxAllowed = !!cached?.mx.some(pattern => {
      if (!pattern.startsWith('*.')) return pattern === host;
      const apex = pattern.slice(2);
      return host.endsWith('.' + apex) && host.split('.').length === apex.split('.').length + 1;
    });
    const tlsas = lookup(L, '_25._tcp.' + host, 'TLSA');
    const zone = Object.keys(L.zones).filter(z => below(host, z)).sort((a, b) => b.length - a.length)[0];
    const secured = zone && L.zones[zone].dnssec === 'secure';
    const bogus = zone && L.zones[zone].dnssec === 'bogus';
    const usable = tlsas.rows.map(r => r.value.split(' ')).filter(parts =>
      parts[0] === '3' && parts[1] === '1' && parts[2] === '1');
    const dane = !!(secured && usable.length);
    const daneMatch = !!(dane && entry?.starttls && usable.some(parts => parts[3] === entry.spki));
    let failure = '';
    if (bogus) failure = 'dnssec-invalid';
    else if (dane && !daneMatch) failure = 'tlsa-mismatch';
    else if (!dane && mode !== 'none') {
      if (!mxAllowed) failure = 'mx-host-mismatch';
      else if (!entry?.starttls) failure = 'starttls-not-supported';
      else if (!trusted) failure = 'certificate-validation-failure';
    }
    const blocked = !!failure && (bogus || dane || mode === 'enforce');
    return { host, exists: !!entry, mode, trusted, mxAllowed, dane, daneMatch, failure,
      blocked, starttls: !!entry?.starttls, entry };
  }
  function probe(L, recipient, host, hostname = host) {
    const result = transport(L, recipient, host, hostname);
    const row = { time: L.time, recipient, host, mode: result.mode, failure: result.failure,
      blocked: result.blocked, dane: result.dane, trusted: result.trusted, starttls: result.starttls };
    L.probes.push(row);
    event(L, 'tls-probe', row);
    return result;
  }
  function saveSTS(L, name, config) {
    name = fqdn(name);
    const mode = config.mode;
    const mx = Array.from(new Set(config.mx.map(fqdn).filter(Boolean)));
    const maxAge = Number(config.maxAge);
    requireCondition(own(L.zones, name), 'Zone de politique inconnue.');
    requireCondition(['none', 'testing', 'enforce'].includes(mode), 'Mode MTA-STS inconnu.');
    requireCondition(Number.isInteger(maxAge) && maxAge >= 0 && maxAge <= 31557600, 'max_age doit être compris entre 0 et 31557600.');
    requireCondition((mode === 'none' || mx.length > 0) && mx.every(v => validName(v.replace(/^\*\./, ''))), 'Liste mx invalide.');
    L.sts[name] = { mode, mx, maxAge, https: config.https === true };
    event(L, 'sts-write', { domain: name, mode });
  }

  function combine(rows, projection) {
    const result = new Map();
    for (const row of rows) {
      const key = JSON.stringify(projection(row));
      const existing = result.get(key);
      if (existing) existing.count += row.count;
      else result.set(key, { ...row });
    }
    return [...result.values()].sort((a, b) => b.count - a.count || (a.ip || '').localeCompare(b.ip || ''));
  }
  function dayStart(time) { return time - time % 86400000; }
  function observed(L, name, day = dayStart(L.time)) {
    const relevant = L.observations.filter(row => row.domain === name && dayStart(row.time) === day);
    return combine(relevant, row => [row.reporter, row.ip, row.from, row.disposition, row.spf,
      row.dkim, row.spfDomain, row.spfResult, row.dkimDomain, row.selector, row.dkimResult, row.override]);
  }
  function generateTraffic(L, day = dayStart(L.time)) {
    const old = L.observations.some(row => row.simulated && dayStart(row.time) === day);
    if (old) return 0;
    let seed = 19371 + Math.floor(day / 86400000);
    function random(bound) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % bound;
    }
    const fixtures = L.messages.filter(m => m.direction === 'out');
    for (const message of fixtures) {
      const analysis = inspect(L, message.id, false);
      const before = L.observations.length;
      reportRow(L, message, analysis);
      if (L.observations.length > before) {
        const row = L.observations.at(-1);
        row.time = day + (random(22) + 1) * 3600000;
        row.reporter = ['mailbox.example', 'courrier.example', 'inbox.example'][random(3)];
        row.count = message.campaign === 'sondage' ? 19 + random(30) : 180 + random(800);
        row.simulated = true;
      }
    }
    const count = L.observations.filter(row => row.simulated && dayStart(row.time) === day).length;
    event(L, 'aggregate-generate', { day, count });
    return count;
  }

  function buildMessage(id, input) {
    const subject = input.subject;
    const body = input.body || 'Message de service Aurora. Données de démonstration.';
    const fields = { From: ' ' + input.from, Subject: ' ' + subject, To: ' ' + input.to };
    const signatures = (input.signatures || []).map(signature => ({
      key: 'QUVST1JBLVNJTQ==', canon: 'relaxed/relaxed', headers: ['From', 'Subject', 'To'],
      original: { fields: { ...fields }, body }, ...signature
    }));
    return {
      id, status: 'queued', direction: 'in', reputation: 75, urls: [], attachments: [],
      campaign: '', to: 'support@' + domain, helo: 'edge.ondalis.example',
      size: body.length + 350, ...input, body, fields, signatures
    };
  }
  function init(spec = {}) {
    const L = {
      version: 1, mission: spec.id || '', time: baseTime, seq: 0, recordSeq: 0, ruleSeq: 0,
      zones: {}, records: [], cache: {}, stsCache: {}, sts: {}, suffixes: ['fr', 'example', 'net', 'com', 'co.uk'],
      settings: { threshold: 65, sandbox: false, rewrite: false, enforceDmarc: true },
      messages: [], hosts: {}, probes: [], analysis: {}, observations: [], rules: [], arcTrust: [],
      tickets: [], ev: [], R: {}, ui: {}, seen: {}, operations: newOperations()
    };
    for (const zone of [domain, bulk, supplier, near, 'transit.example', 'rapports.example',
      'depot.example', '113.0.203.in-addr.arpa', '100.51.198.in-addr.arpa']) {
      L.zones[zone] = { name: zone, dnssec: 'insecure' };
    }
    const add = (name, type, value) => putRecord(L, name, type, value, 300, null, true);
    add(domain, 'MX', '10 ' + relay);
    add(relay, 'A', '203.0.113.10');
    add('mx02.' + domain, 'A', '203.0.113.11');
    add('10.113.0.203.in-addr.arpa', 'PTR', relay);
    add('edge.' + supplier, 'A', '198.51.100.40');
    add('40.100.51.198.in-addr.arpa', 'PTR', 'edge.' + supplier);
    add('mx.' + near, 'A', '198.51.100.90');
    add('mx.depot.example', 'A', '198.51.100.120');
    add('depot.example', 'MX', '10 mx.depot.example');
    add(domain, 'TXT', 'v=spf1 ip4:203.0.113.10 ~all');
    add(bulk, 'TXT', 'v=spf1 ~all');
    add(supplier, 'TXT', 'v=spf1 ip4:198.51.100.40 -all');
    add(near, 'TXT', 'v=spf1 ip4:198.51.100.90 -all');
    add('transit.example', 'TXT', 'v=spf1 ip4:198.51.100.70 -all');
    add('2025._domainkey.' + domain, 'TXT', key);
    add('service._domainkey.' + supplier, 'TXT', key);
    add('standard._domainkey.' + near, 'TXT', key);
    add('_dmarc.' + domain, 'TXT', 'v=DMARC1; p=none; rua=mailto:dmarc@' + domain);
    add('_dmarc.' + near, 'TXT', 'v=DMARC1; p=reject');
    add('_dmarc.' + supplier, 'TXT', 'v=DMARC1; p=reject');
    const host = (name, trusted, starttls, spki) => {
      L.hosts[name] = { name, trusted, starttls, spki, names: [name], expires: baseTime + 90 * 86400000 };
    };
    host(relay, true, true, 'e2'.repeat(32));
    host('mx02.' + domain, true, false, 'd4'.repeat(32));
    host('mx.depot.example', false, true, 'a7'.repeat(32));
    const addMessage = (id, fields) => L.messages.push(buildMessage(id, fields));
    const common = { direction: 'out', to: 'controle@depot.example', helo: relay };
    addMessage('M101', { ...common, from: 'support@' + domain, envelope: 'retours@' + domain,
      ip: '203.0.113.10', subject: 'Ouverture de ticket', signatures: [{ domain, selector: '2025' }] });
    addMessage('M102', { ...common, from: 'info@' + bulk, envelope: 'retours@' + bulk,
      ip: '198.51.100.40', subject: 'Vos informations billetterie', signatures: [{ domain: bulk, selector: '2026' }] });
    addMessage('M103', { ...common, from: 'communication@' + domain, envelope: 'retours@' + supplier,
      ip: '198.51.100.40', subject: 'Enquête après-match', campaign: 'sondage',
      signatures: [{ domain: supplier, selector: 'service' }] });
    addMessage('M201', { from: 'support@' + supplier, envelope: 'retours@' + supplier,
      to: 'support@' + domain, ip: '198.51.100.40', subject: 'Intervention confirmée',
      signatures: [{ domain: supplier, selector: 'service' }] });
    addMessage('M202', { from: 'operations@' + domain, envelope: 'liste@transit.example',
      to: 'support@' + domain, ip: '198.51.100.70', helo: 'relay.transit.example', subject: '[Liste] Compte rendu',
      arc: { status: 'pass', upstream: 'pass', sealer: 'transit.example' },
      signatures: [{ domain, selector: '2025', original: { fields: { From: ' operations@' + domain,
        Subject: ' Compte rendu', To: ' liste@transit.example' }, body: 'Compte rendu d’origine.' } }] });
    addMessage('M301', { from: 'facturation@' + near, envelope: 'retours@' + near,
      to: 'daf@' + domain, ip: '198.51.100.90', helo: 'mx.' + near, subject: 'Signalement BEC • dossier de formation',
      replyTo: 'dossier@' + near, campaign: 'rib-decembre', reputation: 56, similar: true,
      externalDisplay: true, status: 'delivered', signatures: [{ domain: near, selector: 'standard' }] });
    addMessage('M302', { from: 'facturation@' + near, envelope: 'retours@' + near,
      to: 'comptabilite@' + domain, ip: '198.51.100.90', helo: 'mx.' + near, subject: 'Second exemplaire du signalement BEC',
      campaign: 'rib-decembre', reputation: 56, similar: true, externalDisplay: true,
      signatures: [{ domain: near, selector: 'standard' }] });
    addMessage('M303', { from: 'support@' + supplier, envelope: 'retours@' + supplier,
      to: 'daf@' + domain, ip: '198.51.100.40', subject: 'Échantillon inerte • analyse de pièce jointe',
      attachments: [{ name: 'echantillon-inerte.zip', hash: 'b6'.repeat(32), verdict: 'malicious' }],
      urls: [{ id: 'u1', host: 'dossier.depot.example', verdict: 'unknown' }], campaign: 'archive-decembre',
      signatures: [{ domain: supplier, selector: 'service' }] });
    if (spec.setup) spec.setup(L, api);
    return L;
  }
  function updateTXT(L, name, pattern, value) {
    const row = L.records.find(r => r.name === name && r.type === 'TXT' && pattern.test(r.value));
    if (row?.value === value) return row;
    return putRecord(L, name, 'TXT', value, row?.ttl || 300, row?.id || null);
  }
  function setSetting(L, name, value) {
    requireCondition(own(L.settings, name), 'Paramètre de passerelle inconnu.');
    if (name === 'threshold') {
      value = Number(value);
      requireCondition(Number.isInteger(value) && value >= 1 && value <= 100, 'Seuil de 1 à 100 attendu.');
    } else {
      requireCondition(typeof value === 'boolean', 'Valeur booléenne attendue.');
    }
    L.settings[name] = value;
    event(L, 'setting', { name, value });
  }
  function setTrust(L, name, enabled) {
    name = fqdn(name);
    requireCondition(validName(name), 'Domaine de relais invalide.');
    L.arcTrust = L.arcTrust.filter(item => item !== name);
    if (enabled) L.arcTrust.push(name);
    event(L, 'arc-trust', { name, enabled });
  }
  function timeShift(L, seconds) {
    requireCondition(Number.isInteger(seconds) && seconds >= 1 && seconds <= 604800, 'Avance de 1 seconde à 7 jours attendue.');
    L.time += seconds * 1000;
    for (const name of Object.keys(L.cache)) if (L.cache[name].until <= L.time) delete L.cache[name];
    for (const name of Object.keys(L.stsCache)) if (L.stsCache[name].until <= L.time) delete L.stsCache[name];
    event(L, 'time', { seconds });
  }
  function setDnssec(L, zone, status) {
    requireCondition(own(L.zones, zone) && ['secure', 'insecure', 'bogus'].includes(status), 'Zone ou état DNSSEC invalide.');
    L.zones[zone].dnssec = status;
    event(L, 'dnssec', { zone, status });
  }
  function deleteRule(L, id) {
    const i = L.rules.findIndex(rule => rule.id === id);
    requireCondition(i >= 0, 'Règle introuvable.');
    L.rules.splice(i, 1);
    event(L, 'rule-delete', { id });
  }

  function newOperations() {
    return {
      changes: [], changeSequence: 0, incidents: [], caseSequence: 0, reportImports: [],
      deliveries: {}, smtpResponses: {}, flows: []
    };
  }
  function operations(L) {
    return L.operations ??= newOperations();
  }
  function serialKey(record) {
    return JSON.stringify([record.name, record.type, record.value, record.ttl, record.zone]);
  }
  function currentRecord(L, id) {
    return L.records.find(record => record.id === id);
  }
  function namespace(L, name) {
    return Object.keys(L.zones).filter(zone => below(name, zone)).sort((a, b) => b.length - a.length)[0];
  }
  function dnsPoint(L, name, type, authority) {
    const response = lookup(L, name, type, authority);
    return {
      code: response.code,
      ttl: response.ttl || 0,
      cached: response.cached === true,
      aliases: response.chain.map(item => item.name + ' → ' + item.value),
      values: response.rows.map(row => row.value).sort(),
      validation: L.zones[namespace(L, name)]?.dnssec || 'insecure'
    };
  }
  function diagnoseDNS(L, name, type) {
    name = fqdn(name);
    type = String(type).toUpperCase();
    requireCondition(validName(name), 'Nom de diagnostic invalide.');
    requireCondition(types.includes(type) || type === 'ANY', 'Type de diagnostic inconnu.');
    const recursive = dnsPoint(L, name, type, false);
    const authority = dnsPoint(L, name, type, true);
    const consistent = recursive.code === authority.code &&
      JSON.stringify(recursive.values) === JSON.stringify(authority.values) &&
      JSON.stringify(recursive.aliases) === JSON.stringify(authority.aliases);
    const routes = type === 'MX' ? mxTargets(L, name, true).hosts.map(entry => {
      const addresses = ['A', 'AAAA'].flatMap(ipType => lookup(L, entry.host, ipType, true).rows.map(row => row.value));
      const alias = lookup(L, entry.host, 'CNAME', true).rows.length > 0;
      return { ...entry, addresses, alias, known: Boolean(sourceHost(L, entry.host)) };
    }) : [];
    return { name, type, recursive, authority, consistent, routes };
  }
  function requireText(value, min, max, label) {
    const text = String(value ?? '').trim();
    requireCondition(text.length >= min && text.length <= max && !/\x00/.test(text),
      label + ' doit contenir de ' + min + ' à ' + max + ' caractères.');
    return text;
  }
  function createChange(L, input) {
    const zone = fqdn(input.zone);
    requireCondition(own(L.zones, zone), 'Zone du plan inconnue.');
    const title = requireText(input.title, 5, 90, 'Intitulé');
    const ticket = requireText(input.ticket, 3, 32, 'Référence de changement');
    requireCondition(/^[A-Za-z0-9._-]+$/.test(ticket), 'Référence de changement invalide.');
    const op = operations(L);
    const change = {
      id: 'CH' + ++op.changeSequence, title, ticket, zone, state: 'draft',
      created: L.time, entries: [], applied: [], checks: [], approvedBy: ''
    };
    op.changes.push(change);
    event(L, 'change-create', { id: change.id, zone, ticket });
    return change;
  }
  function getChange(L, id) {
    const change = operations(L).changes.find(change => change.id === id);
    requireCondition(change, 'Plan de changement introuvable.');
    return change;
  }
  function applyEntries(target, entries) {
    // Deletions are applied first. This permits replacement of a null MX or a CNAME.
    for (const entry of entries.filter(entry => entry.op === 'delete')) removeRecord(target, entry.id);
    return entries.filter(entry => entry.op === 'put').map(entry => {
      const row = putRecord(target, entry.name, entry.type, entry.value, entry.ttl, entry.id || null);
      return clone(row);
    });
  }
  function stageChange(L, id, input) {
    const change = getChange(L, id);
    requireCondition(change.state === 'draft', 'Seul un brouillon peut être modifié.');
    if (input.op === 'unstage') {
      const index = Number(input.index);
      requireCondition(Number.isInteger(index) && index >= 0 && index < change.entries.length, 'Opération introuvable.');
      change.entries.splice(index, 1);
      change.checks = [];
      event(L, 'change-unstage', { id, index });
      return change;
    }
    const previous = input.id ? currentRecord(L, input.id) : null;
    requireCondition(!input.id || previous?.zone === change.zone, 'Enregistrement absent de la zone du plan.');
    requireCondition(!input.id || !change.entries.some(entry => entry.id === input.id), 'Cet enregistrement est déjà modifié par ce plan.');
    requireCondition(change.entries.length < 50, 'Un plan peut contenir 50 opérations.');
    let entry;
    if (input.op === 'delete') {
      requireCondition(previous, 'Sélectionne une ligne existante pour le retrait.');
      entry = { op: 'delete', id: previous.id, before: clone(previous) };
    } else {
      requireCondition(input.op === 'put', 'Opération de plan inconnue.');
      const name = fqdn(input.name);
      const type = String(input.type).toUpperCase();
      requireCondition(validName(name) && namespace(L, name) === change.zone, 'Nom hors zone du plan.');
      requireCondition(types.includes(type), 'Type DNS non pris en charge.');
      const ttl = Number(input.ttl);
      requireCondition(Number.isInteger(ttl) && ttl >= 0 && ttl <= 2147483647, 'TTL hors plage.');
      entry = { op: 'put', name, type, ttl, value: recordValue(type, input.value), id: previous?.id || '', before: previous ? clone(previous) : null };
    }
    change.entries.push(entry);
    change.checks = [];
    event(L, 'change-stage', { id, op: entry.op, name: entry.name || entry.before.name });
    return change;
  }
  function changeCheck(level, name, detail) { return { level, name, detail }; }
  function dnsChecks(L, zone) {
    const findings = [];
    const buckets = new Map();
    for (const record of L.records.filter(record => record.zone === zone)) {
      const rows = buckets.get(record.name) || [];
      rows.push(record);
      buckets.set(record.name, rows);
    }
    for (const [name, rows] of buckets) {
      const find = (level, detail) => findings.push(changeCheck(level, name, detail));
      const spfRows = rows.filter(row => row.type === 'TXT' && /^v=spf1(?:\s|$)/i.test(row.value));
      if (spfRows.length > 1) find('error', 'Plusieurs politiques SPF au même nom produisent permerror.');
      if (spfRows.length === 1 && /(?:^|\s)\+?all(?:\s|$)/i.test(spfRows[0].value)) {
        find('warning', 'Le mécanisme all accorde pass à toute source atteignant ce terme.');
      }
      const dmarcRows = rows.filter(row => row.type === 'TXT' && /^v=DMARC1\s*(?:;|$)/.test(row.value));
      if (name.startsWith('_dmarc.') && dmarcRows.length) {
        const tags = dmarcRows.length === 1 && parseTags(dmarcRows[0].value);
        if (!tags || !['none', 'quarantine', 'reject'].includes(tags.p)) find('error', 'Politique DMARC ambiguë ou p= invalide.');
        if (tags?.p === 'reject') find('warning', 'Contrôle les flux historiques et compare les témoins avant la mise en application.');
        if (tags?.pct) find('warning', 'Le champ historique pct ne figure plus dans le RFC 9989.');
      }
      if (name.includes('._domainkey.')) {
        const keys = rows.filter(row => row.type === 'TXT').map(row => parseTags(row.value)).filter(Boolean);
        if (keys.length > 1) find('error', 'Plusieurs clés DKIM TXT au même sélecteur.');
        if (keys.length === 1 && !keys[0].p) find('warning', 'Ce sélecteur contient une clé absente ou révoquée.');
      }
      const mx = rows.filter(row => row.type === 'MX');
      const policy = L.sts[name];
      for (const record of mx) {
        const host = record.value.split(' ')[1];
        if (host === '.') continue;
        if (lookup(L, host, 'CNAME', true).rows.length) find('error', 'Le MX ' + host + ' vise un alias CNAME.');
        if (!['A', 'AAAA'].some(family => lookup(L, host, family, true).rows.length)) {
          find('error', 'Aucune adresse publiée pour ' + host + '.');
        }
        if (policy?.mode === 'enforce' && !policy.mx.some(pattern =>
          pattern === host || (pattern.startsWith('*.') && host.split('.').slice(1).join('.') === pattern.slice(2)))) {
          find('warning', 'Le MX ' + host + ' reste hors de la politique MTA-STS enforce.');
        }
      }
      for (const rr of rows.filter(row => row.type === 'TLSA')) {
        const [usage, selector, match, data] = rr.value.split(' ');
        if ((match === '1' && data.length !== 64) || (match === '2' && data.length !== 128)) {
          find('error', 'Longueur de l’empreinte TLSA incohérente avec le type de correspondance.');
        }
        if (L.zones[zone].dnssec !== 'secure') find('warning', 'L’association TLSA exige DNSSEC validé pour être utilisée par DANE.');
        if (usage !== '3' || selector !== '1' || match !== '1') find('warning', 'Le laboratoire ne vérifie que TLSA 3 1 1.');
      }
    }
    return findings;
  }
  function validateChange(L, id, note = false) {
    const change = getChange(L, id);
    requireCondition(change.state === 'draft', 'Seul un brouillon peut être validé.');
    const findings = [];
    const target = clone(L);
    if (!change.entries.length) findings.push(changeCheck('error', change.zone, 'Le plan ne contient aucune opération.'));
    for (const entry of change.entries.filter(entry => entry.before)) {
      const current = currentRecord(L, entry.id);
      if (!current || serialKey(entry.before) !== serialKey(current)) {
        findings.push(changeCheck('error', entry.before.name, 'La ligne a changé depuis sa mise en plan. Actualise le brouillon.'));
      }
    }
    if (!findings.length) {
      try {
        applyEntries(target, change.entries);
        const existing = new Set(dnsChecks(L, change.zone).map(item => JSON.stringify(item)));
        for (const item of dnsChecks(target, change.zone)) {
          // Existing nonconformities remain visible but do not prevent an independent repair.
          findings.push(existing.has(JSON.stringify(item)) && item.level === 'error'
            ? { ...item, level: 'warning', detail: 'Écart préexistant · ' + item.detail } : item);
        }
      } catch (error) {
        findings.push(changeCheck('error', change.zone, error.message));
      }
    }
    const valid = !findings.some(item => item.level === 'error');
    if (note) {
      change.checks = findings;
      event(L, 'change-validate', { id, valid, findings: findings.length });
    }
    return { valid, findings, records: target.records.filter(record => record.zone === change.zone) };
  }
  function commitChange(L, id, person) {
    const change = getChange(L, id);
    const approvedBy = requireText(person, 3, 50, 'Responsable');
    const result = validateChange(L, id);
    requireCondition(result.valid, result.findings.find(item => item.level === 'error')?.detail);
    const target = clone(L);
    const rows = applyEntries(target, change.entries);
    L.records = target.records;
    L.recordSeq = target.recordSeq;
    change.applied = rows;
    change.state = 'committed';
    change.approvedBy = approvedBy;
    change.committed = L.time;
    change.checks = result.findings;
    event(L, 'change-commit', { id, approvedBy, zone: change.zone, count: change.entries.length });
    return change;
  }
  function revertChange(L, id, reason) {
    const change = getChange(L, id);
    requireCondition(change.state === 'committed', 'Le plan doit être appliqué avant le retour arrière.');
    reason = requireText(reason, 8, 250, 'Justification');
    for (const row of change.applied) {
      const current = currentRecord(L, row.id);
      requireCondition(current && serialKey(current) === serialKey(row), 'Une ligne publiée a changé. Prépare un nouveau plan.');
    }
    const target = clone(L);
    for (const row of change.applied) removeRecord(target, row.id);
    for (const entry of change.entries.filter(entry => entry.before)) {
      const before = entry.before;
      const restored = putRecord(target, before.name, before.type, before.value, before.ttl);
      restored.id = before.id;
    }
    L.records = target.records;
    L.recordSeq = target.recordSeq;
    change.state = 'reverted';
    change.reverted = L.time;
    event(L, 'change-revert', { id, reason, zone: change.zone });
    return change;
  }

  function fixtureHeaders(L, id) {
    const message = getMessage(L, id);
    return messageHeaders(message, inspect(clone(L), id, false).auth, L.time);
  }
  function messageHeaders(message, info, time) {
    const date = new Date(message.handled || time).toUTCString().replace('GMT', '+0000');
    const spfWord = { pass: 'Pass', fail: 'Fail', softfail: 'SoftFail', neutral: 'Neutral', none: 'None',
      permerror: 'PermError', temperror: 'TempError' }[info.spf.status] || 'None';
    const spfNote = { pass: 'designates ' + message.ip + ' as permitted sender',
      fail: 'does not designate ' + message.ip + ' as permitted sender',
      softfail: 'transitioning domain of ' + info.spf.domain + ' does not designate ' + message.ip + ' as permitted sender' }[info.spf.status];
    const comment = spfNote ? (info.spf.status === 'softfail' ? spfNote : 'domain of ' + (message.envelope || 'postmaster@' + message.helo) + ' ' + spfNote) :
      info.spf.status + ' result for ' + info.spf.domain;
    const fake = (seed, n) => {
      let out = '';
      let x = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      for (let i = 0; i < n; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; out += abc[(x >>> 25) & 63]; }
      return out;
    };
    const authenticationLine = [
      'Authentication-Results: mx01.aurora.local',
      ' spf=' + info.spf.status + ' (mx01.aurora.local: ' + comment + ') smtp.mailfrom=' + info.spf.domain,
      ...info.dkim.map(item => ' dkim=' + item.status + ' header.d=' + item.domain + ' header.s=' + item.selector +
        ' header.b=' + fake(message.id + item.domain, 8)),
      ' dmarc=' + info.dmarc.status + ' (p=' + (info.dmarc.requested || 'none') + ' dis=' + (info.dmarc.disposition || 'none') +
        ') header.from=' + info.dmarc.author
    ].join(';\r\n');
    const receivedSPF = 'Received-SPF: ' + spfWord + ' (mx01.aurora.local: ' + comment + ')\r\n client-ip=' + message.ip +
      '; envelope-from=' + (message.envelope || '<>') + '; helo=' + message.helo + ';';
    const received = ['Received: from ' + message.helo + ' (' + message.helo + ' [' + message.ip + '])',
      '\tby mx01.aurora.local (Postfix) with ESMTPS id ' + message.id, '\tfor <' + message.to + '>; ' + date].join('\r\n');
    return ['Return-Path: <' + (message.envelope || '') + '>', authenticationLine, receivedSPF, received,
      ...message.signatures.map(signature => 'DKIM-Signature: v=1; a=rsa-sha256; c=' + (signature.canon || 'relaxed/relaxed') +
        '; d=' + signature.domain + '; s=' + signature.selector + ';\r\n\th=' + signature.headers.join(':').toLowerCase() +
        '; bh=' + fake(message.id + 'bh', 43) + '=;\r\n\tb=' + fake(message.id + signature.domain, 64)),
      'From: ' + message.from, 'To: ' + message.to, 'Subject: ' + message.subject,
      ...(message.replyTo ? ['Reply-To: ' + message.replyTo] : []),
      'Date: ' + date, 'Message-ID: <' + message.id.toLowerCase() + '@' + mailDomain(message.from) + '>',
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8',
      '', ''].join('\r\n');
  }
  function stripComments(text) {
    let output = '';
    let depth = 0;
    let quote = false;
    let escaped = false;
    for (const ch of text) {
      if (escaped) {
        if (!depth) output += ch;
        escaped = false;
      } else if (ch === '\\') {
        if (!depth) output += ch;
        escaped = true;
      } else if (ch === '"' && !depth) {
        quote = !quote;
        output += ch;
      } else if (ch === '(' && !quote) {
        depth++;
      } else if (ch === ')' && depth) {
        depth--;
        if (!depth) output += ' ';
      } else if (!depth) {
        output += ch;
      }
    }
    return output.trim();
  }
  function authSegments(value) {
    const pieces = [];
    let item = '';
    let quoted = false;
    let escaped = false;
    for (const ch of stripComments(value)) {
      if (escaped) {
        item += ch;
        escaped = false;
      } else if (ch === '\\' && quoted) {
        item += ch;
        escaped = true;
      } else if (ch === '"') {
        quoted = !quoted;
        item += ch;
      } else if (ch === ';' && !quoted) {
        pieces.push(item.trim());
        item = '';
      } else {
        item += ch;
      }
    }
    pieces.push(item.trim());
    return pieces;
  }
  function parseAuthHeader(row, trustedIds) {
    const [identifier, ...parts] = authSegments(row.value);
    const host = fqdn(identifier.split(/\s+/, 1)[0]);
    const results = [];
    for (const part of parts) {
      const m = /^([a-z0-9_-]+)(?:\/([0-9]+))?\s*=\s*([a-z0-9_-]+)/i.exec(part);
      if (!m) continue;
      const attrs = {};
      for (const item of part.slice(m[0].length).matchAll(/(?:^|\s)(smtp\.[a-z]+|header\.[a-z]+|policy\.[a-z]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^\s]+)/gi)) {
        attrs[item[1].toLowerCase()] = item[2].replace(/^"|"$/g, '');
      }
      results.push({ method: m[1].toLowerCase(), version: m[2] || '', result: m[3].toLowerCase(), attrs });
    }
    return { host, line: row.line, recognized: trustedIds.includes(host), results };
  }
  function collectHeaders(raw, trustedIds = ['mx01.aurora.local']) {
    raw = requireText(raw, 8, 65536, 'En-tête brut');
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    const rows = [];
    const errors = [];
    let previous = null;
    let consumed = 0;
    for (const [index, line] of lines.entries()) {
      if (!line) break;
      consumed++;
      if (line.length > 998) errors.push('Ligne ' + (index + 1) + ' au-delà de 998 caractères.');
      if (/^[ \t]/.test(line) && previous) {
        previous.value += ' ' + line.trim();
        continue;
      }
      const match = /^([!-9;-~]+):[ \t]*(.*)$/.exec(line);
      if (!match) {
        errors.push('Ligne ' + (index + 1) + ' sans champ RFC 5322 exploitable.');
        previous = null;
        continue;
      }
      previous = { name: match[1].toLowerCase(), value: match[2], line: index + 1 };
      rows.push(previous);
    }
    const all = name => rows.filter(row => row.name === name);
    const single = name => all(name).length === 1 ? all(name)[0].value : '';
    const mailbox = value => {
      const bare = stripComments(value).replace(/.*<([^<>]+)>\s*$/, '$1').trim();
      return /^[^@\s,<>]+@[^@\s,<>]+$/.test(bare) ? bare : '';
    };
    if (all('from').length !== 1) errors.push('Le message doit présenter un seul champ From pour cette analyse.');
    const author = mailbox(single('from'));
    if (!author) errors.push('Adresse d’auteur absente ou syntaxe complexe non prise en charge.');
    const received = all('received').map(row => {
      const delimiter = row.value.lastIndexOf(';');
      const trace = stripComments(delimiter < 0 ? row.value : row.value.slice(0, delimiter));
      const from = /\bfrom\s+([^\s;]+)/i.exec(trace)?.[1] || '';
      const by = fqdn(/\bby\s+([^\s;]+)/i.exec(trace)?.[1]);
      const id = /\bid\s+([^\s;]+)/i.exec(trace)?.[1] || '';
      const timestamp = delimiter < 0 ? NaN : Date.parse(row.value.slice(delimiter + 1));
      return { from, by, id, line: row.line, time: Number.isFinite(timestamp) ? timestamp : null,
        localName: trustedIds.includes(by), raw: row.value };
    });
    const firstExternal = received.findIndex(hop => !hop.localName);
    const localTrace = firstExternal < 0 ? received.length : firstExternal;
    const signed = all('dkim-signature').map(row => {
      const tags = parseTags(row.value);
      return { line: row.line, valid: Boolean(tags?.d && tags.s), domain: tags?.d || '',
        selector: tags?.s || '', algorithm: tags?.a || '', signed: tags?.h?.split(':').map(item => item.trim()) || [] };
    });
    const auth = all('authentication-results').map(row => {
      const result = parseAuthHeader(row, trustedIds);
      // A matching authserv-id is only a textual hint, never a proof for pasted text.
      return { ...result, backedByLocalTrace: received.slice(0, localTrace).some(hop => hop.by === result.host) };
    });
    const envelope = single('return-path');
    const reply = mailbox(single('reply-to'));
    if (reply && author && mailDomain(reply) !== mailDomain(author)) errors.push('Reply-To et From utilisent des domaines distincts.');
    if (auth.length && !auth.some(row => row.recognized)) errors.push('Aucun authserv-id ne figure dans les noms locaux attendus.');
    return { rows, errors, consumed, author, reply, envelope, messageId: single('message-id'), received, auth, signed };
  }

  function inventory(L) {
    const entries = new Map();
    for (const message of L.messages.filter(row => row.direction === 'out')) {
      const sender = mailDomain(message.from);
      const current = entries.get(sender) || { name: sender, fixtures: [], envelopes: [], selectors: [], ips: [] };
      current.fixtures.push(message.id);
      for (const [prop, value] of [['envelopes', mailDomain(message.envelope)], ['ips', message.ip]]) {
        if (value && !current[prop].includes(value)) current[prop].push(value);
      }
      for (const signature of message.signatures) {
        const name = signature.selector + '._domainkey.' + signature.domain;
        if (!current.selectors.includes(name)) current.selectors.push(name);
      }
      entries.set(sender, current);
    }
    return Array.from(entries.values());
  }
  const providerIds = ['gmail', 'yahoo', 'outlook'];
  function saveFlow(L, input) {
    const fixture = getMessage(L, String(input.fixture));
    requireCondition(fixture.direction === 'out', 'Choisis un témoin sortant.');
    requireCondition(providerIds.includes(input.provider), 'Fournisseur inconnu.');
    requireCondition(['transaction', 'marketing'].includes(input.kind), 'Catégorie du flux inconnue.');
    const volume = Number(input.volume);
    const spam = input.spam === '' || input.spam == null ? null : Number(input.spam);
    requireCondition(Number.isInteger(volume) && volume >= 0 && volume <= 50000000, 'Volume journalier invalide.');
    requireCondition(spam === null || (spam >= 0 && spam <= 100), 'Taux de plainte invalide.');
    const flows = operations(L).flows;
    const id = input.provider + '/' + fixture.id;
    const flow = {
      id, fixture: fixture.id, provider: input.provider, kind: input.kind, volume, spam,
      transmissionTLS: input.transmissionTLS === true, oneClick: input.oneClick === true,
      visibleOptout: input.visibleOptout === true, bulkYahoo: input.bulkYahoo === true,
      responsible: requireText(input.responsible, 3, 70, 'Propriétaire'), at: L.time
    };
    const index = flows.findIndex(row => row.id === id);
    if (index < 0) flows.push(flow);
    else flows[index] = flow;
    event(L, 'provider-flow', { id, volume, kind: flow.kind });
    return flow;
  }
  function providerAudit(L, flow) {
    const message = getMessage(L, flow.fixture);
    const model = clone(L);
    const info = inspect(model, message.id, false).auth;
    const entries = operations(L).flows.filter(row => row.provider === flow.provider);
    const aggregateVolume = flow.provider === 'gmail' ? entries.filter(entry =>
      org(L, mailDomain(getMessage(L, entry.fixture).from)) === org(L, mailDomain(message.from)))
      .reduce((sum, item) => sum + item.volume, 0) : flow.volume;
    const bulkSender = flow.provider === 'yahoo' ? flow.bulkYahoo :
      flow.provider === 'gmail' ? aggregateVolume >= 5000 : aggregateVolume > 5000;
    const tests = [];
    const put = (label, state, detail) => tests.push({ label, state, detail });
    const spfPass = info.spf.status === 'pass';
    const dkimPass = info.dkim.some(item => item.status === 'pass');
    const requireBoth = bulkSender;
    put(requireBoth ? 'SPF et DKIM' : 'SPF ou DKIM',
      (requireBoth ? spfPass && dkimPass : spfPass || dkimPass) ? 'pass' : 'fail',
      'SPF ' + info.spf.status + ', DKIM ' + info.dkim.map(item => item.status).join(', '));
    if (bulkSender) put('DMARC aligné', info.dmarc.status === 'pass' ? 'pass' : 'fail',
      'Politique ' + info.dmarc.requested + ', domaine auteur ' + info.dmarc.author);
    const ptr = lookup(model, reverseName(message.ip), 'PTR').rows.map(row => row.value);
    const version = ip(message.ip)?.bits === 128 ? 'AAAA' : 'A';
    const forward = ptr.some(name => lookup(model, name, version).rows.some(row => row.value === message.ip));
    if (flow.provider !== 'outlook') {
      put('DNS direct et inverse', forward ? 'pass' : 'fail', ptr.join(', ') || 'Aucun PTR observé.');
      put('Transport TLS', flow.transmissionTLS ? 'pass' : 'review',
        flow.transmissionTLS ? 'Preuve de transport déclarée.' : 'Ajoute une preuve TLS du message distribué.');
      put('Plaintes', flow.spam == null ? 'review' : flow.spam < 0.3 ? 'pass' : 'fail',
        flow.spam == null ? 'Taux indisponible pour la période.' : flow.spam + ' % déclarés pour cette population.');
      if (bulkSender && flow.kind === 'marketing') put('Désabonnement',
        flow.oneClick && flow.visibleOptout ? 'pass' : 'fail', 'Le POST en un clic et le lien visible sont évalués séparément.');
    }
    put('Qualité de collecte', 'review', 'Contrôle la période de comptage, l’origine du volume et la preuve de réception.');
    return { bulk: bulkSender, volume: aggregateVolume, info, tests,
      verdict: tests.some(test => test.state === 'fail') ? 'fail' : 'review' };
  }

  function bimiStatus(L, author, selector = 'default', fixture = '') {
    author = fqdn(author);
    selector = fqdn(selector);
    requireCondition(validName(author) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(selector), 'Auteur ou sélecteur BIMI invalide.');
    const model = clone(L);
    const name = selector + '._bimi.' + author;
    const lookupResult = txt(model, name, /^v=BIMI1\s*(?:;|$)/);
    const tags = lookupResult.records.length === 1 && parseTags(lookupResult.records[0]);
    const direct = policyAt(model, author).tags;
    const base = org(L, author);
    const parent = policyAt(model, base).tags;
    const policy = direct?.p || (parent?.sp || parent?.p || 'none');
    const parentPolicy = parent?.p || 'none';
    const enforcement = policy !== 'none' && parentPolicy !== 'none' && (parent?.sp || parentPolicy) !== 'none';
    const uri = value => {
      if (!value) return false;
      try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username && !u.password && !u.hash;
      } catch (_) { return false; }
    };
    const logo = tags?.l || '';
    const cert = tags?.a || '';
    const message = fixture ? getMessage(L, fixture) : null;
    const auth = message ? inspect(model, message.id, false).auth.dmarc : null;
    return {
      name, count: lookupResult.records.length, policy, parentPolicy, enforcement,
      logo, cert, validLogo: uri(logo), validCert: uri(cert),
      aligned: auth ? auth.author === author && auth.status === 'pass' : null,
      legacyPct: direct?.pct || parent?.pct || '100',
      findings: [
        [Boolean(tags), 'Un seul TXT BIMI valide au nom du sélecteur.'],
        [enforcement, 'Politique appliquée au domaine organisationnel et au domaine auteur.'],
        [uri(logo), 'Le logo est référencé par un URL HTTPS. Son profil SVG Tiny PS reste à vérifier.'],
        [uri(cert), 'Une attestation HTTPS est annoncée. Son type et sa chaîne restent à vérifier.'],
        [auth?.author === author && auth.status === 'pass', 'Le témoin fourni est aligné avec le domaine demandé.']
      ]
    };
  }

  const caseOwners = ['soc', 'service-desk', 'daf', 'identite', 'infra'];
  const caseStates = ['open', 'contained', 'monitoring', 'closed'];
  const caseActions = ['observation', 'communication', 'identity', 'payment', 'filter', 'recovery'];
  function createCase(L, input) {
    const title = requireText(input.title, 6, 100, 'Intitulé');
    const campaign = String(input.campaign || '').trim();
    requireCondition(!campaign || L.messages.some(message => message.campaign === campaign), 'Campagne absente du journal.');
    const subject = String(input.anchor || '').trim();
    if (subject) getMessage(L, subject);
    requireCondition(caseOwners.includes(input.owner), 'Équipe responsable inconnue.');
    const priority = Number(input.priority);
    requireCondition([1, 2, 3].includes(priority), 'Priorité attendue entre 1 et 3.');
    const op = operations(L);
    const incident = {
      id: 'INC' + ++op.caseSequence, title, campaign, subject, owner: input.owner, priority,
      created: L.time, status: 'open', evidence: [], actions: [], members: [], resolution: ''
    };
    if (subject) incident.members.push(subject);
    op.incidents.push(incident);
    event(L, 'case-create', { id: incident.id, campaign, owner: incident.owner });
    return incident;
  }
  function getCase(L, id) {
    const incident = operations(L).incidents.find(item => item.id === id);
    requireCondition(incident, 'Dossier d’incident introuvable.');
    return incident;
  }
  function caseSearch(L, input) {
    const author = fqdn(input.domain);
    const recipient = String(input.recipient || '').trim().toLowerCase();
    const campaign = String(input.campaign || '').trim();
    const status = String(input.status || '').trim();
    const text = String(input.text || '').trim().toLowerCase();
    const attachment = String(input.attachment || '').trim().toLowerCase();
    const from = input.from ? Date.parse(input.from) : -Infinity;
    const through = input.through ? Date.parse(input.through) : Infinity;
    requireCondition(!author || validName(author), 'Domaine From invalide.');
    requireCondition(!recipient || /^[^@\s]+@[^@\s]+$/.test(recipient), 'Destinataire de recherche invalide.');
    requireCondition(!attachment || /^[a-f0-9]{64}$/.test(attachment), 'SHA-256 attendu sous forme de 64 chiffres hexadécimaux.');
    requireCondition(!status || ['queued', 'deferred', 'delivered', 'quarantined', 'rejected', 'purged'].includes(status), 'État de message inconnu.');
    requireCondition(from <= through, 'Intervalle de recherche invalide.');
    return L.messages.filter(message => {
      const handled = message.handled || baseTime;
      return (!author || mailDomain(message.from) === author) &&
        (!recipient || message.to.toLowerCase() === recipient) &&
        (!campaign || message.campaign === campaign) &&
        (!status || message.status === status) &&
        (!text || [message.id, message.subject, message.from, message.replyTo].some(value =>
          String(value || '').toLowerCase().includes(text))) &&
        (!attachment || message.attachments.some(file => file.hash === attachment)) &&
        from <= handled && handled <= through;
    });
  }
  function updateCase(L, id, action, input) {
    const incident = getCase(L, id);
    requireCondition(incident.status !== 'closed', 'Le dossier est clôturé.');
    if (action === 'attach') {
      const message = getMessage(L, input.message);
      if (!incident.members.includes(message.id)) incident.members.push(message.id);
      event(L, 'case-member', { id, message: message.id });
    } else if (action === 'assign') {
      requireCondition(caseOwners.includes(input.owner), 'Équipe responsable inconnue.');
      const before = incident.owner;
      incident.owner = input.owner;
      event(L, 'case-assign', { id, before, owner: input.owner });
    } else {
      requireCondition(caseActions.includes(action), 'Type d’action incident inconnu.');
      const detail = requireText(input.detail, 8, 1000, 'Compte rendu');
      requireCondition(caseOwners.includes(input.owner), 'Équipe chargée de l’action inconnue.');
      incident.actions.push({ time: L.time, type: action, detail, owner: input.owner });
      event(L, 'case-action', { id, type: action, owner: input.owner });
    }
    return incident;
  }
  function evidenceFingerprint(text) {
    // A stable non-cryptographic identity for deduplication in this offline model.
    let fingerprint = 2166136261;
    for (const byte of text) fingerprint = Math.imul(fingerprint ^ byte.charCodeAt(0), 16777619) >>> 0;
    return 'atelier-' + fingerprint.toString(16).padStart(8, '0');
  }
  function captureEvidence(L, id, messageId, note) {
    const incident = getCase(L, id);
    requireCondition(incident.status !== 'closed', 'Le dossier est clôturé.');
    const message = getMessage(L, messageId);
    note = requireText(note, 8, 250, 'Justification de collecte');
    const original = {
      fields: clone(message.fields), signatures: clone(message.signatures), ip: message.ip,
      envelope: message.envelope, to: message.to, helo: message.helo, campaign: message.campaign,
      attachments: clone(message.attachments), urls: clone(message.urls), body: message.body
    };
    const fingerprint = evidenceFingerprint(JSON.stringify(original));
    const prior = incident.evidence.find(row => row.message === messageId && row.fingerprint === fingerprint);
    if (prior) return prior;
    const evidence = {
      message: messageId, time: L.time, fingerprint, note,
      original, disposition: message.status, analysis: clone(L.analysis[messageId] || null),
      headers: fixtureHeaders(L, messageId)
    };
    incident.evidence.push(evidence);
    if (!incident.members.includes(messageId)) incident.members.push(messageId);
    event(L, 'case-capture', { id, message: messageId, fingerprint });
    return evidence;
  }
  function resolveCase(L, id, input) {
    const incident = getCase(L, id);
    requireCondition(caseStates.indexOf(input.status) === caseStates.indexOf(incident.status) + 1,
      'Transitions autorisées dans l’ordre Ouvert, Contenu, Sous surveillance et Clôturé.');
    const note = requireText(input.note, 12, 1000, 'Motif de la transition');
    if (input.status === 'contained') {
      requireCondition(incident.evidence.length > 0, 'Conserve un original avant de qualifier le confinement.');
      const active = incident.members.map(message => getMessage(L, message)).filter(message =>
        ['queued', 'deferred', 'delivered'].includes(message.status));
      requireCondition(!active.length, 'Des exemplaires associés restent actifs dans la file ou une boîte.');
    } else if (input.status === 'monitoring') {
      const witness = getMessage(L, input.witness);
      requireCondition(!incident.members.includes(witness.id) && witness.status === 'delivered' &&
        L.analysis[witness.id]?.auth.dmarc.status === 'pass', 'Un témoin distinct, distribué et aligné est requis.');
      incident.witness = witness.id;
    } else {
      requireCondition(incident.actions.some(item => item.type === 'recovery'), 'Consigne les vérifications de reprise dans le dossier.');
      incident.resolution = note;
      incident.closed = L.time;
    }
    const before = incident.status;
    incident.status = input.status;
    incident.actions.push({ time: L.time, type: 'observation', detail: note, owner: incident.owner });
    event(L, 'case-state', { id, before, state: input.status, witness: incident.witness || '' });
    return incident;
  }
  function caseTimeline(L, id) {
    const incident = getCase(L, id);
    return L.ev.filter(e => (e.kind.startsWith('case-') && e.id === id) ||
      (incident.members.includes(e.id) && ['delivery', 'disposition', 'user-report', 'inspect', 'smtp-attempt'].includes(e.kind)))
      .sort((a, b) => a.seq - b.seq);
  }

  function routeDelivery(L, id) {
    const message = getMessage(L, id);
    requireCondition(message.direction === 'out', 'Les nouvelles tentatives SMTP concernent les flux sortants.');
    const destination = mailDomain(message.to);
    const mx = mxTargets(L, destination);
    const routes = mx.hosts.map(row => {
      const addresses = ['A', 'AAAA'].flatMap(type => lookup(L, row.host, type).rows.map(item => item.value));
      const decision = transport(L, destination, row.host);
      const response = operations(L).smtpResponses[row.host] || (decision.exists ? '250' : '');
      const eligible = addresses.length > 0 && !decision.blocked && Boolean(response);
      return {
        ...row, addresses, eligible, response, decision,
        reason: !addresses.length ? 'no-address' : decision.blocked ? decision.failure : !response ? 'connection-timeout' : ''
      };
    });
    return { destination, code: mx.code, routes };
  }
  function deliveryQueue(L) {
    return L.messages.filter(m => m.direction === 'out').map(m => {
      const stored = operations(L).deliveries[m.id];
      return { id: m.id, to: m.to, from: m.from, subject: m.subject, status: m.status,
        next: stored?.next || 0, attempts: stored?.attempts || [] };
    });
  }
  function changeQueueSchedule(L, host, code) {
    host = fqdn(host);
    requireCondition(sourceHost(L, host), 'Relais SMTP inconnu.');
    requireCondition(['250', '421', '450', '451', '550', '554', ''].includes(code), 'Réponse de laboratoire inconnue.');
    if (code) operations(L).smtpResponses[host] = code;
    else delete operations(L).smtpResponses[host];
    event(L, 'smtp-schedule', { host, code: code || 'default' });
  }
  function attemptDelivery(L, id) {
    const message = getMessage(L, id);
    requireCondition(['queued', 'deferred'].includes(message.status), 'Message hors file de transport.');
    const state = operations(L).deliveries[id] || { attempts: [], next: 0 };
    requireCondition(state.next <= L.time, 'L’intervalle de reprise n’est pas encore écoulé.');
    const route = routeDelivery(L, id);
    const attempt = { at: L.time, code: '', mx: '', routes: [] };
    const failures = { NULLMX: '556', NXDOMAIN: '550', SERVFAIL: '451', FORMERR: '451' };
    let code = failures[route.code] || '451';
    for (const row of route.routes) {
      attempt.routes.push({ host: row.host, code: row.eligible ? row.response : '', reason: row.reason });
      if (!row.eligible) continue;
      code = row.response;
      attempt.mx = row.host;
      if (!code.startsWith('4')) break;
    }
    attempt.code = code;
    state.attempts.push(attempt);
    operations(L).deliveries[id] = state;
    if (code.startsWith('2')) {
      message.status = 'delivered';
      message.handled = L.time;
      state.next = 0;
      const analysis = inspect(L, id, false);
      L.analysis[id] = analysis;
      reportRow(L, message, analysis);
    } else if (code.startsWith('5')) {
      message.status = 'rejected';
      message.handled = L.time;
      state.next = 0;
    } else {
      message.status = 'deferred';
      state.next = L.time + Math.min(21600, 300 * 2 ** (state.attempts.length - 1)) * 1000;
    }
    event(L, 'smtp-attempt', { id, code, host: attempt.mx, state: message.status, next: state.next });
    return attempt;
  }

  function xmlEscape(text) {
    return String(text ?? '').replace(/[&<>"']/g, ch =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);
  }
  function xmlTag(name, value, indent = '') {
    return indent + '<' + name + '>' + xmlEscape(value) + '</' + name + '>';
  }
  function reportMetadata(L, name, day, reporter) {
    requireCondition(validName(name), 'Domaine de rapport invalide.');
    requireCondition(Number.isFinite(day) && dayStart(day) === day && Number.isFinite(new Date(day).valueOf()), 'Jour UTC de rapport invalide.');
    const model = clone(L);
    const policy = policyAt(model, name).tags;
    requireCondition(policy, 'Aucune politique DMARC publiée au nom demandé.');
    const available = observed(L, name, day);
    const rows = reporter ? available.filter(row => row.reporter === reporter) : available;
    requireCondition(rows.length > 0, 'Aucune ligne pour cette fenêtre et ce rapporteur.');
    const source = reporter || 'atelier.aurora.local';
    return {
      policy, rows, source,
      id: 'aurora-' + name + '-' + Math.floor(day / 86400000) + '-' + source,
      begin: Math.floor(day / 1000), end: Math.floor(day / 1000) + 86399
    };
  }
  function exportAggregate(L, name, day, reporter = '') {
    const data = reportMetadata(L, name, day, reporter);
    const { policy } = data;
    const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<feedback xmlns="urn:ietf:params:xml:ns:dmarc-2.0">',
      '  <version>1.0</version>', '  <report_metadata>', xmlTag('org_name', data.source, '    '),
      xmlTag('email', 'dmarc@aurora.local', '    '), xmlTag('report_id', data.id, '    '),
      '    <date_range>', xmlTag('begin', data.begin, '      '), xmlTag('end', data.end, '      '),
      '    </date_range>', '  </report_metadata>', '  <policy_published>',
      xmlTag('domain', name, '    '), xmlTag('adkim', policy.adkim || 'r', '    '),
      xmlTag('aspf', policy.aspf || 'r', '    '), xmlTag('p', policy.p, '    '),
      ...(policy.sp ? [xmlTag('sp', policy.sp, '    ')] : []),
      '  </policy_published>'];
    for (const row of data.rows) {
      lines.push('  <record>', '    <row>', xmlTag('source_ip', row.ip, '      '), xmlTag('count', row.count, '      '),
        '      <policy_evaluated>', xmlTag('disposition', row.disposition, '        '),
        xmlTag('dkim', row.dkim, '        '), xmlTag('spf', row.spf, '        '));
      if (row.override) lines.push('        <reason>', xmlTag('type', row.override, '          '), '        </reason>');
      lines.push('      </policy_evaluated>', '    </row>', '    <identifiers>');
      if (row.spfDomain) lines.push(xmlTag('envelope_from', row.spfDomain, '      '));
      lines.push(xmlTag('header_from', row.from, '      '), '    </identifiers>', '    <auth_results>');
      if (row.dkimDomain) lines.push('      <dkim>', xmlTag('domain', row.dkimDomain, '        '),
        ...(row.selector ? [xmlTag('selector', row.selector, '        ')] : []),
        xmlTag('result', row.dkimResult, '        '), '      </dkim>');
      if (row.spfDomain) lines.push('      <spf>', xmlTag('domain', row.spfDomain, '        '),
        xmlTag('scope', 'mfrom', '        '), xmlTag('result', row.spfResult, '        '), '      </spf>');
      lines.push('    </auth_results>', '  </record>');
    }
    return lines.concat('</feedback>').join('\n');
  }
  function xmlDecode(value) {
    const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return value.replace(/&([^;]+);/g, (original, entity) => {
      if (own(entities, entity)) return entities[entity];
      const code = /^#\d+$/.test(entity) ? Number(entity.slice(1)) :
        /^#x[\da-f]+$/i.test(entity) ? parseInt(entity.slice(2), 16) : NaN;
      requireCondition(Number.isInteger(code) && code > 0 && code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff), 'Entité XML inconnue ou invalide.');
      return String.fromCodePoint(code);
    });
  }
  function parseReportXML(input) {
    const source = requireText(input, 20, 240000, 'Rapport XML').replace(/^<\?xml[^?]*\?>\s*/i, '');
    requireCondition(!/<[!?]/.test(source), 'Les déclarations, entités externes, commentaires et CDATA ne sont pas pris en charge.');
    const root = { name: '', children: [], text: '' };
    const stack = [root];
    const tokens = source.match(/<[^<>]+>|[^<>]+|[<>]/g) || [];
    let nodes = 0;
    for (const token of tokens) {
      const current = stack.at(-1);
      const opening = /^<([a-z][a-z0-9_-]*)(?:\s+xmlns\s*=\s*["']urn:ietf:params:xml:ns:dmarc-2\.0["'])?\s*(\/?)>$/i.exec(token);
      const closing = /^<\/([a-z][a-z0-9_-]*)\s*>$/i.exec(token);
      if (opening) {
        requireCondition(++nodes <= 9000 && stack.length <= 16, 'Rapport trop complexe pour l’atelier.');
        const node = { name: opening[1], children: [], text: '' };
        current.children.push(node);
        if (!opening[2]) stack.push(node);
      } else if (closing) {
        requireCondition(current.name === closing[1], 'Balises XML déséquilibrées.');
        stack.pop();
      } else {
        requireCondition(!/[<>]/.test(token), 'Marqueur XML non reconnu.');
        current.text += xmlDecode(token);
      }
    }
    requireCondition(stack.length === 1 && root.children.length === 1 && !root.text.trim() &&
      root.children[0].name === 'feedback', 'Élément feedback unique attendu.');
    return root.children[0];
  }
  function child(node, name) {
    const rows = node?.children.filter(item => item.name === name) || [];
    requireCondition(rows.length <= 1, 'Champ XML répété · ' + name);
    return rows[0] || null;
  }
  function childText(node, name) {
    return child(node, name)?.text.trim() || '';
  }
  function collectAggregate(L, input) {
    const root = parseReportXML(input);
    const meta = child(root, 'report_metadata');
    const policy = child(root, 'policy_published');
    const date = child(meta, 'date_range');
    const reportId = requireText(childText(meta, 'report_id'), 1, 150, 'Identifiant du rapport');
    const reporter = requireText(childText(meta, 'org_name'), 1, 100, 'Nom du rapporteur');
    const name = fqdn(childText(policy, 'domain'));
    const begin = Number(childText(date, 'begin'));
    const end = Number(childText(date, 'end'));
    requireCondition(own(L.zones, name), 'Domaine du rapport hors des zones du laboratoire.');
    requireCondition(childText(date, 'begin') && childText(date, 'end') && Number.isSafeInteger(begin) &&
      Number.isSafeInteger(end) && begin > 0 && end >= begin && end - begin <= 31 * 86400 &&
      Number.isFinite(new Date(end * 1000).valueOf()), 'Fenêtre de dates XML invalide.');
    const imports = operations(L).reportImports;
    const fingerprint = JSON.stringify([reporter, reportId, name]);
    requireCondition(!imports.some(row => row.fingerprint === fingerprint), 'Rapport déjà collecté.');
    const parsed = root.children.filter(node => node.name === 'record').map(item => {
      const row = child(item, 'row');
      const evaluated = child(row, 'policy_evaluated');
      const identifiers = child(item, 'identifiers');
      const results = child(item, 'auth_results');
      const src = childText(row, 'source_ip');
      const count = Number(childText(row, 'count'));
      const disposition = childText(evaluated, 'disposition');
      const spfStatus = childText(evaluated, 'spf');
      const dkimStatus = childText(evaluated, 'dkim');
      const author = fqdn(childText(identifiers, 'header_from'));
      requireCondition(ip(src) && Number.isSafeInteger(count) && count > 0 && count <= 1000000000 &&
        ['none', 'quarantine', 'reject'].includes(disposition) && [spfStatus, dkimStatus].every(s => ['pass', 'fail'].includes(s)) &&
        validName(author), 'Ligne d’agrégat non valide.');
      const auth = result => results?.children.filter(node => node.name === result)
        .map(row => ({ domain: fqdn(childText(row, 'domain')), result: childText(row, 'result'),
          selector: childText(row, 'selector') })) || [];
      const spfItems = auth('spf');
      const dkimItems = auth('dkim');
      const spfRow = spfItems.find(row => row.result === 'pass') || spfItems[0];
      const dkimRow = dkimItems.find(row => row.result === 'pass') || dkimItems[0];
      return {
        time: begin * 1000, end: end * 1000, reporter, domain: name, from: author,
        ip: src, count, disposition, spf: spfStatus, dkim: dkimStatus,
        spfDomain: spfRow?.domain || '', spfResult: spfRow?.result || 'none',
        dkimDomain: dkimRow?.domain || '', dkimResult: dkimRow?.result || 'none', selector: dkimRow?.selector || '',
        override: childText(evaluated.children.find(node => node.name === 'reason'), 'type'), importId: reportId
      };
    });
    requireCondition(parsed.length > 0 && parsed.length <= 500, 'Un rapport doit contenir de 1 à 500 lignes.');
    L.observations.push(...parsed);
    const summary = { fingerprint, reporter, id: reportId, name, begin, end, rows: parsed.length,
      volume: parsed.reduce((sum, row) => sum + row.count, 0), at: L.time };
    imports.push(summary);
    event(L, 'aggregate-import', { id: reportId, name, reporter, rows: parsed.length, volume: summary.volume });
    return summary;
  }

  function transportReport(L, day = dayStart(L.time)) {
    requireCondition(Number.isFinite(day) && dayStart(day) === day &&
      Number.isFinite(new Date(day + 86400000).valueOf()), 'Jour UTC de rapport invalide.');
    const aggregates = new Map();
    for (const probe of L.probes.filter(item => dayStart(item.time) === day)) {
      const type = probe.dane ? 'tlsa' : ['testing', 'enforce'].includes(probe.mode) ? 'sts' : 'no-policy-found';
      const k = probe.recipient + '/' + type;
      let group = aggregates.get(k);
      if (!group) {
        const cache = L.stsCache[probe.recipient];
        group = {
          policy: {
            'policy-type': type, 'policy-domain': probe.recipient,
            'policy-string': type === 'sts' && cache ? ['version: STSv1', 'mode: ' + cache.mode,
              'max_age: ' + cache.maxAge, ...cache.mx.map(name => 'mx: ' + name)] : [],
            'mx-host': []
          },
          summary: { 'total-successful-session-count': 0, 'total-failure-session-count': 0 }, 'failure-details': []
        };
        aggregates.set(k, group);
      }
      if (!group.policy['mx-host'].includes(probe.host)) group.policy['mx-host'].push(probe.host);
      if (probe.failure) {
        group.summary['total-failure-session-count']++;
        const row = group['failure-details'].find(item => item['result-type'] === probe.failure &&
          item['receiving-mx-hostname'] === probe.host);
        if (row) row['failed-session-count']++;
        else group['failure-details'].push({ 'result-type': probe.failure, 'receiving-mx-hostname': probe.host,
          'failed-session-count': 1 });
      } else {
        group.summary['total-successful-session-count']++;
      }
    }
    return {
      'organization-name': 'Aurora · Simulation de sondes',
      'date-range': { 'start-datetime': new Date(day).toISOString(), 'end-datetime': new Date(day + 86400000).toISOString() },
      'contact-info': 'tlsrpt@' + domain,
      'report-id': 'aurora-tls-sim-' + Math.floor(day / 86400000),
      policies: Array.from(aggregates.values())
    };
  }

  const api = {
    domain, relay, supplier, bulk, near, key, esc, fqdn, mailDomain, validName, own, clone, requireCondition,
    ip, cidr, inNetwork, reverseName, types, ruleFields, ruleActions, event, putRecord, removeRecord, updateTXT,
    lookup, mxTargets, txt, flush, setDnssec, parseTags, normalizeBody, normalizeHeader, spf, dkim, dmarc,
    aggregateTarget, saveRule, deleteRule, ruleMatch, inspect, getMessage, processMessage, setStatus, reportUser,
    sourceHost, transport, probe, saveSTS, observed, generateTraffic, dayStart, setSetting, setTrust, timeShift,
    diagnoseDNS, createChange, stageChange, validateChange, commitChange, revertChange,
    collectHeaders, fixtureHeaders, messageHeaders, providerAudit, saveFlow, bimiStatus,
    createCase, updateCase, captureEvidence, caseSearch, resolveCase, caseTimeline,
    exportAggregate, transportReport, collectAggregate, inventory,
    routeDelivery, attemptDelivery, deliveryQueue, changeQueueSchedule,
    createLab: init, snapshot: L => JSON.stringify(L),
    restore: (spec, data) => {
      try {
        const restored = typeof data === 'string' ? JSON.parse(data) : clone(data);
        if (restored.version === 1 && restored.mission === (spec.id || '') &&
          Array.isArray(restored.records) && Array.isArray(restored.messages)) return restored;
      } catch (_) { /* A fresh scenario is safer than an incomplete snapshot. */ }
      return init(spec);
    }
  };
  G.EM = api;
})(typeof window !== 'undefined' ? window : globalThis);
