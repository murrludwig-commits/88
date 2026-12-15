/** Release notes shown in Einstellungen → Softwareupdate → „Was ist neu“ (newest first). */
export interface Release {
  version: string;
  title: string;
  date: string; // YYYY-MM-DD
  highlights: { icon: string; text: string }[];
}

export const APP_VERSION = __APP_VERSION__;
export const BUILD_ID = __BUILD_ID__;
export const BUILD_DATE = __BUILD_DATE__;

export const RELEASES: Release[] = [
  {
    version: '2.2.2',
    title: 'Gemini über deinen eigenen Server',
    date: '2026-12-15',
    highlights: [
      { icon: '🔐', text: 'Neu: Gemini „Über meinen Server“ – der Google-Schlüssel bleibt auf deinem Server, das iPad kennt nur einen Zugangscode. Anleitung im Ordner server/gemini-proxy.' },
      { icon: '⚡', text: 'Bevorzugtes Modell gemini-4-flash-lite, sofern Google es für deinen Schlüssel anbietet; sonst wählt Aurora automatisch das passende.' },
      { icon: '⏱️', text: 'Keine Endlos-Warterei mehr: Zeitlimits für jede Anfrage, „Testen“ zeigt die Sekunden und meldet nach spätestens einer Minute ein Ergebnis.' },
    ],
  },
  {
    version: '2.2.1',
    title: 'Gemini: ehrliche Fehlermeldungen, automatischer Modellwechsel',
    date: '2026-12-15',
    highlights: [
      { icon: '🔁', text: 'Hat ein Gemini-Modell in deinem kostenlosen Kontingent kein Limit (Fehler 429), wechselt Aurora selbst zum nächsten Modell, z. B. Flash-Lite, und merkt es sich.' },
      { icon: '💬', text: 'Fehlermeldungen zeigen jetzt den Originaltext des Anbieters statt eines festen Satzes.' },
    ],
  },
  {
    version: '2.2',
    title: 'Neue Island, KI für alle, Terminal-Profi',
    date: '2026-12-15',
    highlights: [
      { icon: '🔎', text: 'Globale Suche in der Dynamic Island: einfach nach unten wischen – Apps, Dateien, Kontakte, Notizen, Termine, Einstellungen und Aktionen wie „5 min“ oder „dunkel“.' },
      { icon: '🏝️', text: 'Die Island reagiert sofort und zeigt alles in einer Ansicht; Aurora startet erst, wenn der Ring beim Halten voll ist. Schließen per Wisch nach oben.' },
      { icon: '🙂', text: 'Face ID startet von selbst und läuft oben in der Island – danach springt das Schloss grün auf.' },
      { icon: '✨', text: 'Neue Animationen: Anzeigen für Lautstärke, Helligkeit, Fokus und Laden, Konfetti bei Erfolgen, roter Puls in den letzten Timer-Sekunden.' },
      { icon: '🧠', text: 'KI mit deinem Schlüssel: neben Claude auch ChatGPT, Gemini, Mistral, Groq, OpenRouter oder ein eigener Server. Anbieter und Modell werden automatisch erkannt.' },
      { icon: '🔧', text: 'Gemini repariert: neue „AQ.“-Schlüssel, und abgeschaltete Modelle wie 2.5 Flash werden automatisch ersetzt.' },
      { icon: '⌨️', text: 'Terminal mit über 30 neuen Befehlen – von grep, cp und calc bis softwareupdate und „aurora <Frage>“.' },
    ],
  },
  {
    version: '2.1',
    title: 'Update-Fahrplan bis 20.1.1',
    date: '2026-12-12',
    highlights: [
      { icon: '⏱️', text: 'Aurora OS sucht jetzt standardmäßig alle 5 Minuten nach einer neuen Version – auch sofort, wenn du nach längerer Pause zurückkommst.' },
      { icon: '🎚️', text: 'Neue Einstellung „Suchen alle“: 5, 15, 30 Minuten oder 1 Stunde.' },
      { icon: '🔕', text: 'Ein wartendes Update wird nur einmal gemeldet, nicht bei jeder Suche erneut.' },
      { icon: '🗺️', text: 'Simulierte Systemupdates von 3.0.0 bis 20.1.1 – große Updates, Funktionsupdates und Fehlerbehebungen, eines nach dem anderen.' },
      { icon: '💾', text: 'Jedes Update braucht Speicher: Update-Reste aufräumen oder auf ein größeres Gerät umziehen (Aurora Pad bis Aurora Studio).' },
      { icon: '💻', text: 'Manche großen Versionen brauchen einen neueren Chip.' },
    ],
  },
  {
    version: '2.0',
    title: 'Softwareupdate & neue Einstellungen',
    date: '2026-12-11',
    highlights: [
      { icon: '⬇️', text: 'Echte Update-Prüfung: Aurora OS erkennt neu veröffentlichte Versionen und installiert sie mit Fortschrittsanzeige.' },
      { icon: '🔄', text: 'Automatische Updates – suchen und auf Wunsch beim Sperren installieren.' },
      { icon: '💾', text: 'Datensicherung: alle Daten eines Kontos als Datei sichern und wiederherstellen.' },
      { icon: '⚙️', text: 'Einstellungen neu gestaltet: Abschnitte, Vorschläge, Suche nach einzelnen Einstellungen.' },
    ],
  },
  {
    version: '1.11',
    title: 'Face ID für Safari',
    date: '2026-12-11',
    highlights: [
      { icon: '🙂', text: 'Face ID erkennt auf iPhone und iPad zuverlässiger (Standbild-Erkennung, Ersatz-Rechenweg).' },
      { icon: '🩺', text: 'Diagnose beim Einrichten: Ladezeit, geprüfte Bilder, gefundene Gesichter.' },
    ],
  },
  {
    version: '1.10',
    title: 'Wischgesten & Face-ID-Demo',
    date: '2026-12-11',
    highlights: [
      { icon: '👆', text: 'Kontrollzentrum und Mitteilungszentrale folgen beim Wischen dem Finger.' },
      { icon: '🎬', text: 'Face-ID-Demo: Der Scan funktioniert auch ohne Kamera.' },
    ],
  },
  {
    version: '1.9',
    title: 'Benutzerkonten',
    date: '2026-12-11',
    highlights: [
      { icon: '👥', text: 'Mehrere Benutzer mit getrennten Daten, Auswahl am Sperrbildschirm, Gastzugang.' },
      { icon: '🔢', text: 'PIN festlegen funktioniert wieder zuverlässig.' },
    ],
  },
  {
    version: '1.8',
    title: '20 neue Apps & App-Schutz',
    date: '2026-12-11',
    highlights: [
      { icon: '🔐', text: 'Passwörter und Tagebuch – verschlüsselt.' },
      { icon: '🛡️', text: 'Jede App lässt sich mit Face ID schützen.' },
      { icon: '🧩', text: 'Kurzbefehle, Übersetzer, Sprachmemos, Freeform, Klavier, Sudoku, 2048, Memory, Minen und mehr.' },
      { icon: '🔓', text: '3D-Entsperr-Animation.' },
    ],
  },
  {
    version: '1.7',
    title: 'Nachrichten, Karten & Wetter',
    date: '2026-12-11',
    highlights: [
      { icon: '💬', text: 'Nachrichten, Kontakte, Karten (OpenStreetMap) und Wetter mit echten Daten.' },
      { icon: '🗂️', text: 'Fenstergruppen und Dateien mit dem Finger zwischen Apps ziehen.' },
      { icon: '✏️', text: 'Apple-Pencil-Druck in Zeichnen.' },
      { icon: '🌐', text: 'Aurora sucht im Internet.' },
    ],
  },
  {
    version: '1.6',
    title: 'Aurora – Sprach-KI',
    date: '2026-12-11',
    highlights: [{ icon: '✨', text: 'Island gedrückt halten und sprechen: Aurora antwortet und bedient das System.' }],
  },
  {
    version: '1.5',
    title: 'Face ID',
    date: '2026-12-11',
    highlights: [{ icon: '🙂', text: 'Entsperren mit dem Gesicht – läuft vollständig auf dem Gerät.' }],
  },
  {
    version: '1.4',
    title: 'Für das iPad gemacht',
    date: '2026-12-11',
    highlights: [
      { icon: '📱', text: 'Touch, Wischgesten, Tastaturkürzel, Vollbild und Safe Areas.' },
      { icon: '🧭', text: 'Navigator wird ein echter Browser mit Tabs und Verlauf.' },
    ],
  },
  {
    version: '1.3',
    title: 'Dynamic Island 2.0',
    date: '2026-12-11',
    highlights: [{ icon: '🏝️', text: 'Mehrere Live-Aktivitäten, Timer, Downloads, Fokusmodi.' }],
  },
  {
    version: '1.2',
    title: 'Mehr Apps',
    date: '2026-12-11',
    highlights: [{ icon: '🎵', text: 'Signalpult, Musik, Uhr, Erinnerungen, Fotos und Zeichnen.' }],
  },
  {
    version: '1.1',
    title: 'Dynamic Island & Sperrbildschirm',
    date: '2026-12-11',
    highlights: [{ icon: '🔒', text: 'Dynamic Island, Sperrbildschirm mit PIN, Startanimation, Kontrollzentrum und Widgets.' }],
  },
  {
    version: '1.0',
    title: 'Aurora OS',
    date: '2026-12-11',
    highlights: [{ icon: '🖥️', text: 'Desktop, Dock, Fenster, Finder, Notizen, Kalender, Rechner, Game Center und Desktop Quest.' }],
  },
];
