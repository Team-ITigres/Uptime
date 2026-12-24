/* Uptime · Cloud et conteneurs (BTS SIO SISR) — la commande docker (et docker compose) : options, sorties et messages d'erreur de l'outil.
   Dérivé du cours « Conteneurs et Kubernetes », sans podman ni Kubernetes. */
(function (G) {
'use strict';
const X = G.BCL, X2 = X.sh, FS = X.fs, { hex, table, dSize, dAgo, clone, isObj } = X.util, { R, E, opts, arr, ev } = X2;
// =====================================================================================  docker / podman
const DOCK_VERSION = 'Docker version 29.1.3, build f52814d';
function shortId(id) { return id.slice(0, 12); }
function cmdLine(D, c) { const img = D.images.find(i => i.id === c.imageId); const v = (img && img.config.Entrypoint || []).concat(c.cmd.length ? c.cmd : (img && img.config.Cmd || [])); const s = v.join(' '); return '"' + (s.length > 20 ? s.slice(0, 19) + '…' : s) + '"'; }
function portsStr(c) { if (c.state !== 'running') return ''; return (c.exp || []).filter(e => !c.ports.some(p => p.cont + '/' + p.proto === e)).concat(c.ports || []).map(p => typeof p === 'string' ? p : `${p.ip === '0.0.0.0' ? '0.0.0.0' : p.ip}:${p.host}->${p.cont}/${p.proto}` + (p.ip === '0.0.0.0' ? `, [::]:${p.host}->${p.cont}/${p.proto}` : '')).join(', '); }
function statusStr(S, D, c) {
  if (c.state === 'running') { const h = X.health(S.L, S.host, D, c); return 'Up ' + dAgo(S.L.clock - c.started) + (h ? ` (${h.status === 'starting' ? 'health: starting' : h.status})` : ''); }
  if (c.state === 'created') return 'Created';
  if (c.exitCode && ['always', 'unless-stopped'].includes(c.restart) && !c.stoppedByUser || /^on-failure/.test(c.restart) && c.exitCode && !c.stoppedByUser) return `Restarting (${c.exitCode}) ${dAgo(5)} ago`;
  return `Exited (${c.exitCode}) ${dAgo(S.L.clock - (c.finished || c.created))} ago`;
}
function findCtr(D, ref) { if (!ref) return null; return D.containers.find(c => c.name === ref || c.name === ref.replace(/^\//, '')) || (/^[0-9a-f]{3,64}$/.test(ref) ? D.containers.find(c => c.id.startsWith(ref)) : null) || null; }
function noCtr(D, ref) { return `Error response from daemon: No such container: ${ref}`; }
const RUN_VALS = ['--name', '-p', '--publish', '-e', '--env', '--env-file', '-v', '--volume', '--mount', '--network', '--net', '--restart', '-u', '--user', '-m', '--memory', '--cpus', '--health-cmd', '--health-interval', '--health-retries', '--health-timeout', '--health-start-period', '--entrypoint', '-w', '--workdir', '-l', '--label', '--cap-drop', '--cap-add', '--security-opt', '--tmpfs', '--pull', '--platform', '-h', '--hostname', '--network-alias', '--add-host', '--log-driver', '--log-opt', '--memory-reservation', '--pids-limit', '--ulimit', '--stop-timeout'];
const RUN_BOOL = ['d', 'detach', 'i', 'interactive', 't', 'tty', 'rm', 'P', 'publish-all', 'read-only', 'no-healthcheck', 'init', 'privileged', 'q', 'quiet', 'replace'];
function usage(D, sub, args) { const t = D.kind; return `${t}: '${t} ${sub}' requires at least 1 argument\n\nUsage:  ${t} ${sub} ${args}\n\nSee '${t} ${sub} --help' for more information`; }
function unknownFlag(D, sub, o, known) { const bad = Object.keys(o).filter(k => !['_', 'bad', 'dd'].includes(k) && !known.includes(k)); if (!bad.length) return null; return `unknown ${bad[0].length === 1 ? 'shorthand flag: \'' + bad[0] + '\' in -' + bad[0] : 'flag: --' + bad[0]}\n\nUsage:  ${D.kind} ${sub} [OPTIONS]\n\nRun '${D.kind} ${sub} --help' for more information`; }
function dockerCmd(S, D, a, stdin, piped) {
  const bin = 'docker';
  if (!a.length || a[0] === '--help' || a[0] === 'help') return R(`Usage:  ${bin} [OPTIONS] COMMAND\n\nA self-sufficient runtime for containers\n\nCommon Commands:\n  run         Create and run a new container from an image\n  exec        Execute a command in a running container\n  ps          List containers\n  build       Build an image from a Dockerfile\n  pull        Download an image from a registry\n  push        Upload an image to a registry\n  images      List images\n  login       Authenticate to a registry\n  version     Show the Docker version information\n  info        Display system-wide information\n\nManagement Commands:\n  compose*    Docker Compose\n  container   Manage containers\n  image       Manage images\n  network     Manage networks\n  system      Manage Docker\n  volume      Manage volumes`);
  if (a[0] === '--version' || a[0] === '-v') return R(DOCK_VERSION);
  let [sub, ...r] = a;
  const MAP = { container: { ls: 'ps', list: 'ps', rm: 'rm', inspect: 'inspect', logs: 'logs', stop: 'stop', start: 'start', restart: 'restart', run: 'run', exec: 'exec', prune: 'cprune', stats: 'stats' }, image: { ls: 'images', list: 'images', rm: 'rmi', inspect: 'inspect', history: 'history', tag: 'tag', pull: 'pull', push: 'push', build: 'build', prune: 'iprune' }, buildx: { build: 'build' } };
  if (MAP[sub]) { const m = MAP[sub][r[0]]; if (!m) return E(`${bin}: unknown command: ${bin} ${sub} ${r[0] || ''}\n\nRun '${bin} ${sub} --help' for more information`); sub = m; r = r.slice(1); }
  if (sub === 'rmi' && r[0] === undefined) return E(usage(D, 'rmi', 'IMAGE [IMAGE...]'));
  const H = DOCKER[sub];
  if (!H) return E(`docker: unknown command: docker ${sub}\n\nRun 'docker --help' for more information`);
  return H(S, D, r, stdin, bin);
}
const DOCKER = {};
DOCKER.version = (S, D) => R(`Client: Docker Engine - Community
 Version:           29.1.3
 API version:       1.52
 Go version:        go1.25.5
 Git commit:        f52814d
 Built:             Fri Dec 12 14:49:06 2025
 OS/Arch:           linux/amd64
 Context:           default

Server: Docker Engine - Community
 Engine:
  Version:          29.1.3
  API version:      1.52 (minimum version 1.44)
  Go version:       go1.25.5
  OS/Arch:          linux/amd64
 containerd:
  Version:          v2.2.0
 runc:
  Version:          1.3.4
 docker-init:
  Version:          0.19.0`);
DOCKER.info = (S, D) => { const run = D.containers.filter(c => c.state === 'running').length; return R(`Client: Docker Engine - Community\n Version:    29.1.3\n Context:    default\n Debug Mode: false\n Plugins:\n  buildx: Docker Buildx (Docker Inc.)\n    Version:  v0.30.1\n  compose: Docker Compose (Docker Inc.)\n    Version:  v2.40.3\n\nServer:\n Containers: ${D.containers.length}\n  Running: ${run}\n  Paused: 0\n  Stopped: ${D.containers.length - run}\n Images: ${D.images.length}\n Server Version: 29.1.3\n Storage Driver: overlayfs\n  driver-type: io.containerd.snapshotter.v1\n Logging Driver: json-file\n Cgroup Driver: systemd\n Cgroup Version: 2\n Security Options:\n  apparmor\n  seccomp\n   Profile: builtin\n  cgroupns\n Kernel Version: 6.12.57+deb13-amd64\n Operating System: Debian GNU/Linux 13 (trixie)\n CPUs: 8\n Total Memory: 15.6GiB\n Name: ' + S.L.hosts[S.host].name + '\n Docker Root Dir: /var/lib/docker\n Live Restore Enabled: true`); };
DOCKER.ps = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--filter', '-n']);
  let list = D.containers.filter(c => o.a || o.all || c.state === 'running');
  for (const f of arr(o.f || o.filter)) { const [k, v] = String(f).split('='); list = list.filter(c => k === 'name' ? c.name.includes(v) : k === 'status' ? (v === 'running' ? c.state === 'running' : c.state === v) : k === 'label' ? c.labels && (v.includes('=') ? c.labels[v.split('=')[0]] === v.split('=')[1] : v in c.labels) : true); }
  list = list.slice().sort((x, y) => y.created - x.created);
  if (o.q || o.quiet) return R(list.map(c => shortId(c.id)).join('\n'));
  if (o.format) return R(gofmtAll(o.format, list.map(c => ctrView(S, D, c))));
  
  const rows = [['CONTAINER ID', 'IMAGE', 'COMMAND', 'CREATED', 'STATUS', 'PORTS', 'NAMES']].concat(list.map(c => [shortId(c.id), c.image, cmdLine(D, c), dAgo(S.L.clock - c.created) + ' ago', statusStr(S, D, c), portsStr(c), c.name]));
  return R(table(rows, 3));
};
function ctrView(S, D, c) {
  const img = D.images.find(i => i.id === c.imageId), h = X.health(S.L, S.host, D, c);
  return { ID: shortId(c.id), Id: c.id, Names: c.name, Name: '/' + c.name, Image: c.image, Status: statusStr(S, D, c), State: { Status: c.state, Running: c.state === 'running', ExitCode: c.exitCode, Health: h ? { Status: h.status, FailingStreak: h.streak || 0, Log: [{ ExitCode: h.code, Output: h.log }] } : undefined, StartedAt: new Date((c.started || c.created) * 1000).toISOString() },
    Ports: portsStr(c), Created: new Date(c.created * 1000).toISOString(), Command: cmdLine(D, c),
    Config: { User: c.user || (img && img.config.User) || '', Env: Object.entries(X.envOf(img, c)).map(([k, v]) => k + '=' + v), Image: c.image, Cmd: c.cmd.length ? c.cmd : img && img.config.Cmd, Entrypoint: img && img.config.Entrypoint, WorkingDir: img && img.config.WorkingDir, Healthcheck: c.hc === null ? { Test: ['NONE'] } : (c.hc || (img && img.config.Healthcheck)) ? { Test: (c.hc || img.config.Healthcheck).test, Interval: (c.hc || img.config.Healthcheck).interval * 1e9 } : undefined, Labels: c.labels },
    HostConfig: { RestartPolicy: { Name: c.restart.split(':')[0], MaximumRetryCount: +(c.restart.split(':')[1] || 0) }, ReadonlyRootfs: c.readOnly, Memory: c.memory, NanoCpus: c.cpus * 1e9, PortBindings: Object.fromEntries((c.ports || []).map(p => [p.cont + '/' + p.proto, [{ HostIp: p.ip, HostPort: String(p.host) }]])), CapDrop: c.capDrop, SecurityOpt: c.secOpt },
    Mounts: (c.mounts || []).map(m => ({ Type: m.type === 'secret' ? 'bind' : m.type, Name: m.type === 'volume' ? m.src : undefined, Source: m.type === 'volume' ? '/var/lib/docker/volumes/' + m.src + '/_data' : m.type === 'secret' ? m.src : m.src, Destination: m.dst, RW: !m.ro })),
    NetworkSettings: { Networks: Object.fromEntries(Object.entries(c.nets || {}).map(([k, v]) => [k, { IPAddress: v.ip, Aliases: v.aliases || null }])) }, Networks: Object.keys(c.nets || {}).join(','), Size: '0B' };
}
// --format "table …" : en-têtes en capitales et colonnes alignées, comme la CLI Docker
const FMT_HEAD = { ID: 'CONTAINER ID', Names: 'NAMES', Image: 'IMAGE', Command: 'COMMAND', RunningFor: 'CREATED', CreatedSince: 'CREATED', CreatedAt: 'CREATED AT', Status: 'STATUS', State: 'STATE', Ports: 'PORTS', Repository: 'REPOSITORY', Tag: 'TAG', Size: 'SIZE', Networks: 'NETWORKS', Mounts: 'MOUNTS', Labels: 'LABELS' };
function gofmtAll(f, items, idHead) {
  if (!/^table\s/.test(String(f))) return items.map(v => gofmt(f, v)).join('\n');
  const body = String(f).replace(/^table\s+/, '');
  const head = body.replace(/\{\{\s*(?:json\s+)?\.(\w+)[^}]*\}\}/g, (m, k) => k === 'ID' && idHead ? idHead : FMT_HEAD[k] || k.toUpperCase());
  return table([head].concat(items.map(v => gofmt(body, v))).map(l => l.replace(/\\t/g, '\t').split('\t')), 3);
}
function gofmt(f, v) { // gabarits Go simples : {{.A.B}}, {{json .X}}, {{.X}}\t{{.Y}}, {{range .Mounts}}…{{end}}
  f = String(f).replace(/^table\s+/, '');
  const get = p => p === '.' ? v : p.replace(/^\./, '').split('.').reduce((o, k) => o == null ? undefined : o[k], v);
  return f.replace(/\{\{\s*range\s+(\.[\w.]+)\s*\}\}(.*?)\{\{\s*end\s*\}\}/g, (m, p, body) => (get(p) || []).map(x => gofmt(body, x)).join(''))
    .replace(/\{\{\s*json\s+([\w.]+)\s*\}\}/g, (m, p) => JSON.stringify(get(p) === undefined ? null : get(p)))
    .replace(/\{\{\s*(\.[\w.]*)\s*\}\}/g, (m, p) => { const x = get(p); return x === undefined ? '<no value>' : isObj(x) || Array.isArray(x) ? (Array.isArray(x) ? '[' + x.join(' ') + ']' : 'map[' + Object.entries(x).map(([k, y]) => k + ':' + (isObj(y) ? '{…}' : y)).join(' ') + ']') : String(x); })
    .replace(/\\t/g, '\t').replace(/\\n/g, '\n');
}
DOCKER.images = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--filter']);
  let list = D.images.slice().sort((x, y) => y.created - x.created);
  if (o._[0]) { const n = X.normRef(o._[0]); list = list.filter(i => i.tags.some(t => t === n.key || (!o._[0].includes(':') && t.split(':').slice(0, -1).join(':') === n.repo))); }
  const rows = [];
  for (const i of list) { if (!i.tags.length) { if (o.a || !o._.length) rows.push(['<none>', '<none>', i]); continue; } i.tags.forEach(t => { const k = t.lastIndexOf(':'); rows.push([t.slice(0, k), t.slice(k + 1), i]); }); }
  if (o.q || o.quiet) return R([...new Set(rows.map(r => shortId(r[2].id)))].join('\n'));
  if (o.format) return R(gofmtAll(o.format, rows.map(([repo, tag, i]) => ({ Repository: repo, Tag: tag, ID: shortId(i.id), Size: dSize(i.size), CreatedSince: dAgo(S.L.clock - i.created) + ' ago' })), 'IMAGE ID'));
  
  return R(table([['REPOSITORY', 'TAG', 'IMAGE ID', 'CREATED', 'SIZE']].concat(rows.map(([repo, tag, i]) => [repo, tag, shortId(i.id), dAgo(S.L.clock - i.created) + ' ago', dSize(i.size)])), 3));
};
DOCKER.history = (S, D, a) => {
  const o = opts(a, ['--format']); const img = X.findImage(D, o._[0]);
  if (!img) return E(`Error response from daemon: No such image: ${o._[0]}`);
  const rows = [['IMAGE', 'CREATED', 'CREATED BY', 'SIZE', 'COMMENT']];
  img.layers.slice().reverse().forEach((l, i) => { const by = l.by.length > 45 ? l.by.slice(0, 44) + '…' : l.by; rows.push([i === 0 ? shortId(img.id) : '<missing>', dAgo(S.L.clock - (l.at || img.created)) + ' ago', by, dSize(l.size || 0), l.base ? '' : 'buildkit.dockerfile.v0']); });
  return R(table(rows, 3));
};
DOCKER.pull = (S, D, a) => {
  const o = opts(a, ['--platform']); const ref = o._[0]; if (!ref) return E(usage(D, 'pull', '[OPTIONS] NAME[:TAG|@DIGEST]'));
  
  const have = X.findImage(D, ref);
  if (have) { const n = X.normRef(ref); return R(`${n.tag}: Pulling from ${n.remote ? n.repo : 'library/' + n.repo}\nDigest: sha256:${hex('digest' + (X.baseInfo(ref) || { key: ref }).key, 64)}\nStatus: Image is up to date for ${n.remote ? n.repo + ':' + n.tag : n.key}\n${n.full}`); }
  const r = X.pullInto(S.L, D, ref); if (r.err) return E(r.err, 1);
  ev(S, { t: 'pull', ref }); return R(r.out, 0, { dt: 8 });
};
function parsePort(p) { const pr = p.split('/'), parts = pr[0].split(':'); const proto = pr[1] || 'tcp'; if (parts.length === 1) return { cont: +parts[0], proto }; if (parts.length === 2) return { host: +parts[0], cont: +parts[1], proto }; return { ip: parts[0], host: +parts[1], cont: +parts[2], proto }; }
function parseMount(S, v, isMount) {
  if (isMount) { const kv = Object.fromEntries(v.split(',').map(x => { const k = x.indexOf('='); return k < 0 ? [x, 'true'] : [x.slice(0, k), x.slice(k + 1)]; })); const src = kv.source || kv.src, dst = kv.target || kv.destination || kv.dst; const type = kv.type || 'volume'; return { type, src: type === 'bind' ? FS.norm(src, S.cwd) : src, dst, ro: 'readonly' in kv || 'ro' in kv, strict: true }; }
  const p = v.split(':'); if (p.length === 1) return { type: 'volume', src: hex('anon' + v + S.L.clock, 64), dst: p[0], anon: true };
  const src = p[0], dst = p[1], ro = (p[2] || '').split(',').includes('ro');
  if (/^[./~]/.test(src)) return { type: 'bind', src: FS.norm(src, S.cwd), dst, ro };
  return { type: 'volume', src, dst, ro };
}
DOCKER.run = (S, D, a, stdin, bin) => {
  const o = opts(a, RUN_VALS, true);
  const bad = unknownFlag(D, 'run', o, RUN_BOOL.concat(RUN_VALS.map(x => x.replace(/^-+/, ''))));
  if (bad) return E(bad, 125);
  const ref = o._[0]; if (!ref) return E(usage(D, 'run', '[OPTIONS] IMAGE [COMMAND] [ARG...]'), 125);
  let pre = '';
  if (!X.findImage(D, ref)) {
    
    if (o.pull === 'never') return E(`docker: Error response from daemon: No such image: ${ref}\n\nRun 'docker run --help' for more information`, 125);
    const r = X.pullInto(S.L, D, ref);
    if (r.err) return E(`Unable to find image '${X.normRef(ref).key}' locally\ndocker: ${r.err}\n\nRun 'docker run --help' for more information`, 125);
    pre = `Unable to find image '${X.normRef(ref).key}' locally\n${r.out.replace(/\n[^\n]*$/, '')}\n`;
  }
  const env = [];
  for (const f of arr(o['env-file'])) { const t = FS.read(S.L, S.host, FS.norm(f, S.cwd)); if (t == null) return E(`docker: open ${f}: no such file or directory\n\nRun 'docker run --help' for more information`, 125); Object.entries(X.parseEnvFile(t)).forEach(([k, v]) => env.push(k + '=' + v)); }
  for (const e of arr(o.e).concat(arr(o.env))) { if (String(e).includes('=')) env.push(e); else if (S.env[e] != null) env.push(e + '=' + S.env[e]); }
  const ports = arr(o.p).concat(arr(o.publish)).map(parsePort);
  if (ports.some(p => !p.cont)) return E(`docker: invalid containerPort: ${arr(o.p)[0]}\n\nRun 'docker run --help' for more information`, 125);
  const img = X.findImage(D, ref);
  if (o.P || o['publish-all']) Object.keys(img.config.ExposedPorts || {}).forEach(k => ports.push({ cont: +k.split('/')[0], proto: k.split('/')[1] }));
  const mounts = arr(o.v).concat(arr(o.volume)).map(v => parseMount(S, v)).concat(arr(o.mount).map(v => parseMount(S, v, true)));
  const restart = o.restart || 'no';
  if (!/^(no|always|unless-stopped|on-failure(:\d+)?)$/.test(restart)) return E(`docker: invalid restart policy '${restart}'\n\nRun 'docker run --help' for more information`, 125);
  if ((o.rm) && restart !== 'no') return E('docker: Conflicting options: --restart and --rm\n\nRun \'docker run --help\' for more information', 125);
  let hc;
  if (o['no-healthcheck']) hc = null;
  else if (o['health-cmd']) hc = { test: ['CMD-SHELL', o['health-cmd']], interval: X.parseDur(o['health-interval']) || 30, timeout: X.parseDur(o['health-timeout']) || 30, retries: +(o['health-retries'] || 3), start: X.parseDur(o['health-start-period']) || 0 };
  const memS = o.m || o.memory; const mem = memS ? (parseFloat(memS) * ({ k: 1 / 1024, m: 1, g: 1024 }[String(memS).slice(-1).toLowerCase()] || 1 / 1048576)) : 0;
  
  const spec = { name: o.name, image: ref, env, ports, mounts, restart, network: o.network || o.net, user: o.u || o.user, readOnly: o['read-only'], memory: mem, cpus: +(o.cpus || 0), tty: o.t || o.tty, rm: o.rm, cmd: o._.slice(1), hc, labels: Object.fromEntries(arr(o.l).concat(arr(o.label)).map(x => [String(x).split('=')[0], String(x).split('=').slice(1).join('=')])), capDrop: arr(o['cap-drop']), secOpt: arr(o['security-opt']) };
  const r = X.runContainer(S.L, S.host, D, spec);
  if (r.err) { if (r.created) { r.created.state = 'created'; D.containers.push(Object.assign(r.created, { nets: {} })); } return E(pre + r.err, 125); }
  const c = r.c;
  if (o.d || o.detach) return R(pre + c.id, 0, { dt: 3 });
  if (c.state === 'running' && (o.t || o.tty) && (o.i || o.interactive) && /^(\/bin\/)?(sh|bash)$/.test((c.cmd.length ? c.cmd : img.config.Cmd || [])[0] || '')) { S.st.push({ kind: 'ctr', main: true, host: S.host, boots: S.top.boots, id: c.id, cwd: '/', home: '/root', user: 'root', env: {}, groups: [], sh: /alpine/.test(img.os) ? 'sh' : 'bash' }); return R(pre.trimEnd(), 0, { aide: 'tu es dans le conteneur ; exit l\'arrête et te ramène à la machine.' }); }
  const logs = (c.logs || []).join('\n');
  if (c.state === 'exited') return R(pre + logs, c.exitCode);
  return R(pre + logs + (logs ? '\n' : '') + `[simulateur] conteneur « ${c.name} » lancé au premier plan : le terminal resterait attaché à ses journaux (Ctrl+C l'arrêterait). Ici il continue en arrière-plan ; préfère -d pour un service.`, 0, { dt: 3 });
};
function stopCtr(S, D, c) { c.state = 'exited'; c.exitCode = 0; c.finished = S.L.clock; c.stoppedByUser = true; }
DOCKER.stop = (S, D, a) => { const o = opts(a, ['-t', '--time', '-s', '--signal']); if (!o._.length) return E(usage(D, 'stop', '[OPTIONS] CONTAINER [CONTAINER...]')); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(out.concat([noCtr(D, n)]).join('\n')); if (c.state === 'running') stopCtr(S, D, c); out.push(n); } return R(out.join('\n'), 0, { dt: 10 }); };
DOCKER.kill = DOCKER.stop;
DOCKER.start = (S, D, a) => { const o = opts(a); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(noCtr(D, n)); if (c.state !== 'running') { c.stoppedByUser = false; X.evalContainer(S.L, S.host, D, c); } out.push(n); } return R(out.join('\n')); };
DOCKER.restart = (S, D, a) => { const o = opts(a, ['-t']); const out = []; for (const n of o._) { const c = findCtr(D, n); if (!c) return E(noCtr(D, n)); c.stoppedByUser = false; X.evalContainer(S.L, S.host, D, c); out.push(n); } return R(out.join('\n'), 0, { dt: 10 }); };
DOCKER.rm = (S, D, a) => {
  const o = opts(a); if (!o._.length) return E(usage(D, 'rm', '[OPTIONS] CONTAINER [CONTAINER...]'));
  const out = [], errs = [];
  for (const n of o._) {
    const c = findCtr(D, n); if (!c) { errs.push(noCtr(D, n)); continue; }
    if (c.state === 'running' && !(o.f || o.force)) { errs.push(`Error response from daemon: cannot remove container "/${c.name}": container is running: stop the container before removing or force remove`); continue; }
    D.containers = D.containers.filter(x => x !== c);
    if (o.v) (c.mounts || []).filter(m => m.anon).forEach(m => { D.volumes = D.volumes.filter(v => v.name !== m.src); });
    out.push(n); ev(S, { t: 'rm', name: c.name });
  }
  return errs.length ? E(out.concat(errs).join('\n')) : R(out.join('\n'));
};
DOCKER.cprune = (S, D, a) => { const dead = D.containers.filter(c => c.state !== 'running'); D.containers = D.containers.filter(c => c.state === 'running'); dead.forEach(c => ev(S, { t: 'rm', name: c.name })); return R(opts(a).f || opts(a).force ? 'Deleted Containers:\n' + dead.map(c => c.id).join('\n') + `\n\nTotal reclaimed space: ${dead.length ? '12.4kB' : '0B'}` : 'WARNING! This will remove all stopped containers.\nAre you sure you want to continue? [y/N] (relance avec -f : le terminal simulé ne lit pas de confirmation)'); };
DOCKER.rmi = (S, D, a) => {
  const o = opts(a); const out = [];
  for (const ref of o._) {
    const img = X.findImage(D, ref); if (!img) return E(out.concat([`Error response from daemon: No such image: ${ref}`]).join('\n'));
    const users = D.containers.filter(c => c.imageId === img.id);
    if (users.length && !(o.f || o.force)) return E(out.concat([`Error response from daemon: conflict: unable to delete ${ref} (must be forced) - container ${shortId(users[0].id)} is using its referenced image ${shortId(img.id)}`]).join('\n'));
    const tag = img.tags.find(t => t === X.normRef(ref).key);
    if (tag && img.tags.length > 1) { img.tags = img.tags.filter(t => t !== tag); out.push('Untagged: ' + tag); continue; }
    img.tags.forEach(t => out.push('Untagged: ' + t)); out.push('Deleted: sha256:' + img.id);
    D.images = D.images.filter(i => i !== img);
  }
  return R(out.join('\n'));
};
DOCKER.iprune = (S, D, a) => {
  const o = opts(a, ['--filter']); const all = o.a || o.all;
  if (!(o.f || o.force)) return R(`WARNING! This will remove all ${all ? 'images without at least one container associated to them' : 'dangling images'}.\nAre you sure you want to continue? [y/N] (relance avec -f : le terminal simulé ne lit pas de confirmation)`);
  const used = new Set(D.containers.map(c => c.imageId));
  const gone = D.images.filter(i => !used.has(i.id) && (all || !i.tags.length));
  D.images = D.images.filter(i => !gone.includes(i));
  const space = gone.reduce((x, i) => x + i.size, 0);
  return R((gone.length ? 'Deleted Images:\n' + gone.map(i => (i.tags.length ? i.tags.map(t => 'untagged: ' + t).join('\n') + '\n' : '') + 'deleted: sha256:' + i.id).join('\n') + '\n\n' : '') + 'Total reclaimed space: ' + dSize(space));
};
DOCKER.logs = (S, D, a) => {
  const o = opts(a, ['--tail', '-n', '--since']); const c = findCtr(D, o._[0]); if (!o._[0]) return E(usage(D, 'logs', '[OPTIONS] CONTAINER'));
  if (!c) return E(noCtr(D, o._[0]));
  let l = (c.logs || []).slice(); const n = o.tail || o.n; if (n && n !== 'all') l = l.slice(-(+n));
  ev(S, { t: 'logs', name: c.name });
  return R(l.join('\n') + (o.f || o.follow ? '\n[simulateur] -f suivrait le flux en continu ; Ctrl+C rendrait la main.' : ''));
};
DOCKER.inspect = (S, D, a) => {
  const o = opts(a, ['--format', '-f', '--type']); const out = [];
  for (const n of o._) {
    const c = o.type !== 'image' ? findCtr(D, n) : null; const img = !c ? X.findImage(D, n) : null;
    const net = !c && !img ? D.networks.find(x => x.name === n) : null; const vol = !c && !img && !net ? D.volumes.find(v => v.name === n) : null;
    if (!c && !img && !net && !vol) return E(`[]\nError: No such object: ${n}`);
    let v;
    if (c) { v = ctrView(S, D, c); ev(S, { t: 'inspect', name: c.name }); }
    else if (img) { v = { Id: 'sha256:' + img.id, RepoTags: img.tags, Created: new Date(img.created * 1000).toISOString(), Size: Math.round(img.size * 1e6), Os: 'linux', Architecture: 'amd64', Config: { User: img.config.User, Env: img.config.Env, Cmd: img.config.Cmd, Entrypoint: img.config.Entrypoint, WorkingDir: img.config.WorkingDir, ExposedPorts: img.config.ExposedPorts, Healthcheck: img.config.Healthcheck ? { Test: img.config.Healthcheck.test, Interval: img.config.Healthcheck.interval * 1e9, Timeout: img.config.Healthcheck.timeout * 1e9, StartPeriod: (img.config.Healthcheck.start || 0) * 1e9, Retries: img.config.Healthcheck.retries } : null, Labels: img.config.Labels }, RootFS: { Type: 'layers', Layers: img.layers.filter(l => !l.empty).map(l => 'sha256:' + hex(l.by + img.id, 64)) } }; ev(S, { t: 'inspect-image', id: img.id }); }
    else if (net) v = { Name: net.name, Id: net.id, Driver: net.driver, Internal: !!net.internal, IPAM: { Config: net.subnet ? [{ Subnet: net.subnet, Gateway: net.gw }] : [] }, Containers: Object.fromEntries(D.containers.filter(c2 => c2.nets && c2.nets[net.name]).map(c2 => [c2.id, { Name: c2.name, IPv4Address: c2.nets[net.name].ip + '/16' }])), Labels: net.labels || {} };
    else v = { Name: vol.name, Driver: 'local', Mountpoint: '/var/lib/docker/volumes/' + vol.name + '/_data', Labels: vol.labels || {}, Scope: 'local', CreatedAt: new Date(vol.created * 1000).toISOString() };
    out.push(o.format || o.f ? gofmt(o.format || o.f, v) : v);
  }
  return R(o.format || o.f ? out.join('\n') : JSON.stringify(out, null, 4));
};
DOCKER.build = (S, D, a) => {
  const o = opts(a, ['-t', '--tag', '-f', '--file', '--build-arg', '--target', '--platform', '--progress', '--secret', '--cache-from']);
  
  const ctxArg = o._[0]; if (!ctxArg) return E(`ERROR: docker: 'docker buildx build' requires 1 argument\n\nUsage:  docker buildx build [OPTIONS] PATH | URL | -\n\nRun 'docker buildx build --help' for more information`);
  const tags = arr(o.t).concat(arr(o.tag));
  for (const t of tags) if (!/^[a-z0-9]([a-z0-9._\/:-]*)$/.test(t) || /:.*:.*:/.test(t)) return E(`ERROR: failed to build: invalid tag "${t}": invalid reference format${/[A-Z]/.test(t) ? ': repository name must be lowercase' : ''}`);
  const ctx = FS.norm(ctxArg, S.cwd), file = o.f || o.file ? FS.norm(o.f || o.file, S.cwd) : null;
  const r = X.dockerBuild(S.L, S.host, { ctx, ctxArg, tags, file });
  if (r.err) return E(r.err, 1, { dt: 20 });
  return R(r.out, 0, { dt: 40 });
};
DOCKER.tag = (S, D, a) => {
  const [src, dst] = a; if (!dst) return E(`docker: 'docker tag' requires 2 arguments\n\nUsage:  docker tag SOURCE_IMAGE[:TAG] TARGET_IMAGE[:TAG]\n\nSee 'docker tag --help' for more information`);
  const img = X.findImage(D, src); if (!img) return E(`Error response from daemon: No such image: ${src}`);
  if (/[A-Z]/.test(dst)) return E(`Error parsing reference: "${dst}" is not a valid repository/tag: invalid reference format: repository name must be lowercase`);
  const k = X.normRef(dst).key; D.images.forEach(i => { i.tags = i.tags.filter(t => t !== k); }); img.tags.push(k);
  return R('');
};
DOCKER.logout = (S, D, a) => { const reg = a[0] || 'docker.io'; delete D.auth[reg]; return R(`Removing login credentials for ${reg}`); };
DOCKER.push = (S, D, a) => {
  const ref = opts(a)._[0]; if (!ref) return E(usage(D, 'push', '[OPTIONS] NAME[:TAG]'));
  const n = X.normRef(ref), img = X.findImage(D, ref);
  if (!img) return E(`An image does not exist locally with the tag: ${n.remote ? n.repo : n.key.split(':')[0]}`);
  if (!n.remote) return E(`The push refers to repository [${n.full.replace(/:[^:]+$/, '')}]\n${shortId(hex(img.id + 'l', 64))}: Preparing\ndenied: requested access to the resource is denied`);
  const reg = n.repo.split('/')[0];
  const ids = img.layers.filter(l => !l.empty).map(l => shortId(hex(l.by + img.id, 64))).reverse();
  if (!D.auth[reg]) return E(`The push refers to repository [${n.repo}]\n${ids.map(x => x + ': Preparing').join('\n')}\nunauthorized: unauthorized to access repository: ${n.repo.split('/').slice(1).join('/')}, action: push: unauthorized to access repository: ${n.repo.split('/').slice(1).join('/')}, action: push`);
  const repo = S.L.registry[n.repo] = S.L.registry[n.repo] || {};
  const digest = hex('digest' + img.id, 64);
  repo[n.tag] = { digest, size: img.size, created: S.L.clock, img: clone(img) };
  ev(S, { t: 'push', ref: n.key, id: img.id, digest });
  return R(`The push refers to repository [${n.repo}]\n${ids.map(x => x + ': Pushed').join('\n')}\n${n.tag}: digest: sha256:${digest} size: ${1500 + ids.length * 210}`, 0, { dt: 12 });
};
DOCKER.network = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r, ['-d', '--driver', '--subnet', '--label']);
  if (sub === 'ls' || sub === 'list') return R(table([['NETWORK ID', 'NAME', 'DRIVER', 'SCOPE']].concat(D.networks.map(n => [shortId(n.id), n.name, n.driver, 'local'])), 3));
  if (sub === 'create') { const name = o._[0]; if (!name) return E(usage(D, 'network create', '[OPTIONS] NETWORK')); if (D.networks.some(n => n.name === name)) return E(`Error response from daemon: network with name ${name} already exists`); const net = X.newNetwork(D, name, { driver: o.d || o.driver, internal: o.internal, subnet: o.subnet, at: S.L.clock }); return R(net.id); }
  if (sub === 'rm') { const out = []; for (const n of o._) { const net = D.networks.find(x => x.name === n); if (!net) return E(`Error response from daemon: network ${n} not found`); if (net.builtin) return E(`Error response from daemon: ${n} is a pre-defined network and cannot be removed`); if (D.containers.some(c => c.nets && c.nets[n] && c.state === 'running')) return E(`Error response from daemon: error while removing network: network ${n} id ${net.id} has active endpoints`); D.networks = D.networks.filter(x => x !== net); out.push(n); } return R(out.join('\n')); }
  if (sub === 'inspect') return DOCKER.inspect(S, D, r);
  if (sub === 'connect' || sub === 'disconnect') { const [nn, cn] = o._; const c = findCtr(D, cn); if (!c) return E(noCtr(D, cn)); if (!D.networks.some(x => x.name === nn)) return E(`Error response from daemon: network ${nn} not found`); if (sub === 'connect') X.connect(D, c, nn, [c.name]); else delete c.nets[nn]; return R(''); }
  if (sub === 'prune') { const used = new Set(D.containers.flatMap(c => Object.keys(c.nets || {}))); const gone = D.networks.filter(n => !n.builtin && !used.has(n.name)); D.networks = D.networks.filter(n => !gone.includes(n)); return R(gone.length ? 'Deleted Networks:\n' + gone.map(n => n.name).join('\n') : ''); }
  return E(`Usage:  ${D.kind} network COMMAND\n\nManage networks\n\nCommands:\n  connect     Connect a container to a network\n  create      Create a network\n  disconnect  Disconnect a container from a network\n  inspect     Display detailed information on one or more networks\n  ls          List networks\n  prune       Remove all unused networks\n  rm          Remove one or more networks`);
};
DOCKER.volume = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r, ['--label', '-d', '--driver']);
  if (sub === 'ls' || sub === 'list') return R(table([['DRIVER', 'VOLUME NAME']].concat(D.volumes.map(v => ['local', v.name])), 4));
  if (sub === 'create') { const name = o._[0] || hex('vol' + S.L.clock, 64); if (!D.volumes.some(v => v.name === name)) D.volumes.push({ name, driver: 'local', created: S.L.clock, labels: {} }); return R(name); }
  if (sub === 'rm') { const out = []; for (const n of o._) { const v = D.volumes.find(x => x.name === n); if (!v) return E(`Error response from daemon: get ${n}: no such volume`); const u = D.containers.find(c => (c.mounts || []).some(m => m.type === 'volume' && m.src === n)); if (u && !(o.f || o.force)) return E(`Error response from daemon: remove ${n}: volume is in use - [${u.id}]`); D.volumes = D.volumes.filter(x => x !== v); out.push(n); } return R(out.join('\n')); }
  if (sub === 'inspect') return DOCKER.inspect(S, D, r);
  if (sub === 'prune') { if (!(o.f || o.force)) return R('WARNING! This will remove anonymous local volumes not used by at least one container.\nAre you sure you want to continue? [y/N] (relance avec -f)'); const used = new Set(D.containers.flatMap(c => (c.mounts || []).filter(m => m.type === 'volume').map(m => m.src))); const gone = D.volumes.filter(v => !used.has(v.name) && (o.a || o.all || v.anon)); D.volumes = D.volumes.filter(v => !gone.includes(v)); return R((gone.length ? 'Deleted Volumes:\n' + gone.map(v => v.name).join('\n') + '\n\n' : '') + 'Total reclaimed space: ' + (gone.length ? '47.2MB' : '0B')); }
  return E(`Usage:  ${D.kind} volume COMMAND\n\nManage volumes\n\nCommands:\n  create      Create a volume\n  inspect     Display detailed information on one or more volumes\n  ls          List volumes\n  prune       Remove unused local volumes\n  rm          Remove one or more volumes`);
};
DOCKER.system = (S, D, a) => {
  const [sub, ...r] = a; const o = opts(r);
  if (sub === 'df') {
    const used = new Set(D.containers.map(c => c.imageId)); const tot = D.images.reduce((x, i) => x + i.size, 0), rec = D.images.filter(i => !used.has(i.id)).reduce((x, i) => x + i.size, 0);
    const vol = D.volumes.length, cache = D.cache.length * 31;
    return R(table([['TYPE', 'TOTAL', 'ACTIVE', 'SIZE', 'RECLAIMABLE'], ['Images', D.images.length, used.size, dSize(tot), dSize(rec) + ` (${tot ? Math.round(rec / tot * 100) : 0}%)`], ['Containers', D.containers.length, D.containers.filter(c => c.state === 'running').length, '24.6kB', '8.2kB (33%)'], ['Local Volumes', vol, vol, vol ? '47.2MB' : '0B', '0B (0%)'], ['Build Cache', D.cache.length, 0, dSize(cache), dSize(cache)]], 4));
  }
  if (sub === 'prune') { if (!(o.f || o.force)) return R(`WARNING! This will remove:\n  - all stopped containers\n  - all networks not used by at least one container\n  - all ${o.a || o.all ? 'images without at least one container associated to them' : 'dangling images'}\n  - unused build cache\n\nAre you sure you want to continue? [y/N] (relance avec -f)`); DOCKER.cprune(S, D, ['-f']); DOCKER.network(S, D, ['prune']); const r2 = DOCKER.iprune(S, D, ['-f'].concat(o.a || o.all ? ['-a'] : [])); const c = D.cache.length * 31; D.cache = []; return R(`Deleted build cache objects: ${Math.round(c / 31)}\n\n` + r2.out.replace(/Total reclaimed space: (.*)$/, 'Total reclaimed space: $1 (+ ' + dSize(c) + ' de cache)')); }
  if (sub === 'info') return DOCKER.info(S, D);
  return E(`Usage:  docker system COMMAND\n\nCommands:\n  df          Show docker disk usage\n  info        Display system-wide information\n  prune       Remove unused data`);
};
DOCKER.stats = (S, D, a) => {
  const run = D.containers.filter(c => c.state === 'running');
  const rows = [['CONTAINER ID', 'NAME', 'CPU %', 'MEM USAGE / LIMIT', 'MEM %', 'NET I/O', 'BLOCK I/O', 'PIDS']];
  run.forEach(c => { const img = D.images.find(i => i.id === c.imageId); const mem = { mariadb: 96.4, inscr: 41.2 }[img.app] || 6.1; const lim = c.memory ? c.memory : S.L.hosts[S.host].mem * 1024; rows.push([shortId(c.id), c.name, 0.02.toFixed(2) + '%', `${mem}MiB / ${c.memory ? c.memory + 'MiB' : S.L.hosts[S.host].mem + 'GiB'}`, (mem / lim * 100).toFixed(2) + '%', '12.3kB / 4.1kB', '0B / 8.19kB', img.app === 'mariadb' ? '9' : '6']); });
  return R(table(rows, 3) + (a.includes('--no-stream') ? '' : '\n[simulateur] sans --no-stream, l\'affichage se rafraîchirait en continu.'));
};
// ---------------------------------------------------------------------------------- docker compose
DOCKER.compose = (S, D, a) => {
  
  const g = opts(a, ['-f', '--file', '-p', '--project-name'], true);
  const [sub, ...r] = g._;
  if (!sub || sub === 'version') return sub ? R('Docker Compose version v2.40.3') : E('Usage:  docker compose [OPTIONS] COMMAND');
  const M = X.composeLoad(S.L, S.host, S.cwd, g.f || g.file);
  const warn = M.warn && M.warn.length ? M.warn.join('\n') + '\n' : '';
  if (M.err && sub !== 'ls') return E(warn + M.err, 1);
  const P = g.p || g['project-name'] || M.proj;
  if (g.p || g['project-name']) M.proj = P;
  const mine = () => D.containers.filter(c => c.compose && c.compose.project === P);
  const o = opts(r, ['--tail', '-t', '--timeout', '--format', '-n'], sub === 'exec');
  if (sub === 'config') { ev(S, { t: 'compose-config', proj: P }); if (o.services) return R(warn + Object.keys(M.svcs).join('\n')); const raw = clone(M.raw); delete raw.version; raw.name = P; return R(warn + X.yaml.dump(raw).replace(/\n$/, '')); }
  if (sub === 'up') {
    const res = X.composeUp(S.L, S.host, M, o._);
    const lines = res.lines.map(([ic, obj, st, t]) => ` ${ic} ${obj.padEnd(34)} ${st.padEnd(9)} ${t}`.trimEnd());
    const head = `[+] Running ${res.lines.filter(l => l[0] === '✔').length}/${res.lines.length}`;
    if (res.err) return E(warn + head + '\n' + lines.join('\n') + '\n' + res.err, 1, { dt: 30 });
    let tail = '';
    if (!(o.d || o.detach)) tail = '\nAttaching to ' + mine().map(c => c.name).join(', ') + '\n' + mine().flatMap(c => (c.logs || []).slice(-2).map(l => c.compose.service.padEnd(5) + ' | ' + l)).join('\n') + '\n[simulateur] sans -d, compose resterait attaché aux journaux ; ici la pile continue en arrière-plan.';
    return R(warn + head + '\n' + lines.join('\n') + tail, 0, { dt: 25 });
  }
  if (sub === 'down') { const lines = X.composeDown(S.L, S.host, P, o.v || o.volumes); ev(S, { t: 'compose-down', proj: P, v: !!(o.v || o.volumes) }); return R(warn + `[+] Running ${lines.length}/${lines.length}\n` + lines.map(([ic, obj, st, t]) => ` ${ic} ${obj.padEnd(34)} ${st.padEnd(9)} ${t}`).join('\n'), 0, { dt: 8 }); }
  if (sub === 'ps') {
    const list = mine().filter(c => o.a || o.all || c.state === 'running');
    return R(warn + table([['NAME', 'IMAGE', 'COMMAND', 'SERVICE', 'CREATED', 'STATUS', 'PORTS']].concat(list.map(c => [c.name, c.image, cmdLine(D, c), c.compose.service, dAgo(S.L.clock - c.created) + ' ago', statusStr(S, D, c), portsStr(c)])), 3));
  }
  if (sub === 'logs') { const list = mine().filter(c => !o._.length || o._.includes(c.compose.service)); const n = o.tail; return R(list.flatMap(c => { let l = c.logs || []; if (n && n !== 'all') l = l.slice(-(+n)); return l.map(x => c.name.padEnd(20) + ' | ' + x); }).join('\n')); }
  if (sub === 'exec') { const svc = o._[0]; const c = mine().find(x => x.compose.service === svc); if (!c) return E(`service "${svc}" is not running`); return DOCKER.exec(S, D, (o.T ? [] : ['-i', '-t']).concat(c.name, o._.slice(1))); }
  if (sub === 'stop' || sub === 'restart' || sub === 'start') { const list = mine().filter(c => !o._.length || o._.includes(c.compose.service)); list.forEach(c => { if (sub === 'stop') stopCtr(S, D, c); else { c.stoppedByUser = false; X.evalContainer(S.L, S.host, D, c); } }); return R(`[+] ${sub === 'stop' ? 'Stopping' : sub === 'start' ? 'Starting' : 'Restarting'} ${list.length}/${list.length}\n` + list.map(c => ` ✔ Container ${c.name}  ${sub === 'stop' ? 'Stopped' : 'Started'}`).join('\n')); }
  if (sub === 'pull') { const out = []; for (const s of Object.values(M.svcs)) if (s.image) { const r2 = X.pullInto(S.L, D, s.image); out.push(` ✔ ${s.name} ${r2.err ? 'Error' : 'Pulled'}`); } return R('[+] Pulling ' + out.length + '/' + out.length + '\n' + out.join('\n')); }
  if (sub === 'ls') { const ps = [...new Set(D.containers.filter(c => c.compose).map(c => c.compose.project))]; return R(table([['NAME', 'STATUS', 'CONFIG FILES']].concat(ps.map(p => { const cs = D.containers.filter(c => c.compose && c.compose.project === p); return [p, `running(${cs.filter(c => c.state === 'running').length})`, cs[0].compose.file]; })), 3)); }
  return E(`unknown docker command: "compose ${sub}"`);
};

