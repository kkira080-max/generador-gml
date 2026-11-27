# Ortofotos y comparación

La ampliación usa componentes independientes (`ImageryExplorer` y `imageryExport`). No altera el motor geométrico ni las reglas IVGA/ICUC. `imagerySettings` se guarda junto al snapshot del expediente; en el visor libre permanece solo en memoria.

El catálogo `src/utils/imageryCatalog.json` contiene 35 entradas: 31 servicios CHS comprobados mediante sus metadatos públicos y 4 IDERM deshabilitados porque sus direcciones no respondieron durante la verificación del 25/11/2026. No se sustituyen campañas ni fechas silenciosamente. Los límites del catálogo son envolventes, no máscaras de cobertura exactas; puede haber zonas blancas dentro de ellas.

La CHS sirve la mayoría de sus teselas nativas en EPSG:25830. La capa del visor usa la operación ArcGIS MapServer/export en EPSG:3857, evitando interpretar esas teselas como Web Mercator. Cada imagen conserva la extensión visible y se vuelve a pedir al terminar el movimiento. La cortina recorta la capa derecha; las geometrías existentes quedan por encima. El cierre retira solo las capas nuevas.

`server/imagery.mjs` solo permite identificadores del catálogo y Catastro actual, valida extensión/tamaño, mantiene TLS y tiene tiempo máximo de respuesta. Se conecta tanto a Vite dev como a preview. Un despliegue público debe instalar esta ruta en su backend; no basta con servir `dist` estáticamente. No permite URLs proporcionadas por el cliente.

PNG y PDF se componen con imágenes del mismo encuadre y geometrías visibles congeladas al solicitar la descarga. Incluyen fuentes, campañas, fecha de exportación, escala y norte; no son GeoTIFF ni informes oficiales. La vista previa y el enlace de guardado permanecen en el panel para navegadores que bloqueen descargas automáticas. El PDF utiliza una página A4 apaisada con textos de fuente y alcance independientes de la imagen.

Fuente del catálogo: https://www.chsegura.es/es/cuenca/cartografia/servicios-web-de-mapas/directorio-de-servicios-web-de-mapas/

Verificación: `npm test` y `npm run build`; comprobación visual de Ruiz de Alda y PNOA 2024-2025 sobre Murcia, cortina y composición de exportación. Las miniaturas son referencias regionales y no representan necesariamente el encuadre actual.
