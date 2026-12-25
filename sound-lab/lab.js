let ctx,mod,bus,active,selected=0,seq,frame,ticket=0,mark=-1
const statusText=t=>$('status').textContent=t
function drawBars(lines){
 $('strip').replaceChildren()
 lines.forEach((s,i)=>{const el=document.createElement('span');el.textContent=(i+1)+'  '+s;$('strip').append(el)})
}
const controls=[
 ['pos','WT position',0,100,1,'Frame A → B'],
 ['depth','Movement',0,100,1,'Sweep depth'],
 ['rate','LFO rate',.01,2,.001,'Sweep speed'],
 ['bend','Warp',-100,100,1,'Bend the wave'],
 ['cut','Cutoff',200,9000,10,'Low-pass filter']
]
const defaults=patches.map(p=>({pos:50,depth:92,rate:p.rate,bend:Math.round((p.bend-.5)*1000),cut:p.cut}))
const edits=defaults.map((d,i)=>{
 const x={...d}
 try{
  const saved=JSON.parse(localStorage.getItem('lab-wave-'+i))
  for(const [k,,min,max] of controls)if(saved&&Number.isFinite(saved[k])&&saved[k]>=min&&saved[k]<=max)x[k]=saved[k]
 }catch{}
 return x
})
let comparing=false
function params(){
 const d=(comparing?defaults:edits)[selected]
 return {pos:d.pos/100,depth:d.depth/200,rate:d.rate,bend:.5+d.bend/1000,cut:d.cut}
}
for(const [key,name,min,max,step,hint] of controls){
 const label=document.createElement('label')
 label.innerHTML=name+' <output id="val-'+key+'"></output><input id="ctl-'+key+'" aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><small>'+hint+'</small>'
 $('knobs').append(label)
 $('ctl-'+key).oninput=e=>{
  edits[selected][key]=+e.target.value
  updateEditor()
 }
}
function updateEditor(){
 const d=(comparing?defaults:edits)[selected],p=patches[selected],v=params()
 $('patchName').textContent=p.name+' · Wavetable'
 $('compare').textContent=comparing?'Hear edits':'Hear original'
 $('compare').setAttribute('aria-pressed',String(comparing))
 for(const [k] of controls){
  $('ctl-'+k).disabled=comparing
  $('ctl-'+k).value=d[k]
  $('val-'+k).textContent=d[k]+(['cut','rate'].includes(k)?' Hz':'%')
 }
 const table=config(p,[],1,44100).table
 const depth=Math.min(v.depth,v.pos,1-v.pos)
 for(const [id,m] of [['lo',v.pos-depth],['hi',v.pos+depth],['mid',v.pos]]){
  const points=[]
  for(let i=0;i<=360;i++){
   const x=i/360,b=v.bend,o=2*(b-b*b)
   const f=x**3+(3*b+o)*(x*x-x**3)+(3*b-o)*(x-2*x*x+x**3)
   const j=1+Math.round(2048*f)
   points.push(i+','+(60-23*((1-m)*table[j]+m*table[j+2051])).toFixed(2))
  }
  $(id).setAttribute('points',points.join(' '))
 }
 active?.node.port.postMessage(v)
 try{localStorage.setItem('lab-wave-'+selected,JSON.stringify(edits[selected]));$('memory').textContent='Edits saved on this device'}catch{$('memory').textContent='Session only'}
}
$('compare').onclick=()=>{comparing=!comparing;updateEditor()}
$('reset').onclick=()=>{edits[selected]={...defaults[selected]};comparing=false;updateEditor()}

