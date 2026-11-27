import catalog from '../src/utils/imageryCatalog.json' with {type:'json'};
export const CAD_EPSGS=['25827','25828','25829','25830','25831','4082','4083','32628'];
export async function georeferencedImagery(req,res) {
 const url=new URL(req.url,'http://localhost'),id=url.searchParams.get('id'),epsg=url.searchParams.get('epsg');
 const layer=catalog.find(x=>x.id===id&&x.enabled);
 const bbox=(url.searchParams.get('bbox')||'').split(',').map(Number);
 const width=Number(url.searchParams.get('width')),height=Number(url.searchParams.get('height'));
 if(req.method!=='GET'){res.statusCode=405;return res.end();}
 if(!layer||!CAD_EPSGS.includes(epsg)||bbox.length!==4||bbox.some(x=>!Number.isFinite(x)||Math.abs(x)>21000000)||bbox[0]>=bbox[2]||bbox[1]>=bbox[3]||![width,height].every(x=>Number.isInteger(x)&&x>=32&&x<=2400)) {res.statusCode=400;return res.end('Capa, EPSG, extensión o tamaño no válido.');}
 const controller=new AbortController(),cancel=()=>controller.abort();
 res.on('close',cancel);const timer=setTimeout(cancel,60000);
 try {
  let imageUrl,extent=bbox;
  if(layer.type==='wms') {
   imageUrl=layer.endpoint+'?'+new URLSearchParams({SERVICE:'WMS',VERSION:'1.1.1',REQUEST:'GetMap',LAYERS:layer.wmsLayer,STYLES:'',SRS:'EPSG:'+epsg,BBOX:bbox.join(','),WIDTH:String(width),HEIGHT:String(height),FORMAT:'image/jpeg',TRANSPARENT:'FALSE'});
  } else {
   const params=new URLSearchParams({bbox:bbox.join(','),bboxSR:epsg,imageSR:epsg,size:`${width},${height}`,format:'jpg',transparent:'false',f:'json',...(layer.arcgisLayers?{layers:layer.arcgisLayers}:{})});
   const response=await fetch(layer.endpoint+'/export?'+params,{signal:controller.signal,redirect:'error'});
   if(!response.ok)throw new Error();
   const data=await response.json();
   if(data.error||!data.href||data.width!==width||data.height!==height||String(data.extent?.spatialReference?.latestWkid||data.extent?.spatialReference?.wkid)!==epsg)throw new Error();
   const target=new URL(data.href);
   if(target.protocol!=='https:'||target.host!==new URL(layer.endpoint).host)throw new Error();
   imageUrl=target.href;extent=[data.extent.xmin,data.extent.ymin,data.extent.xmax,data.extent.ymax];
   if(extent.some(x=>!Number.isFinite(x))||extent[0]>=extent[2]||extent[1]>=extent[3])throw new Error();
  }
  const response=await fetch(imageUrl,{signal:controller.signal,redirect:'error'});
  if(!response.ok||!response.headers.get('content-type')?.startsWith('image/jpeg'))throw new Error();
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>32*1024*1024)throw new Error();
  if(process.env.VERCEL&&bytes.length>4*1024*1024){res.statusCode=413;return res.end('La imagen supera el límite de descarga web. Selecciona 1000 píxeles o una zona menor.');}
  res.setHeader('Content-Type','image/jpeg');res.setHeader('X-Image-Extent',JSON.stringify(extent));res.setHeader('Cache-Control','no-store');res.end(bytes);
 }catch{if(!res.destroyed){res.statusCode=502;res.end('El proveedor no ha podido generar la imagen en el EPSG elegido. Reduce la zona o prueba otro servicio.');}}
 finally{clearTimeout(timer);res.off('close',cancel);}
}
