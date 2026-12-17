Add-Type -AssemblyName System.Drawing

$W = 1260
$H = 1000
$outPath = Join-Path (Get-Location) "gridlock-blitz-cover.png"

$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

function C([int]$a, [int]$r, [int]$gr, [int]$b) {
    return [System.Drawing.Color]::FromArgb($a, $r, $gr, $b)
}

$colVoid      = C 255 11 13 18
$colPlate     = C 255 21 25 34
$colBone      = C 255 239 236 228
$colBoneMuted = C 255 158 153 143
$colVermilion = C 255 242 100 25
$colVermBright= C 255 255 146 84
$colBaltic    = C 255 78 168 222
$colBaltBright= C 255 139 206 247
$colBrass     = C 255 230 175 46
$colNeutral   = C 255 125 122 114

# 1. Rich Basalt Table Background with Radial Lighting
$g.Clear($colVoid)
$bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$bgPath.AddEllipse(-220, 80, $W + 440, $H + 260)
$pgb = New-Object System.Drawing.Drawing2D.PathGradientBrush($bgPath)
$pgb.CenterPoint = New-Object System.Drawing.PointF(630, 610)
$pgb.CenterColor = C 255 26 31 42
$pgb.SurroundColors = @($colVoid)
$g.FillRectangle($pgb, 0, 0, $W, $H)

# 2. Precision Survey Grid & Crosshairs
$gridPen = New-Object System.Drawing.Pen((C 10 239 236 228), 1)
for ($x = 60; $x -lt $W; $x += 60) { $g.DrawLine($gridPen, $x, 0, $x, $H) }
for ($y = 60; $y -lt $H; $y += 60) { $g.DrawLine($gridPen, 0, $y, $W, $y) }

$crossPen = New-Object System.Drawing.Pen((C 26 239 236 228), 1)
for ($x = 180; $x -lt $W; $x += 180) {
    for ($y = 180; $y -lt $H; $y += 180) {
        $g.DrawLine($crossPen, $x - 5, $y, $x + 5, $y)
        $g.DrawLine($crossPen, $x, $y - 5, $x, $y + 5)
    }
}

# Node definitions for the cover battle composition
$nodes = @(
    @{ Id=0; X=195;  Y=635; R=56; Owner="P1"; Arch="HQ";       Units=64; Cap=120; Segs=20; Tag="CORE" },
    @{ Id=1; X=395;  Y=465; R=45; Owner="P1"; Arch="RELAY";    Units=34; Cap=70;  Segs=14; Tag="RELAY +45%" },
    @{ Id=2; X=415;  Y=795; R=48; Owner="P1"; Arch="FORGE";    Units=52; Cap=85;  Segs=14; Tag="FORGE +25%" },
    @{ Id=3; X=630;  Y=625; R=52; Owner="P2"; Arch="FORTRESS"; Units=38; Cap=110; Segs=16; Tag="BASTION 1.45x" },
    @{ Id=4; X=845;  Y=455; R=48; Owner="P2"; Arch="FORGE";    Units=41; Cap=85;  Segs=14; Tag="FORGE" },
    @{ Id=5; X=860;  Y=795; R=44; Owner="NEUTRAL"; Arch="OUTPOST"; Units=18; Cap=65; Segs=14; Tag="OUTPOST" },
    @{ Id=6; X=1065; Y=620; R=56; Owner="P2"; Arch="HQ";       Units=58; Cap=120; Segs=20; Tag="CORE" }
)

$lanes = @(
    @(0, 1), @(0, 2), @(1, 2),
    @(1, 3), @(2, 3), @(1, 4), @(2, 5),
    @(3, 4), @(3, 5), @(4, 6), @(5, 6), @(3, 6)
)

