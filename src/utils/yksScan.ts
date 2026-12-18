import type {ExamPdfPage,ExamPdfTextItem} from '../types';

export async function readLocalScan(bytes:ArrayBuffer,progress:(text:string)=>void,aborted:()=>boolean):Promise<ExamPdfPage[]>{
 const pdfjs=await import('pdfjs-dist');
 if(!pdfjs.GlobalWorkerOptions.workerSrc)pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
 const task=pdfjs.getDocument({data:bytes.slice(0),isEvalSupported:false,maxImageSize:16000000});
 let worker:import('tesseract.js').Worker|undefined;
 try{
  const doc=await task.promise;
  if(doc.numPages<1||doc.numPages>5)throw Error('Tarama için PDF dosyasını en fazla 5 sayfalık bölümlere ayırın.');
  progress('Türkçe metin tanıma hazırlanıyor…');
  const {createWorker,PSM,OEM}=await import('tesseract.js');
  const root=location.origin+'/ocr/';
  worker=await createWorker('tur',OEM.LSTM_ONLY,{workerPath:root+'worker.min.js',workerBlobURL:false,corePath:root+'tesseract-core-lstm.wasm.js',langPath:root.slice(0,-1),cacheMethod:'none'});
  await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_BLOCK,preserve_interword_spaces:'1'});
  const pages:ExamPdfPage[]=[];
  for(let n=1;n<=doc.numPages;n++){
   if(aborted())throw Error('İşlem iptal edildi.');
   progress('Metin tanınıyor · '+n+' / '+doc.numPages);
   const page=await doc.getPage(n),base=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:Math.min(3,3000/Math.max(base.width,base.height))});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('PDF görüntüsü oluşturulamadı.');
   await page.render({canvasContext:ctx,viewport}).promise;
   const {data}=await worker.recognize(canvas,{}, {blocks:true});
   const words=(data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(line=>line.words)));
   if(!words.length||words.length>8000)throw Error('Sayfa '+n+' okunamadı. Daha net bir tarama kullanın.');
   const items:ExamPdfTextItem[]=[];
   let baseline=-Infinity;
   for(const word of words.sort((a,b)=>a.bbox.y0+a.bbox.y1-b.bbox.y0-b.bbox.y1)){
    const {x0,x1,y0,y1}=word.bbox;
    const mid=(y0+y1)/2;
    if(mid-baseline>Math.max(5,(y1-y0)*0.55))baseline=mid;
    items.push({text:word.text.trim(),x:x0,y:canvas.height-baseline,width:x1-x0,height:y1-y0});
   }
   pages.push({items});canvas.width=canvas.height=0;page.cleanup();
  }
  return pages;
 }finally{await worker?.terminate();await task.destroy();}
}
