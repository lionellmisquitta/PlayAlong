const fs=require('fs'),vm=require('vm'),assert=require('node:assert')
const read=f=>fs.readFileSync(f,'utf8')
const ctx={AudioWorkletProcessor:class{port={}},registerProcessor:(n,p)=>ctx.P=p,mod:new WebAssembly.Module(fs.readFileSync('pad.wasm')),console,assert}
vm.createContext(ctx)
vm.runInContext(read('chart.js')+read('sounds.js')+read('engine.js'),ctx)
for(const sr of [44100,48000]){
 ctx.sampleRate=sr
 vm.runInContext(`{
 let span=sampleRate*8
 let chartEvents=score(chart('Cmaj7 | Am7 | Dm9 | G13'),span/4)
 for(const patch of patches){
 const p=new P({processorOptions:{module:mod,origin:0,...config(patch,chartEvents,span,sampleRate)}})
 const out=[[new Float32Array(128),new Float32Array(128)]]
 let peak=0,sum=0,jump=0,prev=0,begin=Date.now()
 for(currentFrame=0;currentFrame<span*1.5;currentFrame+=128){
 p.process([],out)
 for(const x of out[0][0]){
 peak=Math.max(peak,Math.abs(x));sum+=x*x;jump=Math.max(jump,Math.abs(prev-x));prev=x
 }
 }
 console.log(sampleRate,patch.name,peak.toFixed(3),Math.sqrt(sum/currentFrame).toFixed(3),jump.toFixed(3),Date.now()-begin)
 assert(peak<1&&sum/currentFrame>.0002&&jump<.16)
 }
}`,ctx)
}
