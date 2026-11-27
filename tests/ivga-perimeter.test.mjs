import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessIvga} from '../src/utils/ivgaAssessment.js';
import {compareIvgaPerimeter} from '../src/utils/ivgaPerimeter.js';
const rectangle=(name,x,y,w,h)=>({name,id:name,huso:'25830',geometry:{type:'Polygon'},originalCoords:[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]]});
test('subsanación con terreno no incorporado: compatible con advertencia y geometría roja',()=>{
  const refs=[rectangle('ref',0,0,10,10)];
  const result=assessIvga([rectangle('p',0,0,12,10)],refs,'subsanacion',{referenceCoverageComplete:true});
  assert.equal(result.isValid,true);
  assert.equal(result.publicDomainWarning,true);
  assert.ok(result.unregisteredLandArea>19);
  assert.ok(result.geometries.unregisteredLand.length);
  assert.equal(result.overlapInvasionArea,0);
});
test('no asume dominio público por falta de cobertura ni en otras operaciones',()=>{
  const refs=[rectangle('ref',0,0,10,10)], proposed=[rectangle('p',0,0,12,10)];
  assert.equal(assessIvga(proposed,refs,'subsanacion').isValid,false);
  assert.equal(assessIvga(proposed,refs,'reparcelacion',{referenceCoverageComplete:true}).isValid,false);
  assert.equal(assessIvga(proposed,[],'subsanacion',{referenceCoverageComplete:true}).isValid,false);
});
test('afección no incorporada no oculta restos catastrados ni solapes internos',()=>{
  const options={referenceCoverageComplete:true};
  const refs=[rectangle('ref',0,0,10,10),rectangle('vecino',10,0,10,10)];
  assert.equal(assessIvga([rectangle('p',0,0,12,10)],refs,'subsanacion',options).isValid,false);
  const result=assessIvga([rectangle('p',0,0,12,10),rectangle('q',1,1,1,1)],[refs[0]],'subsanacion',options);
  assert.equal(result.isValid,false);
  assert.ok(result.internalOverlapArea>0);
});
test('espacio blanco entre parcelas que se respeta no constituye un hueco',()=>{
  const refs=[rectangle('a',0,0,10,10),rectangle('b',12,0,10,10)];
  const result=assessIvga(refs,refs,'subsanacion',{referenceCoverageComplete:true});
  assert.equal(result.isValid,true);
  assert.equal(result.unregisteredLandArea,0);
});
test('IVGA positivo contrastado: identifica dos originales, no convierte colindantes en afectados',()=>{
  const f=JSON.parse(readFileSync(new URL('./fixtures/ivga-positive-translated.json',import.meta.url)));
  for(const proposed of [f.proposed,f.local]) {
    const before=JSON.stringify(proposed);
    const r=assessIvga(proposed,f.references,'reparcelacion');
    assert.equal(r.isValid,true);
    assert.equal(r.affectedParcels.length,2);
    assert.ok(r.boundaryContacts.length>0);
    assert.equal(r.gapArea,0);
    assert.equal(r.overlapInvasionArea,0);
    assert.equal(r.truncationDiagnostic.isValid,false);
    assert.equal(JSON.stringify(proposed),before);
  }
});
test('la banda permite una diferencia larga subcentimétrica sin umbral de superficie',()=>{
  const a=rectangle('a',0,0,1000,1000), b=rectangle('b',0.005,0,1000,1000);
  const r=compareIvgaPerimeter([b],[a]);
  assert.equal(r.isValid,true);
  assert.ok(r.strictPerimeter.overlapInvasionArea>1);
});
test('mantiene invasión real de 0,2 m² y no descarta un vecino afectado más allá de 1 cm',()=>{
  const a=rectangle('a',0,0,10,10),neighbor=rectangle('vecino',10,0,10,10);
  const r=assessIvga([rectangle('p',0.02,0,10,10)],[a,neighbor]);
  assert.equal(r.isValid,false);
  assert.equal(r.affectedParcels.length,2);
});
test('no absorbe huecos y solapes internos de 0,1 m² con la banda exterior',()=>{
  const original=rectangle('ref',0,0,10,10);
  for(const width of [4.99,5.01]) {
    const r=assessIvga([rectangle('a',0,0,width,10),rectangle('b',5,0,5,10)],[original]);
    assert.equal(r.isValid,false);
    assert.ok(r.gapArea>0.09 || r.internalOverlapArea>0.09);
  }
});
