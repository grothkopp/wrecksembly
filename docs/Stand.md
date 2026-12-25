# Stand 1.5.1 und Abweichungen vom Konzept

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
| Teile wechseln nur über den Shop | Umschmieden: einmal pro Runde ein Teil gegen ein anderes mit gleich vielen Sternen. Wertvollere Teile kosten Aufpreis, sofort verschmelzende werden nicht angeboten | Wechsel der Richtung kostet nicht mehr alle Sterne |
| Drei Angebote | Vier Angebote, drei Preisstufen, Ware festhalten, Ausbau wird jede Runde billiger | Mehr echte Entscheidungen pro Runde |
| 4 Muttern, dann 6 | 5, steigend bis 10, unbegrenzt sparen, +1 nach Niederlage | Mehr Plätze brauchen mehr Teile |
| keine dauerhaften Boni in der Partie | Fracht in Runde 2, 5, 8, 11: eine von drei Verbesserungen | Jede Partie bekommt eine eigene Richtung |
| keine Synergien | Vier Baureihen, Bonus bei zwei und vier Teilen | Grund, auch ein schwächeres Teil zu nehmen |
| Arena schrumpft ab 14 s | Flut ab 15 s: äußere Platten brechen ins Wasser, Ende nach 32 s | Gleiche Funktion, besser zu sehen |
| Startspur wählen | entfällt | Der Planer fährt ohnehin sofort los |
| Pixelgrafik als Sprites | 3D-Modelle, grob gerastert mit Umrissen | Jede Kombination aus Teilen, Sternen und Blickwinkel ist sofort richtig |

Unverändert: vier Teilnehmer, zehn Leben, Rotation mit Kopien, Lebensabzug nach Rest-Rumpf, Fusion zu zweit bis vier Sterne, KI spielt nach denselben Regeln und sieht nur den Stand vom letzten Kampf.

## Messwerte

48 KI-Turniere mit je vier zufälligen Profilen (`npm run balance`), Stand 1.3:

- Rund 10 Runden pro Partie, 12 Sekunden pro Kampf. 80 % der Kämpfe liegen zwischen 7 und 19 Sekunden.
- Siegquote der Bots mit einem bestimmten Teil: 37 % (Mörser) bis 59 % (Eiskanone).
- Durchschnittlicher Platz je Profil 2,0 (Amboss) bis 2,8 (Krabbe, Rost).
- Passt ein Bot besser zum Wetter als der andere, gewinnt er je nach Wetter in 52 % (Glatteis) bis 65 % (Nebel) der Kämpfe. `npx vite-node tools/wetter.ts` misst das je Teil.
- Ausrichtung (`npx vite-node tools/ausrichtung.ts`, 8 Bauten mit 5 Fahrwerken): Ist der Gegner nah genug, liegt er in über 99 % der Zeit im Bereich der Nahkampfwaffe, vorher 83 %, im schlechtesten Fall 41 %. Bis zum ersten Einsatz dauert es im Schnitt 5 statt 7 Sekunden.

### Nahkampf (Stand 1.5.1)

Vorher fuhren zwei Sägen ineinander und blieben dort bis zum Ende. Jetzt hat jeder Bot, den Säge oder Ramme führt, einen Rhythmus:

1. **Zustoßen.** Gegen Nahkämpfer 0,9 bis 1,6 Sekunden, gegen Schützen 2,6 bis 3,3. Die Ramme löst sich gleich nach dem Schlag.
2. **Lösen.** Der Bot stößt sich ab und fährt höchstens 1,2 Sekunden zu einem freien Platz, etwa 45° versetzt und möglichst vor einer schwachen Seite. Hat er vorher einen neuen Winkel und die Waffe am Gegner, greift er sofort an. Ein anderer Nahkämpfer löst sich in 65 % der Fälle mit, sonst setzt er nach.
3. **Anlauf.** Waffe auf den Gegner, volle Kraft, 45 % schneller. Trifft er, schlagen Säge und Ramme eine Sekunde lang 1,7-mal so hart zu.

Ohne Kontakt bleibt ein Nahkämpfer immer in Fahrt und lenkt im Rollen. Steht er dicht am Gegner und die Waffe zeigt länger als 0,3 Sekunden vorbei, erkennt er die schlechte Stellung und setzt neu an. Räder und Ketten drehen dabei im Zurücksetzen ein. Wer im Netz hängt, betäubt oder unter 10 % Rumpf ist, wird nicht losgelassen.

