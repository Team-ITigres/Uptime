/* Uptime · Stockage — les 8 missions (G.LABS).
   Toutes se font au terminal : stor01 (serveur de stockage Debian 13 : mdadm, LVM, XFS, NFS, cible iSCSI LIO),
   nas01 / nas02 (OpenZFS 2.3), pg01 (initiateur open-iscsi + multipath) et SRV-FICHIERS01 (Windows Server 2025,
   PowerShell). Les missions s'enchaînent : la mission n démarre sur l'état laissé par les solutions 1 à n-1.
   Chaque objectif lit l'état réel du simulateur (grappes, volumes, systèmes de fichiers, cibles, sessions,
   pools, partages) ; seuls les objectifs d'observation s'appuient sur le journal L.ev. */
(function (G) {
'use strict';
const ST = G.STO, U = ST.util, TiB = U.TiB, GiB = U.GiB;
const PG_IQN = 'iqn.1993-08.org.debian:01:' + U.hex('pg01-init', 12);
const T_PG = 'iqn.2026-12.fr.aurora-sport:stor01.pg';
const T_FI = 'iqn.2026-12.fr.aurora-sport:stor01.fichiers';
const WIN = 'SRV-FICHIERS01';
const byid = (host, n) => 'ata-WDC_WD121KFBX-68EF5N0_' + (host === 'nas01' ? '5QG' : '8HK') + U.ser(host + n, 5);
const TANK = ['sda', 'sdb', 'sdc', 'sdd', 'sde', 'sdf'].map(n => '/dev/disk/by-id/' + byid('nas01', n));
const heredoc = (file, body, op) => `cat ${op || '>'} ${file} <<'EOF'\n${body.replace(/\n$/, '')}\nEOF`;

// ---------------------------------------------------------------------------------- aides de vérification
const evx = (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e)));
const H = (L, h) => L.h[h];
const md0 = L => H(L, 'stor01').md.md0 || null;
const lv = (L, vg, n) => ((H(L, 'stor01').vg[vg] || { lvs: {} }).lvs[n]) || null;
const fsOfLv = (L, host, vg, n) => { const s = ST.sigOf(L, ST.lvKey(host, vg, n)); return s && s.fsid ? L.fsx[s.fsid] : null; };
const mounted = (L, host, dir) => L.h[host].mounts.find(m => m.dir === dir) || null;
const fileAt = (L, host, p) => ST.fs.stat(L, host, p);
const fstab = (L, host) => ST.fsys.parseFstab(ST.fs.read(L, host, '/etc/fstab'));
const target = (L, iqn) => (H(L, 'stor01').lio.targets[iqn] || null);
const tpg = (L, iqn) => { const t = target(L, iqn); return t ? t.tpgs[1] : null; };
const pool = L => (H(L, 'nas01').zfs.pools.tank || null);
const zds = (L, host, n) => H(L, host).zfs.ds[n] || null;
const lastSnap = ds => ds && ds.snaps.length ? ds.snaps[ds.snaps.length - 1] : null;
const nasCopy = L => { const n2 = H(L, 'nas02'); const src = zds(L, 'nas01', 'tank/partages'); if (!src) return null; return Object.values(n2.zfs.ds).find(d => d.name !== 'backup' && d.name.startsWith('backup/') && d.snaps.some(s => src.snaps.some(x => x.guid === s.guid))) || null; };
const mpMaps = L => Object.values(H(L, 'pg01').mp.maps).filter(m => m.paths.length);
const nfsStore = L => L.fsx['fs-nfs-bkp'];
const anyFile = (store, suffix) => !!store && Object.keys(store.files).some(k => k.endsWith(suffix) && !store.files[k].d);

// ---------------------------------------------------------------------------------- solutions (commandes réelles, une par ligne)
const SOL_1 = [
  'lsblk',
  'lsblk -d -o NAME,SIZE,MODEL,SERIAL,TRAN,ROTA',
  'cat /proc/mdstat',
  'smartctl -H /dev/sdb',
  'smartctl -H /dev/sdc',
  'smartctl -H /dev/sdd',
  'smartctl -H /dev/sde',
  'smartctl -H /dev/sdf',
  'smartctl -a /dev/sdg',
  'dmesg | grep sdg',
  'echo 1 > /sys/block/sdg/device/delete',
  'wipefs /dev/sdb',
  'blkid /dev/sdb1',
  'wipefs -a /dev/sd[b-f]',
  'mdadm --create /dev/md0 --level=6 --raid-devices=5 --bitmap=internal /dev/sd[b-f]',
  'cat /proc/mdstat',
  'mdadm --detail /dev/md0',
  'mdadm --detail --scan >> /etc/mdadm/mdadm.conf',
  'tail -n 2 /etc/mdadm/mdadm.conf',
  'update-initramfs -u',
  'systemctl status mdmonitor',
].join('\n');

const SOL_2 = [
  'pvcreate /dev/md0',
  'vgcreate vg_data /dev/md0',
  'vgs',
  'lvcreate -L 8T -n lv_partages vg_data',
  'lvs vg_data',
  'mkfs.xfs -L partages /dev/vg_data/lv_partages',
  'mkdir -p /srv/partages',
  'blkid -s UUID -o value /dev/vg_data/lv_partages',
  'echo "UUID=$(blkid -s UUID -o value /dev/vg_data/lv_partages)  /srv/partages  xfs  defaults,nofail  0  2" >> /etc/fstab',
  'systemctl daemon-reload',
  'mount -a',
  'findmnt --verify',
  'df -h /srv/partages',
  'df -h /var/log',
  'lvextend -r -L +10G vg_sys/lv_logs',
  'df -h /var/log',
  'xfs_info /srv/partages',
].join('\n');

const EXPORTS_3 = `# /etc/exports — partages du siège (revu le 15/12/2026)
# Lecture-écriture pour le LAN du siège uniquement, root écrasé, écritures synchrones.
/srv/partages 10.10.10.0/24(rw,sync,root_squash,no_subtree_check)
`;
const FIO = (name, rw, file, extra) => `fio --name=${name} --filename=${file} --size=4G --rw=${rw} --bs=4k --iodepth=32 --numjobs=4 --direct=1 --ioengine=libaio --runtime=30 --time_based --group_reporting${extra || ''}`;
const SOL_3 = [
  'cat /etc/exports',
  'exportfs -v',
  heredoc('/etc/exports', EXPORTS_3),
  'exportfs -ra',
  'exportfs -v',
  'showmount -e stor01',
  FIO('hdd-randw', 'randwrite', '/srv/partages/fio.test'),
  FIO('hdd-randr', 'randread', '/srv/partages/fio.test'),
  FIO('nvme-randw', 'randwrite', '/root/fio.test'),
  'rm -f /srv/partages/fio.test /root/fio.test',
  'df -h /srv/partages /',
].join('\n');

