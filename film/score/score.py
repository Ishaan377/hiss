"""Hiss | 54 bars at 120. Run with python score.py next to hiss.wav."""
from pathlib import Path
from time import perf_counter
import numpy as np
from scipy import signal
from scipy.io import wavfile

begin = perf_counter()
root = Path(__file__).resolve().parent
sr = 48000
rng = np.random.default_rng(205)
rand = rng.uniform
tau = 2*np.pi
sin, exp = np.sin, np.exp

def times(d):
    return np.arange(round(sr*d))/sr

def hz(n):
    return 440*2**((n-69)/12)

def ramp(x):
    return np.clip(x,0,1)

def env(t,attack,duration,release):
    return (1-exp(-t/attack))*exp(-np.maximum(0,t-duration)/release)

def filt(x,kind,f,order=2):
    return signal.sosfilt(signal.butter(order,f,kind,fs=sr,output='sos'),x,axis=0)

def norm(x):
    return x / np.std(x)

def noise(t,lo,hi):
    return norm(filt(rng.normal(size=len(t)),'bandpass',[lo,hi]))

def stereo(x,p=0):
    return np.column_stack((x*np.sqrt(1-p),x*np.sqrt(1+p)))

def start():
    global out, duck
    out={name:np.zeros((sr*108,2),np.float32) for name in
         ('kick','clap','hats','bass','keys','organ','fx')}
    duck=np.ones(sr*108,np.float32)

def add(bus,pos,x,g=1,p=0):
    i=round(pos*sr)
    a=max(0,-i)
    b=min(len(x),len(duck)-i)
    if b<=a: return
    y=x[a:b]
    if x.ndim==1: y=stereo(y,p[a:b] if np.ndim(p) else p)
    out[bus][i+a:i+b]+=g*y

def at(bar,s=0,jitter=.004):
    return bar*2+s*.125+(.014 if s%2==1 else 0)+rand(-jitter,jitter)

# Vinyl-tight kick, bent membrane over a saturated second harmonic.
t=times(.42)
phase=tau*(49*t+2.15*(1-exp(-t/.030))+.47*(1-exp(-t/.0023)))
kickwave=np.tanh(1.7*(sin(phase)+.105*sin(2*phase-.55))*exp(-t/.125))
kickwave+=.22*noise(t,950,4100)*exp(-t/.005)
kickwave*=ramp(t/.00065)*ramp((.385-t)/.115)
t=times(.39)
dip=(.5+.5*np.cos(np.pi*ramp((t-.038)/.26)))*ramp(t/.003)

def kick(pos,g=1):
    add('kick',pos,kickwave,.68*g)
    i=max(0,round(pos*sr)-144)
    a=duck[i:i+len(dip)]
    np.minimum(a,1-.74*g*dip[:len(a)],out=a)

def clap(pos,g=1):
    t=times(.32)
    for p in (-.55,.58):
        bursts=sum(exp(-np.maximum(0,t-o)/r)*ramp((t-o)/.0007)
                   for o,r in ((0,.006),(.009,.005),(.018,.007),(.029,.041)))
        x=noise(t,850,2260)+.56*noise(t,2400,8400)
        add('clap',pos+rand(-.002,.002),np.tanh(.9*x)*bursts,.207*g,p)
    body=sin(tau*(181*t+.42*(1-exp(-t/.009))))*exp(-t/.041)
    add('clap',pos+.017,body*ramp(t/.001),.266*g)
    snap=noise(t,450,1100)*env(t,.0008,.003,.023)
    add('clap',pos+.018,np.tanh(snap*1.45),.186*g)

# Every bright subdivision is an envelope on the phone's actual carrier bank.
rate,raw=wavfile.read(root/'hiss.wav')
assert rate==sr
hiss=norm(raw.astype(float))
def hat(pos,style,g,p=0,gate=1):
    attack,decay,hold,speed,level={
        'c':(.0008,.022,.002,1.04,.088),
        'o':(.0012,.079,.021,.945,.069),
        's':(.012,.019,.017,1.12,.035)}[style]
    decay*=gate
    t=times(hold+decay*5)
    k=rand(0,sr*3)
    index=k+t*sr*speed*rand(.97,1.03)
    a=index.astype(int)
    x=hiss[a]+(index-a)*(hiss[a+1]-hiss[a])
    v=env(t,attack,hold,decay)*ramp((t[-1]-t)/.008)
    add('hats',pos,filt(x,'lowpass',7100)*v,level*g,p)

