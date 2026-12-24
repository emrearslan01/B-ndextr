# Draws the slogan below the gallery in Segoe Script Bold as SVG outlines (Windows only: the font
# comes with Windows and may not be put on a website as a file, a drawing of the words may).
# After changing 'hero.lead' in packages/shared/src/content.ts: change the texts here, give the files a
# new number (assets are cached for a year), update Home.astro, then run
#   powershell -ExecutionPolicy Bypass -File scripts/draw-lead.ps1
Add-Type -AssemblyName PresentationCore, WindowsBase
$texts = [ordered]@{
  'lead-en-1a' = 'Bindex is all you need...'; 'lead-en-1b' = 'Trust the journey !'
  'lead-tr-1a' = 'İhtiyacın olan tek şey Bindex...'; 'lead-tr-1b' = 'Yolculuğa güven !'
}
$inv = [Globalization.CultureInfo]::InvariantCulture
$face = New-Object Windows.Media.Typeface((New-Object Windows.Media.FontFamily 'Segoe Script'), [Windows.FontStyles]::Normal, [Windows.FontWeights]::Bold, [Windows.FontStretches]::Normal)
$dir = Join-Path $PSScriptRoot '..\apps\web\public\assets\img'
foreach ($name in $texts.Keys) {
  $line = New-Object Windows.Media.FormattedText($texts[$name], $inv, [Windows.FlowDirection]::LeftToRight, $face, 100, [Windows.Media.Brushes]::Black, 1.0)
  $path = [Windows.Media.PathGeometry]::CreateFromGeometry($line.BuildGeometry((New-Object Windows.Point 0, 0)))
  $x = [Math]::Floor($path.Bounds.X) - 2; $w = [Math]::Ceiling($path.Bounds.Width) + 5
  $d = [regex]::Replace($path.ToString($inv).Substring(2), '-?\d+(\.\d+)?(E-?\d+)?', { param($m) [Math]::Round([double]::Parse($m.Value, $inv), 1).ToString($inv) })
  $svg = "<svg xmlns=`"http://www.w3.org/2000/svg`" viewBox=`"$x 8 $w 134`" width=`"$w`" height=`"134`"><path fill-rule=`"nonzero`" d=`"$d`"/></svg>"
  [IO.File]::WriteAllText((Join-Path $dir "$name.svg"), $svg)
  "$name $w x 134, $([Math]::Round($svg.Length / 1kb)) KB"
}
