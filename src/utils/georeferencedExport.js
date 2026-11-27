import proj4 from 'proj4';
import './geoUtils';
import JSZip from 'jszip';
import {worldFile} from './worldFile';
export async function georeferencedExport(layer,bounds,epsg,pixels=2000) {
 if(!['25827','25828','25829','25830','25831','4082','4083','32628'].includes(String(epsg)))throw new Error('Selecciona el HUSO/EPSG en el sidebar.');
 // Densify all edges: projected bounds may curve between screen corners.
 const points=[];
 for(let i=0;i<=32;i++){
  const t=i/32,x=bounds.getWest()+(bounds.getEast()-bounds.getWest())*t,y=bounds.getSouth()+(bounds.getNorth()-bounds.getSouth())*t;
  for(const p of [[x,bounds.getSouth()],[x,bounds.getNorth()],[bounds.getWest(),y],[bounds.getEast(),y]])points.push(proj4('EPSG:4326','EPSG:'+epsg,p));
 }
 const bbox=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
 const w=bbox[2]-bbox[0],h=bbox[3]-bbox[1],pixel=Math.max(w,h)/pixels;
 const width=Math.ceil(w/pixel),height=Math.ceil(h/pixel);
 if(!Number.isFinite(pixel)||pixel<=0||Math.min(width,height)<32)throw new Error('Selecciona una zona rectangular más amplia.');
 bbox[2]=bbox[0]+width*pixel;bbox[3]=bbox[1]+height*pixel;
 const response=await fetch('/api/imagery/georeferenced?'+new URLSearchParams({id:layer.id,epsg:String(epsg),bbox:bbox.join(','),width:String(width),height:String(height)}),{signal:AbortSignal.timeout(65000)});
 if(!response.ok)throw new Error(await response.text());
 const extent=JSON.parse(response.headers.get('X-Image-Extent'));
 const blob=await response.blob(),bitmap=await createImageBitmap(blob);
 try{if(bitmap.width!==width||bitmap.height!==height)throw new Error('El tamaño recibido no coincide con la georreferenciación.');}finally{bitmap.close();}
 const jgw=worldFile(extent,width,height),name=`${layer.id}_EPSG${epsg}_${Date.now()}`;
 const zip=new JSZip();zip.file(name+'.jpg',blob);zip.file(name+'.jgw',jgw);
 zip.file('LEEME.txt',`${layer.name}\n${layer.attribution}\nEPSG:${epsg}. Unidades: metros.\nImagen: ${width} x ${height} píxeles.\nEsquina inferior izquierda: ${extent[0]}, ${extent[1]}\nAncho: ${extent[2]-extent[0]} m; alto: ${extent[3]-extent[1]} m. Giro: 0.\nEl JGW referencia el centro del píxel superior izquierdo y no almacena el EPSG. Mantén JPG y JGW juntos con el mismo nombre.\nAutoCAD estándar puede requerir inserción manual; Map 3D/Civil 3D/Raster Design permiten leer la georreferenciación. El dibujo debe usar el mismo sistema y unidades.\nLa resolución de salida no mejora el detalle original.\nDescargado a través del portal Generador GML · https://generador-gml.xyz/\n`);
 return {blob:await zip.generateAsync({type:'blob'}),name:name+'.zip'};
}
