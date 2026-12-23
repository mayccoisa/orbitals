# Downloads da Steam ao vivo · decisões e fatias

Iniciativa: a tela de Downloads mostra o que a Steam está fazendo agora, com velocidade, tempo restante e espaço no disco, e
não o que ela gravou em arquivo da última vez. Decisões com o dono em 23/12/2026.

## O que está provado (23/12/2026, neste PC, com um download de 21 GB)
- O `appmanifest` ficou mais de 2 minutos em 0% enquanto a Steam foi de 4% a 23%. Não serve para progresso.
- A Steam aberta responde o progresso pela `steamclient64.dll`, só leitura, em menos de 1 ms.
- A mesma interface pausa e retoma. Pausado por 10 segundos, o download voltou sozinho de onde estava.
- As funções são internas da Steam. A que dá o progresso é achada **pelo nome** dentro da DLL; as que abrem a conexão têm posição
  fixa por versão de interface. Se algo não bate, ou o auxiliar cai duas vezes, ele fica desligado na sessão.
- Dentro do Orbitals, com outro download de 21 GB: progresso e velocidade a cada segundo, PC acordado até o fim e conclusão na hora.
  A rede oscilou e o tempo restante foi de 12 min para 57 h; por isso ele usa a média do último minuto.

## Decisões
| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Progresso ao vivo por um **auxiliar separado**, compilado no aparelho como o guardião do boot. Se ele cair, o Orbitals segue. | Consequência da prova |
| D2 | O auxiliar **só roda com download andando ou na fila** e fecha sozinho com o Orbitals ou com a Steam. | orçamento de performance |
| D3 | Sem auxiliar (Linux, Steam que mudou, compilador ausente), vale o que já existe: `appmanifest` + `content_log`. | Consequência de D1 |
| D4 | Cada jogo mostra porcentagem, velocidade, tempo restante e espaço livre no disco dele. **Sem gráfico.** | Dono |
| D5 | O PC **não dorme** enquanto a Steam baixa, com opção de desligar. A tela pode apagar. | Dono |
| D6 | Terminados ficam na tela, os 8 últimos desde que o Orbitals abriu, com **Jogar**. | Dono |
| D7 | Velocidade e tempo saem dos bytes que entraram, e não de outros campos internos da Steam, que podem mudar de lugar. | Segurança |
| D8 | Pausar e retomar valem para **todos** os downloads: é o que a função da Steam faz. | Prova; confirmar com o dono |
| D9 | Mudar a ordem da fila fica fora até ter prova própria, com aval do dono. | Segurança |

## Fatias
1. **Auxiliar e progresso ao vivo.** `main/fork/steam-live.js` e a junção em `steam-downloads.js`.
2. **Tela.** Velocidade, tempo restante, espaço no disco, terminados com Jogar e PC acordado.
3. **Pausar e retomar.** Depende do dono confirmar a D8. O comando saiu do auxiliar até lá.

## Ambiente de teste
Worktree `downloads-vivo`, branch `feat/downloads-ao-vivo`, em cima de `fix/steam-estados-download`. Os casos do roteiro usam uma pasta falsa da
Steam e um auxiliar falso; a leitura de verdade é conferida com um download real do dono.
