# Orbitals 1.38.0: do código pronto à publicação

22/12/2026. O desenvolvimento da 1.38.0 está fechado na branch `nightling`. Falta rodar o Portão completo e publicar.
O dono pediu que a sessão de outro PC faça essa parte.

## O que entrou e a prova

| Pedido do dono | Onde está | Prova até aqui |
|---|---|---|
| Aviso de conquista da Steam na hora, com a imagem dela | `main/fork/steam-achievement-watch.js`, `achievements.js` | testes de unidade; saiu na nightling.21. Conquista real: não verificada |
| Migração do portátil | `main/fork/migrar-portatil.js`, `main.js` | 26 testes; ensaio com o app empacotado (ver abaixo) |
| M1 e M2 do ROG Ally sem o Explorer | `main/fork/ally-controller.js`, `system-guide.js`, `console-boot.js` | testes de unidade e revisão aprovada. Botão físico: não verificado |
| Correções das revisões de risco | `game-notes.js`, `auto-updater.js`, `savevault.js`, `hub-sync.js`, `tray.js`, `padwatch.js` | testes de unidade e revisão aprovada |

Checagem rápida (`node scripts/checar.mjs`): tudo ok, 1.058 de 1.059 testes, nenhuma falha nova, lint e régua estática ok.

## O que falta, em ordem

1. **Preparar.** Na worktree da `nightling`: `git pull`, `npm ci` se faltar `node_modules`, e lint instalado
   (`npm ci` em `scripts/lint`). Skill `revisao-de-versao` manda; este documento só diz o que já foi feito.
2. **Ensaio da migração com o app empacotado.** Orbitals fechado e sem atalho dele na área de trabalho:
   ```powershell
   npx electron-builder --win portable -c.extraMetadata.version=1.38.0-nightling.22 -c.directories.output=C:/tmp/ensaio/dist --publish never
   powershell -ExecutionPolicy Bypass -File scripts\ensaio-migracao\instalar.ps1 -Exe "C:\tmp\ensaio\dist\Orbitals Game 1.38.0-nightling.22.exe" -Root C:\tmp\ensaio\a
   powershell -ExecutionPolicy Bypass -File scripts\ensaio-migracao\atualizar.ps1 -Exe "C:\tmp\ensaio\dist\Orbitals Game 1.38.0-nightling.22.exe" -Velho <win-unpacked de versão anterior> -Root C:\tmp\ensaio\b
   ```
   `instalar.ps1 -Dados <data\ real>` leva junto cookies, logs e saves reais (só leitura; config e chave da conta ficam
   de fora). Clique também duas vezes seguidas no portátil na 1ª abertura: ele instala completo ou cancela e abre o portátil.
   Esperado no script: A instala; B só abre o instalado; C, com o instalado quebrado, não perde dados; D volta ao normal.
   **Já feito em 22/12 com o código final:** `instalar.ps1` sem `-Dados`: instalou, na segunda abertura só abriu o
   instalado e, com ele quebrado, voltou ao portátil sem mexer nos dados; consertado, abriu de novo. Com dados reais (36 MB, cookies incluídos) a
   instalação passou no pacote anterior ao último ajuste. **Falta:** `instalar.ps1 -Dados`, `atualizar.ps1` e o clique
   duplo com o código final. Reserve 4 GB livres no disco: neste PC o ensaio chegou a encher o C:.
3. **Portão completo.** Avise o dono para não mexer no PC, feche o Orbitals e rode uma vez: `node scripts/checar.mjs --versao`
   (uns 10 min). Falha nova bloqueia.
4. **Publicar.** Só depois do Portão: `node scripts/fork-release.js publish 1.38.0 --exe`. O comando sobe a versão, commita,
   move a `main` para o HEAD, envia branch, `main` e tag, monta os pacotes, cria a release e atualiza o site.
   O `--exe` é obrigatório: sem ele não sai o portátil.
5. **Conferir.** Release com os zips e o `SHA256SUMS.txt`, site na 1.38.0, workflow verde e `Starting` com a versão nova
   no log. A `nightling` e a `main` terminam no mesmo commit. A PR 20 já está contida na `nightling`.

## Não verificado, para o dono decidir ou conferir no aparelho

- **ROG Ally:** em Botão do Guia, escolher "M1 e M2 do ROG Ally (F13)". Apertar M1 e M2 aos 2 e aos 5 min do login sem
  Explorer, dentro de um jogo, depois de suspender e voltar, e com a opção desligada. Se não responder, o log tem `M1/M2`.
- Atualizar da 1.37 para a 1.38 com o boot no modo Console ligado.
- Jogo real que atualiza ou carrega antes de abrir, e a contagem de horas.
- Sincronizar agora duas vezes com a conta real. Ao trocar de conta no app, as anotações feitas na conta A sobem para a B
  se a B tiver o mesmo jogo.
- Conquista real da Steam durante um jogo.

## Medição do uso real (data\ deste PC, 15 a 21/12, versão 1.34.0)

Nenhuma travada acima de 5 s; a pior foi `fixSpreads`, 2,0 s. Início em 3,1 s, `boot: done` em 4,5 s. Seis fechamentos
`killed-or-crashed` em 13, o último `clean`. O PC de jogos e o Ally não foram medidos.

## Ficou para depois da 1.38.0

- Limite de cópias do Memory Card automático e reaproveitar o download já preparado na atualização.
- Aviso de fechar fora do `FORK_MODAL`; campo `pasta` no `latest.json` do site; FFmpeg "latest" sem conferência de hash.
- `main/updates.js` consulta um repositório que não existe mais (`mayccoisa/meu-hub`) e nunca encontra nada.
- PRs 1 e 13 ficaram fora desta versão.

## Resultado do fechamento (22/12/2026)

- Ensaio da migração: `instalar.ps1 -Dados` (2,3 GB reais), `atualizar.ps1` a partir da 1.37.0 e clique duplo passaram.
- `checar.mjs --versao`: 115 casos de tela, 3 falhas novas. Todas corrigidas e repetidas com sucesso: atalho não reconhecido
  quando o app abre pelo nome curto do Windows (`old-version.js`) e dois casos que contavam cartões escondidos na Home.
- Régua: `console_secao_ms` melhor que a 1.37.0 no mesmo PC. `cpu_parado_pct` e `cpu_jogo_pct` acima do teto, sem conclusão:
  o PC estava em uso e com acesso remoto, e a 1.37.0 variou de 6% a 32%. O dono dispensou a medição para esta versão.
  Próxima versão: medir com o PC livre, olhando o processo principal com jogo aberto.
- Seguem não verificados os itens da lista acima e o ROG Ally de verdade baixando os mods.
