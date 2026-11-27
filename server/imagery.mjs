import catalog from '../src/utils/imageryCatalog.json' with {type:'json'};
import {georeferencedImagery} from './georeferencedImagery.mjs';

// Only known public layers can be requested. No arbitrary upstream URLs.
export function imageryMiddleware(req,res,next) {
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/imagery/georeferenced')return void georeferencedImagery(req,res);
 if(url.pathname!=='/api/imagery/image') return next();
 if(req.method!=='GET') {res.statusCode=405;return res.end();}
 const id=url.searchParams.get('id');
 const date=url.searchParams.get('date');
 if(date && (id!=='catastro'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)){res.statusCode=400;return res.end('Fecha no válida');}
 const layer=id==='catastro'?{endpoint:'https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx'}:catalog.find(x=>x.id===id&&x.enabled);
 if(!layer){res.statusCode=404;return res.end('Capa no disponible');}
 const bbox=(url.searchParams.get('bbox')||'').split(',').map(Number);
 const width=Number(url.searchParams.get('width')||512),height=Number(url.searchParams.get('height')||512);
 if(bbox.length!==4||bbox.some(x=>!Number.isFinite(x)||Math.abs(x)>21000000)||bbox[0]>=bbox[2]||bbox[1]>=bbox[3]||![width,height].every(x=>Number.isInteger(x)&&x>=32&&x<=2400)) {res.statusCode=400;return res.end('Extensión o tamaño no válido');}
 const isWms=id==='catastro'||layer.type==='wms';
 const params=new URLSearchParams(isWms?{SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:id==='catastro'?'Catastro':layer.wmsLayer,STYLES:'',SRS:'EPSG:3857',BBOX:bbox.join(','),WIDTH:String(width),HEIGHT:String(height),FORMAT:'image/png',TRANSPARENT:id==='catastro'?'TRUE':'FALSE'}:{bbox:bbox.join(','),bboxSR:'3857',imageSR:'3857',size:`${width},${height}`,format:'png32',transparent:'false',f:'image'});
 if(date){params.set('layer','history');params.set('TIME',date);}
 if(!isWms&&layer.arcgisLayers)params.set('layers',layer.arcgisLayers);
 (async()=>{
  const controller=new AbortController();
  const cancel=()=>controller.abort();res.on('close',cancel);
  const timer=setTimeout(cancel,25000);
  try {
   const response=await fetch(layer.endpoint+(isWms?'?':'/export?')+params,{signal:controller.signal,redirect:'error'});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('image/')) throw new Error('Servicio no disponible');
   const bytes=Buffer.from(await response.arrayBuffer());
   if(process.env.VERCEL&&bytes.length>4*1024*1024){res.statusCode=413;return res.end('Imagen demasiado grande. Reduce la zona o el tamaño de descarga.');}
   if(bytes.length>24*1024*1024) throw new Error('Imagen demasiado grande');
   res.setHeader('Content-Type',response.headers.get('content-type'));
   res.setHeader('Cache-Control','public, max-age=3600');res.end(bytes);
  } catch {if(!res.destroyed){res.statusCode=502;res.end('El proveedor no ha podido servir esta imagen.');}}
  finally {clearTimeout(timer);res.off('close',cancel);}
 })();
}
