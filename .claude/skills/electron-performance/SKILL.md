---
name: electron-performance
description: Regras de performance para o main process e o renderer do Boxshelf — I/O assíncrono, varreduras de pastas grandes, cópia de arquivos, paralelismo, cache, debounce e respeito às opções de desempenho. Use ao escrever handlers IPC, scanners, organizadores de arquivos, listas e telas do fork.
---

# Performance no Electron (main + renderer)

## Por que importa
O main process do Electron é **uma thread só**. Qualquer chamada síncrona de disco ou processo
congela **todas as janelas**, o IPC, o controle e o menu Home. Numa TV isso parece o app travado.

## Regra 1 — Nada síncrono em caminho quente
Proibido em handler IPC, ganchos de jogo (start/end), timers e loops sobre pastas do usuário:
`readFileSync`, `writeFileSync` (exceto JSON pequeno de config), `readdirSync`, `statSync`,
`existsSync` em loop, `copyFileSync`, `renameSync` em lote, `execSync`, `spawnSync`, `execFileSync`.

Use `fs.promises`:
```js
const fsp = require('fs/promises');
const ents = await fsp.readdir(dir, { withFileTypes: true });
const st = await fsp.stat(full);
await fsp.copyFile(src, dest);           // ou stream para arquivos grandes
```

## Regra 2 — Varreduras grandes: assíncrono, limitado e cancelável
```js
async function walk(root, { maxDepth = 4, onFile, signal }) {
  const stack = [{ dir: root, depth: 0 }];
  let n = 0;
  while (stack.length) {
    if (signal && signal.aborted) throw new Error('cancelado');
    const { dir, depth } = stack.pop();
    let ents;
    try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < maxDepth) stack.push({ dir: full, depth: depth + 1 }); }
      else if (e.isFile()) await onFile(full, e);
      if (++n % 500 === 0) await new Promise(r => setImmediate(r)); // devolve a thread
    }
  }
}
```
- Para varreduras de drive inteiro ou milhares de arquivos, considere `worker_threads`.
- Mande progresso para a tela (`webContents.send('fork:scanProgress', …)`) e permita cancelar.
- Não rode duas varreduras iguais ao mesmo tempo: guarde a Promise em andamento e reutilize.

## Regra 3 — Arquivos grandes (vídeos)
- Mesmo drive: `fsp.rename` (instantâneo).
- Drives diferentes (`EXDEV`): `stream.pipeline(createReadStream, createWriteStream)` assíncrono,
  depois `fsp.unlink(src)` **só se a cópia terminou e o tamanho bate**.
- Nunca `copyFileSync` em vídeo.

## Regra 4 — Paralelismo com limite
Loop com `await` um por um é lento quando cada item espera rede/ícone:
```js
// ruim: N × 2,5 s
for (const g of games) g.icon = await iconQuick(g.exe);
// bom: concorrência limitada
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
await mapLimit(games, 6, g => iconQuick(g.exe).catch(() => null));
```

## Regra 5 — Processos externos (PowerShell)
- Cada `powershell.exe` custa 0,5–2 s para abrir. Não abra um por ação repetida; reutilize um
  processo persistente (como o `padwatch`) ou compile/cacheie o helper uma vez.
- Sempre `execFile`/`spawn` assíncrono com `timeout` e `windowsHide: true`.
- Passe valores por variável de ambiente ou argumento, nunca concatenados no script.

## Regra 6 — Cache com invalidação
- Resultados caros (galeria, scan, loja, notícias) ficam em cache com assinatura + TTL.
- Invalide ao mudar a configuração ou ao alterar os arquivos.
- Não recalcule estatísticas três vezes na mesma chamada (ex.: `summary()` chamando `byPlatform()`
  e a tela pedindo `byPlatform()` de novo).

## Regra 7 — Renderer
- Busca/filtros: **debounce de 150–250 ms** antes de refazer a lista.
- Listas grandes (> ~120 itens): só o que está na tela existe no DOM. O padrão e o código prontos
  estão na skill `listas-grandes` (`FORK_VGRID`); nunca `innerHTML` de milhares de cards.
- Mover seleção = trocar classe, não reconstruir DOM (já é feito no hub: mantenha).
- Imagens: `loading="lazy" decoding="async"` e miniatura via `bsfile://…?t=<altura>`.
- `setInterval`/listeners criados no `mount` são removidos no `unmount`.
- Respeite as opções do app: quando `reduceMotion` ou modo de desempenho baixo estiverem ativos,
  desligue `backdrop-filter`, `filter: blur`, sombras grandes e animações no `fork.css`
  (ex.: regras sob `body.perf-low` / `body.reduce-motion`, confira as classes reais em `app.js`).

## Checklist rápido
- [ ] Nenhum `*Sync` novo fora da inicialização?
- [ ] Scan/organização assíncronos, com progresso e sem rodar em dobro?
- [ ] Vídeos copiados por stream?
- [ ] Loops com `await` paralelizados com limite?
- [ ] Busca com debounce?
- [ ] CSS pesado desligado em modo de desempenho?
