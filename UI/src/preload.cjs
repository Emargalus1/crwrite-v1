'use strict';

const {contextBridge, ipcRenderer} = require('electron');
const channels = require('./Main/RendererChannels.cjs');

function requireChannel(allowed, channel) {
    if (!allowed.has(channel)) throw new Error('Unsupported renderer IPC channel');
}

contextBridge.exposeInMainWorld('crwrite', {
    send(channel, ...args) {
        requireChannel(channels.send, channel);
        ipcRenderer.send(channel, ...args);
    },
    sendSync(channel, ...args) {
        requireChannel(channels.sendSync, channel);
        return ipcRenderer.sendSync(channel, ...args);
    },
    subscribe(channel, callback) {
        requireChannel(channels.receive, channel);
        const listener = (_event, ...args) => callback(...args);
        ipcRenderer.on(channel, listener);
        return () => { ipcRenderer.removeListener(channel, listener); };
    }
});
