'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {configureWindowTransparency} = require('../src/main/pet-surface');

for (const original of ['', 'OtherFeature,KeepThis']) {
  test('Windows per-pixel input preserves ' + (original ? 'existing disabled features' : 'clean startup'), () => {
    const flags = new Map([['disable-features', original], ['unrelated', 'unchanged']]);
    const writes = [];
    const commandLine = {
      getSwitchValue: k => flags.get(k) || '',
      appendSwitch(k, value) { writes.push(k); flags.set(k, value); },
    };
    configureWindowTransparency(commandLine);
    configureWindowTransparency(commandLine);
    assert.deepEqual(writes, ['disable-features']);
    assert.equal(flags.get('disable-features'), [original, 'RemoveRedirectionBitmap'].filter(Boolean).join(','));
    assert.equal(flags.get('unrelated'), 'unchanged');
  });
}
