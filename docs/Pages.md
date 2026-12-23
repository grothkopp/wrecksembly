# Entwicklungsvorschau auf GitHub Pages

Zieladresse nach dem ersten erfolgreichen Spiel-Build ist [grothkopp.github.io/wrecksembly/](https://grothkopp.github.io/wrecksembly/). GitHub Pages verwendet GitHub Actions als Quelle. Aktuell enthält das Repository die Spezifikation und die Veröffentlichungsautomatik. Es gibt noch keinen Spielclient und keine Startseite.

## Vertrag für die spätere Implementierung

1. JavaScript- oder TypeScript-Projekt im Repository-Stamm anlegen. Node 22, npm, package.json und package-lock.json sind die Startvorgaben. Der Workflow erkennt das Projekt an package.json. Solange diese Datei fehlt, endet der Lauf nach der Prüfung und überspringt das Deployment.
2. Die Skripte `npm test` (einmalig, ohne Watch-Modus) und `npm run build` definieren. Der Build erzeugt eine vollständige statische Website in `dist/` mit `dist/index.html` sowie beispielsweise `dist/assets/` für Skripte, Sprites und Audio. Generierte Dateien bleiben außerhalb der Versionskontrolle.
3. Der Build erhält die Variable `PAGES_BASE=/wrecksembly/`. Bei Vite etwa `base: process.env.PAGES_BASE || './'` setzen. Auch bei dynamisch geladenen Bildern und Sounds den Basispfad anwenden. Absolute URLs wie `/assets/bot.png` führen zur falschen Website. Bei mehreren Ansichten Hash-Routing nutzen.
4. Jeder Push nach main und ein manueller Lauf auf main starten [Pages](../.github/workflows/pages.yml). Nach Checkout folgen Installation aus dem Lockfile, Tests, Build und Prüfung der Startdatei. Nur der Inhalt von dist wird als Pages-Artefakt hochgeladen. Die Deployment-Berechtigungen liegen beim separaten Veröffentlichungsjob. Bei einem Fehler bleibt die letzte erfolgreiche Version live.
5. Lokal denselben Unterpfad testen. Nach dem Build aus dem Stamm die folgenden Befehle ausführen und die Vorschau unter http://localhost:8000/wrecksembly/ öffnen.

```sh
preview="$(mktemp -d)"
cp -R dist "$preview/wrecksembly"
python3 -m http.server 8000 --directory "$preview"
```

## Erste Abnahme

- Auf dem iPhone und Desktop im privaten Fenster öffnen. Kein Login, keine fehlenden Skripte, Bilder oder Sounds. Ton erst nach Nutzereingabe aktivieren.
- Eine komplette Partie gegen drei lokale KI-Spieler ausführen. Nach einem neuen Commit die angezeigte Versionskennung und Asset-URLs kontrollieren. Für den Build den kurzen GITHUB_SHA einblenden und Dateinamen mit Inhalts-Hash verwenden.
- Keinerlei Zugangsdaten in statischen Dateien ablegen. Die Entwicklungsseite ist öffentlich. Ein zusätzlicher Hostingdienst ist für den Client und die lokalen KI-Spieler unnötig. Synchrones PvP mit autoritativer Simulation braucht später eine eigene Serverentscheidung.

[GitHub-Dokumentation zu Pages-Workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
