# Quick health report: node scripts\status.ps1
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'

function Line($label, $value) { "{0,-14} {1}" -f $label, $value }

$watchdog = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -like '*watchdog.ps1*' } | Select-Object -First 1
$supervisor = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -like '*supervisor.ps1*' } | Select-Object -First 1
$tunnel = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Select-Object -First 1
$listener = Get-NetTCPConnection -LocalPort 8080 -State Listen | Select-Object -First 1
$bot = if ($listener) { Get-Process -Id $listener.OwningProcess } else { $null }

$hb = Join-Path $logDir 'heartbeat.txt'
$hbAge = if (Test-Path $hb) { [int]((Get-Date) - (Get-Item $hb).LastWriteTime).TotalSeconds } else { 'none' }

Line 'watchdog' $(if ($watchdog) { "running (pid $($watchdog.ProcessId))" } else { 'DOWN' })
Line 'supervisor' $(if ($supervisor) { "running (pid $($supervisor.ProcessId))" } else { 'DOWN' })
Line 'tunnel' $(if ($tunnel) { "running (pid $($tunnel.ProcessId))" } else { 'DOWN' })
Line 'bot' $(if ($bot) { "running (pid $($bot.Id))" } else { 'DOWN' })
Line 'heartbeat' "$hbAge s ago"

$envFile = Join-Path $root '.env'
$url = (Select-String -Path $envFile -Pattern '^PUBLIC_BASE_URL=(.*)$').Matches.Groups[1].Value
Line 'public url' $url

try {
  $h = Invoke-WebRequest -Uri "$url/health" -UseBasicParsing -TimeoutSec 12
  Line 'http health' "$($h.StatusCode) $($h.Content)"
} catch {
  Line 'http health' "FAILED ($($_.Exception.Message))"
}

$botLog = Join-Path $logDir 'bot.log'
if (Test-Path $botLog) {
  $loggedIn = (Select-String -Path $botLog -Pattern 'logged in as' | Select-Object -Last 1).Line
  Line 'gateway' $(if ($loggedIn) { $loggedIn -replace '^\[discord\] ','' } else { 'no login line found' })
}

$errs = Get-Content (Join-Path $logDir 'bot.err') -Tail 3
if ($errs) { "`nlast bot errors:"; $errs | ForEach-Object { "  $_" } }
