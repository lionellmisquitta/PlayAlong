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
  if(beats.length!==4)throw Error('Use exactly 4 beats in a comma-separated bar')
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
