#!/usr/bin/env bash
# Create once, then reuse for every release. No changes to macOS trust settings.
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/.local-signing"
if [ -e "$DEST" ]; then
  echo "error: $DEST already exists; keep the existing signing identity." >&2
  exit 1
fi
STAGING="$(mktemp -d "$ROOT/.local-signing.XXXXXXXX")"
trap 'rm -rf "$STAGING"' EXIT

cat > "$STAGING/certificate.conf" <<'EOF'
[req]
prompt = no
distinguished_name = subject
x509_extensions = extensions
[subject]
CN = Titus Notes Personal Signing
[extensions]
basicConstraints = critical,CA:true
keyUsage = critical,digitalSignature,keyCertSign
extendedKeyUsage = critical,codeSigning
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always
EOF
openssl rand -base64 32 > "$STAGING/password.txt"
openssl req -new -x509 -newkey rsa:3072 -nodes -sha256 -days 3650 \
  -config "$STAGING/certificate.conf" \
  -keyout "$STAGING/private.key" -out "$STAGING/certificate.pem" 2>/dev/null
# Use PKCS#12 encryption supported by macOS Keychain as well as OpenSSL 3.
openssl pkcs12 -export -name "Titus Notes Personal Signing" \
  -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES \
  -inkey "$STAGING/private.key" -in "$STAGING/certificate.pem" \
  -out "$STAGING/certificate.p12" -passout "file:$STAGING/password.txt"
openssl base64 -A -in "$STAGING/certificate.p12" -out "$STAGING/certificate.base64"
openssl verify -CAfile "$STAGING/certificate.pem" "$STAGING/certificate.pem"
rm "$STAGING/private.key" "$STAGING/certificate.conf"
mv "$STAGING" "$DEST"
echo "Signing identity created in $DEST (ignored by Git)."
echo "Back up this directory securely; do not regenerate it for updates."
echo "GitHub secrets: MACOS_SIGNING_CERTIFICATE = certificate.base64"
echo "                MACOS_SIGNING_PASSWORD = password.txt"
