# RetroAchievements: conta por perfil, na nuvem, e lista completa nos jogos retrô

Branch `feat/retroachievements` no app e `feat/retroachievements-por-perfil` no repositório do site.

## Decisões do dono (26/12/2026)

- **D1. A conta é por perfil do Orbitals.** A chave da API é de cada perfil, nunca do aparelho. Vale no lugar da D5 do
  `MULTI-CONTA-PLAN.md` só para o RetroAchievements.
- **D2. A chave vai para a nuvem** da conta e é reaproveitada nos outros aparelhos, sem digitar de novo.
- **D3. Importar do Playnite.** Um botão lê a conta já configurada no Playnite deste PC; quem aperta é o dono. A chave nunca
  aparece em tela, log, commit ou teste.
- **D4. Lista completa sem jogar.** Jogo retrô jogado ou baixado sem conquista ganha mostra todas as conquistas que tem.
- **Depois:** estudar jogos que não têm conquista em lugar nenhum.

## Como ficou

- `main/fork/ra-contas.js` guarda a conta de cada perfil em `ra-contas.json`, com a chave cifrada pelo Windows. O motor
  (`main/ra.js`) continua lendo `cfg.ra`; na troca de perfil é esse valor que muda. A conta que já existia fica com o perfil
  em uso na primeira abertura.
- Conquistas do RetroAchievements têm arquivo próprio (`achievements-ra.json`) e o registro leva a conta: um perfil não vê as
  do outro. As da Steam e as demais continuam da casa.
- `main/fork/ra-listas.js` baixa as listas que faltam, um jogo a cada 1,2 s, parado enquanto um jogo roda, os já jogados
  primeiro. Só pede de novo quando o site diz que há mais conquistas ganhas do que aqui. Abrir a página do jogo pede na hora.
- Nuvem: rota `POST /api/device/retro` do site, só com a chave do aparelho. Os perfis casam pelo nome. Tudo cifrado num
  documento que nem o navegador da própria pessoa lê. Conta que o site do RetroAchievements recusa não sobe.

## Decisões provisórias, para o dono confirmar

- Perfis com nomes diferentes em dois aparelhos não dividem a conta. Com um perfil só no aparelho e uma conta só na nuvem, ela
  é usada mesmo com o nome diferente.
- A conta do RetroAchievements ligada na tela de Conexões do site continua separada desta.

## Ordem para lançar

1. Site primeiro (rota nova; não mexe em nada do que existe).
2. Aplicativo. Sem a rota no ar ele funciona igual, só não leva a conta para os outros aparelhos.

## Pedidos do dono

| Pedido (26/12/2026) | Prova |
| --- | --- |
| Testar com a conta real, vinda do Playnite | pendente: o dono aperta Trazer do Playnite na versão nova. A leitura foi provada com um Playnite falso no mesmo formato |
| Chave por perfil | `tests/fork/ra-contas.test.js` e casos `fluxo-con-retroachievements` e `fluxo-desk-retroachievements` |
| Na nuvem, valendo em outros aparelhos | dois aparelhos no `ra-contas.test.js`; rota em `worker/retroDoAparelho.test.js`. Falta ver com dois aparelhos de verdade, depois de publicar o site |
| Baixar a lista completa dos jogos retrô sem conquista ganha | os mesmos casos: 0 de 24 na página de um jogo nunca jogado |
