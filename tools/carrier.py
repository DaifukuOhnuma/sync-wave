"""Carrier / Glass Meridian. Original score and instrument session.
Run at repository root with Python 3.12, numpy, scipy and ffmpeg + libopus.
"""
import math, json, hashlib, subprocess, sys
from pathlib import Path
from functools import lru_cache
import numpy as np
from scipy import signal
from scipy.io import wavfile

R, BEAT, BAR, N = 48000, 22500, 90000, 176*90000
out, work = Path('public/audio'), Path('work/session')
for d in [out, work,Path('docs/qa/m1/listen')]:
    d.mkdir(parents=True, exist_ok=True)
rs = np.random.default_rng(2429)
sin, pi = np.sin,np.pi
def time(seconds): return np.arange(round(seconds*R))/R
def freq(note): return 440*2**((note-69)/12)
def noise(t): return rs.normal(0,1,len(t))
def filt(x,hz,kind='lowpass',order=2):
    return signal.sosfilt(signal.butter(order,hz,kind,fs=R,output='sos'),x,axis=0).astype('f')
def env(t,attack,release):
    return np.minimum(1,t/attack)*np.minimum(1,np.maximum(0,t[-1]-t)/release)
def ring(t,f):
    return sin(2*pi*f*t)
def write24(path,x):
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar','48000','-ac',str(x.shape[1]),'-i','-','-c:a','pcm_s24le',str(path)],input=x.astype('<f4').tobytes(),check=True)
def encode(path,x,rate):
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar','48000','-ac',str(x.shape[1]),'-i','-','-c:a','libopus','-b:a',str(rate)+'k','-application','audio','-vbr','on',str(path)],input=x.astype('<f4').tobytes(),check=True)

# Tune the kick tail down to G1, leaving the D/A offbeats to the bass.
@lru_cache(220)
def drum(k,v=0):
    t=time({'kick':.49,'clap':.46,'ride':1.7,'open':.34,'clave':.24,'tick':.065,'snap':.19,'tom':.48}.get(k,.13))
    x=noise(t)
    if k=='kick':
        p=2*pi*(48.99*t+2.3*(1-np.exp(-t*38))+.64*(1-np.exp(-t*420)))
        y=np.tanh(1.65*sin(p)+.17*sin(2*p+.35))*np.exp(-t*6.4)+.24*filt(x,6000)*np.exp(-t*490)
    elif k in ['clap','snap']:
        a=np.exp(-t*15)*.58
        for i in [0,.009,.017,.026]:
            a+=np.where(t>=i,np.exp(-np.maximum(0,t-i)*325),0)
        y=filt(x,[960,10600],'bandpass')*a+.21*ring(t,171+v)*np.exp(-t*21)
        if k=='snap': y+=.63*sin(2*pi*211*t+1.3*(1-np.exp(-t*200)))*np.exp(-t*24)
    elif k in ['tom','clave']:
        f=(110 if k=='tom' else 880)*2**(v/12)
        y=sin(2*pi*f*t+2.5*(1-np.exp(-t*100)))*np.exp(-t*(10 if k=='tom' else 33))+.23*ring(t,f*2.67)*np.exp(-t*56)
    else:
        metal=sum(np.sign(ring(t,j*(1+v*.007))) for j in (412,623,753,904,1281,1531))
        x=filt(x+.26*metal,6400+v*180,'highpass')
        y=(x+.28*filt(x,[7900,10500],'bandpass'))*np.exp(-t*{'ride':3.2,'open':14,'tick':92}.get(k,46))
    y*=env(t,.00065,.023)
    return (y/np.max(np.abs(y))).astype('f')

