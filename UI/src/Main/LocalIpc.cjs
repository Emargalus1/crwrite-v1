'use strict';

function normalizeEntryUrl(url) {
    return url.split('#', 1)[0].replace(/^file:\/\/\/([a-z]):\//i,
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
