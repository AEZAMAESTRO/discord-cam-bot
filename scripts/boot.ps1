# Logon entry point (registry Run + Startup shortcut both call this).
# Launches the watchdog fully detached, then exits immediately.

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$watchdog = Join-Path $PSScriptRoot 'watchdog.ps1'
$cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $watchdog
Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd } | Out-Null

Add-Content -Path (Join-Path $logDir 'boot.log') -Value ("[{0}] boot launcher ran" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
