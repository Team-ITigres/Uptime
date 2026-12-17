/* Uptime · PowerShell — moteur, partie 3/4 : cmdlets d'administration.
   Remoting WinRM & SSH, sécurité (ExecutionPolicy, Authenticode, SecretManagement, JEA),
   module ActiveDirectory, Microsoft Graph PowerShell SDK et tâches planifiées. */
(function (G) {
'use strict';
const PW = G.PW;
const { H, gid, sidOf, clone, pad } = PW.util;
const { normPath, baseName, fsWrite, fsRead, fsList } = PW.fs;
const Q = PW.q;
const K = PW.core;
const {
  PSError, graphErr, parseScript, parse, T, isObj, toDate, parseTimeSpanArg, truthy, toStr, getProp, Scope,
  hostOf, runStatements, flat1, pget, execScriptBody, fmtTable, fmtObj, mkCertObj, mkAdUserObj, mkAdGroupObj,
  mkAdComputerObj, mkMgUserObj, mkMgGroupObj, def, shouldRun, handleCmdError, propList, checkPolicyForFile
} = K;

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
})(typeof window !== 'undefined' ? window : globalThis);
