---
name: testing-and-verification
description: Como testar e verificar mudanças no fork do Boxshelf antes de dizer que terminou — comando de teste, o que cobrir (falhas, caminhos, arquivos grandes), checagem de sintaxe e como relatar. Use ao final de toda tarefa.
---

# Testes e verificação

## Comandos (Windows)
```powershell
node --test tests/fork/activity.test.js tests/fork/safety.test.js tests/fork/input.test.js tests/fork/wiring.test.js
node --check main.js
```
(Sem `node` no PATH, use o caminho do Node portátil da sua máquina no lugar de `node`. `--test tests/fork/` como
pasta não funciona nesta versão: passe os arquivos. Um arquivo de teste novo entra nessa lista.)

| Arquivo | Cobre |
|---|---|
| `activity.test.js` | atividade, metadados, notícias, Save Vault, capturas, biblioteca local, Guia/padwatch (abre PowerShell, ~30 s) |
| `safety.test.js` | caminhos fora da raiz, restauração cancelada, escala (300 arquivos), relink/import recusados |
| `input.test.js` | `FORK_MODAL` (inert, closeAll, hand-offs) e o clique fantasma do controle |
| `wiring.test.js` | todo canal `fork:`/`guide:` usado nos preloads tem handler em `main/fork/index.js` |
| `wiimote-gate.test.js` | o helper do Wii remote só sobe depois que o Windows viu um Wii remote; nova busca a cada 60 s |
| `ludusavi-manifest.test.js` | cofre: backup de jogo da Steam reconhecido pelo manifesto do Ludusavi (save fora do `userdata`, jogo desinstalado) |

Para checar todos os arquivos do fork:
```powershell
Get-ChildItem main/fork, renderer/fork -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

## O que todo módulo novo precisa testar
Não só o caminho feliz:
- **Entrada inválida**: id vazio, caminho inexistente, JSON corrompido.
- **Segurança**: caminho fora da raiz é recusado (`C:\Raiz` vs `C:\RaizX\a.txt`, `..\`).
- **Falha no meio**: backup falhou → restauração não aconteceu e os arquivos originais estão
  intactos.
- **Escala**: pasta com alguns milhares de arquivos não demora absurdamente (teste com arquivos
  vazios gerados em pasta temporária).
- **Assíncrono**: funções que viraram `async` são aguardadas nos testes.

Use `fs.mkdtempSync(os.tmpdir())` para cada teste e apague ao final. Nunca use pastas reais do
usuário nos testes.

## Verificação no app
Quando a mudança afeta a tela ou o fluxo de jogo, abra o app (`dev-window.bat`) e confira o fluxo
de verdade: abrir a tela, navegar com teclado/controle, executar a ação, ver o log
(`data/` ou o log do app).

## Regressão e orçamento
Teste de módulo não basta para tela e input: rode também o roteiro da skill `nao-regressao`
(`scripts/regressao/rodar.mjs`) e, quando a mudança toca boot, renderer ou lista, a medição da
`orcamento-performance` (`scripts/perf/medir.mjs`). O resultado dos dois entra no relatório.

## Como relatar ao final
- Liste o que mudou (arquivos) e por quê.
- Cole o resultado real dos testes (quantos passaram/falharam).
- Diga explicitamente o que **não** foi testado (ex.: "não testei com controle físico").
- Nunca diga "pronto" com teste falhando ou sem ter rodado.
