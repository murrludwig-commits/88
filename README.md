# Aurora OS

Ein simuliertes, von modernem Apple-Design inspiriertes Mini-Betriebssystem als Web-App –
mit Desktop, Dock, Dynamic Island, Sperrbildschirm, zehn Apps und dem integrierten Spiel **Desktop Quest**.

> Aurora OS ist kein echtes Betriebssystem. Alle Daten bleiben lokal im Browser (IndexedDB & LocalStorage),
> es werden keine Systemdateien verändert und keine Daten übertragen. Es werden keine Apple-Logos oder -Assets verwendet.

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver
npm run build      # Typecheck + Produktions-Build nach dist/
npm run preview    # gebauten Stand lokal ansehen
```

## Funktionen

| Bereich | Inhalt |
| --- | --- |
| **System** | Startanimation (überspringbar), Sperrbildschirm mit optionalem PIN (PBKDF2-Hash + Salt), Light/Dark/Auto, Akzentfarben |
| **Fenster** | Verschieben, Skalieren an allen Kanten, Minimieren ins Dock (animiert), Maximieren, Snap (Rand links/rechts/oben), Fokus |
| **Dynamic Island** | Reagiert auf App-Start/-Ende, Benachrichtigungen, Musik, Spielstand, Systemaktionen; Klick = erweitert, Doppelklick = Details |
| **Dock** | Vergrößerung, Laufindikatoren, Start-Animation, Anheften/Entfernen, Papierkorb als Drop-Ziel, freischaltbare Themes |
| **Desktop** | Verschiebbare Symbole, Kontextmenü, Widgets (Uhr, Kalender, Wetter-Demo, Spiel, Notizen, System, Musik) |
| **Apps** | Finder, Navigator (Offline-Browser), Notizen, Kalender, Rechner, Einstellungen, Game Center, Desktop Quest, TextEdit, Terminal |
| **Weitere** | Launchpad (Suche, Kategorien, Seiten), Spotlight-Suche, Kontrollzentrum, Mitteilungszentrale |

## Tastenkürzel

- `⌘/Strg + Leertaste` – Suche · `F4` / `⌥ + L` – Launchpad · `⌘/Strg + ⌥ + Q` – Sperren
- Desktop Quest: Pfeiltasten/WASD + Leertaste, `P`/`Esc` = Pause

## Architektur

```
src/
  os/        Typen, App-Registry, Themes/Wallpaper, Speicher-Adapter, Icons, Hooks
  stores/    Zustand-Stores: windows, settings, fs, notes, calendar, game, island, music, widgets, ui
  shell/     Desktop, Window, Dock, MenuBar, DynamicIsland, LockScreen, Boot, Launchpad, Panels …
  apps/      je App ein Ordner (lazy geladen)
  apps/quest Canvas-Engine (fester 120-Hz-Zeitschritt), Level-Builder, Spieldaten
```

Tech: React 19, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Zustand, idb-keyval, lucide-react.
