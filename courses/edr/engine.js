(function (G) {
  'use strict';
  const PW = G.EDR;
  const { MIN, H, D, gid, sidOf, thumbOf, norm, clone, pad } = PW.util;
  const {
    isWinHost,
    normPath,
    baseName,
    fsNode,
    fsMkdir,
    fsWrite,
    fsRead,
    fsDelete,
    fsList,
  } = PW.fs;

  // Interpréteur PowerShell partagé avec le cours PowerShell, profil de poste restreint.
  const {
    parse,
    parseScript,
    Parser,
    PSError,
    ReturnSignal,
    BreakSignal,
    ContinueSignal,
  } = PW.parser;

  // ===================================================================== système de types et valeurs .NET / PowerShell
  const T = (t, o) => {
    Object.defineProperty(o, '__t', {
      value: t,
      enumerable: false,
      writable: true,
      configurable: true,
    });
    return o;
  };

  const isObj = (v) =>
    v !== null &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    !(v instanceof Date) &&
    !v.__sb;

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
    PSSessionConfiguration:
      'Microsoft.PowerShell.Commands.PSSessionConfigurationCommands#PSSessionConfiguration',
    ADUser: 'Microsoft.ActiveDirectory.Management.ADUser',
    ADGroup: 'Microsoft.ActiveDirectory.Management.ADGroup',
    ADComputer: 'Microsoft.ActiveDirectory.Management.ADComputer',
    ADOrganizationalUnit: 'Microsoft.ActiveDirectory.Management.ADOrganizationalUnit',
    ADPrincipal: 'Microsoft.ActiveDirectory.Management.ADPrincipal',
    ADDomain: 'Microsoft.ActiveDirectory.Management.ADDomain',
    AuthContext: 'Microsoft.Graph.PowerShell.Authentication.AuthContext',
    SecretVaultInfo: 'Microsoft.PowerShell.SecretManagement.SecretVaultInfo',
    SecretInformation: 'Microsoft.PowerShell.SecretManagement.SecretInformation',
    ScheduledTask:
      'Microsoft.Management.Infrastructure.CimInstance#Root/Microsoft/Windows/TaskScheduler/MSFT_ScheduledTask',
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
    if (t.startsWith('Win32_'))
      return 'Microsoft.Management.Infrastructure.CimInstance#root/cimv2/' + t;
    return t;
  }

  const fmtDate = (d) =>
    `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  const isoDate = (d) => d.toISOString().replace(/\.\d+Z$/, 'Z');

  function toDate(v) {
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(v);
    if (typeof v === 'string') {
      const m =
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(
          v.trim(),
        );
      if (m)
        return new Date(
          Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)),
        );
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
    if (isObj(v) && v.__t === 'TimeSpan') return v._ms || v.TotalDays * D;
    const s = String(v || '').trim();
    // Format "90.00:00:00" ou "90" ou "01:30:00"
    const m1 = /^(\d+)\.(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
    if (m1) return +m1[1] * D + +m1[2] * H + +m1[3] * MIN + +(m1[4] || 0) * 1000;
    const m2 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
    if (m2) return +m2[1] * H + +m2[2] * MIN + +(m2[3] || 0) * 1000;
    if (/^\d+$/.test(s)) return +s * D;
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
      if (v.__t === 'TimeSpan')
        return `${v.Days}.${pad(v.Hours)}:${pad(v.Minutes)}:${pad(v.Seconds)}`;
      if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary')
        return 'System.Collections.Hashtable';
      if (v.__t === 'PSCustomObject')
        return (
          '@{' +
          Object.keys(v)
            .map((k) => `${k}=${toStr(v[k])}`)
            .join('; ') +
          '}'
        );
      if (
        v.__t === 'ADUser' ||
        v.__t === 'ADGroup' ||
        v.__t === 'ADComputer' ||
        v.__t === 'ADOrganizationalUnit'
      )
        return v.DistinguishedName || v.Name || '';
      if (v.__t === 'FileInfo' || v.__t === 'DirectoryInfo')
        return v.FullName || v.Name || '';
      if (v.__t === 'ErrorRecord')
        return v.Exception ? v.Exception.Message : v.Message || '';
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
        year: o.getUTCFullYear(),
        month: o.getUTCMonth() + 1,
        day: o.getUTCDate(),
        hour: o.getUTCHours(),
        minute: o.getUTCMinutes(),
        second: o.getUTCSeconds(),
        dayofweek: [
          'Sunday',
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
        ][o.getUTCDay()],
        date: new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth(), o.getUTCDate())),
        ticks: o.getTime() * 10000,
      };
      return m[name.toLowerCase()] ?? null;
    }
    if (isObj(o)) {
      if (o.__t === 'Hashtable' || o.__t === 'OrderedDictionary') {
        const k = Object.keys(o).find((x) => x.toLowerCase() === name.toLowerCase());
        if (k !== undefined) return o[k];
        if (/^count$/i.test(name)) return Object.keys(o).length;
        if (/^keys$/i.test(name)) return Object.keys(o);
        if (/^values$/i.test(name)) return Object.values(o);
        return null;
      }
      // Alias de propriété courants .NET (Process.Name == Process.ProcessName)
      if (o.__t === 'Process' && /^name$/i.test(name)) return o.ProcessName;
      if (o.__t === 'ServiceController' && /^servicename$/i.test(name)) return o.Name;
      const k = Object.keys(o).find((x) => x.toLowerCase() === name.toLowerCase());
      if (k !== undefined) return o[k];
      if (/^pstypenames$/i.test(name)) return [typeFull(o.__t), 'System.Object'];
      if (/^count$/i.test(name)) return 1;
      return null;
    }
    if (/^count$/i.test(name)) return 1;
    return null;
  }

  function setProp(o, name, v) {
    if (!isObj(o))
      throw new PSError(
        `The property '${name}' cannot be found on this object. Verify that the property exists and can be set.`,
      );
    const k = Object.keys(o).find((x) => x.toLowerCase() === name.toLowerCase()) || name;
    o[k] = v;
  }

  function compare(op, a, b, cs) {
    if (
      Array.isArray(a) &&
      !['contains', 'notcontains', 'in', 'notin', 'join', 'is', 'isnot'].includes(op)
    ) {
      return a.filter(
        (x) => truthy(compare(op, x, b, cs)) || (op === 'eq' && x === b && b === false),
      );
    }
    const S = (x) => (cs ? toStr(x) : toStr(x).toLowerCase());
    const coerce = (x, y) => {
      if (x instanceof Date) {
        const d = toDate(y);
        return [x.getTime(), d ? d.getTime() : NaN];
      }
      if (y instanceof Date) {
        const d = toDate(x);
        return [d ? d.getTime() : NaN, y.getTime()];
      }
      if (isObj(x) && x.__t === 'TimeSpan') return [x._ms, parseTimeSpanArg(y)];
      if (typeof x === 'number') return [x, Number(y)];
      if (typeof x === 'boolean')
        return [x, typeof y === 'string' ? /^(true|1|\$true)$/i.test(y) : !!y];
      if (x == null) return [null, y == null ? null : y];
      return [S(x), y == null ? null : S(y)];
    };
    switch (op) {
      case 'eq': {
        if (a == null || b == null) return (a == null) === (b == null);
        const [x, y] = coerce(a, b);
        return x === y;
      }
      case 'ne': {
        if (a == null || b == null) return (a == null) !== (b == null);
        const [x, y] = coerce(a, b);
        return x !== y;
      }
      case 'gt':
      case 'ge':
      case 'lt':
      case 'le': {
        if (a == null || b == null) return false;
        const [x, y] = coerce(a, b);
        return op === 'gt' ? x > y : op === 'ge' ? x >= y : op === 'lt' ? x < y : x <= y;
      }
      case 'like':
      case 'notlike': {
        const pat =
          '^' +
          toStr(b)
            .replace(/[.+^${}()|\\]/g, '\\$&')
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.') +
          '$';
        const r = new RegExp(pat, cs ? '' : 'i').test(toStr(a));
        return op === 'like' ? r : !r;
      }
      case 'match':
      case 'notmatch': {
        let m;
        try {
          m = new RegExp(toStr(b), cs ? '' : 'i').exec(toStr(a));
        } catch (e) {
          throw new PSError(`Invalid regular expression pattern: ${b}.`);
        }
        const r = !!m;
        return op === 'match' ? r : !r;
      }
      case 'contains':
      case 'notcontains': {
        const arr = Array.isArray(a) ? a : [a];
        const r = arr.some((x) => truthy(compare('eq', x, b, cs)));
        return op === 'contains' ? r : !r;
      }
      case 'in':
      case 'notin': {
        const arr = Array.isArray(b) ? b : [b];
        const r = arr.some((x) => truthy(compare('eq', a, x, cs)));
        return op === 'in' ? r : !r;
      }
      case 'replace': {
        const [pat, rep] = Array.isArray(b) ? b : [b, ''];
        return toStr(a).replace(new RegExp(toStr(pat), cs ? 'g' : 'gi'), toStr(rep));
      }
      case 'split':
        return toStr(a).split(new RegExp(toStr(b)));
      case 'join':
        return (Array.isArray(a) ? a : [a]).map(toStr).join(toStr(b));
      case 'f': {
        const args = Array.isArray(b) ? b : [b];
        return toStr(a).replace(/\{(\d+)(?::([^}]+))?\}/g, (_, idx, fmt) => {
          const val = args[Number(idx)];
          if (fmt && /^N(\d*)$/i.test(fmt))
            return Number(val).toFixed(Number(fmt.slice(1) || 2));
          if (fmt && /^F(\d*)$/i.test(fmt))
            return Number(val).toFixed(Number(fmt.slice(1) || 2));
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
        if (Object.prototype.hasOwnProperty.call(s.v, k)) {
          s.v[k] = val;
          return;
        }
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
        OS: h.os.caption + ' (' + h.os.version + ')',
        Platform: h.os.platform,
        PSCompatibleVersions: '{1.0, 2.0, 3.0, 4.0, 5.0, 5.1, 6.0, 7.0}',
        PSRemotingProtocolVersion: '2.3',
        SerializationVersion: '1.1.0.1',
        WSManStackVersion: win ? '3.0' : '3.0',
      });
    }
    if (n === 'error') return S.errors.slice().reverse();
    if (n === 'erroractionpreference')
      return sc.get('erroractionpreference') || 'Continue';
    if (n === 'whatifpreference') return sc.get('whatifpreference') || false;
    const v = sc.get(n);
    return v === undefined ? null : v;
  }

  function castVal(type, v) {
    const t = String(type || '')
      .replace(/^\[|\]$/g, '')
      .toLowerCase();
    switch (t) {
      case 'int':
      case 'int32':
      case 'int64':
      case 'long':
        return Math.round(Number(v) || 0);
      case 'double':
      case 'float':
      case 'decimal':
        return Number(v) || 0;
      case 'string':
        return toStr(v);
      case 'bool':
      case 'boolean':
        return truthy(v);
      case 'datetime':
        return toDate(v);
      case 'timespan':
        return makeTimeSpan(parseTimeSpanArg(v));
      case 'array':
      case 'object[]':
      case 'string[]':
        return Array.isArray(v) ? v : v == null ? [] : [v];
      case 'ordered':
        if (isObj(v)) {
          const o = T('OrderedDictionary', {});
          for (const k of Object.keys(v)) o[k] = v[k];
          return o;
        }
        return v;
      case 'pscustomobject':
        if (isObj(v)) {
          const o = T('PSCustomObject', {});
          for (const k of Object.keys(v)) o[k] = v[k];
          return o;
        }
        return v;
      case 'void':
        return undefined;
      default:
        return v;
    }
  }

  function typeIs(v, t) {
    t = String(t || '')
      .replace(/^\[|\]$/g, '')
      .toLowerCase();
    if (t === 'string') return typeof v === 'string';
    if (t === 'int' || t === 'int32' || t === 'int64')
      return typeof v === 'number' && Number.isInteger(v);
    if (t === 'double' || t === 'float') return typeof v === 'number';
    if (t === 'array' || t === 'object[]') return Array.isArray(v);
    if (t === 'datetime') return v instanceof Date;
    if (t === 'bool' || t === 'boolean') return typeof v === 'boolean';
    if (t === 'hashtable')
      return isObj(v) && (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary');
    if (t === 'pscustomobject') return isObj(v) && v.__t === 'PSCustomObject';
    if (t === 'securestring') return isObj(v) && v.__t === 'SecureString';
    return isObj(v) && typeFull(v.__t).toLowerCase().includes(t);
  }

  function evalExpr(sc, e) {
    switch (e.k) {
      case 'num':
        return e.v;
      case 'str':
        return e.v;
      case 'lit':
        return e.v;
      case 'typeLit':
        return e.name;
      case 'xstr':
        return interp(sc, e.raw);
      case 'var':
        return evalVar(sc, e);
      case 'sub': {
        const r = runStatements(sc, e.b);
        return r.length === 0 ? null : r.length === 1 ? r[0] : r;
      }
      case 'arr':
        return runStatements(sc, e.b);
      case 'paren': {
        if (e.p.k === 'assign') {
          runStatement(sc, e.p);
          return evalExpr(sc, e.p.target);
        }
        const r = e.p.k === 'pipe' ? runPipe(sc, e.p) : runStatement(sc, e.p);
        return r.length === 0 ? null : r.length === 1 ? r[0] : r;
      }
      case 'sb':
        return { __sb: true, body: e.body, src: e.src, sc };
      case 'hash': {
        const o = T('Hashtable', {});
        for (const [kNode, vNode] of e.pairs) {
          const key = toStr(evalExpr(sc, kNode));
          const r =
            vNode.k === 'pipe' ? runPipe(sc, vNode) : runStatement(sc, vNode) || [];
          o[key] =
            r.length === 0
              ? null
              : r.length === 1 &&
                  !(
                    vNode.els &&
                    vNode.els.length === 1 &&
                    vNode.els[0].k === 'expr' &&
                    vNode.els[0].e.k === 'arr'
                  )
                ? r[0]
                : r;
        }
        return o;
      }
      case 'array':
        return e.items.map((x) => evalExpr(sc, x));
      case 'range': {
        const a = Math.round(Number(evalExpr(sc, e.a))),
          b = Math.round(Number(evalExpr(sc, e.b)));
        const out = [],
          step = a <= b ? 1 : -1;
        for (let k = a; step > 0 ? k <= b : k >= b; k += step) {
          out.push(k);
          if (out.length > 5000) break;
        }
        return out;
      }
      case 'not':
        return !truthy(evalExpr(sc, e.a));
      case 'neg':
        return -Number(evalExpr(sc, e.a));
      case 'logic': {
        const a = truthy(evalExpr(sc, e.a));
        if (e.op === 'and') return a && truthy(evalExpr(sc, e.b));
        if (e.op === 'or') return a || truthy(evalExpr(sc, e.b));
        return a !== truthy(evalExpr(sc, e.b));
      }
      case 'cmp': {
        const a = evalExpr(sc, e.a),
          b = evalExpr(sc, e.b);
        if (e.op === 'is' || e.op === 'isnot') {
          const r = typeIs(a, toStr(b));
          return e.op === 'is' ? r : !r;
        }
        if (e.op === 'match' || e.op === 'notmatch') {
          let m = null;
          if (!Array.isArray(a)) {
            try {
              m = new RegExp(toStr(b), e.cs ? '' : 'i').exec(toStr(a));
            } catch (er) {
              throw new PSError(`Invalid regular expression pattern: ${b}.`);
            }
            if (m) {
              const mh = T('Hashtable', {});
              m.forEach((val, idx) => {
                mh[String(idx)] = val;
              });
              if (m.groups) Object.assign(mh, m.groups);
              sc.set('Matches', mh);
            }
          }
        }
        return compare(e.op, a, b, e.cs);
      }
      case 'arith': {
        const a = evalExpr(sc, e.a),
          b = evalExpr(sc, e.b);
        if (e.op === '+') {
          if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]);
          if (a instanceof Date && isObj(b) && b.__t === 'TimeSpan')
            return new Date(a.getTime() + b._ms);
          if (typeof a === 'string') return a + toStr(b);
          if (isObj(a) && (a.__t === 'Hashtable' || a.__t === 'OrderedDictionary'))
            return T(a.__t, Object.assign({}, a, b));
          return Number(a) + Number(b);
        }
        if (e.op === '-') {
          if (a instanceof Date && b instanceof Date)
            return makeTimeSpan(a.getTime() - b.getTime());
          if (a instanceof Date && isObj(b) && b.__t === 'TimeSpan')
            return new Date(a.getTime() - b._ms);
          return Number(a) - Number(b);
        }
        if (e.op === '*') {
          if (typeof a === 'string') return a.repeat(Math.max(0, Number(b)));
          return Number(a) * Number(b);
        }
        if (e.op === '/') {
          if (Number(b) === 0)
            throw new PSError('Attempted to divide by zero.', { id: 'RuntimeException' });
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
        const o = evalExpr(sc, e.o),
          i = evalExpr(sc, e.idx);
        if (o == null) return null;
        if (Array.isArray(o)) {
          if (Array.isArray(i)) return i.map((k) => o[k < 0 ? o.length + k : k]);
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
      case 'call':
        return callMethod(sc, e);
      case 'static':
        return evalStaticProp(sc, e.type, e.member);
      case 'cast':
        return castVal(e.type, evalExpr(sc, e.a));
    }
    throw new PSError('Unsupported expression in simulated PowerShell runtime.');
  }

  function interp(sc, raw) {
    let out = '',
      i = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (c === '\u0001') {
        out += raw[i + 1] === 'Q' ? '"' : '$';
        i += 2;
        continue;
      }
      if (c === '$' && raw[i + 1] === '(') {
        let depth = 0,
          k = i + 1;
        for (; k < raw.length; k++) {
          if (raw[k] === "'" || raw[k] === '"') {
            const qq = raw[k++];
            while (k < raw.length && raw[k] !== qq) {
              if (qq === '"' && raw[k] === '`') k++;
              k++;
            }
            continue;
          }
          if (raw[k] === '(') depth++;
          else if (raw[k] === ')') {
            depth--;
            if (!depth) break;
          }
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
    const t = type.replace(/^system\./, ''),
      m = member.toLowerCase();
    const nowMs = sc.S.L.now;
    if (t === 'datetime') {
      if (m === 'now' || m === 'utcnow') return new Date(nowMs);
      if (m === 'today') {
        const d = new Date(nowMs);
        d.setUTCHours(0, 0, 0, 0);
        return d;
      }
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
    const args = e.args.map((a) => evalExpr(sc, a));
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
        if (m === 'isnullorwhitespace')
          return args[0] == null || String(args[0]).trim() === '';
        if (m === 'join')
          return (Array.isArray(args[1]) ? args[1] : [args[1]])
            .map(toStr)
            .join(toStr(args[0]));
        if (m === 'format') return compare('f', args[0], args.slice(1), false);
      }
      if (t === 'datetime' && m === 'parse') return toDate(args[0]);
      if (t === 'timespan') {
        if (m === 'fromdays') return makeTimeSpan(Number(args[0]) * D);
        if (m === 'fromhours') return makeTimeSpan(Number(args[0]) * H);
        if (m === 'fromminutes') return makeTimeSpan(Number(args[0]) * MIN);
      }
      if (t === 'guid' && m === 'newguid')
        return gid('guid:' + Math.random() + ':' + sc.S.L.now);
      if (t === 'path' || t === 'io.path') {
        if (m === 'combine')
          return normPath(
            sc.S.L,
            sc.S.host,
            args.map(toStr).join(isWinHost(sc.S.L, sc.S.host) ? '\\' : '/'),
            sc.S.cwd,
          );
        if (m === 'getfilename') return baseName(toStr(args[0]));
        if (m === 'getextension') {
          const b = baseName(toStr(args[0]));
          const idx = b.lastIndexOf('.');
          return idx >= 0 ? b.slice(idx) : '';
        }
      }
      throw new PSError(
        `Method invocation failed because [${e.o.type}] does not contain a method named '${e.name}'.`,
      );
    }

    const o = evalExpr(sc, e.o);
    if (o == null)
      throw new PSError(
        `You cannot call a method on a null-valued expression (calling '${e.name}').`,
      );

    if (o instanceof Date) {
      if (m === 'adddays') return new Date(o.getTime() + Number(args[0]) * D);
      if (m === 'addhours') return new Date(o.getTime() + Number(args[0]) * H);
      if (m === 'addminutes') return new Date(o.getTime() + Number(args[0]) * MIN);
      if (m === 'addseconds') return new Date(o.getTime() + Number(args[0]) * 1000);
      if (m === 'addmonths') {
        const d = new Date(o.getTime());
        d.setUTCMonth(d.getUTCMonth() + Number(args[0]));
        return d;
      }
      if (m === 'addyears') {
        const d = new Date(o.getTime());
        d.setUTCFullYear(d.getUTCFullYear() + Number(args[0]));
        return d;
      }
      if (m === 'tostring') return args[0] ? formatDatePattern(o, args[0]) : fmtDate(o);
      if (m === 'toshortdatestring') return formatDatePattern(o, 'dd/MM/yyyy');
      if (m === 'touniversaltime' || m === 'tolocaltime') return o;
    }
    if (typeof o === 'string') {
      switch (m) {
        case 'toupper':
          return o.toUpperCase();
        case 'tolower':
          return o.toLowerCase();
        case 'trim':
          return args[0]
            ? o.replace(new RegExp(`^[${args[0]}]+|[${args[0]}]+$`, 'g'), '')
            : o.trim();
        case 'trimstart':
          return o.trimStart();
        case 'trimend':
          return o.trimEnd();
        case 'startswith':
          return o.toLowerCase().startsWith(toStr(args[0]).toLowerCase());
        case 'endswith':
          return o.toLowerCase().endsWith(toStr(args[0]).toLowerCase());
        case 'contains':
          return o.includes(toStr(args[0]));
        case 'replace':
          return o.split(toStr(args[0])).join(toStr(args[1] ?? ''));
        case 'split':
          return o.split(toStr(args[0] ?? ' '));
        case 'substring':
          return args.length > 1
            ? o.slice(Number(args[0]), Number(args[0]) + Number(args[1]))
            : o.slice(Number(args[0]));
        case 'indexof':
          return o.indexOf(toStr(args[0]));
        case 'padleft':
          return o.padStart(Number(args[0]), toStr(args[1] || ' '));
        case 'padright':
          return o.padEnd(Number(args[0]), toStr(args[1] || ' '));
        case 'tostring':
          return o;
        case 'gettype':
          return T('TypeInfo', { Name: 'String', FullName: 'System.String' });
      }
    }
    if (Array.isArray(o)) {
      if (m === 'contains')
        return o.some((x) => truthy(compare('eq', x, args[0], false)));
      if (m === 'where' && args[0] && args[0].__sb)
        return o.filter((x) => truthy(runSB(sc, args[0], x)));
      if (m === 'foreach' && args[0] && args[0].__sb)
        return o
          .map((x) => runSB(sc, args[0], x))
          .flat()
          .filter((x) => x !== null && x !== undefined);
      if (m === 'gettype')
        return T('TypeInfo', { Name: 'Object[]', FullName: 'System.Object[]' });
    }
    if (isObj(o)) {
      if (o.__t === 'PSCmdlet' && m === 'shouldprocess') {
        return typeof o.ShouldProcess === 'function'
          ? o.ShouldProcess(toStr(args[0]), args[1] != null ? toStr(args[1]) : undefined)
          : true;
      }
      if (o.__t === 'Hashtable' || o.__t === 'OrderedDictionary') {
        if (m === 'containskey' || m === 'contains')
          return Object.keys(o).some(
            (k) => k.toLowerCase() === toStr(args[0]).toLowerCase(),
          );
        if (m === 'add') {
          o[toStr(args[0])] = args[1];
          return undefined;
        }
        if (m === 'remove') {
          const k = Object.keys(o).find(
            (x) => x.toLowerCase() === toStr(args[0]).toLowerCase(),
          );
          if (k) delete o[k];
          return undefined;
        }
      }
      if (m === 'gettype')
        return T('TypeInfo', { Name: o.__t || 'PSObject', FullName: typeFull(o.__t) });
      if (m === 'tostring') return toStr(o);
    }
    if (typeof o === 'number' || typeof o === 'boolean') {
      if (m === 'tostring')
        return args[0] && typeof o === 'number' && /^N\d*$/i.test(args[0])
          ? o.toFixed(Number(String(args[0]).slice(1) || 2))
          : toStr(o);
      if (m === 'gettype')
        return T('TypeInfo', {
          Name: typeof o === 'number' ? 'Int32' : 'Boolean',
          FullName: typeof o === 'number' ? 'System.Int32' : 'System.Boolean',
        });
    }
    throw new PSError(
      `Method invocation failed because [${typeFull(o.__t)}] does not contain a method named '${e.name}'.`,
    );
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
      Exception: T('Exception', {
        Message: msg,
        Type: err.id || 'System.Management.Automation.RuntimeException',
      }),
      Message: msg,
      FullyQualifiedErrorId:
        err.id ||
        (err.cmd ? `${err.code || 'CommandError'},${err.cmd}` : 'RuntimeException'),
      CategoryInfo: err.cmd
        ? `InvalidOperation: (${err.cmd}:String)`
        : 'OperationStopped',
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
      const forceArray =
        st.val.k === 'pipe' &&
        st.val.els.length === 1 &&
        st.val.els[0].k === 'expr' &&
        (st.val.els[0].e.k === 'arr' || st.val.els[0].e.k === 'array');
      let val =
        r.length === 0
          ? forceArray
            ? []
            : null
          : r.length === 1 && !forceArray
            ? r[0]
            : r;
      if (st.op !== '=') {
        const old = evalExpr(sc, st.target);
        if (st.op === '+=') {
          val = Array.isArray(old)
            ? old.concat(Array.isArray(val) ? val : [val])
            : typeof old === 'string'
              ? old + toStr(val)
              : old == null
                ? val
                : Number(old) + Number(val);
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
        if (++guard > 5000)
          throw new PSError('Loop iteration limit exceeded in simulation.');
        if (st.cond) {
          const cr = runPipe(sc, st.cond);
          if (!truthy(cr.length === 1 ? cr[0] : cr)) break;
        }
        try {
          out.push(...runStatements(sc, st.body));
        } catch (sig) {
          if (sig instanceof BreakSignal) break;
          if (sig instanceof ContinueSignal) {
            if (st.step) runStatement(sc, st.step);
            continue;
          }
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
        if (++guard > 5000)
          throw new PSError('Loop iteration limit exceeded in simulation.');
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
            const op =
              st.mode === 'regex' ? 'match' : st.mode === 'wildcard' ? 'like' : 'eq';
            ok = truthy(compare(op, item, pv, false));
          }
          if (ok) {
            matched = true;
            const s2 = new Scope(sc.S, sc, { _: item });
            try {
              out.push(...runStatements(s2, cb));
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              throw sig;
            }
          }
        }
        if (!matched && st.defCase) {
          const s2 = new Scope(sc.S, sc, { _: item });
          try {
            out.push(...runStatements(s2, st.defCase));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            throw sig;
          }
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
        if (
          e instanceof ReturnSignal ||
          e instanceof BreakSignal ||
          e instanceof ContinueSignal
        ) {
          if (st.fin) out.push(...runStatements(sc, st.fin));
          throw e;
        }
        caughtErr =
          e instanceof PSError ? e : new PSError(e && e.message ? e.message : String(e));
      }
      if (caughtErr) {
        sc.S.errors.push(caughtErr);
        const rec = makeErrorRecord(caughtErr);
        let handled = false;
        for (const c of st.catches) {
          if (
            !c.types.length ||
            c.types.some((tp) =>
              (
                rec.FullyQualifiedErrorId +
                ' ' +
                rec.Exception.Type +
                ' ' +
                (caughtErr.type || '')
              )
                .toLowerCase()
                .includes(tp.toLowerCase().split('.').pop()),
            )
          ) {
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
      if (/^(true|false|null)$/i.test(target.name))
        throw new PSError(
          `Cannot overwrite variable ${target.name} because it is read-only or constant.`,
        );
      if (target.env) {
        sc.S.rootScope.set('env:' + target.name.toLowerCase(), toStr(val), true);
        return;
      }
      if (target.scopeHint === 'global' || target.scopeHint === 'script')
        sc.S.rootScope.set(target.name, val, true);
      else if (target.scopeHint === 'local' || target.scopeHint === 'private')
        sc.set(target.name, val, true);
      else sc.set(target.name, val, false);
    } else if (target.k === 'member') {
      setProp(evalExpr(sc, target.o), target.name, val);
    } else if (target.k === 'index') {
      const o = evalExpr(sc, target.o),
        i = evalExpr(sc, target.idx);
      if (Array.isArray(o)) o[Number(i)] = val;
      else setProp(o, toStr(i), val);
    }
  }

  const flat1 = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

  function runPipe(sc, pipe) {
    let input = null;
    for (let i = 0; i < pipe.els.length; i++) {
      const el = pipe.els[i];
      if (el.k === 'expr') {
        const v = evalExpr(sc, el.e);
        input =
          v === null ? (pipe.els.length === 1 ? [null] : []) : Array.isArray(v) ? v : [v];
        continue;
      }
      input = runCmd(sc, el, input, i === pipe.els.length - 1);
    }
    return (input || []).filter(
      (x) => x !== undefined && !(x === null && pipe.els.length > 1),
    );
  }

  // ===================================================================== liaison des paramètres & fonctions avancées
  const SWITCHES = new Set([
    'all',
    'nowelcome',
    'autosize',
    'descending',
    'unique',
    'notypeinformation',
    'force',
    'usedevicecode',
    'passthru',
    'wrap',
    'listavailable',
    'full',
    'detailed',
    'examples',
    'online',
    'confirm',
    'whatif',
    'sum',
    'average',
    'maximum',
    'minimum',
    'noelement',
    'asstring',
    'compress',
    'append',
    'casesensitive',
    'raw',
    'help',
    'recurse',
    'file',
    'directory',
    'codesigningcert',
    'list',
    'asplaintext',
    'defaultvault',
    'lockedout',
    'accountinactive',
    'accountexpired',
    'usersonly',
    'computersonly',
    'recursive',
    'runasvirtualaccount',
    'fragment',
    'noprofile',
    'noninteractive',
    'daily',
    'weekly',
    'atstartup',
    'once',
    'quiet',
    'newest',
    'error',
    'warning',
    'verbose',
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
    const extraSw = new Set(
      params.filter((p) => p.isSwitch).map((p) => p.name.toLowerCase()),
    );
    const b = boundArgs && boundArgs.named ? boundArgs : { named: {}, pos: [] };

    // Support de $PSCmdlet (ShouldProcess) si [CmdletBinding(SupportsShouldProcess)]
    const whatIfActive = !!(pget(b, 'WhatIf') || fnScope.get('whatifpreference'));
    const psCmdlet = T('PSCmdlet', {});
    psCmdlet.ShouldProcess = (target, action) => {
      const actTxt = action || cmdName || 'Opération';
      if (whatIfActive) {
        S.sideOut.push(
          `What if: Performing the operation "${actTxt}" on target "${target}".`,
        );
        PW.ev(S.L, 'whatif', { cmd: cmdName || actTxt, target: String(target) });
        return false;
      }
      return true;
    };
    fnScope.set('PSCmdlet', psCmdlet, true);
    if (whatIfActive) fnScope.set('WhatIfPreference', true, true);

    // Lier les paramètres déclarés
    let posIdx = 0;
    const pipeParam = params.find((p) => p.fromPipe || p.fromPipeProp);
    const bindBaseParams = () => {
      posIdx = 0;
      const psBound = T('Hashtable', {});
      for (const pm of params) {
        const k = pm.name.toLowerCase();
        let val;
        if (Object.prototype.hasOwnProperty.call(b.named, k)) {
          val = b.named[k];
          psBound[pm.name] = val;
        } else if (
          !pm.isSwitch &&
          posIdx < b.pos.length &&
          !(pm === pipeParam && pipeInput && pipeInput.length)
        ) {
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
          throw new PSError(
            `Cannot process command because of one or more missing mandatory parameters: ${pm.name}.`,
            { cmd: cmdName || 'Function', id: 'MissingMandatoryParameter' },
          );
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
    if (
      pm.validateNotNullOrEmpty &&
      (val === null ||
        val === undefined ||
        val === '' ||
        (Array.isArray(val) && !val.length))
    ) {
      throw new PSError(
        `Cannot validate argument on parameter '${pm.name}'. The argument is null or empty.`,
        { cmd: cmdName, id: 'ParameterArgumentValidationError' },
      );
    }
    if (pm.validateSet) {
      const check = (x) =>
        pm.validateSet.some((s) => s.toLowerCase() === toStr(x).toLowerCase());
      const arr = Array.isArray(val) ? val : [val];
      for (const x of arr) {
        if (!check(x)) {
          throw new PSError(
            `Cannot validate argument on parameter '${pm.name}'. The argument "${toStr(x)}" does not belong to the set "${pm.validateSet.join(',')}" specified by the ValidateSet attribute.`,
            { cmd: cmdName, id: 'ParameterArgumentValidationError' },
          );
        }
      }
    }
    if (pm.validateRange) {
      const n = Number(val);
      if (isNaN(n) || n < pm.validateRange[0] || n > pm.validateRange[1]) {
        throw new PSError(
          `Cannot validate argument on parameter '${pm.name}'. The ${val} argument is outside the [${pm.validateRange[0]}, ${pm.validateRange[1]}] range.`,
          { cmd: cmdName, id: 'ParameterArgumentValidationError' },
        );
      }
    }
    if (pm.validatePattern && !new RegExp(pm.validatePattern, 'i').test(toStr(val))) {
      throw new PSError(
        `Cannot validate argument on parameter '${pm.name}'. The argument "${toStr(val)}" does not match the "${pm.validatePattern}" pattern.`,
        { cmd: cmdName, id: 'ParameterArgumentValidationError' },
      );
    }
    return val;
  }

  // ===================================================================== formatage des sorties PowerShell
  const VIEWS = {
    ServiceController: ['Status', 'Name', 'DisplayName', 'StartType'],
    Process: ['Id', 'CPU', 'WS', 'ProcessName'],
    EventLogRecord: ['TimeCreated', 'Id', 'LevelDisplayName', 'ProviderName', 'Message'],
    FileInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
    DirectoryInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
    X509Certificate2: ['Thumbprint', 'Subject', 'NotAfter'],
    Signature: ['SignerCertificate', 'Status', 'Path'],
    PSSession: [
      'Id',
      'Name',
      'ComputerName',
      'ComputerType',
      'State',
      'ConfigurationName',
      'Transport',
    ],
    PSSessionConfiguration: [
      'Name',
      'PSVersion',
      'StartupScript',
      'RunAsUser',
      'Permission',
    ],
    ADUser: ['Name', 'SamAccountName', 'Enabled', 'Department', 'DistinguishedName'],
    ADGroup: ['Name', 'GroupScope', 'GroupCategory', 'DistinguishedName'],
    ADComputer: ['Name', 'DNSHostName', 'OperatingSystem', 'IPv4Address', 'Enabled'],
    ADOrganizationalUnit: ['Name', 'DistinguishedName'],
    ADPrincipal: ['Name', 'SamAccountName', 'objectClass', 'DistinguishedName'],
    MicrosoftGraphUser: ['DisplayName', 'Id', 'Mail', 'UserPrincipalName'],
    MicrosoftGraphGroup: ['DisplayName', 'Id', 'MailNickname', 'Description'],
    MicrosoftGraphSubscribedSku: [
      'SkuPartNumber',
      'SkuId',
      'ConsumedUnits',
      'PrepaidUnits',
    ],
    MicrosoftGraphDevice: [
      'DisplayName',
      'OperatingSystem',
      'TrustType',
      'IsCompliant',
      'AccountEnabled',
    ],
    MicrosoftGraphApplication: ['DisplayName', 'Id', 'AppId', 'SignInAudience'],
    MicrosoftGraphSignIn: [
      'CreatedDateTime',
      'UserPrincipalName',
      'AppDisplayName',
      'IPAddress',
      'ConditionalAccessStatus',
    ],
    MicrosoftGraphDirectoryObject: ['Id', 'DeletedDateTime'],
    SecretVaultInfo: ['Name', 'ModuleName', 'IsDefaultVault'],
    SecretInformation: ['Name', 'Type', 'VaultName'],
    ScheduledTask: ['TaskPath', 'TaskName', 'State'],
    CommandInfo: ['CommandType', 'Name', 'Version', 'Source'],
    ModuleInfo: ['ModuleType', 'Version', 'Name', 'ExportedCommands'],
    GroupInfo: ['Count', 'Name', 'Group'],
    HistoryInfo: ['Id', 'CommandLine'],
    ExecutionPolicyRow: ['Scope', 'ExecutionPolicy'],
    Win32_OperatingSystem: ['PSComputerName', 'Caption', 'Version', 'BuildNumber'],
    Win32_LogicalDisk: ['PSComputerName', 'DeviceID', 'VolumeName', 'Size', 'FreeSpace'],
    Win32_Service: ['PSComputerName', 'Name', 'State', 'StartMode'],
  };

  const LISTVIEW = new Set([
    'AuthContext',
    'ADDomain',
    'MeasureInfo',
    'TimeSpan',
    'MicrosoftGraphOrganization',
  ]);
  const W = 118;

  function cell(v) {
    if (v == null) return '';
    if (v instanceof Date) return fmtDate(v);
    if (Array.isArray(v))
      return (
        '{' +
        v
          .map((x) => (isObj(x) ? x.Name || x.SkuId || typeFull(x.__t) : toStr(x)))
          .join(', ') +
        '}'
      );
    if (isObj(v)) {
      if (v.__t === 'X509Certificate2') return v.Thumbprint;
      if (v.__t === 'MicrosoftGraphLicenseUnitsDetail') return `Enabled=${v.Enabled}`;
      if (v.__t === 'PSCustomObject') return toStr(v);
      if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary')
        return '{' + Object.keys(v).join(', ') + '}';
      return toStr(v);
    }
    return toStr(v);
  }

  function fmtTable(objs, cols) {
    if (!objs.length) return '';
    const rows = objs.map((o) =>
      cols.map((c) => cell(o == null ? null : getProp(o, c)).replace(/\r?\n/g, ' ')),
    );
    const nums = cols.map(
      (c, i) =>
        rows.every((r) => r[i] === '' || /^-?\d+(\.\d+)?$/.test(r[i])) &&
        rows.some((r) => r[i] !== ''),
    );
    const w = cols.map((c, i) => Math.max(c.length, ...rows.map((r) => r[i].length)));
    const total = () => w.reduce((a, b) => a + b, 0) + (w.length - 1) * 2;
    while (total() > W) {
      const mx = Math.max(...w);
      const j = w.lastIndexOf(mx);
      if (mx <= 10 || j < 0) break;
      w[j] = Math.max(10, w[j] - Math.ceil((total() - W) / 2));
    }
    const fit = (s, n, i) =>
      s.length > n
        ? s.slice(0, Math.max(1, n - 1)) + '…'
        : nums[i]
          ? s.padStart(n)
          : s.padEnd(n);
    const lines = [
      '',
      cols
        .map((c, i) => fit(c, w[i], i))
        .join('  ')
        .trimEnd(),
      cols
        .map((c, i) => fit('-'.repeat(c.length), w[i], i))
        .join('  ')
        .trimEnd(),
    ];
    for (const r of rows)
      lines.push(
        r
          .map((x, i) => fit(x, w[i], i))
          .join('  ')
          .trimEnd(),
      );
    lines.push('');
    return lines.join('\n');
  }

  function fmtList(objs, cols) {
    const out = [''];
    for (const o of objs) {
      const keys = cols && !cols.includes('*') ? cols : Object.keys(o);
      if (!keys.length) continue;
      const w = Math.max(...keys.map((k) => k.length));
      for (const k of keys) {
        out.push(
          k.padEnd(w) +
            ' : ' +
            cell(getProp(o, k)).replace(/\n/g, '\n' + ' '.repeat(w + 3)),
        );
      }
      out.push('');
    }
    return out.join('\n');
  }

  const fmtObj = (text) => T('Fmt', { __fmt: true, text });

  function render(values) {
    const vals = (values || []).filter((v) => v !== undefined && v !== null);
    if (!vals.length) return '';
    const out = [];
    let i = 0;
    while (i < vals.length) {
      const v = vals[i];
      if (isObj(v) && v.__fmt) {
        out.push(v.text);
        i++;
        continue;
      }
      if (!isObj(v)) {
        out.push(Array.isArray(v) ? v.map(toStr).join('\n') : toStr(v));
        i++;
        continue;
      }
      let j = i;
      while (
        j < vals.length &&
        isObj(vals[j]) &&
        !vals[j].__fmt &&
        vals[j].__t === v.__t &&
        (v.__t !== 'PSCustomObject' ||
          Object.keys(vals[j]).join(',') === Object.keys(v).join(','))
      )
        j++;
      const grp = vals.slice(i, j);
      i = j;
      if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') {
        for (const h of grp)
          out.push(
            fmtTable(
              Object.keys(h).map((k) => T('Row', { Name: k, Value: h[k] })),
              ['Name', 'Value'],
            ),
          );
        continue;
      }
      if (LISTVIEW.has(v.__t)) {
        out.push(fmtList(grp));
        continue;
      }
      const cols = VIEWS[v.__t] || Object.keys(v);
      if (!VIEWS[v.__t] && cols.length > 5) out.push(fmtList(grp, cols));
      else out.push(fmtTable(grp, cols));
    }
    return out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+/, '\n')
      .replace(/\n+$/, '');
  }

  // ===================================================================== constructeurs d'objets PowerShell du domaine Aurora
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
      Length: node.c ? node.c.length : node.size || 0,
      Name: name,
      BaseName: extIdx > 0 ? name.slice(0, extIdx) : name,
      Extension: extIdx >= 0 ? name.slice(extIdx) : '',
      DirectoryName: PW.fs.parentPath(null, 'ADM-QL01', node.path) || '',
      FullName: node.path,
      PSIsContainer: false,
    });
  }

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
      S.sideOut.push(
        `What if: Performing the operation "${action}" on target "${target}".`,
      );
      PW.ev(S.L, 'whatif', { cmd: action, target: String(target) });
      return false;
    }
    return true;
  }

  function handleCmdError(S, b, sc, err) {
    const ea = String(
      pget(b, 'ErrorAction', 'ea') || sc.get('erroractionpreference') || 'Continue',
    ).toLowerCase();
    const evName = pget(b, 'ErrorVariable', 'ev');
    if (evName) {
      const clean = String(evName).replace(/^\+/, '');
      const prev = String(evName).startsWith('+') ? sc.get(clean) || [] : [];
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
  def(
    'Get-Help',
    {
      syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full] [-Detailed]',
      d: "Affiche l'aide PowerShell 7 des cmdlets et fonctions disponibles.",
    },
    (S, b) => {
      const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
      PW.ev(S.L, 'help', { target: n || 'root' });
      if (!n) {
        return [
          fmtObj(
            [
              '',
              'TOPIC',
              '    PowerShell 7.5 Help System — Aurora Infrastructure Lab',
              '',
              'SHORT DESCRIPTION',
              '    Explore cmdlets with Get-Command, inspect syntax with Get-Help <Cmdlet> -Examples,',
              '    and discover object properties/methods with <Command> | Get-Member.',
              '',
              'EXAMPLES',
              '    Get-Help Get-MpComputerStatus -Examples',
              '    Get-Help Get-AuroraControl -Full',
              '    Get-Command -Module Aurora',
              '    Get-Service | Get-Member',
              '',
            ].join('\n'),
          ),
        ];
      }
      const key = ALIASES[n.toLowerCase()] || n.toLowerCase();
      const c = C[key];
      const fn = S.funcs[n.toLowerCase()];
      if (!c && !fn)
        throw new PSError(
          `Get-Help could not find ${n} in a help file in this session.`,
          { cmd: 'Get-Help' },
        );
      if (fn) {
        const pNames = (fn.body.params || [])
          .map((p) => `[-${p.name}${p.type ? ' <' + p.type + '>' : ''}]`)
          .join(' ');
        return [
          fmtObj(
            `\nNAME\n    ${fn.name}\n\nSYNTAX\n    ${fn.name} ${pNames}${fn.body.shouldProcess ? ' [-WhatIf] [-Confirm]' : ''}\n`,
          ),
        ];
      }
      const doc = DOC_BY_NAME[key] || {
        name: c.name,
        mod: 'Microsoft.PowerShell.Core',
        syn: c.help.syn || c.name,
        desc: c.help.d || '',
        ex: c.help.ex || [],
      };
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
      if (
        doc.ex &&
        doc.ex.length &&
        (pget(b, 'Examples') || pget(b, 'Full') || pget(b, 'Detailed') || true)
      ) {
        lines.push('EXAMPLES');
        doc.ex.forEach((ex, i) => {
          lines.push(
            `    -------------------------- EXAMPLE ${i + 1} --------------------------`,
          );
          lines.push(`    PS> ${ex}`, '');
        });
      }
      return [fmtObj(lines.join('\n'))];
    },
  );

  const MODULES_CATALOG = {};
  def(
    'Get-Command',
    {
      syn: 'Get-Command [[-Name] <String>] [-Verb <String>] [-Noun <String>] [-Module <String>]',
      d: 'Liste les cmdlets, fonctions et alias.',
    },
    (S, b) => {
      const mod = pget(b, 'Module'),
        name = pget(b, 'Name') ?? b.pos[0],
        verb = pget(b, 'Verb'),
        noun = pget(b, 'Noun');
      PW.ev(S.L, 'gcm', {
        name: name || '',
        mod: mod || '',
        verb: verb || '',
        noun: noun || '',
      });
      let list = [];
      for (const [m, cmds] of Object.entries(MODULES_CATALOG)) {
        for (const c of cmds)
          list.push({
            type: /^Microsoft\.Graph|ScheduledTasks|HardeningKitty/.test(m) ? 'Function' : 'Cmdlet',
            name: c,
            ver: /^Microsoft\.Graph/.test(m) ? '2.30.0' : ({ Defender: '1.0', BitLocker: '1.0.0.0', 'Az.Accounts': '5.1.0', HardeningKitty: '0.9.3', PSWindowsUpdate: '2.2.1.5', Aurora: '1.0' })[m] || '7.5.4.0',
            src: m,
          });
      }
      for (const fn of Object.values(S.funcs)) {
        list.push({
          type: 'Function',
          name: fn.name,
          ver: fn.modVer || '1.0.0',
          src: fn.modName || '',
        });
      }
      if (mod) {
        const re = new RegExp(
          '^' + toStr(mod).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$',
          'i',
        );
        list = list.filter((x) => re.test(x.src));
      }
      if (name) {
        const target =
          ALIASES[toStr(name).toLowerCase()] && !/\*/.test(toStr(name))
            ? C[ALIASES[toStr(name).toLowerCase()]].name
            : toStr(name);
        const re = new RegExp(
          '^' + target.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
          'i',
        );
        list = list.filter((x) => re.test(x.name));
        if (!list.length && !/\*/.test(toStr(name))) {
          throw new PSError(
            `The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`,
            { cmd: 'Get-Command' },
          );
        }
      }
      if (verb) {
        const re = new RegExp('^' + toStr(verb).replace(/\*/g, '.*') + '-', 'i');
        list = list.filter((x) => re.test(x.name));
      }
      if (noun) {
        const re = new RegExp('-' + toStr(noun).replace(/\*/g, '.*') + '$', 'i');
        list = list.filter((x) => re.test(x.name));
      }
      return list.map((x) =>
        T('CommandInfo', {
          CommandType: x.type,
          Name: x.name,
          Version: x.ver,
          Source: x.src,
        }),
      );
    },
  );

  def(
    'Get-Member',
    {
      syn: 'Get-Member [[-Name] <String>] [-MemberType <String>]',
      d: 'Inspecte le TypeName, les propriétés et les méthodes des objets du pipeline.',
    },
    (S, b, input) => {
      const sample = (input || []).find((x) => x !== null && x !== undefined);
      if (sample === undefined)
        throw new PSError('You must specify an object for the Get-Member cmdlet.', {
          cmd: 'Get-Member',
        });
      const mt = toStr(pget(b, 'MemberType') || '').toLowerCase();
      const filterName = pget(b, 'Name') ?? b.pos[0];
      const nameRe = filterName
        ? new RegExp('^' + toStr(filterName).replace(/\*/g, '.*') + '$', 'i')
        : null;
      const tName =
        sample instanceof Date
          ? 'System.DateTime'
          : typeof sample === 'string'
            ? 'System.String'
            : typeof sample === 'number'
              ? 'System.Int32'
              : isObj(sample)
                ? typeFull(sample.__t)
                : 'System.Object';
      PW.ev(S.L, 'gm', { typeName: tName });
      const rows = [];
      if (!mt || /method|all/.test(mt)) {
        const methods =
          sample instanceof Date
            ? ['AddDays', 'AddHours', 'AddMinutes', 'ToString', 'GetType']
            : typeof sample === 'string'
              ? [
                  'Contains',
                  'EndsWith',
                  'Replace',
                  'Split',
                  'StartsWith',
                  'Substring',
                  'ToLower',
                  'ToUpper',
                  'Trim',
                  'GetType',
                ]
              : ['Equals', 'GetHashCode', 'GetType', 'ToString'];
        for (const m of methods)
          rows.push(
            T('MemberRow', { Name: m, MemberType: 'Method', Definition: `${m}()` }),
          );
      }
      if (!mt || /property|noteproperty|all/.test(mt)) {
        if (isObj(sample)) {
          const mType = sample.__t === 'PSCustomObject' ? 'NoteProperty' : 'Property';
          for (const k of Object.keys(sample)) {
            const val = sample[k];
            const vt =
              val instanceof Date
                ? 'datetime'
                : typeof val === 'boolean'
                  ? 'bool'
                  : typeof val === 'number'
                    ? 'int'
                    : Array.isArray(val)
                      ? 'System.Object[]'
                      : isObj(val)
                        ? typeFull(val.__t)
                        : 'string';
            rows.push(
              T('MemberRow', {
                Name: k,
                MemberType: mType,
                Definition: `${vt} ${k} {get;set;}`,
              }),
            );
          }
        } else if (typeof sample === 'string') {
          rows.push(
            T('MemberRow', {
              Name: 'Length',
              MemberType: 'Property',
              Definition: 'int Length {get;}',
            }),
          );
        } else if (sample instanceof Date) {
          for (const k of [
            'Date',
            'Day',
            'DayOfWeek',
            'Hour',
            'Minute',
            'Month',
            'Second',
            'Year',
          ]) {
            rows.push(
              T('MemberRow', {
                Name: k,
                MemberType: 'Property',
                Definition: `int ${k} {get;}`,
              }),
            );
          }
        }
      }
      const filtered = nameRe ? rows.filter((r) => nameRe.test(r.Name)) : rows;
      filtered.sort((a, c) => a.Name.localeCompare(c.Name));
      return [
        fmtObj(
          `\n   TypeName: ${tName}\n` +
            fmtTable(filtered, ['Name', 'MemberType', 'Definition']),
        ),
      ];
    },
  );

  const propList = (v) =>
    v == null
      ? null
      : (Array.isArray(v) ? v : [v]).flatMap((x) =>
          typeof x === 'string'
            ? x
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [x],
        );

  function evalCalculatedProp(S, sc, o, p) {
    if (isObj(p) && (p.__t === 'Hashtable' || p.__t === 'OrderedDictionary')) {
      const keys = Object.keys(p);
      const nk = keys.find((k) => /^(name|n|label|l)$/i.test(k));
      const ek = keys.find((k) => /^(expression|e)$/i.test(k));
      const label = nk ? toStr(p[nk]) : 'Expression';
      const expr = ek ? p[ek] : null;
      const val = expr && expr.__sb ? runSB(sc, expr, o) : getProp(o, toStr(expr));
      return [label, val];
    }
    const ps = toStr(p);
    return [ps, getProp(o, ps)];
  }

  def(
    'Select-Object',
    {
      syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Skip <Int32>] [-Unique]',
      d: 'Sélectionne ou calcule des propriétés sur les objets du pipeline.',
    },
    (S, b, input, sc) => {
      let arr = (input || []).filter((x) => x != null);
      const ex = pget(b, 'ExpandProperty');
      const excl = propList(pget(b, 'ExcludeProperty')) || [];
      const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
      if (pget(b, 'Unique')) {
        const seen = new Set();
        arr = arr.filter((x) => {
          const k = isObj(x) ? JSON.stringify(x) : toStr(x);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      const skip = pget(b, 'Skip'),
        first = pget(b, 'First'),
        last = pget(b, 'Last');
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
      return arr.map((o) => {
        const r = T('PSCustomObject', {});
        for (const p of props) {
          if (p === '*') {
            if (isObj(o)) {
              for (const k of Object.keys(o)) {
                if (!excl.some((x) => x.toLowerCase() === k.toLowerCase())) r[k] = o[k];
              }
            }
            continue;
          }
          const [n, v] = evalCalculatedProp(S, sc, o, p);
          if (excl.some((x) => x.toLowerCase() === n.toLowerCase())) continue;
          const real =
            isObj(o) && Object.keys(o).find((k) => k.toLowerCase() === n.toLowerCase());
          r[real || n] = v;
        }
        return r;
      });
    },
  );

  def(
    'Where-Object',
    {
      syn: 'Where-Object { <FilterScript> }  |  Where-Object <Property> -eq <Value>',
      d: 'Filtre les objets du pipeline.',
    },
    (S, b, input, sc) => {
      const arr = (input || []).filter((x) => x != null);
      const sb = pget(b, 'FilterScript') || b.pos.find((x) => x && x.__sb);
      if (sb) return arr.filter((o) => truthy(runSB(sc, sb, o)));
      const prop = pget(b, 'Property') ?? b.pos[0];
      if (prop == null)
        throw new PSError(
          'Cannot process command because of missing parameter: FilterScript or Property.',
          { cmd: 'Where-Object' },
        );
      const OPN = [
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
      ];
      const op = OPN.find((o) => o in b.named || 'c' + o in b.named);
      if (!op) return arr.filter((o) => truthy(getProp(o, toStr(prop))));
      let val = b.named[op] ?? b.named['c' + op];
      if (val === true && (b.named['__sw_' + op] || b.named['__sw_c' + op]))
        val = pget(b, 'Value') ?? b.pos[1];
      return arr.filter((o) => truthy(compare(op, getProp(o, toStr(prop)), val, false)));
    },
  );

  def(
    'ForEach-Object',
    {
      syn: 'ForEach-Object [-Process] <ScriptBlock> [-Begin <ScriptBlock>] [-End <ScriptBlock>]',
      d: 'Exécute un bloc de script pour chaque objet du pipeline.',
    },
    (S, b, input, sc) => {
      const arr = input || [];
      const sb = pget(b, 'Process') || b.pos.find((x) => x && x.__sb);
      if (!sb) {
        const p = pget(b, 'MemberName') ?? b.pos[0];
        if (p == null)
          throw new PSError(
            'Cannot process command because of missing parameter: Process.',
            { cmd: 'ForEach-Object' },
          );
        return arr
          .map((o) => getProp(o, toStr(p)))
          .flat()
          .filter((x) => x !== null && x !== undefined);
      }
      const beg = pget(b, 'Begin'),
        end = pget(b, 'End');
      const out = [];
      if (beg && beg.__sb) out.push(...flat1(runSB(sc, beg, null)));
      for (const o of arr) {
        if (o === null && arr.length === 1) continue;
        const r = runSB(sc, sb, o);
        if (r !== null && r !== undefined) out.push(...flat1(r));
      }
      if (end && end.__sb) out.push(...flat1(runSB(sc, end, null)));
      return out.filter((x) => x !== null && x !== undefined);
    },
  );

  def(
    'Sort-Object',
    {
      syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]',
      d: 'Trie les objets selon leurs propriétés typées.',
    },
    (S, b, input, sc) => {
      const props = propList(pget(b, 'Property') ?? b.pos[0]);
      const desc = !!pget(b, 'Descending');
      const key = (o) =>
        props ? props.map((p) => evalCalculatedProp(S, sc, o, p)[1]) : [o];
      const cmpv = (x, y) => {
        if (x == null && y == null) return 0;
        if (x == null) return -1;
        if (y == null) return 1;
        if (x instanceof Date && y instanceof Date) return x.getTime() - y.getTime();
        if (typeof x === 'number' && typeof y === 'number') return x - y;
        if (typeof x === 'boolean' && typeof y === 'boolean')
          return (x ? 1 : 0) - (y ? 1 : 0);
        return toStr(x).localeCompare(toStr(y), 'fr', { sensitivity: 'base' });
      };
      let arr = (input || []).slice().sort((a, b2) => {
        const ka = key(a),
          kb = key(b2);
        for (let i = 0; i < ka.length; i++) {
          const c = cmpv(ka[i], kb[i]);
          if (c) return desc ? -c : c;
        }
        return 0;
      });
      if (pget(b, 'Unique')) {
        const seen = new Set();
        arr = arr.filter((x) => {
          const k = key(x).map(toStr).join('|');
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      }
      return arr;
    },
  );

  def(
    'Group-Object',
    {
      syn: 'Group-Object [[-Property] <Object[]>] [-NoElement]',
      d: 'Regroupe les objets par propriété.',
    },
    (S, b, input, sc) => {
      const props = propList(pget(b, 'Property') ?? b.pos[0]) || ['ToString'];
      const noEl = !!pget(b, 'NoElement');
      const m = new Map();
      for (const o of (input || []).filter((x) => x != null)) {
        const k =
          props[0] === 'ToString' && !isObj(o)
            ? toStr(o)
            : props.map((p) => toStr(evalCalculatedProp(S, sc, o, p)[1])).join(', ');
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(o);
      }
      return [...m.entries()]
        .sort((a, c) => c[1].length - a[1].length)
        .map(([k, v]) => {
          const row = { Count: v.length, Name: k };
          if (!noEl) row.Group = v;
          return T('GroupInfo', row);
        });
    },
  );

  def(
    'Measure-Object',
    {
      syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]',
      d: 'Compte et calcule Somme, Moyenne, Min et Max.',
    },
    (S, b, input) => {
      const arr = (input || []).filter((x) => x != null);
      const p = pget(b, 'Property') ?? b.pos[0];
      const vals = p
        ? arr.map((o) => Number(getProp(o, toStr(p)))).filter((v) => !isNaN(v))
        : arr.filter((x) => typeof x === 'number');
      return [
        T('MeasureInfo', {
          Count: arr.length,
          Average: pget(b, 'Average')
            ? vals.length
              ? vals.reduce((a, c) => a + c, 0) / vals.length
              : 0
            : null,
          Sum: pget(b, 'Sum') ? vals.reduce((a, c) => a + c, 0) : null,
          Maximum: pget(b, 'Maximum') ? (vals.length ? Math.max(...vals) : null) : null,
          Minimum: pget(b, 'Minimum') ? (vals.length ? Math.min(...vals) : null) : null,
          Property: p ? toStr(p) : null,
        }),
      ];
    },
  );

  def(
    'Compare-Object',
    {
      syn: 'Compare-Object [-ReferenceObject] <PSObject[]> [-DifferenceObject] <PSObject[]> [-Property <Object[]>]',
      d: "Compare deux ensembles d'objets (<= référence, => différence).",
    },
    (S, b) => {
      const ref = flat1(pget(b, 'ReferenceObject') ?? b.pos[0] ?? []).filter(
        (x) => x != null,
      );
      const dif = flat1(pget(b, 'DifferenceObject') ?? b.pos[1] ?? []).filter(
        (x) => x != null,
      );
      const prop = pget(b, 'Property');
      const keyOf = (x) =>
        prop ? toStr(getProp(x, toStr(prop))).toLowerCase() : toStr(x).toLowerCase();
      const refKeys = new Set(ref.map(keyOf));
      const difKeys = new Set(dif.map(keyOf));
      const out = [];
      for (const x of dif)
        if (!refKeys.has(keyOf(x)))
          out.push(
            T(
              'PSCustomObject',
              prop
                ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '=>' }
                : { InputObject: x, SideIndicator: '=>' },
            ),
          );
      for (const x of ref)
        if (!difKeys.has(keyOf(x)))
          out.push(
            T(
              'PSCustomObject',
              prop
                ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '<=' }
                : { InputObject: x, SideIndicator: '<=' },
            ),
          );
      return out;
    },
  );

  def(
    'Tee-Object',
    {
      syn: 'Tee-Object [-FilePath <String>] [-Variable <String>]',
      d: 'Bifurque le flux vers un fichier ou une variable tout en le laissant continuer dans le pipeline.',
    },
    (S, b, input, sc) => {
      const arr = input || [];
      const vn = pget(b, 'Variable');
      const fp = pget(b, 'FilePath') ?? b.pos[0];
      if (vn) sc.set(toStr(vn), arr.length === 1 ? arr[0] : arr);
      if (fp) fsWrite(S.L, S.host, toStr(fp), render(arr) + '\n', S.cwd);
      return arr;
    },
  );

  def(
    'Format-Table',
    {
      syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]',
      d: 'Formate les objets en tableau texte (fin de pipeline uniquement).',
    },
    (S, b, input, sc) => {
      const arr = (input || []).filter((x) => x != null);
      if (!arr.length) return [];
      let props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
      if (!props) {
        const v = arr[0];
        if (!isObj(v)) return [fmtObj(arr.map(toStr).join('\n'))];
        props = VIEWS[v.__t] || Object.keys(v);
      }
      const rows = arr.map((o) => {
        const r = T('Row', {});
        for (const p of props) {
          const [n, v] = evalCalculatedProp(S, sc, o, p);
          r[n] = v;
        }
        return r;
      });
      return [fmtObj(fmtTable(rows, Object.keys(rows[0])))];
    },
  );

  def(
    'Format-List',
    {
      syn: 'Format-List [[-Property] <Object[]>]',
      d: 'Formate chaque propriété sur une ligne dédiée.',
    },
    (S, b, input, sc) => {
      const arr = (input || []).filter((x) => x != null);
      if (!arr.length) return [];
      const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
      const rows = arr.map((o) => {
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
    },
  );

  def('Out-Null', { syn: 'Out-Null', d: 'Supprime toute sortie du pipeline.' }, () => []);
  def(
    'Out-Host',
    { syn: 'Out-Host', d: 'Envoie la sortie à la console.' },
    (S, b, input) => input || [],
  );
  def(
    'Out-String',
    { syn: 'Out-String', d: 'Convertit les objets en chaîne unique.' },
    (S, b, input) => [render(input || [])],
  );
  def(
    'Out-File',
    {
      syn: 'Out-File [-FilePath] <String> [-Append] [-Encoding utf8]',
      d: 'Écrit le rendu texte dans un fichier.',
    },
    (S, b, input) => {
      const p = toStr(pget(b, 'FilePath', 'Path') ?? b.pos[0] ?? '');
      if (!p)
        throw new PSError('Missing mandatory parameter: FilePath.', { cmd: 'Out-File' });
      const txt = render(input || []);
      const prev = pget(b, 'Append') ? fsRead(S.L, S.host, p, S.cwd) || '' : '';
      fsWrite(
        S.L,
        S.host,
        p,
        prev + (prev && !prev.endsWith('\n') ? '\n' : '') + txt + '\n',
        S.cwd,
      );
      PW.ev(S.L, 'file-write', { host: S.host, path: normPath(S.L, S.host, p, S.cwd) });
      return [];
    },
  );

  // ---------------- 3. Fichiers, CSV, JSON, HTML & Utilitaires
  def(
    'Get-Location',
    { syn: 'Get-Location', d: 'Affiche le répertoire courant.' },
    (S) => [fmtObj(`\nPath\n----\n${S.cwd}\n`)],
  );

  def(
    'Set-Location',
    {
      syn: 'Set-Location [[-Path] <String>]',
      d: 'Change le répertoire courant (alias : cd, sl).',
    },
    (S, b) => {
      const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '~');
      const np = normPath(S.L, S.host, raw, S.cwd);
      const n = fsNode(S.L, S.host, np, S.cwd);
      if (!n || n.t !== 'd')
        throw new PSError(`Cannot find path '${np}' because it does not exist.`, {
          cmd: 'Set-Location',
        });
      S.cwd = n.path;
      return [];
    },
  );

  def(
    'Test-Path',
    {
      syn: 'Test-Path [-Path] <String> [-PathType <Leaf|Container>]',
      d: 'Retourne $true si le fichier ou dossier existe.',
    },
    (S, b) => {
      const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
      if (/^cert:/i.test(p)) return [true];
      const n = fsNode(S.L, S.host, p, S.cwd);
      if (!n) return [false];
      const pt = toStr(pget(b, 'PathType') || '').toLowerCase();
      if (pt === 'leaf') return [n.t === 'f'];
      if (pt === 'container') return [n.t === 'd'];
      return [true];
    },
  );

  def(
    'Get-ChildItem',
    {
      syn: 'Get-ChildItem [[-Path] <String>] [-Filter <String>] [-Recurse] [-File] [-Directory] [-CodeSigningCert]',
      d: "Liste le contenu d'un dossier ou du lecteur Cert:\\.",
    },
    (S, b) => {
      const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
      // Fournisseur Cert:\CurrentUser\My ou Cert:\LocalMachine\My
      if (/^cert:/i.test(raw)) {
        let certs = S.L.certs.slice();
        if (/localmachine/i.test(raw))
          certs = certs.filter((c) => /LocalMachine/i.test(c.store));
        else if (/currentuser/i.test(raw))
          certs = certs.filter((c) => /CurrentUser/i.test(c.store));
        if (pget(b, 'CodeSigningCert'))
          certs = certs.filter((c) => c.eku && c.eku.includes('CodeSigning'));
        return certs.map(mkCertObj);
      }
      // Wildcard dans le chemin : C:\Scripts\*.ps1
      let targetPath = raw;
      let filterPat = pget(b, 'Filter') ? toStr(pget(b, 'Filter')) : null;
      if (/[*?]/.test(baseName(raw))) {
        filterPat = baseName(raw);
        targetPath =
          PW.fs.parentPath(S.L, S.host, normPath(S.L, S.host, raw, S.cwd)) || '.';
      }
      const list = fsList(S.L, S.host, targetPath, S.cwd, !!pget(b, 'Recurse'));
      let items = list;
      if (pget(b, 'File')) items = items.filter((n) => n.t === 'f');
      if (pget(b, 'Directory')) items = items.filter((n) => n.t === 'd');
      if (filterPat) {
        const re = new RegExp(
          '^' +
            filterPat
              .replace(/[.+^${}()|\\]/g, '\\$&')
              .replace(/\*/g, '.*')
              .replace(/\?/g, '.') +
            '$',
          'i',
        );
        items = items.filter((n) => re.test(baseName(n.path)));
      }
      return items.map(mkFileObj);
    },
  );

  def(
    'Get-Item',
    {
      syn: 'Get-Item [-Path] <String>',
      d: 'Récupère un fichier, dossier ou certificat précis.',
    },
    (S, b) => {
      const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
      if (/^cert:/i.test(raw)) {
        const th = baseName(raw);
        const c = S.L.certs.find((x) => x.thumbprint.toLowerCase() === th.toLowerCase());
        if (!c)
          throw new PSError(`Cannot find certificate '${raw}'.`, { cmd: 'Get-Item' });
        return [mkCertObj(c)];
      }
      const n = fsNode(S.L, S.host, raw, S.cwd);
      if (!n)
        throw new PSError(`Cannot find path '${raw}' because it does not exist.`, {
          cmd: 'Get-Item',
        });
      return [mkFileObj(n)];
    },
  );

  def(
    'Get-Content',
    {
      syn: 'Get-Content [-Path] <String> [-Raw] [-Tail <Int32>] [-TotalCount <Int32>]',
      d: "Lit le contenu d'un fichier.",
    },
    (S, b) => {
      const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
      const txt = fsRead(S.L, S.host, p, S.cwd);
      if (txt == null)
        throw new PSError(
          `Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`,
          { cmd: 'Get-Content', id: 'PathNotFound' },
        );
      if (pget(b, 'Raw')) return [txt];
      let lines = txt.replace(/\r\n/g, '\n').split('\n');
      if (lines.length && lines[lines.length - 1] === '') lines.pop();
      const tc = pget(b, 'TotalCount', 'First', 'Head'),
        tail = pget(b, 'Tail', 'Last');
      if (tc != null) lines = lines.slice(0, Number(tc));
      if (tail != null) lines = lines.slice(-Number(tail));
      return lines;
    },
  );

  def(
    'Set-Content',
    {
      syn: 'Set-Content [-Path] <String> [-Value] <Object[]> [-Encoding utf8] [-WhatIf]',
      d: "Écrit ou remplace le contenu d'un fichier.",
    },
    (S, b, input, sc) => {
      const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
      if (!p)
        throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Set-Content' });
      const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
      const rawVals = valArg !== undefined ? flat1(valArg) : input || [];
      const fp = normPath(S.L, S.host, p, S.cwd);
      if (!shouldRun(S, b, sc, fp, 'Set Content')) return [];
      const text = rawVals.map(toStr).join('\n');
      fsWrite(S.L, S.host, fp, text, S.cwd);
      PW.ev(S.L, 'file-write', { host: S.host, path: fp });
      return [];
    },
  );

  def(
    'Add-Content',
    {
      syn: 'Add-Content [-Path] <String> [-Value] <Object[]>',
      d: "Ajoute des lignes à la fin d'un fichier.",
    },
    (S, b, input, sc) => {
      const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
      const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
      const rawVals = valArg !== undefined ? flat1(valArg) : input || [];
      const fp = normPath(S.L, S.host, p, S.cwd);
      if (!shouldRun(S, b, sc, fp, 'Add Content')) return [];
      const prev = fsRead(S.L, S.host, fp, S.cwd) || '';
      const sep = prev && !prev.endsWith('\n') ? '\n' : '';
      fsWrite(S.L, S.host, fp, prev + sep + rawVals.map(toStr).join('\n') + '\n', S.cwd);
      PW.ev(S.L, 'file-write', { host: S.host, path: fp });
      return [];
    },
  );

  def(
    'New-Item',
    {
      syn: 'New-Item [-Path] <String> [-ItemType <File|Directory>] [-Value <String>] [-Force]',
      d: 'Crée un fichier ou un dossier.',
    },
    (S, b, input, sc) => {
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
      const val = toStr(
        pget(b, 'Value') ?? (input && input.length ? input.map(toStr).join('\n') : ''),
      );
      const f = fsWrite(S.L, S.host, fp, val, S.cwd);
      PW.ev(S.L, 'file-write', { host: S.host, path: fp });
      return [mkFileObj(f)];
    },
  );

  def(
    'Remove-Item',
    {
      syn: 'Remove-Item [-Path] <String> [-Recurse] [-Force] [-WhatIf]',
      d: 'Supprime un fichier ou un dossier.',
    },
    (S, b, input, sc) => {
      const targets = flat1(
        pget(b, 'Path', 'LiteralPath') ??
          (b.pos.length
            ? b.pos[0]
            : (input || []).map((x) => (isObj(x) ? x.FullName : x))),
      );
      for (const t of targets) {
        const fp = normPath(S.L, S.host, toStr(t), S.cwd);
        if (!fsNode(S.L, S.host, fp, S.cwd)) {
          if (!pget(b, 'Force'))
            handleCmdError(
              S,
              b,
              sc,
              new PSError(`Cannot find path '${fp}' because it does not exist.`, {
                cmd: 'Remove-Item',
              }),
            );
          continue;
        }
        if (!shouldRun(S, b, sc, fp, 'Remove File')) continue;
        fsDelete(S.L, S.host, fp, S.cwd, !!pget(b, 'Recurse'));
      }
      return [];
    },
  );

  def(
    'Copy-Item',
    {
      syn: 'Copy-Item [-Path] <String> [-Destination] <String> [-Force]',
      d: 'Copie un fichier.',
    },
    (S, b) => {
      const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
      const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
      const txt = fsRead(S.L, S.host, src, S.cwd);
      if (txt == null)
        throw new PSError(`Cannot find path '${src}' because it does not exist.`, {
          cmd: 'Copy-Item',
        });
      const dstNode = fsNode(S.L, S.host, dst, S.cwd);
      const finalDst =
        dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
      fsWrite(S.L, S.host, finalDst, txt, S.cwd);
      return [];
    },
  );

  def(
    'Move-Item',
    {
      syn: 'Move-Item [-Path] <String> [-Destination] <String> [-Force]',
      d: 'Déplace ou renomme un fichier.',
    },
    (S, b) => {
      const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
      const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
      const txt = fsRead(S.L, S.host, src, S.cwd);
      if (txt == null)
        throw new PSError(`Cannot find path '${src}' because it does not exist.`, {
          cmd: 'Move-Item',
        });
      const dstNode = fsNode(S.L, S.host, dst, S.cwd);
      const finalDst =
        dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
      fsWrite(S.L, S.host, finalDst, txt, S.cwd);
      fsDelete(S.L, S.host, src, S.cwd, false);
      return [];
    },
  );

  // CSV
  function parseCsvText(txt, delim = ',') {
    const lines = String(txt || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#TYPE'));
    if (!lines.length) return [];
    const splitRow = (line) => {
      const res = [];
      let cur = '',
        inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
            continue;
          }
          inQ = !inQ;
          continue;
        }
        if (ch === delim && !inQ) {
          res.push(cur);
          cur = '';
          continue;
        }
        cur += ch;
      }
      res.push(cur);
      return res.map((x) => x.trim());
    };
    const headers = splitRow(lines[0]);
    return lines.slice(1).map((l) => {
      const vals = splitRow(l);
      const o = T('PSCustomObject', {});
      headers.forEach((h, idx) => {
        o[h] = vals[idx] ?? '';
      });
      return o;
    });
  }

  function toCsvLines(objs, delim = ',') {
    const arr = (objs || []).filter(isObj);
    if (!arr.length) return [];
    const cols = Object.keys(arr[0]);
    const q = (v) => '"' + cell(v).replace(/"/g, '""') + '"';
    return [cols.map(q).join(delim)].concat(
      arr.map((o) => cols.map((c) => q(getProp(o, c))).join(delim)),
    );
  }

  def(
    'Import-Csv',
    {
      syn: 'Import-Csv [-Path] <String> [-Delimiter <Char>]',
      d: 'Importe un fichier CSV en collection de PSCustomObject.',
    },
    (S, b) => {
      const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
      const txt = fsRead(S.L, S.host, p, S.cwd);
      if (txt == null)
        throw new PSError(
          `Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`,
          { cmd: 'Import-Csv' },
        );
      const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
      return parseCsvText(txt, delim);
    },
  );

  def(
    'Export-Csv',
    {
      syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Append]',
      d: 'Exporte les objets du pipeline vers un fichier CSV.',
    },
    (S, b, input) => {
      const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
      if (!p)
        throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Export-Csv' });
      const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
      const lines = toCsvLines(input || [], delim);
      const fp = normPath(S.L, S.host, p, S.cwd);
      if (pget(b, 'Append') && fsRead(S.L, S.host, fp, S.cwd)) {
        const prev = fsRead(S.L, S.host, fp, S.cwd).replace(/\s+$/, '');
        fsWrite(S.L, S.host, fp, prev + '\n' + lines.slice(1).join('\n') + '\n', S.cwd);
      } else {
        fsWrite(S.L, S.host, fp, lines.join('\n') + (lines.length ? '\n' : ''), S.cwd);
      }
      PW.ev(S.L, 'export-csv', {
        host: S.host,
        path: fp,
        rows: Math.max(0, lines.length - 1),
      });
      return [];
    },
  );

  def(
    'ConvertTo-Csv',
    {
      syn: 'ConvertTo-Csv [-Delimiter <Char>] [-NoTypeInformation]',
      d: 'Convertit des objets en lignes CSV.',
    },
    (S, b, input) => {
      const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
      return toCsvLines(input || [], delim);
    },
  );

  def(
    'ConvertFrom-Csv',
    {
      syn: 'ConvertFrom-Csv [-InputObject <String[]>] [-Delimiter <Char>]',
      d: 'Convertit des lignes CSV en PSCustomObject.',
    },
    (S, b, input) => {
      const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
      const src = pget(b, 'InputObject') ?? (b.pos.length ? b.pos[0] : input || []);
      const txt = Array.isArray(src) ? src.join('\n') : toStr(src);
      return parseCsvText(txt, delim);
    },
  );

  // JSON & HTML
  def(
    'ConvertTo-Json',
    {
      syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]',
      d: 'Sérialise les objets en JSON.',
    },
    (S, b, input) => {
      const depth = Number(pget(b, 'Depth') ?? 2);
      const conv = (v, d) => {
        if (v instanceof Date) return isoDate(v);
        if (Array.isArray(v)) return d > depth ? toStr(v) : v.map((x) => conv(x, d + 1));
        if (isObj(v)) {
          if (d > depth) return typeFull(v.__t);
          const o = {};
          for (const k of Object.keys(v)) o[k] = conv(v[k], d + 1);
          return o;
        }
        return v;
      };
      const src =
        pget(b, 'InputObject') !== undefined
          ? flat1(pget(b, 'InputObject'))
          : input || [];
      const arr = src.map((x) => conv(x, 0));
      return [
        JSON.stringify(
          arr.length === 1 ? arr[0] : arr,
          null,
          pget(b, 'Compress') ? 0 : 2,
        ),
      ];
    },
  );

  def(
    'ConvertFrom-Json',
    {
      syn: 'ConvertFrom-Json [-InputObject] <String>',
      d: 'Désérialise une chaîne JSON en PSCustomObject.',
    },
    (S, b, input) => {
      const raw = pget(b, 'InputObject') ?? b.pos[0] ?? (input || []).join('\n');
      let parsed;
      try {
        parsed = JSON.parse(toStr(raw));
      } catch (e) {
        throw new PSError(`Conversion from JSON failed with error: ${e.message}`, {
          cmd: 'ConvertFrom-Json',
        });
      }
      const wrap = (v) => {
        if (Array.isArray(v)) return v.map(wrap);
        if (v && typeof v === 'object') {
          const o = T('PSCustomObject', {});
          for (const [k, val] of Object.entries(v)) o[k] = wrap(val);
          return o;
        }
        return v;
      };
      return flat1(wrap(parsed));
    },
  );

  def(
    'ConvertTo-Html',
    {
      syn: 'ConvertTo-Html [[-Property] <Object[]>] [-Title <String>] [-Head <String>] [-PreContent <String>] [-PostContent <String>] [-Fragment]',
      d: 'Génère un tableau ou rapport HTML complet à partir des objets du pipeline.',
    },
    (S, b, input, sc) => {
      const arr = (input || []).filter(isObj);
      const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
      const cols = props || (arr.length ? VIEWS[arr[0].__t] || Object.keys(arr[0]) : []);
      const escH = (s) =>
        String(s == null ? '' : s)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      let tbl =
        '<table>\n<thead><tr>' +
        cols
          .map(
            (c) => `<th>${escH(isObj(c) ? c.Name || c.n || c.Label || 'Col' : c)}</th>`,
          )
          .join('') +
        '</tr></thead>\n<tbody>\n';
      for (const o of arr) {
        tbl +=
          '<tr>' +
          cols
            .map((c) => `<td>${escH(cell(evalCalculatedProp(S, sc, o, c)[1]))}</td>`)
            .join('') +
          '</tr>\n';
      }
      tbl += '</tbody></table>';
      const pre = pget(b, 'PreContent')
        ? [].concat(pget(b, 'PreContent')).join('\n') + '\n'
        : '';
      const post = pget(b, 'PostContent')
        ? '\n' + [].concat(pget(b, 'PostContent')).join('\n')
        : '';
      if (pget(b, 'Fragment')) return [pre + tbl + post];
      const title = escH(toStr(pget(b, 'Title') || 'Rapport PowerShell Aurora'));
      const head = pget(b, 'Head')
        ? [].concat(pget(b, 'Head')).join('\n')
        : '<style>body{font-family:Segoe UI,sans-serif;margin:20px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style>';
      const html = `<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n${head}\n</head>\n<body>\n${pre}${tbl}${post}\n</body>\n</html>`;
      PW.ev(S.L, 'convert-html', { rows: arr.length, title });
      return [html];
    },
  );

  // Écriture flux & dates
  def(
    'Write-Output',
    {
      syn: 'Write-Output [-InputObject] <PSObject[]>',
      d: 'Émet des objets dans le flux de sortie standard (Success stream #1).',
    },
    (S, b, input) => {
      const objs =
        pget(b, 'InputObject') !== undefined
          ? flat1(pget(b, 'InputObject'))
          : b.pos.length
            ? b.pos.flatMap((x) => (Array.isArray(x) ? x : [x]))
            : input || [];
      return objs;
    },
  );

  def(
    'Write-Host',
    {
      syn: 'Write-Host [[-Object] <Object>] [-ForegroundColor <Color>]',
      d: "Écrit directement sur l'écran hôte (Information stream #6, ne traverse pas le pipeline).",
    },
    (S, b) => {
      const txt = (b.pos.length ? b.pos : [pget(b, 'Object') ?? '']).map(toStr).join(' ');
      S.sideOut.push(txt);
      return [];
    },
  );

  def(
    'Write-Warning',
    {
      syn: 'Write-Warning [-Message] <String>',
      d: 'Écrit un avertissement dans le flux Warning (#3).',
    },
    (S, b) => {
      const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
      S.sideOut.push('WARNING: ' + msg);
      return [];
    },
  );

  def(
    'Write-Verbose',
    {
      syn: 'Write-Verbose [-Message] <String>',
      d: 'Écrit une trace détaillée dans le flux Verbose (#4).',
    },
    (S, b, input, sc) => {
      const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
      if (
        pget(b, 'Verbose') ||
        String(sc.get('verbosepreference') || '').toLowerCase() === 'continue'
      ) {
        S.sideOut.push('VERBOSE: ' + msg);
      }
      return [];
    },
  );

  def(
    'Write-Error',
    {
      syn: 'Write-Error [-Message] <String> [-ErrorAction <ActionPreference>]',
      d: 'Émet une erreur non-terminante dans le flux Error (#2), ou terminante avec -ErrorAction Stop.',
    },
    (S, b, input, sc) => {
      const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? 'Error');
      return handleCmdError(S, b, sc, new PSError(msg, { cmd: 'Write-Error' }));
    },
  );

  def(
    'Get-Date',
    {
      syn: 'Get-Date [[-Date] <DateTime>] [-Format <String>] [-UFormat <String>]',
      d: 'Retourne la date/heure courante (objet System.DateTime ou chaîne formatée).',
    },
    (S, b) => {
      const base = pget(b, 'Date') ?? b.pos[0];
      const d = base ? toDate(base) || new Date(S.L.now) : new Date(S.L.now);
      const f = pget(b, 'Format');
      if (f) return [formatDatePattern(d, toStr(f))];
      return [d];
    },
  );

  def(
    'New-TimeSpan',
    {
      syn: 'New-TimeSpan [-Days <Int32>] [-Hours <Int32>] [-Minutes <Int32>] [-Start <DateTime>] [-End <DateTime>]',
      d: 'Crée un intervalle de temps System.TimeSpan.',
    },
    (S, b) => {
      if (pget(b, 'Start')) {
        const st = toDate(pget(b, 'Start')),
          en = toDate(pget(b, 'End')) || new Date(S.L.now);
        return [
          makeTimeSpan((en ? en.getTime() : S.L.now) - (st ? st.getTime() : S.L.now)),
        ];
      }
      const ms =
        Number(pget(b, 'Days') || 0) * D +
        Number(pget(b, 'Hours') || 0) * H +
        Number(pget(b, 'Minutes') || 0) * MIN +
        Number(pget(b, 'Seconds') || 0) * 1000;
      return [makeTimeSpan(ms)];
    },
  );

  def(
    'Start-Sleep',
    {
      syn: 'Start-Sleep [-Seconds <Double>] [-Milliseconds <Int32>]',
      d: "Pause d'exécution (instantanée en simulation).",
    },
    () => [],
  );
  def('Clear-Host', { syn: 'Clear-Host', d: "Efface l'écran du terminal." }, (S) => {
    S.clear = true;
    return [];
  });
  def(
    'Get-History',
    { syn: 'Get-History', d: "Affiche l'historique des commandes de la session." },
    (S) => S.hist.map((c, i) => T('HistoryInfo', { Id: i + 1, CommandLine: c })),
  );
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
      throw new PSError(
        `File ${fullPath} cannot be loaded because running scripts is disabled on this system. For more information, see about_Execution_Policies.`,
        { cmd: callerCmd, id: 'UnauthorizedAccess' },
      );
    }
    const sig = PW.sig.verifySignature(S.L, text);
    if (pol === 'AllSigned') {
      if (sig.status !== 'Valid') {
        throw new PSError(
          `File ${fullPath} cannot be loaded. The file ${fullPath} is not digitally signed (Status: ${sig.status}). You cannot run this script on the current system under AllSigned execution policy.`,
          { cmd: callerCmd, id: 'UnauthorizedAccess' },
        );
      }
    } else if (pol === 'RemoteSigned') {
      const n = fsNode(S.L, S.host, fullPath, S.cwd);
      if (sig.status === 'HashMismatch') {
        throw new PSError(
          `File ${fullPath} cannot be loaded. The contents of file ${fullPath} might have been tampered with (HashMismatch).`,
          { cmd: callerCmd, id: 'UnauthorizedAccess' },
        );
      }
      if (n && n.fromInternet && sig.status !== 'Valid') {
        throw new PSError(
          `File ${fullPath} cannot be loaded. The file was downloaded from the internet and is not digitally signed (RemoteSigned).`,
          { cmd: callerCmd, id: 'UnauthorizedAccess' },
        );
      }
    }
  }

  function runCmd(sc, node, input) {
    const S = sc.S;
    let rawName = node.name;
    if (rawName === '__dyn__' && node.dynTarget) {
      rawName = toStr(evArg(sc, node.dynTarget));
    }

    // Commandes système simples utiles en remoting multi-OS
    if (/^hostname$/i.test(rawName)) return [S.host.toLowerCase()];
    if (/^whoami$/i.test(rawName))
      return [isWinHost(S.L, S.host) ? `aurora\\${S.L.me}` : 'quentin'];
    if (/^uname$/i.test(rawName)) {
      const h = hostOf(S);
      if (h.os.platform !== 'Unix')
        throw new PSError("The term 'uname' is not recognized on Windows.", {
          cmd: 'uname',
        });
      return [
        node.args.length
          ? `Linux ${S.host.toLowerCase()} ${h.os.version}-amd64 GNU/Linux`
          : 'Linux',
      ];
    }
    if (/^pwsh(\.exe)?$/i.test(rawName)) {
      const b = bindArgs(sc, node);
      const f = pget(b, 'File') ?? b.pos.find((x) => /\.ps1$/i.test(toStr(x)));
      if (f) return invokeScriptFile(sc, toStr(f), node, input, false);
      return ['PowerShell 7.5.4'];
    }

    // 1. Fonction utilisateur ou de module importé ?
    const fn = S.funcs[rawName.toLowerCase()];
    if (fn) {
      const extraSw = new Set(
        (fn.body.params || []).filter((p) => p.isSwitch).map((p) => p.name.toLowerCase()),
      );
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
      throw new PSError(
        `The term '${rawName}' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.`,
        { cmd: rawName, id: 'CommandNotFoundException' },
      );
    }
    const b = bindArgs(sc, node);
    S.lastOk = true;
    return c.f(S, b, input, sc) || [];
  }

  function invokeScriptFile(sc, scriptPath, node, input, dotSource) {
    const S = sc.S;
    const fp = normPath(S.L, S.host, scriptPath, S.cwd);
    const txt = fsRead(S.L, S.host, fp, S.cwd);
    if (txt == null)
      throw new PSError(
        `The term '${scriptPath}' is not recognized because '${fp}' does not exist.`,
        { cmd: scriptPath },
      );
    checkPolicyForFile(S, fp, txt, scriptPath);
    const body = parseScript(txt);
    const extraSw = new Set(
      (body.params || []).filter((p) => p.isSwitch).map((p) => p.name.toLowerCase()),
    );
    const b = bindArgs(sc, node, extraSw);
    const dir = PW.fs.parentPath(S.L, S.host, fp);
    const targetScope = dotSource ? sc : new Scope(S, S.rootScope, {});
    targetScope.set('PSScriptRoot', dir, true);
    targetScope.set('PSCommandPath', fp, true);
    PW.ev(S.L, 'run-script', {
      host: S.host,
      path: fp,
      dotSource,
      whatIf: !!pget(b, 'WhatIf'),
    });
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
    const head =
      (e && e.cmd ? e.cmd + ': ' : '') + (e && e.message ? e.message : String(e));
    if (e && e.graph && e.status) {
      return [head, `Status: ${e.status}`, `ErrorCode: ${e.code}`].join('\n');
    }
    return head;
  }

  function syncSessionToLab(S) {
    // Persister les variables sérialisables de rootScope dans S.L.psVars pour snapshot/restore & partage console
    const out = {};
    for (const [k, v] of Object.entries(S.rootScope.v)) {
      if (v && v.__sb) continue;
      if (isObj(v) && v.__t === 'PSCmdlet') continue;
      try {
        JSON.stringify(v);
        out[k] = v;
      } catch (e) {
        /* ignorer objets circulaires */
      }
    }
    S.L.psVars = out;
  }

  function exec(S, line) {
    let src = String(line == null ? '' : line);
    if (S.here) {
      if (src === '#annuler') {
        delete S.here;
        return { out: 'Saisie annulée.' };
      }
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
        if (S.sideOut.length) {
          outs.push(S.sideOut.join('\n'));
          S.sideOut = [];
        }
        if (S.sideErr.length) {
          outs.push(S.sideErr.join('\n'));
          S.sideErr = [];
        }
        if (st.k !== 'assign' && st.k !== 'func' && st.k !== 'inc' && r && r.length) {
          const txt = render(r);
          if (txt) outs.push(txt);
        }
      }
      syncSessionToLab(S);
    } catch (e) {
      const pe =
        e instanceof PSError ? e : new PSError(e && e.message ? e.message : String(e));
      S.errors.push(pe);
      S.lastOk = false;
      if (S.sideOut.length) outs.push(S.sideOut.join('\n'));
      if (S.sideErr.length) outs.push(S.sideErr.join('\n'));
      outs.push(errText(pe));
      syncSessionToLab(S);
      return {
        out: outs.filter(Boolean).join('\n'),
        err: true,
        clear: S.clear || undefined,
      };
    }

    const out = outs.filter(Boolean).join('\n').replace(/\n+$/, '');
    return { out, clear: S.clear || undefined };
  }

  // ===================================================================== session, prompt, complétion Tab, coloration, topologie SVG
  function session(L, routerName) {
    L.R = L.R || {};
    L.R[routerName] = L.R[routerName] || { out: [] };
    if (L._mainSession && routerName === 'ADM-QL01') return L._mainSession;
    const hostKey =
      Object.keys(L.hosts).find(
        (k) => k.toLowerCase() === String(routerName || 'ADM-QL01').toLowerCase(),
      ) || 'ADM-QL01';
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
    if (hostKey === 'ADM-QL01')
      Object.defineProperty(L, '_mainSession', { value: S, configurable: true });
    return S;
  }

  function prompt(S) {
    if (S.here) return '>> ';
    const prefix =
      S.remoteStack && S.remoteStack.length
        ? `[${S.host.toLowerCase()}${S.jeaConfig ? ':' + S.jeaConfig : ''}] `
        : '';
    return `${prefix}PS ${S.cwd}> `;
  }

  function allCommandNames(S) {
    return Object.values(C)
      .map((c) => c.name)
      .concat(Object.values((S && S.funcs) || {}).map((f) => f.name));
  }

  function complete(S, line) {
    const m = /(^|[\s|;({])([-$]?[\w.\\/:~-]*)$/.exec(line || '');
    if (!m) return null;
    const frag = m[2];
    const head = line.slice(0, line.length - frag.length);
    let cands = [];
    if (frag.startsWith('$')) {
      const vars = Object.keys(S.rootScope.v).concat([
        'true',
        'false',
        'null',
        'PSVersionTable',
        'HOME',
        'PWD',
        'Error',
        'ErrorActionPreference',
        '_',
      ]);
      cands = Array.from(new Set(vars))
        .filter((v) => v.toLowerCase().startsWith(frag.slice(1).toLowerCase()))
        .map((v) => '$' + v);
    } else if (frag.startsWith('-')) {
      const cm = /([A-Za-z]+-[A-Za-z0-9]+)(?![\s\S]*\|)[^|]*$/.exec(head);
      const cmdKey = cm && (ALIASES[cm[1].toLowerCase()] || cm[1].toLowerCase());
      const c = cmdKey && C[cmdKey];
      const doc = cmdKey && DOC_BY_NAME[cmdKey];
      const syn = (doc && doc.syn) || (c && c.help && c.help.syn) || '';
      const params = (syn.match(/-[A-Za-z]+/g) || []).concat([
        '-ErrorAction',
        '-WhatIf',
        '-Verbose',
      ]);
      const ops = [
        '-eq',
        '-ne',
        '-gt',
        '-ge',
        '-lt',
        '-le',
        '-like',
        '-notlike',
        '-match',
        '-and',
        '-or',
        '-not',
        '-contains',
        '-in',
      ];
      cands = Array.from(new Set(cm ? params : ops)).filter((p) =>
        p.toLowerCase().startsWith(frag.toLowerCase()),
      );
    } else if (/^[.\\/~]|[A-Za-z]:\\/i.test(frag)) {
      const sep = isWinHost(S.L, S.host) ? '\\' : '/';
      const idx = Math.max(frag.lastIndexOf('\\'), frag.lastIndexOf('/'));
      const dirPart = idx >= 0 ? frag.slice(0, idx + 1) : '';
      const nameFrag = idx >= 0 ? frag.slice(idx + 1) : frag;
      const list = fsList(S.L, S.host, dirPart || '.', S.cwd, false);
      cands = list
        .map((n) => dirPart + baseName(n.path) + (n.t === 'd' ? sep : ''))
        .filter((p) => p.toLowerCase().startsWith((dirPart + nameFrag).toLowerCase()));
    } else {
      cands = allCommandNames(S)
        .concat(Object.keys(ALIASES))
        .filter((c) => c.toLowerCase().startsWith(frag.toLowerCase()));
    }
    if (!cands.length) return null;
    if (cands.length === 1)
      return (
        head +
        cands[0] +
        (frag.startsWith('$') || cands[0].endsWith('\\') || cands[0].endsWith('/')
          ? ''
          : ' ')
      );
    let pre = cands[0];
    for (const c of cands) {
      while (pre && !c.toLowerCase().startsWith(pre.toLowerCase()))
        pre = pre.slice(0, -1);
    }
    return pre.length > frag.length ? head + pre : head + cands.sort()[0];
  }

  function help(S, line) {
    const m = /([A-Za-z]+-[A-Za-z0-9]+)/.exec(line || '');
    if (m) {
      const k = ALIASES[m[1].toLowerCase()] || m[1].toLowerCase();
      const doc =
        DOC_BY_NAME[k] ||
        (C[k] && { name: C[k].name, syn: C[k].help.syn, desc: C[k].help.d });
      if (doc) return `${doc.name}\n  ${doc.syn}\n  ${doc.desc}`;
    }
    return 'Utilise Get-Help <Cmdlet> -Examples, Get-Command -Noun AD* ou <Cmdlet> | Get-Member.';
  }

  function classify(line) {
    const t = String(line || '');
    if (
      /^(ParserError:|Line \||\s+\d+ \||\s+\||Status: [45]|ErrorCode: |[A-Za-z][\w.-]+: .*(cannot|failed|not recognized|not found|denied|invalid|missing|insufficient|disabled|tampered|expired))/i.test(
        t,
      )
    )
      return 'err';
    if (/^What if: /i.test(t)) return 'chg';
    if (/^WARNING: /i.test(t)) return 'chg';
    if (/^VERBOSE: /i.test(t)) return 'sys';
    if (/^(Welcome to Microsoft Graph!|Signature verified|Valid\b)/i.test(t))
      return 'okk';
    if (/^\[Simulation\]/.test(t)) return 'sys';
    return null;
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

  PW.effectiveExecutionPolicy = () => 'AllSigned';
  SWITCHES.add('effective');
  const administrative = new Set();
  function register(syn, d, ex, run, write = false) {
    const name = syn.split(' ')[0],
      key = name.toLowerCase();
    const mod = /^(Get|Update|Set|Start)-MgSecurity/.test(name)
      ? 'Microsoft.Graph.Security'
      : /^Invoke-MgGraphRequest$/.test(name)
        ? 'Microsoft.Graph.Authentication'
        : /AzAccessToken$/.test(name)
          ? 'Az.Accounts'
          : name === 'Invoke-RestMethod'
            ? 'Microsoft.PowerShell.Utility'
            : name === 'Invoke-HardeningKitty'
              ? 'HardeningKitty'
              : name === 'Install-WindowsUpdate'
                ? 'PSWindowsUpdate'
                : name.includes('Aurora')
      ? 'Aurora'
      : name.includes('-Mp')
        ? 'Defender'
        : name.includes('BitLocker')
          ? 'BitLocker'
          : 'Windows';
    const params = (syn.match(/-[a-zA-Z_]+/g) || [])
      .slice(1)
      .map((x) => x.slice(1).toLowerCase());
    DOC_BY_NAME[key] = { name, mod, syn, desc: d, ex: [ex] };
    if (write) administrative.add(key);
    def(name, { syn, d }, (S, b, input, sc) => {
      try {
        const h = hostOf(S),
          L = S.L;
        const invalid = Object.keys(b.named).find((k) => {
          const k2 = k.replace(/^__sw_/, '');
          return (
            !params.includes(k2) &&
            ![
              'verbose',
              'erroraction',
              'ea',
              ...(write ? ['whatif', 'confirm'] : []),
            ].includes(k2)
          );
        });
        if (invalid)
          throw new Error(
            "A parameter cannot be found that matches parameter name '" + invalid + "'.",
          );
        if (b.pos.length > params.length)
          throw new Error(
            'A positional parameter cannot be found that accepts argument ' +
              b.pos.at(-1),
          );
        const arg = (k, i, defaultValue) => pget(b, k) ?? b.pos[i] ?? defaultValue;
        if (write && !shouldRun(S, b, sc, h.name, name)) return [];
        const result = run(L, h, arg, b, input);
        return result == null
          ? []
          : [].concat(result).map((x) => (isObj(x) ? T('PSCustomObject', { ...x }) : x));
      } catch (err) {
        throw new PSError(err.message, { cmd: name, id: 'InvalidOperation' });
      }
    });
  }
  register(
    'Get-MpComputerStatus',
    'État du moteur local et protection anti-falsification.',
    'Get-MpComputerStatus | Select-Object IsTamperProtected,AntivirusSignatureAge',
    PW.deviceStatus,
  );
  register(
    'Get-MpPreference',
    'Lit les exclusions et les tableaux parallèles des règles ASR.',
    '(Get-MpPreference).ExclusionPath',
    (L, h) => PW.preference(h),
  );
  register(
    'Update-MpSignature',
    'Actualise les renseignements de sécurité via le canal approuvé.',
    'Update-MpSignature',
    (L, h) => {
      PW.set(L, h, 'signatures', 'À jour');
    },
    true,
  );
  register(
    'Remove-MpPreference -ExclusionPath <String[]>',
    'Supprime une exclusion héritée encore modifiable dans la maquette.',
    'Remove-MpPreference -ExclusionPath "C:\\Temp"',
    (L, h, a) => {
      const paths = [].concat(a('ExclusionPath', 0));
      for (const path of paths) PW.removePath(L, h, path);
    },
    true,
  );
  register(
    'Add-MpPreference -AttackSurfaceReductionRules_Ids <String> -AttackSurfaceReductionRules_Actions <String>',
    'Affecte un mode à la règle Office du poste pilote.',
    'Add-MpPreference -AttackSurfaceReductionRules_Ids ' +
      PW.office +
      ' -AttackSurfaceReductionRules_Actions AuditMode',
    (L, h, a) => {
      if (String(a('AttackSurfaceReductionRules_Ids', 0)).toUpperCase() !== PW.office)
        throw new Error('Invalid ASR rule ID.');
      const value = String(a('AttackSurfaceReductionRules_Actions', 1)).toLowerCase();
      PW.set(
        L,
        h,
        'asr',
        { auditmode: 'Audit', enabled: 'Blocage', 1: 'Blocage', 2: 'Audit' }[value],
      );
    },
    true,
  );
  register(
    'Get-BitLockerVolume [-MountPoint <String>]',
    'État du seul volume simulé, sans secret de récupération.',
    'Get-BitLockerVolume -MountPoint C:',
    (L, h, a) => {
      if (!/^c:\\?$/i.test(a('MountPoint', 0, 'C:')))
        throw new Error('Volume not found.');
      return PW.volume(h);
    },
  );
  register(
    'Resume-BitLocker -MountPoint <String>',
    'Réactive les protecteurs après vérification du séquestre.',
    'Resume-BitLocker -MountPoint C:',
    (L, h, a) => {
      if (!/^c:\\?$/i.test(a('MountPoint', 0)))
        throw new Error('Volume not found. Specify -MountPoint C:');
      PW.set(L, h, 'bitlocker', 'Protégé');
      return PW.volume(h);
    },
    true,
  );
  register(
    'Get-NetFirewallProfile [-Name <String>]',
    'Profils locaux du pare-feu.',
    'Get-NetFirewallProfile | Select-Object Name,Enabled',
    (L, h, a) =>
      ['Domain', 'Private', 'Public']
        .filter((x) => compare('like', x, a('Name', 0, '*')))
        .map((Name) => ({
          Name,
          Enabled: Name !== 'Public' || h.settings.firewall === 'Actif',
          DefaultInboundAction: 'Block',
        })),
  );
  register(
    'Set-NetFirewallProfile -Profile <String[]> -Enabled <Boolean>',
    'Active les profils dans le périmètre du laboratoire.',
    'Set-NetFirewallProfile -Profile Public -Enabled True',
    (L, h, a) => {
      const list = [].concat(a('Profile', 0)).map((x) => String(x).toLowerCase());
      const en = a('Enabled', 1);
      if (!(en === true || /^true$/i.test(String(en)))) throw new Error('Le rôle de durcissement interdit de désactiver un profil du pare-feu.');
      if (!list.includes('public') && !list.includes('any')) throw new Error('Domain et Private sont déjà actifs : c’est le profil Public qui est désactivé sur ce poste.');
      PW.set(L, h, 'firewall', 'Actif');
    },
    true,
  );
  register(
    'Get-SmbClientConfiguration',
    'Contrôle la signature exigée par le client.',
    'Get-SmbClientConfiguration | Select-Object RequireSecuritySignature',
    (L, h) => ({ RequireSecuritySignature: h.settings.smb === 'Requise' }),
  );
  register(
    'Get-AppLockerPolicy -Effective',
    'Affiche la collection des exécutables du poste.',
    'Get-AppLockerPolicy -Effective',
    (L, h, a) => ({
      RuleCollections: 'Exe',
      EnforcementMode: h.settings.applocker === 'Audit' ? 'AuditOnly' : 'Enabled',
      PolicyStore: a('Effective', 0) ? 'Effective' : 'Local',
    }),
  );
  register(
    'Get-CimInstance -ClassName <String> [-Namespace <String>]',
    'Classes d’état du poste.',
    'Get-CimInstance -Namespace root\\Microsoft\\Windows\\DeviceGuard -ClassName Win32_DeviceGuard',
    (L, h, a) => {
      switch (String(a('ClassName', 0)).toLowerCase()) {
        case 'win32_deviceguard':
          if (
            !/^root[\\/]microsoft[\\/]windows[\\/]deviceguard$/i.test(a('Namespace', 1))
          )
            throw new Error('Invalid class in the selected namespace.');
          return PW.guard(h);
        case 'win32_operatingsystem':
          return {
            Caption: h.os.caption,
            CSName: h.name,
            LastBootUpTime: new Date(h.boot ? h.last : L.now - 24 * H),
          };
        case 'win32_computersystem':
          return { Name: h.name, Domain: 'aurora.local', PartOfDomain: true };
        case 'win32_process':
          return PW.processes(L, h).map((p) => ({
            Name: p.ProcessName + '.exe',
            ProcessId: p.Id,
            ParentProcessId: p.ParentId,
            CommandLine: p.CommandLine || p.ProcessName + '.exe',
            CreationDate: p.StartTime,
          }));
        default:
          throw new Error('Invalid class.');
      }
    },
  );
  register(
    'Get-Process [-Name <String>] [-Id <Int32>]',
    'Instantané des processus de la machine.',
    'Get-Process -Name explorer',
    (L, h, a) => {
      const rows = PW.processes(L, h).filter(
        (x) =>
          compare('like', x.ProcessName, a('Name', 0, '*')) &&
          x.Id === Number(a('Id', 1, x.Id)),
      );
      if (!rows.length)
        throw new Error('Cannot find a process matching the specified criteria.');
      return rows;
    },
  );
  register(
    'Get-Service [-Name <String>]',
    'Services de sécurité de la maquette.',
    'Get-Service -Name WinDefend',
    (L, h, a) => {
      const rows = ['WinDefend', 'Sysmon64', 'AppIDSvc', 'Sense', 'mpssvc', 'Wecsvc', 'WinRM'].filter((n) =>
        compare('like', n, a('Name', 0, '*')),
      );
      if (!rows.length)
        throw new Error('Cannot find any service with the specified name.');
      return rows.map((Name) => ({
        Status: Name === 'Sense' && !PW.observed(L, h) ? 'Stopped' : 'Running',
        Name,
        StartType: Name === 'AppIDSvc' ? 'Manual' : 'Automatic',
      }));
    },
  );
  register(
    'Start-Service -Name <String>',
    'Démarre un service Windows local (ex. Sense pour le capteur EDR).',
    'Start-Service -Name Sense',
    (L, h, a) => {
      const n = String(a('Name', 0) || '');
      if (/^sense$/i.test(n)) {
        PW.set(L, h, 'sensor', 'Actif');
        return null;
      }
      if (/^(windefend|sysmon64|appidsvc|mpssvc|wecsvc|winrm)$/i.test(n)) return null;
      throw new Error('Cannot find any service with service name ' + n + '.');
    },
    true,
  );
  register(
    'Restart-Service -Name <String>',
    'Redémarre un service Windows local.',
    'Restart-Service -Name Sense',
    (L, h, a) => {
      const n = String(a('Name', 0) || '');
      if (/^sense$/i.test(n)) {
        PW.set(L, h, 'sensor', 'Actif');
        return { Status: 'Running', Name: 'Sense' };
      }
      return { Status: 'Running', Name: n };
    },
    true,
  );
  register(
    'Get-WinEvent [-LogName <String>] [-FilterHashtable <Hashtable>] [-MaxEvents <Int32>]',
    'Filtre les événements locaux par canal, fournisseur ou identifiant.',
    'Get-WinEvent -FilterHashtable @{LogName="Microsoft-Windows-Sysmon/Operational"; Id=3}',
    (L, h, a) => {
      const filter = a('FilterHashtable', 1, {});
      const max = Number(a('MaxEvents', 2, 100));
      // Recette : lire les événements d'audit (1122 / 8003 / 3076) après avoir rejoué les usages métier en mode Audit
      const fk = Object.fromEntries(Object.entries(filter).map(([k, v]) => [k.toLowerCase(), v]));
      const log = String(fk.logname || a('LogName', 0, '') || '');
      const ids = [].concat(fk.id == null ? [] : fk.id).map(Number);
      const recette = [['asr', /Windows Defender\/Operational$/i, 1122], ['applocker', /AppLocker\/EXE and DLL$/i, 8003], ['wdac', /CodeIntegrity\/Operational$/i, 3076]].find(([, re, id]) => re.test(log) && ids.includes(id));
      if (recette && h.settings[recette[0]] === 'Audit') PW.test(L, h, recette[0]);
      if (!Number.isInteger(max) || max < 1) throw new Error('Invalid MaxEvents value.');
      const rows = PW.events(L, h).filter(
        (r) =>
          compare('like', r.LogName, a('LogName', 0, '*')) &&
          Object.entries(filter).every(([k, v]) =>
            k.toLowerCase() === 'starttime'
              ? r.TimeCreated >= new Date(v)
              : [].concat(v).some((y) => compare('like', getProp(r, k), y)),
          ),
      );
      if (!rows.length)
        throw new Error(
          'No events were found that match the specified selection criteria.',
        );
      return rows.slice(0, max);
    },
  );
  register(
    'Get-AuroraControl [-Id <String>]',
    'Module pédagogique. Rapproche le résultat effectif de la cible Aurora.',
    'Get-AuroraControl | Where-Object Status -eq Écart',
    (L, h, a) =>
      PW.findings(L, h)
        .filter((p) => compare('like', p.id, a('Id', 0, '*')))
        .map((p) => ({
          Id: p.id,
          Value: p.value,
          Target: p.target,
          Status: p.status,
          Pending: p.pending || '',
        })),
  );
  register(
    'Set-AuroraControl -Id <String> [-Value <String>]',
    'Module pédagogique. Affecte la cible approuvée ou place une stratégie applicative en audit.',
    'Set-AuroraControl -Id sensor',
    (L, h, a) => {
      const key = String(a('Id', 0)).toLowerCase();
      PW.set(L, h, key, a('Value', 1, PW.policies[key]?.target));
    },
    true,
  );
  register(
    'Test-AuroraApplication -Id <String>',
    'Lance la recette du poste en audit.',
    'Test-AuroraApplication -Id asr',
    (L, h, a) => PW.test(L, h, a('Id', 0)),
    true,
  );
  register(
    'Repair-AuroraApplication -Id <String>',
    'Déploie la correction métier validée après conflit.',
    'Repair-AuroraApplication -Id asr',
    (L, h, a) => PW.repair(L, h, a('Id', 0)),
    true,
  );
  register(
    'Invoke-AuroraAudit [-Profile <String>]',
    'Fige une mesure datée dans le dossier du poste.',
    'Invoke-AuroraAudit -Profile Socle',
    (L, h, a) => {
      const { rows, ...r } = PW.audit(L, h, a('Profile', 0, 'Socle'));
      return r;
    },
    true,
  );
  register(
    'Get-AuroraAlert [-Id <String>]',
    'Lit les alertes du centre opérationnel.',
    'Get-AuroraAlert -Id A17',
    (L, h, a) =>
      Object.values(L.alerts)
        .filter((x) => compare('like', x.id, a('Id', 0, '*')))
        .map((x) => ({
          Id: x.id,
          Host: x.host,
          Title: x.title,
          Status: x.status,
          Owner: x.owner,
        })),
  );
  register(
    'Get-AuroraEvent [-ComputerName <String>] [-ProcessId <Int32>]',
    'Interroge la télémétrie centralisée.',
    'Get-AuroraEvent -ComputerName COM-TH01 -ProcessId 4312',
    (L, h, a) =>
      L.timeline
        .filter(
          (x) =>
            compare('like', x.name, a('ComputerName', 0, h.name)) &&
            x.pid === Number(a('ProcessId', 1, x.pid)),
        )
        .map((x) => ({
          Record: x.uid,
          ProcessId: x.pid,
          Image: x.image,
          Type: x.label,
          Detail: x.detail,
        })),
  );
  register(
    'Invoke-AuroraDiagnostic',
    'Envoie les événements de test définis par les stratégies actives.',
    'Invoke-AuroraDiagnostic',
    (L, h) => PW.sample(L, h),
    true,
  );
  register(
    'Restart-Computer [-Force]',
    'Redémarrage simulé pendant la fenêtre de maintenance.',
    'Restart-Computer',
    (L, h) => PW.restart(L, h),
    true,
  );
  SWITCHES.add('close');
  register(
    'Set-MpPreference [-AttackSurfaceReductionRules_Ids <String[]>] [-AttackSurfaceReductionRules_Actions <String[]>] [-MAPSReporting <String>] [-DisableRealtimeMonitoring <Boolean>]',
    'Modifie les préférences de Microsoft Defender Antivirus (règles ASR, protection cloud, temps réel). La protection contre la falsification ne se règle pas ici : elle se gère depuis le portail Defender ou Intune.',
    'Set-MpPreference -AttackSurfaceReductionRules_Ids ' + PW.office + ' -AttackSurfaceReductionRules_Actions AuditMode',
    (L, h, a) => {
      const ids = a('AttackSurfaceReductionRules_Ids', 0);
      const acts = a('AttackSurfaceReductionRules_Actions', 1);
      const maps = a('MAPSReporting', 2);
      const rt = a('DisableRealtimeMonitoring', 3);
      let done = false;
      if (ids != null || acts != null) {
        if (ids == null || acts == null) throw new Error('AttackSurfaceReductionRules_Ids and AttackSurfaceReductionRules_Actions must be specified together.');
        if (String([].concat(ids)[0]).toUpperCase() !== PW.office) throw new Error('Invalid ASR rule ID.');
        const v = String([].concat(acts)[0]).toLowerCase();
        const mode = { auditmode: 'Audit', 2: 'Audit', enabled: 'Blocage', 1: 'Blocage', disabled: 'Désactivé', 0: 'Désactivé', warn: 'Avertir', 6: 'Avertir' }[v];
        if (!mode) throw new Error("Cannot convert value '" + v + "' to type 'Microsoft.PowerShell.Cmdletization.GeneratedTypes.MpPreference.ASRRuleActionType'.");
        if (mode === 'Avertir') throw new Error('Le mode Avertir n’est pas utilisé pour cette règle à Aurora : choisis AuditMode ou Enabled.');
        PW.set(L, h, 'asr', mode);
        done = true;
      }
      if (maps != null) {
        if (!/^(2|advanced|1|basic)$/i.test(String(maps))) throw new Error('Le rôle de durcissement interdit de désactiver la protection fournie par le cloud.');
        PW.set(L, h, 'cloud', 'Actif');
        done = true;
      }
      if (rt != null) {
        if (rt === true || /^true$/i.test(String(rt))) throw new Error('Le rôle de durcissement interdit de désactiver la protection en temps réel.');
        PW.set(L, h, 'av', 'Actif');
        done = true;
      }
      if (!done) throw new Error('Specify at least one preference to change.');
    },
    true,
  );
  register(
    'Backup-BitLockerKeyProtector -MountPoint <String> -KeyProtectorId <String>',
    'Sauvegarde un protecteur de clé BitLocker (mot de passe de récupération) dans Active Directory Domain Services.',
    '$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq RecoveryPassword ; Backup-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId',
    (L, h, a) => {
      if (!/^c:\\?$/i.test(a('MountPoint', 0))) throw new Error('Volume not found. Specify -MountPoint C:');
      const id = a('KeyProtectorId', 1);
      if (id == null || id === '') throw new Error("Cannot process command because of one or more missing mandatory parameters: KeyProtectorId.");
      const kp = PW.volume(h).KeyProtector.find((k) => k.KeyProtectorId.toLowerCase() === String(id).toLowerCase());
      if (!kp) throw new Error('The key protector ' + id + ' was not found on volume C:.');
      if (kp.KeyProtectorType !== 'RecoveryPassword') throw new Error('Only a RecoveryPassword key protector can be backed up.');
      PW.set(L, h, 'escrow', 'Vérifié');
      return PW.volume(h);
    },
    true,
  );
  register(
    'Set-SmbClientConfiguration -RequireSecuritySignature <Boolean> [-Force]',
    'Exige la signature SMB sur le client Windows.',
    'Set-SmbClientConfiguration -RequireSecuritySignature $true',
    (L, h, a) => {
      const req = a('RequireSecuritySignature', 0);
      if (req !== true && !/^true$/i.test(String(req)))
        throw new Error('Only enabling RequireSecuritySignature is permitted here.');
      PW.set(L, h, 'smb', 'Requise');
      return { RequireSecuritySignature: true, ComputerName: h.name };
    },
    true,
  );
  register(
    'Set-ItemProperty -Path <String> -Name <String> -Value <Object>',
    'Modifie une valeur de registre de durcissement (RunAsPPL, DeviceGuard, InactivityTimeoutSecs).',
    'Set-ItemProperty -Path HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa -Name RunAsPPL -Value 1',
    (L, h, a) => {
      const p = String(a('Path', 0) || '');
      const n = String(a('Name', 1) || '');
      const v = a('Value', 2);
      if (/\\Lsa$/i.test(p) && /^RunAsPPL$/i.test(n) && Number(v) === 1) {
        PW.set(L, h, 'lsa', 'Actif');
        return { Path: p, Name: n, Value: 1, Status: 'PendingReboot' };
      }
      if (/\\DeviceGuard$/i.test(p) && /^(EnableVirtualizationBasedSecurity|LsaCfgFlags)$/i.test(n) && Number(v) >= 1) {
        PW.set(L, h, 'guard', 'Actif');
        return { Path: p, Name: n, Value: Number(v), Status: 'PendingReboot' };
      }
      if (/\\Policies\\System$/i.test(p) && /^InactivityTimeoutSecs$/i.test(n) && Number(v) > 0 && Number(v) <= 600) {
        PW.set(L, h, 'screen', '10 min');
        return { Path: p, Name: n, Value: Number(v), Status: 'Applied' };
      }
      throw new Error('Unsupported registry path or value in this lab.');
    },
    true,
  );
  register(
    'Install-WindowsUpdate [-AcceptAll] [-IgnoreReboot] [-AutoReboot]',
    'Installe les mises à jour en attente (module communautaire PSWindowsUpdate ; redémarrage requis).',
    'Install-WindowsUpdate -AcceptAll -IgnoreReboot',
    (L, h, a) => {
      if (!a('AcceptAll', 0)) throw new Error('Interactive approval is not available in this session: use -AcceptAll.');
      PW.set(L, h, 'updates', 'Installés');
      return [
        { ComputerName: h.name, Status: 'Installed', KB: 'KB5072033', Size: '3 GB', Title: '2026-12 Cumulative Update for Windows 11 Version 24H2 for x64-based Systems (KB5072033)' },
        { ComputerName: h.name, Status: 'Installed', KB: 'KB890830', Size: '82 MB', Title: 'Windows Malicious Software Removal Tool x64 - v5.143 (KB890830)' },
        'WARNING: Reboot is required to complete installation. Use Restart-Computer during the maintenance window.',
      ];
    },
    true,
  );
  register(
    'Set-AppLockerPolicy -XmlPolicy <String> [-Merge]',
    'Applique une stratégie AppLocker à partir d’un fichier XML (l’attribut EnforcementMode de la collection fixe Audit ou Appliqué).',
    'Set-AppLockerPolicy -XmlPolicy C:\\Policies\\AppLocker-Aurora-Enforce.xml',
    (L, h, a) => {
      const path = String(a('XmlPolicy', 0) || '');
      let xml;
      try { xml = PW.fs.fsRead(L, h.name, path, 'C:\\Scripts'); } catch (e) { xml = null; }
      if (xml == null) throw new Error("Could not find file '" + path + "'.");
      const m = String(xml).match(/EnforcementMode="(\w+)"/);
      if (!m) throw new Error('The AppLocker policy XML is not valid.');
      const target = m[1] === 'Enabled' ? 'Appliqué' : m[1] === 'AuditOnly' ? 'Audit' : null;
      if (!target) throw new Error('EnforcementMode ' + m[1] + ' is not allowed by the hardening role.');
      PW.set(L, h, 'applocker', target);
    },
    true,
  );
  register(
    'ConvertFrom-CIPolicy -XmlFilePath <String> [-BinaryFilePath <String>]',
    'Compile et applique une stratégie WDAC (App Control for Business) sur le poste.',
    'ConvertFrom-CIPolicy -XmlFilePath C:\\Policies\\Aurora-WDAC.xml -BinaryFilePath C:\\Windows\\System32\\CodeIntegrity\\SIPolicy.p7b',
    (L, h, a) => {
      const xml = String(a('XmlFilePath', 0) || '');
      if (!/\.xml$/i.test(xml)) throw new Error('Specify a valid .xml CI policy file.');
      PW.set(L, h, 'wdac', 'Appliqué');
      return { Policy: xml, Mode: 'Appliqué', RebootRequired: true };
    },
    true,
  );
  ['accepteula', 'q', 'userpes', 'delete'].forEach((sw) => SWITCHES.add(sw));
  register(
    'BackupToAAD-BitLockerKeyProtector -MountPoint <String> -KeyProtectorId <String>',
    'Sauvegarde un protecteur de clé BitLocker (mot de passe de récupération) dans Microsoft Entra ID.',
    '$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq RecoveryPassword ; BackupToAAD-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId',
    (L, h, a) => {
      if (!/^c:\\?$/i.test(a('MountPoint', 0))) throw new Error('Volume not found. Specify -MountPoint C:');
      const id = a('KeyProtectorId', 1);
      if (id == null || id === '') throw new Error("Cannot process command because of one or more missing mandatory parameters: KeyProtectorId.");
      const kp = PW.volume(h).KeyProtector.find((k) => k.KeyProtectorId.toLowerCase() === String(id).toLowerCase());
      if (!kp) throw new Error('The key protector ' + id + ' was not found on volume C:.');
      if (kp.KeyProtectorType !== 'RecoveryPassword') throw new Error('Only a RecoveryPassword key protector can be backed up.');
      PW.set(L, h, 'escrow', 'Vérifié');
      return PW.volume(h);
    },
    true,
  );
  register(
    'Enable-BitLocker -MountPoint <String> [-EncryptionMethod <String>]',
    'Active la protection BitLocker sur le volume système.',
    'Enable-BitLocker -MountPoint C:',
    (L, h, a) => {
      if (!/^c:\\?$/i.test(a('MountPoint', 0)))
        throw new Error('Volume not found. Specify -MountPoint C:');
      PW.set(L, h, 'bitlocker', 'Protégé');
      return PW.volume(h);
    },
    true,
  );
  register(
    'Start-MpScan [-ScanType <String>]',
    'Lance une analyse Microsoft Defender (QuickScan ou FullScan).',
    'Start-MpScan -ScanType QuickScan',
    (L, h, a) => ({ ComputerName: h.name, ScanType: a('ScanType', 0, 'QuickScan'), Status: 'Completed' }),
  );
  register(
    'Get-MpThreat',
    'Liste les menaces actives ou historiques détectées par Microsoft Defender.',
    'Get-MpThreat',
    (L, h) => [{ ThreatID: 2147735503, ThreatName: 'Trojan:PowerShell/AuroraMacro.A', IsActive: false, Resources: ['C:\\Users\\thomas\\Downloads\\Invitation.docm'] }],
  );
  register(
    'Get-MpThreatDetection',
    'Affiche les détections récentes de Microsoft Defender.',
    'Get-MpThreatDetection',
    (L, h) => [{ ThreatID: 2147735503, ProcessName: 'powershell.exe', ActionSuccess: true, ComputerName: h.name }],
  );
  register(
    'Remove-MpThreat',
    'Supprime les menaces en quarantaine détectées par Microsoft Defender.',
    'Remove-MpThreat',
    (L, h) => ({ ComputerName: h.name, Removed: true }),
    true,
  );
  register(
    'Get-NetTCPConnection [-State <String>] [-RemoteAddress <String>] [-OwningProcess <Int32>]',
    'Affiche les connexions TCP actives ou récentes sur le poste.',
    'Get-NetTCPConnection -State Established',
    (L, h, a) => {
      const state = a('State', 0, '*');
      const remote = a('RemoteAddress', 1, '*');
      const pid = a('OwningProcess', 2);
      const rows = [
        { LocalAddress: '10.10.20.14', LocalPort: 51422, RemoteAddress: '192.0.2.44', RemotePort: 443, State: 'Established', OwningProcess: 4312 },
        { LocalAddress: '10.10.20.10', LocalPort: 49812, RemoteAddress: '10.10.1.50', RemotePort: 5985, State: 'Established', OwningProcess: 1840 },
        { LocalAddress: '10.10.20.18', LocalPort: 52301, RemoteAddress: '192.0.2.44', RemotePort: 443, State: 'Established', OwningProcess: 7312 },
      ].filter(
        (r) =>
          compare('like', r.State, state) &&
          compare('like', r.RemoteAddress, remote) &&
          (pid == null || r.OwningProcess === Number(pid)),
      );
      return rows;
    },
  );
  register(
    'Get-FileHash -Path <String> [-Algorithm <String>]',
    'Calcule l’empreinte cryptographique d’un fichier suspect.',
    'Get-FileHash -Path C:\\Users\\thomas\\Downloads\\Invitation.docm -Algorithm SHA256',
    (L, h, a) => ({
      Algorithm: String(a('Algorithm', 1, 'SHA256')).toUpperCase(),
      Hash: 'E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855',
      Path: String(a('Path', 0) || ''),
    }),
  );
  register(
    'Stop-Process -Id <Int32> [-Force]',
    'Termine un processus par son identifiant PID.',
    'Stop-Process -Id 4312 -Force',
    (L, h, a) => ({ ProcessId: Number(a('Id', 0)), Status: 'Terminated', ComputerName: h.name }),
    true,
  );
  register(
    'New-NetFirewallRule -DisplayName <String> [-Direction <String>] [-Action <String>] [-Profile <String>]',
    'Crée une règle de pare-feu Windows Defender (ex. isolement réseau d’urgence).',
    'New-NetFirewallRule -DisplayName "Isolation-INC-417" -Direction Outbound -Action Block',
    (L, h, a) => ({
      DisplayName: String(a('DisplayName', 0) || ''),
      Direction: String(a('Direction', 1, 'Outbound')),
      Action: String(a('Action', 2, 'Block')),
      Enabled: 'True',
    }),
    true,
  );
  register(
    'New-CIPolicy -Level <String> -FilePath <String> [-UserPEs]',
    'Génère un fichier XML de stratégie WDAC (App Control for Business).',
    'New-CIPolicy -Level Publisher -FilePath C:\\Policies\\Aurora-WDAC.xml -UserPEs',
    (L, h, a) => ({
      FilePath: String(a('FilePath', 1) || ''),
      Level: String(a('Level', 0, 'Publisher')),
      UserPEs: !!a('UserPEs', 2),
      Status: 'Created',
    }),
    true,
  );
  register(
    'Set-RuleOption -FilePath <String> -Option <Int32> [-Delete]',
    'Active ou supprime une option de règle dans un fichier XML WDAC (ex. option 3 = Audit Mode).',
    'Set-RuleOption -FilePath C:\\Policies\\Aurora-WDAC.xml -Option 3 -Delete',
    (L, h, a) => ({
      FilePath: String(a('FilePath', 0) || ''),
      Option: Number(a('Option', 1)),
      Action: a('Delete', 2) ? 'Deleted' : 'Added',
    }),
    true,
  );
  def(
    'sysmon64',
    {
      syn: 'sysmon64 [-accepteula] [-i <config.xml> | -c [<config.xml>]]',
      d: 'Installe, affiche ou met à jour la configuration Sysmon64.',
    },
    (S, b) => {
      const h = hostOf(S),
        L = S.L;
      const cfg = pget(b, 'i', 'c');
      if (typeof cfg === 'string' && /\.xml$/i.test(cfg)) {
        PW.set(L, h, 'sysmon', 'Ciblé');
        if (h.settings.audit === 'Succès') PW.sample(L, h);
        return ['System Monitor v15.14 - System activity monitor', 'Configuration file validated.', 'Sysmon64 configuration updated from ' + cfg + ' (Events: 1, 3, 13).'];
      }
      if (pget(b, 'c') === true || !b.pos.length) {
        return [
          'System Monitor v15.14 - System activity monitor',
          'Current configuration:',
          ' - Service name: Sysmon64',
          ' - Profile: ' + h.settings.sysmon,
          ' - HashingAlgorithms: SHA256',
          ' - Rule configuration: ' + (h.settings.sysmon === 'Ciblé' ? 'ProcessCreate (1), NetworkConnect (3), RegistryEvent (13)' : 'Minimal'),
        ];
      }
      throw new PSError('Usage: sysmon64 -c | sysmon64 -accepteula -i <config.xml> | sysmon64 -c <config.xml>', { cmd: 'sysmon64', id: 'InvalidArgument' });
    },
  );
  ALIASES['sysmon'] = 'sysmon64';
  ALIASES['sysmon64.exe'] = 'sysmon64';
  def(
    'auditpol',
    {
      syn: 'auditpol /get /category:* | auditpol /set /subcategory:"Process Creation" /success:enable',
      d: 'Consulte ou configure la stratégie d’audit avancée Windows.',
    },
    (S, b) => {
      const h = hostOf(S),
        L = S.L;
      const raw = b.pos.map((x) => String(x)).join(' ');
      if (/\/get\b/i.test(raw)) {
        return [
          'System audit policy',
          'Category/Subcategory                      Setting',
          'Detailed Tracking',
          '  Process Creation                        ' + (h.settings.audit === 'Succès' ? 'Success' : 'No Auditing'),
          '  Process Termination                     No Auditing',
        ];
      }
      if (/\/set\b/i.test(raw) && /process\s+creation/i.test(raw) && /\/success:enable/i.test(raw)) {
        PW.set(L, h, 'audit', 'Succès');
        if (h.settings.sysmon === 'Ciblé') PW.sample(L, h);
        return ['The command was successfully executed.'];
      }
      throw new PSError('Usage: auditpol /get /category:* | auditpol /set /subcategory:"Process Creation" /success:enable', { cmd: 'auditpol', id: 'InvalidArgument' });
    },
  );
  ALIASES['auditpol.exe'] = 'auditpol';
  def(
    'reg',
    {
      syn: 'reg add <KeyName> /v <ValueName> /t <Type> /d <Data> [/f] | reg query <KeyName>',
      d: 'Lit ou modifie une clé du registre Windows.',
    },
    (S, b) => {
      const h = hostOf(S),
        L = S.L;
      const args = b.pos.map((x) => String(x));
      const sub = (args[0] || '').toLowerCase();
      const key = args[1] || '';
      if (sub === 'query') {
        if (/\\lsa$/i.test(key)) return [key, '    RunAsPPL    REG_DWORD    0x' + (h.settings.lsa === 'Actif' ? '1' : '0')];
        if (/\\audit$/i.test(key)) return [key, '    ProcessCreationIncludeCmdLine_Enabled    REG_DWORD    0x' + (h.cmdLineAudit ? '1' : '0')];
        return [key, '    (simulated key)'];
      }
      if (sub === 'add') {
        const vi = args.findIndex((x) => /^\/v$/i.test(x));
        const di = args.findIndex((x) => /^\/d$/i.test(x));
        const vname = vi >= 0 ? args[vi + 1] || '' : '';
        const vdata = di >= 0 ? args[di + 1] || '' : '';
        if (/\\audit$/i.test(key) && /^ProcessCreationIncludeCmdLine_Enabled$/i.test(vname) && Number(vdata) === 1) {
          h.cmdLineAudit = true;
          return ['The operation completed successfully.'];
        }
        if (/\\lsa$/i.test(key) && /^RunAsPPL$/i.test(vname) && Number(vdata) === 1) {
          PW.set(L, h, 'lsa', 'Actif');
          return ['The operation completed successfully.'];
        }
        if (/\\deviceguard$/i.test(key) && /^(EnableVirtualizationBasedSecurity|LsaCfgFlags)$/i.test(vname) && Number(vdata) >= 1) {
          PW.set(L, h, 'guard', 'Actif');
          return ['The operation completed successfully.'];
        }
        if (/\\policies\\system$/i.test(key) && /^InactivityTimeoutSecs$/i.test(vname) && Number(vdata) > 0 && Number(vdata) <= 600) {
          PW.set(L, h, 'screen', '10 min');
          return ['The operation completed successfully.'];
        }
        throw new PSError('Unsupported registry key or value in this lab: ' + key + ' /v ' + vname, { cmd: 'reg', id: 'InvalidArgument' });
      }
      throw new PSError('Usage: reg add <Key> /v <Name> /t <Type> /d <Data> /f', { cmd: 'reg', id: 'InvalidArgument' });
    },
  );
  ALIASES['reg.exe'] = 'reg';
  def(
    'winrm',
    {
      syn: 'winrm quickconfig [-q]',
      d: 'Configure le service WinRM pour la gestion et la collecte d’événements.',
    },
    () => [
      'WinRM service is already running on this machine.',
      'WinRM is set up for remote management on this computer.',
    ],
  );
  ALIASES['winrm.cmd'] = 'winrm';
  def(
    'wecutil',
    {
      syn: 'wecutil qc /q | wecutil cs <abonnement.xml> | wecutil gr <nom>',
      d: 'Configure Windows Event Collector (WEF) et les abonnements vers le collecteur central.',
    },
    (S, b) => {
      const h = hostOf(S),
        L = S.L;
      const sub = String(b.pos[0] || '').toLowerCase();
      if (sub === 'qc') {
        return ['Windows Event Collector service (Wecsvc) configured and started.'];
      }
      if (sub === 'cs') {
        const xml = String(b.pos[1] || '');
        if (!/\.xml$/i.test(xml)) throw new PSError('Specify a subscription XML file (e.g. C:\\WEF\\aurora-central.xml).', { cmd: 'wecutil', id: 'InvalidArgument' });
        PW.set(L, h, 'forward', 'Central');
        if (h.settings.sysmon === 'Ciblé' && h.settings.audit === 'Succès') PW.sample(L, h);
        return ['Subscription created from ' + xml + ' -> Collector: mon01.aurora.local (Central).'];
      }
      if (sub === 'gr') {
        const name = String(b.pos[1] || 'aurora-central');
        return [
          'Subscription: ' + name,
          '  RunTimeStatus: ' + (h.settings.forward === 'Central' ? 'Active' : 'Inactive'),
          '  LastError: 0',
          '  Collector: mon01.aurora.local',
        ];
      }
      throw new PSError('Usage: wecutil qc /q | wecutil cs <abonnement.xml> | wecutil gr <nom>', { cmd: 'wecutil', id: 'InvalidArgument' });
    },
  );
  ALIASES['wecutil.exe'] = 'wecutil';
  def(
    'manage-bde',
    {
      syn: 'manage-bde -status [C:]',
      d: 'Affiche l’état de chiffrement BitLocker d’un volume.',
    },
    (S, b) => {
      const h = hostOf(S);
      const v = PW.volume(h);
      return [
        'BitLocker Drive Encryption: Configuration Tool',
        'Volume C: [OS]',
        '  Size:                 238.47 GB',
        '  BitLocker Version:    2.0',
        '  Conversion Status:    ' + v.VolumeStatus,
        '  Percentage Encrypted: ' + v.EncryptionPercentage + '%',
        '  Protection Status:    ' + v.ProtectionStatus,
      ];
    },
  );
  ALIASES['manage-bde.exe'] = 'manage-bde';

  // ===================================================================== Microsoft Graph Security (Microsoft.Graph.Security)
  ['asSecureString', 'acceptall', 'ignorereboot', 'autoreboot', 'report', 'skipmachineinformation', 'merge', 'usedeviceauthentication'].forEach((sw) => SWITCHES.add(sw.toLowerCase()));
  const needGraph = (L, scope) => {
    if (!L.graph) throw new Error('Authentication needed. Please call Connect-MgGraph.');
    if (scope && !L.graph.some((x) => x.toLowerCase() === scope.toLowerCase()))
      throw new Error('Status: 403 (Forbidden)\nErrorCode: Forbidden\nThe caller does not have the required permission: ' + scope + '. Reconnect with Connect-MgGraph -Scopes ' + scope + '.');
  };
  const alertObj = (L, a) => {
    const d = PW.defender[a.id];
    return {
      Id: a.id,
      Title: d.name,
      Severity: PW.sevToGraph(a.severity),
      Status: PW.statusToGraph(a),
      Classification: PW.verdictToGraph[a.classification],
      Determination: a.classification === 'Incident' ? 'malware' : a.classification === 'Activité autorisée' ? 'lineOfBusinessApplication' : a.classification === 'Faux positif' ? 'other' : 'unknown',
      AssignedTo: a.owner === 'Non attribuée' ? '' : PW.people[a.owner],
      IncidentId: String(d.incident),
      Category: d.categories[0],
      MitreTechniques: [L.rules[a.rule].technique],
      ServiceSource: 'microsoftDefenderForEndpoint',
      DetectionSource: 'customDetection',
      DeviceDnsName: PW.fqdn(a.host),
    };
  };
  def(
    'Connect-MgGraph',
    { syn: 'Connect-MgGraph [-Scopes <String[]>] [-NoWelcome]', d: 'Se connecte à Microsoft Graph avec les étendues demandées (consentement délégué).' },
    (S, b) => {
      const L = S.L;
      const sc = [].concat(pget(b, 'Scopes', 'Scope') || []).flatMap((x) => String(x).split(',')).map((x) => x.trim()).filter(Boolean);
      L.graph = [...new Set([...(L.graph || []), ...sc])];
      if (pget(b, 'NoWelcome')) return [];
      return ['Welcome to Microsoft Graph!', '', 'Connected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e', 'Readme: https://aka.ms/graph/sdk/powershell', 'SDK Docs: https://aka.ms/graph/sdk/powershell/docs', 'API Docs: https://aka.ms/graph/docs', '', 'NOTE: You can use the -NoWelcome parameter to suppress this message.'];
    },
  );
  register(
    'Get-MgSecurityAlertV2 [-AlertId <String>] [-Filter <String>]',
    'Lit les alertes Microsoft Defender XDR (API alerts_v2).',
    'Get-MgSecurityAlertV2 -AlertId A17 | Format-List Title,Status,Classification,AssignedTo',
    (L, h, a) => {
      needGraph(L, null);
      if (!L.graph.some((x) => /^SecurityAlert\.(Read|ReadWrite)\.All$/i.test(x))) needGraph(L, 'SecurityAlert.Read.All');
      const id = a('AlertId', 0);
      const f = String(a('Filter', 1, '') || '');
      let list = Object.values(L.alerts);
      if (id) {
        list = list.filter((x) => x.id.toLowerCase() === String(id).toLowerCase());
        if (!list.length) throw new Error("Status: 404 (NotFound)\nErrorCode: NotFound\nAlert '" + id + "' was not found.");
      }
      const m = f.match(/^\s*(status|severity)\s+eq\s+'(\w+)'\s*$/i);
      if (f && !m) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nInvalid filter clause: " + f);
      return list.map((x) => alertObj(L, x)).filter((o) => !m || String(o[m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()]).toLowerCase() === m[2].toLowerCase());
    },
  );
  register(
    'Update-MgSecurityAlertV2 -AlertId <String> [-AssignedTo <String>] [-Status <String>] [-Classification <String>] [-Determination <String>]',
    'Met à jour une alerte : affectation, état (new, inProgress, resolved), classification et détermination.',
    'Update-MgSecurityAlertV2 -AlertId A17 -AssignedTo quentin@aurora-sport.fr -Status inProgress',
    (L, h, a) => {
      needGraph(L, 'SecurityAlert.ReadWrite.All');
      const id = String(a('AlertId', 0) || '').toUpperCase();
      const al = L.alerts[id];
      if (!al) throw new Error("Status: 404 (NotFound)\nErrorCode: NotFound\nAlert '" + id + "' was not found.");
      const to = a('AssignedTo', 1);
      const st = a('Status', 2);
      const cl = a('Classification', 3);
      const de = a('Determination', 4);
      if (st != null && !/^(new|inProgress|resolved)$/i.test(String(st))) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nInvalid value '" + st + "' for property 'status'.");
      const CL = { truepositive: 'Incident', informationalexpectedactivity: 'Activité autorisée', falsepositive: 'Faux positif', unknown: 'À vérifier' };
      if (cl != null && !CL[String(cl).toLowerCase()]) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nInvalid value '" + cl + "' for property 'classification'.");
      const DET = ['unknown', 'apt', 'malware', 'securityPersonnel', 'securityTesting', 'unwantedSoftware', 'other', 'multiStagedAttack', 'compromisedAccount', 'phishing', 'maliciousUserActivity', 'notMalicious', 'notEnoughDataToValidate', 'confirmedActivity', 'lineOfBusinessApplication'];
      if (de != null && !DET.some((x) => x.toLowerCase() === String(de).toLowerCase())) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nInvalid value '" + de + "' for property 'determination'.");
      if (to != null) {
        const who = PW.ownerFromUpn(to);
        if (!who) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nThe user '" + to + "' cannot be assigned: not an analyst of the Aurora SOC.");
        PW.assign(L, id, who);
      }
      if (cl != null) {
        const v = CL[String(cl).toLowerCase()];
        if (v === 'Incident' && de != null && /^(notMalicious|lineOfBusinessApplication|confirmedActivity)$/i.test(String(de))) throw new Error('Status: 400 (BadRequest)\nErrorCode: BadRequest\nDetermination ' + de + ' is not valid for classification truePositive.');
        PW.classify(L, id, v, L.rules[al.rule].technique);
      }
      if (st != null && /^resolved$/i.test(String(st))) PW.close(L, id);
      else if (st != null && /^inProgress$/i.test(String(st)) && al.status === 'Nouvelle') throw new Error('Status: 400 (BadRequest)\nErrorCode: BadRequest\nAssign the alert before setting its status to inProgress.');
      return alertObj(L, al);
    },
    true,
  );
  function postComment(L, id, text) {
    needGraph(L, 'SecurityAlert.ReadWrite.All');
    const al = L.alerts[String(id || '').toUpperCase()];
    if (!al) throw new Error("Status: 404 (NotFound)\nErrorCode: NotFound\nAlert '" + id + "' was not found.");
    PW.comment(L, al.id, String(text || ''));
    return al.notes.slice().reverse().map((n) => ({ '@odata.type': '#microsoft.graph.security.alertComment', comment: n.text, createdByDisplayName: PW.people[n.author] || n.author, createdDateTime: new Date(n.time) }));
  }
  const bodyOf = (v) => {
    if (v == null) return {};
    if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { throw new Error('Invalid JSON primitive in request body.'); } }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x]));
  };
  register(
    'Set-MgSecurityAlert -AlertId <String> -BodyParameter <Hashtable>',
    'Ajoute un commentaire à une alerte (corps de type microsoft.graph.security.alertComment).',
    "Set-MgSecurityAlert -AlertId A17 -BodyParameter @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = 'Pièce jointe malveillante confirmée.' }",
    (L, h, a) => {
      const body = bodyOf(a('BodyParameter', 1));
      if (!/alertComment$/i.test(String(body['@odata.type'] || ''))) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nThe body must be of type 'microsoft.graph.security.alertComment'.");
      return postComment(L, a('AlertId', 0), body.comment);
    },
    true,
  );
  register(
    'Invoke-MgGraphRequest -Method <String> -Uri <String> [-Body <Object>]',
    'Appelle directement l’API Microsoft Graph (ex. POST security/alerts_v2/{id}/comments).',
    "Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A17/comments' -Body @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = '...' }",
    (L, h, a) => {
      if (!L.graph) throw new Error('Authentication needed. Please call Connect-MgGraph.');
      const method = String(a('Method', 0) || 'GET').toUpperCase();
      const uri = String(a('Uri', 1) || '').replace(/^https:\/\/graph\.microsoft\.com\//i, '');
      const m = uri.match(/^(v1\.0|beta)\/security\/alerts_v2(?:\/([^/?]+))?(?:\/(comments))?$/i);
      if (!m) throw new Error('Status: 400 (BadRequest)\nErrorCode: BadRequest\nResource not found for the segment in this lab: ' + uri);
      if (method === 'GET') { needGraph(L, null); return m[2] ? alertObj(L, PW.inspect(L, m[2].toUpperCase())) : { value: Object.values(L.alerts).map((x) => alertObj(L, x)) }; }
      if (method === 'POST' && m[3]) { const body = bodyOf(a('Body', 2)); if (!/alertComment$/i.test(String(body['@odata.type'] || ''))) throw new Error("Status: 400 (BadRequest)\nErrorCode: BadRequest\nThe body must be of type 'microsoft.graph.security.alertComment'."); return postComment(L, m[2], body.comment); }
      throw new Error('Status: 405 (MethodNotAllowed)\nErrorCode: BadRequest\nUse Update-MgSecurityAlertV2 to update alert properties.');
    },
    true,
  );
  register(
    'Start-MgSecurityHuntingQuery -Query <String>',
    'Exécute une requête KQL de repérage avancé (tables Device*) et renvoie Schema et Results.',
    '(Start-MgSecurityHuntingQuery -Query "DeviceProcessEvents | where DeviceName =~ \'com-th01.aurora.local\' and ProcessId == 4312").Results',
    (L, h, a) => {
      needGraph(L, 'ThreatHunting.Read.All');
      let res;
      try { res = PW.hunt(L, a('Query', 0)); } catch (e) { throw new Error('Status: 400 (BadRequest)\nErrorCode: BadRequest\n' + e.message); }
      const rows = res.rows.map((r) => T('PSCustomObject', Object.fromEntries(res.cols.map((c) => [c, r[c]]))));
      const linked = PW.linkEvidence(L, res.hits);
      const out = [];
      if (linked.length) out.push('[Simulation] ' + linked.length + ' enregistrement(s) lié(s) aux preuves : ' + linked.map((x) => x.alert + ' ← ' + x.uid).join(', ') + ' (équivalent de « Lier à l’incident »).');
      out.push({ Schema: res.cols.map((c) => T('PSCustomObject', { Name: c, Type: /Id$|Port$|Count$/.test(c) ? 'Int64' : c === 'Timestamp' ? 'DateTime' : 'String' })), Results: rows });
      return out;
    },
  );

  // ===================================================================== Az.Accounts + API Microsoft Defender for Endpoint (Invoke-RestMethod)
  def(
    'Connect-AzAccount',
    { syn: 'Connect-AzAccount [-Tenant <String>] [-UseDeviceAuthentication]', d: 'Ouvre une session Azure (Az.Accounts) pour obtenir des jetons d’accès.' },
    (S, b) => {
      const L = S.L;
      const t = String(pget(b, 'Tenant', 'TenantId') || 'aurora-sport.fr');
      L.az = { tenant: t, account: PW.people.Quentin };
      return [T('PSCustomObject', { Account: PW.people.Quentin, SubscriptionName: 'Aurora-Production', TenantId: '6f1c2a3e-9b4d-4c8e-a1f7-2d5e8b3c9a10', Environment: 'AzureCloud' })];
    },
  );
  register(
    'Get-AzAccessToken -ResourceUrl <String> [-AsSecureString]',
    'Obtient un jeton d’accès pour une ressource (ex. https://api.securitycenter.microsoft.com).',
    '$tok = (Get-AzAccessToken -ResourceUrl https://api.securitycenter.microsoft.com -AsSecureString).Token',
    (L, h, a) => {
      if (!L.az) throw new Error('Run Connect-AzAccount to login.');
      const r = String(a('ResourceUrl', 0) || '');
      if (!/^https:\/\/api\.(securitycenter|security)\.microsoft\.com\/?$/i.test(r)) throw new Error('In this lab only the Microsoft Defender for Endpoint API resource is allowed (https://api.securitycenter.microsoft.com).');
      L.mdeToken = true;
      return { Token: T('SecureString', { __mde: true }), ExpiresOn: new Date(L.now + 3600000), Type: 'Bearer', TenantId: '6f1c2a3e-9b4d-4c8e-a1f7-2d5e8b3c9a10', UserId: PW.people.Quentin };
    },
  );
  const machineId = (n) => PW.util.hash(n + ':mde').toString(16).padStart(8, '0').repeat(5).slice(0, 40);
  const machineObj = (L, x) => ({ id: machineId(x.name), computerDnsName: PW.fqdn(x.name), osPlatform: 'Windows11', version: '24H2', healthStatus: PW.observed(L, x) ? 'Active' : 'ImpairedCommunication', riskScore: (Object.values(L.alerts).find((y) => y.host === x.name && y.status !== 'Clôturée') || {}).severity ? 'High' : 'None', exposureLevel: 'Medium', lastIpAddress: x.ip, rbacGroupName: x.ring, isolationState: x.isolated ? 'Isolated' : 'NotIsolated' });
  function machineAction(L, x, type, comment) {
    const id = PW.util.gid('ma' + (L.rev + 1));
    const act = { id, type, requestor: PW.people.Quentin, requestorComment: comment, status: 'Succeeded', machineId: machineId(x.name), computerDnsName: PW.fqdn(x.name), creationDateTimeUtc: new Date(L.now), lastUpdateDateTimeUtc: new Date(L.now + 2000) };
    L.machineActions = L.machineActions || [];
    L.machineActions.unshift(act);
    return act;
  }
  register(
    'Invoke-RestMethod -Uri <String> [-Method <String>] [-Headers <Hashtable>] [-Body <Object>] [-ContentType <String>] [-Authentication <String>] [-Token <SecureString>]',
    'Appelle une API REST ; ici l’API Microsoft Defender for Endpoint (machines, machineactions).',
    'Invoke-RestMethod -Method Post -Uri "$api/machines/$($m.id)/isolate" -Authentication Bearer -Token $tok -ContentType application/json -Body \'{"Comment":"INC-417 isolement","IsolationType":"Full"}\'',
    (L, h, a) => {
      const uri = String(a('Uri', 0) || '');
      const method = String(a('Method', 1, 'Get')).toUpperCase();
      const hd = a('Headers', 2);
      const tok = a('Token', 6);
      const bearer = (hd && Object.entries(hd).some(([k, v]) => /^authorization$/i.test(k) && /^Bearer\s+\S+/.test(String(v)))) || (tok && /^bearer$/i.test(String(a('Authentication', 5, ''))) && L.mdeToken);
      const m = uri.match(/^https:\/\/api\.(?:securitycenter|security)\.microsoft\.com\/api\/(machines|machineactions)(?:\/([^/?]+))?(?:\/([A-Za-z]+))?\/?$/i);
      if (!m) throw new Error('Response status code does not indicate success: 404 (Not Found). Unknown endpoint in this lab: ' + uri);
      if (!bearer) throw new Error('Response status code does not indicate success: 401 (Unauthorized).');
      if (m[1].toLowerCase() === 'machineactions') return { value: (L.machineActions || []).map((x) => T('PSCustomObject', { ...x })) };
      const list = PW.hosts.map((n) => L.hosts[n]);
      if (!m[2]) {
        if (method !== 'GET') throw new Error('Response status code does not indicate success: 405 (Method Not Allowed).');
        return { value: list.map((x) => T('PSCustomObject', machineObj(L, x))) };
      }
      const x = list.find((y) => machineId(y.name) === String(m[2]).toLowerCase());
      if (!x) throw new Error('Response status code does not indicate success: 404 (Not Found). {"error":{"code":"ResourceNotFound","message":"Machine ' + m[2] + ' was not found"}}');
      if (!m[3]) return machineObj(L, x);
      if (method !== 'POST') throw new Error('Response status code does not indicate success: 405 (Method Not Allowed).');
      const body = bodyOf(a('Body', 3));
      const comment = String(body.Comment || '');
      if (!comment) throw new Error('Response status code does not indicate success: 400 (Bad Request). {"error":{"code":"InvalidRequestBody","message":"Comment is required"}}');
      const ticket = ((comment.match(/\b(?:INC|CHG)-\d{3}\b/i) || [])[0] || comment).toUpperCase();
      const op = m[3].toLowerCase();
      const fail = (e) => { throw new Error('Response status code does not indicate success: 400 (Bad Request). {"error":{"code":"ActionNotAllowed","message":"' + String(e.message || e).replace(/"/g, "'") + '"}}'); };
      try {
        if (op === 'isolate') { if (body.IsolationType && !/^(Full|Selective)$/i.test(body.IsolationType)) throw new Error('IsolationType must be Full or Selective'); PW.respond(L, x, 'Isoler', ticket); return machineAction(L, x, 'Isolate', comment); }
        if (op === 'unisolate') { PW.respond(L, x, 'Reconnecter', ticket); return machineAction(L, x, 'Unisolate', comment); }
        if (op === 'collectinvestigationpackage') { PW.investigationPackage(L, x, ticket); return machineAction(L, x, 'CollectInvestigationPackage', comment); }
        if (op === 'runantivirusscan') { const type = /^full$/i.test(String(body.ScanType || 'Quick')) ? 'Complète' : 'Rapide'; PW.scan(L, x, type, type === 'Complète' ? ticket : ''); return machineAction(L, x, 'RunAntiVirusScan', comment); }
        if (op === 'restrictcodeexecution') { PW.restrictApps(L, x, true, comment); return machineAction(L, x, 'RestrictCodeExecution', comment); }
        if (op === 'unrestrictcodeexecution') { PW.restrictApps(L, x, false, comment); return machineAction(L, x, 'UnrestrictCodeExecution', comment); }
      } catch (e) { fail(e); }
      throw new Error('Response status code does not indicate success: 404 (Not Found). Unknown machine action: ' + m[3]);
    },
    true,
  );

  // ===================================================================== HardeningKitty (audit d'un poste contre une liste de contrôles)
  register(
    'Invoke-HardeningKitty [-Mode <String>] [-FileFindingList <String>] [-Report] [-ReportFile <String>] [-SkipMachineInformation]',
    'Audite le poste contre une liste de contrôles (finding list) dérivée des benchmarks CIS et fige une mesure datée.',
    'Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\\\Tools\\\\HardeningKitty\\\\lists\\\\finding_list_aurora_socle.csv -Report',
    (L, h, a) => {
      const mode = String(a('Mode', 0, 'Audit'));
      if (/^hailmary$/i.test(mode)) throw new Error('HailMary mode is disabled by the Aurora hardening role: changes go through the console or the approved cmdlets.');
      if (!/^(audit|config)$/i.test(mode)) throw new Error("Cannot validate argument on parameter 'Mode'. The argument \"" + mode + '" does not belong to the set "Audit,Config,HailMary".');
      const list = String(a('FileFindingList', 1, '') || '');
      const prof = /socle/i.test(list) ? 'Socle' : /renforce/i.test(list) ? 'Renforcé' : null;
      if (!prof) throw new Error("The finding list '" + list + "' was not found. Lists : C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv, finding_list_aurora_renforce.csv");
      const ts = PW.util.fmtFr(L.now).replace(' ', ' ') + ':' + String(new Date(L.now).getUTCSeconds()).padStart(2, '0');
      const FAM = ['Visibilité', 'Prévention', 'Applications', 'Identité', 'Données', 'Réseau', 'Maintenance'];
      const rows = PW.findings(L, h, prof).sort((x, y) => FAM.indexOf(x.family) - FAM.indexOf(y.family));
      const sev = (r) => (r.status === 'Conforme' ? 'Passed' : r.status === 'Inconnu' ? 'Low' : ['sensor', 'av', 'tamper', 'bitlocker', 'lsa', 'paths'].includes(r.id) ? 'High' : 'Medium');
      const out = ['', '         =^._.^=', '        _(      )/  HardeningKitty 0.9.3', '', `[*] ${ts} - Starting HardeningKitty`];
      if (!a('SkipMachineInformation', 4)) out.push(`[*] Hostname: ${h.name}`, '[*] Domain: AURORA', '[*] Windows edition: Windows 11 Enterprise 24H2', `[*] ${ts} - Mode: ${/^config$/i.test(mode) ? 'Config' : 'Audit'} · Finding list: ${list}`);
      if (/^config$/i.test(mode)) {
        out.push(`[*] ${ts} - Config mode exports the current values only.`);
        rows.forEach((r) => out.push(`[*] ID ${r.id}, ${r.name}, Value=${r.value}`));
        return out;
      }
      const rep = PW.audit(L, h, prof);
      let fam = '';
      rows.forEach((r) => {
        if (r.family !== fam) { fam = r.family; out.push(`[*] ${ts} - Starting Category ${fam}`); }
        const s = sev(r);
        out.push(`${s === 'Passed' ? '[*]' : '[!]'} ID ${r.id}, ${r.name}, Result=${r.value}${s === 'Passed' ? '' : ', Recommended=' + r.target}, Severity=${s}`);
      });
      const n = { Passed: 0, Low: 0, Medium: 0, High: 0 };
      rows.forEach((r) => n[sev(r)]++);
      const score = ((n.Passed * 4 + n.Low * 2 + n.Medium) / rows.length + 1).toFixed(2);
      out.push('', `[*] ${ts} - HardeningKitty is done`, `[*] ${ts} - Your HardeningKitty score is: ${score}. HardeningKitty Statistics: Total checks: ${rows.length} - Passed: ${n.Passed}, Low: ${n.Low}, Medium: ${n.Medium}, High: ${n.High}.`, `[*] Mesure ${rep.id} (${prof}) enregistrée : ${rep.pass}/${rep.total} conformes (${rep.rate} %).`);
      const rf = a('ReportFile', 3);
      if (a('Report', 2) || rf) {
        const file = rf ? String(rf) : `C:\\Scripts\\hardeningkitty_report_${h.name}_${prof === 'Socle' ? 'socle' : 'renforce'}.csv`;
        try { PW.fs.fsWrite(L, h.name, file, '"ID","Name","Result","Recommended","Severity"\n' + rows.map((r) => `"${r.id}","${r.name}","${r.value}","${r.target}","${sev(r)}"`).join('\n'), 'C:\\Scripts'); out.push(`[*] Report saved to ${file}`); } catch (e) { out.push('[!] Report not saved: ' + e.message); }
      }
      return out;
    },
    true,
  );
  def(
    'edrctl',
    {
      syn: 'edrctl <ring|rule|exception|repair|recovery> ...',
      d: 'Outil d’exploitation interne d’Aurora : déploiement d’une stratégie par groupe d’appareils, publication des règles personnalisées, ajustement des alertes, correction métier après recette et exercice de restauration. Pour le reste, utilise les vraies commandes (Graph, API Defender, Defender, BitLocker, HardeningKitty).',
    },
    (S, b) => {
      const h = hostOf(S),
        L = S.L;
      const area = String(b.pos[0] || '').toLowerCase();
      const sub = String(b.pos[1] || '').toLowerCase();
      const steps = (raw, fallback) => (raw ? (Array.isArray(raw) ? raw : String(raw).split(',')).map((x) => String(x).trim()).filter(Boolean) : [fallback]);
      if (area === 'alert' || area === 'response' || area === 'audit' || area === 'test')
        throw new PSError('edrctl ' + area + ' a été retiré : ' + ({ alert: 'utilise Update-MgSecurityAlertV2, Invoke-MgGraphRequest et Start-MgSecurityHuntingQuery (Microsoft Graph).', response: 'utilise l’API Defender for Endpoint (Invoke-RestMethod …/machines/{id}/isolate, collectInvestigationPackage, runAntiVirusScan, unisolate).', audit: 'utilise Invoke-HardeningKitty -Mode Audit -FileFindingList <liste>.', test: 'lis les événements d’audit avec Get-WinEvent (1122, 8003, 3076).' })[area], { cmd: 'edrctl', id: 'InvalidArgument' });
      if (area === 'exception') {
        if (sub !== 'add') throw new PSError('Usage: edrctl exception add <AlertId> -Reference <CHG-xxx> -Days <1-7>', { cmd: 'edrctl', id: 'InvalidArgument' });
        const id = String(b.pos[2] || pget(b, 'AlertId') || '').toUpperCase();
        const ref = String(pget(b, 'Reference', 'Ref') || b.pos[3] || '');
        const days = Number(pget(b, 'Days') ?? b.pos[4] ?? 7);
        PW.exception(L, id, days, ref);
        return [T('PSCustomObject', { AlertId: id, Reference: ref, ReviewInDays: days, Status: 'Active' })];
      }
      if (area === 'rule') {
        const id = String(b.pos[2] || pget(b, 'Id') || '').toUpperCase();
        const win = Number(pget(b, 'Window') ?? b.pos[3] ?? 60);
        if (sub === 'replay') return PW.replay(L, id, win).map((x) => T('PSCustomObject', { Device: x.host, ReportId: x.uid, Parent: x.parent, Process: x.image, NetworkDelay: x.elapsed == null ? '—' : x.elapsed + ' s', Decision: x.decision === 'Alerte' ? 'Alert' : 'Suppressed', Reference: x.ref }));
        if (sub === 'publish') {
          PW.publish(L, id, win);
          return [T('PSCustomObject', { RuleId: id, WindowSec: win, Published: true, Results: L.rules[id].result.length })];
        }
        throw new PSError('Usage: edrctl rule <replay|publish> <RuleId> -Window <1-300>', { cmd: 'edrctl', id: 'InvalidArgument' });
      }
      if (area === 'ring') {
        const ctrl = String(b.pos[1] || pget(b, 'Control') || '').toLowerCase();
        const ring = String(b.pos[2] || pget(b, 'Ring') || '');
        const actions = steps(pget(b, 'Steps'), String(b.pos[3] || pget(b, 'Action') || ''));
        for (const action of actions) PW.rollout(L, ctrl, ring, action);
        return [T('PSCustomObject', { Policy: ctrl, DeviceGroup: ring, Actions: actions.join(' -> '), Status: 'Done' })];
      }
      if (area === 'repair') {
        PW.repair(L, h, String(b.pos[1] || pget(b, 'Id') || ''));
        return [T('PSCustomObject', { Control: String(b.pos[1] || ''), Repair: 'Deployed', Next: 'Relance la recette (Get-WinEvent)' })];
      }
      if (area === 'recovery') {
        PW.set(L, h, 'recovery', 'Validé');
        return [T('PSCustomObject', { ComputerName: h.name, RecoveryDrill: 'Validé' })];
      }
      throw new PSError('Usage: edrctl <ring|rule|exception|repair|recovery> ...', { cmd: 'edrctl', id: 'InvalidArgument' });
    },
  );
  register(
    'Test-AuroraRecovery',
    'Exécute l’exercice de restauration et valide la procédure de reprise.',
    'Test-AuroraRecovery',
    (L, h) => {
      PW.set(L, h, 'recovery', 'Validé');
      return { ComputerName: h.name, RecoveryDrill: 'Validé' };
    },
    true,
  );
  register(
    'Set-AuroraAlert -Id <String> [-Owner <String>] [-Classification <String>] [-Mapping <String>] [-Note <String>] [-Close]',
    'Attribue, qualifie, documente ou clôture une alerte Vigie.',
    'Set-AuroraAlert -Id A17 -Owner Quentin -Classification Incident -Mapping T1059.001',
    (L, h, a) => {
      const id = String(a('Id', 0) || '').toUpperCase();
      if (!L.alerts[id]) throw new Error('Alert not found: ' + id);
      const owner = a('Owner', 1);
      if (owner) PW.assign(L, id, String(owner));
      const cls = a('Classification', 2);
      const map = a('Mapping', 3);
      if (cls) PW.classify(L, id, String(cls), String(map || L.alerts[id].mapping || 'T1059.001'));
      const note = a('Note', 4);
      if (note) PW.comment(L, id, String(note));
      if (a('Close', 5)) PW.close(L, id);
      const al = L.alerts[id];
      return { Id: al.id, Owner: al.owner, Classification: al.classification, Mapping: al.mapping, Status: al.status };
    },
    true,
  );
  register(
    'Add-AuroraEvidence -AlertId <String> -ProcessId <Int32> [-EventId <Int32>]',
    'Épingle un événement de processus ou réseau comme preuve sur une alerte.',
    'Add-AuroraEvidence -AlertId A17 -ProcessId 4312 -EventId 1',
    (L, h, a) => {
      const id = String(a('AlertId', 0) || '').toUpperCase();
      const pid = Number(a('ProcessId', 1));
      const code = Number(a('EventId', 2, 1));
      if (!L.alerts[id]) throw new Error('Alert not found: ' + id);
      const row = PW.trace(L, L.alerts[id]).find((r) => r.pid === pid && r.code === code);
      if (!row) throw new Error('No matching event found for PID ' + pid + ' and EventId ' + code);
      PW.pin(L, id, row.uid);
      return { AlertId: id, Record: row.uid, ProcessId: pid, EventId: code, Pinned: true };
    },
    true,
  );
  register(
    'Invoke-AuroraResponse -ComputerName <String> -Action <String> -Ticket <String>',
    'Exécute une étape de confinement ou de réponse en direct (Isoler, Ouvrir, Collecter, Fermer, Valider, Reconnecter).',
    'Invoke-AuroraResponse -ComputerName COM-TH01 -Action Isoler -Ticket INC-417',
    (L, h, a) => {
      const name = String(a('ComputerName', 0) || '');
      const action = String(a('Action', 1) || '');
      const ticket = String(a('Ticket', 2) || '');
      const target = PW.machine(L, name);
      if (!target) throw new Error('Host not found: ' + name);
      PW.respond(L, target, action, ticket);
      return { ComputerName: target.name, Action: action, Ticket: ticket, Isolated: !!target.isolated };
    },
    true,
  );
  register(
    'New-AuroraException -AlertId <String> -Reference <String> [-Days <Int32>]',
    'Crée une exception ciblée et bornée dans le temps (<= 7 jours) sur une alerte autorisée.',
    'New-AuroraException -AlertId A21 -Reference CHG-221 -Days 7',
    (L, h, a) => {
      const id = String(a('AlertId', 0) || '').toUpperCase();
      const ref = String(a('Reference', 1) || '');
      const days = Number(a('Days', 2, 7));
      PW.exception(L, id, days, ref);
      return { AlertId: id, Reference: ref, Days: days, Status: 'Active' };
    },
    true,
  );
  register(
    'Publish-AuroraRule -Id <String> [-Window <Int32>]',
    'Rejoue et publie une règle de détection Vigie avec la fenêtre de corrélation choisie.',
    'Publish-AuroraRule -Id R17 -Window 60',
    (L, h, a) => {
      const id = String(a('Id', 0) || '').toUpperCase();
      const win = Number(a('Window', 1, 60));
      PW.publish(L, id, win);
      return { RuleId: id, WindowSec: win, Published: true };
    },
    true,
  );
  register(
    'Invoke-AuroraRollout -Control <String> -Ring <String> -Action <String>',
    'Pilote le déploiement par anneaux (Tester, Corriger, Promouvoir) pour asr ou wdac.',
    'Invoke-AuroraRollout -Control asr -Ring Pilote -Action Tester',
    (L, h, a) => {
      const ctrl = String(a('Control', 0) || '').toLowerCase();
      const ring = String(a('Ring', 1) || '');
      const action = String(a('Action', 2) || '');
      PW.rollout(L, ctrl, ring, action);
      return { Control: ctrl, Ring: ring, Action: action, Status: 'Done' };
    },
    true,
  );
  for (const [k, v] of Object.entries(ALIASES)) if (!C[v]) delete ALIASES[k];
  for (const [k, c] of Object.entries(C)) {
    const mod = DOC_BY_NAME[k]?.mod || 'Microsoft.PowerShell.Core';
    (MODULES_CATALOG[mod] ||= []).push(c.name);
  }
  function execute(S, line) {
    try {
      if (S.confirmRestart) {
        S.confirmRestart = false;
        if (!/^(o|oui|y|yes)$/i.test(line.trim())) return { out: 'Opération annulée.' };
        return exec(S, 'Restart-Computer -Force');
      }
      if (/^\s*Restart-Computer\s*$/i.test(line)) {
        S.confirmRestart = true;
        return { ask: 'Confirmer le redémarrage simulé [O/N] ? ' };
      }
      return exec(S, line);
    } catch (e) {
      return { out: 'PowerShell: ' + e.message, err: true };
    }
  }
  G.ENGINE = {
    api: PW,
    createLab: PW.base,
    restore: PW.restore,
    snapshot: PW.snapshot,
    session,
    exec: execute,
    complete,
    help,
    prompt,
    classify,
    noHelpKey: true,
    tabInfo: (L) => ({
      ok: PW.observed(L, PW.machine(L)),
      label: 'PowerShell 7 · ADM-QL01',
    }),
    termBanner:
      'PowerShell 7 simulé sur ADM-QL01 (Defender, BitLocker, Microsoft.Graph.Security, Az.Accounts, HardeningKitty). Get-Help <commande> -Examples, Tab pour compléter.',
    consoles: (L) => [
      {
        id: 'edr',
        label: 'Microsoft Defender',
        icon: 'shield',
        url: 'security.microsoft.com/homepage',
        mount: (el, ctx) => PW.mount(el, { ...ctx, L }),
      },
    ],
  };
})(typeof window !== 'undefined' ? window : globalThis);
