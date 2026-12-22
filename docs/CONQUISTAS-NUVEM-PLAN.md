# Conquistas que cativam e armazenamento na nuvem

Itens 1 a 7 do `docs/BACKLOG.md`. Decisões do dono em 22/12/2026. Branch `nightling`; sai numa versão Nightling, só quando o
dono pedir.

## Decisões

| # | Decisão |
|---|---|
| D1 | Platina é a peça principal da tela de Conquistas; Ouro, Prata e Bronze têm metal e brilho próprios. Vale nos dois modos. |
| D2 | Entra o **Nível de caçador**: Bronze 15, Prata 30, Ouro 90 e Platina 300 pontos, com barra até o próximo nível. |
| D3 | Ficaram de fora, por escolha do dono: próxima Platina, conquista mais rara e comemoração animada. |
| D4 | A raridade que falta é buscada na Steam em segundo plano, sem jogo aberto. Só o número do jogo sai do PC. |
| D5 | O mesmo jogo na Steam e no histórico importado (`Local`) conta uma vez. Nada é apagado; vale o registro mais completo. |
| D6 | A nuvem mostra mods e saves de todos os aparelhos da conta. Precisa da rota só de leitura `GET /api/device/cofre` no servidor. |
| D7 | Publicar o servidor só com o ok do dono. Sem a rota, o app mostra os saves enviados por este aparelho e avisa. |
| D8 | Clicar numa conquista abre o detalhe (raridade, data, captura do momento, ajuda), nos dois modos. |
| D9 | Excluir mod ou save é ícone de lixeira e abre janela que explica o que acontece; o foco começa em Cancelar. Ativo é verde. |

## Provisórias (o dono confirma no uso)

- P1: curva do nível no molde do PlayStation (60 pontos por nível até o 99, depois 90, 450, 900...).
- P2: "Nuvem" fica na barra lateral do Desktop e como aba do Perfil no Console. A tela só consulta: baixar, enviar e remover
  continuam na página do jogo.

## Fatias

1. Dados: ícones que faltam pelo esquema local da Steam, raridade em segundo plano, repetidos e nível (`main/fork/achievements.js`).
2. Telas de Conquistas: `renderer/fork/achievements/trophies.js` e `.css`, usados nos dois modos; ícone da plataforma.
3. Nuvem: rota no servidor, `main/fork/cloud-storage.js` e `renderer/fork/cloud/cloud-storage.js`.
4. Testes, casos de tela, prints e revisão.
5. Pedidos do meio do caminho: `achievements/detail.js` (D8), `util/confirm.js` (D9) e conquistas de jogo de PC no Guia
   (`main/homeach.js` chama `guideList` de `main/fork/achievements.js`).

## Situação (22/12/2026)

Fatias 1 a 5 prontas na branch `nightling`. A rota do servidor está na branch `feat/cofre-do-aparelho` do
orbitals-hub (pasta `_orbitals-cofre-aparelho`), publicada em 22/12/2026 (commit `374a128` na `main`).

Testes de tela: `node scripts/regressao/conquistas-nuvem.mjs [console|padrao] [--parte conquistas|saves|nuvem]` e
`node scripts/regressao/mods-nuvem.mjs [console|padrao]`, no máximo dois apps por vez: com mais, o PC satura e a página cai.

Próximo passo: ok do dono para o commit e, separado, para publicar o servidor.
