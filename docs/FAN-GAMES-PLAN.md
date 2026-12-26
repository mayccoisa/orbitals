# Fan Games: achar sozinho e atualizar por dentro

Pedido do dono (26/12/2026): "fui ver o Beyond Jump Force lá e não encontrei ele na biblioteca de fangame" e "para esses
casos de fangame tem que ter um formato de atualização diferente". A plataforma existia desde 23/12, mas ficava escondida
até alguém mover um jogo à mão, e o botão Atualizar só abria o programa do jogo em outra janela.

## Decisões (26/12/2026)

- **D1. Sugere, nunca move sozinho.** O Orbitals reconhece fan games já importados e pergunta, com todos marcados. Quem foi
  recusado não é perguntado de novo; continua no botão das Configurações.
- **D2. Como reconhece.** Uma lista curta de fan games conhecidos, pelo nome, e o formato do atualizador guiado (D3).
  Só ter um "updater.exe" não basta: jogo comercial também tem.
- **D3. Atualizador guiado.** `Updater.exe` com um `updater.json` do lado (endereço e chave pública) aceita ordens sem
  janela. É o do BEYOND JUMP ULTIMATE STARS. O Orbitals usa o próprio programa do jogo, que confere a assinatura, guarda o
  que trocou e recusa mexer com o jogo aberto.
- **D4. Outros atualizadores** (YGO Omega) continuam com o botão que abre o programa deles.
- **D5. Avisa e espera.** Confere poucos minutos depois de abrir, no máximo a cada 12 horas, e ao abrir a aba Downloads.
  Nunca com um jogo rodando. Só atualiza quando a pessoa manda.
- **D6. Na mesma aba Downloads** da Steam e dos recomps. Um por vez, e o próximo espera o jogo aberto fechar. Cancelar vale
  até começar a trocar os arquivos.
- **D7. Pasta de Fan Games** nas Configurações dos dois modos: tudo que aparece nela já entra na plataforma.
- **D8. O jogo em atualização não abre** pelo Orbitals até terminar.

## O contrato do atualizador guiado

| Ordem | Resposta |
| --- | --- |
| `--check --no-pause` | código 0 em dia, 2 tem atualização; `updater\status.txt` com `installed`, `latest` e `available` |
| `--yes --machine --no-pause` | linhas com `@`: `@phase check/download/apply`, `@check feitos total ...`, `@dl feitos total por_segundo`, `@done versão`, `@error motivo` |

## Fatias

1. Motor (`main/fork/fan-games.js` e o worker), sugestão e aba Downloads.
2. Página do jogo, janela da sugestão e pasta nas Configurações, nos dois modos.

## Fora

- Baixar um fan game que ainda não está no PC.
- Fechar o Orbitals no segundo da troca: o atualizador termina sozinho, mas ao reabrir o Orbitals não sabe que ele ainda está trocando.
- Desfazer a atualização por dentro do Orbitals (o atualizador do jogo tem `--rollback`).

## Pedidos do dono

| Pedido (26/12/2026) | Prova |
| --- | --- |
| Beyond Jump aparecer em Fan Games | Na cópia da biblioteca dele, a sugestão traz exatamente os quatro jogos entre 196. No app instalado falta a versão nova e um toque em Mover 4 jogos |
| Atualização própria dos fan games | `fluxo-con-fan-games` e `fluxo-desk-fan-games`: avisa, baixa, acompanha na aba Downloads e o programa roda de verdade. O `Updater.exe` real foi conferido numa cópia (1.0.16, em dia), atualizou um jogo falso de um servidor local e parou no meio sem deixar processo nem arquivo trocado |
| YGO Omega, One Piexel Offline e Digimon Mega Rumble Arena também entram | Mesma sugestão. YGO Omega fica com o botão que abre o `OmegaUpdater.exe`; os outros dois não têm atualizador na pasta |

## Não verificado

- Uma atualização real do BEYOND JUMP: ele está em dia, então só dá para ver quando sair a próxima versão.
- Controle físico na janela da sugestão.
