---
name: nightling
description: 'Canal Nightling do Orbitals: versões de teste (X.Y.Z-nightling.N) que só recebe quem liga a opção, com portão rápido, e a estável que só sai pelo Portão completo. Use ao gerar, publicar ou explicar uma Nightling, ao decidir se uma mudança entra na Nightling ou na estável, ou ao mexer em atualizador, fork-release ou no manifesto do site.'
---

# Nightling

Leia `docs/NIGHTLING.md` (referência) e `docs/NIGHTLING-PLAN.md` (decisões). Resumo operacional:

## Quando usar cada linha
- **Estável** (`main`, tag `vX.Y.Z`): só sai com o Portão da versão completo (`revisao-de-versao`). Pedido do dono "fecha a versão" ou "publica" é estável.
- **Nightling** (branch `nightling`, tag `vX.Y.Z-nightling.N`): melhoria pequena e feature do dia a dia. Portão rápido. Pedido "gera uma nightling" ou "joga na nightling".

## Gerar uma Nightling
1. Esteja na branch `nightling`, limpa. Mudanças entram por merge de branch de feature, com aval do dono.
2. `node scripts/fork-release.js nightling --dry-run` e confira versão e tag.
3. Regressão Playwright padrão em Sonnet (`node scripts/regressao/rodar.mjs --nightling`, ler só o resumo).
   O `--nightling` deixa de fora os roteiros marcados `soEstavel`: hoje, a seção Apps, que na Nightling fica só com os testes
   unitários (pedido do dono, 24/12/2026). Não rode esses roteiros à parte; eles valem no Portão da estável e na fatia que mexer em Apps.
4. Com aval do dono: `node scripts/fork-release.js nightling` (portão rápido, commit, tag, push só de `nightling` e da tag, release `--prerelease`).
   O `portao-ally` roda junto e barra a versão; se reprovar, leia `ally-botoes`, nunca afrouxe o teste.
   Depois de instalada no Ally: a "Conferência no Ally" da skill `ally-botoes`. Até lá, diga ao dono que falta apertar M1 e M2.
5. Site (`latest-nightling.json`): só com aval, pelo `npm run deploy:site` do repositório `orbitals-hub`.

## Nunca
- Usar `publish` (estável) numa branch que não seja a `main`: ele move a `main`.
- Empurrar a `main` por causa de uma Nightling.
- Ligar a opção `nightling` por padrão. Ela nasce desligada, por aparelho.
- Tratar a Nightling como estável: ela não passou pelo Portão completo.

## Depois de uma estável
Alinhar a `nightling` com a `main` (`merge main`), porque a próxima Nightling parte da estável nova.

## Onde está o código
`main/fork/auto-updater.js` (flag `nightling`, filtro e manifesto), `scripts/fork-release.js` (comando `nightling`),
`publish-nightling.bat`, interruptor em `renderer/fork/desktop/desktop-settings.js` e
`renderer/fork/theme/console-settings.js`, testes em `tests/fork/updater-nightling.test.js` e
`tests/fork/fork-release-nightling.test.js`. Site: `scripts/preparar-download.mjs` e
`scripts/conferir-download.mjs` do `orbitals-hub`.
