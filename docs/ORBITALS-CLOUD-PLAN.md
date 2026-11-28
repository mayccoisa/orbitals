# Orbitals Cloud · decisões e fatias

Iniciativa: a extensão do Playnite "Playnite Hub" (CrossActivity, autor Maycon), que manda as sessões para o Hub e
mostra o que se jogou em cada aparelho, passa a viver no Orbitals com o nome **Orbitals Cloud**. Branch:
`feat/orbitals-cloud`, a partir da `main`. Entra na release pela `release/1.10`. Decisões fechadas com o dono em
28/11/2026.

## O que já existe

- O porte já foi feito em `main/fork/hub-sync.js`: envio incremental de biblioteca e sessões para o Worker
  (`POST /api/device/push`, lotes de 120, sessões < 5 min filtradas), espelho de saves por WebDAV e gatilhos na
  abertura, 15 s depois do jogo e no encerramento. A tela "Hub Cloud" (`renderer/fork/cloud/cloud-ui.js`) só existe
  nas Configurações do tema Padrão.
- Na primeira abertura, ele importa do Playnite a URL, a chave e o nome do aparelho (`ExtensionsData\e2fa5575-…`).
- **Já está ativo no PC do dono**: envia como "PC" (28/11, 08:32: 954 jogos, 133 sessões). A extensão do Playnite
  também envia como "PC" (último envio dela: 26/11).

## Problemas encontrados (28/11/2026)

1. **Testes poluíram o Hub real.** Com `ORBITALS_DATA_DIR` numa pasta nova, o app importava a chave real do
  Playnite e enviava a biblioteca de teste como "PC": de 65 a 89 jogos por abertura, com os 24 jogos fictícios do
  `dev-seed` e jogos falsos (Celeste, Hades II, Hollow Knight) da pasta de teste. Nenhum save foi enviado.
  **Trava aplicada:** com `ORBITALS_DATA_DIR`, o `hub-sync.js` fica `offline` (o `httpClient` recusa tudo, push e
  WebDAV) e não importa a chave do Playnite (`main/fork/index.js`). A primeira versão só barrava a importação, e a
  sessão das capas mostrou que os `dev-*.bat` copiam o `data\hub-config.json` com a chave real. Essa sessão também
  abriu o app ~8 vezes antes da trava: mais bibliotecas de teste devem ter ido ao Hub.
2. **Reenvio completo a cada duas aberturas.** O envio de abertura saía antes da biblioteca carregar ("0 na
  biblioteca"), mandava `final` com `total.jogos: 0` e zerava o cache de hashes; a abertura seguinte reenviava os
  954 jogos. **Trava aplicada** (`hub-sync.js`, `pushNow`): biblioteca vazia nunca é enviada; teste novo em
  `tests/fork/hub-and-repack.test.js`.
3. **Risco a confirmar no Worker:** se ele remove jogos do aparelho com base em `total.jogos`, cada abertura vazia
  apagou a biblioteca do "PC" no Hub. O código do Worker não está neste repositório.
4. Orbitals e Playnite enviam como o mesmo aparelho.
5. Sem entrada no modo Console; nome e textos ainda falam de Playnite.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Limpeza do Hub:** antes, ler o Worker para saber se o envio completo remove o que não existe mais; depois, com ok do dono, um envio completo pelo Orbitals real. Se não remover, entregar ao dono a lista do que limpar. | Dono, 28/11 |
| D2 | **O Orbitals vira o único envio deste PC:** ele detecta a extensão do Playnite com o envio ligado e avisa para desligar lá. | Dono, 28/11 |
| D3 | **Nome:** "Orbitals Cloud · sessões em todos os aparelhos". O endereço do Worker continua o atual até o dono trocar o site. | Dono, 28/11 |
| D4 | **Entrada no Console:** no Perfil, o estado da sincronização e as últimas sessões de outros aparelhos; em Configurações, a chave, o aparelho e o envio manual. | Dono, 28/11 |

## Fatias

1. Travas 1 e 2 (já no código, hoje na `feat/perf-parado`; mover para esta branch no commit).
2. D2: detecção da extensão ligada (`ExtensionsData\e2fa5575-…\config.json`, `HubEnabled`) e aviso.
3. D3: nome e textos (pt-BR, sem "Playnite") na tela e nos logs visíveis.
4. D4: Configurações do Console, depois o bloco do Perfil (lê do Worker as sessões dos outros aparelhos).
5. D1: só com o código do Worker em mãos e o ok do dono para o envio real.

## O que precisa do dono

- Onde está o código do Worker (`playnite-hub.…workers.dev`), para a D1 e o risco 3.
- O ok explícito antes de qualquer envio real ao Hub a partir desta frente.

## Ambiente de teste

`ORBITALS_DATA_DIR` sem chave (a trava 1 garante) e `httpClient` falso nos testes. Nunca enviar ao Hub real sem ok.
