import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { baueEtiketten, baueTestmarken, adressZeilen } from '../etikett.js';
import { lade, speichere } from '../speicher.js';

globalThis.self = globalThis;
vm.runInThisContext(readFileSync(new URL('../vendor/pdf-lib.min.js', import.meta.url), 'utf8'));
const PDFLib = globalThis.PDFLib;

// 1x1 weißes PNG
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'));

test('baut eine 4x6-Seite pro Sendung mit Umlauten', async () => {
  const adresse = { name: 'Jürgen Größmann', zusatz: '', strasse: 'Hauptstraße 5', plz: '12345', ort: 'Köln' };
  const { bytes, hinweise } = await baueEtiketten(PDFLib, [
    { adresse, marke: { png: PNG, breiteMm: 75, hoeheMm: 40 } },
    { adresse, marke: { png: PNG, breiteMm: 200, hoeheMm: 40 } },
  ]);
  const doc = await PDFLib.PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  const { width, height } = doc.getPage(0).getSize();
  assert.equal(width, 288);
  assert.equal(height, 432);
  assert.equal(hinweise.length, 1, 'zu breite Marke wird gemeldet');
});

test('Testmarken-PDF hat passende Seitenzahl', async () => {
  const doc = await PDFLib.PDFDocument.load(await baueTestmarken(PDFLib, 6));
  assert.equal(doc.getPageCount(), 2);
});

test('Adresszeilen ohne leeren Zusatz', () => {
  assert.deepEqual(adressZeilen({ name: 'A B', zusatz: '', strasse: 'X 1', plz: '12345', ort: 'Y' }), ['A B', 'X 1', '12345 Y']);
});

test('Versandliste löscht Einträge nach 30 Tagen', () => {
  const mem = new Map();
  const speicher = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const tag = 24 * 3600 * 1000;
  const jetzt = 100 * tag;
  speichere({ offen: [{ id: 1 }], verschickt: [{ id: 'alt', verschicktAm: jetzt - 31 * tag }, { id: 'neu', verschicktAm: jetzt - 2 * tag }] }, speicher);
  const d = lade(speicher, jetzt);
  assert.equal(d.offen.length, 1);
  assert.deepEqual(d.verschickt.map(e => e.id), ['neu']);
});
