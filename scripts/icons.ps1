# Renders docs/logo.svg and docs/logo-small.svg (from scripts/logo.mjs) with
# headless Chrome at 512 px, then scales them down to the extension icons.
$ErrorActionPreference = "Continue"
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome not found' }
$tmp = Join-Path ([IO.Path]::GetTempPath()) "omnipic-icons"
New-Item -ItemType Directory -Force $tmp | Out-Null

function Render-Svg($name) {
  $svg = Get-Content -Raw (Join-Path $root "docs\$name.svg")
  $html = Join-Path $tmp "$name.html"
  "<!doctype html><html><body style='margin:0;background:transparent'>$svg</body></html>" | Set-Content -Encoding utf8 $html
  $png = Join-Path $tmp "$name.png"
  & $chrome --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 `
    "--user-data-dir=$tmp\profile" --window-size=512,512 "--screenshot=$png" "file:///$($html -replace '\\','/')" 2>$null | Out-Null
  for ($i = 0; $i -lt 50 -and -not (Test-Path $png); $i++) { Start-Sleep -Milliseconds 200 }
  return $png
}

function Save-Scaled($src, $size, $out) {
  $img = [Drawing.Image]::FromFile($src)
  $bmp = New-Object Drawing.Bitmap $size, $size
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  $g.DrawImage($img, 0, 0, $size, $size)
  $bmp.Save($out, [Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
}

$full = Render-Svg 'logo'
$small = Render-Svg 'logo-small'
Copy-Item $full (Join-Path $root 'docs\logo.png') -Force
Save-Scaled $small 16 (Join-Path $root 'icons\icon16.png')
Save-Scaled $small 32 (Join-Path $root 'icons\icon32.png')
Save-Scaled $full 48 (Join-Path $root 'icons\icon48.png')
Save-Scaled $full 128 (Join-Path $root 'icons\icon128.png')
Write-Output 'icons/icon16,32,48,128.png and docs/logo.png written'
