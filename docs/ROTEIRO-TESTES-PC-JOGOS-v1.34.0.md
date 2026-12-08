# Roteiro de Validação em Hardware Real · Orbitals Game v1.34.0

> **Para a IA / agente rodando no PC de jogos ou ROG Ally do Maycon:**
> Este roteiro existe para validar interações reais que dependem de **emuladores instalados, ROMs/jogos reais, controle físico XInput e GPU real** (que o ambiente de desenvolvimento não possui).
> Ao finalizar, você **DEVE gerar um relatório estruturado + arquivo de log** no formato especificado na seção final, para que outra IA (sem acesso ao PC de jogos) consiga diagnosticar e corrigir qualquer falha sem precisar adivinhar nada.

---

## 0. Pré-requisitos e Coleta de Ambiente (obrigatório antes dos testes)

Registre no cabeçalho do relatório:
- Versão do Orbitals aberta (`package.json` / rodapé de Configurações): esperado `v1.34.0`.
- Dispositivo: PC de jogos ou ROG Ally (GPU, CPU, resolução/escala do Windows).
- Controle conectado (Xbox / ROG Ally embutido / DualSense / Switch Pro) e modo (XInput / HID).
- Lista de emuladores instalados neste aparelho e seus caminhos reais (ex.: RetroArch, PCSX2, Dolphin, PPSSPP, DuckStation, Azahar/Citra, Eden/Yuzu, Cemu, RPCS3).
- **Cuidados de segurança:**
  - **NUNCA** apague saves, memory cards, BIOS ou configs reais do usuário.
  - Antes de testar o bloco de **Atualização silenciosa de emulador**, confirme que existe backup ou teste primeiro em uma cópia/emulador portátil.

---

## 1. Validador de Emulador, Pasta de Jogos e Emblemas (Desktop + Console)

### 1.1 Modo Desktop (`Configurações → Biblioteca → Consoles e emuladores`)
- [ ] Conferir se cada console ativo mostra o **emblema oficial** (PS2, PSP, Switch, 3DS, etc.) sem distorção.
- [ ] Conferir se a coluna **Emulador** exibe o nome, a **versão instalada** (chip `vX.Y.Z`) e o selo de validação (`Válido · sync (PCSX2.ini)`, `Emulador válido`, `Automático`, `Arquivo incomum` ou `Executável não encontrado`).
- [ ] Conferir se a coluna **Pasta de jogos** exibe o caminho truncado + selo de validação logo abaixo (`Válida · N jogos` em verde, `Pasta sem jogos compatíveis` em amarelo ou `Pasta não encontrada` em vermelho).
- [ ] Testar caso de erro controlado: apontar uma pasta temporária vazia em um console de teste → confirmar que o selo muda para **amarelo (`Pasta sem jogos compatíveis`)** e restaurar a pasta original depois.
- [ ] Conferir que os botões **`Atualizar`**, **`Atalhos`** e **`Alterar pasta`** aparecem alinhados e sem corte em 1280×720 e 1920×1080.

### 1.2 Modo Console (`Configurações → Biblioteca → Consoles, emuladores e lojas`)
- [ ] Navegar 100% pelo controle (D-pad / analógico, `A`, `B`, `LB`, `RB`).
- [ ] Conferir que cada console aparece agrupado em sua própria seção com:
  1. Linha do Emulador (emblema + nome + versão + status `✓`/`▲`/`✕` + `Selecionar emulador`)
  2. Linha da Pasta de jogos (status `✓`/`▲`/`✕` + `Selecionar pasta`)
  3. Linha `Atalhos no controle` (`Atalhos`)
  4. Linha `Atualizar [Emulador]` (`Atualizar`)
- [ ] Conferir contraste do **emblema na linha focada** (fundo branco `#f3efe8` na linha, emblema com caixa escura `#181a22` e logo branco bem visível).

---

## 2. Sincronização Real de Atalhos com Arquivos dos Emuladores

