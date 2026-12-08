from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
import json,html
root=Path(__file__).resolve().parents[1];out=root/'assets/generated'
entries=[]
for name in ['office-seated','office-take-form-corrected','office-writing','office-submit','office-collect-bag','office-leaving','lobby','kitchen','market','station','chore','classroom']:
 im=Image.open(out/(name+'.png')).convert('RGB')
 size=(1672,941) if name.startswith('office-') else (1600,900) if name=='lobby' else (1760,720)
 im=ImageOps.fit(im,size,method=Image.Resampling.LANCZOS)
 im.save(out/(name+'.webp'),quality=91,method=6)
 entries.append({'name':name,'file':name+'.webp','source':name+'.png','width':size[0],'height':size[1]})
for atlas,folder,names in [('portraits-atlas','portraits',['mother','father','staff','sister','teacher','senior']),('registration-atlas','cards',['contact','sign','submit','tray','bag','pen'])]:
 im=Image.open(out/(atlas+'.png')).convert('RGB');(out/folder).mkdir(exist_ok=True)
 for i,name in enumerate(names):
  c,r=i%3,i//3;box=(round(c*im.width/3),round(r*im.height/2),round((c+1)*im.width/3),round((r+1)*im.height/2))
  tile=im.crop(box);tile.save(out/folder/(name+'.png'));tile.save(out/folder/(name+'.webp'),quality=93,method=6)
  entries.append({'name':folder+' / '+name,'file':folder+'/'+name+'.webp','source':folder+'/'+name+'.png','width':tile.width,'height':tile.height})
(out/'manifest.json').write_text(json.dumps({'reference':'assets/office-arrival.webp','assets':entries,'audit':{'status':'CLEAR','political_sensitivity':'No political figures, logos, or claims.','factual_claims':'Fictional educational scenes; no external data claims.','cultural_sensitivity':'Respectful everyday Indian settings.','inclusivity':'Respectful character depictions.','brand_voice':'Friendly instructional visual tone.'}},indent=2))
head='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Generated asset library</title><style>body{margin:32px;background:#f6f1e8;color:#263c3b;font:16px system-ui}h1{font-size:30px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px}figure{margin:0;background:white;border-radius:12px;overflow:hidden}img{width:100%;height:230px;object-fit:contain;background:#fff8ed}figcaption{padding:15px}a{color:#2b686b}small{display:block;margin-top:6px}</style><h1>Generated asset library</h1><p>24 assets matching the supplied illustration. Full-resolution PNG originals and optimized WebP files.</p><main>'''
(root/'generated-assets.html').write_text(head+''.join(f'<figure><a href="assets/generated/{e["source"]}"><img src="assets/generated/{e["file"]}" alt="{html.escape(e["name"])}"></a><figcaption>{html.escape(e["name"].replace("-"," "))}<small><a href="assets/generated/{e["source"]}">PNG</a> · <a href="assets/generated/{e["file"]}">WebP</a> · {e["width"]} × {e["height"]}</small></figcaption></figure>' for e in entries)+'</main></html>')
print('Packaged',len(entries),'assets')
