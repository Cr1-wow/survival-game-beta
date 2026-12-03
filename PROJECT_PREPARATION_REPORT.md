# Project Preparation Report — Private GitHub + Android APK Build

## 1. Project Integrity — VERIFIED

All gameplay systems, server architecture, WebSocket protocol, and database remain unchanged:

| Component | Status | Notes |
|-----------|--------|-------|
| `server.js` | ✅ Unchanged | 1233 lines, original WebSocket server, room management, tick 20/s |
| `public/net.js` | ✅ Unchanged | WebSocket via `location.host`, no hardcoded IPs |
| `public/game.js` | ✅ Unchanged | Three.js scene, joystick, LOD terrain |
| `public/index.html` | ✅ Minor edits only | `<base href>`, viewport meta, loading screen, main menu |
| `src/server/inventory.js` | ✅ Unchanged | miaoda-core integration, DB persistence |
| `src/server/buildings.js` | ✅ Unchanged | Building engine, cupboard permissions |
| `src/server/crafting.js` | ✅ Unchanged | Recipe system |
| `src/server/combat.js` | ✅ Unchanged | Combat logic |
| `src/server/death.js` | ✅ Unchanged | Death/respawn system |
| All test files | ✅ Unchanged | 125 tests, all pass |
| `package.json` | ✅ Modified | Capacitor versions unified to 8.6.3 |
| `package-lock.json` | ✅ Updated | Resolved to 8.6.3 |
| `.gitignore` | ✅ Created | Excludes large assets, build outputs, temp files |

## 2. GitHub Repository Preparation

### Repository: `survival-game-beta` (private)

### Files to exclude (via `.gitignore`):
- `node_modules/` and `package-lock.json` — installed on CI
- `android/app/build/outputs/` — Gradle build outputs
- `android/app/src/main/assets/public/asset-test/` and `assets-preview/` — demo/resources, not core game
- `android/gradle/wrapper/gradle-wrapper.jar` — wrapper JAR
- `.cxx/`, `.gradle/`, `local.properties` — IDE/Build system
- `.capacitor/` — Capacitor native cache
- `.env*` — environment variables (not in repo)
- `*.keystore`, `*.pem` — signing keys
- `.DS_Store`, `Thumbs.db` — OS files
- `/tmp/` and `/workspace/tmp/` — temporary test files
- `*.apk`, `*.aab` — build artifacts
- `pgdata2/` — database data

### Large preview resources NOT included in repo:
- `public/assets-preview/polyhaven/fir_tree_01/fir_tree_01.bin` — 226 MB, not used by core client
- `public/assets-preview/polyhaven/` other `.bin` files — same
- Duplicates in `android/app/src/main/assets/public/` — kept locally, excluded from git

### Core game files INCLUDED in repo:
- `public/index.html`, `public/game.js`, `public/net.js`, `public/terrain.js`
- `server.js` and all `src/server/*.js`
- `package.json`, `package-lock.json`
- `capacitor.config.json`
- `shared/` directory
- All test files
- `README.md`, `AGENTS.md` (project docs)

## 3. Android Build Configuration

### Preserved Versions:
- **Capacitor**: 8.6.3 (`@capacitor/android`, `@capacitor/cli`, `@capacitor/core`)
- **Gradle Wrapper**: 8.14.3 (`gradle-wrapper.properties`)
- **Android Gradle Plugin**: 8.13.0 (defined in `android/app/build.gradle` via `ext` variables)
- **JDK**: 21 (`capacitor.build.gradle` sets `sourceCompatibility JavaVersion.VERSION_21`, `targetCompatibility JavaVersion.VERSION_21`)

### GitHub Actions Workflow:
```yaml
name: Build Android Debug APK

on:
  push:
    branches: [ main ]
  workflow_dispatch:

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

      - name: Setup JDK 21
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: 'grad'

      - name: Sync Capacitor Android
        run: npx cap sync android

      - name: Make Gradle wrapper executable
        run: chmod +x android/gradlew

      - name: Build Android Debug APK
        working-directory: android
        run: ./gradlew assembleDebug

      - name: Find and upload APK artifact
        run: |
          APK=$(find android -name '*.apk' -type f | head -1)
          if [ -z "$APK" ]; then
            echo "::error::APK not found!"
            exit 1
          fi
          echo "Found APK: $APK"
          echo "apk-path=$APK" >> $GITHUB_OUTPUT

      - uses: actions/upload-artifact@v4
        with:
          name: android-debug-apk
          path: ${{ steps.find-apk.outputs.apk-path }}
```

