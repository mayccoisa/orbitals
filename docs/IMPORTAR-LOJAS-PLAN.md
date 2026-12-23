# Jogos das lojas de PC sem instalar · decisões e fatias

Iniciativa: a Biblioteca passa a mostrar também os jogos que a pessoa **possui mas não instalou** na Epic, GOG e Xbox, e a Steam entra na mesma regra. Para saber o que a pessoa possui, ela entra na conta de cada loja, no onboarding ou depois pelas Configurações, nos dois modos.

Decisões com o dono em 06/12/2026, depois da 1.26.0 (grelha de 3 rodadas).

## Como é hoje

- **Epic, GOG, Xbox, Ubisoft e EA** só aparecem instalados: `main/pcgames.js` lê manifestos, registro e pastas. O item de jogo não tem campo de instalado (`id`, `source`, `title`, `uri`, `exe`, `dir`).
- **Steam** já lista os possuídos e não instalados (`main/fork/steam-downloads.js`, `GetOwnedGames` com SteamID e chave, cache `steam-owned-cache.json`), mas só na aba "Não instalados" da tela de Downloads, não na Biblioteca. Instalar usa `steam://install/<appid>`.
- **Login em loja:** não existe para nenhuma. Só há OAuth do Spotify (`music-hub.js`) e da Twitch/IGDB.
- **Onboarding e Configurações:** cada loja é só um liga e desliga (`config.pc.<loja>`).
- **Segredos:** `safeStorage` do Windows, com a chave mascarada na tela (modelo: chave da Steam e do RetroAchievements).

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Os não instalados entram na Biblioteca**, com a capa apagada e o selo "Não instalado". Vale para todas as plataformas e lojas. | Dono |
| D2 | **"Mostrar não instalados" dentro de cada biblioteca** (Toda a Biblioteca, Steam, Epic, GOG, Xbox e as outras), bem visível no cabeçalho, perto da ordenação. Desligado por padrão; cada biblioteca lembra a sua escolha. Início e Continuar jogando mostram só instalados. | Dono (06/12/2026, revisão da D2) |
| D3 | **Instalar abre o launcher oficial** já na página de instalar do jogo (Epic, GOG Galaxy, app Xbox, Steam). O Orbitals não baixa jogo. Quando o jogo aparece instalado, o selo sai sozinho. | Dono |
| D4 | **Login pela página oficial da loja** numa janela do Orbitals, como Playnite e Heroic. A senha não passa pelo Orbitals; ele guarda só o token, cifrado com `safeStorage`, e nunca devolve o token para a tela. | Dono |
| D5 | **A Steam segue a mesma regra:** os não instalados dela também entram na Biblioteca. A aba de Downloads continua. | Dono |
| D6 | **Onboarding:** no passo Lojas, cada loja ganha "Entrar", opcional, com o texto "para ver também o que você não instalou". Dá para pular. | Dono |
| D7 | **Configurações nos dois modos** com Entrar, a conta conectada, Atualizar e Desconectar por loja (regra 11 da `modos-de-interface`). No Console, a mesma janela de login por cima, com toque e o teclado na tela do Windows. | Dono |
| D8 | **Atualiza a lista** em segundo plano na primeira abertura do dia e no botão Atualizar da loja (cache com validade, como a Steam). | Dono |
| D9 | **Mesmo jogo em duas lojas vira um card só.** A página do jogo lista as lojas; Jogar usa a instalada e pergunta quando as duas estão. | Dono |
| D10 | **Xbox traz só jogos comprados.** O catálogo do Game Pass fica para depois. | Dono |
| D11 | **Conta da loja é por perfil do Orbitals**, como horas e favoritos. | Dono (recomendação aceita) |
| D12 | **Sessão expirada:** a linha da loja mostra o aviso e "Entrar de novo"; a Biblioteca mantém a última lista conhecida até lá. | Dono (recomendação aceita) |
| D13 | **Desconectar** apaga o token e tira da Biblioteca os não instalados daquela loja. | Dono (recomendação aceita) |
| D14 | **Capas dos não instalados** pela mesma busca de capas dos instalados. | Dono (recomendação aceita) |
| D15 | **Configurações › Biblioteca, seção "Jogos não instalados"**, nos dois modos: uma linha por biblioteca com o interruptor "Mostrar não instalados" e a contagem. É o mesmo valor do controle de dentro da biblioteca. | Dono |
| D16 | **O card de cada biblioteca mostra instalados e total** ("128 de 412 instalados"); biblioteca sem não instalados mostra só o total. | Dono |
| D18 | **Rascunho aprovado** (`output/orbitals-lojas-rascunho`, 10 telas), com um ajuste: na página do jogo, o botão Instalar não leva o glifo do botão do controle dentro; a dica fica só no rodapé. | Dono, 06/12/2026 |
| D17 | **Selo "Novo"** em todo jogo que apareceu desde a última atualização: comprado ou resgatado numa loja, instalado pela primeira vez ou ROM nova. Some ao abrir o jogo ou em 14 dias. | Dono |

