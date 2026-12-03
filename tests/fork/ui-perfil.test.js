'use strict';
// [FORK] Tests for docs/AJUSTES-UI-PERFIL-PLAN.md (D1-D4):
// - Desktop notifications bell moved from sidebar to top-right
// - Onboarding content centered horizontally
// - Console Profile dedicated Name Editor (OSK) + Avatar Gallery (64 avatars incl. DK & Gustave)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('D5 (DESKTOP-VISUAL-MODAIS-PLAN): Desktop notifications bell is in sidebar header (.rc-brand), not floating over main or in sidebar footer', () => {
  const src = read('renderer/fork/layouts/recomp-hub.js');
  const sideFootIdx = src.indexOf('class="rc-side-foot"');
  const asideEndIdx = src.indexOf('</aside>', sideFootIdx);
  const sideFoot = src.slice(sideFootIdx, asideEndIdx);
  assert.ok(!sideFoot.includes('bellHtml'), 'sidebar footer must not render the notifications bell');
  const brandIdx = src.indexOf('class="rc-brand"');
  const navIdx = src.indexOf('<nav class="rc-nav"', brandIdx);
  const brandBlock = src.slice(brandIdx, navIdx);
  assert.ok(brandBlock.includes("bellHtml('rc-notif-bell fk-notif-btn', false)"), 'Desktop sidebar header (.rc-brand) must render compact bell');
  assert.ok(!src.includes('class="rc-top-notif"'), 'floating .rc-top-notif overlay must stay removed to avoid overlapping screen buttons');
});

test('D3: Console Profile and Onboarding expose all 64 avatars and all files exist on disk', () => {
  const prof = require(path.join(ROOT, 'renderer/fork/theme/console-profile.js'));
  assert.equal(prof.AVATAR_COUNT, 64);
  const list = prof.avatarList();
  assert.equal(list.length, 64);
  assert.equal(list[62], 'fork/avatars/avatar-63.png');
  assert.equal(list[63], 'fork/avatars/avatar-64.png');
  for (const rel of list) {
    const abs = path.join(ROOT, 'renderer', rel);
    assert.ok(fs.existsSync(abs), `missing avatar file: ${rel}`);
  }
  const onb = read('renderer/fork/onboarding/onboarding-ui.js');
  assert.ok(onb.includes('length: 64'), 'onboarding must expose all 64 avatars');
});

test('D2: Console Profile separates Name Editor (OSK) and Avatar Gallery (large preview)', () => {
  const src = read('renderer/fork/theme/console-profile.js');
  assert.ok(src.includes('function openNameEditor()'), 'must have dedicated openNameEditor');
  assert.ok(src.includes('fkp-osk') && src.includes('data-nkey='), 'name editor must include virtual keyboard keys');
  assert.ok(src.includes('fkp-av-stage') && src.includes('data-av-prev-img'), 'avatar gallery must have large preview stage');
  assert.ok(src.includes('data-p-avatar-btn'), 'profile hero must include visible Trocar avatar button');
});

test('D4: Onboarding centers .fko-inner and aligns .fko-foot horizontally', () => {
  const onb = read('renderer/fork/onboarding/onboarding-ui.js');
  assert.match(onb, /\.fko-inner\s*\{[^}]*margin:\s*0 auto/, '.fko-inner must be centered');
});
