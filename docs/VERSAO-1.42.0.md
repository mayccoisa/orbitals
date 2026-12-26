# Portão da 1.42.0 (25/12/2026)

## Pedidos do dono e a prova de cada um

| Pedido | Prova | Estado |
| --- | --- | --- |
| Baixar e acompanhar as atualizações de recomps na aba Downloads | `recomp-sem-launcher` e `recomp-updater`, `fluxo-con-recomp-downloads`, `fluxo-desk-recomp-downloads` e prints | passou; falta uma atualização de verdade com um jogo aberto |
| O controle não servia dentro dos Apps | `web-apps` (foco e página que nunca termina de carregar) e medição com foco real do Windows | passou |
| Controle como mouse, já ligado, L3 + R3 | `web-apps`, `apps-console`, `fluxo-apps-navegador` e prints no YouTube, YouTube Music e Stremio reais | passou com controle simulado |
| Também nos programas instalados | `mouse-controle`: roda o trecho do leitor de controle no PowerShell | passou em teste; falta um programa real com controle na mão |
| Login do YouTube Music recusado como "não confiável" | `web-edge` e o login no app real: o Google recusa no motor antigo; no do Edge aceita o e-mail e pede a senha | passou até a senha, que só o dono digita |

## Revisões

- Mouse: oito pontos, todos consertados antes do portão (Guia aberto por cima, mouse perdido depois de "Tentar de novo", ponteiro que voltava depois de escondido, A clicando onde a seta não aparece).
- Código, versão inteira: passa. Consertado um ponto médio (as Configurações dos recomps ficavam presas quando o pedido esperava um jogo fechar) e três menores.
- Segurança: passa. Consertados os dois pontos baixos: sem saber se o jogo está aberto, nada é trocado; uma troca que não voltou inteira é avisada mesmo cancelada.

## Telas e testes

- Checagem rápida: tudo verde, 2229 testes de unidade.
- Modo Desktop: 78 casos, nenhuma falha nova; `fluxo-desk-steam-desinstalar` passou na repetição.
- Modo Console: 103 casos, nenhuma falha nova; `fluxo-console-video-canto` passou na repetição (pendência antiga do Museu, ver a 1.41.0).
- Depois dos consertos da revisão: os dez casos das telas tocadas passaram de novo.
- Casos com janela na frente (Guia sobre jogo, M1, volume, atualizar jogo, Guia no jogo Web): 8 de 8.
- Pacote montado: abre com dados vazios, adiciona e joga um jogo Web e volta.

## Régua, no mesmo PC e alternando com a 1.41.0

| Medida | 1.41.0 | 1.42.0 | Teto |
| --- | --- | --- | --- |
| Primeira tela | 1438 ms | 1145 ms | 1900 |
| Passo do controle | 2,3 ms | 1,7 e 2,6 ms | sem teto (base 1,8) |
| Travada em 20 passos | 0 | 0 | 0 |
| Trocar de seção | 41,4 e 50,2 ms | 29,1 e 70,4 ms | sem teto (base 33,6) |
| Processador parado | 7,6 e 25,2 % | 5,4 e 8,4 % | 10 |
| Processador com jogo aberto | 17 e 25,9 % | 17,1 e 19,9 % | 5 |

O PC estava com outros programas pesados abertos, por isso as rodadas variam. A 1.42.0 ficou na mesma faixa da 1.41.0. O processador com jogo aberto passa do teto desde a 1.40.0 e continua: vira próximo trabalho.

## Uso real

- Travadas: o Orbitals do dono ainda está na 1.40.0; nenhuma acima de 5 s desde as de 21:35 (UTC) de 25/12, consertadas na 1.41.0.
- Dados: 0 sessões perdidas por nome, 142 de 150 cópias do Memory Card ligadas ao jogo.

## Não verificado

- Controle físico, ROG Ally, e programa instalado de verdade com o mouse.
- Programa que já lê o controle sozinho (Stremio instalado, Nuvio) recebe as duas coisas até a pessoa desligar com L3 + R3.
- O caso em que falta o WebView2 no Windows: o YouTube Music mostra o aviso, em vez de abrir no motor antigo.

## Próximo trabalho

- Coleções, fatia 2: arte larga guardada no PC, trocar arte e letra.
- Console que às vezes não volta depois do Museu.
- Consumo do Orbitals com um jogo aberto: achar o que gasta e trazer para perto do teto.
