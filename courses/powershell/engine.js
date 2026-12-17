/* Uptime · PowerShell — interpréteur PowerShell 7.5 pédagogique (sans DOM) + adaptateur officiel G.ENGINE.
   Supporte : pipeline d'objets typés, variables/portées, tableaux, hashtables, PSCustomObject, splatting @params,
   if/elseif/else, foreach, for, while, switch, try/catch/finally, throw, return, fonctions avancées
   ([CmdletBinding(SupportsShouldProcess)], param([Parameter(Mandatory,ValueFromPipeline)][ValidateSet(...)])),
   invocation de scripts .ps1/.psm1 avec vérification ExecutionPolicy + signature Authenticode,
   remoting WinRM & SSH (New-PSSession, Enter-PSSession, Invoke-Command), module ActiveDirectory,
   Microsoft Graph PowerShell SDK, SecretManagement, JEA, ScheduledTasks, CSV/JSON/HTML et topologie SVG. */
(function (G) {
'use strict';
const PW = G.PW;
const { MIN, H, D, gid, sidOf, thumbOf, norm, clone, pad } = PW.util;
const { isWinHost, normPath, baseName, fsNode, fsMkdir, fsWrite, fsRead, fsDelete, fsList } = PW.fs;
const Q = PW.q;

// ===================================================================== erreurs et signaux de flux
class PSError extends Error {
  constructor(msg, o = {}) {
    super(msg);
    Object.assign(this, o);
    this.isPSError = true;
  }
}
class ReturnSignal { constructor(val) { this.val = val; } }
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

P.statement = function () {
  this.ws(true);
  // function Name { ... } ou function Name($a, $b) { ... }
  const fm = /^function\s+([A-Za-z_][\w:-]*)\s*/i.exec(this.s.slice(this.i));
  if (fm) {
    this.i += fm[0].length;
    const fnName = fm[1].replace(/^(global|script|local):/i, '');
    let inlineParams = null;
    if (this.peek() === '(') {
      this.i--; // reculer artificiellement ? non : parseParamBlock attend '('
      this.i++;
      this.i--;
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

  // while (...) { ... }
  const wm = /^while\s*\(/i.exec(this.s.slice(this.i));
  if (wm) {
    this.i += wm[0].length;
    this.ws(true);
    const cond = this.pipeline();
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
    const cond = this.pipeline();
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
        const c2 = this.pipeline();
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
      const am = /^(\+=|-=|=)(?!=)/.exec(this.s.slice(this.i));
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
  const pathCmd = /^(\.[\\/][^\s|;)}]+|[A-Za-z]:\\[^\s|;)}]+|\/[^\s|;)}]+\.ps1)\b/i.exec(this.s.slice(this.i));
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
  return S.L.hosts[S.host] || S.L.hosts['ADM-QL01'];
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
      username: win ? 'adm-ql01' : 'quentin',
      user: win ? 'adm-ql01' : 'quentin',
      userdomain: PW.DOMAIN_NETBIOS,
      userdnsdomain: PW.DOMAIN_DNS.toUpperCase(),
      userprofile: h.home,
      home: h.home,
      temp: win ? 'C:\\Temp' : '/tmp',
      tmp: win ? 'C:\\Temp' : '/tmp',
      psmodulepath: win
        ? 'C:\\Users\\adm-ql01\\Documents\\PowerShell\\Modules;C:\\Program Files\\PowerShell\\Modules;C:\\Scripts\\Modules;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\Modules'
        : '/home/quentin/.local/share/powershell/Modules:/usr/local/share/powershell/Modules:/opt/microsoft/powershell/7/Modules',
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
      PSVersion: '7.5.4',
      PSEdition: 'Core',
      GitCommitId: '7.5.4',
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

function castVal(type, v) {
  const t = String(type || '').replace(/^\[|\]$/g, '').toLowerCase();
  switch (t) {
    case 'int': case 'int32': case 'int64': case 'long': return Math.round(Number(v) || 0);
    case 'double': case 'float': case 'decimal': return Number(v) || 0;
    case 'string': return toStr(v);
    case 'bool': case 'boolean': return truthy(v);
    case 'datetime': return toDate(v);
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

function evalExpr(sc, e) {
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
  const nowMs = sc.S.L.now;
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
    if (m === 'username') return isWinHost(sc.S.L, sc.S.host) ? 'adm-ql01' : 'quentin';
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
    if (t === 'timespan') {
      if (m === 'fromdays') return makeTimeSpan(Number(args[0]) * D);
      if (m === 'fromhours') return makeTimeSpan(Number(args[0]) * H);
      if (m === 'fromminutes') return makeTimeSpan(Number(args[0]) * MIN);
    }
    if (t === 'guid' && m === 'newguid') return gid('guid:' + Math.random() + ':' + sc.S.L.now);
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

function runStatements(sc, list) {
  const out = [];
  for (const st of list || []) {
    const r = runStatement(sc, st);
    if (r && r.length) out.push(...r);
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
    const r = st.val.k === 'pipe' ? runPipe(sc, st.val) : runStatement(sc, st.val);
    const forceArray = st.val.k === 'pipe' && st.val.els.length === 1 && st.val.els[0].k === 'expr' && (st.val.els[0].e.k === 'arr' || st.val.els[0].e.k === 'array');
    let val = r.length === 0 ? (forceArray ? [] : null) : (r.length === 1 && !forceArray ? r[0] : r);
    if (st.op !== '=') {
      const old = evalExpr(sc, st.target);
      if (st.op === '+=') {
        val = Array.isArray(old) ? old.concat(Array.isArray(val) ? val : [val])
            : typeof old === 'string' ? old + toStr(val)
            : old == null ? val : Number(old) + Number(val);
      } else {
        val = Number(old) - Number(val);
      }
    }
    if (st.castType) val = castVal(st.castType, val);
    assignTarget(sc, st.target, val);
    return [];
  }
  if (st.k === 'foreach') {
    const coll = runPipe(sc, st.coll);
    const out = [];
    for (const it of coll) {
      if (it === null && coll.length === 1) break;
      sc.set(st.v, it);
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
        const cr = runPipe(sc, st.cond);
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
  if (st.k === 'while') {
    const out = [];
    let guard = 0;
    for (;;) {
      if (++guard > 5000) throw new PSError('Loop iteration limit exceeded in simulation.');
      const cr = runPipe(sc, st.cond);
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
      const r = runPipe(sc, c);
      if (truthy(r.length === 1 ? r[0] : r)) return runStatements(sc, b);
    }
    return st.els ? runStatements(sc, st.els) : [];
  }
  if (st.k === 'switch') {
    const vr = runPipe(sc, st.val);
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
    try {
      out.push(...runStatements(sc, st.tryBody));
    } catch (e) {
      if (e instanceof ReturnSignal || e instanceof BreakSignal || e instanceof ContinueSignal) {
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
    if (!st.e) throw new PSError('ScriptHalted', { id: 'ScriptHalted' });
    const r = runPipe(sc, st.e);
    const v = r.length === 1 ? r[0] : r.map(toStr).join(' ');
    throw new PSError(toStr(v), { id: 'ScriptHalted' });
  }
  if (st.k === 'return') {
    const r = st.e ? runPipe(sc, st.e) : [];
    throw new ReturnSignal(r);
  }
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
    input = runCmd(sc, el, input, i === pipe.els.length - 1);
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
  'runasvirtualaccount', 'fragment', 'noprofile', 'noninteractive', 'daily', 'weekly', 'atstartup', 'once',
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
      S.sideOut.push(`What if: Performing the operation "${actTxt}" on target "${target}".`);
      PW.ev(S.L, 'whatif', { cmd: cmdName || actTxt, target: String(target) });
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
        throw new PSError(`Cannot process command because of one or more missing mandatory parameters: ${pm.name}.`, { cmd: cmdName || 'Function', id: 'MissingMandatoryParameter' });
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

// ===================================================================== formatage des sorties PowerShell
const VIEWS = {
  ServiceController: ['Status', 'Name', 'DisplayName', 'StartType'],
  Process: ['Id', 'CPU', 'WS', 'ProcessName'],
  EventLogRecord: ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'],
  FileInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
  DirectoryInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
  X509Certificate2: ['Thumbprint', 'Subject', 'EnhancedKeyUsageList'],
  Signature: ['SignerCertificate', 'Status', 'StatusMessage', 'Path'],
  PSSession: ['Id', 'Name', 'ComputerName', 'ComputerType', 'State', 'ConfigurationName', 'Transport'],
  MicrosoftGraphUser: ['DisplayName', 'Id', 'Mail', 'UserPrincipalName'],
  MicrosoftGraphGroup: ['DisplayName', 'Id', 'MailNickname', 'Description'],
  MicrosoftGraphSubscribedSku: ['SkuPartNumber', 'SkuId', 'ConsumedUnits', 'PrepaidUnits'],
  MicrosoftGraphDevice: ['DisplayName', 'OperatingSystem', 'TrustType', 'IsCompliant', 'AccountEnabled'],
  MicrosoftGraphApplication: ['DisplayName', 'Id', 'AppId', 'SignInAudience'],
  MicrosoftGraphSignIn: ['CreatedDateTime', 'UserPrincipalName', 'AppDisplayName', 'IPAddress', 'ConditionalAccessStatus'],
  MicrosoftGraphDirectoryObject: ['Id', 'DeletedDateTime'],
  SecretVaultInfo: ['Name', 'ModuleName', 'IsDefaultVault'],
  SecretInformation: ['Name', 'Type', 'VaultName'],
  ScheduledTask: ['TaskPath', 'TaskName', 'State'],
  CommandInfo: ['CommandType', 'Name', 'Version', 'Source'],
  ModuleInfo: ['ModuleType', 'Version', 'PreRelease', 'Name', 'ExportedCommands'],
  GroupInfo: ['Count', 'Name', 'Group'],
  HistoryInfo: ['Id', 'CommandLine'],
  ExecutionPolicyRow: ['Scope', 'ExecutionPolicy'],
  // Vues CIM réelles (CimCmdlets) : PSComputerName en dernière colonne
  Win32_OperatingSystem: ['SystemDirectory', 'Organization', 'BuildNumber', 'RegisteredUser', 'SerialNumber', 'Version', 'PSComputerName'],
  Win32_LogicalDisk: ['DeviceID', 'DriveType', 'ProviderName', 'VolumeName', 'Size', 'FreeSpace', 'PSComputerName'],
  Win32_Service: ['ProcessId', 'Name', 'StartMode', 'State', 'Status', 'ExitCode', 'PSComputerName'],
  Win32_ComputerSystem: ['Name', 'PrimaryOwnerName', 'Domain', 'TotalPhysicalMemory', 'Model', 'Manufacturer', 'PSComputerName'],
};

const LISTVIEW = new Set(['PSSessionConfiguration', 'AuthContext', 'MeasureInfo', 'TimeSpan', 'MicrosoftGraphOrganization']);
// Le module ActiveDirectory ne définit aucune vue tableau : ses objets s'affichent en liste, propriétés triées par nom.
const ADLIST = new Set(['ADDomain', 'ADUser', 'ADGroup', 'ADComputer', 'ADOrganizationalUnit', 'ADPrincipal', 'ADAccount', 'ADObject']);
const ENUM_LIMIT = 4; // $FormatEnumerationLimit
const W = 118;

function cell(v) {
  if (v == null) return '';
  if (v instanceof Date) return fmtDate(v);
  if (Array.isArray(v)) {
    const items = v.slice(0, ENUM_LIMIT).map(x => isObj(x) ? (x.Name || x.SkuId || typeFull(x.__t)) : toStr(x));
    return '{' + items.join(', ') + (v.length > ENUM_LIMIT ? '…' : '') + '}';
  }
  if (isObj(v)) {
    if (v.__t === 'X509Certificate2') return v.Thumbprint;
    if (v.__t === 'MicrosoftGraphLicenseUnitsDetail') return `Enabled=${v.Enabled}`;
    if (v.__t === 'PSCustomObject') return toStr(v);
    if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') return '{' + Object.keys(v).join(', ') + '}';
    return toStr(v);
  }
  return toStr(v);
}

// Format-Table : une espace entre colonnes, nombres alignés à droite, troncature « … » au-delà de la largeur.
function fmtTable(objs, cols, minW, leftOnly) {
  if (!objs.length) return '';
  // Chaîne multiligne : seule la première ligne apparaît, suivie de « … » (PowerShell 7).
  const firstLine = t => { const k = t.search(/\r?\n/); return k < 0 ? t : t.slice(0, k).trimEnd() + '…'; };
  const rows = objs.map(o => cols.map(c => firstLine(cell(o == null ? null : getProp(o, c))).replace(/\t/g, ' ')));
  const nums = cols.map((c, i) => !leftOnly && rows.every(r => r[i] === '' || /^-?\d+([.,]\d+)?$/.test(r[i])) && rows.some(r => r[i] !== ''));
  const w = cols.map((c, i) => Math.max(c.length, (minW && minW[i]) || 0, ...rows.map(r => r[i].length)));
  const total = () => w.reduce((a, b) => a + b, 0) + (w.length - 1);
  while (total() > W) {
    const mx = Math.max(...w);
    const j = w.lastIndexOf(mx);
    if (mx <= 10 || j < 0) break;
    w[j] = Math.max(10, w[j] - Math.ceil((total() - W) / 2));
  }
  const fit = (s, n, i) => s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : (nums[i] ? s.padStart(n) : s.padEnd(n));
  const lines = [
    '',
    cols.map((c, i) => fit(c, w[i], i)).join(' ').trimEnd(),
    cols.map((c, i) => fit('-'.repeat(c.length), w[i], i)).join(' ').trimEnd(),
  ];
  for (const r of rows) lines.push(r.map((x, i) => fit(x, w[i], i)).join(' ').trimEnd());
  lines.push('');
  return lines.join('\n');
}

function fmtList(objs, cols) {
  const out = [''];
  for (const o of objs) {
    const keys = cols && !cols.includes('*') ? cols : Object.keys(o);
    if (!keys.length) continue;
    const w = Math.max(...keys.map(k => k.length));
    for (const k of keys) {
      out.push(k.padEnd(w) + ' : ' + cell(getProp(o, k)).replace(/\n/g, '\n' + ' '.repeat(w + 3)));
    }
    out.push('');
  }
  return out.join('\n');
}

const fmtObj = text => T('Fmt', { __fmt: true, text });

// Vue par défaut de Get-ChildItem (FileSystem.format.ps1xml), culture fr-FR : un bloc par dossier parent.
function fmtDir(items) {
  const out = [];
  let cur = null;
  for (const it of items) {
    const full = String(it.FullName || it.Name || '');
    const k = Math.max(full.lastIndexOf('\\'), full.lastIndexOf('/'));
    const parent = it.DirectoryName || (k > 0 ? full.slice(0, k) : (k === 0 ? '/' : '')) || '';
    if (parent !== cur) {
      cur = parent;
      out.push('', `    Directory: ${parent}`, '',
        'Mode'.padEnd(7) + ' ' + 'LastWriteTime'.padStart(26) + ' ' + 'Length'.padStart(14) + ' Name',
        '----'.padEnd(7) + ' ' + '-------------'.padStart(26) + ' ' + '------'.padStart(14) + ' ----');
    }
    const d = it.LastWriteTime instanceof Date ? it.LastWriteTime : toDate(it.LastWriteTime);
    const when = d ? `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${(pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())).padStart(8)}` : '';
    out.push(String(it.Mode || '').padEnd(7) + ' ' + when.padStart(26) + ' ' + (it.Length == null ? '' : String(it.Length)).padStart(14) + ' ' + it.Name);
  }
  out.push('');
  return out.join('\n');
}

// Vue par défaut de Get-Process (PowerShell 7.4+) : mémoire en Mo, CPU en secondes.
const SESSION0 = /^(system|idle|svchost|lsass|services|wininit|csrss|smss|spoolsv|sshd|winrm|ntds|dns|dfsrs|ismserv|w3wp|sqlservr|systemd|cron)$/i;
function fmtProcess(items) {
  const mb = n => (Number(n || 0) / 1048576).toFixed(2);
  const head = [['NPM(K)', 7], ['PM(M)', 8], ['WS(M)', 10], ['CPU(s)', 10], ['Id', 7], ['SI', 3]];
  const remote = items.some(p => p.PSComputerName);
  const nw = remote ? Math.max(11, ...items.map(p => String(p.ProcessName || p.Name || '').length)) : 0;
  const out = ['', head.map(([h, n]) => h.padStart(n)).join(' ') + ' ' + (remote ? 'ProcessName'.padEnd(nw) + ' PSComputerName' : 'ProcessName'),
    head.map(([h, n]) => '-'.repeat(h.length).padStart(n)).join(' ') + ' ' + (remote ? '-----------'.padEnd(nw) + ' --------------' : '-----------')];
  for (const p of items) {
    const name = p.ProcessName || p.Name || '';
    const npm = p.NPM != null ? p.NPM : 8 + (Number(p.Id || 0) % 57);
    const cpu = p.CPU == null ? '' : Number(p.CPU).toFixed(2);
    const si = p.SI != null ? p.SI : (SESSION0.test(name) ? 0 : 1);
    out.push([String(npm).padStart(7), mb(p.PM).padStart(8), mb(p.WS).padStart(10), cpu.padStart(10), String(p.Id).padStart(7), String(si).padStart(3)].join(' ') + ' ' + (remote ? name.padEnd(nw) + ' ' + (p.PSComputerName || '') : name));
  }
  out.push('');
  return out.join('\n');
}

// Objet DateTime affiché seul : format long de la culture fr-FR (dddd d MMMM yyyy HH:mm:ss).
const FR_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fmtLongDate = d => `${FR_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${FR_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

function render(values) {
  const vals = (values || []).filter(v => v !== undefined && v !== null);
  if (!vals.length) return '';
  const out = [];
  let i = 0;
  while (i < vals.length) {
    const v = vals[i];
    if (isObj(v) && v.__fmt) { out.push(v.text); i++; continue; }
    if (v instanceof Date) { out.push(fmtLongDate(v)); i++; continue; }
    if (!isObj(v)) { out.push(Array.isArray(v) ? v.map(toStr).join('\n') : toStr(v)); i++; continue; }
    const fsT = t => t === 'FileInfo' || t === 'DirectoryInfo';
    let j = i;
    while (j < vals.length && isObj(vals[j]) && !vals[j].__fmt && (vals[j].__t === v.__t || (fsT(v.__t) && fsT(vals[j].__t))) &&
           (v.__t !== 'PSCustomObject' || Object.keys(vals[j]).join(',') === Object.keys(v).join(','))) j++;
    const grp = vals.slice(i, j);
    i = j;
    if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') {
      for (const h of grp) out.push(fmtTable(Object.keys(h).map(k => T('Row', { Name: k, Value: h[k] })), ['Name', 'Value'], [30, 0], true));
      continue;
    }
    if (fsT(v.__t)) { out.push(fmtDir(grp)); continue; }
    if (v.__t === 'Process') { out.push(fmtProcess(grp)); continue; }
    if (v.__t === 'X509Certificate2') {
      // Vue du fournisseur Cert: : un bloc par magasin, précédé de « PSParentPath: … »
      const EKU = { CodeSigning: 'Code Signing (1.3.6.1.5.5.7.3.3)', ServerAuthentication: 'Server Authentication (1.3.6.1.5.5.7.3.1)', ClientAuthentication: 'Client Authentication (1.3.6.1.5.5.7.3.2)' };
      for (let k = 0; k < grp.length;) {
        const parent = String(grp[k].PSPath || '').replace(/\\[^\\]*$/, '');
        let m = k;
        while (m < grp.length && String(grp[m].PSPath || '').replace(/\\[^\\]*$/, '') === parent) m++;
        const rows = grp.slice(k, m).map(c => T('Row', { Thumbprint: c.Thumbprint, Subject: c.Subject, EnhancedKeyUsageList: (c.EnhancedKeyUsageList || []).map(e => EKU[e] || e) }));
        out.push((parent ? `\n   PSParentPath: ${parent}\n` : '') + fmtTable(rows, VIEWS.X509Certificate2));
        k = m;
      }
      continue;
    }
    if (v.__t === 'EventLogRecord') {
      // Vue Get-WinEvent : un bloc par fournisseur, précédé de « ProviderName: … »
      for (let k = 0; k < grp.length;) {
        let m = k;
        while (m < grp.length && grp[m].ProviderName === grp[k].ProviderName) m++;
        out.push(`\n   ProviderName: ${grp[k].ProviderName}\n` + fmtTable(grp.slice(k, m), VIEWS.EventLogRecord));
        k = m;
      }
      continue;
    }
    if (LISTVIEW.has(v.__t)) { out.push(fmtList(grp, Object.keys(v).filter(k => k !== 'RunspaceId'))); continue; }
    if (v.__t === 'Signature') {
      // Vue Authenticode : un bloc par dossier, chemin réduit au nom du fichier
      for (let k = 0; k < grp.length;) {
        const dir = f => { const x = String(f.Path || ''); const i = Math.max(x.lastIndexOf('\\'), x.lastIndexOf('/')); return i > 0 ? x.slice(0, i) : ''; };
        let m = k;
        while (m < grp.length && dir(grp[m]) === dir(grp[k])) m++;
        const rows = grp.slice(k, m).map(g => T('Row', { SignerCertificate: g.SignerCertificate, Status: g.Status, StatusMessage: g.StatusMessage, Path: baseName(String(g.Path || '')) }));
        out.push((dir(grp[k]) ? `\n    Directory: ${dir(grp[k])}\n` : '') + fmtTable(rows, VIEWS.Signature));
        k = m;
      }
      continue;
    }
    if (ADLIST.has(v.__t)) {
      for (const o of grp) out.push(fmtList([o], Object.keys(o).sort((a, c) => a.toLowerCase().localeCompare(c.toLowerCase()))));
      continue;
    }
    let cols = VIEWS[v.__t] || Object.keys(v);
    // Résultat distant (Invoke-Command) : PowerShell ajoute la colonne PSComputerName à la vue
    if (VIEWS[v.__t] && v.PSComputerName && !cols.includes('PSComputerName')) cols = cols.concat('PSComputerName');
    if (!VIEWS[v.__t] && cols.length >= 5) out.push(fmtList(grp, cols));
    else out.push(fmtTable(grp, cols));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '\n').replace(/\n+$/, '');
}

// ===================================================================== constructeurs d'objets PowerShell du domaine Aurora
function mkServiceObj(s, compName) {
  const o = T('ServiceController', {
    Status: s.Status,
    Name: s.Name,
    DisplayName: s.DisplayName,
    StartType: s.StartType,
    ServiceName: s.Name,
    CanStop: s.Status === 'Running',
  });
  if (compName) o.PSComputerName = compName;
  return o;
}

function mkProcessObj(p, compName) {
  const o = T('Process', {
    Id: p.Id,
    ProcessName: p.ProcessName,
    Name: p.ProcessName,
    CPU: p.CPU,
    WS: p.WS,
    WorkingSet64: p.WS,
    PM: Math.round(p.WS * 1.15),
    Path: p.Path,
    StartTime: new Date(p.StartTime),
  });
  if (compName) o.PSComputerName = compName;
  return o;
}

function mkFileObj(node) {
  const name = baseName(node.path);
  const extIdx = name.lastIndexOf('.');
  if (node.t === 'd') {
    return T('DirectoryInfo', {
      Mode: 'd----',
      LastWriteTime: new Date(node.mtime),
      Length: null,
      Name: name,
      FullName: node.path,
      PSIsContainer: true,
    });
  }
  return T('FileInfo', {
    Mode: '-a---',
    LastWriteTime: new Date(node.mtime),
    Length: node.c ? node.c.length : (node.size || 0),
    Name: name,
    BaseName: extIdx > 0 ? name.slice(0, extIdx) : name,
    Extension: extIdx >= 0 ? name.slice(extIdx) : '',
    DirectoryName: PW.fs.parentPath(null, 'ADM-QL01', node.path) || '',
    FullName: node.path,
    PSIsContainer: false,
  });
}

function mkCertObj(c) {
  return T('X509Certificate2', {
    Thumbprint: c.thumbprint,
    Subject: c.subject,
    Issuer: c.issuer,
    NotBefore: new Date(c.notBefore),
    NotAfter: new Date(c.notAfter),
    HasPrivateKey: !!c.hasPrivateKey,
    EnhancedKeyUsageList: c.eku.slice(),
    PSPath: `Microsoft.PowerShell.Security\\Certificate::${c.store}\\${c.thumbprint}`,
  });
}

function mkAdUserObj(u, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const has = p => wantAll || want.has(p.toLowerCase());
  const o = T('ADUser', {
    DistinguishedName: u.dn,
    Enabled: u.enabled,
    GivenName: u.givenName,
    Name: u.name,
    ObjectClass: 'user',
    ObjectGUID: u.guid,
    SamAccountName: u.sam,
    SID: u.sid,
    Surname: u.surname,
    UserPrincipalName: u.upn,
  });
  if (has('Department')) o.Department = u.department || null;
  if (has('Title')) o.Title = u.title || null;
  if (has('DisplayName')) o.DisplayName = u.displayName || u.name;
  if (has('Mail') || has('EmailAddress')) { o.Mail = u.mail || null; o.EmailAddress = u.mail || null; }
  if (has('City')) o.City = u.city || null;
  if (has('Office') || has('PhysicalDeliveryOfficeName')) o.Office = u.office || null;
  if (has('Company')) o.Company = u.company || null;
  if (has('Manager')) o.Manager = u.manager || null;
  if (has('LockedOut')) o.LockedOut = !!u.lockedOut;
  if (has('LastLogonDate')) o.LastLogonDate = u.lastLogon ? new Date(u.lastLogon) : null;
  if (has('PasswordLastSet')) o.PasswordLastSet = u.pwdLastSet ? new Date(u.pwdLastSet) : null;
  if (has('PasswordNeverExpires')) o.PasswordNeverExpires = !!u.passwordNeverExpires;
  if (has('PasswordExpired')) o.PasswordExpired = !!u.passwordExpired;
  if (has('AccountExpirationDate')) o.AccountExpirationDate = u.accountExpirationDate ? new Date(u.accountExpirationDate) : null;
  if (has('Created') || has('whenCreated')) o.Created = new Date(u.created);
  if (has('Description')) o.Description = u.description || null;
  return o;
}

function mkAdGroupObj(g, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const o = T('ADGroup', {
    DistinguishedName: g.dn,
    GroupCategory: g.groupCategory,
    GroupScope: g.groupScope,
    Name: g.name,
    ObjectClass: 'group',
    ObjectGUID: g.guid,
    SamAccountName: g.sam,
    SID: g.sid,
  });
  if (wantAll || want.has('description')) o.Description = g.description;
  if (wantAll || want.has('members')) o.Members = g.members.slice();
  return o;
}

function mkAdComputerObj(c, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const o = T('ADComputer', {
    DistinguishedName: c.dn,
    DNSHostName: c.dnsHostName,
    Enabled: c.enabled,
    Name: c.name,
    ObjectClass: 'computer',
    ObjectGUID: c.guid,
    SamAccountName: c.sam,
    SID: c.sid,
  });
  if (wantAll || want.has('operatingsystem')) o.OperatingSystem = c.operatingSystem;
  if (wantAll || want.has('ipv4address')) o.IPv4Address = c.ipv4Address;
  if (wantAll || want.has('lastlogondate')) o.LastLogonDate = new Date(c.lastLogon);
  return o;
}

const MG_USER_DEF = ['Id', 'DisplayName', 'UserPrincipalName', 'Mail', 'GivenName', 'Surname', 'JobTitle', 'OfficeLocation'];
function mkMgUserObj(u, props) {
  const want = props ? props.map(p => p.toLowerCase()) : null;
  const full = {
    Id: u.id,
    DisplayName: u.displayName,
    UserPrincipalName: u.upn,
    Mail: u.mail || null,
    GivenName: u.givenName || null,
    Surname: u.surname || null,
    JobTitle: u.jobTitle || null,
    OfficeLocation: u.office || null,
    AccountEnabled: u.enabled,
    Department: u.department || null,
    City: u.city || null,
    Country: u.country || null,
    UsageLocation: u.usageLocation || null,
    UserType: u.userType || 'Member',
    MailNickname: u.mailNickname,
    OnPremisesSyncEnabled: u.onPremSync ? true : null,
    OnPremisesSamAccountName: u.onPremSam || null,
    OnPremisesDistinguishedName: u.onPremDn || null,
    CreatedDateTime: new Date(u.created),
    SignInActivity: T('MicrosoftGraphSignInActivity', {
      LastSignInDateTime: u.lastSignIn ? new Date(u.lastSignIn) : null,
    }),
    AssignedLicenses: (u.licenses || []).map(sku => T('MicrosoftGraphAssignedLicense', {
      SkuId: sku === 'SPE_E3' ? PW.SKU_E3 : sku === 'SPE_F1' ? PW.SKU_F3 : sku === 'AAD_PREMIUM' ? PW.SKU_P1 : sku,
      DisabledPlans: [],
    })),
  };
  const o = T('MicrosoftGraphUser', {});
  for (const k of Object.keys(full)) {
    const inc = want ? (want.includes(k.toLowerCase()) || k === 'Id') : MG_USER_DEF.includes(k);
    o[k] = inc ? full[k] : null;
  }
  return o;
}

function mkMgGroupObj(g) {
  return T('MicrosoftGraphGroup', {
    Id: g.id,
    DisplayName: g.displayName,
    Description: g.description || null,
    MailNickname: g.mailNickname,
    Mail: g.mail || null,
    MailEnabled: !!g.mailEnabled,
    SecurityEnabled: !!g.securityEnabled,
    GroupTypes: g.groupTypes.slice(),
    MembershipRule: g.membershipRule || null,
    MembershipRuleProcessingState: g.processingState || null,
  });
}

// ===================================================================== registre des cmdlets PowerShell 7
const C = {};
const HELP = {};
function def(name, help, fn) {
  C[name.toLowerCase()] = { name, help, f: fn };
  HELP[name.toLowerCase()] = help;
}

// Pré-charger la doc riche de PW.CMD_DOCS
const DOC_BY_NAME = {};
for (const d of PW.CMD_DOCS || []) DOC_BY_NAME[d.name.toLowerCase()] = d;

function shouldRun(S, b, sc, target, action) {
  const whatIf = !!(pget(b, 'WhatIf') || sc.get('whatifpreference'));
  if (whatIf) {
    S.sideOut.push(`What if: Performing the operation "${action}" on target "${target}".`);
    PW.ev(S.L, 'whatif', { cmd: action, target: String(target) });
    return false;
  }
  return true;
}

function handleCmdError(S, b, sc, err) {
  const ea = String(pget(b, 'ErrorAction', 'ea') || sc.get('erroractionpreference') || 'Continue').toLowerCase();
  const evName = pget(b, 'ErrorVariable', 'ev');
  if (evName) {
    const clean = String(evName).replace(/^\+/, '');
    const prev = String(evName).startsWith('+') ? (sc.get(clean) || []) : [];
    sc.set(clean, [].concat(prev, [makeErrorRecord(err)]));
  }
  if (ea === 'silentlycontinue' || ea === 'ignore') {
    if (ea !== 'ignore') S.errors.push(err);
    S.lastOk = false;
    return [];
  }
  if (ea === 'stop') throw err;
  // Continue : affiche l'erreur non-terminante dans sideErr et continue le pipeline !
  S.errors.push(err);
  S.sideErr.push(errText(err));
  S.lastOk = false;
  return [];
}

// ---------------- 1. Découverte & réflexion (Get-Help, Get-Command, Get-Member, Get-Module)
def('Get-Help', { syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full] [-Detailed]', d: 'Affiche l\'aide PowerShell 7 des cmdlets et fonctions disponibles.' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  PW.ev(S.L, 'help', { target: n || 'root' });
  if (!n) {
    return [fmtObj([
      '',
      'TOPIC',
      '    PowerShell 7.5 Help System — Aurora Infrastructure Lab',
      '',
      'SHORT DESCRIPTION',
      '    Explore cmdlets with Get-Command, inspect syntax with Get-Help <Cmdlet> -Examples,',
      '    and discover object properties/methods with <Command> | Get-Member.',
      '',
      'EXAMPLES',
      '    Get-Help Get-ADUser -Examples',
      '    Get-Help Invoke-Command -Full',
      '    Get-Command -Module ActiveDirectory',
      '    Get-Service | Get-Member',
      '',
    ].join('\n'))];
  }
  const key = ALIASES[n.toLowerCase()] || n.toLowerCase();
  const c = C[key];
  const fn = S.funcs[n.toLowerCase()];
  if (!c && !fn) throw new PSError(`Get-Help could not find ${n} in a help file in this session.`, { cmd: 'Get-Help' });
  if (fn) {
    const pNames = (fn.body.params || []).map(p => `[-${p.name}${p.type ? ' <' + p.type + '>' : ''}]`).join(' ');
    return [fmtObj(`\nNAME\n    ${fn.name}\n\nSYNTAX\n    ${fn.name} ${pNames}${fn.body.shouldProcess ? ' [-WhatIf] [-Confirm]' : ''}\n`)];
  }
  const doc = DOC_BY_NAME[key] || { name: c.name, mod: 'Microsoft.PowerShell.Core', syn: c.help.syn || c.name, desc: c.help.d || '', ex: c.help.ex || [] };
  const lines = [
    '',
    'NAME',
    '    ' + c.name,
    '',
    'MODULE',
    '    ' + (doc.mod || 'Microsoft.PowerShell.Core'),
    '',
    'SYNOPSIS',
    '    ' + (doc.desc || c.help.d || ''),
    '',
    'SYNTAX',
    '    ' + (doc.syn || c.help.syn || c.name),
    '',
  ];
  if ((doc.ex && doc.ex.length) && (pget(b, 'Examples') || pget(b, 'Full') || pget(b, 'Detailed') || true)) {
    lines.push('EXAMPLES');
    doc.ex.forEach((ex, i) => {
      lines.push(`    -------------------------- EXAMPLE ${i + 1} --------------------------`);
      lines.push(`    PS> ${ex}`, '');
    });
  }
  return [fmtObj(lines.join('\n'))];
});

const MODULES_CATALOG = {
  'Microsoft.PowerShell.Core': ['Get-Help', 'Get-Command', 'Get-Module', 'Import-Module', 'Where-Object', 'ForEach-Object', 'New-PSSession', 'Remove-PSSession', 'Get-PSSession', 'Enter-PSSession', 'Exit-PSSession', 'Invoke-Command', 'New-PSSessionConfigurationFile', 'New-PSRoleCapabilityFile', 'Test-PSSessionConfigurationFile', 'Register-PSSessionConfiguration', 'Get-PSSessionConfiguration', 'Unregister-PSSessionConfiguration', 'Get-History'],
  'Microsoft.PowerShell.Utility': ['Get-Member', 'Select-Object', 'Sort-Object', 'Group-Object', 'Measure-Object', 'Compare-Object', 'Tee-Object', 'Format-Table', 'Format-List', 'Out-Host', 'Out-File', 'Out-Null', 'Out-String', 'Export-Csv', 'Import-Csv', 'ConvertTo-Csv', 'ConvertFrom-Csv', 'ConvertTo-Json', 'ConvertFrom-Json', 'ConvertTo-Html', 'Write-Host', 'Write-Output', 'Write-Warning', 'Write-Verbose', 'Write-Error', 'Get-Date', 'New-TimeSpan', 'Get-Random', 'Start-Sleep', 'Read-Host'],
  'Microsoft.PowerShell.Management': ['Get-Service', 'Start-Service', 'Stop-Service', 'Restart-Service', 'Set-Service', 'Get-Process', 'Stop-Process', 'Get-ChildItem', 'Get-Item', 'Get-Content', 'Set-Content', 'Add-Content', 'New-Item', 'Remove-Item', 'Copy-Item', 'Move-Item', 'Test-Path', 'Set-Location', 'Get-Location', 'Clear-Host', 'Test-Connection'],
  'Microsoft.PowerShell.Diagnostics': ['Get-WinEvent'],
  'CimCmdlets': ['Get-CimInstance', 'New-CimSession'],
  'Microsoft.PowerShell.Security': ['Get-ExecutionPolicy', 'Set-ExecutionPolicy', 'Get-AuthenticodeSignature', 'Set-AuthenticodeSignature', 'ConvertTo-SecureString', 'New-Object', 'Get-Credential'],
  'Microsoft.PowerShell.SecretManagement': ['Register-SecretVault', 'Get-SecretVault', 'Unregister-SecretVault', 'Set-Secret', 'Get-Secret', 'Get-SecretInfo', 'Remove-Secret', 'Test-SecretVault'],
  'ActiveDirectory': ['Get-ADDomain', 'Get-ADUser', 'New-ADUser', 'Set-ADUser', 'Remove-ADUser', 'Enable-ADAccount', 'Disable-ADAccount', 'Unlock-ADAccount', 'Search-ADAccount', 'Move-ADObject', 'Get-ADGroup', 'New-ADGroup', 'Get-ADGroupMember', 'Add-ADGroupMember', 'Remove-ADGroupMember', 'Get-ADComputer', 'Get-ADOrganizationalUnit', 'New-ADOrganizationalUnit'],
  'Microsoft.Graph.Authentication': ['Connect-MgGraph', 'Disconnect-MgGraph', 'Get-MgContext'],
  'Microsoft.Graph.Users': ['Get-MgUser', 'New-MgUser', 'Update-MgUser', 'Remove-MgUser', 'Get-MgUserLicenseDetail', 'Get-MgUserMemberOf'],
  'Microsoft.Graph.Users.Actions': ['Set-MgUserLicense', 'Revoke-MgUserSignInSession'],
  'Microsoft.Graph.Groups': ['Get-MgGroup', 'New-MgGroup', 'Update-MgGroup', 'Remove-MgGroup', 'Get-MgGroupMember', 'New-MgGroupMember', 'Remove-MgGroupMemberDirectoryObjectByRef'],
  'Microsoft.Graph.Identity.DirectoryManagement': ['Get-MgOrganization', 'Get-MgSubscribedSku', 'Get-MgDevice'],
  'Microsoft.Graph.Applications': ['Get-MgApplication'],
  'Microsoft.Graph.Reports': ['Get-MgAuditLogSignIn'],
  'ScheduledTasks': ['New-ScheduledTaskAction', 'New-ScheduledTaskTrigger', 'New-ScheduledTaskPrincipal', 'New-ScheduledTaskSettingsSet', 'Register-ScheduledTask', 'Get-ScheduledTask', 'Start-ScheduledTask', 'Unregister-ScheduledTask'],
};

// Versions et types tels que Get-Module / Get-Command les affichent sous PowerShell 7.5.
const MOD_META = {
  'Microsoft.PowerShell.Core': ['Manifest', '7.5.4.0'],
  'Microsoft.PowerShell.SecretManagement': ['Binary', '1.1.2'],
  'ActiveDirectory': ['Manifest', '1.0.1.0'],
  'ScheduledTasks': ['Manifest', '1.0.0.0'],
  'CimCmdlets': ['Binary', '7.0.0.0'],
};
const modMeta = m => /^Microsoft\.Graph/.test(m) ? ['Manifest', '2.25.0'] : (MOD_META[m] || ['Manifest', '7.0.0.0']);

def('Get-Command', { syn: 'Get-Command [[-Name] <String>] [-Verb <String>] [-Noun <String>] [-Module <String>]', d: 'Liste les cmdlets, fonctions et alias.' }, (S, b) => {
  const mod = pget(b, 'Module'), name = pget(b, 'Name') ?? b.pos[0], verb = pget(b, 'Verb'), noun = pget(b, 'Noun');
  PW.ev(S.L, 'gcm', { name: name || '', mod: mod || '', verb: verb || '', noun: noun || '' });
  let list = [];
  for (const [m, cmds] of Object.entries(MODULES_CATALOG)) {
    for (const c of cmds) list.push({ type: /^Microsoft\.Graph|ScheduledTasks/.test(m) ? 'Function' : 'Cmdlet', name: c, ver: modMeta(m)[1], src: m });
  }
  for (const fn of Object.values(S.funcs)) {
    list.push({ type: 'Function', name: fn.name, ver: fn.modVer || '1.0.0', src: fn.modName || '' });
  }
  if (mod) {
    const re = new RegExp('^' + toStr(mod).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.src));
  }
  if (name) {
    const target = ALIASES[toStr(name).toLowerCase()] && !/\*/.test(toStr(name)) ? C[ALIASES[toStr(name).toLowerCase()]].name : toStr(name);
    const re = new RegExp('^' + target.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.name));
    if (!list.length && !/\*/.test(toStr(name))) {
      throw new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`, { cmd: 'Get-Command' });
    }
  }
  if (verb) {
    const re = new RegExp('^' + toStr(verb).replace(/\*/g, '.*') + '-', 'i');
    list = list.filter(x => re.test(x.name));
  }
  if (noun) {
    const re = new RegExp('-' + toStr(noun).replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.name));
  }
  return list.map(x => T('CommandInfo', { CommandType: x.type, Name: x.name, Version: x.ver, Source: x.src }));
});

def('Get-Member', { syn: 'Get-Member [[-Name] <String>] [-MemberType <String>]', d: 'Inspecte le TypeName, les propriétés et les méthodes des objets du pipeline.' }, (S, b, input) => {
  const sample = (input || []).find(x => x !== null && x !== undefined);
  if (sample === undefined) throw new PSError('You must specify an object for the Get-Member cmdlet.', { cmd: 'Get-Member' });
  const mt = toStr(pget(b, 'MemberType') || '').toLowerCase();
  const filterName = pget(b, 'Name') ?? b.pos[0];
  const nameRe = filterName ? new RegExp('^' + toStr(filterName).replace(/\*/g, '.*') + '$', 'i') : null;
  const tName = sample instanceof Date ? 'System.DateTime' : typeof sample === 'string' ? 'System.String' : typeof sample === 'number' ? 'System.Int32' : isObj(sample) ? typeFull(sample.__t) : 'System.Object';
  PW.ev(S.L, 'gm', { typeName: tName });
  const rows = [];
  if (!mt || /method|all/.test(mt)) {
    const methods = sample instanceof Date ? ['AddDays', 'AddHours', 'AddMinutes', 'ToString', 'GetType']
      : typeof sample === 'string' ? ['Contains', 'EndsWith', 'Replace', 'Split', 'StartsWith', 'Substring', 'ToLower', 'ToUpper', 'Trim', 'GetType']
      : ['Equals', 'GetHashCode', 'GetType', 'ToString'];
    const SIG = {
      Equals: 'bool Equals(System.Object obj)', GetHashCode: 'int GetHashCode()', GetType: 'type GetType()',
      ToString: typeof sample === 'string' ? 'string ToString(), string ToString(System.IFormatProvider provider)' : sample instanceof Date ? 'string ToString(), string ToString(string format), string ToString(System.IFormatProvider provider)…' : 'string ToString()',
      AddDays: 'datetime AddDays(double value)', AddHours: 'datetime AddHours(double value)', AddMinutes: 'datetime AddMinutes(double value)',
      Contains: 'bool Contains(string value), bool Contains(char value)…', EndsWith: 'bool EndsWith(string value), bool EndsWith(char value)…',
      Replace: 'string Replace(string oldValue, string newValue), string Replace(char oldChar, char newChar)…',
      Split: 'string[] Split(char separator, System.StringSplitOptions options), string[] Split(string separator)…',
      StartsWith: 'bool StartsWith(string value), bool StartsWith(char value)…', Substring: 'string Substring(int startIndex), string Substring(int startIndex, int length)',
      ToLower: 'string ToLower(), string ToLower(cultureinfo culture)', ToUpper: 'string ToUpper(), string ToUpper(cultureinfo culture)', Trim: 'string Trim(), string Trim(char trimChar)…',
    };
    for (const m of methods) rows.push(T('MemberRow', { Name: m, MemberType: 'Method', Definition: SIG[m] || `${m}()` }));
  }
  if (!mt || /property|noteproperty|all/.test(mt)) {
    if (isObj(sample)) {
      const mType = sample.__t === 'PSCustomObject' ? 'NoteProperty' : 'Property';
      for (const k of Object.keys(sample)) {
        const val = sample[k];
        const PT = { Status: 'System.ServiceProcess.ServiceControllerStatus', StartType: 'System.ServiceProcess.ServiceStartMode' };
        const vt = (sample.__t === 'ServiceController' && PT[k]) || (val instanceof Date ? 'datetime' : typeof val === 'boolean' ? 'bool' : typeof val === 'number' ? (Number.isInteger(val) ? (Math.abs(val) > 2147483647 ? 'long' : 'int') : 'double') : Array.isArray(val) ? 'System.Object[]' : isObj(val) ? typeFull(val.__t) : 'string');
        const def = mType === 'NoteProperty' ? `${vt} ${k}=${cell(val)}` : `${vt} ${k} {get;}`;
        rows.push(T('MemberRow', { Name: k, MemberType: mType, Definition: def }));
      }
    } else if (typeof sample === 'string') {
      rows.push(T('MemberRow', { Name: 'Length', MemberType: 'Property', Definition: 'int Length {get;}' }));
    } else if (sample instanceof Date) {
      for (const k of ['Date', 'Day', 'DayOfWeek', 'Hour', 'Minute', 'Month', 'Second', 'Year']) {
        rows.push(T('MemberRow', { Name: k, MemberType: 'Property', Definition: `int ${k} {get;}` }));
      }
    }
  }
  const filtered = nameRe ? rows.filter(r => nameRe.test(r.Name)) : rows;
  filtered.sort((a, c) => a.Name.localeCompare(c.Name));
  return [fmtObj(`\n   TypeName: ${tName}\n` + fmtTable(filtered, ['Name', 'MemberType', 'Definition']))];
});

def('Get-Module', { syn: 'Get-Module [[-Name] <String>] [-ListAvailable]', d: 'Liste les modules chargés ou disponibles.' }, (S, b) => {
  const filter = pget(b, 'Name') ?? b.pos[0];
  const re = filter ? new RegExp('^' + toStr(filter).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i') : null;
  let mods = Object.entries(MODULES_CATALOG).map(([name, cmds]) => ({
    type: modMeta(name)[0],
    ver: modMeta(name)[1],
    name,
    cmds,
  }));
  for (const um of Object.values(S.userModules || {})) {
    mods.push({ type: 'Script', ver: um.version || '1.0.0', name: um.name, cmds: um.exported });
  }
  if (!pget(b, 'ListAvailable') && !filter) {
    mods = mods.filter(m => !/^Microsoft\.Graph\./.test(m.name) || m.name === 'Microsoft.Graph.Authentication' || S.L.graph.connected);
  }
  if (re) mods = mods.filter(m => re.test(m.name));
  return mods.map(m => T('ModuleInfo', { ModuleType: m.type, Version: m.ver, Name: m.name, ExportedCommands: m.cmds }));
});

def('Import-Module', { syn: 'Import-Module [-Name] <String> [-Force]', d: 'Charge un module installé ou un fichier .psm1 / .psd1 local.' }, (S, b) => {
  const target = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  if (!target) throw new PSError('Cannot process command because of missing parameter: Name.', { cmd: 'Import-Module' });
  // Est-ce un module standard ?
  if (Object.keys(MODULES_CATALOG).some(m => m.toLowerCase() === target.toLowerCase() || (target.toLowerCase() === 'microsoft.graph' && m.startsWith('Microsoft.Graph')))) {
    PW.ev(S.L, 'import-module', { name: target });
    return [];
  }
  // Chercher dans le chemin donné ou dans C:\Scripts\Modules\<Name>
  const candidates = [
    target,
    target.endsWith('.psm1') || target.endsWith('.psd1') ? target : `${target}\\${baseName(target)}.psd1`,
    `${target}\\${baseName(target)}.psm1`,
    `C:\\Scripts\\Modules\\${target}\\${target}.psd1`,
    `C:\\Scripts\\Modules\\${target}\\${target}.psm1`,
    `C:\\Scripts\\Modules\\${target}.psm1`,
  ];
  let foundNode = null;
  for (const c of candidates) {
    const n = fsNode(S.L, S.host, c, S.cwd);
    if (n && n.t === 'f') { foundNode = n; break; }
  }
  if (!foundNode) throw new PSError(`The specified module '${target}' was not loaded because no valid module file was found in any module directory.`, { cmd: 'Import-Module' });

  let psmPath = foundNode.path;
  let modVersion = '1.0.0';
  let exportFilter = null;
  if (/\.psd1$/i.test(foundNode.path)) {
    const manifest = PW.parsePsDataText(foundNode.c);
    modVersion = manifest.ModuleVersion || '1.0.0';
    if (manifest.FunctionsToExport && manifest.FunctionsToExport.length && !manifest.FunctionsToExport.includes('*')) {
      exportFilter = manifest.FunctionsToExport.map(x => x.toLowerCase());
    }
    const dir = PW.fs.parentPath(S.L, S.host, foundNode.path);
    const rootMod = manifest.RootModule || baseName(foundNode.path).replace(/\.psd1$/i, '.psm1');
    psmPath = normPath(S.L, S.host, rootMod, dir);
  }
  const psmText = fsRead(S.L, S.host, psmPath, S.cwd);
  if (psmText == null) throw new PSError(`RootModule '${psmPath}' referenced by manifest was not found.`, { cmd: 'Import-Module' });
  checkPolicyForFile(S, psmPath, psmText, 'Import-Module');

  const modName = baseName(psmPath).replace(/\.(psm1|psd1)$/i, '');
  const modScope = new Scope(S, S.rootScope, {});
  const body = parseScript(psmText);
  const beforeFns = new Set(Object.keys(S.funcs));
  execScriptBody(modScope, body, { named: {}, pos: [] }, null, modName);
  const exported = [];
  for (const k of Object.keys(S.funcs)) {
    if (!beforeFns.has(k) || S.funcs[k].modName === modName) {
      if (exportFilter && !exportFilter.includes(k)) {
        delete S.funcs[k];
      } else {
        S.funcs[k].modName = modName;
        S.funcs[k].modVer = modVersion;
        exported.push(S.funcs[k].name);
      }
    }
  }
  S.userModules = S.userModules || {};
  S.userModules[modName.toLowerCase()] = { name: modName, version: modVersion, path: foundNode.path, exported };
  PW.ev(S.L, 'import-module', { name: modName, path: foundNode.path, exported });
  return pget(b, 'PassThru') ? [T('ModuleInfo', { ModuleType: 'Script', Version: modVersion, Name: modName, ExportedCommands: exported })] : [];
});

def('Test-ModuleManifest', { syn: 'Test-ModuleManifest [-Path] <String>', d: 'Valide un fichier manifeste de module .psd1.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${p}' because it does not exist.`, { cmd: 'Test-ModuleManifest' });
  const m = PW.parsePsDataText(txt);
  if (!m.ModuleVersion) throw new PSError(`The module manifest '${p}' is missing required key 'ModuleVersion'.`, { cmd: 'Test-ModuleManifest' });
  const modName = baseName(p).replace(/\.psd1$/i, '');
  return [T('ModuleInfo', { ModuleType: 'Manifest', Version: m.ModuleVersion, Name: modName, ExportedCommands: m.FunctionsToExport || [] })];
});

def('New-ModuleManifest', { syn: 'New-ModuleManifest [-Path] <String> [-RootModule <String>] [-ModuleVersion <String>] [-Author <String>] [-FunctionsToExport <String[]>]', d: 'Crée un fichier manifeste .psd1.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'New-ModuleManifest' });
  const root = toStr(pget(b, 'RootModule') || baseName(p).replace(/\.psd1$/i, '.psm1'));
  const ver = toStr(pget(b, 'ModuleVersion') || '1.0.0');
  const auth = toStr(pget(b, 'Author') || 'Quentin Lemaire (Aurora IT)');
  const fns = pget(b, 'FunctionsToExport');
  const fnArr = fns ? (Array.isArray(fns) ? fns : String(fns).split(',')).map(x => `'${String(x).trim()}'`).join(', ') : "'*'";
  const content = `@{\n    RootModule = '${root}'\n    ModuleVersion = '${ver}'\n    GUID = '${gid('manifest:' + p)}'\n    Author = '${auth}'\n    CompanyName = 'Aurora Sport'\n    PowerShellVersion = '7.4'\n    FunctionsToExport = @(${fnArr})\n}\n`;
  fsWrite(S.L, S.host, p, content, S.cwd);
  return [];
});

// ---------------- 2. Pipeline d'objets (Select, Where, ForEach, Sort, Group, Measure, Tee, Compare, Format)
const propList = v => v == null ? null : (Array.isArray(v) ? v : [v]).flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : [x]);

function evalCalculatedProp(S, sc, o, p) {
  if (isObj(p) && (p.__t === 'Hashtable' || p.__t === 'OrderedDictionary')) {
    const keys = Object.keys(p);
    const nk = keys.find(k => /^(name|n|label|l)$/i.test(k));
    const ek = keys.find(k => /^(expression|e)$/i.test(k));
    const label = nk ? toStr(p[nk]) : 'Expression';
    const expr = ek ? p[ek] : null;
    const val = expr && expr.__sb ? runSB(sc, expr, o) : getProp(o, toStr(expr));
    return [label, val];
  }
  const ps = toStr(p);
  return [ps, getProp(o, ps)];
}

def('Select-Object', { syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Skip <Int32>] [-Unique]', d: 'Sélectionne ou calcule des propriétés sur les objets du pipeline.' }, (S, b, input, sc) => {
  let arr = (input || []).filter(x => x != null);
  const ex = pget(b, 'ExpandProperty');
  const excl = propList(pget(b, 'ExcludeProperty')) || [];
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (pget(b, 'Unique')) {
    const seen = new Set();
    arr = arr.filter(x => {
      const k = isObj(x) ? JSON.stringify(x) : toStr(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const skip = pget(b, 'Skip'), first = pget(b, 'First'), last = pget(b, 'Last');
  if (skip != null) arr = arr.slice(Number(skip));
  if (first != null) arr = arr.slice(0, Number(first));
  if (last != null) arr = arr.slice(-Number(last));
  if (ex) {
    const out = [];
    for (const o of arr) {
      const v = getProp(o, toStr(ex));
      if (v == null) continue;
      if (Array.isArray(v)) out.push(...v);
      else out.push(v);
    }
    return out;
  }
  if (!props) return arr;
  return arr.map(o => {
    const r = T('PSCustomObject', {});
    for (const p of props) {
      if (p === '*') {
        if (isObj(o)) {
          for (const k of Object.keys(o)) {
            if (!excl.some(x => x.toLowerCase() === k.toLowerCase())) r[k] = o[k];
          }
        }
        continue;
      }
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      if (excl.some(x => x.toLowerCase() === n.toLowerCase())) continue;
      const real = isObj(o) && Object.keys(o).find(k => k.toLowerCase() === n.toLowerCase());
      r[real || n] = v;
    }
    return r;
  });
});

def('Where-Object', { syn: 'Where-Object { <FilterScript> }  |  Where-Object <Property> -eq <Value>', d: 'Filtre les objets du pipeline.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  const sb = pget(b, 'FilterScript') || b.pos.find(x => x && x.__sb);
  if (sb) return arr.filter(o => truthy(runSB(sc, sb, o)));
  const prop = pget(b, 'Property') ?? b.pos[0];
  if (prop == null) throw new PSError('Cannot process command because of missing parameter: FilterScript or Property.', { cmd: 'Where-Object' });
  const OPN = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin'];
  const op = OPN.find(o => o in b.named || ('c' + o) in b.named);
  if (!op) return arr.filter(o => truthy(getProp(o, toStr(prop))));
  let val = b.named[op] ?? b.named['c' + op];
  if (val === true && (b.named['__sw_' + op] || b.named['__sw_c' + op])) val = pget(b, 'Value') ?? b.pos[1];
  return arr.filter(o => truthy(compare(op, getProp(o, toStr(prop)), val, false)));
});

def('ForEach-Object', { syn: 'ForEach-Object [-Process] <ScriptBlock> [-Begin <ScriptBlock>] [-End <ScriptBlock>]', d: 'Exécute un bloc de script pour chaque objet du pipeline.' }, (S, b, input, sc) => {
  const arr = input || [];
  const sb = pget(b, 'Process') || b.pos.find(x => x && x.__sb);
  if (!sb) {
    const p = pget(b, 'MemberName') ?? b.pos[0];
    if (p == null) throw new PSError('Cannot process command because of missing parameter: Process.', { cmd: 'ForEach-Object' });
    return arr.map(o => getProp(o, toStr(p))).flat().filter(x => x !== null && x !== undefined);
  }
  const beg = pget(b, 'Begin'), end = pget(b, 'End');
  const out = [];
  if (beg && beg.__sb) out.push(...flat1(runSB(sc, beg, null)));
  for (const o of arr) {
    if (o === null && arr.length === 1) continue;
    const r = runSB(sc, sb, o);
    if (r !== null && r !== undefined) out.push(...flat1(r));
  }
  if (end && end.__sb) out.push(...flat1(runSB(sc, end, null)));
  return out.filter(x => x !== null && x !== undefined);
});

def('Sort-Object', { syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', d: 'Trie les objets selon leurs propriétés typées.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]);
  const desc = !!pget(b, 'Descending');
  const key = o => props ? props.map(p => evalCalculatedProp(S, sc, o, p)[1]) : [o];
  const cmpv = (x, y) => {
    if (x == null && y == null) return 0;
    if (x == null) return -1;
    if (y == null) return 1;
    if (x instanceof Date && y instanceof Date) return x.getTime() - y.getTime();
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    if (typeof x === 'boolean' && typeof y === 'boolean') return (x ? 1 : 0) - (y ? 1 : 0);
    return toStr(x).localeCompare(toStr(y), 'fr', { sensitivity: 'base' });
  };
  let arr = (input || []).slice().sort((a, b2) => {
    const ka = key(a), kb = key(b2);
    for (let i = 0; i < ka.length; i++) {
      const c = cmpv(ka[i], kb[i]);
      if (c) return desc ? -c : c;
    }
    return 0;
  });
  if (pget(b, 'Unique')) {
    const seen = new Set();
    arr = arr.filter(x => {
      const k = key(x).map(toStr).join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  return arr;
});

def('Group-Object', { syn: 'Group-Object [[-Property] <Object[]>] [-NoElement]', d: 'Regroupe les objets par propriété.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]) || ['ToString'];
  const noEl = !!pget(b, 'NoElement');
  const m = new Map();
  for (const o of (input || []).filter(x => x != null)) {
    const k = props[0] === 'ToString' && !isObj(o) ? toStr(o) : props.map(p => toStr(evalCalculatedProp(S, sc, o, p)[1])).join(', ');
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(o);
  }
  return [...m.entries()].sort((a, c) => c[1].length - a[1].length).map(([k, v]) => {
    const row = { Count: v.length, Name: k };
    if (!noEl) row.Group = v;
    return T('GroupInfo', row);
  });
});

def('Measure-Object', { syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]', d: 'Compte et calcule Somme, Moyenne, Min et Max.' }, (S, b, input) => {
  const arr = (input || []).filter(x => x != null);
  const p = pget(b, 'Property') ?? b.pos[0];
  const vals = p ? arr.map(o => Number(getProp(o, toStr(p)))).filter(v => !isNaN(v)) : arr.filter(x => typeof x === 'number');
  return [T('MeasureInfo', {
    Count: arr.length,
    Average: pget(b, 'Average') ? (vals.length ? vals.reduce((a, c) => a + c, 0) / vals.length : 0) : null,
    Sum: pget(b, 'Sum') ? vals.reduce((a, c) => a + c, 0) : null,
    Maximum: pget(b, 'Maximum') ? (vals.length ? Math.max(...vals) : null) : null,
    Minimum: pget(b, 'Minimum') ? (vals.length ? Math.min(...vals) : null) : null,
    Property: p ? toStr(p) : null,
  })];
});

def('Compare-Object', { syn: 'Compare-Object [-ReferenceObject] <PSObject[]> [-DifferenceObject] <PSObject[]> [-Property <Object[]>]', d: 'Compare deux ensembles d\'objets (<= référence, => différence).' }, (S, b) => {
  const ref = flat1(pget(b, 'ReferenceObject') ?? b.pos[0] ?? []).filter(x => x != null);
  const dif = flat1(pget(b, 'DifferenceObject') ?? b.pos[1] ?? []).filter(x => x != null);
  const prop = pget(b, 'Property');
  const keyOf = x => prop ? toStr(getProp(x, toStr(prop))).toLowerCase() : toStr(x).toLowerCase();
  const refKeys = new Set(ref.map(keyOf));
  const difKeys = new Set(dif.map(keyOf));
  const out = [];
  for (const x of dif) if (!refKeys.has(keyOf(x))) out.push(T('PSCustomObject', prop ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '=>' } : { InputObject: x, SideIndicator: '=>' }));
  for (const x of ref) if (!difKeys.has(keyOf(x))) out.push(T('PSCustomObject', prop ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '<=' } : { InputObject: x, SideIndicator: '<=' }));
  return out;
});

def('Tee-Object', { syn: 'Tee-Object [-FilePath <String>] [-Variable <String>]', d: 'Bifurque le flux vers un fichier ou une variable tout en le laissant continuer dans le pipeline.' }, (S, b, input, sc) => {
  const arr = input || [];
  const vn = pget(b, 'Variable');
  const fp = pget(b, 'FilePath') ?? b.pos[0];
  if (vn) sc.set(toStr(vn), arr.length === 1 ? arr[0] : arr);
  if (fp) fsWrite(S.L, S.host, toStr(fp), render(arr) + '\n', S.cwd);
  return arr;
});

def('Format-Table', { syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', d: 'Formate les objets en tableau texte (fin de pipeline uniquement).' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  if (!arr.length) return [];
  let props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (!props) {
    const v = arr[0];
    if (!isObj(v)) return [fmtObj(arr.map(toStr).join('\n'))];
    props = VIEWS[v.__t] || Object.keys(v);
  }
  const rows = arr.map(o => {
    const r = T('Row', {});
    for (const p of props) {
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      r[n] = v;
    }
    return r;
  });
  return [fmtObj(fmtTable(rows, Object.keys(rows[0])))];
});

def('Format-List', { syn: 'Format-List [[-Property] <Object[]>]', d: 'Formate chaque propriété sur une ligne dédiée.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  if (!arr.length) return [];
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  const rows = arr.map(o => {
    if (!isObj(o)) return T('Row', { Value: o });
    if (!props || props.includes('*')) {
      const c = T('Row', {});
      for (const k of Object.keys(o)) c[k] = o[k];
      return c;
    }
    const r = T('Row', {});
    for (const p of props) {
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      r[n] = v;
    }
    return r;
  });
  return [fmtObj(fmtList(rows))];
});

def('Out-Null', { syn: 'Out-Null', d: 'Supprime toute sortie du pipeline.' }, () => []);
def('Out-Host', { syn: 'Out-Host', d: 'Envoie la sortie à la console.' }, (S, b, input) => input || []);
def('Out-String', { syn: 'Out-String', d: 'Convertit les objets en chaîne unique.' }, (S, b, input) => [render(input || [])]);
def('Out-File', { syn: 'Out-File [-FilePath] <String> [-Append] [-Encoding utf8]', d: 'Écrit le rendu texte dans un fichier.' }, (S, b, input) => {
  const p = toStr(pget(b, 'FilePath', 'Path') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: FilePath.', { cmd: 'Out-File' });
  const txt = render(input || []);
  const prev = pget(b, 'Append') ? (fsRead(S.L, S.host, p, S.cwd) || '') : '';
  fsWrite(S.L, S.host, p, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + txt + '\n', S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: normPath(S.L, S.host, p, S.cwd) });
  return [];
});

// ---------------- 3. Fichiers, CSV, JSON, HTML & Utilitaires
def('Get-Location', { syn: 'Get-Location', d: 'Affiche le répertoire courant.' }, (S) => [fmtObj(`\nPath\n----\n${S.cwd}\n`)]);

def('Set-Location', { syn: 'Set-Location [[-Path] <String>]', d: 'Change le répertoire courant (alias : cd, sl).' }, (S, b) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '~');
  const np = normPath(S.L, S.host, raw, S.cwd);
  const n = fsNode(S.L, S.host, np, S.cwd);
  if (!n || n.t !== 'd') throw new PSError(`Cannot find path '${np}' because it does not exist.`, { cmd: 'Set-Location' });
  S.cwd = n.path;
  return [];
});

def('Test-Path', { syn: 'Test-Path [-Path] <String> [-PathType <Leaf|Container>]', d: 'Retourne $true si le fichier ou dossier existe.' }, (S, b) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (/^cert:/i.test(p)) return [true];
  const n = fsNode(S.L, S.host, p, S.cwd);
  if (!n) return [false];
  const pt = toStr(pget(b, 'PathType') || '').toLowerCase();
  if (pt === 'leaf') return [n.t === 'f'];
  if (pt === 'container') return [n.t === 'd'];
  return [true];
});

def('Get-ChildItem', { syn: 'Get-ChildItem [[-Path] <String>] [-Filter <String>] [-Recurse] [-File] [-Directory] [-CodeSigningCert]', d: 'Liste le contenu d\'un dossier ou du lecteur Cert:\\.' }, (S, b, input, sc) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
  // Fournisseur Cert:\CurrentUser\My ou Cert:\LocalMachine\My
  if (/^cert:/i.test(raw)) {
    let certs = S.L.certs.slice();
    if (/localmachine/i.test(raw)) certs = certs.filter(c => /LocalMachine/i.test(c.store));
    else if (/currentuser/i.test(raw)) certs = certs.filter(c => /CurrentUser/i.test(c.store));
    if (pget(b, 'CodeSigningCert')) certs = certs.filter(c => c.eku && c.eku.includes('CodeSigning'));
    return certs.map(mkCertObj);
  }
  // Wildcard dans le chemin : C:\Scripts\*.ps1
  let targetPath = raw;
  let filterPat = pget(b, 'Filter') ? toStr(pget(b, 'Filter')) : null;
  if (/[*?]/.test(baseName(raw))) {
    filterPat = baseName(raw);
    targetPath = PW.fs.parentPath(S.L, S.host, normPath(S.L, S.host, raw, S.cwd)) || '.';
  }
  if (!fsNode(S.L, S.host, targetPath, S.cwd)) {
    return handleCmdError(S, b, sc, new PSError(`Cannot find path '${normPath(S.L, S.host, targetPath, S.cwd)}' because it does not exist.`, { cmd: 'Get-ChildItem', id: 'PathNotFound' }));
  }
  const list = fsList(S.L, S.host, targetPath, S.cwd, !!pget(b, 'Recurse'));
  let items = list;
  if (pget(b, 'File')) items = items.filter(n => n.t === 'f');
  if (pget(b, 'Directory')) items = items.filter(n => n.t === 'd');
  if (filterPat) {
    const re = new RegExp('^' + filterPat.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
    items = items.filter(n => re.test(baseName(n.path)));
  }
  return items.map(mkFileObj);
});

def('Get-Item', { syn: 'Get-Item [-Path] <String>', d: 'Récupère un fichier, dossier ou certificat précis.' }, (S, b) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
  if (/^cert:/i.test(raw)) {
    const th = baseName(raw);
    const c = S.L.certs.find(x => x.thumbprint.toLowerCase() === th.toLowerCase());
    if (!c) throw new PSError(`Cannot find certificate '${raw}'.`, { cmd: 'Get-Item' });
    return [mkCertObj(c)];
  }
  const n = fsNode(S.L, S.host, raw, S.cwd);
  if (!n) throw new PSError(`Cannot find path '${raw}' because it does not exist.`, { cmd: 'Get-Item' });
  return [mkFileObj(n)];
});

def('Get-Content', { syn: 'Get-Content [-Path] <String> [-Raw] [-Tail <Int32>] [-TotalCount <Int32>]', d: 'Lit le contenu d\'un fichier.' }, (S, b) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`, { cmd: 'Get-Content', id: 'PathNotFound' });
  if (pget(b, 'Raw')) return [txt];
  let lines = txt.replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const tc = pget(b, 'TotalCount', 'First', 'Head'), tail = pget(b, 'Tail', 'Last');
  if (tc != null) lines = lines.slice(0, Number(tc));
  if (tail != null) lines = lines.slice(-Number(tail));
  return lines;
});

def('Set-Content', { syn: 'Set-Content [-Path] <String> [-Value] <Object[]> [-Encoding utf8] [-WhatIf]', d: 'Écrit ou remplace le contenu d\'un fichier.' }, (S, b, input, sc) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Set-Content' });
  const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
  const rawVals = valArg !== undefined ? flat1(valArg) : (input || []);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'Set Content')) return [];
  const text = rawVals.map(toStr).join('\n');
  fsWrite(S.L, S.host, fp, text, S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [];
});

def('Add-Content', { syn: 'Add-Content [-Path] <String> [-Value] <Object[]>', d: 'Ajoute des lignes à la fin d\'un fichier.' }, (S, b, input, sc) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
  const rawVals = valArg !== undefined ? flat1(valArg) : (input || []);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'Add Content')) return [];
  const prev = fsRead(S.L, S.host, fp, S.cwd) || '';
  const sep = prev && !prev.endsWith('\n') ? '\n' : '';
  fsWrite(S.L, S.host, fp, prev + sep + rawVals.map(toStr).join('\n') + '\n', S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [];
});

