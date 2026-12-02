'use strict';

const assert = require('node:assert/strict');
const {app} = require('electron');
app.disableHardwareAcceleration();
app.requestSingleInstanceLock = () => true;
const deadline = setTimeout(() => { console.error('Main startup timed out'); app.exit(1); }, 30000);
if (process.env.CRWRITE_TEST_STARTUP_FAILURE === '1') {
    let windowCreated = false;
    let dashboardNavigated = false;
    app.on('browser-window-created', (_event, window) => {
        windowCreated = true;
        window.webContents.on('did-start-navigation', () => { dashboardNavigated = true; });
    });
    app.once('before-quit', event => {
        event.preventDefault();
        clearTimeout(deadline);
        try {
            assert.equal(windowCreated, true);
            assert.equal(global.mockStartupFailureInjected, true);
            assert.equal(dashboardNavigated, false);
            assert.equal(global.mockSettingsRequested, undefined);
            console.log('Backend initialization failure quit before dashboard navigation');
            app.exit(0);
        } catch (error) {
            console.error(error);
            app.exit(1);
        }
    });
} else {
    app.on('browser-window-created', (_event, window) => {
        assert.equal(global.mockBackendReady, undefined);
        window.webContents.once('did-finish-load', async () => {
            try {
                assert.equal(global.mockBackendReady, true);
                const labels = await window.webContents.executeJavaScript('document.querySelector("#App").textContent');
                assert.match(labels, /Guided Mode/);
                assert.equal(global.mockSettingsRequested, true);
                console.log('Mocked main startup waited for backend IPC and loaded isolated dashboard');
                await window.webContents.executeJavaScript(`
                    new Promise(resolve => {
                        const bridge = window.crwrite;
                        const unsubscribe = bridge.subscribe('Settings::GetSettingsResponse', () => {
                            unsubscribe();
                            resolve();
                        });
                        bridge.send('Settings::UpdateSettings', false, true, -1, false, true);
                        bridge.send('Settings::UpdateSettings', false, true, 300, false, true);
                        bridge.send('Settings::UpdateSettings', undefined, undefined, undefined, undefined, false);
                        // A subsequent request and response confirms delivery of the preceding IPC messages.
                        bridge.send('Settings::GetSettings');
                    })
                `);
                assert.deepEqual(global.mockSettingsUpdates, [
                    {maxFeedRate: 300, enableEditButton: true},
                    {maxFeedRate: undefined, enableEditButton: false}
                ]);
                console.log('Mocked backend received only the valid settings updates');
                app.exit(0);
            } catch (error) {
                console.error(error);
                app.exit(1);
            } finally {
                clearTimeout(deadline);
            }
        });
    });
}
require('../app/ci-mocked-startup.js');
