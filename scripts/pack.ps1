# Builds omnipic.zip for the Chrome Web Store (Windows): only the files the
# extension loads, with forward-slash paths (Compress-Archive on Windows
# PowerShell writes backslashes, which the store rejects).
# Run: powershell -File scripts/pack.ps1
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'omnipic.zip'
if (Test-Path $out) { Remove-Item $out }
$zip = [System.IO.Compression.ZipFile]::Open($out, 'Create')
try {
  $files = @(Get-Item (Join-Path $root 'manifest.json')) + @('icons', '_locales', 'src', 'popup', 'options' | ForEach-Object { Get-ChildItem (Join-Path $root $_) -Recurse -File })
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, 'Optimal') | Out-Null
  }
} finally { $zip.Dispose() }
Write-Output "Built $out ($($files.Count) files)"
