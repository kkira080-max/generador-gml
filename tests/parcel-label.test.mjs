import {test} from 'node:test';
import assert from 'node:assert/strict';
import {booleanPointInPolygon,point,polygon} from '@turf/turf';
import {parcelLabelPoint} from '../src/utils/parcelLabel.js';
test('etiqueta dentro de una finca cóncava y fuera de sus huecos',()=>{
  const coordinates=[[[0,0],[10,0],[10,4],[4,4],[4,10],[0,10],[0,0]],[[1,1],[3,1],[3,3],[1,3],[1,1]]];
  const p=parcelLabelPoint({type:'Polygon',coordinates});
  assert.ok(booleanPointInPolygon(point(p),polygon(coordinates),{ignoreBoundary:true}));
});
test('el cierre casi coincidente no impide mostrar la etiqueta',()=>{
  const coordinates=[[[500000,4200000],[500010,4200000],[500010,4200010],[500000,4200010],[500000.00001,4200000]]];
  const p=parcelLabelPoint({type:'Polygon',coordinates});
  assert.ok(p[0]>500000 && p[0]<500010 && p[1]>4200000 && p[1]<4200010);
});
test('cada componente multipolígono permite encontrar un punto interior',()=>{
  const ring=[[0,0],[2,0],[2,2],[0,2],[0,0]];
  assert.deepEqual(parcelLabelPoint({type:'MultiPolygon',coordinates:[[ring]]}),[1,1]);
});
