---
name: safe-file-operations
description: Como mover, excluir, restaurar e sobrescrever arquivos do usuário com segurança no Boxshelf (saves, capturas, biblioteca local) — backup antes, abortar em falha, escrita atômica e restauração de verdade. Use em qualquer código que altera arquivos que não são do próprio app.
---

# Operações seguras com arquivos do usuário

Saves de jogos e capturas são **insubstituíveis**. Um bug aqui apaga horas de progresso.

## 1. Backup antes de sobrescrever — e abortar se falhar
```js
// ruim: falha silenciosa e sobrescreve mesmo assim
try { safety = await backupNow(...); } catch {}
await extract(zip, savePath);

// bom
let safety;
try { safety = await backupNow({ id, note: 'Antes de restaurar' }); }
catch (e) { throw new Error('Backup de segurança falhou; restauração cancelada: ' + e.message); }
```
Exceção: a pasta de destino não existe ou está vazia (não há o que proteger) — registre isso no log.

## 2. Restaurar = substituir, não misturar
`Expand-Archive -Force` por cima da pasta deixa arquivos antigos que não estão no zip.
Faça:
1. Extrair para uma pasta temporária ao lado (`<savePath>.restore-<ts>`).
2. Conferir que a extração terminou e não está vazia.
3. Renomear a pasta atual para `<savePath>.old-<ts>` (o backup de segurança já existe).
4. Renomear a temporária para `<savePath>`.
5. Só então apagar `.old-<ts>` (ou mantê-la até a próxima restauração).
Se qualquer passo falhar, desfaça na ordem inversa.

## 3. Só aceite arquivos de origem conhecida
- Restaurar: o zip deve estar dentro do vault do app ou de uma pasta de backups registrada
  (`assertInside`, ver skill `ipc-security`).
- Excluir: só dentro das raízes do módulo, nunca fora.

## 4. Mover entre drives
- `rename` → se `EXDEV`, copie por stream, confira tamanho de origem = destino, aí apague a origem.
- Nunca apague a origem antes de confirmar a cópia.
- Arquivo ainda sendo gravado (vídeo da Game Bar): pule se `mtime` < alguns segundos ou se o
  tamanho mudou entre duas leituras. Não use `utimes` para "enganar" essa checagem.

## 5. Escrita atômica de JSON
```js
async function writeJsonAtomic(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data));
  await fsp.rename(tmp, file);
}
```
- Nome de `.tmp` único (duas gravações simultâneas não podem usar o mesmo `.tmp`).
- Arquivo corrompido ao ler: copie para `.corrupt-<ts>` antes de recomeçar (como `activity.js` faz).

## 6. Exclusão
- Prefira `shell.trashItem(path)` (lixeira) a `unlink` para arquivos do usuário.
- Confirme na UI quando o usuário não selecionou explicitamente o arquivo.

## Checklist
- [ ] Backup antes; falha no backup cancela?
- [ ] Restauração substitui de forma atômica?
- [ ] Origem/destino validados?
- [ ] Cópia confirmada antes de apagar a origem?
- [ ] Exclusão vai para a lixeira?
