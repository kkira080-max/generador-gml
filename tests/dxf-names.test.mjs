import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDXF} from '../src/utils/dxfParser.js';
import {generateGMLv4} from '../src/utils/gmlGenerator.js';

const poly = (x, y=4200000) => [0,'LWPOLYLINE',8,'fincas',90,4,70,1,
  10,x,20,y,10,x+10,20,y,10,x+10,20,y+10,10,x,20,y+10];
const text = (name,x,y=4200005,extra=[]) => [0,'TEXT',8,'nombres',10,x,20,y,40,3,1,name,...extra];
const parse = (...entities) => parseDXF({name:'prueba.dxf',text:async()=>[0,'SECTION',2,'ENTITIES',...entities.flat(),0,'ENDSEC',0,'EOF'].join('\n')},'25830');

test('DXF: nombres interiores cortos no son sustituidos por referencias vecinas largas',async()=>{
  const parcels=await parse(poly(500000),poly(500010),text('A',500005),text('FR-123456789',500015));
  assert.deepEqual(parcels.map(p=>p.name),['A','FR-123456789']);
  const xml=generateGMLv4(parcels,'25830');
  assert.match(xml,/>A</);
  assert.match(xml,/>FR-123456789</);
});
test('DXF: TEXT centrado usa el segundo punto de alineación de AutoCAD',async()=>{
  const parcels=await parse(poly(500000),poly(500010),text('Finca central',500015,4200005,[72,1,73,2,11,500005,21,4200005]));
  assert.deepEqual(parcels.map(p=>p.name),['Finca central','1a']);
  assert.ok(parcels[0].labelPosition.every(Number.isFinite));
});
test('DXF: no toma textos exteriores y genera nombres sin colisionar con los existentes',async()=>{
  const parcels=await parse(poly(500000),poly(500010),poly(500020),text('1a',500005),text('FR-999999',500015,4200011));
  assert.deepEqual(parcels.map(p=>p.name),['1a','1b','1c']);
});
test('DXF: MTEXT conserva el texto y elige el rótulo interior más centrado',async()=>{
  const parcels=await parse(poly(500000),text('Nota lateral',500001,4200001),
    [0,'MTEXT',8,'nombres',10,500005,20,4200005,40,2,71,5,1,'{\\fArial;Finca Norte}']);
  assert.equal(parcels[0].name,'Finca Norte');
});
test('DXF: dos polígonos de misma área y primer vértice no se eliminan como duplicados',async()=>{
  const triangle=[0,'LWPOLYLINE',90,4,70,1,10,500000,20,4200000,10,500020,20,4200000,10,500010,20,4200010,10,500000,20,4200000];
  assert.equal((await parse(poly(500000),triangle)).length,2);
});
