# Plano — Polimento Geral, Feedback de Segundo Plano, Tema Raro (Aniki) e Modelos de Perfil

Branch: `feat/polimento-tema-raro-perfis`

## Decisões fechadas com o dono
1. **Tema Raro (Aniki ReMake)**: trazer **Aureum Rift** (dourado/obsidiana + `Montserrat`) como tema raro principal e **Matrix Terminal** (verde terminal + `Monofonto`) como 2ª variante rara. Ativação por sorteio raro na entrada da sessão (somente na sessão atual), Konami Code e botão de teste/ativação em Configurações.
2. **Modelos de Perfil**: 3 modelos visuais salvos por conta (`classic`, `showcase`, `collector`), funcionando tanto no **Console** quanto no **Desktop**.
3. **Animações**: polimento estilo console (transições de view, sheen na capa focada, entrada escalonada e micro-interações), respeitando `prefers-reduced-motion` e opção "Reduzir animações" em Configurações.
4. **Feedback de segundo plano**: pílula discreta de atividade na barra superior (Console e Desktop) para tarefas em andamento + toast sutil ao concluir ou falhar.

## Orçamento e restrições
- **0 KB adicionados à abertura (`abertura_kb`)**: todos os novos scripts/CSS são carregados após o primeiro frame / sob demanda por `renderer/fork/layouts/manager.js`.
- **< 60 KB** por arquivo novo.
- **Fontes offline**: `Montserrat` e `Monofonto` servidas localmente de `renderer/fork/lucky-theme/fonts/` apenas quando o tema raro ativa.
- **i18n**: 100% das strings em `t()` com traduções em `renderer/fork/i18n/en/`.
- **Segurança/estabilidade**: `root.FORK_HUB` em módulos testados no Node, zero I/O síncrono em IPC, zero `catch {}` vazio.

## Fatias de entrega

### Fatia 1 — Feedback de atividades em segundo plano
- `main/fork/auto-art.js`: adicionar callback `onProgress` emitindo progresso/conclusão da busca automática de capas.
- `main/fork/index.js`: conectar `onProgress` do `auto-art` (`fork:autoArtProgress`) e emitir `fork:saveVaultProgress` no backup automático/manual de saves.
- `preload.js`: expor `onAutoArtProgress` e `onSaveVaultProgress`.
- `renderer/fork/activity/bg-activity.js` + `bg-activity.css`: gerenciador `FORK_BG_ACTIVITY` que agrega todas as tarefas de fundo (`auto-art`, `localProgress`, `achievementsSyncProgress`, `hubState`, `saveVaultProgress`, `updaterState`, `steamDownloadsChanged`, `companionProgress`), renderiza pílula discreta no Console e no Desktop e dispara toasts de conclusão/erro.

### Fatia 2 — Tema Raro ("Lucky Day" — Aureum Rift & Matrix Terminal)
- Copiar fontes `Montserrat` (Regular, Medium, SemiBold) e `Monofonto` para `renderer/fork/lucky-theme/fonts/`.
- `renderer/fork/lucky-theme/lucky-theme.css`: variáveis e overrides completos para `[data-lucky-theme="aureum"]` e `[data-lucky-theme="matrix"]`, cobrindo Console e Desktop + banner de sorte + selo discreto de sessão rara.
- `renderer/fork/lucky-theme/lucky-theme.js`: `FORK_LUCKY_THEME` com sorteio raro por sessão (configurável em `ui.luckyThemeEnabled`), Konami Code (teclado + gamepad), chime Web Audio opcional, API `activate(variant)` / `deactivate()` / `roll(reason)` / `state()`.
- Integração em `console-settings.js` e `desktop-settings.js` (ligar/desligar evento raro + testar Aureum Rift / Matrix Terminal / Voltar ao padrão).

### Fatia 3 — 3 Modelos de Perfil (Console e Desktop)
- `main/fork/profiles.js`: persistir `profileStyle` (`'classic' | 'showcase' | 'collector'`) por conta.
- `renderer/fork/theme/console-profile.js` + `console.css`: suportar os 3 layouts visuais no Perfil do Console + seletor acessível pelo controle.
- `renderer/fork/desktop/desktop-profile.js` + `desktop-profile.css`: suportar os 3 layouts visuais no Perfil do Desktop + seletor no cabeçalho.

### Fatia 4 — Polimento de animações na interface
- `renderer/fork/theme/ui-polish.css`: sheen nas capas focadas, transições suaves de view/aba, entrada escalonada em cards de perfil e micro-interações (desativado sob `[data-reduced-motion="1"]` ou `prefers-reduced-motion: reduce`).
- Controle `ui.reducedMotion` em `console-settings.js` e `desktop-settings.js`.

### Fatia 5 — Traduções, testes e verificação
- Atualizar `renderer/fork/i18n/en/` com todas as novas strings.
- Criar testes automatizados em `tests/fork/polimento-tema-raro-perfis.test.js` cobrindo `FORK_BG_ACTIVITY`, `FORK_LUCKY_THEME`, `profiles.js` (`profileStyle`) e i18n.
- Rodar suíte de testes (`node --test`, `i18n.test.js`, `wiring.test.js`).
