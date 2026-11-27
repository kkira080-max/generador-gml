// WFS CP limits: 1 km² / 5000 features per request.
// https://www.catastro.hacienda.gob.es/webinspire/documentos/inspire-cp-WFS.pdf
const MAX_AREA = 800000; // Margin below the service's area limit (projected metres).
const MAX_REQUESTS = 128;

function split(box) {
  const [x1, y1, x2, y2] = box;
  if (x2 - x1 >= y2 - y1) {
    const x = (x1 + x2) / 2;
    return [[x1, y1, x, y2], [x, y1, x2, y2]];
  }
  const y = (y1 + y2) / 2;
  return [[x1, y1, x2, y], [x1, y, x2, y2]];
}

export async function queryCadastre(bbox, epsg, parse, fetcher = fetch) {
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite) ||
      bbox[2] <= bbox[0] || bbox[3] <= bbox[1]) {
    throw new Error('La extensión de consulta no contiene coordenadas válidas.');
  }
  const code = String(epsg).replace(/^EPSG:/, '');
  if (!/^(2582[789]|2583[01]|408[23]|32628)$/.test(code)) {
    throw new Error('Selecciona un sistema UTM compatible para consultar Catastro.');
  }
  const queue = [bbox];
  const unique = new Map();
  let requests = 0;
  let coverageComplete = true;
  const subdivide = box => {
    if (requests + queue.length + 2 > MAX_REQUESTS ||
        Math.max(box[2] - box[0], box[3] - box[1]) < 1) {
      throw new Error('La consulta supera los límites de descarga del Catastro. Reduce la zona de trabajo; no se ha realizado la comprobación.');
    }
    queue.unshift(...split(box));
  };
  while (queue.length) {
    const box = queue.shift();
    if ((box[2] - box[0]) * (box[3] - box[1]) > MAX_AREA) {
      subdivide(box);
      continue;
    }
    if (++requests > MAX_REQUESTS) throw new Error('Se ha alcanzado el límite de consultas al Catastro. Reduce la zona de trabajo.');
    const base = typeof window !== 'undefined' ? '/catastro/' : 'https://ovc.catastro.meh.es/';
    const params = new URLSearchParams({SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature',
      TYPENAMES: 'cp:CadastralParcel', SRSNAME: `EPSG:${code}`, BBOX: box.join(',')});
    let response;
    try {
      response = await fetcher(`${base}INSPIRE/wfsCP.aspx?${params}`, {signal: AbortSignal.timeout(30000)});
    } catch {
      throw new Error('No se pudo descargar la cartografía del Catastro (conexión o tiempo de espera). Vuelve a intentarlo. Esto no indica que el GML sea inválido.');
    }
    const text = await response.text();
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    const elements = name => Array.from(xml.getElementsByTagNameNS('*', name));
    const detail = [...elements('ExceptionText'), ...elements('ServiceException')]
      .map(node => node.textContent.trim()).join(' ');
    if (/area of extension out of limits|too many|maximum.*(?:features|elements)|number of.*(?:exceed|limit)/i.test(detail)) {
      subdivide(box);
      continue;
    }
    if (detail || elements('ExceptionReport').length) {
      throw new Error(`Catastro no ha permitido descargar la cartografía: ${detail.slice(0, 400) || 'excepción WFS'}. La comprobación no se ha realizado; no es un resultado negativo del GML.`);
    }
    if (!response.ok) throw new Error(`No se pudo descargar la cartografía del Catastro (HTTP ${response.status}). La comprobación no se ha realizado.`);
    if (elements('parsererror').length || xml.documentElement?.localName !== 'FeatureCollection') {
      throw new Error('Catastro devolvió una respuesta no reconocida. La comprobación no se ha realizado.');
    }
    const features = elements('CadastralParcel');
    const matched = xml.documentElement.getAttribute('numberMatched');
    const returned = xml.documentElement.getAttribute('numberReturned');
    // Catastro can count omitted members in both metadata values. Compare its
    // pagination counters with each other, not with the number of XML nodes.
    if (xml.documentElement.getAttribute('next') || features.length >= 5000 ||
        (matched && returned && matched !== 'unknown' && Number(matched) > Number(returned))) {
      subdivide(box);
      continue;
    }
    const parcels = parse(text, code);
    if (!returned || returned === 'unknown' || Number(returned) !== features.length || !matched || matched === 'unknown' || Number(matched) !== features.length) coverageComplete = false;
    if (parcels.length !== features.length) throw new Error('No se pudo leer toda la geometría recibida del Catastro. La comprobación no se ha realizado.');
    for (const parcel of parcels) {
      // The service returns whole features, including at tile boundaries.
      const key = parcel.cadastralId || `${parcel.name}:${JSON.stringify(parcel.originalCoords)}`;
      if (!unique.has(key)) unique.set(key, parcel);
    }
  }
  const result = [...unique.values()];
  Object.defineProperty(result, 'coverageComplete', {value: coverageComplete});
  return result;
}
