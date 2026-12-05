'use strict';
// [FORK] Semente do ambiente de teste do Guia e das notificações de conquista (dev-guia-notificacoes.bat,
// docs/GUIA-NOTIFICACOES-PLAN.md). Roda depois do dev-seed.js e do dev-seed-console-ajustes.js na mesma pasta.
// Grava as configurações de conquista no formato antigo (estilo playnite, sons nas cinco faixas, raridade escondida)
// para conferir a migração. Nada aqui toca o data\ real. Uso: node scripts/dev-seed-guia.js <pasta de dados de teste>
const fs = require('fs');
const path = require('path');

const dataDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || /[\/\]data$/i.test(dataDir)) { console.error('dev-seed-guia: pasta de teste inválida:', dataDir); process.exit(1); }
function writeJson(f, v) { fs.writeFileSync(f + '.tmp', JSON.stringify(v, null, 2)); fs.renameSync(f + '.tmp', f); }

writeJson(path.join(dataDir, 'achievements-settings.json'), {
  toastEnabled: true, toastSound: false, toastStyle: 'playnite', toastRarity: true, toastPosition: 'bottom-right', toastSeconds: 8,
  tierStyles: { rare: { accent: '#38BDF8', style: 'xbox' } }
});
console.log('dev-seed-guia: configurações antigas de conquista gravadas em', dataDir);
