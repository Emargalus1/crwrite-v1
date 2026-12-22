const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function fixture() {
    const handlers = new Map();
    const calls = [];
    let fail = false;
    let ambiguousJogFailure = false;
    let cancelFails = false;
    // Mock bookkeeping only: accepting a request does not complete it.
    let cancellationPending = false;
    let mills = [];
    let selectionFails = false;
    let realtimeFails = false;
    const backend = {
        GetAvailableCNCMills() { return mills; },
        SelectCNCMill(path, serial) { if (selectionFails) throw new Error('mock selection failure'); calls.push(['select', path, serial]); },
        Jog(args) { if (fail) throw new Error('mock failure'); calls.push(args); if (ambiguousJogFailure) throw new Error('mock ambiguous transmission'); },
        CancelJog() { calls.push('cancel'); if (cancelFails) throw new Error('mock cancellation failure'); cancellationPending = true; },
        ExecuteCommand(value) { calls.push(['command', value]); },
        ExecuteRealtime(value) { calls.push(['realtime', value]); if (realtimeFails) throw new Error('mock realtime failure'); },
        SetManualEntryMode(value) { calls.push(['manual', value]); },
        RunManualGCodeFile(value) { calls.push(['file', value]); },
        ClearG54ThroughG58() { calls.push(['clear-wcs']); }
    };
    const source = fs.readFileSync(path.join(__dirname, '../src/Main/API/CNCMillAPI.js'), 'utf8')
        .replace('import APIUtility from "./APIUtility";', '')
        .replace('export default CNCMillAPI;', 'CNCMillAPI.Initialize(register);');
    vm.runInNewContext(source, {
        require(name) { assert.equal(name, 'crwrite'); return backend; },
        register(name, handler) { handlers.set(name, handler); },
        APIUtility: { handleAsyncApiResponse(_event, _name, callback) { callback(); } },
        console: { log() {} }
    });
    return {calls, cancellationPending() { return cancellationPending; }, completeCancellation() { cancellationPending = false; }, ambiguousJogFailure(value) { ambiguousJogFailure = value; }, realtimeFails(value) { realtimeFails = value; }, selectionFails(value) { selectionFails = value; }, setMills(value) { mills = value; }, cancelFails(value) { cancelFails = value; }, fail(value) { fail = value; }, jog(...args) { handlers.get('CNC::Jog')({}, ...args); },
        cancel() { handlers.get('CNC::CancelJog')({}); },
        dispatch(name, ...values) { handlers.get('CNC::' + name)({}, ...values); }};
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

test('valid jog, duplicate suppression and cancellation [legacy IPC behavior; not verified recovery]', () => {
    const f = fixture();
    f.jog('UP', false, '1.5');
    f.jog('DOWN', false, 2);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].distance_mm, 1.5);
    f.cancel();
    // Model completion explicitly; this does not notify the production IPC latch.
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    f.jog('DOWN', false, 2);
    assert.equal(f.calls[1], 'cancel');
    assert.equal(f.calls[2].direction, 'DOWN');
});

test('mock backend exception conservatively latches jogging flag [legacy IPC behavior; not verified recovery]', () => {
    const f = fixture();
    f.fail(true);
    f.jog('LEFT', false, 1);
    f.fail(false);
    f.jog('RIGHT', false, 1);
    assert.equal(f.calls.length, 0);
    f.cancel();
    // Model completion explicitly; this does not notify the production IPC latch.
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    f.jog('RIGHT', false, 1);
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[1].direction, 'RIGHT');
});

test('all six supported jog directions dispatch with numeric distance', () => {
    for (const direction of ['UP', 'DOWN', 'LEFT', 'RIGHT', 'PLUNGE', 'RETRACT']) {
        const f = fixture();
        f.jog(direction, false, 2.5);
        assert.equal(f.calls.length, 1);
        assert.equal(f.calls[0].direction, direction);
        assert.equal(f.calls[0].distance_mm, 2.5);
        assert.equal(f.calls[0].continuous, false);
    }
});

test('continuous jog duplicate suppression and cancellation [legacy IPC behavior; not verified recovery]', () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].continuous, true);
    f.cancel();
    // Model completion explicitly; this does not notify the production IPC latch.
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    assert.equal(f.calls[1], 'cancel');
    f.jog('DOWN', true, 0);
    assert.equal(f.calls[2].direction, 'DOWN');
});