// ---------------------------------------------------------------- une commande exécutée dans un conteneur
const NOEX = n => ({ out: `OCI runtime exec failed: exec failed: unable to start container process: exec: "${n}": executable file not found in $PATH: unknown`, code: 127 });
X.inCtr = (L, host, c, argv, cwd) => {
  const D = L.docker[host], img = D.images.find(i => i.id === c.imageId), env = X.envOf(img, c), wd = cwd || img.config.WorkingDir || '/', ok = (o, code) => ({ out: o == null ? '' : String(o).replace(/\n$/, ''), code: code || 0 }), alp = /alpine/.test(img.os), n = (argv[0] || '').replace(/^\/(usr\/)?s?bin\//, ''), a = argv.slice(1), rd = p => X.ctrRead(L, host, c, FS.norm(p, wd));
  if (img.os === 'scratch') return NOEX(argv[0]); if (/^(sh|bash|ash)$/.test(n)) { if (n === 'bash' && alp) return NOEX('bash'); if (a[0] !== '-c') return ok(''); let out = [], code = 0; for (const x of String(a[1] || '').split(/\s*(?:&&|;)\s*/)) { const m = x.match(/^(.*?)\s*(>>?)\s*(\S+)$/), r = X.inCtr(L, host, c, ((m ? m[1] : x).match(/"[^"]*"|'[^']*'|\S+/g) || []).map(y => y.replace(/^(["'])(.*)\1$/, '$2')), wd); code = r.code; if (m) { const e = X.ctrWrite(L, host, c, FS.norm(m[3], wd), r.out + '\n', m[2] === '>>'); if (e) { out.push(`sh: ${m[3]}: ${e}`); code = 1; } else X.ev(L, 'ctr-write', { host, name: c.name, p: FS.norm(m[3], wd) }); } else if (r.out) out.push(r.out); if (code) break; } return ok(out.join('\n'), code); }
  if (n === 'env' || n === 'printenv') return a[0] ? ok(env[a[0]], env[a[0]] == null ? 1 : 0) : ok(Object.entries(Object.assign({ HOSTNAME: c.id.slice(0, 12), HOME: '/root' }, env)).map(([k, v]) => k + '=' + v).join('\n')); if (n === 'hostname') return ok(c.id.slice(0, 12)); if (n === 'whoami') return ok(c.user || img.config.User || 'root'); if (n === 'id') return ok('uid=0(root) gid=0(root) groups=0(root)'); if (n === 'pwd') return ok(wd); if (n === 'echo') return ok(a.join(' ')); if (n === 'date') return ok(new Date(L.clock * 1000).toUTCString()); if (n === 'uname') return ok(`Linux ${c.id.slice(0, 12)} ${L.hosts[host].os === 'ubuntu' ? '6.14.0-1021-azure' : '6.12.94+deb13-amd64'} x86_64`); if (n === 'true' || n === 'sleep') return ok('');
  if (n === 'cat') { const o = []; for (const f of a) { const t = rd(f); if (t == null) return ok(`cat: ${alp ? `can't open '${f}'` : f}: No such file or directory`, 1); o.push(t.replace(/\n$/, '')); } return ok(o.join('\n')); }
  if (n === 'ls') { const p = FS.norm(a.filter(x => x[0] !== '-')[0] || '.', wd), l = X.ctrList(L, host, c, p); if (!l.length && X.ctrRead(L, host, c, p) != null) return ok(p); const known = p === wd || p === '/' || (c.mounts || []).some(m => m.dst === p) || l.length; return known ? ok(l.join(a.some(x => /^-\w*[l1]/.test(x)) ? '\n' : '  ')) : ok(`ls: ${alp ? '' : 'cannot access \''}${p}${alp ? '' : '\''}: No such file or directory`, alp ? 1 : 2); }
  if (n === 'touch' || n === 'rm' || n === 'mkdir') { const f = a.filter(x => x[0] !== '-')[0]; if (!f) return ok(`${n}: missing operand`, 1); if (n === 'mkdir') return ok(''); const p = FS.norm(f, wd); if (n === 'rm' && rd(f) == null) return ok(`rm: can't remove '${f}': No such file or directory`, 1); const e = n === 'touch' ? X.ctrWrite(L, host, c, p, '', true) : X.ctrWrite(L, host, c, p, null); return e ? ok(`${n}: ${f}: ${e}`, 1) : ok(''); }
  if (n === 'ps') return alp ? ok(`PID   USER     TIME  COMMAND\n    1 root      0:00 ${img.config.Cmd.join(' ')}`) : NOEX('ps'); if (n === 'nginx') return img.app === 'nginx' ? ok(a.includes('-t') ? 'nginx: configuration file /etc/nginx/nginx.conf test is successful' : 'nginx version: nginx/1.30.0') : NOEX('nginx'); if (n === 'php') return /php|inscr/.test(img.app || '') ? ok(a[0] === '-m' ? ['[PHP Modules]', 'Core', 'date', 'PDO', ...img.ext].join('\n') : 'PHP 8.4.16 (cli) (built: Jan 13 2026 00:12:44) (NTS)') : NOEX('php');
  if (n === 'getent') { const p = X.peerOf(D, c, a[1]); return p ? ok(`${Object.values(p.nets)[0].ip}      ${a[1]}`) : ok('', 2); } if (n === 'ping') { const h = a.filter(x => x[0] !== '-' && !/^\d+$/.test(x))[0], p = X.peerOf(D, c, h); if (!alp) return NOEX('ping'); return p ? ok(`PING ${h} (${Object.values(p.nets)[0].ip}): 56 data bytes\n64 bytes from ${Object.values(p.nets)[0].ip}: seq=0 ttl=64 time=0.092 ms\n\n--- ${h} ping statistics ---\n1 packets transmitted, 1 packets received, 0% packet loss`) : ok(`ping: bad address '${h}'`, 1); }
  if (n === 'curl' || n === 'wget') { if (!img.tools.includes(n) && !(n === 'wget' && alp)) return NOEX(n); const u = (a.find(x => /^(https?:\/\/|[\w.-]+(:\d+)?(\/|$))/.test(x) && x[0] !== '-') || '').match(/^(?:https?:\/\/)?([^/:]+)(?::(\d+))?(\/\S*)?$/); if (!u) return ok(`${n}: missing URL`, 1); const p = /^(localhost|127\.0\.0\.1)$/.test(u[1]) ? c : X.peerOf(D, c, u[1]); if (!p) return ok(n === 'wget' ? `wget: bad address '${u[1]}'` : `curl: (6) Could not resolve host: ${u[1]}`, n === 'wget' ? 1 : 6); const r = X.httpIn(L, host, D, p, null, +(u[2] || 80), u[3] || '/', {}); return r ? ok(r.body) : ok(n === 'wget' ? 'wget: can\'t connect to remote host: Connection refused' : `curl: (7) Failed to connect to ${u[1]} port ${u[2] || 80}: Couldn't connect to server`, 7); }
  if (n === 'healthcheck.sh') return img.app === 'mariadb' ? ok('') : NOEX(n);
  if (n === 'mariadb' || n === 'mariadb-dump') { if (img.app !== 'mariadb') return NOEX(n); const db = X.dbOf(D, c), v = (s, l) => { const i = a.findIndex(x => x === '-' + s || x === '--' + l || x.startsWith('--' + l + '=') || (x.startsWith('-' + s) && x.length > 2 && x[1] !== '-')); return i < 0 ? null : a[i] === '-' + s || a[i] === '--' + l ? a[i + 1] : a[i].replace(new RegExp(`^(-${s}|--${l}=)`), ''); }, u = v('u', 'user') || 'root', p = a.find(x => /^-p./.test(x)), pw = p ? p.slice(2) : (a.find(x => x.startsWith('--password=')) || '').slice(11), q = v('e', 'execute') || '';
    if (!db || pw !== (u === 'root' ? db.root : u === db.user ? db.pass : '\0')) return ok(`ERROR 1045 (28000): Access denied for user '${u}'@'localhost' (using password: ${pw ? 'YES' : 'NO'})`, 1); if (n === 'mariadb-dump') return ok(`-- MariaDB dump 10.19-11.8.6-MariaDB\n-- Database: ${db.name}\nCREATE TABLE \`inscriptions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`prenom\` varchar(60), \`stage\` varchar(30), PRIMARY KEY (\`id\`));\n${db.rows.length ? 'INSERT INTO `inscriptions` VALUES ' + db.rows.map((r, i) => `(${i + 1},'${r.p}','${r.s}')`).join(',') + ';' : ''}\n-- Dump completed`); if (!q) return ok('(aide) ajoute une requête : -e "SELECT * FROM inscriptions"');
    const box = (h, rows) => { const w = h.map((x, i) => Math.max(x.length, ...rows.map(r => String(r[i]).length))), ln = '+' + w.map(x => '-'.repeat(x + 2)).join('+') + '+', f = r => '|' + r.map((x, i) => ' ' + String(x).padEnd(w[i]) + ' ').join('|') + '|'; return [ln, f(h), ln].concat(rows.map(f), ln).join('\n'); }; X.ev(L, 'sql', { host, q }); if (/^\s*show\s+tables/i.test(q)) return ok(box([`Tables_in_${db.name}`], [['inscriptions']])); if (/^\s*show\s+databases/i.test(q)) return ok(box(['Database'], [['information_schema'], [db.name]])); if (/count\(\*\)/i.test(q)) return ok(box(['COUNT(*)'], [[db.rows.length]])); if (/^\s*select\b.*\binscriptions\b/i.test(q)) return ok(db.rows.length ? box(['id', 'prenom', 'stage'], db.rows.map((r, i) => [i + 1, r.p, r.s])) : ''); return ok('(aide) ici : SHOW TABLES, SELECT * FROM inscriptions, SELECT COUNT(*) FROM inscriptions.', 1); }
  if (n === 'nano' || n === 'vi' || n === 'vim') return NOEX(n); if (n === 'apt' || n === 'apt-get' || n === 'apk') return ok('(aide) ce que tu installes ici disparaîtra avec le conteneur. Un logiciel se met dans l\'image, avec RUN dans le Dockerfile.', 1); return NOEX(argv[0]);
};
DOCKER.exec = (S, D, a) => {
  const o = opts(a, ['-e', '--env', '-u', '--user', '-w', '--workdir'], true), c = findCtr(D, o._[0]); if (o._.length < 2) return E(usage(D, 'exec', '[OPTIONS] CONTAINER COMMAND [ARG...]')); if (!c) return E(noCtr(D, o._[0])); if (c.state !== 'running') return E(`Error response from daemon: container ${c.id} is not running`);
  const cm = o._.slice(1), img = D.images.find(i => i.id === c.imageId), sh = /^(\/bin\/)?(sh|bash)$/.test(cm[0]) && cm.length === 1; ev(S, 'exec', { name: c.name, cmd: cm.join(' ') });
  if (sh) { if (!img.sh || (/bash/.test(cm[0]) && /alpine/.test(img.os))) return E(X.inCtr(S.L, S.host, c, cm).out || 'exec failed', 'cette image très légère n\'a que sh : docker exec -it … sh.', 127); if (!(o.i && o.t)) return R('', 0, { aide: 'pour garder le clavier dans le conteneur, il faut -it : docker exec -it …' }); S.st.push({ kind: 'ctr', host: S.host, boots: S.top.boots, id: c.id, cwd: o.w || img.config.WorkingDir || '/', home: '/root', user: 'root', env: {}, groups: [], sh: /bash/.test(cm[0]) ? 'bash' : 'sh' }); return R('', 0, { aide: 'tu es dans le conteneur. exit te ramène à la machine.' }); }
  const r = X.inCtr(S.L, S.host, c, cm, o.w); return r.code ? E(r.out, '', r.code) : R(r.out);
};
DOCKER.login = (S, D, a, stdin) => {
  const o = opts(a, ['-u', '--username', '-p', '--password']), reg = o._[0] || 'docker.io', user = o.u || o.username; let pw = o.p || o.password; if (o['password-stdin']) pw = String(stdin || '').trim();
  const go = (u, p) => { if (reg !== X.REG || u !== 'alternant' || p !== X.PW) { ev(S, 'login-fail', { reg }); return E(`Error response from daemon: Get "https://${reg === 'docker.io' ? 'registry-1.docker.io' : reg}/v2/": unauthorized: ${reg === X.REG ? 'authentication required' : 'incorrect username or password'}`, reg === X.REG ? 'compte alternant, et le mot de passe donné dans la mission.' : `le registre d'Aurora s'appelle ${X.REG}.`); } D.auth[reg] = { user: u }; X.put(S.L.hosts[S.host], `/home/${S.top.user}/.docker/config.json`, `{\n\t"auths": {\n\t\t"${reg}": {\n\t\t\t"auth": "${X.util.b64e(u + ':(masqué)')}"\n\t\t}\n\t}\n}\n`, 0o600); ev(S, 'login', { reg }); return R(`${o.p || o.password ? 'WARNING! Using --password via the CLI is insecure. Use --password-stdin.\n' : ''}\nWARNING! Your credentials are stored unencrypted in '/home/${S.top.user}/.docker/config.json'.\nConfigure a credential helper to remove this warning. See\nhttps://docs.docker.com/go/credential-store/\n\nLogin Succeeded`); };
  if (user && pw != null) return go(user, pw); const askPw = u => ({ ask: 'Password: ', secret: true, next: p => go(u, p) }); return user ? askPw(user) : { ask: 'Username: ', next: u => askPw(u.trim()) };
};
DOCKER.top = (S, D, a) => { const c = findCtr(D, a[0]); return !c ? E(noCtr(D, a[0])) : R(`UID    PID     PPID    C    STIME   TTY   TIME       CMD\nroot   21044   21020   0    09:12   ?     00:00:00   ${(D.images.find(i => i.id === c.imageId).config.Cmd || []).join(' ')}`); };
DOCKER.port = (S, D, a) => { const c = findCtr(D, a[0]); return !c ? E(noCtr(D, a[0])) : R(c.ports.map(p => `${p.cont}/${p.proto} -> ${p.ip}:${p.host}`).join('\n')); };
DOCKER.cp = (S, D, a) => { const o = opts(a), [s, d] = o._; if (!d) return E('docker: \'docker cp\' requires 2 arguments'); const out = /:/.test(s), [n, p] = (out ? s : d).split(':'), c = findCtr(D, n); if (!c) return E(noCtr(D, n)); if (out) { const t = X.ctrRead(S.L, S.host, c, p); if (t == null) return E(`Error response from daemon: Could not find the file ${p} in container ${n}`); let q = FS.norm(d, S.cwd); const e = FS.get(S.L, S.host, q); if (e && e.dir) q += '/' + FS.base(p); const w = X2.wr(S, q, t); return w ? E(X2.WERR[w]) : R(`Successfully copied ${dSize(t.length / 1e6)} to ${q}`); } const t = FS.read(S.L, S.host, FS.norm(s, S.cwd)); if (t == null) return E(`lstat ${s}: no such file or directory`); X.ctrWrite(S.L, S.host, c, /\/$/.test(p) ? p + FS.base(s) : p, t); ev(S, 'ctr-write', { name: c.name, p }); return R(`Successfully copied ${dSize(t.length / 1e6)} to ${n}:${p}`); };
X2.docker = (S, D, a, stdin, piped) => { const m = a[0] === 'compose' && !S.L.hosts[S.host].pk.compose; return m ? E('docker: unknown command: docker compose\n\nRun \'docker --help\' for more information', 'il manque l\'extension Compose : sudo apt install docker-compose-v2.') : dockerCmd(S, D, a, stdin, piped); };
const names = D => D.containers.map(c => c.name), refs = D => D.images.flatMap(i => i.tags);
X2.dockWords = (S, w) => { const D = S.L.docker[S.host]; if (!D) return []; if (!w.length) return Object.keys(DOCKER).filter(x => !/prune/.test(x)).sort(); if (w[0] === 'compose') return w.length === 1 ? ['up', 'down', 'ps', 'logs', 'config', 'exec', 'pull', 'restart', 'start', 'stop', 'images', 'version'] : ['web', 'base']; if (['volume', 'network'].includes(w[0]) && w.length === 1) return ['ls', 'create', 'rm', 'inspect', 'prune']; if (w[0] === 'volume') return D.volumes.map(v => v.name); if (w[0] === 'network') return D.networks.map(v => v.name); return /^(run|pull|push|rmi|tag|history)$/.test(w[0]) ? refs(D).concat(w[0] === 'run' ? ['nginx:1.30-alpine', 'mariadb:11.8', 'hello-world'] : []) : names(D).concat(w[0] === 'inspect' ? refs(D) : []); };
})(typeof window !== 'undefined' ? window : globalThis);
