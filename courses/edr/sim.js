(function (G) {
  'use strict';
  const PW = (G.EDR = G.EDR || {});

  // ===================================================================== utilitaires déterministes
  const MIN = 60000,
    H = 60 * MIN,
    D = 24 * H;
  const T0 = Date.UTC(2026, 11, 15, 8, 30, 0); // Mardi 15 décembre 2026, 09:30 CET

  function hash(s) {
    let h = 2166136261 >>> 0;
    s = String(s == null ? '' : s);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function gid(seed) {
    let h = hash(seed) || 1,
      o = '';
    for (let i = 0; i < 32; i++) {
      h ^= h << 13;
      h >>>= 0;
      h ^= h >>> 17;
      h ^= h << 5;
      h >>>= 0;
      o += (h & 15).toString(16);
    }
    return `${o.slice(0, 8)}-${o.slice(8, 12)}-4${o.slice(13, 16)}-${'89ab'[hash(seed + '!') & 3]}${o.slice(17, 20)}-${o.slice(20, 32)}`;
  }

  function sidOf(rid) {
    return `S-1-5-21-2849104721-1938475610-3746192830-${rid}`;
  }

  function thumbOf(seed) {
    let h = hash('thumb:' + seed) || 17,
      o = '';
    for (let i = 0; i < 40; i++) {
      h ^= h << 13;
      h >>>= 0;
      h ^= h >>> 17;
      h ^= h << 5;
      h >>>= 0;
      o += (h & 15).toString(16).toUpperCase();
    }
    return o;
  }

  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function slug(s) {
    return norm(s)
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '');
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  const pad = (n, w = 2) => String(n).padStart(w, '0');
  function fmtFr(ms) {
    if (!ms) return '—';
    const d = new Date(ms + 3600000); // CET (hiver)
    return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  function fmtIso(ms) {
    return new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
  }

  PW.util = {
    MIN,
    H,
    D,
    T0,
    hash,
    gid,
    sidOf,
    thumbOf,
    norm,
    slug,
    clone,
    pad,
    fmtFr,
    fmtIso,
  };

  // ===================================================================== constantes domaine Aurora
  PW.DOMAIN_DNS = 'aurora.local';
  PW.DOMAIN_NETBIOS = 'AURORA';
  PW.DOMAIN_DN = 'DC=aurora,DC=local';
  PW.UPN_SUFFIX = 'aurora-sport.fr';
  // ===================================================================== chemins Windows & Unix multi-hôtes
  function isWinHost(L, host) {
    const h = L && L.hosts && L.hosts[host];
    return h ? h.os.platform === 'Win32NT' : !/^(web01|mon01|bastion)$/i.test(host);
  }

  function normPath(L, host, p, cwd) {
    const win = isWinHost(L, host);
    let s = String(p == null ? '' : p).trim();
    if (!win) {
      if (!s || s === '.') s = cwd || '/home/quentin';
      if (s === '~' || s.startsWith('~/')) s = '/home/quentin' + s.slice(1);
      s = s.replace(/\\/g, '/');
      if (!s.startsWith('/')) s = (cwd || '/home/quentin').replace(/\/$/, '') + '/' + s;
      const parts = [];
      for (const seg of s.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') parts.pop();
        else parts.push(seg);
      }
      return '/' + parts.join('/');
    }
    const home =
      (L && L.hosts && L.hosts[host] && L.hosts[host].home) || 'C:\\Users\\adm-ql01';
    const base = cwd || home;
    if (!s || s === '.') return base;
    if (s === '~' || s.startsWith('~/') || s.startsWith('~\\')) s = home + s.slice(1);
    s = s.replace(/\//g, '\\');
    let drive = 'C:';
    let rest = s;
    if (/^[A-Za-z]:/.test(s)) {
      drive = s.slice(0, 2).toUpperCase();
      rest = s.slice(2);
      if (!rest.startsWith('\\')) {
        const bRest =
          /^[A-Za-z]:/i.test(base) && base.slice(0, 2).toUpperCase() === drive
            ? base.slice(2)
            : '\\';
        rest = bRest.replace(/\\$/, '') + '\\' + rest;
      }
    } else if (s.startsWith('\\\\')) {
      // UNC path \\SRV-FILE01\IT\... -> mappé proprement
      const clean = s
        .replace(/^\\\\+/, '')
        .split('\\')
        .filter(Boolean);
      return '\\\\' + clean.join('\\');
    } else if (s.startsWith('\\')) {
      drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
    } else {
      drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
      const bRest = base.slice(2) || '\\';
      rest = bRest.replace(/\\$/, '') + '\\' + rest;
    }
    const parts = [];
    for (const seg of rest.split('\\')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return drive + '\\' + parts.join('\\');
  }

  function fsKey(L, host, fullPath) {
    return isWinHost(L, host) ? fullPath.toLowerCase() : fullPath;
  }

  function parentPath(L, host, fullPath) {
    const win = isWinHost(L, host);
    if (!win) {
      if (fullPath === '/') return null;
      const i = fullPath.lastIndexOf('/');
      return i <= 0 ? '/' : fullPath.slice(0, i);
    }
    if (/^[A-Za-z]:\\$/i.test(fullPath)) return null;
    const i = fullPath.lastIndexOf('\\');
    if (i <= 2) return fullPath.slice(0, 2) + '\\';
    return fullPath.slice(0, i);
  }

  function baseName(fullPath) {
    const s = String(fullPath).replace(/[\\/]+$/, '');
    const m = /([^\\/]+)$/.exec(s);
    return m ? m[1] : s;
  }

  function fsNode(L, host, p, cwd) {
    const h = L.hosts[host];
    if (!h) return null;
    const fp = normPath(L, host, p, cwd);
    // Partage UNC \\SRV-FILE01\IT\... redirigé vers SRV-FILE01 C:\Shares\IT\...
    if (fp.startsWith('\\\\')) {
      const segs = fp.slice(2).split('\\');
      const srv = Object.keys(L.hosts).find(
        (k) => k.toLowerCase() === (segs[0] || '').toLowerCase(),
      );
      if (srv && (segs[1] || '').toLowerCase() === 'it') {
        const sub = segs.slice(2).join('\\');
        return fsNode(L, srv, 'C:\\Shares\\IT' + (sub ? '\\' + sub : ''), 'C:\\');
      }
      return null;
    }
    return h.fs[fsKey(L, host, fp)] || null;
  }

  function fsMkdir(L, host, p, cwd) {
    const h = L.hosts[host];
    if (!h) return null;
    const fp = normPath(L, host, p, cwd);
    if (fp.startsWith('\\\\')) {
      const segs = fp.slice(2).split('\\');
      const srv = Object.keys(L.hosts).find(
        (k) => k.toLowerCase() === (segs[0] || '').toLowerCase(),
      );
      if (srv && (segs[1] || '').toLowerCase() === 'it') {
        return fsMkdir(
          L,
          srv,
          'C:\\Shares\\IT' + (segs.length > 2 ? '\\' + segs.slice(2).join('\\') : ''),
          'C:\\',
        );
      }
      return null;
    }
    const par = parentPath(L, host, fp);
    if (par && !fsNode(L, host, par)) fsMkdir(L, host, par);
    const k = fsKey(L, host, fp);
    if (!h.fs[k]) h.fs[k] = { t: 'd', path: fp, mtime: L.now };
    return h.fs[k];
  }

  function fsWrite(L, host, p, content, cwd, meta) {
    const h = L.hosts[host];
    if (!h) return null;
    const fp = normPath(L, host, p, cwd);
    if (fp.startsWith('\\\\')) {
      const segs = fp.slice(2).split('\\');
      const srv = Object.keys(L.hosts).find(
        (k) => k.toLowerCase() === (segs[0] || '').toLowerCase(),
      );
      if (srv && (segs[1] || '').toLowerCase() === 'it') {
        return fsWrite(
          L,
          srv,
          'C:\\Shares\\IT\\' + segs.slice(2).join('\\'),
          content,
          'C:\\',
          meta,
        );
      }
      return null;
    }
    const par = parentPath(L, host, fp);
    if (par) fsMkdir(L, host, par);
    const k = fsKey(L, host, fp);
    const text = String(content == null ? '' : content);
    h.fs[k] = Object.assign(
      { t: 'f', path: fp, c: text, size: text.length, mtime: L.now },
      meta || {},
    );
    return h.fs[k];
  }

  function fsRead(L, host, p, cwd) {
    const n = fsNode(L, host, p, cwd);
    return n && n.t === 'f' ? n.c : null;
  }

  function fsDelete(L, host, p, cwd, recurse) {
    const h = L.hosts[host];
    if (!h) return false;
    const fp = normPath(L, host, p, cwd);
    const k = fsKey(L, host, fp);
    const n = h.fs[k];
    if (!n) return false;
    if (n.t === 'd') {
      const sep = isWinHost(L, host) ? '\\' : '/';
      const pref = k.endsWith(sep) ? k : k + sep;
      const kids = Object.keys(h.fs).filter((x) => x.startsWith(pref));
      if (kids.length && !recurse) return false;
      kids.forEach((x) => delete h.fs[x]);
    }
    delete h.fs[k];
    return true;
  }

  function fsList(L, host, p, cwd, recurse) {
    const h = L.hosts[host];
    if (!h) return [];
    const fp = normPath(L, host, p, cwd);
    if (fp.startsWith('\\\\')) {
      const segs = fp.slice(2).split('\\');
      const srv = Object.keys(L.hosts).find(
        (k) => k.toLowerCase() === (segs[0] || '').toLowerCase(),
      );
      if (srv && (segs[1] || '').toLowerCase() === 'it') {
        const sub = segs.slice(2).join('\\');
        return fsList(
          L,
          srv,
          'C:\\Shares\\IT' + (sub ? '\\' + sub : ''),
          'C:\\',
          recurse,
        );
      }
      return [];
    }
    const k = fsKey(L, host, fp);
    const n = h.fs[k];
    if (!n) return [];
    if (n.t === 'f') return [n];
    const sep = isWinHost(L, host) ? '\\' : '/';
    const pref = k.endsWith(sep) ? k : k + sep;
    const out = [];
    for (const [key, node] of Object.entries(h.fs)) {
      if (!key.startsWith(pref) || key === k) continue;
      const rel = key.slice(pref.length);
      if (!recurse && rel.includes(sep)) continue;
      out.push(node);
    }
    return out.sort((a, b) =>
      a.t === b.t ? a.path.localeCompare(b.path) : a.t === 'd' ? -1 : 1,
    );
  }

  PW.fs = {
    isWinHost,
    normPath,
    fsKey,
    parentPath,
    baseName,
    fsNode,
    fsMkdir,
    fsWrite,
    fsRead,
    fsDelete,
    fsList,
  };

  // ===================================================================== signature Authenticode simulée
  function signBlock(cert, body) {
    const clean = stripSignature(body);
    const sigHash = thumbOf(cert.thumbprint + ':' + clean.trim());
    const b64 = BufferLikeB64(`${cert.thumbprint}:${sigHash}:AURORA-CODESIGN-2026`);
    return (
      clean.replace(/\s*$/, '') +
      `\n\n# SIG # Begin signature block\n# MIIFhwYJKoZIhvcNAQcCoIIFeDCCBXQCAQExDzANBglghkgBZQMEAgEFADB5Bgor\n# CERT:${cert.thumbprint}\n# HASH:${sigHash}\n# ${b64}\n# SIG # End signature block\n`
    );
  }

  function BufferLikeB64(str) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let out = '',
      i = 0;
    while (i < str.length) {
      const a = str.charCodeAt(i++) || 0,
        b = str.charCodeAt(i++) || 0,
        c = str.charCodeAt(i++) || 0;
      const n = (a << 16) | (b << 8) | c;
      out +=
        chars[(n >> 18) & 63] +
        chars[(n >> 12) & 63] +
        chars[(n >> 6) & 63] +
        chars[n & 63];
    }
    return out;
  }

  function stripSignature(text) {
    return String(text || '').replace(
      /\r?\n?# SIG # Begin signature block[\s\S]*?# SIG # End signature block\s*$/m,
      '',
    );
  }

  function verifySignature(L, text) {
    const s = String(text || '');
    const m =
      /# SIG # Begin signature block[\s\S]*?# CERT:([0-9A-F]{40})\r?\n# HASH:([0-9A-F]{40})[\s\S]*?# SIG # End signature block\s*$/m.exec(
        s,
      );
    if (!m)
      return {
        status: 'NotSigned',
        signer: null,
        message: 'The file is not digitally signed.',
      };
    const thumb = m[1],
      savedHash = m[2];
    const cert = (L.certs || []).find((c) => c.thumbprint === thumb);
    if (!cert)
      return {
        status: 'UnknownError',
        signer: null,
        message: 'A certificate chain could not be built to a trusted root authority.',
      };
    if (!cert.eku || !cert.eku.includes('CodeSigning'))
      return {
        status: 'Incompatible',
        signer: cert,
        message: 'The certificate is not valid for the requested usage.',
      };
    if (cert.notAfter < L.now)
      return {
        status: 'UnknownError',
        signer: cert,
        message: 'A required certificate is not within its validity period.',
      };
    const clean = stripSignature(s);
    const actual = thumbOf(cert.thumbprint + ':' + clean.trim());
    if (actual !== savedHash)
      return {
        status: 'HashMismatch',
        signer: cert,
        message:
          'The contents of file might have been changed by an unauthorized user or process, because the hash of the file does not match the hash stored in the digital signature.',
      };
    if (!cert.trustedPublisher)
      return {
        status: 'UnknownError',
        signer: cert,
        message: 'The signer certificate is not in TrustedPublisher.',
      };
    return { status: 'Valid', signer: cert, message: 'Signature verified.' };
  }

  PW.sig = { signBlock, stripSignature, verifySignature };

  // ===================================================================== journal d'événements et aides de requêtes
  function ev(L, kind, data) {
    L.ev = L.ev || [];
    L.ev.push(Object.assign({ k: kind, t: L.now }, data || {}));
    if (L.ev.length > 600) L.ev.splice(0, L.ev.length - 600);
  }

  function hasEv(L, kind, pred) {
    return (L.ev || []).some((e) => e.k === kind && (!pred || pred(e)));
  }

  PW.ev = ev;
  PW.hasEv = hasEv;

  // Analyse syntaxique du langage de requête PowerShell, commune à Uptime.
  // ===================================================================== erreurs et signaux de flux
  class PSError extends Error {
    constructor(msg, o = {}) {
      super(msg);
      Object.assign(this, o);
      this.isPSError = true;
    }
  }
  class ReturnSignal {
    constructor(val) {
      this.val = val;
    }
  }
  class BreakSignal {}
  class ContinueSignal {}

  const parseErr = (msg, src, pos, len) =>
    new PSError(msg, { parse: true, src, pos: pos || 0, len: len || 1 });
  const graphErr = (cmd, msg, status, code) =>
    new PSError(msg, { cmd, status, code, graph: true });

  // ===================================================================== analyseur syntaxique PowerShell 7
  function Parser(src) {
    this.s = String(src || '').replace(/\r\n/g, '\n');
    this.i = 0;
  }
  const P = Parser.prototype;

  P.peek = function (o = 0) {
    return this.s[this.i + o];
  };
  P.eof = function () {
    return this.i >= this.s.length;
  };
  P.err = function (msg, pos, len) {
    throw parseErr(msg, this.s, pos == null ? this.i : pos, len);
  };

  P.ws = function (nl = true) {
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (c === ' ' || c === '\t' || (nl && c === '\n')) {
        this.i++;
        continue;
      }
      if (c === '`' && this.s[this.i + 1] === '\n') {
        this.i += 2;
        continue;
      }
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
    let depthB = 0,
      depthP = 0,
      j = this.i;
    while (j < this.s.length) {
      const ch = this.s[j];
      if (ch === "'" || ch === '"') {
        const q = ch;
        j++;
        while (j < this.s.length && this.s[j] !== q) {
          if (q === '"' && this.s[j] === '`') j++;
          j++;
        }
        j++;
        continue;
      }
      if (ch === '[') depthB++;
      else if (ch === ']') {
        depthB--;
        if (depthB === 0 && depthP === 0) {
          j++;
          break;
        }
      } else if (ch === '(') depthP++;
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
      if (this.peek() === ')') {
        this.i++;
        break;
      }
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
      if (this.peek() === ',') {
        this.i++;
        continue;
      }
      if (this.peek() === ')') {
        this.i++;
        break;
      }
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
        if (/Mandatory(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a))
          meta.mandatory = true;
        if (
          /ValueFromPipeline(?:\s*=\s*\$true|\b(?!ByPropertyName|\s*=\s*\$false))/i.test(
            a,
          )
        )
          meta.fromPipe = true;
        if (
          /ValueFromPipelineByPropertyName(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a)
        )
          meta.fromPipeProp = true;
      } else if (/^ValidateSet\s*\(([\s\S]*)\)$/i.test(a)) {
        const inner = /^ValidateSet\s*\(([\s\S]*)\)$/i.exec(a)[1];
        meta.validateSet = inner
          .split(',')
          .map((x) => x.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);
      } else if (/^ValidateNotNullOrEmpty/i.test(a)) {
        meta.validateNotNullOrEmpty = true;
      } else if (/^ValidatePattern\s*\(([\s\S]*)\)$/i.test(a)) {
        meta.validatePattern = /^ValidatePattern\s*\(([\s\S]*)\)$/i
          .exec(a)[1]
          .trim()
          .replace(/^['"]|['"]$/g, '');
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
      while (this.peek() === ';') {
        this.i++;
        this.ws(true);
      }
    }
    // Blocs begin / process / end ou instructions directes
    const blocks = { begin: null, process: null, end: null, stmts: null };
    let hasNamedBlock = false;
    for (;;) {
      const save = this.i;
      this.ws(true);
      const bm = /^(begin|process|end)\s*\{/i.exec(this.s.slice(this.i));
      if (!bm) {
        this.i = save;
        break;
      }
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
      if (end && this.peek() !== end)
        this.err(`Expected '${end}' after function blocks.`);
    }
    const shouldProcess = topAttrs.some((a) =>
      /SupportsShouldProcess(?:\s*=\s*\$true|\b(?!\s*=\s*\$false))/i.test(a),
    );
    const cmdletBinding = topAttrs.length > 0 || shouldProcess;
    return { topAttrs, cmdletBinding, shouldProcess, params, blocks };
  };

  P.statements = function (end) {
    const out = [];
    for (;;) {
      this.ws(true);
      while (this.peek() === ';') {
        this.i++;
        this.ws(true);
      }
      if (this.eof()) {
        if (end) this.err(`Missing closing '${end}' in statement block.`, this.s.length);
        break;
      }
      if (end && this.peek() === end) break;
      out.push(this.statement());
      this.ws(false);
      if (!this.eof() && ![';', '\n', end].includes(this.peek())) {
        this.err(
          `Unexpected token '${this.s.slice(this.i).split(/\s/)[0]}' in expression or statement.`,
        );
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
            if (this.peek() === ',') {
              this.i++;
              this.ws(true);
            }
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
      if (!catches.length && !fin)
        this.err('The Try statement is missing its Catch or Finally block.');
      return { k: 'try', tryBody, catches, fin };
    }

    // throw ...
    if (/^throw(?![\w-])/i.test(this.s.slice(this.i))) {
      this.i += 5;
      this.ws(false);
      if (this.eof() || [';', '\n', '}'].includes(this.peek()))
        return { k: 'throw', e: null };
      return { k: 'throw', e: this.pipeline() };
    }

    // return ...
    if (/^return(?![\w-])/i.test(this.s.slice(this.i))) {
      this.i += 6;
      this.ws(false);
      if (this.eof() || [';', '\n', '}'].includes(this.peek()))
        return { k: 'return', e: null };
      return { k: 'return', e: this.pipeline() };
    }

    if (/^break(?![\w-])/i.test(this.s.slice(this.i))) {
      this.i += 5;
      return { k: 'break' };
    }
    if (/^continue(?![\w-])/i.test(this.s.slice(this.i))) {
      this.i += 8;
      return { k: 'continue' };
    }

    // foreach ($x in $coll) { ... }
    const fem = /^foreach\s*\(/i.exec(this.s.slice(this.i));
    if (fem) {
      this.i += fem[0].length;
      this.ws(true);
      if (this.peek() !== '$') this.err('Missing variable name after foreach.');
      const v = this.variable();
      this.ws(true);
      const w = this.word();
      if (!w || w.toLowerCase() !== 'in')
        this.err("Missing 'in' after variable in foreach loop.");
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
      this.ws(true);
      if (this.peek() === ';') this.i++;
      this.ws(true);
      const cond = this.peek() === ';' ? null : this.pipeline();
      this.ws(true);
      if (this.peek() === ';') this.i++;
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
      if (this.peek() !== ')')
        this.err("Missing closing ')' after expression in 'if' statement.");
      this.i++;
      this.ws(true);
      if (this.peek() !== '{')
        this.err('Missing statement block after if ( condition ).');
      this.i++;
      const body = this.statements('}');
      this.i++;
      const node = { k: 'if', branches: [[cond, body]], els: null };
      for (;;) {
        const save = this.i;
        this.ws(true);
        const em = /^(elseif\s*\(|else\s*\{)/i.exec(this.s.slice(this.i));
        if (!em) {
          this.i = save;
          break;
        }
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
        while (this.peek() === ';') {
          this.i++;
          this.ws(true);
        }
        if (this.peek() === '}') {
          this.i++;
          break;
        }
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
    if (
      this.peek() === '$' ||
      (this.peek() === '[' && /^\[[A-Za-z][\w.]*\]\s*\$/.test(this.s.slice(this.i)))
    ) {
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
        if (
          this.s.slice(this.i, this.i + 2) === '++' ||
          this.s.slice(this.i, this.i + 2) === '--'
        ) {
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
      if (
        (this.peek() === '>' && this.peek(1) === '>') ||
        (this.peek() === '>' && this.peek(1) !== '&')
      ) {
        const append = this.peek(1) === '>';
        this.i += append ? 2 : 1;
        this.ws(false);
        const target = this.cmdArgOne();
        els.push({
          k: 'cmd',
          name: 'Out-File',
          args: [{ k: 'param', n: 'FilePath', v: target }].concat(
            append ? [{ k: 'param', n: 'Append' }] : [],
          ),
          pos: this.i,
        });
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
    const pathCmd =
      /^(\.[\\/][^\s|;)}]+|[A-Za-z]:\\[^\s|;)}]+|\/[^\s|;)}]+\.ps1)\b/i.exec(
        this.s.slice(this.i),
      );
    if (pathCmd) {
      const p = pathCmd[1];
      this.i += p.length;
      return this.command(p, this.i - p.length);
    }
    if (/[A-Za-z_]/.test(c) || c === '?' || c === '%') {
      const save = this.i;
      let name;
      if (c === '?' || c === '%') {
        name = c;
        this.i++;
      } else name = this.word();
      // Si suivi de '(' collé sans espace et pas un cmdlet connu → non, en PS Foo-Bar (...) est une commande
      if (name && !/^(true|false|null)$/i.test(name)) {
        return this.command(name, save);
      }
      this.i = save;
    }
    if (!first)
      this.err('Expressions are only allowed as the first element of a pipeline.');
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
      if (
        c === undefined ||
        c === '|' ||
        c === ';' ||
        c === ')' ||
        c === '}' ||
        c === '\n' ||
        c === '>'
      )
        break;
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
        if (this.peek() === '&' && this.peek(1) === '1') {
          this.i += 2;
          continue;
        }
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
    if (
      c === '$' ||
      c === '(' ||
      c === '@' ||
      c === "'" ||
      c === '"' ||
      c === '{' ||
      c === '[' ||
      (/[0-9-]/.test(c || '') &&
        /^-?\d+(\.\d+)?(kb|mb|gb|tb|d)?(?=[\s,|;)}]|$)/i.test(this.s.slice(this.i)))
    ) {
      return this.postfix(this.primary());
    }
    const m = /^[^\s,|;)}{(>]+/.exec(this.s.slice(this.i));
    if (!m) this.err('Missing argument in parameter list.');
    this.i += m[0].length;
    return { k: 'lit', v: m[0] };
  };

  // ---------------- Expressions PowerShell
  const CMP_OPS = [
    'eq',
    'ne',
    'gt',
    'ge',
    'lt',
    'le',
    'like',
    'notlike',
    'match',
    'notmatch',
    'contains',
    'notcontains',
    'in',
    'notin',
    'replace',
    'split',
    'join',
    'is',
    'isnot',
    'f',
  ];
  const CMP_RE = new RegExp('^-(?:[ic])?(' + CMP_OPS.join('|') + ')(?![\\w-])', 'i');

  P.expr = function () {
    return this.logical();
  };

  P.logical = function () {
    let a = this.comparison();
    for (;;) {
      const save = this.i;
      this.ws(false);
      const m = /^-(and|or|xor)(?![\w-])/i.exec(this.s.slice(this.i));
      if (!m) {
        this.i = save;
        break;
      }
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
      if (!m) {
        this.i = save;
        break;
      }
      this.i += m[0].length;
      this.ws(true);
      a = {
        k: 'cmp',
        op: m[1].toLowerCase(),
        cs: /^-c/i.test(m[0]),
        a,
        b: this.additive(),
      };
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
      if (
        (c === '+' || (c === '-' && !/[A-Za-z]/.test(this.peek(1) || ''))) &&
        this.peek(1) !== '=' &&
        this.peek(1) !== c
      ) {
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
    try {
      return this.expr();
    } finally {
      this.separateArguments = prior;
    }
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
    if (m) {
      this.i += m[0].length;
      this.ws(true);
      return { k: 'not', a: this.unary() };
    }
    if (this.peek() === '!') {
      this.i++;
      this.ws(true);
      return { k: 'not', a: this.unary() };
    }
    if (this.peek() === ',') {
      this.i++;
      this.ws(true);
      return { k: 'array', items: [this.unary()] };
    }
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
      return {
        k: 'var',
        name: scopeMatch[2],
        env: kind === 'env',
        scopeHint: kind,
        pos: st,
      };
    }
    return { k: 'var', name: raw, env: false, pos: st };
  };

  P.primary = function () {
    this.ws(false);
    const c = this.peek(),
      st = this.i;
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
      let j = this.i + 1,
        v = '';
      for (;;) {
        if (j >= this.s.length)
          this.err("The string is missing the terminator: '.", st, this.s.length - st);
        if (this.s[j] === "'") {
          if (this.s[j + 1] === "'") {
            v += "'";
            j += 2;
            continue;
          }
          break;
        }
        v += this.s[j++];
      }
      this.i = j + 1;
      return { k: 'str', v };
    }
    if (c === '"' || c === '“') {
      let j = this.i + 1,
        raw = '';
      for (;;) {
        if (j >= this.s.length)
          this.err('The string is missing the terminator: ".', st, this.s.length - st);
        const ch = this.s[j];
        if (ch === '`' && j + 1 < this.s.length) {
          const n = this.s[j + 1];
          raw +=
            n === 'n'
              ? '\n'
              : n === 'r'
                ? '\r'
                : n === 't'
                  ? '\t'
                  : n === '"'
                    ? '\u0001Q'
                    : n === '$'
                      ? '\u0001D'
                      : n === '`'
                        ? '`'
                        : n;
          j += 2;
          continue;
        }
        if (ch === '"' || ch === '”') {
          if (this.s[j + 1] === '"') {
            raw += '\u0001Q';
            j += 2;
            continue;
          }
          break;
        }
        if (ch === '$' && this.s[j + 1] === '(') {
          let depth = 0,
            k = j + 1;
          for (; k < this.s.length; k++) {
            if (this.s[k] === "'" || this.s[k] === '"') {
              const qq = this.s[k++];
              while (k < this.s.length && this.s[k] !== qq) {
                if (qq === '"' && this.s[k] === '`') k++;
                k++;
              }
              continue;
            }
            if (this.s[k] === '(') depth++;
            else if (this.s[k] === ')') {
              depth--;
              if (!depth) break;
            }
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
      const m = /^(-?(?:0x[0-9a-f]+|\d+(?:\.\d+)?))(kb|mb|gb|tb|d)?/i.exec(
        this.s.slice(this.i),
      );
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
    this.err(
      c
        ? `Unexpected token '${c}' in expression or statement.`
        : 'You must provide a value expression following the operator.',
    );
  };

  P.hashtable = function () {
    const pairs = [];
    for (;;) {
      this.ws(true);
      while (this.peek() === ';') {
        this.i++;
        this.ws(true);
      }
      if (this.peek() === '}') {
        this.i++;
        break;
      }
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
      if (this.peek() !== '=')
        this.err("Missing '=' operator after key in hash literal.");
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
        let name,
          dynName = null;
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
            if (this.peek() === ',') {
              this.i++;
              this.ws(true);
            } else if (this.peek() !== ')') this.err("Missing ')' in method call.");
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
          if (this.peek() === ',') {
            this.i++;
            this.ws(true);
          } else if (this.peek() !== ')') this.err("Missing ')' in static method call.");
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

  PW.parser = {
    parse,
    parseScript,
    Parser,
    PSError,
    ReturnSignal,
    BreakSignal,
    ContinueSignal,
  };

  // Profil local Aurora. Les identifiants sont internes et ne prétendent pas
  // correspondre à un numéro de recommandation stable d'une édition du CIS.
  const policies = {};
  function policy(
    id,
    name,
    family,
    values,
    target,
    source,
    rationale,
    check,
    impact,
    scope = 'Socle',
  ) {
    policies[id] = {
      id,
      name,
      family,
      values: values.split('/'),
      target,
      source,
      rationale,
      check,
      impact,
      scope,
    };
  }
  policy(
    'sensor',
    'Capteur EDR',
    'Visibilité',
    'Retard/Actif',
    'Actif',
    'Inventaire EDR',
    'Une machine inscrite peut avoir cessé de transmettre. La pulsation et la réception d’un événement récent sont deux preuves différentes.',
    'Recoupe la dernière pulsation avec la dernière livraison dans la chronologie. Le diagnostic simule une resynchronisation du service géré.',
    'Une remise en ligne peut libérer une file ancienne. Trie par date de production avant d’attribuer un événement au présent.',
  );
  policy(
    'av',
    'Analyse en temps réel',
    'Prévention',
    'Désactivé/Actif',
    'Actif',
    'Get-MpComputerStatus',
    'Le moteur local contrôle les fichiers à l’accès. La collecte EDR ne suffit pas à confirmer son activité.',
    'Vérifie AntivirusEnabled et RealTimeProtectionEnabled ensemble. Identifie un éventuel produit tiers avant de changer de mode.',
    'Surveille la latence des ouvertures sur le poste pilote et les conflits avec un autre antivirus.',
  );
  policy(
    'cloud',
    'Protection fournie par le cloud',
    'Prévention',
    'Non inscrit/Actif',
    'Actif',
    'Get-MpPreference',
    'Un verdict distant complète les renseignements locaux. L’inscription au service et le consentement au transfert d’échantillons sont des paramètres différents.',
    'Relève MAPSReporting puis vérifie la connectivité du service dans le contexte système.',
    'Fais valider les échanges de données et les règles de sortie du mandataire par le responsable de traitement.',
  );
  policy(
    'signatures',
    'Renseignements de sécurité',
    'Prévention',
    'Périmés/À jour',
    'À jour',
    'Get-MpComputerStatus',
    'La présence du service ne renseigne pas sur l’âge des signatures. Le seuil interne du laboratoire est de vingt-quatre heures.',
    'Compare AntivirusSignatureLastUpdated à l’heure du poste puis vérifie le canal de mise à jour.',
    'Un rattrapage simultané sur les liens du stade peut saturer la sortie pendant une vente.',
  );
  policy(
    'tamper',
    'Protection contre la falsification',
    'Prévention',
    'Inactif/Actif',
    'Actif',
    'Get-MpComputerStatus',
    'Certains réglages sensibles sont protégés contre les changements locaux. Une commande qui se termine sans erreur ne garantit pas sa prise en compte.',
    'Relis IsTamperProtected sur la cible après synchronisation de la stratégie centrale. Contrôle séparément les exclusions.',
    'Prévois une procédure de dépannage autorisée, limitée dans le temps et tracée. Évite les procédures locales permanentes.',
  );
  policy(
    'sysmon',
    'Profil Sysmon',
    'Visibilité',
    'Minimal/Ciblé',
    'Ciblé',
    'Microsoft-Windows-Sysmon/Operational',
    'Le profil ciblé collecte les créations de processus, les connexions sélectionnées et les écritures de valeurs surveillées.',
    'Contrôle les événements 1, 3 et 13 du fournisseur Sysmon après un test autorisé. Les événements réseau nécessitent une configuration explicite.',
    'Une collecte réseau exhaustive accroît le volume, le coût d’indexation et le risque de conserver des données sensibles.',
  );
  policy(
    'forward',
    'Transfert des journaux',
    'Visibilité',
    'Local/Central',
    'Central',
    'Collecteur mon01',
    'Conserver une seconde copie aide à enquêter quand la machine devient inaccessible. Le tampon local reste borné.',
    'Compare les numéros d’enregistrement à la source et au collecteur sur un même canal. Mesure aussi le délai de livraison.',
    'Vérifie les droits de lecture du compte collecteur et la rétention avant d’étendre le périmètre.',
  );
  policy(
    'audit',
    'Création de processus',
    'Visibilité',
    'Incomplet/Succès',
    'Succès',
    'Security · 4688',
    'La sous-catégorie de stratégie avancée rend observable la création d’un processus. La ligne de commande dépend d’une stratégie distincte.',
    'Cherche un événement de succès 4688 sur un lancement bénin connu. Identifie le compte, le chemin et le processus créateur.',
    'Les arguments peuvent contenir des informations confidentielles. Limite les habilitations sur les journaux.',
  );
  policy(
    'asr',
    'ASR · enfants Office',
    'Applications',
    'Désactivé/Audit/Blocage',
    'Blocage',
    'Get-MpPreference',
    'Cette règle de réduction de surface vise les processus enfants des applications Office concernées. Son GUID est D4F940AB-401B-4EFC-AADC-AD5F3C50688A.',
    'Associe chaque identifiant ASR à l’action de même indice. Lis 1122 pour un audit et 1121 pour un blocage dans le canal Defender Operational.',
    'Teste les éditions de billets, publipostages et exports comptables. Une dépendance légitime doit être corrigée avant le blocage.',
    'Renforcé',
  );
  policy(
    'applocker',
    'AppLocker · exécutables',
    'Applications',
    'Non configuré/Audit/Appliqué',
    'Appliqué',
    'Get-AppLockerPolicy -Effective',
    'La collection d’exécutables détermine quelles applications les groupes désignés peuvent lancer. Les autres collections ont leurs propres règles.',
    'Vérifie la stratégie effective et le service Application Identity. Pour les EXE, examine les événements 8003 en audit et 8004 en blocage.',
    'Une collection sans couverture des outils d’exploitation peut interrompre les interventions. Prépare une voie de récupération validée.',
    'Renforcé',
  );
  policy(
    'wdac',
    'App Control for Business · WDAC',
    'Applications',
    'Absent/Audit/Appliqué',
    'Appliqué',
    'CodeIntegrity/Operational',
    'La confiance s’applique à l’appareil et peut inclure les pilotes. Une politique de base et ses compléments doivent être inventoriés ensemble.',
    'Vérifie la liste des politiques chargées puis les événements 3076 en audit et 3077 en application pour les décisions concernées.',
    'Teste le démarrage, les pilotes de caisse et la mise à jour de l’agent. Prépare le retour à une politique connue.',
    'Renforcé',
  );
  policy(
    'guard',
    'Credential Guard',
    'Identité',
    'Inactif/Actif',
    'Actif',
    'Win32_DeviceGuard',
    'L’isolation fondée sur la virtualisation protège certains secrets de domaine. Elle ne protège pas tout ce que saisit l’utilisateur.',
    'Vérifie que SecurityServicesRunning contient la valeur 1 dans root\\Microsoft\\Windows\\DeviceGuard après démarrage.',
    'Évalue les dépendances à la délégation et aux protocoles historiques avant d’activer sur les postes de billetterie.',
    'Renforcé',
  );
  policy(
    'lsa',
    'Protection LSA',
    'Identité',
    'Inactif/Actif',
    'Actif',
    'System · WinInit',
    'Exécuter LSASS comme processus protégé réduit les accès non autorisés et impose des exigences de signature aux extensions.',
    'Recoupe la configuration avec l’événement WinInit 12 décrivant le démarrage protégé. Examine les incompatibilités Code Integrity.',
    'Recense les modules d’authentification tiers. Prévois une session de secours avant toute modification du démarrage.',
  );
  policy(
    'escrow',
    'Séquestre de récupération',
    'Données',
    'Absent/Vérifié',
    'Vérifié',
    'Coffre Aurora',
    'Une clé disponible uniquement sur le disque qu’elle doit déverrouiller est inutilisable en situation de crise.',
    'Fais vérifier par une personne habilitée la correspondance entre identifiant du protecteur et dépôt externe sans afficher le secret.',
    'Journalise toute consultation et renouvelle les éléments exposés après usage. Ne joins jamais de secret au ticket.',
  );
  policy(
    'bitlocker',
    'BitLocker · volume système',
    'Données',
    'Suspendu/Protégé',
    'Protégé',
    'Get-BitLockerVolume',
    'Un volume entièrement chiffré peut avoir une protection suspendue. La confidentialité hors tension exige aussi des protecteurs actifs.',
    'Contrôle VolumeStatus, EncryptionPercentage et ProtectionStatus sur C:. Le poste du laboratoire est déjà chiffré.',
    'Vérifie le dépôt de récupération avant reprise. Planifie les mises à jour du micrologiciel avec la procédure approuvée.',
  );
  policy(
    'firewall',
    'Pare-feu Windows',
    'Réseau',
    'Partiel/Actif',
    'Actif',
    'Get-NetFirewallProfile',
    'Un portable peut changer de profil dès qu’il quitte le siège. Le profil de domaine seul laisse une couverture incomplète.',
    'Examine Domain, Private et Public et le résultat de stratégie active. Vérifie les flux de gestion indispensables.',
    'Teste la supervision et la distribution des mises à jour avant la généralisation.',
  );
  policy(
    'smb',
    'Signature SMB cliente',
    'Réseau',
    'Facultative/Requise',
    'Requise',
    'Get-SmbClientConfiguration',
    'Exiger une signature protège l’intégrité des échanges SMB compatibles. Le chiffrement du contenu est une propriété distincte.',
    'Vérifie RequireSecuritySignature côté client puis teste un accès à chaque famille de serveurs de fichiers.',
    'Les anciennes appliances peuvent refuser la négociation. Prépare leur mise à niveau et recense les partages concernés.',
    'Renforcé',
  );
  policy(
    'screen',
    'Verrouillage de session',
    'Identité',
    '30 min/10 min',
    '10 min',
    'Stratégie de sécurité locale',
    'Un terminal laissé ouvert à proximité du public expose les données accessibles dans la session.',
    'Chronomètre une session de test inactive et vérifie que la reprise exige une authentification.',
    'Sur un écran supervisé, distingue affichage public dédié et console d’administration interactive.',
  );
  policy(
    'updates',
    'Correctifs de sécurité',
    'Maintenance',
    'En attente/Installés',
    'Installés',
    'Gestion des mises à jour',
    'Le téléchargement d’un correctif ne suffit pas lorsque son activation exige un redémarrage.',
    'Compare le groupe de déploiement, la réussite de l’installation et la version réellement démarrée.',
    'Coordonne le créneau avec Léa et préserve un poste fonctionnel par guichet.',
  );
  policy(
    'recovery',
    'Exercice de restauration',
    'Maintenance',
    'À réaliser/Validé',
    'Validé',
    'Compte rendu de reprise',
    'Le retour à une image maîtrisée exige un test des applications, des données et de la remontée des journaux.',
    'Utilise une machine de recette isolée et compare aux objectifs de reprise définis par le métier.',
    'Un test de restauration produit une copie de données. Assure sa destruction contrôlée à l’issue du test.',
    'Renforcé',
  );
  const office = 'D4F940AB-401B-4EFC-AADC-AD5F3C50688A';
  const rings = ['Pilote', 'Siège', 'Stade'];
  const modes = ['asr', 'applocker', 'wdac'];
  const reboot = ['guard', 'lsa', 'updates'];
  const hosts = ['ADM-QL01', 'COM-TH01', 'SD-LEA01', 'BIL-07', 'BIL-08', 'CAISSE-02'];
  const cases = {
    A17: {
      title: 'Un document lance un interpréteur',
      host: 'COM-TH01',
      severity: 'Haute',
      pid: 4312,
      rule: 'R17',
      user: 'Thomas',
      source: 'Courriel externe',
      context:
        'Thomas a ouvert un devis inattendu. Le domaine de réponse diffère de celui du fournisseur. La passerelle a placé une seconde copie en quarantaine.',
      ticket: 'INC-417',
      verdict: 'Incident',
    },
    A21: {
      title: 'Calcul du rapport quotidien',
      host: 'BIL-07',
      severity: 'Moyenne',
      pid: 6312,
      rule: 'R17',
      user: 'Léa',
      source: 'Partage métier',
      context:
        'Léa confirme l’export des ventes de 09 h 10. Le changement CHG-221 autorise ce classeur signé et ce traitement sur BIL-07 uniquement.',
      ticket: 'CHG-221',
      verdict: 'Activité autorisée',
    },
    A24: {
      title: 'Nouvelle valeur au démarrage',
      host: 'SD-LEA01',
      severity: 'Basse',
      pid: 5188,
      rule: 'R24',
      user: 'Hugo',
      source: 'Distribution Intune',
      context:
        'La mise à jour du client de support est planifiée. Hugo vérifie encore le reçu de distribution et la signature du paquet.',
      ticket: 'CHG-224',
      verdict: 'À vérifier',
    },
    A31: {
      title: 'Activité réseau après ouverture de pièce jointe',
      host: 'BIL-08',
      severity: 'Critique',
      pid: 7312,
      rule: 'R31',
      user: 'Sofiane',
      source: 'Boîte partagée',
      context:
        'Sofiane signale une invitation factice. Le proxy confirme une tentative vers la même destination que sur COM-TH01. Un guichet de secours est prêt.',
      ticket: 'INC-431',
      verdict: 'Incident',
    },
  };
  const rules = {
    R17: {
      label: 'Office → interpréteur',
      technique: 'T1059.001',
      text: 'Un processus Office est le parent direct de PowerShell. Le processus enfant fournit la technique observée. La légitimité dépend du contexte.',
    },
    R24: {
      label: 'Modification de lancement automatique',
      technique: 'T1547.001',
      text: 'Une valeur de démarrage surveillée a changé. Vérifie son contenu auprès du propriétaire du logiciel avant d’attribuer une persistance hostile.',
    },
    R31: {
      label: 'Connexion suivant un lancement',
      technique: 'T1059.001',
      text: 'Une connexion observée suit le lancement de PowerShell par Office dans la fenêtre configurée. Le protocole applicatif reste inconnu.',
    },
  };
  function device(name, i) {
    const settings = {};
    for (const p of Object.values(policies)) settings[p.id] = p.target;
    Object.assign(settings, {
      asr: 'Audit',
      applocker: 'Audit',
      wdac: 'Audit',
      guard: 'Inactif',
      lsa: 'Inactif',
      recovery: 'À réaliser',
    });
    if (!i)
      Object.assign(settings, {
        sensor: 'Retard',
        signatures: 'Périmés',
        sysmon: 'Minimal',
        audit: 'Incomplet',
        forward: 'Local',
        escrow: 'Absent',
        bitlocker: 'Suspendu',
        tamper: 'Inactif',
        firewall: 'Partiel',
        smb: 'Facultative',
        screen: '30 min',
        updates: 'En attente',
      });
    return {
      name,
      ip: '10.26.' + (i < 3 ? 10 : 40) + '.' + (31 + i),
      ring: rings[i === 0 ? 0 : i < 3 ? 1 : 2],
      owner: ['Quentin', 'Thomas', 'Léa', 'Sofiane', 'Sofiane', 'Hugo'][i],
      role: [
        'Administration',
        'Commerce',
        'Support',
        'Billetterie',
        'Billetterie',
        'Boutique',
      ][i],
      os: {
        caption: 'Windows 11',
        platform: 'Win32NT',
        version: 'Windows 11 Entreprise',
      },
      fs: {},
      home: 'C:\\Users\\quentin',
      settings,
      pending: {},
      boot: 0,
      tests: {},
      fixed: {},
      isolated: false,
      response: [],
      capture: null,
      session: false,
      cleared: false,
      exclusions: i
        ? []
        : [
            {
              path: 'C:\\Users',
              origin: 'Héritage parc',
              risk: 'Profils modifiables par les utilisateurs',
            },
            {
              path: 'C:\\Temp',
              origin: 'Ancien test',
              risk: 'Répertoire temporaire partagé',
            },
          ],
      history: [],
      last: i ? T0 - MIN : T0 - 95 * MIN,
    };
  }
  function telemetry(name) {
    const alert = Object.values(cases).find((a) => a.host === name);
    const id = alert?.pid || 3756;
    const report = id === 6312,
      support = id === 5188,
      risky = id === 4312 || id === 7312;
    const start = T0 - (report ? 20 : id === 7312 ? 4 : 12) * MIN;
    const rows = [];
    function add(delta, code, pid, parent, image, detail, origin = 'EDR', extra = {}) {
      const label = {
        1: 'Processus',
        3: 'Réseau',
        13: 'Registre',
        11: 'Fichier',
        22: 'DNS',
        4688: 'Processus',
        1122: 'Audit ASR',
        12: 'Démarrage',
      }[code];
      rows.push({
        uid: name + '-' + (rows.length + 1),
        time: start + delta * 1000,
        received: start + (delta + 2) * 1000,
        name,
        code,
        label,
        pid,
        parent,
        image,
        detail,
        origin,
        guid: gid(name + ':' + pid),
        ...extra,
      });
    }
    add(-480, 1, 688, 0, 'winlogon.exe', 'Ouverture de session interactive');
    add(-460, 1, 1100, 688, 'userinit.exe', 'Initialisation de session');
    add(-451, 1, 1684, 1100, 'explorer.exe', 'Bureau Windows');
    add(-332, 1, 2020, 1684, 'msedge.exe', 'Portail Aurora');
    add(-300, 3, 2020, 1684, 'msedge.exe', '10.26.4.20:443', 'EDR', {
      ip: '10.26.4.20',
      port: 443,
    });
    const app = support
      ? 'CompanyPortal.exe'
      : report
        ? 'EXCEL.EXE'
        : risky
          ? 'WINWORD.EXE'
          : 'notepad.exe';
    const image = support
      ? 'SupportUpdate.exe'
      : risky || report
        ? 'powershell.exe'
        : 'HelpPane.exe';
    const doc = report
      ? 'Ventes.xlsm'
      : support
        ? 'Support 4.2'
        : risky
          ? 'Invitation.docm'
          : 'Guide.txt';
    add(-10, 1, 3100, 1684, app, doc);
    add(
      0,
      1,
      id,
      3100,
      image,
      support
        ? 'Paquet de support'
        : report
          ? 'Rapport signé • CHG-221'
          : risky
            ? 'Arguments masqués • pièce jointe'
            : 'Aide locale',
      'EDR',
      {
        signer: support ? 'Ondalis' : 'Microsoft Windows',
        scriptSigner: report ? 'Aurora BI' : '',
        parentImage: app,
      },
    );
    if (risky || report)
      add(1, 1122, id, 3100, image, 'Règle enfants Office • aurait bloqué', 'Defender');
    if (!support) {
      const ip = risky ? '192.0.2.44' : '10.26.4.20';
      add(4, 22, id, 3100, image, risky ? 'invitation.example' : 'intranet.aurora.local');
      add(
        9,
        3,
        id,
        3100,
        image,
        ip + ':443 • TCP • ' + (risky ? 'refus du proxy' : 'autorisé'),
        'EDR',
        { ip, port: 443 },
      );
      add(
        13,
        11,
        id,
        3100,
        image,
        report ? 'Rapport.pdf' : 'Cache local • contenu non collecté',
      );
    }
    if (risky || support)
      add(
        17,
        13,
        id,
        3100,
        image,
        'Valeur de démarrage • ' + (support ? 'SupportTray' : 'identité non vérifiée'),
      );
    add(21, 1, 5440, 1684, 'OneDrive.exe', 'Synchronisation des documents');
    return rows;
  }
  function base(spec) {
    const L = {
      now: T0,
      certs: [],
      me: 'quentin',
      hosts: {},
      alerts: {},
      rules: {},
      timeline: [],
      ev: [],
      ui: { route: 'accueil' },
      R: {},
      psVars: {},
      psHistory: [],
      rev: 0,
      actions: [],
      reports: [],
      rollouts: {},
      exceptions: [],
      notes: [],
      investigations: [],
      lab: spec?.n || 1,
    };
    hosts.forEach((name, i) => {
      L.hosts[name] = device(name, i);
      L.timeline.push(...telemetry(name));
    });
    for (const [id, a] of Object.entries(cases)) {
      const { verdict, ...info } = a;
      L.alerts[id] = {
        ...info,
        id,
        owner: 'Non attribuée',
        status: 'Nouvelle',
        classification: 'À vérifier',
        evidence: [],
        notes: [],
        mapping: '',
        priority: a.severity,
      };
    }
    for (const id of Object.keys(rules))
      L.rules[id] = { id, ...rules[id], window: 60, enabled: true };
    fsMkdir(L, hosts[0], 'C:\\Scripts');
    fsMkdir(L, hosts[0], 'C:\\Policies');
    fsWrite(L, hosts[0], 'C:\\Policies\\AppLocker-Aurora-Audit.xml', '<AppLockerPolicy Version="1"><RuleCollection Type="Exe" EnforcementMode="AuditOnly"><FilePublisherRule Id="a9e18c21-ff8f-43cf-b9fc-db40eed693ba" Name="Éditeurs signés approuvés" UserOrGroupSid="S-1-1-0" Action="Allow"/></RuleCollection></AppLockerPolicy>');
    fsWrite(L, hosts[0], 'C:\\Policies\\AppLocker-Aurora-Enforce.xml', '<AppLockerPolicy Version="1"><RuleCollection Type="Exe" EnforcementMode="Enabled"><FilePublisherRule Id="a9e18c21-ff8f-43cf-b9fc-db40eed693ba" Name="Éditeurs signés approuvés" UserOrGroupSid="S-1-1-0" Action="Allow"/></RuleCollection></AppLockerPolicy>');
    fsWrite(
      L,
      hosts[0],
      'C:\\Scripts\\consignes.txt',
      'Poste administré par Aurora. Get-Command -Module Aurora pour les fonctions pédagogiques. Les journaux de diagnostic restent dans ce répertoire.',
    );
    if (spec?.setup) spec.setup(L);
    return L;
  }
  function ensure(condition, reason) {
    if (!condition) throw new Error(reason);
  }
  function machine(L, key = hosts[0]) {
    const h = L.hosts[String(key).toUpperCase()];
    ensure(h?.settings, 'Poste inconnu dans le parc géré.');
    return h;
  }
  function record(L, name, action, detail) {
    L.now += 1000;
    const entry = { id: ++L.rev, time: L.now, name, action, detail, actor: 'Quentin' };
    L.actions.unshift(entry);
    ev(L, action, entry);
    return entry;
  }
  function observed(L, h) {
    return h.settings.sensor === 'Actif' && L.now - h.last < 15 * MIN;
  }
  function findings(L, h, profile = 'Renforcé') {
    const results = Object.values(policies)
      .filter((p) => profile === 'Renforcé' || p.scope === 'Socle')
      .map((p) => {
        const value = h.settings[p.id];
        const pending = h.pending[p.id];
        const stale = !observed(L, h) && p.id !== 'sensor';
        const pass = value === p.target && !pending;
        return {
          ...p,
          value,
          pending,
          status: stale
            ? 'Inconnu'
            : pending
              ? 'En attente'
              : pass
                ? 'Conforme'
                : 'Écart',
        };
      });
    results.push({
      id: 'paths',
      name: 'Exclusions antivirus',
      family: 'Prévention',
      value: h.exclusions.length + ' chemin(s)',
      target: '0 chemin(s)',
      status: !observed(L, h) ? 'Inconnu' : h.exclusions.length ? 'Écart' : 'Conforme',
      source: 'Get-MpPreference',
      scope: 'Socle',
    });
    return results;
  }
  function score(rows) {
    const total = rows.length,
      pass = rows.filter((x) => x.status === 'Conforme').length;
    const unknown = rows.filter((x) => x.status === 'Inconnu').length;
    const waiting = rows.filter((x) => x.status === 'En attente').length;
    return {
      total,
      pass,
      unknown,
      waiting,
      fail: total - pass - unknown - waiting,
      rate: total ? Math.round((pass / total) * 100) : null,
    };
  }
  function audit(L, h, profile) {
    ensure(['Renforcé', 'Socle'].includes(profile), 'Profil de référence invalide.');
    const rows = findings(L, h, profile).map(({ id, status, value, target }) => ({
      id,
      status,
      value,
      target,
    }));
    const e = record(L, h.name, 'Mesure', profile);
    const report = {
      id: 'M' + e.id,
      time: e.time,
      host: h.name,
      profile,
      rows,
      ...score(rows),
    };
    L.reports.unshift(report);
    return report;
  }
  function delta(a, b) {
    return b.rows.map((r) => {
      const old = a.rows.find((x) => x.id === r.id);
      return {
        ...r,
        previous: old?.value || '—',
        before: old?.status || 'Absent',
        change: !old
          ? 'Nouveau'
          : old.status === r.status && old.value === r.value
            ? 'Stable'
            : r.status === 'Conforme'
              ? 'Corrigé'
              : old.status === 'Conforme'
                ? 'Régression'
                : 'Modifié',
      };
    });
  }
  function ready(L, h, key) {
    if (key === 'sensor') return '';
    if (!observed(L, h)) return 'Rétablis le capteur avant de modifier ce poste.';
    if (key === 'bitlocker' && h.settings.escrow !== 'Vérifié')
      return 'Vérifie d’abord le séquestre externe.';
    if (key === 'asr' && h.settings.av !== 'Actif')
      return 'La règle ASR du laboratoire exige le moteur antivirus actif.';
    if (modes.includes(key) && !h.tests[key]?.ok)
      return 'Réalise une recette concluante en mode Audit.';
    return '';
  }
  function set(L, h, key, value) {
    const p = policies[key];
    ensure(p && p.values?.includes(value), 'Valeur de stratégie non reconnue.');
    ensure(
      value === p.target || (modes.includes(key) && value === 'Audit'),
      'Le rôle de durcissement interdit ce recul de protection.',
    );
    if (value === p.target) ensure(!ready(L, h, key), ready(L, h, key));
    else ensure(observed(L, h), 'Capteur indisponible.');
    if (key === 'sensor') h.last = L.now;
    if (reboot.includes(key)) h.pending[key] = value;
    else h.settings[key] = value;
    const e = record(L, h.name, 'Stratégie', p.name + ' → ' + value);
    h.history.unshift({
      id: e.id,
      key,
      value,
      time: e.time,
      pending: reboot.includes(key),
    });
    if (key === 'sysmon' || key === 'audit') sample(L, h);
    return value;
  }
  function sample(L, h) {
    const rows = telemetry(h.name);
    const source =
      rows.find((x) => x.pid === 3756 && x.code === 1) ||
      rows.find((x) => x.pid === 2020);
    const list = [];
    if (h.settings.sysmon === 'Ciblé')
      list.push(
        [1, 'Sysmon', 'Création de processus'],
        [3, 'Sysmon', '10.26.4.20:443'],
        [13, 'Sysmon', 'Préférences du portail'],
      );
    if (h.settings.audit === 'Succès')
      list.push([4688, 'Security', 'Création de processus autorisée']);
    const e = record(L, h.name, 'Diagnostic', 'Test de journalisation');
    list.forEach(([code, origin, detail], i) =>
      L.timeline.push({
        ...source,
        time: e.time,
        received: e.time + 1000,
        uid: 'TEST-' + e.id + '-' + i,
        origin,
        code,
        detail,
        label: code === 3 ? 'Réseau' : code === 13 ? 'Registre' : 'Processus',
        guid: gid('test' + e.id),
        image: 'AuroraCheck.exe',
        pid: 8000 + e.id,
        parent: 1684,
        test: true,
      }),
    );
  }
  function restart(L, h) {
    ensure(!h.isolated, 'Redémarrage différé pendant la conservation des traces.');
    ensure(
      Object.keys(h.pending).length,
      'Aucun changement en attente dans cet exercice.',
    );
    Object.assign(h.settings, h.pending);
    h.pending = {};
    h.boot++;
    const e = record(L, h.name, 'Redémarrage', 'Cycle validé en maintenance');
    h.last = e.time;
    if (h.settings.lsa === 'Actif')
      L.timeline.push({
        uid: 'BOOT-' + e.id,
        name: h.name,
        origin: 'WinInit',
        time: e.time,
        received: e.time,
        code: 12,
        label: 'Démarrage',
        pid: 0,
        image: 'LSASS',
        detail: 'Démarrage protégé de LSASS',
      });
  }
  function removePath(L, h, path) {
    const index = h.exclusions.findIndex((x) => norm(x.path) === norm(path));
    ensure(index >= 0, 'Exclusion absente du poste.');
    h.exclusions.splice(index, 1);
    record(L, h.name, 'Retrait', path);
  }
  function test(L, h, key) {
    ensure(
      modes.includes(key) && h.settings[key] === 'Audit',
      'La recette exige le mode Audit.',
    );
    const issue =
      (key === 'asr' || (h.ring === 'Stade' && key === 'wdac')) && !h.fixed[key];
    const e = record(L, h.name, 'Recette', key + (issue ? ' • conflit' : ' • réussie'));
    if (issue)
      L.timeline.push({
        uid: 'AUD-' + e.id, name: h.name, time: e.time, received: e.time + 1000, test: true, pid: 6100 + e.id, parent: 3100,
        origin: key === 'asr' ? 'Defender' : key === 'applocker' ? 'AppLocker' : 'CodeIntegrity',
        code: key === 'asr' ? 1122 : key === 'applocker' ? 8003 : 3076,
        label: 'Audit', image: key === 'asr' ? 'powershell.exe' : key === 'wdac' ? 'prnaurora.dll' : 'Export.exe',
        detail: key === 'asr' ? 'EXCEL.EXE → powershell.exe • Export Office (aurait été bloqué)' : key === 'wdac' ? 'Pilote d’impression non signé (aurait été bloqué)' : 'Exécutable hors règle (aurait été bloqué)',
      });
    h.tests[key] = {
      time: e.time,
      ok: !issue,
      reason: issue
        ? key === 'asr'
          ? 'Export Office encore dépendant d’un processus enfant'
          : 'Pilote d’impression non approuvé'
        : 'Ouverture de session, export et impression réussis',
      fixed: !!h.fixed[key],
    };
    return h.tests[key];
  }
  function repair(L, h, key) {
    ensure(h.tests[key]?.ok === false, 'Reproduis le conflit avant la correction.');
    h.fixed[key] = true;
    delete h.tests[key];
    record(
      L,
      h.name,
      'Correction',
      key === 'asr'
        ? 'Export déplacé dans le service métier'
        : 'Pilote signé et approuvé installé',
    );
  }
  function rollout(L, key, ring, mode) {
    ensure(
      modes.includes(key) && rings.includes(ring),
      'Sélectionne un anneau et une stratégie applicative.',
    );
    const order = rings.indexOf(ring);
    const members = Object.values(L.hosts).filter((h) => h.ring === ring);
    const previous = rings
      .slice(0, order)
      .flatMap((r) => Object.values(L.hosts).filter((h) => h.ring === r));
    ensure(
      previous.every((h) => h.settings[key] === policies[key].target && h.tests[key]?.ok),
      'L’anneau précédent doit avoir validé le blocage.',
    );
    ensure(
      members.every((h) => observed(L, h) && !h.isolated),
      'Un poste est isolé ou ne communique plus.',
    );
    ensure(['Tester', 'Corriger', 'Promouvoir'].includes(mode), 'Opération inconnue.');
    if (mode === 'Promouvoir') {
      ensure(
        members.every((h) => h.tests[key]?.ok),
        'Une recette manque ou présente encore un conflit.',
      );
      members.forEach((h) => set(L, h, key, policies[key].target));
    } else if (mode === 'Tester') {
      ensure(
        members.every((h) => h.settings[key] === 'Audit'),
        'Replace l’anneau en audit avant la recette.',
      );
      members.forEach((h) => test(L, h, key));
    } else {
      const failed = members.filter((h) => h.tests[key]?.ok === false);
      ensure(failed.length, 'Aucun conflit à traiter.');
      failed.forEach((h) => repair(L, h, key));
    }
    const entry = record(L, ring, mode, key);
    L.rollouts[key + ring] = { ...entry, ok: members.every((h) => h.tests[key]?.ok) };
  }

  function inspect(L, id) {
    const a = L.alerts[id];
    ensure(a?.host, 'Alerte introuvable.');
    return a;
  }
  function trace(L, a) {
    return L.timeline.filter((x) => x.name === a.host && !x.test);
  }
  function parentChain(L, row) {
    const chain = [],
      seen = new Set();
    while (row && !seen.has(row.uid)) {
      seen.add(row.uid);
      chain.unshift(row);
      row = L.timeline
        .filter(
          (x) =>
            x.name === row.name &&
            x.pid === row.parent &&
            x.code === 1 &&
            x.time <= row.time,
        )
        .sort((a, b) => b.time - a.time)[0];
    }
    return chain;
  }
  function pin(L, id, uid) {
    const a = inspect(L, id);
    const row = trace(L, a).find((x) => x.uid === uid);
    ensure(row, 'La preuve doit appartenir à la cible de l’alerte.');
    if (!a.evidence.includes(uid)) {
      a.evidence.push(uid);
      record(L, a.host, 'Preuve', id + ' • ' + uid);
    }
  }
  function has(L, id, code, pid) {
    const a = inspect(L, id);
    return trace(L, a).some(
      (r) => a.evidence.includes(r.uid) && r.code === code && r.pid === (pid || a.pid),
    );
  }
  function assign(L, id, owner) {
    ensure(['Quentin', 'Léa', 'Hugo', 'Sofiane'].includes(owner), 'Responsable inconnu.');
    const a = inspect(L, id);
    a.owner = owner;
    if (a.status === 'Nouvelle') a.status = 'En cours';
    record(L, a.host, 'Attribution', id + ' • ' + owner);
  }
  function comment(L, id, text) {
    const a = inspect(L, id);
    ensure(
      typeof text === 'string' && text.trim().length >= 12 && text.length <= 480,
      'Saisis entre 12 et 480 caractères utiles.',
    );
    const e = record(L, a.host, 'Note', id);
    a.notes.unshift({ author: e.actor, time: e.time, text: text.trim() });
  }
  function classify(L, id, verdict, mapping) {
    const a = inspect(L, id);
    ensure(a.owner !== 'Non attribuée', 'Attribue l’enquête avant la qualification.');
    ensure(a.evidence.length, 'Épingle au moins une preuve de l’alerte.');
    ensure(
      ['Incident', 'Activité autorisée', 'À vérifier', 'Faux positif'].includes(verdict),
      'Qualification invalide.',
    );
    ensure(
      ['T1059.001', 'T1547.001', 'T1059.003', 'Non établi'].includes(mapping),
      'Technique inconnue.',
    );
    a.mapping = mapping;
    a.classification = verdict;
    a.status = 'Qualifiée';
    record(L, a.host, 'Qualification', id + ' • ' + verdict + ' • ' + mapping);
  }
  function close(L, id) {
    const a = inspect(L, id);
    ensure(
      a.status === 'Qualifiée' && a.notes.length,
      'Ajoute une conclusion à l’alerte qualifiée.',
    );
    ensure(
      a.classification !== 'À vérifier',
      'L’enquête nécessite encore des vérifications.',
    );
    ensure(
      a.classification !== 'Incident' || machine(L, a.host).cleared,
      'La remédiation doit être validée avant clôture.',
    );
    a.status = 'Clôturée';
    record(L, a.host, 'Clôture', id);
  }
  function respond(L, h, action, reason) {
    const a = Object.values(L.alerts).find((x) => x.host === h.name);
    ensure(a, 'Aucun mandat d’intervention pour cet appareil.');
    ensure(observed(L, h), 'Canal de gestion indisponible.');
    ensure(reason === a.ticket, 'Indique la référence du ticket de ce poste.');
    switch (action) {
      case 'Isoler':
        ensure(!h.isolated, 'Le poste est déjà isolé.');
        h.isolated = true;
        h.cleared = false;
        h.capture = null;
        break;
      case 'Ouvrir':
        ensure(
          h.isolated,
          'Le mandat de réponse en direct exige ici un isolement confirmé.',
        );
        ensure(!h.session, 'Session déjà ouverte.');
        h.session = true;
        break;
      case 'Collecter':
        ensure(h.session && h.isolated, 'Ouvre la session de réponse en direct.');
        h.capture = {
          ticket: reason,
          time: L.now,
          ref: 'COL-' + (L.rev + 1),
          items: clone(trace(L, a)),
          host: h.name,
          operator: 'Quentin',
        };
        break;
      case 'Fermer':
        ensure(h.session, 'Aucune session ouverte.');
        h.session = false;
        break;
      case 'Valider':
        ensure(
          h.capture && !h.session && h.isolated,
          'Conserve les traces puis ferme la session avant le contrôle.',
        );
        ensure(
          a.notes.length && a.classification === 'Incident',
          'Documente l’incident et son traitement.',
        );
        h.cleared = true;
        break;
      case 'Reconnecter':
        ensure(
          h.cleared && h.isolated && !h.session,
          'Validation SOC requise avant la remise en réseau.',
        );
        h.isolated = false;
        break;
      default:
        throw new Error('Action non autorisée par le rôle de réponse.');
    }
    h.response.unshift(record(L, h.name, action, reason));
  }
  function exception(L, id, days, ref) {
    const a = inspect(L, id);
    ensure(
      id === 'A21' && ref === a.ticket,
      'Seul CHG-221 autorise une dérogation sur BIL-07.',
    );
    ensure(
      a.classification === 'Activité autorisée' && a.notes.length,
      'Documente le traitement autorisé avant de réduire le bruit.',
    );
    ensure(
      Number.isInteger(days) && days > 0 && days <= 7,
      'La revue est obligatoire sous sept jours.',
    );
    L.exceptions = L.exceptions.filter((x) => x.alert !== id);
    const e = record(L, a.host, 'Ajustement', ref);
    L.exceptions.push({
      alert: id,
      host: a.host,
      rule: a.rule,
      ref,
      expires: e.time + days * D,
      owner: a.owner,
      process: 'EXCEL.EXE',
      child: 'powershell.exe',
      document: 'Ventes.xlsm',
      signer: 'Aurora BI',
      status: 'Actif',
    });
  }
  function replay(L, id, seconds) {
    ensure(Object.hasOwn(rules, id), 'Sélectionne une règle.');
    ensure(
      Number.isInteger(seconds) && seconds >= 1 && seconds <= 300,
      'Fenêtre attendue entre 1 et 300 secondes.',
    );
    const hits = [];
    for (const h of Object.values(L.hosts)) {
      const events = L.timeline.filter((r) => r.name === h.name && !r.test);
      for (const x of events) {
        const parent = events.find((p) => p.pid === x.parent && p.code === 1);
        const officeChild =
          x.code === 1 &&
          x.image === 'powershell.exe' &&
          ['EXCEL.EXE', 'WINWORD.EXE'].includes(parent?.image);
        const net = events.find(
          (y) =>
            y.code === 3 &&
            y.guid === x.guid &&
            y.time >= x.time &&
            y.time - x.time <= seconds * 1000,
        );
        if (
          (id === 'R17' && officeChild) ||
          (id === 'R24' && x.code === 13) ||
          (id === 'R31' && officeChild && net)
        ) {
          const ex = L.exceptions.find(
            (z) =>
              z.host === h.name &&
              z.rule === id &&
              z.expires > L.now &&
              z.process === parent?.image &&
              x.image === z.child &&
              parent.detail === z.document &&
              x.detail.includes(z.ref) &&
              x.scriptSigner === z.signer,
          );
          hits.push({
            host: h.name,
            uid: x.uid,
            pid: x.pid,
            image: x.image,
            parent: parent?.image,
            elapsed: net ? (net.time - x.time) / 1000 : null,
            decision: ex ? 'Journal seul' : 'Alerte',
            ref: ex?.ref || '—',
          });
        }
      }
    }
    return hits;
  }
  function publish(L, id, seconds) {
    const hits = replay(L, id, seconds);
    ensure(
      hits.some((x) => x.decision === 'Alerte'),
      'Aucun témoin positif conservé.',
    );
    L.rules[id].window = seconds;
    L.rules[id].result = clone(hits);
    record(L, id, 'Publication', seconds + ' s');
  }
  function observe(L, kind, id) {
    if (kind === 'ligne')
      ensure(
        L.timeline.some((r) => r.uid === id),
        'Événement absent.',
      );
    else if (kind === 'alerte') inspect(L, id);
    else if (kind === 'contrôle')
      ensure(Object.hasOwn(policies, id), 'Contrôle inconnu.');
    else if (kind === 'poste') machine(L, id);
    else throw new Error('Objet inconnu.');
    ev(L, kind, { id });
    L.seen = L.seen || {};
    L.seen[kind + id] = true;
  }
  function measureValid(L, h, profile = 'Socle') {
    const last = L.reports.find((r) => r.host === h.name && r.profile === profile);
    return (
      !!last &&
      last.pass === last.total &&
      findings(L, h, profile).every((x) => x.status === 'Conforme')
    );
  }
  function events(L, h) {
    return L.timeline
      .filter((x) => x.name === h.name)
      .map((x) => ({
        TimeCreated: new Date(x.time),
        Id: x.code,
        ProviderName:
          {
            Sysmon: 'Microsoft-Windows-Sysmon',
            Security: 'Microsoft-Windows-Security-Auditing',
            WinInit: 'Microsoft-Windows-Wininit',
            Defender: 'Microsoft-Windows-Windows Defender',
            AppLocker: 'Microsoft-Windows-AppLocker',
            CodeIntegrity: 'Microsoft-Windows-CodeIntegrity',
          }[x.origin] || 'Microsoft-Windows-Sense',
        LogName:
          {
            Sysmon: 'Microsoft-Windows-Sysmon/Operational',
            Security: 'Security',
            WinInit: 'System',
            Defender: 'Microsoft-Windows-Windows Defender/Operational',
            AppLocker: 'Microsoft-Windows-AppLocker/EXE and DLL',
            CodeIntegrity: 'Microsoft-Windows-CodeIntegrity/Operational',
          }[x.origin] || 'Microsoft-Windows-SENSE/Operational',
        Message: x.image + ' • ' + x.detail,
        MachineName: x.name,
        RecordId: x.uid,
        LevelDisplayName: 'Information',
      }))
      .sort((a, b) => b.TimeCreated - a.TimeCreated);
  }
  function deviceStatus(L, h) {
    const fresh = h.settings.signatures === 'À jour';
    const av = h.settings.av === 'Actif';
    const upd = new Date(L.now - (fresh ? H : 72 * H));
    // Propriétés dans l'ordre alphabétique, comme la sortie réelle de Get-MpComputerStatus (extrait)
    return {
      AMEngineVersion: '1.1.25110.1',
      AMProductVersion: '4.18.25110.5',
      AMRunningMode: 'Normal',
      AMServiceEnabled: true,
      AntispywareEnabled: true,
      AntispywareSignatureAge: fresh ? 0 : 3,
      AntivirusEnabled: av,
      AntivirusSignatureAge: fresh ? 0 : 3,
      AntivirusSignatureLastUpdated: upd,
      AntivirusSignatureVersion: fresh ? '1.441.512.0' : '1.441.287.0',
      BehaviorMonitorEnabled: true,
      ComputerID: gid(h.name),
      ComputerState: 0,
      DefenderSignaturesOutOfDate: !fresh,
      IoavProtectionEnabled: true,
      IsTamperProtected: h.settings.tamper === 'Actif',
      NISEnabled: true,
      OnAccessProtectionEnabled: av,
      QuickScanAge: 1,
      RealTimeProtectionEnabled: av,
      TamperProtectionSource: h.settings.tamper === 'Actif' ? 'ATP' : 'N/A',
    };
  }
  function preference(h) {
    return {
      ExclusionPath: h.exclusions.map((x) => x.path),
      AttackSurfaceReductionRules_Ids: [office],
      AttackSurfaceReductionRules_Actions: [
        { Désactivé: 0, Audit: 2, Blocage: 1 }[h.settings.asr],
      ],
      MAPSReporting: h.settings.cloud === 'Actif' ? 2 : 0,
    };
  }
  function volume(h) {
    return {
      MountPoint: 'C:',
      VolumeType: 'OperatingSystem',
      VolumeStatus: 'FullyEncrypted',
      EncryptionPercentage: 100,
      ProtectionStatus: h.settings.bitlocker === 'Protégé' ? 'On' : 'Off',
      EncryptionMethod: 'XtsAes256',
      KeyProtector: [
        { KeyProtectorId: '{3F0C1E62-55A1-4C1B-9E7D-0A41B7C2D9E1}', KeyProtectorType: 'Tpm' },
        { KeyProtectorId: '{8A41D2F7-6C3B-4E85-B1F0-2D9C7E5A4B13}', KeyProtectorType: 'RecoveryPassword' },
      ],
    };
  }
  function guard(h) {
    return {
      VirtualizationBasedSecurityStatus: 2,
      SecurityServicesConfigured:
        (h.pending.guard || h.settings.guard) === 'Actif' ? [1, 2] : [2],
      SecurityServicesRunning: h.settings.guard === 'Actif' ? [1, 2] : [2],
    };
  }
  function processes(L, h) {
    return L.timeline
      .filter((x) => x.name === h.name && x.code === 1 && !x.test)
      .map((x) => ({
        Id: x.pid,
        ProcessName: x.image.replace(/\.exe$/i, ''),
        ParentId: x.parent,
        StartTime: new Date(x.time),
        Path: 'C:\\…\\' + x.image,
        ProcessGuid: x.guid,
      }));
  }
  // ===================================================================== vocabulaire Microsoft Defender (portail localisé en français)
  const people = {
    Quentin: 'quentin@aurora-sport.fr',
    Léa: 'lea@aurora-sport.fr',
    Hugo: 'hugo@aurora-sport.fr',
    Sofiane: 'sofiane@aurora-sport.fr',
  };
  const defender = {
    A17: { incident: 1417, incidentName: 'Exécution multi-étapes impliquant un point de terminaison', name: 'Une application Office a lancé un processus PowerShell suspect', categories: ['Exécution', 'Commande et contrôle'], priority: 78 },
    A21: { incident: 1421, incidentName: 'Exécution impliquant un point de terminaison', name: 'Une application Office a lancé un processus PowerShell', categories: ['Exécution'], priority: 41 },
    A24: { incident: 1424, incidentName: 'Persistance impliquant un point de terminaison', name: 'Ajout d’une valeur d’exécution automatique dans le registre', categories: ['Persistance'], priority: 22 },
    A31: { incident: 1431, incidentName: 'Exécution multi-étapes impliquant un point de terminaison', name: 'Connexion réseau suspecte après le lancement de PowerShell par Office', categories: ['Exécution', 'Commande et contrôle'], priority: 92 },
  };
  const ruleNames = {
    R17: 'Aurora · Application Office lançant un interpréteur',
    R24: 'Aurora · Modification d’une clé d’exécution automatique',
    R31: 'Aurora · Connexion réseau après PowerShell lancé par Office',
  };
  // Correspondances entre le vocabulaire du modèle et celui de Microsoft Defender / Microsoft Graph
  const verdictToGraph = { Incident: 'truePositive', 'Activité autorisée': 'informationalExpectedActivity', 'Faux positif': 'falsePositive', 'À vérifier': 'unknown' };
  const verdictToFr = { Incident: 'Vrai positif', 'Activité autorisée': 'Informatif, activité attendue', 'Faux positif': 'Faux positif', 'À vérifier': 'Non défini' };
  const statusToGraph = (a) => (a.status === 'Clôturée' ? 'resolved' : a.status === 'Nouvelle' ? 'new' : 'inProgress');
  const statusToFr = (a) => (a.status === 'Clôturée' ? 'Résolu' : a.status === 'Nouvelle' ? 'Nouveau' : 'En cours');
  const sevToFr = (s) => (s === 'Critique' || s === 'Haute' ? 'Élevé' : s === 'Moyenne' ? 'Moyen' : 'Faible');
  const sevToGraph = (s) => (s === 'Critique' || s === 'Haute' ? 'high' : s === 'Moyenne' ? 'medium' : 'low');
  function fqdn(name) {
    return String(name).toLowerCase() + '.' + PW.DOMAIN_DNS;
  }
  function hostFromDns(v) {
    const n = String(v || '').toUpperCase().replace(/\.AURORA\.LOCAL$/, '');
    return hosts.includes(n) ? n : null;
  }
  function ownerFromUpn(v) {
    const s = String(v || '').trim().toLowerCase();
    return Object.keys(people).find((k) => people[k] === s || norm(k) === norm(s)) || null;
  }

  // ===================================================================== repérage avancé (sous-ensemble KQL)
  const huntTables = {
    DeviceProcessEvents: ['Timestamp', 'DeviceName', 'ActionType', 'FileName', 'ProcessId', 'ProcessCommandLine', 'InitiatingProcessFileName', 'InitiatingProcessId', 'AccountName', 'ReportId'],
    DeviceNetworkEvents: ['Timestamp', 'DeviceName', 'ActionType', 'RemoteIP', 'RemotePort', 'RemoteUrl', 'Protocol', 'InitiatingProcessFileName', 'InitiatingProcessId', 'ReportId'],
    DeviceRegistryEvents: ['Timestamp', 'DeviceName', 'ActionType', 'RegistryKey', 'RegistryValueName', 'RegistryValueData', 'InitiatingProcessFileName', 'InitiatingProcessId', 'ReportId'],
    DeviceFileEvents: ['Timestamp', 'DeviceName', 'ActionType', 'FileName', 'FolderPath', 'InitiatingProcessFileName', 'InitiatingProcessId', 'ReportId'],
    DeviceEvents: ['Timestamp', 'DeviceName', 'ActionType', 'FileName', 'InitiatingProcessFileName', 'InitiatingProcessId', 'AdditionalFields', 'ReportId'],
  };
  const userOf = { 'ADM-QL01': 'quentin', 'COM-TH01': 'thomas', 'SD-LEA01': 'hugo', 'BIL-07': 'lea', 'BIL-08': 'sofiane', 'CAISSE-02': 'hugo' };
  function cmdline(r) {
    const u = userOf[r.name] || 'public';
    if (r.image === 'powershell.exe' && /CHG-221/.test(r.detail)) return 'powershell.exe -ExecutionPolicy AllSigned -File "\\\\srv-fic01\\BI\\Export-Ventes.ps1"';
    if (r.image === 'powershell.exe') return 'powershell.exe -NoProfile -WindowStyle Hidden -EncodedCommand SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQAIABOAGUAdAAuAFcAZQBiAEMAbABpAGUAbgB0ACkA…';
    if (r.image === 'WINWORD.EXE') return '"WINWORD.EXE" /n "C:\\Users\\' + u + '\\Downloads\\' + r.detail + '"';
    if (r.image === 'EXCEL.EXE') return '"EXCEL.EXE" "\\\\srv-fic01\\BI\\' + r.detail + '"';
    if (r.image === 'SupportUpdate.exe') return '"C:\\Program Files\\Ondalis\\Support\\SupportUpdate.exe" /silent /tray';
    if (r.image === 'msedge.exe') return '"msedge.exe" https://portail.aurora-sport.fr/';
    return r.image;
  }
  function huntRow(L, r) {
    const base = { Timestamp: fmtIso(r.time), DeviceName: fqdn(r.name), ReportId: r.uid, _uid: r.uid, _host: r.name, _code: r.code };
    if (r.code === 1 || r.code === 4688)
      return ['DeviceProcessEvents', { ...base, ActionType: 'ProcessCreated', FileName: r.image, ProcessId: r.pid, ProcessCommandLine: cmdline(r), InitiatingProcessFileName: r.parentImage || (L.timeline.find((p) => p.name === r.name && p.pid === r.parent && p.code === 1) || {}).image || '', InitiatingProcessId: r.parent, AccountName: userOf[r.name] || 'system' }];
    if (r.code === 3) {
      const refused = /refus/.test(r.detail);
      return ['DeviceNetworkEvents', { ...base, ActionType: refused ? 'ConnectionFailed' : 'ConnectionSuccess', RemoteIP: r.ip || '', RemotePort: r.port || 443, RemoteUrl: r.ip === '192.0.2.44' ? 'invitation.example' : r.ip === '10.26.4.20' ? 'intranet.aurora.local' : '', Protocol: 'Tcp', InitiatingProcessFileName: r.image, InitiatingProcessId: r.pid }];
    }
    if (r.code === 13)
      return ['DeviceRegistryEvents', { ...base, ActionType: 'RegistryValueSet', RegistryKey: 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', RegistryValueName: /SupportTray/.test(r.detail) ? 'SupportTray' : r.test ? 'PortalPrefs' : 'Updater', RegistryValueData: r.detail, InitiatingProcessFileName: r.image, InitiatingProcessId: r.pid }];
    if (r.code === 11)
      return ['DeviceFileEvents', { ...base, ActionType: 'FileCreated', FileName: /Rapport/.test(r.detail) ? 'Rapport.pdf' : 'cache.tmp', FolderPath: 'C:\\Users\\' + (userOf[r.name] || 'public') + '\\AppData\\Local\\Temp', InitiatingProcessFileName: r.image, InitiatingProcessId: r.pid }];
    if (r.code === 1122 || r.code === 22)
      return ['DeviceEvents', { ...base, ActionType: r.code === 1122 ? 'AsrOfficeChildProcessAudited' : 'DnsQueryResponse', FileName: r.image, InitiatingProcessFileName: r.code === 1122 ? r.parentImage || (L.timeline.find((p) => p.name === r.name && p.pid === r.parent && p.code === 1) || {}).image || '' : r.image, InitiatingProcessId: r.code === 1122 ? r.parent : r.pid, AdditionalFields: r.code === 22 ? '{"DnsQueryString":"' + r.detail + '"}' : '{"IsAudit":true}' }];
    return [null, null];
  }
  function kqlErr(msg) {
    const e = new Error(msg);
    e.kql = true;
    return e;
  }
  function splitTop(s, sep) {
    const out = [];
    let cur = '', q = null;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { cur += c; if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (s.startsWith(sep, i) && (sep !== ' and ' || true)) { out.push(cur); cur = ''; i += sep.length - 1; continue; }
      cur += c;
    }
    out.push(cur);
    return out.map((x) => x.trim()).filter((x) => x !== '');
  }
  function kqlValue(raw) {
    const t = raw.trim();
    if (/^(["']).*\1$/.test(t)) return t.slice(1, -1).replace(/\\\\/g, '\\');
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
    throw kqlErr("Failed to resolve scalar expression named '" + t + "'");
  }
  function kqlCond(cols, cond) {
    const m = cond.match(/^([A-Za-z_]\w*)\s+(==|!=|=~|!~|has_any|has|!has|contains|!contains|startswith|endswith|in~|in|>=|<=|>|<)\s+(.+)$/);
    if (!m) throw kqlErr("Syntax error: unable to parse the condition '" + cond + "'");
    const [, col, op, rhs] = m;
    if (!cols.includes(col)) throw kqlErr("Failed to resolve scalar expression named '" + col + "'");
    let vals;
    if (op === 'in' || op === 'in~' || op === 'has_any') {
      const inner = rhs.trim().replace(/^\(/, '').replace(/\)$/, '');
      vals = splitTop(inner, ',').map(kqlValue);
    } else vals = [kqlValue(rhs)];
    const low = (x) => String(x).toLowerCase();
    return (row) => {
      const v = row[col];
      const sv = String(v == null ? '' : v);
      switch (op) {
        case '==': return vals.some((x) => (typeof x === 'number' ? Number(v) === x : sv === String(x)));
        case '!=': return !vals.some((x) => (typeof x === 'number' ? Number(v) === x : sv === String(x)));
        case '=~': return low(sv) === low(vals[0]);
        case '!~': return low(sv) !== low(vals[0]);
        case 'in': return vals.some((x) => sv === String(x));
        case 'in~': return vals.some((x) => low(sv) === low(x));
        case 'has': case 'contains': return low(sv).includes(low(vals[0]));
        case 'has_any': return vals.some((x) => low(sv).includes(low(x)));
        case '!has': case '!contains': return !low(sv).includes(low(vals[0]));
        case 'startswith': return low(sv).startsWith(low(vals[0]));
        case 'endswith': return low(sv).endsWith(low(vals[0]));
        case '>': return Number(v) > Number(vals[0]);
        case '<': return Number(v) < Number(vals[0]);
        case '>=': return Number(v) >= Number(vals[0]);
        case '<=': return Number(v) <= Number(vals[0]);
      }
      return false;
    };
  }
  function hunt(L, text) {
    const src = String(text || '').replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
    if (!src) throw kqlErr('Query could not be parsed: the query is empty.');
    const stages = splitTop(src, '|');
    const table = stages.shift();
    if (!huntTables[table]) throw kqlErr("Failed to resolve table or column expression named '" + table + "'");
    let cols = huntTables[table].slice();
    let rows = L.timeline
      .map((r) => huntRow(L, r))
      .filter(([t]) => t === table)
      .map(([, row]) => row)
      .sort((a, b) => (a.Timestamp < b.Timestamp ? 1 : -1));
    let count = null;
    let summarized = false;
    for (const st of stages) {
      const m = st.match(/^(\w+)\s*(.*)$/);
      const op = m ? m[1].toLowerCase() : '';
      const arg = m ? m[2].trim() : '';
      if (op === 'where') {
        const tests = splitTop(arg, ' and ').map((c) => kqlCond(cols, c));
        rows = rows.filter((r) => tests.every((t) => t(r)));
      } else if (op === 'project') {
        const want = arg.split(',').map((x) => x.trim()).filter(Boolean);
        want.forEach((c) => { if (!cols.includes(c)) throw kqlErr("Failed to resolve scalar expression named '" + c + "'"); });
        cols = want;
      } else if (op === 'take' || op === 'limit') {
        const n = Number(arg);
        if (!Number.isInteger(n) || n < 0) throw kqlErr("Syntax error: '" + op + "' expects a positive integer");
        rows = rows.slice(0, n);
      } else if (op === 'order' || op === 'sort') {
        const mm = arg.match(/^by\s+(\w+)(?:\s+(asc|desc))?$/i);
        if (!mm || !cols.includes(mm[1])) throw kqlErr("Syntax error: unable to parse '" + st + "'");
        const k = mm[1], dir = /asc/i.test(mm[2] || '') ? 1 : -1;
        rows = rows.slice().sort((a, b) => (a[k] > b[k] ? dir : a[k] < b[k] ? -dir : 0));
      } else if (op === 'count') {
        count = rows.length;
      } else if (op === 'summarize') {
        // sous-ensemble : summarize [Nom =] count() [by Col1, Col2]
        const mm = arg.match(/^(?:(\w+)\s*=\s*)?count\(\s*\)\s*(?:by\s+(.+))?$/i);
        if (!mm) throw kqlErr("Syntax error: only 'summarize count() by <column>' is supported in this lab");
        const name = mm[1] || 'count_';
        const keys = mm[2] ? mm[2].split(',').map((x) => x.trim()).filter(Boolean) : [];
        keys.forEach((c) => { if (!cols.includes(c)) throw kqlErr("Failed to resolve scalar expression named '" + c + "'"); });
        const groups = new Map();
        rows.forEach((r) => {
          const k = JSON.stringify(keys.map((c) => r[c]));
          if (!groups.has(k)) groups.set(k, Object.assign(Object.fromEntries(keys.map((c) => [c, r[c]])), { [name]: 0 }));
          groups.get(k)[name]++;
        });
        rows = [...groups.values()];
        cols = keys.concat(name);
        summarized = true;
      } else throw kqlErr("Syntax error: the operator '" + op + "' is not supported in this lab (where, project, summarize, take, order by, count).");
    }
    ev(L, 'chasse', { table, n: rows.length, sum: summarized });
    if (count != null) return { table, cols: ['Count'], rows: [{ Count: count }], hits: rows };
    return { table, cols, rows, hits: rows };
  }
  // « Lier à l'incident » : rattache comme preuves les lignes qui portent le processus de l'alerte ouverte du poste
  function linkEvidence(L, rows) {
    const linked = [];
    for (const a of Object.values(L.alerts)) {
      if (a.status === 'Clôturée') continue;
      for (const r of rows) {
        if (r._host !== a.host) continue;
        const pid = r._code === 1 ? r.ProcessId : r.InitiatingProcessId;
        if (pid !== a.pid || !trace(L, a).some((x) => x.uid === r._uid)) continue;
        if (!a.evidence.includes(r._uid)) {
          pin(L, a.id, r._uid);
          linked.push({ alert: a.id, uid: r._uid });
        }
      }
    }
    return linked;
  }
  function restrictApps(L, h, on, reason) {
    ensure(observed(L, h), 'Canal de gestion indisponible.');
    ensure(typeof reason === 'string' && reason.trim().length >= 3, 'Un commentaire est obligatoire.');
    ensure(!!h.restricted !== !!on, on ? 'L’exécution est déjà restreinte.' : 'Aucune restriction en cours.');
    h.restricted = !!on;
    h.response.unshift(record(L, h.name, on ? 'Restreindre' : 'Lever la restriction', reason.trim()));
  }
  function scan(L, h, type, reason) {
    ensure(observed(L, h), 'Canal de gestion indisponible.');
    const a = Object.values(L.alerts).find((x) => x.host === h.name);
    if (a && h.isolated && h.capture && !h.session && !h.cleared && reason === a.ticket) {
      respond(L, h, 'Valider', reason);
      return 'validation';
    }
    record(L, h.name, 'Analyse antivirus', (type || 'Rapide') + ' • aucune menace active');
    return 'scan';
  }
  // Collecte du package d'examen : ouverture, collecte et fermeture du canal en une seule action
  function investigationPackage(L, h, reason) {
    ensure(h.isolated, 'Le mandat de réponse en direct exige ici un isolement confirmé.');
    ensure(!h.session, 'Une session de réponse en direct est déjà ouverte : utilise-la ou ferme-la.');
    respond(L, h, 'Ouvrir', reason);
    respond(L, h, 'Collecter', reason);
    respond(L, h, 'Fermer', reason);
  }

  function snapshot(L) {
    return JSON.stringify(L);
  }
  function restore(spec, snap) {
    const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap);
    if (!L?.hosts || L.lab !== spec.n) return base(spec);
    return L;
  }
  Object.assign(PW, {
    policies,
    office,
    hosts,
    modes,
    reboot,
    rings,
    rules,
    base,
    machine,
    inspect,
    record,
    trace,
    parentChain,
    findings,
    score,
    ready,
    audit,
    delta,
    set,
    restart,
    removePath,
    test,
    repair,
    rollout,
    observed,
    pin,
    has,
    assign,
    comment,
    classify,
    close,
    respond,
    exception,
    replay,
    publish,
    observe,
    measureValid,
    events,
    deviceStatus,
    preference,
    volume,
    guard,
    processes,
    sample,
    snapshot,
    restore,
    people,
    defender,
    ruleNames,
    verdictToGraph,
    verdictToFr,
    statusToGraph,
    statusToFr,
    sevToFr,
    sevToGraph,
    fqdn,
    hostFromDns,
    ownerFromUpn,
    huntTables,
    hunt,
    linkEvidence,
    restrictApps,
    scan,
    investigationPackage,
  });
})(typeof window !== 'undefined' ? window : globalThis);
