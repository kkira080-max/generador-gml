// Optional synthetic local demonstration. No cadastral or personal source data.
import { transformToWGS84 } from "../src/utils/geoUtils.js";
const base = "http://127.0.0.1:5173/api";
const email = "demo@example.test";
const password = "Demo-local-2026";
let cookie;
async function request(path, method = "GET", body) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (r.headers.get("set-cookie"))
    cookie = r.headers.get("set-cookie").split(";")[0];
  if (!r.ok) throw Object.assign(new Error(data.error), { status: r.status });
  return data;
}
try {
  await request("/auth/register", "POST", {
    name: "Espacio de demostración",
    email,
    password,
  });
} catch (e) {
  if (e.status !== 409) throw e;
  await request("/auth/login", "POST", { email, password });
}
if (!(await request("/projects")).length) {
  const project = await request("/projects", "POST", {
    name: "Ejemplo · Revisión de parcelas",
    municipality: "Cartografía de prueba",
    reference: "DEMO · Sin validez catastral",
  });
  const ring = [
    [500000, 4200000],
    [500100, 4200000],
    [500100, 4200100],
    [500000, 4200100],
    [500000, 4200000],
  ];
  const parcel = {
    id: "demo-1",
    name: "Parcela de ejemplo",
    huso: "25830",
    filename: "ejemplo.gml",
    area: 10000,
    originalCoords: [ring],
    geometry: {
      type: "Polygon",
      coordinates: [transformToWGS84(ring, "25830")],
    },
  };
  await request(`/projects/${project.id}/snapshot`, "PUT", {
    revision: 0,
    snapshot: {
      rawParcels: [parcel],
      visibleParcelIds: [parcel.id],
      huso: "25830",
      areaUnit: "m2",
    },
    label: "Geometría sintética de demostración cargada",
  });
  await request(`/projects/${project.id}/tasks`, "POST", {
    title: "Revisar el lindero norte",
    due: "",
    priority: "alta",
  });
  await request(`/projects/${project.id}/tasks`, "POST", {
    title: "Preparar la documentación de entrega",
    due: "",
    priority: "normal",
  });
  await request(`/projects/${project.id}/versions`, "POST", {
    label: "Geometría inicial de ejemplo",
  });
}
console.log(
  "Cuenta de demostración local preparada. Correo: demo@example.test · Contraseña: Demo-local-2026",
);
