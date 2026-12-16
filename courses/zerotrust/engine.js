(function (G) {
'use strict';

const Z = G.ZT;
const { byId, instant, required, label } = Z;
const commands = new Map();
const result = (out = '', code = 0) => ({ out: String(out), code });
const add = (name, usage, help, fn) => commands.set(name, { usage, help, fn });
const device = S => byId(S.L.devices, S.host);
const text = data => JSON.stringify(data, null, 2);
const yes = value => value ? 'yes' : 'no';

const portal = 'acces.aurora-sport.fr';
const edgeIP = '192.0.2.42';
const resolverIP = '192.0.2.53';
const originIPs = { 'tickets01.aurora.local': '10.30.10.21', 'atelier01.aurora.local': '10.30.10.22' };
const workloadIPs = { billetterie: '10.30.10.21', maintenance: '10.30.10.22',
  'tickets-db': '10.30.20.21', mon01: '10.30.30.21', sauvegarde: '10.30.30.22' };
const connector = S => byId(S.L.connectors, S.host);
const workload = S => Object.hasOwn(workloadIPs, S.host);
const nodeIP = S => workloadIPs[S.host] ?? (S.host === 'fw-sta01' ? '10.30.0.1' : null) ?? (connector(S) ? '10.30.0.' + (10 + Number(S.host.slice(-2))) : '192.0.2.20');

function probe(S, host) {
  if (device(S)) return Z.dnsProbe(S.L, S.host, host);
  const address = connector(S) ? originIPs[host] : workloadIPs[host];
  return { address, status: address ? 'NOERROR' : 'NXDOMAIN' };
}

function parse(line, S) {
  const tokens = [];
  let word = '';
  let started = false;
  let quote = '';
  const push = () => {
    if (started) tokens.push({ type: 'word', value: word });
    started = false;
    word = '';
  };
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '\\' && quote !== "'") {
      required(i + 1 < line.length, 'syntax error: trailing backslash');
      word += line[++i];
      started = true;
      continue;
    }
    if (quote && char === quote) { quote = ''; continue; }
    if (!quote && (char === "'" || char === '"')) { quote = char; started = true; continue; }
    if (char === '$' && quote !== "'") {
      const match = /^(?:\?|[A-Za-z_][A-Za-z_0-9]*)/.exec(line.slice(i + 1));
      if (match) {
        word += match[0] === '?' ? S.code : S.env[match[0]] ?? '';
        started = true;
        i += match[0].length;
        continue;
      }
    }
    if (!quote && char === '#' && !started) break;
    if (!quote && /\s/.test(char)) { push(); continue; }
    if (!quote) {
      const operator = /^(2>&1|&&|\|\||>>|<<|[|;>])/.exec(line.slice(i));
      if (operator) {
        push();
        tokens.push({ type: 'operator', value: operator[0] });
        i += operator[0].length - 1;
        continue;
      }
    }
    started = true;
    word += char;
  }
  required(!quote, 'syntax error: unterminated quote');
  push();
  return tokens;
}

function segments(tokens) {
  const parts = [];
  let command = { argv: [], next: null, target: null, append: false, heredoc: null, merge: false };
  for (let i = 0; i < tokens.length; i++) {
    const { type, value } = tokens[i];
    if (type === 'word') { command.argv.push(value); continue; }
    if (value === '2>&1') { command.merge = true; continue; }
    if (['>', '>>', '<<'].includes(value)) {
      const operand = tokens[++i];
      required(operand?.type === 'word' && operand.value, 'syntax error: missing redirection operand');
      if (value === '<<') command.heredoc = operand.value;
      else { command.target = operand.value; command.append = value === '>>'; }
      continue;
    }
    required(command.argv.length, 'syntax error near ' + value);
    command.next = value;
    parts.push(command);
    command = { argv: [], next: null, target: null, append: false, heredoc: null, merge: false };
  }
  if (command.argv.length) parts.push(command);
  else required(!parts.length || parts.at(-1).next === ';', 'syntax error: missing command');
  return parts;
}

function resolve(S, path) {
  const input = path === '~' || path.startsWith('~/') ? S.env.HOME + path.slice(1) : path;
  const stack = [];
  for (const part of (input.startsWith('/') ? input : S.cwd + '/' + input).split('/')) {
    if (part === '..') stack.pop();
    else if (part && part !== '.') stack.push(part);
  }
  return '/' + stack.join('/');
}

function read(S, path) {
  const file = resolve(S, path);
  if (file === '/etc/resolv.conf') {
    return 'nameserver 127.0.0.53\noptions edns0 trust-ad';
  }
  if (file === '/etc/os-release') return 'NAME="Ubuntu"\nVERSION="24.04 LTS (Noble Numbat)"\nID=ubuntu\nVERSION_ID="24.04"';
  if (file === '/etc/ztna/agent.conf') {
    return 'portal=acces.aurora-sport.fr\nmode=application\nsite=' + device(S).context;
  }
  required(Object.hasOwn(S.files, file), 'No such file or directory: ' + path);
  return S.files[file];
}

function parent(path) {
  return path.slice(0, path.lastIndexOf('/')) || '/';
}

function write(S, file, out, append) {
  const path = resolve(S, file);
  required(S.dirs.includes(parent(path)), 'No such file or directory: ' + parent(path));
  required(path.startsWith(S.env.HOME + '/') || path.startsWith('/tmp/'), 'Permission denied: ' + path);
  required(!S.dirs.includes(path), 'Is a directory: ' + path);
  S.files[path] = (append && Object.hasOwn(S.files, path) ? S.files[path] : '') + (out ? out + '\n' : '');
  S.L.rev++;
}

function stdinOrFiles(S, argv, input) {
  return argv.length ? argv.map(path => path === '-' ? input : read(S, path)).join('\n') : input;
}

function one(args, usage) {
  required(args.length === 1, 'usage: ' + usage);
  return args[0];
}

function takeFlags(argv, spec) {
  const args = [];
  const flags = {};
  let end = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!end && arg === '--') { end = true; continue; }
    if (!end && arg.startsWith('-') && arg !== '-') {
      required(Object.hasOwn(spec, arg), 'unknown option: ' + arg);
      if (spec[arg]) required(i + 1 < argv.length, 'option requires an argument: ' + arg);
      flags[arg] = spec[arg] ? argv[++i] : true;
    } else args.push(arg);
  }
  return { args, flags };
}

function integer(raw, min, max, name) {
  const value = Number(raw);
  required(/^\d+$/.test(String(raw)) && value >= min && value <= max, name + ': invalid value');
  return value;
}

function status(S) {
  const item = device(S);
  return {
    device: item.id, user: item.user, agent: item.agent ? 'running' : 'stopped',
    portal: 'acces.aurora-sport.fr', network: item.internet ? 'online' : 'offline',
    dns: item.dns ? 'healthy' : 'unreachable', context: item.context,
    posture: Z.posture(S.L, item).state,
    mfa: Z.clockStatus(S.L, item, item.user) ? instant(item.mfaUntil) : 'none',
    revision: S.L.version
  };
}
const pairs = data => Object.entries(data).map(([key, value]) => key.padEnd(12) + value).join('\n');

