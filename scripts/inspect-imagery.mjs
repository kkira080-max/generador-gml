const url = 'https://www.chsegura.es/es/cuenca/cartografia/servicios-web-de-mapas/directorio-de-servicios-web-de-mapas/';
if(process.argv[2]) {
 const u=process.argv[2]; const r=await fetch(u,{signal:AbortSignal.timeout(20000)}); console.log(r.status,r.headers.get('content-type')); const t=await r.text(); console.log(t.slice(0,16000)); process.exit();
}
const h = await (await fetch(url)).text();
const paths = [...h.matchAll(/href="([^"]+)"/g)].map(x=>x[1]).filter(x=>x.startsWith('/server/') && /WMTS/.test(x));
const results = [];
for (const path of paths) {
 const endpoint = 'https://www.chsegura.es'+path.replace('/WMTS','');
 try { const j=await (await fetch(endpoint+'?f=pjson')).json(); results.push({endpoint, name:j.mapName, description:j.description, extent:j.fullExtent, spatialReference:j.spatialReference, tileInfo:j.tileInfo, copyright:j.copyrightText, error:j.error}); console.log(path, j.mapName, j.spatialReference, j.error || 'OK'); } catch(e){ console.log(path,e.message); }
}
const {writeFile}=await import('node:fs/promises');
await writeFile('scratch/imagery-services.json',JSON.stringify(results,null,2));
for(const endpoint of ['https://iderm.imida.es/arcgis/rest/services?f=pjson','https://www.chsegura.es/server/rest/services/VISOR_CHSIC3?f=pjson']) {
 try { console.log(endpoint,await (await fetch(endpoint)).text()); } catch(e){console.log(e.message);}
}
