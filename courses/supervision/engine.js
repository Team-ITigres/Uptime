(function (G) {
'use strict';

const X = G.SUP;
const A = X.api;
const own = (o,k) => Object.hasOwn(o,k);
const status = (out = '', code = 0, flags = {}) => ({ out: String(out), code, ...flags });
const fail = (message, code = 1) => status(message, code);
const join = args => args.join(' ');
const padTable = rows => {
  const widths = rows[0].map((_, i) => Math.max(...rows.map(row => String(row[i] ?? '').length)));
  return rows.map(row => row.map((field, i) => i === row.length - 1 ? field : String(field).padEnd(widths[i])).join('  ')).join('\n');
};

function shellTokens(source, S) {
  const tokens = [];
  let word = '', quote = '', touched = false;
  function flush() { if (touched) tokens.push({ value: word, op: false }); word = ''; touched = false; }
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote === "'") {
      if (c === "'") quote = ''; else word += c;
      continue;
    }
    if (c === '\\') {
      if (i + 1 >= source.length) throw Error('bash: unexpected end of input');
      const next = source[++i];
      word += quote === '"' && !['"', '\\', '$'].includes(next) ? '\\' + next : next;
      touched = true;
      continue;
    }
    if (c === quote) { quote = ''; continue; }
    if (!quote && (c === '"' || c === "'")) { quote = c; touched = true; continue; }
    if (!quote && /\s/.test(c)) { flush(); continue; }
    if (!quote && c === '#' && !touched) break;
    if (!quote) {
      const match = /^(2>&1|&&|\|\||>>|<<-?|[|;<>])/.exec(source.slice(i));
      if (match && (match[1] !== '2>&1' || !touched)) {
        flush(); tokens.push({ value: match[1], op: true }); i += match[1].length - 1; continue;
      }
    }
    if (c === '$') {
      const match = /^(\?|[A-Za-z_][\w]*|\{[A-Za-z_][\w]*\})/.exec(source.slice(i+1));
      if (match) {
        const name = match[1].replace(/[{}]/g,'');
        word += name === '?' ? S.last : S.env[name] || '';
        i += match[1].length; touched = true; continue;
      }
    }
    word += c; touched = true;
  }
  if (quote) throw Error('bash: unexpected EOF while looking for matching ' + quote);
  flush();
  return tokens;
}
function shellPlan(tokens) {
  const jobs = [];
  let words = [], redirects = [], stages = [], condition = ';';
  function stage() {
    if (!words.length && !redirects.length) throw Error('bash: syntax error near unexpected token');
    stages.push({ words, redirects }); words = []; redirects = [];
  }
  function job(next) { stage(); jobs.push({ condition, stages }); stages = []; condition = next; }
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token.op) { words.push(token.value); continue; }
    const op = token.value;
    if (op === '|') stage();
    else if ([';','&&','||'].includes(op)) job(op);
    else if (op === '2>&1') redirects.push({ op });
    else {
      const operand = tokens[++i];
      if (!operand || operand.op) throw Error('bash: syntax error near unexpected token ' + (operand?.value || 'newline'));
      redirects.push({ op, file: operand.value });
    }
  }
  if (words.length || redirects.length || stages.length) job(';');
  else if (condition !== ';') throw Error('bash: syntax error: unexpected end of file');
  return jobs;
}
const fileTree = {
  '/etc/hostname': 'mon01\n',
  '/etc/hosts': '127.0.0.1 localhost\n10.20.0.45 mon01\n10.99.0.2 fw01\n172.16.10.10 web01\n',
  '/etc/prometheus/prometheus.yml': 'global:\n  scrape_interval: 30s\nscrape_configs:\n  - job_name: node\n    static_configs:\n      - targets: ["mon01:9100", "srv-fichiers01:9100"]\n  - job_name: billetterie\n    static_configs:\n      - targets: ["web01:9187"]\n',
  '/home/quentin/README': 'Mon01 · compte atelier. Commandes disponibles : help\n',
  '/etc/centreon/poller.conf': 'address=10.20.0.45\nname=central\ntimezone=Europe/Paris\n',
  '/etc/snmp/snmp.conf': 'defVersion 3\n'
};
const directories = ['/', '/tmp', '/var', '/var/log', '/home', '/home/quentin', '/etc', '/etc/prometheus', '/etc/centreon', '/etc/snmp'];
function session(L, name) {
  const fs = L.workspace || (L.workspace = {});
  const router = String(name || 'mon01');
  L.R[router] = { out: [] };
  return { L, router, fs, cwd: '/home/quentin', last: 0, env: Object.assign(Object.create(null), {
    USER: 'quentin', HOME: '/home/quentin', HOSTNAME: router, PWD: '/home/quentin', SHELL: '/bin/bash'
  }) };
}
function path(S, input) {
  const name = String(input).replace(/^~(?=\/|$)/,S.env.HOME);
  const parts = (name.startsWith('/') ? name : S.cwd + '/' + name).split('/');
  const stack = [];
  for (const part of parts) {
    if (part === '..') stack.pop(); else if (part && part !== '.') stack.push(part);
  }
  return '/' + stack.join('/');
}
function read(S, name) {
  const p = path(S,name);
  if (own(S.fs,p)) return S.fs[p];
  if (p === '/var/log/messages') return S.L.ev.map(r => lineLog(r)).join('\n') + '\n';
  if (own(fileTree,p)) return fileTree[p];
  throw Error('cat: ' + name + ': No such file or directory');
}
function write(S, file, value, append) {
  const p = path(S,file);
  if (directories.includes(p)) throw Error('bash: ' + file + ': Is a directory');
  if (!(p.startsWith('/tmp/') || p.startsWith('/home/quentin/'))) throw Error('bash: ' + file + ': Permission denied');
  const previous = append && (S.fs[p] ?? fileTree[p]) || '';
  if (previous.length + value.length > 200000) throw Error('bash: ' + file + ': File too large');
  S.fs[p] = previous + value;
  S.L.ver++;
}
function options(args, definition, switches = []) {
  const flags = Object.create(null), pos = [];
  let done = false;
  function put(flag, value) {
    if (flag === '--data-urlencode') (flags[flag] ??= []).push(value);
    else flags[flag] = value;
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!done && a === '--') { done = true; continue; }
    if (done || !a.startsWith('-') || a === '-' || /^-\d/.test(a)) { pos.push(a); continue; }
    const long = /^(--[^=]+)=(.*)$/.exec(a);
    if (long && definition.includes(long[1])) { put(long[1], long[2]); continue; }
    if (switches.includes(a)) { put(a, true); continue; }
    if (definition.includes(a)) {
      if (i + 1 >= args.length) throw Error('option requires an argument -- ' + a);
      put(a, args[++i]); continue;
    }
    const short = /^(-[a-zA-Z])(.+)$/.exec(a);
    if (short && definition.includes(short[1])) { put(short[1],short[2]); continue; }
    if (short && [...a.slice(1)].every(c => switches.includes('-'+c))) {
      for (const c of a.slice(1)) put('-'+c,true);
      continue;
    }
    throw Error('invalid option -- ' + a);
  }
  return { flags,pos };
}
function int(value, fallback, low = 1, high = 10000) {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < low || n > high) throw Error('invalid numeric argument: ' + value);
  return n;
}
function entry(S, key) { return A.get(S.L.services, key, 'Service'); }
function targetHost(S, name) {
  const h = A.hostBy(S.L, name);
  if (!h) throw Error('Could not resolve host: ' + name);
  return h;
}
function timestamp(t) { return new Date(t * 1000).toISOString().replace('.000Z','Z'); }
function lineLog(record, json) {
  return json ? JSON.stringify(record) : [timestamp(record.time), record.source, record.level.toUpperCase(), record.message].join(' ');
}
function monitoring(S, args) {
  const [op,...rest] = args;
  const L = S.L;
  if (!op || op === 'help') return status(Object.entries(monitorHelp).map(([name,help]) => 'monctl ' + name + ' ' + help).join('\n'));
  if (op === 'hosts') return status(padTable([['HOST','ADDRESS','SITE','STATE'],...Object.values(L.hosts).map(h => [h.id,h.ip,h.site,A.hostState(L,h)])]));
  if (op === 'services') {
    const rows = Object.values(L.services).filter(s => !rest[0] || rest[0] === s.host);
    return status(padTable([['SERVICE','MODE','HARD','SOFT','ATTEMPT'],...rows.map(s => [s.id,s.mode,s.hard,s.soft,s.count + '/' + s.attempts])]));
  }
  if (op === 'show') return status(JSON.stringify(A.serviceView(L,entry(S,rest[0])),null,2));
  if (op === 'rules') return status(padTable([['RULE','TARGET','WHEN','TEAM','ACTIVE'],...Object.values(L.rules).map(r => [r.id,r.target,r.state,r.team,L.alerts[r.id] ? 'yes' : 'no'])]));
  if (op === 'targets') return status(padTable([['INSTANCE','JOB','HTTP','INTERVAL'],...Object.values(L.targets).map(t => [
    t.id,t.job,t.enabled ? A.endpoint(L,t.host,t.port,t.path).status : 'disabled',t.interval+'s'
  ])]));
  if (op === 'slo') {
    const s = A.get(L.slos,rest[0],'SLO');
    return status(JSON.stringify(A.sloReport(L,s),null,2));
  }
  if (op === 'capacity') {
    const c = A.capacity(L,entry(S,rest[0]),int(rest[1],30,1,90),int(rest[2],85,1,100));
    const { series, ...summary } = c;
    return status(JSON.stringify(summary,null,2));
  }
  if (op === 'flows') {
    const { flags } = options(rest,['--by','--exporter','--minutes','--port','--limit','--order']);
    const rows = A.flowRecords(L,{ start:L.now-int(flags['--minutes'],15,1,1440)*60, exporter:flags['--exporter'],port:flags['--port'] });
    const data = A.topTalkers(rows,flags['--by'] || 'src',flags['--order'] || 'bytes');
    const out = data.slice(0,int(flags['--limit'],10,1,100));
    A.observe(L,'flows',flags['--exporter'] || 'all',{ first:out[0]?.key, count:rows.length });
    return status(padTable([['GROUP','BYTES','PACKETS','RECORDS','ESTIMATE'],...out.map(r => [r.key,r.bytes,r.packets,r.records,r.sampled?'yes':'no'])]));
  }
  if (op === 'logs') {
    const { flags } = options(rest,['--kind','--level','--source','--search','-n'],['--json']);
    const rows = A.logSearch(L,{ kind:flags['--kind'],level:flags['--level'],source:flags['--source'],search:flags['--search'] }).slice(0,int(flags['-n'],30,1,500));
    if (flags['--search']) A.observe(L,'logs',flags['--search'],{ count:rows.length });
    return status(rows.map(r => lineLog(r,flags['--json'])).join('\n'));
  }
  if (op === 'service') {
    const { flags,pos } = options(rest,['--host','--name','--profile','--warning','--critical','--period','--mode','--attempts','--interval','--retry','--freshness','--depends'],['--enable','--disable']);
    const key = pos[0];
    const current = own(L.services,key) ? L.services[key] : {};
    const host = flags['--host'] ?? current.host;
    const name = flags['--name'] ?? current.name;
    const profile = flags['--profile'] ?? current.profile;
    const preset = X.profiles[profile];
    if (!preset || !host || !name) throw Error('usage: monctl service ID or --host HOST --name NAME --profile PROFILE');
    const args = { ...current, host,name,profile,
      warning: flags['--warning'] ?? current.warning ?? preset.warning, critical:flags['--critical'] ?? current.critical ?? preset.critical,
      period:flags['--period'] ?? current.period ?? '24x7', mode:flags['--mode'] ?? current.mode ?? 'active', attempts:flags['--attempts'] ?? current.attempts ?? 3,
      interval:flags['--interval'] ?? current.interval ?? 60, retry:flags['--retry'] ?? current.retry ?? 30,
      freshness:flags['--freshness'] ?? current.freshness ?? 180, dependency:flags['--depends'] ?? current.dependency ?? '',
      enabled:flags['--enable'] || (!flags['--disable'] && current.enabled !== false) };
    return status('Saved ' + A.act(L,'service',args,'terminal'));
  }
  if (op === 'host') {
    const { flags,pos } = options(rest,['--ip','--site','--team','--label','--parent'],['--disable','--enable']);
    const key = pos[0], current = own(L.hosts,key) ? L.hosts[key] : {};
    return status('Saved ' + A.act(L,'host',{ ...current, id:key, ip:flags['--ip'] ?? current.ip, site:flags['--site'] ?? current.site,
      team:flags['--team'] ?? current.team,label:flags['--label'] ?? current.label,parent:flags['--parent'] ?? current.parent,
      enabled:flags['--enable'] || (!flags['--disable'] && current.enabled !== false) },'terminal'));
  }
  if (op === 'rule') {
    const { flags,pos } = options(rest,['--target','--state','--hold','--period','--team','--escalate','--after','--runbook'],['--disable','--enable']);
    const key = pos[0], current = own(L.rules,key) ? L.rules[key] : {};
    return status('Saved ' + A.act(L,'rule',{ ...current,id:key,
      target:flags['--target'] ?? current.target,state:flags['--state'] ?? current.state ?? 'CRITICAL',
      hold:flags['--hold'] ?? current.hold ?? 120,period:flags['--period'] ?? current.period ?? '24x7',
      team:flags['--team'] ?? current.team,escalate:flags['--escalate'] ?? current.escalate,
      escalateAfter:flags['--after'] ?? current.escalateAfter,runbook:flags['--runbook'] ?? current.runbook,
      enabled:flags['--enable'] || (!flags['--disable'] && current.enabled !== false) },'terminal'));
  }
  if (op === 'target') {
    const { flags,pos } = options(rest,['--job','--path','--interval'],['--enable','--disable']);
    const [host,port] = String(pos[0]).split(':');
    const current = own(L.targets,pos[0]) ? L.targets[pos[0]] : {};
    return status('Saved ' + A.act(L,'target',{
      host,port,job:flags['--job'] ?? current.job ?? 'node',path:flags['--path'] ?? current.path ?? '/metrics',
      interval:flags['--interval'] ?? current.interval ?? 30,enabled:flags['--enable'] || (!flags['--disable'] && current.enabled !== false)
    },'terminal'));
  }
  if (op === 'collector') {
    const { flags,pos } = options(rest,['--protocol','--sample'],['--disable','--enable']);
    const c = A.get(L.collectors,pos[0],'Exportateur');
    return status('Saved ' + A.act(L,'collector',{ host:c.host, protocol:flags['--protocol'] ?? c.protocol, sampling:flags['--sample'] ?? c.sampling,
      enabled:flags['--enable'] || (!flags['--disable'] && c.enabled) },'terminal'));
  }
  const ops = {
    check: () => ['check',{ id:rest[0] }],
    passive: () => ['passive',{ id:rest[0],code:rest[1],output:join(rest.slice(2)) }],
    ack: () => ['ack',{ id:rest[0],duration:rest[1],text:join(rest.slice(2)) }],
    unack: () => ['unack',{ id:rest[0] }],
    wait: () => ['time',{ seconds:rest[0] }],
    snmp: () => ['snmp',{ host:rest[0],version:rest[1] }],
    window: () => ['window',{ target:rest[0],delay:rest[1],duration:rest[2],reason:join(rest.slice(3)) }],
    cancel: () => ['cancelWindow',{ id:rest[0] }],
    note: () => ['note',{ id:rest[0],topic:rest[1],title:rest[2],body:join(rest.slice(3)) }]
  };
  if (!own(ops,op)) return fail('monctl: unknown subcommand ' + op,2);
  const [name,payload] = ops[op]();
  return status('OK: ' + A.act(L,name,payload,'terminal'));
}
const monitorHelp = {
  hosts:'', services:'[HOST]', show:'HOST/SERVICE', rules:'', targets:'', slo:'ID', capacity:'HOST/SERVICE [DAYS] [LIMIT]',
  flows:'[--exporter HOST] [--by src|dst|app|conversation|exporter] [--minutes N] [--port N] [--limit N]',
  logs:'[--kind TYPE] [--level LEVEL] [--source HOST] [--search TEXT] [-n N] [--json]',
  service:'ID [--warning N --critical N --depends ID --mode active|passive --attempts N --interval N --retry N --freshness N --period NAME]',
  host:'HOST [--ip IPv4 --site SITE --team TEAM --label TEXT --parent HOST]',
  rule:'RULE [--target ID --state STATE --hold SECONDS --team TEAM --period PERIOD --escalate TEAM --after SECONDS --runbook TEXT]',
  target:'HOST:PORT [--job NAME --path PATH --interval SECONDS --enable|--disable]',
  collector:'HOST [--protocol NAME --sample N --enable|--disable]', snmp:'HOST 2c|3',
  check:'HOST/SERVICE', passive:'HOST/SERVICE CODE OUTPUT', ack:'HOST/SERVICE SECONDS COMMENT', unack:'HOST/SERVICE',
  wait:'SECONDS', window:'HOST[/SERVICE] DELAY DURATION REASON', cancel:'MAINTENANCE-ID', note:'ID investigation|capacity|handoff TITLE BODY'
};

