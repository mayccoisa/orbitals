// Resume apenas avaliações completas dos scripts do renderer. Um trace vazio não vale zero ms.
export function resumirTrace(texto) {
  const raw = JSON.parse(texto);
  const eventos = Array.isArray(raw) ? raw : raw.traceEvents;
  if (!Array.isArray(eventos)) throw new Error('O arquivo não contém uma lista de eventos.');
  let total = 0, amostras = 0;
  const porArquivo = new Map();
  for (const evento of eventos) {
    if (evento.name !== 'EvaluateScript' || evento.ph !== 'X' || !Number.isFinite(evento.dur) || evento.dur <= 0) continue;
    const url = String(evento.args?.data?.url || '').replaceAll('\\', '/');
    if (!url.includes('/renderer/')) continue;
    const duracao = evento.dur / 1000;
    total += duracao; amostras++;
    const arquivo = url.split('/renderer/').pop();
    porArquivo.set(arquivo, (porArquivo.get(arquivo) || 0) + duracao);
  }
  if (!amostras) throw new Error('Nenhuma avaliação de script do renderer foi registrada.');
  return { total: Math.round(total), maiores: [...porArquivo].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([arquivo, duracao]) => `${arquivo} ${duracao.toFixed(0)} ms`) };
}
