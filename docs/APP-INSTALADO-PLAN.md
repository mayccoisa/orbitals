# App instalado e atalhos — plano

Branch: `feat/app-instalado` · worktree `.claude/worktrees/app-instalado` · aberto em 06/12/2026.

## Problema
O dono usa o Orbitals pela pasta do código (`electron.exe .` em `node_modules`). Por isso:
- o Gerenciador de Tarefas mostra "Electron", sem o nome nem o ícone do app;
- a abertura é lenta (código solto, sem asar). O build portátil, que é a alternativa de hoje, descompacta uns 95 MB
  a cada abertura e também demora;
- a atualização automática em modo código despeja o zip-fonte por cima do checkout (05/12: ~180 arquivos
  "modificados" na pasta do projeto);
- o atalho da Área de Trabalho criado na 3ª etapa do boot falha: `dataDir is not defined`.

## Decisões (grilling com o dono, 06/12/2026)
1. **Formato:** app em pasta (build `dir` do electron-builder), instalado em
   `%LOCALAPPDATA%\Programs\Orbitals Game`. O portátil continua saindo para quem já usa.
2. **Dados:** copiar o `data\` atual para junto do app instalado, com a origem intacta. A pasta do projeto volta a ser
   só desenvolvimento.
3. **Opção nas Configurações:** botão "Criar atalhos" nos dois modos (Console e Desktop), na seção Atualizações/Sistema.
   Recria mesmo que o dono tenha apagado.
4. **Onde:** Área de Trabalho **e** Menu Iniciar (pelo Menu Iniciar o dono fixa na barra com nome e ícone certos).

Decisões provisórias desta implementação (o dono confirma no teste):
- P1. Rodando pelo código (não empacotado) o botão aparece desligado com "Disponível no app instalado": um atalho para
  o `electron.exe` traria de volta o "Electron".
- P2. A release ganha um terceiro pacote, `OrbitalsGame-<ver>-windows-pasta.zip`. O app em pasta só aceita esse
  pacote; o portátil continua com o `-windows.zip`; o modo código com o `-source.zip`.
- P3. O canal do site (`latest.json`, repositório orbitals-hub) ainda não leva o pacote em pasta. O app em pasta do
  dono acha a versão pelo GitHub (token do gh). Levar o `pasta` ao site é tarefa à parte.
- P4. A instalação no PC é um script (`scripts/instalar-pasta.mjs`), não um instalador: copia o app, copia os dados
  sem tocar na origem e recusa sobrescrever dados que já estejam no destino.

- P5. O atalho automático da primeira abertura (3ª etapa do boot) fica só para o portátil. Ele nunca tinha rodado de
  verdade (o erro do `dataDir`); no app em pasta quem cria é o botão, e rodar o exe de dentro do `dist\` não deixa um
  atalho apontando para o build.
- P6. O pacote em pasta só pode trazer arquivos da raiz e as pastas `resources\` e `locales\`; qualquer outra pasta
  (BIOS\, tools\…) recusa o pacote antes de mexer em arquivo.

## Fatias
1. **Atalhos** — corrige o `dataDir` da 3ª etapa; `createShortcuts` (Área de Trabalho + Menu Iniciar, sobrescreve);
   IPC `fork:shortcuts:state` / `fork:shortcuts:create` sem argumento da tela; linha nas Configurações dos dois modos;
   textos em inglês; testes.
2. **Build em pasta + atualizador** — `dist` gera portátil e pasta; `fork-release.js` empacota o `-windows-pasta.zip`
   e o põe no SHA256SUMS; o atualizador reconhece o modo `pasta` e escolhe só esse pacote; testes.
3. **Instalar no PC** — `scripts/instalar-pasta.mjs` (copia app + dados, com conferência de tamanho, sem apagar nada
   da origem) e `instalar-pasta.bat`.

## Ambiente de teste
- Testes de unidade com pastas temporárias (`fs.mkdtempSync`), nunca as pastas reais.
- O script de instalação aceita `--destino <pasta>` e `--dados <pasta>` para ensaiar numa pasta temporária antes do
  `%LOCALAPPDATA%` real.

## Como instalar no PC do dono (depois do merge e do build)
1. Fechar o Orbitals.
2. `build-exe.bat` (gera `dist\win-unpacked`).
3. `instalar-pasta.bat` (copia o app e o `data\` do projeto para `%LOCALAPPDATA%\Programs\Orbitals Game`).
4. Abrir `Orbitals Game.exe` dessa pasta → Configurações → Atualizações → **Criar atalhos**.
5. Desafixar o atalho antigo da barra de tarefas e fixar o novo pelo Menu Iniciar.

## Estado (06/12/2026)
Fatias 1 a 3 prontas no PR, com a revisão de código aplicada. Falta: o dono testar no app (build, instalar, botão,
abertura e nome no Gerenciador de Tarefas) e confirmar P1 a P6.

## Próximo passo
Depois do teste do dono: publicar uma versão com `--exe` para o pacote em pasta sair na release. Pendência fora deste
PR: canal do site com o pacote em pasta (P3). Ao trocar para o app instalado, religar "Iniciar o Windows como console"
(ele aponta para o exe antigo).

## Sobra do portátil depois de passar para o app em pasta (21/12/2026, sem commit, branch `fix/volume-sem-explorer`)

- **Bug:** o atualizador do app em pasta só troca os arquivos da pasta. O `OrbitalsGame.exe` portátil de antes ficava ao
  lado, na versão velha, com os atalhos presos nele; aberto primeiro, ele regravava o `shell-host-target.json` e o boot
  console voltava para a versão velha.
- **Conserto:** `main/fork/old-version.js` (3ª etapa do boot, só app em pasta) passa atalhos e "Iniciar com o Windows"
  para o exe atual e manda o portátil para a Lixeira. Portátil mais novo ou de versão ilegível fica. O alvo do boot
  agora leva `version`, e uma cópia mais velha não toma o lugar de uma mais nova que ainda existe.
- **Limite:** versões já publicadas não têm a trava; a proteção vale da próxima versão em diante.

## Migração do portátil (dono, 14/12/2026; retomada em 22/12/2026, branch `feat/migracao-portatil`)

- **Por quê:** o portátil descompacta ~272 MB numa pasta temporária a cada abertura (~23 s sem nada na tela no Ally).
- **O que faz:** `main/fork/migrar-portatil.js`. Na 1ª abertura, o portátil copia o app já descompactado para
  `%LOCALAPPDATA%\Programs\Orbitals Game`, junto com o `data\` e as pastas da pessoa ao lado do exe (temas, sons,
  músicas, revistas), e reabre pelo instalado. Nas seguintes ele só abre o instalado. Portátil mais novo atualiza só o app.
- **Origem intacta:** nada do portátil é apagado. Emuladores ficam onde estão: `{app}` na config copiada vira a pasta do
  portátil. **Não apagar a pasta do portátil** se os emuladores moram nela.
- **Troca segura:** monta em `<destino>.instalando`, confere os tamanhos e só então troca. Falhou, volta o que havia e o
  portátil abre como sempre; depois de 2 falhas na mesma versão ele para de tentar.
- **Instalado que não abre:** fechou com erro, o portátil segue a abertura normal no mesmo processo. Cópia de dados recém-feita sai para
  `<destino> data da tentativa <data>` (nunca apagada), e a próxima abertura leva os dados de hoje. Se os dados do dia a dia já moram no instalado, aparece um aviso com a pasta deles.
- **Instalado vivo mas sem janela:** `migracao-portatil-abertura.json` conta as aberturas e some quando a janela aparece. Depois de 2 sem
  janela, o app é copiado de novo uma vez; se continuar, fica no portátil com o aviso.
- **Atalho de pasta (junção) dentro do `data\`:** o conteúdo vai junto. Alvo sumido, como disco desligado, cancela a migração.
- **Fica no portátil:** pen drive, cartão e disco USB; instalado que já tem outra biblioteca; `ORBITALS_DATA_DIR`; `--no-migrate` ou
  `ORBITALS_NO_MIGRATE`.
- **Depois de migrar** (3ª etapa do boot do instalado, `finishMigration`): atalhos, "Iniciar com o Windows" e boot console
  que chamavam o portátil passam para o instalado. O que falhar é tentado de novo na abertura seguinte.
- **Dados no destino sem config:** nunca apagados, vão para uma pasta ao lado com a data no nome.
- **Limite:** a pasta `Switch 2 emu` ao lado do portátil não é copiada (pode ter muitos GB); o emulador já configurado segue pelo caminho antigo.
- **Boot console:** o guardião vigia o processo do portátil, então na sessão da migração ele fica sem janela até o
  instalado fechar. A partir do login seguinte o Windows já chama o instalado.
- **Atualização:** o instalado procura o `-windows-pasta.zip` no GitHub. O canal do site continua sem esse pacote (P3).
