# API de comptes d'Uptime

Le site reste statique. Ce dossier ajoute un petit serveur qui garde les comptes (pseudo et mot de passe) et la
progression de chaque compte dans une base SQLite. Un seul fichier Python, sans aucune dépendance.

## Installer sur le serveur web (une fois, en root)

```sh
sudo bash /var/www/html/Uptime/server/install.sh --nginx
```

Le script crée un utilisateur système `uptime`, installe le service `uptime-api` (écoute sur `127.0.0.1:8787`
seulement), range la base dans `/var/lib/uptime/uptime.db`, programme une sauvegarde quotidienne dans
`/var/backups/uptime` (14 jours) et branche la route `/api/` dans nginx. Sans `--nginx`, il affiche la ligne à ajouter
à la main. Il est relançable sans risque. Vérification : `curl -s https://<domaine>/api/health` répond `{"ok":true}`.

Ensuite, plus rien à faire : chaque déploiement du site met l'API à jour si son code a changé.

## Au quotidien

| Besoin | Commande |
|---|---|
| État du service, comptes, sauvegardes | `sudo bash /var/www/html/Uptime/server/install.sh --status` |
| Journaux | `journalctl -u uptime-api -e` |
| Supprimer un compte | `sudo -u uptime env UPTIME_DB=/var/lib/uptime/uptime.db python3 /opt/uptime-api/uptime_api.py deluser <pseudo>` |
| Restaurer une sauvegarde | arrêter le service, copier un fichier de `/var/backups/uptime` sur `/var/lib/uptime/uptime.db`, relancer |
| Retirer le service | `sudo bash /var/www/html/Uptime/server/install.sh --remove` (la base est gardée) |

## Sécurité

- Mots de passe jamais stockés en clair : empreinte scrypt avec un sel par compte. Aucune règle de complexité (choix de l'équipe).
- Session par cookie `HttpOnly`, `Secure`, `SameSite=Lax` ; seule l'empreinte du jeton est en base ; 30 jours.
- Requêtes d'écriture refusées si elles viennent d'un autre site (en-tête `X-Uptime`, contrôle de l'origine).
- Essais limités : 10 échecs par pseudo et 20 par adresse sur 10 minutes ; 5 créations de compte par adresse et par heure.
- Pas de récupération de mot de passe (choix de l'équipe) : un compte dont le mot de passe est perdu est perdu.
- Le service tourne sans privilège, ne peut écrire que dans `/var/lib/uptime` et n'est pas joignable hors de la machine.

## Routes

`POST /api/register`, `POST /api/login` (`{pseudo, password}`), `POST /api/logout`, `GET /api/me`,
`GET /api/progress` → `{rev, data}`, `PUT /api/progress` (`{rev, data}` ; `409` avec la version du serveur si `rev` est
périmé), `DELETE /api/account` (`{password}`), `GET /api/health`. Les écritures exigent `X-Uptime: 1` et
`Content-Type: application/json`.

Tests : `python3 server/test_api.py`.
