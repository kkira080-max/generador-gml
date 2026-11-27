import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {georeferencedImagery} from '../server/georeferencedImagery.mjs';
import {worldFile} from '../src/utils/worldFile.js';
test('JGW: centros de píxel y cuatro límites en metros sin desplazamiento de medio píxel',()=>{
 const values=worldFile([500000,4200000,500500,4200250],2000,1000).trim().split(/\s+/).map(Number);
 assert.deepEqual(values,[.25,0,0,-.25,500000.125,4200249.875]);
 const [a,,,e,c,f]=values;
 assert.equal(c-a/2,500000);assert.equal(f-e/2,4200250);
 assert.equal(c+a*(2000-.5),500500);assert.equal(f+e*(1000-.5),4200000);
 assert.throws(()=>worldFile([0,0,0,1],200,100));
});
test('descarga CAD exige EPSG y usa la extensión realmente devuelta por ArcGIS',async()=>{
 const nativeFetch=globalThis.fetch;let upstream;
 globalThis.fetch=async(url,options)=>{
  if(String(url).startsWith('http://127.0.0.1'))return nativeFetch(url,options);
  upstream=new URL(url);
  if(upstream.pathname.endsWith('/export')){
   assert.equal(upstream.searchParams.get('imageSR'),'25830');
   return Response.json({href:'https://www.chsegura.es/test.jpg',width:100,height:100,extent:{xmin:500000,ymin:4200000,xmax:500100,ymax:4200100,spatialReference:{wkid:25830}}});
  }
  if(upstream.hostname==='ortofotos-gis.carm.es'){
   assert.equal(upstream.searchParams.get('SRS'),'EPSG:25830');assert.equal(upstream.searchParams.get('FORMAT'),'image/jpeg');
  }
  return new Response(new Uint8Array([255,216,255]),{headers:{'Content-Type':'image/jpeg'}});
 };
 const server=createServer((req,res)=>void georeferencedImagery(req,res));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}/?bbox=500000,4200000,500101,4200100&width=100&height=100`;
 try{
  assert.equal((await fetch(base+'&id=chs-0')).status,400);
  assert.equal((await fetch(base+'&id=chs-0&epsg=4326')).status,400);
  const response=await fetch(base+'&id=chs-0&epsg=25830');assert.equal(response.status,200);
  assert.deepEqual(JSON.parse(response.headers.get('X-Image-Extent')),[500000,4200000,500100,4200100]);
  assert.equal((await fetch(base+'&id=iderm1945&epsg=25830')).status,200);
 }finally{globalThis.fetch=nativeFetch;await new Promise(r=>server.close(r));}
});
