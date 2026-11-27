import {mkdir,writeFile,readFile} from 'node:fs/promises';
const catalog=JSON.parse(await readFile('src/utils/imageryCatalog.json','utf8'));
await mkdir('public/imagery-thumbnails',{recursive:true});
const queue=catalog.filter(x=>x.enabled),failures=[];
async function worker(){
 while(queue.length){
  const item=queue.shift();let ok=false;
  for(let attempt=0;attempt<3&&!ok;attempt++)try{
   const mercator=([lat,lon])=>[6378137*lon*Math.PI/180,6378137*Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))];
   const sample=item.id==='chs-16'?'-80000,4590000,-77000,4592000':'-128000,4577000,-125000,4579000';
   const bbox=attempt&&item.bounds?item.bounds.flatMap(mercator).join(','):sample;
   const params=new URLSearchParams(item.type==='wms'?{SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:item.wmsLayer,STYLES:'',SRS:'EPSG:3857',BBOX:bbox,WIDTH:'180',HEIGHT:'120',FORMAT:'image/png'}:{bbox,bboxSR:'3857',imageSR:'3857',size:'180,120',format:'png32',f:'image',...(item.arcgisLayers?{layers:item.arcgisLayers}:{})});
   const response=await fetch(item.endpoint+(item.type==='wms'?'?':'/export?')+params,{signal:AbortSignal.timeout(30000)});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))throw Error('Respuesta no válida: '+response.status);
   const bytes=Buffer.from(await response.arrayBuffer());
   if(bytes.length<24||bytes.readUInt32BE(0)!==0x89504e47)throw Error('PNG no válido');
   if(bytes.length<1500&&attempt<2)throw Error('Vista vacía: probar extensión de la capa');
   await writeFile(`public/imagery-thumbnails/${item.id}.png`,bytes);ok=true;console.log(item.id,bytes.length);
  }catch(error){if(attempt===2){failures.push(item.id);console.error(item.id,error.message);}}
 }
}
await Promise.all([worker(),worker()]);
if(failures.length)process.exitCode=1;
