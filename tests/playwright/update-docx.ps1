param(
    [Parameter(Mandatory)] [string] $InputDocx,
    [Parameter(Mandatory)] [string] $ResultsJson,
    [Parameter(Mandatory)] [string] $OutputDocx
)

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
Copy-Item -LiteralPath $InputDocx -Destination $OutputDocx -Force

$results = Get-Content -Raw -LiteralPath $ResultsJson | ConvertFrom-Json
$byId = @{}
foreach ($result in $results) { $byId[$result.id] = $result }

$zip = [IO.Compression.ZipFile]::Open($OutputDocx, [IO.Compression.ZipArchiveMode]::Update)
try {
    $entry = $zip.GetEntry('word/document.xml')
    $reader = [IO.StreamReader]::new($entry.Open())
    try { [xml] $xml = $reader.ReadToEnd() } finally { $reader.Dispose() }

    $ns = [Xml.XmlNamespaceManager]::new($xml.NameTable)
    $ns.AddNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main')

    foreach ($row in $xml.SelectNodes('//w:tr', $ns)) {
        $cells = $row.SelectNodes('./w:tc', $ns)
        if ($cells.Count -lt 7) { continue }

        $id = (($cells[1].SelectNodes('.//w:t', $ns) | ForEach-Object { $_.InnerText }) -join '').Trim()
        if (-not $byId.ContainsKey($id)) { continue }

        $currentActual = (($cells[5].SelectNodes('.//w:t', $ns) | ForEach-Object { $_.InnerText }) -join '').Trim()
        if ($currentActual -ne '(belum diuji)') { continue }

        $result = $byId[$id]
        foreach ($update in @(
            @{ Cell = $cells[5]; Text = [string] $result.actual },
            @{ Cell = $cells[6]; Text = $(if ($result.valid) { '[x] Pass  [ ] Fail' } else { '[ ] Pass  [x] Fail' }) }
        )) {
            $textNodes = $update.Cell.SelectNodes('.//w:t', $ns)
            if ($textNodes.Count -eq 0) { throw "Sel kosong untuk $id" }
            $textNodes[0].InnerText = $update.Text
            for ($i = 1; $i -lt $textNodes.Count; $i++) { $textNodes[$i].InnerText = '' }
        }
    }

    $entry.Delete()
    $newEntry = $zip.CreateEntry('word/document.xml')
    $writer = [IO.StreamWriter]::new($newEntry.Open(), [Text.UTF8Encoding]::new($false))
    try { $xml.Save($writer) } finally { $writer.Dispose() }
} finally {
    $zip.Dispose()
}
