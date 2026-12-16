param(
    [Parameter(Mandatory)][string]$Source,
    [string]$Target,
    [int]$Size = 512
)

$ErrorActionPreference = "Stop"
if (-not $Target) { $Target = Join-Path $PSScriptRoot "..\src\Jellyfin.Plugin.Skyfin\Web\logo.png" }
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class LogoPrep
{
    public static Bitmap Process(string path, int size)
    {
        using (var src = new Bitmap(path))
        {
            var bmp = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(bmp)) g.DrawImage(src, 0, 0, src.Width, src.Height);

            var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
            var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            var px = new byte[data.Stride * bmp.Height];
            Marshal.Copy(data.Scan0, px, 0, px.Length);

            int minX = bmp.Width, minY = bmp.Height, maxX = -1, maxY = -1;
            for (int y = 0; y < bmp.Height; y++)
            for (int x = 0; x < bmp.Width; x++)
            {
                int i = y * data.Stride + x * 4;
                int b = px[i], gr = px[i + 1], r = px[i + 2], a = px[i + 3];
                int lo = Math.Min(r, Math.Min(gr, b));
                // Weiß -> transparent, weicher Übergang an den Kanten
                double alpha = lo >= 250 ? 0 : lo <= 200 ? 1 : (250 - lo) / 50.0;
                alpha *= a / 255.0;
                if (alpha > 0 && alpha < 1)
                {
                    // Weißanteil aus der Farbe herausrechnen
                    r = (int)Math.Max(0, Math.Min(255, (r - 255 * (1 - alpha)) / alpha));
                    gr = (int)Math.Max(0, Math.Min(255, (gr - 255 * (1 - alpha)) / alpha));
                    b = (int)Math.Max(0, Math.Min(255, (b - 255 * (1 - alpha)) / alpha));
                }
                px[i] = (byte)b; px[i + 1] = (byte)gr; px[i + 2] = (byte)r; px[i + 3] = (byte)(alpha * 255);
                if (alpha > 0.05)
                {
                    if (x < minX) minX = x; if (x > maxX) maxX = x;
                    if (y < minY) minY = y; if (y > maxY) maxY = y;
                }
            }
            Marshal.Copy(px, 0, data.Scan0, px.Length);
            bmp.UnlockBits(data);

            int w = maxX - minX + 1, h = maxY - minY + 1, side = Math.Max(w, h);
            var outBmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
            using (var g = Graphics.FromImage(outBmp))
            {
                g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                g.Clear(Color.Transparent);
                float scale = (float)size / side;
                float dw = w * scale, dh = h * scale;
                g.DrawImage(bmp, new RectangleF((size - dw) / 2, (size - dh) / 2, dw, dh),
                    new RectangleF(minX, minY, w, h), GraphicsUnit.Pixel);
            }
            bmp.Dispose();
            return outBmp;
        }
    }
}
"@

$result = [LogoPrep]::Process((Resolve-Path $Source).Path, $Size)
$full = [System.IO.Path]::GetFullPath($Target)
$result.Save($full, [System.Drawing.Imaging.ImageFormat]::Png)
$result.Dispose()
Write-Host "Logo: $full"
