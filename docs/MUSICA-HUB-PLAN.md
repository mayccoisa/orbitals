# Música Integrada (YouTube Music + Spotify) · Plano da Iniciativa

Iniciativa: integrar **YouTube Music** (player oficial embutido em segundo plano via `WebContentsView`) e **Spotify** (UI 100% nativa no padrão `guia.md` via Spotify Web API OAuth2 PKCE + Spotify Connect) em uma página dedicada **Música** no **Orbitals Game**.

Branch: `feat/musica-hub` (criada a partir de `main` v1.7.1).
Decisões fechadas com o dono em 26/11/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | Página nativa dedicada **Música** (`.fkc-host` no Tema Console com `LT/RT`, `#fkContent` no Tema Padrão), acessível por ícone na barra superior nos dois temas e atalho no System Guide. As 5 paradas de `LB/RB` do Tema Console ficam intactas. | Q1 |
| D2 | **YouTube Music:** embutido na página via `WebContentsView` isolado (`partition: 'persist:orbitals-ytmusic'`, User-Agent Chrome padrão, allowlist de domínios Google/YouTube Music). Login Google persistido, sem Widevine. | Q2 |
| D3 | **Spotify:** UI 100% nativa seguindo `guia.md` (playlists, músicas curtidas, busca, seletor de dispositivo Spotify Connect e controles de reprodução) via Spotify Web API + OAuth2 PKCE (`http://127.0.0.1:43821/callback`) com `Client ID` configurável e tokens criptografados via `safeStorage`. | Q3 |
| D4 | **Segundo plano contínuo:** ao sair da página de Música ou abrir um jogo, o `WebContentsView` do YouTube Music é ocultado mantendo o áudio tocando continuamente; botão explícito **Encerrar player** destrói a view para liberar RAM. | Q4 |

## Arquitetura

- Back-end: `main/fork/music-hub.js` ligado em `main/fork/index.js` + `preload.js`.
- Front-end: `renderer/fork/music/music-ui.js` + `renderer/fork/music/music.css` ligados em `renderer/fork/theme/console.js`, `renderer/fork/layouts/platform-hub.js`, `renderer/home.js`, `renderer/app.js` e `renderer/index.html`.
- Segurança: `WebContentsView` com `contextIsolation: true`, `nodeIntegration: false`, allowlist de navegação (`music.youtube.com` + auth Google), PKCE SHA-256 com `state` aleatório, tokens criptografados via `safeStorage`, capas do Spotify restritas aos domínios oficiais (`*.scdn.co`, `*.spotifycdn.com`) na CSP.
- Testes: `tests/fork/music-hub.test.js` + `tests/fork/wiring.test.js` + regressão completa.
