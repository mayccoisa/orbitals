'use strict';
// [FORK] Tests for docs/MUSICA-BIBLIOTECA-PLAN.md (D1-D4):
// - Rich Pear search parsing (tracks + playlists)
// - Playlist URL/ID allowlist validation (ipc-security)
// - Music Hub playlist save/remove persistence + recommendations cache
// - UI YouTube Music subtabs, moods, OSK and sticky player bar
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const {
  parseYtPlaylistInput,
  normalizePearSearchRich,
  createYtMusicLocalClient
} = require(path.join(ROOT, 'main/fork/ytmusic-local.js'));
const { createMusicHubManager } = require(path.join(ROOT, 'main/fork/music-hub.js'));

test('D2: parseYtPlaylistInput accepts valid YouTube Music / YouTube playlist URLs & IDs and rejects invalid ones', () => {
  assert.deepEqual(
    parseYtPlaylistInput('https://music.youtube.com/playlist?list=PL1234567890abcdef'),
    { playlistId: 'PL1234567890abcdef', videoId: '' }
  );
  assert.deepEqual(
    parseYtPlaylistInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDCLAK5uy_abc123456'),
    { playlistId: 'RDCLAK5uy_abc123456', videoId: 'dQw4w9WgXcQ' }
  );
  assert.deepEqual(parseYtPlaylistInput('PLabcdef123456'), { playlistId: 'PLabcdef123456' });
  assert.equal(parseYtPlaylistInput('https://evil.example/playlist?list=PL1234567890'), null);
  assert.equal(parseYtPlaylistInput('javascript:alert(1)'), null);
  assert.equal(parseYtPlaylistInput('not-a-playlist'), null);
});

test('D3: normalizePearSearchRich extracts both tracks and playlists from Pear search JSON', () => {
  const sample = {
    contents: [
      {
        musicResponsiveListItemRenderer: {
          playlistItemData: { videoId: 'abc12345678' },
          flexColumns: [
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Lumiere OST' }] } } },
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Lorien Testard • 3:42' }] } } }
          ],
          thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/cover1' }] } } }
        }
      },
      {
        musicTwoRowItemRenderer: {
          title: { runs: [{ text: 'Gaming Synthwave Mix' }] },
          subtitle: { runs: [{ text: 'YouTube Music' }] },
          navigationEndpoint: { browseEndpoint: { browseId: 'VLPL9876543210xyz' } },
          thumbnailRenderer: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' }] } } }
        }
      }
    ]
  };
  const res = normalizePearSearchRich(sample);
  assert.equal(res.tracks.length, 1);
  assert.equal(res.tracks[0].videoId, 'abc12345678');
  assert.equal(res.tracks[0].artist, 'Lorien Testard');
  assert.equal(res.playlists.length, 1);
  assert.equal(res.playlists[0].playlistId, 'PL9876543210xyz');
  assert.equal(res.playlists[0].title, 'Gaming Synthwave Mix');
});

test('D2 & D3: MusicHub saves/removes playlists persistently and caches recommendations', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-music-test-'));
  let searchCalls = 0;
  const fakeFetch = async url => {
    if (url.endsWith('/api/v1/song')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ videoId: 'trk1234567', title: 'Track 1', artist: 'Artist A', isPaused: false }) };
    }
    if (url.endsWith('/api/v1/queue')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ items: [] }) };
    }
    if (url.endsWith('/api/v1/search')) {
      searchCalls++;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          contents: [{
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: 'rec12345678' },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Focus Beat' }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Lofi Girl' }] } } }
              ]
            }
          }]
        })
      };
    }
    return { ok: false, status: 404, text: async () => '' };
  };

  try {
    const hub = createMusicHubManager({ dataDir: tmpDir, fetch: fakeFetch });
    const saved = await hub.ytLocalSavePlaylist({
      url: 'https://music.youtube.com/playlist?list=PLgaming123456',
      title: 'Trilhas para Jogar'
    });
    assert.equal(saved.ok, true);
    assert.equal(saved.playlists.length, 1);
    assert.equal(saved.playlists[0].title, 'Trilhas para Jogar');

    const ov = await hub.ytLocalOverview();
    assert.equal(ov.playlists.length, 1);
    assert.equal(ov.recent.length, 1);

    const rec1 = await hub.ytLocalRecommendations({ mood: 'focus' });
    const rec2 = await hub.ytLocalRecommendations({ mood: 'focus' });
    assert.equal(rec1.tracks.length, 1);
    assert.equal(rec2.tracks.length, 1);
    assert.equal(searchCalls, 1, 'recommendations for same mood should hit session cache');

    const rem = await hub.ytLocalRemovePlaylist('PLgaming123456');
    assert.equal(rem.playlists.length, 0);
    hub.dispose();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('D1 & D4: music-ui.js renders YouTube Music sub-tabs, mood chips, OSK and sticky player bar', () => {
  const src = fs.readFileSync(path.join(ROOT, 'renderer/fork/music/music-ui.js'), 'utf8');
  assert.ok(src.includes('fkm-ytm-shell') && src.includes('fkm-player-bar'), 'must render YTM shell and sticky player bar');
  assert.ok(src.includes('data-m-ytsub=') && src.includes('data-m-yt-mood='), 'must render sub-tabs and mood chips');
  assert.ok(src.includes('data-m-osk=') && src.includes('fkm-osk-grid'), 'must render OSK in search tab');
  assert.ok(src.includes('Ouvir de novo') && src.includes('Minhas playlists'), 'must render YouTube Music library sections');
});
