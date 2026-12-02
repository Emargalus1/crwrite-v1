'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

test('the renderer declares its restricted CSP before loading resources', () => {
    const html = readFileSync(join(__dirname, '../app/index.html'), 'utf8');
    const policies = [...html.matchAll(
        /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*>/gi
    )];
    assert.equal(policies.length, 1, 'Expected one renderer CSP meta tag');

    const [policy] = policies;
    const headStart = html.search(/<head\s*>/i);
    const headEnd = html.search(/<\/head\s*>/i);
    const firstResource = html.search(/<(script|style|link|img)\b/i);
    assert.ok(headStart >= 0 && headStart < policy.index && policy.index < headEnd);
    assert.ok(policy.index < firstResource, 'Declare the CSP before renderer resources');

    const directives = policy[1]
        .split(';')
        .map(directive => directive.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .sort();
    assert.deepEqual(directives, [
        "base-uri 'none'",
        "default-src 'none'",
        "font-src 'self'",
        "form-action 'none'",
        "img-src 'self' data:",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'"
    ]);
});
