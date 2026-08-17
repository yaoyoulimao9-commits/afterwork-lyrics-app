$Host.UI.RawUI.WindowTitle = 'Afterwork English - Check AppID'
Clear-Host
Write-Host 'NetEase AppID Format Check' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Copy only the value next to AppID in the developer console.' -ForegroundColor Yellow
Write-Host 'Do not use AppSecret, PubKey, PrivateKey, or the whole browser URL.' -ForegroundColor Yellow
Write-Host ''

$appId = Read-Host 'Paste AppID'

try {
  $appId = $appId.Trim()
  $appId = $appId -replace '\s', ''
  $validFormat = $appId -match '^[0-9a-fA-F]{32}$'

  Write-Host ''
  Write-Host ("Character count: {0}" -f $appId.Length)
  Write-Host ("Expected format (32 hexadecimal characters): {0}" -f $validFormat)

  if (-not $validFormat) {
    Write-Host 'This is not a valid AppID format. Copy the AppID field again.' -ForegroundColor Red
    exit 1
  }

  Set-Clipboard -Value $appId
  Write-Host 'Format is valid. The cleaned AppID is now in your clipboard.' -ForegroundColor Green
} finally {
  $appId = $null
}
