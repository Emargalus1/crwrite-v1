'use strict';
// Test-only model. No serial, native addon, network, or application integration.
// Deliberately supports a small subset; not a GRBL emulator or safety validator.
const assert = require('node:assert/strict');
function simulate(program) {
  let position = {X:0,Y:0,Z:0}, absolute = true, scale = 1, feed = null, ended = false;
  const trace = [];
  for (const raw of program.split(/\r?\n/)) {
    const line = raw.replace(/\([^()]*\)/g,'').split(';')[0].trim().toUpperCase();
    if (!line) continue;
    if (ended) throw Error('Command after program end');
    if (line === 'G21' || line === 'G20') { scale = line === 'G21' ? 1 : 25.4; continue; }
    if (line === 'G90' || line === 'G91') { absolute = line === 'G90'; continue; }
    if (line === 'M30') { ended = true; continue; }
    const match = /^(G0[01]|G[01])\s+(.+)$/.exec(line);
    if (!match) throw Error('Unsupported command: '+line);
    const next = {...position}, seen = new Set();
    let nextFeed = feed;
    for (const word of match[2].split(/\s+/)) {
      const m = /^([XYZF])([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/.exec(word);
      if (!m || seen.has(m[1])) throw Error('Invalid word: '+word);
      seen.add(m[1]);
      const value = Number(m[2])*scale;
      if (!Number.isFinite(value)) throw Error('Invalid number');
      if (m[1] === 'F') { if (value <= 0) throw Error('Invalid feed'); nextFeed = value; }
      else { next[m[1]] = absolute ? value : position[m[1]]+value; if (!Number.isFinite(next[m[1]])) throw Error('Position overflow'); }
    }
    if (Number(match[1].slice(1)) === 1 && nextFeed === null) throw Error('Missing feed');
    position = next; feed = nextFeed;
    trace.push({position:{...position},feed});
  }
  if (!ended) throw Error('Missing program end');
  return {position,trace,ended};
}
module.exports = {simulate};
if (require.main === module) {
  const result = simulate('G21\nG90\nG0 X2 Y3 Z4\nG1 X5 F100\nG91\nG1 Y-2 Z1 F50\nM30');
  assert.deepEqual(result.position,{X:5,Y:1,Z:5});
  assert.equal(result.trace[2].feed,50);
  assert.equal(simulate('G20\nG0 X1\nM30').position.X,25.4);
  for (const bad of ['M3\nM30','G1 X1\nM30','G0 X1 X2\nM30','M30\nG0 X1','G0 X1','G0 X1 F0\nM30']) assert.throws(()=>simulate(bad));
  console.log('Offline simulator self-tests passed');
}
