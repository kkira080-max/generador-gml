import {useEffect,useState} from 'react';
import L from 'leaflet';
import {georeferencedExport} from '../utils/georeferencedExport';
import {overlapsCoverage} from '../utils/imagery';

export default function GeoreferencedDownload({map,layer,huso,onHusoRequired,onSelectArea}) {
 const [selecting,setSelecting]=useState(false),[bounds,setBounds]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState(null),[pixels,setPixels]=useState(2000);
 useEffect(()=>()=>{if(ready)URL.revokeObjectURL(ready.url);},[ready]);
 useEffect(()=>{
  if(!map||!bounds)return;
  const rectangle=L.rectangle(bounds,{color:'#38bdf8',weight:2,fill:false,interactive:false}).addTo(map);
  return ()=>map.removeLayer(rectangle);
 },[map,bounds]);
 useEffect(()=>{
  if(!map||!selecting)return;
  const container=map.getContainer(),cursor=container.style.cursor;
  container.style.cursor='crosshair';let first,preview;
  const point=e=>map.containerPointToLatLng(map.mouseEventToContainerPoint(e));
  const click=e=>{
   e.preventDefault();e.stopImmediatePropagation();
   if(!first){first=point(e);return;}
   const area=L.latLngBounds(first,point(e));
   if(area.getNorth()===area.getSouth()||area.getEast()===area.getWest())return;
   setBounds(area);setSelecting(false);
  };
  const move=e=>{
   if(!first)return;
   const area=L.latLngBounds(first,point(e));
   if(preview)preview.setBounds(area);else preview=L.rectangle(area,{color:'#38bdf8',weight:2,interactive:false}).addTo(map);
  };
  const escape=e=>{if(e.key==='Escape')setSelecting(false);};
  container.addEventListener('click',click,true);container.addEventListener('mousemove',move);window.addEventListener('keydown',escape);
  return ()=>{container.style.cursor=cursor;container.removeEventListener('click',click,true);container.removeEventListener('mousemove',move);window.removeEventListener('keydown',escape);if(preview)map.removeLayer(preview);};
 },[map,selecting]);
 async function download(){
  setError('');if(!huso){onHusoRequired?.();setError('Selecciona el HUSO/EPSG en el sidebar.');return;}
  const area=bounds||map.getBounds();
  if(!overlapsCoverage(area,layer.bounds)){setError('La zona no está dentro de la cobertura de esta capa.');return;}
  setBusy(true);
  try{
   const result=await georeferencedExport(layer,area,huso,pixels);
   const url=URL.createObjectURL(result.blob);setReady({url,name:result.name});
   const a=document.createElement('a');a.href=url;a.download=result.name;document.body.appendChild(a);a.click();a.remove();
  }catch(e){setError(e.message||'No se ha podido preparar la descarga.');}finally{setBusy(false);}
 }
 return <details><summary>Descargar Imagen Georreferenciada UTM ETRS89</summary>
  <small>JPG + JGW con coordenadas y tamaño de píxel en el EPSG seleccionado. Para Canarias se utiliza el sistema elegido en el sidebar.</small>
  <small>{layer.name} · {huso?`EPSG:${huso}`:'Selecciona el EPSG en el sidebar'} · Solo la imagen de esta campaña.</small>
  <div className="imagery-download">
   <button disabled={busy} onClick={()=>{setBounds(null);setSelecting(false);}}>Vista actual</button>
   <button disabled={busy} onClick={()=>{setSelecting(!selecting);onSelectArea?.();}}>{selecting?'Cancelar selección':'Elegir zona'}</button>
  </div>
  <small>{selecting?'Haz clic en dos esquinas opuestas del mapa. Esc para cancelar.':bounds?'Zona rectangular seleccionada.':'Se descargará la vista actual, encuadrada en el EPSG elegido.'}</small>
  <label>Tamaño máximo<select value={pixels} disabled={busy} onChange={e=>setPixels(Number(e.target.value))}><option value={1000}>1000 píxeles</option><option value={2000}>2000 píxeles</option><option value={2400}>2400 píxeles</option></select></label>
  <button disabled={busy||selecting||!map} onClick={download}>{busy?'Preparando imagen georreferenciada…':'↓ ZIP con JPG + JGW'}</button>
  {ready&&<a href={ready.url} download={ready.name}>Guardar ZIP preparado</a>}
  {error&&<p role="alert" className="imagery-error">{error}</p>}
 </details>;
}
