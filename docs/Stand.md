# Stand 1.0 und Abweichungen vom Konzept

## Was anders ist

| Konzept 0.5 | Im Spiel | Grund |
|---|---|---|
| Vier Slots, eine Hauptwaffe | Fahrwerk plus zwei bis sechs Plätze am Bot, jedes Teil passt an jeden Platz | Der Bot soll sichtbar wachsen, und der Einbauort soll mehr bedeuten als vorn oder hinten |
| Energiebudget | entfällt, Plätze sind die Grenze | Ein Limit reicht, zwei machen das Handy-Display voll |
| Hauptwaffe bestimmt die Distanz | Planer wertet alle Teile aus und sucht Abstand und Blickwinkel | Breitseiten, Rückwärtsfahren und Umkreisen entstehen aus dem Bau |
| TP nur am Rumpf | Jedes Teil hat eigene TP und kann abreißen | Name des Spiels, und Niederlagen lassen sich an einem Teil festmachen |
| Drei Angebote | Vier Angebote, drei Preisstufen, Ware festhalten, Ausbau wird jede Runde billiger | Mehr echte Entscheidungen pro Runde |
| 4 Muttern, dann 6 | 5, steigend bis 10, unbegrenzt sparen, +1 nach Niederlage | Mehr Plätze brauchen mehr Teile |
| keine dauerhaften Boni in der Partie | Fracht in Runde 2, 5, 8, 11: eine von drei Verbesserungen | Jede Partie bekommt eine eigene Richtung |
| keine Synergien | Vier Baureihen, Bonus bei zwei und vier Teilen | Grund, auch ein schwächeres Teil zu nehmen |
| Arena schrumpft ab 14 s | Flut ab 15 s: äußere Platten brechen ins Wasser, Ende nach 32 s | Gleiche Funktion, besser zu sehen |
| Startspur wählen | entfällt | Der Planer fährt ohnehin sofort los |
| Pixelgrafik als Sprites | 3D-Modelle, grob gerastert mit Umrissen | Jede Kombination aus Teilen, Sternen und Blickwinkel ist sofort richtig |

Unverändert: vier Teilnehmer, zehn Leben, Rotation mit Kopien, Lebensabzug nach Rest-Rumpf, Fusion zu zweit bis vier Sterne, KI spielt nach denselben Regeln und sieht nur den Stand vom letzten Kampf.

## Messwerte

24 KI-Turniere mit je vier zufälligen Profilen (`npm run balance`):

- 9 bis 10 Runden pro Partie, 17 Sekunden pro Kampf. 80 % der Kämpfe liegen zwischen 9 und 26 Sekunden.
- Siegquote der Bots mit einem bestimmten Teil: 34 % (Puffer) bis 58 % (Trafo, Nagler). Bei seltenen Teilen sind das um die 50 Kämpfe, also grob.
- Durchschnittlicher Platz je Profil 2,2 (Funke, Amboss) bis 2,7 (Krabbe).

## Offen

- Versteht man nach einer Niederlage, welches Teil man umsetzen will?
- Ist „Normal“ für Menschen zu leicht oder zu schwer? KI gegen KI sagt darüber nichts.
- Puffer, Eiskanone und Slicks sind eher schwach.
- Auf echten Handys ist noch nicht gemessen, wie flüssig es läuft und wie warm das Gerät wird.
- Mehrspieler ist nicht begonnen. Die Simulation ist dafür schon von der Darstellung getrennt.
