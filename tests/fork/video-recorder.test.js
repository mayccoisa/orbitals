'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const {
  createVideoRecorder,
  buildFfmpegArgs,
  buildReplayBufferArgs,
  buildAccelerator,
  buildRecordAccelerator,
  buildReplayAccelerator,
  ENCODER_ORDER,
  CAPTURE_SOURCES
} = require(path.join(ROOT, 'main/fork/video-recorder.js'));

describe('video-recorder: buildFfmpegArgs (encoder × source)', () => {
  for (const encoder of ENCODER_ORDER) {
    for (const source of CAPTURE_SOURCES) {
      it(`builds valid args for ${encoder} × ${source}`, () => {
        const args = buildFfmpegArgs({ outputPath: 'C:\\caps\\game.mp4', fps: 60, encoder, source });
        assert.equal(args[0], '-y');
        assert.equal(args[args.length - 1], 'C:\\caps\\game.mp4');
        assert.ok(args.includes('-movflags') && args.includes('+faststart'));

        if (source === 'ddagrab') {
          const fcIdx = args.indexOf('-filter_complex');
          assert.ok(fcIdx >= 0, 'ddagrab must use -filter_complex');
          assert.equal(
            args[fcIdx + 1],
            'ddagrab=output_idx=0:framerate=60:draw_mouse=0,hwdownload,format=bgra',
            'ddagrab must include hwdownload,format=bgra (never zero-copy)'
          );
          assert.ok(!args.includes('gdigrab'));
        } else {
          assert.ok(args.includes('-f') && args.includes('gdigrab'));
          assert.ok(args.includes('-framerate') && args.includes('60'));
          assert.ok(args.includes('-i') && args.includes('desktop'));
        }

        const cvIdx = args.indexOf('-c:v');
        assert.ok(cvIdx >= 0);
        assert.equal(args[cvIdx + 1], encoder);
        assert.ok(args.includes('-pix_fmt') && args.includes('yuv420p'));

        if (encoder === 'h264_amf') {
          const joined = args.join(' ');
          assert.ok(
            joined.includes('-c:v h264_amf -usage transcoding -quality speed -rc cqp -qp_i 22 -qp_p 24 -pix_fmt yuv420p'),
            `unexpected h264_amf args: ${joined}`
          );
        }
      });
    }
  }
});

describe('video-recorder: buildReplayBufferArgs (encoder × source)', () => {
  for (const encoder of ENCODER_ORDER) {
    for (const source of CAPTURE_SOURCES) {
      it(`builds valid replay segment args for ${encoder} × ${source}`, () => {
        const dir = path.join(os.tmpdir(), 'orb-rep-test');
        const args = buildReplayBufferArgs({ dir, fps: 30, encoder, source, segmentSec: 5, wrap: 8 });
        assert.equal(args[0], '-y');
        assert.ok(args.includes('-c:v') && args.includes(encoder));
        assert.ok(args.includes('-pix_fmt') && args.includes('yuv420p'));

        const gIdx = args.indexOf('-g');
        assert.ok(gIdx >= 0, `${encoder} replay buffer must set -g <fps>`);
        assert.equal(args[gIdx + 1], '30');

        assert.ok(args.includes('-f') && args.includes('segment'));
        assert.ok(args.includes('-segment_format') && args.includes('mpegts'));
        assert.equal(args[args.length - 1], path.join(dir, 'seg_%03d.ts'));

        if (source === 'ddagrab') {
          const fcIdx = args.indexOf('-filter_complex');
          assert.ok(fcIdx >= 0);
          assert.equal(args[fcIdx + 1], 'ddagrab=output_idx=0:framerate=30:draw_mouse=0,hwdownload,format=bgra');
        } else {
          assert.ok(args.includes('gdigrab'));
        }

        if (encoder === 'h264_amf') {
          const joined = args.join(' ');
          assert.ok(
            joined.includes('-c:v h264_amf -usage transcoding -quality speed -rc cqp -qp_i 22 -qp_p 24 -g 30 -pix_fmt yuv420p'),
            `unexpected h264_amf replay args: ${joined}`
          );
        }
      });
    }
  }
});

describe('video-recorder: captura de áudio WASAPI (gravação normal e buffer 30s)', () => {
  const fakeAudio = { pipePath: '\\\\.\\pipe\\orbitals-wasapi-test', sampleRate: 48000, channels: 2 };

  for (const source of CAPTURE_SOURCES) {
    it(`inclui entrada s16le e encoder AAC na gravação normal (${source})`, () => {
      const args = buildFfmpegArgs({ outputPath: 'C:\\caps\\game.mp4', fps: 60, encoder: 'h264_nvenc', source, audio: fakeAudio });
      assert.ok(args.includes('-f') && args.includes('s16le'));
      assert.ok(args.includes(fakeAudio.pipePath));
      assert.ok(args.includes('-c:a') && args.includes('aac'));
      assert.ok(args.includes('-b:a') && args.includes('192k'));
      if (source === 'ddagrab') {
        assert.ok(args.includes('-map') && args.includes('[v]') && args.includes('0:a'));
        assert.ok(args.some(a => a.includes('format=bgra[v]')));
      } else {
        assert.ok(args.includes('-map') && args.includes('0:v') && args.includes('1:a'));
      }
    });

    it(`inclui entrada s16le e encoder AAC no buffer de 30s (${source})`, () => {
      const dir = path.join(os.tmpdir(), 'orb-rep-audio');
      const args = buildReplayBufferArgs({ dir, fps: 30, encoder: 'h264_nvenc', source, segmentSec: 5, wrap: 8, audio: fakeAudio });
      assert.ok(args.includes('-f') && args.includes('s16le'));
      assert.ok(args.includes(fakeAudio.pipePath));
      assert.ok(args.includes('-c:a') && args.includes('aac'));
      assert.ok(args.includes('-segment_format') && args.includes('mpegts'));
      if (source === 'ddagrab') {
        assert.ok(args.includes('-map') && args.includes('[v]') && args.includes('0:a'));
      } else {
        assert.ok(args.includes('-map') && args.includes('0:v') && args.includes('1:a'));
      }
    });
  }
});

