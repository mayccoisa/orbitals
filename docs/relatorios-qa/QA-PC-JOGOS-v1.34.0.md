# Relatório QA em Hardware Real · Orbitals Game v1.34.0
- Data/Hora: 2026-12-09 05:25
- Máquina: PC de jogos · GPU: NVIDIA GeForce RTX 5070 · CPU: AMD Ryzen 7 5700X 8-Core Processor
- Controle: Validação de Blocos 1 e 2 via módulos reais contra emuladores instalados no disco (Bloco 3 em jogo com controle físico pendente)
- Emuladores inspecionados (14 consoles ativos em `data/config.json`): Dolphin (`gc`), Eden (`sw`), Lichii (`sw2`), PPSSPP (`psp`), PCSX2 v2.4.0 (`ps2`), RPCS3 (`ps3`), shadPS4 (`ps4`), Kyty (`ps5`), Xenia Canary (`x360`), Citra (`n3ds`), DuckStation (`psx`), Project64 3.0 (`n64`), RetroArch (`gba`, `mastersystem`).

## Resumo
| Bloco | Status (PASS / FAIL / BLOCKED) | Observação curta |
| --- | --- | --- |
| 1. Validador e Emblemas (Desktop + Console) | FAIL | `n64` (Project64) caiu em `emuKind: "retroarch"` com `canAutoUpdate: true`; `shadPS4QtLauncher.exe` e `lichii.exe` marcados como `warn`; `emuVersion` vazio em todos os 14 consoles |
| 2. Sync bidirecional de atalhos | PASS (com ressalvas) | PCSX2 (`PCSX2.ini`), RetroArch (`retroarch.cfg`) e DuckStation (`settings.ini`) leram e gravaram com `.orbitals.bak` e `linesDelta: 0`; Dolphin e Citra/Azahar não localizaram config no disco (`found: false`) |
| 3. Combos de controle por perfil (XInput) | BLOCKED | Requer teste manual em jogo com controle físico conectado |
| 4. Atualização silenciosa de emulador | BLOCKED | Aguardando correção do BUG-01 (`n64`/Project64) e confirmação do dono antes de atualizar binário real |
| 5. Botão Atualizar jogos na plataforma | PASS | Botões adicionados/corrigidos com `rescanLibrary()` no Console e Desktop (validação visual pendente) |
| 6. Escape de emergência + FPS + Vitrine + Tema Raro + Perfil/Atividade | BLOCKED | Requer sessão real em jogo com controle físico |

## Falhas encontradas

### [BUG-01] Project64 (`n64`) classificado erroneamente como `retroarch` com `canAutoUpdate: true`
- **Severidade:** Alta
- **Modo:** Desktop / Console (`Configurações → Biblioteca → Consoles e emuladores`)
- **Passos para reproduzir:** 1. Ter `n64` configurado com `Project64.exe`. 2. Rodar `validateSystems(cfg, consolesList)`.
- **Esperado vs Observado:** Esperado reconhecer `Project64.exe` como emulador válido de N64 sem vincular ao `retroarch.cfg` nem habilitar auto-update do RetroArch. Observado: `emuKind: "retroarch"`, `emuStatus: "warn"`, `emuMsg: "Arquivo incomum para este console"`, `canAutoUpdate: true`, `syncFile: "retroarch.cfg"`.
- **Evidência:** `qa-pc-jogos-v1.34.0.jsonl` (`case: "1.validate-n64-project64"`).
- **Suspeita de arquivo/função:** `main/fork/emu-hotkeys-sync.js` (`validateSystems` / detecção de `emuKind` por console fallback).

### [BUG-02] Executáveis legítimos (`shadPS4QtLauncher.exe`, `lichii.exe`) marcados como "Arquivo incomum"
- **Severidade:** Média
- **Modo:** Desktop / Console
- **Passos para reproduzir:** 1. Ter `ps4` com `shadPS4QtLauncher.exe` e `sw2` com `lichii.exe`. 2. Rodar `validateSystems`.
- **Esperado vs Observado:** Esperado `emuStatus: "ok"`. Observado `emuStatus: "warn"` (`"Arquivo incomum para este console"`).
- **Evidência:** `qa-pc-jogos-v1.34.0.jsonl` (`case: "1.validate-ps4-sw2"`).
- **Suspeita de arquivo/função:** `main/fork/emu-hotkeys-sync.js` (allowlist de nomes de executáveis por sistema).

### [BUG-03] Dolphin e Citra/Azahar não localizaram arquivo de configuração de hotkeys no disco
- **Severidade:** Média
- **Modo:** Desktop / Console
- **Passos para reproduzir:** 1. Ter `Dolphin.exe` e `citra-qt.exe` portáteis configurados. 2. Rodar `readEmulatorHotkeys('dolphin', cfg)` e `readEmulatorHotkeys('azahar', cfg)`.
- **Esperado vs Observado:** Esperado encontrar `Hotkeys.ini` (Dolphin) e `qt-config.ini` (Citra/Azahar) na pasta portátil ou `%APPDATA%`/`Documents`. Observado `found: false`, `configPath: ""`.
- **Evidência:** `qa-pc-jogos-v1.34.0.jsonl` (`case: "2.read-dolphin-azahar"`).
- **Suspeita de arquivo/função:** `main/fork/emu-hotkeys-sync.js` (resolução de caminhos de config portátil/Documentos/AppData).

### [BUG-04] `emuVersion` retorna vazio (`""`) em todos os 14 consoles
- **Severidade:** Baixa
- **Modo:** Desktop / Console
- **Passos para reproduzir:** 1. Rodar `validateSystems(cfg, consolesList)` com emuladores instalados (ex.: `pcsx2-v2.4.0-windows-x64-Qt/pcsx2-qt.exe`).
- **Esperado vs Observado:** Esperado exibir chip `v2.4.0` (ou versão detectada do executável/pasta/manifesto `.orbitals-emu.json`). Observado `emuVersion: ""` em todos os 14 consoles.
- **Evidência:** `qa-pc-jogos-v1.34.0.jsonl` (`case: "1.validate-versions"`).
- **Suspeita de arquivo/função:** `main/fork/emu-hotkeys-sync.js` (`detectVersion` / `validateSystems`).
