# Aurora OS – Entwicklungsplan (iPad Pro M4)

Analyse nach Commit `aee5b24`, Umsetzung bis zum Ende dieses Meilensteins. Legende: ✅ erledigt · 🟡 teilweise · ⬜ offen

## Abgleich der 50 Anforderungen (Stand nach Umsetzung)

| # | Anforderung | Status | Umsetzung |
|---|---|---|---|
| 1–2 | Nur iPad, Ziel iPad Pro M4 | ✅ | Getestet mit iPad Pro 13″ M4 (1032 × 1376 pt, Retina, Touch, iPad-Safari-Kennung) |
| 3 | Keine PC-Version | ✅ | Maus-Dock-Vergrößerung, F4/Strg-Kürzel, PC-Texte entfernt |
| 4 | Keine Smartphone-Version | ✅ | Nur Split-View-Layout für schmale iPad-Fenster (Entscheidung A) |
| 5 | Simuliertes OS | ✅ | |
| 6–10 | Design | ✅ | macOS-Fenster, Glas, Exposé, Island im Liquid-Glass-Stil |
| 11 | Touch für alles | ✅ | Tippen öffnet, Langdruck = Kontextmenü, Griffe & Trefferflächen ≥ 28 px |
| 12 | Wischgesten | ✅ | Ränder oben links/Mitte/rechts, unten = Home, Island ziehen |
| 13 | Externe Tastatur | ✅ | ⌥-Kürzel, ⌘ halten = Übersicht (`os/shortcuts.ts`) |
| 14–15 | Große Bedienelemente | ✅ | Buttons 34–38 px, Schalter 50 × 30, Menüeinträge 40 px |
| 16–20 | Homescreen, Dock, Menüleiste, Launchpad, Finder | ✅ | Dock mit „Zuletzt verwendet“ |
| 21–25 | Dynamic Island | ✅ | Island 2.0, Browser-Ladeaktivität |
| 26–30 | Apps | ✅ | Navigator ist jetzt ein echter iframe-Browser (Entscheidung B) |
| 31–35 | Desktop Quest | ✅ | |
| 36–40 | Technik | ✅ | |
| 41 | Eigener Vollbildmodus | ✅ | App-Vollbild pro Fenster (⌥F, grüner Knopf lange drücken) |
| 42 | Fullscreen API | ✅ | Menüleiste, Island, Einstellungen; Home-Bildschirm-Anleitung als Alternative |
| 43 | Safe Areas | ✅ | |
| 44–45 | Hoch-/Querformat | ✅ | Fenster werden nach Drehung eingepasst (getestet hoch → quer → hoch) |
| 46 | Test auf dem iPad | ✅ | Siehe Testprotokoll |
| 47–50 | Qualität | ✅ | Commits pro Meilenstein |

## Testprotokoll (iPad Pro 13″ M4, Chromium-Emulation)

Bestanden: Tippen öffnet Symbol · Langdruck-Kontextmenü · Wischen oben rechts/links · Wischen unten = Home · ⌥E Exposé + Auswahl · ⌘ halten · ⌥F App-Vollbild · Island herunterziehen · echte Website (nodejs.org) im Navigator · gesperrte Website (Google) mit Erklärung · YouTube → Embed-Player · 3 Tabs · Suche · Verlauf · Fenster & Tabs nach Neuladen wiederhergestellt · Drehung · Start ohne IndexedDB.

Grenzen der Testumgebung: Chromium feuert bei Langdruck ein natives `contextmenu` und bricht dabei die Touch-Sequenz ab; die danach folgende emulierte Geste kann dadurch ausbleiben. iPad Safari feuert dieses Ereignis nicht. Externe Hosts außer einer Freigabeliste sind in der Testumgebung gesperrt (z. B. DuckDuckGo, YouTube) – auf dem iPad gilt das nicht.

## Wichtige Entscheidungen

**A – Split View statt Smartphone.** Smartphone-Layouts sind entfernt. Weil iPadOS Safari in Split View / Slide Over auf ~320–700 px verkleinern kann, bleibt ein kompaktes Einspalten-Layout ausschließlich für diesen iPad-Fall erhalten (`useSplitView`).

