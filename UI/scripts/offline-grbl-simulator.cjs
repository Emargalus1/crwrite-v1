'use strict';
const assert = require('node:assert/strict');
const {simulate} = require('../src/Renderer/offline-simulator.cjs');
module.exports = {simulate};
if (require.main === module) {
  const result = simulate('G21\nG90\nG0 X2 Y3 Z4\nG1 X5 F100\nG91\nG1 Y-2 Z1 F50\nM30');
  assert.deepEqual(result.position,{X:5,Y:1,Z:5});
  assert.equal(result.trace[2].feed,50);
  assert.equal(simulate('G20\nG0 X1\nM30').position.X,25.4);
  for (const bad of ['M3\nM30','G1 X1\nM30','G0 X1 X2\nM30','M30\nG0 X1','G0 X1','G0 X1 F0\nM30']) assert.throws(()=>simulate(bad));
  console.log('Offline simulator self-tests passed');
}
