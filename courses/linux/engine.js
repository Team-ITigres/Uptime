/* Uptime · Linux pour l'admin — adaptateur window.ENGINE (contrat du SPEC) : terminaux bash simulés, topologie, persistance. */
(function (G) {
'use strict';
const X = G.LXSIM, E = X.engine;
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  session: (L, name) => E.session(L, name),
  exec: (S, line) => E.exec(S, line),
  prompt: S => E.prompt(S),
  help: (S, line) => E.help(S, line),
  complete: (S, line) => E.complete(S, line),
  classify: line => E.classify(line),
  noHelpKey: true,
  tabInfo: (L, name) => E.tabInfo(L, name),
  legend: E.legend,
  drawTopo: (svg, lab, L, sel, RT, esc) => E.drawTopo(svg, lab, L, sel, RT, esc),
  snapshot: L => X.snapshot(L),
  restore: (spec, json) => X.restore(spec, json),
  api: X.api,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
