import DxfParser from 'dxf-parser';
import { booleanPointInPolygon, polygon, point, centroid } from '@turf/turf';
import { transformToWGS84, calculatePolygonArea, closeRing, isClosedRing } from './geoUtils.js';

export const parseDXF = async (file, husoSelection) => {
    if (!husoSelection) throw new Error('Selecciona un HUSO (EPSG) antes de importar DXF.');
    let dxf;
    try { dxf = new DxfParser().parseSync(await file.text()); }
    catch { throw new Error('El fichero no parece ser un DXF válido o está corrupto.'); }
    const cleanMText = (str) => {
        if (!str) return '';
        return str
            .replace(/\\A\d+;/g, '')           // vertical alignment codes
            .replace(/\\C\d+;/g, '')           // color codes
            .replace(/\\f[^;]+;/gi, '')        // font codes
            .replace(/\\H[\d.]+x?;/gi, '')     // height codes
            .replace(/\\W[\d.]+;/gi, '')       // width factor codes
            .replace(/\\Q[\d.]+;/gi, '')       // oblique angle codes
            .replace(/\\S[^;]+;/g, '')         // stacking
            .replace(/\\L/g, '').replace(/\\l/g, '') // underline
            .replace(/\\O/g, '').replace(/\\o/g, '') // overline
            .replace(/\{\\[^}]+\}/g, '')       // grouped format codes
            .replace(/\\P/g, ' ')              // paragraph break → space
            .replace(/\\~/g, ' ')              // non-breaking space
            .replace(/[{}]/g, '')              // remaining braces
            .replace(/\s+/g, ' ')             // collapse whitespace
            .trim();
    };


    const parcels = [];
    const seen = new Set();
    for (const entity of dxf.entities) {
        if (!['LWPOLYLINE', 'POLYLINE'].includes(entity.type) || entity.vertices?.length < 3 || !entity.vertices) continue;
        let coords = entity.vertices.map(v => [v.x, v.y]);
        if (!isClosedRing(coords)) coords = closeRing(coords);
        // Deduplicate only identical rings, independent of start vertex/direction.
        const vertices = coords.slice(0, coords[0][0] === coords.at(-1)[0] && coords[0][1] === coords.at(-1)[1] ? -1 : undefined);
        const keys = vertices.map(v => JSON.stringify(v));
        const first = keys.reduce((best, key, i) => key < keys[best] ? i : best, 0);
        const forward = keys.map((_, i) => keys[(first + i) % keys.length]).join('|');
        const reverse = keys.map((_, i) => keys[(first - i + keys.length) % keys.length]).join('|');
        const key = forward < reverse ? forward : reverse;
        if (seen.has(key)) continue;
        seen.add(key);
        parcels.push({
            id: `dxf-${file.name}-${parcels.length}`, name: '',
            area: calculatePolygonArea(coords), filename: file.name, huso: husoSelection,
            originalCoords: [coords], sourceEntity: entity.handle, sourceLayer: entity.layer,
            geometry: {type: 'Polygon', coordinates: [transformToWGS84(coords, husoSelection)]}
        });
    }
    const shapes = parcels.map(p => polygon(p.originalCoords.map(r => {
        const last = r.at(-1);
        return r[0][0] === last[0] && r[0][1] === last[1] ? r : [...r, r[0]];
    })));
    const candidates = parcels.map(() => []);
    for (const entity of dxf.entities) {
        if (!['TEXT', 'MTEXT'].includes(entity.type)) continue;
        const text = cleanMText(entity.text || entity.string || '');
        if (!text) continue;
        // dxf-parser exposes DXF group 11 as endPoint, not alignmentPoint.
        // Justified TEXT uses that point; aligned/fit TEXT uses both endpoints.
        let anchor = entity.position || entity.startPoint;
        if (entity.type === 'TEXT' && (entity.halign || entity.valign) && entity.endPoint) {
            anchor = [3, 5].includes(entity.halign) && entity.startPoint
                ? {x: (entity.startPoint.x + entity.endPoint.x) / 2, y: (entity.startPoint.y + entity.endPoint.y) / 2}
                : entity.endPoint;
        }
        if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) continue;
        const xy = [anchor.x, anchor.y];
        const owners = shapes.map((shape, i) => ({shape, i}))
            .filter(({shape}) => booleanPointInPolygon(point(xy), shape, {ignoreBoundary: true}))
            .sort((a, b) => parcels[a.i].area - parcels[b.i].area);
        // Never borrow text from a neighbour. Nested outlines assign it to the
        // smallest containing polygon; an equally ambiguous overlap stays unnamed.
        if (!owners.length || (owners.length > 1 && Math.abs(parcels[owners[0].i].area - parcels[owners[1].i].area) < 1e-8)) continue;
        const owner = owners[0];
        const center = centroid(owner.shape).geometry.coordinates;
        candidates[owner.i].push({text, xy, handle: entity.handle, distance: Math.hypot(xy[0]-center[0], xy[1]-center[1])});
    }
    const used = new Set();
    parcels.forEach((parcel, i) => {
        candidates[i].sort((a,b) => a.distance-b.distance || a.text.localeCompare(b.text));
        const selected = candidates[i][0];
        if (selected) {
            parcel.name = selected.text;
            parcel.labelPosition = transformToWGS84([selected.xy], husoSelection)[0];
            parcel.sourceTextEntity = selected.handle;
            used.add(parcel.name.toLowerCase());
        }
    });
    let autoIndex = 0;
    for (const parcel of parcels) {
        if (parcel.name) continue;
        let name;
        do { const i = autoIndex++; name = `${Math.floor(i / 26) + 1}${String.fromCharCode(97 + i % 26)}`; }
        while (used.has(name.toLowerCase()));
        parcel.name = name;
        used.add(name.toLowerCase());
    }
    return parcels;
};