def tom(pos,n,g=1,p=0):
    t=times(.32)
    ph=tau*hz(n)*(t+.007*(1-exp(-t/.019)))
    x=sin(ph)+.35*sin(1.57*ph)*exp(-t/.042)+.22*noise(t,390,1600)*exp(-t/.009)
    add('clap',pos,x*exp(-t/.068)*ramp(t/.001),g*.36,p)

def drums(b,density=3,beats=4,level=1):
    lift=b in (1,5,11,17,35,39,41,51)
    for beat in range(beats):
        q=beat*4
        kick(at(b,q,0 if not beat else .001),[1,.94,.98,.94][beat]*level)
        if density==0: continue
        if density>=2 and beat%2: clap(at(b,q,.003)+.003,rand(.93,1.02)*level)
        if density>=2:
            wide=lift and beat==3
            gate=1.64 if wide else [.96,.73,1.08,.82][beat]
            hat(at(b,q+2),'o' if density>2 or beat%2 else 'c',
                rand(.78,1.02)*level*(1.15 if wide else 1),.32,gate)
        else:
            hat(at(b,q+2)-.012,'s',1.32,.29)
        if density>2 and beat!=(3 if lift else 2):
            hat(at(b,q+3),'c',rand(.32,.58),-.43)
        hat(at(b,q+1)-.008,'s',rand(.64,1.12)*level,-.61)
        if density>2 and beat in (0,2): hat(at(b,q),'c',.39,.1)
    if lift and density>=2:
        hat(at(b,11),'c',.42,-.27)
        hat(at(b,12),'c',.57,-.34)
    if b in (1,6,11,15,33,38,43,50):
        tom(at(b,7)+.007,60,.33,-.4)
        tom(at(b,10),55,.51,.3)
    if b in (5,12,34,40,51):
        kick(at(b,15),.56)

def fill(b,notes,g=.68):
    for s,n in notes:
        tom(at(b,s),n,g*rand(.83,1.12),np.clip((50-n)*.072,-.62,.62))

# A plucked string with a short resonant bite and a little fret noise.
def bass(pos,n,d,g=1,slide=0):
    t=times(d+.13)
    f=hz(n)
    phi=tau*f*(t+.00078*(1-exp(-t/.009))+
               (2**(slide/12)-1)*.031*(1-exp(-t/.031)))
    br=exp(-t/.051)
    x=sin(phi)+(.31+.36*br)*sin(2*phi-.35)+(.12+.32*br)*sin(3*phi-.6)
    x+=(.05+.16*br)*sin(4*phi-1)+br*(.17*sin(5*phi-1.6)+.11*sin(7*phi-2))
    x=np.tanh(1.21*x)+.07*noise(t,420,1400)*exp(-t/.012)
    x*=env(t,.002,d,.021)*(.49+.51*exp(-t/.21))
    add('bass',pos,x,.55*g*2**(-max(n-35,0)/32))

