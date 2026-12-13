Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:ProjectRoot = Split-Path -Parent $PSScriptRoot

function Invoke-ProjectPnpm {
    param([Parameter(Mandatory = $true)][string[]]$CommandArguments)

    $pnpmCommand = Get-Command pnpm.cmd -ErrorAction SilentlyContinue
    if (-not $pnpmCommand) {
        $pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
    }
    if (-not $pnpmCommand) {
        throw 'pnpm was not found. Install pnpm 10.34.3 and run pnpm install first.'
    }

    Push-Location -LiteralPath $script:ProjectRoot
    $originalPath = $env:Path
    $originalPnpmEntry = $env:STUDENTMART_PNPM_ENTRY
    try {
        $nodeCheck = 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit((major === 22 && minor >= 13) || (major === 24 && minor >= 3) || major >= 26 ? 0 : 1)'
        & node -e $nodeCheck
        if ($LASTEXITCODE -ne 0) {
            $fallbackNode = Join-Path $env:ProgramFiles 'nodejs/node.exe'
            if (-not (Test-Path -LiteralPath $fallbackNode)) {
                throw 'Node.js is unsupported. Install Node 24.3+ LTS and reopen PowerShell.'
            }
            & $fallbackNode -e $nodeCheck
            if ($LASTEXITCODE -ne 0) {
                throw 'Node.js is unsupported. Install Node 24.3+ LTS and reopen PowerShell.'
            }
            $env:Path = "$(Split-Path -Parent $fallbackNode);$originalPath"
        }

        # pnpm.cmd from nvm pins its adjacent node.exe even after PATH changes.
        $pnpmEntry = Join-Path (Split-Path -Parent $pnpmCommand.Source) 'node_modules/pnpm/bin/pnpm.cjs'
        if (Test-Path -LiteralPath $pnpmEntry) {
            $env:STUDENTMART_PNPM_ENTRY = $pnpmEntry
            $env:Path = "$(Join-Path $script:ProjectRoot 'scripts/bin');$env:Path"
            & node $pnpmEntry @CommandArguments
        }
        else {
            & $pnpmCommand.Source @CommandArguments
        }
        if ($LASTEXITCODE -ne 0) {
            $failure = New-Object System.Exception("pnpm exited with code $LASTEXITCODE.")
            $failure.Data['ExitCode'] = $LASTEXITCODE
            throw $failure
        }
    }
    finally {
        $env:Path = $originalPath
        $env:STUDENTMART_PNPM_ENTRY = $originalPnpmEntry
        Pop-Location
    }
}

function Exit-ProjectScriptWithError {
    param([Parameter(Mandatory = $true)]$Failure)
    Write-Host $Failure.Exception.Message -ForegroundColor Red
    if ($Failure.Exception.Data.Contains('ExitCode')) {
        exit ([int]$Failure.Exception.Data['ExitCode'])
    }
    exit 1
}
