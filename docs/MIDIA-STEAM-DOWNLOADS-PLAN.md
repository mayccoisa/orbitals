# Mídia Universal & Central de Downloads Steam · Plano da Iniciativa

Iniciativa: integrar controle universal de mídia + mixer de volume por app no **System Guide** (Parte 1) e uma **Central de Downloads & Atualizações da Steam** com biblioteca de jogos não instalados e gatilhos `steam://` (Parte 2), para uma release dedicada do **Orbitals Game**.

Branch: `feat/midia-steam-downloads` (criada a partir de `main` v1.6.8, worktree isolado em `produtos/meu-hub-midia-steam`).
Decisões fechadas com o dono em 26/11/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Branch dedicada `feat/midia-steam-downloads` criada a partir de `main` (v1.6.8), em worktree próprio, sem tocar no checkout de `feat/tema-console`. | Q1 |
| D2 | **Parte 1 (Mídia Universal):** mini-player (WinRT SMTC) e mixer de volume por aplicativo (WASAPI `ISimpleAudioVolume`) moram no **System Guide** (`renderer/home.html` / `home.js`), funcionando no overlay sobre jogos e na tela inicial, nos **dois temas** (Padrão e Console). | Q2 |
| D3 | **Parte 2 (Jogos Steam não instalados):** exibidos na Biblioteca com filtro `Instalados / Todos`, carregados via **Steam Web API** (`IPlayerService/GetOwnedGames/v1`) usando o `SteamID64` já detectado em `loginusers.vdf` + **Steam Web API Key** opcional configurável pelo usuário (armazenada criptografada via `safeStorage` quando disponível). Sem API key configurada, o recurso degrada graciosamente (mostra apenas instalados + monitoramento de downloads/updates). | Q3 |
| D4 | **Parte 2 (Gatilhos Steam):** ações `Instalar`, `Atualizar / Validar`, `Desinstalar` e `Abrir na Steam` usam o protocolo `steam://` com allowlist estrita no main process (`appid` numérico validado, sem strings livres do renderer). Zero login extra. | Q4 |
| D5 | **Parte 2 (Acesso à Central de Downloads):** painel/modal acessível por ícone na barra superior (nos dois temas), atalho no **System Guide**, badge na capa dos jogos com atualização/download ativo e notificação nativa ao concluir download ou atualização. | Q5 |

## Arquitetura (regras do fork)

- Todo código novo vive em `main/fork/` e `renderer/fork/` (além dos pontos já pertencentes ao fork: `main/fork/system-guide.js`, `main/fork/index.js`, `renderer/home.js`, `renderer/home.css`, `preload.js`, `preload-home.js`).
- **Zero I/O síncrono** em handlers IPC ou watchers (`fs.promises`, `fs.watch` com debounce).
- **Segurança IPC:**
  - `steam://` só aceita ações da allowlist (`install`, `uninstall`, `validate`, `run`, `open/downloads`) com `appid` validado (`/^\d{1,10}$/`).
  - Steam Web API Key nunca volta em claro para logs; salva criptografada via `safeStorage` (com fallback seguro se indisponível em testes Node).
  - Todo texto vindo de SMTC (título/artista/app) ou Steam (nome de jogo) escapado com `FORK_ESC` / `esc()` antes de `innerHTML`.
  - Capas de jogos não instalados vêm apenas de `https://shared.cloudflare.steamstatic.com` / `https://cdn.cloudflare.steamstatic.com` (já permitidos na CSP).
- **Isolamento de input:** modal de Downloads usa `FORK_MODAL.open(...)`, fecha via `_fkClose` e respeita `_fkHandleAction`.

## Fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| **1** | **Back-end Mídia Universal (`main/fork/system-guide.js` + `main/fork/index.js` + `preload-home.js`):** leitura WinRT SMTC (sessão ativa, título, artista, app, status play/pause, capa base64 reduzida), comandos `mediaControl` (playPause, next, prev), listagem e controle de sessões de áudio por processo via WASAPI (`IAudioSessionManager2` + `ISimpleAudioVolume`: listar apps com áudio ativo, setar volume/mute por PID). Testes unitários em `tests/fork/media-guide.test.js`. | A |
| **2** | **UI Mídia Universal no System Guide (`renderer/home.js` + `renderer/home.css`):** cartão "Tocando agora" na aba Início do Guide (com Play/Pause, Anterior, Próxima controláveis no gamepad/teclado/mouse) + subview/seção "Mixer de aplicativos" dentro de Áudio para ajustar volume individual de cada app (ex.: Spotify/Chrome vs Jogo) e mutar/desmutar. | A |
| **3** | **Back-end Central de Downloads & Biblioteca Steam (`main/fork/steam-downloads.js` + `main/fork/index.js` + `preload.js` + `preload-home.js`):** scanner assíncrono + `fs.watch` de `appmanifest_*.acf` (`StateFlags`, `BytesDownloaded`/`BytesToDownload`, `BytesStaged`/`BytesToStage`), leitura incremental de velocidade em `logs/content_log.txt`, busca e cache de jogos da conta via Steam Web API (`GetOwnedGames`), gatilhos `steam://` com allowlist, integração com `notifications.js` ao concluir download/update. Testes unitários em `tests/fork/steam-downloads.test.js`. | B |
| **4** | **UI Central de Downloads Steam (`renderer/fork/downloads/steam-downloads-ui.js` + hooks mínimos na barra dos dois temas, Guide e Biblioteca):** modal de Downloads/Atualizações (fila ativa com progresso/velocidade, pendentes, concluídos, configuração da Steam Web API Key), botão com contador na barra superior (Tema Padrão e Tema Console), atalho no System Guide, badges de update/download nas capas e filtro `Instalados / Todos` na Biblioteca Steam/PC. | B |

## Ambiente de teste

- **Testes automatizados (Node):** `node --test tests/fork/wiring.test.js tests/fork/media-guide.test.js tests/fork/steam-downloads.test.js` + suíte completa `tests/fork/*.test.js`.
- **Teste manual isolado (sem tocar `data\` real):** rodar com `ORBITALS_DATA_DIR` apontando para pasta temporária (`dev-data\`) ou `dev-window.bat`.

## Próximo passo

Todas as 4 fatias (Partes 1 e 2) foram implementadas no worktree `meu-hub-midia-steam` (branch `feat/midia-steam-downloads`) sem commit. Aguardando validação manual do dono (Spotify/YouTube Music no System Guide + Downloads/Atualizações Steam nos dois temas) para aval de commit, merge na `main` e release. Depois seguimos para Parte 3 (integração dedicada YT Music / Spotify) e Parte 4 (Discord).
