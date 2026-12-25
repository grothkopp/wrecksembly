# Wrecksembly

Baue aus wenigen Teilen einen Kampfroboter, probiere ihn in der Werkstatt aus und beobachte, wie er sich im nächsten Duell schlägt. Ein Hecknetz hält Verfolger auf Abstand. Dasselbe Netz vorn hilft der Kreissäge, ihr Ziel zu halten.

**Spielen:** [grothkopp.github.io/wrecksembly](https://grothkopp.github.io/wrecksembly/) · am besten auf dem Handy im Hochformat, über „Zum Home-Bildschirm“ auch im Vollbild und offline.

**Stand 1.5.1.** Nahkämpfer stoßen zu, lösen sich und greifen ohne Pause aus neuem Winkel an. Mit Musik und Soundeffekten, regelbar im Menü. Deutsch und Englisch, umschaltbar im Menü. Eine ganze Partie gegen drei KI-Piloten, 24 Teile, vier Rümpfe, sechs Gegner, drei Arenen. Läuft vollständig im Browser, ohne Konto und ohne Server.

## So spielt es sich

Der Platz ist der Plan. Jedes Teil sitzt auf Dach, Front, Heck, links, rechts oder Achterdeck, und daraus ergibt sich von selbst, wie der Bot fährt. Die Waffe mit der kürzesten Reichweite gibt den Plan vor: Säge vorn sucht Kontakt, löst sich wieder und nimmt neu Anlauf, Nagler links fährt Breitseiten, Laser am Heck kämpft im Wegfahren. Treffer landen auf der Seite, von der sie kommen, und treffen dort die Teile: Schilde und Technik reißen ab, Waffen schießen beschädigt langsamer weiter.

Gleiche Teile verschmelzen von selbst. Das Wetter der Runde stärkt manche Teile und schwächt andere, und einmal pro Runde lässt sich ein Teil in ein anderes mit gleich vielen Sternen umschmieden.

## Entwickeln

```sh
npm ci
npm run dev        # Spiel unter localhost:5173, Modellansicht unter /dev.html?m=icons|shop|arena
npm test           # Regeln, Turnier, Determinismus
npm run balance    # KI-Turniere ohne Grafik, Siegquoten je Teil
npx vite-node tools/nahkampf.ts   # Kontaktzeit und Angriffe zwischen Nahkämpfern
npm run build      # Typprüfung und dist/
```

| Ordner | Inhalt |
|---|---|
| `src/sim` | Regeln ohne Grafik: Teile, Kampf (30 Schritte/s, mit Seed wiederholbar), Shop und Turnier, KI |
| `src/render` | Three.js, niedrige Auflösung mit Umrissen, alle Modelle aus Code |
| `src/ui` | Bedienung, Tafeln, Speichern im Browser |
| `src/audio` | Klänge und Musik, im Browser berechnet, ohne Audiodateien |

[Was vom Konzept abweicht und warum](docs/Stand.md) · [GitHub Pages](docs/Pages.md)

## Konzept

| Werkstatt mit Testarena | Upgrade | Automatisches Duell |
|---|---|---|
| ![Beine testen](docs/mockups/04-Testarena.png) | ![Laser verbessern](docs/mockups/02-Upgrade.png) | ![Kipp gegen Rost](docs/mockups/03-Arena.png) |

Die Bilder sind die ursprünglichen Entwürfe. [Spielkonzept](docs/Konzept.md), [Turnierregeln](docs/Turnier.md), [Gegner](docs/Gegner.md), [Umsetzung](docs/Umsetzung.md), [Entscheidungen](docs/Entscheidungen.md). Wo sie dem Spiel widersprechen, gilt [Stand](docs/Stand.md).

## Nächste Aufgabe

Mit echten Händen spielen und die Fragen am Ende von [Stand](docs/Stand.md) beantworten.