# 3. Topographic Isoline Contours & Territory Auras
$topoPen = New-Object System.Drawing.Pen((C 14 239 236 228), 1.2)
foreach ($n in $nodes) {
    foreach ($mult in @(1.8, 2.55, 3.4)) {
        $rad = [float]($n.R * $mult)
        $g.DrawEllipse($topoPen, [float]($n.X - $rad), [float]($n.Y - $rad), [float]($rad * 2), [float]($rad * 2))
    }

    if ($n.Owner -ne "NEUTRAL") {
        $auraR = [float]($n.R * 2.9)
        $ap = New-Object System.Drawing.Drawing2D.GraphicsPath
        $ap.AddEllipse([float]($n.X - $auraR), [float]($n.Y - $auraR), [float]($auraR * 2), [float]($auraR * 2))
        $ab = New-Object System.Drawing.Drawing2D.PathGradientBrush($ap)
        if ($n.Owner -eq "P1") {
            $ab.CenterColor = C 36 242 100 25
            $perimPen = New-Object System.Drawing.Pen((C 72 242 100 25), 1.5)
        } else {
            $ab.CenterColor = C 36 78 168 222
            $perimPen = New-Object System.Drawing.Pen((C 72 78 168 222), 1.5)
        }
        $ab.SurroundColors = @((C 0 0 0 0))
        $g.FillEllipse($ab, [float]($n.X - $auraR), [float]($n.Y - $auraR), [float]($auraR * 2), [float]($auraR * 2))

        $perimPen.DashPattern = @(5.0, 7.0)
        $pr = [float]($n.R * 2.0)
        $g.DrawEllipse($perimPen, [float]($n.X - $pr), [float]($n.Y - $pr), [float]($pr * 2), [float]($pr * 2))
    }
}

# 4. Physical Railway-Tie Transit Conduits
$trenchPen = New-Object System.Drawing.Pen((C 225 8 10 14), 12)
foreach ($pair in $lanes) {
    $a = $nodes[$pair[0]]
    $b = $nodes[$pair[1]]
    $dx = [double]($b.X - $a.X)
    $dy = [double]($b.Y - $a.Y)
    $len = [Math]::Sqrt($dx*$dx + $dy*$dy)
    $ux = $dx / $len
    $uy = $dy / $len
    $px = -$uy
    $py = $ux

    $g.DrawLine($trenchPen, [float]$a.X, [float]$a.Y, [float]$b.X, [float]$b.Y)

    $same = ($a.Owner -ne "NEUTRAL") -and ($a.Owner -eq $b.Owner)
    $contested = ($a.Owner -ne "NEUTRAL") -and ($b.Owner -ne "NEUTRAL") -and ($a.Owner -ne $b.Owner)

    $tiePen = New-Object System.Drawing.Pen((C ($(if ($same) { 42 } else { 22 })) 239 236 228), 1.4)
    for ($d = 62; $d -lt ($len - 62); $d += 18) {
        $tx = $a.X + $ux * $d
        $ty = $a.Y + $uy * $d
        $g.DrawLine($tiePen, [float]($tx - $px * 6), [float]($ty - $py * 6), [float]($tx + $px * 6), [float]($ty + $py * 6))
    }

    if ($contested) {
        $lgb = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            (New-Object System.Drawing.PointF($a.X, $a.Y)),
            (New-Object System.Drawing.PointF($b.X, $b.Y)),
            (C 180 242 100 25),
            (C 180 78 168 222)
        )
        $railPen = New-Object System.Drawing.Pen($lgb, 3.6)
        $g.DrawLine($railPen, [float]$a.X, [float]$a.Y, [float]$b.X, [float]$b.Y)
    } elseif ($same) {
        $rc = if ($a.Owner -eq "P1") { C 175 242 100 25 } else { C 175 78 168 222 }
        $railPen = New-Object System.Drawing.Pen($rc, 3.6)
        $g.DrawLine($railPen, [float]$a.X, [float]$a.Y, [float]$b.X, [float]$b.Y)
    } else {
        $railPen = New-Object System.Drawing.Pen((C 55 184 179 168), 2.2)
        $g.DrawLine($railPen, [float]$a.X, [float]$a.Y, [float]$b.X, [float]$b.Y)
    }
}

