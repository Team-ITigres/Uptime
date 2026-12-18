#!/usr/bin/env python3
"""Uptime — API de comptes et de progression.

Un seul fichier, bibliothèque standard de Python uniquement (aucune dépendance à installer ni à mettre à jour).
Stockage : un fichier SQLite. À placer derrière nginx, qui lui transmet /api/ (voir server/install.sh).

  python3 uptime_api.py serve              lance le serveur (défaut)
  python3 uptime_api.py backup <dossier>   copie cohérente de la base, garde les 14 dernières
  python3 uptime_api.py users              liste les comptes
  python3 uptime_api.py deluser <pseudo>   supprime un compte et sa progression

Réglages par variables d'environnement (voir /etc/uptime-api.env) :
  UPTIME_DB           chemin de la base            (défaut ./uptime.db)
  UPTIME_BIND         adresse d'écoute             (défaut 127.0.0.1)
  UPTIME_PORT         port                         (défaut 8787)
  UPTIME_PROXY_HOPS   nombre de proxys devant      (défaut 1 : nginx seul ; 2 : Nginx Proxy Manager puis nginx)
  UPTIME_SECURE       1 = cookie réservé à HTTPS   (défaut 1)
  UPTIME_ORIGIN       origine exacte acceptée, ex. https://uptime.exemple.fr (défaut : même hôte que la requête)
  UPTIME_ADMINS       pseudos administrateurs, séparés par des virgules (défaut : uptime)
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DB = os.environ.get('UPTIME_DB', 'uptime.db')
BIND = os.environ.get('UPTIME_BIND', '127.0.0.1')
PORT = int(os.environ.get('UPTIME_PORT', '8787'))
HOPS = int(os.environ.get('UPTIME_PROXY_HOPS', '1'))
SECURE = os.environ.get('UPTIME_SECURE', '1') != '0'
ORIGIN = os.environ.get('UPTIME_ORIGIN', '').rstrip('/')
# Comptes administrateurs (pseudos séparés par des virgules). Seul effet : le site leur ouvre tous les chapitres et
# toutes les missions sans prérequis. Aucun accès aux autres comptes.
ADMINS = {x.strip().casefold() for x in os.environ.get('UPTIME_ADMINS', 'uptime').split(',') if x.strip()}


def is_admin(pseudo):
    return unicodedata.normalize('NFKC', pseudo).casefold() in ADMINS

COOKIE = 'uptime_sid'
SESSION_TTL = 30 * 86400          # une session dure 30 jours, prolongée à l'usage
MAX_BODY = 2 * 1024 * 1024        # taille maximale d'une requête
MAX_DATA = 1536 * 1024            # taille maximale de la progression d'un compte
PSEUDO_RE = re.compile(r'^[A-Za-z0-9À-ÖØ-öø-ÿ_.-]{3,24}$')
PW_MAX = 256
SCRYPT = dict(n=2 ** 15, r=8, p=1, dklen=32, maxmem=128 * 1024 * 1024)
ALGO = 'scrypt$15$8$1'
HASH_SLOTS = threading.BoundedSemaphore(4)   # un hachage coûte ~32 Mo de mémoire : pas plus de 4 à la fois

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, pseudo TEXT NOT NULL, pseudo_key TEXT NOT NULL UNIQUE,
  algo TEXT NOT NULL, salt BLOB NOT NULL, hash BLOB NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash BLOB PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev INTEGER NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL);
"""


def db():
    c = sqlite3.connect(DB, timeout=10, isolation_level=None)
    c.execute('PRAGMA foreign_keys=ON')
    c.execute('PRAGMA busy_timeout=10000')
    return c


def init_db():
    d = os.path.dirname(os.path.abspath(DB))
    os.makedirs(d, exist_ok=True)
    c = db()
    c.execute('PRAGMA journal_mode=WAL')
    c.executescript(SCHEMA)
    c.close()
    try:
        os.chmod(DB, 0o600)
    except OSError:
        pass


def now():
    return int(time.time())


# ---------------------------------------------------------------- mots de passe et sessions
def hash_pw(password, salt):
    with HASH_SLOTS:
        return hashlib.scrypt(password.encode('utf-8'), salt=salt, **SCRYPT)


DUMMY_SALT = secrets.token_bytes(16)


def norm_pseudo(p):
    """Renvoie (pseudo affiché, clé d'unicité) ou None si le pseudo est refusé."""
    if not isinstance(p, str):
        return None
    p = unicodedata.normalize('NFKC', p).strip()
    if not PSEUDO_RE.match(p):
        return None
    return p, p.casefold()


def valid_pw(pw):
    return isinstance(pw, str) and 1 <= len(pw) <= PW_MAX


