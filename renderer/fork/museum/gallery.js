// [FORK] Acabamentos da sala e fichas do acervo. Sem trabalho por quadro.
(function (root) {
  'use strict';
  const t = key => root.FORK_I18N?.t(key) || key;
  const gold = '#ffd794', ivory = '#fff7e5', silver = '#c4dcde';
  const join = parts => parts.filter(Boolean).join('   ·   ');

  function wall(ctx, w, h) {
    for (let i = 0; i < w; i += 16) {
      const rib = ctx.createLinearGradient(i, 0, i + 16, 0);
      rib.addColorStop(0, '#14202b');
      rib.addColorStop(.15, '#303f49');
      rib.addColorStop(.48, '#27353e');
      rib.addColorStop(1, '#1b2731');
      ctx.fillStyle = rib;
      ctx.fillRect(i, 0, 16, h);
    }
  }

  function label(ctx, width, height) {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#243f49');
    bg.addColorStop(.7, '#0c1d29');
    bg.addColorStop(1, '#132e37');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#dcb476';
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, width - 18, height - 18);
    ctx.textAlign = 'left';
    return (value, y, size, color = ivory, weight = 500, max = width - 84, left = 42) => {
      if (!value) return;
      ctx.font = weight + ' ' + size + 'px "Mona Sans", system-ui, sans-serif';
      ctx.fillStyle = color;
      let s = String(value);
      if (ctx.measureText(s).width > max * 1.18) {
        while (s.length && ctx.measureText(s + '…').width > max * 1.18) s = s.slice(0, -1);
        s += '…';
      }
      ctx.fillText(s, left, y, max);
    };
  }

  function plaque(ctx, row, key) {
    const line = label(ctx, 1024, 384);
    const n = row.games.length, stats = row.stats;
    line(t('ACERVO') + '   /   ' + n + ' ' + (n === 1 ? t('jogo') : t('jogos')).toUpperCase(), 69, 36, gold, 700);
    line(row.name, 164, 84, ivory, 750);
    const played = stats.played ? join([stats.played + ' ' + (stats.played === 1 ? t('jogado') : t('jogados')), stats.hours === 'not played yet' ? '' : stats.hours?.replace(/ played$/, '')]) : t('Nenhum jogo iniciado');
    line(join([played, stats.fav && '♥ ' + stats.fav]), 228, 40, silver);
    if (stats.top) line(t('Mais jogado') + '   ' + stats.top, 286, 37);
    if (!row.console?.model) line(key + '   ' + t('Adicionar modelo 3D'), 343, 36, gold, 650);
  }

  function card(ctx, g, row, key) {
    const line = label(ctx, 900, 440);
    line(g.title, 78, 51, ivory, 750, g.metacritic ? 714 : 816);
    if (g.metacritic) {
      ctx.fillStyle = g.metacritic >= 75 ? '#96efbe' : g.metacritic >= 50 ? gold : '#ffada1';
      ctx.fillRect(780, 32, 80, 60);
      line(g.metacritic, 77, 40, '#102330', 800, 54, 793);
    }
    line(join([g.dev, g.year, g.pub !== g.dev && g.pub]), 126, 32, silver);
    line(join([row.name, g.genre, g.rating && '★ ' + Number(g.rating).toFixed(1) + '/5']), 171, 31, gold, 650);
    ctx.fillStyle = '#63818a';
    ctx.fillRect(42, 193, 816, 2);
    const plays = g.plays && g.plays + ' ' + (g.plays === 1 ? t('sessão') : t('sessões'));
    line(join([g.hours?.replace(/ played$/, ''), plays, g.last]) || t('Ainda não jogado'), 242, 32, ivory, 700);
    const date = g.added && new Date(g.added);
    const since = date && Number.isFinite(date.getTime()) && t('Na coleção desde') + ' ' +
      date.toLocaleDateString(root.FORK_I18N?.current() === 'en' ? 'en' : 'pt-BR', { month: 'long', year: 'numeric' });
    line(join([since, g.players && g.players + ' ' + (+g.players === 1 ? t('jogador') : t('jogadores')), g.esrb]), 284, 27, silver);
    const item = (name, on) => (on ? '✓ ' : '✕ ') + name;
    line(join([item(t('Manual'), g.manual), item(t('Capa completa'), g.boxFull),
      g.media !== 'cart' && item(g.media === 'umd' ? 'UMD' : t('Disco'), g.disc)]), 340, 28, silver);
    line(join([g.fav && '♥ ' + t('Favorito'), key + '   ' + t('Pegar e pressionar novamente para abrir')]), 399, 27, gold, 650);
  }

  // A moldura só aparece após a carga. A cópia pequena libera a referência à arte original.
  function display(row, group, start, end, seen, api) {
    const T = root.BS3D.THREE;
    const count = Math.min(12 - seen.size, 4, Math.floor((end - start) / .86));
    if (count < 1) return;
    const works = [];
    for (const game of row.games) {
      const src = game._g?.art?.front;
      if (!src || seen.has(src) || typeof game.front !== 'function') continue;
      seen.add(src);
      works.push(game.front());
      if (works.length === count) break;
    }
    works.forEach((url, i) => {
      const original = api.loadTex(url, 'front');
      if (!original) return;
      const release = () => api.unref(original);
      api.whenLoaded(original, () => {
        try {
          if (!api.current()) return;
          const art = api.canvasTex(240, 336, (ctx, w, h) => {
            ctx.fillStyle = '#d8b47c';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#0d151b';
            ctx.fillRect(4, 4, w - 8, h - 8);
            const img = original.image;
            const scale = Math.min(212 / img.width, 308 / img.height);
            const a = img.width * scale, b = img.height * scale;
            if (root.ImageBitmap && img instanceof root.ImageBitmap) {
              // O carregador de texturas já inverteu o bitmap para a GPU.
              ctx.translate(0, h);
              ctx.scale(1, -1);
            }
            ctx.drawImage(img, (w - a) / 2, (h - b) / 2, a, b);
          });
          const frame = new T.Mesh(new T.PlaneGeometry(.71, .994), new T.MeshBasicMaterial({map: art}));
          frame.position.set(start + .45 + i * .86, .01, -.26);
          frame.rotation.x = -.1;
          group.add(frame);
        } finally { release(); }
      }, release);
    });
  }

  function engraving(ctx, w, h) {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#203744');
    bg.addColorStop(.55, '#325164');
    bg.addColorStop(1, '#112637');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#756c58';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h * .58, 64 + 24 * i, 86 + 32 * i, .54, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }

  function rackCount(guide, count) {
    const noun = guide ? (count === 1 ? t('guia') : t('guias')) : (count === 1 ? t('revista') : t('revistas'));
    return count + ' ' + noun;
  }

  const rackTitle = guide => guide ? t('GUIAS') : t('REVISTAS');
  function emptyCard(ctx, guide) {
    label(ctx, 640, 820);
    ctx.textAlign = 'center';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 13;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(320, 170);
      ctx.lineTo(320 + 138 * dir, 130);
      ctx.lineTo(320 + 138 * dir, 307);
      ctx.lineTo(320, 347);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.fillStyle = ivory;
    ctx.font = '700 58px system-ui';
    ctx.fillText(guide ? t('Sem guias') : t('Sem revistas'), 320, 480, 560);
    ctx.font = '500 42px system-ui';
    ctx.fillStyle = gold;
    ctx.fillText(t('Selecione para buscar'), 320, 628, 560);
    ctx.fillText(t('no Internet Archive'), 320, 690, 560);
  }

  // Cada caixa de série ocupa uma posição, independentemente do número de edições.
  function bays(magazines, guides, lines, movies = []) {
    const modules = [];
    for (const [guide, slots] of [[false, magazines], [true, guides]]) {
      const titles = movies.filter(d => (d.type === 'series') === guide).length;
      let offset = 0;
      do {
        const reserved = offset ? 0 : Math.min(Math.floor(lines / 2), Math.ceil(titles / 4));
        const shared = reserved > 0;
        const available = lines - reserved;
        const list = slots.slice(offset, offset + available * 4);
        const per = Math.max(3, Math.min(4, list.length), shared && titles > 3 ? 4 : 3);
        const used = Math.max(1, Math.ceil(list.length / per));
        modules.push({ guide, list, per, used, shared, top: shared ? available : null, first: available - used });
        offset += list.length;
      } while (offset < slots.length);
    }
    return modules;
  }

  // Empilha a primeira seção de guias sobre o último módulo de revistas quando há espaço.
  function arrange(modules) {
    const guide = modules.findIndex(m => m.guide);
    const base = modules[guide - 1], upper = modules[guide];
    if (!base || !upper || upper.shared || base.first < upper.used) return modules;
    const per = Math.max(base.per, upper.per);
    base.per = upper.per = per;
    base.covered = true;
    upper.end = base.first;
    upper.first = upper.end - upper.used;
    upper.stacked = true;
    return modules;
  }

  function belongs(unit, item) {
    const x = item.mesh.userData.home.x;
    return !!unit.movie === !!item.movie && x >= unit.x0 && x <= unit.x1 &&
      (unit.movie || unit.guide === (item.d.kind === 'guide'));
  }

  // Facho de luminárias embutidas. O mapa reutiliza a cor e a animação da sala.
  function pools(ctx, w, h) {
    const strip = ctx.createLinearGradient(0, 0, 0, h);
    strip.addColorStop(0, '#fff');
    strip.addColorStop(.12, '#ffffff55');
    strip.addColorStop(.7, '#ffffff08');
    strip.addColorStop(1, '#ffffff00');
    ctx.fillStyle = strip;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate((i + .5) * w / 4, 0);
      ctx.scale(w / 6, h * 1.14);
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      light.addColorStop(0, '#fff');
      light.addColorStop(.38, '#ffffffa0');
      light.addColorStop(.76, '#ffffff28');
      light.addColorStop(1, '#ffffff00');
      ctx.fillStyle = light;
      ctx.fillRect(-1, 0, 2, 1);
      ctx.restore();
    }
  }

  function trim(ctx, w, h) {
    const edge = ctx.createLinearGradient(0, 0, 0, h);
    for (const [pos, color] of [[0, '#f6d395'], [.14, '#95734c'], [.18, '#3b2a20'],
      [.44, '#241914'], [.6, '#141111'], [.72, '#5e4832'], [.8, '#b18b55'], [1, '#171313']]) {
      edge.addColorStop(pos, color);
    }
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
  }

  function moulding(group, x, y, z, width, texture) {
    const T = root.BS3D.THREE;
    const face = new T.Mesh(new T.BoxGeometry(width, .086, .042),
      new T.MeshStandardMaterial({ map: texture, roughness: .39, metalness: .23,
        emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: .24 }));
    face.position.set(x, y, z);
    group.add(face);
  }

  // Letreiro centralizado sobre toda a exposição.
  function inscription(group, center, canvasTex) {
    const T = root.BS3D.THREE;
    const width = 4.5;
    const map = canvasTex(1024, 512, (ctx, w, h) => {
      ctx.translate(w / 2, h / 2);
      const halo = ctx.createRadialGradient(0, -34, 0, 0, -34, 220);
      halo.addColorStop(0, '#ffda9450');
      halo.addColorStop(.5, '#ffd69116');
      halo.addColorStop(1, '#ffd69100');
      ctx.save();
      ctx.scale(1.95, 1);
      ctx.fillStyle = halo;
      ctx.fillRect(-350, -256, 700, 512);
      ctx.restore();
      ctx.strokeStyle = '#ffde98';
      ctx.shadowColor = '#070c14';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 7;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, -69, 67, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -69, 120, 27, -.38, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#fff2c9';
      ctx.beginPath();
      ctx.arc(96, -132, 10, 0, 2 * Math.PI);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = '600 72px system-ui';
      ctx.fillText('O R B I T A L S', 0, 96);
      ctx.font = '600 32px system-ui';
      ctx.fillStyle = '#ffdc98';
      ctx.fillText([...t('MUSEU')].join('   '), 0, 166);
    });
    const sign = new T.Mesh(new T.PlaneGeometry(width, width / 2),
      new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false,
        emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .52 }));
    sign.position.set(center, 2.18, -.365);
    group.add(sign);
  }


  root.FORK_MUSEUM = { arrange, belongs, rackCount, inscription, bays, pools, trim, moulding, rackTitle, engraving, emptyCard, wall, card, plaque, display,
    light: { amb: .32, ambC: 0xb9dcff, lampI: 14, wash: 1.7, rim: .38, exp: 1.04, bg: 0x07111e } };
})(window);
