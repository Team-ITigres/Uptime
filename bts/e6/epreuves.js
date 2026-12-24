/* Module E6 : les dix épreuves d'entraînement, en résumé. Le contenu complet de chacune est dans bts/e6/ep-<id>.js, chargé à l'ouverture.
   from : réalisation type de bts/labo/realisations.js dont part le jury ; palier : matériel du module labo ; warm : mission du cours pour
   s'échauffer ; obj : objectifs à cocher, [identifiant stable, texte]. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6.epreuves = [
  {
    id: "vlan", n: 1, theme: "VLAN et routage", title: "Une salle de formation au deuxième étage", from: "reseau", palier: 3,
    text: "Ajouter deux réseaux, les router, et laisser passer seulement ce qui est utile.",
    see: ["btsvlan", "btsroutage"], warm: ["btsvlan-5", "La porte entre les VLAN"],
    comp: ["B2.1.a", "B2.1.b", "B2.1.f", "B2.2.a", "B2.2.e", "B2.3.a"],
    obj: [
      ["o-vlan-1", "Les VLAN 50 et 70 existent sur le switch, avec un nom, et leurs ports sont en mode accès."],
      ["o-vlan-2", "Le trunk vers le routeur porte les anciens VLAN et les deux nouveaux, rien de plus."],
      ["o-vlan-3", "Chaque nouveau réseau a sa passerelle sur le routeur."],
      ["o-vlan-4", "La salle de formation ouvre le partage et le web, et rien d'autre chez Aurora."],
      ["o-vlan-5", "Un visiteur ouvre un site internet et ne joint aucune machine d'Aurora, serveur de noms mis à part."],
      ["o-vlan-6", "Les bureaux travaillent comme avant, et les deux configurations sont enregistrées."],
    ],
  },
  {
    id: "dhcp", n: 2, theme: "DHCP et DNS", title: "Le stand du stade sans fiche d'adresses", from: "annuaire", palier: 1,
    text: "Distribuer les adresses et donner des noms aux machines d'un petit site.",
    see: ["btsservices", "btsip"], warm: ["btsservices-4", "L'annuaire de l'atelier"],
    comp: ["B2.1.a", "B2.1.d", "B2.1.f", "B2.2.a", "B2.2.d", "B2.2.e"],
    obj: [
      ["o-dhcp-1", "Un seul serveur DHCP répond sur le réseau du stand."],
      ["o-dhcp-2", "Un poste reçoit une adresse de la plage, la passerelle, le DNS et le domaine."],
      ["o-dhcp-3", "La caisse garde toujours la même adresse, grâce à une réservation."],
      ["o-dhcp-4", "Les noms du stand sont traduits, alias compris."],
      ["o-dhcp-5", "Les noms d'internet sont traduits aussi, par le redirecteur."],
      ["o-dhcp-6", "Les deux services reviennent seuls après un redémarrage du serveur."],
    ],
  },
  {
    id: "annuaire", n: 3, theme: "Annuaire et droits", title: "L'équipe Événements arrive lundi", from: "annuaire", palier: 1,
    text: "Créer comptes, groupes et dossiers, avec un sous-dossier que tout le monde ne doit pas voir.",
    see: ["btsdroits", "btssrvwin"], warm: ["btsdroits-8", "Le centre de formation ouvre lundi"],
    comp: ["B2.1.a", "B2.1.c", "B2.1.f", "B2.2.a", "B2.2.d", "B2.2.e", "B2.3.a"],
    obj: [
      ["o-annuaire-1", "Les trois comptes existent, actifs, avec un mot de passe à changer à la première connexion."],
      ["o-annuaire-2", "Le compte du stagiaire s'arrête seul à la fin de sa convention."],
      ["o-annuaire-3", "Aucun droit n'est donné à une personne : seulement à des groupes."],
      ["o-annuaire-4", "Une salariée permanente écrit dans Evenements et dans Contrats."],
      ["o-annuaire-5", "Le stagiaire écrit dans Evenements, ne voit pas Contrats et n'y entre pas."],
      ["o-annuaire-6", "La direction lit les deux dossiers sans pouvoir les modifier."],
    ],
  },
  {
    id: "deploy", n: 4, theme: "Déploiement", title: "Les postes d'accueil du gymnase", from: "annuaire", palier: 2,
    text: "Installer un poste par le réseau, avec son logiciel, sans rien cliquer dessus.",
    see: ["btsdeploy", "btsprojet"], warm: ["btsdeploy-4", "Installer sans clic"],
    comp: ["B2.1.a", "B2.1.f", "B2.2.a", "B2.2.d", "B2.2.e", "B2.2.f", "B2.3.b"],
    obj: [
      ["o-deploy-1", "Le logiciel s'installe à la main en silence, avec un code de retour lu et compris."],
      ["o-deploy-2", "Un snapin fait la même installation depuis le serveur."],
      ["o-deploy-3", "Le poste pilote reçoit l'image par le réseau, et aucun autre poste n'est touché."],
      ["o-deploy-4", "Le poste porte le nom prévu et il est membre du domaine."],
      ["o-deploy-5", "Une personne du domaine ouvre sa session et lance le logiciel."],
      ["o-deploy-6", "La procédure est écrite, avec le retour arrière."],
    ],
  },
  {
    id: "sauve", n: 5, theme: "Sauvegarde", title: "Les documents du service billetterie", from: "dispo", palier: 1,
    text: "Sauvegarder des fichiers et une base chaque nuit, ailleurs, et prouver qu'on sait restaurer.",
    see: ["btssauve", "btssrvlin", "btsscript"], warm: ["btssauve-5", "Trois copies, dont une au coffre"],
    comp: ["B2.1.a", "B2.1.d", "B2.1.f", "B2.2.b", "B2.2.d", "B2.2.e", "B2.3.b", "B2.3.c"],
    obj: [
      ["o-sauve-1", "Une commande unique sauvegarde les partages et la base."],
      ["o-sauve-2", "La copie est sur srv-sauve, et son empreinte y est vérifiée."],
      ["o-sauve-3", "Chaque passage laisse une ligne datée dans un journal, réussite ou erreur."],
      ["o-sauve-4", "La tâche est planifiée la nuit, et les copies de plus de 14 jours disparaissent."],
      ["o-sauve-5", "Un fichier et la base ont été restaurés à part, à partir de srv-sauve, et comparés."],
      ["o-sauve-6", "La durée de la restauration est mesurée et comparée au délai demandé."],
    ],
  },
  {
    id: "superv", n: 6, theme: "Supervision", title: "Savoir avant les guichets", from: "supervision", palier: 2,
    text: "Surveiller un nouveau serveur, prévenir la bonne personne, et le prouver par une panne.",
    see: ["btssuperv", "btssrvlin"], warm: ["btssuperv-3", "Un serveur de plus à l'écran"],
    comp: ["B2.1.a", "B2.1.d", "B2.1.f", "B2.2.a", "B2.2.e", "B2.3.a", "B2.3.c", "B2.3.d", "B2.3.e"],
    obj: [
      ["o-superv-1", "L'agent SNMP du serveur répond à la supervision, et à elle seule."],
      ["o-superv-2", "Processeur, mémoire, disque et site web sont affichés avec un état normal."],
      ["o-superv-3", "Les seuils du disque sont ceux de la demande, et tu sais les justifier."],
      ["o-superv-4", "Une panne provoquée du site déclenche un seul message, à la bonne personne."],
      ["o-superv-5", "Le retour à la normale est signalé."],
      ["o-superv-6", "La fiche de réaction dit quoi faire quand l'alerte tombe."],
    ],
  },
  {
    id: "ha", n: 7, theme: "Haute disponibilité", title: "Un répartiteur, c'est encore un point faible", from: "dispo", palier: 2,
    text: "Doubler le répartiteur de charge, avec une adresse qui passe de l'un à l'autre.",
    see: ["btsha", "btssrvlin"], warm: ["btsha-5", "Deux gardiens, une adresse"],
    comp: ["B2.1.b", "B2.1.d", "B2.1.e", "B2.1.f", "B2.2.b", "B2.2.e", "B2.3.d", "B2.3.e"],
    obj: [
      ["o-ha-1", "Les deux répartiteurs ont exactement la même configuration HAProxy."],
      ["o-ha-2", "L'adresse partagée est portée par un seul répartiteur à la fois."],
      ["o-ha-3", "L'arrêt du service HAProxy fait basculer l'adresse, pas seulement l'arrêt de la machine."],
      ["o-ha-4", "Le site revient en moins de 10 secondes, durée mesurée."],
      ["o-ha-5", "L'arrêt d'un serveur web ne se voit pas depuis le poste client."],
      ["o-ha-6", "Tout est revenu à l'état normal à la fin, et les services démarrent seuls."],
    ],
  },
  {
    id: "vpn", n: 8, theme: "VPN", title: "La commerciale travaille depuis le train", from: "sites", palier: 1,
    text: "Donner un accès distant chiffré, limité à un seul service.",
    see: ["btsvpn", "btsparefeu"], warm: ["btsvpn-5", "Thomas prend le train"],
    comp: ["B2.1.a", "B2.1.b", "B2.1.c", "B2.1.f", "B2.2.a", "B2.2.d", "B2.2.e", "B2.3.a"],
    obj: [
      ["o-vpn-1", "Le tunnel WireGuard s'établit depuis l'extérieur du pare-feu."],
      ["o-vpn-2", "Un seul port est ouvert côté internet : UDP 51820."],
      ["o-vpn-3", "La commerciale ouvre le dossier partagé par le tunnel."],
      ["o-vpn-4", "Elle ne joint aucune autre machine ni aucun autre port, preuve à l'appui."],
      ["o-vpn-5", "Les clés privées ne sont lisibles que par l'administrateur, et n'ont jamais voyagé."],
      ["o-vpn-6", "Le tunnel et le filtrage reviennent après un redémarrage."],
    ],
  },
  {
    id: "dmz", n: 9, theme: "Pare-feu et DMZ", title: "Le site des prêts quitte le réseau interne", from: "reseau", palier: 1,
    text: "Déplacer un serveur web dans une zone à part, et n'ouvrir que deux portes.",
    see: ["btsparefeu", "btssrvlin"], warm: ["btsparefeu-4", "La billetterie s'ouvre au monde"],
    comp: ["B2.1.a", "B2.1.b", "B2.1.f", "B2.2.a", "B2.2.d", "B2.2.e", "B2.2.f", "B2.3.c"],
    obj: [
      ["o-dmz-1", "La zone DMZ existe, avec son réseau, et le serveur web y est."],
      ["o-dmz-2", "Le site s'ouvre depuis l'extérieur en HTTPS, et aucun autre port ne répond."],
      ["o-dmz-3", "Le serveur web lit sa base sur le port 3306, et ce port seulement."],
      ["o-dmz-4", "Le serveur web ne joint ni les postes, ni la page du pare-feu."],
      ["o-dmz-5", "Les tentatives refusées apparaissent dans le journal."],
      ["o-dmz-6", "La configuration du pare-feu est sauvegardée avant et après."],
    ],
  },
  {
    id: "script", n: 10, theme: "Script", title: "Les départs que personne ne traite", from: "annuaire", palier: 1,
    text: "Automatiser la fin de contrat dans l'annuaire, sans rien supprimer et avec un essai à blanc.",
    see: ["btsscript", "btsdroits"], warm: ["btsscript-7", "Les comptes qui auraient dû s'éteindre"],
    comp: ["B2.1.a", "B2.1.f", "B2.2.d", "B2.2.e", "B2.3.a", "B2.3.b", "B2.3.c"],
    obj: [
      ["o-script-1", "L'essai à blanc annonce les actions et ne change rien."],
      ["o-script-2", "Les comptes partis sont désactivés, retirés de leurs groupes et rangés dans Departs."],
      ["o-script-3", "Un départ prévu plus tard n'est pas touché."],
      ["o-script-4", "Un nom inconnu ou une date illisible n'arrête pas le script."],
      ["o-script-5", "Un second passage ne change rien et ne provoque pas d'erreur."],
      ["o-script-6", "La tâche est planifiée et chaque action est datée dans le journal."],
    ],
  },
];
})(typeof window !== 'undefined' ? window : globalThis);
