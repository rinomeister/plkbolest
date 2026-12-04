#!/bin/sh
# Konfiguracija SMTP-a za PHP mail() iz varijabli okruženja.
set -e
if [ -n "$SMTP_HOST" ]; then
  cat > /etc/msmtprc <<CFG
defaults
auth           on
tls            on
tls_trust_file /etc/ssl/certs/ca-certificates.crt
logfile        /proc/self/fd/2

account        default
host           $SMTP_HOST
port           ${SMTP_PORT:-587}
user           $SMTP_USER
password       $SMTP_PASS
from           ${MAIL_FROM:-$SMTP_USER}
CFG
  chown www-data /etc/msmtprc
  chmod 600 /etc/msmtprc
else
  echo "UPOZORENJE: SMTP_HOST nije postavljen — forma za prijavu neće slati e-mail." >&2
fi
exec docker-php-entrypoint "$@"
