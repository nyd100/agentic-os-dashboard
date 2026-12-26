param(
  [string]$DashboardUrl = ""
)

$ErrorActionPreference = "Stop"
$androidDir = $PSScriptRoot
$projectRoot = Split-Path -Parent $androidDir
$envFile = Join-Path $projectRoot ".env.local"

if (-not (Test-Path $envFile)) {
  throw "Missing .env.local — run 'npm run setup' first."
}

$envMap = @{}
foreach ($rawLine in Get-Content $envFile) {
  $line = $rawLine.Trim()
  if (-not $line -or $line.StartsWith("#")) { continue }
  $eq = $line.IndexOf("=")
  if ($eq -lt 1) { continue }
  $k = $line.Substring(0, $eq).Trim()
  $v = $line.Substring($eq + 1).Trim().Trim('"').Trim("'")
  $envMap[$k] = $v
}

$widgetToken = $envMap["WIDGET_TOKEN"]
if (-not $widgetToken) { throw "Missing WIDGET_TOKEN in .env.local" }

if (-not $DashboardUrl) {
  $DashboardUrl = $envMap["DASHBOARD_SYNC_URL"]
}
if (-not $DashboardUrl) {
  $DashboardUrl = $envMap["NEXT_PUBLIC_APP_URL"]
}
if (-not $DashboardUrl) {
  throw "Missing DASHBOARD_SYNC_URL / NEXT_PUBLIC_APP_URL in .env.local (or pass -DashboardUrl https://your-app.vercel.app)."
}
$DashboardUrl = $DashboardUrl.TrimEnd("/")

# Auto-detect Android SDK
$sdkDir = $env:ANDROID_HOME
if (-not $sdkDir -or -not (Test-Path $sdkDir)) { $sdkDir = $env:ANDROID_SDK_ROOT }
if (-not $sdkDir -or -not (Test-Path $sdkDir)) {
  $candidate = Join-Path $env:LOCALAPPDATA "Android\Sdk"
  if (Test-Path $candidate) { $sdkDir = $candidate }
}
if (-not $sdkDir -or -not (Test-Path $sdkDir)) {
  throw "Android SDK not found. Set ANDROID_HOME or install Android SDK platform-tools + platforms;android-35 + build-tools;35.0.0."
}

# Auto-detect JDK 17/21
$javaHome = $env:JAVA_HOME
if (-not $javaHome -or -not (Test-Path $javaHome)) {
  $jdkRoot = Join-Path $env:ProgramFiles "Microsoft"
  if (Test-Path $jdkRoot) {
    $found = Get-ChildItem $jdkRoot -Directory -Filter "jdk-21*" | Select-Object -First 1
    if (-not $found) { $found = Get-ChildItem $jdkRoot -Directory -Filter "jdk-17*" | Select-Object -First 1 }
    if ($found) { $javaHome = $found.FullName }
  }
}
if (-not $javaHome -or -not (Test-Path $javaHome)) {
  $jdkRoot2 = Join-Path $env:ProgramFiles "Eclipse Adoptium"
  if (Test-Path $jdkRoot2) {
    $found = Get-ChildItem $jdkRoot2 -Directory -Filter "jdk-*" | Select-Object -First 1
    if ($found) { $javaHome = $found.FullName }
  }
}
if (-not $javaHome -or -not (Test-Path $javaHome)) {
  throw "JDK 17 or 21 not found. Please set JAVA_HOME."
}

$escapedSdk = $sdkDir.Replace("\", "\\")
$localProps = @(
  "sdk.dir=$escapedSdk"
  "DASHBOARD_URL=$DashboardUrl"
  "WIDGET_API_URL=$DashboardUrl/api/widget?token=$widgetToken"
) -join "`n"
Set-Content -Path (Join-Path $androidDir "local.properties") -Value $localProps -Encoding UTF8

# Use local Gradle or download portable Gradle 8.11.1
$gradleBin = (Get-Command gradle -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source)
if (-not $gradleBin) {
  $gradleBase = Join-Path $env:LOCALAPPDATA "gradle-portable"
  $gradleBin = Join-Path $gradleBase "gradle-8.11.1\bin\gradle.bat"
  if (-not (Test-Path $gradleBin)) {
    New-Item -ItemType Directory -Force -Path $gradleBase | Out-Null
    $zip = Join-Path $env:TEMP "gradle-8.11.1-bin.zip"
    Write-Host "Downloading Gradle 8.11.1..."
    Invoke-WebRequest -Uri "https://services.gradle.org/distributions/gradle-8.11.1-bin.zip" -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $gradleBase -Force
    Remove-Item -Force $zip -ErrorAction SilentlyContinue
  }
}

$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:JAVA_HOME = $javaHome

Push-Location $androidDir
try {
  & $gradleBin assembleRelease --no-daemon
  if ($LASTEXITCODE -ne 0) { throw "Gradle build failed ($LASTEXITCODE)" }
} finally {
  Pop-Location
}

$builtApk = Join-Path $androidDir "app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $builtApk)) {
  $builtApk = Join-Path $androidDir "app\build\outputs\apk\release\app-release-unsigned.apk"
}
$outApk = Join-Path $projectRoot "AgenticOS-Android.apk"
Copy-Item -Path $builtApk -Destination $outApk -Force
$sizeMb = [Math]::Round((Get-Item $outApk).Length / 1MB, 2)
Write-Output "APK_BUILT_OK: $outApk ($sizeMb MB)"
