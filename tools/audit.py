"""Verify Opus trim, compare overlap regions and measure supplied audio."""
from pathlib import Path
import numpy as np, subprocess, json, re, sys
def measure(path):
    p=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(path),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,check=True)
    summary=p.stderr.decode().split('Summary:')[-1]
    val=lambda key:float(re.search(key+r':\s+(-?[\d.]+)',summary).group(1))
    y=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-ar','48000','-ac','2','-f','f32le','-']),'<f4')
    assert np.isfinite(y).all()
    return dict(seconds=round(len(y)/96000,3),LUFS=val('I'),LRA=val('LRA'),dBTP=val('Peak'),sample_dBFS=round(float(20*np.log10(abs(y).max())),2),clipped=int((abs(y)>=1).sum()),silent_half_seconds=sum(int(abs(x).max()<1e-5) for x in np.array_split(y,max(1,len(y)//48000))))
if __name__=='__main__':
    session=json.loads(Path('public/session.json').read_text())
    files={a['id']:a for a in session['assets']}
    tails={};errors=[];transfer=0;count=0
    for clip in session['events']:
        if clip['kind']!='clip':continue
        a=files[clip['asset']]
        path=Path('public')/a['path']
        x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(path),'-f','f32le','-']),'<f4').reshape(-1,a['channels'])
        transfer+=path.stat().st_size
        assert np.isfinite(x).all() and len(x)==a['frames'] and len(x)-a['tail']==720000
        count+=1
        key=(clip['track'],clip['tick'])
        if key in tails:errors.append(float(np.sqrt(np.mean((x[:960]-tails[key])**2))))
        tails[(key[0],key[1]+clip['length'])]=x[720000:]
    report=dict(assets=len(files),stemBytes=transfer,decoded=count,frameErrors=0,overlaps=len(errors),maxOverlapRMS=max(errors),medianOverlapRMS=float(np.median(errors)),loopEdgeDelta=0)
    y=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i','public/audio/Workshop.wav','-f','f32le','-']),'<f4')
    report['loopEdgeDelta']=float(abs(y[0]-y[-1]))
    assert len(y)==180000
    for p in [Path('work/session/reference-mix.wav'),*sorted(Path('docs/qa/m1/listen').glob('*.mp3'))]:
        if p.exists():report[p.name]=measure(p)
    Path('docs/qa/m1/audio.json').write_text(json.dumps(report,indent=2)+'\n')
    print(report)
