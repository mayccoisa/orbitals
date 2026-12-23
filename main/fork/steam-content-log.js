'use strict';
// [FORK] Lê o logs/content_log.txt da Steam: diz o que cada download está fazendo agora e por que parou.
// O appmanifest só é regravado de tempos em tempos e não separa "rodando" de "interrompido"; o log separa, no mesmo
// segundo. Leitura incremental: a primeira vez pega o fim do arquivo, depois só o que entrou.

const fsp = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');

const PRIMEIRA_LEITURA = 1024 * 1024;
const TAXA_VALE_MS = 90 * 1000; // a Steam anota a velocidade a cada minuto; mais velha que isso já não é a de agora
const SILENCIO_MS = 90 * 1000;   // baixando, o log ganha linha a cada minuto; calado além disso, confere se a Steam está aberta
const CONFERIR_MS = 30 * 1000;

// Sem resposta clara conta como aberta: na dúvida vale o que o log disse.
function steamAbertaPadrao() {
  if (process.platform !== 'win32') return Promise.resolve(true);
  const exe = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'tasklist.exe');
  return new Promise(res => execFile(exe, ['/FI', 'IMAGENAME eq steam.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 8000 },
    (e, out) => res(e ? true : /"steam\.exe"/i.test(String(out)))));
}

const MOTIVOS = [
  [/disk space/i, 'disco'],
  [/corrupt|unrecoverable data/i, 'corrompido'],
  [/access denied|permission/i, 'permissao'],
  [/no connection|timeout|disconnected|not logged on/i, 'rede'],
  [/not released/i, 'nao_lancado']
];
const motivoDe = txt => { const m = MOTIVOS.find(([re]) => re.test(txt)); return m ? m[1] : ''; };

function quando(linha) {
  const m = /^\[(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)\]/.exec(linha);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0;
}

// apps: appid -> { estado: 'rodando'|'pausado'|'fila'|'espera'|'', fase, motivo }
function novoLeitor() { return { apps: new Map(), taxa: null }; }

// a Steam fechou ou caiu: o que estava rodando espera na fila até ela retomar
function pararTudo(leitor) {
  for (const a of leitor.apps.values()) if (a.estado === 'rodando') Object.assign(a, { estado: 'fila', fase: '', motivo: '' });
}

function lerLinhas(leitor, texto) {
  for (const linha of String(texto || '').split(/\r?\n/)) {
    const i = linha.indexOf('AppID ');
    if (i < 0) {
      const v = /Current download rate:\s*([0-9]+(?:\.[0-9]+)?)\s*Mbps/i.exec(linha);
      if (v) leitor.taxa = { mbps: Number(v[1]) || 0, em: quando(linha) };
      else if (/\] Client version: /.test(linha)) pararTudo(leitor); // a Steam abriu de novo
      continue;
    }
    const m = /^AppID (\d{1,10}) (state changed|App update changed) : (.*)$/.exec(linha.slice(i));
    if (!m) continue;
    const a = leitor.apps.get(m[1]) || { estado: '', fase: '', motivo: '' };
    if (m[2] === 'App update changed') {
      if (/^Running Update/.test(m[3]) && !/Stopping/.test(m[3])) { a.estado = 'rodando'; a.fase = m[3]; a.motivo = ''; }
      else a.fase = '';
    } else {
      const parenteses = (/\(([^)]*)\)/.exec(m[3]) || [])[1] || '';
      const motivo = motivoDe(parenteses);
      if (/Update Paused/.test(m[3])) { a.estado = 'pausado'; a.motivo = motivo || a.motivo; }
      else if (/Update Running/.test(m[3])) { a.estado = 'rodando'; a.motivo = ''; }
      else if (/Update delayed/.test(parenteses)) { a.estado = 'espera'; a.motivo = ''; }
      else if (/Update Queued/.test(m[3])) { a.estado = 'fila'; a.motivo = motivo; }
      else { a.estado = /Update Required/.test(m[3]) ? 'espera' : ''; a.motivo = motivo; }
    }
    leitor.apps.set(m[1], a);
  }
  return leitor;
}

