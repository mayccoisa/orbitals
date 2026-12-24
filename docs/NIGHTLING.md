# Canal Nightling

Guia de referência. As decisões e o histórico estão em `docs/NIGHTLING-PLAN.md`.

## Para que serve

O Orbitals tem duas linhas de versão:

| Linha | Branch | Tag | Quem recebe | Portão |
| --- | --- | --- | --- | --- |
| **Estável** | `main` | `vX.Y.Z` | Todo mundo | Portão da versão completo (`revisao-de-versao`) |
| **Nightling** | `nightling` | `vX.Y.Z-nightling.N` | Só quem liga a opção | Portão rápido (abaixo) |

Melhoria pequena e feature do dia a dia entram na Nightling e são testadas por quem usa. O teste gigante roda
uma vez, quando se fecha uma estável. A estável é a única que passa por tudo.

## Numeração

`X.Y.Z` da Nightling é a **próxima** versão estável: minor da última estável mais um, patch zero.
Última estável 1.37.0: Nightling 1.38.0-nightling.1, .2, .3. Quando a 1.38.0 estável sai, ela é maior que
qualquer `1.38.0-nightling.N` (regra da semver) e substitui as Nightling sozinha, em todos os aparelhos.

## Para quem usa

- Configurações, Atualizações, **Participar das versões Nightling**. Vale para o aparelho todo (a atualização
  troca o app inteiro). Vem **desligada**. Quem não liga nunca vê um pré-lançamento.
- Desligar não faz downgrade: o aparelho fica na Nightling atual até a próxima estável.
- O arquivo é `updater-config.json` (na pasta de dados do app), campo `nightling`.
  O campo antigo `includePrereleases` é ignorado.

## Como o atualizador escolhe

- Com `nightling` desligado, qualquer release com `prerelease: true` ou tag com sufixo de pré-versão é ignorada.
- Com `nightling` ligado, vale a maior versão por semver entre estáveis e Nightling.
- Quem tem token do GitHub lê as releases do repositório. Quem não tem (os amigos, o ROG Ally) lê o site:
  `https://orbitals.maykcoisa.com.br/download/latest.json` (estável) e, só com a opção ligada,
  `.../latest-nightling.json`. Pacote só é aceito da mesma origem do manifesto, com SHA-256.
- Falha no manifesto Nightling nunca derruba a checagem da estável.

## Como gerar uma Nightling

Pré-requisitos: estar na branch `nightling`, com a árvore limpa e as mudanças já commitadas (ou prontas para o
commit do script), `gh` autenticado.

```powershell
cd C:\proj\producthub\produtos\orbitals
node scripts/fork-release.js nightling --dry-run   # mostra versão, tag e etapas, sem tocar em nada
node scripts/fork-release.js nightling             # gera de verdade
```

(ou `publish-nightling.bat`). O comando:

1. recusa qualquer branch que não seja `nightling`;
2. calcula a versão e a tag (`nextNightlingVersion`);
3. roda o **portão rápido**: `node --test tests/fork` e o `scripts/checar.mjs` rápido (sem `--versao`, sem régua);
4. grava `package.json` e a entrada do `CHANGELOG.md`, faz o commit `chore(nightling): ...` e a tag;
5. empurra **só** `nightling` e a tag (nunca a `main`);
6. empacota, confere o `SHA256SUMS.txt` e cria a release no GitHub com `--prerelease`.

Ele **não** publica o site e **não** reabre o app. Antes de gerar, rode também a regressão Playwright padrão
(`node scripts/regressao/rodar.mjs --nightling`, em Sonnet, lendo só o resumo). O `--nightling` pula os roteiros de Apps, que
na Nightling ficam só com os testes unitários; na estável eles rodam.

### Site (para quem não tem login no GitHub)

O repositório do site é `orbitals-hub`. O `scripts/preparar-download.mjs` dele monta o `latest.json` da estável e,
quando existe uma Nightling mais nova que a estável, o `latest-nightling.json` com os pacotes. O deploy
(`npm run deploy:site`, a partir de um checkout da `main` do site) regenera os dois. **Deploy do site só com o
aval do dono.**

## Como gerar uma estável

Nada muda: `publish-release.bat` a partir da `main`, depois do Portão da versão completo. Depois de publicar a
estável, alinhe a branch `nightling` com a `main` (`git switch nightling` e `git merge main`), porque a próxima
Nightling nasce da estável nova.

## Fluxo do dia a dia

1. Feature ou melhoria nasce numa branch própria (`feat/...`).
2. Quando está pronta e testada em par, entra na `nightling` (merge, com aval do dono).
3. O dono gera a Nightling (comando acima) e usa no PC dele. Amigos que ligaram a opção recebem também.
4. Quando o conjunto está bom, o dono pede a estável: Portão completo, `main`, publicação, e a `nightling` é
   realinhada com a `main`.

## Regras que não se quebram

- Nightling nunca move nem empurra a `main`. O `publish` antigo faz `git branch -f main HEAD` e não serve para isso.
- Commit, merge, push, geração de versão e deploy do site só com aval explícito do dono.
- A opção nasce desligada. Não mude esse padrão sem o dono.
- Segredo nunca entra no repositório (token do GitHub, chaves).
