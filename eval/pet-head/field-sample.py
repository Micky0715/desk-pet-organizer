"""Freeze a new private review set from the Open Images test split.

Use a location outside the repository. The two original CSV files are at
https://storage.googleapis.com/openimages/2018_04/test/test-images-with-rotation.csv
https://storage.googleapis.com/openimages/v5/test-annotations-bbox.csv
No predictions are read by the sampler. Photo publication is a separate decision.
"""
import csv, hashlib, io, json, re, sys, time, urllib.request as http
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

dataset = Path(sys.argv[1]).resolve(strict=True)
root = Path(__file__).resolve().parents[2]
if dataset.is_relative_to(root):
    raise ValueError("Keep review images outside the checkout")
license_url = 'https://creativecommons.org/licenses/by/2.0/'
quota = {'cat':55, 'dog':55, 'cat-person':12, 'dog-person':12, 'multi':22,
         'cat-occluded':7, 'dog-occluded':7, 'negative':30}
pet = {'/m/01yrx':'cat', '/m/0bt9lr':'dog'}
people = {'/m/01g317','/m/0dzct','/m/04yx4','/m/03bt1vf'}
object_ids = {'/m/01mzpv','/m/02p5f1q','/m/02crq1','/m/0c9ph5','/m/03jm5',
              '/m/03fp41','/m/01c648','/m/04bcr3','/m/0kmg4','/m/0k4j','/m/07j7r'}

def digest(b):
    return hashlib.sha256(b).hexdigest()

def rows(file, expected):
    f = dataset / file
    if digest(f.read_bytes()) != expected:
        raise ValueError("Annotation snapshot changed")
    with f.open(encoding="utf-8",newline="") as stream:
        yield from csv.DictReader(stream)

def rank(key):
    return digest(('TidyPet-080-independent-field-1/' + key).encode())

def pool(train=False, supplemental=False):
    old = root/'eval/pet-cutout'
    excluded = {p.stem for p in (old/'images').glob('*.jpg')}
    excluded |= {json.loads(line)['id'] for line in (old/'manifest.jsonl').read_text(encoding='utf-8').splitlines()}
    split='validation' if train else 'test'
    prior = []
    if train or supplemental:
        prior=[json.loads(s) for s in ((dataset.parent/'dataset'/'selected.jsonl').read_text(encoding='utf8')
                +(old/'manifest.jsonl').read_text(encoding='utf8')).splitlines()]
        excluded.update(r['id'] for r in prior)
    authors={r['author'] for r in prior}
    def allowed(author):
        if not train and not supplemental:
            return True
        return author not in authors and bool(author) and (int(rank(author),16)%3==0)==train
    images = {r['ImageID']:r for r in rows(split+'-images-with-rotation.csv',
        'ed93a0e121fe345effdfc7359b848dbc64a1ff6778c8c73563157cb500b33a17' if train else
        'de55c6b8cbda32a79f4a20f28572d54e9c49d527a4006725675764074a51a36d')
        if r['License']==license_url and r['Rotation'] in ('0.0','') and
        r['ImageID'] not in excluded and r['Subset']==split and allowed(r['Author'])}
    animals, others, persons = defaultdict(list), set(), set()
    for r in rows(split+'-annotations-bbox.csv',
            'd8bbd59410af14835d7733165a7bb8a3f0213981b22dd5077b0b9f7878991ff2' if train else
            'fe22e579b9453875601576859d14ef3304058165de139c66b725e599202bd7b1'):
        key, label = r['ImageID'], r['LabelName']
        if key not in images:
            continue
        if label in pet:
            animals[key].append(r)
        if label in people:
            persons.add(key)
        if label in object_ids:
            others.add(key)
    result = defaultdict(list)
    for key in sorted(animals.keys() | (others - persons), key=rank):
        tags = animals.get(key,[])
        if any(r['IsDepiction']=='1' or r['IsGroupOf']=='1' for r in tags):
            continue
        if not tags:
            group = 'negative'
        elif len(tags)>1:
            group = 'multi'
        else:
            r = tags[0]
            group = pet[r['LabelName']]
            if key in persons:
                group += '-person'
            elif r['IsOccluded']=='1':
                group += '-occluded'
        result[group].append((images[key],[pet[r['LabelName']] for r in tags]))
    return result

