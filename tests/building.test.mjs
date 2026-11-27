import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { generateBuildingGML } from '../src/utils/buildingGmlGenerator.js';
const rings = [[[500000,4200000],[500010,4200000],[500010,4200010],[500000,4200010],[500000,4200000]]];
const parse = data => new DOMParser().parseFromString(generateBuildingGML(data,rings,'25830'),'application/xml');
const nodes = (doc,name) => doc.getElementsByTagNameNS('*',name);
test('piscina de 60 vértices: envolvente, fecha ISO, identificador y enlaces del ejemplo', () => {
  const values = `666835.3 4211964.47 666835.43 4211964.83 666835.63 4211965.15 666835.92 4211965.46 666836.2 4211965.61 666836.75 4211965.78 666837.19 4211965.77 666837.43 4211965.71 666837.67 4211965.62 666837.85 4211965.51 666838.33 4211965.07 666838.64 4211964.88 666838.89 4211964.8 666839.16 4211964.76 666839.38 4211964.8 666839.64 4211964.8 666840.18 4211964.74 666840.75 4211964.53 666841.04 4211964.36 666841.54 4211963.92 666842.05 4211963.14 666842.43 4211963.1 666842.74 4211963.29 666843.02 4211963.36 666843.2 4211963.34 666843.55 4211963.2 666843.69 4211963.09 666843.9 4211962.8 666843.96 4211962.64 666843.99 4211962.18 666843.91 4211961.95 666843.68 4211961.64 666843.36 4211961.44 666842.98 4211961.4 666842.76 4211961.45 666842.38 4211961.62 666842.13 4211961.28 666842.01 4211960.96 666841.77 4211960.51 666841.57 4211960.26 666841.09 4211959.84 666840.67 4211959.59 666840.28 4211959.44 666839.87 4211959.37 666839.39 4211959.37 666838.9 4211959.46 666838.46 4211959.64 666838.09 4211959.86 666837.74 4211960.18 666837.39 4211960.59 666837.18 4211961.03 666836.88 4211961.85 666836.63 4211962.21 666836.33 4211962.42 666835.99 4211962.6 666835.73 4211962.83 666835.47 4211963.19 666835.33 4211963.52 666835.24 4211963.98 666835.3 4211964.47`.split(/\s+/).map(Number);
  const ring = Array.from({length:values.length/2},(_,i)=>values.slice(i*2,i*2+2));
  const xml = generateBuildingGML({id:'7021123XH6172S_PI.1',usoPrincipal:'otras_construcciones',constructionNature:'openAirPool',fechaInicio:'2025-11-03T00:00:00',referenciaCatastral:'7021123XH6172S'},[ring],'25830');
  const doc = new DOMParser().parseFromString(xml,'application/xml');
  assert.equal(nodes(doc,'parsererror').length,0);
  assert.equal(nodes(doc,'lowerCorner')[0].textContent,'666835.24 4211959.37');
  assert.equal(nodes(doc,'upperCorner')[0].textContent,'666843.99 4211965.78');
  assert.equal(nodes(doc,'beginLifespanVersion')[0].textContent,'2025-11-03T00:00:00');
  assert.equal(nodes(doc,'OtherConstruction')[0].getAttribute('gml:id'),'ES.LOCAL.BU.7021123XH6172S_PI.1');
  assert.equal(nodes(doc,'posList')[0].getAttribute('count'),'60');
  assert.deepEqual(nodes(doc,'posList')[0].textContent.split(/\s+/).map(Number),values);
  const href=nodes(doc,'cadastralParcels')[0].getAttributeNS('http://www.w3.org/1999/xlink','href');
  assert.equal(new URL(href).searchParams.get('refcat'),'7021123XH6172S');
  assert.match(xml,/&amp;refcat=/);
  assert.equal(nodes(parse({usoPrincipal:'otras_construcciones'}),'addresses').length,0);
});
test('cada edificio exporta el código correspondiente a su uso, sin heredar otro', () => {
  for (const [usoPrincipal, code] of Object.entries({residential:'1_residential',agriculture:'2_agriculture',industrial:'3_industrial',office:'4_1_office'})) {
    for (const use of [usoPrincipal, code]) {
      const doc = parse({id:usoPrincipal, usoPrincipal:use});
      assert.equal(nodes(doc,'Building').length,1);
      assert.equal(nodes(doc,'currentUse')[0].textContent,code);
      assert.equal(nodes(doc,'localId')[0].textContent,usoPrincipal);
    }
  }
  assert.throws(()=>parse({usoPrincipal:'unsupported'}),/uso principal válido/);
});
test('otras construcciones tienen Polygon directo y naturaleza, sin atributos de Building', () => {
  for (const constructionNature of ['', 'openAirPool']) {
    const doc = parse({usoPrincipal:'otras_construcciones',constructionNature});
    assert.equal(nodes(doc,'OtherConstruction').length,1);
    assert.equal(nodes(doc,'Building').length,0);
    assert.equal(nodes(doc,'BuildingGeometry').length,0);
    assert.equal(nodes(doc,'currentUse').length,0);
    assert.equal(nodes(doc,'numberOfDwellings').length,0);
    const geometry=nodes(doc,'geometry')[0];
    assert.equal(geometry.getElementsByTagNameNS('*','Polygon').length,1);
    const nature=nodes(doc,'constructionNature')[0];
    if (constructionNature) assert.equal(nature.textContent,'openAirPool');
    else assert.equal(nature.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance','nil'),'true');
  }
});
