---
name: notificacoes
description: 'Contrato técnico das notificações do Orbitals: módulo central no processo principal com fila e fontes, toast que nunca rouba o input da camada do topo, central nos modos Console e Desktop e custo zero no boot. Use ao criar, alterar ou disparar aviso, toast, selo ou central de notificações.'
---

# Notificações

Esta skill fixa **como** notificação funciona no código. **Quais** avisos existem, quando aparecem e com que texto é decisão do dono, fechada no grilling da iniciativa de notificações e registrada no plano dela. Sem esse plano, não invente fonte nem texto: pergunte.

## O que já existe e serve de modelo

`main/fork/achievement-toast.js` (com `renderer/fork/achievements/toast.html`, `toast.js`, `toast.css`): janela própria, sem moldura, transparente, `focusable: false`, `setIgnoreMouseEvents(true)`, sempre no topo, fila de no máximo 20, um toast por vez, fecha por tempo, preferências validadas em `main/fork/achievements.js` (`toastEnabled`, `toastPosition`, `toastSeconds`, `toastSound`…). Aparece por cima do jogo em execução. O módulo central já existe (`main/fork/notifications.js`, com testes em `tests/fork/notifications.test.js`) e a central também: no tema Console, o sino da barra abre a camada `renderer/fork/theme/console-notifications.js` (com selo de não lidas e o resumo de sessão); no tema Padrão, o popover de `renderer/fork/notifications/`. Mudança aqui parte desse código, não do zero.

O sistema novo **generaliza** esse modelo; não cria um segundo mecanismo ao lado. O toast de conquista vira uma fonte do módulo central, com o visual e as preferências que já tem.

## Contrato

1. **Um módulo central no processo principal**, `main/fork/notifications.js`, registrado em `main/fork/index.js` como os outros. Recebe eventos de fontes (`notify({ fonte, tipo, titulo, corpo, jogoId?, acao?, prioridade })`), guarda o histórico e decide se mostra toast. Fonte nova é uma chamada a `notify`, não um módulo novo com janela própria.
2. **Histórico persistido** em JSON pequeno na pasta de dados do app (respeitando `ORBITALS_DATA_DIR`), escrita atômica e assíncrona (`main/fork/util/fsx.js`), limite de itens (por exemplo 200, o mais antigo sai), lido/não lido por item. Leitura inválida ou arquivo corrompido vira histórico vazio com log, nunca exceção.
3. **Deduplicação e limite.** Mesmo evento (fonte + chave) dentro de uma janela de tempo não repete. Rajada vira resumo ("3 promoções na sua lista de desejos"). A fila de toast mantém o teto de 20 do modelo atual.
4. **Toast nunca rouba o input.** Janela `focusable: false` e que ignora o mouse, como o modelo; dentro do app, o toast não é camada do `FORK_MODAL` e não entra na pilha do motor de foco. O controle continua na camada do topo (`modal-input-isolation`). Ação do toast (por exemplo "Ver") só por um atalho declarado no rodapé ou pela central, nunca por foco roubado.
5. **Jogo em execução.** Durante o jogo só aparece o que a preferência permite (hoje: conquista). O resto espera na central. "Não perturbe" e "só na central" são preferências por fonte, com default decidido no plano.
6. **Central nos dois modos.** No Console, a central é uma camada aberta pelo sino da barra (e pelo Guia), navegável por controle, com `data-fx` e B fechando só ela. No Desktop, um painel aberto pelo sino do topo, com mouse e teclado. As duas leem a mesma lista pelo mesmo canal IPC (`fork:notifications:*`, com handler em `index.js` e coberto por `tests/fork/wiring.test.js`); nenhuma lógica de lista duplicada entre os modos (`modos-de-interface`, regra 1).
7. **Selo de não lidas** no sino, atualizado por evento (`webContents.send`), sem polling no renderer.
8. **Aviso do Windows** (Notification do Electron), se o plano pedir, só com o app em segundo plano ou minimizado, e pela mesma decisão do módulo central.
9. **Texto e visual.** Texto curto em pt-BR, título com o fato e corpo com o detalhe ("Save copiado para o Cofre" / "Hollow Knight, há 2 min"). Visual pelos tokens de `padrao-visual`, prefixo `.fkn-`; estado lido/não lido por peso e cor, sem bolinha colorida de destaque sobre o texto.
10. **Conteúdo de fora é hostil.** Título, corpo e ícone que vêm de rede (notícias, loja, RetroAchievements, Steam) passam por escape na tela (`FORK_ESC`) e o ícone pela mesma allowlist de origem do `toast.js`. Ação que abre link segue `ipc-security` (sem `shell.openExternal` com valor da tela fora da allowlist).

## Custo

- **Boot:** o módulo central inicia depois da janela (`fork.startup`), sem I/O síncrono; ler o histórico é assíncrono. A central e o CSS dela carregam sob demanda, na primeira abertura do sino. Medir com `orcamento-performance` (grupos `boot` e `estatico`).
- **Toast:** reusar uma janela em vez de criar uma por aviso quando a fila tiver mais de um item; nunca abrir PowerShell para notificar.

## Passos

1. Leia o plano da iniciativa de notificações. Pronto quando: você tem a lista de fontes e preferências que o dono aprovou. Sem plano: pare e peça o grilling.
2. Escreva o módulo central com testes em `tests/fork/` (dedup, limite, histórico corrompido, jogo em execução, preferência por fonte). Pronto quando: os testes passam.
3. Migre o toast de conquista para fonte do módulo central sem mudar o que o usuário vê. Pronto quando: o caso de conquista do `docs/MAPA-INTERACOES.md` passa igual.
4. Central no modo da fatia, com os casos novos no mapa (`nao-regressao`).
5. Orçamento (`orcamento-performance`) e relatório.
