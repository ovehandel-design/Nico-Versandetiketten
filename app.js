import { erkenneAdresse, adresseVollstaendig } from './parser.js?v=3';
import { lade, speichere, neueId } from './speicher.js?v=3';
import { baueEtiketten, baueTestmarken, adressZeilen } from './etikett.js?v=3';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const daten = lade();
let marken = [];          // aus dem PDF gelesene Marken
let fertigesPdf = null;   // File für Teilen
let bearbeiteId = null;   // falls ein Listeneintrag bearbeitet wird
let letztesPdf = null;
let ansicht = 'erfassen';

// Im Probelauf arbeitet die App nur mit Test-Einträgen, echte bleiben unberührt.
const aktiveListe = () => daten.offen.filter(s => Boolean(s.test) === Boolean(daten.probe));

// ---------- Texte ----------
const SEITEN = {
  erfassen: { titel: 'Adresse erfassen', unter: 'Käufer-Nachricht einfügen' },
  liste: { titel: 'Zu verschicken', unter: 'Gesammelte Adressen' },
  drucken: { titel: 'Marken & Drucken', unter: 'Kaufen, laden, drucken' },
  mehr: { titel: 'Mehr', unter: 'Anleitung, Probelauf, Versandliste' },
};

const HILFE = {
  erfassen: ['Adresse erfassen', `
    <ol>
      <li>In Kleinanzeigen die Nachricht mit der Adresse <b>lange drücken → Kopieren</b>.</li>
      <li>Hier auf <b>📋 Einfügen</b> tippen. Die Adresse wird sofort erkannt.</li>
      <li>Felder prüfen. Gelbe Hinweise zeigen, wo die App unsicher ist.</li>
      <li><b>Zur Liste</b> tippen. Fertig für diese Sendung.</li>
    </ol>
    <p class="leise">Klappt das Einfügen nicht, ins Textfeld tippen, „Einsetzen“ wählen und „Adresse erkennen“ drücken.</p>`],
  liste: ['Liste', `
    <p>Hier sammeln sich alle Adressen, bis du abends die Marken kaufst.</p>
    <ul>
      <li><b>↑ ↓</b> ändern die Reihenfolge. In dieser Reihenfolge werden später die Marken zugeordnet.</li>
      <li><b>✎</b> bearbeitet, <b>✕</b> löscht einen Eintrag.</li>
    </ul>`],
  drucken: ['Marken & Drucken', `
    <ol>
      <li><b>A:</b> Im Post-Shop so viele Maxibrief-Marken kaufen, wie Adressen in der Liste sind. PDF in „Dateien“ sichern.</li>
      <li><b>B:</b> Das PDF hier wählen. Die App schneidet jede Marke aus und ordnet sie der Reihe nach zu. Kurz kontrollieren.</li>
      <li><b>C:</b> „Etiketten erstellen“, dann „An Phomemo senden“ und in der Phomemo-App drucken.</li>
      <li>Zum Schluss abhaken. Die Sendungen wandern in die Versandliste.</li>
    </ol>`],
  mehr: ['Mehr', `
    <p><b>Anleitung</b> zeigt die Kurzeinführung vom ersten Start.</p>
    <p><b>Probelauf</b> spielt alles mit erfundenen Adressen und ungültigen Testmarken durch. Deine echte Liste bleibt dabei unberührt.</p>
    <p><b>Versandliste</b> zeigt, was in den letzten 30 Tagen verschickt wurde.</p>`],
};

const FOLIEN = [
  ['📦', 'Willkommen!', 'Die App macht aus Kleinanzeigen-Adressen fertige Etiketten für Maxibriefe. Kein Abtippen mehr.'],
  ['✍️', '1. Adresse einfügen', 'Käufer-Nachricht in Kleinanzeigen kopieren und hier einfügen. Die App erkennt Name und Adresse, du prüfst kurz.'],
  ['📋', '2. Über den Tag sammeln', 'Alle Adressen landen in der Liste. Abends kümmerst du dich um alle auf einmal.'],
  ['🛒', '3. Marken kaufen', 'Im Post-Shop so viele Maxibrief-Marken kaufen, wie Adressen in der Liste sind. Das PDF in „Dateien“ sichern und in der App wählen.'],
  ['🖨️', '4. Drucken', 'Die App baut 4×6-Etiketten mit Marke und Adresse. Mit „An Phomemo senden“ gehen sie an den Drucker.'],
  ['🧪', 'Erst mal ausprobieren?', 'Der Probelauf spielt alles mit Beispieladressen und Testmarken durch. Kostet nichts, ändert nichts.'],
];

