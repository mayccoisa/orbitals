'use strict';
// [FORK] Liga o servidor do Stremio fora do processo principal: no Windows, criar esse processo segura quem chama por
// 1 a 2 s (o antivírus confere o programa antes), e a tela inteira parava junto.
const { workerData, parentPort } = require('worker_threads');
const { exe, args, options } = workerData;

const child = require('child_process').spawn(exe, args, options);
const end = message => { parentPort.postMessage(message); parentPort.close(); };
child.once('error', e => end({ error: e.message }));
child.once('exit', () => end({ exit: true }));
parentPort.on('message', () => child.kill()); // o único recado é desligar; se chegar antes, espera o processo existir