**B – Grenzen eines echten Browsers in einer Web-App.** Eine Web-App kann fremde Websites nur per `<iframe>` anzeigen. Viele Websites (z. B. Google, YouTube, Banken) verbieten das per `X-Frame-Options` bzw. CSP `frame-ancestors`. Der Browser erkennt solche Sperren nicht zuverlässig (Cross-Origin-Inhalte sind für die App unlesbar). Deshalb gibt es bei jeder externen Seite sichtbar „In Safari öffnen“. Verstößt die Umgebung selbst gegen eine CSP-Regel (z. B. in eingebetteten Vorschauen, die `frame-src` einschränken), wird das über `securitypolicyviolation` erkannt und als Fehlerseite gezeigt. Downloads aus fremden Seiten können aus demselben Grund nicht abgefangen werden; das Download-Center bleibt für Aurora-eigene Dateien.

**C – Kontextmenüs per langem Drücken.** iPad Safari löst bei langem Drücken kein `contextmenu`-Ereignis aus. Eine zentrale Geste erzeugt es nach 550 ms selbst; dadurch funktionieren alle vorhandenen Kontextmenüs ohne Einzelanpassung.

**D – Tastaturkürzel.** iPadOS reserviert u. a. ⌘Leertaste (Spotlight), ⌘Tab und viele Safari-Kürzel (⌘L, ⌘W, ⌘T). Aurora OS nutzt daher ⌥-Kombinationen, die Safari an die Seite weitergibt.

**E – Vollbild.** iPad Safari unterstützt die Fullscreen API für Elemente. Wo sie fehlt oder gesperrt ist, erklärt das System den Weg „Teilen → Zum Home-Bildschirm“ (Manifest mit `display: fullscreen`). Zusätzlich gibt es einen eigenen App-Vollbildmodus, der Menüleiste und Dock ausblendet.

**F – Face ID.** Gesichtserkennung läuft vollständig lokal (`@vladmandic/face-api`, MIT). Gespeichert wird nur ein Merkmalsvektor aus 128 Zahlen, kein Foto. Face ID setzt einen PIN voraus und ist ein Komfort-Entsperren, kein Sicherheitsmerkmal wie das echte Face ID (ein Foto kann es täuschen). In der Claude-Ansicht ist die Kamera gesperrt; dort bleibt der PIN.

**G – Sprach-KI „Aurora“ in der Dynamic Island.** Gestartet wird sie mit langem Drücken der Island und Loslassen, mit „Aurora fragen“ oder mit ⌥A. Das Loslassen gilt als Nutzergeste, die das Mikrofon braucht. Weil die Island beim Morphen ihren Inhalt austauscht, hängt der Loslassen-Handler direkt am berührten Element.
- Zugang zu Claude:
  1. In Claude geöffnet nutzt Aurora die Plattform-Funktion `sample`. Das läuft über das Claude-Konto der Person, die Aurora OS öffnet; beim ersten Mal fragt Claude um Erlaubnis.
  2. Selbst gehostet läuft sie mit dem eigenen API-Schlüssel über das offizielle SDK, Modell `claude-opus-5-5` mit Streaming. Serverseitige Fallbacks bei Ablehnung sind aktiviert (`fallbacks: "default"`); Effort ist „low“ (schnell) bzw. „medium“ (gründlich). Der Schlüssel liegt AES-GCM-verschlüsselt mit einem nicht exportierbaren WebCrypto-Schlüssel vor, auf Wunsch auch nur im Arbeitsspeicher.
- Werkzeuge: Aurora bedient das System über 9 echte Funktionen: Status, App öffnen, Timer, Notiz, Erinnerung, Termin, Musik, Systemeinstellung, Dateisuche. Eingaben werden vor der Ausführung geprüft.
- Sprache: Eingabe über das Diktat der Claude-Ansicht oder die Spracherkennung des Browsers (de-DE), sonst per Tastatur. Ausgabe über die Claude-Stimme oder `speechSynthesis`.
- Gespräche werden nicht gespeichert.

Testprotokoll KI (29/29 bestanden):
- Langdruck, Zuhören und Timer per Sprache (wirklich gestartet, vorgelesen)
- getippte Folgefrage mit Systemstatus und mitgeschicktem Verlauf
- Dunkelmodus per Sprache, ⌥A, „Aurora fragen“, Schließen per Tippen daneben
- Einstellungsseite
- Selbst-Hosting gegen eine nachgebildete API: Notiz wirklich angelegt; Werkzeug-Ergebnis zurückgeschickt; Anfrage mit Modell, Fallbacks, Effort und Caching geprüft; Schlüssel nicht im Klartext gespeichert

