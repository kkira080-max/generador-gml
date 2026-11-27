import {readFile,writeFile} from 'node:fs/promises';
import proj4 from 'proj4';
import {addIdermLayers} from './iderm-layers.mjs';
import {addExtraImageryLayers} from './extra-imagery-layers.mjs';
proj4.defs('EPSG:25830','+proj=utm +zone=30 +ellps=GRS80 +units=m +no_defs');
const services=JSON.parse(await readFile('scratch/imagery-services.json','utf8'));
const names=['Ruiz de Alda 1929-30','Vuelo Americano 1956','Vuelo Geofasa 1969','Interministerial 1977','Orto 1987','OLEÍCOLA 1997','Orto 1999','FEGA 2002','PNOA 2004','PNOA 2007','PNOA 2009-2011','PNOA 2012-2013','PNOA 2016 (Murcia)','PNOA 2017 (C. Valenciana)','PNOA 2018 (C.Valenc/C.L.M.)','PNOA 2019 (Murcia/Andalucía)','PNOA 2021 (C.Valenc/C.L.M.)','PNOA 2022 (Murcia/Andalucía)','PNOA 2024-2025','Landsat 1984','Landsat 1990','Landsat 1995','SPOT 2005','SPOT 2008','SPOT 2012','SENTINEL Enero 2016','SENTINEL Agosto 2018','SENTINEL Septiembre 2021'];
const catalog=services.map((s,i)=>({id:'chs-'+i,name:names[i],year:Number(names[i].match(/\d{4}/)[0]),group:i>=19?'Satélite':i>=8?'PNOA':'Históricas',endpoint:s.endpoint,attribution:s.copyright || 'CHS · '+names[i],bounds:[proj4('EPSG:25830','EPSG:4326',[s.extent.xmin,s.extent.ymin]).reverse(),proj4('EPSG:25830','EPSG:4326',[s.extent.xmax,s.extent.ymax]).reverse()],enabled:true}));
for(const [id,name,suffix] of [['mtn','Mapa Topográfico Nacional','MTN_Iberpix'],['base','Mapa Base (CHS)','raster_base'],['relieve','Rel. sombreado (Lidar 5m CNIG)','relieve_base']]){
 const endpoint='https://www.chsegura.es/server/rest/services/VISOR_CHSIC3/VISOR_PUBLICO_ETRS89_v5_'+suffix+'/MapServer';
 const j=await (await fetch(endpoint+'?f=json',{signal:AbortSignal.timeout(20000)})).json();
 catalog.push({id,name,group:'Topografía y relieve',endpoint,enabled:!j.error,attribution:j.copyrightText || 'CHS · IGN/CNIG',bounds:[[36,-4],[40.5,1]]});
}
for(const [id,name,year] of [['iderm1945','Orto 1945 (IDERM)',1945],['iderm1981','Orto 1981 (IDERM)',1981],['iderm2006','Spot Murcia 2006 (IDERM)',2006],['idermtopo','Topográfico Murcia (IDERM)',null]]) catalog.push({id,name,year,group:year?'Históricas':'Topografía y relieve',enabled:false,reason:'Servicio IDERM pendiente de disponibilidad y verificación',attribution:'IDERM / IMIDA'});
addIdermLayers(catalog);
addExtraImageryLayers(catalog);
await writeFile('src/utils/imageryCatalog.json',JSON.stringify(catalog,null,2)+'\n');
console.log(catalog.length,'capas',catalog.filter(x=>x.enabled).length,'verificadas');
