'use strict';
// [FORK] Resposta HTTP 206 Partial Content para o protocolo bsfile://.
// O net.fetch('file://...') do Electron ignora o header Range e devolve 200 com o arquivo inteiro,
// o que impede o <video controls> de pular o tempo ao clicar na barra de progresso.

const fs = require('fs');

function parseRangeHeader(rangeHeader, fileSize) {
  const total = Number(fileSize);
  if (!Number.isFinite(total) || total <= 0) return { invalid: true };
  const raw = String(rangeHeader || '').trim();
  const m = /^bytes=(\d*)-(\d*)$/i.exec(raw);
  if (!m) return { invalid: true };
  const [, startStr, endStr] = m;
  if (!startStr && !endStr) return { invalid: true };

  let start;
  let end;
  if (!startStr) {
    // bytes=-500 -> últimos 500 bytes
    const suffix = Number(endStr);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(startStr);
    end = endStr ? Number(endStr) : total - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
      return { invalid: true };
    }
    if (end >= total) end = total - 1;
  }

  return { invalid: false, start, end, length: end - start + 1 };
}

function createSliceStream(filePath, start, end) {
  let rs = null;
  let closed = false;
  return new ReadableStream({
    start(controller) {
      rs = fs.createReadStream(filePath, { start, end });
      rs.on('data', chunk => {
        if (closed) return;
        try {
          controller.enqueue(chunk);
        } catch (err) {
          closed = true;
          rs.destroy();
          void err;
        }
      });
      rs.on('end', () => {
        if (closed) return;
        closed = true;
        try { controller.close(); } catch (err) { void err; }
      });
      rs.on('error', err => {
        if (closed) return;
        closed = true;
        try { controller.error(err); } catch (closeErr) { void closeErr; }
      });
    },
    cancel() {
      closed = true;
      if (rs) rs.destroy();
    }
  });
}

function buildRangeResponse(filePath, stat, rangeHeader, baseHeaders = {}) {
  const total = stat && Number.isFinite(stat.size) ? stat.size : 0;
  const parsed = parseRangeHeader(rangeHeader, total);
  if (parsed.invalid) {
    return new Response(null, {
      status: 416,
      headers: {
        ...baseHeaders,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes */${total}`
      }
    });
  }
  const stream = createSliceStream(filePath, parsed.start, parsed.end);
  return new Response(stream, {
    status: 206,
    headers: {
      ...baseHeaders,
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${parsed.start}-${parsed.end}/${total}`,
      'Content-Length': String(parsed.length)
    }
  });
}

module.exports = { parseRangeHeader, buildRangeResponse };
