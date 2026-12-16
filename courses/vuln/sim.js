(function (G) {
    'use strict';
    const V = (G.VMGT = {});
    const HOUR = 3600000,
        epoch = Date.UTC(2026, 10, 16, 8);
    const date = (h) =>
        new Date(epoch + h * HOUR)
            .toISOString()
            .slice(0, 16)
            .replace('T', ' ') + ' UTC';
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const owners = ['Quentin', 'Sofiane', 'Léa', 'Hugo', 'Ondalis', 'Karim'];
    const rings = ['Pilote', 'Limité', 'Général'];
    const priorities = ['P1', 'P2', 'P3', 'P4'];
    const policy = { P1: 24, P2: 168, P3: 720, P4: 2160 };
    const platforms = ['Linux', 'Windows', 'Réseau'];
    const methods = ['Externe', 'Authentifié'];
    const controls = [
        'Restriction des accès',
        'Fonction désactivée',
        'Isolement du segment',
        'Bascule sur secours',
    ];
    const services = [
        'Billetterie',
        'Postes',
        'Boutique',
        'Identité',
        'Supervision',
        'Réseau',
        'Archives',
    ];
    const channels = {
        Windows: ['Intune', 'Autopatch', 'WSUS'],
        Linux: ['APT', 'unattended-upgrades'],
        Réseau: ['Constructeur'],
    };
    function requireState(ok, why) {
        if (!ok) throw new Error(why);
    }
    function choice(x, choices) {
        requireState(
            choices.includes(x),
            'Valeur attendue parmi ' + choices.join(', '),
        );
        return x;
    }
    function note(value, min = 8) {
        const s = String(value ?? '').trim();
        requireState(
            s.length >= min && s.length <= 500,
            'Précise le motif en ' + min + ' à 500 caractères.',
        );
        return s;
    }
    function number(n, min, max) {
        const x = Number(n);
        requireState(
            String(n).trim() && Number.isInteger(x) && x >= min && x <= max,
            'Saisis un entier entre ' + min + ' et ' + max + '.',
        );
        return x;
    }
    function asset(L, id) {
        const a = L.assets.find((x) => x.id === id);
        requireState(a, 'Actif inconnu : ' + id);
        return a;
    }
    function get(L, id) {
        const f = L.findings.find((x) => x.id === id);
        requireState(f, 'Résultat introuvable : ' + id);
        return f;
    }
    function log(L, host, action, detail) {
        const event = {
            seq: ++L.seq,
            at: L.now,
            host,
            action,
            detail,
            source: L.origin || 'Console',
        };
        L.ev.push(event);
        return event;
    }
    const catalog = {
        web: {
            name: 'Portail de réservation',
            pkg: 'aurora-web',
            platform: 'Linux',
            old: '3.4.1-1',
            fixed: '3.4.1-2',
            cwe: 'CWE-862',
            cvss: 8.7,
            epss: 0.72,
            kev: true,
            reload: 'service',
            impact: 'Une opération de réservation peut échapper au contrôle des droits. Vérifier les transactions anormales avec le responsable de la billetterie.',
            test: 'Valider une réservation de test, son annulation et le refus attendu sur un compte sans droit.',
            advisory:
                'Le bulletin du dépôt Aurora couvre la branche 3.4.1. La révision de distribution -2 embarque le contrôle des droits sans modifier la version amont affichée.',
            fallback:
                'Basculer les ventes vers le guichet de secours et limiter le portail au personnel habilité.',
        },
        agent: {
            name: 'Agent de collecte',
            pkg: 'aurora-agent',
            platform: 'Linux',
            old: '1.8-4',
            fixed: '1.8-5',
            cwe: 'CWE-400',
            cvss: 6.5,
            epss: 0.018,
            kev: false,
            reload: 'service',
            impact: 'Une saturation du collecteur laisse un trou dans la supervision. Le service métier continue, les alertes deviennent incomplètes.',
            test: 'Retrouver deux remontées successives dans Centreon et comparer leurs horodatages à ceux de la source.',
            advisory:
                'Le mainteneur a rétroporté la limitation de consommation dans la révision -5. La bannière reste à 1.8. Joindre le relevé du paquet signé.',
            fallback:
                'Activer les sondes de secours et surveiller directement la file de collecte.',
        },
        core: {
            name: 'Socle de traitement',
            pkg: 'aurora-core',
            platform: 'Linux',
            old: '5.2-7',
            fixed: '5.2-8',
            cwe: 'CWE-125',
            cvss: 8.7,
            epss: 0.002,
            kev: false,
            reload: 'boot',
            impact: 'Le traitement de documents peut divulguer des données en mémoire. La bibliothèque est chargée par plusieurs processus persistants.',
            test: 'Après redémarrage, lire un document témoin et contrôler les droits du compte de service.',
            advisory:
                'La révision -8 corrige le composant partagé. Aurora exige un redémarrage complet pour cette image afin de renouveler tous les processus consommateurs.',
            fallback:
                'Suspendre les imports et conserver la lecture des documents déjà validés.',
        },
        win: {
            name: 'Cumulatif de qualité',
            pkg: 'KB9900042',
            platform: 'Windows',
            old: 'LAB.410',
            fixed: 'LAB.512',
            cwe: 'CWE-787',
            cvss: 8.5,
            epss: 0.21,
            kev: false,
            reload: 'boot',
            impact: 'Des postes traitant les pièces commerciales peuvent perdre leur intégrité. La mise à jour cumulative inclut le correctif des mois précédents.',
            test: 'Ouvrir une session avec le profil de test, imprimer le billet témoin et vérifier la remontée de conformité.',
            advisory:
                'Image de laboratoire uniquement. Le cumulatif KB9900042 est déjà approuvé dans le dépôt simulé. Le changement de révision exige un redémarrage.',
            fallback:
                'Isoler les postes en échec et déplacer les opérateurs vers les postes pilotes certifiés.',
        },
        edge: {
            name: 'Passerelle de boutique',
            pkg: 'AuroraGate',
            platform: 'Réseau',
            old: '7.1.2',
            fixed: '7.1.5',
            cwe: 'CWE-287',
            cvss: 9.3,
            epss: 0.44,
            kev: true,
            reload: 'boot',
            impact: 'La gestion des liens de la boutique peut être compromise. Une interruption coupe la synchronisation des ventes.',
            test: 'Contrôler la synchronisation des deux nœuds, le chemin de secours et une transaction de caisse.',
            advisory:
                'La paire virtuelle AG-2 accepte directement la version signée 7.1.5 depuis 7.1.2. Vérifier la compatibilité des deux membres et le retour arrière avant bascule.',
            fallback:
                'Conserver le trafic sur le membre sain et isoler le plan de gestion.',
        },
        zero: {
            name: 'Connecteur de livraison',
            pkg: 'aurora-sync',
            platform: 'Linux',
            old: '2.0-1',
            fixed: '2.0-2',
            cwe: 'CWE-20',
            cvss: null,
            epss: null,
            kev: false,
            reload: 'service',
            impact: 'L’éditeur signale des abus sur le connecteur. La synchronisation est dissociable du paiement. Les commandes restent dans une file durable.',
            test: 'Rejouer une commande témoin, vérifier son unicité et comparer la profondeur de file avant et après reprise.',
            advisory:
                'Alerte initiale sans paquet. Désactiver la fonction de synchronisation, préserver les journaux et solliciter la réponse à incident. Le bulletin suivant livrera la révision -2.',
            fallback:
                'Désactiver la fonction concernée et organiser un rapprochement manuel des expéditions.',
        },
    };
    // Fiche « plugin » telle que l’affiche Tenable Vulnerability Management.
    // Produits, références LAB et identifiants de plugin sont fictifs (exercice) ;
    // les vecteurs CVSS sont réels et cohérents avec les scores affichés.
    const plugins = {
        web: {
            id: 990101, family: 'Ubuntu Local Security Checks', type: 'local',
            title: 'Ubuntu 24.04 LTS : aurora-web vulnerability (LAB-2026-4101)',
            cvss3: 8.8, v3: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H',
            v4: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N',
            vpr: 9.4, maturity: 'Élevée', intensity: 'Très élevée', recency: '0 à 7 jours', sources: 'Sites d’actualité sécurité, réseaux sociaux',
            published: '2026-11-03', patched: '2026-11-05', kevAdded: '2026-11-10', kevDue: '2026-12-01',
            synopsis: 'Le paquet aurora-web installé sur l’hôte distant est affecté par une absence de contrôle d’autorisation.',
            solution: 'Mettre à jour le paquet aurora-web vers la révision 3.4.1-2 ou ultérieure, puis relancer le service aurora-web.',
        },
        agent: {
            id: 990102, family: 'Ubuntu Local Security Checks', type: 'local',
            title: 'Ubuntu 24.04 LTS : aurora-agent vulnerability (LAB-2026-4102)',
            cvss3: 6.5, v3: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:H', v4: null,
            vpr: 3.6, maturity: 'Non prouvée', intensity: 'Très faible', recency: 'Aucune menace enregistrée', sources: 'Aucune source enregistrée',
            published: '2026-10-21', patched: '2026-10-28',
            synopsis: 'Le paquet aurora-agent installé sur l’hôte distant est affecté par une consommation incontrôlée de ressources.',
            solution: 'Mettre à jour le paquet aurora-agent vers la révision 1.8-5 ou ultérieure, puis relancer le service aurora-agent.',
        },
        core: {
            id: 990103, family: 'Ubuntu Local Security Checks', type: 'local',
            title: 'Ubuntu 24.04 LTS : aurora-core vulnerability (LAB-2026-4103)',
            cvss3: 7.5, v3: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N',
            v4: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N',
            vpr: 5.9, maturity: 'Preuve de concept', intensity: 'Faible', recency: '31 à 60 jours', sources: 'Dépôt de code public',
            published: '2026-09-29', patched: '2026-10-06',
            synopsis: 'La bibliothèque aurora-core installée sur l’hôte distant permet une lecture hors limites lors du traitement d’un document.',
            solution: 'Mettre à jour le paquet aurora-core vers la révision 5.2-8 ou ultérieure, puis redémarrer l’hôte pour renouveler tous les processus qui chargent la bibliothèque.',
        },
        win: {
            id: 990104, family: 'Windows : Microsoft Bulletins', type: 'local',
            title: 'KB9900042: Windows 11 version 24H2 / Windows Server 2025 Security Update (November 2026)',
            cvss3: 7.8, v3: 'CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H',
            v4: 'CVSS:4.0/AV:L/AC:L/AT:N/PR:L/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N',
            vpr: 6.7, maturity: 'Fonctionnelle', intensity: 'Faible', recency: '8 à 30 jours', sources: 'Sites d’actualité sécurité',
            published: '2026-11-10', patched: '2026-11-10',
            synopsis: 'L’hôte Windows distant n’a pas reçu la mise à jour cumulative de sécurité KB9900042.',
            solution: 'Approuver et déployer la mise à jour cumulative KB9900042 (anneaux Windows Update for Business, Autopatch ou WSUS), puis redémarrer.',
        },
        edge: {
            id: 990105, family: 'Firewalls', type: 'remote',
            title: 'AuroraGate OS 7.1.x < 7.1.5 Authentication Bypass (LAB-2026-4105)',
            cvss3: 9.8, v3: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
            v4: 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N',
            vpr: 9.7, maturity: 'Élevée', intensity: 'Très élevée', recency: '0 à 7 jours', sources: 'Sites d’actualité sécurité, forums, réseaux sociaux',
            published: '2026-11-06', patched: '2026-11-09', kevAdded: '2026-11-12', kevDue: '2026-12-03',
            synopsis: 'La version du système de la passerelle distante permet de contourner l’authentification de l’interface de gestion.',
            solution: 'Installer AuroraGate OS 7.1.5 ou ultérieure après bascule du membre HA, sauvegarde de configuration et vérification de l’image. En attendant, restreindre l’interface de gestion aux adresses d’administration.',
        },
        zero: {
            id: 990106, family: 'Misc.', type: 'remote',
            title: 'aurora-sync 2.0 Remote Abuse (LAB-2026-4106) (Zero Day)',
            cvss3: null, v3: null, v4: null, risk: 'Critique',
            vpr: null, maturity: 'Élevée', intensity: 'Très élevée', recency: '0 à 7 jours', sources: 'Alerte éditeur',
            published: '2026-11-15', patched: null,
            synopsis: 'Le connecteur aurora-sync exposé est visé par des abus signalés par l’éditeur. Aucun correctif n’est encore publié.',
            solution: 'Aucun correctif à ce jour. Désactiver la fonction de synchronisation exposée, conserver les journaux et appliquer la révision 2.0-2 dès sa publication.',
        },
    };
    Object.entries(catalog).forEach(([key, c], i) => {
        Object.assign(c, { plugin: plugins[key] });
        c.key = key;
        c.ref = 'LAB-2026-' + (4101 + i);
        c.cpe =
            'cpe:2.3:' +
            (key === 'edge' ? 'o' : 'a') +
            ':aurora_lab:' +
            c.pkg.toLowerCase().replace(/-/g, '_') +
            ':' +
            c.old.toLowerCase() +
            ':*:*:*:*:*:*:*';
    });
    function build() {
        const L = {
            now: 0,
            seq: 0,
            ui: { route: 'board', filters: {}, sort: {}, selected: [] },
            R: {},
            ev: [],
            assets: [],
            findings: [],
            runs: [],
            reports: [],
            policies: clone(policy),
            release: false,
            plans: [],
            saved: [],
            history: [],
            settings: { fresh: 168, epss: 10 },
            subscriptions: [],
            decisions: [],
            files: {},
        };
        function add(
            id,
            component,
            service,
            owner,
            exposure,
            criticality,
            ring,
            site,
            options = {},
        ) {
            const c = catalog[component],
                i = L.assets.length;
            const a = {
                id,
                component,
                service,
                owner,
                exposure,
                criticality,
                ring,
                site,
                platform: c.platform,
                serial: 'AUR-' + (9400 + i),
                ip: '10.' + (10 + services.indexOf(service)) + '.0.' + (10 + i),
                channel: channels[c.platform][0],
                online: true,
                credential: true,
                installed: c.old,
                active: c.old,
                revision: 0,
                healthy: true,
                authAt: null,
                scanAt: null,
                backup: false,
                integrity: false,
                standby: false,
                tests: [],
                pending: false,
                automatic: false,
                index: null,
                hold: false,
                source: 'CMDB',
                ...options,
            };
            L.assets.push(a);
            const f = {
                id: 'R' + (101 + i),
                host: id,
                key: component,
                detected: -4 - (i % 9),
                signal: 'Bannière',
                evidence: null,
                ticket: null,
                exception: null,
                control: null,
                closed: null,
                fp: null,
                incident: null,
                comments: [],
                rating: null,
                reviewed: false,
                archive: [],
            };
            L.findings.push(f);
            if (
                a.source === 'CMDB' &&
                i % 3 === 1 &&
                a.credential &&
                a.online
            ) {
                a.authAt = -2;
                f.evidence = {
                    revision: 0,
                    at: -2,
                    active: a.active,
                    installed: a.installed,
                    valid: true,
                };
                f.signal = 'Paquet';
            }
        }
        add(
            'web01',
            'web',
            'Billetterie',
            'Quentin',
            'Internet',
            4,
            'Général',
            'Paris',
        );
        add(
            'mon01',
            'agent',
            'Supervision',
            'Sofiane',
            'Interne',
            3,
            'Limité',
            'Siège',
            {
                installed: catalog.agent.fixed,
                active: catalog.agent.fixed,
                credential: false,
            },
        );
        add(
            'archive01',
            'core',
            'Archives',
            'Ondalis',
            'Isolé',
            1,
            'Général',
            'Siège',
        );
        add(
            'adm-ql01',
            'win',
            'Postes',
            'Quentin',
            'Interne',
            2,
            'Pilote',
            'Siège',
        );
        add(
            'caisse01',
            'win',
            'Boutique',
            'Léa',
            'Interne',
            3,
            'Limité',
            'Boutique',
        );
        add(
            'vente01',
            'win',
            'Billetterie',
            'Hugo',
            'Interne',
            4,
            'Général',
            'Stade',
        );
        add(
            'gw-boutique',
            'edge',
            'Réseau',
            'Ondalis',
            'Internet',
            4,
            'Général',
            'Boutique',
        );
        add(
            'sync01',
            'zero',
            'Boutique',
            'Sofiane',
            'Internet',
            4,
            'Limité',
            'Paris',
        );
        add(
            'borne07',
            'win',
            'Billetterie',
            '',
            'Interne',
            1,
            'Général',
            'Stade',
            { source: 'Agent', credential: false },
        );
        add(
            'srv-web01',
            'agent',
            'Supervision',
            'Sofiane',
            'Interne',
            2,
            'Pilote',
            'Paris',
        );
        add(
            'SRV-NPS01',
            'win',
            'Identité',
            'Quentin',
            'Interne',
            4,
            'Général',
            'Siège',
            { channel: 'WSUS' },
        );
        add(
            'bastion',
            'core',
            'Identité',
            'Quentin',
            'Interne',
            4,
            'Limité',
            'Siège',
        );
        return L;
    }
    const finding = (L, a) => L.findings.find((f) => f.host === a.id);
    const evidence = (L, f) =>
        !!f.evidence &&
        f.evidence.valid &&
        f.evidence.revision === asset(L, f.host).revision &&
        L.now - f.evidence.at <= L.settings.fresh;
    const tested = (a) =>
        a.tests.some((t) => t.revision === a.revision && t.pass) && a.healthy;
    const available = (L, a) => a.component !== 'zero' || L.release;
    const repaired = (L, f) => {
        const a = asset(L, f.host);
        return (
            a.active === catalog[f.key].fixed &&
            !a.pending &&
            tested(a) &&
            evidence(L, f)
        );
    };
    const protectedBy = (L, f) =>
        !!f.control && f.control.verified && f.control.until > L.now;
    const waived = (L, f) =>
        !!f.exception &&
        f.exception.approved &&
        f.exception.until > L.now &&
        protectedBy(L, f);
    function status(L, f) {
        if (f.fp && evidence(L, f)) return 'Faux positif';
        if (f.closed != null && repaired(L, f)) return 'Clos';
        if (waived(L, f)) return 'Dérogation';
        if (protectedBy(L, f)) return 'Contenu';
        const a = asset(L, f.host);
        if (a.pending) return 'Activation requise';
        if (a.active === catalog[f.key].fixed) return 'À vérifier';
        return evidence(L, f) ? 'Confirmé' : 'À qualifier';
    }
    const open = (L, f) => !['Clos', 'Faux positif'].includes(status(L, f));
    function risk(L, f) {
        const c = catalog[f.key],
            a = asset(L, f.host),
            factors = [];
        let points = 0;
        function weigh(reason, value) {
            points += value;
            factors.push({ reason, value });
        }
        weigh('Criticité métier ' + a.criticality + '/4', a.criticality * 10);
        weigh(
            'Exposition : ' + a.exposure,
            { Internet: 25, Interne: 10, Isolé: 0 }[a.exposure],
        );
        if (c.cvss != null) weigh(c.plugin?.v4 ? 'Score CVSS v4.0' : 'Score CVSS v3.1', Math.round(2 * c.cvss));
        if (c.epss != null && c.epss * 100 >= L.settings.epss)
            weigh('EPSS au seuil interne ou au-dessus', 10);
        if (c.kev) weigh('Exploitation connue (exercice)', 25);
        if (f.key === 'zero') weigh('Alerte urgente de l’éditeur', 35);
        const priority =
            points >= 90
                ? 'P1'
                : points >= 60
                  ? 'P2'
                  : points >= 35
                    ? 'P3'
                    : 'P4';
        return { points, factors, priority };
    }
    // Gravité Tenable : dérivée du score CVSS v3.1 (réglage par défaut du produit).
    const severities = ['Critique', 'Élevée', 'Moyenne', 'Faible', 'Info'];
    function severity(c) {
        const p = c.plugin || {};
        if (p.cvss3 == null) return p.risk || 'Info';
        return p.cvss3 >= 9 ? 'Critique' : p.cvss3 >= 7 ? 'Élevée' : p.cvss3 >= 4 ? 'Moyenne' : p.cvss3 > 0 ? 'Faible' : 'Info';
    }
    const vprLevel = (v) => v == null ? '—' : v >= 9 ? 'Critique' : v >= 7 ? 'Élevée' : v >= 4 ? 'Moyenne' : 'Faible';
    // Sortie du plugin, au format des contrôles Tenable (local : paquet ; distant : bannière).
    function output(L, f) {
        const a = asset(L, f.host), c = catalog[f.key];
        if (f.key === 'win') {
            if (a.installed === c.fixed && a.active === c.fixed) return 'Le correctif KB9900042 est installé et actif.';
            return [
                'The remote host is missing one of the following rollup KBs :',
                '  - 9900042',
                '',
                '  - C:\\Windows\\system32\\ntoskrnl.exe has not been patched.',
                '    Remote version : ' + a.active,
                '    Should be      : ' + c.fixed,
            ].join('\n');
        }
        if (f.key === 'edge' || f.key === 'zero' || f.signal === 'Bannière') {
            const shown = f.key === 'edge' ? a.active : a.active.split('-')[0];
            return [
                '  Path              : ' + (f.key === 'edge' ? 'https://' + a.ip + ':4443/' : 'tcp/' + ({ agent: '9100', core: '8080', zero: '8443' }[f.key] || '443') + '/www'),
                '  Version source    : bannière (' + (f.key === 'edge' ? 'page de connexion de l’interface de gestion' : 'en-tête HTTP Server') + ')',
                '  Installed version : ' + shown,
                '  Fixed version     : ' + (f.key === 'zero' && !L.release ? 'aucune (correctif non publié)' : c.fixed),
            ].join('\n');
        }
        return [
            'Remote package installed : ' + c.pkg + '_' + a.installed,
            'Should be                : ' + c.pkg + '_' + c.fixed,
        ].join('\n');
    }
    // Résultats ouverts à une date donnée (heure relative), pour la tendance du tableau de bord.
    function openAt(L, h) {
        return L.findings.filter((f) => {
            if (f.detected > h) return false;
            const end = f.closed != null ? f.closed : f.fp?.at;
            return end == null || end > h;
        });
    }
    const priority = (L, f) => f.rating?.priority || risk(L, f).priority;
    const due = (L, f) => f.detected + L.policies[priority(L, f)];
    const overdue = (L, f) => open(L, f) && L.now > due(L, f);
    function scan(L, id, method) {
        const a = asset(L, id),
            f = finding(L, a);
        choice(method, methods);
        const local = method === methods[1];
        let reason = !a.online
            ? 'Actif hors ligne'
            : local && !a.credential
              ? 'Connecteur non autorisé'
              : !local && a.exposure !== 'Internet'
                ? 'Aucune visibilité depuis Internet'
                : '';
        const run = {
            id: 'C' + (L.runs.length + 1),
            at: L.now,
            method,
            host: id,
            success: !reason,
            detail:
                reason ||
                (local
                    ? 'Révision incluse : ' +
                      a.installed +
                      ' · active : ' +
                      a.active
                    : 'Bannière seule · branche ' +
                      catalog[a.component].old.split('-')[0]),
        };
        L.runs.push(run);
        a.scanAt = L.now;
        if (local && !reason) {
            a.authAt = L.now;
            f.evidence = {
                revision: a.revision,
                at: L.now,
                active: a.active,
                installed: a.installed,
                valid: true,
                run: run.id,
            };
            f.signal = 'Inventaire local';
            if (f.closed != null && a.active !== catalog[a.component].fixed) {
                f.archive.push({
                    detected: f.detected,
                    closed: f.closed,
                    ticket: f.ticket,
                });
                f.closed = null;
                f.ticket = null;
                f.detected = L.now;
            }
        }
        log(L, id, method, run.detail);
        return run;
    }
    function edit(L, id, changes) {
        const a = asset(L, id);
        const normalized = {};
        for (const [k, v] of Object.entries(changes)) {
            switch (k) {
                case 'owner':
                    normalized.owner = choice(v, owners);
                    break;
                case 'service':
                    normalized.service = choice(v, services);
                    break;
                case 'exposure':
                    normalized.exposure = choice(v, [
                        'Internet',
                        'Interne',
                        'Isolé',
                    ]);
                    break;
                case 'criticality':
                    normalized.criticality = number(v, 1, 4);
                    break;
                case 'ring':
                    normalized.ring = choice(v, rings);
                    break;
                case 'channel':
                    normalized.channel = choice(v, channels[a.platform]);
                    break;
                case 'online':
                case 'credential':
                case 'hold':
                case 'automatic':
                    normalized[k] = choice(v, [true, false]);
                    break;
                default:
                    throw new Error('Champ non modifiable : ' + k);
            }
        }
        Object.assign(a, normalized);
        if (a.owner) a.source = 'CMDB';
        log(
            L,
            id,
            'Inventaire',
            Object.entries(normalized)
                .map(([k, v]) => k + ' = ' + v)
                .join(' · '),
        );
    }
    function rate(L, id, p, reason) {
        const f = get(L, id);
        f.rating = {
            priority: choice(p, priorities),
            reason: note(reason),
            at: L.now,
        };
        log(L, f.host, 'Arbitrage ' + p, reason);
    }
    function ticket(L, id, owner, reason) {
        const f = get(L, id);
        requireState(open(L, f), 'Ce résultat est déjà soldé.');
        f.ticket = {
            id: 'COR-' + id.slice(1),
            owner: choice(owner, owners),
            reason: note(reason),
            created: f.ticket?.created ?? L.now,
        };
        log(L, f.host, 'Affectation à ' + owner, reason);
    }
    function dismiss(L, id, reason) {
        const f = get(L, id),
            a = asset(L, f.host);
        requireState(
            evidence(L, f) &&
                a.active === catalog[f.key].fixed &&
                !a.pending &&
                a.revision === 0,
            'Le relevé local doit prouver que le correctif était déjà actif avant intervention.',
        );
        requireState(
            String(reason).includes(a.active),
            'Cite la révision complète dans ta justification.',
        );
        f.fp = { at: L.now, reason: note(reason) };
        log(L, a.id, 'Faux positif', reason);
    }
    function control(L, id, type, duration) {
        const f = get(L, id);
        requireState(open(L, f), 'Résultat soldé.');
        f.control = {
            type: choice(type, controls),
            until: L.now + number(duration, 1, 720),
            verified: false,
        };
        if (f.exception) f.exception.approved = false;
        log(L, f.host, 'Mesure compensatoire', type);
    }
    function verify(L, id) {
        const f = get(L, id),
            a = asset(L, f.host);
        requireState(
            f.control && f.control.until > L.now,
            'Mesure absente ou expirée.',
        );
        requireState(
            a.online && a.healthy,
            'Le service légitime ne répond pas.',
        );
        requireState(
            f.key !== 'zero' || f.control.type === 'Fonction désactivée',
            'L’éditeur exige la désactivation du connecteur.',
        );
        f.control.verified = true;
        f.control.tested = L.now;
        log(
            L,
            f.host,
            'Contrôle vérifié',
            'Accès indésirable refusé, parcours autorisé disponible.',
        );
    }
    function exception(L, id, duration, reason) {
        const f = get(L, id);
        requireState(
            f.ticket && protectedBy(L, f),
            'Affecte un ticket et vérifie une mesure active.',
        );
        const until = L.now + number(duration, 1, 336);
        requireState(
            until <= f.control.until,
            'La mesure doit couvrir toute la dérogation.',
        );
        f.exception = {
            until,
            reason: note(reason),
            owner: f.ticket.owner,
            approved: false,
            at: L.now,
        };
        log(L, f.host, 'Demande de dérogation', reason);
    }
    function approve(L, id) {
        const f = get(L, id);
        requireState(
            f.exception &&
                f.exception.until > L.now &&
                protectedBy(L, f) &&
                f.exception.until <= f.control.until,
            'Demande invalide ou mesure insuffisante.',
        );
        requireState(
            f.exception.owner !== 'Karim',
            'Le demandeur et le décideur doivent être distincts.',
        );
        f.exception.approved = true;
        f.exception.by = 'Karim';
        log(L, f.host, 'Accord de Karim', date(f.exception.until));
    }
    function incident(L, id, reason) {
        const f = get(L, id);
        f.incident = {
            at: L.now,
            reason: note(reason),
            preserved: true,
            id: 'IR-' + id,
        };
        log(L, f.host, 'Journaux préservés · astreinte saisie', reason);
    }
    function release(L) {
        requireState(
            get(L, 'R108').incident && protectedBy(L, get(L, 'R108')),
            'Préserve les traces et vérifie le confinement de sync01 avant de simuler le bulletin suivant.',
        );
        L.release = true;
        log(L, 'sync01', 'Bulletin révisé', 'Dépôt signé actualisé');
        asset(L, 'sync01').index = null;
    }
    function prepare(L, id, step) {
        const a = asset(L, id);
        requireState(a.online, 'Équipement hors ligne.');
        choice(step, ['backup', 'integrity', 'standby']);
        requireState(
            a.platform === 'Réseau',
            'Préparation réservée à la paire réseau.',
        );
        a[step] = true;
        log(
            L,
            id,
            'Préparation réseau',
            {
                backup: 'Configuration sauvegardée et restauration testée',
                integrity: 'Signature et matrice de compatibilité validées',
                standby: 'Secours sain, bascule contrôlée',
            }[step],
        );
    }
    function update(L, id) {
        const a = asset(L, id);
        requireState(
            a.platform === 'Linux' && a.online,
            'E: Unable to fetch indexes',
        );
        a.index = L.now;
        log(L, id, 'APT', 'Index signé actualisé');
    }
    function install(L, id) {
        const a = asset(L, id),
            c = catalog[a.component];
        requireState(a.online, 'Machine hors ligne.');
        requireState(!a.hold, 'Mise à jour suspendue.');
        requireState(available(L, a), 'Aucun correctif disponible.');
        if (a.installed === c.fixed) return false;
        if (a.platform === 'Linux')
            requireState(
                a.index != null && L.now - a.index <= 24,
                'E: Run apt-get update first',
            );
        if (a.platform === 'Réseau')
            requireState(
                a.backup && a.integrity && a.standby,
                'Sauvegarde, intégrité et bascule sont obligatoires.',
            );
        a.installed = c.fixed;
        a.pending = true;
        a.revision++;
        log(L, id, 'Installation', c.pkg + ' ' + a.installed);
        return true;
    }
    function activate(L, id, mode = 'boot') {
        const a = asset(L, id),
            c = catalog[a.component];
        requireState(a.online, 'Hôte indisponible.');
        if (mode === 'service')
            requireState(c.reload === 'service', 'Redémarrage complet requis.');
        if (a.pending) {
            a.active = a.installed;
            a.pending = false;
            a.revision++;
        }
        log(
            L,
            id,
            mode === 'boot' ? 'Redémarrage' : 'Relance du service',
            a.active,
        );
    }
    function test(L, id) {
        const a = asset(L, id);
        const pass = a.online && a.healthy && !a.pending;
        a.tests.push({ at: L.now, revision: a.revision, pass });
        log(
            L,
            id,
            'Recette',
            pass ? 'Parcours métier réussi' : 'Échec du parcours métier',
        );
        return pass;
    }
    function close(L, id) {
        const f = get(L, id);
        requireState(f.ticket, 'Ticket absent.');
        requireState(
            repaired(L, f),
            'Version active corrigée, recette réussie et preuve locale fraîche requises.',
        );
        requireState(!f.fp, 'Résultat déjà classé en faux positif.');
        if (f.closed == null) f.closed = L.now;
        f.exception = null;
        f.control = null;
        log(L, f.host, 'Clôture', f.ticket.id);
    }
    function advance(L, hours) {
        const end = L.now + number(hours, 1, 720);
        while (L.now < end) {
            L.now++;
            if (L.now % 24 === 0)
                for (const a of L.assets.filter(
                    (x) =>
                        x.platform === 'Linux' &&
                        x.automatic &&
                        x.online &&
                        !x.hold &&
                        available(L, x),
                )) {
                    update(L, a.id);
                    install(L, a.id);
                }
        }
        log(L, 'Aurora', 'Horloge', date(end));
    }
    function metrics(L, list = L.findings) {
        const count = (fn) => list.filter((f) => fn(L, f)).length;
        const fixed = list.filter((f) => status(L, f) === 'Clos');
        const delays = fixed.map((f) => f.closed - f.detected);
        const covered = count(evidence);
        return {
            total: list.length,
            covered,
            coverage: list.length
                ? Math.round((100 * covered) / list.length)
                : null,
            open: count(open),
            late: count(overdue),
            fixed: fixed.length,
            mttr: fixed.length
                ? Math.round(
                      (10 * delays.reduce((s, n) => s + n, 0)) / fixed.length,
                  ) / 10
                : null,
            exceptions: count(waived),
            contained: count(protectedBy),
            falsePositives: list.filter((f) => status(L, f) === 'Faux positif')
                .length,
            urgent: list.filter((f) => open(L, f) && priority(L, f) === 'P1')
                .length,
        };
    }
    function report(L, title, scope = 'Parc') {
        const list = L.findings.filter(
            (f) => scope === 'Parc' || asset(L, f.host).service === scope,
        );
        requireState(list.length, 'Périmètre vide.');
        const r = {
            id: 'B' + (L.reports.length + 1),
            title: note(title, 4),
            scope,
            at: L.now,
            seq: L.seq,
            metrics: metrics(L, list),
            rows: list.map((f) => ({
                host: f.host,
                id: f.id,
                status: status(L, f),
                priority: priority(L, f),
                deadline: due(L, f),
                version: asset(L, f.host).active,
                proof: evidence(L, f) ? f.evidence.at : null,
                ticket: f.ticket?.id || '',
                closed: f.closed,
            })),
        };
        L.reports.push(r);
        log(L, 'Aurora', 'Rapport figé', r.title);
        return r;
    }
    Object.assign(V, {
        severities,
        severity,
        vprLevel,
        output,
        openAt,
        date,
        clone,
        owners,
        rings,
        priorities,
        policy,
        platforms,
        methods,
        controls,
        services,
        channels,
        requireState,
        choice,
        note,
        number,
        asset,
        get,
        log,
        catalog,
        build,
        finding,
        evidence,
        tested,
        available,
        repaired,
        protectedBy,
        waived,
        status,
        open,
        risk,
        priority,
        due,
        overdue,
        scan,
        edit,
        rate,
        ticket,
        dismiss,
        control,
        verify,
        exception,
        approve,
        incident,
        release,
        prepare,
        update,
        install,
        activate,
        test,
        close,
        advance,
        metrics,
        report,
    });

    function group(L, dimension, list = L.findings) {
        const groups = new Map();
        for (const f of list) {
            const a = asset(L, f.host);
            const key =
                dimension === 'priority'
                    ? priority(L, f)
                    : dimension === 'status'
                      ? status(L, f)
                      : a[dimension] || 'Non affecté';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(f);
        }
        return [...groups].map(([key, rows]) => ({
            key,
            rows,
            metrics: metrics(L, rows),
        }));
    }
    function summary(L, list = L.findings) {
        const ages = [],
            durations = [],
            left = [],
            byRisk = {};
        let onTime = 0,
            unowned = 0,
            missing = 0;
        for (const f of list) {
            const state = status(L, f),
                p = priority(L, f);
            if (state === 'Clos') {
                durations.push(f.closed - f.detected);
                if (f.closed <= due(L, f)) onTime++;
            } else if (open(L, f)) {
                ages.push(L.now - f.detected);
                left.push(due(L, f) - L.now);
                byRisk[p] = (byRisk[p] || 0) + 1;
                if (!f.ticket) unowned++;
                if (!evidence(L, f)) missing++;
            }
        }
        function describe(values) {
            const ordered = [...values].sort((a, b) => a - b);
            const n = ordered.length;
            if (!n)
                return {
                    min: null,
                    max: null,
                    median: null,
                    p90: null,
                    mean: null,
                    count: n,
                };
            return {
                min: ordered[0],
                max: ordered[n - 1],
                median:
                    (ordered[Math.floor((n - 1) / 2)] +
                        ordered[Math.floor(n / 2)]) /
                    2,
                p90: ordered[Math.ceil(0.9 * n) - 1],
                mean:
                    Math.round((10 * ordered.reduce((x, y) => x + y, 0)) / n) /
                    10,
                count: n,
            };
        }
        return {
            ages: describe(ages),
            durations: describe(durations),
            left: describe(left),
            byRisk,
            onTime,
            unowned,
            missing,
            compliance: durations.length
                ? Math.round((onTime * 100) / durations.length)
                : null,
        };
    }
    function filter(L, criteria = {}, list = L.findings) {
        return list.filter((f) => {
            const c = catalog[f.key],
                a = asset(L, f.host);
            for (const [field, value] of Object.entries(criteria)) {
                if (value == null || value === '' || value === '*') continue;
                switch (field) {
                    case 'query': {
                        const corpus = [
                            a.id,
                            a.serial,
                            a.ip,
                            a.owner,
                            a.site,
                            a.service,
                            a.platform,
                            a.channel,
                            c.name,
                            c.pkg,
                            c.ref,
                            c.cwe,
                            c.cpe,
                            c.plugin.id,
                            c.plugin.title,
                            f.id,
                            f.ticket?.id,
                            f.ticket?.owner,
                            f.ticket?.reason,
                        ]
                            .join(' ')
                            .toLocaleLowerCase('fr');
                        if (
                            !value
                                .trim()
                                .toLocaleLowerCase('fr')
                                .split(/\s+/)
                                .every((word) => corpus.includes(word))
                        )
                            return false;
                        break;
                    }
                    case 'priority':
                        if (priority(L, f) !== value) return false;
                        break;
                    case 'severity':
                        if (severity(c) !== value) return false;
                        break;
                    case 'state':
                        if (status(L, f) !== value) return false;
                        break;
                    case 'owner':
                        if ((a.owner || 'Non affecté') !== value) return false;
                        break;
                    case 'time':
                        if (
                            value === 'En retard'
                                ? !overdue(L, f)
                                : value === 'Sous 24 h'
                                  ? !open(L, f) ||
                                    due(L, f) - L.now > 24 ||
                                    overdue(L, f)
                                  : !open(L, f)
                        )
                            return false;
                        break;
                    case 'proof':
                        if (
                            value === 'Fraîche'
                                ? !evidence(L, f)
                                : value === 'Absente'
                                  ? !!f.evidence
                                  : !f.evidence || evidence(L, f)
                        )
                            return false;
                        break;
                    case 'signal':
                        if (
                            value === 'KEV'
                                ? !c.kev
                                : value === 'EPSS'
                                  ? c.epss == null ||
                                    c.epss * 100 < L.settings.epss
                                  : f.key !== 'zero'
                        )
                            return false;
                        break;
                    case 'assigned':
                        if (
                            value === 'Aucun'
                                ? f.ticket
                                : !f.ticket || f.ticket.owner !== value
                        )
                            return false;
                        break;
                    case 'component':
                    case 'ring':
                    case 'service':
                    case 'site':
                    case 'platform':
                    case 'channel':
                    case 'exposure':
                        if (a[field] !== value) return false;
                        break;
                    default:
                        throw new Error('Filtre non reconnu : ' + field);
                }
            }
            return true;
        });
    }
    function saveView(L, title, criteria) {
        filter(L, criteria);
        title = note(title, 3);
        const existing = L.saved.find((x) => x.title === title);
        if (existing) existing.criteria = clone(criteria);
        else
            L.saved.push({
                id: 'V' + (L.seq + 1),
                title,
                criteria: clone(criteria),
            });
        log(L, 'Aurora', 'Vue enregistrée', title);
    }
    function forget(L, id) {
        const view = L.saved.find((v) => v.id === id);
        requireState(view, 'Vue absente.');
        L.saved = L.saved.filter((v) => v.id !== id);
        log(L, 'Aurora', 'Vue supprimée', view.title);
    }
    function watch(L, service, p, owner) {
        choice(service, services);
        choice(p, priorities);
        choice(owner, owners);
        requireState(
            !L.subscriptions.some(
                (s) =>
                    s.service === service &&
                    s.owner === owner &&
                    s.priority === p,
            ),
            'Cet abonnement existe déjà.',
        );
        L.subscriptions.push({
            id: 'S' + (L.seq + 1),
            service,
            priority: p,
            owner,
            at: L.now,
        });
        log(L, 'Aurora', 'Veille locale', service + ' · ' + p + ' · ' + owner);
    }
    function notices(L) {
        return L.subscriptions.flatMap((s) =>
            filter(L, { service: s.service })
                .filter(
                    (f) =>
                        open(L, f) &&
                        priorities.indexOf(priority(L, f)) <=
                            priorities.indexOf(s.priority),
                )
                .map((f) => ({
                    subscription: s.id,
                    owner: s.owner,
                    finding: f.id,
                    service: s.service,
                    priority: priority(L, f),
                    remaining: due(L, f) - L.now,
                })),
        );
    }
    function configure(L, settings) {
        const next = {
            fresh: number(settings.fresh, 1, 720),
            epss: number(settings.epss, 1, 100),
        };
        const limits = {};
        let last = 0;
        for (const p of priorities) {
            limits[p] = number(settings[p], 1, 8760);
            requireState(
                limits[p] > last,
                'Chaque priorité doit disposer d’un délai supérieur à la précédente.',
            );
            last = limits[p];
        }
        const before = metrics(L);
        L.settings = next;
        L.policies = limits;
        const after = metrics(L);
        L.history.push({
            at: L.now,
            before,
            after,
            settings: clone(next),
            policies: clone(limits),
        });
        log(
            L,
            'Aurora',
            'Politique révisée',
            priorities.map((p) => p + ' ' + limits[p] + ' h').join(' · '),
        );
    }
    function preview(L, settings) {
        const copy = clone(L);
        configure(copy, settings);
        return L.findings.map((f) => ({
            id: f.id,
            host: f.host,
            old: priority(L, f),
            next: priority(copy, f),
            deadline: due(copy, f),
            variation: due(copy, f) - due(L, f),
            lost: evidence(L, f) && !evidence(copy, f),
            late: overdue(copy, f),
        }));
    }
    function record(L, id, body) {
        const f = get(L, id);
        const entry = { at: L.now, body: note(body, 3), author: 'Quentin' };
        f.comments.push(entry);
        log(L, f.host, 'Note de suivi', entry.body);
    }
    function plan(L, title, ids, method, delay, period) {
        const hosts = [...new Set(ids.map((id) => asset(L, id).id))];
        requireState(hosts.length, 'Sélectionne au moins un actif.');
        const p = {
            id: 'PL' + (L.plans.length + 1),
            title: note(title, 3),
            hosts,
            method: choice(method, methods),
            next: L.now + number(delay, 1, 720),
            period: number(period, 0, 720),
            active: true,
            history: [],
        };
        requireState(
            p.period === 0 || p.period >= 12,
            'Laisse au moins douze heures entre deux contrôles périodiques.',
        );
        L.plans.push(p);
        log(L, 'Aurora', 'Planification', p.title + ' · ' + date(p.next));
        return p;
    }
    function schedule(L, hours) {
        const end = L.now + number(hours, 1, 720);
        while (L.now < end) {
            const upcoming = L.plans
                .filter((p) => p.active && p.next <= end)
                .sort((a, b) => a.next - b.next)[0];
            if (!upcoming) {
                advance(L, end - L.now);
                break;
            }
            if (upcoming.next > L.now) advance(L, upcoming.next - L.now);
            const runs = upcoming.hosts.map((host) =>
                scan(L, host, upcoming.method),
            );
            upcoming.history.push({
                at: L.now,
                runs: runs.map((r) => r.id),
                good: runs.filter((r) => r.success).length,
            });
            if (upcoming.period) upcoming.next = L.now + upcoming.period;
            else upcoming.active = false;
        }
    }
    function togglePlan(L, id) {
        const p = L.plans.find((x) => x.id === id);
        requireState(p, 'Planification introuvable.');
        p.active = !p.active;
        if (p.active && p.next <= L.now) p.next = L.now + (p.period || 1);
        log(
            L,
            'Aurora',
            p.active ? 'Reprise des contrôles' : 'Suspension des contrôles',
            p.title,
        );
    }
    function wave(L, ring) {
        choice(ring, rings);
        const targets = L.assets.filter(
            (a) => a.ring === ring && a.platform === 'Windows',
        );
        const previous = L.assets.filter(
            (a) =>
                a.platform === 'Windows' &&
                rings.indexOf(a.ring) < rings.indexOf(ring),
        );
        const blockers = [];
        if (!targets.length) blockers.push('Aucun poste dans cet anneau.');
        for (const prior of rings.slice(0, rings.indexOf(ring)))
            if (!previous.some((a) => a.ring === prior))
                blockers.push('Anneau vide : ' + prior);
        for (const a of previous) {
            const f = finding(L, a);
            if (!repaired(L, f))
                blockers.push(
                    a.id + ' · version active, recette ou preuve manquante',
                );
            else if (
                L.now -
                    Math.max(
                        ...a.tests
                            .filter((t) => t.pass && t.revision === a.revision)
                            .map((t) => t.at),
                    ) <
                2
            )
                blockers.push(
                    a.id + ' · observation de deux heures incomplète',
                );
        }
        const pending = targets.filter(
            (a) => a.installed !== catalog.win.fixed,
        );
        for (const a of pending) {
            if (!a.online) blockers.push(a.id + ' · hors ligne');
            if (a.hold) blockers.push(a.id + ' · suspension en cours');
            if (!a.owner) blockers.push(a.id + ' · responsable absent');
        }
        return {
            targets,
            previous,
            blockers,
            pending,
            ready: !blockers.length && pending.length > 0,
        };
    }
    function deploy(L, ring) {
        const check = wave(L, ring);
        requireState(
            check.ready,
            check.blockers.join(' • ') || 'Aucune installation restante.',
        );
        for (const a of check.pending) install(L, a.id);
        log(
            L,
            'Aurora',
            'Déploiement ' + ring,
            check.pending.map((a) => a.id).join(', '),
        );
    }
    function rollback(L, id, reason) {
        const a = asset(L, id),
            c = catalog[a.component],
            f = finding(L, a);
        reason = note(reason);
        requireState(
            a.revision > 0 && a.installed === c.fixed,
            'Aucun changement réversible dans cet exercice.',
        );
        requireState(
            a.platform !== 'Réseau' || a.backup,
            'Sauvegarde absente.',
        );
        if (f.closed != null) {
            f.archive.push({
                detected: f.detected,
                closed: f.closed,
                ticket: f.ticket,
            });
            f.closed = null;
            f.detected = L.now;
            f.ticket = null;
        }
        a.installed = a.active = c.old;
        a.pending = false;
        a.healthy = true;
        a.hold = true;
        a.revision++;
        f.rating = null;
        f.fp = null;
        log(L, id, 'Restauration et suspension', reason);
    }
    function simulateFailure(L, id) {
        const a = asset(L, id);
        requireState(
            a.revision > 0 && !a.pending,
            'Active d’abord la révision à tester.',
        );
        a.healthy = false;
        test(L, id);
        log(L, id, 'Incident de recette', 'Dépendance métier indisponible');
    }
    function reconcile(L, id) {
        const a = asset(L, id);
        requireState(!a.healthy, 'Le service est déjà opérationnel.');
        a.healthy = true;
        a.revision++;
        log(L, id, 'Dépendance rétablie', 'Nouveau contrôle requis');
    }
    function compare(L, id1, id2) {
        const left = L.reports.find((r) => r.id === id1),
            right = L.reports.find((r) => r.id === id2);
        requireState(
            left && right && left.id !== right.id,
            'Choisis deux rapports distincts.',
        );
        requireState(
            left.scope === right.scope,
            'Périmètres différents. Choisis deux bilans de même portée.',
        );
        const ids = [
            ...new Set([...left.rows, ...right.rows].map((r) => r.id)),
        ];
        return {
            left,
            right,
            rows: ids.map((id) => {
                const old = left.rows.find((r) => r.id === id),
                    current = right.rows.find((r) => r.id === id);
                const changes = [];
                if (!old) changes.push('Entrée dans le périmètre');
                else if (!current) changes.push('Sortie du périmètre');
                else
                    for (const [field, label] of Object.entries({
                        status: 'État',
                        priority: 'Priorité',
                        version: 'Version',
                        ticket: 'Ticket',
                        deadline: 'Échéance',
                        proof: 'Contrôle',
                    }))
                        if (old[field] !== current[field]) changes.push(label);
                return { id, old, current, changes };
            }),
        };
    }
    function csv(rows) {
        if (!rows.length) return '';
        const keys = Object.keys(rows[0]);
        function quote(value) {
            let str = String(value ?? '');
            if (/^[=+@\-\t\r]/.test(str)) str = "'" + str;
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return [keys, ...rows.map((row) => keys.map((k) => row[k]))]
            .map((line) => line.map(quote).join(';'))
            .join('\r\n');
    }
    function forecast(L, hours) {
        const copy = clone(L),
            start = metrics(copy);
        schedule(copy, hours);
        const delta = copy.findings.map((f) => {
            const before = get(L, f.id),
                a = asset(copy, f.host),
                old = asset(L, f.host);
            return {
                id: f.id,
                host: f.host,
                before: status(L, before),
                after: status(copy, f),
                late: overdue(copy, f),
                newLate: !overdue(L, before) && overdue(copy, f),
                pending: !old.pending && a.pending,
                expired: protectedBy(L, before) && !protectedBy(copy, f),
                stale: evidence(L, before) && !evidence(copy, f),
            };
        });
        return {
            start,
            end: metrics(copy),
            at: copy.now,
            delta,
            runs: copy.runs.length - L.runs.length,
        };
    }
    Object.assign(V, {
        group,
        summary,
        filter,
        saveView,
        forget,
        watch,
        notices,
        configure,
        preview,
        record,
        plan,
        schedule,
        togglePlan,
        wave,
        deploy,
        rollback,
        simulateFailure,
        reconcile,
        compare,
        csv,
        forecast,
    });

    const audits = [
        {
            code: 'INV-01',
            family: 'Inventaire',
            severity: 'Majeur',
            title: 'Responsabilité du service',
            reason: 'Un actif remonté par un agent peut rester sans équipe de maintenance. Un compte de collecte indique qui observe le poste, pas qui autorise son interruption.',
            action: 'Rapproche le numéro de série du registre du site et désigne un responsable habilité à tester la reprise.',
            route: 'asset',
            check: ({ a }) => !!a.owner && a.source === 'CMDB',
            detail: ({ a }) =>
                a.serial +
                ' · ' +
                a.source +
                ' · ' +
                (a.owner || 'Aucun responsable'),
        },
        {
            code: 'INV-02',
            family: 'Inventaire',
            severity: 'Critique',
            title: 'Criticité des guichets',
            reason: 'Un terminal de billetterie en service le jour du match participe à la continuité des entrées. Le classement bureautique par défaut sous-estime le coût d’une panne.',
            action: 'Valide avec Hugo les postes nécessaires au stade. Classe les équipements de billetterie au niveau 4 pendant la période de vente.',
            route: 'asset',
            applies: ({ a }) => a.service === 'Billetterie',
            check: ({ a }) => a.criticality === 4,
            detail: ({ a }) => a.site + ' · criticité ' + a.criticality + '/4',
        },
        {
            code: 'INV-03',
            family: 'Inventaire',
            severity: 'Majeur',
            title: 'Disponibilité des actifs suivis',
            reason: 'Une machine hors ligne disparaît parfois des rapports de collecte alors qu’elle réintégrera le réseau à la relève. Sa dette reste dans le dénominateur.',
            action: 'Confirme son cycle de vie auprès du site. Dans le laboratoire, simule sa reconnexion puis actualise les preuves.',
            route: 'asset',
            check: ({ a }) => a.online,
            detail: ({ a }) => (a.online ? 'En ligne' : 'Hors ligne'),
        },
        {
            code: 'COL-01',
            family: 'Collecte',
            severity: 'Majeur',
            title: 'Autorisation de lecture locale',
            reason: 'Un contrôle distant peut atteindre la machine sans disposer des droits de lecture du registre ou des métadonnées des paquets.',
            action: 'Rétablis le connecteur d’inventaire en lecture seule et vérifie le résultat du prochain contrôle authentifié.',
            route: 'asset',
            check: ({ a }) => a.credential,
            detail: ({ a }) =>
                a.credential ? 'Connecteur autorisé' : 'Autorisation absente',
        },
        {
            code: 'COL-02',
            family: 'Collecte',
            severity: 'Majeur',
            title: 'Actualité du relevé',
            reason: 'L’heure du dernier passage du collecteur diffère de celle du dernier inventaire réussi. Un nouvel échec ne rajeunit jamais une preuve ancienne.',
            action: 'Planifie un contrôle authentifié à une fréquence compatible avec la fenêtre de fraîcheur et examine les échecs.',
            route: 'asset',
            check: ({ L, f }) => evidence(L, f),
            detail: ({ L, f }) =>
                f.evidence
                    ? 'Âge ' +
                      (L.now - f.evidence.at) +
                      ' h · révision ' +
                      f.evidence.revision
                    : 'Aucune donnée locale',
        },
        {
            code: 'COL-03',
            family: 'Collecte',
            severity: 'Conseil',
            title: 'Visibilité depuis la zone publique',
            reason: 'La vue du collecteur interne et celle du service publié peuvent diverger en présence de plusieurs instances ou d’un frontal.',
            action: 'Consulte la vue externe simulée de cet actif déjà autorisé, puis compare son résultat au relevé local.',
            route: 'asset',
            applies: ({ a }) => a.exposure === 'Internet',
            check: ({ L, a }) =>
                L.runs.some(
                    (r) =>
                        r.host === a.id &&
                        r.success &&
                        r.method === 'Externe' &&
                        L.now - r.at <= L.settings.fresh,
                ),
            detail: ({ L, a }) =>
                L.runs.filter((r) => r.host === a.id && r.method === 'Externe')
                    .length + ' observation(s) externe(s)',
        },
        {
            code: 'COL-04',
            family: 'Collecte',
            severity: 'Conseil',
            title: 'Continuité de la collecte',
            reason: 'Un passage ponctuel ne détectera pas la réinstallation d’une image ancienne le mois prochain. La planification doit respecter la durée de validité locale.',
            action: 'Crée un plan authentifié récurrent et vérifie son prochain passage et sa périodicité.',
            route: 'plans',
            check: ({ L, a }) =>
                L.plans.some(
                    (p) =>
                        p.active &&
                        p.hosts.includes(a.id) &&
                        p.method === 'Authentifié' &&
                        p.period > 0 &&
                        p.period <= L.settings.fresh &&
                        p.next - L.now <= L.settings.fresh,
                ),
            detail: ({ L, a }) =>
                L.plans.filter((p) => p.active && p.hosts.includes(a.id))
                    .length + ' plan(s) actif(s)',
        },
        {
            code: 'RIS-01',
            family: 'Risque',
            severity: 'Critique',
            title: 'Exploitation avérée et exposition',
            reason: 'Un signal d’exploitation sur une ressource publique justifie une décision immédiate. Le niveau numérique seul ne tient pas compte des protections du service.',
            action: 'Documente une priorité P1 ou vérifie la mesure compensatoire qui justifie le déclassement.',
            route: 'result',
            applies: ({ a, c, active }) =>
                active && c.kev && a.exposure === 'Internet',
            check: ({ L, f }) => priority(L, f) === 'P1' || protectedBy(L, f),
            detail: ({ L, f }) => priority(L, f) + ' · ' + status(L, f),
        },
        {
            code: 'RIS-02',
            family: 'Risque',
            severity: 'Majeur',
            title: 'Arbitrage explicite',
            reason: 'Une file triée automatiquement ne garantit pas que le responsable ait examiné la disponibilité et les dépendances avant l’intervention.',
            action: 'Consigne le niveau retenu avec la justification métier et le signal de menace utilisé.',
            route: 'result',
            applies: ({ L, f, active }) =>
                active && risk(L, f).priority === 'P1',
            check: ({ f }) => !!f.rating,
            detail: ({ f }) => f.rating?.reason || 'Calcul automatique seul',
        },
        {
            code: 'RIS-03',
            family: 'Risque',
            severity: 'Critique',
            title: 'Échéance de correction',
            reason: 'Une dérogation autorise temporairement une situation identifiée. Elle ne modifie pas la durée réelle d’exposition et ne réinitialise pas la date de départ.',
            action: 'Escalade le retard, contrôle la protection en place et fais valider la prochaine fenêtre par le métier.',
            route: 'result',
            applies: ({ active }) => active,
            check: ({ L, f }) => !overdue(L, f),
            detail: ({ L, f }) =>
                date(due(L, f)) + ' · ' + (due(L, f) - L.now) + ' h restantes',
        },
        {
            code: 'TIC-01',
            family: 'Suivi',
            severity: 'Majeur',
            title: 'Affectation des résultats confirmés',
            reason: 'Une même faiblesse peut toucher différentes équipes. Le travail de correction doit suivre le couple actif et composant jusqu’à la vérification.',
            action: 'Ouvre un ticket nominatif qui précise le périmètre, le changement attendu et le test métier.',
            route: 'result',
            applies: ({ L, f, active }) =>
                active && (evidence(L, f) || priority(L, f) === 'P1'),
            check: ({ f }) => !!f.ticket,
            detail: ({ f }) =>
                f.ticket ? f.ticket.id + ' · ' + f.ticket.owner : 'Sans ticket',
        },
        {
            code: 'TIC-02',
            family: 'Suivi',
            severity: 'Conseil',
            title: 'Relève documentée',
            reason: 'Une équipe d’astreinte doit distinguer une simple installation d’un redémarrage encore en attente. Un journal technique ne fournit pas toujours la décision attendue.',
            action: 'Ajoute une note de suivi au résultat avec le prochain geste, le contact et le critère de sortie.',
            route: 'result',
            applies: ({ f, active }) => active && !!f.ticket,
            check: ({ f }) => f.comments.length > 0,
            detail: ({ f }) => f.comments.length + ' note(s)',
        },
        {
            code: 'EXC-01',
            family: 'Dérogations',
            severity: 'Critique',
            title: 'Efficacité de la mesure compensatoire',
            reason: 'Une modification déclarée peut laisser une voie non protégée ou bloquer la vente légitime. Le succès doit couvrir les deux conditions.',
            action: 'Lance la vérification de la mesure. Si elle a expiré, redéfinis sa portée et sollicite une nouvelle validation.',
            route: 'result',
            applies: ({ f, active }) => active && !!f.control,
            check: ({ L, f }) => protectedBy(L, f),
            detail: ({ f }) =>
                f.control.type + ' · fin ' + date(f.control.until),
        },
        {
            code: 'EXC-02',
            family: 'Dérogations',
            severity: 'Majeur',
            title: 'Acceptation du risque résiduel',
            reason: 'L’équipe qui rencontre une incompatibilité ne peut engager seule le service métier. L’autorité d’acceptation doit pouvoir refuser la durée demandée.',
            action: 'Soumets le dossier à Karim après vérification de la mesure et assure-toi que la date d’expiration est encore future.',
            route: 'result',
            applies: ({ f, active }) => active && !!f.exception,
            check: ({ L, f }) =>
                waived(L, f) && f.exception.by !== f.exception.owner,
            detail: ({ f }) =>
                f.exception.owner + ' · ' + (f.exception.by || 'En attente'),
        },
        {
            code: 'EXC-03',
            family: 'Dérogations',
            severity: 'Conseil',
            title: 'Anticipation du renouvellement',
            reason: 'Un ticket peut être oublié jusqu’à la levée automatique d’une restriction. Une alerte précoce donne le temps de réserver une fenêtre.',
            action: 'Prépare la correction avant la fin de la dérogation. Toute prolongation doit être réexaminée.',
            route: 'result',
            applies: ({ L, f }) => waived(L, f),
            check: ({ L, f }) => f.exception.until - L.now > 24,
            detail: ({ L, f }) =>
                f.exception.until - L.now + ' h avant expiration',
        },
        {
            code: 'DEP-01',
            family: 'Déploiement',
            severity: 'Majeur',
            title: 'Activation après installation',
            reason: 'Un fichier sur disque ne remplace pas nécessairement le processus déjà en mémoire. Un redémarrage différé prolonge la fenêtre de risque.',
            action: 'Identifie le mode d’activation demandé par le bulletin, active la version puis rejoue la recette et la collecte.',
            route: 'asset',
            applies: ({ a, c }) => a.installed === c.fixed,
            check: ({ a, c }) => !a.pending && a.active === c.fixed,
            detail: ({ a }) => 'Disque ' + a.installed + ' · actif ' + a.active,
        },
        {
            code: 'DEP-02',
            family: 'Déploiement',
            severity: 'Critique',
            title: 'Recette de la révision courante',
            reason: 'Une collecte confirme une version sans prouver que le guichet imprime toujours ses billets ou que la supervision remonte ses mesures.',
            action: 'Exécute le parcours métier décrit sur la fiche. En cas d’échec, suspends le déploiement et organise le rétablissement.',
            route: 'asset',
            applies: ({ a }) => a.revision > 0 && !a.pending,
            check: ({ a }) => tested(a),
            detail: ({ a }) =>
                a.tests.length + ' tentative(s) · révision ' + a.revision,
        },
        {
            code: 'DEP-03',
            family: 'Déploiement',
            severity: 'Conseil',
            title: 'Suspensions de maintenance',
            reason: 'Une suspension évite une nouvelle régression pendant le diagnostic. Sans date de revue, elle peut aussi bloquer les mises à jour suivantes.',
            action: 'Vérifie la compatibilité puis lève la suspension dans la fiche de l’actif ou documente le report.',
            route: 'asset',
            check: ({ a }) => !a.hold,
            detail: ({ a }) =>
                a.hold ? 'Maintenance suspendue' : 'Canal actif',
        },
        {
            code: 'DEP-04',
            family: 'Déploiement',
            severity: 'Majeur',
            title: 'Secours du réseau',
            reason: 'Une image valide peut être incompatible avec un modèle ou une configuration. La sauvegarde seule ne garantit pas la continuité de la caisse.',
            action: 'Teste la restauration, contrôle la signature de l’image et bascule la charge sur le membre de secours.',
            route: 'asset',
            applies: ({ a }) => a.platform === 'Réseau',
            check: ({ a }) => a.backup && a.integrity && a.standby,
            detail: ({ a }) =>
                [a.backup, a.integrity, a.standby].filter(Boolean).length +
                '/3 prérequis',
        },
        {
            code: 'DEP-05',
            family: 'Déploiement',
            severity: 'Conseil',
            title: 'Entretien des paquets',
            reason: 'Les serveurs de collecte bénéficient d’un rattrapage planifié. Les paquets éligibles doivent provenir d’une origine explicitement autorisée.',
            action: 'Pour le collecteur pilote, active le traitement quotidien des mises à jour de sécurité et garde la recette sous contrôle humain.',
            route: 'asset',
            applies: ({ a }) => a.platform === 'Linux' && a.ring === 'Pilote',
            check: ({ a }) => a.automatic && !a.hold,
            detail: ({ a }) =>
                a.automatic ? 'Traitement quotidien' : 'Intervention manuelle',
        },
        {
            code: 'URG-01',
            family: 'Urgence',
            severity: 'Critique',
            title: 'Conservation des éléments d’incident',
            reason: 'Même si le service a été corrigé, une exploitation antérieure demeure possible. L’équipe de réponse doit disposer d’une chronologie exploitable.',
            action: 'Signale le cas à l’astreinte et conserve les journaux du connecteur pour investigation.',
            route: 'result',
            applies: ({ f }) => f.key === 'zero',
            check: ({ f }) => !!f.incident?.preserved,
            detail: ({ f }) => f.incident?.id || 'Aucune saisine',
        },
        {
            code: 'URG-02',
            family: 'Urgence',
            severity: 'Critique',
            title: 'Consigne de l’éditeur',
            reason: 'Avant la livraison du correctif, la protection dépend du retrait de la fonction affectée. Une restriction inadaptée laisse persister le risque.',
            action: 'Désactive la fonction du connecteur et vérifie que le paiement reste disponible pendant la mise en file.',
            route: 'result',
            applies: ({ f, active }) => f.key === 'zero' && active,
            check: ({ L, f }) =>
                protectedBy(L, f) && f.control.type === 'Fonction désactivée',
            detail: ({ f }) => f.control?.type || 'Aucune mesure',
        },
        {
            code: 'PRV-01',
            family: 'Preuves',
            severity: 'Majeur',
            title: 'Faux positif traçable',
            reason: 'Une exclusion durable sur un nom de produit risque de masquer une future régression du paquet. Le motif reste lié à la révision observée.',
            action: 'Renouvelle le relevé et vérifie que la justification cite la révision complète du paquet installé.',
            route: 'result',
            applies: ({ f }) => !!f.fp,
            check: ({ L, f, a }) =>
                evidence(L, f) && f.fp.reason.includes(a.active),
            detail: ({ f }) => f.fp.reason,
        },
        {
            code: 'PRV-02',
            family: 'Preuves',
            severity: 'Majeur',
            title: 'Validité des clôtures',
            reason: 'Une preuve archivée établit la situation à un instant donné. La conformité continue nécessite un relevé valide sur la révision actuelle.',
            action: 'Actualise le contrôle local et rejoue la recette si la configuration a changé depuis le dernier relevé.',
            route: 'result',
            applies: ({ f }) => f.closed != null,
            check: ({ L, f }) => repaired(L, f),
            detail: ({ f }) => 'Clôture initiale ' + date(f.closed),
        },
        {
            code: 'PRV-03',
            family: 'Preuves',
            severity: 'Conseil',
            title: 'Dossier prêt à clôturer',
            reason: 'Une intervention techniquement réussie mais non soldée continue à peser sur la file. Le délai de remédiation inclut la validation finale.',
            action: 'Vérifie le ticket et clos le résultat après rapprochement des preuves.',
            route: 'result',
            applies: ({ L, f }) => repaired(L, f) && !f.fp,
            check: ({ f }) => f.closed != null,
            detail: ({ f }) => f.ticket?.id || 'Aucun dossier',
        },
    ];
    function audit(L, list = L.findings) {
        return audits.map((rule) => {
            const checks = [];
            for (const f of list) {
                const a = asset(L, f.host),
                    c = catalog[f.key];
                const input = { L, a, c, f, active: open(L, f) };
                if (rule.applies && !rule.applies(input)) continue;
                checks.push({
                    id: f.id,
                    host: a.id,
                    pass: !!rule.check(input),
                    detail: rule.detail(input),
                    route:
                        rule.route === 'asset'
                            ? 'asset/' + a.id
                            : rule.route === 'result'
                              ? 'result/' + f.id
                              : rule.route,
                });
            }
            const failures = checks.filter((check) => !check.pass);
            return {
                rule,
                checks,
                failures,
                total: checks.length,
                passed: checks.length - failures.length,
            };
        });
    }
    function dossier(L, id) {
        const f = get(L, id),
            a = asset(L, f.host),
            c = catalog[f.key];
        const controls =
            a.platform === 'Réseau'
                ? [
                      { label: 'Restauration', pass: a.backup },
                      { label: 'Intégrité', pass: a.integrity },
                      { label: 'Bascule', pass: a.standby },
                  ]
                : [];
        const steps = [
            { label: 'Responsable', pass: !!a.owner },
            { label: 'Ticket', pass: !!f.ticket },
            ...controls,
            { label: 'Version disponible', pass: available(L, a) },
            { label: 'Installation', pass: a.installed === c.fixed },
            { label: 'Activation', pass: a.active === c.fixed && !a.pending },
            { label: 'Recette', pass: tested(a) },
            { label: 'Relevé actuel', pass: evidence(L, f) },
            { label: 'Clôture', pass: status(L, f) === 'Clos' },
        ];
        const events = L.ev.filter((e) => e.host === a.id);
        return {
            id,
            ref: c.ref,
            host: a.id,
            serial: a.serial,
            assignee: f.ticket?.owner || a.owner,
            at: date(L.now),
            state: status(L, f),
            priority: priority(L, f),
            deadline: date(due(L, f)),
            score: risk(L, f),
            steps,
            events,
            checks: audit(L, [f])
                .filter((x) => x.failures.length)
                .map((x) => x.rule.code),
            comments: clone(f.comments),
            proof: clone(f.evidence),
            recipe: clone(a.tests),
            ticket: clone(f.ticket),
            decision: clone(f.rating),
            mitigation: clone(f.control),
            waiver: clone(f.exception),
            incident: clone(f.incident),
        };
    }
    function signoff(L, id, owner, comment) {
        const record = dossier(L, id);
        requireState(
            !record.steps.some((s) => !s.pass) && record.state === 'Clos',
            'La chaîne de preuve reste incomplète.',
        );
        requireState(
            choice(owner, owners) !== record.assignee,
            'Un autre membre de l’équipe doit effectuer la revue.',
        );
        const review = {
            id: 'REV' + (L.decisions.length + 1),
            at: L.now,
            owner,
            comment: note(comment),
            record,
        };
        L.decisions.push(review);
        log(L, record.host, 'Revue indépendante', review.id + ' · ' + owner);
        return review;
    }
    Object.assign(V, { audit, audits, dossier, signoff });

    function batch(L, ids, operation, options = {}) {
        const unique = [...new Set(ids)];
        requireState(unique.length, 'Sélection vide.');
        const actions = {
            external: (f) => scan(L, f.host, 'Externe'),
            local: (f) => scan(L, f.host, 'Authentifié'),
            assign: (f) => ticket(L, f.id, options.owner, options.reason),
            classify: (f) => rate(L, f.id, options.priority, options.reason),
            test: (f) => ({
                success: test(L, f.host),
                detail: 'Recette du parcours métier',
            }),
            activate: (f) => {
                const a = asset(L, f.host);
                requireState(a.pending, 'Aucune activation attendue.');
                activate(L, a.id, catalog[f.key].reload);
            },
            close: (f) => close(L, f.id),
            comment: (f) => record(L, f.id, options.reason),
            hold: (f) => edit(L, f.host, { hold: true }),
            resume: (f) => edit(L, f.host, { hold: false }),
        };
        choice(operation, Object.keys(actions));
        const rows = unique.map((id) => {
            const f = get(L, id);
            const before = status(L, f);
            let success = true,
                detail = 'Action terminée';
            try {
                const result = actions[operation](f);
                if (result) {
                    success = result.success;
                    detail = result.detail;
                }
            } catch (e) {
                success = false;
                detail = e.message;
            }
            return {
                id,
                host: f.host,
                before,
                after: status(L, f),
                success,
                detail,
            };
        });
        const summary = {
            at: L.now,
            operation,
            rows,
            passed: rows.filter((r) => r.success).length,
        };
        L.ui.lastBatch = summary;
        log(
            L,
            'Aurora',
            'Traitement groupé',
            operation + ' · ' + summary.passed + '/' + rows.length,
        );
        return summary;
    }
    function queue(L) {
        return L.findings
            .filter((f) => open(L, f))
            .map((f) => {
                const a = asset(L, f.host),
                    c = catalog[f.key],
                    riskLevel = priority(L, f);
                let action = 'Installer la révision validée',
                    route = 'asset/' + a.id;
                if (!a.owner) action = 'Identifier le responsable';
                else if (!a.online) action = 'Vérifier la disponibilité';
                else if (f.key === 'zero' && !f.incident) {
                    action = 'Saisir l’astreinte';
                    route = 'result/' + f.id;
                } else if (!f.ticket && riskLevel === 'P1') {
                    action = 'Affecter en urgence';
                    route = 'result/' + f.id;
                } else if (!available(L, a)) {
                    action = protectedBy(L, f)
                        ? 'Consulter le bulletin révisé'
                        : 'Contenir et vérifier';
                    route = 'result/' + f.id;
                } else if (!a.credential) action = 'Autoriser le connecteur';
                else if (a.pending)
                    action =
                        c.reload === 'boot'
                            ? 'Redémarrer'
                            : 'Relancer le service';
                else if (!evidence(L, f))
                    action = 'Actualiser la preuve locale';
                else if (a.revision === 0 && a.active === c.fixed) {
                    action = 'Justifier le rétroportage';
                    route = 'result/' + f.id;
                } else if (!f.ticket) {
                    action = 'Affecter le dossier';
                    route = 'result/' + f.id;
                } else if (!a.healthy) action = 'Rétablir la dépendance';
                else if (a.active === c.fixed && !tested(a))
                    action = 'Exécuter la recette';
                else if (repaired(L, f)) {
                    action = 'Clore le dossier';
                    route = 'result/' + f.id;
                } else if (a.hold) action = 'Examiner la suspension';
                else if (
                    a.platform === 'Réseau' &&
                    !(a.standby && a.backup && a.integrity)
                )
                    action = 'Préparer le secours';
                else if (a.platform === 'Windows') {
                    action = 'Examiner les anneaux';
                    route = 'rings';
                }
                return {
                    id: f.id,
                    host: a.id,
                    priority: riskLevel,
                    action,
                    route,
                    remaining: due(L, f) - L.now,
                    owner: f.ticket?.owner || a.owner || 'Non affecté',
                };
            })
            .sort(
                (x, y) =>
                    x.priority.localeCompare(y.priority) ||
                    x.remaining - y.remaining,
            );
    }
    Object.assign(V, { batch, queue });
})(typeof window !== 'undefined' ? window : globalThis);
