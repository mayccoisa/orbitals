'use strict';
// [FORK] Boot em estágios, fatia 3: gerenciador criado no primeiro uso. O init do fork roda durante a carga do
// main.js, que fica no caminho crítico da 1ª pintura (o navegador só lança a GPU depois dele). Um gerenciador
// que ninguém usa antes da janela não precisa ser carregado (require) nem criado ali.
//
// sobDemanda(nome, fabrica) devolve um substituto que se comporta como o objeto: o primeiro acesso a qualquer
// propriedade chama a fábrica e repassa tudo ao objeto real dali em diante. aquecer() cria os que sobraram
// (chamado no estágio 3 do boot), para que timers e vigias que o gerenciador liga ao nascer não fiquem
// adiados para sempre. vivo(x) diz se x existe e já foi criado: o fechamento do app não cria nada só para desligar.
const criados = new WeakMap(); // substituto -> () => objeto real ou null
const aoCriarFns = new WeakMap(); // substituto -> [fn(real)]
const pendentes = new Set();
let logf = () => {};

function sobDemanda(nome, fabrica) {
  let real = null, criando = false, erro = null;
  const obter = () => {
    if (!real) {
      // a 1ª falha fica guardada: o erro aparece igual em todo acesso, sem refazer a fábrica a cada vez
      if (erro) throw erro;
      if (criando) throw new Error(`[fork:sob-demanda] ${nome}: a fábrica tocou o próprio gerenciador enquanto era criada`);
      criando = true;
      const t0 = Date.now();
      if (process.env.ORB_SOB_DEMANDA_PILHA) logf(`[fork:sob-demanda] ${nome} pedido por ` + new Error().stack.split('\n').slice(3, 7).map(x => x.trim()).join(' < '));
      try { real = fabrica(); } catch (e) { erro = e; logf(`[fork:sob-demanda] ${nome}: falha ao criar:`, e && e.message); throw e; } finally { criando = false; }
      pendentes.delete(substituto);
      for (const fn of aoCriarFns.get(substituto) || []) {
        try { real = fn(real) || real; } catch (e) { logf(`[fork:sob-demanda] ${nome}: gancho de criação falhou:`, e && e.message); }
      }
      aoCriarFns.delete(substituto);
      logf(`[fork:sob-demanda] ${nome} criado em ${Date.now() - t0} ms (${Math.round(process.uptime() * 1000)} ms do processo)`);
    }
    return real;
  };
  const substituto = new Proxy({}, {
    get: (_, k) => obter()[k],
    set: (_, k, v) => { obter()[k] = v; return true; },
    has: (_, k) => k in obter(),
    deleteProperty: (_, k) => delete obter()[k],
    ownKeys: () => Reflect.ownKeys(obter()),
    getOwnPropertyDescriptor: (_, k) => {
      const d = Object.getOwnPropertyDescriptor(obter(), k);
      if (d) d.configurable = true; // o alvo do Proxy é outro objeto: a invariante exige configurável
      return d;
    }
  });
  criados.set(substituto, () => real);
  pendentes.add(substituto);
  return substituto;
}

// existe e já foi criado (objetos comuns: só existir)
function vivo(x) {
  if (!x) return false;
  const r = criados.get(x);
  return r ? !!r() : true;
}

// ainda não criado: fn(real) roda logo depois da fábrica (e pode devolver o objeto embrulhado); já criado: false
function aoCriar(x, fn) {
  const r = criados.get(x);
  if (!r || r()) return false;
  if (!aoCriarFns.has(x)) aoCriarFns.set(x, []);
  aoCriarFns.get(x).push(fn);
  return true;
}

// cria os que ninguém pediu ainda, um por vez, devolvendo a vez ao laço entre eles
async function aquecer() {
  for (const s of [...pendentes]) {
    if (!pendentes.has(s)) continue;
    try { void s.constructor; } catch (e) { logf('[fork:sob-demanda] falha ao criar:', e && e.message); pendentes.delete(s); }
    await new Promise(r => setImmediate(r));
  }
}

function setLog(fn) { if (typeof fn === 'function') logf = fn; }

module.exports = { sobDemanda, vivo, aoCriar, aquecer, setLog };
