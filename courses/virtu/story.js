/* Uptime · Virtualisation — récit, chapitres, scènes et cartes de révision (G.CHAPTERS, G.COURSE).
   Règle d'or : une notion n'est jamais évaluée avant d'avoir été montrée. Les questions d'intuition posées avant
   l'explication portent try: true (pari sans pénalité). */
(function (G) {
'use strict';
const VZ = G.VZ;
G.COURSE = {
  termBanner: 'bash 5.2 / PowerShell 5.1 · « help » liste les commandes de l\'hôte, Tab complète, ↑ ↓ historique.',
  ach: [
    ['virtu-inventaire', 'État des lieux', 'Photographier proprement la source VMware avec govc (mission 1)'],
    ['virtu-proxmox', 'Premier cluster', 'Créer stockage, VM et conteneur sur Proxmox VE 9 en ligne de commande (mission 2)'],
    ['virtu-hyperv', 'Windows chez lui', 'Remettre SRV-RDS01 en service sur Hyper-V 2025 (mission 3)'],
    ['virtu-capacite', 'N+1', 'Faire tenir la production dans un cluster qui survit à la perte d\'un nœud (mission 4)'],
    ['virtu-migration', 'Grand déménagement', 'Migrer une VM Linux UEFI et une VM Windows de VMware vers Proxmox (mission 5)'],
    ['virtu-ha', 'Rien ne tombe', 'HA par règles, anti-affinité et sauvegarde cohérente (mission 6)'],
    ['virtu-replica', 'Le stade en secours', 'Migration à chaud sans stockage partagé et Hyper-V Replica testé (mission 7)'],
    ['virtu-bascule', 'Nuit blanche', 'Basculer l\'ERP sous contrainte, nœud en panne compris (mission 8)'],
  ],
  missionAch: { 'virtu-1': 'virtu-inventaire', 'virtu-2': 'virtu-proxmox', 'virtu-3': 'virtu-hyperv', 'virtu-4': 'virtu-capacite', 'virtu-5': 'virtu-migration', 'virtu-6': 'virtu-ha', 'virtu-7': 'virtu-replica', 'virtu-8': 'virtu-bascule' },
};
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, x = {}) => ({ k: 'quiz', q, o, a, e, ...x });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const term = (t, b, opts) => game('vzTerm', t, b, opts);
const mission = (n, t, b) => ({ k: 'mission', lab: 'virtu-' + n, t, b });
const recap = pts => ({ k: 'recap', pts });
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cfg = s => `<pre class="cfgx">${esc(s)}</pre>`;
const evx = (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e)));
const hist = (S, re) => !!S && (S.hist || []).some(h => re.test(h));
const ch = (n, title, mins, pitch, learn, scenes, cards) => ({ id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n, title, mins, pitch, learn, scenes, cards });

