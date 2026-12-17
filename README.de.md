[English](README.md) | **Deutsch** | [Italiano](README.it.md) | [Français](README.fr.md)

# Daikin Heat Pump Control

Home-Assistant-Integration für Daikin-Wärmepumpen mit RoCon-Regler (Rotex HPSU, Daikin Altherma,
ECH₂O). Die Integration liest und schreibt die Werte der RoCon über CAN und liest über UART (seriell) die Werte des
Außengeräts. Ein oder zwei ESP32 mit einer kleinen ESPHome-Firmware dienen als Bridge; die
gesamte Logik läuft in Home Assistant.

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Funktionen

- CAN: rund 110 Werte der RoCon (Temperaturen, Durchfluss, Druck, Betriebsart, Fehlercode,
  Einstellungen, Energiezähler); Einstellungen lassen sich schreiben (number, select, switch). Die
  Heizstab-Leistung ist die Leistung, die die RoCon dem Heizstab nach ihren Einstellungen zuschreibt,
  kein Messwert; von Hand an der RoCon geschaltete Stufen sind nicht enthalten. Für die Energie
  den Helfer „Integral“ verwenden.
- UART: Werte des Kältekreises (Verdichter, Lüfter, Expansionsventil, Drücke, Überhitzung,
  Unterkühlung); Protokoll I oder S vom Innengerät oder automatisch erkannt; 14 Außengeräte.
- Berechnete Werte: thermische Leistung, Spreizung, COP/EER, Differenzen, geglättete Werte; Anlagendiagnose
  (Ventile, Spreizung, Durchfluss); optimiertes Abtauen; Taste für eine Warmwasserbereitung.
- Abtau-Statistik: Anzahl und Zeit der Abtauvorgänge heute, diesen Monat, in den letzten 30 Tagen,
  in der Heizsaison (ab 1. Juli) und gesamt, dazu das letzte Abtauen mit seinen Bedingungen.
- Panel „Wärmepumpe“ in der Seitenleiste und Card `custom:daikin-heat-pump-card` mit dem Schema der
  Wärmepumpe (hell, dunkel, petrol), Animationen und allen Werten; Reiter für die Zeitprogramme und
  das Abtauen (Zeiträume, Abtauvorgänge je Tag, letzte Abtauvorgänge).
- Einstellungen (Reiter für Admins): die Einstellungen der RoCon in Home Assistant sichern, eine
  Sicherung mit der Wärmepumpe vergleichen und gewählte Einstellungen wieder einspielen,
  Sicherungen als Datei herunterladen und importieren; Protokoll jeder Änderung einer Einstellung
  mit ihrer Quelle (Bedienteil, Benutzer oder Automation in Home Assistant, Integration, Sicherung).

## Voraussetzungen

- Home Assistant 2026.11 oder neuer.
- Ein ESP32 mit CAN-Transceiver am CAN-Bus des RoCon-Reglers und/oder ein ESP32 am Anschluss X10A des
  Innengeräts (beide Busse an einem ESP32 sind möglich).
- ESPHome 2026.12 oder neuer zum Bauen der Bridge-Firmware.

## Installation

> [!IMPORTANT]
> **Du steigst von den bisherigen ESPHome-Komponenten um?** Dann folge stattdessen der
> [Migrationsanleitung](docs/migration.de.md); so bleibt der Verlauf deiner bisherigen Entities
> erhalten.

### 1. Integration

1. Öffne den Marketplace (*Einstellungen → Marketplace*) und füge über das Menü ⋮
   `https://github.com/wrfz/daikin-heat-pump-control` als benutzerdefiniertes Repository hinzu
   (Kategorie *Integration*).
2. Installiere *Daikin Heat Pump Control* und starte Home Assistant neu.

### 2. Bridge-Firmware

> [!TIP]
> Die [Einrichtungsanleitung](docs/setup/README.de.md) erklärt Hardware, Verkabelung von CAN und
> UART und das Flashen Schritt für Schritt, mit Zeichnungen.

