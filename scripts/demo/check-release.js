'use strict';
// Validate the public release videos independently from the simulated recording suite.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const base = path.resolve(__dirname, '../../docs/v0.8.0/release');
const ff = require.resolve('@ffmpeg-installer/win32-x64/ffmpeg.exe');
const probe = require.resolve('@ffprobe-installer/win32-x64/ffprobe.exe');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../../dist/v0.8.0/release'));
const read = file => JSON.parse(fs.readFileSync(path.join(base, file), 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
const runner = (exe, args) => execFileSync(exe, args, {
  windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 240000,
});

async function verifyBytes(file, expected) {
  assert.equal(fs.statSync(file).size, expected.bytes, path.basename(file) + ' length');
  const sha = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) sha.update(chunk);
  assert.equal(sha.digest('hex'), expected.sha256, path.basename(file) + ' digest');
}

function movie(file, {min, max, portrait = false, hero = false}) {
  const short = path.basename(file);
  const info = JSON.parse(runner(probe, ['-v','error','-of','json','-show_format','-show_streams',file]));
  const [v] = info.streams;
  const seconds = Number(info.format.duration);
  assert.equal(info.streams.length, 1, short + ' must be silent');
  assert.equal(v.codec_type, 'video');
  assert.ok(seconds >= min && seconds <= max, short + ' duration ' + seconds);
  if (short.endsWith('.mp4')) {
    assert.equal(v.codec_name, 'h264');
    assert.equal(v.pix_fmt, 'yuv420p');
    assert.deepEqual([v.width, v.height], portrait ? [1080,1920] : [1920,1080]);
    assert.equal(v.avg_frame_rate, '30/1');
    assert.ok(Math.abs(Number(v.nb_frames) - 30 * seconds) < 1);
  } else {
    assert.equal(v.codec_name, 'gif');
    if (hero) assert.ok(v.width >= 800);
    assert.ok(fs.readFileSync(file).includes(Buffer.from('NETSCAPE2.0\x03\x01\x00\x00', 'latin1')), short + ' should loop');
  }
  // Decode the entire file. A low-resolution contact sample detects a static placeholder
  // without scoring the appearance of the UI or asserting anything about file operations.
  const sample = runner(ff, ['-nostdin','-v','error','-xerror','-threads','2','-i',file,
    '-an','-filter_threads','2','-vf','fps=3,scale=96:54:flags=area','-pix_fmt','rgb24','-f','rawvideo','-']);
  const stride = 96 * 54 * 3;
  assert.equal(sample.length % stride, 0);
  assert.ok(Math.abs(sample.length / stride - 3 * seconds) < 2, short + ' decoded length');
  const frames = new Set();
  for (let i=0; i<sample.length; i+=stride) frames.add(digest(sample.subarray(i,i+stride)));
  assert.ok(frames.size >= Math.min(8, Math.floor(seconds * 1.5)), short + ' has too few distinct frames');
  console.log(short, v.width+'x'+v.height, seconds+'s', frames.size+' distinct samples');
}

async function main() {
  for(const [file, entry] of Object.entries(read('visual-files.json'))) {
    assert.match(file,/^[a-z0-9-]+\.(gif|png)$/);
    const dest = path.join(base,file);
    await verifyBytes(dest,entry);
    if (file.endsWith('.gif')) movie(dest,file==='hero.gif' ? {min:14.95,max:15.05,hero:true} : {min:2,max:15});
  }
  if (process.argv.includes('--loops-only')) return;
  const assets = read('assets.json');
  for(const [file,entry] of Object.entries(assets)){
    assert.equal(path.basename(file),file);
    const dest=path.join(root,file);
    await verifyBytes(dest,entry);
    if (file.endsWith('-demo.mp4')) movie(dest,{min:45,max:60});
    if (file.endsWith('-windows-live.mp4')) movie(dest,{min:60,max:120});
  }
  // The three optional vertical exports stay with the author. They are not needed to check a public download.
  if (process.argv.includes('--vertical')) {
    for(const topic of ['photo','work','tech']) {
      movie(path.join(root,'TidyPet-0.8.0-'+topic+'-vertical.mp4'),{min:20,max:30,portrait:true});
    }
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