def line(b,i,rootnote=None,light=False):
    r=[29,31,28,33][i] if rootnote is None else rootnote
    up=12 if r<38 else 0
    pat=[
        [(0,0,2.65),(3,up,.72),(5,7,1.7),(8,0,1.5),(10,up,1.25),(13,7,.82),(14,9,1.36)],
        [(0,0,1.6),(2,7,.8),(3,up,2.16),(6,0,1.3),(9,7,.68),(10,up,2.3),(14,5,.84),(15,4,.69)],
        [(0,0,2.4),(3,12,.66),(5,7,1.6),(7,12,.67),(9,0,1.6),(11,12,1.8),(14,15,1.44)],
        [(0,0,1.4),(2,7,.75),(3,12,2.16),(6,0,1.22),(9,12,.79),(10,10,1.65),(12,7,1.4),(14,3,1.48)]][i]
    # Pickups in the last beat vary under the repeat of the keyboard part.
    turns={
        0:[(13,12,.57),(14,9,.68),(15,7,.59)],
        3:[(12,7,.84),(13,3,.64),(14,0,1.57)],
        5:[(14,7,1.53)],
        7:[(12,7,1.03),(14,3,.68),(15,7,.54)],
        13:[(12,7,1.71),(15,5,.7)],
        35:[(13,15,.66),(14,12,.76),(15,10,.64)],
        36:[],
        38:[(13,7,.89),(14,5,1.6)],
        41:[(12,12,.76),(13,9,.7),(14,7,1.41)],
        49:[(13,7,1.74),(15,9,.61)],
        52:[(12,7,.79),(13,10,.6),(14,12,1.23)]}
    if b in turns: pat=[hit for hit in pat if hit[0]<12]+turns[b]
    for s,v,d in pat:
        if light and s in (3,7,9,15): continue
        bass(at(b,s,.003)+.004,r+v,d*.125,rand(.88,1.04) if d>=1 else .74,
             -3 if s==3 else 0)

# Rootless piano voicings. A soft tine and a slightly wandering pickup.
chords=[[52,57,60,67],[53,57,62,67],[50,55,59,64],[48,55,59,64]]
def keys(pos,notes,d,g=1,soft=False):
    pedal=92<=pos<98 or pos>=106
    for j,n in enumerate(notes):
        t=times(d+(1.52 if pedal else .62))
        f=hz(n)*rand(.9985,1.0015)
        ph=tau*f*t
        tine=sin(2.003*ph+.16)*exp(-t/.139)*(.38 if soft else 1.06)*g
        x=sin(ph+tine)+.35*sin(ph*1.003+.65)+.23*sin(2*ph-.45)*exp(-t/.42)
        x+=.17*sin(4.012*ph)*exp(-t/.045)
        if pedal:
            x+=.21*sin(3.99*ph+.14)*exp(-t/.325)+.27*sin(.996*ph-.63)
            x*=.94+.1*sin(tau*3.15*(t+pos))
        x=np.tanh(.91*x)*(.65+.35*exp(-t/.31))*env(t,.012 if soft else .003,d,.278 if pedal else .121)
        p=(j/(len(notes)-1)-.5)*.86+.13*sin(tau*2.6*(t+pos))
        delay=j*.019 if pedal else j*.002
        add('keys',pos+rand(-.003,.003)+delay,x,.142*g*rand(.9,1.06),p)

def chank(pos,i,d,g=1,up=False):
    # Damp the strings just after the pick goes through the chord.
    t=times(d+.095)
    shape=[[60,64,69,72],[59,62,67,69],[59,62,67,71],[60,64,67,71]][i]
    for j,n in enumerate(shape[::-1] if up else shape):
        ph=tau*hz(n)*rand(.997,1.003)*(t+.00019*(1-exp(-t/.013)))
        x=sin(ph)+.67*sin(2*ph)+.49*sin(3.001*ph)+.32*sin(5.008*ph)+.29*sin(6*ph)
        x=filt(x,'highpass',520)*env(t,.00042,d,.014)*exp(-t/.086)
        x+=.22*noise(t,1100,4800)*exp(-t/.006)*ramp(t/.0008)
        add('keys',pos+j*.004,x,g*.068,.52 if up else -.57)

def chops(b,i,g=1):
    for s,d,v in ([(2,.043,.71),(5,.076,1),(9,.029,.55),(10,.102,.95),(15,.043,.63)]
                  if i%2==0 else [(2,.06,.8),(6,.085,.85),(8,.032,.45),(11,.038,.62),(13,.086,1)]):
        chank(at(b,s),i,d,v*g*.74,s%2)