// ---------- Hilfsfunktionen ----------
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

function gehe(ziel) {
  ansicht = ziel;
  $$('.ansicht').forEach(s => (s.hidden = s.dataset.ansicht !== ziel));
  $$('.leiste button').forEach(b => b.classList.toggle('aktiv', b.dataset.gehe === ziel));
  $('#titel').textContent = SEITEN[ziel].titel;
  $('#untertitel').textContent = SEITEN[ziel].unter;
  window.scrollTo({ top: 0 });
}

document.addEventListener('click', e => {
  const z = e.target.closest('[data-gehe]');
  if (z) gehe(z.dataset.gehe);
});

// ---------- Hilfe ----------
$('#hilfeKnopf').addEventListener('click', () => {
  const [titel, text] = HILFE[ansicht];
  $('#hilfeTitel').textContent = titel;
  $('#hilfeText').innerHTML = text;
  $('#hilfe').hidden = false;
});
$('#hilfeZu').addEventListener('click', () => ($('#hilfe').hidden = true));
$('#hilfe').addEventListener('click', e => { if (e.target.id === 'hilfe') $('#hilfe').hidden = true; });

// ---------- Anleitung ----------
let folie = 0;
function zeigeFolie() {
  const [ico, titel, text] = FOLIEN[folie];
  $('#folie').innerHTML = `<div class="folie-ico">${ico}</div><h2>${titel}</h2><p>${text}</p>`;
  $('#punkte').innerHTML = FOLIEN.map((_, i) => `<span class="${i === folie ? 'an' : ''}"></span>`).join('');
  $('#folieZurueck').style.visibility = folie === 0 ? 'hidden' : 'visible';
  $('#folieWeiter').textContent = folie === FOLIEN.length - 1 ? 'Probelauf starten' : 'Weiter';
  $('#anleitungZu').textContent = folie === FOLIEN.length - 1 ? 'Ohne Probelauf loslegen' : 'Überspringen';
}
function oeffneAnleitung() { folie = 0; zeigeFolie(); $('#anleitung').hidden = false; }
function schliesseAnleitung() {
  $('#anleitung').hidden = true;
  daten.anleitungGesehen = true;
  speichere(daten);
}
$('#anleitungOeffnen').addEventListener('click', oeffneAnleitung);
$('#anleitungZu').addEventListener('click', schliesseAnleitung);
$('#folieZurueck').addEventListener('click', () => { if (folie > 0) { folie--; zeigeFolie(); } });
$('#folieWeiter').addEventListener('click', () => {
  if (folie < FOLIEN.length - 1) { folie++; zeigeFolie(); return; }
  schliesseAnleitung();
  starteProbelauf();
});

// ---------- Probelauf ----------
const BEISPIELE = [
  'Hallo, super, dann nehme ich es! Meine Adresse:\nErika Mustermann\nHeidestraße 17\n51147 Köln\nLG',
  'Max Beispiel, Am Markt 3a, 80331 München',
  'Hi! Bitte an:\nLena Probe\nc/o Schmidt\nLindenweg 8\n20095 Hamburg\nDanke!',
];

async function starteProbelauf() {
  daten.offen = daten.offen.filter(s => !s.test);
  daten.probe = true;
  BEISPIELE.forEach((text, i) => {
    const a = erkenneAdresse(text);
    daten.offen.push({ id: neueId(), erstelltAm: Date.now(), test: true, notiz: `Testartikel ${i + 1}`, ...a });
  });
  speichere(daten);
  marken = []; letztesPdf = null; fertigesPdf = null;
  $('#fertig').hidden = true;
  zeichne();
  // Schritt 1 zeigen: so sieht eine eingefügte Nachricht aus
  gehe('erfassen');
  $('#chat').value = BEISPIELE[0];
  const a = erkenneAdresse(BEISPIELE[0]);
  zeigeFormular(a, ['Probelauf: So sieht eine erkannte Adresse aus. Die 3 Beispieladressen sind schon in der Liste.']);
  $('#speichern').textContent = 'Weiter zur Liste';
  $('#speichern').dataset.probe = '1';
}

