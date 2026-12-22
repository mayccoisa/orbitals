# Ensaio da migração do portátil com o app empacotado, isolado em -Root (LOCALAPPDATA e APPDATA falsos).
#   powershell -ExecutionPolicy Bypass -File scripts\ensaio-migracao\instalar.ps1 -Exe <portátil .exe> -Root <pasta temporária> [-Dados <data\ real, só leitura>]
# Pare o Orbitals antes. Config e chave da conta nunca são copiadas: nada sincroniza de verdade. A pasta de mods também não: o registro dela aponta para os jogos reais.
param([Parameter(Mandatory)][string]$Exe,[Parameter(Mandatory)][string]$Root,[string]$Dados)
[Console]::OutputEncoding=[Text.Encoding]::UTF8
$desk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Orbitals Game.lnk'
$tmp=$env:TEMP
# so os processos deste ensaio: a pasta do ensaio ou a copia temporaria do portatil
function Meus { @(Get-CimInstance Win32_Process | ?{ $_.Name -like 'Orbitals*' -and $_.ExecutablePath -and ($_.ExecutablePath -like "$Root*" -or $_.ExecutablePath -like "$tmp*") }) }
if((Test-Path -LiteralPath $desk) -or (Get-Process | ?{ $_.Name -like 'Orbitals*' })){ 'PARADO: há atalho do Orbitals na área de trabalho ou o app está aberto'; exit 1 }
if(-not (Test-Path -LiteralPath $Exe)){ 'PARADO: exe não existe'; exit 1 }
if((Get-PSDrive ((Resolve-Path $env:TEMP).Drive.Name)).Free -lt 4GB){ 'PARADO: o ensaio precisa de 4 GB livres no disco do Temp'; exit 1 }
$inicio=Get-Date
# portátil encerrado à força deixa a extração (444 MB) no Temp: apaga só as deste ensaio
function LimpaTemp { Get-ChildItem $tmp -Directory -Filter 'ns*.tmp' -EA SilentlyContinue | ?{ $_.CreationTime -ge $inicio -and ((Test-Path "$($_.FullName)\7z-out\Orbitals Game.exe") -or (Test-Path "$($_.FullName)\app-64.7z")) } | Remove-Item -Recurse -Force -EA SilentlyContinue }
$P="$Root\P"; $dest="$Root\local\Programs\Orbitals Game"
New-Item -ItemType Directory -Force "$P\data","$Root\local","$Root\roaming\Microsoft\Windows\Start Menu\Programs" | Out-Null
Copy-Item -LiteralPath $Exe "$P\OrbitalsGame.exe"
[IO.File]::WriteAllText("$P\data\config.json",'{"setupDone":true,"ui":{"language":"pt"}}')
$env:LOCALAPPDATA="$Root\local"; $env:APPDATA="$Root\roaming"
function Fecha { Meus | ?{ $_.CommandLine -notmatch '--type=' } | %{ taskkill /PID $_.ProcessId 2>&1 | Out-Null }; Start-Sleep 5; Meus | %{ Stop-Process -Id $_.ProcessId -Force -EA SilentlyContinue }; Start-Sleep 1; LimpaTemp }
function Log($d){ if(Test-Path "$d\data\boxshelf.log"){ @(Get-Content "$d\data\boxshelf.log" -Encoding UTF8) } else { @() } }
# na 1ª vez o log do portátil vai junto na cópia: os "Starting" dele não contam como abertura do instalado
function Aberturas { @(Log $dest | Select-String 'Starting').Count }
function Abre($nome,$seg){ $a=(Log $P).Count; $novo=-not (Test-Path "$dest\data\boxshelf.log"); $b=Aberturas;
  function Novas { $n=Aberturas; if($novo -and $n){ $n-@(Log $P | Select-String 'Starting').Count } else { $n-$b } }
  Start-Process "$P\OrbitalsGame.exe"; $t=Get-Date
  while(((Get-Date)-$t).TotalSeconds -lt $seg -and (Novas) -le 0){ Start-Sleep 1 }; Start-Sleep 5
  "== $nome"; Meus | ?{ $_.CommandLine -notmatch '--type=' } | %{ '   aberto: ' + $_.ExecutablePath.Replace($Root,'..').Replace($tmp,'TEMP') }
  Log $P | Select-Object -Skip $a | Select-String 'migrar' | %{ '   portatil: ' + $_.Line }
  "   instalado iniciou: $(Novas) · contador: $(Test-Path "$dest\data\migracao-portatil-abertura.json")" }
if($Dados){ robocopy $Dados "$P\data" /E /NFL /NDL /NJH /NJS /XD Cache 'Code Cache' GPUCache Crashpad ally updater mods-staging /XF config.json hub-config.json device.json updater-config.json captures-config.json console-boot.json guide-config.json session-state.json profiles.json | Out-Null }
"dados do ensaio: $([int]((Get-ChildItem "$P\data" -Recurse -File | Measure-Object Length -Sum).Sum/1MB)) MB"
Abre 'A instala' 120; Fecha
Abre 'B só redireciona' 90; Fecha
Rename-Item "$dest\icudtl.dat" 'icudtl.fora'
Abre 'C instalado fecha com erro, dados moram nele' 90; Fecha
Rename-Item "$dest\icudtl.fora" 'icudtl.dat'
Abre 'D instalado consertado' 90; Fecha
"cookies no instalado: $(Test-Path "$dest\data\Network\Cookies")"
"sobras: $((Get-ChildItem "$Root\local\Programs").Name -join ', ')"
if(Test-Path -LiteralPath $desk){ $t=(New-Object -ComObject WScript.Shell).CreateShortcut($desk).TargetPath; if($t -like "$Root*"){ Remove-Item -LiteralPath $desk; 'atalho do ensaio removido' } }
