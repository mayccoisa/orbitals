# Capas: como o Playnite baixa, e o que o Orbitals deve fazer

> Análise para preparar a decisão. **Não é plano de iniciativa** (ainda): o plano
> `docs/CAPAS-AUTO-PLAN.md` só nasce depois que o dono responder as decisões da seção 6.
> Nenhum código de produto foi escrito.

Fontes lidas (código público, novembro de 2026):
- `JosefNemec/Playnite` (MIT): `source/Playnite/Metadata/MetadataDownloader.cs`,
  `MetadataDownloaderSettings.cs`, `Database/GameDatabase.cs`, `Database/Collections/GamesCollection.cs`,
  `Common/Images.cs`, `Common/Web/Downloader.cs`, `HttpFileCache.cs`, `ImageSourceManager.cs`,
  `Settings/PlayniteSettings.cs`.
- `JosefNemec/PlayniteExtensions` (MIT): `Metadata/IGDBMetadata/*`, `Metadata/UniversalSteamMetadata/*`,
  `Libraries/SteamLibrary/SteamShared/MetadataProvider.cs`.
- `cooperate/SteamGridDBMetadata` (o plugin SteamGridDB mais usado; **sem arquivo de licença** no repositório).

---

## 1. Como o Playnite faz

### 1.1 Três campos de imagem, cada um com sua lista de fontes
O Playnite trata **Icon**, **CoverImage** e **BackgroundImage** como campos de metadados comuns, iguais
a "Gênero" ou "Descrição". Cada campo tem uma lista ordenada de fontes (`MetadataFieldSettings.Sources`):
a primeira que tiver um valor válido ganha.

Padrão de fábrica (`MetadataDownloaderSettings.GetDefaultSettings`):

| Campo | 1ª fonte | 2ª fonte |
|---|---|---|
| Capa (CoverImage) | IGDB | Loja (o plugin da biblioteca: Steam, Epic, GOG…) |
| Ícone | Loja | IGDB |
| Fundo (BackgroundImage) | Loja | IGDB |

"Loja" é o `LibraryMetadataProvider` do plugin que importou o jogo. Jogos adicionados à mão pulam essa fonte.
Plugins de terceiros (SteamGridDB, por exemplo) entram na lista se o usuário colocá-los.

### 1.2 Fontes e o que cada uma entrega

| Fonte | Capa | Fundo | Ícone | Chave |
|---|---|---|---|---|
| **IGDB** (plugin oficial) | `cover` no tamanho `t_original` (ou `t_1080p` se for maior que 1080 px de altura) | `artworks`; opcionalmente `screenshots` | a própria capa em `t_thumb_2x` | **Nenhuma do usuário.** O plugin fala com o **servidor do próprio Playnite** (`https://api2.playnite.link/api/igdb/...`), que guarda a chave Twitch/IGDB e responde. |
| **Steam** (loja e "Universal Steam Metadata") | `library_600x900_2x.jpg` (vertical, 2:3) ou `header.jpg` (horizontal) se o usuário preferir | `library_hero.jpg`, `page_bg_generated_v6b.jpg`, 1º screenshot da loja, ou uma imagem da página, por opção | `clienticon` (.ico) do CDN da comunidade | Nenhuma (CDN público) |
| **SteamGridDB** (terceiros) | grids, com dimensão e estilo configuráveis | heroes | icons ou logos | Chave pessoal do usuário (`Authorization: Bearer`) |

Antes de usar uma URL da Steam, o plugin faz uma requisição só para conferir se ela responde com sucesso
(`HttpDownloader.GetResponseCode(...).IsSuccess()`). Assim ele evita gravar uma capa que não existe.

### 1.3 Como escolhe o jogo certo
Há dois modos, decididos por `MetadataRequestOptions.IsBackgroundDownload`:

**Automático (em segundo plano, ao importar ou ao pedir "baixar metadados" em lote):**
- **Pela loja:** o jogo já tem o id da loja (`GameId` + `PluginId`), então não existe busca. É o caminho mais confiável.
- **IGDB:** manda `{nome, ano de lançamento, id do plugin da biblioteca, id do jogo na loja}` para o
  servidor do Playnite, e é **o servidor** que casa (por id externo da loja quando existe, senão por nome).
  Se não achar, devolve "nada" (`id = 0`), sem perguntar nada ao usuário.
