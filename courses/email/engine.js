(function (G) {
  'use strict';
  const A = G.EM;

  function tokenize(line, S) {
    const powershell = /^(?:Set|Get|New|Start|Release|Connect)-[A-Z]/.test(line.trimStart());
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
          buffer += powershell && /^(true|false)$/i.test(match[1]) ? '$' + match[1].toLowerCase() :
            match[1] === '?' ? S.code : S.env[match[1]] || '';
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
  function read(S, name, command = 'cat') {
    const path = filePath(S, name);
    if (A.own(files(S), path)) return files(S)[path];
    if (path === '/dev/null') return '';
    if (path === '/var/log/mail.log') return mailLog(S.L);
    if (path === '/etc/postfix/main.cf') return commands.postconf.run(S, ['-n']).out + '\n';
    const message = fixtureMessage(S.L, path);
    if (message) return emlText(S.L, message, true);
    throw Error(command + ': ' + name + ': ' + (directories(S).has(path) ? 'Is a directory' : 'No such file or directory'));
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
  const dnsTypes = [...A.types, 'NS', 'SOA', 'ANY'];
  const dnsServers = { 'ns01.aurora.local': '192.0.2.53', 'resolver.aurora.local': '192.0.2.54' };
  const authoritativeServer = 'ns01.aurora.local';
  function zoneFor(L, name) {
    return Object.keys(L.zones).filter(zone => name === zone || name.endsWith('.' + zone))
      .sort((a, b) => b.length - a.length)[0];
  }
  function zoneRecords(L, zone) {
    if (!zone) return [];
    const revision = L.ev.filter(e => (['dns-write', 'dns-delete'].includes(e.kind) &&
      zoneFor(L, e.name || '') === zone) || (['change-commit', 'change-revert'].includes(e.kind) && e.zone === zone)).length;
    const serial = 2026121401 + revision;
    return [
      { name: zone, type: 'NS', ttl: 3600, value: fq(authoritativeServer) },
      { name: zone, type: 'SOA', ttl: 3600, value: fq(authoritativeServer) + ' hostmaster.' + fq(zone) +
        ' ' + serial + ' 3600 600 604800 60' }
    ];
  }
  function query(S, name, type, server, checkingDisabled = false, recursive = true) {
    const L = S.L;
    name = A.fqdn(name);
    server = A.fqdn(server);
    const address = dnsServers[server] || server || dnsServers['resolver.aurora.local'];
    if (!Object.values(dnsServers).includes(address))
      throw Error(';; communications error to ' + address + '#53: timed out\n;; no servers could be reached');
    const auth = address === dnsServers[authoritativeServer];
    const zone = zoneFor(L, name);
    const security = L.zones[zone]?.dnssec;
    const cacheEntry = L.cache[name + '/' + type];
    let result = !auth && !recursive && !(cacheEntry?.until > L.time) ?
      { code: 'REFUSED', rows: [], chain: [] } : A.lookup(L, name, type, auth);
    if (result.code === 'SERVFAIL') result = { ...result, chain: [] };
    const covered = [zone, ...result.chain.map(row => zoneFor(L, row.value))];
    if (!auth && !checkingDisabled && covered.some(apex => L.zones[apex]?.dnssec === 'bogus')) {
      result = { code: 'SERVFAIL', rows: [], chain: [] };
    } else if (result.code === 'NOERROR') {
      const apex = result.chain.at(-1)?.value || name;
      if (A.own(L.zones, apex)) {
        const infrastructure = zoneRecords(L, apex).filter(row => type === 'ANY' || type === row.type);
        result = { ...result, rows: [...result.rows, ...infrastructure] };
      }
    }
    const negative = result.code === 'NXDOMAIN' || result.code === 'NOERROR' && !result.rows.length;
    const authority = negative && zone ? zoneRecords(L, zone).filter(row => row.type === 'SOA')
      .map(row => ({ ...row, ttl: Math.min(60, result.ttl ?? 60) })) : [];
    A.event(L, 'dns-query', { name, type, auth, code: result.code, answers: result.rows.length });
    return { ...result, auth, address, zone, authority, security,
      validated: !auth && !checkingDisabled && ['NOERROR', 'NXDOMAIN'].includes(result.code) &&
        covered.every(apex => L.zones[apex]?.dnssec === 'secure') };
  }
  const digFlags = ['short', 'all', 'answer', 'authority', 'question', 'comments', 'stats',
    'dnssec', 'tcp', 'trace', 'recurse', 'cdflag', 'edns'];
  function parseDig(args) {
    const flags = new Map();
    let name = '', server = '', type = 'A';
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg.startsWith('@') && arg.length > 1) server = arg.slice(1);
      else if (arg === '-x') {
        name = A.reverseName(args[++i]);
        if (!name) throw Error('dig: invalid IP address');
        type = 'PTR';
      } else if (arg === '-t' || arg === '-q') {
        const value = args[++i];
        if (!value) throw Error('dig: option requires an argument -- ' + arg.slice(1));
        if (arg === '-q') name = value;
        else type = value.toUpperCase();
      } else if (arg.startsWith('+')) {
        const opt = arg.slice(1).toLowerCase();
        const flag = opt.startsWith('no') ? opt.slice(2) : opt;
        if (!digFlags.includes(flag)) throw Error('Invalid option: ' + arg);
        if (flag === 'all') for (const section of ['answer', 'authority', 'question', 'comments', 'stats']) flags.set(section, flag === opt);
        else flags.set(flag, flag === opt);
      } else if (dnsTypes.includes(arg.toUpperCase())) type = arg.toUpperCase();
      else if (arg.toUpperCase() === 'IN') continue;
      else if (!name && !arg.startsWith('-')) name = arg;
      else throw Error('Invalid option: ' + arg);
    }
    if (!name) throw Error('dig: a query name is required in this lab');
    if (!dnsTypes.includes(type)) throw Error('dig: invalid type: ' + type);
    return { name, server, type, flags };
  }
  function rrLine(row, ttl = row.ttl) {
    return [fq(row.name), ttl, 'IN', row.type, rrValue(row)].join('\t');
  }
  function digTrace(S, name, type, server) {
    if (server) query(S, name, 'NS', server);
    const result = query(S, name, type, authoritativeServer);
    const root = ['.\t518400\tIN\tNS\ta.root-servers.net.', ';; Received referral from 192.0.2.54#53'];
    if (!result.zone) return answer([...root, '', ';; No delegation for ' + fq(A.fqdn(name)) +
      ' in the laboratory DNS tree'].join('\n'));
    const suffix = result.zone.split('.').at(-1);
    return answer([...root, '', fq(suffix) + '\t172800\tIN\tNS\tns.' + fq(suffix),
      ';; Received referral from 198.41.0.4#53(a.root-servers.net)', '',
      rrLine(zoneRecords(S.L, result.zone)[0]), ';; Received delegation for ' + fq(result.zone), '',
      ...[...result.chain, ...result.rows, ...result.authority].map(row => rrLine(row)),
      ';; Received authoritative response (' + result.code + ') from ' + result.address + '#53(' + authoritativeServer + ')'].join('\n'));
  }
  register('dig', 'dig [@server] name [type] [+short|+trace|+dnssec|+noall +answer] [-x IP]',
    'Interroger le DNS récursif ou suivre une délégation', (S, args) => {
      const { name, server, type, flags } = parseDig(args);
      if (flags.get('trace')) return digTrace(S, name, type, server);
      const result = query(S, name, type, server, flags.get('cdflag'), flags.get('recurse') !== false);
      const edns = flags.get('edns') !== false;
      const rows = [...result.chain, ...result.rows];
      if (flags.get('short')) return answer(rows.map(rrValue).join('\n'));
      const output = [];
      if (flags.get('comments') !== false) {
        const header = ['qr', ...(result.auth ? ['aa'] : []), ...(flags.get('recurse') !== false ? ['rd'] : []),
          ...(!result.auth ? ['ra'] : []), ...(result.validated ? ['ad'] : []), ...(flags.get('cdflag') ? ['cd'] : [])];
        output.push(';; ->>HEADER<<- opcode: QUERY, status: ' + result.code + ', id: 4012',
          ';; flags: ' + header.join(' ') + '; QUERY: 1, ANSWER: ' + rows.length + ', AUTHORITY: ' +
          result.authority.length + ', ADDITIONAL: ' + Number(edns));
        if (edns) output.push('', ';; OPT PSEUDOSECTION:', '; EDNS: version: 0, flags:' +
          (flags.get('dnssec') ? ' do' : '') + '; udp: 1232',
          ...(result.code === 'SERVFAIL' && result.security === 'bogus' ? ['; EDE: 6 (DNSSEC Bogus)'] : []));
      }
      if (flags.get('question') !== false) output.push('', ';; QUESTION SECTION:', ';' + fq(A.fqdn(name)) + '\tIN\t' + type);
      for (const [section, records] of [['answer', rows], ['authority', result.authority]]) {
        if (flags.get(section) === false || !records.length) continue;
        if (flags.get('comments') !== false) output.push('', ';; ' + section.toUpperCase() + ' SECTION:');
        for (const row of records) output.push(rrLine(row, section === 'answer' && result.cached ?
          Math.min(row.ttl, result.ttl) : row.ttl));
      }
      if (flags.get('stats') !== false)
        output.push('', ';; Query time: ' + (result.cached ? 0 : 1) + ' msec',
          ';; SERVER: ' + result.address + '#53(' + result.address + ') (' + (flags.get('tcp') ? 'TCP' : 'UDP') + ')',
          ';; WHEN: ' + new Date(S.L.time).toUTCString());
      return answer(output.join('\n'));
    });

  function hostRow(row) {
    const label = { A: 'has address', AAAA: 'has IPv6 address', CNAME: 'is an alias for',
      MX: 'mail is handled by', TXT: 'descriptive text', PTR: 'domain name pointer',
      TLSA: 'has TLSA record', NS: 'name server', SOA: 'has SOA record' }[row.type];
    return row.name + ' ' + label + ' ' + rrValue(row);
  }
  register('host', 'host [-a|-v] [-t type] name [server]', 'Résoudre un nom, une adresse ou un type explicite', (S, args) => {
    const { opts, rest } = optionPairs(args, { '-a': 0, '-v': 0, '-t': 1, '-T': 0 });
    const [target, server] = rest;
    if (!target || rest.length > 2) return fail('Usage: ' + commands.host.usage);
    const reverse = A.reverseName(target);
    const type = (opts['-t'] || (opts['-a'] ? 'ANY' : reverse ? 'PTR' : '')).toUpperCase();
    if (type && !dnsTypes.includes(type)) return fail('host: invalid type: ' + type);
    const lines = [];
    for (const rrtype of type ? [type] : ['A', 'AAAA', 'MX']) {
      const result = query(S, reverse || target, rrtype, server);
      if (result.code !== 'NOERROR') {
        const rc = { FORMERR: 1, SERVFAIL: 2, NXDOMAIN: 3 }[result.code] || 5;
        return fail('Host ' + target + ' not found: ' + rc + '(' + result.code + ')');
      }
      if (opts['-a'] || opts['-v']) lines.push(';; ->>HEADER<<- opcode: QUERY, status: ' + result.code,
        ';; QUESTION SECTION:', ';' + fq(reverse || target) + '\tIN\t' + rrtype,
        ...[...result.chain, ...result.rows].map(row => rrLine(row)), '');
      else {
        for (const row of [...result.chain, ...result.rows]) {
          const line = hostRow(row);
          if (!lines.includes(line)) lines.push(line);
        }
      }
    }
    return answer(lines.length ? lines.join('\n') : target + ' has no ' + (type || 'address') + ' record');
  });

  register('nslookup', 'nslookup [-type=TYPE] name [server]', 'Consulter le résolveur de l’atelier', (S, args) => {
    let type = 'A';
    if (/^-(?:type|querytype|q)=/i.test(args[0] || '')) type = args.shift().split('=')[1].toUpperCase();
    if (!args[0] || args.length > 2 || !dnsTypes.includes(type)) return fail('Usage: ' + commands.nslookup.usage);
    let name = args[0];
    if (A.ip(name) && type === 'A') { type = 'PTR'; name = A.reverseName(name); }
    const result = query(S, name, type, args[1]);
    const head = 'Server:\t\t' + result.address + '\nAddress:\t' + result.address + '#53\n';
    if (result.code !== 'NOERROR' || !result.rows.length) return fail(head + '\n** server can\'t find ' + name + ': ' +
      (result.code === 'NOERROR' ? 'No answer' : result.code));
    const format = row => ({
      A: () => 'Name:\t' + row.name + '\nAddress: ' + row.value,
      AAAA: () => 'Name:\t' + row.name + '\nAddress: ' + row.value,
      SOA: () => {
        const [origin, email, serial, refresh, retry, expire, minimum] = row.value.split(' ');
        return row.name + '\n\torigin = ' + origin + '\n\tmail addr = ' + email + '\n\tserial = ' + serial +
          '\n\trefresh = ' + refresh + '\n\tretry = ' + retry + '\n\texpire = ' + expire + '\n\tminimum = ' + minimum;
      }
    }[row.type] || (() => row.name + '\t' + ({ MX: 'mail exchanger', TXT: 'text', NS: 'nameserver',
      PTR: 'name', CNAME: 'canonical name' }[row.type] || row.type) + ' = ' + rrValue(row)))();
    return answer(head + '\n' + (result.auth ? '' : 'Non-authoritative answer:\n') +
      [...result.chain, ...result.rows].map(format).join('\n'));
  });

  function tlsResult(result, opts, hostname, protocol) {
    if (!result.exists) return fail('BIO_connect:Connection refused\nconnect:errno=61');
    if (!result.starttls) return fail("Didn't find STARTTLS in server response, trying anyway...\nno peer certificate available");
    const entry = result.entry;
    const failure = !entry.trusted ? [20, 'unable to get local issuer certificate'] :
      entry.expires <= result.time ? [10, 'certificate has expired'] :
      hostname && !entry.names.includes(A.fqdn(hostname)) ? [62, 'hostname mismatch'] : [0, 'ok'];
    const [code, reason] = failure;
    const cipher = protocol === 'TLSv1.2' ? 'ECDHE-RSA-AES256-GCM-SHA384' : 'TLS_AES_256_GCM_SHA384';
    const certName = entry.names[0] || result.host;
    const depth = ['depth=0 CN = ' + certName, ...(code ? ['verify error:num=' + code + ':' + reason] : []),
      'verify return:' + (opts['-verify_return_error'] && code ? 0 : 1)];
    if (opts['-verify_return_error'] && code) return fail(depth.concat('certificate verify failed').join('\n'));
    if (opts['-quiet']) return answer(depth.concat('250 DSN').join('\n'));
    if (opts['-brief']) return answer(['CONNECTION ESTABLISHED', 'Protocol version: ' + protocol, 'Ciphersuite: ' + cipher,
      'Peer certificate: CN = ' + certName, code ? 'Verification error: ' + reason : 'Verification: OK'].join('\n'));
    const chain = ['Certificate chain', ' 0 s:CN = ' + certName, '   i:CN = Aurora Atelier CA',
      ...(opts['-showcerts'] ? [certificateFixture(result.host), 'X509v3 Subject Alternative Name: ' +
        entry.names.map(name => 'DNS:' + name).join(', '), 'NotAfter: ' + new Date(entry.expires).toUTCString(),
        'SPKI SHA256: ' + entry.spki] : []),
      '---', 'subject=CN = ' + certName, 'issuer=CN = Aurora Atelier CA', '---'];
    return answer(['CONNECTED(00000003)', ...depth, '---', ...chain, 'New, ' + protocol + ', Cipher is ' + cipher,
      'Protocol  : ' + protocol, 'Cipher    : ' + cipher,
      'Verify return code: ' + code + ' (' + reason + ')', '---', '250 DSN'].join('\n'));
  }
  function certificateFixture(host) {
    return '-----BEGIN SIMULATED CERTIFICATE-----\n' + host + '\n-----END SIMULATED CERTIFICATE-----';
  }
  function publicKeyFixture(host) {
    return '-----BEGIN SIMULATED PUBLIC KEY-----\n' + host + '\n-----END SIMULATED PUBLIC KEY-----';
  }
  function opensslArtifact(L, mode, args, stdin) {
    if (mode === 'x509') {
      const match = /-----BEGIN SIMULATED CERTIFICATE-----\n([^\n]+)\n-----END SIMULATED CERTIFICATE-----/.exec(stdin);
      if (args.join(' ') !== '-pubkey -noout') return fail('Usage: openssl x509 -pubkey -noout');
      return match && A.sourceHost(L, match[1]) ? answer(publicKeyFixture(match[1])) : fail('Could not read certificate from <stdin>');
    }
    if (mode === 'pkey') {
      const match = /^-----BEGIN SIMULATED PUBLIC KEY-----\n([^\n]+)\n-----END SIMULATED PUBLIC KEY-----/.exec(stdin);
      if (args.join(' ') !== '-pubin -outform DER') return fail('Usage: openssl pkey -pubin -outform DER');
      return match && A.sourceHost(L, match[1]) ? answer('SIMULATED DER SPKI ' + match[1]) : fail('Could not read public key from <stdin>');
    }
    if (mode === 'dgst' && args.join(' ') === '-sha256') {
      const host = /^SIMULATED DER SPKI ([^\s]+)\s*$/.exec(stdin)?.[1];
      const digest = host && A.sourceHost(L, host)?.spki;
      return digest ? answer('SHA2-256(stdin)= ' + digest) : fail('openssl dgst: no simulated DER public key on stdin');
    }
    return fail('openssl: invalid command: ' + mode);
  }
  register('openssl', 'openssl s_client -starttls smtp -connect host:25 [-servername name] [-verify_hostname name] [-showcerts] [-brief] [-tls1_2|-tls1_3]',
    'Vérifier STARTTLS et dériver un condensat SPKI avec x509 | pkey | dgst', (S, args, stdin) => {
      const mode = args.shift();
      if (mode !== 's_client') return opensslArtifact(S.L, mode, args, stdin);
      const { opts, rest } = optionPairs(args, { '-starttls': 1, '-connect': 1, '-servername': 1, '-verify_hostname': 1,
        '-showcerts': 0, '-brief': 0, '-verify_return_error': 0, '-crlf': 0, '-quiet': 0, '-tls1_2': 0, '-tls1_3': 0 });
      const endpoint = /^([-.a-z0-9]+):(25|587)$/i.exec(opts['-connect'] || '');
      if (rest.length || opts['-starttls'] !== 'smtp' || !endpoint)
        return fail('s_client: expected -starttls smtp -connect host:25');
      if (opts['-tls1_2'] && opts['-tls1_3']) return fail('Cannot supply multiple protocol flags');
      const host = smtpEndpoint(S.L, endpoint[1]);
      if (!host || endpoint[2] === '587' && host !== A.relay) return tlsResult({ exists: false }, opts);
      const verify = opts['-verify_hostname'] || '';
      const zone = zoneFor(S.L, host) || host.split('.').slice(1).join('.');
      const result = A.transport(S.L, zone, host, verify || host);
      const starttls = result.starttls && (host !== A.relay || postValue(S.L, 'smtpd_tls_security_level') !== 'none');
      if (opts['-servername']) A.event(S.L, 'tls-sni', { host, name: opts['-servername'] });
      return tlsResult({ ...result, starttls, time: S.L.time }, opts, verify, opts['-tls1_2'] ? 'TLSv1.2' : 'TLSv1.3');
    });

  function smtpReply(code, ...lines) {
    return { code, lines: lines.map((line, i) => code + (i === lines.length - 1 ? ' ' : '-') + line) };
  }
  function smtpEndpoint(L, target) {
    const name = A.fqdn(target);
    if (A.sourceHost(L, name)) return name;
    return Object.keys(L.hosts).find(host => ['A', 'AAAA'].some(
      type => A.lookup(L, host, type).rows.some(row => row.value === name)));
  }
  function smtpReset(connection) {
    connection.sender = null;
    connection.recipients = [];
    connection.data = null;
    connection.bytes = 0;
  }
  function smtpConnection(L, host, port) {
    const conn = { host, port, secure: false, helo: '', authenticated: false, closed: false };
    smtpReset(conn);
    const scheduled = L.operations?.smtpResponses[host];
    conn.closed = scheduled === '421';
    return { conn, greeting: conn.closed ? smtpReply('421', '4.3.2 Service not available') :
      smtpReply('220', host === A.relay ? postValue(L, 'smtpd_banner') : host + ' ESMTP Postfix') };
  }
  function smtpMailbox(text, prefix, allowEmpty) {
    const match = new RegExp('^' + prefix + ':\\s*<([^<>\\s]*)>(?:\\s+(.*))?$', 'i').exec(text);
    if (!match || (!allowEmpty && !match[1])) return null;
    if (match[1] && !/^[^\s@<>]+@[^\s@<>]+$/.test(match[1])) return null;
    if (match[1] && !A.validName(A.mailDomain(match[1]))) return null;
    return { address: match[1], parameters: match[2] || '' };
  }
  function smtpSubmit(L, connection) {
    const raw = connection.data.join('\n');
    if (raw.split('\n\n', 1)[0].length > 65536) {
      smtpReset(connection);
      return smtpReply('552', '5.3.4 Message header size exceeds limit');
    }
    const split = raw.indexOf('\n\n');
    const head = split < 0 ? raw : raw.slice(0, split);
    const body = split < 0 ? '' : raw.slice(split + 2);
    const headers = head.trim().length >= 8 ? A.collectHeaders(head + '\r\n\r\n') : {};
    const subject = /^Subject:[ \t]*(.*)/im.exec(head)?.[1]?.trim() || '(no subject)';
    const from = headers.author || connection.sender || 'mailer-daemon@' + connection.host;
    const queueIds = [];
    for (const to of connection.recipients) {
      const id = 'S' + String(L.seq + 1).padStart(6, '0');
      L.messages.push({ id, status: 'queued', direction: 'in', to, from, envelope: connection.sender,
        subject, body, helo: connection.helo, ip: '192.0.2.54', reputation: 75, urls: [], attachments: [],
        campaign: '', queuedAt: L.time, size: raw.length, signatures: [],
        fields: { From: ' ' + from, To: ' ' + to, Subject: ' ' + subject } });
      A.event(L, 'smtp-submit', { id, host: connection.host, to, secure: connection.secure });
      queueIds.push(id);
    }
    smtpReset(connection);
    return smtpReply('250', '2.0.0 Ok: queued as ' + queueIds.join(', '));
  }
  function smtpStep(L, connection, line) {
    if (connection.data !== null) {
      if (line === '.') return smtpSubmit(L, connection);
      const content = line.startsWith('..') ? line.slice(1) : line;
      connection.bytes += content.length + 2;
      if (connection.bytes > Number(postValue(L, 'message_size_limit'))) {
        smtpReset(connection);
        return smtpReply('552', '5.3.4 Message size exceeds fixed limit');
      }
      connection.data.push(content);
      return null;
    }
    const match = /^(\S+)(?:\s+(.*))?$/.exec(line.trim());
    const verb = match?.[1].toUpperCase();
    const arg = match?.[2] || '';
    const entry = A.sourceHost(L, connection.host);
    const tlsLevel = connection.host === A.relay ? postValue(L, 'smtpd_tls_security_level') : 'may';
    const limit = Number(postValue(L, 'message_size_limit'));
    switch (verb) {
      case 'EHLO':
      case 'HELO':
        if (!arg || /\s/.test(arg)) return smtpReply('501', 'Syntax: ' + verb + ' hostname');
        connection.helo = arg;
        smtpReset(connection);
        if (verb === 'HELO') return smtpReply('250', connection.host);
        return smtpReply('250', connection.host, 'PIPELINING', 'SIZE ' + limit,
          ...(!connection.secure && entry?.starttls && tlsLevel !== 'none' ? ['STARTTLS'] : []),
          ...(connection.secure && connection.port === 587 ? ['AUTH PLAIN LOGIN'] : []), '8BITMIME', 'DSN');
      case 'STARTTLS':
        if (arg) return smtpReply('501', '5.5.4 Syntax: STARTTLS');
        if (connection.secure) return smtpReply('503', '5.5.1 TLS already active');
        if (!entry?.starttls || tlsLevel === 'none') return smtpReply('454', '4.7.0 TLS not available due to local problem');
        return smtpReply('220', '2.0.0 Ready to start TLS');
      case 'AUTH':
        if (!connection.helo) return smtpReply('503', '5.5.1 Error: send EHLO/HELO first');
        if (connection.port !== 587) return smtpReply('503', '5.5.1 Error: authentication not enabled');
        if (!connection.secure) return smtpReply('538', '5.7.11 Encryption required for requested authentication mechanism');
        if (connection.sender !== null) return smtpReply('503', '5.5.1 Error: mail transaction in progress');
        if (connection.authenticated) return smtpReply('503', '5.5.1 Error: already authenticated');
        if (!/^(PLAIN|LOGIN)$/i.test(arg)) return smtpReply('504', '5.5.4 Unrecognized authentication type');
        return smtpReply('334', arg.toUpperCase() === 'LOGIN' ? 'VXNlcm5hbWU6' : '');
      case 'MAIL': {
        if (!connection.helo) return smtpReply('503', '5.5.1 Error: send EHLO/HELO first');
        if (tlsLevel === 'encrypt' && !connection.secure) return smtpReply('530', '5.7.0 Must issue a STARTTLS command first');
        if (connection.port === 587 && !connection.authenticated) return smtpReply('530', '5.7.0 Authentication required');
        if (connection.sender !== null) return smtpReply('503', '5.5.1 Error: nested MAIL command');
        const sender = smtpMailbox(arg, 'FROM', true);
        if (!sender) return smtpReply('501', '5.1.7 Bad sender address syntax');
        const size = /(?:^|\s)SIZE=(\d+)(?:$|\s)/i.exec(sender.parameters);
        if (size && Number(size[1]) > limit) return smtpReply('552', '5.3.4 Message size exceeds fixed limit');
        connection.sender = sender.address;
        return smtpReply('250', '2.1.0 Ok');
      }
      case 'RCPT': {
        if (connection.sender === null) return smtpReply('503', '5.5.1 Error: need MAIL command');
        const recipient = smtpMailbox(arg, 'TO', false);
        if (!recipient) return smtpReply('501', '5.1.3 Bad recipient address syntax');
        if (!A.own(L.zones, A.mailDomain(recipient.address))) return smtpReply('554', '5.7.1 Relay access denied');
        const senderMap = connection.host === A.relay &&
          L.postfix?.maps?.[senderMapPath(postValue(L, 'smtpd_sender_restrictions'))];
        const sender = connection.sender.toLowerCase();
        const key = senderMap && [sender || '<>', A.mailDomain(sender)].find(value => value && A.own(senderMap, value));
        const rejection = key && /^REJECT(?:\s+(.+))?$/i.exec(senderMap[key]);
        if (rejection) return smtpReply('554', '5.7.1 ' + (rejection[1] || 'Sender address rejected: Access denied'));
        const scheduled = L.operations?.smtpResponses[connection.host];
        if (scheduled && scheduled !== '250') return smtpReply(scheduled,
          scheduled.startsWith('4') ? '4.3.0 Temporary lookup failure' : '5.1.1 Recipient address rejected');
        if (!connection.recipients.includes(recipient.address)) connection.recipients.push(recipient.address);
        return smtpReply('250', '2.1.5 Ok');
      }
      case 'DATA':
        if (arg) return smtpReply('501', '5.5.4 Syntax: DATA');
        if (!connection.recipients.length) return smtpReply('503', '5.5.1 Error: need RCPT command');
        connection.data = [];
        return smtpReply('354', 'End data with <CR><LF>.<CR><LF>');
      case 'RSET':
        smtpReset(connection);
        return smtpReply('250', '2.0.0 Ok');
      case 'NOOP': return smtpReply('250', '2.0.0 Ok');
      case 'VRFY': return smtpReply('252', '2.0.0 Cannot VRFY user, but will accept message');
      case 'HELP': return smtpReply('214', '2.0.0 Supported commands: EHLO HELO MAIL RCPT DATA RSET NOOP QUIT');
      case 'QUIT':
        connection.closed = true;
        return smtpReply('221', '2.0.0 Bye');
      default: return smtpReply('502', '5.5.2 Error: command not recognized');
    }
  }

  function smtpDialogue(S, pending, line) {
    const { connection, client } = pending;
    const wasData = connection.data !== null;
    const response = smtpStep(S.L, connection, line);
    if (connection.closed || !wasData && /^STARTTLS\s*$/i.test(line) && response?.code === '220') {
      S.pending = null;
      return { out: (response?.lines.join('\n') || '') + '\n' +
        (connection.closed ? (client === 'telnet' ? 'Connection closed by foreign host.' : '') :
          'Connection closed. Use openssl s_client -starttls smtp to negotiate TLS.') };
    }
    return { out: response?.lines.join('\n'), ask: 'smtp> ' };
  }
  for (const client of ['telnet', 'nc']) {
    register(client, client + (client === 'nc' ? ' [-v] [-z] [-w seconds]' : '') + ' host 25',
      'Ouvrir un dialogue SMTP interactif sur le port 25', (S, args, stdin) => {
        const { opts, rest } = optionPairs(args, client === 'nc' ? { '-v': 0, '-z': 0, '-vz': 0, '-w': 1 } : {});
        const [target, port] = rest;
        if (rest.length !== 2 || !/^\d+$/.test(port)) return fail('usage: ' + commands[client].usage);
        const host = smtpEndpoint(S.L, target);
        if (!host) return fail(client + ': ' + target + ': Name or service not known');
        const address = A.lookup(S.L, host, 'A').rows[0]?.value || host;
        if (port !== '25') return fail(client + ': connect to ' + address + ' port ' + port + ': Connection refused');
        const { conn, greeting } = smtpConnection(S.L, host, 25);
        if (opts['-z'] || opts['-vz']) return answer(opts['-v'] || opts['-vz'] ?
          'Connection to ' + host + ' 25 port [tcp/smtp] succeeded!' : '');
        const prefix = client === 'telnet' ? ['Trying ' + address + '...', 'Connected to ' + host + '.', "Escape character is '^]'."] :
          opts['-v'] ? ['Connection to ' + host + ' 25 port [tcp/smtp] succeeded!'] : [];
        const output = [...prefix, ...greeting.lines];
        if (conn.closed) return fail(output.join('\n'));
        if (stdin) {
          for (const line of stdin.replace(/\r?\n$/, '').split(/\r?\n/)) {
            const reply = smtpStep(S.L, conn, line);
            if (reply) output.push(...reply.lines);
            if (conn.closed || /^STARTTLS\s*$/i.test(line) && reply?.code === '220') break;
          }
          return answer(output.join('\n'));
        }
        S.pending = { kind: 'smtp', connection: conn, client };
        return { ...answer(output.join('\n')), ask: 'smtp> ' };
      });
  }

  function swaksData(S, opts, headers, stdin, sender, recipient) {
    const data = opts['--data'];
    let raw = data === '-' ? stdin : data?.startsWith('@') ? read(S, data.slice(1)) :
      data ?? ('From: ' + (sender || 'mailer-daemon@' + S.name) + '\nTo: ' + recipient +
      '\nDate: ' + new Date(S.L.time).toUTCString() + '\nSubject: test ' + S.name + '\n\nThis is a test mailing.');
    raw = raw.replace(/\\n|\r\n/g, '\n');
    if (!raw.includes('\n\n')) raw = '\n\n' + raw;
    const separator = raw.indexOf('\n\n');
    let head = raw.slice(0, separator).split('\n').filter(Boolean);
    for (const header of headers) {
      const field = /^([\w-]+):[^\r\n]*$/.exec(header);
      if (!field) throw Error('*** Invalid message header: ' + header);
      head = head.filter(line => !line.toLowerCase().startsWith(field[1].toLowerCase() + ':'));
      head.push(header);
    }
    return head.join('\n') + raw.slice(separator);
  }
  function swaksOptions(args) {
    const headers = [];
    const remaining = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] !== '--header' && args[i] !== '-h') { remaining.push(args[i]); continue; }
      if (!args[i + 1]) throw Error('*** Option header requires an argument');
      headers.push(args[++i]);
    }
    const aliases = { '-t': '--to', '-f': '--from', '-s': '--server', '-tls': '--tls', '-a': '--auth' };
    const accepted = { '--to': 1, '--from': 1, '--server': 1, '--tls': 0, '--tls-optional': 0,
      '--quit-after': 1, '--ehlo': 1, '--port': 1, '--auth': 1, '--auth-user': 1, '--auth-password': 1, '--data': 1 };
    const normalized = [];
    for (let i = 0; i < remaining.length; i++) {
      const arg = aliases[remaining[i]] || remaining[i];
      normalized.push(arg);
      if (arg === '--auth' && (!remaining[i + 1] || remaining[i + 1].startsWith('-'))) normalized.push('PLAIN');
      else if (accepted[arg] && i + 1 < remaining.length) normalized.push(remaining[++i]);
    }
    return { ...optionPairs(normalized, accepted), headers };
  }
  register('swaks', 'swaks --to address [--from address] [--server host] [--port 25|587] [--tls] [--auth PLAIN|LOGIN] [--header "Name: value"] [--data DATA] [--quit-after EHLO|TLS|AUTH|MAIL|RCPT]',
    'Exécuter une transaction SMTP de test ou s’arrêter à une étape précise', (S, args, stdin) => {
      const { opts, rest, headers } = swaksOptions(args);
      const recipient = opts['--to'] || '';
      const sender = opts['--from'] === '<>' ? '' : opts['--from'] ?? S.env.USER + '@' + A.domain;
      const quit = (opts['--quit-after'] || 'DOT').toUpperCase();
      const port = Number(opts['--port'] || 25);
      if (rest.length || !smtpMailbox('TO:<' + recipient + '>', 'TO', false))
        return fail('*** A recipient (--to) inside the laboratory is required');
      if (!smtpMailbox('FROM:<' + sender + '>', 'FROM', true)) return fail('*** Invalid sender address');
      if (![25, 587].includes(port)) return fail('*** Error connecting: Connection refused');
      if (!['CONNECT', 'BANNER', 'HELO', 'EHLO', 'TLS', 'AUTH', 'MAIL', 'RCPT', 'DOT'].includes(quit))
        return fail('*** Invalid --quit-after stage');
      const domain = A.mailDomain(recipient);
      const routes = A.mxTargets(S.L, domain);
      const target = opts['--server'] || routes.hosts[0]?.host;
      const host = smtpEndpoint(S.L, target);
      A.event(S.L, 'smtp-route', { domain, host: host || '', code: host ? 'NOERROR' : routes.code });
      if (!host || port === 587 && host !== A.relay) return fail('*** Error connecting to ' + (target || domain) + ':' + port);
      const { conn, greeting } = smtpConnection(S.L, host, port);
      const ehlo = opts['--ehlo'] || S.name + '.aurora.local';
      const lines = ['=== Trying ' + host + ':' + port + '...', '=== Connected to ' + host + '.', ...greeting.lines.map(l => '<- ' + l)];
      const current = () => answer(lines.join('\n'));
      const send = wire => {
        lines.push((conn.secure ? ' ~> ' : ' -> ') + wire);
        const reply = smtpStep(S.L, conn, wire);
        if (reply) {
          const prefix = /^[45]/.test(reply.code) ? '<** ' : conn.secure ? '<~ ' : '<- ';
          lines.push(...reply.lines.map(line => prefix + line));
        }
        return reply;
      };
      const rejected = () => fail(lines.join('\n'));
      const finish = () => {
        send('QUIT');
        lines.push('=== Connection closed with remote host.');
        return current();
      };
      if (conn.closed) return rejected();
      if (quit === 'CONNECT' || quit === 'BANNER') return finish();
      if (send('EHLO ' + ehlo).code !== '250') return rejected();
      if (quit === 'EHLO' || quit === 'HELO') return finish();
      if (opts['--tls'] || opts['--tls-optional'] || quit === 'TLS') {
        const advertised = A.sourceHost(S.L, host).starttls && (host !== A.relay || postValue(S.L, 'smtpd_tls_security_level') !== 'none');
        if (!advertised && (!opts['--tls-optional'] || quit === 'TLS')) {
          lines.push('*** Host did not advertise STARTTLS');
          return rejected();
        }
        if (advertised && send('STARTTLS').code === '220') {
          const tls = A.probe(S.L, domain, host);
          lines.push('=== TLS started with cipher TLSv1.3:TLS_AES_256_GCM_SHA384');
          if (tls.blocked) { lines.push('*** Policy failure: ' + tls.failure); return rejected(); }
          conn.secure = true;
          conn.helo = '';
          if (quit === 'TLS') return finish();
          send('EHLO ' + ehlo);
        }
      }
      if (opts['--auth']) {
        const mechanism = opts['--auth'].toUpperCase();
        if (send('AUTH ' + mechanism).code !== '334') return rejected();
        if (mechanism === 'LOGIN') {
          lines.push(' ~> [username]', '<~ 334 UGFzc3dvcmQ6');
        }
        lines.push(' ~> [credentials hidden]');
        conn.authenticated = opts['--auth-user'] === 'quentin' && opts['--auth-password'] === 'atelier';
        A.event(S.L, 'smtp-auth', { host, mechanism, accepted: conn.authenticated });
        if (!conn.authenticated) {
          lines.push('<** 535 5.7.8 Error: authentication failed');
          return rejected();
        }
        lines.push('<~ 235 2.7.0 Authentication successful');
      }
      if (quit === 'AUTH') {
        if (conn.authenticated) return finish();
        return fail(lines.concat('*** No authentication was attempted').join('\n'));
      }
      if (send('MAIL FROM:<' + sender + '>').code !== '250') return rejected();
      if (quit === 'MAIL') return finish();
      if (send('RCPT TO:<' + recipient + '>').code !== '250') return rejected();
      if (quit === 'RCPT') return finish();
      const raw = swaksData(S, opts, headers, stdin, sender, recipient);
      if (send('DATA').code !== '354') return rejected();
      for (const line of raw.split('\n')) {
        const result = send(line.startsWith('.') ? '.' + line : line);
        if (result) return rejected();
      }
      return send('.').code === '250' ? finish() : rejected();
    });

  const queueStates = ['queued', 'deferred'];
  const inQueue = m => queueStates.includes(m.status) || (m.status === 'quarantined' && m.postfixHeld);
  const postDefaults = {
    myhostname: A.relay, mydomain: A.domain, smtpd_banner: '$myhostname ESMTP Postfix',
    message_size_limit: '262144', smtpd_tls_security_level: 'may', smtpd_sender_restrictions: '',
    config_directory: '/etc/postfix', queue_directory: '/var/spool/postfix', mail_version: '3.9.0'
  };
  const postfixBase = { myhostname: A.relay, mydomain: A.domain, smtpd_tls_security_level: 'may' };
  function postValue(L, name) {
    const config = { ...postDefaults, ...L.postfix?.running };
    return config[name].replace(/\$myhostname\b/g, config.myhostname);
  }
  const senderMapPath = value => /^check_sender_access\s+hash:(\/[^\s,]+)$/.exec(value)?.[1];
  function validatePostParam(name, value) {
    if (!A.own(postDefaults, name)) return 'unused parameter: ' + name + '=' + value;
    if (['mail_version', 'config_directory', 'queue_directory'].includes(name)) return 'read-only parameter: ' + name;
    if (/[\r\n]/.test(value)) return 'invalid value for ' + name;
    if (['myhostname', 'mydomain'].includes(name) && !A.validName(A.fqdn(value))) return 'bad hostname or domain name: ' + value;
    if (name === 'message_size_limit' && (!/^\d+$/.test(value) || +value < 1 || +value > 10485760))
      return 'invalid message size limit: ' + value;
    if (name === 'smtpd_tls_security_level' && !['none', 'may', 'encrypt'].includes(value))
      return 'invalid TLS security level: ' + value;
    if (name === 'smtpd_sender_restrictions' && value && !senderMapPath(value))
      return 'expected check_sender_access hash:/absolute/path';
    return '';
  }
  register('postconf', 'postconf [-n|-d|-h] [name ...] | -e "name = value" ... | -X name ...',
    'Lire les réglages de Postfix et modifier main.cf avant rechargement', (S, args) => {
      const mode = args[0]?.startsWith('-') ? args.shift() : '';
      const L = S.L;
      if (mode === '-e' || mode === '-X') {
        if (!args.length) return fail('postconf: fatal: missing parameter');
        const pending = { ...L.postfix?.pending };
        for (const assignment of args) {
          const match = /^([a-z][a-z0-9_]*)(?:\s*=\s*(.*))?$/.exec(assignment.trim());
          if (!match || mode === '-e' && match[2] === undefined || mode === '-X' && match[2] !== undefined)
            return fail('postconf: fatal: bad parameter syntax: ' + assignment);
          const [, name, value] = match;
          const error = mode === '-e' ? validatePostParam(name, value) : !A.own(postDefaults, name) ? 'unknown parameter: ' + name : '';
          if (error) return fail('postconf: fatal: ' + error);
          if (mode === '-X') delete pending[name];
          else pending[name] = value;
        }
        (L.postfix ??= {}).pending = pending;
        A.event(L, 'postfix-config', { parameters: args.map(arg => arg.split('=')[0].trim()) });
        return answer();
      }
      if (!['', '-n', '-d', '-h'].includes(mode)) return fail('postconf: invalid option -- ' + mode.slice(1));
      const values = mode === '-n' ? { ...postfixBase, ...L.postfix?.pending } :
        mode === '-d' ? postDefaults : { ...postDefaults, ...L.postfix?.pending };
      const keys = args.length ? args : Object.keys(values).sort();
      const invalid = keys.find(name => !A.own(postDefaults, name));
      if (invalid) return fail('postconf: warning: unknown parameter: ' + invalid);
      return answer(keys.filter(key => A.own(values, key)).map(key => (mode === '-h' ? '' : key + ' = ') + values[key]).join('\n'));
    });
  register('postfix', 'postfix check | reload | status', 'Contrôler et recharger la configuration active du service', (S, args) => {
    const [mode] = args;
    const L = S.L;
    if (args.length !== 1 || !['check', 'reload', 'status'].includes(mode)) return fail('postfix: usage: ' + commands.postfix.usage);
    if (mode === 'status') return answer('postfix/postfix-script: the Postfix mail system is running: PID: 1482');
    for (const [name, value] of Object.entries(L.postfix?.pending || {})) {
      const error = validatePostParam(name, value);
      if (error) return fail('postfix: fatal: ' + error);
    }
    const mapPath = senderMapPath(L.postfix?.pending?.smtpd_sender_restrictions || '');
    if (mapPath && !A.own(L.postfix?.maps || {}, mapPath))
      return fail('postfix: fatal: open database ' + mapPath + '.db: No such file or directory');
    if (mode === 'check') return answer();
    (L.postfix ??= {}).running = { ...L.postfix.pending };
    A.event(L, 'postfix-reload', { host: postValue(L, 'myhostname') });
    return answer('postfix/postfix-script: refreshing the Postfix mail system');
  });

  register('postmap', 'postmap [-q KEY] hash:FILE', 'Compiler une table hash ou interroger sa version compilée', (S, args) => {
    const query = args[0] === '-q';
    if (args.length !== (query ? 3 : 1) || !args.at(-1)?.startsWith('hash:') || args.at(-1) === 'hash:')
      return fail('postmap: usage: ' + commands.postmap.usage);
    const path = filePath(S, args.at(-1).slice(5));
    const L = S.L;
    if (query) {
      const maps = L.postfix?.maps || {};
      if (!A.own(maps, path)) return fail('postmap: fatal: open database ' + path + '.db: No such file or directory');
      const key = args[1].toLowerCase();
      return A.own(maps[path], key) ? answer(maps[path][key]) : answer('', 1);
    }
    const entries = new Map();
    for (const [index, raw] of read(S, path, 'postmap').split(/\r?\n/).entries()) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const match = /^(\S+)\s+(DUNNO|REJECT(?:\s+.+)?)$/i.exec(line);
      if (!match) return fail('postmap: fatal: ' + path + ', line ' + (index + 1) + ': expected key and DUNNO or REJECT');
      const key = match[1].toLowerCase();
      if (entries.has(key)) return fail('postmap: fatal: duplicate entry: ' + key);
      entries.set(key, match[2]);
    }
    const postfix = L.postfix ??= {};
    (postfix.maps ??= {})[path] = Object.fromEntries(entries);
    A.event(L, 'postfix-map', { path, entries: entries.size });
    return answer();
  });

  function lastAttempt(L, id) { return L.operations?.deliveries[id]?.attempts.at(-1); }
  register('mailq', 'mailq', 'Lister les files active, différée et hold', (S, args = []) => {
    if (args.length) return fail('mailq: fatal: usage: mailq');
    const current = S.L.messages.filter(inQueue);
    if (!current.length) return answer('Mail queue is empty');
    const rows = current.map(m => {
      const suffix = m.status === 'quarantined' ? '!' : m.status === 'queued' ? '*' : '';
      const last = lastAttempt(S.L, m.id);
      const when = new Date(m.queuedAt || S.L.time).toUTCString().replace(/,| GMT/g, '');
      const reason = m.status === 'deferred' && last ? '\n(' + (last.mx || 'delivery temporarily suspended') + ' said: ' + last.code + ')' : '';
      return (m.id + suffix).padEnd(12) + String(m.size).padStart(7) + ' ' + when + '  ' +
        (m.envelope || 'MAILER-DAEMON') + reason + '\n' + ' '.repeat(39) + m.to;
    });
    const kilobytes = Math.round(current.reduce((bytes, m) => bytes + m.size, 0) / 1024);
    return answer('-Queue ID-  --Size-- ----Arrival Time---- -Sender/Recipient-------\n' +
      rows.join('\n\n') + '\n\n-- ' + kilobytes + ' Kbytes in ' + current.length + ' Request' + (current.length === 1 ? '.' : 's.'));
  });
  function flushMessage(L, m) {
    if (m.direction !== 'out') { A.processMessage(L, m.id); return; }
    const delivery = L.operations?.deliveries[m.id];
    if (delivery) delivery.next = 0;
    A.attemptDelivery(L, m.id);
  }
  register('postqueue', 'postqueue -p|-j|-f | -i queue_id | -s site',
    'Afficher la file ou déclencher immédiatement une nouvelle tentative', (S, args) => {
      const [mode, target] = args;
      const L = S.L;
      if (args.length === 1 && mode === '-p') return commands.mailq.run(S);
      if (args.length === 1 && mode === '-j') return answer(L.messages.filter(inQueue).map(m => {
        const last = lastAttempt(L, m.id);
        return JSON.stringify({
          queue_name: { queued: 'active', deferred: 'deferred', quarantined: 'hold' }[m.status], queue_id: m.id,
          arrival_time: Math.floor((m.queuedAt || L.time) / 1000), message_size: m.size, forced_expire: false,
          sender: m.envelope, recipients: [{ address: m.to,
            ...(m.status === 'deferred' && last ? { delay_reason: 'delivery temporarily suspended: ' + last.code } : {}) }]
        });
      }).join('\n'));
      let selected;
      const active = L.messages.filter(m => queueStates.includes(m.status));
      if (mode === '-f' && args.length === 1) selected = active;
      else if (mode === '-i' && args.length === 2) {
        selected = active.filter(m => m.status === 'deferred' && m.id === target);
        if (!selected.length) return fail('postqueue: warning: ' + target + ': queue file not found');
      } else if (mode === '-s' && args.length === 2) {
        if (!A.validName(A.fqdn(target))) return fail('postqueue: fatal: invalid site name: ' + target);
        selected = active.filter(m => m.direction === 'out' && A.mailDomain(m.to) === A.fqdn(target));
      } else return fail('postqueue: fatal: usage: ' + commands.postqueue.usage);
      A.event(L, 'postfix-flush', { count: selected.length });
      for (const m of selected) flushMessage(L, m);
      return answer();
    });
  register('postsuper', 'postsuper -d|-h|-H queue_id|ALL | postsuper -d ALL deferred',
    'Supprimer, suspendre ou réactiver les messages de la file Postfix', (S, args) => {
      const [mode, id, queue] = args;
      const deferredOnly = mode === '-d' && id === 'ALL' && queue === 'deferred' && args.length === 3;
      if ((!deferredOnly && args.length !== 2) || !['-d', '-h', '-H'].includes(mode)) return fail('postsuper: fatal: usage: ' + commands.postsuper.usage);
      const messages = S.L.messages.filter(m => (id === 'ALL' || m.id === id) &&
        (!deferredOnly || m.status === 'deferred') && (mode === '-d' ? inQueue(m) : mode === '-h' ? queueStates.includes(m.status) : m.status === 'quarantined' && m.postfixHeld));
      if (!messages.length && id !== 'ALL') return fail('postsuper: warning: ' + id + ': queue file not found');
      const output = [];
      for (const m of messages) {
        const before = m.status;
        if (mode === '-h') {
          m.postfixHeld = before;
          m.status = 'quarantined';
        } else {
          m.status = mode === '-H' ? 'deferred' : 'purged';
          delete m.postfixHeld;
        }
        if (mode === '-H' && S.L.operations?.deliveries[m.id]) S.L.operations.deliveries[m.id].next = 0;
        const action = { '-h': 'placed on hold', '-d': 'removed', '-H': 'released from hold' }[mode];
        output.push('postsuper: ' + m.id + ': ' + action);
        A.event(S.L, 'postfix-queue', { id: m.id, before, state: m.status, action });
      }
      const total = { '-h': 'Placed on hold', '-d': 'Deleted', '-H': 'Released from hold' }[mode];
      return answer(output.concat('postsuper: ' + total + ': ' + messages.length + ' message' + (messages.length === 1 ? '' : 's')).join('\n'));
    });
  register('postcat', 'postcat [-b|-e|-h] -q queue_id', 'Lire l’enveloppe, les en-têtes ou le corps d’un message', (S, args) => {
    const options = args.filter(value => value.startsWith('-')).join('').replace(/-/g, '');
    const ids = args.filter(value => !value.startsWith('-'));
    if (ids.length !== 1 || !/^[behq]+$/.test(options) || !options.includes('q'))
      return fail('postcat: fatal: usage: ' + commands.postcat.usage);
    const m = S.L.messages.find(item => item.id === ids[0] && inQueue(item));
    if (!m) return fail('postcat: fatal: open queue file ' + ids[0] + ': No such file or directory');
    const result = A.inspect(S.L, m.id);
    const selection = /[beh]/.test(options);
    const sections = [];
    if (!selection || options.includes('e')) sections.push('*** ENVELOPE RECORDS ' + m.id + ' ***',
      'message_size: ' + m.size, 'sender: ' + m.envelope, 'recipient: ' + m.to);
    if (!selection || options.includes('h') || options.includes('b')) {
      if (!selection) sections.push('*** MESSAGE CONTENTS ' + m.id + ' ***');
      if (!selection || options.includes('h')) sections.push(emlHeaders(S.L, m, result.auth).trimEnd());
      if (!selection) sections.push('');
      if (!selection || options.includes('b')) sections.push(m.body);
    }
    if (!selection) sections.push('*** MESSAGE FILE END ' + m.id + ' ***');
    return answer(sections.join('\n'));
  });

  register('mailctl', 'mailctl replay ID | report ID MOTIF | aggregate | probe DOMAINE MX | dnssec ZONE ÉTAT',
    'Rejouer les témoins et administrer les données propres à l’atelier', (S, args) => {
      const [mode, first, second] = args;
      const L = S.L;
      if (mode === 'replay' && args.length === 2) {
        const result = A.processMessage(L, first);
        return answer(first + ' ' + result.filter.action);
      }
      if (mode === 'report' && args.length === 3) {
        A.reportUser(L, first, second);
        return answer('Signalement ouvert pour ' + first);
      }
      if (mode === 'probe' && args.length === 3) {
        const result = A.probe(L, A.fqdn(first), A.fqdn(second));
        return answer(result.host + ': ' + (result.blocked ? result.failure : result.dane ? 'DANE OK' : 'transport autorisé'));
      }
      if (mode === 'dnssec' && args.length === 3) {
        A.setDnssec(L, first, second);
        return answer(first + ': ' + second);
      }
      if (mode === 'aggregate' && args.length === 1) {
        const count = A.generateTraffic(L);
        const day = A.dayStart(L.time);
        const xml = A.exportAggregate(L, A.domain, day);
        const path = '/var/spool/dmarc/aggregate.zip';
        (L.mailArchives ??= {})[path] = { 'aggregate.xml': xml };
        return answer(count + ' sources agrégées · ' + path);
      }
      return fail('Usage: ' + commands.mailctl.usage);
    });

  function nsupdateInput(S, state, line) {
    const L = S.L;
    try {
      const tokens = tokenize(line, S);
      if (tokens.some(token => token.op)) throw Error('syntax error');
      const [verb, ...args] = tokens.map(token => token.value);
      if (!verb) return answer();
      if (['quit', 'exit'].includes(verb) && !args.length) { S.pending = null; return answer(); }
      if (verb === 'server' && args.length === 1) {
        state.server = A.fqdn(args[0]);
        return answer();
      }
      if (verb === 'zone' && args.length === 1) {
        state.zone = A.fqdn(args[0]);
        return answer();
      }
      if (verb === 'update') {
        const [action, owner, ...rr] = args;
        const name = A.fqdn(owner);
        if (!A.validName(name)) throw Error('invalid owner name');
        if (action === 'add' && rr.length >= 3 && /^\d+$/.test(rr[0]) && A.types.includes(rr[1].toUpperCase()))
          state.updates.push({ action, name, ttl: Number(rr[0]), type: rr[1].toUpperCase(), value: rr.slice(2).join(' ') });
        else if (action === 'delete' && (!rr.length || A.types.includes(rr[0].toUpperCase())))
          state.updates.push({ action, name, type: rr[0]?.toUpperCase(), value: rr.slice(1).join(' ') });
        else throw Error('incorrect update syntax');
        return answer();
      }
      if (verb !== 'send' || args.length) throw Error('unknown command: ' + verb);
      const updates = state.updates.splice(0);
      if (!updates.length) return answer();
      const zone = state.zone || zoneFor(L, updates[0].name);
      if (state.server && ![authoritativeServer, dnsServers[authoritativeServer]].includes(state.server))
        return fail('update failed: REFUSED');
      if (!A.own(L.zones, zone)) return fail('update failed: NOTAUTH');
      if (updates.some(update => zoneFor(L, update.name) !== zone)) return fail('update failed: NOTZONE');
      const candidate = { ...L, records: L.records.map(row => ({ ...row })), ev: [...L.ev] };
      for (const { action, name, type, value, ttl } of updates) {
        const matches = candidate.records.filter(row => row.name === name && (!type || row.type === type));
        if (action === 'add') {
          if (!matches.some(row => row.value === value)) A.putRecord(candidate, name, type, value, ttl);
          for (const row of candidate.records.filter(row => row.name === name && row.type === type)) row.ttl = ttl;
        } else {
          for (const row of matches.filter(row => !value || row.value === value)) A.removeRecord(candidate, row.id);
        }
      }
      for (const key of ['records', 'ev', 'seq', 'recordSeq']) L[key] = candidate[key];
      return answer();
    } catch (error) {
      return fail('nsupdate: ' + error.message);
    }
  }
  register('nsupdate', 'nsupdate', 'Ouvrir une session RFC 2136 (server, zone, update, send, quit)', (S, args, stdin) => {
    if (args.length) return fail('Usage: nsupdate');
    const state = { kind: 'nsupdate', updates: [] };
    if (stdin) {
      for (const line of stdin.trimEnd().split('\n')) {
        const result = nsupdateInput(S, state, line);
        if (result.code || /^(quit|exit)\s*$/.test(line)) return result;
      }
      return nsupdateInput(S, state, 'send');
    }
    S.pending = state;
    return { ...answer(), ask: '> ' };
  });
  register('rndc', 'rndc -s resolver.aurora.local flush | flushname NAME', 'Invalider le cache du résolveur BIND', (S, args) => {
    const { opts, rest } = optionPairs(args, { '-s': 1 });
    if (opts['-s'] && !['resolver.aurora.local', '192.0.2.54'].includes(opts['-s']))
      return fail('rndc: connect failed: ' + opts['-s'] + '#953: connection refused');
    if (rest[0] === 'flush' && rest.length === 1) A.flush(S.L);
    else if (rest[0] === 'flushname' && rest.length === 2) {
      const name = A.fqdn(rest[1]);
      for (const key of Object.keys(S.L.cache)) if (key.startsWith(name + '/')) delete S.L.cache[key];
    } else return fail('Usage: ' + commands.rndc.usage);
    return answer();
  });
  register('spfquery', 'spfquery --scope mfrom --identity ADDRESS --ip-address IP',
    'Tester SPF avec spfquery (Mail::SPF), installé sur la station', (S, args) => {
      const { opts, rest } = optionPairs(args, { '--scope': 1, '--identity': 1, '--ip-address': 1 });
      const address = opts['--ip-address'];
      const domain = A.mailDomain(opts['--identity']);
      if (rest.length || opts['--scope'] !== 'mfrom' || !A.validName(domain) || !A.ip(address))
        return fail('Usage: ' + commands.spfquery.usage);
      const result = A.spf(S.L, domain, address);
      A.event(S.L, 'spf-check', { domain, ip: address, status: result.status, lookups: result.lookups });
      const codes = { pass: 0, fail: 1, softfail: 2, neutral: 3, permerror: 4, temperror: 5, none: 6 };
      return answer(result.status + '\nReceived-SPF: ' + result.status + ' client-ip=' + address +
        '; envelope-from=' + opts['--identity'] + ';', codes[result.status]);
    });

  function emlHeaders(L, message, auth) {
    const headers = A.messageHeaders(message, auth, L.time).trimEnd();
    if (!message.arc) return headers + '\r\n\r\n';
    const { sealer, status, upstream } = message.arc;
    return ['ARC-Seal: i=1; a=rsa-sha256; d=' + sealer + '; s=arc; cv=none',
      'ARC-Message-Signature: i=1; a=rsa-sha256; d=' + sealer + '; s=arc; h=from:to:subject',
      'ARC-Authentication-Results: i=1; ' + sealer + '; dmarc=' + upstream,
      'X-Aurora-ARC-Result: ' + status, headers, '', ''].join('\r\n');
  }
  function emlText(L, message, record = false) {
    return emlHeaders(L, message, A.inspect(L, message.id, record).auth) + message.body;
  }
  function dkimIdentity(args, command, accepted) {
    const { opts, rest } = optionPairs(args, accepted);
    const domain = A.fqdn(opts['-d']);
    const selector = A.fqdn(opts['-s']);
    if (rest.length || !A.validName(domain) || !A.validName(selector))
      throw Error(command + ': ' + (rest.length ? 'unexpected argument ' + rest[0] : 'valid -d domain and -s selector required'));
    return { opts, domain, selector, owner: selector + '._domainkey.' + domain };
  }
  function keyFixture(owner, bits, generation) {
    const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let seed = 2166136261;
    for (const char of [owner, bits, generation].join('/')) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
    let token = 'QVVST1JBLVNJTS0';
    for (let i = 0; i < (bits === 2048 ? 64 : 32); i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      token += base64[seed >>> 26];
    }
    return token + '=';
  }
  register('opendkim-genkey', 'opendkim-genkey -s selector -d domain [-b 1024|2048] [-D directory] [-r]',
    'Préparer un fichier de clé et le TXT de publication simulés', (S, args) => {
      const { opts, domain, selector, owner } = dkimIdentity(args, 'opendkim-genkey',
        { '-d': 1, '-s': 1, '-D': 1, '-b': 1, '-r': 0 });
      const bits = Number(opts['-b'] || 2048);
      if (![1024, 2048].includes(bits)) return fail('opendkim-genkey: invalid key size (expected 1024 or 2048)');
      const dir = filePath(S, opts['-D'] || '.');
      if (!directories(S).has(dir)) return fail('opendkim-genkey: ' + dir + ': No such file or directory');
      const path = filePath(S, dir + '/' + selector);
      if (A.own(files(S), path + '.private') || A.own(files(S), path + '.txt'))
        return fail('opendkim-genkey: ' + path + ': output file already exists');
      // The fixture for the already signed M102 message is paired with this lab identity.
      const token = domain === A.bulk && selector === '2026' && bits === 2048 ?
        A.parseTags(A.key).p : keyFixture(owner, bits, S.L.seq + 1);
      const txt = 'v=DKIM1; k=rsa; ' + (opts['-r'] ? 's=email; ' : '') + 'p=' + token;
      files(S)[path + '.private'] = '-----BEGIN AURORA SIMULATED DKIM KEY-----\n' +
        'Domain: ' + domain + '\nSelector: ' + selector + '\nPublic-Token: ' + token +
        '\n-----END AURORA SIMULATED DKIM KEY-----\n';
      files(S)[path + '.txt'] = selector + '._domainkey\tIN\tTXT\t( "' + txt + '" ) ; ----- DKIM key ' +
        selector + ' for ' + domain + '\n';
      A.event(S.L, 'dkim-keygen', { domain, selector, bits });
      return answer();
    });
  register('opendkim-testkey', 'opendkim-testkey -d domain -s selector [-k keyfile] [-v|-vv|-vvv]',
    'Comparer le sélecteur publié et le fichier de clé du laboratoire', (S, args) => {
      const { opts, owner } = dkimIdentity(args, 'opendkim-testkey',
        { '-d': 1, '-s': 1, '-k': 1, '-v': 0, '-vv': 0, '-vvv': 0 });
      const response = query(S, owner, 'TXT');
      const keys = response.rows.map(row => A.parseTags(row.value)).filter(tags => tags?.v === 'DKIM1' || tags && A.own(tags, 'p'));
      const prefix = 'opendkim-testkey: ';
      const verbose = opts['-v'] || opts['-vv'] || opts['-vvv'];
      const lines = verbose ? [prefix + "checking key '" + owner + "'"] : [];
      let error = '';
      if (response.code === 'SERVFAIL') error = 'DNS query failed';
      else if (keys.length !== 1) error = keys.length ? 'multiple keys found' : 'key not found';
      else if (!keys[0].p) error = 'key revoked';
      else if (!/^[A-Za-z0-9+/]+={0,2}$/.test(keys[0].p)) error = 'key syntax error';
      else if (opts['-k']) {
        const fixture = read(S, opts['-k'], 'opendkim-testkey');
        const token = /^Public-Token: (\S+)$/m.exec(fixture)?.[1];
        if (!token) error = 'unable to load key';
        else if (keys[0].p !== token) error = 'keys do not match';
      }
      A.event(S.L, 'dkim-keycheck', { name: owner, status: error ? 'fail' : 'pass' });
      if (error) return fail(lines.concat(prefix + error).join('\n'));
      if (verbose && !response.validated) lines.push(prefix + 'key not secure');
      if (verbose) lines.push(prefix + 'key OK');
      return answer(lines.join('\n'));
    });

  const keyTable = '/etc/opendkim/KeyTable';
  const signingTable = '/etc/opendkim/SigningTable';
  register('systemctl', 'systemctl restart opendkim', 'Charger KeyTable et SigningTable dans OpenDKIM', (S, args) => {
    if (args.join(' ') !== 'restart opendkim') return fail('Usage: ' + commands.systemctl.usage);
    const entries = path => read(S, path, 'opendkim').split('\n').map(line => line.trim())
      .filter(line => line && !line.startsWith('#')).map(line => line.split(/\s+/));
    const keys = Object.fromEntries(entries(keyTable));
    const signing = Object.fromEntries(entries(signingTable));
    for (const [pattern, key] of Object.entries(signing)) {
      const [domain, selector, path] = (keys[key] || '').split(':');
      if (!domain || !selector || !path) return fail('opendkim: invalid key table entry for ' + pattern);
      const content = read(S, path, 'opendkim');
      if (!content.includes('Domain: ' + domain + '\nSelector: ' + selector + '\n'))
        return fail('opendkim: key identity mismatch for ' + key);
    }
    S.L.opendkim = { keys, signing };
    A.event(S.L, 'opendkim-restart', { keys: Object.keys(keys) });
    return answer();
  });
  const stsRoot = '/var/www/mta-sts.';
  const stsPath = '/.well-known/mta-sts.txt';

  register('curl', 'curl [-fIsSv] [-o file] https://mta-sts.domain/.well-known/mta-sts.txt',
    'Lire la politique MTA-STS publiée en HTTPS et son statut HTTP', (S, args) => {
      const flags = new Set();
      let destination = '', url = '';
      for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (/^-[fIsSv]+$/.test(arg)) for (const flag of arg.slice(1)) flags.add(flag);
        else if (arg === '-o') {
          destination = args[++i];
          if (!destination) return fail("curl: option -o: requires parameter");
        } else if (arg.startsWith('-')) return fail('curl: option ' + arg + ': is unknown');
        else if (!url) url = arg;
        else return fail('curl: only one URL may be requested in the laboratory');
      }
      if (!url) return fail('curl: no URL specified!');
      const match = /^https:\/\/mta-sts\.([a-z0-9.-]+)(\/[^\s]*)?$/i.exec(url);
      if (!match) return fail('curl: (6) Could not resolve host: ' + url.replace(/^https?:\/\//i, '').split('/')[0]);
      const domain = A.fqdn(match[1]);
      const policy = A.own(S.L.sts, domain) ? S.L.sts[domain] : null;
      if (!A.own(S.L.zones, domain)) return answer('curl: (6) Could not resolve host: mta-sts.' + domain, 6);
      if (!policy?.https) return answer('curl: (7) Failed to connect to mta-sts.' + domain + ' port 443: Could not connect to server', 7);
      const exists = match[2] === '/.well-known/mta-sts.txt';
      const status = exists ? '200 OK' : '404 Not Found';
      let body = exists ? ['version: STSv1', 'mode: ' + policy.mode, ...policy.mx.map(mx => 'mx: ' + mx),
        'max_age: ' + policy.maxAge, ''].join('\n') : '404 Not Found\n';
      A.event(S.L, 'sts-fetch', { domain, status: exists ? 200 : 404 });
      if (!exists && flags.has('f')) return answer('curl: (22) The requested URL returned error: 404', 22);
      const response = ['HTTP/1.1 ' + status, 'Content-Type: text/plain', 'Content-Length: ' + body.length, ''];
      const trace = flags.has('v') ? ['* Connected to mta-sts.' + domain + ' port 443',
        '* SSL connection using TLSv1.3', '> ' + (flags.has('I') ? 'HEAD ' : 'GET ') + (match[2] || '/') + ' HTTP/1.1',
        '> Host: mta-sts.' + domain, ...(!flags.has('I') ? response.map(header => '< ' + header) : [])] : [];
      if (flags.has('I')) body = response.join('\n');
      if (destination && destination !== '-') { writeFile(S, destination, body, 'curl'); body = ''; }
      return answer(trace.concat(body.trimEnd()).filter(Boolean).join('\n'));
    });

  function cloudCommand(name, service, parameters, run) {
    const usage = name + ' ' + Object.entries(parameters).map(([key, value]) => key + (value ? ' VALUE' : '')).join(' ');
    register(name, usage.trim(), 'Administrer le tenant Microsoft 365 de l’atelier', (S, args) => {
      if (!S[service]) return fail(name + ': connect to ' + service + ' first.');
      const { opts, rest } = optionPairs(args, parameters);
      if (rest.length) return fail('Usage: ' + usage);
      return run(S.L, opts);
    });
  }
  register('Connect-ExchangeOnline', 'Connect-ExchangeOnline', 'Ouvrir une session Exchange Online simulée', (S, args) => {
    if (args.length) return fail('Usage: Connect-ExchangeOnline');
    S.exchange = true;
    return answer('Connected to Exchange Online (tenant de l’atelier).');
  });
  register('Connect-IPPSSession', 'Connect-IPPSSession -EnableSearchOnlySession',
    'Ouvrir une session Purview eDiscovery simulée', (S, args) => {
      if (args.join(' ') !== '-EnableSearchOnlySession') return fail('Usage: Connect-IPPSSession -EnableSearchOnlySession');
      S.purview = true;
      return answer('Connected to Security & Compliance PowerShell (tenant de l’atelier).');
    });
  cloudCommand('Set-ArcConfig', 'exchange', { '-Identity': 1, '-ArcTrustedSealers': 1 }, (L, opts) => {
    const domains = opts['-ArcTrustedSealers']?.split(',').map(A.fqdn);
    if (opts['-Identity'] !== 'Default' || !domains?.every(A.validName)) return fail('Set-ArcConfig: invalid identity or sealer.');
    for (const domain of [...L.arcTrust]) if (!domains.includes(domain)) A.setTrust(L, domain, false);
    for (const domain of domains) if (!L.arcTrust.includes(domain)) A.setTrust(L, domain, true);
    return answer();
  });
  cloudCommand('Set-SafeAttachmentPolicy', 'exchange', { '-Identity': 1, '-Enable': 1, '-Action': 1 }, (L, opts) => {
    if (opts['-Identity'] !== 'Aurora' || !['$true', '$false'].includes(opts['-Enable']) || opts['-Action'] !== 'Block')
      return fail('Set-SafeAttachmentPolicy: expected the Aurora policy and -Action Block.');
    A.setSetting(L, 'sandbox', opts['-Enable'] === '$true');
    return answer();
  });
  cloudCommand('Set-SafeLinksPolicy', 'exchange', {
    '-Identity': 1, '-EnableSafeLinksForEmail': 1, '-DisableUrlRewrite': 1
  }, (L, opts) => {
    if (opts['-Identity'] !== 'Aurora' ||
        ![opts['-EnableSafeLinksForEmail'], opts['-DisableUrlRewrite']].every(value => ['$true', '$false'].includes(value)))
      return fail('Set-SafeLinksPolicy: expected the Aurora policy and Boolean parameters.');
    A.setSetting(L, 'rewrite', opts['-EnableSafeLinksForEmail'] === '$true' && opts['-DisableUrlRewrite'] === '$false');
    return answer();
  });
  cloudCommand('New-TransportRule', 'exchange', {
    '-Name': 1, '-Priority': 1, '-FromAddressMatchesPatterns': 1, '-SenderAddressLocation': 1, '-Quarantine': 1
  }, (L, opts) => {
    const pattern = /^@([a-z0-9-]+(?:\\\.[a-z0-9-]+)+)\$$/i.exec(opts['-FromAddressMatchesPatterns'] || '');
    if (!pattern || opts['-SenderAddressLocation'] !== 'Header' || opts['-Quarantine'] !== '$true' ||
        !opts['-Name'] || !/^\d+$/.test(opts['-Priority']))
      return fail('New-TransportRule: expected a From domain pattern ending in $ and the Quarantine action.');
    if (L.rules.some(rule => rule.label === opts['-Name'])) return fail('New-TransportRule: a rule with this name already exists.');
    const rule = A.saveRule(L, { label: opts['-Name'], priority: Number(opts['-Priority']),
      field: 'domain', value: pattern[1].replace(/\\\./g, '.'), action: 'quarantine' });
    return answer(rule.label + '\tEnforce\t' + rule.priority);
  });
  cloudCommand('New-TenantAllowBlockListItems', 'exchange', {
    '-ListType': 1, '-Block': 0, '-Entries': 1, '-NoExpiration': 0, '-Notes': 1
  }, (L, opts) => {
    const entries = opts['-Entries']?.split(',').map(value => value.trim().toLowerCase());
    const valid = value => A.validName(value) || /^[^\s@]+@[^\s@]+$/.test(value) && A.validName(A.mailDomain(value));
    if (opts['-ListType'] !== 'Sender' || !opts['-Block'] || !entries?.every(valid))
      return fail('New-TenantAllowBlockListItems: specify -ListType Sender -Block and sender entries.');
    const blocks = L.tenantSenderBlocks ??= {};
    for (const value of entries) {
      blocks[value] = { expires: opts['-NoExpiration'] ? null : L.time + 30 * 86400000, notes: opts['-Notes'] || '' };
      A.event(L, 'tenant-block', { value });
    }
    return answer(entries.join('\n'));
  });
  function cloudQuarantineId(message) {
    return '00000000-0000-4000-8000-' + message.id.slice(1).padStart(12, '0') + '\\' +
      '00000000-0000-4000-8000-000000000001';
  }
  cloudCommand('Get-QuarantineMessage', 'exchange', { '-RecipientAddress': 1 }, (L, opts) =>
    answer(['Identity\tRecipientAddress\tSubject', ...L.messages.filter(m => m.status === 'quarantined' &&
      !m.postfixHeld && (!opts['-RecipientAddress'] || m.to === opts['-RecipientAddress']))
      .map(m => [cloudQuarantineId(m), m.to, m.subject].join('\t'))].join('\n')));
  cloudCommand('Release-QuarantineMessage', 'exchange', { '-Identity': 1, '-ReleaseToAll': 0 }, (L, opts) => {
    const message = L.messages.find(m => m.status === 'quarantined' && !m.postfixHeld &&
      cloudQuarantineId(m) === opts['-Identity']);
    if (!message || !opts['-ReleaseToAll']) return fail('Release-QuarantineMessage: quarantine identity not found or recipients missing.');
    A.setStatus(L, message.id, 'delivered', 'Libération de la quarantaine Exchange Online par un administrateur.');
    return answer();
  });
  const complianceSearches = L => (L.complianceSearches ??= []);
  cloudCommand('New-ComplianceSearch', 'purview', {
    '-Name': 1, '-ExchangeLocation': 1, '-ContentMatchQuery': 1, '-Description': 1
  }, (L, opts) => {
    const name = opts['-Name'];
    const mailbox = opts['-ExchangeLocation'];
    const query = /^\(From:"([^"]+)"\) AND \(Subject:"([^"]+)"\)$/i.exec(opts['-ContentMatchQuery']);
    if (!name || !L.messages.some(m => m.to === mailbox) || !query)
      return fail('New-ComplianceSearch: specify a mailbox and a query combining From and Subject.');
    if (complianceSearches(L).some(search => search.name === name))
      return fail('New-ComplianceSearch: a search with this name already exists.');
    const [, from, subject] = query;
    complianceSearches(L).push({ name, mailbox, from, subject, description: opts['-Description'], status: 'NotStarted', ids: [] });
    return answer(name + '\tNotStarted');
  });
  function findSearch(L, name) { return complianceSearches(L).find(search => search.name === name); }
  cloudCommand('Start-ComplianceSearch', 'purview', { '-Identity': 1 }, (L, opts) => {
    const search = findSearch(L, opts['-Identity']);
    if (!search) return fail('Start-ComplianceSearch: search not found.');
    search.ids = L.messages.filter(m => m.status === 'delivered' && m.to === search.mailbox &&
      m.from.toLowerCase() === search.from.toLowerCase() && m.subject.toLowerCase().includes(search.subject.toLowerCase()))
      .map(m => m.id);
    search.status = 'Completed';
    search.reviewed = false;
    return answer();
  });
  cloudCommand('Get-ComplianceSearch', 'purview', { '-Identity': 1 }, (L, opts) => {
    const search = findSearch(L, opts['-Identity']);
    if (!search) return fail('Get-ComplianceSearch: search not found.');
    search.reviewed = search.status === 'Completed';
    return answer('Name\tStatus\tItems\n' + [search.name, search.status, search.ids.length].join('\t'));
  });
  cloudCommand('New-ComplianceSearchAction', 'purview', {
    '-SearchName': 1, '-Purge': 0, '-PurgeType': 1, '-Confirm:$false': 0
  }, (L, opts) => {
    const search = findSearch(L, opts['-SearchName']);
    if (!search?.reviewed || search.ids.length !== 1 || !opts['-Purge'] || opts['-PurgeType'] !== 'SoftDelete')
      return fail('New-ComplianceSearchAction: verify the completed single-item search before soft deletion in this exercise.');
    const message = A.getMessage(L, search.ids[0]);
    if (message.status !== 'delivered') return fail('New-ComplianceSearchAction: message is no longer in the mailbox.');
    A.setStatus(L, message.id, 'purged', search.description || 'SoftDelete eDiscovery – ' + search.name);
    A.event(L, 'compliance-purge', { search: search.name, ids: search.ids, type: 'SoftDelete' });
    return answer(search.name + '_Purge\tCompleted');
  });

  register('unzip', 'unzip -p ARCHIVE.zip [MEMBER]', 'Lire un XML du collecteur sans extraire l’archive', (S, args) => {
    const [mode, path, member] = args;
    if (mode !== '-p' || !path || args.length > 3) return fail('Usage: ' + commands.unzip.usage);
    const archive = S.L.mailArchives?.[filePath(S, path)];
    if (!archive) return answer('unzip: cannot find or open ' + path, 9);
    if (member && !A.own(archive, member)) return answer('caution: filename not matched: ' + member, 11);
    return answer(member ? archive[member] : Object.values(archive).join(''));
  });

  const emlDirectory = '/var/spool/mail';
  const baseDirectories = ['/', '/home', '/tmp', '/var', '/var/log', '/var/spool', emlDirectory,
    '/var/spool/dmarc', '/var/www', '/etc', '/etc/postfix', '/etc/opendkim', '/etc/opendkim/keys'];
  function messagePath(m) { return emlDirectory + '/' + m.id + '.eml'; }
  function fixtureMessage(L, path) {
    return L.messages.find(m => m.status !== 'purged' && messagePath(m) === path);
  }
  function allFilePaths(S) {
    return [...new Set([...Object.keys(files(S)), ...Object.keys(S.L.mailArchives || {}), '/etc/postfix/main.cf', '/var/log/mail.log',
      ...S.L.messages.filter(m => m.status !== 'purged').map(messagePath)])];
  }
  function directories(S) {
    const result = new Set([...baseDirectories, S.env.HOME]);
    for (const path of allFilePaths(S)) {
      for (let cursor = path.lastIndexOf('/'); cursor > 0; cursor = path.lastIndexOf('/', cursor - 1))
        result.add(path.slice(0, cursor));
    }
    for (const zone of Object.keys(S.L.zones)) {
      result.add(stsRoot + zone);
      result.add(stsRoot + zone + '/.well-known');
      result.add('/etc/opendkim/keys/' + zone);
    }
    return result;
  }
  function postfixLog(L, event) {
    const message = L.messages.find(m => m.id === event.id);
    const recipient = message ? 'to=<' + message.to + '>, ' : '';
    switch (event.kind) {
      case 'smtp-submit':
        return 'postfix/smtpd[1490]: ' + event.id + ': client=unknown[192.0.2.54]' +
          (event.secure ? ', tls=TLSv1.3' : '');
      case 'smtp-auth':
        return 'postfix/smtpd[1490]: ' + (event.accepted ? 'SASL authentication succeeded' : 'warning: SASL authentication failed') +
          ': mechanism=' + event.mechanism;
      case 'smtp-attempt':
        return 'postfix/smtp[1491]: ' + event.id + ': ' + recipient + 'relay=' + (event.host || 'none') +
          ', status=' + ({ delivered: 'sent', rejected: 'bounced', deferred: 'deferred' }[event.state] || event.state) +
          ' (SMTP ' + event.code + ')';
      case 'delivery':
      case 'disposition':
        return 'postfix/cleanup[1492]: ' + event.id + ': ' + recipient + 'status=' +
          (event.state === 'delivered' ? 'sent' : event.state) + (event.score == null ? '' : ', score=' + event.score);
      case 'postfix-queue':
        return 'postfix/postsuper[1493]: ' + event.id + ': ' + event.action;
      case 'postfix-flush':
        return 'postfix/qmgr[1483]: queue flush requested, messages=' + event.count;
      case 'postfix-reload':
        return 'postfix/master[1482]: reload -- version ' + postDefaults.mail_version + ', configuration /etc/postfix';
      case 'rule-write':
      case 'rule-delete':
        return 'aurora-filter[1494]: ' + event.kind + ' id=' + event.id;
      case 'tls-probe':
        return 'postfix/smtp[1491]: ' + event.host + ': ' + (event.starttls ? 'TLS connection established' : 'STARTTLS unavailable') +
          (event.failure ? ', policy=' + event.failure : '');
      default: return '';
    }
  }
  function mailLog(L) {
    const initial = [{ at: Date.UTC(2026, 11, 14, 8), text: 'postfix/master[1482]: daemon started -- version ' +
      postDefaults.mail_version + ', configuration /etc/postfix' }];
    return initial.concat(L.ev.map(event => ({ at: event.at, text: postfixLog(L, event) }))).filter(row => row.text)
      .map(row => {
        const d = new Date(row.at).toUTCString().split(' ');
        return [d[2], d[1].padStart(2, ' '), d[4], A.relay.split('.')[0], row.text].join(' ');
      }).join('\n') + '\n';
  }
  function writeFile(S, name, content, command) {
    const path = filePath(S, name);
    if (directories(S).has(path)) throw Error(command + ': ' + name + ': Is a directory');
    if (!directories(S).has(path.slice(0, path.lastIndexOf('/')) || '/'))
      throw Error(command + ': ' + name + ': No such file or directory');
    const zone = Object.keys(S.L.zones).find(domain => path === stsRoot + domain + stsPath);
    if (zone) {
      const fields = content.trim().split(/\r?\n/).map(line => /^([a-z_]+):\s*(\S+)\s*$/.exec(line));
      if (fields.some(field => !field)) throw Error('mta-sts.txt: invalid policy line');
      const values = name => fields.filter(field => field[1] === name).map(field => field[2]);
      const [version, mode, age] = ['version', 'mode', 'max_age'].map(name => {
        const items = values(name);
        if (items.length !== 1) throw Error('mta-sts.txt: expected exactly one ' + name);
        return items[0];
      });
      if (version !== 'STSv1' || !/^\d+$/.test(age)) throw Error('mta-sts.txt: invalid version or max_age');
      A.saveSTS(S.L, zone, { mode, maxAge: Number(age), mx: values('mx'), https: true });
    } else if ((path.startsWith('/etc/') && path !== keyTable && path !== signingTable && path !== '/etc/postfix/access') ||
        path.startsWith('/var/'))
      throw Error(command + ': ' + name + ': Permission denied');
    files(S)[path] = content;
  }
  register('less', 'less [-N] file|-', 'Lire un message, le journal ou stdin dans le terminal', (S, args, stdin) => {
    const numbers = args[0] === '-N';
    if (numbers) args.shift();
    if (args.length > 1 || !args.length && !stdin) return fail('Missing filename ("less --help" for help)');
    const content = args.length && args[0] !== '-' ? read(S, args[0], 'less') : stdin;
    const lines = content.replace(/\r?\n$/, '').split(/\r?\n/);
    const rendered = n => lines.slice(0, n).map((line, i) => (numbers ? String(i + 1).padStart(6) + '  ' : '') + line);
    // The host terminal supports line-oriented input, so page navigation uses Enter.
    if (lines.length <= 24) return answer(rendered(lines.length).join('\n'));
    const pages = [];
    const all = rendered(lines.length);
    for (let i = 0; i < all.length; i += 24) pages.push(all.slice(i, i + 24).join('\n'));
    S.pending = { kind: 'less', pages, index: 0 };
    return { ...answer(pages[0]), ask: ': ' };
  });
  function pageInput(S, pending, line) {
    if (line === 'q') { S.pending = null; return {}; }
    if (line === 'b') pending.index = Math.max(0, pending.index - 1);
    else if (!line || line === ' ' || line === 'f') pending.index = Math.min(pending.pages.length - 1, pending.index + 1);
    else return { out: 'Enter or f: next page, b: previous page, q: quit', ask: ': ' };
    return { out: pending.pages[pending.index], ask: pending.index === pending.pages.length - 1 ? '(END) ' : ': ' };
  }
  register('cp', 'cp source destination', 'Copier un message témoin avant d’en modifier le contenu', (S, args) => {
    if (args.length !== 2) return fail('cp: missing file operand or too many operands');
    const [source, target] = args;
    const path = filePath(S, target);
    const dest = directories(S).has(path) ? path + '/' + filePath(S, source).split('/').at(-1) : target;
    if (filePath(S, dest) === filePath(S, source)) return fail("cp: '" + source + "' and '" + dest + "' are the same file");
    writeFile(S, dest, read(S, source, 'cp'), 'cp');
    return answer();
  });
  register('tee', 'tee [-a] [file ...]', 'Afficher et conserver une sortie ou un rapport dans un fichier', (S, args, stdin) => {
    const append = args[0] === '-a';
    if (append) args.shift();
    for (const name of args) writeFile(S, name, (append ? files(S)[filePath(S, name)] || '' : '') + stdin, 'tee');
    return answer(stdin);
  });
  register('printf', 'printf format [argument ...]', 'Formater un texte, des tabulations ou des fins de ligne', (S, args) => {
    const format = args.shift();
    if (format === undefined) return fail('printf: usage: printf format [arguments]');
    const escape = value => String(value).replace(/\\([nrt\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', '\\': '\\' })[c]);
    const chunks = [];
    let i = 0;
    do {
      const start = i;
      const chunk = escape(format).replace(/%([%sdb]|.)/g, (token, spec) => {
        if (spec === '%') return '%';
        if (!'sdb'.includes(spec)) throw Error('printf: ' + token + ': invalid format character');
        const value = args[i++] ?? '';
        if (spec === 'b') return escape(value);
        if (spec === 'd') {
          if (value && !/^[+-]?\d+$/.test(value)) throw Error('printf: ' + value + ': invalid number');
          return String(Number(value));
        }
        return value;
      });
      chunks.push(chunk);
      if (i === start) break;
    } while (i < args.length);
    return { ...answer(chunks.join('')), literal: true };
  });
  register('getent', 'getent hosts|ahosts name ...', 'Résoudre des hôtes via la vue DNS du système', (S, args) => {
    const [mode, ...names] = args;
    if (!['hosts', 'ahosts'].includes(mode) || !names.length) return answer('Try getent hosts NAME or getent ahosts NAME.', 2);
    const lines = [];
    let missing = false;
    for (const target of names) {
      const reversed = A.reverseName(target);
      const rows = reversed ? query(S, reversed, 'PTR').rows :
        (mode === 'ahosts' ? ['A', 'AAAA'] : ['AAAA', 'A']).flatMap(type => query(S, target, type).rows);
      if (!rows.length) missing = true;
      if (reversed) for (const row of rows) lines.push(target.padEnd(16) + row.value);
      else if (mode === 'hosts') lines.push(rows[0] ? rows[0].value.padEnd(16) + rows[0].name : '');
      else for (const row of rows) for (const socket of ['STREAM', 'DGRAM', 'RAW'])
        lines.push(row.value.padEnd(16) + socket.padEnd(8) + (socket === 'STREAM' ? row.name : ''));
    }
    return answer(lines.filter(Boolean).join('\n'), missing ? 2 : 0);
  });

  register('echo', 'echo [-n] [texte]', 'Afficher du texte', (S, args) => {
    const literal = args[0] === '-n';
    return { ...answer((literal ? args.slice(1) : args).join(' ')), literal };
  });
  register('true', 'true', 'Retourner le code 0', () => answer());
  register('false', 'false', 'Retourner le code 1', () => fail(''));
  register('pwd', 'pwd', 'Afficher le dossier courant', S => answer(S.cwd));
  register('whoami', 'whoami', 'Afficher l’utilisateur de la session', S => answer(S.env.USER));
  register('hostname', 'hostname', 'Afficher le nom de la station', S => answer(S.name));
  register('date', 'date', 'Afficher l’heure du laboratoire', S => answer(new Date(S.L.time).toUTCString()));
  register('clear', 'clear', 'Effacer l’écran', () => ({ ...answer(), clear: true }));
  register('cd', 'cd [dossier]', 'Changer de dossier simulé', (S, args) => {
    const path = filePath(S, args[0] || S.env.HOME);
    if (!directories(S).has(path)) return fail('bash: cd: ' + path + ': No such file or directory');
    S.cwd = path;
    return answer();
  });
  register('cat', 'cat [fichier …]', 'Lire un fichier ou l’entrée standard', (S, args, stdin) =>
    answer(args.length ? args.map(arg => arg === '-' ? stdin : read(S, arg)).join('\n') : stdin));
  register('ls', 'ls [dossier]', 'Lister les fichiers et dossiers simulés', (S, args) => {
    const path = filePath(S, args[0] || S.cwd);
    const root = path === '/' ? path : path + '/';
    const children = [...allFilePaths(S), ...directories(S)]
      .filter(p => p !== path && p.startsWith(root)).map(p => p.slice(root.length).split('/')[0]);
    return children.length ? answer([...new Set(children)].sort().join('  ')) : answer();
  });
  register('grep', 'grep [-E|-F] [-i] [-v] [-n] motif [fichier]', 'Filtrer les lignes d’une sortie', (S, args, stdin) => {
    const flags = new Set();
    while (/^-[EivFn]+$/.test(args[0] || '')) for (const f of args.shift().slice(1)) flags.add(f);
    if (args[0] === '--') args.shift();
    const [pattern, name] = args;
    if (pattern === undefined || args.length > 2) return fail('Usage: ' + commands.grep.usage);
    const safe = flags.has('F') ? pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pattern;
    if (safe.length > 200) return fail('grep: pattern too long');
    let expression;
    try { expression = new RegExp(safe, flags.has('i') ? 'i' : ''); }
    catch (_) { return answer('grep: Invalid regular expression', 2); }
    const input = name && name !== '-' ? read(S, name, 'grep') : stdin;
    const lines = (input ? input.replace(/\r?\n$/, '').split(/\r?\n/) : []).flatMap((line, i) =>
      expression.test(line) !== flags.has('v') ? [(flags.has('n') ? i + 1 + ':' : '') + line] : []);
    return answer(lines.join('\n'), lines.length ? 0 : 1);
  });
  for (const name of ['head', 'tail']) register(name, name + ' [-n N] [fichier]', 'Limiter l’affichage aux lignes demandées', (S, args, stdin) => {
    let n = 10;
    if (args[0] === '-n') { args.shift(); n = Number(args.shift()); }
    else if (/^-\d+$/.test(args[0] || '')) n = Number(args.shift().slice(1));
    if (!Number.isInteger(n) || n < 0) return fail(name + ': invalid number of lines');
    if (args.length > 1) return fail('Usage: ' + commands[name].usage);
    const lines = (args.length && args[0] !== '-' ? read(S, args[0], name) : stdin).replace(/\r?\n$/, '').split(/\r?\n/);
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
    let ask;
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
      ask = result.ask;
      const errorStream = !merged && (result.code === 127 || result.code && /^(?:bash:|cat:|grep:|unknown option:)/.test(result.out));
      previous = errorStream ? '' : result.out ? result.out + (result.literal || result.out.endsWith('\n') ? '' : '\n') : '';
      if (destination) {
        const path = filePath(S, destination.target);
        try {
          if (path !== '/dev/null') writeFile(S, path, (destination.op === '>>' ? files(S)[path] || '' : '') + previous, 'bash');
        } catch (error) {
          S.code = 1;
          output.push(error.message);
        }
      }
      if ((errorStream || !piped && !destination) && result.out) output.push(result.out);
      if (ask) break;
    }
    return { out: output.join('\n'), clear, ...(ask ? { ask } : {}) };
  }

  function session(L, name) {
    if (!A.own(L.R, name)) L.R[name] = { out: [], files: {} };
    L.R[name].files ??= {};
    return { L, name, env: Object.assign(Object.create(null), { USER: 'quentin', HOME: '/home/quentin', DOMAIN: A.domain }),
      cwd: '/home/quentin', code: 0, history: [], pending: null };
  }
  function exec(S, line) {
    line = String(line);
    if (S.pending) {
      const pending = S.pending;
      if (pending.kind === 'smtp') return smtpDialogue(S, pending, line);
      if (pending.kind === 'nsupdate') {
        const result = nsupdateInput(S, pending, line);
        S.code = result.code;
        return { out: result.out, ...(S.pending ? { ask: '> ' } : {}) };
      }
      if (pending.kind === 'less') return pageInput(S, pending, line);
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
    dig: ['-x', '-t', '-q', '+short', '+noall', '+answer', '+authority', '+question', '+dnssec', '+cdflag',
      '+tcp', '+trace', '+norecurse', ...Object.keys(dnsServers).map(server => '@' + server), ...dnsTypes],
    host: ['-t', '-a', '-v', '-T'],
    nslookup: dnsTypes.map(type => '-type=' + type),
    openssl: ['s_client', 'x509', 'pkey', 'dgst', '-pubkey', '-pubin', '-outform', '-sha256', '-starttls', '-connect', '-servername', '-verify_hostname', '-showcerts', '-brief',
      '-verify_return_error', '-tls1_2', '-tls1_3'],
    swaks: ['--to', '--from', '--server', '--tls', '--tls-optional', '--quit-after', '--ehlo', '--port',
      '--auth', '--auth-user', '--auth-password', '--header', '--data'],
    nc: ['-v', '-z', '-vz', '-w'],
    curl: ['-f', '-I', '-s', '-S', '-v', '-o'],
    mailctl: ['replay', 'report', 'aggregate', 'probe', 'dnssec'],
    rndc: ['-s', 'resolver.aurora.local', 'flush', 'flushname'],
    spfquery: ['--scope', 'mfrom', '--identity', '--ip-address'],
    postmap: ['-q', 'hash:'],
    postcat: ['-q', '-b', '-e', '-h'],
    postqueue: ['-p', '-j', '-f', '-i', '-s'],
    postsuper: ['-d', '-h', '-H', 'ALL'],
    postconf: ['-n', '-d', '-h', '-e', '-X', ...Object.keys(postDefaults)],
    postfix: ['check', 'reload', 'status'],
    'opendkim-genkey': ['-s', '-d', '-D', '-b', '-r'],
    'opendkim-testkey': ['-s', '-d', '-k', '-v', '-vv', '-vvv'],
    less: ['-N'],
    grep: ['-E', '-i', '-v', '-F', '-n'],
    head: ['-n'],
    tail: ['-n'],
    getent: ['hosts', 'ahosts'],
    tee: ['-a']
  };
  function pathCandidates(S, prefix, dirsOnly = false) {
    const slash = prefix.lastIndexOf('/') + 1;
    const head = prefix.slice(0, slash);
    const dir = filePath(S, head || '.');
    const potential = dirsOnly ? [...directories(S)] : [...directories(S), ...allFilePaths(S)];
    return potential.flatMap(path => {
      if (path === dir || path.slice(0, path.lastIndexOf('/')) !== (dir === '/' ? '' : dir)) return [];
      return [head + path.split('/').at(-1) + (directories(S).has(path) ? '/' : '')];
    });
  }
  function completionPool(S, args, prefix, redirect) {
    const [command, sub] = args;
    const previous = args.at(-1);
    const L = S.L;
    const hosts = Object.keys(L.hosts);
    const zones = Object.keys(L.zones);
    const domains = [...zones, ...L.records.map(row => row.name),
      ...zones.flatMap(zone => ['_dmarc.', '_mta-sts.', '_smtp._tls.'].map(label => label + zone)),
      ...hosts.map(host => '_25._tcp.' + host)];
    if (redirect) return pathCandidates(S, prefix);
    if (!command || command === 'help') return Object.keys(commands);
    const special = {
      '--server': hosts, '-servername': hosts, '-verify_hostname': hosts, '-starttls': ['smtp'],
      '-connect': hosts.flatMap(host => [host + ':25', ...(host === A.relay ? [host + ':587'] : [])]),
      '--quit-after': ['CONNECT', 'BANNER', 'EHLO', 'TLS', 'AUTH', 'MAIL', 'RCPT'],
      '--auth': ['PLAIN', 'LOGIN'], '--port': ['25', '587'],
      '--to': L.messages.map(m => m.to), '--from': [...L.messages.map(m => m.envelope), '<>']
    };
    if (A.own(special, previous)) return special[previous];
    if (previous === '-t' && ['dig', 'host'].includes(command)) return dnsTypes;
    if (previous === '-x' && command === 'dig') return L.records.filter(r => ['A', 'AAAA'].includes(r.type)).map(r => r.value);
    if (command.startsWith('opendkim-')) {
      if (previous === '-d') return zones;
      if (previous === '-s') return L.records.filter(r => r.name.includes('._domainkey.')).map(r => r.name.split('._domainkey.')[0]);
      if (previous === '-b') return ['1024', '2048'];
    }
    if (command === 'postmap' && prefix.startsWith('hash:'))
      return pathCandidates(S, prefix.slice(5)).map(path => 'hash:' + path);
    const pool = [...(options[command] || [])];
    if (['dig', 'host', 'nslookup', 'getent', 'rndc'].includes(command)) pool.push(...domains);
    if (['telnet', 'nc'].includes(command)) pool.push(...hosts, '25');
    if (command === 'curl') pool.push(...zones.map(z => 'https://mta-sts.' + z + '/.well-known/mta-sts.txt'));
    if (['postcat', 'postqueue', 'postsuper', 'mailctl'].includes(command)) pool.push(...L.messages.map(m => m.id));
    if (['cat', 'less', 'grep', 'head', 'tail', 'ls', 'cd', 'cp', 'tee', 'sort', 'wc', 'unzip'].includes(command) ||
        ['-k', '-D', '-o', '-in'].includes(previous))
      pool.push(...pathCandidates(S, prefix, command === 'cd' || previous === '-D'));
    return pool;
  }
  function complete(S, line) {
    if (S.pending?.kind === 'nsupdate') {
      const prefix = /\S*$/.exec(line)[0];
      const start = line.slice(0, line.length - prefix.length);
      const pool = start === 'server ' ? [authoritativeServer] :
        start === 'zone ' ? Object.keys(S.L.zones).map(fq) :
        start === 'update ' ? ['add', 'delete'] :
        start ? [] : ['server', 'zone', 'update', 'send', 'quit'];
      const matches = pool.filter(value => value.startsWith(prefix));
      return matches.length === 1 ? start + matches[0] + ' ' : null;
    }
    if (S.pending?.kind === 'smtp' && S.pending.connection.data === null) {
      const verb = line.toUpperCase();
      const names = ['EHLO', 'HELO', 'MAIL FROM:', 'RCPT TO:', 'DATA', 'RSET', 'NOOP', 'STARTTLS', 'QUIT'];
      const matches = names.filter(name => name.startsWith(verb));
      return matches.length === 1 ? matches[0] + (matches[0].endsWith(':') ? '' : ' ') : null;
    }
    if (S.pending) return null;
    const prefix = /[^\s|;&<>]*$/.exec(line)[0];
    const start = line.slice(0, line.length - prefix.length);
    let parsed;
    try { parsed = tokenize(start, S); }
    catch (_) { return null; }
    const args = [];
    let redirect = false;
    for (const token of parsed) {
      if (['|', ';', '&&', '||'].includes(token.op)) { args.length = 0; redirect = false; }
      else if (['<', '>', '>>'].includes(token.op)) redirect = true;
      else if (!token.op && redirect) redirect = false;
      else if (!token.op) args.push(token.value);
    }
    const hits = [...new Set(completionPool(S, args, prefix, redirect).filter(value => value.startsWith(prefix)))].sort();
    if (hits.length === 1) return start + hits[0] + (hits[0].endsWith('/') ? '' : ' ');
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
    classify: line => /(?:^\*\*\* Error|error|NXDOMAIN|SERVFAIL|permerror|rejected|^[45]\d{2}[ -]|^<\*\*)/i.test(line) ? 'err' :
      /(?:status: NOERROR|Verify return code: 0|^<[-~] 250|^2\d{2}[ -]|\bpass\b)/.test(line) ? 'okk' :
        /^;;|^===/.test(line) ? 'sys' : null,
    tabInfo: L => ({ ok: true, label: L.messages.filter(m => m.status === 'queued').length + ' en file' }),
    consoles: L => A.consoles ? A.consoles(L) : []
  };
})(typeof window !== 'undefined' ? window : globalThis);