def('New-Item', { syn: 'New-Item [-Path] <String> [-ItemType <File|Directory>] [-Value <String>] [-Force]', d: 'Crée un fichier ou un dossier.' }, (S, b, input, sc) => {
  let p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const nm = pget(b, 'Name');
  if (nm) p = p ? `${p.replace(/[\\/]+$/, '')}\\${nm}` : toStr(nm);
  const it = toStr(pget(b, 'ItemType', 'Type') || 'File').toLowerCase();
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'New Item')) return [];
  if (/dir|container|folder/.test(it)) {
    const d = fsMkdir(S.L, S.host, fp, S.cwd);
    return [mkFileObj(d)];
  }
  const val = toStr(pget(b, 'Value') ?? (input && input.length ? input.map(toStr).join('\n') : ''));
  const f = fsWrite(S.L, S.host, fp, val, S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [mkFileObj(f)];
});

def('Remove-Item', { syn: 'Remove-Item [-Path] <String> [-Recurse] [-Force] [-WhatIf]', d: 'Supprime un fichier ou un dossier.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Path', 'LiteralPath') ?? (b.pos.length ? b.pos[0] : (input || []).map(x => isObj(x) ? x.FullName : x)));
  for (const t of targets) {
    const fp = normPath(S.L, S.host, toStr(t), S.cwd);
    if (!fsNode(S.L, S.host, fp, S.cwd)) {
      if (!pget(b, 'Force')) handleCmdError(S, b, sc, new PSError(`Cannot find path '${fp}' because it does not exist.`, { cmd: 'Remove-Item' }));
      continue;
    }
    if (!shouldRun(S, b, sc, fp, 'Remove File')) continue;
    fsDelete(S.L, S.host, fp, S.cwd, !!pget(b, 'Recurse'));
  }
  return [];
});

