/* Uptime — catalogue du parcours « responsable d'infrastructure ».
   status: 'ready' = jouable ; 'soon' = à venir (visible, verrouillé). */
(function (G) {
'use strict';
const U = G.Uptime = G.Uptime || {};
U.catalog = {
  title: 'Uptime',
  tagline: 'Le parcours pour devenir responsable d\'infrastructure.',
  domains: [
    { id: 'reseau', name: 'Réseau', short: 'Réseau', hue: 152, desc: 'Routage, sécurité réseau, Wi-Fi, datacenter et services.' },
    { id: 'identite', name: 'Identité et accès', short: 'Identité', hue: 212, desc: 'Entra ID, AD, PKI, postes modernes et comptes à privilèges.' },
    { id: 'systemes', name: 'Systèmes et virtualisation', short: 'Systèmes', hue: 32, desc: 'Linux, PowerShell, hyperviseurs, stockage et sauvegarde.' },
    { id: 'cloud', name: 'Cloud', short: 'Cloud', hue: 268, desc: 'AWS, Azure, Terraform, conteneurs et FinOps.' },
    { id: 'securite', name: 'Sécurité', short: 'Sécurité', hue: 350, desc: 'Rançongiciels, détection, vulnérabilités et réponse à incident.' },
    { id: 'pilotage', name: 'Pilotage d\'infra', short: 'Pilotage', hue: 186, desc: 'ITIL, conformité, budget, projets, continuité et management.' },
  ],
  phases: [
    { id: 'p0', n: 0, name: 'Le socle réseau et système', when: 'Mois 1 à 2', goal: 'Les services de base, la commutation, le routage, Linux, PowerShell, la virtualisation et le stockage.', cert: null },
    { id: 'p1', n: 1, name: 'Identité et réseau d\'entreprise', when: 'Mois 3 à 5', goal: 'Identité hybride, PKI, postes et comptes à privilèges, puis VPN, BGP, Wi-Fi, contrôle d\'accès réseau et pare-feu.', cert: { name: 'SC-300', full: 'Microsoft Identity and Access Administrator' } },
    { id: 'p2', n: 2, name: 'Tenir face à une attaque', when: 'Mois 6 à 8', goal: 'Superviser, détecter, contenir et reconstruire.', cert: { name: 'Security+', full: 'CompTIA Security+' } },
    { id: 'p3', n: 3, name: 'Le cloud et le datacenter', when: 'Mois 9 à 10', goal: 'Concevoir, sécuriser, relier et coder une infra cloud.', cert: { name: 'AWS SAA', full: 'AWS Certified Solutions Architect – Associate' } },
    { id: 'p4', n: 4, name: 'Le rôle de responsable', when: 'Mois 11 à 12', goal: 'Piloter les services, les projets, le budget, la conformité, la continuité et une équipe d\'infra.', cert: { name: 'ITIL 5', full: 'ITIL (Version 5) Foundation' } },
  ],
  courses: [
    // ---- Phase 0 : le socle réseau et système
    { id: 'netsvc', dom: 'reseau', phase: 'p0', title: 'DNS, DHCP et NTP', sub: 'Les services qui font tout tomber quand ils tombent.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'l2', dom: 'reseau', phase: 'p0', title: 'Commutation L2 avancée', sub: 'STP, LACP, VLAN et sécurité de port.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ospf', dom: 'reseau', phase: 'p0', title: 'Routage OSPF', sub: 'Adjacences, LSDB, SPF, areas et dépannage.', status: 'ready', files: ['sim.js', 'engine.js', 'labs.js', 'story.js'] },
    { id: 'ipv6', dom: 'reseau', phase: 'p0', title: 'IPv6', sub: 'Adressage, SLAAC, DHCPv6 et transition.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'linux', dom: 'systemes', phase: 'p0', title: 'Linux pour l\'admin', sub: 'Services, droits, journaux, SSH et scripts.', status: 'ready', files: ['course.css', 'sim.js', 'sim-system.js', 'sim-ops.js', 'sim-net.js', 'sim-world.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'powershell', dom: 'systemes', phase: 'p0', title: 'PowerShell', sub: 'Automatiser AD, Entra et Graph.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine-lang.js', 'engine-cmdlets.js', 'engine-admin.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'winsrv', dom: 'systemes', phase: 'p0', title: 'Windows Server et GPO', sub: 'DNS et DHCP Windows, stratégies de groupe, WSUS, serveurs de fichiers et DFS.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'virtu', dom: 'systemes', phase: 'p0', title: 'Virtualisation', sub: 'Hyper-V, Proxmox, VMware, Nutanix : choisir et migrer.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'storage', dom: 'systemes', phase: 'p0', title: 'Stockage', sub: 'RAID, SAN/NAS, iSCSI et snapshots.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'engine-volumes.js', 'engine-pwsh.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'db', dom: 'systemes', phase: 'p0', title: 'Bases de données pour l\'admin', sub: 'SQL Server et PostgreSQL : sauvegarde, restauration, haute disponibilité et droits.', status: 'ready', files: ['course.css', 'sim.js', 'sim-sql.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    // ---- Phase 1 : identité, accès et réseau d'entreprise
    { id: 'ad', dom: 'identite', phase: 'p1', title: 'AD : sécurité et hybride', sub: 'Tiering, durcissement, chemins d\'attaque et réduction de la dépendance.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'entra', dom: 'identite', phase: 'p1', title: 'Entra ID', sub: 'Identité cloud, MFA et FIDO2, accès conditionnel, identité hybride.', status: 'ready', files: ['entra.css', 'tenant.js', 'pwsh.js', 'console.js', 'pages.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'pki', dom: 'identite', phase: 'p1', title: 'PKI et certificats', sub: 'Autorités, Cloud PKI, certificats Wi-Fi et VPN.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'intune', dom: 'identite', phase: 'p1', title: 'Postes modernes avec Intune', sub: 'Conformité, Autopilot et configuration.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'm365', dom: 'identite', phase: 'p1', title: 'Microsoft 365 et collaboration', sub: 'Exchange Online, SharePoint et OneDrive, Teams, licences et rétention.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'console-pages.js', 'engine.js', 'engine-cmdlets.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'pam', dom: 'identite', phase: 'p1', title: 'Comptes à privilèges', sub: 'Juste à temps, LAPS et coffres-forts.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'vpn', dom: 'reseau', phase: 'p1', title: 'VPN IPsec', sub: 'IKEv2, VTI, crypto maps, NAT-T et hub-and-spoke.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'bgp', dom: 'reseau', phase: 'p1', title: 'Routage BGP', sub: 'eBGP, iBGP, attributs, politiques et multi-homing.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'qos', dom: 'reseau', phase: 'p1', title: 'Qualité de service', sub: 'Classification, files d\'attente et voix.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'wifi', dom: 'reseau', phase: 'p1', title: 'Wi-Fi entreprise', sub: 'Radio, WPA3, roaming et contrôleurs.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'nac', dom: 'reseau', phase: 'p1', title: '802.1X et NAC', sub: 'RADIUS, EAP-TLS, MAB et segmentation dynamique.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ngfw', dom: 'reseau', phase: 'p1', title: 'Pare-feu nouvelle génération', sub: 'Zones, App-ID, User-ID, déchiffrement et politiques.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js', 'pages.js'] },
    // ---- Phase 2 : tenir face à une attaque
    { id: 'supervision', dom: 'reseau', phase: 'p2', title: 'Supervision et observabilité', sub: 'Métriques, alertes, SNMP, flux et tableaux de bord.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'vuln', dom: 'securite', phase: 'p2', title: 'Vulnérabilités et correctifs', sub: 'Scanner, prioriser, corriger, prouver.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'edr', dom: 'securite', phase: 'p2', title: 'EDR et durcissement', sub: 'Détection sur les postes et référentiels CIS.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'siem', dom: 'securite', phase: 'p2', title: 'Journaux et SIEM', sub: 'Centraliser, corréler, détecter.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'email', dom: 'securite', phase: 'p2', title: 'Sécurité de la messagerie', sub: 'SPF, DKIM, DMARC et anti-phishing.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'zerotrust', dom: 'reseau', phase: 'p2', title: 'Zero Trust et SASE', sub: 'ZTNA, SSE et accès au moindre privilège.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ransomware', dom: 'securite', phase: 'p2', title: 'Anatomie d\'un rançongiciel', sub: 'De l\'accès initial au chiffrement, et où couper.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'incident', dom: 'securite', phase: 'p2', title: 'Réponse à incident', sub: 'Les premières heures, contenir, communiquer, reconstruire.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'backup', dom: 'systemes', phase: 'p2', title: 'Sauvegarde et PRA', sub: '3-2-1, immuabilité, RPO/RTO et tests de restauration.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    // ---- Phase 3 : le cloud et le datacenter
    { id: 'cloud101', dom: 'cloud', phase: 'p3', title: 'Fondamentaux du cloud et FinOps', sub: 'Modèles, responsabilité partagée et maîtrise des coûts.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js', 'azure.js'] },
    { id: 'aws1', dom: 'cloud', phase: 'p3', title: 'AWS 1 : les briques', sub: 'IAM, VPC, EC2, S3.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'console-iam.js', 'console-ec2.js', 'console-s3.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'aws2', dom: 'cloud', phase: 'p3', title: 'AWS 2 : l\'architecture', sub: 'Multi-comptes, sécurité, haute disponibilité.', status: 'ready', files: ['course.css', 'sim.js', 'sim-services.js', 'sim-lab.js', 'console.js', 'console-identite.js', 'console-services.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'azure', dom: 'cloud', phase: 'p3', title: 'Azure', sub: 'Abonnements, réseau, machines virtuelles, identité.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js', 'pages.js'] },
    { id: 'cloudnet', dom: 'reseau', phase: 'p3', title: 'Réseau cloud', sub: 'VPC/VNet, peering, transit et connectivité hybride.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'dc', dom: 'systemes', phase: 'p3', title: 'Datacenter physique', sub: 'Énergie et onduleurs, refroidissement, baies, câblage et plan de capacité.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'vxlan', dom: 'reseau', phase: 'p3', title: 'Fabric VXLAN EVPN', sub: 'Leaf-spine, underlay, overlay et MP-BGP.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ha', dom: 'reseau', phase: 'p3', title: 'Haute disponibilité et répartition de charge', sub: 'HAProxy, VRRP et keepalived, clusters, sondes de santé et tests de bascule.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'auto', dom: 'reseau', phase: 'p3', title: 'Automatisation réseau', sub: 'YAML, Ansible, templates, API RESTCONF et Git.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cicd', dom: 'cloud', phase: 'p3', title: 'Ansible et CI/CD', sub: 'Automatiser les serveurs avec Ansible et livrer par pipeline GitLab CI ou GitHub Actions.', status: 'ready', files: ['course.css', 'sim.js', 'sim-ci.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'terraform', dom: 'cloud', phase: 'p3', title: 'Terraform', sub: 'L\'infrastructure décrite en code.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'containers', dom: 'cloud', phase: 'p3', title: 'Conteneurs et Kubernetes', sub: 'Docker, images, orchestration.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    // ---- Phase 4 : le rôle de responsable
    { id: 'itil', dom: 'pilotage', phase: 'p4', title: 'ITIL concret', sub: 'Incidents, changements, problèmes et CMDB.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'itam', dom: 'pilotage', phase: 'p4', title: 'Gestion du parc et des licences', sub: 'Inventaire, cycle de vie du matériel, contrats et conformité des licences.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'project', dom: 'pilotage', phase: 'p4', title: 'Mener un projet d\'infra', sub: 'Cadrage, risques, bascule et retour arrière.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'budget', dom: 'pilotage', phase: 'p4', title: 'Budget et achats', sub: 'Coût complet, renouvellements, contrats et SLA.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'risk', dom: 'pilotage', phase: 'p4', title: 'Analyse de risque et PSSI', sub: 'EBIOS Risk Manager, scénarios, plan de traitement et politique de sécurité.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'compliance', dom: 'pilotage', phase: 'p4', title: 'Conformité', sub: 'NIS2, ISO 27001 et RGPD en pratique.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'bcp', dom: 'pilotage', phase: 'p4', title: 'Continuité d\'activité', sub: 'PCA/PRA, analyse d\'impact et exercices de crise.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'lead', dom: 'pilotage', phase: 'p4', title: 'Piloter une équipe', sub: 'Équipe, prestataires et reporting à la direction.', status: 'ready', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);