const SCRIPT_4 = `#!/bin/bash
# Réorganisation de l'arborescence des partages (v4, relue par Quentin)
set -euo pipefail
SOURCE=/srv/partages
ARCHIVE="$SOURCE/Archives"
ANNEE_A_PURGER=2024
mkdir -p "$ARCHIVE"
cp -a "$SOURCE/Compta/$ANNEE_A_PURGER" "$ARCHIVE/Compta-$ANNEE_A_PURGER"
echo "Archive $ANNEE_A_PURGER copiée"
rm -rf "\${SOURCE:?}/Compta/\${ANNEE_A_PURGER:?}"
echo "Purge terminée"
`;
const SOL_4 = [
  'cat /root/migration/renommer-arborescence.sh',
  'ls /srv/partages',
  'vgs vg_data',
  'lvcreate -s -L 200G -n lv_partages_avant vg_data/lv_partages',
  'lvs vg_data',
  'bash /root/migration/renommer-arborescence.sh',
  'ls /srv/partages',
  'lvs vg_data',
  'umount /srv/partages',
  'lvconvert --merge vg_data/lv_partages_avant',
  'mount /srv/partages',
  'ls /srv/partages/Compta/2026',
  heredoc('/root/migration/renommer-arborescence.sh', SCRIPT_4),
  'lvcreate -s -L 200G -n lv_partages_v4 vg_data/lv_partages',
  'bash /root/migration/renommer-arborescence.sh',
  'ls /srv/partages/Archives',
  'lvremove -y vg_data/lv_partages_v4',
  'mkdir -p /mnt/sauvegardes/stor01/partages',
  'rsync -a --info=progress2 /srv/partages/ /mnt/sauvegardes/stor01/partages/',
  'ls /mnt/sauvegardes/stor01/partages',
  'lvs vg_data',
].join('\n');

const TP = `/iscsi/${T_PG}/tpg1`;
const SOL_5_STOR = [
  'vgs',
  'lvcreate -L 400G -n lv_pg vg_sys',
  'targetcli /backstores/block create name=pg dev=/dev/vg_sys/lv_pg',
  `targetcli /iscsi create ${T_PG}`,
  `targetcli ${TP}/luns create /backstores/block/pg`,
  `targetcli ${TP}/portals delete 0.0.0.0 3260`,
  `targetcli ${TP}/portals create 10.20.0.10 3260`,
  `targetcli ${TP}/portals create 10.21.0.10 3260`,
  `targetcli ${TP}/acls create ${PG_IQN}`,
  `targetcli ${TP}/acls/${PG_IQN} set auth userid=pg01 password=Rz8vT2kWq4Lp`,
  `targetcli ${TP} set attribute authentication=1 generate_node_acls=0`,
  'targetcli saveconfig',
  'targetcli ls /iscsi',
].join('\n');
const MPCONF = `defaults {
    user_friendly_names yes
    find_multipaths yes
}
`;
const SOL_5_PG = [
  'cat /etc/iscsi/initiatorname.iscsi',
  'iscsiadm -m discovery -t sendtargets -p 10.20.0.10',
  `iscsiadm -m node -T ${T_PG} -o update -n node.session.auth.authmethod -v CHAP`,
  `iscsiadm -m node -T ${T_PG} -o update -n node.session.auth.username -v pg01`,
  `iscsiadm -m node -T ${T_PG} -o update -n node.session.auth.password -v Rz8vT2kWq4Lp`,
  `iscsiadm -m node -T ${T_PG} -o update -n node.startup -v automatic`,
  `iscsiadm -m node -T ${T_PG} --login`,
  'iscsiadm -m session -P 3',
  'lsblk -S',
  heredoc('/etc/multipath.conf', MPCONF),
  'systemctl restart multipathd',
  'multipath -ll',
  'mkfs.xfs -L pgdata /dev/mapper/mpatha',
  'mkdir -p /srv/pgdata',
  'echo "LABEL=pgdata  /srv/pgdata  xfs  _netdev,nofail  0  2" >> /etc/fstab',
  'systemctl daemon-reload',
  'mount /srv/pgdata',
  'df -h /srv/pgdata',
].join('\n');

const SOL_6 = [
  'lsblk -d -o NAME,SIZE,MODEL,SERIAL,TRAN',
  'ls -l /dev/disk/by-id/ | grep ata-',
  'df -h /mnt/import',
  `zpool create -o ashift=12 -O compression=lz4 -O atime=off -O xattr=sa -O acltype=posixacl tank raidz2 ${TANK.join(' ')}`,
  'zpool status tank',
  'zpool list',
  'zfs create tank/partages',
  'zfs create -o recordsize=1M tank/video',
  'zfs set quota=20T tank/video',
  'zfs list',
  'rsync -a --info=progress2 /mnt/import/partages/ /tank/partages/',
  'rsync -a --info=progress2 /mnt/import/video/ /tank/video/',
  'zfs get compressratio,recordsize tank/partages tank/video',
  'zfs snapshot tank/partages@rep-2026-12-16',
  'zfs list -t snapshot',
  'ssh nas02 zfs list',
  'zfs send tank/partages@rep-2026-12-16 | ssh nas02 zfs receive -u backup/nas01-partages',
  'echo "Transfert vers le NAS validé le 16/12" > /tank/partages/Direction/transfert.txt',
  'zfs snapshot tank/partages@rep-2026-12-17',
  'zfs send -i @rep-2026-12-16 tank/partages@rep-2026-12-17 | ssh nas02 zfs receive -u backup/nas01-partages',
  'ssh nas02 zfs list -t snapshot -r backup/nas01-partages',
].join('\n');

const SOL_7 = [
  'Get-Service MSiSCSI',
  'Set-Service -Name MSiSCSI -StartupType Automatic',
  'Start-Service -Name MSiSCSI',
  'Get-WindowsFeature Multipath-IO',
  'Get-MSDSMAutomaticClaimSettings',
  'Test-NetConnection -ComputerName 10.20.0.10 -Port 3260',
  'New-IscsiTargetPortal -TargetPortalAddress 10.20.0.10 -InitiatorPortalAddress 10.20.0.21',
  'New-IscsiTargetPortal -TargetPortalAddress 10.21.0.10 -InitiatorPortalAddress 10.21.0.21',
  'Get-IscsiTarget',
  `Connect-IscsiTarget -NodeAddress ${T_FI} -TargetPortalAddress 10.20.0.10 -InitiatorPortalAddress 10.20.0.21 -IsMultipathEnabled $true -IsPersistent $true`,
  `Connect-IscsiTarget -NodeAddress ${T_FI} -TargetPortalAddress 10.21.0.10 -InitiatorPortalAddress 10.21.0.21 -IsMultipathEnabled $true -IsPersistent $true`,
  'Get-IscsiSession | Select-Object TargetNodeAddress, InitiatorPortalAddress, IsPersistent',
  'mpclaim -s -d',
  'Get-Disk',
  'Set-Disk -Number 1 -IsOffline $false',
  'Set-Disk -Number 1 -IsReadOnly $false',
  'Initialize-Disk -Number 1 -PartitionStyle GPT',
  'New-Partition -DiskNumber 1 -UseMaximumSize -DriveLetter S',
  'Format-Volume -DriveLetter S -FileSystem NTFS -AllocationUnitSize 65536 -NewFileSystemLabel Partages -Confirm:$false',
  'New-Item -Path S:\\Direction -ItemType Directory',
  "New-SmbShare -Name Direction -Path S:\\Direction -FullAccess 'AURORA\\GG-Direction','AURORA\\Admins du domaine' -FolderEnumerationMode AccessBased -EncryptData $true",
  'Get-SmbShareAccess -Name Direction',
  'vssadmin add shadowstorage /for=S: /on=S: /maxsize=10%',
  'vssadmin create shadow /for=S:',
  'vssadmin list shadows /for=S:',
  'Get-SmbServerConfiguration | Select-Object EnableSMB1Protocol, EncryptData',
].join('\n');

