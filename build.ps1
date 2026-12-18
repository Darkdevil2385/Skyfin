param(
    [string]$Version = "1.0.4.12",
    [string]$TargetAbi = "12.1.0.0",
    # Auf Englisch: Der Text erscheint im Plugin-Katalog und im Release auf GitHub.
    [string]$Changelog = "Skyfin $Version",
    # Adresse, unter der dieses Verzeichnis öffentlich liegt. Wer das Projekt abspaltet, trägt hier seine eigene ein.
    [string]$RepoUrl = "https://raw.githubusercontent.com/Darkdevil2385/Skyfin/main",
    # Testpaket: nur die ZIP in dist\Test, ohne Eintrag im Plugin-Katalog.
    [switch]$Test
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$project = Join-Path $root "src\Jellyfin.Plugin.Skyfin\Jellyfin.Plugin.Skyfin.csproj"
$dist = Join-Path $root ($Test ? "dist\Test" : "dist")
$out = Join-Path $dist "Skyfin_$Version"

if (Test-Path $out) { Remove-Item $out -Recurse -Force }

# Im dist-Ordner liegt immer nur die aktuelle Version, ältere wandern nach "Vorgänger".
$older = Join-Path $dist "Vorgänger"
Get-ChildItem $dist -Filter "Skyfin_*" -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notin @("Skyfin_$Version", "Skyfin_$Version.zip") } |
    ForEach-Object {
        New-Item -ItemType Directory -Force $older | Out-Null
        Move-Item $_.FullName (Join-Path $older $_.Name) -Force
    }
dotnet publish $project -c Release -o (Join-Path $root "dist\publish") /p:AssemblyVersion=$Version /p:FileVersion=$Version
if ($LASTEXITCODE -ne 0) { throw "Build fehlgeschlagen" }

New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $root "dist\publish\Jellyfin.Plugin.Skyfin.dll") $out
Copy-Item (Join-Path $root "assets\plugin.png") $out
Copy-Item (Join-Path $root "LICENSE") (Join-Path $out "LICENSE.txt")
Copy-Item (Join-Path $root "LICENSES\GPL-2.0.txt") (Join-Path $out "LICENSE-Theme.txt")
Copy-Item (Join-Path $root "LICENSES\hls.js.txt") (Join-Path $out "LICENSE-hls.js.txt")

$meta = [ordered]@{
    category    = "General"
    changelog   = ""
    description = "New web interface for Jellyfin: home screen with hero slider, movie and series pages, customizable look. Available in English and German."
    guid        = "5f6c2a3e-8b1d-4c7a-9e2f-3a6b7c8d9e01"
    name        = "Skyfin"
    overview    = "Customizable web interface for Jellyfin"
    owner       = "Darkdevil2385"
    targetAbi   = $TargetAbi
    timestamp   = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    version     = $Version
    status      = "Active"
    autoUpdate  = $false
    imagePath   = "plugin.png"
    assemblies  = @("Jellyfin.Plugin.Skyfin.dll")
}
$meta | ConvertTo-Json | Set-Content (Join-Path $out "meta.json") -Encoding UTF8

$zip = Join-Path $dist "Skyfin_$Version.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $out "*") -DestinationPath $zip
Remove-Item (Join-Path $root "dist\publish") -Recurse -Force

if ($Test) {
    Write-Host "Testpaket: $zip"
    return
}

# --- Plugin-Verzeichnis -----------------------------------------------------------------------
# manifest.json und der Ordner "plugin" werden mit eingecheckt. Jellyfin liest das Manifest direkt von GitHub
# (Dashboard -> Plugins -> Repositories) und lädt von dort die ZIP-Datei.
$RepoUrl = $RepoUrl.TrimEnd("/")
$packages = Join-Path $root "plugin"
New-Item -ItemType Directory -Force $packages | Out-Null
Copy-Item $zip $packages -Force

$entry = [ordered]@{
    version    = $Version
    changelog  = $Changelog
    targetAbi  = $TargetAbi
    sourceUrl  = "$RepoUrl/plugin/Skyfin_$Version.zip"
    checksum   = (Get-FileHash $zip -Algorithm MD5).Hash.ToLowerInvariant()
    timestamp  = $meta.timestamp
}
# Ältere Versionen bleiben im Manifest, solange ihre ZIP noch im Ordner liegt.
$versions = @($entry)
$manifestPath = Join-Path $root "manifest.json"
if (Test-Path $manifestPath) {
    $previous = Get-Content $manifestPath -Raw | ConvertFrom-Json
    foreach ($old in @($previous[0].versions)) {
        if ($old.version -ne $Version -and (Test-Path (Join-Path $packages "Skyfin_$($old.version).zip"))) {
            # ConvertFrom-Json macht aus der Zeitangabe ein Datum
            if ($old.timestamp -is [datetime]) { $old.timestamp = $old.timestamp.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ") }
            $versions += $old
        }
    }
}
$manifest = @([ordered]@{
    guid        = $meta.guid
    name        = $meta.name
    description = $meta.description
    overview    = $meta.overview
    owner       = $meta.owner
    category    = $meta.category
    imageUrl    = "$RepoUrl/assets/plugin.png"
    versions    = $versions
})
[IO.File]::WriteAllText($manifestPath, (ConvertTo-Json -InputObject $manifest -Depth 6) + "`n")

Write-Host "Fertig:   $out"
Write-Host "ZIP:      $zip"
Write-Host "Manifest: $RepoUrl/manifest.json"
