'use strict'
const $=id=>document.getElementById(id)
const shapes={'':[0,4,7],m:[0,3,7],5:[0,7],6:[0,4,7,9],m6:[0,3,7,9],7:[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],mMaj7:[0,3,7,11],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],aug:[0,4,8],sus2:[0,2,7],sus4:[0,5,7],'7sus4':[0,5,7,10],add9:[0,4,7,14],9:[0,4,10,14],maj9:[0,4,11,14],m9:[0,3,10,14],11:[0,10,14,17],m11:[0,3,10,14,17],13:[0,4,10,14,21],m13:[0,3,10,14,21],maj13:[0,4,11,14,21],'7b9':[0,4,10,13],'7#9':[0,4,10,15],'7#5':[0,4,8,10],'7b5':[0,4,6,10],'maj7#11':[0,4,11,18],'6/9':[0,4,9,14]}
function notes(ch){
 if(/^(-|–|—|N\.?C\.?)$/i.test(ch))return []
 const match=ch.replaceAll('♯','#').replaceAll('♭','b').match(/^([A-Ga-g][#b]?)(.*?)(?:\/([A-Ga-g][#b]?))?$/)
 if(!match)throw Error('Check chord '+ch)
 const [,root,q,bass]=match
 const suffix=q.replace(/^M(?=7|9|13|$)/,'maj').replace(/^maj$/,'').replace(/^min|^-/,'m').replace(/^Δ7?$/,'maj7').replace(/^ø7?$/,'m7b5').replace(/^°/,'dim').replace(/^sus$/,'sus4').replace(/^\+$/,'aug')
 if(!Object.hasOwn(shapes,suffix))throw Error('Unsupported chord '+ch)
 const pc=s=>('C D EF G A B'.indexOf(s[0].toUpperCase())+(s[1]==='#'?1:s[1]==='b'?-1:0)+12)%12
 // Fixed register for each pitch class ties common tones across changes.
 const low=pc(bass||root)
 const out=shapes[suffix].map(n=>(pc(root)+n)%12).filter(p=>p!==low).map(p=>57+(p+3)%12)
 out.push(48+low)
 return out.sort((a,b)=>a-b)
}
function parse(s){
 if(/[,()]/.test(s)){
  const beats=[]
  for(const item of s.split(',')){
   const m=item.trim().match(/^([^\s()]+)(?:\s*\(([1-4])\))?$/)
   if(!m)throw Error('Try Cmaj7 (2), G7 (2)')
   notes(m[1])
   for(let i=0;i<Number(m[2]||1);i++)beats.push(m[1])
  }
  if(beats.length!==Number($('meter').value[0]))throw Error('Beat counts must add up to the selected meter')
  return beats.join(' ')
 }
 const list=s.trim().split(/\s+/)
 if(list.length>6||!list[0])throw Error('Enter 1–6 chords per bar, or – for a rest.')
 list.forEach(notes);return list.join(' ')
}
function chart(s){
 const bars=s.trim().replace(/^\||\|$/g,'').split(/[|\n]/).map(parse)
 if(bars.length>128)throw Error('Up to 128 bars per chart.')
 return bars
}
function arrangement(bars,manual,mode){
 return bars.map((bar,i)=>mode==='manual'?manual[i]||bar:mode==='1'?bar:bars[i-i%Number(mode)].split(' ')[0])
}
function score(lines,span){
 const events=[],open=new Map()
 lines.forEach((line,i)=>{
  const parts=line.split(' ')
  parts.forEach((ch,j)=>{
   const start=Math.round((i+j/parts.length)*span),end=Math.round((i+(j+1)/parts.length)*span)
   const pitches=notes(ch)
   for(const n of open.keys())if(!pitches.includes(n))open.delete(n)
   for(const n of pitches){
    if(open.has(n))open.get(n).end=end
    else{const e={n,start,end};open.set(n,e);events.push(e)}
   }
  })
 })
 return events
}
function midi(lines,bpm,meter){
 const span={'4/4':1920,'3/4':1440,'6/8':1440}[meter]
 const us=Math.round(60000000/bpm/(meter==='6/8'?1.5:1)),bytes=[],word=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255]
 const ev=score(lines,span).flatMap(e=>[[e.start,144,e.n,65],[e.end,128,e.n,0]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 let prev=0
 function add(t,...data){
  const d=[(t-prev)&127]
  for(let q=(t-prev)>>>7;q;q>>>=7)d.unshift(128|(q&127))
  bytes.push(...d,...data);prev=t
 }
 add(0,255,81,3,...word(us).slice(1))
 add(0,255,88,4,+meter[0],meter==='6/8'?3:2,meter==='6/8'?36:24,8)
 add(0,192,89)
 ev.forEach(e=>add(...e));add(lines.length*span,255,47,0)
 return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,...word(bytes.length),...bytes])
}
const settings=['mode','patch','bpm','meter','volume','tone','attack','release']
let bars=chart($('chart').value),manual=bars.map(()=>''),selected=0,undo=[],taps=[]
const storage='playalong.arranger.1'
const plan=()=>arrangement(bars,manual,$('mode').value)
const notice=s=>$('notice').textContent=s
function snapshot(){return {bars:[...bars],manual:[...manual],selected,settings:Object.fromEntries(settings.map(id=>[id,$(id).value])),loop:$('loop').checked}}
function restore(x){
 bars=x.bars.map(parse);manual=bars.map((_,i)=>x.manual[i]?parse(x.manual[i]):'')
 selected=x.selected;settings.forEach(id=>$(id).value=x.settings[id]);$('loop').checked=x.loop
}
function save(){
 try{localStorage.setItem(storage,JSON.stringify(snapshot()));$('saved').textContent='Saved on device'}catch{$('saved').textContent='Session only'}
}
function render(){
 const pad=plan();$('grid').replaceChildren()
 bars.forEach((s,i)=>{
  const cell=document.createElement('button');cell.className='cell'+(selected===i?' selected':'')
  for(const [tag,label] of [['small',String(i+1).padStart(2,'0')],['b',s.replaceAll(' ',' · ')],['em','∿  '+pad[i]]]){
   const el=document.createElement(tag);el.textContent=label;cell.append(el)
  }
  cell.onclick=()=>{selected=i;render();if(run)start(i);else $('ch').focus({preventScroll:true})}
  $('grid').append(cell)
 })
 $('count').textContent=bars.length+' bars';$('edit').textContent='Bar '+(selected+1)
 $('ch').value=bars[selected];$('manual').value=manual[selected];$('manual').placeholder=pad[selected]
 $('undo').disabled=!undo.length;$('left').disabled=!selected;$('right').disabled=selected===bars.length-1;$('remove').disabled=bars.length===1
}
function commit(){
 stop();setPatch();$('chart').value=bars.join(' | ');render();save();notice('Ready · '+bars.length+' bars')
}
function change(fn){
 const old=snapshot()
 try{fn();if(bars.length>128)throw Error('Up to 128 bars.');undo.push(old);if(undo.length>32)undo.shift();commit()}
 catch(e){restore(old);notice(e.message)}
}
function apply(){
 change(()=>{bars=chart($('chart').value);manual=bars.map((_,i)=>manual[i]||'');selected=0})
}
$('apply').onclick=apply
$('chart').oninput=()=>notice('Apply chart or press Play to use your changes.')
$('undo').onclick=()=>{if(undo.length){restore(undo.pop());commit()}}
$('set').onclick=()=>change(()=>{
 bars[selected]=parse($('ch').value)
 const cue=$('manual').value.trim()
 if(cue!==manual[selected]){
  if($('mode').value!=='manual'){manual=plan();$('mode').value='manual'}
  manual[selected]=cue?parse(cue):''
 }
})
for(const id of ['ch','manual'])$(id).onkeydown=e=>{if(e.key==='Enter')$('set').click()}
for(const id of ['left','right','duplicate','remove','add'])$(id).onclick=()=>change(()=>{
 let i=selected
 if(id==='remove'){bars.splice(i,1);manual.splice(i,1);selected=Math.min(i,bars.length-1)}
 else if(id==='duplicate'||id==='add'){bars.splice(i+1,0,id==='add'?'-':bars[i]);manual.splice(i+1,0,id==='add'?'':manual[i]);selected++}
 else{selected+=id==='left'?-1:1;for(const arr of [bars,manual])[arr[i],arr[selected]]=[arr[selected],arr[i]]}
})
function ready(){
 if($('chart').value!==bars.join(' | ')){apply();if($('chart').value!==bars.join(' | '))return false}
 if(!$('bpm').value||!$('bpm').checkValidity()){notice('Set tempo between 35 and 240 BPM.');return false}
 return true
}
$('export').onclick=()=>{
 if(!ready())return
 const a=document.createElement('a');a.download='PlayAlong-pad.mid'
 a.href=URL.createObjectURL(new Blob([midi(plan(),+$('bpm').value,$('meter').value)],{type:'audio/midi'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
let ctx,master,filter,analyser,bank,run,token=0,timer,frame
const roots=[48,54,60,66,72],voices=new Set()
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
 const d=(comparing?defaults:edits)[patchIndex]
 return {pos:d.pos/100,depth:d.depth/200,rate:d.rate,bend:.5+d.bend/1000,cut:d.cut}
}
for(const [key,name,min,max,step,hint] of controls){
 const label=document.createElement('label')
 label.innerHTML=name+' <output id="val-'+key+'"></output><input id="ctl-'+key+'" aria-label="'+name+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><small>'+hint+'</small>'
 $('knobs').append(label)
 $('ctl-'+key).oninput=e=>{
  edits[patchIndex][key]=+e.target.value
  updateEditor()
 }
}
function updateEditor(){
 const d=(comparing?defaults:edits)[patchIndex],p=patches[patchIndex],v=params()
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
 try{localStorage.setItem('lab-wave-'+patchIndex,JSON.stringify(edits[patchIndex]));$('memory').textContent='Edits saved on this device'}catch{$('memory').textContent='Session only'}
}
$('compare').onclick=()=>{comparing=!comparing;updateEditor()}
$('reset').onclick=()=>{edits[patchIndex]={...defaults[patchIndex]};comparing=false;updateEditor()}


let patchIndex=-1,active,mod,bus,loading
function setPatch(){
 patchIndex=patches.findIndex((_,i)=>$('patch').value==='lab'+i)
 comparing=false
 $('editor').hidden=patchIndex<0
 for(const k of ['attack','release','tone'])$(k).parentElement.hidden=patchIndex>=0
 if(patchIndex>=0)updateEditor()
}
async function loadEngine(){
 const res=await fetch('sound-lab/pad.wasm')
 if(!res.ok)throw Error('Cannot load pad engine')
 const compiled=await WebAssembly.compile(await res.arrayBuffer())
 await ctx.audioWorklet.addModule('sound-lab/engine.js?v=2')
 mod=compiled
}
function retire(){
 if(!active)return
 const old=active,t=ctx.currentTime
 old.g.gain.cancelScheduledValues(t);old.g.gain.setTargetAtTime(0,t,.038)
 setTimeout(()=>{old.node.port.postMessage('end');old.node.disconnect();old.g.disconnect()},290)
 active=null
}
function install(){
 const p=patches[patchIndex]
 if(!run.repeat)run.until=run.origin+run.duration+p.rel
 const node=new AudioWorkletNode(ctx,'pad-engine',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{
 settings:params(),module:mod,origin:Math.round(run.origin*ctx.sampleRate),...config(p,score(run.lines,run.bar*ctx.sampleRate),Math.round((run.duration+(run.repeat?0:3))*ctx.sampleRate),ctx.sampleRate)}})
 node.onprocessorerror=()=>{if(active?.node===node){stop();notice('Audio processor stopped. Press Play to restart.')}}
 const g=ctx.createGain()
 g.gain.value=0;g.gain.setTargetAtTime(1,ctx.currentTime,.055)
 node.connect(g).connect(bus)
 retire();active={g,node};notice('Playing · '+p.name)
}
function levels(){
 if(!ctx)return
 bus.gain.setTargetAtTime(+$("volume").value/100,ctx.currentTime,.02)
 master.gain.setTargetAtTime(+$('volume').value/100,ctx.currentTime,.02)
 filter.frequency.setTargetAtTime(550*Math.pow(14,+$('tone').value/100),ctx.currentTime,.04)
}
async function prepare(){
 if(!ctx){
  ctx=new AudioContext()
  master=ctx.createGain();filter=ctx.createBiquadFilter();filter.Q.value=-4
  const limit=ctx.createDynamicsCompressor();limit.threshold.value=-9;limit.ratio.value=8
  analyser=ctx.createAnalyser();analyser.fftSize=1024
  filter.connect(master).connect(limit).connect(analyser).connect(ctx.destination)
  const room=ctx.createConvolver(),wet=ctx.createGain()
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*2.8),ctx.sampleRate)
  for(let k=0;k<2;k++){
   const a=ir.getChannelData(k)
   for(let i=Math.floor(.024*ctx.sampleRate);i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length)**4
  }
  room.buffer=ir;wet.gain.value=.24;filter.connect(room).connect(wet).connect(master)
  {
  bus=ctx.createGain();bus.gain.value=$('volume').value/100
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-7;limiter.ratio.value=9
  bus.connect(limiter).connect(analyser)
  const reverb=ctx.createConvolver(),wet=ctx.createGain()
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*3.4),ctx.sampleRate)
  for(let j=0;j<2;j++){
   const d=ir.getChannelData(j)
   for(let i=Math.round(.029*ctx.sampleRate);i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**4
  }
  reverb.buffer=ir;wet.gain.value=.29;bus.connect(reverb).connect(wet).connect(limiter)
  }
  levels()
 }
 await ctx.resume()
 if(patchIndex>=0){
  if(!loading)loading=loadEngine().catch(e=>{loading=null;throw e})
  return loading
 }
 if($('patch').value==='velvet'){
  if(!bank)bank=Promise.all(roots.map(async root=>{
   const res=await fetch('./pads/'+root+'.flac')
   if(!res.ok)throw Error('Missing sample')
   return ctx.decodeAudioData(await res.arrayBuffer())
  })).catch(e=>{bank=null;throw e})
  return bank
 }
}
function voice(n,t,end,buffers){
 const attack=Math.min(($('attack').value/100),(end-t)*.4)
 const release=Math.min(+$('release').value/100,(end-t)*.85)
 const gain=ctx.createGain(),g=gain.gain
 const peak=(buffers ? .56 : .145)*(n<55 ? .76 : 1)
 g.setValueAtTime(0,t);g.linearRampToValueAtTime(peak,t+attack);g.setValueAtTime(peak,end)
 g.setTargetAtTime(0,end,release/5)
 gain.connect(filter)
 function launch(src,path,offset){
  const v={src,g};voices.add(v);src.onended=()=>voices.delete(v)
  src.connect(path);src.start(t,offset);src.stop(end+release+.05)
 }
 if(buffers){
  const i=Math.max(0,Math.min(4,Math.round((n-48)/6)))
  const src=ctx.createBufferSource();src.buffer=buffers[i];src.loop=true
  src.playbackRate.value=2**((n-roots[i])/12)
  launch(src,gain,(n*.783)%7)
 }else{
  // Crossfade between two band-limited spectra to animate a sustained note.
  for(const side of [-1,1]){
   const pan=ctx.createStereoPanner();pan.pan.value=side*.55;pan.connect(gain)
   for(const bright of [0,1]){
    const src=ctx.createOscillator(),mix=ctx.createGain()
    const wave=Float32Array.from(bright?[0,1,.42,.21,.11,.09,.06,.04,.03,.02]:[0,1,.09,.04,.015])
    src.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(wave.length),wave))
    src.frequency.value=440*2**((n-69)/12);src.detune.value=side*3
    for(let i=0;i<=Math.ceil(end+release-t);i++)mix.gain.linearRampToValueAtTime(.32+(bright?1:-1)*.22*Math.sin(i*.92+n),t+i)
    mix.connect(pan);launch(src,mix,0)
   }
  }
 }
}
function stop(){
 retire()
 token++;run=null;clearInterval(timer);cancelAnimationFrame(frame)
 for(const {src,g} of voices){
  const t=ctx.currentTime
  if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);else g.cancelScheduledValues(t)
  g.setTargetAtTime(0,t,.016);src.stop(t+.1)
 }
 voices.clear();$('play').textContent='▶ Play';$('clock').textContent='Ready'
 document.querySelectorAll('.live').forEach(c=>c.classList.remove('live'))
 $('scope').getContext('2d').clearRect(0,0,260,80)
}
function schedule(){
 const r=run
 if(!r)return
 const now=ctx.currentTime
 if(now>=r.until){stop();notice('Finished');return}
 if(r.lab)return
 while(r.next<now+.18){
  const e=r.events[r.index]
  if(e&&r.base+e.end/1000>now)voice(e.n,Math.max(now,r.next),r.base+e.end/1000,r.buffers)
  if(++r.index>=r.events.length){
   if(!r.repeat){r.next=Infinity;break}
   r.index=0;r.base+=r.duration
  }
  r.next=r.base+(r.events[r.index]?.start||0)/1000
 }
}
function paint(){
 if(!run)return
 const r=run,elapsed=Math.max(0,ctx.currentTime-r.origin)%r.duration
 const i=!r.repeat&&ctx.currentTime>=r.origin+r.duration?r.lines.length-1:Math.min(r.lines.length-1,Math.floor(elapsed/r.bar))
 if(r.last!==i){
  r.last=i;const index=(i+r.start)%bars.length
  Array.from($('grid').children).forEach((cell,j)=>cell.classList.toggle('live',j===index))
  $('clock').textContent='Bar '+(index+1)+' · '+r.lines[i]
 }
 const c=$('scope').getContext('2d'),data=new Uint8Array(1024)
 analyser.getByteTimeDomainData(data);c.clearRect(0,0,260,80);c.beginPath()
 for(let i=0;i<260;i++)c.lineTo(i,40+(data[i*3]-128)*1.1)
 c.strokeStyle='#caf4a6';c.lineWidth=2;c.stroke()
 frame=requestAnimationFrame(paint)
}
async function start(index=0,preview=false){
 stop();if(!ready())return
 const id=token
 notice('Preparing '+$('patch').selectedOptions[0].textContent+'…')
 try{
  const buffers=await prepare()
  if(id!==token)return
  const repeat=!preview&&$('loop').checked
  const lines=preview?[plan()[index]]:plan().slice(index).concat(repeat?plan().slice(0,index):[])
  const bar=60/+$('bpm').value*({'4/4':4,'3/4':3,'6/8':2}[$('meter').value])
  const duration=bar*lines.length,origin=ctx.currentTime+.06,events=score(lines,bar*1000)
  if(!events.length){notice('This selection contains only rests.');return}
  run={start:index,origin,base:origin,bar,lines,buffers,duration,events,index:0,next:origin+events[0].start/1000,repeat,until:repeat?Infinity:origin+duration+Number($('release').value)/100}
  $('play').textContent='■ Stop';notice(preview?'Previewing bar '+(index+1):'Playing · '+(buffers?'Velvet stereo samples':'Air wavetable'))
  if(patchIndex>=0){run.lab=true;install()}
  schedule();timer=setInterval(schedule,45);paint()
 }catch(e){if(id===token){stop();notice('Audio unavailable. Retry or choose Air for local synthesis.');console.error(e)}}
}
$('play').onclick=()=>run?stop():start()
$('stop').onclick=()=>{stop();notice('Stopped')}
$('hear').onclick=()=>{if(ready())start(selected,true)}
for(const key of [...settings,'loop']){
 $(key).onchange=()=>{
  if(key==='patch'){
   const live=run?.lab
   if(live&&$('patch').value.startsWith('lab')){
    retire();setPatch();install()
   }else{stop();setPatch();notice('Press Play to hear changes.')}
  }
  else if(['volume','tone'].includes(key))levels()
  else {stop();if(key==='mode')render();notice('Press Play to hear changes.')}
  save()
 }
}
$('tone').oninput=$('volume').oninput=levels
$('tap').onclick=()=>{
 const t=performance.now()
 if(t-taps.at(-1)>1900)taps=[]
 taps.push(t);taps=taps.slice(-9)
 if(taps.length>=4){
  $('bpm').value=Math.min(240,Math.max(35,Math.round(60000*(taps.length-1)/(t-taps[0]))));$('bpm').onchange()
 }else notice('Tap '+(4-taps.length)+' more times')
}
window.addEventListener('pagehide',stop)
try{const raw=localStorage.getItem(storage);if(raw)restore(JSON.parse(raw))}catch{}
commit()
