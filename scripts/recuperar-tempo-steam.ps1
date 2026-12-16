# Recupera no Orbitals o tempo de uma partida Steam que não foi contabilizada.
# Roda no aparelho onde o jogo foi jogado, com o Orbitals FECHADO (ele guarda o histórico na memória e regravaria por cima).
#
# Como funciona:
#  - acha a pasta de dados real do Orbitals pelo %APPDATA%\Boxshelf\installs.json (ignora pastas de teste em Temp);
#  - acha o jogo na Steam pelo nome (appmanifest_*.acf) e lê, do localconfig.vdf, o LastPlayed (início da última partida)
#    e o Playtime total da Steam;
#  - soma ao history.json do Orbitals uma sessão de LastPlayed até -Fim, com cópia de segurança antes.
# Sem -Aplicar só mostra o que faria.
#
# Uso:
#   powershell -ExecutionPolicy Bypass -File recuperar-tempo-steam.ps1 -Jogo "Drunken" -Fim "2026-12-12 17:58"
#   powershell -ExecutionPolicy Bypass -File recuperar-tempo-steam.ps1 -Jogo "Drunken" -Fim "2026-12-12 17:58" -Aplicar
# Se a Steam não tiver o LastPlayed certo, informe o início à mão com -Inicio "2026-12-12 17:10".
param(
  [Parameter(Mandatory = $true)][string]$Jogo,
  [Parameter(Mandatory = $true)][string]$Fim,
  [string]$Inicio = '',
  [string]$DataDir = '',
  [switch]$Aplicar
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue

function Get-Unix([datetime]$d) { [int64][Math]::Floor(($d.ToUniversalTime() - [datetime]'1970-01-01Z'.ToUniversalTime()).TotalSeconds) }
function Show-Local([int64]$sec) { ([datetime]'1970-01-01Z').AddSeconds($sec).ToLocalTime().ToString('dd/MM/yyyy HH:mm') }

# 1) Orbitals fechado
$abertos = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path -match 'Orbitals|Boxshelf' }
if ($abertos -and $Aplicar) { throw "Feche o Orbitals antes (processos: $(($abertos | Select-Object -ExpandProperty ProcessName -Unique) -join ', '))." }

# 2) Pasta de dados real
if (-not $DataDir) {
  $inst = Join-Path $env:APPDATA 'Boxshelf\installs.json'
  if (-not (Test-Path $inst)) { throw "Não achei $inst. Rode de novo com -DataDir apontando para a pasta de dados do Orbitals." }
  $lista = $json.DeserializeObject((Get-Content $inst -Raw -Encoding UTF8))['installs'] |
    Where-Object { $_['dataDir'] -and $_['dataDir'] -notmatch '\\Temp\\' -and (Test-Path (Join-Path $_['dataDir'] 'history.json')) } |
    Sort-Object { [int64]$_['lastRun'] } -Descending
  if (-not $lista) { throw 'Nenhuma instalação real do Orbitals com history.json. Use -DataDir.' }
  $DataDir = @($lista)[0]['dataDir']
}
$hist = Join-Path $DataDir 'history.json'
if (-not (Test-Path $hist)) { throw "Não existe $hist" }
Write-Host "Dados do Orbitals: $DataDir"

