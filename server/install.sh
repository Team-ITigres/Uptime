#!/bin/bash
# Uptime — installation de l'API de comptes sur le serveur web (à lancer en root, relançable sans risque).
#
#   sudo bash /var/www/html/Uptime/server/install.sh            installe ou met à jour le service
#   sudo bash /var/www/html/Uptime/server/install.sh --nginx    idem, et branche /api/ dans nginx tout seul si c'est sans ambiguïté
#   sudo bash /var/www/html/Uptime/server/install.sh --status   état du service, des comptes et des sauvegardes
#   sudo bash /var/www/html/Uptime/server/install.sh --remove   retire le service (la base et les sauvegardes sont gardées)
#
# Options : --hops N   nombre de proxys devant l'API (défaut 2 : Nginx Proxy Manager puis nginx ; 1 si nginx est seul)
#           --port N   port local de l'API (défaut 8787)
#
# Ce que fait le script : utilisateur système « uptime » sans shell, code dans /opt/uptime-api, base dans /var/lib/uptime
# (hors du dossier servi par nginx), service systemd durci qui n'écoute que sur 127.0.0.1, sauvegarde quotidienne dans
# /var/backups/uptime (14 jours), et un extrait de configuration nginx pour la route /api/.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP=/opt/uptime-api
DATA=/var/lib/uptime
BACKUPS=/var/backups/uptime
ENVF=/etc/uptime-api.env
SNIP=/etc/nginx/snippets/uptime-api.conf
HOPS=2; PORT=8787; ACTION=install; NGINX_AUTO=0

while [ $# -gt 0 ]; do
  case "$1" in
    --nginx) NGINX_AUTO=1 ;;
    --status) ACTION=status ;;
    --remove) ACTION=remove ;;
    --hops) HOPS="$2"; shift ;;
    --port) PORT="$2"; shift ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $1" >&2; exit 2 ;;
  esac
  shift
done

