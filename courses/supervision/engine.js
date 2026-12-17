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

function shellTokens(source) {
  const tokens = [];
  let word = '', quote = '', touched = false, chunks = [];
  function flush() {
    if (touched) tokens.push({ value: [...chunks,word], op: false });
    word = ''; chunks = []; touched = false;
  }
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
        chunks.push(word,{name,raw:'$'+match[1]});
        word = '';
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
      redirects.push({ op, file: op.startsWith('<<') ? operand.value.map(part=>typeof part==='string'?part:part.raw).join('') : operand.value });
    }
  }
  if (words.length || redirects.length || stages.length) job(';');
  else if (condition !== ';') throw Error('bash: syntax error: unexpected end of file');
  return jobs;
}
const fileTree = {
  '/etc/hostname': 'mon01\n',
  '/etc/hosts': '127.0.0.1\tlocalhost\n10.20.0.45\tmon01.aurora.local mon01\n10.99.0.2\tfw01.aurora.local fw01\n172.16.10.10\tweb01.aurora.local web01\n',
  '/etc/prometheus/prometheus.yml': 'global:\n  scrape_interval: 30s\nscrape_configs:\n  - job_name: node\n    static_configs:\n      - targets: ["mon01:9100", "srv-fichiers01:9100"]\n  - job_name: billetterie\n    static_configs:\n      - targets: ["web01:9187"]\n',
  '/home/quentin/README': 'mon01 · compte d’exploitation de l’atelier.\nCentreon CLAPI : centreon -u admin -p atelier …\nPlugins : /usr/lib/nagios/plugins/check_*\nAide : help, help COMMANDE\n',
  '/etc/centreon-engine/centengine.cfg': 'log_file=/var/log/centreon-engine/centengine.log\ncfg_dir=/etc/centreon-engine/conf.d\ncommand_file=/var/lib/centreon-engine/rw/centengine.cmd\ninterval_length=30\nuse_syslog=1\nlog_passive_checks=1\nenable_flap_detection=1\nlow_service_flap_threshold=20.0\nhigh_service_flap_threshold=35.0\n',
  '/etc/snmp/snmp.conf': 'defVersion 3\ndefSecurityLevel authPriv\nmibs +IF-MIB\n'
};
const promConfig = '/etc/prometheus/prometheus.yml';
const ruleFile = '/etc/prometheus/atelier.rules.yml';
const engineLogFile = '/var/log/centreon-engine/centengine.log';
const directories = ['/var/cache','/var/cache/nfdump','/var/cache/nfdump/fw01','/var/cache/nfdump/sw-stade01','/', '/tmp', '/var', '/var/log', '/var/log/centreon-engine', '/home', '/home/quentin', '/etc', '/etc/prometheus', '/etc/centreon-engine', '/etc/snmp', '/usr', '/usr/lib', '/usr/lib/nagios', '/usr/lib/nagios/plugins'];
const pluginNames = ['check_http','check_load','check_ping','check_snmp','check_tcp'];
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
  if (p === engineLogFile) return engineLog(S.L);
  if (p.startsWith('/usr/lib/nagios/plugins/') && pluginNames.includes(p.split('/').pop())) throw Error(name + ': binary file (ELF 64-bit)');
  if (p === '/etc/prometheus/prometheus.yml') {
    const jobs=new Map();
    for (const t of Object.values(S.L.targets).filter(t=>t.enabled)) {
      const key=JSON.stringify([t.job,t.path,t.interval]);
      if (!jobs.has(key)) jobs.set(key,{...t,addresses:[]});
      jobs.get(key).addresses.push(t.id);
    }
    const lines=['global:','  scrape_interval: 30s','rule_files:','  - '+ruleFile];
    if (!jobs.size) return lines.concat('scrape_configs: []','').join('\n');
    lines.push('scrape_configs:');
    for (const config of jobs.values()) {
      lines.push('  - job_name: '+JSON.stringify(config.job),'    metrics_path: '+JSON.stringify(config.path),
        '    scrape_interval: '+config.interval+'s','    static_configs:','      - targets: '+JSON.stringify(config.addresses));
    }
    return lines.concat('').join('\n');
  }
  if (p === ruleFile) return 'groups: []\n';
  if (own(fileTree,p)) return fileTree[p];
  throw Error('cat: ' + name + ': No such file or directory');
}
function write(S, file, value, append) {
  const p = path(S,file);
  if (directories.includes(p)) throw Error('bash: ' + file + ': Is a directory');
  if (!(p.startsWith('/tmp/') || p.startsWith('/home/quentin/') || [promConfig,ruleFile].includes(p))) throw Error('bash: ' + file + ': Permission denied');
  const previous = append && (p === promConfig ? read(S,p) : S.fs[p] ?? fileTree[p]) || '';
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
// Heure locale du scénario (Europe/Paris, CET en décembre).
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const WEEKDAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const two = v => String(v).padStart(2,'0');
const localDate = t => new Date((t + 3600) * 1000);
const syslogTime = t => { const d=localDate(t); return MONTHS[d.getUTCMonth()]+' '+two(d.getUTCDate())+' '+two(d.getUTCHours())+':'+two(d.getUTCMinutes())+':'+two(d.getUTCSeconds()); };
const localStamp = t => { const d=localDate(t); return d.getUTCFullYear()+'-'+two(d.getUTCMonth()+1)+'-'+two(d.getUTCDate())+' '+two(d.getUTCHours())+':'+two(d.getUTCMinutes())+':'+two(d.getUTCSeconds()); };
const contactName = team => String(team).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,'-');
// Sorties au format des plugins (monitoring-plugins et centreon-plugins) pour les profils du modèle.
const pluginText = {
  ping:(st,v)=>'PING '+st+' - Packet loss = 0%, RTA = '+v.toFixed(2)+' ms',
  http:(st,v)=>'HTTP '+st+': HTTP/1.1 200 OK - 14572 bytes in '+(v/1000).toFixed(3)+' second response time',
  cpu:(st,v)=>st+': CPU(s) average usage is '+v.toFixed(2)+' %',
  disk:(st,v)=>st+": Storage '/' Usage Used: "+v.toFixed(2)+' %',
  link:(st,v)=>st+": Interface 'Uplink' Traffic In : "+v.toFixed(2)+' %',
  loss:(st,v)=>'PING '+st+' - Packet loss = '+v.toFixed(1)+'%',
  queue:(st,v)=>st+': queue payment depth is '+Math.round(v)+' messages',
  auth:(st,v)=>st+': '+Math.round(v)+' authentication failures in the last minute'
};
function serviceOutput(L, id, state, value, output) {
  const s=L.services[id];
  if (!s || s.mode==='passive') return output || '';
  if (value==null) return 'CRITICAL - Socket timeout after 10 seconds';
  return (pluginText[s.profile] || ((st,v)=>st+': '+v))(state, Number(value));
}
function engineMessage(L, r) {
  const f=r.fields || {};
  if (r.kind==='check' && f.service) {
    const [host,svc]=f.service.split('/');
    return (f.previous==='PENDING'?'INITIAL SERVICE STATE: ':'SERVICE ALERT: ')+host+';'+svc+';'+f.state+';HARD;'+(f.attempt ?? 1)+';'+serviceOutput(L,f.service,f.state,f.value,f.output);
  }
  if (r.kind==='notification' && f.target) {
    const [host,svc]=f.target.split('/');
    const s=L.services[f.target];
    return 'SERVICE NOTIFICATION: '+contactName(r.source)+';'+host+';'+svc+';'+(f.state || 'CRITICAL')+';notify-by-astreinte;'+
      serviceOutput(L,f.target,f.state || 'CRITICAL',s?.value,s?.output);
  }
  if (r.kind==='command') return 'EXTERNAL COMMAND: '+r.message;
  return null;
}
function engineLog(L) {
  const lines=['['+(X.T0-1100)+'] Centreon Engine 24.10.4 starting ... (PID=1123)','['+(X.T0-1100)+'] Local time is '+WEEKDAYS[localDate(X.T0-1100).getUTCDay()]+' Dec 12 '+localStamp(X.T0-1100).slice(11)+' CET 2026','['+(X.T0-1100)+'] LOG VERSION: 2.0'];
  for (const r of L.ev.slice().sort((a,b)=>a.time-b.time||a.id-b.id)) {
    const message=engineMessage(L,r);
    if (message) lines.push('['+r.time+'] '+message);
  }
  return lines.join('\n')+'\n';
}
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
  if (op === 'queue') {
    const host=targetHost(S,rest[0]);
    return status(JSON.stringify(A.probeQueue(L,host.id),null,2));
  }
  if (op === 'rules') return status(padTable([['RULE','TARGET','WHEN','TEAM','ACTIVE'],...Object.values(L.rules).map(r => [r.id,r.target,r.state,r.team,L.alerts[r.id] ? 'yes' : 'no'])]));
  if (op === 'targets') return status(padTable([['INSTANCE','JOB','HTTP','INTERVAL'],...Object.values(L.targets).map(t => [
    t.id,t.job,t.enabled ? A.endpoint(L,t.host,t.port,t.path).status : 'disabled',t.interval+'s'
  ])]));
  if (op === 'slo') {
    const s = A.get(L.slos,rest[0],'SLO');
    return status(JSON.stringify(A.sloReport(L,s),null,2));
  }
  if (op === 'capacity') {
    const service=entry(S,rest[0]), days=int(rest[1],30,1,90), limit=int(rest[2],85,1,100), lead=int(rest[3],60,1,365);
    const c = A.capacity(L,service,days,limit);
    A.observe(L,'capacity',service.id,{days,limit,lead,daysUntil:c.daysUntil});
    const { series, ...summary } = c;
    return status(JSON.stringify(summary,null,2));
  }
  if (op === 'counters') {
    const host=targetHost(S,rest[0]), index=int(rest[1],1,1,2147483647);
    const r=A.counterTimeline(L,host.id,index);
    return status(padTable([['TIME','INTERFACE','IN-OCTETS','OUT-OCTETS','DISCONTINUITY'],...r.readings.map(p=>[
      timestamp(p.time),p.name,p.inOctets,p.outOctets,p.discontinuity])])+'\n'+
      padTable([['TIME','IN-MBIT/S','OUT-MBIT/S','RESULT'],...r.deltas.map(d=>[
        timestamp(d.time),d.inbound==null?'—':(d.inbound/1e6).toFixed(2),d.outbound==null?'—':(d.outbound/1e6).toFixed(2),d.reason || d.status])]));
  }
  if (op === 'coverage') {
    const host=rest[0] ? targetHost(S,rest[0]) : null;
    const data=host ? A.compareCoverage(L,host.id).channels : A.coverageReport(L);
    return status(padTable([['SIGNAL','HOST','SOURCE','STATE','DETAIL'],...data.map(r=>[r.id,r.host,r.source,r.status,r.detail])]));
  }
  if (op === 'traps') {
    const {flags}=options(rest,['--host','--status','--event']);
    const data=A.trapView(L,{host:flags['--host'],status:flags['--status'],event:flags['--event']});
    return status(padTable([['TIME','AGENT','NOTIFICATION','INDEX','RESULT','SERVICE'],...data.map(r=>[
      timestamp(r.time),r.host,r.event,r.index??'—',r.status,r.target??'—'])]));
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
    capture: () => ['counterCapture',{host:rest[0],index:rest[1] || 1}],
    'trap-replay': () => ['trapReceive',{host:rest[0],event:rest[1],index:rest[2] || 1,version:rest[3] || '3',delay:rest[4] || 0}],
    check: () => ['check',{ id:rest[0] }],
    passive: () => ['passive',{ id:rest[0],code:rest[1],output:join(rest.slice(2)) }],
    ack: () => /^\d+$/.test(rest[1] || '') ? ['ack',{ id:rest[0],duration:rest[1],text:join(rest.slice(2)) }] : ['ack',{ id:rest[0],text:join(rest.slice(1)) }],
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
  hosts:'', queue:'HOST', services:'[HOST]', show:'HOST/SERVICE', rules:'', targets:'', slo:'ID', capacity:'HOST/SERVICE [DAYS] [LIMIT] [LEAD_DAYS]',
  counters:'HOST [INDEX]', capture:'HOST [INDEX]', coverage:'[HOST]', traps:'[--host HOST] [--status STATE] [--event NAME]',
  'trap-replay':'HOST EVENT [INDEX] [VERSION] [DELAY]',
  flows:'[--exporter HOST] [--by src|dst|app|conversation|exporter] [--minutes N] [--port N] [--limit N]',
  logs:'[--kind TYPE] [--level LEVEL] [--source HOST] [--search TEXT] [-n N] [--json]',
  service:'ID [--warning N --critical N --depends ID --mode active|passive --attempts N --interval N --retry N --freshness N --period NAME]',
  host:'HOST [--ip IPv4 --site SITE --team TEAM --label TEXT --parent HOST]',
  rule:'RULE [--target ID --state STATE --hold SECONDS --team TEAM --period PERIOD --escalate TEAM --after SECONDS --runbook TEXT]',
  target:'HOST:PORT [--job NAME --path PATH --interval SECONDS --enable|--disable]',
  collector:'HOST [--protocol NAME --sample N --enable|--disable]', snmp:'HOST 2c|3',
  check:'HOST/SERVICE', passive:'HOST/SERVICE CODE OUTPUT', ack:'HOST/SERVICE COMMENT', unack:'HOST/SERVICE',
  wait:'SECONDS', window:'HOST[/SERVICE] DELAY DURATION REASON', cancel:'MAINTENANCE-ID', note:'ID investigation|capacity|handoff TITLE BODY'
};