describe('video-recorder: buildAccelerator & global hotkeys', () => {
  it('builds default record (Ctrl+Shift+F11) and replay (Ctrl+Shift+F10) accelerators', () => {
    assert.equal(buildRecordAccelerator({}), 'CommandOrControl+Shift+F11');
    assert.equal(buildReplayAccelerator({}), 'CommandOrControl+Shift+F10');
  });

  it('supports modifiers, key range F1–F24/A–Z/0–9, disabling, and rejects invalid keys', () => {
    assert.equal(buildAccelerator({ enabled: false, ctrl: true, shift: true, key: 'F11' }), '');
    assert.equal(buildAccelerator({ enabled: true, ctrl: true, alt: true, shift: false, key: 'r' }), 'CommandOrControl+Alt+R');
    assert.equal(buildAccelerator({ enabled: true, ctrl: false, alt: false, shift: true, key: 'f24' }), 'Shift+F24');
    assert.equal(buildAccelerator({ enabled: true, ctrl: true, key: '9' }), 'CommandOrControl+9');
    assert.equal(buildAccelerator({ enabled: true, ctrl: true, key: 'F25' }), '');
    assert.equal(buildAccelerator({ enabled: true, ctrl: true, key: 'Space' }), '');
    assert.equal(buildAccelerator({ enabled: true, ctrl: true, key: '' }), '');
  });

  it('registers, logs taken hotkeys, re-applies on saveConfig, and unregisters on dispose', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-vrec-hk-'));
    const logs = [];
    const registered = new Map();
    const unregistered = [];
    const fakeShortcut = {
      register(acc, fn) {
        if (acc === 'CommandOrControl+Shift+F10') return false; // simula atalho ocupado
        registered.set(acc, fn);
        return true;
      },
      unregister(acc) {
        unregistered.push(acc);
        registered.delete(acc);
      }
    };
    try {
      const rec = createVideoRecorder({ dataDir: dir, log: (...a) => logs.push(a.join(' ')) });
      let recCalled = 0;
      let repCalled = 0;
      const res = rec.applyHotkeys(fakeShortcut, {
        onToggleRecord: () => { recCalled++; },
        onSaveReplayClip: () => { repCalled++; }
      });
      assert.equal(res.recordOk, true);
      assert.equal(res.replayOk, false);
      assert.ok(registered.has('CommandOrControl+Shift+F11'));
      assert.ok(logs.some(l => l.includes('already taken') && l.includes('F10')));

      // Dispara callback registrado
      registered.get('CommandOrControl+Shift+F11')();
      assert.equal(recCalled, 1);

      // Altera atalho via saveConfig -> desregistra antigo e registra novo
      await rec.saveConfig({ recordHotkeyKey: 'F9', replayHotkeyKey: 'F8' });
      assert.ok(unregistered.includes('CommandOrControl+Shift+F11'));
      assert.ok(registered.has('CommandOrControl+Shift+F9'));
      assert.ok(registered.has('CommandOrControl+Shift+F8'));

      registered.get('CommandOrControl+Shift+F8')();
      assert.equal(repCalled, 1);

      // Buffer desligado retorna aviso claro em saveReplayClip
      const clipRes = await rec.saveReplayClip({ gameName: 'TestGame' });
      assert.equal(clipRes.ok, false);
      assert.equal(clipRes.disabled, true);
      assert.match(clipRes.error, /desligado/i);

      // Dispose desregistra ambos
      rec.dispose();
      assert.equal(registered.size, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('persiste autoReplayEnabled e valida limites de autoReplayIntervalMinutes (5..240)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-vrec-autorep-'));
    try {
      const rec = createVideoRecorder({ dataDir: dir, startAudioCapture: async () => null });
      assert.equal(rec.getConfig().autoReplayEnabled, false);
      assert.equal(rec.getConfig().autoReplayIntervalMinutes, 30);

      await rec.saveConfig({ autoReplayEnabled: true, autoReplayIntervalMinutes: 15 });
      assert.equal(rec.getConfig().autoReplayEnabled, true);
      assert.equal(rec.getConfig().autoReplayIntervalMinutes, 15);
      assert.equal(rec.getState().autoReplayEnabled, true);
      assert.equal(rec.getState().autoReplayIntervalMinutes, 15);

      // Valores fora do limite (5..240) são ignorados
      await rec.saveConfig({ autoReplayIntervalMinutes: 2 });
      assert.equal(rec.getConfig().autoReplayIntervalMinutes, 15);
      rec.dispose();

      // Reabre e confirma persistência
      const rec2 = createVideoRecorder({ dataDir: dir, startAudioCapture: async () => null });
      assert.equal(rec2.getConfig().autoReplayEnabled, true);
      assert.equal(rec2.getConfig().autoReplayIntervalMinutes, 15);
      rec2.dispose();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
