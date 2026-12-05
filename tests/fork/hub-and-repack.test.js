'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const { createHubSyncManager, normalizeName } = require('../../main/fork/hub-sync');
const {
  createRepackHubManager,
  parseFitGirlList,
  parseFitGirlPost,
  parseSkidrowList
} = require('../../main/fork/repack-hub');

test('hub-sync: normalizeName matches CrossActivity multi-device title join key', () => {
  assert.equal(normalizeName('Marvel’s Spider-Man™ 2: Deluxe Edition!'), 'marvel s spider man 2 deluxe edition');
  assert.equal(normalizeName('  Pokémon™ Legends: Z-A®  '), 'pokémon legends z a');
});

test('hub-sync: pushes incremental batches to /api/device/push, filters <5min noise sessions, and persists hashes only after 200', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-cloud-'));
  const calls = [];
  let failNextClose = false;

  try {
    const mgr = createHubSyncManager({
      dataDir: tmpDir,
      currentVersion: '1.3.0',
      autoImportPlaynite: false,
      getShelves: () => [
        {
          id: 'pc',
          name: 'Steam',
          games: [
            {
              id: 'pc:steam_1091500',
              title: 'Cyberpunk 2077™',
              source: 'steam',
              genres: ['RPG', 'Action'],
              publishers: ['CD PROJEKT RED'],
              developers: ['CD PROJEKT RED'],
              tags: ['Cyberpunk', 'Sci-fi', 'Open World'],
              features: ['Um Jogador', 'Nuvem'],
              categories: ['Favoritos de 2026'],
              installed: true
            },
            {
              id: 'pc:steam_999',
              title: 'Hidden Test Game',
              source: 'steam',
              hidden: true
            }
          ]
        }
      ],
      getCfg: () => ({
        ui: {
          favorites: ['pc:steam_1091500'],
          gameStatus: { 'pc:steam_1091500': 'playing' }
        }
      }),
      getSessions: () => [
        // 120s (< 300s) noise session -> must be filtered out of sessoes[]
        { id: 'pc:steam_1091500', title: 'Cyberpunk 2077', startedAt: Date.UTC(2026, 10, 20, 18, 0, 0), durationSec: 120 },
        // 3600s valid session -> must be exported in UTC ISO with 'Z'
        { id: 'pc:steam_1091500', title: 'Cyberpunk 2077', startedAt: Date.UTC(2026, 10, 21, 15, 30, 0), durationSec: 3600 }
      ],
      getHistory: () => ({ 'pc:steam_1091500': { ms: 7200 * 1000 } }),
      hardwareProbe: async ver => ({ maquina: 'TEST-RIG', versao: ver, cpu: 'Ryzen 7', gpu: 'RTX 4070', ram: '32 GB', tipoSugerido: 'desktop' }),
      httpClient: async (url, opts) => {
        const body = JSON.parse(opts.bodyBuffer.toString('utf8'));
        calls.push({ url, headers: opts.headers, body });
        if (body.final && failNextClose) {
          return { status: 500, text: JSON.stringify({ erro: 'Falha temporária simulada' }) };
        }
        return { status: 200, text: JSON.stringify({ ok: true, aparelho: 'PC Sala' }) };
      }
    });

    mgr.saveConfig({
      hubUrl: 'https://hub.example.workers.dev',
      hubKey: 'devkey_secret_123456'
    });

    // 1. Test simulated network failure on close: hashes must NOT be written
    failNextClose = true;
    const failed = await mgr.pushNow({ full: false });
    assert.equal(failed.ok, false);
    assert.equal(fs.existsSync(path.join(tmpDir, 'hub-hashes.json')), false);

    // 2. Succeed: sends 1 game batch + 1 final closing packet with specs
    calls.length = 0;
    failNextClose = false;
    const ok1 = await mgr.pushNow({ full: false });
    assert.equal(ok1.ok, true);
    assert.equal(ok1.deviceName, 'PC Sala');
    assert.equal(ok1.sentGames, 1);
    assert.equal(ok1.skipped, 0);
    assert.equal(ok1.sentSessions, 1);
    assert.equal(calls.length, 2);

    const batchGame = calls[0].body.jogos[0];
    assert.equal(calls[0].headers['x-device-key'], 'devkey_secret_123456');
    assert.equal(batchGame.pid, 'pc:steam_1091500');
    assert.equal(batchGame.fonte, 'Steam');
    assert.equal(batchGame.lojaId, '1091500');
    assert.equal(batchGame.status, 'Playing', 'status sobe em inglês, migrado do legado');
    assert.equal(batchGame.favorito, true);
    assert.equal(batchGame.segundosPlaynite, 7200);
    assert.equal(batchGame.sessoes.length, 1);
    assert.equal(batchGame.sessoes[0].inicio, '2026-11-21T15:30:00Z');
    assert.equal(batchGame.sessoes[0].segundos, 3600);

    assert.equal(calls[1].body.final, true);
    assert.equal(calls[1].body.info.gpu, 'RTX 4070');

    // 3. Second incremental push with zero changes: skips game batch, sends only heartbeat closing packet
    calls.length = 0;
    const ok2 = await mgr.pushNow({ full: false });
    assert.equal(ok2.ok, true);
    assert.equal(ok2.sentGames, 0);
    assert.equal(ok2.skipped, 1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.final, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('hub-sync: an empty library (not loaded yet at start-up) is never pushed and keeps the hashes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-empty-'));
  const calls = [];
  try {
    fs.writeFileSync(path.join(tmpDir, 'hub-hashes.json'), JSON.stringify({ 'pc:steam_1': 'abc' }));
    const mgr = createHubSyncManager({
      dataDir: tmpDir, autoImportPlaynite: false,
      getShelves: () => [], getSessions: () => [], getCfg: () => ({}),
      hardwareProbe: async () => ({}),
      httpClient: async (url, opts) => { calls.push(url); return { status: 200, text: '{"ok":true}' }; }
    });
    mgr.saveConfig({ hubUrl: 'https://hub.example.workers.dev', hubKey: 'devkey_empty_1' });
    const r = await mgr.pushNow({ origin: 'abertura' });
    assert.equal(r.ok, false);
    assert.equal(r.skipped, true);
    assert.equal(calls.length, 0, 'nothing reaches the Hub');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmpDir, 'hub-hashes.json'), 'utf8')), { 'pc:steam_1': 'abc' });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('hub-sync: offline (test environment) never reaches the network, even with a real-looking key in the config', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-offline-'));
  const calls = [];
  try {
    fs.writeFileSync(path.join(tmpDir, 'hub-config.json'), JSON.stringify({ hubUrl: 'https://hub.example.workers.dev', hubKey: 'copied_real_key_123', hubEnabled: true }));
    const mgr = createHubSyncManager({
      dataDir: tmpDir, autoImportPlaynite: false, offline: true,
      getShelves: () => [{ id: 'pc', name: 'Steam', games: [{ id: 'pc:steam_1', title: 'Jogo', source: 'steam', installed: true }] }],
      getSessions: () => [], getCfg: () => ({}), hardwareProbe: async () => ({}),
      httpClient: async url => { calls.push(url); return { status: 200, text: '{"ok":true}' }; }
    });
    const r = await mgr.pushNow({ full: true, origin: 'abertura' });
    assert.equal(r.ok, false);
    assert.equal(calls.length, 0, 'the real http client is never called');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('hub-sync: mirrors Ludusavi mapping.yaml folders and Memory Card snapshots additively via WebDAV PUT', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-dav-'));
  const ludusaviDir = path.join(tmpDir, 'ludusavi');
  const gameSaveDir = path.join(ludusaviDir, 'Hades II');
  const mcVaultDir = path.join(tmpDir, 'save-vault');
  const mcGameDir = path.join(mcVaultDir, 'ps2_god_of_war');
  const putRequests = [];

  try {
    fs.mkdirSync(gameSaveDir, { recursive: true });
    fs.writeFileSync(path.join(gameSaveDir, 'mapping.yaml'), 'name: Hades II\n', 'utf8');
    fs.writeFileSync(path.join(gameSaveDir, 'Profile1.sav'), 'SAVE_DATA_123', 'utf8');

    // Folder WITHOUT mapping.yaml must be ignored
    const strayDir = path.join(ludusaviDir, 'NotAGame');
    fs.mkdirSync(strayDir, { recursive: true });
    fs.writeFileSync(path.join(strayDir, 'random.txt'), 'ignore', 'utf8');

    // Memory Card snapshot
    fs.mkdirSync(mcGameDir, { recursive: true });
    fs.writeFileSync(path.join(mcVaultDir, 'registry.json'), JSON.stringify({
      entries: { 'ps2:god_of_war': { id: 'ps2:god_of_war', title: 'God of War II' } }
    }), 'utf8');
    fs.writeFileSync(path.join(mcGameDir, 'slot-1.zip'), 'PK_DUMMY_ZIP', 'utf8');

    const mgr = createHubSyncManager({
      dataDir: tmpDir,
      autoImportPlaynite: false,
      httpClient: async (url, opts) => {
        putRequests.push({ url, method: opts.method, headers: opts.headers, size: opts.bodyBuffer.length });
        return { status: 201, text: 'Created' };
      }
    });

    mgr.saveConfig({
      hubUrl: 'https://hub.example.workers.dev',
      hubKey: 'devkey_dav_999',
      savesFolder: ludusaviDir,
      mirrorMemoryCard: true
    });

    const r1 = await mgr.mirrorSavesNow();
    assert.equal(r1.ok, true);
    assert.equal(r1.sent, 3); // mapping.yaml + Profile1.sav + _MemoryCard/God of War II/slot-1.zip
    assert.ok(putRequests.some(r => r.url.endsWith('/dav/Hades%20II/Profile1.sav')));
    assert.ok(putRequests.some(r => r.url.endsWith('/dav/_MemoryCard/God%20of%20War%20II/slot-1.zip')));
    assert.ok(!putRequests.some(r => r.url.includes('NotAGame')));
    assert.equal(putRequests[0].headers['X-Cofre-Origem'], 'playnite');
    assert.ok(Number(putRequests[0].headers['X-OC-Mtime']) > 0);

    // Second run with no file changes -> 0 uploads!
    putRequests.length = 0;
    const r2 = await mgr.mirrorSavesNow();
    assert.equal(r2.ok, true);
    assert.equal(r2.sent, 0);
    assert.equal(putRequests.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// Note: adjust expected count in test 3 (mapping.yaml + Profile1.sav + slot-1.zip = 3 files)
test('repack-hub: parses FitGirl & SkidRow HTML (zero external deps) and integrates with qBittorrent Web UI', async () => {
  const fitgirlHtml = `
    <article id="post-82670" class="post category-lossless-repack">
      <header class="entry-header">
        <span class="cat-links"><a href="/cat/lossless-repack/">Lossless Repack</a></span>
        <h1 class="entry-title"><a href="https://fitgirl-repacks.site/007-first-light/">007 First Light – v1.02 + Bonus</a></h1>
        <time datetime="2026-10-18T23:26:24+03:00">18/10/2026</time>
      </header>
      <div class="entry-content">
        <p><img class="alignleft" width="150" src="https://fitgirl-repacks.site/wp-content/uploads/007.jpg">
        #4921<br>
        Genres/Tags: Action, Stealth, Third-person<br>
        Companies: IO Interactive<br>
        Languages: RUS/ENG/MULTI12<br>
        Original Size: 68.4 GB<br>
        Repack Size: from 39.2 GB</p>
        <h3>Download Mirrors (Torrent)</h3>
        <ul>
          <li><a href="https://1337x.to/torrent/6240001/007-First-Light/">1337x</a> | [<a href="magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&amp;dn=007+First+Light">magnet</a>]</li>
        </ul>
        <h3>Screenshots (Click to enlarge)</h3>
        <p><a href="https://fitgirl-repacks.site/shots/s1.jpg"><img src="https://fitgirl-repacks.site/shots/s1_thumb.jpg"></a></p>
      </div>
    </article>
  `;

  const skidrowHtml = `
    <div class="post class="post-643812 type-post">
      <h2><a href="https://www.skidrowreloaded.com/metal-eden-v1-2-p2p/">METAL EDEN v1.2-P2P</a></h2>
      <div class="meta">Posted October 17, 2026 in <a href="/pc/">PC GAMES</a>, <a href="#comments">4 Comments</a></div>
      <div class="post-excerpt">
        <p><a href="/metal-eden/"><img src="https://www.skidrowreloaded.com/wp-content/uploads/metaleden.png"></a></p>
        <p>METAL EDEN is an adrenaline-fueled sci-fi FPS exploring a monolithic cybernetic orbital city.</p>
      </div>
    </div>
  `;

  const fgList = parseFitGirlList(fitgirlHtml);
  assert.equal(fgList.length, 1);
  assert.equal(fgList[0].title, '007 First Light – v1.02 + Bonus');
  assert.equal(fgList[0].repackSize, 'from 39.2 GB');
  assert.equal(fgList[0].originalSize, '68.4 GB');
  assert.equal(fgList[0].companies, 'IO Interactive');
  assert.equal(fgList[0].lossless, true);
  assert.equal(fgList[0].infoHash, '0123456789ABCDEF0123456789ABCDEF01234567');
  assert.equal(fgList[0].torrentPage, 'https://1337x.to/torrent/6240001/007-First-Light/');

  const fgPost = parseFitGirlPost(fitgirlHtml, 'https://fitgirl-repacks.site/007-first-light/');
  assert.equal(fgPost.screenshots.length, 1);

  const srList = parseSkidrowList(skidrowHtml);
  assert.equal(srList.length, 1);
  assert.equal(srList[0].title, 'METAL EDEN v1.2-P2P');
  assert.equal(srList[0].numericId, 643812);
  assert.deepEqual(srList[0].categories, ['PC GAMES']);
  assert.ok(srList[0].summary.includes('adrenaline-fueled sci-fi FPS'));

  // Test RepackHub manager + mock qBittorrent Web UI server
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-repack-'));
  let addedMagnets = [];

  const qbtServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      if (req.url === '/api/v2/auth/login') {
        res.writeHead(200, { 'Set-Cookie': 'SID=testsession123; Path=/' });
        res.end('Ok.');
      } else if (req.url === '/api/v2/app/version') {
        res.writeHead(200);
        res.end('v5.0.2');
      } else if (req.url === '/api/v2/app/webapiVersion') {
        res.writeHead(200);
        res.end('2.11.2');
      } else if (req.url === '/api/v2/torrents/add') {
        addedMagnets.push({ cookie: req.headers.cookie, body });
        res.writeHead(200);
        res.end('Ok.');
      } else {
        res.writeHead(404);
        res.end();
      }
    });
  });

  await new Promise(resolve => qbtServer.listen(0, '127.0.0.1', resolve));
  const qbtPort = qbtServer.address().port;

  try {
    const mgr = createRepackHubManager({
      dataDir: tmpDir,
      autoSeedPlaynite: false,
      fetcher: async url => ({
        status: 200,
        html: url.includes('skidrow') ? skidrowHtml : fitgirlHtml,
        finalUrl: url
      })
    });

    const feed = await mgr.getFeed({ source: 'all', force: true });
    assert.equal(feed.ok, true);
    assert.equal(feed.counts.fitgirl, 1);
    assert.equal(feed.counts.skidrow, 1);
    assert.equal(feed.items.length, 2);

    mgr.saveConfig({
      qbtEnabled: true,
      qbtUrl: `http://127.0.0.1:${qbtPort}`,
      qbtUsername: 'admin',
      qbtPassword: 'secret'
    });

    const qbtCheck = await mgr.testQbt();
    assert.equal(qbtCheck.ok, true);
    assert.ok(qbtCheck.message.includes('v5.0.2'));

    const dl = await mgr.startMagnet({ magnet: fgList[0].magnet });
    assert.equal(dl.ok, true);
    assert.equal(dl.via, 'qbittorrent');
    assert.equal(addedMagnets.length, 1);
    assert.ok(addedMagnets[0].cookie.includes('SID=testsession123'));
  } finally {
    qbtServer.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
