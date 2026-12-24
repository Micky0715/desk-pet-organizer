'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { PetGallery } = require('../src/main/pet-gallery');
const { Store } = require('../src/main/store');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'TidyGallery-'));
  t.after(() => {
    if (path.dirname(root) === path.resolve(os.tmpdir()) && /^TidyGallery-\w+$/.test(path.basename(root))) {
      fs.rmSync(root,{force:true,recursive:true});
    }
  });
  const dir = path.join(root, 'pets');
  const builtin = path.join(root,'built-in.svg');
  const load = () => new Store(root, {desktop:path.join(root,'desktop'), sampleRoot:path.join(root,'samples')}).load();
  return {root,dir,load,gallery:new PetGallery(dir,builtin),builtin};
}
const png = fs.readFileSync(path.join(__dirname, '../assets/icon.png'));
const exported = source => ({kind:'custom',source,dataUrl:'data:image/png;base64,' + png.toString('base64')});
const valid = b => b.equals(png);

test('Opening the gallery on a fresh profile does not write an asset', t => {
  const {dir,gallery} = setup(t);
  const options = gallery.list();
  assert.equal(options.current,'builtin');
  assert.deepEqual(options.entries.map(entry => entry.id), ['builtin']);
  assert.ok(!fs.existsSync(dir));
});

test('Legacy drawing survives a built-in switch, a new drawing, a photo and reloading settings', t => {
  const {dir,load,gallery,builtin} = setup(t);
  fs.mkdirSync(dir);
  const file = path.join(dir,'pet.png');
  fs.writeFileSync(file, png);
  const store = load();
  store.data.pet = {kind:'custom',file,updatedAt:50};
  assert.equal(gallery.list(store.data.pet).current, 'pet.png');
  store.data.pet = gallery.select({kind:'builtin'});
  assert.equal(gallery.list(store.data.pet).current, 'builtin');
  const drawing = gallery.select(exported('draw'),valid);
  assert.notEqual(drawing.file,file);
  store.data.pet = gallery.select(exported('photo'),valid);
  assert.notEqual(store.data.pet.file,drawing.file);
  store.save();
  const reopened = new PetGallery(dir,builtin);
  const current = load().data.pet;
  const options = reopened.list(current);
  assert.equal(options.entries.length,4);
  assert.equal(options.current,path.basename(current.file));
  assert.equal(options.entries.find(e=>e.id===options.current).url,reopened.url(current));
  assert.equal(reopened.select({kind:'saved',id:'pet.png'}).file,file);
  assert.ok(fs.readFileSync(file).equals(png));
});

test('Reapplying an identical drawing reuses the file and never overwrites changed artwork', t => {
  const {gallery,dir} = setup(t);
  const first = gallery.select(exported('draw'),valid);
  const second = gallery.select(exported('draw'),valid);
  assert.equal(first.file,second.file);
  assert.equal(fs.readdirSync(dir).length,1);
  fs.writeFileSync(first.file,'edited');
  assert.throws(()=>gallery.select(exported('draw'),valid));
  assert.equal(fs.readFileSync(first.file,'utf8'),'edited');
});

test('Only local managed images can be selected, invalid choices leave the profile untouched', t => {
  const {gallery,root,dir} = setup(t);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(root,'pet.png'),png);
  fs.writeFileSync(path.join(dir,'unrelated.png'),png);
  fs.mkdirSync(path.join(dir,'pet.png'));
  for(const id of ['../pet.png','unrelated.png','pet.png',path.join(root,'pet.png')]){
    assert.throws(()=>gallery.select({kind:'saved',id}),/找不到/);
  }
  for(const dataUrl of ['',null,'not an image','data:image/jpeg;base64,abc','data:image/png;base64,**']){
    assert.throws(()=>gallery.select({kind:'custom',dataUrl},valid));
  }
  assert.throws(()=>gallery.select(exported('photo'),()=>false),/无法保存/);
  assert.throws(()=>gallery.select({kind:'unexpected'}));
  assert.equal(gallery.list().entries.length,1);
  assert.equal(gallery.url({kind:'custom',file:path.join(dir,'missing.png')}),gallery.builtin);
  assert.deepEqual(fs.readdirSync(dir).sort(),['pet.png','unrelated.png']);
});
