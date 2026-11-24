---
name: capas-colecoes
description: 'Boas práticas e pipeline para criar, escolher e validar capas customizadas `1:1` de coleções na Biblioteca do Orbitals Game (Modo Console e Desktop), incluindo zonas seguras de TV, arquétipos por gênero e franquia, segurança IPC/`bsfile://` e checklist visual.'
---

# Capas de Coleções (`1:1`)

As coleções ficam na aba **Coleções** dentro da **Biblioteca**, usando cartões quadrados (`1:1`) alinhados aos cartões de plataformas. Esta skill define o padrão visual e técnico para que qualquer capa pronta ou customizada fique nítida numa TV `1080p` e `720p`, respeitando `--fkc-*` e a leitura à distância com controle.

## 1. Geometria, formato e peso

| Propriedade | Recomendado | Limite aceito |
|---|---|---|
| Proporção | `1:1` (quadrada) | Tolerar quadrada ou vertical com `object-fit: cover` / `contain` |
| Resolução | `800×800 px` ou `1024×1024 px` | Mínimo `512×512 px`; nunca upscale borrado |
| Formatos | `.jpg` (arte cheia) ou `.webp` / `.png` / `.svg` (emblema transparente) | `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg` |
| Peso do arquivo | `<= 250 KB` | Máximo `<= 350 KB` para capas prontas e `<= 25 MB` no seletor do usuário |

- Prefira `.jpg` (`quality: 85–90`) para artes fotográficas ou ilustradas sem transparência: decodifica mais rápido em TV/portáteis que PNG de vários MB.
- Use `.png`, `.webp` ou `.svg` com fundo transparente quando a capa for um emblema ou logotipo isolado combinado com `Ajustar (contain)` sobre o gradiente da coleção (`cardBg`).

## 2. Zonas seguras na TV (HUD Safe Zones)

A interface sobrepõe dois selos sobre o cartão `1:1` da coleção, exatamente como nas plataformas:

1. **Topo esquerdo (`16%` superiores, margem esquerda):** selo discreto de tipo (`Gênero`, `Franquia` ou `Personalizada`). Evite detalhes brilhantes ou texto claro nesse canto.
2. **Topo direito (`16%` superiores, margem direita):** pílula com o ícone do controle + contagem de jogos. Deixe esse canto mais escuro/calmo para manter contraste do texto claro `#f3efe8`.
3. **Centro (`68%` centrais):** ponto focal principal (personagem, objeto icônico, cena-chave ou emblema).
4. **Abaixo do cartão (fora da imagem):** nome da coleção e descrição curta.

> **Regra de ouro:** nunca grave título redundante nem texto pequeno dentro da capa. O nome da coleção já é exibido abaixo do cartão no padrão visual do Orbitals Game (`Segoe UI Variable`, pesos `500` e `600`).

## 3. Dois arquétipos visuais

### A. Coleção por Gênero (ex.: *Jogos de luta*, *RPGs*, *Corridas*)
- **Conceito:** cena arquetípica ou objeto-símbolo imediatamente reconhecível a 3 metros de distância.
- **Iluminação e contraste:** contraste dramático centrado, com vinheta suave nas quatro bordas harmonizando com o fundo do Console (`#0d0e11`).
- **Exemplos aprovados:**
  - *Jogos de luta*: arena noturna com manoplas/luvas frente a frente e faíscas quentes âmbar/carmesim.
  - *RPGs*: espada rúnica antiga e grimório entreaberto sobre altar de pedra em santuário escuro.
  - *Corridas*: supercarro noturno em curva molhada com rastros de luz neon vermelho e ciano.

### B. Coleção por Franquia (ex.: *Resident Evil*)
- **Conceito:** atmosfera, arquitetura e paleta emblemática do universo da série, capturando o clima da franquia sem depender de colagens poluídas ou logotipos deformados por IA.
- **Exemplos aprovados:**
  - *Resident Evil*: corredor gótico e laboratório subterrâneo de survival horror com luz carmesim profunda, vidro bio-orgânico e lanterna na névoa escura.
- **Evitar:** colagens de 10 rostos pequenos, bordas neon berrantes ou selos falsos de loja/classificação etária.

## 4. Enquadramento na UI (`coverFit`)

- **`Preencher (cover)`** (padrão): ideal para artes ilustradas/key art `1:1` cheias. Preenche 100% do quadro quadrado com recorte centralizado.
- **`Ajustar (contain)`**: ideal para emblemas, ícones transparentes ou capas verticais que não podem sofrer corte nas laterais; exibe o gradiente `cardBg` da coleção ao redor com respiro visual.

## 5. Pipeline técnico e segurança (Orbitals Game)

1. Capas pré-prontas dos modelos moram em `renderer/fork/collections/presets/` e entram otimizadas (`800×800 px`).
2. Capas customizadas escolhidas pelo usuário via diálogo nativo (`fork:collections:pickCover`) são copiadas de forma **100% assíncrona** (`fsp.copyFile`) para `<userData>/collection-covers/` com ID único e carimbo de versão `?v=<mtimeMs>`.
3. Todo destino em `<userData>/collection-covers/` passa por `isInside(dest, artDir)` (`main/fork/util/safe-path.js`).
4. `collections.artDir` está registrado em `extraRoots()` (`main/fork/index.js`), chamando `invalidateRoots()` após salvar ou limpar capa customizada.
5. Nunca usar I/O síncrono em handlers IPC de coleções nem abrir `launchGame` diretamente da grade da coleção (regra D11: clicar no jogo abre o Perfil do Jogo).

## 6. Prompts-modelo para geração de capas (`1:1`)

Use esta estrutura ao gerar novas capas `1:1`:

```text
Square 1:1 video game collection cover art (NO text, NO letters, NO numbers, NO watermarks, NO logos).
Subject: <elemento ou cena central emblemática em foco limpo>.
Mood & lighting: cinematic key art, rich dramatic focal light in the middle, darker atmospheric edges to harmonize with deep obsidian #0d0e11 UI, keep top corners calm and uncluttered for UI badges.
Style: crisp high-craft AAA digital game key art, detailed textures, balanced contrast for 1080p TV viewing.
```

## 7. Checklist antes de aprovar uma capa

- [ ] A imagem é quadrada `1:1` (`800×800` a `1024×1024`) e pesa `<= 350 KB` se for preset?
- [ ] Não contém texto, letras inventadas, bordas brancas nem marcas d'água?
- [ ] Os cantos superiores têm contraste calmo suficiente para ler o selo de tipo e o contador `[controle] N`?
- [ ] O foco visual funciona tanto na grade da aba **Coleções** (`1920×1080` e `1366×768`) quanto no preview do editor?
- [ ] `Ajustar (contain)` e `Preencher (cover)` se comportam bem para o tipo de arte escolhida?