Säge gegen Säge über fünf Fahrwerke (`npx vite-node tools/nahkampf.ts`, je 12 Kämpfe, Zeilen 5 und 6 eigene Messung mit je 10 Kämpfen):

| | 1.4 | 1.5 | 1.5.1 |
|---|---|---|---|
| Angriffe pro Kampf | 1,4 | 5,3 | 6,7 |
| Längster Kontakt am Stück | 8,5 s | 1,6 s | 1,7 s |
| Zeit im Kontakt | 72 % | 37 % | 50 % |
| Kampfdauer | 16,3 s | 18,1 s | 16,5 s |
| Vom Lösen bis zum nächsten Treffer | | 2,4 s | 1,4 s |
| Langsam unterwegs, wenn ohne Kontakt | | 26 % | 7 % |

In 72 KI-Turnieren gewinnen Bots mit Säge 50 %, mit Ramme 48 %, mit Nitrotank 40 % (in 1.4: 50, 50 und 45 %). Kämpfe dauern im Schnitt 12,4 Sekunden.

### Unfaire Vorteile (Stand 1.3)

`npx vite-node tools/vorteil.ts` lässt einen Piloten jedes Umschmiede-Angebot vorab im Probekampf testen.

- Vorher gewann er damit 50 bis 56 % der Partien, ohne Umschmieden 23 bis 26 %. Größter Trick: ein Teil in das Gegenstück eines anderen verwandeln, das dann sofort verschmilzt. Solche Angebote gibt es nicht mehr. Jetzt sind es 45 % gegen 30 %, und das mit einem Probekampf je Angebot, den Menschen nicht haben.
- Wer jede Runde blind auf das Wetter umschmiedet, gewinnt nur 8 % der Partien (120 Partien). Die naheliegende Masche lohnt sich also nicht.
- Umschmieden und verkaufen brachte bei ★★★★ eine Mutter Gewinn, jetzt immer Verlust.
- Vier passende Waffen gewinnen bei ihrem Wetter öfter als bei klarem Himmel, meist um 10 bis 20 Punkte. Weil das Wetter erst zu Beginn der Runde feststeht, kann man es nicht vorausplanen.
- Beste Vierer je Baureihe gegen vier zufällige Waffen: Werft, Umspannwerk und Fischerei 96 bis 97 %, Raffinerie 47 %. Raffinerie brennt jetzt heißer und liegt bei 60 %.

## Ton

Alles entsteht im Browser, es gibt keine Audiodateien und damit keine Lizenzfragen.

- `sounds.ts` beschreibt jeden Klang als Rezept, `dsp.ts` rechnet ihn in Zahlen um, ein Worker bereitet beim Start alle vor.
- Jede Waffe klingt eigen, mehr Sterne klingen tiefer und voller. Geräusche kommen von der Seite, auf der sie passieren.
- Fahrwerke, Säge, Hafen und Wetter laufen als Dauerklänge. Jeder Pilot funkt in eigener Stimmlage.
- `music.ts` enthält Noten in e-Moll: Dub in der Werkstatt, dieselbe Tonart schneller im Kampf. Tonart und Einstieg wechseln je Runde. Schichten kommen dazu, wenn ein Rumpf unter 60 % oder 25 % fällt oder die Flut kommt.
- Regler für Gesamt, Effekte und Musik samt Schalter: im Menü, auf der Startseite und im Kampf (hält ihn an). Gespeichert in `wr-sound-1`.
- Der Schalter „Ton aus“ stellt auch die Vibration ab.

## Offen

- Der Nitrotank ist mit dem neuen Rhythmus schwächer geworden und könnte einen Ausgleich brauchen.
- Fühlt sich der Nahkampf-Rhythmus gut an, oder lösen sich die Bots zu oft?
- Der Ton ist nur gemessen, nicht mit Ohren abgemischt: Passen die Lautstärken zueinander, vor allem auf Handylautsprechern?
- Versteht man nach einer Niederlage, welches Teil man umsetzen will?
- Ist „Normal“ für Menschen zu leicht oder zu schwer? KI gegen KI sagt darüber nichts.
- Die Baureihe Raffinerie ist noch die schwächste, bei den Teilen der Mörser.
- Sorgen Wetter und Umschmieden wirklich dafür, dass man öfter umbaut?
- Bei Glatteis bringt Anpassung in den Turnieren kaum einen Vorteil.
- Auf echten Handys ist noch nicht gemessen, wie flüssig es läuft und wie warm das Gerät wird.
- Mehrspieler ist nicht begonnen. Die Simulation ist dafür schon von der Darstellung getrennt.
