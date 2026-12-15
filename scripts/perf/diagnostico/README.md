# Diagnóstico do boot

Ferramentas de investigação, fora da régua (`medir.mjs`). Servem para achar a causa de uma métrica que estourou.

| Arquivo | O que faz |
|---|---|
| `rodar.mjs <repo> <saida> <main\|trace> <rodadas>` | Sobe o app com a mesma semente da régua. `main` grava a sonda do processo principal; `trace` grava o trace de inicialização do renderer com o amostrador da V8. |
| `sonda-perfil.cjs` | Carregada com `-r`: custo de cada require, marcos (main.js, ready, janelas, did-finish-load), travadas acima de 50 ms e perfil de CPU do main. |
| `analisar.cjs <pastas main-N>` | Requires mais caros, CPU por arquivo em cada fase do boot e o que roda dentro das travadas. |
| `trace-renderer.cjs <trace.json>` | Tempo da thread principal do renderer entre o commit da navegação e a 1ª pintura, por tipo de evento. |
| `amostras.cjs <trace.json>` | Amostras da V8 no mesmo intervalo, por arquivo e por função. |

Rode com a CPU parada (abaixo de 30%) e sem outro Orbitals aberto na porta 9333.
| `rodar-amplo.mjs` | Igual ao `rodar.mjs` no modo `trace`, com as categorias de GPU, IPC, fontes e agendador ligadas. |
| `tarefa-longa.cjs <trace.json>` | O que acontece, em todas as threads e no processo da GPU, durante a maior tarefa do renderer antes da 1ª pintura. |
| `gpu-linha.cjs <trace.json>` | Linha do tempo resumida: fim da inicialização do navegador, GPU lançada, coleta de informações, EGL, GPU pronta, commit do index e 1ª pintura. |
| `ab-entrada.sh <pasta-perfil> <repo> <pares>` | A/B do `"main"` do package.json (`main.js` direto contra `main/fork/entrada.js`) pelo trace, sem sonda no main. Usa `rodar-amplo.mjs` e `gpu-linha.cjs` da pasta indicada; termina com a entrada nova. |

Atenção: `sonda-perfil.cjs` e `scripts/perf/sonda-main.cjs` resolvem cada `require` uma segunda vez, o que infla os tempos absolutos de carga dos módulos. Para medir ganho real de boot, prefira o trace (`gpu-linha.cjs`).
