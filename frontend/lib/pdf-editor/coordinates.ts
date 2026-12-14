/** PDF.js's viewport transform includes CropBox origins, rotation and Y inversion. */
export type Matrix = [number, number, number, number, number, number];
export interface PageLayout {
 id:string;index:number;top:number;left:number;width:number;height:number;rotation:number;
 userBox:number[];transform:Matrix;label:string;
}
export function pdfToPage(page:Pick<PageLayout,'transform'>,x:number,y:number,zoom=1){const [a,b,c,d,e,f]=page.transform;return {x:(a*x+c*y+e)*zoom,y:(b*x+d*y+f)*zoom};}
export function pageToPdf(page:Pick<PageLayout,'transform'>,x:number,y:number,zoom=1){const [a,b,c,d,e,f]=page.transform,det=a*d-b*c;if(!Number.isFinite(zoom)||zoom<=0||!det)throw Error('Invalid page transform');const px=x/zoom-e,py=y/zoom-f;return {x:(d*px-c*py)/det,y:(a*py-b*px)/det};}
export function pdfToScreen(page:PageLayout,x:number,y:number,zoom:number,origin:{x:number;y:number}){const p=pdfToPage(page,x,y,zoom);return {x:origin.x+(page.left+p.x/zoom)*zoom,y:origin.y+(page.top+p.y/zoom)*zoom};}
export function screenToPdf(page:PageLayout,x:number,y:number,zoom:number,origin:{x:number;y:number}){return pageToPdf(page,(x-origin.x)-page.left*zoom,(y-origin.y)-page.top*zoom,zoom);}
export function positionPages(pages:PageLayout[],gap=24){const width=Math.max(1,...pages.map(p=>p.width));let top=0;return pages.map((p,index)=>{const result={...p,index,top,left:(width-p.width)/2};top+=p.height+gap;return result;});}
