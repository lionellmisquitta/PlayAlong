// GPL-3.0-or-later. The audio thread reads a single timeline in sample frames.
class Pad extends AudioWorkletProcessor {
 constructor({processorOptions:o}){
  super()
  this.dsp=new WebAssembly.Instance(o.module).exports
  this.mem=new Float32Array(this.dsp.memory.buffer)
  this.mem.set(o.table)
  this.p=o.patch
  this.events=o.events
  this.span=o.span
  this.origin=o.origin
  this.width=this.p.detune.length
  this.filter=Math.tan(Math.PI*this.p.cut/sampleRate)
  this.sines=Float32Array.from({length:4096},(_,i)=>Math.sin(i*Math.PI/2048))
  this.cur={pos:.5,depth:.46,bend:this.p.bend,rate:this.p.rate,cut:this.p.cut,...o.settings}
  this.target={...this.cur}
  this.offset=0
  this.port.onmessage=e=>{if(e.data==='end')this.done=true;else this.target=e.data}
 }
 process(inputs,outputs){
  if(this.done)return false
  const [l,r]=outputs[0],size=l.length,mem=this.mem,p=this.p
  if(currentFrame+size<this.origin)return true
  const absolute=currentFrame-this.origin
  const v=this.cur,t=this.target,k=1-Math.exp(-size/(sampleRate*.035))
  v.pos+=(t.pos-v.pos)*k
  v.depth+=(t.depth-v.depth)*k
  v.cut+=(t.cut-v.cut)*k
  v.bend+=(t.bend-v.bend)*k
  this.offset+=absolute*4096*(v.rate-t.rate)/sampleRate
  v.rate=t.rate
  const depth=Math.min(v.depth,v.pos,1-v.pos)
  this.filter=Math.tan(Math.PI*v.cut/sampleRate)
  const pos=((absolute%this.span)+this.span)%this.span
  mem.fill(0,12288,12288+size)
  mem.fill(0,13312,13312+size)
  for(let j=0;j<this.events.length;j++){
   const e=this.events[j]
   let age=pos-e.start
   if(age<0)age+=this.span
   if(age>this.span-size)age-=this.span
   const full=e.len>=this.span
   if(!full&&age>=e.len+e.rel)continue
   if(!full&&absolute<e.start&&age>0)continue
   const a=full?1:this.env(age,e)
   const b=full?1:this.env(age+size,e)
   if(a+b===0)continue
   const level=e.level*p.gain
   for(let i=0;i<this.width;i++){
    const step=e.steps[i],seed=e.note*7.371+i*5.236
    const f=absolute*step+seed
    const phase=f-Math.floor(f)
    const angle=absolute*4096*v.rate/sampleRate+this.offset+seed*135
    const m=v.pos+depth*this.sines[Math.floor(angle)&4095]
    const next=v.pos+depth*this.sines[Math.floor(angle+size*4096*v.rate/sampleRate)&4095]
    this.dsp.osc(size,phase,step,v.bend,m,(next-m)/size,a*level,(b-a)*level/size,p.left[i],p.right[i],0)
   }
  }
  this.dsp.svf(size,0,this.filter,1.48)
  this.dsp.svf(size,2,this.filter,1.48)
  for(let i=0;i<size;i++){l[i]=mem[12288+i];r[i]=mem[13312+i]}
  return true
 }
 env(x,e){
  if(x<=0)return 0
  if(x<e.at){const t=x/e.at;return t*t*(3-2*t)}
  if(x<=e.len)return 1
  const t=Math.max(0,1-(x-e.len)/e.rel)
  return t*t
 }
}
registerProcessor('pad-engine',Pad)
