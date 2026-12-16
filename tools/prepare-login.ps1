param(
    [Parameter(Mandatory)][string]$Source,
    [int]$MaxWidth = 1920,
    [int]$Quality = 80,
    [switch]$KeepOriginal
)

$ErrorActionPreference = "Stop"
$web = Join-Path $PSScriptRoot "..\src\Jellyfin.Plugin.Skyfin\Web"
Add-Type -AssemblyName System.Drawing

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq "image/jpeg"

function Save-Jpeg([System.Drawing.Image]$image, [int]$width, [long]$quality, [string]$path) {
    $height = [int][Math]::Round($image.Height * $width / $image.Width)
    $bmp = New-Object System.Drawing.Bitmap $width, $height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($image, 0, 0, $width, $height)
    $g.Dispose()
    $params = New-Object System.Drawing.Imaging.EncoderParameters 1
    $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $quality)
    $bmp.Save($path, $jpeg, $params)
    $bmp.Dispose()
}

$image = [System.Drawing.Image]::FromFile((Resolve-Path $Source).Path)
$target = [System.IO.Path]::GetFullPath((Join-Path $web "login.jpg"))
if ($KeepOriginal) { Copy-Item (Resolve-Path $Source).Path $target -Force }
else { Save-Jpeg $image ([Math]::Min($MaxWidth, $image.Width)) $Quality $target }

# Mini-Vorschau (32 px breit), wird als Data-URI in skyfin-theme.css eingebettet und sofort angezeigt
$preview = Join-Path $env:TEMP "skyfin-login-preview.jpg"
Save-Jpeg $image 32 60 $preview
$image.Dispose()
$dataUri = "data:image/jpeg;base64," + [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($preview))
Remove-Item $preview

$css = Join-Path $web "skyfin-theme.css"
$text = [System.IO.File]::ReadAllText($css)
$text = [regex]::Replace($text, '--skyfin-login-preview: url\("[^"]*"\);', "--skyfin-login-preview: url(`"$dataUri`");")
[System.IO.File]::WriteAllText($css, $text, (New-Object System.Text.UTF8Encoding $false))

Write-Host "Login-Bild: $target ($((Get-Item $target).Length) Bytes), Vorschau: $($dataUri.Length) Zeichen"