add('help', 'help [commande]', 'Aide du terminal et du client ZTNA.', (_, args) => {
  if (!args.length) return [...commands].map(([key, item]) => key.padEnd(14) + item.help).join('\n');
  const item = commands.get(one(args, 'help [commande]'));
  required(item, 'commande inconnue');
  return item.usage + '\n' + item.help;
});
add('clear', 'clear', 'Effacer l’écran.', () => ({ clear: true, code: 0 }));
add('pwd', 'pwd', 'Afficher le répertoire courant.', S => S.cwd);
add('whoami', 'whoami', 'Afficher l’identité locale.', S => S.user);
add('hostname', 'hostname', 'Afficher le nom du poste.', S => S.host);
add('date', 'date [-u]', 'Afficher l’heure simulée en UTC.', (S, argv) => {
  takeFlags(argv, { '-u': false });
  return instant(S.L.now);
});
add('id', 'id', 'Afficher l’identité et les groupes connus.', S => {
  const user = byId(S.L.users, device(S).user);
  return 'uid=1000(' + user.id + ') groups=' + user.groups.join(',');
});
add('env', 'env', 'Afficher l’environnement du shell.', S => pairs(S.env));
add('export', 'export NOM=valeur', 'Définir une variable locale au terminal.', (S, argv) => {
  const assignment = one(argv, 'export NOM=valeur');
  const match = /^([a-zA-Z_]\w*)=(.*)$/.exec(assignment);
  required(match && !['HOME', 'USER', 'HOSTNAME'].includes(match[1]), 'export: variable invalide ou protégée');
  S.env[match[1]] = match[2];
  S.L.rev++;
});
add('cd', 'cd [répertoire]', 'Changer de répertoire.', (S, argv) => {
  const dest = resolve(S, argv.length ? one(argv, 'cd [répertoire]') : S.env.HOME);
  required(S.dirs.includes(dest), 'cd: ' + dest + ': No such file or directory');
  S.cwd = dest;
  S.L.R[S.host].cwd = dest;
  S.L.rev++;
});
add('ls', 'ls [-a] [répertoire]', 'Lister les fichiers et dossiers du poste.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-a': false, '-l': false });
  const dir = resolve(S, args.length ? one(args, 'ls [répertoire]') : '.');
  const files = ['/etc/resolv.conf', '/etc/ztna/agent.conf', ...Object.keys(S.files)];
  if (files.includes(dir)) return dir.slice(dir.lastIndexOf('/') + 1);
  required(S.dirs.includes(dir), 'ls: cannot access ' + dir + ': No such file or directory');
  const entries = [...files, ...S.dirs.filter(item => item !== '/')].filter(item => parent(item) === dir).sort();
  return entries.filter(item => flags['-a'] || !item.slice(item.lastIndexOf('/') + 1).startsWith('.'))
    .map(item => (flags['-l'] ? (S.dirs.includes(item) ? 'drwxr-xr-x ' : '-rw-r--r-- ') : '') + item.slice(item.lastIndexOf('/') + 1)).join('\n');
});
add('mkdir', 'mkdir [-p] répertoire', 'Créer un dossier de diagnostic.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-p': false });
  const destination = resolve(S, one(args, 'mkdir [-p] répertoire'));
  required(destination.startsWith(S.env.HOME + '/') || destination.startsWith('/tmp/'), 'mkdir: Permission denied');
  const dirs = [...S.dirs];
  if (flags['-p']) {
    const missing = [];
    for (let path = destination; !dirs.includes(path); path = parent(path)) missing.unshift(path);
    required(!missing.some(path => Object.hasOwn(S.files, path)), 'mkdir: Not a directory');
    dirs.push(...missing);
  } else {
    required(dirs.includes(parent(destination)), 'mkdir: No such file or directory');
    required(!Object.hasOwn(S.files, destination) && !dirs.includes(destination), 'mkdir: File exists');
    dirs.push(destination);
  }
  S.dirs.splice(0, S.dirs.length, ...dirs);
  S.L.rev++;
});
add('echo', 'echo [texte…]', 'Écrire une ligne.', (_, argv) => argv.join(' '));
add('printf', 'printf format [valeur…]', 'Formater %s et les nouvelles lignes.', (_, argv) => {
  let index = 1;
  return String(argv[0] ?? '').replace(/%s|%%|\\n|\\t/g, part => (
    part === '%s' ? argv[index++] ?? '' : ({ '%%': '%', '\\n': '\n', '\\t': '\t' })[part]
  ));
});
add('cat', 'cat [fichier…]', 'Lire un fichier ou l’entrée.', stdinOrFiles);
add('tee', 'tee [-a] fichier', 'Copier l’entrée vers un fichier et l’écran.', (S, argv, input) => {
  const { args, flags } = takeFlags(argv, { '-a': false });
  write(S, one(args, 'tee [-a] fichier'), input, flags['-a']);
  return input;
});
add('grep', 'grep [-inFv] motif [fichier…]', 'Filtrer les lignes.', (S, argv, input) => {
  const args = argv.flatMap(arg => /^-[inFv]{2,}$/.test(arg) ? arg.slice(1).split('').map(char => '-' + char) : [arg]);
  const parsed = takeFlags(args, { '-i': false, '-n': false, '-F': false, '-v': false });
  required(parsed.args.length, 'usage: grep [options] motif [fichier]');
  const [pattern, ...files] = parsed.args;
  const flags = parsed.flags;
  const expression = flags['-F'] ? null : new RegExp(pattern, flags['-i'] ? 'i' : '');
  const literal = flags['-i'] ? pattern.toLowerCase() : pattern;
  const source = stdinOrFiles(S, files, input);
  const hits = source.replace(/\n$/, '').split('\n').flatMap((line, index) => {
    if (!source) return [];
    const match = expression ? expression.test(line) : (flags['-i'] ? line.toLowerCase() : line).includes(literal);
    return match === !!flags['-v'] ? [] : [(flags['-n'] ? (index + 1) + ':' : '') + line];
  });
  return result(hits.join('\n'), hits.length ? 0 : 1);
});
for (const name of ['head', 'tail']) {
  add(name, name + ' [-n nombre] [fichier…]', 'Afficher une partie des lignes.', (S, argv, input) => {
    const { args, flags } = takeFlags(argv, { '-n': true });
    const data = stdinOrFiles(S, args, input);
    if (!data) return '';
    const n = flags['-n'] === undefined ? 10 : integer(flags['-n'], 0, 1000, name);
    const lines = data.replace(/\n$/, '').split('\n');
    return (name === 'head' ? lines.slice(0, n) : lines.slice(Math.max(0, lines.length - n))).join('\n');
  });
}
add('wc', 'wc [-l|-w|-c] [fichier…]', 'Compter les lignes, mots ou octets.', (S, argv, input) => {
  const { args, flags } = takeFlags(argv, { '-l': false, '-w': false, '-c': false });
  const data = stdinOrFiles(S, args, input);
  const lines = (data.match(/\n/g) ?? []).length;
  const words = data.trim() ? data.trim().split(/\s+/).length : 0;
  const bytes = encodeURIComponent(data).replace(/%[\dA-F]{2}/g, '.').length;
  return [lines, words, bytes].filter((_, index) => !Object.keys(flags).length || flags[['-l', '-w', '-c'][index]]).join(' ');
});
add('sort', 'sort [-r] [-u] [fichier…]', 'Trier les lignes.', (S, argv, input) => {
  const { args, flags } = takeFlags(argv, { '-r': false, '-u': false });
  const data = stdinOrFiles(S, args, input);
  if (!data) return '';
  const lines = data.replace(/\n$/, '').split('\n').sort((a, b) => a.localeCompare(b, 'fr'));
  if (flags['-r']) lines.reverse();
  return (flags['-u'] ? [...new Set(lines)] : lines).join('\n');
});
add('uniq', 'uniq [-c] [fichier]', 'Fusionner les doublons adjacents.', (S, argv, input) => {
  const { args, flags } = takeFlags(argv, { '-c': false });
  const data = stdinOrFiles(S, args, input);
  if (!data) return '';
  const rows = [];
  for (const line of data.replace(/\n$/, '').split('\n')) {
    if (rows.at(-1)?.line === line) rows.at(-1).count++;
    else rows.push({ line, count: 1 });
  }
  return rows.map(row => flags['-c'] ? String(row.count).padStart(7) + ' ' + row.line : row.line).join('\n');
});
add('ip', 'ip addr|link|route [show] | ip route replace ADRESSE/32 via 10.30.0.1 dev eth0', 'Voir les interfaces et gérer les routes du connecteur.', (S, argv) => {
  const [object, verb, prefix, via, gateway, dev, iface] = argv;
  const node = connector(S);
  if (object === 'route' && verb === 'replace') {
    required(argv.length === 7 && via === 'via' && gateway === '10.30.0.1' && dev === 'dev' && iface === 'eth0',
      'Error: expected a host route via 10.30.0.1 dev eth0');
    required(S.root, 'RTNETLINK answers: Operation not permitted');
    const app = S.L.active.apps.find(item => originIPs[item.origin] && originIPs[item.origin] + '/32' === prefix);
    required(node && app?.pool === node.pool, 'RTNETLINK answers: Network is unreachable');
    Z.updateConnector(S.L, S.host, { reachable: [...node.reachable, app.id] });
    return '';
  }
  required(argv.length <= 2 && (!verb || verb === 'show'), 'usage: ip addr|link|route [show]');
  const up = device(S)?.internet ?? true;
  if (object === 'route') {
    if (node) return ['10.30.0.0/24 dev eth0 proto kernel scope link src ' + nodeIP(S),
      ...S.L.active.apps.filter(item => node.reachable.includes(item.id) && originIPs[item.origin])
        .map(item => originIPs[item.origin] + ' via 10.30.0.1 dev eth0')].join('\n');
    const subnet = nodeIP(S).replace(/\.\d+$/, '.0/24');
    return [up && 'default via ' + subnet.replace(/0\/24$/, '1') + ' dev eth0',
      subnet + ' dev eth0 scope link' + (up ? '' : ' linkdown')].filter(Boolean).join('\n');
  }
  if (object === 'link') return '1: lo: <LOOPBACK,UP>\n2: eth0: <BROADCAST,' + (up ? 'UP' : 'NO-CARRIER') + '>';
  required(['addr', 'address'].includes(object), 'Object "' + object + '" is unknown');
  return '1: lo    inet 127.0.0.1/8\n2: eth0  inet ' + nodeIP(S) + '/24 ' + (up ? 'scope global' : 'linkdown');
});
add('resolvectl', 'resolvectl status | query NOM | dns eth0 ADRESSE | domain eth0 ~DOMAINE', 'Contrôler le résolveur et les domaines de routage DNS.', (S, argv) => {
  const [verb, link, value] = argv;
  const endpoint = device(S);
  required(endpoint, 'Failed to connect to bus: No such file or directory');
  const dns = S.L.R[S.host].resolver ?? { address: endpoint.dns ? resolverIP : '', domain: '~aurora-sport.fr' };
  if (verb === 'status' && argv.length === 1) return 'Link 2 (eth0)\n    Current Scopes: DNS\n       DNS Servers: ' +
    (endpoint.dns ? resolverIP : dns.address || '—') + '\n        DNS Domain: ' + dns.domain;
  if (verb === 'query' && argv.length === 2) {
    const answer = probe(S, link);
    return answer.address ? link + ': ' + answer.address + ' -- link: eth0' :
      result(link + ': resolve call failed: ' + (answer.status === 'TIMEOUT' ? 'Query timed out' : 'Name not found'), 1);
  }
  required(argv.length === 3 && link === 'eth0' && ['dns', 'domain'].includes(verb), 'resolvectl: invalid arguments');
  required(S.root, 'Failed to set DNS configuration: Access denied');
  required(verb === 'dns' ? value === resolverIP : value === '~aurora-sport.fr', 'resolvectl: configuration hors du lien de laboratoire');
  if (verb === 'dns') dns.address = value;
  else dns.domain = value;
  S.L.R[S.host].resolver = dns;
  Z.updateEndpoint(S.L, S.host, { dns: dns.address === resolverIP && dns.domain === '~aurora-sport.fr' });
  return '';
});
add('dig', 'dig [+short] nom [A]', 'Interroger la résolution simulée.', (S, argv) => {
  const server = argv.find(arg => arg.startsWith('@'));
  required(!server || ['@192.0.2.53', '@198.51.100.53'].includes(server), ';; no servers could be reached');
  const args = argv.filter(arg => arg !== '+short' && arg !== 'A' && arg !== server);
  const query = one(args, 'dig [+short] nom [A]');
  const answer = server === '@198.51.100.53' && Z.appByName(S.L.active, query) ?
    { status: 'NXDOMAIN', address: null } : probe(S, query);
  if (answer.status === 'TIMEOUT') return result(';; communications error to 192.0.2.53#53: timed out', 9);
  return argv.includes('+short') ? answer.address ?? '' : ';; ->>HEADER<<- status: ' + answer.status + '\n' +
    (answer.address ? '\n;; ANSWER SECTION:\n' + query + '. 60 IN A ' + answer.address : '');
});
add('getent', 'getent hosts nom', 'Résoudre un nom avec le résolveur du poste.', (S, argv) => {
  required(argv.length === 2 && argv[0] === 'hosts', 'usage: getent hosts nom');
  const answer = probe(S, argv[1]);
  return result(answer.address ? answer.address + ' ' + argv[1] : '', answer.address ? 0 : 2);
});
add('ping', 'ping [-c nombre] nom', 'Tester l’accessibilité IP du point de présence simulé.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-c': true });
  const query = one(args, 'ping [-c nombre] nom');
  const count = flags['-c'] === undefined ? 4 : integer(flags['-c'], 1, 10, 'ping');
  const lookup = probe(S, query);
  if (!lookup.address) return result('ping: ' + query + ': Name or service not known', 2);
  if (query !== 'acces.aurora-sport.fr' || !S.L.health.pep) {
    return result(count + ' packets transmitted, 0 received, 100% packet loss', 1);
  }
  const lines = Array.from({ length: count }, (_, n) => '64 bytes from ' + lookup.address +
    ': icmp_seq=' + (n + 1) + ' ttl=56 time=' + (23 + n % 3) + ' ms');
  return [...lines, count + ' packets transmitted, ' + count + ' received, 0% packet loss'].join('\n');
});
add('traceroute', 'traceroute [-n] NOM', 'Identifier le chemin IP vers le point de présence.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-n': false });
  const host = one(args, 'traceroute [-n] NOM');
  const ip = probe(S, host).address;
  if (!ip) return result(host + ': Name or service not known', 1);
  const gateway = nodeIP(S).replace(/\.\d+$/, '.1');
  return 'traceroute to ' + host + ' (' + ip + '), 30 hops max\n 1  ' + gateway + '  1.0 ms\n 2  ' +
    (ip === edgeIP && !S.L.health.pep ? '* * *' : (flags['-n'] ? ip : host + ' (' + ip + ')') + '  23.0 ms');
});
add('openssl', 'openssl s_client -connect HÔTE:443 -servername NOM [-brief]', 'Observer la négociation TLS et le certificat présenté selon le SNI.', (S, argv) => {
  required(argv[0] === 's_client', 'Invalid command: ' + argv[0]);
  const { args, flags } = takeFlags(argv.slice(1), { '-connect': true, '-servername': true, '-brief': false });
  const endpoint = /^([^:]+):443$/.exec(flags['-connect'] ?? '');
  required(!args.length && endpoint, 's_client: expected -connect HÔTE:443');
  const ip = endpoint[1] === edgeIP ? edgeIP : probe(S, endpoint[1]).address;
  if (!ip) return result('BIO_lookup_ex: Name or service not known', 1);
  if (!device(S)?.internet || ip !== edgeIP || !S.L.health.pep) return result('connect:errno=111', 1);
  const sni = flags['-servername'] ?? endpoint[1];
  const certificate = Z.appByName(S.L.active, sni)?.fqdn ?? portal;
  if (certificate !== sni) return result('ssl3_read_bytes:tlsv1 unrecognized name', 1);
  return 'CONNECTION ESTABLISHED\nProtocol version: TLSv1.3\nCiphersuite: TLS_AES_256_GCM_SHA384\nPeer certificate: CN = ' +
    certificate + '\nVerification: OK';
});
add('lsblk', 'lsblk -f', 'Examiner le volume chiffré du poste.', (S, argv) => {
  required(argv.join(' ') === '-f' && device(S), 'usage: lsblk -f');
  return 'NAME         FSTYPE      MOUNTPOINTS\n' +
    (device(S).encrypted ? 'vda1         crypto_LUKS\n└─cryptroot  ext4        /' : 'vda1         ext4        /');
});
add('cryptsetup', 'sudo cryptsetup status cryptroot', 'Vérifier le périphérique mappé LUKS.', (S, argv) => {
  required(S.root, 'Cannot initialize device-mapper. Is dm_mod kernel module loaded?');
  required(argv.join(' ') === 'status cryptroot' && device(S), 'usage: cryptsetup status NOM');
  return device(S).encrypted ? '/dev/mapper/cryptroot is active and is in use.\n  type: LUKS2\n  device: /dev/vda1' :
    result('/dev/mapper/cryptroot is inactive.', 4);
});
add('ufw', 'sudo ufw status', 'Afficher le profil pare-feu local du poste.', (S, argv) => {
  required(S.root, 'ERROR: You need to be root to run this script');
  required(argv.join(' ') === 'status' && device(S), 'ERROR: Invalid syntax');
  return 'Status: ' + (device(S).firewall ? 'active' : 'inactive');
});
add('ss', 'ss -tpn | ss -tlnp', 'Distinguer connexions établies et sockets en écoute.', (S, argv) => {
  const flags = argv.join(' ');
  required(['-tpn', '-tlnp'].includes(flags), 'usage: ss -tpn | ss -tlnp');
  const header = 'State  Recv-Q Send-Q Local Address:Port   Peer Address:Port';
  if (flags === '-tpn') {
    const active = S.L.sessions.some(row => row.device === S.host && row.state === 'active');
    return header + (active ? '\nESTAB  0      0      ' + nodeIP(S) + ':49152   ' + edgeIP + ':443' : '');
  }
  const listener = { 'tickets-db': [5432, 'postgres'], billetterie: [443, 'nginx'],
    maintenance: [443, 'nginx'], mon01: [443, 'nginx'] }[S.host];
  return header + (listener ? '\nLISTEN 0      128    ' + nodeIP(S) + ':' + listener[0] +
    '     0.0.0.0:*' + (S.root ? ' users:(("' + listener[1] + '",pid=842,fd=5))' : '') : '');
});
add('nft', 'sudo nft -a list ruleset | sudo nft add rule inet segmentation forward ip saddr SOURCE ip daddr DEST tcp dport PORT accept | sudo nft delete rule inet segmentation forward handle N', 'Administrer la chaîne de transit du pare-feu intercharges.', (S, argv) => {
  required(S.host === 'fw-sta01' && S.root, 'netlink: Error: cache initialization failed: Operation not permitted');
  const args = argv.filter(arg => arg !== '-a');
  const handles = nftHandles(S.L);
  const handle = row => handles.ids[row.id];
  if (args.join(' ') === 'list ruleset') {
    const rules = S.L.active.segments.map(row => '    ip saddr ' + workloadIPs[row.from] + ' ip daddr ' +
      workloadIPs[row.to] + ' tcp dport ' + row.port + ' accept' + (argv.includes('-a') ? ' # handle ' + handle(row) : ''));
    return ['table inet segmentation {', '  chain forward {',
      '    type filter hook forward priority filter; policy drop;', '    ct state established,related accept',
      ...rules, '  }', '}'].join('\n');
  }
  required(['add', 'delete'].includes(args[0]) && args.slice(1, 5).join(' ') === 'rule inet segmentation forward',
    'Error: No such file or directory');
  const tail = args.slice(5).join(' ');
  required(!Z.changes(S.L).length, 'Publie ou annule le brouillon de la console avant de modifier les flux actifs.');
  if (args[0] === 'add') {
    const match = /^ip saddr (\S+) ip daddr (\S+) tcp dport (\d+) accept$/.exec(tail);
    required(match, 'Error: syntax error, expecting ip saddr SOURCE ip daddr DEST tcp dport PORT accept');
    const host = ip => Object.keys(workloadIPs).find(name => workloadIPs[name] === ip);
    const from = host(match[1]), to = host(match[2]), port = Number(match[3]);
    const id = [from, to === 'tickets-db' ? 'db' : to, ...(to === 'tickets-db' && port === 5432 ? [] : [port])].join('-');
    required(from && to, 'Error: address outside the lab topology');
    Z.stageSegment(S.L, { id, from, to, port });
  } else {
    const match = /^handle (\d+)$/.exec(tail);
    const row = match && S.L.active.segments.find(item => handle(item) === Number(match[1]));
    required(row, 'Error: Could not process rule: No such file or directory');
    Z.removeSegment(S.L, row.id);
  }
  Z.commit(S.L, 'Pare-feu du stade · nftables');
  nftHandles(S.L);
  return '';
});
function nftHandles(L) {
  const handles = L.nftHandles ??= { next: 10, ids: {} };
  const ids = new Set(L.active.segments.map(row => row.id));
  for (const id of Object.keys(handles.ids)) if (!ids.has(id)) delete handles.ids[id];
  for (const id of ids) handles.ids[id] ??= handles.next++;
  return handles;
}
add('curl', 'curl [-I] [-s] [-S] [-v] [-f] https://nom/', 'Tester une publication HTTPS avec la session locale.', (S, argv) => {
  const tokens = argv.flatMap(arg => /^-[IsSvf]{2,}$/.test(arg) ? arg.slice(1).split('').map(char => '-' + char) : [arg]);
  const { args, flags } = takeFlags(tokens, { '--data-binary': true, '-I': false, '-s': false, '-S': false, '-v': false, '-f': false, '--max-time': true, '--resolve': true });
  const url = one(args, 'curl [options] https://nom/');
  const match = /^https:\/\/([^/:?#]+)(?:\/[^\s]*)?$/.exec(url);
  if (!match) return result('curl: (3) URL rejected: valid HTTPS URL required', 3);
  const app = Z.appByName(S.L.active, match[1]);
  const override = flags['--resolve'];
  if (override && !/^[^:]+:443:(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(override))
    return result('curl: (49) Could not parse CURLOPT_RESOLVE entry', 49);
  const ip = override?.startsWith(match[1] + ':443:') ? override.split(':')[2] : probe(S, match[1]).address;
  const destination = Z.destinations.find(item => item.host === match[1]);
  const quiet = flags['-s'] && !flags['-S'];
  if (!ip) return result(quiet ? '' : 'curl: (6) Could not resolve host: ' + match[1], 6);
  if (destination && ip === '198.51.100.27') {
    const body = flags['--data-binary'];
    const payload = body?.startsWith('@') ? read(S, body.slice(1)) : body;
    const data = payload?.match(/^Classification: (interne|restreint)\b/)?.[1] ?? 'public';
    const decision = Z.webTest(S.L, { device: S.host, destination: destination.id, operation: body === undefined ? 'visit' : 'upload', data });
    if (decision.verdict === 'unavailable') return result(quiet ? '' : 'curl: (60) ' + decision.code, 60);
    const status = decision.verdict === 'allow' ? 200 : 403;
    if (flags['-f'] && status >= 400) return result(quiet ? '' : 'curl: (22) The requested URL returned error: ' + status, 22);
    return (flags['-v'] ? '* Connected to ' + match[1] + ' (' + ip + ') port 443\n' : '') +
      (flags['-I'] ? 'HTTP/2 ' + status : decision.code);
  }
  if (!device(S)?.internet || !S.L.health.pep || ip !== edgeIP || (!app && match[1] !== portal) || (app && app.protocol !== 'https')) return result(quiet ? '' : 'curl: (7) Failed to connect to ' + match[1] + ' port 443', 7);
  if (!app) return (flags['-v'] ? '* Connected to ' + portal + ' (' + ip + ') port 443\n* SSL certificate verify ok.\n' : '') +
    (flags['-I'] ? 'HTTP/2 200' : 'Portail SSE');
  const attempt = Z.connect(S.L, S.host, app.id);
  if (attempt.verdict === 'unavailable') return result(quiet ? '' : 'curl: (7) ' + attempt.code + ' — ' + attempt.reason, 7);
  if (flags['--max-time'] !== undefined) integer(flags['--max-time'], 1, 300, 'curl');
  const status = { allow: 200, challenge: 401, deny: 403 }[attempt.verdict];
  if (flags['-f'] && status >= 400) return result(quiet ? '' : 'curl: (22) The requested URL returned error: ' + status, 22);
  const headers = 'HTTP/2 ' + status + '\ncontent-type: text/plain\nx-aurora-event: ' + attempt.id;
  const verbose = flags['-v'] ? '* Connected to ' + match[1] + ' (' + ip + ')\n* TLSv1.3\n' : '';
  return verbose + (flags['-I'] ? headers : attempt.reason);
});
add('nc', 'nc -z [-v] hôte port', 'Tester un service TCP publié avec l’agent.', (S, argv) => {
  const args = argv.flatMap(arg => arg === '-zv' || arg === '-vz' ? ['-z', '-v'] : [arg]);
  const parsed = takeFlags(args, { '-z': false, '-v': false, '-w': true });
  required(parsed.args.length === 2 && parsed.flags['-z'], 'usage: nc -z [-v] hôte port');
  const [name, rawPort] = parsed.args;
  const port = integer(rawPort, 1, 65535, 'nc');
  const node = connector(S);
  if (node || workload(S)) {
    const target = Object.keys(workloadIPs).find(id => id === name || workloadIPs[id] === name);
    const origin = S.L.active.apps.find(item => item.origin === name || originIPs[item.origin] === name);
    const ok = node ? node.online && origin?.port === port && node.reachable.includes(origin.id) :
      target && Z.segmentTest(S.L, S.host, target, port).verdict === 'allow';
    return ok ? (parsed.flags['-v'] ? 'Connection to ' + name + ' ' + port + ' port [tcp/*] succeeded!' : '') :
      result('nc: connect to ' + name + ' port ' + port + ' (tcp) timed out', 1);
  }
  const app = Z.appByName(S.L.active, name);
  if (!app || app.port !== port || !app.enabled) return result('nc: connect to ' + name + ' port ' + port + ' (tcp) failed: Connection refused', 1);
  const verdict = Z.connect(S.L, S.host, app.id);
  return verdict.verdict === 'allow' ? (parsed.flags['-v'] ? 'Connection to ' + name + ' ' + port + ' port [tcp/*] succeeded!' : '') :
    result('nc: ' + verdict.code + ' — ' + verdict.reason, 1);
});
function serviceKey(S, unit) {
  const name = unit?.replace(/\.service$/, '');
  if (connector(S) && name === 'aurora-connector') return 'online';
  if (device(S)?.managed && name === 'aurora-ztna') return 'agent';
  if (device(S)?.managed && name === 'mdatp') return 'edr';
  return null;
}
add('mdatp', 'mdatp health [--field NOM]', 'Microsoft Defender for Endpoint : état de l’EDR du poste.', (S, argv) => {
  const endpoint = device(S);
  required(endpoint?.managed, 'mdatp: command not found');
  const { args, flags } = takeFlags(argv, { '--field': true });
  required(args.join(' ') === 'health', 'Invalid arguments. Usage: mdatp health [--field <name>]');
  const p = Z.posture(S.L, endpoint);
  Z.record(S.L, 'posture-read', { device: S.host, ...p });
  const ok = !!endpoint.edr;
  const fields = {
    healthy: ok, health_issues: ok ? '[]' : '["no active event provider"]', licensed: true,
    engine_version: '"1.1.25090.3000"', app_version: '"101.25092.0003"', org_id: '"5b1e8d4c-2f7a-4e39-b0c6-81a9d3e47f20"',
    real_time_protection_enabled: ok ? 'true                                  [managed]' : 'false                                 [managed]',
    edr_device_tags: '[]', definitions_status: '"up_to_date"', release_ring: '"Production"',
    machine_guid: '"' + { 'sd-lea01': '6c1f0e2a-41d7-4b8e-9a3c-2d5e7f801a14', 'pc-th01': '9a7b3c51-0e2d-4f6a-8b19-c4d2e6f7a035',
      'adm-ql01': '1e4d8c27-b6a3-4c90-8f15-7a2b9d0e3c68' }[S.host] + '"'
  };
  if (flags['--field'] !== undefined) {
    required(Object.hasOwn(fields, flags['--field']), 'Unknown field: ' + flags['--field']);
    return result(String(fields[flags['--field']]).split(/\s+/)[0], 0);
  }
  return Object.entries(fields).map(([key, value]) => key.padEnd(44) + ': ' + value).join('\n');
});
add('systemctl', 'systemctl status|is-active|start|stop|restart UNITÉ', 'Exploiter les services agent, EDR et connecteur.', (S, argv) => {
  const [verb, service] = argv;
  const key = serviceKey(S, service);
  required(argv.length === 2 && key, 'Unit ' + service + ' could not be found.');
  const node = connector(S);
  const active = (node ?? device(S))[key];
  if (verb === 'is-active') return result(active ? 'active' : 'inactive', active ? 0 : 3);
  if (verb === 'status') {
    const unit = service.replace(/(?:\.service)?$/, '.service');
    const description = { online: 'Aurora private access connector', agent: 'Aurora ZTNA client agent', edr: 'Microsoft Defender' }[key];
    const since = new Date(S.L.now).toUTCString().slice(0, 3) + ' ' + new Date(S.L.now).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
    return result((active ? '● ' : '○ ') + unit + ' - ' + description + '\n     Loaded: loaded (/lib/systemd/system/' + unit +
      '; enabled; preset: enabled)\n     Active: ' + (active ? 'active (running) since ' + since : 'inactive (dead)'), active ? 0 : 3);
  }
  required(['start', 'stop', 'restart'].includes(verb), 'Unknown command verb ' + verb);
  required(S.root || key === 'agent', 'Failed to ' + verb + ' ' + service + ': Access denied');
  const patch = { [key]: verb !== 'stop' };
  if (node) Z.updateConnector(S.L, S.host, patch);
  else Z.updateEndpoint(S.L, S.host, patch);
  Z.record(S.L, 'service', { host: S.host, key, active: patch[key] });
  return '';
});
add('journalctl', 'journalctl -u UNITÉ [-n N] [--since "15 min ago"] [--no-pager]', 'Consulter les événements locaux horodatés.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-u': true, '-n': true, '--since': true, '--no-pager': false });
  const key = flags['-u'] && serviceKey(S, flags['-u']);
  required(!args.length && (!flags['-u'] || key), 'journalctl: invalid unit');
  const count = flags['-n'] === undefined ? 10 : integer(flags['-n'], 0, 300, 'journalctl');
  const relative = /^(\d+) min ago$/.exec(flags['--since'] ?? '');
  const since = relative ? S.L.now - Number(relative[1]) * Z.MIN :
    flags['--since'] ? Date.parse(flags['--since']) : 0;
  required(Number.isFinite(since), 'Failed to parse timestamp: ' + flags['--since']);
  const rows = S.L.ev.filter(row => row.time >= since && (row.kind === 'service' ?
    row.host === S.host && (!key || row.key === key) : (!key || key === 'agent') && row.device === S.host ||
      key === 'online' && row.connector === S.host));
  return rows.slice(Math.max(0, rows.length - count))
    .map(row => instant(row.time) + ' ' + S.host + ' ' + (flags['-u'] ?? 'systemd') + ': ' +
      (row.kind === 'service' ? (row.active ? 'Started service.' : 'Stopped service.') :
        row.kind + ' ' + (row.code ?? row.app ?? row.id))).join('\n') || '-- No entries --';
});
const ztnaHelp = {
  status: 'ztna status [--json]',
  posture: 'ztna posture [--json]',
  attest: 'ztna attest',
  login: 'ztna login',
  logout: 'ztna logout',
  apps: 'ztna apps',
  test: 'ztna test application [--json]',
  explain: 'ztna explain application',
  sessions: 'ztna sessions',
  diagnostic: 'ztna diagnostic [--json]',
  traffic: 'ztna traffic destination visit|upload public|interne|restreint',
  context: 'ztna context siege|distance|stade'
};
add('ztna', 'ztna ' + Object.keys(ztnaHelp).join('|'), 'Client générique du laboratoire, sans accès réseau réel.', (S, argv) => {
  const [verb, ...rest] = argv;
  if (!verb || verb === 'help' || verb === '--help') return Object.values(ztnaHelp).join('\n');
  required(Object.hasOwn(ztnaHelp, verb), 'ztna: sous-commande inconnue : ' + verb);
  const { args, flags } = takeFlags(rest, { '--json': false });
  const output = value => flags['--json'] ? text(value) : pairs(value);
  const L = S.L;
  const endpoint = device(S);
  required(['test', 'explain', 'context', 'traffic'].includes(verb) || !args.length, 'usage: ' + ztnaHelp[verb]);
  if (verb === 'status') return output(status(S));
  if (verb === 'posture' || verb === 'attest') {
    const p = verb === 'attest' ? Z.attest(L, S.host) : Z.posture(L, endpoint);
    if (verb === 'posture') Z.record(L, 'posture-read', { device: S.host, ...p });
    return output({ state: p.state, age_seconds: Math.floor(p.age / 1000), failed: p.failed.join(', ') || 'none' });
  }
  if (verb === 'login') {
    S.ask = 'mfa';
    return { ask: 'Simulation MFA : saisis « confirmer » après validation sur le facteur fictif', secret: true, code: 0 };
  }
  if (verb === 'logout') {
    Z.signout(L, S.host);
    return 'Session locale fermée.';
  }
  if (verb === 'apps') {
    const rows = L.active.apps.filter(item => item.enabled).map(item => {
      const d = Z.decide(L, { user: endpoint.user, device: S.host, app: item.id });
      return { id: item.id, fqdn: item.fqdn, protocol: item.protocol, code: d.code, verdict: d.verdict };
    }).filter(row => !['deny'].includes(row.verdict));
    return flags['--json'] ? text(rows) : rows.map(row => row.id.padEnd(15) + row.fqdn.padEnd(43) + row.code).join('\n') || 'Aucune application disponible.';
  }
  if (verb === 'test' || verb === 'explain') {
    const app = one(args, ztnaHelp[verb]);
    const d = verb === 'test' ? Z.connect(L, S.host, app) : Z.decide(L, { user: endpoint.user, device: S.host, app });
    const summary = pairs({
      verdict: label(d.verdict), code: d.code, version: d.version,
      rule: d.rule ?? '—', connector: d.connector ?? '—', reason: d.reason
    });
    const trace = d.trace.map(row => row.id + ': ' + (row.match ? 'correspond' : row.checks.filter(check => !check.pass)
      .map(check => check.field + ' attendu=' + check.expected + ' observé=' + check.actual).join('; ')));
    return result(flags['--json'] ? text(d) : [summary, ...(verb === 'explain' ? trace : [])].join('\n'), d.verdict === 'allow' ? 0 : 1);
  }
  if (verb === 'sessions') {
    const rows = L.sessions.filter(item => item.device === S.host);
    return flags['--json'] ? text(rows) : rows.map(row => row.id.padEnd(10) + row.app.padEnd(18) + label(row.state).padEnd(14) + instant(row.expires)).join('\n') || 'Aucune session.';
  }
  if (verb === 'diagnostic') {
    const dns = Z.dnsProbe(L, S.host, 'acces.aurora-sport.fr');
    const data = {
      ...status(S), portal_address: dns.address ?? 'none',
      control_plane: yes(L.health.idp && L.health.pdp), enforcement: yes(L.health.pep),
      trust_anchor: yes(endpoint.trust)
    };
    Z.record(L, 'diagnostic', { device: S.host, data });
    return output(data);
  }
  if (verb === 'context') {
    Z.updateEndpoint(L, S.host, { context: one(args, ztnaHelp[verb]) });
    return 'Contexte réseau : ' + label(endpoint.context);
  }
  required(args.length === 3, 'usage: ' + ztnaHelp.traffic);
  const item = Z.webTest(L, { device: S.host, destination: args[0], operation: args[1], data: args[2] });
  return result(output({ verdict: item.verdict, code: item.code, inspection: item.inspection, dlp: item.dlp }), item.verdict === 'allow' ? 0 : 1);
});

