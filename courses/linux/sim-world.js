/* Uptime · Linux pour l'admin — simulateur, partie « sim-world.js » : le monde d'Aurora (bastion, web01, mon01), création d'un lab, API des objectifs, sessions interactives, état pour la coquille.
   Chargée après les parties précédentes (ordre de catalog.js) ; fonctions partagées via X._ (voir sim.js). */
(function (G) {
'use strict';
const X = G.LXSIM;
const {BASEPKG, BUILTIN, BreakSig, CMD, ExitSig, HELP, MON, PATHDIRS, PK, ShErr, calNext, can, cronJobs, cronMatch, dfRow, expandWord,
  fakeB64, fmt, fwVerdict, gids, gname, gr, hex, httpReq, installBins, isEnabled, jlog, kids, loc, lpad, lrParse, mkHome, mkProc, mountOf,
  mountUsed, nginxTest, node, norm, p2, pad, parse, pw, real, resolve, runNode, sshdEff, startUnit, stopUnit, traverse, uname, unitChanged,
  unitFiles, unitName, unitText, which } = X._;

// ===================================================================== le monde d'Aurora : bastion, web01, mon01
const UNIT = {
  'ssh.service': `[Unit]\nDescription=OpenBSD Secure Shell server\nDocumentation=man:sshd(8) man:sshd_config(5)\nAfter=network.target auditd.service\nConditionPathExists=!/etc/ssh/sshd_not_to_be_run\n\n[Service]\nEnvironmentFile=-/etc/default/ssh\nExecStartPre=/usr/sbin/sshd -t\nExecStart=/usr/sbin/sshd -D $SSHD_OPTS\nExecReload=/usr/sbin/sshd -t\nExecReload=/bin/kill -HUP $MAINPID\nKillMode=process\nRestart=on-failure\nRestartPreventExitStatus=255\nType=notify\nRuntimeDirectory=sshd\nRuntimeDirectoryMode=0755\n\n[Install]\nWantedBy=multi-user.target\nAlias=sshd.service\n`,
  'cron.service': `[Unit]\nDescription=Regular background program processing daemon\nDocumentation=man:cron(8)\nAfter=remote-fs.target nss-user-lookup.target\n\n[Service]\nEnvironmentFile=-/etc/default/cron\nExecStart=/usr/sbin/cron -f -P $EXTRA_OPTS\nIgnoreSIGPIPE=false\nKillMode=process\nRestart=on-failure\nSyslogFacility=cron\n\n[Install]\nWantedBy=multi-user.target\n`,
  'nginx.service': `# Stop dance for nginx\n# =======================\n#\n# ExecStop sends SIGQUIT (graceful stop) to the nginx process.\n# If, after 5s (--retry QUIT/5) nginx is still running, systemd takes control\n# and sends SIGTERM (fast shutdown) to the main process.\n# After another 5s (TimeoutStopSec=5), and if nginx is alive, systemd sends\n# SIGKILL to all the remaining processes in the process group (KillMode=mixed).\n\n[Unit]\nDescription=A high performance web server and a reverse proxy server\nDocumentation=man:nginx(8)\nAfter=network-online.target remote-fs.target nss-lookup.target\nWants=network-online.target\nConditionFileIsExecutable=/usr/sbin/nginx\n\n[Service]\nType=forking\nPIDFile=/run/nginx.pid\nExecStartPre=/usr/sbin/nginx -t -q -g 'daemon on; master_process on;'\nExecStart=/usr/sbin/nginx -g 'daemon on; master_process on;'\nExecReload=/usr/sbin/nginx -g 'daemon on; master_process on;' -s reload\nExecStop=-/sbin/start-stop-daemon --quiet --stop --retry QUIT/5 --pidfile /run/nginx.pid\nTimeoutStopSec=5\nKillMode=mixed\n\n[Install]\nWantedBy=multi-user.target\n`,
  'nftables.service': `[Unit]\nDescription=nftables\nDocumentation=man:nft(8) http://wiki.nftables.org\nWants=network-pre.target\nBefore=network-pre.target shutdown.target\nConflicts=shutdown.target\nDefaultDependencies=no\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nStandardInput=null\nProtectSystem=full\nProtectHome=true\nExecStart=/usr/sbin/nft -f /etc/nftables.conf\nExecReload=/usr/sbin/nft -f /etc/nftables.conf\nExecStop=/usr/sbin/nft flush ruleset\n\n[Install]\nWantedBy=sysinit.target\n`,
  'logrotate.service': `[Unit]\nDescription=Rotate log files\nDocumentation=man:logrotate(8) man:logrotate.conf(5)\nRequiresMountsFor=/var/log\nConditionACPower=true\n\n[Service]\nType=oneshot\nExecStart=/usr/sbin/logrotate /etc/logrotate.conf\nNice=19\nIOSchedulingClass=best-effort\nIOSchedulingPriority=7\n`,
  'logrotate.timer': `[Unit]\nDescription=Daily rotation of log files\nDocumentation=man:logrotate(8) man:logrotate.conf(5)\n\n[Timer]\nOnCalendar=daily\nAccuracySec=1h\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n`,
  'systemd-journald.service': `[Unit]\nDescription=Journal Service\nDocumentation=man:systemd-journald.service(8) man:journald.conf(5)\n\n[Service]\nType=notify\nExecStart=/usr/lib/systemd/systemd-journald\nRestart=always\n`,
  'systemd-logind.service': `[Unit]\nDescription=User Login Management\nDocumentation=man:sd-login(3) man:systemd-logind.service(8) man:logind.conf(5)\n\n[Service]\nExecStart=/usr/lib/systemd/systemd-logind\nRestart=always\n`,
  'systemd-timesyncd.service': `[Unit]\nDescription=Network Time Synchronization\nDocumentation=man:systemd-timesyncd.service(8)\n\n[Service]\nType=notify\nExecStart=/usr/lib/systemd/systemd-timesyncd\nUser=systemd-timesync\n\n[Install]\nWantedBy=sysinit.target\n`,
  'networking.service': `[Unit]\nDescription=Raise network interfaces\nDocumentation=man:interfaces(5)\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/sbin/ifup -a --read-environment\n\n[Install]\nWantedBy=multi-user.target\n`,
  'snmpd.service': `[Unit]\nDescription=Simple Network Management Protocol (SNMP) Daemon.\nAfter=network.target\n\n[Service]\nType=simple\nExecStart=/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f -p /run/snmpd.pid\nExecReload=/bin/kill -HUP $MAINPID\n\n[Install]\nWantedBy=multi-user.target\n`,
  'ufw.service': `[Unit]\nDescription=Uncomplicated firewall\nDocumentation=man:ufw(8)\nDefaultDependencies=no\nBefore=network-pre.target\n\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/lib/ufw/ufw-init start quiet\nExecStop=/usr/lib/ufw/ufw-init stop\n\n[Install]\nWantedBy=multi-user.target\n`,
  'centengine.service': `[Unit]\nDescription=Centreon Engine\nAfter=network.target\n\n[Service]\nExecStart=/usr/sbin/centengine /etc/centreon-engine/centengine.cfg\nUser=centreon-engine\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`,
  'gorgoned.service': `[Unit]\nDescription=Centreon Gorgone\nAfter=network.target\n\n[Service]\nExecStart=/usr/bin/perl /usr/bin/gorgoned --config=/etc/centreon-gorgone/config.yaml\nUser=centreon-gorgone\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`,
};
const AURORA_UNIT = `[Unit]\nDescription=Aurora API (gunicorn)\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nType=simple\nUser=aurora-api\nGroup=aurora-api\nWorkingDirectory=/opt/aurora-api\nEnvironmentFile=/etc/aurora-api/env\nExecStart=/opt/aurora-api/venv/bin/gunicorn --workers 3 --bind 127.0.0.1:8080 aurora.wsgi:app\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n`;
const SSHD_CONFIG = `\n# This is the sshd server system-wide configuration file.  See\n# sshd_config(5) for more information.\n\n# This sshd was compiled with PATH=/usr/local/bin:/usr/bin:/bin:/usr/games\n\n# The strategy used for options in the default sshd_config shipped with\n# OpenSSH is to specify options with their default value where\n# possible, but leave them commented.  Uncommented options override the\n# default value.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#AddressFamily any\n#ListenAddress 0.0.0.0\n#ListenAddress ::\n\n#HostKey /etc/ssh/ssh_host_rsa_key\n#HostKey /etc/ssh/ssh_host_ecdsa_key\n#HostKey /etc/ssh/ssh_host_ed25519_key\n\n# Logging\n#SyslogFacility AUTH\n#LogLevel INFO\n\n# Authentication:\n\n#LoginGraceTime 2m\nPermitRootLogin yes\n#StrictModes yes\n#MaxAuthTries 6\n#MaxSessions 10\n\n#PubkeyAuthentication yes\n\n# Expect .ssh/authorized_keys2 to be disregarded by default in future.\n#AuthorizedKeysFile\t.ssh/authorized_keys .ssh/authorized_keys2\n\n#AuthorizedPrincipalsFile none\n\n# To disable tunneled clear text passwords, change to "no" here!\n#PasswordAuthentication yes\n#PermitEmptyPasswords no\n\n# Change to "yes" to enable keyboard-interactive authentication.  Depending on\n# the PAM configuration, this may bypass the setting of\n# "PasswordAuthentication", "PermitEmptyPasswords", and\n# "PermitRootLogin" without-password.\nKbdInteractiveAuthentication no\n\nUsePAM yes\n\n#AllowAgentForwarding yes\n#AllowTcpForwarding yes\n#GatewayPorts no\nX11Forwarding yes\n#PrintMotd yes\nPrintMotd no\n#TCPKeepAlive yes\n#ClientAliveInterval 0\n#ClientAliveCountMax 3\n\n# no default banner path\n#Banner none\n\n# Allow client to pass locale and color environment variables\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\n\n# override default of no subsystems\nSubsystem\tsftp\t/usr/lib/openssh/sftp-server\n`;
const NGINX_CONF = `user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\ninclude /etc/nginx/modules-enabled/*.conf;\n\nevents {\n\tworker_connections 768;\n\t# multi_accept on;\n}\n\nhttp {\n\n\t##\n\t# Basic Settings\n\t##\n\n\tsendfile on;\n\ttcp_nopush on;\n\ttypes_hash_max_size 2048;\n\t# server_tokens off;\n\n\tinclude /etc/nginx/mime.types;\n\tdefault_type application/octet-stream;\n\n\t##\n\t# SSL Settings\n\t##\n\n\tssl_protocols TLSv1.2 TLSv1.3; # Dropping SSLv3, ref: POODLE\n\tssl_prefer_server_ciphers off;\n\n\t##\n\t# Logging Settings\n\t##\n\n\taccess_log /var/log/nginx/access.log;\n\n\t##\n\t# Gzip Settings\n\t##\n\n\tgzip on;\n\n\t##\n\t# Virtual Host Configs\n\t##\n\n\tinclude /etc/nginx/conf.d/*.conf;\n\tinclude /etc/nginx/sites-enabled/*;\n}\n`;
const INTRANET_SITE = `# Intranet Aurora : site statique + API (gunicorn sur 127.0.0.1:8080)\nserver {\n\tlisten 80;\n\tserver_name intranet.aurora-sport.fr web01.aurora-sport.fr;\n\treturn 301 https://$host$request_uri;\n}\n\nserver {\n\tlisten 443 ssl;\n\tserver_name intranet.aurora-sport.fr web01.aurora-sport.fr;\n\n\tssl_certificate     /etc/ssl/certs/intranet.aurora-sport.fr.pem;\n\tssl_certificate_key /etc/ssl/private/intranet.aurora-sport.fr.key;\n\n\troot /srv/intranet;\n\tindex index.html;\n\n\taccess_log /var/log/nginx/intranet.access.log;\n\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n\n\tlocation /api/ {\n\t\tproxy_pass http://127.0.0.1:8080;\n\t\tproxy_set_header Host $host;\n\t\tproxy_set_header X-Real-IP $remote_addr;\n\t}\n}\n`;
const NFT_DEFAULT = `#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter;\n\t}\n\tchain forward {\n\t\ttype filter hook forward priority filter;\n\t}\n\tchain output {\n\t\ttype filter hook output priority filter;\n\t}\n}\n`;
const LOGROTATE_CONF = `# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# use date as a suffix of the rotated file\n#dateext\n\n# uncomment this if you want your log files compressed\n#compress\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n\n# system-specific logs may also be configured here.\n`;
X.TEXT = { SSHD_CONFIG, NGINX_CONF, INTRANET_SITE, NFT_DEFAULT, AURORA_UNIT, LOGROTATE_CONF };
const HOSTS = {
  bastion: { os: 'debian', ip: '10.20.0.10', gw: '10.20.0.1', mac: '00:15:5d:0a:00:0a', mem: 1967.4, role: 'Bastion d\'administration' },
  web01: { os: 'debian', ip: '10.20.10.21', gw: '10.20.10.1', mac: '00:15:5d:0a:14:15', mem: 3916.2, role: 'Intranet (nginx + API)' },
  mon01: { os: 'ubuntu', ip: '10.20.10.30', gw: '10.20.10.1', mac: '00:15:5d:0a:14:1e', mem: 7941.8, role: 'Supervision (Centreon)' },
};
X.HOSTS = HOSTS;
const GB = 1073741824, MB = 1048576;
function makeHost(L, name) {
  const def = HOSTS[name]; const t0 = L.boot; const old = t0 - 120 * 864e5;
  const H = { name, os: def.os, ip: def.ip, gw: def.gw, mac: def.mac, mem: def.mem, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, held: [], boot: t0, machineId: hex(name + 'mid', 32), kernel: def.os === 'ubuntu' ? '7.0.0-31-generic' : '6.12.117+deb13-amd64', upgradable: {}, nft: null, ufw: null };
  const D = (p, m = 0o755, u = 0, g = 0, t = old) => { H.fs[p] = { t: 'd', m, u, g, mt: t }; };
  const F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: o.mt || old }, o); };
  const Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/etc', '/home', '/usr', '/usr/bin', '/usr/sbin', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var', '/var/lib', '/var/cache', '/var/cache/apt', '/var/cache/apt/archives', '/var/log', '/var/backups', '/var/spool', '/var/spool/cron', '/var/mail', '/var/tmp', '/opt', '/srv', '/run', '/dev', '/boot', '/boot/efi', '/mnt', '/media', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/journald.conf.d', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/logrotate.d', '/etc/cron.d', '/etc/cron.daily', '/etc/cron.hourly', '/etc/cron.weekly', '/etc/cron.monthly', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d', '/etc/default', '/etc/init.d', '/etc/ssl', '/etc/ssl/certs', '/etc/profile.d', '/var/lib/logrotate', '/var/lib/apt', '/var/lib/dpkg', '/var/log/apt', '/etc/network'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); D('/etc/ssl/private', 0o710, 0, 0);
  D('/var/spool/cron/crontabs', 0o1730, 0, 0); D('/var/log/journal', 0o2755, 0, 4); D('/var/log/journal/' + H.machineId, 0o2755, 0, 4);
  Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib');
  F('/dev/null', ''); H.fs['/dev/null'].m = 0o666; H.fs['/dev/null'].dev = '1, 3';
  const deb = def.os === 'debian';
  F('/etc/os-release', deb ? `PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nDEBIAN_VERSION_FULL=13.8\nID=debian\nHOME_URL="https://www.debian.org/"\nSUPPORT_URL="https://www.debian.org/support"\nBUG_REPORT_URL="https://bugs.debian.org/"\n` : `PRETTY_NAME="Ubuntu 26.04.1 LTS"\nNAME="Ubuntu"\nVERSION_ID="26.04"\nVERSION="26.04.1 LTS (Resolute Raccoon)"\nVERSION_CODENAME=resolute\nID=ubuntu\nID_LIKE=debian\nHOME_URL="https://www.ubuntu.com/"\nSUPPORT_URL="https://help.ubuntu.com/"\nBUG_REPORT_URL="https://bugs.launchpad.net/ubuntu/"\nPRIVACY_POLICY_URL="https://www.ubuntu.com/legal/terms-and-policies/privacy-policy"\nUBUNTU_CODENAME=resolute\nLOGO=ubuntu-logo\n`);
  if (deb) F('/etc/debian_version', '13.8\n'); else F('/etc/debian_version', 'forky/sid\n');
  F('/etc/hostname', name + '\n'); F('/etc/timezone', 'Europe/Paris\n'); Ln('/etc/localtime', '/usr/share/zoneinfo/Europe/Paris');
  F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}.aurora-sport.fr\t${name}\n\n# The following lines are desirable for IPv6 capable hosts\n::1     localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n`);
  F('/etc/resolv.conf', `# Généré par l'équipe infra : DNS de l'AD (dc01)\ndomain aurora-sport.fr\nsearch aurora-sport.fr\nnameserver 10.20.0.53\n`);
  F('/etc/network/interfaces', `# This file describes the network interfaces available on your system\n# and how to activate them. For more information, see interfaces(5).\n\nsource /etc/network/interfaces.d/*\n\n# The loopback network interface\nauto lo\niface lo inet loopback\n\n# The primary network interface (Hyper-V : carte synthétique)\nallow-hotplug eth0\niface eth0 inet static\n\taddress ${def.ip}/24\n\tgateway ${def.gw}\n`);
  F('/etc/fstab', `# /etc/fstab: static file system information.\n# <file system> <mount point>   <type>  <options>       <dump>  <pass>\nUUID=${hex(name + 'r', 8)}-${hex(name + 'r2', 4)}-4c1e-9a7b-${hex(name + 'r3', 12)} /               ext4    errors=remount-ro 0       1\nUUID=${hex(name + 'e', 4).toUpperCase()}-${hex(name + 'e2', 4).toUpperCase()}  /boot/efi       vfat    umask=0077      0       1\n${name === 'web01' ? `UUID=${hex(name + 's', 8)}-${hex(name + 's2', 4)}-41d0-8c2f-${hex(name + 's3', 12)} /srv            ext4    defaults        0       2\n` : ''}`);
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['bin', 2, 2, 'bin', '/bin', '/usr/sbin/nologin'], ['sys', 3, 3, 'sys', '/dev', '/usr/sbin/nologin'], ['sync', 4, 65534, 'sync', '/bin', '/bin/sync'], ['man', 6, 12, 'man', '/var/cache/man', '/usr/sbin/nologin'], ['mail', 8, 8, 'mail', '/var/mail', '/usr/sbin/nologin'], ['www-data', 33, 33, 'www-data', '/var/www', '/usr/sbin/nologin'], ['backup', 34, 34, 'backup', '/var/backups', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['_apt', 42, 65534, '', '/nonexistent', '/usr/sbin/nologin'], ['systemd-network', 998, 998, 'systemd Network Management', '/', '/usr/sbin/nologin'], ['systemd-timesync', 996, 996, 'systemd Time Synchronization', '/', '/usr/sbin/nologin'], ['messagebus', 100, 101, '', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'], ['quentin', 1000, 1000, 'Quentin,,,', '/home/quentin', '/bin/bash']];
  const groups = [['root', 0, ''], ['daemon', 1, ''], ['bin', 2, ''], ['sys', 3, ''], ['adm', 4, 'quentin'], ['tty', 5, ''], ['disk', 6, ''], ['mail', 8, ''], ['man', 12, ''], ['sudo', 27, 'quentin'], ['www-data', 33, ''], ['backup', 34, ''], ['shadow', 42, ''], ['utmp', 43, ''], ['staff', 50, ''], ['users', 100, 'quentin'], ['messagebus', 101, ''], ['crontab', 102, ''], ['nogroup', 65534, ''], ['systemd-journal', 999, ''], ['systemd-network', 998, ''], ['systemd-timesync', 996, ''], ['quentin', 1000, '']];
  if (name === 'web01') { users.push(['aurora-api', 997, 997, 'Aurora API', '/opt/aurora-api', '/usr/sbin/nologin'], ['ext-agence', 1001, 1001, 'Agence Pixel (prestataire),,,', '/home/ext-agence', '/bin/bash']); groups.push(['aurora-api', 997, ''], ['ext-agence', 1001, '']); }
  if (name === 'mon01') { users.push(['Debian-snmp', 110, 115, '', '/var/lib/snmp', '/bin/false'], ['centreon-engine', 995, 995, 'Centreon Engine', '/var/lib/centreon-engine', '/bin/bash'], ['centreon-gorgone', 994, 994, 'Centreon Gorgone', '/var/lib/centreon-gorgone', '/bin/bash']); groups.push(['Debian-snmp', 115, ''], ['centreon-engine', 995, ''], ['centreon-gorgone', 994, '']); }
  F('/etc/passwd', users.map(u => u.join(':').replace(/^([^:]+):(\d+):/, '$1:x:$2:')).join('\n') + '\n');
  F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n');
  F('/etc/shadow', users.map(u => `${u[0]}:${u[0] === 'quentin' || u[0] === 'ext-agence' ? '$y$j9T$' + fakeB64(u[0] + name, 22) + '$' + fakeB64(u[0] + name + 'h', 43) : u[0] === 'root' ? '*' : '*'}:20380:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/gshadow', groups.map(g => `${g[0]}:*::${g[2]}`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', `#\n# This file MUST be edited with the 'visudo' command as root.\n#\n# Please consider adding local content in /etc/sudoers.d/ instead of\n# directly modifying this file.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\nDefaults\tuse_pty\n\n# User privilege specification\nroot\tALL=(ALL:ALL) ALL\n\n# Allow members of group sudo to execute any command\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n`, 0o440);
  F('/etc/sudoers.d/README', '#\n# Files in /etc/sudoers.d are parsed in sorted lexical order.\n', 0o440);
  F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\n\n# If not running interactively, don\'t do anything\ncase $- in\n    *i*) ;;\n      *) return;;\nesac\n\nHISTCONTROL=ignoreboth\nHISTSIZE=1000\nalias ls=\'ls --color=auto\'\n'); F('/etc/skel/.profile', '# ~/.profile: executed by the command interpreter for login shells.\nif [ -n "$BASH_VERSION" ]; then\n    if [ -f "$HOME/.bashrc" ]; then\n\t. "$HOME/.bashrc"\n    fi\nfi\n'); F('/etc/skel/.bash_logout', '# ~/.bash_logout: executed by bash(1) when login shell exits.\n');
  mkHome(H, '/home/quentin', 1000, 1000, old); H.fs['/home/quentin'].m = 0o700;
  F('/root/.bashrc', H.fs['/etc/skel/.bashrc'].c, 0o644); F('/root/.profile', H.fs['/etc/skel/.profile'].c);
  F('/etc/login.defs', '#\n# /etc/login.defs - Configuration control definitions for the login package.\n#\nMAIL_DIR        /var/mail\nUMASK\t\t022\nHOME_MODE\t0700\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\nPASS_WARN_AGE\t7\nUID_MIN\t\t\t 1000\nUID_MAX\t\t\t60000\nGID_MIN\t\t\t 1000\nGID_MAX\t\t\t60000\nUSERGROUPS_ENAB yes\nENCRYPT_METHOD YESCRYPT\n');
  F('/etc/default/useradd', '# Default values for useradd(8)\n#\n# The SHELL variable specifies the default login shell on your\n# system.\n# Similar to DSHELL in adduser. However, we use "sh" here because\n# useradd is a low level utility and should be as general\n# as possible\nSHELL=/bin/sh\n#\n# The default group for users\n# 100=users on Debian systems\n# Same as USERS_GID in adduser\n# This argument is used when the -n flag is specified.\n# The default behavior (when -n and -g are not specified) is to create a\n# primary user group with the same name as the user being added to the\n# system.\n# GROUP=100\n#\n# The default home directory. Same as DHOME for adduser\n# HOME=/home\n#\n# The number of days after a password expires until the account\n# is permanently disabled\n# INACTIVE=-1\n#\n# The default expire date\n# EXPIRE=\n#\n# The SKEL variable specifies the directory containing "skeletal" user\n# files; in other words, files such as a sample .profile that will be\n# copied to the new user\'s home directory when it is created.\n# SKEL=/etc/skel\n#\n# Defines whether the mail spool should be created while\n# creating the account\n# CREATE_MAIL_SPOOL=no\n');
  F('/etc/crontab', `# /etc/crontab: system-wide crontab\n# Unlike any other crontab you don't have to run the \`crontab'\n# command to install the new version when you edit this file\n# and files in /etc/cron.d. These files also have username fields,\n# that none of the other crontabs do.\n\nSHELL=/bin/sh\n# You can also override PATH, but by default, newer versions inherit it from the environment\n#PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n\n# Example of job definition:\n# .---------------- minute (0 - 59)\n# |  .------------- hour (0 - 23)\n# |  |  .---------- day of month (1 - 31)\n# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...\n# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat\n# |  |  |  |  |\n# *  *  *  *  * user-name command to be executed\n17 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly\n25 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }\n47 6\t* * 7\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.weekly; }\n52 6\t1 * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.monthly; }\n#\n`);
  F('/etc/cron.d/e2scrub_all', '30 3 * * 0 root test -e /run/systemd/system || SERVICE_MODE=1 /usr/lib/x86_64-linux-gnu/e2fsprogs/e2scrub_all_cron\n10 3 * * * root test -e /run/systemd/system || SERVICE_MODE=1 /sbin/e2scrub_all -A -r\n');
  F('/etc/cron.daily/dpkg', '#!/bin/sh\n# Skip if systemd is running.\nif [ -d /run/systemd/system ]; then\n    exit 0\nfi\n/usr/libexec/dpkg/dpkg-db-backup\n', 0o755, 0, 0, { script: true });
  F('/etc/apt/sources.list.d/' + (deb ? 'debian.sources' : 'ubuntu.sources'), deb ? 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n\nTypes: deb\nURIs: http://security.debian.org/debian-security\nSuites: trixie-security\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n' : 'Types: deb\nURIs: http://archive.ubuntu.com/ubuntu/\nSuites: resolute resolute-updates resolute-backports\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n\nTypes: deb\nURIs: http://security.ubuntu.com/ubuntu/\nSuites: resolute-security\nComponents: main restricted universe multiverse\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n');
  F('/etc/systemd/journald.conf', '#  This file is part of systemd.\n#\n# Entries in this file show the compile time defaults. Local configuration\n# should be created by either modifying this file (or a copy of it placed in\n# /etc/ if the original file is shipped in /usr/), or by creating "drop-ins" in\n# the /etc/systemd/journald.conf.d/ directory.\n\n[Journal]\n#Storage=auto\n#Compress=yes\n#SystemMaxUse=\n#SystemKeepFree=\n#MaxRetentionSec=0\n');
  F('/etc/logrotate.conf', LOGROTATE_CONF);
  F('/etc/logrotate.d/apt', '/var/log/apt/term.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n\n/var/log/apt/history.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n');
  F('/etc/logrotate.d/dpkg', '/var/log/dpkg.log {\n\tmonthly\n\trotate 12\n\tcompress\n\tdelaycompress\n\tmissingok\n\tnotifempty\n\tcreate 644 root root\n}\n');
  F('/var/log/apt/history.log', `\nStart-Date: 2026-10-02  14:12:31\nCommandline: apt install nginx\nInstall: nginx:amd64 (1.26.3-3+deb13u1)\nEnd-Date: 2026-10-02  14:12:39\n`, 0o644); F('/var/log/apt/term.log', '', 0o640, 0, 4); F('/var/log/dpkg.log', `2026-11-22 06:41:02 status installed openssl:amd64 3.5.4-1~deb13u1\n`, 0o644);
  F('/var/log/journal/' + H.machineId + '/system.journal', '', 0o640, 0, 999, { sz: 24 * MB, bin: true }); F('/var/log/journal/' + H.machineId + '/user-1000.journal', '', 0o640, 0, 999, { sz: 8 * MB, bin: true });
  for (let k = 1; k <= 3; k++) F(`/var/log/journal/${H.machineId}/system@${hex(name + k, 32)}-${'0'.repeat(10)}${k}-${hex(k + 'x', 16)}.journal`, '', 0o640, 0, 999, { sz: (k === 3 ? 40 : 48) * MB, bin: true, mt: old + k * 20 * 864e5 });
  F('/etc/ssh/sshd_config', SSHD_CONFIG); F('/etc/ssh/ssh_config', '# This is the ssh client system-wide configuration file.\n\nInclude /etc/ssh/ssh_config.d/*.conf\n\nHost *\n    SendEnv LANG LC_* COLORTERM NO_COLOR\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n');
  ['rsa', 'ecdsa', 'ed25519'].forEach(k => { F(`/etc/ssh/ssh_host_${k}_key`, '-----BEGIN OPENSSH PRIVATE KEY-----\n' + fakeB64(name + k, 64) + '\n-----END OPENSSH PRIVATE KEY-----\n', 0o600); F(`/etc/ssh/ssh_host_${k}_key.pub`, `ssh-${k === 'rsa' ? 'rsa' : k === 'ecdsa' ? 'ecdsa-sha2-nistp256' : 'ed25519'} AAAA${fakeB64(name + k + 'p', 60)} root@${name}\n`); });
  F('/etc/nftables.conf', NFT_DEFAULT, 0o755);
  F('/etc/default/ssh', '# Default settings for openssh-server. This file is sourced by /bin/sh from\n# /etc/init.d/ssh.\n\n# Options to pass to sshd\nSSHD_OPTS=\n');
  F('/etc/init.d/cron', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:          cron\n### END INIT INFO\n', 0o755); F('/etc/init.d/ssh', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:\t\tsshd\n### END INIT INFO\n', 0o755);
  F('/etc/ssl/certs/aurora-root-ca.pem', '-----BEGIN CERTIFICATE-----\n' + fakeB64('aurora-ca', 64) + '\n-----END CERTIFICATE-----\n');
  for (const p of BASEPKG) installBins(H, p, old);
  delete H.pkgs['ufw'];
  const units = ['ssh.service', 'cron.service', 'nftables.service', 'logrotate.service', 'logrotate.timer', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'networking.service'];
  if (!deb) { units.push('ufw.service'); installBins(H, 'ufw', old); }
  for (const u of units) F('/usr/lib/systemd/system/' + u, UNIT[u]);
  const en = (u, tg = 'multi-user.target') => Ln(`/etc/systemd/system/${tg}.wants/${u}`, '/usr/lib/systemd/system/' + u);
  en('ssh.service'); en('cron.service'); en('networking.service'); en('logrotate.timer', 'timers.target'); en('systemd-timesyncd.service', 'sysinit.target'); Ln('/etc/systemd/system/sshd.service', '/usr/lib/systemd/system/ssh.service');
  if (!deb) en('ufw.service');
  // fichiers de journalisation classiques
  F('/var/log/wtmp.db', '', 0o644, 0, 43, { sz: 48 * 1024, bin: true }); F('/var/log/alternatives.log', 'update-alternatives 2026-10-02 14:12:35: run with --install /usr/bin/editor editor /usr/bin/vim.tiny 15\n');
  // montages (Hyper-V : disques SCSI synthétiques)
  H.mounts = [{ dev: '/dev/sda2', mp: '/', fs: 'ext4', size: name === 'web01' ? 39.5 * GB : name === 'mon01' ? 59 * GB : 19.5 * GB, target: name === 'web01' ? 0.31 : name === 'mon01' ? 0.42 : 0.18 },
    { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 1.9 * GB, fixed: 0 }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 392 * MB, fixed: 1.1 * MB },
    { dev: 'tmpfs', mp: '/dev/shm', fs: 'tmpfs', size: 1.9 * GB, fixed: 0 }, { dev: 'tmpfs', mp: '/run/lock', fs: 'tmpfs', size: 5 * MB, fixed: 0 }, { dev: 'tmpfs', mp: '/tmp', fs: 'tmpfs', size: 1.9 * GB, base: 8192 },
    { dev: '/dev/sda1', mp: '/boot/efi', fs: 'vfat', size: 511 * MB, fixed: 8.8 * MB }];
  if (name === 'web01') H.mounts.push({ dev: '/dev/sdb1', mp: '/srv', fs: 'ext4', size: 59 * GB, target: 0.06 });
  H.mounts.push({ dev: 'tmpfs', mp: '/run/user/1000', fs: 'tmpfs', size: 392 * MB, fixed: 12 * 1024 });
  const disk = name === 'web01' ? '40G' : name === 'mon01' ? '60G' : '20G';
  H.lsblk = `NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS\nsda      8:0    0   ${pad(disk, 4)} 0 disk \n├─sda1   8:1    0  512M  0 part /boot/efi\n└─sda2   8:2    0 ${lpad(disk.replace('G', '') - 0.5 + 'G', 5)}  0 part /\n${name === 'web01' ? 'sdb      8:16   0   60G  0 disk \n└─sdb1   8:17   0   60G  0 part /srv\n' : ''}sr0     11:0    1 1024M  0 rom  \n`;
  H.lsblkF = `NAME   FSTYPE FSVER LABEL UUID                                 FSAVAIL FSUSE% MOUNTPOINTS\nsda                                                                           \n├─sda1 vfat   FAT32       ${hex(name + 'e', 4).toUpperCase()}-${hex(name + 'e2', 4).toUpperCase()}                            502.2M     2% /boot/efi\n└─sda2 ext4   1.0         ${hex(name + 'r', 8)}-${hex(name + 'r2', 4)}-4c1e-9a7b-${hex(name + 'r3', 12)}     25G    33% /\n${name === 'web01' ? `sdb                                                                           \n└─sdb1 ext4   1.0         ${hex(name + 's', 8)}-${hex(name + 's2', 4)}-41d0-8c2f-${hex(name + 's3', 12)}   52.9G     6% /srv\n` : ''}`;
  H.mountAt = {}; for (const m of H.mounts) H.mountAt[m.mp] = true;
  // rôles
  if (name === 'web01') buildWeb01(H, F, D, Ln, en, old);
  if (name === 'mon01') buildMon01(H, F, D, Ln, en, old);
  if (name === 'bastion') { F('/home/quentin/.ssh/known_hosts', '', 0o600, 1000, 1000); D('/home/quentin/.ssh', 0o700, 1000, 1000); F('/home/quentin/.ssh/known_hosts', `web01 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64('10.20.10.21hostkey', 43)}\nmon01 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64('10.20.10.30hostkey', 43)}\n`, 0o600, 1000, 1000); F('/home/quentin/serveurs.txt', 'bastion  10.20.0.10   Debian 13   rebond d\'administration (VLAN admin)\nweb01    10.20.10.21  Debian 13   intranet : nginx + API gunicorn\nmon01    10.20.10.30  Ubuntu 26.04 supervision Centreon (poller)\ndb01     10.20.10.40  -           PostgreSQL (géré par le prestataire)\n', 0o644, 1000, 1000); H.upgradable = { 'openssh-client': '1:10.0p1-7+deb13u1', 'openssh-server': '1:10.0p1-7+deb13u1', 'openssl': '3.5.4-1~deb13u2' }; }
  return H;
}
function buildWeb01(H, F, D, Ln, en, old) {
  installBins(H, 'nginx', old); installBins(H, 'python3', old);
  ['/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/etc/nginx/conf.d', '/etc/nginx/modules-enabled', '/var/www', '/var/www/html', '/opt/aurora-api', '/opt/aurora-api/venv', '/opt/aurora-api/venv/bin', '/opt/aurora-api/aurora', '/etc/aurora-api', '/var/lib/nginx'].forEach(p => D(p));
  D('/var/log/nginx', 0o755, 33, 4); D('/var/log/aurora-api', 0o750, 997, 4); D('/var/backups/old', 0o755);
  F('/etc/nginx/nginx.conf', NGINX_CONF); F('/etc/nginx/mime.types', 'types {\n    text/html                                        html htm shtml;\n    text/css                                         css;\n    application/javascript                           js;\n    application/json                                 json;\n    image/png                                        png;\n    image/svg+xml                                    svg svgz;\n}\n');
  F('/etc/nginx/sites-available/default', '# Default server configuration\n#\nserver {\n\tlisten 80 default_server;\n\troot /var/www/html;\n\tindex index.html index.htm index.nginx-debian.html;\n\tserver_name _;\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n}\n');
  F('/etc/nginx/sites-available/intranet', INTRANET_SITE); Ln('/etc/nginx/sites-enabled/intranet', '/etc/nginx/sites-available/intranet');
  F('/var/www/html/index.nginx-debian.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n');
  F('/etc/ssl/certs/intranet.aurora-sport.fr.pem', '-----BEGIN CERTIFICATE-----\n' + fakeB64('intranet', 64) + '\n-----END CERTIFICATE-----\n'); F('/etc/ssl/private/intranet.aurora-sport.fr.key', '-----BEGIN PRIVATE KEY-----\n' + fakeB64('intranetk', 64) + '\n-----END PRIVATE KEY-----\n', 0o640);
  D('/srv/intranet', 0o755, 0, 0); F('/srv/intranet/index.html', '<!DOCTYPE html>\n<html lang="fr">\n<head><meta charset="utf-8"><title>Intranet Aurora</title></head>\n<body>\n<h1>Intranet Aurora</h1>\n<p>Planning des salles, annuaire, actus du club.</p>\n</body>\n</html>\n', 0o644); F('/srv/intranet/annuaire.html', '<h1>Annuaire</h1>\n', 0o644); D('/srv/intranet/assets', 0o755); F('/srv/intranet/assets/aurora.css', 'body{font-family:sans-serif}\n', 0o644);
  F('/opt/aurora-api/venv/bin/gunicorn', '', 0o755, 0, 0, { bin: true, sz: 220 }); F('/opt/aurora-api/venv/bin/python3', '', 0o755, 0, 0, { bin: true, sz: 8000 }); F('/opt/aurora-api/aurora/wsgi.py', 'from aurora import create_app\napp = create_app()\n'); F('/opt/aurora-api/requirements.txt', 'flask==3.1.2\ngunicorn==23.0.0\npsycopg[binary]==3.2.10\n');
  F('/etc/aurora-api/env', '# Configuration de l\'API intranet\nDB_HOST=db01.aurora-sport.fr\nDB_NAME=aurora\nDB_USER=aurora_api\nLOG_LEVEL=info\n', 0o640, 0, 997);
  F('/etc/systemd/system/aurora-api.service', AURORA_UNIT); en('aurora-api.service', 'multi-user.target'); H.fs['/etc/systemd/system/multi-user.target.wants/aurora-api.service'].to = '/etc/systemd/system/aurora-api.service';
  F('/usr/lib/systemd/system/nginx.service', UNIT['nginx.service']); en('nginx.service'); F('/etc/init.d/nginx', '#!/bin/sh\n### BEGIN INIT INFO\n# Provides:          nginx\n### END INIT INFO\n', 0o755);
  F('/etc/logrotate.d/nginx', '/var/log/nginx/*.log {\n\tdaily\n\tmissingok\n\trotate 14\n\tcompress\n\tdelaycompress\n\tnotifempty\n\tcreate 0640 www-data adm\n\tsharedscripts\n\tprerotate\n\t\tif [ -d /etc/logrotate.d/httpd-prerotate ]; then \\\n\t\t\trun-parts /etc/logrotate.d/httpd-prerotate; \\\n\t\tfi \\\n\tendscript\n\tpostrotate\n\t\tinvoke-rc.d nginx rotate >/dev/null 2>&1\n\tendscript\n}\n');
  const ips = ['10.20.30.41', '10.20.30.57', '10.20.31.12', '10.20.30.41', '10.20.30.88', '10.20.31.12', '10.20.30.41', '10.20.10.30'];
  const pages = ['/', '/annuaire.html', '/api/planning', '/assets/aurora.css', '/api/salles', '/', '/api/planning', '/'];
  let acc = ''; for (let k = 0; k < 60; k++) { const t = H.boot + 600e3 + k * 431e3; const ip = ips[k % ips.length]; const pg = pages[(k * 3) % pages.length]; const code = pg.startsWith('/api') && k % 7 === 3 ? 502 : 200; acc += `${ip} - - [${p2(loc(t).getUTCDate())}/${MON[loc(t).getUTCMonth()]}/${loc(t).getUTCFullYear()}:${fmt.hms(t)} +0100] "GET ${pg} HTTP/1.1" ${code} ${code === 200 ? 512 + (k * 37) % 900 : 157} "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"\n`; }
  F('/var/log/nginx/access.log', '', 0o640, 33, 4); F('/var/log/nginx/error.log', '', 0o640, 33, 4); F('/var/log/nginx/intranet.access.log', acc, 0o640, 33, 4);
  F('/var/log/nginx/intranet.access.log.1', acc.split('\n').slice(0, 30).join('\n') + '\n', 0o640, 33, 4);
  F('/var/log/aurora-api/app.log', `[${fmt.isot(H.boot)} +0100] [INFO] Starting gunicorn 23.0.0\n[${fmt.isot(H.boot)} +0100] [INFO] Listening at: http://127.0.0.1:8080\n`, 0o640, 997, 4);
  F('/var/backups/old/intranet-2025-12-01.tar.gz', '', 0o644, 0, 0, { sz: 412 * MB, bin: true, gz: true, mt: H.boot - 370 * 864e5 }); F('/var/backups/old/intranet-2026-03-01.tar.gz', '', 0o644, 0, 0, { sz: 455 * MB, bin: true, gz: true, mt: H.boot - 280 * 864e5 });
  D('/home/ext-agence', 0o700, 1001, 1001);
}
function buildMon01(H, F, D, Ln, en, old) {
  installBins(H, 'snmpd', old);
  ['/etc/centreon-engine', '/etc/centreon-gorgone', '/var/log/centreon-engine', '/var/log/centreon-gorgone', '/var/lib/centreon-engine'].forEach(p => D(p));
  F('/usr/lib/systemd/system/centengine.service', UNIT['centengine.service']); F('/usr/lib/systemd/system/gorgoned.service', UNIT['gorgoned.service']); F('/usr/lib/systemd/system/snmpd.service', UNIT['snmpd.service']);
  F('/usr/sbin/centengine', '', 0o755, 0, 0, { bin: true, sz: 3e6 }); F('/usr/bin/gorgoned', '', 0o755, 0, 0, { bin: true, sz: 4e5 });
  en('centengine.service'); en('gorgoned.service'); en('snmpd.service');
  F('/etc/centreon-engine/centengine.cfg', '# Centreon Engine — poller mon01\ncfg_file=/etc/centreon-engine/hosts.cfg\ncfg_file=/etc/centreon-engine/services.cfg\n');
  F('/etc/centreon-engine/hosts.cfg', 'define host {\n    host_name   web01\n    address     10.20.10.21\n}\ndefine host {\n    host_name   bastion\n    address     10.20.0.10\n}\n');
  F('/var/log/centreon-engine/centengine.log', `[${Math.floor(H.boot / 1000)}] SERVICE ALERT: web01;HTTPS;OK;HARD;1;HTTP OK: HTTP/1.1 200 OK - 1543 bytes in 0.012 second response time\n`, 0o644, 995, 995);
  H.ufw = { active: true, def: 'deny', rules: [{ act: 'allow', from: '10.20.0.0/24', port: [22, 22], proto: 'tcp' }, { act: 'allow', from: 'any', port: [443, 443], proto: 'tcp' }, { act: 'allow', from: 'any', port: [443, 443], proto: 'tcp', v6: true }] };
}
// démarrage : toutes les unités activées démarrent au boot
function bootHost(L, H) {
  const t = L.now; L.now = H.boot;
  jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) (x86_64-linux-gnu-gcc-14 (Debian 14.2.0-19) 14.2.0, GNU ld (GNU Binutils for Debian) 2.44) #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)`, 5);
  jlog(L, H, 'kernel', 'Hypervisor detected: Microsoft Hyper-V', 6); jlog(L, H, 'kernel', 'hv_vmbus: registering driver hv_netvsc', 6); jlog(L, H, 'kernel', `EXT4-fs (sda2): mounted filesystem ${hex(H.name + 'r', 8)}-${hex(H.name + 'r2', 4)} ro with ordered data mode. Quota mode: none.`, 6);
  mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380;
  jlog(L, H, 'systemd', `systemd 257.9-1~deb13u1 running in system mode (+PAM +AUDIT +SELINUX +APPARMOR +IMA +IPE +SMACK +SECCOMP +GCRYPT -GNUTLS +OPENSSL +ACL +BLKID +CURL +ELFUTILS +FIDO2 +IDN2 -IDN +IPTC +KMOD +LIBCRYPTSETUP +LIBCRYPTSETUP_PLUGINS +LIBFDISK +PCRE2 +PWQUALITY +P11KIT +QRENCODE +TPM2 +BZIP2 +LZ4 +XZ +ZLIB +ZSTD +BPF_FRAMEWORK +BTF -XKBCOMMON -UTMP +SYSVINIT +LIBARCHIVE)`, 6);
  for (const u of ['systemd-journald.service', 'systemd-logind.service']) { startUnit(L, H, u, {}); }
  const wants = d => kids(H, '/etc/systemd/system/' + d).map(k => k);
  const order = ['nftables.service', 'ufw.service', 'networking.service', 'systemd-timesyncd.service', 'cron.service', 'ssh.service', 'snmpd.service', 'centengine.service', 'gorgoned.service', 'aurora-api.service', 'nginx.service'];
  const en = new Set([...wants('multi-user.target.wants'), ...wants('sysinit.target.wants')]);
  for (const u of order) if (en.has(u)) { L.now += 1200; startUnit(L, H, u, {}); }
  for (const u of en) if (!order.includes(u) && unitText(H, u)) startUnit(L, H, u, {});
  for (const u of wants('timers.target.wants')) startUnit(L, H, u, {});
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; });
  jlog(L, H, 'systemd', 'Reached target multi-user.target - Multi-User System.', 6); jlog(L, H, 'systemd', `Startup finished in 2.104s (kernel) + 6.871s (userspace) = 8.975s.`, 6);
  for (const n of unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = unitText(H, n); }
  L.now = t;
}
function bgLogs(L, H) {
  const t0 = H.boot; let t = t0 + 3600e3;
  while (t < L.t0 - 600e3) { jlog(L, H, 'CRON', `pam_unix(cron:session): session opened for user root(uid=0) by root(uid=0)`, 6, { t, unit: 'cron.service', pid: 2000 + (t / 1e5 | 0) % 900 }); jlog(L, H, 'CRON', `(root) CMD (cd / && run-parts --report /etc/cron.hourly)`, 6, { t: t + 1000, unit: 'cron.service', pid: 2000 + (t / 1e5 | 0) % 900 }); t += 3600e3; }
  if (H.name !== 'bastion') { const tt = L.t0 - 35 * 6e4; jlog(L, H, 'sshd-session', `Accepted password for quentin from 10.20.0.10 port 51734 ssh2`, 6, { t: tt, unit: 'ssh.service', pid: 4121 }); jlog(L, H, 'sshd-session', 'pam_unix(sshd:session): session opened for user quentin(uid=1000) by quentin(uid=0)', 6, { t: tt + 200, unit: 'ssh.service', pid: 4121 }); jlog(L, H, 'systemd-logind', 'New session 3 of user quentin.', 6, { t: tt + 300 }); }
  H.journal.sort((a, b) => a.t - b.t);
  for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; }
}
// ===================================================================== création d'un lab
function createLab(spec) {
  spec = spec || {};
  const T0 = spec.t0 || X.T0; const L = { spec, t0: T0, now: T0, boot: T0 - (2 * 864e5 + 1 * 36e5 + 49 * 6e4), H: {}, st: { cmds: {} }, R: {}, sessions: [], job: 1480,
    dns: { 'bastion.aurora-sport.fr': '10.20.0.10', 'web01.aurora-sport.fr': '10.20.10.21', 'intranet.aurora-sport.fr': '10.20.10.21', 'mon01.aurora-sport.fr': '10.20.10.30', 'db01.aurora-sport.fr': '10.20.10.40', 'dc01.aurora-sport.fr': '10.20.0.53', 'pa-fw01.aurora-sport.fr': '10.20.10.1', 'deb.debian.org': '151.101.2.132', 'security.debian.org': '151.101.130.132', 'archive.ubuntu.com': '185.125.190.82' },
    dnsServers: ['10.20.0.53'], ext: { '10.20.10.40': { name: 'db01', ports: [5432, 22], icmp: true }, '10.20.0.53': { name: 'dc01', ports: [53, 88, 389], icmp: true }, '10.20.10.1': { name: 'pa-fw01', ports: [443], icmp: true }, '10.20.0.1': { name: 'pa-fw01', ports: [], icmp: true } } };
  if (spec.boot) L.boot = spec.boot(L);
  for (const n of Object.keys(HOSTS)) L.H[n] = makeHost(L, n);
  if (spec.prep) spec.prep(L, X.helpers);
  for (const n of Object.keys(HOSTS)) bootHost(L, L.H[n]);
  for (const n of Object.keys(HOSTS)) bgLogs(L, L.H[n]);
  // horodatage réaliste des journaux : un fichier de /var/log resté à la date par défaut prend la date du jour (ou de la veille s'il est tourné)
  for (const n of Object.keys(HOSTS)) { const H = L.H[n], old = L.boot - 120 * 864e5; for (const k of Object.keys(H.fs)) { const f = H.fs[k]; if (f.t === 'f' && f.mt === old && k.startsWith('/var/log/')) f.mt = /\.\d+(\.gz)?$/.test(k) ? L.now - 864e5 + 2 * 36e5 : L.now - 7 * 6e4; } }
  if (spec.after) spec.after(L, X.helpers);
  for (const n of Object.keys(HOSTS)) { const H = L.H[n]; H.journal.sort((a, b) => a.t - b.t); for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } }
  for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] };
  return L;
}
X.createLab = createLab;
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n]; const fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs }); } return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, st: L.st, job: L.job, dns: L.dns, dnsServers: L.dnsServers, ext: L.ext, sess: (L.sessions || []).map(S => ({ name: S.name, cur: S.cur, stack: S.stack, console: S.console, hist: S.hist.slice(-100) })) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json; const L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, st: o.st, job: o.job, dns: o.dns, dnsServers: o.dnsServers, ext: o.ext, R: {}, sessions: [], saved: {} }; for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) { const H = L.H[n]; for (const p of Object.keys(H.pkgs)) if (PK[p]) installBins(H, p, L.boot - 120 * 864e5); } for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// helpers pour les scénarios des missions
X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: o.mt || X.T0 - 3600e3 }, o); },
  dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: X.T0 - 864e5 }; },
  rm(H, p) { delete H.fs[p]; },
  edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); },
  proc(H, o) { return mkProc(H, o); },
  log(L, H, ident, msg, prio, o) { jlog(L, H, ident, msg, prio, o); },
  run(L, host, user, line) { return runAs(L, host, user, line); },
  start: (L, H, u) => startUnit(L, H, u, {}), stop: (L, H, u) => stopUnit(L, H, u),
  GB, MB,
};
// exécution non interactive d'une ligne de commande (tests, objectifs, scénarios)
function runAs(L, host, user, line, cwd) {
  const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' };
  const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 };
  const io = { out: t => { out += t; }, err: t => { out += t; }, inp: null };
  const pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 };
  let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; }
  return { out, code };
}
X.runAs = runAs;
// ===================================================================== API des objectifs (lecture de l'état simulé)
const api = {
  host: (L, n) => L.H[n],
  node: (L, n, p) => node(L.H[n], p),
  file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? (x.c || '') : null; },
  exists: (L, n, p) => !!node(L.H[n], p, false),
  user: (L, n, u) => pw(L.H[n], u),
  groups: (L, n, u) => gids(L.H[n], u).map(g => gname(L.H[n], g)),
  group: (L, n, g) => gr(L.H[n], g),
  mode: (L, n, p) => { const x = node(L.H[n], p); return x ? x.m & 0o7777 : null; },
  owner: (L, n, p) => { const x = node(L.H[n], p); return x ? [uname(L.H[n], x.u), gname(L.H[n], x.g)] : null; },
  can: (L, n, u, p, w) => traverse(L.H[n], u, p) && can(L.H[n], u, real(L.H[n], p) || p, w),
  active: (L, n, u) => ((L.H[n].svc[unitName(u)] || {}).active || 'inactive'),
  enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)),
  unitChanged: (L, n, u) => unitChanged(L.H[n], unitName(u)),
  dfPct: (L, n, mp) => dfRow(L.H[n], mountOf(L.H[n], mp || '/')).pct,
  held: (L, n) => (L.H[n].held || []).filter(h => L.H[n].procs.some(p => p.pid === h.pid)),
  procs: (L, n) => L.H[n].procs,
  ports: (L, n) => L.H[n].procs.flatMap(p => (p.ports || []).map(x => Object.assign({ comm: p.comm, pid: p.pid }, x))),
  http: (L, from, url) => { const r = httpReq(L, L.H[from], url); return r.err ? 0 : r.code; },
  sshdFile: (L, n) => sshdEff(L.H[n]), sshdRun: (L, n) => L.H[n].sshdRun || null,
  fw: (L, n, pkt) => fwVerdict(L, L.H[n], Object.assign({ state: 'new' }, pkt)),
  cron: (L, n) => cronJobs(L.H[n]), cronMatch, calNext,
  nginxOk: (L, n) => !nginxTest(L.H[n]).err,
  st: L => L.st,
  lines: (L, n) => (L.st.lines || []).filter(x => !n || x.h === n),
  ran: (L, n, re) => (L.st.lines || []).some(x => (!n || x.h === n) && re.test(x.l)),
  clone: L => restore(L.spec, snapshot(L)),
  run: (L, n, u, line) => runAs(L, n, u, line),
  resolve: (L, n, name) => resolve(L, L.H[n], name),
  lrParse: (L, n, f) => { const e = []; const b = lrParse(L.H[n], f, 'root', e); return { blocks: b, errs: e }; },
  journal: (L, n) => L.H[n].journal,
  sessions: L => L.sessions || [],
};
X.api = api;

