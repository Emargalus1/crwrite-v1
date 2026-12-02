'use strict';

function normalizeEntryUrl(url) {
    const entry = url.split('#', 1)[0];
    if (!entry.startsWith('file:')) return entry;
    // Node and Chromium serialize the tilde in Windows short names differently.
    const localPath = entry.replace(/%7e/gi, '~');
    return localPath.replace(/^file:\/\/\/([a-z]):\//i,
        (_match, drive) => `file:///${drive.toUpperCase()}:/`);
}

function createLocalIpcRegistrar(ipcMain, getContents, entryUrl) {
    const expectedUrl = normalizeEntryUrl(entryUrl);
    return (channel, listener) => {
        ipcMain.on(channel, (event, ...args) => {
            const contents = getContents();
            const frame = event.senderFrame;
            if (!contents || event.sender !== contents || !frame ||
                frame !== contents.mainFrame || normalizeEntryUrl(frame.url) !== expectedUrl) {
                return;
            }

            listener(event, ...args);
        });
    };
}

module.exports = {createLocalIpcRegistrar};
