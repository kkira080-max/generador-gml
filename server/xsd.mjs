import {readFile, readdir} from 'node:fs/promises';
import {validateXML} from 'xmllint-wasm';
import {DOMParser} from '@xmldom/xmldom';
const directory = new URL('./schemas/', import.meta.url);
const schemas = Promise.all((await readdir(directory)).filter(n=>n.endsWith('.xsd')).map(async fileName=>({fileName, contents:await readFile(new URL(fileName,directory),'utf8')})));
let running = false;
export async function validateParcelXsd(xml) {
  if (typeof xml !== 'string' || Buffer.byteLength(xml) > 5*1024*1024) throw Error('El GML debe ser texto de hasta 5 MB.');
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return {valid:false, errors:[{message:'No se admiten DTD ni entidades externas.'}]};
  // WFS members permit foreign namespaces with processContents=lax. Reject
  // unsupported feature types explicitly, so an unknown CP namespace cannot pass.
  const parseErrors=[];
  const doc = new DOMParser({errorHandler:{warning:m=>parseErrors.push(m),error:m=>parseErrors.push(m),fatalError:m=>parseErrors.push(m)}}).parseFromString(xml,'text/xml');
  const root=doc.documentElement;
  const members = root ? [...Array.from(root.childNodes)].filter(n=>n.nodeType===1 && n.localName==='member') : [];
  if (!root || root.namespaceURI!=='http://www.opengis.net/wfs/2.0' || root.localName!=='FeatureCollection' || !members.length) parseErrors.push('Se requiere una colección WFS 2.0 con parcelas.');
  for (const member of members) {
    const features=Array.from(member.childNodes).filter(n=>n.nodeType===1);
    if(features.length!==1 || features[0].namespaceURI!=='http://inspire.ec.europa.eu/schemas/cp/4.0' || features[0].localName!=='CadastralParcel') parseErrors.push('Cada miembro debe contener una CadastralParcel INSPIRE 4.0.');
  }
  if(parseErrors.length) return {valid:false,errors:parseErrors.map(message=>({message}))};
  if (running) throw Error('El validador XSD está ocupado. Reintenta en unos segundos.');
  running = true;
  try {
    const files = await schemas;
    const result = await validateXML({xml:[{fileName:'entrega.gml',contents:xml}], schema:files.filter(f=>f.fileName==='profile.xsd'), preload:files.filter(f=>f.fileName!=='profile.xsd'), maxMemoryPages:2048});
    return {valid:result.valid, errors:result.errors.slice(0,50), profile:'WFS 2.0 / INSPIRE CadastralParcels 4.0', scope:'GML de entrega generado', checkedAt:new Date().toISOString()};
  } finally { running=false; }
}
