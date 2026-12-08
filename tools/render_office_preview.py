from pathlib import Path
from PIL import Image
import json,subprocess
root=Path(__file__).resolve().parents[1];out=root/'exports';out.mkdir(exist_ok=True)
meta=json.loads((root/'assets/office-mouths/manifest.json').read_text())
images={k:Image.open(root/'assets'/v).convert('RGB') for k,v in {'stand':'office-standing.webp','arrive':'office-arrival.webp','desk':'office-officer-closeup.webp'}.items()}
sheets={k:Image.open(root/v['src']) for k,v in meta.items()}
proc=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pixel_format','rgb24','-video_size','836x470','-framerate','12','-i','-','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(out/'office-talking.mp4')],stdin=subprocess.PIPE)
frames=[]
for n in range(144):
 t=n/12;shot='stand' if t<5 else 'arrive' if t<10 else 'desk';who='ananya' if t<2.5 or 5<=t<7.5 else 'officer'
 im=images[shot].copy();v=meta[shot+'-'+who];w,h=v['width'],v['height'];seq=[1,2,3,4,2,0,6,5,7,2,1,4,3,0];f=seq[int(t*10)%len(seq)]
 patch=sheets[shot+'-'+who].crop((f*w,0,(f+1)*w,h));im.paste(patch,(v['x'],v['y']),patch)
 im=im.resize((836,470),Image.Resampling.LANCZOS);proc.stdin.write(im.tobytes());frames.append(im)
proc.stdin.close();assert proc.wait()==0
frames[0].save(out/'office-talking.gif',save_all=True,append_images=frames[1:],duration=83,loop=0,optimize=True)
print('Rendered MP4 and GIF:',out)
