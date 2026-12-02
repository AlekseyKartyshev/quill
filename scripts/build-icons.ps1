# Render the supplied SVG paths without changing their shape. Requires Windows .NET.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$projectRoot = Split-Path $PSScriptRoot -Parent
$svg = [xml](Get-Content -LiteralPath (Join-Path $projectRoot 'public/quill.svg') -Raw)
$culture = [Globalization.CultureInfo]::InvariantCulture
$shape = New-Object Drawing.Drawing2D.GraphicsPath
foreach ($node in $svg.svg.g.path) {
    $tokens = [regex]::Matches($node.d, '[MCZ]|-?\d+(?:\.\d+)?')
    $index = 0
    $pointX = 0.0
    $pointY = 0.0
    while ($index -lt $tokens.Count) {
        $command = $tokens[$index++].Value
        switch ($command) {
            'M' {
                $pointX = [double]::Parse($tokens[$index++].Value, $culture)
                $pointY = [double]::Parse($tokens[$index++].Value, $culture)
                $shape.StartFigure()
            }
            'C' {
                $coords = @()
                for ($i = 0; $i -lt 6; $i++) { $coords += [single]::Parse($tokens[$index++].Value, $culture) }
                $shape.AddBezier([single]$pointX, [single]$pointY, $coords[0], $coords[1], $coords[2], $coords[3], $coords[4], $coords[5])
                $pointX = $coords[4]; $pointY = $coords[5]
            }
            'Z' { $shape.CloseFigure() }
            default { throw "Unsupported SVG command: $command" }
        }
    }
}
# Center the original viewBox in a square with transparent breathing room.
$scale = [single](864.0 / 776.0)
$offsetX = [single]((1024 - 608 * $scale) / 2 - 538 * $scale)
$offsetY = [single](80 - 386 * $scale)
$matrix = New-Object Drawing.Drawing2D.Matrix($scale, 0, 0, $scale, $offsetX, $offsetY)
$shape.Transform($matrix)
$master = New-Object Drawing.Bitmap(1024, 1024)
$graphics = [Drawing.Graphics]::FromImage($master)
$graphics.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$brush = New-Object Drawing.SolidBrush([Drawing.ColorTranslator]::FromHtml($svg.svg.g.fill))
$graphics.FillPath($brush, $shape)
$graphics.Dispose(); $brush.Dispose(); $shape.Dispose(); $matrix.Dispose()
$images = @{}
foreach ($size in @(16, 24, 32, 48, 64, 128, 256, 512, 1024)) {
    $bitmap = New-Object Drawing.Bitmap($size, $size)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.DrawImage($master, 0, 0, $size, $size)
    $stream = New-Object IO.MemoryStream
    $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
    $images[$size] = $stream.ToArray()
    $graphics.Dispose(); $bitmap.Dispose(); $stream.Dispose()
}
$master.Dispose()
[IO.File]::WriteAllBytes((Join-Path $projectRoot 'assets/quill.png'), $images[256])
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$stream = New-Object IO.MemoryStream
$writer = New-Object IO.BinaryWriter($stream)
$writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
foreach ($size in $sizes) {
    $dimension = if ($size -eq 256) { 0 } else { $size }
    $writer.Write([byte]$dimension); $writer.Write([byte]$dimension)
    $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([uint16]1); $writer.Write([uint16]32)
    $writer.Write([uint32]$images[$size].Length); $writer.Write([uint32]$offset)
    $offset += $images[$size].Length
}
foreach ($size in $sizes) { $writer.Write([byte[]]$images[$size]) }
[IO.File]::WriteAllBytes((Join-Path $projectRoot 'assets/quill.ico'), $stream.ToArray())
$writer.Dispose(); $stream.Dispose()
function Write-BigEndian($writer, [uint32]$number) {
    $bytes = [BitConverter]::GetBytes($number)
    [Array]::Reverse($bytes)
    $writer.Write($bytes)
}
$stream = New-Object IO.MemoryStream
$writer = New-Object IO.BinaryWriter($stream)
$writer.Write([Text.Encoding]::ASCII.GetBytes('icns'))
Write-BigEndian $writer (8 + 24 + $images[256].Length + $images[512].Length + $images[1024].Length)
foreach ($entry in @(@('ic08', 256), @('ic09', 512), @('ic10', 1024))) {
    $writer.Write([Text.Encoding]::ASCII.GetBytes($entry[0]))
    Write-BigEndian $writer (8 + $images[$entry[1]].Length)
    $writer.Write([byte[]]$images[$entry[1]])
}
[IO.File]::WriteAllBytes((Join-Path $projectRoot 'assets/quill.icns'), $stream.ToArray())
$writer.Dispose(); $stream.Dispose()
Write-Output 'Generated assets/quill.png, assets/quill.ico, assets/quill.icns'
