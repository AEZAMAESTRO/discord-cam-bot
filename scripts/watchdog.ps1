# Watchdog: keeps supervisor.ps1 alive. Runs detached and never exits.
# If the supervisor heartbeat goes stale (crash, killed with its parent, OOM...)
# it starts a fresh one.

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$mutex = New-Object System.Threading.Mutex($false, 'Global\aezaCamBotWatchdog')
if (-not $mutex.WaitOne(0)) { exit 0 }

$heartbeat = Join-Path $logDir 'heartbeat.txt'
$selfBeat = Join-Path $logDir 'watchdog.heartbeat'
$watchdogLog = Join-Path $logDir 'watchdog.log'
$supervisor = Join-Path $PSScriptRoot 'supervisor.ps1'

function Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path $watchdogLog -Value $line
}

function Start-Supervisor {
  # Win32_Process.Create detaches the child from this process tree and from any
  # job object the launcher belonged to, so it survives the app that started us.
  $cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}"' -f $supervisor
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd }
  Log "started supervisor via WMI: pid $($r.ProcessId) rc=$($r.ReturnValue)"
}

Log 'watchdog starting'

while ($true) {
  Set-Content -Path $selfBeat -Value (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
  $stale = $true
  if (Test-Path $heartbeat) {
    $last = (Get-Item $heartbeat).LastWriteTime
    $stale = ((Get-Date) - $last).TotalSeconds -gt 120
  }
  if ($stale) {
    Log 'heartbeat stale/missing - starting supervisor'
    Start-Supervisor
    Start-Sleep -Seconds 30
  }
  Start-Sleep -Seconds 30
}
