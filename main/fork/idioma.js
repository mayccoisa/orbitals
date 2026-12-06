'use strict';
// [FORK] Idioma do aparelho (docs/MEGA-ATUALIZACAO-PLAN.md M4). Na primeira abertura (config ui.language vazio) segue o
// Windows: português em qualquer pt-*, idioma suportado pelo próprio código, e inglês no resto. Depois vale a escolha salva.
// SUPORTADOS espelha o registro LANGS de renderer/fork/util/i18n.js (o teste tests/fork/i18n.test.js confere os dois).
const SUPORTADOS = ['pt', 'en'];

function detectar(lista) {
  const primeiro = (Array.isArray(lista) ? lista : []).find(x => typeof x === 'string' && x);
  const base = primeiro ? primeiro.toLowerCase().split(/[-_]/)[0] : '';
  return SUPORTADOS.includes(base) ? base : 'en';
}

function doSistema(app) {
  let lista = [];
  // --lang=xx-YY (Chromium) vale como o idioma do Windows: serve para testar a primeira abertura em outro idioma
  try { if (app.commandLine && app.commandLine.hasSwitch('lang')) lista = [app.commandLine.getSwitchValue('lang')]; } catch {}
  if (!lista.length) try { lista = app.getPreferredSystemLanguages ? app.getPreferredSystemLanguages() : []; } catch {}
  if (!lista.length) { try { lista = [app.getLocale()]; } catch {} }
  return detectar(lista);
}

// Liga o canal síncrono que o preload lê uma vez ao abrir a janela.
function ligar(ipcMain, getCfg, app, log) {
  require('./i18n').configurar(getCfg); // t() do main lê o mesmo ui.language
  const cfg = getCfg();
  if (cfg && cfg.ui && !cfg.ui.language) { cfg.ui.language = doSistema(app); if (log) log('Idioma da primeira abertura:', cfg.ui.language); }
  ipcMain.on('fork:idioma:recarregar', e => { try { e.sender.reload(); } catch (err) { if (log) log('Idioma: recarregar falhou:', err.message); } });
  ipcMain.on('fork:idioma', e => { const c = getCfg(); e.returnValue = (c && c.ui && c.ui.language) || 'pt'; });
}

module.exports = { SUPORTADOS, detectar, doSistema, ligar };
