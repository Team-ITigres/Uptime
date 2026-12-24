/* Annexe II.E : une ligne par élément exigé (tableau du plan, tools/bts/SISR.md). { id, need, how, from palier minimal, see cours } */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.labo = B.labo || {};
B.labo.annexe = [
  ['Le système de l\'organisation', [
    { id: 'a-auth', need: 'Service d\'authentification', how: 'Active Directory sur Windows Server : un seul compte pour toutes les machines. Au palier 3, ajoute un serveur RADIUS (rôle NPS de Windows, ou FreeRADIUS) qui vérifie ce compte à la connexion au Wi-Fi.', from: 1, see: ['btsdroits', 'btssrvwin', 'btswifi'] },
    { id: 'a-sgbd', need: 'SGBD', how: 'MariaDB sur Debian. Un SGBD est le logiciel qui range les données en tables. GLPI et Nextcloud, plus bas, s\'en servent.', from: 1, see: ['btssql', 'btssrvlin'] },
    { id: 'a-net', need: 'Accès sécurisé à internet', how: 'Le pare-feu OPNsense entre ton labo et ta box : tout est bloqué, sauf ce que tu autorises.', from: 1, see: ['btsparefeu'] },
    { id: 'a-collab', need: 'Environnement de travail collaboratif', how: 'Nextcloud sur Debian : fichiers partagés, agenda, contacts.', from: 1, see: ['btsprojet', 'btscloud'] },
    { id: 'a-deux', need: 'Deux serveurs de systèmes différents, dont un open source', how: 'Debian 13 (open source, au code public) et Windows Server 2025. Le référentiel accepte qu\'ils soient virtualisés.', from: 1, see: ['btssrvlin', 'btssrvwin'] },
    { id: 'a-bak', need: 'Solution de sauvegarde', how: 'Au palier 1, exporte tes VM sur un disque externe. Au palier 2, sauvegarde programmée de Proxmox, puis Proxmox Backup Server.', from: 1, see: ['btssauve'] },
    { id: 'a-acces', need: 'Ressources à accès sécurisé et soumis à habilitation', how: 'Des dossiers partagés dont l\'accès dépend du groupe : la comptabilité ouvre le sien, pas celui de la direction.', from: 1, see: ['btsdroits'] },
    { id: 'a-term', need: 'Deux types de terminaux, dont un mobile', how: 'Un poste client, et ton téléphone sur le Wi-Fi du labo.', from: 3, see: ['btsposte', 'btswifi'] },
  ]],
  ['La sécurité', [
    { id: 'a-inc', need: 'Gestion des incidents', how: 'GLPI sur Debian : chaque panne devient un ticket suivi jusqu\'à sa solution.', from: 1, see: ['btssupport', 'btsreponse'] },
    { id: 'a-ids', need: 'Détection et prévention des intrusions', how: 'Suricata, déjà intégré à OPNsense. D\'abord en détection (il prévient), puis en prévention (il bloque).', from: 1, see: ['btsdetect'] },
    { id: 'a-chif', need: 'Chiffrement', how: 'HTTPS sur tes sites, avec une autorité de certification à toi, et un tunnel VPN.', from: 1, see: ['btsidentite', 'btsvpn'] },
    { id: 'a-trame', need: 'Analyse de trafic, logiciel d\'analyse de trames', how: 'Wireshark sur le poste client. Une trame est un paquet de données qui passe sur le câble : Wireshark l\'ouvre.', from: 1, see: ['btsreseau', 'btsdetect'] },
    { id: 'a-perim', need: 'Plusieurs périmètres de sécurité', how: 'Deux zones au palier 1 (réseau interne et DMZ), quatre ou plus avec les VLAN et un switch.', from: 1, see: ['btsvlan', 'btsparefeu'] },
  ]],
  ['Le service rendu', [
    { id: 'a-sla', need: 'Service avec contrat, contraintes de sécurité et de haute disponibilité', how: 'Une page qui promet : « l\'intranet est ouvert de 8 h à 19 h, rétabli en une heure ». Puis deux serveurs web pour tenir la promesse.', from: 2, see: ['btsconcevoir', 'btsha'] },
    { id: 'a-conf', need: 'Gestion des configurations', how: 'Ansible pour décrire et appliquer les réglages, Git pour garder chaque version. GLPI pour savoir quelle machine a quoi.', from: 1, see: ['btsparc', 'btsauto'] },
    { id: 'a-adm', need: 'Administration à distance sécurisée', how: 'SSH par clé vers Linux et le switch, bureau à distance vers Windows. Seulement depuis la zone administration ou le VPN.', from: 1, see: ['btssrvlin', 'btssrvwin', 'btsvpn'] },
    { id: 'a-sup', need: 'Supervision avec remontée d\'alertes', how: 'Centreon ou Zabbix sur une VM. Fais-toi envoyer une alerte, puis éteins un serveur pour la voir arriver.', from: 2, see: ['btssuperv'] },
    { id: 'a-pub', need: 'Accès sécurisé à un service, interne ou externe', how: 'L\'intranet en HTTPS dans la DMZ, joint depuis le côté extérieur du pare-feu par une seule règle.', from: 1, see: ['btsparefeu', 'btsvpn'] },
    { id: 'a-ha', need: 'Continuité d\'un service, tolérance de panne, répartition de charge', how: 'HAProxy partage les visites entre deux serveurs web. Keepalived ajoute un second répartiteur, qui prend le relais si le premier tombe.', from: 2, see: ['btssauve', 'btsha'] },
  ]],
  ['Au moins une de ces solutions', [
    { id: 'a-choix', need: 'Au moins une parmi : liaison sécurisée entre deux sites ; déploiement des postes ; procédures automatisées par script ; détection d\'intrusions', how: 'Deux pare-feu OPNsense reliés par un VPN ; FOG pour installer un poste par le réseau ; un script qui crée les comptes ; ou Suricata. Une seule suffit, mais bien maîtrisée.', from: 1, see: ['btsvpn', 'btsdeploy', 'btsscript', 'btsauto', 'btsdetect'] },
  ]],
];
})(typeof window !== 'undefined' ? window : globalThis);
