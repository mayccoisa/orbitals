# Ensaio da migração do portátil com o app empacotado, isolado em -Root (LOCALAPPDATA e APPDATA falsos).
#   powershell -ExecutionPolicy Bypass -File scripts\ensaio-migracao\instalar.ps1 -Exe <portátil .exe> -Root <pasta temporária> [-Dados <data\ real, só leitura>]
# Pare o Orbitals antes. Config e chave da conta nunca são copiadas: nada sincroniza de verdade.
param([Parameter(Mandatory)][string]$Exe,[Parameter(Mandatory)][string]$Root,[string]$Dados)
[Console]::OutputEncoding=[Text.Encoding]::UTF8
$desk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Orbitals Game.lnk'
$tmp=$env:TEMP
# so os processos deste ensaio: a pasta do ensaio ou a copia temporaria do portatil
function Meus { @(Get-CimInstance Win32_Process | ?{ $_.Name -like 'Orbitals*' -and $_.ExecutablePath -and ($_.ExecutablePath -like "$Root*" -or $_.ExecutablePath -like "$tmp*") }) }
if((Test-Path -LiteralPath $desk) -or (Get-Process | ?{ $_.Name -like 'Orbitals*' })){ 'PARADO: há atalho do Orbitals na área de trabalho ou o app está aberto'; exit 1 }
if(-not (Test-Path -LiteralPath $Exe)){ 'PARADO: exe não existe'; exit 1 }
$P="$Root\P"; $dest="$Root\local\Programs\Orbitals Game"
New-Item -ItemType Directory -Force "$P\data","$Root\local","$Root\roaming\Microsoft\Windows\Start Menu\Programs" | Out-Null
Copy-Item -LiteralPath $Exe "$P\OrbitalsGame.exe"
[IO.File]::WriteAllText("$P\data\config.json",'{"setupDone":true,"ui":{"language":"pt"}}')
$env:LOCALAPPDATA="$Root\local"; $env:APPDATA="$Root\roaming"
function Fecha { Meus | ?{ $_.CommandLine -notmatch '--type=' } | %{ taskkill /PID $_.ProcessId 2>&1 | Out-Null }; Start-Sleep 5; Meus | %{ Stop-Process -Id $_.ProcessId -Force -EA SilentlyContinue }; Start-Sleep 1 }
function Log($d){ if(Test-Path "$d\data\boxshelf.log"){ @(Get-Content "$d\data\boxshelf.log" -Encoding UTF8) } else { @() } }
function Abre($nome,$seg){ $a=(Log $P).Count; $b=(Log $dest).Count; Start-Process "$P\OrbitalsGame.exe"; $t=Get-Date
  while(((Get-Date)-$t).TotalSeconds -lt $seg -and @(Log $dest | Select-Object -Skip $b | Select-String 'Starting').Count -eq 0){ Start-Sleep 1 }; Start-Sleep 5
  "== $nome"; Meus | ?{ $_.CommandLine -notmatch '--type=' } | %{ '   aberto: ' + $_.ExecutablePath.Replace($Root,'..').Replace($tmp,'TEMP') }
  Log $P | Select-Object -Skip $a | Select-String 'migrar' | %{ '   portatil: ' + $_.Line }
  "   instalado iniciou: $(@(Log $dest | Select-Object -Skip $b | Select-String 'Starting').Count) · contador: $(Test-Path "$dest\data\migracao-portatil-abertura.json")" }
if($Dados){ robocopy $Dados "$P\data" /E /NFL /NDL /NJH /NJS /XD Cache 'Code Cache' GPUCache Crashpad ally updater /XF config.json hub-config.json device.json updater-config.json captures-config.json console-boot.json guide-config.json session-state.json profiles.json | Out-Null }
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
