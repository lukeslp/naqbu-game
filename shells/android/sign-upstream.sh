#!/bin/sh
# Signs an unsigned Naqbu release APK with Naqbu's release key, the way F-Droid's reproducible-build
# check expects: v2 and v3 only, with the build's own ZIP alignment kept, so the signed file is the
# unsigned build plus a signing block. Run it through the release toolkit, which supplies the four
# NAQBU_ANDROID_* variables from the Keychain for this process only:
#
#   scripts/android-release with-signing --profile naqbu -- \
#     <naqbu>/shells/android/sign-upstream.sh app-release-unsigned.apk naqbu-0.1.530.apk
#
# apksigner reads the passwords from the environment, never from its arguments.
set -eu
in=${1:?unsigned APK}
out=${2:?signed APK to create}
tools=${ANDROID_BUILD_TOOLS:-${ANDROID_HOME:-$HOME/Library/Android/sdk}/build-tools/36.0.0}
: "${NAQBU_ANDROID_STORE_FILE:?run through android-release with-signing --profile naqbu}"
: "${NAQBU_ANDROID_KEY_ALIAS:?}" "${NAQBU_ANDROID_STORE_PASSWORD:?}" "${NAQBU_ANDROID_KEY_PASSWORD:?}"
[ ! -e "$out" ] || { echo "Refusing to overwrite $out" >&2; exit 1; }
"$tools/apksigner" sign \
  --ks "$NAQBU_ANDROID_STORE_FILE" --ks-key-alias "$NAQBU_ANDROID_KEY_ALIAS" \
  --ks-pass env:NAQBU_ANDROID_STORE_PASSWORD --key-pass env:NAQBU_ANDROID_KEY_PASSWORD \
  --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
  --v4-signing-enabled false --alignment-preserved true \
  --out "$out" "$in"
"$tools/apksigner" verify --print-certs "$out" | grep -E 'Signer #1 certificate (DN|SHA-256)'