**H – Neue Apps und ihre Datenquellen.**
- *Wetter* nutzt Open-Meteo: kostenlos, ohne Konto und API-Schlüssel, übertragen werden nur die Koordinaten. Die Ortssuche läuft über Open-Meteo-Geocoding.
- *Karten* zeigt OpenStreetMap-Kacheln über Leaflet (BSD-2). Gesucht wird über Nominatim, aber nur auf ausdrückliche Suche, wie es dessen Nutzungsrichtlinie verlangt.
- Ohne Internet (z. B. in der claude.ai-Ansicht) zeigt Wetter deutlich gekennzeichnete Demo-Daten, Karten zeigt einen Hinweis.
- *Nachrichten* versendet nichts selbst, denn eine Web-App kann keine SMS schicken. Nachrichten an Kontakte bleiben lokal und lassen sich per `sms:`/`mailto:` an die Nachrichten- oder Mail-App des iPads übergeben. Der Chat mit Aurora ist echt.
- *Kontakte* bleiben nur auf dem Gerät.

**I – Dateien mit dem Finger ziehen.** Datei kurz halten, dann ziehen. Ein Ziehen ohne Halten bleibt normales Scrollen, Halten ohne Bewegen öffnet weiterhin das Kontextmenü.
- Die Haltezeit wird an den Zeitstempeln der Touch-Ereignisse gemessen, nicht mit einem Timer. Auf einer beschäftigten Seite liefert der Browser Bewegungen sonst vor dem Timer aus.
- Mögliche Ziele: Ordner, Papierkorb, Schreibtisch, App-Fenster und Dock-Symbole. Die App entscheidet, was passiert: Notizen fügt Text ein, Fotos und Zeichnen öffnen Bilder, TextEdit öffnet Text, Nachrichten hängt die Datei an.

**J – Fenstergruppen.** Die Gruppen sind wie bei Stage Manager aufgebaut, aber auf der vorhandenen Fensterverwaltung: Wartende Gruppen sind minimierte Fenster.
- Eine neu geöffnete App bildet eine eigene Gruppe.
- Wird ein Fenster über Dock, Exposé oder Aurora zurückgeholt, wechselt die Ansicht zu seiner Gruppe.

**K – Apple Pencil.**
- Strichstärke: Der Druck bestimmt sie über eine weiche Kurve; beim Textmarker verbreitert zusätzlich die Neigung (`altitudeAngle`) den Strich.
- Genauigkeit und Glätte: `getCoalescedEvents` liefert alle Messpunkte des Stifts, die Striche werden mit quadratischen Kurven geglättet.
- Handballenerkennung: Während der Stift zeichnet, werden andere Berührungen ignoriert. Nach dem ersten Stiftstrich schaltet sich „Nur Stift“ ein und lässt sich jederzeit wieder ausschalten.

**L – Fehlerbehebung beim Langdruck.** Nach einem langen Drücken unterdrückte das System den nächsten Klick, damit nicht zusätzlich etwas geöffnet wird. Folgte kein Klick, etwa weil der Finger gezogen wurde, blieb die Sperre bestehen und schluckte den nächsten Tipp an anderer Stelle. Jetzt beginnt jede Berührung mit aufgehobener Sperre.

**M – Internetsuche für Aurora.** Selbst gehostet mit eigenem Schlüssel nutzt Aurora die Websuche der Anthropic-API (`web_search_20260318`, höchstens 3 Suchen pro Frage, etwa 1 Cent pro Suche, abschaltbar). Pausiert der Server eine lange Suche (`pause_turn`), wird sie automatisch fortgesetzt. In der claude.ai-Ansicht darf die Seite nicht ins Internet; Aurora sagt dann ehrlich, dass ihr Wissen veraltet sein kann.

**N – Hosting auf GitHub Pages.** Ein GitHub-Actions-Workflow baut die App bei jedem Push auf `main` und veröffentlicht sie. Einmalig muss im Repository „Settings → Pages → Source: GitHub Actions“ gewählt werden.