function uptimeText(ticks) {
  const total=Math.floor(ticks/100), cs=two(ticks%100), d=Math.floor(total/86400), h=Math.floor(total%86400/3600);
  return (d?d+' day'+(d>1?'s':'')+', ':'')+h+':'+two(Math.floor(total%3600/60))+':'+two(total%60)+'.'+cs;
}
function snmpBare(row) {
  if (row.type==='Timeticks') {
    const ticks=Number(String(row.value).replace(/[()]/g,''));
    return Math.floor(ticks/8640000)+':'+uptimeText(ticks%8640000);
  }
  if (row.type==='OID') return 'SNMPv2-SMI::enterprises'+String(row.value).replace('.1.3.6.1.4.1','');
  return String(row.value);
}
function snmpTyped(row) {
  if (row.type==='Timeticks') {
    const ticks=Number(String(row.value).replace(/[()]/g,''));
    return 'Timeticks: ('+ticks+') '+uptimeText(ticks);
  }
  return row.type+': '+snmpBare(row);
}
function snmp(S, args, walk, label) {
  if (args.includes('-h') || args.includes('--help') || args.length === 0) return status(snmpHelp.replace('CMD',label));
  const { flags, pos } = options(args, ['-v','-c','-l','-u','-a','-A','-x','-X','-t','-r','-Cr'],['-On','-Oq','-Oqv','-Ov','-Of','-Cc']);
  const host = pos.shift();
  if (!host) throw Error(label+': No hostname specified.');
  const version = flags['-v'] || '3';
  if (!['1','2c','3'].includes(version)) throw Error('Invalid version specified after -v flag: ' + version);
  if (version === '1') throw Error(label+': SNMPv1 is disabled on this collector (defVersion 3).');
  if (version === '2c' && !flags['-c']) throw Error(label+': No community name specified.');
  if (version === '3' && !flags['-u']) throw Error(label+': No securityName specified.');
  if (!pos.length && walk) pos.push('1.3.6.1.2.1');
  if (!pos.length) throw Error(label+': Missing object name');
  if (walk && pos.length !== 1) throw Error(label+': Too many object identifiers specified. Only take one root oid at a time.');
  const out = [];
  for (const oid of pos) {
    let rows;
    try {
      rows = A.snmpQuery(S.L,host,{ walk,oid,version,community:flags['-c'],user:flags['-u'],level:flags['-l'],
        auth:flags['-a'],priv:flags['-x'],authKey:flags['-A'],privKey:flags['-X'] });
    } catch (error) {
      throw Error(/^Timeout|Unknown Object/.test(error.message) ? error.message : label+': '+error.message);
    }
    if (!rows.length) {
      out.push((flags['-On'] ? '.' + A.resolveOid(oid) : oid) + ' = ' + (walk ? 'No Such Object available on this agent at this OID' : 'No Such Instance currently exists at this OID'));
    }
    for (const row of rows) {
      const key = flags['-On'] ? '.' + row.oid : flags['-Of'] ? '.iso.org.dod.internet.mgmt.mib-2.'+row.oid.split('.').slice(6).join('.') : row.name;
      if (flags['-Oqv']) out.push(snmpBare(row));
      else if (flags['-Ov']) out.push(snmpTyped(row));
      else if (flags['-Oq']) out.push(key + ' ' + snmpBare(row));
      else out.push(key + ' = ' + snmpTyped(row));
    }
  }
  return status(out.join('\n'));
}
const snmpHelp = 'USAGE: CMD [OPTIONS] AGENT OID [OID]...\n\n  Version 2c :  -v 2c -c COMMUNITY\n  Version 3  :  -v 3 -l noAuthNoPriv|authNoPriv|authPriv -u USER\n                -a MD5|SHA|SHA-224|SHA-256|SHA-384|SHA-512 -A PASSPHRASE\n                -x DES|AES -X PASSPHRASE\n  Sortie     :  -On OID numériques · -Oq sans type · -Oqv valeur seule\n  Transport  :  -t TIMEOUT · -r RETRIES';
const perf6 = v => v == null || v === '' ? '' : Number(v).toFixed(6);
function probe(S, args, profile, label) {
  if (!args.length || args.includes('--help') || args.includes('-h')) return status(usage[label] || 'Usage: ' + label + ' -H HOST [-w WARNING] [-c CRITICAL] [-t TIMEOUT]');
  const { flags } = options(args,['-H','--hostname','-w','--warning','-c','--critical','-t','-I','-p','-u','-s','-C','-o','-P','-L','-U','-a','-A','-x','-X','-e','--sni'],['-4','-6','-S','--ssl']);
  const name = flags['-I'] || flags['-H'] || flags['--hostname'];
  if (!name) throw Error('You must specify a server address or host name');
  const h = A.hostBy(S.L,String(name).replace(/\.aurora\.local$/i,''));
  if (!h) return fail(label==='check_ping'?'check_ping: Invalid hostname/address - '+name:'Name or service not known',3);
  const L = S.L, up = A.hostState(L,h) === 'UP';
  const seconds = v => v === undefined ? undefined : Number(v);
  if (label === 'check_http' && flags['-C']) {
    const limits = /^(\d+)(?:,(\d+))?$/.exec(flags['-C']);
    if (!limits || +(limits[2] || 0) > +limits[1]) throw Error('Invalid certificate expiration period');
    if (!up) return fail('CRITICAL - Socket timeout after 10 seconds',2);
    const expires = L.tlsExpiry?.[h.id];
    if (!expires) return fail('SSL CRITICAL - Cannot retrieve server certificate.',2);
    const remaining = Math.floor((expires-L.now)/86400);
    const code = remaining < +(limits[2] || 0) ? 2 : remaining < +limits[1] ? 1 : 0;
    A.observe(L,'certificate',h.id,{expires,remaining,code});
    return status('SSL '+X.states[code]+' - Certificate \''+h.id+'.aurora.local\' '+(code?'expires':'will expire')+' in '+remaining+' days ('+timestamp(expires).replace('T',' ').replace(/:\d\dZ$/,'')+' +0000/UTC).',code);
  }
  if (profile === 'snmp') {
    let rows;
    try {
      rows = A.snmpQuery(L,h.id,{ version:flags['-P'] || '2c',community:flags['-C'],oid:flags['-o'] || 'sysName.0',walk:false,
        user:flags['-U'],level:flags['-L'],auth:flags['-a'],priv:flags['-x'],authKey:flags['-A'],privKey:flags['-X'] });
    } catch { return fail('SNMP problem - No data received from host',3); }
    if (!rows.length) return fail('SNMP UNKNOWN - No Such Instance currently exists at this OID',3);
    return status('SNMP OK - '+(rows[0].type==='STRING'?JSON.stringify(rows[0].value):snmpBare(rows[0]))+' | ');
  }
  const pingSvc = L.services[h.id+'/ping'] || { id:h.id+'/ping',host:h.id,profile:'ping' };
  if (profile === 'tcp') {
    if (flags['-p'] === undefined) throw Error('Port must be a positive integer');
    const port = int(flags['-p'],undefined,1,65535);
    const open = [443,22,80].includes(port) || !!L.endpoints[h.id]?.[port];
    if (!up) return fail('No route to host',2);
    if (!open) return fail('connect to address '+h.ip+' and port '+port+': Connection refused',2);
    const t = A.signal(L,pingSvc,L.now)/1000;
    const w = seconds(flags['-w']), c = seconds(flags['-c']);
    const code = c !== undefined && t > c ? 2 : w !== undefined && t > w ? 1 : 0;
    A.observe(L,'plugin',label+'/'+h.id,{ code,value:t });
    return status('TCP '+X.states[code]+' - '+t.toFixed(3)+' second response time on '+name+' port '+port+'|time='+t.toFixed(6)+'s;'+perf6(w)+';'+perf6(c)+';0.000000;10.000000',code);
  }
  if (label === 'check_ping') {
    const parsePing = (v, what) => {
      const m = /^(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)%$/.exec(v ?? '');
      if (!m || +m[2] > 100) throw Error(what+' threshold must be RTA,PL% (e.g. 100,20%)');
      return [+m[1],+m[2]];
    };
    const [w,wl] = parsePing(flags['-w'],'Warning'), [c,cl] = parsePing(flags['-c'],'Critical');
    if (w > c || wl > cl) throw Error('Warning threshold must be less than critical threshold');
    const lossSvc = L.services[h.id+'/loss'] || { id:h.id+'/loss',host:h.id,profile:'loss' };
    const rta = up ? A.signal(L,pingSvc,L.now) : null;
    const loss = up ? Math.round(A.signal(L,lossSvc,L.now)) : 100;
    const code = !up ? 2 : Math.max(rta >= c || loss >= cl ? 2 : rta >= w || loss >= wl ? 1 : 0);
    A.observe(L,'plugin',label+'/'+h.id,{ code,value:rta,loss });
    if (!up) return status('PING CRITICAL - Packet loss = 100%|rta='+c.toFixed(6)+'ms;'+w.toFixed(6)+';'+c.toFixed(6)+';0.000000 pl=100%;'+wl+';'+cl+';0',2);
    return status('PING '+X.states[code]+' - Packet loss = '+loss+'%, RTA = '+rta.toFixed(2)+' ms|rta='+rta.toFixed(6)+'ms;'+w.toFixed(6)+';'+c.toFixed(6)+';0.000000 pl='+loss+'%;'+wl+';'+cl+';0',code);
  }
  // check_http
  if (!up) return fail('CRITICAL - Socket timeout after 10 seconds',2);
  const w = seconds(flags['-w'] ?? flags['--warning']), c = seconds(flags['-c'] ?? flags['--critical']);
  if ([w,c].some(v => v !== undefined && !(v >= 0)) || (w !== undefined && c !== undefined && w > c)) throw Error('Invalid warning/critical threshold');
  const s = L.services[h.id+'/http'] || { id:h.id+'/http',host:h.id,profile:'http' };
  const port = flags['-p'] ? +flags['-p'] : flags['-S'] || flags['--ssl'] ? 443 : 80;
  if (![80,443].includes(port) && !L.endpoints[h.id]?.[port]) return fail('connect to address '+h.ip+' and port '+port+': Connection refused',2);
  const t = A.signal(L,s,L.now)/1000;
  const code = c !== undefined && t > c ? 2 : w !== undefined && t > w ? 1 : 0;
  A.observe(L,'plugin',label+'/'+h.id,{ code,value:Math.round(t*1000) });
  return status(pluginText.http(X.states[code],t*1000)+' |time='+t.toFixed(6)+'s;'+perf6(w)+';'+perf6(c)+';0.000000;10.000000 size=14572B;;;0',code);
}
function loadCheck(S,args) {
  if (!args.length || args.includes('-h') || args.includes('--help')) return status(usage.check_load);
  const {flags,pos}=options(args,['-w','--warning','-c','--critical'],['-r','--percpu']);
  if (pos.length) throw Error('unexpected argument '+pos[0]);
  const warning=flags['-w']??flags['--warning'], critical=flags['-c']??flags['--critical'];
  if (!warning||!critical) throw Error('Warning (-w) and critical (-c) thresholds are required');
  const result=A.pluginLoadResult(S.L,S.router,warning,critical,!!(flags['-r']||flags['--percpu']));
  A.observe(S.L,'plugin','check_load/'+S.router,{code:result.code,values:result.values,perCpu:result.normalise});
  if (!result.values) return fail('LOAD UNKNOWN - '+result.reason,3);
  const fmt=result.values.map(value=>value.toFixed(2));
  const data=result.values.map((value,i)=>'load'+[1,5,15][i]+'='+value.toFixed(3)+';'+Number(result.warning[i]).toFixed(3)+';'+Number(result.critical[i]).toFixed(3)+';0;');
  return status('LOAD '+X.states[result.code]+' - '+(result.normalise?'scaled':'total')+' load average: '+fmt.join(', ')+'|'+data.join(' '),result.code);
}
function ping(S,args) {
  const { flags,pos } = options(args,['-c','-W','-i','-s'],['-n','-4','-q']);
  const count = int(flags['-c'],4,1,20);
  if (!pos[0]) return fail('ping: usage error: Destination address required',2);
  const h = A.hostBy(S.L,String(pos[0]).replace(/\.aurora\.local$/i,''));
  if (!h) return fail('ping: '+pos[0]+': Name or service not known',2);
  const reachable = A.hostState(S.L,h) === 'UP';
  const base = A.signal(S.L, S.L.services[h.id+'/ping'] || {id:h.id+'/ping',host:h.id,profile:'ping'}, S.L.now);
  const fqdn = h.id+'.aurora.local', who = flags['-n'] ? h.ip : fqdn+' ('+h.ip+')';
  const times = Array.from({length:count},(_,i)=>Math.max(0.2,base+((i*37)%11-5)*0.04));
  const out = ['PING '+fqdn+' ('+h.ip+') 56(84) bytes of data.'];
  if (!flags['-q']) times.forEach((t,i)=>out.push(reachable?'64 bytes from '+who+': icmp_seq='+(i+1)+' ttl=62 time='+t.toFixed(2)+' ms':'From 10.20.0.1 icmp_seq='+(i+1)+' Destination Host Unreachable'));
  const span = (count-1)*1000+(reachable?4:60);
  out.push('', '--- '+fqdn+' ping statistics ---', count+' packets transmitted, '+(reachable?count:0)+' received, '+(reachable?'':'+'+count+' errors, ')+(reachable?0:100)+'% packet loss, time '+span+'ms');
  if (reachable) {
    const avg=times.reduce((a,b)=>a+b,0)/count, mdev=Math.sqrt(times.reduce((a,t)=>a+(t-avg)**2,0)/count);
    out.push('rtt min/avg/max/mdev = '+Math.min(...times).toFixed(3)+'/'+avg.toFixed(3)+'/'+Math.max(...times).toFixed(3)+'/'+mdev.toFixed(3)+' ms');
  }
  A.observe(S.L,'ping',h.id,{ reachable,count });
  return status(out.join('\n'),reachable?0:1);
}
function promVector(r, when) {
  const labels=Object.entries({...(r.name?{__name__:r.name}:{}),...r.labels}).filter(([k])=>k!=='__name__');
  return (r.name || '')+'{'+labels.map(([k,v])=>k+'='+JSON.stringify(v)).join(', ')+'}';
}
function promtoolQuery(S,args) {
  const [mode,...rest]=args;
  if (!['instant','range'].includes(mode)) return fail('promtool: error: expected command "query instant" or "query range"',1);
  const { flags,pos } = options(rest,['--time','--start','--end','--step'],[]);
  const [server,...expression]=pos;
  if (!server || !expression.length) return fail('promtool: error: required arguments \'server\', \'expr\' not provided',1);
  let u;
  try { u=parseHttpUrl(server); } catch { return fail('error parsing the server URL: '+server,1); }
  if (!['prom','localhost','127.0.0.1','mon01'].includes(u.hostname) || (u.port || '80')!=='9090') return fail('query error: Post "'+server+'/api/v1/query": dial tcp: connection refused',1);
  const expr=join(expression);
  const parseTime=(v,fallback)=>v===undefined?fallback:/^\d+$/.test(v)?Number(v):Math.floor(Date.parse(v)/1000);
  try {
    if (mode==='instant') {
      const when=parseTime(flags['--time'],S.L.now);
      const result=A.promQuery(S.L,expr,{end:when});
      A.observe(S.L,'prom',expr,{ kind:result.kind,size:result.rows?.length ?? 1 });
      if (result.kind==='scalar') return status('scalar: '+result.value+' @['+when+']');
      if (result.kind==='matrix') return status(result.rows.map(r=>promVector(r)+' =>\n'+r.points.map(([t,v])=>v+' @['+t+']').join('\n')).join('\n'));
      return status(result.rows.map(r=>promVector(r)+' => '+r.value+' @['+when+']').join('\n'));
    }
    const end=parseTime(flags['--end'],S.L.now), start=parseTime(flags['--start'],end-300), step=flags['--step']?Number(String(flags['--step']).replace(/s$/,'')):30;
    const result=A.promQuery(S.L,expr,{start,end,step});
    A.observe(S.L,'prom',expr,{ kind:result.kind,size:result.rows?.length ?? 1 });
    return status(result.rows.map(r=>promVector(r)+' =>\n'+r.points.map(([t,v])=>v+' @['+t+']').join('\n')).join('\n'));
  } catch (error) { return fail('query error: bad_data: '+error.message,1); }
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
function parseHttpUrl(raw) {
  const match=/^(?:(https?):\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(raw);
  if (!match || +(match[3] || 0)>65535) throw Error('Malformed URL');
  const [,scheme,hostname,port,pathname,search]=match;
  const query=new Map();
  const decode=value=>decodeURIComponent(value.replace(/\+/g,' '));
  for (const pair of (search || '').split('&').filter(Boolean)) {
    const split=pair.indexOf('=');
    const key=decode(split<0?pair:pair.slice(0,split));
    if (!query.has(key)) query.set(key,decode(split<0?'':pair.slice(split+1)));
  }
  return {protocol:(scheme || 'http').toLowerCase()+':',hostname:hostname.toLowerCase(),port,pathname:pathname||'/',query};
}
function curl(S,args) {
  const { flags,pos } = options(args,['--data-urlencode','-o','--output','-w','--write-out','--max-time','-m','-X'],['-s','--silent','-S','-f','--fail','-i','-I','-G','--get','-v']);
  if (pos.length !== 1) return fail('curl: no URL specified or multiple URLs unsupported',2);
  let u;
  try { u = parseHttpUrl(pos[0]); } catch { return fail('curl: (3) URL rejected: Malformed input to a URL function',3); }
  if (!['http:','https:'].includes(u.protocol)) return fail('curl: (1) Protocol not supported',1);
  const hostName = u.hostname.replace(/\.aurora\.local$/i,'');
  const h = A.hostBy(S.L,hostName);
  if (!h && !['localhost','127.0.0.1','prom'].includes(hostName)) return fail('curl: (6) Could not resolve host: '+u.hostname,6);
  const host = h?.id || 'mon01';
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  const params = u.query;
  for (const data of flags['--data-urlencode'] || []) {
    const ix = data.indexOf('=');
    if (ix >= 0) params.set(data.slice(0,ix),data.slice(ix+1));
  }
  let body = '', http = 0;
  if ((port === 9090 && host === 'mon01') || (port === 80 && host === 'mon01' && u.pathname.startsWith('/api/v1/'))) {
    if (u.pathname === '/-/reload' && flags['-X'] === 'POST') {
      try {
        const candidate = prometheusConfig(S,promConfig);
        for (const target of candidate.targets) A.act(S.L,'target',target,'terminal');
        S.L.prometheusRules = candidate.rules;
        X.log(S.L,'system','prometheus','info','Completed loading of configuration file',{filename:promConfig});
        S.L.ver++;
        http = 200;
      } catch (error) { http = 400; body = 'failed to reload config: '+error.message; }
    } else if (['/api/v1/query','/api/v1/query_range'].includes(u.pathname)) {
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
    } else if (u.pathname === '/api/v1/rules') {
      http = 200;
      const groups = new Map();
      for (const rule of S.L.prometheusRules || []) {
        if (!groups.has(rule.group)) groups.set(rule.group,[]);
        groups.get(rule.group).push({type:'alerting',name:rule.alert,query:rule.expr,duration:rule.hold});
      }
      body = JSON.stringify({status:'success',data:{groups:[...groups].map(([name,rules])=>({name,rules}))}});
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
  const type = body.startsWith('{') ? 'application/json' : http === 200 && u.pathname === '/metrics' ? 'text/plain; version=0.0.4; charset=utf-8' : 'text/plain; charset=utf-8';
  const header = 'HTTP/1.1 '+http+' '+({200:'OK',400:'Bad Request',404:'Not Found'}[http] || '')+'\nContent-Type: '+type+'\nDate: '+new Date(S.L.now*1000).toUTCString()+'\nContent-Length: '+new TextEncoder().encode(body).length+'\n';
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
const units = {
  centengine:{ description:'Centreon Engine', pid:1123, exec:'/usr/sbin/centengine /etc/centreon-engine/centengine.cfg', memory:'61.4M', file:'/usr/lib/systemd/system/centengine.service' },
  cbd:{ description:'Centreon Broker watchdog', pid:1088, exec:'/usr/sbin/cbwd /etc/centreon-broker/watchdog.json', memory:'38.2M', file:'/usr/lib/systemd/system/cbd.service' },
  gorgoned:{ description:'Centreon Gorgone', pid:1012, exec:'/usr/bin/perl /usr/bin/gorgoned --config=/etc/centreon-gorgone/config.yaml', memory:'142.7M', file:'/usr/lib/systemd/system/gorgoned.service' },
  prometheus:{ description:'Monitoring system and time series database', pid:944, exec:'/usr/bin/prometheus --config.file=/etc/prometheus/prometheus.yml --web.enable-lifecycle', memory:'412.9M', file:'/usr/lib/systemd/system/prometheus.service' },
  snmpd:{ description:'Simple Network Management Protocol (SNMP) Daemon.', pid:410, exec:'/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f -p /run/snmpd.pid', memory:'9.8M', file:'/usr/lib/systemd/system/snmpd.service' },
  snmptrapd:{ description:'Simple Network Management Protocol (SNMP) Trap Daemon.', pid:411, exec:'/usr/sbin/snmptrapd -LOw -f -p /run/snmptrapd.pid', memory:'6.1M', file:'/usr/lib/systemd/system/snmptrapd.service' },
  nfdump:{ description:'netflow capture daemon', pid:412, exec:'/usr/bin/nfcapd -D -p 2055 -S 1 -w /var/cache/nfdump -I fw01 -P /run/nfcapd.pid', memory:'4.3M', file:'/usr/lib/systemd/system/nfdump.service' }
};
const unitAlias = { 'centreon-engine':'centengine', nfcapd:'nfdump', 'flow-collector':'nfdump' };
const unitKey = unit => { const name=String(unit || '').replace(/\.service$/,''); return unitAlias[name] || name; };
function sinceText(seconds) {
  const h=Math.floor(seconds/3600), m=Math.floor(seconds%3600/60), s=seconds%60;
  return h ? h+'h '+m+'min ago' : m ? m+'min '+s+'s ago' : s+'s ago';
}
function systemctl(S,args) {
  const {flags,pos}=options(args,[],['--no-pager','-q','--quiet','-l','--full']);
  const [action,unit]=pos;
  if (!action) return fail('Too few arguments.',1);
  if (action==='list-units') return status(['  UNIT                       LOAD   ACTIVE SUB     DESCRIPTION',...Object.entries(units).map(([k,u])=>'  '+(k+'.service').padEnd(27)+'loaded active running '+u.description)].join('\n'));
  const name=unitKey(unit);
  if (!unit) return fail('Too few arguments.',1);
  if (!own(units,name)) return fail(action==='status'?'Unit '+unit+(unit.includes('.')?'':'.service')+' could not be found.':'Failed to '+action+' '+unit+'.service: Unit '+unit+'.service not found.',action==='status'?4:5);
  const u=units[name], L=S.L;
  const started=L.units?.[name] ?? (X.T0-8400+u.pid);
  if (action==='is-active') return status('active');
  if (action==='status') {
    const d=localDate(started);
    return status(['● '+name+'.service - '+u.description,
      '     Loaded: loaded ('+u.file+'; enabled; preset: enabled)',
      '     Active: active (running) since '+WEEKDAYS[d.getUTCDay()]+' '+localStamp(started)+' CET; '+sinceText(L.now-started),
      '   Main PID: '+u.pid+' ('+u.exec.split(' ')[0].split('/').pop()+')',
      '      Tasks: '+(name==='prometheus'?14:name==='gorgoned'?11:3)+' (limit: 9415)',
      '     Memory: '+u.memory,
      '        CPU: '+Math.floor((L.now-started)/97)+'.'+String(u.pid%1000).padStart(3,'0')+'s',
      '     CGroup: /system.slice/'+name+'.service',
      '             └─'+u.pid+' '+u.exec].join('\n'));
  }
  if (!['restart','reload','start','stop'].includes(action)) return fail('Unknown command verb \''+action+'\'.',1);
  if (!S.sudo) return fail('Failed to '+action+' '+name+'.service: Interactive authentication required.\nSee system logs and \'systemctl status '+name+'.service\' for details.',1);
  if (action==='stop') return fail('Failed to stop '+name+'.service: Operation refused, unit is required by the lab scenario.',1);
  if (name==='prometheus') {
    const config=prometheusConfig(S,promConfig);
    for (const target of config.targets) A.act(L,'target',target,'terminal');
    L.prometheusRules=config.rules;
    X.log(L,'system','prometheus','info','Completed loading of configuration file',{filename:promConfig});
  }
  if (name==='centengine') {
    if (action==='reload') X.log(L,'engine','mon01','info','Caught SIGHUP, reloading configuration');
    else { X.log(L,'engine','mon01','info','Caught SIGTERM, shutting down...'); X.log(L,'engine','mon01','info','Centreon Engine 24.10.4 starting ... (PID='+u.pid+')'); }
  }
  if (action!=='reload') (L.units ||= {})[name]=L.now;
  L.ver++;
  return status();
}
const unitKinds = { centengine:['check','notification','command','engine'], prometheus:['system'], snmptrapd:['trap'], nfdump:['network'] };
function journalLine(L,r,unit) {
  const head=syslogTime(r.time)+' mon01 ';
  if (unit==='centengine') return head+'centengine['+units.centengine.pid+']: '+(engineMessage(L,r) || r.message);
  if (unit==='prometheus') return head+'prometheus['+units.prometheus.pid+']: time='+timestamp(r.time).replace('Z','.000Z')+' level='+(r.level==='error'?'ERROR':'INFO')+' source=main.go:1417 msg="'+r.message+'"'+(r.fields?.filename?' filename='+r.fields.filename:'');
  if (unit==='snmptrapd') {
    const f=r.fields||{}, h=L.hosts[f.host];
    return head+'snmptrapd['+units.snmptrapd.pid+']: '+localStamp(r.time)+' '+(h?h.id+'.aurora.local':f.host)+' [UDP: ['+(h?.ip||'?')+']:50162->[10.20.0.45]:162]: SNMPv2-MIB::snmpTrapOID.0 = OID: '+
      (f.event==='coldStart'?'SNMPv2-MIB::coldStart':'IF-MIB::'+f.event)+(f.index==null?'':'\tIF-MIB::ifIndex.'+f.index+' = INTEGER: '+f.index)+' (v'+f.version+', '+f.status+')';
  }
  if (unit==='nfdump') return head+'nfcapd['+units.nfdump.pid+']: '+r.message;
  return head+r.source+': '+r.message;
}
function journal(S,args) {
  const { flags } = options(args,['-u','--unit','-n','--lines','-p','--priority','-o','--output','--since','-g','--grep'],['--no-pager','-r','--reverse','-e','-f','--follow','-x']);
  const unit = unitKey(flags['-u'] || flags['--unit'] || '');
  const priority = flags['-p'] || flags['--priority'];
  const raw = flags['--since'] || '';
  const relative = /^(\d+) ?(min|minutes?|h|hours?|s|sec|seconds?) ago$/.exec(raw);
  const factor = relative ? /^h/.test(relative[2]) ? 3600 : /^m/.test(relative[2]) ? 60 : 1 : 0;
  const since = relative ? S.L.now - Number(relative[1])*factor : raw==='today' ? S.L.now-(S.L.now+3600)%86400 : raw ? Date.parse(raw.replace(' ','T')+'+01:00') / 1000 : undefined;
  if (Number.isNaN(since)) return fail('Failed to parse timestamp: '+raw,1);
  if (!unit) return fail('Lab journal: indique une unité avec -u (centengine, prometheus, snmptrapd, nfdump).',1);
  if (!own(unitKinds,unit)) return status('-- No entries --');
  const level = priority==='err' || priority==='3' ? 'error' : priority==='warning' || priority==='4' ? 'warning' : undefined;
  let rows = A.logSearch(S.L,{ start:since }).filter(r=>unitKinds[unit].includes(r.kind) && (!level || r.level===level || level==='warning'&&r.level==='error'));
  if (unit==='prometheus') rows=rows.filter(r=>r.source==='prometheus');
  if (unit==='centengine') rows=rows.filter(r=>engineMessage(S.L,r));
  const pattern = flags['-g'] || flags['--grep'];
  const out = flags['-o'] || flags['--output'];
  let lines = rows.slice(0,int(flags['-n'] || flags['--lines'],200,1,500));
  if (!(flags['-r'] || flags['--reverse'])) lines.reverse();
  lines = lines.map(r => out==='json' ? JSON.stringify({__REALTIME_TIMESTAMP:String(r.time*1e6),_SYSTEMD_UNIT:unit+'.service',MESSAGE:journalLine(S.L,r,unit).replace(/^.*?\]: /,'')}) :
    out==='cat' ? journalLine(S.L,r,unit).replace(/^.*?\]: /,'') : journalLine(S.L,r,unit));
  if (pattern) lines = lines.filter(l=>l.includes(pattern));
  return status(lines.length ? lines.join('\n') : '-- No entries --');
}
// Centreon CLAPI (API v1 en ligne de commande) : objets de configuration et actions temps réel.
const checkCommands = {
  ping:['check_centreon_ping','$CENTREONPLUGINS$/check_ping -H $HOSTADDRESS$ -w $ARG1$ -c $ARG2$ -p 5'],
  http:['check_centreon_http','$USER1$/check_http -H $HOSTADDRESS$ -S -w $ARG1$ -c $ARG2$'],
  cpu:['check_centreon_snmp_cpu','$CENTREONPLUGINS$/centreon_linux_snmp.pl --plugin=os::linux::snmp::plugin --mode=cpu --hostname=$HOSTADDRESS$ --warning-average=$ARG1$ --critical-average=$ARG2$'],
  disk:['check_centreon_snmp_storage','$CENTREONPLUGINS$/centreon_linux_snmp.pl --plugin=os::linux::snmp::plugin --mode=storage --hostname=$HOSTADDRESS$ --warning-usage=$ARG1$ --critical-usage=$ARG2$'],
  link:['check_centreon_snmp_traffic','$CENTREONPLUGINS$/centreon_paloalto_snmp.pl --plugin=network::paloalto::snmp::plugin --mode=interfaces --hostname=$HOSTADDRESS$ --add-traffic --warning-in-traffic=$ARG1$ --critical-in-traffic=$ARG2$'],
  loss:['check_centreon_packet_loss','$USER1$/check_ping -H $HOSTADDRESS$ -w 200,$ARG1$% -c 400,$ARG2$% -p 20'],
  queue:['check_centreon_queue_depth','$CENTREONPLUGINS$/centreon_protocol_http.pl --plugin=apps::protocols::http::plugin --mode=json-content --hostname=$HOSTADDRESS$ --urlpath=/queue --warning-numeric=$ARG1$ --critical-numeric=$ARG2$'],
  auth:['check_centreon_auth_failures','$CENTREONPLUGINS$/centreon_windows_wsman.pl --plugin=os::windows::wsman::plugin --mode=list-events --hostname=$HOSTADDRESS$ --warning=$ARG1$ --critical=$ARG2$'],
  agent:['check_centreon_dummy','$USER1$/check_dummy $ARG1$ "$ARG2$"']
};
const templates = { ping:'Ping-LAN-custom', http:'App-Web-HTTPS-custom', cpu:'OS-Linux-Cpu-SNMP-custom', disk:'OS-Linux-Disk-Generic-Name-SNMP-custom',
  link:'Net-PaloAlto-Traffic-Generic-Name-SNMP-custom', loss:'Ping-Loss-custom', queue:'App-Payment-Queue-custom', auth:'OS-Windows-Auth-Failures-custom', agent:'Passive-Freshness-custom' };
function commandArgs(s) {
  const scale = s.profile==='http' ? 1000 : 1;
  return s.mode==='passive' ? '!0!Passive check' : '!'+(s.warning/scale)+'!'+(s.critical/scale);
}
function clapiDate(text,label) {
  const m=/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/.exec(text || '');
  if (!m) throw Error('Wrong '+label+' date format, expected YYYY/MM/DD HH:mm');
  return Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5])/1000-3600;
}
function clapiResources(value) {
  return String(value || '').split('|').filter(Boolean).map(part=>{
    const [host,svc]=part.split(',');
    if (!host || !svc) throw Error('Object not found: '+part);
    return host+'/'+svc;
  });
}
function centreon(S,args) {
  const {flags,pos}=options(args,['-u','-p','-o','-a','-v','-i']);
  const L=S.L;
  if (pos.length) return fail('Unknown parameter: '+pos[0],1);
  if (flags['-u'] !== 'admin' || flags['-p'] !== 'atelier') return fail('Invalid credentials.',1);
  const object=(flags['-o'] || '').toUpperCase(), action=(flags['-a'] || '').toUpperCase(), raw=flags['-v'] || '';
  const fields=raw.split(';');
  const pending=L.centreonPending || (L.centreonPending=[]);
  const hostIds=Object.keys(L.hosts), serviceIds=Object.keys(L.services);
  const poller=['Central','1'].includes(raw);
  if (!object && ['POLLERGENERATE','POLLERTEST','CFGMOVE','POLLERRELOAD','POLLERRESTART','APPLYCFG'].includes(action)) {
    if (!poller) return fail('Object not found: '+raw,1);
    const generated='Configuration files generated for poller \'Central\'';
    // Valide l'ensemble de la configuration candidate avant de l'appliquer au moteur actif.
    const candidate=X.restore({id:L.lab},X.snapshot(L));
    for (const [kind,values] of pending) apply(candidate,kind,values);
    const test=['','['+L.now+'] [1123] [info] Centreon Engine 24.10.4','','Reading resource file \'/etc/centreon-engine/resource.cfg\'...',
      'Checking objects...','\tChecked '+Object.keys(candidate.services).length+' services.','\tChecked '+Object.keys(candidate.hosts).length+' hosts.',
      '\tChecked '+Object.values(candidate.services).filter(x=>x.dependency).length+' service dependencies.','\tChecked 0 host dependencies.',
      '\tChecked '+Object.keys(candidate.periods).length+' time periods.','Checking for circular paths between hosts...','Checking for circular host and service dependencies...',
      '','Total Warnings: 0','Total Errors:   0','','Things look okay - No serious problems were detected during the pre-flight check'].join('\n');
    if (action==='POLLERGENERATE') return status(generated);
    if (action==='POLLERTEST') return status(test);
    if (action==='CFGMOVE') return status('OK: All configuration files copied with success.');
    for (const [kind,values] of pending) apply(L,kind,values);
    const count=pending.length;
    pending.length=0;
    X.log(L,'engine','mon01','info',action==='POLLERRESTART'?'Caught SIGTERM, shutting down...':'Caught SIGHUP, reloading configuration');
    L.ver++;
    const signal=action==='POLLERRESTART'?'OK: A restart signal has been sent to \'Central\'':'OK: A reload signal has been sent to \'Central\'';
    if (action!=='APPLYCFG') return status(signal);
    return status([generated,test,'OK: All configuration files copied with success.',signal,'Return code end : 0'+(count?'':' (aucune modification en attente)')].join('\n'));
  }
  if (!object) return fail('Unknown action: '+(flags['-a'] || '(none)'),1);
  if (action==='SHOW') {
    const search=raw.toLowerCase();
    if (object==='INSTANCE') return status('id;name;localhost;ip address;activate;status;init script;monitoring engine;bin;stats bin;ssh port\n1;Central;1;127.0.0.1;1;1;centengine;CENGINE;/usr/sbin/centengine;/usr/sbin/centenginestats;22');
    if (object==='HOST') return status('id;name;alias;address;activate\n'+hostIds.map((id,i)=>[i+14,id,L.hosts[id].label,L.hosts[id].ip,L.hosts[id].enabled?1:0]).filter(r=>!search||r[1].includes(search)).map(r=>r.join(';')).join('\n'));
    if (object==='SERVICE') {
      const [h,d]=search.includes(';')?search.split(';'):[null,null];
      const lines=serviceIds.map((id,i)=>{const s=L.services[id];return [hostIds.indexOf(s.host)+14,s.host,i+101,s.name,checkCommands[s.profile][0],commandArgs(s),s.interval/30,s.retry/30,s.attempts,s.mode==='active'?2:0,s.mode==='passive'?1:2,s.enabled?1:0];})
        .filter(r=>h!==null?r[1]===h&&r[3]===d:!search||(r[1]+';'+r[3]).includes(search));
      return status('host id;host name;id;description;check command;check command arg;normal check interval;retry check interval;max check attempts;active checks enabled;passive checks enabled;activate\n'+lines.map(r=>r.join(';')).join('\n'));
    }
    if (object==='CMD') return status('id;name;type;line\n'+Object.values(checkCommands).map(([name,line],i)=>[i+61,name,'check',line]).filter(r=>!search||r[1].includes(search)).map(r=>r.join(';')).join('\n'));
    if (object==='STPL') return status('id;description;alias\n1;generic-service;generic-service\n'+Object.values(templates).map((t,i)=>[i+40,t,t]).filter(r=>!search||r[1].toLowerCase().includes(search)).map(r=>r.join(';')).join('\n'));
    if (object==='HTPL') return status('id;name;alias;address;activate\n2;generic-host;generic-host;;1\n3;OS-Linux-SNMP-custom;Template to check Linux server using SNMP protocol;;1\n4;Net-PaloAlto-SNMP-custom;Palo Alto firewall;;1');
    if (object==='RTACKNOWLEDGEMENT') {
      const [type,target]=fields;
      if (type && type.toUpperCase()!=='SVC') return status('id;host_name;entry_time;author;comment_data;sticky;notify_contacts;persistent_comment');
      const wanted=target?clapiResources(target.replace(/;/g,'|')):null;
      const rows=serviceIds.filter(id=>L.services[id].ack && A.ackActive(L.services[id].ack,L.now) && (!wanted||wanted.includes(id))).map((id,i)=>{
        const a=L.services[id].ack,[h,d]=id.split('/');
        return [i+1,h,d,localStamp(a.time),a.author || 'admin',a.text,a.sticky?2:0,a.notify?1:0,a.persistent?1:0].join(';');
      });
      return status('id;host_name;service_name;entry_time;author;comment_data;sticky;notify_contacts;persistent_comment'+(rows.length?'\n'+rows.join('\n'):''));
    }
    if (object==='RTDOWNTIME') {
      const [type]=fields;
      const svc=!type || type.toUpperCase()==='SVC';
      const rows=Object.values(L.windows).filter(w=>w.end>L.now && (svc?w.target.includes('/'):!w.target.includes('/'))).map((w,i)=>{
        const [h,d]=w.target.split('/'), started=w.start<=L.now;
        return [i+1,h,...(svc?[d]:[]),w.author || 'admin',started?localStamp(w.start):'',started?'':'',localStamp(w.start),localStamp(w.end),w.reason,w.end-w.start,w.fixed===false?0:1].join(';');
      });
      return status((svc?'id;host_name;service_name;':'id;host_name;')+'author;actual_start_time;actual_end_time;start_time;end_time;comment_data;duration;fixed'+(rows.length?'\n'+rows.join('\n'):''));
    }
    return fail('Object '+object+' not available in this lab',1);
  }
  if (object==='RTACKNOWLEDGEMENT' && action==='ADD') {
    const [type,target,comment,sticky,notify,persistent]=fields;
    if ((type||'').toUpperCase()!=='SVC') return fail('Bad parameters: only SVC acknowledgements are available on this lab poller',1);
    if (!comment) return fail('Bad parameters: comment is required',1);
    if (![undefined,'0','2'].includes(sticky) || ![undefined,'0','1'].includes(notify) || ![undefined,'0','1'].includes(persistent)) return fail('Bad parameters',1);
    for (const id of clapiResources(target)) {
      if (!own(L.services,id)) return fail('Object not found: '+id.replace('/',','),1);
      if (!X.states.slice(1).includes(L.services[id].hard)) return fail('Bad parameters: '+id.replace('/',',')+' is in OK state',1);
      A.act(L,'ack',{id,text:comment,sticky:sticky!=='0',notify:notify==='1',persistent:persistent!=='0',author:'admin'},'terminal');
    }
    return status();
  }
  if (object==='RTDOWNTIME' && action==='ADD') {
    const type=(fields[0]||'').toUpperCase();
    if (!['SVC','HOST'].includes(type)) return fail('Bad parameters: resource type must be HOST or SVC',1);
    const [, target, startText, endText, fixed, length, comment]=fields;
    const start=clapiDate(startText,'start'), end=clapiDate(endText,'end');
    if (end<=start) return fail('Bad parameters: end date must be after start date',1);
    if (!['0','1'].includes(fixed) || !/^\d+$/.test(length || '')) return fail('Bad parameters',1);
    if (!comment) return fail('Bad parameters: comment is required',1);
    const targets=type==='SVC'?clapiResources(target):String(target).split('|');
    for (const id of targets) {
      if (type==='SVC' ? !own(L.services,id) : !own(L.hosts,id)) return fail('Object not found: '+id.replace('/',','),1);
      const begin=Math.max(start,L.now);
      const duration=fixed==='1'?end-begin:Number(length);
      A.act(L,'window',{target:id,delay:begin-L.now,duration,reason:comment,fixed:fixed==='1',author:'admin'},'terminal');
    }
    return status();
  }
  const candidate=X.restore({id:L.lab},X.snapshot(L));
  for (const [kind,values] of pending) apply(candidate,kind,values);
  const next=[object+'/'+action,[fields[0],fields[1],fields[2],fields[3],fields.slice(4)]];
  try { apply(candidate,...next); } catch (error) { return fail(error.message,1); }
  pending.push(next);
  L.ver++;
  return status();

  function apply(state,kind,[host,name,param,value,rest]) {
    const put=(op,values)=>A.act(state,op,values,'terminal');
    if (kind==='HOST/ADD') {
      if (state.hosts[host]) throw Error('Object already exists');
      if (!['generic-host','OS-Linux-SNMP-custom'].includes(value)) throw Error('Object not found: '+value);
      if (rest[0]!=='Central') throw Error('Object not found: '+rest[0]);
      put('host',{id:host,label:name,ip:param,site:'Siège',team:'Plateforme',enabled:true});
      return;
    }
    if (!state.hosts[host]) throw Error('Object not found: '+host);
    if (kind==='HOST/APPLYTPL') return; // generic-host n'apporte aucun service lié.
    if (kind==='HOST/SETPARAM' && name==='snmp_version') {
      put('snmp',{host,version:param});
      return;
    }
    if (kind==='SERVICE/ADD') {
      if (state.services[host+'/'+name]) throw Error('Object already exists');
      if (!X.profiles[param]) throw Error('Object not found: '+param);
      const {warning,critical}=X.profiles[param];
      put('service',{host,name,profile:param,warning,critical,mode:'active',period:'24x7',attempts:3,interval:60,retry:30,freshness:180});
      return;
    }
    const current=state.services[host+'/'+name];
    if (kind==='SERVICE/SETPARAM') {
      if (!current) throw Error('Object not found: '+host+';'+name);
      const field={max_check_attempts:'attempts',normal_check_interval:'interval',retry_check_interval:'retry',freshness_threshold:'freshness'}[param];
      if (field && /^\d+$/.test(value)) {
        put('service',{...current,[field]:Number(value)*(field==='interval'||field==='retry'?30:1)});
        return;
      }
      const thresholds=/^!(\d+(?:\.\d+)?)!(\d+(?:\.\d+)?)$/.exec(value);
      if (param==='check_command_arguments' && thresholds && current.mode==='active') {
        const scale=current.profile==='http'?1000:1;
        put('service',{...current,warning:+thresholds[1]*scale,critical:+thresholds[2]*scale});
        return;
      }
      if (field || param==='check_command_arguments') throw Error('Wrong value for parameter '+param);
      throw Error('Unknown parameter: '+param);
    }
    throw Error('Unknown action '+kind.split('/')[1]+' for object '+kind.split('/')[0]);
  }
}
// nfdump : formats proches de nfdump 1.7 (statistiques -s et liste des flux).
const nfScaled = v => v >= 1e9 ? (v/1e9).toFixed(1)+' G' : v >= 1e6 ? (v/1e6).toFixed(1)+' M' : String(Math.round(v));
const nfTime = t => localStamp(t)+'.000';
function nfFilter(text) {
  if (!text.trim()) return () => true;
  const tests=text.trim().toLowerCase().split(/\s+and\s+/).map(clause=>{
    let m;
    if ((m=/^(src|dst)? ?port (\d{1,5})$/.exec(clause))) return r=>m[1]==='src'?r.sport===+m[2]:m[1]==='dst'?r.dport===+m[2]:r.sport===+m[2]||r.dport===+m[2];
    if ((m=/^(src|dst)? ?(?:host|ip) (\d{1,3}(?:\.\d{1,3}){3})$/.exec(clause))) return r=>m[1]==='src'?r.src===m[2]:m[1]==='dst'?r.dst===m[2]:r.src===m[2]||r.dst===m[2];
    if ((m=/^proto (tcp|udp)$/.exec(clause))) return r=>r.proto===(m[1]==='tcp'?6:17);
    throw Error('line 1: syntax error, unexpected STRING, expecting $end');
  });
  return r=>tests.every(t=>t(r));
}
function nfdump(S,args) {
  const {flags,pos}=options(args,['-R','-r','-M','-s','-n','-c','-o','-O','-t'],['-a','-A','-N','-q']);
  const dir=flags['-R'] || flags['-r'];
  if (!dir) return fail('nfdump: Expect data file or directory: -r <file> or -R <dir>',255);
  const match=/^\/var\/cache\/nfdump(?:\/(fw01|sw-stade01))?\/?$/.exec(dir);
  if (!match) return fail('Error stat('+dir+'): No such file or directory',255);
  let test;
  try { test=nfFilter(pos.join(' ')); } catch (error) { return fail(error.message,255); }
  const exporter=match[1];
  const start=S.L.now-900;
  const all=A.flowRecords(S.L,{exporter,start});
  const rows=all.filter(test);
  const totalBytes=rows.reduce((n,r)=>n+r.bytes,0), totalPackets=rows.reduce((n,r)=>n+r.packets,0);
  const summary=['','Summary: total flows: '+rows.length+', total bytes: '+nfScaled(totalBytes)+', total packets: '+nfScaled(totalPackets)+
    ', avg bps: '+nfScaled(totalBytes*8/900)+', avg pps: '+Math.round(totalPackets/900)+', avg bpp: '+(totalPackets?Math.round(totalBytes/totalPackets):0),
    'Time window: '+localStamp(start)+' - '+localStamp(S.L.now),
    'Total flows processed: '+all.length+', Blocks skipped: 0, Bytes read: '+all.length*52,
    'Sys: 0.002s flows/second: '+(all.length*500).toFixed(1)+'    Wall: 0.001s flows/second: '+(all.length*1000).toFixed(1)];
  const quiet=flags['-q'];
  if (!flags['-s']) {
    const limit=flags['-c']?int(flags['-c'],undefined,1,100000):rows.length;
    const list=rows.slice().sort((a,b)=>a.time-b.time).slice(0,limit).map(r=>nfTime(r.time-60)+'    60.000 '+(r.proto===6?'TCP  ':'UDP  ')+
      (r.src+':'+r.sport).padStart(21)+' -> '+(r.dst+':'+r.dport).padStart(21)+String(r.packets).padStart(9)+nfScaled(r.bytes).padStart(9)+'     1');
    return status([...(quiet?[]:['Date first seen          Duration Proto          Src IP Addr:Port          Dst IP Addr:Port   Packets    Bytes Flows']),...list,...(quiet?[]:summary)].join('\n'));
  }
  const stats={'ip/bytes':['IP Addr','ip'],'srcip/bytes':['Src IP Addr','src'],'dstip/bytes':['Dst IP Addr','dst'],'srcip/packets':['Src IP Addr','src'],'dstport/bytes':['Dst Port','dport']};
  if (!own(stats,flags['-s'])) return fail('Unknown statistic: '+flags['-s'],255);
  const [title,field]=stats[flags['-s']];
  const order=flags['-s'].split('/')[1];
  const source=field==='ip'?rows.concat(rows.map(r=>({...r,src:r.dst}))):rows.map(r=>field==='dport'?{...r,src:String(r.dport)}:r);
  const data=A.topTalkers(source,field==='dst'?'dst':'src',order);
  if (exporter && !pos.length && field==='src') A.observe(S.L,'flows',exporter,{first:data[0]?.key,count:rows.length});
  const limit=int(flags['-n'],10,1,1000);
  const pct=(v,t)=>'('+(t?(100*v/t).toFixed(1):'0.0').padStart(5)+')';
  const totalFlows=source.length;
  const table=data.slice(0,limit).map(r=>nfTime(start)+'   900.000 any  '+r.key.padStart(16)+String(r.records).padStart(9)+pct(r.records,totalFlows)+
    nfScaled(r.packets).padStart(9)+pct(r.packets,totalPackets*(field==='ip'?2:1))+nfScaled(r.bytes).padStart(9)+pct(r.bytes,totalBytes*(field==='ip'?2:1))+
    String(Math.round(r.packets/900)).padStart(9)+nfScaled(r.bytes*8/900).padStart(9)+String(r.packets?Math.round(r.bytes/r.packets):0).padStart(6));
  return status(['Top '+limit+' '+title+' ordered by '+order+':','Date first seen          Duration Proto     '+title.padStart(11)+'    Flows(%)     Packets(%)       Bytes(%)         pps      bps   bpp',
    ...table,...(quiet?[]:summary)].join('\n'));
}
function sfcapd(S,args) {
  if (args.includes('-h')) return status('usage sfcapd [options]\n-h\t\tthis text you see right here\n-p portnum\tlisten on port portnum (default 6343)\n-b host\t\tbind socket to host/IP addr\n-w flowdir\tset the flow output directory\n-I Ident\tset the ident string for stat file\n-S subdir\tsub directory format\n-t interval\tset the interval to rotate nfcapd files\n-P pidfile\tset the PID file\n-D\t\tfork to background\n-z=lz4\t\tLZ4 compress flows in output file');
  const {flags}=options(args,['-p','-w','-I','-S','-P','-b','-t','-B','-e','-z'],['-D','-E','-j','-y']);
  const dir=flags['-w'];
  if (!dir) return fail('ERR Missing -w option for flow directory',255);
  const match=/^\/var\/cache\/nfdump\/([\w-]+)\/?$/.exec(dir);
  if (!match || !directories.includes('/var/cache/nfdump/'+match[1])) return fail('ERR No such directory: \''+dir+'\'',255);
  const port=int(flags['-p'],6343,1,65535);
  const L=S.L, c=L.collectors[match[1]];
  if (port===2055) return fail('ERR bind() error: Address already in use',255);
  if (c && c.protocol==='sFlow' && port===6343) {
    if (c.enabled) return fail('ERR bind() error: Address already in use',255);
    A.act(L,'collector',{host:c.host,protocol:'sFlow',sampling:c.sampling,enabled:true},'terminal');
    X.log(L,'network',c.host,'info','sfcapd: Startup. Listening on 0.0.0.0:6343, flowdir '+dir+', ident '+(flags['-I'] || 'none'),{host:c.host,port});
  }
  return status(flags['-D']?'':'Startup sfcapd.\nInit IPFIX: Max number of IPFIX tags: 87\nsfcapd running in foreground: use -D in the lab.');
}
function ss(S,args) {
  const {flags}=options(args,[],['-u','-l','-n','-p','-t','-a']);
  if (!flags['-l'] || !flags['-n']) return fail('Lab ss: utilise -tlnp ou -ulnp.',1);
  const L=S.L, rows=[['State','Recv-Q','Send-Q','Local Address:Port','Peer Address:Port','Process']];
  const show=(state,addr,proc,pid)=>rows.push([state,0,state==='LISTEN'?4096:0,addr,state==='LISTEN'?'0.0.0.0:*':'0.0.0.0:*',flags['-p']?'users:(("'+proc+'",pid='+pid+',fd=6))':'']);
  if (flags['-u']) {
    show('UNCONN','0.0.0.0:161','snmpd',410);
    show('UNCONN','0.0.0.0:162','snmptrapd',411);
    show('UNCONN','0.0.0.0:2055','nfcapd',412);
    if (L.collectors['sw-stade01']?.enabled) show('UNCONN','0.0.0.0:6343','sfcapd',2210);
  }
  if (flags['-t']) {
    show('LISTEN','0.0.0.0:22','sshd',688);
    show('LISTEN','0.0.0.0:80','httpd',902);
    show('LISTEN','127.0.0.1:3306','mariadbd',840);
    show('LISTEN','0.0.0.0:5669','centengine',1123);
    show('LISTEN','*:9090','prometheus',944);
    show('LISTEN','*:9100','node_exporter',601);
  }
  if (rows.length===1) return status(padTable(rows));
  return status(padTable(rows));
}
function prometheusRules(S,file) {
  const source=read(S,file).trim();
  if (source==='groups: []') return [];
  const group=/^groups:\n  - name: ([\w-]+)\n    rules:\n([\s\S]+)$/.exec(source);
  if (!group) throw Error('error parsing '+file+': expected a rules group');
  return group[2].split(/\n(?=      - alert:)/).map(block=>{
    const rule=/^      - alert: (\w+)\n        expr: (.+)\n        for: (\d+)([smh])$/.exec(block);
    if (!rule) throw Error('error parsing '+file+': expected alert, expr and for');
    const [,alert,expr,hold,unit]=rule;
    A.promQuery(S.L,expr,{end:S.L.now});
    return {group:group[1],alert,expr,hold:Number(hold)*{s:1,m:60,h:3600}[unit]};
  });
}
function prometheusConfig(S,file) {
  const source=read(S,file);
  const sections=/^global:\n  scrape_interval: \d+s\nrule_files:\n  - (\/[^\n]+)\nscrape_configs:(?: \[\]|\n([\s\S]*))\n?$/.exec(source);
  if (!sections) throw Error('error loading config: unsupported YAML structure');
  const targets=[];
  for (const block of (sections[2] || '').trimEnd().split(/\n(?=  - job_name:)/).filter(Boolean)) {
    const job=/^  - job_name: "?([\w-]+)"?\n    metrics_path: "?([/\w-]+)"?\n    scrape_interval: (\d+)s\n    static_configs:\n      - targets: (\[.*\])$/.exec(block);
    if (!job) throw Error('error loading config: invalid scrape job');
    for (const address of JSON.parse(job[4])) {
      const endpoint=/^([\w-]+):(\d+)$/.exec(address);
      if (!endpoint) throw Error('invalid target address: '+address);
      targets.push({host:endpoint[1],port:+endpoint[2],job:job[1],path:job[2],interval:+job[3]});
    }
  }
  const candidate=X.restore({id:S.L.lab},X.snapshot(S.L));
  for (const target of targets) A.act(candidate,'target',target,'terminal');
  return {targets,rules:prometheusRules(S,sections[1])};
}

const commands = {
  help: (S,a) => status(a.length && own(usage,a[0]) ? usage[a[0]] : 'Commandes disponibles sur mon01\n'+Object.keys(commands).filter(k=>k!=='monctl').sort().join('  ')+
    '\nPlugins : /usr/lib/nagios/plugins/check_*\nhelp COMMANDE affiche la syntaxe. monctl reste réservé aux actions propres à l’atelier (horloge, carnet).'),
  monctl: monitoring,
  snmpget: (S,a) => snmp(S,a,false,'snmpget'), snmpwalk: (S,a) => snmp(S,a,true,'snmpwalk'), snmpbulkwalk: (S,a) => snmp(S,a,true,'snmpbulkwalk'),
  snmptranslate: (S,a) => {
    const { flags,pos } = options(a,[],['-On','-IR','-Td']);
    if (pos.length !== 1) return fail('Usage: snmptranslate [-On|-Td] OID',2);
    const oid = A.resolveOid(pos[0]);
    const row = A.snmpRows(S.L,'fw01').find(x => x.oid === oid);
    return status(flags['-Td'] ? (row?.name ?? pos[0])+'\n  -- '+row?.type+'\n  ::= { .'+oid+' }' : flags['-On'] ? '.'+oid : row?.name ?? '.'+oid);
  },
  check_ping: (S,a) => probe(S,a,'ping','check_ping'), check_http: (S,a) => probe(S,a,'http','check_http'),
  check_tcp: (S,a) => probe(S,a,'tcp','check_tcp'), check_snmp: (S,a) => probe(S,a,'snmp','check_snmp'),
  check_load: loadCheck,
  centreon, nfdump, systemctl,
  sleep: (S,a) => status(A.act(S.L,'time',{seconds:int(a[0],undefined,1,3600)},'terminal') && ''),
  ss, sfcapd,
  sudo: (S,a) => {
    if (!a.length || a[0].startsWith('-')) return fail(a[0]==='-l'?'User quentin may run the following commands on mon01:\n    (root) NOPASSWD: /usr/bin/systemctl':'usage: sudo command',a[0]==='-l'?0:1);
    if (a[0]!=='systemctl') return fail('Sorry, user quentin is not allowed to execute \'/usr/bin/'+a.join(' ')+'\' as root on mon01.',1);
    S.sudo=true;
    try { return commands.systemctl(S,a.slice(1)); } finally { S.sudo=false; }
  },
  promtool: (S,[action,kind,...rest]) => {
    if (action === 'query') return promtoolQuery(S,[kind,...rest]);
    const file = rest[0];
    if (action !== 'check' || !['config','rules'].includes(kind) || !file) return fail('usage: promtool [<flags>] <command> [<args> ...]\n\nCommands: check config FILE, check rules FILE, query instant SERVER EXPR, query range SERVER EXPR',1);
    try {
      if (kind === 'rules') {
        const rules = prometheusRules(S,file);
        return status('Checking '+file+'\n  SUCCESS: '+rules.length+' rules found\n');
      }
      const config = prometheusConfig(S,file);
      return status('Checking '+file+'\n  SUCCESS: 1 rule files found\n SUCCESS: '+file+' is valid prometheus config file syntax\n\nChecking '+ruleFile+'\n  SUCCESS: '+config.rules.length+' rules found\n');
    } catch (error) {
      return fail('Checking '+file+'\n  FAILED: '+error.message.replace(/^cat: /,'')+'\n',1);
    }
  },
  curl, ping, promql: query, journalctl: journal, grep,
  hostname: S => status(S.router),
  whoami: S => status(S.env.USER),
  date: (S,a) => status(a[0] === '+%s' ? S.L.now : timestamp(S.L.now)),
  pwd: S => status(S.cwd),
  cd: (S,a) => { const p=path(S,a[0] || S.env.HOME); if (!directories.includes(p)) return fail('bash: cd: '+(a[0] || p)+': No such file or directory'); S.cwd=p; S.env.PWD=p; return status(); },
  ls: (S,a) => {
    const {flags,pos}=options(a,[],['-l','-a','-h']);
    const target=path(S,pos[0] || '.');
    const all=[...new Set([...directories,...Object.keys(fileTree),...Object.keys(S.fs),'/var/log/messages',engineLogFile,...pluginNames.map(n=>'/usr/lib/nagios/plugins/'+n)])];
    if (!all.includes(target)) return fail("ls: cannot access '"+(pos[0] || target)+"': No such file or directory",2);
    const rows=directories.includes(target) ? all.filter(p=>p!==target && p.slice(0,p.lastIndexOf('/'))===(target==='/'?'':target)) : [target];
    const owner=p=>p.startsWith('/home/quentin')||p.startsWith('/tmp/')?'quentin quentin':p.startsWith('/etc/prometheus')?'prometheus prometheus':p.startsWith('/var/log/centreon-engine')||p.startsWith('/etc/centreon-engine')?'centreon-engine centreon-engine':p.startsWith('/var/cache/nfdump')?'nfdump nfdump':'root root';
    const mode=p=>directories.includes(p)?'drwxr-xr-x':pluginNames.includes(p.split('/').pop())?'-rwxr-xr-x':p.startsWith('/etc/prometheus')?'-rw-rw-r--':'-rw-r--r--';
    const bytes=p=>directories.includes(p)?4096:(()=>{try{return read(S,p).length;}catch{return 211344;}})();
    return status(rows.sort().map(p=>flags['-l'] ? mode(p)+' '+(directories.includes(p)?2:1)+' '+owner(p)+' '+String(flags['-h']&&bytes(p)>=1024?(bytes(p)/1024).toFixed(1)+'K':bytes(p)).padStart(6)+' Dec 12 20:30 '+p.split('/').pop():p.split('/').pop()).join(flags['-l']?'\n':'  '));
  },
  cat: (S,a,input) => status(a.length?a.map(p=>p==='-'?input:read(S,p)).join(''):input),
  echo: (S,a) => status(a[0]==='-n'?join(a.slice(1)):join(a)),
  printf: (S,a) => { let i=1; return status(String(a[0] || '').replace(/%[sd%]|\\[nt]/g,m=>m==='%%'?'%':m==='\\n'?'\n':m==='\\t'?'\t':m==='%d'?String(Number(a[i++] || 0)):a[i++] || '')); },
  head: (S,a,input) => { const {text,count}=commandList(S,a,input);return status(text.split('\n').slice(0,count).join('\n')); },
  tail: (S,a,input) => { const {text,count}=commandList(S,a,input);return status(count?text.split('\n').slice(-count).join('\n'):''); },
  wc: (S,a,input) => {
    const {flags,pos}=options(a,[],['-l','-w','-c']);
    const data=pipelineInput(S,pos,input);
    const rows=[['-l',data?data.replace(/\n$/,'').split('\n').length:0],['-w',data.trim()?data.trim().split(/\s+/).length:0],['-c',Array.from(data).reduce((bytes,c)=>bytes+(c.codePointAt(0)<128?1:c.codePointAt(0)<2048?2:c.codePointAt(0)<65536?3:4),0)]];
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
  getent: (S,a) => { if(a[0]!=='hosts')return fail('getent: unsupported database',2);const h=targetHost(S,a[1]);return status(h.ip.padEnd(16)+h.id+'.aurora.local '+h.id); },
  clear: () => status('',0,{clear:true}),
  true: () => status(),
  false: () => fail(''),
  login: () => status('',0,{ask:'Mot de passe de démonstration (atelier) : ',secret:true,pending:'login'})
};
const usage = {
  snmpget:snmpHelp.replace('CMD','snmpget'),snmpwalk:snmpHelp.replace('CMD','snmpwalk'),snmpbulkwalk:snmpHelp.replace('CMD','snmpbulkwalk'),
  curl:'Usage: curl [options...] <url>\n -f, --fail   -s, --silent   -S, --show-error   -i, --include   -I, --head\n -G, --get --data-urlencode <data>   -X, --request <method>   -o, --output <file>   -w, --write-out <format>',
  promql:'promql [--json] [--start UNIX --end UNIX --step SECONDS] EXPRESSION (raccourci de l’atelier ; préfère promtool query instant http://prom:9090 EXPR)',
  promtool:'promtool check config FILE · promtool check rules FILE\npromtool query instant [--time=UNIX] http://prom:9090 EXPR\npromtool query range --start=UNIX --end=UNIX --step=30s http://prom:9090 EXPR',
  centreon:'centreon -u USER -p PASSWORD -o OBJECT -a ACTION [-v "VALUES"]\n  Objets : HOST, SERVICE, HTPL, STPL, CMD, INSTANCE, RTACKNOWLEDGEMENT, RTDOWNTIME\n  Actions : SHOW, ADD, SETPARAM, APPLYTPL · déploiement : -a APPLYCFG -v Central',
  nfdump:'nfdump -R DIR [-s srcip/bytes|dstip/bytes|ip/bytes|dstport/bytes] [-n N] [-c N] [-q] [FILTER]\n  Filtres : "dst port 443", "src host 10.20.0.50", "proto udp", combinés par and',
  sfcapd:'sfcapd -D -p 6343 -w /var/cache/nfdump/EXPORTER [-I IDENT] [-S 1] [-P PIDFILE]',
  systemctl:'systemctl status|is-active UNIT · sudo systemctl restart|reload UNIT · systemctl list-units',
  journalctl:'journalctl -u UNIT [--since "10 min ago"] [-n N] [-p err] [-o cat|json] [-g TEXTE] [--no-pager]',
  monctl:'monctl help · actions propres à l’atelier (horloge, carnet, lectures de synthèse)',
  check_ping:'Usage:\ncheck_ping -H <host_address> -w <wrta>,<wpl>% -c <crta>,<cpl>%\n [-p packets] [-t timeout] [-4|-6]',
  check_http:'Usage:\ncheck_http -H <vhost> | -I <IP-address> [-u <uri>] [-p <port>] [-S] [-C <age>[,<age>]]\n [-w <warn time>] [-c <critical time>] [-t <timeout>]',
  check_tcp:'Usage:\ncheck_tcp -H host -p port [-w <warning time>] [-c <critical time>] [-t <timeout>]',
  check_snmp:'Usage:\ncheck_snmp -H <ip_address> -o <OID> [-P 2c|3] [-C community] [-L authPriv -U user -a SHA-256 -A pass -x AES -X pass]',
  check_load:'Usage:\ncheck_load [-r] -w WLOAD1,WLOAD5,WLOAD15 -c CLOAD1,CLOAD5,CLOAD15'
};
function expandWord(S,chunks) {
  return chunks.map(part=>typeof part==='string'?part:part.name==='?'?String(S.last):S.env[part.name] || '').join('');
}
function runStage(S, stage, stdin, here) {
  let input=stdin;
  const redirects=[];
  for(const r of stage.redirects) {
    if(r.op==='<') input=read(S,expandWord(S,r.file));
    else if(r.op.startsWith('<<')) input=here[r.file] || '';
    else if(r.op!=='2>&1') redirects.push({...r,file:expandWord(S,r.file)});
  }
  const [name,...args]=stage.words.map(chunks=>expandWord(S,chunks));
  let result;
  if(!name) result=status();
  else if (name.startsWith('/usr/lib/nagios/plugins/') && /^check_(ping|http|tcp|snmp|load)$/.test(name.split('/').at(-1))) {
    return runStage(S,{...stage,words:[[name.split('/').at(-1)],...stage.words.slice(1)]},stdin,here);
  } else if(own(commands,name)) {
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
  const sensitive=/(?:^|\s)-(?:A|X|c)(?:\s|\S).*?/.test(line) && /snmp/.test(line) || /^\s*centreon\s/.test(line) && /\s-p/.test(line);
  if(!sensitive) S.history.push(line);
  if(S.history.length>100)S.history.shift();
  try {
    const chunks=line.split('\n'), command=chunks.shift();
    const jobs=shellPlan(shellTokens(command));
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
  if(parts[0]==='sudo'&&parts.length>1){parts.shift();}
  if(parts.length===1)candidates=Object.keys(commands).concat(pluginNames.map(n=>'/usr/lib/nagios/plugins/'+n));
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
  } else if(parts[0]==='centreon') {
    const previous=parts.at(-2);
    candidates=previous==='-o'?['HOST','SERVICE','HTPL','STPL','CMD','INSTANCE','RTACKNOWLEDGEMENT','RTDOWNTIME']:previous==='-a'?['SHOW','ADD','SETPARAM','APPLYTPL','APPLYCFG']:['-u','-p','-o','-a','-v','admin'];
  } else if(['systemctl','journalctl'].includes(parts[0])) candidates=[...Object.keys(units).map(u=>u+'.service'),'status','restart','reload','is-active','-u','--since','--no-pager'];
  else if(parts[0]==='nfdump'||parts[0]==='sfcapd') candidates=['/var/cache/nfdump/','/var/cache/nfdump/fw01','/var/cache/nfdump/sw-stade01','-R','-s','srcip/bytes','dstip/bytes','ip/bytes'];
  else if(parts[0]==='promql'||parts[0]==='promtool')candidates=[...Object.keys(X.definitions),'check','query','instant','range','config','rules','http://prom:9090',promConfig,ruleFile];
  else candidates=Object.keys(S.L.hosts);
  const matching=[...new Set(candidates)].filter(c=>c.startsWith(part)).sort();
  if(!matching.length)return null;
  let prefix=matching[0];
  while(!matching.every(c=>c.startsWith(prefix)))prefix=prefix.slice(0,-1);
  if(prefix===part && matching.length>1)return null;
  return line.slice(0,line.length-part.length)+prefix+(matching.length===1?' ':'');
}
function classify(line) {
  if(/\b(CRITICAL|UNKNOWN|ERROR|ERR|FAILED|No Such Instance|command not found|Timeout|failed|Permission denied|Invalid credentials|Object not found|Bad parameters|Connection refused|authentication required)\b/i.test(line))return 'err';
  if(/\bWARNING\b/.test(line))return 'chg';
  if(/\bOK\b|SUCCESS|HTTP\/1\.1 200|● .*\.service/.test(line))return 'okk';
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
