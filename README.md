# GML · Espacio técnico

Aplicación web local para preparar geometrías y organizar expedientes catastrales. Conserva el editor React/Leaflet original y añade usuarios, tareas, documentos, versiones y entregas.

## Arranque local

Requisito: **Node.js 24 o posterior**. La base de datos utiliza `node:sqlite`; el aviso experimental de Node no impide el funcionamiento.

Desde esta carpeta:

```powershell
npm install
npm run dev -- --port 5173 --strictPort
```

Abrir **http://127.0.0.1:5173/**. No se necesita configurar Supabase ni un archivo `.env` para las cuentas locales. El servidor escucha únicamente en la interfaz local. Para detenerlo, pulsar `Ctrl+C` en su terminal.

### Demostración opcional

Con el servidor funcionando, ejecutar en otra terminal:

```powershell
npm run demo
```

- Correo: `demo@example.test`
- Contraseña: `Demo-local-2026`

Se crea una cuenta de prueba con una parcela sintética, tareas y una versión inicial. No contiene datos catastrales reales. El comando puede repetirse sin duplicar el expediente. Para trabajar con datos propios, crear una cuenta diferente desde la pantalla de acceso.

## Funciones locales

- Registro, inicio/cierre de sesión y recuperación mediante un código que se muestra una sola vez. No se envían correos en esta versión.
- Expedientes privados por usuario, con municipio, referencia, notas y estados de preparación, revisión, listo, entregado y archivado.
- Panel general, búsqueda y filtros de expedientes, pendientes de todos los trabajos e historial de actividad.
- Editor cartográfico existente con importación GML/DXF, herramientas catastrales y exportaciones.
- Guardado automático del estado del editor: parcelas, coordenadas originales, EPSG, selección, unidades, configuración histórica, datos de edificios, ajustes en curso, resultados locales y posición del mapa.
- Indicador de guardado y aviso al cerrar con cambios pendientes. Si dos pestañas editan el mismo expediente, se rechaza el guardado obsoleto en lugar de sobrescribir la otra versión.
- Deshacer/rehacer hasta 30 cambios de parcelas durante la sesión. El historial de deshacer no persiste tras cerrar; para recuperación duradera, usar versiones.
- Versiones con nombre, comparación de superficies y restauración. Antes de restaurar se conserva automáticamente una copia del estado anterior.
- Tareas con fecha, prioridad y estado completado/reabierto.
- Archivo de GML/DXF importados y documentos adjuntos; hasta 20 MB por documento y 30 MB por petición.
- Revisión local de cierre, coordenadas y cruces de segmentos, con acceso a la parcela en el mapa.
- Entrega ZIP con GML, CSV, copia JSON y PDF con inventario, notas, pendientes y planos vectoriales. El ZIP queda archivado en los documentos del expediente.

Los mapas de fondo, las búsquedas y los servicios del Catastro necesitan conexión a internet. Las cuentas, el guardado y la gestión de expedientes funcionan contra el servidor local. Las comprobaciones geométricas son orientativas: no sustituyen a los informes oficiales IVGA/ICUC.

La comparación IVGA local (`ivga-guide-v2`) muestra un diagnóstico con las coordenadas originales y una simulación conservando los dos primeros decimales, según el apartado 4.1 de la [guía de operaciones del Catastro](https://www.catastro.hacienda.gob.es/ayuda/Operaciones_Parcelario_GMLs.pdf). No modifica el dibujo ni el GML exportado. No aplica buffers ni tolerancias porcentuales. Incluye todas las referencias con intersección por encima del umbral numérico de 0,000001 m², informa cobertura total/parcial y restos, y comprueba identificadores repetidos, anillos y sistemas mezclados. El umbral no es oficial. No se ha replicado la validación XSD ni todas las reglas por operación del servicio; los documentos oficiales tampoco publican su motor numérico completo. La equivalencia debe contrastarse con informes oficiales emparejados. Los resultados anteriores deben recalcularse. Las observaciones no bloquean la entrega ZIP.

## Datos y copias de seguridad

La base de datos está en `data/workspace.sqlite`, fuera del control de versiones. Contiene usuarios, sesiones, expedientes, archivos, tareas y versiones. Las contraseñas se guardan con salt aleatoria y scrypt; las sesiones utilizan cookies HttpOnly y SameSite=Strict. La autorización de cada expediente se comprueba en el servidor.

Para una copia completa, **detener el servidor y copiar la carpeta `data`**. Si el proyecto está en OneDrive, su sincronización puede copiar también estos datos; se aplican las preferencias de sincronización del ordenador. No ejecutar simultáneamente la misma base de datos desde varios ordenadores mediante una carpeta sincronizada.

La opción **Expediente → Copia de seguridad JSON** guarda el estado de trabajo del expediente. **Restaurar copia JSON** recupera ese estado en el expediente abierto y conserva una versión anterior. Esta importación no reemplaza tareas, notas ni archivos adjuntos; para una copia completa usar `data`.

Si aparece un conflicto entre pestañas, descargar primero la copia JSON del trabajo pendiente, recargar la página y reabrir el expediente guardado. Es posible recuperar posteriormente la geometría de esa copia.

Guardar el código de recuperación de la cuenta en un lugar seguro. La recuperación cambia la contraseña, invalida las sesiones anteriores y emite un código nuevo.

## Comprobaciones

```powershell
npm test
npm run build
```

Las pruebas de `tests/` cubren cuentas y revocación de sesiones; aislamiento entre usuarios; rechazo de peticiones de otro origen y datos inválidos; control de revisión, restauración y persistencia tras reiniciar; tareas y documentos; buffers UTM; solapes internos; XML con caracteres especiales e identificadores únicos; ida y vuelta GML con huecos; y entrega ZIP/PDF.

`npm run lint` conserva la configuración y avisos heredados del proyecto original; no es todavía una comprobación global limpia. El editor completo conserva un bundle grande, aunque se carga de forma diferida y no bloquea la pantalla de acceso ni el panel de expedientes.

## Estructura

- `server/workspace.mjs`: API local y persistencia SQLite; se monta en desarrollo y previsualización mediante Vite.
- `src/workspace/`: acceso, panel de expedientes, guardado, historial, revisión y entregas.
- `src/App.jsx`: integración con el editor existente.
- `src/components/`: componentes cartográficos originales.
- `src/utils/`: lectura, generación y cálculo geométrico.
- `tests/`: pruebas automatizadas con el ejecutor nativo de Node.

## Publicación posterior

**Esta iteración es local; no se ha publicado ni cambiado la web existente.** El directorio `dist` contiene el frontend, pero por sí solo no incluye el servidor de cuentas ni la base de datos. No basta con subirlo al alojamiento estático actual.

Antes de publicar habrá que elegir el backend alojado (por ejemplo, adaptar esta API a Supabase/Postgres o a un servidor Node con almacenamiento persistente), migrar los datos necesarios, configurar HTTPS/cookies Secure, recuperación de cuenta por correo, copias automáticas y límites de almacenamiento, y repetir las pruebas de aislamiento y recuperación en ese entorno. Los servicios externos del Catastro requieren además una prueba completa de integración en el alojamiento definitivo.