async function ladeTestmarken() {
  letztesPdf = (await baueTestmarken(window.PDFLib, aktiveListe().length)).buffer;
  await verarbeitePdf(letztesPdf.slice(0));
}

function beendeProbelauf(still = false) {
  daten.offen = daten.offen.filter(s => !s.test);
  daten.probe = false;
  speichere(daten);
  marken.forEach(m => URL.revokeObjectURL(m.url));
  marken = []; letztesPdf = null; fertigesPdf = null;
  $('#pdf').value = '';
  $('#fertig').hidden = true;
  $('#formular').hidden = true;
  $('#chat').value = '';
  zeichne();
  if (!still) { gehe('erfassen'); melde('Probelauf beendet. Deine echte Liste ist unverändert.'); }
}
$('#probeStart').addEventListener('click', starteProbelauf);
$('#probeEnde').addEventListener('click', () => beendeProbelauf());

// ---------- Erfassen ----------
const formular = $('#formular');

function zeigeFormular(adresse, hinweise = []) {
  for (const feld of ['name', 'zusatz', 'strasse', 'plz', 'ort', 'notiz']) formular.elements[feld].value = adresse[feld] || '';
  $('#hinweise').innerHTML = hinweise.map(h => `<li>${esc(h)}</li>`).join('');
  $('#speichern').textContent = bearbeiteId ? 'Speichern' : 'Zur Liste';
  delete $('#speichern').dataset.probe;
  formular.hidden = false;
  formular.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#einfuegen').addEventListener('click', async () => {
  try {
    $('#chat').value = await navigator.clipboard.readText();
    bearbeiteId = null;
    const a = erkenneAdresse($('#chat').value);
    zeigeFormular(a, a.hinweise);
  } catch {
    melde('Einfügen nicht erlaubt. Ins Feld tippen und „Einsetzen“ wählen.', true);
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
  $('#chat').value = '';
});

formular.addEventListener('submit', e => {
  e.preventDefault();
  if ($('#speichern').dataset.probe) {
    // Probelauf: Adressen sind schon in der Liste
    formular.hidden = true;
    $('#chat').value = '';
    gehe('liste');
    melde('Probelauf: 3 Beispieladressen in der Liste. Weiter mit „Drucken“.');
    return;
  }
  const f = formular.elements;
  const adresse = {
    name: f.name.value.trim(), zusatz: f.zusatz.value.trim(), strasse: f.strasse.value.trim(),
    plz: f.plz.value.trim(), ort: f.ort.value.trim(), notiz: f.notiz.value.trim(),
  };
  if (!adresseVollstaendig(adresse)) return melde('Bitte Name, Straße, 5-stellige PLZ und Ort ausfüllen.', true);
  if (bearbeiteId) {
    Object.assign(daten.offen.find(x => x.id === bearbeiteId), adresse);
    melde('Gespeichert.');
    gehe('liste');
  } else {
    daten.offen.push({ id: neueId(), erstelltAm: Date.now(), test: daten.probe || undefined, ...adresse });
    melde(`Zur Liste hinzugefügt (${aktiveListe().length}).`);
  }
  speichere(daten);
  formular.hidden = true;
  $('#chat').value = '';
  bearbeiteId = null;
  zeichne();
});

