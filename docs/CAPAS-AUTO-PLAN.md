# Capas automáticas para PC · decisões e fatias

Iniciativa: baixar sozinho a capa (e depois o fundo) dos jogos de PC que a Steam não cobre.
Análise de base: `docs/CAPAS-PLAYNITE-ANALISE.md`, que compara com o Playnite.
Branch: `feat/capas-auto-pc`. Em 28/11/2026 o dono aceitou todas as recomendações da análise ("Pode seguir com as recomendações").

## O que já existe e não muda
- `steamFill` (`main.js:1347`) já casa pelo nome, na Steam, os jogos Locais, Epic, GOG, Ubisoft, EA e Xbox,
  e baixa capa e hero do CDN. **É a 1ª fonte e continua igual.**
- `pccovers` (seletor manual), `covers.js` (consoles) e o `cover.jpg` da pasta ficam como estão.
- Prioridade da capa na estante, da mais forte para a mais fraca: escolha do usuário (`pc-covers`) →
  `cover.jpg` da pasta → capa da Steam → **capa automática desta iniciativa**.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | A passada cobre **jogos de PC sem capa**: Steam (pelo appid), Locais, Epic, GOG, Ubisoft, EA e Xbox. Os consoles continuam no `covers.js`. | Análise D1 (A) |