// ===================================================================== sessions interactives (un onglet = une session)
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name;
  const S = { L, name, home, via: spec.via || null, cur: { host: home, user: spec.user || 'quentin', cwd: spec.cwd || (pw(L.H[home], spec.user || 'quentin') || {}).home || '/', umask: 0o022 }, stack: [], hist: [], vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true, console: false, broken: false };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.console = !!sv.console; S.hist = sv.hist || []; }
  L.sessions = (L.sessions || []).filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] };
  return S;
}
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null };
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); if (S.via && S.broken && !S.console) { S.console = true; L.st.lockouts = (L.st.lockouts || 0) + 1; out += (out ? '\n' : '') + `client_loop: send disconnect: Broken pipe\n\n── Console Hyper-V (VMConnect) de ${S.home} : ta session SSH depuis ${S.via} vient d'être coupée par le pare-feu. ──\n── Tu es maintenant sur la console locale de la VM : corrige les règles, puis reteste depuis ${S.via}. ──`; } return Object.assign({ out }, extra); };
  const H = L.H[S.cur.host];
  const handle = (r, ctx) => {
    if (r && typeof r === 'object' && r.ask) { S.pend = r; S.pctx = ctx; return fin(r.secret ? { ask: r.ask, secret: true } : { ask: r.ask }); }
    if (r && r.clear) return fin({ clear: true });
    if (typeof r === 'number') S.last = r;
    if (ctx) post(ctx);
    return fin();
  };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const leaving = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${leaving} closed.\n` : 'logout\n'); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  L.now += 2000;
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return handle(r, S.pctx); }
  const text = S.more != null ? S.more + '\n' + line : line;
  if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text);
  if (pr.incomplete) { S.more = text; return fin({ ask: '> ' }); }
  S.more = null; S.hist.push(text); L.st.lines = L.st.lines || []; L.st.lines.push({ h: S.cur.host, u: S.cur.user, l: text }); if (L.st.lines.length > 400) L.st.lines.splice(0, L.st.lines.length - 400);
  if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  if (S.cur.kind === 'ssh' && !sessionOk(L, S)) { /* rien */ }
  const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, args: ['-bash'], funcs: S.funcs, last: S.last, umask: S.cur.umask, top: true, exp: S.exp || (S.exp = {}) };
  const it = pr.ast.items; ctx.interactive = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && !it[0].neg;
  let code = 0, special = null;
  try { const node0 = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && it[0].cmds[0].k === 'simple' ? it[0].cmds[0] : null;
    if (node0 && !node0.redir.length) { const argv = []; for (const w of node0.words) argv.push(...expandWord(ctx, w)); if (argv[0] === 'clear' && which(H, 'clear') !== undefined) special = { clear: true }; if (argv[0] === 'reset') special = { clear: true }; }
    if (special) return fin(special);
    code = runNode(pr.ast, ctx, io);
  } catch (e) { if (e instanceof ExitSig) { ctx.exitReq = e.code; } else if (e instanceof ShErr) { outs.push(e.msg + '\n'); code = e.code; } else if (e instanceof BreakSig) { code = 0; } else { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); code = 1; } }
  S.cur.cwd = ctx.cwd; S.cur.umask = ctx.umask; S.last = ctx.last = code;
  if (ctx.pending) { const p = ctx.pending; ctx.pending = null; return handle(p, ctx); }
  post(ctx);
  return fin();
}
const sessionOk = () => true;
function prompt(S) { const H = S.L.H[S.cur.host]; const u = S.cur.user; const home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
const CMDLIST = () => [...new Set([...Object.keys(CMD), ...Object.keys(BUILTIN)])].filter(x => /^[a-z]/.test(x)).sort();
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host];
  const m = /(^|[\s|;&]|\$\()([^\s|;&]*)$/.exec(line); const last = m ? m[2] : ''; const before = line.slice(0, line.length - last.length);
  const first = !before.trim() || /[|;&]\s*$|\$\(\s*$|(^|\s)(sudo|which|man|type)\s+$/.test(before);
  let cands;
  if (first && !last.includes('/')) { const bins = new Set(CMDLIST()); for (const d of PATHDIRS) for (const k of kids(H, d)) bins.add(k); cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/^(systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled|cat|show|mask|unmask)(\s+--now)?|journalctl(\s+\S+)*\s+-u|sudo systemctl\s+\S+(\s+--now)?|sudo journalctl(\s+\S+)*\s+-u)\s+$/.test(before)) { cands = unitFiles(H).filter(u => u.startsWith(last)); }
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dirPart = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : ''; const base = exp.slice(dirPart.length); const d = norm(dirPart || '.', S.cur.cwd); const r = real(H, d); if (!r || !H.fs[r] || H.fs[r].t !== 'd') return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null;
  if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1);
  if (pfx.length > last.length) return before + pfx;
  return null;
}
function help(S, line) { return HELP; }
function classify(t) {
  if (/^\(simulation/.test(t)) return 'sys';
  if (/^── /.test(t)) return 'lx-banner';
  if (/^░░/.test(t)) return 'lx-cat';
  if (/^●/.test(t)) return 'lx-ok'; if (/^×/.test(t)) return 'lx-ko'; if (/^○/.test(t)) return 'lx-dim';
  if (/^\s+Active: active/.test(t)) return 'lx-ok'; if (/^\s+Active: (failed|activating)/.test(t)) return 'lx-ko'; if (/^\s+Active: inactive/.test(t)) return 'lx-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) { if (/(error|Error|ERROR|fail|Fail|FAIL|emerg|fatal|refused|denied|Denied|Exception|exited, code=exited, status=[1-9]|Invalid|invalid|NOT in sudoers|No route|timed out)/.test(t)) return 'lx-ko'; if (/(Warning|warn)/.test(t)) return 'lx-warn'; if (/(Started|Accepted|Reached target|Listening at|Deactivated successfully)/.test(t)) return 'lx-ok'; return 'lx-log'; }
  if (/^(Warning|WARNING|warning|W: |Hint: )/.test(t)) return 'lx-warn';
  if (/^(bash: |-bash: |Error: |E: |error: |Failed to |Job for |sudo: |sudo-rs: |ssh: |curl: \(|nginx: \[(emerg|alert)\]|chmod: |chown: |chgrp: |rm: |cp: |mv: |mkdir: |rmdir: |cat: |ls: |find: |grep: |sed: |awk: |tar: |useradd: |usermod: |userdel: |groupadd: |groupdel: |gpasswd: |passwd: [^p]|crontab: |touch: |head: |tail: |stat: |setfacl: |getfacl: [^R]|journalctl: |fatal: |Host key verification|@@@|Permissions 0|It is required|This private key|Load key|ERROR: |dig: |ping: |nc: |\/etc\/\S+: line \d|\/etc\/ssh\/\S+ line \d|Unit \S+ could not be found|Could not|Unknown command verb|logrotate: |systemd-analyze: |No manual entry|Command '|Sorry, |Permission denied|User \S+ is not allowed|errors in crontab|"-":\d+|new crontab file is missing|\S+ is not in the sudoers|\S+: Permission denied \(|\S+@\S+: Permission denied|Connection refused|.*: command not found$|.*: No such file or directory$|.*: Permission denied$|tar \(child\)|gzip: |.*Address already in use|\/\S+:\d+:\d+-\d+: Error)/.test(t)) return 'err';
  if (/^(Rule added|Rule deleted|Firewall is active|nginx: the configuration file .* syntax is ok|nginx: configuration file .* test is successful|Setting up |Created symlink|passwd: password updated|Number of key\(s\) added|Your identification has been saved|Your public key has been saved|Adding user|info: Adding|Warning: Permanently added|Connection to \S+ \(\S+\) \d+ port .* succeeded|64 bytes from|HTTP\/1\.1 2\d\d|.*\d+ received, 0% packet loss|Vacuuming done|Removed '|Default incoming policy changed|Status: active|All packages are up to date)/.test(t)) return 'lx-ok';
  if (/^HTTP\/1\.1 [45]\d\d|^HTTP\/1\.1 3\d\d/.test(t)) return /^HTTP\/1\.1 3/.test(t) ? 'lx-warn' : 'err';
  if (/^(Status: inactive|Removing |REMOVING:)/.test(t)) return 'lx-warn';
  if (/^(Installing:|Summary:|Upgrading:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'lx-dim';
  return 'lx-n';
}
// ===================================================================== état pour la coquille
function hostHealth(L, n) {
  const H = L.H[n]; if (!H) return { ok: true }; const failed = Object.keys(H.svc).filter(u => H.svc[u].active === 'failed'); const root = dfRow(H, H.mounts[0]);
  const web = n !== 'web01' || (H.svc['nginx.service'] || {}).active === 'active';
  return { ok: !failed.length && root.pct < 90 && web, failed, pct: root.pct };
}
function tabInfo(L, name) { const S = (L.sessions || []).find(x => x.name === name); const n = S ? S.home : name; const H = L.H[n]; if (!H) return { ok: true, label: '' }; const h = hostHealth(L, n); return { ok: h.ok, label: `${H.os === 'ubuntu' ? 'Ubuntu 26.04' : 'Debian 13'} · ${H.ip}${S && S.console ? ' · console' : ''}` }; }
const legend = '<span class="full">serveur sain</span><span class="lx-lg-down">service en échec, disque &gt; 90 % ou site arrêté</span><span class="idle">hors de la mission</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {});
  const P = { bastion: [120, 168], fw: [372, 150], web01: [610, 82], mon01: [610, 226] };
  const node0 = (n, [x, y]) => { const H = L.H[n]; const h = hostHealth(L, n); const on = tabs.includes(n); const st = !on ? 'idle' : h.ok ? 'up' : 'down';
    const sub = n === 'web01' ? `nginx ${(H.svc['nginx.service'] || {}).active === 'active' ? '●' : '×'} · api ${(H.svc['aurora-api.service'] || {}).active === 'active' ? '●' : '×'} · / ${h.pct} %` : n === 'mon01' ? `Centreon · / ${h.pct} %` : `rebond SSH · / ${h.pct} %`;
    return `<g class="lx-tn ${st} ${sel === n ? 'sel' : ''}" ${on ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}><rect x="${x - 78}" y="${y - 40}" width="156" height="80" rx="14" class="lx-tbox"/><rect x="${x - 62}" y="${y - 26}" width="22" height="30" rx="4" class="lx-tsrv"/><line x1="${x - 57}" y1="${y - 17}" x2="${x - 45}" y2="${y - 17}" class="lx-tsl"/><line x1="${x - 57}" y1="${y - 10}" x2="${x - 45}" y2="${y - 10}" class="lx-tsl"/><circle cx="${x - 51}" cy="${y - 1}" r="2.6" class="lx-tled"/><text x="${x - 30}" y="${y - 10}" class="lx-tnm">${esc(n)}</text><text x="${x - 30}" y="${y + 7}" class="lx-tip">${H.ip}</text><text x="${x - 66}" y="${y + 28}" class="lx-tsub">${esc(sub)}</text></g>`; };
  let s = `<rect x="22" y="38" width="196" height="232" rx="22" class="lx-vlan a"/><text x="38" y="62" class="lx-vl">VLAN admin · 10.20.0.0/24</text><rect x="510" y="14" width="232" height="276" rx="22" class="lx-vlan b"/><text x="526" y="34" class="lx-vl">VLAN serveurs · 10.20.10.0/24</text>`;
  s += `<path d="M198 168 C 260 168, 270 150, 306 150" class="lx-tl"/><path d="M438 150 C 484 150, 490 82, 532 82" class="lx-tl"/><path d="M438 150 C 484 150, 490 226, 532 226" class="lx-tl"/>`;
  s += `<g class="lx-fw"><rect x="306" y="122" width="132" height="56" rx="12"/><text x="372" y="146" class="lx-tnm" style="text-anchor:middle">pa-fw01</text><text x="372" y="164" class="lx-tsub" style="text-anchor:middle">routage inter-VLAN</text></g>`;
  for (const n of ['bastion', 'web01', 'mon01']) s += node0(n, P[n]);
  svg.innerHTML = s;
}
X.engine = { session, exec, prompt, complete, help, classify, tabInfo, legend, drawTopo, hostHealth };
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
