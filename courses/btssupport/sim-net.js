/* Uptime · Le centre de services (BTS SIO SISR) — le réseau vu d'un PC à dépanner : carte, adresse, DNS, sites, et le logiciel de guichet.
   Complète sim-win.js sans le modifier. L.net = réglages de la carte ; L.lan = ce que le réseau d'Aurora répondrait (fixé par la mission). */
(function (G) {
'use strict';
const WP = G.CSU.win; const { low } = WP;

// Le DNS interne d'Aurora et les noms qu'il connaît : nom → [adresse, état, titre, texte]
WP.DNS_OK = '10.10.10.20';
WP.SITES = {
  'intranet.aurora-sport.fr': ['10.10.10.30', 'ok', 'Intranet d\'Aurora', ['Actualités internes, procédures et annuaire.', 'Soldes d\'hiver : du mercredi 6 janvier au mardi 2 février 2027.']],
  'billetterie.aurora-sport.fr': ['10.10.10.45', 'ok', 'Serveur de billetterie', ['Le service de billetterie répond.', 'Prochain match à domicile : samedi 23 janvier 2027, 20 h.']],
  'parc.aurora-sport.fr': ['10.10.10.32', 'ok', 'Parc et assistance', ['Centre de services : ouvrez un ticket ou consultez la FAQ.']],
  'www.service-public.gouv.fr': ['203.0.113.80', 'ok', 'Site de l\'administration française', ['Page publique, utile pour vérifier que l\'accès à internet fonctionne.']],
  'www.aurora-sport.fr': ['203.0.113.10', 'ok', 'Aurora, le site du club', ['Billets, boutique et actualités.']],
  'commandes.distrinet.example': ['203.0.113.140', 'ok', 'Distrinet : espace client', ['Suivez vos commandes et vos livraisons.']],
};
WP.netInit = (L, o = {}) => {
  L.net = Object.assign({ name: 'Ethernet', mac: '6C-2B-59-3E-10-A4', link: true, mode: 'dhcp', ip: '', gw: '', dnsMode: 'dhcp', dns: [] }, o.net);
  L.lan = Object.assign({ ip: '10.20.60.31', gw: '10.20.60.1', dhcp: true, dns: [WP.DNS_OK], down: {} }, o.lan); return L;
};
// réglages réellement en service
WP.conf = L => {
  const n = L.net, a = L.lan; if (!n.link) return { src: 'media', ip: '', mask: '', gw: '', dns: [] };
  const own = n.mode === 'static' ? { src: 'manuel', ip: n.ip, mask: '255.255.255.0', gw: n.gw } : a.dhcp ? { src: 'dhcp', ip: a.ip, mask: '255.255.255.0', gw: a.gw } : { src: 'apipa', ip: '169.254.71.18', mask: '255.255.0.0', gw: '' };
  own.dns = n.dnsMode === 'static' ? n.dns.slice() : own.src === 'dhcp' ? a.dns.slice() : []; return own;
};
const isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every(x => +x < 256);
WP.isIp = isIp;
// une machine répond-elle ? ok | defaillance (rien n'est parti) | injoignable (personne sur le réseau local) | delai
WP.reach = (L, ip) => {
  const c = WP.conf(L); if (!c.ip || c.src === 'apipa') return 'defaillance'; if (ip === c.ip || ip === '127.0.0.1') return 'ok';
  const local = ip.split('.').slice(0, 3).join('.') === c.ip.split('.').slice(0, 3).join('.'); if (local) return ip === L.lan.gw ? 'ok' : 'injoignable';
  if (c.gw !== L.lan.gw) return 'delai'; const s = Object.values(WP.SITES).find(x => x[0] === ip); return ip === WP.DNS_OK || (s && !L.lan.down[ip]) ? 'ok' : 'delai';
};
WP.resolve = (L, name, srv) => {
  const n = low(name).replace(/\.$/, ''); if (isIp(n)) return { ip: n }; if (n === low(L.host) || n === 'localhost') return { ip: n === 'localhost' ? '127.0.0.1' : WP.conf(L).ip, name: L.host };
  const c = WP.conf(L), list = srv ? [srv] : c.dns; if (!list.length) return { err: 'sans-dns', name: n };
  const up = list.find(d => d === WP.DNS_OK && WP.reach(L, d) === 'ok'); if (!up) return { err: 'muet', name: n, srv: list[0] };
  const s = WP.SITES[n]; return s ? { ip: s[0], name: n, srv: up } : { err: 'inconnu', name: n, srv: up };
};
WP.visit = (L, url) => {
  const m = /^(?:https?:\/\/)?([^\/\s]+)(\/\S*)?$/i.exec(String(url || '').trim()); if (!m) return { err: 'adresse', host: url }; const host = low(m[1]), r = WP.resolve(L, host); if (r.err) return { err: r.err === 'inconnu' ? 'ERR_NAME_NOT_RESOLVED' : WP.conf(L).ip && WP.conf(L).src !== 'apipa' ? 'DNS_PROBE_FINISHED_NO_INTERNET' : 'ERR_INTERNET_DISCONNECTED', host };
  const st = WP.reach(L, r.ip); if (st !== 'ok') return { err: L.lan.down[r.ip] === 503 ? 503 : 'ERR_CONNECTION_TIMED_OUT', host }; const s = Object.values(WP.SITES).find(x => x[0] === r.ip); return s ? { ok: true, host, title: s[2], body: s[3] } : { err: 'ERR_CONNECTION_REFUSED', host };
};
WP.browseTo = (L, url) => { const r = WP.visit(L, url); L.now += 4000; WP.ev(L, 'web', { host: r.host, ok: !!r.ok, err: r.err || '' }); return r; };
// Réglages de la carte : une élévation est nécessaire, comme dans Windows
WP.setNet = (L, tok, p) => {
  if (!tok.el) return { err: 'denied' }; const n = L.net;
  if (p.dnsMode === 'static' && !(p.dns || []).length) return { err: 'param' }; if ((p.dns || []).some(d => !isIp(d)) || (p.mode === 'static' && (!isIp(p.ip || '') || !isIp(p.gw || '')))) return { err: 'param' };
  Object.assign(n, p); if (n.dnsMode === 'dhcp') n.dns = []; if (n.mode === 'dhcp') { n.ip = ''; n.gw = ''; } L.now += 9000; WP.ev(L, 'net', { ...p, u: tok.u }); return { ok: true };
};

// ===================================================================== logiciel de guichet (Billetix) : un programme, un fichier de réglages, un serveur
WP.REPO['Billetix.Guichet'] = { n: 'Billetix Guichet 9', pub: 'Billetix', v: '9.6.2', sz: 92, lic: 'Payante (abonnement par poste)', dir: 'Billetix\\Guichet', exe: 'Guichet.exe', tag: 'billetix', url: 'https://intranet.aurora-sport.fr/logiciels', src: 'aurora' };
WP.REPO['7zip.7zip'].v = '26.00'; delete WP.REPO['Aurora.Guichet'];
WP.INI = 'C:\\ProgramData\\Billetix\\guichet.ini';
WP.iniText = (srv, n) => `; Billetix Guichet 9 : réglages du poste\n; Fichier lu à chaque démarrage du logiciel\n[serveur]\nadresse=${srv}\nport=443\n\n[guichet]\nnumero=${n}\nimprimante=IMP-BIL-01\n`;
WP.iniGet = (L, k) => { const n = WP.node(L, WP.INI); const m = n && new RegExp('^\\s*' + k + '\\s*=\\s*(.*?)\\s*$', 'im').exec(n.x || ''); return m ? m[1] : ''; };
WP.guichet = (L, n, { v = '9.6.2', srv = 'billetterie.aurora-sport.fr', broken } = {}) => {
  WP.install(L, 'Billetix.Guichet', v); WP.app(L, 'Billetix.Guichet').at = L.now - 86400000 * 30; if (broken) L.broken['Billetix.Guichet'] = broken;
  WP.fill(L, WP.node(L, 'C:\\ProgramData'), { 'Billetix/': { 'guichet.ini': WP.iniText(srv, n) } }, L.now - 86400000 * 30); return L;
};
// ce que l'application affiche une fois ouverte ; null : elle n'a rien de particulier à dire
WP.appState = (L, id) => {
  if (id !== 'Billetix.Guichet') return null; const h = WP.iniGet(L, 'adresse'), r = h && WP.resolve(L, h);
  if (!h) return { ok: false, t: 'Fichier de réglages illisible', d: 'La ligne « adresse= » est introuvable dans guichet.ini.' }; if (r.err === 'inconnu') return { ok: false, t: 'Connexion au serveur impossible', d: `Le serveur « ${h} » est introuvable. (Code BTX-104)` };
  if (r.err || WP.reach(L, r.ip) !== 'ok') return { ok: false, t: 'Connexion au serveur impossible', d: `Aucune réponse de « ${h} ». (Code BTX-110)` }; if (r.name !== 'billetterie.aurora-sport.fr') return { ok: false, t: 'Connexion refusée', d: `« ${h} » n'est pas un serveur de billetterie. (Code BTX-120)` };
  return { ok: true, t: `Guichet ${WP.iniGet(L, 'numero')} ouvert`, d: `Connecté à ${h}. Prêt à vendre.` };
};
WP.appOk = (L, id) => { const a = WP.app(L, id); if (!a || (L.broken[id] && WP.vcmp(a.v, L.broken[id]) <= 0)) return false; const s = WP.appState(L, id); return !s || s.ok; };
WP.setDefault = (L, name) => { L.printers.forEach(p => { p.def = p.n === name; }); L.now += 4000; WP.ev(L, 'defprinter', { p: name }); };
})(typeof window !== 'undefined' ? window : globalThis);
