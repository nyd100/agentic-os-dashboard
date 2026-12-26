param(
  [Parameter(Mandatory = $true)]
  [string]$ClientId,
  [Parameter(Mandatory = $true)]
  [string]$ClientSecret,
  [string]$AppUrl = ""
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $projectRoot

try {
  Write-Host "Adding GOOGLE_CLIENT_ID to Vercel (production, preview)..." -ForegroundColor Cyan
  & vercel env add GOOGLE_CLIENT_ID "production,preview" --value $ClientId.Trim() --force --yes --no-sensitive
  if ($LASTEXITCODE -ne 0) { throw "Failed to add GOOGLE_CLIENT_ID" }

  Write-Host "Adding GOOGLE_CLIENT_SECRET to Vercel (production, preview)..." -ForegroundColor Cyan
  & vercel env add GOOGLE_CLIENT_SECRET "production,preview" --value $ClientSecret.Trim() --force --yes --sensitive
  if ($LASTEXITCODE -ne 0) { throw "Failed to add GOOGLE_CLIENT_SECRET" }

  if ($AppUrl.Trim()) {
    $cleanUrl = $AppUrl.Trim().TrimEnd("/")
    Write-Host "Setting NEXT_PUBLIC_APP_URL to $cleanUrl..." -ForegroundColor Cyan
    & vercel env add NEXT_PUBLIC_APP_URL "production,preview" --value $cleanUrl --force --yes --no-sensitive
    if ($LASTEXITCODE -ne 0) { throw "Failed to add NEXT_PUBLIC_APP_URL" }
  }

  Write-Host "Verifying env vars..." -ForegroundColor Cyan
  & vercel env ls

  Write-Host "Redeploying production to Vercel..." -ForegroundColor Green
  & vercel --prod --yes
  if ($LASTEXITCODE -ne 0) { throw "Failed to redeploy to Vercel" }

  Write-Host "`nDone! Open your Vercel deployment URL and sign in with your configured ALLOWED_EMAIL Google account." -ForegroundColor Green
} finally {
  Pop-Location
}
