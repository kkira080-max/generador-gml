import {validateParcelXsd} from '../../server/xsd.mjs';
export default async function handler(req,res) {
 res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');res.statusCode=405;return res.end(JSON.stringify({error:'Usa POST.'}));}
 try {
  let body=req.body;
  if(body===undefined){let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>4*1024*1024){res.statusCode=413;return res.end(JSON.stringify({error:'El GML supera el límite de 4 MB para esta descarga web.'}));}}body=JSON.parse(text);}
  if(typeof body==='string')body=JSON.parse(body);
  const result=await validateParcelXsd(body?.xml);res.statusCode=200;res.end(JSON.stringify(result));
 }catch(error){res.statusCode=422;res.end(JSON.stringify({error:error.message}));}
}
