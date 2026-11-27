import jsts from '@turf/jsts';
import clipping from 'polygon-clipping';
import {calculatePolygonArea, preValidateMacro} from './geoUtils.js';
import {AREA_EPSILON_M2} from './validationPolicy.js';

// BOE-A-2015-11655, séptimo 2.d: ±1 cm at the external perimeter.
// The band is a local geometric approximation, not Catastro's unpublished engine.
export const PERIMETER_TOLERANCE_M = 0.01;
const area = polygons => polygons.reduce((sum,rings)=>sum+Math.abs(calculatePolygonArea(rings[0]))-rings.slice(1).reduce((s,r)=>s+Math.abs(calculatePolygonArea(r)),0),0);
const multi = p => p.geometry.type==='MultiPolygon'?p.originalCoords:[p.originalCoords];
function band(polygons) {
  const lines={type:'MultiLineString',coordinates:polygons.flatMap(p=>p)};
  const geometry=new jsts.GeoJSONReader().read(lines);
  const output=new jsts.GeoJSONWriter().write(jsts.BufferOp.bufferOp(geometry,PERIMETER_TOLERANCE_M,16));
  return output.type==='Polygon'?[output.coordinates]:output.coordinates;
}

export function compareIvgaPerimeter(proposed,references, {referenceCoverageComplete=false, allowUnregisteredLand=false} = {}) {
  const user=clipping.union(...proposed.map(multi));
  const included=[], boundaryContacts=[];
  for (const parcel of references) {
    const poly=multi(parcel);
    const intersection=clipping.intersection(user,poly);
    const covered=area(intersection);
    if (covered<=AREA_EPSILON_M2) continue;
    const remaining=area(clipping.difference(poly,user));
    const interiorIntersection=area(clipping.difference(intersection,band(poly)));
    if(remaining>AREA_EPSILON_M2 && interiorIntersection<=AREA_EPSILON_M2) {
      boundaryContacts.push({reference:parcel.name,contactArea:covered,reason:'Contacto limitado a la banda perimetral de 1 cm.'});
    } else included.push(parcel);
  }
  const strict=preValidateMacro(proposed,included);
  if(!included.length) return {...strict,isValid:false,boundaryContacts,message:'No hay parcelas originales identificables fuera de la banda perimetral. Requiere contraste con la Sede.'};
  const original=clipping.union(...included.map(multi));
  const toleranceBand=band(original);
  const gaps=clipping.difference(clipping.difference(original,user),toleranceBand);
  const outside=clipping.difference(clipping.difference(user,original),toleranceBand);
  const allReferences=clipping.union(...references.map(multi));
  const unregisteredLand=clipping.difference(outside,allReferences);
  const unregisteredLandArea=area(unregisteredLand);
  const acceptedUnregisteredLand=referenceCoverageComplete && allowUnregisteredLand;
  const invasions=acceptedUnregisteredLand ? clipping.intersection(outside,allReferences) : outside;
  const gapArea=area(gaps), overlapInvasionArea=area(invasions);
  return {...strict, isValid:gapArea<=AREA_EPSILON_M2 && overlapInvasionArea<=AREA_EPSILON_M2 && strict.internalOverlapArea<=AREA_EPSILON_M2,
    gapArea,overlapInvasionArea,unregisteredLandArea,referenceCoverageComplete,
    publicDomainWarning:acceptedUnregisteredLand && unregisteredLandArea>AREA_EPSILON_M2,
    geometries:{gaps,invasions,unregisteredLand},boundaryContacts,perimeterToleranceM:PERIMETER_TOLERANCE_M,
    strictPerimeter:{gapArea:strict.gapArea,overlapInvasionArea:strict.overlapInvasionArea},
    affectedParcels:strict.affectedParcels?.map(p=>({...p,coverage:area(clipping.difference(p.remaining,toleranceBand))<=AREA_EPSILON_M2?'total-within-perimeter-tolerance':'partial'})),
    referenceSelection:'interior-intersections-with-1cm-boundary-band'};
}
