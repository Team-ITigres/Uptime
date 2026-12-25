/* Uptime — lab blanc CCIE : durées, notation, déroulement, historique (sans DOM). La vue est app/views/lab.js.
   Données : certif/ccie/des-<n>.js (scénarios Design) et certif/ccie/doo-<xdom>-<n>.js (sections Deploy, Operate and Optimize),
   chargées à l'ouverture de #lab-ccie. Format et règles d'écriture : tools/certif/LAB.md.
   Progression, dans P.exams.ccie :
   - run  : lab en cours { full lab complet, n son numéro, des, doo [sections], ph phase, t0, end, sec secondes passées, s graine,
            i question affichée, a { question : réponse }, st { section : { snap, j, … } }, x temps écoulé } ;
            phases : des, pause (entre les deux modules), doo, end (remis, pas encore noté) ;
   - hist : 10 dernières tentatives notées, la plus récente d'abord (de quoi relire leur bilan).
   Les sauvegardes d'état des sections vivent dans run.st, donc hors de P.labs : le nettoyage de store.js (3 dernières missions) ne
   les voit pas. Elles pèsent 100 Ko au plus chacune et disparaissent avec run, à la remise. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, EX = U.exam;
const TID = 'ccie', DES_MIN = 90, DOO_MIN = { net: 45, sdi: 40, trans: 25, serv: 20, auto: 20 }, HIST = 10;
// Fichiers existants. ON : publié. DRAFT : amorce ou brouillon, visible seulement en mode développeur (U.dev).
// Un lab complet n° 1 = des-1 et les cinq doo-<xdom>-1. Sans fichier publié, la page de la certification dit « bientôt ».
const DRAFT = 0, ON = 1;
const FILES = { 'des-1': ON, 'doo-net-1': ON, 'doo-sdi-1': ON, 'doo-trans-1': ON, 'doo-serv-1': ON, 'doo-auto-1': ON };
// Repères maison (l'éditeur ne publie aucun seuil) : MARK au total, MIN dans chaque module
const LB = U.lab = { TID, MARK: .8, MIN: .65 };

const ids = () => Object.keys(FILES).filter(k => FILES[k] || U.dev);
const doms = () => M.track(TID).domains;
LB.kind = id => id.split('-')[0];
LB.dom = id => doms().find(d => d.id === id.split('-')[1]);
LB.mins = id => LB.kind(id) === 'des' ? DES_MIN : DOO_MIN[id.split('-')[1]];
LB.open = () => ids().length > 0;
LB.list = kind => ids().filter(k => LB.kind(k) === kind);
// Labs complets : un scénario et une section par domaine. Incomplet : proposé en mode développeur seulement, avec ce qui existe.
LB.fulls = () => LB.list('des').map(des => {
  const n = des.split('-')[1], doo = doms().map(d => `doo-${d.id}-${n}`).filter(k => ids().includes(k));
  return { n, des, doo, ok: doo.length === doms().length };
}).filter(f => f.ok || (U.dev && f.doo.length));
LB.minsOf = f => (f.des ? DES_MIN : 0) + f.doo.reduce((a, k) => a + LB.mins(k), 0);

// ------------------------------------------------------------ données
LB.data = id => ((G.UPTIME_LAB || {})[TID] || {})[id];
LB.load = async () => {
  const r = LB.run(), want = [...new Set(ids().concat(r ? [r.des, ...r.doo].filter(k => k in FILES) : []))];
  try {
    await Promise.all(want.filter(k => !LB.data(k)).map(k => U.loader.file(`certif/${TID}/${k}.js`).then(() => { if (!LB.data(k)) throw new Error('données absentes : ' + k); })));
  } catch (e) { console.warn('[uptime] lab', e && e.message); return false; }
  if (r && [r.des, ...r.doo].some(k => k && !LB.data(k))) LB.drop(); // fichier retiré depuis : ce lab ne peut plus être noté
  return true;
};
// Définition de mission d'une section, prête pour createLab ; le moteur du cours doit être chargé (build() peut s'en servir)
LB.mission = id => ({ ...LB.data(id).build(), id, n: 0, title: LB.data(id).title, level: 'Lab blanc' });

// ------------------------------------------------------------ déroulement
const rec = () => { const E = U.store.P.exams, r = E[TID] && typeof E[TID] === 'object' ? E[TID] : (E[TID] = {}); if (!Array.isArray(r.hist)) r.hist = []; return r; };
LB.run = () => rec().run || null;
LB.hist = () => rec().hist;
const enter = (r, ph) => { const now = Date.now(), min = ph === 'des' ? DES_MIN : r.doo.reduce((a, k) => a + LB.mins(k), 0); r.ph = ph; r.t0 = now; r.end = now + min * 60e3; };
LB.start = f => { // f : { full, n, des, doo }
  const r = { full: f.full ? 1 : 0, n: f.n, des: f.des || null, doo: f.doo || [], sec: 0, s: EX.seed(), i: 0, a: {}, st: {} };
  enter(r, r.des ? 'des' : 'doo'); rec().run = r; U.store.save(true); return r;
};
LB.drop = () => { rec().run = null; U.store.save(true); };
// Fin de la phase en cours (terminée, ou temps écoulé)
LB.next = () => {
  const r = LB.run(), now = Date.now(); if (!r || (r.ph !== 'des' && r.ph !== 'doo')) return;
  if (now >= r.end) r.x = 1; r.sec += Math.round((Math.min(now, r.end) - r.t0) / 1000);
  r.t = Math.min(now, r.end); r.ph = r.ph === 'des' && r.doo.length ? 'pause' : 'end'; U.store.save(true);
};
LB.go = () => { const r = LB.run(); if (r && r.ph === 'pause') { enter(r, 'doo'); U.store.save(true); } };
LB.tick = () => { const r = LB.run(); if (!r || (r.ph !== 'des' && r.ph !== 'doo') || Date.now() < r.end) return false; LB.next(); return true; };
LB.left = () => (LB.run().end - Date.now()) / 1000;
// Page où se poursuit le lab en cours
LB.href = () => { const r = LB.run(); return !r ? 'lab-ccie' : r.ph === 'end' ? 'lab-ccie-bilan' : r.ph === 'des' ? 'lab-ccie-des' : r.full ? 'lab-ccie-doo' : 'lab-ccie-s-' + r.doo[0].slice(4); };
LB.state = id => { const r = LB.run(); return r.st[id] ||= {}; };
LB.reset = id => { LB.run().st[id] = {}; U.store.save(true); };
const touched = s => !!s && (s.snap != null || !!(s.j && s.j.length));
LB.touched = id => touched(LB.run().st[id]);

// ------------------------------------------------------------ notation
// Question du module Design : tout ou rien. Association : « 2,0,1 », une proposition par ligne.
LB.full = (q, ans) => q.rows ? !!ans && String(ans).split(',').length === q.rows.length && !/(^|,)(,|$)/.test(ans) : String(ans || '').length === EX.need(q);
LB.right = (q, ans) => q.rows ? String(ans || '') === q.rows.map(r => r.a).join(',') : EX.right(q, ans);
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
const domOfPt = pt => doms().find(d => parseInt(d.n, 10) === parseInt(pt, 10)).id;
// État final d'une section : sauvegarde reprise, sinon journal rejoué sur un labo neuf. Renvoie [1, 0, …], une valeur par tâche.
// Une tâche « ne pas casser » (keep) est vraie au départ : elle ne compte que si une autre tâche de la section est réussie.
LB.check = (id, s) => {
  const E = U.reg[LB.data(id).engine].engine, lab = LB.mission(id); let L = null;
  if (s.snap != null) { try { L = E.restore(lab, s.snap); } catch (e) { console.warn('[uptime] lab', id, e); } }
  if (!L) { L = E.createLab(lab); const S = {}; for (const { r, l } of s.j || []) { try { E.exec(S[r] ||= E.session(L, r), l); } catch (e) { /* commande sans effet */ } } }
  const ok = lab.objectives.map(o => { try { return o.c(L, E.api) ? 1 : 0; } catch (e) { return 0; } });
  return ok.some((v, k) => v && !lab.objectives[k].keep) ? ok : ok.map(() => 0);
};
// Note un lab remis et l'ajoute à l'historique, une seule fois. Faux si le moteur d'une section n'a pas pu être chargé.
let busy = null;
LB.settle = () => busy || (busy = grade().finally(() => { busy = null; }));
async function grade() {
  const r = LB.run(); if (!r || r.ph !== 'end') return true;
  for (const id of r.doo) if (touched(r.st[id]) && !(await U.loader.load(LB.data(id).engine))) return false;
  if (LB.run() !== r) return grade(); // progression remplacée entre-temps (compte synchronisé)
  const h = { t: r.t, full: r.full, n: r.n, sec: r.sec, s: r.s, m: {}, d: {}, doo: {} }; if (r.x) h.x = 1;
  const add = (dom, got, max) => { const d = h.d[dom] ||= [0, 0]; d[0] = +(d[0] + got).toFixed(3); d[1] = +(d[1] + max).toFixed(3); };
  if (r.des) {
    const Q = LB.data(r.des).qs, tot = sum(Q, q => q.pts); h.des = r.des; h.a = {}; let got = 0;
    for (const q of Q) { const ok = LB.right(q, r.a[q.id]); if (r.a[q.id]) h.a[q.id] = r.a[q.id]; if (ok) got += q.pts; add(domOfPt(q.pt), ok ? q.pts / tot * DES_MIN : 0, q.pts / tot * DES_MIN); }
    h.m.des = [got, tot];
  }
  if (r.doo.length) {
    const tot = sum(r.doo, id => LB.dom(id).weight), min = sum(r.doo, LB.mins); let all = 0;
    for (const id of r.doo) {
      const ok = touched(r.st[id]) ? LB.check(id, r.st[id]) : [], O = ok.length ? LB.mission(id).objectives : [], got = sum(O.filter((o, k) => ok[k]), o => o.pts);
      h.doo[id] = [ok.join(''), got]; all += got; add(LB.dom(id).id, got / tot * min, LB.dom(id).weight / tot * min);
    }
    h.m.doo = [all, tot];
  }
  const c = rec(); c.run = null; c.hist.unshift(h); c.hist.length = Math.min(c.hist.length, HIST);
  U.store.touch(0); U.store.addXP(Math.round(LB.note(h) * sum(Object.values(h.d), d => d[1]))); U.store.save(true); return true;
}
// Note globale : chaque module pèse sa durée (1 h 30 et 2 h 30 pour un lab complet)
LB.note = h => { const D = Object.values(h.d), max = sum(D, d => d[1]); return max ? sum(D, d => d[0]) / max : 0; };
LB.part = (h, k) => h.m[k] ? h.m[k][0] / h.m[k][1] : null;
LB.pass = h => LB.note(h) >= LB.MARK - 1e-9 && ['des', 'doo'].every(k => !h.m[k] || LB.part(h, k) >= LB.MIN);
})(window);
