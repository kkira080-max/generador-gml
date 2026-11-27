import * as turf from '@turf/turf';
import { AREA_EPSILON_M2, VALIDATION_ENGINE } from './validationPolicy.js';
import { calculatePolygonArea } from './geoUtils.js';

/**
 * IVGA Pre-Validation Utility
 * 
 * Performs high-precision spatial analysis to determine if a set of proposed parcels
 * correctly replaces a set of cadastral reference parcels without leaving gaps (huecos)
 * or encroaching on neighboring space (solapes).
 * 
 * Local geometric comparison; not a reproduction of the official SEC decision engine.
 */

/**
 * Performs the IVGA validation check.
 * @param {Array} proposedParcels - List of objects { id, originalCoords (UTM), geometry }
 * @param {Array} referenceParcels - List of objects { id, originalCoords (UTM), geometry }
 * @returns {Object} Result report
 */
export const performIvgaCheck = (proposedParcels, referenceParcels) => {
  if (!proposedParcels || proposedParcels.length === 0) {
    return { error: 'No hay parcelas propuestas para validar.' };
  }

  if (!referenceParcels || referenceParcels.length === 0) {
    return { error: 'No se han cargado parcelas del Catastro como referencia.' };
  }

  const errors = [];
  const reportGeometries = {
    gaps: null,
    encroachments: null,
    internalOverlaps: [],
    invalidGeoms: []
  };

  try {
    const getRings = (p) => {
      if (!p.originalCoords || p.originalCoords.length === 0) return [];
      if (Array.isArray(p.originalCoords[0][0][0])) return p.originalCoords.flat();
      return p.originalCoords;
    };

    // 1. Geometric Validity & Individual Verification
    const proposedFeatures = proposedParcels.map(p => {
      const rings = getRings(p);
      const feature = p.geometry.type === 'MultiPolygon' 
        ? turf.multiPolygon(p.originalCoords)
        : turf.polygon(rings);
      
      if (!turf.booleanValid(feature)) {
        errors.push({ type: 'ERROR_GEOMETRICO', message: `La parcela ${p.name || p.id} tiene una geometría inválida (posible auto-intersección).` });
        reportGeometries.invalidGeoms.push(p.id);
      }
      return feature;
    });

    // 2. Identify Internal Overlaps (Optional check now, just for informative purposes)
    const internalOverlaps = [];
    for (let i = 0; i < proposedFeatures.length; i++) {
      for (let j = i + 1; j < proposedFeatures.length; j++) {
        const intersection = turf.intersect(turf.featureCollection([proposedFeatures[i], proposedFeatures[j]]));
        if (intersection) {
          const area = calculateFeatureArea(intersection);
          if (area > AREA_EPSILON_M2) {
             reportGeometries.internalOverlaps.push(intersection);
             internalOverlaps.push(`Solape interno de ${area.toFixed(6)} m².`);
          }
        }
      }
    }

    // 3. Prepare Proposed Union
    let proposedUnion = proposedFeatures[0];
    for (let i = 1; i < proposedFeatures.length; i++) {
        proposedUnion = turf.union(turf.featureCollection([proposedUnion, proposedFeatures[i]]));
    }

    // 4. Identify Affected Reference Parcels & Prepare Reference Union
    const referenceFeatures = referenceParcels.map(p => {
      const rings = getRings(p);
      const feature = p.geometry.type === 'MultiPolygon' 
        ? turf.multiPolygon(p.originalCoords)
        : turf.polygon(rings);
      feature.properties = { ...feature.properties, id: p.id, name: p.name || p.id };
      return feature;
    });
    
    // Infer affected references from intersections above numerical noise.
    const affectedReferenceFeatures = referenceFeatures.filter(refFeat => {
        const intersection = turf.intersect(turf.featureCollection([refFeat, proposedUnion]));
        if (!intersection) return false;
        const intersectionArea = calculateFeatureArea(intersection);
        return intersectionArea > AREA_EPSILON_M2;
    });

    if (affectedReferenceFeatures.length === 0) {
       return { error: 'Las parcelas propuestas no se solapan de forma significativa con ninguna de las parcelas catastrales de referencia cargadas en la zona.' };
    }

    let referenceUnion = affectedReferenceFeatures[0];
    for (let i = 1; i < affectedReferenceFeatures.length; i++) {
        referenceUnion = turf.union(turf.featureCollection([referenceUnion, affectedReferenceFeatures[i]]));
    }

    // Modify Unions to extract ONLY exterior perimeters.
    // turf.union naturally dissolves internal boundaries if polygons share an edge.
    // Any remaining 'holes' inside the union will still exist, but we mainly care about the outer hull and the solid geometry.

    // 5. Detect Gaps & Encroachments Based on Perimeters
    // Direct differences: no buffering or snapping.
    let gaps = null;
    let gapArea = 0;
    
    let encroachments = null;
    let encroachmentArea = 0;

    gaps = turf.difference(turf.featureCollection([referenceUnion, proposedUnion]));
    gapArea = gaps ? calculateFeatureArea(gaps) : 0;
    encroachments = turf.difference(turf.featureCollection([proposedUnion, referenceUnion]));
    encroachmentArea = encroachments ? calculateFeatureArea(encroachments) : 0;

    // Evaluate perimeter differences
    if (gapArea > AREA_EPSILON_M2) {
        errors.push({ type: 'HUECO', message: `El perímetro exterior deja huecos en la cartografía catastral (${gapArea.toFixed(6)} m²).` });
        reportGeometries.gaps = gaps;
    }
    
    if (encroachmentArea > AREA_EPSILON_M2) {
        errors.push({ type: 'SOLAPE', message: `El perímetro exterior invade espacio fuera de las parcelas de referencia (${encroachmentArea.toFixed(6)} m²).` });
        reportGeometries.encroachments = encroachments;
    }

    // Internal overlaps are discrepancies even when the outer union matches.
    internalOverlaps.forEach(message => errors.push({ type: 'SOLAPE_INTERNO', message }));

    // 6. Results Summary
    const totalProposedArea = calculateFeatureArea(proposedUnion);
    const totalReferenceArea = calculateFeatureArea(referenceUnion);
    
    // Numerical comparison only; this is not an official acceptance tolerance.
    const areaDifference = Math.abs(totalProposedArea - totalReferenceArea);
    const isAreaMatched = areaDifference <= AREA_EPSILON_M2;
    
    const isValid = errors.length === 0;
    const isPositive = isValid && isAreaMatched;

    return {
      success: true,
      engineVersion: VALIDATION_ENGINE,
      numericalEpsilonM2: AREA_EPSILON_M2,
      summary: {
        totalProposedArea,
        totalReferenceArea,
        gapArea,
        encroachmentArea,
        isValid,
        isPositive,
        errors: errors
      },
      geometries: reportGeometries
    };

  } catch (error) {
    console.error("IVGA Validation Internal Error:", error);
    return { error: 'Error crítico durante el procesamiento geométrico: ' + error.message };
  }
};

/**
 * Calculates planar area in m² for a GeoJSON feature (Polygon or MultiPolygon)
 * assuming coordinates are in a projected system (UTM meters).
 */
function calculateFeatureArea(feature) {
  if (!feature || !feature.geometry) return 0;
  const geom = feature.geometry;
  
  if (geom.type === 'Polygon') {
    // Shoelace: area(outer) - area(inners)
    const outerArea = calculatePolygonArea(geom.coordinates[0]);
    const innerArea = geom.coordinates.slice(1).reduce((acc, ring) => acc + calculatePolygonArea(ring), 0);
    return Math.max(0, outerArea - innerArea);
  } else if (geom.type === 'MultiPolygon') {
    return geom.coordinates.reduce((acc, poly) => {
      const outerArea = calculatePolygonArea(poly[0]);
      const innerArea = poly.slice(1).reduce((sum, ring) => sum + calculatePolygonArea(ring), 0);
      return acc + Math.max(0, outerArea - innerArea);
    }, 0);
  }
  return 0;
}
