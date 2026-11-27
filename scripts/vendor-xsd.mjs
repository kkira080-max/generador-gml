import {mkdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const roots = ['https://schemas.opengis.net/wfs/2.0/wfs.xsd', 'https://inspire.ec.europa.eu/schemas/cp/4.0/CadastralParcels.xsd'];
const dir = new URL('../server/schemas/', import.meta.url);
await mkdir(dir, {recursive:true});
const files = new Map();
const canonical = url => url.replace(/^http:/, 'https:');
const filename = url => createHash('sha256').update(url).digest('hex').slice(0,24) + '.xsd';
async function visit(url) {
  url = canonical(url);
  if (files.has(url)) return filename(url);
  if (!['schemas.opengis.net','inspire.ec.europa.eu','www.w3.org'].includes(new URL(url).hostname)) throw Error(`Unexpected schema host: ${url}`);
  files.set(url, null);
  const response = await fetch(url, {signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw Error(`${response.status}: ${url}`);
  const original = await response.text();
  if (!/<(?:\w+:)?schema\b/.test(original)) throw Error(`Not XSD: ${url}`);
  let contents = original;
  for (const match of [...original.matchAll(/schemaLocation\s*=\s*["']([^"']+)["']/g)]) {
    const target = await visit(new URL(match[1], url).href);
    contents = contents.replace(match[0], `schemaLocation="${target}"`);
  }
  await writeFile(new URL(filename(url), dir), contents);
  files.set(url, {file:filename(url), sha256:createHash('sha256').update(original).digest('hex')});
  return filename(url);
}
const rootFiles = [];
for (const root of roots) rootFiles.push(await visit(root));
await writeFile(new URL('profile.xsd',dir), `<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:import namespace="http://www.opengis.net/wfs/2.0" schemaLocation="${rootFiles[0]}"/><xs:import namespace="http://inspire.ec.europa.eu/schemas/cp/4.0" schemaLocation="${rootFiles[1]}"/></xs:schema>`);
await writeFile(new URL('manifest.json',dir), JSON.stringify(Object.fromEntries(files),null,2));
console.log(`Vendored ${files.size} official schemas.`);