# 3) Jogo na Steam
$steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
if (-not $steam) { throw 'Steam não encontrada no registro.' }
$steam = $steam -replace '/', '\'
$libs = @("$steam\steamapps")
$lf = "$steam\steamapps\libraryfolders.vdf"
if (Test-Path $lf) { foreach ($m in [regex]::Matches((Get-Content $lf -Raw), '"path"\s+"([^"]+)"')) { $libs += ($m.Groups[1].Value -replace '\\\\', '\') + '\steamapps' } }
$achados = foreach ($l in ($libs | Select-Object -Unique)) {
  if (Test-Path $l) { Get-ChildItem $l -Filter 'appmanifest_*.acf' | ForEach-Object {
    $t = Get-Content $_.FullName -Raw
    if ($t -match '"name"\s+"([^"]+)"' -and $Matches[1] -like "*$Jogo*") { $n = $Matches[1]; if ($t -match '"appid"\s+"(\d+)"') { [pscustomobject]@{ appid = $Matches[1]; nome = $n } } }
  } }
}
$achados = @($achados | Sort-Object appid -Unique)
if ($achados.Count -ne 1) { throw "Achei $($achados.Count) jogos com '$Jogo': $(($achados | ForEach-Object { "$($_.nome) ($($_.appid))" }) -join '; '). Use um nome mais exato." }
$appid = $achados[0].appid
Write-Host "Jogo: $($achados[0].nome) (appid $appid)"

# 4) LastPlayed e Playtime da Steam (localconfig.vdf de cada conta)
$lastPlayed = 0; $playMin = 0
foreach ($cfg in Get-ChildItem "$steam\userdata\*\config\localconfig.vdf" -ErrorAction SilentlyContinue) {
  $t = Get-Content $cfg.FullName -Raw
  $i = $t.IndexOf("`"$appid`"")
  while ($i -ge 0) {
    $a = $t.IndexOf('{', $i); $depth = 0; $j = $a
    for (; $j -lt $t.Length; $j++) { if ($t[$j] -eq '{') { $depth++ } elseif ($t[$j] -eq '}') { $depth--; if ($depth -eq 0) { break } } }
    $bloco = $t.Substring($a, $j - $a + 1)
    if ($bloco -match '"LastPlayed"\s+"(\d+)"') { $lp = [int64]$Matches[1]; if ($lp -gt $lastPlayed) { $lastPlayed = $lp; if ($bloco -match '"Playtime"\s+"(\d+)"') { $playMin = [int]$Matches[1] } } }
    $i = $t.IndexOf("`"$appid`"", $j)
  }
}
if ($playMin) { Write-Host ("Steam: {0}h {1}m no total, última partida iniciada em {2}" -f [Math]::Floor($playMin / 60), ($playMin % 60), (Show-Local $lastPlayed)) }

# 5) Sessão
$fimSec = Get-Unix ([datetime]::Parse($Fim))
$iniSec = if ($Inicio) { Get-Unix ([datetime]::Parse($Inicio)) } else { $lastPlayed }
if (-not $iniSec) { throw 'A Steam não informou o início. Rode com -Inicio "AAAA-MM-DD HH:MM".' }
$len = $fimSec - $iniSec
if ($len -le 60 -or $len -gt 12 * 3600) { throw "Sessão de $([Math]::Round($len / 60)) min não parece certa ($(Show-Local $iniSec) até $(Show-Local $fimSec)). Use -Inicio." }

$h = $json.DeserializeObject((Get-Content $hist -Raw -Encoding UTF8))
$id = "steam-$appid"
$e = $h[$id]
if ($e -and $e['s']) {
  foreach ($s in $e['s']) { if ([Math]::Abs([int64]$s[0] - $iniSec) -lt 600 -and [int64]$s[1] -gt 60) { throw "O Orbitals já tem uma sessão de $([Math]::Round([int64]$s[1] / 60)) min começando em $(Show-Local ([int64]$s[0])). Nada a fazer." } }
}
$antes = if ($e -and $e['ms']) { [int64]$e['ms'] } else { 0 }
Write-Host ("Orbitals hoje: {0} min. Vou somar {1} min ({2} até {3})." -f [Math]::Round($antes / 60000), [Math]::Round($len / 60), (Show-Local $iniSec), (Show-Local $fimSec))
if (-not $Aplicar) { Write-Host 'Simulação: nada gravado. Rode de novo com -Aplicar.'; return }

if (-not $e) { $e = New-Object 'System.Collections.Generic.Dictionary[string,object]'; $e['count'] = 1; $e['ms'] = 0; $e['last'] = $iniSec * 1000; $e['first'] = $iniSec * 1000; $h[$id] = $e }
$e['ms'] = $antes + $len * 1000
if (-not $e['long'] -or [int64]$e['long'] -lt $len * 1000) { $e['long'] = $len * 1000 }
if ([int64]$e['last'] -lt $iniSec * 1000) { $e['last'] = $iniSec * 1000 }
$ss = New-Object System.Collections.ArrayList
if ($e['s']) { foreach ($s in $e['s']) { [void]$ss.Add(@([int64]$s[0], [int64]$s[1])) } }
[void]$ss.Add(@($iniSec, $len))
$e['s'] = $ss.ToArray()

$copia = "$hist.antes-recuperar-$(Get-Date -Format yyyyMMdd-HHmmss)"
Copy-Item $hist $copia
$tmp = "$hist.tmp"
[IO.File]::WriteAllText($tmp, $json.Serialize($h), (New-Object Text.UTF8Encoding($false)))
$null = $json.DeserializeObject([IO.File]::ReadAllText($tmp))
Move-Item $tmp $hist -Force
Write-Host "Pronto. Cópia de segurança: $copia"
