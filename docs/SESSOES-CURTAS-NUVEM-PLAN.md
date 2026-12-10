# Plano — Sessões curtas (< 5 min) na nuvem por escolha do usuário

Iniciativa: permitir que sessões menores que 5 minutos (`< 300 s`), que continuam **apenas locais por padrão**, possam ser enviadas manualmente para a conta na nuvem (Hub Cloud) tanto ao fim da sessão quanto pela tela de Atividades, nos modos Desktop e Console.

## Decisões tomadas com o dono (10/12/2026)

1. **D1 — Padrão continua local:** sessões com `durationSec < 300` nunca sobem automaticamente para o Hub Cloud.
2. **D2 — Opt-in por sessão (`includeInCloud: true`):** campo booleano opcional salvo no registro da sessão em `activity-sessions.json`. Quando `true`, `hub-sync.js` passa a exportar essa sessão mesmo abaixo de `MIN_SESSION_SECONDS`, e `activity.cloudSyncStatus()` muda de `'short'` (`Apenas local (< 5 min)`) para `'pending'` (`Aguardando sincronização`) até o sync gravar `syncedAt` (`'synced'`).
3. **D3 — Canal IPC `fork:activity:includeInCloud`:** valida `gameId` (string até 1024 chars), `startedAt` (inteiro > 0) e `include` (boolean, default `true`), atualiza a sessão em `activity.js`, e quando `include === true` e a conta Hub Cloud está vinculada (`hubSync.hasKey()`), dispara `hubSync.syncNow({ reason: 'short-session-optin' })` em segundo plano sem travar a UI.
4. **D4 — Fim da sessão (Resumo da Sessão):** no modal de Resumo da Sessão (Console: `console-notifications.js`, que já abre ao fim da sessão; Desktop: `notifications-popover.js`, ao clicar no aviso/sessão), se `cloudSync.status === 'short'`, exibir o botão **"Enviar para a nuvem"**. Ao acionar, marca `includeInCloud: true`, dispara sync se conectado e atualiza o selo na hora.
5. **D5 — Atividades (Desktop e Console):** além de abrir o Resumo da Sessão, sessões curtas (`status === 'short'`) mostram ação direta **"Enviar à nuvem"** na própria linha em Atividades (`dashboard.js` no Desktop e `console-profile.js` no Console), sem precisar abrir o modal.
6. **D6 — Backend do Hub Cloud:** aceita qualquer sessão enviada pelo Orbitals (o filtro `< 300 s` existia só no cliente).

## Fatias

### Fatia 1 — Backend, IPC e testes de unidade
- `main/fork/activity.js`:
  - Preservar `includeInCloud: true` em `normalizeSession()`.
  - Nova função `setSessionCloudInclude(gameId, startedAt, include = true)` com persistência atômica e atualização de `cloudSyncStatus()` para respeitar `session.includeInCloud === true`.
  - Incluir `cloudSync` (ou `includeInCloud`) nos itens de `richOverview().recentSessions` para que a UI de Atividades saiba imediatamente se uma sessão curta já foi marcada ou sincronizada.
- `main/fork/hub-sync.js`:
  - Em `buildPayload()`: permitir a sessão quando `secs >= MIN_SESSION_SECONDS || s.includeInCloud === true`.
- `main/fork/index.js` + `preload.js`:
  - Registrar handler `fork:activity:includeInCloud` e expor `activityIncludeInCloud` no `preload.js` (mantendo `tests/fork/wiring.test.js` verde).
- `tests/fork/short-sessions-cloud.test.js`:
  - Cobertura de: padrão `< 5 min` fora do export, `includeInCloud: true` incluído no export, `cloudSyncStatus` (`short` → `pending` → `synced`), validação de entrada inválida e tolerância de timestamp.

### Fatia 2 — UI (Desktop + Console), i18n e Prova Real
- `renderer/fork/notifications/notifications-popover.js` (Desktop: modal de Resumo da Sessão): botão **"Enviar para a nuvem"** quando `cloudSync.status === 'short'`.
- `renderer/fork/theme/console-notifications.js` (Console: modal de Resumo da Sessão): botão **"Enviar para a nuvem"** navegável por controle (`data-fx`) quando `cloudSync.status === 'short'`.
- `renderer/fork/activity/dashboard.js` (Desktop: Atividades → Sessões recentes): botão inline **"Enviar à nuvem"** nas linhas de sessões curtas (`< 5 min`, ainda não sincronizadas/marcadas).
- `renderer/fork/theme/console-profile.js` (Console: Perfil → Atividades → Sessões recentes): botão/ação **"Enviar à nuvem"** nas linhas de sessões curtas (`data-fx`, navegável por controle).
- Dicionário EN (`renderer/fork/i18n/en/`): traduções das novas strings visíveis.
- Prova real (Travas 1, 2 e 3): checagem real no DOM renderizado e prints em Desktop e Console com sessão `< 5 min` semeada em `ORBITALS_DATA_DIR` isolado.

## Ambiente de teste
- Testes de unidade em `fs.mkdtempSync(os.tmpdir())`.
- Verificação visual e Playwright em pasta temporária isolada via `ORBITALS_DATA_DIR`, nunca tocando `data/` real.