function choose(i){
 selected=i;comparing=false
 Array.from($('sounds').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 if(seq)install()
 updateEditor()
}
patches.forEach((p,i)=>{
 const b=document.createElement('button')
 const path=Array.from({length:300},(_,x)=>{
  const y=p.b.reduce((s,a,j)=>s+a*Math.sin(x/300*4*Math.PI*(j+1)+.19*(j+1)**2),0)
  return (x?'L':'M')+x+' '+(30-11*y).toFixed(2)
 }).join(' ')
 b.innerHTML='<i>'+p.tag+'</i><svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path d="'+path+'" fill="none" stroke="'+['#e6c49b','#bab2ef','#9ed6da','#f0aeaa'][i]+'" stroke-width="1.6"/></svg><b>'+p.name+'</b><small>'+p.info+'</small>'
 b.onclick=()=>choose(i);$('sounds').append(b)
})
function retire(){
 if(!active)return
 const old=active,t=ctx.currentTime
 old.g.gain.cancelScheduledValues(t);old.g.gain.setTargetAtTime(0,t,.038)
 setTimeout(()=>{old.node.port.postMessage('end');old.node.disconnect();old.g.disconnect()},290)
 active=null
}
function install(){
 const p=patches[selected]
 const node=new AudioWorkletNode(ctx,'pad-engine',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{
 settings:params(),module:mod,origin:seq.origin,...config(p,seq.events,seq.span,ctx.sampleRate)}})
 node.onprocessorerror=()=>{if(active?.node===node){stop();statusText('Audio processor stopped. Press Play to restart.')}}
 const g=ctx.createGain()
 g.gain.value=0;g.gain.setTargetAtTime(1,ctx.currentTime,.055)
 node.connect(g).connect(bus)
 retire();active={g,node};statusText('Looping · '+p.name)
}
async function setup(){
 if(!ctx){
  ctx=new AudioContext()
  bus=ctx.createGain();bus.gain.value=$('level').value/100
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-7;limiter.ratio.value=9
  bus.connect(limiter).connect(ctx.destination)
  const reverb=ctx.createConvolver(),wet=ctx.createGain()
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*3.4),ctx.sampleRate)
  for(let j=0;j<2;j++){
   const d=ir.getChannelData(j)
   for(let i=Math.round(.029*ctx.sampleRate);i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**4
  }
  reverb.buffer=ir;wet.gain.value=.29;bus.connect(reverb).connect(wet).connect(limiter)
 }
 await ctx.resume()
 if(!mod){
  const res=await fetch('pad.wasm')
  if(!res.ok)throw Error('Cannot load WebAssembly')
  const compiled=await WebAssembly.compile(await res.arrayBuffer())
  await ctx.audioWorklet.addModule('engine.js?v=2')
  mod=compiled
 }
}
function animate(){
 const now=Math.max(0,ctx.currentTime*ctx.sampleRate-seq.origin)%seq.span
 const index=Math.floor(now/seq.bar)
 if(mark!==index){
  mark=index
  Array.from($('strip').children).forEach((el,j)=>el.classList.toggle('live',j===index))
  const el=$('strip').children[index]
  if(el)$('strip').scrollLeft=el.offsetLeft-$('strip').offsetLeft
 }
 frame=requestAnimationFrame(animate)
}
function stop(){
 ticket++;cancelAnimationFrame(frame);retire();seq=null;mark=-1
 $('play').textContent='▶ Play';statusText('Ready')
 for(const el of $('strip').children)el.classList.remove('live')
}
$('play').onclick=async()=>{
 if(seq)return stop()
 const id=++ticket
 try{
  const lines=chart($('chart').value),tempo=+$('tempo').value
  if(!tempo||!$('tempo').checkValidity())throw Error('Choose 35–220 BPM')
  if(!score(lines,1920).length)throw Error('Enter a chord to play')
  $('play').disabled=true;statusText('Loading engine…')
  await setup()
  if(id!==ticket)return
  const bar=Math.round(240*ctx.sampleRate/tempo)
  seq={events:score(lines,bar),span:bar*lines.length,bar,origin:Math.round(ctx.currentTime*ctx.sampleRate)+2048}
  drawBars(lines);install();$('play').textContent='■ Stop';animate()
  try{localStorage.setItem('sound-lab-chart',JSON.stringify({lines,tempo}))}catch{}
 }catch(e){stop();statusText(e.message);console.error(e)}
 finally{$('play').disabled=false}
}
$('level').oninput=()=>{if(bus)bus.gain.setTargetAtTime($('level').value/100,ctx.currentTime,.02)}
$('chart').oninput=$('tempo').oninput=()=>{
 stop()
 try{drawBars(chart($('chart').value))}catch(e){statusText(e.message)}
}
try{const saved=JSON.parse(localStorage.getItem('sound-lab-chart'));if(saved){$('chart').value=saved.lines.join(' | ');$('tempo').value=saved.tempo}}catch{}
choose(0);drawBars(chart($('chart').value))
window.addEventListener('pagehide',stop)
