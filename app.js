import { erkenneAdresse, adresseVollstaendig } from './parser.js';
import { lade, speichere, neueId } from './speicher.js';
import { baueEtiketten, baueTestmarken, adressZeilen } from './etikett.js';

const $ = s => document.querySelector(s);
const daten = lade();
let marken = [];          // aus dem PDF gelesene Marken
let fertigesPdf = null;   // File für Teilen
let bearbeiteId = null;   // falls ein Listeneintrag bearbeitet wird

function melde(text, fehler = false) {
  const m = $('#meldung');
  m.textContent = text;
  m.className = 'meldung' + (fehler ? ' fehler' : '');
  m.hidden = false;
  clearTimeout(melde.t);
  melde.t = setTimeout(() => (m.hidden = true), 3500);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- 1. Adresse erfassen ----------
const formular = $('#formular');

function zeigeFormular(adresse, hinweise = []) {
  for (const feld of ['name', 'zusatz', 'strasse', 'plz', 'ort', 'notiz']) formular.elements[feld].value = adresse[feld] || '';
  $('#hinweise').innerHTML = hinweise.map(h => `<li>${esc(h)}</li>`).join('');
  formular.hidden = false;
  formular.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#einfuegen').addEventListener('click', async () => {
  try {
    $('#chat').value = await navigator.clipboard.readText();
    $('#erkennen').click();
  } catch {
    melde('Einfügen nicht erlaubt. Bitte ins Feld tippen und „Einsetzen“ wählen.', true);
  }
});

$('#erkennen').addEventListener('click', () => {
  bearbeiteId = null;
  const a = erkenneAdresse($('#chat').value);
  zeigeFormular(a, a.hinweise);
});

$('#abbrechen').addEventListener('click', () => {
  formular.hidden = true;
  bearbeiteId = null;
});

formular.addEventListener('submit', e => {
  e.preventDefault();
  const f = formular.elements;
  const adresse = {
    name: f.name.value.trim(), zusatz: f.zusatz.value.trim(), strasse: f.strasse.value.trim(),
    plz: f.plz.value.trim(), ort: f.ort.value.trim(), notiz: f.notiz.value.trim(),
  };
  if (!adresseVollstaendig(adresse)) return melde('Bitte Name, Straße, 5-stellige PLZ und Ort ausfüllen.', true);
  if (bearbeiteId) {
    Object.assign(daten.offen.find(x => x.id === bearbeiteId), adresse);
  } else {
    daten.offen.push({ id: neueId(), erstelltAm: Date.now(), ...adresse });
  }
  speichere(daten);
  formular.hidden = true;
  $('#chat').value = '';
  bearbeiteId = null;
  zeichne();
  melde('Zur Liste hinzugefügt.');
});

// ---------- 2. Liste ----------
function zeichneOffen() {
  const ol = $('#offen');
  ol.innerHTML = daten.offen.map((s, i) => `
    <li data-id="${s.id}">
      <div class="adresse"><b>${esc(s.name)}</b><br>${adressZeilen(s).slice(1).map(esc).join('<br>')}
        ${s.notiz ? `<div class="notiz">${esc(s.notiz)}</div>` : ''}</div>
      <div class="aktionen">
        <button data-a="hoch" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">↑</button>
        <button data-a="runter" ${i === daten.offen.length - 1 ? 'disabled' : ''} aria-label="nach unten">↓</button>
        <button data-a="bearbeiten" aria-label="bearbeiten">✎</button>
        <button data-a="loeschen" aria-label="löschen">✕</button>
      </div>
    </li>`).join('');
  $('#anzahl').textContent = daten.offen.length;
  $('#leer').hidden = daten.offen.length > 0;
  const k = $('#kaufhinweis');
  k.hidden = daten.offen.length === 0;
  k.textContent = `Jetzt ${daten.offen.length} × Maxibrief im Post-Shop kaufen und das PDF unten wählen.`;
}

$('#offen').addEventListener('click', e => {
  const knopf = e.target.closest('button');
  if (!knopf) return;
  const id = knopf.closest('li').dataset.id;
  const i = daten.offen.findIndex(x => x.id === id);
  const a = knopf.dataset.a;
  if (a === 'hoch' && i > 0) [daten.offen[i - 1], daten.offen[i]] = [daten.offen[i], daten.offen[i - 1]];
  if (a === 'runter' && i < daten.offen.length - 1) [daten.offen[i + 1], daten.offen[i]] = [daten.offen[i], daten.offen[i + 1]];
  if (a === 'loeschen' && confirm(`${daten.offen[i].name} aus der Liste löschen?`)) daten.offen.splice(i, 1);
  if (a === 'bearbeiten') {
    bearbeiteId = id;
    zeigeFormular(daten.offen[i]);
    return;
  }
  speichere(daten);
  zeichne();
});

