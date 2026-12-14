# Canal Nightling · decisões e plano

Iniciativa: ter duas linhas de versão. A **estável** só sai depois do Portão da versão completo. A
**Nightling** recebe as melhorias pequenas e as features do dia a dia, passa só por um portão rápido e
fica disponível por opção, para o dono e para quem quiser testar. O teste gigante roda só na estável.

Decisões fechadas com o dono em 12/12/2026.
Branch da iniciativa: `feat/nightling`, em worktree própria (`.claude/worktrees/nightling`), cortada da
`main` na v1.36.4. O checkout principal fica em `feat/abertura-por-plataforma` e não deve ser trocado.

---

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Duas linhas.** `main` é a estável (tags `vX.Y.Z`). A branch `nightling` recebe as melhorias do dia a dia. Nightling nunca vira a `main` sozinha: a estável sai de uma vez, com o Portão da versão, e a `nightling` é alinhada com ela depois. | Dono |
| D2 | **Numeração.** Nightling é `X.Y.Z-nightling.N`, onde `X.Y.Z` é a PRÓXIMA versão estável (minor da última estável mais um, patch 0) e `N` sobe a cada geração. Ex.: última estável 1.37.0, Nightling 1.38.0-nightling.1, .2, .3. A semver já ordena a pré-versão abaixo da estável, então a estável 1.38.0 substitui as Nightling sozinha. | Dono |
| D3 | **Opção por aparelho, desligada por padrão.** Em Configurações, Atualizações, "Participar das versões Nightling", no Desktop e no Console (paridade). A atualização troca o app inteiro, então a opção vale para o aparelho, não para a conta. Os amigos ficam fora até ligarem. | Dono |
| D4 | **Entrega.** GitHub como pré-lançamento (`--prerelease`) e o site com `latest-nightling.json` ao lado do `latest.json`, para quem não tem login no GitHub. Aparelho com a opção desligada ignora qualquer pré-lançamento e nunca lê o manifesto Nightling. | Dono |
| D5 | **Portão rápido da Nightling:** `node --test tests/fork`, sintaxe pelo `checar.mjs` e a regressão Playwright padrão. Sem roteiro de fluxo real, sem régua completa, sem revisão dos commits de risco. Esses ficam para a estável. | Dono |
| D6 | **Publicar.** O dono autorizou publicar a estrutura quando estiver pronta (12/12/2026): sai como versão estável, porque quem ainda não tem o código do canal precisa recebê-lo, e esta estável passa pelo Portão da versão completo. A primeira Nightling depois leva a correção que o dono indicar. Cada geração seguinte de Nightling pede o aval do dono. | Dono |
| D7 | **Comando de geração.** `node scripts/fork-release.js nightling` (e `.bat`): só roda na branch `nightling`, calcula o `N`, roda o portão rápido, empacota, cria a tag e o pré-lançamento. NUNCA move a `main` (o `publish` atual faz `git branch -f main HEAD` e não pode ser usado para Nightling). | Dono |
| D8 | **Quem implementa:** DeepSeek (`deepseek-v4-pro`) em CLI na worktree; o diff é revisado e os testes rodam em Sonnet. Commit só com aval. | Dono |
| D9 | **Conhecimento entre PCs:** `docs/NIGHTLING.md` (como funciona e como gerar), seção no `AGENTS.md` e skill `.claude/skills/nightling/SKILL.md`, todos no repositório. A `revisao-de-versao` passa a dizer que o Portão é só da estável. | Dono |

---

## Fatias

| Fatia | Escopo | Arquivos | Par |
| --- | --- | --- | --- |
| 1 | **Atualizador:** flag `nightling` (padrão desligada) no `updater-config.json`, migração do antigo `includePrereleases` (que hoje vale `true` para todo mundo e passa a ser ignorado), filtro de pré-lançamento só com a flag ligada, leitura do `latest-nightling.json` do site e escolha da maior versão entre os canais. | `main/fork/auto-updater.js`, `main/fork/index.js` (gancho), `tests/fork/updater*.test.js` | A |
| 2 | **Comando `nightling` do release:** conforme D7. | `scripts/fork-release.js`, `publish-nightling.bat`, teste em `tests/fork/` | A |
| 3 | **Opção na tela:** interruptor em Configurações, Atualizações, Desktop e Console, com texto claro, `t()` e teste. | `renderer/fork/desktop/desktop-settings.js`, `renderer/fork/theme/console-settings.js`, `renderer/fork/i18n/en/*`, testes | B |
| 4 | **Site:** `preparar-download.mjs` do repositório `orbitals-hub` gera `latest-nightling.json` e o pacote Nightling. Deploy do site só no momento de publicar. | `C:\proj\producthub\produtos\_orbitals-deploy-main\scripts\` | B |
| 5 | **Documentação:** `docs/NIGHTLING.md`, `AGENTS.md`, skill `nightling`, ajuste da `revisao-de-versao`. | `docs/`, `AGENTS.md`, `.claude/skills/` | B |
| 6 | **Publicar a estável com o canal** (Portão completo) e gerar a primeira Nightling com a correção indicada. | release | n/a |

---

## Fatos levantados no código

- `main/fork/auto-updater.js:450`: `includePrereleases` já nasce `true`, então hoje todo aparelho com acesso ao GitHub aceitaria um pré-lançamento. O filtro está na linha ~791. O canal do site (`fetchSiteRelease`, ~686) devolve sempre `prerelease: false` e só aceita pacote da própria origem do site.
- `scripts/fork-release.js` `publishRelease` (~622): faz `git branch -f main HEAD` e dá push da `main` quando a branch atual não é `main`. Por isso o comando Nightling é separado.
- O site mora em `orbitals-hub`; o `scripts/preparar-download.mjs` baixa a release do GitHub e monta `dist/download/latest.json`.

---

## Pedidos do dono

| Pedido | Prova | Estado |
| --- | --- | --- |
| Opção desligada por padrão, para os amigos ligarem se quiserem | teste do atualizador com a config vazia e print da tela | pendente |
| Documentar para outro PC saber | `docs/NIGHTLING.md`, `AGENTS.md` e a skill `nightling` no repositório | pendente |
| Publicar a estrutura e depois entrar uma correção na Nightling | release estável publicada e Nightling gerada | pendente |
| Primeira Nightling (13/12/2026) leva: capa sem imagem com o mesmo tamanho das outras, lançamento do Desktop no mesmo modelo do Console, indicador "Jogando agora", notificação de conquista nos dois modos e Guia pelo R3 no Desktop | uma branch por item, cada uma com teste e print real, mergeadas na `nightling` | pendente |

---

## Próximo passo

Fatias 1 e 2 em paralelo (DeepSeek), depois as fatias 3 a 5.
