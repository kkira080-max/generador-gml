import {jsPDF} from 'jspdf';
import {autoTable} from 'jspdf-autotable';
import {IVGA_OPERATIONS,parcelIdentity} from './ivgaOperations.js';
import {calculatePolygonArea} from './geoUtils.js';
import {parcelLabelPoint} from './parcelLabel.js';
import {AREA_EPSILON_M2} from './validationPolicy.js';

const polygons=p=>p.geometry.type==='MultiPolygon'?p.originalCoords:[p.originalCoords];
const area=p=>polygons(p).reduce((a,r)=>a+calculatePolygonArea(r[0])-r.slice(1).reduce((s,h)=>s+calculatePolygonArea(h),0),0);
const C={navy:'#193042',teal:'#00888a',orange:'#cf6900',red:'#df242e',green:'#287b39',muted:'#607080',line:'#ced8e1',soft:'#f1f5f7'};
const value=(n,d=6)=>`${Number(n||0).toFixed(d)} m²`;
export function createIvgaReport(report) {
  if(!report.reportData || report.engineVersion!=='ivga-guide-v5' || !report.xsd?.valid) throw Error('Repite la prevalidación para obtener un informe actualizado con planos y comprobación XSD.');
  if(!report.operation?.selected || report.operation.selected==='auto') throw Error('Selecciona la operación y repite la prevalidación antes de descargar el informe.');
  const {proposed,references,checkedAt,huso}=report.reportData;
  const operation=IVGA_OPERATIONS[report.operation.selected];
  if(!operation) throw Error('Operación no reconocida.');
  const pdf=new jsPDF();
  const pageAccents={}; let y=43, currentTitle='';
  const font=(size=9,bold=false,color=C.navy)=>{pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);};
  function heading(title,subtitle='',accent=C.teal,newPage=true) {
    if(newPage) pdf.addPage();
    currentTitle=title;pageAccents[pdf.getNumberOfPages()]=accent;
    font(19,true);pdf.text(title,18,32);font(8,false,C.muted);pdf.text(subtitle,18,38);y=45;
  }
  function ensure(height) {if(y+height>274) heading(currentTitle+' (continuación)','',C.teal);}
  function paragraph(text,size=9,color=C.navy,bold=false) {
    font(size,bold,color);const lines=pdf.splitTextToSize(String(text),174);
    for(const line of lines){ensure(size*0.47+1);font(size,bold,color);pdf.text(line,18,y);y+=size*0.47+1;}
  }
  function section(title) {ensure(12);y+=2;paragraph(title,11,C.navy,true);y+=1;}
  function box(title,body,accent=C.teal) {
    font(8.5);const lines=pdf.splitTextToSize(body,162);const height=lines.length*4.1+12;ensure(height+3);
    pdf.setFillColor(C.soft);pdf.rect(18,y,174,height,'F');pdf.setFillColor(accent);pdf.rect(18,y,1.2,height,'F');
    font(8.5,true,accent);pdf.text(title,23,y+6);font(8.5);pdf.text(lines,23,y+12);y+=height+3;
  }
  function table(head,body,widths,statusColumn=-1) {
    autoTable(pdf,{startY:y,head:[head],body,theme:'plain',margin:{left:18,right:18,top:43,bottom:23},
      styles:{font:'helvetica',fontSize:8,cellPadding:3,textColor:C.navy,lineColor:C.line,lineWidth:{bottom:0.15},overflow:'linebreak'},
      headStyles:{fillColor:C.navy,textColor:'#ffffff',fontStyle:'bold'},alternateRowStyles:{fillColor:C.soft},
      columnStyles:Object.fromEntries(widths.map((w,i)=>[i,{cellWidth:w,...(i>0 && i!==statusColumn?{halign:'right'}:{})}])),
      rowPageBreak:'avoid',
      didParseCell:data=>{if(data.section==='body' && data.column.index===statusColumn){const t=String(data.cell.raw);data.cell.styles.textColor=/Correcto|Compatible/.test(t)?C.green:/revisar|revisión|error/i.test(t)?C.orange:C.muted;}},
      didDrawPage:()=>{pageAccents[pdf.getNumberOfPages()]??=C.teal;}
    });y=pdf.lastAutoTable.finalY+4;
  }
  heading('Informe de prevalidación gráfica','FRENTE AL PARCELARIO CATASTRAL',C.teal,false);
  const good=report.isValid, status=good?(report.publicDomainWarning?'Compatible con posible afección':'Compatible'):'Requiere revisión';
  pdf.setFillColor(good?'#edf7f1':'#fff1dd');pdf.setDrawColor(good?C.green:C.orange);pdf.roundedRect(18,y,174,28,2,2,'FD');
  pdf.setFillColor(good?C.green:C.orange);pdf.rect(18,y,1.8,28,'F');font(7,true,good?C.green:C.orange);pdf.text('RESULTADO LOCAL',25,y+7);
  font(18,true);pdf.text(status,25,y+16);font(8,false,C.muted);pdf.text('Estimación local; no es un IVGA positivo o negativo emitido por Catastro.',25,y+23);y+=33;
  const date=new Date(checkedAt);
  const cells=[['OPERACIÓN',operation],['FECHA DE COMPROBACIÓN',date.toLocaleString('es-ES')],['SISTEMA DE REFERENCIA',`EPSG:${huso}`],['PARCELAS',`${report.operation.originalCount} originales / ${proposed.length} resultantes`]];
  cells.forEach(([label,text],i)=>{const x=18+(i%2)*87,top=y+Math.floor(i/2)*17;pdf.setDrawColor(C.line);pdf.rect(x,top,87,17);font(6.8,true,C.muted);pdf.text(label,x+4,top+5);font(10,true);pdf.text(text,x+4,top+12);});y+=39;
  section(good?'Resumen geométrico':'Discrepancias para revisar');
  [[report.gapArea,'Resto fuera de la banda perimetral',C.orange],[report.overlapInvasionArea,'Invasiones fuera de la banda',C.red]].forEach(([v,label,color],i)=>{const x=18+i*87;pdf.setDrawColor(C.line);pdf.rect(x,y,87,18);font(12,true,color);pdf.text(value(v),x+4,y+8);font(7.5,false,C.muted);pdf.text(label,x+4,y+14);});y+=22;
  section('Comprobaciones realizadas');
  const check=v=>v>AREA_EPSILON_M2?'Revisar':'Correcto';
  const rows=[['Esquema XML\nWFS 2.0 / INSPIRE CadastralParcels 4.0','-', 'Correcto'],['Resto fuera de banda perimetral',value(report.gapArea),check(report.gapArea)],['Invasiones fuera de banda',value(report.overlapInvasionArea),check(report.overlapInvasionArea)],['Solapes internos',value(report.internalOverlapArea),check(report.internalOverlapArea)]];
  if(report.unregisteredLandArea>AREA_EPSILON_M2) rows.push(['Posible dominio público o terreno no incorporado',value(report.unregisteredLandArea),report.publicDomainWarning?'Advertencia':'Requiere revisión']);
  table(['Comprobación','Resultado','Estado'],rows,[98,36,40],2);
  box('Criterio local','Redondeo centimétrico y banda de 1 cm en el perímetro catastral. No es una tolerancia general por superficie.');
  box('Carácter del documento','Este documento recoge una comprobación realizada por Generador GML. No está emitido ni firmado por la Dirección General del Catastro; no contiene CSV oficial y no sustituye un IVGA de la Sede Electrónica.',C.muted);
  for(const error of [...(report.inputErrors||[]),...(report.operation.errors||[])]) box('Revisar',error,C.orange);

  const allPoints=[...proposed,...references].flatMap(p=>polygons(p).flat(2));
  if(!allPoints.length || allPoints.some(p=>!p.every(Number.isFinite))) throw Error('No hay coordenadas válidas para representar los planos.');
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
  allPoints.forEach(([x,y])=>{xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);});
  const scale=Math.min(162/Math.max(xmax-xmin,1),158/Math.max(ymax-ymin,1));
  const ox=24+(162-(xmax-xmin)*scale)/2,oy=51+(158-(ymax-ymin)*scale)/2;
  const xy=([x,y])=>[ox+(x-xmin)*scale,oy+(ymax-y)*scale];
  function draw(list,color,labels,dashed=false) {
    pdf.setDrawColor(color);pdf.setLineWidth(0.35);pdf.setLineDashPattern(dashed?[1.3,1]:[],0);
    for(const p of list) for(const poly of polygons(p)) for(const ring of poly) {
      for(let i=0;i<ring.length;i++){const a=xy(ring[i]),b=xy(ring[(i+1)%ring.length]);pdf.line(...a,...b);}
    }
    pdf.setLineDashPattern([],0);
    if(!labels) return;
    const occupied=[];
    for(const p of list) {
      const center=parcelLabelPoint({type:p.geometry.type,coordinates:p.originalCoords});if(!center)continue;
      const [cx,cy]=xy(center);font(6.5,true,color);
      const lines=pdf.splitTextToSize(String(p.name),42);const w=Math.min(43,Math.max(...lines.map(l=>pdf.getTextWidth(l)))+2),h=lines.length*2.8+1;
      let pos;
      for(const dy of [0,-6,6,-12,12,-20,20]){const x=Math.max(20,Math.min(190-w,cx-w/2)),yy=Math.max(47,Math.min(207-h,cy+dy-h/2));const candidate={x,y:yy,w,h};if(!occupied.some(b=>x<b.x+b.w+1&&x+w+1>b.x&&yy<b.y+b.h+1&&yy+h+1>b.y)){pos=candidate;break;}}
      pos??={x:Math.max(20,Math.min(190-w,cx-w/2)),y:Math.max(47,Math.min(207-h,cy-h/2)),w,h};occupied.push(pos);
      pdf.setFillColor('#ffffff');pdf.rect(pos.x,pos.y,pos.w,pos.h,'F');font(6.5,true,color);pdf.text(lines,pos.x+pos.w/2,pos.y+2.3,{align:'center'});
      if(Math.abs(pos.y+h/2-cy)>4){pdf.setDrawColor(color);pdf.setLineWidth(0.15);pdf.line(cx,cy,pos.x+w/2,pos.y+h/2);}
    }
  }
  for(const kind of ['Nueva parcelación','Parcelación catastral afectada','Superposición de parcelarios']) {
    const overlay=kind==='Superposición de parcelarios';
    heading(kind,`Operación: ${operation} · EPSG:${huso}`,overlay?C.red:kind==='Nueva parcelación'?C.teal:C.orange);
    pdf.setFillColor('#fafcfd');pdf.setDrawColor(C.line);pdf.setLineWidth(0.15);pdf.rect(18,43,174,184,'FD');
    pdf.setDrawColor('#e5ebf0');for(let x=36;x<192;x+=18)pdf.line(x,43,x,227);for(let yy=61;yy<227;yy+=18)pdf.line(18,yy,192,yy);
    if(kind!=='Nueva parcelación')draw(references,C.orange,!overlay,overlay);
    if(kind!=='Parcelación catastral afectada')draw(proposed,C.teal,!overlay);
    if(overlay && report.geometries?.unregisteredLand?.length) {
      const g=report.geometries.unregisteredLand;draw([{geometry:{type:'MultiPolygon'},originalCoords:g}],C.red,false);
      const location=parcelLabelPoint({type:'MultiPolygon',coordinates:g});
      if(location){const [x,yy]=xy(location);pdf.setDrawColor(C.red);pdf.setLineWidth(0.5);pdf.circle(x,yy,4.5);}
    }
    font(8,true);pdf.text('N',184,47,{align:'center'});pdf.setDrawColor(C.navy);pdf.setFillColor(C.navy);pdf.setLineWidth(0.3);pdf.line(184,50,184,60);pdf.triangle(182.8,51.5,185.2,51.5,184,48,'F');
    const maxMetres=55/scale,pow=10**Math.floor(Math.log10(maxMetres));const bar=[1,2,5,10].map(n=>n*pow).filter(n=>n<=maxMetres).at(-1)||pow;
    const length=bar*scale;pdf.setDrawColor(C.navy);pdf.setLineWidth(0.7);pdf.line(24,220,24+length,220);font(6.5);[0,0.5,1].forEach(t=>{pdf.line(24+length*t,219,24+length*t,221);pdf.text(`${Number((bar*t).toPrecision(4))}${t===1?' m':''}`,24+length*t,217,{align:t===1?'right':'left'});});
    y=234;pdf.setDrawColor(C.teal);pdf.line(18,y-1,24,y-1);font(7);pdf.text('Propuesta',26,y);pdf.setDrawColor(C.orange);pdf.line(48,y-1,54,y-1);pdf.text('Parcelas catastrales afectadas',56,y);y+=6;
    if(overlay && report.unregisteredLandArea>AREA_EPSILON_M2){pdf.setDrawColor(C.red);pdf.line(18,y-1,24,y-1);font(7,false,C.red);pdf.text(`Posible dominio público o terreno no incorporado: ${value(report.unregisteredLandArea)}`,26,y);y+=6;}
    paragraph(`Escala en A4 al 100 %: 1:${Math.round(1000/scale)} · Norte de cuadrícula arriba`,7,C.muted);
    paragraph('Plano vectorial sin cartografía de fondo. Se mantienen las coordenadas originales.',7,C.muted);
  }
  heading('Parcelas catastrales afectadas',`Operación: ${operation}`);
  const affected=report.affectedParcels||[],partial=affected.filter(p=>p.coverage==='partial').length;
  paragraph(`${partial} de ${affected.length} parcelas presentan afección parcial a revisar; las otras ${affected.length-partial} son compatibles con el criterio perimetral.`,9);y+=4;
  table(['Referencia catastral','Estado','Cubierta (análisis)','Resto bruto'],affected.map(p=>[p.reference,p.coverage==='partial'?'Afección parcial: revisar':'Compatible con el criterio perimetral',value(p.coveredArea,2),value(p.remainingArea)]),[43,62,35,34],1);
  section('Contactos perimetrales con colindantes');
  if(report.boundaryContacts?.length)table(['Parcela colindante','Superficie','Observación'],report.boundaryContacts.map(p=>[p.reference,value(p.contactArea),'Limitado a la banda perimetral']),[54,37,83]);
  else paragraph('Sin contactos perimetrales registrados.',9,C.muted);
  heading('Parcelas resultantes',`Operación: ${operation} · ${proposed.length} parcelas`);
  const namespaces=new Set(proposed.map(p=>parcelIdentity(p).namespace));
  if(namespaces.size===1){table(['Identificador','Superficie geométrica original'],proposed.map(p=>[parcelIdentity(p).localId,value(area(p),2)]),[110,64]);paragraph(`Namespace de todos los identificadores: ${[...namespaces][0]}. ${namespaces.has('ES.LOCAL.CP')?'Identificadores locales; referencia definitiva pendiente de asignación por Catastro.':'Referencias cuya conservación se propone.'}`,8,C.muted);}
  else table(['Identificador','Namespace','Superficie original'],proposed.map(p=>[parcelIdentity(p).localId,parcelIdentity(p).namespace,value(area(p),2)]),[77,57,40]);
  section('Observaciones y comprobaciones pendientes');
  if(report.unregisteredLandArea>AREA_EPSILON_M2)box(`Posible dominio público: ${value(report.unregisteredLandArea)}`,'La ausencia de parcela no acredita la titularidad pública. '+(report.publicDomainWarning?'Compatible localmente con afección; pendiente de confirmación oficial.':'Requiere revisión.'),C.red);
  for(const s of [...(report.inputWarnings||[]).filter(s=>!s.startsWith('Dominio público o terreno no incorporado')),...(report.operation.warnings||[]),...(report.operation.errors||[])])box('Observación',s,C.orange);
  box('Pendiente en la Sede Electrónica',(report.operation.pendingChecks||[]).join('\n')||'Confirmación del resultado oficial.',C.muted);
  const total=pdf.getNumberOfPages();
  for(let i=1;i<=total;i++) {
    pdf.setPage(i);pdf.saveGraphicsState();pdf.setFillColor(25,48,66);pdf.rect(0,0,210,18,'F');pdf.setFillColor(pageAccents[i]||C.teal);pdf.rect(0,17.5,210,1,'F');
    font(9,true,'#ffffff');pdf.text('GML / ESPACIO TÉCNICO',18,10);font(6.5,false,'#c5d0d7');pdf.text('PREVALIDACIÓN LOCAL · DOCUMENTO NO OFICIAL',192,10,{align:'right'});
    pdf.setDrawColor(C.line);pdf.setLineWidth(0.2);pdf.line(18,282,192,282);font(7,false,C.muted);pdf.text('Prevalidación local · Sin carácter de certificación catastral',18,286);pdf.text(`${i} / ${total}`,192,286,{align:'right'});pdf.restoreGraphicsState();
  }
  pdf.setProperties({title:`Informe IVGA local - ${operation}`,subject:`Motor ${report.engineVersion} - modelo técnico v2`,creator:'Generador GML'});
  return {bytes:pdf.output('arraybuffer'),filename:`Informe_IVGA_local_${report.operation.selected}_${checkedAt.slice(0,10)}.pdf`};
}
