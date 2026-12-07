import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findeBereiche } from '../blobs.js';

function seite(breite, hoehe) {
  const px = new Uint8ClampedArray(breite * hoehe * 4).fill(255);
  const rechteck = (x, y, w, h) => {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        const i = (yy * breite + xx) * 4;
        px[i] = px[i + 1] = px[i + 2] = 0;
      }
  };
  return { px, rechteck };
}

// 2 px pro mm, A4 = 420 x 594 px
test('findet zwei Marken auf einer Seite, ignoriert Schnittmarke', () => {
  const { px, rechteck } = seite(420, 594);
  // Marke 1: Matrixcode + Text daneben (getrennt durch 3 mm)
  rechteck(20, 20, 40, 40);
  rechteck(66, 25, 40, 6);
  rechteck(66, 40, 40, 6);
  // Marke 2 weiter unten
  rechteck(20, 200, 40, 40);
  rechteck(66, 210, 30, 6);
  // Schnittmarke klein
  rechteck(400, 580, 4, 4);
  const b = findeBereiche(px, 420, 594, { pxProMm: 2 });
  assert.equal(b.length, 2);
  assert.ok(b[0].y < b[1].y);
  assert.ok(b[0].w >= 86, `Marke 1 sollte Code und Text umfassen: ${JSON.stringify(b[0])}`);
});

test('nebeneinander liegende Marken mit großem Abstand bleiben getrennt', () => {
  const { px, rechteck } = seite(420, 200);
  rechteck(20, 20, 60, 50);
  rechteck(200, 20, 60, 50);
  const b = findeBereiche(px, 420, 200, { pxProMm: 2 });
  assert.equal(b.length, 2);
  assert.ok(b[0].x < b[1].x);
});

test('leere Seite gibt nichts', () => {
  const { px } = seite(100, 100);
  assert.equal(findeBereiche(px, 100, 100, { pxProMm: 2 }).length, 0);
});