// ---------- Liste ----------
function zeichneOffen() {
  const liste = aktiveListe();
  $('#offen').innerHTML = liste.map((s, i) => `
    <li data-id="${s.id}">
      <div class="adresse"><b>${esc(s.name)}</b>${s.test ? ' <span class="test">TEST</span>' : ''}<br>${adressZeilen(s).slice(1).map(esc).join('<br>')}
        ${s.notiz ? `<div class="notiz">${esc(s.notiz)}</div>` : ''}</div>
      <div class="aktionen">
        <button data-a="hoch" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">↑</button>
        <button data-a="runter" ${i === liste.length - 1 ? 'disabled' : ''} aria-label="nach unten">↓</button>
        <button data-a="bearbeiten" aria-label="bearbeiten">✎</button>
        <button data-a="loeschen" aria-label="löschen">✕</button>
      </div>
    </li>`).join('');
  $('#leer').hidden = liste.length > 0;
  $('#zumDrucken').hidden = liste.length === 0;
  $('#badge').textContent = liste.length;
  $('#badge').hidden = liste.length === 0;
  $('#kaufText').innerHTML = liste.length
    ? (daten.probe
      ? `Im Probelauf wird nichts gekauft. Tippe unten bei B auf <b>Testmarken laden</b>.`
      : `Kaufe jetzt <b>${liste.length} × Maxibrief</b> im Post-Shop.`)
    : 'Noch keine Adressen in der Liste.';
}

$('#offen').addEventListener('click', e => {
  const knopf = e.target.closest('button');
  if (!knopf) return;
  const id = knopf.closest('li').dataset.id;
  const liste = aktiveListe();
  const i = liste.findIndex(x => x.id === id);
  const a = knopf.dataset.a;
  const tausche = (x, y) => {
    const ix = daten.offen.indexOf(x), iy = daten.offen.indexOf(y);
    [daten.offen[ix], daten.offen[iy]] = [daten.offen[iy], daten.offen[ix]];
  };
  if (a === 'hoch' && i > 0) tausche(liste[i], liste[i - 1]);
  if (a === 'runter' && i < liste.length - 1) tausche(liste[i], liste[i + 1]);
  if (a === 'loeschen' && confirm(`${liste[i].name} aus der Liste löschen?`)) daten.offen.splice(daten.offen.indexOf(liste[i]), 1);
  if (a === 'bearbeiten') {
    bearbeiteId = id;
    gehe('erfassen');
    zeigeFormular(liste[i]);
    return;
  }
  speichere(daten);
  zeichne();
});

// ---------- Drucken ----------
function zeichneZuordnung() {
  const liste = aktiveListe();
  const n = Math.max(liste.length, marken.length);
  const zeilen = [];
  for (let i = 0; i < n; i++) {
    const s = liste[i];
    const m = marken[i];
    zeilen.push(`<li class="${s && m ? '' : 'fehlt'}">
      <span class="pos">${i + 1}</span>
      <div class="marke">${m ? `<img src="${m.url}" alt="Marke ${i + 1}">` : '<span>keine Marke</span>'}</div>
      <div class="adresse">${s ? `<b>${esc(s.name)}</b><br>${esc(s.plz)} ${esc(s.ort)}` : '<span>keine Adresse</span>'}</div>
    </li>`);
  }
  $('#zuordnung').innerHTML = marken.length ? zeilen.join('') : '';
  const passt = marken.length > 0 && marken.length >= liste.length && liste.length > 0;
  $('#bauen').disabled = !passt;
  const st = $('#markenstatus');
  st.className = 'status';
  if (!marken.length) st.textContent = '';
  else if (marken.length === liste.length) { st.textContent = `✓ ${marken.length} Marken passen zu ${liste.length} Adressen. Reihenfolge kurz prüfen.`; st.classList.add('gut'); }
  else if (marken.length > liste.length) { st.textContent = `${marken.length} Marken, aber nur ${liste.length} Adressen. Übrige Marken werden nicht verwendet.`; st.classList.add('warn'); }
  else { st.textContent = `Nur ${marken.length} Marken für ${liste.length} Adressen. Falsch zerschnitten? Haken unten setzen.`; st.classList.add('warn'); }

  // Probelauf: Datei-Knopf wird zu "Testmarken laden"
  $('#schrittPdf .datei span').textContent = daten.probe ? '🧪 Testmarken laden' : '📄 PDF aus „Dateien“ wählen';
  $('#pdf').hidden = daten.probe;
}