def('Copy-Item', { syn: 'Copy-Item [-Path] <String> [-Destination] <String> [-Force]', d: 'Copie un fichier.' }, (S, b) => {
  const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
  const txt = fsRead(S.L, S.host, src, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${src}' because it does not exist.`, { cmd: 'Copy-Item' });
  const dstNode = fsNode(S.L, S.host, dst, S.cwd);
  const finalDst = dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
  fsWrite(S.L, S.host, finalDst, txt, S.cwd);
  return [];
});

def('Move-Item', { syn: 'Move-Item [-Path] <String> [-Destination] <String> [-Force]', d: 'Déplace ou renomme un fichier.' }, (S, b) => {
  const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
  const txt = fsRead(S.L, S.host, src, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${src}' because it does not exist.`, { cmd: 'Move-Item' });
  const dstNode = fsNode(S.L, S.host, dst, S.cwd);
  const finalDst = dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
  fsWrite(S.L, S.host, finalDst, txt, S.cwd);
  fsDelete(S.L, S.host, src, S.cwd, false);
  return [];
});

// CSV
function parseCsvText(txt, delim = ',') {
  const lines = String(txt || '').replace(/\r\n/g, '\n').split('\n').filter(l => l.trim() && !l.startsWith('#TYPE'));
  if (!lines.length) return [];
  const splitRow = line => {
    const res = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; continue; }
        inQ = !inQ;
        continue;
      }
      if (ch === delim && !inQ) { res.push(cur); cur = ''; continue; }
      cur += ch;
    }
    res.push(cur);
    return res.map(x => x.trim());
  };
  const headers = splitRow(lines[0]);
  return lines.slice(1).map(l => {
    const vals = splitRow(l);
    const o = T('PSCustomObject', {});
    headers.forEach((h, idx) => { o[h] = vals[idx] ?? ''; });
    return o;
  });
}

function toCsvLines(objs, delim = ',') {
  const arr = (objs || []).filter(isObj);
  if (!arr.length) return [];
  const cols = Object.keys(arr[0]);
  const q = v => '"' + cell(v).replace(/"/g, '""') + '"';
  return [cols.map(q).join(delim)].concat(arr.map(o => cols.map(c => q(getProp(o, c))).join(delim)));
}

def('Import-Csv', { syn: 'Import-Csv [-Path] <String> [-Delimiter <Char>]', d: 'Importe un fichier CSV en collection de PSCustomObject.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`, { cmd: 'Import-Csv' });
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  return parseCsvText(txt, delim);
});

def('Export-Csv', { syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Append]', d: 'Exporte les objets du pipeline vers un fichier CSV.' }, (S, b, input) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Export-Csv' });
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  const lines = toCsvLines(input || [], delim);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (pget(b, 'Append') && fsRead(S.L, S.host, fp, S.cwd)) {
    const prev = fsRead(S.L, S.host, fp, S.cwd).replace(/\s+$/, '');
    fsWrite(S.L, S.host, fp, prev + '\n' + lines.slice(1).join('\n') + '\n', S.cwd);
  } else {
    fsWrite(S.L, S.host, fp, lines.join('\n') + (lines.length ? '\n' : ''), S.cwd);
  }
  PW.ev(S.L, 'export-csv', { host: S.host, path: fp, rows: Math.max(0, lines.length - 1) });
  return [];
});

def('ConvertTo-Csv', { syn: 'ConvertTo-Csv [-Delimiter <Char>] [-NoTypeInformation]', d: 'Convertit des objets en lignes CSV.' }, (S, b, input) => {
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  return toCsvLines(input || [], delim);
});

def('ConvertFrom-Csv', { syn: 'ConvertFrom-Csv [-InputObject <String[]>] [-Delimiter <Char>]', d: 'Convertit des lignes CSV en PSCustomObject.' }, (S, b, input) => {
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  const src = pget(b, 'InputObject') ?? (b.pos.length ? b.pos[0] : (input || []));
  const txt = Array.isArray(src) ? src.join('\n') : toStr(src);
  return parseCsvText(txt, delim);
});

// JSON & HTML
def('ConvertTo-Json', { syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]', d: 'Sérialise les objets en JSON.' }, (S, b, input) => {
  const depth = Number(pget(b, 'Depth') ?? 2);
  const conv = (v, d) => {
    if (v instanceof Date) return isoDate(v);
    if (Array.isArray(v)) return d > depth ? toStr(v) : v.map(x => conv(x, d + 1));
    if (isObj(v)) {
      if (d > depth) return typeFull(v.__t);
      const o = {};
      for (const k of Object.keys(v)) o[k] = conv(v[k], d + 1);
      return o;
    }
    return v;
  };
  const src = pget(b, 'InputObject') !== undefined ? flat1(pget(b, 'InputObject')) : (input || []);
  const arr = src.map(x => conv(x, 0));
  return [JSON.stringify(arr.length === 1 ? arr[0] : arr, null, pget(b, 'Compress') ? 0 : 2)];
});

def('ConvertFrom-Json', { syn: 'ConvertFrom-Json [-InputObject] <String>', d: 'Désérialise une chaîne JSON en PSCustomObject.' }, (S, b, input) => {
  const raw = pget(b, 'InputObject') ?? b.pos[0] ?? (input || []).join('\n');
  let parsed;
  try { parsed = JSON.parse(toStr(raw)); }
  catch (e) { throw new PSError(`Conversion from JSON failed with error: ${e.message}`, { cmd: 'ConvertFrom-Json' }); }
  const wrap = v => {
    if (Array.isArray(v)) return v.map(wrap);
    if (v && typeof v === 'object') {
      const o = T('PSCustomObject', {});
      for (const [k, val] of Object.entries(v)) o[k] = wrap(val);
      return o;
    }
    return v;
  };
  return flat1(wrap(parsed));
});

def('ConvertTo-Html', { syn: 'ConvertTo-Html [[-Property] <Object[]>] [-Title <String>] [-Head <String>] [-PreContent <String>] [-PostContent <String>] [-Fragment]', d: 'Génère un tableau ou rapport HTML complet à partir des objets du pipeline.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(isObj);
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  const cols = props || (arr.length ? (VIEWS[arr[0].__t] || Object.keys(arr[0])) : []);
  const escH = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let tbl = '<table>\n<thead><tr>' + cols.map(c => `<th>${escH(isObj(c) ? (c.Name || c.n || c.Label || 'Col') : c)}</th>`).join('') + '</tr></thead>\n<tbody>\n';
  for (const o of arr) {
    tbl += '<tr>' + cols.map(c => `<td>${escH(cell(evalCalculatedProp(S, sc, o, c)[1]))}</td>`).join('') + '</tr>\n';
  }
  tbl += '</tbody></table>';
  const pre = pget(b, 'PreContent') ? [].concat(pget(b, 'PreContent')).join('\n') + '\n' : '';
  const post = pget(b, 'PostContent') ? '\n' + [].concat(pget(b, 'PostContent')).join('\n') : '';
  if (pget(b, 'Fragment')) return [pre + tbl + post];
  const title = escH(toStr(pget(b, 'Title') || 'Rapport PowerShell Aurora'));
  const head = pget(b, 'Head') ? [].concat(pget(b, 'Head')).join('\n') : '<style>body{font-family:Segoe UI,sans-serif;margin:20px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style>';
  const html = `<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n${head}\n</head>\n<body>\n${pre}${tbl}${post}\n</body>\n</html>`;
  PW.ev(S.L, 'convert-html', { rows: arr.length, title });
  return [html];
});

// Écriture flux & dates
def('Write-Output', { syn: 'Write-Output [-InputObject] <PSObject[]>', d: 'Émet des objets dans le flux de sortie standard (Success stream #1).' }, (S, b, input) => {
  const objs = pget(b, 'InputObject') !== undefined ? flat1(pget(b, 'InputObject')) : (b.pos.length ? b.pos.flatMap(x => Array.isArray(x) ? x : [x]) : (input || []));
  return objs;
});

def('Write-Host', { syn: 'Write-Host [[-Object] <Object>] [-ForegroundColor <Color>]', d: 'Écrit directement sur l\'écran hôte (Information stream #6, ne traverse pas le pipeline).' }, (S, b) => {
  const txt = (b.pos.length ? b.pos : [pget(b, 'Object') ?? '']).map(toStr).join(' ');
  S.sideOut.push(txt);
  return [];
});

def('Write-Warning', { syn: 'Write-Warning [-Message] <String>', d: 'Écrit un avertissement dans le flux Warning (#3).' }, (S, b) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
  S.sideOut.push('WARNING: ' + msg);
  return [];
});

def('Write-Verbose', { syn: 'Write-Verbose [-Message] <String>', d: 'Écrit une trace détaillée dans le flux Verbose (#4).' }, (S, b, input, sc) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
  if (pget(b, 'Verbose') || String(sc.get('verbosepreference') || '').toLowerCase() === 'continue') {
    S.sideOut.push('VERBOSE: ' + msg);
  }
  return [];
});

def('Write-Error', { syn: 'Write-Error [-Message] <String> [-ErrorAction <ActionPreference>]', d: 'Émet une erreur non-terminante dans le flux Error (#2), ou terminante avec -ErrorAction Stop.' }, (S, b, input, sc) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? 'Error');
  return handleCmdError(S, b, sc, new PSError(msg, { cmd: 'Write-Error' }));
});

def('Get-Date', { syn: 'Get-Date [[-Date] <DateTime>] [-Format <String>] [-UFormat <String>]', d: 'Retourne la date/heure courante (objet System.DateTime ou chaîne formatée).' }, (S, b) => {
  const base = pget(b, 'Date') ?? b.pos[0];
  const d = base ? (toDate(base) || new Date(S.L.now)) : new Date(S.L.now);
  const f = pget(b, 'Format');
  if (f) return [formatDatePattern(d, toStr(f))];
  return [d];
});

def('New-TimeSpan', { syn: 'New-TimeSpan [-Days <Int32>] [-Hours <Int32>] [-Minutes <Int32>] [-Start <DateTime>] [-End <DateTime>]', d: 'Crée un intervalle de temps System.TimeSpan.' }, (S, b) => {
  if (pget(b, 'Start')) {
    const st = toDate(pget(b, 'Start')), en = toDate(pget(b, 'End')) || new Date(S.L.now);
    return [makeTimeSpan((en ? en.getTime() : S.L.now) - (st ? st.getTime() : S.L.now))];
  }
  const ms = Number(pget(b, 'Days') || 0) * D + Number(pget(b, 'Hours') || 0) * H + Number(pget(b, 'Minutes') || 0) * MIN + Number(pget(b, 'Seconds') || 0) * 1000;
  return [makeTimeSpan(ms)];
});

def('Start-Sleep', { syn: 'Start-Sleep [-Seconds <Double>] [-Milliseconds <Int32>]', d: 'Pause d\'exécution (instantanée en simulation).' }, () => []);
def('Clear-Host', { syn: 'Clear-Host', d: 'Efface l\'écran du terminal.' }, (S) => { S.clear = true; return []; });
def('Get-History', { syn: 'Get-History', d: 'Affiche l\'historique des commandes de la session.' }, (S) => S.hist.map((c, i) => T('HistoryInfo', { Id: i + 1, CommandLine: c })));