@lru_cache(290)
def voice(k,n,length=4,v=0):
    t=time(length*BEAT/R/4)
    f=freq(n); p=2*pi*f*t
    if k=='bass':
        pl=p+.27*(1-np.exp(-t*90))
        y=np.tanh(1.55*sin(pl)+(.35+.6*np.exp(-t*34))*sin(2*pl+.13)+.21*sin(3*pl)*np.exp(-t*12))
        y*=env(t,.004,.027)*(.56+.44*np.exp(-t*14))
    elif k in ('bell','key','air'):
        # Inharmonic tine strike, sympathetic partials and a damped soundboard.
        index={'key':1.05,'bell':2.38,'air':.53}[k]
        y=sin(p+index*sin(p*2.003)*np.exp(-t*12))*np.exp(-t*2.2)
        for ratio,amp,dec in [(1.002,.27,1.8),(2,.35,5),(3.012,.19,6),(4.02,.12,11),(6.91,.065,16)]:
            y+=amp*sin(p*ratio+.05)*np.exp(-dec*t)
        y+=.13*filt(noise(t),2100)*np.exp(-t*155)
        y*=env(t,.006 if k!='bell' else .0018,.09)
    elif k=='reed':
        # Wide breath, slow vibrato, a pair of shifting vowel formants.
        y=np.zeros_like(p)
        for i in range(1,min(22,int(15000/f))):
            gain=.9*np.exp(-((f*i-670)/234)**2)+.6*np.exp(-((f*i-1260)/200)**2)+.34*np.exp(-((f*i-2430)/350)**2)
            y+=(gain+.25)*sin(i*(p+.12*sin(t*31))+.31*i)/i**.72
        y+=.035*filt(noise(t),[1300,4200],'bandpass')
        y*=env(t,.045,.12)
    else:
        # Band-limited detuned partial bank; the upper cutoff closes after each strike.
        lead=k=='lead'
        y=np.zeros_like(p)
        for j,cents in enumerate((-9,-3,0,6,11) if not lead else (-6,0,7)):
            q=p*2**(cents/1200)+(v*.1+j*.17)+.14*sin(t*4.7+j)
            for i in range(1,min(14,int(15000/f))):
                y+=sin(i*q)*np.exp(-t*i*(1.45 if lead else .15))/i**1.21
        y=np.tanh(y*.45)*env(t,.009 if lead else .115,.085 if lead else .36)
    return y.astype('f')
def space(x,decay,amount,echo):
    # Early reflections, diffuse late field, alternating dotted eighth echoes.
    t=time(decay)
    for side in range(2):
        ir=filt(noise(t),[290,6400-800*side],'bandpass')*np.exp(-t*5.2/decay)*env(t,.046,.09)
        ir[:int((.017+side*.012)*R)]=0
        ir=(ir/np.linalg.norm(ir)).astype('f')
        x[:,side]+=signal.oaconvolve(x[:,side],ir)[:N]*amount
    dry=x.copy()
    for j in range(1,6):
        offset=round(j*.75*BEAT)
        x[offset:]+=echo*(.51**(j-1))*dry[:-offset,::-1 if j%2 else 1]
    return x

# Close voicings for a common top line across roots. C# in A7 is a real leading tone.
voicings={
 'Dm9':(38,[53,57,60,64,69]),'Bbmaj7':(34,[53,57,62,65,69]),
 'Fadd9':(41,[53,57,60,67,72]),'C6/9':(36,[52,55,57,62,67]),
 'Gm9':(31,[53,57,58,62,67]),'A7sus':(33,[52,55,57,62,64]),
 'A7':(33,[52,55,57,61,64]),'Dm11':(38,[53,55,60,62,69]),
 'Ebmaj7':(39,[51,55,58,62,67]),'Dm6/9':(38,[53,57,59,64,69]),
 'Dadd9':(38,[54,57,62,64,69]),'Am7':(33,[52,55,57,60,64])}
progressions=[
 'Dm9 Dm11 Bbmaj7 Dm9','Dm9 Bbmaj7 Gm9 A7sus',
 'Dm9 Dm9 Bbmaj7 C6/9','Dm9 Bbmaj7 Gm9 Am7','Dm9 Bbmaj7 Fadd9 A7sus',
 'Dm9 Bbmaj7 Fadd9 C6/9','Gm9 Dm9 Bbmaj7 A7','Dm9 Fadd9 C6/9 Gm9','Bbmaj7 C6/9 Gm9 A7',
 'Dm9 Bbmaj7 Fadd9 C6/9','Gm9 Dm9 Bbmaj7 A7','Dm11 Fadd9 C6/9 Gm9','Bbmaj7 Am7 Gm9 A7sus',
 'Dm11 Dm9 Bbmaj7 Gm9','Ebmaj7 Bbmaj7 Gm9 A7sus','Dm9 Ebmaj7 A7sus A7',
 'Dm9 Ebmaj7 Dm11 A7','Dm9 Bbmaj7 Gm9 A7','Dm11 Ebmaj7 Bbmaj7 C6/9','Gm9 Bbmaj7 A7sus A7',
 'Dm9 Bbmaj7 Fadd9 C6/9','Gm9 Dm6/9 Dadd9 Dadd9']
