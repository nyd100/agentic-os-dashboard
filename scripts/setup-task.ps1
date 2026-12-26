param(
  [int]$IntervalMinutes = 15,
  [string]$TaskName = "Agentic-OS-Sync"
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbsPath = Join-Path $scriptDir "sync-silent.vbs"

if (-not (Test-Path $vbsPath)) {
  throw "Missing $vbsPath"
}

$tr = "wscript.exe `"$vbsPath`""
& schtasks.exe /Create /TN $TaskName /SC MINUTE /MO $IntervalMinutes /TR $tr /F
if ($LASTEXITCODE -ne 0) {
  throw "schtasks failed with exit code $LASTEXITCODE"
}

# Allow running on battery and catch up after sleep/reboot
try {
  $settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Set-ScheduledTask -TaskName $TaskName -Settings $settings | Out-Null
} catch {
  Write-Warning "Task created, but optional battery/catch-up settings could not be updated: $_"
}

Write-Output "Scheduled task '$TaskName' registered cleanly (runs silently every $IntervalMinutes minutes)."
