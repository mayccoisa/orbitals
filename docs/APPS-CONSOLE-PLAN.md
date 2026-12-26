# Apps no Console: Arquivos, YouTube, Navegador e streaming

Branch `feat/apps-console`, pasta de trabalho `.claude/worktrees/apps-console`, a partir da `main` na 1.39.1.
Pedido do dono em 24/12/2026: "quero muito aquela parte de arquivos que ele fez e a parte de navegador e os apps que
ele colocou, o YouTube daquele jeito". "Ele" é o tema Aniki ReMake do Playnite, estudado instalado neste PC.
O Aniki é só referência de comportamento: nenhum arquivo, código, arte ou som dele entra no Orbitals.

## Como o Aniki fez

- **Apps**: página própria no topo. O fundo é a arte do app em foco, com o nome e uma linha de descrição à esquerda e
  uma fila de quadros embaixo que anda até o app escolhido. Apps de fábrica são fixos; o usuário soma programas e sites.
- **Arquivos**: menu lateral (acesso rápido, discos com espaço livre, Lixeira), caminho no alto, grade ou lista, ordem e
  filtro por tipo, prévia do item em foco e um menu de ações. Copiar e recortar ficam numa etiqueta até colar.
- **Navegador e streaming**: usam o motor do Edge (WebView2), que traz a proteção de vídeo (Widevine e PlayReady).
- **YouTube Music** (25/12/2026): também no motor do Edge, no Windows. O Google recusa a senha no motor do Orbitals ("Não foi
  possível fazer o login") e aceita no do Edge, conferido nos dois. Fora do Windows continua no motor do Orbitals.
- **YouTube**: abre a versão de TV (`youtube.com/tv`) dizendo ser uma TV. O direcional vira seta; o login é por código.

## O que foi provado neste PC (24/12/2026)

| Teste | Motor do Orbitals (Electron) | Motor do Edge (WebView2) |
|---|---|---|
| YouTube de TV abre | sim | sim |
| Comandos chegam na página | sim | sim |
| YouTube Music e Stremio abrem e andam pelo direcional | sim | não medido |
| Proteção de vídeo (Netflix e afins) | não (`NotSupportedError`) | sim, Widevine e PlayReady |

Tocar um filme da Netflix com conta não foi testado.

## Decisões do dono

- **A1.** Apps é uma seção própria no topo: Início, Biblioteca, **Apps**, Notícias, Loja, por LB/RB ou clique. Muda a H11
  do `HOME-FOCO-NO-JOGO-PLAN` (quatro seções) e a aba Apps sai da Biblioteca do Console.
- **A2.** Streaming toca dentro do Orbitals, como no Aniki. Nada de abrir uma janela separada do Edge.
- **A3.** Arquivos completo: ver, abrir, copiar, mover, renomear, extrair zip e mandar para a Lixeira. Nunca apaga de
  vez, pergunta antes de substituir e não altera pastas do Windows nem os dados do Orbitals.

## Decisões provisórias (o dono confirma)

- **P1.** Só no tema Console por enquanto. No Desktop, a aba Apps da Biblioteca segue com Música e Discord.
- **P2.** YouTube usa o motor do próprio Orbitals: funciona hoje, sem baixar nada, e serve também no Linux. O motor do
  Edge entra só para Netflix, Prime Video, Disney+ e Crunchyroll, e para o Navegador.
- **P3.** App que ainda não funciona não aparece. Netflix e Navegador entram na página quando a fatia deles ficar pronta.
- **P4.** Substituir manda o arquivo antigo para a Lixeira antes; se isso falhar, nada muda.
- **P5.** Programa, script e tipo desconhecido só abrem depois de um "Abrir assim mesmo".
- **P6.** Caminho de rede (`\\servidor`) fica fora da primeira versão.
- **P8.** Cada serviço tem perfil próprio no motor do Edge: limpar os dados do Navegador não sai da Netflix.
- **P9.** O Navegador busca no Google, guarda até 60 favoritos e só a última página de 8 sites, para voltar, não para vigiar.
- **P10.** O Navegador nega câmera, microfone, localização e avisos, não guarda senha e não abre programa pedido por site.
- **P7.** Os quadros usam desenho próprio, sem logo de marca feito à mão.

## Fatias

1. **Seção Apps.** `renderer/fork/theme/console-apps.js`, `console-apps.css` e `apps-rules.js` (catálogo puro). Quadros:
   YouTube, YouTube Music, Stremio, Música, Discord, Arquivos e os outros apps de mídia do usuário (Nuvio). As entradas antigas de Música e
   Discord (Guia, Configurações, avisos) levam à seção nova.
2. **Arquivos.** `main/fork/file-manager.js` (tudo assíncrono), `files-rules.js` (regras puras) e `console-files.js`.
   Uma operação por vez, com progresso e cancelar. A cópia é montada ao lado do destino e só toma o lugar no fim.
3. **YouTube, YouTube Music e Stremio.** `main/fork/web-apps.js`: página embutida só com os endereços de cada um, login
   guardado na pasta de dados do Orbitals. View fecha; Home esconde a página e abre o Guia. YouTube Music e Stremio entraram
   em 24/12/2026, a pedido do dono ("da mesma maneira que fizermos esse YouTube de TV").
   - YouTube Music **não tem versão de TV por endereço** (`music.youtube.com/tv` cai no site comum). Abre o site comum em
     tela cheia e o `web-nav.js` anda pelos itens com o direcional.
   - Stremio abre o `web.stremio.com` do mesmo jeito. Os vídeos dependem do servidor do programa instalado:
     `stremio-server.js` liga o servidor escondido e o desliga ao fechar. Sem o programa, a tela avisa. X no quadro
     oferece abrir o programa instalado.
4. **Streaming: Netflix, Prime Video, Disney+ e Crunchyroll.** O dono liberou baixar o pacote `Microsoft.Web.WebView2`
   1.0.4443.33 em 24/12/2026 ("Pode sim"). Duas DLLs assinadas pela Microsoft ficam em `main/fork/vendor/webview2/`.
   `web-edge.cs` é compilado uma vez no PC (cerca de 1 s) e abre uma janela presa à do Orbitals; `web-edge.js` conversa com ela.
   `web-page.js` é o motor antigo, com os mesmos comandos, e `web-apps.js` escolhe entre os dois.
5. **Navegador**, no mesmo motor: `web-browser.js` (favoritos e últimas páginas) e `console-browser.js` (início). Cursor
   pelo analógico direito, LT e RT rolam, X abre as opções, download só com um sim, limpar dados.
6. **Depois:** Lixeira dentro do app com restaurar, pastas de apps e reordenar, programas e sites do usuário com capa,
   fixar no Início, bloqueador de anúncios, paridade no Desktop.

## Ambiente de teste

`dev-apps.bat` abre o app em janela com dados próprios em `dev-apps-data\`. Os testes de Arquivos usam só pastas
temporárias. O app instalado e a pasta de dados dele não são tocados.

## Estado

24/12/2026: fatias 1 a 5 prontas na branch, com PR para a `nightling`. Unidade em `tests/fork/file-manager.test.js`, `web-apps.test.js`,
`web-edge.test.js`, `thumb-helper.test.js` e `apps-console.test.js`; fluxos em `scripts/regressao/fluxos-apps.mjs`.

Medido no app com internet (fatias 4 e 5): Netflix pronta em 2,2 s, Prime 1,6 s, Disney+ 0,8 s, Crunchyroll 1,1 s; maior
travada do processo principal 44 ms; nenhum auxiliar vivo depois de fechar a página ou o app.

Revisões de qualidade e de segurança feitas e corrigidas. O que mudou por causa delas:

- Mover no mesmo disco vai direto da origem para o lugar; nome provisório só em cópia e extração, anotado em `files.json`
  e limpo no uso seguinte. Nome em uso nunca é sobrescrito (link do NTFS no lugar do rename).
- `AppData\Roaming\Microsoft` e `AppData\Local\Microsoft` são só leitura. Pasta de rede também.
- A marca "veio da internet" segue na cópia e no que sai do zip. A cópia entre discos só tira a origem depois de gravar.
- Miniatura sai do processo principal (`thumb-helper.js`): a maior travada caiu de 533 ms para 16 a 25 ms.
- Download começa como troca de página no Edge: a página não pode ficar marcada como "carregando", senão ignora os botões.
- O Edge pede permissão no segundo download do mesmo site; só essa é aceita, porque o Orbitals pergunta em cada um.
- Pergunta da própria página ("Sair sem salvar?") para a página até a resposta: a espera de 8 s que encerra página travada
  não conta nesse tempo. Da quinta pergunta seguida em diante vale não.
- Toque na página devolve o foco ao Orbitals; num campo de texto, abre o teclado na tela.

Exceção registrada: "Abrir assim mesmo" é confirmado na tela (P5). O processo principal só aceita o sim para o arquivo que
acabou de perguntar, uma vez e se ele não mudou. Um código estranho rodando na tela ainda poderia fazer as duas chamadas.

Teste pelo controle no app real (24/12/2026, controle simulado no PC, conta do YouTube conectada pelo QR code pelo dono):

- YouTube: o login fica depois de fechar o app; navegar, tocar com som, pausar, avançar, buscar e voltar com B e View.
- YouTube Music tocou uma música sem conta. Stremio, Netflix, Prime Video, Disney+ e Crunchyroll abrem e se navegam até o login.
- Corrigido: o foco sumia quando a página trocava o botão por outro igual ou se redesenhava; pulava campo desalinhado e ia
  parar no rodapé; não alcançava botão de aviso com um cartão por trás; pulava o campo que a página já tinha em foco;
  parava num campo de senha que a Netflix esconde numa caixa recolhida.
- Corrigido: com a CPU em 100% uma página boa era encerrada como travada. A espera foi de 8 s para 20 s (B e View seguem
  imediatos), e o motivo de uma queda agora vai para o registro.
- Os streamings não oferecem QR code nestas páginas: pedem e-mail ou telefone.

Na Nightling, Apps fica só com os testes unitários (pedido do dono, 24/12/2026): `rodar.mjs --nightling` pula os `soEstavel`.

Não testado: filme protegido com conta, toque e controle de verdade no ROG Ally, item maior que a cota da Lixeira do Windows.

Próximo passo: o dono testa no ROG Ally e com as contas de streaming, e decide o merge da PR.
