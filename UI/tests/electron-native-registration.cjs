'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {app} = require('electron');
const expectedElectron = require('../package.json').devDependencies.electron;

try {
    assert.equal(process.platform, 'win32');
    assert.equal(process.arch, 'x64');
    assert.equal(process.versions.electron, expectedElectron);

    // Loading invokes the Node-API registration function. Do not call addon exports.
    const addon = require(path.join(__dirname, '../app/Backend/crwrite.node'));
    for (const name of ['Initialize', 'Shutdown', 'GetSettings', 'HasAdditionalContent']) {
        assert.equal(typeof addon[name], 'function', `Missing native export: ${name}`);
    }

    console.log(`CRWrite addon registered in Electron ${expectedElectron} on Windows x64`);
    app.exit(0);
} catch (error) {
    console.error('Windows x64 addon registration failed:', error);
    app.exit(1);
}
