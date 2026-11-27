// Find a label point in the interior, including concave polygons and holes.
// Work on a copy implicitly: imported rings may have a submillimetre closure
// difference, which must not prevent their name from being displayed.
export function parcelLabelPoint(geometry) {
  const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
  let best = null;
  let bestClearance = -1;
  for (const rings of polygons) {
    if (!rings?.[0]?.length) continue;
    const outer = rings[0];
    const ys = outer.map(p => p[1]);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    for (let row = 0; row < 33; row++) {
      const y = minY + (maxY - minY) * (row + 0.5) / 33;
      const hits = [];
      for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[j], b = ring[i];
          if ((a[1] > y) !== (b[1] > y)) hits.push(a[0] + (y-a[1])*(b[0]-a[0])/(b[1]-a[1]));
        }
      }
      hits.sort((a,b) => a-b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        const x = (hits[k] + hits[k+1]) / 2;
        let clearance = Infinity;
        for (const ring of rings) {
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const a = ring[j], b = ring[i], dx = b[0]-a[0], dy = b[1]-a[1];
            const t = Math.max(0, Math.min(1, ((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy || 1)));
            clearance = Math.min(clearance, Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy));
          }
        }
        if (clearance > bestClearance) { bestClearance = clearance; best = [x,y]; }
      }
    }
  }
  return best || polygons[0]?.[0]?.[0] || null;
}
