# AGENTS.md — regras para IAs trabalhando neste fork do Boxshelf

Leia este arquivo **antes de qualquer mudança**. Ele vale para qualquer assistente de código
(Claude Code, Codex, Cursor, Gemini, Antigravity…).

## O projeto
- App Electron (main process em `main.js` + `main/`, telas em `renderer/`, pontes em `preload*.js`).
- Este é um **fork**: o código original (upstream) continua recebendo atualizações. Todo código
  novo do fork mora em `main/fork/` e `renderer/fork/`. Nos arquivos do upstream, só ganchos mínimos
  marcados com `// [FORK]`.
- O app roda numa TV com controle: travar a janela por 1 segundo já é um bug visível.

## Skills obrigatórias (leia a que se aplica antes de codar)
| Quando | Skill |
|---|---|
| Qualquer mudança | `.claude/skills/fork-conventions/SKILL.md` |
| Código no main process, disco, IPC, varreduras, listas grandes | `.claude/skills/electron-performance/SKILL.md` |
| Handler IPC, caminhos vindos da tela, `shell.*`, CSP, rede | `.claude/skills/ipc-security/SKILL.md` |
| Mover, excluir, restaurar, sobrescrever arquivos do usuário | `.claude/skills/safe-file-operations/SKILL.md` |
| Criar/editar modal, overlay, popup, lightbox, editor, ou qualquer input de controle/teclado | `.claude/skills/modal-input-isolation/SKILL.md` |
| Antes de dizer "pronto" | `.claude/skills/testing-and-verification/SKILL.md` |

## Agentes revisores
Depois de terminar uma mudança, rode (ou siga manualmente o checklist de):
- `.claude/agents/fork-code-reviewer.md` — qualidade, performance, convenções do fork.
- `.claude/agents/fork-security-reviewer.md` — IPC, caminhos, CSP, operações destrutivas.

## Regras que nunca podem ser quebradas
1. **Nada de I/O síncrono** (`readFileSync`, `readdirSync`, `statSync`, `copyFileSync`, `execSync`,
   `spawnSync`…) em handler IPC, em código chamado por jogo iniciando/terminando, ou em qualquer loop
   sobre pastas do usuário. Exceção: leitura de um config pequeno na inicialização.
2. **Todo caminho que vem do renderer é hostil**: valide com `isInside()` contra uma raiz conhecida.
3. **Nunca** `shell.openPath` / `shell.openExternal` com valor vindo da tela sem allowlist.
4. **Nenhum caminho pessoal fixo** (`C:\Users\<nome>`, `F:\Projetos`, `J:\...`). Use `os.homedir()`,
   `app.getPath()`, `process.env.APPDATA` ou configuração do usuário.
5. **Nunca** `catch {}` vazio em código novo: no mínimo `log('[fork:modulo] ...', e.message)`.
6. Operação destrutiva sem backup bem-sucedido **aborta**, não continua.
7. Não traduza nem reescreva textos/lógica do upstream; crie o seu no `fork/`.
8. Rode os testes e relate o resultado real (passou/falhou, com a saída).
9. **Input do controle pertence só à camada do topo.** Toda modal/overlay é um `.fk-modal-backdrop` no `<body>` (use `FORK_MODAL.open`),
   fecha por `_fkClose`, arma na soltura dos botões e fecha todas as camadas antes de chamar o
   upstream. Detalhes em `modal-input-isolation`.