test('invalid requests do not block a subsequent valid jog', () => {
    const f = fixture();
    f.jog('UP', false, '2mm');
    f.jog('UP', false, {});
    f.jog('UP', false, '0');
    f.jog('UP', false, ' 0.25 ');
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].distance_mm, 0.25);
});

test('malformed command and mode inputs never reach mock backend', () => {
    const f = fixture();
    for (const value of [null, undefined, 42, {}, '', '   ']) f.dispatch('ExecuteCommand', value);
    for (const value of [null, undefined, 42, {}, '', 'ab', '\u0100']) f.dispatch('ExecuteRealtime', value);
    for (const value of [null, undefined, 0, 1, 'true', {}]) f.dispatch('SetManualEntryMode', value);
    assert.equal(f.calls.length, 0);
});

test('valid command and mode inputs retain their dispatch representation', () => {
    const f = fixture();
    f.dispatch('ExecuteCommand', 'G21');
    f.dispatch('ExecuteRealtime', '?');
    f.dispatch('SetManualEntryMode', true);
    f.dispatch('SetManualEntryMode', false);
    assert.deepEqual(f.calls, [['command', 'G21'], ['realtime', 63], ['manual', true], ['manual', false]]);
});

test('failed cancellation does not authorize another jog; successful retry permits recovery [legacy IPC behavior; not verified recovery]', () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 2);
    f.cancelFails(false);
    f.cancel();
    // Model completion explicitly; this does not notify the production IPC latch.
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 4);
    assert.equal(f.calls[3].direction, 'DOWN');
});

// Only the mock backend is loaded. This tests fresh enumeration at the IPC boundary,
// not native reconnect queues or physical connection behavior.
test('stale mill selection is rejected after disconnect and port reuse', () => {
    const f = fixture();
    f.setMills([{path: 'mock-port', serial_number: 'old'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.setMills([]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.setMills([{path: 'mock-port', serial_number: 'new'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.dispatch('ChooseCNC', 'mock-port', null);
    f.dispatch('ChooseCNC', 'mock-port', 'new');
    assert.deepEqual(f.calls, [['select', 'mock-port', 'old'], ['select', 'mock-port', 'new']]);
});

test('cancellation and realtime reset are forwarded even without an active jog', () => {
    const f = fixture();
    f.cancel();
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    assert.deepEqual(f.calls, ['cancel', ['realtime', 24]]);
});

test('failed cancellation can be retried and realtime stop remains forwarded while jog is latched [legacy IPC behavior; not verified recovery]', () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 4);
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 33], ['realtime', 24]]);
    f.cancelFails(false);
    f.cancel();
    // Model completion explicitly; this does not notify the production IPC latch.
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 6);
    assert.equal(f.calls[5].direction, 'DOWN');
});

test('failed cancellation still suppresses jogging after mock port replacement', () => {
    const f = fixture();
    f.setMills([{path: 'mock-port', serial_number: 'old'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.setMills([]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.setMills([{path: 'mock-port', serial_number: 'new'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'new');
    f.jog('DOWN', true, 0);
    f.dispatch('ExecuteRealtime', '!');
    assert.equal(f.calls.length, 5);
    assert.deepEqual(f.calls.slice(2), ['cancel', ['select', 'mock-port', 'new'], ['realtime', 33]]);
    // This only verifies IPC latch behavior, not native queue invalidation.
});

test('failed mock device selection cannot clear an unresolved jog cancellation', () => {
    const f = fixture();
    f.setMills([{path: 'mock-port', serial_number: 'old'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.setMills([{path: 'mock-port', serial_number: 'new'}]);
    f.selectionFails(true);
    assert.throws(() => f.dispatch('ChooseCNC', 'mock-port', 'new'), /mock selection failure/);
    f.jog('DOWN', true, 0);
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    assert.equal(f.calls.length, 4);
    assert.deepEqual(f.calls.slice(2), ['cancel', ['realtime', 24]]);
    // Mock IPC only: no assertion about native queue flushing or physical reset.
});

test('failed mock realtime reset does not release unresolved jog cancellation', () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.realtimeFails(true);
    assert.throws(() => f.dispatch('ExecuteRealtime', String.fromCharCode(24)), /mock realtime failure/);
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 3);
    f.realtimeFails(false);
    f.dispatch('ExecuteRealtime', '!');
    f.jog('DOWN', true, 0);
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 24], ['realtime', 33]]);
    // IPC latch only; no native or physical stop guarantee.
});

// IPC latch only: native acceptance and cancellation confirmation remain unresolved.
test('ambiguous mock jog transmission blocks subsequent jog until recovery', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.ambiguousJogFailure(false);
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 1);
});

test('mock ambiguous jog exception still permits cancellation and realtime stop requests', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    f.cancelFails(false);
    f.cancel();
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 33], ['realtime', 24], 'cancel']);
    // Forwarding only: no assertion that the native device stopped or recovered.
});

