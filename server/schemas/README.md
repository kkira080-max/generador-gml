# Esquemas de la prevalidación IVGA

## Terreno no incorporado (motor ivga-guide-v5)

El [asistente oficial, subsanación con afección de dominio público urbano](https://www.catastro.hacienda.gob.es/asistente_catreg/asistente_catreg.html) contempla un IVGA positivo con dominio público afectado. La aproximación local separa la parte de la propuesta fuera de todas las parcelas descargadas y de la banda perimetral. Solo deja de tratarla como invasión bloqueante si la operación elegida es subsanación y las consultas WFS completas tienen contadores conocidos coincidentes con las geometrías recibidas. Una consulta fallida, vacía o incompleta no acredita terreno no incorporado. La ausencia de parcela no demuestra titularidad pública ni ámbito urbano: se presenta como posible afección pendiente de confirmación en Sede. Los restos de parcelas catastradas, solapes internos y reglas de operación siguen comprobándose. El resultado conserva la geometría de la afección para el mapa y el informe.

El servidor valida el **GML de entrega generado** (WFS 2.0 / INSPIRE CP 4.0), no el XML original importado. `xmllint-wasm` ejecuta libxml2 con los XSD oficiales completos, sin descargas durante la validación. `profile.xsd` importa WFS y CP; las ubicaciones de dependencias se han sustituido por nombres locales. `manifest.json` conserva URL y SHA-256 del original. Regeneración: `node scripts/vendor-xsd.mjs`.

Los miembros de WFS admiten contenido lax: se comprueba además que cada miembro sea una parcela CP 4.0 para evitar positivos de namespaces desconocidos. DTD y entidades externas están deshabilitados. Máximo 5 MB por XML y una validación simultánea.

Reglas de operación: [guía Catastro v2.3, apartados 4.1 y 4.2](https://www.catastro.hacienda.gob.es/ayuda/Operaciones_Parcelario_GMLs.pdf). Se comprueban identificadores, referencias conservadas, número de originales/resultantes, compatibilidad de operación, EPSG y multirrecintos. Se preserva inspireId importado; en DXF, un nombre alfanumérico de 14 caracteres se interpreta como referencia SDGC, el resto como identificador LOCAL.

Las condiciones de tramitación automatizada no equivalen a la validez geométrica. La situación administrativa, las alteraciones pendientes y las condiciones territoriales se indican como pendientes de Sede. La proporción de agregación se deja como revisión explícita: la guía PDF y la ayuda HTML publicada contienen criterios distintos. No se afirma reproducción íntegra de los controles internos ni emisión de un IVGA oficial.

No se aplica como regla de rechazo la comparación de `areaValue` con el área calculada: la revisión 2.1 de la guía retiró ese control. Su tipo XML sí se valida por XSD.
