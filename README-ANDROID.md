# JobMama Android

The mobile client is a native Expo/React Native application connected to the same JobMama Worker API and user accounts. It is not a WebView wrapper.

- App ID: `com.jobmama.app`
- Version: `1.0.0` (version code `1`)
- Latest verified debug APK (startup and launcher icon fix): `android/app/build/outputs/apk/debug/app-debug-icon-layout-fix-v3.apk`
- Latest release AAB: `android/app/build/outputs/bundle/release/app-release-icon-layout-fix-v3.aab` (unsigned; requires your upload key for Play Store submission)
- Both artifacts target 64-bit ARM Android phones and include the JavaScript bundle.

## Google sign-in setup

Google sign-in remains disabled in this build until an Android OAuth client is created. In Google Cloud Console, create an OAuth client of type **Android** with:

- Package name: `com.jobmama.app`
- Debug signing SHA-1: `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
- Expo's native Google callback is `com.jobmama.app:/oauthredirect`; the Android manifest registers that package scheme and the `jobmama` app-link scheme.

The Web OAuth client is already used by the Worker. Put the new Android client ID in `mobile/.env` as `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, then configure the same ID for the Worker as `GOOGLE_ANDROID_CLIENT_ID`. The local Worker verifier has been updated to accept the configured Android audience; deploy that Worker update before testing mobile login. Rebuild the JavaScript bundle and APK after changing the app environment.

For Google sign-in on a release build, add the release signing certificate SHA-1 to a matching Android OAuth client too. The debug SHA-1 above does not apply to a separately signed release APK.

## Build a standalone debug APK

From the project root, install the locked workspace dependencies. In PowerShell:

```powershell
pnpm install --frozen-lockfile
Copy-Item mobile/.env.example mobile/.env
# Edit mobile/.env and set EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID.
Set-Location mobile
pnpm exec expo export:embed --platform android --dev false --entry-file node_modules/expo/AppEntry.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res
Set-Location android
.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

The build command writes `mobile/android/app/build/outputs/apk/debug/app-debug.apk`; the latest verified copy is `mobile/android/app/build/outputs/apk/debug/app-debug-icon-layout-fix-v3.apk`. Install it by opening the APK on an Android phone, or use `adb install -r` with a connected device. Debug APKs are signed with the Android debug key and are for testing, not Play Store publication. Until the Android OAuth client ID is configured, Google sign-in stays disabled and displays setup guidance rather than crashing the app at startup.

## Release signing and Play Store

No release keystore or signing passwords are in this project. Create and protect your own upload key, then set these Gradle properties outside the project (for example in the user-level Gradle properties file):

```powershell
keytool -genkeypair -v -storetype JKS -keystore "$env:USERPROFILE\jobmama-upload.jks" -alias jobmama-upload -keyalg RSA -keysize 2048 -validity 10000
```

- `JOBMAMA_UPLOAD_STORE_FILE`
- `JOBMAMA_UPLOAD_STORE_PASSWORD`
- `JOBMAMA_UPLOAD_KEY_ALIAS`
- `JOBMAMA_UPLOAD_KEY_PASSWORD`

With those properties configured, build a signed release APK with `:app:assembleRelease` or a Play Store bundle with `:app:bundleRelease`. Keep the keystore and passwords out of source control.

## Push notifications

Firebase Cloud Messaging is not configured or tested. Before claiming Android push works, register the Android app in Firebase with package `com.jobmama.app`, add its `google-services.json` privately, configure the Android notification permission/channel and device-token flow, connect token registration and delivery to the Worker, then test delivery and notification-tap navigation on a real device. In-app notifications already use the authenticated Worker endpoints.