# Dashed golden assault targeting vector from Relay(1) & Forge(2) -> Bastion(3)
$assaultPen = New-Object System.Drawing.Pen($colBrass, 3.5)
$assaultPen.DashPattern = @(4.0, 2.5)
$g.DrawLine($assaultPen, 395, 465, 575, 588)
$g.DrawLine($assaultPen, 415, 795, 578, 666)

# Helper: Polygon points
function Get-Poly([float]$cx, [float]$cy, [int]$sides, [float]$rad, [double]$rot) {
    $pts = New-Object System.Drawing.PointF[] $sides
    for ($i = 0; $i -lt $sides; $i++) {
        $ang = $rot + ($i * [Math]::PI * 2.0 / $sides)
        $pts[$i] = New-Object System.Drawing.PointF(
            [float]($cx + [Math]::Cos($ang) * $rad),
            [float]($cy + [Math]::Sin($ang) * $rad)
        )
    }
    return $pts
}

# Helper: Draw Armored Squadron Spearhead
function Draw-Squadron([float]$x, [float]$y, [double]$ang, [string]$owner, [int]$count, [bool]$isSurge) {
    $cMain = if ($owner -eq "P1") { $colVermilion } else { $colBaltic }
    $cBri  = if ($isSurge) { $colBrass } elseif ($owner -eq "P1") { $colVermBright } else { $colBaltBright }

    # Wake trail
    $tailX = [float]($x - [Math]::Cos($ang) * 44)
    $tailY = [float]($y - [Math]::Sin($ang) * 44)
    $tGrad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.PointF($tailX, $tailY)),
        (New-Object System.Drawing.PointF($x, $y)),
        (C 0 0 0 0),
        $cBri
    )
    $tPen = New-Object System.Drawing.Pen($tGrad, 7)
    $g.DrawLine($tPen, $tailX, $tailY, $x, $y)

    # Escort drones
    $dBrush = New-Object System.Drawing.SolidBrush($cBri)
    $perp = $ang + [Math]::PI * 0.5
    foreach ($w in @(1, 2, 3)) {
        foreach ($side in @(-1, 1)) {
            $dx = [float]($x - [Math]::Cos($ang) * ($w * 10) + [Math]::Cos($perp) * ($w * 7) * $side)
            $dy = [float]($y - [Math]::Sin($ang) * ($w * 10) + [Math]::Sin($perp) * ($w * 7) * $side)
            $g.FillEllipse($dBrush, $dx - 3.2, $dy - 3.2, 6.4, 6.4)
        }
    }

    # Spearhead chevron
    $sz = 15.0
    $p0 = New-Object System.Drawing.PointF([float]($x + [Math]::Cos($ang)*$sz), [float]($y + [Math]::Sin($ang)*$sz))
    $p1 = New-Object System.Drawing.PointF([float]($x + [Math]::Cos($ang + 2.45)*$sz*0.95), [float]($y + [Math]::Sin($ang + 2.45)*$sz*0.95))
    $p2 = New-Object System.Drawing.PointF([float]($x - [Math]::Cos($ang)*$sz*0.35), [float]($y - [Math]::Sin($ang)*$sz*0.35))
    $p3 = New-Object System.Drawing.PointF([float]($x + [Math]::Cos($ang - 2.45)*$sz*0.95), [float]($y + [Math]::Sin($ang - 2.45)*$sz*0.95))
    $chev = @($p0, $p1, $p2, $p3)

    $headBrush = New-Object System.Drawing.SolidBrush($(if ($isSurge) { $colBone } else { $cBri }))
    $headPen = New-Object System.Drawing.Pen($colVoid, 2.2)
    $g.FillPolygon($headBrush, $chev)
    $g.DrawPolygon($headPen, $chev)

    # Pennant counter box
    $fontBadge = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Bold)
    $txt = "$count"
    $tw = $g.MeasureString($txt, $fontBadge).Width + 12
    $bx = $x - $tw * 0.5
    $by = $y - 36
    $g.FillRectangle((New-Object System.Drawing.SolidBrush((C 240 12 14 19))), $bx, $by, $tw, 22)
    $g.DrawRectangle((New-Object System.Drawing.Pen($cMain, 1.8)), $bx, $by, $tw, 22)
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($txt, $fontBadge, (New-Object System.Drawing.SolidBrush($colBone)), (New-Object System.Drawing.RectangleF($bx, $by, $tw, 22)), $sf)
}

