'use strict';

const assert = require('node:assert/strict');
const {app} = require('electron');
app.disableHardwareAcceleration();
app.requestSingleInstanceLock = () => true;
const deadline = setTimeout(() => { console.error('Main startup timed out'); app.exit(1); }, 30000);
app.on('browser-window-created', (_event, window) => {
    assert.equal(global.mockBackendReady, undefined);
    window.webContents.once('did-finish-load', async () => {
        try {
            assert.equal(global.mockBackendReady, true);
            const labels = await window.webContents.executeJavaScript('document.querySelector("#App").textContent');
            assert.match(labels, /Guided Mode/);
            assert.equal(global.mockSettingsRequested, true);
            console.log('Mocked main startup waited for backend IPC and loaded isolated dashboard');
            app.exit(0);
        } catch (error) {
            console.error(error);
            app.exit(1);
        } finally {
            clearTimeout(deadline);
        }
    });
});
require('../app/ci-mocked-startup.js');