function session(L, host) {
  const endpoint = byId(L.devices, host);
  const user = endpoint?.user ?? 'aurora';
  const base = '/home/' + user;
  L.R[host] ??= {
    out: [], cwd: base, files: {}, dirs: ['/', '/home', base, '/tmp', '/etc', '/etc/ztna'],
    env: { HOME: base, USER: user, HOSTNAME: host, SHELL: '/bin/sh', LANG: 'fr_FR.UTF-8' }
  };
  const entry = L.R[host];
  return { L, host, user, cwd: entry.cwd, dirs: entry.dirs, files: entry.files, env: entry.env, code: 0, ask: null };
}

function run(S, parts, input = '') {
  let previous = result(input);
  let link = null;
  let clear = false;
  const output = [];
  for (const part of parts) {
    const shouldRun = !(link === '&&' && previous.code !== 0 || link === '||' && previous.code === 0);
    if (shouldRun) {
      const stdin = link === '|' ? (previous.code === 0 || previous.merge ? previous.out : '') : input;
      const [name, ...args] = part.argv;
      const handler = commands.get(name);
      try {
        const elevated = name === 'sudo';
        const target = elevated && ['ip', 'resolvectl', 'systemctl', 'journalctl', 'nft', 'ufw', 'cryptsetup', 'ss'].includes(args[0]) ?
          commands.get(args[0]) : handler;
        const value = target ? target.fn(elevated ? { ...S, root: true } : S, elevated ? args.slice(1) : args, stdin) :
          result((elevated ? 'sudo: ' + (args[0] ?? '') : name) + ': command not found', 127);
        previous = typeof value === 'object' && value !== null ? { out: '', code: 0, ...value } : result(value ?? '');
        if (previous.ask) {
          S.code = previous.code;
          return { ...previous, out: [...output, previous.out].filter(Boolean).join('\n') };
        }
        if (part.target && (previous.code === 0 || part.merge)) {
          write(S, part.target, previous.out, part.append);
          previous.out = '';
        }
      } catch (error) {
        previous = result(error.message, 2);
      }
      previous.merge = part.merge;
      clear ||= !!previous.clear;
      if (part.next !== '|' || previous.code && !part.merge) {
        if (previous.out) output.push(previous.out);
      }
    }
    link = part.next;
  }
  S.code = previous.code;
  return { out: output.join('\n'), ...(clear ? { clear: true } : {}) };
}

