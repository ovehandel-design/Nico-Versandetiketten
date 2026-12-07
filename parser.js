// Erkennt eine deutsche Postadresse in einer frei geschriebenen Chat-Nachricht.
// Feste Regeln, kein Server, keine KI. Ergebnis wird in der App immer zur Kontrolle angezeigt.

const GRUSS = /^(hallo|hi|hey|moin|servus|guten (tag|morgen|abend)|lg|vg|mfg|liebe grüße|liebe gruesse|viele grüße|viele gruesse|mit freundlichen grüßen|danke|vielen dank|gruß|gruss|bis dann|super|perfekt|top|ok(ay)?)\b/i;
const EINLEITUNG = /^(.*\b(adresse|anschrift|lieferadresse|versandadresse|schick(e|st)?\s+(es|bitte)?\s*an|bitte an|an folgende)\b[^:]*:)\s*/i;
const PLZ_ORT = /(?:^|[\s,])(?:D\s*-\s*)?(\d{5})\s+([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .\-\/()]*[A-Za-zÄÖÜäöüß.)])/;
const HAUSNR = /^(.*?[A-Za-zÄÖÜäöüß.])\s*(\d{1,4}\s*[a-zA-Z]?(?:\s*[-\/]\s*\d{1,4}\s*[a-zA-Z]?)?)$/;
const STRASSEN_ENDUNG = /(straße|strasse|str\.?|weg|allee|platz|ring|gasse|damm|ufer|chaussee|steig|pfad|markt|hof|berg|feld|garten|kamp|wall|graben|stieg|zeile|park|siedlung|tor|brücke|bruecke|anger|winkel|höhe|hoehe|grund|land|dorf)$/i;
const ZUSATZ = /^(c\/o|bei\s|z\.?\s?hd|zu händen|hinterhaus|vorderhaus|seitenflügel|\d+\.\s*(og|etage|stock)|og\b|eg\b|apartment|app\.?|wohnung|whg\.?)/i;
const PACKSTATION = /\b(packstation|postfiliale|paketshop|postnummer)\b/i;

function sauber(zeile) {
  return zeile
    .replace(/[​-‍﻿]/g, '')
    .replace(/[•·▪️📍🏠📦]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '')
    .trim();
}

function istName(zeile) {
  if (!zeile || /\d/.test(zeile)) return false;
  if (GRUSS.test(zeile)) return false;
  const woerter = zeile.split(' ');
  if (woerter.length < 2 || woerter.length > 5) return false;
  return /^[A-Za-zÄÖÜäöüßéèáàçñ.'\- ]+$/.test(zeile);
}

function zerlegeStrasse(zeile) {
  const m = zeile.match(HAUSNR);
  if (!m) return null;
  return { strasse: m[1].trim(), nr: m[2].replace(/\s+/g, '') };
}

export function erkenneAdresse(text) {
  const ergebnis = { name: '', zusatz: '', strasse: '', plz: '', ort: '', hinweise: [] };
  if (!text || !text.trim()) {
    ergebnis.hinweise.push('Keine Nachricht eingefügt.');
    return ergebnis;
  }

  let zeilen = text.split(/\r?\n/).map(sauber).filter(Boolean);
  // Einleitung wie "Meine Adresse ist:" abschneiden, Rest der Zeile behalten
  zeilen = zeilen.map(z => z.replace(EINLEITUNG, '').trim()).filter(Boolean);
  // Alles in einer Zeile? Dann an Kommas trennen.
  zeilen = zeilen.flatMap(z => (z.includes(',') ? z.split(',').map(sauber).filter(Boolean) : [z]));

  if (zeilen.some(z => PACKSTATION.test(z))) {
    ergebnis.hinweise.push('Packstation/Filiale erkannt: Briefe können nicht an eine Packstation gehen.');
  }

  // PLZ + Ort: letzte passende Zeile
  let plzIndex = -1;
  for (let i = zeilen.length - 1; i >= 0; i--) {
    const m = zeilen[i].match(PLZ_ORT);
    if (m) {
      plzIndex = i;
      ergebnis.plz = m[1];
      ergebnis.ort = m[2].replace(/\s+(deutschland|germany)$/i, '').trim();
      // Steht vor der PLZ noch etwas in derselben Zeile (z. B. "Musterstr. 1 12345 Berlin")?
      const davor = sauber(zeilen[i].slice(0, m.index + (m[0].startsWith(' ') || m[0].startsWith(',') ? 1 : 0)));
      if (davor) {
        zeilen.splice(i, 0, davor);
        plzIndex = i + 1;
      }
      break;
    }
  }
  if (plzIndex === -1) {
    ergebnis.hinweise.push('Keine Postleitzahl gefunden.');
    return ergebnis;
  }

  // Straße: nächste Zeile oberhalb der PLZ mit Hausnummer am Ende
  let strIndex = -1;
  for (let i = plzIndex - 1; i >= 0; i--) {
    const s = zerlegeStrasse(zeilen[i]);
    if (s && !GRUSS.test(zeilen[i])) {
      // Name und Straße in einer Zeile? ("Max Muster Hauptstraße 5")
      const woerter = s.strasse.split(' ');
      let endIdx = woerter.findIndex(w => STRASSEN_ENDUNG.test(w));
      if (woerter.length >= 3 && endIdx > 1 && !ergebnis.name) {
        // Straßenname beginnt meist 0-2 Wörter vor der Endung; Name = alles davor (mind. 2 Wörter)
        let start = endIdx;
        if (/^(str\.?|straße|strasse|weg|allee|platz|ring|gasse|damm)$/i.test(woerter[endIdx])) start = endIdx - 1;
        if (start >= 2) {
          ergebnis.name = woerter.slice(0, start).join(' ');
          s.strasse = woerter.slice(start).join(' ');
          ergebnis.hinweise.push('Name und Straße standen in einer Zeile, bitte prüfen.');
        }
      }
      ergebnis.strasse = `${s.strasse} ${s.nr}`;
      strIndex = i;
      break;
    }
  }
  if (strIndex === -1) {
    ergebnis.hinweise.push('Keine Straße mit Hausnummer gefunden.');
    return ergebnis;
  }

  // Zeilen zwischen Straße und PLZ (selten) oder zwischen Name und Straße = Zusatz
  const zusatz = [];
  let nameIndex = -1;
  if (!ergebnis.name) {
    for (let i = strIndex - 1; i >= 0; i--) {
      if (ZUSATZ.test(zeilen[i])) { zusatz.unshift(zeilen[i]); continue; }
      if (istName(zeilen[i])) { ergebnis.name = zeilen[i]; nameIndex = i; break; }
      if (GRUSS.test(zeilen[i])) break;
    }
  }
  for (let i = strIndex + 1; i < plzIndex; i++) zusatz.push(zeilen[i]);
  ergebnis.zusatz = zusatz.join(', ');

  if (!ergebnis.name) {
    ergebnis.hinweise.push('Kein Name gefunden, bitte eintragen.');
  }
  if (nameIndex > 0 && zeilen.slice(0, nameIndex).some(istName)) {
    ergebnis.hinweise.push('Mehrere mögliche Namen in der Nachricht, bitte prüfen.');
  }
  return ergebnis;
}

export function adresseVollstaendig(a) {
  return Boolean(a.name && a.strasse && /^\d{5}$/.test(a.plz) && a.ort);
}
