# AB Media Android v0.1

Android 7+ test build. The 115Master-derived frontend runs in the system WebView. The app uses the official OAuth device authorization and mounted folder APIs, native Media3 playback, and local storage. No login credentials are committed. Android hardware decoder capabilities vary by device.

## Permanent APK signing

The installable release must be signed with the dedicated AB Media Android certificate (SHA-256 `c423825bdd030b820e41a8082a85d6248f7c0d5bf377b022907dad98ad63824c`). GitHub's debug APK is only an intermediate artifact; its ephemeral debug certificate is not for distribution.

Download the build APK and the `android-apksigner-35` artifact, then run `bash sign-apk.sh APKSIGNER_JAR KEYSTORE PASSWORD_FILE INPUT_APK OUTPUT_APK` using the existing private AB Media key. The script rejects a mismatched certificate and verifies the signed output. Do not generate a new key, change the application ID, or commit the private keystore/password. Increment the version code for subsequent releases.