Testprotokoll Runde 3 (iPad Pro 13″ M4, Chromium-Emulation): 24/24 Prüfungen, dreimal hintereinander.
- *Wetter:* echte Daten aus der nachgebildeten Open-Meteo-API, Ort suchen und hinzufügen.
- *Kontakte:* anlegen und speichern.
- *Nachrichten:* lokal speichern und SMS-Übergabe anbieten. Aurora im Chat holt echte Wetterdaten und bereitet eine Nachricht an einen Kontakt vor.
- *Karten:* Kacheln, Suche, Ort sichern, Zoomen per Tipp.
- *Finger-Ziehen:* Finder-Datei auf das Notizen-Fenster, mit hervorgehobenem Ziel und ohne Kontextmenü dazwischen.
- *Fenstergruppen:* neue Gruppe, Wechseln, Zusammenführen. Aurora stellt Fenster nebeneinander.
- *Apple Pencil:* fester Druck ergibt etwa die dreifache Linienstärke, „Nur Stift“ schaltet sich ein, der Handballen zeichnet nicht.

Dazu kamen 6/6 Prüfungen zur Internetsuche. Die älteren Reihen (Aurora 25/25, iPad-Gesten, Browser, Drehen) liefen ohne Fehler.

**O – 3D-Entsperr-Animation.** Beim Entsperren springt ein leuchtendes Schloss auf, und zwei Lichtringe laufen nach außen.
- Uhr und Widgets kippen in 3D nach hinten weg, das Hintergrundbild zoomt unscharf auf den Betrachter zu, und ein Glanzstreifen zieht diagonal darüber.
- Danach steigt der Desktop gekippt und unscharf aus der Tiefe auf, mit Federbewegung.
- Ist „Animationen“ ausgeschaltet, wird sofort entsperrt.
- Nach der Animation bleiben keine Transformationen oder Filter zurück; das wurde per Messung geprüft.

Behobener Fehler: Der Tipp, der die Startanimation überspringt, entsperrte ohne PIN gleich mit. Der Sperrbildschirm ignoriert jetzt Tipps in den ersten 600 ms.

**P – Face ID strenger (Sicherheitsfix).**
- Gemessen: Die eingerichtete Person lag bei Abständen von 0,09 bis 0,12, eine fremde bei 0,50 bis 0,55. Einzelne Bilder der fremden Person fielen auf 0,497 und damit unter die alte Grenze von 0,5, die Person kam also vereinzelt durch.
- Jetzt gilt eine Grenze von 0,42, und zwei Kamerabilder hintereinander müssen passen.
- Die Logik liegt in einem gemeinsamen Baustein (`verifyFace`), den Sperrbildschirm und App-Schutz verwenden.
- Danach dreimal geprüft: Die richtige Person wird jedes Mal erkannt, die fremde nie.

**Q – Face-ID-Animation und App-Schutz.**
- *Scanner:* Ein neuer Face-ID-Scanner (`FaceIdHud`) zeigt eine sich drehende 3D-Punktwolke und eine Scan-Linie. Bei Erfolg fliegen die Punkte zu einem Ring zusammen, der sich grün füllt, und ein Häkchen wird gezeichnet. Bei Misserfolg wird die Wolke rot und schüttelt sich.
- *Geschützte Apps:* Jede App lässt sich schützen (Dock-Kontextmenü oder Einstellungen → Benutzerprofil). Geschützte Apps laden ihren Inhalt erst nach Face ID oder PIN und sperren sich wieder, wenn das iPad gesperrt oder das Fenster geschlossen wird.
- *Aurora:* Solange eine geschützte App gesperrt ist, kann Aurora ihre Daten nicht lesen (Notizen, Kontakte, Nachrichten).
- *Ohne PIN:* Ist kein PIN festgelegt, wirkt der Schutz nicht, damit niemand ausgesperrt wird.

