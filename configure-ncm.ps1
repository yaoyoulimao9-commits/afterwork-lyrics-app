$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodePath = 'C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$cliEntry = Join-Path $projectRoot 'node_modules\@music163\ncm-cli\dist\index.js'

$Host.UI.RawUI.WindowTitle = 'Afterwork English - NetEase Setup'
Clear-Host
Write-Host 'Afterwork English - NetEase Connector Setup' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Please prepare:' -ForegroundColor Yellow
Write-Host '1. The complete AppID from the developer console'
Write-Host '2. The complete PrivateKey (NOT AppSecret and NOT PubKey)'
Write-Host ''
Write-Host 'Paste credentials only into this local window. Do not send them in chat.' -ForegroundColor Green
Write-Host ''

if (-not (Test-Path -LiteralPath $nodePath)) {
  Write-Host 'Bundled Node.js was not found.' -ForegroundColor Red
  Read-Host 'Press Enter to close'
  return
}

if (-not (Test-Path -LiteralPath $cliEntry)) {
  Write-Host 'Official @music163/ncm-cli was not found. Install project dependencies first.' -ForegroundColor Red
  Read-Host 'Press Enter to close'
  return
}

Set-Location -LiteralPath $projectRoot
Write-Host 'Step 1: Complete the official configuration wizard.' -ForegroundColor Cyan
& $nodePath $cliEntry configure
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'Configuration did not finish. The connector remains disabled.' -ForegroundColor Red
  Read-Host 'Press Enter to close'
  return
}

Write-Host ''
Write-Host 'Step 2: Scan the QR code with the NetEase Cloud Music app and confirm login.' -ForegroundColor Cyan
& $nodePath $cliEntry login
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'Login did not finish. The connector remains disabled.' -ForegroundColor Red
  Read-Host 'Press Enter to close'
  return
}

Write-Host ''
Write-Host 'Configuration and login are complete. Return to Codex and say: done.' -ForegroundColor Green
Read-Host 'Press Enter to close'
