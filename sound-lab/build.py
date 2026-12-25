"""Build the standalone DSP kernel with Python 3. No external dependencies.
Scalar port of parts of Vital, Copyright 2013-2019 Matt Tytel.
GPL-3.0-or-later. See COPYING and README.md for mapping and changes.
"""
import ast, struct
def u(n):
    return bytes([n]) if n<128 else bytes([128+n%128])+u(n//128)
def text(s):
    return u(len(s))+s.encode()
def section(i,b):
    return u(i)+u(len(b))+b
def vec(items):
    return u(len(items))+b''.join(items)
def get(i): return b'\x20'+u(i)
def put(i): return b'\x21'+u(i)
def const(x): return b'\x43'+struct.pack('<f',x)
def mem(offset,store=False):return (b'\x38' if store else b'\x2a')+u(2)+u(offset)
# Tiny interpreter at build time: turn the scalar expressions below into f32 ops.
ops={ast.Add:0x92,ast.Sub:0x93,ast.Mult:0x94,ast.Div:0x95}
class Kernel:
    def __init__(self,params):
        self.vars=params.split()
        self.count=len(self.vars)
        self.code=b''
    def expr(self,n):
        if isinstance(n,ast.Name): return get(self.vars.index(n.id))
        if isinstance(n,ast.Constant):return const(n.value)
        if isinstance(n,ast.BinOp):return self.expr(n.left)+self.expr(n.right)+bytes([ops[type(n.op)]])
        if isinstance(n,ast.Call) and n.func.id=='floor':return self.expr(n.args[0])+b'\x8e'
        raise ValueError(n)
    def assign(self,key,code):
        if key not in self.vars:self.vars.append(key)
        self.code+=code+put(self.vars.index(key))
    def calc(self,lines):
        for a in ast.parse(lines).body:self.assign(a.targets[0].id,self.expr(a.value))
    def v(self,name):return get(self.vars.index(name))
    def begin(self):
        self.calc('i=0')
        self.code+=b'\x03\x40'
    def addr(self,name):return self.v(name)+b'\xa9\x41\x02\x74'
    def end(self):
        self.calc('i=i+1')
        self.code+=self.v('i')+self.v('size')+b'\x5d\x0d\x00\x0b'
    def signature(self):
        return b'\x60'+u(self.count)+b'\x7d'*self.count+b'\x00'
    def body(self):
        b=b'\x01'+u(len(self.vars)-self.count)+b'\x7d'+self.code+b'\x0b'
        return u(len(b))+b

# Each call accumulates one unison lane. Phase, envelope and morph are
# continuous across blocks. Table frames each have 2048 samples + 3 guards.
osc=Kernel('size phase step bend morph dm amp da left right bank')
osc.calc("""offset=(bend-bend*bend)*2
m1=bend*3+offset
m2=bend*3-offset""")
osc.begin()
# synth_oscillator.cpp: bendPhase in normalized phase space, then
# interpolateMultipleBuffers. poly_utils.h: getCatmullInterpolationMatrix.
osc.calc("""p2=phase*phase
p3=p2*phase
pos=(p3+m1*(p2-p3)+m2*(phase-2*p2+p3))*2048
base=floor(pos)
t=pos-base
idx=base-floor(base/2048)*2048+bank
h=t*0.5
h2=t*h
h3=h2*t
c0=h2*2-h3-h
c1=h3*3-h2*5+1
c2=h+h2*4-h3*3
c3=h3-h2""")
for j in range(4):
    for frame,letter in enumerate('ab'):
        osc.assign(letter,osc.addr('idx')+mem(4*(j+frame*2051)))
    osc.calc(f'x{j}=a+(b-a)*morph')
osc.calc('sample=(x0*c0+x1*c1+x2*c2+x3*c3)*amp')
for off,side in [(49152,'left'),(53248,'right')]:
    addr=osc.addr('i')
    osc.code+=addr+addr+mem(off)+osc.v('sample')+osc.v(side)+b'\x94\x92'+mem(off,True)
osc.calc("""phase=phase+step
phase=phase-floor(phase)
morph=morph+dm
amp=amp+da""")
osc.end()
# digital_svf.cpp: DigitalSvf::tickBasic, drive 1 and lowpass blend.
svf=Kernel('size channel g resonance')
svf.calc("""g2=g*g
k0=1/(g2+g*resonance+1)
k1=k0*g
k2=k0*g2""")
for j,name in enumerate(['ic1','ic2']):
    svf.assign(name,svf.addr('channel')+mem(60000+j*4))
svf.begin()
svf.calc('idx=i+channel*512')
svf.assign('x',svf.addr('idx')+mem(49152))
svf.calc("""v3=x-ic2
v1=k0*ic1+k1*v3
v2=ic2+k1*ic1+k2*v3
ic1=2*v1-ic1
ic2=2*v2-ic2""")
svf.code+=svf.addr('idx')+svf.v('v2')+mem(49152,True)
svf.end()
for j,name in enumerate(['ic1','ic2']):
    svf.code+=svf.addr('channel')+svf.v(name)+mem(60000+j*4,True)
kernels=[osc,svf]
module=b'\x00asm\x01\x00\x00\x00'
module+=section(1,vec([k.signature() for k in kernels]))
module+=section(3,vec([u(0),u(1)]))
module+=section(5,b'\x01\x00\x01')
module+=section(7,vec([text('memory')+b'\x02\x00',text('osc')+b'\x00\x00',text('svf')+b'\x00\x01']))
module+=section(10,vec([k.body() for k in kernels]))
open('pad.wasm','wb').write(module)
