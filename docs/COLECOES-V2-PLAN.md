# COLECOES-V2-PLAN.md — Coleções inteligentes, novas capas AAA e visual renovado

## Decisões tomadas com o dono (01/12/2026)

1. **Onde aparecem as sugestões automáticas:** faixa **"Sugestões para sua biblioteca"** diretamente na aba **Coleções** do Tema Console, com criação em 1 clique (**Aplicar**) ou dispensa persistida (**Ignorar**).
2. **Critério de identificação local (100% offline/local):**
   - **Franquias (`>= 2` jogos):** agrupamento automático por prefixo/nome comum normalizado (ex.: *Resident Evil*, *Final Fantasy*, *Mario*, *Forza*, etc.), removendo edições, sufixos após `:`/`-`, números arábicos e romanos.
   - **Gêneros (`>= 3` jogos):** sugestão baseada nos presets de gênero com metadados/títulos da biblioteca do usuário.
3. **Direção visual e capas (`1:1`):**
   - Substituir as 4 capas antigas e ampliar para **8 capas AAA cinematográficas** (`800×800 px`, `.jpg` `<= 250 KB`, sem texto, cantos superiores escuros e calmos para os selos de interface, conforme `.claude/skills/capas-colecoes/SKILL.md`).
   - Nas coleções detectadas automaticamente sem capa própria, exibir uma **colagem estilizada em leque** (`.fkcol-fan`) com as capas reais dos jogos agrupados.
4. **Escopo para a `v1.17.0` + correção de performance:** incluir toda a melhoria visual, sugestões automáticas e novas capas na `1.17.0`, junto com a correção do gargalo restante de `console_secao_ms` (lookup preguiçoso em `console-collections.js` e acesso de Repacks em nível de módulo em `console-library.js`), liberando a release somente após toda a régua e roteiro passarem.

## Checklist de verificação
- `node --check` em todos os arquivos JS modificados.
- `scripts/checar.mjs` + `tests/fork/collections.test.js` + `hub-and-repack.test.js` + `updater.test.js` com **0 falhas novas**.
- `scripts/perf/medir.mjs` (`estatico`, `interacao`, `boot --rodadas 3`, `parado`) com `console_secao_ms` `ok` (`<= 55,5 ms`) e todos os módulos JS abaixo de `60 KB`.
- `scripts/regressao/rodar.mjs --tema todos` com **0 falhas novas**.