test('ambiguous mock jog remains blocked across port replacement and failed cancellation', () => {
    const f = fixture();
    f.setMills([{path: 'mock-port', serial_number: 'old'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.ambiguousJogFailure(false);
    f.setMills([]);
    f.setMills([{path: 'mock-port', serial_number: 'new'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'new');
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.dispatch('ExecuteRealtime', '!');
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 5);
    assert.deepEqual(f.calls.slice(2), [['select', 'mock-port', 'new'], 'cancel', ['realtime', 33]]);
    // IPC mock only; does not establish native queue invalidation or physical stop.
});


// Mock IPC only: native recovery and other motion pathways remain unverified.
test('ambiguous jog failure blocks ordinary motion command while preserving stop forwarding', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.dispatch('ExecuteCommand', 'G0 X1');
    f.dispatch('ExecuteRealtime', '!');
    assert.deepEqual(f.calls.slice(1), [['realtime', 33]]);
});

// Mock only: neither file execution nor coordinate changes may bypass unresolved jog acceptance.
test('ambiguous jog blocks file and coordinate dispatch while stop remains available', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.dispatch('UploadGCodeFile', 'mock-only.nc');
    f.dispatch('ClearG54ThroughG58');
    f.dispatch('ExecuteRealtime', '!');
    assert.deepEqual(f.calls.slice(1), [['realtime', 33]]);
});

// Mock only: cycle start must not bypass an unresolved jog; hold, reset and
// status queries must remain available. Native stop confirmation is not tested.
test('unresolved jog rejects realtime cycle start while preserving stop and status', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.dispatch('ExecuteRealtime', '~');
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    f.dispatch('ExecuteRealtime', '?');
    assert.deepEqual(f.calls.slice(1), [['realtime', 33], ['realtime', 24], ['realtime', 63]]);
});


// Mock-only gap: a normal return from cancellation is not proof of completion.
// This models a cancellation request accepted for later processing, not hardware.
test('unconfirmed cancellation must not authorize ordinary commands', {todo: 'Native cancellation completion contract not established'}, () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.cancel();
    assert.equal(f.cancellationPending(), true);
    f.dispatch('ExecuteCommand', 'G21');
    f.dispatch('ExecuteRealtime', '!');
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 33]]);
});


// Mock-only: mode transitions may affect native command admission; do not
// assume they are harmless while a jog transmission remains unresolved.
test('unresolved jog rejects manual entry mode transitions while preserving hold', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.dispatch('SetManualEntryMode', true);
    f.dispatch('SetManualEntryMode', false);
    f.dispatch('ExecuteRealtime', '!');
    assert.deepEqual(f.calls.slice(1), [['realtime', 33]]);
});

// The fixture explicitly separates request acceptance from completion. This
// does not imply that the native API exposes a completion notification.
test('mock cancellation acceptance and completion are distinct states', () => {
    const f = fixture();
    assert.equal(f.cancellationPending(), false);
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    assert.equal(f.cancellationPending(), false);
    f.cancelFails(false);
    f.cancel();
    assert.equal(f.cancellationPending(), true);
    f.completeCancellation();
    assert.equal(f.cancellationPending(), false);
});


// Mock-only regression: pending cancellation must not admit alternate motion
// pathways. Keep the known failure visible until native completion is proven.
test('pending cancellation blocks alternate dispatch paths while preserving stop and status', {todo: 'Native cancellation completion contract not established'}, () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancel();
    assert.equal(f.cancellationPending(), true);
    f.dispatch('UploadGCodeFile', 'mock-only.nc');
    f.dispatch('ClearG54ThroughG58');
    f.dispatch('SetManualEntryMode', true);
    f.dispatch('ExecuteRealtime', '~');
    f.jog('DOWN', true, 0);
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', String.fromCharCode(24));
    f.dispatch('ExecuteRealtime', '?');
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 33], ['realtime', 24], ['realtime', 63]]);
});

