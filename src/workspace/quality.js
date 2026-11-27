import { booleanValid, kinks, polygon } from "@turf/turf";

export function reviewGeometry(snapshot) {
  return (snapshot.rawParcels || []).map((p) => {
    const issues = [];
    if (!(p.huso || snapshot.huso))
      issues.push("Falta el sistema de referencia.");
    const polygons =
      p.geometry?.type === "MultiPolygon"
        ? p.originalCoords
        : [p.originalCoords];
    try {
      if (!["Polygon", "MultiPolygon"].includes(p.geometry?.type))
        throw new Error("Geometría no poligonal.");
      for (const rings of polygons) {
        for (const ring of rings) {
          if (ring.length < 4)
            issues.push("Hay un anillo con menos de tres vértices y cierre.");
          if (ring.some((pt) => pt.length < 2 || !pt.every(Number.isFinite)))
            issues.push("Hay coordenadas no válidas.");
          if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1])
            issues.push("Hay un anillo abierto.");
        }
        const feature = polygon(rings);
        if (!booleanValid(feature))
          issues.push(
            "La geometría no supera la comprobación topológica básica.",
          );
        if (kinks(feature).features.length)
          issues.push("Hay cruces entre segmentos de la parcela.");
      }
    } catch {
      issues.push(
        "No se puede comprobar la geometría. Revisa sus anillos y coordenadas.",
      );
    }
    return {
      id: p.id,
      name: p.name,
      area: p.area,
      issues: [...new Set(issues)],
    };
  });
}

export function compareSnapshots(current, previous) {
  const before = previous.rawParcels || [];
  const now = current.rawParcels || [];
  const ids = new Set([...before, ...now].map((p) => p.id));
  return [...ids].map((id) => {
    const a = before.find((p) => p.id === id);
    const b = now.find((p) => p.id === id);
    return {
      id,
      name: b?.name || a?.name,
      before: a?.area ?? null,
      after: b?.area ?? null,
      changed:
        JSON.stringify(a?.originalCoords) !== JSON.stringify(b?.originalCoords),
    };
  });
}