- **Universal Steam (jogo que não é da Steam):** busca na loja da Steam pelo nome e tenta casar de forma
  exata, numa escada de variações: nome normalizado → só letras e números → "chave de jogo" → números
  trocados por romanos → com "The " na frente → "and" trocado por "&" → sem apóstrofos → sem ":" e "-" →
  sem o subtítulo. Se nenhuma casar, não pega nada.
- **SteamGridDB:** se for jogo da Steam (e não mod nem demo), usa o appid (`/grids/steam/<appid>`). Senão,
  pega **o primeiro resultado** da busca por nome. O próprio código diz que isso é fraco ("should probably
  implement fuzzy search").
- Quando há várias imagens (fundos do IGDB), a configuração `ImageSelectionPriority` escolhe entre a primeira, uma aleatória ou perguntar ao usuário.

**Manual (o usuário abre "Editar jogo → Baixar"):**
- 1º passo: um diálogo de busca (`ChooseItemWithSearch`) com o nome já preenchido. No IGDB também se
  pode digitar o id numérico do jogo.
- 2º passo: uma grade de imagens (`ChooseImageFile`) para escolher a capa, o fundo ou o ícone.

### 1.4 Formatos e proporções
- A **proporção da grade** é configurável e vem em **3:4** (`GridItemWidthRatio = 3`, `GridItemHeightRatio = 4`).
  A capa da Steam (2:3) e a do IGDB (aprox. 3:4) são exibidas com recorte ou ajuste, conforme o tema.
- O formato é o original da fonte (jpg, png, webp…). Só há conversão para `.tga` (vira `.png`) e `.exe`
  (extrai o ícone `.ico`) em `Images.ConvertToCompatibleFormat`.
- Não há redimensionamento ao salvar. O editor só **avisa** quando a imagem passa do tamanho recomendado:
  ícone 0,1 MP, capa 1 MP, fundo 4 MP (`GameDatabase.MaximumRecommended*Size`).
- Na tela, as imagens são decodificadas com largura máxima (`MaxDecodePixelWidth`) e guardadas num
  cache de memória de 100 MB (`ImageSourceManager.Cache`).

### 1.5 Onde e como guarda em disco
- `<pasta da biblioteca>\files\<GUID do jogo>\<GUID novo>.<ext>`, por exemplo
  `%APPDATA%\Playnite\library\files\3f2a…\9c41….jpg`. No banco vai só o caminho relativo.
- O download vai direto para o nome final. Se vier com 0 byte ou não puder ser convertido, o arquivo é apagado e o
  campo fica vazio.
- **Ao trocar uma imagem, a antiga é apagada** (`GamesCollection.Update` → `db.RemoveFile`). Não há backup.
- O fundo pode ficar só como URL (opção `DownloadBackgroundsImmediately`, ligada por padrão). Quando
  fica como URL, é baixado na hora de exibir para `cache\images\` com um nome derivado da URL (`HttpFileCache`).
- A opção "pular valores existentes" (`SkipExistingValues`) faz o lote só preencher o que está vazio.

### 1.6 Paralelismo, limite de taxa e falhas
- **Nada de paralelismo.** `DownloadMetadataAsync` roda **um jogo por vez**, numa única `Task.Run`
  (thread de fundo), e um campo por vez dentro de cada jogo. A UI nunca espera. Editar outro jogo durante
  o lote é permitido, porque cada jogo é relido do banco antes de ser mexido.
- **Nenhum limitador de taxa no cliente.** O ritmo sequencial já é o limite. No IGDB, quem respeita o
  limite (4 req/s) é o servidor do Playnite.
- **Sem retentativa.** `Downloader` só tenta "espelhos" em sequência. O timeout das requisições comuns é de 15 s,
  e o do IGDB é de 30 s.
- **Falha = log e segue.** Cada fonte, campo e jogo tem um `try/catch` que registra no log e passa para a
  próxima fonte ou para o próximo jogo. Não há aviso ao usuário nem fila de "tentar de novo depois".
- Dá para cancelar (`CancellationToken`) entre jogos e no meio do download do arquivo.
- User-Agent fixo: `Playnite 10`.

---

## 2. O que o Orbitals já tem (é muito)

O upstream (Boxshelf) já tem um pipeline de capas mais completo que o do Playnite para consoles, e um
seletor manual para PC. O fork só tem capas de coleções e de conquistas.

| Onde | O que faz | Fontes | Chave |
|---|---|---|---|
| `main/covers.js` (853 linhas) | Capa, contracapa, lombada e disco de **jogos de console**, em segundo plano (`main.js:1505`, tag `auto`) e sob pedido | libretro thumbnails, LaunchBox Games DB (índice baixado de ~110 MB, fatiado por console), GameTDB, Super Mario Wiki, e **SteamGridDB como último recurso** só para a capa | Só o SteamGridDB pede chave |
| `main/steamgrid.js` | Cliente SteamGridDB: posters 600×900 / 342×482 / 660×930, logos | SteamGridDB v2 | Chave do usuário (Configurações → Contas e serviços) |
| `main/steamart.js` | Capa e fundo (hero) de **jogos Steam** que o cache local da Steam não tem (`steamart.fill`, `main.js:1368`) | CDN público da Steam + `appdetails` | Nenhuma |
| `main/pccovers.js` | **Seletor manual** de capa para jogos de PC (Steam, Epic, Quiver, adicionados à mão) | Capa local da Steam, busca na loja Steam por nome, posters do SteamGridDB, arquivo do usuário | SteamGridDB opcional |
| `main/igdb.js` | Screenshots e informações (não capas) | IGDB direto | Client ID + Secret Twitch do próprio usuário |
| `main/screenscraper.js` | Capas de console por região e por hash da ROM (Art Studio) | ScreenScraper | Conta do usuário |
| `main/fork/index.js:446` | `cover.jpg` / `folder.jpg` ao lado do jogo local, copiado para `<userData>/local-covers` | Disco | — |
| `main/fork/collections.js` | Capas 1:1 de coleções (skill `capas-colecoes`), copiadas do seletor | Arquivo do usuário, presets | — |
| `main/fork/achievement-covers.js` | Reaproveita as capas acima para a tela de conquistas | — | — |

Partes boas que **o Orbitals já faz melhor que o Playnite** e que não podem se perder:
- **Correspondência estrita** (`covers.matchTitle` / `sgMatch`): só aceita nome exato ou quase exato.
  "Pikmin" nunca entra no lugar de "Pikmin 2", ao contrário do "primeiro resultado" do plugin SteamGridDB.
- **Uma imagem só vale se for imagem** (`imgcheck.isImageBuf`), gravada via `.part` e `rename`
  (`covers.js` `saveBody`). Uma página de login do Wi-Fi nunca vira capa.
- **A imagem substituída vai para `replaced\`**, nunca é apagada (`placeArt`). O Playnite apaga.
- **Retentativa e estados**: `downloadEx` (`covers.js:160`) separa `ok` / `missing` (404) / `busy`
  (5xx, 429), tenta de novo uma vez após 1,2 s e tem timeout de 45 s.
- **Limites**: `pool(games, 4, …)` (`covers.js:692`) para console; SteamGridDB com 2 requisições
  simultâneas no total, pausa pelo `Retry-After` no 429 e cache em disco (id do jogo por 7 dias, lista
  por 1 dia, "não achou" por 1 dia); IGDB uma requisição por vez a cada 300 ms.
- Pausar e cancelar a rodada (`pause` / `cancel`), e "capa escolhida pelo usuário nunca é trocada".

### 2.1 As lacunas reais

> **Correção (depois da primeira versão desta análise):** o upstream **já tem** uma passada automática
> para PC fora da Steam. `steamFill` (`main.js:1347`) casa o título dos jogos Locais, Epic, GOG, Ubisoft,
> EA e Xbox (`STORE_SRC`, `main.js:734`) com a loja da Steam (`pcgames.matchSteam`: nome normalizado exato
> ou prefixo; até 40 por rodada; "não achou" tentado de novo em 7 dias) e baixa a capa 600×900 e o hero
> do CDN (`steamart.fill`). Jogos adicionados à mão e do Quiver ficam de fora **de propósito** (o
> comentário em `main.js:731` cita "Quarantine", que ganhou a capa de outro jogo).

1. **Jogo de PC que a Steam não tem** (ou cujo nome não casa) **só ganha capa à mão** (pelo
   `pccovers`) ou pelo `cover.jpg` da pasta. O SteamGridDB só entra no seletor manual.
2. **Fundo (hero) e ícone** só vêm da Steam. Um jogo que não está na Steam fica sem fundo no Perfil
   do Jogo e no tema Console.
3. **Não há ordem de fontes por campo** que o usuário possa ver ou mudar, como a do Playnite.
4. O **IGDB não é usado para capas**, embora o `igdb.js` já consiga falar com ele.

---

## 3. O que vale copiar do Playnite

| Ideia do Playnite | Vale? | Como no Orbitals |
|---|---|---|
| Fonte por campo, com ordem | **Sim**, simplificada | Ordem fixa e documentada por tipo (capa, fundo, ícone), sem uma tela de ordenação no início |
| Id da loja primeiro, nome depois | **Sim** | appid Steam ou id da loja quando existir. Senão, nome com a correspondência estrita que já existe |
| Escada de variações de nome (romanos, "The", "&", sem subtítulo…) | **Sim**, como *alternativas* | Acrescentar a `covers.lookupNames` com cuidado: cada variação ainda precisa de casamento exato |
| Automático só preenche o vazio; manual tem 2 passos (achar o jogo → escolher a imagem) | **Sim** | O automático preenche o que falta; o `pccovers` já faz o manual, e falta o passo "trocar o jogo achado" |
| Checar se a URL existe antes de gravar | Já temos melhor | `isImageBuf` + `.part` |
| Um jogo por vez, numa thread de fundo | **Em parte** | O Orbitals não tem thread: é `net.fetch` assíncrono no processo principal. Manter o `pool` pequeno (2) e o I/O todo assíncrono |
| Guardar em `files\<id>\<guid>.ext` | **Não** | O Orbitals já tem `data\pc-covers\<id>.<ext>` e `steam-art\`. Mudar quebraria `achievement-covers` e o upstream |
| Apagar a imagem antiga ao trocar | **Não** | Regra 6 do AGENTS.md e `safe-file-operations`: mover para `replaced\` |
| Fundo guardado só como URL, baixado ao exibir | **Não** | A TV pode estar sem rede. Baixar na passada |
| Proxy IGDB do Playnite (`api2.playnite.link`) | **Nunca** | É um serviço do Playnite, com a chave dele. Usá-lo seria se passar por ele |
| Sem retentativa, sem aviso de falha | **Não** | Manter `downloadEx` e marcar "sem capa, tentar depois" |

---

## 4. Riscos

### 4.1 Licença e termos das fontes
- **Playnite e PlayniteExtensions: MIT.** Podemos copiar ideias e até trechos, com o aviso de copyright.
  O código é C#, então na prática só copiaremos a lógica.
- **Plugin SteamGridDB (`cooperate/SteamGridDBMetadata`): sem licença.** Não copiar código. Já temos o nosso `steamgrid.js`.
- **IGDB (Twitch):** exige que cada app tenha a própria chave Twitch e é limitado a 4 req/s. O uso comercial
  depende de um acordo com a Twitch. Hoje o `igdb.js` usa a chave **do usuário**, o que mantém o Orbitals fora do problema.
  Embutir uma chave nossa no app **vazaria o segredo** (o app é aberto) e nos tornaria responsáveis pelo limite de todos os usuários.
- **SteamGridDB:** a arte é da comunidade e cada imagem tem um autor. A API exige a chave de cada
  usuário. Mostrar o autor no seletor (o `pccovers` já faz) é a boa prática.
- **CDN da Steam e LaunchBox:** sem chave, mas a arte tem direitos autorais das editoras. Uso pessoal, no
  PC do próprio usuário, sem redistribuir: o mesmo que o upstream já faz.

### 4.2 Limite de taxa
- O SteamGridDB não publica um número, mas responde 429. O `steamgrid.js` já pausa pelo `Retry-After`
  (de 30 a 600 s). Uma passada automática sobre centenas de jogos locais precisa usar **o mesmo módulo** (a
  mesma fila de 2), nunca um cliente novo.
- IGDB: 4 req/s. O `igdb.js` já espaça 300 ms e serializa.
- Busca na loja da Steam por nome: endpoint público sem limite publicado. Usar cache de "não achou" (1
  dia) e um ritmo baixo, como o upstream faz.
- **Passada automática não pode competir com o jogo aberto.** Pausar enquanto um jogo roda (rede e disco).

### 4.3 I/O no processo principal (a regra que mais pesa)
- O `pccovers.js` do upstream tem I/O síncrono em funções chamadas por IPC e por `buildLibrary`:
  `cover()` faz até 3 `statSync` por jogo (`pccovers.js:25`), `clear()` usa `unlinkSync`, `save()` e `thumb()` usam
  `mkdirSync`. Num disco de rede, com centenas de jogos, isso trava a janela da TV. **Código novo do fork
  não pode chamar isso dentro de um laço.** Ou o fork tem a própria versão assíncrona, ou é feito um gancho
  `// [FORK]` mínimo. Isso entra como decisão.
- O índice do LaunchBox (~60 MB em JSON) já é fatiado e lido sob demanda. Não carregá-lo inteiro só para PC.
- Decodificar e redimensionar imagem no processo principal (`nativeImage`) é caro. O Playnite não
  redimensiona ao salvar, e o Orbitals também não deveria. A tela já recorta com `object-fit`.
- Gravar no `.part` e depois `rename` (assíncrono). Gravar o cache de busca com debounce, como o `steamgrid.js` faz.

### 4.4 Outros
- **Capa errada é pior que nenhuma capa** numa TV (salta aos olhos). Por isso o automático deve aceitar
  só correspondência exata. O resto fica para o seletor manual.
- Conteúdo NSFW e "humor" do SteamGridDB: o `steamgrid.js` já filtra (`nsfw=false&humor=false`).
- Chaves nunca em log nem em URL (o `steamgrid.js` e o `igdb.js` já seguem isso; o código novo deve seguir também).

---

## 5. Recomendação resumida
Não criar um "segundo pipeline". Criar em `main/fork/` uma **passada automática para jogos de PC sem
capa** (Jogos Locais, adicionados à mão, lojas sem arte local), que **reusa** `steamgrid.js`,
`pcgames.steamSearch`, `covers.matchTitle` e a gravação segura. A passada preenche só o que está vazio
(capa 2:3 e fundo), roda em segundo plano com pausa durante o jogo, e deixa os casos ambíguos para o
seletor manual que já existe. A ordem de fontes copia a lógica do Playnite: id da loja → Steam (sem
chave) → SteamGridDB (chave do usuário) → IGDB (chave do usuário).

---

## 6. Decisões para o dono (fechadas, recomendação primeiro)

**D1. Quais jogos a passada automática cobre?**
- **(A) Recomendado:** só os jogos de PC sem capa (Jogos Locais, adicionados à mão, Quiver, Epic/GOG sem arte local). Os consoles já têm o `covers.js`.
- (B) PC + reprocessar consoles com o SteamGridDB quando o `covers.js` não achar nada.
- (C) Só melhorar o seletor manual, sem passada automática.

**D2. Que imagens baixar?**
- **(A) Recomendado:** capa vertical (2:3) e fundo (hero 16:9).
- (B) Só a capa.
- (C) Capa, fundo, ícone e logo.

**D3. Ordem das fontes para a capa**
- **(A) Recomendado:** id da loja (Steam/local) → loja da Steam por nome (sem chave) → SteamGridDB (se o usuário tiver chave) → IGDB (se o usuário tiver chave Twitch).
- (B) SteamGridDB primeiro (mais variedade, mas exige chave e a arte é da comunidade).
- (C) Só fontes sem chave (Steam).

**D4. Chaves de API**
- **(A) Recomendado:** só as chaves do próprio usuário (as que já existem em Contas e serviços). O app não embute chave nenhuma e nunca usa o servidor do Playnite.
- (B) Embutir uma chave do Orbitals para o SteamGridDB (risco de vazar, limite dividido por todos).

**D5. Quando a correspondência por nome não é exata**
- **(A) Recomendado:** não baixa. O jogo fica marcado "sem capa — escolher" e aparece no seletor manual com as opções já buscadas.
- (B) Baixa o melhor candidato e marca como "automática, confira".
- (C) Pergunta na hora (interrompe o usuário na TV).

**D6. Quando a passada roda**
- **(A) Recomendado:** depois da varredura da biblioteca, em segundo plano, com pausa automática enquanto um jogo está aberto e um botão "Buscar capas agora" nas Configurações.
- (B) Só no botão.
- (C) Em toda inicialização.

**D7. O que pode ser substituído**
- **(A) Recomendado:** a automática só preenche o que está vazio. Nunca troca uma capa escolhida pelo usuário, nem o `cover.jpg` da pasta. Uma troca feita no seletor move a antiga para `replaced\`.
- (B) A automática também troca capas de baixa resolução (como o "HD" dos consoles).

**D8. Onde gravar**
- **(A) Recomendado:** reusar o lugar atual: `data\pc-covers\<id>.<ext>` para a capa e uma pasta nova `data\pc-heroes\<id>.<ext>` para o fundo. Assim, `achievement-covers` e o upstream continuam achando a capa.
- (B) No estilo do Playnite: `data\game-art\<id>\<guid>.<ext>`, com um índice em JSON.

**D9. I/O síncrono do `pccovers.js` (upstream)**
- **(A) Recomendado:** o fork usa uma lista assíncrona da pasta `pc-covers` (uma `readdir` por passada, como o `artLister` do `covers.js`) e não chama `pccovers.cover()` dentro de laço. O upstream fica intocado.
- (B) Gancho `// [FORK]` no `pccovers.js` para torná-lo assíncrono (toca o upstream e aumenta o risco de conflito no merge).

**D10. Ritmo e falhas**
- **(A) Recomendado:** 2 jogos por vez, a mesma fila do `steamgrid.js`, pausa pelo `Retry-After` no 429, timeout de 45 s, uma retentativa. "Não achou" é tentado de novo depois de 7 dias, e "erro de rede" no dia seguinte. No fim, um aviso único na central de notificações ("12 capas novas, 3 para escolher").
- (B) 4 por vez, como os consoles.

**D11. Formato e tamanho**
- **(A) Recomendado:** grava o formato original (jpg/png/webp), sem converter nem redimensionar no processo principal. Recusa o que não for imagem e o que passar de 25 MB. Prefere a capa de 600×900 (a Steam 2x tem 1200×1800).
- (B) Reduzir tudo para no máximo 1200 px, fora do processo principal (custo de implementação maior).

**D12. Importar capas que o usuário já tem no Playnite**
- **(A) Recomendado:** não nesta iniciativa (exige ler o banco LiteDB do Playnite). Fica anotado como ideia futura.
- (B) Sim, ler `%APPDATA%\Playnite\library\files\` pelo `playnite-import.js`.

**D13. Branch e ambiente de teste**
- **(A) Recomendado:** branch `feat/capas-auto-pc`, ambiente com `userData` separado (cópia de uma biblioteca com ~30 jogos locais sem capa, incluindo nomes com romanos, subtítulos e "&") e uma chave SteamGridDB de teste do dono.
- (B) Outro nome ou outro ambiente, definidos pelo dono.

---

## 7. Próximo passo
O dono aceitou todas as recomendações em 28/11/2026. O plano é `docs/CAPAS-AUTO-PLAN.md`.

(Texto original:) Quando o dono responder a seção 6, criar `docs/CAPAS-AUTO-PLAN.md` no molde do
`docs/TEMA-CONSOLE-PLAN.md`: decisões numeradas, fatias pequenas (sugestão: F1 lista assíncrona e marcação
"sem capa"; F2 passada automática só com Steam; F3 SteamGridDB e IGDB; F4 fundo/hero; F5 aviso na central
e "escolher" no seletor) e o ambiente de teste.
