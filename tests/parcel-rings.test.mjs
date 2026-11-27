import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import {parseGML} from '../src/utils/gmlParser.js';
import {parcelRings,requireParcelRings} from '../src/utils/parcelRings.js';
import {detectAndSubtractIslands} from '../src/utils/islandDetection.js';

test('GML con dos partes adyacentes conserva todos los pares originales para tabla y exportación',async()=>{
 globalThis.DOMParser=DOMParser;
 const first=[[500000.12,4200000.34],[500010.12,4200000.34],[500010.12,4200010.34],[500000.12,4200000.34]];
 const second=[[500010.12,4200000.34],[500020.12,4200000.34],[500010.12,4200010.34],[500010.12,4200000.34]];
 const xml=`<gml:FeatureCollection xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:bu="urn:building"><bu:Building gml:id="ES.SDGC.BU.TEST"><gml:Surface srsName="urn:ogc:def:crs:EPSG::25830"><gml:patches>${[first,second].map(r=>`<gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList>${r.flat().join(' ')}</gml:posList></gml:LinearRing></gml:exterior></gml:PolygonPatch>`).join('')}</gml:patches></gml:Surface></bu:Building></gml:FeatureCollection>`;
 const parcels=await parseGML({name:'building.gml',text:async()=>xml});
 assert.equal(parcels[0].geometry.type,'MultiPolygon');
 assert.deepEqual(requireParcelRings(parcels[0]),[first,second]);
 assert.deepEqual(detectAndSubtractIslands(parcels),parcels);
 const single={...parcels[0],geometry:{type:'Polygon'},originalCoords:[first]};
 assert.deepEqual(parcelRings(single),[first]);
 assert.throws(()=>requireParcelRings({...single,originalCoords:[]}),/coordenadas/);
 assert.throws(()=>requireParcelRings({...single,originalCoords:[[[NaN,0],[1,2],[3,4]]]}),/coordenadas/);
});
