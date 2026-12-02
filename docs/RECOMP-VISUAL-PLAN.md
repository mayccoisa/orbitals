# Visual das Recompilações · decisões

Iniciativa curta: trocar o ícone e o card da plataforma **Recompilações**, que o dono não gostou
(chip laranja com "RECOMP" em Segoe UI e fundo laranja), por um visual da marca Orbitals.
Decisão fechada com o dono em 02/12/2026, escolhida no protótipo `dev-data/prototipo-recomp/`
(fora do git). Entra na release 1.18.0.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Opção A, "cartucho + RECOMP":** um cartucho de console cujos contatos viram trilhas de PC, com as 4 cores dos botões do logo (turquesa, creme, lavanda e coral) nas pontas, e a palavra "RECOMP" em traço geométrico próprio. Não depende de fonte instalada, porque o SVG em `<img>` não enxerga as fontes do app. | Dono |
| D2 | **Card na Biblioteca:** o fundo passa de laranja para roxo-escuro (`linear-gradient(160deg, #2a2160 0%, #121426 60%, #0b0d14 100%)`) e o destaque da plataforma vira lavanda `#8b7bef`. | Dono (opção A) |

## O que mudou

- `renderer/fork/logos/recomp.svg`: arte nova. O nome do arquivo e o `LOGO_MAP` continuam iguais,
  então o card da Biblioteca, o cabeçalho da plataforma, os logos pequenos ao lado do nome, as
  Conquistas e as Capturas usam o novo sem mudar código.
- `main/fork/platform-meta.js`: `recomp.accent` e `recomp.cardBg`.

## Ambiente de teste

Tema Console, Biblioteca, card "Recompilações", com `dev-tema.bat` (dados isolados).
