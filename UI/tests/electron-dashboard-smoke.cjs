'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {app, BrowserWindow, ipcMain} = require('electron');
const {createLocalIpcRegistrar} = require('../src/Main/LocalIpc.cjs');
const {restrictNavigation} = require('../src/Main/NavigationPolicy.cjs');

app.disableHardwareAcceleration();
const timeout = setTimeout(() => {
    console.error('Dashboard did not finish loading within 30 seconds');
    app.exit(1);
}, 30_000);

async function checkDashboard() {
    const entry = path.join(__dirname, '../app/index.html');
    const window = new BrowserWindow({
        show: false,
        webPreferences: {
            preload: path.join(__dirname, '../app/preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
        }
    });
    const contents = window.webContents;
    contents.on('console-message', ({level, message}) => {
        if (level === 'error') console.error('Dashboard:', message);
    });
    restrictNavigation(contents);
    const register = createLocalIpcRegistrar(ipcMain, () => contents, pathToFileURL(entry).href);

    const startup = new Promise((resolve, reject) => {
        register('Settings::GetSettings', event => {
            event.reply('Settings::GetSettingsResponse', {enableEditButton: true});
            resolve();
        });
        register('Logs::LogString', (_event, message) => {
            if (typeof message === 'string' && message.startsWith('Renderer error at ')) {
                reject(new Error(message));
            }
        });
    });
    register('File::OpenFileDialog', event => event.reply('InvalidCRFile', 'mock-project.crproj', 'mock validation result'));
    register('GetPassedInFilePath', event => event.reply('ResponseGetPassedInFilePath', null));
    register('File::HasAdditionalContent', event => { event.returnValue = false; });
    register('GetPassedInJobs', event => event.reply('ResponseGetPassedInJobs', null));

    try {
        await Promise.all([window.loadFile(entry), startup]);
        const labels = await contents.executeJavaScript('document.querySelector("#App").textContent');
        for (const label of ['Quick Actions', 'Guided Mode', 'Manual Mode']) {
            assert.ok(labels.includes(label), `Dashboard panel missing: ${label}`);
        }
        assert.equal(await contents.executeJavaScript('typeof require'), 'undefined');
        const rejected = await contents.executeJavaScript(`
            ['send', 'sendSync', 'subscribe'].every(operation => {
                try { window.crwrite[operation]('Smoke::Unlisted', () => {}); return false; }
                catch (error) { return error.message.includes('Unsupported renderer IPC channel'); }
            })
        `);
        assert.equal(rejected, true);
        const dialogText = await contents.executeJavaScript(`
            (async () => {
                const waitFor = async (find, description) => {
                    for (let attempt = 0; attempt < 100; attempt++) {
                        const value = find();
                        if (value) return value;
                        await new Promise(resolve => setTimeout(resolve, 20));
                    }
                    throw new Error('Dashboard did not show ' + description);
                };
                const findButton = caption => Array.from(document.querySelectorAll('button'))
                    .find(button => button.textContent.trim() === caption);
                const open = await waitFor(() => findButton('Open'), 'the project button');
                const image = Array.from(document.images).find(image => image.src.endsWith('/CoastRunner.svg'));
                if (!image) throw new Error('Dashboard image is missing');
                await image.decode();
                const no = await waitFor(() => {
                    const button = findButton('NO');
                    if (button) return button;
                    open.click();
                }, 'the project selection dialog');
                no.click();
                return waitFor(() => [...document.querySelectorAll('[role="dialog"]')]
                    .find(dialog => dialog.textContent.includes('mock validation result'))?.textContent,
                    'the mocked file picker result');
            })()
        `);
        assert.match(dialogText, /CR file error: mock validation result/);
        console.log('Compiled dashboard rendered, loaded its logo, and used guarded settings and file IPC');
    } finally {
        if (!window.isDestroyed()) window.destroy();
    }
}

app.whenReady().then(checkDashboard).then(() => {
    clearTimeout(timeout);
    app.exit(0);
}, error => {
    clearTimeout(timeout);
    console.error(error);
    app.exit(1);
});
