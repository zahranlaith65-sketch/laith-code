# Generate PWA icons with GDI+ (System.Drawing). No third-party deps.
Add-Type -AssemblyName System.Drawing

$navy  = [System.Drawing.Color]::FromArgb(255, 15, 37, 64)
$amber = [System.Drawing.Color]::FromArgb(255, 244, 162, 89)
$teal  = [System.Drawing.Color]::FromArgb(255, 59, 176, 160)
$white = [System.Drawing.Color]::FromArgb(255, 255, 255, 255)

function New-RoundedRect($x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x,            $y,            $d, $d, 180, 90)
  $p.AddArc($x + $w - $d,  $y,            $d, $d, 270, 90)
  $p.AddArc($x + $w - $d,  $y + $h - $d,  $d, $d,   0, 90)
  $p.AddArc($x,            $y + $h - $d,  $d, $d,  90, 90)
  $p.CloseFigure()
  return $p
}

function Make-Icon($size, $path) {
  $S = [float]$size
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $bgBrush    = New-Object System.Drawing.SolidBrush($navy)
  $amberBrush = New-Object System.Drawing.SolidBrush($amber)
  $tealBrush  = New-Object System.Drawing.SolidBrush($teal)
  $navyBrush  = New-Object System.Drawing.SolidBrush($navy)
  $whiteBrush = New-Object System.Drawing.SolidBrush($white)

  # background
  $bg = New-RoundedRect 0 0 $S $S ($S * 0.235)
  $g.FillPath($bgBrush, $bg)

  # amber bubble + tail
  $aBody = New-RoundedRect ($S*0.19) ($S*0.21) ($S*0.47) ($S*0.30) ($S*0.11)
  $g.FillPath($amberBrush, $aBody)
  $aTail = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF(($S*0.30),($S*0.49))),
    (New-Object System.Drawing.PointF(($S*0.40),($S*0.49))),
    (New-Object System.Drawing.PointF(($S*0.27),($S*0.62))))
  $g.FillPolygon($amberBrush, $aTail)
  foreach ($dx in -0.10, 0.0, 0.10) {
    $r = $S * 0.028
    $g.FillEllipse($navyBrush, ($S*(0.425+$dx)-$r), ($S*0.36-$r), (2*$r), (2*$r))
  }

  # teal bubble + tail (front)
  $bBody = New-RoundedRect ($S*0.35) ($S*0.47) ($S*0.46) ($S*0.32) ($S*0.11)
  $g.FillPath($tealBrush, $bBody)
  $bTail = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF(($S*0.60),($S*0.77))),
    (New-Object System.Drawing.PointF(($S*0.70),($S*0.77))),
    (New-Object System.Drawing.PointF(($S*0.73),($S*0.90))))
  $g.FillPolygon($tealBrush, $bTail)
  foreach ($dx in -0.10, 0.0, 0.10) {
    $r = $S * 0.028
    $g.FillEllipse($whiteBrush, ($S*(0.58+$dx)-$r), ($S*0.63-$r), (2*$r), (2*$r))
  }

  $g.Dispose()
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "wrote $path"
}

$dir = $PSScriptRoot
Make-Icon 512 (Join-Path $dir 'icon-512.png')
Make-Icon 192 (Join-Path $dir 'icon-192.png')
Make-Icon 180 (Join-Path $dir 'apple-touch-icon.png')
Make-Icon 32  (Join-Path $dir 'favicon-32.png')
