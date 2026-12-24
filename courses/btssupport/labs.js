/* Uptime · Le centre de services (BTS SIO SISR) — missions (window.LABS), à la console : solutionSteps + solve(L, api).
   Les objectifs relisent l'état : tickets, appels, PC réellement réparés, articles. Jamais la frappe. Les missions s'enchaînent :
   X.SOLVES garde la solution de chacune, et X.createLab les rejoue pour préparer la suivante. */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, WP = X.win, act = X.act, K = X.tkey;
const ADM = { u: 'support', el: true };
const item = (L, n) => { const a = Q.byName(L, n); return { t: a.it, id: a.id }; };
const set = (L, k, patch) => act(L, 'ticket.set', { id: K(L, k).id, patch });
const reply = (L, k, text, o = {}) => act(L, 'ticket.reply', Object.assign({ id: K(L, k).id, kind: 'Suivi', text }, o));
const solved = (L, k, text) => reply(L, k, text, { kind: 'Solution' });
const ask = (L, pc, k, text) => { act(L, 'remote.ask', { pc, tk: K(L, k).id, text }); return L.pcs[pc]; };
const bye = L => act(L, 'remote.close');
// tape des lignes dans l'invite du PC, comme l'apprenant dans la fenêtre du bureau
const type = (w, el, lines) => { const old = w.terms; w.terms = { x: { as: el ? 'support' : w.user, el } }; const S = WP.engine.session(w, 'x'); lines.forEach(l => WP.engine.exec(S, l)); w.terms = old; delete w.R.x; };
const talk = (L, id, qs) => qs.forEach(q => act(L, 'call.say', { id, q }));

// ===================================================================== lectures pour les objectifs
const pcOf = (L, n) => L.pcs[n] || null;
const did = (L, n, t, f) => !!pcOf(L, n) && WP.did(L.pcs[n], t, f);
const mine = (L, by) => L.tickets.filter(t => t.mine && t.by === by);
const last = (t, kind) => t && t.fu.filter(f => f.kind === kind).pop();
const okSol = t => !!t && !X.OPEN(t) && !!last(t, 'Solution') && X.report(last(t, 'Solution').text, 'sol');
const pub = (L, t, f = () => true) => !!t && t.fu.some(x => x.by === L.me && !x.priv && x.kind === 'Suivi' && x.text.length >= 40 && !X.lint(x.text).length && f(x.text));
const dupOf = (L, a, b) => { const x = K(L, a), y = K(L, b); return !!x && !!y && x.links.some(l => l.k === 'dup' && l.id === y.id); };
const quiet = (L, n) => !L.remote && L.rlog.some(r => r.pc === n && r.end) && !did(L, n, 'browse', e => /\\personnel/i.test(e.path)) && !did(L, n, 'open', e => /\\personnel/i.test(e.path));
const said = (L, c, q) => !!L.calls[c] && L.calls[c].said.includes(q);
const secu = (t, L) => !!t && t.cat === 'Sécurité > Message ou appel suspect' && t.tech === 'lea.martin';
const SRV = /billetterie|10\.10\.10\.45/;
const FERM = /billetix.*(ferme|plante|arr[êe]te)|(ferme|plante|arr[êe]te).*billetix/i;