// ---------------- 4. Système, Services, Processus, Journaux d'événements, Réseau & CIM
def('Get-Service', { syn: 'Get-Service [[-Name] <String[]>] [-DisplayName <String[]>]', d: 'Récupère les services de la machine courante.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  const names = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : (input && input.length ? input.map(x => isObj(x) ? x.Name : x) : null)));
  const disp = propList(pget(b, 'DisplayName'));
  let list = h.services.slice();
  if (names) {
    const out = [];
    for (const pat of names) {
      const sPat = toStr(pat);
      const re = new RegExp('^' + sPat.replace(/\*/g, '.*') + '$', 'i');
      const found = list.filter(s => re.test(s.Name));
      if (!found.length && !/\*/.test(sPat)) {
        handleCmdError(S, b, sc, new PSError(`Cannot find any service with service name '${sPat}'.`, { cmd: 'Get-Service', id: 'NoServiceFoundForGivenName' }));
      } else {
        out.push(...found);
      }
    }
    list = out;
  } else if (disp) {
    list = list.filter(s => disp.some(d => new RegExp('^' + toStr(d).replace(/\*/g, '.*') + '$', 'i').test(s.DisplayName)));
  }
  return list.map(s => mkServiceObj(s));
});

function mutateService(S, b, input, sc, cmdName, mutator) {
  const h = hostOf(S);
  const targets = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : null)) || (input || []).map(x => isObj(x) ? x.Name : toStr(x));
  if (!targets.length) throw new PSError('Missing mandatory parameter: Name.', { cmd: cmdName });
  const out = [];
  for (const t of targets) {
    const svc = h.services.find(s => s.Name.toLowerCase() === toStr(t).toLowerCase());
    if (!svc) {
      handleCmdError(S, b, sc, new PSError(`Cannot find any service with service name '${t}'.`, { cmd: cmdName }));
      continue;
    }
    if (!shouldRun(S, b, sc, `${svc.DisplayName} (${svc.Name})`, cmdName)) continue;
    mutator(svc);
    PW.ev(S.L, 'service-change', { host: S.host, service: svc.Name, status: svc.Status, startType: svc.StartType, cmd: cmdName });
    if (pget(b, 'PassThru')) out.push(mkServiceObj(svc));
  }
  return out;
}

def('Start-Service', { syn: 'Start-Service [-Name] <String[]> [-PassThru] [-WhatIf]', d: 'Démarre un service arrêté.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Start-Service', svc => { svc.Status = 'Running'; }));

def('Stop-Service', { syn: 'Stop-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', d: 'Arrête un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Stop-Service', svc => { svc.Status = 'Stopped'; }));

def('Restart-Service', { syn: 'Restart-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', d: 'Redémarre un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Restart-Service', svc => { svc.Status = 'Running'; }));

def('Set-Service', { syn: 'Set-Service [-Name] <String> [-StartupType <Automatic|Manual|Disabled>] [-Status <Running|Stopped>] [-PassThru] [-WhatIf]', d: 'Configure le type de démarrage ou l\'état d\'un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Set-Service', svc => {
    const st = pget(b, 'StartupType', 'StartType');
    if (st) {
      const m = { automatic: 'Automatic', manual: 'Manual', disabled: 'Disabled' }[toStr(st).toLowerCase()];
      if (!m) throw new PSError(`Cannot bind parameter 'StartupType'. Cannot convert value "${st}" to type ServiceStartMode.`, { cmd: 'Set-Service' });
      svc.StartType = m;
    }
    const status = pget(b, 'Status');
    if (status) svc.Status = /^run/i.test(toStr(status)) ? 'Running' : 'Stopped';
  }));

def('Get-Process', { syn: 'Get-Process [[-Name] <String[]>] [-Id <Int32[]>]', d: 'Liste les processus en cours sur la machine.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  const ids = propList(pget(b, 'Id'));
  const names = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : null));
  let list = h.processes.slice();
  if (ids) {
    list = list.filter(p => ids.some(id => Number(id) === p.Id));
  } else if (names) {
    const out = [];
    for (const pat of names) {
      const sPat = toStr(pat);
      const re = new RegExp('^' + sPat.replace(/\*/g, '.*') + '$', 'i');
      const found = list.filter(p => re.test(p.ProcessName));
      if (!found.length && !/\*/.test(sPat)) {
        handleCmdError(S, b, sc, new PSError(`Cannot find a process with the name "${sPat}".`, { cmd: 'Get-Process' }));
      } else out.push(...found);
    }
    list = out;
  }
  return list.map(p => mkProcessObj(p));
});

def('Get-WinEvent', { syn: 'Get-WinEvent [-FilterHashtable <Hashtable>] [-LogName <String>] [-ComputerName <String>] [-MaxEvents <Int64>]', d: 'Lit les journaux d\'événements Windows avec filtrage serveur (-FilterHashtable).' }, (S, b) => {
  const comp = toStr(pget(b, 'ComputerName') || S.host).toUpperCase().replace(/\.AURORA\.LOCAL$/, '');
  const h = S.L.hosts[comp];
  if (!h) throw new PSError(`The RPC server is unavailable: '${comp}'.`, { cmd: 'Get-WinEvent' });
  if (h.os.platform !== 'Win32NT') throw new PSError('Get-WinEvent is only supported on Windows platforms.', { cmd: 'Get-WinEvent' });
  let list = h.eventLogs.slice();
  const fh = pget(b, 'FilterHashtable');
  const ln = pget(b, 'LogName') ?? (b.pos.length && !isObj(b.pos[0]) ? b.pos[0] : null);
  if (fh && isObj(fh)) {
    const getH = k => { const kk = Object.keys(fh).find(x => x.toLowerCase() === k.toLowerCase()); return kk ? fh[kk] : undefined; };
    const logN = getH('LogName');
    const idF = getH('Id');
    const lvlF = getH('Level');
    const stTime = getH('StartTime');
    const prov = getH('ProviderName');
    if (logN) { const logs = flat1(logN).map(x => toStr(x).toLowerCase()); list = list.filter(e => logs.includes(e.LogName.toLowerCase())); }
    if (idF !== undefined) { const ids = flat1(idF).map(Number); list = list.filter(e => ids.includes(e.Id)); }
    if (lvlF !== undefined) { const lvls = flat1(lvlF).map(Number); list = list.filter(e => lvls.includes(e.Level)); }
    if (prov) { const pr = toStr(prov).toLowerCase(); list = list.filter(e => e.ProviderName.toLowerCase().includes(pr)); }
    if (stTime) { const d = toDate(stTime); if (d) list = list.filter(e => e.TimeCreated >= d.getTime()); }
  } else if (ln) {
    const logs = flat1(ln).map(x => toStr(x).toLowerCase());
    list = list.filter(e => logs.includes(e.LogName.toLowerCase()));
  }
  list.sort((a, c) => c.TimeCreated - a.TimeCreated);
  const mx = pget(b, 'MaxEvents');
  if (mx != null) list = list.slice(0, Number(mx));
  PW.ev(S.L, 'winevent', { host: comp, filterHash: !!fh, lockout: list.some(x => x.Id === 4740 && x.LogName === 'Security'), count: list.length });
  return list.map(e => T('EventLogRecord', {
    Id: e.Id,
    LogName: e.LogName,
    ProviderName: e.ProviderName,
    LevelDisplayName: e.LevelDisplayName,
    Level: e.Level,
    TimeCreated: new Date(e.TimeCreated),
    Message: e.Message,
    MachineName: e.MachineName,
  }));
});

def('Get-CimInstance', { syn: 'Get-CimInstance [-ClassName] <String> [-ComputerName <String[]>] [-Filter <String>]', d: 'Interroge les classes CIM/WMI locales ou distantes via WS-Man.' }, (S, b, input, sc) => {
  const cls = toStr(pget(b, 'ClassName') ?? b.pos[0] ?? '');
  if (!cls) throw new PSError('Missing mandatory parameter: ClassName.', { cmd: 'Get-CimInstance' });
  const sess = pget(b, 'CimSession');
  const comps = sess ? flat1(sess).map(s => isObj(s) ? s.ComputerName : toStr(s))
                     : (propList(pget(b, 'ComputerName')) || [S.host]);
  const out = [];
  for (const c of comps) {
    const clean = toStr(c).replace(/\.aurora\.local$|\.aurora-sport\.fr$/i, '');
    const key = Object.keys(S.L.hosts).find(k => k.toLowerCase() === clean.toLowerCase());
    if (!key || S.L.hosts[key].os.platform !== 'Win32NT') {
      handleCmdError(S, b, sc, new PSError(`WinRM cannot complete the operation. Verify that the specified computer name '${c}' is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled.`, { cmd: 'Get-CimInstance', id: 'WinRMConnectionError' }));
      continue;
    }
    const items = PW.queryCimClass(S.L, key, cls) || [];
    for (const it of items) {
      const o = T(it.__cim || 'PSCustomObject', {});
      for (const k of Object.keys(it)) if (k !== '__cim') o[k] = it[k];
      out.push(o);
    }
  }
  PW.ev(S.L, 'cim', { className: cls, computers: comps });
  return out;
});

def('New-CimSession', { syn: 'New-CimSession [-ComputerName] <String[]>', d: 'Ouvre une session CIM WS-Man réutilisable.' }, (S, b) => {
  const comps = propList(pget(b, 'ComputerName') ?? b.pos[0]) || [S.host];
  return comps.map((c, idx) => T('CimSession', { Id: idx + 1, Name: `CimSession${idx + 1}`, ComputerName: toStr(c), Protocol: 'WSMAN' }));
});

def('Test-Connection', { syn: 'Test-Connection [-TargetName] <String[]> [-TcpPort <Int32>] [-Quiet] [-Count <Int32>]', d: 'Teste la connectivité ICMP ou un port TCP (PowerShell 7).' }, (S, b) => {
  const targets = propList(pget(b, 'TargetName', 'ComputerName') ?? b.pos[0]) || [];
  const port = pget(b, 'TcpPort') ? Number(pget(b, 'TcpPort')) : null;
  const quiet = !!pget(b, 'Quiet');
  const out = [];
  for (const t of targets) {
    const clean = toStr(t).replace(/\.aurora\.local$|\.aurora-sport\.fr$/i, '');
    const key = Object.keys(S.L.hosts).find(k => k.toLowerCase() === clean.toLowerCase());
    const h = key ? S.L.hosts[key] : null;
    let ok = !!h;
    if (h && port) {
      if (port === 5985 || port === 5986) ok = !!h.remoting.winrm;
      else if (port === 22) ok = !!h.remoting.ssh;
      else if (port === 445) ok = h.os.platform === 'Win32NT';
      else if (port === 389 || port === 636 || port === 9389) ok = h.name === 'SRV-AD01';
      else if (port === 80 || port === 443) ok = h.name === 'WEB01' || h.name === 'SRV-APP01';
    }
    if (quiet) out.push(ok);
    else out.push(T('PSCustomObject', { Source: S.host, Destination: t, Address: h ? h.ip : '0.0.0.0', Status: ok ? 'Success' : 'TimedOut', Latency: ok ? 1 : null, TcpPort: port }));
  }
  return out;
});

// ---------------- 5. PowerShell Remoting (WinRM & SSH) + JEA
function resolveRemoteHost(L, rawName, transport) {
  const clean = toStr(rawName).replace(/^.*@/, '').replace(/\.aurora\.local$|\.aurora-sport\.fr$/i, '');
  const key = Object.keys(L.hosts).find(k => k.toLowerCase() === clean.toLowerCase());
  if (!key) throw new PSError(`[${rawName}] Connecting to remote server ${rawName} failed with the following error message : WinRM cannot resolve host name.`, { id: 'PSSessionOpenFailed' });
  const h = L.hosts[key];
  if (transport === 'SSH') {
    if (!h.remoting.ssh) throw new PSError(`[${rawName}] The background process reported an error with the following message: ssh: connect to host ${rawName} port 22: Connection refused.`, { id: 'PSSessionOpenFailed' });
  } else {
    if (!h.remoting.winrm) throw new PSError(`[${rawName}] Connecting to remote server ${rawName} failed with the following error message : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled and allows access from this computer. By default, the WinRM firewall exception for public profiles limits access to remote computers within the same local subnet. For more information, see the about_Remote_Troubleshooting Help topic.`, { id: 'PSSessionOpenFailed' });
  }
  return h;
}

def('New-PSSession', { syn: 'New-PSSession [[-ComputerName] <String[]>] [-HostName <String[]>] [-UserName <String>] [-ConfigurationName <String>]', d: 'Crée une ou plusieurs sessions PowerShell distantes persistantes (WinRM ou SSH).' }, (S, b, input, sc) => {
  const sshHosts = propList(pget(b, 'HostName'));
  const winHosts = propList(pget(b, 'ComputerName') ?? (!sshHosts && b.pos.length ? b.pos[0] : null));
  const cfgName = toStr(pget(b, 'ConfigurationName') || 'Microsoft.PowerShell');
  const user = toStr(pget(b, 'UserName') || (sshHosts ? 'quentin' : 'AURORA\\adm-ql01'));
  const targets = sshHosts ? sshHosts.map(h => [h, 'SSH']) : (winHosts || ['ADM-QL01']).map(h => [h, 'WSMan']);
  const created = [];
  for (const [raw, tr] of targets) {
    try {
      const h = resolveRemoteHost(S.L, raw, tr);
      if (tr === 'WSMan' && cfgName !== 'Microsoft.PowerShell' && !h.remoting.endpoints[cfgName]) {
        throw new PSError(`[${h.name}] Access is denied or configuration '${cfgName}' does not exist.`, { cmd: 'New-PSSession' });
      }
      const id = ++S.nextSessId;
      const sess = T('PSSession', {
        Id: id,
        Name: `Runspace${id}`,
        ComputerName: h.name,
        ComputerType: 'RemoteMachine',
        State: 'Opened',
        ConfigurationName: tr === 'SSH' ? 'DefaultRemotePowerShell' : cfgName,
        Transport: tr,
        UserName: user,
      });
      S.sessions.push(sess);
      created.push(sess);
      PW.ev(S.L, 'pssession', { host: h.name, transport: tr, config: cfgName });
    } catch (e) {
      handleCmdError(S, b, sc, e instanceof PSError ? e : new PSError(e.message, { cmd: 'New-PSSession' }));
    }
  }
  return created;
});

def('Get-PSSession', { syn: 'Get-PSSession [[-Id] <Int32[]>]', d: 'Liste les sessions distantes actives.' }, (S, b) => {
  const id = pget(b, 'Id') ?? b.pos[0];
  return id != null ? S.sessions.filter(s => s.Id === Number(id)) : S.sessions.slice();
});

def('Remove-PSSession', { syn: 'Remove-PSSession [-Session <PSSession[]>] [-Id <Int32[]>]', d: 'Ferme une ou plusieurs sessions distantes.' }, (S, b, input) => {
  const id = pget(b, 'Id');
  const sess = pget(b, 'Session') ?? (b.pos.length ? b.pos[0] : input);
  const ids = new Set();
  if (id != null) flat1(id).forEach(x => ids.add(Number(x)));
  if (sess) flat1(sess).forEach(x => ids.add(isObj(x) ? x.Id : Number(x)));
  for (const s of S.sessions) if (ids.has(s.Id)) s.State = 'Closed';
  S.sessions = S.sessions.filter(s => !ids.has(s.Id));
  return [];
});

def('Enter-PSSession', { syn: 'Enter-PSSession [-ComputerName <String>] [-HostName <String>] [-Session <PSSession>] [-ConfigurationName <String>]', d: 'Entre en session interactive distante.' }, (S, b) => {
  const sessObj = pget(b, 'Session');
  const sshHost = pget(b, 'HostName');
  const comp = pget(b, 'ComputerName') ?? (!sshHost && !sessObj ? b.pos[0] : null);
  let targetHost, cfg = toStr(pget(b, 'ConfigurationName') || 'Microsoft.PowerShell');
  if (sessObj && isObj(sessObj)) {
    targetHost = S.L.hosts[sessObj.ComputerName];
    cfg = sessObj.ConfigurationName;
  } else if (sshHost) {
    targetHost = resolveRemoteHost(S.L, sshHost, 'SSH');
  } else {
    targetHost = resolveRemoteHost(S.L, comp, 'WSMan');
  }
  S.remoteStack.push({ host: S.host, cwd: S.cwd, jeaConfig: S.jeaConfig });
  S.host = targetHost.name;
  S.cwd = targetHost.home;
  S.jeaConfig = cfg !== 'Microsoft.PowerShell' && cfg !== 'DefaultRemotePowerShell' ? cfg : null;
  PW.ev(S.L, 'enter-pssession', { host: targetHost.name, config: cfg });
  return [];
});

def('Exit-PSSession', { syn: 'Exit-PSSession', d: 'Quitte la session interactive distante en cours.' }, (S) => {
  if (S.remoteStack.length) {
    const prev = S.remoteStack.pop();
    S.host = prev.host;
    S.cwd = prev.cwd;
    S.jeaConfig = prev.jeaConfig;
  }
  return [];
});

def('Invoke-Command', { syn: 'Invoke-Command [-ComputerName <String[]>] [-HostName <String[]>] [-Session <PSSession[]>] [-ConfigurationName <String>] [-ArgumentList <Object[]>] -ScriptBlock <ScriptBlock>', d: 'Exécute un ScriptBlock en parallèle sur un ou plusieurs serveurs distants (fan-out 1-to-many).' }, (S, b, input, sc) => {
  const sb = pget(b, 'ScriptBlock') || b.pos.find(x => x && x.__sb);
  const filePath = pget(b, 'FilePath');
  if (!sb && !filePath) throw new PSError('Missing mandatory parameter: ScriptBlock or FilePath.', { cmd: 'Invoke-Command' });
  const argList = flat1(pget(b, 'ArgumentList') ?? []);
  const cfgName = toStr(pget(b, 'ConfigurationName') || 'Microsoft.PowerShell');
  const sessArg = pget(b, 'Session');
  const sshHosts = propList(pget(b, 'HostName'));
  const winHosts = propList(pget(b, 'ComputerName'));

  let targets = [];
  if (sessArg) {
    targets = flat1(sessArg).filter(Boolean).map(s => ({ hostName: isObj(s) ? s.ComputerName : toStr(s), tr: isObj(s) ? s.Transport : 'WSMan', cfg: isObj(s) ? s.ConfigurationName : cfgName }));
  } else if (sshHosts) {
    targets = sshHosts.map(h => ({ hostName: h, tr: 'SSH', cfg: 'DefaultRemotePowerShell' }));
  } else if (winHosts) {
    targets = winHosts.map(h => ({ hostName: h, tr: 'WSMan', cfg: cfgName }));
  } else {
    // Exécution locale d'un ScriptBlock
    const rScope = new Scope(S, sc, { args: argList });
    const body = sb ? sb.body : parseScript(fsRead(S.L, S.host, toStr(filePath), S.cwd) || '');
    return execScriptBody(rScope, body, { named: {}, pos: argList }, null, 'Invoke-Command');
  }

  const results = [];
  const savedHost = S.host, savedCwd = S.cwd, savedJea = S.jeaConfig;
  const localBody = !sb && filePath ? parseScript(fsRead(S.L, S.host, toStr(filePath), S.cwd) || '') : sb.body;

  for (const t of targets) {
    try {
      const h = resolveRemoteHost(S.L, t.hostName, t.tr);
      if (t.tr === 'WSMan' && t.cfg !== 'Microsoft.PowerShell' && !h.remoting.endpoints[t.cfg]) {
        throw new PSError(`[${h.name}] Configuration '${t.cfg}' is not registered on ${h.name}.`, { cmd: 'Invoke-Command' });
      }
      S.host = h.name;
      S.cwd = h.home;
      S.jeaConfig = t.cfg !== 'Microsoft.PowerShell' && t.cfg !== 'DefaultRemotePowerShell' ? t.cfg : null;
      // Copier les variables $using:var éventuelles : dans notre scope distant, parent = rootScope mais on expose aussi sc via using
      const rScope = new Scope(S, sc, { args: argList });
      const items = execScriptBody(rScope, localBody, { named: {}, pos: argList }, null, 'Invoke-Command');
      for (const item of items) {
        if (isObj(item)) {
          const copy = T(item.__t === 'ServiceController' || item.__t === 'Process' ? 'PSCustomObject' : item.__t, {});
          // Conserver les vues natives si ServiceController/Process mais ajouter PSComputerName
          if (item.__t === 'ServiceController' || item.__t === 'Process') copy.__t = item.__t;
          for (const k of Object.keys(item)) copy[k] = item[k];
          copy.PSComputerName = h.name;
          copy.RunspaceId = gid('rs:' + h.name);
          results.push(copy);
        } else if (item !== undefined && item !== null) {
          results.push(item);
        }
      }
      PW.ev(S.L, 'invoke-command', { host: h.name, transport: t.tr, config: t.cfg });
    } catch (e) {
      S.host = savedHost; S.cwd = savedCwd; S.jeaConfig = savedJea;
      handleCmdError(S, b, sc, e instanceof PSError ? e : new PSError(e.message, { cmd: 'Invoke-Command' }));
    }
  }
  S.host = savedHost;
  S.cwd = savedCwd;
  S.jeaConfig = savedJea;
  return results;
});

// ---------------- 6. Sécurité PowerShell : ExecutionPolicy, Signature Authenticode, SecretManagement, JEA
def('Get-ExecutionPolicy', { syn: 'Get-ExecutionPolicy [[-Scope] <ExecutionPolicyScope>] [-List]', d: 'Affiche la stratégie d\'exécution effective ou par portée.' }, (S, b) => {
  const h = hostOf(S);
  const scopes = ['MachinePolicy', 'UserPolicy', 'Process', 'CurrentUser', 'LocalMachine'];
  if (pget(b, 'List')) {
    return scopes.map(s => T('ExecutionPolicyRow', { Scope: s, ExecutionPolicy: h.executionPolicy[s] || 'Undefined' }));
  }
  const sc = pget(b, 'Scope') ?? b.pos[0];
  if (sc) {
    const match = scopes.find(x => x.toLowerCase() === toStr(sc).toLowerCase());
    if (!match) throw new PSError(`Cannot bind parameter 'Scope': '${sc}'.`, { cmd: 'Get-ExecutionPolicy' });
    return [h.executionPolicy[match] || 'Undefined'];
  }
  return [PW.effectiveExecutionPolicy(S.L, S.host)];
});

def('Set-ExecutionPolicy', { syn: 'Set-ExecutionPolicy [-ExecutionPolicy] <ExecutionPolicy> [[-Scope] <CurrentUser|LocalMachine|Process>] [-Force]', d: 'Modifie la stratégie d\'exécution PowerShell.' }, (S, b) => {
  const pol = toStr(pget(b, 'ExecutionPolicy') ?? b.pos[0] ?? '');
  const scopeRaw = toStr(pget(b, 'Scope') ?? b.pos[1] ?? 'LocalMachine');
  const validPols = ['Restricted', 'AllSigned', 'RemoteSigned', 'Unrestricted', 'Bypass', 'Undefined'];
  const pMatch = validPols.find(x => x.toLowerCase() === pol.toLowerCase());
  if (!pMatch) throw new PSError(`Cannot bind parameter 'ExecutionPolicy'. Cannot convert value "${pol}" to type Microsoft.PowerShell.ExecutionPolicy.`, { cmd: 'Set-ExecutionPolicy' });
  const validScopes = ['Process', 'CurrentUser', 'LocalMachine'];
  const sMatch = validScopes.find(x => x.toLowerCase() === scopeRaw.toLowerCase());
  if (!sMatch) throw new PSError(`Cannot set execution policy at scope '${scopeRaw}' (managed by Group Policy).`, { cmd: 'Set-ExecutionPolicy' });
  const h = hostOf(S);
  h.executionPolicy[sMatch] = pMatch;
  PW.ev(S.L, 'exec-policy', { host: S.host, scope: sMatch, policy: pMatch });
  return [];
});

def('Set-AuthenticodeSignature', { syn: 'Set-AuthenticodeSignature [-FilePath] <String[]> -Certificate <X509Certificate2>', d: 'Signe numériquement un script PowerShell avec un certificat CodeSigning.' }, (S, b) => {
  const paths = propList(pget(b, 'FilePath', 'Path') ?? b.pos[0]) || [];
  const certObj = pget(b, 'Certificate') ?? b.pos[1];
  if (!paths.length || !certObj) throw new PSError('Missing mandatory parameters: FilePath and Certificate.', { cmd: 'Set-AuthenticodeSignature' });
  const thumb = isObj(certObj) ? certObj.Thumbprint : toStr(certObj);
  const cert = S.L.certs.find(c => c.thumbprint.toLowerCase() === String(thumb).toLowerCase());
  if (!cert) throw new PSError('Invalid certificate specified for signing.', { cmd: 'Set-AuthenticodeSignature' });
  const out = [];
  for (const p of paths) {
    const fp = normPath(S.L, S.host, toStr(p), S.cwd);
    const txt = fsRead(S.L, S.host, fp, S.cwd);
    if (txt == null) throw new PSError(`Cannot find path '${fp}' because it does not exist.`, { cmd: 'Set-AuthenticodeSignature' });
    if (!cert.eku.includes('CodeSigning') || cert.notAfter < S.L.now) {
      out.push(T('Signature', { SignerCertificate: mkCertObj(cert), Status: cert.notAfter < S.L.now ? 'UnknownError' : 'Incompatible', StatusMessage: 'Certificate expired or missing CodeSigning EKU.', Path: fp }));
      continue;
    }
    const signed = PW.sig.signBlock(cert, txt);
    fsWrite(S.L, S.host, fp, signed, S.cwd);
    PW.ev(S.L, 'sign-script', { host: S.host, path: fp, thumbprint: cert.thumbprint });
    out.push(T('Signature', { SignerCertificate: mkCertObj(cert), Status: 'Valid', StatusMessage: 'Signature verified.', Path: fp }));
  }
  return out;
});

