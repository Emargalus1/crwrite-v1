const path = require('path');
const base = require('./webpack.base.config');

module.exports = env => {
    const shared = base(env.mode, env.app);
    const output = {
        filename: '[name].js',
        path: path.resolve(__dirname, '../app')
    };

    return [
        {
            ...shared,
            target: 'electron-main',
            entry: {index: './src/index.js'},
            output
        },
        {
            ...shared,
            target: 'electron-preload',
            externals: [],
            entry: {preload: './src/preload.cjs'},
            output
        },
        {
            ...shared,
            target: 'web',
            node: false,
            externals: [],
            entry: {app: './src/Renderer/renderApp.js'},
            output
        }
    ];
};
