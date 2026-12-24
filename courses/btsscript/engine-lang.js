/* Uptime · Premiers scripts d'administration — PowerShell, partie 1/4 : le langage (sans DOM). Copie adaptée du cours « powershell ».
   Analyseur syntaxique, types, portées, évaluation, instructions et paramètres. Ajouts : numéros de ligne, erreurs qui n'arrêtent
   pas le script (comme dans le vrai PowerShell), affichage dans l'ordre, exécution pas à pas.
   Ordre de chargement : engine-lang.js, engine-cmdlets.js, engine-admin.js, engine.js. */
(function (G) {
'use strict';
const PW = G.BSX.PW;
const { MIN, H, D, gid, pad } = PW.util;
const { isWinHost, normPath, baseName } = PW.fs;
// Fonctions internes partagées entre les parties du moteur (remplies par chaque partie à son chargement).
const K = PW.core = {};
// runCmd est défini dans une partie chargée plus tard : résolu à l'appel.
const runCmd = (...a) => K.runCmd(...a);


// ===================================================================== erreurs et signaux de flux
class PSError extends Error {
  constructor(msg, o = {}) {
    super(msg);
    Object.assign(this, o);
    this.isPSError = true;
  }
}
class ReturnSignal { constructor(val) { this.val = val; } }
class ExitSignal { constructor(code) { this.code = code; } }
class AskSignal { constructor(q, secret) { this.q = q; this.secret = secret; this.isAsk = true; } }
class BreakSignal {}
class ContinueSignal {}

const parseErr = (msg, src, pos, len) => new PSError(msg, { parse: true, src, pos: pos || 0, len: len || 1 });
const graphErr = (cmd, msg, status, code) => new PSError(msg, { cmd, status, code, graph: true });

// ===================================================================== analyseur syntaxique PowerShell 7
function Parser(src) {
  this.s = String(src || '').replace(/\r\n/g, '\n');
  this.i = 0;
}
const P = Parser.prototype;

P.peek = function (o = 0) { return this.s[this.i + o]; };
P.eof = function () { return this.i >= this.s.length; };
P.err = function (msg, pos, len) { throw parseErr(msg, this.s, pos == null ? this.i : pos, len); };

P.ws = function (nl = true) {
  while (this.i < this.s.length) {
    const c = this.s[this.i];
    if (c === ' ' || c === '\t' || (nl && c === '\n')) { this.i++; continue; }
    if (c === '`' && this.s[this.i + 1] === '\n') { this.i += 2; continue; }
    if (c === '<' && this.s[this.i + 1] === '#') {
      const end = this.s.indexOf('#>', this.i + 2);
      this.i = end >= 0 ? end + 2 : this.s.length;
      continue;
    }
    if (c === '#') {
      while (this.i < this.s.length && this.s[this.i] !== '\n') this.i++;
      continue;
    }
    break;
  }
};

P.word = function () {
  const m = /^[A-Za-z_][\w.-]*/.exec(this.s.slice(this.i));
  if (!m) return null;
  this.i += m[0].length;
  return m[0];
};

P.readAttrBlock = function () {
  // Lit un bloc [Attr(...)] équilibré en parenthèses/crochets
  const st = this.i;
  if (this.peek() !== '[') return null;
  let depthB = 0, depthP = 0, j = this.i;
  while (j < this.s.length) {
    const ch = this.s[j];
    if (ch === "'" || ch === '"') {
      const q = ch; j++;
      while (j < this.s.length && this.s[j] !== q) { if (q === '"' && this.s[j] === '`') j++; j++; }
      j++; continue;
    }
    if (ch === '[') depthB++;
    else if (ch === ']') { depthB--; if (depthB === 0 && depthP === 0) { j++; break; } }
    else if (ch === '(') depthP++;
    else if (ch === ')') depthP = Math.max(0, depthP - 1);
    j++;
  }
  const raw = this.s.slice(st + 1, j - 1).trim();
  this.i = j;
  return raw;
};

P.parseParamBlock = function () {
  // Suppose que le mot 'param' vient d'être lu et qu'on est devant '('
  this.ws(true);
  if (this.peek() !== '(') this.err("Missing '(' after 'param'.");
  this.i++;
  const params = [];
  for (;;) {
    this.ws(true);
    if (this.eof()) this.err("Missing ')' in parameter list.");
    if (this.peek() === ')') { this.i++; break; }
    const attrs = [];
    while (this.peek() === '[') {
      attrs.push(this.readAttrBlock());
      this.ws(true);
    }
    if (this.peek() !== '$') this.err("Expected '$variable' in param() declaration.");
    const v = this.variable();
    this.ws(true);
    let def = null;
    if (this.peek() === '=') {
      this.i++;
      this.ws(true);
      def = this.argumentExpression();
    }
    params.push(buildParamMeta(v.name, attrs, def));
    this.ws(true);
    if (this.peek() === ',') { this.i++; continue; }
    if (this.peek() === ')') { this.i++; break; }
  }
  return params;
};

function buildParamMeta(name, attrs, def) {
  const meta = {
    name,
    type: null,
    mandatory: false,
    fromPipe: false,
    fromPipeProp: false,
    validateSet: null,
    validateNotNullOrEmpty: false,
    validateRange: null,
    validatePattern: null,
    isSwitch: false,
    def,
  };
  for (const a of attrs) {
    if (/^Parameter\b/i.test(a)) {
      if (/Mandatory(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a)) meta.mandatory = true;
      if (/ValueFromPipeline(?:\s*=\s*\$true|\b(?!ByPropertyName|\s*=\s*\$false))/i.test(a)) meta.fromPipe = true;
      if (/ValueFromPipelineByPropertyName(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a)) meta.fromPipeProp = true;
    } else if (/^ValidateSet\s*\(([\s\S]*)\)$/i.test(a)) {
      const inner = /^ValidateSet\s*\(([\s\S]*)\)$/i.exec(a)[1];
      meta.validateSet = inner.split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    } else if (/^ValidateNotNullOrEmpty/i.test(a)) {
      meta.validateNotNullOrEmpty = true;
    } else if (/^ValidatePattern\s*\(([\s\S]*)\)$/i.test(a)) {
      meta.validatePattern = /^ValidatePattern\s*\(([\s\S]*)\)$/i.exec(a)[1].trim().replace(/^['"]|['"]$/g, '');
    } else if (/^ValidateRange\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/i.test(a)) {
      const m = /^ValidateRange\s*\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)$/i.exec(a);
      meta.validateRange = [Number(m[1]), Number(m[2])];
    } else if (/^switch$/i.test(a)) {
      meta.isSwitch = true;
      meta.type = 'switch';
    } else if (!/\(/.test(a)) {
      meta.type = a.trim().toLowerCase();
    }
  }
  return meta;
}

P.scriptBody = function (end) {
  this.ws(true);
  const topAttrs = [];
  // [CmdletBinding(...)] éventuel en tête de fonction ou script
  while (this.peek() === '[') {
    const save = this.i;
    const raw = this.readAttrBlock();
    if (/^(CmdletBinding|OutputType|Alias)\b/i.test(raw || '')) {
      topAttrs.push(raw);
      this.ws(true);
    } else {
      this.i = save;
      break;
    }
  }
  let params = null;
  const pm = /^param\s*(?=\()/i.exec(this.s.slice(this.i));
  if (pm) {
    this.i += pm[0].length;
    params = this.parseParamBlock();
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
  }
  // Blocs begin / process / end ou instructions directes
  const blocks = { begin: null, process: null, end: null, stmts: null };
  let hasNamedBlock = false;
  for (;;) {
    const save = this.i;
    this.ws(true);
    const bm = /^(begin|process|end)\s*\{/i.exec(this.s.slice(this.i));
    if (!bm) { this.i = save; break; }
    hasNamedBlock = true;
    const bname = bm[1].toLowerCase();
    this.i += bm[0].length;
    blocks[bname] = this.statements('}');
    this.i++; // '}'
  }
  if (!hasNamedBlock) {
    blocks.stmts = this.statements(end);
  } else {
    this.ws(true);
    if (end && this.peek() !== end) this.err(`Expected '${end}' after function blocks.`);
  }
  const shouldProcess = topAttrs.some(a => /SupportsShouldProcess(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a));
  const cmdletBinding = topAttrs.length > 0 || shouldProcess;
  return { topAttrs, cmdletBinding, shouldProcess, params, blocks };
};

P.statements = function (end) {
  const out = [];
  for (;;) {
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.eof()) {
      if (end) this.err(`Missing closing '${end}' in statement block.`, this.s.length);
      break;
    }
    if (end && this.peek() === end) break;
    out.push(this.statement());
    this.ws(false);
    if (!this.eof() && ![';', '\n', end].includes(this.peek())) {
      this.err(`Unexpected token '${this.s.slice(this.i).split(/\s/)[0]}' in expression or statement.`);
    }
  }
  return out;
};

P.lineAt = function (i) { let n = 1; for (let k = 0; k < i; k++) if (this.s[k] === '\n') n++; return n; };
P.statement = function () {
  this.ws(true);
  const i0 = this.i, st = this.statement0();
  if (this.track && st && typeof st === 'object') { st.ln = this.lineAt(i0); st.src = this.s.slice(i0, this.i).split('\n')[0]; }
  return st;
};
P.statement0 = function () {
  // function Name { ... } ou function Name($a, $b) { ... }
  const fm = /^function\s+([A-Za-z_][\w:-]*)\s*/i.exec(this.s.slice(this.i));
  if (fm) {
    this.i += fm[0].length;
    const fnName = fm[1].replace(/^(global|script|local):/i, '');
    let inlineParams = null;
    if (this.peek() === '(') {
      inlineParams = this.parseParamBlock();
      this.ws(true);
    }
    if (this.peek() !== '{') this.err("Missing function body '{ ... }'.");
    this.i++;
    const body = this.scriptBody('}');
    this.i++;
    if (inlineParams && !body.params) body.params = inlineParams;
    return { k: 'func', name: fnName, body };
  }

  // try { ... } catch [Type] { ... } finally { ... }
  if (/^try\s*\{/i.test(this.s.slice(this.i))) {
    this.i += /^try\s*\{/i.exec(this.s.slice(this.i))[0].length;
    const tryBody = this.statements('}');
    this.i++;
    const catches = [];
    let fin = null;
    for (;;) {
      const save = this.i;
      this.ws(true);
      if (/^catch\b/i.test(this.s.slice(this.i))) {
        this.i += 5;
        this.ws(true);
        const types = [];
        while (this.peek() === '[') {
          types.push(this.readAttrBlock());
          this.ws(true);
          if (this.peek() === ',') { this.i++; this.ws(true); }
        }
        if (this.peek() !== '{') this.err("Missing '{' after catch.");
        this.i++;
        const cb = this.statements('}');
        this.i++;
        catches.push({ types, body: cb });
        continue;
      }
      if (/^finally\s*\{/i.test(this.s.slice(this.i))) {
        this.i += /^finally\s*\{/i.exec(this.s.slice(this.i))[0].length;
        fin = this.statements('}');
        this.i++;
      } else {
        this.i = save;
      }
      break;
    }
    if (!catches.length && !fin) this.err('The Try statement is missing its Catch or Finally block.');
    return { k: 'try', tryBody, catches, fin };
  }

  // throw ...
  if (/^throw(?![\w-])/i.test(this.s.slice(this.i))) {
    this.i += 5;
    this.ws(false);
    if (this.eof() || [';', '\n', '}'].includes(this.peek())) return { k: 'throw', e: null };
    return { k: 'throw', e: this.pipeline() };
  }

  // return ...
  if (/^return(?![\w-])/i.test(this.s.slice(this.i))) {
    this.i += 6;
    this.ws(false);
    if (this.eof() || [';', '\n', '}'].includes(this.peek())) return { k: 'return', e: null };
    return { k: 'return', e: this.pipeline() };
  }

  if (/^exit(?![\w-])/i.test(this.s.slice(this.i))) {
    this.i += 4;
    this.ws(false);
    if (this.eof() || [';', '\n', '}'].includes(this.peek())) return { k: 'exit', e: null };
    return { k: 'exit', e: this.pipeline() };
  }

  if (/^break(?![\w-])/i.test(this.s.slice(this.i))) { this.i += 5; return { k: 'break' }; }
  if (/^continue(?![\w-])/i.test(this.s.slice(this.i))) { this.i += 8; return { k: 'continue' }; }

  // foreach ($x in $coll) { ... }
  const fem = /^foreach\s*\(/i.exec(this.s.slice(this.i));
  if (fem) {
    this.i += fem[0].length;
    this.ws(true);
    if (this.peek() !== '$') this.err('Missing variable name after foreach.');
    const v = this.variable();
    this.ws(true);
    const w = this.word();
    if (!w || w.toLowerCase() !== 'in') this.err("Missing 'in' after variable in foreach loop.");
    this.ws(true);
    const coll = this.pipeline();
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing closing ')' in foreach statement.");
    this.i++;
    this.ws(true);
    if (this.peek() !== '{') this.err("Missing opening '{' in foreach body.");
    this.i++;
    const body = this.statements('}');
    this.i++;
    return { k: 'foreach', v: v.name, coll, body };
  }

  // for ($i = 0; $i -lt 5; $i++) { ... }
  const fom = /^for\s*\(/i.exec(this.s.slice(this.i));
  if (fom) {
    this.i += fom[0].length;
    this.ws(true);
    const init = this.peek() === ';' ? null : this.statement();
    this.ws(true); if (this.peek() === ';') this.i++;
    this.ws(true);
    const cond = this.peek() === ';' ? null : this.pipeline();
    this.ws(true); if (this.peek() === ';') this.i++;
    this.ws(true);
    const step = this.peek() === ')' ? null : this.statement();
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing ')' in for loop.");
    this.i++;
    this.ws(true);
    if (this.peek() !== '{') this.err("Missing '{' in for loop.");
    this.i++;
    const body = this.statements('}');
    this.i++;
    return { k: 'for', init, cond, step, body };
  }

  // do { ... } while (...)
  const dm = /^do\s*\{/i.exec(this.s.slice(this.i));
  if (dm) {
    this.i += dm[0].length;
    const body = this.statements('}');
    this.i++;
    this.ws(true);
    const kw = (this.word() || '').toLowerCase();
    this.ws(true);
    if (!/^(while|until)$/.test(kw) || this.peek() !== '(') this.err('Missing while or until keyword in do loop.');
    this.i++;
    const cond = this.pipeline();
    this.ws(true);
    this.i++;
    return { k: 'do', cond, body, until: kw === 'until' };
  }

  // while (...) { ... }
  const wm = /^while\s*\(/i.exec(this.s.slice(this.i));
  if (wm) {
    this.i += wm[0].length;
    this.ws(true);
    const cond = this.statement();
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing ')' in while statement.");
    this.i++;
    this.ws(true);
    if (this.peek() !== '{') this.err("Missing '{' in while body.");
    this.i++;
    const body = this.statements('}');
    this.i++;
    return { k: 'while', cond, body };
  }

  // if (...) { ... } elseif (...) { ... } else { ... }
  const im = /^if\s*\(/i.exec(this.s.slice(this.i));
  if (im) {
    this.i += im[0].length;
    this.ws(true);
    const cond = this.statement(); // une affectation est permise ici : « if ($n = 5) » range 5, puis lit 5
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing closing ')' after expression in 'if' statement.");
    this.i++;
    this.ws(true);
    if (this.peek() !== '{') this.err("Missing statement block after if ( condition ).");
    this.i++;
    const body = this.statements('}');
    this.i++;
    const node = { k: 'if', branches: [[cond, body]], els: null };
    for (;;) {
      const save = this.i;
      this.ws(true);
      const em = /^(elseif\s*\(|else\s*\{)/i.exec(this.s.slice(this.i));
      if (!em) { this.i = save; break; }
      this.i += em[0].length;
      if (/^elseif/i.test(em[0])) {
        this.ws(true);
        const c2 = this.statement();
        this.ws(true);
        if (this.peek() !== ')') this.err("Missing ')' in elseif.");
        this.i++;
        this.ws(true);
        if (this.peek() !== '{') this.err("Missing '{' in elseif.");
        this.i++;
        const b2 = this.statements('}');
        this.i++;
        node.branches.push([c2, b2]);
      } else {
        node.els = this.statements('}');
        this.i++;
        break;
      }
    }
    return node;
  }

  // switch [-Regex|-Wildcard] ($val) { 'a' { ... } default { ... } }
  const swm = /^switch\b/i.exec(this.s.slice(this.i));
  if (swm && /^switch\s+(-[A-Za-z]+\s+)*\(/i.test(this.s.slice(this.i))) {
    this.i += 6;
    let mode = 'exact';
    for (;;) {
      this.ws(true);
      const fl = /^-(Regex|Wildcard|Exact|CaseSensitive)\b/i.exec(this.s.slice(this.i));
      if (!fl) break;
      if (/regex/i.test(fl[1])) mode = 'regex';
      else if (/wildcard/i.test(fl[1])) mode = 'wildcard';
      this.i += fl[0].length;
    }
    this.ws(true);
    if (this.peek() !== '(') this.err("Missing '(' in switch statement.");
    this.i++;
    const val = this.pipeline();
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing ')' in switch statement.");
    this.i++;
    this.ws(true);
    if (this.peek() !== '{') this.err("Missing '{' in switch body.");
    this.i++;
    const cases = [];
    let defCase = null;
    for (;;) {
      this.ws(true);
      while (this.peek() === ';') { this.i++; this.ws(true); }
      if (this.peek() === '}') { this.i++; break; }
      if (this.eof()) this.err("Missing '}' in switch statement.");
      if (/^default\s*\{/i.test(this.s.slice(this.i))) {
        this.i += /^default\s*\{/i.exec(this.s.slice(this.i))[0].length;
        defCase = this.statements('}');
        this.i++;
        continue;
      }
      const pat = this.primary();
      this.ws(true);
      if (this.peek() !== '{') this.err("Missing '{' after switch case.");
      this.i++;
      const cb = this.statements('}');
      this.i++;
      cases.push([pat, cb]);
    }
    return { k: 'switch', mode, val, cases, defCase };
  }

  // Affectation ($x = ..., $x += ..., $x++, [int]$x = ...)
  if (this.peek() === '$' || (this.peek() === '[' && /^\[[A-Za-z][\w.]*\]\s*\$/.test(this.s.slice(this.i)))) {
    const save = this.i;
    let castType = null;
    if (this.peek() === '[') {
      castType = this.readAttrBlock().toLowerCase();
      this.ws(false);
    }
    if (this.peek() === '$') {
      const v = this.variable();
      const target = this.postfix(v);
      this.ws(false);
      if (this.s.slice(this.i, this.i + 2) === '++' || this.s.slice(this.i, this.i + 2) === '--') {
        const op = this.s.slice(this.i, this.i + 2);
        this.i += 2;
        return { k: 'inc', target, delta: op === '++' ? 1 : -1 };
      }
      const am = /^(\+=|-=|\*=|\/=|=)(?!=)/.exec(this.s.slice(this.i));
      if (am && (target.k === 'var' || target.k === 'member' || target.k === 'index')) {
        this.i += am[0].length;
        this.ws(true);
        const val = this.pipeline();
        return { k: 'assign', target, op: am[1], val, castType };
      }
    }
    this.i = save;
  }

  return this.pipeline();
};

P.pipeline = function () {
  const els = [this.element(true)];
  for (;;) {
    this.ws(false);
    // Redirections > ou >> vers un fichier
    if ((this.peek() === '>' && this.peek(1) === '>') || (this.peek() === '>' && this.peek(1) !== '&')) {
      const append = this.peek(1) === '>';
      this.i += append ? 2 : 1;
      this.ws(false);
      const target = this.cmdArgOne();
      els.push({ k: 'cmd', name: 'Out-File', args: [{ k: 'param', n: 'FilePath', v: target }].concat(append ? [{ k: 'param', n: 'Append' }] : []), pos: this.i });
      continue;
    }
    if (this.peek() === '|' && this.peek(1) !== '|') {
      this.i++;
      this.ws(true);
      els.push(this.element(false));
    } else break;
  }
  return { k: 'pipe', els };
};

P.element = function (first) {
  this.ws(false);
  const c = this.peek();
  if (c === undefined) this.err('An empty pipe element is not allowed.');
  // Opérateur d'appel & ou dot-sourcing . .\script.ps1
  if (c === '&' || (c === '.' && /\s/.test(this.peek(1) || ''))) {
    const dotSource = c === '.';
    this.i++;
    this.ws(false);
    const target = this.cmdArgOne();
    return this.commandDynamic(target, dotSource);
  }
  // Exécution directe d'un chemin .\script.ps1 ou ./script.ps1 ou C:\Scripts\foo.ps1
  const pathCmd = /^(\.{1,2}[\\/][^\s|;)}]+|[A-Za-z]:\\[^\s|;)}]+|\/[^\s|;)}]+\.ps1)\b/i.exec(this.s.slice(this.i));
  if (pathCmd) {
    const p = pathCmd[1];
    this.i += p.length;
    return this.command(p, this.i - p.length);
  }
  if (/[A-Za-z_]/.test(c) || c === '?' || c === '%') {
    const save = this.i;
    let name;
    if (c === '?' || c === '%') { name = c; this.i++; }
    else name = this.word();
    // Si suivi de '(' collé sans espace et pas un cmdlet connu → non, en PS Foo-Bar (...) est une commande
    if (name && !/^(true|false|null)$/i.test(name)) {
      return this.command(name, save);
    }
    this.i = save;
  }
  if (!first) this.err('Expressions are only allowed as the first element of a pipeline.');
  return { k: 'expr', e: this.expr() };
};

P.commandDynamic = function (targetExpr, dotSource) {
  const cmd = this.command('__dyn__', this.i);
  cmd.dynTarget = targetExpr;
  cmd.dotSource = dotSource;
  return cmd;
};

P.command = function (name, start) {
  const args = [];
  for (;;) {
    this.ws(false);
    const c = this.peek();
    if (c === undefined || c === '|' || c === ';' || c === ')' || c === '}' || c === '\n' || c === '>') break;
    // Splatting @params
    if (c === '@' && /[A-Za-z_]/.test(this.peek(1) || '')) {
      this.i++;
      const vn = this.word();
      args.push({ k: 'splat', name: vn });
      continue;
    }
    // Redirection 2>$null ou 2>&1 ignorée proprement
    if (c === '2' && this.peek(1) === '>') {
      this.i += 2;
      if (this.peek() === '&' && this.peek(1) === '1') { this.i += 2; continue; }
      this.ws(false);
      this.cmdArgOne();
      continue;
    }
    if (c === '-' && /[A-Za-z_]/.test(this.peek(1) || '')) {
      this.i++;
      const pn = this.word();
      if (this.peek() === ':') {
        this.i++;
        const v = this.cmdArg();
        args.push({ k: 'param', n: pn, v });
      } else {
        args.push({ k: 'param', n: pn });
      }
      continue;
    }
    if (c === '-' && this.peek(1) === '-') {
      // ex: pwsh --version
      this.i += 2;
      const pn = this.word() || '';
      args.push({ k: 'arg', v: { k: 'str', v: '--' + pn } });
      continue;
    }
    args.push({ k: 'arg', v: this.cmdArg() });
  }
  return { k: 'cmd', name, args, pos: start };
};

P.cmdArg = function () {
  const items = [this.cmdArgOne()];
  for (;;) {
    const save = this.i;
    this.ws(false);
    if (this.peek() === ',') {
      this.i++;
      this.ws(true);
      items.push(this.cmdArgOne());
    } else {
      this.i = save;
      break;
    }
  }
  return items.length === 1 ? items[0] : { k: 'array', items };
};

P.cmdArgOne = function () {
  const c = this.peek();
  if (c === '$' || c === '(' || c === '@' || c === "'" || c === '"' || c === '{' || c === '[' ||
      (/[0-9-]/.test(c || '') && /^-?\d+(\.\d+)?(kb|mb|gb|tb|d)?(?=[\s,|;)}]|$)/i.test(this.s.slice(this.i)))) {
    return this.postfix(this.primary());
  }
  const m = /^[^\s,|;)}{(>]+/.exec(this.s.slice(this.i));
  if (!m) this.err('Missing argument in parameter list.');
  this.i += m[0].length;
  return { k: 'lit', v: m[0] };
};

// ---------------- Expressions PowerShell
const CMP_OPS = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin', 'replace', 'split', 'join', 'is', 'isnot', 'f'];
const CMP_RE = new RegExp('^-(?:[ic])?(' + CMP_OPS.join('|') + ')(?![\\w-])', 'i');

P.expr = function () { return this.logical(); };

P.logical = function () {
  let a = this.comparison();
  for (;;) {
    const save = this.i;
    this.ws(false);
    const m = /^-(and|or|xor)(?![\w-])/i.exec(this.s.slice(this.i));
    if (!m) { this.i = save; break; }
    this.i += m[0].length;
    this.ws(true);
    a = { k: 'logic', op: m[1].toLowerCase(), a, b: this.comparison() };
  }
  return a;
};

P.comparison = function () {
  let a = this.additive();
  for (;;) {
    const save = this.i;
    this.ws(false);
    const m = CMP_RE.exec(this.s.slice(this.i));
    if (!m) { this.i = save; break; }
    this.i += m[0].length;
    this.ws(true);
    a = { k: 'cmp', op: m[1].toLowerCase(), cs: /^-c/i.test(m[0]), a, b: this.additive() };
  }
  return a;
};

P.additive = function () {
  let a = this.multiplicative();
  for (;;) {
    const save = this.i;
    this.ws(false);
    // Opérateur de plage 1..10
    if (this.s.slice(this.i, this.i + 2) === '..') {
      this.i += 2;
      this.ws(true);
      a = { k: 'range', a, b: this.multiplicative() };
      continue;
    }
    const c = this.peek();
    if ((c === '+' || (c === '-' && !/[A-Za-z]/.test(this.peek(1) || ''))) && this.peek(1) !== '=' && this.peek(1) !== c) {
      this.i++;
      this.ws(true);
      a = { k: 'arith', op: c, a, b: this.multiplicative() };
    } else {
      this.i = save;
      break;
    }
  }
  return a;
};

P.multiplicative = function () {
  let a = this.comma();
  for (;;) {
    const save = this.i;
    this.ws(false);
    const c = this.peek();
    if ((c === '*' || c === '/' || c === '%') && this.peek(1) !== '=') {
      this.i++;
      this.ws(true);
      a = { k: 'arith', op: c, a, b: this.comma() };
    } else {
      this.i = save;
      break;
    }
  }
  return a;
};

P.argumentExpression = function () {
  const prior = this.separateArguments;
  this.separateArguments = true;
  try { return this.expr(); } finally { this.separateArguments = prior; }
};

P.comma = function () {
  if (this.separateArguments) return this.unary();
  const first = this.unary();
  const items = [first];
  for (;;) {
    const save = this.i;
    this.ws(false);
    if (this.peek() === ',') {
      this.i++;
      this.ws(true);
      items.push(this.unary());
    } else {
      this.i = save;
      break;
    }
  }
  return items.length > 1 ? { k: 'array', items } : first;
};

P.unary = function () {
  this.ws(false);
  const m = /^-not(?![\w-])/i.exec(this.s.slice(this.i));
  if (m) { this.i += m[0].length; this.ws(true); return { k: 'not', a: this.unary() }; }
  if (this.peek() === '!') { this.i++; this.ws(true); return { k: 'not', a: this.unary() }; }
  if (this.peek() === ',' ) { this.i++; this.ws(true); return { k: 'array', items: [this.unary()] }; }
  if (this.peek() === '-' && /[0-9$(]/.test(this.peek(1) || '')) {
    if (/^-\d/.test(this.s.slice(this.i))) return this.postfix(this.primary());
    this.i++;
    return { k: 'neg', a: this.unary() };
  }
  // Cast [int], [PSCustomObject]@{...}, [ordered]@{...}, [datetime]"..." (mais pas [math]::Round)
  if (this.peek() === '[' && !/^\[[A-Za-z][\w.]*\]::/.test(this.s.slice(this.i))) {
    const save = this.i;
    const raw = this.readAttrBlock();
    if (raw && /^[A-Za-z][\w.\[\]]*$/.test(raw)) {
      this.ws(false);
      return { k: 'cast', type: raw.toLowerCase(), a: this.unary() };
    }
    this.i = save;
  }
  return this.postfix(this.primary());
};

P.variable = function () {
  const st = this.i;
  this.i++; // '$'
  if (this.peek() === '{') {
    const j = this.s.indexOf('}', this.i);
    if (j < 0) this.err("Missing '}' in variable reference.", st);
    const n = this.s.slice(this.i + 1, j);
    this.i = j + 1;
    return { k: 'var', name: n, pos: st };
  }
  const m = /^(_|\?|\^|\$|[A-Za-z_][\w:]*)/.exec(this.s.slice(this.i));
  if (!m) this.err('Variable reference is not valid.', st);
  this.i += m[0].length;
  const raw = m[0];
  const scopeMatch = /^(global|script|local|private|env):(.+)$/i.exec(raw);
  if (scopeMatch) {
    const kind = scopeMatch[1].toLowerCase();
    return { k: 'var', name: scopeMatch[2], env: kind === 'env', scopeHint: kind, pos: st };
  }
  return { k: 'var', name: raw, env: false, pos: st };
};

P.primary = function () {
  this.ws(false);
  const c = this.peek(), st = this.i;
  if (c === '$') {
    if (this.peek(1) === '(') {
      this.i += 2;
      const b = this.statements(')');
      this.i++;
      return { k: 'sub', b };
    }
    return this.variable();
  }
  if (c === '@') {
    if (this.peek(1) === '(') {
      this.i += 2;
      const b = this.statements(')');
      this.i++;
      return { k: 'arr', b };
    }
    if (this.peek(1) === '{') {
      this.i += 2;
      return this.hashtable();
    }
    // Here-string @" ... "@ ou @' ... '@
    if ((this.peek(1) === '"' || this.peek(1) === "'") && this.peek(2) === '\n') {
      const q = this.peek(1);
      this.i += 3;
      const endRe = new RegExp(`\\n${q}@`);
      const m = endRe.exec(this.s.slice(this.i));
      if (!m) this.err(`Here-string is missing terminator ${q}@.`, st);
      const body = this.s.slice(this.i, this.i + m.index);
      this.i += m.index + 3;
      return q === "'" ? { k: 'str', v: body } : { k: 'xstr', raw: body };
    }
    this.err("Unrecognized '@' token in source text.");
  }
  if (c === '(') {
    this.i++;
    this.ws(true);
    const p = this.statement();
    this.ws(true);
    if (this.peek() !== ')') this.err("Missing closing ')' in expression.");
    this.i++;
    return { k: 'paren', p };
  }
  if (c === '{') {
    this.i++;
    const body = this.scriptBody('}');
    const src = this.s.slice(st + 1, this.i).trim();
    this.i++;
    return { k: 'sb', body, src };
  }
  if (c === "'" || c === '‘' || c === '’') {
    let j = this.i + 1, v = '';
    for (;;) {
      if (j >= this.s.length) this.err("The string is missing the terminator: '.", st, this.s.length - st);
      if (this.s[j] === "'") {
        if (this.s[j + 1] === "'") { v += "'"; j += 2; continue; }
        break;
      }
      v += this.s[j++];
    }
    this.i = j + 1;
    return { k: 'str', v };
  }
  if (c === '"' || c === '“') {
    let j = this.i + 1, raw = '';
    for (;;) {
      if (j >= this.s.length) this.err('The string is missing the terminator: ".', st, this.s.length - st);
      const ch = this.s[j];
      if (ch === '`' && j + 1 < this.s.length) {
        const n = this.s[j + 1];
        raw += n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n === '"' ? '\u0001Q' : n === '$' ? '\u0001D' : n === '`' ? '`' : n;
        j += 2;
        continue;
      }
      if (ch === '"' || ch === '”') {
        if (this.s[j + 1] === '"') { raw += '\u0001Q'; j += 2; continue; }
        break;
      }
      if (ch === '$' && this.s[j + 1] === '(') {
        let depth = 0, k = j + 1;
        for (; k < this.s.length; k++) {
          if (this.s[k] === "'" || this.s[k] === '"') {
            const qq = this.s[k++];
            while (k < this.s.length && this.s[k] !== qq) { if (qq === '"' && this.s[k] === '`') k++; k++; }
            continue;
          }
          if (this.s[k] === '(') depth++;
          else if (this.s[k] === ')') { depth--; if (!depth) break; }
        }
        raw += this.s.slice(j, k + 1);
        j = k + 1;
        continue;
      }
      raw += ch;
      j++;
    }
    this.i = j + 1;
    return { k: 'xstr', raw };
  }
  if (/[0-9]/.test(c || '') || (c === '-' && /[0-9]/.test(this.peek(1) || ''))) {
    const m = /^(-?(?:0x[0-9a-f]+|\d+(?:\.\d+)?))(kb|mb|gb|tb|d)?/i.exec(this.s.slice(this.i));
    if (m) {
      this.i += m[0].length;
      let v = Number(m[1]);
      const u = (m[2] || '').toLowerCase();
      if (u === 'kb') v *= 1024;
      else if (u === 'mb') v *= 1048576;
      else if (u === 'gb') v *= 1073741824;
      else if (u === 'tb') v *= 1099511627776;
      return { k: 'num', v };
    }
  }
  if (c === '[') {
    const m = /^\[([A-Za-z][\w.]*)\]::([A-Za-z_]\w*)/.exec(this.s.slice(this.i));
    if (m) {
      this.i += m[0].length;
      return { k: 'static', type: m[1].toLowerCase(), member: m[2] };
    }
    const t = this.readAttrBlock();
    return { k: 'typeLit', name: t };
  }
  if (/[A-Za-z_]/.test(c || '')) {
    const w = this.word();
    return { k: 'lit', v: w, bare: true };
  }
  this.err(c ? `Unexpected token '${c}' in expression or statement.` : 'You must provide a value expression following the operator.');
};

P.hashtable = function () {
  const pairs = [];
  for (;;) {
    this.ws(true);
    while (this.peek() === ';') { this.i++; this.ws(true); }
    if (this.peek() === '}') { this.i++; break; }
    if (this.eof()) this.err("Missing closing '}' in hash literal.");
    let key;
    const c = this.peek();
    if (c === "'" || c === '"' || c === '$') key = this.primary();
    else {
      const m = /^[^\s=;}]+/.exec(this.s.slice(this.i));
      if (!m) this.err("Missing key before '=' in hash literal.");
      this.i += m[0].length;
      key = { k: 'str', v: m[0] };
    }
    this.ws(false);
    if (this.peek() !== '=') this.err("Missing '=' operator after key in hash literal.");
    this.i++;
    this.ws(true);
    const v = this.statement();
    pairs.push([key, v]);
  }
  return { k: 'hash', pairs };
};

P.postfix = function (e) {
  for (;;) {
    const c = this.peek();
    if (c === '.' && this.peek(1) !== '.' && /[A-Za-z_'"$]/.test(this.peek(1) || '')) {
      this.i++;
      let name, dynName = null;
      if (this.peek() === "'" || this.peek() === '"') name = this.primary().v;
      else if (this.peek() === '$') dynName = this.variable();
      else {
        const m = /^[A-Za-z_]\w*/.exec(this.s.slice(this.i));
        name = m[0];
        this.i += name.length;
      }
      if (this.peek() === '(') {
        this.i++;
        const args = [];
        this.ws(true);
        while (this.peek() !== ')') {
          if (this.eof()) this.err("Missing ')' in method call.");
          args.push(this.argumentExpression());
          this.ws(true);
          if (this.peek() === ',') { this.i++; this.ws(true); }
          else if (this.peek() !== ')') this.err("Missing ')' in method call.");
        }
        this.i++;
        e = { k: 'call', o: e, name, args };
      } else {
        e = { k: 'member', o: e, name, dynName };
      }
      continue;
    }
    if (c === '(' && e.k === 'static') {
      this.i++;
      const args = [];
      this.ws(true);
      while (this.peek() !== ')') {
        if (this.eof()) this.err("Missing ')' in static method call.");
        args.push(this.argumentExpression());
        this.ws(true);
        if (this.peek() === ',') { this.i++; this.ws(true); }
        else if (this.peek() !== ')') this.err("Missing ')' in static method call.");
      }
      this.i++;
      e = { k: 'call', o: e, name: e.member, args, stat: true };
      continue;
    }
    if (c === '[' && !/\s/.test(this.s[this.i - 1] || '')) {
      this.i++;
      this.ws(true);
      const idx = this.expr();
      this.ws(true);
      if (this.peek() !== ']') this.err("Missing ']' after index expression.");
      this.i++;
      e = { k: 'index', o: e, idx };
      continue;
    }
    break;
  }
  return e;
};

function parseScript(src) {
  const p = new Parser(src);
  p.track = true;
  return p.scriptBody(null);
}

function parse(src) {
  const p = new Parser(src);
  return p.statements(null);
}

// ===================================================================== système de types et valeurs .NET / PowerShell
const T = (t, o) => {
  Object.defineProperty(o, '__t', { value: t, enumerable: false, writable: true, configurable: true });
  return o;
};

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v.__sb;

const TYPE_MAP = {
  Hashtable: 'System.Collections.Hashtable',
  OrderedDictionary: 'System.Collections.Specialized.OrderedDictionary',
  PSCustomObject: 'System.Management.Automation.PSCustomObject',
  SecureString: 'System.Security.SecureString',
  PSCredential: 'System.Management.Automation.PSCredential',
  TimeSpan: 'System.TimeSpan',
  ServiceController: 'System.ServiceProcess.ServiceController',
  Process: 'System.Diagnostics.Process',
  EventLogRecord: 'System.Diagnostics.Eventing.Reader.EventLogRecord',
  FileInfo: 'System.IO.FileInfo',
  DirectoryInfo: 'System.IO.DirectoryInfo',
  X509Certificate2: 'System.Security.Cryptography.X509Certificates.X509Certificate2',
  Signature: 'System.Management.Automation.Signature',
  PSSession: 'System.Management.Automation.Runspaces.PSSession',
  PSSessionConfiguration: 'Microsoft.PowerShell.Commands.PSSessionConfigurationCommands#PSSessionConfiguration',
  ADUser: 'Microsoft.ActiveDirectory.Management.ADUser',
  ADGroup: 'Microsoft.ActiveDirectory.Management.ADGroup',
  ADComputer: 'Microsoft.ActiveDirectory.Management.ADComputer',
  ADOrganizationalUnit: 'Microsoft.ActiveDirectory.Management.ADOrganizationalUnit',
  ADPrincipal: 'Microsoft.ActiveDirectory.Management.ADPrincipal',
  ADDomain: 'Microsoft.ActiveDirectory.Management.ADDomain',
  AuthContext: 'Microsoft.Graph.PowerShell.Authentication.AuthContext',
  SecretVaultInfo: 'Microsoft.PowerShell.SecretManagement.SecretVaultInfo',
  SecretInformation: 'Microsoft.PowerShell.SecretManagement.SecretInformation',
  ScheduledTask: 'Microsoft.Management.Infrastructure.CimInstance#Root/Microsoft/Windows/TaskScheduler/MSFT_ScheduledTask',
  CommandInfo: 'System.Management.Automation.CmdletInfo',
  ModuleInfo: 'System.Management.Automation.PSModuleInfo',
  GroupInfo: 'Microsoft.PowerShell.Commands.GroupInfo',
  MeasureInfo: 'Microsoft.PowerShell.Commands.GenericMeasureInfo',
  HistoryInfo: 'Microsoft.PowerShell.Commands.HistoryInfo',
  ErrorRecord: 'System.Management.Automation.ErrorRecord',
};

function typeFull(t) {
  if (!t) return 'System.Object';
  if (TYPE_MAP[t]) return TYPE_MAP[t];
  if (t.startsWith('MicrosoftGraph')) return 'Microsoft.Graph.PowerShell.Models.' + t;
  if (t.startsWith('Win32_')) return 'Microsoft.Management.Infrastructure.CimInstance#root/cimv2/' + t;
  return t;
}

const fmtDate = d => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
const isoDate = d => d.toISOString().replace(/\.\d+Z$/, 'Z');

function toDate(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  if (typeof v === 'string') {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(v.trim());
    if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function makeTimeSpan(ms) {
  const days = ms / D;
  const wholeDays = Math.trunc(days);
  const remH = Math.trunc((Math.abs(ms) % D) / H);
  const remM = Math.trunc((Math.abs(ms) % H) / MIN);
  const remS = Math.trunc((Math.abs(ms) % MIN) / 1000);
  return T('TimeSpan', {
    Days: wholeDays,
    Hours: remH,
    Minutes: remM,
    Seconds: remS,
    TotalDays: Math.round((ms / D) * 100) / 100,
    TotalHours: Math.round((ms / H) * 100) / 100,
    TotalMinutes: Math.round((ms / MIN) * 100) / 100,
    TotalSeconds: Math.round(ms / 1000),
    _ms: ms,
  });
}

function parseTimeSpanArg(v) {
  if (isObj(v) && v.__t === 'TimeSpan') return v._ms || (v.TotalDays * D);
  const s = String(v || '').trim();
  // Format "90.00:00:00" ou "90" ou "01:30:00"
  const m1 = /^(\d+)\.(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m1) return (+m1[1]) * D + (+m1[2]) * H + (+m1[3]) * MIN + (+(m1[4] || 0)) * 1000;
  const m2 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m2) return (+m2[1]) * H + (+m2[2]) * MIN + (+(m2[3] || 0)) * 1000;
  if (/^\d+$/.test(s)) return (+s) * D;
  return 90 * D;
}

function truthy(v) {
  if (Array.isArray(v)) return v.length > 1 || (v.length === 1 && truthy(v[0]));
  if (isObj(v) && v.__t === 'SwitchParameter') return !!v.IsPresent;
  return !(v === null || v === undefined || v === false || v === 0 || v === '');
}

function toStr(v) {
  if (v == null) return '';
  if (v instanceof Date) return fmtDate(v);
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  if (Array.isArray(v)) return v.map(toStr).join(' ');
  if (isObj(v)) {
    if (v.__t === 'SecureString') return 'System.Security.SecureString';
    if (v.__t === 'TimeSpan') return `${v.Days}.${pad(v.Hours)}:${pad(v.Minutes)}:${pad(v.Seconds)}`;
    if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') return 'System.Collections.Hashtable';
    if (v.__t === 'PSCustomObject') return '@{' + Object.keys(v).map(k => `${k}=${toStr(v[k])}`).join('; ') + '}';
    if (v.__t === 'ADUser' || v.__t === 'ADGroup' || v.__t === 'ADComputer' || v.__t === 'ADOrganizationalUnit') return v.DistinguishedName || v.Name || '';
    if (v.__t === 'FileInfo' || v.__t === 'DirectoryInfo') return v.FullName || v.Name || '';
    if (v.__t === 'ErrorRecord') return v.Exception ? v.Exception.Message : v.Message || '';
    return typeFull(v.__t);
  }
  return String(v);
}

function getProp(o, name) {
  if (o == null) return null;
  if (Array.isArray(o)) {
    if (/^(count|length)$/i.test(name)) return o.length;
    // Member-access enumeration PowerShell 3+ : $users.SamAccountName
    const r = [];
    for (const x of o) {
      const v = getProp(x, name);
      if (Array.isArray(v)) r.push(...v);
      else if (v !== undefined && v !== null) r.push(v);
    }
    return r;
  }
  if (typeof o === 'string') {
    if (/^length$/i.test(name)) return o.length;
    if (/^count$/i.test(name)) return 1;
    return null;
  }
  if (o instanceof Date) {
    const m = {
      year: o.getUTCFullYear(), month: o.getUTCMonth() + 1, day: o.getUTCDate(),
      hour: o.getUTCHours(), minute: o.getUTCMinutes(), second: o.getUTCSeconds(),
      dayofweek: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][o.getUTCDay()],
      date: new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth(), o.getUTCDate())),
      ticks: o.getTime() * 10000,
    };
    return m[name.toLowerCase()] ?? null;
  }
  if (isObj(o)) {
    if (o.__t === 'Hashtable' || o.__t === 'OrderedDictionary') {
      const k = Object.keys(o).find(x => x.toLowerCase() === name.toLowerCase());
      if (k !== undefined) return o[k];
      if (/^count$/i.test(name)) return Object.keys(o).length;
      if (/^keys$/i.test(name)) return Object.keys(o);
      if (/^values$/i.test(name)) return Object.values(o);
      return null;
    }
    // Alias de propriété courants .NET (Process.Name == Process.ProcessName)
    if (o.__t === 'Process' && /^name$/i.test(name)) return o.ProcessName;
    if (o.__t === 'ServiceController' && /^servicename$/i.test(name)) return o.Name;
    const k = Object.keys(o).find(x => x.toLowerCase() === name.toLowerCase());
    if (k !== undefined) return o[k];
    if (/^pstypenames$/i.test(name)) return [typeFull(o.__t), 'System.Object'];
    if (/^count$/i.test(name)) return 1;
    return null;
  }
  if (/^count$/i.test(name)) return 1;
  return null;
}

function setProp(o, name, v) {
  if (!isObj(o)) throw new PSError(`The property '${name}' cannot be found on this object. Verify that the property exists and can be set.`);
  const k = Object.keys(o).find(x => x.toLowerCase() === name.toLowerCase()) || name;
  o[k] = v;
}

function compare(op, a, b, cs) {
  if (Array.isArray(a) && (op === 'replace' || op === 'split')) return a.flatMap(x => compare(op, x, b, cs));
  if (Array.isArray(a) && !['contains', 'notcontains', 'in', 'notin', 'join', 'is', 'isnot'].includes(op)) {
    return a.filter(x => truthy(compare(op, x, b, cs)) || (op === 'eq' && x === b && b === false));
  }
  const S = x => (cs ? toStr(x) : toStr(x).toLowerCase());
  const coerce = (x, y) => {
    if (x instanceof Date) { const d = toDate(y); return [x.getTime(), d ? d.getTime() : NaN]; }
    if (y instanceof Date) { const d = toDate(x); return [d ? d.getTime() : NaN, y.getTime()]; }
    if (isObj(x) && x.__t === 'TimeSpan') return [x._ms, parseTimeSpanArg(y)];
    if (typeof x === 'number') return [x, Number(y)];
    if (typeof x === 'boolean') return [x, typeof y === 'string' ? /^(true|1|\$true)$/i.test(y) : !!y];
    if (x == null) return [null, y == null ? null : y];
    return [S(x), y == null ? null : S(y)];
  };
  switch (op) {
    case 'eq': { if (a == null || b == null) return (a == null) === (b == null); const [x, y] = coerce(a, b); return x === y; }
    case 'ne': { if (a == null || b == null) return (a == null) !== (b == null); const [x, y] = coerce(a, b); return x !== y; }
    case 'gt': case 'ge': case 'lt': case 'le': {
      if (a == null || b == null) return false;
      const [x, y] = coerce(a, b);
      return op === 'gt' ? x > y : op === 'ge' ? x >= y : op === 'lt' ? x < y : x <= y;
    }
    case 'like': case 'notlike': {
      const pat = '^' + toStr(b).replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
      const r = new RegExp(pat, cs ? '' : 'i').test(toStr(a));
      return op === 'like' ? r : !r;
    }
    case 'match': case 'notmatch': {
      let m;
      try { m = new RegExp(toStr(b), cs ? '' : 'i').exec(toStr(a)); }
      catch (e) { throw new PSError(`Invalid regular expression pattern: ${b}.`); }
      const r = !!m;
      return op === 'match' ? r : !r;
    }
    case 'contains': case 'notcontains': {
      const arr = Array.isArray(a) ? a : [a];
      const r = arr.some(x => truthy(compare('eq', x, b, cs)));
      return op === 'contains' ? r : !r;
    }
    case 'in': case 'notin': {
      const arr = Array.isArray(b) ? b : [b];
      const r = arr.some(x => truthy(compare('eq', a, x, cs)));
      return op === 'in' ? r : !r;
    }
    case 'replace': {
      const [pat, rep] = Array.isArray(b) ? b : [b, ''];
      return toStr(a).replace(new RegExp(toStr(pat), cs ? 'g' : 'gi'), toStr(rep));
    }
    case 'split': return toStr(a).split(new RegExp(toStr(b)));
    case 'join': return (Array.isArray(a) ? a : [a]).map(toStr).join(toStr(b));
    case 'f': {
      const args = Array.isArray(b) ? b : [b];
      return toStr(a).replace(/\{(\d+)(?::([^}]+))?\}/g, (_, idx, fmt) => {
        const val = args[Number(idx)];
        if (fmt && /^N(\d*)$/i.test(fmt)) return Number(val).toFixed(Number(fmt.slice(1) || 2));
        if (fmt && /^F(\d*)$/i.test(fmt)) return Number(val).toFixed(Number(fmt.slice(1) || 2));
        if (fmt && val instanceof Date) return formatDatePattern(val, fmt);
        return toStr(val);
      });
    }
  }
  return false;
}

function formatDatePattern(d, pat) {
  return String(pat)
    .replace(/yyyy/g, d.getUTCFullYear())
    .replace(/MM/g, pad(d.getUTCMonth() + 1))
    .replace(/dd/g, pad(d.getUTCDate()))
    .replace(/HH/g, pad(d.getUTCHours()))
    .replace(/mm/g, pad(d.getUTCMinutes()))
    .replace(/ss/g, pad(d.getUTCSeconds()));
}

// ===================================================================== portées (Scope) et évaluation
function Scope(S, parent, locals) {
  this.S = S;
  this.parent = parent || null;
  this.v = locals || {};
}
Scope.prototype.get = function (n) {
  const k = n.toLowerCase();
  let s = this;
  while (s) {
    if (Object.prototype.hasOwnProperty.call(s.v, k)) return s.v[k];
    s = s.parent;
  }
  return undefined;
};
Scope.prototype.set = function (n, val, localOnly) {
  const k = n.toLowerCase();
  if (!localOnly) {
    let s = this;
    while (s) {
      if (Object.prototype.hasOwnProperty.call(s.v, k)) { s.v[k] = val; return; }
      s = s.parent;
    }
  }
  this.v[k] = val;
};

function hostOf(S) {
  return S.L.hosts[S.host] || S.L.hosts['ADM-ALT01'];
}

function evalVar(sc, node) {
  const n = node.name.toLowerCase();
  const S = sc.S;
  const h = hostOf(S);
  if (n === 'true') return true;
  if (n === 'false') return false;
  if (n === 'null') return null;
  if (n === '?') return S.lastOk !== false;
  if (n === '_' || n === 'psitem') {
    const v = sc.get('_');
    return v === undefined ? null : v;
  }
  if (node.env) {
    const win = isWinHost(S.L, S.host);
    const envMap = {
      computername: S.host,
      hostname: S.host,
      username: win ? 'adm-alt01' : 'adm-alt01',
      user: win ? 'adm-alt01' : 'adm-alt01',
      userdomain: PW.DOMAIN_NETBIOS,
      userdnsdomain: PW.DOMAIN_DNS.toUpperCase(),
      userprofile: h.home,
      home: h.home,
      temp: win ? 'C:\\Temp' : '/tmp',
      tmp: win ? 'C:\\Temp' : '/tmp',
      psmodulepath: 'C:\\Users\\adm-alt01\\Documents\\PowerShell\\Modules;C:\\Program Files\\PowerShell\\Modules;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\Modules',
      os: win ? 'Windows_NT' : 'Linux',
    };
    return envMap[n] ?? sc.get('env:' + n) ?? null;
  }
  if (n === 'home') return h.home;
  if (n === 'pwd') return T('PathInfo', { Path: S.cwd, Provider: 'FileSystem' });
  if (n === 'iswindows') return h.os.platform === 'Win32NT';
  if (n === 'islinux') return h.os.platform === 'Unix';
  if (n === 'ismacos') return false;
  if (n === 'psversiontable') {
    const win = h.os.platform === 'Win32NT';
    return T('Hashtable', {
      PSVersion: '7.6.0',
      PSEdition: 'Core',
      GitCommitId: '7.6.0',
      OS: win ? 'Microsoft Windows ' + h.os.version : h.os.caption + ' (' + h.os.version + ')',
      Platform: h.os.platform,
      PSCompatibleVersions: ['1.0', '2.0', '3.0', '4.0', '5.0', '5.1', '6.0', '7.0'],
      PSRemotingProtocolVersion: '2.3',
      SerializationVersion: '1.1.0.1',
      WSManStackVersion: win ? '3.0' : '3.0',
    });
  }
  if (n === 'error') return S.errors.slice().reverse();
  if (n === 'erroractionpreference') return sc.get('erroractionpreference') || 'Continue';
  if (n === 'whatifpreference') return sc.get('whatifpreference') || false;
  const v = sc.get(n);
  return v === undefined ? null : v;
}

function castFail(v, type) { return new PSError(`Cannot convert value "${toStr(v)}" to type "${type}". Error: "${type === 'System.Int32' ? `The input string '${toStr(v)}' was not in a correct format.` : `String '${toStr(v)}' was not recognized as a valid DateTime.`}"`, { id: 'RuntimeException' }); }
function castVal(type, v) {
  const t = String(type || '').replace(/^\[|\]$/g, '').toLowerCase();
  switch (t) {
    case 'int': case 'int32': case 'int64': case 'long': { if (typeof v === 'string' && v.trim() && isNaN(Number(v))) throw castFail(v, 'System.Int32'); return Math.round(Number(v) || 0); }
    case 'double': case 'float': case 'decimal': return Number(v) || 0;
    case 'string': return toStr(v);
    case 'bool': case 'boolean': return truthy(v);
    case 'datetime': {
      // La conversion [datetime] lit toujours mois/jour/année : 30/09/2027 est refusé, 2027-09-30 convient partout.
      const m = typeof v === 'string' && /^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/.exec(v.trim());
      const d = m ? (+m[1] <= 12 ? toDate(`${m[2]}/${m[1]}/${m[3]}${m[4]}`) : null) : toDate(v);
      if (!d) throw castFail(v, 'System.DateTime');
      return d;
    }
    case 'timespan': return makeTimeSpan(parseTimeSpanArg(v));
    case 'array': case 'object[]': case 'string[]': return Array.isArray(v) ? v : v == null ? [] : [v];
    case 'ordered':
      if (isObj(v)) { const o = T('OrderedDictionary', {}); for (const k of Object.keys(v)) o[k] = v[k]; return o; }
      return v;
    case 'pscustomobject':
      if (isObj(v)) { const o = T('PSCustomObject', {}); for (const k of Object.keys(v)) o[k] = v[k]; return o; }
      return v;
    case 'void': return undefined;
    default: return v;
  }
}

function typeIs(v, t) {
  t = String(t || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (t === 'string') return typeof v === 'string';
  if (t === 'int' || t === 'int32' || t === 'int64') return typeof v === 'number' && Number.isInteger(v);
  if (t === 'double' || t === 'float') return typeof v === 'number';
  if (t === 'array' || t === 'object[]') return Array.isArray(v);
  if (t === 'datetime') return v instanceof Date;
  if (t === 'bool' || t === 'boolean') return typeof v === 'boolean';
  if (t === 'hashtable') return isObj(v) && (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary');
  if (t === 'pscustomobject') return isObj(v) && v.__t === 'PSCustomObject';
  if (t === 'securestring') return isObj(v) && v.__t === 'SecureString';
  return isObj(v) && typeFull(v.__t).toLowerCase().includes(t);
}

// Ce qu'une expression produit est capturé ; seules les instructions de premier niveau écrivent à l'écran au fil de l'eau.
function quiet(S, f) { const st = S.stream; S.stream = false; try { return f(); } finally { S.stream = st; } }
function evalExpr(sc, e) { return sc.S.stream ? quiet(sc.S, () => evalExpr0(sc, e)) : evalExpr0(sc, e); }
function evalExpr0(sc, e) {
  switch (e.k) {
    case 'num': return e.v;
    case 'str': return e.v;
    case 'lit': return e.v;
    case 'typeLit': return e.name;
    case 'xstr': return interp(sc, e.raw);
    case 'var': return evalVar(sc, e);
    case 'sub': {
      const r = runStatements(sc, e.b);
      return r.length === 0 ? null : r.length === 1 ? r[0] : r;
    }
    case 'arr': return runStatements(sc, e.b);
    case 'paren': {
      if (e.p.k === 'assign') { runStatement(sc, e.p); return evalExpr(sc, e.p.target); }
      const r = e.p.k === 'pipe' ? runPipe(sc, e.p) : runStatement(sc, e.p);
      return r.length === 0 ? null : r.length === 1 ? r[0] : r;
    }
    case 'sb': return { __sb: true, body: e.body, src: e.src, sc };
    case 'hash': {
      const o = T('Hashtable', {});
      for (const [kNode, vNode] of e.pairs) {
        const key = toStr(evalExpr(sc, kNode));
        const r = vNode.k === 'pipe' ? runPipe(sc, vNode) : (runStatement(sc, vNode) || []);
        o[key] = r.length === 0 ? null : r.length === 1 && !(vNode.els && vNode.els.length === 1 && vNode.els[0].k === 'expr' && vNode.els[0].e.k === 'arr') ? r[0] : r;
      }
      return o;
    }
    case 'array': return e.items.map(x => evalExpr(sc, x));
    case 'range': {
      const a = Math.round(Number(evalExpr(sc, e.a))), b = Math.round(Number(evalExpr(sc, e.b)));
      const out = [], step = a <= b ? 1 : -1;
      for (let k = a; step > 0 ? k <= b : k >= b; k += step) {
        out.push(k);
        if (out.length > 5000) break;
      }
      return out;
    }
    case 'not': return !truthy(evalExpr(sc, e.a));
    case 'neg': return -Number(evalExpr(sc, e.a));
    case 'logic': {
      const a = truthy(evalExpr(sc, e.a));
      if (e.op === 'and') return a && truthy(evalExpr(sc, e.b));
      if (e.op === 'or') return a || truthy(evalExpr(sc, e.b));
      return a !== truthy(evalExpr(sc, e.b));
    }
    case 'cmp': {
      const a = evalExpr(sc, e.a), b = evalExpr(sc, e.b);
      if (e.op === 'is' || e.op === 'isnot') {
        const r = typeIs(a, toStr(b));
        return e.op === 'is' ? r : !r;
      }
      if (e.op === 'match' || e.op === 'notmatch') {
        let m = null;
        if (!Array.isArray(a)) {
          try { m = new RegExp(toStr(b), e.cs ? '' : 'i').exec(toStr(a)); }
          catch (er) { throw new PSError(`Invalid regular expression pattern: ${b}.`); }
          if (m) {
            const mh = T('Hashtable', {});
            m.forEach((val, idx) => { mh[String(idx)] = val; });
            if (m.groups) Object.assign(mh, m.groups);
            sc.set('Matches', mh);
          }
        }
      }
      return compare(e.op, a, b, e.cs);
    }
    case 'arith': {
      const a = evalExpr(sc, e.a), b = evalExpr(sc, e.b);
      if (e.op === '+') {
        if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]);
        if (a instanceof Date && isObj(b) && b.__t === 'TimeSpan') return new Date(a.getTime() + b._ms);
        if (typeof a === 'string') return a + toStr(b);
        if (isObj(a) && (a.__t === 'Hashtable' || a.__t === 'OrderedDictionary')) return T(a.__t, Object.assign({}, a, b));
        return Number(a) + Number(b);
      }
      if (e.op === '-') {
        if (a instanceof Date && b instanceof Date) return makeTimeSpan(a.getTime() - b.getTime());
        if (a instanceof Date && isObj(b) && b.__t === 'TimeSpan') return new Date(a.getTime() - b._ms);
        return Number(a) - Number(b);
      }
      if (e.op === '*') {
        if (typeof a === 'string') return a.repeat(Math.max(0, Number(b)));
        return Number(a) * Number(b);
      }
      if (e.op === '/') {
        if (Number(b) === 0) throw new PSError('Attempted to divide by zero.', { id: 'RuntimeException' });
        return Number(a) / Number(b);
      }
      return Number(a) % Number(b);
    }
    case 'member': {
      const o = evalExpr(sc, e.o);
      const propName = e.dynName ? toStr(evalVar(sc, e.dynName)) : e.name;
      return getProp(o, propName);
    }
    case 'index': {
      const o = evalExpr(sc, e.o), i = evalExpr(sc, e.idx);
      if (o == null) return null;
      if (Array.isArray(o)) {
        if (Array.isArray(i)) return i.map(k => o[k < 0 ? o.length + k : k]);
        const k = Number(i);
        return o[k < 0 ? o.length + k : k] ?? null;
      }
      if (typeof o === 'string') {
        const k = Number(i);
        return o[k < 0 ? o.length + k : k] ?? null;
      }
      if (isObj(o)) return getProp(o, toStr(i));
      return null;
    }
    case 'call': return callMethod(sc, e);
    case 'static': return evalStaticProp(sc, e.type, e.member);
    case 'cast': return castVal(e.type, evalExpr(sc, e.a));
  }
  throw new PSError('Unsupported expression in simulated PowerShell runtime.');
}

function interp(sc, raw) {
  let out = '', i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === '\u0001') {
      out += raw[i + 1] === 'Q' ? '"' : '$';
      i += 2;
      continue;
    }
    if (c === '$' && raw[i + 1] === '(') {
      let depth = 0, k = i + 1;
      for (; k < raw.length; k++) {
        if (raw[k] === "'" || raw[k] === '"') {
          const qq = raw[k++];
          while (k < raw.length && raw[k] !== qq) { if (qq === '"' && raw[k] === '`') k++; k++; }
          continue;
        }
        if (raw[k] === '(') depth++;
        else if (raw[k] === ')') { depth--; if (!depth) break; }
      }
      const inner = raw.slice(i + 2, k);
      const st = parse(inner);
      const r = runStatements(sc, st);
      out += r.map(toStr).join(' ');
      i = k + 1;
      continue;
    }
    if (c === '$' && /[A-Za-z_{]/.test(raw[i + 1] || '')) {
      const m = /^\$(\{[^}]+\}|(?:env:)?[A-Za-z_]\w*)/i.exec(raw.slice(i));
      if (m) {
        const tok = m[1].replace(/^\{|\}$/g, '');
        const isEnv = /^env:/i.test(tok);
        const v = evalVar(sc, { name: isEnv ? tok.slice(4) : tok, env: isEnv });
        out += Array.isArray(v) ? v.map(toStr).join(' ') : toStr(v);
        i += m[0].length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

function evalStaticProp(sc, type, member) {
  const t = type.replace(/^system\./, ''), m = member.toLowerCase();
  const nowMs = sc.S.L.wnow;
  if (t === 'datetime') {
    if (m === 'now' || m === 'utcnow') return new Date(nowMs);
    if (m === 'today') { const d = new Date(nowMs); d.setUTCHours(0, 0, 0, 0); return d; }
  }
  if (t === 'math') {
    if (m === 'pi') return Math.PI;
    if (m === 'e') return Math.E;
  }
  if (t === 'environment') {
    if (m === 'machinename') return sc.S.host;
    if (m === 'username') return isWinHost(sc.S.L, sc.S.host) ? 'adm-alt01' : 'adm-alt01';
    if (m === 'newline') return '\n';
  }
  if (t === 'string' && m === 'empty') return '';
  if (t === 'int32' && m === 'maxvalue') return 2147483647;
  throw new PSError(`Unable to find type or static property [${type}]::${member}.`);
}

function callMethod(sc, e) {
  const args = e.args.map(a => evalExpr(sc, a));
  const m = (e.name || '').toLowerCase();
  if (e.o.k === 'static' || e.stat) {
    const t = e.o.type.replace(/^system\./, '').replace(/^io\./, '');
    if (t === 'math') {
      if (m === 'round') {
        const digits = args[1] != null ? Number(args[1]) : 0;
        const f = Math.pow(10, digits);
        return Math.round(Number(args[0]) * f) / f;
      }
      if (typeof Math[m] === 'function') return Math[m](...args.map(Number));
    }
    if (t === 'string') {
      if (m === 'isnullorempty') return args[0] == null || String(args[0]) === '';
      if (m === 'isnullorwhitespace') return args[0] == null || String(args[0]).trim() === '';
      if (m === 'join') return (Array.isArray(args[1]) ? args[1] : [args[1]]).map(toStr).join(toStr(args[0]));
      if (m === 'format') return compare('f', args[0], args.slice(1), false);
    }
    if (t === 'datetime' && m === 'parse') return toDate(args[0]);
    if (t === 'datetime' && m === 'parseexact') { const d = toDate(args[0]); if (!d) throw castFail(args[0], 'System.DateTime'); return d; }
    if (t === 'timespan') {
      if (m === 'fromdays') return makeTimeSpan(Number(args[0]) * D);
      if (m === 'fromhours') return makeTimeSpan(Number(args[0]) * H);
      if (m === 'fromminutes') return makeTimeSpan(Number(args[0]) * MIN);
    }
    if (t === 'guid' && m === 'newguid') return gid('guid:' + Math.random() + ':' + sc.S.L.wnow);
    if ((t === 'path' || t === 'io.path')) {
      if (m === 'combine') return normPath(sc.S.L, sc.S.host, args.map(toStr).join(isWinHost(sc.S.L, sc.S.host) ? '\\' : '/'), sc.S.cwd);
      if (m === 'getfilename') return baseName(toStr(args[0]));
      if (m === 'getextension') { const b = baseName(toStr(args[0])); const idx = b.lastIndexOf('.'); return idx >= 0 ? b.slice(idx) : ''; }
    }
    throw new PSError(`Method invocation failed because [${e.o.type}] does not contain a method named '${e.name}'.`);
  }

  const o = evalExpr(sc, e.o);
  if (o == null) throw new PSError(`You cannot call a method on a null-valued expression (calling '${e.name}').`);

  if (o instanceof Date) {
    if (m === 'adddays') return new Date(o.getTime() + Number(args[0]) * D);
    if (m === 'addhours') return new Date(o.getTime() + Number(args[0]) * H);
    if (m === 'addminutes') return new Date(o.getTime() + Number(args[0]) * MIN);
    if (m === 'addseconds') return new Date(o.getTime() + Number(args[0]) * 1000);
    if (m === 'addmonths') { const d = new Date(o.getTime()); d.setUTCMonth(d.getUTCMonth() + Number(args[0])); return d; }
    if (m === 'addyears') { const d = new Date(o.getTime()); d.setUTCFullYear(d.getUTCFullYear() + Number(args[0])); return d; }
    if (m === 'tostring') return args[0] ? formatDatePattern(o, args[0]) : fmtDate(o);
    if (m === 'toshortdatestring') return formatDatePattern(o, 'dd/MM/yyyy');
    if (m === 'touniversaltime' || m === 'tolocaltime') return o;
  }
  if (typeof o === 'string') {
    switch (m) {
      case 'toupper': return o.toUpperCase();
      case 'tolower': return o.toLowerCase();
      case 'trim': return args[0] ? o.replace(new RegExp(`^[${args[0]}]+|[${args[0]}]+$`, 'g'), '') : o.trim();
      case 'trimstart': return o.trimStart();
      case 'trimend': return o.trimEnd();
      case 'startswith': return o.toLowerCase().startsWith(toStr(args[0]).toLowerCase());
      case 'endswith': return o.toLowerCase().endsWith(toStr(args[0]).toLowerCase());
      case 'contains': return o.includes(toStr(args[0]));
      case 'replace': return o.split(toStr(args[0])).join(toStr(args[1] ?? ''));
      case 'split': return o.split(toStr(args[0] ?? ' '));
      case 'substring': return args.length > 1 ? o.slice(Number(args[0]), Number(args[0]) + Number(args[1])) : o.slice(Number(args[0]));
      case 'indexof': return o.indexOf(toStr(args[0]));
      case 'padleft': return o.padStart(Number(args[0]), toStr(args[1] || ' '));
      case 'padright': return o.padEnd(Number(args[0]), toStr(args[1] || ' '));
      case 'tostring': return o;
      case 'gettype': return T('TypeInfo', { Name: 'String', FullName: 'System.String' });
    }
  }
  if (Array.isArray(o)) {
    if (m === 'contains') return o.some(x => truthy(compare('eq', x, args[0], false)));
    if (m === 'where' && args[0] && args[0].__sb) return o.filter(x => truthy(runSB(sc, args[0], x)));
    if (m === 'foreach' && args[0] && args[0].__sb) return o.map(x => runSB(sc, args[0], x)).flat().filter(x => x !== null && x !== undefined);
    if (m === 'gettype') return T('TypeInfo', { Name: 'Object[]', FullName: 'System.Object[]' });
  }
  if (isObj(o)) {
    if (o.__t === 'PSCmdlet' && m === 'shouldprocess') {
      return typeof o.ShouldProcess === 'function' ? o.ShouldProcess(toStr(args[0]), args[1] != null ? toStr(args[1]) : undefined) : true;
    }
    if ((o.__t === 'Hashtable' || o.__t === 'OrderedDictionary')) {
      if (m === 'containskey' || m === 'contains') return Object.keys(o).some(k => k.toLowerCase() === toStr(args[0]).toLowerCase());
      if (m === 'add') { o[toStr(args[0])] = args[1]; return undefined; }
      if (m === 'remove') { const k = Object.keys(o).find(x => x.toLowerCase() === toStr(args[0]).toLowerCase()); if (k) delete o[k]; return undefined; }
    }
    if (m === 'gettype') return T('TypeInfo', { Name: o.__t || 'PSObject', FullName: typeFull(o.__t) });
    if (m === 'tostring') return toStr(o);
  }
  if (typeof o === 'number' || typeof o === 'boolean') {
    if (m === 'tostring') return args[0] && typeof o === 'number' && /^N\d*$/i.test(args[0]) ? o.toFixed(Number(String(args[0]).slice(1) || 2)) : toStr(o);
    if (m === 'gettype') return T('TypeInfo', { Name: typeof o === 'number' ? 'Int32' : 'Boolean', FullName: typeof o === 'number' ? 'System.Int32' : 'System.Boolean' });
  }
  throw new PSError(`Method invocation failed because [${typeFull(o.__t)}] does not contain a method named '${e.name}'.`);
}

// ===================================================================== exécution des instructions et scriptblocks
function runSB(sc, sb, item, extraLocals) {
  const locals = Object.assign({ _: item, psitem: item }, extraLocals || {});
  const s2 = new Scope(sc.S, sb.sc || sc, locals);
  const body = sb.body || { blocks: { stmts: sb.b || [] } };
  const r = execScriptBody(s2, body, [], item !== undefined ? [item] : null);
  return r.length === 0 ? null : r.length === 1 ? r[0] : r;
}

const emit = (S, r) => { for (const x of r) if (x !== null && x !== undefined) S.side.push({ o: x }); };
const visible = v => { const o = {}; for (const k of Object.keys(v)) if (!/^(psscriptroot|pscommandpath|pscmdlet|psboundparameters|args|_|psitem|matches|whatifpreference|erroractionpreference)$/.test(k) && v[k] !== undefined && !(v[k] && v[k].__sb)) o[k] = toStr(Array.isArray(v[k]) && v[k].length > 4 ? `(${v[k].length} objets)` : v[k]); return o; };
function trace(sc, st) { const S = sc.S; if (!S.tr || !st.ln || S.tr.S.length > 1500) return; const v = {}; let s = sc; const chain = []; while (s) { if (s !== S.rootScope) chain.unshift(s); s = s.parent; } chain.forEach(c => Object.assign(v, c.v)); S.tr.S.push({ ln: st.ln, k: st.k, vars: visible(v), out: S.tr.len() }); }
// Une erreur d'instruction s'affiche, puis le script continue à l'instruction suivante. throw, -ErrorAction Stop et un bloc try changent la règle.
function runStatements(sc, list) {
  const out = [], S = sc.S;
  for (const st of list || []) {
    if (st.ln && S.frame) S.frame.at = st;
    if (st.k !== 'func') trace(sc, st);
    let r;
    try { r = runStatement(sc, st); } catch (e) {
      if (!(e instanceof PSError) || e.fatal || e.parse || S.tryDepth || String(sc.get('erroractionpreference') || '').toLowerCase() === 'stop') throw e;
      S.errors.push(e); S.lastOk = false; S.side.push({ t: K.errText(e, S) }); continue;
    }
    if (r && r.length) { if (S.stream) emit(S, r); else out.push(...r); }
  }
  return out;
}

function makeErrorRecord(err) {
  const msg = err && err.message ? err.message : String(err);
  return T('ErrorRecord', {
    Exception: T('Exception', { Message: msg, Type: err.id || 'System.Management.Automation.RuntimeException' }),
    Message: msg,
    FullyQualifiedErrorId: err.id || (err.cmd ? `${err.code || 'CommandError'},${err.cmd}` : 'RuntimeException'),
    CategoryInfo: err.cmd ? `InvalidOperation: (${err.cmd}:String)` : 'OperationStopped',
    InvocationInfo: T('InvocationInfo', { MyCommand: err.cmd || '' }),
  });
}

// condition d'un if ou d'une boucle : un pipeline, ou une affectation dont on lit la valeur
function runCond(sc, c) {
  if (c.k === 'pipe') return runPipe(sc, c);
  const r = runStatement(sc, c); return c.k === 'assign' ? flat1(evalExpr(sc, c.target)) : r;
}

function runStatement(sc, st) {
  if (!st) return [];
  if (st.k === 'func') {
    sc.S.funcs[st.name.toLowerCase()] = { name: st.name, body: st.body, closure: sc };
    return [];
  }
  if (st.k === 'inc') {
    const old = Number(evalExpr(sc, st.target) || 0);
    const nv = old + st.delta;
    assignTarget(sc, st.target, nv);
    return [];
  }
  if (st.k === 'assign') {
    const r = quiet(sc.S, () => st.val.k === 'pipe' ? runPipe(sc, st.val) : runStatement(sc, st.val));
    const forceArray = st.val.k === 'pipe' && st.val.els.length === 1 && st.val.els[0].k === 'expr' && (st.val.els[0].e.k === 'arr' || st.val.els[0].e.k === 'array');
    let val = r.length === 0 ? (forceArray ? [] : null) : (r.length === 1 && !forceArray ? r[0] : r);
    if (st.op !== '=') {
      const old = evalExpr(sc, st.target);
      if (st.op === '+=') {
        val = Array.isArray(old) ? old.concat(Array.isArray(val) ? val : [val])
            : typeof old === 'string' ? old + toStr(val)
            : old == null ? val : Number(old) + Number(val);
      } else {
        val = st.op === '*=' ? Number(old) * Number(val) : st.op === '/=' ? Number(old) / Number(val) : Number(old) - Number(val);
      }
    }
    if (st.castType) val = castVal(st.castType, val);
    assignTarget(sc, st.target, val);
    return [];
  }
  if (st.k === 'foreach') {
    const coll = quiet(sc.S, () => runPipe(sc, st.coll));
    const out = [];
    for (const it of coll) {
      if (it === null && coll.length === 1) break;
      sc.set(st.v, it);
      if (sc.S.frame && st.ln) sc.S.frame.at = st;
      try {
        out.push(...runStatements(sc, st.body));
      } catch (sig) {
        if (sig instanceof BreakSignal) break;
        if (sig instanceof ContinueSignal) continue;
        throw sig;
      }
    }
    return out;
  }
  if (st.k === 'for') {
    if (st.init) runStatement(sc, st.init);
    const out = [];
    let guard = 0;
    for (;;) {
      if (++guard > 5000) throw new PSError('Loop iteration limit exceeded in simulation.');
      if (st.cond) {
        const cr = quiet(sc.S, () => runCond(sc, st.cond));
        if (!truthy(cr.length === 1 ? cr[0] : cr)) break;
      }
      try {
        out.push(...runStatements(sc, st.body));
      } catch (sig) {
        if (sig instanceof BreakSignal) break;
        if (sig instanceof ContinueSignal) { if (st.step) runStatement(sc, st.step); continue; }
        throw sig;
      }
      if (st.step) runStatement(sc, st.step);
    }
    return out;
  }
  if (st.k === 'do') {
    const out = [];
    let guard = 0;
    for (;;) {
      if (++guard > 5000) throw new PSError('Loop iteration limit exceeded in simulation.');
      try { out.push(...runStatements(sc, st.body)); } catch (sig) { if (sig instanceof BreakSignal) break; if (!(sig instanceof ContinueSignal)) throw sig; }
      const cr = quiet(sc.S, () => runCond(sc, st.cond)), t = truthy(cr.length === 1 ? cr[0] : cr);
      if (st.until ? t : !t) break;
    }
    return out;
  }
  if (st.k === 'while') {
    const out = [];
    let guard = 0;
    for (;;) {
      if (++guard > 5000) throw new PSError('Loop iteration limit exceeded in simulation.');
      const cr = quiet(sc.S, () => runCond(sc, st.cond));
      if (!truthy(cr.length === 1 ? cr[0] : cr)) break;
      try {
        out.push(...runStatements(sc, st.body));
      } catch (sig) {
        if (sig instanceof BreakSignal) break;
        if (sig instanceof ContinueSignal) continue;
        throw sig;
      }
    }
    return out;
  }
  if (st.k === 'if') {
    for (const [c, b] of st.branches) {
      const r = quiet(sc.S, () => runCond(sc, c));
      if (truthy(r.length === 1 ? r[0] : r)) return runStatements(sc, b);
    }
    return st.els ? runStatements(sc, st.els) : [];
  }
  if (st.k === 'switch') {
    const vr = quiet(sc.S, () => runPipe(sc, st.val));
    const items = vr.length ? vr : [null];
    const out = [];
    for (const item of items) {
      let matched = false;
      for (const [patNode, cb] of st.cases) {
        let ok = false;
        if (patNode.k === 'sb') {
          ok = truthy(runSB(sc, { __sb: true, body: patNode.body, sc }, item));
        } else {
          const pv = evalExpr(sc, patNode);
          const op = st.mode === 'regex' ? 'match' : st.mode === 'wildcard' ? 'like' : 'eq';
          ok = truthy(compare(op, item, pv, false));
        }
        if (ok) {
          matched = true;
          const s2 = new Scope(sc.S, sc, { _: item });
          try { out.push(...runStatements(s2, cb)); }
          catch (sig) { if (sig instanceof BreakSignal) break; throw sig; }
        }
      }
      if (!matched && st.defCase) {
        const s2 = new Scope(sc.S, sc, { _: item });
        try { out.push(...runStatements(s2, st.defCase)); }
        catch (sig) { if (sig instanceof BreakSignal) break; throw sig; }
      }
    }
    return out;
  }
  if (st.k === 'try') {
    const out = [];
    let caughtErr = null;
    sc.S.tryDepth = (sc.S.tryDepth || 0) + 1;
    try {
      try { out.push(...runStatements(sc, st.tryBody)); } finally { sc.S.tryDepth--; }
    } catch (e) {
      if (e && e.isAsk) throw e;
      if (e instanceof ReturnSignal || e instanceof ExitSignal || e instanceof BreakSignal || e instanceof ContinueSignal) {
        if (st.fin) out.push(...runStatements(sc, st.fin));
        throw e;
      }
      caughtErr = e instanceof PSError ? e : new PSError(e && e.message ? e.message : String(e));
    }
    if (caughtErr) {
      sc.S.errors.push(caughtErr);
      const rec = makeErrorRecord(caughtErr);
      let handled = false;
      for (const c of st.catches) {
        if (!c.types.length || c.types.some(tp => (rec.FullyQualifiedErrorId + ' ' + rec.Exception.Type + ' ' + (caughtErr.type || '')).toLowerCase().includes(tp.toLowerCase().split('.').pop()))) {
          handled = true;
          const hadItem = Object.prototype.hasOwnProperty.call(sc.v, '_');
          const previousItem = sc.v._;
          sc.v._ = rec;
          try {
            out.push(...runStatements(sc, c.body));
          } finally {
            if (hadItem) sc.v._ = previousItem;
            else delete sc.v._;
            if (st.fin) out.push(...runStatements(sc, st.fin));
          }
          sc.S.lastOk = true;
          return out;
        }
      }
      if (st.fin) out.push(...runStatements(sc, st.fin));
      if (!handled) throw caughtErr;
    } else if (st.fin) {
      out.push(...runStatements(sc, st.fin));
    }
    return out;
  }
  if (st.k === 'throw') {
    if (!st.e) throw new PSError('ScriptHalted', { id: 'ScriptHalted', fatal: true });
    const r = quiet(sc.S, () => runPipe(sc, st.e));
    const v = r.length === 1 ? r[0] : r.map(toStr).join(' ');
    throw new PSError(isObj(v) && v.__t === 'ErrorRecord' ? v.Message : toStr(v), { id: 'ScriptHalted', fatal: true });
  }
  if (st.k === 'return') {
    const r = st.e ? runPipe(sc, st.e) : [];
    throw new ReturnSignal(r);
  }
  if (st.k === 'exit') { const r = st.e ? quiet(sc.S, () => runPipe(sc, st.e)) : []; throw new ExitSignal(r.length ? Number(r[0]) || 0 : 0); }
  if (st.k === 'break') throw new BreakSignal();
  if (st.k === 'continue') throw new ContinueSignal();
  return runPipe(sc, st);
}

function assignTarget(sc, target, val) {
  if (target.k === 'var') {
    if (/^(true|false|null)$/i.test(target.name)) throw new PSError(`Cannot overwrite variable ${target.name} because it is read-only or constant.`);
    if (target.env) {
      sc.S.rootScope.set('env:' + target.name.toLowerCase(), toStr(val), true);
      return;
    }
    if (target.scopeHint === 'global' || target.scopeHint === 'script') sc.S.rootScope.set(target.name, val, true);
    else if (target.scopeHint === 'local' || target.scopeHint === 'private') sc.set(target.name, val, true);
    else sc.set(target.name, val, false);
  } else if (target.k === 'member') {
    setProp(evalExpr(sc, target.o), target.name, val);
  } else if (target.k === 'index') {
    const o = evalExpr(sc, target.o), i = evalExpr(sc, target.idx);
    if (Array.isArray(o)) o[Number(i)] = val;
    else setProp(o, toStr(i), val);
  }
}

const flat1 = v => v === undefined ? [] : Array.isArray(v) ? v : [v];

function runPipe(sc, pipe) {
  let input = null;
  for (let i = 0; i < pipe.els.length; i++) {
    const el = pipe.els[i];
    if (el.k === 'expr') {
      const v = evalExpr(sc, el.e);
      input = v === null ? (pipe.els.length === 1 ? [null] : []) : Array.isArray(v) ? v : [v];
      continue;
    }
    const S = sc.S, st = S.stream, lastEl = i === pipe.els.length - 1;
    S.stream = st && lastEl && (pipe.els.length === 1 || /^(foreach-object|%|foreach)$/i.test(el.name));
    try { input = runCmd(sc, el, input, lastEl); } finally { S.stream = st; }
  }
  return (input || []).filter(x => x !== undefined && !(x === null && pipe.els.length > 1));
}

// ===================================================================== liaison des paramètres & fonctions avancées
const SWITCHES = new Set([
  'all', 'nowelcome', 'autosize', 'descending', 'unique', 'notypeinformation', 'force', 'usedevicecode',
  'passthru', 'wrap', 'listavailable', 'full', 'detailed', 'examples', 'online', 'confirm', 'whatif',
  'sum', 'average', 'maximum', 'minimum', 'noelement', 'asstring', 'compress', 'append', 'casesensitive',
  'raw', 'help', 'recurse', 'file', 'directory', 'codesigningcert', 'list', 'asplaintext', 'defaultvault',
  'lockedout', 'accountinactive', 'accountexpired', 'usersonly', 'computersonly', 'recursive',
  'asSecureString'.toLowerCase(), 'nonewline', 'nologo', 'accountdisabled', 'allowstartifonbatteries', 'startwhenavailable', 'fragment', 'noprofile', 'noninteractive', 'daily', 'weekly', 'atstartup', 'once',
  'quiet', 'newest', 'error', 'warning', 'verbose',
]);

function evArg(sc, v) {
  if (v.k === 'lit') return v.v;
  return evalExpr(sc, v);
}

function bindArgs(sc, node, extraSwitches) {
  const merged = {};
  const pos = [];
  const order = node.args || [];
  for (let k = 0; k < order.length; k++) {
    const a = order[k];
    if (a.k === 'splat') {
      const sv = sc.get(a.name);
      if (isObj(sv) && (sv.__t === 'Hashtable' || sv.__t === 'OrderedDictionary')) {
        for (const hk of Object.keys(sv)) merged[hk.toLowerCase()] = sv[hk];
      } else if (Array.isArray(sv)) {
        pos.push(...sv);
      }
      continue;
    }
    if (a.k === 'param') {
      const n = a.n.toLowerCase();
      if (a.v !== undefined) {
        merged[n] = evArg(sc, a.v);
        continue;
      }
      const isSw = SWITCHES.has(n) || (extraSwitches && extraSwitches.has(n));
      const nx = order[k + 1];
      if (nx && nx.k === 'arg' && !isSw) {
        merged[n] = evArg(sc, nx.v);
        k++;
        continue;
      }
      merged[n] = true;
      merged['__sw_' + n] = true;
    } else {
      pos.push(evArg(sc, a.v));
    }
  }
  return { named: merged, pos };
}

const pget = (b, ...names) => {
  for (const n of names) {
    const k = n.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(b.named, k)) return b.named[k];
    // Préfixe non ambigu PowerShell (-Prop -> -Properties si unique ? géré via liste d'alias explicite)
  }
  return undefined;
};

// Exécution d'une fonction utilisateur ou d'un script .ps1
function execScriptBody(fnScope, body, boundArgs, pipeInput, cmdName) {
  const S = fnScope.S;
  const params = body.params || [];
  const extraSw = new Set(params.filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
  const b = boundArgs && boundArgs.named ? boundArgs : { named: {}, pos: [] };

  // Support de $PSCmdlet (ShouldProcess) si [CmdletBinding(SupportsShouldProcess)]
  const whatIfActive = !!(pget(b, 'WhatIf') || fnScope.get('whatifpreference'));
  const psCmdlet = T('PSCmdlet', {});
  psCmdlet.ShouldProcess = (target, action) => {
    const actTxt = action || cmdName || 'Opération';
    if (whatIfActive) {
      S.side.push(`What if: Performing the operation "${actTxt}" on target "${target}".`);
      PW.ev(S.L, 'whatif', { cmd: cmdName || actTxt, target: String(target), by: S.by });
      return false;
    }
    return true;
  };
  fnScope.set('PSCmdlet', psCmdlet, true);
  if (whatIfActive) fnScope.set('WhatIfPreference', true, true);

  // Lier les paramètres déclarés
  let posIdx = 0;
  const pipeParam = params.find(p => p.fromPipe || p.fromPipeProp);
  const bindBaseParams = () => {
    posIdx = 0;
    const psBound = T('Hashtable', {});
    for (const pm of params) {
      const k = pm.name.toLowerCase();
      let val;
      if (Object.prototype.hasOwnProperty.call(b.named, k)) {
        val = b.named[k];
        psBound[pm.name] = val;
      } else if (!pm.isSwitch && posIdx < b.pos.length && !(pm === pipeParam && pipeInput && pipeInput.length)) {
        val = b.pos[posIdx++];
        psBound[pm.name] = val;
      } else if (pm.def) {
        val = evalExpr(fnScope, pm.def);
      } else if (pm.isSwitch) {
        val = false;
      } else {
        val = undefined;
      }
      if (val !== undefined) {
        val = validateAndCoerceParam(pm, val, cmdName);
        fnScope.set(pm.name, val, true);
      } else if (pm.mandatory && !(pm === pipeParam && pipeInput && pipeInput.length)) {
        S.side.push({ t: `\ncmdlet ${cmdName || 'Function'} at command pipeline position 1\nSupply values for the following parameters:` });
        fnScope.set(pm.name, validateAndCoerceParam(pm, K.askUser(S, pm.name, false), cmdName), true);
      } else {
        fnScope.set(pm.name, null, true);
      }
    }
    fnScope.set('PSBoundParameters', psBound, true);
    fnScope.set('args', b.pos.slice(posIdx), true);
  };

  bindBaseParams();
  void extraSw;

  const out = [];
  try {
    if (body.blocks.begin || body.blocks.process || body.blocks.end) {
      if (body.blocks.begin) out.push(...runStatements(fnScope, body.blocks.begin));
      if (body.blocks.process) {
        const items = pipeInput && pipeInput.length ? pipeInput : [null];
        for (const it of items) {
          fnScope.set('_', it, true);
          fnScope.set('psitem', it, true);
          if (pipeParam && it !== null) {
            let pval = pmValueFromPipe(pipeParam, it);
            pval = validateAndCoerceParam(pipeParam, pval, cmdName);
            fnScope.set(pipeParam.name, pval, true);
          }
          out.push(...runStatements(fnScope, body.blocks.process));
        }
      }
      if (body.blocks.end) out.push(...runStatements(fnScope, body.blocks.end));
    } else {
      if (pipeParam && pipeInput && pipeInput.length) {
        for (const it of pipeInput) {
          fnScope.set('_', it, true);
          let pval = pmValueFromPipe(pipeParam, it);
          pval = validateAndCoerceParam(pipeParam, pval, cmdName);
          fnScope.set(pipeParam.name, pval, true);
          out.push(...runStatements(fnScope, body.blocks.stmts));
        }
      } else {
        if (pipeInput && pipeInput.length === 1) fnScope.set('_', pipeInput[0], true);
        out.push(...runStatements(fnScope, body.blocks.stmts));
      }
    }
  } catch (sig) {
    if (sig instanceof ReturnSignal) {
      out.push(...(sig.val || []));
      return out;
    }
    throw sig;
  }
  return out;
}

function pmValueFromPipe(pm, item) {
  if (pm.fromPipeProp && isObj(item)) {
    const v = getProp(item, pm.name);
    if (v !== null && v !== undefined) return v;
  }
  if (pm.fromPipe) return item;
  return item;
}

function validateAndCoerceParam(pm, val, cmdName) {
  if (pm.isSwitch) return truthy(val);
  if (pm.type) val = castVal(pm.type, val);
  if (pm.validateNotNullOrEmpty && (val === null || val === undefined || val === '' || (Array.isArray(val) && !val.length))) {
    throw new PSError(`Cannot validate argument on parameter '${pm.name}'. The argument is null or empty.`, { cmd: cmdName, id: 'ParameterArgumentValidationError' });
  }
  if (pm.validateSet) {
    const check = x => pm.validateSet.some(s => s.toLowerCase() === toStr(x).toLowerCase());
    const arr = Array.isArray(val) ? val : [val];
    for (const x of arr) {
      if (!check(x)) {
        throw new PSError(`Cannot validate argument on parameter '${pm.name}'. The argument "${toStr(x)}" does not belong to the set "${pm.validateSet.join(',')}" specified by the ValidateSet attribute.`, { cmd: cmdName, id: 'ParameterArgumentValidationError' });
      }
    }
  }
  if (pm.validateRange) {
    const n = Number(val);
    if (isNaN(n) || n < pm.validateRange[0] || n > pm.validateRange[1]) {
      throw new PSError(`Cannot validate argument on parameter '${pm.name}'. The ${val} argument is outside the [${pm.validateRange[0]}, ${pm.validateRange[1]}] range.`, { cmd: cmdName, id: 'ParameterArgumentValidationError' });
    }
  }
  if (pm.validatePattern && !new RegExp(pm.validatePattern, 'i').test(toStr(val))) {
    throw new PSError(`Cannot validate argument on parameter '${pm.name}'. The argument "${toStr(val)}" does not match the "${pm.validatePattern}" pattern.`, { cmd: cmdName, id: 'ParameterArgumentValidationError' });
  }
  return val;
}

Object.assign(K, {
  PSError, graphErr, parseScript, parse, T, isObj, typeFull, fmtDate, isoDate, toDate, makeTimeSpan,
  parseTimeSpanArg, truthy, toStr, getProp, compare, formatDatePattern, Scope, hostOf, runSB, runStatements,
  makeErrorRecord, runStatement, quiet, emit, ReturnSignal, ExitSignal, AskSignal, flat1, evArg, bindArgs, pget, execScriptBody
});
})(typeof window !== 'undefined' ? window : globalThis);
