# Portão da 1.42.1 (26/12/2026)

## De onde veio cada item

A 1.42.0 foi conferida no Orbitals do dono, atualizada da 1.40.0 por ele mesmo. Dali saíram os três itens.

| Item | Causa medida | Prova |
| --- | --- | --- |
| Abrir o Stremio travou 2,2 s | Com o programa do servidor frio, o antivírus segura a criação do processo por 1,4 s, no processo principal | Programa frio: maior parada de 1408 e 1431 ms para 27 e 17 ms; teste com processo real em `web-apps` |
| Dois itens acesos ao trocar o ponteiro pelas setas | O ponteiro sumia sem tirar o mouse da página | YouTube, YouTube Music e Stremio reais: nenhum item sob o mouse depois da seta; `web-apps` e `web-edge` |
| Sincronizar conquistas ocupava o app | O arquivo inteiro (9 MB) era regravado e a tela refeita a cada jogo | Com os dados reais copiados: de 14 s para 3,3 s, principal ocupado de 10,7 s para 0,8 s, mesmo resultado; `achievements` |

## Revisão e testes

- Revisão independente: passa, sem achado alto ou médio. Dois dos três baixos foram corrigidos com teste (gravação que falha no meio é refeita no fim; o destaque também apaga quando o vídeo vai para o canto). O terceiro fica como está: fechar o app no meio da sincronização pode deixar de gravar até 5 s de leitura.
- `checar`: tudo certo, sem falha nova.
- Telas afetadas: 13 casos no Console e 6 no Desktop, sem falha nova. `fluxo-console-video-canto` passou só na repetição na primeira rodada, como na 1.42.0, e passou direto depois das correções da revisão.
- A régua completa e o roteiro inteiro não foram repetidos: rodaram na 1.42.0, e esta versão muda só os três pontos acima.

## Não verificado

- Controle físico e ROG Ally.
- A primeira abertura do Stremio no dia, no app instalado (medida com uma cópia nova do programa).

## Próximo trabalho

- Consumo do Orbitals com um jogo aberto, acima do teto desde a 1.40.0.
- O aviso "nova versão disponível" continua na central depois de atualizar.
- Coleções, fatia 2.
