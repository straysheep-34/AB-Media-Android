#!/usr/bin/env bash
set -euo pipefail
if [ "$#" -ne 5 ]; then
  echo 'Usage: sign-apk.sh APKSIGNER_JAR KEYSTORE PASSWORD_FILE INPUT_APK OUTPUT_APK' >&2
  exit 2
fi
jar=$1; ks=$2; passfile=$3; input=$4; output=$5
expected=c423825bdd030b820e41a8082a85d6248f7c0d5bf377b022907dad98ad63824c
fingerprint=$(keytool -list -v -keystore "$ks" -storepass:file "$passfile" -alias abmedia | awk '/SHA256:/{gsub(":","",$2); print tolower($2); exit}')
test "$fingerprint" = "$expected" || { echo 'Wrong signing certificate' >&2; exit 1; }
java -jar "$jar" sign --ks "$ks" --ks-key-alias abmedia --ks-pass "file:$passfile" --key-pass "file:$passfile" --v2-signing-enabled true --v3-signing-enabled true --out "$output" "$input"
verification=$(java -jar "$jar" verify --verbose --print-certs "$output")
printf '%s\n' "$verification"
[[ "${verification,,}" == *"sha-256 digest: $expected"* ]]