const graphScopes = {
  'Get-MgUser': 'User.Read.All',
  'Get-MgDevice': 'Device.Read.All',
  'Get-MgIdentityConditionalAccessPolicy': 'Policy.Read.All',
  'New-MgIdentityConditionalAccessPolicy': 'Policy.ReadWrite.ConditionalAccess'
};
function graph(S, line) {
  const match = /^(\S+)\s*(.*)$/.exec(line.trim());
  const [, cmdlet, args] = match;
  const entry = S.L.R[S.host];
  if (cmdlet === 'Connect-MgGraph') {
    const scopes = /^-Scopes ('.+?'(?:\s*,\s*'.+?')*)$/.exec(args);
    required(scopes, 'Connect-MgGraph: Specify -Scopes as a list of delegated permissions.');
    entry.graphScopes = [...scopes[1].matchAll(/'([^']+)'/g)].map(scope => scope[1]);
    return 'Welcome to Microsoft Graph! Connected via delegated access (locataire simulé).';
  }
  required(Object.hasOwn(graphScopes, cmdlet), 'The term ' + cmdlet + ' is not recognized.');
  required(entry.graphScopes?.includes(graphScopes[cmdlet]), 'Authentication needed or insufficient privileges. Run Connect-MgGraph.');
  const L = S.L;
  if (cmdlet === 'New-MgIdentityConditionalAccessPolicy') {
    const body = /^-BodyParameter \(ConvertFrom-Json -AsHashtable '(.+)'\)$/.exec(args);
    required(body, 'Supply a hashtable using -BodyParameter.');
    const policy = JSON.parse(body[1].replace(/''/g, "'"));
    required(typeof policy.displayName === 'string' && policy.displayName.trim() &&
      policy.state === 'enabledForReportingButNotEnforced' &&
      policy.conditions?.users?.includeUsers?.length && policy.conditions?.applications?.includeApplications?.length &&
      ['AND', 'OR'].includes(policy.grantControls?.operator) && policy.grantControls?.builtInControls?.includes('mfa'),
    'Request_BadRequest: invalid report-only pilot policy.');
    const policies = L.graphPolicies ??= [];
    const id = '21000000-0000-4000-8000-' + String(policies.length + 1).padStart(12, '0');
    policies.push({ ...policy, id });
    L.rev++;
    return text(policies.at(-1));
  }
  required(!args || args === '-All', 'A parameter cannot be found that matches the supplied arguments.');
  if (cmdlet === 'Get-MgUser') return text(L.users.map((user, n) => ({
    id: '11000000-0000-4000-8000-' + String(n + 1).padStart(12, '0'),
    displayName: user.name, userPrincipalName: user.id + '@aurora-sport.fr'
  })));
  if (cmdlet === 'Get-MgDevice') return text(L.devices.map(item => ({
    displayName: item.id, isManaged: item.managed, isCompliant: Z.posture(L, item).state === 'compliant'
  })));
  return text(L.graphPolicies ?? []);
}