const SNAP_DAILY = 'zfs-auto-snap_daily-2026-12-18-0000';
const SOL_8_STOR = [
  'cat /proc/mdstat',
  'mdadm --detail /dev/md0',
  'smartctl -H /dev/sdd',
  'mdadm /dev/md0 --remove /dev/sdd',
  'echo 1 > /sys/block/sdd/device/delete',
  'lsblk -d -o NAME,SIZE,MODEL,SERIAL',
  'wipefs /dev/sdh',
  'mdadm /dev/md0 --add /dev/sdh',
  'cat /proc/mdstat',
  'df -h /srv/partages',
  'vgs vg_data',
  'lvextend -r -L +2T vg_data/lv_partages',
  'df -h /srv/partages',
].join('\n');
const SOL_8_NAS = [
  'zpool status -x',
  'smartctl -H /dev/sdc',
  'ls -l /dev/disk/by-id/ | grep sdg',
  `zpool replace tank ${byid('nas01', 'sdc')} /dev/disk/by-id/${byid('nas01', 'sdg')}`,
  'zpool status tank',
  'zfs list -t snapshot -r tank/partages',
  `zfs diff tank/partages@${SNAP_DAILY}`,
  `cp -a /tank/partages/.zfs/snapshot/${SNAP_DAILY}/Commercial/Tarifs-2027.xlsx /tank/partages/Commercial/`,
  'ls -l /tank/partages/Commercial /tank/partages/Direction',
].join('\n');
const SOL_8_PG = [
  'iscsiadm -m session',
  'multipath -ll',
  'iscsiadm -m node',
  `iscsiadm -m node -T ${T_PG} -p 10.21.0.10 -o update -n node.startup -v automatic`,
  `iscsiadm -m node -T ${T_PG} -p 10.21.0.10 --login`,
  'multipath -ll',
  'df -h /srv/pgdata',
].join('\n');