def fetch(url,limit):
    req=http.Request(url,headers={'User-Agent':'TidyPet-0.8 (offline evaluation and attribution; github.com/Micky0715/desk-pet-organizer)'})
    with http.urlopen(req,timeout=24) as resp:
        if not resp.geturl().startswith('https://'):
            raise ValueError("Unexpected media redirect")
        return resp.read(limit)

def verify(group, row, subjects):
    key=row['ImageID']
    link=row['OriginalLandingURL']
    if not re.fullmatch(r'https://www\.flickr\.com/photos/[^/]+/\d+/?',link) or not re.fullmatch(r'[0-9a-f]{16}',key):
        raise ValueError("Unexpected image record")
    source=fetch(link,2000000).decode('utf8','replace')
    code=re.search(r'"license"\s*:\s*"([^"]+)"',source)
    if not code or code.group(1)!=license_url or link.rstrip('/').split('/')[-1] not in source:
        raise ValueError('Flickr license not verified')
    split=row['Subset']
    assert split in ('test','validation')
    data=fetch('https://open-images-dataset.s3.amazonaws.com/'+split+'/'+key+'.jpg',24000000)
    with Image.open(io.BytesIO(data)) as im:
        if im.format!='JPEG' or im.getexif().get(274,1)!=1:
            raise ValueError("Image orientation or format unsupported")
        size=im.size
        im.verify()
    return dict(id=key,group=group,subjects=subjects,license=license_url,author=row['Author'],
        source=link,checked=datetime.now(timezone.utc).date().isoformat(),pixels=size,
        sha256=digest(data),annotation=f'Open Images {split} bounding boxes CC BY 4.0'),data

def freeze(groups):
    saved=dataset/'selected.jsonl'
    path=dataset/'originals'
    path.mkdir(exist_ok=True)
    accepted=[json.loads(l) for l in saved.read_text(encoding='utf8').splitlines()] if saved.exists() else []
    counts=Counter(x['group'] for x in accepted)
    used={x['author'] for x in accepted if x['author']}
    hashes={x['sha256'] for x in accepted}
    hashes.update(digest(f.read_bytes()) for f in (root/'eval/pet-cutout/images').glob('*.jpg'))
    seen={x['id'] for x in accepted}
    skipped=dataset/'excluded.jsonl'
    if skipped.exists():
        seen.update(json.loads(l)['id'] for l in skipped.read_text(encoding='utf-8').splitlines())
    for k,n in quota.items():
        for row,subjects in groups[k]:
            if counts[k]>=n:
                break
            if row['ImageID'] in seen or row['Author'] in used:
                continue
            time.sleep(1.1)
            try:
                item,data=verify(k,row,subjects)
                if item['sha256'] in hashes:
                    raise ValueError("Duplicate content")
            except Exception as e:
                with skipped.open('a',encoding='utf8') as f:
                    f.write(json.dumps({'group':k,'id':row['ImageID'],'reason':type(e).__name__})+'\n')
                continue
            (path/(item['id']+'.jpg')).write_bytes(data)
            with saved.open('a',encoding='utf8') as f:
                f.write(json.dumps(item,ensure_ascii=False)+'\n')
            used.add(item['author'])
            hashes.add(item['sha256'])
            counts[k]+=1
            print(k,counts[k],sum(counts.values()),flush=True)
    if dict(counts)!=quota:
        raise RuntimeError(str(counts))
    print('Frozen selection SHA-256',digest(saved.read_bytes()),flush=True)

if __name__=='__main__':
    train='--calibration' in sys.argv
    supplemental='--challenge' in sys.argv
    if train and supplemental:
        raise ValueError('Separate calibration and challenge sets')
    if train:
        quota={'negative':260}
    if supplemental:
        quota={'cat':74,'dog':74,'negative':80,'cat-occluded':6,'dog-occluded':6}
    groups=pool(train,supplemental)
    print({k:len(groups[k]) for k in quota},flush=True)
    if '--select' in sys.argv:
        freeze(groups)
