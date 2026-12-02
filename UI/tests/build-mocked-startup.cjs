'use strict';

const path = require('node:path');
const webpack = require('webpack');
const [main] = require('../scripts/webpack.app.config')({mode: 'production', app: 'coastrunner'});

main.entry = {'ci-mocked-startup': './src/index.js'};
main.resolve.alias.crwrite = path.join(__dirname, 'startup-backend-mock.cjs');

webpack(main, (error, stats) => {
    if (error || stats.hasErrors()) {
        console.error(error ?? stats.toString({all: false, errors: true, errorDetails: true}));
        process.exitCode = 1;
    }
});
