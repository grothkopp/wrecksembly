# Wrecksembly

Baue aus wenigen Teilen einen Kampfroboter, probiere ihn in der Werkstatt aus und beobachte, wie er sich im nächsten Duell schlägt. Ein Hecknetz hält Verfolger auf Abstand. Dasselbe Netz vorn hilft der Kreissäge, ihr Ziel zu halten.

**Stand 0.5 · Konzept und Übergabe.** Es gibt noch keinen ausführbaren Client. Wrecksembly ist der Arbeitsname. Der erste spielbare Stand soll offline auf einem Handy funktionieren.

| Werkstatt mit Testarena | Upgrade | Automatisches Duell |
|---|---|---|
| ![Beine testen](docs/mockups/04-Testarena.png) | ![Laser verbessern](docs/mockups/02-Upgrade.png) | ![Kipp gegen Rost](docs/mockups/03-Arena.png) |

[Früher Werkstattentwurf](docs/mockups/01-Werkstatt.png) · [Alle vier PNGs](docs/mockups)

## Entwicklungsvorschau

[GitHub Pages](docs/Pages.md) ist für den späteren Build eingerichtet. Sobald das Spielprojekt im Stamm liegt, veröffentlicht der Workflow nach erfolgreichen Tests den Inhalt von `dist/` unter `https://grothkopp.github.io/wrecksembly/`. Bis dahin bleibt die Veröffentlichung aus.

Vier Teilnehmer starten mit je zehn Leben. Die Gegner rotieren, die Roboter werden vor jedem Duell repariert. Je nach Rest-TP des Siegers verliert der unterlegene Pilot zunächst ein bis drei Leben. Die letzte verbleibende Person gewinnt.

## Einstieg

1. [Spielkonzept](docs/Konzept.md) enthält Teile, Budget, Verhalten, Bedienung, visuelle Richtung, Referenzen und Namensrecherche.
2. [Lebenspunkte und Fusion](docs/Turnier.md) definiert die vier Plätze, Paarungen, Runden und Grenzfälle.
3. [Gegner](docs/Gegner.md) erklärt, wie KI-Spieler einkaufen, reagieren und fair bleiben.
4. [Umsetzung](docs/Umsetzung.md) enthält den ersten Auftrag, die Schnittstellen, Abnahmetests und den Weg zu PvP.
5. [Entscheidungen](docs/Entscheidungen.md) trennt festgelegte Regeln von offenen Experimenten.

Die kurze Partie und das paarweise Kombinieren orientieren sich an Merge Tactics. In Wrecksembly ersetzt der Bau eines einzigen Roboters die Aufstellung eines Teams. Das gegnerische Teilnehmerfeld soll auch dann interessant bleiben, wenn dauerhaft drei von vier Plätzen von KI-Spielern besetzt sind.