**R – 20 weitere Apps.**
- *Passwörter und Tagebuch* speichern AES-GCM-verschlüsselt mit einem nicht exportierbaren Schlüssel (`os/vault.ts`).
- *Kurzbefehle* verketten Aurora-Werkzeuge; Aurora kann sie auch per Sprache starten (`run_shortcut`, damit 19 Werkzeuge).
- *Übersetzer* fragt Claude über dieselbe Anbindung wie Aurora, ohne Werkzeuge.
- *Fokus-Timer* läuft im System weiter, auch bei geschlossenem Fenster: Der zentrale Zeitplaner prüft ihn, die Runde erscheint in der Dynamic Island, und während der Arbeit ist der Fokusmodus „Arbeit“ an.
- *Sprachmemos* nehmen mit `MediaRecorder` auf, *Wasserwaage* nutzt `DeviceOrientation` (mit Erlaubnis-Abfrage auf dem iPad), *Metronom* und *Klavier* laufen über Web Audio (das Metronom plant die Klicks taktgenau voraus).
- *QR-Code* nutzt `qrcode-generator` (MIT-Lizenz).
- *Spiele:* Sudoku-Rätsel haben garantiert genau eine Lösung, und bei Minen ist der erste Tipp immer sicher.

Testprotokoll Runde 4:
- 20 neue Apps: 28/28. Alle öffnen fehlerfrei und haben eine Funktionsprüfung, zusätzlich App-Schutz mit PIN, erneute Sperre und Aurora-Sperre.
- Face ID F1–F5: Einrichten, richtige und fremde Person am Sperrbildschirm, geschützte App per Gesicht geöffnet, fremdes Gesicht abgelehnt mit PIN-Angebot.
- Ältere Reihen ohne Fehlschlag.

**S – Benutzerkonten.**
- *Getrennte Speicherbereiche:* Jedes Konto bekommt einen eigenen Bereich. LocalStorage-Schlüssel erhalten die Vorsilbe `u:<id>:`, und jedes Konto hat seine eigene IndexedDB-Datenbank.
- *Bestehende Daten:* Das erste Konto („main“) nutzt die bisherigen Schlüssel ohne Vorsilbe, deshalb gehören bestehende Daten ohne Umzug zum ersten Konto.
- *Zentrale Zugriffe:* Alle Apps lesen und schreiben über `os/accounts.ts`, es gibt keinen direkten Zugriff auf `localStorage` oder `idb-keyval` mehr.
- *Kontowechsel:* Beim Wechsel lädt die Seite im Speicherbereich des anderen Kontos neu und zeigt direkt dessen Sperrbildschirm.
- *Kontenliste:* Name, Bild und PIN-Hash (gesalzen, PBKDF2) liegen in einer Kontenliste außerhalb der Konten, damit der Sperrbildschirm sie zeigen und prüfen kann.
- *Rollen:* Administratoren legen Konten an, löschen sie und vergeben Rechte; mindestens ein Administrator bleibt immer bestehen.
- *Gast:* Der Gastzugang löscht beim Abmelden alles, was der Gast angelegt hat.
- *Zurücksetzen:* „Alle Daten dieses Kontos entfernen“ betrifft nur das eigene Konto. Administratoren können zusätzlich das ganze iPad zurücksetzen.

**T – Fehlerbehebung PIN festlegen.** „PINs stimmen nicht überein“ erschien auch bei gleicher Eingabe.
- *Ursache:* Alle Dialoge teilten sich einen Verweis auf das Eingabefeld. Das zweite Fenster („PIN bestätigen“) öffnete, während das erste noch ausblendete. Dessen Abbau leerte den gemeinsamen Verweis, sodass die Bestätigung immer leer zurückkam.
- *Lösung:* Jeder Dialog verwaltet jetzt seinen eigenen Inhalt. PIN-Abfragen zeigen eine Zahlentastatur und verdeckte Ziffern.
- *Geprüft* auf emuliertem iPad und iPhone: gleiche PIN wird angenommen, falsche Wiederholung abgelehnt (alter PIN bleibt), Entsperren mit der neuen PIN klappt.

Testprotokoll Runde 5: Konten 12/12 (anlegen, Auswahl am Sperrbildschirm, Wechsel, Datentrennung, Rechte, Gast mit Löschung, Konto löschen samt Daten), PIN 10/10. Ältere Reihen ohne Rückschritt: 28/28, 25/25, 24/24.