async function verarbeitePdf(bytes) {
  const st = $('#markenstatus');
  st.className = 'status';
  st.textContent = 'Lese Marken …';
  $('#fertig').hidden = true;
  marken.forEach(m => URL.revokeObjectURL(m.url));
  marken = [];
  try {
    const { leseMarken } = await import('./marken.js?v=3');
    marken = await leseMarken(bytes, { ganzeSeite: $('#ganzeSeite').checked });
  } catch (err) {
    console.error(err);
    melde('PDF konnte nicht gelesen werden.', true);
  }
  zeichneZuordnung();
}

$('#pdf').addEventListener('change', async e => {
  const datei = e.target.files[0];
  if (!datei) return;
  letztesPdf = await datei.arrayBuffer();
  await verarbeitePdf(letztesPdf.slice(0));
});
$('#schrittPdf .datei').addEventListener('click', e => {
  if (!daten.probe) return;
  e.preventDefault();
  if (!aktiveListe().length) return melde('Keine Testadressen in der Liste.', true);
  ladeTestmarken();
});
$('#ganzeSeite').addEventListener('change', () => letztesPdf && verarbeitePdf(letztesPdf.slice(0)));

$('#bauen').addEventListener('click', async () => {
  $('#bauen').disabled = true;
  try {
    const sendungen = aktiveListe().map((adresse, i) => ({ adresse, marke: marken[i] }));
    const { bytes, hinweise } = await baueEtiketten(window.PDFLib, sendungen);
    const name = `${daten.probe ? 'probe-' : ''}etiketten-${new Date().toISOString().slice(0, 10)}.pdf`;
    fertigesPdf = new File([bytes], name, { type: 'application/pdf' });
    const a = $('#oeffnen');
    if (a.href) URL.revokeObjectURL(a.href);
    a.href = URL.createObjectURL(fertigesPdf);
    a.download = name;
    $('#bauhinweise').innerHTML = hinweise.map(h => `<li>${esc(h)}</li>`).join('');
    $('#fertig').hidden = false;
    $('#teilen').hidden = !(navigator.canShare && navigator.canShare({ files: [fertigesPdf] }));
    $('#fertig').scrollIntoView({ behavior: 'smooth' });
    melde(`${sendungen.length} Etiketten erstellt.`);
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
    if (err.name !== 'AbortError') melde('Teilen hat nicht geklappt. „PDF ansehen“ nutzen.', true);
  }
});

$('#verschickt').addEventListener('click', () => {
  const liste = aktiveListe();
  const n = Math.min(liste.length, marken.length);
  if (daten.probe) {
    beendeProbelauf(true);
    gehe('erfassen');
    melde('🎉 Probelauf geschafft! So läuft es auch in echt. Testdaten sind gelöscht.');
    return;
  }
  if (!confirm(`${n} Sendungen als verschickt abhaken?`)) return;
  const jetzt = Date.now();
  const raus = liste.slice(0, n);
  daten.offen = daten.offen.filter(s => !raus.includes(s));
  daten.verschickt.unshift(...raus.map(s => ({ ...s, verschicktAm: jetzt })));
  speichere(daten);
  marken.forEach(m => URL.revokeObjectURL(m.url));
  marken = []; letztesPdf = null;
  $('#pdf').value = '';
  $('#fertig').hidden = true;
  zeichne();
  gehe('erfassen');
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
  $('#probeBanner').hidden = !daten.probe;
  zeichneOffen();
  zeichneZuordnung();
  zeichneHistorie();
}

zeichne();

// ---------- Startbildschirm ----------
// Läuft nur einmal pro App-Start: Ein Neuladen in derselben Sitzung (z. B. nach einem Update) zeigt ihn nicht noch einmal.
function nachStart() { if (!daten.anleitungGesehen) oeffneAnleitung(); }
(function startbildschirm() {
  const sp = $('#splash');
  if (document.documentElement.classList.contains('ohne-splash')) { sp.remove(); nachStart(); return; }
  try { sessionStorage.setItem('ve-splash', '1'); } catch {}
  let fertig = false;
  const weg = () => {
    if (fertig) return;
    fertig = true;
    sp.classList.add('raus');
    setTimeout(() => { sp.remove(); nachStart(); }, 400);
  };
  sp.addEventListener('click', weg);
  setTimeout(weg, 2200);
})();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
