// Baut aus Marken-Bildern und Adressen ein PDF mit 4x6-Zoll-Etiketten (eine Seite pro Sendung).
// Nutzt pdf-lib (window.PDFLib im Browser, Parameter in Tests).

const PT_PRO_MM = 72 / 25.4;
export const ETIKETT_BREITE = 4 * 72; // 288 pt = 101,6 mm
export const ETIKETT_HOEHE = 6 * 72;  // 432 pt = 152,4 mm

export function adressZeilen(a) {
  return [a.name, a.zusatz, a.strasse, `${a.plz} ${a.ort}`.trim()].map(s => (s || '').trim()).filter(Boolean);
}

function passendeGroesse(font, text, wunsch, maxBreite) {
  let groesse = wunsch;
  while (groesse > 8 && font.widthOfTextAtSize(text, groesse) > maxBreite) groesse -= 0.5;
  return groesse;
}

/**
 * @param {object} PDFLib
 * @param {{adresse:object, marke:{png:Uint8Array, breiteMm:number, hoeheMm:number}}[]} sendungen
 * @returns {Promise<{bytes:Uint8Array, hinweise:string[]}>}
 */
export async function baueEtiketten(PDFLib, sendungen) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle('Versandetiketten');
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const fett = await doc.embedFont(StandardFonts.HelveticaBold);
  const hinweise = [];
  const rand = 4 * PT_PRO_MM;

  for (const [i, s] of sendungen.entries()) {
    const seite = doc.addPage([ETIKETT_BREITE, ETIKETT_HOEHE]);
    const bild = await doc.embedPng(s.marke.png);

    // Marke in Originalgröße oben rechts, nur verkleinern, wenn sie nicht passt
    let w = s.marke.breiteMm * PT_PRO_MM;
    let h = s.marke.hoeheMm * PT_PRO_MM;
    const maxW = ETIKETT_BREITE - 2 * rand;
    const maxH = ETIKETT_HOEHE * 0.5;
    const faktor = Math.min(1, maxW / w, maxH / h);
    if (faktor < 0.98) hinweise.push(`Etikett ${i + 1}: Marke musste auf ${Math.round(faktor * 100)} % verkleinert werden.`);
    w *= faktor; h *= faktor;
    const markeY = ETIKETT_HOEHE - rand - h;
    seite.drawImage(bild, { x: ETIKETT_BREITE - rand - w, y: markeY, width: w, height: h });

    // Empfänger darunter, linksbündig, groß
    const links = 8 * PT_PRO_MM;
    const textBreite = ETIKETT_BREITE - links - rand;
    const zeilen = adressZeilen(s.adresse);
    const oben = Math.min(markeY - 14 * PT_PRO_MM, ETIKETT_HOEHE * 0.55);
    let y = oben;
    zeilen.forEach((zeile, n) => {
      const font = n === 0 ? fett : normal;
      const groesse = passendeGroesse(font, zeile, 16, textBreite);
      seite.drawText(zeile, { x: links, y, size: groesse, font, color: rgb(0, 0, 0) });
      y -= groesse * 1.35;
    });
  }
  return { bytes: await doc.save(), hinweise };
}

/** Erzeugt ein A4-PDF mit Platzhalter-Marken zum Ausprobieren (keine gültigen Marken). */
export async function baueTestmarken(PDFLib, anzahl) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const mm = v => v * PT_PRO_MM;
  const proSeite = 4;
  for (let s = 0; s < Math.ceil(anzahl / proSeite); s++) {
    const seite = doc.addPage([mm(210), mm(297)]);
    for (let k = 0; k < proSeite && s * proSeite + k < anzahl; k++) {
      const nr = s * proSeite + k + 1;
      const x0 = mm(20), y0 = mm(297 - 30 - k * 65) - mm(40);
      seite.drawRectangle({ x: x0, y: y0, width: mm(75), height: mm(40), borderColor: rgb(0, 0, 0), borderWidth: 1 });
      // Pseudo-Matrixcode
      for (let r = 0; r < 12; r++)
        for (let c = 0; c < 12; c++)
          if ((r * 7 + c * 13 + nr * 5) % 3 === 0 || r === 0 || c === 0)
            seite.drawRectangle({ x: x0 + mm(4 + c * 2.2), y: y0 + mm(8 + r * 2.2), width: mm(2.2), height: mm(2.2), color: rgb(0, 0, 0) });
      seite.drawText('MUSTER', { x: x0 + mm(36), y: y0 + mm(26), size: 14, font });
      seite.drawText(`Testmarke ${nr}`, { x: x0 + mm(36), y: y0 + mm(18), size: 9, font });
      seite.drawText('keine gültige Marke', { x: x0 + mm(36), y: y0 + mm(12), size: 7, font });
    }
  }
  return doc.save();
}
