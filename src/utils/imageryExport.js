import L from 'leaflet';
import {catalog,imageUrl,overlapsCoverage} from './imagery';
import {parcelLabelPoint} from './parcelLabel';

async function loadImage(url) {
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw new Error('No se puede descargar una de las imágenes. Prueba de nuevo cuando el servicio esté disponible.');
 const blob=await response.blob();
 if(!blob.type.startsWith('image/'))throw new Error('El proveedor no devolvió una imagen válida.');
 return createImageBitmap(blob);
}
export async function exportImagery({map,config,parcels,format}) {
 const bounds=map.getBounds(),size=map.getSize();
 const sw=L.CRS.EPSG3857.project(bounds.getSouthWest()),ne=L.CRS.EPSG3857.project(bounds.getNorthEast());
 const bbox=[sw.x,sw.y,ne.x,ne.y];
 const scale=Math.min(1.5,2000/size.x,1600/size.y),width=Math.round(size.x*scale),height=Math.round(size.y*scale);
 const left=catalog.find(x=>x.id===config.left),right=catalog.find(x=>x.id===config.right);
 const items=config.compare?[left,right]:[left];
 if(items.some(x=>!x||!overlapsCoverage(bounds,x.bounds)))throw new Error('Una capa no cubre la vista actual. Acércate a su ámbito antes de descargar.');
 // Freeze geometry and labels before awaiting the network.
 const features=structuredClone(parcels);
 const images=[];
 try {
  for(const item of items)images.push(await loadImage(imageUrl(item.id,bbox,width,height)));
  if(config.catastro)images.push(await loadImage(imageUrl('catastro',bbox,width,height,config.catastroDate)));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height+112;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,width,canvas.height);
  ctx.drawImage(images[0],0,0,width,height);
  if(config.compare){const x=Math.round(width*config.split/100);ctx.save();ctx.beginPath();ctx.rect(x,0,width-x,height);ctx.clip();ctx.drawImage(images[1],0,0,width,height);ctx.restore();ctx.strokeStyle='#38bdf8';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();}
  if(config.catastro){ctx.save();ctx.globalAlpha=config.catastroOpacity??1;ctx.drawImage(images[images.length-1],0,0,width,height);ctx.restore();}
  const xy=coord=>{const p=L.CRS.EPSG3857.project(L.latLng(coord[1],coord[0]));return [(p.x-sw.x)/(ne.x-sw.x)*width,(ne.y-p.y)/(ne.y-sw.y)*height];};
  ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
  for(const feature of features){
   const geometry=feature.geometry;if(!geometry||!['Polygon','MultiPolygon'].includes(geometry.type))continue;
   const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
   ctx.beginPath();for(const polygon of polygons)for(const ring of polygon){ring.forEach((coord,i)=>{const [x,y]=xy(coord);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.closePath();}
   const red=feature.properties?.type==='ivga_encroachment';ctx.strokeStyle=red?'#ff2020':'#00bbdf';ctx.fillStyle=red?'rgba(255,32,32,.3)':'rgba(0,187,223,.05)';ctx.lineWidth=2;ctx.fill('evenodd');ctx.stroke();
   const name=feature.name||feature.properties?.name;
   if(name&&!feature.properties?.type){const point=parcelLabelPoint(geometry);if(point){const [x,y]=xy(point);ctx.font='bold 13px sans-serif';const w=ctx.measureText(name).width;ctx.fillStyle='rgba(255,255,255,.85)';ctx.fillRect(x-w/2-4,y-11,w+8,20);ctx.fillStyle='#132b3d';ctx.textAlign='center';ctx.fillText(name,x,y+4);}}
  }
  ctx.restore();
  ctx.font='bold 23px sans-serif';ctx.textAlign='left';
  function caption(text,x){const w=ctx.measureText(text).width;ctx.fillStyle='rgba(15,23,42,.85)';ctx.fillRect(x,12,w+20,40);ctx.fillStyle='white';ctx.fillText(text,x+10,40);}
  caption(left.name,12);if(config.compare)caption(right.name,Math.max(width/2,width-ctx.measureText(right.name).width-44));
  const meters=map.distance(bounds.getSouthWest(),L.latLng(bounds.getSouth(),bounds.getEast()));
  const raw=meters*.18,power=10**Math.floor(Math.log10(raw));const distance=([5,2,1].find(x=>x*power<=raw)||1)*power;
  const pixels=distance/meters*width;
  ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(15,height-53,pixels+20,43);ctx.strokeStyle='#142b3a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(25,height-25);ctx.lineTo(25+pixels,height-25);ctx.stroke();ctx.fillStyle='#142b3a';ctx.font='12px sans-serif';ctx.fillText(distance>=1000?`${distance/1000} km`:`${distance} m`,25,height-32);
  ctx.fillStyle='#142b3a';ctx.fillRect(width-48,height-70,34,54);ctx.fillStyle='white';ctx.font='bold 20px sans-serif';ctx.fillText('↑',width-39,height-41);ctx.font='12px sans-serif';ctx.fillText('N',width-36,height-23);
  ctx.fillStyle='#142b3a';ctx.font='bold 15px sans-serif';ctx.fillText(config.compare?'Comparación de cartografía histórica':'Cartografía histórica',16,height+25);
  ctx.font='11px sans-serif';
  const attribution=[...new Set(items.map(x=>x.attribution)),...(config.catastro?[`Dirección General del Catastro${config.catastroDate?' · Histórico '+config.catastroDate:' · Actual'}`]:[])].join(' · ');
  const lines=[`Exportado: ${new Date().toLocaleString('es-ES')} · Visualización EPSG:3857`,attribution,'Las fechas corresponden a campañas; la cobertura puede ser parcial. Captura sin georreferenciación incorporada.'];
  lines.forEach((line,i)=>ctx.fillText(line,16,height+46+i*18,width-32));
  const portalCredit='Descargado a través del portal Generador GML · https://generador-gml.xyz/';
  ctx.font='bold 12px sans-serif';ctx.fillStyle='#0369a1';
  ctx.fillText(portalCredit,16,height+102,width-32);
  let blob;
  if(format==='pdf'){
   const {jsPDF}=await import('jspdf');const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
   const mapCanvas=document.createElement('canvas');mapCanvas.width=width;mapCanvas.height=height;mapCanvas.getContext('2d').drawImage(canvas,0,0);
   const w=Math.min(277,160*width/height),h=w*height/width;
   pdf.setFontSize(13);pdf.setTextColor(20,43,58);pdf.text(config.compare?'Comparación de cartografía histórica':'Cartografía histórica',10,12);
   pdf.addImage(mapCanvas.toDataURL('image/png'),'PNG',(297-w)/2,18,w,h);
   pdf.setFontSize(8);pdf.text(pdf.splitTextToSize(lines.join('\n'),277),10,185);
   pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.setTextColor(3,105,161);
   pdf.textWithLink(portalCredit,10,204,{url:'https://generador-gml.xyz/'});
   blob=pdf.output('blob');
  }else blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('No se ha podido crear la descarga.');
  return {blob,name:`${config.compare?'Comparacion':'Ortofoto'}_${config.left}${config.compare?'_'+config.right:''}_${new Date().toISOString().slice(0,10)}.${format}`,preview:canvas.toDataURL('image/png')};
 }finally{images.forEach(x=>x.close());}
}
