// Findet zusammenhängende "dunkle" Bereiche auf einer gerenderten PDF-Seite.
// Wird genutzt, um einzelne Briefmarken auf einer Seite zu finden, egal wo sie liegen.
// Reine Funktion ohne Browser-Abhängigkeit, damit sie testbar ist.

/**
 * @param {Uint8ClampedArray} rgba  Pixeldaten (RGBA) der Seite
 * @param {number} breite           Breite in Pixeln
 * @param {number} hoehe            Höhe in Pixeln
 * @param {object} opt
 * @param {number} opt.pxProMm      Pixel pro Millimeter
 * @param {number} [opt.zelleMm=1]  Rastergröße für die Suche
 * @param {number} [opt.abstandMm=4] Teile, die näher als das beieinander liegen, gehören zusammen
 * @param {number} [opt.minMm=15]   kleinere Bereiche werden ignoriert (Schnittmarken, Punkte)
 * @returns {{x:number,y:number,w:number,h:number}[]} Rechtecke in Pixeln, sortiert oben-links nach unten-rechts
 */
export function findeBereiche(rgba, breite, hoehe, opt) {
  const zelle = Math.max(1, Math.round((opt.zelleMm ?? 1) * opt.pxProMm));
  const gw = Math.ceil(breite / zelle);
  const gh = Math.ceil(hoehe / zelle);
  const raster = new Uint8Array(gw * gh);

  // 1. Raster: Zelle ist "belegt", wenn sie mindestens einen dunklen Pixel enthält
  for (let y = 0; y < hoehe; y++) {
    const gy = (y / zelle) | 0;
    for (let x = 0; x < breite; x++) {
      const i = (y * breite + x) * 4;
      const a = rgba[i + 3];
      if (a < 40) continue;
      const hell = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
      if (hell < 200) raster[gy * gw + ((x / zelle) | 0)] = 1;
    }
  }

  // 2. Verbinden: belegte Zellen, die höchstens "abstand" Zellen auseinander liegen, gehören zusammen
  const reichweite = Math.max(1, Math.round((opt.abstandMm ?? 4) / (opt.zelleMm ?? 1)));
  const markiert = new Int32Array(gw * gh).fill(-1);
  const rechtecke = [];
  const stapel = [];
  for (let start = 0; start < raster.length; start++) {
    if (!raster[start] || markiert[start] !== -1) continue;
    const id = rechtecke.length;
    let x0 = gw, y0 = gh, x1 = 0, y1 = 0;
    markiert[start] = id;
    stapel.push(start);
    while (stapel.length) {
      const p = stapel.pop();
      const px = p % gw, py = (p / gw) | 0;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (let dy = -reichweite; dy <= reichweite; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -reichweite; dx <= reichweite; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= gw) continue;
          const q = ny * gw + nx;
          if (raster[q] && markiert[q] === -1) { markiert[q] = id; stapel.push(q); }
        }
      }
    }
    rechtecke.push({ x0, y0, x1, y1 });
  }

  const minPx = (opt.minMm ?? 15) * opt.pxProMm;
  const rand = Math.round(1 * opt.pxProMm);
  return rechtecke
    .map(r => {
      const x = Math.max(0, r.x0 * zelle - rand);
      const y = Math.max(0, r.y0 * zelle - rand);
      const w = Math.min(breite, (r.x1 + 1) * zelle + rand) - x;
      const h = Math.min(hoehe, (r.y1 + 1) * zelle + rand) - y;
      return { x, y, w, h };
    })
    .filter(r => r.w >= minPx && r.h >= minPx)
    .sort((a, b) => (Math.abs(a.y - b.y) > 10 * opt.pxProMm ? a.y - b.y : a.x - b.x));
}
