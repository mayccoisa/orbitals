// [FORK] Conversão do relatório do padwatch para a ordem padrão da Gamepad API.
'use strict';
const masks = [4096, 8192, 16384, 32768, 256, 512, 0, 0, 32, 16, 64, 128, 1, 2, 4, 8, 1024];
function decode(line) {
  const [slot, bits, lt, rt, lx, ly, rx, ry, battery] = line.split(' ').map(Number);
  if (![slot, bits, lt, rt, lx, ly, rx, ry, battery].every(Number.isInteger) || slot < 0 || slot > 5)
    return null;
  const buttons = masks.map((mask, j) => ({
    value: j === 6 ? lt / 255 : j === 7 ? rt / 255 : Number(!!(bits & mask)),
  }));
  const axes = [lx, -ly, rx, -ry].map((v) => Math.max(-1, Math.min(1, v / 32767)));
  return { slot, buttons, axes, battery };
}
module.exports = { decode };
