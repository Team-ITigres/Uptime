/* Banque de l'examen blanc ENARSI — 4.0 Infrastructure Services. Format et règles : tools/certif/EXAMEN.md. Questions originales. */
(function (G) {
'use strict';
const B = G.UPTIME_EXAM = G.UPTIME_EXAM || {}; B.enarsi = B.enarsi || {};
B.enarsi.serv = [
  { id: 'serv-001', pt: '4.4', see: 'enadhcp',
    q: "Les postes du VLAN 20 n'obtiennent aucune adresse. R1 relaie leurs demandes vers R2 (10.20.0.10), et un ping entre R1 et R2 fonctionne. Quelle est la cause ?",
    code: ["R1# show running-config interface GigabitEthernet0/0/1.20", "interface GigabitEthernet0/0/1.20", " encapsulation dot1Q 20", " ip address 10.20.20.1 255.255.255.0", " ip helper-address 10.20.0.10", "", "R2# show running-config | section ip dhcp", "ip dhcp excluded-address 10.20.20.1 10.20.20.10", "ip dhcp pool BUREAUX", " network 10.20.2.0 255.255.255.0", " default-router 10.20.20.1"],
    o: [
      { t: "Il manque `ip forward-protocol udp 67` sur R1", why: "`ip helper-address` relaie déjà les ports DHCP (UDP 67 et 68) par défaut. Cette commande n'apporterait rien ici." },
      { t: "L'exclusion retire toutes les adresses du pool", why: "Elle ne retire que dix adresses, de 10.20.20.1 à 10.20.20.10. Un pool /24 correct en garderait bien assez." },
      { t: "Aucun pool de R2 ne contient l'adresse du relais", ok: 1, why: "R1 inscrit 10.20.20.1 dans le champ `giaddr`, et R2 cherche un pool dont le réseau contient cette adresse. Or le pool annonce 10.20.2.0/24 au lieu de 10.20.20.0/24." },
      { t: "L'adresse du helper doit être un broadcast", why: "Un helper pointe normalement vers l'adresse unicast du serveur. C'est justement ce qui permet à la demande de traverser le routage." },
    ] },
  { id: 'serv-002', pt: '4.2', see: 'enamgmt',
    q: "La station de supervision interroge R1 en SNMPv3, au niveau authNoPriv, et n'obtient aucune donnée. La politique d'Aurora impose le chiffrement. Quelle correction respecte cette politique ?",
    code: ["R1# show snmp user", "User name: nms", "Engine ID: 8000000903005056A1B2C3", "storage-type: nonvolatile        active", "Authentication Protocol: SHA", "Privacy Protocol: None", "Group-name: SUPERVISION", "", "R1# show running-config | include snmp-server group", "snmp-server group SUPERVISION v3 priv"],
    o: [
      { t: "Recréer `nms` avec une clé `priv aes 128`, et passer la station en authPriv", ok: 1, why: "Le groupe exige le niveau `priv`, mais l'utilisateur n'a pas de protocole de chiffrement. Il faut une clé des deux côtés et des requêtes en authPriv." },
      { t: "Remplacer le groupe par `snmp-server group SUPERVISION v3 auth`", why: "Les requêtes authNoPriv seraient acceptées, mais les données circuleraient en clair : la politique ne serait plus respectée." },
      { t: "Ajouter `snmp-server community nms ro` et interroger R1 en v2c", why: "SNMPv2c envoie la community et les données en clair. Le contournement marcherait, contre la politique." },
      { t: "Ajouter `snmp-server enable traps` pour que R1 envoie ses données", why: "Cette commande active l'envoi de notifications. Elle ne change rien au niveau de sécurité exigé pour les lectures." },
    ] },
  { id: 'serv-003', pt: '4.3', see: 'enamgmt',
    q: "Les messages `%OSPF-5-ADJCHG` de R1 arrivent sur le serveur syslog, mais n'apparaissent jamais dans la liste affichée par `show logging`. Quelle commande les y fait apparaître ?",
    code: ["R1# show logging | include level", "    Console logging: level critical, 4 messages logged, xml disabled,", "    Monitor logging: level debugging, 0 messages logged, xml disabled,", "    Buffer logging:  level warnings, 37 messages logged, xml disabled,", "    Trap logging: level informational, 412 message lines logged"],
    o: [
      { t: "`logging trap notifications`", why: "Le niveau `trap` règle l'envoi vers le serveur syslog, qui reçoit déjà ces messages. Le tampon local ne change pas." },
      { t: "`logging buffered notifications`", ok: 1, why: "Le tampon garde les niveaux 0 à 4 (`warnings`). Le chiffre 5 de `%OSPF-5-ADJCHG` est la sévérité `notifications` : il faut monter le tampon à ce niveau." },
      { t: "`logging console notifications`", why: "Les messages s'afficheraient sur le port console. La liste de `show logging` vient du tampon en mémoire." },
      { t: "`logging buffered errors`", why: "Ce niveau est plus strict : le tampon ne garderait que les sévérités 0 à 3, donc encore moins de messages." },
    ] },
  { id: 'serv-004', pt: '4.5', see: 'enaperf',
    q: "La route par défaut de R1 est configurée mais absente de la table de routage. L'opérateur (198.51.100.1) répond pourtant au ping depuis R1. Quelle commande corrige la panne ?",
    code: ["R1# show running-config | section sla|track|ip route", "track 10 ip sla 10 reachability", "ip sla 10", " icmp-echo 198.51.100.1 source-interface GigabitEthernet0/0/0", " frequency 10", "ip route 0.0.0.0 0.0.0.0 198.51.100.1 track 10", "", "R1# show track 10", "Track 10", "  IP SLA 10 reachability", "  Reachability is Down", "    1 change, last change 00:12:41", "  Latest operation return code: Unknown"],
    o: [
      { t: "`ip sla responder` sur le routeur de l'opérateur", why: "Le responder sert à des mesures comme `udp-jitter`. Une sonde `icmp-echo` se contente d'une réponse ICMP ordinaire." },
      { t: "`track 10 ip sla 10 state` à la place de `reachability`", why: "Le mode `state` lit le même code de retour. Tant que la sonde n'a rien mesuré, l'objet reste Down." },
      { t: "`ip route 0.0.0.0 0.0.0.0 198.51.100.1 250 track 10`", why: "Une distance de 250 change la préférence de la route, pas sa condition : l'objet 10 est toujours Down." },
      { t: "`ip sla schedule 10 life forever start-time now`", ok: 1, why: "La sonde est définie mais jamais planifiée : son code de retour reste `Unknown`, l'objet suivi est Down et la route est retirée. La planification la démarre." },
    ] },
  { id: 'serv-005', pt: '4.6', see: 'enaperf', pick: 2,
    q: "Le nouveau collecteur d'Aurora (10.20.0.50) n'accepte que l'IPFIX, sur le port UDP 4739. Il ne reçoit rien d'exploitable de R1. Quelles commandes faut-il saisir dans le flow exporter ?",
    code: ["flow exporter VERS-COLLECTEUR", " destination 10.20.0.50", " source Loopback0", " transport udp 2055", "!", "flow monitor TRAFIC", " exporter VERS-COLLECTEUR", " record netflow ipv4 original-input", "!", "interface GigabitEthernet0/0/1", " ip flow monitor TRAFIC input"],
    o: [
      { t: "`export-protocol netflow-v5`", why: "NetFlow v5 a un format fixe, différent de l'IPFIX : le collecteur ne saurait pas le lire." },
      { t: "`export-protocol ipfix`", ok: 1, why: "Sans cette ligne, l'exporter envoie du NetFlow v9, le format par défaut. L'IPFIX doit être demandé explicitement." },
      { t: "`template data timeout 60`", why: "Les templates seraient renvoyés plus souvent, mais toujours dans le mauvais format et vers le mauvais port." },
      { t: "`transport udp 4739`", ok: 1, why: "L'exporter vise le port 2055, alors que le collecteur écoute sur 4739. La nouvelle valeur remplace l'ancienne." },
      { t: "`option interface-table`", why: "Cette option ajoute la correspondance entre index et noms d'interfaces. Elle ne règle ni le format ni le port." },
    ] },
  { id: 'serv-006', pt: '4.1.b', see: 'enamgmt',
    q: "Ines ouvre une session SSH sur R1 avec le compte `ops`, mais la copie d'une image depuis son poste avec `scp -O` est refusée. Quelle commande manque sur R1 ?",
    code: ["aaa new-model", "aaa authentication login default local", "aaa authorization exec default local", "username ops privilege 15 secret 9 $9$...", "ip ssh version 2", "line vty 0 4", " transport input ssh"],
    o: [
      { t: "`ip ssh source-interface Loopback0`", why: "Cette commande fixe l'adresse source des sessions SSH ouvertes par R1. Ici, c'est le poste qui ouvre la session." },
      { t: "`ip scp server enable`", ok: 1, why: "SCP passe par SSH, mais le serveur SCP d'IOS XE est désactivé par défaut. Le compte a déjà le niveau 15 et l'autorisation exec nécessaires." },
      { t: "`transport input all`", why: "Ce réglage ouvrirait aussi Telnet sur les lignes vty. SCP n'a besoin que de SSH, déjà autorisé." },
      { t: "`ip http secure-server`", why: "Elle active le serveur HTTPS (interface web, RESTCONF). Le client `scp` ne l'utilise pas." },
    ] },
];
})(typeof window !== 'undefined' ? window : globalThis);
