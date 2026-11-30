# Recompilações e RecompLauncher · decisões e fatias

Iniciativa: a plataforma **Recompilações** do Orbitals passa a se comportar como o RecompLauncher. Ela mostra os
recomps instalados, sabe a versão de cada um e avisa quando sai versão nova, inclusive nas pastas manuais.
Branch: `feat/recomp-launcher`.
Decisões fechadas com o dono em 30/11/2026, por grilling.

## Como o RecompLauncher funciona (lido no PC do dono em 30/11/2026, só leitura)

É um app Tauri (`recomplauncher.exe`, com a pasta do programa dentro da biblioteca). O desenho é o mesmo do Quiver
Launcher 4, que o upstream já lê em `main/pcgames.js`.

- **Dados** em `%APPDATA%\com.recomplauncher.app\`:
  - `library.json`: `format: 4`, cerca de 9 MB, porque guarda também a lista de ROMs que ele achou.
    - `settings.library_dir` é a pasta onde ele instala, no PC do dono `J:\Recomp Launcher`.
    - `settings.check_updates` liga a checagem de atualização.
    - `installed` tem uma entrada por jogo (56 no PC do dono), com estes campos:
      - `id`, `name`, `repo` (`dono/repositório` no GitHub), `tag` e `version` instalados;
      - `path` (pasta do jogo), `exe`, `asset` (o zip baixado), `sha256`, `verified`, `files` (lista do que ele extraiu);
      - `installed_at`, `updated_at`, `played_secs`, `last_played`, `sessions` (`[início, segundos]`);
      - `auto_update`, `args`, `mode`, `setup`/`set_up` (jogos que pedem os arquivos do jogo original);
      - `prev_tag` (versão anterior).
  - `downloads.json`: fila de downloads.
  - `saves\`: os saves dos jogos.
  - `launcher-trail.log`: o log dele.
  - `cache\releases\<dono>__<repo>.json`: a **resposta da API de Releases do GitHub** (`tag_name`, `assets[]` com
    `name`, `size`, `digest: sha256:…`, `browser_download_url`), com `.json.tag` guardando `etag`/`modified`. São 711
    repositórios em cache.
  - `cache\pc-catalog.json`: o catálogo do site recomplauncher.com, com nome, gênero, plataformas e capa de cada recomp.
- **Atualização:** para cada jogo ele pergunta pelas releases do `repo` (primeiro o site dele, e o GitHub direto quando
  o site está lento, como diz o log) e compara o `tag_name` mais novo com o `tag` instalado. Para instalar:
  1. baixa o `asset` da release;
  2. confere o `sha256`;
  3. extrai na pasta do jogo e guarda a lista de arquivos em `files`;
  4. o `prev_tag` permite voltar à versão anterior.
- **Pastas manuais do dono:**
  - `J:\Recomps` tem versões P2P e zips soltos, por exemplo `OrbitalsPCRecomp-0.1.5\` e, ao lado, os zips
    `OrbitalsPCRecomp-0.1.5-windows-x64.zip` e `OrbitalsPCRecomp-0.1.6-windows-x64.zip`. Isso é uma versão nova parada
    na pasta.
  - `F:\Recomp` tem só P2P e fica fora (D2).

Consequência para o Orbitals: a primeira etapa pode **comparar versões sem rede**. Basta ler o `tag` instalado em
`library.json` e o `tag_name` mais novo em `cache\releases\`, que o próprio RecompLauncher mantém. O Orbitals só
pergunta ao GitHub quando esse cache estiver velho.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Em duas etapas.** Etapa 1: o Orbitals lê a biblioteca do RecompLauncher, mostra os jogos em Recompilações com a versão e avisa **Atualização disponível**; o botão **Atualizar** abre o RecompLauncher. Etapa 2: o Orbitals **baixa e instala sozinho** pelo GitHub, do mesmo jeito que ele (asset da release, conferência do sha256, extração, versão anterior guardada). | Dono, 30/11 |
| D2 | **Pastas acompanhadas:** a biblioteca do RecompLauncher (lida de `settings.library_dir`, hoje `J:\Recomp Launcher`) e a pasta manual `J:\Recomps`. Outras pastas se adicionam em Configurações → Recompilações. Nenhum caminho fixo no código: o padrão vem do `library.json` e as manuais são configuração. | Dono, 30/11 |
| D3 | **Pastas manuais: detectar versão nova.** Quando aparece na pasta um zip ou uma pasta do mesmo jogo com versão maior (por exemplo, `-0.1.6` ao lado de `-0.1.5`), o Orbitals avisa **Versão nova encontrada** e oferece **extrair e trocar**, com backup da versão atual antes e abortando se o backup falhar. | Dono, 30/11 |

### Decisões provisórias (o dono confirma no teste da fatia)

- **P1 · Só leitura na etapa 1.** O Orbitals nunca escreve nos arquivos do RecompLauncher. Na etapa 2, quando o Orbitals
  atualiza um jogo da biblioteca dele, o RecompLauncher passa a ver uma pasta mais nova que o `tag` que ele registrou.
  Opções: (a) o Orbitals só atualiza jogos que ele mesmo instalou e, para os do RecompLauncher, continua abrindo o
  RecompLauncher; (b) o Orbitals atualiza o `library.json` do mesmo jeito que ele. Proposta: **(a)**, decidida antes da
  etapa 2.
- **P2 · Frequência.** O cache do RecompLauncher é lido quando a plataforma abre e a cada 30 min com o app parado. O
  GitHub direto (com `ETag`, que não gasta o limite da API quando nada mudou) roda no máximo a cada 6 h, dois
  repositórios por vez, e nunca durante um jogo.
- **P3 · Horas jogadas.** As horas que o RecompLauncher registrou (`played_secs`, `sessions`) somam com as do Orbitals no
  perfil do jogo, sem contar duas vezes a mesma sessão (mesmo início ± 2 min).
- **P4 · Jogos que pedem setup** (`exe: null` ou `mode`/`setup` pendente, por exemplo Astral Chain e Mario Party
  Superstars) aparecem com **Configurar no RecompLauncher** em vez de Jogar.
- **P5 · Capas e dados** vêm do `pc-catalog.json` (capa, gênero, ano, plataforma original) quando o jogo estiver lá. Se
  não estiver, valem as capas automáticas do Orbitals.

## Fatias

1. **Leitor da biblioteca (etapa 1).** `main/fork/recomp-launcher.js` (novo):
   - acha `%APPDATA%\com.recomplauncher.app\library.json` (`app.getPath('appData')`) e lê de forma assíncrona;
   - o parse do arquivo de 9 MB roda fora da thread principal (worker) e só quando o `mtime` muda;
   - monta `{ id: 'rl-<id>', title, exe, dir, version, repo, playedSecs, needsSetup }`.

   Os jogos entram na plataforma Recompilações, sem duplicar os que já vêm do Quiver ou dos jogos manuais (mesmo
   `exe`). Jogar inicia pelo `exe` registrado, como os jogos do Quiver hoje.

   Testes com um `library.json` de exemplo em pasta temporária: formato 4, campo faltando, arquivo truncado, `exe`
   inexistente.
2. **Aviso de atualização (etapa 1).**
   - Compara o `tag` instalado com o `tag_name` mais novo de `cache\releases\`, ignorando pré-release e rascunho.
     Quando o cache está velho, pergunta ao GitHub (P2).
   - Mostra o selo **Atualização disponível** no card e no perfil do jogo, com a versão instalada e a nova.
   - Grava uma notificação "Nova versão de X" (`notificacoes`), uma por versão.
   - O botão **Atualizar** abre o RecompLauncher (`recomplauncher.exe`, achado na biblioteca, por allowlist e nunca
     com caminho vindo da tela).
3. **Pastas manuais (D3).**
   - Configurações → Recompilações lista as pastas acompanhadas; a manual inicial é `J:\Recomps`, configurável.
   - Varredura assíncrona, com profundidade limitada, sob demanda e a cada 30 min parado.
   - Agrupa por nome sem versão (o `fileGameKey` de `util/game-identity.js`, estendido para `-x.y.z`) e compara versões
     semânticas.
   - **Versão nova encontrada** mostra o botão **Extrair e trocar**:
     1. backup da pasta atual;
     2. extrai o zip numa pasta temporária ao lado;
     3. troca com rename atômico;
     4. guarda a anterior por 7 dias.

     Qualquer falha aborta (`safe-file-operations`).
4. **Instalação pelo Orbitals (etapa 2, D1).**
   - Busca a release no GitHub, escolhe o asset (Windows x64, `.zip`, e o mesmo padrão de nome do asset atual quando
     houver), baixa com progresso na tela de downloads e confere o `digest` sha256.
   - Extrai e troca com backup, do mesmo jeito da fatia 3, guarda a versão anterior e oferece **Voltar para a versão
     anterior** no perfil do jogo.
   - Os saves do RecompLauncher (`saves\`) e as pastas de save dentro do jogo nunca são sobrescritos.
   - Escopo conforme P1.
5. **Acabamento.** Atualização automática por jogo, opcional, como o `auto_update` dele. Casos novos no mapa de
   interações e revisão dos dois agentes revisores (rede, caminhos, `shell`, operação destrutiva).

O dono testa a cada duas fatias (1+2, depois 3+4).

## Ambiente de teste

- Nunca o `data\` real e nunca a pasta real do RecompLauncher para teste que escreve.
- Fatias 1–2: copiar `library.json` e alguns `cache\releases\*.json` para uma pasta isolada e apontar o leitor para ela
  por variável de ambiente de teste.
- Fatias 3–4: uma pasta de recomps falsa com zips de exemplo, criada pelo teste. A rede do GitHub é simulada nos testes
  de módulo, e só o teste manual do dono usa um repositório real, escolhido por ele.

## Riscos

- **Arquivo de 9 MB**: parse na thread principal travaria a tela (ver `docs/TRAVADAS-PLAN.md`). O plano é worker e
  cache por `mtime`.
- **Limite da API do GitHub** (60 por hora sem token): `ETag`, cache do próprio RecompLauncher primeiro e no máximo a
  cada 6 h.
- **Asset errado na etapa 2** (Linux, debug, fontes): só instala com confirmação quando o nome não bate com o padrão
  do asset atual.
- **Formato do RecompLauncher mudar** (`format` diferente de 4): o leitor recusa, registra no log e mostra os jogos
  como manuais, sem quebrar a plataforma.

## Estado

30/11/2026: decisões fechadas, plano escrito. Branch `feat/recomp-launcher`, a partir da `main` (v1.12.0), no worktree
`.claude/worktrees/recomp-launcher`.

**Fatia 1 pronta, sem commit:**
- `main/fork/recomp-launcher.js` + `recomp-launcher-worker.js`:
  - lê `library.json` numa thread separada, de novo só quando o tamanho ou a data mudam;
  - confere a cada 5 min, com uma checagem simples do arquivo;
  - aceita `exe` relativo ou absoluto; jogos sem `.exe` vão para `pending()` (P4); some quem não tem mais o programa.
- `main/fork/index.js`: o leitor começa 2,5 s depois do boot; `recompShelfEntries(existentes)` tira os jogos com o mesmo
  programa de outra fonte (Quiver, adicionados à mão).
- Ganchos `[FORK]` no `main.js`:
  - prateleira `recomp` ("Recompilações") e entrada na lista de jogos para iniciar por id;
  - pasta do jogo vigiada (o `Launcher.exe` que passa para o jogo), mensagem "Confira no RecompLauncher" e nome no
    menu Home;
  - entrada no buscador de capas em lote.
- `recomp` entrou nas listas de prateleiras de PC: atividade, Cofre, Hub, metadados da plataforma e rótulo da fonte nos
  detalhes.
- Verificação:
  - **testes:** 231/233, só as 2 falhas conhecidas, 7 testes novos em `tests/fork/recomp-launcher.test.js`;
  - **roteiro:** 35 passaram, 4 falhas conhecidas, nenhuma nova;
  - **biblioteca real** (só leitura): 47 jogos na prateleira e 9 aguardando configuração, lidos em 205 ms com atraso
    máximo de 9 ms na thread principal;
  - **app isolado no tema Console:** a plataforma Recompilações aparece com os 47 jogos.
- Não verificado:
  - **régua de performance:** a CPU estava em 100% por uma preparação do RecompLauncher (o `python` do
    OrbitalsPCRecomp), e o boot não fechou a medição duas vezes. Rodar `scripts/perf/medir.mjs` com o PC livre.
  - **abrir um recomp pela prateleira:** não testado, para não iniciar um jogo real no meio do teste.

**Notado para a fatia 2:**
- O card da plataforma usa o logo do Windows (`brandStyle: 'local'`), e o ideal é um logo próprio.
- As horas aparecem "- h" porque as do RecompLauncher ainda não somam (P3).
- Os cards dizem APP e as capas são as geradas, sem as do `pc-catalog.json` (P5).

**Próximo passo:** o dono testa a prateleira e abre um recomp. Depois vem a fatia 2: aviso de atualização pelo
`cache\releases`, botão que abre o RecompLauncher, horas somadas, capas do catálogo e logo da plataforma.
