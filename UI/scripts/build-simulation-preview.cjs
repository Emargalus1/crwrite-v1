'use strict';
const fs = require('node:fs');
const path = require('node:path');
const core = fs.readFileSync(path.join(__dirname,'../src/Renderer/offline-simulator.cjs'),'utf8').replace('module.exports = {simulate};','');
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><title>CRWrite Offline Simulation</title><link rel="stylesheet" href="preview.css"><main><h1>CRWrite Offline Simulation</h1><p>Preview only. No CNC connection. Not a safety validator or full GRBL emulator.</p><label>Load G-code <input id="file" type="file" accept=".nc,.gcode,.tap,.txt"></label><p id="status" role="status">No program loaded</p><svg viewBox="0 0 600 400" aria-label="Projected XYZ toolpath"><polyline id="path" fill="none" stroke="#888"/><polyline id="progress" fill="none" stroke="#1474bb" stroke-width="2"/><circle id="cursor" r="5" fill="#1474bb"/></svg><p id="position">X: 0 | Y: 0 | Z: 0 mm</p><button id="start" disabled>Start / Resume</button> <button id="pause" disabled>Pause</button> <button id="reset" disabled>Stop / Reset</button><p>Step-based playback, not actual machining time.</p></main><script src="preview.js"></script></html>`;
const ui = `
const by=id=>document.getElementById(id);
let result=null,index=0,timer=null,coords=[],generation=0;
function pause(){clearInterval(timer);timer=null;}
function render(){
 const p=index?result.trace[index-1].position:{X:0,Y:0,Z:0};
 by('position').textContent=['X','Y','Z'].map(k=>k+': '+p[k].toFixed(3)).join(' | ')+' mm';
 const point=coords[index]||[20,20];
 by('cursor').setAttribute('cx',point[0]);by('cursor').setAttribute('cy',point[1]);
 by('progress').setAttribute('points',coords.slice(0,index+1).map(p=>p.join(',')).join(' '));
 by('start').disabled=!result||timer!==null||index>=result.trace.length;
 by('pause').disabled=timer===null;by('reset').disabled=!result;
 if(result)by('status').textContent=index+' / '+result.trace.length+' moves'+(index===result.trace.length?' — complete':'');
}
by('file').addEventListener('change',async()=>{
 const token=++generation;pause();result=null;index=0;coords=[];by('path').setAttribute('points','');render();
 const file=by('file').files[0];by('status').textContent='No program loaded';if(!file)return;
 try{
 if(file.size>262144)throw Error('File exceeds 256 KiB preview limit');
 const source=await file.text();if(token!==generation)return;
 const parsed=simulate(source);
 if(parsed.trace.length>5000||parsed.trace.some(t=>Object.values(t.position).some(v=>Math.abs(v)>1e9)))throw Error('Preview range exceeded');
 const points=[{X:0,Y:0,Z:0},...parsed.trace.map(t=>t.position)].map(p=>[p.X-p.Y*.5,-p.Z+p.Y*.5]);
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
 const scale=Math.min(560/Math.max(1,Math.max(...xs)-x),360/Math.max(1,Math.max(...ys)-y));
 coords=points.map(p=>[20+(p[0]-x)*scale,20+(p[1]-y)*scale]);
 result=parsed;by('path').setAttribute('points',coords.map(p=>p.join(',')).join(' '));render();
 }catch(e){if(token===generation)by('status').textContent=e.message;}
});
by('start').onclick=()=>{if(!result||timer!==null||index>=result.trace.length)return;timer=setInterval(()=>{index++;if(index>=result.trace.length)pause();render();},250);render();};
by('pause').onclick=()=>{pause();render();};
by('reset').onclick=()=>{pause();index=0;render();};
render();
`;
const out=path.resolve(__dirname,'../simulation-preview');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'index.html'),html);
fs.writeFileSync(path.join(out,'preview.js'),core+'\n'+ui);
fs.writeFileSync(path.join(out,'preview.css'),'body{font:16px system-ui;background:#f4f5f7;color:#18212b;margin:24px}main{max-width:850px;margin:auto}svg{display:block;width:100%;max-height:400px;background:white;border:1px solid #bbb}button{padding:10px 16px}button:disabled{opacity:.5}');
console.log('Generated standalone browser preview; no native or Electron dependencies.');