def stabs(b,i,gain=1):
    for s,d,g in ([(0,2.55,1),(4,.61,.6),(6,1.36,.89),(11,1,.79),(14,1.2,.92)] if i%2==0
                  else [(1,1,.74),(3,1.7,.91),(7,1,.78),(10,2.63,1),(15,.56,.56)]):
        keys(at(b,s),chords[i],d*.125,g*gain)

def pipe(pos,k,d,g=1):
    t=times(d+.31)
    f=hz([96,98,100,101,103,105,107,108][k])
    vib=sin(tau*(4.7+.43*sin(pos))*t)*ramp(t/.18)
    ph=tau*f*(t+.00084*exp(-t/.024)+.000134*vib)
    # Jet noise exciting the bore, plus a glassy, lightly vibrating fundamental.
    air=0
    for m,w in [(1,1),(2,.27),(3,.09)]:
        bw=74*m
        air+=w*noise(t,f*m-bw,f*m+bw)
    body=.203*sin(ph)+.023*sin(2*ph+.7)
    x=(body+(.246+.36*exp(-t/.063))*air)*env(t,.024,d,.051)
    chest=.52*sin(ph/4+.25*sin(ph/4)*exp(-t/.075))+.13*sin(ph/2+.25)
    chest+=.17*noise(t,f/4-32,f/4+32)+.19*noise(t,630,2840)*exp(-t/.069)
    x+=chest*env(t,.025,d,.081)
    x*=(.63+.37*exp(-t/.164))*(1+.067*vib)*ramp((t[-1]-t)/.02)
    g*=1.18-.066*max(k-3,0)
    add('organ',pos,x,.119*g,(k-3)*.065)
    add('organ',pos+.375,x,.012*g,-.66)
    add('organ',pos+.75,x,.006*g,.73)

hook=[[(0,5,2.7),(3,4,1.6),(6,2,3.6),(11,1,1.6),(14,2,1.7)],
      [(2,4,4.4),(9,1,1.4),(11,2,1.55),(14,4,1.55)],
      [(0,5,2.7),(3,4,1.6),(6,2,4.25),(12,1,1.5),(14,0,1.7)],
      [(2,2,3.9),(7,1,1.4),(10,0,4.7)]]

def sing(b,notes,g=1):
    for s,k,d in notes:
        pipe(at(b,s)+.004,k,d*.125,g*(1 if d>2 else .87))

def bloom(pos,d,notes,g=1,reverse=False):
    """A bowed chord swelling in stereo, with a breath at the leading edge."""
    t=times(d)
    u=(t[-1]-t if reverse else t)/d
    vol=ramp(u/.035)*exp(-u*3.5)*ramp((1-u)*4)
    for side in [-1,1]:
        x=0
        for n in notes:
            f=hz(n)*rand(.995,1.005)
            ph=tau*f*(t+.00045*sin(tau*rand(3.9,5.2)*t+rand(0,6)))
            x+=sin(ph)+.43*sin(2*ph)+.22*sin(3*ph)+.12*sin(5*ph)
        x+=noise(t,1200,5400)*(.34+1.3*exp(-u*9))
        add('fx',pos,x*vol,.043*g,side*.78)

def run(b,i,stage):
    """Two interleaved scanners, left and right."""
    seq=[[57,60,64,67,72],[55,59,62,69,71],[55,59,62,64,67],[57,60,64,67,71]][i]
    for s,v in enumerate([0,1,2,4,3,1,2,3,0,2,1,4,3,2,1,2]):
        if stage==1 and s%2: continue
        if b==36 and s>11: break
        t=times(.29)
        ph=tau*hz(seq[v])*t
        x=sin(ph+.84*sin(2*ph)*exp(-t/.053))+.53*sin(ph*2.003)
        x+=.31*sin(ph*4.008)*exp(-t/.071)
        x*=env(t,.003,.023,.048)
        pos=at(b,s,.001)
        p=.63*sin(tau*s/12)
        add('keys',pos,x,[0,.157,.128,.144][stage],p)
        add('keys',pos+.375,x,.044,-p)

