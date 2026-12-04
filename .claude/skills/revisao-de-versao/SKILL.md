---
name: revisao-de-versao
description: 'Checklist obrigatório antes de publicar uma versão do Orbitals: travadas do uso real, régua de performance completa, fechamento do app, testes e roteiro sem falha nova, auditoria dos dados e reabertura depois da atualização. Use quando o dono pedir para fechar, publicar ou gerar uma versão, antes de rodar o publish-release.'
---

# Revisão de versão

A régua de cada fatia (`orcamento-performance`, `nao-regressao`, `testing-and-verification`) prova que a fatia não piorou nada. Esta revisão olha o produto inteiro, uma vez por versão, com os dados e o log **reais** do dono, porque foi lá que apareceram os problemas que as fatias não viram: horas e prints do REANIMAL sumidos depois da migração, 111 backups da Steam como "PC", o visualizador de capturas cortado e 1.294 travadas do processo principal numa semana (28/11/2026).

Nada aqui escreve no `data\` do dono: os scripts de auditoria só leem.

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
