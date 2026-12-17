#!/usr/bin/env python3
"""Tests de l'API de comptes : python3 server/test_api.py (lance un serveur sur une base temporaire)."""
import http.client
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 18787


def call(method, path, body=None, cookie=None, headers=None, raw=None):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=30)
    h = {'X-Uptime': '1', 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.9'}
    if method == 'GET':
        h = {'X-Forwarded-For': '203.0.113.9'}
    if cookie:
        h['Cookie'] = cookie
    h.update(headers or {})
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    c.request(method, path, body=data, headers=h)
    r = c.getresponse()
    txt = r.read().decode()
    sc = r.getheader('Set-Cookie')
    c.close()
    return r.status, (json.loads(txt) if txt else None), (sc.split(';')[0] if sc else None), sc


class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        env = dict(os.environ, UPTIME_DB=os.path.join(cls.tmp, 't.db'), UPTIME_PORT=str(PORT), UPTIME_SECURE='1', UPTIME_PROXY_HOPS='1')
        cls.env = env
        cls.p = subprocess.Popen([sys.executable, os.path.join(HERE, 'uptime_api.py'), 'serve'], env=env, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                if call('GET', '/api/health')[0] == 200:
                    break
            except OSError:
                time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.p.terminate()
        cls.p.wait()

    def reg(self, pseudo, pw='a', ip=None):
        return call('POST', '/api/register', {'pseudo': pseudo, 'password': pw}, headers={'X-Forwarded-For': ip} if ip else None)

    def test_01_register_login_cycle(self):
        st, o, ck, full = self.reg('Alice', 'x', ip='198.51.100.1')
        self.assertEqual(st, 201); self.assertEqual(o, {'pseudo': 'Alice', 'admin': False})
        self.assertIn('HttpOnly', full); self.assertIn('Secure', full); self.assertIn('SameSite=Lax', full)
        self.assertEqual(call('GET', '/api/me', cookie=ck)[1], {'pseudo': 'Alice', 'admin': False})
        self.assertEqual(call('GET', '/api/me')[0], 401)
        self.assertEqual(call('GET', '/api/me', cookie='uptime_sid=faux')[0], 401)
        # mot de passe d'un seul caractère accepté (aucune règle de complexité), pseudo insensible à la casse
        st, o, ck2, _ = call('POST', '/api/login', {'pseudo': 'alice', 'password': 'x'})
        self.assertEqual(st, 200); self.assertNotEqual(ck, ck2)
        self.assertEqual(call('POST', '/api/login', {'pseudo': 'alice', 'password': 'y'})[0], 401)
        self.assertEqual(call('POST', '/api/login', {'pseudo': 'inconnu', 'password': 'x'})[1]['error'], 'bad_login')
        self.assertEqual(self.reg('ALICE', 'z', ip='198.51.100.2')[0], 409)
        st, _, gone, _ = call('POST', '/api/logout', {}, cookie=ck2)
        self.assertEqual(st, 200)
        self.assertEqual(call('GET', '/api/me', cookie=ck2)[0], 401)
        self.assertEqual(call('GET', '/api/me', cookie=ck)[0], 200)

    def test_02_validation(self):
        for bad in ['ab', 'x' * 25, 'a b c', '<script>', '', None, 12]:
            self.assertEqual(self.reg(bad, 'x', ip='198.51.100.3')[0], 400, bad)
        self.assertEqual(self.reg('Bob', '', ip='198.51.100.3')[0], 400)
        self.assertEqual(self.reg('Bob', 'x' * 257, ip='198.51.100.3')[0], 400)
        self.assertEqual(call('POST', '/api/register', raw=b'pas du json')[0], 400)
        self.assertEqual(call('POST', '/api/register', raw=b'[1]')[0], 400)
        self.assertEqual(call('GET', '/api/inconnu')[0], 404)
        self.assertEqual(call('GET', '/autre')[0], 404)

    def test_03_csrf(self):
        b = {'pseudo': 'Carl', 'password': 'x'}
        self.assertEqual(call('POST', '/api/register', b, headers={'X-Uptime': '0'})[0], 403)
        self.assertEqual(call('POST', '/api/register', b, headers={'Content-Type': 'text/plain'})[0], 415)
        self.assertEqual(call('POST', '/api/register', b, headers={'Origin': 'https://pirate.example'})[0], 403)
        self.assertEqual(call('POST', '/api/register', b, headers={'Origin': 'http://127.0.0.1:%d' % PORT, 'X-Forwarded-For': '198.51.100.4'})[0], 201)

    def test_04_progress(self):
        _, _, a, _ = self.reg('Dora', 'x', ip='198.51.100.5')
        _, _, b, _ = self.reg('Eve', 'x', ip='198.51.100.6')
        self.assertEqual(call('GET', '/api/progress')[0], 401)
        self.assertEqual(call('GET', '/api/progress', cookie=a)[1], {'rev': 0, 'data': None})
        self.assertEqual(call('PUT', '/api/progress', {'rev': 0, 'data': {'xp': 10, 'nom': 'é'}}, cookie=a)[1], {'rev': 1})
        self.assertEqual(call('GET', '/api/progress', cookie=a)[1], {'rev': 1, 'data': {'xp': 10, 'nom': 'é'}})
        # un compte ne voit jamais la progression d'un autre
        self.assertEqual(call('GET', '/api/progress', cookie=b)[1], {'rev': 0, 'data': None})
        # conflit : révision périmée refusée, la version du serveur est renvoyée
        st, o, _, _ = call('PUT', '/api/progress', {'rev': 0, 'data': {'xp': 99}}, cookie=a)
        self.assertEqual(st, 409); self.assertEqual(o['rev'], 1); self.assertEqual(o['data']['xp'], 10)
        self.assertEqual(call('PUT', '/api/progress', {'rev': 1, 'data': {'xp': 20}}, cookie=a)[1], {'rev': 2})
        for bad in [{'rev': 2, 'data': [1]}, {'rev': '2', 'data': {}}, {'data': {}}, {'rev': True, 'data': {}}]:
            self.assertEqual(call('PUT', '/api/progress', bad, cookie=a)[0], 400)
        big = {'rev': 2, 'data': {'x': 'a' * (1600 * 1024)}}
        self.assertEqual(call('PUT', '/api/progress', big, cookie=a)[0], 413)
        try:                                # corps au-delà de la limite : refusé sans être lu (413, ou connexion coupée)
            self.assertEqual(call('PUT', '/api/progress', raw=b'x' * (3 * 1024 * 1024), cookie=a)[0], 413)
        except (BrokenPipeError, ConnectionResetError):
            pass
        self.assertEqual(call('GET', '/api/progress', cookie=a)[1]['rev'], 2)

    def test_05_delete_account(self):
        _, _, ck, _ = self.reg('Fred', 'secret', ip='198.51.100.7')
        call('PUT', '/api/progress', {'rev': 0, 'data': {'xp': 1}}, cookie=ck)
        self.assertEqual(call('DELETE', '/api/account', {'password': 'faux'}, cookie=ck)[0], 401)
        self.assertEqual(call('DELETE', '/api/account', {'password': 'secret'}, cookie=ck)[0], 200)
        self.assertEqual(call('GET', '/api/me', cookie=ck)[0], 401)
        self.assertEqual(call('POST', '/api/login', {'pseudo': 'Fred', 'password': 'secret'})[0], 401)

    def test_06_storage(self):
        import sqlite3
        c = sqlite3.connect(self.env['UPTIME_DB'])
        rows = c.execute('SELECT pseudo, salt, hash FROM users').fetchall()
        self.assertTrue(rows)
        for r in rows:                      # jamais de mot de passe en clair, sel propre à chaque compte
            self.assertEqual(len(r[1]), 16); self.assertEqual(len(r[2]), 32)
        self.assertEqual(len({r[1] for r in rows}), len(rows))
        tok = c.execute('SELECT token_hash FROM sessions').fetchone()[0]
        self.assertEqual(len(tok), 32)      # seule l'empreinte du jeton de session est stockée
        self.assertEqual(oct(os.stat(self.env['UPTIME_DB']).st_mode & 0o777), '0o600')

    def test_07_rate_limits(self):
        ip = {'X-Forwarded-For': '192.0.2.77'}
        self.reg('Gina', 'bon', ip='192.0.2.70')
        codes = [call('POST', '/api/login', {'pseudo': 'Gina', 'password': 'faux'}, headers=ip)[0] for _ in range(12)]
        self.assertEqual(codes[:10], [401] * 10); self.assertEqual(codes[10:], [429] * 2)
        # le bon mot de passe est aussi refusé pendant le blocage du pseudo
        self.assertEqual(call('POST', '/api/login', {'pseudo': 'Gina', 'password': 'bon'}, headers={'X-Forwarded-For': '192.0.2.78'})[0], 429)
        codes = [self.reg('Spam%d' % i, 'x', ip='192.0.2.90')[0] for i in range(7)]
        self.assertEqual(codes, [201] * 5 + [429] * 2)
        # X-Forwarded-For forgé par le client : seul le dernier maillon (posé par nginx) compte
        self.assertEqual(self.reg('Spam9', 'x', ip='1.2.3.4, 192.0.2.90')[0], 429)

    def test_075_admin(self):
        # le pseudo « uptime » (liste UPTIME_ADMINS, insensible à la casse) est administrateur, les autres non
        st, o, ck, _ = self.reg('Uptime', 'x', ip='192.0.2.120')
        self.assertEqual((st, o), (201, {'pseudo': 'Uptime', 'admin': True}))
        self.assertEqual(call('GET', '/api/me', cookie=ck)[1], {'pseudo': 'Uptime', 'admin': True})
        self.assertTrue(call('POST', '/api/login', {'pseudo': 'uptime', 'password': 'x'}, headers={'X-Forwarded-For': '192.0.2.121'})[1]['admin'])
        _, _, other, _ = self.reg('uptime2', 'x', ip='192.0.2.122')
        self.assertFalse(call('GET', '/api/me', cookie=other)[1]['admin'])
        # l'administrateur n'a aucun accès aux données des autres comptes
        call('PUT', '/api/progress', {'rev': 0, 'data': {'xp': 7}}, cookie=other)
        self.assertEqual(call('GET', '/api/progress', cookie=ck)[1], {'rev': 0, 'data': None})

    def test_08_cli(self):
        run = lambda *a: subprocess.run([sys.executable, os.path.join(HERE, 'uptime_api.py'), *a], env=self.env, capture_output=True, text=True)
        self.assertIn('Alice', run('users').stdout)
        out = run('backup', os.path.join(self.tmp, 'bk')).stdout.strip()
        self.assertTrue(os.path.getsize(out) > 0)
        self.assertEqual(run('deluser', 'alice').stdout.strip(), 'supprimé')
        self.assertEqual(run('deluser', 'alice').returncode, 1)


if __name__ == '__main__':
    unittest.main(verbosity=1)
