'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {isValidSettingsUpdate} = require('../src/Main/API/SettingsValidation.cjs');

test('accepts complete and partial settings updates', () => {
    assert.equal(isValidSettingsUpdate(false, true, 300, false, true), true);
    assert.equal(isValidSettingsUpdate(undefined, undefined, undefined, true), true);
    assert.equal(isValidSettingsUpdate(false), true);
    assert.equal(isValidSettingsUpdate(null, undefined, 0xffffffff), true);
});

test('rejects empty updates, mistyped flags and values that cannot fit a uint32', () => {
    assert.equal(isValidSettingsUpdate(), false);
    assert.equal(isValidSettingsUpdate(true, false, 100, 'false'), false);
    for (const rate of [-1, 300.5, 0x100000000, Infinity, NaN, '300']) {
        assert.equal(isValidSettingsUpdate(true, true, rate), false);
    }
});
