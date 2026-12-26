@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title EcoWaste Launcher
set "ROOT=%CD%"
set "API_PORT=5000"
set "WEB_PORT=3000"

echo ============================================================
echo   EcoWaste - Waste Management and Sustainable Development
echo   Local network launcher
echo ============================================================
echo.

if /i "%~1"=="--help" goto :usage
if /i "%~1"=="/?" goto :usage

rem --- 0. Prerequisites and LAN address ---------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found on PATH. Install Node.js 20 or newer, then run start.bat again.
  goto :fail
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found on PATH. Reinstall Node.js with npm, then run start.bat again.
  goto :fail
)
for /f "tokens=1 delims=." %%V in ('node -p "process.versions.node"') do set "NODE_MAJOR=%%V"
if !NODE_MAJOR! LSS 20 (
  echo [ERROR] Node.js 20 or newer is required. Found major version !NODE_MAJOR!.
  goto :fail
)

if not defined LAN_IP call :detect_ip
if not defined LAN_IP (
  echo [ERROR] Could not detect a LAN IPv4 address. Connect to Wi-Fi or Ethernet, or set LAN_IP manually:
  echo         set LAN_IP=192.168.1.20 ^&^& start.bat
  goto :fail
)
echo(!LAN_IP!| findstr /R "^[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*$" >nul
if errorlevel 1 (
  echo [ERROR] Invalid LAN IP "!LAN_IP!". Expected an IPv4 address such as 192.168.1.20.
  goto :fail
)

set "API_URL=http://!LAN_IP!:!API_PORT!/api/v1"
set "WEB_API_URL=!API_URL!"
rem Next.js inlines NEXT_PUBLIC_* variables at build time. Passing it here makes the web
rem dashboard call the API through the LAN address, so it also works from other devices.
set "NEXT_PUBLIC_API_URL=!API_URL!"
echo   LAN IPv4 address : !LAN_IP!
echo   API base URL     : !API_URL!
echo.

rem --- 1. Configuration and dependencies --------------------------------
if not exist "backend\.env" if exist "backend\.env.example" (
  copy /Y "backend\.env.example" "backend\.env" >nul
  echo [setup] Created backend\.env from backend\.env.example
)

if not exist "backend\node_modules" (
  echo [setup] Installing backend dependencies - first run only...
  pushd "backend"
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    popd
    echo [ERROR] Backend dependency installation failed.
    goto :fail
  )
  popd
)

if not exist "web\node_modules" (
  echo [setup] Installing web dependencies - first run only...
  pushd "web"
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    popd
    echo [ERROR] Web dependency installation failed.
    goto :fail
  )
  popd
)

rem --- 2. MySQL and database --------------------------------------------
call :port_open 3306
if errorlevel 1 (
  echo [1/4] MySQL is not listening on port 3306. Trying to start the MySQL80 service...
  net start MySQL80 >nul 2>nul
  ping -n 3 127.0.0.1 >nul
  call :port_open 3306
  if errorlevel 1 (
    echo [ERROR] MySQL is not reachable on localhost:3306.
    echo         Start the MySQL service, for example "net start MySQL80" as Administrator, then run start.bat again.
    goto :fail
  )
)

echo [1/4] Preparing the database...
pushd "backend"
call npx prisma migrate deploy
if errorlevel 1 (
  echo       Applying migrations to a new database with prisma migrate dev...
  call npx prisma migrate dev --skip-seed --skip-generate
  if errorlevel 1 (
    popd
    echo [ERROR] Database migration failed. Check MySQL and backend\.env, then run start.bat again.
    goto :fail
  )
)
node scripts\check-seeded.js
if errorlevel 1 (
  echo       Seeding demo data...
  call npm run seed
  if errorlevel 1 (
    popd
    echo [ERROR] Database seeding failed.
    goto :fail
  )
)
popd

rem --- 3. Check running services and build web if the LAN URL changed ----
set "API_RUNNING=0"
call :port_open !API_PORT!
if not errorlevel 1 set "API_RUNNING=1"
set "WEB_RUNNING=0"
call :port_open !WEB_PORT!
if not errorlevel 1 set "WEB_RUNNING=1"

set "WEB_STAMP=web\.next\.ecowaste-api-url"
set "NEED_WEB_BUILD=0"
if not exist "web\.next\BUILD_ID" set "NEED_WEB_BUILD=1"
if not exist "!WEB_STAMP!" set "NEED_WEB_BUILD=1"
if exist "!WEB_STAMP!" (
  set "PREV_WEB_API_URL="
  set /p "PREV_WEB_API_URL="<"!WEB_STAMP!"
  if /i not "!PREV_WEB_API_URL!"=="!WEB_API_URL!" set "NEED_WEB_BUILD=1"
)

if "!WEB_RUNNING!"=="1" (
  if "!NEED_WEB_BUILD!"=="1" (
    echo [ERROR] The web server on port !WEB_PORT! is already running with a different or old build.
    echo         Close the minimized "EcoWaste Web" window, then run start.bat again.
    goto :fail
  )
)

if "!NEED_WEB_BUILD!"=="1" (
  echo [2/4] Building the web dashboard for !WEB_API_URL! - one-time build per network...
  pushd "web"
  call npm run build
  if errorlevel 1 (
    popd
    echo [ERROR] Web build failed.
    goto :fail
  )
  popd
  if not exist "web\.next" mkdir "web\.next" >nul 2>nul
  >"!WEB_STAMP!" echo !WEB_API_URL!
) else (
  echo [2/4] Web dashboard build is up to date for !WEB_API_URL!.
)