function exec(S, raw) {
  const line = String(raw ?? '');
  try {
    if (S.ask === 'mfa') {
      S.ask = null;
      required(line.trim().toLowerCase() === 'confirmer', 'MFA annulée.');
      const time = Z.authenticate(S.L, S.host);
      S.code = 0;
      return { out: 'MFA validée jusqu’à ' + instant(time) };
    }
    if (S.ask === 'heredoc') {
      const pending = S.pending;
      if (line === pending.end) {
        S.ask = null;
        S.pending = null;
        return run(S, pending.parts, pending.lines.join('\n'));
      }
      required(pending.lines.length < 100 && line.length <= 4096, 'here-document trop long');
      pending.lines.push(line);
      return { ask: '> ' };
    }
    required(line.length <= 4096, 'command line too long');
    if (S.host === 'entra-admin' && /^(Connect|Get|New)-Mg/.test(line.trim())) {
      const out = graph(S, line);
      S.code = 0;
      return { out };
    }
    const parts = segments(parse(line, S));
    const heredoc = parts.find(part => part.heredoc);
    if (heredoc) {
      required(parts.length === 1, 'here-document : une commande attendue');
      S.pending = { end: heredoc.heredoc, parts, lines: [] };
      S.ask = 'heredoc';
      return { ask: '> ' };
    }
    return run(S, parts);
  } catch (error) {
    S.code = 2;
    S.ask = null;
    S.pending = null;
    return { out: 'Erreur : ' + error.message };
  }
}

