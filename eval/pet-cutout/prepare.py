"""Opt-in research download. No user paths or photos ever leave the machine."""
import pathlib,urllib.request as u,csv,concurrent.futures as cf, time, http.client
import os
os.chdir(pathlib.Path(__file__).resolve().parent)
root=pathlib.Path('cache')
def get(url,name):
 name=pathlib.Path(name)
 if name.is_file():return name
 saved=b''
 for j in range(5):
  try:
   with u.urlopen(u.Request(url,headers={'User-Agent':'TidyPetOfflineEval/0.7 (research)','Range':'bytes=%d-'%len(saved)} if saved else {'User-Agent':'TidyPetOfflineEval/0.7 (research)'}),timeout=75) as io:
    if io.status==200:saved=b''
    if io.status==206 and not io.headers.get('Content-Range','').startswith('bytes %d-'%len(saved)):raise IOError('unexpected range')
    try:data=io.read()
    except http.client.IncompleteRead as e:saved+=e.partial;raise
    saved+=data
    if io.status==206 and len(saved)!=int(io.headers['Content-Range'].split('/')[-1]):raise IOError('incomplete')
    name.write_bytes(saved);return name
  except Exception as e:
   if j==4: raise
   time.sleep(1+j)
def table(s):
 return list(csv.DictReader(get('https://storage.googleapis.com/openimages/'+s,root/s.split('/')[-1]).open(encoding='utf-8')))

import hashlib, re, zipfile, json, sys, datetime

if '--download' not in sys.argv:
 sys.exit('Pass --download for Open Images metadata, masks and selected validation photos (about 120 MB), with Flickr attribution checks. No account needed.')
root.mkdir(exist_ok=True)
with cf.ThreadPoolExecutor(3) as p:m,a=list(p.map(table,['v5/validation-annotations-object-segmentation.csv','2018_04/validation/validation-images-with-rotation.csv']))
index={x['ImageID']:x for x in a}
mi=[r for r in m if r['LabelName'] in ['/m/01yrx','/m/0bt9lr']]

def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
cc='https://creativecommons.org/licenses/by/2.0/'
manifest=pathlib.Path('manifest.jsonl')
frozen={r['id']:r for r in map(json.loads,manifest.read_text(encoding='utf8').splitlines())} if manifest.exists() else {}
if not frozen and '--curate' not in sys.argv:sys.exit('Missing manifest')
extra='5a4707e75b288bc9 8983ddc9076db444 5226b8e2a7963878 d06bafcf99ccb263 09c2df4262078932 3f244d0cd047e3b7 ca0ee8f4d11eae7a 64340d2d41dbf06c 6e963fbd8ccb2866 48adfd99718908ce 438118dbd16f942f'.split()
by_id={}
for obj in mi:
 i=obj['ImageID']
 if index[i]['License']==cc and index[i]['Rotation'] in ('0.0',''):by_id.setdefault(i,[]).append(obj)
order=sorted(by_id,key=lambda i: (i not in extra,hashlib.sha256(('TidyPet-07-'+i).encode()).hexdigest()))
ids=list(frozen) if frozen else list(dict.fromkeys(extra + sum([[i for i in order if by_id[i][0]['LabelName']==kind][:54] for kind in ['/m/01yrx','/m/0bt9lr']],[])))
assert all(i in by_id and re.fullmatch('[0-9a-f]{16}',i) for i in ids)
for p in ['images','masks','cache/licenses']:pathlib.Path(p).mkdir(exist_ok=True)
def mask_zip(shard):
 name='validation-masks-'+shard+'.zip'
 return get('https://storage.googleapis.com/openimages/v5/validation-masks/'+name,root/name)
def authorize(i):
 entry=index[i]
 url=entry['OriginalLandingURL']
 assert re.fullmatch(r'https://www\.flickr\.com/photos/[^/]+/\d+/?',url)
 proof=root/'licenses'/f'{i}.json'
 if proof.exists():
  q=json.loads(proof.read_text(encoding='utf8'))
  assert q['url']==url and q['license']==cc
  return q
 with u.urlopen(u.Request(url,headers={'User-Agent':'TidyPetOfflineEval/0.7 (license verification)'}),timeout=22) as resp:
  s=resp.read(2000000).decode('utf8','replace')
 license=re.search(r'"license"\s*:\s*"([^"]+)"',s)
 if not license or license.group(1)!=cc or url.split('/')[-1] not in s:raise ValueError('license')
 proof_data=dict(url=url,license=cc,checked=datetime.datetime.now(datetime.timezone.utc).date().isoformat())
 proof.write_text(json.dumps(proof_data),encoding='utf8')
 return proof_data

def photo(i):
 try:
  proof=authorize(i)
  file=get('https://open-images-dataset.s3.amazonaws.com/validation/'+i+'.jpg',pathlib.Path('images')/(i+'.jpg'))
  if file.read_bytes()[:2]!=b'\xff\xd8':raise ValueError('invalid JPEG')
  masks=[]
  with zipfile.ZipFile(root/('validation-masks-'+i[0]+'.zip')) as z:
   for item in by_id[i]:
    n=item['MaskPath']; assert re.fullmatch(r'[a-z0-9_]+\.png',n)
    p=pathlib.Path('masks')/n
    if z.getinfo(n).file_size>5000000:raise ValueError('bad mask')
    p.write_bytes(z.read(n))
    masks.append(dict(name=n,sha256=digest(p)))
  row=index[i]
  meta=dict(id=i,subject='+'.join(sorted(set('cat' if x['LabelName']=='/m/01yrx' else 'dog' for x in by_id[i]))),author=row['Author'],title=row['Title'],source=proof['url'],license=cc,checked=proof['checked'],sha256=digest(file),masks=masks,annotation='Open Images validation • CC BY 4.0')
  if frozen:
   for key in ('source','license','sha256','masks','subject','author'):
    if meta[key]!=frozen[i][key]:raise ValueError('corpus drift '+key)
  return meta
 except Exception as e:
  print('excluded',i,str(e)[:80],flush=True)
def main():
 with cf.ThreadPoolExecutor(4) as pool:
  list(pool.map(mask_zip,sorted(set(i[0] for i in ids))))
  print('Masks ready',flush=True)
  ok=[r for r in pool.map(photo,ids) if r]
 if not frozen:
  (root/'candidates.json').write_text(json.dumps(ok,ensure_ascii=False),encoding='utf8')
 elif len(ok)!=len(frozen):sys.exit('Failed to reproduce every manifest item. Do not report subset metrics as full results.')
 print('Verified licenses, mask archives and photos',len(ok),'of',len(ids))
if __name__=='__main__':main()
