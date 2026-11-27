// Flatten only the polygon level, never the coordinates or their precision.
export function parcelRings(parcel) {
 const coords=parcel.originalCoords || [];
 return parcel.geometry?.type==='MultiPolygon' ? coords.flat(1) : coords;
}

export function requireParcelRings(parcel) {
 const rings=parcelRings(parcel);
 if(!rings.length || rings.some(ring=>!Array.isArray(ring)||ring.length<3||ring.some(point=>!Array.isArray(point)||point.length<2||!Number.isFinite(point[0])||!Number.isFinite(point[1])))) {
  throw new Error('La geometría no contiene coordenadas X/Y válidas para descargar.');
 }
 return rings;
}
