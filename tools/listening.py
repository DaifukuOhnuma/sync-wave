"""Create the listening set from tools/soak.mjs browser captures at identical gain."""
from pathlib import Path
import json, subprocess, shutil
root=Path('work/capture')
qa=Path('docs/qa/m1')
logs=json.loads((root/'soak.json').read_text())
assert len(logs)==3 and all(x['metrics']['result']=='clear' for x in logs)
shutil.copy(root/'soak.json',qa/'soak.json')
for src,dest in [(f'game-{mode}',f'game-{mode}') for mode in ['low','normal','high']]+[('boss-normal','boss-transition')]:
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(root/(src+'.webm')),'-vn','-af','asetpts=N/SR/TB,volume=-1.5dB','-c:a','libmp3lame','-b:a','224k',str(qa/'listen'/(dest+'.mp3'))],check=True)

repeat = Path('work/confirm')
if (repeat / 'soak.json').exists():
    data = json.loads((repeat / 'soak.json').read_text())
    if data[0]['name'] == 'high' and data[0]['metrics']['result'] == 'clear':
        shutil.copy(repeat/'soak.json',qa/'high-recheck.json')
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(repeat/'game-high.webm'),'-vn','-af','asetpts=N/SR/TB,volume=-1.5dB','-c:a','libmp3lame','-b:a','224k',str(qa/'listen'/'game-high-recheck.mp3')],check=True)
