'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {app, BrowserWindow, ipcMain} = require('electron');
const {createLocalIpcRegistrar} = require('../src/Main/LocalIpc.cjs');
const {restrictNavigation} = require('../src/Main/NavigationPolicy.cjs');

app.disableHardwareAcceleration();
const timeout = setTimeout(() => {
    console.error('Renderer smoke test timed out');
    app.exit(1);
}, 30_000);

async function smokeTest() {
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'crwrite-renderer-'));
    const entry = path.join(fixture, 'index.html');
    const source = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8');
    let window;

    try {
        fs.writeFileSync(entry, source.replace(
            '<div id="App"></div>',
            '<div id="App"></div><script>document.body.dataset.inlineRan = "yes";</script>'
        ));
        fs.cpSync(path.join(__dirname, '../app/Walkthrough'), path.join(fixture, 'Walkthrough'), {recursive: true});
        const preload = path.join(fixture, 'preload.cjs');
        fs.writeFileSync(preload, `
            const {contextBridge, ipcRenderer} = require('electron');
            function request(response, channel) {
                return new Promise(resolve => {
                    ipcRenderer.once(response, (_event, value) => resolve(value));
                    ipcRenderer.send(channel);
                });
            }
            contextBridge.exposeInMainWorld('smoke', {
                getSettings: () => request('Smoke::SettingsResponse', 'Smoke::Settings'),
                openFile: () => request('Smoke::FileResponse', 'Smoke::OpenFile'),
                report: result => ipcRenderer.send('Smoke::Result', result),
                reportError: message => ipcRenderer.send('Smoke::Error', message)
            });
        `);
        fs.writeFileSync(path.join(fixture, 'app.js'), `
            const image = new Image();
            image.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            document.querySelector('#App').append(image);
            Promise.all([
                image.decode(),
                window.smoke.getSettings(),
                window.smoke.openFile()
            ]).then(([, settings, file]) => window.smoke.report({
                inlineRan: document.body.dataset.inlineRan === 'yes',
                nodeAvailable: typeof require !== 'undefined',
                imageWidth: image.naturalWidth,
                walkthroughLoaded: typeof ShowDashboardWalkthrough === 'function',
                overflow: getComputedStyle(document.body).overflow,
                settings,
                file
            })).catch(error => window.smoke.reportError(String(error)));
        `);

        window = new BrowserWindow({
            show: false,
            webPreferences: {preload, contextIsolation: true, sandbox: true, nodeIntegration: false}
        });
        const contents = window.webContents;
        contents.on('console-message', ({level, message}) => {
            if (level === 'error') console.error('Renderer:', message);
        });
        contents.on('preload-error', (_event, _path, error) => {
            console.error('Fixture preload failed:', error.message);
        });
        ipcMain.on('Smoke::Settings', event => {
            console.log('Fixture IPC entry:', pathToFileURL(entry).href,
                'sender:', event.senderFrame?.url,
                'main frame:', event.senderFrame === contents.mainFrame);
        });
        restrictNavigation(contents);
        const register = createLocalIpcRegistrar(ipcMain, () => contents, pathToFileURL(entry).href);
        register('Smoke::Settings', event => event.reply('Smoke::SettingsResponse', {maxFeedRate: 123}));
        register('Smoke::OpenFile', event => event.reply('Smoke::FileResponse', 'mock-project.crproj'));

        const rendererResult = new Promise((resolve, reject) => {
            register('Smoke::Result', (_event, result) => resolve(result));
            register('Smoke::Error', (_event, message) => reject(new Error(message)));
        });
        const [, result] = await Promise.all([window.loadFile(entry), rendererResult]);
        assert.deepEqual(result, {
            inlineRan: false,
            nodeAvailable: false,
            imageWidth: 1,
            walkthroughLoaded: true,
            overflow: 'hidden',
            settings: {maxFeedRate: 123},
            file: 'mock-project.crproj'
        });
    } finally {
        if (window && !window.isDestroyed()) window.destroy();
        fs.rmSync(fixture, {recursive: true, force: true});
    }
}

app.whenReady().then(smokeTest).then(() => {
    clearTimeout(timeout);
    console.log('Electron fixture passed CSP, image, style, and mocked IPC checks');
    app.exit(0);
}, error => {
    clearTimeout(timeout);
    console.error(error);
    app.exit(1);
});