def token_hash(tok):
    return hashlib.sha256(tok.encode('ascii', 'ignore')).digest()


def new_session(c, uid):
    tok = secrets.token_urlsafe(32)
    t = now()
    c.execute('DELETE FROM sessions WHERE expires < ?', (t,))
    c.execute('INSERT INTO sessions(token_hash, user_id, created, expires) VALUES (?,?,?,?)',
              (token_hash(tok), uid, t, t + SESSION_TTL))
    return tok


# ---------------------------------------------------------------- limites d'essais (en mémoire)
class Limiter:
    def __init__(self):
        self.lock = threading.Lock()
        self.hits = {}

    def count(self, key, window):
        t = time.time()
        with self.lock:
            q = [x for x in self.hits.get(key, ()) if x > t - window]
            self.hits[key] = q
            return len(q)

    def add(self, key):
        t = time.time()
        with self.lock:
            self.hits.setdefault(key, []).append(t)
            if len(self.hits) > 50000:                       # garde-fou mémoire
                old = t - 86400
                for k in [k for k, v in self.hits.items() if not v or v[-1] < old]:
                    del self.hits[k]

    def allow(self, key, limit, window):
        """Vrai si l'action reste sous la limite ; la compte dans tous les cas."""
        n = self.count(key, window)
        self.add(key)
        return n < limit


LIMIT = Limiter()