Testar em pelo menos **2 emuladores instalados** (prioridade: **PCSX2** e **RetroArch**; se tiver, testar também Dolphin / DuckStation / Azahar / Eden):
- [ ] Abrir `Atalhos` direto pela linha do emulador nas Configurações.
- [ ] Confirmar que a modal abre **1 emulador por vez**, com o emblema correto, seletor `‹ Emulador ›` alinhado no topo, botões pílula (`Restaurar padrões`, `Fechar`) e **zero scroll** em 1280×720.
- [ ] Verificar o selo verde **`Sincronizado · <arquivo>`** (ex.: `PCSX2.ini` ou `retroarch.cfg`).
- [ ] Conferir se as teclas exibidas no canto superior direito de cada card (`F1`, `F3`, `F2`, `F4`, etc.) batem com o que **já estava configurado** dentro do arquivo real do emulador.
- [ ] Alterar uma tecla do emulador pela modal (ex.: `Salvar estado` → `F5`) e validar no disco:
  - [ ] Foi criado o backup único `<arquivo>.orbitals.bak`.
  - [ ] A chave correspondente foi atualizada no arquivo real (`SaveStateToSlot = Keyboard/F5` ou `input_save_state = "f5"`).
  - [ ] Todas as outras seções/linhas do arquivo do emulador continuam intactas.
- [ ] Clicar em **Restaurar padrões** e confirmar que voltou ao padrão tanto na tela quanto no arquivo do emulador.

---

## 3. Combos de Controle por Perfil em Jogo (XInput → Tecla do Emulador)

- [ ] No perfil principal (ex.: `Maykcoisa`), abrir `Atalhos` do **PCSX2** (ou **RetroArch**).
- [ ] Clicar em `+ Definir no controle` em **Salvar estado**, segurar **`LT + X`** no controle físico e soltar → confirmar que grava as pílulas `LT + X`.
- [ ] Clicar em `+ Definir no controle` em **Carregar estado**, segurar **`LT + Y`** no controle físico e soltar → confirmar que grava `LT + Y`.
- [ ] Clicar em `+ Definir no controle` em **Acelerar**, segurar **`LT + RB`** e soltar → confirmar que grava `LT + RB`.
- [ ] Confirmar que tentar gravar `LB + RB + View + Menu` é rejeitado (reservado à rota de emergência).
- [ ] **Teste real em jogo:** abrir um jogo no PCSX2 / RetroArch em tela cheia:
  - [ ] Pressionar **`LT + X`** → confirmar pulso leve de vibração (75 ms) e que o emulador realmente **salvou o estado** (mensagem OSD do emulador).
  - [ ] Andar alguns segundos no jogo e pressionar **`LT + Y`** → confirmar que o emulador **recarregou o estado salvo**.
  - [ ] Pressionar **`LT + RB`** → confirmar que ativou/desativou Fast-Forward.
  - [ ] Confirmar no log do Orbitals (`data/logs/`) a linha `padwatch: emulator pad chord save ...` / `load ...`.
- [ ] **Isolamento por perfil:** trocar para um segundo perfil de teste → abrir `Atalhos` do mesmo emulador → confirmar que os combos do perfil principal **não vazam** para o segundo perfil.

---

## 4. Atualização Silenciosa de Emulador ("por baixo dos panos")

- [ ] **Trava com jogo aberto:** com um emulador aberto, tentar clicar em `Atualizar` → confirmar que bloqueia com aviso claro (*"Feche o jogo atual antes de atualizar o emulador."*).
- [ ] **Trava de pasta protegida (se aplicável):** se algum emulador estiver em `C:\Program Files`, confirmar que recusa com aviso claro sobre instalação portátil.
- [ ] **Atualização real em emulador portátil** (escolher 1 emulador portátil, ex.: PPSSPP, PCSX2, Azahar ou Eden):
  - [ ] Antes de atualizar, registrar hash/lista de arquivos em `bios/`, `memcards/`, `inis/` ou `saves/` e a versão atual exibida.
  - [ ] Clicar em **`Atualizar`** nas Configurações (testar 1x no Desktop ou no Console).
  - [ ] Confirmar que baixou, verificou SHA-256, extraiu e concluiu sem abrir instaladores externos.
  - [ ] Confirmar que `.orbitals-emu.json` foi gravado com a nova versão e o chip de versão na tela atualizou.
  - [ ] **CRÍTICO:** confirmar que `bios/`, `memcards/`, `inis/`, `saves/` e configs do usuário permaneceram **100% intactos** e o jogo abre normalmente depois da atualização.

---

## 5. Botão "Atualizar jogos" dentro da Plataforma (Console + Desktop)

- [ ] **Modo Console:** entrar em Biblioteca → abrir uma plataforma de emulador (ex.: PS2 ou PSP) → confirmar presença do botão de atualizar (ícone de refresh) ao lado de `Ordenar`.
- [ ] Acionar o botão pelo controle (`A`) → confirmar animação de carregamento e atualização da lista de jogos sem quebrar o foco.
- [ ] **Modo Desktop:** entrar em Biblioteca → clicar em uma plataforma de emulador → confirmar presença do botão de atualizar no canto superior direito e testar o clique.