function snmp(S, args, walk) {
  if (args.includes('-h') || args.includes('--help') || args.length === 0) return status(snmpHelp);
  const { flags, pos } = options(args, ['-v','-c','-l','-u','-a','-A','-x','-X','-t','-r'],['-On','-Oq','-Oqv','-Ov']);
  const host = pos.shift();
  if (!host) throw Error('No hostname specified.');
  const version = flags['-v'] || '3';
  if (!['2c','3'].includes(version)) throw Error('Invalid version specified after -v flag: ' + version);
  if (version === '2c' && !flags['-c']) throw Error('No community name specified.');
  if (version === '3' && !flags['-u']) throw Error('No securityName specified.');
  if (!pos.length && walk) pos.push('1.3.6.1.2.1');
  if (!pos.length || (walk && pos.length !== 1)) throw Error('Missing or invalid object identifier.');
  const out = [];
  for (const oid of pos) {
    const rows = A.snmpQuery(S.L,host,{ walk,oid,version,community:flags['-c'],user:flags['-u'],level:flags['-l'],
      auth:flags['-a'],priv:flags['-x'],authKey:flags['-A'],privKey:flags['-X'] });
    if (!rows.length) {
      out.push((flags['-On'] ? '.' + A.resolveOid(oid) : oid) + ' = ' + (walk ? 'No more variables left in this MIB View' : 'No Such Instance currently exists at this OID'));
    }
    for (const row of rows) {
      const key = flags['-On'] ? '.' + row.oid : row.name;
      if (flags['-Oqv'] || flags['-Ov']) out.push(String(row.value));
      else if (flags['-Oq']) out.push(key + ' ' + row.value);
      else out.push(key + ' = ' + row.type + ': ' + (row.type === 'STRING' ? JSON.stringify(row.value) : row.value));
    }
  }
  return status(out.join('\n'));
}
const snmpHelp = 'Usage: snmpget|snmpwalk [OPTIONS] AGENT OID\n  -v 2c -c COMMUNITY\n  -v 3 -l authPriv -u USER -a SHA-256 -A AUTH -x AES -X PRIV\n  -On numeric OIDs · -Oqv values only · -t timeout · -r retries';
function probe(S, args, profile, label) {
  if (!args.length || args.includes('--help') || args.includes('-h')) return status('Usage: ' + label + ' -H HOST [-w WARNING] [-c CRITICAL] [-t TIMEOUT]');
  const { flags } = options(args,['-H','--hostname','-w','--warning','-c','--critical','-t','-I','-p','-u','-s','-S','-C','-o','-P'],['-4','-6']);
  const h = targetHost(S,flags['-I'] || flags['-H'] || flags['--hostname']);
  let selected = profile;
  if (profile === 'snmp') {
    const version = flags['-P'] || '2c';
    const rows = A.snmpQuery(S.L,h.id,{ version,community:flags['-C'],oid:flags['-o'] || 'sysName.0',walk:false });
    if (!rows.length) return fail('SNMP UNKNOWN - No Such Instance',3);
    return status('SNMP OK - ' + rows[0].value);
  }
  if (profile === 'tcp') {
    const port = int(flags['-p'],443,1,65535);
    const open = [443,22,80].includes(port) || !!S.L.endpoints[h.id]?.[port];
    if (!open || A.hostState(S.L,h) !== 'UP') return fail('TCP CRITICAL - Connection refused',2);
    selected = 'ping';
  }
  const profileSpec = X.profiles[selected];
  const s = S.L.services[h.id + '/' + selected] || { id:h.id+'/'+selected,host:h.id,profile:selected };
  let warning = flags['-w'] ?? flags['--warning'], critical = flags['-c'] ?? flags['--critical'];
  if (label === 'check_ping') {
    const parsePing = (v, latency, loss) => {
      if (v == null) return [latency,loss];
      const m = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)%$/.exec(v);
      if (!m || +m[2] > 100) throw Error('check_ping: threshold must be RTA,packet_loss%');
      return [+m[1],+m[2]];
    };
    const [w,wl] = parsePing(warning,profileSpec.warning,20), [c,cl] = parsePing(critical,profileSpec.critical,60);
    if (w >= c || wl >= cl) throw Error('check_ping: Warning threshold must be below critical threshold');
    const result = A.activeResult(S.L,s,S.L.now,{warning:w,critical:c});
    const lossSvc = S.L.services[h.id+'/loss'] || { id:h.id+'/loss',host:h.id,profile:'loss' };
    const loss = result.value === null ? 100 : A.signal(S.L,lossSvc,S.L.now);
    const code = Math.max(X.states.indexOf(result.state),loss >= cl ? 2 : loss >= wl ? 1 : 0);
    A.observe(S.L,'plugin',label+'/'+h.id,{ code,value:result.value,loss });
    return status('PING '+X.states[code]+' - Packet loss = '+loss+'%, RTA = '+(result.value ?? 'U')+
      ' ms|rta='+(result.value ?? 'U')+'ms;'+w+';'+c+';0 pl='+loss+'%;'+wl+';'+cl+';0;100',code);
  }
  const factor = label === 'check_http' || label === 'check_tcp' ? 1000 : 1;
  warning = warning === undefined ? profileSpec.warning : Number(warning) * factor;
  critical = critical === undefined ? profileSpec.critical : Number(critical) * factor;
  if (!Number.isFinite(warning) || !Number.isFinite(critical) || warning < 0 || warning >= critical) throw Error(label + ': invalid threshold');
  const result = A.activeResult(S.L,s,S.L.now,{ warning,critical });
  const code = X.states.indexOf(result.state);
  const name = label.replace('check_','').toUpperCase();
  A.observe(S.L,'plugin',label+'/'+h.id,{ code,value:result.value });
  return status(name+' '+result.state+' - '+result.output+'|value='+(result.value ?? 'U')+';'+warning+';'+critical,code);
}
function ping(S,args) {
  const { flags,pos } = options(args,['-c','-W','-i'],['-n','-4','-q']);
  const count = int(flags['-c'],4,1,20);
  const h = targetHost(S,pos[0]);
  const reachable = A.hostState(S.L,h) === 'UP';
  const base = A.signal(S.L, S.L.services[h.id+'/ping'] || {id:h.id+'/ping',host:h.id,profile:'ping'}, S.L.now);
  const out = ['PING '+h.id+' ('+h.ip+') 56(84) bytes of data.'];
  if (reachable && !flags['-q']) for (let i=1;i<=count;i++) out.push('64 bytes from '+h.ip+': icmp_seq='+i+' ttl=63 time='+base+' ms');
  out.push('', '--- '+h.id+' ping statistics ---', count+' packets transmitted, '+(reachable?count:0)+' received, '+(reachable?0:100)+'% packet loss');
  A.observe(S.L,'ping',h.id,{ reachable,count });
  return status(out.join('\n'),reachable?0:1);
}
function query(S,args) {
  const { flags,pos } = options(args,['--start','--end','--step'],['--json']);
  const expression = join(pos);
  if (!expression) return fail('usage: promql [--json] EXPRESSION',2);
  const when = flags['--end'] === undefined ? S.L.now : Number(flags['--end']);
  if (!Number.isFinite(when)) return fail('invalid end time',2);
  const result = A.promQuery(S.L,expression,{ start:flags['--start'] === undefined ? undefined : Number(flags['--start']),end:when,step:Number(flags['--step'] ?? 30) });
  A.observe(S.L,'prom',expression,{ kind:result.kind, size:result.rows?.length ?? 1 });
  if (flags['--json']) return status(JSON.stringify(A.promJSON(result,when),null,2));
  if (result.kind === 'scalar') return status(result.value);
  const out = result.rows.map(r => (r.name || '')+'{'+A.labelString(r.labels)+'}  '+(r.points ? r.points.map(([t,v]) => '['+t+','+v+']').join(' ') : r.value));
  return status(out.join('\n'));
}
function curl(S,args) {
  const { flags,pos } = options(args,['--data-urlencode','-o','--output','-w','--write-out','--max-time','-m','-X'],['-s','--silent','-S','-f','--fail','-i','-I','-G','--get','-v']);
  if (pos.length !== 1) return fail('curl: no URL specified or multiple URLs unsupported',2);
  let u;
  try { u = new URL(pos[0].includes('://') ? pos[0] : 'http://'+pos[0]); } catch { return fail('curl: (3) URL rejected: Malformed input to a URL function',3); }
  if (!['http:','https:'].includes(u.protocol)) return fail('curl: (1) Protocol not supported',1);
  const hostName = u.hostname.replace(/\.aurora\.local$/i,'');
  const h = A.hostBy(S.L,hostName);
  if (!h && !['localhost','127.0.0.1'].includes(hostName)) return fail('curl: (6) Could not resolve host: '+u.hostname,6);
  const host = h?.id || 'mon01';
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  const params = new URLSearchParams(u.search);
  for (const data of flags['--data-urlencode'] || []) {
    const ix = data.indexOf('=');
    if (ix >= 0) params.append(data.slice(0,ix),data.slice(ix+1));
  }
  let body = '', http = 0;
  if ((port === 9090 && host === 'mon01') || (port === 80 && host === 'mon01' && u.pathname.startsWith('/api/v1/'))) {
    if (['/api/v1/query','/api/v1/query_range'].includes(u.pathname)) {
      try {
        const expression = params.get('query');
        const end = params.has('end') ? Number(params.get('end')) : params.has('time') ? Number(params.get('time')) : S.L.now;
        const range = u.pathname.endsWith('_range');
        if (range && !['start','end','step'].every(k => params.has(k))) throw Error('start, end and step are required');
        const result = A.promQuery(S.L,expression,range ? { start:Number(params.get('start')),end,step:Number(params.get('step')) } : { end });
        body = JSON.stringify(A.promJSON(result,end));
        http = 200;
        A.observe(S.L,'prom',expression,{ kind:result.kind,size:result.rows?.length ?? 1 });
      } catch (error) {
        http = 400;
        body = JSON.stringify({ status:'error',errorType:'bad_data',error:error.message });
      }
    } else if (u.pathname === '/api/v1/targets') {
      http = 200;
      body = JSON.stringify({ status:'success',data:{ activeTargets:Object.values(S.L.targets).filter(t=>t.enabled)
        .map(t=>({ labels:{instance:t.id,job:t.job},health:A.endpoint(S.L,t.host,t.port,t.path).status===200?'up':'down',scrapeUrl:'http://'+t.id+t.path })) } });
    } else { http = 404; body = '404 page not found'; }
  } else {
    const e = A.exposition(S.L,host,port,u.pathname);
    http = e.status;
    body = e.body || (http === 404 ? '404 page not found' : '');
    if (http === 200) A.observe(S.L,'exporter',host+':'+port,{ path:u.pathname,status:http });
  }
  if (!http) return fail('curl: (7) Failed to connect to '+u.hostname+' port '+port+': Connection refused',7);
  if ((flags['-f'] || flags['--fail']) && http >= 400) return fail('curl: (22) The requested URL returned error: '+http,22);
  const header = 'HTTP/1.1 '+http+' '+({200:'OK',400:'Bad Request',404:'Not Found'}[http] || '')+'\nContent-Type: '+(body.startsWith('{')?'application/json':'text/plain')+'\n';
  if (flags['-I'] || flags['-X'] === 'HEAD') body = header;
  else if (flags['-i']) body = header+'\n'+body;
  const output = flags['-o'] || flags['--output'];
  if (output) { if (output !== '/dev/null') write(S,output,body,false); body = ''; }
  const fmt = flags['-w'] || flags['--write-out'];
  if (fmt) body += fmt.replace(/%\{http_code\}/g,String(http)).replace(/\\n/g,'\n');
  return status(body);
}
function grep(S,args,input) {
  const { flags,pos } = options(args,['-m','-e'],['-i','-v','-E','-F','-n','-c','-q','-x']);
  const term = flags['-e'] ?? pos.shift();
  if (term === undefined) return fail('Usage: grep [OPTION]... PATTERNS [FILE]...',2);
  if (term.length > 160 || !flags['-F'] && /(\([^)]*[+*][^)]*\)[+*]|\\[1-9])/.test(term)) return fail('grep: unsupported regular expression',2);
  const literal = flags['-F'] ? term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') : term;
  const re = new RegExp(flags['-x'] ? '^(?:'+literal+')$' : literal,flags['-i']?'i':'');
  const lines = (pos.length ? pos.map(p => read(S,p)).join('\n') : input).replace(/\n$/,'').split('\n');
  const matched = lines.flatMap((l,i) => re.test(l)!==!!flags['-v'] ? [flags['-n']?(i+1)+':'+l:l] : []).slice(0,int(flags['-m'],10000,0));
  return status(flags['-q'] ? '' : flags['-c'] ? matched.length : matched.join('\n'),matched.length?0:1);
}
function pipelineInput(S,pos,input) { return pos.length ? pos.map(p => read(S,p)).join('\n') : input; }
function commandList(S,args,stdin) {
  const { flags,pos } = options(args,['-n'],[]);
  return { text:pipelineInput(S,pos,stdin).replace(/\n$/,''), count:int(flags['-n'],10,0) };
}
function journal(S,args) {
  const { flags } = options(args,['-u','--unit','-n','--lines','-p','--priority','-o','--output','--since'],['--no-pager','-r','--reverse']);
  const map = { 'centengine':'check','centreon-engine':'check','prometheus':'system','snmptrapd':'trap','flow-collector':'network' };
  const unit = String(flags['-u'] || flags['--unit'] || '').replace(/\.service$/,'');
  const priority = flags['-p'] || flags['--priority'];
  const since = flags['--since'] ? Date.parse(flags['--since']) / 1000 : undefined;
  if (Number.isNaN(since)) return fail('Failed to parse timestamp: '+flags['--since']);
  if (unit && !own(map,unit)) return status('-- No entries --');
  const rows = A.logSearch(S.L,{ kind:map[unit],level:priority==='err'?'error':priority,start:since }).slice(0,int(flags['-n'] || flags['--lines'],30,1,500));
  if (!(flags['-r'] || flags['--reverse'])) rows.reverse();
  return status(rows.length ? rows.map(r => lineLog(r,(flags['-o'] || flags['--output']) === 'json')).join('\n') : '-- No entries --');
}
const commands = {
  help: (S,a) => status(a.length && own(usage,a[0]) ? usage[a[0]] : 'Commandes de l’atelier mon01\n'+Object.keys(commands).sort().join('  ')+'\nUtilise help COMMANDE ou monctl help.'),
  monctl: monitoring,
  snmpget: (S,a) => snmp(S,a,false), snmpwalk: (S,a) => snmp(S,a,true),
  snmptranslate: (S,a) => {
    const { flags,pos } = options(a,[],['-On','-IR','-Td']);
    if (pos.length !== 1) return fail('Usage: snmptranslate [-On|-Td] OID',2);
    const oid = A.resolveOid(pos[0]);
    const row = A.snmpRows(S.L,'fw01').find(x => x.oid === oid);
    return status(flags['-Td'] ? (row?.name ?? pos[0])+'\n  -- '+row?.type+'\n  ::= { .'+oid+' }' : flags['-On'] ? '.'+oid : row?.name ?? '.'+oid);
  },
  check_ping: (S,a) => probe(S,a,'ping','check_ping'), check_http: (S,a) => probe(S,a,'http','check_http'),
  check_tcp: (S,a) => probe(S,a,'tcp','check_tcp'), check_snmp: (S,a) => probe(S,a,'snmp','check_snmp'),
  check_load: (S,a) => probe(S,a,'cpu','check_load'),
  curl, ping, promql: query, journalctl: journal, grep,
  hostname: S => status(S.router),
  whoami: S => status(S.env.USER),
  date: (S,a) => status(a[0] === '+%s' ? S.L.now : timestamp(S.L.now)),
  pwd: S => status(S.cwd),
  cd: (S,a) => { const p=path(S,a[0] || S.env.HOME); if (!directories.includes(p)) return fail('bash: cd: '+(a[0] || p)+': No such file or directory'); S.cwd=p; S.env.PWD=p; return status(); },
  ls: (S,a) => {
    const {flags,pos}=options(a,[],['-l','-a','-h']);
    const target=path(S,pos[0] || '.');
    const all=[...new Set([...directories,...Object.keys(fileTree),...Object.keys(S.fs),'/var/log/messages'])];
    if (!all.includes(target)) return fail("ls: cannot access '"+(pos[0] || target)+"': No such file or directory",2);
    const rows=directories.includes(target) ? all.filter(p=>p!==target && p.slice(0,p.lastIndexOf('/'))===(target==='/'?'':target)) : [target];
    return status(rows.sort().map(p=>flags['-l'] ? (directories.includes(p)?'drwxr-xr-x':'-rw-r--r--')+' 1 quentin ops '+p.split('/').pop():p.split('/').pop()).join('\n'));
  },
  cat: (S,a,input) => status(a.length?a.map(p=>p==='-'?input:read(S,p)).join(''):input),
  echo: (S,a) => status(a[0]==='-n'?join(a.slice(1)):join(a)),
  printf: (S,a) => { let i=1; return status(String(a[0] || '').replace(/%[sd%]|\\[nt]/g,m=>m==='%%'?'%':m==='\\n'?'\n':m==='\\t'?'\t':m==='%d'?String(Number(a[i++] || 0)):a[i++] || '')); },
  head: (S,a,input) => { const {text,count}=commandList(S,a,input);return status(text.split('\n').slice(0,count).join('\n')); },
  tail: (S,a,input) => { const {text,count}=commandList(S,a,input);return status(count?text.split('\n').slice(-count).join('\n'):''); },
  wc: (S,a,input) => {
    const {flags,pos}=options(a,[],['-l','-w','-c']);
    const data=pipelineInput(S,pos,input);
    const rows=[['-l',data?data.replace(/\n$/,'').split('\n').length:0],['-w',data.trim()?data.trim().split(/\s+/).length:0],['-c',new TextEncoder().encode(data).length]];
    return status(rows.filter(r=>!Object.keys(flags).length || flags[r[0]]).map(r=>r[1]).join(' '));
  },
  sort: (S,a,input) => {
    const {flags,pos}=options(a,[],['-n','-r','-u']);
    let lines=pipelineInput(S,pos,input).replace(/\n$/,'').split('\n').sort((x,y)=>flags['-n']?(parseFloat(x)||0)-(parseFloat(y)||0):x.localeCompare(y));
    if(flags['-r']) lines.reverse(); if(flags['-u']) lines=[...new Set(lines)]; return status(lines.join('\n'));
  },
  uniq: (S,a,input) => {
    const {flags,pos}=options(a,[],['-c','-d']);
    const groups=[];
    for(const line of pipelineInput(S,pos,input).replace(/\n$/,'').split('\n')) {
      const last=groups.at(-1); if(last && last[0]===line) last[1]++; else groups.push([line,1]);
    }
    return status(groups.filter(([,n])=>!flags['-d']||n>1).map(([line,n])=>flags['-c']?String(n).padStart(7)+' '+line:line).join('\n'));
  },
  cut: (S,a,input) => {
    const {flags,pos}=options(a,['-d','-f']);
    const fields=String(flags['-f'] || '').split(',').map(v=>int(v,1,1,100));
    return status(pipelineInput(S,pos,input).replace(/\n$/,'').split('\n').map(l=>{const parts=l.split(flags['-d'] || '\t');return parts.length===1 ? l : fields.map(f=>parts[f-1] || '').join(flags['-d'] || '\t');}).join('\n'));
  },
  tee: (S,a,input) => { const {flags,pos}=options(a,[],['-a']);for(const file of pos)write(S,file,input,flags['-a']);return status(input); },
  env: S => status(Object.entries(S.env).map(([k,v])=>k+'='+v).join('\n')),
  export: (S,a) => { for(const item of a){ const m=/^([A-Z_a-z]\w*)=(.*)$/.exec(item);if(!m)return fail('bash: export: not a valid identifier');S.env[m[1]]=m[2]; }return status(); },
  history: S => status((S.history || []).map((l,i)=>String(i+1).padStart(4)+'  '+l).join('\n')),
  which: (S,a) => status(a.filter(k=>own(commands,k)).map(k=>'/usr/bin/'+k).join('\n'),a.every(k=>own(commands,k))?0:1),
  getent: (S,a) => { if(a[0]!=='hosts')return fail('getent: unsupported database',2);const h=targetHost(S,a[1]);return status(h.ip+' '+h.id); },
  clear: () => status('',0,{clear:true}),
  true: () => status(),
  false: () => fail(''),
  login: () => status('',0,{ask:'Mot de passe de démonstration (atelier) : ',secret:true,pending:'login'})
};
const usage = {
  snmpget:snmpHelp,snmpwalk:snmpHelp,curl:'curl [-sSfiI] [-G --data-urlencode query=EXPR] URL',
  promql:'promql [--json] [--start UNIX --end UNIX --step SECONDS] EXPRESSION',
  monctl:'monctl help · outil de configuration propre au simulateur',
  check_ping:'check_ping -H HOST -w RTA,LOSS% -c RTA,LOSS%'
};
function runStage(S, stage, stdin, here) {
  let input=stdin;
  const redirects=[];
  for(const r of stage.redirects) {
    if(r.op==='<') input=read(S,r.file);
    else if(r.op.startsWith('<<')) input=here[r.file] || '';
    else if(r.op!=='2>&1') redirects.push(r);
  }
  const [name,...args]=stage.words;
  let result;
  if(!name) result=status();
  else if(own(commands,name)) {
    try { result=commands[name](S,args,input); } catch(error) { result=fail((name.startsWith('snmp')?'':name+': ')+error.message,name.startsWith('check_')?3:1); }
  } else if(/^\w+=/.test(name) && !args.length) result=commands.export(S,[name]);
  else result=fail('bash: '+name+': command not found',127);
  if(redirects.length && !result.ask) {
    redirects.forEach((r,i)=>write(S,r.file,i===redirects.length-1 ? result.out+(result.out && !result.out.endsWith('\n')?'\n':'') : '',r.op==='>>'));
    return {...result,out:''};
  }
  return result;
}
function exec(S, raw) {
  const line=String(raw ?? '');
  if(S.pending==='login') { S.pending=null;return line==='atelier' ? status('Session de démonstration ouverte.') : fail('Login incorrect'); }
  if(S.here){
    const h=S.here, current=h.queue[0];
    if((current.op==='<<-'?line.replace(/^\t+/,''):line)===current.file){
      h.queue.shift();
      if(h.queue.length)return {ask:'> '};
      S.here=null;return executePlan(S,h.jobs,h.data);
    }
    h.data[current.file]=(h.data[current.file] || '')+(current.op==='<<-'?line.replace(/^\t+/,''):line)+'\n';
    if(h.data[current.file].length>200000){S.here=null;return fail('bash: here-document too large',2);}
    return {ask:'> '};
  }
  if(!line.trim())return status();
  if(line.length>2000)return fail('bash: command line too long',2);
  S.history ||= [];
  const sensitive=/(?:^|\s)-(?:A|X|c)(?:\s|\S).*?/.test(line) && /snmp/.test(line);
  if(!sensitive) S.history.push(line);
  if(S.history.length>100)S.history.shift();
  try {
    const chunks=line.split('\n'), command=chunks.shift();
    const jobs=shellPlan(shellTokens(command,S));
    const queue=jobs.flatMap(j=>j.stages.flatMap(s=>s.redirects.filter(r=>r.op.startsWith('<<'))));
    if(queue.length){
      S.here={ jobs,queue,data:Object.create(null) };
      let result={ask:'> '};
      for(const chunk of chunks)result=exec(S,chunk);
      return result;
    }
    const result=executePlan(S,jobs,{});
    if(!chunks.length)return result;
    const next=exec(S,chunks.join('\n'));
    return {...next,out:[result.out,next.out].filter(Boolean).join('\n')};
  } catch(error){ S.last=2;return fail(error.message,2); }
}
function executePlan(S,jobs,here) {
  const outputs=[];
  let clear=false;
  try{
    for(const job of jobs){
      if(job.condition==='&&' && S.last!==0 || job.condition==='||' && S.last===0)continue;
      let input='',result=status();
      for(const stage of job.stages){
        // $? est lu après la commande précédente, y compris au sein d’une liste.
        result=runStage(S,stage,input,here); input=result.out;
        if(result.ask){S.pending=result.pending;return {...result,out:outputs.join('\n')};}
        clear ||= !!result.clear;
      }
      S.last=result.code;
      if(result.out)outputs.push(result.out);
    }
    return status(outputs.join('\n'),S.last,{clear});
  }catch(error){S.last=1;return fail(error.message);}
}
function completion(S,line) {
  const trimmed=line.trimStart();
  const parts=trimmed.split(/\s+/);
  const part=parts.at(-1);
  let candidates=[];
  if(parts.length===1)candidates=Object.keys(commands);
  else if(parts[0]==='monctl'){
    if(parts.length===2)candidates=Object.keys(monitorHelp);
    else if(['show','check','service','passive','capacity','ack','unack','window'].includes(parts[1]))candidates=Object.keys(S.L.services);
    else if(parts[1]==='target')candidates=Object.keys(S.L.targets);
    else if(parts[1]==='rule')candidates=Object.keys(S.L.rules);
    else candidates=Object.keys(S.L.hosts);
  } else if(['cat','cd','ls','head','tail','tee'].includes(parts[0])){
    candidates=[...directories,...Object.keys(fileTree),...Object.keys(S.fs)];
    if(!part.startsWith('/'))candidates=candidates.filter(p=>p.startsWith(S.cwd+'/')).map(p=>p.slice(S.cwd.length+1));
  } else if(/^snmp/.test(parts[0])) {
    candidates=[...Object.keys(S.L.snmp),'sysName.0','sysUpTime.0','IF-MIB::ifXTable','IF-MIB::ifDescr','IF-MIB::ifHCInOctets.1'];
  } else if(parts[0]==='promql')candidates=Object.keys(X.definitions);
  else candidates=Object.keys(S.L.hosts);
  const matching=[...new Set(candidates)].filter(c=>c.startsWith(part)).sort();
  if(!matching.length)return null;
  let prefix=matching[0];
  while(!matching.every(c=>c.startsWith(prefix)))prefix=prefix.slice(0,-1);
  if(prefix===part && matching.length>1)return null;
  return line.slice(0,line.length-part.length)+prefix+(matching.length===1?' ':'');
}
function classify(line) {
  if(/\b(CRITICAL|UNKNOWN|ERROR|No Such Instance|command not found|Timeout|failed|Permission denied)\b/i.test(line))return 'err';
  if(/\bWARNING\b/.test(line))return 'chg';
  if(/\bOK\b|HTTP\/1\.1 200/.test(line))return 'okk';
  if(/^#/.test(line))return 'sys';
  return null;
}
G.ENGINE = {
  api:A, createLab:X.makeLab, snapshot:X.snapshot, restore:X.restore,
  consoles:L=>X.consoles(L),
  session,prompt:S=>'quentin@'+S.router+':'+S.cwd.replace(S.env.HOME,'~')+'$ ',exec,complete:completion,help:(S,line)=>usage[line.split(/\s+/)[0]] || commands.help(S,[]).out,
  noHelpKey:true,classify,
  tabInfo(L,name){const host=A.hostBy(L,name);return {ok:!!host && A.hostState(L,host)==='UP',label:'Collecteur Centreon'};}
};
})(typeof window !== 'undefined' ? window : globalThis);
