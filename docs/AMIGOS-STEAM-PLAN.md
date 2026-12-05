# Amigos da Steam no Console

Decisões fechadas com o dono em 05/12/2026, em grelha de 2 rodadas.

## Problema
Quem joga pelo Orbitals no modo Console não vê quais amigos da Steam estão online ou jogando sem sair para o cliente da Steam. O tema Aniki ReMake do Playnite tem isso pelo plugin Steam Friends Fullscreen.

## Escopo
- **Lugar:** um ícone no topo do Console, ao lado do sino, com o número de amigos online, que abre um painel lateral. No Guia entra um bloco "Amigos jogando".
- **Lista:** só para ver, sem ação ao escolher um amigo. Cada amigo mostra avatar, nome, status e o jogo atual.
- **Ordem:** primeiro quem está jogando, depois online e ausente. Os offline ficam num grupo recolhido no fim, com o número.
- **Aviso:** um toast quando um amigo fica online ou começa a jogar, também durante o jogo, no mesmo overlay dos troféus.
  - Cada tipo de aviso liga e desliga em Notificações.
  - Por padrão vale para todos os amigos. Em Notificações dá para restringir a amigos favoritos, marcados lá mesmo.
- **Abertura do app:** a primeira leitura só preenche a lista. Os avisos começam com o que mudar depois.
- **Sem a chave da Web API:** no lugar da lista aparece um card que explica em uma linha e leva ao campo da chave, em Conta e nuvem.

## Base técnica
- O SteamID já é detectado pelo `loginusers.vdf` (`main/fork/store.js`).
- A chave da Web API já é guardada cifrada (`main/fork/steam-downloads.js`) e é usada em conquistas (`main/fork/achievements.js`).
- Endpoints: `ISteamUser/GetFriendList` e `ISteamUser/GetPlayerSummaries` (até 100 IDs por chamada).
- A consulta roda a cada 60 s com cache.
- O jogo atual só aparece para amigo com perfil público.

## Fora desta entrega
- Modo Desktop.
- Amigos que jogaram este jogo, na página do jogo.
- Conquistas dos amigos.
- Conversa ou perfil ao escolher um amigo.

## Pendências
- Intervalo da consulta: é decisão técnica do dev, e o ponto de partida é 60 s.
- O comportamento quando a Steam limita as chamadas ainda não foi verificado.

## Rascunho aprovado (05/12/2026)
Arquivo `C:\proj\producthub\output\orbitals-amigos-rascunho\index.html` (?tela=1 a 5) e prints em `prints\`. Decisões tomadas sobre o rascunho:
- A capa pequena do jogo fica na linha de quem está jogando. Ela só aparece quando o jogo tem capa na Steam ou na biblioteca.
- O chip "No seu jogo" fica no Guia. Quem joga o mesmo jogo vem primeiro.
- O grupo Offline abre com A, só quando o foco está nele. Nesse momento o rodapé mostra "A Mostrar offline".
- Dois avisos ao mesmo tempo entram em fila, um de cada vez, como os troféus.

## Fatias
1. Rascunho em alta fidelidade sobre as telas atuais do Console: o painel, o bloco do Guia, o toast e o card sem chave.
2. Implementação (main e renderer), depois do OK do rascunho.
3. Estados vazio, carregando e erro, depois do OK do rascunho.
