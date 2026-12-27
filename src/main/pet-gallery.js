'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');

// v0.4 and earlier used one file, pet.png. Keep it in place even after a
// switch to the built-in pet. Only list artwork written by this application.
const managed = /^pet(?:-(draw|photo|buddy)-(?:[a-f0-9]{16}-)?[a-f0-9]{64})?\.png$/;

class PetGallery {
  constructor(dir, builtin) {
    this.dir = dir;
    this.builtin = pathToFileURL(builtin).href;
  }

  url(pet) {
    return pet?.kind === 'custom' && pet.file && fs.existsSync(pet.file)
      ? pathToFileURL(pet.file).href + '?v=' + (pet.updatedAt || 0)
      : this.builtin;
  }

  files() {
    let names;
    try { names = fs.readdirSync(this.dir); }
    catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    const images = [];
    for (const id of names) {
      const match = managed.exec(id);
      if (!match) continue;
      const file = path.join(this.dir, id);
      const stat = fs.lstatSync(file, { throwIfNoEntry: false });
      if (!stat?.isFile()) continue;
      const label = match[1] === 'draw' ? '手绘' : match[1] === 'photo' ? '全身贴纸' : match[1] === 'buddy' ? '大头萌宠' : '自定义形象';
      images.push({ id, label, pet: {kind: 'custom', file, updatedAt: Math.trunc(stat.mtimeMs)} });
    }
    return images.sort((a,b) => b.pet.updatedAt - a.pet.updatedAt);
  }

  list(active) {
    const entries = [{id: 'builtin', label: '团子猫', url: this.builtin}];
    let current = 'builtin';
    for (const {id, label, pet} of this.files()) {
      const selected = active?.kind === 'custom' && active.file === pet.file;
      if (selected) current = id;
      entries.push({id, label, url: this.url(selected ? active : pet), updatedAt: pet.updatedAt});
    }
    return {entries, current};
  }

  select({kind, id, source, dataUrl}, validate, projectPrefix='') {
    if(projectPrefix!==''&&(typeof projectPrefix!=='string'||!/^[a-f0-9]{16}$/.test(projectPrefix)))throw Error('无效的照片编号');
    if (kind === 'builtin') return {kind, file: null, updatedAt: Date.now()};
    if (kind === 'saved') {
      // IDs must resolve via the local catalogue, never join a renderer path.
      const found = this.files().find(entry => entry.id === id);
      if (!found) throw new Error('找不到这个形象，请重新打开形象列表');
      return found.pet;
    }
    if (kind !== 'custom' || typeof dataUrl !== 'string' || dataUrl.length > 2e6 ||
        !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(dataUrl)) {
      throw new Error('图片格式不对');
    }
    const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    if (!validate(bytes)) throw new Error('无法保存这张图片，请重新选择');
    const hash = createHash('sha256').update(bytes).digest('hex');
    const type = ['photo','buddy'].includes(source) ? source : 'draw';
    const file = path.join(this.dir, 'pet-' + type + '-' + (projectPrefix?projectPrefix+'-':'') + hash + '.png');
    fs.mkdirSync(this.dir, {recursive:true});
    try {
      // An identical export may already be in the library.
      fs.writeFileSync(file, bytes, {flag:'wx'});
    } catch (err) {
      if (err.code !== 'EEXIST' || !fs.lstatSync(file).isFile() || !fs.readFileSync(file).equals(bytes)) throw err;
    }
    return {kind, file, updatedAt: Date.now()};
  }
}

module.exports = { PetGallery };
