# Gemini-Server für Aurora OS (Schlüssel bleibt geheim)

Aurora OS ist eine reine Webseite (GitHub Pages). Alles, was in der Seite steht, kann jeder im
Browser lesen – deshalb gehört dein Google-Gemini-Schlüssel **nicht** in den Code und auch
**nicht** in eine `VITE_…`-Umgebungsvariable (die würde beim Bauen in die Seite geschrieben).

Dieser kleine Server (ein kostenloser Cloudflare Worker) hält den Schlüssel geheim:

```
iPad (Aurora OS) ──Zugangscode──▶ dein Server ──GEMINI_API_KEY──▶ Google Gemini
```

- Der Google-Schlüssel liegt nur als **Secret** beim Server.
- Aurora kennt nur einen eigenen **Zugangscode** (`AURORA_TOKEN`). Ohne ihn antwortet der Server nicht.
- Der Server leitet nur die zwei Anfragen weiter, die Aurora braucht (Modellliste und Antwort), und
  nimmt Anfragen nur von deiner Aurora-Adresse an (`ALLOWED_ORIGIN`).

## Einrichten (einmal, ca. 10 Minuten)

Du brauchst ein kostenloses Konto bei <https://dash.cloudflare.com> und einen Computer mit Node.js.

1. In diesen Ordner wechseln:
   ```bash
   cd server/gemini-proxy
   ```
2. Bei Cloudflare anmelden:
   ```bash
   npx wrangler login
   ```
3. Den Gemini-Schlüssel als Secret hinterlegen (er wird abgefragt, nicht angezeigt):
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
4. Einen langen Zugangscode ausdenken (z. B. 30 zufällige Zeichen) und hinterlegen:
   ```bash
   npx wrangler secret put AURORA_TOKEN
   ```
5. Veröffentlichen:
   ```bash
   npx wrangler deploy
   ```
   Am Ende steht die Adresse, z. B. `https://aurora-gemini.dein-name.workers.dev`.

## In Aurora OS eintragen

**Einstellungen → KI-Assistent (Aurora) → Google Gemini → „Über meinen Server“**

- **Adresse deines Servers:** die Adresse aus Schritt 5
- **Zugangscode:** der Code aus Schritt 4
- „Sichern“, dann „Testen“

## Gut zu wissen

- Läuft Aurora OS unter einer anderen Adresse, passe `ALLOWED_ORIGIN` in `wrangler.toml` an.
- Schlüssel wechseln: Schritt 3 wiederholen – in Aurora musst du nichts ändern.
- Zum lokalen Testen `.dev.vars.example` nach `.dev.vars` kopieren (diese Datei ist in `.gitignore`)
  und `npx wrangler dev` starten.
