$ErrorActionPreference = 'Stop'

$node = Join-Path $env:ProgramFiles 'nodejs\node.exe'
$npmCli = Join-Path $env:ProgramFiles 'nodejs\node_modules\npm\bin\npm-cli.js'

if (-not (Test-Path $node) -or -not (Test-Path $npmCli)) {
  throw 'Node.js with its bundled npm CLI was not found under Program Files. Install a current Node.js release (22.12+).'
}

foreach ($project in @('frontend/nightowl', 'frontend/admin', 'frontend/rider-panel')) {
  Write-Host "Installing $project dependencies..."
  & $node $npmCli install --prefix $project
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