**U – Wischgesten für Kontrollzentrum und Mitteilungszentrale.**
- *Öffnen:* Ein Zug oben rechts (Kontrollzentrum) bzw. oben links (Mitteilungszentrale) nach unten zieht das Panel live mit dem Finger mit. Der Startbereich am oberen Rand ist 40 px hoch, damit der Finger ihn sicher trifft.
- *Einrasten:* Beim Loslassen öffnet das Panel ab 35 % Weg oder bei einem schnellen Wisch (über 0,45 px/ms), sonst springt es zurück.
- *Schließen:* Wischen nach oben, bei der Mitteilungszentrale auch nach rechts, wieder mitgezogen. Es schließt unter 70 % oder bei einem schnellen Wisch.
- *Ausnahmen:* Regler und seitliche Bewegungen lösen nichts aus. Nach einem Zug wird kein versehentlicher Tipp ausgelöst, und Safari scrollt währenddessen nicht.
- *Test (13/13):* Mitziehen, Öffnen, Zurückspringen, Schließen, schnelles Wischen, Regler, Antippen, Mitteilungszentrale, Island-Vollansicht unverändert. Schnelles Wischen wird im Test in der Seite mit echten 16-ms-Abständen erzeugt, weil die Browser-Steuerung zu langsam für einen echten Wisch ist.

**V – Face-ID-Demo im System.** Auf Wunsch nutzen Sperrbildschirm und geschützte Apps die Demo-Face-ID, sodass der Scan immer funktioniert.
- *Vorrang:* Ist echtes Face ID eingerichtet und die Kamera verfügbar, wird weiter wirklich erkannt; eine fremde Person bleibt draußen (Face-ID-Tests F3 und F5 bestanden).
- *Sonst:* Ohne Kamera oder Einrichtung, und auch wenn die Kamera beim Scan gesperrt ist, läuft ein simulierter Scan (1,3 s) mit der vollen Animation. Er ist als „(Demo)“ gekennzeichnet und entsperrt.
- *Sperrbildschirm:* Ein Tipp startet den Scan. Bei gesetztem PIN gibt es zusätzlich den Knopf „Mit PIN entsperren“.
- *Sicherheitshinweis:* Bei eingeschalteter Demo schützt der PIN nicht mehr, denn der Demo-Scan lässt jeden durch. Deshalb gibt es in Einstellungen → Benutzerprofil den Schalter „Face-ID-Demo“ (standardmäßig an) mit diesem Hinweis. Ausgeschaltet gilt wieder der PIN.
- *Tests:* Demo 12/12. Ältere Reihen angepasst an den neuen Ablauf (Entsperren dauert jetzt den Scan lang) und bestanden: PIN 10/10, Konten 12/12, 20 Apps 28/28.

**W – Softwareupdate & neue Einstellungen (Version 2.0).**
- *Versionsdaten:* Version, Build-Kennung (Commit plus Zeit) und Build-Datum werden beim Bauen eingebaut und zusätzlich als `version.json` veröffentlicht; der Entwicklungsserver liefert sie ebenfalls.
- *Prüfen:* Aurora OS lädt `version.json` von der eigenen Adresse (ohne Cache) und vergleicht Build und Datum. Ist die Datei nicht erreichbar, etwa in der Claude-Ansicht, steht das ehrlich da.
- *Installieren:* Die neue `index.html` und alle darin genannten Dateien werden heruntergeladen; der Fortschritt ist echt. Danach startet Aurora OS mit `?v=<build>` neu, damit keine alte `index.html` aus dem Zwischenspeicher kommt.
- *Automatik:* Suche nach Updates beim Start und alle 30 Minuten, optional automatische Installation beim Sperren, und eine Mitteilung in der Island.
- *Nach dem Update:* „Was ist neu“ erscheint einmal pro Version.
- *Weitere Bereiche:* „Was ist neu“ mit allen Versionen und Suche sowie ein Update-Verlauf auf dem Gerät.
- *Datensicherung:* Die Daten des Kontos werden als JSON gesichert (Blobs als Data-URL) und lassen sich wiederherstellen. Bewusst nicht enthalten sind Passwörter, Tagebuch und API-Schlüssel (mit gerätegebundenem Schlüssel verschlüsselt) sowie Face ID (biometrisch).
- *Neue Einstellungen:* Abschnitte (Konto, Allgemein, Darstellung, Funktionen), farbige Symbole, Profilkarte und Vorschläge (Update, PIN, Face ID). Die Suche findet einzelne Einstellungen und springt mit Aufleuchten dorthin. Jede Seite hat eine große Kopfzeile mit Erklärung, und der Wechsel zwischen Seiten ist animiert.
- *Tests:* Updates 14/14. Ältere Reihen bestanden: 28/28, 25/25, 10/10, 12/12, 12/12.
