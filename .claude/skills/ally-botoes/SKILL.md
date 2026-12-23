---
name: ally-botoes
description: ÁREA MAIS SENSÍVEL do Orbitals. M1, M2, volume e troca de modo (Controle, Desktop, Automático) do ROG Ally. Leia ANTES de tocar em ally-controller, ally-guide, system-guide, console-boot, homemenu, atalhos globais, no startup do index.js ou na tela "Botão do Guia", e antes de gerar qualquer versão. Traz o que nunca pode mudar, as causas de cada quebra e as camadas de teste obrigatórias.
---

# Botões do ROG Ally: M1, M2, volume e modo dos analógicos

> **Estes botões já quebraram em várias versões seguidas, e todas saíram com os testes verdes.** O dono descobre no
> portátil, sem teclado, no boot console. Para ele, M1 e M2 mudos é versão quebrada, por melhor que seja o resto.
> Se a sua mudança chega perto daqui, ela **não é pequena**.

## O caminho de um aperto
```
botão M1/M2 → chip do controle → tecla do Windows → atalho global → Guia abre
              (ally-controller)   (F18 / F17)       (system-guide)   (main.js toggleGuide)
```
Basta um elo cair para o botão ficar mudo. O Armoury Crate é outro caminho (M1 → Ctrl+Shift+G), mas **só existe com o
Explorer aberto**: no boot console o Windows o encerra em ~45 s. **Nunca dependa dele.**

## Leis (quebrar qualquer uma é bug grave)
1. **Funciona com a configuração do dono, não com a ideal.** O Ally dele usa `guideHotkey: "Ctrl+Shift+G"`. Conserto que só
   vale "se a pessoa for na tela e escolher tal opção" não é conserto.
2. **A regra de quais teclas usam os botões mora só em `usaBotoesDoAlly()`** (`system-guide.js`). Nunca compare com `'F13'` ou
   outra tecla em outro arquivo.
3. **A ligação mora só em `main/fork/ally-guide.js`**, que o app e os testes usam. Não religue à mão no `index.js`.
4. **Nunca calado.** Toda abertura no Ally escreve no log `M1/M2: abrem o Guia` ou por que não. Sem uma das duas linhas, é bug.
5. **Atalho antes do controle:** `guide.applyHotkey` roda antes de `ally.startup()`.
6. **As teclas vão depois do modo**, sempre: trocar o modo pode devolver as de fábrica.
7. **Regravar em todo momento de risco:** boot, cada subida ou queda do Armoury Crate, jogo abrindo e fechando, Guia aberto,
   Orbitals em foco, volta da suspensão, troca de modo.
8. **Escolha da pessoa sempre vai ao chip.** O chip não informa o modo e o Command Center troca por fora: `applied` e `mode`
   são o último pedido do Orbitals, **não a verdade**. Nunca use um deles para ignorar um clique.
9. **Escolha feita no Guia é confirmada quando ele fecha** ou quando o jogo abre (`confirmChoice`), uma vez, até 2 min depois.
   Fora disso, vale a última troca: o Orbitals não briga com o Command Center.
10. **Nunca encerre o Armoury Crate** nem os serviços da ASUS.
11. **Quem escolheu outra tecla não tem os botões mexidos**, e quem desliga volta ao padrão de fábrica.

## Camadas de teste (todas obrigatórias)
| Camada | O que prova | Onde |
|---|---|---|
| 1. Regra e controle | cada peça sozinha, com chip e relógio falsos | `ally-controller.test.js`, `guide-m1-hotkey.test.js` |
| 2. Contrato de falhas | controle atrasado, tecla presa, arquivo cortado, perfil do jogo, volume | `ally-botoes-contrato.test.js` |
| 3. **Configuração real** | Guia, controle e vigia de verdade juntos, com a tecla do dono; troca de modo pelo Guia | `ally-config-real.test.js` |
| 3a. Matriz | cada tecla × cada Ally × cada modo × cada momento de risco, e o que dá errado no Windows | `ally-matriz.test.js` |
| 3b. Maratona | 280 histórias de uso sorteadas; a falha diz a semente e a história | `ally-maratona.test.js` |
| 3c. Caminho e cercas | tela → ponte → app → menu → chip continuam ligados; proibições desta skill viram teste | `ally-caminho.test.js` |
| 3d. **Sabotagem** | quebra o código de propósito, uma peça por vez, e exige que algum teste reprove | `scripts/ally-sabotagem.mjs` |
| 4. Tecla no Windows | F18, F17, F13 e Ctrl+Shift+G apertadas de verdade abrem e fecham o Guia | `fluxo-console-m1-guia`, `fluxo-desk-m1-guia` |
| 5. Tela do Guia | os três modos chamam o chip, inclusive o já marcado | `scripts/regressao/guia-ally.cjs` |
| 6. Portão | 1 a 3d barram a Nightling e a estável; teste pulado, pendente ou apagado também barra | `scripts/portao-ally.mjs` |
| 7. **No Ally** | o log da última abertura mostra os botões gravados | `node scripts/ally-conferir.mjs` |
| 8. **O dedo** | o botão físico, no boot console | lista abaixo, com o dono |

- As camadas 1 a 7 **não provam o botão físico**. Sem a 8, diga "falta apertar no Ally"; nunca "consertado".
- Teste novo nasce falhando: mostre a falha antes do conserto.
- Bug que escapou vira teste com a **configuração e o log reais** (`tests/fork/fixtures/`), não com valores inventados.
- Peça nova aqui ganha uma linha em `SABOTAGENS`. Sabotagem que sobrevive é teste que falta, não linha a apagar.
- Os testes usam a bancada `tests/fork/ally-bancada.js` (Guia, controlador e menu de verdade; só chip, relógio e Windows falsos).
- Não apague, pule nem afrouxe teste daqui sem o dono pedir. Um que exija o comportamento errado se corrige com o motivo no
  commit. Ao acrescentar, suba o mínimo em `CONTRATOS`; nunca desça.

## Conferência no Ally, toda versão
Reinicie no boot console e **não** abra a área de trabalho (com o Explorer aberto o Armoury Crate esconde o defeito).
1. `node scripts/ally-conferir.mjs` responde OK.
2. M1 e M2 abrem o Guia: logo ao aparecer o Orbitals, aos 2 min e aos 5 min.
3. M1 abre o Guia dentro de um jogo.
4. No Guia, com jogo aberto: Desktop, feche, o analógico move o mouse; Controle, feche, o jogo responde.
5. Suspenda, volte, aperte M1. Volume sobe e desce. No boot de console, a barra com o nível aparece por cima do jogo.

## Por que quebrou (não repita)
| Versão | O que se achava | O que era |
|---|---|---|
| até a nightling.18 | travava sem janela, melhor encerrar | o Orbitals encerrava o Armoury Crate, que executava o M1 |
| nightling.19 | processo de pé, tudo certo | sem Explorer ele morre logo depois: sucesso falso no log |
| nightling.20 | a tela grava a tecla | `guideSetConfig` não existia no preload: nada era salvo |
| 1.39.0-nightling.2 | gravou no boot, está gravado | controle atrasado, tecla presa e perfil do jogo desfaziam |
| 1.39.0-nightling.3 | trava e 20 testes, "não param mais" | só ligava com F13; o dono usa Ctrl+Shift+G e nenhum teste usava |
| 1.39.0-nightling.3 | o chip aceitou o modo, então trocou | modo repetido era ignorado, e nada confirmava depois de o Guia fechar |

O padrão é sempre o mesmo: **provou-se uma peça, em condição ideal, e declarou-se o botão consertado.**
