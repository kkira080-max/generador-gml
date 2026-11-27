import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessIvga} from '../src/utils/ivgaAssessment.js';
import {createIvgaReport} from '../src/utils/ivgaReport.js';
const f=JSON.parse(readFileSync(new URL('./fixtures/ivga-positive-translated.json',import.meta.url)));
function report(operation='reparcelacion') {
 const r=assessIvga(f.proposed,f.references,operation);
 return {...r,xsd:{valid:true},reportData:{proposed:f.proposed,references:f.references.filter(p=>r.affectedParcels.some(a=>a.reference===p.name)),checkedAt:'2026-11-19T10:00:00Z',huso:'25830'}};
}
test('informe PDF contiene seis secciones, operación y resultado local',()=>{
 const out=createIvgaReport(report());
 const text=Buffer.from(out.bytes).toString('latin1');
 assert.match(text,/\/Count 6\b/);
 assert.match(text,/RESULTADO LOCAL/);
 assert.match(text,/Compatible/);
 assert.match(text,/Reparcelaci/);
 assert.match(out.filename,/reparcelacion/);
 assert.match(createIvgaReport(report('subsanacion')).filename,/subsanacion/);
});
test('informe exige datos completos, XSD vigente y operación explícita',()=>{
 assert.throws(()=>createIvgaReport({...report(),reportData:null}),/Repite/);
 assert.throws(()=>createIvgaReport({...report(),xsd:{valid:false}}),/Repite/);
 assert.throws(()=>createIvgaReport(report('auto')),/Selecciona/);
});

test('modelo paginado conserva todas las resultantes y los errores reales',()=>{
 const r=report('subsanacion');
 r.isValid=false;
 r.internalOverlapArea=0.082131;
 r.reportData.proposed=Array.from({length:55},(_,i)=>({...r.reportData.proposed[0],name:`FINCA-${i+1}`,cadastralIdentity:{localId:`FINCA-${i+1}`,namespace:'ES.LOCAL.CP'}}));
 const text=Buffer.from(createIvgaReport(r).bytes).toString('latin1');
 assert.match(text,/FINCA-55/);
 assert.match(text,/0.082131/);
 assert.match(text,/Revisar/);
 assert.ok(Number(text.match(/\/Count (\d+)/)[1])>6);
});
