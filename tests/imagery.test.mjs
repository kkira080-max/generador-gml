import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {imageryMiddleware} from '../server/imagery.mjs';
import catalog from '../src/utils/imageryCatalog.json' with {type:'json'};

test('catálogo histórico: campañas únicas y servicios públicos explícitos',()=>{
 assert.equal(catalog.length,36);
 assert.equal(catalog.some(layer=>layer.id==='chs-1'),false);
 assert.ok(catalog.some(layer=>layer.id==='iderm1956'&&layer.enabled));
 assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length);
 for(const layer of catalog){
  assert.ok(layer.name);
  if(layer.enabled){assert.ok(['www.chsegura.es','ortofotos-gis.carm.es'].includes(new URL(layer.endpoint).hostname));assert.ok(layer.bounds);}
  else assert.ok(layer.reason);
 }
});
test('imágenes: limita destino/tamaño, reproyecta a 3857 y no entrega errores como imágenes',async()=>{
 const nativeFetch=globalThis.fetch;let upstream,fail=false;
 globalThis.fetch=async(url,options)=>{
  if(String(url).startsWith('http://127.0.0.1'))return nativeFetch(url,options);
  upstream=new URL(url);
  return fail?new Response('{"error":true}',{headers:{'Content-Type':'application/json'}}):new Response(new Uint8Array([137,80,78,71]),{headers:{'Content-Type':'image/png'}});
 };
 const server=createServer((req,res)=>imageryMiddleware(req,res,()=>{res.statusCode=404;res.end();}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}/api/imagery/image`;
 try{
  assert.equal((await fetch(base+'?id=https://evil.example')).status,404);
  assert.equal((await fetch(base+'?id=chs-0&bbox=0,0,1,1&width=99999')).status,400);
  assert.equal((await fetch(base+'?id=chs-0&bbox=1,1,0,0')).status,400);
  const path=base+'?id=chs-0&bbox=-128000,4577000,-125000,4579000&width=600&height=400';
  const valid=await fetch(path);assert.equal(valid.status,200);assert.equal(valid.headers.get('content-type'),'image/png');
  assert.equal(upstream.searchParams.get('bboxSR'),'3857');assert.equal(upstream.searchParams.get('imageSR'),'3857');assert.equal(upstream.searchParams.get('size'),'600,400');
  const cadastre=base+'?id=catastro&bbox=-128000,4577000,-125000,4579000&width=600&height=400';
  assert.equal((await fetch(cadastre+'&date=2010-06-15')).status,200);
  assert.equal(upstream.searchParams.get('layer'),'history');
  assert.equal(upstream.searchParams.get('TIME'),'2010-06-15');
  assert.equal((await fetch(cadastre+'&date=2010-02-31')).status,400);
  assert.equal((await fetch(cadastre)).status,200);
  assert.equal(upstream.searchParams.has('TIME'),false);
  assert.equal(upstream.searchParams.has('layer'),false);
  for(const [id,name] of [['iderm1945','1945-USAF'],['iderm1956','1956-USAF'],['iderm1981','1981_CARM']]) {
   assert.equal((await fetch(base+'?id='+id+'&bbox=-128000,4577000,-125000,4579000&width=600&height=400&url=https://evil.example&layers=other')).status,200);
   assert.equal(upstream.hostname,'ortofotos-gis.carm.es');
   assert.equal(upstream.pathname,'/geoserver/ORTOFOTOS/wms');
   assert.equal(upstream.searchParams.get('LAYERS'),name);
   assert.equal(upstream.searchParams.get('SRS'),'EPSG:3857');
   assert.equal(upstream.searchParams.get('WIDTH'),'600');
   assert.equal(upstream.searchParams.get('REQUEST'),'GetMap');
  }
  assert.equal((await fetch(base+'?id=chs-riegos1976&bbox=-128000,4577000,-125000,4579000&width=512&height=512')).status,200);
  assert.ok(upstream.pathname.endsWith('InfraRiegos1976/MapServer/export'));
  assert.equal(upstream.searchParams.get('layers'),'show:0');
  assert.equal(upstream.searchParams.get('imageSR'),'3857');
  fail=true;assert.equal((await fetch(path)).status,502);
 }finally{globalThis.fetch=nativeFetch;await new Promise(resolve=>server.close(resolve));}
});
