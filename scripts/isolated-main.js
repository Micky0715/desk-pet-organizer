'use strict';
// Older Electron scenarios already replace the desktop and userData paths.
// Route even a read-only layout preview through the synthetic Shell.
const {app}=require('electron');
const path=require('node:path');
const assert=require('node:assert/strict');
const {FakeDesktop}=require('../test/helpers/desktop');
const desktop=app.getPath('desktop');
for(const dir of [desktop,app.getPath('userData')]){
  const relative=path.relative(app.getPath('temp'),dir);
  assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'An isolated directory is required');
}
const base=path.resolve(__dirname,process.argv.includes('--packed')?
  require('./packed-path')+'/src/main':'../src/main');
require(path.join(base,'desktop-shell')).DesktopShell=class extends FakeDesktop {
  constructor(){super(desktop);}
};
require(path.join(base,'main'));
