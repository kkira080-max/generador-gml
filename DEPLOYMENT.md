# Previsualización en Vercel

Este repositorio es la raíz del proyecto: preset Vite, Node.js 24, `npm run build`, salida `dist`.

Las funciones públicas son `/api/imagery/image`, `/api/imagery/georeferenced` y `/api/validation/xsd`. Los esquemas XSD y el runtime WASM se incluyen en la función. El proxy `/catastro/` se conserva. Las rutas API desconocidas devuelven 404; no reciben el HTML del visor.

Configurar en Settings → Environment Variables, al menos para Preview, los valores propios de `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_FORMSPREE_ID`. No usar claves privadas/service-role como variables VITE. Los valores se incorporan durante la compilación. `.env` permanece únicamente en local.

El espacio de trabajo sigue oculto. No se publican rutas de cuentas ni expedientes SQLite. Los archivos de `data/`, `scratch/` y `output/` no se suben.

Comprobar en la URL Preview: importación GML/DXF, validación XSD válida e inválida, ortofotos CHS/IDERM, comparación, PNG/PDF, JPG/JGW con EPSG, consulta Catastro y formulario de soporte. Las imágenes superiores a 4 MiB muestran un aviso para reducir la descarga; el servicio local mantiene sus límites originales.

No fusionar la rama de pruebas con la rama de producción hasta verificar la previsualización. Un build local correcto no demuestra por sí solo que el empaquetado de Vercel, los servicios externos o las variables estén configurados correctamente.
