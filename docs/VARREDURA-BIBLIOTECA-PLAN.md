# Varredura da biblioteca · decisões e fatias

Iniciativa: varrer a biblioteca de tempos em tempos mostrando o andamento por plataforma, dizer o que mudou (novos, não encontrados, novos na Steam sem instalar) e guardar o histórico com o saldo de cada varredura. Referência do dono: Playnite. Decisões em 22/12/2026.

## Como era

- `local-check.js` conferia uma vez por semana, em silêncio, e `library-checks.js` guardava um registro por fonte (Jogos Locais, emuladores, Steam). O log só aparecia dentro de Jogos Locais.
- O botão "Atualizar" relia a biblioteca sem dizer o que mudou. A lista de não instalados da Steam era outra consulta, sem comparação com a anterior.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Frequência configurável por usuário** (guardada na conta do Orbitals): toda abertura, 6 h, 12 h, um dia, uma semana ou só manual. Começa em **um dia**. | Dono; o padrão é proposta |
| D2 | **Andamento:** aviso pequeno; ao clicar, uma janela mostra as plataformas já varridas e, no fim, a mesma janela vira o resultado. | Dono |
| D3 | **Jogo novo nas pastas locais: perguntar antes.** Conta como "para escolher" e abre a lista. | Dono |
| D4 | **Varrer agora** nos dois modos: Biblioteca, janela da varredura e Configurações. | Dono |
| D5 | **"Novo na Steam sem instalar"** = apareceu na conta desde a última varredura (mesma ideia do D17 de IMPORTAR-LOJAS). A primeira varredura da conta só conta o total. | Proposta |
| D6 | **Saldo** = total de jogos da biblioteca agora menos o da varredura anterior. HD desligado não vira perda. | Proposta |
| D7 | Nunca começa com jogo aberto. Se um jogo abre no meio, as fontes que faltam ficam para a próxima. | Regra do projeto |
| D8 | O histórico continua em `library-checks.json`, agora com 120 registros; os antigos aparecem junto. | Proposta |

## Fora do escopo

- Não instalados da Epic, GOG e Xbox: dependem do login das lojas (fatias 3 a 5 do IMPORTAR-LOJAS). Os instalados delas entram na varredura.

## Fatias

1. **Motor** (`main/fork/library-scan.js`): etapas por fonte, leitura nova das pastas, conta da Steam, registro com saldo, frequência por conta.
2. **Telas** (`renderer/fork/library/library-scan.{js,css}`): aviso clicável, janela com andamento, resultado e histórico, nos dois modos.
3. **Configurações** nos dois modos e o aviso na central.

## Situação

Três fatias prontas em 22/12/2026 na branch `nightling`. Testes: `tests/fork/library-scan.test.js` e os casos `fluxo-desk-varredura` e `fluxo-console-varredura` (`VARREDURA_PRINTS=<pasta>` guarda os prints).

- Recompilações são lidas alguns segundos depois do boot; a varredura espera essa leitura, senão o saldo daria um salto na segunda.
- A conta da Steam só aparece com a chave da API e o SteamID salvos; sem isso a linha mostra só os instalados.
- Falta ver com a conta real da Steam do dono e com a biblioteca de mil jogos.

## Ajustes pedidos em 23/12/2026

| # | Decisão | Origem |
| --- | --- | --- |
| D9 | O nome na tela é **Escanear / escaneamento**. Código, ids e este plano continuam com "varredura". | Dono |
| D10 | Escaneamento **manual** abre a janela do resultado sozinho no fim, nos dois modos, também se a pessoa fechou a janela no meio. Espera se houver jogo aberto ou outra camada na frente. O automático nunca abre janela. | Dono |
| D11 | Nas Configurações do Console a janela abria atrás da tela (z-index 80 contra 1200) e o aviso pequeno ficava escondido: agora os dois ficam na frente. Caso `fluxo-console-config-escanear`. | Bug |
| D12 | Avisos das Configurações do Console ficam embaixo, acima das dicas, e somem em 5 s. | Dono |
