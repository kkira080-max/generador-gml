import L from 'leaflet';
import {imageUrl} from './imagery';

// Fixed grid: the same area always has the same URL, allowing HTTP cache reuse.
const ImageryTiles=L.TileLayer.extend({
 getTileUrl(coords) {
  const size=this.getTileSize().x;
  const sw=L.CRS.EPSG3857.project(this._map.unproject([coords.x*size,(coords.y+1)*size],coords.z));
  const ne=L.CRS.EPSG3857.project(this._map.unproject([(coords.x+1)*size,coords.y*size],coords.z));
  return imageUrl(this.options.imageryId,[sw.x,sw.y,ne.x,ne.y].map(n=>Number(n.toFixed(6))),size,size);
 }
});

export function imageryTiles(item,pane) {
 return new ImageryTiles('',{
  imageryId:item.id,pane,attribution:item.attribution,
  bounds:item.bounds,tileSize:512,noWrap:true,
  maxNativeZoom:19,maxZoom:24,keepBuffer:3,
  updateWhenIdle:false,updateWhenZooming:false,updateInterval:200
 });
}
