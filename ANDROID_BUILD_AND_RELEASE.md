# BIKE RUSH 3D — Signed Android APK & Play Store AAB Release Guide

- **Game Title:** BIKE RUSH 3D
- **Developer / Publisher:** Ankit Yadav
- **Application ID:** `com.bikerush3d.game`
- **Offline Architecture:** Locally bundled Three.js + Fontsource WOFF2 fonts + procedural HTML5 Web Audio + IndexedDB & LocalStorage persistence (**zero AI API keys required**)

---

## 1. Sync Web Bundle into Android Project

From the project root:

```bash
bun install --frozen-lockfile
bunx tsx --test src/game/logic.test.ts
bun run android:sync
```

`bun run android:sync` compiles `dist/`, runs `scripts/verify-assets.mjs` to ensure every font/script/asset is local with zero external CDN or AI API calls, and copies web assets into `android/app/src/main/assets/public/`.

---

## 2. Generate Your Private Release Keystore (One-Time Setup)

Never commit `.keystore`, `.jks`, or `keystore.properties` files to GitHub (all three are excluded in `.gitignore` and `android/.gitignore`).

### Option A — On Android Phone (Termux) or Linux/macOS:
```bash
pkg install openjdk-21   # (Termux only)
keytool -genkey -v \
  -keystore release.keystore \
  -alias bikerush3d \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -dname "CN=Ankit Yadav, O=Ankit Yadav, C=IN"
```

You will be prompted to create a **keystore password** and **key password** — store them in a password manager and **back up `release.keystore` safely** (Google Play requires the same upload/signing key for all future app updates).

### Convert Keystore to Single-Line Base64 (for GitHub Secret):
```bash
base64 -w 0 release.keystore > keystore.base64.txt   # Linux / Termux
# or on macOS: base64 -i release.keystore | tr -d '\n' > keystore.base64.txt
```

---

## 3. Configure GitHub Secrets (Recommended — Build Signed APK & AAB Without a PC)

In your GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret** and add these 4 secrets:

| Secret Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Full single-line contents of `keystore.base64.txt` |
| `ANDROID_KEYSTORE_PASS` | Your keystore password |
| `ANDROID_KEY_ALIAS` | Your key alias (e.g. `bikerush3d`) |
| `ANDROID_KEY_PASS` | Your key password |

Then open the **Actions** tab → **Build Android APK & AAB (Bike Rush 3D)** → **Run workflow**.

The workflow automatically:
1. Installs Bun dependencies (`bun install --frozen-lockfile`), runs TypeScript lint & unit tests, builds Vite (`bun run build`), checks offline assets (`bun run verify:assets`), and syncs Capacitor (`bunx cap sync android`).
2. Builds and verifies `app-debug.apk` (uploaded as `bike-rush-3d-debug-apk`).
3. Decodes your keystore from GitHub Secrets and builds **both** signed artifacts:
   - `android/app/build/outputs/apk/release/app-release.apk` (Direct Android install)
   - `android/app/build/outputs/bundle/release/app-release.aab` (Google Play Console upload)
4. Verifies cryptographic signatures via `apksigner verify --verbose --print-certs` (APK) and `jarsigner -verify -verbose -certs` (AAB), ensuring neither uses the Android Debug key.
5. Deletes temporary keystore & `keystore.properties` files from the CI runner (`if: always()`).
6. Uploads `bike-rush-3d-signed-release` containing both signed `app-release.apk` and `app-release.aab`.

---

## 4. Local Signed APK & AAB Build (When JDK 21 & Android SDK Are Installed)

1. Place `release.keystore` at `android/app/release.keystore` (gitignored).
2. Create `android/keystore.properties` (gitignored):

```properties
storeFile=app/release.keystore
storePassword=YOUR_STORE_PASSWORD
keyAlias=bikerush3d
keyPassword=YOUR_KEY_PASSWORD
```

3. Build & verify both signed outputs:

```bash
cd android
./gradlew assembleRelease bundleRelease -PrequireSignedRelease=true
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs app/build/outputs/apk/release/app-release.apk
jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab
```

Outputs:
- Signed Release APK: `android/app/build/outputs/apk/release/app-release.apk`
- Signed Play Store AAB: `android/app/build/outputs/bundle/release/app-release.aab`
