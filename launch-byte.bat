@echo off
setlocal EnableExtensions

title Byte Launcher
cd /d "%~dp0"

set "BYTE_PORT=3000"
set "BYTE_URL=http://localhost:%BYTE_PORT%"

echo.
echo   ==========================================
echo     BYTE  //  STANDALONE DESKTOP LAUNCHER
echo   ==========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found on your PATH.
  echo         Please install Node.js 18+ from https://nodejs.org and try again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] First-time setup: installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

rem Check if Byte is already listening on port 3000
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri '%BYTE_URL%' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -ge 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
  echo [INFO] Byte server is already running at %BYTE_URL%.
) else (
  echo [INFO] Starting local Byte server ^(server.ts^)...
  set "PORT=%BYTE_PORT%"
  start "Byte Server" /min npm run dev

  echo [INFO] Waiting for %BYTE_URL% to come online...
  powershell -NoProfile -Command ^
    "$deadline = (Get-Date).AddSeconds(35);" ^
    "while ((Get-Date) -lt $deadline) {" ^
    "  try {" ^
    "    $r = Invoke-WebRequest -Uri '%BYTE_URL%' -UseBasicParsing -TimeoutSec 2;" ^
    "    if ($r.StatusCode -ge 200) { exit 0 }" ^
    "  } catch {}" ^
    "  Start-Sleep -Milliseconds 500" ^
    "}" ^
    "exit 1"
  if errorlevel 1 (
    echo [WARN] Server took longer than expected to respond. Opening window anyway...
  )
)

rem Locate Chrome or Edge for a clean chromeless desktop app window
set "BROWSER_EXE="

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  set "BROWSER_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  set "BROWSER_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
) else if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
  set "BROWSER_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"
) else if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  set "BROWSER_EXE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  set "BROWSER_EXE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%LocalAppData%\Microsoft\Edge\Application\msedge.exe" (
  set "BROWSER_EXE=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
)

if not defined BROWSER_EXE (
  for /f "delims=" %%I in ('where chrome 2^>nul') do if not defined BROWSER_EXE set "BROWSER_EXE=%%I"
)
if not defined BROWSER_EXE (
  for /f "delims=" %%I in ('where msedge 2^>nul') do if not defined BROWSER_EXE set "BROWSER_EXE=%%I"
)

if defined BROWSER_EXE (
  echo [INFO] Opening Byte in standalone app window...
  start "" "%BROWSER_EXE%" --app=%BYTE_URL% --window-size=1280,820 --new-window
) else (
  echo [INFO] Chrome/Edge not found. Opening Byte in your default browser...
  start "" "%BYTE_URL%"
)

echo [DONE] Byte is live at %BYTE_URL%. Close the minimized "Byte Server" window to stop it.
timeout /t 3 >nul
exit /b 0