1. Kopiere das passende Beispiel aus [`examples/`](examples) neben deine ESPHome-Konfiguration:
   - `daikin-can-bridge.yaml` – CAN
   - `daikin-uart-bridge.yaml` – UART
   - `daikin-can-uart-bridge.yaml` – beide Busse an einem ESP32
2. Passe die mit `# Adjust` markierten Werte an: Knotenname, Board, Pins und die Namen deiner
   Secrets (`wifi_ssid`, `wifi_password`, `daikin_api_key`, `daikin_ota_password`).
3. Kompiliere und flashe die Firmware.

ESPHome lädt beim Kompilieren die Bridge-Komponente aus diesem Repository; alles andere steht im
Beispiel. Für einen festen Stand setzt du `ref:` unter `external_components` auf ein Release-Tag
statt `main`.

### 3. Einrichten

*Einstellungen → Geräte & Dienste → Integration hinzufügen → Daikin Heat Pump Control*. Die
Integration zeigt die gefundenen ESPHome-Knoten; weise jedem Bus einen Knoten zu. Einen Knoten kannst
du auch über Host, Port und API-Schlüssel eingeben.

## Optionen

*Konfigurieren* an der Integration:

- **Bus und Abfrage**: Abfrageintervall (global und je Gruppe), Offsets und Grenzwerte der
  Anlagendiagnose, Außengerät und UART-Protokoll.
- **Dashboard**: Panel in der Seitenleiste an/aus, COP an/aus, externe Werte (elektrische Leistung,
  Raumtemperatur, …) und die Zeilen der Info-Box.

## Dashboard

![Dashboard der Wärmepumpe](docs/images/dashboard-de.png)

Das Panel *Wärmepumpe* zeigt das Schema mit allen Werten. Die Card steht in jedem Dashboard ohne
Ressource zur Verfügung:

```yaml
type: custom:daikin-heat-pump-card
```

Die Darstellung (Layout, Animationen, Farben) stellst du im Card-Editor ein, für das Panel über das
Zahnrad (Admins).

## Fehlersuche

- **Repair-Issue „Bridge-Firmware aktualisieren“**: Auf dem Knoten läuft eine ältere Bridge-Firmware;
  flashe das aktuelle Beispiel.
- **Keine UART-Werte**: Die UART-Entities erscheinen, sobald das Protokoll des Innengeräts erkannt
  ist, meist nach wenigen Sekunden. Klappt das nicht, wähle dein Innengerät oder erzwinge das
  Protokoll (I oder S) in den Optionen unter *Protokoll (UART)*.
- **Diagnose**: *Diagnose herunterladen* an der Integration enthält den Zustand der Bridges, die
  letzten Frames und die Werte.
- **Log für ein Issue**: mit dem Debugger aufzeichnen und anhängen, siehe
  [Debugger](docs/debugger.de.md).

## Entwicklung

```bash
pytest                                   # Tests gegen simulierte Wärmepumpe und ESPs
pytest -m e2e                            # Bridge-Firmware auf der ESPHome-Host-Plattform
ruff check . && ruff format --check .
mypy -p custom_components.daikin_heat_pump_control
cd frontend-src && npm ci && npm run lint && npm test && npm run build
```

## Unterstützen

Wenn dir die Integration hilft, kannst du mir einen Kaffee spendieren. Danke!

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Marken

Dieses Projekt steht in keiner Verbindung zu Daikin Industries, Ltd. oder deren Tochtergesellschaften
und wird von ihnen weder unterstützt noch empfohlen. Daikin, Rotex, Altherma und ECH₂O sind Marken
ihrer jeweiligen Inhaber; sie werden nur genannt, um zu beschreiben, mit welchen Geräten die
Integration funktioniert.

## Lizenz

[Apache License 2.0](LICENSE)
