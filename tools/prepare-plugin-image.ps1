param(
    [string]$Source,
    [string]$Target,
    [int]$Width = 960,
    [int]$Height = 540,
    [double]$LogoShare = 0.6
)

# Erzeugt das Kachelbild für die Jellyfin-Plugin-Übersicht: Querformat mit dunklem Hintergrund,
# das Logo mittig mit Rand, damit es beim Zuschneiden der Kachel nie angeschnitten wird.
$ErrorActionPreference = "Stop"
if (-not $Source) { $Source = Join-Path $PSScriptRoot "..\src\Jellyfin.Plugin.Skyfin\Web\logo.png" }
if (-not $Target) { $Target = Join-Path $PSScriptRoot "..\assets\plugin.png" }
Add-Type -AssemblyName System.Drawing

$logo = [System.Drawing.Bitmap]::new((Resolve-Path $Source).Path)
$bmp = [System.Drawing.Bitmap]::new($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = "AntiAlias"
$g.InterpolationMode = "HighQualityBicubic"
$g.PixelOffsetMode = "HighQuality"

$rect = [System.Drawing.Rectangle]::new(0, 0, $Width, $Height)
$back = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect,
    [System.Drawing.Color]::FromArgb(255, 30, 24, 46),
    [System.Drawing.Color]::FromArgb(255, 13, 11, 19), 55.0)
$g.FillRectangle($back, $rect)

# Weicher Lichtschein hinter dem Logo.
$glowSize = [int]($Height * 1.25)
$glowRect = [System.Drawing.Rectangle]::new([int](($Width - $glowSize) / 2), [int](($Height - $glowSize) / 2), $glowSize, $glowSize)
$path = [System.Drawing.Drawing2D.GraphicsPath]::new()
$path.AddEllipse($glowRect)
$glow = [System.Drawing.Drawing2D.PathGradientBrush]::new($path)
$glow.CenterColor = [System.Drawing.Color]::FromArgb(70, 116, 60, 248)
$glow.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 116, 60, 248))
$g.FillEllipse($glow, $glowRect)

$size = [int]($Height * $LogoShare)
$g.DrawImage($logo, [int](($Width - $size) / 2), [int](($Height - $size) / 2), $size, $size)

New-Item -ItemType Directory -Force (Split-Path $Target) | Out-Null
$bmp.Save($Target, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose(); $logo.Dispose()
Write-Host "Kachelbild: $Target"
