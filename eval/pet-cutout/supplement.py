import urllib.request as u, urllib.parse as parse, time, re, json,html,pathlib
UA='TidyPetEvaluation/0.7 (https://github.com/Micky0715/desk-pet-organizer; licensed image evaluation)'
import hashlib,os,sys
os.chdir(pathlib.Path(__file__).resolve().parent)
if '--download' not in sys.argv:sys.exit('Pass --download to fetch CC photos from Wikimedia Commons into the ignored cases folder (see supplement.json for sizes).')
dest=pathlib.Path('cases');dest.mkdir(exist_ok=True)
records=json.loads(pathlib.Path('supplement.json').read_text(encoding='utf8'))
if '--edge' in sys.argv:records+=json.loads(pathlib.Path('edge-cases.json').read_text(encoding='utf8'))
for r in records:
 assert (r['license'].startswith('CC BY') or r['license']=='CC0') and r['url'].startswith('https://upload.wikimedia.org/wikipedia/commons/')
 p=dest/(str(r['case'])+('.png' if r['mime']=='image/png' else '.jpg'))
 for retry in range(3):
  try:
   if p.exists():b=p.read_bytes()
   else:
    with u.urlopen(u.Request(r['url'],headers={'User-Agent':UA}),timeout=55) as f:b=f.read()
   if len(b)!=r['size'] or hashlib.sha1(b).hexdigest()!=r['sha1']:raise IOError('different file')
   if not p.exists():p.write_bytes(b)
   print(r['case'],len(b),r['license']);break
  except Exception as e:
   if retry==2:raise
   time.sleep(3+retry)
 time.sleep(.6)
