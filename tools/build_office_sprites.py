"""Build local mouth sprite sheets from original illustration patches. No generative services."""
from pathlib import Path
import json, math
import cv2
import numpy as np
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/office-mouths'
OUT.mkdir(exist_ok=True)
# mouth corners and lower-lip extent, in the 1672 x 941 source image.
RIGS=[('stand','ananya','office-standing.webp',(538,135,569,136,146)),('arrive','ananya','office-arrival.webp',(540,139,571,137,151)),('stand','officer','office-standing.webp',(1170,200,1207,205,216)),('arrive','officer','office-arrival.webp',(1168,199,1205,205,223)),('desk','officer','office-officer-closeup.webp',(953,229,1012,237,252))]
SHAPES=['rest','closed','small','wide','ee','oh','oo','teeth']
def bez(p,n=25):
 return [((1-t)**3*p[0][0]+3*(1-t)**2*t*p[1][0]+3*(1-t)*t*t*p[2][0]+t**3*p[3][0],(1-t)**3*p[0][1]+3*(1-t)**2*t*p[1][1]+3*(1-t)*t*t*p[2][1]+t**3*p[3][1]) for t in np.linspace(0,1,n)]
meta={}; previews=[]
for shot,who,src,(x1,y1,x2,y2,bot) in RIGS:
 im=Image.open(ROOT/'assets'/src).convert('RGB'); pad=9
 box=(x1-pad,min(y1,y2)-5,x2+pad,bot+10); x,y,xx,yy=box; w,h=xx-x,yy-y
 original=im.crop(box); a=np.array(original); mask=np.zeros((h,w),np.uint8)
 # Only erase lips below the upper edge, retaining the officer's moustache.
 pts=np.array([(x1-x-2,y1-y),(x2-x+2,y2-y),(x2-x+1,bot-y),(x1-x-1,bot-y)],np.int32)
 cv2.fillConvexPoly(mask,pts,255)
 skin=np.median(a[max(0,bot-y+2):min(h,bot-y+6),8:-8],axis=(0,1))
 fill=np.zeros_like(a,dtype=float)+skin
 alpha=cv2.GaussianBlur(mask.astype(float)/255,(5,5),.8)[...,None]
 clean=Image.fromarray(np.uint8(a*(1-alpha)+fill*alpha))
 frames=[]
 for name in SHAPES:
  if name=='rest': frames.append(original.convert('RGBA')); continue
  s=4; f=clean.resize((w*s,h*s),Image.Resampling.LANCZOS).convert('RGBA'); d=ImageDraw.Draw(f)
  width=x2-x1; cx=(x1+x2)/2-x; cy=(y1+y2)/2-y
  fac={'closed':.94,'small':.82,'wide':.96,'ee':1,'oh':.64,'oo':.45,'teeth':.92}[name]
  dep={'closed':.035,'small':.20,'wide':.40,'ee':.19,'oh':.42,'oo':.29,'teeth':.14}[name]*width
  l=(cx-width*fac/2,cy-(y2-y1)*fac/2); r=(cx+width*fac/2,cy+(y2-y1)*fac/2)
  upper=bez([l,(cx-width*.20,cy+width*.12),(cx+width*.20,cy+width*.10),r])
  lower=bez([r,(cx+width*.22,cy+dep),(cx-width*.25,cy+dep),l])
  poly=[(round(px*s),round(py*s)) for px,py in upper+lower]
  d.polygon(poly,fill='#54251e')
  d.line(poly+[poly[0]],fill='#96482f',width=max(2,round(s*.65)))
  if name not in ['closed','oo']:
   teeth=upper+list(reversed([(px,py+min(width*.075,dep*.28)) for px,py in upper]))
   d.polygon([(round(px*s),round(py*s)) for px,py in teeth],fill='#fff0d7')
  if name in ['wide','oh']:
   d.line([(round(px*s),round((py-1)*s)) for px,py in lower[6:-6]],fill='#cf7865',width=3*s)
  frames.append(f.resize((w,h),Image.Resampling.LANCZOS))
 sheet=Image.new('RGBA',(w*len(frames),h));
 for i,f in enumerate(frames):sheet.paste(f,(w*i,0))
 key=shot+'-'+who;sheet.save(OUT/(key+'.png'))
 meta[key]={'x':x,'y':y,'width':w,'height':h,'frames':SHAPES,'src':'assets/office-mouths/'+key+'.png'}
 preview=Image.new('RGB',(w*8,h+20),'#ffffff');preview.paste(sheet,(0,20));ImageDraw.Draw(preview).text((0,0),key,fill='black');previews.append(preview)
(OUT/'manifest.json').write_text(json.dumps(meta,indent=2))
canvas=Image.new('RGB',(max(p.width for p in previews),sum(p.height for p in previews)),'white');y=0
for p in previews:canvas.paste(p,(0,y));y+=p.height
canvas.resize((canvas.width*2,canvas.height*2)).save(OUT/'contact-sheet.png')
print(json.dumps(meta))
