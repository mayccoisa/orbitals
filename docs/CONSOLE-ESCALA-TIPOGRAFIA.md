# Tema console · escala de tipografia, botões e medidas

Padrão do modo console a partir de 04/12/2026, aprovado pelo dono no rascunho das opções do jogo
(`C:\proj\producthub\output\orbitals-opcoes-rascunho\index.html`). Toda tela nova ou redesenhada do
console segue estas medidas. Tela antiga entra no padrão quando for mexida.

## Como a escala funciona

- A referência é 1920x1080. A unidade é `--u: min(largura / 1920, altura / 1080)`: a tela encolhe pelo
  lado mais apertado, então 1280x800 (ROG Ally) e 1366x768 escalam pela altura disponível sem cortar.
- Toda medida é `max(piso, base * --u)`. O piso garante leitura no Ally; acima de 1080 a medida cresce
  sem teto (TV 4K fica o dobro).
- Nenhum texto fica abaixo de 15px em nenhuma resolução.
- Não usar `--fkc-u` (100vw/1920) em tela nova: ela encolhe o texto no Ally.

## Tipografia

Família: Segoe UI Variable (Text), pesos de 400 a 600. **Peso máximo 600.**

| Papel | Token | Peso | 1280x800 (ROG Ally) | 1366x768 (HD) | 1920x1080 (referência) | 2560x1440 | 3840x2160 (TV 4K) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Título da tela | `--fs-title` | 600 | 30 | 31 | 44 | 59 | 88 |
| Título de painel e seção | `--fs-panel` | 600 | 21 | 21 | 30 | 40 | 60 |
| Item de menu, botão, aba | `--fs-item` | 500 | 17 | 17 | 24 | 32 | 48 |
| Texto corrido e valor | `--fs-body` | 400 | 16 | 16 | 22 | 29 | 44 |
| Rótulo | `--fs-label` | 500 | 15 | 15 | 19 | 25 | 38 |
| Legenda e linha de apoio | `--fs-cap` | 400 | 15 | 15 | 17 | 23 | 34 |

Fórmulas: título `max(30px, 44u)`, painel `max(21px, 30u)`, item `max(17px, 24u)`, corpo `max(16px, 22u)`,
rótulo `max(15px, 19u)`, legenda `max(15px, 17u)`.

Quando usar cada peso:
- **600**: título da tela, título de painel, o botão principal (Jogar, Salvar nome), valor de destaque em
  ficha (ex.: "0 min" ao lado de "Tempo de jogo") e o glifo do controle.
- **500**: rótulo, item de menu, botão secundário, aba, chip, texto do rodapé de dicas.
- **400**: texto corrido, descrição, linha de apoio, contador.

Cor do texto: principal `#f3efe8`; secundário `#b9b4ab` (rótulo, legenda, item inativo).

## Botões e componentes

| Medida | Base 1080 | Piso | 1280x800 (ROG Ally) | 1366x768 (HD) | 1920x1080 (referência) | 2560x1440 | 3840x2160 (TV 4K) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Altura do botão | 64 | 48 | 48 | 48 | 64 | 85 | 128 |
| Altura do botão Jogar | 74 | 54 | 54 | 54 | 74 | 99 | 148 |
| Padding lateral do botão | 24 | 16 | 16 | 17 | 24 | 32 | 48 |
| Altura do item de menu (dropdown) | 64 | 48 | 48 | 48 | 64 | 85 | 128 |
| Altura do item do painel de opções | 88 | 62 | 62 | 63 | 88 | 117 | 176 |
| Altura da aba | 54 | 42 | 42 | 42 | 54 | 72 | 108 |
| Altura do chip | 42 | 34 | 34 | 34 | 42 | 56 | 84 |
| Raio (`--r`) | 15 | 11 | 11 | 11 | 15 | 20 | 30 |
| Ícone (`--ic`) | 28 | 20 | 20 | 20 | 28 | 37 | 56 |
| Glifo do controle A B X Y (`--glyph`) | 34 | 25 | 25 | 25 | 34 | 45 | 68 |
| Margem lateral da tela (`--gx`) | 72 | 40 | 48 | 51 | 72 | 96 | 144 |
| Altura do rodapé de dicas | 88 | 62 | 62 | 63 | 88 | 117 | 176 |

Pílula (aba, chip, glifo LB/RB/Menu): raio 999px. Teclas do teclado na tela: 84px em 1080, mínimo 52px.

## Estados

- **Foco do controle**: fundo creme `#f3efe8`, texto `#14151a`, contorno 2px branco com 3px de afastamento.
  O creme é exclusivo do foco.
- **Ativo sem foco** (aba atual, status atual): fundo claro translúcido `rgba(243,239,232,.14)` ou check à
  direita. Nunca sublinhado nem barra colorida ao lado.
- **Superfície**: vidro `rgba(20,22,27,.72)` com blur 18px e borda 1px `rgba(243,239,232,.09)`.
- Nada de sombra ou halo colorido em botão, chip ou ícone.

## Rodapé de dicas

- Toda ação que o controle faz na tela aparece no rodapé, sempre, independente do foco. Usuário novo não
  pode precisar adivinhar que X abre Opções ou que Y favorita.
- Glifos: A verde `#3fa34d`, B vermelho `#d04a3c`, X azul `#3a7bd5`, Y amarelo `#e0b030` (letra escura);
  LB, RB, Menu e Guia em pílula cinza `#4a4d55`.
- Ordem: ação principal (A), ações da tela (X, Y), navegação (LB RB), voltar (B), Guia.
- Botão que tem atalho no controle mostra o glifo dentro dele (Favoritar com Y, Opções com X).
