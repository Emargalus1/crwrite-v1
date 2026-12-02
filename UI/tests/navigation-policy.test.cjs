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

const {createLocalIpcRegistrar} = require('../src/Main/LocalIpc.cjs');

test('privileged IPC requires the active local main frame', () => {
    const entryUrl = 'file:///app/index.html';
    const mainFrame = {url: entryUrl};
    const contents = {mainFrame};
    let activeContents = contents;
    const handlers = new Map();
    const onLocalMessage = createLocalIpcRegistrar(
        {on: (channel, listener) => handlers.set(channel, listener)},
        () => activeContents,
        entryUrl
    );
    const calls = [];
    onLocalMessage('test', (...args) => calls.push(args));
    const receive = handlers.get('test');
    const localEvent = {sender: contents, senderFrame: mainFrame};

    receive({sender: {}, senderFrame: mainFrame});
    receive({sender: contents, senderFrame: {url: entryUrl}});
    receive({sender: contents, senderFrame: null});
    mainFrame.url = 'https://example.invalid/index.html';
    receive(localEvent);
    activeContents = null;
    mainFrame.url = entryUrl;
    receive(localEvent);
    assert.deepEqual(calls, []);

    activeContents = contents;
    mainFrame.url = entryUrl + '#dashboard';
    receive(localEvent, 'argument');
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], localEvent);
    assert.equal(calls[0][1], 'argument');
});

test('Windows drive casing and short-path tilde encoding does not change the trusted entry', () => {
    const mainFrame = {url: 'file:///c:/RUNNER~1/index.html#dashboard'};
    const contents = {mainFrame};
    let receive;
    let accepted = 0;
    createLocalIpcRegistrar({on: (_channel, cb) => { receive = cb; }},
        () => contents, 'file:///C:/RUNNER%7E1/index.html')('test', () => accepted++);
    const event = {sender: contents, senderFrame: mainFrame};
    receive(event);
    for (const url of ['file:///D:/CRWrite/index.html', 'file:///C:/CRWrite/other.html',
        'file:///C:/CRWrite/index.html?other', 'file://server/C:/RUNNER~1/index.html', 'file:///C:/RUNNER%257E1/index.html',
        'file:///C:/RUNNER~1/index.html?other']) {
        mainFrame.url = url;
        receive(event);
    }
    assert.equal(accepted, 1);
});