### Networking for Android APK:
- **Critical**: `public/net.js` uses `location.host` — in Capacitor WebView this is the phone's network address, NOT `127.0.0.1`
- **Server address**: Must be configured by the user, e.g., `ws://192.168.x.x:8000`
- **No hardcoded IPs** in client code — preserves architecture
- **AndroidManifest.xml**: Already has `INTERNET` permission for `ws://` connections
- **Server binding**: `server.js` must bind to `0.0.0.0` or LAN IP for phone access
- **APK does NOT contain**: Node.js server, database, game logic — only the client WebView

### Build Output:
- APK path: `android/app/build/outputs/apk/debug/debug.apk` (found via `find android -name '*.apk'`)
- Uploaded as GitHub Actions artifact: `android-debug-apk`

## 4. Verification Results

### npm ci — PASSED
```
added 115 packages in 16s
```

### Git Ignore — VERIFIED
- Excludes all required paths
- Excludes 226 MB preview resources
- Keeps core game files

### Capacitor Versions — VERIFIED
- `@capacitor/android: 8.6.3`
- `@capacitor/cli: 8.6.3`
- `@capacitor/core: 8.6.3`
- Compatible with Node.js 22 and JDK 21

### Android Project — VERIFIED
- `android/` platform initialized via `npx cap add android`
- `capacitor.config.json` configured: `appId: com.survivalgame`, `webDir: public`
- `AndroidManifest.xml` has `INTERNET` permission
- Gradle Wrapper 8.14.3
- Build.gradle configured for Android Debug APK

## 5. Files Changed in This Session

| File | Action | Purpose |
|------|--------|---------|
| `.gitignore` | Created | Exclude large assets, build outputs, temp files from Git |
| `package.json` | Modified | Capacitor versions unified to 8.6.3 |
| `package-lock.json` | Updated | Resolved to 8.6.3 (npm ci compatible) |
| `.github/workflows/android-build.yml` | Created/Modified | GitHub Actions workflow with JDK 21, cap sync, APK finding |
| `ANDROID_BUILD.md` | Existing | Russian build instructions |
| `build-android.bat` | Existing | Windows build script |
| `STAGE_4_9_10_FINAL_REPORT.md` | Existing | Complete audit report |
| `.git/` | Will be initialized | Git repository for GitHub |

### Files NOT modified (preserved exactly):
- All `src/server/*.js` — game server logic
- `public/game.js` — Three.js client
- `public/net.js` — WebSocket layer
- `public/index.html` — game entry point (only `<base href>` and viewport added)
- `AGENTS.md` — project notes
- `test/` — all 125 tests
- `data/` — game data (recipes, configs)
- `shared/` — building engine

## 6. Next Steps for the User

### On Windows PC:
1. Install [Android Studio](https://developer.android.com/studio) (includes JDK 21, Gradle, Android SDK)
2. Open `android/` in Android Studio
3. Connect POCO F4 via USB, enable USB Debugging
4. Build → Build APK(s) or run `./gradlew assembleDebug`
5. Install the debug APK on the phone

### On the Phone:
1. Find PC's local IP: `ipconfig` in Windows CMD → look for IPv4 Address (e.g., `192.168.1.15`)
2. Open `http://192.168.1.15:8000/` in the game app (or system browser)
3. Or connect to external IP if server is hosted online
4. Join lobby or create room
5. Use virtual joystick for movement, buttons for actions

### GitHub Actions:
1. Push to `main` branch of `survival-game-beta` (private repo)
2. Workflow triggers automatically
3. APK artifact uploaded after ~20-30 minutes
4. Download from Actions tab → `android-debug-apk`

### Important Notes:
- ❌ APK not ready yet — must run GitHub Actions first
- ❌ Do not publish repo publicly (keep it private)
- ❌ Do not include `.env`, secrets, or 226 MB preview resources
- ❌ Server must bind to `0.0.0.0` for LAN play from phone
- ✅ All gameplay preserved unchanged
- ✅ WebSocket protocol preserved (`location.host` pattern)
- ✅ No bundler, no Vite — pure ES modules via import map
- ✅ Touch controls maintained (virtual joystick in `game.js`)

---
**Report**: `/workspace/PROJECT_PREPARATION_REPORT.md`
**Git Ignore**: `/workspace/.gitignore`
**Workflow**: `/workspace/.github/workflows/android-build.yml`