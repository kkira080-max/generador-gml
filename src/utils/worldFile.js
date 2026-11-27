export function worldFile(bbox,width,height) {
 if(bbox.length!==4||bbox.some(n=>!Number.isFinite(n))||bbox[2]<=bbox[0]||bbox[3]<=bbox[1]||!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0)throw new Error('Extensión de imagen no válida.');
 const x=(bbox[2]-bbox[0])/width,y=(bbox[3]-bbox[1])/height;
 return [x,0,0,-y,bbox[0]+x/2,bbox[3]-y/2].map(n=>n.toFixed(12)).join('\r\n')+'\r\n';
}