def opening():
    for b in range(8):
        i=b%4
        drums(b,2 if b in (3,4) else 3)
        line(b,i,light=b==4)
        stabs(b,i)
        if b not in (3,4): chops(b,i,.96)
        if b==1: keys(at(b,12),[62,67,71],.19,.72)
        if b==2:
            keys(at(b,2),[62,67,71],.115,.62)
            keys(at(b,5),[59,64,67],.232,.78)
            fill(b,[(12,52),(14,48),(15,43)])
        if b==5: tom(at(b,15),55,.48,-.38)
    bloom(0,.96,[64,67,72,81],.67)
    bloom(14,2,[55,60,64,71],1.05,True)
    fill(7,[(4,43),(7,45),(10,48),(12,50),(13,52),(14,55),(15,57)],.71)
    # The red flash, then a suspended dominant and a dead stop.
    kick(16)
    bass(16,29,.83)
    keys(16,[48,57,60,64,67],.65,1.26)
    bloom(16,1.46,[60,64,69,79])
    clap(16.49,.84)
    for s in (8,11,14):
        kick(at(8,s),.79)
        bass(at(8,s),31,.21,.96)
        keys(at(8,s),[53,57,60,62,67],.154,1.04)
    kick(18)
    bass(18,31,1.29,.98)
    keys(18,[53,57,59,64,69],1.28,1.18)
    bloom(18,1.47,[59,62,67,69],.79,True)
    fill(9,[(2,45),(4,48),(6,50),(7,52),(8,55),(9,55),(10,57)])
    for s in (4,8,10,11): clap(at(9,s),.41+s*.033)

def main_four(first):
    bloom(first*2,1.7,[60,64,69,72,79],.85)
    for i in range(4):
        b=first+i
        drums(b)
        line(b,i)
        stabs(b,i)
        chops(b,i)
        sing(b,hook[i])
    if first==10:
        fill(13,[(11,55),(13,50),(14,45),(15,43)],.57)
    else:
        fill(51,[(11,57),(12,55),(14,50),(15,48)],.52)
        fill(52,[(12,52),(14,48),(15,43)],.68)

def verse():
    for i in range(4):
        b=14+i
        drums(b,2,level=.94)
        line(b,i,[38,31,28,33][i],True)
        voicing=[[53,57,60,64],[53,59,62,64],chords[2],chords[3]][i]
        for s,d in ([(0,4.3),(6,1.4),(11,2.7)] if i%2==0 else [(2,1.6),(5,2),(10,3.15)]):
            keys(at(b,s),voicing,d*.125,.83)
        if i==1: chank(at(b,14),1,.056,.53)
    fill(17,[(13,50),(15,45)],.49)

def tv():
    # A bass player trying to wake the needle. Low rim replies on the empty beats.
    for i,pattern in enumerate([
        [(0,33,2),(3,45,1),(6,33,2),(10,40,1),(11,43,1),(14,45,1)],
        [(0,33,2),(3,45,1),(6,33,2),(12,40,1),(14,43,1)],
        [(0,31,2),(3,43,1),(6,31,2),(9,38,1),(10,41,1),(13,43,2)],
        [(0,33,2),(3,45,1),(6,33,2),(11,40,1),(12,43,1),(14,45,1)],
        [(0,33,2),(3,45,1),(6,33,2),(9,43,1),(11,40,1),(14,38,1)]]):
        b=18+i
        drums(b,0,3 if i==4 else 4)
        for s,n,d in pattern: bass(at(b,s) if s else 2*b,n,.115*d,1.12,-5 if s==3 else 0)
        for s in [4,12]:
            if i==4 and s==12: continue
            tom(at(b,s),54,.98,.12)
            clap(at(b,s),.61)
        if i in (1,4):
            fill(b,[(8,61),(10,57)] if i==1 else [(13,50),(15,43)],.72)

