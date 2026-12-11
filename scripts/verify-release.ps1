param(
  [switch]$RequireSignature
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Package = Get-Content -Raw (Join-Path $ProjectRoot 'package.json') | ConvertFrom-Json
$ConfigPath = Join-Path $ProjectRoot 'src\config.js'
$ConfigText = Get-Content -Raw $ConfigPath
$PackMatch = [regex]::Match($ConfigText, "packFileName:\s*'([^']+)'")

if (-not $PackMatch.Success) {
  throw 'Impossible de determiner le nom du modpack.'
}

$Installer = Join-Path $ProjectRoot "dist\Chroniques-RP-Launcher-Setup-$($Package.version).exe"
$Pack = Join-Path $ProjectRoot "assets\$($PackMatch.Groups[1].Value)"
$ManifestPath = Join-Path $ProjectRoot 'dist\channel.json'
$ChecksumsPath = Join-Path $ProjectRoot 'dist\SHA256SUMS.txt'

foreach ($Path in @($Installer, $Pack, $ManifestPath)) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "Fichier de publication absent : $Path"
  }
}

$Manifest = Get-Content -Raw $ManifestPath | ConvertFrom-Json
$InstallerHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Installer).Hash.ToLowerInvariant()
$PackHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Pack).Hash.ToLowerInvariant()

if ($InstallerHash -ne $Manifest.launcher.sha256.ToLowerInvariant()) {
  throw 'Le SHA-256 de l installateur ne correspond pas au manifeste.'
}

if ($PackHash -ne $Manifest.pack.sha256.ToLowerInvariant()) {
  throw 'Le SHA-256 du modpack ne correspond pas au manifeste.'
}

$Signature = Get-AuthenticodeSignature -LiteralPath $Installer
if ($RequireSignature -and $Signature.Status -ne 'Valid') {
  throw "Signature Authenticode invalide : $($Signature.Status) - $($Signature.StatusMessage)"
}

if (Test-Path -LiteralPath $ChecksumsPath) {
  $Checksums = Get-Content -Raw $ChecksumsPath
  if ($Checksums -notmatch [regex]::Escape($InstallerHash)) {
    throw 'SHA256SUMS.txt ne contient pas l empreinte de l installateur.'
  }
  if ($Checksums -notmatch [regex]::Escape($PackHash)) {
    throw 'SHA256SUMS.txt ne contient pas l empreinte du modpack.'
  }
}

Write-Host "Installateur : $InstallerHash"
Write-Host "Modpack      : $PackHash"
Write-Host "Signature    : $($Signature.Status)"
if ($Signature.SignerCertificate) {
  Write-Host "Editeur      : $($Signature.SignerCertificate.Subject)"
  Write-Host "Expiration   : $($Signature.SignerCertificate.NotAfter.ToString('u'))"
}
Write-Host 'Verification de la publication terminee avec succes.'