---

## 6. Regressão Rápida da v1.33.0 em Hardware Real

- [ ] **Rota de escape de emergência (`LB + RB + View + Menu` por 3s):** abrir um jogo em tela cheia, segurar os 4 botões por 3 segundos → confirmar vibração (450 ms), encerramento imediato do processo do jogo e retorno do foco para o Orbitals (também conferir o botão *Forçar encerramento do jogo* no Guia).
- [ ] **Contador de FPS estilo ROG Ally:** abrir o Guia em jogo e ciclar o botão de FPS (`0 → 1 → 2 → 3 → 0`) → no nível 3 (painel vertical em 3 cards), confirmar que exibe o **nome real da GPU e da CPU**, FPS, 1% low, AVG, frametime, uso, temperatura, clock e VRAM/RAM.
- [ ] **Vitrine de Plataformas:** alternar para visão Vitrine na Biblioteca do Console → confirmar tela única com ícones de jogos/horas, jogo mais jogado e mini-capas de *Últimos jogados*.
- [ ] **Temas Raros (`Aureum Rift` / `Matrix Terminal`):** ativar em `Configurações → Aparência` → confirmar que paleta, fontes e foco mudam visualmente de verdade no Console.
- [ ] **Aba Atividade e Hero do Perfil no Console:** abrir Perfil → confirmar layout limpo (botão único `Editar perfil`, sem *Em destaque agora*, KPIs proporcionais, selo `Nuvem` discreto) e abrir aba **Atividade** confirmando que as sessões carregam (sem tela vazia travada).

---

## 7. Entregáveis Obrigatórios da IA no PC de Jogos (Documento + Log)

Ao concluir o roteiro, gere **dois arquivos** para que a IA de desenvolvimento (sem acesso ao PC de jogos) possa corrigir tudo rapidamente:

### Arquivo 1 · Relatório estruturado: `docs/relatorios-qa/QA-PC-JOGOS-v1.34.0.md`
Use exatamente esta estrutura:

```markdown
# Relatório QA em Hardware Real · Orbitals Game v1.34.0
- Data/Hora: YYYY-MM-DD HH:mm
- Máquina: [PC / ROG Ally] · GPU: [...] · CPU: [...] · Resolução/Escala: [...]
- Controle: [...]
- Emuladores testados: [lista com versões antes/depois]

## Resumo
| Bloco | Status (PASS / FAIL / BLOCKED) | Observação curta |
| --- | --- | --- |
| 1. Validador e Emblemas (Desktop + Console) | | |
| 2. Sync bidirecional de atalhos | | |
| 3. Combos de controle por perfil (XInput) | | |
| 4. Atualização silenciosa de emulador | | |
| 5. Botão Atualizar jogos na plataforma | | |
| 6. Escape de emergência + FPS + Vitrine + Tema Raro + Perfil/Atividade | | |

## Falhas encontradas (uma seção por bug)
### [BUG-01] Título curto
- **Severidade:** Crítica / Alta / Média / Baixa
- **Modo:** Console / Desktop / Em jogo
- **Passos para reproduzir:** 1, 2, 3...
- **Esperado vs Observado:** ...
- **Evidência:** caminho do print e trecho exato do log
- **Suspeita de arquivo/função:** (se identificável)
```

### Arquivo 2 · Log técnico estruturado: `docs/relatorios-qa/qa-pc-jogos-v1.34.0.jsonl`
Uma linha JSON por teste executado + cópia dos erros relevantes do log do Orbitals (`data/logs/*.jsonl` ou console do Electron):

```json
{"ts":"2026-12-08T18:00:00-03:00","case":"3.pad-chord-pcsx2-load","mode":"in-game","status":"PASS","emu":"pcsx2","combo":"lt+y","key":"f3","detail":"Emulador recarregou save state e vibrou 75ms"}
{"ts":"2026-12-08T18:02:10-03:00","case":"4.emu-update-ppsspp","mode":"desktop","status":"FAIL","emu":"ppsspp","error":"mensagem exata do erro","logExcerpt":"trecho do log do app"}
```

> **Dica para o agente no PC de jogos:** se houver qualquer falha visual, salve prints em `docs/relatorios-qa/prints-v1.34.0/` e referencie os caminhos no relatório Markdown. Não deixe segredos, chaves da Steam/RA ou tokens nos logs.