def showroom():
    # Six seconds to introduce the eight pipes in pairs, six to make them sing.
    duo=[[(2,0,2.9),(7,1,3.5)],[(1,2,2.6),(6,3,3.4)],
         [(0,4,2.35),(4,5,2.42),(8,6,2.1),(11,7,3.72)]]
    solo=[[(0,5,2.7),(3,4,1.7),(6,2,3.46),(11,3,1.5),(14,5,1.8)],
          [(1,4,2.8),(5,1,2.5),(9,2,1.3),(11,4,1.35),(14,6,1.7)],
          [(0,7,3.5),(5,4,2.5),(9,2,1.6),(12,0,3.2)]]
    bed=[[48,55,59,64],[50,57,60,65],[43,53,59,64],
         [41,52,57,60,67],[43,53,59,62,69],[48,55,59,64,67]]
    for i in range(6):
        b=23+i
        drums(b,1,level=.72 if i<3 else .82)
        keys(b*2,bed[i],1.075,1.08,True)
        keys(at(b,9 if i%2 else 10),bed[i][1:],.54,.92,True)
        sing(b,(duo+solo)[i],.84 if i<3 else 1.08)

def simulation():
    for j in range(8):
        b=29+j
        step=j//2
        i=j%4
        r=[29,31,28,33][i]
        drums(b,[1,1,2,3][step],3 if j==7 else 4,.86+.045*step)
        if step<2:
            for s in [0,2,6,8,10,14]:
                bass(at(b,s),r+(12 if s in [6,14] else 0),.145,.89)
        else: line(b,i)
        if step: run(b,i,step)
        if step<2: keys(2*b,chords[i],1.35,.81,True)
        else: stabs(b,i,.9)
        if step==3: chops(b,i,.79)
    bloom(71.97,1.99,[55,60,64,69,76],.76,True)
    fill(36,[(10,45),(11,48),(12,52),(14,57),(15,60)],.78)

def wall():
    answer=[hook[0],[(0,4,2.7),(4,5,1.36),(6,6,2.2),(10,4,4.3)],
            [(0,2,2.55),(3,1,1.43),(6,0,3.2),(11,1,1.53),(14,2,1.6)],
            [(2,5,4.67),(8,4,1.23),(10,2,3.5)],[(0,1,3.2),(6,2,3.3),(10,4,4.4)]]
    for j,i in enumerate([0,1,2,3,1]):
        b=37+j
        drums(b)
        line(b,i)
        stabs(b,i)
        chops(b,i)
        sing(b,answer[j],.98)
        if j in [0,2,4]: bloom(2*b,1.8,[n+12 for n in chords[i]],.81)
    fill(41,[(9,55),(11,52),(12,50),(14,45)],.79)
    # Peel off the lead, guitar, backbeat and then bass.
    for i in range(4):
        b=42+i
        drums(b,[3,3,1,0][i],level=1-.055*i)
        if i<3: line(b,i,light=i==2)
        if i==0: chops(b,i,.84)
        if i<3: stabs(b,i,.94)
        else: keys(90,[45,55,59,60,64],1.83,.99,True)

def tender():
    for pos,notes,d,g in [(92,[41,48,57,60,64],1.7,1.12),(92.38,[67,72],1.23,.68),
                          (93.86,[40,50,55,59,67],.96,1.02),(94.28,[62,71],.47,.65),
                          (95.05,[38,48,53,57,64,69],.76,1.05),
                          (96,[43,53,57,60,67],1.02,1.12),
                          (97.06,[43,53,59,64],.58,1.01)]:
        keys(pos,notes,d,g,True)

def cadence():
    kick(106,.84)
    bass(106,36,.54,.95)
    keys(106,[48,55,59,62,64,67],.88,1.01,True)
    pipe(106,0,.61,1.03)
    bloom(106,1.85,[55,64,67,72],.6)

def room(bus,length,amount,predelay,cutoff):
    # Diffuse stereo tails with sparse early reflections.
    y=out[bus]
    t=times(length)
    dry=y.mean(axis=1)
    for ch in range(2):
        ir=noise(t,320,cutoff)*exp(-6.91*t/length)*ramp(t/.009)
        ir/=np.linalg.norm(ir)
        for delay,level in [(.007,.48),(.019,.38),(.043,.24)]:
            ir[int(sr*delay*rand(.82,1.2))]+=level
        k=round(sr*predelay)
        y[k:,ch]+=amount*signal.oaconvolve(dry,ir.astype('f'))[:len(y)-k]

