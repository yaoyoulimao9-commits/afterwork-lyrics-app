$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$secretDirectory = Join-Path $projectRoot '.secrets'
$keyPath = Join-Path $secretDirectory 'netease-private-key.pem'

$Host.UI.RawUI.WindowTitle = 'Afterwork English - Save Private Key'
Clear-Host
Write-Host 'Local Private Key Setup' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Copy the complete PrivateKey from the NetEase developer console.' -ForegroundColor Yellow
Write-Host 'Paste it below. The input will stay hidden.' -ForegroundColor Green
Write-Host 'Do NOT paste AppSecret or PubKey.' -ForegroundColor Yellow
Write-Host ''

$secureValue = Read-Host 'PrivateKey' -AsSecureString
$secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)

try {
  $rawKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer).Trim()
  if ([string]::IsNullOrWhiteSpace($rawKey)) {
    throw 'No key was entered.'
  }

  if ($rawKey -match '^-----BEGIN [A-Z ]+PRIVATE KEY-----') {
    $pemKey = $rawKey
  } else {
    $keyBody = $rawKey -replace '\s', ''
    if ($keyBody.Length -lt 1000 -or $keyBody -notmatch '^MII') {
      throw 'The value does not look like a complete PKCS8 private key.'
    }
    $wrappedBody = ([regex]::Matches($keyBody, '.{1,64}') | ForEach-Object { $_.Value }) -join "`n"
    $pemKey = "-----BEGIN PRIVATE KEY-----`n$wrappedBody`n-----END PRIVATE KEY-----`n"
  }

  New-Item -ItemType Directory -Path $secretDirectory -Force | Out-Null
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [IO.File]::WriteAllText($keyPath, $pemKey, $utf8NoBom)

  $currentIdentity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls.exe $keyPath '/inheritance:r' '/grant:r' "$currentIdentity`:(R,W)" | Out-Null
  Set-Clipboard -Value $keyPath

  Write-Host ''
  Write-Host 'Private key saved locally. The file path is now in your clipboard:' -ForegroundColor Green
  Write-Host $keyPath -ForegroundColor Cyan
  Write-Host ''
  Write-Host 'The private key itself has been removed from the clipboard.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
} finally {
  if ($secretPointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
  }
  $rawKey = $null
  $pemKey = $null
  $secureValue = $null
}
