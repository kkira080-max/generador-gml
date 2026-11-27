import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { generateGMLv4 } from "../utils/gmlGenerator.js";
import { reviewGeometry } from "./quality.js";

export async function createDelivery(project, snapshot) {
  const parcels = snapshot.rawParcels || [];
  if (!parcels.length)
    throw new Error("Importa o dibuja parcelas antes de preparar una entrega.");
  if (parcels.some((p) => !(p.huso || snapshot.huso)))
    throw new Error(
      "Todas las parcelas necesitan un sistema de referencia antes de exportar.",
    );
  // Basic topology checks are advisory, not an export authorization gate.
  // Preserve both these observations and any positive cadastral comparison.
  const observations = reviewGeometry(snapshot).filter((p) => p.issues.length);
  const zip = new JSZip();
  const base = project.name.replace(/[^\p{L}\p{N}_-]/gu, "_");
  const now = new Date().toISOString();
  zip.file("parcelas.gml", generateGMLv4(parcels, snapshot.huso));
  zip.file(
    "expediente.json",
    JSON.stringify(
      {
        format: "gml-workspace-v1",
        project: { ...project, snapshot },
        exportedAt: now,
      },
      null,
      2,
    ),
  );
  const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = ["parcela;EPSG;poligono;anillo;vertice;X;Y"];
  for (const p of parcels) {
    const polygons =
      p.geometry.type === "MultiPolygon"
        ? p.originalCoords
        : [p.originalCoords];
    polygons.forEach((poly, i) =>
      poly.forEach((ring, j) =>
        ring.forEach((point, k) =>
          rows.push(
            [
              cell(p.name),
              p.huso || snapshot.huso,
              i + 1,
              j + 1,
              k + 1,
              point[0],
              point[1],
            ].join(";"),
          ),
        ),
      ),
    );
  }
  zip.file("coordenadas.csv", "\uFEFF" + rows.join("\r\n"));
  const pdf = new jsPDF();
  let y = 25;
  const text = (value, size = 11) => {
    pdf.setFontSize(size);
    for (const line of pdf.splitTextToSize(String(value), 170)) {
      if (y > 275) {
        pdf.addPage();
        y = 22;
      }
      pdf.text(line, 20, y);
      y += size * 0.5 + 3;
    }
  };
  pdf.setTextColor(23, 43, 61);
  text("GENERADOR GML / EXPEDIENTE TECNICO", 10);
  y += 8;
  text(project.name, 22);
  text(`Municipio: ${project.municipality || "Sin indicar"}`);
  text(`Referencia: ${project.reference || "Sin indicar"}`);
  text(`Fecha de entrega: ${now.slice(0, 10)}`);
  y += 7;
  text("Inventario de parcelas", 15);
  for (const p of parcels)
    text(
      `${p.name} | EPSG ${p.huso || snapshot.huso} | ${Number(p.area || 0).toFixed(2)} m2`,
    );
  y += 8;
  text("Comprobaciones y alcance", 15);
  text(
    "Este documento resume el trabajo local. No es un informe oficial del Catastro ni acredita una validacion oficial.",
  );
  if (snapshot.ivgaReport)
    text(
      `Prevalidacion IVGA local guardada: ${snapshot.ivgaReport.isPositive ? "positiva" : "con incidencias"}. Revisar vigencia respecto a la geometria entregada.`,
    );
  else
    text(
      "No consta una prevalidacion IVGA vigente guardada para esta geometria.",
    );
  if (snapshot.validationReports?.macro)
    text(
        `Comprobacion geometrica local${snapshot.validationReports.macro.engineVersion === 'ivga-guide-v5' ? ' con criterio perimetral centimetrico' : ' (motor anterior; pendiente de recalcular)'}: ${snapshot.validationReports.macro.message}`,
    );
  if (snapshot.validationReports?.icuc)
    text(`Comprobacion ICUC local: ${snapshot.validationReports.icuc.message}`);
  if (observations.length) {
    y += 7;
    text("Observaciones de la comprobación básica", 15);
    text("Avisos orientativos independientes de la prevalidación catastral. No bloquean la exportación ni sustituyen su resultado.");
    for (const observation of observations)
      text(`${observation.name}: ${observation.issues.join(" ")}`);
  }
  y += 7;
  text("Pendientes", 15);
  const pending = project.tasks.filter((t) => !t.done);
  if (!pending.length) text("No hay tareas pendientes registradas.");
  pending.forEach((t) => text(`- ${t.title}${t.due ? ` (${t.due})` : ""}`));
  if (project.notes) {
    y += 7;
    text("Observaciones", 15);
    text(project.notes);
  }
  // A vector plan per parcel keeps projected coordinates and holes visible,
  // even when the project contains parcels in different coordinate systems.
  for (const p of parcels) {
    pdf.addPage();
    y = 22;
    text(`Plano de geometría · ${p.name}`, 17);
    text(
      `EPSG ${p.huso || snapshot.huso} · Superficie: ${Number(p.area).toFixed(2)} m2`,
      10,
    );
    const polygons =
      p.geometry.type === "MultiPolygon"
        ? p.originalCoords
        : [p.originalCoords];
    const points = polygons.flat(2);
    const xs = points.map((pt) => pt[0]);
    const ys = points.map((pt) => pt[1]);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minY = Math.min(...ys),
      maxY = Math.max(...ys);
    const scale = Math.min(
      165 / Math.max(maxX - minX, 1),
      180 / Math.max(maxY - minY, 1),
    );
    const offsetX = 22 + (165 - (maxX - minX) * scale) / 2;
    const offsetY = 60 + (180 - (maxY - minY) * scale) / 2;
    pdf.setDrawColor(8, 126, 139);
    pdf.setLineWidth(0.45);
    for (const poly of polygons)
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++)
          pdf.line(
            offsetX + (ring[i - 1][0] - minX) * scale,
            offsetY + (maxY - ring[i - 1][1]) * scale,
            offsetX + (ring[i][0] - minX) * scale,
            offsetY + (maxY - ring[i][1]) * scale,
          );
      }
    y = 255;
    text(
      `Extensión UTM: X ${minX.toFixed(3)} - ${maxX.toFixed(3)} / Y ${minY.toFixed(3)} - ${maxY.toFixed(3)}`,
      9,
    );
    text(
      `Escala aproximada en A4 al 100%: 1:${Math.round(1000 / scale)} · Norte de cuadrícula hacia arriba`,
      9,
    );
    text(
      "Representación de la geometría de trabajo. Sin cartografía de fondo ni carácter oficial.",
      9,
    );
  }
  zip.file("resumen.pdf", pdf.output("arraybuffer"));
  return new File(
    [await zip.generateAsync({ type: "blob" })],
    `${base}_entrega.zip`,
    { type: "application/zip" },
  );
}
