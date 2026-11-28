'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const {
  createDiscordHubManager,
  encodeIpcFrame,
  decodeIpcFrames,
  getIpcPipePath,
  buildPresenceActivity,
  isAllowedDiscordWebUrl,
  sanitizeWebBounds,
  OP_HANDSHAKE,
  OP_FRAME,
  OP_PING,
  OP_PONG
} = require(path.join(ROOT, 'main/fork/discord-hub.js'));

describe('Discord Local IPC & Rich Presence (discord-hub.js)', () => {
  it('encodes and decodes binary IPC frames cleanly including chunked payloads', () => {
    const f1 = encodeIpcFrame(OP_HANDSHAKE, { v: 1, client_id: '123456789012345678' });
    const f2 = encodeIpcFrame(OP_FRAME, { cmd: 'SET_ACTIVITY', args: { pid: 42 } });
    const combined = Buffer.concat([f1, f2]);
    // Split in the middle of frame 2
    const partA = combined.slice(0, f1.length + 5);
    const partB = combined.slice(f1.length + 5);

    const r1 = decodeIpcFrames(partA);
    assert.equal(r1.frames.length, 1);
    assert.equal(r1.frames[0].op, OP_HANDSHAKE);
    assert.equal(r1.frames[0].data.client_id, '123456789012345678');

    const r2 = decodeIpcFrames(Buffer.concat([r1.rest, partB]));
    assert.equal(r2.frames.length, 1);
    assert.equal(r2.frames[0].op, OP_FRAME);
    assert.equal(r2.frames[0].data.cmd, 'SET_ACTIVITY');
    assert.equal(r2.rest.length, 0);
  });

  it('builds Rich Presence activity for active game and Orbitals menu', () => {
    const inGame = buildPresenceActivity({
      game: { title: 'Super Mario Odyssey', platform: 'Nintendo Switch', startedAt: 1700000000000 },
      config: { enabled: true, showInMenu: true, showElapsed: true }
    });
    assert.equal(inGame.details, 'Super Mario Odyssey');
    assert.equal(inGame.state, 'Jogando · Nintendo Switch');
    assert.equal(inGame.timestamps.start, 1700000000);

    const inMenu = buildPresenceActivity({
      game: null,
      config: { enabled: true, showInMenu: true, showElapsed: true },
      menuStartedAt: 1700001000000,
      gamesCount: 954
    });
    assert.equal(inMenu.details, 'No Orbitals Game');
    assert.equal(inMenu.state, 'Navegando na biblioteca · 954 jogos');

    const hiddenInMenu = buildPresenceActivity({
      game: null,
      config: { enabled: true, showInMenu: false, showElapsed: true }
    });
    assert.equal(hiddenInMenu, null);
  });

  it('generates Windows named pipe paths for discord-ipc-0..9', () => {
    assert.equal(getIpcPipePath(0, 'win32'), '\\\\.\\pipe\\discord-ipc-0');
    assert.equal(getIpcPipePath(3, 'win32'), '\\\\.\\pipe\\discord-ipc-3');
  });

  it('handshakes, handles READY/PING, updates activity on game start/end, and validates Client ID', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-discord-test-'));
    const sent = [];

    class FakeSocket extends EventEmitter {
      constructor() { super(); this.destroyed = false; }
      write(buf) {
        const { frames } = decodeIpcFrames(buf);
        sent.push(...frames);
      }
      destroy() { this.destroyed = true; }
    }

    let activeSock = null;
    const mgr = createDiscordHubManager({
      dataDir: dir,
      pid: 999,
      connect: pipePath => {
        const s = new FakeSocket();
        if (pipePath.endsWith('discord-ipc-0')) {
          activeSock = s;
          setImmediate(() => s.emit('connect'));
        } else {
          setImmediate(() => s.emit('error', new Error('ENOENT')));
        }
        return s;
      }
    });

    try {
      await assert.rejects(() => mgr.setConfig({ clientId: 'not-a-number' }), /inválido/);
      await mgr.setConfig({ clientId: '123456789012345678', enabled: true });

      // Wait briefly for connect + handshake
      await new Promise(r => setTimeout(r, 30));
      assert.ok(activeSock, 'connected to discord-ipc-0');
      assert.equal(sent[0].op, OP_HANDSHAKE);
      assert.equal(sent[0].data.client_id, '123456789012345678');

      // Simulate Discord READY event
      activeSock.emit('data', encodeIpcFrame(OP_FRAME, {
        cmd: 'DISPATCH',
        evt: 'READY',
        data: { user: { id: '42', username: 'maycon', global_name: 'Maykcoisa' } }
      }));

      assert.equal(mgr.getState().connected, true);
      assert.equal(mgr.getState().user.globalName, 'Maykcoisa');
      assert.ok(sent.some(f => f.op === OP_FRAME && f.data.cmd === 'SET_ACTIVITY' && f.data.args.activity.details === 'No Orbitals Game'));

      // Simulate PING -> expects PONG
      activeSock.emit('data', encodeIpcFrame(OP_PING, { nonce: 'p1' }));
      assert.ok(sent.some(f => f.op === OP_PONG));

      // Game start & end update Rich Presence
      mgr.onGameStart({ id: 'sw:smo', title: 'Super Mario Odyssey', platform: 'Nintendo Switch' });
      assert.ok(sent.some(f => f.op === OP_FRAME && f.data.cmd === 'SET_ACTIVITY' && f.data.args.activity.details === 'Super Mario Odyssey'));

      mgr.onGameEnd();
      const lastAct = [...sent].reverse().find(f => f.op === OP_FRAME && f.data.cmd === 'SET_ACTIVITY');
      assert.equal(lastAct.data.args.activity.details, 'No Orbitals Game');
    } finally {
      mgr.dispose();
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  });

  it('validates Discord Web URLs, clamps bounds, and manages WebContentsView lifecycle', () => {
    assert.equal(isAllowedDiscordWebUrl('https://discord.com/app'), true);
    assert.equal(isAllowedDiscordWebUrl('https://ptb.discord.com/channels/@me'), true);
    assert.equal(isAllowedDiscordWebUrl('http://discord.com/app'), false);
    assert.equal(isAllowedDiscordWebUrl('https://evil.example.com/'), false);
    assert.deepEqual(sanitizeWebBounds({ x: -5, y: 20.4, width: 99999, height: 600 }), { x: 0, y: 20, width: 4096, height: 600 });

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-discord-web-'));
    let destroyed = false;
    let visible = false;
    let lastBounds = null;
    const fakeWin = {
      contentView: {
        views: [],
        addChildView(v) { this.views.push(v); },
        removeChildView(v) { this.views = this.views.filter(x => x !== v); }
      }
    };
    class FakeView {
      constructor() {
        this.webContents = {
          isDestroyed: () => destroyed,
          setUserAgent: () => {},
          setWindowOpenHandler: () => {},
          on: () => {},
          loadURL: async () => {},
          reload: () => {},
          close: () => { destroyed = true; }
        };
      }
      setBounds(b) { lastBounds = b; }
      setVisible(v) { visible = v; }
    }

    const mgr = createDiscordHubManager({ dataDir: dir, getWin: () => fakeWin, WebContentsView: FakeView });
    try {
      assert.equal(mgr.getState().webRunning, false);
      mgr.webShow({ x: 40, y: 90, width: 1200, height: 700 });
      assert.equal(visible, true);
      assert.deepEqual(lastBounds, { x: 40, y: 90, width: 1200, height: 700 });
      assert.equal(mgr.getState().webRunning, true);
      mgr.webHide();
      assert.equal(visible, false);
      assert.equal(mgr.getState().webRunning, true);
      mgr.webDestroy();
      assert.equal(destroyed, true);
      assert.equal(mgr.getState().webRunning, false);
    } finally {
      mgr.dispose();
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  });
});
