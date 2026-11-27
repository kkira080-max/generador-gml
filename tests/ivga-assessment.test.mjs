import test from 'node:test';
import assert from 'node:assert/strict';
import { assessIvga } from '../src/utils/ivgaAssessment.js';
import { preValidateMacro } from '../src/utils/geoUtils.js';
const square=(id,x=500000,size=10)=>({id,name:id,huso:'25830',geometry:{type:'Polygon'}, originalCoords:[[[x,4200000],[x+size,4200000],[x+size,4200000+size],[x,4200000+size],[x,4200000]]]});
test('dos decimales y precisión original se informan sin modificar el dibujo',()=>{
  const proposal=square('propuesta',500000.004);
  const before=JSON.stringify(proposal);
  const report=assessIvga([proposal],[square('ref')]);
  assert.equal(report.isValid,true);
  assert.equal(report.originalPrecision.isValid,false);
  assert.ok(Math.abs(report.originalPrecision.gapArea-0.04)<0.000001);
  assert.equal(JSON.stringify(proposal),before);
});
test('una invasión pequeña de un vecino lo incluye como parcialmente afectado',()=>{
  const report=preValidateMacro([square('propuesta',500000.01)],[square('ref'),square('vecino',500010)]);
  assert.equal(report.affectedParcels.length,2);
  const neighbor=report.affectedParcels.find(p=>p.reference==='vecino');
  assert.equal(neighbor.coverage,'partial');
  assert.ok(Math.abs(neighbor.coveredArea-0.1)<0.000001);
  assert.equal(report.isValid,false);
});
test('bloquea la comparación de identificadores duplicados, husos mixtos y anillos abiertos',()=>{
  const a=square('a'), b=square('a',500010);
  assert.match(assessIvga([a,b],[a]).inputErrors.join(' '),/repetido/);
  b.name='b'; b.huso='25831';
  assert.match(assessIvga([a,b],[a]).inputErrors.join(' '),/distintos sistemas/);
  a.originalCoords[0].pop();
  assert.match(assessIvga([a],[b]).inputErrors.join(' '),/sin cerrar/);
});
test('distingue un cierre subcentimétrico de un anillo abierto a dos decimales',()=>{
  const proposal=square('a');
  proposal.originalCoords[0][4][0]+=0.004;
  const report=assessIvga([proposal],[square('ref')]);
  assert.equal(report.inputErrors.length,0);
  assert.equal(report.inputWarnings.length,1);
  assert.equal(report.isValid,true);
  proposal.originalCoords[0][4][0]+=0.02;
  assert.match(assessIvga([proposal],[square('ref')]).inputErrors.join(' '),/sin cerrar/);
});
