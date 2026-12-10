# [FORK] Diagnóstico do Armoury Crate / apps que iniciam junto (só lê, não muda nada). Rodar no ROG Ally.
Write-Host '== 1. Armoury Crate na Microsoft Store' -ForegroundColor Cyan
Get-AppxPackage *Armoury* | ForEach-Object {
  $_.PackageFamilyName
  (Get-AppxPackageManifest $_).Package.Applications.Application | ForEach-Object { '   app: ' + $_.Id + ' | ' + $_.Executable }
}
Write-Host '== 2. Pastas da ASUS' -ForegroundColor Cyan
foreach ($r in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) { if (Test-Path "$r\ASUS") { Get-ChildItem "$r\ASUS" -Name | ForEach-Object { "$r\ASUS\$_" } } }
Write-Host '== 3. Processos do Armoury rodando agora' -ForegroundColor Cyan
Get-Process | Where-Object { $_.ProcessName -match 'armoury|asus' } | Select-Object -ExpandProperty ProcessName -Unique
Write-Host '== 4. Pasta de dados do Orbitals' -ForegroundColor Cyan
$p = Get-Process -Name 'Orbitals Game' -ErrorAction SilentlyContinue | Select-Object -First 1
$roots = @()
if ($p -and $p.Path) { $roots += (Split-Path $p.Path) }
$roots += "$env:LOCALAPPDATA\Programs\orbitals-game", "$env:LOCALAPPDATA\Programs\Orbitals Game"
$data = $roots | ForEach-Object { Join-Path $_ 'data' } | Where-Object { Test-Path (Join-Path $_ 'boxshelf.log') } | Select-Object -First 1
if (-not $data) { Write-Host 'data\boxshelf.log não encontrado (abra o Orbitals antes de rodar)'; return }
$data
Write-Host '== 5. Apps que iniciam junto salvos' -ForegroundColor Cyan
$cb = Join-Path $data 'console-boot.json'
if (Test-Path $cb) { $j = Get-Content $cb -Raw | ConvertFrom-Json; $j.customStartupApps | Format-List name, path, aumid, procName, enabled, startMinimized, autoKey; 'autoDetectedStartup: ' + ($j.autoDetectedStartup -join ', ') } else { 'console-boot.json não existe' }
Write-Host '== 6. Log (versão e console-boot)' -ForegroundColor Cyan
Select-String -Path (Join-Path $data 'boxshelf.log') -Pattern 'Starting|startup app|store app|custom gaming|startup-detect|Get-AppxPackage' | Select-Object -Last 25 | ForEach-Object { $_.Line }
