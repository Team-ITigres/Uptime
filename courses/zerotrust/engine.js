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
    return 'search aurora.local\nnameserver 192.0.2.53';
  }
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
add('whoami', 'whoami', 'Afficher l’identité locale.', S => device(S).user);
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
add('ip', 'ip [addr|route|link] [show]', 'Décrire les interfaces et la route par défaut.', (S, argv) => {
  required(argv.length && argv.length <= 2 && (!argv[1] || argv[1] === 'show'), 'usage: ip [addr|route|link] [show]');
  const endpoint = device(S);
  if (argv[0] === 'route') return endpoint.internet ? 'default via 192.0.2.1 dev eth0\n192.0.2.0/24 dev eth0 scope link' : '192.0.2.0/24 dev eth0 scope link linkdown';
  if (argv[0] === 'link') return '1: lo: <LOOPBACK,UP>\n2: eth0: <BROADCAST,' + (endpoint.internet ? 'UP' : 'NO-CARRIER') + '>';
  required(['addr', 'address'].includes(argv[0]), 'Object "' + argv[0] + '" is unknown');
  return '1: lo    inet 127.0.0.1/8\n2: eth0  inet 192.0.2.20/24 ' + (endpoint.internet ? 'scope global' : 'linkdown');
});
add('dig', 'dig [+short] nom [A]', 'Interroger la résolution simulée.', (S, argv) => {
  const args = argv.filter(arg => arg !== '+short' && arg !== 'A');
  const query = one(args, 'dig [+short] nom [A]');
  const answer = Z.dnsProbe(S.L, S.host, query);
  if (answer.status === 'TIMEOUT') return result(';; communications error to 192.0.2.53#53: timed out', 9);
  return argv.includes('+short') ? answer.address ?? '' : ';; ->>HEADER<<- status: ' + answer.status + '\n' +
    (answer.address ? '\n;; ANSWER SECTION:\n' + query + '. 60 IN A ' + answer.address : '');
});
add('getent', 'getent hosts nom', 'Résoudre un nom avec le résolveur du poste.', (S, argv) => {
  required(argv.length === 2 && argv[0] === 'hosts', 'usage: getent hosts nom');
  const answer = Z.dnsProbe(S.L, S.host, argv[1]);
  return result(answer.address ? answer.address + ' ' + argv[1] : '', answer.address ? 0 : 2);
});
add('ping', 'ping [-c nombre] nom', 'Tester l’accessibilité IP du point de présence simulé.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-c': true });
  const query = one(args, 'ping [-c nombre] nom');
  const count = flags['-c'] === undefined ? 4 : integer(flags['-c'], 1, 10, 'ping');
  const lookup = Z.dnsProbe(S.L, S.host, query);
  if (!lookup.address) return result('ping: ' + query + ': Name or service not known', 2);
  if (query !== 'acces.aurora-sport.fr' || !S.L.health.pep) {
    return result(count + ' packets transmitted, 0 received, 100% packet loss', 1);
  }
  const lines = Array.from({ length: count }, (_, n) => '64 bytes from ' + lookup.address +
    ': icmp_seq=' + (n + 1) + ' ttl=56 time=' + (23 + n % 3) + ' ms');
  return [...lines, count + ' packets transmitted, ' + count + ' received, 0% packet loss'].join('\n');
});
add('curl', 'curl [-I] [-s] [-S] [-v] [-f] https://nom/', 'Tester une publication HTTPS avec la session locale.', (S, argv) => {
  const tokens = argv.flatMap(arg => /^-[IsSvf]{2,}$/.test(arg) ? arg.slice(1).split('').map(char => '-' + char) : [arg]);
  const { args, flags } = takeFlags(tokens, { '-I': false, '-s': false, '-S': false, '-v': false, '-f': false, '--max-time': true });
  const url = one(args, 'curl [options] https://nom/');
  const match = /^https:\/\/([^/:?#]+)(?:\/[^\s]*)?$/.exec(url);
  if (!match) return result('curl: (3) URL rejected: valid HTTPS URL required', 3);
  const app = Z.appByName(S.L.active, match[1]);
  const dns = Z.dnsProbe(S.L, S.host, match[1]);
  const quiet = flags['-s'] && !flags['-S'];
  if (!dns.address) return result(quiet ? '' : 'curl: (6) Could not resolve host: ' + match[1], 6);
  if (!app || app.protocol !== 'https') return result(quiet ? '' : 'curl: (7) Failed to connect to ' + match[1] + ' port 443', 7);
  const attempt = Z.connect(S.L, S.host, app.id);
  if (attempt.verdict === 'unavailable') return result(quiet ? '' : 'curl: (7) ' + attempt.code + ' — ' + attempt.reason, 7);
  if (flags['--max-time'] !== undefined) integer(flags['--max-time'], 1, 300, 'curl');
  const status = { allow: 200, challenge: 401, deny: 403 }[attempt.verdict];
  if (flags['-f'] && status >= 400) return result(quiet ? '' : 'curl: (22) The requested URL returned error: ' + status, 22);
  const headers = 'HTTP/2 ' + status + '\ncontent-type: text/plain\nx-aurora-event: ' + attempt.id;
  const verbose = flags['-v'] ? '* Connected to ' + match[1] + ' (' + dns.address + ')\n* TLSv1.3\n' : '';
  return verbose + (flags['-I'] ? headers : attempt.reason);
});
add('nc', 'nc -z [-v] hôte port', 'Tester un service TCP publié avec l’agent.', (S, argv) => {
  const args = argv.flatMap(arg => arg === '-zv' || arg === '-vz' ? ['-z', '-v'] : [arg]);
  const parsed = takeFlags(args, { '-z': false, '-v': false, '-w': true });
  required(parsed.args.length === 2 && parsed.flags['-z'], 'usage: nc -z [-v] hôte port');
  const [name, rawPort] = parsed.args;
  const port = integer(rawPort, 1, 65535, 'nc');
  const app = Z.appByName(S.L.active, name);
  if (!app || app.port !== port || !app.enabled) return result('nc: connect to ' + name + ' port ' + port + ' (tcp) failed: Connection refused', 1);
  const verdict = Z.connect(S.L, S.host, app.id);
  return verdict.verdict === 'allow' ? (parsed.flags['-v'] ? 'Connection to ' + name + ' ' + port + ' port [tcp/*] succeeded!' : '') :
    result('nc: ' + verdict.code + ' — ' + verdict.reason, 1);
});
add('systemctl', 'systemctl status|is-active|start|stop|restart aurora-ztna', 'Exploiter le service agent simulé.', (S, argv) => {
  const [verb, service] = argv;
  required(argv.length === 2 && ['aurora-ztna', 'aurora-ztna.service'].includes(service), 'Unit ' + service + ' could not be found.');
  const active = device(S).agent;
  if (verb === 'is-active') return result(active ? 'active' : 'inactive', active ? 0 : 3);
  if (verb === 'status') return result('● aurora-ztna.service - Aurora ZTNA agent\n     Loaded: loaded\n     Active: ' + (active ? 'active (running)' : 'inactive (dead)'), active ? 0 : 3);
  required(['start', 'stop', 'restart'].includes(verb), 'Unknown command verb ' + verb);
  Z.updateEndpoint(S.L, S.host, { agent: verb !== 'stop' });
  return '';
});
add('journalctl', 'journalctl -u aurora-ztna [-n nombre] [--no-pager]', 'Consulter les événements locaux du poste.', (S, argv) => {
  const { args, flags } = takeFlags(argv, { '-u': true, '-n': true, '--no-pager': false });
  required(!args.length && (!flags['-u'] || /^aurora-ztna(?:\.service)?$/.test(flags['-u'])), 'journalctl: invalid unit');
  const count = flags['-n'] === undefined ? 10 : integer(flags['-n'], 0, 300, 'journalctl');
  const rows = S.L.ev.filter(row => row.device === S.host);
  return rows.slice(Math.max(0, rows.length - count))
    .map(row => instant(row.time) + ' ' + S.host + ' aurora-ztna: ' + row.kind + ' ' + (row.code ?? row.app ?? row.id)).join('\n') || '-- No entries --';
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
        const value = handler ? handler.fn(S, args, stdin) : result(name + ': command not found', 127);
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
  if (args.length === 1) values = [...commands.keys()];
  else if (args[0] === 'ztna' && args.length === 2) values = Object.keys(ztnaHelp);
  else if (args[0] === 'ztna' && ['test', 'explain'].includes(args[1])) values = S.L.active.apps.flatMap(app => [app.id, app.fqdn]);
  else if (args[0] === 'ztna' && args[1] === 'context') values = Z.contexts;
  else if (args[0] === 'ztna' && args[1] === 'traffic') values = args.length === 3 ? Z.destinations.map(item => item.id) :
    args.length === 4 ? ['visit', 'upload'] : Z.dataClasses;
  else if (args[0] === 'systemctl') values = args.length === 2 ? ['status', 'is-active', 'start', 'stop', 'restart'] : ['aurora-ztna'];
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
  if (/^(Erreur|curl:|nc:|ping:|;; communications)|DEFAULT_DENY|RULE_DENY|UNREACHABLE|MFA_REQUIRED/.test(line)) return 'err';
  if (/^(MFA validée|Connection to|HTTP\/2 200)|\bALLOW\b/.test(line)) return 'okk';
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
    { x: 300, y: 120, w: 142, label: 'PEP', sub: L.health.pep ? 'Point de présence Paris' : 'Indisponible' },
    { x: 300, y: 23, w: 142, label: 'PDP', sub: L.health.pdp ? 'Politique v' + L.version : 'Indisponible' },
    { x: 518, y: 120, w: 169, label: 'Connecteurs', sub: L.connectors.filter(node => node.online && !node.drained).length + ' en service' },
    { x: 518, y: 220, w: 169, label: 'Origines privées', sub: 'Siège · stade · Paris' }
  ];
  svg.innerHTML = root + '<g class="zt-topo"><path class="zt-topo-control" d="M371 81 V120"/>' + links +
    '<path class="zt-topo-link" d="M442 149 H518 M603 178 V220"/>' + clients +
    blocks.map(block => '<rect class="zt-topo-box" x="' + block.x + '" y="' + block.y + '" width="' + block.w +
      '" height="58" rx="8"/><text x="' + (block.x + 12) + '" y="' + (block.y + 22) + '">' + esc(block.label) +
      '</text><text class="zt-topo-sub" x="' + (block.x + 12) + '" y="' + (block.y + 43) + '">' + esc(block.sub) +
      '</text>').join('') + '</g>';
}

G.ENGINE = {
  createLab: Z.createLab, snapshot: Z.snapshot, restore: Z.restore, api: Z,
  session, exec, complete, help, classify, drawTopo, noHelpKey: true,
  prompt: S => S.user + '@' + S.host + ':' + (S.cwd.startsWith(S.env.HOME) ? '~' + S.cwd.slice(S.env.HOME.length) : S.cwd) + '$ ',
  tabInfo: (L, host) => {
    const endpoint = byId(L.devices, host);
    return { ok: !!endpoint?.internet, label: endpoint?.agent ? 'Agent actif · ' + label(endpoint.context) : 'Accès navigateur' };
  },
  legend: '<span class="zt-topo-legend">Trait continu · données / pointillé · contrôle</span>',
  consoles: L => [{
    id: 'sse', label: 'Console SSE', icon: 'shield', url: 'acces.aurora-sport.fr/#overview',
    mount: (el, ctx) => Z.mount(el, { ...ctx, L: ctx.L ?? L })
  }]
};
})(typeof window !== 'undefined' ? window : globalThis);