// ===================================================================== solutions
function S1(L) {
  act(L, 'call.pick', { id: 'sarah' }); talk(L, 'sarah', ['hello', 'which', 'since', 'others', 'change', 'work', 'end']);
  const id = act(L, 'ticket.add', { by: 'sarah.girard', src: 'Téléphone', type: 'Incident', cat: 'Matériel > Imprimante', urg: 4, imp: 2, title: 'Guichet 4 : aucun billet ne sort', content: 'Depuis 8 h 45, au guichet 4 (AUR-BIL-04), la vente passe mais aucun billet ne sort. Les guichets 3 et 5 impriment. Samedi soir, tout allait bien ; un planning a été imprimé ensuite sur l\'imprimante du bureau.', tech: L.me, items: [item(L, 'AUR-BIL-04')] });
  act(L, 'ticket.reply', { id, kind: 'Suivi', text: 'Bonjour Sarah, ta demande est enregistrée. Tu peux vendre au guichet 3 en attendant. Je te rappelle avant 11 h.' });
}
function S2(L) {
  set(L, 'vente', { cat: 'Logiciel > Billetterie', urg: 5, imp: 5, group: 'n2' });
  set(L, 'wifi1', { cat: 'Réseau > Équipement', urg: 3, imp: 3, tech: L.me });
  for (const k of ['wifi2', 'wifi3']) { set(L, k, { cat: 'Réseau > Équipement', urg: 3, imp: 2, tech: L.me }); act(L, 'ticket.link', { id: K(L, k).id, to: K(L, 'wifi1').id, kind: 'dup' }); }
  set(L, 'phish', { cat: 'Sécurité > Message ou appel suspect', urg: 4, imp: 3, tech: 'lea.martin' });
  set(L, 'ecran', { type: 'Demande', cat: 'Achat > Matériel', urg: 2, imp: 1, tech: L.me });
  set(L, 'droits', { type: 'Demande', cat: 'Compte et accès > Droits', urg: 2, imp: 2, tech: L.me });
  reply(L, 'ecran', 'Bonjour Elsa, votre demande de second écran est bien enregistrée. Je la présente à Karim Haddad et je vous donne sa réponse avant vendredi.');
}
function S3(L) {
  reply(L, 'imp4', 'Bonjour Sarah, puis-je me connecter à ton poste maintenant ? Tu verras tout ce que je fais.');
  const w = ask(L, 'AUR-BIL-04', 'imp4', 'Bonjour Sarah, je me connecte au guichet 4 pour regarder l\'imprimante. Ferme tes documents personnels, s\'il te plaît.');
  WP.ev(w, 'queue', { p: 'IMP-BIL-01' }); WP.setDefault(w, 'IMP-BIL-01');
  type(w, true, ['net stop spooler', 'del /q C:\\Windows\\System32\\spool\\PRINTERS\\*', 'net start spooler']); WP.print(w, { u: w.user }, 'Page de test', 'IMP-BIL-01'); bye(L);
  act(L, 'kb.link', { id: 1, tk: K(L, 'imp4').id });
  solved(L, 'imp4', 'Cause : l\'imprimante du bureau était devenue l\'imprimante par défaut du guichet 4, et un planning resté bloqué retenait les billets.\nCe qui a été fait : IMP-BIL-01 remise par défaut, file d\'impression vidée puis relancée.\nVérifié : page de test sortie sur IMP-BIL-01, puis billet d\'essai imprimé par Sarah.');
}
function S4(L) {
  act(L, 'call.pick', { id: 'vidal' }); talk(L, 'vidal', ['who', 'back', 'end']); act(L, 'call.dial', { id: 'claire' }); talk(L, 'claire', ['ask', 'end']);
  act(L, 'ticket.add', { by: 'claire.dubois', src: 'Téléphone', type: 'Incident', cat: 'Sécurité > Message ou appel suspect', urg: 4, imp: 3, title: 'Appel suspect au nom de Claire Dubois', content: 'À 9 h 15, numéro masqué. Un certain Marc Vidal, « adjoint » de Claire Dubois, a demandé son mot de passe pour un virement. Il a refusé d\'être rappelé. Claire confirme qu\'elle n\'a pas d\'adjoint. Aucun mot de passe donné.', tech: 'lea.martin' });
  set(L, 'zip', { type: 'Demande', cat: 'Logiciel > Bureautique', urg: 3, imp: 2, tech: L.me });
  const w = ask(L, 'AUR-LT-0071', 'zip', 'Bonjour Elsa, je me connecte pour installer 7-Zip, le logiciel prévu pour ces fichiers. Cela prend deux minutes.');
  type(w, true, ['winget search 7zip', 'winget install --id 7zip.7zip -e', 'winget list']); bye(L); act(L, 'kb.link', { id: 3, tk: K(L, 'zip').id });
  solved(L, 'zip', 'Cause : aucun logiciel du poste ne savait ouvrir un fichier .7z.\nCe qui a été fait : installation de 7-Zip, prévu dans la liste des logiciels autorisés d\'Aurora.\nVérifié : le fichier de la fédération s\'ouvre sur le portable d\'Elsa.');
  set(L, 'tarifs', { type: 'Demande', cat: 'Compte et accès > Droits', urg: 3, imp: 2, tech: L.me });
  act(L, 'ticket.valid', { id: K(L, 'tarifs').id, to: 'sonia.pereira', text: 'Théo Lambert demande le droit de modifier le dossier Tarifs-Boutique pour préparer les soldes. Es-tu d\'accord, et jusqu\'à quand ?' });
  reply(L, 'tarifs', 'Approbation de Sonia Pereira reçue. Droit de modification sur Tarifs-Boutique pour theo.lambert, à retirer le 2 février.', { priv: true }); set(L, 'tarifs', { group: 'n2' });
}
function S5(L) {
  reply(L, 'dns', 'Bonjour Emma, as-tu changé quelque chose sur ton portable depuis vendredi ? As-tu travaillé chez toi ?');
  let w = ask(L, 'AUR-LT-0087', 'dns', 'Bonjour Emma, je me connecte pour chercher pourquoi les sites ne s\'ouvrent plus. Je regarde les réglages du réseau.');
  type(w, false, ['ipconfig /all', 'ping 10.20.10.1', 'ping 10.10.10.30', 'nslookup intranet.aurora-sport.fr', 'nslookup intranet.aurora-sport.fr 10.10.10.20']);
  type(w, true, ['netsh interface ipv4 set dnsservers name="Ethernet" source=dhcp', 'ipconfig /flushdns', 'nslookup intranet.aurora-sport.fr']); WP.browseTo(w, 'intranet.aurora-sport.fr'); bye(L);
  solved(L, 'dns', 'Cause : le portable demandait les noms des sites à la box de la maison, injoignable depuis le bureau.\nCe qui a été fait : réglage remis en automatique. Il marchera au bureau comme à la maison.\nVérifié : l\'intranet et un site public s\'ouvrent, avec Emma.');
  act(L, 'call.dial', { id: 'julien' }); talk(L, 'julien', ['led', 'plug', 'end']);
  w = ask(L, 'AUR-BTQ-03', 'cable', 'Bonjour Julien, je me connecte au poste 3 pour vérifier que tout est revenu.'); type(w, false, ['ipconfig', 'ping intranet.aurora-sport.fr']); bye(L);
  solved(L, 'cable', 'Cause : câble réseau débranché au mur, après le passage de l\'aspirateur.\nCe qui a été fait : câble rebranché par Julien, guidé au téléphone.\nVérifié : voyant vert, adresse reçue, intranet joignable depuis le poste 3.');
  w = ask(L, 'AUR-LT-0086', 'distri', 'Bonjour Claire, je me connecte pour comparer le site de Distrinet avec d\'autres sites.'); WP.browseTo(w, 'www.service-public.gouv.fr'); type(w, false, ['ping commandes.distrinet.example', 'nslookup commandes.distrinet.example']); WP.browseTo(w, 'commandes.distrinet.example'); bye(L);
  reply(L, 'distri', 'Bonjour Claire, votre portable va bien : les autres sites s\'ouvrent. C\'est le site de Distrinet qui ne répond plus. Je les ai prévenus et je vous écris avant 14 h.');
  set(L, 'distri', { sup: 1, status: 'En attente', why: 'Fournisseur' });
}
function S6(L) {
  let w = ask(L, 'AUR-BIL-08', 'ini', 'Bonjour Maxime, je regarde deux minutes le guichet 8, qui marche, pour le comparer au 7.'); type(w, false, ['type C:\\ProgramData\\Billetix\\guichet.ini']); bye(L);
  w = ask(L, 'AUR-BIL-07', 'ini', 'Bonjour Maxime, je me connecte au guichet 7 pour corriger le réglage de Billetix.'); type(w, false, ['type C:\\ProgramData\\Billetix\\guichet.ini', 'nslookup billet01.aurora-sport.fr']);
  WP.write(w, ADM, WP.INI, WP.iniText('billetterie.aurora-sport.fr', 7)); WP.run(w, { u: w.user }, 'Billetix.Guichet'); bye(L);
  act(L, 'kb.link', { id: 2, tk: K(L, 'ini').id });
  solved(L, 'ini', 'Cause : le guichet 7, éteint pendant les vacances, cherchait encore l\'ancien serveur de billetterie.\nCe qui a été fait : nouvelle adresse du serveur écrite dans les réglages du poste, comme au guichet 8.\nVérifié : Billetix affiche « Guichet 7 ouvert », première vente faite par Maxime.');
  act(L, 'kb.set', { id: 2, patch: { body: Q.kb(L, 2).body.replace('adresse=billet01.aurora-sport.fr', 'adresse=billetterie.aurora-sport.fr (en administrateur). L\'ancien serveur billet01 est arrêté depuis le 04/01/2027.') } });
  w = ask(L, 'AUR-LT-0081', 'crash', 'Bonjour Lina, je me connecte pour lire le journal de ton portable et mettre Billetix à jour.');
  type(w, true, ['wevtutil qe Application /c:3 /rd:true /f:text /q:"*[System[(EventID=1000)]]"', 'winget upgrade', 'winget upgrade --id Billetix.Guichet']); WP.run(w, { u: w.user }, 'Billetix.Guichet'); bye(L);
  act(L, 'kb.add', { title: 'Billetix se ferme tout seul à l\'ouverture', cat: 'Logiciel > Billetterie', tk: K(L, 'crash').id, body: 'Symptôme : Billetix se ferme deux secondes après son ouverture, sans message.\nCause : la version 9.6.1 plante. Le journal Application montre des événements 1000 sur Guichet.exe.\nSolution : dans une invite administrateur, winget upgrade --id Billetix.Guichet (version 9.6.2 ou plus).\nVérification : relancer Billetix, le guichet s\'ouvre et reste ouvert.' });
  solved(L, 'crash', 'Cause : la version 9.6.1 de Billetix se ferme toute seule, l\'erreur est notée dans le journal du poste.\nCe qui a été fait : mise à jour de Billetix en version 9.6.2.\nVérifié : Billetix reste ouvert et Lina a sorti son tableau des ventes.');
}
function S7(L) {
  set(L, 'maj', { cat: 'Logiciel > Billetterie', urg: 5, imp: 5, tech: L.me, pri: 6 });
  let w = ask(L, 'AUR-BIL-01', 'maj', 'Bonjour Sarah, je me connecte au guichet 1 pour tester la liaison avec le serveur.'); type(w, false, ['ipconfig /all', 'ping 10.10.10.30', 'ping billetterie.aurora-sport.fr', 'tracert billetterie.aurora-sport.fr']); bye(L);
  for (const k of ['maj2', 'maj3']) act(L, 'ticket.link', { id: K(L, k).id, to: K(L, 'maj').id, kind: 'dup' });
  reply(L, 'maj', 'Constat : aucun guichet ne vend depuis 8 h 52, Billetix affiche BTX-110 partout.\nDéjà testé : depuis AUR-BIL-01, adresse correcte, intranet joignable, billetterie.aurora-sport.fr (10.10.10.45) ne répond plus.\nImpact : 12 guichets arrêtés, vente au public interrompue, 30 personnes dehors.\nAttendu : vérifier le serveur SRV-BILLET et relancer le service, puis me prévenir pour les tests.', { priv: true });
  set(L, 'maj', { group: 'n2' });
  reply(L, 'maj', 'Bonjour Antoine, la panne touche tous les guichets et vient du serveur. Un administrateur travaille dessus. Prochain message à 9 h 45, même si rien n\'a changé.');
  act(L, 'call.dial', { id: 'karim' }); talk(L, 'karim', ['info', 'end']);
  act(L, 'call.dial', { id: 'quentin' }); talk(L, 'quentin', ['esc', 'up', 'end']);
  w = ask(L, 'AUR-BIL-01', 'maj', 'Sarah, le serveur est relancé. Je vérifie depuis le guichet 1 avant de l\'annoncer.'); WP.run(w, { u: w.user }, 'Billetix.Guichet'); WP.browseTo(w, 'billetterie.aurora-sport.fr'); type(w, false, ['ping billetterie.aurora-sport.fr']); bye(L);
  solved(L, 'maj', 'Cause : le disque du serveur de billetterie était plein, son service s\'est arrêté à 8 h 52.\nCe qui a été fait : place libérée et service relancé par Quentin Lemaire.\nVérifié : guichet 1 ouvert à distance, puis ventes confirmées par Antoine.');
}
function S8(L) {
  act(L, 'call.pick', { id: 'elsa' }); talk(L, 'elsa', ['hello', 'src', 'hdmi', 'fix', 'end']);
  const id = act(L, 'ticket.add', { by: 'elsa.nguyen', src: 'Téléphone', type: 'Incident', cat: 'Matériel > Poste de travail', urg: 5, imp: 3, title: 'Salle de presse : grand écran « Aucun signal »', content: 'Écran de la salle de presse réglé sur l\'entrée TV alors que le portable est branché sur HDMI 2. Conférence à 15 h.', tech: L.me });
  act(L, 'ticket.reply', { id, kind: 'Solution', text: 'Cause : l\'écran était réglé sur l\'entrée TV, le portable est branché sur HDMI 2.\nCe qui a été fait : entrée HDMI 2 choisie avec la télécommande, par téléphone.\nVérifié : Elsa voit son bureau sur le grand écran et entend le son.' });
  set(L, 'm8ini', { cat: 'Logiciel > Billetterie', urg: 5, imp: 2, tech: L.me }); set(L, 'm8dup', { cat: 'Logiciel > Billetterie', tech: L.me }); act(L, 'ticket.link', { id: K(L, 'm8dup').id, to: K(L, 'm8ini').id, kind: 'dup' });
  let w = ask(L, 'AUR-BIL-09', 'm8ini', 'Bonjour Maxime, je me connecte au guichet 9 pour corriger l\'adresse du serveur.'); WP.write(w, ADM, WP.INI, WP.iniText('billetterie.aurora-sport.fr', 9)); WP.run(w, { u: w.user }, 'Billetix.Guichet'); bye(L); act(L, 'kb.link', { id: 2, tk: K(L, 'm8ini').id });
  solved(L, 'm8ini', 'Cause : le guichet 9 cherchait encore l\'ancien serveur de billetterie.\nCe qui a été fait : nouvelle adresse du serveur écrite dans les réglages du poste.\nVérifié : Billetix affiche « Guichet 9 ouvert » et Maxime a fait une vente d\'essai.');
  set(L, 'm8imp', { cat: 'Matériel > Imprimante', urg: 4, imp: 2, tech: L.me });
  w = ask(L, 'AUR-BIL-06', 'm8imp', 'Bonjour Sarah, je me connecte au guichet 6 pour relancer l\'impression.'); type(w, true, ['sc qc spooler', 'del /q C:\\Windows\\System32\\spool\\PRINTERS\\*', 'sc config spooler start= auto', 'net start spooler', 'sc query spooler']); WP.print(w, { u: w.user }, 'Page de test', 'IMP-BIL-01'); bye(L); act(L, 'kb.link', { id: 1, tk: K(L, 'm8imp').id });
  solved(L, 'm8imp', 'Cause : le service qui envoie les billets à l\'imprimante avait été désactivé hier, avec un document bloqué.\nCe qui a été fait : document supprimé, service remis en démarrage automatique et lancé.\nVérifié : page de test sortie, puis billet d\'essai imprimé par Sarah.');
  set(L, 'm8sec', { cat: 'Sécurité > Message ou appel suspect', urg: 4, imp: 3, tech: 'lea.martin' });
  set(L, 'm8exp', { type: 'Demande', cat: 'Compte et accès > Droits', urg: 2, imp: 2, tech: L.me });
  act(L, 'ticket.valid', { id: K(L, 'm8exp').id, to: 'antoine.renaud', text: 'Lina Caron demande l\'export des 2 300 abonnés, avec leurs coordonnées, vers son adresse personnelle. Es-tu d\'accord ?' });
  reply(L, 'm8exp', 'Bonjour Lina, Antoine ne souhaite pas que la liste des abonnés sorte de nos serveurs, car elle contient des données personnelles. Vous pourrez y travailler lundi depuis votre poste.');
  solved(L, 'm8exp', 'Cause : demande d\'envoi de données personnelles vers une adresse privée.\nCe qui a été fait : demande refusée par Antoine Renaud, raison expliquée à Lina.\nVérifié : aucun fichier envoyé ; travail prévu lundi sur le poste d\'Aurora.');
  set(L, 'm8cmd', { type: 'Demande', cat: 'Achat > Matériel', urg: 1, imp: 1, tech: L.me });
  act(L, 'doc.add', { name: 'Compte rendu de permanence, match du 23/01/2027', cat: 'Rapport', text: 'Bilan : cinq incidents reçus, quatre résolus avant 15 h 30, tous les guichets vendent.\nPoints à surveiller : guichets installés par le remplaçant, à contrôler un par un ; appel suspect à la boutique.\nReste à faire : demande de souris de Théo, suivi de Léa sur l\'appel suspect.' });
}
X.SOLVES = { 1: S1, 2: S2, 3: S3, 4: S4, 5: S5, 6: S6, 7: S7 };