def rotary():
    # Opposed short modulated delays on the piano amp, above the left hand.
    y=out['keys']
    dry=filt(y.mean(axis=1),'highpass',260)
    for i in range(0,len(dry),sr):
        idx=i+np.arange(sr)
        sweep=sin(tau*.57*idx/sr)+.23*sin(tau*2.4*idx/sr)
        for ch,sign in enumerate([-1,1]):
            delay=sr*(.012+sign*.00172*sweep)
            u=idx-delay
            k=np.floor(u).astype(int)
            a=dry[k]+(dry[k+1]-dry[k])*(u-k)
            y[i:i+sr,ch]+=.235*a*(k>=0)

def mixdown():
    rotary()
    room('clap',.53,.22,.009,6500)
    room('hats',.35,.114,.006,7400)
    room('keys',1.09,.194,.014,4200)
    room('organ',1.84,.34,.032,5100)
    room('fx',1.28,.16,.023,5400)
    out['bass']*=duck[:,None]
    out['keys']*=(.43+.57*duck[:,None])
    for name,y in out.items():
        # Keep the editorial spaces clear, including reverb returns.
        def blank(a,b):
            i,j=round(a*sr),round(b*sr)
            y[i-2400:i]*=np.linspace(1,0,2400)[:,None]
            y[i:j]=0
        blank(19.5,20)
        if name in ('clap','kick','bass'):
            a=36*sr
            z=y[a:46*sr]
            z[:]=filt(z,'lowpass',755,6)
            z[-800:]*=np.linspace(1,0,800)[:,None]
        else: blank(36,46)
        if name!='keys': blank(92,98)
        y[-sr:]*=ramp(np.linspace(2,-.12,sr))[:,None]
    master=sum(out.values())
    # BS.1770 K weighting, stereo, 400 ms blocks with 75% overlap
    def loud(x):
        h=signal.lfilter([1.53512486,-2.69169619,1.19839281],[1,-1.69065929,.73248077],x,axis=0)
        h=signal.lfilter([1,-2,1],[1,-1.99004745,.99007225],h,axis=0)
        power=(h*h).reshape(-1,4800,2).sum(2).mean(1)
        blocks=np.convolve(power,np.ones(4)/4,'valid')
        return -.691+10*np.log10(np.mean(blocks[blocks>max(1e-7,.1*blocks.mean())])+1e-14)
    ref=slice(20*sr,28*sr)
    scale=10**((-14-loud(master[ref]))/20)
    print('Gain',scale,'raw peak',abs(master).max()*scale)
    # Share a lookahead gain envelope across all stems.
    peaks=np.max(abs(master).reshape(-1,240*2),axis=1)*scale
    control=np.minimum(1,.867/np.maximum(peaks,.0001))
    for i in range(1,len(control)):
        control[i]=min(control[i],.93*control[i-1]+.07)
    for i in range(len(control)-2,-1,-1):
        control[i]=min(control[i],control[i+1]+.111)
    gain=scale*np.interp(np.arange(len(master))/240,np.arange(len(peaks)),np.minimum(control,np.roll(control,1)))
    (root/'stems').mkdir(exist_ok=True)
    master.fill(0)
    for name,y in out.items():
        y*=gain[:,None]
        master+=y
        wavfile.write(root/'stems'/(name+'.wav'),sr,y)
        print(name,round(np.std(y[ref]),4))
    wavfile.write(root/'mix.wav',sr,master)
    cues=[0,6,14,16,20,28,36,46,52,58,62,66,70,74,84,92,98,106,108]
    for l,r in zip(cues,cues[1:]):
        print(l,r,round(loud(master[sr*l:sr*r]),2),'LUFS')
    print('peak dB',20*np.log10(abs(master).max()),'seconds',perf_counter()-begin)

def compose():
    start()
    opening()
    main_four(10)
    verse()
    tv()
    showroom()
    simulation()
    wall()
    tender()
    main_four(49)
    cadence()
    mixdown()

if __name__=='__main__':
    compose()
