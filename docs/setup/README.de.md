[English](README.md) | **Deutsch** | [Italiano](README.it.md) | [Français](README.fr.md)

# Bridge einrichten (ESP32)

Die Integration spricht über einen oder zwei ESP32 mit der Wärmepumpe. Darauf läuft eine kleine
ESPHome-Firmware, die **Bridge**: Sie reicht die Frames des CAN-Busses und der seriellen
Schnittstelle (UART) an Home Assistant weiter und zurück. Die ganze Logik steckt in Home Assistant,
deshalb muss die Firmware nur selten neu geflasht werden.

![Überblick: Home Assistant, die ESP32-Bridges und die Anschlüsse des Innengeräts](images/overview.svg)

| Bus | Anschluss | Was er liefert |
|---|---|---|
| **CAN** | `J13` auf der Platine RoCon BM1 | Werte und Einstellungen des RoCon-Reglers – lesen **und** schreiben |
| **UART** | `X10A` auf der Platine A1P | Werte des Kältekreises und des Außengeräts – nur lesen |

> [!WARNING]
> **Innen- und Außengerät vom Netz trennen, bevor du das Gerät öffnest.** Arbeiten an der
> Wärmepumpe erfolgen auf eigene Verantwortung; Garantie und Herstellersupport können erlöschen.
> Niemand aus diesem Projekt übernimmt eine Haftung für Schäden.

> [!TIP]
> **Du nutzt noch die bisherigen ESPHome-Komponenten?** Dann folge der
> [Migrationsanleitung](../migration.de.md) – sie übernimmt den Verlauf deiner Entities. Die
> Verkabelung bleibt, wie sie ist.

## Welcher Weg?

| Du willst | Anleitung |
|---|---|
| Werte und Einstellungen der Wärmepumpe – der übliche Einstieg | **[CAN](can.de.md)** |
| Zusätzlich die Werte des Kältekreises – später, wenn CAN läuft | **[UART](uart.de.md)** (geht auch allein) |
| Beide Busse auf **einem** ESP32 (J13 und X10A nah beieinander, weniger Hardware) | **[CAN + UART auf einem ESP32](can-uart.de.md)** |

Jeder Weg ist eine vollständige Anleitung von der Hardware bis zu den ersten Werten. Die Grundlagen
unten gelten für alle; die Anleitungen verweisen hierher.

## Grundlagen

### Software