def('Get-AuthenticodeSignature', { syn: 'Get-AuthenticodeSignature [-FilePath] <String[]>', d: 'Vérifie la signature Authenticode d\'un ou plusieurs scripts.' }, (S, b) => {
  const rawPaths = propList(pget(b, 'FilePath', 'Path') ?? b.pos[0]) || [];
  const files = [];
  for (const rp of rawPaths) {
    if (/[*?]/.test(toStr(rp))) {
      const dir = PW.fs.parentPath(S.L, S.host, normPath(S.L, S.host, toStr(rp), S.cwd)) || '.';
      const pat = new RegExp('^' + baseName(toStr(rp)).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i');
      fsList(S.L, S.host, dir, S.cwd, false).filter(n => n.t === 'f' && pat.test(baseName(n.path))).forEach(n => files.push(n.path));
    } else {
      files.push(normPath(S.L, S.host, toStr(rp), S.cwd));
    }
  }
  return files.map(fp => {
    const txt = fsRead(S.L, S.host, fp, S.cwd);
    if (txt == null) throw new PSError(`Cannot find path '${fp}' because it does not exist.`, { cmd: 'Get-AuthenticodeSignature' });
    const res = PW.sig.verifySignature(S.L, txt);
    return T('Signature', {
      SignerCertificate: res.signer ? mkCertObj(res.signer) : null,
      Status: res.status,
      StatusMessage: res.message,
      Path: fp,
    });
  });
});

// SecureString & Credential
def('ConvertTo-SecureString', { syn: 'ConvertTo-SecureString [-String] <String> [-AsPlainText] [-Force]', d: 'Convertit une chaîne en objet SecureString en mémoire.' }, (S, b) => {
  const str = toStr(pget(b, 'String') ?? b.pos[0] ?? '');
  if (!pget(b, 'AsPlainText')) throw new PSError('Input string was not in a correct DPAPI encrypted format (use -AsPlainText -Force when converting plain text).', { cmd: 'ConvertTo-SecureString' });
  return [T('SecureString', { Length: str.length, _plain: str })];
});

def('New-Object', { syn: 'New-Object [-TypeName] <String> [[-ArgumentList] <Object[]>]', d: 'Instancie un objet .NET (ex. System.Management.Automation.PSCredential).' }, (S, b) => {
  const tn = toStr(pget(b, 'TypeName') ?? b.pos[0] ?? '');
  const args = flat1(pget(b, 'ArgumentList') ?? b.pos[1] ?? []);
  if (/pscredential$/i.test(tn)) {
    return [T('PSCredential', { UserName: toStr(args[0]), Password: args[1] })];
  }
  return [T('PSCustomObject', {})];
});

def('Get-Credential', { syn: 'Get-Credential [[-UserName] <String>]', d: 'Obtient un objet PSCredential.' }, (S, b) => {
  const u = toStr(pget(b, 'UserName', 'Credential') ?? b.pos[0] ?? 'AURORA\\adm-ql01');
  return [T('PSCredential', { UserName: u, Password: T('SecureString', { Length: 16, _plain: 'Simulated-PAW-2026!' }) })];
});

// SecretManagement
def('Register-SecretVault', { syn: 'Register-SecretVault [-Name] <String> [-ModuleName] <String> [-DefaultVault]', d: 'Enregistre un coffre de secrets dans SecretManagement.' }, (S, b) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const mod = toStr(pget(b, 'ModuleName') ?? b.pos[1] ?? 'Microsoft.PowerShell.SecretStore');
  if (!name) throw new PSError('Missing mandatory parameter: Name.', { cmd: 'Register-SecretVault' });
  const isDef = !!pget(b, 'DefaultVault') || S.L.vaults.length === 0;
  if (isDef) S.L.vaults.forEach(v => { v.isDefault = false; });
  let v = S.L.vaults.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!v) {
    v = { name, moduleName: mod, isDefault: isDef, unlocked: true, secrets: {} };
    S.L.vaults.push(v);
  } else {
    v.moduleName = mod;
    if (isDef) v.isDefault = true;
  }
  PW.ev(S.L, 'secret-vault', { name, moduleName: mod, isDefault: v.isDefault });
  return [];
});

def('Get-SecretVault', { syn: 'Get-SecretVault [[-Name] <String>]', d: 'Liste les coffres de secrets enregistrés.' }, (S, b) => {
  const n = pget(b, 'Name') ?? b.pos[0];
  let list = S.L.vaults;
  if (n) list = list.filter(v => v.name.toLowerCase() === toStr(n).toLowerCase());
  return list.map(v => T('SecretVaultInfo', { Name: v.name, ModuleName: v.moduleName, IsDefaultVault: !!v.isDefault }));
});

def('Unregister-SecretVault', { syn: 'Unregister-SecretVault [-Name] <String>', d: 'Supprime l\'enregistrement d\'un coffre.' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  S.L.vaults = S.L.vaults.filter(v => v.name.toLowerCase() !== n.toLowerCase());
  return [];
});

function pickVault(L, vaultName, cmd) {
  let v = vaultName ? L.vaults.find(x => x.name.toLowerCase() === toStr(vaultName).toLowerCase())
                    : (L.vaults.find(x => x.isDefault) || L.vaults[0]);
  if (!v) throw new PSError('No secret vault is registered or specified.', { cmd });
  return v;
}

def('Set-Secret', { syn: 'Set-Secret [-Name] <String> [-Secret <Object>] [-SecureStringSecret <SecureString>] [-Vault <String>]', d: 'Enregistre un secret chiffré dans un coffre.' }, (S, b) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const sec = pget(b, 'Secret', 'SecureStringSecret') ?? b.pos[1];
  if (!name || sec === undefined) throw new PSError('Missing mandatory parameters: Name and Secret.', { cmd: 'Set-Secret' });
  const v = pickVault(S.L, pget(b, 'Vault'), 'Set-Secret');
  const plain = isObj(sec) && sec.__t === 'SecureString' ? sec._plain : isObj(sec) && sec.__t === 'PSCredential' ? sec : toStr(sec);
  const type = isObj(sec) && sec.__t === 'PSCredential' ? 'PSCredential' : isObj(sec) && sec.__t === 'SecureString' ? 'SecureString' : 'String';
  v.secrets[name] = { type, value: plain, created: S.L.now };
  PW.ev(S.L, 'set-secret', { vault: v.name, name, type });
  return [];
});

def('Get-Secret', { syn: 'Get-Secret [-Name] <String> [-Vault <String>] [-AsPlainText]', d: 'Récupère un secret depuis un coffre (SecureString par défaut, ou texte avec -AsPlainText).' }, (S, b) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const vaultName = pget(b, 'Vault');
  const candidates = vaultName ? [pickVault(S.L, vaultName, 'Get-Secret')] : S.L.vaults.slice().sort((a, c) => (c.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0));
  for (const v of candidates) {
    const key = Object.keys(v.secrets).find(k => k.toLowerCase() === name.toLowerCase());
    if (key) {
      const entry = v.secrets[key];
      PW.ev(S.L, 'get-secret', { vault: v.name, name: key, plain: !!pget(b, 'AsPlainText') });
      if (entry.type === 'PSCredential') return [entry.value];
      if (pget(b, 'AsPlainText')) return [String(entry.value)];
      return [T('SecureString', { Length: String(entry.value).length, _plain: String(entry.value) })];
    }
  }
  throw new PSError(`The secret ${name} was not found.`, { cmd: 'Get-Secret', id: 'SecretNotFound' });
});

def('Get-SecretInfo', { syn: 'Get-SecretInfo [[-Name] <String>] [-Vault <String>]', d: 'Liste les métadonnées des secrets sans exposer leur valeur.' }, (S, b) => {
  const pat = pget(b, 'Name') ?? b.pos[0];
  const re = pat ? new RegExp('^' + toStr(pat).replace(/\*/g, '.*') + '$', 'i') : null;
  const vFilter = pget(b, 'Vault');
  const out = [];
  for (const v of S.L.vaults) {
    if (vFilter && v.name.toLowerCase() !== toStr(vFilter).toLowerCase()) continue;
    for (const [k, info] of Object.entries(v.secrets)) {
      if (re && !re.test(k)) continue;
      out.push(T('SecretInformation', { Name: k, Type: info.type, VaultName: v.name }));
    }
  }
  return out;
});

def('Remove-Secret', { syn: 'Remove-Secret [-Name] <String> [-Vault <String>]', d: 'Supprime un secret d\'un coffre.' }, (S, b) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const v = pickVault(S.L, pget(b, 'Vault'), 'Remove-Secret');
  const key = Object.keys(v.secrets).find(k => k.toLowerCase() === name.toLowerCase());
  if (!key) throw new PSError(`The secret ${name} was not found in vault ${v.name}.`, { cmd: 'Remove-Secret' });
  delete v.secrets[key];
  return [];
});

def('Test-SecretVault', { syn: 'Test-SecretVault [[-Name] <String>]', d: 'Vérifie l\'état de santé des coffres enregistrés.' }, (S, b) => {
  const n = pget(b, 'Name') ?? b.pos[0];
  const list = n ? S.L.vaults.filter(v => v.name.toLowerCase() === toStr(n).toLowerCase()) : S.L.vaults;
  return [list.length > 0 && list.every(v => v.unlocked !== false)];
});

// JEA (Just Enough Administration)
def('New-PSRoleCapabilityFile', { syn: 'New-PSRoleCapabilityFile [-Path] <String> [-VisibleCmdlets <Object[]>] [-VisibleFunctions <String[]>] [-VisibleExternalCommands <String[]>]', d: 'Génère un fichier de capacité de rôle JEA (.psrc).' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  if (!p || !/\.psrc$/i.test(p)) throw new PSError('Path must specify a .psrc file.', { cmd: 'New-PSRoleCapabilityFile' });
  const visCmd = flat1(pget(b, 'VisibleCmdlets') ?? []).map(x => isObj(x) ? (x.Name || toStr(x)) : toStr(x)).filter(Boolean);
  const visFn = flat1(pget(b, 'VisibleFunctions') ?? []).map(toStr).filter(Boolean);
  const visExt = flat1(pget(b, 'VisibleExternalCommands') ?? []).map(toStr).filter(Boolean);
  const fmtArr = a => '@(' + a.map(x => `'${x}'`).join(', ') + ')';
  const lines = [
    '@{',
    `    GUID = '${gid('psrc:' + p)}'`,
    "    Author = 'Quentin Lemaire (Aurora IT)'",
    "    CompanyName = 'Aurora Sport'",
    visCmd.length ? `    VisibleCmdlets = ${fmtArr(visCmd)}` : '    # VisibleCmdlets = @()',
    visFn.length ? `    VisibleFunctions = ${fmtArr(visFn)}` : '    # VisibleFunctions = @()',
    visExt.length ? `    VisibleExternalCommands = ${fmtArr(visExt)}` : '',
    '}',
  ].filter(Boolean).join('\n') + '\n';
  const fp = normPath(S.L, S.host, p, S.cwd);
  fsWrite(S.L, S.host, fp, lines, S.cwd);
  const roleName = baseName(fp).replace(/\.psrc$/i, '');
  const h = hostOf(S);
  h.jea[roleName.toLowerCase()] = { name: roleName, path: fp, VisibleCmdlets: visCmd, VisibleFunctions: visFn };
  PW.ev(S.L, 'jea-psrc', { host: S.host, role: roleName, path: fp, cmdlets: visCmd });
  return [];
});

def('New-PSSessionConfigurationFile', { syn: 'New-PSSessionConfigurationFile [-Path] <String> [-SessionType <RestrictedRemoteServer|Default>] [-RunAsVirtualAccount] [-TranscriptDirectory <String>] [-RoleDefinitions <Hashtable>]', d: 'Génère un fichier de configuration de session JEA (.pssc).' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  if (!p || !/\.pssc$/i.test(p)) throw new PSError('Path must specify a .pssc file.', { cmd: 'New-PSSessionConfigurationFile' });
  const st = toStr(pget(b, 'SessionType') || 'Default');
  const virt = !!pget(b, 'RunAsVirtualAccount');
  const trDir = pget(b, 'TranscriptDirectory') ? toStr(pget(b, 'TranscriptDirectory')) : null;
  const rd = pget(b, 'RoleDefinitions');
  let rdTxt = '';
  const rdClean = {};
  if (rd && isObj(rd)) {
    const entries = [];
    for (const k of Object.keys(rd)) {
      const spec = rd[k];
      const caps = isObj(spec) ? flat1(getProp(spec, 'RoleCapabilities') || []).map(toStr) : flat1(spec).map(toStr);
      rdClean[k] = { RoleCapabilities: caps };
      entries.push(`        '${k}' = @{ RoleCapabilities = @(${caps.map(c => `'${c}'`).join(', ')}) }`);
    }
    rdTxt = `    RoleDefinitions = @{\n${entries.join('\n')}\n    }`;
  }
  const lines = [
    '@{',
    "    SchemaVersion = '2.0.0.0'",
    `    GUID = '${gid('pssc:' + p)}'`,
    "    Author = 'Quentin Lemaire (Aurora IT)'",
    `    SessionType = '${st}'`,
    trDir ? `    TranscriptDirectory = '${trDir}'` : '',
    `    RunAsVirtualAccount = $${virt ? 'true' : 'false'}`,
    rdTxt,
    '}',
  ].filter(Boolean).join('\n') + '\n';
  const fp = normPath(S.L, S.host, p, S.cwd);
  fsWrite(S.L, S.host, fp, lines, S.cwd);
  PW.ev(S.L, 'jea-pssc', { host: S.host, path: fp, sessionType: st, virtualAccount: virt });
  return [];
});

