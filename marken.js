// Liest ein Internetmarken-PDF aus dem Post-Shop und schneidet jede Marke als Bild aus.
import * as pdfjs from './vendor/pdf.min.mjs';
import { findeBereiche } from './blobs.js?v=3';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;

const DPI = 300;
const PX_PRO_MM = DPI / 25.4;

function alsPng(canvas) {
  return new Promise(resolve => canvas.toBlob(async b => resolve(new Uint8Array(await b.arrayBuffer())), 'image/png'));
}

/**
 * @param {ArrayBuffer} daten  PDF-Datei
 * @param {{ganzeSeite?:boolean}} opt  ganzeSeite: jede Seite ist genau eine Marke (Fallback)
 * @returns {Promise<{png:Uint8Array, url:string, breiteMm:number, hoeheMm:number, seite:number}[]>}
 */
export async function leseMarken(daten, opt = {}) {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(daten) }).promise;
  const marken = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const seite = await pdf.getPage(n);
    const ansicht = seite.getViewport({ scale: DPI / 72 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(ansicht.width);
    canvas.height = Math.ceil(ansicht.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await seite.render({ canvasContext: ctx, viewport: ansicht }).promise;

    const bild = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let bereiche = findeBereiche(bild.data, canvas.width, canvas.height, { pxProMm: PX_PRO_MM });
    if (opt.ganzeSeite && bereiche.length) {
      // alles Dunkle auf der Seite zusammen = eine Marke
      const x0 = Math.min(...bereiche.map(b => b.x)), y0 = Math.min(...bereiche.map(b => b.y));
      const x1 = Math.max(...bereiche.map(b => b.x + b.w)), y1 = Math.max(...bereiche.map(b => b.y + b.h));
      bereiche = [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }];
    }
    for (const b of bereiche) {
      const aus = document.createElement('canvas');
      aus.width = b.w; aus.height = b.h;
      aus.getContext('2d').drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
      const png = await alsPng(aus);
      marken.push({
        png,
        url: URL.createObjectURL(new Blob([png], { type: 'image/png' })),
        breiteMm: b.w / PX_PRO_MM,
        hoeheMm: b.h / PX_PRO_MM,
        seite: n,
      });
    }
    canvas.width = canvas.height = 0; // Speicher auf dem iPhone freigeben
  }
  return marken;
}