# Draw mid-lane squadrons & dramatic clash shockwave!
Draw-Squadron 484 526 ([Math]::Atan2(625-465, 630-395)) "P1" 32 $true
Draw-Squadron 532 706 ([Math]::Atan2(625-795, 630-415)) "P1" 26 $false
Draw-Squadron 766 516 ([Math]::Atan2(625-455, 630-845)) "P2" 24 $false
Draw-Squadron 875 622 ([Math]::Atan2(625-620, 630-1065)) "P2" 29 $false

# Shockwave rings around contested central Bastion
$g.DrawEllipse((New-Object System.Drawing.Pen((C 150 230 175 46), 3.0)), [float](630 - 82), [float](625 - 82), 164.0, 164.0)
$g.DrawEllipse((New-Object System.Drawing.Pen((C 85 242 100 25), 2.0)), [float](630 - 108), [float](625 - 108), 216.0, 216.0)

# 5. Sculpted Industrial Nodes
$sfCenter = New-Object System.Drawing.StringFormat
$sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
$sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
$fontTag = New-Object System.Drawing.Font("Consolas", 10.5, [System.Drawing.FontStyle]::Bold)

foreach ($n in $nodes) {
    $cx = [float]$n.X
    $cy = [float]$n.Y
    $r  = [float]$n.R

    if ($n.Owner -eq "P1") {
        $cPri = $colVermilion; $cBri = $colVermBright; $cDark = C 255 33 18 10; $cCase = C 255 48 25 14
    } elseif ($n.Owner -eq "P2") {
        $cPri = $colBaltic; $cBri = $colBaltBright; $cDark = C 255 14 29 42; $cCase = C 255 20 42 60
    } else {
        $cPri = $colNeutral; $cBri = $colBoneMuted; $cDark = C 255 21 23 28; $cCase = C 255 31 35 43
    }

    # Drop shadow
    $g.FillEllipse((New-Object System.Drawing.SolidBrush((C 160 0 0 0))), [float]($cx - $r*1.06), [float]($cy - $r*1.06 + 9), [float]($r*2.12), [float]($r*2.12))

    # Outer silhouette by archetype
    $caseBrush = New-Object System.Drawing.SolidBrush($cCase)
    if ($n.Arch -eq "HQ") {
        $oct = Get-Poly $cx $cy 8 ($r * 1.08) ([Math]::PI / 8.0)
        $g.FillPolygon($caseBrush, $oct)
        $g.DrawPolygon((New-Object System.Drawing.Pen($cPri, 3.2)), $oct)
        $arcPen = New-Object System.Drawing.Pen($colBrass, 2.2)
        $g.DrawArc($arcPen, $cx - $r*1.18, $cy - $r*1.18, $r*2.36, $r*2.36, -35, 60)
        $g.DrawArc($arcPen, $cx - $r*1.18, $cy - $r*1.18, $r*2.36, $r*2.36, 145, 60)
    } elseif ($n.Arch -eq "FORTRESS") {
        $g.FillEllipse($caseBrush, $cx - $r, $cy - $r, $r*2, $r*2)
        $shPen = New-Object System.Drawing.Pen($cPri, 7.0)
        for ($q = 0; $q -lt 4; $q++) {
            $g.DrawArc($shPen, $cx - $r*1.07, $cy - $r*1.07, $r*2.14, $r*2.14, [float]($q*90 + 12), 66.0)
        }
    } elseif ($n.Arch -eq "FORGE") {
        $hex = Get-Poly $cx $cy 6 ($r * 1.09) 0.0
        $g.FillPolygon($caseBrush, $hex)
        $g.DrawPolygon((New-Object System.Drawing.Pen($colBrass, 3.2)), $hex)
    } elseif ($n.Arch -eq "RELAY") {
        $dia = Get-Poly $cx $cy 4 ($r * 1.16) 0.0
        $g.FillPolygon($caseBrush, $dia)
        $g.DrawPolygon((New-Object System.Drawing.Pen($cPri, 3.0)), $dia)
    } else {
        $g.FillEllipse($caseBrush, $cx - $r, $cy - $r, $r*2, $r*2)
        $g.DrawEllipse((New-Object System.Drawing.Pen($cPri, 2.5)), $cx - $r, $cy - $r, $r*2, $r*2)
    }

    # Inner dark plate
    $ir = $r * 0.81
    $g.FillEllipse((New-Object System.Drawing.SolidBrush($cDark)), $cx - $ir, $cy - $ir, $ir*2, $ir*2)

    # Segmented capacity ring
    $segs = [int]$n.Segs
    $lit = [int][Math]::Round(($n.Units / [double]$n.Cap) * $segs)
    $sr = $r * 0.84
    $stepDeg = 360.0 / $segs
    for ($s = 0; $s -lt $segs; $s++) {
        $isLit = $s -lt $lit
        $sPen = New-Object System.Drawing.Pen($(if ($isLit) { $cPri } else { C 32 239 236 228 }), $(if ($isLit) { 4.4 } else { 2.8 }))
        $g.DrawArc($sPen, $cx - $sr, $cy - $sr, $sr*2, $sr*2, [float](-90 + $s*$stepDeg + 2.5), [float]($stepDeg - 5.0))
    }

    # Bold garrison number
    $fontNum = New-Object System.Drawing.Font("Arial Narrow", [float]([Math]::Round($r * 0.56)), [System.Drawing.FontStyle]::Bold)
    $g.DrawString("$($n.Units)", $fontNum, (New-Object System.Drawing.SolidBrush($colBone)), ([System.Drawing.RectangleF]::new($cx - $r, $cy - $r, $r*2, $r*2)), $sfCenter)

    # Stamped nameplate below node
    $tw = $g.MeasureString($n.Tag, $fontTag).Width + 14
    $tx = $cx - $tw * 0.5
    $ty = $cy + $r + 12
    $g.FillRectangle((New-Object System.Drawing.SolidBrush((C 225 11 13 18))), $tx, $ty, $tw, 20)
    $g.FillRectangle((New-Object System.Drawing.SolidBrush($cPri)), $tx, $ty, 3.5, 20)
    $g.DrawString($n.Tag, $fontTag, (New-Object System.Drawing.SolidBrush($cBri)), ([System.Drawing.RectangleF]::new($tx + 3, $ty, $tw - 3, 20)), $sfCenter)
}

