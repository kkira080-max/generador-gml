import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import './MapOverview.css';

export default function MapOverview({map}) {
 const container=useRef(null);
 const panel=useRef(null),drag=useRef(null);
 const [closed,setClosed]=useState(false),[position,setPosition]=useState(null);
 const [collapsed,setCollapsed]=useState(()=>window.matchMedia('(max-width: 850px)').matches);
 useEffect(()=>{
  if(!map||collapsed||closed||!container.current)return;
  const mini=L.map(container.current,{zoomControl:false,attributionControl:true,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,touchZoom:false,keyboard:false,zoomAnimation:false,fadeAnimation:false});
  mini.attributionControl.setPrefix(false);
  mini.setView(map.getCenter(),Math.max(0,map.getZoom()-4));
  L.tileLayer('https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&Layer=OI.OrthoimageCoverage&Style=default&Format=image/jpeg&TileMatrixSet=GoogleMapsCompatible&TileMatrix={z}&TileRow={y}&TileCol={x}',{
   attribution:'<a href="https://www.ign.es/">IGN · PNOA</a>',maxZoom:19
  }).addTo(mini);
  const rectangle=L.rectangle(map.getBounds(),{color:'#38bdf8',weight:2,fillColor:'#38bdf8',fillOpacity:.12,interactive:false}).addTo(mini);
  const sync=()=>{
   const bounds=map.getBounds();
   mini.setView(bounds.getCenter(),Math.max(0,Math.min(17,mini.getBoundsZoom(bounds.pad(.65)))),{animate:false});
   rectangle.setBounds(bounds);
  };
  const navigate=e=>map.panTo(e.latlng);
  mini.on('click',navigate);
  map.on('move zoom resize',sync);
  const observer=new ResizeObserver(()=>{mini.invalidateSize({pan:false});sync();});observer.observe(container.current);
  sync();
  return ()=>{observer.disconnect();map.off('move zoom resize',sync);mini.off('click',navigate);mini.remove();};
 },[map,collapsed,closed]);
 if(!map)return null;
 if(closed)return <button className="map-overview-reopen" onClick={()=>setClosed(false)}>Mapa de situación</button>;
 return <section ref={panel} style={position?{left:position.x,top:position.y,bottom:'auto'}:undefined} className={`map-overview ${collapsed?'map-overview-collapsed':''}`} aria-label="Mapa de situación">
  <header title="Arrastra para mover el mapa de situación"
   onPointerDown={e=>{if(e.target.closest('button'))return;const box=panel.current.getBoundingClientRect();drag.current={x:e.clientX-box.left,y:e.clientY-box.top};e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();}}
   onPointerMove={e=>{if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;const parent=panel.current.parentElement.getBoundingClientRect(),box=panel.current.getBoundingClientRect();setPosition({x:Math.max(0,Math.min(parent.width-box.width,e.clientX-parent.left-drag.current.x)),y:Math.max(0,Math.min(parent.height-box.height,e.clientY-parent.top-drag.current.y))});}}
   onPointerUp={e=>{drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
   onPointerCancel={()=>{drag.current=null;}}>
   <span>⠿ MAPA DE SITUACIÓN</span><div><button type="button" aria-label={collapsed?'Desplegar mapa de situación':'Plegar mapa de situación'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}>{collapsed?'+':'−'}</button><button type="button" aria-label="Cerrar mapa de situación" onClick={()=>setClosed(true)}>×</button></div></header>
  {!collapsed&&<><div ref={container} className="map-overview-map" title="El rectángulo muestra la vista actual. Haz clic para desplazarte."/><small>Rectángulo: vista actual · Clic para desplazarte</small></>}
 </section>;
}
