#!/bin/sh
# Asks for the settings of this installation and writes them to .env. An existing .env is kept.
set -eu
cd "$(dirname "$0")"

if [ -e .env ]; then
  echo ".env already exists. Change it by hand, then run: docker compose up -d"
  exit 1
fi
command -v openssl >/dev/null || { echo "Install openssl first."; exit 1; }

ask() { # ask <question> [default]
  printf '%s%s: ' "$1" "${2:+ [$2]}" >&2
  IFS= read -r answer
  printf '%s' "${answer:-${2:-}}"
}
required() {
  value=''
  while [ -z "$value" ]; do value=$(ask "$1"); done
  printf '%s' "$value"
}
# Single quotes keep characters such as $ and # in a password as they are
quote() {
  case $1 in
    *\'*) echo "Values with a single quote (') are not supported." >&2; exit 1 ;;
  esac
  printf "'%s'" "$1"
}

domain=$(required "Address of the app, for example assembly.esn.example")
domain=${domain#https://}
domain=${domain%/}
admin=$(required "ESN Accounts username of the first administrator")
# An apostrophe in the name becomes a typographic one, because quote() cannot hold the plain one
organisation=$(required "Name of the organisation that runs this app" | sed "s/'/’/g")
contact=''
until printf '%s' "$contact" | grep -Eq '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'; do
  contact=$(required "E-mail address for questions about the app and personal data, shown to everybody")
done
smtp_host=$(required "SMTP server")
smtp_port=$(ask "SMTP port" 587)
smtp_user=$(ask "SMTP username")
stty -echo 2>/dev/null || true
smtp_pass=$(ask "SMTP password (hidden)")
stty echo 2>/dev/null || true
echo >&2
mail_from=$(ask "Sender of e-mails" "ESN Assembly <no-reply@$domain>")
[ "$smtp_port" = 465 ] && smtp_secure=true || smtp_secure=false

umask 077
{
  echo "APP_DOMAIN=$(quote "$domain")"
  echo "BOOTSTRAP_ADMIN=$(quote "$admin")"
  echo "ORGANISATION_NAME=$(quote "$organisation")"
  echo "CONTACT_EMAIL=$(quote "$contact")"
  echo "SMTP_HOST=$(quote "$smtp_host")"
  echo "SMTP_PORT=$(quote "$smtp_port")"
  echo "SMTP_SECURE=$smtp_secure"
  echo "SMTP_USER=$(quote "$smtp_user")"
  echo "SMTP_PASS=$(quote "$smtp_pass")"
  echo "MAIL_FROM=$(quote "$mail_from")"
  echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
  echo "SESSION_SECRET=$(openssl rand -hex 32)"
  echo "STATS_HMAC_SECRET=$(openssl rand -hex 32)"
  echo "APP_IMAGE=ghcr.io/piratepie/ga-app"
  echo "APP_VERSION=latest"
} >.env.new
mv .env.new .env

echo "Wrote .env. Start the app with: docker compose up -d"
