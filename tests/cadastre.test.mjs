import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from '@xmldom/xmldom';
import { queryCadastre } from '../src/utils/cadastreQuery.js';
globalThis.DOMParser = DOMParser;
const collection = '<FeatureCollection xmlns="http://www.opengis.net/wfs/2.0" xmlns:cp="urn:cp" numberMatched="1" numberReturned="1"><cp:CadastralParcel/></FeatureCollection>';
const exception = detail => `<ExceptionReport xmlns="urn:ows"><Exception><ExceptionText>${detail}</ExceptionText></Exception></ExceptionReport>`;
const parse = () => [{cadastralId:'ES.SDGC.CP.test', name:'test'}];

test('consulta extensa se divide bajo 1 km² y deduplica las parcelas completas', async () => {
  const boxes = [];
  const result = await queryCadastre([500000,4200000,501405,4200793], '25830', parse, async url => {
    const box = new URL(url).searchParams.get('BBOX').split(',').map(Number);
    assert.ok((box[2]-box[0])*(box[3]-box[1]) < 1000000);
    boxes.push(box);
    return new Response(collection);
  });
  assert.equal(boxes.length,2);
  assert.equal(result.length,1);
  assert.equal(boxes[0][2],boxes[1][0]);
  assert.equal(boxes[0][0],500000);
  assert.equal(boxes[1][2],501405);
});

test('subdivide la excepción de extensión y las respuestas truncadas', async () => {
  for (const first of [exception('Area of extension out of limits'), collection.replace('numberMatched="1"','numberMatched="2"')]) {
    let calls = 0;
    const result = await queryCadastre([0,0,100,100], '25830', parse, async () => new Response(++calls === 1 ? first : collection));
    assert.equal(calls,3);
    assert.equal(result.length,1);
  }
});

test('no devuelve una referencia parcial si falla una zona; conserva el motivo WFS', async () => {
  let calls = 0;
  await assert.rejects(queryCadastre([0,0,1405,793], '25830', parse, async () =>
    new Response(++calls === 1 ? collection : exception('Invalid SRS'))), /Invalid SRS.*no es un resultado negativo/);
  await assert.rejects(queryCadastre([0,0,NaN,100], '25830', parse), /coordenadas válidas/);
  await assert.rejects(queryCadastre([0,0,100,100], '25830', parse, async () => new Response('<html/>')), /no reconocida/);
});

test('acota los reintentos de un servicio que rechaza todas las zonas', async () => {
  let calls = 0;
  await assert.rejects(queryCadastre([0,0,100,100], '25830', parse, async () => {
    calls++;
    return new Response(exception('Area of extension out of limits'));
  }), /límites de descarga/);
  assert.ok(calls < 128);
});

test('acepta contadores coincidentes aunque Catastro omita un miembro XML', async () => {
  let calls = 0;
  const result = await queryCadastre([0,0,100,100], '25830', parse, async () => {
    calls++;
    return new Response(collection.replace('numberMatched="1" numberReturned="1"','numberMatched="2" numberReturned="2"'));
  });
  assert.equal(calls,1);
  assert.equal(result.length,1);
});