rem --- 4. Start servers ---------------------------------------------------
echo [3/4] Starting services...
if "!API_RUNNING!"=="0" (
  start "EcoWaste API" /D "%ROOT%\backend" /MIN cmd /k npm start
) else (
  echo       API already listening on port !API_PORT! - reusing it.
)
if "!WEB_RUNNING!"=="0" (
  start "EcoWaste Web" /D "%ROOT%\web" /MIN cmd /k npm run start
) else (
  echo       Web dashboard already listening on port !WEB_PORT! - reusing it.
)

echo [4/4] Waiting for the API and web dashboard...
call :wait_http "http://127.0.0.1:!API_PORT!/api/v1/health" 45
if errorlevel 1 (
  echo [ERROR] The API did not become ready at http://localhost:!API_PORT!/api/v1/health.
  echo         Open the minimized "EcoWaste API" window to see the error.
  goto :fail
)
call :wait_http "http://127.0.0.1:!WEB_PORT!/login" 45
if errorlevel 1 (
  echo [ERROR] The web dashboard did not become ready at http://localhost:!WEB_PORT!/login.
  echo         Open the minimized "EcoWaste Web" window to see the error.
  goto :fail
)

curl.exe -fsS -o NUL --max-time 4 "http://!LAN_IP!:!API_PORT!/api/v1/health" >nul 2>nul
if errorlevel 1 (
  echo [WARN] http://!LAN_IP!:!API_PORT!/api/v1/health did not answer from this PC.
  echo        LAN access may be blocked by Windows Firewall or your Wi-Fi network.
)
curl.exe -fsS -o NUL --max-time 4 "http://!LAN_IP!:!WEB_PORT!/login" >nul 2>nul
if errorlevel 1 (
  echo [WARN] http://!LAN_IP!:!WEB_PORT!/login did not answer from this PC.
  echo        LAN access may be blocked by Windows Firewall or your Wi-Fi network.
)

if not defined ECOWASTE_NO_BROWSER start "" "http://localhost:!WEB_PORT!"

echo.
echo ============================================================
echo   EcoWaste is running
echo ============================================================
echo.
echo   Web dashboard on this PC : http://localhost:!WEB_PORT!
echo   Web dashboard on the LAN : http://!LAN_IP!:!WEB_PORT!
echo   API on this PC           : http://localhost:!API_PORT!/api/v1
echo   API on the LAN           : http://!LAN_IP!:!API_PORT!/api/v1
echo.
echo   Demo accounts:
echo     Admin     admin@waste.local     / Admin123!
echo     Operator  operator@waste.local  / Operator123!
echo     Citizen   citizen@waste.local   / Citizen123!
echo.
echo   Android app on the same Wi-Fi:
echo     APK file   : android\app\build\outputs\apk\debug\app-debug.apk
echo     APK target : http://!LAN_IP!:!API_PORT!/api/v1/
echo     Rebuild for the current network with: build-lan-apk.bat
echo     On Android 17+, allow the local network permission prompt on first launch.
echo.
echo   If a phone cannot connect, allow Node.js through Windows Firewall and make sure the
echo   phone and this PC are on the same Wi-Fi network. Close the minimized EcoWaste API and
echo   EcoWaste Web windows to stop the servers.
echo ============================================================
if not defined ECOWASTE_NO_PAUSE pause
endlocal
exit /b 0

:usage
echo Usage: start.bat
echo.
echo Starts the EcoWaste API on port 5000 and the web dashboard on port 3000 for local network use.
echo The first run installs dependencies, applies migrations, seeds an empty database and builds
echo the web dashboard for the detected LAN address.
echo.
echo Optional environment variables:
echo   set LAN_IP=192.168.1.20      Override the auto-detected LAN IPv4 address
echo   set ECOWASTE_NO_BROWSER=1    Do not open the dashboard in the default browser
echo   set ECOWASTE_NO_PAUSE=1      Do not wait for a key press at the end
exit /b 0

:fail
echo.
echo Startup failed. Fix the issue above, then run start.bat again.
if not defined ECOWASTE_NO_PAUSE pause
endlocal
exit /b 1

:detect_ip
for /f "usebackq delims=" %%I in (`powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='SilentlyContinue'; $route = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' | Where-Object { $_.NextHop -ne '0.0.0.0' -and $_.InterfaceAlias -notmatch 'Loopback' } | Sort-Object RouteMetric, InterfaceMetric | Select-Object -First 1; if ($route) { $addr = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $route.InterfaceIndex | Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1; if ($addr) { Write-Output $addr.IPAddress } }"`) do set "LAN_IP=%%I"
exit /b 0

:port_open
node -e "const net=require('net');const s=net.connect({host:'127.0.0.1',port:+process.argv[1]});const done=ok=>{try{s.destroy()}catch{};process.exit(ok?0:1)};s.setTimeout(700,()=>done(false));s.once('connect',()=>done(true));s.once('error',()=>done(false));" %~1 >nul 2>nul
exit /b %errorlevel%

:wait_http
set "WAIT_URL=%~1"
set "WAIT_TRIES=%~2"
for /l %%T in (1,1,%WAIT_TRIES%) do (
  curl.exe -fsS -o NUL --max-time 2 "!WAIT_URL!" >nul 2>nul
  if not errorlevel 1 exit /b 0
  ping -n 2 127.0.0.1 >nul
)
exit /b 1
