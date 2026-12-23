# Umsetzung und Übergabe

## Erster Auftrag für einen Entwicklungsagenten

Baue ein offline ausführbares Duell im Hochformat. Verwende einfache eigene Formen, einen Rasterboden und klar unterscheidbare Waffen. Zwei beliebige Starter müssen ohne Kauf kämpfen. Der Spieler kann vor dem Start zwischen Kanone, Laser und Säge wechseln und dieselbe Ausgangslage wiederholen. Zeige die automatisch abgeleitete Wunschdistanz. Liefere Startanleitung, Tests und eine kurze Liste beobachteter Probleme. Das erste Ziel ist die Frage, ob man einen Kampf durch Umrüsten nachvollziehbar verändert.

**Technikvorschlag.** Für einen schnellen mobilen Test TypeScript, Vite und Canvas 2D mit HTML-Bedienelementen. Engine und Vertriebsweg sind offen. Eine spätere native Hülle oder ein anderer Renderer soll die Regeln nicht ändern. Noch kein Backend oder Konto erforderlich.

## Grenzen der Komponenten

| Baustein | Daten und Verhalten | Prüfung |
|---|---|---|
| Teilekatalog | Stabile Typ-ID, Slot, Stufenwerte, Energie, Tags, Sprite-Anker, Version | Keine doppelte ID, vier Werte pro kaufbarem Typ |
| Werkstatt | Zustand plus Aktion ergibt neuen Zustand oder Fehler. Prüfe Budget, Inventar, Energie und Slot gemeinsam | Fehler lässt Geld und Inventar unverändert |
| Simulation | Zwei bestätigte Baupläne, Karte, Startspuren, Seed, Regelversion ergeben Ereignisse und Ergebnis | Gleiche Eingabe erzeugt gleiches Protokoll |
| Darstellung | Liest Position, Richtung, Status und Ereignisse. Trennt Chassis, Laufwerk, Turm und Hilfsmodul | 1× und 2× liefern dasselbe Ergebnis |
| Vorschau | Kopiert die Ausrüstung und startet einen isolierten Ausschnitt derselben Simulation | Weder Kauf noch Zufallsfolge noch Turnierzeit verändern sich |
| Teilnehmer | Mensch und KI liefern dieselben Werkstattaktionen | Beide unterliegen identischen Regeln |
| Turnier | Hält vier Teilnehmer, Paarungen, Runde, Ergebnis und öffentliche Vorschau | Pro Paarung ein Ergebnis, keine doppelte Auszahlung |

Start mit 30 festen Simulationsschritten pro Sekunde, Darstellung unabhängig interpolieren. Verwende getrennte Zufallsfolgen für Auslagen, KI und Kampf. Je Schritt erst Zustände lesen, dann Bewegungen, Kontakte, Auslöser und Geschosse bestimmen. Schaden beider Seiten gemeinsam anwenden, damit gleichzeitige Treffer möglich bleiben. Unentschiedene Wegwahl stabil nach Feld-ID auflösen. Beim ersten Test direkte Bewegung, danach Navigation auf 9 × 15 Feldern mit neuem Weg nach Kistenbruch oder Stillstand. Schreibe pro Ereignis Tick, Akteur, Ziel, Teil, Effekt und Betrag. Ein Replay braucht Startzustand, Seed und passende Regelversion.

## Arbeitspakete mit Abnahme

1. **Duell.** Beide Starter treffen. Die Säge schließt auf. Der Laser weicht aus und kann weiter schießen. Kiste blockiert die Sicht. Gleichzeitiges K. o. ergibt Remis. Das Duell endet spätestens mit Tick 600.
2. **Werkstatt.** Vier ausgerüstete Slots, drei Angebote, vier Bankplätze, Kauf, Tausch, Verkauf, Neuwurf, Fusionsvorschau und Rückbau. Mit null Käufen starten. Fusion bis vier Sterne gemäß [Beispiel](Turnier.md). Bei voller Bank einen direkten Merge und einen gesperrten Kauf testen.
3. **Testarena.** Fokus auf Beine zeigt den Seitenschritt. Wechsel zu Ketten zeigt denselben Beschuss mit halber Verschiebung. Halten zum Vergleich und Loslassen zum Wiederholen. Kauf und Abbruch getrennt testen. Touch-Test mit 375 und 430 Pixel Breite, keine überdeckten Buttons.
4. **Turnier.** Mensch plus drei Profile, Rotation mit Kopien, Leben, Ausscheiden, Umbau vor der Revanche, Reset. Beim Schließen der App letzten bestätigten Zustand lokal speichern. Erneutes Laden darf niemals eine zweite Auszahlung auslösen.
5. **Balancing und Grafik.** Automatisierte Vergleichsserien aus [Gegner](Gegner.md), Spieltests aus [Konzept](Konzept.md), ein gezeichneter Bot in acht Richtungen, eine Arena, kurze nachvollziehbare Trefferanzeige. Ergebnis mit Messwerten dokumentieren.
6. **Mehrspieler.** Erst nach stabilem Offline-Turnier. Zwei bis vier Menschen, restliche Plätze sofort mit KI auffüllen. Der Server verwaltet Budget, Reihenfolge, Zufall und Kampf. Clients senden Aktionen mit Turnier-ID, Runde und fortlaufender Nummer. Doppelte Aktionen ignorieren, fremde oder verspätete ablehnen. Nach etwa 25 Sekunden gilt der letzte legale Bauplan. Bei Verbindungsverlust diesen für das laufende Duell behalten, ab nächster Werkstatt KI übernehmen lassen. Wiedereinstieg zur nächsten Bauphase. Namen und KI-Status offen anzeigen. Keine Live-Steuerung während eines Duells erforderlich.

## Abschluss jeder Etappe

Dokumentiere den ausführbaren Start- und Testbefehl im README, halte mindestens einen reproduzierbaren Beispielkampf fest und nenne konkrete offene Fragen. Kein Screenshot ersetzt die Simulation. Netzwerk, Ranglisten, Echtgeld und dauerhafte Boni gehören nicht in die erste spielbare Version.

## Browser-Auslieferung

[Pages-Vertrag und Testplan](Pages.md) beim ersten Spiel-Build berücksichtigen. Keine separate Hostingplattform für die Entwicklungsfassung einrichten.
