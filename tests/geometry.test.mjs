import { test } from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "@xmldom/xmldom";
import { performIvgaCheck } from "../src/utils/ivgaValidator.js";
import { generateGMLv4 } from "../src/utils/gmlGenerator.js";
import { parseGML } from "../src/utils/gmlParser.js";
import { createDelivery } from "../src/workspace/delivery.js";
import JSZip from "jszip";
import { reviewGeometry } from "../src/workspace/quality.js";
import { preValidateMacro } from "../src/utils/geoUtils.js";

const square = (name, x = 500000, y = 4200000, size = 100) => {
  const ring = [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ];
  return {
    id: name,
    name,
    huso: "25830",
    area: size * size,
    originalCoords: [ring],
    geometry: { type: "Polygon", coordinates: [ring] },
  };
};

test("entrega permite avisos básicos y conserva el resultado positivo sin cambiar coordenadas", async () => {
  const parcel = square("Parcela revisada");
  // Tiny closure discrepancy is flagged by the strict basic checker.
  parcel.originalCoords[0][4] = [500000.00001, 4200000];
  const snapshot = { rawParcels: [parcel], huso: "25830",
    validationReports: { macro: { isValid: true, message: "POSITIVO: Coincidencia geométrica correcta." } } };
  const before = JSON.stringify(snapshot);
  assert.ok(reviewGeometry(snapshot)[0].issues.length);
  const file = await createDelivery({name:"Entrega revisada",tasks:[]}, snapshot);
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  assert.ok(zip.file("parcelas.gml"));
  assert.ok(zip.file("coordenadas.csv"));
  const backup = JSON.parse(await zip.file("expediente.json").async("string"));
  assert.deepEqual(backup.project.snapshot, snapshot);
  const pdf = await zip.file("resumen.pdf").async("string");
  assert.match(pdf, /POSITIVO/);
  assert.match(pdf, /anillo abierto/);
  assert.equal(JSON.stringify(snapshot), before);
});
test("IVGA estricto opera en metros UTM sin absorber desplazamientos", () => {
  const reference = square("original");
  const identical = performIvgaCheck([square("propuesta")], [reference]);
  assert.equal(identical.summary.isPositive, true);
  const tolerated = performIvgaCheck(
    [square("propuesta", 500000.02)],
    [reference],
  );
  assert.equal(tolerated.summary.isPositive, false);
  const invaded = performIvgaCheck([square("propuesta", 500001)], [reference]);
  assert.equal(invaded.summary.isPositive, false);
  assert.ok(invaded.summary.encroachmentArea > 90);
  assert.ok(invaded.summary.gapArea > 90);
});

test("ambos motores detectan invasiones y huecos de 0,1 m² sin compensar sus áreas", () => {
  const original = square("original");
  const moved = square("desplazada", 500000.001);
  const macro = preValidateMacro([moved], [original]);
  const detailed = performIvgaCheck([moved], [original]);
  assert.equal(macro.isValid, false);
  assert.ok(Math.abs(macro.gapArea - 0.1) < 0.000001);
  assert.ok(Math.abs(macro.overlapInvasionArea - 0.1) < 0.000001);
  assert.equal(detailed.summary.isPositive, false);
  assert.ok(Math.abs(detailed.summary.gapArea - 0.1) < 0.000001);
  assert.equal(preValidateMacro([original], [original]).isValid, true);
});

test("la unión no oculta solapes internos inferiores a 1 m²", () => {
  const a = square("a",500000,4200000,10);
  const b = square("b",500009.99,4200000,10);
  const macro = preValidateMacro([a,b], [a,b]);
  assert.equal(macro.isValid,false);
  assert.ok(Math.abs(macro.internalOverlapArea - 0.1) < 0.000001);
});
test("IVGA no presenta como positiva una propuesta con solapes internos", () => {
  const result = performIvgaCheck(
    [square("uno"), square("dos")],
    [square("referencia")],
  );
  assert.equal(result.summary.isPositive, false);
  assert.ok(result.summary.errors.some((e) => e.type === "SOLAPE_INTERNO"));
});
test("GML escapa nombres y mantiene IDs únicos incluso con nombres repetidos", () => {
  const xml = generateGMLv4(
    [square("A & B <norte>"), square("A & B <norte>")],
    "25830",
  );
  const errors = [];
  const doc = new DOMParser({
    errorHandler: {
      warning: (m) => errors.push(m),
      error: (m) => errors.push(m),
      fatalError: (m) => errors.push(m),
    },
  }).parseFromString(xml, "application/xml");
  assert.deepEqual(errors, []);
  assert.equal(
    doc.getElementsByTagNameNS("*", "label")[0].textContent,
    "A & B <norte>",
  );
  const elements = Array.from(doc.getElementsByTagName("*"));
  const ids = elements.map((e) => e.getAttribute("gml:id")).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length);
  assert.throws(
    () => generateGMLv4([{ ...square("test"), huso: "" }], ""),
    /sistema de referencia/,
  );
});

test("importar/exportar conserva nombre, coordenadas y huecos; rechaza EPSG desconocido", async () => {
  globalThis.DOMParser = DOMParser;
  const parcel = square("A & B");
  parcel.originalCoords.push(
    square("hueco", 500020, 4200020, 10).originalCoords[0],
  );
  parcel.area -= 100;
  const xml = generateGMLv4([parcel], "25830");
  const parsed = await parseGML({
    name: "roundtrip.gml",
    text: async () => xml,
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, parcel.name);
  assert.equal(parsed[0].area, 9900);
  assert.deepEqual(parsed[0].originalCoords, parcel.originalCoords);
  await assert.rejects(
    parseGML({
      name: "unknown.gml",
      text: async () => xml.replaceAll("/25830", "/99999"),
    }),
    /no soportado/,
  );
  await assert.rejects(
    parseGML({
      name: "missing.gml",
      text: async () => xml.replaceAll(/ srsName="[^"]*"/g, ""),
    }),
    /no indica su sistema/,
  );
  await assert.rejects(
    parseGML({
      name: "3d.gml",
      text: async () => xml.replaceAll('srsDimension="2"', 'srsDimension="3"'),
    }),
    /dos dimensiones/,
  );
});

test("entrega ZIP incluye GML, CSV, copia recuperable y PDF con plano", async () => {
  const snapshot = { rawParcels: [square("Prueba")], huso: "25830" };
  const file = await createDelivery(
    { name: "Expediente prueba", tasks: [], notes: "" },
    snapshot,
  );
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files).sort(), [
    "coordenadas.csv",
    "expediente.json",
    "parcelas.gml",
    "resumen.pdf",
  ]);
  assert.match(await zip.file("coordenadas.csv").async("string"), /500000/);
  const pdf = await zip.file("resumen.pdf").async("string");
  assert.ok(pdf.startsWith("%PDF"));
  assert.match(pdf, /\/Count 2/);
  assert.equal(
    JSON.parse(await zip.file("expediente.json").async("string")).project
      .snapshot.rawParcels.length,
    1,
  );
});
