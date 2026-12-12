---
name: actions-skills
description: Receitas de ação (actions skills) para os agentes do Orbitals ajudarem o dono a recompilar jogos — converter .nsz para .nsp com o SAK, extrair exefs/romfs de um dump Switch no formato que o recomp exige, achar jogos repetidos e versões velhas nas pastas de recomp, conferir o que um recomp realmente lê antes de apagar. Use quando o pedido for preparar, converter, diagnosticar ou limpar um recomp.
---

# Actions skills — ajudar o dono a recompilar jogos

Cada **ação** é uma receita que já funcionou no PC do dono, escrita para outro agente repetir sem
reexplorar. Uma ação sempre diz: **o que entra, o que sai, como verificar, o que limpar e onde costuma
falhar**.

## Regras que valem para todas as ações
1. **Só o que o dono já tem.** Trabalhe com os dumps e as chaves dele, com as ferramentas que já estão no
   PC. Não baixe nada sem pedir (nome do arquivo, origem e tamanho). Nunca ensine ou faça dump de console.
2. **Chaves são segredo.** `prod.keys` e `title.keys` nunca são copiados para o repositório, nunca vão
   para log, resposta ou commit. Se precisar de uma versão enxuta, crie em pasta temporária e **apague
   ao terminar**. Em log, mostre a chave mascarada (`e2d1…802e`).
3. **Ler antes de concluir.** Leia `recomplauncher.json`, `setup.log`, o `.ini` e o `*-settings.json` do jogo
   (com `-Encoding UTF8`) para saber **o que o recomp realmente lê**, antes de dizer que algo é lixo ou que
   um caminho está corrompido. Texto que "parece quebrado" costuma ser só leitura em codificação errada.
4. **Nunca sobrescreva o original.** A saída vai para uma pasta nova (preferir outro disco com folga). O
   dump de origem fica intacto.
5. **Apagar é com confirmação.** Antes de apagar: liste o que é, o tamanho e que não volta; confirme que
   nenhum processo usa e que a cópia que fica está inteira. Prefira quarentena (mover) ao apagar de vez.
   Só apague com o "sim" do dono no chat.
6. **Sem caminho pessoal fixo** em código. Nas receitas abaixo, `<…>` é onde o agente descobre o caminho.
7. **Relate o que não foi testado.** Extrair não prova que o jogo roda: o teste final é o dono abrir o
   setup do recomp.

## Molde de uma ação nova
```
### <nome-em-kebab-case>
Quando usar · Entrada · Passos · Saída · Verificação · Limpeza · Falhas conhecidas
```
Ação nova só entra aqui depois de ter dado certo no PC do dono. Marque como **não validado** o que ainda
não foi provado.

---

## Ação 1 — `extrair-switch-para-recomp`
**Quando usar:** o recomp pede "a pasta que tem `exefs` e `romfs`" (ex.: Super Mario Odyssey, Metroid
Dread). O dono tem o jogo em `.nsp`/`.nsz`.

**Entrada:** NSP base (`[v0]`) e, se o recomp pedir, o NSP de update; `prod.keys` do dono; um `hactool`
que já esteja no PC (vem junto de pacotes como o SAK ou de outros recomps).

**Primeiro descubra o formato.** No `recomplauncher.json` do recomp, em `inputs`, estão o `label` (versão
aceita, ex.: "1.0.0, ou 1.4.1 com o update aplicado"), `formats` (`folder`) e `check` (ex.:
`exefs/main`). A saída precisa passar nesse `check`.

**Passos (validado com o NSP base):**
1. Desempacote o NSP em pasta temporária de outro disco: `hactool -t pfs0 --pfs0dir=<tmp>\base <jogo>.nsp`
   (esta etapa não usa chaves).
2. Chaves enxutas: copie para um arquivo temporário só as linhas `nome = hex` que o `hactool` antigo
   entende (`header_key` com 64 hex; `master_key_*`, `*_source`, `key_area_key_*`, `titlekek_*` com 32).
   Linhas como `eticket_rsa_*` e `mariko_*` derrubam o parser.
3. Título: leia 16 bytes do `.tik` no offset `0x180` (title key **cifrada**, o `hactool` decifra com a
   `titlekek`). Passe com `--titlekey=<hex>`.
4. Ache o NCA **Program**: é o maior `.nca` e o `hactool -k <keys> --titlekey=<hex> <nca>` mostra
   `Content Type: Program`.
5. Extraia: `hactool -k <keys> --titlekey=<hex> --exefsdir=<saida>\exefs --romfsdir=<saida>\romfs <nca>`
   (cerca de 1–2 min para ~5 GB).

