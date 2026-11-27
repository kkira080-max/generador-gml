import { preValidateMacro } from './geoUtils.js';
import { assessOperation, parcelIdentity } from './ivgaOperations.js';
import { compareIvgaPerimeter } from './ivgaPerimeter.js';

// Published guide says only the first two decimal places are used. This is an
// explicit local simulation of that rule, not a certified SEC implementation.
export function firstTwoDecimals(value) {
  const [integer, decimals = ''] = value.toFixed(8).split('.');
  return Number(`${integer}.${decimals.slice(0, 2)}`);
}
function mapCoordinates(value, convert) {
  if (typeof value === 'number') return convert(value);
  return value.map(v=>mapCoordinates(v,convert));
}

export function assessIvga(proposed, references, operation='auto', options={}) {
  const inputErrors = [];
  const inputWarnings = [];
  const identifiers = new Set();
  const systems = new Set();
  for (const parcel of proposed) {
    const name = String(parcel.name || '').trim();
    if (!name) inputErrors.push('Hay una parcela sin identificador.');
    const identity = parcelIdentity(parcel);
    const key = `${identity.namespace}:${identity.localId}`;
    if (identifiers.has(key)) inputErrors.push(`Identificador repetido: ${key}.`);
    identifiers.add(key);
    const system = String(parcel.huso || '').replace(/^EPSG:/, '');
    systems.add(system);
    if (!system) inputErrors.push(`${name}: falta el sistema de referencia.`);
    else if (!['25829','25830','25831','32628'].includes(system)) inputErrors.push(`${name}: EPSG ${system} no admitido por la guía IVGA.`);
    const polygons = parcel.geometry?.type === 'MultiPolygon' ? parcel.originalCoords : [parcel.originalCoords];
    if (polygons?.length > 1) inputErrors.push(`${name}: parcela multirrecinto; la guía IVGA exige un único recinto por parcela.`);
    if (!Array.isArray(polygons) || !polygons.length) {
      inputErrors.push(`${name}: geometría vacía.`);
      continue;
    }
    for (const rings of polygons) {
      if (!Array.isArray(rings) || !rings.length) {
        inputErrors.push(`${name}: recinto vacío.`);
        continue;
      }
      for (const ring of rings) {
        if (!Array.isArray(ring) || ring.length < 4 || ring.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) {
          inputErrors.push(`${name}: se necesitan al menos cuatro puntos X/Y válidos.`);
          continue;
        }
        if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
          if (firstTwoDecimals(ring[0][0]) !== firstTwoDecimals(ring.at(-1)[0]) || firstTwoDecimals(ring[0][1]) !== firstTwoDecimals(ring.at(-1)[1]))
            inputErrors.push(`${name}: anillo sin cerrar incluso a dos decimales.`);
          else inputWarnings.push(`${name}: cierre coincidente a dos decimales, pero no en las coordenadas originales.`);
        }
      }
    }
  }
  if (systems.size > 1) inputErrors.push('Las parcelas tienen distintos sistemas de referencia.');
  if (inputErrors.length) return {isValid:false, engineVersion:'ivga-guide-v5', inputErrors,
    message:'No se ha realizado la comparación. Revisa los datos de entrada.'};
  const original = preValidateMacro(proposed, references);
  // Literal truncation is retained as a diagnostic: it introduced a systematic
  // south-west displacement in the verified positive IVGA regression example.
  // Centimetre rounding + the statutory boundary tolerance is a local estimate;
  // it is not asserted to be the SEC's internal implementation.
  const normalize = (list, convert) => list.map(p => ({...p, originalCoords: mapCoordinates(p.originalCoords,convert)}));
  const truncation = preValidateMacro(normalize(proposed,firstTwoDecimals),normalize(references,firstTwoDecimals));
  const centimetres = compareIvgaPerimeter(normalize(proposed,v=>Math.round(Number(v.toFixed(3))*100)/100), normalize(references,v=>Math.round(v*100)/100), {
    referenceCoverageComplete:options.referenceCoverageComplete===true,
    allowUnregisteredLand:operation==='subsanacion',
  });
  const operationResult = assessOperation(proposed, centimetres.affectedParcels || [], operation);
  if (centimetres.unregisteredLandArea>0.000001) {
    inputWarnings.push(`Dominio público o terreno no incorporado (posible afección): ${centimetres.unregisteredLandArea.toFixed(6)} m². La ausencia de parcela no acredita la titularidad pública.`);
    if (!centimetres.referenceCoverageComplete) inputWarnings.push('La descarga no acredita cobertura completa. No se admite esta zona como afección compatible; repite la consulta o contrasta con la Sede.');
    if (operation!=='subsanacion') inputWarnings.push('Revisa si corresponde Subsanación con afección de dominio público urbano. Esta excepción no se aplica automáticamente a otras operaciones.');
  }
  return {...centimetres, isValid:centimetres.isValid && operationResult.valid, operation:operationResult, engineVersion:'ivga-guide-v5', inputErrors, inputWarnings,
    coordinatePolicy:'centimetre-rounding-with-1cm-perimeter-band', assessmentKind:'local-estimate',
    truncationDiagnostic:{isValid:truncation.isValid,gapArea:truncation.gapArea,overlapInvasionArea:truncation.overlapInvasionArea},
    originalPrecision: {
      isValid:original.isValid, gapArea:original.gapArea,
      overlapInvasionArea:original.overlapInvasionArea, internalOverlapArea:original.internalOverlapArea,
    },
    message: `${centimetres.isValid ? (centimetres.publicDomainWarning ? 'Geometría compatible con posible afección de dominio público o terreno no incorporado. Confirmar en la Sede el supuesto de subsanación urbana.' : 'Geometría compatible con el criterio perimetral centimétrico.') : `Discrepancias para revisar: resto fuera de la banda perimetral ${(centimetres.gapArea || 0).toFixed(6)} m²; invasiones fuera de la banda ${(centimetres.overlapInvasionArea || 0).toFixed(6)} m².`} ${operationResult.valid?'':'Revisa también los errores de la operación seleccionada. '}Estimación local; no es un IVGA positivo o negativo emitido por Catastro.`,
  };
}


