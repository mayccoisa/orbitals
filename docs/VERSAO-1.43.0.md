# Portão da 1.43.0 (26/12/2026)

Duas iniciativas: `FAN-GAMES-PLAN.md` e `RETROACHIEVEMENTS-PLAN.md`. As tabelas de pedidos do dono e a prova de cada um estão nelas.
Depende do site 0.22.0 (rota `/api/device/retro`), publicado antes.

## Revisão e testes

- Unidade: 2271 de 2272 testes passaram e nenhum falhou. Site: 868 passaram.
- Telas: 185 casos nos dois modos, nenhuma falha nova. Quatro só passaram na repetição:
  - `fluxo-con-fan-games`: dois Orbitals abertos ao mesmo tempo, e um apagava o arquivo do atualizador do outro ao abrir. Consertado, com teste.
  - `fluxo-console-config-escanear`, `fluxo-console-video-canto` e `fluxo-desk-steam-desinstalar`: instáveis já conhecidos de versões anteriores.
- Segurança (RetroAchievements): dez pontos, todos consertados com teste.
- Código, versão inteira: passa. Consertados o aviso de fan game que abria uma janela vazia, o usuário digitado pela metade que passava
  para outro perfil no Console, e a conta antiga em PC sem a cifra do Windows.

## Velocidade, alternando com a 1.42.2 no mesmo PC

| Medida | 1.42.2 | 1.43.0 |
| --- | --- | --- |
| Travada em 20 passos | 0 e 0 | 0 |
| Passo do controle | 2,5 e 2,2 ms | 2,3 ms |
| Trocar de seção | 80,8 e 82,5 ms | 43,5 ms |
| Grade de 3000 jogos | 183,6 e 97,3 ms | 88,5 ms |

Processador com jogo aberto: 22,4 %, na faixa das versões anteriores (17 a 26 %) e ainda acima do teto de 5 %.

## Uso real (1.42.2 no PC do dono, só leitura)

- 76 travadas em 26/12, nenhuma acima de 2,2 s. 59 saíram com o nome da busca de manuais (`autoManuals`), mas o nome é só a última etapa anotada, não a culpada: ver "26/12/2026" em `docs/TRAVADAS-PLAN.md`.
- Dados: 0 sessões perdidas por nome, 142 de 150 cópias do Memory Card ligadas ao jogo.

## Não verificado

- A conta real do RetroAchievements e a passagem dela entre dois aparelhos: o dono aperta Trazer do Playnite na versão nova.
- Uma atualização real do BEYOND JUMP (ele está em dia) e a mudança dos quatro fan games no app instalado.
- Controle físico e ROG Ally. Os casos que abrem janela na frente não foram repetidos: nada deles mudou.
