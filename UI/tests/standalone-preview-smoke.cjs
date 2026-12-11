'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {app,BrowserWindow,session} = require('electron');
app.disableHardwareAcceleration();
const deadline=setTimeout(()=>app.exit(1),30000);
app.whenReady().then(async()=>{
 const ses=session.fromPartition('preview-test');
 const requests=[];
 ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 ses.webRequest.onBeforeRequest((details,callback)=>{
   if(!details.url.startsWith('file:')){requests.push(details.url);callback({cancel:true});}
   else callback({});
 });
 const win=new BrowserWindow({show:false,webPreferences:{session:ses,sandbox:true,contextIsolation:true,nodeIntegration:false}});
 try{
 await win.loadFile(path.join(__dirname,'../simulation-preview/index.html'));
 const result=await win.webContents.executeJavaScript(`
 (async()=>{
 const el=id=>document.getElementById(id);
 const check=(v,m)=>{if(!v)throw Error(m);};
 const wait=async f=>{for(let i=0;i<150;i++){if(f())return;await new Promise(r=>setTimeout(r,20));}throw Error('Timeout: '+el('status').textContent);};
 const load=(source)=>{const d=new DataTransfer();d.items.add(new File([source],'test.nc'));el('file').files=d.files;el('file').dispatchEvent(new Event('change'));};
 check(typeof require==='undefined'&&typeof module==='undefined'&&typeof process==='undefined'&&typeof window.crwrite==='undefined','Unexpected privileged API');
 const valid=['G21','G90','G0 X2 Y3 Z4','G1 X5 F100','M30'].join(String.fromCharCode(10));
 load(valid);
 await wait(()=>el('status').textContent==='0 / 2 moves');
 check(el('path').getAttribute('points').split(' ').length===3,'Wrong toolpath');
 el('start').click();el('pause').click();
 const paused=el('status').textContent;
 await new Promise(r=>setTimeout(r,600));
 check(el('status').textContent===paused,'Pause failed');
 el('start').click();await wait(()=>el('status').textContent.includes('complete'));
 check(el('position').textContent==='X: 5.000 | Y: 3.000 | Z: 4.000 mm','Wrong coordinates');
 check(el('progress').getAttribute('points')===el('path').getAttribute('points'),'Incomplete toolpath');
 el('reset').click();check(el('status').textContent==='0 / 2 moves','Reset failed');
 load('M3');await wait(()=>el('status').textContent.includes('Unsupported command'));
 check(el('start').disabled&&el('path').getAttribute('points')==='','Invalid input retained path');
 const original=File.prototype.text;let release;
 File.prototype.text=function(){return new Promise(r=>{release=r;});};
 load(valid);File.prototype.text=original;load('M3');
 await wait(()=>el('status').textContent.includes('Unsupported command'));
 release(valid);await new Promise(r=>setTimeout(r,100));
 check(el('start').disabled&&el('status').textContent.includes('Unsupported command'),'Stale read replaced newer input');
 return true;
 })()
 `);
 assert.equal(result,true);
 assert.deepEqual(requests,[]);
 console.log('Standalone preview interaction and isolation smoke tests passed');
 }finally{win.destroy();}
}).then(()=>{clearTimeout(deadline);app.exit(0);},e=>{console.error(e);clearTimeout(deadline);app.exit(1);});
