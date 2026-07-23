$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $root "config.env"
$port = 5500

if (Test-Path $configPath) {
    $portLine = Get-Content $configPath | Where-Object { $_ -match '^\s*PORT\s*=' } | Select-Object -First 1
    if ($portLine) {
        $port = [int]($portLine -replace '^\s*PORT\s*=\s*', '').Trim()
    }
}

$listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)

if ($listeners.Count -eq 0) {
    exit 0
}

foreach ($listener in $listeners) {
    $processId = $listener.OwningProcess
    $process = Get-Process -Id $processId -ErrorAction SilentlyContinue

    if (-not $process) {
        continue
    }

    if ($process.ProcessName -eq "python" -or $process.ProcessName -eq "python3") {
        Write-Host "Cerrando instancia anterior de Yachiq AI (PID $processId)..."
        Stop-Process -Id $processId -Force
        Start-Sleep -Seconds 1
        continue
    }

    Write-Host ""
    Write-Host "ERROR: El puerto $port ya esta en uso por otro programa."
    Write-Host "Proceso: $($process.ProcessName) (PID $processId)"
    Write-Host ""
    Write-Host "Soluciones:"
    Write-Host "  1. Cierra ese programa manualmente."
    Write-Host "  2. Cambia PORT en config.env (por ejemplo PORT=8080)."
    Write-Host ""
    exit 1
}

exit 0
