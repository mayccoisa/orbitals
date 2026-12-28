'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { findGameAudioSession } = require('../../renderer/fork/guide/game-audio');

test('game-audio: encontra sessão do jogo por PID, emulador, título ou fallback ativo', () => {
  const sessions = [
    { pid: 100, name: 'Orbitals Game', volume: 80, active: true },
    { pid: 200, name: 'Ryujinx', volume: 70, active: true },
    { pid: 300, name: 'chrome', volume: 50, active: false }
  ];

  // Fora de jogo nunca retorna nada
  assert.equal(findGameAudioSession(sessions, { inGame: false, gamePid: 200 }), null);

  // Por PID exato
  assert.equal(findGameAudioSession(sessions, { inGame: true, gamePid: 200 }).pid, 200);

  // Por nome do emulador
  assert.equal(findGameAudioSession(sessions, { inGame: true, emuName: 'Ryujinx' }).pid, 200);

  // Fallback: único app ativo fora o Orbitals
  assert.equal(findGameAudioSession(sessions, { inGame: true, title: 'Super Mario Party Jamboree' }).pid, 200);

  // Com dois apps ativos e sem match de nome/PID, não chuta errado
  const twoActive = [
    { pid: 100, name: 'Orbitals Game', volume: 80, active: true },
    { pid: 200, name: 'Discord', volume: 70, active: true },
    { pid: 300, name: 'Spotify', volume: 50, active: true }
  ];
  assert.equal(findGameAudioSession(twoActive, { inGame: true, title: 'Hades II' }), null);
});
