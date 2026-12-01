# Supervisor: owns the public HTTPS tunnel + the bot process.
# Writes a heartbeat so the watchdog can tell if it is alive.
# Started detached by watchdog.ps1 (never as a child of the app that launched it).

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

# --- singleton guard -------------------------------------------------------
$mutex = New-Object System.Threading.Mutex($false, 'Global\aezaCamBotSupervisor')
if (-not $mutex.WaitOne(0)) { exit 0 }

$envFile = Join-Path $root '.env'
$cloudflared = Join-Path $root 'tools\cloudflared.exe'
$node = (Get-Command node).Source
$port = '8080'
$heartbeat = Join-Path $logDir 'heartbeat.txt'
$pidFile = Join-Path $logDir 'supervisor.pid'

Set-Content -Path $pidFile -Value $PID

# Take over from a previous instance: kill orphans it may have left behind,
# otherwise the new bot cannot bind the port and the tunnel URL doubles up.
$projTag = Split-Path $root -Leaf

# whoever is listening on our port is a leftover bot (relative paths make
# command-line matching unreliable, the port never lies)
Get-NetTCPConnection -LocalPort ([int]$port) -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object {
    $proc = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq 'node') {
      try { Stop-Process -Id $proc.Id -Force -ErrorAction Stop } catch { }
    }
  }
Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" |
  Where-Object { $_.CommandLine -like "*$projTag*" } |
  ForEach-Object {
    try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch { }
  }

function Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path (Join-Path $logDir 'supervisor.log') -Value $line
}

function Beat {
  Set-Content -Path $heartbeat -Value (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
}

function Set-BaseUrl($url) {
  $content = Get-Content $envFile -Raw
  $content = $content -replace '(?m)^PUBLIC_BASE_URL=.*', "PUBLIC_BASE_URL=$url"
  Set-Content -Path $envFile -Value $content -NoNewline
}

function Start-Bot {
  $nodeLog = Join-Path $logDir 'bot.log'
  $nodeErr = Join-Path $logDir 'bot.err'
  if ((Get-Item $nodeLog).Length -gt 5MB) { Move-Item $nodeLog "$nodeLog.old" -Force }
  return Start-Process -FilePath $node -ArgumentList @('src/index.js') -WorkingDirectory $root `
    -RedirectStandardOutput $nodeLog -RedirectStandardError $nodeErr -PassThru -WindowStyle Hidden
}

Log "supervisor starting (pid $PID)"
Beat

while ($true) {
  Beat

  # ---- tunnel ----
  $tunnelOut = Join-Path $logDir 'tunnel.err'
  $tunnel = Start-Process -FilePath $cloudflared `
    -ArgumentList @('tunnel', '--url', "http://localhost:$port", '--no-autoupdate') `
    -RedirectStandardError $tunnelOut -RedirectStandardOutput (Join-Path $logDir 'tunnel.out') `
    -PassThru -WindowStyle Hidden
  Log "tunnel pid $($tunnel.Id) starting"

  $url = $null
  for ($i = 0; $i -lt 120; $i++) {
    Start-Sleep -Milliseconds 500
    Beat
    $txt = Get-Content $tunnelOut -Raw
    $m = [regex]::Match($txt, 'https://[a-z0-9-]+\.trycloudflare\.com')
    if ($m.Success) { $url = $m.Value; break }
    if ($tunnel.HasExited) { break }
  }

  if (-not $url) {
    Log 'no tunnel url, retrying in 10s'
    Stop-Process -Id $tunnel.Id -Force
    Start-Sleep -Seconds 10
    continue
  }

  Log "tunnel url $url"
  Set-BaseUrl $url

  # ---- bot ----
  $bot = Start-Bot
  Log "bot pid $($bot.Id) starting with $url"
  $startedAt = Get-Date
  $lastWatchdogCheck = Get-Date

  while (-not $tunnel.HasExited) {
    Start-Sleep -Seconds 5
    Beat

    # keep the watchdog alive too, so neither process is a single point of failure
    if (((Get-Date) - $lastWatchdogCheck).TotalSeconds -gt 60) {
      $lastWatchdogCheck = Get-Date
      $wdBeat = Join-Path $logDir 'watchdog.heartbeat'
      $wdAge = if (Test-Path $wdBeat) { ((Get-Date) - (Get-Item $wdBeat).LastWriteTime).TotalSeconds } else { 9999 }
      if ($wdAge -gt 180) {
        $self = (Get-Process -Id $PID).Path
        $cmd = $self + ' -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $PSScriptRoot 'watchdog.ps1') + '"'
        Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd } | Out-Null
        Log 'watchdog heartbeat stale, spawned a new watchdog'
      }
    }

    if ($bot.HasExited) {
      Log "bot exited ($($bot.ExitCode)), restarting in 5s"
      Start-Sleep -Seconds 5
      $bot = Start-Bot
      $startedAt = Get-Date
      Log "bot pid $($bot.Id) restarted"
      continue
    }

    # bot process alive: verify it still answers over HTTP
    try {
      $h = Invoke-WebRequest -Uri "http://127.0.0.1:$port/health" -UseBasicParsing -TimeoutSec 8
      if ($h.StatusCode -ne 200) { throw 'bad status' }
    } catch {
      if (((Get-Date) - $startedAt).TotalSeconds -gt 45) {
        Log 'health check failed twice, restarting bot'
        Stop-Process -Id $bot.Id -Force
      }
    }
  }

  Log 'tunnel died, recycling everything'
  Stop-Process -Id $bot.Id -Force
  Stop-Process -Id $tunnel.Id -Force
  Start-Sleep -Seconds 5
}
