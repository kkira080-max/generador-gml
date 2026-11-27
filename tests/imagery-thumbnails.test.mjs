import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import catalog from '../src/utils/imageryCatalog.json' with {type:'json'};

test('cada campaña habilitada incluye su miniatura PNG estática para el despliegue',async()=>{
 for(const layer of catalog.filter(item=>item.enabled)){
  const png=await readFile(new URL(`../public/imagery-thumbnails/${layer.id}.png`,import.meta.url));
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a',layer.id);
  assert.equal(png.readUInt32BE(16),180,layer.id);
  assert.equal(png.readUInt32BE(20),120,layer.id);
 }
});
