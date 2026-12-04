import React, {useState,useEffect,useRef} from 'react';
import {Dialog,DialogTitle,DialogContent,DialogActions,Button} from '@material-ui/core';
import {simulate} from './offline-simulator.cjs';

export default function OfflineSimulation({open,onClose}) {
  const [result,setResult]=useState(null), [error,setError]=useState(''), [index,setIndex]=useState(0), [playing,setPlaying]=useState(false), [name,setName]=useState('');
  const generation=useRef(0);
  useEffect(()=>{if(!open){generation.current++;setPlaying(false);setResult(null);setIndex(0);setError('');setName('');}},[open]);
  useEffect(()=>{
    if(!open || !playing || !result) return;
    if(index>=result.trace.length){setPlaying(false);return;}
    const timer=setTimeout(()=>setIndex(i=>i+1),250);
    return ()=>clearTimeout(timer);
  },[open,playing,result,index]);
  async function load(event){
    const file=event.target.files[0], token=++generation.current;
    setPlaying(false);setIndex(0);setResult(null);setError('');setName(file?file.name:'');
    if(!file)return;
    try{
      if(file.size>262144)throw Error('Preview limit: 256 KiB');
      const source=await file.text();
      if(token!==generation.current)return;
      const parsed=simulate(source);
      if(parsed.trace.length>5000)throw Error('Preview limit: 5000 moves');
      if(parsed.trace.some(t=>Object.values(t.position).some(v=>Math.abs(v)>1e9)))throw Error('Coordinates exceed preview range');
      setResult(parsed);
    }catch(e){if(token===generation.current)setError(e.message);}
  }
  const origin={X:0,Y:0,Z:0};
  const points=result?[origin,...result.trace.map(t=>t.position)]:[origin];
  const position=points[index]||origin;
  const projected=points.map(p=>[p.X-p.Y*0.5,-p.Z+p.Y*0.5]);
  const xs=projected.map(p=>p[0]),ys=projected.map(p=>p[1]);
  const minX=Math.min(...xs),minY=Math.min(...ys);
  const scale=260/Math.max(1,Math.max(...xs)-minX,Math.max(...ys)-minY);
  const coords=projected.map(p=>[20+(p[0]-minX)*scale,20+(p[1]-minY)*scale]);
  const poly=arr=>arr.map(p=>p.join(',')).join(' ');
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>Offline Simulation — preview only</DialogTitle>
    <DialogContent>
      <p>Keep CNC disconnected. No machine commands are sent by this preview. Not a safety check or full GRBL emulator. Playback is step-based, not real-time.</p>
      <input aria-label="Load G-code for simulation" type="file" accept=".nc,.gcode,.tap,.txt" onChange={load}/>
      <p>{name}</p>{error&&<p role="alert">{error}</p>}
      <svg viewBox="0 0 300 300" width="100%" height="260" aria-label="Projected XYZ toolpath">
        <polyline points={poly(coords)} fill="none" stroke="#888" strokeWidth="1"/>
        <polyline points={poly(coords.slice(0,index+1))} fill="none" stroke="#1674bc" strokeWidth="2"/>
        <circle cx={coords[index][0]} cy={coords[index][1]} r="4" fill="#1674bc"/>
      </svg>
      <p>X: {position.X.toFixed(3)} mm | Y: {position.Y.toFixed(3)} mm | Z: {position.Z.toFixed(3)} mm</p>
      <p>{result?index+' / '+result.trace.length+' moves'+(index===result.trace.length?' — complete':''):'No program loaded'}</p>
      <Button disabled={!result||playing||index>=result.trace.length} onClick={()=>setPlaying(true)}>Start / Resume</Button>
      <Button disabled={!playing} onClick={()=>setPlaying(false)}>Pause</Button>
      <Button onClick={()=>{setPlaying(false);setIndex(0);}}>Stop / Reset</Button>
    </DialogContent>
    <DialogActions><Button onClick={onClose}>Close preview</Button></DialogActions>
  </Dialog>;
}
