---
name: testing-and-verification
description: Como testar e verificar mudanças no fork do Boxshelf antes de dizer que terminou — comando de teste, o que cobrir (falhas, caminhos, arquivos grandes), checagem de sintaxe e como relatar. Use ao final de toda tarefa.
---

# Testes e verificação

## Comandos (Windows, Node portátil do projeto)
```powershell
F:\Projetos\tools\node\node.exe --test tests/fork/activity.test.js
F:\Projetos\tools\node\node.exe --check main.js
```
(Se `node` estiver no PATH, use `node` no lugar do caminho completo. `--test tests/fork/` como
pasta não funciona nesta versão: passe os arquivos.)

Para checar todos os arquivos do fork:
```powershell
Get-ChildItem main/fork, renderer/fork -Recurse -Filter *.js | ForEach-Object { F:\Projetos\tools\node\node.exe --check $_.FullName }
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

## Como relatar ao final
- Liste o que mudou (arquivos) e por quê.
- Cole o resultado real dos testes (quantos passaram/falharam).
- Diga explicitamente o que **não** foi testado (ex.: "não testei com controle físico").
- Nunca diga "pronto" com teste falhando ou sem ter rodado.
