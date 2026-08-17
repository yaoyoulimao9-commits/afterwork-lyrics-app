$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue

if ($nodeCommand) {
  $nodePath = $nodeCommand.Source
} else {
  $bundledNode = 'C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
  if (-not (Test-Path -LiteralPath $bundledNode)) {
    throw '没有找到 Node.js 22+。请先安装 Node.js，或在 Codex 内运行本项目。'
  }
  $nodePath = $bundledNode
}

Set-Location -LiteralPath $projectRoot
& $nodePath '.\server.js'