// ---------------------------------------------------------------------------------- missions
G.LABS = [
  {
    id: 'storage-1', n: 1, title: 'Un tiroir de disques, une grappe saine', level: 'Fondation', mins: 25,
    routers: { stor01: {} }, firstWindow: 't:stor01',
    brief: `<p>Lundi 14 décembre 2026, 9 h. Le serveur <code>stor01</code> (Debian 13) vient d'être câblé au siège avec un tiroir SAS de <b>six disques de 8 To</b>. Karim veut un espace de fichiers <b>tolérant à la perte de deux disques</b> pour remplacer l'ancien NAS de la Communication. Les disques ne sont pas neufs : cinq viennent de l'ancien NAS (pool ZFS « ancien-nas »), le sixième d'une vieille grappe vidéo.</p>
      <ul>
        <li>Fais l'inventaire du tiroir et vérifie la santé SMART <b>de chacun des six disques</b> avant de leur confier quoi que ce soit.</li>
        <li>Un disque défaillant ne rejoint pas une grappe : sors-le proprement du système (il partira en RMA).</li>
        <li>Efface les anciennes signatures des disques retenus, puis crée <code>/dev/md0</code> en <b>RAID 6</b> sur les cinq disques sains, avec un <b>bitmap interne</b> (reconstructions rapides après une coupure).</li>
        <li>Rends la grappe persistante : déclaration dans <code>/etc/mdadm/mdadm.conf</code> et initramfs régénéré.</li>
      </ul>`,
    objectives: [
      { t: 'Santé SMART vérifiée sur les six disques du tiroir (sdb à sdg)', c: L => ST.TRAY.every(n => evx(L, 'smart', e => e.host === 'stor01' && e.dev === n && e.health)) },
      { t: 'sdg (SMART FAILED, secteurs réalloués) retiré du système et d\'aucune grappe', c: L => !H(L, 'stor01').disks.sdg.present && !Object.values(H(L, 'stor01').md).some(m => m.members.some(x => x.dev === 'sdg' && x.st !== 'removed')) },
      { t: 'Anciennes signatures effacées : plus de partitions ZFS sur sdb à sdf', c: L => !Object.values(H(L, 'stor01').parts).some(p => /^sd[b-f]$/.test(p.parent)) },
      { t: '/dev/md0 en RAID 6 sur sdb, sdc, sdd, sde et sdf, bitmap interne', c: L => { const m = md0(L); return !!m && m.level === 6 && m.n === 5 && m.bitmap && ['sdb', 'sdc', 'sdd', 'sde', 'sdf'].every(d => m.members.some(x => x.dev === d)); } },
      { t: 'md0 déclaré dans /etc/mdadm/mdadm.conf (ligne ARRAY avec son UUID)', c: L => { const m = md0(L); const t = ST.fs.read(L, 'stor01', '/etc/mdadm/mdadm.conf') || ''; return !!m && new RegExp('^ARRAY /dev/md0 .*UUID=' + m.uuid, 'm').test(t); } },
      { t: 'initramfs régénéré après la mise à jour de mdadm.conf', c: L => { const f = fileAt(L, 'stor01', '/etc/mdadm/mdadm.conf'); return !!md0(L) && !!f && H(L, 'stor01').initramfs >= f.m; } },
    ],
    hints: [
      'Commence par <code>lsblk</code> et <code>cat /proc/mdstat</code>, puis <code>smartctl -H /dev/sdX</code> sur chaque disque. Un disque qui répond <b>FAILED!</b> ne se « répare » pas : il sort. Regarde aussi <code>dmesg | grep sdg</code>.',
      'Pour sortir un disque proprement côté noyau (avant de le débrocher) : <code>echo 1 &gt; /sys/block/sdg/device/delete</code>. Les signatures d\'un autre usage se voient avec <code>wipefs /dev/sdb</code> et <code>blkid /dev/sdb1</code>.',
      '<code>wipefs -a /dev/sd[b-f]</code> efface les tables GPT (les partitions ZFS disparaissent). Puis : <code>mdadm --create /dev/md0 --level=6 --raid-devices=5 --bitmap=internal /dev/sd[b-f]</code>.',
      'Persistance : <code>mdadm --detail --scan &gt;&gt; /etc/mdadm/mdadm.conf</code> puis <code>update-initramfs -u</code> (sinon la grappe peut revenir sous le nom md127 au prochain démarrage).',
    ],
    solution: { stor01: SOL_1 },
  },
  {
    id: 'storage-2', n: 2, title: 'Des volumes qui savent grandir', level: 'Fondation', mins: 25,
    routers: { stor01: {} }, firstWindow: 't:stor01',
    brief: `<p>La grappe <code>md0</code> (21,8 Tio utiles) se synchronise en arrière-plan : on peut déjà s'en servir. Sofiane voudrait « tout mettre dans une seule partition XFS de 21 To ». Tu préfères <b>LVM</b> : des volumes taillés au besoin, de la place libre pour grandir et pour les instantanés.</p>
      <ul>
        <li>Crée un groupe de volumes <code>vg_data</code> sur <code>/dev/md0</code> et un volume <code>lv_partages</code> de <b>8 Tio</b> : garde au moins un quart du groupe libre.</li>
        <li>Formate-le en <b>XFS</b> (étiquette <code>partages</code>) et monte-le sur <code>/srv/partages</code>, de façon persistante <b>par UUID</b> dans <code>/etc/fstab</code>, puis valide le fichier avant le prochain redémarrage.</li>
        <li>Au passage, Centreon alerte : <code>/var/log</code> de stor01 est plein à plus de 90 %. Ajoute-lui <b>10 Gio</b> à chaud, système de fichiers compris.</li>
      </ul>`,
    objectives: [
      { t: 'Volume physique sur /dev/md0 dans le groupe vg_data', c: L => { const h = H(L, 'stor01'); return !!h.vg.vg_data && h.vg.vg_data.pvs.includes('/dev/md0'); } },
      { t: 'lv_partages entre 6 et 10 Tio, au moins 25 % de vg_data laissés libres', c: L => { const l = lv(L, 'vg_data', 'lv_partages'), vg = H(L, 'stor01').vg.vg_data; return !!l && l.size >= 6 * TiB && l.size <= 10 * TiB && ST.lvm.vgFree(L, 'stor01', vg) >= 0.25 * ST.lvm.vgSize(L, 'stor01', vg); } },
      { t: 'XFS étiqueté « partages », aligné sur la grappe (sunit/swidth), monté sur /srv/partages', c: L => { const f = fsOfLv(L, 'stor01', 'vg_data', 'lv_partages'), m = mounted(L, 'stor01', '/srv/partages'); return !!f && f.type === 'xfs' && f.label === 'partages' && f.sunit > 0 && !!m && m.fsid === f.id; } },
      { t: 'fstab : /srv/partages déclaré par UUID (ou LABEL), type xfs', c: L => { const f = fsOfLv(L, 'stor01', 'vg_data', 'lv_partages'); return !!f && fstab(L, 'stor01').some(e => e.dir === '/srv/partages' && e.type === 'xfs' && ((/^UUID=/.test(e.spec) && e.spec.slice(5) === f.uuid) || (/^LABEL=/.test(e.spec) && e.spec.slice(6) === f.label))); } },
      { t: 'fstab validé : systemd rechargé et findmnt --verify sans erreur', c: L => H(L, 'stor01').fstabSeen === ST.fs.read(L, 'stor01', '/etc/fstab') && evx(L, 'findmnt-verify', e => e.host === 'stor01' && e.ok) },
      { t: '/var/log agrandi à chaud : lv_logs ≥ 20 Gio et ext4 étendu', c: L => { const l = H(L, 'stor01').vg.vg_sys.lvs.lv_logs, f = L.fsx['fs-logs-stor01']; return l.size >= 20 * GiB && f.size >= 19 * GiB; } },
    ],
    hints: [
      'La chaîne LVM : <code>pvcreate /dev/md0</code>, <code>vgcreate vg_data /dev/md0</code>, puis <code>lvcreate -L 8T -n lv_partages vg_data</code>. <code>vgs</code> montre ce qui reste libre (VFree).',
      '<code>mkfs.xfs -L partages /dev/vg_data/lv_partages</code> détecte seul la géométrie RAID (sunit/swidth). Récupère l\'UUID avec <code>blkid -s UUID -o value /dev/vg_data/lv_partages</code>.',
      'Une ligne fstab : <code>UUID=…  /srv/partages  xfs  defaults,nofail  0  2</code>. Ensuite <code>systemctl daemon-reload</code>, <code>mount -a</code> et <code>findmnt --verify</code> : si quelque chose cloche, tu le sauras maintenant et pas au prochain redémarrage.',
      'Pour /var/log : <code>lvextend -r -L +10G vg_sys/lv_logs</code>. L\'option <code>-r</code> agrandit aussi le système de fichiers (resize2fs en ligne pour l\'ext4) ; vérifie avec <code>df -h /var/log</code>.',
    ],
    solution: { stor01: SOL_2 },
  },
  {
    id: 'storage-3', n: 3, title: 'Partager proprement, mesurer honnêtement', level: 'Intermédiaire', mins: 25,
    routers: { stor01: {} }, firstWindow: 't:stor01',
    brief: `<p>Mardi 15 décembre. La grappe a fini sa synchronisation. Deux sujets avant d'ouvrir le service : l'export NFS hérité de la mise en service, et une question de Karim : « Hugo propose de mettre la base PostgreSQL de la billetterie sur ce RAID 6. Ça tiendra ? »</p>
      <ul>
        <li>L'export actuel de <code>/srv/partages</code> est ouvert <b>au monde entier</b>, en écriture asynchrone, avec <code>no_root_squash</code>. Restreins-le au LAN du siège <code>10.10.10.0/24</code>, en écriture <b>synchrone</b>, root écrasé, et applique-le sans redémarrer le service.</li>
        <li>Vérifie ce qu'un client voit réellement.</li>
        <li>Mesure avec <code>fio</code> des <b>écritures aléatoires 4 Kio</b> sur un fichier de test dans <code>/srv/partages</code> (jamais sur le périphérique brut : il contient des données), puis la même charge sur le NVMe système pour comparer.</li>
        <li>Ne laisse pas tes fichiers de test derrière toi.</li>
      </ul>`,
    objectives: [
      { t: '/etc/exports : /srv/partages réservé à 10.10.10.0/24, sync, sans no_root_squash', c: L => { const e = ST.nfs.parse(ST.fs.read(L, 'stor01', '/etc/exports')).filter(x => x.path === '/srv/partages'); return e.length === 1 && e[0].clients.length === 1 && e[0].clients[0].host === '10.10.10.0/24' && e[0].clients[0].opts.includes('sync') && !e[0].clients[0].opts.includes('async') && !e[0].clients[0].opts.includes('no_root_squash'); } },
      { t: 'Table d\'export active rechargée : plus aucun export vers « * »', c: L => { const a = H(L, 'stor01').nfs.active; return a.length > 0 && a.every(x => x.host !== '*') && a.some(x => x.path === '/srv/partages' && x.host === '10.10.10.0/24' && x.opts.includes('sync') && x.opts.includes('root_squash')); } },
      { t: 'Liste d\'export vérifiée côté client (showmount -e)', c: L => evx(L, 'showmount', e => e.exports.includes('/srv/partages 10.10.10.0/24') && !e.exports.some(x => / \*$/.test(x))) },
      { t: 'fio : écritures aléatoires 4 Kio mesurées sur un fichier de /srv/partages (RAID 6)', c: L => evx(L, 'fio', e => e.host === 'stor01' && e.rw === 'randwrite' && e.bs === 4096 && !e.raw && /^\/srv\/partages\//.test(e.path) && e.pen === 6) },
      { t: 'fio : même charge mesurée sur le NVMe pour comparaison', c: L => evx(L, 'fio', e => e.host === 'stor01' && e.rw === 'randwrite' && e.bs === 4096 && !e.raw && e.flash) },
      { t: 'Fichiers de test supprimés (rien ne traîne dans /srv/partages ni /root)', c: L => evx(L, 'fio', e => e.host === 'stor01') && !Object.keys((fsOfLv(L, 'stor01', 'vg_data', 'lv_partages') || { files: {} }).files).some(k => /fio/.test(k)) && !Object.keys(H(L, 'stor01').root.files).some(k => /^root\/.*fio/.test(k)) },
    ],
    hints: [
      '<code>exportfs -v</code> montre la table <b>active</b> du noyau, <code>cat /etc/exports</code> ce qui sera appliqué. Le « * » et <code>no_root_squash</code> donnent root sur les partages à n\'importe quelle machine du réseau.',
      'Réécris le fichier avec un heredoc : <code>cat &gt; /etc/exports &lt;&lt;\'EOF\'</code> … <code>EOF</code>, avec <code>/srv/partages 10.10.10.0/24(rw,sync,root_squash,no_subtree_check)</code>. Puis <code>exportfs -ra</code> et <code>showmount -e stor01</code>.',
      'Écriture aléatoire réaliste : <code>fio --name=t --filename=/srv/partages/fio.test --size=4G --rw=randwrite --bs=4k --iodepth=32 --numjobs=4 --direct=1 --ioengine=libaio --runtime=30 --time_based --group_reporting</code>.',
      'Refais-la avec <code>--filename=/root/fio.test</code> (racine sur le NVMe) et compare IOPS et latence moyenne (<code>clat</code>). Termine par <code>rm -f /srv/partages/fio.test /root/fio.test</code>.',
    ],
    solution: { stor01: SOL_3 },
  },
  {
    id: 'storage-4', n: 4, title: 'Le script de Sofiane', level: 'Intermédiaire', mins: 30,
    routers: { stor01: {} }, firstWindow: 't:stor01',
    brief: `<p>Mercredi 16 décembre. Les partages des services ont été migrés sur <code>/srv/partages</code>. Sofiane a écrit un script de réorganisation (<code>/root/migration/renommer-arborescence.sh</code>) « testé sur sa VM » et te demande de le lancer en production. Tu as lu les deux dernières lignes : tu ne le lances pas sans filet.</p>
      <ul>
        <li>Prends un <b>instantané LVM</b> de <code>lv_partages</code> avant toute exécution.</li>
        <li>Lance le script tel quel (Sofiane insiste), constate les dégâts, et <b>reviens à l'état d'avant</b> grâce à l'instantané.</li>
        <li>Corrige le script pour qu'il échoue proprement au lieu de détruire (variable non définie, chemin vide), puis exécute-le pour de bon : archive de l'exercice 2024, purge de <code>Compta/2024</code>.</li>
        <li>Un instantané n'est pas une sauvegarde : envoie une <b>copie</b> des partages sur le serveur de sauvegarde (<code>/mnt/sauvegardes</code>, NFS) et ne laisse traîner aucun instantané.</li>
      </ul>`,
    objectives: [
      { t: 'Un instantané LVM de lv_partages existait au premier lancement du script', c: L => { const e = (L.ev || []).find(x => x.t === 'script' && /renommer-arborescence/.test(x.path)); return !!e && e.snaps.some(s => /^vg_data\/.*>lv_partages$/.test(s)); } },
      { t: 'Partages intacts après l\'incident (Compta 2026, Tarifs 2027, plannings RH)', c: L => evx(L, 'script') && ['/srv/partages/Compta/2026/Bilan-provisoire-2026.xlsx', '/srv/partages/Commercial/Tarifs-2027.xlsx', '/srv/partages/RH/Plannings/Stade-decembre.xlsx'].every(p => fileAt(L, 'stor01', p)) && !!mounted(L, 'stor01', '/srv/partages') },
      { t: 'Script corrigé : set -u (ou ${VAR:?}) et année à purger définie', c: L => { const t = ST.fs.read(L, 'stor01', '/root/migration/renommer-arborescence.sh') || ''; return (/^\s*set\s+-[a-z]*u/m.test(t) || /\$\{[A-Z_]+:\?/.test(t)) && /^\s*ANNEE_A_PURGER=\S+/m.test(t); } },
      { t: 'Exercice 2024 archivé dans Archives/Compta-2024 et purgé de Compta/2024', c: L => !!fileAt(L, 'stor01', '/srv/partages/Archives/Compta-2024/Liasse-fiscale-2024.pdf') && !fileAt(L, 'stor01', '/srv/partages/Compta/2024') && !!fileAt(L, 'stor01', '/srv/partages/Compta/2026/Bilan-provisoire-2026.xlsx') },
      { t: 'Copie des partages sur le serveur de sauvegarde (/mnt/sauvegardes)', c: L => anyFile(nfsStore(L), 'Compta/2026/Bilan-provisoire-2026.xlsx') && anyFile(nfsStore(L), 'Commercial/Tarifs-2027.xlsx') },
      { t: 'Aucun instantané LVM laissé dans vg_data', c: L => !!H(L, 'stor01').vg.vg_data && !Object.values(H(L, 'stor01').vg.vg_data.lvs).some(l => l.snap) && evx(L, 'lv-snap') },
    ],
    hints: [
      'Lis le script : avec une variable vide, <code>rm -rf $SOURCE/$ANNEE_A_PURGER*</code> devient <code>rm -rf /srv/partages/*</code>. Filet : <code>lvcreate -s -L 200G -n lv_partages_avant vg_data/lv_partages</code> (la taille, c\'est la place réservée aux blocs qui vont changer).',
      'Après le désastre : <code>umount /srv/partages</code> puis <code>lvconvert --merge vg_data/lv_partages_avant</code>, et <code>mount /srv/partages</code>. Si l\'origine est encore montée, la fusion est reportée à la prochaine activation.',
      'Corrige avec un heredoc : <code>set -euo pipefail</code>, <code>ANNEE_A_PURGER=2024</code>, et <code>rm -rf "${SOURCE:?}/Compta/${ANNEE_A_PURGER:?}"</code>. Un nouvel instantané avant de relancer ne coûte rien ; supprime-le ensuite avec <code>lvremove -y</code>.',
      'La copie hors serveur : <code>mkdir -p /mnt/sauvegardes/stor01/partages</code> puis <code>rsync -a --info=progress2 /srv/partages/ /mnt/sauvegardes/stor01/partages/</code>. <code>lvs vg_data</code> doit finir sans ligne « swi ».',
    ],
    solution: { stor01: SOL_4 },
  },
  {
    id: 'storage-5', n: 5, title: 'Un disque SAN pour la billetterie', level: 'Avancé', mins: 35,
    routers: { stor01: {}, pg01: {} }, solOrder: ['stor01', 'pg01'], firstWindow: 't:stor01',
    brief: `<p>Jeudi 17 décembre. Tes mesures ont tranché : la base PostgreSQL 17 de la billetterie (<code>pg01</code>) n'ira pas sur le RAID 6. Elle aura un volume de <b>400 Gio sur le NVMe</b> de stor01, publié en <b>iSCSI</b> sur les deux réseaux de stockage dédiés (SAN A <code>10.20.0.0/24</code>, SAN B <code>10.21.0.0/24</code>), avec deux chemins vus par <code>pg01</code>.</p>
      <ul>
        <li><b>stor01</b> : volume <code>lv_pg</code> dans <code>vg_sys</code>, objet de stockage block <code>pg</code>, cible <code>${T_PG}</code>, LUN 0.</li>
        <li>La cible n'écoute <b>que</b> sur <code>10.20.0.10</code> et <code>10.21.0.10</code> (pas sur le LAN), n'accepte <b>que</b> l'IQN de pg01, avec authentification <b>CHAP</b> (utilisateur <code>pg01</code>, secret de 12 à 16 caractères). Configuration sauvegardée.</li>
        <li><b>pg01</b> : découverte, CHAP, connexion automatique au démarrage sur les deux portails, multipath (<code>mpatha</code>, deux chemins), XFS étiqueté <code>pgdata</code> monté sur <code>/srv/pgdata</code> et déclaré dans fstab comme un disque réseau.</li>
      </ul>`,
    objectives: [
      { t: 'stor01 : lv_pg (≥ 200 Gio) créé dans vg_sys, sur le NVMe', c: L => { const l = H(L, 'stor01').vg.vg_sys.lvs.lv_pg; return !!l && l.size >= 200 * GiB; } },
      { t: `Cible ${T_PG} : LUN 0 sur le backstore block pg (/dev/vg_sys/lv_pg), portails 10.20.0.10 et 10.21.0.10 seulement`, c: L => { const t = tpg(L, T_PG), bs = H(L, 'stor01').lio.bs.block.pg; return !!t && !!bs && /lv_pg$/.test(bs.dev) && t.luns.some(l => l.n === 0 && l.bs === 'pg') && t.portals.slice().sort().join() === '10.20.0.10:3260,10.21.0.10:3260'; } },
      { t: 'ACL réservée à l\'IQN de pg01, CHAP actif, aucune ACL générée automatiquement', c: L => { const t = tpg(L, T_PG); if (!t) return false; const a = t.acls[PG_IQN]; return Object.keys(t.acls).length === 1 && !!a && !!a.auth.userid && (a.auth.password || '').length >= 12 && t.attr.authentication === 1 && !t.attr.generate_node_acls; } },
      { t: 'Configuration LIO sauvegardée (survit au redémarrage de stor01)', c: L => { const T = H(L, 'stor01').lio; return !!tpg(L, T_PG) && T.saved === JSON.stringify({ bs: T.bs, targets: T.targets }); } },
      { t: 'pg01 : deux sessions iSCSI (SAN A et SAN B), nœuds en démarrage automatique', c: L => { const I = H(L, 'pg01').iscsi, s = I.sessions.filter(x => x.target === T_PG); const nodes = Object.values(I.nodes).filter(n => n.target === T_PG); return s.some(x => x.portal.startsWith('10.20.')) && s.some(x => x.portal.startsWith('10.21.')) && nodes.length >= 2 && nodes.every(n => n.startup === 'automatic'); } },
      { t: 'pg01 : mpatha avec deux chemins, XFS « pgdata » monté sur /srv/pgdata', c: L => { const m = mpMaps(L).find(x => x.name === 'mpatha'), mt = mounted(L, 'pg01', '/srv/pgdata'); return !!m && m.paths.length >= 2 && !!mt && mt.src === '/dev/mapper/mpatha' && L.fsx[mt.fsid] && L.fsx[mt.fsid].label === 'pgdata'; } },
      { t: 'pg01 : /srv/pgdata dans fstab par LABEL ou UUID, avec _netdev', c: L => fstab(L, 'pg01').some(e => e.dir === '/srv/pgdata' && /^(LABEL|UUID)=/.test(e.spec) && e.opts.includes('_netdev')) },
    ],
    hints: [
      'Sur stor01 : <code>lvcreate -L 400G -n lv_pg vg_sys</code>, puis <code>targetcli /backstores/block create name=pg dev=/dev/vg_sys/lv_pg</code> et <code>targetcli /iscsi create ' + T_PG + '</code>. L\'IQN de pg01 est dans son <code>/etc/iscsi/initiatorname.iscsi</code>.',
      'La création d\'une cible ajoute un portail <code>0.0.0.0:3260</code> qui écoute partout, LAN compris : supprime-le (<code>…/tpg1/portals delete 0.0.0.0 3260</code>) avant de créer <code>10.20.0.10</code> et <code>10.21.0.10</code>. Ensuite <code>…/acls create &lt;IQN&gt;</code>, <code>…/acls/&lt;IQN&gt; set auth userid=pg01 password=…</code>, <code>…/tpg1 set attribute authentication=1</code>, et <code>targetcli saveconfig</code>.',
      'Sur pg01 : <code>iscsiadm -m discovery -t sendtargets -p 10.20.0.10</code>, puis <code>iscsiadm -m node -T &lt;cible&gt; -o update -n node.session.auth.authmethod -v CHAP</code> (idem username, password, et <code>node.startup</code> = automatic), et <code>--login</code>.',
      'Deux disques identiques apparaissent (sdb, sdc) : c\'est le même LUN par deux chemins. Écris <code>/etc/multipath.conf</code> (<code>user_friendly_names yes</code>, <code>find_multipaths yes</code>), <code>systemctl restart multipathd</code>, <code>multipath -ll</code>, puis formate et monte <b>/dev/mapper/mpatha</b>, jamais sdb ; fstab avec <code>_netdev,nofail</code>.',
    ],
    solution: { stor01: SOL_5_STOR, pg01: SOL_5_PG },
  },
  {
    id: 'storage-6', n: 6, title: 'ZFS : intégrité, instantanés, réplication', level: 'Avancé', mins: 35,
    routers: { nas01: {} }, firstWindow: 't:nas01',
    brief: `<p>Le nouveau NAS du siège, <code>nas01</code> (six disques WD de 12 To), remplace l'ancien NAS de la Communication, dont les données attendent sur un disque USB monté en lecture seule sur <code>/mnt/import</code>. Au stade, <code>nas02</code> porte déjà un pool <code>backup</code> pour les réplicas.</p>
      <ul>
        <li>Crée le pool <code>tank</code> en <b>RAIDZ2</b> sur les six disques, désignés par leurs noms stables <code>/dev/disk/by-id</code>, avec <code>ashift=12</code>. Compression lz4 (ou zstd), pas d'atime.</li>
        <li>Deux jeux de données : <code>tank/partages</code> et <code>tank/video</code> (grands fichiers : enregistrements de 1 Mio), la vidéo étant plafonnée par un <b>quota</b> pour ne pas avaler le pool.</li>
        <li>Importe les données de <code>/mnt/import</code>, prends un instantané de <code>tank/partages</code> et <b>réplique-le</b> vers <code>nas02</code> (<code>backup/…</code>), puis un deuxième instantané envoyé en <b>incrémental</b>.</li>
      </ul>`,
    objectives: [
      { t: 'Pool tank en RAIDZ2 sur les six disques WD par /dev/disk/by-id, ashift=12', c: L => { const p = pool(L); return !!p && p.ashift === 12 && p.vdevs.length === 1 && p.vdevs[0].t === 'raidz2' && p.vdevs[0].disks.filter(d => !d.replacing).length === 6 && p.vdevs[0].disks.every(d => /^ata-WDC_/.test(d.id)); } },
      { t: 'Compression activée (lz4 ou zstd) et atime désactivé sur tank', c: L => { const h = H(L, 'nas01'); return !!pool(L) && /^(lz4|zstd|on)/.test(ST.zfs.prop(h, 'tank/partages', 'compression')[0] || '') && ST.zfs.prop(h, 'tank', 'atime')[0] === 'off'; } },
      { t: 'tank/video : recordsize 1M et quota défini', c: L => { const d = zds(L, 'nas01', 'tank/video'); return !!d && /^1M$/i.test(d.props.recordsize || '') && !!d.props.quota && d.props.quota !== 'none'; } },
      { t: 'Données importées : partages (Compta, Commercial) et vidéos des matchs', c: L => { const p = zds(L, 'nas01', 'tank/partages'), v = zds(L, 'nas01', 'tank/video'); return !!p && !!v && !!p.files['Commercial/Tarifs-2027.xlsx'] && !!p.files['Compta/2026/Bilan-provisoire-2026.xlsx'] && !!v.files['Matchs/2026-12-06_Aurora-Nantes_4K.mkv']; } },
      { t: 'Instantané de tank/partages répliqué sur nas02 (zfs send | zfs receive)', c: L => !!nasCopy(L) },
      { t: 'Deuxième instantané transmis en incrémental : nas02 a le dernier instantané de nas01', c: L => { const d = nasCopy(L), s = zds(L, 'nas01', 'tank/partages'); return !!d && !!s && s.snaps.length >= 2 && d.snaps.length >= 2 && lastSnap(d).guid === lastSnap(s).guid && evx(L, 'zfs-recv', e => !!e.from); } },
    ],
    hints: [
      'Les noms <code>sda</code>, <code>sdb</code>… changent d\'un démarrage à l\'autre ; <code>ls -l /dev/disk/by-id/ | grep ata-</code> donne les noms stables (modèle + numéro de série). Attention à <code>sdh</code> : c\'est le disque USB d\'import.',
      '<code>zpool create -o ashift=12 -O compression=lz4 -O atime=off -O xattr=sa -O acltype=posixacl tank raidz2 /dev/disk/by-id/ata-… (×6)</code>. Les options <code>-O</code> s\'appliquent au jeu de données racine et sont héritées.',
      '<code>zfs create tank/partages</code>, <code>zfs create -o recordsize=1M tank/video</code>, <code>zfs set quota=20T tank/video</code>. Copie avec <code>rsync -a /mnt/import/partages/ /tank/partages/</code> (le / final compte).',
      '<code>zfs snapshot tank/partages@rep-2026-12-16</code>, puis <code>zfs send tank/partages@rep-2026-12-16 | ssh nas02 zfs receive -u backup/nas01-partages</code>. Après une modification, second instantané et <code>zfs send -i @rep-2026-12-16 tank/partages@rep-2026-12-17 | ssh nas02 zfs receive -u backup/nas01-partages</code>.',
    ],
    solution: { nas01: SOL_6 },
  },
  {
    id: 'storage-7', n: 7, title: 'SRV-FICHIERS01 : LUN, MPIO, SMB et clichés', level: 'Avancé', mins: 30,
    routers: { [WIN]: {} }, firstWindow: 't:' + WIN,
    brief: `<p>Vendredi 18 décembre, 9 h. Le serveur de fichiers Windows <code>SRV-FICHIERS01</code> (Windows Server 2025) n'a plus de place. Pendant la nuit, tu as publié sur stor01 un LUN de <b>2 Tio</b> (cible <code>${T_FI}</code>, portails 10.20.0.10 et 10.21.0.10, ACL réservée à l'IQN du serveur). Il reste tout le côté Windows, en PowerShell.</p>
      <ul>
        <li>Initiateur iSCSI : service démarré <b>et</b> automatique, deux portails (un par SAN, depuis la bonne carte), deux sessions <b>persistantes</b> avec <b>MPIO</b> (la fonctionnalité Multipath-IO est installée).</li>
        <li>Un seul disque multichemin, en ligne et inscriptible, GPT, une partition <code>S:</code> en NTFS (ou ReFS) avec des unités d'allocation de <b>64 Kio</b>, étiquette <code>Partages</code>.</li>
        <li>Partage <code>Direction</code> sur <code>S:\\Direction</code> : contrôle total pour <code>AURORA\\GG-Direction</code>, rien pour « Everyone », énumération basée sur l'accès, chiffrement SMB.</li>
        <li>Clichés instantanés (VSS) sur <code>S:</code> pour les « versions précédentes », avec une zone de stockage bornée.</li>
      </ul>`,
    objectives: [
      { t: 'Service MSiSCSI démarré et en démarrage automatique', c: L => L.win.svc.MSiSCSI.status === 'Running' && /^Automatic/.test(L.win.svc.MSiSCSI.start) },
      { t: 'Deux sessions persistantes vers la cible fichiers, une par SAN, MPIO activé', c: L => { const c = L.win.conns.filter(x => x.target === T_FI); return c.some(x => x.portal.startsWith('10.20.')) && c.some(x => x.portal.startsWith('10.21.')) && c.every(x => x.mpio && x.persistent); } },
      { t: 'Un seul disque MPIO à deux chemins, en ligne, inscriptible, GPT', c: L => { const d = ST.win.disks(L).filter(x => x.bus === 'iSCSI'); return d.length === 1 && d[0].mpio && d[0].paths === 2 && d[0].online && !d[0].ro && d[0].style === 'GPT'; } },
      { t: 'Volume S: NTFS ou ReFS, unités de 64 Kio, étiquette Partages', c: L => ST.win.volumes(L).some(v => v.letter === 'S' && /^(NTFS|ReFS)$/.test(v.fs) && v.au === 65536 && v.label === 'Partages') },
      { t: 'Partage Direction : GG-Direction en contrôle total, pas d\'Everyone, ABE et chiffrement', c: L => { const s = L.win.shares.Direction; return !!s && /^S:\\Direction$/i.test(s.path) && s.abe && s.enc && (s.acc || []).some(x => /GG-Direction$/i.test(x.a) && x.right === 'Full' && x.type === 'Allow') && !(s.acc || []).some(x => /^(Everyone|Tout le monde)$/i.test(x.a)); } },
      { t: 'VSS : zone de stockage bornée sur S: et au moins un cliché', c: L => L.win.vss.storage.some(x => x.for === 'S' && x.max !== 'UNBOUNDED') && L.win.vss.shadows.some(x => x.for === 'S') },
    ],
    hints: [
      '<code>Get-Service MSiSCSI</code> : arrêté et en manuel. <code>Set-Service -Name MSiSCSI -StartupType Automatic</code> puis <code>Start-Service MSiSCSI</code>. <code>Get-MSDSMAutomaticClaimSettings</code> confirme que MPIO réclame les disques iSCSI.',
      'Un portail par SAN, depuis la carte du même réseau : <code>New-IscsiTargetPortal -TargetPortalAddress 10.20.0.10 -InitiatorPortalAddress 10.20.0.21</code> (puis 10.21.0.10 / 10.21.0.21). <code>Get-IscsiTarget</code> liste la cible découverte.',
      '<code>Connect-IscsiTarget -NodeAddress ' + T_FI + ' -TargetPortalAddress 10.20.0.10 -InitiatorPortalAddress 10.20.0.21 -IsMultipathEnabled $true -IsPersistent $true</code>, puis la même chose par SAN B. Sans MPIO, Windows verrait deux disques.',
      'Le disque arrive hors ligne et en lecture seule (politique SAN) : <code>Set-Disk -Number 1 -IsOffline $false</code>, <code>-IsReadOnly $false</code>, <code>Initialize-Disk</code>, <code>New-Partition -UseMaximumSize -DriveLetter S</code>, <code>Format-Volume … -AllocationUnitSize 65536</code>. Puis <code>New-SmbShare … -FullAccess \'AURORA\\GG-Direction\' -FolderEnumerationMode AccessBased -EncryptData $true</code> et <code>vssadmin add shadowstorage /for=S: /on=S: /maxsize=10%</code>.',
    ],
    solution: { [WIN]: SOL_7 },
  },
  {
    id: 'storage-8', n: 8, title: 'Veille de match : trois pannes, une soirée', level: 'Avancé', mins: 45,
    routers: { stor01: {}, nas01: {}, pg01: {} }, solOrder: ['stor01', 'nas01', 'pg01'], firstWindow: 't:stor01',
    brief: `<p>Vendredi 18 décembre, 21 h 40. Demain, Aurora reçoit Bordeaux à guichets fermés. Centreon s'allume en rouge, Léa du Service Desk transfère un appel de Thomas, et la billetterie signale des lenteurs.</p>
      <ul>
        <li><b>stor01</b> : <code>md0</code> a perdu un disque cet après-midi. Le technicien a inséré un disque neuf dans la baie 8. Sors le disque mort proprement et lance la reconstruction. <code>/srv/partages</code> est plein à 97 % : donne-lui de l'air (2 Tio) sans couper le service.</li>
        <li><b>nas01</b> : un disque du pool <code>tank</code> est en faute ; un disque de remplacement est en place. Remplace-le dans le pool.</li>
        <li><b>nas01</b> : Thomas a supprimé hier <code>Commercial/Tarifs-2027.xlsx</code>. Restaure <b>ce fichier</b> depuis l'instantané de la nuit, sans perdre le compte rendu du CODIR déposé ce matin.</li>
        <li><b>pg01</b> : un des deux chemins iSCSI est tombé (et ne reviendrait pas au prochain démarrage). Rétablis-le.</li>
      </ul>`,
    objectives: [
      { t: 'md0 : sdd retiré, sdh intégré, plus aucun membre en faute (reconstruction lancée)', c: L => { const m = md0(L); return !!m && !m.members.some(x => x.st === 'faulty') && m.members.some(x => x.dev === 'sdh' && (x.st === 'rebuild' || x.st === 'active')) && !m.members.some(x => x.dev === 'sdd' && x.st !== 'removed'); } },
      { t: 'Disque sdd sorti proprement du système (prêt pour la RMA)', c: L => !H(L, 'stor01').disks.sdd.present },
      { t: '/srv/partages agrandi à chaud : occupation sous 85 %', c: L => { const f = fsOfLv(L, 'stor01', 'vg_data', 'lv_partages'); return !!f && f.used / f.size < 0.85 && !!mounted(L, 'stor01', '/srv/partages'); } },
      { t: 'tank : disque en faute remplacé par sdg (resilver lancé ou terminé)', c: L => { const p = pool(L); if (!p) return false; const ds = p.vdevs[0].disks; return ds.some(d => d.dev === 'sdg' && !d.replacedBy) && !ds.some(d => d.st === 'FAULTED' && !d.replacedBy); } },
      { t: 'Tarifs-2027.xlsx restauré dans tank/partages, CODIR du 17/12 conservé', c: L => { const d = zds(L, 'nas01', 'tank/partages'); return !!d && !!d.files['Commercial/Tarifs-2027.xlsx'] && /Tarifs abonnements 2027/.test(d.files['Commercial/Tarifs-2027.xlsx'].c || '') && !!d.files['Direction/CODIR-2026-12-17.docx']; } },
      { t: 'pg01 : deux sessions et deux chemins actifs, les deux nœuds en démarrage automatique', c: L => { const I = H(L, 'pg01').iscsi, m = mpMaps(L).find(x => x.name === 'mpatha'); return I.sessions.filter(s => s.target === T_PG).length >= 2 && !!m && m.paths.length >= 2 && Object.values(I.nodes).filter(n => n.target === T_PG).every(n => n.startup === 'automatic'); } },
    ],
    hints: [
      'stor01 : <code>cat /proc/mdstat</code> montre <code>sdd[3](F)</code>. <code>mdadm /dev/md0 --remove /dev/sdd</code>, puis <code>echo 1 &gt; /sys/block/sdd/device/delete</code> avant de débrocher, et <code>mdadm /dev/md0 --add /dev/sdh</code> (vérifie d\'abord avec <code>wipefs /dev/sdh</code> qu\'il est vierge).',
      'Place : <code>vgs vg_data</code> montre l\'espace libre ; <code>lvextend -r -L +2T vg_data/lv_partages</code> agrandit le volume et le XFS monté, sans coupure.',
      'nas01 : <code>zpool status -x</code> nomme le disque en faute. <code>ls -l /dev/disk/by-id/ | grep sdg</code> donne le nom stable du disque neuf, puis <code>zpool replace tank &lt;ancien&gt; /dev/disk/by-id/&lt;nouveau&gt;</code>. Pour le fichier : <code>zfs diff</code> sur l\'instantané de la nuit, puis copie depuis <code>/tank/partages/.zfs/snapshot/&lt;instantané&gt;/</code>. Un <code>zfs rollback</code> effacerait le CODIR du matin.',
      'pg01 : <code>iscsiadm -m session</code> et <code>multipath -ll</code> montrent un seul chemin. Repasse le nœud du portail 10.21.0.10 en <code>node.startup automatic</code> (<code>-o update</code>) puis <code>iscsiadm -m node -T &lt;cible&gt; -p 10.21.0.10 --login</code>.',
    ],
    solution: { stor01: SOL_8_STOR, nas01: SOL_8_NAS, pg01: SOL_8_PG },
  },
];
ST.labs = G.LABS; // gardé pour createLab (rejeu des missions précédentes) : app/loader.js supprime G.LABS
})(typeof window !== 'undefined' ? window : globalThis);