def('Test-PSSessionConfigurationFile', { syn: 'Test-PSSessionConfigurationFile [-Path] <String>', d: 'Vérifie la validité syntaxique et structurelle d\'un fichier .pssc.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${p}' because it does not exist.`, { cmd: 'Test-PSSessionConfigurationFile' });
  const parsed = PW.parsePsDataText(txt);
  const ok = !!(parsed.SessionType && (parsed.SchemaVersion || /SessionType/i.test(txt)));
  PW.ev(S.L, 'jea-test', { host: S.host, path: normPath(S.L, S.host, p, S.cwd), ok });
  return [ok];
});

def('Register-PSSessionConfiguration', { syn: 'Register-PSSessionConfiguration [-Name] <String> [-Path] <String> [-Force] [-WhatIf]', d: 'Enregistre un point de terminaison WinRM / JEA sur le serveur local.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const p = toStr(pget(b, 'Path') ?? b.pos[1] ?? '');
  if (!name || !p) throw new PSError('Missing mandatory parameters: Name and Path.', { cmd: 'Register-PSSessionConfiguration' });
  const fp = normPath(S.L, S.host, p, S.cwd);
  const txt = fsRead(S.L, S.host, fp, S.cwd);
  if (txt == null) throw new PSError(`Cannot find session configuration file '${fp}'.`, { cmd: 'Register-PSSessionConfiguration' });
  if (!shouldRun(S, b, sc, `WinRM Endpoint: ${name}`, 'Register-PSSessionConfiguration')) return [];
  const parsed = PW.parsePsDataText(txt);
  const h = hostOf(S);
  // Scanner également les .psrc présents sur l'hôte au cas où ils auraient été écrits avec Set-Content
  for (const node of Object.values(h.fs)) {
    if (node.t === 'f' && /\.psrc$/i.test(node.path)) {
      const rn = baseName(node.path).replace(/\.psrc$/i, '');
      const rp = PW.parsePsDataText(node.c);
      h.jea[rn.toLowerCase()] = { name: rn, path: node.path, VisibleCmdlets: rp.VisibleCmdlets || [], VisibleFunctions: rp.VisibleFunctions || [] };
    }
  }
  const perms = Object.keys(parsed.RoleDefinitions || {}).join(', ') || 'BUILTIN\\Administrators';
  h.remoting.endpoints[name] = {
    name,
    psVersion: '7.5',
    permission: `${ perms } AccessAllowed`,
    enabled: true,
    configFilePath: fp,
    sessionType: parsed.SessionType || 'Default',
    runAsVirtualAccount: !!parsed.RunAsVirtualAccount,
    transcripts: parsed.TranscriptDirectory || null,
    roleDefinitions: parsed.RoleDefinitions || {},
  };
  PW.ev(S.L, 'jea-register', { host: S.host, name, path: fp });
  // Sortie réelle : l'élément de conteneur WSMan créé pour le point de terminaison
  void perms;
  return [fmtObj(`\n   WSManConfig: Microsoft.WSMan.Management\\WSMan::localhost\\Plugin\n\n` +
    fmtTable([T('Row', { Type: 'Container', Keys: `{Name=${name}}`, Name: name })], ['Type', 'Keys', 'Name'], [15, 35, 0]))];
});

def('Get-PSSessionConfiguration', { syn: 'Get-PSSessionConfiguration [[-Name] <String>]', d: 'Liste les points de terminaison WinRM/JEA enregistrés.' }, (S, b) => {
  const n = pget(b, 'Name') ?? b.pos[0];
  const h = hostOf(S);
  let eps = Object.values(h.remoting.endpoints);
  if (n) eps = eps.filter(e => e.name.toLowerCase() === toStr(n).toLowerCase());
  return eps.map(e => T('PSSessionConfiguration', {
    Name: e.name,
    PSVersion: e.psVersion || '7.5',
    StartupScript: '',
    RunAsUser: e.runAsVirtualAccount ? 'VirtualAccount' : '',
    Permission: e.permission,
  }));
});

def('Unregister-PSSessionConfiguration', { syn: 'Unregister-PSSessionConfiguration [-Name] <String> [-Force]', d: 'Supprime un point de terminaison WinRM/JEA.' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '');
  const h = hostOf(S);
  delete h.remoting.endpoints[n];
  return [];
});

// ---------------- 7. Module ActiveDirectory (aurora.local)
function evalAdFilter(S, sc, filterNodeOrStr, obj) {
  if (filterNodeOrStr === '*' || String(filterNodeOrStr).trim() === '*') return true;
  let src = filterNodeOrStr && filterNodeOrStr.__sb ? filterNodeOrStr.src : toStr(filterNodeOrStr);
  // Convertir les noms de propriétés nus d'AD Filter (ex: "Enabled -eq $true -and Department -eq 'Logistique'") en expressions sur $_
  const adProps = ['SamAccountName', 'UserPrincipalName', 'Name', 'DisplayName', 'GivenName', 'Surname', 'Department', 'Title', 'City', 'Office', 'Company', 'Enabled', 'LockedOut', 'LastLogonDate', 'PasswordLastSet', 'PasswordNeverExpires', 'OperatingSystem', 'Description', 'Mail', 'EmailAddress'];
  for (const ap of adProps) {
    const re = new RegExp(`(^|[\\s(])(${ap})(?=\\s+-(?:eq|ne|like|notlike|gt|ge|lt|le|match))`, 'gi');
    src = src.replace(re, '$1$_.$2');
  }
  const ast = parse(src);
  const fScope = new Scope(S, sc, { _: obj });
  const r = runStatements(fScope, ast);
  return truthy(r.length === 1 ? r[0] : r);
}

def('Get-ADDomain', { syn: 'Get-ADDomain', d: 'Retourne les informations du domaine Active Directory aurora.local.' }, (S) => [T('ADDomain', clone(S.L.ad.domain))]);

def('Get-ADUser', { syn: 'Get-ADUser [-Identity <String> | -Filter <String>] [-SearchBase <String>] [-Properties <String[]>]', d: 'Récupère un ou plusieurs utilisateurs Active Directory.' }, (S, b, input, sc) => {
  const id = pget(b, 'Identity') ?? (!pget(b, 'Filter') && !pget(b, 'LDAPFilter') ? (b.pos[0] ?? (input && input.length === 1 ? input[0] : undefined)) : undefined);
  const filter = pget(b, 'Filter');
  const ldap = pget(b, 'LDAPFilter');
  const sb = pget(b, 'SearchBase');
  const props = propList(pget(b, 'Properties', 'Property')) || [];

  if (id === undefined && filter === undefined && ldap === undefined) {
    throw new PSError('Cannot process command because of missing mandatory parameter: Filter or Identity.', { cmd: 'Get-ADUser' });
  }
  if (id !== undefined) {
    const key = isObj(id) ? (id.SamAccountName || id.DistinguishedName) : toStr(id);
    const u = Q.adUser(S.L, key);
    if (!u) return handleCmdError(S, b, sc, new PSError(`Cannot find an object with identity: '${key}' under: 'DC=aurora,DC=local'.`, { cmd: 'Get-ADUser', id: 'ADIdentityNotFoundException' }));
    return [mkAdUserObj(u, props)];
  }
  let list = S.L.ad.users.slice();
  if (sb) {
    const sbLc = toStr(sb).toLowerCase();
    list = list.filter(u => u.dn.toLowerCase().endsWith(sbLc));
  }
  const fullObjs = list.map(u => mkAdUserObj(u, ['*']));
  let indices = list.map((_, idx) => idx);
  if (filter !== undefined) {
    PW.ev(S.L, 'ad-filter', { cmd: 'Get-ADUser', filter: filter && filter.__sb ? filter.src : toStr(filter) });
    indices = indices.filter(idx => evalAdFilter(S, sc, filter, fullObjs[idx]));
  } else if (ldap !== undefined) {
    const ls = toStr(ldap).toLowerCase();
    indices = indices.filter(idx => {
      const u = list[idx];
      if (ls.includes('useraccountcontrol:1.2.840.113556.1.4.803:=2')) return !u.enabled;
      if (ls.includes('!useraccountcontrol:1.2.840.113556.1.4.803:=2')) return u.enabled;
      const dm = /\(department=([^)]+)\)/.exec(ls);
      if (dm) return (u.department || '').toLowerCase() === dm[1];
      return true;
    });
  }
  return indices.map(idx => mkAdUserObj(list[idx], props));
});

def('New-ADUser', { syn: 'New-ADUser [-Name] <String> -SamAccountName <String> [-UserPrincipalName <String>] [-GivenName <String>] [-Surname <String>] [-Department <String>] [-Title <String>] [-City <String>] [-Path <String>] [-AccountPassword <SecureString>] [-Enabled <Bool>] [-PassThru] [-WhatIf]', d: 'Crée un utilisateur Active Directory.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  const sam = toStr(pget(b, 'SamAccountName') || name.toLowerCase().replace(/\s+/g, '.')).trim();
  if (!name) throw new PSError('Missing mandatory parameter: Name.', { cmd: 'New-ADUser' });
  if (Q.adUser(S.L, sam)) {
    return handleCmdError(S, b, sc, new PSError(`The specified account '${sam}' already exists.`, { cmd: 'New-ADUser', id: 'ADIdentityAlreadyExistsException' }));
  }
  const ouPath = toStr(pget(b, 'Path') || S.L.ad.domain.UsersContainer);
  const dn = `CN=${name},${ouPath}`;
  if (!shouldRun(S, b, sc, dn, 'New-ADUser')) return [];

  const gn = toStr(pget(b, 'GivenName') || name.split(' ')[0]);
  const sn = toStr(pget(b, 'Surname') || name.split(' ').slice(1).join(' '));
  const upn = toStr(pget(b, 'UserPrincipalName') || `${sam}@${PW.UPN_SUFFIX}`);
  const dept = toStr(pget(b, 'Department') || '');
  const title = toStr(pget(b, 'Title') || '');
  const city = toStr(pget(b, 'City') || (dept === 'Logistique' ? 'Lyon' : 'Paris'));
  const mgrRaw = pget(b, 'Manager');
  const mgrObj = mgrRaw ? Q.adUser(S.L, isObj(mgrRaw) ? mgrRaw.SamAccountName : toStr(mgrRaw)) : null;
  const enParam = pget(b, 'Enabled');
  const enabled = enParam !== undefined ? truthy(enParam) : (pget(b, 'AccountPassword') !== undefined);

  const u = {
    sam,
    name,
    displayName: toStr(pget(b, 'DisplayName') || name),
    givenName: gn,
    surname: sn,
    upn,
    mail: toStr(pget(b, 'EmailAddress', 'Mail') || upn),
    department: dept,
    title,
    city,
    office: toStr(pget(b, 'Office') || (city === 'Lyon' ? 'Entrepôt Lyon-Corbas' : 'Siège Paris 11e')),
    company: toStr(pget(b, 'Company') || 'Aurora Sport'),
    manager: mgrObj ? mgrObj.dn : null,
    dn,
    sid: sidOf(S.L.ad.nextRid++),
    guid: gid('adu:' + sam + ':' + S.L.now),
    enabled,
    lockedOut: false,
    passwordNeverExpires: !!pget(b, 'PasswordNeverExpires'),
    passwordExpired: !!pget(b, 'ChangePasswordAtLogon'),
    lastLogon: null,
    pwdLastSet: S.L.now,
    accountExpirationDate: null,
    created: S.L.now,
    description: toStr(pget(b, 'Description') || ''),
    sync: true,
    licenses: ['SPE_E3'],
  };
  S.L.ad.users.push(u);
  PW.syncAdToEntra(S.L);
  PW.evalDynamicGroups(S.L);
  PW.ev(S.L, 'ad-new-user', { sam, dn, department: dept, enabled });
  return pget(b, 'PassThru') ? [mkAdUserObj(u, ['*'])] : [];
});

def('Set-ADUser', { syn: 'Set-ADUser [-Identity] <ADUser> [-Department <String>] [-Title <String>] [-Description <String>] [-City <String>] [-Office <String>] [-Manager <String>] [-Enabled <Bool>] [-PassThru] [-WhatIf]', d: 'Modifie les attributs d\'un utilisateur AD.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key);
    if (!u) { handleCmdError(S, b, sc, new PSError(`Cannot find user '${key}'.`, { cmd: 'Set-ADUser' })); continue; }
    if (!shouldRun(S, b, sc, u.dn, 'Set-ADUser')) continue;
    if (pget(b, 'Department') !== undefined) u.department = toStr(pget(b, 'Department'));
    if (pget(b, 'Title') !== undefined) u.title = toStr(pget(b, 'Title'));
    if (pget(b, 'Description') !== undefined) u.description = toStr(pget(b, 'Description'));
    if (pget(b, 'City') !== undefined) u.city = toStr(pget(b, 'City'));
    if (pget(b, 'Office') !== undefined) u.office = toStr(pget(b, 'Office'));
    if (pget(b, 'DisplayName') !== undefined) u.displayName = toStr(pget(b, 'DisplayName'));
    if (pget(b, 'EmailAddress') !== undefined) u.mail = toStr(pget(b, 'EmailAddress'));
    if (pget(b, 'Enabled') !== undefined) u.enabled = truthy(pget(b, 'Enabled'));
    if (pget(b, 'Manager') !== undefined) {
      const m = Q.adUser(S.L, toStr(pget(b, 'Manager')));
      u.manager = m ? m.dn : null;
    }
    const rep = pget(b, 'Replace');
    if (rep && isObj(rep)) {
      for (const rk of Object.keys(rep)) {
        if (/^department$/i.test(rk)) u.department = toStr(rep[rk]);
        if (/^title$/i.test(rk)) u.title = toStr(rep[rk]);
        if (/^description$/i.test(rk)) u.description = toStr(rep[rk]);
      }
    }
    PW.syncAdToEntra(S.L);
    PW.ev(S.L, 'ad-set-user', { sam: u.sam });
    if (pget(b, 'PassThru')) out.push(mkAdUserObj(u, ['*']));
  }
  return out;
});

def('Remove-ADUser', { syn: 'Remove-ADUser [-Identity] <ADUser> [-Confirm:$false] [-WhatIf]', d: 'Supprime un utilisateur Active Directory.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key);
    if (!u) { handleCmdError(S, b, sc, new PSError(`Cannot find user '${key}'.`, { cmd: 'Remove-ADUser' })); continue; }
    if (!shouldRun(S, b, sc, u.dn, 'Remove-ADUser')) continue;
    S.L.ad.users = S.L.ad.users.filter(x => x !== u);
    S.L.ad.groups.forEach(g => { g.members = g.members.filter(dn => dn !== u.dn); });
  }
  return [];
});

function toggleAdAccount(S, b, input, sc, cmdName, fn) {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  if (!targets.length) throw new PSError('Missing mandatory parameter: Identity.', { cmd: cmdName });
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key) || Q.adComputer(S.L, key);
    if (!u) { handleCmdError(S, b, sc, new PSError(`Cannot find an object with identity: '${key}'.`, { cmd: cmdName })); continue; }
    if (!shouldRun(S, b, sc, u.dn, cmdName)) continue;
    fn(u);
    PW.syncAdToEntra(S.L);
    PW.evalDynamicGroups(S.L);
    PW.ev(S.L, 'ad-account', { cmd: cmdName, sam: u.sam, enabled: u.enabled, lockedOut: !!u.lockedOut });
    if (pget(b, 'PassThru')) out.push(u.dnsHostName ? mkAdComputerObj(u, ['*']) : mkAdUserObj(u, ['*']));
  }
  return out;
}

def('Disable-ADAccount', { syn: 'Disable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Désactive un compte utilisateur ou ordinateur AD.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Disable-ADAccount', u => { u.enabled = false; }));

def('Enable-ADAccount', { syn: 'Enable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Active un compte utilisateur ou ordinateur AD.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Enable-ADAccount', u => { u.enabled = true; }));

def('Unlock-ADAccount', { syn: 'Unlock-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Déverrouille un compte AD verrouillé.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Unlock-ADAccount', u => { u.lockedOut = false; }));

def('Move-ADObject', { syn: 'Move-ADObject [-Identity] <ADObject> -TargetPath <String> [-PassThru] [-WhatIf]', d: 'Déplace un objet Active Directory vers une autre OU.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  const targetPath = toStr(pget(b, 'TargetPath') ?? b.pos[1] ?? '').trim();
  if (!targetPath) throw new PSError('Missing mandatory parameter: TargetPath.', { cmd: 'Move-ADObject' });
  if (!Q.adOU(S.L, targetPath) && !/^CN=(Users|Computers),DC=aurora,DC=local$/i.test(targetPath)) {
    throw new PSError(`Directory object not found: '${targetPath}'.`, { cmd: 'Move-ADObject' });
  }
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.DistinguishedName || t.SamAccountName) : toStr(t);
    const obj = Q.adUser(S.L, key) || Q.adComputer(S.L, key);
    if (!obj) { handleCmdError(S, b, sc, new PSError(`Cannot find object '${key}'.`, { cmd: 'Move-ADObject' })); continue; }
    if (!shouldRun(S, b, sc, obj.dn, `Move-ADObject to ${targetPath}`)) continue;
    const oldDn = obj.dn;
    const cnPart = oldDn.split(',')[0];
    obj.dn = `${cnPart},${targetPath}`;
    // Mettre à jour les références DN dans les groupes et managers
    for (const g of S.L.ad.groups) g.members = g.members.map(m => m.toLowerCase() === oldDn.toLowerCase() ? obj.dn : m);
    for (const u of S.L.ad.users) if (u.manager && u.manager.toLowerCase() === oldDn.toLowerCase()) u.manager = obj.dn;
    PW.syncAdToEntra(S.L);
    PW.ev(S.L, 'ad-move', { sam: obj.sam, from: oldDn, to: obj.dn });
    if (pget(b, 'PassThru')) out.push(obj.dnsHostName ? mkAdComputerObj(obj, ['*']) : mkAdUserObj(obj, ['*']));
  }
  return out;
});

def('Search-ADAccount', { syn: 'Search-ADAccount [-LockedOut] [-AccountInactive] [-AccountExpired] [-AccountDisabled] [-TimeSpan <TimeSpan>] [-DateTime <DateTime>] [-UsersOnly] [-ComputersOnly] [-SearchBase <String>]', d: 'Recherche les comptes AD verrouillés, expirés, désactivés ou inactifs.' }, (S, b) => {
  const usersOnly = !!pget(b, 'UsersOnly');
  const compsOnly = !!pget(b, 'ComputersOnly');
  const sb = pget(b, 'SearchBase') ? toStr(pget(b, 'SearchBase')).toLowerCase() : null;
  let pool = [];
  if (!compsOnly) pool.push(...S.L.ad.users.map(u => ({ kind: 'user', o: u })));
  if (!usersOnly) pool.push(...S.L.ad.computers.map(c => ({ kind: 'computer', o: c })));
  if (sb) pool = pool.filter(x => x.o.dn.toLowerCase().endsWith(sb));

  if (pget(b, 'LockedOut')) pool = pool.filter(x => !!x.o.lockedOut);
  if (pget(b, 'AccountDisabled')) pool = pool.filter(x => !x.o.enabled);
  if (pget(b, 'AccountExpired')) pool = pool.filter(x => x.o.accountExpirationDate && x.o.accountExpirationDate < S.L.now);
  if (pget(b, 'AccountInactive')) {
    const cutoff = pget(b, 'DateTime') ? toDate(pget(b, 'DateTime')).getTime()
                 : (S.L.now - parseTimeSpanArg(pget(b, 'TimeSpan') || '90.00:00:00'));
    pool = pool.filter(x => !x.o.lastLogon || x.o.lastLogon < cutoff);
  }
  PW.ev(S.L, 'ad-search', { count: pool.length });
  return pool.map(x => x.kind === 'computer' ? mkAdComputerObj(x.o, ['LastLogonDate', 'OperatingSystem', 'IPv4Address']) : mkAdUserObj(x.o, ['LastLogonDate', 'LockedOut', 'Department', 'AccountExpirationDate']));
});

def('Get-ADGroup', { syn: 'Get-ADGroup [-Identity <String> | -Filter <String>] [-Properties <String[]>]', d: 'Récupère un ou plusieurs groupes Active Directory.' }, (S, b, input, sc) => {
  const id = pget(b, 'Identity') ?? (!pget(b, 'Filter') ? b.pos[0] : undefined);
  const filter = pget(b, 'Filter');
  const props = propList(pget(b, 'Properties')) || [];
  if (id !== undefined) {
    const g = Q.adGroup(S.L, isObj(id) ? id.SamAccountName : toStr(id));
    if (!g) return handleCmdError(S, b, sc, new PSError(`Cannot find group '${id}'.`, { cmd: 'Get-ADGroup' }));
    return [mkAdGroupObj(g, props)];
  }
  const all = S.L.ad.groups.map(g => mkAdGroupObj(g, ['*']));
  return S.L.ad.groups.filter((g, i) => filter ? evalAdFilter(S, sc, filter, all[i]) : true).map(g => mkAdGroupObj(g, props));
});

def('New-ADGroup', { syn: 'New-ADGroup [-Name] <String> [-GroupScope <Global|Universal|DomainLocal>] [-GroupCategory <Security|Distribution>] [-Path <String>] [-Description <String>] [-PassThru]', d: 'Crée un groupe Active Directory.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  const sam = toStr(pget(b, 'SamAccountName') || name);
  if (!name) throw new PSError('Missing mandatory parameter: Name.', { cmd: 'New-ADGroup' });
  if (Q.adGroup(S.L, sam)) throw new PSError(`The group '${sam}' already exists.`, { cmd: 'New-ADGroup' });
  const path = toStr(pget(b, 'Path') || 'OU=Groupes,OU=Aurora,DC=aurora,DC=local');
  const dn = `CN=${name},${path}`;
  if (!shouldRun(S, b, sc, dn, 'New-ADGroup')) return [];
  const g = {
    sam, name, dn, sid: sidOf(S.L.ad.nextRid++), guid: gid('adg:' + sam),
    groupScope: toStr(pget(b, 'GroupScope') || 'Global'),
    groupCategory: toStr(pget(b, 'GroupCategory') || 'Security'),
    description: toStr(pget(b, 'Description') || ''),
    members: [],
  };
  S.L.ad.groups.push(g);
  return pget(b, 'PassThru') ? [mkAdGroupObj(g, ['*'])] : [];
});

def('Get-ADGroupMember', { syn: 'Get-ADGroupMember [-Identity] <ADGroup> [-Recursive]', d: 'Liste les membres d\'un groupe Active Directory.' }, (S, b) => {
  const id = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(id) ? id.SamAccountName : toStr(id));
  if (!g) throw new PSError(`Cannot find an object with identity: '${id}'.`, { cmd: 'Get-ADGroupMember' });
  return g.members.map(dn => {
    const o = Q.adObjectByDn(S.L, dn);
    if (!o) return null;
    const cls = o.dnsHostName ? 'computer' : o.groupScope ? 'group' : 'user';
    return T('ADPrincipal', {
      DistinguishedName: o.dn,
      Name: o.name,
      objectClass: cls,
      objectGUID: o.guid,
      SamAccountName: o.sam,
      SID: o.sid,
    });
  }).filter(Boolean);
});

def('Add-ADGroupMember', { syn: 'Add-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-PassThru] [-WhatIf]', d: 'Ajoute des membres à un groupe Active Directory.' }, (S, b, input, sc) => {
  const gidArg = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(gidArg) ? gidArg.SamAccountName : toStr(gidArg));
  if (!g) throw new PSError(`Cannot find group '${gidArg}'.`, { cmd: 'Add-ADGroupMember' });
  const members = flat1(pget(b, 'Members') ?? b.pos[1] ?? (input || [])).filter(Boolean);
  if (!members.length) throw new PSError('Missing mandatory parameter: Members.', { cmd: 'Add-ADGroupMember' });
  if (!shouldRun(S, b, sc, g.dn, 'Add-ADGroupMember')) return [];
  for (const m of members) {
    const key = isObj(m) ? (m.SamAccountName || m.DistinguishedName) : toStr(m);
    const obj = Q.adUser(S.L, key) || Q.adComputer(S.L, key) || Q.adGroup(S.L, key);
    if (!obj) { handleCmdError(S, b, sc, new PSError(`Cannot find principal '${key}'.`, { cmd: 'Add-ADGroupMember' })); continue; }
    if (!g.members.some(dn => dn.toLowerCase() === obj.dn.toLowerCase())) g.members.push(obj.dn);
    PW.ev(S.L, 'ad-group-add', { group: g.sam, member: obj.sam });
  }
  return pget(b, 'PassThru') ? [mkAdGroupObj(g, ['*'])] : [];
});

def('Remove-ADGroupMember', { syn: 'Remove-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-Confirm:$false] [-WhatIf]', d: 'Retire des membres d\'un groupe Active Directory.' }, (S, b, input, sc) => {
  const gidArg = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(gidArg) ? gidArg.SamAccountName : toStr(gidArg));
  if (!g) throw new PSError(`Cannot find group '${gidArg}'.`, { cmd: 'Remove-ADGroupMember' });
  const members = flat1(pget(b, 'Members') ?? b.pos[1] ?? (input || [])).filter(Boolean);
  if (!shouldRun(S, b, sc, g.dn, 'Remove-ADGroupMember')) return [];
  for (const m of members) {
    const key = isObj(m) ? (m.SamAccountName || m.DistinguishedName) : toStr(m);
    const obj = Q.adUser(S.L, key) || Q.adComputer(S.L, key) || Q.adGroup(S.L, key);
    if (obj) g.members = g.members.filter(dn => dn.toLowerCase() !== obj.dn.toLowerCase());
  }
  return [];
});

def('Get-ADComputer', { syn: 'Get-ADComputer [-Identity <String> | -Filter <String>] [-SearchBase <String>] [-Properties <String[]>]', d: 'Récupère les ordinateurs joints au domaine AD.' }, (S, b, input, sc) => {
  const id = pget(b, 'Identity') ?? (!pget(b, 'Filter') ? b.pos[0] : undefined);
  const filter = pget(b, 'Filter');
  const sb = pget(b, 'SearchBase');
  const props = propList(pget(b, 'Properties')) || [];
  if (id !== undefined) {
    const c = Q.adComputer(S.L, isObj(id) ? id.Name : toStr(id));
    if (!c) return handleCmdError(S, b, sc, new PSError(`Cannot find computer '${id}'.`, { cmd: 'Get-ADComputer' }));
    return [mkAdComputerObj(c, props)];
  }
  let list = S.L.ad.computers.slice();
  if (sb) list = list.filter(c => c.dn.toLowerCase().endsWith(toStr(sb).toLowerCase()));
  const full = list.map(c => mkAdComputerObj(c, ['*']));
  return list.filter((_, i) => filter ? evalAdFilter(S, sc, filter, full[i]) : true).map(c => mkAdComputerObj(c, props));
});

def('Get-ADOrganizationalUnit', { syn: 'Get-ADOrganizationalUnit -Filter <String> [-SearchBase <String>]', d: 'Liste les Unités d\'Organisation Active Directory.' }, (S, b) => {
  const sb = pget(b, 'SearchBase');
  let list = S.L.ad.ous.slice();
  if (sb) list = list.filter(o => o.dn.toLowerCase().endsWith(toStr(sb).toLowerCase()));
  return list.map(o => T('ADOrganizationalUnit', { Name: o.name, DistinguishedName: o.dn, ObjectClass: 'organizationalUnit', ObjectGUID: o.guid }));
});

def('New-ADOrganizationalUnit', { syn: 'New-ADOrganizationalUnit [-Name] <String> [-Path <String>] [-Description <String>] [-PassThru]', d: 'Crée une nouvelle Unité d\'Organisation.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  const path = toStr(pget(b, 'Path') || PW.DOMAIN_DN);
  const dn = `OU=${name},${path}`;
  if (Q.adOU(S.L, dn)) return [];
  if (!shouldRun(S, b, sc, dn, 'New-ADOrganizationalUnit')) return [];
  const ou = { dn, name, description: toStr(pget(b, 'Description') || ''), guid: gid('ou:' + dn), protectedFromAccidentalDeletion: true };
  S.L.ad.ous.push(ou);
  return pget(b, 'PassThru') ? [T('ADOrganizationalUnit', { Name: ou.name, DistinguishedName: ou.dn, ObjectClass: 'organizationalUnit', ObjectGUID: ou.guid })] : [];
});

// ---------------- 8. Microsoft Graph PowerShell SDK (Entra ID)
const MG_SCOPES = {
  userR: ['User.Read.All', 'User.ReadWrite.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  userW: ['User.ReadWrite.All', 'Directory.ReadWrite.All'],
  groupR: ['Group.Read.All', 'Group.ReadWrite.All', 'GroupMember.Read.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  groupW: ['Group.ReadWrite.All', 'Directory.ReadWrite.All'],
  memberW: ['GroupMember.ReadWrite.All', 'Group.ReadWrite.All', 'Directory.ReadWrite.All'],
  orgR: ['Organization.Read.All', 'Directory.Read.All', 'User.Read.All', 'User.Read'],
  devR: ['Device.Read.All', 'Directory.Read.All', 'Directory.ReadWrite.All'],
  appR: ['Application.Read.All', 'Application.ReadWrite.All', 'Directory.Read.All'],
  auditR: ['AuditLog.Read.All', 'Directory.Read.All'],
};

function needGraph(S, cmd, allowedScopes) {
  if (!S.L.graph.connected) {
    throw graphErr(cmd, 'Authentication needed. Please call Connect-MgGraph.', null, 'AuthenticationNeeded');
  }
  const has = S.L.graph.scopes.some(s => allowedScopes.some(a => a.toLowerCase() === s.toLowerCase()));
  if (!has) {
    throw graphErr(cmd, `Insufficient privileges to complete the operation. Required scopes: ${allowedScopes.slice(0, 2).join(' or ')}.`, '403 (Forbidden)', 'Authorization_RequestDenied');
  }
}

function pageGraph(b, list, defTop = 100) {
  if (pget(b, 'Top') != null) return list.slice(0, Number(pget(b, 'Top')));
  if (pget(b, 'All')) return list;
  return list.slice(0, defTop);
}

def('Connect-MgGraph', { syn: 'Connect-MgGraph [-Scopes <String[]>] [-TenantId <String>] [-NoWelcome]', d: 'Authentifie la session PowerShell auprès de Microsoft Graph avec les Scopes demandés.' }, (S, b) => {
  const rawScopes = propList(pget(b, 'Scopes')) || ['User.Read'];
  const bad = rawScopes.find(x => !/^[A-Za-z]+(\.[A-Za-z]+)+$|^(openid|profile|email|offline_access)$/i.test(toStr(x)));
  if (bad) throw new PSError(`AADSTS70011: The provided value for input parameter 'scope' is not valid: '${bad}'.`, { cmd: 'Connect-MgGraph' });
  for (const s of rawScopes.map(toStr)) {
    if (!S.L.graph.scopes.some(x => x.toLowerCase() === s.toLowerCase())) S.L.graph.scopes.push(s);
  }
  S.L.graph.connected = true;
  S.L.graph.account = `quentin.lemaire@${PW.UPN_SUFFIX}`;
  PW.ev(S.L, 'mg-connect', { scopes: S.L.graph.scopes.slice() });
  if (pget(b, 'NoWelcome')) return [];
  return [fmtObj(`Welcome to Microsoft Graph!\n\nConnected via delegated access using ${S.L.graph.clientId}\nAccount: ${S.L.graph.account} | TenantId: ${S.L.entra.tenantId}\nScopes: ${S.L.graph.scopes.join(', ')}\n`)];
});

def('Disconnect-MgGraph', { syn: 'Disconnect-MgGraph', d: 'Ferme la session Microsoft Graph active.' }, (S) => {
  S.L.graph.connected = false;
  S.L.graph.scopes = [];
  return [];
});

def('Get-MgContext', { syn: 'Get-MgContext', d: 'Affiche le contexte d\'authentification Microsoft Graph actif.' }, (S) => {
  if (!S.L.graph.connected) return [];
  return [T('AuthContext', {
    ClientId: S.L.graph.clientId,
    TenantId: S.L.entra.tenantId,
    Scopes: S.L.graph.scopes.slice(),
    AuthType: S.L.graph.authType,
    TokenCredentialType: 'InteractiveBrowser',
    Account: S.L.graph.account,
    AppName: S.L.graph.appName,
    ContextScope: 'Process',
    PSHostVersion: '7.5.4',
    Environment: 'Global',
  })];
});

def('Get-MgOrganization', { syn: 'Get-MgOrganization', d: 'Informations générales sur le tenant Entra ID.' }, (S) => {
  needGraph(S, 'Get-MgOrganization_List', MG_SCOPES.orgR);
  return [T('MicrosoftGraphOrganization', {
    Id: S.L.entra.tenantId,
    DisplayName: S.L.entra.displayName,
    VerifiedDomains: [S.L.entra.defaultDomain, S.L.entra.initialDomain],
    OnPremisesSyncEnabled: true,
    OnPremisesLastSyncDateTime: new Date(S.L.entra.lastSync),
  })];
});

def('Get-MgSubscribedSku', { syn: 'Get-MgSubscribedSku', d: 'Liste les abonnements de licences Microsoft 365 / Entra du tenant.' }, (S) => {
  needGraph(S, 'Get-MgSubscribedSku_List', MG_SCOPES.orgR);
  return S.L.entra.skus.map(s => {
    const consumed = S.L.entra.users.filter(u => !u.deleted && (u.licenses || []).some(l => l === s.skuPartNumber || l === s.skuId)).length;
    return T('MicrosoftGraphSubscribedSku', {
      SkuPartNumber: s.skuPartNumber,
      SkuId: s.skuId,
      ConsumedUnits: consumed,
      PrepaidUnits: T('MicrosoftGraphLicenseUnitsDetail', { Enabled: s.total, Suspended: 0, Warning: 0 }),
      CapabilityStatus: 'Enabled',
    });
  });
});

def('Get-MgUser', { syn: 'Get-MgUser [-UserId <String>] [-Filter <String>] [-All] [-Top <Int32>] [-Property <String[]>] [-ConsistencyLevel <String>] [-CountVariable <String>]', d: 'Récupère un ou plusieurs utilisateurs Entra ID via Graph.' }, (S, b, input, sc) => {
  const uid = pget(b, 'UserId') ?? (b.pos.length ? b.pos[0] : undefined);
  const cmd = uid ? 'Get-MgUser_Get' : 'Get-MgUser_List';
  needGraph(S, cmd, MG_SCOPES.userR);
  const props = propList(pget(b, 'Property'));
  if (props && props.includes('*')) throw graphErr(cmd, "Invalid $select properties: '*' is not supported by Microsoft Graph v1.0.", '400 (BadRequest)', 'Request_BadRequest');
  if (props && props.some(p => /^signinactivity$/i.test(p))) needGraph(S, cmd, MG_SCOPES.auditR);

  if (uid !== undefined) {
    const u = Q.mgUser(S.L, isObj(uid) ? uid.Id : toStr(uid));
    if (!u) throw graphErr(cmd, `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
    return [mkMgUserObj(u, props)];
  }
  let list = S.L.entra.users.filter(u => !u.deleted);
  const f = pget(b, 'Filter');
  if (f) {
    let ast;
    try { ast = PW.odata.parseOData(toStr(f)); }
    catch (e) { throw graphErr(cmd, e.message, '400 (BadRequest)', 'Request_BadRequest'); }
    if (PW.odata.isAdvancedOData(ast) && !/eventual/i.test(toStr(pget(b, 'ConsistencyLevel') || ''))) {
      throw graphErr(cmd, "Unsupported Query. Advanced query operators (ne, not, endsWith, $count, null comparisons) require -ConsistencyLevel eventual and -CountVariable.", '400 (BadRequest)', 'Request_UnsupportedQuery');
    }
    list = list.filter(u => PW.odata.evalOData(ast, field => {
      const fl = field.toLowerCase();
      const map = {
        id: u.id, displayname: u.displayName, userprincipalname: u.upn, mail: u.mail,
        department: u.department, jobtitle: u.jobTitle, city: u.city, country: u.country,
        usagelocation: u.usageLocation || null, accountenabled: u.enabled, usertype: u.userType,
        onpremisessyncenabled: u.onPremSync ? true : null,
        assignedlicenses: (u.licenses || []).map(l => ({ skuId: l === 'SPE_E3' ? PW.SKU_E3 : l === 'SPE_F1' ? PW.SKU_F3 : l })),
        'signinactivity/lastsignindatetime': u.lastSignIn ? new Date(u.lastSignIn) : null,
      };
      return map[fl];
    }));
    PW.ev(S.L, 'mg-filter', { cmd: 'Get-MgUser', filter: toStr(f) });
  }
  const cv = pget(b, 'CountVariable');
  if (cv) sc.set(toStr(cv).replace(/^\$/, ''), list.length);
  return pageGraph(b, list).map(u => mkMgUserObj(u, props));
});

def('New-MgUser', { syn: 'New-MgUser -DisplayName <String> -UserPrincipalName <String> -MailNickname <String> -AccountEnabled[:$true] -PasswordProfile <Hashtable> [-Department <String>] [-JobTitle <String>] [-UsageLocation <String>]', d: 'Crée un utilisateur Cloud dans Entra ID.' }, (S, b) => {
  const cmd = 'New-MgUser_CreateExpanded';
  needGraph(S, cmd, MG_SCOPES.userW);
  const dn = toStr(pget(b, 'DisplayName') || '');
  const upn = toStr(pget(b, 'UserPrincipalName') || '');
  const mn = toStr(pget(b, 'MailNickname') || upn.split('@')[0]);
  const pp = pget(b, 'PasswordProfile');
  if (!dn || !upn || !mn || !pp) throw graphErr(cmd, 'Missing mandatory properties on resource User (DisplayName, UserPrincipalName, MailNickname, PasswordProfile).', '400 (BadRequest)', 'Request_BadRequest');
  if (Q.mgUser(S.L, upn)) throw graphErr(cmd, `Another object with the same value for property userPrincipalName (${upn}) already exists.`, '400 (BadRequest)', 'Request_BadRequest');
  const u = {
    id: gid('mgu:' + upn + ':' + S.L.now),
    displayName: dn,
    givenName: toStr(pget(b, 'GivenName') || dn.split(' ')[0]),
    surname: toStr(pget(b, 'Surname') || dn.split(' ').slice(1).join(' ')),
    upn,
    mail: upn,
    mailNickname: mn,
    jobTitle: toStr(pget(b, 'JobTitle') || ''),
    department: toStr(pget(b, 'Department') || ''),
    office: toStr(pget(b, 'OfficeLocation') || 'Paris'),
    city: toStr(pget(b, 'City') || 'Paris'),
    country: 'France',
    usageLocation: toStr(pget(b, 'UsageLocation') || ''),
    enabled: pget(b, 'AccountEnabled') !== undefined ? truthy(pget(b, 'AccountEnabled')) : true,
    userType: 'Member',
    onPremSync: false,
    created: S.L.now,
    lastSignIn: null,
    licenses: [],
  };
  S.L.entra.users.push(u);
  PW.evalDynamicGroups(S.L);
  PW.ev(S.L, 'mg-new-user', { upn, department: u.department });
  return [mkMgUserObj(u)];
});

