# Análise de performance · o Orbitals rodando junto com os jogos

Data: 28/11/2026. Branch de trabalho: `fix/ytmusic-pausado` (análise sem mudança de código).
Pedido do dono: o app roda sempre junto com os jogos; não pode consumir recurso à toa nem ser pesado.

## Como foi medido

- App real (`electron . --windowed`) com `ORBITALS_DATA_DIR` numa pasta temporária, biblioteca vazia,
  `autoCovers`/`autoManuals` desligados. Máquina com 16 threads, CPU em 2% antes de abrir.
- CPU = tempo de CPU somado de **toda a árvore de processos** do app (main, renderer, GPU, utilitários e os
  PowerShell filhos), em janelas de 20 a 60 s, em **% de um núcleo** (100% = um núcleo inteiro ocupado).
- "Durante um jogo" foi reproduzido chamando no processo principal o mesmo que o `stepAside()` do upstream faz
  (`main.js:536`): opacidade 0, sem foco, sem mouse e `run:aside` para a página. Não foi aberto um jogo de verdade.
- A régua `scripts/perf/medir.mjs` mede boot e navegação, não o consumo parado; ela não foi usada aqui.

## Números

| Estado | Tema | CPU (% de um núcleo) | Maiores consumidores |
|---|---|---|---|
| Prateleira em foco, parada | Padrão | **116–131%** | renderer 47–65%, GPU 41–43%, PowerShell do Wii remote 20% |
| Prateleira em foco, parada | Console | **120%** | renderer 54%, GPU 41%, PowerShell do Wii remote 20% |
| Prateleira parada, animações CSS pausadas (teste A/B) | Padrão | **24%** | PowerShell do Wii remote 19%, controle 3%, main 1% |
| Idem + `backdrop-filter`/`filter` desligados | Padrão | 23% | o blur parado quase não custa |
| Durante um jogo (`stepAside`) | Console | **27%** | Wii remote 20%, controle 4%, main 2% |
| Durante um jogo (`stepAside`) | Padrão | 39% | Wii remote 20%, main 11% (trabalho de início ainda rodando), controle 4% |

Memória com a biblioteca vazia: **~930 MB a 1 GB de working set** em 12 processos (GPU ~145 MB com 384 MB
privados, renderer ~150 MB, main ~150–225 MB, 3 PowerShell de 80–106 MB cada, mais 3 `conhost`). Nada disso é
liberado enquanto o jogo roda.

JavaScript do renderer parado: **0,3% ocupado** num perfil de 8 s. O gasto da prateleira parada não é código:
é pintura e composição de quadro.

## Achados, do maior ganho ao menor

### 1. A animação infinita do halo custa ~1 núcleo com a prateleira parada (upstream)
`renderer/style.css:107`: `.sel-halo` tem `filter: blur(24px)` e `animation: breathe 3.4s infinite`. É a única
animação rodando na prateleira parada (`document.getAnimations()`: 7, 1 rodando), e ela obriga renderer e GPU a
redesenhar a 60 quadros por segundo. Pausar as animações levou a árvore de 117% para 24% no teste A/B.
Ela só pausa quando a janela perde o foco (`body.idle-bg`, `renderer/app.js:5486`), quando um jogo começa
(`body.aside`, `style.css:206`) ou com "reduzir movimento". Na TV, com a prateleira aberta e ninguém mexendo,
ela anima para sempre. Numa TV 4K o custo por quadro é maior que nesta janela de 1600×900.
**Correção possível, no fork:** pausar `.sel-halo` (e os efeitos de tema) depois de N segundos sem input, ou
quando a tela escurece (`dimCheck`), e retomar no primeiro input. Ganho medido: ~90 pontos de núcleo parado.

### 2. O helper do Wii remote gasta ~20% de um núcleo o tempo todo, mesmo sem Wiimote (upstream)
`main/wiimote.js` sobe um PowerShell com `main/wiimote.cs`. Sem controle encontrado, ele refaz `Find()`
(enumeração HID) a cada 2 s, sem desistir nunca (`wiimote.cs:174-176`). Liga em todo Windows com
`cfg.ui.wiimote !== false` (`main.js:1038`). É o maior custo **durante o jogo**: cerca de 75% do que sobra.
**Correção possível:** desligado por padrão até um DolphinBar ser visto uma vez; ou backoff (2 s → 30 s
depois de algumas falhas); ou procurar só quando o Windows avisa que um dispositivo entrou (WM_DEVICECHANGE).
Como é upstream, o mínimo para o fork é um padrão novo de config, ou um gancho `[FORK]` de 1 linha.

### 3. ~1 GB de memória preso enquanto o jogo roda
Os 3 PowerShell somam ~280 MB (Wii remote, controle, Guia do sistema) e o GPU process tem 384 MB privados.
Durante o jogo, a prateleira fica invisível mas viva. Opções a medir: unificar os helpers PowerShell num só,
ou trocá-los por um helper nativo pequeno; liberar caches do renderer no `run:aside`
(`webContents.session.clearCache`, `global.gc` não); reduzir o `--disk-cache-size`/limites de imagem
decodificada.

### 4. Pequenos custos fixos no processo principal
- `main.js:715`: o "freeze watch" acorda a cada 100 ms para sempre (10 despertares/s, custo baixo, mas contínuo).
- `main.js:722`: as métricas de memória rodam em intervalo fixo.
- `main/fork/perf-overlay.js:498`: 500 ms, só com o overlay de FPS ligado (aceitável).
- `main/fork/steam-downloads.js:400`: 1,5 s só com download ativo (aceitável).
- `main/fork/achievements.js:457`: no intervalo `pollSeconds` do jogo (aceitável).
- `main/fork/achievement-toast.js:79`: reforça o "sempre no topo" a cada 1,2 s só com o toast aberto (aceitável).

## O que não foi medido

- Biblioteca real (3000 jogos, capas e vídeos de fundo): a memória e o custo do halo podem ser maiores.
- Um jogo de verdade cobrindo a janela (a oclusão do Windows pode cortar ainda mais a pintura).
- TV 4K, overlay de FPS ligado, Discord/YouTube Music/Steam conectados, sessão longa (vazamento de memória).
- Modo Desktop e a página do Guia (`home.html`) aberta.
- Os números de boot e navegação da régua `orcamento-performance`.

## Decisões para o dono (recomendação primeiro)

1. **Halo parado:** (a) pausar animações depois de 20 s sem input e retomar no primeiro input *(recomendado)*;
   (b) pausar só quando a tela escurece; (c) deixar como está.
2. **Wii remote:** (a) desligado por padrão, com o próprio app ligando depois de ver um DolphinBar
   *(recomendado)*; (b) backoff progressivo da busca; (c) deixar ligado como hoje.
3. **Memória durante o jogo:** (a) medir de novo com a biblioteca real e um jogo aberto antes de mexer
   *(recomendado)*; (b) já atacar os 3 PowerShell agora.
4. **Régua:** (a) acrescentar ao `medir.mjs` a métrica "CPU parado em foco" e "CPU durante jogo", com teto
   *(recomendado: sugestão de teto de 10% e 5% de um núcleo)*; (b) manter a régua como está.

Ferramentas usadas (no scratchpad desta sessão, não no repositório): medida da árvore de processos por
`Get-CimInstance Win32_Process` + `TotalProcessorTime`, perfil de CPU e censo de animações pelo CDP
(`Profiler`, `document.getAnimations()`), e o `stepAside` reproduzido pelo inspetor do processo principal.
