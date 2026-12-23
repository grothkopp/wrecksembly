# KI-Spieler als dauerhafter Spielmodus

Ein Bot im Sinne des Fahrzeugs entscheidet im Kampf anhand der Hauptwaffe. Ein KI-Spieler entscheidet wie der Mensch in der Werkstatt. Beide Seiten nutzen dieselbe Fahrzeugsteuerung. Die Schwierigkeit entsteht beim Bauen. Auch in späteren Versionen soll eine Partie mit drei KI-Spielern Spaß machen.

## Sechs Profile für den Ausbau

| Profil | Erwartbarer Stil | Erste Wahl und Ausweichplan | Reaktion auf Beobachtung | Ausnutzbare Schwäche |
|---|---|---|---|---|
| Rost | Sucht Kontakt | Säge, Ketten, Frontnetz. Bis dahin Kanone mit Ketten | Gegen Laser hinter Kisten starten | Verliert Zeit auf freien Bahnen |
| Funke | Hält Distanz | Laser, Räder, Hecknetz. Sonst Kanone und Feder | Gegen Säge die freie Spur nehmen | Wird in Ecken eingeholt |
| Krabbe | Weicht aus | Beine plus Kanone, später Mörser | Gegen Geschosse eine Spur mit Platz seitlich wählen | Laser trifft sofort |
| Amboss | Hält die Linie | Blockkern, Ketten und Puffer, investiert in Antrieb | Gegen Rückstoß frühe Ketten priorisieren | Kaum Tempo gegen mobile Gegner |
| Reif | Kontrolliert Raum | Frost am Heck und Laser, alternativ Netz | Gegen Ansturm das Hilfsmodul vor der Waffe kaufen | Geringer Direktschaden |
| Niete | Sammelt Paare | Frühe Duplikate, sonst günstiger passender Antrieb | Bei zwei unpassenden Auslagen den Plan wechseln | Kann mit voller Bank zu lange sparen |

Im ersten spielbaren Turnier Rost, Funke und Krabbe verwenden. Danach drei verschiedene Profile ohne Zurücklegen ziehen. Mindestens zwei unterschiedliche bevorzugte Kampfdistanzen vertreten. Kern und Grundvorlieben bleiben während eines Turniers stabil. Name, Symbol und sichtbare Teile sollen die Wiederbegegnung verständlich machen. KI sichtbar kennzeichnen.

## Eine Entscheidung in der Werkstatt

Eingaben sind eigener Zustand, Shop, Rundennummer, Arena, öffentliche Gegneransicht und Erinnerung an eigene Duelle. Die KI kennt weder versteckte Angebote noch geplante Käufe noch künftige Zufallszahlen. Nur der Turnierleiter zieht neue Angebote. Ein Neuwurf kostet auch die KI eine Mutter.

1. Erzeuge legale Folgen aus Behalten, Kaufen, Fusion, Verkauf, Montage, Umstecken und Spurwahl. Die Spielregeln validieren jeden Schritt. Behalten mit dem letzten gültigen Aufbau bleibt eine Option.
2. Begrenze die Suche anfangs auf zwei Käufe pro Planungsschritt. Behalte die acht besten Zwischenstände und plane bei Restbudget erneut. Maximal ein Neuwurf und zwölf Aktionen pro Runde. Identische Zustände zusammenlegen. Kein Kauf-Verkauf-Zyklus.
3. Bewerte je Kandidat fünf Merkmale zwischen 0 und 1. Startformel 30 % sofortige Wirkung, 25 % Profiltreue, 20 % Zusammenspiel, 15 % Antwort auf den bekannten Gegner und 10 % Vorbereitung der nächsten Runde. Sofortige Wirkung vergleicht erwartete Treffer im Distanzfenster und überlebte Treffer. Für die Kombination etwa Säge plus Frontnetz belohnen. Für eine Antwort etwa Beine gegen langsame Geschosse belohnen. Reservepunkte für erreichbare Paare und freie Bank. Bei nur einem verbleibenden eigenen Leben Reservegewicht ganz auf Kampfwirkung legen.
4. Normale KI wählt mit reproduzierbarem Zufall unter den besten drei legalen Kandidaten. Höhere Werte erhalten mehr Gewicht. Leichte KI ignoriert Gegnersignale und plant nur einen Kauf voraus. Schwere KI vergleicht zusätzlich die besten drei Baupläne in kurzen Probeduellen gegen den zuletzt sichtbaren Aufbau auf allen drei Spuren. Keine zusätzlichen TP oder heimlichen Reaktionen nach „Bereit“.
5. Protokolliere Angebots-IDs, gewählte Aktionen, Merkmale und Grund für die verworfene zweitbeste Wahl. Im Ergebnis nur sichtbare Fakten nennen.

**Beispiel.** Alle drei erhalten Ketten, Beine und Säge. Rost kann Säge und Ketten direkt montieren. Funke behält die kostenlose Kanone und kann für ein Hecknetz sparen. Krabbe testet Beine und behält die Reichweite der Kanone. Der Shop garantiert keinen Wunschbau. Auch ein ausgefallener Waffenkauf muss einen aktiven Teilnehmer hinterlassen.

## Tests

- Gleicher Seed und dieselben öffentlichen Daten ergeben dieselben Entscheidungen. Ändere nur die geheime Bank des Gegners und prüfe, dass die Aktion gleich bleibt.
- Spiele zunächst 100 Turniere pro Profilkombination ohne Grafik. Spiegele zusätzlich Seiten und Spuren. Erfasse Platzierung, Eröffnungskäufe, Waffenwechsel, Anteil der Kämpfe ohne Treffer, Remis, Zeitlimit und erreichte Sterne.
- Untersuche Profile mit über 70 % derselben Eröffnung trotz unterschiedlicher Angebote und Begegnungen mit über 70 % einseitigen Siegen. Das sind Prüfsignale, keine automatischen Korrekturen.
- Fünf Personen spielen je zwei Turniere. Vor der ersten Revanche sollen sie eine Erwartung an den Gegner nennen und einen Umbau begründen. Wenn sie nur die Farbe erinnern, Profile sichtbarer machen.
