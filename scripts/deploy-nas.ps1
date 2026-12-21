param(
  [string]$NasShare = "\\192.168.1.200\docker\studentmart",
  [string]$ImageTag = "studentmart-api:1.0.0"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  Write-Host "1/2 Building Linux amd64 Docker image ($ImageTag)..." -ForegroundColor Cyan
  docker build --platform linux/amd64 -f backend/Dockerfile -t $ImageTag .

  $tarPath = Join-Path $NasShare "studentmart-api.tar"
  Write-Host "2/2 Exporting image directly to $tarPath..." -ForegroundColor Cyan
  docker save -o $tarPath $ImageTag

  Write-Host "`nDone! Tren Synology Container Manager:" -ForegroundColor Green
  Write-Host "  1. Image -> Action -> Import -> /docker/studentmart/studentmart-api.tar"
  Write-Host "  2. Project -> studentmart-nas -> Action -> Clean -> Build"
} finally {
  Pop-Location
}
