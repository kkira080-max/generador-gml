import {useEffect,useRef,useState} from 'react';
import L from 'leaflet';
import {catalog,DEFAULT_IMAGERY,imageUrl,overlapsCoverage} from '../utils/imagery';
import './ImageryExplorer.css';
import {imageryTiles} from '../utils/imageryTiles';
import GeoreferencedDownload from './GeoreferencedDownload';

const available=catalog.filter(x=>x.enabled);
const getLayer=id=>available.find(x=>x.id===id)||available[0];
function ImageryThumbnail({id}) {
 const [failed,setFailed]=useState(false);
 if(failed)return <div className="imagery-unavailable">Vista previa no disponible</div>;
 return <img loading="lazy" fetchPriority="low" decoding="async" alt="" src={imageUrl(id,[-128000,4577000,-125000,4579000],180,120)} onError={()=>setFailed(true)}/>;
}
export default function ImageryExplorer({map,open,onClose,settings=DEFAULT_IMAGERY,onChange,parcels=[],historicalActive=false,historicalDate,historicalOpacity=1,huso,onHusoRequired}) {
 const config={...DEFAULT_IMAGERY,...settings};
 for(const side of ['left','right'])if(config[side]==='chs-1')config[side]='iderm1956';
 const [collapsed,setCollapsed]=useState(false),[group,setGroup]=useState('Todas'),[query,setQuery]=useState('');
 const [target,setTarget]=useState('left'),[playing,setPlaying]=useState(false),[interval,setIntervalSeconds]=useState(3);
 const [status,setStatus]=useState({}),[exporting,setExporting]=useState(false),[error,setError]=useState('');
 const [downloadReady,setDownloadReady]=useState(null);
 useEffect(()=>()=>{if(downloadReady)URL.revokeObjectURL(downloadReady.url);},[downloadReady]);
 const panes=useRef({}),current=useRef(config);current.current=config;
 const update=patch=>onChange({...current.current,...patch});
 const left=getLayer(config.left),right=getLayer(config.right);
 const filtered=catalog.filter(x=>(group==='Todas'||x.group===group)&&x.name.toLowerCase().includes(query.toLowerCase()));
 const timeline=filtered.filter(x=>x.enabled&&x.year);
 const chosen=config.compare?target:'left';
 const index=Math.max(0,timeline.findIndex(x=>x.id===config[chosen]));
 useEffect(()=>{if(open)setCollapsed(false);else setPlaying(false);},[open]);
 useEffect(()=>{setPlaying(false);},[config.compare,group,query]);
 useEffect(()=>{
  if(!playing||config.compare||timeline.length<2)return;
  const timer=window.setInterval(()=>{
   if(Object.values(status).some(x=>x==='Cargando…'))return;
   const i=timeline.findIndex(x=>x.id===current.current.left);
   update({left:timeline[(i+1)%timeline.length].id,enabled:true});
  },interval*1000);
  return ()=>clearInterval(timer);
 },[playing,interval,timeline.map(x=>x.id).join(','),config.compare,status]);
 useEffect(()=>{
  if(!map)return;
  if(!config.enabled)return;
  const pane=map.getPane('tilePane'),container=map.getContainer();
  const visibility=pane.style.visibility,background=container.style.background;
  pane.style.visibility='hidden';container.style.background='#18181b';
  return ()=>{pane.style.visibility=visibility;container.style.background=background;};
 },[map,config.enabled]);
 useEffect(()=>{
  if(!map)return;
  for(const [name,z] of [['imagery-left',250],['imagery-right',251],['imagery-catastro',350]]) {
   const pane=map.getPane(name)||map.createPane(name);pane.style.zIndex=z;pane.style.pointerEvents='none';panes.current[name]=pane;
  }
 },[map]);
 useEffect(()=>{
  if(!map||!config.enabled||!config.catastro||historicalActive)return;
  const layer=imageryTiles({id:'catastro',attribution:'Dirección General del Catastro'},'imagery-catastro');
  layer.on('tileerror',()=>setError('La superposición del Catastro no está disponible temporalmente.'));
  layer.addTo(map);
  return ()=>map.removeLayer(layer);
 },[map,config.enabled,config.catastro,historicalActive]);
 useEffect(()=>{
  if(!map||!config.enabled)return;
  let alive=true;const layers=[];
  setError('');setStatus({});
  for(const [side,item] of [['left',left],...(config.compare?[['right',right]]:[])]) {
   const layer=imageryTiles(item,'imagery-'+side);
   let failed=false;
   const report=message=>{if(alive)setStatus(s=>({...s,[side]:message}));};
   const refresh=()=>report(!overlapsCoverage(map.getBounds(),item.bounds)?'Sin cobertura en esta ubicación':layer.isLoading()?'Cargando…':failed?'Algunas zonas no se han podido cargar':'Imagen cargada · La cobertura puede ser parcial');
   layer.on('loading',()=>{failed=false;report('Cargando…');});
   layer.on('tileerror',()=>{failed=true;});
   layer.on('load',refresh);
   map.on('moveend',refresh);
   layer.addTo(map);refresh();layers.push({layer,refresh});
  }
  return ()=>{alive=false;layers.forEach(({layer,refresh})=>{map.off('moveend',refresh);layer.off();map.removeLayer(layer);});};
 },[map,config.enabled,config.left,config.right,config.compare]);
 useEffect(()=>{
  if(!map)return;
  const clip=()=>{
   const size=map.getSize(),origin=map.containerPointToLayerPoint([0,0]),divider=origin.x+size.x*config.split/100;
   const p=panes.current['imagery-right'];
   if(p)p.style.clip=config.compare?`rect(${origin.y}px, ${origin.x+size.x}px, ${origin.y+size.y}px, ${divider}px)`:'auto';
   const leftPane=panes.current['imagery-left'];
   if(leftPane)leftPane.style.clip=config.compare?`rect(${origin.y}px, ${divider}px, ${origin.y+size.y}px, ${origin.x}px)`:'auto';
  };
  clip();map.on('move zoom resize',clip);
  return ()=>map.off('move zoom resize',clip);
 },[map,config.compare,config.split]);
 const select=id=>{setPlaying(false);update({[chosen]:id,enabled:true});};
 const close=()=>{setPlaying(false);update({enabled:false});onClose();};
 async function download(format) {
  setPlaying(false);setExporting(true);setError('');
  try {
   const {exportImagery}=await import('../utils/imageryExport');
   const result=await exportImagery({map,config:{...current.current,...(historicalActive?{catastro:true,catastroDate:historicalDate,catastroOpacity:historicalOpacity}:{})},parcels,format});
   const url=URL.createObjectURL(result.blob);setDownloadReady({...result,url});
   const a=document.createElement('a');a.href=url;a.download=result.name;document.body.appendChild(a);a.click();a.remove();
  }
  catch(e){setError(e.message);}finally{setExporting(false);}
 }
 if(!open)return null;
 return <>
  <section className={`imagery-panel ${collapsed?'imagery-collapsed':''}`} aria-label="Ortofotos históricas">
   <header><strong>ORTOFOTOS HISTÓRICAS</strong><div><button title={collapsed?'Desplegar':'Plegar'} onClick={()=>setCollapsed(!collapsed)}>{collapsed?'+':'−'}</button><button title="Cerrar ortofotos y restaurar mapa" onClick={close}>×</button></div></header>
   {!collapsed&&<>
    <label>Serie<select value={group} onChange={e=>setGroup(e.target.value)}>{['Todas','Históricas','PNOA','Satélite','Topografía y relieve'].map(g=><option key={g}>{g}</option>)}</select></label>
    <label className="imagery-check"><input type="checkbox" checked={config.compare} onChange={e=>{setPlaying(false);update({compare:e.target.checked,enabled:true});}}/> Comparar mapas</label>
    {historicalActive ? <small>Catastro histórico superpuesto · {historicalDate}. Cambia la fecha, la opacidad o selecciona «Actual» en el sidebar.</small> : <label className="imagery-check"><input type="checkbox" checked={!!config.catastro} onChange={e=>update({catastro:e.target.checked})}/> Superponer Catastro actual</label>}
    {config.compare?<div className="imagery-selectors">{[['left','Izquierda'],['right','Derecha']].map(([side,label])=><label key={side}><button aria-pressed={target===side} onClick={()=>setTarget(side)}>{label}</button><select aria-label={`Mapa ${label.toLowerCase()}`} value={config[side]} onFocus={()=>setTarget(side)} onChange={e=>update({[side]:e.target.value,enabled:true})}>{available.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>)}<button onClick={()=>update({left:config.right,right:config.left})}>⇄ Intercambiar lados</button></div>:<p className="imagery-current">{left.name}</p>}
    <div className="imagery-timeline"><button aria-label="Fecha anterior" disabled={!timeline.length||index===0} onClick={()=>select(timeline[index-1].id)}>‹</button><input aria-label="Línea temporal" type="range" min="0" max={Math.max(0,timeline.length-1)} value={index} disabled={!timeline.length} onChange={e=>select(timeline[Number(e.target.value)].id)}/><button aria-label="Fecha siguiente" disabled={!timeline.length||index===timeline.length-1} onClick={()=>select(timeline[index+1].id)}>›</button></div>
    <div className="imagery-years">{timeline.map(x=><button key={x.id} title={x.name} aria-pressed={config[chosen]===x.id} onClick={()=>select(x.id)}>{x.year}</button>)}</div>
    <div className="imagery-play"><button disabled={config.compare||timeline.length<2} onClick={()=>setPlaying(!playing)}>{playing?'❚❚ Pausar':'▶ Reproducir'}</button><label>Intervalo <input aria-label="Intervalo en segundos" type="number" min="2" max="30" value={interval} onChange={e=>setIntervalSeconds(Math.max(2,Math.min(30,Number(e.target.value)||2)))}/> s</label></div>
    <input type="search" placeholder="Buscar mapa o año…" aria-label="Buscar mapa o año" value={query} onChange={e=>setQuery(e.target.value)}/>
    <div className="imagery-gallery">{filtered.map(item=><button key={item.id} disabled={!item.enabled} title={item.reason||item.name} aria-pressed={config[chosen]===item.id} onClick={()=>select(item.id)}>
     {item.enabled?<ImageryThumbnail key={item.id} id={item.id}/>:<div className="imagery-unavailable">Sin servicio</div>}
     <span>{item.name}</span>{!item.enabled&&<small>{item.reason}</small>}
    </button>)}</div>
    <div className="imagery-status" role="status">{Object.entries(status).map(([side,message])=><div key={side}>{config.compare?(side==='left'?'Izquierda: ':'Derecha: '):''}{message}</div>)}</div>
    <button onClick={()=>{const b=getLayer(config[chosen]).bounds;if(b)map.fitBounds(b,{padding:[40,40]});}}>Ver ámbito de la capa</button>
    <small>Las campañas pueden tener cobertura parcial y distinta resolución. Miniaturas de referencia de la región de Murcia.</small>
    <strong>Captura del visor · Sin georreferenciación</strong>
    <small>Imagen para consultar, imprimir o compartir.</small>
    <div className="imagery-download"><button disabled={exporting||!config.enabled} onClick={()=>download('png')}>↓ Captura PNG</button><button disabled={exporting||!config.enabled} onClick={()=>download('pdf')}>↓ Captura PDF</button><span>{exporting?'Preparando…':''}</span></div>
    <GeoreferencedDownload map={map} layer={getLayer(config[chosen])} huso={huso} onHusoRequired={onHusoRequired} onSelectArea={()=>setPlaying(false)}/>
    {downloadReady&&<details className="imagery-export-ready"><summary>Descarga preparada · Vista previa</summary><a href={downloadReady.url} download={downloadReady.name}>Guardar {downloadReady.name}</a><img alt="Vista previa de la descarga cartográfica" src={downloadReady.preview}/></details>}
    {error&&<p role="alert" className="imagery-error">{error}</p>}
   </>}
  </section>
  {config.enabled&&<div className="imagery-captions"><span>{left.name}</span>{config.compare&&<span>{right.name}</span>}</div>}
  {config.enabled&&config.compare&&<div className="imagery-divider" style={{left:`${config.split}%`}}>
   <button role="slider" aria-label="División de comparación" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(config.split)}
    onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();update({split:e.key==='Home'?0:e.key==='End'?100:Math.max(0,Math.min(100,config.split+(e.key==='ArrowLeft'?-2:2)))});}}}
    onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);}}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const box=map.getContainer().getBoundingClientRect();update({split:Math.max(0,Math.min(100,100*(e.clientX-box.left)/box.width))});}}}>↔</button>
  </div>}
 </>;
}