# Combat Preview Stamp above Central Bastion
$stampTxt = "CAPTURE  ·  58 vs 55 ARMOR"
$fontStamp = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Bold)
$sw = $g.MeasureString($stampTxt, $fontStamp).Width + 24
$sx = 630 - $sw * 0.5
$sy = 625 - 52 - 68
$g.FillRectangle((New-Object System.Drawing.SolidBrush((C 242 12 14 19))), $sx, $sy, $sw, 28)
$g.DrawRectangle((New-Object System.Drawing.Pen((C 120 230 175 46), 1.4)), $sx, $sy, $sw, 28)
$g.FillRectangle((New-Object System.Drawing.SolidBrush($colBrass)), $sx, $sy, 5, 28)
$g.DrawString($stampTxt, $fontStamp, (New-Object System.Drawing.SolidBrush($colBone)), ([System.Drawing.RectangleF]::new($sx + 4, $sy, $sw - 4, 28)), $sfCenter)

# 6. Top Poster Header & Editorial Typography
$headerGrad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.PointF(0, 0)),
    (New-Object System.Drawing.PointF(0, 340)),
    (C 235 11 13 18),
    (C 0 11 13 18)
)
$g.FillRectangle($headerGrad, 0, 0, $W, 340)

# Outer Architectural Frame & Corner Registration Brackets
$g.DrawRectangle((New-Object System.Drawing.Pen((C 42 239 236 228), 1.5)), 26, 26, $W - 52, $H - 52)
$cPen = New-Object System.Drawing.Pen($colVermilion, 3.5)
$g.DrawLines($cPen, [System.Drawing.PointF[]]@( ([System.Drawing.PointF]::new(26, 54)), ([System.Drawing.PointF]::new(26, 26)), ([System.Drawing.PointF]::new(54, 26)) ))
$g.DrawLines($cPen, [System.Drawing.PointF[]]@( ([System.Drawing.PointF]::new($W-54, 26)), ([System.Drawing.PointF]::new($W-26, 26)), ([System.Drawing.PointF]::new($W-26, 54)) ))
$bPen = New-Object System.Drawing.Pen($colBaltic, 3.5)
$g.DrawLines($bPen, [System.Drawing.PointF[]]@( ([System.Drawing.PointF]::new(26, $H-54)), ([System.Drawing.PointF]::new(26, $H-26)), ([System.Drawing.PointF]::new(54, $H-26)) ))
$g.DrawLines($bPen, [System.Drawing.PointF[]]@( ([System.Drawing.PointF]::new($W-54, $H-26)), ([System.Drawing.PointF]::new($W-26, $H-26)), ([System.Drawing.PointF]::new($W-26, $H-54)) ))