G.CHAPTERS = [
// =================================================================================== 0
ch(0, 'La lettre de Broadcom', 9,
  'Le devis de renouvellement VMware arrive : trois fois et demie le budget. Aurora a onze semaines pour choisir et migrer.',
  ['Pourquoi le marché de la virtualisation a basculé depuis 2024', 'Les plateformes crédibles en 2026 pour une PME de 400 personnes', 'La feuille de route du cours et les trois terminaux'],
  [
    say('Lundi 11 janvier 2027, 9 h', `<p>Karim pose une feuille sur ton bureau. C'est le devis de renouvellement de VMware : <b>vSphere Foundation</b>, abonnement de trois ans, <b>96 cœurs</b>. Le montant fait trois fois et demie ce qu'Aurora payait en support pour ses licences perpétuelles vSphere Enterprise Plus.</p><p>« Le support de nos licences s'arrête le <b>31 mars</b>. Je ne signerai pas ça sans avoir regardé ailleurs. Tu as onze semaines : tu compares, tu me fais une recommandation chiffrée, et si on part, on part avant la fin mars. »</p><p>Trois ESXi, un vCenter, une douzaine de VM de production, dont l'ERP, la base PostgreSQL de la billetterie et le serveur de bureau à distance de la comptabilité. Tu deviens le responsable de ce chantier.</p>`),
    game('vzHost', 'Un serveur, plusieurs machines', 'Démarre des machines virtuelles sur esx01, un des trois serveurs d\'Aurora, jusqu\'à ce qu\'il refuse.'),
    say('Ce que tu viens de manipuler', `<div class="idgrid"><div><b>Machine virtuelle (VM)</b><span>Un ordinateur simulé : srv-erp01 a son système, ses programmes, son adresse IP, mais pas de matériel à lui.</span></div><div><b>Hyperviseur</b><span>Le logiciel installé sur le serveur physique qui fait tourner les VM et partage le matériel entre elles. Chez Aurora : <b>ESXi</b>, de VMware.</span></div><div><b>vCPU, mémoire, disque virtuel</b><span>Ce que chaque VM reçoit : des processeurs virtuels qui se partagent les <b>cœurs</b> réels, de la mémoire réservée, et un disque qui n'est qu'un gros fichier.</span></div></div><p>Un serveur physique compte ses processeurs (ou <i>sockets</i>) et leurs cœurs : esx01 a 2 processeurs de 16 cœurs, soit 32 cœurs. Retiens ce vocabulaire : c'est lui qu'on facture.</p>`),
    quiz('Avant d\'aller plus loin : à ton avis, qu\'est-ce qui fait exploser la facture ?', [
      'Le passage d\'une licence perpétuelle par processeur à un abonnement par cœur, avec des minimums et des offres groupées',
      'Une hausse du prix de la licence perpétuelle par processeur, que l\'éditeur répercute chaque année sur le support',
      'L\'ajout de nouveaux serveurs chez Aurora depuis le dernier renouvellement, qui augmente le nombre de licences',
    ], 0, 'Depuis le rachat de VMware par Broadcom (novembre 2023), les licences perpétuelles ne sont plus vendues : tout passe en <b>abonnement par cœur</b>, avec un minimum de 16 cœurs facturés par processeur et, depuis avril 2025, un minimum de 72 cœurs par commande. Les produits ont été regroupés dans des offres larges (VMware Cloud Foundation, vSphere Foundation). Aurora n\'a pas ajouté de serveur, et il n\'y a plus de prix perpétuel à augmenter : le changement est de <b>modèle</b>, pas de tarif.', { try: true }),
    say('Ce qui a changé depuis 2023', `<div class="idgrid"><div><b>Fin du perpétuel</b><span>Plus de licence achetée une fois avec un support annuel : un abonnement de 1, 3 ou 5 ans, sans lequel le logiciel n'a plus de droit d'usage.</span></div><div><b>Facturation par cœur</b><span>Minimum 16 cœurs par processeur, même si le processeur en a 12. Minimum 72 cœurs par commande depuis avril 2025.</span></div><div><b>Offres regroupées</b><span>VMware Cloud Foundation (VCF) pour les grands comptes, vSphere Foundation (VVF) en dessous. Des fonctions qu'Aurora n'utilise pas sont incluses… et payées.</span></div><div><b>Partenaires réduits</b><span>Le programme partenaire a été resserré : Ondalis, notre intégrateur, n'est plus revendeur VMware.</span></div></div><p>Pour beaucoup d'entreprises de la taille d'Aurora, le coût a été multiplié par deux à cinq. Ce n'est pas un problème technique : vSphere reste un excellent produit. C'est un problème de <b>coût et de dépendance</b> à un fournisseur, donc une décision d'infrastructure.</p>`),
    say('Le paysage en 2026', `<p>Quatre familles reviennent dans toutes les études de sortie de VMware :</p><ul><li><b>Proxmox VE 9</b> (août 2025, base Debian 13) : KVM et conteneurs LXC, cluster, Ceph et sauvegarde intégrés, logiciel libre (AGPLv3) avec abonnement de support par processeur.</li><li><b>Hyper-V sur Windows Server 2025</b> : inclus dans la licence Windows Server, naturel pour les charges Windows, avec le clustering de basculement Microsoft.</li><li><b>Nutanix AHV</b> : hyperconvergé, très intégré, console Prism, outil de migration Nutanix Move ; licence par cœur et matériel certifié.</li><li>Plus à la marge : <b>XCP-ng</b> (Xen, Vates), <b>OpenShift Virtualization</b> (KubeVirt) pour qui vit déjà dans Kubernetes.</li></ul><p>Le cours suit le choix qu'Aurora va finir par faire, mais tu manipuleras les trois mondes : la source VMware, Proxmox et Hyper-V.</p>`),
    say('Trois couches, trois rôles', `<p>Chez Aurora aujourd'hui :</p><ol class="must"><li><b>L'hyperviseur</b> tourne sur <b>chaque</b> serveur et y fait vivre les VM : ESXi sur esx01, esx02 et esx03.</li><li><b>La couche de gestion</b> pilote <b>plusieurs</b> serveurs comme un seul ensemble, un <b>cluster</b> : vCenter connaît les trois ESXi, peut déplacer une VM de l'un à l'autre et relancer ailleurs celles d'un serveur en panne.</li><li><b>Le stockage</b> doit être vu par tous les serveurs : Aurora utilise une baie SAN. L'autre voie, le <b>stockage distribué</b>, assemble les disques internes de tous les serveurs en un seul espace partagé, recopié sur plusieurs serveurs.</li></ol><p>Chaque éditeur a sa brique pour chaque couche : à toi de les ranger.</p>`),
    game('sort', 'Qui fait quoi ?', 'Range chaque brique : est-ce un hyperviseur, une couche de gestion ou un stockage distribué ?', { cats: ['Hyperviseur', 'Gestion et orchestration', 'Stockage distribué'], items: [
      ['ESXi', 0, 'ESXi est l\'hyperviseur de type 1 de VMware, installé directement sur le serveur.'],
      ['vCenter Server', 1, 'vCenter pilote plusieurs ESXi : cluster, vMotion, HA, droits. Sans lui, pas de cluster.'],
      ['KVM', 0, 'KVM est le module du noyau Linux qui en fait un hyperviseur ; QEMU fournit le matériel virtuel.'],
      ['Hyper-V', 0, 'Hyper-V est l\'hyperviseur de Microsoft ; Windows devient la partition parente.'],
      ['Prism', 1, 'Prism est la console de gestion de Nutanix (Prism Element par cluster, Prism Central au-dessus).'],
      ['Ceph', 2, 'Ceph répartit des blocs répliqués sur les disques de tous les nœuds : Proxmox l\'intègre nativement.'],
      ['vSAN', 2, 'vSAN est le stockage distribué de VMware, construit sur les disques des ESXi.'],
      ['Gestionnaire du cluster de basculement', 1, 'L\'outil Windows qui orchestre un cluster Hyper-V (rôles, volumes partagés, bascule).'],
    ] }),
    say('Ta feuille de route', `<p>Onze chapitres, huit missions, trois terminaux réels :</p><ul><li><code>adm-ql01</code> : ton poste Debian, avec <b>govc</b>, la CLI officielle de vSphere, pour inventorier et exporter la source ;</li><li><code>pve01</code> : un nœud du cluster <b>Proxmox VE 9.1</b> <code>aurora-pve</code>, en root : <code>qm</code>, <code>pct</code>, <code>pvesm</code>, <code>pvesh</code>, <code>ha-manager</code>, <code>vzdump</code> ;</li><li><code>HV01</code> : <b>Windows PowerShell 5.1</b> sur Windows Server 2025, module Hyper-V.</li></ul><p>Dans chaque mission, les objectifs vérifient l'état réel : une VM qui démarre vraiment, une MAC conservée, un cluster qui survit à une panne. Pas un mot-clé tapé.</p>`),
    term('Premier contact avec le vCenter', 'Sur adm-ql01, charge la configuration de govc puis interroge le vCenter.', { host: 'adm-ql01', n: 1, goal: 'Obtenir la fiche « govc about » du vCenter', example: 'source ~/.govc.env\ngovc about', tip: 'govc lit ses paramètres dans des variables GOVC_* : le fichier ~/.govc.env les définit, « source » les charge dans ton shell.', win: 'vCenter 8.0.3 répond, et la connexion a vérifié son certificat grâce à la CA interne d\'Aurora.', check: L => evx(L, 'govc', e => e.sub === 'about') }),
    recap(['Broadcom a remplacé le perpétuel par un abonnement par cœur avec minimums (16 par processeur, 72 par commande)', 'Le problème est de coût et de dépendance fournisseur, pas de qualité technique', 'Candidats crédibles en 2026 : Proxmox VE 9, Hyper-V 2025, Nutanix AHV', 'Le cours se pratique sur govc, le shell Proxmox et PowerShell Hyper-V']),
  ],
  [
    ['Depuis quand VMware ne vend-il plus de licences perpétuelles ?', 'Depuis le rachat par Broadcom (finalisé en novembre 2023) : tout passe en abonnement.'],
    ['Quel minimum de cœurs Broadcom facture-t-il par processeur ?', '16 cœurs par processeur, même si le processeur en a moins.'],
    ['Quel minimum de commande s\'applique depuis avril 2025 ?', '72 cœurs par commande.'],
    ['Sur quelle distribution repose Proxmox VE 9 ?', 'Debian 13 « trixie » (version sortie en août 2025).'],
    ['Que fournit vCenter par rapport à un ESXi seul ?', 'La gestion centralisée : cluster, vMotion, HA, DRS, droits et inventaire de plusieurs hôtes.'],
  ]),

// =================================================================================== 1
ch(1, 'Ce que fait vraiment un hyperviseur', 14,
  'Avant de comparer des produits, comprendre ce qu\'ils font tous : partager CPU, mémoire, disques et réseau entre des machines qui se croient seules.',
  ['Distinguer hyperviseur de type 1 et de type 2', 'Rôle des extensions matérielles (VT-x, AMD-V, EPT, IOMMU)', 'Pourquoi les périphériques paravirtualisés exigent des pilotes', 'Ballooning, KSM et mémoire dynamique : ce qu\'ils permettent et ce qu\'ils ne garantissent pas'],
  [
    say('Type 1, type 2… et les cas qui brouillent la frontière', `<p>Un hyperviseur de <b>type 2</b> tourne comme une application sur un système existant (VirtualBox sur un poste). Un hyperviseur de <b>type 1</b> s'exécute directement sur le matériel : c'est le cas de tous ceux qu'on met en production.</p><div class="duo"><div><h4>ESXi</h4><p>Le VMkernel de VMware démarre sur le serveur ; il n'y a pas de système « hôte » généraliste.</p></div><div><h4>KVM (Proxmox, Nutanix AHV)</h4><p>Un module du noyau Linux transforme Linux lui-même en hyperviseur. QEMU fournit le matériel virtuel de chaque VM, qui est un simple processus.</p></div></div><p><b>Hyper-V</b> est subtil : quand on installe le rôle, l'hyperviseur démarre <b>en premier</b>, puis charge Windows dans une partition privilégiée, la <b>partition parente</b>, qui gère les pilotes et les VM (partitions enfants). Windows Server n'est donc plus « sous » Hyper-V ni « au-dessus » : c'est une VM avec des droits particuliers.</p>`),
    quiz('Sur HV01, une fois le rôle Hyper-V installé et le serveur redémarré, que se passe-t-il au démarrage ?', [
      'Windows Server démarre normalement, puis lance Hyper-V comme un service applicatif qui émule le matériel des VM',
      'Windows Server démarre, puis bascule les VM dans un mode d\'émulation logicielle complète du processeur',
      'L\'hyperviseur démarre d\'abord, puis charge Windows Server dans la partition parente qui gère les VM',
    ], 2, 'Hyper-V est un hyperviseur de type 1 : il prend la main en premier et Windows Server devient la <b>partition parente</b>. Le décrire comme un service applicatif, c\'est le confondre avec un type 2 (VirtualBox) ; quant à l\'émulation complète du processeur, aucun hyperviseur de production ne s\'en sert : les instructions des VM s\'exécutent directement sur le CPU grâce aux extensions matérielles.'),
    say('Les extensions matérielles', `<p>La virtualisation moderne repose sur le processeur :</p><ul><li><b>Intel VT-x / AMD-V</b> : un mode d'exécution dédié aux invités, qui rend la main à l'hyperviseur seulement quand c'est nécessaire.</li><li><b>EPT / NPT</b> (la « SLAT ») : le processeur traduit lui-même les adresses mémoire de l'invité vers la mémoire physique, au lieu de tables fantômes maintenues par logiciel.</li><li><b>IOMMU</b> (Intel VT-d, AMD-Vi) : isole les accès DMA des périphériques, condition pour confier une carte (GPU, carte réseau) directement à une VM (<i>passthrough</i>).</li></ul><p>Sur un serveur, ces fonctions s'activent dans le BIOS. Un nœud où elles sont désactivées démarre quand même… et chaque VM refuse de démarrer avec <code>KVM virtualisation configured, but not available</code>.</p>`),
    term('Vérifier un nœud', 'Sur pve01, affiche les caractéristiques du processeur et repère la ligne de virtualisation.', { host: 'pve01', n: 2, goal: 'Afficher la description du processeur de pve01', example: 'lscpu', tip: 'La commande lscpu décrit sockets, cœurs, threads, NUMA et extensions de virtualisation.', win: 'AMD-V est présent, 2 sockets de 16 cœurs, 2 nœuds NUMA : retiens ces chiffres, ils serviront au plan de capacité.', check: (L, api, S) => hist(S, /^lscpu/) }),
    say('Matériel émulé ou paravirtualisé', `<p>Une VM a besoin de disques et de cartes réseau. L'hyperviseur peut les <b>émuler</b> (imiter un vrai contrôleur connu de tous les systèmes) ou les <b>paravirtualiser</b> (un périphérique conçu pour la virtualisation, bien plus rapide, mais qui exige un pilote dans l'invité).</p><div class="idgrid"><div><b>Émulés</b><span>IDE, SATA (AHCI), LSI 53C895A, cartes Intel e1000 / e1000e : universels, lents.</span></div><div><b>VMware</b><span>pvscsi (disques) et vmxnet3 (réseau), pilotes fournis par les VMware Tools.</span></div><div><b>KVM / Proxmox</b><span>VirtIO : virtio-scsi, virtio-blk, virtio-net. Inclus dans le noyau Linux ; pilotes <code>virtio-win</code> à installer sous Windows.</span></div><div><b>Hyper-V</b><span>Périphériques « synthétiques » sur le bus VMBus, pilotes intégrés à Windows et à Linux.</span></div></div><p>Conséquence directe pour une migration : un Windows qui démarrait sur pvscsi n'a <b>aucun pilote</b> pour virtio-scsi. Il s'arrête au démarrage sur l'écran bleu <code>INACCESSIBLE_BOOT_DEVICE</code> (0x7B).</p>`),
    game('match', 'Chaque périphérique à sa place', 'Associe chaque périphérique virtuel à sa description.', { pairs: [
      ['virtio-scsi', 'Contrôleur disque paravirtualisé de KVM, pilote vioscsi sous Windows'],
      ['pvscsi', 'Contrôleur disque paravirtualisé de VMware'],
      ['vmxnet3', 'Carte réseau paravirtualisée de VMware'],
      ['Carte synthétique VMBus', 'Carte réseau paravirtualisée de Hyper-V'],
      ['e1000e', 'Carte Intel émulée, reconnue par presque tous les systèmes'],
      ['SATA (AHCI)', 'Disque émulé que Windows sait lire sans pilote ajouté'],
    ] }),
    quiz('Ondalis migre un Windows Server 2019 de VMware vers KVM en rattachant son disque sur virtio-scsi. La VM s\'arrête sur INACCESSIBLE_BOOT_DEVICE. Quelle est la cause la plus probable ?', [
      'Windows n\'a pas de pilote pour le nouveau contrôleur de disque : il ne voit plus son volume système',
      'L\'activation Windows a détecté un changement de matériel et bloque le démarrage du système',
      'Le type de processeur virtuel n\'expose pas les instructions attendues par le noyau de Windows',
    ], 0, 'Le code 0x7B signifie précisément que le noyau ne peut plus lire le disque de démarrage : il manque le pilote du contrôleur (vioscsi). Un problème d\'activation ne bloque jamais le démarrage, il affiche un avertissement une fois la session ouverte. Un type de CPU trop pauvre provoque d\'autres erreurs (instruction non prise en charge), pas une perte du disque.'),
    say('Le firmware : BIOS ou UEFI', `<p>Avant le système, un petit programme démarre la machine : le <b>firmware</b>. Il cherche un disque amorçable et lui passe la main. Deux familles, avec chacune sa façon d'organiser le disque :</p><div class="duo"><div><h4>BIOS (ancien)</h4><p>Lit un disque partitionné en <b>MBR</b> (l'ancien format de table de partitions). Sous Proxmox : <b>SeaBIOS</b>, le firmware par défaut.</p></div><div><h4>UEFI (moderne)</h4><p>Lit un disque partitionné en <b>GPT</b> qui contient une petite <b>partition système EFI</b> ; permet le <i>Secure Boot</i>. Sous Proxmox : <b>OVMF</b>.</p></div></div><p>Une VM a aussi un firmware virtuel. S'il ne correspond pas au disque, elle ne trouve rien à démarrer.</p>`),
    game('sort', 'BIOS ou UEFI ?', 'Range chaque élément du côté du firmware qui va avec.', { cats: ['BIOS', 'UEFI'], items: [
      ['Table de partitions MBR', 0, 'Le BIOS lit le premier secteur du disque, où se trouve la table MBR.'],
      ['Table de partitions GPT', 1, 'GPT va avec UEFI, qui cherche la partition système EFI.'],
      ['Partition système EFI', 1, 'Elle contient le chargeur de démarrage que l\'UEFI exécute.'],
      ['Secure Boot', 1, 'La vérification de signature du chargeur de démarrage est une fonction UEFI.'],
      ['SeaBIOS (Proxmox)', 0, 'Le firmware par défaut des VM Proxmox est un BIOS.'],
      ['OVMF (Proxmox)', 1, 'OVMF est le firmware UEFI des VM KVM : il faut le choisir pour un disque GPT/EFI.'],
    ] }),
    say('Mémoire et processeur partagés', `<p>Une VM de 16 Gio n'utilise pas forcément 16 Gio. Les hyperviseurs proposent des mécanismes pour récupérer la mémoire inutilisée :</p><ul><li><b>Ballooning</b> (VMware, KVM) : un pilote dans l'invité « gonfle » un ballon de mémoire qu'il rend à l'hôte. Il faut l'invité coopératif, et c'est lent.</li><li><b>KSM</b> (KVM) : fusion des pages mémoire identiques entre VM. Utile avec beaucoup de VM semblables, coûteux en CPU.</li><li><b>Mémoire dynamique</b> (Hyper-V) : minimum, démarrage, maximum et tampon par VM, ajustés en continu.</li></ul><p>Ces mécanismes donnent de la <b>marge</b>, jamais une garantie : quand toutes les VM ont besoin de leur mémoire en même temps (redémarrage après panne, par exemple), l'hôte finit par échanger sur disque ou par tuer des processus. Côté CPU, c'est l'inverse : partager des cœurs entre plusieurs vCPU est normal ; on surveille le temps d'attente (<i>CPU ready</i> sous VMware, <i>steal</i> sous Linux).</p>`),
    quiz('Sur un hôte KVM saturé, quelle affirmation sur le ballooning est juste ?', [
      'Il garantit à chaque VM sa mémoire maximale tant que KSM est activé sur l\'hôte en parallèle',
      'Il reprend de la mémoire à un invité coopératif, mais ne protège pas d\'un pic simultané de toutes les VM',
      'Il remplace avantageusement le dimensionnement : on peut allouer deux fois la mémoire physique sans risque',
    ], 1, 'Le ballon ne fait que demander à l\'invité de rendre de la mémoire qu\'il n\'utilise pas ; si toutes les VM en ont besoin en même temps, il n\'y a plus rien à rendre. KSM ne « garantit » rien non plus : il fusionne des pages identiques quand il en trouve. Et allouer deux fois la mémoire physique est exactement la situation qui finit en échange disque ou en processus tués.'),
    recap(['Type 1 : l\'hyperviseur s\'exécute sur le matériel ; Hyper-V fait de Windows une partition parente', 'VT-x/AMD-V, EPT/NPT et IOMMU sont indispensables, à activer dans le BIOS', 'Périphériques paravirtualisés = performance, mais pilote obligatoire dans l\'invité', 'Ballooning, KSM, mémoire dynamique : de la marge, pas une garantie']),
  ],
  [
    ['Qu\'est-ce qu\'un hyperviseur de type 1 ?', 'Un hyperviseur qui s\'exécute directement sur le matériel (ESXi, KVM, Hyper-V), par opposition au type 2 qui tourne sur un système hôte.'],
    ['Que devient Windows Server quand on installe Hyper-V ?', 'La partition parente : une VM privilégiée qui gère les pilotes et les autres VM.'],
    ['À quoi sert l\'IOMMU (VT-d, AMD-Vi) ?', 'À isoler les accès DMA des périphériques, condition pour confier une carte physique à une VM (passthrough).'],
    ['Que signifie l\'écran bleu 0x7B INACCESSIBLE_BOOT_DEVICE après une migration ?', 'Windows n\'a pas de pilote pour le contrôleur où se trouve maintenant son disque système.'],
    ['Quel est l\'équivalent KVM de pvscsi et vmxnet3 ?', 'VirtIO : virtio-scsi pour les disques, virtio-net pour le réseau.'],
    ['Le ballooning garantit-il la mémoire des VM ?', 'Non : il récupère la mémoire inutilisée d\'invités coopératifs, inefficace si toutes les VM en ont besoin en même temps.'],
  ]),

// =================================================================================== 2
ch(2, 'Photographier l\'existant VMware', 30,
  'On ne migre bien que ce qu\'on connaît : inventaire, licences, snapshots oubliés, ISO montées. Tout passe par govc.',
  ['Se connecter au vCenter avec govc sans désactiver TLS', 'Inventorier VM, hôtes et licences en ligne de commande', 'Pourquoi un snapshot n\'est pas une sauvegarde', 'Ce qu\'un inventaire de migration doit contenir'],
  [
    game('vzClust', 'Déplacer et survivre', 'Joue avec le cluster CL-PROD d\'Aurora : déplace une VM en marche, puis provoque une panne.'),
    say('Le vocabulaire vSphere', `<p>Avant d'en partir, il faut parler la langue de VMware :</p><div class="idgrid"><div><b>Datacenter</b><span>Le conteneur racine de l'inventaire : <code>DC-AURORA</code>.</span></div><div><b>Cluster</b><span><code>CL-PROD</code> regroupe les 3 ESXi : HA (la <b>haute disponibilité</b> que tu viens de voir : redémarrage après panne) et DRS (équilibrage automatique).</span></div><div><b>vMotion</b><span>La <b>migration à chaud</b> d'une VM d'un hôte à l'autre, sans l'arrêter ; Storage vMotion déplace ses disques.</span></div><div><b>Datastore</b><span><code>DS-SAN01</code> : un volume VMFS sur la baie SAN, partagé par les trois hôtes.</span></div></div><p>Chaque objet a un <b>chemin d'inventaire</b> : <code>/DC-AURORA/vm/Production/srv-erp01</code>, <code>/DC-AURORA/host/CL-PROD/esx01.aurora.local</code>. govc les utilise partout.</p>`),
    say('govc sans compromis sur la sécurité', `<p><b>govc</b> est la CLI du projet open source govmomi, maintenu par VMware. Il parle au vCenter en HTTPS : le vCenter présente un <b>certificat</b>, sa carte d'identité, signé par une <b>autorité de certification</b> (CA). govc ne lui fait confiance que s'il connaît cette CA. Il se configure par variables d'environnement :</p>${cfg('export GOVC_URL=https://vcsa.aurora.local/sdk\nexport GOVC_USERNAME=svc-migration@vsphere.local\nexport GOVC_PASSWORD="$(cat ~/.config/govc/secret)"\nexport GOVC_TLS_CA_CERTS=/usr/local/share/ca-certificates/aurora-root-ca.crt')}<p>Deux réflexes d'administrateur :</p><ol class="must"><li>Un <b>compte de service</b> dédié avec le rôle minimal (lecture, export, alimentation des VM), pas <code>administrator@vsphere.local</code>.</li><li>La vérification TLS reste active : on donne à govc la CA interne d'Aurora (<code>GOVC_TLS_CA_CERTS</code>) au lieu du tentant <code>GOVC_INSECURE=1</code>, qui accepterait n'importe quel serveur se faisant passer pour le vCenter… et recevrait le mot de passe.</li></ol>`),
    quiz('govc renvoie « x509: certificate signed by unknown authority ». Quelle est la bonne réponse d\'un responsable d\'infrastructure ?', [
      'Positionner GOVC_INSECURE=1 le temps de la migration, puis le retirer une fois les exports terminés',
      'Remplacer le certificat du vCenter par un certificat auto-signé généré sur le poste d\'administration',
      'Fournir à govc la CA interne qui a signé le certificat du vCenter avec GOVC_TLS_CA_CERTS',
    ], 2, 'Le certificat du vCenter est émis par la PKI d\'Aurora : il suffit d\'indiquer cette CA à govc. Le mode « insecure », même « temporaire », envoie les identifiants du compte de service à quiconque intercepte la connexion pendant des semaines de migration. Un certificat auto-signé ne résout rien : le poste ne lui ferait pas davantage confiance, et tous les autres clients du vCenter casseraient.'),
    term('Combien de VM ?', 'Charge ~/.govc.env puis liste toutes les machines virtuelles de l\'inventaire.', { host: 'adm-ql01', n: 1, goal: 'Lister toutes les VM du vCenter avec govc find', example: 'source ~/.govc.env\ngovc find / -type m', tip: 'govc find accepte un type : m pour VirtualMachine, h pour HostSystem, s pour Datastore.', win: 'Douze VM, réparties en cinq dossiers. La sixième colonne de ton futur tableur peut commencer.', check: L => evx(L, 'govc-find', e => e.type === 'm') }),
    term('Quelles licences ?', 'Toujours sur adm-ql01 : affiche les licences vSphere installées dans le vCenter.', { host: 'adm-ql01', n: 1, goal: 'Lister les licences du vCenter avec govc', example: 'source ~/.govc.env\ngovc license.ls', tip: 'Les sous-commandes govc suivent le schéma objet.action : license.ls liste (ls) les licences.', win: 'Clés, produit, cœurs ou processeurs utilisés sur le total : la base du chiffrage que Karim attend.', check: L => evx(L, 'govc-license') }),
    game('vzSnap', 'Un instantané qui traîne', 'Avant de faire le ménage dans les snapshots d\'Aurora, vois comment un instantané vit et grossit.'),
    say('Un snapshot n\'est pas une sauvegarde', `<p>Un snapshot VMware fige le disque et écrit toutes les modifications suivantes dans un fichier delta. Il est parfait pour <b>quelques heures</b> autour d'une mise à jour. Oublié, il devient un poison :</p><ul><li>le delta grossit sans fin et peut <b>remplir le datastore</b>, ce qui fige toutes les VM qui y vivent ;</li><li>chaque lecture traverse la chaîne de deltas : les performances baissent ;</li><li>la suppression tardive déclenche une <b>consolidation</b> longue et gourmande en I/O ;</li><li>il est sur le même stockage que la VM : si la baie meurt, il meurt avec.</li></ul><p>VMware recommande de ne pas garder un snapshot plus de <b>72 heures</b>. Et avant une migration, une chaîne de snapshots complique l'export : on fait le ménage d'abord, sans supprimer ceux qui ont encore une raison d'être.</p>`),
    game('pick', 'Garder ou supprimer ?', 'Pour chaque snapshot trouvé, choisis la bonne décision.', { rounds: [
      { p: '<code>srv-web01</code> : trois snapshots en chaîne, le plus ancien de novembre 2025 (« avant-maj-php8.2 »).', o: ['Les supprimer tous : la mise à jour est validée depuis plus d\'un an', 'Revenir au premier pour repartir d\'un état propre', 'Les garder jusqu\'à la migration pour pouvoir revenir en arrière'], a: 0, w: 'Personne ne reviendra à une version PHP d\'il y a quatorze mois. Revenir au premier snapshot effacerait un an de données. Les garder, c\'est laisser grossir trois deltas jusqu\'à la migration.' },
      { p: '<code>srv-erp01</code> : un snapshot de ce matin, « avant-patch-erp », note : « à garder 48 h ».', o: ['Le supprimer pour simplifier l\'export de demain', 'Le garder : il protège un changement en cours et a une durée de vie annoncée', 'Le transformer en sauvegarde en le copiant sur un autre datastore'], a: 1, w: 'C\'est l\'usage légitime d\'un snapshot : un point de retour court autour d\'un changement. On le supprimera après validation, pas avant. Copier un delta ne crée pas une sauvegarde exploitable.' },
      { p: '<code>srv-ged01</code> : un snapshot de 188 Go vieux de trois mois, « avant-maj-alfresco ».', o: ['Le garder : il est trop gros pour être supprimé sans risque', 'Le supprimer, en surveillant la consolidation, après avoir vérifié la sauvegarde de la nuit', 'Arrêter la VM et supprimer son fichier delta sur le datastore'], a: 1, w: 'La taille rend la consolidation plus longue, pas plus risquée si la sauvegarde est bonne. Supprimer le fichier delta à la main corromprait le disque : seul l\'hyperviseur sait le fusionner.' },
    ] }),
    say('Ce qu\'un inventaire de migration doit contenir', `<p>Pour chaque VM, le tableur que Karim attend contient :</p><div class="duo"><div><h4>Technique</h4><p>Système et version, <b>firmware</b> (BIOS ou UEFI, vu au chapitre 1), nombre et taille des disques, contrôleurs, cartes réseau et <b>adresses MAC</b>, VLAN, IP, vCPU, mémoire allouée <b>et consommée</b>, outils invités.</p></div><div><h4>Métier</h4><p>Application et responsable, dépendances (base, annuaire, partages), RPO/RTO, fenêtre de coupure possible, licences liées au matériel (une MAC ou un UUID dans un fichier de licence), contraintes réglementaires.</p></div></div><p>Le <b>RPO</b> est la perte de données maximale acceptée (ERP : 15 minutes de saisies au plus), le <b>RTO</b> la durée maximale d'interruption (ERP : 2 heures). Les deux colonnes comptent autant : une VM techniquement simple peut porter une licence logicielle attachée à sa MAC, qui cassera si la carte change.</p>`),
    game('sort', 'Dans quelle colonne ?', 'Classe chaque information de l\'inventaire.', { cats: ['Inventaire technique', 'Contrainte métier'], items: [
      ['Firmware BIOS ou UEFI', 0, 'Il détermine le firmware de la VM cible : une erreur et elle ne démarre pas.'],
      ['Adresse MAC de la carte réseau', 0, 'Réservation DHCP, licence ou configuration réseau peuvent en dépendre.'],
      ['Fenêtre de coupure acceptée par la comptabilité', 1, 'Elle fixe la date et la durée de la bascule.'],
      ['RPO et RTO de l\'ERP', 1, 'Ils dictent la stratégie de sauvegarde et de reprise sur la cible.'],
      ['Contrôleur pvscsi ou LSI Logic SAS', 0, 'Il annonce le besoin de pilotes sur la cible.'],
      ['Licence logicielle liée à l\'UUID de la VM', 1, 'Une contrainte métier cachée derrière un détail technique : il faut prévenir l\'éditeur.'],
      ['Mémoire réellement consommée sur 30 jours', 0, 'C\'est elle, pas la mémoire allouée, qui sert au dimensionnement.'],
    ] }),
    mission(1, 'Inventaire de la source VMware', 'Douze VM, trois hôtes, des snapshots oubliés et des ISO montées : une photographie fidèle avant tout choix.'),
    recap(['govc se configure par variables GOVC_* : on garde TLS avec la CA interne, jamais GOVC_INSECURE', 'govc find, host.info, vm.info -r et license.ls donnent l\'inventaire en quelques commandes', 'Un snapshot dépassant 72 h est une dette : on supprime l\'obsolète, on garde ce qui protège un changement en cours', 'L\'inventaire de migration croise technique (firmware, MAC, contrôleurs) et métier (RPO, fenêtres, licences)']),
  ],
  [
    ['Quelle variable govc indique la CA de confiance du vCenter ?', 'GOVC_TLS_CA_CERTS (chemin du certificat de la CA).'],
    ['Pourquoi éviter GOVC_INSECURE=1 ?', 'Il désactive la vérification du certificat : un faux vCenter recevrait les identifiants du compte de service.'],
    ['Quelle commande govc liste toutes les VM ?', 'govc find / -type m'],
    ['Combien de temps VMware recommande-t-il de garder un snapshot ?', 'Pas plus de 72 heures.'],
    ['Pourquoi un snapshot n\'est-il pas une sauvegarde ?', 'Il dépend du disque d\'origine et du même stockage : si la baie ou le disque meurt, le snapshot meurt avec.'],
    ['Comment éjecter une ISO d\'une VM avec govc ?', 'govc device.cdrom.eject -vm <vm>'],
  ]),

// =================================================================================== 3
ch(3, 'Licences et marché en 2026', 22,
  'Lire un devis, compter des cœurs, comprendre ce que coûtent vraiment VMware, Windows Server, Proxmox et Nutanix sur trois ans.',
  ['Calculer les cœurs facturés sous Broadcom (minimums par processeur et par commande)', 'Appliquer les règles de licence Windows Server 2025 aux VM Windows, quel que soit l\'hyperviseur', 'Comparer les modèles Proxmox (par socket) et Nutanix (par cœur)', 'Construire un coût total sur trois ans'],
  [
    quiz('Pari : dans un devis vSphere Foundation pour de petits serveurs (deux processeurs de 8 cœurs), quel élément pèse le plus ?', [
      'Le nombre de VM hébergées, puisque l\'abonnement est vendu par machine virtuelle protégée',
      'Les minimums de facturation, qui font payer bien plus de cœurs que le serveur n\'en possède',
      'La quantité de mémoire des hôtes, qui détermine le niveau d\'abonnement à souscrire',
    ], 1, 'Avec 8 cœurs par processeur, Broadcom facture tout de même <b>16 cœurs par processeur</b>, et une commande descend rarement sous <b>72 cœurs</b>. Le nombre de VM et la mémoire ne sont pas des métriques de licence vSphere en 2026 (la vRAM a disparu depuis vSphere 5.1).', { try: true }),
    say('Le modèle Broadcom en détail', `<p>Pour une entreprise comme Aurora, l'offre pertinente est <b>VMware vSphere Foundation</b> (VVF) : hyperviseur, vCenter, HA/DRS/vMotion, une capacité vSAN incluse et les outils d'exploitation. <b>VMware Cloud Foundation</b> (VCF) ajoute le réseau virtuel NSX et l'automatisation pour les grands datacenters.</p><ul><li>Unité de facturation : le <b>cœur physique</b>, avec un minimum de <b>16 cœurs par processeur</b>.</li><li>Minimum de <b>72 cœurs par commande</b> depuis avril 2025.</li><li>Abonnement d'un, trois ou cinq ans, support inclus ; à l'échéance sans renouvellement, plus de droit d'usage ni de correctifs.</li></ul><p>Le devis d'Aurora : 3 hôtes × 2 Xeon Gold 6326 de 16 cœurs = <b>96 cœurs</b>. Le calcul est juste ; c'est le prix unitaire et l'obligation d'abonnement qui changent tout.</p>`),
    say('Windows Server 2025 : les règles suivent la VM, pas l\'hyperviseur', `<p>Hyper-V est inclus dans Windows Server. Mais la vraie question est la licence des <b>VM Windows</b>, et elle s'applique <b>quel que soit l'hyperviseur</b>, Proxmox compris :</p><ul><li>on licencie les <b>cœurs physiques de l'hôte</b> (minimum 8 par processeur, 16 par serveur, vendus par paquets de 2) ;</li><li><b>Standard</b> : 16 cœurs licenciés donnent droit à 2 VM Windows ; on « empile » les licences pour en ajouter ;</li><li><b>Datacenter</b> : VM Windows illimitées sur l'hôte licencié ;</li><li>une licence est réaffectable à un autre serveur au plus tous les <b>90 jours</b> (sauf avec la Software Assurance et ses droits de mobilité) ;</li><li>les accès utilisateurs (CAL) restent dus, et Windows Server 2025 propose aussi un paiement à l'usage via Azure Arc.</li></ul><p>Conséquence pratique : si une VM Windows <b>peut</b> tourner sur un nœud (après une bascule HA, par exemple), ce nœud doit être licencié. D'où les règles d'affinité qui cantonnent les VM Windows aux nœuds licenciés.</p>`),
    quiz('Aurora licencie Windows Server Datacenter sur pve01 et pve02 seulement. Que faut-il faire pour la VM Windows srv-app02 hébergée sur le cluster Proxmox de trois nœuds ?', [
      'La cantonner strictement à pve01 et pve02, y compris lors des bascules de haute disponibilité',
      'Rien de particulier : la licence est attachée à la VM et la suit sur n\'importe quel nœud',
      'Licencier seulement les 4 vCPU de la VM, puisque ce sont eux qui exécutent Windows',
    ], 0, 'Windows Server se licencie sur les <b>cœurs physiques des hôtes</b> où la VM s\'exécute. Laisser la HA la relancer sur pve03 la ferait tourner sur un hôte non licencié. La licence n\'est pas attachée à la VM (sauf droits particuliers de mobilité), et le décompte par vCPU n\'existe que dans certains cas de licence par VM via des abonnements spécifiques, pas pour Datacenter acheté par hôte.'),
    say('Proxmox, Nutanix et les autres', `<div class="duo"><div><h4>Proxmox VE</h4><p>Logiciel libre (AGPLv3), toutes les fonctions disponibles sans licence. L'<b>abonnement</b>, compté <b>par socket</b> (par processeur physique, quel que soit son nombre de cœurs), donne l'accès au dépôt « enterprise » (paquets mieux testés) et, selon le niveau (Basic, Standard, Premium), un support éditeur avec engagement de délai. Ondalis peut ajouter un support de proximité.</p></div><div><h4>Nutanix</h4><p>Licence <b>par cœur</b> (Nutanix Cloud Infrastructure), hyperviseur AHV inclus, console Prism, outil de migration Nutanix Move. Excellente intégration, mais sur du matériel certifié : souvent un renouvellement de serveurs à prévoir.</p></div></div><p>On croise aussi XCP-ng (Xen, éditeur Vates, modèle comparable à Proxmox) et OpenShift Virtualization pour les organisations déjà très Kubernetes. Pour Aurora, la short-list devient : <b>rester sur VMware</b>, <b>Proxmox VE</b>, <b>Hyper-V</b> ou <b>Nutanix</b>.</p>`),
    game('match', 'À chaque produit son modèle', 'Associe chaque offre à sa façon de facturer.', { pairs: [
      ['VMware vSphere Foundation', 'Abonnement par cœur, 16 cœurs minimum par processeur'],
      ['Windows Server 2025 Datacenter', 'Licence par cœur physique de l\'hôte, VM Windows illimitées'],
      ['Windows Server 2025 Standard', 'Licence par cœur, 2 VM Windows par licence complète de l\'hôte'],
      ['Proxmox VE', 'Logiciel libre, abonnement de support par socket'],
      ['Nutanix Cloud Infrastructure', 'Licence par cœur, hyperviseur AHV inclus'],
    ] }),
    game('vzLic', 'Combien de cœurs paies-tu ?', 'Cinq situations réelles, avec les règles VMware, Windows Server et Proxmox que tu viens de voir : calcule le nombre de cœurs (ou de sockets) facturés.'),
    say('Le coût total sur trois ans', `<p>Comparer des prix de licence ne suffit pas. Le coût total de possession (TCO) sur trois ans additionne :</p><ol class="must"><li><b>Licences et abonnements</b> (y compris Windows Server pour les VM Windows, quel que soit le choix).</li><li><b>Matériel</b> : réutilisable ou non ? Nutanix impose souvent du matériel certifié ; Proxmox et Hyper-V tournent sur les serveurs existants.</li><li><b>Sauvegarde</b> : l'outil actuel couvre-t-il la cible ? (Veeam prend en charge Hyper-V depuis longtemps et Proxmox VE depuis sa version 12.2 ; Proxmox Backup Server est inclus.)</li><li><b>Compétences</b> : formation, temps de montée en compétence, support du prestataire.</li><li><b>Projet de migration</b> : jours d'ingénieur, coupures, risques.</li><li><b>Sortie</b> : combien coûterait de repartir dans cinq ans ?</li></ol>`),
    quiz('Proxmox apparaît moins cher de 60 % sur les licences. Quel point Karim doit-il quand même vérifier avant de conclure ?', [
      'Que Proxmox accepte bien les processeurs Intel, puisqu\'il est surtout utilisé avec des EPYC',
      'Que le nombre de VM ne dépasse pas la limite imposée par l\'abonnement Basic de Proxmox',
      'Que les coûts de migration, de formation et de support de proximité ne mangent pas l\'écart',
    ], 2, 'Un TCO honnête ajoute le projet de migration, la montée en compétence et le support de proximité, qui peuvent réduire nettement l\'écart affiché. Proxmox tourne aussi bien sur Intel que sur AMD (KVM gère les deux), et les abonnements Proxmox ne limitent ni le nombre de VM ni les fonctions : ils portent sur le dépôt et le support.'),
    recap(['VVF : par cœur, 16 minimum par processeur, 72 minimum par commande', 'Windows Server se licencie sur les cœurs physiques des hôtes où la VM peut tourner, quel que soit l\'hyperviseur', 'Proxmox : libre, abonnement par socket ; Nutanix : par cœur, AHV inclus, matériel certifié', 'Un TCO sur trois ans intègre matériel, sauvegarde, compétences, projet et coût de sortie']),
  ],
  [
    ['Quelle est l\'unité de facturation de vSphere Foundation ?', 'Le cœur physique, avec un minimum de 16 cœurs par processeur.'],
    ['Combien de cœurs facture-t-on pour 2 hôtes à 1 processeur de 16 cœurs en VVF ?', '72 : les 32 cœurs réels sont relevés au minimum de commande.'],
    ['Que couvre une licence Windows Server Datacenter ?', 'Un nombre illimité de VM Windows sur l\'hôte dont tous les cœurs physiques sont licenciés.'],
    ['Combien de VM Windows couvre une licence Standard complète d\'un hôte ?', 'Deux ; on empile les licences pour en ajouter.'],
    ['Comment se comptent les abonnements Proxmox VE ?', 'Par socket (processeur physique) ; le logiciel reste libre et complet sans abonnement.'],
    ['Depuis quelle version Veeam prend-il en charge Proxmox VE ?', 'Veeam Backup & Replication 12.2.'],
  ]),

// =================================================================================== 4
ch(4, 'Proxmox VE 9 : les fondations', 34,
  'Un cluster, un système de fichiers partagé, des stockages de natures différentes, des VM et des conteneurs : tout se pilote en ligne de commande.',
  ['Comprendre l\'architecture d\'un cluster Proxmox (corosync, pmxcfs)', 'Choisir le bon type de stockage (local, partagé, Ceph, PBS)', 'Créer une VM et un conteneur LXC avec qm et pct', 'Savoir quand préférer un conteneur à une VM'],
  [
    say('Sous le capot', `<p>Un nœud Proxmox VE 9, c'est une Debian 13 avec :</p><ul><li><b>KVM/QEMU</b> pour les VM (QEMU 10 en 2026) et <b>LXC</b> pour les conteneurs système ;</li><li><b>corosync</b>, qui relie les nœuds et compte les votes du quorum ;</li><li><b>pmxcfs</b>, un petit système de fichiers répliqué monté sur <code>/etc/pve</code> : configuration des VM (<code>/etc/pve/qemu-server/120.conf</code>), stockages (<code>storage.cfg</code>), sauvegardes (<code>jobs.cfg</code>), HA. Une écriture sur un nœud est visible partout ;</li><li>l'API REST (et l'interface web sur le port 8006), que <code>pvesh</code> appelle en ligne de commande.</li></ul><p>Sans quorum, <code>/etc/pve</code> passe en lecture seule : aucune VM ne peut être créée ni modifiée. C'est voulu.</p>`),
    say('Le quorum en une image', `<p>Pense à un conseil de trois membres qui ne peut décider qu'à la <b>majorité</b> : 2 voix sur 3. Dans <code>aurora-pve</code>, chaque nœud a une voix, et corosync compte les voix présentes.</p><ul><li>Les trois nœuds se voient : 3 voix sur 3, le cluster décide.</li><li>pve03 tombe : pve01 et pve02 ont 2 voix sur 3, la majorité : ils continuent.</li><li>pve01 se retrouve seul (câble coupé) : 1 voix sur 3, il n'a plus le droit de rien modifier.</li></ul><p>Ce droit de décider s'appelle le <b>quorum</b>. Il empêche deux morceaux du cluster de prendre des décisions contradictoires chacun de leur côté. Tu le manipuleras en détail au chapitre 8.</p>`),
    say('Le réseau du cluster', `<p>Sur <code>aurora-pve</code>, chaque nœud a :</p>${cfg('auto bond0\niface bond0 inet manual\n\tbond-slaves nic2 nic3\n\tbond-mode 802.3ad\n\nauto vmbr0\niface vmbr0 inet manual\n\tbridge-ports bond0\n\tbridge-vlan-aware yes\n\tbridge-vids 2-4094')}<p>Un pont <b>vmbr0 « VLAN-aware »</b> sur un agrégat LACP : chaque carte de VM choisit son VLAN avec <code>tag=20</code>. Et un lien <b>dédié à corosync</b> (<code>10.99.0.0/24</code>), plus un second lien de secours : corosync tolère mal la latence (quelques millisecondes) et un lien saturé par une sauvegarde ou une migration peut faire croire à une panne de nœud.</p>`),
    quiz('Pourquoi Ondalis a-t-il réservé un lien réseau à corosync plutôt que de le faire passer sur vmbr0 avec le reste ?', [
      'Parce que corosync chiffre ses échanges et ne peut pas partager une carte avec du trafic non chiffré',
      'Parce qu\'un lien saturé par une migration ou une sauvegarde peut retarder les messages et faire exclure un nœud',
      'Parce que corosync exige une carte réseau physique par nœud et par VM pour suivre leur état',
    ], 1, 'corosync attend des réponses en quelques millisecondes : si une migration à chaud sature le lien, les messages arrivent en retard, un nœud est jugé perdu et la HA peut même le faire redémarrer. Le chiffrement de corosync n\'impose aucune exclusivité, et corosync suit les nœuds, pas les VM.'),
    term('Le cluster tient-il ?', 'Sur pve01, affiche l\'état du cluster et vérifie que le quorum est atteint.', { host: 'pve01', n: 2, goal: 'Afficher l\'état corosync du cluster aurora-pve', example: 'pvecm status', tip: 'pvecm gère le cluster : « status » détaille votes, quorum et membres.', win: '3 votes attendus, 3 présents, quorum à 2 : « Quorate: Yes ». Tu peux travailler.', check: L => evx(L, 'pvecm-status') }),
    say('Les stockages et leur nature', `<div class="idgrid"><div><b>local (dir)</b><span><code>/var/lib/vz</code> du nœud : ISO, modèles de conteneurs, sauvegardes ponctuelles.</span></div><div><b>local-lvm (LVM-thin)</b><span>Disques de VM rapides sur le SSD du nœud, <b>non partagés</b> : pas de bascule HA possible.</span></div><div><b>ceph-vm (RBD)</b><span>Ceph intégré : chaque bloc écrit trois fois sur trois nœuds, <b>partagé</b>. La place utile est le tiers de la place brute.</span></div><div><b>NFS / CIFS</b><span>Partages réseau : ISO, imports, sauvegardes. Depuis Proxmox VE 8.3, le contenu <code>import</code> accepte les OVA/OVF.</span></div><div><b>pbs-aurora</b><span>Proxmox Backup Server : sauvegardes dédupliquées, incrémentales, chiffrables.</span></div></div><p>La règle : un disque de VM qui doit pouvoir être relancé ailleurs vit sur un stockage <b>partagé</b>.</p>`),
    game('sort', 'Partagé ou local ?', 'Classe chaque stockage selon qu\'il permet ou non de relancer la VM sur un autre nœud.', { cats: ['Partagé entre les nœuds', 'Local à un nœud'], items: [
      ['Pool Ceph RBD « ceph-vm »', 0, 'Les données sont répliquées sur les trois nœuds : la VM redémarre n\'importe où.'],
      ['LVM-thin « local-lvm »', 1, 'Le volume vit sur le disque d\'un seul nœud : une panne du nœud emporte le disque.'],
      ['Export NFS du NAS', 0, 'Tous les nœuds montent le même partage.'],
      ['Répertoire /var/lib/vz', 1, 'C\'est le disque système du nœud.'],
      ['Pool ZFS local avec réplication planifiée', 1, 'La réplication ZFS copie périodiquement, mais le disque actif reste local : on perd les dernières minutes.'],
    ] }),
    say('VM ou conteneur ?', `<p>Un <b>conteneur LXC</b> partage le noyau du nœud : démarrage en une seconde, quelques dizaines de Mo de surcoût, idéal pour un service Linux simple (DNS, proxy, petit outil). Une <b>VM</b> a son propre noyau : obligatoire pour Windows, pour un noyau spécifique, ou pour une isolation forte.</p><ul><li>Toujours en <b>non privilégié</b> (<code>--unprivileged 1</code>) : root dans le conteneur n'est pas root sur l'hôte.</li><li><code>--features nesting=1</code> pour les distributions récentes qui utilisent systemd en profondeur.</li></ul>${cfg('qm create 120 --name srv-test01 --memory 4096 --cores 2 --cpu x86-64-v2-AES \\\n  --scsihw virtio-scsi-single --scsi0 ceph-vm:32,iothread=1,discard=on \\\n  --net0 virtio,bridge=vmbr0,tag=20 --agent enabled=1')}<p><code>ceph-vm:32</code> veut dire « alloue 32 Gio sur ceph-vm ». La mémoire est un entier en Mio. Et <code>--cpu x86-64-v2-AES</code> plutôt que <code>host</code> : la VM pourra migrer vers un nœud d'une autre génération.</p>`),
    term('Une VM en une ligne', 'Sur pve01, crée la VM 150 « essai » (2 Gio, 1 vCPU) avec un disque de 8 Gio sur ceph-vm en VirtIO SCSI single.', { host: 'pve01', n: 2, goal: 'VM 150 sur ceph-vm avec contrôleur virtio-scsi-single', example: 'qm create 150 --name essai --memory 2048 --cores 1 --scsihw virtio-scsi-single --scsi0 ceph-vm:8', tip: 'qm create <vmid> puis les options --name, --memory (Mio), --scsihw et --scsi0 <stockage>:<taille>.', win: 'qm config 150 montre maintenant scsi0 sur ceph-vm:vm-150-disk-0 : le disque a été alloué dans Ceph.', check: L => { const g = VZ.guest(L, 150); return !!g && g.conf.scsihw === 'virtio-scsi-single' && /^ceph-vm:/.test(g.conf.scsi0 || ''); } }),
    quiz('Sofiane veut héberger un serveur DNS Linux, un Windows Server pour un logiciel métier et une application Linux qui charge un module noyau maison. Que choisir ?', [
      'Un conteneur LXC pour le DNS, des VM pour Windows et pour l\'application au module noyau',
      'Des conteneurs LXC pour les trois, en activant nesting pour Windows et pour le module noyau',
      'Des VM pour les trois, car un conteneur LXC ne peut pas recevoir d\'adresse IP sur un VLAN',
    ], 0, 'Le DNS est le cas d\'école du conteneur. Windows ne peut pas tourner en LXC (le conteneur partage le noyau Linux de l\'hôte), et un module noyau maison se chargerait dans le noyau du nœud lui-même : c\'est une VM. nesting sert à faire fonctionner systemd ou des conteneurs imbriqués, pas à changer de noyau ; et un conteneur reçoit très bien une IP sur un VLAN (<code>tag=20</code>).'),
    mission(2, 'Premiers pas sur Proxmox VE 9', 'Stockage de migration, modèle Debian 13, une VM de test et un conteneur DNS : tout en ligne de commande.'),
    recap(['corosync compte les votes, pmxcfs réplique /etc/pve : sans quorum, la configuration est figée', 'vmbr0 VLAN-aware + lien corosync dédié', 'Disque de VM sur stockage partagé (Ceph, NFS) = relance possible ailleurs', 'LXC non privilégié pour les services Linux simples, VM pour Windows ou un noyau spécifique']),
  ],
  [
    ['Où Proxmox stocke-t-il la configuration de la VM 120 ?', 'Dans /etc/pve/qemu-server/120.conf, sur le système de fichiers répliqué pmxcfs.'],
    ['Que se passe-t-il sur /etc/pve sans quorum ?', 'Il passe en lecture seule : aucune VM ne peut être créée ni modifiée.'],
    ['Pourquoi un lien dédié à corosync ?', 'Parce que corosync supporte mal la latence : un lien saturé peut faire exclure un nœud.'],
    ['Que signifie --scsi0 ceph-vm:32 ?', 'Allouer un disque de 32 Gio sur le stockage ceph-vm et l\'attacher en scsi0.'],
    ['Pourquoi préférer --cpu x86-64-v2-AES à host ?', 'Pour pouvoir migrer la VM entre des nœuds de générations de processeur différentes.'],
    ['Quel contenu de stockage accepte les OVA/OVF depuis Proxmox VE 8.3 ?', 'Le contenu « import ».'],
  ]),

// =================================================================================== 5
ch(5, 'Hyper-V sous Windows Server 2025', 34,
  'Les VM Windows restent chez Microsoft : générations, commutateurs SET, mémoire, TPM virtuel et points de contrôle, en PowerShell.',
  ['Choisir la génération d\'une VM selon le firmware du disque', 'Créer un commutateur Switch Embedded Teaming', 'Régler mémoire statique ou dynamique et TPM virtuel', 'Distinguer points de contrôle standard et de production'],
  [
    say('Hyper-V en 2026', `<p>Windows Server 2025 (novembre 2024) apporte à Hyper-V : des VM jusqu'à 2 048 vCPU et 240 To de mémoire en génération 2, le partitionnement de GPU avec migration à chaud, la compatibilité processeur dynamique en cluster et la version de configuration <b>12.0</b>.</p><div class="duo"><div><h4>Génération 1</h4><p>BIOS hérité, disque de démarrage IDE, VHD ou VHDX. Pour un disque MBR venu d'une VM BIOS.</p></div><div><h4>Génération 2</h4><p>UEFI, Secure Boot, TPM virtuel, démarrage SCSI, VHDX obligatoire. Pour tout ce qui est moderne… et pour un disque GPT venu d'une VM UEFI.</p></div></div><p>La génération se choisit à la création et ne se change pas. Elle doit correspondre au disque : un disque GPT avec partition système EFI ne démarre pas en génération 1, un disque MBR ne démarre pas en génération 2.</p>`),
    quiz('Le disque de SRV-RDS01 vient d\'une VM VMware configurée en UEFI. Quelle VM Hyper-V faut-il créer ?', [
      'Une génération 1, plus compatible, puis activer Secure Boot dans ses paramètres de firmware',
      'Une génération 1 si le VHDX fait moins de 2 To, une génération 2 au-delà de cette taille',
      'Une génération 2 : le disque est partitionné en GPT avec une partition système EFI',
    ], 2, 'Un disque UEFI se démarre avec un firmware UEFI : génération 2. La génération 1 n\'a ni UEFI ni Secure Boot (ses paramètres de firmware n\'existent même pas). La taille du disque n\'est pas le critère, même si la génération 2 lève aussi les limites du démarrage IDE.'),
    say('Le réseau : commutateurs et SET', `<p>Un commutateur virtuel Hyper-V est <b>externe</b> (relié à une carte physique), <b>interne</b> (hôte + VM) ou <b>privé</b> (VM entre elles). Pour la redondance, on utilise le <b>Switch Embedded Teaming</b> (SET) : l'agrégation des cartes est faite par le commutateur virtuel lui-même. L'ancien teaming LBFO n'est plus pris en charge pour attacher un commutateur Hyper-V depuis Windows Server 2022.</p>${cfg("New-VMSwitch -Name 'vSwitch-Prod' -NetAdapterName 'SLOT 3 Port 1','SLOT 3 Port 2' `\n  -EnableEmbeddedTeaming $true -AllowManagementOS $false")}<p><code>-AllowManagementOS $false</code> : l'hôte n'obtient pas de carte sur ce commutateur ; son administration passe par la carte <code>MGMT</code>. Le VLAN se règle ensuite par VM : <code>Set-VMNetworkAdapterVlan -VMName … -Access -VlanId 20</code>.</p>`),
    say('Mémoire, TPM et points de contrôle', `<ul><li><b>Mémoire statique</b> pour les charges qui gèrent elles-mêmes leur cache ou qui détestent les variations (SQL Server, serveurs RDS chargés) ; <b>mémoire dynamique</b> (minimum, démarrage, maximum, tampon) pour les serveurs légers comme l'impression.</li><li><b>TPM virtuel</b> (<i>Trusted Platform Module</i>, la puce qui garde les clés de chiffrement) : exige un <b>protecteur de clé</b> (<code>Set-VMKeyProtector -NewLocalKeyProtector</code>), puis <code>Enable-VMTPM</code>. Indispensable pour BitLocker dans l'invité et pour Windows 11.</li><li><b>Points de contrôle</b> (le nom Hyper-V des instantanés) : « Standard » fige disque <b>et mémoire</b> ; « Production » utilise VSS (ou le gel du système de fichiers sous Linux) pour un état cohérent sans mémoire ; « ProductionOnly » refuse de retomber sur un standard.</li><li><b>Actions automatiques</b> : <code>-AutomaticStopAction ShutDown</code> arrête proprement l'invité quand l'hôte s'éteint, au lieu d'enregistrer sa mémoire sur disque.</li></ul><p>Processeur, mémoire dynamique, TPM et firmware ne se modifient que <b>VM éteinte</b>.</p>`),
    game('diff', 'Trouve la ligne qui pose problème', 'Deux propositions de configuration pour HV01 : une seule ligne diffère et l\'une des deux casse quelque chose.', { heads: ['Proposition A', 'Proposition B'], rounds: [
      { p: 'Commutateur de production', f: [['Cartes', 'SLOT 3 Port 1, SLOT 3 Port 2', 'SLOT 3 Port 1, SLOT 3 Port 2'], ['Teaming', 'SET (EnableEmbeddedTeaming)', 'SET (EnableEmbeddedTeaming)'], ['AllowManagementOS', '$false', '$true'], ['VLAN des VM', 'Accès 20', 'Accès 20']], a: 2, w: 'Avec <code>$true</code>, l\'hôte reçoit une carte virtuelle sur le réseau de production en plus de MGMT : l\'administration se retrouve exposée sur le VLAN des serveurs. Ici, on la garde séparée.' },
      { p: 'SRV-RDS01', f: [['Génération', '2', '1'], ['Disque', 'SRV-RDS01.vhdx (GPT/UEFI)', 'SRV-RDS01.vhdx (GPT/UEFI)'], ['Mémoire', '32 Go statique', '32 Go statique'], ['vCPU', '8', '8']], a: 0, w: 'Un disque GPT/UEFI en génération 1 ne démarre pas : le firmware BIOS ne trouve aucune partition amorçable.' },
      { p: 'Points de contrôle', f: [['Type', 'ProductionOnly', 'Standard'], ['Arrêt de l\'hôte', 'ShutDown', 'ShutDown'], ['Démarrage auto', 'Start', 'Start']], a: 0, w: 'Un point de contrôle « Standard » capture aussi la mémoire et l\'état des applications : restauré, il ramène un serveur dans un état que les autres systèmes ont déjà oublié (sessions, transactions). « ProductionOnly » passe par VSS et échoue plutôt que de faire un point de contrôle standard.' },
    ] }),
    quiz('Avant une mise à jour de l\'application de SRV-RDS01, quel point de contrôle prendre ?', [
      'Un point de contrôle standard, parce qu\'il capture aussi la mémoire et permet de revenir à la seconde près',
      'Un point de contrôle de production, cohérent grâce à VSS, sans ramener un état mémoire déjà périmé',
      'Aucun : les points de contrôle Hyper-V dégradent tellement les performances qu\'on ne les utilise jamais',
    ], 1, 'Le point de contrôle de production, fait via VSS, donne un état applicatif cohérent ; restauré, le serveur redémarre comme après un arrêt propre. Le standard ramène la mémoire d\'un instant passé : sessions, jetons et transactions que les autres systèmes ont déjà vus disparaissent. Et un point de contrôle de courte durée autour d\'un changement est un usage normal, à supprimer après validation.'),
    term('Un commutateur de test', 'Sur HV01, crée un commutateur virtuel interne nommé « Labo » puis liste les commutateurs.', { host: 'HV01', n: 3, goal: 'Commutateur interne « Labo » présent sur HV01', example: "New-VMSwitch -Name 'Labo' -SwitchType Internal\nGet-VMSwitch", tip: 'Sans carte physique, on précise -SwitchType Internal (hôte + VM) ou Private (VM seules).', win: 'Un commutateur interne relie les VM à l\'hôte sans toucher au réseau physique : pratique pour un laboratoire.', check: L => L.hv.HV01.switches.some(s => s.name === 'Labo' && s.type === 'Internal') }),
    mission(3, 'Hyper-V sur Windows Server 2025', 'SRV-RDS01 revient à la vie sur HV01 : SET, génération 2, TPM virtuel, points de contrôle de production.'),
    recap(['Génération 1 = BIOS/MBR, génération 2 = UEFI/GPT : elle suit le disque et ne change plus', 'SET pour agréger les cartes d\'un commutateur, administration séparée (AllowManagementOS $false)', 'Mémoire statique pour les charges sensibles, dynamique pour les serveurs légers', 'TPM virtuel = protecteur de clé d\'abord ; points de contrôle de production plutôt que standard']),
  ],
  [
    ['Quelle génération Hyper-V pour un disque GPT avec partition EFI ?', 'La génération 2 (UEFI).'],
    ['Qu\'est-ce que SET ?', 'Switch Embedded Teaming : l\'agrégation des cartes faite par le commutateur virtuel Hyper-V lui-même.'],
    ['Que fait -AllowManagementOS $false ?', 'Il empêche l\'hôte d\'avoir une carte sur ce commutateur : l\'administration reste sur un réseau séparé.'],
    ['Que faut-il avant Enable-VMTPM ?', 'Un protecteur de clé : Set-VMKeyProtector -NewLocalKeyProtector.'],
    ['Différence entre point de contrôle standard et de production ?', 'Le standard capture disque et mémoire ; le production passe par VSS pour un état cohérent sans mémoire.'],
    ['Quelle version de configuration de VM apporte Windows Server 2025 ?', 'La version 12.0.'],
  ]),

// =================================================================================== 6
ch(6, 'Plan de capacité et surallocation', 36,
  'Combien de VM tiennent vraiment sur trois serveurs ? La réponse se calcule avec un nœud en moins.',
  ['Calculer une capacité N+1 en mémoire et en CPU', 'Choisir des ratios de surallocation selon les charges', 'Redimensionner à partir de pics mesurés plutôt que des tailles héritées', 'Estimer la capacité utile d\'un stockage Ceph'],
  [
    quiz('Pari : trois nœuds de 256 Gio chacun. Combien de mémoire peux-tu promettre aux VM sans risque ?', [
      'À peu près la mémoire de deux nœuds, moins ce que l\'hôte et Ceph consomment sur chacun',
      'Les 768 Gio des trois nœuds, puisque la HA répartit la charge automatiquement',
      'Environ 1,1 Tio en comptant sur le ballooning et KSM pour absorber l\'excédent',
    ], 0, 'Si un nœud tombe, ses VM doivent redémarrer sur les deux autres : la mémoire promise ne peut pas dépasser ce que <b>deux</b> nœuds offrent, après déduction de la part de l\'hôte (système, Ceph). La HA relance, elle ne crée pas de mémoire ; le ballooning et KSM donnent de la marge mais s\'effondrent précisément au redémarrage de masse qui suit une panne.', { try: true }),
    say('Le calcul N+1', `<p>Sur <code>aurora-pve</code> :</p>${cfg('par nœud : 256 Gio - 32 Gio (Debian, pmxcfs, 4 OSD Ceph à 4 Gio, marge) = 224 Gio utiles\ncluster  : 3 × 224 = 672 Gio\nN+1      : 672 - 224 (le plus gros nœud) = 448 Gio à promettre au maximum')}<p>Ce chiffre est un <b>plafond</b> pour la mémoire allouée aux VM en marche, pas une cible : on garde de la place pour la croissance. La mémoire ne se surréserve pas sérieusement en production : ballooning et KSM sont des filets, pas un plan. Avec Ceph sur les mêmes nœuds (hyperconvergé), chaque <b>OSD</b> (le service Ceph qui gère un disque : un par disque) réclame sa mémoire (<code>osd_memory_target</code>, 4 Gio par défaut) : on la compte dans la réserve.</p>`),
    say('Le processeur : partager, mais pas n\'importe comment', `<p>Le CPU, lui, se partage bien : une VM n'utilise presque jamais tous ses vCPU en permanence. On raisonne en <b>vCPU par cœur physique</b>, calculé en mode dégradé (N+1) :</p><ul><li>serveurs applicatifs et web : 3 à 4 vCPU par cœur restent courants ;</li><li>bases de données et charges sensibles à la latence : 1 à 2 ;</li><li>Aurora retient <b>2 vCPU par cœur au plus</b>, à cause des bases et d'Elasticsearch.</li></ul><p>Deux pièges : une VM plus « large » qu'un socket (32 vCPU sur des processeurs de 16 cœurs) doit voir la topologie <b>NUMA</b> (<code>--numa 1</code>), sinon elle accède sans le savoir à la mémoire de l'autre processeur ; et le type de CPU <code>host</code> expose toutes les instructions du nœud, ce qui interdit de migrer à chaud vers un processeur plus ancien ou d'une autre génération. On fixe un modèle commun (<code>x86-64-v3</code> sur des EPYC récents).</p>`),
    game('vzCapa', 'Survivre à la perte d\'un nœud', 'Place onze VM sur trois nœuds de 224 Gio pour que n\'importe quelle panne reste absorbable.'),
    say('Redimensionner à partir des mesures', `<p>Les tailles héritées de VMware ont été choisies « au cas où » : une VM de 64 Gio qui n'en consomme que 18 bloque 46 Gio que personne n'utilise. On redimensionne à partir des <b>mesures</b> :</p><ol class="must"><li>prendre les pics sur au moins 30 jours (idéalement le 95ᵉ centile, pour ignorer un incident isolé) ;</li><li>ajouter une marge : <b>20 % au-dessus du pic</b> chez Aurora ;</li><li>ne pas toucher aux charges déjà au plus juste (bases de données, moteurs de recherche) ;</li><li>appliquer, puis surveiller deux semaines.</li></ol><p>Côté stockage : Ceph à trois répliques rend <b>un tiers</b> de l'espace brut, et on ne dépasse pas <b>80 %</b> (Ceph alerte à 85 %, bloque les écritures à 95 %) ; un disque « thin » ne consomme que ce qui est écrit, mais il faut prévoir ce qu'il peut devenir.</p>`),
    quiz('Le cluster compte 12 disques NVMe de 3,84 To répartis sur trois nœuds, avec Ceph en trois répliques. Quelle capacité peux-tu raisonnablement promettre aux VM ?', [
      'Environ 46 To, puisque Ceph répartit les données sur tous les disques sans perte',
      'Environ 15 To, soit l\'espace brut divisé par trois répliques, que l\'on remplit à 100 %',
      'Environ 12 To : un tiers de l\'espace brut, en gardant 20 % de marge sous le seuil d\'alerte',
    ], 2, '12 × 3,84 = 46 To bruts ; trois répliques laissent environ 15 To utiles. Remplir à 100 % est impossible : Ceph alerte à 85 % et bloque à 95 %, et il lui faut de la place pour reconstruire après la perte d\'un disque. On vise environ 80 % de 15 To, soit à peu près 12 To.'),
    game('order', 'Un plan de capacité dans l\'ordre', 'Remets les étapes dans l\'ordre où tu les ferais.', { items: [
      'Mesurer la consommation réelle (CPU, mémoire, IOPS : opérations disque par seconde) sur au moins 30 jours',
      'Calculer la capacité utile en retirant la réserve des hôtes et le plus gros nœud (N+1)',
      'Fixer les règles : marge au-dessus des pics, ratio vCPU par cœur, seuils de stockage',
      'Redimensionner les VM surdimensionnées et appliquer les changements',
      'Vérifier le total contre le plafond N+1 et documenter la marge restante',
      'Surveiller deux semaines et ajuster',
    ] }),
    term('Mesurer avant de couper', 'Sur pve01 (cluster de la mission 4), affiche la mémoire allouée et consommée de chaque VM via l\'API.', { host: 'pve01', n: 4, goal: 'Lister les ressources des VM du cluster avec pvesh', example: 'pvesh get /cluster/resources --type vm', tip: 'pvesh interroge l\'API REST ; le chemin /cluster/resources et l\'option --type vm suffisent.', win: 'maxmem (alloué) contre mem (consommé) : srv-build01 a 64 Gio et en consomme 16. Tu tiens ton premier gisement.', check: L => evx(L, 'pvesh', e => e.path === '/cluster/resources' && e.type === 'vm') }),
    mission(4, 'Plan de capacité et surallocation', '608 Gio promis pour 448 garantis : redimensionne sans affamer personne.'),
    recap(['Capacité promise = somme des nœuds utiles moins le plus gros (N+1)', 'La mémoire ne se surréserve pas ; le CPU oui, avec un ratio adapté aux charges', 'NUMA pour les VM plus larges qu\'un socket, type de CPU commun plutôt que host', 'Redimensionner sur des pics mesurés + marge ; Ceph : un tiers du brut, 80 % maximum']),
  ],
  [
    ['Comment calcule-t-on la mémoire promettable en N+1 sur 3 nœuds ?', 'Somme de la mémoire utile des 3 nœuds moins celle du plus gros nœud (ici 448 Gio).'],
    ['Quel ratio vCPU par cœur Aurora retient-elle ?', '2 vCPU par cœur physique au plus, calculé en mode dégradé.'],
    ['Pourquoi activer NUMA sur une VM de 32 vCPU quand les sockets ont 16 cœurs ?', 'Pour que l\'invité connaisse la topologie mémoire et évite les accès lents à la mémoire de l\'autre processeur.'],
    ['Pourquoi éviter le type de CPU host dans un cluster hétérogène ?', 'Il expose des instructions propres au nœud et empêche la migration à chaud vers un autre processeur.'],
    ['Quelle capacité utile donne Ceph en trois répliques ?', 'Un tiers de l\'espace brut, à ne pas remplir au-delà d\'environ 80 %.'],
    ['Sur quoi redimensionner une VM ?', 'Sur ses pics mesurés (30 jours, idéalement 95ᵉ centile) avec une marge, pas sur sa taille héritée.'],
  ]),

// =================================================================================== 7
ch(7, 'Migrer de VMware vers Proxmox', 40,
  'Exporter, importer, rattacher les bons disques, retrouver son réseau : la migration tient dans quelques commandes et une liste de pièges.',
  ['Choisir une méthode de migration (assistant ESXi, OVF, disque, sauvegarde)', 'Préparer l\'invité (pilotes, agent, outils VMware)', 'Diagnostiquer une VM qui ne démarre pas après import', 'Organiser une bascule avec retour arrière possible'],
  [
    say('Les méthodes', `<p>Un <b>OVF</b> est le format standard d'export d'une VM : un fichier de description (nom, vCPU, mémoire, cartes) et ses disques VMDK ; un <b>OVA</b> met le tout dans une seule archive.</p><div class="idgrid"><div><b>Assistant d'import ESXi</b><span>Depuis Proxmox VE 8.2, on déclare un ESXi comme stockage (type <code>esxi</code>) et l'interface importe la VM, avec un démarrage possible pendant la copie.</span></div><div><b>OVF / OVA</b><span><code>govc export.ovf</code> côté source, <code>qm importovf</code> côté Proxmox (ou l'import OVA du contenu <code>import</code>).</span></div><div><b>Disque seul</b><span><code>qm disk import</code> d'un VMDK dans une VM créée à la main : contrôle total.</span></div><div><b>Restauration</b><span>Veeam 12.2+ restaure une sauvegarde VMware vers Proxmox ; <code>virt-v2v</code> convertit et injecte les pilotes.</span></div></div><p>Côté Hyper-V, le même VMDK se convertit en VHDX (<code>qemu-img convert -O vhdx</code>, StarWind V2V, ou l'extension de conversion de Windows Admin Center).</p><p>Aurora choisit l'export OVF par le NAS : il fonctionne avec un vCenter, laisse une copie de la source sur le partage, et chaque étape se vérifie.</p>`),
    say('Ce que l\'import ne reprend pas', `<p><code>qm importovf</code> lit le manifeste et crée la VM avec son nom, ses vCPU, sa mémoire et ses disques. Il ne reprend <b>ni la carte réseau</b>, ni (selon les versions) le <b>firmware UEFI</b>, et il pose un contrôleur SCSI par défaut :</p>${cfg('qm importovf 130 /mnt/pve/migration/srv-intranet01/srv-intranet01.ovf ceph-vm\nqm set 130 --bios ovmf --efidisk0 ceph-vm:1,efitype=4m,pre-enrolled-keys=0\nqm set 130 --scsihw virtio-scsi-single --ostype l26 --cpu x86-64-v2-AES --agent enabled=1\nqm set 130 --net0 virtio=00:50:56:8A:13:36,bridge=vmbr0,tag=20')}<p><code>--bios ovmf</code> choisit le firmware UEFI (le défaut, SeaBIOS, est un BIOS) et <code>--efidisk0</code> crée le petit disque où l'UEFI garde ses réglages. La MAC d'origine se relève côté source (<code>govc device.info -vm … ethernet-0</code>) et se reprend dans <code>--net0 virtio=&lt;MAC&gt;</code> : réservations DHCP, règles réseau et licences liées à la MAC continuent de fonctionner.</p>`),
    quiz('Après qm importovf, la VM 130 démarre mais n\'a aucun réseau. Pourquoi ?', [
      'Parce que le pont vmbr0 n\'accepte pas de VLAN tant que la VM n\'a pas été redémarrée deux fois',
      'Parce que l\'import OVF crée la VM sans carte réseau : il faut ajouter net0 avec la MAC d\'origine',
      'Parce que Debian n\'a pas de pilote virtio-net et qu\'il faut installer virtio-win dans l\'invité',
    ], 1, '<code>qm importovf</code> ne crée pas de carte réseau : on ajoute <code>net0</code>, idéalement avec la MAC d\'origine. Le pont VLAN-aware fonctionne dès la configuration, et le pilote virtio-net est dans le noyau Linux depuis des années : <code>virtio-win</code> est un paquet de pilotes pour Windows.'),
    say('Préparer l\'invité avant de partir', `<ol class="must"><li><b>Windows</b> : installer <code>virtio-win-guest-tools</code> (pilotes vioscsi, netkvm, balloon et agent QEMU) <b>pendant que la VM tourne encore sur VMware</b>. Sinon : démarrage en SATA/e1000e d'abord, installation des pilotes, puis bascule vers VirtIO.</li><li><b>Linux</b> : rien à installer pour les pilotes ; ajouter <code>qemu-guest-agent</code>, et prévoir de retirer <code>open-vm-tools</code> après migration.</li><li>Relever firmware, MAC, IP, disques ; vider les ISO ; supprimer les vieux snapshots.</li><li>Arrêter proprement (<code>govc vm.power -s</code>) : l'export d'une VM allumée est refusé, et une coupure brutale exporterait un système de fichiers incohérent.</li></ol><p>Sur <code>srv-app02</code>, Ondalis n'a installé que l'agent : il faudra démarrer sur SATA et e1000e.</p>`),
    game('pick', 'Pourquoi elle ne démarre pas ?', 'Pour chaque symptôme après import, choisis la correction.', { rounds: [
      { p: 'VM Linux importée, console : <code>Boot failed: not a bootable disk</code>. La source était en UEFI.', o: ['Passer en OVMF avec un disque EFI', 'Changer le contrôleur pour du SATA', 'Réinstaller GRUB depuis l\'ISO Debian'], a: 0, w: 'SeaBIOS ne sait pas lire une partition système EFI : il faut le firmware OVMF (<code>--bios ovmf --efidisk0 …</code>). Le contrôleur n\'est pas en cause et GRUB est intact.' },
      { p: 'VM Windows 2019, écran bleu <code>INACCESSIBLE_BOOT_DEVICE</code>, disque sur virtio-scsi, pilotes VirtIO non installés.', o: ['Ajouter un disque EFI', 'Rattacher le disque en SATA le temps d\'installer les pilotes', 'Passer le type de CPU à host'], a: 1, w: 'Windows a un pilote AHCI intégré : en SATA, il démarre ; on installe ensuite virtio-win et on rebascule. Le firmware et le type de CPU n\'y changent rien.' },
      { p: 'VM Windows démarrée sur SATA, mais aucune connexion réseau ; la carte est en virtio.', o: ['Passer la carte en e1000e (ou installer netkvm)', 'Retirer le tag de VLAN', 'Activer le ballooning'], a: 0, w: 'Sans pilote netkvm, Windows ne voit pas la carte virtio. e1000e est reconnue nativement. Le VLAN est correct et le ballooning concerne la mémoire.' },
      { p: '<code>qm guest cmd 130 ping</code> répond « No QEMU guest agent configured ».', o: ['Installer qemu-guest-agent dans l\'invité', 'Activer l\'option agent de la VM', 'Redémarrer pve01'], a: 1, w: 'Le message dit que l\'option n\'est pas activée côté Proxmox (<code>--agent enabled=1</code>). Si c\'était l\'invité, le message serait « QEMU guest agent is not running ».' },
    ] }),
    say('La bascule, et son retour arrière', `<p>Une bascule se prépare comme un vol : liste, critères de succès, et plan de retour.</p><ul><li><b>Avant</b> : communication aux utilisateurs, gel des changements, sauvegarde vérifiée, inventaire à jour.</li><li><b>Pendant</b> : arrêt propre, export, import, configuration, démarrage, tests (agent, réseau, application, connexion utilisateur).</li><li><b>Retour arrière</b> : la source reste <b>éteinte, intacte et renommée</b> (<code>govc object.rename</code>) pendant une semaine de validation. Si la cible échoue, on éteint la cible et on rallume la source : retour en dix minutes.</li><li><b>Après</b> : désinstaller les outils VMware, supprimer la source après la validation, mettre à jour la documentation et la supervision.</li></ul>`),
    game('order', 'La nuit d\'une bascule', 'Remets les étapes de la bascule de srv-intranet01 dans l\'ordre.', { items: [
      'Prévenir les utilisateurs et geler les changements',
      'Relever la MAC et le firmware de la VM source',
      'Arrêter proprement la VM source par l\'invité',
      'Exporter la VM en OVF sur le partage de migration',
      'Importer avec qm importovf et compléter firmware, contrôleur et réseau',
      'Démarrer la cible et tester agent, réseau et application',
      'Renommer la source et la garder éteinte jusqu\'à la validation',
    ] }),
    term('Retrouver une MAC', 'Sur adm-ql01, affiche la carte réseau de srv-intranet01 telle que vCenter la connaît.', { host: 'adm-ql01', n: 5, goal: 'Lire la MAC de srv-intranet01 avec govc', example: 'source ~/.govc.env\ngovc device.info -vm srv-intranet01 ethernet-0', tip: 'govc device.ls liste les périphériques ; device.info les détaille, MAC comprise.', win: 'MAC Address 00:50:56:8a:13:36 : c\'est elle que tu reprendras dans --net0 côté Proxmox.', check: L => evx(L, 'govc-devinfo', e => e.vm === 'srv-intranet01' && /ethernet/.test(e.dev)) }),
    quiz('Pourquoi reprendre la MAC d\'origine plutôt que laisser Proxmox en générer une ?', [
      'Parce que des réservations DHCP, des règles réseau ou des licences peuvent dépendre de cette adresse',
      'Parce que Proxmox refuse de démarrer une VM Linux dont la MAC ne commence pas par BC:24:11',
      'Parce qu\'une nouvelle MAC oblige à réactiver Windows et Linux auprès de leur éditeur',
    ], 0, 'Une MAC sert d\'identifiant à d\'autres systèmes : réservation DHCP, règles de pare-feu, licence logicielle, et parfois la configuration réseau de l\'invité (règles udev, netplan qui associe un nom d\'interface à une MAC). Proxmox accepte n\'importe quelle MAC valide (BC:24:11 est seulement son préfixe par défaut), et Linux ne connaît aucune notion d\'activation.'),
    mission(5, 'Migrer de VMware vers Proxmox', 'Ce soir 20 h : une VM Linux UEFI et une VM Windows sans pilotes VirtIO.'),
    recap(['Méthodes : assistant ESXi, OVF, disque seul, restauration Veeam, virt-v2v', 'qm importovf ne reprend ni réseau ni (souvent) UEFI : compléter firmware, contrôleur, carte avec la MAC d\'origine', 'Windows : pilotes VirtIO avant la bascule, sinon SATA et e1000e d\'abord', 'Source éteinte, renommée, gardée une semaine : le retour arrière tient en dix minutes']),
  ],
  [
    ['Depuis quelle version Proxmox VE propose-t-il un assistant d\'import depuis ESXi ?', 'Proxmox VE 8.2 (stockage de type esxi).'],
    ['Que ne reprend pas qm importovf ?', 'La carte réseau, et selon les cas le firmware UEFI : il faut les configurer après import.'],
    ['Où arrive un disque importé avec qm disk import ?', 'En unusedN : il faut ensuite l\'attacher (par exemple qm set 131 --sata0 …).'],
    ['Que signifie « QEMU guest agent is not running » ?', 'L\'option agent est activée mais l\'agent ne répond pas dans l\'invité (absent, arrêté, ou VM pas démarrée).'],
    ['Comment démarrer un Windows sans pilotes VirtIO sur Proxmox ?', 'Disque en SATA et carte e1000e, puis installation de virtio-win et bascule vers VirtIO.'],
    ['Pourquoi renommer la VM source après la bascule ?', 'Pour qu\'elle ne soit pas rallumée par erreur (doublon d\'IP et de MAC), tout en la gardant pour le retour arrière.'],
  ]),

// =================================================================================== 8
ch(8, 'Haute disponibilité et sauvegarde', 40,
  'Quorum, fencing, règles HA de Proxmox VE 9 et sauvegardes cohérentes : ce qui redémarre seul quand un nœud grille à 3 h du matin.',
  ['Expliquer quorum et fencing', 'Configurer ressources et règles HA (node-affinity, resource-affinity)', 'Distinguer modes de sauvegarde et rétention', 'Obtenir une sauvegarde cohérente avec l\'agent invité'],
  [
    quiz('Pari : un cluster de deux nœuds perd l\'un d\'eux. Que fait le survivant ?', [
      'Il relance aussitôt toutes les VM du nœud perdu, puisqu\'il est le seul encore en ligne',
      'Les deux nœuds continuent chacun de leur côté et se resynchronisent au retour du lien',
      'Il perd le quorum : rien n\'est relancé, sauf si un troisième vote (QDevice) existe',
    ], 2, 'Un nœud seul détient 1 vote sur 2 : ce n\'est pas une majorité stricte. Il ne peut pas savoir si l\'autre est mort ou simplement isolé, et relancer ses VM risquerait de les faire tourner deux fois sur les mêmes disques. D\'où le QDevice, un vote arbitre sur une petite machine tierce.', { try: true }),
    say('Quorum et fencing', `<p>corosync donne un vote par nœud. Un groupe de nœuds n'agit que s'il détient la <b>majorité stricte</b> des votes attendus : 2 sur 3, 3 sur 4, 3 sur 5. Un nœud isolé (câble arraché, switch en panne) se retrouve minoritaire.</p><p>Le <b>fencing</b> règle le cas le plus dangereux : si un nœud HA perd le quorum, son chien de garde (watchdog, <code>softdog</code> par défaut ou une puce matérielle) le <b>redémarre</b> au bout d'une minute environ. Les nœuds majoritaires attendent ce délai avant de relancer ses VM ailleurs : ainsi, une VM ne tourne jamais deux fois. Deux moitiés de cluster qui agiraient chacune de leur côté, c'est le <b>split-brain</b> (« cerveau coupé en deux ») : le quorum et le fencing existent pour l'empêcher. La HA relance les VM après la panne : ce n'est pas une migration à chaud, les VM redémarrent.</p>`),
    game('vzQuorum', 'Votes, quorum et split-brain', 'Arrête des nœuds, coupe des liens, ajoute un arbitre : observe quand le cluster garde la main.'),
    say('La HA de Proxmox VE 9', `<p>Une VM devient « ressource HA » :</p>${cfg('ha-manager add vm:104 --state started --max_restart 1 --max_relocate 1')}<p>Depuis Proxmox VE 9, les anciens <b>groupes HA</b> sont remplacés par des <b>règles</b> (les groupes existants sont convertis à la mise à jour) :</p><ul><li><b>node-affinity</b> : sur quels nœuds la ressource peut tourner, avec des priorités (<code>--nodes pve01:2,pve02:1</code>). <code>--strict 1</code> interdit tout autre nœud, même en cas de panne.</li><li><b>resource-affinity</b> : garder des ressources ensemble (<code>positive</code>) ou séparées (<code>negative</code>), par exemple deux frontaux web.</li></ul><p>Et pour entretenir un nœud : <code>ha-manager crm-command node-maintenance enable pve03</code> déplace ses ressources HA ailleurs. Condition de tout cela : des disques sur stockage <b>partagé</b>.</p>`),
    quiz('srv-app02 (Windows) ne doit jamais tourner sur pve03, non licencié. Quelle règle poser ?', [
      'Une règle node-affinity stricte (--strict 1) qui ne liste que pve01 et pve02',
      'Une règle node-affinity non stricte avec une forte priorité sur pve01 et pve02',
      'Une règle resource-affinity négative entre srv-app02 et les VM hébergées sur pve03',
    ], 0, 'Seule une règle <b>stricte</b> interdit pve03 en toutes circonstances. Une règle non stricte exprime une préférence : si pve01 et pve02 sont indisponibles, la VM irait quand même sur pve03. Une anti-affinité avec d\'autres VM dépend de l\'endroit où elles tournent, pas du nœud : elle ne garantit rien sur la licence.'),
    say('Sauvegarder avec Proxmox Backup Server', `<ul><li><b>Modes</b> : <code>snapshot</code> (VM en marche, à peine une pause), <code>suspend</code>, <code>stop</code> (arrêt complet, cohérence maximale, coupure).</li><li><b>Cohérence</b> : avec l'agent QEMU, vzdump gèle les systèmes de fichiers (<code>fs-freeze</code>) le temps de lancer la sauvegarde. Sans agent, l'état ressemble à une coupure de courant.</li><li><b>PBS</b> : sauvegarde découpée en blocs <b>dédupliqués</b> (un bloc déjà présent sur le serveur n'est ni renvoyé ni stocké une seconde fois) ; un <b>dirty bitmap</b>, tenu dans la mémoire du processus QEMU tant que la VM tourne, mémorise les blocs modifiés depuis la dernière sauvegarde, d'où des sauvegardes incrémentales en quelques secondes. Chiffrement côté client possible.</li><li><b>Rétention</b> : <code>keep-daily=7,keep-weekly=4,keep-monthly=6</code>.</li><li><b>Couverture</b> : une tâche en <code>--all 1</code> inclut automatiquement les VM futures ; <code>pvesh get /cluster/backup-info/not-backed-up</code> liste les oubliées.</li></ul><p>Et toujours la règle 3-2-1 (3 copies des données, sur 2 supports différents, dont 1 hors site) : le PBS d'Aurora se synchronise vers une copie hors site.</p>`),
    game('match', 'Sauvegarde : qui fait quoi ?', 'Associe chaque option à son effet.', { pairs: [
      ['--mode snapshot', 'Sauvegarde à chaud avec une pause très brève de la VM'],
      ['--mode stop', 'Arrêt propre de la VM pendant la sauvegarde, cohérence maximale'],
      ['Agent QEMU actif', 'Gel des systèmes de fichiers de l\'invité pendant la prise de vue'],
      ['Dirty bitmap', 'Ne relit que les blocs modifiés depuis la dernière sauvegarde'],
      ['keep-weekly=4', 'Garde la dernière sauvegarde de chacune des 4 dernières semaines'],
      ['--all 1', 'Inclut toutes les VM, y compris celles créées plus tard'],
    ] }),
    quiz('srv-pg01 a redémarré hier soir. Que devient sa sauvegarde incrémentale de cette nuit vers PBS ?', [
      'Elle échoue : PBS exige une sauvegarde complète après chaque redémarrage de la VM',
      'Le dirty bitmap est perdu : tout le disque est relu, mais seuls les blocs nouveaux sont envoyés',
      'Elle reprend exactement là où elle en était, le dirty bitmap étant stocké dans Ceph',
    ], 1, 'Le dirty bitmap vit dans le processus QEMU : un arrêt de la VM le fait disparaître. La sauvegarde suivante relit donc tout le disque (plus longue), mais la déduplication de PBS n\'envoie que les blocs absents du serveur. Rien n\'échoue, et le bitmap n\'est pas conservé dans le stockage.'),
    mission(6, 'Haute disponibilité et sauvegarde', 'Si pve01 grille cette nuit, qu\'est-ce qui redémarre seul ? Pour l\'instant : rien.'),
    recap(['Quorum = majorité stricte des votes ; deux nœuds sans QDevice ne survivent pas à une panne', 'Fencing : le nœud minoritaire redémarre, la VM ne tourne jamais deux fois', 'Proxmox VE 9 : ressources HA + règles node-affinity (strict ou non) et resource-affinity', 'vzdump + agent = sauvegarde cohérente ; PBS déduplique et suit les blocs modifiés ; --all 1 couvre les VM futures']),
  ],
  [
    ['Quelle majorité faut-il pour le quorum corosync ?', 'Une majorité stricte des votes attendus (2 sur 3, 3 sur 4).'],
    ['À quoi sert un QDevice ?', 'À fournir un vote arbitre (corosync-qnetd) pour les clusters à nombre pair de nœuds, notamment à deux nœuds.'],
    ['Qu\'est-ce que le fencing dans la HA Proxmox ?', 'Le redémarrage forcé par watchdog d\'un nœud qui a perdu le quorum, pour qu\'une VM ne tourne jamais deux fois.'],
    ['Par quoi Proxmox VE 9 remplace-t-il les groupes HA ?', 'Par des règles HA : node-affinity et resource-affinity.'],
    ['Que fait --strict 1 sur une règle node-affinity ?', 'Il interdit à la ressource tout nœud hors de la liste, même en cas de panne.'],
    ['Qu\'apporte l\'agent QEMU à une sauvegarde ?', 'Le gel des systèmes de fichiers (fs-freeze) pour une sauvegarde cohérente.'],
    ['Que liste pvesh get /cluster/backup-info/not-backed-up ?', 'Les VM et conteneurs couverts par aucune tâche de sauvegarde planifiée.'],
  ]),

// =================================================================================== 9
ch(9, 'Mobilité et reprise Hyper-V', 36,
  'Migrer à chaud sans stockage partagé, entre processeurs différents, puis répliquer vers le stade et le prouver.',
  ['Configurer la migration dynamique (Kerberos, réseau dédié)', 'Comprendre la compatibilité processeur', 'Mettre en place et tester Hyper-V Replica', 'Distinguer réplication, cluster et sauvegarde'],
  [
    say('Migrer à chaud avec Hyper-V', `<p>Trois cas :</p><ul><li><b>En cluster de basculement</b> : les disques sont sur un volume partagé (CSV, <i>Cluster Shared Volume</i>), seule la mémoire voyage.</li><li><b>« Shared nothing »</b> : deux hôtes autonomes ; la mémoire <b>et</b> les disques voyagent (<code>Move-VM -IncludeStorage -DestinationStoragePath …</code>).</li><li><b>Migration de stockage</b> : seuls les disques changent de place.</li></ul><p>Réglages de l'hôte : <code>Enable-VMMigration</code>, un réseau dédié (<code>Add-VMMigrationNetwork 10.30.0.0/24</code>, <code>-UseAnyNetworkForMigration $false</code>), une option de performance (TCP/IP, <b>Compression</b> par défaut, SMB pour les cartes RDMA) et une <b>authentification</b> : CredSSP (il faut être connecté sur l'hôte source) ou <b>Kerberos</b>, qui permet de piloter depuis n'importe où mais exige une délégation contrainte dans l'AD (services <code>cifs</code> et <code>Microsoft Virtual System Migration Service</code>).</p>`),
    quiz('Pourquoi Aurora configure-t-elle la migration dynamique en Kerberos plutôt qu\'en CredSSP ?', [
      'Parce que CredSSP chiffre moins bien la mémoire de la VM pendant son transfert entre les hôtes',
      'Parce que Kerberos est obligatoire dès que la migration emprunte un réseau dédié distinct de MGMT',
      'Parce que Kerberos permet de lancer une migration à distance, sans ouvrir de session sur l\'hôte source',
    ], 2, 'Avec CredSSP, il faut être connecté sur l\'hôte source (ou déléguer ses identifiants, ce qu\'on évite). Kerberos, avec la délégation contrainte, permet de piloter les migrations depuis un poste d\'administration ou un outil. Le chiffrement du flux et le choix du réseau sont des réglages indépendants de l\'authentification.'),
    say('Processeurs différents', `<p>Une VM qui démarre sur un Xeon Gold 6326 voit ses jeux d'instructions. Si HV02 a un processeur d'une autre génération, la migration à chaud est refusée : l'invité pourrait utiliser une instruction absente de la destination.</p><p>La <b>compatibilité processeur</b> (<code>Set-VMProcessor -CompatibilityForMigrationEnabled $true</code>) masque les instructions récentes pour ne garder qu'un socle commun. Elle se change <b>VM éteinte</b>. Windows Server 2025 ajoute un mode dynamique en cluster qui calcule le plus grand socle commun aux nœuds. C'est exactement le rôle du type de CPU <code>x86-64-v3</code> côté Proxmox.</p>`),
    game('pick', 'Lire l\'erreur, corriger', 'Pour chaque échec de Move-VM, choisis la correction.', { rounds: [
      { p: '« The Virtual Machine Management Service on the target host \'HV02\' is not configured to accept virtual machine migrations. »', o: ['Enable-VMMigration sur HV02', 'Redémarrer la VM', 'Ajouter -IncludeStorage'], a: 0, w: 'Le message désigne la destination : la migration n\'y est pas activée. Le redémarrage et le stockage ne changent rien.' },
      { p: '« …is using processor-specific features not supported on physical computer \'HV02\'. »', o: ['Changer l\'authentification en Kerberos', 'Éteindre la VM, activer la compatibilité processeur, la redémarrer', 'Augmenter le nombre de migrations simultanées'], a: 1, w: 'C\'est la compatibilité processeur, qui ne se règle que VM éteinte : une courte coupure pour gagner toutes les migrations futures.' },
      { p: '« The virtual machine\'s files are on local storage of \'HV01\' and are not accessible from \'HV02\'. »', o: ['Activer la migration sur HV01', 'Ajouter -IncludeStorage -DestinationStoragePath', 'Passer en CredSSP'], a: 1, w: 'Sans stockage partagé, il faut une migration « shared nothing » : les disques voyagent avec la VM.' },
    ] }),
    say('Hyper-V Replica', `<p>Hyper-V Replica copie <b>de façon asynchrone</b> (la production n'attend pas que la copie soit arrivée) les modifications d'une VM vers un autre hôte, toutes les <b>30 secondes, 5 minutes ou 15 minutes</b>. Le serveur de réplica accepte Kerberos (HTTP, port 80, dans un domaine) ou des certificats (HTTPS, 443).</p>${cfg("Set-VMReplicationServer -ComputerName HV-DR01 -ReplicationEnabled $true `\n  -AllowedAuthenticationType Kerberos -ReplicationAllowedFromAnyServer $true `\n  -DefaultStorageLocation 'D:\\Hyper-V\\Replica'\nEnable-VMReplication -VMName SRV-RDS01 -ReplicaServerName HV-DR01.aurora.local `\n  -ReplicaServerPort 80 -AuthenticationType Kerberos -ReplicationFrequencySec 300")}<p>Trois bascules : le <b>test</b> (<code>Start-VMFailover -AsTest</code> sur le réplica, qui crée une VM « - Test » isolée, sans toucher à la production), la <b>planifiée</b> (source éteinte, aucune perte) et la <b>non planifiée</b> (la source est morte, on accepte la perte depuis la dernière réplication). Un plan de reprise qui n'a jamais été testé n'est qu'une intention.</p>`),
    quiz('SRV-RDS01 est répliquée toutes les 300 secondes. Le siège brûle à 14 h 07. Que peut-on perdre au pire ?', [
      'Rien du tout : la réplication Hyper-V est synchrone dès que l\'on utilise l\'authentification Kerberos',
      'Environ cinq minutes de modifications, plus ce qui était en cours d\'envoi au moment du sinistre',
      'La journée entière, puisque les points de récupération ne sont créés qu\'une fois par jour par défaut',
    ], 1, 'La réplication est asynchrone : on perd au plus l\'intervalle (300 s) plus le cycle en cours. L\'authentification ne rend pas la réplication synchrone ; et les points de récupération supplémentaires (historique) s\'ajoutent aux cycles de réplication, ils ne les remplacent pas.'),
    term('Ouvrir la mobilité', 'Sur HV01, active la migration dynamique sur HV01 et HV02.', { host: 'HV01', n: 7, goal: 'Migration dynamique activée sur les deux hôtes', example: 'Enable-VMMigration -ComputerName HV01,HV02\nGet-VMHost -ComputerName HV01,HV02', tip: 'Enable-VMMigration accepte -ComputerName avec plusieurs hôtes séparés par des virgules.', win: 'VirtualMachineMigrationEnabled vaut True sur les deux hôtes. Reste à choisir le réseau et l\'authentification.', check: L => L.hv.HV01.mig.enabled && L.hv.HV02.mig.enabled }),
    mission(7, 'Mobilité et reprise Hyper-V', 'Libérer HV01 sans coupure, puis protéger le serveur RDS au stade… et le prouver.'),
    recap(['Shared nothing : Move-VM -IncludeStorage -DestinationStoragePath', 'Kerberos + délégation contrainte pour piloter à distance ; réseau de migration dédié', 'Processeurs différents : compatibilité processeur, à régler VM éteinte', 'Replica asynchrone (30 s, 5 min, 15 min) ; un test de bascule régulier prouve la reprise']),
  ],
  [
    ['Quelle option de Move-VM déplace aussi les disques ?', '-IncludeStorage (avec -DestinationStoragePath).'],
    ['Qu\'exige l\'authentification Kerberos pour la migration Hyper-V ?', 'Une délégation contrainte dans l\'AD vers les services cifs et Microsoft Virtual System Migration Service.'],
    ['Quand peut-on activer la compatibilité processeur d\'une VM ?', 'Uniquement VM éteinte.'],
    ['Quelles fréquences propose Hyper-V Replica ?', '30 secondes, 5 minutes ou 15 minutes.'],
    ['Quel port utilise Hyper-V Replica en Kerberos ?', 'HTTP, port 80 par défaut (HTTPS 443 avec certificats).'],
    ['Que fait Start-VMFailover -AsTest ?', 'Il crée sur le serveur de réplica une VM « - Test » isolée, sans arrêter la réplication ni la production.'],
  ]),

// =================================================================================== 10
ch(10, 'Choisir, décider, gouverner', 30,
  'Transformer des comparaisons techniques en une décision défendable devant la direction, puis l\'exploiter dans la durée.',
  ['Construire une matrice de décision pondérée', 'Rédiger une recommandation avec ses risques', 'Planifier une migration par vagues', 'Organiser l\'exploitation après la bascule'],
  [
    say('Une grille, pas une préférence', `<p>Karim ne veut pas « Proxmox, c'est bien ». Il veut une grille qu'il pourra défendre devant la direction financière :</p><ul><li><b>coût sur trois ans</b> (licences, abonnements, matériel, projet) ;</li><li><b>support</b> : délais, langue, présence d'un intégrateur ;</li><li><b>compétences</b> : l'équipe est forte en Linux et en Windows, débutante en Nutanix ;</li><li><b>écosystème</b> : sauvegarde, supervision (Centreon sait superviser Proxmox par son API), matériel certifié ;</li><li><b>HA, PRA</b> (plan de reprise d'activité après un sinistre, comme la réplication vers le stade) <b>et migration à chaud</b> ;</li><li><b>risque fournisseur</b> : prix imposés, rachat, pérennité, coût de sortie.</li></ul><p>Chaque critère reçoit un poids, chaque plateforme une note de 1 à 5, et l'on regarde surtout <b>si le classement résiste</b> quand on bouge les poids.</p>`),
    game('vzMatrix', 'Matrice de décision pondérée', 'Respecte le cadre fixé par Karim et observe le classement.'),
    say('La recommandation d\'Aurora', `<p>Ta note à Karim tient en une page :</p><div class="duo"><div><h4>Décision</h4><p><b>Proxmox VE 9</b> pour les VM Linux, sur les serveurs existants et le cluster neuf ; <b>Hyper-V</b> sur HV01/HV02 pour les VM Windows, déjà couvertes par Windows Server Datacenter.</p></div><div><h4>Écartés</h4><p><b>VMware VVF</b> : coût multiplié par 3,4 et dépendance à un fournisseur qui a déjà changé ses règles deux fois. <b>Nutanix</b> : excellent, mais renouvellement matériel et compétences à créer.</p></div></div><p>Risques identifiés : compétences Proxmox (formation de deux jours pour l'équipe), support (abonnement Standard plus contrat de proximité Ondalis), double plateforme à exploiter (documentation et supervision communes). Le tout pour un coût sur trois ans inférieur de plus de moitié au devis VMware.</p>`),
    quiz('Quel argument montre le mieux à la direction que le choix de Proxmox réduit le risque fournisseur ?', [
      'Les VM restent dans des formats ouverts sur KVM : partir plus tard coûterait une migration, pas une rançon',
      'Proxmox a une interface web plus moderne que vCenter, ce qui facilitera le recrutement des futurs administrateurs',
      'Le logiciel étant gratuit, Aurora pourra se passer d\'abonnement de support en cas de restriction budgétaire',
    ], 0, 'Le risque fournisseur, c\'est le coût de sortie : disques raw ou qcow2, KVM standard, API documentée, code ouvert. L\'interface est un argument de confort, pas de risque. Et se passer de support sur la production serait un nouveau risque, pas une réduction.'),
    say('Migrer par vagues', `<p>On ne migre pas douze VM le même soir :</p><ol class="must"><li><b>Pilote</b> : une VM sans enjeu (<code>vm-test-sofiane</code>) pour roder les commandes.</li><li><b>Vague 1</b> : les Linux à faible risque (web, intranet, supervision), après redimensionnement.</li><li><b>Vague 2</b> : les Windows vers Hyper-V, avec un test de réplication.</li><li><b>Vague 3</b> : les critiques (bases, ERP), dans des fenêtres négociées avec les métiers.</li><li><b>Décommissionnement</b> : la plateforme VMware reste en lecture seule jusqu'à la fin du support, puis les ESXi sont réinstallés en nœuds de laboratoire ou recyclés.</li></ol>`),
    game('order', 'Les vagues dans l\'ordre', 'Remets le plan de migration dans le bon ordre.', { items: [
      'Inventaire, licences et redimensionnement',
      'Pilote sur une VM sans enjeu',
      'Vague 1 : Linux à faible risque',
      'Vague 2 : Windows vers Hyper-V',
      'Vague 3 : bases de données et ERP',
      'Décommissionnement de VMware à la fin du support',
    ] }),
    say('Exploiter dans la durée', `<ul><li><b>Mises à jour</b> : un nœud à la fois, <code>node-maintenance enable</code>, mise à jour, redémarrage, <code>disable</code>. Côté Hyper-V, Cluster-Aware Updating ou la même logique à la main.</li><li><b>Supervision</b> : quorum, santé Ceph, taux de remplissage, sauvegardes en échec, réplication en avertissement.</li><li><b>Documentation</b> : procédures de bascule, contacts du support, règles d'affinité et leur raison (licences).</li><li><b>Revue trimestrielle</b> de capacité : la marge N+1 fond plus vite qu'on ne le croit.</li><li><b>Tests</b> : une restauration complète et un test de bascule Replica chaque trimestre.</li></ul>`),
    quiz('Un correctif noyau sort pour Proxmox VE. Dans quel ordre traites-tu pve02 ?', [
      'Mettre à jour les trois nœuds en même temps la nuit, puis les redémarrer ensemble pour gagner du temps',
      'Redémarrer pve02 directement : la HA relancera ses VM sur les autres nœuds en quelques minutes',
      'Mettre pve02 en maintenance pour que ses ressources migrent, mettre à jour, redémarrer, sortir de maintenance',
    ], 2, 'La maintenance migre à chaud les ressources HA avant l\'arrêt : aucune coupure. Redémarrer sans prévenir transforme une opération planifiée en panne (les VM redémarrent au lieu de migrer). Et tout redémarrer en même temps fait perdre le quorum et coupe toute la production.'),
    game('sort', 'Avant, pendant ou après ?', 'Classe chaque tâche dans la phase de bascule où elle se fait.', { cats: ['Avant la bascule', 'Pendant la bascule', 'Après la bascule'], items: [
      ['Installer les pilotes VirtIO dans les VM Windows', 0, 'Tant qu\'elles tournent sur VMware, sans coupure.'],
      ['Arrêter proprement la VM source', 1, 'C\'est le début de la fenêtre de coupure.'],
      ['Tester l\'application avec un utilisateur métier', 1, 'C\'est le critère de succès qui autorise à fermer la fenêtre.'],
      ['Désinstaller open-vm-tools des invités Linux', 2, 'Une fois sur Proxmox, ils ne servent plus et polluent les journaux.'],
      ['Négocier la fenêtre de coupure avec la comptabilité', 0, 'Une bascule de l\'ERP se planifie avec les métiers.'],
      ['Supprimer la VM source dans vCenter', 2, 'Seulement après la semaine de validation.'],
    ] }),
    recap(['Matrice pondérée : critères, poids, notes, et surtout la stabilité du classement', 'Recommandation : décision, options écartées, risques et parades, chiffres', 'Vagues : pilote, faible risque, Windows, critiques, puis décommissionnement', 'Exploitation : maintenance nœud par nœud, supervision, tests trimestriels de restauration et de reprise']),
  ],
  [
    ['Que vérifier après avoir rempli une matrice de décision pondérée ?', 'Que le classement résiste quand on fait varier les poids (sensibilité).'],
    ['Pourquoi la réversibilité réduit-elle le risque fournisseur ?', 'Parce qu\'un coût de sortie faible empêche un fournisseur d\'imposer ses prix.'],
    ['Par quelle VM commence une migration par vagues ?', 'Par un pilote sans enjeu, pour roder les commandes et la procédure.'],
    ['Comment mettre à jour un nœud Proxmox sans coupure ?', 'Le mettre en maintenance HA, mettre à jour, redémarrer, puis sortir de maintenance.'],
    ['Que tester chaque trimestre après la migration ?', 'Une restauration complète depuis la sauvegarde et une bascule de test Hyper-V Replica.'],
  ]),

// =================================================================================== 11
ch(11, 'La nuit de bascule', 50,
  'Vendredi 26 mars, 22 h : l\'ERP part, un disque de pve03 lâche. Tout ce que tu as appris sert la même nuit.',
  ['Enchaîner maintenance, capacité, export, import et protection sous contrainte', 'Arbitrer quand un incident croise une bascule planifiée', 'Clore un projet de migration'],
  [
    say('Vendredi 26 mars 2027, 22 h', `<p>La comptabilité a fermé à 18 h. Karim est resté, un café à la main. Sur l'écran : <code>srv-erp01</code>, 8 vCPU, 32 Gio après redimensionnement, deux disques, UEFI. Fenêtre : <b>deux heures</b>. Retour arrière : la VM source, intacte.</p><p>À 21 h 48, Hugo, d'astreinte, t'écrit : « <b>pve03</b> remonte des erreurs SMART sur un NVMe Ceph, je viens changer le disque à minuit. » Le cluster est sain, Ceph aussi pour l'instant. Mais ce soir, tu as deux nœuds pour travailler, pas trois.</p>`),
    quiz('Avant de toucher à l\'ERP, que fais-tu de pve03 ?', [
      'Rien : Ceph réplique déjà les données et la HA réagira si pve03 tombe pendant la bascule',
      'Le mettre en maintenance HA, puis déplacer à la main les VM non HA qui y tournent encore',
      'L\'éteindre immédiatement pour qu\'Hugo puisse remplacer le disque plus tôt que prévu',
    ], 1, 'La maintenance déplace à chaud les ressources HA ; les VM hors HA restent sur le nœud, il faut les migrer soi-même. Attendre la panne transforme une intervention planifiée en redémarrage brutal en pleine bascule. L\'éteindre sans maintenance, c\'est provoquer exactement cette panne, avec des VM qui redémarrent au lieu de migrer.'),
    say('La liste de la nuit', `<ol class="must"><li>Isoler pve03 (maintenance, migration des VM non HA) et vérifier que la capacité N+1 tient <b>avec</b> l'ERP.</li><li>Côté VMware : MAC relevée, arrêt propre, export OVF, renommage de la source.</li><li>Côté Proxmox : import sur Ceph, firmware UEFI, contrôleur VirtIO SCSI, carte avec la MAC d'origine, CPU migrable, agent.</li><li>Démarrage et tests : agent, réseau, connexion d'un utilisateur test de la comptabilité.</li><li>Protection avant de rendre la main : HA avec préférence de nœud, sauvegarde planifiée qui couvre la VM, première sauvegarde cohérente.</li></ol><p>Critère de retour arrière : si l'ERP ne répond pas à 23 h 30, on éteint la cible et on rallume la source.</p>`),
    game('diff', 'Dernier contrôle avant démarrage', 'Compare la source VMware et la cible Proxmox : une ligne va empêcher le démarrage.', { heads: ['Source VMware', 'Cible Proxmox (VM 140)'], rounds: [
      { f: [['Firmware', 'EFI', 'SeaBIOS (défaut)'], ['Disques', '60 + 200 Gio, pvscsi', 'scsi0 + scsi1 sur ceph-vm, virtio-scsi-single'], ['Réseau', 'vmxnet3, 00:50:56:8a:10:21, VLAN 20', 'virtio=00:50:56:8A:10:21, tag=20'], ['vCPU / mémoire', '8 / 32 Gio', '8 / 32 Gio']], a: 0, w: 'Un disque UEFI ne démarre pas en SeaBIOS : <code>qm set 140 --bios ovmf --efidisk0 ceph-vm:1,efitype=4m,pre-enrolled-keys=0</code>. Le reste est cohérent (VirtIO est natif sous Debian, la MAC est identique, à la casse près).' },
    ] }),
    mission(8, 'Boss : la nuit de bascule de l\'ERP', 'Deux heures, un nœud malade, la pièce maîtresse de la comptabilité. Et un retour arrière prêt.'),
    say('Épilogue : 31 mars 2027', `<p>Mercredi 31 mars, 17 h. Les douze VM tournent sur leur nouvelle plateforme depuis cinq jours. Le disque de pve03 a été remplacé, Ceph a reconstruit en quarante minutes. Le premier test de bascule Hyper-V Replica est dans le rapport d'audit.</p><p>Karim referme le dossier : <b>coût sur trois ans divisé par plus de deux</b>, aucune coupure non planifiée, et une plateforme dont Aurora maîtrise la sortie. Demain, tu éteindras pour de bon le vCenter, après une dernière exportation de sa configuration pour les archives.</p><p>Il reste du travail : former l'équipe, automatiser les créations de VM, revoir la capacité en juin. Mais la décision a été prise sur des chiffres, et la migration s'est faite par la preuve.</p>`),
    recap(['Un incident pendant une bascule se traite d\'abord : maintenance, déplacement, capacité', 'La capacité N+1 se recalcule à chaque nouvelle VM, ERP compris', 'Export propre, import complété, MAC conservée, agent qui répond : la cible est prouvée', 'On ne rend la main qu\'avec HA, sauvegarde planifiée et une première sauvegarde cohérente']),
  ],
  [
    ['Que ne déplace pas la maintenance HA d\'un nœud Proxmox ?', 'Les VM qui ne sont pas des ressources HA : il faut les migrer soi-même.'],
    ['Quel critère de retour arrière fixer pour une bascule ?', 'Une heure limite et un test précis (l\'application répond à un utilisateur métier) ; sinon on éteint la cible et on rallume la source.'],
    ['Que vérifier avant de démarrer une VM UEFI importée ?', 'Le firmware OVMF et la présence d\'un disque EFI.'],
    ['Quand rendre la main après une migration ?', 'Quand la VM est en HA, couverte par la sauvegarde planifiée et sauvegardée une première fois de façon cohérente.'],
    ['Quand supprimer définitivement la VM source ?', 'Après la période de validation (une semaine chez Aurora), jamais le soir de la bascule.'],
  ]),
];
})(typeof window !== 'undefined' ? window : globalThis);
