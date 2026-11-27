import {imageryMiddleware} from '../../server/imagery.mjs';
export default function handler(req,res) {
 return new Promise(resolve=>{
  res.once('finish',resolve);res.once('close',resolve);
  imageryMiddleware(req,res,()=>{res.statusCode=404;res.end('Servicio no encontrado');});
 });
}