# Eyebrow stamp
$g.FillRectangle((New-Object System.Drawing.SolidBrush($colVermilion)), 64, 68, 12, 12)
$fontEye = New-Object System.Drawing.Font("Consolas", 14, [System.Drawing.FontStyle]::Bold)
$g.DrawString("90-SECOND TACTICAL REAL-TIME NODE CONQUEST", $fontEye, (New-Object System.Drawing.SolidBrush($colVermBright)), 86, 63)

# Monumental Title: GRIDLOCK BLITZ
$fontHero = New-Object System.Drawing.Font("Impact", 94, [System.Drawing.FontStyle]::Regular)
$g.DrawString("GRIDLOCK", $fontHero, (New-Object System.Drawing.SolidBrush((C 180 0 0 0))), 58, 96)
$g.DrawString("GRIDLOCK", $fontHero, (New-Object System.Drawing.SolidBrush($colBone)), 54, 90)

$gw = $g.MeasureString("GRIDLOCK", $fontHero).Width
$g.DrawString("BLITZ", $fontHero, (New-Object System.Drawing.SolidBrush((C 180 0 0 0))), [float](58 + $gw - 22), 96)
$g.DrawString("BLITZ", $fontHero, (New-Object System.Drawing.SolidBrush($colVermilion)), [float](54 + $gw - 22), 90)

# Diagonal Hazard Stripe Rule
$hazClip = $g.Clip
$g.SetClip((New-Object System.Drawing.RectangleF(64, 244, 620, 8)))
$hazPen = New-Object System.Drawing.Pen($colVermilion, 6)
for ($hx = 50; $hx -lt 710; $hx += 16) {
    $g.DrawLine($hazPen, $hx, 256, $hx + 12, 240)
}
$g.Clip = $hazClip

# Hardware Feature Chips
$chips = @("5 NODE ARCHETYPES", "1V1 ROOM CODES", "OVERDRIVE x1.75")
$chipX = 64.0
$fontChip = New-Object System.Drawing.Font("Consolas", 11.5, [System.Drawing.FontStyle]::Bold)
foreach ($ch in $chips) {
    $cw = $g.MeasureString($ch, $fontChip).Width + 22
    $g.FillRectangle((New-Object System.Drawing.SolidBrush((C 210 22 26 35))), $chipX, 268, $cw, 28)
    $g.DrawRectangle((New-Object System.Drawing.Pen((C 70 239 236 228), 1.2)), $chipX, 268, $cw, 28)
    $g.FillRectangle((New-Object System.Drawing.SolidBrush($colBrass)), $chipX, 268, 3.5, 28)
    $g.DrawString($ch, $fontChip, (New-Object System.Drawing.SolidBrush($colBone)), ([System.Drawing.RectangleF]::new($chipX + 4, 268, $cw - 4, 28)), $sfCenter)
    $chipX += $cw + 12
}

$bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
Write-Host "Saved cover image: $outPath"
