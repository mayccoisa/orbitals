# Guia de Boas Práticas · Capas de Coleções (`1:1`)

Este guia mostra como criar ou escolher capas personalizadas bonitas e nítidas para as suas coleções na **Biblioteca › Coleções** do Orbitals Game (pensadas para rodar leve e com ótima leitura numa TV `1080p`/`720p`).

---

## 1. Tamanho, formato e peso ideais

| Item | Recomendado | Aceito pelo Orbitals |
|---|---|---|
| **Proporção** | `1:1` (quadrada) | Quadrada ou vertical (com **Preencher** ou **Ajustar**) |
| **Resolução** | `800×800 px` ou `1024×1024 px` | Mínimo `512×512 px` (evite imagens pequenas/borradas) |
| **Formato** | `.jpg` para cenas/ilustrações cheias; `.png` / `.webp` / `.svg` para logotipos ou emblemas com fundo transparente | `.jpg`, `.jpeg`, `.png`, `.webp`, `.svg` |
| **Tamanho do arquivo** | Até `300 KB` (carrega instantâneo na TV e no portátil) | Até `25 MB` |

> **Dica de velocidade:** para artes ilustradas ou fotográficas sem transparência, prefira `.jpg` (qualidade 85–90). Ela decodifica mais rápido na TV do que PNGs de vários megabytes.

---

## 2. Onde ficam os elementos da interface (Zonas Seguras)

O cartão da coleção na Biblioteca tem formato quadrado `1:1` e sobrepõe informações em pontos fixos:

1. **Topo esquerdo (canto superior):** selo discreto do tipo (`Gênero`, `Franquia` ou `Personalizada`). Deixe essa área escura e calma, sem brilho intenso nem detalhes importantes.
2. **Topo direito (canto superior):** contador de jogos da coleção (`[ícone] N`). Mantenha esse canto escuro/limpo para dar bom contraste ao texto claro.
3. **Centro (`~65%` centrais):** ponto focal principal (cena emblemática, personagem, objeto-símbolo ou emblema).
4. **Abaixo do cartão (fora da imagem):** nome da coleção e descrição curta.

> **Regra de ouro:** **nunca coloque texto, letras, números ou o nome da coleção dentro da imagem.** O Orbitals já exibe o título e a descrição logo abaixo do cartão — texto dentro da capa polui a grade e costuma sair deformado em geradores de imagem.

---

## 3. Preencher (`cover`) ou Ajustar (`contain`)?

No editor da coleção, você pode alternar o botão **Ajuste**:

- **Preencher (`cover`) — padrão:** preenche 100% do quadro quadrado com recorte centralizado. Use em cenas cheias, ilustrações e *key art* `1:1`.
- **Ajustar (`contain`):** mostra a imagem inteira sem cortar bordas, exibindo o fundo escuro da coleção ao redor. Ideal para **emblemas transparentes**, logotipos limpos ou capas verticais/horizontais que não podem ser cortadas.

---

## 4. Prompts prontos para gerar capas com IA

Você pode copiar e colar um dos modelos abaixo em qualquer gerador de imagens (Gemini, ChatGPT, Midjourney, Leonardo, etc.) trocando apenas o trecho entre `<...>`:

### Modelo A — Para coleções por Franquia (ex.: *Resident Evil*, *Final Fantasy*, *Zelda*)

```text
Square 1:1 high-craft AAA video game collection cover key art.
STRICT: NO text, NO letters, NO numbers, NO watermarks, NO logos anywhere in the image.
Subject: <descreva a cena, arquitetura ou objeto icônico da franquia no centro, sem colagens de vários rostos>.
Mood & lighting: dramatic cinematic lighting focused in the center 65%, keep the top-left and top-right corners dark, calm and uncluttered (#0d0e11 dark obsidian vignette) so TV UI overlay badges remain readable.
Style: crisp detailed digital game key art, balanced contrast for 1080p TV viewing.
```

**Exemplos prontos do que colocar em `<...>`:**
- **Resident Evil:** *corredor gótico misturado com laboratório subterrâneo abandonado, luz de alarme carmesim suave, cápsula de vidro quebrada ao centro e feixe único de lanterna cortando a névoa no chão molhado.*
- **Final Fantasy / RPGs:** *espada rúnica ornamentada cravada em um altar de pedra antiga ao lado de um cristal místico flutuante em uma catedral subterrânea escura com raios de luz dourada e azul índigo.*
- **Halo / Sci-Fi:** *capacete tático futurista sobre caixa metálica em hangar industrial sombrio com neblina azul aço e reflexos âmbar suaves no centro.*

### Modelo B — Para coleções por Gênero (ex.: *Luta*, *Corrida*, *Terror*, *Plataforma*)

```text
Square 1:1 high-craft AAA video game genre collection key art.
STRICT: NO text, NO letters, NO numbers, NO watermarks, NO logos.
Subject: <elemento arquetípico imediatamente reconhecível a 3 metros de distância na TV>.
Mood & lighting: dramatic central spotlight, darker shadowed edges and dark calm upper corners (#0d0e11 obsidian vignette) for clean TV UI overlay badges.
Style: sharp AAA game key art painting, rich textures, clean silhouette.
```

**Exemplos prontos do que colocar em `<...>`:**
- **Jogos de luta:** *dois lutadores estilizados com manoplas blindadas chocando os punhos no centro de uma arena noturna com névoa e faíscas âmbar/carmesim.*
- **Corridas:** *supercarro esportivo aerodinâmico fazendo uma curva noturna em pista molhada com rastros de luz neon vermelho e ciano refletidos no asfalto.*
- **Terror:** *casarão vitoriano antigo silhuetado entre árvores secas e névoa espessa à noite com uma única lanterna quente acesa no portão de pedra.*

### O que evitar
- Colagens com 6 a 12 capas ou rostos pequenos (ficam ilegíveis na TV e perdem contraste).
- Bordas brancas, molduras falsas de loja ou selos de classificação etária.
- Textos ou logotipos gerados por IA (quase sempre distorcem ao reduzir para o cartão).

---

## 5. Como aplicar a capa dentro do Orbitals Game

1. Abra **Biblioteca › Coleções**.
2. Para uma coleção existente: selecione o cartão e aperte **X** (ou abra a coleção e escolha **Editar e capa**). Para uma nova, selecione **+ Nova coleção**.
3. Escolha **Escolher capa do PC...** e selecione sua imagem `.jpg`, `.png`, `.webp` ou `.svg`.
4. Veja o preview ao vivo com os selos de TV na própria janela do editor e ajuste entre **Preencher** (`cover`) e **Ajustar** (`contain`) se precisar.
5. Selecione **Salvar coleção**. O Orbitals copia a imagem com segurança para a pasta interna de capas sem depender do arquivo original ficar no mesmo lugar.
