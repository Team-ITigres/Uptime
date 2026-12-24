/* Uptime · L'ordinateur, de zéro — modèle de l'atelier d'Aurora (sans DOM).
   Un ordinateur simulé est un châssis, des emplacements, des pièces et des câbles : l'écran que voit l'apprenant est toujours
   CALCULÉ à partir de cet état (X.state), jamais écrit d'avance. Fiches d'inventaire, demandes, relevés et téléphones partagent
   le même état L. Toute modification passe par X.act(L, op, args), qui refuse les gestes dangereux avec une explication. */
(function (G) {
'use strict';
const X = G.POSTE = {};

// ===================================================================== utilitaires
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const num = (n, d = 0) => { const s = (+n).toFixed(d).split('.'); return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (s[1] ? ',' + s[1] : ''); };
const parse = s => { const t = String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.'); return t === '' || isNaN(+t) ? null : +t; };
const err = (m, help) => { const e = new Error(m); e.po = true; e.help = help || ''; throw e; };
const GIB = Math.pow(2, 30);
// capacité commerciale (Go, base 1000) → chiffre affiché par Windows (base 1024, écrit « Go »)
const winGo = go => Math.floor(go * 1e9 / GIB);
// clé de contrôle d'un IMEI (algorithme de Luhn) : 14 chiffres → 15e
const luhn = d14 => { let s = 0; for (let i = 0; i < 14; i++) { let v = +d14[i]; if (i % 2 === 1) { v *= 2; if (v > 9) v -= 9; } s += v; } return String((10 - s % 10) % 10); };
const imeiOk = v => { const t = String(v || '').replace(/\D/g, ''); return t.length === 15 && luhn(t.slice(0, 14)) === t[14]; };
X.util = { esc, norm, num, parse, winGo, luhn, imeiOk, GIB };

// ===================================================================== catalogue des pièces
// k : famille ; n : nom ; court : nom court sur le schéma ; sp : fiche technique ; le reste sert aux règles de compatibilité
const KINDS = X.KINDS = {
  cpu: { n: 'Processeur', role: 'Il exécute les instructions des programmes : c\'est lui qui calcule.' },
  cooler: { n: 'Refroidisseur du processeur', role: 'Il évacue la chaleur du processeur. Sans lui, le processeur surchauffe en quelques secondes.' },
  ram: { n: 'Mémoire vive', role: 'Elle garde ce qui est ouvert en ce moment. Elle s\'efface dès que le courant est coupé.' },
  nvme: { n: 'Stockage SSD NVMe', role: 'Il garde les fichiers, les applications et Windows, même éteint. Il se visse à plat sur la carte mère.' },
  sata: { n: 'Stockage SATA', role: 'Il garde les fichiers même éteint. Il se fixe dans une baie et se relie par deux câbles : données et courant.' },
  gpu: { n: 'Carte graphique', role: 'Elle fabrique l\'image envoyée à l\'écran. Beaucoup de processeurs savent déjà le faire seuls.' },
  psu: { n: 'Alimentation', role: 'Elle transforme le courant de la prise (230 V) en basses tensions utilisables par les pièces.' },
  bat: { n: 'Pile de la carte mère', role: 'Elle garde l\'heure et les réglages de démarrage quand le PC est débranché.' },
  fan: { n: 'Ventilateur du boîtier', role: 'Il fait circuler l\'air : l\'air frais entre à l\'avant, l\'air chaud sort à l\'arrière.' },
  board: { n: 'Carte mère', role: 'La grande carte sur laquelle tout se branche : elle relie toutes les pièces entre elles.' },
  hotpsu: { n: 'Alimentation de serveur', role: 'Un bloc amovible. Un serveur en a souvent deux : si l\'un lâche, l\'autre prend toute la charge.' },
  srvdisk: { n: 'Disque de serveur', role: 'Un disque dans un tiroir : il s\'enlève par l\'avant, serveur allumé.' },
};
const P = X.PARTS = {
  // ----- processeurs
  'i5-12400': { k: 'cpu', n: 'Intel Core i5-12400', court: 'Core i5-12400', sock: 'LGA1700', ddr: ['DDR4', 'DDR5'], ig: 'Intel UHD Graphics 730', ghz: '2,50 GHz', w11: true, sp: [['Support', 'LGA1700'], ['Cœurs / threads', '6 / 12'], ['Fréquence de base', '2,5 GHz'], ['Fréquence maximale', '4,4 GHz'], ['Mémoire acceptée', 'DDR4-3200, DDR5-4800'], ['Partie graphique', 'Intel UHD Graphics 730'], ['Puissance de base', '65 W']] },
  'i3-12100': { k: 'cpu', n: 'Intel Core i3-12100', court: 'Core i3-12100', sock: 'LGA1700', ddr: ['DDR4', 'DDR5'], ig: 'Intel UHD Graphics 730', ghz: '3,30 GHz', w11: true, sp: [['Support', 'LGA1700'], ['Cœurs / threads', '4 / 8'], ['Fréquence de base', '3,3 GHz'], ['Fréquence maximale', '4,3 GHz'], ['Mémoire acceptée', 'DDR4-3200, DDR5-4800'], ['Partie graphique', 'Intel UHD Graphics 730'], ['Puissance de base', '60 W']] },
  'i5-14500': { k: 'cpu', n: 'Intel Core i5-14500', court: 'Core i5-14500', sock: 'LGA1700', ddr: ['DDR4', 'DDR5'], ig: 'Intel UHD Graphics 770', ghz: '2,60 GHz', w11: true, sp: [['Support', 'LGA1700'], ['Cœurs / threads', '14 / 20'], ['Fréquence de base', '2,6 GHz'], ['Fréquence maximale', '5,0 GHz'], ['Mémoire acceptée', 'DDR4-3200, DDR5-4800'], ['Partie graphique', 'Intel UHD Graphics 770'], ['Puissance de base', '65 W']] },
  'i5-14400F': { k: 'cpu', n: 'Intel Core i5-14400F', court: 'Core i5-14400F', sock: 'LGA1700', ddr: ['DDR4', 'DDR5'], ig: null, ghz: '2,50 GHz', w11: true, sp: [['Support', 'LGA1700'], ['Cœurs / threads', '10 / 16'], ['Fréquence de base', '2,5 GHz'], ['Fréquence maximale', '4,7 GHz'], ['Mémoire acceptée', 'DDR4-3200, DDR5-4800'], ['Partie graphique', 'Aucune (carte graphique obligatoire)'], ['Puissance de base', '65 W']] },
  'r5-9600X': { k: 'cpu', n: 'AMD Ryzen 5 9600X', court: 'Ryzen 5 9600X', sock: 'AM5', ddr: ['DDR5'], ig: 'AMD Radeon Graphics', ghz: '3,90 GHz', w11: true, sp: [['Support', 'AM5'], ['Cœurs / threads', '6 / 12'], ['Fréquence de base', '3,9 GHz'], ['Fréquence maximale', '5,4 GHz'], ['Mémoire acceptée', 'DDR5-5600'], ['Partie graphique', 'AMD Radeon Graphics'], ['Puissance de base', '65 W']] },
  'i5-6500': { k: 'cpu', n: 'Intel Core i5-6500', court: 'Core i5-6500', sock: 'LGA1151', ddr: ['DDR4'], ig: 'Intel HD Graphics 530', ghz: '3,20 GHz', w11: false, sp: [['Support', 'LGA1151'], ['Cœurs / threads', '4 / 4'], ['Fréquence de base', '3,2 GHz'], ['Fréquence maximale', '3,6 GHz'], ['Mémoire acceptée', 'DDR4-2133'], ['Partie graphique', 'Intel HD Graphics 530'], ['Puissance de base', '65 W'], ['Windows 11', 'Non pris en charge (processeur de 2015)']] },
  'ultra5-125U': { k: 'cpu', n: 'Intel Core Ultra 5 125U', court: 'Core Ultra 5 125U', sock: 'soudé', ddr: ['DDR5'], ig: 'Intel Graphics', ghz: '1,30 GHz', w11: true, sp: [['Support', 'Soudé sur la carte mère'], ['Cœurs / threads', '12 / 14'], ['Fréquence maximale', '4,3 GHz'], ['Partie graphique', 'Intel Graphics'], ['Puissance de base', '15 W']] },
  'xeon-2434': { k: 'cpu', n: 'Intel Xeon E-2434', court: 'Xeon E-2434', sock: 'LGA1700', ddr: ['DDR5E'], ig: null, ghz: '3,40 GHz', w11: true, sp: [['Support', 'LGA1700'], ['Cœurs / threads', '4 / 8'], ['Fréquence de base', '3,4 GHz'], ['Fréquence maximale', '5,0 GHz'], ['Mémoire acceptée', 'DDR5-4800 ECC'], ['Partie graphique', 'Aucune (la carte mère du serveur fournit un affichage simple)'], ['Puissance de base', '55 W']] },
  // ----- refroidisseurs
  'cool-1700': { k: 'cooler', n: 'Refroidisseur pour LGA1700', court: 'Refroidisseur', sock: ['LGA1700'], sp: [['Supports acceptés', 'LGA1700'], ['Chaleur évacuée', 'jusqu\'à 100 W'], ['Prise ventilateur', '4 broches, « CPU_FAN »'], ['Pâte thermique', 'déjà posée en usine']] },
  'cool-am5': { k: 'cooler', n: 'Refroidisseur pour AM5', court: 'Refroidisseur', sock: ['AM5'], sp: [['Supports acceptés', 'AM4, AM5'], ['Chaleur évacuée', 'jusqu\'à 105 W'], ['Prise ventilateur', '4 broches, « CPU_FAN »'], ['Pâte thermique', 'déjà posée en usine']] },
  'cool-1151': { k: 'cooler', n: 'Refroidisseur pour LGA1151', court: 'Refroidisseur', sock: ['LGA1151'], sp: [['Supports acceptés', 'LGA1151'], ['Chaleur évacuée', 'jusqu\'à 65 W'], ['Prise ventilateur', '4 broches, « CPU_FAN »']] },
  // ----- mémoire
  'ddr4-8': { k: 'ram', n: 'Barrette 8 Go DDR4-3200', court: '8 Go DDR4', ddr: 'DDR4', go: 8, mts: '3200 MT/s', sp: [['Capacité', '8 Go'], ['Génération', 'DDR4'], ['Vitesse', '3200 MT/s'], ['Format', 'DIMM (PC de bureau)'], ['Tension', '1,2 V']] },
  'ddr4-16': { k: 'ram', n: 'Barrette 16 Go DDR4-3200', court: '16 Go DDR4', ddr: 'DDR4', go: 16, mts: '3200 MT/s', sp: [['Capacité', '16 Go'], ['Génération', 'DDR4'], ['Vitesse', '3200 MT/s'], ['Format', 'DIMM (PC de bureau)'], ['Tension', '1,2 V']] },
  'ddr5-8': { k: 'ram', n: 'Barrette 8 Go DDR5-4800', court: '8 Go DDR5', ddr: 'DDR5', go: 8, mts: '4800 MT/s', sp: [['Capacité', '8 Go'], ['Génération', 'DDR5'], ['Vitesse', '4800 MT/s'], ['Format', 'DIMM (PC de bureau)'], ['Tension', '1,1 V']] },
  'ddr5-16': { k: 'ram', n: 'Barrette 16 Go DDR5-4800', court: '16 Go DDR5', ddr: 'DDR5', go: 16, mts: '4800 MT/s', sp: [['Capacité', '16 Go'], ['Génération', 'DDR5'], ['Vitesse', '4800 MT/s'], ['Format', 'DIMM (PC de bureau)'], ['Tension', '1,1 V']] },
  'ecc-16': { k: 'ram', n: 'Barrette 16 Go DDR5-4800 ECC', court: '16 Go ECC', ddr: 'DDR5E', go: 16, mts: '4800 MT/s', sp: [['Capacité', '16 Go'], ['Génération', 'DDR5'], ['Correction d\'erreurs', 'ECC'], ['Vitesse', '4800 MT/s'], ['Format', 'DIMM (serveur)'], ['Tension', '1,1 V']] },
  'lp-16': { k: 'ram', n: 'Mémoire soudée 16 Go LPDDR5x', court: '16 Go soudés', ddr: 'LP', go: 16, mts: '6400 MT/s', sp: [['Capacité', '16 Go'], ['Génération', 'LPDDR5x'], ['Format', 'puces soudées, non remplaçables']] },
  // ----- stockage
  'nvme-512': { k: 'nvme', n: 'SSD NVMe 512 Go', court: 'SSD 512 Go', go: 512, dt: 'SSD NVMe', sp: [['Capacité', '512 Go'], ['Technologie', 'SSD (puces, rien ne bouge)'], ['Connexion', 'M.2 NVMe, PCIe 4.0'], ['Lecture', 'jusqu\'à 5 000 Mo/s']] },
  'nvme-1000': { k: 'nvme', n: 'SSD NVMe 1 To', court: 'SSD 1 To', go: 1000, dt: 'SSD NVMe', sp: [['Capacité', '1 To'], ['Technologie', 'SSD (puces, rien ne bouge)'], ['Connexion', 'M.2 NVMe, PCIe 4.0'], ['Lecture', 'jusqu\'à 7 000 Mo/s']] },
  'ssd-500': { k: 'sata', n: 'SSD SATA 500 Go', court: 'SSD 500 Go', go: 500, dt: 'SSD SATA', sp: [['Capacité', '500 Go'], ['Technologie', 'SSD (puces, rien ne bouge)'], ['Connexion', 'SATA 6 Gbit/s, format 2,5 pouces'], ['Lecture', 'jusqu\'à 560 Mo/s']] },
  'hdd-1000': { k: 'sata', n: 'Disque dur 1 To', court: 'Disque dur 1 To', go: 1000, dt: 'Disque dur', sp: [['Capacité', '1 To'], ['Technologie', 'Disque dur (plateaux, 7 200 tours par minute)'], ['Connexion', 'SATA 6 Gbit/s, format 3,5 pouces'], ['Lecture', 'environ 200 Mo/s']] },
  // ----- graphique, alimentation, divers
  'gpu-8': { k: 'gpu', n: 'Carte graphique 8 Go', court: 'Carte graphique 8 Go', vram: 8, sp: [['Mémoire dédiée', '8 Go GDDR6'], ['Connexion', 'PCI Express x16'], ['Sorties', '3 DisplayPort, 1 HDMI'], ['Prise de courant', '1 prise 8 broches'], ['Consommation', '115 W'], ['Alimentation conseillée', '550 W']] },
  'psu-450': { k: 'psu', n: 'Alimentation 450 W', court: 'Alim. 450 W', w: 450, sp: [['Puissance', '450 W'], ['Entrée', '100–240 V alternatif'], ['Sorties', '+12 V, +5 V, +3,3 V continu'], ['Prises', '1 × 24 broches, 1 × 8 broches processeur, 4 × SATA'], ['Rendement', '80 PLUS Bronze']] },
  'psu-550': { k: 'psu', n: 'Alimentation 550 W', court: 'Alim. 550 W', w: 550, sp: [['Puissance', '550 W'], ['Entrée', '100–240 V alternatif'], ['Sorties', '+12 V, +5 V, +3,3 V continu'], ['Prises', '1 × 24 broches, 1 × 8 broches processeur, 1 × 8 broches graphique, 4 × SATA'], ['Rendement', '80 PLUS Gold']] },
  'cr2032': { k: 'bat', n: 'Pile bouton CR2032', court: 'Pile', sp: [['Type', 'lithium, 3 V'], ['Diamètre', '20 mm'], ['Durée de vie', 'souvent 5 ans ou plus']] },
  'fan-120': { k: 'fan', n: 'Ventilateur de boîtier 120 mm', court: 'Ventilateur', sp: [['Diamètre', '120 mm'], ['Prise', '4 broches, « SYS_FAN »']] },
  // ----- serveur
  'hotpsu-800': { k: 'hotpsu', n: 'Alimentation serveur 800 W', court: 'Alim. 800 W', w: 800, sp: [['Puissance', '800 W'], ['Remplacement', 'à chaud (serveur allumé)'], ['Voyant', 'vert : normal ; orange : en panne']] },
  'srv-960': { k: 'srvdisk', n: 'SSD de serveur 960 Go', court: '960 Go', go: 960, dt: 'SSD SATA', sp: [['Capacité', '960 Go'], ['Technologie', 'SSD, prévu pour tourner jour et nuit'], ['Connexion', 'SATA, tiroir 2,5 pouces'], ['Remplacement', 'à chaud (serveur allumé)']] },
  'srv-480': { k: 'srvdisk', n: 'SSD de serveur 480 Go', court: '480 Go', go: 480, dt: 'SSD SATA', sp: [['Capacité', '480 Go'], ['Technologie', 'SSD, prévu pour tourner jour et nuit'], ['Connexion', 'SATA, tiroir 2,5 pouces'], ['Remplacement', 'à chaud (serveur allumé)']] },
};
// ===== cartes mères
const B = X.BOARDS = {
  'b660-d4': { n: 'Carte mère B660, micro-ATX', sock: 'LGA1700', ddr: 'DDR4', ram: ['A1', 'A2', 'B1', 'B2'], max: 128, sp: [['Support du processeur', 'LGA1700'], ['Mémoire', '4 emplacements DDR4, 128 Go au plus'], ['Stockage', '2 × M.2 NVMe, 4 × SATA'], ['Carte d\'extension', '1 × PCI Express x16'], ['Sorties d\'écran', '1 HDMI, 1 DisplayPort (si le processeur a une partie graphique)'], ['Format', 'micro-ATX']] },
  'b760-d5': { n: 'Carte mère B760, micro-ATX', sock: 'LGA1700', ddr: 'DDR5', ram: ['A1', 'A2', 'B1', 'B2'], max: 192, sp: [['Support du processeur', 'LGA1700'], ['Mémoire', '4 emplacements DDR5, 192 Go au plus'], ['Stockage', '2 × M.2 NVMe, 4 × SATA'], ['Carte d\'extension', '1 × PCI Express x16'], ['Sorties d\'écran', '1 HDMI, 1 DisplayPort (si le processeur a une partie graphique)'], ['Format', 'micro-ATX']] },
  'h110-d4': { n: 'Carte mère H110, micro-ATX', sock: 'LGA1151', ddr: 'DDR4', ram: ['A2', 'B2'], max: 32, sp: [['Support du processeur', 'LGA1151'], ['Mémoire', '2 emplacements DDR4, 32 Go au plus'], ['Stockage', '4 × SATA'], ['Carte d\'extension', '1 × PCI Express x16'], ['Format', 'micro-ATX']] },
  'lap': { n: 'Carte mère de portable', sock: 'soudé', ddr: 'LP', ram: ['A1'], max: 16, sp: [['Processeur', 'soudé'], ['Mémoire', 'soudée'], ['Stockage', '1 × M.2 NVMe']] },
  'srv-d5': { n: 'Carte mère de serveur, 1 processeur', sock: 'LGA1700', ddr: 'DDR5E', ram: ['A1', 'A2', 'B1', 'B2'], max: 128, sp: [['Support du processeur', 'LGA1700'], ['Mémoire', '4 emplacements DDR5 ECC, 128 Go au plus'], ['Réseau', '2 × 1 Gbit/s, plus une prise réservée aux réglages à distance'], ['Affichage', 'simple, intégré à la carte']] },
};
// une phrase par ligne de fiche technique : l'apprenant clique sur le « ? » de la ligne
X.GLOSS = {
  'Support': 'La forme de l\'emplacement du processeur sur la carte mère. Même nom des deux côtés, sinon il n\'entre pas.',
  'Support du processeur': 'La forme de l\'emplacement prévu pour le processeur. Elle doit porter le même nom que sur la fiche du processeur.',
  'Supports acceptés': 'Les supports de carte mère sur lesquels ce refroidisseur se fixe.',
  'Cœurs / threads': 'Un cœur est une unité de calcul : 6 cœurs mènent 6 tâches à la fois. Un thread est une file de travail ; certains cœurs en suivent deux.',
  'Fréquence de base': 'Le rythme de travail garanti d\'un cœur. 1 GHz = un milliard de battements par seconde.',
  'Fréquence maximale': 'Le rythme atteint pendant un court effort, si la température le permet.',
  'Mémoire acceptée': 'Les générations de barrettes que ce processeur sait utiliser. La carte mère, elle, n\'en accepte qu\'une.',
  'Partie graphique': 'Ce qui fabrique l\'image. S\'il n\'y en a pas dans le processeur, il faut ajouter une carte graphique.',
  'Puissance de base': 'La chaleur à évacuer en usage normal, en watts. Le refroidisseur doit suivre.',
  'Capacité': 'La quantité de données que la pièce peut garder.',
  'Génération': 'DDR4 et DDR5 ne sont pas interchangeables : l\'encoche n\'est pas au même endroit.',
  'Correction d\'erreurs': 'ECC : la mémoire repère et corrige seule une petite erreur. On la trouve dans les serveurs.',
  'Vitesse': 'Le nombre de millions de transferts par seconde (MT/s).',
  'Format': 'La taille physique de la pièce : DIMM pour un PC de bureau, SO-DIMM (plus court) pour un portable. Pour une carte mère, micro-ATX désigne une taille moyenne.',
  'Technologie': 'Un disque dur a des plateaux qui tournent. Un SSD n\'a que des puces : plus rapide, silencieux, et il supporte mieux les chocs.',
  'Connexion': 'La prise utilisée. M.2 NVMe se visse sur la carte mère ; SATA passe par deux câbles.',
  'Lecture': 'Le débit maximal quand on lit un gros fichier, en mégaoctets par seconde.',
  'Puissance': 'Le total de watts que le bloc peut fournir. Il faut plus que la somme des pièces.',
  'Entrée': 'La tension de la prise murale : 230 V en France.',
  'Sorties': 'Ce que la pièce délivre : tensions pour une alimentation, prises d\'écran pour une carte graphique.',
  'Rendement': 'La part du courant vraiment utile. Le reste part en chaleur. « 80 PLUS » est un label d\'efficacité.',
  'Mémoire dédiée': 'De la mémoire réservée aux images, posée sur la carte graphique.',
  'Prise de courant': 'Une carte graphique puissante demande un câble de plus, venu de l\'alimentation.',
  'Alimentation conseillée': 'La puissance minimale d\'alimentation recommandée pour tout le PC.',
  'Remplacement': '« À chaud » veut dire sans éteindre la machine.',
  'Voyant': 'La petite lumière qui donne l\'état de la pièce.',
  'Mémoire': 'Le nombre d\'emplacements, la génération acceptée et le total possible.',
  'Stockage': 'Les emplacements de stockage disponibles sur la carte mère.',
  'Windows 11': 'Microsoft publie la liste des processeurs pris en charge. Celui-ci n\'y est pas.',
};

// ===================================================================== emplacements d'un châssis
// kinds : familles de pièces acceptées ; cab : câbles à brancher pour que la pièce fonctionne
const SL = X.SLOT = {
  cpu: { n: 'Support du processeur', kinds: ['cpu'] }, cooler: { n: 'Refroidisseur', kinds: ['cooler'], cab: ['fan'] },
  A1: { n: 'Emplacement mémoire A1', kinds: ['ram'] }, A2: { n: 'Emplacement mémoire A2', kinds: ['ram'] }, B1: { n: 'Emplacement mémoire B1', kinds: ['ram'] }, B2: { n: 'Emplacement mémoire B2', kinds: ['ram'] },
  M1: { n: 'Emplacement M.2 n° 1', kinds: ['nvme'] }, M2: { n: 'Emplacement M.2 n° 2', kinds: ['nvme'] },
  PCIE: { n: 'Emplacement PCI Express', kinds: ['gpu'], cab: ['pcie8'] },
  BAY1: { n: 'Baie de stockage 1', kinds: ['sata'], cab: ['sd1', 'sp1'] }, BAY2: { n: 'Baie de stockage 2', kinds: ['sata'], cab: ['sd2', 'sp2'] },
  PSU: { n: 'Emplacement de l\'alimentation', kinds: ['psu'], cab: ['atx', 'cpu8'] }, BAT: { n: 'Pile', kinds: ['bat'] }, FAN: { n: 'Ventilateur arrière', kinds: ['fan'] },
  PSU1: { n: 'Alimentation 1', kinds: ['hotpsu'] }, PSU2: { n: 'Alimentation 2', kinds: ['hotpsu'] },
  D1: { n: 'Tiroir disque 1', kinds: ['srvdisk'] }, D2: { n: 'Tiroir disque 2', kinds: ['srvdisk'] }, D3: { n: 'Tiroir disque 3', kinds: ['srvdisk'] }, D4: { n: 'Tiroir disque 4', kinds: ['srvdisk'] },
};
const HOT = ['PSU1', 'PSU2', 'D1', 'D2', 'D3', 'D4'];
X.CABLES = {
  atx: { n: 'Câble 24 broches', d: 'courant de la carte mère', from: 'PSU' }, cpu8: { n: 'Câble 8 broches', d: 'courant du processeur', from: 'PSU' },
  fan: { n: 'Câble du ventilateur', d: 'prise CPU_FAN', from: 'cooler' }, front: { n: 'Fils de la façade', d: 'bouton Marche et voyants', from: 'board' },
  sd1: { n: 'Câble SATA de données, baie 1', d: 'vers la carte mère', from: 'BAY1' }, sp1: { n: 'Câble SATA de courant, baie 1', d: 'vers l\'alimentation', from: 'BAY1' },
  sd2: { n: 'Câble SATA de données, baie 2', d: 'vers la carte mère', from: 'BAY2' }, sp2: { n: 'Câble SATA de courant, baie 2', d: 'vers l\'alimentation', from: 'BAY2' },
  pcie8: { n: 'Câble 8 broches de la carte graphique', d: 'vers l\'alimentation', from: 'PCIE' },
};
X.EXT = { mains: 'Cordon secteur', screen: 'Écran', kb: 'Clavier', mouse: 'Souris', net: 'Réseau' };
X.slotsOf = m => m.kind === 'serveur' ? ['cpu', 'cooler', ...B[m.board].ram, 'PSU1', 'PSU2', 'D1', 'D2', 'D3', 'D4', 'BAT', 'FAN']
  : ['cpu', 'cooler', ...B[m.board].ram, ...(m.board === 'h110-d4' ? [] : ['M1', 'M2']), 'PCIE', 'BAY1', 'BAY2', 'PSU', 'BAT', 'FAN'];

// ===================================================================== lecture de l'état
const Q = X.q = {
  m: (L, id) => { const m = L.machines[id]; if (!m) err('Machine inconnue : ' + id); return m; },
  part: (L, uid) => L.parts[uid],
  at: (L, id, slot) => Object.values(L.parts).find(p => p.m === id && p.s === slot) || null,
  inBox: (L, box) => Object.values(L.parts).filter(p => p.box === box),
  good: (L, id, slot) => { const p = Q.at(L, id, slot); return p && !p.dead && !p.loose ? p : null; },
  ref: p => p ? P[p.ref] : null,
  ram: (L, id) => B[Q.m(L, id).board].ram.map(s => [s, Q.at(L, id, s)]).filter(x => x[1]),
  ramGo: (L, id) => Q.ram(L, id).reduce((a, x) => a + P[x[1].ref].go, 0),
};
const STORE = m => m.kind === 'serveur' ? ['D1', 'D2', 'D3', 'D4'] : ['M1', 'M2', 'BAY1', 'BAY2'];
const cabled = (m, s) => (s === 'BAY1' ? m.cab.sd1 && m.cab.sp1 : s === 'BAY2' ? m.cab.sd2 && m.cab.sp2 : true);
// stockages vus par la machine (posés, câblés, en état)
Q.disks = (L, id) => { const m = Q.m(L, id); return STORE(m).map(s => [s, Q.good(L, id, s)]).filter(x => x[1] && cabled(m, x[0])).map(([s, p]) => ({ s, p, ref: P[p.ref], os: p.os || '', used: p.used || 0 })); };
Q.gfx = (L, id) => { const g = Q.good(L, id, 'PCIE'); const m = Q.m(L, id); return g && m.cab.pcie8 ? P[g.ref] : null; };

/* État vu de l'extérieur. ph :
   off (éteint) · dead (aucune réaction) · halt (les ventilateurs tournent, un voyant de diagnostic reste allumé : led)
   · fanerr · cmos (heure perdue) · nodev (aucun système trouvé) · uefi (réglages ouverts) · os (Windows affiché)
   sig : l'écran reçoit-il une image ? */
X.state = (L, id) => {
  const m = Q.m(L, id); if (!m.on) return { ph: 'off', sig: false };
  if (m.kind === 'mobile') return { ph: m.batt > 0 ? 'os' : 'dead', sig: true };
  if (m.kind === 'serveur') return { ph: 'os', sig: true };
  if (m.kind === 'portable') return m.batt > 0 || m.ext.mains ? { ph: 'os', sig: true, disk: Q.disks(L, id)[0] } : { ph: 'dead', sig: false };
  if (!m.ext.mains || !Q.good(L, id, 'PSU') || !m.cab.atx || !m.cab.front) return { ph: 'dead', sig: false };
  const cpu = Q.good(L, id, 'cpu');
  if (!cpu || !m.cab.cpu8) return { ph: 'halt', led: 'CPU', sig: false };
  const ram = Q.ram(L, id); if (!ram.length || ram.some(x => x[1].dead || x[1].loose)) return { ph: 'halt', led: 'DRAM', sig: false };
  const gpu = Q.gfx(L, id), ig = P[cpu.ref].ig;
  if (!gpu && !ig) return { ph: 'halt', led: 'VGA', sig: false };
  const sig = gpu ? m.ext.screen === 'gpu' : m.ext.screen === 'mb';
  if (!Q.good(L, id, 'cooler') || !m.cab.fan) return { ph: 'fanerr', sig };
  if (m.scr === 'uefi') return { ph: 'uefi', sig };
  if (!m.fw.date) return { ph: 'cmos', sig };
  const dv = Q.disks(L, id);
  for (const b of m.fw.boot) { const d = dv.find(x => x.s === b); if (d && d.os) return { ph: 'os', sig, disk: d }; }
  return { ph: 'nodev', led: 'BOOT', sig };
};
X.up = (L, id) => { const s = X.state(L, id); return s.ph === 'os' && s.sig; };
// ce que Windows affiche, calculé depuis les pièces
X.info = (L, id) => {
  const m = Q.m(L, id), cpu = Q.at(L, id, 'cpu'), c = cpu ? P[cpu.ref] : null, go = Q.ramGo(L, id), st = X.state(L, id), g = Q.gfx(L, id);
  const boot = st.disk; const load = m.load || 5; const hdd = boot && boot.ref.dt === 'Disque dur';
  const memPct = go ? Math.min(96, Math.round(load / go * 100)) : 0;
  return { name: m.id, cpu: c, cpuTxt: c ? c.n + (/^AMD/.test(c.n) ? '' : '  ' + c.ghz) : '', ram: go, usable: go ? (g ? go - .1 : go - .3) : 0, slots: Q.ram(L, id).length, slotsMax: B[m.board].ram.length, mts: m.board === 'h110-d4' ? '2133 MT/s' : (Q.ram(L, id)[0] ? P[Q.ram(L, id)[0][1].ref].mts : ''),
    disks: Q.disks(L, id), boot, os: boot ? boot.os : '', gpu: g ? g.n : c && c.ig, vram: g ? g.vram : 0, load, memPct, used: Math.min(load, go * .96), swap: load > go * .9, dskPct: hdd ? 100 : memPct > 90 ? 38 : 3, cpuPct: hdd ? 21 : 9 };
};
X.freeGo = d => winGo(d.ref.go) - d.used;

// ===================================================================== bon de montage : contrôles d'une tour, calculés sur les pièces posées
// puissance prévue : un ordre de grandeur, pièce par pièce, pour apprendre à dimensionner une alimentation
X.WATT = { cpu: 150, ram: 5, nvme: 8, sata: 8, gpu: 115, board: 40, fan: 4 };
X.budget = (L, id) => { const m = Q.m(L, id), rows = [['Carte mère', X.WATT.board]]; X.slotsOf(m).forEach(s => { const q = Q.at(L, id, s), k = q && P[q.ref].k; if (k && X.WATT[k]) rows.push([P[q.ref].n, X.WATT[k]]); }); const a = Q.at(L, id, 'PSU'); return { rows, sum: rows.reduce((x, r) => x + r[1], 0), max: a ? P[a.ref].w : 0 }; };
X.audit = (L, id) => { const m = Q.m(L, id), at = s => Q.at(L, id, s), c = at('cpu'), ram = Q.ram(L, id), g = at('PCIE'), b = X.budget(L, id), ds = ['M1', 'M2', 'BAY1', 'BAY2'].filter(at);
  return [['Processeur', !!c, c ? P[c.ref].n : 'support vide'], ['Refroidissement', !!at('cooler') && m.cab.fan, !at('cooler') ? 'refroidisseur absent' : m.cab.fan ? 'posé, ventilateur branché' : 'posé, câble du ventilateur débranché'],
    ['Mémoire vive', ram.length > 0, ram.length ? `${Q.ramGo(L, id)} Go en ${ram.length} barrette${ram.length > 1 ? 's' : ''}` : 'aucune barrette'], ['Double canal', ram.length === 2 && !!at('A2') && !!at('B2'), ram.length === 2 && at('A2') && at('B2') ? 'A2 et B2 occupés' : 'demande deux barrettes, en A2 et B2'],
    ['Image', !!(g && m.cab.pcie8) || !!(c && P[c.ref].ig), g ? (m.cab.pcie8 ? 'carte graphique' : 'carte graphique sans son câble de courant') : c ? (P[c.ref].ig ? P[c.ref].ig : 'ce processeur n\'a pas de partie graphique') : 'en attente du processeur'], ['Stockage', ds.length > 0 && ds.every(s => cabled(m, s)), ds.length ? ds.map(s => P[at(s).ref].n).join(', ') : 'aucun'],
    ['Alimentation', !!at('PSU') && m.cab.atx && m.cab.cpu8, !at('PSU') ? 'absente' : !m.cab.atx ? 'câble 24 broches débranché' : !m.cab.cpu8 ? 'câble 8 broches du processeur débranché' : 'les deux câbles sont branchés'], ['Marge de puissance', b.max > 0 && b.sum <= b.max * .8, b.max ? `${b.sum} W prévus sur ${b.max} W` : 'pas encore d\'alimentation']]; };

// ===================================================================== inventaire : fiches et vérité
X.CPUS = ['Intel Core i3-12100', 'Intel Core i5-12400', 'Intel Core i5-14500', 'Intel Core i5-14400F', 'Intel Core i5-6500', 'AMD Ryzen 5 9600X', 'Intel Core Ultra 5 125U', 'Intel Xeon E-2434'];
X.DTYPES = ['SSD NVMe', 'SSD SATA', 'Disque dur'];
X.OSES = ['Windows 11 Professionnel', 'Windows 10 Professionnel', 'Windows Server 2025', 'Android 16', 'iPadOS 26'];
X.LOCS = ['Siège, accueil', 'Siège, service commercial', 'Siège, comptabilité', 'Siège, ressources humaines', 'Siège, atelier', 'Boutique, caisse', 'Boutique, local technique', 'Stade, billetterie'];
X.USERS = ['Poste partagé', 'Nadia Benali', 'Inès Morel', 'Claire Dubois', 'Thomas Martin', 'Antoine Renaud', 'Sofiane Haddad', 'Service informatique'];
X.FKINDS = { fixe: 'PC fixe', portable: 'PC portable', serveur: 'Serveur', mobile: 'Terminal mobile', periph: 'Périphérique' };
X.FIELDS = {
  fixe: [['model', 'Modèle'], ['serial', 'Numéro de série'], ['cpu', 'Processeur'], ['ram', 'Mémoire vive (Go)'], ['disk', 'Stockage (Go)'], ['dtype', 'Type de stockage'], ['os', 'Système d\'exploitation'], ['user', 'Utilisateur'], ['loc', 'Emplacement']],
  mobile: [['model', 'Modèle'], ['serial', 'Numéro de série'], ['imei', 'IMEI'], ['disk', 'Stockage (Go)'], ['os', 'Système d\'exploitation'], ['user', 'Utilisateur'], ['loc', 'Emplacement']],
  periph: [['model', 'Modèle'], ['serial', 'Numéro de série'], ['conn', 'Connecteur principal'], ['user', 'Utilisateur'], ['loc', 'Emplacement']],
};
X.FIELDS.serveur = X.FIELDS.portable = X.FIELDS.fixe;
X.CONNS = ['USB-A', 'USB-C', 'HDMI', 'DisplayPort', 'RJ45', 'Jack 3,5 mm'];
X.truth = (L, id) => {
  const m = Q.m(L, id); const t = { model: m.model, serial: m.serial, user: m.user, loc: m.loc };
  if (['fixe', 'serveur', 'portable'].includes(m.kind)) {
    const c = Q.at(L, id, 'cpu'); const ds = STORE(m).map(s => Q.at(L, id, s)).filter(Boolean);
    t.cpu = c ? P[c.ref].n : ''; t.ram = Q.ramGo(L, id); t.disk = ds.reduce((a, p) => a + P[p.ref].go, 0); t.dtype = ds[0] ? P[ds[0].ref].dt : ''; const o = ds.find(p => p.os); t.os = m.kind === 'serveur' ? 'Windows Server 2025' : o ? o.os : '';
  } else if (m.kind === 'mobile') { t.imei = m.imei || 'aucun'; t.disk = m.store; t.os = m.os; } else t.conn = m.conn;
  return t;
};
const same = (k, a, b) => k === 'ram' || k === 'disk' ? parse(a) === +b : k === 'imei' ? (b === 'aucun' ? /^(aucun|sans|neant|pas d'imei)/.test(norm(a)) : String(a || '').replace(/\D/g, '') === b) : k === 'serial' ? norm(a).replace(/\s/g, '') === norm(b) : norm(a) === norm(b);
// relecture par Léa : liste des champs à revoir, avec une piste (jamais la réponse)
X.review = (L, id) => {
  const f = L.fiches[id]; if (!f) return null; const t = X.truth(L, id), kind = Q.m(L, id).kind, out = [];
  for (const [k, label] of X.FIELDS[kind]) {
    if (same(k, f[k], t[k])) continue; let w = 'La valeur ne correspond pas à la machine.';
    if (String(f[k] == null ? '' : f[k]).trim() === '') w = 'Champ vide.';
    else if (k === 'serial') w = 'Relis l\'étiquette caractère par caractère : un 0 est un zéro, jamais la lettre O.';
    else if (k === 'disk' && kind !== 'mobile' && parse(f[k]) != null && Math.abs(parse(f[k]) - winGo(t.disk)) <= 2) w = 'C\'est le chiffre affiché par Windows. La fiche demande la capacité commerciale, celle de l\'étiquette de la pièce.';
    else if (k === 'ram' && parse(f[k]) != null && parse(f[k]) > 1000) w = 'La mémoire vive se compte ici en Go, pas en Mo.';
    else if (k === 'imei') w = t.imei === 'aucun' ? 'Cet appareil n\'a pas d\'accès au réseau mobile : il n\'a pas d\'IMEI. Écris « aucun ».' : String(f[k]).replace(/\D/g, '').length !== 15 ? 'Un IMEI compte exactement 15 chiffres.' : imeiOk(f[k]) ? 'Cet IMEI est valide, mais ce n\'est pas celui de cet appareil.' : 'Le dernier chiffre de contrôle ne correspond pas : il y a une faute de frappe.';
    out.push([k, label, w]);
  }
  return out;
};
X.ficheOk = (L, id, keys) => { const r = X.review(L, id); return !!r && (keys ? !r.some(x => keys.includes(x[0])) : !r.length); };

// ===================================================================== demandes d'utilisateurs (compétence B1.2.c)
X.CAUSES = [['ram', 'Mémoire vive insuffisante pour l\'application'], ['disk', 'Stockage plein : l\'application ne peut plus écrire'], ['hang', 'Application figée, le reste du PC fonctionne'], ['cpu', 'Processeur non pris en charge par le système demandé'], ['gpu', 'Partie graphique insuffisante'], ['net', 'Câble réseau débranché'], ['none', 'Aucune anomalie : le poste convient']];
X.ACTIONS = [['addram', 'Ajouter de la mémoire vive'], ['clean', 'Supprimer les fichiers temporaires'], ['kill', 'Fermer seulement l\'application figée'], ['replace', 'Proposer le remplacement du poste'], ['reboot', 'Éteindre le PC au bouton'], ['gpu', 'Ajouter une carte graphique'], ['disk', 'Ajouter un second disque'], ['none', 'Ne rien changer']];
X.REQ = {
  r1: { who: 'Thomas Martin', job: 'commercial', mid: 'PC-COM03', app: 'Montage Pro', t: 'Montage Pro refuse de s\'ouvrir', text: 'Bonjour, j\'ai besoin de <b>Montage Pro</b> pour la vidéo du trail de samedi. À l\'ouverture : « Configuration insuffisante ». Mon collègue a le même logiciel et chez lui ça marche !', need: [['Système', 'Windows 11, 64 bits', f => /11/.test(f.os)], ['Mémoire vive', '16 Go', f => f.ram >= 16], ['Espace libre', '20 Go', f => f.free >= 20], ['Carte graphique', '4 Go de mémoire dédiée', f => f.vram >= 4]], cause: 'ram', act: 'addram' },
  r2: { who: 'Claire Dubois', job: 'directrice administrative et financière', mid: 'PC-DAF01', app: 'Tableur', t: 'Mon tableur ne répond plus', text: 'Mon <b>tableur</b> est tout blanc, il ne réagit plus. Surtout <b>n\'éteignez pas le PC</b> : j\'ai un courrier non enregistré ouvert à côté. Le tableau, lui, était enregistré.', need: [['Système', 'Windows 10 ou 11', f => /1[01]/.test(f.os)], ['Mémoire vive', '4 Go', f => f.ram >= 4], ['Espace libre', '4 Go', f => f.free >= 4]], cause: 'hang', act: 'kill' },
  r3: { who: 'Antoine Renaud', job: 'responsable de la billetterie', mid: 'PC-BILL01', app: 'Billetterie 2027', t: 'Installer Billetterie 2027', text: 'L\'éditeur nous impose <b>Billetterie 2027</b> avant la reprise. L\'installation s\'arrête : « Windows 11 requis ». Vous pouvez juste mettre Windows 11 sur ce poste ?', need: [['Système', 'Windows 11, 64 bits', f => /11/.test(f.os)], ['Mémoire vive', '8 Go', f => f.ram >= 8], ['Espace libre', '10 Go', f => f.free >= 10]], cause: 'cpu', act: 'replace' },
  r4: { who: 'Nadia Benali', job: 'accueil', mid: 'PC-ACC01', app: 'Registre des visiteurs', t: 'Impossible d\'enregistrer un visiteur', text: 'Depuis ce matin, le <b>registre des visiteurs</b> affiche « Espace insuffisant sur le disque ». J\'écris les noms sur un cahier en attendant…', need: [['Système', 'Windows 10 ou 11', f => /1[01]/.test(f.os)], ['Mémoire vive', '4 Go', f => f.ram >= 4], ['Espace libre', '5 Go', f => f.free >= 5]], cause: 'disk', act: 'clean' },
  r5: { who: 'Sofiane Haddad', job: 'responsable de la boutique', mid: 'PC-BOUT02', app: 'Caisse 12', t: 'La nouvelle caisse rame', text: 'Quand le poste démarre, <b>Caisse 12</b> met une minute à s\'ouvrir. L\'ouverture au public est à 10 h. Le prestataire Ondalis nous a envoyé la fiche de l\'application, elle est jointe.', need: [['Système', 'Windows 11, 64 bits', f => /11/.test(f.os)], ['Mémoire vive', '16 Go', f => f.ram >= 16], ['Espace libre', '15 Go', f => f.free >= 15]], cause: 'ram', act: 'addram' },
};
// mots de métier à éviter dans une réponse à un utilisateur : simple conseil de relecture, jamais bloquant
X.JARGON = ['ram', 'ddr4', 'ddr5', 'ssd', 'nvme', 'cpu', 'uefi', 'bios', 'dimm', 'gpu', 'processus', 'thread', 'dram', 'cmos'];
X.jargon = t => { const w = norm(t).split(/[^a-z0-9]+/); return X.JARGON.filter(j => w.includes(j)); };
// comparaison ligne à ligne, telle qu'elle était à l'arrivée de la demande
X.chkOk = (L, id) => { const r = L.reqs[id]; return !!r && r.truth.every((t, i) => r.chk[i] === (t ? 'oui' : 'non')); };
X.reqOk = (L, id) => { const r = L.reqs[id], d = X.REQ[id]; return !!r && r.cause === d.cause && r.act === d.act; };
X.replyOk = (L, id) => { const r = L.reqs[id]; return !!r && String(r.reply || '').trim().length >= 40 && r.st === 'Résolu'; };

// ===================================================================== relevés (questions chiffrées)
X.CARNET = {
  dip2: { t: 'Imprimante du quai 2', q: 'Ses huit interrupteurs indiquent <code>10110010</code>. Quel est son numéro, en décimal ?', a: 178, h: 'Additionne les valeurs des positions à 1 : 128, 64, 32, 16, 8, 4, 2, 1.' },
  hex: { t: 'Carton d\'archives', q: 'L\'étiquette porte <code>0x1F4</code>. Quel est ce nombre, en décimal ?', a: 500, h: 'Trois positions en hexadécimal : 256, 16, 1. Et F vaut 15.' },
  color: { t: 'Badge orange d\'Aurora', q: 'L\'imprimeur demande la couleur <code>#FF8000</code>. Quelle est la quantité de vert (les deux chiffres du milieu), en décimal ?', a: 128, h: 'Les deux chiffres du milieu : 80 en hexadécimal, soit 8 fois 16.' },
  tio: { t: 'Disque de 1 To', q: 'Un disque neuf est vendu pour 1 To. Quel nombre de « Go » Windows affiche-t-il, sans les décimales ?', a: 931, tol: 1, u: 'Go', h: 'Divise 1 000 000 000 000 octets par 1 073 741 824 (1 Gio).' },
  photos: { t: 'Clé USB du photographe', q: 'Combien de photos de 4 Mo tiennent sur une clé de 64 Go ? (1 Go = 1 000 Mo)', a: 16000, u: 'photos', h: '64 Go = 64 000 Mo. Reste à diviser.' },
  debit: { t: 'Mise à jour de la caisse', q: 'Le fichier pèse 1,5 Go. La connexion débite 100 Mbit/s. Combien de secondes au minimum ?', a: 120, u: 's', h: '100 Mbit/s = 12,5 Mo/s, car 1 octet = 8 bits. Et 1,5 Go = 1 500 Mo.' },
  copie: { t: 'Copie du serveur', q: 'Il faut copier 900 Go par une liaison à 1 Gbit/s. Combien de minutes au minimum ?', a: 120, u: 'min', h: '1 Gbit/s = 125 Mo/s. 900 Go = 900 000 Mo. Divise, puis passe des secondes aux minutes.' },
};
X.carnetOk = (L, k) => { const v = parse(L.carnet[k]), c = X.CARNET[k]; return v != null && Math.abs(v - c.a) <= (c.tol || 0); };

// ===================================================================== actions
const A = {};
const work = (L, id) => { const m = Q.m(L, id); if (m.on) err('Le PC est allumé.', 'Éteins-le d\'abord avec le bouton Marche. On ne touche jamais une pièce interne sous tension.'); if (m.ext.mains) err('Le cordon secteur est encore branché.', 'Même éteinte, la carte mère reste alimentée. Débranche le cordon à l\'arrière.'); if (!m.open) err('Le capot est fermé.', 'Ouvre le capot pour atteindre les pièces.'); if (!L.strap) err('Tu n\'es pas relié au métal du châssis.', 'Mets le bracelet antistatique : une décharge que tu ne sens même pas peut abîmer une puce.'); return m; };
const reach = (L, id, slot) => { const m = Q.m(L, id); if (m.kind === 'serveur') { if (HOT.includes(slot)) return m; err('Cette pièce est au cœur du serveur.', 'Le serveur est en service : on ne l\'ouvre pas aujourd\'hui. Seuls les tiroirs et les alimentations se changent à chaud.'); } return work(L, id); };
const put = (p, o) => { p.m = o.m || ''; p.s = o.s || ''; p.box = o.box || ''; };
A.strap = L => { L.strap = !L.strap; };
A.mains = (L, { m: id }) => { const m = Q.m(L, id);
  if (m.kind === 'serveur') err('Le serveur est en service.', 'Trente-sept personnes travaillent dessus. On ne débranche rien : l\'alimentation se change à chaud.');
  if (m.kind === 'mobile' || m.kind === 'portable') { m.ext.mains = !m.ext.mains; if (m.ext.mains && m.batt < 20) m.batt = 23; return; }
  if (m.ext.mains && m.on) err('Le PC est allumé.', 'Éteins-le avant de débrancher : couper le courant d\'un coup peut abîmer des fichiers.');
  m.ext.mains = !m.ext.mains; if (!m.ext.mains) { const b = Q.at(L, id, 'BAT'); if (!b || b.dead) { m.fw.date = false; } } };
A.cover = (L, { m: id }) => { const m = Q.m(L, id); if (m.kind !== 'fixe') err('Cet appareil ne s\'ouvre pas à l\'atelier.', 'Il est sous garantie ou en service : on relève ses informations de l\'extérieur.'); if (!m.open && m.on) err('Le PC est allumé.', 'Éteins-le avant d\'ouvrir le capot.'); if (!m.open && m.ext.mains) err('Le cordon secteur est encore branché.', 'Débranche-le avant d\'ouvrir : c\'est la première règle de sécurité.'); m.open = !m.open; };
A.power = (L, { m: id }) => { const m = Q.m(L, id);
  if (m.kind === 'serveur') err('Ce serveur est en service.', 'Trente-sept personnes l\'utilisent en ce moment. On ne l\'éteint pas pour changer une pièce prévue pour l\'échange à chaud.');
  if (m.kind === 'periph') err('Rien à allumer ici.', 'Cet appareil se relève par son étiquette.');
  if (m.kind === 'mobile' || m.kind === 'portable') { if (!m.on && m.batt <= 0) err('L\'écran affiche une pile vide.', 'La batterie est à plat : branche le chargeur.'); m.on = !m.on; m.scr = ''; L.ui.win[id] = 'bureau'; return; }
  if (m.on) { if (m.keepOn) err('Claire Dubois t\'arrête : « Mon courrier n\'est pas enregistré ! »', 'Éteindre ferait perdre son travail. Ferme seulement l\'application figée, avec le Gestionnaire des tâches.'); m.on = false; m.scr = ''; return; }
  m.on = true; m.scr = ''; L.ui.win[id] = 'bureau'; L.boots[id] = (L.boots[id] || 0) + 1; };
A.remove = (L, { m: id, s, to }) => { const m = reach(L, id, s), p = Q.at(L, id, s); if (!p) err('Cet emplacement est vide.');
  if (s === 'cpu' && Q.at(L, id, 'cooler')) err('Le refroidisseur couvre le processeur.', 'Retire d\'abord le refroidisseur.');
  if (m.kind === 'serveur') { const twin = s === 'PSU1' ? 'PSU2' : s === 'PSU2' ? 'PSU1' : null; if (twin && !p.dead) err('Cette alimentation est en bon état.', 'Regarde les voyants : vert, elle fonctionne. Si tu la retires, le serveur s\'éteint.'); if (!twin && !p.dead) err('Ce disque est en bon état.', 'Son voyant est vert. Retirer un disque sain alors qu\'un autre est en panne, c\'est risquer de perdre les données.'); }
  for (const c of SL[s].cab || []) m.cab[c] = false; p.loose = false; p.from = `Vient de ${id}, ${SL[s].n[0].toLowerCase() + SL[s].n.slice(1)}`; put(p, { box: ['stock', 'rebut', 'armoire'].includes(to) ? to : 'stock' }); return p.id; };
A.move = (L, { uid, to }) => { const p = L.parts[uid]; if (!p || !p.box) err('Pièce introuvable.'); if (!['stock', 'rebut', 'armoire'].includes(to)) err('Rangement inconnu.'); p.box = to; };
A.place = (L, { m: id, s, uid }) => { const m = reach(L, id, s), p = L.parts[uid]; if (!p || p.box === '' || p.m) err('Cette pièce n\'est pas disponible.'); if (Q.at(L, id, s)) err('Cet emplacement est déjà occupé.', 'Retire d\'abord la pièce en place.');
  const d = P[p.ref], b = B[m.board]; if (!SL[s].kinds.includes(d.k)) err('Cette pièce ne va pas ici.', SL[s].n + ' : prévu pour « ' + KINDS[SL[s].kinds[0]].n.toLowerCase() + ' ».');
  if (d.k === 'cpu' && d.sock !== b.sock) err('Le processeur n\'entre pas dans le support.', `Il est prévu pour un support ${d.sock}, la carte mère porte un support ${b.sock}. Ne force jamais : les contacts se tordent.`);
  if (d.k === 'cooler') { if (!Q.at(L, id, 'cpu')) err('Il n\'y a pas de processeur en dessous.', 'Pose d\'abord le processeur, puis le refroidisseur par-dessus.'); if (!d.sock.includes(b.sock)) err('Les fixations ne tombent pas en face des trous.', `Ce refroidisseur est prévu pour ${d.sock.join(' ou ')}, la carte mère est en ${b.sock}.`); }
  if (d.k === 'ram' && d.ddr !== b.ddr) err('La barrette n\'entre pas : l\'encoche ne tombe pas en face.', d.ddr === 'DDR5E' ? 'Cette barrette est prévue pour un serveur.' : `La barrette est en ${d.ddr}, la carte mère accepte la ${b.ddr}. Les deux générations ne se mélangent pas.`);
  if (d.k === 'srvdisk' && d.go < 960) err('Le serveur refuse ce disque : capacité insuffisante.', 'Le disque de remplacement doit être au moins aussi grand que celui qu\'il remplace (960 Go).');
  p.from = ''; put(p, { m: id, s }); };
A.reseat = (L, { m: id, s }) => { reach(L, id, s); const p = Q.at(L, id, s); if (!p) err('Cet emplacement est vide.'); const was = p.loose; p.loose = false; return was; };
A.cable = (L, { m: id, c }) => { const m = work(L, id); if (!X.CABLES[c]) err('Câble inconnu.'); const need = { fan: 'cooler', sd1: 'BAY1', sp1: 'BAY1', sd2: 'BAY2', sp2: 'BAY2', pcie8: 'PCIE', atx: 'PSU', cpu8: 'PSU' }[c]; if (need && !m.cab[c] && !Q.at(L, id, need)) err('Il n\'y a rien à relier.', 'Pose d\'abord la pièce : ' + KINDS[SL[need].kinds[0]].n.toLowerCase() + '.'); m.cab[c] = !m.cab[c]; };
A.ext = (L, { m: id, k, v }) => { const m = Q.m(L, id); if (!(k in X.EXT) || k === 'mains') err('Prise inconnue.'); if (k === 'screen' && v === 'gpu' && !Q.at(L, id, 'PCIE')) err('Il n\'y a pas de carte graphique dans ce PC.'); m.ext[k] = k === 'screen' ? (m.ext.screen === v ? null : v) : !m.ext[k]; };
// testeur d'alimentation : un petit boîtier où l'on branche les prises du bloc
A.test = (L, { m: id, s }) => { reach(L, id, s); const p = Q.at(L, id, s); if (!p) err('Cet emplacement est vide.'); if (P[p.ref].k !== 'psu') err('Le testeur ne sert que pour les alimentations.', 'Pour les autres pièces, échange-les une par une avec une pièce dont tu es sûr.'); L.tests[p.id] = 1; return p.dead ? 'Testeur : +12 V = 0,0 V · +5 V = 0,0 V. Le bloc ne fournit rien, alors que le cordon et la prise ont été vérifiés.' : 'Testeur : +12 V = 12,1 V · +5 V = 5,0 V · +3,3 V = 3,3 V. Tout est normal.'; };
A.uefi = (L, { m: id }) => { const m = Q.m(L, id), st = X.state(L, id); if (!['cmos', 'nodev', 'os', 'fanerr', 'uefi'].includes(st.ph)) err('L\'écran reste noir.', 'La machine s\'arrête avant de pouvoir afficher ses réglages.'); if (!m.ext.kb) err('Aucune touche ne répond.', 'Il n\'y a pas de clavier branché : regarde à l\'arrière du PC.'); if (st.ph === 'fanerr') err('Le message « CPU Fan Error » reste affiché.', 'Règle d\'abord le refroidissement du processeur.'); if (m.keepOn) err('Claire Dubois t\'arrête : « Mon courrier n\'est pas enregistré ! »', 'Entrer dans les réglages demande de redémarrer.'); m.scr = 'uefi'; L.seen['uefi:' + id] = 1; };
A['uefi.date'] = (L, { m: id }) => { const m = Q.m(L, id); if (m.scr !== 'uefi') err('Les réglages ne sont pas ouverts.'); m.fw.date = true; };
A['uefi.boot'] = (L, { m: id, i }) => { const m = Q.m(L, id); if (m.scr !== 'uefi') err('Les réglages ne sont pas ouverts.'); if (i <= 0 || i >= m.fw.boot.length) err('Déjà en première position.'); const b = m.fw.boot;[b[i - 1], b[i]] = [b[i], b[i - 1]]; };
A['uefi.exit'] = (L, { m: id }) => { const m = Q.m(L, id); m.scr = ''; L.ui.win[id] = 'bureau'; };
A.kill = (L, { m: id, app }) => { const m = Q.m(L, id); if (!X.up(L, id)) err('Windows n\'est pas affiché.'); const a = (m.apps || []).find(x => x.n === app); if (!a) err('Application introuvable.'); if (a.sys) err('Accès refusé.', 'C\'est un élément de Windows : on n\'y touche pas.'); if (a.dirty) err('Cette application n\'est pas figée, et son document n\'est pas enregistré.', 'Ferme seulement celle qui affiche « Ne répond pas ».'); m.apps = m.apps.filter(x => x !== a); };
A.clean = (L, { m: id }) => { const m = Q.m(L, id), st = X.state(L, id); if (st.ph !== 'os') err('Windows n\'est pas affiché.'); if (!m.temp) err('Aucun fichier temporaire à supprimer.'); st.disk.p.used -= m.temp; m.temp = 0; };
A.label = (L, { m: id, s, v }) => { L.labels[id + ':' + s] = v; };
A['fiche.save'] = (L, { m: id, f }) => { const kind = Q.m(L, id).kind, o = {}; for (const [k] of X.FIELDS[kind]) o[k] = String(f[k] == null ? '' : f[k]).trim(); L.fiches[id] = o; };
A.dip = (L, { i }) => { L.dip[i] = L.dip[i] ? 0 : 1; };
A.carnet = (L, { k, v }) => { if (!X.CARNET[k]) err('Relevé inconnu.'); if (parse(v) == null) err('Écris un nombre.', 'Des chiffres seulement, sans unité.'); L.carnet[k] = String(v).trim(); };
A.calc = (L, { v }) => { L.calc = Object.assign({}, L.calc, v); };
A['req.set'] = (L, { id, f }) => { const r = L.reqs[id]; if (!r) err('Demande inconnue.'); for (const k of ['cause', 'act', 'reply']) if (f[k] != null) r[k] = f[k]; if (r.st === 'Nouveau') r.st = 'En cours'; };
A['req.chk'] = (L, { id, i, v }) => { const r = L.reqs[id]; r.chk[i] = r.chk[i] === v ? '' : v; if (r.st === 'Nouveau') r.st = 'En cours'; };
A['req.close'] = (L, { id }) => { const r = L.reqs[id]; if (!r.cause || !r.act) err('Il manque le diagnostic ou l\'action.', 'Une demande se ferme avec une cause, une action et une réponse.'); if (String(r.reply || '').trim().length < 40) err('La réponse à l\'utilisateur est trop courte.', 'Une ou deux phrases simples : ce qui se passait, ce que tu as fait.'); r.st = 'Résolu'; };
A['req.open'] = (L, { id }) => { L.reqs[id].st = 'En cours'; };
A.report = (L, { m: id, cause }) => { L.reports[id] = cause; };
A.trace = (L, { f }) => { L.trace = { did: String(f.did || '').trim(), why: String(f.why || '').trim(), check: String(f.check || '').trim() }; };
A.dial = (L, { m: id, k }) => { const m = Q.m(L, id); if (!m.on) err('Le téléphone est éteint.'); const d = L.ui.dial[id] || ''; L.ui.dial[id] = k === 'del' ? d.slice(0, -1) : (d + k).slice(0, 16); if (L.ui.dial[id] === '*#06#') L.seen['imei:' + id] = 1; };
// journal d'intervention : une phrase par geste qui compte, pour aider à rédiger la trace
const pn = (L, x) => { const q = Q.at(L, x.m, x.s); return q ? P[q.ref].n : ''; };
const JOURNAL = {
  power: (L, x) => `${x.m} : ${L.machines[x.m].on ? 'allumé' : 'éteint'}`, mains: (L, x) => `${x.m} : ${L.machines[x.m].ext.mains ? 'courant branché' : 'courant débranché'}`, cover: (L, x) => `${x.m} : capot ${L.machines[x.m].open ? 'ouvert' : 'refermé'}`,
  strap: L => `Bracelet antistatique ${L.strap ? 'mis' : 'retiré'}`, place: (L, x) => `${x.m} : ${pn(L, x)} posé en ${x.s}`, remove: (L, x, r) => `${x.m} : ${P[L.parts[r].ref].n} retiré de ${x.s}`, reseat: (L, x, r) => r ? `${x.m} : ${pn(L, x)} enfoncé à fond en ${x.s}` : '',
  cable: (L, x) => `${x.m} : ${X.CABLES[x.c].n.toLowerCase()} ${L.machines[x.m].cab[x.c] ? 'branché' : 'débranché'}`, ext: (L, x) => `${x.m} : prise « ${X.EXT[x.k].toLowerCase()} » modifiée`, test: (L, x) => `${x.m} : alimentation passée au testeur`, 'uefi.date': (L, x) => `${x.m} : date réglée dans l'UEFI`, 'uefi.boot': (L, x) => `${x.m} : ordre de démarrage modifié`,
  kill: (L, x) => `${x.m} : application « ${x.app} » fermée`, clean: (L, x) => `${x.m} : fichiers temporaires supprimés`, 'fiche.save': (L, x) => `Fiche ${x.m} enregistrée`, report: (L, x) => `${x.m} : cause de la panne notée`, 'req.close': (L, x) => `Demande de ${X.REQ[x.id].who} résolue`,
};
X.act = (L, op, a) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); const x = a || {}, r = f(L, x); L.ops++; const j = JOURNAL[op] && JOURNAL[op](L, x, r); if (j) { L.log.push(j); if (L.log.length > 40) L.log.shift(); } return r; };

// ===================================================================== le système informatique de la boutique
// need : éléments dont dépend le nœud ; un nœud s'arrête dès qu'un de ceux-ci s'arrête
X.PLAN = {
  elec: { n: 'Électricité', k: 'Moyen', x: 90, y: 250, need: [], d: 'La prise de courant de la boutique. On l\'oublie toujours, jusqu\'à la coupure.' },
  srv: { n: 'SRV-BOUT01', k: 'Matériel', x: 270, y: 330, need: ['elec'], d: 'Le serveur de la boutique : il garde les données et répond aux caisses.' },
  res: { n: 'Réseau de la boutique', k: 'Réseau', x: 270, y: 190, need: ['elec'], d: 'Les câbles et les boîtiers qui font circuler les données entre les machines.' },
  poste: { n: 'PC de caisse', k: 'Matériel', x: 270, y: 60, need: ['elec'], d: 'Le poste de travail sur lequel l\'équipe enregistre les ventes.' },
  data: { n: 'Base des ventes', k: 'Données', x: 450, y: 330, need: ['srv'], d: 'Chaque vente depuis l\'ouverture. C\'est ce qui a le plus de valeur : un PC se rachète, pas l\'historique.' },
  app: { n: 'Caisse 12', k: 'Logiciel', x: 450, y: 150, need: ['poste', 'res', 'srv', 'data'], d: 'L\'application de caisse. Elle s\'affiche sur le poste, mais lit et écrit sur le serveur.' },
  pers: { n: 'Équipe de la boutique', k: 'Personnes', x: 610, y: 240, need: ['app'], d: 'Sans les personnes qui l\'utilisent, un système informatique ne sert à rien. Ici, « à l\'arrêt » veut dire : ne peut plus encaisser.' },
  tel: { n: 'Smartphone de Sofiane', k: 'Matériel', x: 90, y: 60, need: [], d: 'Il a sa batterie et son propre réseau mobile : il fonctionne même quand la boutique est coupée. Pratique pour appeler l\'atelier.' },
};
A.plan = (L, { k }) => { if (!X.PLAN[k]) err('Élément inconnu.'); L.plan = L.plan === k ? '' : k; if (L.plan) L.seen['plan:' + k] = 1; };
X.impact = L => { const d = new Set(L.plan ? [L.plan] : []); let more = true; while (more) { more = false; for (const k in X.PLAN) if (!d.has(k) && X.PLAN[k].need.some(n => d.has(n))) { d.add(k); more = true; } } return [...d]; };

// ===================================================================== étapes du démarrage (affichées sous l'écran)
X.STEPS = [['Courant', 'L\'alimentation réveille la carte mère.'], ['Processeur', 'Il est présent et reçoit son courant.'], ['Mémoire vive', 'Toutes les barrettes répondent.'], ['Image', 'Une partie graphique est trouvée.'], ['Contrôles', 'Refroidissement et heure sont vérifiés.'], ['Démarrage', 'Un stockage contient un système.'], ['Windows', 'Le bureau s\'affiche.']];
X.stepAt = ph => ({ off: -1, dead: 0, CPU: 1, DRAM: 2, VGA: 3, fanerr: 4, cmos: 4, uefi: 5, nodev: 5, os: 7 })[ph];

// ===================================================================== lexique du cours
X.LEX = [
  ['Matériel', 'Ce qui se touche : boîtier, écran, clavier, pièces.'], ['Logiciel', 'Ce qui ne se touche pas : les programmes.'], ['Système d\'exploitation', 'Le premier des logiciels, comme Windows ou Android : il fait fonctionner le matériel et lance les applications.'], ['Application', 'Un logiciel qui rend un service précis : navigateur, tableur, caisse.'],
  ['Carte mère', X.KINDS.board.role], ['Processeur', X.KINDS.cpu.role], ['Mémoire vive (RAM)', X.KINDS.ram.role], ['Stockage', 'Ce qui garde les fichiers et les applications, même éteint : SSD ou disque dur.'], ['Alimentation', X.KINDS.psu.role], ['Carte graphique (GPU)', X.KINDS.gpu.role],
  ['Bit', 'La plus petite information : 0 ou 1.'], ['Octet', 'Huit bits. En anglais : byte.'], ['Ko, Mo, Go, To', 'Mille, un million, un milliard, mille milliards d\'octets.'], ['Kio, Mio, Gio, Tio', 'Les mêmes paliers, mais de 1 024 en 1 024.'], ['Débit', 'Une quantité de données par seconde, souvent en Mbit/s. On divise par 8 pour des Mo/s.'],
  ['Binaire', 'Écrire les nombres avec deux chiffres seulement, 0 et 1.'], ['Hexadécimal', 'Écrire les nombres avec seize chiffres, de 0 à 9 puis de A à F. Souvent précédé de 0x.'],
  ['SSD', 'Un stockage fait de puces : rapide et silencieux.'], ['Disque dur (HDD)', 'Un stockage à plateaux tournants : lent, mais bon marché pour de grosses capacités.'], ['NVMe', 'La façon rapide de relier un SSD, vissé à plat sur la carte mère.'], ['SATA', 'La connexion plus ancienne des disques : un câble de données, un câble de courant.'],
  ['Emplacement M.2', 'La fente de la carte mère où se visse un SSD NVMe.'], ['Baie', 'Un casier du boîtier où l\'on fixe un disque. Pour les serveurs : l\'armoire métallique où on les empile.'], ['PCI Express', 'La longue fente de la carte mère où se branche une carte graphique.'], ['Puce', 'Un petit composant électronique qui calcule ou retient des données.'],
  ['Cœur', 'Une unité de calcul du processeur.'], ['Fréquence (GHz)', 'Le rythme de travail d\'un cœur, en milliards de battements par seconde.'], ['Socket (support)', 'La forme de l\'emplacement du processeur.'], ['DDR4, DDR5', 'Deux générations de mémoire vive, incompatibles entre elles.'],
  ['Électricité statique', 'La petite charge que ton corps accumule, celle qui claque sur une poignée de porte. Mortelle pour une puce.'], ['Double canal', 'Deux barrettes identiques aux bons emplacements : le processeur lit les deux en même temps.'],
  ['UEFI (ou BIOS)', 'Le petit programme de la carte mère qui démarre le PC avant Windows.'], ['POST', 'Les contrôles faits par l\'UEFI à l\'allumage.'], ['Ordre de démarrage', 'La liste des stockages où l\'UEFI cherche un système.'], ['Symptôme', 'Ce que l\'on constate. À ne pas confondre avec la cause.'], ['DEEE', 'Déchets d\'équipements électriques et électroniques : une filière de recyclage obligatoire.'],
  ['Périphérique', 'Un appareil relié à l\'ordinateur : clavier, écran, imprimante.'], ['USB', 'La prise la plus courante pour les périphériques. USB-C se branche dans les deux sens.'], ['HDMI, DisplayPort', 'Deux prises qui transportent l\'image vers un écran.'], ['RJ45', 'La prise du câble réseau.'], ['Terminal mobile', 'Smartphone, tablette ou portable : un ordinateur que l\'on emporte.'], ['IMEI', 'Le numéro unique, à 15 chiffres, d\'un appareil relié au réseau mobile.'],
  ['Configuration requise', 'Le minimum qu\'une application demande au poste.'], ['64 bits', 'La taille des nombres que le processeur manipule d\'un coup ; la norme aujourd\'hui.'], ['Figée', 'Se dit d\'une application qui ne répond plus.'], ['Fichier temporaire', 'Un brouillon laissé par une application ou une mise à jour, supprimable.'],
  ['Serveur', 'Un ordinateur qui rend service à d\'autres, jour et nuit.'], ['ECC', 'Une mémoire qui corrige seule ses petites erreurs.'], ['Redondance', 'Avoir en double ce qui ne doit pas s\'arrêter.'], ['À chaud', 'Sans éteindre la machine.'], ['Système informatique', 'L\'ensemble du matériel, des logiciels, des réseaux et des données qui rend service aux utilisateurs.'],
];
X.see = (L, k) => { if (L.seen[k]) return false; L.seen[k] = 1; return true; };
X.traceOk = L => ['did', 'why', 'check'].every(k => L.trace[k].length >= 15);

// étiquette collée par l'apprenant (mission 1) : compare au vrai nom de la pièce
X.labelOk = (L, id, s) => { const q = Q.at(L, id, s); return L.labels[id + ':' + s] === (s === 'board' ? KINDS.board.n : q ? KINDS[P[q.ref].k].n : ''); };

// pièces en panne que l'on peut nommer dans une fiche d'intervention
X.FAULTS = [['psu', 'Alimentation en panne'], ['ram', 'Barrette de mémoire en panne'], ['ramloose', 'Barrette mal enfoncée'], ['sata', 'Câble de données du disque débranché'], ['disk', 'Disque en panne'], ['cpu', 'Processeur en panne'], ['screen', 'Écran débranché'], ['bat', 'Pile de la carte mère usée']];

// ===================================================================== mondes de départ
let UID = 0;
const part = (L, ref, o) => { const id = 'p' + (++UID); L.parts[id] = Object.assign({ id, ref, dead: false, loose: false, m: '', s: '', box: 'stock' }, o || {}); return id; };
// tour complète : slots = { emplacement: ref | [ref, options] }
const tower = (L, id, o) => {
  const m = L.machines[id] = { id, kind: 'fixe', model: o.model, serial: o.serial, user: o.user, loc: o.loc, board: o.board, open: false, on: !!o.on, scr: '', load: o.load || 5, temp: o.temp || 0, apps: o.apps || null, keepOn: !!o.keepOn, note: o.note || '',
    ext: Object.assign({ mains: true, screen: 'mb', kb: true, mouse: true, net: true }, o.ext), cab: Object.assign({ atx: true, cpu8: true, fan: true, front: true, sd1: false, sp1: false, sd2: false, sp2: false, pcie8: false }, o.cab), fw: Object.assign({ date: true, boot: ['M1', 'M2', 'BAY1', 'BAY2', 'usb'] }, o.fw) };
  for (const s in o.slots) { const v = [].concat(o.slots[s]); part(L, v[0], Object.assign({ box: '', m: id, s }, v[1])); if (s === 'BAY1' && !(o.cab && 'sd1' in o.cab)) m.cab.sd1 = m.cab.sp1 = true; if (s === 'PCIE' && !(o.cab && 'pcie8' in o.cab)) m.cab.pcie8 = true; }
  return m;
};
const W11 = 'Windows 11 Professionnel', W10 = 'Windows 10 Professionnel';
const std = (x) => Object.assign({ cpu: 'i5-12400', cooler: 'cool-1700', A2: 'ddr4-8', B2: 'ddr4-8', M1: ['nvme-512', { os: W11, used: 118 }], PSU: 'psu-450', BAT: 'cr2032', FAN: 'fan-120' }, x);
const drop = (o, ...k) => { k.forEach(x => delete o[x]); return o; };
const APPS = () => [{ n: 'Navigateur web', mem: 610, cpu: 1.2 }, { n: 'Messagerie', mem: 240, cpu: .3 }, { n: 'Explorateur Windows', mem: 142, cpu: .4, sys: true }, { n: 'Gestionnaire de fenêtres', mem: 88, cpu: .8, sys: true }];
const accueil = (L, o = {}) => tower(L, 'PC-ACC01', Object.assign({ model: 'Tour Ondalis T4', serial: 'OND4-26A7731', user: 'Nadia Benali', loc: 'Siège, accueil', board: 'b660-d4', slots: std(), load: 5.4, apps: APPS() }, o));
const mobile = (L, id, o) => { L.machines[id] = Object.assign({ id, kind: 'mobile', on: false, scr: '', ext: { mains: false }, batt: 0 }, o); };
const stock = (L, ...r) => r.forEach(x => { const v = [].concat(x); for (let i = 0; i < (v[1] || 1); i++) part(L, v[0], v[2]); });
const oldFiche = (L, id, patch) => { const t = X.truth(L, id), o = {}; for (const [k] of X.FIELDS[L.machines[id].kind]) o[k] = String(t[k]); L.fiches[id] = Object.assign(o, patch); };
const ask = (L, ...ids) => ids.forEach(i => { L.reqs[i] = { id: i, st: 'Nouveau', cause: '', act: '', reply: '', chk: [], truth: [] }; });
const imei = d14 => d14 + luhn(d14);

const WORLDS = X.WORLDS = {
  1: L => { L.views = ['bench', 'fiches', 'cahier']; L.todo = ['PC-ACC01']; L.quizLabels = true; accueil(L); },
  2: L => { L.views = ['calc', 'carnet', 'bench', 'cahier']; L.cards = ['dip2', 'hex', 'color', 'tio', 'photos', 'debit']; accueil(L, { on: true }); L.hasDip = true; },
  3: L => { L.views = ['bench', 'stock', 'fiches', 'cahier']; L.todo = ['PC-COM07'];
    tower(L, 'PC-COM07', { model: 'Tour Ondalis T3', serial: 'OND3-22C4186', user: 'Inès Morel', loc: 'Siège, service commercial', board: 'b660-d4', on: true, load: 9.2, apps: APPS().concat([{ n: 'Logiciel de devis', mem: 1900, cpu: 3.1 }]), slots: drop(std({ cpu: 'i3-12100', BAY1: ['hdd-1000', { os: W11, used: 214 }] }), 'M1', 'B2') });
    oldFiche(L, 'PC-COM07'); stock(L, ['ddr4-8', 2], ['ddr5-8', 1], ['nvme-512', 1, { os: W11, used: 214, tag: 'Copie du disque de PC-COM07, préparée par Hugo' }], ['nvme-512', 1], ['cr2032', 2]); },
  4: L => { L.views = ['bench', 'stock', 'cahier'];
    tower(L, 'PC-BOUT05', { model: 'Tour Ondalis T5', serial: 'OND5-26K2294', user: 'Poste partagé', loc: 'Boutique, caisse', board: 'b760-d5', slots: { BAT: 'cr2032', FAN: 'fan-120' }, ext: { mains: false, screen: null, kb: false, mouse: false, net: false }, cab: { atx: false, cpu8: false, fan: false, sd1: false }, note: 'Bon de montage n° 14 : <b>processeur avec partie graphique intégrée</b> ; <b>16 Go en deux barrettes</b> (A2 et B2) ; <b>SSD NVMe de 512 Go</b> en M.2 n° 1 ; alimentation 450 W ; pas de carte graphique.' });
    stock(L, ['i5-14400F', 1], ['i5-14500', 1], ['r5-9600X', 1], ['cool-am5', 1], ['cool-1700', 1], ['ddr4-8', 2], ['ddr5-16', 1], ['ddr5-8', 2], ['nvme-512', 2], ['hdd-1000', 1], ['psu-450', 1]); },
  5: L => { L.views = ['bench', 'stock', 'cahier']; L.todo = []; L.broken = ['PC-COMPTA02', 'PC-RH01', 'PC-STADE03'];
    tower(L, 'PC-COMPTA02', { model: 'Tour Ondalis T4', serial: 'OND4-25B1187', user: 'Claire Dubois', loc: 'Siège, comptabilité', board: 'b660-d4', slots: std({ PSU: ['psu-450', { dead: true }] }), note: '« J\'appuie sur le bouton et <b>rien</b>. Pas une lumière, pas un bruit. » Le cordon et la prise ont déjà été essayés avec un autre PC : ils sont bons.' });
    tower(L, 'PC-RH01', { model: 'Tour Ondalis T4', serial: 'OND4-25B1192', user: 'Poste partagé', loc: 'Siège, ressources humaines', board: 'b660-d4', slots: std({ B2: ['ddr4-8', { dead: true }] }), note: '« Ça souffle, une petite lumière reste allumée, mais <b>l\'écran est noir</b>. »' });
    tower(L, 'PC-STADE03', { model: 'Tour Ondalis T3', serial: 'OND3-22C4203', user: 'Antoine Renaud', loc: 'Stade, billetterie', board: 'b660-d4', slots: drop(std({ BAY1: ['ssd-500', { os: W11, used: 96 }] }), 'M1'), cab: { sd1: false, sp1: true }, note: '« Le PC a été déplacé hier. Depuis, il affiche <b>du texte en anglais</b> au démarrage. »' });
    L.origin = Object.values(L.parts).filter(p => !p.dead).map(p => [p.id, p.m, p.s]);
    stock(L, ['psu-450', 1], ['ddr4-8', 2], ['ssd-500', 1], ['cr2032', 1], ['cool-1700', 1]); },
  6: L => { L.views = ['bench', 'fiches', 'cahier']; L.todo = ['PC-PORT11', 'TEL-014', 'TAB-006', 'ECR-031', 'TEL-009'];
    tower(L, 'PC-BILL02', { model: 'Tour Ondalis T5', serial: 'OND5-26K2301', user: 'Antoine Renaud', loc: 'Stade, billetterie', board: 'b760-d5', slots: std({ cpu: 'i5-14500', A2: 'ddr5-8', B2: 'ddr5-8', PCIE: 'gpu-8', PSU: 'psu-550' }), ext: { mains: false, screen: 'mb', kb: false, mouse: false, net: false }, apps: APPS(), note: 'Le poste a déménagé au stade. Tout est à rebrancher à l\'arrière. L\'écran a été mis « là où ça rentrait ».' });
    mobile(L, 'TEL-014', { model: 'Smartphone Kelvo 5', serial: 'KV5-7H2Q8841', imei: imei('35918206734512'), os: 'Android 16', osv: '16', store: 128, used: 41, user: 'Antoine Renaud', loc: 'Stade, billetterie', batt: 0 });
    mobile(L, 'TAB-006', { model: 'iPad (A16) Wi-Fi', serial: 'DX7K2PLM94', imei: '', os: 'iPadOS 26', osv: '26', store: 128, used: 22, user: 'Poste partagé', loc: 'Stade, billetterie', batt: 64 });
    mobile(L, 'TEL-009', { model: 'Smartphone Kelvo 4', serial: 'KV4-5D9T2076', imei: imei('35872914406283'), os: 'Android 16', osv: '16', store: 128, used: 87, user: 'Thomas Martin', loc: 'Siège, service commercial', batt: 71 });
    L.machines['PC-PORT11'] = { id: 'PC-PORT11', kind: 'portable', model: 'Portable Ondalis P14', serial: 'ONDP-26D6612', user: 'Inès Morel', loc: 'Siège, service commercial', board: 'lap', on: false, scr: '', load: 6.1, temp: 0, apps: APPS(), ext: { mains: false, kb: true, mouse: false, net: false }, cab: {}, batt: 58, fw: { date: true, boot: ['M1'] } };
    part(L, 'ultra5-125U', { box: '', m: 'PC-PORT11', s: 'cpu' }); part(L, 'lp-16', { box: '', m: 'PC-PORT11', s: 'A1' }); part(L, 'nvme-512', { box: '', m: 'PC-PORT11', s: 'M1', os: W11, used: 133 });
    L.machines['ECR-031'] = { id: 'ECR-031', kind: 'periph', what: 'Écran 24 pouces', model: 'Écran Ondalis V24', serial: 'V24-9931X07', conn: 'DisplayPort', user: 'Antoine Renaud', loc: 'Stade, billetterie', ext: {} };
    const t = L.machines['TEL-009'].imei; oldFiche(L, 'TEL-009', { imei: t.slice(0, 8) + t[9] + t[8] + t.slice(10) }); },
  7: L => { L.views = ['reqs', 'bench', 'stock', 'cahier']; ask(L, 'r1', 'r2', 'r3', 'r4');
    tower(L, 'PC-COM03', { model: 'Tour Ondalis T4', serial: 'OND4-25B1204', user: 'Thomas Martin', loc: 'Siège, service commercial', board: 'b660-d4', on: true, load: 5.8, apps: APPS(), slots: drop(std({ PCIE: 'gpu-8', PSU: 'psu-550' }), 'B2'), ext: { screen: 'gpu' } });
    tower(L, 'PC-DAF01', { model: 'Tour Ondalis T4', serial: 'OND4-25B1210', user: 'Claire Dubois', loc: 'Siège, comptabilité', board: 'b660-d4', on: true, keepOn: true, load: 6.9, slots: std(), apps: [{ n: 'Tableur', mem: 1480, cpu: 12.4, hung: true }, { n: 'Traitement de texte', mem: 310, cpu: .2, dirty: true }].concat(APPS()) });
    tower(L, 'PC-BILL01', { model: 'Tour Ondalis T1', serial: 'OND1-16E3345', user: 'Antoine Renaud', loc: 'Stade, billetterie', board: 'h110-d4', on: true, load: 4.6, apps: APPS(), slots: { cpu: 'i5-6500', cooler: 'cool-1151', A2: 'ddr4-8', BAY1: ['ssd-500', { os: W10, used: 143 }], PSU: 'psu-450', BAT: 'cr2032', FAN: 'fan-120' } });
    accueil(L, { on: true, temp: 61, slots: std({ M1: ['nvme-512', { os: W11, used: 475 }] }) });
    stock(L, ['ddr4-8', 2], ['ddr5-8', 1], ['hdd-1000', 1]); },
  8: L => { L.views = ['bench', 'stock', 'fiches', 'reqs', 'carnet', 'calc', 'plan', 'cahier']; L.todo = ['SRV-BOUT01']; ask(L, 'r5'); L.cards = ['copie'];
    L.machines['SRV-BOUT01'] = { id: 'SRV-BOUT01', kind: 'serveur', model: 'Serveur Ondalis R1', serial: 'ONDR-26F0918', user: 'Service informatique', loc: 'Boutique, local technique', board: 'srv-d5', open: false, on: true, scr: '', load: 18, ext: { mains: true }, cab: {}, fw: { date: true, boot: [] } };
    const s = { cpu: 'xeon-2434', cooler: 'cool-1700', A1: 'ecc-16', A2: 'ecc-16', PSU1: 'hotpsu-800', PSU2: ['hotpsu-800', { dead: true }], D1: ['srv-960', { used: 210 }], D2: ['srv-960', { used: 210 }], D3: ['srv-960', { dead: true, used: 210 }], D4: ['srv-960', { used: 210 }], BAT: 'cr2032', FAN: 'fan-120' };
    for (const k in s) { const v = [].concat(s[k]); part(L, v[0], Object.assign({ box: '', m: 'SRV-BOUT01', s: k }, v[1])); }
    tower(L, 'PC-BOUT02', { model: 'Tour Ondalis T4', serial: 'OND4-25B1226', user: 'Sofiane Haddad', loc: 'Boutique, caisse', board: 'b660-d4', load: 7.7, apps: APPS().concat([{ n: 'Caisse 12', mem: 3400, cpu: 9.5 }]), slots: drop(std({ A2: ['ddr4-8', { loose: true }], BAT: ['cr2032', { dead: true }] }), 'B2'), fw: { date: false }, note: '« La caisse principale ne s\'allume plus vraiment : ça ventile, écran noir. Et avant, elle se croyait en 2024. »' });
    stock(L, ['ddr4-8', 2], ['cr2032', 2], ['hotpsu-800', 1], ['srv-480', 1], ['srv-960', 1], ['psu-450', 1]); },
};

// ===================================================================== cycle de vie
X.createLab = spec => {
  UID = 0; const n = (spec && spec.n) || 1;
  const L = { v: 1, id: (spec && spec.id) || 'lab', n, machines: {}, parts: {}, fiches: {}, labels: {}, reqs: {}, reports: {}, carnet: {}, dip: [0, 0, 0, 0, 0, 0, 0, 0], calc: { byte: 0, qty: '1', unit: 'To', size: '1', su: 'Go', rate: '100', ru: 'Mbit/s' }, trace: { did: '', why: '', check: '' }, seen: {}, tests: {}, boots: {}, strap: false, todo: [], broken: [], cards: [], views: ['bench'], ops: 0, log: [], plan: '', ui: { route: '', win: {}, dial: {} } };
  (WORLDS[n] || WORLDS[1])(L); L.views.push('lex');
  for (const id in L.reqs) { const d = X.REQ[id], f = X.info(L, d.mid), k = f.disks.find(x => x.os); f.free = k ? X.freeGo(k) : 0; f.os = k ? k.os : ''; L.reqs[id].truth = d.need.map(x => !!x[2](f)); }
  L.ui.route = L.views[0] === 'bench' ? 'bench' : L.views[0];
  for (const id in L.machines) L.ui.win[id] = 'bureau';
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = X.createLab(spec); let s = snap; try { if (typeof s === 'string') s = JSON.parse(s); } catch (e) { s = null; } if (!s || s.v !== 1 || s.n !== L.n || !s.machines) return L; return Object.assign(L, JSON.parse(JSON.stringify(s))); };
// raccourcis pour les objectifs et les solutions
X.api = { q: Q, state: X.state, up: X.up, info: X.info, act: X.act,
  closed: (L, id) => { const m = Q.m(L, id); return !m.open; },
  stockOf: (L, ref, tag) => { const p = Q.inBox(L, 'stock').find(x => x.ref === ref && !x.dead && (tag ? !!x.tag : !x.tag)); return p && p.id; },
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
