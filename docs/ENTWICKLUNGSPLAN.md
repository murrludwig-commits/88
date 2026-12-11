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
