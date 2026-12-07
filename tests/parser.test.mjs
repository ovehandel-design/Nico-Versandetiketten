import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erkenneAdresse } from '../parser.js';

const faelle = [
  {
    titel: 'klassisch mehrzeilig mit Gruß',
    text: 'Hallo, super danke!\nMax Mustermann\nMusterstraße 12\n12345 Berlin\nLG',
    erwartet: { name: 'Max Mustermann', strasse: 'Musterstraße 12', plz: '12345', ort: 'Berlin' },
  },
  {
    titel: 'eine Zeile mit Kommas',
    text: 'Meine Adresse: Anna Schmidt, Hauptstr. 5a, 50667 Köln',
    erwartet: { name: 'Anna Schmidt', strasse: 'Hauptstr. 5a', plz: '50667', ort: 'Köln' },
  },
  {
    titel: 'Zusatz c/o',
    text: 'Lisa Meier\nc/o Becker\nAm Ring 3-5\n80331 München',
    erwartet: { name: 'Lisa Meier', zusatz: 'c/o Becker', strasse: 'Am Ring 3-5', plz: '80331', ort: 'München' },
  },
  {
    titel: 'Straße und PLZ in einer Zeile',
    text: 'Tom Becker\nLindenweg 7 20095 Hamburg',
    erwartet: { name: 'Tom Becker', strasse: 'Lindenweg 7', plz: '20095', ort: 'Hamburg' },
  },
  {
    titel: 'Ort mit Zusatz',
    text: 'Jana Wolf\nBahnhofstraße 1\n60311 Frankfurt am Main',
    erwartet: { name: 'Jana Wolf', strasse: 'Bahnhofstraße 1', plz: '60311', ort: 'Frankfurt am Main' },
  },
  {
    titel: 'Name und Straße in einer Zeile',
    text: 'Peter Lustig Hauptstraße 9, 01067 Dresden',
    erwartet: { name: 'Peter Lustig', strasse: 'Hauptstraße 9', plz: '01067', ort: 'Dresden' },
  },
  {
    titel: 'Einleitungssatz und Deutschland',
    text: 'Kannst du es bitte an folgende Adresse schicken:\nKarl-Heinz Müller\nAlte Dorfstr. 22 b\nD-34117 Kassel Deutschland\nVielen Dank!',
    erwartet: { name: 'Karl-Heinz Müller', strasse: 'Alte Dorfstr. 22b', plz: '34117', ort: 'Kassel' },
  },
];

for (const f of faelle) {
  test(f.titel, () => {
    const r = erkenneAdresse(f.text);
    for (const [k, v] of Object.entries(f.erwartet)) assert.equal(r[k], v, `${k}: ${JSON.stringify(r)}`);
  });
}

test('Packstation gibt Hinweis', () => {
  const r = erkenneAdresse('Max Muster\nPackstation 123\n12345 Berlin');
  assert.ok(r.hinweise.some(h => h.includes('Packstation')));
});

test('ohne PLZ gibt Hinweis', () => {
  const r = erkenneAdresse('Hi, wann schickst du es los?');
  assert.ok(r.hinweise.some(h => h.includes('Postleitzahl')));
});