// Mock only: stop and status forwarding must survive an accepted but incomplete cancellation.
test('pending mock cancellation preserves repeated stop and status forwarding', () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancel();
    for (const command of ['!', '?', String.fromCharCode(24), '?']) {
        f.dispatch('ExecuteRealtime', command);
        assert.equal(f.cancellationPending(), true);
    }
    assert.deepEqual(f.calls.slice(1), ['cancel', ['realtime', 33], ['realtime', 63], ['realtime', 24], ['realtime', 63]]);
});

// Mock only: a replacement device must not be treated as confirmation that
// cancellation on the previous device completed. Native queue ownership is unverified.
test('pending cancellation survives mock port replacement without authorizing ordinary commands', {todo: 'Native cancellation completion and connection ownership contract not established'}, () => {
    const f = fixture();
    f.setMills([{path: 'mock-port', serial_number: 'old'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.jog('UP', true, 0);
    f.cancel();
    f.setMills([]);
    f.dispatch('ChooseCNC', 'mock-port', 'old');
    f.setMills([{path: 'mock-port', serial_number: 'new'}]);
    f.dispatch('ChooseCNC', 'mock-port', 'new');
    assert.equal(f.cancellationPending(), true);
    f.dispatch('ExecuteCommand', 'G21');
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', '?');
    assert.deepEqual(f.calls.slice(2), ['cancel', ['select', 'mock-port', 'new'], ['realtime', 33], ['realtime', 63]]);
});


// Mock only: a failed stop transmission must not release an unresolved jog,
// and status/stop retries must remain available independently of that failure.
test('failed realtime hold preserves interlock and permits status and hold retry', () => {
    const f = fixture();
    f.ambiguousJogFailure(true);
    f.jog('UP', true, 0);
    f.realtimeFails(true);
    assert.throws(() => f.dispatch('ExecuteRealtime', '!'), /mock realtime failure/);
    f.realtimeFails(false);
    f.dispatch('ExecuteCommand', 'G21');
    f.dispatch('ExecuteRealtime', '~');
    f.dispatch('SetManualEntryMode', true);
    f.dispatch('ExecuteRealtime', '?');
    f.dispatch('ExecuteRealtime', '!');
    assert.deepEqual(f.calls.slice(1), [['realtime', 33], ['realtime', 63], ['realtime', 33]]);
});

// Mock-only: fixture completion is not an IPC notification. A retry before
// completion must not be admitted, even after a successful cancellation return.
test('pending cancellation rejects a second jog before any completion notification', {todo: 'Native cancellation completion contract not established'}, () => {
    const f = fixture();
    f.jog('UP', true, 0);
    f.cancel();
    assert.equal(f.cancellationPending(), true);
    f.jog('DOWN', true, 0);
    assert.equal(f.calls.length, 2);
});


// Mock-only: cancellation may be requested even when the IPC jog latch is clear.
// A pending native cancellation must not be treated as permission to start motion.
test('cancellation without a tracked jog blocks new motion until confirmation', {todo: 'Native cancellation completion contract not established'}, () => {
   const f = fixture();
   f.cancel();
   assert.equal(f.cancellationPending(), true);
   f.jog('UP', false, 1);
   f.dispatch('ExecuteCommand', 'G21');
   f.dispatch('ExecuteRealtime', '~');
   f.dispatch('ExecuteRealtime', '!');
   f.dispatch('ExecuteRealtime', '?');
   assert.deepEqual(f.calls, ['cancel', ['realtime', 33], ['realtime', 63]]);
});


// Mock-only: cancellation throwing without a tracked jog is ambiguous, not
// evidence that no native work remains. Stop/status must still be forwarded.
test('failed cancellation without tracked jog blocks dispatch', {todo: 'Native cancellation completion contract not established'}, () => {
    const f = fixture();
    f.cancelFails(true);
    assert.throws(() => f.cancel(), /mock cancellation failure/);
    f.dispatch('ExecuteCommand', 'G21');
    f.dispatch('ExecuteRealtime', '~');
    f.jog('UP', false, 1);
    f.dispatch('ExecuteRealtime', '!');
    f.dispatch('ExecuteRealtime', '?');
    assert.deepEqual(f.calls, ['cancel', ['realtime', 33], ['realtime', 63]]);
});