## Fora do escopo

- Ubisoft Connect e EA App: continuam só com instalados (sem caminho de login conhecido e estável).
- Catálogo do Game Pass (D10).
- Instalar o jogo pelo próprio Orbitals (D3).
- Battle.net (nem os instalados são detectados hoje).

## Fatias

Cada fatia fecha sozinha, com teste, verificação no app nos dois modos e print no "Como funciona".

**Situação em 23/12/2026:** a fatia 1 saiu na 1.27.0. As fatias 2 (card único), 3 (Epic) e 4 (GOG) estão prontas na branch `feat/lojas-pc`, com teste e conferência no app nos dois modos usando lojas falsas. Falta o dono entrar com a conta de verdade nas duas lojas: o login real, a lista real e o Instalar abrindo o programa da loja ainda não foram provados.

**Fatia 5 (Xbox) parada:** a Microsoft exige um app registrado e aprovado para ler a conta Xbox (`XboxLive.signin`), e registros novos de pessoa física têm recebido 403 "Invalid app registration" (https://aka.ms/AppRegInfo). Também não achei confirmação pública do endereço que lista só os jogos comprados (D10). **Próximo passo:** o dono registrar o app e pedir a aprovação; sem isso não se escreve código.

1. **Base de não instalados com a Steam.** Campo `installed` no item de jogo, selo e capa apagada, "Mostrar não instalados" em cada biblioteca, lembrado por biblioteca (D1, D2), Início sem não instalados, e os possuídos da Steam entrando na Biblioteca (D5). Instalar da Steam pelo `steam://install`. Prova a base sem login novo.
2. **Card único por jogo.** Junta o mesmo jogo de lojas diferentes (D9), com a regra de casar títulos num arquivo puro com teste.
3. **Login e biblioteca da Epic.** Janela de login oficial, token cifrado por perfil (D4, D11), lista de possuídos com cache diário (D8), Instalar abrindo o Epic Launcher no jogo (D3), Configurações nos dois modos e onboarding (D6, D7), expiração e Desconectar (D12, D13).
4. **GOG.** O mesmo molde da fatia 3, com Instalar pelo GOG Galaxy.
5. **Xbox.** Conta Microsoft, só comprados (D10), Instalar pelo app Xbox.

## Riscos

- Epic e GOG não têm API pública documentada para a biblioteca; o caminho é o mesmo do Heroic e do Playnite e pode mudar sem aviso. Cada loja falha sozinha, com aviso na linha dela, sem derrubar a Biblioteca.
- Xbox exige registro de app na Microsoft; conferir isso no começo da fatia 5, antes de codar.
- Bibliotecas grandes (centenas de jogos grátis da Epic) pesam na grade: a fatia 1 mede com a régua de 3000 jogos.
