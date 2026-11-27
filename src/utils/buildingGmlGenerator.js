import { escapeXml } from './xml.js';
/**
 * Generates a GML file for Buildings following the INSPIRE BuildingExtended2D schema (for Catastro ICUC).
 */
export const generateBuildingGML = (buildingData, geometry, huso) => {
  const {
    id = "1A",
    fechaInicio = "",
    fechaFinal = "",
    usoPrincipal = "residential",
    estadoConservacion = "funcional", // en_construccion, funcional, deficiente, ruina
    numInmuebles = "1",
    numViviendas = "1",
    plantasSobreRasante = "1",
    superficieConstruida = "0",
    precision = "0.1",
    esOtrasConstrucciones = false
  } = buildingData;

  const realId = String(id).replace(/[^a-zA-Z0-9_.-]/g, '_');
  const srsName = huso ? `urn:ogc:def:crs:EPSG::${huso}` : "urn:ogc:def:crs:EPSG::25830";
  
  // Use date str for versioning
  const formatDate = (date) => {
    if (!date) return new Date().toISOString().split('.')[0];
    const clean = date.replace(/\//g, '-').trim();
    if (!clean) return new Date().toISOString().split('.')[0];
    if (/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(clean)) return clean.includes('T') ? clean : `${clean}T00:00:00`;
    const parts = clean.split('-');
    if (parts.length === 3) {
      // Assume DD-MM-YYYY converts to YYYY-MM-DD
      return `${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`;
    }
    return clean.includes('T') ? clean : `${clean}T00:00:00`;
  };

  const dateStr = formatDate(fechaInicio);
  const constrDateStr = formatDate(fechaFinal || fechaInicio);

  // Enforce integer for surface area
  const officialAreaInt = Math.round(parseFloat(superficieConstruida || 0));

  // Map status to INSPIRE values
  let statusValue = "functional";
  if (estadoConservacion === "en_construccion") statusValue = "underConstruction";
  else if (estadoConservacion === "deficiente") statusValue = "functional_poor";
  else if (estadoConservacion === "ruina") statusValue = "declined";
  else statusValue = "functional";
  
  // Handle geometry either as a feature/geometry object (WGS84) OR as raw originalCoords (UTM)
  let rings = [];
  if (Array.isArray(geometry)) {
    rings = geometry;
  } else if (geometry.type === 'Polygon') {
    rings = geometry.coordinates;
  } else if (geometry.type === 'MultiPolygon') {
    rings = geometry.coordinates[0];
  }

  // Calculate bounding box for Envelope
  const allCoords = rings.flat();
  const minX = Math.min(...allCoords.map(c => c[0]));
  const minY = Math.min(...allCoords.map(c => c[1]));
  const maxX = Math.max(...allCoords.map(c => c[0]));
  const maxY = Math.max(...allCoords.map(c => c[1]));

  // Format coordinates for GML (X Y)
  const formatCoords = (coords) => {
    return coords.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');
  };

  // Map uso principal and other constructions
  const uses = {
    residential: '1_residential', agriculture: '2_agriculture',
    industrial: '3_industrial', office: '4_1_office',
  };
  const isOther = usoPrincipal === 'otras_construcciones' || esOtrasConstrucciones;
  const finalUseValue = uses[usoPrincipal] || (Object.values(uses).includes(usoPrincipal) ? usoPrincipal : null);
  if (!isOther && !finalUseValue) throw new Error('Selecciona un uso principal válido para el edificio.');
  const buildingTag = 'bu-ext2d:Building';

  // Catastro's OtherConstruction model has a direct Polygon geometry, no
  // BuildingGeometry wrapper and no building-only currentUse/count attributes.
  if (isOther) {
    const nature = buildingData.constructionNature || '';
    if (nature && nature !== 'openAirPool') throw new Error('Selecciona una naturaleza de construcción válida.');
    const reference = String(buildingData.referenciaCatastral || '').trim().toUpperCase();
    if (reference && !/^[A-Z0-9]{14}([A-Z0-9]{6})?$/.test(reference)) throw new Error('La referencia catastral debe tener 14 o 20 caracteres alfanuméricos.');
    const rc = reference.slice(0,14);
    const related = (service, query) => escapeXml(`http://ovc.catastro.meh.es/INSPIRE/wfs${service}.aspx?service=wfs&version=2&request=GetFeature&STOREDQUERIE_ID=${query}&refcat=${rc}&srsname=EPSG::${huso || '25830'}`);
    return `<?xml version="1.0" encoding="UTF-8"?>
<gml:FeatureCollection gml:id="ES.LOCAL.BU"
 xmlns:gml="http://www.opengis.net/gml/3.2"
 xmlns:xlink="http://www.w3.org/1999/xlink"
 xmlns:base="urn:x-inspire:specification:gmlas:BaseTypes:3.2"
 xmlns:bu-core2d="http://inspire.jrc.ec.europa.eu/schemas/bu-core2d/2.0"
 xmlns:bu-ext2d="http://inspire.jrc.ec.europa.eu/schemas/bu-ext2d/2.0"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
 xsi:schemaLocation="http://inspire.jrc.ec.europa.eu/schemas/bu-ext2d/2.0 http://inspire.ec.europa.eu/draft-schemas/bu-ext2d/2.0/BuildingExtended2D.xsd">
 <gml:featureMember>
  <bu-ext2d:OtherConstruction gml:id="ES.LOCAL.BU.${realId}">
   <gml:boundedBy>
    <gml:Envelope srsName="${srsName}">
     <gml:lowerCorner>${minX.toFixed(2)} ${minY.toFixed(2)}</gml:lowerCorner>
     <gml:upperCorner>${maxX.toFixed(2)} ${maxY.toFixed(2)}</gml:upperCorner>
    </gml:Envelope>
   </gml:boundedBy>
   <bu-core2d:beginLifespanVersion>${dateStr}</bu-core2d:beginLifespanVersion>
   <bu-core2d:conditionOfConstruction xsi:nil="true" nilReason="other:unpopulated"/>
   <bu-core2d:inspireId><base:Identifier><base:localId>${escapeXml(id)}</base:localId><base:namespace>ES.LOCAL.BU</base:namespace></base:Identifier></bu-core2d:inspireId>
   ${rc ? `<bu-core2d:addresses xlink:href="${related('AD','GetadByRefcat')}"/>
   <bu-core2d:cadastralParcels xlink:href="${related('CP','GetParcel')}"/>` : ''}
   ${nature ? `<bu-ext2d:constructionNature>${nature}</bu-ext2d:constructionNature>` : '<bu-ext2d:constructionNature xsi:nil="true" nilReason="other:unpopulated"/>'}
   <bu-ext2d:geometry>
    <gml:Polygon gml:id="Polygon_ES.LOCAL.BU.${realId}" srsName="${srsName}">
     ${rings.map((ring, i) => `<gml:${i ? 'interior' : 'exterior'}><gml:LinearRing><gml:posList srsDimension="2" count="${ring.length}">${formatCoords(ring)}</gml:posList></gml:LinearRing></gml:${i ? 'interior' : 'exterior'}>`).join('\n')}
    </gml:Polygon>
   </bu-ext2d:geometry>
  </bu-ext2d:OtherConstruction>
 </gml:featureMember>
</gml:FeatureCollection>`;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!--Edificios de la D.G. del Catastro.-->
<gml:FeatureCollection gml:id="ES.LOCAL.BU" 
    xmlns:ad="urn:x-inspire:specification:gmlas:Addresses:3.0" 
    xmlns:base="urn:x-inspire:specification:gmlas:BaseTypes:3.2" 
    xmlns:bu-base="http://inspire.jrc.ec.europa.eu/schemas/bu-base/3.0" 
    xmlns:bu-core2d="http://inspire.jrc.ec.europa.eu/schemas/bu-core2d/2.0" 
    xmlns:bu-ext2d="http://inspire.jrc.ec.europa.eu/schemas/bu-ext2d/2.0" 
    xmlns:cp="urn:x-inspire:specification:gmlas:CadastralParcels:3.0" 
    xmlns:gml="http://www.opengis.net/gml/3.2" 
    xmlns:xlink="http://www.w3.org/1999/xlink" 
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" 
    xsi:schemaLocation="http://inspire.jrc.ec.europa.eu/schemas/bu-ext2d/2.0 http://inspire.ec.europa.eu/draft-schemas/bu-ext2d/2.0/BuildingExtended2D.xsd">
    <gml:featureMember>
        <${buildingTag} gml:id="ES.LOCAL.BU.${realId}">
            <gml:boundedBy>
                <gml:Envelope srsName="${srsName}">
                    <gml:lowerCorner>${minX.toFixed(2)} ${minY.toFixed(2)}</gml:lowerCorner>
                    <gml:upperCorner>${maxX.toFixed(2)} ${maxY.toFixed(2)}</gml:upperCorner>
                </gml:Envelope>
            </gml:boundedBy>
            <bu-core2d:beginLifespanVersion>${dateStr}</bu-core2d:beginLifespanVersion>
            <bu-core2d:conditionOfConstruction>${statusValue}</bu-core2d:conditionOfConstruction>
            <bu-core2d:dateOfConstruction>
                <bu-core2d:DateOfEvent>
                    <bu-core2d:beginning>${constrDateStr}</bu-core2d:beginning>
                    <bu-core2d:end>${constrDateStr}</bu-core2d:end>
                </bu-core2d:DateOfEvent>
            </bu-core2d:dateOfConstruction>
            <bu-core2d:endLifespanVersion xsi:nil="true" nilReason="other:unpopulated"></bu-core2d:endLifespanVersion>
            <bu-core2d:inspireId>
                <base:Identifier>
                    <base:localId>${escapeXml(id)}</base:localId>
                    <base:namespace>ES.LOCAL.BU</base:namespace>
                </base:Identifier>
            </bu-core2d:inspireId>
            <bu-ext2d:geometry>
                <bu-core2d:BuildingGeometry>
                    <bu-core2d:geometry>
                        <gml:Surface gml:id="Surface_ES.LOCAL.BU.${realId}" srsName="${srsName}">
                            <gml:patches>
                                <gml:PolygonPatch>
                                    <gml:exterior>
                                        <gml:LinearRing>
                                            <gml:posList srsDimension="2" count="${rings[0].length}">${formatCoords(rings[0])}</gml:posList>
                                        </gml:LinearRing>
                                    </gml:exterior>
                                    ${rings.slice(1).map(innerRing => `
                                    <gml:interior>
                                        <gml:LinearRing>
                                            <gml:posList srsDimension="2" count="${innerRing.length}">${formatCoords(innerRing)}</gml:posList>
                                        </gml:LinearRing>
                                    </gml:interior>`).join('')}
                                </gml:PolygonPatch>
                            </gml:patches>
                        </gml:Surface>
                    </bu-core2d:geometry>
                    <bu-core2d:horizontalGeometryEstimatedAccuracy uom="m">${precision}</bu-core2d:horizontalGeometryEstimatedAccuracy>
                    <bu-core2d:horizontalGeometryReference>footPrint</bu-core2d:horizontalGeometryReference>
                    <bu-core2d:referenceGeometry>true</bu-core2d:referenceGeometry>
                </bu-core2d:BuildingGeometry>
            </bu-ext2d:geometry>
            <bu-ext2d:currentUse>${escapeXml(finalUseValue)}</bu-ext2d:currentUse>
            <bu-ext2d:numberOfBuildingUnits>${numInmuebles}</bu-ext2d:numberOfBuildingUnits>
            <bu-ext2d:numberOfDwellings>${numViviendas}</bu-ext2d:numberOfDwellings>
            <bu-ext2d:numberOfFloorsAboveGround ${plantasSobreRasante ? '' : 'xsi:nil="true" nilReason="other:unpopulated"'}>${plantasSobreRasante || ''}</bu-ext2d:numberOfFloorsAboveGround>
            <bu-ext2d:officialArea>
                <bu-ext2d:OfficialArea>
                    <bu-ext2d:officialAreaReference>grossFloorArea</bu-ext2d:officialAreaReference>
                    <bu-ext2d:value uom="m2">${officialAreaInt}</bu-ext2d:value>
                </bu-ext2d:OfficialArea>
            </bu-ext2d:officialArea>
        </${buildingTag}>
    </gml:featureMember>
</gml:FeatureCollection>`;

  return xml;
};
