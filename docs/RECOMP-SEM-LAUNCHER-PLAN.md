# Recompilações sem abrir o RecompLauncher

Pedido do dono (23/12/2026): "quero nunca precisar abrir o Recomp Launcher. O Orbitals deve atualizar e recompilar as
recompilações por trás, só com comando dentro dele, inclusive no Donkey Kong [...]. E quero poder escolher jogo por jogo
quais recompilam de novo assim que são atualizados, em vez de uma opção só para todas."

Este plano troca a decisão de 30/11/2026 do `RECOMP-LAUNCHER-PLAN.md` (o Atualizar de instalador próprio abria o
RecompLauncher). A instalação de um jogo novo continua fora: aqui só entra jogo que já está na biblioteca.

## O que foi medido (só leitura)

- O modo `own` do RecompLauncher só diz "programa escolhido pelo jogador". O pacote é um zip comum, então dá para trocar.
- O Donkey Kong roda de uma pasta **fora** do pacote. O pacote já estava na 0.7.3 e o jogo aberto era da 0.4.2: trocar o
  pacote nunca atualizou o jogo. Quem sabe a versão real é o `dkb-install.json` da pasta do jogo.
- O RecompLauncher fica aberto na bandeja quase sempre. Exigir que ele feche obrigava a pessoa a mexer nele.
- A receita (`recomplauncher.json`, esquema público) manda: argumento com arquivo não escolhido fica de fora; com
  `keeps_copy`, a recompilação roda sem o original; `prepare.env` entra no processo.

## Decisões

- **D1. Nenhum caminho de Atualizar ou Recompilar abre o RecompLauncher.** O botão "Abrir o launcher" das Configurações
  continua, porque ali é a pessoa que pede.
- **D2. RecompLauncher aberto não impede a atualização.** O Orbitals nunca grava o `library.json` com ele aberto, porque ele
  guarda a biblioteca na memória e escreveria por cima. O que foi feito vai para `recomp-own.json`, vale na hora para
  a tela do Orbitals e passa para o `library.json` quando o RecompLauncher fechar. Se ele mesmo mexer no jogo, vale o dele.
- **D3. Jogo fora do pacote:** a versão mostrada é a do jogo construído. Atualizar troca o pacote e recompila **na pasta
  de onde o jogo abre**. Se a compilação falhar, o jogo não conta como atualizado. Antes dela, os saves e as
  configurações são copiados para os dados do Orbitals; sem a cópia, nada roda. Cópia antiga só sai depois de uma
  compilação que deu certo, e a de antes da primeira falha fica. O `recomp-own.json` lembra a compilação que não
  terminou (`building`), para o jogo continuar dando para recompilar mesmo sem o registro do instalador.
- **D4. A escolha é por jogo**, sem opção geral. Ordem: o que a pessoa marcou no Orbitals; o que ela marcou no
  RecompLauncher; a opção geral antiga do Orbitals (ligada por padrão). Jogo fora do pacote começa ligado.
- **D5. "Recompilar agora"** existe para todo jogo com receita, e aparece na página quando o jogo foi construído por uma
  versão mais velha que a do pacote.
- **D6. Arquivo original que falta é pedido no Orbitals**, em Configurações, e fica guardado em `recomp-own.json`. O que sumiu do
  disco ou foi recusado pelo compilador volta a ser pedido.
- **D7. Compilação em prioridade baixa e sem janela.** Não começa com jogo aberto, nem com programa
  rodando de dentro da pasta dele, e o jogo não abre pelo Orbitals enquanto é mexido.
- **D8. Receita com algo que o Orbitals não conhece não roda** (por exemplo `{config}`, fora do esquema público): ele diz
  o motivo em vez de adivinhar o caminho.

## Fatias

1. Receita e versão real do jogo (`recomp-recipe.js`), registro próprio (`recomp-own.js`), atualizador sem `openLauncher`.
2. Escolha por jogo, Recompilar agora e arquivo que falta, no Console e no Desktop.
3. Testes de tela com a janela fora da tela, prints e PR.

## Fora desta entrega

- Pacotes que não são `.zip` (instalador `.exe`): o Orbitals avisa que não dá para trocar.
- Instalar ou configurar pela primeira vez um jogo que ainda não abre.
