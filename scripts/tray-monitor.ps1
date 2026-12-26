# Pure .NET Windows System Tray Monitor for Agentic OS Dashboard
# Zero external dependencies. Reads `.usage-cache.json` every 30s.
param(
  [string]$DashboardUrl = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$CachePath = Join-Path $ProjectRoot ".usage-cache.json"
$EnvPath = Join-Path $ProjectRoot ".env.local"

if (-not $DashboardUrl -and (Test-Path $EnvPath)) {
  $line = Get-Content $EnvPath | Where-Object { $_ -match '^NEXT_PUBLIC_APP_URL=' } | Select-Object -First 1
  if ($line) {
    $DashboardUrl = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
  }
}
if (-not $DashboardUrl) { $DashboardUrl = "http://127.0.0.1:3737" }

function New-StatusIcon([System.Drawing.Color]$Color) {
  $bmp = New-Object System.Drawing.Bitmap(16, 16)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $brush = New-Object System.Drawing.SolidBrush($Color)
  $g.FillEllipse($brush, 1, 1, 13, 13)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(200, 255, 255, 255), 1)
  $g.DrawEllipse($pen, 1, 1, 13, 13)
  $g.Dispose()
  $brush.Dispose()
  $pen.Dispose()
  $hIcon = $bmp.GetHicon()
  return [System.Drawing.Icon]::FromHandle($hIcon)
}

$IconGreen = New-StatusIcon ([System.Drawing.Color]::FromArgb(16, 185, 129))
$IconAmber = New-StatusIcon ([System.Drawing.Color]::FromArgb(245, 158, 11))
$IconRed   = New-StatusIcon ([System.Drawing.Color]::FromArgb(244, 63, 94))
$IconGray  = New-StatusIcon ([System.Drawing.Color]::FromArgb(148, 163, 184))

$Notify = New-Object System.Windows.Forms.NotifyIcon
$Notify.Icon = $IconGray
$Notify.Visible = $true
$Notify.Text = "Agentic OS — loading..."

$Menu = New-Object System.Windows.Forms.ContextMenuStrip
$OpenItem = $Menu.Items.Add("Open Dashboard")
$SyncItem = $Menu.Items.Add("Sync Now")
[void]$Menu.Items.Add("-")
$ExitItem = $Menu.Items.Add("Exit")
$Notify.ContextMenuStrip = $Menu

function Update-Tray {
  if (-not (Test-Path $CachePath)) {
    $Notify.Icon = $IconGray
    $Notify.Text = "Agentic OS: no cache"
    return
  }
  try {
    $data = Get-Content $CachePath -Raw | ConvertFrom-Json
    $parts = @()
    $peak = 0
    foreach ($prop in $data.providers.PSObject.Properties) {
      $p = $prop.Value
      if ($p.status -ne "ok") {
        $parts += "$($prop.Name):off"
        continue
      }
      $used = $null
      if ($prop.Name -eq "antigravity" -and $p.groups -and $p.groups.Count -gt 0) {
        $gem = $p.groups | Where-Object { $_.name -match 'gemini' -or $_.id -match 'gemini' } | Select-Object -First 1
        if (-not $gem) { $gem = $p.groups[0] }
        $used = $gem.fiveHour.usedPercent
      } elseif ($p.fiveHour) {
        $used = $p.fiveHour.usedPercent
      }
      if ($null -ne $used) {
        $r = [Math]::Round([double]$used)
        if ($r -gt $peak) { $peak = $r }
        $short = switch ($prop.Name) {
          "claude" { "Cl" }
          "codex" { "GPT" }
          "antigravity" { "AGY" }
          "cursor" { "Cur" }
          default { $prop.Name }
        }
        $parts += "$short $r%"
      }
    }
    if ($peak -ge 85) { $Notify.Icon = $IconRed }
    elseif ($peak -ge 65) { $Notify.Icon = $IconAmber }
    else { $Notify.Icon = $IconGreen }

    $tip = ("Agentic OS: " + ($parts -join " | "))
    if ($tip.Length -gt 63) { $tip = $tip.Substring(0, 63) }
    $Notify.Text = $tip
  } catch {
    $Notify.Icon = $IconGray
    $Notify.Text = "Agentic OS: read error"
  }
}

$OpenItem.Add_Click({ Start-Process $DashboardUrl })
$Notify.Add_DoubleClick({ Start-Process $DashboardUrl })
$SyncItem.Add_Click({
  Start-Process -FilePath "node" -ArgumentList "`"$(Join-Path $ProjectRoot 'scripts\sync.mjs')`"" -WorkingDirectory $ProjectRoot -WindowStyle Hidden
})
$ExitItem.Add_Click({
  $Notify.Visible = $false
  $Notify.Dispose()
  [System.Windows.Forms.Application]::Exit()
})

$Timer = New-Object System.Windows.Forms.Timer
$Timer.Interval = 30000
$Timer.Add_Tick({ Update-Tray })
$Timer.Start()

Update-Tray
[System.Windows.Forms.Application]::Run()
