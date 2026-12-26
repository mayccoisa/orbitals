// [FORK] Conta do RetroAchievements na tela (docs/RETROACHIEVEMENTS-PLAN.md): salvar no perfil e importar do Playnite, iguais no
// Console e no Desktop. A cópia da configuração que a tela guarda acompanha a troca de perfil e o que chega da nuvem.
(function (root) {
  'use strict';
  const t = (s, v) => (root.FORK_I18N ? root.FORK_I18N.t(s, v) : s);
  const f = () => (root.boxshelf && root.boxshelf.fork) || {};

  async function atualizar() {
    const br = root.BS_FORK_BRIDGE, cfg = br && br.getConfig && br.getConfig();
    if (!cfg) return;
    try { const c = await root.boxshelf.getConfig(); if (c && c.config && c.config.ra) cfg.ra = c.config.ra; }
    catch (e) { console.warn('[fork:ra] configuração:', e && e.message); }
  }
  const conectou = r => (r.user ? conectada(r) : t('Conta do RetroAchievements removida deste perfil.'));
  const conectada = r => t('Conta {conta} conectada. As conquistas dos jogos retrô chegam aos poucos.', { conta: r.user });

  async function salvar(user, key) {
    try { const r = await f().raSalvar({ user, key }); digitado = ''; await atualizar(); return conectou(r); }
    catch (e) { return t('Não conectou: {erro}', { erro: (e && e.message) || '' }); }
  }
  async function importar() {
    let r = await f().raImportar();
    if (r && r.code === 'sem-playnite') r = await f().raImportar({ escolher: true });
    if (!r || r.canceled) return '';
    if (r.ok) { await atualizar(); return conectou(r); }
    if (r.code === 'recusada') return t('Não conectou: {erro}', { erro: r.error || '' });
    return r.code === 'sem-conta' ? t('O Playnite deste PC não tem conta do RetroAchievements.') : t('Não achei o Playnite nessa pasta.');
  }
  /** Console: um campo por vez. O usuário novo espera a chave dele antes de valer. */
  let digitado = '', perfilVisto = '';
  function campo(qual, v) {
    const br = root.BS_FORK_BRIDGE, ra = (br && br.getConfig && br.getConfig() || {}).ra || {};
    if (qual === 'user' && !v) { digitado = ''; return salvar('', ''); }
    if (qual === 'user') { digitado = v; return ra.key && v === ra.user ? salvar(v, ra.key) : Promise.resolve(t('Agora preencha a chave dessa conta.')); }
    if (!v) return Promise.resolve('');
    const user = digitado || ra.user;
    return user ? salvar(user, v) : Promise.resolve(t('Preencha primeiro o usuário.'));
  }
  const usuario = ra => digitado || (ra && ra.user) || '';
  async function testar() {
    if (!root.boxshelf || !root.boxshelf.testApi) return t('O teste não está disponível aqui.');
    const r = await root.boxshelf.testApi('ra').catch(e => ({ state: 'fail', msg: e && e.message }));
    return r && r.state === 'ok' ? t('Conectado') : r && r.state === 'none' ? t('Preencha usuário e chave primeiro') : r && r.msg ? t('Não conectou: {erro}', { erro: r.msg }) : t('Não conectou');
  }
  if (f().onRaChanged) f().onRaChanged(atualizar);
  if (f().onProfilesChanged) f().onProfilesChanged(v => { // o usuário digitado pela metade não passa para outro perfil
    if (v && v.active !== perfilVisto) { if (perfilVisto) digitado = ''; perfilVisto = v.active; }
  });
  root.FORK_RA = { salvar, importar, testar, campo, usuario };
})(window);
