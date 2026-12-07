// Speichert offene Sendungen und die Versandliste nur auf diesem Gerät (localStorage).
// Einträge in der Versandliste werden nach 30 Tagen automatisch gelöscht.

const SCHLUESSEL = 'versandetiketten.v1';
export const AUFBEWAHRUNG_TAGE = 30;

export function lade(speicher = globalThis.localStorage, jetzt = Date.now()) {
  let daten;
  try { daten = JSON.parse(speicher.getItem(SCHLUESSEL)) || {}; } catch { daten = {}; }
  daten.offen = Array.isArray(daten.offen) ? daten.offen : [];
  daten.verschickt = Array.isArray(daten.verschickt) ? daten.verschickt : [];
  const grenze = jetzt - AUFBEWAHRUNG_TAGE * 24 * 3600 * 1000;
  daten.verschickt = daten.verschickt.filter(e => e.verschicktAm >= grenze);
  return daten;
}

export function speichere(daten, speicher = globalThis.localStorage) {
  const { offen, verschickt, probe = false, anleitungGesehen = false } = daten;
  speicher.setItem(SCHLUESSEL, JSON.stringify({ offen, verschickt, probe, anleitungGesehen }));
}

export function neueId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