function options(S, line) {
  const args = line.trimStart().split(/\s+/);
  const prefix = args.at(-1);
  let values = [];
  if (args.length === 1) values = S.host === 'entra-admin' ? ['Connect-MgGraph', ...Object.keys(graphScopes)] : [...commands.keys()];
  else if (args[0] === 'ztna' && args.length === 2) values = Object.keys(ztnaHelp);
  else if (args[0] === 'ztna' && ['test', 'explain'].includes(args[1])) values = S.L.active.apps.flatMap(app => [app.id, app.fqdn]);
  else if (args[0] === 'ztna' && args[1] === 'context') values = Z.contexts;
  else if (args[0] === 'ztna' && args[1] === 'traffic') values = args.length === 3 ? Z.destinations.map(item => item.id) :
    args.length === 4 ? ['visit', 'upload'] : Z.dataClasses;
  else if (args[0] === 'systemctl') values = args.length === 2 ? ['status', 'is-active', 'start', 'stop', 'restart'] :
    byId(S.L.connectors, S.host) ? ['aurora-connector'] : ['aurora-ztna', 'mdatp'];
  else if (args[0] === 'mdatp') values = args.length === 2 ? ['health'] : ['--field'];
  else if (args[0] === 'ip') values = args.length === 2 ? ['addr', 'route', 'link'] : ['show'];
  else if (['dig', 'getent', 'ping', 'nc', 'curl'].includes(args[0])) {
    const hosts = ['acces.aurora-sport.fr', ...S.L.active.apps.map(app => app.fqdn)];
    values = args[0] === 'curl' ? hosts.map(host => 'https://' + host + '/') : hosts;
    if (args[0] === 'getent' && args.length === 2) values = ['hosts'];
  } else if (['cat', 'ls', 'cd', 'grep', 'head', 'tail', 'tee'].includes(args[0])) {
    values = [...S.dirs, ...Object.keys(S.files), '/etc/resolv.conf', '/etc/ztna/agent.conf'];
    values.push(...values.filter(path => path.startsWith(S.cwd + '/')).map(path => path.slice(S.cwd.length + 1)));
  } else if (args[0] === 'help') values = [...commands.keys()];
  return { prefix, hits: [...new Set(values)].filter(value => value.startsWith(prefix)).sort() };
}

