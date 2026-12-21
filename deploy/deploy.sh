#!/bin/sh
# Put Uns's server on the Oracle VM, next to the other apps. Safe to run again: it replaces the code and restarts, and
# never touches the messages (/var/lib/uns).
#   sh deploy/deploy.sh https://<organisation>.github.io        (where the app is served from)
# The first run creates /etc/uns.env (root, 600) with the setup code and the notification keys. To read the code:
#   ssh -i ~/.ssh/id_oracle ubuntu@51.170.52.105 sudo grep SETUP_CODE /etc/uns.env
# Never replace the VAPID keys afterwards: both phones would stop getting notifications.
set -e
ORIGIN=${1:?"usage: sh deploy/deploy.sh https://<organisation>.github.io"}
HOST=ubuntu@51.170.52.105
SSH="ssh -i $HOME/.ssh/id_oracle"
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
npx esbuild server/server.js --bundle --platform=node --format=esm --outfile="$OUT/server.mjs" --log-level=warning \
  --banner:js='import{createRequire}from"node:module";const require=createRequire(import.meta.url);' # web-push still asks for it
cp deploy/uns.service deploy/uns.caddy "$OUT/"
rsync -az -e "$SSH" "$OUT/" $HOST:/tmp/uns-deploy/
rm -r "$OUT"
$SSH $HOST "ORIGIN='$ORIGIN' sh -s" <<'VM'
set -e
id uns >/dev/null 2>&1 || sudo useradd --system --no-create-home --shell /usr/sbin/nologin uns
if ! sudo test -f /etc/uns.env; then
  KEYS=$(node -e 'const e=crypto.createECDH("prime256v1");e.generateKeys();const pad=Buffer.alloc(32),k=e.getPrivateKey();k.copy(pad,32-k.length);console.log("VAPID_PUBLIC="+e.getPublicKey("base64url")+"\nVAPID_PRIVATE="+pad.toString("base64url"))')
  printf 'SETUP_CODE=%s\n%s\n' "$(openssl rand -hex 8)" "$KEYS" | sudo install -m 600 /dev/stdin /etc/uns.env
fi
sudo sed -i '/^ORIGINS=/d;/^VAPID_SUBJECT=/d' /etc/uns.env
printf 'ORIGINS=%s\nVAPID_SUBJECT=%s\n' "$ORIGIN" "$ORIGIN" | sudo tee -a /etc/uns.env >/dev/null
sudo install -D -m 644 /tmp/uns-deploy/server.mjs /srv/uns/server.mjs
sudo install -m 644 /tmp/uns-deploy/uns.service /etc/systemd/system/
sudo install -m 644 /tmp/uns-deploy/uns.caddy /etc/caddy/sites/
rm -r /tmp/uns-deploy
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1 | tail -1
sudo systemctl daemon-reload
sudo systemctl enable uns.service
sudo systemctl restart uns.service
sudo systemctl reload caddy
sleep 1
systemctl is-active uns.service
VM
