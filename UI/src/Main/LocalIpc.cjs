'use strict';

function createLocalIpcRegistrar(ipcMain, getContents, entryUrl) {
    return (channel, listener) => {
        ipcMain.on(channel, (event, ...args) => {
            const contents = getContents();
            const frame = event.senderFrame;
            if (!contents || event.sender !== contents || !frame ||
                frame !== contents.mainFrame || frame.url.split('#', 1)[0] !== entryUrl) {
                return;
            }

            listener(event, ...args);
        });
    };
}

module.exports = {createLocalIpcRegistrar};
