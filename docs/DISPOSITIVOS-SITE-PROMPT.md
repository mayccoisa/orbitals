# Pedido para a IA do site (playnite-hub) · Dispositivos do Orbitals

Copie tudo abaixo da linha e cole na IA que trabalha no projeto `playnite-hub` (site + Worker).

---

Você vai trabalhar no projeto `playnite-hub` (site React + Worker em `worker/src/`). Leia o `CLAUDE.md` do projeto
antes. Tudo em português do Brasil.

## Contexto

O Orbitals (app de jogos no PC e no ROG Ally X) já envia as sessões de jogo ao Worker por `POST /api/device/push`,
autenticado pela chave do aparelho (`x-device-key`, `pnh_…`, ver `worker/src/dispositivos.js` e `worker/src/push.js`).
Cada sessão já fica em `users/{uid}/games/{jogo}/sessions/{id}` com `device` (nome) e `installId` (id do aparelho).
O dono quer duas coisas novas, com o **mínimo de dados na nuvem** (só sessões: jogo, início, duração, aparelho;
nunca capturas, nunca saves por este caminho):

1. **Entrar no Orbitals sem colar chave**: login opcional dentro do app, por **código curto** (principal) e por
   **e-mail e senha** (alternativa). O aparelho recebe a chave dele no fim.
2. **Baixar as sessões dos outros aparelhos** da mesma conta, para o Orbitals do PC mostrar o que foi jogado no Ally e
   vice-versa.

Regras que valem para tudo: cada aparelho continua autoridade só sobre a própria parte (o push não muda); a chave de
aparelho nunca fica guardada em texto puro (só o SHA-256, como hoje); nada vai ao ar sem o aval do dono; testes do
Worker (`npx vitest run src worker`) e `npm run build` passando; `npm run test:rules` se mexer em `firestore.rules`.

## Parte 1 · Login por código (fazer primeiro)

Fluxo de TV (como YouTube/Netflix): o Orbitals mostra um código; a pessoa, já logada no site (celular ou PC), digita o
código, escolhe o aparelho e confirma; o Orbitals, que está esperando, recebe a chave.

**Rotas novas no Worker:**

- `POST /api/device/code` (sem login). Corpo: `{ maquina, modelo, fabricante, tipoSugerido, versao }` (o que o
  Orbitals mede; tudo opcional, textos curtos). Responde `{ codigo, espera, expiraEm, intervalo }`:
  - `codigo`: 6 caracteres de um alfabeto sem letras confusas (sem 0, O, 1, I, L), mostrado como `ABC-DEF`.
  - `espera`: segredo aleatório (32 bytes) que só o Orbitals conhece; guarde só o hash dele.
  - validade de 10 minutos; `intervalo` sugerido para consultar (3 s).
  - Guardar em `deviceCodes/{codigo}` (sem match nas Security Rules, só o Worker lê):
    `{ hashEspera, info, criadoEm, expiraEm, status: 'aguardando', uid: null, escolha: null }`.
- `GET /api/device/code/{codigo}` (logado, token do Firebase). Para a página de confirmação: devolve `info` do pedido e
  a lista de aparelhos da conta (`users/{uid}/aparelhos`, sem revogados) com **um marcado como `parecido`** (mesmo
  `modelo` registrado no envio, ou nome que contenha o `modelo`/`maquina`). Código vencido ou usado: erro claro.
- `POST /api/device/code/{codigo}/confirm` (logado). Corpo: `{ aparelhoId }` para "é este" ou
  `{ novo: { nome, tipo } }` para "aparelho novo". Grava `uid`, `escolha` e `status: 'confirmado'`. Não cria chave
  ainda.
- `POST /api/device/code/poll` (sem login). Corpo: `{ codigo, espera }`. Respostas: `{ status: 'aguardando' }`,
  `{ status: 'vencido' }`, ou, uma única vez, `{ status: 'pronto', chave, aparelhoId, nome, tipo }`. É aqui que a chave
  nasce: `criarChave` para aparelho novo; para "é este", uma função nova que cria **mais uma chave** para o aparelho
  existente (a do Playnite continua valendo; decisão provisória do dono). Depois de entregar, `status: 'usado'` e
  apaga `escolha`/`hashEspera`. A chave nunca fica gravada.
