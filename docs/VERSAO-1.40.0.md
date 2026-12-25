# Portão da 1.40.0 (25/12/2026)

## Pedidos do dono e a prova de cada um

| Pedido | Prova | Estado |
| --- | --- | --- |
| Fim das travadas com HD ocupado | testes de unidade da varredura fora do processo principal; log real lido antes do conserto | falta sentir no uso (o PC do dono ainda está na nightling.2) |
| Mario Party em Recompilações e no Switch | testes de unidade de `recomp` | provado em teste |
| Perfil e avatar iguais | testes de unidade de `profiles` | provado em teste |
| Atualizar com o YouTube Music aberto | testes de unidade do atualizador | vale da 1.40.0 em diante; para instalar esta, fechar o YouTube Music |
| Mais de um emulador por plataforma, com ícones | `fluxo-*-emuladores-config` e `fluxo-*-emuladores-jogar` | passou nos dois modos |
| Guia por cima de jogo aberto por fora | `fluxo-*-guia-sobre-jogo` | passou nos dois modos |
| Vídeo no canto durante o jogo | `fluxo-console-video-canto` e prova com o YouTube real | passou (1ª tentativa falhou, ver abaixo) |
| Tempo de uso dos Apps | `fluxo-desk-apps-uso` | passou |
| Plataforma Web nos dois modos | `fluxo-*-web-jogar`, `fluxo-*-web-gerenciar`, `fluxo-console-web-guia` e prova no programa montado | passou |
| Sessão do Mario Party no Ryubing | espera o dono fechar o Orbitals | pendente, fora da versão |

## Resultado

- `checar --versao` em bd80950: 182 casos, 179 de primeira, 3 na repetição (`fluxo-desk-steam-desinstalar`, `fluxo-desk-atualizar-jogo`, `fluxo-console-video-canto`), nenhuma falha nova.
- Depois dos consertos das revisões (c67c318): checagem rápida toda verde (2186 testes) e os roteiros Web de novo.
- Régua completa reprovou em 4 medidas. Medida de novo, alternando com a 1.39.1 no mesmo PC (duas vezes cada):

| Medida | 1.39.1 | 1.40.0 | Teto |
| --- | --- | --- | --- |
| Processador parado | 2,8 e 4,8 % | 6,5 e 4,7 % | 10 |
| Processador com jogo aberto | 27,3 e 17,6 % | 17 e 20,5 % | 5 |
| Troca de seção no Console | 79,7 e 40,5 ms | 50,9 e 39,7 ms | base 33,6 |
| Engasgos em 20 passos | 1 e 1 | 0 e 0 | 0 |

## Não verificado

- ROG Ally: boot de console depois de atualizar, volume, M1 e M2, controle dentro do jogo Web.
- Jogo Web real da internet e login (o Google costuma recusar navegador embutido).
- Stremio com conta e jogo em tela cheia exclusiva por cima do vídeo no canto.
- Certificado do Windows negado ao site: só por leitura do código.
- Travadas do uso real com esta versão.

## Próximo trabalho

- Levar os jogos Web para outros aparelhos pela nuvem (depende do site).
- Jogo Web aberto e Orbitals reiniciado: Jogar de novo pode pôr a Biblioteca por cima.
- Linux AppImage com `data` ao lado: a janela do jogo Web não acha a lista.
