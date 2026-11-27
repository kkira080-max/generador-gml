# Caso de regresión IVGA

`ivga-positive-translated.json` contiene exclusivamente geometrías con identificadores sustituidos y coordenadas trasladadas, derivadas de un IVGA positivo de reparcelación contrastado mediante cotejo en la Sede (17/06/2026). Incluye propuesta oficial, dibujo local y cartografía de referencia; no incluye datos personales del técnico, PDF ni CSV.

El informe identifica dos originales totalmente afectadas y trata las demás referencias como colindantes. El motor anterior sumaba el resto completo de los colindantes debido a contactos subcentimétricos. El truncado literal empeoraba ese efecto. La regresión exige dos originales y resultado local compatible, sin cambiar las geometrías de entrada.

La guía [Operaciones sobre parcelario, v2.3](https://www.catastro.hacienda.gob.es/ayuda/Operaciones_Parcelario_GMLs.pdf) menciona dos decimales; no publica el algoritmo geométrico completo. La [Resolución de 29/10/2015, séptimo 2.d](https://www.boe.es/diario_boe/txt.php?id=BOE-A-2015-11655) contempla ±1 cm en vértices. La implementación usa redondeo centimétrico y una banda perimetral de 1 cm como aproximación local contrastada, no como reproducción certificada del algoritmo SEC. Conserva el truncado y las diferencias exactas como diagnósticos separados.

La banda solo se aplica al contorno catastral: no supone aceptar cualquier diferencia inferior a 1 m² ni los márgenes de identidad gráfica de 0,5/2 m. Pruebas adicionales mantienen detección de huecos internos y solapes de 0,1 m² e invasiones reales de colindantes.
