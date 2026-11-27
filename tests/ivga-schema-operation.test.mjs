import test from 'node:test';
import assert from 'node:assert/strict';
import {validateParcelXsd} from '../server/xsd.mjs';
import {generateGMLv4} from '../src/utils/gmlGenerator.js';
import {assessOperation} from '../src/utils/ivgaOperations.js';
const ref='2533618XH6123S';
const other='2533619XH6123S';
const affected=[{reference:ref},{reference:other}];
const local={name:'NUEVA_1'};
const retained={name:ref};
test('matriz de operaciones: segregación/división, agregación/agrupación y subsanación',()=>{
  assert.deepEqual(assessOperation([retained,local],affected.slice(0,1)).compatible,['segregacion','subsanacion']);
  assert.deepEqual(assessOperation([local,{name:'NUEVA_2'}],affected.slice(0,1)).compatible,['division']);
  assert.equal(assessOperation([retained,local],affected.slice(0,1),'division').valid,false);
  assert.deepEqual(assessOperation([retained],affected).compatible,['agregacion','subsanacion']);
  assert.deepEqual(assessOperation([local],affected).compatible,['agrupacion']);
  assert.deepEqual(assessOperation([retained,{name:other}],affected).compatible,['subsanacion']);
  assert.deepEqual(assessOperation([local,{name:'NUEVA_2'},{name:'NUEVA_3'}],affected).compatible,['subsanacion','reparcelacion']);
});
test('identidad real tiene prioridad sobre etiqueta y rechaza referencias ajenas y duplicadas',()=>{
  assert.equal(assessOperation([{name:'Etiqueta',cadastralIdentity:{namespace:'ES.SDGC.CP',localId:ref}}],affected).valid,true);
  assert.equal(assessOperation([{name:'9999999XX9999X'}],affected).valid,false);
  assert.equal(assessOperation([local,local],affected).valid,false);
  assert.equal(assessOperation([{name:'x',cadastralIdentity:{namespace:'inventado',localId:'x'}}],affected).valid,false);
});
test('XSD oficial acepta entrega y rechaza estructura, tipos y namespaces incorrectos',async()=>{
  const xml=generateGMLv4([{...local,area:100,huso:'25830',geometry:{type:'Polygon'},originalCoords:[[[500000,4000000],[500010,4000000],[500010,4000010],[500000,4000010],[500000,4000000]]]}],'25830');
  assert.equal((await validateParcelXsd(xml)).valid,true);
  for (const invalid of [xml.replace(/<cp:geometry>[\s\S]*?<\/cp:geometry>/,''),xml.replace('>100</cp:areaValue>','>no-numérico</cp:areaValue>'),xml.replaceAll('schemas/cp/4.0','schemas/cp/inventado')]) {
    assert.equal((await validateParcelXsd(invalid)).valid,false);
  }
  assert.equal((await validateParcelXsd('<!DOCTYPE test [<!ENTITY x SYSTEM "file:///secret">]><test>&x;</test>')).valid,false);
});
