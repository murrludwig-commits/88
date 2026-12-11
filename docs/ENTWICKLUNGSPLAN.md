# Aurora OS – Entwicklungsplan (iPad Pro M4)

Stand der Analyse: nach Commit `aee5b24`. Legende: ✅ erledigt · 🟡 teilweise · ⬜ offen

## Abgleich der 50 Anforderungen

| # | Anforderung | Status | Umsetzung / offene Arbeit |
|---|---|---|---|
| 1–2 | Nur iPad, Ziel iPad Pro M4 | 🟡 | Safe Areas, Manifest, Touch-Größen erledigt. **Offen:** restliche PC-Bedienelemente entfernen |
| 3 | Keine PC-Version | 🟡 | **Offen:** Dock-Vergrößerung per Maus, F4/Strg-Kürzel, PC-Texte entfernen |
| 4 | Keine Smartphone-Version | ✅ | Smartphone-Layout entfernt. Kompaktlayout nur noch für iPad Split View / Slide Over (< 700 px) |
| 5 | Simuliertes OS | ✅ | Hinweise in „Über“, Info, Navigator |
| 6–10 | Design, Transparenz, Rundungen, Animationen, Designsystem | ✅ | CSS-Tokens, Glas-Effekte, Framer Motion |
| 11 | Touch für alles | 🟡 | Größen erledigt. **Offen:** Langes Drücken = Kontextmenü (Safari feuert kein `contextmenu`), Tippen öffnet Symbole, Fenstergriffe |
| 12 | Wischgesten | 🟡 | Modul `os/gestures.ts` gebaut. **Offen:** anschließen + testen |
| 13 | Externe Tastatur | 🟡 | **Offen:** iPad-sichere ⌥-Kürzel, ⌘-halten-Übersicht |
| 14–15 | Große Bedienelemente | 🟡 | **Offen:** Fensterknöpfe und Resize-Griffe vergrößern |
| 16–20 | Homescreen, Dock, Menüleiste, Launchpad, Finder | ✅ | **Offen:** Dock-„Zuletzt verwendet“-Bereich wie iPadOS |
| 21–25 | Dynamic Island | ✅ | Island 2.0 mit Activity-Manager, getestet (10 Szenarien) |
| 26–28, 30 | Notizen, Kalender, Rechner, Einstellungen | ✅ | |
| 29 | Browser | 🟡 | Offline-Seiten + Download-Center vorhanden. **Offen:** echte Websites per iframe (siehe Entscheidung B) |
| 31–35 | Desktop Quest, Level, Münzen, Speicherstand, Island | ✅ | 5 Level, Erreichbarkeit automatisch geprüft |
| 36–40 | React/TS, Struktur, Speicherung, IndexedDB, Performance | ✅ | |
| 41 | Eigener Vollbildmodus | ⬜ | **Offen:** App-Vollbild (Menüleiste + Dock ausblenden) |
| 42 | Fullscreen API | 🟡 | Modul `os/fullscreen.ts`. **Offen:** in Menüleiste, Kontrollzentrum, Island anschließen |
| 43 | Safe Areas | ✅ | `.os-screen` + `env(safe-area-inset-*)`, Hintergrund randlos |
| 44–45 | Hoch-/Querformat, dynamische Anpassung | 🟡 | **Offen:** Fenster nach Drehung in den Bildschirm einpassen |
| 46 | Test auf dem iPad | ⬜ | **Offen:** Gesamttest iPad Pro 11″ und 13″ (M4), beide Ausrichtungen |
| 47–50 | Fehler beheben, keine Attrappen, Bestand erhalten, schrittweise | laufend | Commit nach jedem Meilenstein |

## Prioritäten

1. **iPad-Kern** (1–3, 11–15, 41–45): Gesten, Tastatur, Vollbild (API + eigener Modus), Touch-Fenster, Drehung.
2. **Echter Browser** (29): iframe-basiert mit ehrlichem Fallback „In Safari öffnen“, Verlauf, Lesezeichen, Tabs-Wiederherstellung.
3. **macOS-Fensterkomfort**: Exposé-Übersicht, Fensterzustand über Neustarts speichern.
4. **Gesamttest auf dem iPad** (46), Fehlerbehebung, Veröffentlichung.

## Wichtige Entscheidungen

**A – Split View statt Smartphone.** Smartphone-Layouts sind entfernt. Weil iPadOS Safari in Split View / Slide Over auf ~320–700 px verkleinern kann, bleibt ein kompaktes Einspalten-Layout ausschließlich für diesen iPad-Fall erhalten (`useSplitView`).

**B – Grenzen eines echten Browsers in einer Web-App.** Eine Web-App kann fremde Websites nur per `<iframe>` anzeigen. Viele Websites (z. B. Google, YouTube, Banken) verbieten das per `X-Frame-Options` bzw. CSP `frame-ancestors`. Der Browser erkennt solche Sperren nicht zuverlässig (Cross-Origin-Inhalte sind für die App unlesbar). Deshalb gibt es bei jeder externen Seite sichtbar „In Safari öffnen“. Verstößt die Umgebung selbst gegen eine CSP-Regel (z. B. in eingebetteten Vorschauen, die `frame-src` einschränken), wird das über `securitypolicyviolation` erkannt und als Fehlerseite gezeigt. Downloads aus fremden Seiten können aus demselben Grund nicht abgefangen werden; das Download-Center bleibt für Aurora-eigene Dateien.

**C – Kontextmenüs per langem Drücken.** iPad Safari löst bei langem Drücken kein `contextmenu`-Ereignis aus. Eine zentrale Geste erzeugt es nach 550 ms selbst; dadurch funktionieren alle vorhandenen Kontextmenüs ohne Einzelanpassung.

**D – Tastaturkürzel.** iPadOS reserviert u. a. ⌘Leertaste (Spotlight), ⌘Tab und viele Safari-Kürzel (⌘L, ⌘W, ⌘T). Aurora OS nutzt daher ⌥-Kombinationen, die Safari an die Seite weitergibt.

**E – Vollbild.** iPad Safari unterstützt die Fullscreen API für Elemente. Wo sie fehlt oder gesperrt ist, erklärt das System den Weg „Teilen → Zum Home-Bildschirm“ (Manifest mit `display: fullscreen`). Zusätzlich gibt es einen eigenen App-Vollbildmodus, der Menüleiste und Dock ausblendet.
