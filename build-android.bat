@echo off
title Build SurvivalGame Android APK
cd /workspace

echo ==========================================
echo SurvivalGame Android APK Builder
echo ==========================================
echo.

echo [1/5] Проверка окружения...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js не найден. Установите Node.js.
    pause
    exit /b 1
)
echo ✓ Node.js найден

echo.
echo [2/5] Проверка зависимостей...
npm ls @capacitor/android >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ @capacitor/android не установлен.
    echo Выполните: npm install @capacitor/android
    pause
    exit /b 1
)
echo ✓ @capacitor/android установлен

echo.
echo [3/5] Инициализация Capacitor (если еще не сделано)...
npx cap add android 2>nul | find /i "success" >nul
if %errorlevel% equ 0 (
    echo ✓ Android платформа добавлена
) else (
    echo ⚠ Возможно, платформа уже добавлена
)

echo.
echo [4/5] Сборка debug APK...
npx cap run android --debug 2>&1 | find /i "BUILD" >nul
if %errorlevel% equ 0 (
    echo ✓ Сборка завершена
) else (
    echo ⚠ Попытка сборки gradle...
    cd android
    ./gradlew assembleDebug 2>&1 | tail -20
    cd ..
)

echo.
echo [5/5] Готово!
echo.
echo APK будет находиться в папке: android/app/build/outputs/apk/debug/
echo.
echo Для установки на телефон:
echo 1. Подключите телефон к ПК via USB
echo 2. Разрешите отладку (USB Debugging) на телефоне
echo 3. Установите: adb install -r android/app/build/outputs/apk/debug/SurvivalGame-debug.apk
echo.
pause