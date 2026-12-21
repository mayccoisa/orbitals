# Sons do Guia e do print · decisões e fatia única

Iniciativa: trocar o som que abre o Guia e criar um som curto que confirma o print.
Pedido do dono em 20/12/2026: o som de abrir o Guia estava feio e faltava um som rápido para saber
que o print deu certo, separado da notificação.
Decisões tomadas no artefato "Orbitals · sons do Guia e do print"
(https://claude.ai/artifact/56x3gRfm9vVP9ajgw2RfWe, privado), com os candidatos renderizados pelo
próprio `renderer/sound.js` no tema Estilo Xbox.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Abrir o Guia toca o **Sopro**: um sopro filtrado subindo (450 a 2600 Hz, 220 ms) e uma nota redonda em 587 Hz, com entrada macia e sem ruído de clique. Deixa nova `guideOpen`. | Card som-guia, opção A |
| D2 | Fechar o Guia (voltar ao jogo ou sair) toca o espelho do Sopro, descendo: deixa `guideClose`. As outras ações do Guia mantêm o som de abrir do menu. | Card som-guia, diferenças |
| D3 | O som de abrir do menu (`open`) não muda em nenhum tema. | Card som-guia |
| D4 | O print que deu certo toca o **Obturador**: dois estalos curtos de ruído filtrado, cerca de 100 ms. Deixa nova `shot`. Print que falha não toca som; o aviso escrito continua. | Card som-print, opção A |
| D5 | O som toca em **todo print salvo**: atalho, Guia, conquista e intervalo automático. | Card print-onde, opção B |
| D6 | As três deixas ficam no conjunto comum (`S`), então valem para todo tema e para pacote de som sem arquivo próprio. Seguem o volume e o liga e desliga dos sons do Orbitals. | Decisão técnica |
| D7 | O Obturador toca a partir de um ponto só: a janela principal ouve `fork:capturesChanged` (que todo `captureNow` dispara) em `renderer/fork/captures/capture-sound.js`. O Guia deixa de tocar o som de abrir depois do print, para não tocar dois sons. | Decisão técnica |

## Fatia 1 (única)

- `renderer/sound.js`: deixas `guideOpen`, `guideClose` e `shot` em `S`.
- `renderer/home.js`: abrir o Guia toca `guideOpen`; fechar com voltar ou sair toca `guideClose`; o print pelo Guia não toca mais `open`.
- `renderer/fork/captures/capture-sound.js` (novo) e `renderer/index.html`: toca `shot` a cada captura salva.
- Teste: `test/sons-guia-print.test.js` confere as deixas no motor e os pontos de chamada.

Ambiente de teste: `dev-tema.bat` com `ORBITALS_DATA_DIR` separado, como nas outras iniciativas.

## Próximo passo

Dono testa abrir e fechar o Guia por cima de um jogo e tirar print pelo atalho e pelo Guia.
