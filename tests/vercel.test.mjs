import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import xsd from '../api/validation/xsd.js';
import image from '../api/imagery/image.js';
test('adaptadores Vercel: XSD responde JSON y la ruta de imágenes conserva sus validaciones',async()=>{
 const server=createServer((req,res)=>req.url.startsWith('/api/validation/xsd')?xsd(req,res):image(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 try{
  assert.equal((await fetch(base+'/api/validation/xsd')).status,405);
  const invalid=await fetch(base+'/api/validation/xsd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({xml:'<wrong/>'})});
  assert.equal(invalid.status,200);assert.equal((await invalid.json()).valid,false);
  assert.equal((await fetch(base+'/api/imagery/image?id=unknown')).status,404);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
