# Ensaio do instalado velho: o portátil novo atualiza, respeita o que está aberto e conserta o danificado. Isolado em -Root.
#   powershell -ExecutionPolicy Bypass -File scripts\ensaio-migracao\atualizar.ps1 -Exe <portátil .exe> -Velho <win-unpacked de versão anterior> -Root <pasta temporária>
param([Parameter(Mandatory)][string]$Exe,[Parameter(Mandatory)][string]$Velho,[Parameter(Mandatory)][string]$Root)
[Console]::OutputEncoding=[Text.Encoding]::UTF8
$desk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'Orbitals Game.lnk'
if((Test-Path -LiteralPath $desk) -or (Get-Process | ?{ $_.Name -like 'Orbitals*' })){ 'PARADO: há atalho do Orbitals na área de trabalho ou o app está aberto'; exit 1 }
if((Get-PSDrive ((Resolve-Path $env:TEMP).Drive.Name)).Free -lt 4GB){ 'PARADO: o ensaio precisa de 4 GB livres no disco do Temp'; exit 1 }
$inicio=Get-Date
# portátil encerrado à força deixa a extração (444 MB) no Temp: apaga só as deste ensaio
function LimpaTemp { Get-ChildItem $env:TEMP -Directory -Filter 'ns*.tmp' -EA SilentlyContinue | ?{ $_.CreationTime -ge $inicio -and ((Test-Path "$($_.FullName)\7z-out\Orbitals Game.exe") -or (Test-Path "$($_.FullName)\app-64.7z")) } | Remove-Item -Recurse -Force -EA SilentlyContinue }
$P="$Root\P"; New-Item -ItemType Directory -Force "$P\data","$P\BIOS","$Root\local","$Root\roaming\Microsoft\Windows\Start Menu\Programs" | Out-Null
if(-not (Test-Path -LiteralPath $Exe)){ 'PARADO: exe nao existe'; exit 1 }
Copy-Item -LiteralPath $Exe "$P\OrbitalsGame.exe"; 'b' | Set-Content "$P\BIOS\b.bin"
[IO.File]::WriteAllText("$P\data\config.json",'{"setupDone":true,"ui":{"language":"pt"}}')
$env:LOCALAPPDATA="$Root\local"; $env:APPDATA="$Root\roaming"; $dest="$Root\local\Programs\Orbitals Game"
# só os processos deste ensaio
function Meus { @(Get-CimInstance Win32_Process | ?{ $_.Name -like 'Orbitals*' -and $_.ExecutablePath -and ($_.ExecutablePath -like "$Root*" -or $_.ExecutablePath -like "$env:TEMP*") }) }
function Main { @(Meus | ?{ $_.CommandLine -notmatch '--type=' }) }
function Fecha { Main | %{ taskkill /PID $_.ProcessId 2>&1 | Out-Null }; $t=Get-Date; while((Meus) -and ((Get-Date)-$t).TotalSeconds -lt 8){Start-Sleep -Milliseconds 300}; Meus | %{ Stop-Process -Id $_.ProcessId -Force -EA SilentlyContinue }; Start-Sleep 1; LimpaTemp }
function Ver { (Get-Content "$dest\data\boxshelf.log" | Select-String 'Starting Orbitals Game (\S+)' | Select-Object -Last 1).Matches.Groups[1].Value }
function Conta { if(-not (Test-Path "$dest\data\boxshelf.log")){ return 0 }; @(Select-String -Path "$dest\data\boxshelf.log" -Pattern 'Starting' -EA SilentlyContinue).Count }
function Abre($exe,$n,$max){ $t=Get-Date; Start-Process $exe; while((Conta) -le $n -and ((Get-Date)-$t).TotalSeconds -lt $max){Start-Sleep -Milliseconds 200}; Start-Sleep 6; [math]::Round(((Get-Date)-$t).TotalSeconds-6,1) }
function PLog { Get-Content "$P\data\boxshelf.log" -Encoding UTF8 | Select-String 'migrar' | Select-Object -Last 4 | %{ '   ' + ($_.Line -replace '~.*?ensaio2','..') } }
function PoeVelho { robocopy $Velho $dest /E /NFL /NDL /NJH /NJS /XD data | Out-Null }
"1 instala: $(Abre "$P\OrbitalsGame.exe" 0 120) s, versao $(Ver), BIOS $(Test-Path "$dest\BIOS\b.bin")"; Fecha
PoeVelho
"2 instalado velho e fechado, abre portatil novo: $(Abre "$P\OrbitalsGame.exe" (Conta) 120) s, versao $(Ver)"; PLog; Fecha
PoeVelho; $null=Abre "$dest\Orbitals Game.exe" (Conta) 120; "3 instalado aberto na $(Ver)"
$n=Conta; Start-Process "$P\OrbitalsGame.exe"; Start-Sleep 14; "  janelas: $((Main).Count), versao $(Ver)"; PLog; Fecha
"  sobras: $((Get-ChildItem "$Root\local\Programs").Name -join ', ')"
$null=Abre "$P\OrbitalsGame.exe" (Conta) 120; "4 fechado de novo: versao $(Ver)"; Fecha
[IO.File]::WriteAllBytes("$dest\resources.pak",[byte[]](1..50)); Start-Process "$P\OrbitalsGame.exe"; Start-Sleep 18
'5 instalado danificado:'; Main | %{ '   ' + $_.ExecutablePath.Replace($Root,'..').Replace($env:TEMP,'TEMP') }; PLog; Fecha
if(Test-Path -LiteralPath $desk){ $t=(New-Object -ComObject WScript.Shell).CreateShortcut($desk).TargetPath; if($t -like "$Root*"){ Remove-Item -LiteralPath $desk; 'atalho do ensaio removido' } }
