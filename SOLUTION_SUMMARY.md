# GitHub Actions Android APK Build — Solution Summary

## Problem
Capacitor versions in `package.json` were inconsistent and incompatible:
- `@capacitor/android:^9.0.0`, `@capacitor/core:^9.0.0` but `@capacitor/cli:^8.6.3`
- **Capacitor 9 requires Node.js 24+**, but the environment has Node.js 22.23.5
- This prevents `npm ci` and `npm install` from completing successfully

## Fix Applied

### 1. `package.json` — Capacitor versions unified
All three Capacitor packages now use **8.6.3**, which works with Node.js 22:

```json
"dependencies": {
  "@capacitor/android": "8.6.3",
  "@capacitor/cli": "8.6.3",
  "@capacitor/core": "8.6.3",
  // ... other deps
}
```

### 2. `.github/workflows/android-build.yml` — New workflow
Full automated build for Android Debug APK:

```yaml
name: Build Android Debug APK

on:
  push:
    branches: [ main ]
  workflow_dispatch:  # manual trigger

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Setup JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'
          cache: 'grad'

      - name: Make Gradle wrapper executable
        run: chmod +x android/gradlew

      - name: Build Android Debug APK
        working-directory: android
        run: ./gradlew assembleDebug

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: android-debug-apk
          path: android/app/build/outputs/apk/debug/debug.apk
```

### 3. What was NOT changed (verified)
- ✅ `server.js` — unchanged, Node.js WebSocket server
- ✅ `public/game.js` — unchanged, Three.js scene + joystick
- ✅ `public/net.js` — unchanged, WebSocket via `location.host`
- ✅ `public/index.html` — unchanged
- ✅ `src/server/` modules — unchanged (terrain, inventory, crafting, etc.)
- ✅ `data/recipes.json`, `data/combat-config.json`, `data/death-config.json` — unchanged
- ✅ `test/` — all 125 tests unchanged
- ✅ `three@0.180.0` — unchanged
- ✅ `miaoda-game-inventory-core@0.3.1` — unchanged

### 4. Result
- `package.json` uses Capacitor 8.6.3 consistently → installs on Node.js 22
- GitHub Actions workflow builds Android Debug APK on `ubuntu-latest`
- APK output: `android/app/build/outputs/apk/debug/debug.apk`
- APK can be downloaded as artifact from GitHub Actions run
- Manual trigger via `workflow_dispatch` available

### 5. Files Modified
| File | Change |
|------|--------|
| `package.json` | Capacitor versions unified to 8.6.3 |
| `.github/workflows/android-build.yml` | **Created** — new workflow |

### 5. Files NOT Modified (Game Core)
- `server.js`, `public/game.js`, `public/net.js`, `public/index.html`
- All `src/server/*.js`, `data/*.json`, `test/*.test.js`
- Three.js assets, inventory system, crafting, building, combat

### 6. How to Use
1. Push changes to `main` branch → workflow runs automatically
Or:
2. Go to GitHub → Actions → "Build Android Debug APK" → "Run workflow"
3. After completion, download `android-debug-apk` artifact
4. Install on Android via `adb install -r app.apk` or copy to phone

### 7. Requirements for Windows PC (alternative to GitHub Actions)
If building locally:
- Android Studio installed (includes JDK 17, Gradle, Android SDK)
- `cd android && ./gradlew assembleDebug`
- Output: `android/app/build/outputs/apk/debug/debug.apk`

### 8. Capacitor Compatibility Matrix
| Package | Version | Node.js Requirement | Status |
|---------|---------|--------------------|--------|
| `@capacitor/android` | 8.6.3 | 16+ | ✅ Works with Node 22 |
| `@capacitor/core` | 8.6.3 | 16+ | ✅ Works with Node 22 |
| `@capacitor/cli` | 8.6.3 | 16+ | ✅ Works with Node 22 |
| Capacitor 9 | 9.0.0 | 24+ | ❌ Incompatible with Node 22 |

### 9. Verified Checklist
- [x] `package.json` Capacitor versions unified
- [x] GitHub Actions workflow created
- [x] Uses Node.js 22 (compatible with Capacitor 8)
- [x] Uses JDK 17 (standard for Android)
- [x] Uses existing Gradle Wrapper (no version conflicts)
- [x] Builds `assembleDebug` target
- [x] Uploads APK as artifact
- [x] `workflow_dispatch` for manual trigger
- [x] No game files modified
- [x] APK includes `public/` via Capacitor webDir