chords=[k for row in progressions for k in row.split() for _ in range(2)]
harmony=[]
for b,k in enumerate(chords):
    bass,notes=voicings[k]
    if b%2==0:
        harmony.append(dict(kind='harmony',id='h'+str(b),tick=b*3840,name=k,bass=bass,notes=sorted(set(60+n%12 for n in notes+[bass]))+[72+bass%12],density=3 if b<16 or 104<=b<120 else 6))
tracks=['Drums','Percussion','Bass','Harmony','Motif','Atmosphere','Prism','Array']
levels=[.143,.040,.103,.064,.064,.042,.044,.052]
mix=np.zeros((N,2),'f')
assets=[];clips=[]
def manifest(path,y,kind,beats,root=None,tail=0):
    peak=np.max(abs(y),axis=1)
    peaks=[round(float(np.max(v)),3) for v in np.array_split(peak,160)]
    assets.append(dict(id=path.stem,path='audio/'+path.name,kind=kind,beats=beats,bpm=128 if beats else None,meter='4/4',key='D minor' if beats else None,root=root,rate=R,frames=len(y),channels=y.shape[1],gain=1,tail=tail,loopStart=0,loopEnd=len(y)-tail,peaks=peaks,author='Sync-wave / Glass Meridian',license='CC0-1.0',sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
def arrange(track):
    y=np.zeros((N,2),'f')
    def put(pos,sample,amp,pan=0):
        i=round(b*BAR+pos*BAR/16)
        m=min(N-i,len(sample))
        if m>0:
            y[i:i+m,0]+=sample[:m]*amp*math.sqrt(1-pan)
            y[i:i+m,1]+=sample[:m]*amp*math.sqrt(1+pan)
    def note(pos,k,n,l,a,p=0,v=0):put(pos,voice(k,n,l,v),a,p)
    def hit(pos,k,a,p=0,v=0):put(pos,drum(k,v),a,p)
    for b,ch in enumerate(chords):
        root,ns=voicings[ch]
        j=b%8; phrase=b//8
        intro=b<16; peak=72<=b<104; null=104<=b<128; boss=128<=b<160; end=b>=160
        drive=16<=b<104 or 128<=b<160
        cut=b in (15,39,71,103,127,159,167)
        fill=j==7
        if track=='Drums':
            kicks=[0,4,8,12] if drive else [0,8] if 8<=b<16 or 120<=b<128 or 160<=b<168 else [0] if b<8 and b%2==0 else []
            if boss and j in (2,6):kicks=[0,3,6,10,12]
            for i in kicks:
                if not cut or i<9:hit(i,'kick',1 if drive else .72)
            if drive and b>=24:
                for i in (4,12):
                    if not cut or i<10:hit(i+.041,'clap',.57+.04*(j%3),.09,j%3)
                if j in (2,6):hit(14.12,'snap',.28,-.34,1)
            if fill and not 104<=b<118 and b<168:
                for i in range(4 if not cut else 6):
                    hit(12+i*.5,'tom' if i%2 else 'snap',.22+.045*i,(i-2)*.23,[0,2,5,7,9,12][i])
        if track=='Percussion':
            if b<4 or 104<=b<112 or b>=172:continue
            for i in range(16):
                if cut and i>=12:break
                swing=.114 if i%2 else 0
                if i%4==2 and drive:hit(i+.019,'open' if (j+i)%3 else 'hat',.84,.16,i%3)
                elif (peak or boss or 56<=b<72 or 120<=b<128) and (i+phrase)%5:
                    hit(i+swing,'hat',.25+.1*((i+1)%3),.48*sin(i),i%4)
                elif i in (3,6,11,14):hit(i+swing,'tick',.49,-.53,j%4)
            if (peak or 144<=b<160) and j in (0,4):hit(0,'ride',.71,-.4)
            for i in ([1,7,10,13] if j%2 else [3,9,15]):
                hit(i+.08,'clave',.13 if drive else .08,sin(i)*.74,[0,5,7][i%3])
        if track=='Bass':
            if b<8 or b>=172:continue
            if not drive:
                if b%2==0:note(0,'bass',root,15,.73)
                if null and b>=118:note(10,'bass',root,5,.7)
                continue
            rhythm=[(2,2),(6,2),(10,2),(14,2)]
            if j%2 or peak:rhythm=[(1.5,2.5),(5,1),(6.5,1.5),(9.5,2),(13,1),(14,1.9)]
            if boss:rhythm=[(1,2),(4,1),(6,1.5),(8,1),(10,2),(13,1),(14.5,1.5)]
            for i,(pos,l) in enumerate(rhythm):
                if cut and pos>=9:break
                step=12 if (i+j)%5==3 else 7 if i==len(rhythm)-1 and j in (1,5) else 0
                note(pos,'bass',root+step,l,1 if step==0 else .66)
        if track=='Harmony':
            if b%2==0:
                for i,n in enumerate(ns):
                    note(i*.035,'pad',n,34 if b<172 else 31,(.49 if intro else .84) *(.66 if i==4 else 1),.76*sin(i*4),i)
                if null or end or b in (0,8,12):
                    for i,n in enumerate(ns[1:]):note(.23*i,'key',n,15,.49,.45*cosine(i))
            if drive and j in (1,3,6):
                for pos in ([6,11] if peak else [3]):
                    for i,n in enumerate(ns[1:4]):note(pos,'lead',n,2.4,.32,(i-1)*.54)
        if track=='Motif':
            # Three + three + two, followed by a longer descending response.
            if intro or null or end:
                if j in (0,2,4,6):
                    for i,(pos,idx) in enumerate([(0,3),(3,4),(6,2),(10,1)]):
                        if (b<8 or b>=172) and i>1:break
                        note(pos,'air' if end else 'bell',ns[idx]+(12 if i<3 else 0),16,.81-i*.07,(-1)**i*.34)
                elif b>=110 and b<168:note(6,'reed',ns[2]+12,9,.73,.18)
            elif b<40:
                if j%2==0 or j==5:
                    for pos,idx in [(2,3),(5,4),(8,2)]:note(pos,'key',ns[idx]+12,7,.68,-.23+pos*.05)
            else:
                motif=[(0,3,3),(3,4,2),(6,2,4),(11,1,2),(14,2,2)] if j%2==0 else [(2,3,5),(8,1,3),(11,0,4)]
                if j==6:motif=[(0,1,4),(5,2,2),(8,3,3),(11,4,4)]
                if boss:motif=[(0,1,2),(3,1,1),(5,3,3),(10,2,2),(13,4,2)] if j%2==0 else [(0,3,6),(7,2,2),(10,1,5)]
                for pos,idx,d in motif:
                    if cut and pos>4:break
                    n=ns[idx]+(0 if boss and b<144 else 12)
                    note(pos,'lead' if peak or boss or 48<=b<56 else 'bell',n,d+.7,.86 if pos in (0,2) else .69,.23*sin(pos+phrase))
                    if j in (4,5) or b>=144:note(pos,'key',n-12,d+3,.52,-.22)
        if track=='Atmosphere':
            if b%4==0:
                t=time(7.5)
                air=filt(noise(t),[500+phrase*17,6000],'bandpass')
                put(0,air*env(t,2.9,3.9),.058,.43*sin(b))
                note(0,'reed',ns[1],30,.48,.47)
                note(0,'pad',root+12,40,.49,-.37)
            if cut or b in (7,31,55,87,119,143,151):
                t=time(1.87)
                put(0,filt(noise(t),[680,10300],'bandpass')*env(t,1.75,.12)**3,.42,-.22)
            if b in (0,16,40,72,104,128,144,160):
                t=time(2.3)
                put(0,filt(noise(t),[400,7100],'bandpass')*np.exp(-t*1.7)*env(t,.003,.06),.47,.14)
                put(0,ring(t,73.42)*np.exp(-t*2)*env(t,.04,.2),.65)
        if track=='Prism' and (b>=24 and b<104 or 120<=b<168):
            for i,idx in enumerate(([1,3,4,2,3,1,4,3] if j%2 else [0,2,4,3,1,3,2,1])):
                if i%2==1 and (not peak and not boss or cut):continue
                note(i*2+1.05,'bell',ns[idx]+12,3,.65+.17*sin(i),.77*sin(i*4))
        if track=='Array':
            if 64<=b<104 or 112<=b<168:
                if j in (0,2,5,6):
                    for pos,i,l in [(0,2,6),(7,3,4),(12,1,4)]:note(pos,'reed',ns[i]+(12 if end else 0),l,.76,.41*sin(pos+2))
                if boss or b in (126,127):
                    for i in range(4 if j!=7 else 12):hit(4+i*(3 if j!=7 else 1),'tom',.53 if i%3 else .78,.43*sin(i),[0,5,7,0][i%4])
    return y
def cosine(i):return np.cos(i)

def produce():
    for i,tr in enumerate(tracks):
        cache=work/(tr+'.npy')
        if cache.exists() and '--remix' in sys.argv: y=np.load(cache)
        else:
            y=arrange(tr)
            if i in (0,2):y=y[:,:1].copy()
            else:y=space(y,[0,.76,0,3.7,2.3,4.7,1.6,2.2][i],[0,.12,0,.22,.18,.34,.16,.23][i],[0,.087,0,.14,.29,.16,.194,.23][i])
            y=filt(y,[24,580,29,153,205,131,380,98][i],'highpass')
            if i>=2:
                # Kick side-chain opens on offbeats. Release to the downbeat in the breakdown.
                duck=1-(.69 if i==2 else .32)*np.exp(-np.arange(BEAT)/4200)*np.minimum(1,np.arange(BEAT)/144)
                for b in [*range(16,104),*range(128,160)]:
                    y[b*BAR:(b+1)*BAR]*=np.tile(duck,4)[:,None]
            y[:240]*=np.linspace(0,1,240)[:,None]
            y[-3*R:]*=np.linspace(1,0,3*R)[:,None]**2
            np.save(cache,y)
        rms=np.sqrt(np.mean(y.reshape(176,-1)**2,axis=1))
        y*=levels[i]/np.percentile(rms,88)
        y=.81*np.tanh(y/.81)
        print(tr,'peak',np.abs(y).max(),'rms',np.sqrt(np.mean(y*y)),flush=True)
        write24(work/(tr+'.wav'),y)
        mix[:]+=y*[1,.84,1,1,1,.89,.49,.82][i]
        for b in range(0,176,8):
            piece=y[b*BAR:(b+8)*BAR+960]
            if np.max(np.abs(piece))<.0003:continue
            path=out/(tr+str(b)+'.ogg')
            encode(path,piece,[100,128,92,152,144,128,112,128][i])
            manifest(path,piece,'stem',32,tail=len(piece)-8*BAR)
            clips.append(dict(id='c'+path.stem,asset=path.stem,kind='clip',track=tr,offset=0,tick=b*3840,length=8*3840,loop=False,gain=1,fadeIn=.02,fadeOut=.02))
    # Performance instrument multisamples; fast response is separate from grid notes.
    for name,key,root,kind in [('grain','key',60,'note'),('glass','bell',72,'note'),('voice','reed',67,'note'),('round','bass',43,'note'),('pluck','lead',62,'note'),('tap','tick',None,'ui'),('burst','clap',None,'hit'),('roll','tom',None,'hit'),('metal','open',None,'hit'),('rim','clave',None,'hit'),('snap','snap',None,'hit'),('rise','ride',None,'hit')]:
        path=out/(name+'.wav')
        x=voice(key,root,6) if root else drum(key)
        x=(x*.69/np.max(np.abs(x)))[:,None]
        wavfile.write(path,R,np.int16(x*32767))
        manifest(path,x,kind,0,root)
    # Seamless two-bar workshop loop.
    loop=np.load(work/'Drums.npy')[48*BAR:50*BAR,:1].copy()
    loop*=.42/np.max(abs(loop))
    loop[:96]*=np.linspace(0,1,96)[:,None];loop[-96:]*=np.linspace(1,0,96)[:,None]
    wavfile.write(out/'Workshop.wav',R,np.int16(loop*32767))
    manifest(out/'Workshop.wav',loop,'loop',8)
    Path('public/session.json').write_text(json.dumps(dict(assets=assets,events=clips+harmony,tracks=[dict(id=k,name=k,bus='Music',gain=[1,.84,1,1,1,.89,1,1][i],send=0,variation=['base','base','base','base','base','base','extra','boss'][i]) for i,k in enumerate(tracks)]),separators=(',',':')))
    render_reference()
def render_reference():
    # Soft shoulder above -5 dB, no oversampling or loudness normalisation.
    x=mix*1.04
    y=np.sign(x)*np.where(abs(x)<.55,abs(x),.55+.295*np.tanh((abs(x)-.55)/.295))
    assert np.isfinite(y).all()
    print('Mix peak',np.max(abs(y)),'rms',np.sqrt(np.mean(y*y)),flush=True)
    write24(work/'reference-mix.wav',y)
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(work/'reference-mix.wav'),'-c:a','libmp3lame','-b:a','224k','docs/qa/m1/listen/reference-mix.mp3'],check=True)
if __name__=='__main__':produce()
