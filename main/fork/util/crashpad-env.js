'use strict';
// [FORK] Programs opened by Orbitals must not join its crash handler. Chromium leaves the name of the handler's pipe in this
// process's environment (CHROME_CRASHPAD_PIPE_NAME) for its own GPU and screen processes. Another Electron app that
// inherits it (YouTube Music) connects its processes to OUR crashpad-handler, which then outlives Orbitals and keeps
// "Orbitals Game.exe" in use: the update could not replace the exe (25/12/2026, 1.39.1 -> 1.40.0-nightling.1).
// The variable stays in this process, or the crashes of our own screens would stop being recorded. Only what Node starts
// loses it: spawn, execFile, exec and fork all go through ChildProcess.prototype.spawn. The *Sync calls and
// shell.openExternal don't; for those the update helper ends the leftover handler (auto-updater.js).
const PIPE_VAR = 'CHROME_CRASHPAD_PIPE_NAME';
const PIPE_PAIR = new RegExp(`^${PIPE_VAR}=`, 'i');
const DONE = Symbol.for('orbitals.crashpadEnv');

function withoutPipe(envPairs) {
  return Array.isArray(envPairs) ? envPairs.filter(p => !PIPE_PAIR.test(String(p))) : envPairs;
}

function install(ChildProcess = require('child_process').ChildProcess) {
  const proto = ChildProcess && ChildProcess.prototype;
  if (!proto || typeof proto.spawn !== 'function' || proto[DONE]) return false;
  const original = proto.spawn;
  proto.spawn = function spawnWithoutCrashpad(options) {
    return original.call(this, options && options.envPairs ? { ...options, envPairs: withoutPipe(options.envPairs) } : options);
  };
  Object.defineProperty(proto, DONE, { value: true });
  return true;
}

module.exports = { install, withoutPipe, PIPE_VAR };