// ---------- 3. Marken und Etiketten ----------
function zeichneZuordnung() {
  const n = Math.max(daten.offen.length, marken.length);
  const zeilen = [];
  for (let i = 0; i < n; i++) {
    const s = daten.offen[i];
    const m = marken[i];
    zeilen.push(`<li class="${s && m ? '' : 'fehlt'}">
      <div class="marke">${m ? `<img src="${m.url}" alt="Marke ${i + 1}">` : '<span>keine Marke</span>'}</div>
      <div class="adresse">${s ? `<b>${esc(s.name)}</b><br>${esc(s.plz)} ${esc(s.ort)}` : '<span>keine Adresse</span>'}</div>
    </li>`);
  }
  $('#zuordnung').innerHTML = marken.length ? zeilen.join('') : '';
  const passt = marken.length > 0 && marken.length >= daten.offen.length && daten.offen.length > 0;
  $('#bauen').disabled = !passt;
  if (!marken.length) $('#markenstatus').textContent = '';
  else if (marken.length === daten.offen.length) $('#markenstatus').textContent = `${marken.length} Marken gefunden, passt zur Liste. Bitte Reihenfolge prüfen.`;
  else if (marken.length > daten.offen.length) $('#markenstatus').textContent = `${marken.length} Marken, aber nur ${daten.offen.length} Adressen. Übrige Marken werden nicht verwendet.`;
  else $('#markenstatus').textContent = `Nur ${marken.length} Marken für ${daten.offen.length} Adressen. Werden Marken falsch erkannt, „Eine Marke pro Seite“ probieren.`;
}

async function verarbeitePdf(bytes) {
  $('#markenstatus').textContent = 'Lese Marken …';
  $('#fertig').hidden = true;
  marken.forEach(m => URL.revokeObjectURL(m.url));
  marken = [];
  try {
    const { leseMarken } = await import('./marken.js');
    marken = await leseMarken(bytes, { ganzeSeite: $('#ganzeSeite').checked });
  } catch (err) {
    console.error(err);
    melde('PDF konnte nicht gelesen werden.', true);
  }
  zeichneZuordnung();
}

let letztesPdf = null;
$('#pdf').addEventListener('change', async e => {
  const datei = e.target.files[0];
  if (!datei) return;
  letztesPdf = await datei.arrayBuffer();
  await verarbeitePdf(letztesPdf.slice(0));
});
$('#ganzeSeite').addEventListener('change', () => letztesPdf && verarbeitePdf(letztesPdf.slice(0)));

$('#testmarken').addEventListener('click', async () => {
  if (!daten.offen.length) return melde('Erst mindestens eine Adresse zur Liste hinzufügen.', true);
  letztesPdf = (await baueTestmarken(window.PDFLib, daten.offen.length)).buffer;
  await verarbeitePdf(letztesPdf.slice(0));
  $('#zuordnung').scrollIntoView({ behavior: 'smooth' });
});

$('#bauen').addEventListener('click', async () => {
  $('#bauen').disabled = true;
  try {
    const sendungen = daten.offen.map((adresse, i) => ({ adresse, marke: marken[i] }));
    const { bytes, hinweise } = await baueEtiketten(window.PDFLib, sendungen);
    const name = `etiketten-${new Date().toISOString().slice(0, 10)}.pdf`;
    fertigesPdf = new File([bytes], name, { type: 'application/pdf' });
    const a = $('#oeffnen');
    if (a.href) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(fertigesPdf);
    a.download = name;
    $('#bauhinweise').innerHTML = hinweise.map(h => `<li>${esc(h)}</li>`).join('');
    $('#fertig').hidden = false;
    $('#teilen').hidden = !(navigator.canShare && navigator.canShare({ files: [fertigesPdf] }));
    $('#fertig').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    melde('Etiketten konnten nicht erstellt werden.', true);
  } finally {
    $('#bauen').disabled = false;
  }
});

// Teilen muss direkt im Klick passieren (iPhone-Regel), deshalb ist das PDF schon fertig.
$('#teilen').addEventListener('click', async () => {
  try {
    await navigator.share({ files: [fertigesPdf], title: 'Versandetiketten' });
  } catch (err) {
    if (err.name !== 'AbortError') melde('Teilen hat nicht geklappt. „PDF öffnen“ nutzen.', true);
  }
});

$('#verschickt').addEventListener('click', () => {
  const n = Math.min(daten.offen.length, marken.length);
  if (!confirm(`${n} Sendungen als verschickt markieren?`)) return;
  const jetzt = Date.now();
  const raus = daten.offen.splice(0, n).map(s => ({ ...s, verschicktAm: jetzt }));
  daten.verschickt.unshift(...raus);
  speichere(daten);
  marken.forEach(m => URL.revokeObjectURL(m.url));
  marken = [];
  letztesPdf = null;
  $('#pdf').value = '';
  $('#fertig').hidden = true;
  zeichne();
  melde(`${n} Sendungen in die Versandliste verschoben.`);
});

// ---------- Versandliste ----------
function zeichneHistorie() {
  const fmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });
  $('#historie').innerHTML = daten.verschickt.map(s => `
    <li><span class="datum">${fmt.format(s.verschicktAm)}</span>
      <span><b>${esc(s.name)}</b>, ${esc(s.plz)} ${esc(s.ort)}${s.notiz ? ` · ${esc(s.notiz)}` : ''}</span></li>`).join('')
    || '<li class="leise">Noch nichts verschickt.</li>';
}

function zeichne() {
  zeichneOffen();
  zeichneZuordnung();
  zeichneHistorie();
}

zeichne();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
