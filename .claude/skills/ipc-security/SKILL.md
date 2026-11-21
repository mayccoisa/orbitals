---
name: ipc-security
description: Segurança de IPC no Electron do Boxshelf — validação de caminhos vindos do renderer, shell.openPath, CSP, raízes do protocolo bsfile e requisições de rede. Use ao criar ou alterar qualquer handler IPC, preload, CSP ou acesso a arquivos pedido pela tela.
---

# Segurança de IPC

## Princípio
O renderer mostra conteúdo de fora (capas, notícias RSS, imagens da Steam). Trate **todo argumento
de IPC como hostil**: ele pode vir de um bug, de um HTML injetado ou de um dado corrompido.

## 1. Caminhos: sempre `isInside`
`startsWith` de string **não serve**: `C:\Capturas` aceita `C:\CapturasX\virus.exe`.
Crie e use um helper único em `main/fork/util/safe-path.js`:
```js
const path = require('path');
function isInside(child, root) {
  if (!child || !root) return false;
  const rel = path.relative(path.resolve(root), path.resolve(child));
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}
function assertInside(child, roots, msg = 'Caminho não permitido.') {
  if (!roots.some(r => isInside(child, r))) throw new Error(msg);
  return path.resolve(child);
}
module.exports = { isInside, assertInside };
```
(No Windows `path.relative` já ignora maiúsculas/minúsculas.)

## 2. Raízes não podem ser perigosas
Se a tela pode configurar uma pasta (destino de capturas, pasta monitorada), recuse raízes amplas:
raiz de drive (`C:\`), `C:\Windows`, `Program Files`, a pasta do usuário inteira, `userData` do app.
Uma pasta configurada vira área onde a tela pode **ler** (via `bsfile`) e às vezes **excluir**.

## 3. `shell.openPath` / `shell.openExternal`
- `openPath` em um `.exe`/`.bat`/`.lnk` **executa** o arquivo. Nunca passe valor da tela direto.
- Só abra caminhos **conhecidos pelo main** (pasta do vault, pasta de capturas configurada) ou
  arquivos dentro delas (`assertInside`), e de preferência só pastas
  (`shell.showItemInFolder` para arquivos).
- `openExternal`: só `https:` e de uma allowlist de domínios.

## 4. Handlers IPC
- Valide tipo e tamanho de cada campo (`String(x).slice(0, 1024)`, `Array.isArray`, enums).
- Ids (jogo, entrada do vault) devem existir no estado do main; não aceite objetos inteiros da tela
  para gravar (ex.: `relink` com `novoCaminhoExe` livre → confira que o exe está dentro de uma pasta
  monitorada e termina em `.exe`).
- Operação destrutiva pedida pela tela (excluir, restaurar) exige caminho validado e, quando o
  usuário não escolheu num diálogo, confirmação na UI.

## 5. CSP (`renderer/index.html`)
- Não use curinga `https:` em `img-src`. Liste os domínios necessários (Steam CDNs, etc.).
- Imagens de fontes arbitrárias (RSS): baixe no main com timeout/limite de tamanho, guarde em
  cache em `userData`, sirva via `bsfile://` — ou não mostre a imagem.
- Nunca adicionar `'unsafe-eval'` ou ampliar `script-src`/`connect-src`.

## 6. HTML no renderer
- Todo dado externo em `innerHTML` passa por `esc()` (inclusive em atributos, sempre com aspas
  duplas). O fallback de `esc` **nunca** pode ser "sem escape": importe um `esc` próprio em
  `renderer/fork/util/` em vez de depender de `window.FORK_ACTIVITY` existir.
- URLs de dados externos em `href`/`src`: aceite só `https:`/`bsfile:`.

## 7. Rede
- `fetch` sempre com `AbortSignal.timeout(...)`, `res.ok` checado e tamanho limitado.
- Nada de dados pessoais em query string além do necessário (ex.: SteamID para a wishlist pública).

## Checklist
- [ ] Todo caminho da tela passa por `assertInside`?
- [ ] Nenhum `shell.openPath(qualquerCoisaDaTela)`?
- [ ] Raízes configuráveis recusam drive/sistema?
- [ ] CSP sem curingas novos?
- [ ] `esc()` em todo texto externo no HTML?
