# Versandetiketten

Kleine Web-App fürs iPhone: Käufer-Adresse aus dem Kleinanzeigen-Chat einfügen, Internetmarken-PDF aus dem Post-Shop laden, fertige 4x6-Zoll-Etiketten (Marke + Empfänger) an die Phomemo-App schicken.

**Version 1, Halbautomatik:** Die Marke wird weiterhin selbst im Post-Shop gekauft. Ohne Gewerbe gibt es keine Schnittstelle der Post zum automatischen Kauf.

## Bedienung
Menü unten: Erfassen, Liste, Drucken, Mehr. Das „?“ oben rechts erklärt die jeweilige Seite. Beim ersten Start kommen Startbildschirm und Kurzanleitung, unter „Mehr“ gibt es einen Probelauf mit Beispieladressen und Testmarken (echte Liste bleibt unberührt).

## Ablauf
1. Chat-Nachricht einfügen → „Adresse erkennen“ → prüfen → „Zur Liste“.
2. So viele Maxibrief-Marken kaufen, wie in der Liste stehen, PDF in „Dateien“ sichern.
3. PDF wählen. Die App schneidet jede Marke aus und ordnet sie der Reihe nach zu.
4. „Etiketten erstellen“ → „An Phomemo-App senden“ → drucken → „als verschickt markieren“.

Alle Daten bleiben im Speicher des Handys (localStorage). Die Versandliste löscht Einträge nach 30 Tagen.

## Technik
- Reines HTML/JS, kein Build, kein Server. Läuft auf GitHub Pages.
- `parser.js` Adresserkennung (feste Regeln), `blobs.js` findet Marken auf einer PDF-Seite, `marken.js` rendert das PDF (pdf.js), `etikett.js` baut das 4x6-PDF (pdf-lib), `speicher.js` lokale Daten.
- Bibliotheken liegen in `vendor/` (pdf.js 4.10.38, Apache-2.0; pdf-lib 1.17.1, MIT).
- Tests: `npm test` (Node 20+).

## Offen
- Mit einem echten Internetmarken-PDF testen (Markenerkennung und Größe).
- Versandliste mit Sendungsnummer.
- Später mit Gewerbe: Kauf über Portokasse / Internetmarke-API, dann Claude als Bedienung.
