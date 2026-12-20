// Reconstruct the exact pre-split static release on a new checkout. Inlined
// originals include any page whose current public HTML has an edition guide.
// Only unchanged, hash-pinned public assets are fetched.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, lstat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import manifest from './archive.json' with {type:'json'};

const root=resolve(import.meta.dirname,'..');
const remote='https://visuals.glossquote.com/';
const checkOnly=process.argv.includes('--check');
const test=process.argv.includes('--test-restore');
const prefix=test?'.runs/edition/restore-test':'.runs/flagship/site';
let next=0, downloaded=0;
assert.equal(manifest.length,349);
assert.equal(new Set(manifest.map(([path])=>path)).size,349);
async function getOrCreateFolder(path) {
  let folder=root;
  for(const part of path.split('/')){
    folder=join(folder,part);
    if(!checkOnly) await mkdir(folder).catch(error=>{if(error.code!=='EEXIST')throw error});
    assert((await lstat(folder)).isDirectory(),folder);
  }
  return folder;
}
await Promise.all(Array.from({length:6},async()=>{
  while(next<manifest.length){
    const [path,hash,original]=manifest[next++];
    assert(path.split('/').every(part=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part)),path);
    const parts=path.split('/');
    const name=parts.pop();
    const dest=join(await getOrCreateFolder([prefix,...parts].join('/')),name);
    const exists=await lstat(dest).catch(error=>{if(error.code!=='ENOENT')throw error});
    if(exists) assert(exists.isFile(),dest);
    let bytes;
    if(exists) bytes=await readFile(dest);
    else {
      assert(!checkOnly,'Missing '+path);
      if(original!==undefined) bytes=Buffer.from(original);
      else {
        const url=remote+path.replace(/\/index\.html$/,'/');
        const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
        assert.equal(res.status,200,path);
        bytes=Buffer.from(await res.arrayBuffer());
        downloaded++;
      }
    }
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hash,path);
    if(!exists) await writeFile(dest,bytes,{flag:'wx'});
  }
}));
console.log('Verified',manifest.length,'archive files. Downloaded',downloaded);