# ---------------------------------------------------------------- serveur HTTP
class Refuse(Exception):
    def __init__(self, status, code, msg):
        self.status, self.code, self.msg = status, code, msg


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'uptime-api'
    sys_version = ''
    timeout = 20

    def log_message(self, fmt, *args):        # pas de journal par requête (jamais de mot de passe dans les journaux)
        pass

    # --- utilitaires
    def client_ip(self):
        ip = self.client_address[0]
        if HOPS > 0 and ip in ('127.0.0.1', '::1'):
            parts = [x.strip() for x in self.headers.get('X-Forwarded-For', '').split(',') if x.strip()]
            if parts:
                ip = parts[-HOPS] if len(parts) >= HOPS else parts[0]
        return ip[:64]

    def send_json(self, status, obj, cookie=None):
        body = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if cookie is not None:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(body)

    def cookie_for(self, tok, age=SESSION_TTL):
        return '%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax%s' % (COOKIE, tok, age, '; Secure' if SECURE else '')

    def read_json(self):
        try:
            n = int(self.headers.get('Content-Length', ''))
        except ValueError:
            raise Refuse(411, 'length', 'Longueur de requête absente.')
        if n < 0 or n > MAX_BODY:
            self.close_connection = True
            raise Refuse(413, 'too_big', 'Requête trop volumineuse.')
        raw = self.rfile.read(n)
        self._read = True
        try:
            o = json.loads(raw.decode('utf-8'))
        except (ValueError, UnicodeDecodeError):
            raise Refuse(400, 'json', 'JSON invalide.')
        if not isinstance(o, dict):
            raise Refuse(400, 'json', 'Objet JSON attendu.')
        return o

    def check_write(self):
        """Protection contre les requêtes forgées depuis un autre site (CSRF)."""
        if self.headers.get('X-Uptime') != '1':
            raise Refuse(403, 'csrf', 'En-tête X-Uptime manquant.')
        if 'application/json' not in self.headers.get('Content-Type', ''):
            raise Refuse(415, 'type', 'Content-Type application/json attendu.')
        origin = self.headers.get('Origin')
        if origin and origin != 'null':
            host = self.headers.get('Host', '')
            ok = (origin.rstrip('/') == ORIGIN) if ORIGIN else (origin.split('://', 1)[-1] == host)
            if not ok:
                raise Refuse(403, 'origin', 'Origine refusée.')

    def session(self, c):
        """Renvoie (id, pseudo, jeton) du compte connecté, ou None."""
        tok = None
        for part in self.headers.get('Cookie', '').split(';'):
            k, _, v = part.strip().partition('=')
            if k == COOKIE:
                tok = v
        if not tok or len(tok) > 128:
            return None
        t = now()
        row = c.execute('SELECT u.id, u.pseudo, s.expires FROM sessions s JOIN users u ON u.id = s.user_id '
                        'WHERE s.token_hash = ? AND s.expires > ?', (token_hash(tok), t)).fetchone()
        if not row:
            return None
        if row[2] - t < SESSION_TTL // 2:                     # session glissante
            c.execute('UPDATE sessions SET expires = ? WHERE token_hash = ?', (t + SESSION_TTL, token_hash(tok)))
            c.execute('UPDATE users SET last_seen = ? WHERE id = ?', (t, row[0]))
        return row[0], row[1], tok

    def need_session(self, c):
        s = self.session(c)
        if not s:
            raise Refuse(401, 'auth', 'Connexion requise.')
        return s

    # --- aiguillage
    def route(self, method):
        path = self.path.split('?', 1)[0].rstrip('/')
        ip = self.client_ip()
        if not LIMIT.allow(('req', ip), 240, 60):
            raise Refuse(429, 'rate', 'Trop de requêtes, réessaie dans une minute.')
        if method == 'GET' and path == '/api/health':
            return self.send_json(200, {'ok': True})
        if method != 'GET':
            self.check_write()
        fn = getattr(self, 'r_%s_%s' % (method.lower(), path[5:].replace('/', '_')), None) if path.startswith('/api/') else None
        if not fn:
            raise Refuse(404, 'not_found', 'Route inconnue.')
        c = db()
        try:
            fn(c, ip)
        finally:
            c.close()

    def handle_method(self, method):
        self._read = False
        try:
            self.route(method)
        except Refuse as e:
            if method != 'GET' and not getattr(self, '_read', False):
                self.close_connection = True                   # corps non lu : on ne réutilise pas la connexion
            self.send_json(e.status, {'error': e.code, 'message': e.msg})
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True
        except Exception as e:                                 # jamais de détail interne vers le client
            sys.stderr.write('erreur interne : %r\n' % (e,))
            try:
                self.send_json(500, {'error': 'server', 'message': 'Erreur du serveur.'})
            except Exception:
                self.close_connection = True

    def do_GET(self):
        self.handle_method('GET')

    def do_POST(self):
        self.handle_method('POST')

    def do_PUT(self):
        self.handle_method('PUT')

    def do_DELETE(self):
        self.handle_method('DELETE')

    # --- routes
    def r_post_register(self, c, ip):
        o = self.read_json()
        p = norm_pseudo(o.get('pseudo'))
        if not p:
            raise Refuse(400, 'pseudo', 'Pseudo : 3 à 24 caractères (lettres, chiffres, point, tiret, tiret bas).')
        if not valid_pw(o.get('password')):
            raise Refuse(400, 'password', 'Mot de passe : 1 à %d caractères.' % PW_MAX)
        if not LIMIT.allow(('reg', ip), 5, 3600) or not LIMIT.allow(('reg-all',), 500, 86400):
            raise Refuse(429, 'rate', 'Trop de créations de compte, réessaie plus tard.')
        salt = secrets.token_bytes(16)
        h = hash_pw(o['password'], salt)
        t = now()
        try:
            cur = c.execute('INSERT INTO users(pseudo, pseudo_key, algo, salt, hash, created, last_seen) VALUES (?,?,?,?,?,?,?)',
                            (p[0], p[1], ALGO, salt, h, t, t))
        except sqlite3.IntegrityError:
            raise Refuse(409, 'taken', 'Ce pseudo est déjà pris.')
        tok = new_session(c, cur.lastrowid)
        self.send_json(201, {'pseudo': p[0], 'admin': is_admin(p[0])}, self.cookie_for(tok))

    def r_post_login(self, c, ip):
        o = self.read_json()
        p = norm_pseudo(o.get('pseudo'))
        pw = o.get('password')
        key = p[1] if p else ''
        if LIMIT.count(('login-ip', ip), 600) >= 20 or LIMIT.count(('login-user', key), 600) >= 10:
            raise Refuse(429, 'rate', 'Trop d\'essais, réessaie dans quelques minutes.')
        row = c.execute('SELECT id, pseudo, salt, hash FROM users WHERE pseudo_key = ?', (key,)).fetchone() if p else None
        ok = False
        if isinstance(pw, str) and len(pw) <= PW_MAX:
            h = hash_pw(pw, row[2] if row else DUMMY_SALT)     # même coût que le compte existe ou non
            ok = bool(row) and hmac.compare_digest(h, row[3])
        if not ok:
            LIMIT.add(('login-ip', ip))
            LIMIT.add(('login-user', key))
            raise Refuse(401, 'bad_login', 'Pseudo ou mot de passe incorrect.')
        c.execute('UPDATE users SET last_seen = ? WHERE id = ?', (now(), row[0]))
        tok = new_session(c, row[0])
        self.send_json(200, {'pseudo': row[1], 'admin': is_admin(row[1])}, self.cookie_for(tok))

    def r_post_logout(self, c, ip):
        s = self.session(c)
        if s:
            c.execute('DELETE FROM sessions WHERE token_hash = ?', (token_hash(s[2]),))
        self.send_json(200, {'ok': True}, self.cookie_for('', 0))

    def r_get_me(self, c, ip):
        s = self.need_session(c)
        self.send_json(200, {'pseudo': s[1], 'admin': is_admin(s[1])})

    def r_get_progress(self, c, ip):
        s = self.need_session(c)
        row = c.execute('SELECT rev, data FROM progress WHERE user_id = ?', (s[0],)).fetchone()
        self.send_json(200, {'rev': row[0], 'data': json.loads(row[1])} if row else {'rev': 0, 'data': None})

    def r_put_progress(self, c, ip):
        s = self.need_session(c)
        o = self.read_json()
        data, rev = o.get('data'), o.get('rev')
        if not isinstance(data, dict) or not isinstance(rev, int) or isinstance(rev, bool):
            raise Refuse(400, 'body', 'Champs rev (entier) et data (objet) attendus.')
        txt = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
        if len(txt.encode('utf-8')) > MAX_DATA:
            raise Refuse(413, 'too_big', 'Progression trop volumineuse.')
        c.execute('BEGIN IMMEDIATE')
        try:
            row = c.execute('SELECT rev, data FROM progress WHERE user_id = ?', (s[0],)).fetchone()
            cur = row[0] if row else 0
            if rev != cur:                                     # un autre appareil a enregistré entre-temps
                c.execute('ROLLBACK')
                return self.send_json(409, {'error': 'conflict', 'message': 'Progression modifiée ailleurs.',
                                            'rev': cur, 'data': json.loads(row[1]) if row else None})
            c.execute('INSERT INTO progress(user_id, rev, data, updated) VALUES (?,?,?,?) '
                      'ON CONFLICT(user_id) DO UPDATE SET rev = excluded.rev, data = excluded.data, updated = excluded.updated',
                      (s[0], cur + 1, txt, now()))
            c.execute('COMMIT')
        except Exception:
            if c.in_transaction:
                c.execute('ROLLBACK')
            raise
        self.send_json(200, {'rev': cur + 1})

    def r_delete_account(self, c, ip):
        s = self.need_session(c)
        o = self.read_json()
        row = c.execute('SELECT salt, hash FROM users WHERE id = ?', (s[0],)).fetchone()
        pw = o.get('password')
        if not (row and isinstance(pw, str) and len(pw) <= PW_MAX and hmac.compare_digest(hash_pw(pw, row[0]), row[1])):
            LIMIT.add(('login-ip', ip))
            raise Refuse(401, 'bad_login', 'Mot de passe incorrect.')
        c.execute('DELETE FROM users WHERE id = ?', (s[0],))   # sessions et progression supprimées en cascade
        self.send_json(200, {'ok': True}, self.cookie_for('', 0))


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128


