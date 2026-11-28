---
name: testing-and-verification
description: Como testar e verificar mudanças no fork do Boxshelf antes de dizer que terminou — comando de teste, o que cobrir (falhas, caminhos, arquivos grandes), checagem de sintaxe e como relatar. Use ao final de toda tarefa.
---

# Testes e verificação

## Comandos (Windows)

Rode **todos** os arquivos de `tests/fork/`, não uma lista escolhida: são 33 e cada um cobre um módulo. A pasta como
argumento (`--test tests/fork/`) não funciona nesta versão do Node; passe os arquivos.

Na máquina do dono não há `node` no PATH. O Node que existe é o do Electron do projeto:

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'; $node = '.\node_modules\electron\dist\electron.exe'
& $node --test (Get-ChildItem tests\fork\*.test.js).FullName
Get-ChildItem main/fork, renderer/fork -Recurse -Filter *.js | ForEach-Object { & $node --check $_.FullName }
Remove-Item Env:\ELECTRON_RUN_AS_NODE
```

Com `ELECTRON_RUN_AS_NODE` ligado, qualquer Electron que o script suba também abriria como Node: os roteiros
(`rodar.mjs`, `medir.mjs`) tiram a variável do app que sobem; script novo que abre o app faz o mesmo.

**Falhas conhecidas nesta máquina** (falham igual na `main` limpa; revise na `revisao-de-versao`):
- `activity.test.js` › "system-guide & padwatch ... suspends/resumes game process cleanly"
- `launch-and-guide.test.js` › "real process lifecycle ... pauses via gameDir NtSuspendProcess"

Os dois suspendem um processo de verdade e dependem do que está rodando no PC. Qualquer outra falha é nova.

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

## Dados de outro programa: amostra real
Código que lê arquivo de outro programa (Steam `.acf`/`.vdf`, Playnite, Ludusavi `mapping.yaml` e manifesto, nomes de
pasta e arquivo de captura) tem teste com uma **amostra real** desse arquivo, copiada da máquina do dono e sem dado
pessoal, não só com valores montados à mão. O status "baixando" da Steam passou nos testes com flags inventadas e
quebrou com um `.acf` real de atualização agendada (`StateFlags 6`, bytes pendentes, nada recebido; 28/11/2026).
Exemplos: `tests/fork/steam-downloads.test.js`, `ludusavi-manifest.test.js`, `game-identity.test.js`.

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
