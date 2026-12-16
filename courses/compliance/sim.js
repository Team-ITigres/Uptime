/* Uptime · Conformité (NIS2, ISO 27001, RGPD) — modèle métier pur (sans DOM), namespace G.CPL.
   Contenu : horloge simulée, SHA-256, référentiels (Annexe A ISO/IEC 27001:2022, NIS2 art. 21, RGPD),
   monde GRC d'Aurora (périmètre, actifs, risques, SoA, registre art. 30, AIPD, violations, NC),
   hôtes techniques : srv-web01 (Debian 12) et SRV-AD01 (Windows Server 2022), évaluateurs OpenSCAP,
   Lynis et auditd, actions de la console (act) et assistants des objectifs (api). */
(function (G) {
'use strict';
const CPL = G.CPL = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (n, w = 2) => String(n).padStart(w, '0');
// Horloge : minutes depuis le 1er décembre 2026 00:00 (heure de Paris, CET = UTC+1 en décembre)
const T0 = Date.UTC(2026, 11, 1, 0, 0) - 3600e3;
const at = (d, h, m = 0) => (d - 1) * 1440 + h * 60 + m;
const toDate = min => new Date(T0 + min * 60e3 + 3600e3);
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = min => { const d = toDate(min); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const fmtD = min => fmt(min).slice(0, 10);
const fmtHM = min => fmt(min).slice(11);
const iso = min => { const d = toDate(min); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const isoT = (min, s = 0) => `${iso(min)}T${fmtHM(min)}:${pad(s)}+01:00`;
const dayFr = min => DAYS_FR[toDate(min).getUTCDay()];
const unixDate = (min, s = 0) => { const d = toDate(min); return `${DAYS_EN[d.getUTCDay()]} ${MON_EN[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${fmtHM(min)}:${pad(s)} CET ${d.getUTCFullYear()}`; };
const auditStamp = (min, s, ms, serial) => { const d = toDate(min); return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${d.getUTCFullYear()} ${fmtHM(min)}:${pad(s)}.${pad(ms, 3)}:${serial}`; };
const epoch = (min, s = 0) => Math.floor((T0 + min * 60e3) / 1000) + s;
const durFr = m => { m = Math.round(m); const neg = m < 0; m = Math.abs(m); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60; const s = (d ? d + ' j ' : '') + (d || h ? h + ' h ' : '') + pad(mm) + ' min'; return neg ? 'dépassé de ' + s : s; };
// Générateur déterministe (graine) pour les journaux produits par code
const rng = seed => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// SHA-256 (FIPS 180-4) sur l'encodage UTF-8 d'une chaîne
const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function utf8(s) { const out = []; for (let i = 0; i < s.length; i++) { let c = s.charCodeAt(i); if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); } if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else out.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return out; }
function sha256(str) {
  const b = utf8(String(str)); const l = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; const w = new Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0; const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const sizeOf = s => utf8(String(s || '')).length;

CPL.util = { clone, pad, at, fmt, fmtD, fmtHM, iso, isoT, dayFr, unixDate, auditStamp, epoch, durFr, rng, sha256, sizeOf };

// ===================================================================== référentiel ISO/IEC 27001:2022 — Annexe A (93 mesures)
// [n°, intitulé (traduction NF EN ISO/IEC 27001:2023), objet résumé]
const ANNEX_A = [
  ['5.1', 'Politiques de sécurité de l\'information', 'Politique générale et politiques thématiques approuvées par la direction, publiées et revues.'],
  ['5.2', 'Fonctions et responsabilités liées à la sécurité de l\'information', 'Rôles définis et attribués selon les besoins de l\'organisation.'],
  ['5.3', 'Séparation des tâches', 'Séparer les tâches et domaines de responsabilité incompatibles.'],
  ['5.4', 'Responsabilités de la direction', 'La direction exige l\'application de la sécurité par tout le personnel.'],
  ['5.5', 'Contacts avec les autorités', 'Contacts établis et entretenus avec les autorités compétentes (ANSSI, CNIL, police).'],
  ['5.6', 'Contacts avec des groupes d\'intérêt spécifiques', 'Liens avec forums et associations de sécurité (CERT, CLUSIF, Campus Cyber).'],
  ['5.7', 'Renseignement sur les menaces', 'Collecter et analyser les informations sur les menaces (nouvelle mesure 2022).'],
  ['5.8', 'Sécurité de l\'information dans la gestion de projet', 'Intégrer la sécurité dans tous les projets.'],
  ['5.9', 'Inventaire des informations et autres actifs associés', 'Inventaire tenu à jour, avec propriétaires.'],
  ['5.10', 'Utilisation correcte des informations et autres actifs associés', 'Règles d\'usage acceptable documentées et appliquées.'],
  ['5.11', 'Restitution des actifs', 'Restitution des actifs au départ ou au changement de fonction.'],
  ['5.12', 'Classification des informations', 'Classer selon les besoins de confidentialité, intégrité, disponibilité.'],
  ['5.13', 'Marquage des informations', 'Procédures de marquage cohérentes avec la classification.'],
  ['5.14', 'Transfert des informations', 'Règles et accords pour tous les moyens de transfert.'],
  ['5.15', 'Contrôle d\'accès', 'Règles de contrôle d\'accès physique et logique fondées sur le besoin.'],
  ['5.16', 'Gestion des identités', 'Cycle de vie complet des identités.'],
  ['5.17', 'Informations d\'authentification', 'Attribution et gestion des secrets d\'authentification (mots de passe, jetons).'],
  ['5.18', 'Droits d\'accès', 'Attribution, revue périodique, modification et retrait des droits.'],
  ['5.19', 'Sécurité de l\'information dans les relations avec les fournisseurs', 'Gérer les risques liés aux fournisseurs.'],
  ['5.20', 'La sécurité de l\'information dans les accords conclus avec les fournisseurs', 'Exigences de sécurité contractualisées avec chaque fournisseur.'],
  ['5.21', 'Gestion de la sécurité de l\'information dans la chaîne d\'approvisionnement TIC', 'Maîtriser les risques de la chaîne d\'approvisionnement des produits et services TIC.'],
  ['5.22', 'Surveillance, revue et gestion des changements des services fournisseurs', 'Suivre et revoir la prestation et ses changements.'],
  ['5.23', 'Sécurité de l\'information dans l\'utilisation de services en nuage', 'Acquisition, usage, gestion et sortie des services cloud (nouvelle mesure 2022).'],
  ['5.24', 'Planification et préparation de la gestion des incidents liés à la sécurité de l\'information', 'Processus, rôles et responsabilités de gestion des incidents.'],
  ['5.25', 'Évaluation des événements liés à la sécurité de l\'information et prise de décision', 'Qualifier les événements en incidents.'],
  ['5.26', 'Réponse aux incidents liés à la sécurité de l\'information', 'Répondre selon des procédures documentées.'],
  ['5.27', 'Tirer des enseignements des incidents liés à la sécurité de l\'information', 'Retour d\'expérience pour renforcer les mesures.'],
  ['5.28', 'Recueil de preuves', 'Identifier, collecter, acquérir et préserver les preuves.'],
  ['5.29', 'Sécurité de l\'information durant une perturbation', 'Maintenir la sécurité pendant une crise.'],
  ['5.30', 'Préparation des TIC pour la continuité d\'activité', 'Planifier, tester et maintenir la continuité TIC (nouvelle mesure 2022).'],
  ['5.31', 'Exigences légales, statutaires, réglementaires et contractuelles', 'Identifier et tenir à jour les exigences applicables (NIS2, RGPD…).'],
  ['5.32', 'Droits de propriété intellectuelle', 'Protéger la propriété intellectuelle et respecter les licences.'],
  ['5.33', 'Protection des enregistrements', 'Protéger les enregistrements contre la perte, la destruction, la falsification.'],
  ['5.34', 'Protection de la vie privée et des données à caractère personnel (DCP)', 'Respecter les exigences de protection des DCP.'],
  ['5.35', 'Révision indépendante de la sécurité de l\'information', 'Revue indépendante à intervalles planifiés ou lors de changements importants.'],
  ['5.36', 'Conformité aux politiques, règles et normes de sécurité de l\'information', 'Vérifier régulièrement la conformité.'],
  ['5.37', 'Procédures d\'exploitation documentées', 'Documenter et rendre disponibles les procédures d\'exploitation.'],
  ['6.1', 'Sélection des candidats', 'Vérifications des antécédents proportionnées au poste.'],
  ['6.2', 'Termes et conditions du contrat de travail', 'Responsabilités de sécurité dans les contrats.'],
  ['6.3', 'Sensibilisation, enseignement et formation en sécurité de l\'information', 'Sensibilisation et formation adaptées et régulières.'],
  ['6.4', 'Processus disciplinaire', 'Processus formalisé et communiqué.'],
  ['6.5', 'Responsabilités consécutivement à la fin ou à la modification du contrat de travail', 'Obligations qui subsistent après le départ.'],
  ['6.6', 'Accords de confidentialité ou de non-divulgation', 'Accords identifiés, documentés, revus et signés.'],
  ['6.7', 'Travail à distance', 'Mesures de sécurité pour le travail hors des locaux.'],
  ['6.8', 'Déclaration des événements liés à la sécurité de l\'information', 'Mécanisme de signalement rapide par le personnel.'],
  ['7.1', 'Périmètres de sécurité physique', 'Définir et utiliser des périmètres de sécurité.'],
  ['7.2', 'Les entrées physiques', 'Contrôles d\'entrée et points d\'accès protégés.'],
  ['7.3', 'Sécurisation des bureaux, des salles et des installations', 'Concevoir et mettre en œuvre la sécurité physique des locaux.'],
  ['7.4', 'Surveillance de la sécurité physique', 'Surveiller en continu les locaux contre les accès non autorisés (nouvelle mesure 2022).'],
  ['7.5', 'Protection contre les menaces physiques et environnementales', 'Incendie, inondation, catastrophes, actes malveillants.'],
  ['7.6', 'Travail dans les zones sécurisées', 'Mesures propres au travail en zone sécurisée.'],
  ['7.7', 'Bureau propre et écran vide', 'Règles de bureau propre et de verrouillage d\'écran.'],
  ['7.8', 'Emplacement et protection du matériel', 'Matériel installé et protégé de manière sûre.'],
  ['7.9', 'Sécurité des actifs hors des locaux', 'Protéger les actifs utilisés à l\'extérieur.'],
  ['7.10', 'Supports de stockage', 'Gérer tout le cycle de vie des supports amovibles.'],
  ['7.11', 'Services généraux', 'Protéger contre les coupures et défaillances (électricité, climatisation).'],
  ['7.12', 'Sécurité du câblage', 'Protéger le câblage d\'alimentation et de données.'],
  ['7.13', 'Maintenance du matériel', 'Entretenir le matériel pour garantir sa disponibilité et son intégrité.'],
  ['7.14', 'Élimination ou recyclage sécurisé(e) du matériel', 'Effacer de manière sûre avant réemploi ou destruction.'],
  ['8.1', 'Terminaux finaux des utilisateurs', 'Protéger les informations stockées sur les terminaux, traitées ou accessibles par eux.'],
  ['8.2', 'Droits d\'accès privilégiés', 'Restreindre et gérer l\'attribution des droits privilégiés.'],
  ['8.3', 'Restriction d\'accès aux informations', 'Restreindre l\'accès selon la politique de contrôle d\'accès.'],
  ['8.4', 'Accès aux codes source', 'Gérer de manière appropriée l\'accès en lecture et en écriture au code source.'],
  ['8.5', 'Authentification sécurisée', 'Technologies et procédures d\'authentification sécurisée (MFA).'],
  ['8.6', 'Dimensionnement', 'Surveiller et ajuster l\'utilisation des ressources.'],
  ['8.7', 'Protection contre les programmes malveillants', 'Protection contre les maliciels, soutenue par la sensibilisation.'],
  ['8.8', 'Gestion des vulnérabilités techniques', 'Obtenir l\'information, évaluer l\'exposition et corriger.'],
  ['8.9', 'Gestion des configurations', 'Établir, documenter, mettre en œuvre, surveiller et revoir les configurations de sécurité (nouvelle mesure 2022).'],
  ['8.10', 'Suppression des informations', 'Supprimer les informations qui ne sont plus nécessaires (nouvelle mesure 2022).'],
  ['8.11', 'Masquage des données', 'Masquer les données selon la politique de contrôle d\'accès (nouvelle mesure 2022).'],
  ['8.12', 'Prévention de la fuite de données', 'Détecter et prévenir la divulgation non autorisée (nouvelle mesure 2022).'],
  ['8.13', 'Sauvegarde des informations', 'Sauvegardes maintenues et testées régulièrement.'],
  ['8.14', 'Redondance des moyens de traitement de l\'information', 'Redondance suffisante pour satisfaire les exigences de disponibilité.'],
  ['8.15', 'Journalisation', 'Produire, conserver, protéger et analyser les journaux d\'activités, d\'exceptions et d\'événements.'],
  ['8.16', 'Activités de surveillance', 'Surveiller réseaux, systèmes et applications pour détecter les comportements anormaux (nouvelle mesure 2022).'],
  ['8.17', 'Synchronisation des horloges', 'Synchroniser les horloges sur des sources de temps approuvées.'],
  ['8.18', 'Utilisation de programmes utilitaires à privilèges', 'Restreindre et contrôler les utilitaires capables de contourner les mesures.'],
  ['8.19', 'Installation de logiciels sur des systèmes en exploitation', 'Gérer l\'installation de logiciels en production.'],
  ['8.20', 'Sécurité des réseaux', 'Sécuriser, gérer et contrôler les réseaux et leurs équipements.'],
  ['8.21', 'Sécurité des services réseau', 'Identifier, mettre en œuvre et surveiller les mécanismes de sécurité des services réseau.'],
  ['8.22', 'Cloisonnement des réseaux', 'Séparer les groupes de services, d\'utilisateurs et de systèmes.'],
  ['8.23', 'Filtrage Web', 'Gérer l\'accès aux sites externes (nouvelle mesure 2022).'],
  ['8.24', 'Utilisation de la cryptographie', 'Règles d\'usage de la cryptographie et de gestion des clés.'],
  ['8.25', 'Cycle de vie de développement sécurisé', 'Règles de développement sécurisé des logiciels et systèmes.'],
  ['8.26', 'Exigences de sécurité des applications', 'Identifier, spécifier et approuver les exigences de sécurité applicatives.'],
  ['8.27', 'Principes d\'ingénierie et d\'architecture des systèmes sécurisés', 'Principes d\'ingénierie documentés et appliqués.'],
  ['8.28', 'Codage sécurisé', 'Appliquer des principes de codage sécurisé (nouvelle mesure 2022).'],
  ['8.29', 'Tests de sécurité dans le développement et l\'acceptation', 'Processus de tests de sécurité définis et appliqués.'],
  ['8.30', 'Développement externalisé', 'Diriger, surveiller et revoir les développements confiés à des tiers.'],
  ['8.31', 'Séparation des environnements de développement, de test et de production', 'Séparer et sécuriser les environnements.'],
  ['8.32', 'Gestion des changements', 'Soumettre les changements à des procédures de gestion.'],
  ['8.33', 'Informations de test', 'Sélectionner, protéger et gérer les informations de test.'],
  ['8.34', 'Protection des systèmes d\'information en cours d\'audit et de test', 'Planifier et convenir des tests d\'audit sur les systèmes en exploitation.'],
];
const THEMES = { 5: 'Organisationnelles', 6: 'Liées aux personnes', 7: 'Physiques', 8: 'Technologiques' };
const NEW_2022 = ['5.7', '5.23', '5.30', '7.4', '8.9', '8.10', '8.11', '8.12', '8.16', '8.23', '8.28'];
CPL.ANNEX_A = ANNEX_A; CPL.THEMES = THEMES; CPL.NEW_2022 = NEW_2022;
CPL.ctl = id => ANNEX_A.find(c => c[0] === id);
CPL.theme = id => THEMES[String(id).split('.')[0]];
CPL.CLAUSES = [
  ['4', 'Contexte de l\'organisation', '4.1 enjeux (dont le changement climatique, amendement 2024), 4.2 parties intéressées, 4.3 domaine d\'application, 4.4 SMSI'],
  ['5', 'Leadership', '5.1 leadership et engagement, 5.2 politique, 5.3 rôles et autorités'],
  ['6', 'Planification', '6.1.2 appréciation des risques, 6.1.3 traitement des risques et déclaration d\'applicabilité, 6.2 objectifs, 6.3 planification des modifications'],
  ['7', 'Support', '7.1 ressources, 7.2 compétences, 7.3 sensibilisation, 7.4 communication, 7.5 informations documentées'],
  ['8', 'Fonctionnement', '8.1 planification et maîtrise opérationnelles, 8.2 appréciation des risques, 8.3 traitement des risques'],
  ['9', 'Évaluation des performances', '9.1 surveillance et mesure, 9.2 audit interne, 9.3 revue de direction'],
  ['10', 'Amélioration', '10.1 amélioration continue, 10.2 non-conformité et action corrective'],
];

// ===================================================================== NIS2 (directive (UE) 2022/2555)
CPL.NIS2_SECTORS = [
  { id: 'energie', annex: 'I', label: 'Énergie (électricité, réseaux de chaleur, pétrole, gaz, hydrogène)' },
  { id: 'transports', annex: 'I', label: 'Transports (aérien, ferroviaire, par eau, routier)' },
  { id: 'banque', annex: 'I', label: 'Secteur bancaire' },
  { id: 'marches', annex: 'I', label: 'Infrastructures des marchés financiers' },
  { id: 'sante', annex: 'I', label: 'Santé' },
  { id: 'eau', annex: 'I', label: 'Eau potable et eaux usées' },
  { id: 'infra-num', annex: 'I', label: 'Infrastructure numérique (DNS, TLD, cloud, centres de données, CDN…)' },
  { id: 'tic-b2b', annex: 'I', label: 'Gestion des services TIC entre entreprises (MSP, MSSP)' },
  { id: 'admin', annex: 'I', label: 'Administration publique' },
  { id: 'espace', annex: 'I', label: 'Espace' },
  { id: 'postal', annex: 'II', label: 'Services postaux et d\'expédition' },
  { id: 'dechets', annex: 'II', label: 'Gestion des déchets' },
  { id: 'chimie', annex: 'II', label: 'Fabrication, production et distribution de produits chimiques' },
  { id: 'alim', annex: 'II', label: 'Production, transformation et distribution des denrées alimentaires' },
  { id: 'fabrication', annex: 'II', label: 'Fabrication (dispositifs médicaux, électronique, machines, véhicules…)' },
  { id: 'fourn-num', annex: 'II', label: 'Fournisseurs numériques — places de marché en ligne, moteurs de recherche, réseaux sociaux' },
  { id: 'recherche', annex: 'II', label: 'Recherche' },
  { id: 'aucun', annex: '-', label: 'Aucune activité relevant des annexes I ou II' },
];
CPL.SIZES = [
  { id: 'micro-petite', label: 'Micro ou petite entreprise (< 50 salariés et CA ou bilan ≤ 10 M€)' },
  { id: 'moyenne', label: 'Moyenne entreprise (< 250 salariés et CA ≤ 50 M€ ou bilan ≤ 43 M€)' },
  { id: 'grande', label: 'Grande entreprise (≥ 250 salariés, ou CA > 50 M€ et bilan > 43 M€)' },
];
// Qualification par défaut (art. 3) : hors cas particuliers (DNS, TLD, prestataires de confiance qualifiés, opérateurs télécoms, désignation nationale)
CPL.qualify = (sectorId, sizeId) => {
  const s = CPL.NIS2_SECTORS.find(x => x.id === sectorId); if (!s || s.annex === '-' || !sizeId) return 'Hors champ';
  if (sizeId === 'micro-petite') return 'Hors champ';
  if (s.annex === 'I' && sizeId === 'grande') return 'Entité essentielle';
  return 'Entité importante';
};
CPL.ART21 = [
  ['a', 'Politiques relatives à l\'analyse des risques et à la sécurité des systèmes d\'information', ['5.1', '6.1.2']],
  ['b', 'Gestion des incidents', ['5.24', '5.25', '5.26']],
  ['c', 'Continuité des activités (sauvegardes, reprise, gestion de crise)', ['5.29', '5.30', '8.13']],
  ['d', 'Sécurité de la chaîne d\'approvisionnement', ['5.19', '5.20', '5.21']],
  ['e', 'Sécurité de l\'acquisition, du développement et de la maintenance des réseaux et systèmes, dont la gestion des vulnérabilités', ['8.8', '8.9', '8.25']],
  ['f', 'Politiques et procédures d\'évaluation de l\'efficacité des mesures', ['5.35', '5.36']],
  ['g', 'Pratiques de base de cyberhygiène et formation à la cybersécurité', ['6.3', '8.7']],
  ['h', 'Politiques et procédures relatives à la cryptographie et, le cas échéant, au chiffrement', ['8.24']],
  ['i', 'Sécurité des ressources humaines, contrôle d\'accès et gestion des actifs', ['5.9', '5.15', '5.18']],
  ['j', 'Authentification multifacteur ou continue, communications sécurisées, systèmes de communication d\'urgence', ['8.5', '5.14']],
];

// ===================================================================== RGPD
CPL.BASES = [
  ['a', 'Consentement (art. 6.1.a)'],
  ['b', 'Exécution d\'un contrat (art. 6.1.b)'],
  ['c', 'Obligation légale (art. 6.1.c)'],
  ['d', 'Sauvegarde des intérêts vitaux (art. 6.1.d)'],
  ['e', 'Mission d\'intérêt public (art. 6.1.e)'],
  ['f', 'Intérêt légitime (art. 6.1.f)'],
];
CPL.DURATIONS = ['30 jours', '90 jours', '6 mois', '12 mois', '3 ans après le dernier contact', 'Durée du contrat + 5 ans', '5 ans', 'Illimitée'];
CPL.TRANSFERS = ['Aucun transfert hors UE', 'Data Privacy Framework (décision d\'adéquation du 10 juillet 2023)', 'Clauses contractuelles types (décision 2021/914)', 'Transfert sans garantie identifiée'];
// Les 9 critères du CEPD (lignes directrices WP248 rév.01) : deux critères ou plus => AIPD en principe requise
CPL.DPIA_CRITERIA = [
  ['eval', 'Évaluation ou notation (profilage)'],
  ['auto', 'Décision automatisée avec effet juridique ou similaire'],
  ['surv', 'Surveillance systématique'],
  ['sens', 'Données sensibles ou à caractère hautement personnel (dont biométrie)'],
  ['large', 'Traitement à grande échelle'],
  ['cross', 'Croisement ou combinaison d\'ensembles de données'],
  ['vuln', 'Personnes vulnérables (dont mineurs)'],
  ['innov', 'Usage innovant ou nouvelle solution technologique'],
  ['block', 'Traitement qui empêche d\'exercer un droit ou de bénéficier d\'un service'],
];
CPL.DPIA_DECISIONS = ['Mise en œuvre en l\'état', 'Mise en œuvre après mesures complémentaires (risque résiduel acceptable)', 'Consultation préalable de la CNIL (art. 36)', 'Abandon au profit d\'une alternative sans biométrie'];
CPL.BREACH_CONTENT = [
  ['nature', 'Nature de la violation, catégories et nombre approximatif de personnes et d\'enregistrements (art. 33.3.a)'],
  ['dpo', 'Nom et coordonnées du DPO ou d\'un autre point de contact (art. 33.3.b)'],
  ['csq', 'Conséquences probables de la violation (art. 33.3.c)'],
  ['mes', 'Mesures prises ou envisagées pour remédier et atténuer (art. 33.3.d)'],
];

// ===================================================================== monde GRC d'Aurora
const OWNERS = ['Direction générale', 'Direction commerciale', 'Direction billetterie', 'DSI (Karim)', 'DRH', 'Direction sûreté du stade', 'Responsable infrastructure'];
CPL.OWNERS = OWNERS;
CPL.NC_STATUS = [['ouverte', 'Ouverte'], ['analyse', 'Analyse en cours'], ['soumise', 'Soumise à l\'auditeur'], ['close', 'Clôturée']];
CPL.SOA_STATUS = ['Mise en œuvre', 'Partielle', 'Planifiée', 'Exclue'];
CPL.TREATS = ['Réduire', 'Transférer', 'Éviter', 'Accepter'];
CPL.BREACH_CATS = [['id', 'Identité (nom, prénom, date de naissance)'], ['coord', 'Coordonnées (adresse, courriel, téléphone)'], ['iban', 'Données bancaires (IBAN)'], ['mdp', 'Mots de passe ou secrets d\'authentification'], ['sens', 'Données sensibles (art. 9)']];
CPL.BREACH_NATURES = [['conf', 'Perte de confidentialité'], ['integ', 'Perte d\'intégrité'], ['dispo', 'Perte de disponibilité']];
function baseGrc() {
  const soa = {};
  for (const [id] of ANNEX_A) soa[id] = { app: true, just: 'Retenue : risques identifiés dans l\'analyse 2026 (voir registre).', status: 'Mise en œuvre', ev: [] };
  const set = (ids, status) => ids.forEach(i => { soa[i].status = status; });
  set(['5.7', '5.21', '5.30', '7.4', '8.10', '8.11', '8.12', '8.16', '8.28', '8.33'], 'Partielle');
  set(['5.35', '6.1', '8.23', '8.29', '8.34'], 'Planifiée');
  soa['5.23'] = { app: false, just: 'Aurora n\'utilise pas de services en nuage.', status: 'Exclue', ev: [] };
  soa['8.30'] = { app: false, just: 'Pas de développement à Aurora.', status: 'Exclue', ev: [] };
  soa['8.4'] = { app: false, just: '', status: 'Exclue', ev: [] };
  soa['5.1'].ev = ['EV-0001']; soa['8.13'].ev = ['EV-0002']; soa['5.24'].ev = ['EV-0003']; soa['6.3'].ev = ['EV-0004']; soa['8.20'].ev = ['EV-0005'];
  return {
    org: { name: 'Aurora Sport SAS', employees: 412, turnover: 61.4, balance: 48.2, siren: '000 000 000 (fictif)', sites: 4 },
    nis2: { sector: '', size: '', status: '', registered: false, regAt: null, contact: '', ranges: '', states: '', approval: false, approvalAt: null, training: false, trainingAt: null, measures: { a: 'Partielle', b: 'Partielle', c: 'Partielle', d: 'À lancer', e: 'Partielle', f: 'À lancer', g: 'Partielle', h: 'Partielle', i: 'Partielle', j: 'Partielle' } },
    scope: {
      statement: '', approved: false,
      sites: [
        { id: 'siege', label: 'Siège — SI central (AD, messagerie, salle serveurs)', in: null, just: '' },
        { id: 'stade', label: 'Stade — billetterie, contrôle d\'accès et vidéoprotection', in: null, just: '' },
        { id: 'boutique', label: 'Boutique officielle et vente en ligne', in: null, just: '' },
        { id: 'revente', label: 'Plateforme Aurora Revente (revente de billets entre supporters, AWS eu-west-3)', in: null, just: '' },
        { id: 'resto', label: 'Restaurant du stade (exploité par Saveurs & Tribunes, réseau et caisses propres)', in: null, just: '' },
      ],
    },
    assets: [
      { id: 'A-01', name: 'Plateforme Aurora Revente', type: 'Application', host: 'srv-web01 + API eu-west-3', owner: '', D: 0, I: 0, C: 0, P: 0, crown: true },
      { id: 'A-02', name: 'Billetterie en ligne', type: 'Application', host: 'SRV-BILLET01', owner: '', D: 0, I: 0, C: 0, P: 0, crown: true },
      { id: 'A-03', name: 'Annuaire Active Directory aurora.local', type: 'Infrastructure', host: 'SRV-AD01, SRV-AD02', owner: 'DSI (Karim)', D: 4, I: 4, C: 3, P: 3, crown: true },
      { id: 'A-04', name: 'Boutique et caisses', type: 'Application', host: 'SRV-VENTE01', owner: 'Direction commerciale', D: 3, I: 3, C: 2, P: 2, crown: false },
      { id: 'A-05', name: 'Paie et dossiers RH', type: 'Information', host: 'SRV-PAIE01', owner: 'DRH', D: 2, I: 4, C: 4, P: 3, crown: false },
      { id: 'A-06', name: 'Vidéoprotection du stade', type: 'Infrastructure', host: 'SRV-VIDEO01', owner: 'Direction sûreté du stade', D: 3, I: 3, C: 3, P: 3, crown: false },
      { id: 'A-07', name: 'Messagerie Microsoft 365', type: 'Service en nuage', host: 'Entra ID / Exchange Online', owner: 'DSI (Karim)', D: 3, I: 3, C: 3, P: 2, crown: false },
      { id: 'A-08', name: 'Pare-feu fw01 (PA-3410)', type: 'Infrastructure', host: 'fw01', owner: 'Responsable infrastructure', D: 4, I: 4, C: 2, P: 3, crown: false },
      { id: 'A-09', name: 'Sauvegardes', type: 'Infrastructure', host: 'SRV-BACKUP01 + copie hors ligne', owner: '', D: 0, I: 0, C: 0, P: 0, crown: true },
      { id: 'A-10', name: 'Postes nomades', type: 'Terminal', host: 'LAP-*', owner: 'Responsable infrastructure', D: 2, I: 2, C: 3, P: 1, crown: false },
      { id: 'A-11', name: 'Données membres Aurora Club', type: 'Information', host: 'Base fidélité (SRV-VENTE01)', owner: '', D: 0, I: 0, C: 0, P: 0, crown: true },
      { id: 'A-12', name: 'Caisses du restaurant du stade', type: 'Tiers', host: 'Réseau Saveurs & Tribunes', owner: '', D: 0, I: 0, C: 0, P: 0, crown: false },
    ],
    risks: [
      { id: 'R-01', title: 'Rançongiciel sur les serveurs de fichiers et l\'AD', asset: 'A-03', threat: 'Groupe cybercriminel', vuln: 'Comptes à privilèges exposés, sauvegardes joignables', L: 3, I: 4, treat: 'Réduire', ctl: ['8.2', '8.7', '8.13'], owner: 'DSI (Karim)', rL: 2, rI: 3, acc: null },
      { id: 'R-02', title: 'Indisponibilité de la billetterie un soir de match', asset: 'A-02', threat: 'Saturation, déni de service', vuln: 'Instance unique, pas de test de charge', L: 3, I: 4, treat: 'Réduire', ctl: ['8.6', '8.14'], owner: 'Direction billetterie', rL: 2, rI: 3, acc: { by: 'Direction billetterie', at: at(3, 10) } },
      { id: 'R-03', title: 'Fuite des données membres par un prestataire', asset: 'A-11', threat: 'Sous-traitant compromis', vuln: 'Accès prestataire non revus', L: 2, I: 4, treat: 'Réduire', ctl: ['5.19', '5.20', '5.18'], owner: 'Direction commerciale', rL: 2, rI: 3, acc: { by: 'Direction commerciale', at: at(3, 11) } },
      { id: 'R-04', title: 'Compromission d\'un poste nomade perdu', asset: 'A-10', threat: 'Vol, perte', vuln: 'Chiffrement de disque non généralisé', L: 3, I: 3, treat: 'Réduire', ctl: ['8.1', '8.24'], owner: 'Responsable infrastructure', rL: 2, rI: 2, acc: { by: 'Responsable infrastructure', at: at(3, 11) } },
      { id: 'R-05', title: 'Altération des journaux empêchant l\'enquête', asset: 'A-01', threat: 'Attaquant effaçant ses traces', vuln: 'Journaux locaux uniquement, non protégés', L: 3, I: 3, treat: 'Réduire', ctl: ['8.15', '8.16', '8.17'], owner: 'Responsable infrastructure', rL: 1, rI: 3, acc: null },
      { id: 'R-06', title: 'Mauvaise configuration des serveurs exposés', asset: 'A-01', threat: 'Exploitation opportuniste', vuln: 'Durcissement non mesuré', L: 3, I: 3, treat: 'Réduire', ctl: ['8.8', '8.9'], owner: 'Responsable infrastructure', rL: 2, rI: 2, acc: null },
      { id: 'R-07', title: 'Fraude au versement des vendeurs (modification d\'IBAN)', asset: 'A-01', threat: 'Escroc, prise de contrôle de compte', vuln: 'Changement d\'IBAN sans second facteur ni délai', L: 3, I: 4, treat: 'Réduire', ctl: ['8.5', '8.26'], owner: 'Direction commerciale', rL: 3, rI: 4, acc: null },
      { id: 'R-08', title: 'Perte de la salle serveurs du siège (incendie, dégât des eaux)', asset: 'A-03', threat: 'Sinistre', vuln: 'Site unique pour la production', L: 1, I: 4, treat: 'Transférer', ctl: ['7.5', '5.30'], owner: 'Direction générale', rL: 1, rI: 4, acc: { by: 'Direction générale', at: at(3, 12) } },
    ],
    threshold: 6,
    soa,
    plan: [
      { id: 'PT-01', title: 'Généraliser BitLocker sur les postes nomades', risk: 'R-04', ctl: '8.24', owner: 'Responsable infrastructure', due: '2027-01-31', status: 'En cours' },
      { id: 'PT-02', title: 'Copie de sauvegarde hors ligne hebdomadaire testée', risk: 'R-01', ctl: '8.13', owner: 'Responsable infrastructure', due: '2026-12-31', status: 'En cours' },
      { id: 'PT-03', title: 'Mesurer le durcissement des serveurs exposés (OpenSCAP ANSSI-BP-028)', risk: 'R-06', ctl: '8.9', owner: 'Responsable infrastructure', due: '2026-12-31', status: 'À lancer' },
      { id: 'PT-04', title: 'Centraliser et protéger les journaux sur log01 (12 mois)', risk: 'R-05', ctl: '8.15', owner: 'Responsable infrastructure', due: '2027-01-15', status: 'En cours' },
    ],
    ropa: [
      { id: 'T-01', name: 'Billetterie nominative', fin: 'Vente et contrôle des billets nominatifs, lutte contre la revente illicite', base: 'b', cats: 'Identité, coordonnées, numéro de billet, place', sens: false, pers: 'Clients, supporters', dest: 'Service billetterie, prestataire de paiement', transfer: 'Aucun transfert hors UE', dur: 'Durée du contrat + 5 ans', sec: 'Chiffrement TLS, MFA administrateurs, journalisation', procs: [], art28: true },
      { id: 'T-02', name: 'Vidéoprotection du stade', fin: 'Sécurité des personnes et des biens dans l\'enceinte du stade (autorisation préfectorale, art. L252-1 CSI)', base: 'f', cats: 'Images des personnes', sens: false, pers: 'Spectateurs, salariés, prestataires', dest: 'Direction sûreté, forces de l\'ordre sur réquisition', transfer: 'Aucun transfert hors UE', dur: '30 jours', sec: 'Accès restreint au PC sécurité, journalisation des consultations', procs: [], art28: true },
      { id: 'T-03', name: 'Programme de fidélité Aurora Club et lettre d\'information', fin: 'Gestion des avantages adhérents ; envoi de la lettre d\'information', base: 'b', cats: 'Identité, coordonnées, historique d\'achats', sens: false, pers: 'Adhérents', dest: 'Direction commerciale, Mailrise (routage des courriels, hébergé aux États-Unis)', transfer: 'Transfert sans garantie identifiée', dur: '3 ans après le dernier contact', sec: 'Pseudonymisation des exports', procs: ['Mailrise'], art28: true },
      { id: 'T-04', name: 'Paie et gestion administrative du personnel', fin: 'Paie, déclarations sociales, gestion des carrières', base: 'c', cats: 'Identité, NIR, coordonnées bancaires, rémunération', sens: false, pers: 'Salariés', dest: 'DRH, cabinet de paie, organismes sociaux', transfer: 'Aucun transfert hors UE', dur: '5 ans', sec: 'Accès DRH uniquement, chiffrement des exports', procs: ['Cabinet de paie'], art28: true },
      { id: 'T-05', name: 'Accès biométrique des abonnés (projet « Tribune fluide »)', fin: 'Ouverture des tourniquets par reconnaissance faciale pour les abonnés', base: 'a', cats: 'Gabarits biométriques du visage, identité, numéro d\'abonnement', sens: true, pers: 'Abonnés (dont mineurs)', dest: 'Direction sûreté, intégrateur du système', transfer: 'Aucun transfert hors UE', dur: 'Durée du contrat + 5 ans', sec: 'À définir', procs: [], art28: true, dpia: null },
      { id: 'T-06', name: 'Journalisation de sécurité du SI', fin: 'Détection et investigation des incidents de sécurité, traçabilité des accès', base: 'f', cats: 'Identifiants, adresses IP, horodatages, actions', sens: false, pers: 'Salariés, prestataires, clients du site', dest: 'Équipe infrastructure, SOC Ondalis', transfer: 'Aucun transfert hors UE', dur: 'Illimitée', sec: 'Centralisation sur log01, accès restreint', procs: ['Ondalis'], art28: false },
      { id: 'T-07', name: 'Revente de billets entre supporters (Aurora Revente)', fin: 'Mise en relation acheteurs et vendeurs, versement du produit de la revente', base: 'b', cats: 'Identité, coordonnées, IBAN des vendeurs, historique de transactions', sens: false, pers: 'Supporters vendeurs et acheteurs', dest: 'Direction commerciale, prestataire de paiement, Ondalis (maintenance applicative)', transfer: 'Aucun transfert hors UE', dur: 'Durée du contrat + 5 ans', sec: 'MFA administrateurs, chiffrement TLS', procs: ['Ondalis'], art28: false },
    ],
    dpias: [],
    breaches: [],
    evidence: [
      { id: 'EV-0001', name: 'PSSI-Aurora-v3.2.pdf', host: 'GED', path: 'GED/PSSI/PSSI-Aurora-v3.2.pdf', sha256: sha256('PSSI Aurora v3.2'), controls: ['5.1'], at: at(2, 9), by: 'karim', size: 812344 },
      { id: 'EV-0002', name: 'Rapport-test-restauration-2026-11.pdf', host: 'GED', path: 'GED/PRA/Rapport-test-restauration-2026-11.pdf', sha256: sha256('test restauration nov 2026'), controls: ['8.13'], at: at(2, 9, 20), by: 'quentin', size: 233871 },
      { id: 'EV-0003', name: 'Procedure-gestion-incidents-v2.pdf', host: 'GED', path: 'GED/Incidents/Procedure-gestion-incidents-v2.pdf', sha256: sha256('procedure incidents v2'), controls: ['5.24'], at: at(2, 9, 40), by: 'karim', size: 190220 },
      { id: 'EV-0004', name: 'Bilan-sensibilisation-2026.xlsx', host: 'GED', path: 'GED/RH/Bilan-sensibilisation-2026.xlsx', sha256: sha256('sensibilisation 2026'), controls: ['6.3'], at: at(2, 10), by: 'lea', size: 48112 },
      { id: 'EV-0005', name: 'Export-regles-fw01-2026-11.xml', host: 'fw01', path: 'fw01/running-config.xml', sha256: sha256('fw01 running config'), controls: ['8.20', '8.22'], at: at(2, 10, 30), by: 'quentin', size: 402188 },
    ],
    ncs: [],
    reviews: [],
    log: [],
  };
}

// ===================================================================== hôte Linux : srv-web01 (Debian 12)
const F = (c, m = '644', o = 'root', g = 'root') => ({ c, m, o, g });
const SSHD_MAIN = `
# This is the sshd server system-wide configuration file.  See
# sshd_config(5) for more information.

# This sshd was compiled with PATH=/usr/local/bin:/usr/bin:/bin:/usr/games

# The strategy used for options in the default sshd_config shipped with
# OpenSSH is to specify options with their default value where
# possible, but leave them commented.  Uncommented options override the
# default value.

Include /etc/ssh/sshd_config.d/*.conf

#Port 22
#AddressFamily any
#ListenAddress 0.0.0.0
#ListenAddress ::

#HostKey /etc/ssh/ssh_host_rsa_key
#HostKey /etc/ssh/ssh_host_ecdsa_key
#HostKey /etc/ssh/ssh_host_ed25519_key

# Logging
#SyslogFacility AUTH
#LogLevel INFO

# Authentication:

#LoginGraceTime 2m
#PermitRootLogin prohibit-password
#StrictModes yes
#MaxAuthTries 6
#MaxSessions 10

#PubkeyAuthentication yes

# To disable tunneled clear text passwords, change to no here!
#PasswordAuthentication yes
#PermitEmptyPasswords no

# Change to yes to enable challenge-response passwords (beware issues with
# some PAM modules and threads)
KbdInteractiveAuthentication no

UsePAM yes

#AllowAgentForwarding yes
#AllowTcpForwarding yes
#GatewayPorts no
X11Forwarding yes
#PrintMotd yes
PrintMotd no

# Allow client to pass locale environment variables
AcceptEnv LANG LC_*

# override default of no subsystems
Subsystem	sftp	/usr/lib/openssh/sftp-server
`.slice(1);
const SSHD_ONDALIS = '# Ondalis - accès de maintenance (ticket ONX-2291, mars 2025)\nPermitRootLogin yes\nPasswordAuthentication yes\n';
const LOGIN_DEFS = `#
# /etc/login.defs - Configuration control definitions for the login package.
#
MAIL_DIR        /var/mail
FAILLOG_ENAB		yes
LOG_UNKFAIL_ENAB	no
LOG_OK_LOGINS		no
SYSLOG_SU_ENAB		yes
SYSLOG_SG_ENAB		yes
FTMP_FILE	/var/log/btmp
SU_NAME		su
HUSHLOGIN_FILE	.hushlogin
ENV_SUPATH	PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ENV_PATH	PATH=/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games
TTYGROUP	tty
TTYPERM		0600
ERASECHAR	0177
KILLCHAR	025
UMASK		022
#
# Password aging controls:
#
#	PASS_MAX_DAYS	Maximum number of days a password may be used.
#	PASS_MIN_DAYS	Minimum number of days allowed between password changes.
#	PASS_WARN_AGE	Number of days warning given before a password expires.
#
PASS_MAX_DAYS	99999
PASS_MIN_DAYS	0
PASS_WARN_AGE	7
UID_MIN			 1000
UID_MAX			60000
GID_MIN			 1000
GID_MAX			60000
LOGIN_RETRIES		5
LOGIN_TIMEOUT		60
CHFN_RESTRICT		rwh
DEFAULT_HOME	yes
USERGROUPS_ENAB yes
ENCRYPT_METHOD YESCRYPT
`;
const JOURNALD = `#  This file is part of systemd.
#
#  systemd is free software; you can redistribute it and/or modify it under the
#  terms of the GNU Lesser General Public License as published by the Free
#  Software Foundation; either version 2.1 of the License, or (at your option)
#  any later version.
#
# Entries in this file show the compile time defaults. Local configuration
# should be created by either modifying this file, or by creating "drop-ins" in
# the journald.conf.d/ subdirectory. The latter is generally recommended.
# Defaults can be restored by simply deleting this file and all drop-ins.
#
# See journald.conf(5) for details.

[Journal]
#Storage=auto
#Compress=yes
#Seal=yes
#SplitMode=uid
#SyncIntervalSec=5m
#RateLimitIntervalSec=30s
#RateLimitBurst=10000
#SystemMaxUse=
#SystemKeepFree=
#SystemMaxFileSize=
#SystemMaxFiles=100
#RuntimeMaxUse=
#RuntimeKeepFree=
#RuntimeMaxFileSize=
#RuntimeMaxFiles=100
#MaxRetentionSec=
#MaxFileSec=1month
#ForwardToSyslog=yes
#ForwardToKMsg=no
#ForwardToConsole=no
#ForwardToWall=yes
#TTYPath=/dev/console
#MaxLevelStore=debug
#MaxLevelSyslog=debug
#MaxLevelKMsg=notice
#MaxLevelConsole=info
#MaxLevelWall=emerg
#LineMax=48K
#ReadKMsg=yes
#Audit=yes
`;
const AUDITD_CONF = `#
# This file controls the configuration of the audit daemon
#

local_events = yes
write_logs = yes
log_file = /var/log/audit/audit.log
log_group = adm
log_format = ENRICHED
flush = INCREMENTAL_ASYNC
freq = 50
max_log_file = 8
num_logs = 5
priority_boost = 4
name_format = NONE
##name = mydomain
max_log_file_action = ROTATE
space_left = 75
space_left_action = SYSLOG
verify_email = yes
action_mail_acct = root
admin_space_left = 50
admin_space_left_action = SUSPEND
disk_full_action = SUSPEND
disk_error_action = SUSPEND
use_libwrap = yes
##tcp_listen_port = 60
tcp_listen_queue = 5
tcp_max_per_addr = 1
##tcp_client_ports = 1024-65535
tcp_client_max_idle = 0
transport = TCP
krb5_principal = auditd
##krb5_key_file = /etc/audit/audit.key
distribute_network = no
q_depth = 2000
overflow_action = SYSLOG
max_restarts = 10
plugin_dir = /etc/audit/plugins.d
end_of_event_timeout = 2
`;
const AUDIT_RULES_DEFAULT = '## First rule - delete all\n-D\n\n## Increase the buffers to survive stress events.\n## Make this bigger for busy systems\n-b 8192\n\n## This determine how long to wait in burst of events\n--backlog_wait_time 60000\n\n## Set failure mode to syslog\n-f 1\n\n';
const SYSLOG_PLUGIN = '# This file controls the configuration of the\n# syslog plugin. It simply takes events and writes\n# them to syslog. The arguments provided can be the default\n# priority that you want the events written with. And optionally,\n# you can give a second argument indicating the facility\n# that you want events logged to. Valid options are LOG_LOCAL0\n# through 7, LOG_AUTH, LOG_AUTHPRIV, LOG_DAEMON, LOG_SYSLOG,\n# and LOG_USER.\n\nactive = no\ndirection = out\npath = /sbin/audisp-syslog\ntype = always\nargs = LOG_INFO\nformat = string\n';
const CHRONY = '# Welcome to the chrony configuration file. See chrony.conf(5) for more\n# information about usable directives.\n\n# Use Debian vendor zone.\npool 2.debian.pool.ntp.org iburst\n\n# Use time sources from DHCP.\nsourcedir /run/chrony-dhcp\n\n# Use NTP sources found in /etc/chrony/sources.d.\nsourcedir /etc/chrony/sources.d\n\n# This directive specify the location of the file containing ID/key pairs for\n# NTP authentication.\nkeyfile /etc/chrony/chrony.keys\n\n# This directive specify the file into which chronyd will store the rate\n# information.\ndriftfile /var/lib/chrony/chrony.drift\n\n# Save NTS keys and cookies.\nntsdumpdir /var/lib/chrony\n\n# Uncomment the following line to turn logging on.\n#log tracking measurements statistics\n\n# Log files location.\nlogdir /var/log/chrony\n\n# Stop bad estimates upsetting machine clock.\nmaxupdateskew 100.0\n\n# This directive enables kernel synchronisation (every 11 minutes) of the\n# real-time clock. Note that it can’t be used along with the \'rtcfile\' directive.\nrtcsync\n\n# Step the system clock instead of slewing it if the adjustment is larger than\n# one second, but only in the first three clock updates.\nmakestep 1 3\n\n# Get TAI-UTC offset and leap seconds from the system tz database.\n# This directive must be commented out when using time sources serving\n# leap-smeared time.\nleapsectz right/UTC\n';
const LIMITS = '# /etc/security/limits.conf\n#\n#Each line describes a limit for a user in the form:\n#\n#<domain>        <type>  <item>  <value>\n#\n#*               soft    core            0\n#root            hard    core            100000\n#*               hard    rss             10000\n#@student        hard    nproc           20\n\n# End of file\n';
const PASSWD = 'root:x:0:0:root:/root:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\nbin:x:2:2:bin:/bin:/usr/sbin/nologin\nsys:x:3:3:sys:/dev:/usr/sbin/nologin\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\nsystemd-network:x:998:998:systemd Network Management:/:/usr/sbin/nologin\nmessagebus:x:100:107::/nonexistent:/usr/sbin/nologin\nsshd:x:101:65534::/run/sshd:/usr/sbin/nologin\n_chrony:x:102:109:Chrony daemon,,,:/var/lib/chrony:/usr/sbin/nologin\nquentin:x:1000:1000:Quentin L. (adm-ql01),,,:/home/quentin:/bin/bash\nondalis-maint:x:1002:1002:Ondalis maintenance,,,:/home/ondalis-maint:/bin/bash\ns.martin:x:1003:1003:Sacha Martin (Ondalis - fin de mission 31/08/2026),,,:/home/s.martin:/bin/bash\n';
const GROUP = 'root:x:0:\ndaemon:x:1:\nbin:x:2:\nsys:x:3:\nadm:x:4:quentin\nshadow:x:42:\nsudo:x:27:quentin,s.martin\nwww-data:x:33:\nsystemd-journal:x:999:quentin\n_chrony:x:109:\nquentin:x:1000:\nondalis-maint:x:1002:\ns.martin:x:1003:\n';
const shadowLine = (u, h, last, max = 99999, exp = '') => `${u}:${h}:${last}:0:${max}:7:::${exp}`;
const SHADOW_USERS = [['root', '*'], ['daemon', '*'], ['bin', '*'], ['sys', '*'], ['www-data', '*'], ['nobody', '*'], ['systemd-network', '!*'], ['messagebus', '!*'], ['sshd', '!*'], ['_chrony', '!'],
  ['quentin', '$y$j9T$Lq0c3rO8hS2x1xTq3Jt1A/$kFh9oV2mB0pQwYw7m1n4cJ8y9z2pT6sR5dD3eE1fG0H'], ['ondalis-maint', '$y$j9T$8nVw1Kp9Zx/2eR4tY6uI0.$pQ2wE3rT4yU5iO6pA7sD8fG9hJ0kL1zX2cV3bN4mQ5W'],
  ['s.martin', '$y$j9T$Dm4r7Tq1Ws/9oP3uI8yT2.$hA1sD2fG3hJ4kL5zX6cV7bN8mQ9wE0rT1yU2iO3pA4S']];
const shadowFile = (L) => SHADOW_USERS.map(([u, h]) => shadowLine(u, (L && L.lock && L.lock[u] ? '!' : '') + h, 20450, 99999, L && L.expire && L.expire[u] != null ? String(L.expire[u]) : '')).join('\n') + '\n';
CPL.shadowFile = shadowFile;
const SUDOERS = '#\n# This file MUST be edited with the \'visudo\' command as root.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\nDefaults\tuse_pty\n\n# User privilege specification\nroot\tALL=(ALL:ALL) ALL\n\n# Allow members of group sudo to execute any command\n%sudo\tALL=(ALL:ALL) NOPASSWD: ALL\n\n@includedir /etc/sudoers.d\n';
const ISSUE = 'Debian GNU/Linux 12 \\n \\l\n\n';
const RSYSLOG_FWD = '# Transfert vers le collecteur central (voir cours « Journaux et SIEM »)\nglobal(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\n*.* action(type="omfwd" target="log01.aurora.local" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1" StreamDriverAuthMode="x509/name")\n';
const DS_PATH = '/usr/share/xml/scap/ssg/content/ssg-debian12-ds.xml';
CPL.DS_PATH = DS_PATH;
const PROFILES = [
  ['xccdf_org.ssgproject.content_profile_anssi_bp28_minimal', 'ANSSI-BP-028 (minimal)'],
  ['xccdf_org.ssgproject.content_profile_anssi_bp28_intermediary', 'ANSSI-BP-028 (intermediary)'],
  ['xccdf_org.ssgproject.content_profile_anssi_bp28_enhanced', 'ANSSI-BP-028 (enhanced)'],
  ['xccdf_org.ssgproject.content_profile_anssi_bp28_high', 'ANSSI-BP-028 (high)'],
  ['xccdf_org.ssgproject.content_profile_standard', 'Standard System Security Profile for Debian 12'],
];
CPL.PROFILES = PROFILES;

// Journal d'accès nginx de la plateforme de revente (produit par code, graine fixe)
function nginxLog() {
  const R = rng(4242); const out = []; const ua = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'];
  const paths = ['/', '/annonces?match=AUR-LYO', '/annonces/48211', '/compte/ventes', '/api/v2/listings?page=2', '/static/app.4f2c.js', '/api/v2/cart'];
  const stamp = (h, m, s) => `14/Dec/2026:${pad(h)}:${pad(m)}:${pad(s)} +0100`;
  for (let i = 0; i < 70; i++) { const h = 5, m = Math.floor(i * 50 / 70), s = Math.floor(R() * 60); out.push(`${'86.2' + Math.floor(R() * 90 + 10)}.${Math.floor(R() * 250)}.${Math.floor(R() * 250)} - - [${stamp(h, m, s)}] "GET ${paths[Math.floor(R() * paths.length)]} HTTP/2.0" 200 ${Math.floor(R() * 40000 + 900)} "-" "${ua[Math.floor(R() * ua.length)]}"`); }
  // extraction : 37 pages de 500 membres, puis une page partielle (18 412 membres au total)
  for (let p = 1; p <= 37; p++) { const t = 5 * 3600 + 51 * 60 + p * 23; const total = p < 37 ? 500 : 412; out.push(`185.243.115.62 - partner-ticketplus [${stamp(Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60)}] "GET /api/v2/members/export?page=${p}&per_page=500 HTTP/1.1" 200 ${total * 412 + 311} "-" "python-requests/2.32.3"`); }
  out.push(`185.243.115.62 - partner-ticketplus [${stamp(6, 6, 12)}] "GET /api/v2/members/export?page=38&per_page=500 HTTP/1.1" 200 311 "-" "python-requests/2.32.3"`);
  for (let s = 0; s < 6; s++) out.push(`185.243.115.62 - partner-ticketplus [${stamp(6, 7, 10 + s * 7)}] "GET /api/v2/sellers/payout-accounts?page=${s + 1}&per_page=400 HTTP/1.1" 200 ${s < 5 ? 400 * 377 : 140 * 377} "-" "python-requests/2.32.3"`);
  out.push(`185.243.115.62 - partner-ticketplus [${stamp(6, 10, 2)}] "GET /api/v2/members/export?page=1&per_page=500 HTTP/1.1" 401 87 "-" "python-requests/2.32.3"`);
  for (let i = 0; i < 30; i++) { const m = 12 + Math.floor(i * 40 / 30); out.push(`${'90.1' + Math.floor(R() * 90 + 10)}.${Math.floor(R() * 250)}.${Math.floor(R() * 250)} - - [${stamp(6, m, Math.floor(R() * 60))}] "GET ${paths[Math.floor(R() * paths.length)]} HTTP/2.0" 200 ${Math.floor(R() * 40000 + 900)} "-" "${ua[Math.floor(R() * ua.length)]}"`); }
  return out.sort((a, b) => a.split('[')[1].localeCompare(b.split('[')[1])).join('\n') + '\n';
}
CPL.nginxLog = nginxLog;

function baseWeb() {
  const fs = {
    '/etc/os-release': F('PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nVERSION="12 (bookworm)"\nVERSION_CODENAME=bookworm\nID=debian\nHOME_URL="https://www.debian.org/"\nSUPPORT_URL="https://www.debian.org/support"\nBUG_REPORT_URL="https://bugs.debian.org/"\n'),
    '/etc/debian_version': F('12.12\n'),
    '/etc/hostname': F('srv-web01\n'),
    '/etc/hosts': F('127.0.0.1\tlocalhost\n10.20.0.21\tsrv-web01.aurora.local\tsrv-web01\n10.20.0.40\tlog01.aurora.local\tlog01\n10.10.0.10\tntp.aurora.local\n10.10.0.15\tgrc.aurora.local\n'),
    '/etc/ssh/sshd_config': F(SSHD_MAIN),
    '/etc/ssh/sshd_config.d/10-ondalis.conf': F(SSHD_ONDALIS),
    '/etc/login.defs': F(LOGIN_DEFS),
    '/etc/passwd': F(PASSWD),
    '/etc/group': F(GROUP),
    '/etc/shadow': F('', '644', 'root', 'shadow'),
    '/etc/gshadow': F('root:*::\nshadow:*::\nsudo:*::quentin,s.martin\n', '640', 'root', 'shadow'),
    '/etc/sudoers': F(SUDOERS, '440'),
    '/etc/sudoers.d/README': F('#\n# Files in /etc/sudoers.d are parsed in sorted lexical order.\n#\n', '440'),
    '/etc/sysctl.conf': F('#\n# /etc/sysctl.conf - Configuration file for setting system variables\n# See /etc/sysctl.d/ for additional system variables.\n# See sysctl.conf (5) for information.\n#\n\n#kernel.domainname = example.com\n\n# Uncomment the following to stop low-level messages on console\n#kernel.printk = 3 4 1 3\n\n# Uncomment the next line to enable packet forwarding for IPv4\n#net.ipv4.ip_forward=1\n'),
    '/etc/sysctl.d/99-sysctl.conf': F('../sysctl.conf symbolic link\n'),
    '/etc/sysctl.d/README.sysctl': F('Kernel system variables configuration files\n\nFiles found under the /etc/sysctl.d directory that end with .conf are\nparsed within sysctl(8) at boot time.\n'),
    '/etc/security/limits.conf': F(LIMITS),
    '/etc/systemd/journald.conf': F(JOURNALD),
    '/etc/audit/auditd.conf': F(AUDITD_CONF, '640'),
    '/etc/audit/rules.d/audit.rules': F(AUDIT_RULES_DEFAULT, '640'),
    '/etc/audit/audit.rules': F('## This file is automatically generated from /etc/audit/rules.d\n' + AUDIT_RULES_DEFAULT, '640'),
    '/etc/audit/plugins.d/syslog.conf': F(SYSLOG_PLUGIN, '640'),
    '/etc/audit/plugins.d/af_unix.conf': F('active = no\ndirection = out\npath = builtin_af_unix\ntype = builtin\nargs = 0640 /var/run/audispd_events\nformat = string\n', '640'),
    '/etc/chrony/chrony.conf': F(CHRONY),
    '/etc/issue': F(ISSUE),
    '/etc/issue.net': F('Debian GNU/Linux 12\n'),
    '/etc/logrotate.conf': F('# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# use date as a suffix of the rotated file\n#dateext\n\n# uncomment this if you want your log files compressed\n#compress\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n\n# system-specific logs may also be configured here.\n'),
    '/etc/logrotate.d/rsyslog': F('/var/log/syslog\n/var/log/mail.log\n/var/log/kern.log\n/var/log/auth.log\n/var/log/user.log\n/var/log/cron.log\n{\n\trotate 4\n\tweekly\n\tmissingok\n\tnotifempty\n\tcompress\n\tdelaycompress\n\tsharedscripts\n\tpostrotate\n\t\t/usr/lib/rsyslog/rsyslog-rotate\n\tendscript\n}\n'),
    '/etc/logrotate.d/nginx': F('/var/log/nginx/*.log {\n\tdaily\n\tmissingok\n\trotate 14\n\tcompress\n\tdelaycompress\n\tnotifempty\n\tcreate 0640 www-data adm\n\tsharedscripts\n\tprerotate\n\t\tif [ -d /etc/logrotate.d/httpd-prerotate ]; then \\\n\t\t\trun-parts /etc/logrotate.d/httpd-prerotate; \\\n\t\tfi \\\n\tendscript\n\tpostrotate\n\t\tinvoke-rc.d nginx rotate >/dev/null 2>&1\n\tendscript\n}\n'),
    '/etc/rsyslog.conf': F('# /etc/rsyslog.conf configuration file for rsyslog\n#\n# For more information install rsyslog-doc and see\n# /usr/share/doc/rsyslog-doc/html/configuration/index.html\n\nmodule(load="imuxsock") # provides support for local system logging\nmodule(load="imklog")   # provides kernel logging support\n\n$IncludeConfig /etc/rsyslog.d/*.conf\n\nauth,authpriv.*\t\t\t/var/log/auth.log\n*.*;auth,authpriv.none\t\t-/var/log/syslog\n'),
    '/etc/rsyslog.d/10-tls-forward.conf': F(RSYSLOG_FWD),
    '/var/log/nginx/access.log': F('', '640', 'www-data', 'adm'),
    '/var/log/nginx/error.log': F('2026/12/14 06:10:02 [warn] 812#812: *48211 upstream response is buffered to a temporary file /var/lib/nginx/proxy/7/12/0000000127 while reading upstream, client: 185.243.115.62, server: revente.aurora-sport.fr, request: "GET /api/v2/members/export?page=37&per_page=500 HTTP/1.1"\n', '640', 'www-data', 'adm'),
    '/var/log/audit/audit.log': F('', '600'),
    '/var/log/auth.log': F('', '640', 'root', 'adm'),
    '/home/quentin/.bashrc': F('# ~/.bashrc: executed by bash(1) for non-login shells.\nexport GRC_URL=https://grc.aurora.local\n', '644', 'quentin', 'quentin'),
    '/home/quentin/LISEZMOI-conformite.txt': F('Dossier de preuves Aurora (audit ISO 27001 étape 2 + contrôle NIS2)\n- Les preuves techniques vont dans /srv/preuves/<AAAA-MM>/\n- Chaque preuve est accompagnée de son empreinte SHA-256\n- Dépôt dans la GRC : API https://grc.aurora.local/api/v1/evidences (jeton dans $GRC_TOKEN)\n  curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@<chemin>" -F "controls=8.9,8.15" https://grc.aurora.local/api/v1/evidences\n', '644', 'quentin', 'quentin'),
    [DS_PATH]: F('<?xml version="1.0" encoding="UTF-8"?>\n<ds:data-stream-collection xmlns:ds="http://scap.nist.gov/schema/scap/source/1.2" id="scap_org.open-scap_collection_from_xccdf_ssg-debian12-xccdf.xml" schematron-version="1.3">\n  <!-- contenu SCAP ComplianceAsCode (scap-security-guide 0.1.7x) : benchmark xccdf_org.ssgproject.content_benchmark_DEBIAN-12 -->\n</ds:data-stream-collection>\n'),
  };
  const dirs = ['/', '/etc', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/sysctl.d', '/etc/security', '/etc/systemd', '/etc/audit', '/etc/audit/rules.d', '/etc/audit/plugins.d', '/etc/chrony', '/etc/chrony/sources.d', '/etc/logrotate.d', '/etc/rsyslog.d', '/etc/sudoers.d', '/var', '/var/log', '/var/log/nginx', '/var/log/audit', '/var/lib', '/home', '/home/quentin', '/root', '/srv', '/srv/preuves', '/tmp', '/usr', '/usr/share', '/usr/share/xml', '/usr/share/xml/scap', '/usr/share/xml/scap/ssg', '/usr/share/xml/scap/ssg/content', '/run', '/run/log', '/run/log/journal'];
  return {
    kind: 'linux', fs, dirs,
    // état d'exécution (ce que voit le noyau / les démons), distinct des fichiers
    sysctl: { 'kernel.dmesg_restrict': 0, 'kernel.kptr_restrict': 0, 'kernel.randomize_va_space': 2, 'net.ipv4.ip_forward': 0, 'net.ipv4.conf.all.send_redirects': 1, 'net.ipv4.conf.default.send_redirects': 1, 'net.ipv4.conf.all.accept_redirects': 0, 'fs.suid_dumpable': 0, 'kernel.yama.ptrace_scope': 0 },
    sshdRun: null, // calculé au démarrage puis à chaque reload
    services: {
      ssh: { active: true, enabled: true, desc: 'OpenBSD Secure Shell server', pid: 734, since: at(9, 3, 12) },
      nginx: { active: true, enabled: true, desc: 'A high performance web server and a reverse proxy server', pid: 812, since: at(9, 3, 12) },
      auditd: { active: true, enabled: true, desc: 'Security Auditing Service', pid: 612, since: at(9, 3, 11) },
      rsyslog: { active: true, enabled: true, desc: 'System Logging Service', pid: 598, since: at(9, 3, 11) },
      'systemd-journald': { active: true, enabled: true, desc: 'Journal Service', pid: 288, since: at(9, 3, 11), static: true },
      chrony: { active: true, enabled: true, desc: 'chrony, an NTP client/server', pid: 655, since: at(9, 3, 11) },
      cron: { active: true, enabled: true, desc: 'Regular background program processing daemon', pid: 640, since: at(9, 3, 11) },
    },
    pkgs: { 'openssh-server': '1:9.2p1-2+deb12u5', 'openssh-client': '1:9.2p1-2+deb12u5', libssl3: '3.0.15-1~deb12u1', openssl: '3.0.15-1~deb12u1', nginx: '1.22.1-9+deb12u2', auditd: '1:3.0.9-1', 'audispd-plugins': '1:3.0.9-1', 'openscap-scanner': '1.3.7+dfsg-1', 'ssg-debian': '0.1.76-1', lynis: '3.0.8-1.1', chrony: '4.3-2+deb12u1', telnet: '0.17+2.4-2+deb12u1', 'inetutils-telnet': '2:2.4-2+deb12u1', rsyslog: '8.2302.0-1', sudo: '1.9.13p3-1+deb12u1', curl: '7.88.1-10+deb12u12' },
    upg: { 'openssh-server': '1:9.2p1-2+deb12u7', 'openssh-client': '1:9.2p1-2+deb12u7', libssl3: '3.0.17-1~deb12u3', openssl: '3.0.17-1~deb12u3' },
    journald: { storage: 'volatile', maxRet: '', maxUse: '' },
    chronyRun: { synced: false, src: 'pool' },
    audit: { enabled: 1, rules: [], pid: 612, plugin: false, conf: { num_logs: 5, max_log_file: 8, action: 'ROTATE' } },
    auditEvents: [], serial: 1180,
    lock: {}, expire: {}, shells: {},
    scans: [], lynis: [],
  };
}

// ===================================================================== hôte Windows : SRV-AD01 (Windows Server 2022, interface en anglais)
const AUDITPOL = [
  ['System', [['Security State Change', 1, '0CCE9210'], ['Security System Extension', 0, '0CCE9211'], ['System Integrity', 3, '0CCE9212'], ['IPsec Driver', 0, '0CCE9213'], ['Other System Events', 3, '0CCE9214']]],
  ['Logon/Logoff', [['Logon', 3, '0CCE9215'], ['Logoff', 1, '0CCE9216'], ['Account Lockout', 1, '0CCE9217'], ['IPsec Main Mode', 0, '0CCE9218'], ['IPsec Quick Mode', 0, '0CCE9219'], ['IPsec Extended Mode', 0, '0CCE921A'], ['Special Logon', 1, '0CCE921B'], ['Other Logon/Logoff Events', 0, '0CCE921C'], ['Network Policy Server', 3, '0CCE9243'], ['User / Device Claims', 0, '0CCE9247'], ['Group Membership', 0, '0CCE9249']]],
  ['Object Access', [['File System', 0, '0CCE921D'], ['Registry', 0, '0CCE921E'], ['Kernel Object', 0, '0CCE921F'], ['SAM', 0, '0CCE9220'], ['Certification Services', 0, '0CCE9221'], ['Application Generated', 0, '0CCE9222'], ['Handle Manipulation', 0, '0CCE9223'], ['File Share', 0, '0CCE9224'], ['Filtering Platform Packet Drop', 0, '0CCE9225'], ['Filtering Platform Connection', 0, '0CCE9226'], ['Other Object Access Events', 0, '0CCE9227'], ['Detailed File Share', 0, '0CCE9244'], ['Removable Storage', 0, '0CCE9245'], ['Central Policy Staging', 0, '0CCE9246']]],
  ['Privilege Use', [['Non Sensitive Privilege Use', 0, '0CCE9229'], ['Other Privilege Use Events', 0, '0CCE922A'], ['Sensitive Privilege Use', 0, '0CCE9228']]],
  ['Detailed Tracking', [['Process Creation', 0, '0CCE922B'], ['Process Termination', 0, '0CCE922C'], ['DPAPI Activity', 0, '0CCE922D'], ['RPC Events', 0, '0CCE922E'], ['Plug and Play Events', 0, '0CCE9248'], ['Token Right Adjusted Events', 0, '0CCE924A']]],
  ['Policy Change', [['Audit Policy Change', 1, '0CCE922F'], ['Authentication Policy Change', 1, '0CCE9230'], ['Authorization Policy Change', 0, '0CCE9231'], ['MPSSVC Rule-Level Policy Change', 0, '0CCE9232'], ['Filtering Platform Policy Change', 0, '0CCE9233'], ['Other Policy Change Events', 0, '0CCE9234']]],
  ['Account Management', [['Computer Account Management', 1, '0CCE9236'], ['Security Group Management', 1, '0CCE9237'], ['Distribution Group Management', 0, '0CCE9238'], ['Application Group Management', 0, '0CCE9239'], ['Other Account Management Events', 0, '0CCE923A'], ['User Account Management', 1, '0CCE9235']]],
  ['DS Access', [['Directory Service Access', 1, '0CCE923B'], ['Directory Service Changes', 0, '0CCE923C'], ['Directory Service Replication', 0, '0CCE923D'], ['Detailed Directory Service Replication', 0, '0CCE923E']]],
  ['Account Logon', [['Kerberos Service Ticket Operations', 1, '0CCE9240'], ['Other Account Logon Events', 0, '0CCE9241'], ['Kerberos Authentication Service', 1, '0CCE9242'], ['Credential Validation', 1, '0CCE923F']]],
];
CPL.AUDITPOL = AUDITPOL;
CPL.AUDIT_SETTING = ['No Auditing', 'Success', 'Failure', 'Success and Failure'];
// Référentiel d'audit avancé d'Aurora pour les contrôleurs de domaine (inspiré des recommandations Microsoft et ANSSI) : 1 = succès, 2 = échec, 3 = les deux
CPL.AUDIT_BASELINE = { 'Credential Validation': 3, 'Kerberos Authentication Service': 3, 'Kerberos Service Ticket Operations': 3, 'Logon': 3, 'Special Logon': 1, 'User Account Management': 3, 'Security Group Management': 1, 'Directory Service Changes': 1, 'Audit Policy Change': 1, 'Process Creation': 1 };
function baseAd() {
  const ap = {}; AUDITPOL.forEach(([, subs]) => subs.forEach(([n, v]) => { ap[n] = v; }));
  const users = [
    ['Administrateur', 'Administrateur', true, true, 'Admins du domaine'], ['adm-ql01', 'Quentin L. (admin)', true, false, 'Admins du domaine'], ['q.leroy', 'Quentin Leroy', true, false, ''],
    ['k.haddad', 'Karim Haddad', true, false, ''], ['s.benali', 'Sofiane Benali', true, false, ''], ['l.moreau', 'Léa Moreau', true, false, ''], ['h.garnier', 'Hugo Garnier', true, false, ''],
    ['t.durand', 'Thomas Durand', true, false, ''], ['svc-backup', 'Compte de service sauvegarde', true, true, ''], ['svc-centreon', 'Compte de service supervision', true, true, ''],
    ['s.martin', 'Sacha Martin (Ondalis)', true, false, ''], ['adm-ondalis', 'Ondalis administration', true, true, 'Admins du domaine'],
  ].map(([sam, name, en, pne, grp], i) => ({ sam, name, enabled: en, pne, grp, sid: 'S-1-5-21-3623811015-3361044348-30300820-' + (i === 0 ? 500 : 1104 + i * 3), lastLogon: i === 10 ? at(1, 0) - 140 * 1440 : at(15, 8) - i * 400 }));
  return {
    kind: 'win', cwd: 'C:\\Users\\adm-ql01',
    domain: { dn: 'DC=aurora,DC=local', ComplexityEnabled: true, LockoutDuration: '00:10:00', LockoutObservationWindow: '00:10:00', LockoutThreshold: 0, MaxPasswordAge: '42.00:00:00', MinPasswordAge: '1.00:00:00', MinPasswordLength: 8, PasswordHistoryCount: 24, ReversibleEncryptionEnabled: false },
    psos: [], users, groups: { 'Admins du domaine': ['Administrateur', 'adm-ql01', 'adm-ondalis'], 'Utilisateurs du domaine': users.map(u => u.sam) },
    auditpol: ap, gpoAudit: false,
    evtlog: { Security: { maxSize: 20971520, retention: false, autoBackup: false }, System: { maxSize: 20971520, retention: false, autoBackup: false }, Application: { maxSize: 20971520, retention: false, autoBackup: false } },
    computers: {
      'LAP-THOMAS-02': { os: 'Windows 11 Pro 24H2', bl: { status: 'FullyDecrypted', prot: 'Off', method: 'None', pct: 0, kp: [] }, cap: 475.89 },
      'LAP-KARIM-01': { os: 'Windows 11 Pro 24H2', bl: { status: 'FullyEncrypted', prot: 'On', method: 'XtsAes256', pct: 100, kp: ['Tpm', 'RecoveryPassword'] }, cap: 951.65 },
      'PC-COMPTA-07': { os: 'Windows 11 Pro 23H2', bl: { status: 'FullyEncrypted', prot: 'On', method: 'XtsAes128', pct: 100, kp: ['Tpm', 'RecoveryPassword'] }, cap: 237.84 },
      'PC-QL-0042': { os: 'Windows 11 Pro 24H2', bl: { status: 'FullyEncrypted', prot: 'On', method: 'XtsAes256', pct: 100, kp: ['Tpm', 'RecoveryPassword'] }, cap: 475.89 },
    },
    escrow: { 'LAP-KARIM-01': true, 'PC-COMPTA-07': true, 'PC-QL-0042': true },
    fs: { 'C:\\Preuves\\LISEZMOI.txt': { c: 'Preuves techniques pour l\'audit ISO 27001 (étape 2) et le contrôle NIS2.\r\nDépôt GRC : curl.exe (et non l\'alias curl de Windows PowerShell 5.1).\r\n' } },
    dirs: ['C:\\', 'C:\\Users', 'C:\\Users\\adm-ql01', 'C:\\Preuves', 'C:\\Windows', 'C:\\Windows\\System32'],
  };
}

// ===================================================================== construction de l'état
CPL.build = () => {
  const g = baseGrc();
  const L = Object.assign(g, {
    v: 1, now: at(16, 9, 40), me: 'quentin',
    h: { 'srv-web01': baseWeb(), 'SRV-AD01': baseAd() },
    env: { GRC_TOKEN: 'grc_pat_7f3c9e2a41d84b0c9a5e7d21f0b6c3aa' },
    ev: [], ui: { route: 'home' }, R: {}, seq: { ev: 6, nc: 1, pt: 5, dpia: 1, br: 1, rev: 1, ser: 1180 },
  });
  const w = L.h['srv-web01'];
  w.fs['/etc/shadow'].c = shadowFile(w);
  w.fs['/var/log/nginx/access.log'].c = nginxLog();
  CPL.sshdReload(L, 'srv-web01');
  return L;
};

// ===================================================================== lecture de configuration (fichiers -> valeurs)
const fileC = (L, host, p) => { const f = L.h[host].fs[p]; return f ? f.c : null; };
CPL.fileC = fileC;
const confLines = c => String(c || '').split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
// sshd : la PREMIÈRE valeur rencontrée l'emporte, Include insère les fragments à sa position
CPL.sshdEffective = (L, host) => {
  const h = L.h[host]; const seen = {}; const errors = [];
  const walk = (path, depth) => {
    const c = fileC(L, host, path); if (c == null) return;
    String(c).split('\n').forEach((raw, i) => {
      const line = raw.replace(/#.*$/, '').trim(); if (!line) return;
      const m = line.match(/^(\S+)\s+(.+)$/); if (!m) { errors.push(`${path} line ${i + 1}: no argument after keyword "${line}"`); return; }
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'include') { const pat = v.replace(/\*/g, '§'); const pre = pat.split('§')[0]; Object.keys(h.fs).filter(p => p.startsWith(pre) && p.endsWith('.conf')).sort().forEach(p => walk(p, depth + 1)); return; }
      const KNOWN = ['port', 'permitrootlogin', 'maxauthtries', 'passwordauthentication', 'permitemptypasswords', 'x11forwarding', 'kbdinteractiveauthentication', 'usepam', 'printmotd', 'acceptenv', 'subsystem', 'clientaliveinterval', 'clientalivecountmax', 'logingracetime', 'banner', 'allowgroups', 'allowusers', 'loglevel', 'pubkeyauthentication', 'maxsessions', 'allowtcpforwarding', 'allowagentforwarding'];
      if (!KNOWN.includes(k)) { errors.push(`${path}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
      if (k === 'permitrootlogin' && !['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'].includes(v.toLowerCase())) { errors.push(`${path} line ${i + 1}: unsupported option "${v}".`); return; }
      if (k === 'maxauthtries' && !/^\d+$/.test(v)) { errors.push(`${path} line ${i + 1}: invalid number "${v}".`); return; }
      if (!(k in seen)) seen[k] = v;
    });
  };
  walk('/etc/ssh/sshd_config', 0);
  const d = { port: '22', permitrootlogin: 'without-password', maxauthtries: '6', passwordauthentication: 'yes', permitemptypasswords: 'no', x11forwarding: 'no', kbdinteractiveauthentication: 'yes', usepam: 'no', printmotd: 'yes', clientaliveinterval: '0', clientalivecountmax: '3', logingracetime: '120', banner: 'none', loglevel: 'INFO', pubkeyauthentication: 'yes', maxsessions: '10', allowtcpforwarding: 'yes', allowagentforwarding: 'yes' };
  const eff = Object.assign({}, d, seen); if (/^prohibit-password$/i.test(eff.permitrootlogin)) eff.permitrootlogin = 'without-password';
  return { eff: Object.fromEntries(Object.entries(eff).map(([k, v]) => [k, String(v).toLowerCase() === v ? v : (['permitrootlogin', 'passwordauthentication', 'x11forwarding', 'permitemptypasswords'].includes(k) ? v.toLowerCase() : v)])), errors };
};
CPL.sshdReload = (L, host) => { const r = CPL.sshdEffective(L, host); if (r.errors.length) return r; L.h[host].sshdRun = r.eff; return r; };
// sysctl : fichiers lus par sysctl --system (ordre lexical, le dernier gagne)
CPL.sysctlFiles = (L, host) => { const h = L.h[host]; const files = Object.keys(h.fs).filter(p => /^\/etc\/sysctl\.d\/[^/]+\.conf$/.test(p) && !/99-sysctl\.conf$/.test(p)).sort(); files.push('/etc/sysctl.conf'); return files; };
CPL.sysctlPersist = (L, host) => { const out = {}; CPL.sysctlFiles(L, host).forEach(p => confLines(fileC(L, host, p)).forEach(l => { const m = l.match(/^([\w.\-/]+)\s*=\s*(\S+)/); if (m) out[m[1].replace(/\//g, '.')] = m[2]; })); return out; };
CPL.loginDefs = (L, host) => { const o = {}; confLines(fileC(L, host, '/etc/login.defs')).forEach(l => { const m = l.match(/^(\w+)\s+(\S+)/); if (m) o[m[1]] = m[2]; }); return o; };
CPL.ini = (c, section) => { const o = {}; let cur = ''; String(c || '').split('\n').forEach(raw => { const l = raw.replace(/[#;].*$/, '').trim(); if (!l) return; const s = l.match(/^\[(.+)\]$/); if (s) { cur = s[1]; return; } if (!section || cur === section) { const m = l.match(/^([\w.]+)\s*=\s*(.*)$/); if (m) o[m[1]] = m[2].trim(); } }); return o; };
CPL.kv = c => { const o = {}; confLines(c).forEach(l => { const m = l.match(/^([\w_]+)\s*=\s*(.*)$/); if (m) o[m[1]] = m[2].trim(); }); return o; };
CPL.parseRetention = v => { const m = String(v || '').trim().match(/^(\d+)\s*(s|sec|min|h|hour|day|d|week|w|month|months|year|y)?$/i); if (!m) return 0; const n = +m[1], u = (m[2] || 's').toLowerCase(); const days = { s: 1 / 86400, sec: 1 / 86400, min: 1 / 1440, h: 1 / 24, hour: 1 / 24, day: 1, d: 1, week: 7, w: 7, month: 30.44, months: 30.44, year: 365.25, y: 365.25 }[u]; return n * days; };
CPL.limitsCoreHard = (L, host) => confLines(fileC(L, host, '/etc/security/limits.conf')).some(l => /^\*\s+hard\s+core\s+0$/.test(l.replace(/\s+/g, ' ')));
CPL.chronyServers = (L, host) => confLines(fileC(L, host, '/etc/chrony/chrony.conf')).filter(l => /^(server|pool)\s/.test(l)).map(l => l.split(/\s+/).slice(0, 2));

// ===================================================================== auditd : règles
CPL.parseAuditRule = (line) => {
  const t = line.trim().split(/\s+/); if (!t[0]) return null;
  if (t[0] === '-w') { const r = { type: 'watch', path: t[1], perm: 'rwxa', key: '' }; for (let i = 2; i < t.length; i++) { if (t[i] === '-p') r.perm = t[++i]; else if (t[i] === '-k') r.key = t[++i]; else if (t[i] === '-F' && /^key=/.test(t[i + 1] || '')) r.key = t[++i].slice(4); else return { err: `Option ${t[i]} not supported with -w` }; } if (!r.path) return { err: 'Option requires an argument -- \'w\'' }; if (!/^[rwxa]+$/.test(r.perm)) return { err: `Permission ${r.perm} isn't supported` }; return r; }
  if (t[0] === '-a') { const r = { type: 'syscall', list: t[1] || '', fields: [], sc: [], key: '' }; if (!/^(always|never),(exit|task|user|exclude)$|^(exit|task|user|exclude),(always|never)$/.test(r.list)) return { err: `Append rule - bad keyword ${t[1] || ''}` }; for (let i = 2; i < t.length; i++) { if (t[i] === '-S') r.sc.push(...(t[++i] || '').split(',')); else if (t[i] === '-F') { const f = t[++i] || ''; if (/^key=/.test(f)) r.key = f.slice(4); else r.fields.push(f); } else if (t[i] === '-k') r.key = t[++i]; else return { err: `Option ${t[i]} not supported` }; } return r; }
  if (/^-[DbfecsRrl]$|^--backlog_wait_time$|^--loginuid-immutable$/.test(t[0])) return { type: 'ctl', opt: t[0], val: t[1] };
  return { err: `Unknown option ${t[0]}` };
};
CPL.ruleText = r => r.type === 'watch' ? `-w ${r.path} -p ${r.perm}${r.key ? ' -k ' + r.key : ''}` : `-a ${r.list.startsWith('always') || r.list.startsWith('never') ? r.list : r.list.split(',').reverse().join(',')}${r.fields.filter(f => /^arch=/.test(f)).map(f => ' -F ' + f).join('')}${r.sc.length ? ' -S ' + r.sc.join(',') : ''}${r.fields.filter(f => !/^arch=/.test(f)).map(f => ' -F ' + f).join('')}${r.key ? ' -F key=' + r.key : ''}`;
CPL.auditHasWatch = (L, host, path, perms, key) => L.h[host].audit.rules.some(r => r.type === 'watch' && r.path.replace(/\/$/, '') === path && perms.split('').every(p => r.perm.includes(p)) && (!key || r.key === key));
CPL.auditHasExecRoot = (L, host) => L.h[host].audit.rules.some(r => r.type === 'syscall' && /always/.test(r.list) && /exit/.test(r.list) && r.sc.includes('execve') && r.fields.includes('arch=b64') && r.fields.some(f => /^euid=0$/.test(f)) && !!r.key);
// les règles persistantes (rules.d) produisent-elles le même jeu que le noyau ?
CPL.rulesD = (L, host) => { const h = L.h[host]; return Object.keys(h.fs).filter(p => /^\/etc\/audit\/rules\.d\/[^/]+\.rules$/.test(p)).sort().flatMap(p => String(h.fs[p].c).split('\n')).map(l => l.trim()).filter(l => l && !l.startsWith('#')); };
CPL.persistentRules = (L, host) => CPL.rulesD(L, host).map(CPL.parseAuditRule).filter(r => r && !r.err && r.type !== 'ctl');
CPL.auditPersistent = (L, host, pred) => CPL.persistentRules(L, host).some(pred);
// événement d'audit produit par une action (si une règle de surveillance correspond)
CPL.auditEmit = (L, host, o) => {
  const h = L.h[host]; if (!h.audit || !h.audit.enabled) return;
  const ser = ++L.seq.ser; const sec = (ser * 7) % 60;
  for (const r of h.audit.rules) {
    if (r.type === 'watch' && o.path && (o.path === r.path || o.path.startsWith(r.path.replace(/\/?$/, '/'))) && (o.mode === 'w' ? /[wa]/.test(r.perm) : r.perm.includes(o.mode))) { h.auditEvents.push(Object.assign({ ser, sec, min: L.now, key: r.key || '(null)' }, o)); return; }
    if (r.type === 'syscall' && o.exec && r.sc.includes('execve') && o.euid === 0) { h.auditEvents.push(Object.assign({ ser, sec, min: L.now, key: r.key || '(null)', syscall: 'execve' }, o)); return; }
  }
};

// ===================================================================== OpenSCAP : règles modélisées (sous-ensemble du profil)
const RID = s => 'xccdf_org.ssgproject.content_rule_' + s;
// OpenSCAP et Lynis lisent les fichiers (comme « sshd -T ») : la configuration du démon en cours n'est mise à jour qu'au reload
const sshF = L => CPL.sshdEffective(L, 'srv-web01').eff;
const sx = (L, k) => String(L.h['srv-web01'].sysctl[k]);
const persistOk = (L, k, ok) => { const p = CPL.sysctlPersist(L, 'srv-web01'); return p[k] != null && ok(String(p[k])); };
const RULES = [
  ['partition_for_tmp', 'Ensure /tmp Located On Separate Partition', 'low', () => 'fail', ['min', 'int', 'enh', 'high']],
  ['partition_for_var_log_audit', 'Ensure /var/log/audit Located On Separate Partition', 'low', () => 'fail', ['int', 'enh', 'high']],
  ['grub2_password', 'Set Boot Loader Password in grub2', 'high', () => 'fail', ['int', 'enh', 'high']],
  ['sshd_disable_root_login', 'Disable SSH Root Login', 'medium', L => sshF(L).permitrootlogin === 'no' ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['sshd_set_max_auth_tries', 'Set SSH authentication attempt limit', 'medium', L => +sshF(L).maxauthtries <= 4 ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sshd_disable_empty_passwords', 'Disable SSH Access via Empty Passwords', 'high', L => sshF(L).permitemptypasswords === 'no' ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['sshd_disable_x11_forwarding', 'Disable X11 Forwarding', 'medium', L => sshF(L).x11forwarding === 'no' ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sysctl_kernel_dmesg_restrict', 'Restrict Access to Kernel Message Buffer', 'low', L => sx(L, 'kernel.dmesg_restrict') === '1' && persistOk(L, 'kernel.dmesg_restrict', v => v === '1') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sysctl_kernel_kptr_restrict', 'Restrict Exposed Kernel Pointer Addresses Access', 'medium', L => +sx(L, 'kernel.kptr_restrict') >= 1 && persistOk(L, 'kernel.kptr_restrict', v => +v >= 1) ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sysctl_kernel_randomize_va_space', 'Enable Randomized Layout of Virtual Address Space', 'medium', L => sx(L, 'kernel.randomize_va_space') === '2' ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['sysctl_net_ipv4_conf_all_send_redirects', 'Disable Kernel Parameter for Sending ICMP Redirects on all IPv4 Interfaces', 'medium', L => sx(L, 'net.ipv4.conf.all.send_redirects') === '0' && persistOk(L, 'net.ipv4.conf.all.send_redirects', v => v === '0') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sysctl_net_ipv4_ip_forward', 'Disable Kernel Parameter for IP Forwarding on IPv4 Interfaces', 'medium', L => sx(L, 'net.ipv4.ip_forward') === '0' ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sysctl_fs_suid_dumpable', 'Disable Core Dumps for SUID programs', 'medium', L => sx(L, 'fs.suid_dumpable') === '0' && persistOk(L, 'fs.suid_dumpable', v => v === '0') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['file_permissions_etc_shadow', 'Verify Permissions on /etc/shadow File', 'medium', L => { const f = L.h['srv-web01'].fs['/etc/shadow']; return f && (parseInt(f.m, 8) & 0o137) === 0 ? 'pass' : 'fail'; }, ['min', 'int', 'enh', 'high']],
  ['file_groupowner_etc_shadow', 'Verify Group Who Owns shadow File', 'medium', L => L.h['srv-web01'].fs['/etc/shadow'].g === 'shadow' ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['file_permissions_etc_passwd', 'Verify Permissions on /etc/passwd File', 'medium', L => (parseInt(L.h['srv-web01'].fs['/etc/passwd'].m, 8) & 0o133) === 0 ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['package_telnet_removed', 'Remove telnet Clients', 'low', L => L.h['srv-web01'].pkgs.telnet || L.h['srv-web01'].pkgs['inetutils-telnet'] ? 'fail' : 'pass', ['min', 'int', 'enh', 'high']],
  ['service_auditd_enabled', 'Enable auditd Service', 'medium', L => L.h['srv-web01'].services.auditd.enabled && L.h['srv-web01'].services.auditd.active ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['audit_rules_usergroup_modification_passwd', 'Record Events that Modify User/Group Information - /etc/passwd', 'medium', L => CPL.auditPersistent(L, 'srv-web01', r => r.type === 'watch' && r.path === '/etc/passwd' && /w/.test(r.perm) && /a/.test(r.perm)) && CPL.auditHasWatch(L, 'srv-web01', '/etc/passwd', 'wa') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['audit_rules_usergroup_modification_shadow', 'Record Events that Modify User/Group Information - /etc/shadow', 'medium', L => CPL.auditPersistent(L, 'srv-web01', r => r.type === 'watch' && r.path === '/etc/shadow' && /w/.test(r.perm) && /a/.test(r.perm)) && CPL.auditHasWatch(L, 'srv-web01', '/etc/shadow', 'wa') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['audit_rules_sysadmin_actions', 'Ensure auditd Collects System Administrator Actions', 'medium', L => CPL.auditPersistent(L, 'srv-web01', r => r.type === 'watch' && r.path === '/etc/sudoers' && /w/.test(r.perm)) && CPL.auditHasWatch(L, 'srv-web01', '/etc/sudoers', 'wa') ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['banner_etc_issue', 'Modify the System Login Banner', 'medium', L => /autoris|authorized/i.test(fileC(L, 'srv-web01', '/etc/issue')) ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['kernel_module_usb-storage_disabled', 'Disable Modprobe Loading of USB Storage Driver', 'medium', () => 'fail', ['enh', 'high']],
  ['accounts_umask_etc_login_defs', 'Ensure the Default Umask is Set Correctly in login.defs', 'medium', L => CPL.loginDefs(L, 'srv-web01').UMASK === '027' || CPL.loginDefs(L, 'srv-web01').UMASK === '077' ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['sudo_add_use_pty', 'Ensure Only Users Logged In To Real tty Can Execute Sudo - sudo use_pty', 'medium', L => /^Defaults\s+use_pty/m.test(fileC(L, 'srv-web01', '/etc/sudoers')) ? 'pass' : 'fail', ['int', 'enh', 'high']],
  ['package_rsyslog_installed', 'Ensure rsyslog is Installed', 'medium', L => L.h['srv-web01'].pkgs.rsyslog ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['service_rsyslog_enabled', 'Enable rsyslog Service', 'medium', L => L.h['srv-web01'].services.rsyslog.enabled ? 'pass' : 'fail', ['min', 'int', 'enh', 'high']],
  ['ensure_logrotate_activated', 'Ensure Logrotate Runs Periodically', 'low', () => 'pass', ['int', 'enh', 'high']],
  ['package_sudo_installed', 'Install sudo Package', 'medium', () => 'pass', ['min', 'int', 'enh', 'high']],
  ['accounts_password_all_shadowed', 'Verify All Account Password Hashes are Shadowed', 'medium', () => 'pass', ['min', 'int', 'enh', 'high']],
  ['no_empty_passwords_etc_shadow', 'Ensure There Are No Accounts With Blank or Null Passwords', 'high', () => 'pass', ['min', 'int', 'enh', 'high']],
  ['accounts_no_uid_except_zero', 'Verify Only Root Has UID 0', 'high', () => 'pass', ['min', 'int', 'enh', 'high']],
];
CPL.RULES = RULES.map(([id, title, sev, chk, lv]) => ({ id: RID(id), short: id, title, sev, chk, lv }));
CPL.M2_TARGETS = ['sshd_disable_root_login', 'sshd_set_max_auth_tries', 'sysctl_kernel_dmesg_restrict', 'sysctl_kernel_kptr_restrict', 'file_permissions_etc_shadow', 'package_telnet_removed'].map(RID);
const LV = { anssi_bp28_minimal: 'min', anssi_bp28_intermediary: 'int', anssi_bp28_enhanced: 'enh', anssi_bp28_high: 'high', standard: 'min' };
CPL.evalProfile = (L, profileId) => {
  const short = String(profileId).replace('xccdf_org.ssgproject.content_profile_', ''); const lv = LV[short]; if (!lv) return null;
  const res = CPL.RULES.filter(r => r.lv.includes(lv)).map(r => ({ id: r.id, title: r.title, sev: r.sev, result: r.chk(L) }));
  const pass = res.filter(r => r.result === 'pass').length, fail = res.filter(r => r.result === 'fail').length;
  const W = { low: 1, medium: 1, high: 1 }; const tot = res.reduce((a, r) => a + W[r.sev], 0), ok = res.filter(r => r.result === 'pass').reduce((a, r) => a + W[r.sev], 0);
  return { profile: 'xccdf_org.ssgproject.content_profile_' + short, res, pass, fail, score: Math.round(10000 * ok / tot) / 100 };
};
CPL.arfXml = (L, scan) => {
  const rr = scan.res.map(r => `      <rule-result idref="${r.id}" severity="${r.sev}" time="${isoT(scan.at)}"><result>${r.result}</result></rule-result>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<arf:asset-report-collection xmlns:arf="http://scap.nist.gov/schema/asset-reporting-format/1.1">\n  <arf:reports>\n    <arf:report id="xccdf1">\n     <TestResult xmlns="http://checklists.nist.gov/xccdf/1.2" id="xccdf_org.open-scap_testresult_${scan.profile.replace('xccdf_org.ssgproject.content_profile_', '')}" start-time="${isoT(scan.at)}" end-time="${isoT(scan.at, 41)}" version="0.1.76" test-system="cpe:/a:redhat:openscap:1.3.7">\n      <benchmark href="#scap_org.open-scap_comp_ssg-debian12-xccdf.xml" id="xccdf_org.ssgproject.content_benchmark_DEBIAN-12"/>\n      <title>OSCAP Scan Result</title>\n      <profile idref="${scan.profile}"/>\n      <target>srv-web01</target>\n      <target-address>10.20.0.21</target-address>\n${rr}\n      <score system="urn:xccdf:scoring:default" maximum="100.000000">${scan.score.toFixed(6)}</score>\n     </TestResult>\n    </arf:report>\n  </arf:reports>\n</arf:asset-report-collection>\n`;
};
CPL.htmlReport = (L, scan) => `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>srv-web01 - OpenSCAP Evaluation Report</title></head>\n<body>\n<h1>OpenSCAP Evaluation Report</h1>\n<p>Profile: ${scan.profile}</p>\n<p>Evaluation started: ${isoT(scan.at)}</p>\n<p>Rules passed: ${scan.pass} — Rules failed: ${scan.fail} — Score: ${scan.score.toFixed(2)}%</p>\n<table>\n${scan.res.map(r => `<tr class="rule-overview-leaf rule-overview-${r.result}"><td>${r.title}</td><td>${r.sev}</td><td>${r.result}</td></tr>`).join('\n')}\n</table>\n</body></html>\n`;
CPL.lastScan = (L, host, profilePart) => { const s = L.h[host].scans.filter(x => !profilePart || x.profile.includes(profilePart)); return s[s.length - 1] || null; };

// ===================================================================== Lynis : tests modélisés et indice de durcissement
const LY_BASE = { pts: 132, max: 214 }; // tests non modélisés (résultats figés de srv-web01)
CPL.LYNIS = [
  { id: 'BANN-7126', cat: 'Banners and identification', d: 'Checking issue banner (/etc/issue)', pts: 2, ok: L => /autoris|authorized/i.test(fileC(L, 'srv-web01', '/etc/issue')), sug: 'Add a legal banner to /etc/issue, to warn unauthorized users' },
  { id: 'BANN-7130', cat: 'Banners and identification', d: 'Checking issue.net banner (/etc/issue.net)', pts: 2, ok: L => /autoris|authorized/i.test(fileC(L, 'srv-web01', '/etc/issue.net')), sug: 'Add legal banner to /etc/issue.net, to warn unauthorized users' },
  { id: 'KRNL-5820', cat: 'Kernel', d: 'Checking core dumps configuration', pts: 3, ok: L => CPL.limitsCoreHard(L, 'srv-web01') && sx(L, 'fs.suid_dumpable') === '0' && persistOk(L, 'fs.suid_dumpable', v => v === '0'), sug: 'If not required, consider explicit disabling of core dump in /etc/security/limits.conf file' },
  { id: 'PKGS-7392', cat: 'Software: packages', d: 'Checking for vulnerable packages (security repository)', pts: 4, warn: true, ok: L => !['openssh-server', 'openssh-client', 'libssl3', 'openssl'].some(p => L.h['srv-web01'].upg[p]), sug: 'Found one or more vulnerable packages.' },
  { id: 'SSH-7408', cat: 'SSH Support', d: 'Checking SSH specific defined options', pts: 4, ok: L => { const s = sshF(L); return s.permitrootlogin === 'no' && +s.maxauthtries <= 4 && s.x11forwarding === 'no'; }, sug: 'Consider hardening SSH configuration: PermitRootLogin, MaxAuthTries, X11Forwarding' },
  { id: 'ACCT-9630', cat: 'Accounting', d: 'Checking for audit rules', pts: 3, ok: L => L.h['srv-web01'].audit.rules.length > 0, sug: 'Audit daemon is enabled with an empty ruleset. Disable the daemon or define rules' },
  { id: 'FILE-7524', cat: 'File Permissions', d: 'Performing file permissions check (/etc/shadow)', pts: 2, ok: L => CPL.RULES.find(r => r.short === 'file_permissions_etc_shadow').chk(L) === 'pass', sug: 'Consider restricting file permissions (see /etc/shadow)' },
];
CPL.lynisRun = L => {
  const r = CPL.LYNIS.map(t => ({ t, ok: !!t.ok(L) }));
  const pts = LY_BASE.pts + r.filter(x => x.ok).reduce((a, x) => a + x.t.pts, 0), max = LY_BASE.max + r.reduce((a, x) => a + x.t.pts, 0);
  return { r, idx: Math.floor(100 * pts / max), tests: 247 };
};

// ===================================================================== GRC : actions de la console (et des API)
const logGrc = (L, who, what) => { L.log.push({ t: L.now, who, what }); if (L.log.length > 200) L.log.shift(); };
CPL.ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.now }, o || {})); };
CPL.evidenceAdd = (L, o) => {
  const id = 'EV-' + pad(L.seq.ev++, 4);
  const ctl = (o.controls || []).filter(c => CPL.ctl(c));
  const e = { id, name: o.name, host: o.host, path: o.path, sha256: o.sha256, controls: ctl, at: L.now, by: o.by || L.me, size: o.size || 0 };
  L.evidence.push(e); ctl.forEach(c => { if (L.soa[c] && !L.soa[c].ev.includes(id)) L.soa[c].ev.push(id); });
  logGrc(L, o.by || L.me, `Preuve ${id} déposée (${o.name}) et liée à ${ctl.join(', ') || 'aucune mesure'}`);
  return e;
};
CPL.deadlines = b => b && b.aware != null ? { cnil: b.aware + 72 * 60, early: b.aware + 24 * 60, notif: b.aware + 72 * 60, final: b.nis2 && b.nis2.notifAt != null ? b.nis2.notifAt + 30 * 1440 : null } : {};
CPL.act = (L, op, a = {}) => {
  const who = a.by || L.me; let r = true;
  switch (op) {
    case 'nis2.qualify': { L.nis2.sector = a.sector; L.nis2.size = a.size; L.nis2.status = CPL.qualify(a.sector, a.size); logGrc(L, who, `Qualification NIS2 : ${L.nis2.status}`); CPL.ev(L, 'nis2q', { status: L.nis2.status }); r = L.nis2.status; break; }
    case 'nis2.register': { if (!a.contact || !a.ranges) return 'Champs obligatoires manquants : point de contact et plages d\'adresses IP.'; Object.assign(L.nis2, { registered: true, regAt: L.now, contact: a.contact, ranges: a.ranges, states: a.states || 'France' }); logGrc(L, who, 'Enregistrement NIS2 transmis à l\'ANSSI'); break; }
    case 'nis2.measure': L.nis2.measures[a.id] = a.status; logGrc(L, who, `Mesure art. 21.2.${a.id} : ${a.status}`); break;
    case 'nis2.approve': L.nis2.approval = true; L.nis2.approvalAt = L.now; logGrc(L, a.by || 'Direction générale', 'Mesures de gestion des risques approuvées par la direction (art. 20.1)'); break;
    case 'nis2.training': L.nis2.training = true; L.nis2.trainingAt = a.date || iso(L.now + 30 * 1440); logGrc(L, who, `Formation cyber des dirigeants planifiée le ${L.nis2.trainingAt} (art. 20.2)`); break;
    case 'scope.site': { const s = L.scope.sites.find(x => x.id === a.id); if (s) { s.in = a.in; s.just = a.just || ''; } logGrc(L, who, `Périmètre : ${a.id} ${a.in ? 'inclus' : 'exclu'}`); break; }
    case 'scope.statement': L.scope.statement = a.text || ''; logGrc(L, who, 'Énoncé du domaine d\'application mis à jour'); break;
    case 'asset.update': { const x = L.assets.find(z => z.id === a.id); if (!x) return 'Actif inconnu'; ['owner', 'D', 'I', 'C', 'P'].forEach(k => { if (a[k] !== undefined) x[k] = k === 'owner' ? a[k] : +a[k]; }); logGrc(L, who, `Actif ${a.id} mis à jour`); break; }
    case 'risk.update': { const x = L.risks.find(z => z.id === a.id); if (!x) return 'Risque inconnu'; ['L', 'I', 'rL', 'rI'].forEach(k => { if (a[k] !== undefined) x[k] = +a[k]; }); ['treat', 'owner'].forEach(k => { if (a[k] !== undefined) x[k] = a[k]; }); if (a.ctl) x.ctl = a.ctl; logGrc(L, who, `Risque ${a.id} mis à jour`); break; }
    case 'risk.accept': { const x = L.risks.find(z => z.id === a.id); if (!x) return 'Risque inconnu'; if (a.by !== x.owner) return `Seul le propriétaire du risque (${x.owner}) peut accepter le risque résiduel.`; if (x.rL * x.rI > L.threshold) return `Risque résiduel ${x.rL} × ${x.rI} = ${x.rL * x.rI}, supérieur au seuil d'acceptation (${L.threshold}) : complète d'abord le traitement.`; x.acc = { by: a.by, at: L.now, note: a.note || '' }; logGrc(L, a.by, `Risque résiduel ${a.id} accepté (${x.rL}×${x.rI})`); break; }
    case 'soa.set': { const c = L.soa[a.id]; if (!c) return 'Mesure inconnue'; if (a.app !== undefined) c.app = !!a.app; if (a.just !== undefined) c.just = a.just; if (a.status !== undefined) c.status = a.status; if (!c.app) c.status = 'Exclue'; else if (c.status === 'Exclue') c.status = a.status && a.status !== 'Exclue' ? a.status : 'Planifiée'; logGrc(L, who, `SoA ${a.id} : ${c.app ? 'applicable' : 'exclue'} — ${c.status}`); break; }
    case 'soa.link': { const c = L.soa[a.id]; const e = L.evidence.find(x => x.id === a.ev); if (!c || !e) return 'Mesure ou preuve inconnue'; if (!c.ev.includes(e.id)) c.ev.push(e.id); if (!e.controls.includes(a.id)) e.controls.push(a.id); logGrc(L, who, `Preuve ${e.id} liée à ${a.id}`); break; }
    case 'plan.add': { const id = 'PT-' + pad(L.seq.pt++); L.plan.push({ id, title: a.title, risk: a.risk || '', ctl: a.ctl || '', owner: a.owner || '', due: a.due || '', status: a.status || 'À lancer', nc: a.nc || '' }); logGrc(L, who, `Action ${id} ajoutée au plan de traitement`); r = id; break; }
    case 'plan.status': { const p = L.plan.find(x => x.id === a.id); if (p) p.status = a.status; break; }
    case 'ropa.update': { const t = L.ropa.find(x => x.id === a.id); if (!t) return 'Traitement inconnu'; ['base', 'dur', 'transfer', 'sec', 'art28', 'fin', 'cats'].forEach(k => { if (a[k] !== undefined) t[k] = a[k]; }); logGrc(L, who, `Registre art. 30 : ${a.id} mis à jour`); break; }
    case 'dpia.create': { const t = L.ropa.find(x => x.id === a.ropa); if (!t) return 'Traitement inconnu'; const id = 'AIPD-' + pad(L.seq.dpia++); L.dpias.push({ id, ropa: a.ropa, crit: a.crit || [], nec: a.nec || '', risks: a.risks || [], measures: a.measures || '', dpo: '', decision: '', at: L.now }); t.dpia = id; logGrc(L, who, `${id} ouverte pour ${a.ropa}`); r = id; break; }
    case 'dpia.update': { const d = L.dpias.find(x => x.id === a.id); if (!d) return 'AIPD inconnue'; ['crit', 'nec', 'measures', 'dpo', 'decision', 'risks'].forEach(k => { if (a[k] !== undefined) d[k] = a[k]; }); logGrc(L, who, `${a.id} mise à jour`); break; }
    case 'breach.update': { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue'; ['aware', 'nature', 'count', 'cats', 'risk', 'persons', 'sig'].forEach(k => { if (a[k] !== undefined) b[k] = a[k]; }); logGrc(L, who, `Violation ${a.id} qualifiée`); break; }
    case 'breach.cnil': { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue'; const miss = CPL.BREACH_CONTENT.filter(([k]) => !(a.content || {})[k]).map(([, l]) => l); if (miss.length) return 'Notification incomplète : ' + miss.join(' ; '); b.cnil = { at: L.now, content: a.content, ref: 'NOTIF-CNIL-2026-' + (48000 + L.now % 997) }; logGrc(L, who, `Notification CNIL transmise (${b.cnil.ref})`); break; }
    case 'breach.persons': { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue'; b.comm = { at: L.now, target: a.target, channel: a.channel || 'Courriel' }; logGrc(L, who, `Communication aux personnes concernées : ${a.target}`); break; }
    case 'breach.nis2': { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue'; b.nis2 = b.nis2 || {}; if (a.step === 'early') b.nis2.earlyAt = L.now; if (a.step === 'notif') b.nis2.notifAt = L.now; if (a.step === 'final') b.nis2.finalAt = L.now; if (a.planNotif) b.nis2.planNotif = a.planNotif; logGrc(L, who, `NIS2 : ${a.step === 'early' ? 'alerte précoce' : a.step === 'notif' ? 'notification d\'incident' : 'rapport final'} transmis à l'ANSSI`); break; }
    case 'nc.update': { const n = L.ncs.find(x => x.id === a.id); if (!n) return 'NC inconnue'; if (a.status === 'Soumise à l\'auditeur' && !(n.ev || []).length) return 'Aucune preuve liée : l\'auditeur ne lèvera pas une non-conformité sur parole.'; if (a.status === 'Clôturée') return 'Seul l\'auditeur peut clôturer une non-conformité.'; ['cause', 'correction', 'action', 'owner', 'due', 'status'].forEach(k => { if (a[k] !== undefined) n[k] = a[k]; }); logGrc(L, who, `${a.id} mise à jour`); break; }
    case 'nc.link': { const n = L.ncs.find(x => x.id === a.id); const e = L.evidence.find(x => x.id === a.ev); if (!n || !e) return 'NC ou preuve inconnue'; n.ev = n.ev || []; if (!n.ev.includes(e.id)) n.ev.push(e.id); logGrc(L, who, `Preuve ${e.id} liée à ${a.id}`); break; }
    case 'scope.approve': if ((L.scope.statement || '').trim().length < 60) return 'Rédige d\'abord l\'énoncé du domaine d\'application.'; L.scope.approved = true; L.scope.approvedAt = L.now; logGrc(L, a.by || 'Direction générale', 'Domaine d\'application approuvé'); break;
    case 'review.record': { const id = 'RD-2026-' + pad(L.seq.rev++); L.reviews.push({ id, at: L.now, inputs: a.inputs || [], decisions: a.decisions || '', by: a.by || 'Direction générale' }); logGrc(L, who, `Revue de direction ${id} enregistrée`); r = id; break; }
    case 'evidence.upload': r = CPL.evidenceAdd(L, a); break;
    default: return 'Opération inconnue : ' + op;
  }
  CPL.ev(L, 'act', { op, id: a.id });
  return r;
};

// ===================================================================== assistants pour les objectifs
CPL.api = {
  soa: (L, id) => L.soa[id],
  evFor: (L, ctl, pred) => L.evidence.filter(e => e.controls.includes(ctl) && (!pred || pred(e))),
  evIs: (L, k, pred) => L.ev.some(e => e.k === k && (!pred || pred(e))),
  file: (L, host, p) => L.h[host].fs[p],
  scan: (L, host, part) => CPL.lastScan(L, host, part),
  eff: (L, host) => L.h[host].sshdRun,
  ruleRes: (scan, short) => { const x = scan && scan.res.find(r => r.id === RID(short)); return x ? x.result : null; },
  risk: (L, id) => L.risks.find(r => r.id === id),
  asset: (L, id) => L.assets.find(a => a.id === id),
  ropa: (L, id) => L.ropa.find(t => t.id === id),
  breach: L => L.breaches[0],
  nc: (L, id) => L.ncs.find(n => n.id === id),
  // la preuve déposée correspond-elle exactement au contenu du fichier sur l'hôte ?
  evMatches: (L, e) => { const h = L.h[e.host]; if (!h) return false; const f = h.fs[e.path]; return !!f && sha256(f.c) === e.sha256; },
};

// ===================================================================== persistance
CPL.snapshot = L => JSON.stringify(L);
CPL.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); L.R = {}; L.ui = L.ui || { route: 'home' }; return L; };
})(typeof window !== 'undefined' ? window : globalThis);
