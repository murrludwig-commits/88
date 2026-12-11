# Aurora OS

Ein simuliertes, von macOS und iPadOS inspiriertes Mini-Betriebssystem als Web-App für das **iPad** (Ziel: iPad Pro M4, Safari und Home-Bildschirm-Web-App) – mit Desktop, Dock, Dynamic Island samt Sprach-KI, Sperrbildschirm mit Face ID, 40 Apps und dem integrierten Spiel **Desktop Quest**.

> Aurora OS ist kein echtes Betriebssystem. Daten bleiben lokal im Browser (IndexedDB & LocalStorage). Nach außen gehen nur Anfragen, die du auslöst: Webseiten im Navigator, Wetter (Open-Meteo), Karten (OpenStreetMap) und – wenn eingerichtet – Fragen an Claude. Es werden keine Apple-Logos oder -Assets verwendet.

## Signalpult

Das Soundboard und Turnier-Pult **Signalpult 8.5** liegt als eigenständige Datei `signalpult.html` im Hauptordner (Anleitung: [SIGNALPULT.md](SIGNALPULT.md)) und ist zusätzlich als App in Aurora OS eingebaut (`public/apps/signalpult.html`, identische Kopie).

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # Typecheck + Produktions-Build nach dist/
npm run preview    # gebauten Stand lokal ansehen
```

## Auf GitHub Pages veröffentlichen

Der Workflow `.github/workflows/pages.yml` baut die App bei jedem Push auf `main` und veröffentlicht sie unter `https://<besitzer>.github.io/<repo>/`.

1. Einmalig im Repository: **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
2. Änderungen auf `main` bringen (z. B. Pull Request mergen) – oder unter **Actions → GitHub Pages → Run workflow** von Hand starten.
3. Auf dem iPad die Adresse in Safari öffnen, **Teilen → Zum Home-Bildschirm**: Aurora OS startet dann randlos im Vollbild.

Selbst gehostet funktionieren Dinge, die in der claude.ai-Vorschau gesperrt sind: Kamera (Face ID), Mikrofon in Safari, Wetter- und Kartendaten, echte Websites im Navigator und Aurora mit eigenem API-Schlüssel samt Internetsuche.

## Funktionen

| Bereich | Inhalt |
| --- | --- |
| **System** | Startanimation, Sperrbildschirm mit PIN (PBKDF2) und optional Face ID (lokal, nur Merkmalsvektor), Hell/Dunkel/Auto, Akzentfarben |
| **Dynamic Island** | Mehrere Live-Aktivitäten (Musik, Timer, Stoppuhr, Downloads, Spiel, Termine, Webseiten), Benachrichtigungen mit Prioritäten, Fokusmodi, Vollansicht |
| **Aurora (Sprach-KI)** | Island gedrückt halten → sprechen. Claude antwortet gesprochen und bedient das System mit 19 Werkzeugen (Apps, Kurzbefehle, Timer, Notizen, Termine, Erinnerungen, Musik, Wetter, Kontakte, Nachrichten, Karte, Fenster, Spiel, Einstellungen). Internetsuche mit eigenem API-Schlüssel |
| **Fenster** | Verschieben, Skalieren, Minimieren, Maximieren, Snap, App-Vollbild, Exposé, Fenstergruppen (wie Stage Manager) |
| **iPad** | Touch überall, Wischgesten an den Rändern, langes Drücken = Kontextmenü, Dateien mit dem Finger zwischen Apps ziehen, Apple-Pencil-Druck, externe Tastatur (⌥-Kürzel, ⌘ halten), Safe Areas, Hoch-/Querformat, Split View |
| **Apps** | Finder, Navigator (echter iframe-Browser), Nachrichten, Kontakte, Karten, Wetter, Notizen, Kalender, Erinnerungen, Uhr, Rechner, Musik, Fotos, Zeichnen, TextEdit, Terminal, Signalpult, Einstellungen, Game Center, Desktop Quest |
| **Neu (20)** | Passwörter und Tagebuch (verschlüsselt), Kurzbefehle, Übersetzer (Claude), Sprachmemos, Freeform, Gewohnheiten, Haushaltsbuch, Rezepte, Einheiten, Metronom, Klavier, Fokus-Timer, Wasserwaage/Kompass, Aktivitätsanzeige, QR-Code, Sudoku, 2048, Memory, Minen |
| **Benutzerkonten** | Mehrere Benutzer auf einem iPad mit getrennten Daten, eigenem PIN und Face ID; Auswahl am Sperrbildschirm, Administratoren verwalten Konten, Gastzugang, der beim Abmelden alles löscht |
| **App-Schutz** | Jede App lässt sich mit Face ID (Ersatz: PIN) schützen – Dock-Symbol lange drücken oder Einstellungen → Benutzerprofil |

## Tastenkürzel (externe iPad-Tastatur)

`⌥ Leertaste` Suche · `⌥ A` Aurora sprechen · `⌥ L` Launchpad · `⌥ E` Exposé · `⌥ G` Fenstergruppen · `⌥ F` App-Vollbild · `⌥ H` Home · `⌥ W` Fenster schließen · `⌥ C` Kontrollzentrum · `⌥ N` Mitteilungen · `⌥ Q` Sperren · **⌘ halten** zeigt alle Kürzel.

## Architektur

```
src/
  os/          Typen, App-Registry, Event-Bus, Gesten, Kürzel, Drag & Drop, Face ID, Speicher, Icons
  os/assistant Aurora: Werkzeuge (tools), Claude-Anbindung (brain), Sprache (voice)
  stores/      Zustand-Stores (Fenster, Gruppen, Einstellungen, Dateien, Aktivitäten, Island, Nachrichten, Wetter …)
  shell/       Desktop, Window, Dock, MenuBar, DynamicIsland, AssistantPanel, StageStrip, LockScreen, Panels …
  apps/        je App ein Ordner (lazy geladen); apps/quest = Canvas-Engine mit festem Zeitschritt
docs/          Entwicklungsplan, Entscheidungen, Testprotokolle
```

Tech: React 19, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Zustand, idb-keyval, lucide-react, Leaflet (Karten), @vladmandic/face-api (Face ID), @anthropic-ai/sdk (Aurora selbst gehostet).