# ---------------------------------------------------------------- commandes
def cmd_serve():
    init_db()
    srv = Server((BIND, PORT), Handler)
    sys.stderr.write('uptime-api : écoute sur %s:%d, base %s\n' % (BIND, PORT, DB))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


def cmd_backup(folder):
    os.makedirs(folder, exist_ok=True)
    dst = os.path.join(folder, 'uptime-%s.db' % time.strftime('%Y%m%d-%H%M%S'))
    src = db()
    out = sqlite3.connect(dst)
    with out:
        src.backup(out)
    out.close()
    src.close()
    os.chmod(dst, 0o600)
    olds = sorted(f for f in os.listdir(folder) if f.startswith('uptime-') and f.endswith('.db'))
    for f in olds[:-14]:
        os.remove(os.path.join(folder, f))
    print(dst)


def cmd_users():
    c = db()
    rows = c.execute('SELECT u.pseudo, u.created, u.last_seen, COALESCE(length(p.data), 0) FROM users u '
                     'LEFT JOIN progress p ON p.user_id = u.id ORDER BY u.created').fetchall()
    fmt = lambda t: time.strftime('%Y-%m-%d %H:%M', time.localtime(t))
    print('%-26s %-17s %-17s %s' % ('PSEUDO', 'CRÉÉ', 'VU', 'PROGRESSION (octets)'))
    for r in rows:
        print('%-26s %-17s %-17s %d' % (r[0], fmt(r[1]), fmt(r[2]), r[3]))
    print('%d compte(s)' % len(rows))


def cmd_deluser(pseudo):
    p = norm_pseudo(pseudo)
    c = db()
    n = c.execute('DELETE FROM users WHERE pseudo_key = ?', (p[1] if p else '',)).rowcount
    print('supprimé' if n else 'compte introuvable')
    return 0 if n else 1


def main(argv):
    cmd = argv[1] if len(argv) > 1 else 'serve'
    if cmd == 'serve':
        return cmd_serve()
    if cmd == 'backup' and len(argv) == 3:
        return cmd_backup(argv[2])
    if cmd == 'users':
        return cmd_users()
    if cmd == 'deluser' and len(argv) == 3:
        return cmd_deluser(argv[2])
    sys.stderr.write(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv) or 0)
