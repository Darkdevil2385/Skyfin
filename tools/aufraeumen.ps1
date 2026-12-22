# Lässt in einem Ordner nur das neueste Paket liegen; die Versionen davor kommen nach "Vorgänger", höchstens fünf.
# Noch ältere wandern in den Windows-Papierkorb. Plugin (Skyfin_<Version> als Ordner und ZIP) und App
# (Skyfin-*_<Version>.apk) zählen getrennt. Es zählt das Datum, denn die Nummern begannen einmal von vorn.
param(
    [string]$Folder = (Join-Path $PSScriptRoot "..\dist\Test"),
    [int]$Keep = 5
)

$ErrorActionPreference = "Stop"
$Folder = (Resolve-Path $Folder).Path
$older = Join-Path $Folder "Vorgänger"

# Alle Versionen eines Ordners, die neueste zuerst; Ordner und ZIP einer Version gehören zusammen.
function Get-Package([string]$Path, [string]$Pattern) {
    if (-not (Test-Path $Path)) { return }
    Get-ChildItem $Path | Where-Object { $_.Name -match $Pattern } | Group-Object { $_.Name -replace '\.(zip|apk)$', '' } |
        Sort-Object { ($_.Group.LastWriteTime | Measure-Object -Maximum).Maximum } -Descending
}

foreach ($pattern in '^Skyfin_\d+(\.\d+){1,3}(\.zip)?$', '^Skyfin-\w+_\d+(\.\d+){1,3}\.apk$') {
    foreach ($item in (Get-Package $Folder $pattern | Select-Object -Skip 1).Group) {
        $target = Join-Path $older $item.Name
        if (Test-Path $target) {
            Write-Warning "Liegt schon in Vorgänger, bleibt stehen: $($item.Name)"
            continue
        }
        New-Item -ItemType Directory -Force $older | Out-Null
        Move-Item $item.FullName $target
    }

    if (-not $IsWindows) { continue }
    Add-Type -AssemblyName Microsoft.VisualBasic
    foreach ($item in (Get-Package $older $pattern | Select-Object -Skip $Keep).Group) {
        if ($item.PSIsContainer) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin') }
        else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin') }
        Write-Host "In den Papierkorb: $($item.Name)"
    }
}
