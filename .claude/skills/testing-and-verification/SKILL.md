---
name: testing-and-verification
description: Como testar e verificar mudanças no fork do Boxshelf antes de dizer que terminou — comando de teste, o que cobrir (falhas, caminhos, arquivos grandes), checagem de sintaxe e como relatar. Use ao final de toda tarefa.
---

# Testes e verificação

## Desenvolvimento puxado por teste de módulo (16/12/2026)

O dono quer que teste de unidade e automatizado cubra a maior parte, para validação não atrasar o produto. A ordem é:

1. **Lógica num módulo puro antes da tela.** Regra, mesclagem, cálculo, escolha e formatação vão para `main/fork/<x>.js`,
   `renderer/fork/util/` ou `renderer/fork/**/<x>-rules.js`, sem DOM nem IPC dentro. A tela só junta as peças.
2. **Teste primeiro.** O caso que prova o pedido (e o bug, quando é correção) entra em `tests/fork/<x>.test.js` e falha
   antes da mudança. Corrida, dado de outro aparelho, nome repetido e entrada inválida são casos de teste, não de print.
3. **Roteiro Playwright só para o fluxo:** tecla, foco, camada, navegação entre telas. Não use o roteiro para provar
   regra que cabe num teste de módulo: ele custa minutos e é instável; o teste de módulo custa milissegundos.
4. O `checar.mjs` tem a etapa **testes da mudança**: módulo novo sem teste que o cite reprova; módulo alterado sem
   teste aparece como aviso em toda checagem até ganhar um.
5. O `checar.mjs` tem a etapa **lint** (ESLint isolado em `scripts/lint`, instalado com `npm ci --prefix scripts/lint`):
   variável que não existe, chave duplicada, código inalcançável e variável sem uso reprovam em `main/fork`,
   `renderer/fork` e `tests/fork`. Não desligue regra para passar: corrija. Código guardado de propósito sem uso leva
   `// eslint-disable-next-line no-unused-vars -- motivo` e vira pergunta ao dono. Na primeira rodada (20/12/2026) o
   lint achou 7 variáveis indefinidas em produção, entre elas a que deixava o backup automático rodar com jogo aberto.
6. `catch` em volta de lógica (não de I/O) registra no log com o nome do módulo. `catch {}` mudo só em I/O de melhor
   esforço, com comentário do porquê.

Origem: na nightling.16 a mesclagem de anotações tinha duas perdas de dado que só a revisão de código achou, e a aba
Memory Card do Desktop ficou três versões dizendo "não vinculado" por um `shelf` indefinido engolido num `catch`.

## Pedido novo da tela (handler IPC): a linha na tabela (24/12/2026)

Todo `handle('canal', …)` novo entra na tabela do simulador, senão a suíte e a etapa **interações com teste** reprovam:

- `main/fork/index.js`: `tests/fork/apoio/pedidos-da-tela.json`. `main.js` e `main/updateflow.js`: `tests/fork/apoio/pedidos-do-main.json`.
- A linha tem `pede` (o que a tela manda), `chama` (módulo.função e os dados que chegam nela) e `volta` (o que a tela recebe).
  `respostas` diz o que um módulo devolve e `antes` é o pedido que precisa rodar primeiro.
- A tabela prova o pedido. A ação por dentro (a função do módulo) tem teste próprio, com pasta temporária, sem rede e sem janela.
- Nunca copie para a tabela dado deste PC: caminho pessoal, nome, chave ou variável de ambiente.
- `node scripts/cobertura-interacoes.mjs --lista` mostra o que falta; `--gravar` baixa a dívida depois de testar.

## Checagem rápida: o caminho padrão

