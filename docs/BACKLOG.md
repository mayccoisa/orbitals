# Backlog do Orbitals

Pedidos do dono. Cada um só vira trabalho quando o dono pedir (ver "Como uma iniciativa anda" no
`AGENTS.md`).

| # | Pedido | Data | Situação |
|---|---|---|---|
| 1 | **Armazenamento na nuvem:** um lugar no app para acessar o que está guardado na conta e ver os mods e os saves. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 2 | **Ícones das conquistas:** mostrar o ícone de cada conquista na lista do jogo. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 3 | **Conquistas que cativam:** refazer os indicadores do topo da tela de Conquistas (Platina, Ouro, Prata e Bronze) com muito mais impacto, a ponto de dar vontade de ir atrás da próxima conquista. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 4 | **Ícone da plataforma nas conquistas:** na tela de conquistas do jogo, trocar o nome escrito ("Steam") pelo ícone que o app já usa para a plataforma. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 5 | **Conquista abre ao clicar:** ver a interação da conquista, como no Guia. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 6 | **Mods e saves remodelados:** excluir em ícone, com janela de confirmação que avisa o que acontece, e "Ativo" em verde. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 7 | **Guia rápido com jogo aberto:** ver como ficam as conquistas e as anotações. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling (`docs/CONQUISTAS-NUVEM-PLAN.md`) |
| 8 | **Busca na Biblioteca do Desktop:** achar o jogo já na aba Plataformas (e em Coleções). | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling |
| 9 | **Horas por biblioteca no Desktop:** a Steam mostrava sempre 0 h no ano; a conta agora sai das sessões de cada jogo. | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling |
| 10 | **Varredura da biblioteca**: de tempos em tempos (frequência por conta), com andamento por plataforma, resultado, histórico com saldo e "Varrer agora". Plano em `VARREDURA-BIBLIOTECA-PLAN.md` | 22/12/2026 | Feito na branch `nightling`; sai na próxima Nightling |

## Notas

- **2.** Visto na tela de conquistas do Dressmaker (Steam): todas aparecem com o troféu genérico. No `achievements.json`
  do dono, as conquistas conferidas desse jogo estão com o campo `icon` vazio. Causa: gravadas por versões antigas, que não guardavam o
  ícone; e o servidor antigo de imagens da Steam não tem os jogos novos.
- **3.** Hoje são quatro caixas iguais, com ícone pequeno, número e a regra de raridade em cinza: a Platina não se destaca
  do Bronze e nada diz o que falta para a próxima. O item 2 faz parte do mesmo efeito. Ideias a decidir com o dono, ainda
  não aprovadas: troféus grandes com material e brilho próprios, Platina como peça principal, "faltam N para a próxima
  Platina" com o jogo mais perto, a conquista mais rara em destaque e uma animação ao ganhar troféu novo.
- **4.** É o texto acima de "Progresso de conquistas", ao lado da capa. Vale para as outras plataformas também.
- **7.** O Guia só mostrava conquistas de RetroAchievements, Xenia e RPCS3. Jogo de PC não tinha a opção; agora usa as do app.
