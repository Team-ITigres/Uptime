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
    const quarantine = rule?.action === 'quarantine' || (L.settings.enforceDmarc && disposition === 'quarantine') ||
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
      tickets: [], ev: [], R: {}, ui: {}, seen: {}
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
      to: 'support@' + domain, ip: '198.51.100.70', subject: '[Liste] Compte rendu',
      arc: { status: 'pass', upstream: 'pass', sealer: 'transit.example' },
      signatures: [{ domain, selector: '2025', original: { fields: { From: ' operations@' + domain,
        Subject: ' Compte rendu', To: ' liste@transit.example' }, body: 'Compte rendu d’origine.' } }] });
    addMessage('M301', { from: 'facturation@' + near, envelope: 'retours@' + near,
      to: 'daf@' + domain, ip: '198.51.100.90', subject: 'Signalement BEC • dossier de formation',
      replyTo: 'dossier@' + near, campaign: 'rib-decembre', reputation: 56, similar: true,
      externalDisplay: true, status: 'delivered', signatures: [{ domain: near, selector: 'standard' }] });
    addMessage('M302', { from: 'facturation@' + near, envelope: 'retours@' + near,
      to: 'comptabilite@' + domain, ip: '198.51.100.90', subject: 'Second exemplaire du signalement BEC',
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

  const api = {
    domain, relay, supplier, bulk, near, key, esc, fqdn, mailDomain, validName, own, clone, requireCondition,
    ip, cidr, inNetwork, reverseName, types, ruleFields, ruleActions, event, putRecord, removeRecord, updateTXT,
    lookup, mxTargets, txt, flush, setDnssec, parseTags, normalizeBody, normalizeHeader, spf, dkim, dmarc,
    aggregateTarget, saveRule, deleteRule, ruleMatch, inspect, getMessage, processMessage, setStatus, reportUser,
    sourceHost, transport, probe, saveSTS, observed, generateTraffic, dayStart, setSetting, setTrust, timeShift,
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
