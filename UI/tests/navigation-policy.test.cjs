'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {restrictNavigation} = require('../src/Main/NavigationPolicy.cjs');
test('privileged renderer blocks navigation, redirects, webviews and new windows', () => {
    const handlers = new Map();
    let open;
    restrictNavigation({on: (name, handler) => handlers.set(name, handler), setWindowOpenHandler: handler => {open = handler;}});
    for (const name of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview']) {
        let prevented = false;
        handlers.get(name)({preventDefault: () => {prevented = true;}});
        assert.equal(prevented, true, name);
    }
    assert.deepEqual(open({url:'https://example.invalid'}), {action:'deny'});
});
