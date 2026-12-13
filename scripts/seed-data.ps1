if ($args.Count -ne 0) {
    Write-Host 'Usage: .\scripts\seed-data.ps1 (no arguments; uses backend/.env)'
    exit 2
}
. "$PSScriptRoot/common.ps1"

try {
    Invoke-ProjectPnpm -CommandArguments @('--filter', 'studentmart-backend', 'run', 'db:seed')
    exit 0
}
catch {
    Exit-ProjectScriptWithError $_
}
