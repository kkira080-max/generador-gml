export function addExtraImageryLayers(catalog) {
 const entry={
  id:'chs-riegos1976',name:'RiegosToran1976 · Planos de riego (CHS)',
  year:1976,group:'Históricas',enabled:true,
  endpoint:'https://www.chsegura.es/server/rest/services/VISOR_CHSIC3/VISOR_PUBLICO_ETRS89_v5_InfraRiegos1976/MapServer',
  arcgisLayers:'show:0',attribution:'CHS · InfraestrRiegosToran1976',
  bounds:[[37.94401350992462,-1.7348455235762699],[38.25810702046774,-0.6401923457422608]]
 };
 const index=catalog.findIndex(layer=>layer.id===entry.id);
 if(index<0)catalog.push(entry);else catalog[index]=entry;
 return catalog.sort((a,b)=>(a.year||9999)-(b.year||9999));
}
