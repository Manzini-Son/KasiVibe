$ErrorActionPreference = 'Stop'

$sourceExe = Join-Path $PSScriptRoot 'kasivibe-slint.exe'
if (-not (Test-Path -LiteralPath $sourceExe -PathType Leaf)) {
    throw "KasiVibe-Slint executable not found: $sourceExe"
}

$installDirectory = Join-Path $env:LOCALAPPDATA 'Programs\KasiVibe-Slint'
$installedExe = Join-Path $installDirectory 'kasivibe-slint.exe'
New-Item -ItemType Directory -Force -Path $installDirectory | Out-Null
Copy-Item -LiteralPath $sourceExe -Destination $installedExe -Force

$protocolKey = 'HKCU:\Software\Classes\kasivibe'
$commandKey = Join-Path $protocolKey 'shell\open\command'
New-Item -Path $protocolKey -Force | Out-Null
Set-Item -Path $protocolKey -Value 'URL:KasiVibe-Slint Protocol'
New-ItemProperty -Path $protocolKey -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
New-Item -Path $commandKey -Force | Out-Null
Set-Item -Path $commandKey -Value ('"{0}" "%1"' -f $installedExe)

Write-Output "Installed KasiVibe-Slint at $installedExe and registered kasivibe:// for this user."
