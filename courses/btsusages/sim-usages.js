/* Uptime · Menaces et bons usages — modèle (sans DOM) de ce que ce cours ajoute au PC de sim.js :
   messagerie, adresses web, mots de passe et coffre, compte en ligne, antivirus, pare-feu, réseau, chiffrement, campagne.
   Même convention que sim.js : une action rend { ok: true, … } ou { err: 'code', … }, et laisse une trace dans L.ev. */
(function (G) {
'use strict';
const WP = G.USG, { low, has } = WP, DAY = 86400000;
const tick = (L, ms = 17000) => { L.now += ms; return L.now; };
const need = tok => tok && tok.el ? null : { err: 'denied' };

// ===================================================================== adresses web et adresses de messagerie
// « https://a.b.fr/x?y » : hôte = a.b.fr, domaine = b.fr. Le domaine, juste avant le premier « / », dit à qui appartient le site.
WP.host = u => (/^(?:https?:\/\/)?([^/?#\s]+)/i.exec(String(u)) || [])[1] || '';
WP.domain = u => low(WP.host(String(u).split('@').pop())).split('.').slice(-2).join('.');
WP.OURS = ['aurora-sport.fr'];                                  // domaines d'Aurora
WP.KNOWN = ['aurora-sport.fr', 'aurora.local', 'ondalis.fr'];    // domaines connus : Aurora et son prestataire
WP.outside = a => !WP.KNOWN.includes(WP.domain(a));

// ===================================================================== messagerie
WP.BOXES = [['in', 'Boîte de réception'], ['junk', 'Courrier indésirable'], ['sent', 'Éléments envoyés'], ['arch', 'Archive'], ['del', 'Éléments supprimés']];
WP.LISTS = { 'tous@aurora-sport.fr': 'Tout Aurora', 'accueil-boutique@aurora-sport.fr': 'Accueil et boutique', 'commerciaux@aurora-sport.fr': 'Commerciaux', 'comptabilite@aurora-sport.fr': 'Comptabilité', 'lea.martin@aurora-sport.fr': 'Léa Martin (centre de services)', 'karim@aurora-sport.fr': 'Karim (DSI)', 'hugo@aurora-sport.fr': 'Hugo (centre de services)' };
// m = { fr: [nom, adresse], subj, ago (minutes), b: paragraphes ({0} = premier lien), l: [[texte, adresse réelle, page]], att: [{ n, … }], kind: 'ok' | 'phish' | 'spam', why }
WP.mailAdd = (L, m) => { const x = { id: ++L.mail.n, box: 'in', at: L.now - (m.ago || 0) * 60000, read: false, l: [], att: [], kind: 'ok', b: [], ...m }; delete x.ago; L.mail.list.push(x); return x; };
WP.mail = (L, id) => L.mail.list.find(m => m.id === +id) || null;
WP.mailIn = (L, box) => L.mail.list.filter(m => m.box === box).sort((a, b) => b.at - a.at || b.id - a.id);
WP.mailRead = (L, id) => { const m = WP.mail(L, id); if (m && !m.read) m.read = true; WP.ev(L, 'mailread', { id: +id, key: m && m.key }); };
// rep : 'phish' (signalement au centre de services), 'spam' (courrier indésirable), null (annuler)
WP.mailReport = (L, id, rep) => { const m = WP.mail(L, id); if (!m) return { err: 'notfound' }; m.rep = rep; m.box = rep === 'phish' ? 'del' : rep === 'spam' ? 'junk' : 'in'; tick(L); WP.ev(L, 'report', { id: m.id, key: m.key, rep, right: rep ? m.kind === rep : m.kind === 'ok' }); return { ok: true, m }; };
WP.mailMove = (L, id, box) => { const m = WP.mail(L, id); if (!m) return { err: 'notfound' }; m.box = box; if (box === 'in') m.rep = null; tick(L); WP.ev(L, 'mailmove', { id: m.id, box }); return { ok: true }; };
WP.mailSend = (L, o) => {
  const to = String(o.to || '').split(/[;,\s]+/).filter(Boolean); if (!to.length) return { err: 'noto' }; if (to.some(a => !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(a))) return { err: 'badto' }; if (!String(o.subj || '').trim()) return { err: 'nosubj' }; if (!String(o.body || '').trim()) return { err: 'nobody' };
  tick(L, 60000); const m = { id: ++L.mail.n, box: 'sent', at: L.now, read: true, fr: [L.mail.name, L.mail.me], to, subj: o.subj.trim(), b: String(o.body).split('\n'), l: [], att: [], kind: 'ok', mine: 1 }; L.mail.list.push(m); WP.ev(L, 'send', { id: m.id, to, subj: m.subj }); return { ok: true, m };
};
// Voir l'adresse d'un expéditeur ou d'un lien sans l'ouvrir
WP.peek = (L, id, what) => { const m = WP.mail(L, id); if (!m) return; m.seen = m.seen || {}; if (!m.seen[what]) { m.seen[what] = 1; WP.ev(L, 'peek', { id: +id, key: m.key, what }); } };
// Règles : une règle peut renvoyer le courrier vers l'extérieur sans que la victime le voie
WP.ruleDel = (L, i) => { const r = L.mail.rules[i]; if (!r) return { err: 'notfound' }; L.mail.rules.splice(i, 1); tick(L); WP.ev(L, 'ruledel', { n: r.n, bad: !!r.bad }); return { ok: true }; };
// Pièce jointe enregistrée dans Téléchargements : l'antivirus la regarde au passage
WP.attSave = (L, id, i) => { const m = WP.mail(L, id), a = m && m.att[i]; if (!a) return { err: 'notfound' }; return WP.download(L, a, m.key); };
WP.download = (L, a, from) => {
  tick(L); const d = WP.join(WP.home(L.user), 'Downloads'), dir = WP.node(L, d), p = WP.join(d, a.n); const nd = { s: 180000, ...a, m: L.now, web: 1 }; dir.k[low(a.n)] = nd; WP.ev(L, 'download', { path: p, from });
  if (nd.mal && WP.guards(L, p, nd)) { WP.catch(L, p, nd, 'temps réel'); return { err: 'blocked', name: nd.mal.n }; } return { ok: true, path: p };
};

// ------------------------------------------------------------------ relecture d'un message d'information
const JARGON = /\b(phishing|smishing|vishing|spear|malwares?|ransomwares?|payload|ioc|mfa|2fa|totp|spf|dkim|dmarc|url|uri|smtp|csirt|soc|edr|credentials?|spoofing|spoofé|fqdn|dns|ip|tls|header|headers|end-?user)\b/i;
const BLAME = /\b(stupide|idiot|naïfs?|naïves?|incompétents?|bêtes?|honte|coupables?|responsable de cette erreur|sanctions?|sanctionnée?s?|licenciements?|virée?s?)\b|\b(thomas|inès|paul|maxime|nadia)\s+(a|est|s'est)\b/i;
const FEAR = /(!{2,}|catastroph|panique|terrible|URGENT\s*!)/;
WP.words = t => (String(t || '').match(/[\p{L}\d]+/gu) || []).length;
// Six critères simples, chacun vérifié sur le texte. Un message qui les remplit n'est pas forcément parfait : il est utilisable.
WP.review = (t, o = {}) => {
  t = String(t || ''); const n = WP.words(t); return [
    { k: 'quoi', t: 'Il décrit ce qu\'on va voir : message, SMS, appel, clé, demande…', ok: /(message|courriel|mail|sms|appel|clé|colis|virement|rib|mot de passe|lien|facture|partage)/i.test(t) },
    { k: 'geste', t: 'Il donne un geste précis à faire ou à éviter', ok: /(n['’]ouvr|ne cliqu|ne saisi|ne réponde|ne donne|ne branch|signale|vérifie|rappel|raccroch|supprime|transfér|tape|pass(e|ez) par)/i.test(t) },
    { k: 'contact', t: 'Il dit qui prévenir : bouton Signaler, Léa, centre de services ou poste 210', ok: /(signaler|léa|centre de services|poste 210|\b210\b)/i.test(t) },
    { k: 'court', t: `Il tient en 20 à 120 mots (ici : ${n})`, ok: n >= 20 && n <= 120 },
    { k: 'clair', t: 'Il n\'emploie aucun mot de spécialiste', ok: n > 0 && !JARGON.test(t) },
    { k: 'ton', t: 'Il ne désigne personne, ne menace pas et ne crie pas', ok: n > 0 && !BLAME.test(t) && !FEAR.test(t) },
  ];
};
WP.reviewOk = t => WP.review(t).every(c => c.ok);
WP.jargonIn = t => (JARGON.exec(t) || [])[0] || (BLAME.exec(t) || [])[0] || null;

// ===================================================================== mots de passe
const COMMON = ['motdepasse', 'password', 'azerty', 'qwerty', 'aurora', 'bienvenue', 'soleil', 'bonjour', 'football', 'marseille', 'doudou', 'loulou', 'chouchou', 'secret', 'admin', 'stade', 'boutique', 'princesse', 'tournesol', 'maillot', 'billets', 'thomas', 'ines', 'paul', 'maxime', 'karim', 'septembre', 'octobre', 'novembre', 'decembre', 'janvier', 'ete', 'hiver', 'printemps'];
// Mots de passe déjà publiés après une fuite : inutilisables, quelle que soit leur forme
WP.LEAKED = ['aurora2024', 'aurora2025!', 'aurora2026!', 'azerty123', 'azerty123!', 'motdepasse1', 'motdepasse1!', 'bonjour123', 'stade-aurora1', '123456', 'football10', 'soleil75'];
const plain = s => low(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const leet = s => plain(s).replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't');
// Force estimée en bits : chaque bit en plus double le nombre d'essais. Un mot connu ou une année ne vaut presque rien, même déguisé.
WP.pwBits = p => {
  p = String(p || ''); if (!p) return 0; if (WP.LEAKED.includes(low(p))) return 0;
  const ws = p.split(/[-\s._]+/).filter(w => /^\p{L}{3,}$/u.test(w)); if (ws.length >= 4 && new Set(ws.map(plain)).size === ws.length) return Math.round(ws.length * 12.9 + (p.replace(/[\p{L}\-\s._]/gu, '').length) * 3);
  let cs = 0; if (/[a-zà-ÿ]/.test(p)) cs += 26; if (/[A-ZÀ-Þ]/.test(p)) cs += 26; if (/\d/.test(p)) cs += 10; if (/[^A-Za-zÀ-ÿ\d]/.test(p)) cs += 28;
  let rest = p.length, extra = 0; const f = leet(p), g = plain(p); for (const w of COMMON) if (w.length > 3 ? f.includes(w) || g.includes(w) : g === w) { rest -= w.length; extra += 9; }
  const y = /(19|20)\d\d/.exec(p); if (y) { rest -= 4; extra += 6; } const rp = /(.)\1{2,}/.exec(p); if (rp) rest -= rp[0].length - 1;
  return Math.max(4, Math.round(Math.max(0, rest) * Math.log2(cs || 1) + extra));
};
WP.pwLevel = b => b < 40 ? 0 : b < 80 ? 1 : b < 110 ? 2 : 3;
WP.PWL = ['Médiocre', 'Faible', 'Bon', 'Excellent'];
const WORDS = 'abeille abricot aiguille ampoule ananas balcon banjo bateau biscuit bougie boussole brouette cabane cactus caillou calepin carafe casserole cerise chemise citron cloche colline comète coussin crayon crevette dentelle domino écharpe échelle écureuil enclume éponge étagère falaise fenouil flûte fourmi galet girafe glacier grenier guitare hamac hérisson horloge igloo jardin jongleur kayak koala lagune lanterne lichen limace marmite mésange moulin muguet nénuphar noisette orage oreiller palourde panier parapluie perroquet phare pinceau pivoine pluie poivre quille radeau réglisse ruban sablier sardine savane sifflet sirop tambour tapis tilleul tortue trombone truelle tulipe tunnel vallée velours verger violon voilier wagon yaourt zèbre'.split(' ');
WP.WORDS = WORDS;
// Tirage reproductible : la graine est dans L, donc sauvegardée avec la mission
const rnd = L => { L.seed = (Math.imul(L.seed || 48271, 1664525) + 1013904223) >>> 0; return L.seed / 4294967296; };
const SETS = { lo: 'abcdefghijkmnopqrstuvwxyz', up: 'ABCDEFGHJKLMNPQRSTUVWXYZ', di: '23456789', sy: '!#$%&*+-=?@_' };
WP.genPw = (L, o = {}) => { const n = Math.max(4, Math.min(64, +o.len || 20)), on = ['lo', 'up', 'di', 'sy'].filter(k => o[k] !== false); if (!on.length) on.push('lo'); const all = on.map(k => SETS[k]).join(''); const out = on.slice(0, n).map(k => SETS[k][Math.floor(rnd(L) * SETS[k].length)]); while (out.length < n) out.push(all[Math.floor(rnd(L) * all.length)]); for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd(L) * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out.join(''); };
WP.genPhrase = (L, n = 7) => { const s = new Set(); while (s.size < Math.max(3, Math.min(12, n))) s.add(WORDS[Math.floor(rnd(L) * WORDS.length)]); return [...s].join('-'); };

// ------------------------------------------------------------------ coffre (KeePassXC) : une base chiffrée, une phrase maîtresse
WP.VAULT = 'KeePassXCTeam.KeePassXC';
WP.REPO[WP.VAULT] = { n: 'KeePassXC', pub: 'KeePassXC Team', v: '2.7.11', sz: 180, lic: 'Libre (GPL-3.0)', dir: 'KeePassXC', exe: 'KeePassXC.exe', tag: 'keepassxc', url: 'https://keepassxc.org/' };
WP.vaultNew = (L, file, master) => { L.vault = { file, master, open: false, list: [], n: 0 }; };
WP.vOpen = (L, m) => { const v = L.vault; if (!v) return { err: 'novault' }; tick(L); if (m !== v.master) { WP.ev(L, 'vaultbad'); return { err: 'badpw' }; } v.open = true; WP.ev(L, 'vaultopen'); return { ok: true }; };
WP.vLock = L => { if (L.vault) L.vault.open = false; WP.ev(L, 'vaultlock'); };
WP.vAdd = (L, o) => { const v = L.vault; if (!String(o.t || '').trim()) return { err: 'notitle' }; const e = { id: ++v.n, t: '', u: '', p: '', url: '', note: '', at: tick(L), ...o }; v.list.push(e); WP.ev(L, 'vaultadd', { t: e.t }); return { ok: true, e }; };
WP.vSet = (L, id, o) => { const e = L.vault.list.find(x => x.id === +id); if (!e) return { err: 'notfound' }; Object.assign(e, o, { at: tick(L) }); WP.ev(L, 'vaultset', { t: e.t }); return { ok: true, e }; };
WP.vDel = (L, id) => { L.vault.list = L.vault.list.filter(x => x.id !== +id); tick(L); WP.ev(L, 'vaultdel'); return { ok: true }; };
// Rapport « État de santé » : faible, réutilisé, déjà publié
WP.vHealth = L => (L.vault ? L.vault.list : []).filter(e => e.p).map(e => { const why = [], twin = L.vault.list.filter(x => x !== e && x.p === e.p); if (WP.LEAKED.includes(low(e.p))) why.push('Publié dans une fuite de données'); if (WP.pwBits(e.p) < 80) why.push('Trop facile à deviner'); if (twin.length) why.push(`Réutilisé dans ${twin.length} autre${twin.length > 1 ? 's' : ''} entrée${twin.length > 1 ? 's' : ''}`); return { e, bits: WP.pwBits(e.p), why }; });
// Le remplissage automatique compare les domaines : sur un site imité, le coffre ne propose rien
WP.vMatch = (L, url) => L.vault && L.vault.open ? L.vault.list.filter(e => e.url && WP.domain(e.url) === WP.domain(url)) : [];

// ------------------------------------------------------------------ sites où l'utilisateur a un compte
WP.siteAdd = (L, k, o) => { L.sites[k] = { n: k, url: '', u: '', pw: '', min: 12, ...o }; };
WP.siteOf = (L, url) => Object.keys(L.sites).find(k => WP.host(L.sites[k].url) === WP.host(url)) || null;
WP.siteLogin = (L, k, u, p) => { const s = L.sites[k]; tick(L); if (low(u) !== low(s.u) || p !== s.pw) { WP.ev(L, 'sitefail', { k }); return { err: 'badpw' }; } WP.ev(L, 'sitein', { k }); return { ok: true }; };
WP.pwRefuse = (p, old) => p.length < 12 ? 'Ce mot de passe est trop court : 12 caractères au moins.' : p === old ? 'C\'est déjà le mot de passe actuel.' : WP.LEAKED.includes(low(p)) ? 'Ce mot de passe figure dans une liste publiée après une fuite. Choisis-en un autre.' : null;
WP.sitePw = (L, k, old, p) => { const s = L.sites[k]; if (old !== s.pw) return { err: 'badpw', msg: 'Le mot de passe actuel est incorrect.' }; const m = WP.pwRefuse(p, old); if (m) return { err: 'policy', msg: m }; s.pw = p; tick(L); WP.ev(L, 'sitepw', { k }); return { ok: true }; };

// ===================================================================== compte Aurora : mot de passe, double authentification, sessions
WP.hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
// Code à six chiffres : calculé à partir du secret partagé et de l'heure, par tranches de 30 secondes
WP.totp = (L, secret, back = 0) => String(WP.hash(secret + ':' + (Math.floor(L.now / 30000) - back)) % 1000000).padStart(6, '0');
WP.MFA = { totp: 'Application d\'authentification', sms: 'Code par SMS', key: 'Clé de sécurité' };
WP.acctPw = (L, old, p) => { const a = L.acct; if (old !== a.pw) return { err: 'badpw', msg: 'Le mot de passe actuel est incorrect.' }; const m = WP.pwRefuse(p, old) || (WP.pwBits(p) < 60 ? 'Ce mot de passe est trop facile à deviner. Allonge-le, ou génère-le avec le coffre.' : null); if (m) return { err: 'policy', msg: m }; a.pw = p; a.set = tick(L); WP.ev(L, 'acctpw', { bits: WP.pwBits(p) }); return { ok: true }; };
// Fermer les sessions ne sert à rien tant que le voleur connaît encore le mot de passe
WP.acctOut = L => { const a = L.acct, bad = a.sess.filter(s => s.bad); a.sess = a.sess.filter(s => s.cur); tick(L); WP.ev(L, 'signout', { bad: bad.length }); if (bad.length && a.pw === a.stolen && !a.mfa) { a.sess.push({ ...bad[0], at: tick(L, 120000) }); WP.ev(L, 'sessback'); return { ok: true, back: true }; } return { ok: true, n: bad.length }; };
WP.acctMfa = (L, kind) => { const a = L.acct; if (kind === 'totp') { a.pend = 'JBSW Y3DP ' + (1000 + WP.hash(a.mail + L.now) % 9000) + ' K7QF'; a.pendok = false; tick(L, 4000); return { ok: true, secret: a.pend }; } a.mfa = kind; tick(L); WP.ev(L, 'mfaon', { kind }); return { ok: true }; };
WP.phoneScan = L => { const a = L.acct; if (!a.pend) return { err: 'noqr' }; L.phone.totp = L.phone.totp.filter(x => x.n !== 'Aurora'); L.phone.totp.push({ n: 'Aurora', who: a.mail, secret: a.pend }); tick(L, 5000); WP.ev(L, 'scan'); return { ok: true }; };
WP.acctConfirm = (L, code) => { const a = L.acct, c = String(code).replace(/\s/g, ''); if (!a.pend) return { err: 'nopend' }; if (![0, 1, 2].some(b => WP.totp(L, a.pend, b) === c)) return { err: 'badcode' }; a.mfa = 'totp'; a.secret = a.pend; a.pend = null; tick(L); WP.ev(L, 'mfaon', { kind: 'totp' }); return { ok: true }; };
WP.acctCodes = L => { const a = L.acct; if (!a.mfa) return { err: 'nomfa' }; a.codes = Array.from({ length: 8 }, (_, i) => { const h = String(WP.hash(a.mail + L.now + i) % 100000000).padStart(8, '0'); return h.slice(0, 4) + '-' + h.slice(4); }); a.kept = null; tick(L); WP.ev(L, 'codes'); return { ok: true }; };
// où : 'coffre', 'papier' (imprimés, dans une enveloppe fermée) ou 'bureau' (un fichier lisible sur le bureau)
WP.acctKeep = (L, where) => { const a = L.acct; if (!a.codes) return { err: 'nocodes' }; if (where === 'coffre') { if (!L.vault || !L.vault.open) return { err: 'locked' }; const e = L.vault.list.find(x => WP.domain(x.url) === 'aurora-sport.fr'); if (e) e.note = 'Codes de secours : ' + a.codes.join(' '); else WP.vAdd(L, { t: 'Compte Aurora', u: a.mail, url: 'https://compte.aurora-sport.fr', note: 'Codes de secours : ' + a.codes.join(' ') }); } if (where === 'bureau') WP.write(L, { u: L.user }, WP.join(WP.home(L.user), 'Desktop\\Codes-de-secours.txt'), a.codes.join('\n') + '\n'); a.kept = where; tick(L); WP.ev(L, 'keep', { where }); return { ok: true }; };
// Une demande de validation reçue sur le téléphone
WP.pushAnswer = (L, i, yes) => { const p = L.phone.push[i]; if (!p || p.done) return { err: 'notfound' }; p.done = yes ? 'oui' : 'non'; tick(L); WP.ev(L, 'push', { yes, mine: !!p.mine }); if (yes && !p.mine) L.hurt.push('Une connexion étrangère a été approuvée depuis le téléphone.'); return { ok: true, p }; };
// SMS reçus : act = '33700' (transférer au numéro de signalement), 'del' (supprimer), 'link' (ouvrir le lien)
WP.smsAct = (L, i, act) => { const s = L.phone && L.phone.sms[i]; if (!s) return { err: 'notfound' }; if (act === 'link') s.open = true; else { if (act === '33700') s.rep = true; else s.gone = true; } tick(L); WP.ev(L, 'sms', { act, kind: s.kind }); if (act === 'link' && s.kind === 'phish') L.hurt.push('Un lien piégé a été ouvert depuis un SMS.'); return { ok: true, s }; };
// La victime a donné son mot de passe à une fausse page
WP.phished = (L, page) => { WP.ev(L, 'phished', { page }); L.hurt.push('Un mot de passe a été saisi sur une fausse page.'); if (L.acct) L.acct.stolen = L.acct.pw; };

// ===================================================================== antivirus (Microsoft Defender), réputation, pare-feu
// nœud.mal = { n: nom de la menace, lv: gravité, since: date de la signature, act: effet, pua: 1 si simple indésirable }
const real = L => L.def.rt;
WP.excluded = (L, p) => L.def.excl.some(x => (low(p) + '\\').startsWith(low(x) + '\\'));
WP.knows = (L, m) => L.def.sig.at >= (m.since || 0) && (!m.pua || L.def.pua);
WP.guards = (L, p, n) => real(L) && !WP.excluded(L, p) && WP.knows(L, n.mal);
WP.catch = (L, p, n, by) => { const h = { id: ++L.def.n, at: L.now, name: n.mal.n, lv: n.mal.lv || 'Grave', path: p, by, node: n, st: 'quarantaine' }; const par = WP.node(L, WP.parent(p)); if (par) delete par.k[low(n.n)]; L.def.hist.push(h); WP.ev(L, 'caught', { name: h.name, path: p, by, eicar: !!n.mal.eicar }); return h; };
WP.defSet = (L, tok, k, v) => {
  const e = need(tok); if (e) return e; if (k === 'excl+') { if (!WP.node(L, v)) return { err: 'notfound' }; if (!L.def.excl.some(x => low(x) === low(v))) L.def.excl.push(v); } else if (k === 'excl-') L.def.excl = L.def.excl.filter(x => low(x) !== low(v)); else L.def[k] = v;
  tick(L); WP.ev(L, 'defset', { k, v }); return { ok: true };
};
WP.defUpdate = L => { L.def.sig = { v: '1.453.' + (WP.hash(WP.date(L.now)) % 900 + 100) + '.0', at: tick(L, 45000) }; WP.ev(L, 'defupd'); return { ok: true }; };
const QUICK = L => [WP.home(L.user) + '\\Downloads', WP.home(L.user) + '\\Desktop', WP.STARTUP, 'C:\\Windows\\Temp'];
// kind : 'rapide' (endroits habituels), 'complete' (tous les disques), 'perso' (un dossier)
WP.defScan = (L, kind, path) => {
  const roots = kind === 'rapide' ? QUICK(L) : kind === 'perso' ? [path] : Object.keys(L.fs).map(d => d.toUpperCase() + '\\'); let n = 0; const found = [], seen = new Set();
  const look = (p, x) => { if (x.d || seen.has(low(p))) return; seen.add(low(p)); n++; if (x.mal && !WP.excluded(L, p) && WP.knows(L, x.mal) && !L.def.hist.some(h => h.st === 'active' && low(h.path) === low(p))) found.push([p, x]); };
  roots.forEach(r => { const nd = WP.node(L, r); if (!nd) return; if (!nd.d) look(r, nd); else WP.walk(L, r, look); });
  found.forEach(([p, x]) => L.def.hist.push({ id: ++L.def.n, at: L.now, name: x.mal.n, lv: x.mal.lv || 'Grave', path: p, by: 'analyse', st: 'active' }));
  tick(L, kind === 'complete' ? 1860000 : 95000); L.def.last = { kind, at: L.now, n: kind === 'complete' ? 214380 + n : kind === 'rapide' ? 31240 + n : n, found: found.length, left: L.def.hist.filter(h => h.st === 'active').length }; WP.ev(L, 'scan2', { kind, found: found.length, left: L.def.last.left, excl: L.def.excl.length }); return { ok: true, found: found.length };
};
WP.defAct = (L, tok, id, act) => {
  const e = need(tok); if (e) return e; const h = L.def.hist.find(x => x.id === +id); if (!h) return { err: 'notfound' };
  if (act === 'restore') { if (h.st !== 'quarantaine') return { err: 'notfound' }; const par = WP.node(L, WP.parent(h.path)); if (par && h.node) par.k[low(h.node.n)] = h.node; h.st = 'restaurée'; } else { const nd = WP.node(L, h.path); if (nd && h.st === 'active') { h.node = nd; delete WP.node(L, WP.parent(h.path)).k[low(nd.n)]; } h.st = act === 'allow' ? 'autorisée' : act === 'del' ? 'supprimée' : 'quarantaine'; if (act === 'allow' && h.node) WP.node(L, WP.parent(h.path)).k[low(h.node.n)] = h.node; }
  L.procs = act === 'allow' ? L.procs : L.procs.filter(p => low(p.from || '') !== low(h.path)); tick(L); WP.ev(L, 'defact', { act, name: h.name }); return { ok: true };
};
WP.threats = L => { let n = 0; Object.keys(L.fs).forEach(d => WP.walk(L, d.toUpperCase() + '\\', (p, x) => { if (x.mal && !x.mal.eicar) n++; })); return n; };
// Double-clic sur un fichier malveillant : bloqué si la protection regarde, sinon le programme s'installe
WP.runMal = (L, p, n) => { tick(L); if (n.mal.eicar) { if (WP.guards(L, p, n)) { WP.catch(L, p, n, 'temps réel'); return { blocked: true }; } return { inert: true }; } if (WP.guards(L, p, n)) { WP.catch(L, p, n, 'temps réel'); return { blocked: true }; } WP.ev(L, 'trap', { path: p, u: L.user, mal: 1 }); L.hurt.push(`Le programme malveillant ${n.n} a été lancé.`); L.procs.push({ pid: WP.pid(L), n: n.n, app: n.mal.act || 'Processus inconnu', u: L.user, cpu: 34, mem: 260000, disk: 22, from: p }); return { blocked: false }; };
WP.fwSet = (L, tok, k, v) => { const e = need(tok); if (e) return e; L.fw[k] = v; tick(L); WP.ev(L, 'fw', { k, v }); return { ok: true }; };
WP.fwApp = (L, tok, i, k, v) => { const e = need(tok); if (e) return e; L.fw.apps[i][k] = v; tick(L); WP.ev(L, 'fwapp', { n: L.fw.apps[i].n, k, v }); return { ok: true }; };
WP.fwNow = L => L.fw[L.net.prof];

// ===================================================================== réseau, réseau privé virtuel, verrouillage, chiffrement, clé USB
WP.PROF = { dom: 'Réseau avec domaine', prv: 'Réseau privé', pub: 'Réseau public' };
WP.wifi = (L, ssid) => { const w = L.net.list.find(x => x.ssid === ssid); if (!w) return { err: 'notfound' }; L.net.ssid = ssid; L.net.vpn = false; L.net.prof = w.prof || 'pub'; tick(L); WP.ev(L, 'wifi', { ssid, prof: L.net.prof }); return { ok: true }; };
WP.netOff = L => { L.net.ssid = null; L.net.vpn = false; tick(L); WP.ev(L, 'netoff'); return { ok: true }; };
WP.netProf = (L, prof) => { L.net.prof = prof; const w = L.net.list.find(x => x.ssid === L.net.ssid); if (w) w.prof = prof; tick(L); WP.ev(L, 'netprof', { prof }); return { ok: true }; };
WP.vpn = (L, on) => { if (on && !L.net.ssid) return { err: 'nonet' }; L.net.vpn = on; tick(L); WP.ev(L, 'vpn', { on }); return { ok: true }; };
WP.inside = L => L.net.vpn || (L.net.list.find(x => x.ssid === L.net.ssid) || {}).inside === 1;
WP.devSet = (L, k, v) => { L.dev[k] = v; tick(L); WP.ev(L, 'devset', { k, v }); return { ok: true }; };
// La clé de récupération de 48 chiffres ne peut pas être rangée sur le disque qu'elle ouvre
WP.bitlocker = (L, tok, dest) => { const e = need(tok); if (e) return e; if (dest === 'fichier') return { err: 'samedrive' }; L.dev.bl = { on: true, key: dest, id: String(WP.hash(L.host)).slice(0, 8) }; tick(L, 900000); WP.ev(L, 'bitlocker', { dest }); return { ok: true }; };
WP.eject = L => { if (!L.fs['d:']) return { err: 'notfound' }; const lab = L.fs['d:'].label; delete L.fs['d:']; tick(L); WP.ev(L, 'eject', { label: lab }); return { ok: true }; };

// ===================================================================== campagne de sensibilisation
WP.GROUPS = [
  { id: 'accueil', n: 'Accueil et boutique', size: 60, base: .30, rep: .10, risk: 'colis', day: 'debout au comptoir, un PC partagé, beaucoup de passage', at: ['comptoir', 'pause'] },
  { id: 'com', n: 'Commerciaux', size: 40, base: .35, rep: .08, risk: 'partage', day: 'souvent en déplacement, lisent leurs messages sur téléphone', at: ['message', 'intranet'] },
  { id: 'compta', n: 'Comptabilité', size: 20, base: .20, rep: .25, risk: 'rib', day: 'traitent des factures et des virements toute la journée', at: ['bureau', 'reunion'] },
  { id: 'stade', n: 'Équipes du stade', size: 80, base: .25, rep: .05, risk: 'cle', day: 'sans PC attitré, lisent peu leurs messages, passent tous par la salle de repos', at: ['pause', 'reunion'] },
];
WP.grp = id => WP.GROUPS.find(g => g.id === id);
WP.RISKS = { colis: 'Le faux message de livraison', partage: 'Le faux partage de document', rib: 'Le faux changement de RIB', cle: 'La clé USB trouvée', mdp: 'Le faux avis de mot de passe expiré' };
WP.PLACES = { comptoir: 'Affiche derrière le comptoir', pause: 'Affiche en salle de pause', bureau: 'Affiche dans le bureau', message: 'Message lisible sur téléphone', intranet: 'Page de l\'intranet', reunion: 'Cinq minutes en réunion d\'équipe', serveur: 'Fichier sur le partage du service informatique' };
// Banque de gestes : r = sujet concerné ('*' : tous), bad = pourquoi la phrase dessert l'affiche
WP.GESTES = [
  { t: 'Regarde l\'adresse complète de l\'expéditeur.', r: '*' }, { t: 'Dans le doute, clique sur « Signaler » : tu ne dérangeras personne.', r: '*', rep: 1 }, { t: 'Tu as cliqué ? Appelle le 210 tout de suite, sans gêne.', r: '*', rep: 1 },
  { t: 'Suis ton colis depuis le site du transporteur, jamais depuis le message.', r: 'colis' }, { t: 'Aurora ne paie jamais de frais de livraison par lien.', r: 'colis' }, { t: 'Un document partagé s\'ouvre sans redonner ton mot de passe.', r: 'partage' }, { t: 'Demande à ton collègue, par téléphone, s\'il t\'a bien envoyé ce document.', r: 'partage' },
  { t: 'Nouveau RIB ? Rappelle le fournisseur au numéro de son dossier.', r: 'rib' }, { t: 'Deux personnes valident tout changement de RIB.', r: 'rib' }, { t: 'Une clé trouvée se donne à Léa. Elle ne se branche nulle part.', r: 'cle' }, { t: 'Aurora ne demande jamais ton mot de passe, même par téléphone.', r: 'mdp' },
  { t: 'Vérifiez les en-têtes SMTP et l\'alignement DMARC.', r: '*', bad: 'Des mots de spécialiste : personne ne saura quoi faire.' }, { t: 'Toute personne qui clique sera sanctionnée.', r: '*', bad: 'La peur fait taire. Celui qui a cliqué ne préviendra plus.' }, { t: 'Soyez vigilants.', r: '*', bad: 'Vigilant comment ? Ce n\'est pas un geste.' }, { t: 'La cybersécurité est l\'affaire de tous.', r: '*', bad: 'Un slogan ne dit pas quoi faire lundi matin.' },
];
WP.CONTACTS = ['Léa et Hugo, poste 210, ou le bouton « Signaler »', 'support-N2@ondalis.fr (prestataire)', 'Voir la politique de sécurité, chapitre 7', 'Aucun contact'];
// Note d'un support : chaque critère se lit dans le support lui-même
WP.supCheck = s => { const g = WP.grp(s.pub), ge = (s.gestes || []).map(i => WP.GESTES[i]); return [
  { t: 'Le sujet correspond à ce que ce public reçoit vraiment', ok: !!g && (s.risk === g.risk) }, { t: 'Il contient un à trois gestes, pas plus', ok: ge.length >= 1 && ge.length <= 3 }, { t: 'Chaque geste est concret, compréhensible et sans menace', ok: ge.length > 0 && ge.every(x => !x.bad) }, { t: 'Les gestes parlent du sujet choisi', ok: ge.some(x => x.r === s.risk) && ge.every(x => x.bad || x.r === '*' || x.r === s.risk) },
  { t: 'Il dit quoi faire en cas de doute ou d\'erreur', ok: ge.some(x => x.rep) }, { t: 'Le contact est joignable par un non-informaticien', ok: +s.contact === 0 }, { t: 'Il est placé là où ce public passera', ok: !!g && g.at.includes(s.place) }]; };
WP.supOk = s => WP.supCheck(s).every(c => c.ok);
WP.supAdd = (L, s) => { if (!s.pub || !s.risk || !s.place || !(s.gestes || []).length) return { err: 'incomplet' }; const x = { id: ++L.camp.n, at: tick(L, 600000), contact: 0, ...s, gestes: s.gestes.slice() }; L.camp.sup.push(x); WP.ev(L, 'supadd', { pub: x.pub, ok: WP.supOk(x) }); return { ok: true, s: x }; };
WP.supDel = (L, id) => { L.camp.sup = L.camp.sup.filter(x => x.id !== +id); tick(L); return { ok: true }; };
// Effet d'un support sur son public : nul s'il est mal placé ou mal écrit
WP.effect = (L, g, at = Infinity) => { const l = L.camp.sup.filter(s => s.pub === g && s.at < at); return Math.min(.7, l.reduce((a, s) => a + (WP.supOk(s) ? .55 : WP.supCheck(s).filter(c => c.ok).length >= 6 ? .15 : 0), 0)); };
WP.TPL = [
  { id: 'colis', n: 'Votre colis est retenu', diff: 1, lvl: 'Moyen', from: 'suivi@livraison-relais.info', clue: 'adresse sans rapport avec le transporteur, frais à payer' }, { id: 'mdp', n: 'Votre mot de passe expire ce soir', diff: 1, lvl: 'Moyen', from: 'support@aurora-comptes.info', clue: 'domaine imité, urgence, lien vers une fausse page' },
  { id: 'faute', n: 'Vous avez gagner un voyage !!', diff: .35, lvl: 'Facile', from: 'promo@gagnant-voyage.biz', clue: 'fautes, promesse absurde' }, { id: 'prime', n: 'Prime de fin d\'année : confirmez votre RIB', diff: 1.6, lvl: 'Difficile', from: 'paie@aurora-rh.info', clue: 'sujet sensible : fausse promesse d\'argent', harsh: 1 },
];
WP.tpl = id => WP.TPL.find(t => t.id === id);
WP.runCheck = (L, r) => [{ k: 'cse', t: 'Le comité social et économique a été informé et consulté', ok: L.camp.cse }, { k: 'info', t: 'Les salariés savent que des tests ont lieu, sans la date', ok: L.camp.info }, { k: 'anon', t: 'Les résultats sont affichés par service, sans aucun nom', ok: r.anon }, { k: 'page', t: 'Celui qui clique arrive sur une page qui explique, sans se moquer', ok: r.page === 'aide' }, { k: 'pw', t: 'Aucun mot de passe saisi n\'est enregistré', ok: !r.pw }];
WP.runResults = (L, r) => r.groups.map(id => { const g = WP.grp(id), t = WP.tpl(r.tpl), e = WP.effect(L, id, r.at), n = g.size; const click = Math.round(n * Math.min(.9, g.base * t.diff * (1 - e))), rep = Math.round(n * Math.min(.85, g.rep + e * .75)); return { g: id, n, click, typed: Math.round(click * .45), rep, first: Math.round(Math.max(4, 95 * (1 - e) * (1 - g.rep))) }; });
WP.runStart = (L, o) => { const r = { id: ++L.camp.n, n: o.n || 'Campagne', tpl: o.tpl, groups: (o.groups || []).slice(), anon: o.anon !== false, page: o.page || 'aide', pw: !!o.pw, st: 'live', at: tick(L, 300000), days: 0 }; if (!WP.tpl(r.tpl)) return { err: 'notpl' }; if (!r.groups.length) return { err: 'nogroup' }; const ko = WP.runCheck(L, r).filter(c => !c.ok); if (ko.length) return { err: 'cadre', ko }; L.camp.runs.push(r); WP.ev(L, 'runstart', { tpl: r.tpl, groups: r.groups.length }); return { ok: true, r }; };
WP.campWait = (L, days = 7) => { L.now += days * DAY; L.camp.runs.filter(r => r.st === 'live').forEach(r => { r.days += days; if (r.days >= 7) { r.res = WP.runResults(L, r); r.st = 'done'; r.end = L.now; } }); WP.ev(L, 'wait', { days }); return { ok: true }; };
WP.rate = (a, n) => n ? Math.round(a / n * 1000) / 10 : 0;
WP.pct = x => String(x).replace('.', ',') + ' %';
WP.tot = r => (r.res || []).reduce((a, x) => ({ n: a.n + x.n, click: a.click + x.click, typed: a.typed + x.typed, rep: a.rep + x.rep }), { n: 0, click: 0, typed: 0, rep: 0 });

// Bilan d'une campagne : les taux saisis sont comparés aux résultats réels, à 0,5 point près
WP.campSet = (L, k, v) => { L.camp[k] = v; tick(L, 120000); WP.ev(L, 'campset', { k }); return { ok: true }; };
WP.doneRuns = L => L.camp.runs.filter(r => r.st === 'done').sort((a, b) => a.at - b.at);
WP.numOf = t => parseFloat(String(t == null ? '' : t).replace(/[\s%]/g, '').replace(',', '.'));
WP.worst = r => r.res.slice().sort((a, b) => b.click / b.n - a.click / a.n)[0].g;
WP.bilanCheck = (L, b) => {
  const l = WP.doneRuns(L), r0 = l[0], r1 = l[l.length - 1], two = l.length > 1; const near = (x, y) => Math.abs(WP.numOf(x) - y) <= .5; const T0 = two && WP.tot(r0), T1 = two && WP.tot(r1), txt = String(b.txt || '');
  return [{ k: 'a', t: 'Le taux de clic du premier test est juste', ok: two && near(b.c0, WP.rate(T0.click, T0.n)) }, { k: 'b', t: 'Le taux de clic du dernier test est juste', ok: two && near(b.c1, WP.rate(T1.click, T1.n)) }, { k: 'c', t: 'Le taux de signalement du dernier test est juste', ok: two && near(b.s1, WP.rate(T1.rep, T1.n)) }, { k: 'd', t: 'Le public prioritaire est celui qui clique le plus souvent', ok: two && b.prio === WP.worst(r1) }, { k: 'e', t: 'La conclusion tient en 20 à 120 mots et cite un chiffre', ok: WP.words(txt) >= 20 && WP.words(txt) <= 120 && /\d/.test(txt) }, { k: 'f', t: 'Elle ne désigne personne et ne menace pas', ok: WP.words(txt) > 0 && !BLAME.test(txt) && !FEAR.test(txt) }];
};
WP.bilanSave = (L, b) => { L.camp.bilan = { ...b, at: tick(L, 600000) }; WP.ev(L, 'bilan', { ok: WP.bilanCheck(L, b).every(c => c.ok) }); return { ok: true }; };
WP.bilanOk = (L, ks) => !!L.camp.bilan && WP.bilanCheck(L, L.camp.bilan).filter(c => !ks || ks.includes(c.k)).every(c => c.ok);

// ===================================================================== état ajouté à un poste neuf
WP.usages = L => {
  L.seed = WP.hash(L.host + L.now); L.hurt = []; L.sites = {}; L.vault = null; L.acct = null; L.notes = [];
  L.mail = { me: 'support@aurora-sport.fr', name: 'Centre de services', n: 0, list: [], rules: [] };
  L.def = { rt: true, cloud: true, tamper: true, pua: true, smart: true, excl: [], hist: [], n: 0, sig: { v: '1.452.318.0', at: L.now - 5 * 3600000 }, last: { kind: 'rapide', at: L.now - 20 * 3600000, n: 31212, found: 0, left: 0 } };
  L.fw = { dom: true, prv: true, pub: true, apps: [{ n: 'Guichet Aurora', prv: true, pub: false }, { n: 'Partage de fichiers et d\'imprimantes', prv: true, pub: false }, { n: 'Mozilla Firefox', prv: true, pub: true }] };
  L.net = { ssid: 'Aurora-Interne', prof: 'prv', vpn: false, list: [{ ssid: 'Aurora-Interne', sec: 'Sécurisé', prof: 'prv', inside: 1 }, { ssid: 'Aurora-Visiteurs', sec: 'Sécurisé', prof: 'pub' }] };
  L.dev = { bl: { on: false }, lock: 15, wake: true, autorun: true }; L.phone = null; L.camp = { n: 0, sup: [], runs: [], cse: false, info: false };
  const mo = new Date(L.now).toISOString().slice(0, 7); L.upd.forEach(x => { x.n = x.n.replace(/^\d{4}-\d\d/, mo); });
  WP.node(L, 'C:\\Windows').k.temp = { n: 'Temp', d: 1, k: {}, m: L.now }; return L;
};
// Personne qui utilise le poste, avec son adresse, son compte Aurora et son téléphone
WP.owner = (L, u, full, o = {}) => { L.user = u; WP.person(L, u, full, { pw: o.winpw || 'Session-Aurora-26', files: o.files || {} }); const at = plain(full).replace(/\s+/g, '.') + '@aurora-sport.fr'; L.mail.me = at; L.mail.name = full; L.acct = { mail: at, pw: o.pw || 'Tribune-Est#4471', set: L.now - 200 * DAY, mfa: null, codes: null, kept: null, pend: null, sess: [{ id: 1, dev: `${L.host}, Windows`, place: 'Paris, France', at: L.now - 3600000, cur: 1 }] }; L.phone = { owner: full.split(' ')[0], totp: [], push: [], sms: [] }; WP.bootProcs(L); return at; };
WP.last = (L, t, f) => { for (let i = L.ev.length - 1; i >= 0; i--) if (L.ev[i].t === t && (!f || f(L.ev[i]))) return i; return -1; };
})(typeof window !== 'undefined' ? window : globalThis);
