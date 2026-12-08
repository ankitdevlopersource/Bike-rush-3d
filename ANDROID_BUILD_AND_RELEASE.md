# Bike Rush 3D — Android APK Build & Release Guide

This project is pre-configured with **Capacitor Android** (`capacitor.config.json` + `/android` Gradle project), locally bundled Three.js + Fontsource WOFF2 fonts + procedural audio, **zero AI API dependencies**, and an offline-first IndexedDB + LocalStorage save engine.

---

## 1. Sync Web Bundle into Android Project

From the project root:

```bash
bun install --frozen-lockfile
bunx tsx --test src/game/logic.test.ts
bun run android:sync
```

`bun run android:sync` builds `dist/`, verifies every bundled asset & ensures zero external CDN or AI API calls remain (`scripts/verify-assets.mjs`), and copies all resources into `android/app/src/main/assets/public/`.

---

## 2. Build Debug APK (Testing)

Requires **JDK 21** and **Android SDK** (or run the included `.github/workflows/android-apk.yml` workflow directly on GitHub from your phone browser):

```bash
cd android
./gradlew assembleDebug
```

Output APK:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install on your Android phone via USB or direct APK file install.

---

## 3. Generate Release Signing Keystore & Build Signed Release APK

1. Generate a private release keystore (keep this file secret and never commit it):

```bash
keytool -genkey -v -keystore android/app/release.keystore \
  -alias bikerush3d -keyalg RSA -keysize 2048 -validity 10000
```

2. Create `android/keystore.properties` (gitignored):

```properties
storeFile=app/release.keystore
storePassword=YOUR_STORE_PASSWORD
keyAlias=bikerush3d
keyPassword=YOUR_KEY_PASSWORD
```

3. Build the signed Release APK:

```bash
cd android
./gradlew assembleRelease
```

Signed output APK:
`android/app/build/outputs/apk/release/app-release.apk`

*(For Google Play App Bundle distribution, run `./gradlew bundleRelease` to generate `app-release.aab`.)*

---

## 4. Building Without a PC (GitHub Actions on Smartphone)

Push this repository to GitHub and open the **Actions** tab from Chrome on your Android phone:
- Run **Build Android APK (Bike Rush 3D)**.
- Add repository secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS`) to automatically sign `app-release.apk`.
- Download `bike-rush-3d-apks` directly onto your Android phone to install.

---

## 5. Optional Online Server Deployment

If you host `server.ts` (`npm run start`) on a cloud host with HTTPS, enter that HTTPS URL inside **Settings -> Optional Online Server URL** (or set `VITE_ONLINE_SERVER_URL` before `npm run android:sync`). When offline or unconfigured, the game runs 100% locally in **Offline Mode** and queues eligible records until connectivity returns.