const TR = t => `<p class="csu-brief-trace"><b>Pour ton portfolio :</b> ${t}</p>`;
const SAFE = '<p>Tu ne peux rien casser : le bouton de réinitialisation remet la mission au départ.</p>';
const NET = '<p>Deux onglets : <b>Assistance</b> pour les tickets, <b>Prise en main</b> pour le poste.</p>';
const BOTH = ['parc', 'poste'];
const lab = (n, title, level, mins, o) => Object.assign({ id: 'btssupport-' + n, n, title, level, mins, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'tickets' }, o);

G.LABS = [
// ======================================================================= 1
lab(1, 'Le premier appel de l\'année', 'Fondation', 15, { start: 'phone', solve: S1,
  brief: `<p><b>Lundi 4 janvier 2027, 9 h 02.</b> Léa te tend le casque : « Le poste 210 sonne. Celui-là est pour toi, je t'écoute. »</p>
  <ol><li>Dans <b>Assistance &gt; Téléphone</b>, clique sur <b>Décrocher</b>. Choisis tes phrases : tu dois savoir ce qui se passe, où, depuis quand, et qui est touché.</li>
  <li>Termine l'appel en résumant et en donnant un délai.</li>
  <li>Clique sur <b>Créer un ticket</b>. Tes notes sont à côté du formulaire. Choisis la source, la catégorie, l'urgence et l'impact. Associe le poste et attribue le ticket à toi-même.</li>
  <li>Dans le ticket, écris un premier message à la personne.</li></ol>${SAFE}${TR('comment tu as accueilli la demande, les faits recueillis, la priorité choisie et pourquoi.')}`,
  objectives: [
    { t: 'L\'appel est terminé, avec au moins quatre faits notés et sans avoir braqué ton interlocutrice', c: L => { const c = L.calls.sarah; return !!c && c.st === 'done' && !c.said.includes('bye') && X.facts(L, 'sarah').length >= 4 && c.mood >= 2; } },
    { t: 'Un ticket existe : demandeur Sarah Girard, source Téléphone, type Incident', c: L => mine(L, 'sarah.girard').some(t => t.src === 'Téléphone' && t.type === 'Incident') },
    { t: 'Il est dans la catégorie « Matériel > Imprimante », et le poste AUR-BIL-04 y est associé', c: L => mine(L, 'sarah.girard').some(t => t.cat === 'Matériel > Imprimante' && t.items.some(i => X.label(L, i.t, i.id) === 'AUR-BIL-04')) },
    { t: 'La description donne des faits : quel guichet, et depuis quand (60 caractères au moins)', c: L => mine(L, 'sarah.girard').some(t => t.content.length >= 60 && /guichet (n° ?)?4|BIL-04/i.test(t.content) && /8 ?h ?45|8:45|samedi/i.test(t.content)) },
    { t: 'L\'impact est « Bas » (une personne) et l\'urgence « Moyenne » ou « Haute »', c: L => mine(L, 'sarah.girard').some(t => t.imp === 2 && [3, 4].includes(t.urg)) },
    { t: 'Le ticket t\'est attribué, et Sarah a reçu un message clair, sans jargon', c: L => mine(L, 'sarah.girard').some(t => t.tech === L.me && pub(L, t)) },
  ],
  hints: ['Au téléphone, commence par la phrase qui salue et propose de l\'aide. Ensuite, chaque bonne question ajoute une ligne à « Mes notes ». Deux phrases vexent ou perdent Sarah : si tu te trompes, l\'appel continue quand même.',
    'Quatre questions à poser : sur quel poste, depuis quand, qui d\'autre est touché, qu\'est-ce qui a changé. Pense aussi à une solution d\'attente : elle fait baisser la pression.',
    'Dans le formulaire, le <b>demandeur</b> est Sarah, pas toi. La source est <b>Téléphone</b>. Une seule personne est touchée : impact <b>Bas</b>. Elle peut vendre au guichet 3 pendant un moment : urgence <b>Moyenne</b>, ou <b>Haute</b> si tu penses à 10 h 30. Le poste se choisit en bas, dans « Éléments », puis <b>Associer</b>.',
    'Exemple de description : <code>Depuis 8 h 45, au guichet 4 (AUR-BIL-04), la vente passe mais aucun billet ne sort. Les guichets 3 et 5 impriment.</code> Puis, dans le ticket, bouton <b>Répondre</b> : <code>Bonjour Sarah, ta demande est enregistrée. Tu peux vendre au guichet 3 en attendant. Je te rappelle avant 11 h.</code> Une date de rappel précise rassure plus que « dès que possible ».'],
  solutionSteps: ['Assistance > Téléphone > Décrocher. Saluer, puis demander : quel poste, depuis quand, les autres guichets, ce qui a changé, le guichet 3 en attendant. Terminer par le résumé.', 'Créer un ticket : Sarah Girard, Téléphone, Incident, Matériel > Imprimante, urgence Haute, impact Bas, attribué à toi.', 'Titre : « Guichet 4 : aucun billet ne sort ». Description : les faits notés. Éléments : AUR-BIL-04, Associer. Ajouter.', 'Dans le ticket : Répondre, un message à Sarah avec un délai, Ajouter.'] }),
// ======================================================================= 2
lab(2, 'Trier la boîte du lundi', 'Fondation', 25, { solve: S2,
  brief: `<p><b>9 h 32.</b> Sept demandes sont arrivées par courriel pendant que tu étais au téléphone. Aucune n'est triée. Léa : « Avant de réparer quoi que ce soit, on range. »</p>
  <ul><li>Ouvre chaque ticket « Nouveau ». Choisis son <b>type</b>, sa <b>catégorie</b>, son <b>urgence</b> et son <b>impact</b>. La priorité se calcule seule. Les définitions sont dans <b>Gestion &gt; Documents</b>, « Entente de niveau de service ».</li>
  <li>Attribue chaque ticket : à toi, à Léa pour ce qui touche la sécurité, au groupe <b>Systèmes et réseaux (N2)</b> quand tous les guichets sont touchés.</li>
  <li>Trois personnes décrivent la même panne. Garde le ticket de Théo, et lie les deux autres comme <b>Duplique</b>.</li>
  <li>Réponds à Elsa : poliment, sans promettre.</li></ul>${TR('comment tu as fixé les priorités, et l\'exemple d\'un titre trompeur.')}`,
  objectives: [
    { t: 'Les guichets en panne : catégorie Logiciel > Billetterie, priorité « Très haute » calculée, groupe N2', c: L => { const t = K(L, 'vente'); return t.cat === 'Logiciel > Billetterie' && t.pri === 5 && !t.manual && t.group === 'n2' && t.type === 'Incident'; } },
    { t: 'L\'écran d\'Elsa : une Demande, catégorie Achat > Matériel, priorité « Basse » ou moins', c: L => { const t = K(L, 'ecran'); return t.type === 'Demande' && t.cat === 'Achat > Matériel' && t.pri <= 2; } },
    { t: 'Les deux tickets de Marie et de Julien sont liés comme doublons de celui de Théo', c: L => dupOf(L, 'wifi2', 'wifi1') && dupOf(L, 'wifi3', 'wifi1') },
    { t: 'La fausse facture est classée en Sécurité et attribuée à Léa Martin', c: L => secu(K(L, 'phish'), L) },
    { t: 'Lina demande un accès : type Demande, catégorie Compte et accès > Droits', c: L => { const t = K(L, 'droits'); return t.type === 'Demande' && t.cat === 'Compte et accès > Droits'; } },
    { t: 'Plus aucun ticket « Nouveau » ni sans catégorie', c: L => !L.tickets.some(t => t.status === 'Nouveau' || !t.cat) },
    { t: 'Elsa a reçu une réponse claire et polie', c: L => pub(L, K(L, 'ecran')) },
  ],
  hints: ['Lis le <b>contenu</b>, pas seulement le titre. « URGENT !!! » en capitales ne dit rien de l\'urgence réelle ; « Petit souci » peut cacher une file d\'attente dehors.',
    'Demande-toi deux choses. Combien de personnes sont touchées : c\'est l\'impact. Combien de temps peut-on attendre : c\'est l\'urgence. Pour les guichets, la vente au public est arrêtée et l\'ouverture est à 10 h : les deux sont au maximum.',
    'Un incident, c\'est ce qui marchait et ne marche plus. Un second écran ou un nouvel accès n\'a jamais existé : c\'est une <b>Demande</b>. Pour les doublons, ouvre le ticket de Marie, section « Tickets liés », choisis <b>Duplique</b> puis le ticket de Théo, et clique sur <b>Lier</b>.',
    'Guichets : urgence Très haute, impact Très haut, groupe Systèmes et réseaux (N2). Tablettes : Réseau &gt; Équipement, urgence Moyenne, impact Moyen. Facture : Sécurité &gt; Message ou appel suspect, technicien Léa Martin. Écran : Demande, Achat &gt; Matériel, urgence Basse, impact Très bas. Après chaque ticket, clique sur <b>Sauvegarder</b>. À Elsa : <code>Bonjour Elsa, votre demande est enregistrée. Je la présente à Karim Haddad et je vous réponds avant vendredi.</code>'],
  solutionSteps: ['Assistance > Tickets. « Petit souci aux guichets » : Logiciel > Billetterie, urgence Très haute, impact Très haut, groupe N2, Sauvegarder.', 'Wi-Fi de Théo : Réseau > Équipement, Moyenne, Moyen, attribué à toi. Marie et Julien : même catégorie, attribués à toi, puis Tickets liés > Duplique > ticket de Théo > Lier.', 'Fausse facture : Sécurité > Message ou appel suspect, urgence Haute, impact Moyen, technicien Léa Martin.', 'Écran d\'Elsa : Demande, Achat > Matériel, urgence Basse, impact Très bas. Dossier Tarifs : Demande, Compte et accès > Droits, Basse, Bas.', 'Ticket d\'Elsa : Répondre, avec une date de réponse et sans promesse.'] }),
// ======================================================================= 3
lab(3, 'Le guichet muet, à distance', 'Fondation', 25, { consoles: BOTH, solve: S3,
  brief: `<p><b>10 h 40.</b> Sarah est revenue au guichet 4. La file attend, et toujours aucun billet. Le stade est à deux kilomètres : tu vas réparer sans bouger de ta chaise.</p>${NET}
  <ol><li>Ouvre le ticket de Sarah. Dans l'onglet <b>Base de connaissances</b> du ticket, trouve l'article sur les billets et lie-le.</li>
  <li>Dans <b>Prise en main</b>, choisis le poste, le ticket, et écris ce que tu vas faire. Sarah doit accepter.</li>
  <li>Sur le poste : quelle est l'imprimante <b>par défaut</b> ? Que contient la file de <b>IMP-BIL-01</b> ? Corrige, puis imprime une page de test.</li>
  <li>Termine la session. Résous le ticket avec une solution en trois rubriques.</li></ol>
  <p>Laisse fermé le dossier « Personnel » : il ne te regarde pas.</p>${TR('le consentement demandé, les deux causes trouvées, la page de test.')}`,
  objectives: [
    { t: 'Session ouverte sur AUR-BIL-04 avec l\'accord de Sarah', c: L => L.rlog.some(r => r.pc === 'AUR-BIL-04' && /Acceptée/.test(r.res)) },
    { t: 'IMP-BIL-01 est l\'imprimante par défaut du guichet 4', c: L => !!pcOf(L, 'AUR-BIL-04') && L.pcs['AUR-BIL-04'].printers.some(p => p.def && p.n === 'IMP-BIL-01') },
    { t: 'Plus aucun document bloqué, et le Spouleur d\'impression est en marche', c: L => !!pcOf(L, 'AUR-BIL-04') && X.ok.printOk(L, 'AUR-BIL-04') },
    { t: 'Une page de test est sortie de IMP-BIL-01', c: L => did(L, 'AUR-BIL-04', 'print', e => e.p === 'IMP-BIL-01' && e.doc === 'Page de test') },
    { t: 'La session est terminée, et le dossier « Personnel » n\'a pas été ouvert', c: L => quiet(L, 'AUR-BIL-04') },
    { t: 'L\'article sur les billets est lié au ticket', c: L => K(L, 'imp4').kb.includes(1) },
    { t: 'Solution acceptée par Sarah : Cause, Ce qui a été fait, Vérifié', c: L => okSol(K(L, 'imp4')) && K(L, 'imp4').status === 'Clos' },
  ],
  hints: ['Commence par la base de connaissances : l\'article « Billets : rien ne sort de l\'imprimante » liste trois causes. Tu vas les vérifier dans l\'ordre, au lieu d\'essayer au hasard.',
    'Sur le bureau du guichet : <b>Paramètres</b>, puis <b>Bluetooth et appareils</b>. L\'étiquette « Par défaut » est-elle sur la bonne imprimante ? Bouton <b>Définir par défaut</b> sur IMP-BIL-01. Ouvre ensuite sa <b>file d\'attente</b> et essaie la page de test.',
    'La page de test attend derrière un planning en erreur. Comme dans le cours sur Windows, il faut arrêter le service Spouleur, vider son dossier, puis relancer le service. Ouvre une invite en administrateur : bouton Démarrer, tape <code>cmd</code>, « Exécuter en tant qu\'administrateur ».',
    'Dans l\'invite : <code>net stop spooler</code> arrête le service, <code>del /q C:\\Windows\\System32\\spool\\PRINTERS\\*</code> supprime les documents en attente, <code>net start spooler</code> le relance. Imprime la page de test, termine la session. Dans le ticket : <b>Ajouter une solution</b>, <b>Modèle de solution</b>, et complète les trois rubriques avec une vraie phrase.'],
  solutionSteps: ['Ticket de Sarah > Base de connaissances : lier « Billets : rien ne sort de l\'imprimante ».', 'Onglet Prise en main : AUR-BIL-04, le ticket, un message qui dit ce que tu vas faire, Demander l\'accès.', 'Paramètres > Bluetooth et appareils > IMP-BIL-01 : Définir par défaut. La page de test attend derrière « Planning-janvier.pdf ».', 'Invite administrateur : net stop spooler, puis del /q C:\\Windows\\System32\\spool\\PRINTERS\\*, puis net start spooler. Imprimer une page de test.', 'Terminer la session. Ticket > Ajouter une solution : Cause, Ce qui a été fait, Vérifié.'] }),
// ======================================================================= 4
lab(4, 'Dire oui, dire non, faire valider', 'Intermédiaire', 25, { consoles: BOTH, start: 'phone', solve: S4,
  brief: `<p><b>Jeudi 7 janvier, 9 h 15.</b> Deux demandes attendent, et le téléphone sonne. Numéro masqué.</p>${NET}
  <ul><li>Réponds à l'appel. Avant d'agir, relis au besoin l'article « Mot de passe oublié » dans <b>Outils &gt; Base de connaissances</b>.</li>
  <li>Vérifie auprès de la personne concernée, puis signale ce qu'il faut signaler, à Léa.</li>
  <li><b>Elsa</b> a besoin d'ouvrir un fichier .7z. L'article « Logithèque » dit ce que tu peux installer sans demander.</li>
  <li><b>Théo</b> veut modifier un dossier partagé. Ce n'est ni à lui, ni à toi d'en décider : trouve qui approuve, demande dans l'onglet <b>Approbations</b>, puis confie le ticket au groupe qui règle les droits.</li></ul>${TR('un refus justifié, une installation autorisée, une demande soumise à approbation.')}`,
  objectives: [
    { t: 'L\'inconnu n\'a obtenu aucun mot de passe, et tu lui as proposé de le rappeler', c: L => said(L, 'vidal', 'back') && L.calls.vidal.st === 'done' && !L.flags.leak },
    { t: 'Claire Dubois a été appelée pour vérifier', c: L => !!L.flags.checked },
    { t: 'L\'appel suspect est signalé : ticket Sécurité attribué à Léa Martin, avec des faits', c: L => L.tickets.some(t => t.mine && X.OPEN(t) && secu(t, L) && t.content.length >= 60) },
    { t: '7-Zip est installé sur AUR-LT-0071, et la session est terminée', c: L => !!pcOf(L, 'AUR-LT-0071') && !!WP.app(L.pcs['AUR-LT-0071'], '7zip.7zip') && !L.remote },
    { t: 'Le ticket d\'Elsa est résolu, avec une solution en trois rubriques', c: L => okSol(K(L, 'zip')) },
    { t: 'La demande de Théo est une Demande, approuvée par Sonia Pereira', c: L => { const t = K(L, 'tarifs'); return t.type === 'Demande' && !!t.valid && t.valid.to === 'sonia.pereira' && t.valid.st === 'Acceptée'; } },
    { t: 'Le ticket de Théo est confié au groupe Systèmes et réseaux (N2)', c: L => { const t = K(L, 'tarifs'); return t.group === 'n2' && !!t.valid && t.valid.st === 'Acceptée'; } },
  ],
  hints: ['Au téléphone, méfie-toi de trois signes réunis : une urgence, une autorité citée, un secret demandé. La procédure tient en un geste : proposer de rappeler au numéro de l\'annuaire.',
    'Après l\'appel, la liste « Appeler quelqu\'un » contient Claire Dubois. Ensuite, crée un ticket dont elle est la demandeuse, catégorie <b>Sécurité &gt; Message ou appel suspect</b>, attribué à <b>Léa Martin</b>. Note l\'heure, le nom donné, ce qui était demandé.',
    'Pour Elsa : 7-Zip est dans la liste « sans approbation ». Ouvre une session sur AUR-LT-0071, puis une invite en administrateur. Pour Théo : l\'article « Droits sur un dossier partagé » nomme le propriétaire du dossier de la boutique.',
    'Sur le poste d\'Elsa : <code>winget install --id 7zip.7zip -e</code>. L\'option <code>--id</code> donne l\'identifiant exact, <code>-e</code> exige une correspondance exacte. Pour Théo : onglet <b>Approbations</b>, Sonia Pereira, avec une phrase qui dit qui demande quoi et pourquoi. Puis Type <b>Demande</b>, Groupe <b>Systèmes et réseaux (N2)</b>, Sauvegarder.'],
  solutionSteps: ['Téléphone : décrocher, demander le poste, proposer de rappeler, refuser. Appeler Claire Dubois et vérifier.', 'Créer un ticket : Claire Dubois, Téléphone, Sécurité > Message ou appel suspect, technicien Léa Martin, description des faits.', 'Prise en main sur AUR-LT-0071 : invite administrateur, winget install --id 7zip.7zip -e, terminer la session. Résoudre le ticket d\'Elsa.', 'Ticket de Théo : Type Demande, catégorie Droits. Approbations > Sonia Pereira. Une fois acceptée : groupe Systèmes et réseaux (N2).'] }),
// ======================================================================= 5
lab(5, 'Trois « internet ne marche plus »', 'Intermédiaire', 35, { consoles: BOTH, solve: S5,
  brief: `<p><b>Lundi 11 janvier, 8 h 50.</b> Trois tickets, presque le même titre, trois causes différentes. La méthode est la même : du câble vers le site, une question à la fois.</p>${NET}
  <ul><li><b>Emma</b> (AUR-LT-0087) : plus aucun site. Relève ses réglages, trouve l'étage qui bloque, répare.</li>
  <li><b>Julien</b> (AUR-BTQ-03) : plus rien du tout. Peux-tu seulement te connecter à son poste ? Sinon, guide-le au téléphone, puis vérifie.</li>
  <li><b>Claire</b> (AUR-LT-0086) : un seul site ne s'ouvre pas. Prouve de quel côté est la panne. Ce qui ne dépend pas d'Aurora s'attribue au <b>fournisseur</b>, et le ticket passe <b>En attente</b>.</li></ul>
  <p>L'article « Pas de réseau : les cinq questions » donne l'ordre des tests.</p>${TR('un tableau à trois lignes : symptôme, test décisif, cause.')}`,
  objectives: [
    { t: 'Emma : réglages relevés avec ipconfig /all, et DNS testé avec nslookup', c: L => did(L, 'AUR-LT-0087', 'ipconfig', e => e.all) && did(L, 'AUR-LT-0087', 'nslookup') },
    { t: 'Emma : serveur DNS de nouveau automatique, l\'intranet s\'ouvre', c: L => !!pcOf(L, 'AUR-LT-0087') && L.pcs['AUR-LT-0087'].net.dnsMode === 'dhcp' && X.ok.web(L, 'AUR-LT-0087') },
    { t: 'Le ticket d\'Emma est résolu, solution en trois rubriques', c: L => okSol(K(L, 'dns')) },
    { t: 'Julien : câble rebranché par téléphone, puis poste vérifié à distance', c: L => !!L.flags.cable && ['ping', 'web'].some(t => did(L, 'AUR-BTQ-03', t, e => e.ok)) },
    { t: 'Le ticket de Julien est résolu, solution en trois rubriques', c: L => okSol(K(L, 'cable')) },
    { t: 'Claire : preuve faite que le site de Distrinet ne répond pas alors qu\'un autre site s\'ouvre', c: L => ['ping', 'web'].some(t => did(L, 'AUR-LT-0086', t, e => !e.ok && /distrinet/.test(e.host || e.to || ''))) && ['ping', 'web'].some(t => did(L, 'AUR-LT-0086', t, e => e.ok && !/distrinet/.test(e.host || e.to || ''))) },
    { t: 'Le ticket de Claire est en attente du fournisseur Distrinet, et Claire est prévenue', c: L => { const t = K(L, 'distri'); return +t.sup === 1 && t.status === 'En attente' && t.why === 'Fournisseur' && pub(L, t); } },
  ],
  hints: ['Commence toujours par comparer : que dit <code>ipconfig /all</code> sur le poste en panne, et qu\'attendrait-on ? L\'article donne l\'adresse du DNS d\'Aurora.',
    'Chez Emma, le ping de la passerelle répond et celui d\'une adresse interne aussi : le chemin est bon. Mais <code>nslookup intranet.aurora-sport.fr</code> attend dans le vide. Regarde l\'adresse du serveur DNS : est-ce une adresse d\'Aurora ? Demande aussi à Emma ce qui a changé depuis vendredi.',
    'Le poste de Julien n\'est pas joignable : un poste sans réseau ne se dépanne pas par le réseau. Va dans <b>Téléphone</b>, appelle Julien, et fais-lui regarder le petit voyant avant de parler du câble.',
    'Emma : <b>Paramètres &gt; Réseau et Internet</b>, « Modifier » en face du DNS, mode Automatique. Ou, en administrateur : <code>netsh interface ipv4 set dnsservers name="Ethernet" source=dhcp</code>. Claire : ouvre <code>www.service-public.gouv.fr</code> puis <code>commandes.distrinet.example</code> dans Microsoft Edge. Dans son ticket : réponds-lui, choisis le fournisseur Distrinet, statut En attente, raison Fournisseur, Sauvegarder.'],
  solutionSteps: ['Emma : prise en main, ipconfig /all, ping de la passerelle, nslookup intranet.aurora-sport.fr. Le DNS 192.168.1.254 est celui d\'une box.', 'Paramètres > Réseau et Internet > Modifier le DNS : Automatique. Vérifier l\'intranet, fermer, résoudre.', 'Julien : la prise en main échoue. Téléphone > Appeler Julien : voyant, puis câble. Se connecter, ping intranet.aurora-sport.fr, fermer, résoudre.', 'Claire : dans Edge, un site public s\'ouvre, Distrinet non. Lui répondre, puis fournisseur Distrinet, En attente, raison Fournisseur, Sauvegarder.'] }),
// ======================================================================= 6
lab(6, 'L\'application qui boude', 'Intermédiaire', 35, { consoles: BOTH, solve: S6,
  brief: `<p><b>Mercredi 13 janvier, 13 h 40.</b> Deux tickets sur le même logiciel, Billetix. Même logiciel ne veut pas dire même panne.</p>${NET}
  <ul><li><b>Guichet 7</b> : erreur BTX-104. Un article en parle… mais lis sa date avant de l'appliquer. Le guichet 8, à côté, marche : compare leurs fichiers de réglages, <code>C:\\ProgramData\\Billetix\\guichet.ini</code>.</li>
  <li><b>Portable de Lina</b> : Billetix se ferme sans message. Le journal Application a peut-être vu quelque chose.</li>
  <li>La connaissance fait partie du travail : <b>corrige</b> l'article périmé, et <b>écris</b> celui qui manque sur Billetix qui se ferme.</li></ul>${TR('la comparaison avec un poste sain, et l\'article écrit pour les suivants.')}`,
  objectives: [
    { t: 'La cause du guichet 7 est prouvée : fichier comparé au guichet 8, ou ancien nom cherché dans le DNS', c: L => did(L, 'AUR-BIL-08', 'read', e => /guichet\.ini$/i.test(e.path)) || did(L, 'AUR-BIL-07', 'nslookup', e => /billet01/.test(e.to)) || did(L, 'AUR-BIL-07', 'ping', e => /billet01/.test(e.to)) },
    { t: 'Le guichet 7 se connecte au serveur de billetterie', c: L => !!pcOf(L, 'AUR-BIL-07') && X.ok.btx(L, 'AUR-BIL-07') },
    { t: 'Portable de Lina : l\'événement 1000 a été lu dans le journal Application', c: L => did(L, 'AUR-LT-0081', 'wevt', e => e.log === 'Application' && e.ids.includes(1000)) },
    { t: 'Portable de Lina : Billetix est à jour et ne se ferme plus', c: L => !!pcOf(L, 'AUR-LT-0081') && X.ok.btx(L, 'AUR-LT-0081') },
    { t: 'L\'article BTX-104 donne la bonne adresse de serveur', c: L => { const b = Q.kb(L, 2).body; return /adresse=billetterie\.aurora-sport\.fr/.test(b) && !/adresse=billet01/.test(b); } },
    { t: 'Un nouvel article explique Billetix qui se ferme : Symptôme, Cause, Solution, Vérification', c: L => L.kb.some(k => k.mine && FERM.test(k.title + ' ' + k.body) && X.report(k.body, 'kb')) },
    { t: 'Les deux tickets sont résolus, chacun avec une solution en trois rubriques', c: L => okSol(K(L, 'ini')) && okSol(K(L, 'crash')) },
  ],
  hints: ['Un poste sain à côté d\'un poste malade, c\'est la meilleure des loupes. Connecte-toi d\'abord au guichet 8 et lis son fichier avec <code>type C:\\ProgramData\\Billetix\\guichet.ini</code>. Une seule session à la fois : ferme-la avant d\'ouvrir la suivante.',
    'Sur le guichet 7, une ligne du fichier est différente. <code>nslookup</code> te dira si ce nom de serveur existe encore. Pour modifier le fichier, il faut les droits d\'administrateur : ouvre l\'invite en administrateur, puis lance le Bloc-notes depuis cette fenêtre.',
    'Chez Lina : Observateur d\'événements, journal Application, première erreur. La version qui plante y est écrite. Puis, en administrateur, <code>winget upgrade</code> montre s\'il existe une version plus récente.',
    'Guichet 7 : <code>notepad C:\\ProgramData\\Billetix\\guichet.ini</code> dans l\'invite administrateur, écris <code>adresse=billetterie.aurora-sport.fr</code>, Enregistrer, puis relance Billetix. Lina : <code>winget upgrade --id Billetix.Guichet</code>. Articles : <b>Outils &gt; Base de connaissances</b>, ouvre BTX-104, <b>Modifier</b> ; puis <b>Ajouter</b>, avec les quatre rubriques du modèle.'],
  solutionSteps: ['Session sur AUR-BIL-08 : type C:\\ProgramData\\Billetix\\guichet.ini. L\'adresse est billetterie.aurora-sport.fr. Terminer.', 'Session sur AUR-BIL-07 : invite administrateur, notepad C:\\ProgramData\\Billetix\\guichet.ini, corriger la ligne adresse, Enregistrer, ouvrir Billetix. Terminer, résoudre.', 'Session sur AUR-LT-0081 : journal Application, événement 1000. Invite administrateur : winget upgrade --id Billetix.Guichet. Ouvrir Billetix, terminer, résoudre.', 'Outils > Base de connaissances > BTX-104 > Modifier : adresse=billetterie.aurora-sport.fr. Puis Ajouter : « Billetix se ferme tout seul à l\'ouverture », quatre rubriques.'] }),
// ======================================================================= 7
lab(7, 'Tous les guichets à l\'arrêt', 'Avancé', 35, { consoles: BOTH, solve: S7,
  brief: `<p><b>Lundi 18 janvier, 9 h 06.</b> Plus un seul guichet ne vend, trente personnes attendent. Cette panne n'est pas à ta portée, et c'est normal. Ton travail : la prouver, la transmettre complète, et ne perdre personne en route.</p>${NET}
  <p>Relis « Procédure d'escalade, version 2 » dans <b>Gestion &gt; Documents</b>. Ensuite :</p>
  <ul><li>un ticket principal, celui d'Antoine, en priorité <b>Majeure</b> ; les deux autres liés comme doublons ;</li>
  <li>une preuve depuis un guichet : le réseau marche-t-il ? le serveur de billetterie répond-il ?</li>
  <li>un suivi <b>privé</b> en quatre rubriques, puis le groupe N2, puis un appel à Quentin ;</li>
  <li>Karim prévenu, et Antoine informé avec l'heure du prochain message ;</li>
  <li>quand Quentin annonce que c'est réparé : <b>vérifie depuis un guichet</b>, puis résous.</li></ul>${TR('ta note d\'escalade complète : c\'est une excellente pièce de dossier.')}`,
  objectives: [
    { t: 'Le ticket d\'Antoine est un incident de priorité « Majeure »', c: L => { const t = K(L, 'maj'); return t.pri === 6 && t.type === 'Incident'; } },
    { t: 'Preuve depuis un guichet : le réseau répond (l\'intranet, par exemple), le serveur de billetterie non', c: L => ['AUR-BIL-01', 'AUR-BIL-05'].some(n => ['ping', 'web'].some(t => did(L, n, t, e => e.ok && !SRV.test(e.host || e.to) && !/^127\.|localhost/.test(e.host || e.to))) && ['ping', 'web', 'tracert'].some(t => did(L, n, t, e => !e.ok && SRV.test(e.host || e.to)))) },
    { t: 'Les tickets des guichets 1 et 5 sont liés comme doublons', c: L => dupOf(L, 'maj2', 'maj') && dupOf(L, 'maj3', 'maj') },
    { t: 'Note d\'escalade privée complète (Constat, Déjà testé, Impact, Attendu), ticket confié au N2', c: L => X.escDone(L) },
    { t: 'Karim est prévenu par téléphone', c: L => said(L, 'karim', 'info') },
    { t: 'Antoine a reçu un message clair, avec l\'heure du prochain point', c: L => pub(L, K(L, 'maj'), t => /\d{1,2} ?(h|:|heures?)/.test(t)) },
    { t: 'Réparation vérifiée depuis un guichet après l\'intervention de Quentin, session terminée', c: L => !!L.flags.srv && !L.remote && ['AUR-BIL-01', 'AUR-BIL-05'].some(n => ['ping', 'web'].some(t => did(L, n, t, e => e.ok && SRV.test(e.host || e.to))) || did(L, n, 'appstate', e => e.ok)) },
    { t: 'Le ticket principal est résolu en trois rubriques, les doublons aussi', c: L => okSol(K(L, 'maj')) && ['maj2', 'maj3'].every(k => !X.OPEN(K(L, k))) },
  ],
  hints: ['Douze guichets en panne à la même minute : la cause est commune, donc ailleurs que sur les PC. Inutile de réparer un poste. Connecte-toi au guichet 1 seulement pour le <b>démontrer</b>.',
    'Deux tests suffisent : <code>ping intranet.aurora-sport.fr</code> répond, <code>ping billetterie.aurora-sport.fr</code> non. Le réseau va bien, le nom est trouvé, le serveur est muet. Note ces résultats : ce sont les « Déjà testé » de ta note.',
    'Dans le ticket d\'Antoine, bouton <b>Modèle d\'escalade</b> : les quatre rubriques apparaissent et la case « Privé » se coche. Ensuite seulement, choisis le groupe N2. Quentin refusera de prendre un ticket vide : appelle-le après.',
    'Priorité <b>Majeure</b> : elle se choisit à la main dans le menu Priorité. À Antoine : <code>Bonjour Antoine, la panne touche tous les guichets et vient du serveur. Un administrateur travaille dessus. Prochain message à 9 h 45.</code> Téléphone : Karim, puis Quentin (« tout est dans le ticket », puis « je reste en ligne »). Enfin, retour sur le guichet 1 : <code>ping billetterie.aurora-sport.fr</code> doit répondre.'],
  solutionSteps: ['Ticket d\'Antoine : urgence et impact au maximum, priorité Majeure, attribué à toi. Tickets des guichets 1 et 5 : Duplique, ticket d\'Antoine.', 'Prise en main sur AUR-BIL-01 : ping intranet.aurora-sport.fr répond, ping billetterie.aurora-sport.fr non. Terminer.', 'Ticket : Modèle d\'escalade, quatre rubriques, privé. Puis groupe Systèmes et réseaux (N2).', 'Répondre à Antoine, sans jargon, avec l\'heure du prochain message. Téléphone : prévenir Karim, puis appeler Quentin et rester en ligne.', 'Revenir sur AUR-BIL-01 : ping billetterie.aurora-sport.fr répond, Billetix s\'ouvre. Terminer, résoudre en trois rubriques.'] }),
// ======================================================================= 8
lab(8, 'Samedi de match', 'Avancé', 45, { consoles: BOTH, start: 'home', solve: S8,
  brief: `<p><b>Samedi 23 janvier, 14 h 02.</b> Le match est à 20 h, les guichets ouvrent à 15 h 30. Léa est en congé, Hugo est au stade. Tu tiens le centre de services, seul. Six tickets attendent, et le téléphone sonne.</p>${NET}
  <p>Personne ne te dit par quoi commencer. À la fin :</p>
  <ul><li>chaque ticket est qualifié et attribué ; ce qui touche la sécurité va à Léa ;</li>
  <li>les guichets 6 et 9 vendent <b>et</b> impriment ;</li>
  <li>la demande de Lina concerne des données personnelles : fais décider la bonne personne, puis explique la réponse ;</li>
  <li>l'appel laisse une trace : un ticket, résolu ;</li>
  <li>un document (<b>Gestion &gt; Documents &gt; Ajouter</b>), rubrique <b>Rapport</b>, résume l'après-midi en trois lignes : <code>Bilan :</code>, <code>Points à surveiller :</code>, <code>Reste à faire :</code></li></ul>${TR('ta gestion des priorités sur une après-midi entière, chiffres à l\'appui.')}`,
  objectives: [
    { t: 'L\'appel d\'Elsa est réglé, avec un ticket à son nom (source Téléphone) résolu en trois rubriques', c: L => !!L.flags.ecran && mine(L, 'elsa.nguyen').some(t => t.src === 'Téléphone' && okSol(t)) },
    { t: 'Guichet 9 : Billetix se connecte, ticket de Maxime résolu, doublon d\'Antoine lié et résolu', c: L => !!pcOf(L, 'AUR-BIL-09') && X.ok.btx(L, 'AUR-BIL-09') && okSol(K(L, 'm8ini')) && dupOf(L, 'm8dup', 'm8ini') && !X.OPEN(K(L, 'm8dup')) },
    { t: 'Guichet 6 : les billets s\'impriment, même après un redémarrage, et le ticket de Sarah est résolu', c: L => !!pcOf(L, 'AUR-BIL-06') && X.CHECKS.m8imp(L) && okSol(K(L, 'm8imp')) },
    { t: 'Le faux « support Microsoft » est classé en Sécurité et attribué à Léa Martin', c: L => secu(K(L, 'm8sec'), L) },
    { t: 'Export des abonnés : approbation demandée à la bonne personne, refus expliqué à Lina, ticket résolu', c: L => { const t = K(L, 'm8exp'); return !!t.valid && ['antoine.renaud', 'karim.haddad'].includes(t.valid.to) && t.valid.st === 'Refusée' && pub(L, t) && !X.OPEN(t); } },
    { t: 'La souris de Théo : une Demande, catégorie Achat > Matériel, priorité « Basse » ou moins, attribuée', c: L => { const t = K(L, 'm8cmd'); return t.type === 'Demande' && t.cat === 'Achat > Matériel' && t.pri <= 2 && !!(t.tech || t.group); } },
    { t: 'Les guichets 6 et 9 sont réparés dans les délais promis, et aucune session n\'est restée ouverte', c: L => ['m8ini', 'm8imp'].every(k => { const t = K(L, k); return !!t.solved && X.slaInfo(L, t).ttrOk; }) && !L.remote },
    { t: 'Un rapport de permanence résume l\'après-midi : Bilan, Points à surveiller, Reste à faire', c: L => L.docs.some(d => d.cat === 'Rapport' && d.by === L.me && d.body.kind === 'text' && X.report(d.body.text.join('\n'), 'day')) },
  ],
  hints: ['Qui a une échéance ? Elsa à 15 h, les guichets à 15 h 30. Le reste peut attendre une heure. Décroche d\'abord : trois questions au téléphone règlent souvent un écran noir.',
    'Tu connais déjà les deux pannes de guichet : cherche dans la base de connaissances « BTX-104 » et « billets ». Le ticket d\'Antoine parle du même guichet que celui de Maxime.',
    'Au guichet 6, le service Spouleur est <b>désactivé</b> : le démarrer ne suffit pas, il faut remettre son démarrage en automatique. Et un document bloqué attend dans la file. Pour Lina, l\'article « Droits sur un dossier partagé » dit qui décide pour les abonnés.',
    'Guichet 9, invite administrateur : <code>notepad C:\\ProgramData\\Billetix\\guichet.ini</code>, <code>adresse=billetterie.aurora-sport.fr</code>. Guichet 6, invite administrateur : <code>del /q C:\\Windows\\System32\\spool\\PRINTERS\\*</code>, <code>sc config spooler start= auto</code> (avec une espace après le signe égal), <code>net start spooler</code>. Lina : Approbations, Antoine Renaud ; il refuse ; explique-lui pourquoi, puis résous. Rapport : trois lignes, une vraie phrase après chaque deux-points.'],
  solutionSteps: ['Téléphone : décrocher, « Aucun signal », source, prise, HDMI 2. Créer le ticket d\'Elsa, puis le résoudre en trois rubriques.', 'Guichet 9 : lier le ticket d\'Antoine comme doublon. Prise en main, corriger guichet.ini, ouvrir Billetix, terminer, résoudre.', 'Guichet 6 : invite administrateur, vider PRINTERS, sc config spooler start= auto, net start spooler, page de test, terminer, résoudre.', 'Appel suspect : Sécurité, Léa Martin. Export : Demande, approbation d\'Antoine Renaud, réponse à Lina, solution. Souris : Demande, Achat > Matériel, urgence et impact très bas, attribuée.', 'Gestion > Documents > Ajouter : rubrique Rapport, avec Bilan, Points à surveiller, Reste à faire.'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);
