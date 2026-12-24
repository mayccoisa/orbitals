---
name: revisao-de-versao
description: 'Checklist obrigatório antes de publicar uma versão do Orbitals: travadas do uso real, régua de performance completa, fechamento do app, testes e roteiro sem falha nova, auditoria dos dados e reabertura depois da atualização. Use quando o dono pedir para fechar, publicar ou gerar uma versão, antes de rodar o publish-release.'
---

# Revisão de versão

A régua de cada fatia (`orcamento-performance`, `nao-regressao`, `testing-and-verification`) prova que a fatia não piorou nada. Esta revisão olha o produto inteiro, uma vez por versão, com os dados e o log **reais** do dono, porque foi lá que apareceram os problemas que as fatias não viram: horas e prints do REANIMAL sumidos depois da migração, 111 backups da Steam como "PC", o visualizador de capturas cortado e 1.294 travadas do processo principal numa semana (28/11/2026).

Nada aqui escreve no `data\` do dono: os scripts de auditoria só leem.

## Só para a estável (12/12/2026)

Esta revisão e o Portão abaixo valem para a versão **estável** (`main`, tag `vX.Y.Z`). A versão **Nightling**
(branch `nightling`, tag `vX.Y.Z-nightling.N`) passa só pelo portão rápido da skill `nightling`: de propósito,
para o teste completo rodar uma vez por estável e não a cada melhoria pequena.

## Portão da versão (06/12/2026)

Origem: a versão do idioma subiu para o PC de jogos com três bugs que o dono achou no uso. O boot de console caiu depois da atualização, a atualização do jogo contou como hora jogada e o Orbitals não reabria com o jogo rodando. Nenhum deles aparecia na suíte, porque os três moram em fluxo real: atualização, jogo de emulador e segunda instância. Por isso a versão só sai quando as seis travas abaixo passam. Sem exceção por pressa.

1. **Zero falha sem dono.** O `checar.mjs --versao` não pode terminar em FALHOU. Falha conhecida só fica de fora se estiver no `mapa.json` com motivo, data e a fatia que vai corrigir. Falha conhecida com mais de duas versões de idade é corrigida antes da próxima versão, não remarcada.
2. **Revisão de código do que é de risco.** Todo commit da versão que mexe em `main.js`, `main/updateflow.js`, `main/updater.js`, `main/fork/console-boot.js`, sessão de jogo (`activity`, padwatch, `second-instance`) ou dado do usuário passa pelo `eng-revisor` (ou `fork-code-reviewer`) antes de publicar. Veredito "volta" bloqueia a versão.
3. **Roteiro de fluxo real.** Cada item é feito no app de verdade (perfil copiado ou PC do dono), não só em teste unitário:
   - atualizar de uma versão para a nova **com o boot de console ligado** e conferir que o app volta no modo otimizado, sem Explorer nem Gerenciador de Tarefas;
   - no Ally, logo depois do login no boot de console (sem Explorer), apertar os botões físicos de volume, segurar um deles e conferir que o som muda; repetir dentro de um jogo;
   - no Ally, no boot de console (sem Explorer), apertar o M1 e o M2 cerca de 2 min depois do login e de novo aos 5 min, e conferir que o Guia abre nas duas vezes; antes, `node scripts/ally-conferir.mjs` tem de responder OK. A lista completa (jogo aberto, troca de modo pelo Guia, suspensão) está em "Conferência no Ally" da skill `ally-botoes`, obrigatória em toda versão;
   - com um `OrbitalsGame.exe` de versão anterior ao lado do app em pasta, atualizar e conferir que o atalho da Área de Trabalho abre a versão nova, que o exe velho foi para a Lixeira e que o próximo boot sobe a mais nova;
   - abrir um jogo que precisa atualizar ou carregar antes (emulador ou loja) e conferir que só o tempo com o jogo na tela conta hora;
   - abrir o Orbitals de novo com um jogo rodando e conferir que o Guia abre;
   - fechar o app pelo menu e pelo Guia e conferir `clean` no `lifecycle-trace`;
   - trocar o idioma nos dois modos e voltar;
   - apertar Sincronizar agora duas vezes e conferir que as horas não dobram.
   O que não deu para fazer vai para o relatório como "não verificado", com o motivo. Item de risco não verificado bloqueia a versão até o dono decidir.
   **Como fazer (06/12/2026):** o que é automatizável sai da suíte Playwright (`node scripts/regressao/rodar.mjs`, ver `testing-and-verification`), uma rodada só, lendo só o resumo. Escopo pelo que a versão tocou (`git diff <última tag>..HEAD` contra o `toca` dos casos e o `COBERTURA.md`), não o app inteiro. Agente não dirige o app à mão pelo CDP. O que só dá em aparelho (boot de console após atualizar, jogo real, Ally, Sincronizar com conta) vira lista para o dono conferir depois de publicar.
4. **Conferência em Sonnet, contexto limpo.** Quem implementou não confere a própria versão: rodar a suíte, a régua e o `checar` e ler o resumo sai por comando direto da conversa ou por agente Sonnet separado, como manda o `AGENTS.md`. Opus entra só para escrever caso ou consertar falha.

5. **Todo pedido do dono tem prova.** O plano da iniciativa tem a tabela "Pedidos do dono": cada pedido feito na conversa entra numa linha na hora, com a prova de que funciona (teste que exercita o efeito, não só a config, ou print do app). Pedido repassado para outra sessão continua na tabela de quem o recebeu do dono até a prova voltar. A versão não sai com linha sem prova. Origem: o som do Xbox (05/12/2026) foi dado como feito porque a config mudou, mas o motor de som não tinha a voz e seguia tocando Aero.

**Release com árvore limpa (16/12/2026).** O `fork-release.js` faz `git add -A` antes da tag: confira `git status` no worktree da branch da release e não gere com mudança de outra sessão pendente. Se houver, guarde num ramo `wip/<assunto>` (commit, volta para a branch, gera, depois `git cherry-pick -n wip/<assunto>` e `git reset` para devolver sem commit).

6. **Toda interação tem teste de unidade** (pedido do dono, 24/12/2026). O `checar.mjs` tem a etapa **interações com teste**, que roda em
   toda versão: cada pedido da tela ao app precisa de teste que prove que ele chama a ação certa, com os dados certos.
   Pedido novo sem teste reprova. A dívida das ações por dentro está em `scripts/regressao/interacoes-sem-teste.json` e
   só pode diminuir: `--aceitar-novas` não se usa para fazer a versão passar.

Bug que escapou para o dono vira teste antes da correção (`investigar-bug`) e, se o fluxo for novo, entra no roteiro do item 3.

## Como rodar os comandos

Sem `node` no PATH, use o Node que vem com o Electron do projeto (é o que existe na máquina do dono):

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'; $node = '.\node_modules\electron\dist\electron.exe'
& $node scripts/auditoria/travadas.mjs
Remove-Item Env:\ELECTRON_RUN_AS_NODE
```

