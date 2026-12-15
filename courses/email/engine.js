(function (G) {
  'use strict';
  const A = G.EM;

  function tokenize(line, S) {
    const tokens = [];
    let buffer = '';
    let quote = '';
    let started = false;
    const push = () => {
      if (started) tokens.push({ value: buffer });
      started = false;
      buffer = '';
    };
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (!quote && c === '#' && !started) break;
      if (c === '\\' && quote !== "'") {
        if (i === line.length - 1) throw Error('bash: trailing backslash');
        buffer += line[++i];
        started = true;
        continue;
      }
      if (c === quote) { quote = ''; continue; }
      if (!quote && (c === "'" || c === '"')) { quote = c; started = true; continue; }
      if (quote !== "'" && c === '$') {
        const match = /^(\?|[A-Za-z_][A-Za-z_0-9]*)/.exec(line.slice(i + 1));
        if (match) {
          buffer += match[1] === '?' ? S.code : S.env[match[1]] || '';
          i += match[1].length;
          started = true;
          continue;
        }
      }
      if (!quote && /\s/.test(c)) { push(); continue; }
      if (!quote) {
        const op = /^(?:2>&1|&&|\|\||>>|<<|[|;<>])/.exec(line.slice(i));
        if (op) {
          push();
          tokens.push({ op: op[0] });
          i += op[0].length - 1;
          continue;
        }
      }
      buffer += c;
      started = true;
    }
    if (quote) throw Error('bash: unexpected EOF while looking for matching ' + quote);
    push();
    return tokens;
  }

  const commands = Object.create(null);
  function register(name, usage, description, run) {
    commands[name] = { usage, description, run };
  }
  function answer(out = '', code = 0) { return { out, code }; }
  const fail = out => answer(out, 1);
  function filePath(S, value) {
    const path = value === '~' || value.startsWith('~/') ? S.env.HOME + value.slice(1) : value;
    const normalized = [];
    for (const piece of (path.startsWith('/') ? path : S.cwd + '/' + path).split('/')) {
      if (!piece || piece === '.') continue;
      if (piece === '..') normalized.pop();
      else normalized.push(piece);
    }
    return '/' + normalized.join('/');
  }
  function files(S) { return S.L.R[S.name].files; }
  function read(S, name) {
    const path = filePath(S, name);
    if (!A.own(files(S), path)) throw Error('cat: ' + name + ': No such file or directory');
    return files(S)[path];
  }
  function optionPairs(args, accepted) {
    const opts = Object.create(null);
    const rest = [];
    for (let i = 0; i < args.length; i++) {
      const item = args[i];
      if (item === '--') { rest.push(...args.slice(i + 1)); break; }
      if (!item.startsWith('-')) { rest.push(item); continue; }
      if (!A.own(accepted, item)) throw Error('unknown option: ' + item);
      opts[item] = accepted[item] ? args[++i] : true;
      if (opts[item] === undefined) throw Error('option requires an argument: ' + item);
    }
    return { opts, rest };
  }
  function fq(name) { return name === '.' ? name : name + '.'; }
  function rrValue(row) {
    if (row.type === 'TXT') return '"' + row.value.replace(/["\\]/g, '\\$&') + '"';
    if (row.type === 'MX') {
      const [pref, host] = row.value.split(' ');
      return pref + ' ' + fq(host);
    }
    return ['CNAME', 'PTR'].includes(row.type) ? fq(row.value) : row.value;
  }
  function query(S, name, type, server) {
    const auth = server === 'ns01.aurora.local' || server === '192.0.2.53';
    if (server && !auth && !['resolver.aurora.local', '192.0.2.54'].includes(server)) {
      throw Error('communications error to ' + server + '#53: timed out');
    }
    const result = A.lookup(S.L, name, type, auth);
    A.event(S.L, 'dns-query', { name: A.fqdn(name), type, auth, code: result.code, answers: result.rows.length });
    return { ...result, auth, address: auth ? '192.0.2.53' : '192.0.2.54' };
  }

  register('dig', 'dig [@serveur] [nom] [type] [+short|+noall +answer] [-x IP]', 'Interroger le DNS simulé', (S, args) => {
    let name = '';
    let server = '';
    let type = 'A';
    const flags = new Set();
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg.startsWith('@')) server = arg.slice(1);
      else if (arg === '-x') {
        name = A.reverseName(args[++i]);
        if (!name) return fail('dig: invalid IP address');
        type = 'PTR';
      } else if (arg.startsWith('+')) {
        if (!['+short', '+noall', '+answer', '+comments', '+nocomments', '+stats', '+nostats', '+dnssec', '+tcp', '+trace'].includes(arg))
          return fail('Invalid option: ' + arg);
        flags.add(arg);
      } else if ([...A.types, 'ANY'].includes(arg.toUpperCase())) type = arg.toUpperCase();
      else if (arg === 'IN') continue;
      else if (!name) name = arg;
      else return fail('Invalid option: ' + arg);
    }
    if (!name) return fail('dig: a query name is required in this lab');
    if (flags.has('+trace')) return fail('dig: iterative Internet queries are outside this laboratory');
    const result = query(S, name, type, server);
    const rows = [...result.chain, ...result.rows];
    if (flags.has('+short')) return answer(rows.map(rrValue).join('\n'));
    const output = [];
    if (!flags.has('+noall') && !flags.has('+nocomments') || flags.has('+comments')) {
      output.push(';; ->>HEADER<<- opcode: QUERY, status: ' + result.code + ', id: 4012');
      const secure = Object.keys(S.L.zones).some(z => (A.fqdn(name) === z || A.fqdn(name).endsWith('.' + z)) && S.L.zones[z].dnssec === 'secure');
      output.push(';; flags: qr ' + (result.auth ? 'aa' : 'rd ra') + (secure && !result.auth ? ' ad' : '') +
        '; QUERY: 1, ANSWER: ' + rows.length + ', AUTHORITY: 0, ADDITIONAL: 0');
      output.push('', ';; QUESTION SECTION:', ';' + fq(A.fqdn(name)) + '\tIN\t' + type);
    }
    if ((!flags.has('+noall') || flags.has('+answer')) && rows.length) {
      if (!flags.has('+noall')) output.push('', ';; ANSWER SECTION:');
      for (const row of rows) output.push(fq(row.name) + '\t' + (result.cached ? result.ttl : row.ttl) + '\tIN\t' + row.type + '\t' + rrValue(row));
    }
    if ((!flags.has('+noall') && !flags.has('+nostats')) || flags.has('+stats'))
      output.push('', ';; SERVER: ' + result.address + '#53(' + result.address + ')', ';; WHEN: ' + new Date(S.L.time).toUTCString());
    return answer(output.join('\n'));
  });

  register('nslookup', 'nslookup [-type=TXT|MX|A|AAAA|PTR|TLSA] nom [serveur]', 'Consulter le résolveur de l’atelier', (S, args) => {
    let type = 'A';
    if (/^-(?:type|querytype|q)=/i.test(args[0] || '')) type = args.shift().split('=')[1].toUpperCase();
    if (!args[0] || args.length > 2 || !A.types.includes(type)) return fail('Usage: nslookup [-type=TYPE] name [server]');
    let name = args[0];
    if (A.ip(name) && type === 'A') { type = 'PTR'; name = A.reverseName(name); }
    const result = query(S, name, type, args[1]);
    const head = 'Server:\t\t' + result.address + '\nAddress:\t' + result.address + '#53\n';
    if (result.code !== 'NOERROR' || !result.rows.length) return fail(head + '\n** server can\'t find ' + name + ': ' +
      (result.code === 'NOERROR' ? 'No answer' : result.code));
    return answer(head + '\n' + (result.auth ? '' : 'Non-authoritative answer:\n') +
      result.rows.map(row => row.name + '\t' + (row.type === 'MX' ? 'mail exchanger = ' : row.type.toLowerCase() + ' = ') + rrValue(row)).join('\n'));
  });

  function tlsResult(result, verbose) {
    if (!result.exists) return fail('connect:errno=111');
    if (!result.starttls) return fail("Didn't find STARTTLS in server response, trying anyway...\nno peer certificate available");
    const code = result.trusted ? 0 : 20;
    const summary = verbose ? [
      'Certificate chain', ' 0 s:CN=' + result.host, '   i:CN=Aurora Atelier CA',
      'Server certificate', 'subject=CN=' + result.host,
      'X509v3 Subject Alternative Name: ' + result.entry.names.map(name => 'DNS:' + name).join(', '),
      'NotAfter: ' + new Date(result.entry.expires).toUTCString()
    ] : [];
    return answer(['CONNECTED(00000003)', ...summary, 'Protocol  : TLSv1.3', 'Cipher    : TLS_AES_256_GCM_SHA384',
      'Verify return code: ' + code + ' (' + (code ? 'unable to get local issuer certificate or hostname mismatch' : 'ok') + ')',
      '250 SMTP'].join('\n'), code ? 1 : 0);
  }
  register('openssl', 'openssl s_client -starttls smtp -connect hôte:25 [-servername nom] [-verify_hostname nom] [-showcerts]', 'Vérifier STARTTLS et le certificat présenté', (S, args) => {
    if (args.shift() !== 's_client') return fail('openssl: only s_client is available in this lab');
    const { opts, rest } = optionPairs(args, { '-starttls': 1, '-connect': 1, '-servername': 1, '-verify_hostname': 1,
      '-showcerts': 0, '-brief': 0, '-verify_return_error': 0, '-crlf': 0, '-quiet': 0 });
    if (rest.length || opts['-starttls'] !== 'smtp' || !/^[-.a-z0-9]+:25$/i.test(opts['-connect'] || ''))
      return fail('s_client: expected -starttls smtp -connect host:25');
    const host = opts['-connect'].split(':')[0];
    const verify = opts['-verify_hostname'] || host;
    const zone = host.split('.').slice(1).join('.');
    const result = A.probe(S.L, zone, host, verify);
    const response = tlsResult(result, !!opts['-showcerts']);
    if (result.starttls && !opts['-verify_return_error']) response.code = 0;
    return response;
  });

  register('swaks', 'swaks --to utilisateur@domaine [--server hôte] [--tls|--tls-optional] [--quit-after EHLO|TLS|MAIL|RCPT]', 'Diagnostiquer une transaction SMTP locale jusqu’à l’enveloppe', (S, args) => {
    const { opts, rest } = optionPairs(args, { '--to': 1, '--server': 1, '--tls': 0, '--tls-optional': 0,
      '--quit-after': 1, '--ehlo': 1, '--port': 1 });
    const recipient = opts['--to'] || '';
    const quit = (opts['--quit-after'] || 'RCPT').toUpperCase();
    if (rest.length || !/^[^\s@]+@[^\s@]+$/.test(recipient) || !A.validName(A.mailDomain(recipient)))
      return fail('*** A recipient (--to) inside the laboratory is required');
    if (opts['--port'] && opts['--port'] !== '25') return fail('*** Only relay port 25 is available in the laboratory');
    if (!['EHLO', 'TLS', 'MAIL', 'RCPT'].includes(quit)) return fail('*** Invalid --quit-after stage');
    const domain = A.mailDomain(recipient);
    const routes = A.mxTargets(S.L, domain);
    const host = A.fqdn(opts['--server'] || routes.hosts[0]?.host);
    A.event(S.L, 'smtp-route', { domain, host, code: host ? 'NOERROR' : routes.code });
    if (!host || !A.sourceHost(S.L, host)) return fail('*** Error connecting to ' + (host || domain) + ':25');
    const entry = A.sourceHost(S.L, host);
    const ehlo = opts['--ehlo'] || 'adm-ql01.aurora.local';
    const lines = ['=== Trying ' + host + ':25...', '=== Connected to ' + host + '.', '<- 220 ' + host + ' ESMTP',
      ' -> EHLO ' + ehlo, '<- 250-' + host, '<- 250-SIZE 26214400', ...(entry.starttls ? ['<- 250-STARTTLS'] : []), '<- 250 PIPELINING'];
    if (quit !== 'EHLO' && (opts['--tls'] || opts['--tls-optional'] || quit === 'TLS')) {
      if (!entry.starttls && !opts['--tls-optional']) return fail(lines.concat('*** Host did not advertise STARTTLS').join('\n'));
      if (entry.starttls) {
        const tls = A.probe(S.L, domain, host);
        lines.push(' -> STARTTLS', '<- 220 2.0.0 Ready to start TLS', '=== TLS started with cipher TLS_AES_256_GCM_SHA384');
        if (tls.blocked) return fail(lines.concat('*** Policy failure: ' + tls.failure).join('\n'));
        if (quit !== 'TLS') lines.push(' ~> EHLO ' + ehlo, '<~ 250 ' + host);
      }
    }
    if (['MAIL', 'RCPT'].includes(quit)) lines.push(' -> MAIL FROM:<>', '<- 250 2.1.0 Sender OK');
    if (quit === 'RCPT') {
      if (!S.L.zones[domain]) return fail(lines.concat(' -> RCPT TO:<' + recipient + '>', '<** 550 5.7.1 Relaying denied').join('\n'));
      lines.push(' -> RCPT TO:<' + recipient + '>', '<- 250 2.1.5 Recipient OK');
    }
    lines.push(' -> QUIT', '<- 221 2.0.0 Bye', '=== Connection closed with remote host.');
    return answer(lines.join('\n'));
  });

  function messageText(m, info, relay) {
    const lines = [
      'Received: from ' + m.helo + ' ([' + m.ip + ']) by ' + relay + ' with ESMTP id ' + m.id,
      '\tfor <' + m.to + '>;',
      'Authentication-Results: ' + relay + ';',
      '\tspf=' + info.auth.spf.status + ' smtp.mailfrom=' + info.auth.spf.domain + ';',
      ...info.auth.dkim.map(k => '\tdkim=' + k.status + ' header.d=' + k.domain + ' header.s=' + k.selector + ';'),
      '\tdmarc=' + info.auth.dmarc.status + ' header.from=' + info.auth.dmarc.author,
      'Return-Path: <' + m.envelope + '>',
      'From: ' + m.from, 'To: ' + m.to, 'Subject: ' + m.subject,
      'Message-ID: <' + m.id + '@' + A.mailDomain(m.from) + '>'
    ];
    if (m.replyTo) lines.push('Reply-To: ' + m.replyTo);
    return lines.join('\r\n');
  }
  G.EM.messageText = messageText;

  register('mailq', 'mailq', 'Lister les messages en attente', S => {
    const current = S.L.messages.filter(m => ['queued', 'deferred'].includes(m.status));
    if (!current.length) return answer('Mail queue is empty');
    return answer('-Queue ID-  --Size-- ----Sender/Recipient-------\n' + current.map(m =>
      m.id.padEnd(12) + String(m.size).padEnd(10) + m.envelope + '\n                      ' + m.to).join('\n\n'));
  });
  register('postqueue', 'postqueue -p|-j', 'Lister la file en mode texte ou JSON', (S, args) => {
    if (args[0] === '-p') return commands.mailq.run(S);
    if (args[0] !== '-j') return fail('postqueue: usage: postqueue -p | -j');
    return answer(S.L.messages.filter(m => ['queued', 'deferred'].includes(m.status)).map(m => JSON.stringify({
      queue_id: m.id, queue_name: m.status === 'deferred' ? 'deferred' : 'active',
      sender: m.envelope, message_size: m.size, recipients: [{ address: m.to }]
    })).join('\n'));
  });
  register('postcat', 'postcat -q queue_id', 'Lire les en-têtes générés pour un message', (S, args) => {
    if (args.length !== 2 || args[0] !== '-q') return fail('postcat: usage: postcat -q queue_id');
    const m = A.getMessage(S.L, args[1]);
    const result = A.inspect(S.L, m.id);
    return answer('*** MESSAGE CONTENTS ' + m.id + ' ***\n' + messageText(m, result, A.relay) +
      '\n\n' + m.body + '\n*** MESSAGE FILE END ' + m.id + ' ***');
  });

  register('mailctl', 'mailctl inspect|process|report|quarantine|purge|release|rules|probe|clock …', 'Administrer la passerelle simulée', (S, args) => {
    const [mode, id, ...rest] = args;
    const L = S.L;
    switch (mode) {
      case 'inspect': return commands.postcat.run(S, ['-q', id]);
      case 'process': {
        const result = A.processMessage(L, id);
        return answer(id + ' ' + result.filter.action + ' score=' + result.filter.score);
      }
      case 'report': A.reportUser(L, id, rest[0]); return answer('Signalement ouvert pour ' + id);
      case 'quarantine':
      case 'purge':
      case 'release': {
        const target = { quarantine: 'quarantined', purge: 'purged', release: 'delivered' }[mode];
        A.setStatus(L, id, target, rest.join(' '));
        return answer(id + ' ' + target);
      }
      case 'rules': return answer(L.rules.map(r => [r.id, r.priority, r.field, r.value, r.action, r.enabled ? 'enabled' : 'disabled'].join('\t')).join('\n'));
      case 'probe': return answer(JSON.stringify(A.probe(L, id, rest[0]), null, 2));
      case 'clock': if (id) A.timeShift(L, Number(id)); return answer(new Date(L.time).toISOString());
      default: return fail('Usage: ' + commands.mailctl.usage);
    }
  });

  register('dnsctl', 'dnsctl add NOM TYPE TTL VALEUR | delete ID | list [ZONE] | flush | dnssec ZONE ÉTAT', 'Administrer les zones et le cache simulés', (S, args) => {
    const [mode, name, type, ttl, ...value] = args;
    const L = S.L;
    if (mode === 'add') {
      const row = A.putRecord(L, name, type, value.join(' '), ttl);
      return answer(row.id + ' ' + row.name + ' ' + row.type + ' ' + row.value);
    }
    if (mode === 'delete') { A.removeRecord(L, name); return answer('Deleted ' + name); }
    if (mode === 'flush') { A.flush(L); return answer('DNS resolver cache flushed'); }
    if (mode === 'dnssec') { A.setDnssec(L, name, type); return answer(name + ' ' + type); }
    if (mode === 'list') return answer(L.records.filter(row => !name || row.zone === name).map(row =>
      [row.id, fq(row.name), row.ttl, 'IN', row.type, rrValue(row)].join('\t')).join('\n'));
    return fail('Usage: ' + commands.dnsctl.usage);
  });

  register('spfcheck', 'spfcheck DOMAINE IP', 'Expliquer l’évaluation SPF dans le laboratoire', (S, args) => {
    if (args.length !== 2) return fail('Usage: ' + commands.spfcheck.usage);
    const result = A.spf(S.L, args[0], args[1]);
    A.event(S.L, 'spf-check', { domain: result.domain, ip: args[1], status: result.status, lookups: result.lookups });
    return answer([result.status + ' smtp.mailfrom=' + result.domain + ' lookups=' + result.lookups + ' void=' + result.voids,
      result.detail, ...result.trace.map(step => step.mechanism + ' ' + step.name + (step.match ? ' matched' : ' lookup=' + step.count))]
      .filter(Boolean).join('\n'));
  });
  register('dmarcctl', 'dmarcctl generate | show DOMAINE', 'Générer ou consulter les agrégats DMARC simulés', (S, args) => {
    if (args[0] === 'generate') return answer(A.generateTraffic(S.L) + ' sources agrégées');
    if (args[0] !== 'show' || !args[1]) return fail('Usage: ' + commands.dmarcctl.usage);
    return answer(A.observed(S.L, A.fqdn(args[1])).map(row =>
      [row.reporter, row.ip, row.from, row.count, row.spf, row.dkim, row.disposition].join('\t')).join('\n'));
  });

  register('echo', 'echo [-n] [texte]', 'Afficher du texte', (S, args) => answer((args[0] === '-n' ? args.slice(1) : args).join(' ')));
  register('true', 'true', 'Retourner le code 0', () => answer());
  register('false', 'false', 'Retourner le code 1', () => fail(''));
  register('pwd', 'pwd', 'Afficher le dossier courant', S => answer(S.cwd));
  register('whoami', 'whoami', 'Afficher l’utilisateur de la session', S => answer(S.env.USER));
  register('hostname', 'hostname', 'Afficher le nom de la station', S => answer(S.name));
  register('date', 'date', 'Afficher l’heure du laboratoire', S => answer(new Date(S.L.time).toUTCString()));
  register('clear', 'clear', 'Effacer l’écran', () => ({ ...answer(), clear: true }));
  register('cd', 'cd [dossier]', 'Changer de dossier simulé', (S, args) => {
    const path = filePath(S, args[0] || S.env.HOME);
    if (!['/', '/home', S.env.HOME, '/tmp', '/var', '/var/log'].includes(path)) return fail('bash: cd: ' + path + ': No such file or directory');
    S.cwd = path;
    return answer();
  });
  register('cat', 'cat [fichier …]', 'Lire un fichier ou l’entrée standard', (S, args, stdin) =>
    answer(args.length ? args.map(arg => arg === '-' ? stdin : read(S, arg)).join('\n') : stdin));
  register('ls', 'ls [dossier]', 'Lister les fichiers et dossiers simulés', (S, args) => {
    const path = filePath(S, args[0] || S.cwd);
    const root = path === '/' ? path : path + '/';
    const children = [...Object.keys(files(S)), '/tmp', '/var/log', S.env.HOME]
      .filter(p => p.startsWith(root)).map(p => p.slice(root.length).split('/')[0]);
    return children.length ? answer([...new Set(children)].sort().join('  ')) : answer();
  });
  register('grep', 'grep [-i] [-v] [-F] [-n] motif [fichier]', 'Filtrer les lignes d’une sortie', (S, args, stdin) => {
    const flags = new Set();
    while (/^-[ivFn]+$/.test(args[0] || '')) for (const f of args.shift().slice(1)) flags.add(f);
    if (args[0] === '--') args.shift();
    const [pattern, name] = args;
    if (pattern === undefined) return fail('Usage: ' + commands.grep.usage);
    const safe = flags.has('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern;
    if (safe.length > 200) return fail('grep: pattern too long');
    const expression = new RegExp(safe, flags.has('i') ? 'i' : '');
    const lines = (name ? read(S, name) : stdin).split(/\r?\n/).flatMap((line, i) =>
      expression.test(line) !== flags.has('v') ? [(flags.has('n') ? i + 1 + ':' : '') + line] : []);
    return answer(lines.join('\n'), lines.length ? 0 : 1);
  });
  for (const name of ['head', 'tail']) register(name, name + ' [-n N] [fichier]', 'Limiter l’affichage aux lignes demandées', (S, args, stdin) => {
    let n = 10;
    if (args[0] === '-n') { args.shift(); n = Number(args.shift()); }
    if (!Number.isInteger(n) || n < 0) return fail(name + ': invalid number of lines');
    const lines = (args.length ? read(S, args[0]) : stdin).split(/\r?\n/);
    return answer((name === 'head' ? lines.slice(0, n) : n ? lines.slice(-n) : []).join('\n'));
  });
  register('sort', 'sort [-r] [-u] [fichier]', 'Trier les lignes', (S, args, stdin) => {
    const { opts, rest } = optionPairs(args, { '-r': 0, '-u': 0 });
    let lines = (rest.length ? read(S, rest[0]) : stdin).split(/\r?\n/).sort();
    if (opts['-r']) lines.reverse();
    if (opts['-u']) lines = [...new Set(lines)];
    return answer(lines.join('\n'));
  });
  register('wc', 'wc [-l|-w|-c] [fichier]', 'Compter lignes, mots ou octets', (S, args, stdin) => {
    const { opts, rest } = optionPairs(args, { '-l': 0, '-w': 0, '-c': 0 });
    const input = rest.length ? read(S, rest[0]) : stdin;
    const totals = [(input.match(/\n/g) || []).length, input.trim() ? input.trim().split(/\s+/).length : 0,
      encodeURIComponent(input).replace(/%[0-9A-F]{2}/g, 'x').length];
    return answer(totals.filter((n, i) => !Object.keys(opts).length || opts[['-l', '-w', '-c'][i]]).join(' '));
  });
  register('history', 'history', 'Afficher l’historique de la session', S =>
    answer(S.history.map((line, i) => String(i + 1).padStart(4) + '  ' + line).join('\n')));
  register('help', 'help [commande]', 'Afficher la documentation locale', (S, args) =>
    answer(args[0] && commands[args[0]] ? commands[args[0]].usage + '\n' + commands[args[0]].description :
      Object.keys(commands).sort().map(key => key.padEnd(13) + commands[key].description).join('\n')));

  function parse(tokens) {
    const stages = [];
    let command = { argv: [], redirections: [] };
    let join = ';';
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token.op) { command.argv.push(token.value); continue; }
      if (['>', '>>', '<', '<<'].includes(token.op)) {
        const target = tokens[++i];
        if (!target || target.op) throw Error('bash: syntax error near unexpected token ' + (target?.op || 'newline'));
        command.redirections.push({ op: token.op, target: target.value });
      } else if (token.op === '2>&1') {
        command.redirections.push({ op: token.op });
      } else {
        if (!command.argv.length) throw Error('bash: syntax error near unexpected token ' + token.op);
        stages.push({ ...command, join });
        command = { argv: [], redirections: [] };
        join = token.op;
      }
    }
    if (command.argv.length) stages.push({ ...command, join });
    else if (join !== ';' || command.redirections.length) throw Error('bash: syntax error near unexpected token newline');
    return stages;
  }

  function run(S, stages) {
    let previous = '';
    let clear = false;
    let skipPipeline = false;
    const output = [];
    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      const piped = stages[i + 1]?.join === '|';
      if (stage.join !== '|') {
        skipPipeline = (stage.join === '&&' && S.code !== 0) || (stage.join === '||' && S.code === 0);
      }
      if (skipPipeline) continue;
      const [name, ...args] = stage.argv;
      let stdin = stage.join === '|' ? previous : '';
      let result;
      let destination;
      let merged = false;
      try {
        for (const redir of stage.redirections) {
          if (redir.op === '<') stdin = read(S, redir.target);
          else if (redir.op === '<<') stdin = redir.content.join('\n') + '\n';
          else if (redir.op === '2>&1') merged = true;
          else destination = redir;
        }
        const assignment = /^([A-Za-z_][A-Za-z_0-9]*)=(.*)$/.exec(name);
        if (assignment && !args.length) {
          S.env[assignment[1]] = assignment[2];
          result = answer();
        } else {
          result = A.own(commands, name) ? commands[name].run(S, args, stdin) :
            answer('bash: ' + name + ': command not found', 127);
        }
      } catch (error) {
        result = fail(error.message || String(error));
      }
      S.code = result.code;
      clear ||= !!result.clear;
      const errorStream = !merged && (result.code === 127 || result.code && /^(?:bash:|cat:|grep:|unknown option:)/.test(result.out));
      previous = errorStream ? '' : result.out ? result.out + '\n' : '';
      if (destination) {
        const path = filePath(S, destination.target);
        files(S)[path] = (destination.op === '>>' ? files(S)[path] || '' : '') + previous;
      }
      if ((errorStream || !piped && !destination) && result.out) output.push(result.out);
    }
    return { out: output.join('\n'), clear };
  }

  function session(L, name) {
    if (!A.own(L.R, name)) L.R[name] = { out: [], files: {} };
    return { L, name, env: Object.assign(Object.create(null), { USER: 'quentin', HOME: '/home/quentin', DOMAIN: A.domain }),
      cwd: '/home/quentin', code: 0, history: [], pending: null };
  }
  function exec(S, line) {
    line = String(line);
    if (S.pending) {
      const pending = S.pending;
      const current = pending.docs[pending.index];
      if (line === current.target) {
        if (++pending.index === pending.docs.length) { S.pending = null; return run(S, pending.stages); }
      } else current.content.push(line);
      return { ask: '> ' };
    }
    if (!line.trim()) return {};
    S.history.push(line);
    try {
      const stages = parse(tokenize(line, S));
      const docs = stages.flatMap(stage => stage.redirections.filter(redir => redir.op === '<<'));
      if (docs.length) {
        docs.forEach(doc => { doc.content = []; });
        S.pending = { stages, docs, index: 0 };
        return { ask: '> ' };
      }
      return run(S, stages);
    } catch (error) {
      S.code = 2;
      return { out: error.message };
    }
  }

  const options = {
    dig: ['+short', '+noall', '+answer', '+dnssec', '+tcp', '@ns01.aurora.local', '@resolver.aurora.local', ...A.types],
    nslookup: A.types.map(type => '-type=' + type),
    openssl: ['s_client', '-starttls', '-connect', '-servername', '-verify_hostname', '-showcerts', '-brief', '-verify_return_error'],
    swaks: ['--to', '--server', '--tls', '--tls-optional', '--quit-after', '--ehlo', '--port'],
    mailctl: ['inspect', 'process', 'report', 'quarantine', 'purge', 'release', 'rules', 'probe', 'clock'],
    dnsctl: ['add', 'delete', 'list', 'flush', 'dnssec'],
    dmarcctl: ['generate', 'show'],
    postcat: ['-q'],
    postqueue: ['-p', '-j']
  };
  function complete(S, line) {
    const prefix = /[^\s]*$/.exec(line)[0];
    const start = line.slice(0, -prefix.length || (prefix.length ? 0 : line.length));
    const split = line.trimStart().split(/\s+/);
    const [command] = split;
    const domainNames = [...new Set(S.L.records.map(r => r.name))];
    const ids = S.L.messages.map(m => m.id);
    const candidates = start.trim() ?
      [...(options[command] || []),
        ...(['dig', 'nslookup', 'spfcheck', 'dmarcctl', 'dnsctl'].includes(command) ? domainNames : []),
        ...(['postcat', 'mailctl'].includes(command) ? ids : []),
        ...(['cat', 'grep', 'head', 'tail', 'ls'].includes(command) ? Object.keys(files(S)) : [])] : Object.keys(commands);
    const hits = [...new Set(candidates.filter(value => value.startsWith(prefix)))].sort();
    if (hits.length === 1) return start + hits[0] + ' ';
    if (!hits.length) return null;
    let common = hits[0];
    while (!hits.every(value => value.startsWith(common))) common = common.slice(0, -1);
    return common.length > prefix.length ? start + common : null;
  }

  G.ENGINE = {
    api: A, createLab: A.createLab, snapshot: A.snapshot, restore: A.restore, session, exec, complete,
    prompt: S => S.env.USER + '@' + S.name + ':' + S.cwd.replace(S.env.HOME, '~') + '$ ',
    help: (S, line) => commands.help.run(S, [line.trim().split(/\s+/)[0]]).out,
    noHelpKey: true,
    classify: line => /(?:^\*\*\* Error|error|NXDOMAIN|rejected|^<\*\*)/i.test(line) ? 'err' :
      /(?:status: NOERROR|Verify return code: 0|^<[-~] 250|\bpass\b)/.test(line) ? 'okk' :
        /^;;|^===/.test(line) ? 'sys' : null,
    tabInfo: L => ({ ok: true, label: L.messages.filter(m => m.status === 'queued').length + ' en file' }),
    consoles: L => A.consoles ? A.consoles(L) : []
  };
})(typeof window !== 'undefined' ? window : globalThis);