say() { printf '\033[1m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[33mATTENTION :\033[0m %s\n' "$*" >&2; }
die() { printf '\033[31mERREUR :\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "lance ce script en root (sudo)."
command -v systemctl >/dev/null || die "systemd est requis."

if [ "$ACTION" = status ]; then
  systemctl --no-pager --lines=5 status uptime-api || true
  echo; systemctl --no-pager list-timers uptime-api-backup.timer || true
  echo; [ -f "$ENVF" ] && (set -a; . "$ENVF"; set +a; runuser -u uptime -- python3 "$APP/uptime_api.py" users) || true
  echo; ls -lh "$BACKUPS" 2>/dev/null | tail -5 || true
  exit 0
fi

if [ "$ACTION" = remove ]; then
  systemctl disable --now uptime-api.service uptime-api-backup.timer 2>/dev/null || true
  rm -f /etc/systemd/system/uptime-api.service /etc/systemd/system/uptime-api-backup.service /etc/systemd/system/uptime-api-backup.timer
  systemctl daemon-reload
  say "Service retiré. Gardés : $DATA (base), $BACKUPS (sauvegardes), $ENVF, $SNIP."
  say "Pense à retirer la ligne « include snippets/uptime-api.conf; » de nginx, puis : nginx -t && systemctl reload nginx"
  exit 0
fi

# ------------------------------------------------------------------ vérifications
command -v python3 >/dev/null || die "python3 est requis (apt install python3)."
python3 - <<'PY' || die "Python 3.8 ou plus récent, avec hashlib.scrypt et sqlite3, est requis."
import sys, hashlib, sqlite3
assert sys.version_info >= (3, 8) and hasattr(hashlib, 'scrypt')
assert sqlite3.sqlite_version_info >= (3, 24)   # ON CONFLICT ... DO UPDATE
hashlib.scrypt(b'x', salt=b'12345678', n=2**15, r=8, p=1, dklen=32, maxmem=128 * 1024 * 1024)
PY
[ -f "$SRC/uptime_api.py" ] || die "uptime_api.py introuvable à côté de ce script ($SRC)."
python3 -m py_compile "$SRC/uptime_api.py" || die "uptime_api.py ne compile pas."

# ------------------------------------------------------------------ utilisateur, dossiers, code
say "Utilisateur système et dossiers"
id uptime >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin uptime
install -d -o root -g root -m 755 "$APP"
install -d -o uptime -g uptime -m 700 "$DATA" "$BACKUPS"
install -o root -g root -m 644 "$SRC/uptime_api.py" "$APP/uptime_api.py"

# Mise à jour automatique : le déploiement du site appelle ce script quand le code de l'API a changé.
cat > "$APP/update.sh" <<EOF
#!/bin/bash
# Recopie l'API déployée avec le site si elle a changé, puis redémarre le service. Sans effet sinon.
set -euo pipefail
NEW="$SRC/uptime_api.py"
[ -f "\$NEW" ] || exit 0
cmp -s "\$NEW" "$APP/uptime_api.py" && exit 0
python3 -m py_compile "\$NEW"
install -o root -g root -m 644 "\$NEW" "$APP/uptime_api.py"
systemctl restart uptime-api.service
echo "uptime-api mis à jour"
EOF
chmod 755 "$APP/update.sh"

if [ ! -f "$ENVF" ]; then
  say "Réglages dans $ENVF"
  cat > "$ENVF" <<EOF
# Réglages de l'API de comptes d'Uptime (relire server/uptime_api.py pour le détail). Redémarrer après modification :
#   systemctl restart uptime-api
UPTIME_DB=$DATA/uptime.db
UPTIME_BIND=127.0.0.1
UPTIME_PORT=$PORT
# Nombre de proxys devant l'API : 2 = Nginx Proxy Manager puis nginx, 1 = nginx seul. Sert à lire la vraie adresse
# du visiteur pour limiter les essais de connexion ; une valeur fausse fausse cette limite.
UPTIME_PROXY_HOPS=$HOPS
# 1 = le cookie de session ne circule qu'en HTTPS (laisser à 1 en production).
UPTIME_SECURE=1
# Origine exacte du site, ex. https://uptime.exemple.fr (vide = même hôte que la requête).
UPTIME_ORIGIN=
EOF
  chmod 640 "$ENVF"; chown root:uptime "$ENVF"
else
  say "Réglages existants gardés : $ENVF"
  PORT="$(sed -n 's/^UPTIME_PORT=//p' "$ENVF" | tail -1)"; PORT="${PORT:-8787}"
fi

# ------------------------------------------------------------------ systemd
say "Service systemd"
cat > /etc/systemd/system/uptime-api.service <<EOF
[Unit]
Description=Uptime : API de comptes et de progression
After=network.target

[Service]
User=uptime
Group=uptime
EnvironmentFile=$ENVF
ExecStart=/usr/bin/env python3 $APP/uptime_api.py serve
Restart=on-failure
RestartSec=3
# Durcissement : le service ne peut écrire que dans sa base, sans privilège ni accès au reste du système.
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DATA
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
RestrictRealtime=yes
LockPersonality=yes
MemoryDenyWriteExecute=yes
CapabilityBoundingSet=
SystemCallArchitectures=native
MemoryMax=512M
TasksMax=256

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/uptime-api-backup.service <<EOF
[Unit]
Description=Uptime : sauvegarde de la base des comptes

[Service]
Type=oneshot
User=uptime
Group=uptime
EnvironmentFile=$ENVF
ExecStart=/usr/bin/env python3 $APP/uptime_api.py backup $BACKUPS
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$DATA $BACKUPS
PrivateTmp=yes
EOF
cat > /etc/systemd/system/uptime-api-backup.timer <<EOF
[Unit]
Description=Uptime : sauvegarde quotidienne de la base des comptes

[Timer]
OnCalendar=*-*-* 03:40:00
RandomizedDelaySec=600
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now uptime-api-backup.timer >/dev/null
systemctl enable uptime-api.service >/dev/null
systemctl restart uptime-api.service

ok=0
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if python3 -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:$PORT/api/health', timeout=2).status == 200 else 1)" 2>/dev/null; then ok=1; break; fi
  sleep 0.5
done
[ "$ok" = 1 ] || { journalctl -u uptime-api --no-pager -n 20 || true; die "le service ne répond pas sur 127.0.0.1:$PORT."; }
say "Le service répond sur 127.0.0.1:$PORT"

# ------------------------------------------------------------------ nginx
NGX_DONE=0
if command -v nginx >/dev/null; then
  install -d /etc/nginx/snippets
  cat > "$SNIP" <<EOF
# Uptime : route /api/ vers l'API de comptes (généré par server/install.sh).
location /api/ {
    proxy_pass http://127.0.0.1:$PORT;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_set_header Connection "";
    client_max_body_size 2m;
    proxy_read_timeout 30s;
    add_header Cache-Control "no-store" always;
}
# Le code et les tests du serveur n'ont pas à être servis par le site.
location /server/ { return 404; }
EOF
  if grep -rqs "snippets/uptime-api.conf" /etc/nginx/sites-enabled /etc/nginx/conf.d /etc/nginx/nginx.conf 2>/dev/null; then
    nginx -t 2>/dev/null && systemctl reload nginx && NGX_DONE=1
  elif [ "$NGINX_AUTO" = 1 ]; then
    mapfile -t CAND < <(grep -ls "/var/www/html" /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*.conf 2>/dev/null | xargs -r readlink -f | sort -u)
    if [ "${#CAND[@]}" = 1 ] && [ "$(grep -cE '^\s*server\s*\{' "${CAND[0]}")" = 1 ]; then
      F="${CAND[0]}"; BK="$F.avant-uptime-api.$(date +%Y%m%d-%H%M%S)"
      cp -p "$F" "$BK"
      sed -i -E '0,/^\s*server\s*\{/s//&\n    include snippets\/uptime-api.conf;/' "$F"
      if nginx -t 2>/dev/null; then
        systemctl reload nginx; NGX_DONE=1
        say "nginx : route /api/ ajoutée dans $F (copie d'origine : $BK)"
      else
        cp -p "$BK" "$F"; warn "nginx -t a échoué, $F a été remis dans son état d'origine."
      fi
    else
      warn "configuration nginx ambiguë (${#CAND[@]} fichier(s) candidat(s), ou plusieurs blocs server) : rien n'a été modifié."
    fi
  fi
else
  warn "nginx introuvable sur cette machine : la route /api/ est à brancher à la main."
fi

echo
say "Installation terminée."
echo "  Base            : $DATA/uptime.db (sauvegarde quotidienne dans $BACKUPS, 14 jours)"
echo "  Réglages        : $ENVF"
echo "  État            : bash $SRC/install.sh --status"
echo "  Journaux        : journalctl -u uptime-api -e"
echo "  Comptes         : sudo -u uptime env UPTIME_DB=$DATA/uptime.db python3 $APP/uptime_api.py users"
if [ "$NGX_DONE" = 1 ]; then
  echo "  nginx           : route /api/ active. Test : curl -s http://127.0.0.1/api/health  (doit répondre {\"ok\":true})"
else
  echo
  echo "  RESTE À FAIRE dans nginx : dans le bloc « server { ... } » qui sert /var/www/html/Uptime, ajoute la ligne"
  echo "      include snippets/uptime-api.conf;"
  echo "  puis :  nginx -t && systemctl reload nginx"
  echo "  (ou relance ce script avec --nginx pour qu'il le fasse s'il n'y a qu'un seul bloc server possible)"
fi
echo "  Depuis Internet : curl -s https://<ton domaine>/api/health   doit répondre {\"ok\":true}"
