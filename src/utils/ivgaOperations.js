export const IVGA_OPERATIONS = {auto:'Determinar operaciones compatibles',segregacion:'Segregación',division:'División',agregacion:'Agregación',agrupacion:'Agrupación',subsanacion:'Subsanación',reparcelacion:'Reparcelación'};

// Shared by export and validation: never validate an identity different from the XML.
export function parcelIdentity(parcel) {
  const localId = String(parcel.cadastralIdentity?.localId ?? parcel.name ?? '').trim();
  const namespace = parcel.cadastralIdentity?.namespace ?? (/^[A-Z0-9]{14}$/.test(localId) ? 'ES.SDGC.CP' : 'ES.LOCAL.CP');
  return {localId,namespace};
}

// Catastro: Operaciones_Parcelario_GMLs.pdf v2.3, section 4.2.
export function assessOperation(proposed, affected, selected='auto') {
  const errors = [], warnings = [], seen = new Set();
  const originals = new Set(affected.map(p=>p.reference));
  const ids = proposed.map(parcelIdentity);
  for (const id of ids) {
    const key = `${id.namespace}:${id.localId}`;
    if (!id.localId) errors.push('Identificador local vacío.');
    if (seen.has(key)) errors.push(`Identificador repetido: ${key}.`);
    seen.add(key);
    if (!['ES.LOCAL.CP','ES.SDGC.CP'].includes(id.namespace)) errors.push(`${id.localId}: namespace no admitido (${id.namespace}).`);
    if (id.namespace==='ES.SDGC.CP' && (!/^[A-Z0-9]{14}$/.test(id.localId) || !originals.has(id.localId))) errors.push(`${id.localId}: la referencia SDGC debe tener 14 caracteres y corresponder a una parcela catastral afectada.`);
  }
  const n = originals.size, p = proposed.length, sdgc = ids.filter(i=>i.namespace==='ES.SDGC.CP').length;
  let compatible = [];
  if (!n || !p) errors.push('No se puede determinar la operación sin parcelas propuestas y originales afectadas.');
  else if (n===1 && p>1) {
    if (sdgc===1) compatible=['segregacion','subsanacion'];
    else if (sdgc===0) compatible=['division'];
    else errors.push('Una original con varias resultantes no puede conservar dos referencias SDGC.');
  } else if (n>1 && p===1) compatible=sdgc===1?['agregacion','subsanacion']:['agrupacion'];
  else if (n===p && sdgc===p) compatible=['subsanacion'];
  else compatible=['subsanacion','reparcelacion'];
  if (!(selected in IVGA_OPERATIONS)) errors.push('Operación desconocida.');
  else if (selected!=='auto' && !compatible.includes(selected)) errors.push(`${IVGA_OPERATIONS[selected]} incompatible con ${n} originales, ${p} resultantes y ${sdgc} identificadores SDGC.`);
  if (Math.max(n,p)>30) warnings.push('Más de 30 parcelas: revisar los límites de tramitación automatizada; no es por sí solo un error geométrico.');
  if (compatible.includes('agregacion')) warnings.push('Agregación: revisar la proporción de la parcela principal y las condiciones de tramitación aplicables.');
  return {selected,compatible,originalCount:n,proposedCount:p,sdgcCount:sdgc,errors,warnings,valid:errors.length===0,
    pendingChecks:['Situación administrativa y alteraciones pendientes de las parcelas.', 'Condiciones territoriales y de tramitación automatizada en la Sede.']};
}
