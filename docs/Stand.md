# Stand 1.3 und Abweichungen vom Konzept

## Was anders ist

| Konzept 0.5 | Im Spiel | Grund |
|---|---|---|
| Vier Slots, eine Hauptwaffe | Fahrwerk plus zwei bis sechs Plätze am Bot, jedes Teil passt an jeden Platz | Der Bot soll sichtbar wachsen, und der Einbauort soll mehr bedeuten als vorn oder hinten |
| Energiebudget | entfällt, Plätze sind die Grenze | Ein Limit reicht, zwei machen das Handy-Display voll |
| Hauptwaffe bestimmt die Distanz | Die Waffe mit der kürzesten Reichweite führt: Sie gibt Abstand und Seite vor, die anderen richten sich danach | Eine Säge kommt immer zum Einsatz, und man kann vorhersagen, wie der Bot fährt |
| Teile schauen starr in ihre Richtung | Schusswaffen außen schwenken 115° nach jeder Seite, außerhalb ihres Kernbereichs laden sie 25 % langsamer. Sägen an der Seite liegen flach. Wände schützen nur ihr Viertel | Seitenwaffen helfen auch nach vorn, der Platz bleibt trotzdem wichtig |
| TP nur am Rumpf | Jedes Teil hat eigene TP. Technik und Schilde reißen ab, Waffen bleiben dran und laden beschädigt halb so schnell | Niederlagen lassen sich an einem Teil festmachen, und niemand steht ohne Waffe da |
| Fusion per Hand | Gleiche Teile verschmelzen immer von selbst, wo sie auch liegen | Kein Suchen, kein vergessenes Paar |
| kein Wetter | Ab Runde 2 oft Wetter für alle Kämpfe der Runde: stärkt und schwächt bestimmte Teile | Grund, die Bank zu nutzen und umzubauen, statt eine Waffe hochzuziehen |
| Teile wechseln nur über den Shop | Umschmieden: einmal pro Runde ein Teil gegen ein anderes mit gleich vielen Sternen | Wechsel der Richtung kostet nicht mehr alle Sterne |
| Drei Angebote | Vier Angebote, drei Preisstufen, Ware festhalten, Ausbau wird jede Runde billiger | Mehr echte Entscheidungen pro Runde |
| 4 Muttern, dann 6 | 5, steigend bis 10, unbegrenzt sparen, +1 nach Niederlage | Mehr Plätze brauchen mehr Teile |
| keine dauerhaften Boni in der Partie | Fracht in Runde 2, 5, 8, 11: eine von drei Verbesserungen | Jede Partie bekommt eine eigene Richtung |
| keine Synergien | Vier Baureihen, Bonus bei zwei und vier Teilen | Grund, auch ein schwächeres Teil zu nehmen |
| Arena schrumpft ab 14 s | Flut ab 15 s: äußere Platten brechen ins Wasser, Ende nach 32 s | Gleiche Funktion, besser zu sehen |
| Startspur wählen | entfällt | Der Planer fährt ohnehin sofort los |
| Pixelgrafik als Sprites | 3D-Modelle, grob gerastert mit Umrissen | Jede Kombination aus Teilen, Sternen und Blickwinkel ist sofort richtig |

Unverändert: vier Teilnehmer, zehn Leben, Rotation mit Kopien, Lebensabzug nach Rest-Rumpf, Fusion zu zweit bis vier Sterne, KI spielt nach denselben Regeln und sieht nur den Stand vom letzten Kampf.

## Messwerte

48 KI-Turniere mit je vier zufälligen Profilen (`npm run balance`), Stand 1.2:

- Rund 10 Runden pro Partie, 12 Sekunden pro Kampf. 80 % der Kämpfe liegen zwischen 7 und 18 Sekunden.
- Siegquote der Bots mit einem bestimmten Teil: 39 % (Kugelfisch) bis 58 % (Eiskanone, Luftkissen).
- Durchschnittlicher Platz je Profil 2,1 (Amboss) bis 2,9 (Rost).
- Passt ein Bot besser zum Wetter als der andere, gewinnt er je nach Wetter in 53 % (Springflut) bis 73 % (Regen) der Kämpfe. `npx vite-node tools/wetter.ts` misst das je Teil.
- Ausrichtung (`npx vite-node tools/ausrichtung.ts`, 8 Bauten mit 5 Fahrwerken): Ist der Gegner nah genug, liegt er in über 99 % der Zeit im Bereich der Nahkampfwaffe, vorher 83 %, im schlechtesten Fall 41 %. Bis zum ersten Einsatz dauert es im Schnitt 5 statt 7 Sekunden.

## Ton

Alles entsteht im Browser, es gibt keine Audiodateien und damit keine Lizenzfragen.

- `sounds.ts` beschreibt jeden Klang als Rezept, `dsp.ts` rechnet ihn in Zahlen um, ein Worker bereitet beim Start alle vor.
- Jede Waffe klingt eigen, mehr Sterne klingen tiefer und voller. Geräusche kommen von der Seite, auf der sie passieren.
- Fahrwerke, Säge, Hafen und Wetter laufen als Dauerklänge. Jeder Pilot funkt in eigener Stimmlage.
- `music.ts` enthält Noten in e-Moll: Dub in der Werkstatt, dieselbe Tonart schneller im Kampf. Tonart und Einstieg wechseln je Runde. Schichten kommen dazu, wenn ein Rumpf unter 60 % oder 25 % fällt oder die Flut kommt.
- Regler für Gesamt, Effekte und Musik samt Schalter: im Menü, auf der Startseite und im Kampf (hält ihn an). Gespeichert in `wr-sound-1`.
- Der Schalter „Ton aus“ stellt auch die Vibration ab.

## Offen

- Der Ton ist nur gemessen, nicht mit Ohren abgemischt: Passen die Lautstärken zueinander, vor allem auf Handylautsprechern?
- Versteht man nach einer Niederlage, welches Teil man umsetzen will?
- Ist „Normal“ für Menschen zu leicht oder zu schwer? KI gegen KI sagt darüber nichts.
- Kugelfisch und Mörser sind eher schwach, Rost verliert öfter als die anderen.
- Sorgen Wetter und Umschmieden wirklich dafür, dass man öfter umbaut?
- Springflut wirkt bisher kaum.
- Auf echten Handys ist noch nicht gemessen, wie flüssig es läuft und wie warm das Gerät wird.
- Mehrspieler ist nicht begonnen. Die Simulation ist dafür schon von der Darstellung getrennt.
