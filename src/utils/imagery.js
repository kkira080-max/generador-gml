import catalog from './imageryCatalog.json';
export {catalog};
export const DEFAULT_IMAGERY={enabled:false,left:'chs-0',right:'chs-18',compare:false,split:50};
export function imageUrl(id,bbox,width,height,date) {
 return '/api/imagery/image?'+new URLSearchParams({id,bbox:bbox.join(','),width:String(Math.round(width)),height:String(Math.round(height)),...(date?{date}:{})});
}
export function overlapsCoverage(bounds,coverage) {
 if(!coverage)return true;
 return bounds.getNorth()>coverage[0][0]&&bounds.getSouth()<coverage[1][0]&&bounds.getEast()>coverage[0][1]&&bounds.getWest()<coverage[1][1];
}
