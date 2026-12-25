# Portão da 1.41.0 (25/12/2026)

## Pedidos do dono e a prova de cada um

| Pedido | Prova | Estado |
| --- | --- | --- |
| Coleções com personalidade, letra e ícone próprios, sem os nomes embaixo | `fluxo-console-vitrine-colecoes`, `-vitrine-controle`, `-colecao-cabecalho` e prints | passou |
| Ryujinx voltava para o menu | log do dono e teste `ryujinx-console`; no PC dele o jogo abriu às 18:39 pelo atalho que faz o mesmo | passou |
| Emulador parado depois de fechar o Guia | log do Ryujinx (a tecla de continuar não chegou) e teste `guia-tecla-segurada` | passou em teste; falta repetir no Ryujinx real |
| Sessão do Mario Party contada | registro real: 76 min, das 18:39 às 19:55 | passou |
| Saves do Ryujinx no Memory Card | teste em `varios-emuladores` | passou em teste; a primeira cópia sai na próxima partida |
| Conquistas 26/26 fora e 25/26 dentro | `conquistas-contagem-unica`, cópia dos dados do dono e `fluxo-console-jogo-conquista-chega` | passou |
| Cartão com platina, ouro, prata e bronze | o mesmo caso e print | passou |
| Botões amontoados em Jogos novos nas suas pastas | `fluxo-desk-jogos-novos`, `fluxo-console-jogos-novos`, prints em três tamanhos | passou |
| Aviso de jogos novos caía numa tela carregando | os mesmos dois casos | passou |

## Revisões

- Código: um bloqueio, consertado com teste antes do conserto. Um jogo de PS3 com o mesmo nome de um da Steam passaria a mostrar as conquistas da Steam. Agora o registro do próprio jogo vence o que só tem o mesmo título.
- Segurança: aprovada. Consertado também um caso raro de argumento do Ryujinx terminado em barra.

## Telas e testes

- Checagem rápida: tudo verde, 2209 testes de unidade.
- Modo Desktop: 77 casos, nenhuma falha; `fluxo-desk-steam-desinstalar` passou na repetição.
- Modo Console: 102 casos. `fluxo-console-jogo-captura-setas` falhava por causa de um nome repetido no teste novo; consertado e repetido na mesma ordem.
- Pendência antiga, sem causa achada: às vezes o Console não volta depois do Museu quando o modo acabou de ser trocado (`console-v1351-troca-modo-perfil-e-museu`). Seis rodadas de cada: 4 falhas na 1.41.0 e 3 na 1.40.0. Dela vem a falha de `fluxo-console-video-canto` quando roda logo depois; sozinho ele passa. Dona: a próxima fatia de testes.
- Casos com janela na frente (Guia sobre jogo, M1, volume, atualizar jogo, Guia no jogo Web): 8 de 8.
- Pacote montado: abre com dados vazios, adiciona e joga um jogo Web e volta.

## Régua, no mesmo PC e alternando com a 1.40.0

| Medida | 1.40.0 | 1.41.0 | Teto |
| --- | --- | --- | --- |
| Primeira imagem ao abrir | não repetida | 974 ms | 1900 |
| Processador parado | 5,6 % | 3,5, 5,9 e 6,3 % (uma quarta rodada deu 24,4 %, com o PC em uso) | 10 |
| Processador com jogo aberto | 25,1 % | 14,5, 21,6 e 24,8 % (42,8 % na mesma rodada ruidosa) | 5 |
| Troca de seção no Console | 57,2 e 49,6 ms | 49,5, 69,3 e 55,4 ms | base 33,6 |
| Engasgos em 20 passos | 0 e 0 | 1, 0 e 0 | 0 |

Processador com jogo aberto e troca de seção já estavam acima da régua na 1.40.0 e continuam.

## Travadas do uso real (log de 25/12/2026)

- As de 2 a 3 minutos são todas da 1.39.1. Na 1.40.0, a pior foi de 7,2 s.
- As de 6 a 7 s, cerca de 20 s depois de abrir, existem desde a 1.39.0. Vêm da procura por emuladores do Switch 2, que lia pastas de forma bloqueante. Consertado nesta versão (teste `switch2-varredura`): 2,5 s de parada medidos no PC do dono antes, 0,05 s depois com o disco já lido. Falta conferir com o disco frio.
- Ficam para depois: 1,9 a 3 s ao abrir um jogo e 0,5 a 1,5 s na volta dele.

## Não verificado

- Pausa e volta pelo Guia no Ryujinx real, e Sair com salvamento pelo Guia.
- ROG Ally.
- O teste do foco das coleções passa mesmo com o conserto desligado: ele não prova esse ponto.
- `%NOME%` no nome de uma ROM é trocado pelo valor do Windows quando o jogo abre pelo `cmd`.
- Se o Eden foi registrado na pasta do Ryujinx antes de existir, o Memory Card copia o Ryujinx duas vezes e o Eden nenhuma. Nada é apagado.

## Próximo trabalho

- Aba Downloads com as atualizações dos recomps e o andamento de cada uma (plano próprio).
- Controle virando mouse dentro dos Apps (plano próprio).
- Coleções, fatia 2: arte larga guardada no PC, trocar arte e letra.
