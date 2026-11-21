---
name: fork-conventions
description: Convenções do fork do Boxshelf — onde colocar código novo, como tocar arquivos do upstream, nomes, idioma, configuração e logs. Use antes de qualquer mudança neste repositório.
---

# Convenções do fork

## 1. Isolamento do upstream
- Código novo: `main/fork/<modulo>.js` e `renderer/fork/<area>/<arquivo>.js`.
- Em arquivos do upstream (`main.js`, `main/*.js`, `renderer/app.js`, `preload*.js`, `index.html`)
  apenas **ganchos de 1–3 linhas** que chamam o módulo do fork, sempre com `// [FORK]`.
- Se o gancho precisa de mais de ~5 linhas, mova a lógica para o módulo do fork e exponha uma função.
- **Não** traduza strings do upstream, não renomeie funções do upstream, não reformate código do
  upstream. Cada linha alterada lá vira conflito na próxima atualização.
- Back end do fork: tudo passa por `main/fork/index.js`. O `main.js` só chama `fork.init({...})`
  (onde os handlers do upstream são registrados) e os ganchos `fork.onGameStart/End/Track/Undo`,
  `fork.onLibraryBuilt`, `fork.extraRoots`, `fork.startup`, `fork.dispose`. Canal IPC novo do fork
  vai em `registerIpc()` dentro de `index.js`, nunca solto no `main.js`.
- Todo canal usado em `preload.js`/`preload-home.js` precisa de handler: `tests/fork/wiring.test.js`
  falha se faltar.
- Helpers compartilhados já existentes: `main/fork/util/fsx.js` (I/O assíncrono, `walk`,
  `mapLimit`, `moveFile`, `singleFlight`), `main/fork/util/safe-path.js` (`isInside`,
  `assertInside`, `dangerousRootReason`), `renderer/fork/util/esc.js` (`FORK_ESC`,
  `FORK_SAFE_URL`, `FORK_DEBOUNCE`), `renderer/fork/util/modal.js` (`FORK_MODAL`).

## 2. Sem duplicação
- Antes de escrever helper (`readJsonSafe`, `writeJsonAtomic`, `normKey`, `pad2`, `esc`…), procure em
  `main/fork/` e `renderer/fork/`. Helpers compartilhados vão em `main/fork/util/` ou
  `renderer/fork/util/`.
- Não copie a mesma função duas vezes no mesmo arquivo (ex.: `forkMetaLookup`).

## 3. Sem caminhos fixos
Proibido: `C:\Users\...`, `F:\Projetos\...`, `J:\...`, letras de drive inventadas.
Use:
```js
const os = require('os');
os.homedir();                     // pasta do usuário
app.getPath('userData');          // dados do app
process.env.APPDATA, process.env.LOCALAPPDATA
```
Integrações com outros programas (Playnite, RecompLauncher): o caminho vem da **configuração** ou de
**detecção** (procurar em locais padrão), nunca hardcoded. Se não achar, a feature fica desativada.

## 4. Erros e logs
- Nunca `catch {}` vazio em código novo. Mínimo:
  ```js
  catch (e) { log('[fork:captures] organize failed:', e.message); }
  ```
- Ganchos no fluxo crítico do upstream (iniciar/terminar jogo) podem engolir o erro para não
  quebrar o upstream, **mas sempre logando**.
- Prefixo de log: `[fork:<modulo>]`.

## 5. Configuração
- Defaults em uma função `defaultConfig()` do módulo; valores lidos do disco passam por
  validação (tipo, faixa `Math.min/Math.max`, enum).
- Valores de enum novos em `main/config.js` só se existirem de verdade (sem `layout-2`, `layout-3`
  placeholder).

## 6. Código morto
- Não deixe funções exportadas sem uso, APIs no preload que chamam canais inexistentes, ou módulos
  inteiros não `require`-ados. Ou liga de ponta a ponta, ou não entra.

## 7. Idioma
- Textos de interface do fork: PT-BR. Código, nomes de variáveis e comentários: inglês ou PT, mas
  consistente dentro do mesmo arquivo.