**Saída:** `<saida>\exefs` (com `main`, `main.npdm`, `rtld`, `sdk`, `subsdk0`) e `<saida>\romfs`.

**Verificação:** `Test-Path <saida>\exefs\main`; conte arquivos e GB do `romfs` (Odyssey 1.0.0: 4.636
arquivos, 5,13 GB). Depois o **dono** aponta o setup do recomp para `<saida>`.

**Limpeza:** apague o temporário do NSP desempacotado (≈ tamanho do jogo) e o arquivo de chaves enxuto.

**Falhas conhecidas**
- `Invalid NCA header! Are keys correct?` → faltou `header_key` no arquivo de chaves enxuto.
- `Failed to match key …` / `must be 32 hex digits` → linhas novas demais para o `hactool`; filtre-as.
- `Invalid BKTR layout!` num NCA de update → update precisa do NCA base (`--basenca=<nca base>`).
  **Não validado:** aplicar o update (ex.: 1.4.1). Descubra a versão do update no NACP antes de tentar.
- `prod.keys does not exist` é só aviso do caminho padrão do `hactool`; ignore se `-k` foi dado.
- Se o recomp aceitar a versão base, use a base: é o caminho já provado.

---

## Ação 2 — `auditar-duplicatas-de-recomp`
**Quando usar:** o disco dos recomps inchou, ou o dono quer saber se há jogo repetido ou em duas versões.

**Passos**
1. **Inventário**: tamanho e data de cada pasta de jogo, com o nome e a versão que o próprio recomp
   declara (`recomplauncher.json`: `name`, `repo`; arquivos `VERSION`, `update.txt`).
2. **Repetição por conteúdo**: liste arquivos > 100 MB e agrupe por **tamanho exato**; grupos com 2+
   arquivos em pastas de jogos diferentes são candidatos. Confirme com hash em amostra antes de afirmar.
3. **Mesmo jogo, nomes diferentes**: compare pares por nome/repo (ex.: dois "Astral Chain", um
   instalado à mão e outro pelo launcher). Jogos diferentes com nome parecido não são repetição.
4. **Versões velhas**: procure `setup`, `setup-work`, `update-previous`, `*.old`, pastas `.orbitals-prepare-*`
   e `vX.Y.Z` ao lado de `recompdata`. O launcher deixa a versão anterior para trás a cada atualização.
5. **Antes de apontar o que é lixo**, descubra **qual cópia o jogo usa** (`setup-state.json`, `setup.log`,
   `.ini`, `*-install.json`) e se um processo do launcher está ativo ou gravou nos últimos minutos.
6. **Hard links**: o setup de alguns recomps liga o `romfs` por hard link a outra pasta
   (`fsutil hardlink list <arquivo>`). Apagar a pasta velha **não libera** esse espaço e a pasta pode ser a
   origem declarada (`setup_base`). Cheque antes de prometer GB.

**Saída:** tabela por jogo (onde está, tamanho, o que o jogo usa, o que sobra) com o total recuperável e o
que **não** deve ser tocado (caches de shader que o jogo refaz com travadas, `.nup`/dumps que o launcher
relê a cada atualização).

**Limpeza:** só com o "sim" do dono (regra 5). Depois mostre o espaço livre antes e depois e confirme que a
instalação em uso continua com o `.exe` e os dados principais.

**Falhas conhecidas**
- Contar duas vezes o mesmo espaço (hard link) ou apagar a pasta de origem de um setup futuro.
- Apagar enquanto o launcher está gravando: confira CPU e arquivos recentes.

---

## Ação 3 — `diagnosticar-jogo-nao-reconhecido`
**Quando usar:** "o recomp não reconhece meu jogo".

**Passos**
1. Leia o `check` do recomp (arquivo ou pasta que precisa existir) e confira se o caminho do dono o tem.
2. Aponte para a pasta **extraída** (não para o `.pkg`/`.nsp`), a que tem `eboot.bin`/`exefs/main`.
3. Leia o JSON de configuração do recomp em UTF-8 e veja se o caminho salvo ainda existe (renomear a pasta
   do jogo deixa o caminho salvo velho: repita a escolha no recomp).
4. Confira se o **motor** do recomp está instalado (ex.: a pasta de motor não pode estar só com `_SaveData`).
5. Peça o texto exato do erro da tela, se nada acima explicar.

**Falhas conhecidas**
- Concluir "caminho corrompido" por ler o JSON na codificação errada (já aconteceu: o texto estava certo).
- Pasta pai com nome longo/especial: renomear para algo simples sem acento é inofensivo e ajuda.

---

## Ação 4 — `converter-nsz-para-nsp-sak`
**Quando usar:** o recomp ou o RecompLauncher aceita `.nsp` (base + update na mesma pasta, ex.: PL:A Recomp),
mas a cópia original do dono está compactada em `.nsz`.

