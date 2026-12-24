// RecompLauncher falso da regressão: biblioteca, cache de versões e dois jogos com receita de compilar, tudo na pasta
// isolada. O "compilador" é um .bat que grava uma prova e sai. O gancho-main.cjs aponta o app para esta pasta, então a
// suíte nunca lê a biblioteca de verdade de quem roda.
import fs from 'node:fs';
import path from 'node:path';

export const RECOMP = { pronto: { id: 'rl-e2e-pronto', title: 'E2E Recompilado' }, falta: { id: 'rl-e2e-falta', title: 'E2E Sem Arquivo' } };
export const pastaRecomp = dados => path.join(dados, 'rl-falso');
export const provaRecomp = dados => path.join(pastaRecomp(dados), 'lib', 'e2e-pronto', 'compilou.txt');

export function semearRecomp(dados) {
  const root = pastaRecomp(dados), installed = {};
  const put = (f, c) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
  put(path.join(root, 'jogo.iso'), 'original');
  for (const [chave, titulo, extra] of [
    ['e2e-pronto', RECOMP.pronto.title, { set_up: 'v1', setup_inputs: { game: path.join(root, 'jogo.iso') } }],
    ['e2e-falta', RECOMP.falta.title, { set_up: 'v1', setup_inputs: { game: path.join(root, 'apagado.iso') } }]
  ]) {
    const dir = path.join(root, 'lib', chave);
    put(path.join(dir, 'jogo.exe'), 'x');
    put(path.join(dir, 'compilar.bat'), '@echo progress 0.5 Compilando\r\n@>"%~dp0compilou.txt" echo %*\r\n@exit /b 0\r\n');
    put(path.join(dir, 'recomplauncher.json'), JSON.stringify({ inputs: [{ id: 'game', label: 'Seu jogo original (.iso)', formats: [{ type: 'file', extensions: ['iso'] }] }], prepare: { program: ['compilar.bat'], args: ['--game', '{input:game}'] } }));
    put(path.join(root, 'cache', 'releases', `e2e__${chave}.json`), JSON.stringify([{ tag_name: 'v2', published_at: '2026-12-01T00:00:00Z', assets: [] }]));
    installed[chave] = { id: chave, name: titulo, repo: `e2e/${chave}`, tag: 'v2', version: '2', path: dir, exe: 'jogo.exe', files: ['jogo.exe'], ...extra };
  }
  put(path.join(root, 'library.json'), JSON.stringify({ format: 4, settings: {}, installed }));
}