## Passos

1. **Travadas do uso real.** `scripts/auditoria/travadas.mjs --desde <data da versão anterior>`. Compare com o relatório da versão anterior (no plano da release). Pronto quando: o ranking está no relatório e nenhuma etapa piorou sem explicação. Etapa nova no topo ou pior caso acima de 5 s vira item para o dono decidir (corrigir agora ou registrar como próximo trabalho no plano).
2. **Auditoria dos dados.** `scripts/auditoria/saude-dados.mjs`. Pronto quando: "sessões com jogo de mesmo nome na biblioteca" está em 0, as pastas de capturas sem jogo foram olhadas (pasta com nome diferente do jogo da biblioteca é bug de ligação; jogo desinstalado é normal), o Cofre não caiu no número de backups reconhecidos e o fechamento do app está em `clean` nas últimas aberturas (`killed-or-crashed` repetido vira investigação com o `lifecycle-trace`).
3. **Régua completa.** `scripts/checar.mjs --versao` faz este passo e o 4 numa rodada só (~10 min): confere a CPU, roda testes e régua estática juntos e depois a régua completa e o roteiro, um de cada vez. Rode **uma vez**, com o Orbitals do dono fechado (portas 9333/9339 livres) e avisando o dono para não mexer no PC até o fim. Pronto quando: nenhuma métrica reprova contra `orcamento.json`; métrica que melhorou entra no relatório.
4. **Testes e roteiro.** Saem do mesmo `checar.mjs --versao`. Pronto quando: zero falha nova. Falha que já existe e não está marcada como conhecida é marcada no `mapa.json` com motivo e data (ou corrigida), nunca ignorada em silêncio. Revise também se as falhas conhecidas ainda falham: a que voltou a passar perde a marca.
5. **Notas da versão.** `CHANGELOG.md` com a seção da versão em linguagem do dono (o que ele vai notar, não o nome da função). Pronto quando: `scripts/fork-release.js notes <versão>` imprime a seção.
6. **Publicar.** Só com pedido explícito do dono: `publish-release.bat <versão>`. Pronto quando: tag e Release no GitHub com os três arquivos (zip windows, zip do código, `SHA256SUMS.txt`) e o workflow de build verde.
7. **Reabertura.** Depois da publicação o script fecha e reabre o Orbitals do dono, a não ser que haja jogo em execução. Pronto quando: o log do app mostra `Starting` com a versão nova e o processo continua vivo depois de alguns segundos. Se não reabriu, diga ao dono e investigue `safeRelaunchApp` em `scripts/fork-release.js` (já houve o script se matando junto com o app, 28/11/2026).

## Relatório da revisão

- Ranking das travadas (as 10 primeiras) e a comparação com a versão anterior.
- Resumo da auditoria (as cinco seções) e o que virou correção.
- Tabela da régua: métrica, valor, teto, situação.
- Testes e roteiro: passou, falha conhecida, falha nova.
- O que não foi verificado e por quê (por exemplo: régua não rodou porque o Orbitals estava aberto com jogo).