function velocidade(taxa, agora) {
  const mbps = taxa && !(taxa.em && agora - taxa.em > TAXA_VALE_MS) ? taxa.mbps : 0;
  return { mbps: Math.round(mbps * 10) / 10, mbPerSec: Math.round((mbps / 8) * 10) / 10 };
}

function createContentLog({ log = () => {}, agora = Date.now, steamAberta = steamAbertaPadrao } = {}) {
  let arquivo = '', lido = 0, ino = 0, conferido = 0, existe = false, leitor = novoLeitor(), fila = Promise.resolve();

  async function ler(rootDir) {
    const p = path.join(rootDir, 'logs', 'content_log.txt');
    if (p !== arquivo) { arquivo = p; lido = 0; ino = 0; existe = false; leitor = novoLeitor(); }
    let fh = null;
    try {
      const st = await fsp.stat(p), { size } = st;
      existe = true;
      const primeira = !lido;
      if (size < lido || (ino && st.ino !== ino)) lido = 0; // a Steam trocou o arquivo ao passar do limite: o que já se sabe continua valendo
      ino = st.ino;
      let de = primeira ? Math.max(0, size - PRIMEIRA_LEITURA) : lido;
      while (de < size) {
        fh = fh || await fsp.open(p, 'r');
        const buf = Buffer.alloc(Math.min(PRIMEIRA_LEITURA, size - de));
        const { bytesRead } = await fh.read(buf, 0, buf.length, de);
        const fim = buf.lastIndexOf(10, bytesRead - 1) + 1; // a última linha pode estar pela metade
        if (!bytesRead || !fim) break;
        lerLinhas(leitor, buf.toString('utf8', 0, fim));
        de += fim;
        lido = de;
      }
      if (agora() - st.mtimeMs > SILENCIO_MS && agora() - conferido > CONFERIR_MS && [...leitor.apps.values()].some(a => a.estado === 'rodando')) {
        conferido = agora();
        if (!(await steamAberta())) pararTudo(leitor);
      }
    } catch (e) {
      if (e.code !== 'ENOENT') log('[fork:steam-content-log] leitura falhou:', e.message);
    } finally {
      if (fh) await fh.close().catch(e => log('[fork:steam-content-log] fechar falhou:', e.message));
    }
    return { apps: leitor.apps, existe, speed: velocidade(leitor.taxa, agora()) };
  }

  // duas leituras ao mesmo tempo contariam as mesmas linhas
  return { read: rootDir => (fila = fila.then(() => ler(rootDir))) };
}

const FASES = [[/Verifying/, 'verifying'], [/Downloading/, 'downloading'], [/Staging|Committing/, 'staging']];

// Junta o que o log diz ao que o appmanifest diz. O log só vale para jogo com algo pendente.
// existe: o log foi lido. O appmanifest marca 1024 (iniciado) tanto rodando quanto suspenso, então quem não está no log não está rodando.
function aplicarLog(item, app, existe) {
  if (!app) return existe && item.stateFlags & 1024 && !(item.stateFlags & 256) && ['downloading', 'starting', 'staging'].includes(item.state) ? Object.assign(item, { state: 'queued' }) : item;
  if (!app.estado || item.state === 'installed' || item.state === 'uninstalled') return item;
  if (app.estado === 'rodando') {
    let s = (FASES.find(([re]) => re.test(app.fase)) || [])[1] || 'starting';
    if (s === 'downloading' && item.state === 'staging') s = 'staging'; // baixou tudo e ainda grava em disco
    return Object.assign(item, { state: s, reason: '' });
  }
  return Object.assign(item, { state: { pausado: 'paused', fila: 'queued', espera: 'update_required' }[app.estado], reason: app.motivo });
}

module.exports = { createContentLog, lerLinhas, novoLeitor, aplicarLog, velocidade };
