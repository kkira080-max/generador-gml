// Public MapStore configuration: /mapstore/rest/geostore/data/2877.
// Verified GetMap in EPSG:3857 for all three campaigns.
export function addIdermLayers(catalog) {
 const legacyIndex=catalog.findIndex(item=>item.id==='chs-1');
 if(legacyIndex>=0)catalog.splice(legacyIndex,1);
 for(const [id,name,year,wmsLayer,bounds] of [
  ['iderm1945','Orto 1945 (IDERM)',1945,'1945-USAF',[[37.37471123941872,-2.3966543518060353],[38.72006852202125,-0.6539710098211127]]],
  ['iderm1956','Vuelo Americano 1956 (IDERM)',1956,'1956-USAF',[[37.34971371024645,-2.361772423977484],[38.79860917548681,-0.6079115189916611]]],
  ['iderm1981','Orto 1981 (IDERM)',1981,'1981_CARM',[[37.337733038406704,-2.3615352237435427],[38.80582062056225,-0.6076705874582162]]]
 ]) {
  const entry={id,name,year,group:'Históricas',type:'wms',endpoint:'https://ortofotos-gis.carm.es/geoserver/ORTOFOTOS/wms',wmsLayer,bounds,enabled:true,attribution:'IDERM / CARM · '+name};
  const index=catalog.findIndex(item=>item.id===id);
  if(index<0)catalog.push(entry);else catalog[index]=entry;
 }
 return catalog.sort((a,b)=>(a.year||9999)-(b.year||9999));
}