**Entrada:** arquivo(s) `.nsz` do jogo base (`[v0]`) e do update exigido pelo recomp; `prod.keys` do dono;
**SAK** (`<SAK>\SAK_64bit\bin\squirrel.exe`, pasta `<SAK>\SAK_64bit\bin\DB` e `hactoolnet.exe`).

**Passos (validado com jogo base ~6 GB + update 1.1.1):**
1. Confira em `%APPDATA%\com.recomplauncher.app\cache\pc-catalog.json` (ou no `recomplauncher.json` do jogo)
   quais formatos e qual versão exata de update o recomp exige (`inputs`), e verifique o espaço livre no disco
   de destino (o `.nsp` descomprimido costuma ter 2–3× o tamanho do `.nsz`).
2. Crie uma pasta de saída dedicada (ex.: `<pasta-jogos>\<Jogo> [NSP - Recomp]`), deixando os `.nsz` originais
   intactos. No PowerShell, **use sempre `-LiteralPath`** quando o caminho tiver colchetes (`[NSZ]`, `[v0]`,
   `[NSP - Recomp]`).
3. Crie uma pasta temporária de trabalho (`<tmp>`) e copie para ela:
   - o `prod.keys` do dono renomeado para `keys.txt` (o `squirrel.exe` procura exatamente `keys.txt` no
     diretório atual);
   - a pasta `DB` de `<SAK>\SAK_64bit\bin\DB`.
4. Grave o caminho completo do `.nsz` em `<tmp>\lista.txt` e rode a partir de `<tmp>`:
   `& "<SAK>\SAK_64bit\bin\squirrel.exe" -b 65536 -o "<pasta-saida>" -tfile "<tmp>\lista.txt" -dcpr auto`
   Repita para o update (ou coloque um por vez para acompanhar o progresso separado).
5. **Espere o processo terminar completamente (`EXITCODE=0`)** antes de apontar o RecompLauncher para
   `<pasta-saida>` (um jogo de ~6 GB pode levar 5–8 minutos dependendo do disco).

**Saída:** arquivos `.nsp` descomprimidos (base + update) juntos na pasta dedicada, prontos para
**Escolher pasta** no RecompLauncher.

**Verificação:**
- `EXITCODE=0` no `squirrel.exe` e tamanho final compatível com o jogo descomprimido;
- Conferir a estrutura PFS0 e a lista de NCAs com
  `hactoolnet.exe -k <prod.keys> -t pfs0 "<pasta-saida>\<arquivo>.nsp"`;
- Teste final: o **dono** seleciona `<pasta-saida>` no setup do RecompLauncher.

**Limpeza:** apague `<tmp>` (incluindo o `keys.txt` temporário e a cópia de `DB`). Nunca deixe `keys.txt`
fora de `<tmp>` nem copie chaves para o repositório.

**Falhas conhecidas**
- `Get-ChildItem -Path` volta vazio em pastas com `[NSZ]` → colchetes são curingas no PowerShell; use
  `-LiteralPath`.
- `keys.txt missing` / `UnboundLocalError` no `squirrel.exe` → faltou copiar `prod.keys` como `keys.txt` no
  diretório de trabalho.
- `squirrel.exe -dcpr <arquivo>` termina com `EXITCODE=0` sem gerar arquivo → faltou usar `-tfile <lista>`
  junto com `-b 65536 -dcpr auto` e a pasta `DB` no diretório de trabalho.
- Erro 29 (`unreadable` / `not an NCA3 these keys open`) no `%APPDATA%\com.recomplauncher.app\setup-output\<jogo>.log`
  → compare o tamanho lido no log com o tamanho final no disco e o horário de modificação; se o setup foi
  disparado enquanto o `squirrel.exe` ainda gravava, basta rodar o setup novamente após o término.

---

## Como isso entra no produto
Esta skill é, por enquanto, **playbook para agentes de IA** trabalhando para o dono. O Orbitals já lê o
RecompLauncher de forma somente leitura (`main/fork/recomp-launcher.js`) e cuida de recomps mantidos à
mão (`main/fork/recomp-manual.js`, sempre sem apagar). Transformar estas ações em botões ou agentes
**dentro do app** é uma iniciativa nova: segue o `AGENTS.md` (grilling com o dono, plano em
`docs/ACTIONS-SKILLS-PLAN.md`, uma branch, fatias, commit só com aval). Qualquer código novo mora em
`main/fork/` e `renderer/fork/`, com I/O assíncrono, caminhos validados com `isInside()` e operação
destrutiva só com backup (ver `safe-file-operations`, `ipc-security`, `electron-performance`).