- Consequência de "mais de uma chave por aparelho": hoje `users/{uid}/aparelhos/{id}` tem um só `chaveHash`. Guarde as
  chaves extras em `chaveHashes` (lista) e faça `revogarChave` revogar **todas**. Teste isso.
- Limites: criar código, no máximo ~10 por IP por hora; confirmar, no máximo ~10 códigos errados por conta em 10 min;
  poll mais rápido que o intervalo responde `aguardando` sem ler o banco. Código errado e código vencido têm mensagens
  diferentes.

**Página nova no site:** `/entrar-aparelho` (só logado; quem não está logado vai para o login e volta). Campo do
código (aceita com ou sem hífen, minúsculas), depois a lista de aparelhos com o parecido já selecionado e a opção
"Aparelho novo" (nome + tipo: PC, Notebook, Portátil), e o botão Confirmar. Retorno por `toast`, como manda o
`CLAUDE.md`. Textos nos três dicionários. Um atalho para essa página dentro de Dispositivos.

**E-mail e senha (alternativa, mesma parte):** `POST /api/device/login`, autenticado por token do Firebase (o Orbitals
faz o login de e-mail e senha direto na API REST do Firebase Auth e manda só o `idToken`; a senha nunca passa pelo
Worker). Corpo: `{ info, aparelhoId? , novo? }`. Sem escolha, devolve a mesma lista com o `parecido`; com escolha,
devolve `{ chave, aparelhoId, nome, tipo }` como o poll. Documente no `CHANGELOG`/README qual é a chave pública da API
do Firebase que o app deve usar (é a mesma do site, já pública).

**Testes:** código vence; código usado não serve de novo; poll com `espera` errada não entrega nada; "é este" mantém a
chave antiga funcionando e revogar derruba as duas; "aparelho novo" aparece em Dispositivos; limites de tentativa.

## Parte 2 · Baixar sessões dos outros aparelhos

- Em `receberLote` (`push.js`), grave também `recebidaEm` (ISO, hora do servidor) em cada sessão nova. Sessão que já
  existia e foi reenviada **não** muda o `recebidaEm`.
- Script único (com aval do dono antes de rodar em produção) que preenche `recebidaEm` nas sessões antigas com o
  `startedAt` delas.
- `POST /api/device/pull` (chave do aparelho em `x-device-key`). Corpo: `{ desde, limite }` (`desde` é o cursor
  devolvido antes; vazio na primeira vez; `limite` até 500). Responde:
  ```json
  {
    "sessoes": [{ "id": "…", "jogo": "Nome do jogo", "chaveJogo": "nome normalizado", "inicio": "ISO", "segundos": 3600,
                  "aparelhoId": "…", "aparelhoNome": "ROG Ally X", "aparelhoTipo": "handheld" }],
    "aparelhos": [{ "id": "…", "nome": "ROG Ally X", "tipo": "handheld" }],
    "cursor": "…", "temMais": false
  }
  ```
  - Só sessões da conta da chave, **excluindo as do próprio aparelho que pede** (`installId` igual ao `aparelhoId` da
    chave).
  - Ordenadas por `recebidaEm`; o cursor é o `recebidaEm` + id da última devolvida (para não perder empate).
  - Consulta por grupo de coleção `sessions` com `uid` e `recebidaEm` (crie o índice composto em
    `firestore.indexes.json`). Cuidado com a cota diária: uma página por chamada, nada de varrer jogos.
  - Nada além disso: sem capturas, sem conquistas, sem caminhos, sem resumo da sessão.
- **Testes:** não devolve sessão do próprio aparelho; paginação com empate de `recebidaEm`; sessão reenviada não volta
  a aparecer; chave revogada recebe 401 com a mensagem certa; outra conta nunca aparece.

## Entrega

Uma branch por parte (`feat/login-por-codigo`, depois `feat/baixar-sessoes`), PR para a `main`, testes e build
passando, `CHANGELOG.md` atualizado. **Não publique no ar nem rode o script de migração sem o aval do dono.** No fim,
mande ao dono a lista das rotas com exemplos de corpo e resposta: o Orbitals vai ser ligado nelas depois.
