// Original patch definitions. No third-party preset or wavetable assets.
const patches=[
 {name:'Cashmere',tag:'Warm · close',info:'A rounded centre with a slow, soft edge.',cut:1570,at:.34,rel:1.38,rate:.092,bend:.506,gain:.093,detune:[0,-3,3,-5.7,5.7],a:[1,.26,.13,.055,.032,.025],b:[1,.52,.29,.16,.12,.07,.04,.03,.02,.01]},
 {name:'Hushed strings',tag:'Bowed · wide',info:'A slower swell with a brighter upper register.',cut:3280,at:.64,rel:1.68,rate:.145,bend:.515,gain:.077,detune:[0,-2,2,-5,5,-8,8],a:[1,.35,.24,.19,.11,.07,.035,.023],b:Array.from({length:18},(_,i)=>1/(i+1)**.92)},
 {name:'Chapel',tag:'Hollow · still',info:'Quiet, organ-like tones with a glassy octave.',cut:2380,at:.16,rel:1.85,rate:.066,bend:.5,gain:.096,detune:[0,-1.7,1.7],a:[1,.09,.38,0,.055,0,.021],b:[1,.31,.21,.17,.04,0,.055,.09]},
 {name:'Night tide',tag:'Dark · moving',info:'A shifting vowel sound with gentle phase bending.',cut:1940,at:.45,rel:1.56,rate:.21,bend:.545,gain:.085,detune:[0,-4,4,-7,7],a:[1,.1,.28,.12,.02,.01,.005],b:[1,.19,.09,.05,.18,.22,.11,.05,.024]}
]
function config(p,events,span,sr){
 const table=new Float32Array(4102)
 for(const [frame,amps] of [p.a,p.b].entries()){
  const norm=Math.hypot(...amps)
  for(let i=-1;i<2050;i++){
   let x=0
   for(let h=1;h<=amps.length;h++)x+=amps[h-1]*Math.sin(i*h*Math.PI/1024+.19*h*h)/norm
   table[frame*2051+i+1]=x
  }
 }
 const pan=p.detune.map(x=>Math.min(.88,Math.max(-.88,x/8)))
 const left=pan.map(x=>Math.sqrt((1-x)/pan.length)),right=pan.map(x=>Math.sqrt((1+x)/pan.length))
 return {patch:{...p,left,right},table,span,events:events.map(({n,start,end})=>({
  start,note:n,len:end-start,at:Math.min((end-start)*.55,sr*p.at),rel:Math.min(sr*p.rel,span-end+start,(end-start)*.85),
  level:n<55 ? .72 : 1,steps:p.detune.map(c=>440*2**((n-69+c/100)/12)/sr)
 }))}
}
