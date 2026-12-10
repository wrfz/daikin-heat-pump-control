[English](migration.md) | **Deutsch** | [Italiano](migration.it.md) | [Français](migration.fr.md)

# Umstieg von den bisherigen ESPHome-Komponenten

Diese Anleitung ist für dich, wenn auf deinen ESP32 die bisherigen ESPHome-Komponenten
[Daikin-Rotex-HPSU-CAN](https://github.com/Trunks1982/Daikin-Rotex-HPSU-CAN) (CAN) und/oder
[esphome-components](https://github.com/wrfz/esphome-components) (UART) laufen. Die Integration
ersetzt sie; auf deinen ESP32 läuft danach nur noch eine kleine Bridge-Firmware.

> [!IMPORTANT]
> Halte die Reihenfolge der Schritte ein. Die Statistiken (Verlauf) deiner bisherigen Entities kannst
> du nur übernehmen, wenn du die Integration einrichtest, solange auf dem ESP32 noch die **neueste
> Version** der bisherigen Komponenten läuft. Hast du die Bridge-Firmware schon geflasht, lässt sich
> nichts mehr übernehmen (außer du flashst die neueste bisherige Firmware noch einmal).

## 1. Bisherige Komponenten aktualisieren

Aktualisiere die bisherigen Komponenten auf ihre neueste Version und flashe sie. Diese Version teilt
der Integration mit, welche Entity zu welchem Wert gehört.

## 2. Integration installieren

1. Öffne den Marketplace (*Einstellungen → Marketplace*) und füge über das Menü ⋮
   `https://github.com/wrfz/daikin-heat-pump-control` als benutzerdefiniertes Repository hinzu
   (Kategorie *Integration*).
2. Installiere *Daikin Heat Pump Control* und starte Home Assistant neu.

## 3. Integration einrichten

Gehe zu *Einstellungen → Geräte & Dienste → Integration hinzufügen → Daikin Heat Pump Control* und
weise jedem Bus deinen ESP32 zu. Er ist mit `*` markiert, weil er noch die bisherige Firmware hat.
Die Integration liest dabei, welche bisherige Entity zu welchem Wert gehört.

## 4. Bridge-Firmware flashen

Deine Konfigurationsdatei bleibt; du ersetzt nur die Teile der bisherigen Komponenten. Alles andere
bleibt, auch der `name` (damit ESPHome und Home Assistant das Gerät behalten), `wifi:`, `api:`,
`ota:` und deine eigenen Ergänzungen. Die Beispiele in [`examples/`](../examples) zeigen das Ergebnis.

1. Öffne im ESPHome-Dashboard die Konfiguration des Knotens (z. B. `hpsu-can.yaml`) und **sichere eine
   Kopie davon**, damit du bei Bedarf zurück kannst.
2. **Ersetze** unter `external_components:` den Eintrag der bisherigen Komponente durch den Eintrag
   aus dem Beispiel (er lädt `daikin_bridge`).
3. **Ersetze** den ganzen Block `daikin_rotex_can:` bzw. `daikin_rotex_uart:` durch den Block
   `daikin_bridge:` aus dem Beispiel. Setze dort `canbus_id` / `uart_id` auf die `id` deines
   `canbus:` / `uart:`.
4. **Entferne** `project:` unter `esphome:`, falls vorhanden, ebenso eigene Lambdas oder Automationen,
   die noch IDs der bisherigen Komponenten verwenden.
5. **Vergleiche** deinen `canbus:` / `uart:` mit dem Beispiel; deine Pins bleiben.
6. Klicke auf *Installieren* (kompilieren und flashen). Bricht das Kompilieren mit einer Meldung zu den
   bisherigen Komponenten ab, sind in deiner Datei noch Reste der bisherigen Komponenten.

Die Busse der Integration starten, sobald die Bridge-Firmware läuft.

## 5. Statistiken übernehmen

Sobald die neuen Entities ihre erste volle Stunde aufgezeichnet haben, erscheint das Repair-Issue
*Messwerte der bisherigen ESPHome-Entities übernehmen* (*Einstellungen → Reparaturen*). Öffne es,
prüfe die Vorschau und bestätige. Die Stundenstatistiken deiner bisherigen Entities werden zu den
neuen kopiert.

## 6. Eigene Konfiguration anpassen

Deine Dashboards, Automationen, Skripte, Helfer und das Energie-Dashboard verwenden noch die
bisherigen Entity-IDs. Stelle sie auf die neuen `daikin_*`-Entities um.

Die Auswahl **Heizstäbe** der bisherigen CAN-Komponente gibt es nicht mehr: Das Schalten der
Heizstab-Stufen im Heizbetrieb stoppt die Umwälzpumpe, und die RoCon meldet einen
Durchflussfehler (E9004). Entferne sie aus deinen Automationen.