Um comando roda tudo que dá para rodar junto e mostra só o nome do que falhou e o tempo de cada etapa. A verificação
da 1.13 levou quase 1 hora, quase toda em repetir medida com ruído; o dono disse que assim a versão fica inviável
(30/11/2026).

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'; $node = '.\node_modules\electron\dist\electron.exe'
& $node scripts/checar.mjs            # a cada mudança, ~50 s: sintaxe + lint + testes de unidade + régua estática
& $node scripts/checar.mjs --tela     # fatia que mexe em tela: + roteiro só no(s) tema(s) tocado(s)
& $node scripts/checar.mjs --versao   # uma vez por versão: CPU parada, régua completa e roteiro nos dois temas
Remove-Item Env:\ELECTRON_RUN_AS_NODE
```

- Falha conhecida dos testes e métrica estática que **já reprovava na main** aparecem, mas não reprovam: o script
  mede a main junto e só culpa o que a mudança piorou.
- Falha nova do roteiro é repetida sozinha uma vez; a que passa ao repetir sai como "instável", não como regressão.
- **Erro de código no console reprova o caso** (`x is not defined`, `is not a function`, `Cannot read properties of undefined`), mesmo com a tela certa. Caso que espera um erro desses marca `ignorarErroJs: true` com o motivo.
- `--versao` aborta com a CPU acima de 30% e lista quem está usando. Não meça por cima de recompilação, download ou jogo.
- Na régua parada, mouse ou teclado mexido durante a medida faz o `medir.mjs` esperar e medir de novo sozinho.
- **Não repita uma etapa que passou.** Repetir só quando falhou e o motivo foi corrigido.

## Comandos (Windows)

O `checar.mjs` já faz isto; os comandos soltos ficam para depurar um arquivo. Rode **todos** os arquivos de `tests/fork/`, não uma lista escolhida: são 33 e cada um cobre um módulo. A pasta como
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

**Falhas conhecidas:** nenhuma desde 22/12/2026. As duas de `NtSuspendProcess` eram o teste usando o electron.exe como jogo (o app se
recusa a pausá-lo) e escondiam um defeito real na pausa pelo Guia. Qualquer falha é nova; os testes de pausa usam o
`tests/fixtures/jogo-falso.js`.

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

## Verificação no app: roteiro Playwright, nunca clique a clique
Formato decidido pelo dono em 06/12/2026, depois de a conferência da 1.28.0 levar horas com agentes dirigindo o app
pelo CDP e batendo teto de contexto.

- **Tela e fluxo se provam pela suíte Playwright** (`scripts/regressao/`): `rodar.mjs` sobe o Electron com
  `_electron.launch`, em pasta semeada por tema (`ORBITALS_DATA_DIR`), mudo (`--mute-audio`), e fecha o que abriu.
  `mapa.json` tem os casos de teclado e controle; `fluxos*.mjs` têm os fluxos com `toca:[prefixos]`;
  `COBERTURA.md` diz que área cada caso cobre e o que só dá para provar em aparelho real.
  ```powershell
  node scripts/regressao/rodar.mjs                 # rodada completa, ~6 min
  node scripts/regressao/rodar.mjs --so-fluxos     # só os fluxos
  node scripts/regressao/rodar.mjs --quieto        # com alguém jogando no PC: janelas fora da tela, sem foco nem controle
  node scripts/regressao/rodar.mjs --caso <id> --diag   # um caso, para depurar
  ```
- **A rodada não gasta token**: é um programa node. Token só vai em quem lê o resultado e em quem escreve ou conserta.
  Por isso:
  - rodar a suíte e ler **só o resumo final** (`| Select-Object -Last 15`) é comando direto da conversa ou agente
    Sonnet;
  - Opus só escreve caso novo e conserta falha;
  - agente **não dirige o app clique a clique pelo CDP**, a não ser para depurar uma falha que a suíte já apontou.
- **Mudança de tela ou fluxo nasce com caso**: fluxo novo ganha caso em `fluxos*.mjs` (com `toca`) e linha no
  `COBERTURA.md` na mesma fatia. Defeito que a suíte acha vira caso antes do conserto.
- **Caso novo se prova reprovando**: estrague de propósito o que ele cobre (desligue o listener, faça a função voltar
  cedo), rode só ele e confira que reprova; depois desfaça. A função do caso se chama `rodar`: nove casos de
  `fluxos-tema-raro-perfis.mjs` usavam `run` e passavam sem testar nada até 20/12/2026. O `rodar.mjs` agora recusa
  caso sem `rodar`, `entrada` ou `espera`.
- **Falha nova** se depura com `--caso <id> --diag`; teste instável se conserta no teste (estado inicial conhecido,
  espera por condição, nunca sleep fixo), não se repete até passar.
- O que só dá para provar em aparelho (controle físico, jogo real em tela cheia, Ally, sincronização com conta,
  app empacotado) vai para a lista do dono no relatório, não para rodada de agente.

## Regressão e orçamento
Teste de módulo não basta para tela e input: `checar.mjs --tela` roda o roteiro da `nao-regressao`. Quando a mudança
toca boot ou lista, meça também o grupo da `orcamento-performance` que ela toca (`medir.mjs --so boot` ou
`--so interacao`), uma vez, depois. O resultado entra no relatório.

## Como relatar ao final
- Liste o que mudou (arquivos) e por quê.
- Cole o resultado real dos testes (quantos passaram/falharam).
- Diga explicitamente o que **não** foi testado (ex.: "não testei com controle físico").
- Nunca diga "pronto" com teste falhando ou sem ter rodado.