function complete(S, line) {
  const { prefix, hits } = options(S, line);
  if (!hits.length) return null;
  let common = hits[0];
  while (common && !hits.every(hit => hit.startsWith(common))) common = common.slice(0, -1);
  if (common === prefix && hits.length !== 1) return null;
  return line.slice(0, line.length - prefix.length) + common + (hits.length === 1 ? ' ' : '');
}

function help(S, line) {
  const matches = options(S, line).hits;
  if (matches.length) return matches.join('  ');
  const command = line.trim().split(/\s+/)[0];
  return commands.get(command)?.usage ?? 'help : liste des commandes';
}

function classify(line) {
  if (/^(Erreur|curl:|nc:|ping:|;; communications|HTTP\/2 40[13])|DEFAULT_DENY|RULE_DENY|UNREACHABLE|MFA_REQUIRED/.test(line)) return 'err';
  if (/^healthy\s+: false|^health_issues\s+: \["/.test(line)) return 'err';
  if (/^(MFA validée|Connection to|HTTP\/2 200)|\bALLOW\b|^healthy\s+: true/.test(line)) return 'okk';
  if (/^(Session locale|Contexte réseau)|\bcompliant\b/.test(line)) return 'chg';
  if (/^(;;|\* |● |     )/.test(line)) return 'sys';
  return null;
}

function drawTopo(svg, lab, L, selected, router, esc) {
  const endpoints = Object.keys(lab.routers);
  const y = index => 54 + index * 64;
  const root = '<defs><marker id="zt-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="currentColor"/></marker></defs>';
  const links = endpoints.map((host, index) => '<path class="zt-topo-link" d="M147 ' + y(index) + ' H220 L300 149"/>').join('');
  const clients = endpoints.map((host, index) => '<g class="zt-topo-client' + (host === selected ? ' zt-topo-selected' : '') +
    '" data-r="' + esc(host) + '" role="button" aria-label="Ouvrir ' + esc(host) + '">' +
    router(98, y(index), 25, 'zt-topo-router') + '<text x="98" y="' + (y(index) + 32) + '" text-anchor="middle">' +
    esc(host) + '</text></g>').join('');
  const blocks = [
    { x: 300, y: 120, w: 172, label: 'PEP', sub: L.health.pep ? 'Point de présence Paris' : 'Indisponible' },
    { x: 300, y: 23, w: 172, label: 'PDP', sub: L.health.pdp ? 'Politique v' + L.version : 'Indisponible' },
    { x: 518, y: 120, w: 169, label: 'Connecteurs', sub: L.connectors.filter(node => node.online && !node.drained).length + ' en service' },
    { x: 518, y: 220, w: 169, label: 'Origines privées', sub: 'Siège · stade · Paris' }
  ];
  svg.innerHTML = root + '<g class="zt-topo"><path class="zt-topo-control" d="M386 81 V120"/>' + links +
    '<path class="zt-topo-link" d="M472 149 H518 M603 178 V220"/>' + clients +
    blocks.map(block => '<rect class="zt-topo-box" x="' + block.x + '" y="' + block.y + '" width="' + block.w +
      '" height="58" rx="8"/><text x="' + (block.x + 12) + '" y="' + (block.y + 22) + '">' + esc(block.label) +
      '</text><text class="zt-topo-sub" x="' + (block.x + 12) + '" y="' + (block.y + 43) + '">' + esc(block.sub) +
      '</text>').join('') + '</g>';
}

G.ENGINE = {
  createLab: Z.createLab, snapshot: Z.snapshot, restore: Z.restore, api: Z,
  session, exec, complete, help, classify, drawTopo, noHelpKey: true,
  prompt: S => S.host === 'entra-admin' ? 'PS > ' : S.user + '@' + S.host + ':' + (S.cwd.startsWith(S.env.HOME) ? '~' + S.cwd.slice(S.env.HOME.length) : S.cwd) + '$ ',
  tabInfo: (L, host) => {
    const endpoint = byId(L.devices, host);
    const node = byId(L.connectors, host);
    if (node) return { ok: node.online && !node.drained, label: node.drained ? 'Drainé' : node.online ? 'En ligne' : 'Hors ligne' };
    if (!endpoint) return { ok: true, label: host === 'entra-admin' ? 'PowerShell · Entra' : 'Linux' };
    return { ok: !!endpoint?.internet, label: endpoint?.agent ? 'Agent actif · ' + label(endpoint.context) : 'Accès navigateur' };
  },
  legend: '<span class="zt-topo-legend">Trait continu · données / pointillé · contrôle</span>',
  consoles: L => [{
    id: 'sse', label: 'Centre d’administration Microsoft Entra', icon: 'shield',
    url: 'entra.microsoft.com/#view/Microsoft_Azure_Network_Access/Dashboard.ReactView',
    mount: (el, ctx) => Z.mount(el, { ...ctx, L: ctx.L ?? L })
  }]
};
})(typeof window !== 'undefined' ? window : globalThis);
