const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function fixture() {
    const handlers = new Map();
    const calls = [];
    let fail = false;
    const backend = {
        Jog(args) { if (fail) throw new Error('mock failure'); calls.push(args); },
        CancelJog() { calls.push('cancel'); }
    };
    const source = fs.readFileSync(path.join(__dirname, '../src/Main/API/CNCMillAPI.js'), 'utf8')
        .replace('import APIUtility from "./APIUtility";', '')
        .replace('export default CNCMillAPI;', 'CNCMillAPI.Initialize(register);');
    vm.runInNewContext(source, {
        require(name) { assert.equal(name, 'crwrite'); return backend; },
        register(name, handler) { handlers.set(name, handler); }
    });
    return {calls, fail(value) { fail = value; }, jog(...args) { handlers.get('CNC::Jog')({}, ...args); },
        cancel() { handlers.get('CNC::CancelJog')({}); }};
}

test('malformed jog requests never reach mock backend', () => {
    const f = fixture();
    for (const args of [
        ['INVALID', false, 1], ['UP', 'false', 1], ['UP', false, '1abc'],
        ['UP', false, Infinity], ['UP', false, NaN], ['UP', false, -1],
        ['UP', false, 0], ['UP', false, null], ['UP', false, '']
    ]) f.jog(...args);
    assert.equal(f.calls.length, 0);
});

test('valid jog, duplicate suppression and cancellation', () => {
    const f = fixture();
    f.jog('UP', false, '1.5');
    f.jog('DOWN', false, 2);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].distance_mm, 1.5);
    f.cancel();
    f.jog('DOWN', false, 2);
    assert.equal(f.calls[1], 'cancel');
    assert.equal(f.calls[2].direction, 'DOWN');
});

test('mock backend exception does not latch jogging flag', () => {
    const f = fixture();
    f.fail(true);
    f.jog('LEFT', false, 1);
    f.fail(false);
    f.jog('RIGHT', false, 1);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].direction, 'RIGHT');
});