def('Update-MgUser', { syn: 'Update-MgUser -UserId <String> [-UsageLocation <String>] [-Department <String>] [-JobTitle <String>] [-AccountEnabled[:$false]] [-WhatIf]', d: 'Modifie les propriétés d\'un utilisateur Entra ID.' }, (S, b, input, sc) => {
  const cmd = 'Update-MgUser_UpdateExpanded';
  needGraph(S, cmd, MG_SCOPES.userW);
  const targets = flat1(pget(b, 'UserId') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  if (!targets.length) throw new PSError('Missing mandatory parameter: UserId.', { cmd: 'Update-MgUser' });
  for (const t of targets) {
    const key = isObj(t) ? (t.Id || t.UserPrincipalName) : toStr(t);
    const u = Q.mgUser(S.L, key);
    if (!u) throw graphErr(cmd, `Resource '${key}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
    if (!shouldRun(S, b, sc, u.upn, 'Update-MgUser')) continue;
    if (pget(b, 'UsageLocation') !== undefined) u.usageLocation = toStr(pget(b, 'UsageLocation')).toUpperCase();
    if (pget(b, 'Department') !== undefined) u.department = toStr(pget(b, 'Department'));
    if (pget(b, 'JobTitle') !== undefined) u.jobTitle = toStr(pget(b, 'JobTitle'));
    if (pget(b, 'DisplayName') !== undefined) u.displayName = toStr(pget(b, 'DisplayName'));
    if (pget(b, 'OfficeLocation') !== undefined) u.office = toStr(pget(b, 'OfficeLocation'));
    if (pget(b, 'City') !== undefined) u.city = toStr(pget(b, 'City'));
    if (pget(b, 'AccountEnabled') !== undefined) u.enabled = truthy(pget(b, 'AccountEnabled'));
    PW.ev(S.L, 'mg-update-user', { upn: u.upn, usageLocation: u.usageLocation, enabled: u.enabled });
  }
  PW.evalDynamicGroups(S.L);
  return [];
});

def('Remove-MgUser', { syn: 'Remove-MgUser -UserId <String>', d: 'Supprime un utilisateur Entra ID.' }, (S, b, input, sc) => {
  const cmd = 'Remove-MgUser_Delete';
  needGraph(S, cmd, MG_SCOPES.userW);
  const uid = pget(b, 'UserId') ?? b.pos[0];
  const u = Q.mgUser(S.L, isObj(uid) ? uid.Id : toStr(uid));
  if (!u) throw graphErr(cmd, `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
  if (!shouldRun(S, b, sc, u.upn, 'Remove-MgUser')) return [];
  u.deleted = true;
  PW.evalDynamicGroups(S.L);
  return [];
});

def('Set-MgUserLicense', { syn: 'Set-MgUserLicense -UserId <String> -AddLicenses <Hashtable[]> -RemoveLicenses <String[]> [-WhatIf]', d: 'Attribue ou retire des licences Microsoft 365 sur un compte Entra ID.' }, (S, b, input, sc) => {
  const cmd = 'Set-MgUserLicense_AssignExpanded';
  needGraph(S, cmd, MG_SCOPES.userW);
  const uid = pget(b, 'UserId') ?? b.pos[0] ?? (input && input[0]);
  const u = Q.mgUser(S.L, isObj(uid) ? (uid.Id || uid.UserPrincipalName) : toStr(uid));
  if (!u) throw graphErr(cmd, `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
  if (!u.usageLocation) {
    throw graphErr(cmd, 'License assignment cannot be done for user with invalid or missing usageLocation.', '400 (BadRequest)', 'Request_BadRequest');
  }
  if (!shouldRun(S, b, sc, u.upn, 'Set-MgUserLicense')) return [];
  const addList = flat1(pget(b, 'AddLicenses') ?? []);
  const remList = flat1(pget(b, 'RemoveLicenses') ?? []);
  u.licenses = u.licenses || [];
  for (const item of addList) {
    if (!item) continue;
    const skuId = isObj(item) ? toStr(getProp(item, 'SkuId')) : toStr(item);
    const skuDef = S.L.entra.skus.find(s => s.skuId.toLowerCase() === skuId.toLowerCase() || s.skuPartNumber.toLowerCase() === skuId.toLowerCase());
    if (!skuDef) throw graphErr(cmd, `SkuId '${skuId}' is not valid in this tenant.`, '400 (BadRequest)', 'Request_BadRequest');
    if (!u.licenses.includes(skuDef.skuPartNumber) && !u.licenses.includes(skuDef.skuId)) {
      u.licenses.push(skuDef.skuPartNumber);
    }
  }
  for (const rem of remList) {
    if (!rem) continue;
    const rStr = toStr(rem).toLowerCase();
    const skuDef = S.L.entra.skus.find(s => s.skuId.toLowerCase() === rStr || s.skuPartNumber.toLowerCase() === rStr);
    u.licenses = u.licenses.filter(l => l.toLowerCase() !== rStr && (!skuDef || l.toLowerCase() !== skuDef.skuPartNumber.toLowerCase()));
  }
  PW.ev(S.L, 'mg-license', { upn: u.upn, licenses: u.licenses.slice() });
  return [mkMgUserObj(u, ['Id', 'DisplayName', 'UserPrincipalName', 'UsageLocation', 'AssignedLicenses'])];
});

def('Get-MgUserLicenseDetail', { syn: 'Get-MgUserLicenseDetail -UserId <String>', d: 'Détail des licences attribuées à un utilisateur Entra.' }, (S, b) => {
  needGraph(S, 'Get-MgUserLicenseDetail_List', MG_SCOPES.userR);
  const uid = pget(b, 'UserId') ?? b.pos[0];
  const u = Q.mgUser(S.L, isObj(uid) ? uid.Id : toStr(uid));
  if (!u) throw graphErr('Get-MgUserLicenseDetail_List', `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
  return (u.licenses || []).map(l => {
    const s = S.L.entra.skus.find(x => x.skuPartNumber === l || x.skuId === l) || { skuId: l, skuPartNumber: l };
    return T('PSCustomObject', { Id: gid('lic:' + u.id + ':' + s.skuId), SkuId: s.skuId, SkuPartNumber: s.skuPartNumber });
  });
});

def('Revoke-MgUserSignInSession', { syn: 'Revoke-MgUserSignInSession -UserId <String>', d: 'Révoque immédiatement les jetons d\'actualisation d\'un utilisateur.' }, (S, b) => {
  needGraph(S, 'Revoke-MgUserSignInSession_Revoke', MG_SCOPES.userW);
  const uid = pget(b, 'UserId') ?? b.pos[0];
  const u = Q.mgUser(S.L, isObj(uid) ? uid.Id : toStr(uid));
  if (!u) throw graphErr('Revoke-MgUserSignInSession_Revoke', `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
  PW.ev(S.L, 'mg-revoke', { upn: u.upn });
  return [T('PSCustomObject', { Value: true })];
});

def('Get-MgUserMemberOf', { syn: 'Get-MgUserMemberOf -UserId <String> [-All]', d: 'Groupes Entra dont l\'utilisateur est membre.' }, (S, b) => {
  needGraph(S, 'Get-MgUserMemberOf_List', MG_SCOPES.userR);
  const uid = pget(b, 'UserId') ?? b.pos[0];
  const u = Q.mgUser(S.L, isObj(uid) ? uid.Id : toStr(uid));
  if (!u) throw graphErr('Get-MgUserMemberOf_List', `Resource '${uid}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
  return S.L.entra.groups.filter(g => !g.deleted && g.members.includes(u.id)).map(mkMgGroupObj);
});

def('Get-MgGroup', { syn: 'Get-MgGroup [-GroupId <String>] [-Filter <String>] [-All]', d: 'Récupère un ou plusieurs groupes Entra ID.' }, (S, b) => {
  const gidArg = pget(b, 'GroupId') ?? (b.pos.length ? b.pos[0] : undefined);
  const cmd = gidArg ? 'Get-MgGroup_Get' : 'Get-MgGroup_List';
  needGraph(S, cmd, MG_SCOPES.groupR);
  if (gidArg !== undefined) {
    const g = Q.mgGroup(S.L, isObj(gidArg) ? gidArg.Id : toStr(gidArg));
    if (!g) throw graphErr(cmd, `Resource '${gidArg}' does not exist or one of its queried reference-property objects are not present.`, '404 (NotFound)', 'Request_ResourceNotFound');
    return [mkMgGroupObj(g)];
  }
  let list = S.L.entra.groups.filter(g => !g.deleted);
  const f = pget(b, 'Filter');
  if (f) {
    const ast = PW.odata.parseOData(toStr(f));
    list = list.filter(g => PW.odata.evalOData(ast, field => ({
      id: g.id, displayname: g.displayName, mailnickname: g.mailNickname,
      securityenabled: g.securityEnabled, mailenabled: g.mailEnabled, grouptypes: g.groupTypes,
    })[field.toLowerCase()]));
  }
  return pageGraph(b, list).map(mkMgGroupObj);
});

def('New-MgGroup', { syn: 'New-MgGroup -DisplayName <String> -MailEnabled[:$false] -MailNickname <String> -SecurityEnabled[:$true] [-GroupTypes <String[]>] [-MembershipRule <String>] [-MembershipRuleProcessingState <On|Paused>] [-Description <String>]', d: 'Crée un groupe de sécurité ou dynamique dans Entra ID.' }, (S, b, input, sc) => {
  const cmd = 'New-MgGroup_CreateExpanded';
  needGraph(S, cmd, MG_SCOPES.groupW);
  const body = pget(b, 'BodyParameter');
  const getP = k => body && isObj(body) ? (getProp(body, k) ?? pget(b, k)) : pget(b, k);
  const dn = toStr(getP('DisplayName') || '');
  const mn = toStr(getP('MailNickname') || '');
  if (!dn || !mn || getP('MailEnabled') === undefined || getP('SecurityEnabled') === undefined) {
    throw graphErr(cmd, 'Missing mandatory properties on Group (DisplayName, MailNickname, MailEnabled, SecurityEnabled).', '400 (BadRequest)', 'Request_BadRequest');
  }
  if (!shouldRun(S, b, sc, dn, 'New-MgGroup')) return [];
  const gTypes = flat1(getP('GroupTypes') ?? []).map(toStr).filter(Boolean);
  const isDyn = gTypes.some(t => /^dynamicmembership$/i.test(t));
  const rule = getP('MembershipRule') ? toStr(getP('MembershipRule')) : null;
  if (isDyn && !rule) throw graphErr(cmd, 'DynamicMembership group requires a valid MembershipRule.', '400 (BadRequest)', 'Request_BadRequest');
  const g = {
    id: gid('mgg:' + dn + ':' + S.L.now),
    displayName: dn,
    description: toStr(getP('Description') || ''),
    mailNickname: mn,
    mail: truthy(getP('MailEnabled')) ? `${mn}@${PW.UPN_SUFFIX}` : null,
    mailEnabled: truthy(getP('MailEnabled')),
    securityEnabled: truthy(getP('SecurityEnabled')),
    groupTypes: gTypes,
    membershipRule: rule,
    processingState: isDyn ? toStr(getP('MembershipRuleProcessingState') || 'On') : null,
    members: [],
  };
  S.L.entra.groups.push(g);
  PW.evalDynamicGroups(S.L);
  PW.ev(S.L, 'mg-new-group', { displayName: dn, dynamic: isDyn });
  return [mkMgGroupObj(g)];
});

def('Update-MgGroup', { syn: 'Update-MgGroup -GroupId <String> [-MembershipRule <String>] [-MembershipRuleProcessingState <String>] [-Description <String>]', d: 'Modifie un groupe Entra ID.' }, (S, b) => {
  needGraph(S, 'Update-MgGroup_UpdateExpanded', MG_SCOPES.groupW);
  const g = Q.mgGroup(S.L, toStr(pget(b, 'GroupId') ?? b.pos[0]));
  if (!g) throw graphErr('Update-MgGroup_UpdateExpanded', 'Group not found.', '404 (NotFound)', 'Request_ResourceNotFound');
  if (pget(b, 'MembershipRule') !== undefined) g.membershipRule = toStr(pget(b, 'MembershipRule'));
  if (pget(b, 'MembershipRuleProcessingState') !== undefined) g.processingState = toStr(pget(b, 'MembershipRuleProcessingState'));
  if (pget(b, 'Description') !== undefined) g.description = toStr(pget(b, 'Description'));
  if (pget(b, 'DisplayName') !== undefined) g.displayName = toStr(pget(b, 'DisplayName'));
  PW.evalDynamicGroups(S.L);
  return [];
});

def('Remove-MgGroup', { syn: 'Remove-MgGroup -GroupId <String>', d: 'Supprime un groupe Entra ID.' }, (S, b) => {
  needGraph(S, 'Remove-MgGroup_Delete', MG_SCOPES.groupW);
  const g = Q.mgGroup(S.L, toStr(pget(b, 'GroupId') ?? b.pos[0]));
  if (!g) throw graphErr('Remove-MgGroup_Delete', 'Group not found.', '404 (NotFound)', 'Request_ResourceNotFound');
  g.deleted = true;
  return [];
});

def('Get-MgGroupMember', { syn: 'Get-MgGroupMember -GroupId <String> [-All]', d: 'Liste les membres d\'un groupe Entra ID.' }, (S, b) => {
  needGraph(S, 'Get-MgGroupMember_List', MG_SCOPES.groupR);
  const g = Q.mgGroup(S.L, toStr(pget(b, 'GroupId') ?? b.pos[0]));
  if (!g) throw graphErr('Get-MgGroupMember_List', 'Group not found.', '404 (NotFound)', 'Request_ResourceNotFound');
  return g.members.map(id => {
    const o = Q.mgObject(S.L, id);
    const ap = T('Hashtable', o ? { '@odata.type': '#microsoft.graph.user', displayName: o.displayName, userPrincipalName: o.upn, mail: o.mail } : {});
    return T('MicrosoftGraphDirectoryObject', { Id: id, DeletedDateTime: null, AdditionalProperties: ap });
  });
});

def('New-MgGroupMember', { syn: 'New-MgGroupMember -GroupId <String> -DirectoryObjectId <String>', d: 'Ajoute un membre à un groupe attribué Entra ID.' }, (S, b, input) => {
  const cmd = 'New-MgGroupMember_Create';
  needGraph(S, cmd, MG_SCOPES.memberW);
  const g = Q.mgGroup(S.L, toStr(pget(b, 'GroupId')));
  if (!g) throw graphErr(cmd, 'Group not found.', '404 (NotFound)', 'Request_ResourceNotFound');
  if (g.groupTypes.includes('DynamicMembership')) throw graphErr(cmd, 'Cannot modify members of a DynamicMembership group.', '400 (BadRequest)', 'Request_BadRequest');
  const ids = flat1(pget(b, 'DirectoryObjectId') ?? (input || [])).map(x => isObj(x) ? x.Id : toStr(x));
  for (const id of ids) {
    const obj = Q.mgObject(S.L, id) || Q.mgUser(S.L, id);
    if (!obj) throw graphErr(cmd, `DirectoryObject '${id}' not found.`, '404 (NotFound)', 'Request_ResourceNotFound');
    if (!g.members.includes(obj.id)) g.members.push(obj.id);
  }
  return [];
});

def('Remove-MgGroupMemberDirectoryObjectByRef', { syn: 'Remove-MgGroupMemberDirectoryObjectByRef -GroupId <String> -DirectoryObjectId <String>', d: 'Retire un membre d\'un groupe Entra ID.' }, (S, b) => {
  needGraph(S, 'Remove-MgGroupMemberDirectoryObjectByRef_Delete', MG_SCOPES.memberW);
  const g = Q.mgGroup(S.L, toStr(pget(b, 'GroupId')));
  if (!g) throw graphErr('Remove-MgGroupMemberDirectoryObjectByRef_Delete', 'Group not found.', '404 (NotFound)', 'Request_ResourceNotFound');
  const did = toStr(pget(b, 'DirectoryObjectId'));
  g.members = g.members.filter(x => x.toLowerCase() !== did.toLowerCase());
  return [];
});

def('Get-MgDevice', { syn: 'Get-MgDevice [-Filter <String>] [-All]', d: 'Liste les appareils inscrits dans Entra ID.' }, (S, b) => {
  needGraph(S, 'Get-MgDevice_List', MG_SCOPES.devR);
  let list = S.L.entra.devices.slice();
  const f = pget(b, 'Filter');
  if (f) {
    const ast = PW.odata.parseOData(toStr(f));
    list = list.filter(d => PW.odata.evalOData(ast, k => ({
      displayname: d.displayName, operatingsystem: d.os, trusttype: d.trustType,
      iscompliant: d.isCompliant, accountenabled: d.enabled,
    })[k.toLowerCase()]));
  }
  return pageGraph(b, list).map(d => T('MicrosoftGraphDevice', {
    Id: d.id,
    DisplayName: d.displayName,
    OperatingSystem: d.os,
    OperatingSystemVersion: d.osVersion,
    TrustType: d.trustType,
    IsCompliant: d.isCompliant,
    IsManaged: d.isManaged,
    AccountEnabled: d.enabled,
    ApproximateLastSignInDateTime: new Date(d.lastSignIn),
  }));
});

def('Get-MgApplication', { syn: 'Get-MgApplication [-Filter <String>] [-All]', d: 'Liste les inscriptions d\'applications Entra ID (et leurs PasswordCredentials).' }, (S, b) => {
  needGraph(S, 'Get-MgApplication_List', MG_SCOPES.appR);
  return pageGraph(b, S.L.entra.apps).map(a => T('MicrosoftGraphApplication', {
    Id: a.id,
    AppId: a.appId,
    DisplayName: a.displayName,
    SignInAudience: a.signInAudience,
    PasswordCredentials: a.secrets.map(s => T('PSCustomObject', {
      DisplayName: s.displayName,
      Hint: s.hint,
      StartDateTime: new Date(s.startDateTime),
      EndDateTime: new Date(s.endDateTime),
    })),
  }));
});

def('Get-MgAuditLogSignIn', { syn: 'Get-MgAuditLogSignIn [-Filter <String>] [-Top <Int32>] [-All]', d: 'Journaux de connexion Entra ID.' }, (S, b) => {
  needGraph(S, 'Get-MgAuditLogSignIn_List', MG_SCOPES.auditR);
  let list = S.L.entra.signIns.slice();
  const f = pget(b, 'Filter');
  if (f) {
    const ast = PW.odata.parseOData(toStr(f));
    list = list.filter(s => PW.odata.evalOData(ast, k => ({
      userprincipalname: s.upn, appdisplayname: s.app, conditionalaccessstatus: s.caStatus,
      'status/errorcode': s.status, 'location/countryorregion': s.country,
    })[k.toLowerCase()]));
  }
  return pageGraph(b, list, 50).map(s => T('MicrosoftGraphSignIn', {
    Id: s.id,
    CreatedDateTime: new Date(s.time),
    UserDisplayName: s.user,
    UserPrincipalName: s.upn,
    AppDisplayName: s.app,
    IPAddress: s.ip,
    ConditionalAccessStatus: s.caStatus,
    Status: T('PSCustomObject', { ErrorCode: s.status, FailureReason: s.reason || null }),
    Location: T('PSCustomObject', { City: s.city, CountryOrRegion: s.country }),
  }));
});

// ---------------- 9. Tâches planifiées Windows (ScheduledTasks)
def('New-ScheduledTaskAction', { syn: 'New-ScheduledTaskAction -Execute <String> [-Argument <String>] [-WorkingDirectory <String>]', d: 'Définit l\'exécutable et les arguments d\'une tâche planifiée.' }, (S, b) => {
  const exe = toStr(pget(b, 'Execute') ?? b.pos[0] ?? 'pwsh.exe');
  const arg = toStr(pget(b, 'Argument') || '');
  const wd = toStr(pget(b, 'WorkingDirectory') || 'C:\\Scripts');
  return [T('ScheduledTaskAction', { Execute: exe, Arguments: arg, WorkingDirectory: wd })];
});

def('New-ScheduledTaskTrigger', { syn: 'New-ScheduledTaskTrigger [-Daily] [-Weekly] [-Once] [-AtStartup] [-At <String>] [-DaysOfWeek <String[]>]', d: 'Définit le déclencheur horaire d\'une tâche planifiée.' }, (S, b) => {
  const freq = pget(b, 'Daily') ? 'Daily' : pget(b, 'Weekly') ? 'Weekly' : pget(b, 'AtStartup') ? 'AtStartup' : 'Once';
  const atRaw = toStr(pget(b, 'At') || '06:30');
  // Normaliser "6:30am", "06:30", DateTime -> "HH:mm"
  let at = atRaw;
  const hm = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(atRaw);
  if (hm) {
    let hh = Number(hm[1]);
    if (hm[3] && hm[3].toLowerCase() === 'pm' && hh < 12) hh += 12;
    if (hm[3] && hm[3].toLowerCase() === 'am' && hh === 12) hh = 0;
    at = `${pad(hh)}:${hm[2]}`;
  }
  const days = propList(pget(b, 'DaysOfWeek')) || [];
  return [T('ScheduledTaskTrigger', { Frequency: freq, At: at, DaysOfWeek: days, Enabled: true })];
});

def('New-ScheduledTaskPrincipal', { syn: 'New-ScheduledTaskPrincipal [-UserId] <String> [-LogonType <ServiceAccount|S4U|Password|Interactive>] [-RunLevel <Limited|Highest>]', d: 'Définit le compte de sécurité (SYSTEM, gMSA…) exécutant la tâche.' }, (S, b) => {
  const uid = toStr(pget(b, 'UserId') ?? b.pos[0] ?? 'NT AUTHORITY\\SYSTEM');
  const lt = toStr(pget(b, 'LogonType') || 'ServiceAccount');
  const rl = toStr(pget(b, 'RunLevel') || 'Limited');
  return [T('ScheduledTaskPrincipal', { UserId: uid, LogonType: lt, RunLevel: rl })];
});

def('New-ScheduledTaskSettingsSet', { syn: 'New-ScheduledTaskSettingsSet [-AllowStartIfOnBatteries] [-DontStopIfGoingOnBatteries] [-StartWhenAvailable]', d: 'Options d\'exécution de tâche planifiée.' }, () => [T('ScheduledTaskSettings', { Enabled: true, Hidden: false })]);

def('Register-ScheduledTask', { syn: 'Register-ScheduledTask [-TaskName] <String> [-TaskPath <String>] -Action <Object> -Trigger <Object> [-Principal <Object>] [-User <String>] [-Description <String>] [-Force]', d: 'Enregistre une tâche planifiée sur la machine Windows courante.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  if (h.os.platform !== 'Win32NT') throw new PSError('ScheduledTasks module is only available on Windows.', { cmd: 'Register-ScheduledTask' });
  const name = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '').trim();
  if (!name) throw new PSError('Missing mandatory parameter: TaskName.', { cmd: 'Register-ScheduledTask' });
  let tpath = toStr(pget(b, 'TaskPath') || '\\');
  if (!tpath.startsWith('\\')) tpath = '\\' + tpath;
  if (!tpath.endsWith('\\')) tpath += '\\';
  const act = flat1(pget(b, 'Action'))[0];
  const trg = flat1(pget(b, 'Trigger'))[0];
  if (!act || !trg) throw new PSError('Missing mandatory parameters: Action and Trigger.', { cmd: 'Register-ScheduledTask' });
  const prn = pget(b, 'Principal') || {
    UserId: toStr(pget(b, 'User') || 'NT AUTHORITY\\SYSTEM'),
    LogonType: 'ServiceAccount',
    RunLevel: pget(b, 'RunLevel') ? toStr(pget(b, 'RunLevel')) : 'Highest',
  };
  if (!shouldRun(S, b, sc, `${tpath}${name}`, 'Register-ScheduledTask')) return [];
  const existing = h.tasks.findIndex(t => t.TaskName.toLowerCase() === name.toLowerCase() && t.TaskPath.toLowerCase() === tpath.toLowerCase());
  if (existing >= 0 && !pget(b, 'Force')) {
    throw new PSError(`Cannot create a file when that file already exists: '${tpath}${name}' (use -Force to update).`, { cmd: 'Register-ScheduledTask' });
  }
  const task = {
    TaskName: name,
    TaskPath: tpath,
    State: 'Ready',
    Execute: act.Execute,
    Arguments: act.Arguments,
    WorkingDirectory: act.WorkingDirectory || 'C:\\Scripts',
    Trigger: { Frequency: trg.Frequency, At: trg.At, DaysOfWeek: trg.DaysOfWeek || [] },
    Principal: { UserId: prn.UserId, LogonType: prn.LogonType || 'ServiceAccount', RunLevel: prn.RunLevel || 'Limited' },
    LastRunTime: null,
    LastTaskResult: 267011, // SCHED_S_TASK_HAS_NOT_RUN
    NextRunTime: S.L.now + 12 * H,
    Author: 'AURORA\\adm-ql01',
    Description: toStr(pget(b, 'Description') || ''),
  };
  if (existing >= 0) h.tasks[existing] = task;
  else h.tasks.push(task);
  PW.ev(S.L, 'sched-register', { host: S.host, name, path: tpath });
  return [mkTaskObj(task)];
});

function mkTaskObj(t) {
  return T('ScheduledTask', {
    TaskPath: t.TaskPath,
    TaskName: t.TaskName,
    State: t.State,
    Description: t.Description,
    Author: t.Author,
    Actions: [T('ScheduledTaskAction', { Execute: t.Execute, Arguments: t.Arguments })],
    Triggers: [T('ScheduledTaskTrigger', t.Trigger)],
    Principal: T('ScheduledTaskPrincipal', t.Principal),
  });
}

def('Get-ScheduledTask', { syn: 'Get-ScheduledTask [[-TaskName] <String>] [-TaskPath <String>]', d: 'Liste les tâches planifiées enregistrées.' }, (S, b) => {
  const h = hostOf(S);
  const tn = pget(b, 'TaskName') ?? b.pos[0];
  const tp = pget(b, 'TaskPath');
  let list = h.tasks.slice();
  if (tn) {
    const re = new RegExp('^' + toStr(tn).replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(t => re.test(t.TaskName));
  }
  if (tp) {
    const re = new RegExp('^' + toStr(tp).replace(/\\/g, '\\\\').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(t => re.test(t.TaskPath));
  }
  return list.map(mkTaskObj);
});

def('Start-ScheduledTask', { syn: 'Start-ScheduledTask [-TaskName] <String> [-TaskPath <String>]', d: 'Exécute immédiatement une tâche planifiée enregistrée.' }, (S, b) => {
  const h = hostOf(S);
  const tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '');
  const task = h.tasks.find(t => t.TaskName.toLowerCase() === tn.toLowerCase());
  if (!task) throw new PSError(`No MSFT_ScheduledTask objects found with TaskName equal to '${tn}'.`, { cmd: 'Start-ScheduledTask' });
  task.LastRunTime = S.L.now;
  // Si la tâche appelle un script .ps1 existant, on l'exécute réellement dans une session temporaire !
  const fm = /-File\s+(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(task.Arguments || '');
  if (fm && /^(pwsh|powershell)/i.test(task.Execute || '')) {
    const scriptPath = fm[1] || fm[2] || fm[3];
    const txt = fsRead(S.L, S.host, scriptPath, task.WorkingDirectory || S.cwd);
    if (txt != null) {
      checkPolicyForFile(S, normPath(S.L, S.host, scriptPath, S.cwd), txt, 'Start-ScheduledTask');
      const body = parseScript(txt);
      const tScope = new Scope(S, S.rootScope, { PSScriptRoot: PW.fs.parentPath(S.L, S.host, normPath(S.L, S.host, scriptPath, S.cwd)) });
      execScriptBody(tScope, body, { named: {}, pos: [] }, null, baseName(scriptPath));
      task.LastTaskResult = 0;
    } else {
      task.LastTaskResult = 2;
    }
  } else {
    task.LastTaskResult = 0;
  }
  PW.ev(S.L, 'sched-start', { host: S.host, name: task.TaskName, result: task.LastTaskResult });
  return [];
});

def('Get-ScheduledTaskInfo', { syn: 'Get-ScheduledTaskInfo [-TaskName] <String>', d: 'Retourne le dernier code retour (LastTaskResult) et la prochaine exécution d\'une tâche.' }, (S, b) => {
  const h = hostOf(S);
  const tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '');
  const task = h.tasks.find(t => t.TaskName.toLowerCase() === tn.toLowerCase());
  if (!task) throw new PSError(`Task '${tn}' not found.`, { cmd: 'Get-ScheduledTaskInfo' });
  return [T('PSCustomObject', {
    TaskName: task.TaskName,
    TaskPath: task.TaskPath,
    LastRunTime: task.LastRunTime ? new Date(task.LastRunTime) : null,
    LastTaskResult: task.LastTaskResult,
    NextRunTime: new Date(task.NextRunTime),
  })];
});

def('Unregister-ScheduledTask', { syn: 'Unregister-ScheduledTask [-TaskName] <String> [-Confirm:$false]', d: 'Supprime une tâche planifiée.' }, (S, b) => {
  const h = hostOf(S);
  const tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '');
  h.tasks = h.tasks.filter(t => t.TaskName.toLowerCase() !== tn.toLowerCase());
  return [];
});

// ===================================================================== Alias officiels PowerShell 7 + résolution de scripts .ps1
const ALIASES = {
  select: 'select-object',
  where: 'where-object',
  '?': 'where-object',
  '%': 'foreach-object',
  foreach: 'foreach-object',
  sort: 'sort-object',
  group: 'group-object',
  measure: 'measure-object',
  compare: 'compare-object',
  diff: 'compare-object',
  tee: 'tee-object',
  ft: 'format-table',
  fl: 'format-list',
  gcm: 'get-command',
  gm: 'get-member',
  help: 'get-help',
  man: 'get-help',
  gmo: 'get-module',
  ipmo: 'import-module',
  gsv: 'get-service',
  sasv: 'start-service',
  spsv: 'stop-service',
  gps: 'get-process',
  ps: 'get-process',
  gci: 'get-childitem',
  ls: 'get-childitem',
  dir: 'get-childitem',
  gi: 'get-item',
  gc: 'get-content',
  cat: 'get-content',
  type: 'get-content',
  sc: 'set-content',
  ac: 'add-content',
  ni: 'new-item',
  ri: 'remove-item',
  rm: 'remove-item',
  del: 'remove-item',
  cpi: 'copy-item',
  cp: 'copy-item',
  copy: 'copy-item',
  mvi: 'move-item',
  mv: 'move-item',
  move: 'move-item',
  cd: 'set-location',
  sl: 'set-location',
  pwd: 'get-location',
  gl: 'get-location',
  cls: 'clear-host',
  clear: 'clear-host',
  echo: 'write-output',
  write: 'write-output',
  ipcsv: 'import-csv',
  epcsv: 'export-csv',
  icm: 'invoke-command',
  etsn: 'enter-pssession',
  exsn: 'exit-pssession',
  nsn: 'new-pssession',
  gsn: 'get-pssession',
  rsn: 'remove-pssession',
  gcim: 'get-ciminstance',
  h: 'get-history',
  history: 'get-history',
  sleep: 'start-sleep',
};

function checkPolicyForFile(S, fullPath, text, callerCmd) {
  const pol = PW.effectiveExecutionPolicy(S.L, S.host);
  if (pol === 'Bypass' || pol === 'Unrestricted') return;
  if (pol === 'Restricted') {
    throw new PSError(`File ${fullPath} cannot be loaded because running scripts is disabled on this system. For more information, see about_Execution_Policies.`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
  }
  const sig = PW.sig.verifySignature(S.L, text);
  if (pol === 'AllSigned') {
    if (sig.status !== 'Valid') {
      throw new PSError(`File ${fullPath} cannot be loaded. The file ${fullPath} is not digitally signed (Status: ${sig.status}). You cannot run this script on the current system under AllSigned execution policy.`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
  } else if (pol === 'RemoteSigned') {
    const n = fsNode(S.L, S.host, fullPath, S.cwd);
    if (sig.status === 'HashMismatch') {
      throw new PSError(`File ${fullPath} cannot be loaded. The contents of file ${fullPath} might have been tampered with (HashMismatch).`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
    if (n && n.fromInternet && sig.status !== 'Valid') {
      throw new PSError(`File ${fullPath} cannot be loaded. The file was downloaded from the internet and is not digitally signed (RemoteSigned).`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
  }
}

function runCmd(sc, node, input) {
  const S = sc.S;
  let rawName = node.name;
  if (rawName === '__dyn__' && node.dynTarget) {
    rawName = toStr(evArg(sc, node.dynTarget));
  }

  // Restriction JEA si la session courante est sur un endpoint JEA restreint
  if (S.jeaConfig) {
    const check = PW.simulateJeaCheck(S.L, S.host, S.jeaConfig, 'lea.martin', rawName);
    if (!check.ok && check.reason === 'CommandNotVisible') {
      throw new PSError(`The term '${rawName}' is not recognized as the name of a cmdlet, function, script file, or operable program in constrained JEA session '${S.jeaConfig}'.`, { cmd: rawName, id: 'CommandNotFoundException' });
    }
  }

  // Commandes système simples utiles en remoting multi-OS
  if (/^hostname$/i.test(rawName)) return [S.host.toLowerCase()];
  if (/^whoami$/i.test(rawName)) return [isWinHost(S.L, S.host) ? `aurora\\${S.L.me}` : 'quentin'];
  const notFound = name => new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: name, id: 'CommandNotFoundException' });
  if (/^uname$/i.test(rawName)) {
    const h = hostOf(S);
    if (h.os.platform !== 'Unix') throw notFound(rawName);
    return [node.args.length ? `Linux ${S.host.toLowerCase()} ${h.os.version}-amd64 GNU/Linux` : 'Linux'];
  }
  // systemctl (systemd) sur les hôtes Linux : sortie texte et code de sortie dans $LASTEXITCODE
  if (/^systemctl$/i.test(rawName)) {
    const h = hostOf(S);
    if (h.os.platform !== 'Unix') throw notFound(rawName);
    const args = (node.args || []).map(a => a.k === 'param' ? '-' + a.n + (a.v !== undefined ? ':' + toStr(evArg(sc, a.v)) : '') : a.k === 'arg' ? toStr(evArg(sc, a.v)) : '');
    const verb = (args.find(a => !a.startsWith('-')) || '').toLowerCase();
    const units = args.filter(a => !a.startsWith('-')).slice(1).map(u => u.replace(/\.service$/i, ''));
    const quiet = args.includes('--quiet') || args.includes('-q');
    const svc = u => (h.services || []).find(x => x.Name.toLowerCase() === u.toLowerCase());
    let out = [], code = 0;
    if (verb === 'is-active' || verb === 'is-enabled') {
      if (!units.length) { out = ['Too few arguments.']; code = 1; }
      for (const u of units) {
        const x = svc(u);
        const st = verb === 'is-active'
          ? (x ? (x.Status === 'Running' ? 'active' : 'inactive') : 'inactive')
          : (x ? (x.StartType === 'Disabled' ? 'disabled' : 'enabled') : 'not-found');
        if (!/^(active|enabled)$/.test(st)) code = verb === 'is-active' ? 3 : 1;
        if (!quiet) out.push(st);
      }
    } else {
      out = [`Unknown command verb '${verb}'.`]; code = 1;
    }
    PW.ev(S.L, 'native', { host: S.host, cmd: 'systemctl ' + args.join(' '), code });
    S.rootScope.set('LASTEXITCODE', code);
    S.lastOk = code === 0;
    return out;
  }
  if (/^pwsh(\.exe)?$/i.test(rawName)) {
    const b = bindArgs(sc, node);
    const f = pget(b, 'File') ?? b.pos.find(x => /\.ps1$/i.test(toStr(x)));
    if (f) return invokeScriptFile(sc, toStr(f), node, input, false);
    return ['PowerShell 7.5.4'];
  }

  // 1. Fonction utilisateur ou de module importé ?
  const fn = S.funcs[rawName.toLowerCase()];
  if (fn) {
    const extraSw = new Set((fn.body.params || []).filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
    const b = bindArgs(sc, node, extraSw);
    const fnScope = new Scope(S, fn.closure || S.rootScope, {});
    return execScriptBody(fnScope, fn.body, b, input, fn.name);
  }

  // 2. Fichier script .ps1 ?
  if (/\.ps1$/i.test(rawName) || /^[.\\/]|[A-Za-z]:\\/.test(rawName)) {
    const candidate = /\.ps1$/i.test(rawName) ? rawName : rawName + '.ps1';
    if (fsNode(S.L, S.host, candidate, S.cwd)) {
      return invokeScriptFile(sc, candidate, node, input, !!node.dotSource);
    }
  }

  // 3. Cmdlet intégrée ou alias
  const key = ALIASES[rawName.toLowerCase()] || rawName.toLowerCase();
  const c = C[key];
  if (!c) {
    if (/^(exit|logout)$/i.test(rawName)) {
      if (S.remoteStack.length) return C['exit-pssession'].f(S);
      return [fmtObj('[Simulation] La session principale ADM-QL01 reste active.')];
    }
    throw new PSError(`The term '${rawName}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: rawName, id: 'CommandNotFoundException' });
  }
  // Cmdlets propres à Windows : absentes de PowerShell 7 sous Linux (WEB01)
  if (WIN_ONLY.has(key) && !isWinHost(S.L, S.host)) throw notFound(rawName);
  const b = bindArgs(sc, node);
  S.lastOk = true;
  return c.f(S, b, input, sc) || [];
}
const WIN_ONLY = new Set(['get-service', 'start-service', 'stop-service', 'restart-service', 'set-service', 'get-ciminstance', 'get-scheduledtask', 'register-scheduledtask']);

function invokeScriptFile(sc, scriptPath, node, input, dotSource) {
  const S = sc.S;
  const fp = normPath(S.L, S.host, scriptPath, S.cwd);
  const txt = fsRead(S.L, S.host, fp, S.cwd);
  if (txt == null) throw new PSError(`The term '${scriptPath}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`, { cmd: scriptPath, id: 'CommandNotFoundException' });
  checkPolicyForFile(S, fp, txt, scriptPath);
  const body = parseScript(txt);
  const extraSw = new Set((body.params || []).filter(p => p.isSwitch).map(p => p.name.toLowerCase()));
  const b = bindArgs(sc, node, extraSw);
  const dir = PW.fs.parentPath(S.L, S.host, fp);
  const targetScope = dotSource ? sc : new Scope(S, S.rootScope, {});
  targetScope.set('PSScriptRoot', dir, true);
  targetScope.set('PSCommandPath', fp, true);
  PW.ev(S.L, 'run-script', { host: S.host, path: fp, dotSource, whatIf: !!pget(b, 'WhatIf') });
  return execScriptBody(targetScope, body, b, input, baseName(fp));
}

// ===================================================================== formatage d'erreurs & boucle exec(S, line)
function errText(e) {
  if (e && e.parse) {
    const src = (e.src || '').split('\n')[0];
    const pos = Math.max(0, Math.min(e.pos || 0, src.length));
    const len = Math.max(1, Math.min(e.len || 1, src.length - pos || 1));
    return [
      'ParserError:',
      'Line |',
      '   1 |  ' + src,
      '     |  ' + ' '.repeat(pos) + '~'.repeat(len),
      '     | ' + e.message,
    ].join('\n');
  }
  const exType = { RuntimeException: 'RuntimeException', ScriptHalted: 'Exception' };
  const prefix = e && e.cmd ? e.cmd + ': ' : (e && exType[e.id] ? exType[e.id] + ': ' : '');
  const head = prefix + (e && e.message ? e.message : String(e));
  if (e && e.graph && e.status) {
    return [head, '', `Status: ${e.status}`, `ErrorCode: ${e.code}`].join('\n');
  }
  return head;
}

function syncSessionToLab(S) {
  // Persister les variables sérialisables de rootScope dans S.L.psVars pour snapshot/restore & partage console
  const out = {};
  for (const [k, v] of Object.entries(S.rootScope.v)) {
    if (v && v.__sb) continue;
    if (isObj(v) && v.__t === 'PSCmdlet') continue;
    try { JSON.stringify(v); out[k] = v; } catch (e) { /* ignorer objets circulaires */ }
  }
  S.L.psVars = out;
}

function exec(S, line) {
  let src = String(line == null ? '' : line);
  if (S.here) {
    if (src === '#annuler') { delete S.here; return { out: 'Saisie annulée.' }; }
    S.here.lines.push(src);
    if (src.trimEnd() !== S.here.end) return { out: '' };
    src = S.here.lines.join('\n');
    delete S.here;
  } else if (!src.includes('\n') && /(?:^|\s)@['"]$/.test(src)) {
    S.here = { lines: [src], end: src.slice(-1) + '@' };
    return { out: '' };
  }
  if (!src.trim()) return { out: '' };
  S.hist.push(src);
  S.L.psHistory = (S.L.psHistory || []).concat([src]).slice(-250);
  S.clear = false;
  S.sideOut = [];
  S.sideErr = [];

  let ast;
  try {
    ast = parse(src);
  } catch (e) {
    S.errors.push(e);
    S.lastOk = false;
    return { out: errText(e), err: true };
  }

  const outs = [];
  try {
    for (const st of ast) {
      const r = runStatement(S.rootScope, st);
      if (S.sideOut.length) { outs.push(S.sideOut.join('\n')); S.sideOut = []; }
      if (S.sideErr.length) { outs.push(S.sideErr.join('\n')); S.sideErr = []; }
      if (st.k !== 'assign' && st.k !== 'func' && st.k !== 'inc' && r && r.length) {
        const txt = render(r);
        if (txt) outs.push(txt);
      }
    }
    syncSessionToLab(S);
  } catch (e) {
    const pe = e instanceof PSError ? e : new PSError(e && e.message ? e.message : String(e));
    S.errors.push(pe);
    S.lastOk = false;
    if (S.sideOut.length) outs.push(S.sideOut.join('\n'));
    if (S.sideErr.length) outs.push(S.sideErr.join('\n'));
    outs.push(errText(pe));
    syncSessionToLab(S);
    return { out: outs.filter(Boolean).join('\n'), err: true, clear: S.clear || undefined };
  }

  const out = outs.filter(Boolean).join('\n').replace(/\n+$/, '');
  return { out, clear: S.clear || undefined };
}

// ===================================================================== session, prompt, complétion Tab, coloration, topologie SVG
function session(L, routerName) {
  L.R = L.R || {};
  L.R[routerName] = L.R[routerName] || { out: [] };
  if (L._mainSession && routerName === 'ADM-QL01') return L._mainSession;
  const hostKey = Object.keys(L.hosts).find(k => k.toLowerCase() === String(routerName || 'ADM-QL01').toLowerCase()) || 'ADM-QL01';
  const h = L.hosts[hostKey];
  const S = {
    L,
    name: routerName || hostKey,
    host: hostKey,
    cwd: isWinHost(L, hostKey) ? 'C:\\Scripts' : h.home,
    remoteStack: [],
    jeaConfig: null,
    sessions: [],
    nextSessId: 0,
    hist: (L.psHistory || []).slice(),
    errors: [],
    funcs: {},
    userModules: {},
    sideOut: [],
    sideErr: [],
    lastOk: true,
    clear: false,
    noHelpKey: true,
  };
  S.rootScope = new Scope(S, null, Object.assign({}, L.psVars || {}));
  if (hostKey === 'ADM-QL01') L._mainSession = S;
  return S;
}

function prompt(S) {
  if (S.here) return '>> ';
  const prefix = S.remoteStack && S.remoteStack.length ? `[${S.host.toLowerCase()}${S.jeaConfig ? ':' + S.jeaConfig : ''}] ` : '';
  return `${prefix}PS ${S.cwd}> `;
}

function allCommandNames(S) {
  return Object.values(C).map(c => c.name).concat(Object.values((S && S.funcs) || {}).map(f => f.name));
}

function complete(S, line) {
  const m = /(^|[\s|;({])([-$]?[\w.\\/:~-]*)$/.exec(line || '');
  if (!m) return null;
  const frag = m[2];
  const head = line.slice(0, line.length - frag.length);
  let cands = [];
  if (frag.startsWith('$')) {
    const vars = Object.keys(S.rootScope.v).concat(['true', 'false', 'null', 'PSVersionTable', 'HOME', 'PWD', 'Error', 'ErrorActionPreference', '_']);
    cands = Array.from(new Set(vars)).filter(v => v.toLowerCase().startsWith(frag.slice(1).toLowerCase())).map(v => '$' + v);
  } else if (frag.startsWith('-')) {
    const cm = /([A-Za-z]+-[A-Za-z0-9]+)(?![\s\S]*\|)[^|]*$/.exec(head);
    const cmdKey = cm && (ALIASES[cm[1].toLowerCase()] || cm[1].toLowerCase());
    const c = cmdKey && C[cmdKey];
    const doc = cmdKey && DOC_BY_NAME[cmdKey];
    const syn = (doc && doc.syn) || (c && c.help && c.help.syn) || '';
    const params = (syn.match(/-[A-Za-z]+/g) || []).concat(['-ErrorAction', '-WhatIf', '-Verbose']);
    const ops = ['-eq', '-ne', '-gt', '-ge', '-lt', '-le', '-like', '-notlike', '-match', '-and', '-or', '-not', '-contains', '-in'];
    cands = Array.from(new Set(cm ? params : ops)).filter(p => p.toLowerCase().startsWith(frag.toLowerCase()));
  } else if (/^[.\\/~]|[A-Za-z]:\\/i.test(frag)) {
    const sep = isWinHost(S.L, S.host) ? '\\' : '/';
    const idx = Math.max(frag.lastIndexOf('\\'), frag.lastIndexOf('/'));
    const dirPart = idx >= 0 ? frag.slice(0, idx + 1) : '';
    const nameFrag = idx >= 0 ? frag.slice(idx + 1) : frag;
    const list = fsList(S.L, S.host, dirPart || '.', S.cwd, false);
    cands = list.map(n => dirPart + baseName(n.path) + (n.t === 'd' ? sep : '')).filter(p => p.toLowerCase().startsWith((dirPart + nameFrag).toLowerCase()));
  } else {
    cands = allCommandNames(S).concat(Object.keys(ALIASES)).filter(c => c.toLowerCase().startsWith(frag.toLowerCase()));
  }
  if (!cands.length) return null;
  if (cands.length === 1) return head + cands[0] + (frag.startsWith('$') || cands[0].endsWith('\\') || cands[0].endsWith('/') ? '' : ' ');
  let pre = cands[0];
  for (const c of cands) {
    while (pre && !c.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1);
  }
  return pre.length > frag.length ? head + pre : head + cands.sort()[0];
}

function help(S, line) {
  const m = /([A-Za-z]+-[A-Za-z0-9]+)/.exec(line || '');
  if (m) {
    const k = ALIASES[m[1].toLowerCase()] || m[1].toLowerCase();
    const doc = DOC_BY_NAME[k] || (C[k] && { name: C[k].name, syn: C[k].help.syn, desc: C[k].help.d });
    if (doc) return `${doc.name}\n  ${doc.syn}\n  ${doc.desc}`;
  }
  return 'Utilise Get-Help <Cmdlet> -Examples, Get-Command -Noun AD* ou <Cmdlet> | Get-Member.';
}

// Couleurs de $PSStyle (PowerShell 7.2+) : en-têtes de tableau en vert, erreurs en rouge, avertissements en jaune.
// Les en-têtes sont repérés par decorate() avec un espace sans chasse (U+200B) invisible à l'écran.
const HD = '\u200b';
function decorate(out) {
  if (!out || out.indexOf('\n-') < 0 && out.indexOf('\n ') < 0) return out;
  const ls = out.split('\n');
  for (let i = 1; i < ls.length; i++) {
    const d = ls[i], h = ls[i - 1];
    if (!/^[ -]*-[ -]*$/.test(d) || !h.trim() || h.startsWith(HD)) continue;
    // chaque groupe de tirets commence sous un mot de l'en-tête
    let ok = true;
    d.replace(/-+/g, (m, k) => { if (!h[k] || h[k] === ' ') ok = ok && h.slice(k, k + m.length).trim().length > 0; return m; });
    if (ok) { ls[i - 1] = HD + h; ls[i] = HD + d; }
  }
  return ls.join('\n');
}

function classify(line) {
  const t = String(line || '');
  if (t.startsWith(HD)) return 'pshd';
  if (/^(ParserError:|Line \||\s+\d+ \||\s+\||Status: [45]|ErrorCode: |Check the spelling of the name|[A-Za-z][\w.-]+: .*(cannot|failed|not recognized|not found|denied|invalid|missing|insufficient|disabled|tampered|expired|attempted|must|unable|already exists|does not exist|needed|privileges|unsupported|not supported|not valid))/i.test(t)) return 'pserr';
  if (/^(RuntimeException|Exception|\[[\w.-]+\] Connecting to remote server|\[[\w.-]+\] The background process)/.test(t)) return 'pserr';
  if (/^What if: /i.test(t)) return 'chg';
  if (/^WARNING: /i.test(t)) return 'chg';
  if (/^VERBOSE: /i.test(t)) return 'chg';
  if (/^(Welcome to Microsoft Graph!|Signature verified|Valid\b)/i.test(t)) return 'okk';
  if (/^\[Simulation\]/.test(t)) return 'sys';
  return 'pso'; // sortie ordinaire : évite la coloration « diff » par défaut des lignes « -a--- »
}

// Topologie SVG interactive de l'infrastructure hybride Aurora (viewBox="0 0 760 300").
// Classes préfixées (k-*, l-*) : « cloud », « win »… sont déjà stylés par le kit commun.
const TOPO_LEGEND = '<span class="pw-leg"><i class="k-paw"></i>PAW PowerShell 7.5</span><span class="pw-leg"><i class="k-win"></i>WinRM / CIM (5985)</span><span class="pw-leg"><i class="k-ssh"></i>SSH PowerShell 7 (22)</span><span class="pw-leg"><i class="k-cloud"></i>HTTPS Graph REST (443)</span>';

function drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc) {
  if (!svgEl) return;
  const sel = (selectedRouter || 'ADM-QL01').toUpperCase();
  const gOk = L.graph && L.graph.connected;
  const adLocked = L.ad.users.filter(u => u.lockedOut).length;
  const box = (x, y, w, h, title, sub, kind, rAttr) => {
    const active = rAttr && rAttr.toUpperCase() === sel;
    return `<g class="pw-tnode k-${kind} ${active ? 'sel' : ''}" ${rAttr ? `data-r="${esc(rAttr)}" style="cursor:pointer"` : ''}>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>
      <text x="${x + 12}" y="${y + 22}" class="pw-tt">${esc(title)}</text>
      <text x="${x + 12}" y="${y + 39}" class="pw-ts">${esc(sub)}</text>
    </g>`;
  };
  const rKeys = Object.keys((lab && lab.routers) || { 'ADM-QL01': {} });
  const rTag = name => rKeys.find(k => k.toUpperCase() === name.toUpperCase()) || null;
  const down = h => (L.hosts[h] && L.hosts[h].services || []).filter(s => s.StartType === 'Automatic' && s.Status !== 'Running').length;
  const subOf = (h, base) => { const n = down(h); return n ? `${base} · ${n} svc arrêté${n > 1 ? 's' : ''}` : base; };

  svgEl.innerHTML = `
    <g class="pw-tlinks">
      <line x1="192" y1="150" x2="300" y2="50" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="118" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="186" class="l-win"/>
      <line x1="192" y1="150" x2="300" y2="254" class="l-ssh"/>
      <path d="M107 118 V12 H662 V40" fill="none" class="l-cloud ${gOk ? 'on' : ''}"/>
      <line x1="470" y1="50" x2="580" y2="66" class="l-sync"/>
    </g>
    <text x="200" y="104" class="pw-tlbl">WinRM 5985</text>
    <text x="218" y="230" class="pw-tlbl">SSH 22</text>
    <text x="300" y="10" class="pw-tlbl">HTTPS 443 · Microsoft Graph</text>
    <text x="482" y="44" class="pw-tlbl">Entra Connect</text>
    ${box(22, 118, 170, 64, 'ADM-QL01 (PAW)', `pwsh 7.5 · ${PW.effectiveExecutionPolicy(L, 'ADM-QL01')}`, 'paw', rTag('ADM-QL01'))}
    ${box(300, 24, 170, 52, 'SRV-AD01', `DC · ${L.ad.users.length} comptes${adLocked ? ' · ' + adLocked + ' verr.' : ''}`, 'win', rTag('SRV-AD01'))}
    ${box(300, 92, 170, 52, 'SRV-FILE01', subOf('SRV-FILE01', 'Partages SMB'), 'win', rTag('SRV-FILE01'))}
    ${box(300, 160, 170, 52, 'SRV-APP01', subOf('SRV-APP01', 'Billetterie · ERP'), 'win', rTag('SRV-APP01'))}
    ${box(300, 228, 170, 52, 'WEB01', 'Debian 13 · pwsh sur SSH', 'ssh', rTag('WEB01'))}
    ${box(580, 40, 165, 74, 'Entra ID', gOk ? `Graph connecté · ${L.graph.scopes.length} portée${L.graph.scopes.length > 1 ? 's' : ''}` : 'Graph : non connecté', gOk ? 'cloud on' : 'cloud', null)}
    ${box(580, 186, 165, 64, 'Coffres et certificats', `${L.vaults.length} coffre(s) · CodeSigning`, 'sec', null)}
  `;
}

// ===================================================================== API d'inspection pour labs.js & consoles
const api = {
  ev: (L, kind, pred) => PW.hasEv(L, kind, pred),
  seen: (L, key) => !!(L.seen && L.seen[key]),
  file: (L, path, host = 'ADM-QL01') => fsRead(L, host, path, isWinHost(L, host) ? 'C:\\Scripts' : '/home/quentin'),
  exists: (L, path, host = 'ADM-QL01') => !!fsNode(L, host, path, isWinHost(L, host) ? 'C:\\Scripts' : '/home/quentin'),
  csv: (L, path, host = 'ADM-QL01', delim = ',') => {
    const txt = fsRead(L, host, path, 'C:\\Scripts');
    return txt ? parseCsvText(txt, delim) : [];
  },
  sig: (L, path, host = 'ADM-QL01') => {
    const txt = fsRead(L, host, path, 'C:\\Scripts');
    return txt == null ? { status: 'NotFound' } : PW.sig.verifySignature(L, txt);
  },
  execPolicy: (L, host = 'ADM-QL01') => PW.effectiveExecutionPolicy(L, host),
  adUser: (L, id) => Q.adUser(L, id),
  adGroup: (L, id) => Q.adGroup(L, id),
  adGroupHas: (L, groupName, sam) => {
    const g = Q.adGroup(L, groupName), u = Q.adUser(L, sam);
    return !!(g && u && g.members.some(dn => dn.toLowerCase() === u.dn.toLowerCase()));
  },
  mgUser: (L, id) => Q.mgUser(L, id),
  mgGroup: (L, id) => Q.mgGroup(L, id),
  vault: (L, name) => L.vaults.find(v => v.name.toLowerCase() === String(name).toLowerCase()) || null,
  secret: (L, name, vaultName) => {
    const list = vaultName ? L.vaults.filter(v => v.name.toLowerCase() === String(vaultName).toLowerCase()) : L.vaults;
    for (const v of list) {
      const k = Object.keys(v.secrets).find(x => x.toLowerCase() === String(name).toLowerCase());
      if (k) return v.secrets[k];
    }
    return null;
  },
  task: (L, name, host = 'ADM-QL01') => (L.hosts[host] && L.hosts[host].tasks || []).find(t => t.TaskName.toLowerCase() === String(name).toLowerCase()) || null,
  endpoint: (L, name, host = 'SRV-AD01') => (L.hosts[host] && L.hosts[host].remoting.endpoints[name]) || null,
  jeaCheck: (L, host, cfg, userSam, cmd) => PW.simulateJeaCheck(L, host, cfg, userSam, cmd),
  runPs: (L, code, host = 'ADM-QL01') => {
    const S = session(L, host);
    return exec(S, code);
  },
  cloneLab: L => {
    const L2 = PW.buildBase();
    PW.restoreInto(L2, PW.snapshot(L));
    return L2;
  }
};
PW.api = api;
PW.shell = { parse, parseScript, exec, session, prompt, complete, help, classify, render, parseCsvText, C, ALIASES, PSError };

// ===================================================================== Cycle de vie G.ENGINE
function createLab(spec) {
  const L = PW.buildBase();
  Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false });
  if (spec && typeof spec.setup === 'function') spec.setup(L, api);
  L.ev = [];
  L.seen = {};
  L.ui = {};
  L.R = {};
  delete L._mainSession;
  if (spec && typeof spec.after === 'function') spec.after(L, api);
  return L;
}

function restore(spec, snap) {
  const L = PW.buildBase();
  Object.defineProperty(L, 'spec', { value: spec || {}, writable: true, configurable: true, enumerable: false });
  PW.restoreInto(L, snap);
  delete L._mainSession;
  return L;
}

PW.engine = G.ENGINE = {
  createLab,
  api,
  session,
  exec: (S, line) => { const r = exec(S, line); if (r && r.out) r.out = decorate(r.out); return r; },
  prompt,
  complete,
  help,
  classify,
  noHelpKey: true,
  tabInfo: (L, routerName) => {
    const ep = PW.effectiveExecutionPolicy(L, routerName);
    const g = L.graph && L.graph.connected ? ' · MgGraph OK' : '';
    return { ok: true, label: `pwsh 7.5 · ${ep}${g}` };
  },
  termBanner: 'PowerShell 7.5.4\nTab complète, ↑↓ rappelle l’historique, Get-Help <Cmdlet> -Examples montre des exemples.',
  consoles: L => {
    const all = PW.consoleDefs ? PW.consoleDefs(L) : [];
    const want = L && L.spec && Array.isArray(L.spec.consoles) ? L.spec.consoles : null;
    return want ? all.filter(c => want.includes(c.id)) : all;
  },
  drawTopo,
  legend: TOPO_LEGEND,
  snapshot: L => PW.snapshot(L),
  restore,
};

if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