- Home Assistant 2026.11 oder neuer mit installierter Integration *Daikin Heat Pump Control*
  (siehe [README](../../README.de.md#installation)).
- Den **ESPHome Device Builder** (App in Home Assistant oder ESPHome auf deinem Rechner),
  Version 2026.12 oder neuer.
- Für das erste Flashen: Google Chrome oder Microsoft Edge (Firefox und Safari können nicht mit
  USB-Geräten sprechen).

### ESPHome vorbereiten

Die Beispiele lesen WLAN und Schlüssel aus deiner `secrets.yaml` (im ESPHome Device Builder:
*⋮ → Secrets*). Einmal ergänzen:

```yaml
wifi_ssid: "MeinWLAN"
wifi_password: "mein-wlan-passwort"
daikin_api_key: "…"        # 32 zufällige Bytes, base64
daikin_ota_password: "…"   # beliebiges Passwort für Updates über WLAN
```

Einen API-Schlüssel zeigt ESPHome an, wenn du ein neues Gerät anlegst – kopieren. Oder selbst
erzeugen, z. B. mit `openssl rand -base64 32`. Ein Schlüssel für alle Bridges genügt.

### ESP32 flashen

![Ablauf: Beispiel-YAML, erstes Flashen per USB, Updates über WLAN, Home Assistant](images/flow.svg)

1. Im ESPHome Device Builder: **+ New device** → den Namen des Beispiels eingeben (z. B.
   `daikin-can`) → *ESP32-S3* → Installation überspringen.
2. Das neue Gerät mit **Edit** öffnen und den ganzen Inhalt durch das Beispiel deines Wegs ersetzen.
   Die mit `# Adjust` markierten Zeilen anpassen; den Namen beibehalten.
3. **Save**, dann **Install**:
   - *Plug into this computer* – den ESP32 per USB an den Rechner mit dem Browser anschließen und
     seinen Port wählen. Der Browser baut und flasht die Firmware; der erste Build dauert ein paar
     Minuten.
   - Oder *Manual download* → *Factory format* und die Datei mit
     [web.esphome.io](https://web.esphome.io) flashen.
4. Der ESP32 startet neu und verbindet sich mit deinem WLAN. Im ESPHome Device Builder steht er dann
   auf *Online*.

Ab jetzt laufen Updates über WLAN: *Install → Wirelessly*.

> [!TIP]
> **Der Browser findet das Board nicht?** Ein USB-Kabel mit Datenleitungen verwenden. Das Board in
> den Download-Modus bringen: beim ATOM S3 Lite die Taste an der Seite etwa zwei Sekunden halten, bis
> die grüne LED leuchtet; bei anderen Boards *BOOT* beim Einstecken gedrückt halten.

Auf der Kommandozeile (ESPHome auf deinem Rechner): das Beispiel neben deine `secrets.yaml` legen,
dann `esphome run <beispiel>.yaml`.

Zeilen ohne `# Adjust` – Bitrate, serielle Einstellungen, der Block `daikin_bridge:` – bleiben, wie
sie sind. Eigene Komponenten (Sensoren, Relais, …) darfst du am Ende der Datei ergänzen. Die
API-Aktionen der Bridge bitte **nicht** selbst anlegen; die bringt die Komponente mit. Für eine feste
Version `ref:` auf ein Release-Tag statt `main` setzen.

### In Home Assistant einbinden

Home Assistant findet einen neuen ESP32 und bietet ihn in der Integration **ESPHome** an
(*Einstellungen → Geräte & Dienste*). Dort hinzufügen – die Integration übernimmt dann den
API-Schlüssel daraus. Danach:

- **Erste Bridge:** *Integration hinzufügen → Daikin Heat Pump Control*. Die Integration listet die
  gefundenen ESPHome-Knoten; je Bus den Knoten wählen.
- **Weitere Bridge später** (z. B. UART nach CAN): an der Integration *⋮ → Neu konfigurieren →
  ESPHome-Geräte durchsuchen* und den neuen Knoten seinem Bus zuweisen. Der Bus, der schon läuft,
  behält seinen Knoten.

Ein Knoten lässt sich auch über Host, Port und API-Schlüssel eintragen (*Knoten manuell eingeben*).

### Bridge prüfen

Die Integration legt je ESP32 ein Gerät an (*Daikin Bridge …*) mit Diagnose-Entities:

| Entity | Guter Wert |
|---|---|
| Verbindung | verbunden |
| WLAN-Signal | besser als −75 dBm |
| Bridge-Version | die Version des aktuellen Beispiels |
| CAN- / UART-Pufferüberläufe | 0 |

Die Prüfungen je Bus stehen in der jeweiligen Anleitung. *Diagnose herunterladen* an der Integration
zeigt die letzten Frames jedes Busses.

### Allgemeine Fehlersuche

| Problem | Was prüfen |
|---|---|
| Browser findet kein Board | USB-Kabel mit Datenleitungen, Download-Modus, Chrome oder Edge |
| Knoten bleibt offline | WLAN-Name und Passwort in `secrets.yaml`, Signal am Ort der Wärmepumpe |
| Reparatur *Bridge-Firmware auf … aktualisieren* | Auf dem Knoten läuft eine ältere Bridge-Firmware: das aktuelle Beispiel flashen |
| Werte kommen, schreiben geht nicht | Eine andere Home-Assistant-Instanz ist Master der Bridge; im Panel *Master werden* drücken |
| Kompilieren bricht mit Meldung zu bisherigen Komponenten ab | `daikin_rotex_can:` / `daikin_rotex_uart:` und ihren Eintrag in `external_components` entfernen |
