@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Build EcoWaste LAN APK
set "ROOT=%CD%"

echo ============================================================
echo   EcoWaste Citizen - LAN APK build
echo ============================================================
echo.

if /i "%~1"=="--help" goto :usage
if /i "%~1"=="/?" goto :usage

rem Optional first argument overrides the auto-detected LAN IPv4 address.
if not "%~1"=="" set "LAN_IP=%~1"

if not exist "android\gradlew.bat" (
  echo [ERROR] android\gradlew.bat was not found. Run this script from the repository root.
  goto :fail
)

if not defined LAN_IP call :detect_ip
if not defined LAN_IP (
  echo [ERROR] Could not detect a LAN IPv4 address. Connect to Wi-Fi or Ethernet, or pass it explicitly:
  echo         build-lan-apk.bat 192.168.1.20
  goto :fail
)
echo(!LAN_IP!| findstr /R "^[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*$" >nul
if errorlevel 1 (
  echo [ERROR] Invalid LAN IP "!LAN_IP!". Expected an IPv4 address such as 192.168.1.20.
  goto :fail
)

set "API_URL=http://!LAN_IP!:5000/api/v1/"
echo   API_BASE_URL : !API_URL!
echo   Building debug APK...
echo.

pushd "android"
call gradlew.bat assembleDebug --console=plain -PapiBaseUrl=!API_URL!
set "GRADLE_RC=!errorlevel!"
popd

if not "!GRADLE_RC!"=="0" (
  echo.
  echo [ERROR] Gradle build failed. Check the output above.
  goto :fail
)

set "APK=%ROOT%\android\app\build\outputs\apk\debug\app-debug.apk"
echo.
echo ============================================================
echo   LAN APK built successfully
echo ============================================================
echo.
echo   API target : !API_URL!
echo   APK file   : !APK!
echo   Install    : adb install -r "!APK!"
echo.
echo   The phone and this PC must be on the same Wi-Fi/LAN, start.bat must be running,
echo   and Windows Firewall must allow Node.js. On Android 17+, accept the local network
echo   permission prompt on first launch.
echo ============================================================
if not defined ECOWASTE_NO_PAUSE pause
endlocal
exit /b 0

:usage
echo Usage: build-lan-apk.bat [LAN_IP]
echo.
echo Builds android\app\build\outputs\apk\debug\app-debug.apk with
echo API_BASE_URL=http://[LAN_IP]:5000/api/v1/ baked in.
echo LAN_IP is auto-detected when omitted; pass it to override.
echo.
echo Optional environment variables:
echo   set ECOWASTE_NO_PAUSE=1      Do not wait for a key press at the end
exit /b 0

:fail
echo.
echo APK build failed. Fix the issue above, then run build-lan-apk.bat again.
if not defined ECOWASTE_NO_PAUSE pause
endlocal
exit /b 1

:detect_ip
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $route = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' | Where-Object { $_.NextHop -ne '0.0.0.0' -and $_.InterfaceAlias -notmatch 'Loopback' } | Sort-Object RouteMetric, InterfaceMetric | Select-Object -First 1; if ($route) { $addr = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex | Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1; if ($addr) { Write-Output $addr.IPAddress } }"`) do set "LAN_IP=%%I"
exit /b 0
