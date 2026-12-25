# Signalpult

Soundboard und Turnier-Pult für Schulturniere (Hallenfußball & Co.) – Version 8.7.
Alles steckt in **einer einzigen Datei**: `signalpult.html`. Keine Installation, kein Server nötig.

## Starten

**Am iPad, iPhone und überall mit Internet:** https://murrludwig-commits.github.io/88/apps/signalpult.html
(kostenlos über GitHub Pages; in Safari „Teilen → Zum Home-Bildschirm“ legt ein App-Symbol an).
In Aurora OS ist Signalpult zusätzlich als App eingebaut.

**Am Windows-Laptop auch ohne Internet:**

1. `signalpult.html` herunterladen.
2. Doppelklick – öffnet sich im Browser (am besten **Chrome** oder **Edge** am Laptop, **Safari** am iPad).
3. Einmal irgendwo hineintippen, damit der Browser Ton erlaubt.

Alles, was man einstellt (Sounds, Teams, Ergebnisse), speichert der Browser auf dem jeweiligen Gerät.

## Was es kann

- **Veranstaltungs- und Fußballsignale per Taste:**

  | Signal | Kachel | Taste |
  |---|---|---|
  | Startsignal (dreifacher Gong) | STARTSIGNAL | **G** (oder 0) |
  | Endsignal (langer Pfiff) | SCHLUSSPFIFF | **P** |
  | Anpfiff (ein Pfiff) | START | 3 |
  | Abpfiff (drei Pfiffe) | ENDE | 5 |
  | Alles aus | STOPP | Leertaste / Esc |

  Die Ziffern 1–0 gehören zu den ersten zehn Kacheln (wer sie umsortiert, verschiebt auch die Ziffern); G und P gelten immer.
- **Pult:** Signaltöne (Gong, Bereit, Start, Ende, Signal in C-Dur), Countdown-Stimme (männlich/weiblich), eigene Sounds,
  Equalizer, STOPP-Knopf, Tastenkürzel.
- **Turnier:** Teams, Spielplan (jeder gegen jeden, Gruppen + Finalrunde), Spielzeit-Uhr mit Spielablauf
  („was wann ertönt“), Tore, Tabelle, Wechselpause.
- **Beamer:** große Anzeige für einen zweiten Bildschirm (Uhr, Spielstand, Tabelle, Laufband).
- **Ansagen mit Teamnamen:** „Als Nächstes spielt … gegen …“ und „… und …, bitte aufs Spielfeld!“ –
  in der Countdown-Stimme mit selbst aufgenommenen Namen, komplett in der eigenen Stimme oder mit der Computerstimme.
- **Live-Ticker für Zuschauer:** QR-Code scannen, Tore und Ergebnisse erscheinen live auf dem Handy (über ntfy.sh, ohne Konto).
- **Fernbedienung** vom iPad/Handy, **Druck** (Spielplan, Urkunden, QR-Plakat), **Test-Menü**.

## Sperre

Das Schloss oben rechts sperrt Einstellungen und Turnier (Kacheln, STOPP, Uhr und Tore gehen weiter).
Den Code bitte gleich nach dem ersten Start unter **Einstellungen → Mehr → „Sperre“ → „Code ändern“** auf einen eigenen ändern.

## Synchronisation (Fernbedienung, Verbund, Live-Ticker)

Jedes Gerät speichert seine Daten selbst; zwischen den Geräten werden Befehle und Spielstand übertragen –
kostenlos über ntfy.sh bzw. im claude.ai-Link über claude.ai.
**Kurze Codes zum Abtippen:** Fernbedienung und Verbund nutzen je einen **6-stelligen Zahlencode** (z. B. `482 913`).
Am iPad erscheint dafür die Zahlentastatur; Leerzeichen oder Striche beim Tippen sind egal.
Fernbedienung: am Laptop „Fernbedienung erlauben“ → Code steht dort → am iPad unter „Dieses Gerät ist die Fernbedienung“ eintippen.
Verbund: am Soundboard-PC „Verbund starten“ → Code am Video-PC eintippen.
Wer vorher einen langen Code hatte, bekommt einmalig automatisch einen neuen kurzen – dann am iPad bzw. Video-PC einmal neu eingeben.

**Wichtig: alle Geräte auf dem gleichen Weg öffnen** – entweder alle über die GitHub-Pages-Adresse bzw. die Datei
oder alle über den claude.ai-Link. Gemischt finden sich die Geräte nicht.
Daten von einem Weg zum anderen mitnehmen: mit den Sichern-Knöpfen (z. B. Kacheln „Als Datei sichern“,
„Einstellungen sichern“, Turnier-Sicherung) eine Datei anlegen und auf dem anderen Weg wieder laden.

## Hinweise

- Mikrofon (Teamnamen aufnehmen) und Live-Ticker funktionieren am zuverlässigsten, wenn die Datei direkt im Browser geöffnet wird.
- Der Live-Ticker braucht Internet am Laptop.