| D2 | Imagens: **capa vertical 2:3** e **fundo (hero)**. O fundo fica para a fatia 4. | D2 (A) |
| D3 | Ordem: Steam (já existe) → **SteamGridDB** (com a chave do usuário) → **IGDB** (com a chave Twitch do usuário, fatia 3). | D3 (A) |
| D4 | Só as chaves do próprio usuário. Nenhuma chave embutida e nada passa pelo servidor do Playnite. | D4 (A) |
| D5 | Só aceita nome exato ou quase exato (`covers.sgMatch`). Sem correspondência, o jogo fica "sem capa, para escolher" e nada é baixado. | D5 (A) |
| D6 | Roda em segundo plano 90 s depois de a biblioteca se montar e pausa enquanto um jogo está aberto (antes de cada jogo, de cada download e de cada gravação). Só entra jogo que a passada da Steam já deu por perdido (marcadores `steam-art\<appid>.missing` e `pc-steam.json` com `id: 0`). Jogo ainda não perguntado à Steam espera. Respeita "baixar capas automaticamente" (`cfg.ui.autoCovers`). O botão "Buscar capas agora" fica para a fatia 5. | D6 (A) |
| D7 | A passada automática só preenche o que está vazio e nunca troca capa existente. | D7 (A) |
| D8 | Gravação: `<userData>\pc-auto-art\<hash do id>.<ext>`, com um índice `index.json`. **Provisória, ver P1.** | D8, ajustada |
| D9 | O fork não chama `pccovers.cover()` dentro de laço. A passada lê o que a estante já montou (`art.front`), e a capa automática é respondida da memória. | D9 (A) |
| D10 | Até 2 jogos por vez. As perguntas à API usam a mesma fila e a mesma pausa por 429 do `steamgrid.js`; o download da imagem vai direto ao CDN do SteamGridDB (sem a chave). Timeout de 45 s, uma retentativa e no máximo 60 jogos por rodada. "Não achou" é tentado de novo em 7 dias; erro de rede ou limite de taxa encerra a rodada sem marcar nada. Um aviso único na central ao final. | D10 (A) |
| D11 | Grava o formato original (jpg/png/webp), sem converter. Recusa o que não for imagem (`isImageBuf`), o que passar de 8 MB (lido em pedaços, cortado no teto), o que tiver mais de 4096 px de lado ou 16 MP (dimensões reais do cabeçalho) e redirect para fora do SteamGridDB. | D11 (A), apertado pela revisão de segurança |
| D12 | Importar as capas do Playnite fica fora. | D12 (A) |
| D13 | Branch `feat/capas-auto-pc`, ambiente `dev-capas.bat` com dados em `dev-capas-data\`. | D13 (A) |

### Decisões provisórias (o dono confirma no teste do par A)
- **P1 (muda o D8):** a análise recomendava gravar em `data\pc-covers\`. Lendo o código, essa pasta
  significa "escolha do usuário": o seletor mostra o que está lá como "Your choice now" e ela vence tudo,
  inclusive o `cover.jpg` da pasta. Uma capa automática gravada ali viraria escolha do usuário e
  furaria o D7. Por isso ela vai para uma pasta própria, `pc-auto-art\`, e entra na estante como a
  fonte mais fraca. Efeito colateral: a tela de conquistas (`achievement-covers.js`) ainda não procura
  nessa pasta. Fica para a fatia 5.
- **P2 (estreita o D1):** jogos adicionados à mão e do Quiver ficam de fora da passada automática, como
  o upstream já faz com a Steam. O motivo são nomes genéricos ("Quarantine") pegando a capa de outro
  jogo. Para eles continua o seletor manual.
- **P3 (sobre o D7):** trocar a capa pelo seletor manual continua com o comportamento do upstream
  (`pccovers.save` apaga a anterior). Mover para `replaced\` exigiria mexer no `pccovers.js`, que é do
  upstream. Isso não entra nesta iniciativa.

## Fatias

| Fatia | Entrega | Par de teste |
| --- | --- | --- |
| 1 | Módulo `main/fork/auto-art.js`: índice assíncrono, capa respondida da memória, raiz liberada no `bsfile`, ganchos `// [FORK]` no `buildLibrary` (capa automática como última opção), ambiente `dev-capas.bat`. Testes. | A |
| 2 | Passada automática pelo SteamGridDB (pelo appid na Steam, pelo nome nos outros), pausa durante o jogo, marcação "não achou", aviso na central, estante atualizada sem reinício. Testes. | A |
| 3 | IGDB como 3ª fonte (reusa `main/igdb.js` e sua fila), só com chave Twitch. | B |
| 4 | Fundo (hero): SteamGridDB heroes e artworks do IGDB, gravados em `pc-auto-art\` e usados no Perfil do Jogo e no tema Console. | B |
| 5 | "Buscar capas agora" nas Configurações, lista "sem capa, para escolher" levando ao seletor, `achievement-covers` lendo `pc-auto-art\`. | C |

## Ambiente de teste
`dev-capas.bat` abre o Orbitals em janela com os dados em `dev-capas-data\`. Na primeira vez, copia os
`.json` do `data\` (config com a chave SteamGridDB, Jogos Locais, `pc-steam.json`). **Não** copia
`pc-covers\`, `steam-art\` nem `local-covers\`, para que os jogos sem capa da Steam apareçam vazios.
`dev-capas.bat limpar` recomeça do zero. O `data\` real nunca é gravado.

## Limitações conhecidas (fatias 1 e 2)
- Capa de jogo desinstalado fica em `pc-auto-art\` (o índice tem teto de 5000 itens; a pasta não é limpa). Limpeza na fatia 5.
- Se a Steam passar a ter a capa de um jogo depois que a automática foi gravada, a da Steam não é buscada (o upstream só busca para jogo sem capa). O dono pode trocar pelo seletor.
- O leitor de dimensões foi conferido em JPG e PNG reais; WebP só pela especificação. Se o cabeçalho não for lido, a imagem é recusada.

## Estado e próximo passo
- [x] Análise e decisões (28/11/2026)
- [x] Fatias 1 e 2 implementadas na branch `feat/capas-auto-pc` (não commitadas, aguardando o aval do dono)
- [ ] **Próximo passo:** o dono testa o par A em `dev-capas.bat` (com a chave SteamGridDB): abre, espera a passada da Steam, reabre, espera ~90 s, e confere capas novas nos Jogos Locais e o aviso "N capas novas" na central. Depois confirma P1, P2 e P3 e dá o aval do commit (um por fatia).
- [ ] Fatia 3 (IGDB) só depois do par A aprovado.
