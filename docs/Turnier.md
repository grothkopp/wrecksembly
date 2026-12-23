# Viererpartie mit Ausscheiden

Eine Person und drei eigenständig bauende KI-Spieler starten mit je zehn Leben. Später können weitere Menschen KI-Plätze übernehmen. Es gewinnt, wer zuletzt Leben hat. Es gibt keine feste Rundenzahl und kein gesondertes Finale. Die folgenden Zahlen sind Testwerte für Wrecksembly.

## Zwei verschiedene Anzeigen

- **Roboter-TP** stehen am Fahrzeug und werden vor jedem Duell aufgefüllt. Der Kern bestimmt das Maximum.
- **Leben des Piloten** stehen als Herzen in der Übersicht der vier Teilnehmer. Sie bleiben zwischen Runden erhalten. Alle beginnen gleich. Zwölf Leben sind eine spätere Testvariante, falls unterschiedliche Piloten eigene Vor- und Nachteile bekommen.
- Weil pro Seite nur ein Fahrzeug kämpft, ersetzt der verbleibende TP-Anteil des Siegers die Anzahl überlebender Einheiten. Ein knappes Duell kostet wenig. Zeige vor dem Abbuchen die Berechnung.

| Rest-TP des Siegers | Abzug beim Verlierer bis Runde 6 | Beispiel |
|---|---:|---|
| Bis einschließlich 1/3 | 1 | 25 von 100 |
| Über 1/3 bis einschließlich 2/3 | 2 | 70 von 140 |
| Über 2/3 | 3 | 92 von 100 |

Mit ganzen Zahlen vergleichen, etwa 3 × TP ≤ maximale TP. Der Sieger verliert kein Leben. Bei Remis verlieren beide je ein Leben. Ab Runde sieben steigt jeder positive Abzug um eins. Bei null endet die Teilnahme. Nie unter null anzeigen. Selbst drei maximale Niederlagen lassen ein Leben übrig. Damit erlebt jeder die erste volle Rotation.

## Rotation

| Zyklus | Duell 1 | Duell 2 |
|---|---|---|
| 1 | A gegen B | C gegen D |
| 2 | A gegen C | B gegen D |
| 3 | A gegen D | B gegen C |

Solange alle leben, wiederholen und die Startseiten pro Zyklus tauschen. Bei drei Überlebenden X, Y, Z in stabiler Sitzreihenfolge kämpft zuerst X gegen Y und Z gegen eine Kopie von X. Danach Y gegen Z und X gegen eine Kopie von Y. Danach Z gegen X und Y gegen eine Kopie von Z. Die Kopie nutzt den bestätigten Bauplan derselben Runde. Weder Schaden noch Belohnung aus dem Kopieduell wirken auf das Original. „Kopie“ sichtbar markieren. Bei zwei Überlebenden in jeder Runde direkt gegeneinander spielen.

Ergebnisse aller Arenen zuerst sammeln, danach gleichzeitig auf die echten Teilnehmer anwenden. Erst dann Paarungen aktualisieren. Bei gleichzeitigem Ausscheiden teilen die Betroffenen den Rang direkt hinter den Überlebenden. Erreichen alle übrigen Spieler gleichzeitig null, teilen sie den Sieg. Nach eigenem Ausscheiden sofort neue Partie oder den Rest beobachten.

## Rundenablauf

1. Gegner, Kopiestatus, Karte und zuletzt bestätigte Ausrüstung zeigen. Bank und laufende Käufe bleiben geheim.
2. Werkstatt mit einem Einkommen pro echtem Teilnehmer. Offline kein harter Timer. Ziel nach Einführung 15–20 Sekunden zum Umbau. Testarena verändert weder Leben noch Inventar.
3. „Bereit“ übernimmt nur bestätigte Änderungen. Startspur speichern, Roboter-TP und Abklingzeiten zurücksetzen, Arena neu aufbauen. Teile und Bank bleiben erhalten.
4. Eigenes Duell in 1× oder 2× zeigen, das zweite ohne Darstellung berechnen. Ab 14 Sekunden Arena verkleinern, nach 20 Sekunden auswerten. Details im [Konzept](Konzept.md).
5. Beispiel „Rost hat noch 70/140 TP. Du verlierst 2 Leben und hast noch 8.“ Eine entscheidende Szene hervorheben. Nach höchstens vier Sekunden zurück zur Werkstatt. Am Ende Baupläne und Platzierung zeigen.

Bei sechs Runden mit je 15 Sekunden Einkauf, 10 Sekunden Kampf und 4 Sekunden Auswertung dauert eine Partie etwa drei Minuten. Im Vergleichstest 10 gegen 12 Startleben messen. Ziel sind 3–5 Minuten, eine volle erste Rotation und spürbare Aufholmöglichkeiten.

## Abnahmetests

- 33, 34, 66 und 67 von 100 TP verursachen 1, 2, 2 und 3 Schaden. Bei 1/3 und 2/3 exakt die niedrigere Stufe anwenden.
- In den ersten drei Runden begegnet jeder jedem einmal. Der Übergang 4 → 3 → 2 erzeugt weder Freilose noch doppelten Lebensverlust.
- Ein Original verliert mit einem Leben sein eigenes Duell. Seine Kopie gewinnt parallel. Das Original scheidet aus und der Gegner der Kopie verliert regulär Leben.
- Ein Remis mit je einem Leben bei den letzten beiden ergibt einen geteilten Sieg. Keine weitere Runde und keine neue Auszahlung.

## Fusion und Wirtschaft

Vier Muttern in Runde eins, danach sechs pro Runde. Höchstens vier Restmuttern mitnehmen. Drei Angebote je Auslage.


| Sterne | Grundteile | Nominaler Kaufpreis | Verkauf | Schaden Laser | Netzdauer |
|---|---:|---:|---:|---:|---:|
| ★ | 1 | 2 | 1 | 12 | 1,2 s |
| ★★ | 2 | 4 | 2 | 19 | 1,5 s |
| ★★★ | 4 | 8 | 4 | 28 | 1,8 s |
| ★★★★ | 8 | 16 | 8 | 38 | 2,1 s |

Nur gleicher Typ und gleiche Stufe. Die Montageposition ändert den Typ nicht. Zuerst Vorschau aller möglichen Schritte, dann Bestätigung. Beim Zusammenführen mit einem montierten Teil bleibt dessen Slot samt Ausrichtung erhalten. Beispiel mit einem montierten Zweisterne-Laser und einem Einsterne-Laser auf der Bank. Der gekaufte Laser kann beide Schritte zu drei Sternen auslösen. Kein zusätzlicher Bankplatz nötig. Bei voller Bank ohne gültiges Ziel bleibt der Kauf ohne Abbuchung gesperrt. Viersterne-Teile kombinieren nie weiter. Kosten für Energie bleiben je Typ konstant. Kern und kostenlose Basisteile sind ausgenommen.

**Spannung im kurzen Format.** Acht Kopien kosten 16 der ersten 22 Muttern bis Runde vier. Die ersten zwölf regulären Angebote reichen bei zufälliger Verteilung selten für acht gleiche Teile. Vier Sterne sind ein seltener Höhepunkt. Im Testmodus eine vorgegebene Folge mit zwei Lasern pro Runde und zwei Käufen je Runde nutzen. Nach 2, 4, 6 und 8 Kopien liegen 2★, 3★, 3★ plus 2★ und 4★ vor. Der erste Shop muss dabei auch einen Antrieb anbieten. Freie Auslagen separat messen. Wenn drei Sterne kaum erreicht werden, zuerst die Duplikatwahrscheinlichkeit testen. Keine verdeckten Extrateile für KI.
