# Daikin Heat Pump Control – Architektur

Status: freigegeben (26.11.2026).

Funktionsbeschreibung der bisherigen Komponenten und des Dashboards (Protokolldetails, Entity-Tabellen,
Prüfdaten, Fundstellen): `design/reference/can.md`, `design/reference/uart.md`,
`design/reference/dashboard.md`.

## 1. Ziel

Eine Home-Assistant-Integration (Domain `daikin_heat_pump_control`) für Daikin-Wärmepumpen mit
RoCon-Regler (Rotex HPSU, Daikin Altherma, ECH₂O), die den gesamten Funktionsumfang der beiden
ESPHome-Komponenten (CAN: lesen und schreiben, UART: lesen) und des Dashboards in einem Paket bündelt.
Die ESP32-Knoten laufen nur noch als Bridge: sie leiten rohe CAN-Frames bzw. UART-Bytes weiter.
Protokoll, Dekodierung, Abfrageplanung, Schreiben, berechnete Werte, Abtauoptimierung und Oberfläche
liegen in der Integration.

Nicht enthalten (vorerst): Vorlauf-Soll-Regelung (`supply_setpoint_regulated`), Heizprogramm 1, das
Manifest für Fremdsysteme (diese lesen die Entities der Integration direkt).

Rahmen: HA 2026.11, Python 3.14, HACS-fähig, Config-Flow, Diagnostics, Übersetzungen de/en/fr/it,
Code und Kommentare englisch; README, Einrichtungsanleitung (`docs/setup/`) und Migrationsanleitung
(`docs/`) englisch mit Übersetzungen de/fr/it. Eine Wärmepumpe je HA-Instanz (ein
Config-Entry, im Flow erzwungen; Abschnitt 4). Kein Code aus den Quellprojekten; die Protokolle
werden neu umgesetzt.

Namen: kein Präfix `hpsu`. Bezeichner in Code, Diensten, Firmware und Frontend beginnen mit `daikin`.

Eigene Entities: Die Integration legt eigene Entities an; die bisherigen ESPHome-Entities bleiben
unberührt. Ihre Langzeit-Statistiken kann der Nutzer übernehmen (Abschnitt 9.1).

## 2. Gesamtbild

```
ESP32-Knoten (Bridge-Firmware: CAN, UART oder beide) ──┐                         ┌─ Entities (sensor, number, select, …)
   CAN 20 kbit/s / UART 9600 8E1, Ringpuffer RX        │  eigene aioesphomeapi-  │
ggf. zweiter ESP32-Knoten ─────────────────────────────┼─ Verbindung je Knoten ──┼─ Logik (berechnete Werte, Abtauen,
                                                       │  (verschlüsselt)        │   Anlagendiagnose)
                                                       │                         └─ Panel + Card (Lit/TS), WebSocket-API
ESPHome-Integration (bleibt) ──────────────────────────┘  OTA, Logs, Firmware-Update, eigene Extras des Nutzers
```

- CAN und UART sind beide optional; mindestens einer muss eingerichtet sein.
- Aufbau frei: ein ESP je Bus oder ein ESP mit beiden Bussen.
- Geräte:
  - je Bus ein Gerät „Daikin CAN“ / „Daikin UART“ mit den Werten des Busses – unabhängig davon, auf
    welchem ESP der Bus läuft, damit die Entity-IDs nicht vom Aufbau abhängen;
  - je ESP ein Gerät „Daikin Bridge <ESP-Name>“ mit dessen Diagnose-Entities (Abschnitt 6.4); die
    Bus-Geräte hängen über `via_device` daran. Ein ESP mit beiden Bussen ergibt ein Bridge-Gerät, an dem
    beide Bus-Geräte hängen.

## 3. Transport ESP ↔ Integration

Anforderung: Der Recorder zeichnet nur Entity-Werte auf, nicht die Kommunikation.

Entscheidung: **API-Aktionen mit Antwort, abgefragt von der Integration** über eine eigene
aioesphomeapi-Verbindung (`execute_service(..., return_response=True)`).

Begründung:
- `homeassistant.event` vom ESP scheidet aus: der Knoten bleibt in der ESPHome-Integration, und diese
  feuert jedes Ereignis auf den HA-Bus → der Recorder speichert es in der Tabelle `events`.
- Frames als Text-Sensor scheiden aus: Entity im Recorder, Verlust bei schnellen Folgen.
- Eigener TCP-Socket auf dem ESP: unverschlüsselt und braucht eine eigene C++-Komponente.
- Antworten auf API-Aktionen laufen nur über die Verbindung des Aufrufers, erreichen den HA-Bus nicht
  und sind mit dem Knoten-Schlüssel verschlüsselt. Die ESPHome-Integration sieht nur, dass es die Aktion
  gibt (als Dienst `esphome.<knoten>_…`).

Aktionen der Bridge (Namen vorläufig):

| Aktion | Eingabe | Antwort |
|---|---|---|
| `daikin_bridge_info` | – | angebotene Busse (`can`, `uart` oder beide), Firmware-Version, Puffergrößen, Diagnosewerte (Abschnitt 6.4) |
| `daikin_can_exchange` | 0…n zu sendende Frames (ID + Daten, hex) | alle seit dem letzten Aufruf empfangenen Frames mit ESP-Zeitstempel (ms), Überlauf-Zähler |
| `daikin_uart_exchange` | 0…n zu sendende Bytes (hex) | alle seither empfangenen Bytes mit Zeitstempel des ersten Bytes, Überlauf-Zähler |
| `daikin_bridge_claim` | – | macht den Aufrufer zum Master (Abschnitt 3.1) |
| `daikin_bridge_restart` | – | startet den ESP neu; nur für den Master (Knopf „Neu starten“ am Bridge-Gerät) |

- Takt: die Integration ruft `exchange` alle 200 ms auf (fest; darüber wäre der CAN langsamer als heute), sofort, sobald etwas
  zu senden ist, und beim UART nach einer Anfrage im 100-ms-Takt, bis die Antwort vollständig ist.
- Der ESP puffert empfangene Frames in einem Ringpuffer (CAN mind. 256 Frames, UART 1 KiB). Überlauf
  wird gezählt und als Diagnosewert gemeldet.
- Busruhe (reine Zeitregel, kein Protokollwissen): Die Bridge sendet einen übergebenen CAN-Frame erst,
  wenn der Bus 20 ms ruhig war (`own_gap`) und seit dem letzten Frame eines anderen Teilnehmers
  250 ms vergangen sind (`quiet_time`). Der erste Frame bis 100 ms nach einem eigenen gilt als dessen
  Antwort, nicht als fremd. So stört die Integration andere Teilnehmer nicht und fragt hintereinander
  schnell ab (Bridge ab 2.2.0). Schreibvorgänge laufen über dieselbe Regel.
- Takt: Die Integration übergibt die nächste Anfrage, sobald sie die Antwort gesehen hat. Normal
  tauscht sie alle 200 ms mit der Bridge aus. Solange eine Anfrage offen ist und Werte noch nie
  beantwortet wurden (nach dem Start oder dem Neuladen) oder Aufträge warten (Schreiben,
  Zeitprogramme), tauscht sie 10 ms nach dem vorigen Austausch erneut aus, nur mit Bridge ab 2.2.0.
  Ein Wert kostet dann etwa 50–70 ms statt 0,3 s.
- Zeitüberschreitung (3 s) und Fälligkeit rechnet die Integration anhand der ESP-Zeitstempel, nicht
  anhand der HA-Uhr.
- Verbindungsabbruch: die Werte werden `unavailable`, Wiederverbindung mit Backoff; laufende Schreib-
  wünsche verfallen und werden im Log gemeldet. Ein Verbindungsversuch, der erst nach dem Stoppen
  des Knotens (Entladen) endet, wird verworfen: kein neuer Versuch, eine gerade geöffnete Verbindung
  wird wieder getrennt.

Die Bridge-Firmware wird im Repo mitgeliefert: eine kleine externe Komponente
`esphome/components/daikin_bridge` (C++), eingebunden über `external_components` (aus dem
GitHub-Repo, Branch oder Release-Tag), und unter `examples/` drei vollständige YAMLs
`daikin-can-bridge.yaml`, `daikin-uart-bridge.yaml` und `daikin-can-uart-bridge.yaml` (beide Busse
auf einem ESP) mit Board, WLAN, API, OTA, Bus-Hardware und `daikin_bridge:`. Der Nutzer kopiert eine
davon und passt sie an. Sie braucht ESPHome 2026.12 oder neuer (Schnittstelle der API-Aktionen); bei
einer älteren Version bricht schon die Prüfung der Konfiguration mit einer klaren Meldung ab statt
eines C++-Fehlers. Die Komponente kennt kein Protokoll; sie enthält nur Ringpuffer, Zeitregel,
die Aktionen und die Diagnose. Ihre API-Aktionen registriert sie selbst; in der YAML stehen keine,
damit YAML und Komponente nicht auseinanderlaufen können (eigene Aktionen mit diesen Namen lehnt
die Prüfung der Konfiguration ab, andere Aktionen des Nutzers bleiben möglich). Sie nutzt die
Standard-Schnittstellen `canbus::Canbus` und `uart::UARTComponent`; für den Host-Test werden diese
durch eine Socket-Anbindung an den Simulator ersetzt (Abschnitt 11). Bei beiden Bussen laufen die
Aktionen unabhängig voneinander (eigene Puffer, eigene Zeitregeln). Die Firmware enthält keine
Sensoren für HA; Diagnosewerte liefert sie über `daikin_bridge_info`.

Datenformat (JSON in `response_data`, Zeitstempel `t` in ms seit Start des ESP, 32 Bit mit Überlauf):
- `daikin_can_exchange(frames: string[])`: je Frame `"<id hex>#<daten hex>"`, z. B.
  `"680#3100FAC0FC0000"`. Antwort `{"now": t, "rx": [[t, id, "daten"], …], "tx": [[t, id,
  "daten"], …], "more": bool, "pending": n, "overflows": n, "dropped": n}`; `tx` = seit dem
  letzten Aufruf tatsächlich gesendete Frames, `pending` = noch wartende, `dropped` = abgewiesene
  (volle Sende-Warteschlange, 16 Frames). ESPHome begrenzt eine Aktions-Antwort auf 5120 Byte
  JSON; daher höchstens 100 empfangene Frames je Antwort, `more` = weitere liegen im Puffer, die
  Integration ruft sofort erneut auf.
- `daikin_uart_exchange(data: string)`: zu sendende Bytes hex. Antwort `{"now": t, "rx_t": t,
  "rx": "bytes hex", "tx_t": t, "overflows": n}`.
- `daikin_bridge_info`: `{"bridge": version, "esphome": version, "buses": […], "uptime": s,
  "heap_free": n, "heap_max_block": n, "reset_reason": text, "wifi": {"rssi", "ssid", "ip"},
  "clients": n, "can": {"buffer", "state", "tx_errors", "rx_errors", "arbitration_lost",
  "bus_errors", "tx_failed", "rx_missed", "rx_overrun", "bus_off"}, "uart": {"buffer"}}`; Felder, die
  der CAN-Treiber nicht liefert, fehlen. Überläufe zählt die Bridge je Client (in der
  `exchange`-Antwort). Eigene Erweiterungen des Nutzers (z. B. ein
Relais für Smart Grid) bleiben in seiner YAML und damit in der ESPHome-Integration. Die Komponente setzt
das ESPHome-Projekt selbst (Name aus den Bussen, Version = Version der Komponente; ein eigenes
`esphome: project:` lehnt die Prüfung ab): `wrfz.daikin_can_bridge`, `wrfz.daikin_uart_bridge`,
`wrfz.daikin_can_uart_bridge` (in HA nur auf der ESPHome-Geräteseite als Hersteller/Modell sichtbar,
nicht in Entity-Namen).

### 3.1 Mehrere Clients (Master)

Mehrere HA-Instanzen (z. B. Produktiv und Entwicklung) können an derselben Bridge hängen.
- Nur eine Integration kommuniziert mit der Wärmepumpe (Master): nur ihre Anfragen und
  Schreibvorgänge werden gesendet. Die empfangenen Frames bekommen alle angemeldeten Integrationen,
  damit sie dieselben Werte anzeigen. Die `exchange`-Aktionen tragen dazu eine Kennung des Aufrufers
  und melden, ob er Master ist.
- Verabschiedet sich der Master, erkennt das die Bridge und macht eine der übrigen zum Master.
- Jede Integration, die nicht Master ist, zeigt im Dashboard (Panel und Card) einen Knopf „Master
  werden“; ein Druck macht sie zum Master, die bisherige verliert den Status. Keine Entity. Der
  Knopf liegt über der rechten oberen Ecke der Zeichnung (dort ist sie leer) und verschiebt den
  Inhalt nicht.
- Option „Bevorzugter Master“ (Options-Flow, Standard aus): die Integration wird nach jedem Verbinden
  Master. Für die Produktiv-Instanz gedacht, damit sie nach einem Neustart wieder steuert.
- Wer nicht Master ist, schreibt nicht (Fehler `not_master`); Abtauoptimierung, Schreibzähler und
  die UART-Erkennung mit Proben laufen nur beim Master. Ein Nicht-Master ohne bekanntes Protokoll
  erkennt es an den mitgelesenen Antworten auf die Anfragen des Masters.
- Master-Status der Instanz (Knopf „Master werden“, Log-Kopf, Aufzeichnung), aus den verbundenen
  Bridges und ihrer Meldung seit dem (Neu-)Verbinden:
  - nein, sobald eine Bridge eine andere Instanz als Master meldet oder diese abweist;
  - ja, wenn jede verbundene Bridge diese Instanz als Master gemeldet hat;
  - sonst unbekannt (`null`): keine Bridge verbunden oder eine hat noch nicht gemeldet.
  Der Knopf erscheint nur bei nein (und mehr als einem Client), der Log-Kopf zeigt bei unbekannt
  „–“. Solange eine Bridge nicht gemeldet hat, sendet die Integration über sie nichts.
- Kein anderer Sender auf demselben ESP: `daikin_bridge` lehnt beim Validieren der Konfiguration die
  bisherigen Komponenten und weitere Sender auf dem Bus ab; reines Mitlesen (`on_frame`) bleibt
  erlaubt.
- Ältere Bridge-Firmware ohne diese Funktion: Repair-Issue „Bridge-Firmware aktualisieren“.
- Läuft die Bridge-Firmware, ist aber älter als die Version im Repo (`LATEST_BRIDGE_VERSION`, gleich
  `BRIDGE_VERSION` der Komponente): Repair-Issue `bridge_firmware_update` (Warnung) je Knoten mit
  installierter und neuer Version; die Busse laufen weiter. Es verschwindet, sobald der Knoten die
  neue Version meldet.

## 4. Einrichtung und Erkennung

Config-Flow (ein Eintrag):
1. Kandidaten suchen: alle Config-Entries der ESPHome-Integration und Zeroconf-Funde
   (`_esphomelib._tcp`). Der API-Schlüssel kommt aus dem ESPHome-Eintrag (`noise_psk`), sonst fragt
   der Flow danach.
2. Jeden Kandidaten kurz verbinden und feststellen, welche Busse er anbietet (ein Knoten kann beide
   haben):
   - Bridge-Firmware: `project_name` bzw. Busse laut `daikin_bridge_info`.
   - Bisherige Firmware: wird erkannt (Manifest-Aktion der CAN- bzw. UART-Komponente) und mit dem
     Hinweis „Bridge-Firmware flashen“ angezeigt; auswählbar, die Busse starten dann, sobald der Knoten
     die Bridge-Firmware meldet (Abschnitt 9).
3. Je Bus: kein Fund → Bus aus; genau ein Fund → vorausgewählt; mehrere → Auswahl. Der Nutzer kann
   einen Bus abwählen. Ein Knoten mit beiden Bussen wird für beide vorausgewählt.
4. UART: Außengerät wählen (14 Modelle, bestimmt Lüfterfaktor, Kältemittel R32/R410A, Lage von
   Kältemitteldruck und Sättigungstemperatur) und, wenn in der Liste, das Innengerät (6.2.1). Das
   Protokoll wird hier nicht gefragt (6.2).

Weitere Wege und Regeln:
- Manuelle Eingabe (Host, Port Standard 6053, Schlüssel) als zusätzlicher Weg im Config-Flow und im
  Reconfigure; der Knoten wird wie die gefundenen geprüft (Verbindung, Busse, Firmware).
- Zeroconf im Manifest nur für `_esphomelib._tcp.local.` mit `project_name: wrfz.daikin_*`; der
  Schritt prüft `project_name` trotzdem (sonst Abbruch `not_daikin_bridge`). Die bisherige Firmware
  findet nur die Suche in den ESPHome-Einträgen (plus manuelle Eingabe).
- Ein Eintrag je HA-Instanz, `unique_id` = Domain, im Flow erzwungen (kein `single_config_entry`, damit
  Discovery-Flows den eigenen Schritt erreichen). Knoten werden über ihre MAC zugeordnet.
- Zeroconf bei bestehendem Eintrag: bekannte MAC → Host nachführen, Abbruch `already_configured`;
  unbekannte MAC → Discovery anbieten, der Nutzer weist den ESP je Bus zu (alten Knoten ersetzen / Bus
  hinzufügen / ignorieren). Nicht mehr zugeordnete Knoten werden entfernt (stale devices). Dieselbe
  Zuweisung im Reconfigure.
- Host beim Verbinden: bevorzugt aus dem ESPHome-Eintrag mit gleicher MAC (samt Schlüssel), sonst
  `<name>.local`, sonst die gespeicherte IP.

Options-Flow: Menü „Bus und Abfrage“ (Geräte, Abfrageintervalle, Anlagendiagnose, Protokoll zur
Fehlersuche, Mehrere Instanzen), „Vor- und Rücklauf (CAN/UART)“ (Quellen, nur mit beiden Bussen, 6.3) und
„Dashboard“ (Panel, Debug-Panel, externe Werte, Info-Box, beide Busse zeigen); Aufbau in Abschnitt 13, Dashboard in
Abschnitt 10. Knoten neu zuordnen über Reconfigure.

Abfrageintervalle (CAN): jede Entity der Tabelle gehört zu einer Gruppe – Messwerte (Temperaturen,
Druck, Durchfluss, Pumpe, Ventile), Zustände (binäre Werte, Betriebsart, Fehlercode, SG-Zustand),
Einstellungen (number/select/switch) und Zähler (Energie, Laufzeiten, Systemzeit). Intervall einer
Entity: das Gruppenintervall, wenn gesetzt; sonst ihr eigener Standard (Durchfluss 10 s,
Betriebsmodus 5 s), sonst das globale Intervall (Standard 30 s).

## 5. Paketaufbau

Standardaufbau einer eigenen Integration: die Integration liegt im Repo unter
`custom_components/daikin_heat_pump_control/`, alles andere daneben. Der Marketplace installiert
diesen Ordner direkt aus dem Release-Tag (kein Zip, kein Build-Schritt).

```
custom_components/daikin_heat_pump_control/
  __init__.py, manifest.json, config_flow.py, const.py, diagnostics.py, services.yaml,
  strings.json, translations/, icons.json, quality_scale.yaml, py.typed
  bridge/        Verbindung je Knoten (aioesphomeapi), exchange-Takt, Wiederverbindung
  can/           Frame-Kodierung, Entity-Tabelle (Daten), Abfrageplaner, Schreibwarteschlange
  uart/          Protokoll I/S, Erkennung, Rahmen-Parser, Konverter, Entity-Tabelle (Daten),
                 Dampfdrucktabellen (Daten)
  logic/         berechnete Werte, Glättung, Anlagendiagnose, Abtauoptimierung, Warmwasser-Taste
  coordinator.py Zustand der CAN-Werte, Verteilung an die Entities, Schreiben
  uart_coordinator.py  Zustand der UART-Werte, Protokollerkennung, Kältekreiswerte
  sensor.py, binary_sensor.py, number.py, select.py, switch.py, button.py
  dashboard.py   Wert-IDs des Dashboards (Tabelle) und ihre Entities
  panel.py       statischer Pfad, Modul im Frontend, Panel in der Seitenleiste
  websocket.py   API für Panel und Card
  frontend/      gebautes JS + SVG-Layouts (aus frontend-src/, eingecheckt)
frontend-src/    TypeScript/Lit: Card, Panel, Editor, gemeinsame Darstellung (src/), SVG-Layouts
                 (layouts/, beim Build kopiert), Vitest (test/)
esphome/         Bridge-Komponente (components/daikin_bridge)
examples/        vollständige Bridge-YAMLs (CAN, UART, beide)
scripts/         nur Entwicklung: Erzeugung der Dampfdrucktabellen, Auswertung der Logs (6.2.1)
tests/           pytest-homeassistant, Simulator unter tests/sim/, E2E unter tests/e2e/
docs/            Einrichtung (setup/) und Migration, je Sprache
design/          dieses Dokument
data/devices/    eingeschickte Logs und Typenschilder (nur lokal, in .gitignore)
hacs.json, pyproject.toml, requirements_test.txt, .github/workflows/
```

Ablauf: Push/PR auf `main` → Workflows prüfen (Ruff, mypy, pytest mit Abdeckung ≥ 95 %,
Übersetzungen, hassfest, HACS). Veröffentlichen: Workflow `release.yml` von Hand starten („Run
workflow“, Version optional, sonst die nächste `Jahr.Monat.n` mit n ab 1 je Monat); er setzt
`version` in `manifest.json`, committet „set version to …“ auf `main`, legt den Tag (ohne `v`) an,
pusht beides und erstellt einen Release-Entwurf mit den Commits seit dem letzten Tag. Ein von Hand
gepushter Tag wird gegen die Manifest-Version geprüft und bekommt ebenfalls einen Entwurf. Der
Marketplace zeigt das veröffentlichte Release den Nutzern als Update an; nach dem Update ist ein
Neustart von HA nötig. Das gebaute Frontend (`frontend/`) wird
eingecheckt, damit der Ordner ohne Build-Schritt vollständig ist.

In `tests/` liegen keine `__init__.py` (pytest mit `--import-mode=importlib`). `custom_components/`
hat keine `__init__.py` (Namespace-Paket wie in HA). Entwicklung: der Ordner der Integration ist
per Symlink in `config/custom_components/` der HA-core-Dev-Instanz eingebunden.

Protokoll und Logik (`can/`, `uart/`, `logic/`) hängen nicht von Home Assistant ab und sind einzeln
testbar.

## 6. Funktionsumfang

### 6.1 CAN (lesen und schreiben)

- Bus 20 kbit/s, eigene Sender-ID 0x680. Byte 0 = Ziel (High-Nibble × 0x80) + Art (0 schreiben,
  1 lesen, 2 Antwort); Antwortende 0x180 (Regler), 0x300, 0x500; RoCon-Bedienteil 0x10A.
- Register kurz (Byte 2) oder lang (`FA` + 16 Bit in Byte 3–4); Daten 1 oder 2 Byte an einem Offset,
  vorzeichenbehaftet oder nicht, Teiler, Bereichsprüfung, „kein Wert“-Kennung, Wertetabellen;
  Sonderkodierungen (Leistungen in 0,01 kW, externer Fühler).
- Alle 110 Entities der Komponente außer „Heizstäbe“ (`electric_heater`, `FA 0A 20`, siehe unten)
  plus die Zusatz-Entities: berechnete Sensoren (thermische Leistung
  roh/geglättet, Spreizung roh/geglättet, COP/EER roh/geglättet, Tv−TvBH, TvBH−Tr, Vorlauf-Soll−Tv,
  `tv_max`; am Gerät
  „Wärmepumpe“, 6.3), Systemzeit und
  -datum, Taste „Warmwasser bereiten“, Schalter „Abtau-Optimierung“.
- Heizstab-Leistung `backup_heater_power` (`31 00 FA C0 F9`, Antwort von 0x180, Byte 5–6 als u16 in
  W, angezeigt in kW mit einer Stelle, `0x8000` = kein Wert; Standardintervall): die Leistung, die die
  RoCon dem Heizstab nach ihren Einstellungen zuschreibt (Info-Menü „EHS“; [Leistung WW],
  [Leistung EHS Stufe 1/2]), kein Messwert. Von Hand an der RoCon geschaltete Heizstab-Stufen sind
  nicht enthalten (bei einer Anlage beobachtet). Antworten an andere Teilnehmer
  (`22 0A FA C0 F9 …`) kommen über das Mithören an.
- **„Heizstäbe“ (`electric_heater`, `FA 0A 20`) gibt es bewusst nicht** (Entscheidung 10.12.2026),
  weder lesend noch schreibend. Das Setzen der Heizstab-Stufen im Heizbetrieb führt zu einer
  Fehlfunktion: an der eigenen Anlage stoppte die Umwälzpumpe, Durchfluss 0, Fehler E9004
  (Durchfluss), Verdichter aus; die Pumpe lief erst nach dem Zurücksetzen wieder an. Andere
  CAN-Projekte sperren das Schreiben im Heizbetrieb aus demselben Grund. Ein Eintrag aus älteren
  Versionen wird beim Start aus der Registry entfernt (`REMOVED_CAN_ENTITIES` in `__init__.py`).
  Nicht wieder einbauen.
- Abfrage: je Entity ein Intervall (Standard 30 s, einzelne kürzer, z. B. Durchfluss 10 s,
  Betriebsmodus 5 s; Gruppen Abschnitt 4), immer nur eine offene Anfrage, Busruhe wie in Abschnitt 3, verloren
  nach 3 s, das am längsten überfällige zuerst; `tv` mit `tv_max` intern alle 2 s. Fällig ist ein
  Register, wenn seit der letzten Antwort und der letzten Anfrage das Intervall vergangen ist: eine
  verlorene Anfrage zählt als Versuch, das Register wird erst nach seinem Intervall erneut angefragt
  (ein Register, das die Anlage nicht kennt, blockiert die anderen nicht). Warnung beim ersten
  Verlust, danach Debug, bis wieder eine Antwort kommt.
- Reihenfolge der nächsten Anfrage:
  1. Aufträge (Schreiben, Einzelabfragen wie die Uhr der RoCon)
  2. sichtbar und fehlend, reihum je Quelle: noch nie angefragte Werte, solange ein Dashboard
     sichtbar ist, und die fehlenden Register jedes sichtbaren Zeitprogramms (10.6)
  3. noch nie angefragte Werte
  4. fehlende Register nicht sichtbarer Zeitprogramme
  5. fällige Werte (das am längsten überfällige zuerst)
- Sichtbar: Das Dashboard (Schaubild im Panel, Card) meldet sich per `dashboard/subscribe` an,
  solange es angezeigt wird und der Browser-Tab sichtbar ist; der Reiter Zeitprogramme meldet das
  gewählte Programm (10.6). Mehrere Browser zählen zusammen.
- Systemzeit: ein Zeitstempel-Sensor aus den sechs Registern Tag/Monat/Jahr/Stunde/Minute/Sekunde
  (RoCon-Uhr als Ortszeit der HA-Zeitzone), standardmäßig deaktiviert; die Teile sind intern.
- Mithören: Antworten an andere Teilnehmer und Schreib-/Antwort-Frames des RoCon werden dekodiert
  (Änderungen am Bedienteil kommen ohne eigene Abfrage an).
- Schreiben: Abschnitt 7.
- Fehlercode (`error_code`): der Code der RoCon 1:1 als Zustand (Schlüssel aus der Tabelle,
  z. B. `e9001`, `no_error`), Attribut `code` mit der Zahl, wie die RoCon sie sendet; keine eigene
  Logik.
- Anlagendiagnose (`system_diagnosis`, eigene Entity am Gerät „Wärmepumpe“ (6.3), `sensor` mit Geräteklasse `enum`,
  Kategorie Diagnose, standardmäßig aktiv): vier Prüfungen auf Fehler, die die RoCon nicht selbst
  meldet (3-Wege-Ventil Warmwasser defekt, Bypassventil defekt, zu geringe Spreizung, fehlender
  Durchfluss) mit den Haltezeiten 10/10/20/5 min und der Mindestspreizung abhängig von Tv
  (`logic/errors.py`). Die Spreizung wird nur im Heizbetrieb mit laufendem Kompressor geprüft: Die
  Mindestspreizung ist an den Heizbetrieb angepasst; beim Warmwasser läuft die Pumpe mit hohem
  Durchfluss, 1,5–2 K Spreizung sind dort normal (Aufzeichnungen mehrerer Anlagen). Zustände `ok`, `dhw_valve_defect`, `bypass_valve_defect`,
  `low_temperature_spread`, `missing_flow`; nur der erste Befund (die erste Prüfung, deren Haltezeit
  abgelaufen ist; die folgenden laufen dann nicht). Geprüft wird, wenn sich ein Eingangswert ändert,
  und wenn eine Haltezeit abläuft (bei der nächsten Antwort danach). Fehlt ein Eingangswert
  (noch nicht gelesen, unplausibel), ist der Zustand unbekannt. Die Entity fordert ihre Eingänge
  selbst an, unabhängig vom Fehlercode; Tv und Tr kommen aus den gewählten Quellen (6.3). Quellen, Offsets
  und Grenzwerte im Options-Flow, Abschnitt „Anlagendiagnose“; Haltezeiten fest.
- Softwarestand des Reglers (an der eigenen Anlage mit dem Aufkleber der RoCon BM1 belegt,
  „BE/BM-366-02 G“):
  - Register am Regler (0x180): `FA 01 99` Softwarenummer (u16, z. B. 366), `FA 01 9A` Revision
    (u16, z. B. 2), `FA 02 4B` Index-Buchstabe (die beiden Datenbytes als ASCII, Leerzeichen
    entfernt, z. B. `20 47` → „G“), `FA C0 B4` Bedeutung unbekannt (u16 roh, z. B. 34). `0x8000`
    bedeutet „kein Wert“.
  - Interne Werte `software_number`, `software_revision`, `software_index`, `software_c0b4`;
    Abfrage über den normalen Planer mit festem Intervall 1 h (Gruppenintervalle gelten nicht; erste
    Abfrage nach dem Start wie alle Werte), unabhängig davon, ob die Entity aktiv ist; keine
    Schreibbarkeit.
  - Zusammengesetzt als Text `<Nummer>-<Revision zweistellig> <Buchstabe>` („366-02 G“); fehlt ein
    Teil (kein Wert, keine Antwort), entfällt er („366-02“), ohne Nummer gibt es keinen Text.
  - Diagnose-Entity `controller_software` („Softwarestand Regler“, Sensor ohne Einheit,
    `entity_category: diagnostic`, standardmäßig aktiv) am Gerät *Daikin CAN*, Attribute `number`,
    `revision`, `index`, `c0b4`.
  - Im Kopf jeder Aufzeichnung bzw. jedes Exports (`device.rocon_software` als Text,
    `device.rocon_c0b4` roh, 6.2.1) und in der Diagnose.
- Fehlersuche ohne Entities: Dienst `daikin_heat_pump_control.send_raw_can` (1–7 Bytes, empfangene
  Antwort als Dienstantwort), Diagnose-Download mit allen Werten und Rohdaten, Log-Level über HA.
  Der Frame geht unverändert (ohne Auffüllen) mit ID 0x680 über die Warteschlange; Antwort ist der
  erste Antwort-Frame eines anderen Teilnehmers mit demselben Register (höchstens 3 s, sonst `null`).
  Frames ohne Leseanfrage kehren nach dem Senden zurück. Optional `config_entry_id`.

### 6.2 UART (nur lesen)

- 9600 8E1, Prüfsumme = Komplement der Byte-Summe.
- Protokoll I (`03 40 <reg> <crc>`, Antwort mit Längenbyte) und S (`02 <reg> <crc>`, feste Längen),
  NAK `15 EA` (beendet die offene Anfrage als Fehlschlag).
- Das Protokoll hängt am Innengerät (dessen Platine spricht an X10A), nicht am Außengerät.
  Reihenfolge: ein in den Optionen erzwungenes Protokoll, sonst ein erkanntes, sonst das Protokoll
  des gewählten Innengeräts (6.2.1), sonst Erkennung. Mit dem Protokoll des Innengeräts entfällt die
  Erkennung beim Start; fragt das Gerät dauerhaft nicht mehr (siehe unten), wird trotzdem erkannt.
  Weicht ein erkanntes Protokoll von dem des Innengeräts ab, gilt das erkannte, und das Log warnt
  einmal (Hinweis auf eine falsche Geräteauswahl oder falsche Daten).
- Option (Options-Flow, Abschnitt „Protokoll (UART)“, zugeklappt): automatisch (Standard) /
  I / S. I oder S erzwingen ist nur ohne Innengerät mit bekanntem Protokoll erlaubt; sonst lehnt das
  Formular ab (`protocol_from_indoor`). Bei der Einrichtung wird es nicht gefragt.
- Erkennung wie die Komponente (Probe 0x60 I, 2 s, dann 0x53 S, 2 s). Das Ergebnis wird getrennt
  von der Option im Eintrag gespeichert (`uart_detected_protocol`), der Eintrag lädt einmal neu;
  danach gibt es nur die Entities des erkannten Protokolls, überzählige UART-Entities werden aus der
  Registry entfernt. Solange kein Protokoll bekannt ist (kein Innengerät mit Protokoll, noch nicht
  erkannt), gibt es keine UART-Wert-Entities (nur die Bridge-Diagnose). Ohne Antwort auf
  beide Proben fragt die Integration mit I weiter (Rückfall, nicht gespeichert); die erste gültige
  I-Antwort gilt als Erkennung. Erneut erkannt wird beim Ändern von Außengerät, Innengerät oder
  Protokoll-Option (das gespeicherte Ergebnis wird gelöscht) und wenn das gespeicherte Protokoll
  dauerhaft nicht mehr antwortet (alle abgefragten Register ausgefallen, siehe unten; höchstens alle
  10 min): ein anderes Ergebnis wird gespeichert, der Eintrag lädt neu, einmal Warnung im Log.
- Alle Entities (32 Schlüssel, 11 binär, 3 Text) mit den Varianten je Außengerät und S-Layouts;
  Konverter: Ganzzahl LE/BE, Bits, Nibble, Zieltemperaturen (/256 auf 0,1 abgeschnitten).
- Geräteprofile (Daten, kein Code): je Außengerät Kältemittel, Lüfterfaktor und je Wertegruppe
  (Register bzw. Teil eines Registers) der Status `confirmed` (durch echte Frames belegt → Entity
  angelegt und aktiv), `unconfirmed` (laut Protokoll vorhanden, aber für diese Baureihe nicht belegt →
  angelegt, standardmäßig deaktiviert) oder `absent` (gibt es nicht → nicht angelegt, z. B. 0x62 auf
  RRLQ006CAV3, Druck in 0x20 und 4-Wege-Ventil auf ERGA E). Weitere Geräte brauchen nur einen
  Tabelleneintrag. Was bei allen aufgezeichneten Außengeräten (CAV3, W1, ERGA E, RRGA D) gleich
  aufgebaut ist und stimmt – Ausstattung (0x00), Zustand (0x10 Byte 0–1), Temperaturen (0x20 Byte
  0–1, 4–5, 8–9), Ströme (0x21 Byte 0–3) und Verdichter (0x30 Byte 0, 3–4) –, ist bei jedem Außengerät
  `confirmed`, auch bei Geräten ohne Log und ohne gewähltes Außengerät. Die Lüfterdrehzahl (0x30
  Byte 1) ist eine eigene Wertegruppe, weil ihr Faktor vom Gerät abhängt; sie ist nur bei Geräten mit
  Log bestätigt. Das Bit des 4-Wege-Ventils (0x30 Byte 7, 0x80) heißt je Außengerät „Heizen“
  oder „Kühlen“: gesetzt = Heizen bei den CA-Geräten (Heizen gesetzt, Abtauen nicht); beim
  RRGA08DAV3 umgekehrt (im Heizbetrieb nicht gesetzt, beim Abtauen gesetzt, während der
  Außen-Wärmetauscher warm wird), dort bestätigt. Beim RRGA08DAV3 (Log mit Heizen, Warmwasser und
  Abtauen) sind außerdem wie beim ERGA E Lüfter und Wasser (0x62) bestätigt, dazu die Spannung (stimmt
  auch bei stehendem Verdichter); der Kühlkörper (0x20 Byte 12–13) steigt mit dem Verdichter, zeigt
  im Stillstand aber 0 und bleibt `unconfirmed`, ebenso Byte 6–7 von 0x10 (Bedeutung unklar);
  Druck in 0x20 (konstant) und Byte 8–9 von 0x10 (immer 0) fehlen; der Druck kommt wie beim ERGA E
  aus 0x62. 0x62 Byte 12 ist bei ERGA E und RRGA D das PWM-Signal der Wasserpumpe in %
  (Werkstatthandbuch der Ultra: unter 10 % volle Drehzahl, von 10 bis 84 % sinkende Drehzahl; in
  den Logs 4 % beim höchsten Durchfluss, 100 % ohne Durchfluss): `pump_pwm`, Diagnose, standardmäßig
  deaktiviert, weil der Durchfluss im Alltag mehr sagt und das Signal umgekehrt zur Drehzahl läuft.
  Andere D-Geräte bleiben wie die CA-Geräte, bis ein Log es zeigt. Werte des Innengeräts (0x60, 0x61, S-Register) sind für alle Außengeräte belegt.
  Thermische Leistung roh/geglättet gibt es nur, wenn das Profil den Durchfluss hat (aktiv wie dieser).
  Kältemitteldruck und alles daraus nur bei Geräten, deren Druckseite belegt ist (siehe unten);
  `discharge_pressure` (0x62, Seite unbelegt) entfällt. Die Zielwerte aus 0x10 sind zwei eigene
  Wertegruppen (Byte 6–7 `tgt_evap_temp`, Byte 8–9 `tgt_cond_temp`): bei den W1-Geräten
  (ERLQ016CAW1, RRLQ011CAW1) ist Byte 8–9 als Ziel-Kondensationstemperatur belegt, Byte 6–7 immer
  `0x8000` (fehlt); bei den aufgezeichneten CAV3 (RRLQ006CAV3, RRLQ008CAV3) und ERGA E ist die
  Bedeutung unklar (Byte 6–7 ~17–37 °C bzw. 42–96 °C beim ERGA08EAV3, Byte 8–9 immer 0), beide
  fehlen. Bei den aufgezeichneten CAV3 und W1 hat 0x21 keine Spannung (5 Bytes) und sie antworten auf
  0x62 mit NAK. Beim ERGA08EAV3 hat 0x21 16 Bytes: die Ströme (Byte 0–1, 2–3) sind belegt (0 A bei
  stehendem Verdichter, steigen mit der Frequenz); die Spannung (Byte 4–5) stimmt nur bei laufendem
  Verdichter (226–244 V, im Stillstand 35 V) und bleibt `unconfirmed`. 0x20 Byte 2, 6 und 10 sind
  eine eigene Wertegruppe mit drei Fühlern, die laut Installationsanleitung der HPSU compact nur die
  Außengeräte mit 11–16 kW haben: Lamellen-Wärmetauscher Eintritt (R4T, `exch_inlet_temp`),
  Ansaugtemperatur Verdichter (R3T, `suction_temp`) und Flüssigkeitsleitung Außengerät (R6T,
  `outdoor_liquid_temp`). Bestätigt bei den W1-Geräten (ERLQ016CAW1, RRLQ011CAW1); bei allen anderen
  aufgezeichneten Geräten sind die Bytes immer 0, die Gruppe fehlt dort.
- Inverter-Leistung (`inverter_power`, kW): gemessener Inverter-Primärstrom (0x21 Byte 0–1) × angenommene
  Spannung: 230 V
  bei einphasigen Außengeräten (V3), × √3 × 400 V bei dreiphasigen (W1, Strom je Phase: mit den
  Logs zweier W1-Geräte gibt das einen COP von 3,4–4,5, mit 230 V 10–14), wo die Ströme vorhanden
  sind; ohne bekanntes Außengerät keine. Ohne Leistungsfaktor, Lüfter, Pumpe und Regelung, also
  etwas zu niedrig.
- Lüfterfaktor (Drehzahl = 0x30 Byte 1 × Faktor): 100 bei den W1-Geräten und ERGA08DAV3, sonst 10;
  RRGA08DAV3 10 nach der Anzeige eines Nutzers (mit 100 zehnfach zu hoch).
- Einheiten: Kältemitteldruck bar. Durchfluss: 0x62 Byte 9–10
  liefert l/min ×10 (Register-Beschreibungen der Daikin-Geräte; echter ERGA-E-Frame 14,8 l/min ≈ CAN
  868 L/h an derselben Anlage); die Integration rechnet in L/h um (×60), gleiche Einheit wie der
  CAN-Durchfluss, die Leistungsformel bleibt dieselbe. Das Display der HPSU zeigt den RoCon-Wert
  (CAN 0x01DA) in L/h.
- Sättigungstemperatur aus dem Kältemitteldruck (absolut = gemessen + 1,01325 bar), R32 bzw. R410A je
  Außengerät. Tabelle: zur Entwicklungszeit mit CoolProp (freie Stoffwert-Bibliothek, Referenz-
  Zustandsgleichungen) in 0,1-K-Schritten erzeugt (`scripts/`, Ergebnis als Datendatei, zur Laufzeit
  keine Abhängigkeit), linear interpoliert, Bereich −65…+71 °C. Ein Test vergleicht mit der bisherigen
  1-K-Tabelle: Abweichung höchstens so groß wie deren Interpolationsfehler.
- Abfrage: eine offene Anfrage, verloren nach 3 s, jedes Register nach seinem Intervall ab der
  letzten gültigen Antwort erneut, das am längsten nicht gesendete zuerst. Regulär abgefragt werden
  nur Register, die eine aktive Entity (oder eine Berechnung für eine aktive Entity) braucht,
  Intervall 5 s. Nach 3 Fehlschlägen in Folge (NAK, keine Antwort, Prüfsummenfehler) gilt ein
  Register als ausgefallen: es wird nur noch alle 10 min angefragt, seine Werte sind `unavailable`,
  einmal Warnung im Log (Info, sobald es wieder antwortet), Zustand in der Diagnose.
- Zusatzregister (nur während einer Aufzeichnung, 10.2): weitere Register mit festem
  Intervall 60 s im selben Planer. Sie reihen sich in dieselbe Warteschlange ein (weiter genau eine
  offene Anfrage, nie gleichzeitig mit einer regulären), ändern keine Entity und keine Verfügbarkeit
  des Busses (zählen nicht für „alle Register ausgefallen“); ihre Ausfälle folgen derselben Regel
  (nach 3 Fehlschlägen alle 10 min), ohne Warnung im Log. `UartCoordinator.async_set_extra(…)` setzt
  sie, `async_clear_extra()` entfernt sie; danach fragt der Planer nur noch die regulären Register.
  Im Protokoll S hat ein Zusatzregister die in der Bestandsaufnahme gemessene Antwortlänge (der
  Parser kennt sonst nur die Längen der Tabellenregister); ohne gültige gemessene Länge wird es nicht
  abgefragt.
- Kältemitteldruck (0x20 Byte 14–15, ERGA E und RRGA D 0x62 Byte 15–16) und seine Rollen:
  - Der Sensor sitzt an einer festen Stelle des Kältekreises. Je Außengerät hält das Profil fest,
    auf welcher Seite er beim Heizen liegt (`pressure_side_heating`: `high` oder `low`); nur durch
    Logs belegt (RRLQ006CAV3, RRLQ008CAV3, ERGA08EAV3, RRGA08DAV3: `high`; ERLQ016CAW1, RRLQ011CAW1: `low`).
    Ohne belegte Seite gibt es keine Druck-Entities und nichts daraus (auch nicht bei
    Schwestermodellen derselben Baureihe).
  - Beim Abtauen und Kühlen (4-Wege-Ventil umgeschaltet) tauscht die Stelle ihre Rolle; bei
    stehendem Verdichter gleichen sich die Drücke an (keine Rolle).
  - Entities (alle standardmäßig aktiv, wo die Seite belegt ist):
    | Schlüssel | Name | Wert |
    |---|---|---|
    | `refrigerant_pressure` | Kältemitteldruck | immer der Sensor |
    | `saturation_temp` | Sättigungstemperatur | immer, aus dem Sensor |
    | `refrigerant_high_pressure` | Kältemittel-Hochdruck | der Sensor, solange er auf der Hochdruckseite liegt, sonst unbekannt |
    | `condensing_temp` | Kondensationstemperatur | Sättigung dazu, sonst unbekannt |
    | `refrigerant_low_pressure` | Kältemittel-Niederdruck | der Sensor, solange er auf der Niederdruckseite liegt, sonst unbekannt |
    | `evaporating_temp` | Verdampfungstemperatur | Sättigung dazu, sonst unbekannt |
  - Rolle: Verdichter läuft (`inv_freq` > 0), kein Druckausgleich (`press_eq` aus), Zustand aus
    4-Wege-Ventil bzw. Abtau-Bit (Heizen/Warmwasser = normal, Abtauen/Kühlen = umgekehrt; ERGA E
    ohne 4-Wege-Ventil nur über das Abtau-Bit). Fehlt
    einer der Werte, ist die Rolle unbekannt. Nach jedem Wechsel (Verdichter, 4-Wege-Ventil,
    Abtau-Bit) gilt die neue Rolle erst ab dem ersten neuen Außengeräte-Frame (das Außengerät
    aktualisiert alle ~15 s bei CAV3, ~26 s bei W1, dazwischen wiederholt das Innengerät den alten
    Frame); bis dahin unbekannt. Keine feste Wartezeit: die umgekehrte Phase dauert nur 1–5 min.
- Berechnet: thermische Leistung roh/geglättet, Spreizung roh/geglättet (am Gerät „Wärmepumpe“, mit
  Vorlauf/Rücklauf aus UART, 6.3); Unterkühlung und
  Heißgas-Überhitzung nur bei `pressure_side_heating: high`, im Heizbetrieb bzw. Warmwasser mit
  laufendem Verdichter, je neuem Außengeräte-Frame (der Flüssigkeitsfühler sitzt am
  Innen-Wärmetauscher, der nur dann Kondensator ist); sonst unbekannt. Bei `low` gibt es sie nicht.

### 6.2.1 Bestandsaufnahme der UART-Register und Gerätedaten

Ziel: aus Logs der Nutzer einen eigenen Datenbestand aller Innen- und Außengeräte aufbauen (welche
Register es gibt, welche Bytes was bedeuten, woran ein Gerät zu erkennen ist). Es werden keine Werte,
Offsets, Namen oder Gerätelisten aus anderen Projekten übernommen; eine Bedeutung wird erst
verwendet, wenn eingeschickte Logs sie belegen.

- Geräte: im Options-Flow, Schritt „Bus und Abfrage“, erster Abschnitt „Geräte“ (aufgeklappt, auch
  ohne UART) mit zwei Auswahlen, keine Freitexte:
  - Innengerät `indoor_unit` (leer erlaubt): Liste `indoor.py`, Schlüssel = Modellnummer vom
    Typenschild (Rotex HPSU compact V4/V5, z. B. `141532`, `141575-01`) bzw. Typcode neuerer Geräte
    (`RHSX08P50D`, `EHSX16P50BB`); beschriftet mit Marke, Generation, Ausführung, Speicher und
    Schlüssel. Aufgenommen werden nur Geräte, deren Typenschild vorliegt; Generationen laut den
    Rotex-Handbüchern. Je Gerät optional das UART-Protokoll (`i`/`s`), sobald Logs des Geräts es
    belegen (heute I: `141532`, `141533`, `141574-01`, `141575-01`, `EHSX16P50BB`, `EHSXB016P50A`); es bestimmt das
    Protokoll (6.2). Je Gerät, ob es die Abtauoptimierung hat (HPSU compact V4/V5; siehe
    Abtauoptimierung). Je Gerät optional der Schritt von T-WW-Soll 1–3, sobald ein Log des Geräts
    einen feineren Wert zeigt (heute `RHSX08P50D`: 0,5 °C); ohne Angabe 1 °C (siehe Plattformen).
    Je Gerät, ob die RoCon die Umwälzpumpe kennt; sonst (Logs: 0 % und Kesselpumpe aus bei
    Durchfluss) gibt es Umwälzpumpe (CAN %, UART 0x62) und Kesselpumpe (CAN) nicht, und das
    Dashboard nimmt die UART-Wasserpumpe für die Animation und zeigt sie als An/Aus im Kasten
    „Umwälzpumpe“ (Geräte in `indoor.py`). Je Gerät die Fühler der
    Wasserseite (`water_sensors`): `separate` bei HPSU compact V2/V4/V5 (Tv und Tr je an RoCon und
    A1P, eigene Fühler), `shared` bei Ultra/ECH₂O (`RHSX08P50D`, `EHSX08P50DA3`: Tv, Tr an der
    Hydro-Platine, CAN bekommt sie weitergereicht; Werkstatthandbuch Ultra, Logs von zwei Anlagen);
    es bestimmt nur die Standards von „Vor- und Rücklauf“ (6.3). Sonst steuert das Innengerät
    nichts; es steht in Diagnose und Log-Kopf (mit Beschriftung, `indoor_unit_protocol`).
  - Außengerät `outdoor_unit` (die Auswahl, nach der sich das UART-Profil richtet): mit UART Pflicht,
    ohne UART leer erlaubt und nur angezeigt.
  Der Abschnitt „Protokoll (UART)“ enthält nur noch die Protokoll-Option (6.2). Die Freitexte
  `indoor_model` / `outdoor_model` einer Vorversion fallen beim nächsten Speichern weg.
- Gespeichert wird nur der Schlüssel (`indoor_unit`, `outdoor_unit`); die Beschriftung entsteht zur
  Laufzeit aus der Liste. Regel für beide Listen: ein Schlüssel wird nie umgedeutet, umbenannt oder
  gelöscht; genauere Varianten kommen als neue Schlüssel dazu, der bisherige bleibt als allgemeiner
  Eintrag. Ein gespeicherter Schlüssel, den die Liste trotzdem nicht mehr hat, bleibt im Formular
  wählbar („<Schlüssel> (nicht mehr in der Liste)“, Text in der Systemsprache) und wird beim
  Speichern nicht verworfen. Steuert das Innengerät später etwas, braucht ein Umbenennen eine
  Migration des Eintrags.
- Bestandsaufnahme (nur UART, nur der Master; sie läuft zu Beginn jeder Aufzeichnung, 10.2,
  einen eigenen Knopf gibt es nicht):
  - Die normale Abfrage ruht; die Integration fragt nacheinander alle 256 Register 0x00–0xFF im
    erkannten bzw. gewählten Protokoll ab (I: `03 40 <reg> <crc>`, S: `02 <reg> <crc>`), immer nur
    Leseanfragen.
  - Je Register wird gespeichert: `answer` (rohe Bytes, hex), `nak` oder `none` (keine Antwort);
    gesammelt wird bis 300 ms nach dem letzten Byte, höchstens 1 s ab dem Senden (im S-Protokoll
    gibt es kein Längenbyte, daher roh statt geparst). Zusätzlich je Antwort `length` und
    `checksum_ok`: bei I aus dem Längenbyte, wenn der Frame mit `40 <reg>` beginnt und vollständig
    ist; bei S, wenn das erste Byte das angefragte Register ist: `length` = gesammelte Bytes ohne
    Register und Prüfsumme, das letzte Byte als Prüfsumme (SumAndInvert wie bei I). Sonst fehlen
    beide. `length` ist bei beiden Protokollen die Länge der Nutzdaten.
  - Dauer: 256 × (Antwort ~0,1–0,3 s bzw. 1 s ohne Antwort), höchstens etwa 5 min; Fortschritt im
    Panel, Abbrechen möglich. Danach läuft die normale Abfrage weiter, in einer Aufzeichnung
    zusätzlich mit den Registern, die geantwortet haben (Zusatzregister, 6.2 und 10.2).
  - Das Ergebnis liegt im Store `daikin_heat_pump_control.<entry_id>.survey` (übersteht Neustarts,
    wird mit dem Eintrag entfernt), steht in der Diagnose und im Log-Export. Eine Instanz ohne
    Master-Status hat keins (die Anfragen sendet nur der Master).
  - Jedes Register erscheint auch im Debug-Log (Ereignisse `survey_answer`, `survey_nak`,
    `survey_none` mit `register`). `UartCoordinator.async_start_survey` meldet `{"progress",
    "total"}` je Register, am Ende `{"done": true, "survey": …}` oder `{"aborted": "cancelled" |
    "not_master" | "unavailable"}`; sie startet nicht bei `busy`, `not_master`, `no_protocol` (noch
    kein Protokoll bekannt bzw. Erkennung läuft) oder `unavailable`.
- Kopf des Log-Exports (`device` neben `lines`): Version der Integration, je Bridge Firmware,
  ESPHome-Version, Busse; Innengerät (`indoor_unit`, `indoor_unit_name`); Außengerät;
  Protokoll-Option und erkanntes Protokoll; Master ja/nein/– (3.1); Softwarestand des Reglers
  (`rocon_software`, `rocon_c0b4`, 6.1; `null` ohne CAN oder solange nicht gelesen); die
  Bestandsaufnahme (Zeitpunkt, Protokoll und je Register das Ergebnis). Ihn liefert `debug/info` als `device`. Der Debugger zeigt ihn nicht in der Liste;
  er steht im Export und am Anfang der Kopie (drei Textzeilen; ohne Bestandsaufnahme der Hinweis,
  dass sie zu Beginn jeder Aufzeichnung läuft). Endet eine Aufzeichnung, liest das Panel den
  Kopf neu. Eine importierte Datei bringt ihren eigenen Kopf mit.
- Auswertung (nicht Teil der Integration): eingeschickte Exporte liegen unter `data/devices/` im Repo
  (per `.gitignore` ausgeschlossen, also nicht veröffentlicht). `scripts/analyze_logs.py` liest alle
  `*.json` und `*.json.gz` darunter (rekursiv) und schreibt einen Bericht in Markdown (stdout oder
  `--out`):
  - je Gerätekombination (Innengerät, Außengerät, Protokoll, Softwarestand des Reglers; bei Logs
    einer Vorversion der Freitext des Innengeräts) die Dateien;
  - die Bestandsaufnahmen nebeneinander: je Register Antwort (Länge) / NAK / keine, Unterschiede
    zwischen Geräten hervorgehoben;
  - je Register aus dem aufgezeichneten Verkehr (UART-RX-Frames, auch der Zusatzregister, 10.2) je
    Byte der Nutzdaten: konstant (Wert) oder veränderlich (Bereich, Anzahl verschiedener Werte),
    zusätzlich getrennt nach Heizen, Warmwasser, Abtauen und Bereitschaft aus den dekodierten
    Zuständen derselben Datei.
  Daraus werden die Geräteprofile von Hand gepflegt.
- Später, wenn die Logs Unterschiede zwischen Innengeräten belegen: Innengerät im Geräteprofil (heute
  nur das Außengerät) und die Erkennung des Geräts aus belegten Kennungs-Bytes. Bis dahin genügt die
  Auswahl des Innengeräts.

### 6.3 Gemeinsame Logik

- Glättung (Leistung, Spreizung, COP, EER): gleiches Verhalten wie die Komponenten (Nachführung
  höchstens alle 10 s, auf 0,01 gerundet), neu umgesetzt. Roh (Momentanwert, Schlüssel `…_raw`) und
  geglättet sind beide eigene Entities, beide standardmäßig aktiv; von der Integration deaktivierte
  Einträge aktiviert sie beim Start (Nutzer-Deaktivierungen bleiben).
- COP und EER (`logic/cop.py`, Werte der Wasserseite): thermische Leistung (roh, aus Tv, Tr und
  Durchfluss) ÷ elektrische Leistung in kW; COP beim Heizen und Warmwasser (`heating`, `hot_water`,
  `heating_hot_water`), EER beim Kühlen (`cooling`, Kälteleistung = −thermische Leistung). Elektrische
  Leistung: die externe Entity aus den Optionen (Einheit nach HA umgerechnet, Zustandsänderungen
  rechnen neu), sonst `inverter_power` von UART (wird dafür abgefragt); ohne beide keine
  COP/EER-Entities. Geglättet = Glättung von roh, beginnt nach jeder unbekannten Phase neu.
  - Unbekannt mit Attribut `reason`: `compressor_off` (Verdichter aus oder unbekannt), `defrost`
    (CAN-Betriebszustand `defrosting` oder UART-Abtau-Bit), `mode` (andere Betriebsart, auch für die
    nicht passende der beiden Kennzahlen), `no_power` (eine Leistung unbekannt oder ≤ 0), und während
    der Wartezeit `start`, `defrost` bzw. `mode_change` mit `valid_at` (Zeitpunkt, ab dem der Wert
    kommt).
  - Wartezeit 10 min (fest) nach jedem Verdichterstart, nach dem Ende eines Abtauens und nach jedem
    Wechsel der Betriebsart (auch Heizen ↔ Warmwasser, Heizen ↔ Kühlen); sie beginnt, sobald der
    Zustand wieder gültig ist, ein neues Ereignis startet sie neu. Am Ende der Wartezeit rechnet ein
    Timer neu.
  - Lücke: Sind Verdichter oder Betriebsart unbekannt (Neustart von HA, Neuladen, Verbindung zur
    Bridge weg), ist der Wert unbekannt ohne `reason`, die Wartezeit läuft weiter. Läuft der
    Verdichter danach in derselben Betriebsart, kommt der Wert ohne neue Wartezeit; dauert die Lücke
    länger als 5 min, gilt sie als Verdichterstopp. Der Stand (Betriebsart, Grund, Ende der Wartezeit,
    zuletzt gesehen) steht im Store `daikin_heat_pump_control.<entry_id>.cop`: nach jeder Änderung der
    Wartezeit, beim Beenden von HA und beim Entladen des Eintrags mit dem aktuellen Zeitpunkt. Ohne
    gültigen Stand gilt der Start von HA wie ein Verdichterstart.
- Abtauoptimierung: Beim Abtauen stellt die HPSU den Bypass sonst auf einen Teil (etwa 30–50 %),
  dann fließt Wärme aus dem Speicher in die Heizflächen. Im Betriebsmodus „Sommer“ steht der Bypass
  beim Abtauen auf 100 %, das Speicherwasser bleibt im Speicher; das gilt nur, solange T-Frostschutz
  „Aus“ ist.
  - Ablauf: Bei Abtauen aus Heizen/Warmwasser in heizähnlichem Modus (Heizen, Absenken, Auto 1/2) auf
    „Sommer“ stellen und den Modus merken; nach dem Abtauen (→ Heizen, → Warmwasser, → Standby) den
    gemerkten Modus zurückstellen. Ohne gemerkten Modus stellt sie nichts zurück, nie „Bereitschaft“.
    Auf „Sommer“ stellt die Optimierung nur, wenn T-Frostschutz „Aus“ ist (Attribut `active` am
    Schalter); das Zurückstellen läuft immer.
  - T-Frostschutz ändert die Integration nie selbst. Ist der Schalter an und T-Frostschutz nicht
    „Aus“, gibt es eine Reparatur-Meldung (`defrost_antifreeze`). „Beheben“ erklärt, was die
    Optimierung tut (Sommer → Bypass 100 %, die Speicherwärme bleibt im Speicher) und warum sie gerade
    nicht wirkt, und bietet zwei Wege: „T-Frostschutz ausschalten“ (vorher sachlich die Folge: die
    Frostschutzfunktion schaltet die Umwälzpumpe bei Kälte nicht mehr ein; nötig nur, wenn
    wasserführende Teile frostgefährdet liegen, im frostfreien Gebäude ohne Nachteil; dann
    T-Frostschutz auf „Aus“, nur als Master) oder „Abtauoptimierung ausschalten“ (T-Frostschutz
    bleibt). Sie verschwindet, sobald T-Frostschutz „Aus“ oder der Schalter aus ist.
  - Je Innengerät (Geräte, oben): HPSU compact V4 und V5 haben den Schalter, Standard an; Ultra (V6)
    und alle anderen gewählten Innengeräte haben keine Optimierung und keinen Schalter (eine
    vorhandene Entity wird entfernt); ohne gewähltes Innengerät gibt es den Schalter, Standard aus.
  - Der Schalter übersteht Neustarts, solange der Nutzer ihn gestellt hat; sonst gilt der Standard.
  - Der gemerkte Modus steht im Store (`defrost_saved_mode` in `daikin_heat_pump_control.<entry_id>`),
    denn die RoCon meldet nach einem Neustart nur das „Sommer“ der Optimierung. Die ersten Werte von
    Modus und Betriebszustand nach dem Start oder nach einem Verbindungsverlust gelten nicht als
    Änderung des Nutzers: steht der Modus auf „Sommer“ und ist ein Modus gemerkt, stellt die
    Optimierung ihn zurück, sobald nicht mehr abgetaut wird (während des Abtauens erst an dessen
    Ende); jeder andere Modus verwirft den gemerkten.
- Abtau-Statistik (`logic/defrost_stats.py`, Werte der Wasserseite, Store
  `daikin_heat_pump_control.<entry_id>.defrosts`):
  - Ein Abtauvorgang beginnt mit dem Betriebszustand `defrosting` (CAN), ohne CAN mit dem Abtau-Bit
    von UART (ohne beides keine Statistik). Gezählt am lokalen Tag des Beginns, die Dauer kommt am
    Ende dazu; länger als 30 min gilt als verpasstes Ende (Anzahl ja, Dauer nein). Ein beim Neustart
    laufender Vorgang läuft weiter.
  - Nachtragen (`defrost_import.py`, einmal je Eintrag, Merker `imported` im Store): aus den
    Zuständen im Recorder die Abtauvorgänge vor dem ersten eigenen Zählen (`since`). Quellen: der
    eigene CAN-Betriebszustand (ohne CAN das Abtau-Bit von UART) und, für die Zeit vor dessen erstem
    Zustand, der Betriebszustand der bisherigen CAN-Komponente aus der Zuordnung der
    Statistik-Übernahme (Texte „defrosting“, „Abtauen“, „Defrosting“, „Sbrinamento“). „unknown“ und
    „unavailable“ ändern nichts. Von diesen Vorgängen sind nur Anzahl und Dauer bekannt.
  - Gespeichert: je Tag Anzahl und Dauer (400 Tage), Summen gesamt, die letzten 200 Vorgänge mit
    Beginn, Dauer, Außentemperatur am Beginn, Rücklauf am Ende und ob der Modus „Sommer“ war
    (Abtau-Optimierung).
  - Zeiträume: heute, dieser Monat, letzte 30 Tage (gleitend), Heizsaison ab 1. Juli, gesamt.
    Entities je Zeitraum: Anzahl (`defrost_count[_today|_month|_30_days|_season]`) und Zeit in min
    (`defrost_time…`); die Gesamtwerte `total_increasing` (Statistik), die Zeiträume ohne
    `state_class`. Dazu `last_defrost` (Zeitstempel des Beginns, Attribute Dauer, Außentemperatur,
    Rücklauf am Ende, optimiert). Um Mitternacht rechnet ein Timer die Zeiträume neu.
  - WebSocket `defrosts/subscribe`: Zeiträume (Anzahl, Sekunden), Beginn der Heizsaison, die letzten
    30 Tage, die letzten 50 Vorgänge, laufender Vorgang; bei jeder Änderung.
  - Dashboard: die Abtauvorgänge von heute (Wert-ID `defrost_count_today`) als Flocke (kalt-blau) und
    Zahl (Textfarbe) ohne Feld im Verdampfer, waagerecht mittig, knapp unter der Oberkante; die
    Lamellen des Verdampfers beginnen darunter; nur im Modus Heizen und Automatik 1/2 (ohne
    Modus der Regelung, also nur UART: immer) und mit bekanntem Wert; Klick öffnet das More-Info. Panel: Reiter „Abtauen“ mit Tabelle der
    Zeiträume (Anzahl, Zeit, Mittel), Balken je Tag (30 Tage) und Tabelle der letzten Vorgänge.
- Warmwasser bereiten: T-WW-Soll 1 auf 70 °C, nach der Bestätigung den alten Wert zurück.
- Wenn CAN und UART beide laufen, bleiben die Messwerte beider Busse getrennt erhalten (wie heute);
  die Werte der Wasserseite (unten) gibt es nur einmal.
- Werte der Wasserseite (Gerät „Wärmepumpe“): alles, was aus Tv, Tv<sub>BH</sub> und Tr abgeleitet ist,
  gibt es genau einmal, an einem eigenen Gerät „Wärmepumpe“ (Identifier `<entry_id>_heat_pump`):
  Spreizung (roh/geglättet), thermische Leistung (roh/geglättet), COP und EER (roh/geglättet, 6.3),
  Tv−Tv<sub>BH</sub>, Tv<sub>BH</sub>−Tr,
  Vorlauf-Soll−Tv, TV-Maximum (`tv_max`) und die Anlagendiagnose. Am CAN- und UART-Gerät bleiben die
  Messwerte selbst; Unterkühlung, Heißgas-Überhitzung, Drücke und Temperaturen nach Rolle
  (Kältekreis) bleiben am UART-Gerät.
  - Hintergrund: Bei V4/V5 messen CAN (RoCon: t<sub>V1</sub>, t<sub>R1</sub> im FLS) und UART (A1P:
    t<sub>V2</sub>, t<sub>R2</sub>) Vor- und Rücklauf mit eigenen Fühlern. In den Logs der Nutzer
    weicht je Anlage entweder Tv oder Tr ab, um bis zu 1,2 K (CAN − UART bei fünf Anlagen: dreimal
    Tr +0,7…+1,2 K, zweimal Tv +0,7…+1,2 K; bei einer davon belegt über Tv<sub>BH</sub> = Tr bei
    Warmwasser mit Bypass 100 %: t<sub>R1</sub> zu hoch). Alle übrigen
    Werte stimmen überein oder gibt es nur auf einem Bus: Tv<sub>BH</sub> ist ein Fühler (A1P, an CAN
    weitergereicht, ±0,1 K), Vorlauf-Soll ±0,1 K, Speichertemperatur t<sub>DHW1</sub>/t<sub>DHW2</sub>
    ≤ 0,5 K, Durchfluss über UART nur beim ERGA. Bei ECH₂O/Ultra lesen beide Busse dieselben Fühler
    (alle Werte ±0,1 K). Zwei Pakete abgeleiteter Werte brächten nur zwei leicht verschiedene
    Rechnungen derselben Messung.
  - Vor- und Rücklauf (Options-Flow, eigener Menüpunkt „Vor- und Rücklauf (CAN/UART)“, nur mit
    beiden Bussen): je Größe Tv (`flow_source`), Tr (`return_source`) und Tv<sub>BH</sub>
    (`tvbh_source`) die **Quelle** (`can`/`uart`), je eine Auswahlliste mit dem Namen der Größe;
    was die Quelle bewirkt, erklärt die Beschreibung des Schritts einmal (keine Texte je Feld). Gerechnet und im Dashboard als Hauptwert gezeigt wird immer der Wert der Quelle.
    Bei einem Wert in der Abweichung (Tv oder Tr) kann so je Größe der Fühler gewählt werden, der
    stimmt.
  - Beide Busse im Dashboard (Options-Flow, Schritt „Dashboard“, drei Schalter „… : beide Busse
    zeigen“ unter den Schaltern der Panels, nur mit beiden Bussen): je Größe an/aus
    (`flow_show_other`, `return_show_other`, `tvbh_show_other`); an zeigt unter dem Wert der Quelle
    den Wert des anderen Busses mit Bus-Kennung. Die Quelle lässt sich nicht ausblenden.
  - Standards je Innengerät (`water_sensors`, gelten, solange die Option nicht gespeichert ist):
    `separate` und ohne Innengerät: Quelle CAN, anderer Bus an (Tv, Tr, Tv<sub>BH</sub>); `shared`:
    Quelle UART, anderer Bus aus (CAN aus, derselbe Fühler doppelt). Alle Felder bleiben änderbar.
  - „Anderen Bus zusätzlich anzeigen“ wirkt nur auf das Dashboard (zweite Zeile mit Bus-Kennung),
    nie auf die Entities. Ob eine Entity neu angelegt aktiv ist, hängt nur vom Innengerät ab:
    getrennte Fühler (`separate`) und ohne Innengerät beide Busse aktiv; gemeinsame Fühler (`shared`)
    der CAN-Wert deaktiviert, außer er ist die Quelle (derselbe Fühler doppelt). Die Quelle ist immer
    aktiv. Eine von der Integration deaktivierte Entity, die nach dieser Regel aktiv ist, schaltet die
    Integration beim Laden wieder ein (wie bei allen Entities, die standardmäßig aktiv geworden
    sind); was der Nutzer ausgeschaltet hat, bleibt aus. Eine deaktivierte Entity des anderen Busses
    wird nicht abgefragt.
  - Ist die Entity einer Quelle in HA deaktiviert, wird weiter mit ihr gerechnet (intern
    abgefragt), kein stiller Wechsel; Reparatur-Meldung „Quelle deaktiviert“ je Größe mit „Beheben“:
    Quelle auf den anderen Bus stellen (wenn dessen Entity aktiv ist) oder die Entity wieder
    aktivieren. Geprüft beim Start und bei jeder Registry-Änderung dieser Entities; erledigt sich
    von selbst, sobald die Quelle wieder aktiv ist.
  - Alle anderen Eingänge – Durchfluss, Vorlauf-Soll, Speichertemperatur, Betriebsart, Verdichter,
    Mischer- und Bypassstellung – kommen von CAN (bei Anlagen nur mit UART aus UART, soweit
    vorhanden). Liefert eine gewählte Quelle nichts (Bus weg, Wert fehlt), sind die davon
    abhängigen Werte unbekannt; kein Ausweichen auf den anderen Bus.
  - Jeder Wert des Pakets hat die Attribute `flow_source`, `return_source` und `tvbh_source`
    (soweit er Tv, Tr bzw. Tv<sub>BH</sub> nutzt), damit ein Sprung im Verlauf nach dem Umstellen
    erklärbar bleibt.
  - Die Offsets der Anlagendiagnose gelten für den Fühler der jeweiligen Quelle (Offset TV für die
    Vorlauf-Quelle, Offset TR für die Rücklauf-Quelle, Offset TVBH für Tv<sub>BH</sub>).
  - TV-Maximum: aus der Vorlauf-Quelle; bei CAN wie bisher (`tv` intern alle 2 s), bei UART ist
    0x61 dann 2 s statt 5 s nach seiner Antwort wieder fällig (das Innengerät liefert Tv bei jeder
    Abfrage frisch, belegt bei 5 s); mit den übrigen Registern dazwischen etwa alle 2–3 s.
  - Glättung, Formeln und Prüfungen wie bisher, nur mit den Eingängen der Quellen.
  - Migration: Die Werte des Pakets übernehmen die unique_ids der CAN-Entities (bei Anlagen nur mit
    UART die der UART-Entities), damit Verlauf und Statistik weiterlaufen; sie wechseln ans Gerät
    „Wärmepumpe“. Die jeweils doppelten Entities des anderen Busses werden aus der Registry
    entfernt.

### 6.4 Diagnose je Knoten

Am Bridge-Gerät je ESP, Kategorie Diagnose: WLAN-Signal, IP, SSID, Laufzeit, freier Heap, größter
Block, Reset-Grund, Firmware-Version (ESPHome + Bridge), Verbindung (binary_sensor), Überläufe der
Puffer je Bus; mit CAN zusätzlich Busstatus, Sende-/Empfangsfehler, Arbitration lost, Busfehler,
Sendeabbrüche, verpasste Frames, Empfangsüberläufe (die vier standardmäßig aus; nur soweit der
CAN-Treiber sie liefert), Bus-Off. Werte
aus `daikin_bridge_info`, abgefragt alle 60 s. „Schreibvorgänge heute“ gehört zum Gerät „Daikin CAN“.

## 7. Schreiben

Die RoCon legt per CAN geänderte Einstellungen vermutlich im EEPROM ab (begrenzte Schreibzyklen). Die
Integration schreibt wie die Komponente heute und sperrt nichts; ein Budget legt der Aufrufer fest
(z. B. eine übergeordnete Regelung).
- geschrieben wird nur bei echter Änderung (nach Rundung auf die Schrittweite bzw. den nächsten
  erlaubten Wert des Registers);
- danach sofort zurücklesen; der Zustand der Entity folgt der Rückmeldung der Wärmepumpe (nicht
  optimistisch);
- Schreibwünsche von HA gehen in dieselbe Warteschlange wie die Abfragen (Busruhe gilt auch für sie);
- Diagnose-Sensor „Schreibvorgänge heute“ am CAN-Gerät (Kalendertag in der HA-Zeitzone, Zeitpunkte im
  Store, übersteht Neustarts; Attribute: Anzahl je Entity).

Umsetzung (Teil 3):
- Ein Schreibauftrag geht der Abfrage vor; die Bridge bekommt den Schreib-Frame (Byte 0 = Ziel des
  Lesebefehls mit Art 0, Byte 1 = 0, übrige Datenbytes 0) zusammen mit dem Lesen desselben Registers.
  Bestätigt ist er durch die Antwort auf dieses Register, die nach dem Senden des Schreib-Frames
  eintrifft (mitgehört oder auf die eigene Anfrage).
- Der Dienstaufruf (number/select/switch) wartet auf diese Bestätigung. Fehler als
  `HomeAssistantError` mit übersetztem Text: nicht gesendet (`write_not_sent`), keine Rückmeldung
  nach 3 s (`write_not_confirmed`), anderer Wert gemeldet (`write_rejected`, mit dem gemeldeten Wert),
  Bus nicht verfügbar (`bus_unavailable`). Unerlaubte Werte: `ServiceValidationError`.
- Gezählt wird jeder tatsächlich gesendete Schreib-Frame: aus HA, aus der Logik (Abtauoptimierung,
  Warmwasser-Taste) und über `send_raw_can` (Attribut `raw`).
- Store `daikin_heat_pump_control.<entry_id>`: Zeitpunkte der Schreibvorgänge des Tages und der
  Schalter „Abtau-Optimierung“; wird mit dem Eintrag entfernt.
- `heating_curve_adaptation` (gelesen von 0x300) bleibt vorerst nur lesbar: die Komponente schreibt
  mit Byte 0 = 0x30 (Ziel 0x180), konsistent wäre 0x60 (Ziel 0x300). Wird am Ende mit der echten
  Anlage geprüft und dann umgesetzt (Teil 6).

## 8. Entities und Namen

- `has_entity_name`; Gerätenamen „Daikin CAN“ / „Daikin UART“ → neue IDs `sensor.daikin_can_<name>`,
  `sensor.daikin_uart_<name>`, gleich ob ein oder zwei ESPs; Diagnose am Bridge-Gerät
  `sensor.daikin_bridge_<esp-name>_<name>`.
- unique_id: `<entry_id>_<bus>_<schlüssel>` (Schlüssel = stabiler Name aus der Komponente, z. B.
  `tv`, `temperature_outside`).
- Standardmäßig aktiv oder nicht: HA übernimmt den Standard nur beim ersten Anlegen einer Entity.
  Wird ein Wert später standardmäßig aktiv (z. B. weil ein Profil ihn nach einem Log bestätigt),
  aktiviert die Integration beim Start jede eigene Bus-Entity (CAN, UART, Gerät „Wärmepumpe“), die
  sie selbst deaktiviert angelegt hat (`disabled_by: integration`) und die jetzt standardmäßig aktiv
  ist; danach werden ihre Werte abgefragt. Vom Nutzer deaktivierte Entities (`disabled_by: user`)
  bleiben aus; wird ein Wert später standardmäßig inaktiv, bleibt eine aktive Entity aktiv. HA lädt
  den Eintrag nach dem Aktivieren einmal neu (nach 30 s, HA-Verhalten).
- Zustände sprachunabhängig (HA-Standard):
  - Text-Sensoren → `sensor` mit Geräteklasse `enum`; Zustand ist ein Schlüssel (`heating`,
    `hot_water`, `defrosting`, Fehlercodes `e9001` …), Anzeige übersetzt.
  - Auswahlen mit Text-Optionen (Betriebsmodus, SG-Modus, HK-Funktion, Gebäudedämmung …) → `select` mit
    übersetzten Optionen.
  - Zahlen-Einstellungen (Raumsoll 1–3, T-WW-Soll 1–3 …) → `number` mit Min/Max/Schritt wie im
    RoCon-Handbuch; jeder Wert in diesem Raster ist erlaubt, andere werden auf den nächsten Schritt
    gerundet (keine festen Wertelisten). Raumsoll 1–3: 5–40 °C in 0,5 °C; T-WW-Soll 1–3: 35–70 °C
    in 1 °C, hat das gewählte Innengerät einen Schritt (Geräte, oben), dann in diesem Schritt.
    Ausnahme: Wertelisten mit Text-Eintrag (T-Frostschutz, Heizgrenze Tag/Nacht, T_HK-Umschaltung,
    jeweils mit „Aus“) bleiben `select`; Optionen `off` und die Zahlenwerte, angezeigt mit Einheit.
  - Ein/Aus-Einstellungen (1× Warmwasser, Raumthermostat, Abtau-Optimierung …) → `switch`;
    Flüsterbetrieb hat drei Stufen (Aus/An/Nur nachts) und bleibt `select`.
- Kategorien: Hauptsteuerung ohne Kategorie (Betriebsmodus, Raumsoll 1–3, T-WW-Soll 1–3,
  1× Warmwasser, Flüsterbetrieb, SG-Modus), alle übrigen Einstellungen „Konfiguration“.
- Namen de/en/fr/it aus den Beispielen der CAN-Komponente, bereinigt (Umlaute, Sprachmischung,
  Schreibweise). HA bildet die entity_id aus dem Namen in der Systemsprache.
- Geräteklassen, Einheiten, Zustandsklassen und Genauigkeit korrekt gesetzt.

## 9. Wechsel der Firmware auf einem Knoten

Während der Tests wechselt der Nutzer zwischen Bridge-Firmware und bisheriger Firmware.
- Die Zuordnung eines Knotens hängt an seiner MAC-Adresse, nicht an der Firmware.
- Meldet ein zugeordneter Knoten keine Bridge-Aktionen (bisherige Firmware), werden die Entities seiner
  Busse `unavailable`, die Integration meldet das einmal im Log und als Repair-Issue
  („keine Bridge-Firmware“) und prüft bei jeder Wiederverbindung erneut.
- Sobald der Knoten wieder die Bridge-Firmware meldet, laufen die Busse ohne Zutun weiter; das
  Repair-Issue verschwindet.
- Die bisherigen ESPHome-Entities und die der Integration bestehen nebeneinander (unterschiedliche
  IDs: `hpsu_…` bzw. `daikin_…`), es gibt keine Konflikte.

### 9.1 Übernahme der bisherigen Messdaten

Die Langzeit-Statistiken (Stundenwerte) der bisherigen ESPHome-Entities werden auf Wunsch zu den
neuen Entities übernommen. Der genaue Verlauf der letzten Tage (`states`) wird nicht übernommen.

Zuordnung alt → neu nur über das Manifest der bisherigen Firmware (`rotex_can_manifest`,
`rotex_uart_manifest`: Schlüssel → Name der Entity in der YAML des Nutzers). Solange die bisherige
Firmware läuft, liest die Integration das Manifest und sucht die Entities in der Registry
(unique_id `<MAC>/0/sensor/<Name>`, MAC = Knoten). Die Zuordnung kommt in den Store, damit sie nach dem
Flashen der Bridge erhalten bleibt. Ohne Manifest wird nichts übernommen; es wird nichts aus Namen
oder IDs erraten und nichts von Hand zugeordnet. Wer schon geflasht hat, flasht vorübergehend die
neueste bisherige Firmware.

Ablauf: Gibt es Stunden zu übernehmen, meldet die Integration ein Repair-Issue „Bisherige Messdaten
übernehmen“ (geprüft beim Einrichten und nach dem Erfassen alter Entities). Der Dialog zeigt eine Vorschau (Wert, Quelle, Zeitraum, Stunden), der Nutzer bestätigt,
die Integration schreibt über den Recorder. Danach verschwindet das Issue; es lässt sich auch
verwerfen.

Regeln beim Schreiben: nur Stunden vor der ersten eigenen Stunde der neuen Entity (nichts wird
überschrieben, ein zweiter Lauf ändert nichts); mehrere Quellen nacheinander, jede bis zum Beginn
der nächsten; Einheiten, die nur anders heißen (°C/K bei Differenzen), werden übernommen, andere
nicht; Zähler bekommen eine fortlaufende Summe ohne Sprung beim Wechsel.

Empfehlung an den Nutzer (README, Release-Notizen): bisherige Komponenten auf die neueste Version
aktualisieren, Integration einrichten, erst dann die Bridge flashen.

## 10. Dashboard (Panel und Card)

- Logik neu in TypeScript/Lit, Build im Repo (`frontend-src/`, Ergebnis nach `frontend/`), mit Tests.
  Die drei SVG-Layouts des bisherigen Dashboards werden als Dateien übernommen und angepasst.
- Die Integration stellt das JS und die drei SVG-Layouts über einen statischen Pfad bereit und lädt das
  Modul im Frontend (`add_extra_js_url`) – die Card ist damit ohne Lovelace-Ressource verfügbar.
- **Panel** in der Seitenleiste (abschaltbar im Options-Flow), **Card** `custom:daikin-heat-pump-card`
  für eigene Dashboards; beide nutzen dieselbe Darstellung. Der Nutzer wählt, was er nutzt.
- Größe im Panel und in einer Card in einer Panel-Ansicht: im Hochformat (`orientation: portrait`,
  gleich welche Breite) füllt das Schaubild die sichtbare Höhe unter der Kopfleiste und lässt sich
  seitlich scrollen; im Querformat passt es ganz hinein (volle Breite, höchstens die sichtbare
  Höhe, dann mittig). Sichtbare Höhe = `100dvh` (ohne die Adressleiste mobiler Browser) minus
  Kopfleiste minus die Ränder, unter die die App zeichnet (Statusleiste, Navigationsleiste:
  `--safe-area-inset-top/bottom` von HA, sonst `env(safe-area-inset-…)`); Panel und Card nutzen
  dieselbe Berechnung (`VISIBLE_HEIGHT` in `view.ts`), das Panel im Querformat zusätzlich minus
  seinen Innenabstand.
- Zoom ebenda (nicht in einer Card zwischen anderen): zwei Finger im Schaubild vergrößern nur das
  Schaubild (um den Punkt zwischen den Fingern, `zoom.ts`; von der Größe, bei der das ganze
  Schaubild in die Breite passt – im Hochformat unter 1×, dann mittig –, bis 4×; Werte nahe 1×
  rasten auf 1× ein), nicht die Seite; Kopfleiste,
  Menü und Dialoge von HA bleiben normal groß. Ein Finger scrollt (im Zoom in alle Richtungen).
  Zurück durch Aufziehen bzw. Zusammenziehen bis 1× oder den Knopf „1:1“ unten rechts, der nur im Zoom erscheint;
  ein neues Layout und eine neue Fensterbreite (Drehen) setzen den Zoom zurück, eine neue Höhe allein nicht (Adressleiste). Der Browser-Zoom
  wird dort mit `touch-action: pan-x pan-y` und, für Safari, den `gesture*`-Ereignissen verhindert.
- Größen messen (für Meldungen zu abgeschnittenen Ansichten): ein Doppeltipp auf das Symbol des
  Bypassventils (nicht auf seinen Wert) zeigt oben links Bildschirm, Fenster, sichtbare Höhe,
  `100dvh`, Kopfleiste, die Ränder (HA und `env`), die Höhe der Ansicht und des Schaubilds und die
  App; ein Tipp auf den Kasten schließt ihn.
- Keine Entity-Zuordnung in Card oder Panel: alles Inhaltliche wird zentral in der Integration
  eingestellt, damit jede Ansicht dasselbe zeigt.
  - Bus-Werte automatisch: WebSocket-Befehl `daikin_heat_pump_control/entities` liefert Wert-ID →
    entity_id (unabhängig von Sprache und Umbenennungen), dazu die externen Werte und die Info-Box.
  - Wert-IDs nach Bedeutung, ohne Bus (`tv`, `tr`, `error_code`, `cop`, …); sie stehen in den
    SVG-Attributen `data-run-map`/`data-temp-vars` und in der WebSocket-Antwort, die Element-IDs der
    SVGs bleiben. Liefern CAN und UART denselben Wert, gilt CAN; UART nur, wenn es den Wert per CAN
    nicht gibt oder kein CAN eingerichtet ist (fest, keine Einstellung). Ausnahme: TV, TVBH und TR
    zeigen in der ersten Zeile den Wert der Quelle und in einer zweiten Zeile den des anderen
    Busses (`tv_uart`, `tvbh_uart`, `tr_uart`; die IDs bleiben, auch wenn der zweite Wert von CAN
    kommt), wenn „anderen Bus zusätzlich anzeigen“ an und dessen Entity aktiv ist (6.3); sonst
    bleibt sie leer. Beide Zeilen nennen links vor dem Wert ihren Bus („CAN“/„UART“, halbe Größe der
    Beschriftung, auf der Grundlinie des Werts; aus `buses` der WebSocket-Antwort: Wert-ID → Bus, nur
    mit beiden Bussen),
    damit beim Umstellen der Quelle klar bleibt, welcher Bus oben steht und gerechnet wird. Ist die Entity der Quelle deaktiviert, bleibt die erste Zeile leer (Reparatur-
    Meldung, 6.3).
  - Externe Werte (elektrische Leistung, Raum-Ist, Raum-Soll, Heißgas am Kondensator,
    Heizstab-Leistung; eine gewählte Entity hat Vorrang vor `backup_heater_power` von CAN): Options-Flow, Schritt „Dashboard“, Abschnitt „Werte aus anderen Entities“,
    je Wert ein Entity-Selector (Domain und Geräteklasse eingeschränkt). Reihenfolge des Schritts:
    Panel, Debug-Panel, „COP anzeigen“, die drei
    Schalter „beide Busse zeigen“ (nur mit beiden Bussen), Abschnitt „Werte aus anderen Entities“,
    Info-Box.
  - Spreizung, thermische Leistung, COP und EER: das Schaubild zeigt immer den Momentanwert
    (`…_raw`); ohne ihn (Entity deaktiviert) den geglätteten mit „~“ davor („~3,5 K“, „COP: ~3,7“).
    Ein Klick öffnet das More-Info des geglätteten Werts, ohne ihn das des gezeigten; in der Zeile
    „Leistung: … / … kW“ gilt das für die thermische Leistung, die elektrische öffnet sich selbst.
    Die frühere Option `smoothing` (geglättet / Momentanwert / beides) entfernt die Migration auf
    Minor-Version 5.
  - Elektrische Leistung: die gewählte externe Entity, sonst die Inverter-Leistung von UART (6.2,
    geschätzt); ohne beide keine.
  - COP: die Entities `cop`/`cop_raw` der Wasserseite (6.3); beim Kühlen (Betriebszustand `cooling`)
    zeigt dieselbe Zeile den EER („EER:“, Entities `eer`/`eer_raw`). Unbekannt „---“, in der
    Wartezeit mit der Restzeit aus `valid_at` („COP: --- · 8 min“, Minuten aufgerundet). Schalter
    „COP anzeigen“ (`show_cop`, Standard an): an steht der COP in der Info-Box fest nach der Leistung
    (nach der letzten gewählten Zeile von thermischer und elektrischer Leistung, ohne beide am Ende);
    in der Auswahl der Info-Box gibt es ihn nicht. Ohne elektrische Leistung keine COP-Zeile. Ein
    Klick öffnet die geglättete COP- bzw. EER-Entity. Ältere Einträge (Minor-Version 4): Option `external_cop`
    entfällt; `show_cop` an, wenn der COP unter den Zeilen der Info-Box stand (oder keine Zeilen
    gespeichert waren), sonst aus; `cop` fällt aus den Zeilen. Raum-Ist und Raum-Soll nehmen auch ein Thermostat (`climate`): das
    Dashboard zeigt dann dessen Attribut `current_temperature` bzw. `temperature` (bei `heat_cool`
    `target_temp_low`–`target_temp_high`) in der Temperatureinheit von HA, ohne Wert „---“; ein Klick
    öffnet den Thermostat-Dialog.
  - Leistungen (thermische und elektrische Leistung, Heizstab-Leistung) zeigt das Dashboard immer in
    kW mit einer Nachkommastelle, gleich welche Einheit die Entity hat (W, kW, MW; eine Einheit in HA
    umgestellt oder ein Stromzähler in W). Andere oder fehlende Einheiten bleiben wie sie sind.
  - Info-Box (welche Werte, Reihenfolge): ebenfalls im Options-Flow, Schritt „Dashboard“. Paare
    teilen sich eine Zeile, wenn beide gewählt sind (Platz des zuerst gewählten): Fehlercode und
    Diagnose („Status: … / …“), thermische und elektrische Leistung („Leistung: … / … kW“, gemeinsame
    Einheit einmal), Raum-Ist und -Soll („Raum: … / … °C“); jeder Wert mit eigenem More-Info und
    eigener Farbe. Normalwerte passen in allen Sprachen ungekürzt; was über den Rand ginge (lange
    Fehler- und Befundtexte), endet mit „…“, der volle Text steht im More-Info.
- Card-Editor nur für die Darstellung: Layout hell/dunkel/petrol oder automatisch nach Dark-Mode,
  Animationen an/aus, Hintergrund/Box/Text.
- Inhalt wie heute: Schema mit allen Werten, Info-Box, Animationen (Lüfter, Verdichter,
  Pumpe, Kältemittel- und Wasserfluss, 4-Wege-Ventil, Mischer/Bypass-Klappen), Farben nach Temperatur,
  Layouts hell/dunkel/petrol, Hintergrund/Box/Text anpassbar, Klick → More-Info.
- Logik über Zustandsschlüssel (`heating`, `cooling`, …) statt Texte, Anzeige über die HA-Übersetzung;
  Fehlercode und Anlagendiagnose rot bei Fehler bzw. Befund; Texte de/en/fr/it.

Umsetzung (Teil 5):

- Wert-IDs: eine Datentabelle in Python (`dashboard.py`, Wert-ID → CAN-Schlüssel, UART-Schlüssel); „CAN
  zuerst“ ergibt sich daraus. Paare nach Bedeutung englisch benannt:

  | Wert-ID | CAN | UART |
  |---|---|---|
  | `temperature_outside` | `temperature_outside` (RoCon-Fühler) | `outdoor_temp` (Luftfühler Außengerät) |
  | `ta2` | `ta2` | – |
  | `tv` / `tr` / `tvbh` | `tv` / `tr` / `tvbh`, wenn Quelle CAN | `tv` / `tr` / `tv_bh`, wenn Quelle UART |
  | `tv_uart` / `tr_uart` / `tvbh_uart` | wenn Quelle UART | wenn Quelle CAN; je nur mit „anderen Bus zusätzlich anzeigen“ |
  | `target_supply_temperature` | `target_supply_temperature` | `supply_setpoint` |
  | `temperature_spread` / `temperature_spread_raw` | Gerät „Wärmepumpe“ (geglättet / Momentanwert; Quellen 6.3) | – |
  | `thermal_power` / `thermal_power_raw` | Gerät „Wärmepumpe“ (geglättet / Momentanwert; Quellen 6.3) | – |
  | `cop` / `cop_raw` / `eer` / `eer_raw` | Gerät „Wärmepumpe“ (6.3) | – |
  | `flow_rate` / `circulation_pump` | `flow_rate` / `circulation_pump` | `flow_rate` / `circulation_pump` |
  | `pump_running` | `status_kesselpumpe` | `water_pump` |
  | `compressor_running` | `status_kompressor`, nur ohne UART | `inv_freq` (> 0 = läuft), hat Vorrang |
  | `water_pressure` | `water_pressure` | – |
  | `hot_water_temperature` | `tdhw1` | `dhw_temp` |
  | `hot_water_setpoint` | `target_hot_water_temperature_1` | `dhw_setpoint` |
  | `dhw_mixer_position` / `bypass_valve` | `dhw_mixer_position` / `bypass_valve` | – |
  | `backup_heater_power` | `backup_heater_power` (externe Entity hat Vorrang) | – |
  | `error_code` / `operating_mode` | `error_code` / `operating_mode` | – |
  | `system_diagnosis` | Gerät „Wärmepumpe“ (Anlagendiagnose, Quellen 6.3) | – |
  | `room_thermostat` | `room_therm` (Einstellung Raumthermostat) | – |
  | `mode_of_operating` | `mode_of_operating` | `mode_of_operating` |
  | `liquid_temperature` | `tliq` | `t_liq` |
  | `dhw_run` | `dhw_run` (Taste) | – |
  | `expansion_valve`, `four_way_valve`, `pressure_equalization`, `evaporator_temperature`, `hot_gas_temperature`, `discharge_superheat`, `subcooling`, `fan_speed`, `outdoor_fans`, `compressor_speed` | – | `exv`, `4_way_valve`, `press_eq`, `exch_temp`, `temp_after_compr`, `discharge_superheat`, `subcooling`, `fan_speed`, `outdoor_fans`, `inv_freq` |
  | `condensing_temperature`, `refrigerant_high_pressure`, `evaporating_temperature`, `refrigerant_low_pressure` | – | `condensing_temp`, `refrigerant_high_pressure`, `evaporating_temp`, `refrigerant_low_pressure` (Rollen aus 6.2) |

  Externe Werte: `electric_power`, `room_temperature`, `room_setpoint`, `hot_gas_condenser`,
  `backup_heater_power`. Info-Box zur Auswahl: `error_code`, `system_diagnosis`, `operating_mode`,
  `mode_of_operating`, `room_thermostat`, `thermal_power`, `electric_power`,
  `room_temperature`, `room_setpoint` (Standard: alle, in dieser Reihenfolge; `cop` über „COP
  anzeigen“). Eine gespeicherte Auswahl ohne `system_diagnosis` bekommt
  die Zeile einmal direkt nach `error_code` (sonst an den Anfang; Migration des Eintrags auf
  Version 1.2), ebenso `room_thermostat` nach `mode_of_operating` (Version 1.3). Die Zeile zeigt kurz „Diagnose: OK“ (sonst passt der Wert nicht in den Kasten), ein Befund ist rot wie ein Fehlercode. Passt die HA-Übersetzung eines Zustands nicht in den Kasten, nimmt das
  Dashboard einen eigenen kurzen Text (nur dort, die Entity bleibt): Betriebsart `hot_water` →
  „Warmwasser“ / „Hot water“ / „Eau chaude“ / „Acqua calda“ statt „Warmwasserbereitung“ usw.
- Knopf „Warmwasser bereiten“ (Wert-ID `dhw_run`, CAN-Taste `dhw_run`): eigener Kasten mit Rahmen wie
  die Wertkästen, unter „Speicher“ und „Soll“ über deren ganze Breite; nur mit der Taste (CAN). Der Knopf zeigt den Text in der
  Akzentfarbe (nicht fett); Doppelklick bzw. Doppeltipp (zwei Klicks innerhalb von 400 ms) löst
  `button.press` aus, ohne Rückfrage; ein einzelner Klick tut nichts (kein More-Info). Danach immer eine kurze
  Meldung (`hass-notification`): „Warmwasser wird bereitet“ bzw. der Fehler (z. B. nicht Master), in
  der Sprache des Nutzers (Übersetzung der Ausnahme der Integration, sonst Home Assistants Text).
  Ist die Taste nicht verfügbar (`unavailable`), steht die Zeile wie ein nicht verfügbarer Wert da
  und löst nichts aus; `unknown` (noch nie gedrückt) ist ein normaler Zustand der Taste.
- Quelle eines Werts: die CAN-Entity, wenn sie in der Registry steht und nicht deaktiviert ist
  (`hidden` zählt als vorhanden), sonst die UART-Entity unter derselben Bedingung, sonst fehlt der Wert
  in der Antwort und das Schema zeigt ihn nicht. Kein Umschalten zur Laufzeit: eine `unavailable`
  CAN-Entity bleibt die Quelle. Der Befehl liest die Registry bei jedem Aufruf; Card und Panel fragen
  beim Verbinden und bei `entity_registry_updated` neu an.
- WebSocket-Befehle (nur mit geladenem Eintrag, sonst Fehler `not_loaded`):
  - `daikin_heat_pump_control/entities` → `{"entities": {Wert-ID: entity_id}, "info": [Wert-IDs]}`
    (externe Werte sind in `entities` enthalten; `info` = gewählte Info-Zeilen in Reihenfolge);
  - `daikin_heat_pump_control/panel_config` → `{"config": {…}}` (Darstellung des Panels, leer = Standard);
  - `daikin_heat_pump_control/panel_config/set` (nur Admins) mit `config`; geprüft wie die
    Card-Darstellung.
- SVG-Layouts als `frontend/daikin_glass_{light,dark,petrol}.svg`: die Wert-Rechtecke tragen
  `data-value="<Wert-ID>"`, die Symbole mit More-Info `data-more-info="<Wert-ID>"`, `data-run-map` und
  `data-temp-vars` nennen Wert-IDs, das 4-Wege-Ventil vergleicht mit `heating`/`cooling`. Die zweite
  Zeile von Vorlauf, Vorlauf-BH und Rücklauf trägt `tv_uart`/`tvbh_uart`/`tr_uart` (Wert des anderen
  Busses); beide Zeilen tragen `data-tag="bus"`, die Kästen haben links eine Spalte für den
  Bus-Hinweis (`data-tag-x`, `data-tag-shift`, `data-tag-y`: Versatz auf die Grundlinie des Werts,
  halbe Differenz der x-Höhen von Roboto); links vor dem Hinweis ein schmaler Rand, rechts der
  übliche Rand der Kästen; ohne sichtbaren Hinweis (nur ein
  Bus) rücken die Werte in die Mitte des ganzen Kastens; fehlende Werte
  werden ausgeblendet. Ein Test prüft: jede Wert-ID kommt in jedem SVG vor und umgekehrt.
- Kästen mit Wort-Spalte (Kältekreis): ohne Kopfzeile; jede Zeile nennt links ihren Wert (Übersetzung
  `row.<Wert-ID>` des gerade gezeigten Werts), die Werte stehen am Dezimaltrennzeichen untereinander;
  ein Text ohne Trennzeichen („---“, „n. v.“) beginnt dort. Im SVG `data-words` (x der Wort-Spalte),
  `data-word-gap` und `data-sep` an der Gruppe. Das Layout ist für das längste Wort aller Sprachen
  breit genug; die Karte misst im Browser die sichtbaren Zeilen in der Sprache des Nutzers und macht
  den Kasten so schmal wie Wort + Lücke + Wert (`data-anchor="right"`: der rechte Rand bleibt). Kästen: Kondensat (Kondensat, Unterkühlung), Heißgas (Heißgas,
  Überhitzung), Heißgas am Kondensator, Außen-Wärmetauscher („Verdampfer“: Wärmetauscher =
  `evaporator_temperature`, Verdampfung, Niederdruck) und Plattenwärmetauscher („Kondensation“:
  Kondensation, Hochdruck). Bezeichnungen nach den Rotex-Handbüchern (Variante B der Mockups).
- Kältekreis-Seiten: Kondensation und Hochdruck gehören zum Plattenwärmetauscher, Verdampfung und
  Niederdruck zum Außen-Wärmetauscher (nur die Rollenwerte aus 6.2). Eine Zeile, deren Wert unbekannt
  ist, wird ausgeblendet, ohne bekannten Wert der ganze Kasten. Läuft der Kreis umgekehrt (Abtauen,
  Kühlen), tauschen die beiden Kästen diese Werte. Im SVG: `data-reverse` am `<svg>` (Regel wie in
  `data-run-map`, hier 4-Wege-Ventil = `cooling`), an den Rechtecken `data-value-reversed`. Welche
  Werte es gibt, folgt allein aus den Entities (Außengerät mit belegter Druckseite, 6.2); das
  Frontend kennt keine Geräte.
- Lüfter: die Zahl der Lüfter des Außengeräts (`outdoor_fans`, UART 0x00). Ab 2 zeigt das Schema
  zwei Lüfter (mehr nie), sonst (1, unbekannt, ohne UART) einen, vertikal mittig vor dem
  Außen-Wärmetauscher. Die Linie vom Kasten „Lüfter“ führt zu dem einen bzw. zum unteren Lüfter. Im
  SVG zwei Gruppen `fans-one` und `fans-two`, in `data-run-map` `fans-two` = `outdoor_fans` ≥ 2
  (Modus `ge`: Zahl ≥ Wert); das CSS blendet die Gruppe und die Linie mit derselben Klasse ein bzw.
  aus.
- Layout-Generator `frontend-src/layout-generator/` (Node, ESM): `boxes.js` (Tabelle aller Kästen:
  Position, Zeilen mit Wert-ID, Beispieltext für die Breite, Verbindungslinien), `schema.js`
  (Zeichnung, CSS, `data-run-map`/`data-temp-vars`/`data-reverse`), `themes.js` (Farben je Layout).
  Die Breite eines Kastens mit Wort-Spalte passt zum längsten Namen in allen Sprachen (aus
  `src/translations/*.json`, Roboto-Breiten in `roboto_widths.json`).
  `npm run layouts` schreibt `frontend-src/layouts/daikin_glass_*.svg`; `npm run layouts:check`
  (CI) prüft, dass die eingecheckten Layouts dem Generator entsprechen; `node
  layout-generator/build.js --preview <Ordner>` schreibt Layouts mit Beispieltexten zum Ansehen.
  Die Layouts werden nur über den Generator geändert.
- Darstellung (Card und Panel gleich): Layout `auto` (Standard; hell/dunkel nach `hass.themes.darkMode`),
  `light`, `dark`, `petrol`; `animations` (Standard an; `false` hält alle Animationen an, das Layout
  pausiert sie über `svg[data-animations="off"]`); `background {show, color [r,g,b], opacity 0–100}`, `box {fill, fill_opacity,
  border, border_opacity}`, `text {value_color, label_color}`. Gespeichert werden nur Abweichungen vom
  Layout. Der Card-Editor (ha-form) bearbeitet genau diese Felder.
- Panel: `panel_custom.async_register_panel`, URL `daikin-heat-pump`, Icon `mdi:heat-pump`, Titel in
  der Systemsprache (`hass.config.language`: Wärmepumpe / Heat pump / Pompe à chaleur / Pompa di
  calore, sonst Heat pump; ändert sich erst nach Neuladen des Eintrags), `require_admin=False`.
  Registriert beim Einrichten des Eintrags, wenn die Option `show_panel` (Standard an) gesetzt ist,
  entfernt beim Entladen. Ein Zahnrad (nur Admins) öffnet den Card-Editor in einem Dialog; die
  Darstellung des Panels gilt für alle Nutzer und liegt im Store
  `daikin_heat_pump_control.<entry_id>.panel` (wird mit dem Eintrag entfernt).
- Bereitstellung: statischer Pfad `/daikin_heat_pump_control/frontend` (in `async_setup`, einmal je
  HA-Start), `add_extra_js_url` mit `frontend/daikin-heat-pump.js?v=<Manifest-Version>-<Hash>` (Hash über
  alle Dateien in `frontend/`, beim HA-Start berechnet); die SVGs werden neben dem Modul mit derselben
  Query geladen. So lädt der Browser geänderte Layouts trotz langer Cache-Header, auch ohne neue
  Version.
- Veraltete Seite: Über einen HA-Neustart bleiben offene Seiten (Browser, Companion-App) mit dem alten
  Modul stehen. `entities` und `debug/info` liefern die Kennung `<Version>-<Hash>` (`frontend`, einmal
  je HA-Start festgehalten, gleich der Query des Moduls); weicht sie von der Query des laufenden Moduls
  ab, zeigen Karte, Panel (Schaubild) und Debugger oben den Hinweis „… wurde aktualisiert“ mit der
  Schaltfläche „Neu laden“ (lädt die Seite neu). Ohne Query (Entwicklung) oder ohne `frontend` kein
  Hinweis. Kein automatisches Neuladen.
- Options-Flow: Einstieg ist ein Menü mit „Bus und Abfrage“ (bisheriges Formular), „Vor- und
  Rücklauf (CAN/UART)“ (6.3; die Beschreibung des Dashboard-Schritts verweist dorthin) und
  „Dashboard“ (`show_panel`, je externer Wert ein Entity-Selector mit Domain/Geräteklasse, Info-Box als
  `SelectSelector` mit `multiple` im Dropdown-Modus; Reihenfolge = Reihenfolge der Auswahl, weil
  core 2026.11 `reorder` im SelectSelector-Schema nicht erlaubt – offen: auf `reorder` umstellen,
  sobald core es erlaubt). Jeder Punkt speichert für sich und übernimmt die
  übrigen Optionen unverändert.
- Texte: Zustände, Optionen, Einheiten und Entity-Namen aus HA (`hass.formatEntityState` usw.); im
  Bundle (`frontend-src/src/translations/{de,en,fr,it}.json`) nur Schema-Beschriftungen,
  Info-Präfixe und die Texte von Editor und Panel. Sprache aus `hass.locale.language`
  (`de-CH` → `de`), Rückfall `en`.
- Build: Vite im Library-Modus, ein ES-Modul `frontend/daikin-heat-pump.js` ohne Hash, Lit
  mitgebündelt; Node-Version in `frontend-src/.nvmrc` und `package.json` (`engines`), Lockfile
  eingecheckt. CI-Job `frontend`: `npm ci`, Lint (ESLint, Prettier), Vitest, Build, danach
  `git diff --exit-code` auf `frontend/`.

### 10.1 Debug-Panel

Anforderung: die Kommunikation wie in den Logs der bisherigen Komponenten mitlesen, ohne ESPHome-Log
und ohne Firmware-Änderung; live, aus einer eigenen Aufzeichnung oder aus der Datei eines anderen
Nutzers, als Log und als Kennlinien.

- Option `show_debug_panel` im Schritt „Dashboard“ des Options-Flows, direkt unter `show_panel`,
  Standard aus. Ist sie an, registriert die Integration ein zweites Panel: URL `daikin-debugger`,
  Titel „Debugger“ (in allen Sprachen), Icon `mdi:bug`, `require_admin=True`, und führt den
  Datenbestand (10.4).
- Die Log-Zeilen entstehen in der Integration: sie bekommt jeden CAN-Frame (gesendet und empfangen)
  und jedes UART-Stück mit ESP-Zeitstempel und dekodiert sie selbst. Die Bridge bleibt unverändert.
  Zeilen entstehen, solange jemand zuhört: der Datenbestand bei laufender Aufnahme (10.4) oder eine
  Aufzeichnung (10.2); sonst keine (keine Last).
- Eine Zeile: `bus`, `dir` (`rx`, `tx`, `event` oder `calc`), `time` (HA-Uhr in ms, aus dem ESP-Zeitstempel
  zurückgerechnet), `esp` (ESP-Zeit in ms), bei Frames `data` (hex; CAN zusätzlich `can_id`), dazu
  `values` (dekodierte Werte: `key`, `name` = Übersetzungsschlüssel des Entity-Namens oder leer,
  `value` als Text mit Einheit, `unconfirmed: true` bei einem Wert eines Zusatzregisters, den das
  Profil nur als unbestätigt kennt; die Liste zeigt dahinter „(?)“) und bei Ereignissen `event` mit
  `key`/`register`/`count`.
  Berechnete Werte (`calc`): bei jedem Austausch mit der Bridge, in dem sich berechnete Werte eines
  Busses geändert haben, eine Zeile `dir: "calc"` mit diesen Werten (`values` wie oben, Einheit und
  Nachkommastellen wie die Entity, `name` = Übersetzungsschlüssel der Entity), ohne `data`. Das sind
  die Werte, die die Integration zu der Zeit gerechnet hat: CAN thermische Leistung und Spreizung
  (roh und geglättet), die Differenzen, TV-Maximum, Anlagendiagnose, COP und EER (roh und geglättet,
  unbekannt „—“), Anzahl und Zeit der Abtauvorgänge je Zeitraum (der Beginn des letzten folgt aus den
  Anzahlen); UART thermische Leistung und Spreizung (roh und geglättet), Unterkühlung,
  Heißgas-Überhitzung, Druck und Sättigung nach Rolle (Hoch-/Niederdruck). Nur die aktiven Werte;
  ältere Logs haben keine `calc`-Zeilen. Der Kopf nennt mit `electric_power`, ob es eine elektrische
  Leistung gibt; nur dann bietet die Werteliste COP und EER an.
- Zustand der Integration (`dir: "state"`, `debug_state.py`): Eine Aufzeichnung enthält alles, was
  während der Aufzeichnung eine Entity beeinflusst; der Debugger zeigt es, wie es war, und rechnet
  nichts nach.
  - Zeile ohne `esp` und ohne `data`, `bus` = Bus der Wasserseite, `values` wie oben mit leerem
    `name` (der Debugger benennt die Schlüssel selbst): `defrost_optimization` (Schalter),
    `defrost_optimization_active` (wirksam, T-Frostschutz „Aus“), `defrost_saved_mode` (gemerkter
    Modus, „—“ ohne), `master`, `clients`, `bridge_<Name>` (Verbindungszustand), `cop_reason` /
    `eer_reason`, `external_<Wert-ID>` (Zustand der Entity aus den Optionen mit Einheit, beim
    Thermostat das Attribut wie im Dashboard) und `option_<Schlüssel>` (jede Option außer den
    externen Entities, Listen mit Komma).
  - Der Bus-Log hält den Zustand: ein neuer Zuhörer (Aufzeichnung, Datenbestand, Panel) bekommt zuerst
    eine Zeile mit allen Einträgen, danach nur Änderungen. Gelesen wird alle 5 s, solange jemand
    zuhört, und sofort bei einer Änderung einer externen Entity. Eine Änderung der Optionen lädt den
    Eintrag neu; die neuen Werte kommen dann als Zeile.
  - Debugger: eigene Gruppe „Integration“ in der Werteliste (nur, wenn es solche Werte gibt); Ein/Aus
    und Text als Zeitleiste, Zahlen als Kennlinie; der Filter „Berechnet“ gilt auch für diese Zeilen.
  - Ältere Logs haben keine `state`-Zeilen.
  Ereignisse: `unknown` (CAN-Frame ohne abgefragten Wert), `implausible`, `no_answer`,
  `no_read_back`, `checksum` (S-Frame mit falscher Prüfsumme, trotzdem genutzt), `dropped`
  (verworfene UART-Bytes, auch I-Frames mit falscher Prüfsumme), `nak`, `short_payload`, `overflow`
  (Pufferüberlauf der Bridge), `detection` (UART-Bytes während der Protokollerkennung bzw. beim
  Mitlesen ohne Protokoll).
- Die Seite ist eine Ansicht auf den Datenbestand der Integration (10.4); der Browser hält nur, was
  er gerade zeigt. Von oben:
  1. Quellen-Leiste: was die Ansichten zeigen (Quelle, Zeilen, Zeitraum des Bestands) und die
     Aktionen (Aufnahme Start/Stopp, Als Aufzeichnung speichern, Importieren, Exportieren, Leeren
     bzw. Zurück zu Live); bei einem Import der Geräte-Kopf der Datei (6.2.1), sonst unter dem
     Reiter Log wie bisher.
  2. Zeitraum: Filter der Ansicht auf den Bestand, gemeinsam für beide Reiter (10.4).
  3. Reiter „Kennlinien“ und „Log“ (Standard „Kennlinien“, gewählter Reiter im Browser gemerkt).
  4. „Aufzeichnungen“ (Ablage, 10.2) und „CAN-Nachricht senden“ (10.3), aufklappbar.
- Reiter Log: Checkboxen CAN und UART (reine Anzeigefilter des Logs; ein Bus, der
  nicht eingerichtet ist und im Bestand fehlt, ist gesperrt), Textfilter (findet auch Schlüssel und
  Frames; sucht im Backend), „Berechnet“ (`calc`-Zeilen zeigen, Standard an; Filter im Backend),
  „Neueste zuerst“ (Standard an), „Kopieren“ (Kopf und die geladenen
  Zeilen in der Reihenfolge der Liste), die Liste (10.4). Checkboxen, „Berechnet“ und „Neueste
  zuerst“ merkt sich der Browser (`localStorage`, Schlüssel `daikin_heat_pump_control.debugger`).
- Werte heißen in Log und Kennlinien immer mit dem Entity-Namen aus den Übersetzungen der
  Integration (`component.<domain>.entity.<platform>.<key>.name` über `hass.localize`, in der
  Sprache des Nutzers, nicht der in HA umbenannte Name), ohne Übersetzung mit dem Schlüssel der
  Werte-Tabelle (z. B. `defrost_operation`, zugleich `translation_key` und Ende der unique_id
  `<entry_id>_<bus>_<key>`). Die Zeilen tragen immer den Schlüssel. Ereignistexte im Bundle
  (de/en/fr/it).
- Dateiformat (Export, Aufzeichnung, Import): JSON, gzip-komprimiert, mit `format` =
  `daikin_heat_pump_control.debug_log`, `version` 1, `exported`, `device` (Kopf mit Gerätedaten und
  Bestandsaufnahme, 6.2.1) und `lines` (älteste zuerst, eine Zeile je Textzeile); Aufzeichnungen
  zusätzlich `recording`, `contents`, `goals`, `master` (10.2). `version` ist die Version des
  Dateiformats: Neue Felder ändern sie nicht (ob eine Datei ein Feld hat, zeigen das Feld selbst und
  `device.integration`); sie steigt nur, wenn ein vorhandenes Feld wegfällt oder seine Bedeutung
  ändert. Import und Auswerteskript lesen jede Version bis zur eigenen und übergehen unbekannte
  Felder.
- WebSocket (nur Admins): `daikin_heat_pump_control/debug/info` → `{"buses": ["can", "uart"],
  "device": {…}, "dev": bool}` (eingerichtete Busse, Kopf 6.2.1, Entwicklungsinstanz 10.3; ohne
  geladenen Eintrag Fehler `not_loaded`); alles Weitere 10.2 und 10.4.

### 10.2 Aufzeichnungen

Anforderung: CAN und UART über Stunden aufzeichnen (z. B. bis ein Abtauvorgang dabei ist), ohne dass
das Debug-Panel offen bleibt und ohne die Liste im Browser zu füllen.

- Im Debug-Panel ein Knopf „Aufzeichnungen“ (die Ablage), der einen umrahmten Bereich auf- und zuklappt
  (Zustand im Browser gemerkt, `daikin_heat_pump_control.recordings`). Läuft eine Aufzeichnung,
  zeigt schon der Knopf „● HH:MM:SS“. Zeiten in der Liste: Beginn im Format der Sprache, zweistellig
  mit Sekunden, Dauer `HH:MM:SS`.
- Im Bereich: Höchstdauer 1, 10 oder 30 min, 1, 2, 5, 12 oder 24 h (Standard 24 h), Ziele als
  Kästchen „Warmwasserbereitung“, „30 min Heizen“, „Abtauen“ (keines, eines oder mehrere; Standard
  alle drei; beides gemerkt), ein Knopf „Aufzeichnung starten“ (gesperrt, solange eine läuft; der Start leert den
  Datenbestand und schaltet dessen Aufnahme an, 10.4), Liste der Aufzeichnungen (Beginn, Dauer,
  Zeilen, Größe, Grund des Endes, Inhalt, „TX / Master“ ja/nein mit Erklärung als Tooltip;
  Laden in den Datenbestand (10.4; die geladene ist markiert, ihr Knopf „Geladen“ gesperrt),
  Herunterladen, Löschen mit Rückfrage). Die laufende Aufzeichnung ist die oberste Zeile: Laufzeit,
  Zeilen, „läuft bis …“ (mit Fortschritt der Bestandsaufnahme), als Inhalt die Zählung bzw. mit
  Zielen die Checkliste der gewählten Ziele, und der Knopf „Aufzeichnung beenden“.
- Master (`master`, jede Aufzeichnung): ja, solange diese Instanz Master aller verbundenen Bridges
  ist (Master-Status wie in 3.1; nur nein zählt, unbekannt etwa nach einem kurzen Neuverbinden
  nicht; beim Start und bei jeder Prüfung des Zustands); einmal nein bleibt nein, denn dann fehlen
  die Anfragen (TX) der anderen Instanz. Steht in der Liste und am Ende der Datei; ältere
  Aufzeichnungen zeigen „–“.
- Die Integration zeichnet auf (`recording.py`, `Recordings` je Eintrag): sie hört auf alle
  eingerichteten Busse (10.1), unabhängig von offenen Panels und der Aufnahme des Datenbestands.
  Höchstens eine Aufzeichnung gleichzeitig.
- Beim Start läuft eine Bestandsaufnahme (6.2.1), wenn diese Instanz sie starten kann (UART, Master,
  Protokoll bekannt, keine andere läuft); sonst enthält der Kopf die gespeicherte. Der Kopf wird
  geschrieben, sobald sie fertig ist; die Zeilen warten so lange.
- Zusatzregister (Ziel: Heizen, Warmwasser und Abtauen mit möglichst allen Registern des Geräts):
  - Nach der Bestandsaufnahme dieser Aufzeichnung sind Zusatzregister alle Register mit gültiger
    Antwort, die nicht regulär
    abgefragt werden. Regulär = was die aktiven Entities brauchen (6.2); eine vom Nutzer
    deaktivierte Entity macht ihr Register also zum Zusatzregister. Gültig: I mit `length` und
    `checksum_ok`; S mit `length` (das erste Byte ist das Register), `checksum_ok` wird nicht
    verlangt, weil S-Frames mit falscher Prüfsumme wie im Normalbetrieb genutzt werden (Ereignis
    `checksum`). NAK, „keine Antwort“ und Antworten ohne `length` zählen nicht.
  - Sie laufen mit festem Intervall 60 s im UART-Planer (6.2) bis zum Ende der Aufzeichnung (jeder
    Grund, auch Entladen und Stopp von HA); danach nur noch die regulären Register.
  - Ohne Bestandsaufnahme dieser Aufzeichnung (kein UART, nicht Master, Protokoll unbekannt, eine
    andere läuft, abgebrochen) gibt es keine Zusatzregister; die gespeicherte ältere Bestandsaufnahme
    wird dafür nicht genutzt. Der Grund steht in der Datei.
  - Log-Zeilen der Antworten wie bei regulären Registern (roh, `data`). Kennt die Tabelle Werte in
    dem Register für das Profil und Protokoll (Status `confirmed` oder `unconfirmed`), stehen sie
    dekodiert in `values`, mit `unconfirmed: true` bei unbestätigten Werten. Ein Zusatzregister ändert
    keine Entity; Zusatzregister ohne Tabellenwerte erscheinen nur roh.
  - Nur UART. Beim CAN gibt es keine Bestandsaufnahme und keine Zusatzregister.
  - Datei: `recording.extra` = `{"registers": ["00", "10", …], "interval_s": 60}` bzw.
    `{"registers": [], "skipped": "<Grund>"}` (`no_uart`, `not_master`, `no_protocol`, `busy`,
    `unavailable`, `cancelled`), geschrieben mit dem Kopf. Liste: in der Zeile der laufenden Aufzeichnung unter
    „läuft bis …“ „+ n Zusatzregister (1/min)“.
- Datei: Zeilen alle 10 s angehängt an `<config>/daikin_heat_pump_control/recordings/<id>.part`
  (id = Startzeit UTC `YYYYMMDDTHHMMSSZ`), am Ende komprimiert zu `<id>.json.gz` im Format des
  Exports. Zusätzlich im Kopf `recording` (`started`, `minutes`, `goals_wanted`, `extra`) und am
  Ende nach `lines`: `contents`, `goals` (nur mit Zielen) und `master`. Die Liste liegt
  im Store `daikin_heat_pump_control.<entry_id>.recordings`; Dateien und Liste werden mit dem Eintrag
  entfernt.
- Ziele (`goals_wanted`: `hot_water`, `heating`, `defrost`; `logic/recording_goals.py`): ohne Ziel
  endet die Aufzeichnung nach der Höchstdauer. Mit Zielen endet sie (`complete`), sobald alle
  gewählten erfasst sind: ein ganzer Durchlauf Warmwasser, 30 min Heizen am Stück mit laufendem
  Verdichter, ein ganzer Durchlauf Abtauen; ein beim Start schon laufender Durchlauf zählt nicht.
  Abtauen ist nur nötig, solange die Außentemperatur unter 7 °C liegt (ohne bekannte
  Außentemperatur immer). Danach läuft die Aufzeichnung noch 20 min nach. Die Höchstdauer gewinnt
  immer: sie beendet auch den Nachlauf und eine Aufzeichnung mit offenen Zielen (`done`). Zustände
  aus CAN (Betriebsart, Verdichter, Außentemperatur), sonst aus UART (Betriebsart, 3-Wege-Ventil,
  Abtau-Bit, Verdichterdrehzahl, Außentemperatur). Die Zeile zeigt eine Checkliste der gewählten
  Ziele; die Datei enthält `recording.goals_wanted` und am Ende `goals`. Ältere Aufzeichnungen mit
  `until_complete: true` gelten als alle drei Ziele.
- Inhalt (`contents`, jede Aufzeichnung, `RecordingContents`): während der Aufzeichnung gezählt aus
  denselben Zuständen – Minuten Heizen mit laufendem Verdichter, Durchläufe und Minuten Warmwasser
  und Abtauen (ein beim Start laufender Durchlauf zählt mit; ein unbekannter Zustand behält den
  letzten). Steht in der Liste und am Ende der Datei; `null`, solange kein Bus den Zustand kennt.
  Ältere Aufzeichnungen ohne `contents` zeigen „–“.
- Ende: nach der Höchstdauer (`done`, Anzeige „vollständig“; mit offenen Zielen „Höchstdauer
  erreicht, Ziele offen“), Ziele erreicht (`complete`), per Knopf (`stopped`, „abgebrochen“), beim Entladen
  des Eintrags oder Stopp von Home Assistant (`restart`, „unterbrochen“), bei weniger als 100 MB
  frei auf der Platte (`disk_full`, „Platte voll“, geprüft bei jedem Schreiben, Warnung im Log). Eine beim
  Einrichten gefundene offene Datei (Absturz) wird abgeschlossen (`interrupted`, ebenfalls
  „unterbrochen“, Ende = letzte Änderung der Datei).
- Die Zahl der Aufzeichnungen ist nicht begrenzt (auch gespeicherte Live-Bestände, Grund `saved`
  „gespeichert“, 10.4); alte löscht der Nutzer selbst. Grenze ist der Platz: Starten und Speichern
  nur mit mindestens 100 MB frei auf der Platte der Aufzeichnungen, sonst Fehler `disk_full`. Der
  Abschnitt zeigt den Platz („Platte: 12,3 GB frei von 32,0 GB · Aufzeichnungen: 85 MB“; Zustand
  `disk` mit `free`, `total`, `recordings` (Summe der Dateien samt laufender), `min_free`; gelesen
  beim Abonnieren, beim Schreiben einer laufenden Aufzeichnung und nach jeder Änderung der Liste).
  Unter 100 MB steht darunter eine Meldung, und der Start-Knopf ist gesperrt.
- WebSocket (nur Admins): `debug/recordings/subscribe` (Zustand jetzt und bei Änderung, Zeilenzahl
  höchstens einmal je Sekunde), `debug/recording/start` (`minutes`: 1, 10, 30, 60, 120, 300 oder
  `"complete"`), `debug/recording/stop`,
  `debug/recording/delete` (`recording_id`). Download über
  `/api/daikin_heat_pump_control/recordings/<id>` (nur Admins, signierter Pfad über
  `auth/sign_path`); 409 während die Aufzeichnung läuft.
- Auswertung der Dateien 6.2.1.

### 10.3 CAN-Nachricht senden (nur Entwicklung)

Anforderung: im Debugger beliebige CAN-Leseanfragen an die RoCon senden und die Antwort sehen, z. B.
um zu prüfen, ob Softwarestände lesbar sind. Nur in einer Entwicklungsinstanz von Home Assistant.

- Entwicklungsinstanz: die Versionsnummer von Home Assistant enthält `dev` (Quellstand z. B.
  `2027.1.0.dev0`, nächtliche Builds `….devJJJJMMTThhmm`; Releases und Betas nie). `debug/info`
  meldet `dev: true|false`. Der Bereich erscheint nur bei `dev` und eingerichtetem CAN; das Backend
  prüft es beim Senden ebenfalls (`not_dev`).
- Im Debug-Panel ein Knopf „CAN-Nachricht senden“ unter „Aufzeichnungen“, der einen
  umrahmten Bereich auf- und zuklappt (Zustand und zuletzt eingegebener Text im Browser gemerkt,
  `daikin_heat_pump_control.can_send`).
- Eingabe: ein Textfeld für die Hex-Bytes (z. B. `31 00 FA 01 99`; Trennung durch Leerzeichen
  optional, `0x` erlaubt, Groß/Klein egal). Gültig sind nur Leseanfragen:
  - 3–7 Bytes, nur Hex-Ziffern, gerade Anzahl je Byte;
  - Byte 0 mit Art „Lesen“ (unteres Nibble 1, z. B. `31`);
  - langes Register (Byte 2 = `FA`) mit mindestens 5 Bytes;
  - fehlende Bytes werden mit `00` auf 7 aufgefüllt (die Vorschau zeigt den gesendeten Frame).
  Schon beim Tippen erscheint unter dem Feld eine Meldung zum ersten Fehler (ungültiges Zeichen,
  unvollständiges Byte, zu kurz, zu lang, „kein Lesen: nur Leseanfragen erlaubt“, langes Register zu
  kurz); solange sie steht, ist „Senden“ gesperrt. Enter sendet wie der Knopf.
- Senden: WebSocket `daikin_heat_pump_control/debug/can/send` (nur Admins) mit `data`; das Backend
  prüft dieselben Regeln (`invalid`), `not_dev`, `no_can`, `not_master`, und schickt den Frame wie
  `send_raw_can` über die Warteschlange des CAN-Planers (6.1): er reiht sich ein, nie gleichzeitig
  mit einer Abfrage oder einem Schreibvorgang. Antwort: `sent` (`680#…`) und `answer`
  (`can_id`, `data`, `values` = die Tabellenwerte des Registers dekodiert wie im Log) oder `null`
  nach 3 s. Während eine Nachricht läuft, ist „Senden“ gesperrt. Gesendet wird nur als Master: in
  der Entwicklungsinstanz vorher „Master werden“, solange fragt die andere Instanz nicht ab.
- Ergebnis: Liste der gesendeten Nachrichten dieser Seite (neueste oben, höchstens 50, nicht
  gespeichert): Zeit, gesendeter Frame, Antwort roh, bei einer Antwort zusätzlich die Nutzdaten als
  16-Bit-Zahl mit und ohne Vorzeichen (Bytes 5–6 beim langen, 3–4 beim kurzen Register) und, wenn die
  Tabelle das Register kennt, der dekodierte Wert; sonst „keine Antwort (3 s)“ oder der Fehler. Ein
  Klick auf eine Zeile übernimmt den Frame ins Textfeld.
- Gesendete Frames und Antworten erscheinen wie alle anderen im CAN-Log (10.1).

### 10.4 Datenbestand, Log und Kennlinien

Anforderung: Live-Daten, eigene Aufzeichnungen und Logs anderer Nutzer an einer Stelle; Log und
Kennlinien sind zwei Ansichten darauf; der Browser hängt auch bei 24 h Log nicht.

Datenbestand (`debug_store.py`, `DebugStore` je Eintrag, `runtime_data.debug_store`; None bei
ausgeschaltetem Debug-Panel):

- Eine Quelle zur Zeit, jede ersetzt die vorige:
  - `live`: die Zeilen der Busse, solange die Aufnahme läuft (Standard an); gleitend 24 h (älteres
    fällt stündlich weg, in ganzen Blöcken des Index zu 1000 Zeilen).
  - `recording`: eine fertige Aufzeichnung („Laden“ in der Ablage, 10.2).
  - `import`: eine hochgeladene Log-Datei (anderer Nutzer).
  Laden und Import verwerfen den Live-Bestand; solange sie geladen sind, kommen keine Live-Zeilen
  dazu. „Zurück zu Live“ leert den Bestand und schaltet die Aufnahme an.
- Aufnahme Start/Stopp (nur bei `live`): Stopp = der Bestand bleibt, wie er ist (nichts kommt dazu,
  nichts fällt nach 24 h heraus); Start = es geht weiter (mit Lücke). Der Start einer
  Aufzeichnung leert den Bestand und schaltet die Aufnahme an (der Bestand ist dann die
  laufende Aufzeichnung); Stopp ist gesperrt, solange sie läuft. „Leeren“ leert, die Aufnahme bleibt,
  wie sie ist.
- Inhalt:
  - Rohzeilen in `<config>/daikin_heat_pump_control/debug/lines.jsonl` (eine JSON-Zeile je Log-Zeile,
    ohne Begrenzung; 24 h sind ~680 000 Zeilen, als Python-Objekte 0,5–1 GB, daher nicht im
    Arbeitsspeicher), neue Zeilen alle 10 s angehängt, ein Index (Zeit und Position jeder 1000.
    Zeile) für schnelles Blättern.
  - Werte-Verlauf je Wert und Bus (`<bus>.<key>`) im Arbeitsspeicher: nur Änderungen (Zeit, Wert).
    Art aus dem Text des Werts: Zahl mit Einheit (`30.0 °C`, `5757 h`, `-2`), Ein/Aus (`on`/`off`)
    oder Text (Zustandsschlüssel, Softwarestand); „—“ ist unbekannt (Lücke). Die Art legt der erste
    bekannte Wert fest; ein Wert anderer Art gilt als unbekannt.
  - Kopf: bei `live` der aktuelle Geräte-Kopf (6.2.1), bei `recording`/`import` der aus der Datei.
- `debug/state.json` neben der Datei: Quelle, Name (Id der Aufzeichnung bzw. Dateiname), Aufnahme
  an/aus, Kopf der geladenen Datei. Nach Neustart oder Neuladen liest der Bestand Datei und Zustand
  zurück (bei `live` fallen Zeilen älter als 24 h und unlesbare dabei aus der Datei; eine geladene
  Aufzeichnung bzw. ein Import wird nicht gekürzt). Ausschalten des Debug-Panels und Entfernen des
  Eintrags löschen beides.
- Import: `POST /api/daikin_heat_pump_control/debug/import?name=<Dateiname>` (nur Admins, Inhalt
  gzip; eine unkomprimierte Datei packt der Browser vorher; höchstens 64 MB; WebSocket-Nachrichten
  sind zu klein). Der Browser liest die Datei nicht selbst. Fehler: `not_gzip`, `unreadable`,
  `no_lines` (Bestand unverändert), `too_large` (413), `no_store` (404); die Seite zeigt sie unter
  der Quellen-Leiste, während des Hochladens einen Fortschritt.
- Export: `GET /api/daikin_heat_pump_control/debug/export` (nur Admins, signierter Pfad über
  `auth/sign_path`): der ganze Bestand im Dateiformat (10.1) als `daikin-debug-<Zeit>.json.gz`, Kopf
  wie oben, unabhängig von Zeitraum und Filtern.
- Als Aufzeichnung speichern (nur `live`, nicht während einer Aufzeichnung): der Bestand wird
  eine neue Aufzeichnung der Ablage (10.2; Beginn = älteste Zeile, Ende = jetzt, Grund `saved`
  „gespeichert“, `contents`, `goals` und `master` leer).
- WebSocket (nur Admins; ohne Debug-Panel Fehler `no_store`):
  - `debug/store/subscribe` → Zustand jetzt und bei Änderung (höchstens einmal je Sekunde): `source`,
    `name`, `recording` (Aufnahme an/aus), `recording_locked` (Aufzeichnung läuft), `first`,
    `last`, `lines`, `buses` (Busse im Bestand), `device` (Kopf) und `values`: je Wert `id`
    (`<bus>.<key>`), `bus`, `key`, `name` (Übersetzungsschlüssel), `kind` (`number` | `binary` |
    `text`), `unit`.
  - `debug/store/record` mit `on` (Aufnahme Start/Stopp; `locked` während einer
    Aufzeichnung, `not_live` bei einer geladenen Quelle).
  - `debug/store/clear` (leert; bei `recording`/`import` zurück zu Live mit Aufnahme an),
    `debug/store/load` mit `recording_id` (`not_found`), `debug/store/save` (`not_live`, `busy`,
    `empty`, `disk_full`).
  - `debug/lines` mit `before` bzw. `after` (ms), `limit` (1–1000), `buses`, `text`, `calc`
    (false: ohne `calc`-Zeilen) → `lines`
    (älteste zuerst; ohne `after` die neuesten vor `before`), `more_before`, `more_after`. `text`
    behält die Zeilen, deren JSON den Text enthält (Groß/Klein egal).
  - `debug/lines/subscribe` mit `buses`, `text`, `calc` → neue Zeilen des Bestands, sobald sie kommen (je
    Austausch mit der Bridge ein Ereignis `{"lines": […]}`); nur bei `live`.
  - `debug/series/get` mit `ids`, `start`, `end` (ms; ohne `end` die neueste Zeile, ohne `start`
    `span` ms davor bzw. die älteste Zeile), `span`, `points` (4–10 000, Standard 1000) → `start`,
    `end`, `first`/`last`, `series`: je bekanntem Wert `[[Zeit, Wert], …]`, zuerst der zu `start`
    geltende Wert. Zahlen ausgedünnt: ab mehr als `points` Wechseln je Zeitabschnitt (`points`/4
    Abschnitte) erster, kleinster, größter und letzter Wert und eine Lücke (`null`), wenn eine darin
    liegt; Ein/Aus und Text vollständig.

Zeitraum (gemeinsam für Log und Kennlinien):

- Ein Filter der Ansicht auf den Bestand; der Bestand ändert sich dadurch nicht, der Export enthält
  immer den ganzen.
- Knöpfe „Gesamt“, 5, 15, 30 min, 1, 2, 5, 12, 24 h. Eine Länge zeigt die neuesten Minuten bzw.
  Stunden und folgt dem Bestand (rechter Rand = neueste Zeile, „● live“ solange die Aufnahme
  läuft); „Gesamt“ zeigt alles und folgt ebenfalls. Die gewählte Länge merkt sich der Browser mit den
  übrigen Einstellungen des Debuggers (Standard 15 min); ein angehaltener Zeitraum nicht.
- Anhalten: ◀ (schiebt um die Länge zurück) oder Wegscrollen im Log vom Rand mit den neuesten
  Zeilen. Dann steht der Zeitraum fest (nichts rückt nach, nichts fällt heraus), statt „● live“
  steht „⏸ angehalten · n neue Zeilen“ mit „Zu den neuesten“; die Aufnahme läuft weiter.
- Fortsetzen: „Zu den neuesten“ (auch schwebend über der Liste), ▶ bis zur neuesten Zeile, eine
  Kurzwahl, oder Zurückscrollen an den Rand (nur wenn das Scrollen angehalten hat). ◀ ist am Anfang
  des Bestands gesperrt, ▶ solange er folgt. Daneben der Zeitraum („05.12., 14:10:00 – 05.12.,
  14:25:00“).

Reiter Log:

- Die Liste lädt die Zeilen des Zeitraums seitenweise (200) über `debug/lines` mit den Filtern;
  „ältere Zeilen im Zeitraum laden“ holt die nächste Seite, am Anfang des Zeitraums „Anfang des
  Zeitraums – weiter zurück mit ◀“ bzw. „Anfang des Bestands“. Neue Zeilen kommen bei folgendem
  Zeitraum über `debug/lines/subscribe` dazu (bei einer Länge fallen dafür die ältesten aus der
  Liste). Anzeige „x von y Zeilen im Zeitraum geladen“ (y aus dem Index geschätzt, ungefiltert).
- „Neueste zuerst“: die neuesten oben, sonst unten; das Anhalten durch Scrollen und der schwebende
  Knopf folgen der Reihenfolge.

Reiter Kennlinien:

- Auswahl der Werte des Bestands (aus `debug/store/subscribe`, alle Busse) über vier
  Klapplisten nebeneinander: „Dashboard“, „Messwerte“, „Einstellungen“, „Ausstattung“, jede mit
  „n/m“ (gewählt / Werte). Ein Klick öffnet die Liste darunter (eine zur Zeit): Filterfeld (Fokus
  beim Öffnen, sucht im angezeigten Text und in `<bus>.<key>`), darunter Kästchen. Schließen per
  erneutem Klick, Escape oder Klick daneben; der Filtertext bleibt je Liste erhalten. Eine Liste
  ohne Werte ist gesperrt.
  - Die Listen zeigen auch die Werte, die die Integration für das Gerät des Bestands anbietet, aber
    ohne Daten im Bestand (`supported` aus `debug/store/subscribe`: CAN-Tabelle, Wasserseite,
    UART-Werte für Außengerät und Protokoll, je ohne die vom Innengerät nicht gemeldeten Werte;
    bei einer geladenen Datei aus ihrem Kopf). Sie stehen ausgegraut und nicht wählbar dazwischen,
    rechts in Klammern „Daten fehlen“ oder, bei Live-Daten mit deaktivierter Entity, „Entity
    deaktiviert“. Je Bus alphabetisch nach dem angezeigten Namen. „n/m“ und der Zähler darunter
    zählen nur Werte mit Daten. Zusatzregister einer Aufzeichnung stehen nur in der Liste, wenn
    sie im Bestand vorkommen.
  - „Dashboard“: die Werte, die das Dashboard zeigt (`BUS_VALUES`, je Bus der dort genannte
    Schlüssel), außer „Warmwasser bereiten“ und Anzahl Lüfter; dazu gehören Betriebsart und
    Betriebsmodus.
  - „Messwerte“: alle übrigen Werte, auch Zustände, Zähler, Diagnose und Werte ohne
    Tabelleneintrag.
  - „Einstellungen“: übrige CAN-Werte der Gruppe Einstellung (UART kennt keine).
  - „Ausstattung“: die Ausstattung des Außengeräts aus UART 0x00 (Anzahl Verdichter, Lüfter,
    Ventile, Inneneinheiten), damit die Anzahl nicht mit dem Wert verwechselt wird (z. B.
    Anzahl 4-Wege-Ventile mit dem 4-Wege-Ventil).
  - Die Gruppe liefert das Backend je Wert (`group`: `dashboard`/`measurement`/`setting`/
    `equipment`), die Zuordnung hängt nur von Bus und Schlüssel ab, also auch für geladene und
    importierte Logs; ohne `group` gilt ein Wert als Messwert.
  - In den Listen erst die CAN-, dann die UART-Werte, jeweils unter einem Trennstrich mit dem Bus
    als Titel (nur wenn der Bus Werte hat; Titel mittig, in der Farbe des Knopfs „Warmwasser
    bereiten“ im Dashboard, hell bzw. dunkel nach dem Dark-Mode von HA); darin alphabetisch nach
    dem Namen wie im Log, ohne Bus dahinter.
  - Die gewählten Werte stehen darunter als Chips (Name mit „(CAN)“ / „(UART)“ und ×), in der
    Reihenfolge der Wahl; daneben „Auswahl leeren“ und „x von y Werten gewählt“. Auch die
    Diagramme nennen den Bus hinter dem Namen.
  - Die Auswahl merkt sich der Browser (`daikin_heat_pump_control.charts`); gewählte Werte, die der
    Bestand nicht hat, bleiben gemerkt, erscheinen aber nicht.
- Die Checkboxen CAN/UART des Logs gibt es hier nicht: die Kennlinien zeigen immer alle
  gewählten Werte; der Bus steht im Namen.
- Abfrage `debug/series/get` für den Zeitraum, `points` = Breite in Pixeln (200–2000); solange der
  Zeitraum folgt, alle 10 s neu.
- Diagramm: HA-Verlauf (`state-history-charts`): Text und Ein/Aus als Zeitstreifen, Zahlen als
  Kennlinien, ein Diagramm je Einheit, gemeinsamer Zoom. Das Frontend baut daraus `HistoryResult`
  (`line` je Einheit, `timeline` je Ein/Aus- und Text-Wert; übersetzter Zustand über die
  Entity-Übersetzungen der Integration bzw. bei Ein/Aus die von HA, unbekannt als „Unbekannt“). Ohne
  gewählten Wert ein Hinweis statt des Diagramms.
- Die Log-Werte sind keine Entities; die HA-Diagramme schlagen den Zustand aber nach (ohne ihn
  zeichnet der Zeitstreifen in der Farbe „nicht verfügbar“, also unsichtbar). Der Reiter beantwortet
  deshalb die Anfrage der Diagramme nach den Zuständen (Lit-Context `states`) selbst: die
  HA-Zustände plus je Log-Wert ein Zustand (Zahl: Einheit, `state_class` `measurement`; Ein/Aus:
  `binary_sensor`; Text: `sensor` mit `device_class` `enum` und den vorkommenden Zuständen als
  `options`). Klicks öffnen keinen More-Info-Dialog.
- Die HA-Elemente sind keine öffentliche Schnittstelle: das Panel lässt den Router des Frontends
  (`partial-panel-resolver`) das Panel „history“ laden, das die Diagramme mitbringt, sonst über die
  Karten-Helfer eine History-Graph-Karte; fehlen sie danach, nennt der Reiter die fehlenden
  Elemente (dann nachziehen).

Umsetzung in zwei Teilen: A Backend (Aufnahme Start/Stopp, Zustand-Abo, neue Zeilen per Abo,
Filter in `debug/lines`, Kopf, Export, Als Aufzeichnung speichern); B Oberfläche (Quellen-Leiste,
Zeitraum, Reiter, Liste aus dem Backend, Import nur per Upload; Pause und die Liste im Browser
entfallen).

### 10.5 Register im Reiter Kennlinien

Für die Auswertung unbekannter Register und Bytes, für alle sichtbar, im Reiter Kennlinien: ein
dekodiertes Register ist eine weitere Kurve neben den gewählten Werten. Grundlage sind nur die Frames
im Datenbestand (10.4), keine zusätzlichen Abfragen; es geht also auch mit geladenen Aufzeichnungen
anderer Nutzer.

- Daten: Beim Einlesen der Zeilen merkt sich der Bestand je Register die Änderungen der Nutzdaten
  (Zeit, Bytes), getrimmt wie die Werte. Register sind bei UART die Antworten (`rx`, I: `40 RR LL …`,
  S: `RR …`), Nutzdaten ohne Kopf und Prüfsumme; bei CAN die Antwort- und Schreib-Frames je Absender
  (CAN-ID) und Registeradresse, Nutzdaten die Bytes nach der Adresse (lang `FA hh ll`: 2 Bytes, kurz:
  4 Bytes). Lese-Anfragen zählen nicht.
- Knopf „Register“ rechts neben den Klapplisten, ein Umschalter (gedrückt wie eine offene
  Klappliste, `aria-pressed`): öffnet bzw. schließt den Register-Bereich direkt unter den
  Klapplisten. Die Übersicht lädt erst beim ersten Öffnen; ein gewähltes Register wird auch bei
  geschlossenem Bereich gezeichnet.
- Übersicht (`debug/registers`, Zeitraum der Seite): je Register Bus, Absender, Register, Anzahl
  Änderungen und je Byte Anzahl verschiedener Werte, Min/Max, Änderungen und ob die Tabelle der
  Integration das Byte für das Gerät des Bestands schon dekodiert („bekannt“; UART nach Außengerät
  und Protokoll, CAN nach Absender und Registeradresse). Tabelle mit Filtern „nur mit unbekannten
  Bytes“ und „nur veränderliche“ und Suchfeld, sortiert nach Bus und Register.
- Dekodierung (Klick auf ein Register oder Byte; ein Register zur Zeit, ein anderes ersetzt es):
  Start-Byte, Format (8 Bit, 16 Bit BE/LE, je mit oder ohne Vorzeichen), Teiler (1, 10, 100, 256),
  Bitmaske (hex, der Wert wird nach rechts geschoben); Darstellung automatisch (bis 8 verschiedene
  Werte Zeitstrahl, sonst Kennlinie) oder gewählt. Die Rohdaten kommen je Register
  (`debug/register/raw`: Änderungen im Zeitraum), dekodiert wird im Browser, eine Änderung wirkt
  sofort.
- In der Zeile der gewählten Werte steht das Register als erster Chip („◆“, Rahmen in der
  Akzentfarbe der Bus-Titel); × entfernt es aus den Diagrammen, der Bereich bleibt, wie er ist.
  „Auswahl leeren“ entfernt auch das Register; der Zähler zählt nur Werte.
- Diagramme: das Register steht als erstes, mit „◆“ vor dem Namen, eckig eingerahmt (Akzentfarbe):
  als Kennlinie in einem eigenen Diagramm, dessen Kasten im Shadow DOM der HA-Diagramme per Script
  den Rahmen bekommt (kein öffentliches Interface; ändert HA den Aufbau, fehlt nur der Rahmen); als
  Zeitstrahl neben anderen Zeitstrahlen in einem eigenen gerahmten Diagramm darüber, allein im
  gemeinsamen Diagramm mit Rahmen um dessen Kasten.
- Der Browser merkt sich je Gerät, ob der Bereich offen ist, die Filter, das gewählte Register und je
  Register die letzte Dekodierung.
- Später: Dekodierungen merken und als Tabelleneintrag exportieren.

### 10.6 Zeitprogramme

Die Schaltzeitprogramme der RoCon (Handbuch RoCon HP, „Schaltzeitprogramme“) lesen, anzeigen und
ändern: im Panel, als Entities (nur lesen) und per Aktion. Register und Verhalten an einer HPSU
compact V4 durch Mitschneiden des Bedienteils belegt (Menüs öffnen, je ein Programm geändert).

- Programme (Schlüssel, Register, Ziel beim Lesen/Schreiben, Antwortender):
  | Schlüssel | Programm | Register | lesen / schreiben | Antwort von |
  |---|---|---|---|---|
  | `heating_1` | HZK Programm 1 | `FA 14 xy` | `61` / `60` | 0x300 |
  | `heating_2` | HZK Programm 2 | `FA 15 xy` | `61` / `60` | 0x300 |
  | `hot_water_1` | WW Programm 1 | `FA 17 xy` | `31` / `30` | 0x180 |
  | `hot_water_2` | WW Programm 2 | `FA 18 xy` | `31` / `30` | 0x180 |
  | `circulation` | Zirk Programm | `FA 1A xy` | `31` / `30` | 0x180 |
- Adresse `xy`: `x` = Tag (`1`–`7` Mo–So) oder Block (`8` Mo–Fr, `9` Sa–So, `A` Mo–So), `y` =
  Schaltzyklus `0`–`2` (auf der RoCon 1–3). Daten: Byte 5 Start, Byte 6 Ende in Viertelstunden ab
  Mitternacht (`60` = 24:00); `80 80` = Zyklus leer; `80 00` = Programm gibt es nicht (an `FA 10`–`1F`
  außer den fünf und an `FA 14`/`15` mit Ziel 0x180 gesehen).
- Lesen: nur die Tage `1`–`7` (je Programm 21 Register); ein Block liefert nur den Wert seines
  ersten Tags. Eine Woche gilt als gelesen, wenn alle 21 geantwortet haben. Antwortet ein Programm
  mit `80 00` oder gar nicht, gibt es es auf dieser Anlage nicht (im Panel nicht angeboten, Entity
  nicht verfügbar).
- Abfrage: je Register über den Planer (Reihenfolge 6.1). Fehlend ist ein Register, das seit dem
  Start weder gelesen noch mitgehört wurde; nach dem Start fehlen alle. Wieder fehlend: stündlich
  alle Register der Programme mit aktiver Entity; das gewählte Programm, wenn es sichtbar wird und
  seine Woche älter als 10 min ist; nach eigenem Schreiben die betroffenen Tage. Je Programm
  zuerst Tag 1 Zyklus 1: bleibt er ohne Antwort, gibt es das Programm nicht (übrige Register
  entfallen); bleibt ein anderes ohne Antwort, wird es erst beim nächsten Mal wieder gefragt.
- Sichtbar: der Reiter Zeitprogramme meldet das gewählte Programm über `time_programs/subscribe`
  (`program`), solange der Browser-Tab sichtbar ist; beim Wechsel neu. Mehrere sichtbare
  Programme (verschiedene Browser) kommen reihum dran. Die Uhr der RoCon wird beim Sichtbarwerden
  gelesen, wenn sie älter als 1 h ist.
- Gespeichert: die zuletzt gelesenen Wochen und „vorhanden“ je Programm im Store der CAN-Werte;
  nach einem Neustart sofort angezeigt, gelten aber als alt (werden wie oben neu gelesen). Eine
  Woche gilt erst als aktuell, wenn seit dem Start alle 21 Register gelesen oder mitgehört wurden.
  Mithören: Antworten und Schreib-Frames des Bedienteils (0x10A) und der Regler
  aktualisieren die Woche ohne eigene Abfrage (auch Änderungen am Display).
- Schreiben: je Tag oder Block drei Frames (die drei Zyklen, wie das Bedienteil), Byte 0 = `30` bzw.
  `60`; bestätigt durch die Antwort des Reglers mit denselben Daten (Abschnitt 7: Fehler, Zählen in
  „Schreibvorgänge heute“). Ein Block (`8`/`9`/`A`) wird als Block geschrieben, die RoCon überträgt
  ihn in die Tage (belegt); danach liest die Integration die betroffenen Tage. Unverändert (alle
  Tage des Ziels haben schon diese drei Zyklen) → kein Schreiben.
- Gültige Zyklen wie am Bedienteil: Zeiten im 15-min-Raster von 00:00 bis 24:00, Start vor Ende,
  die belegten Zyklen aufsteigend und ohne Überschneidung (ein Ende darf der nächste Start sein);
  ein leerer Zyklus darf zwischen belegten stehen (Positionen bleiben). Sonst
  `ServiceValidationError`.
- Uhr: Die RoCon schaltet nach ihrer eigenen Uhr. Solange eine Zeitprogramm-Entity aktiv oder das
  Panel offen ist, liest die Integration die Systemzeit der RoCon (6.1) stündlich und merkt sich die
  Abweichung zur Uhr von HA (auf die Minute); „jetzt“ ist HA-Zeit plus Abweichung, vorher die
  HA-Zeit.
- Entities: je Programm ein `binary_sensor` am Gerät „Daikin CAN“ (`time_program_<schlüssel>`,
  z. B. „Zeitprogramm WW 1“), standardmäßig deaktiviert, an, solange nach der Uhr der RoCon ein Zyklus
  des heutigen Tags läuft; neu bewertet jede Minute und bei jeder Änderung. Attribute `monday` … `sunday`: Liste der drei Zyklen als
  `"HH:MM–HH:MM"` oder `null` (leer). Zusammen etwa 400 Byte, weit unter der Grenze des Recorders.
- Aktion `daikin_heat_pump_control.set_time_program`: `program` (Schlüssel), `days` (`monday` …
  `sunday`, `mon_fri`, `sat_sun`, `mon_sun`), `cycles` (genau drei Einträge, je `["HH:MM", "HH:MM"]`
  oder `null`), optional `config_entry_id`; wartet auf die Bestätigung.
- WebSocket: `time_programs/subscribe` (alle Programme mit Woche, gelesen ja/nein, vorhanden ja/nein,
  Abweichung der RoCon-Uhr; bei jeder Änderung; optional `program`: das sichtbare Programm) und
  `time_programs/set` (wie die Aktion).
- Panel: Reiter „Schaubild“, „Zeitprogramme“, „Abtauen“ (6.3) und, nur für Admins, „Einstellungen“
  (10.7, 10.8) unter der Kopfleiste (gewählter Reiter im Browser gemerkt); die Card bekommt keinen
  Reiter.
  - Oben die Programme als Auswahl (nur vorhandene).
  - Wochenraster: je Tag eine Zeile Mo–So, waagerecht 0–24 Uhr, die belegten Zyklen als Balken mit
    Zeiten (kurze Zyklen nur im Tooltip); „heute“ nach dem Datum der RoCon hervorgehoben, roter Strich
    mit kleinem Zeit-Label bei der Uhrzeit der RoCon. Weicht sie mehr als 5 min von HA ab, steht
    darüber „Uhr der RoCon: Sa 14:05“ (Wochentag und Uhrzeit der RoCon).
  - Klick auf einen Tag: Dialog mit den drei Zyklen (Start/Ende als Auswahl im 15-min-Raster, „leer“
    je Zyklus) und „gilt für“ (dieser Tag, Mo–Fr, Sa–So, Mo–So; vorbelegt mit dem Tag). Der Dialog
    nennt die Zahl der Schreibvorgänge (3) und prüft wie oben; Speichern wartet auf die Bestätigung,
    Fehler im Dialog.
  - Bis die Woche gelesen ist: „Wird gelesen …“; nicht Master: Hinweis wie beim Schaubild, Ändern
    gesperrt.

### 10.7 Einstellungen sichern und einspielen

Die Einstellungen der RoCon in HA sichern, mit dem aktuellen Stand vergleichen, gewählte abweichende
Werte wieder einspielen, als Datei herunterladen und aus einer Datei importieren. Nur Admins: der
Reiter „Einstellungen“ erscheint nur für sie, die WebSocket-Befehle haben `require_admin` (das Panel
selbst ist für alle Nutzer).

- Umfang: alle CAN-Werte mit `can_write` außer `1_dhw` (Aktion), auch von deaktivierten Entities;
  keine Zeitprogramme, keine Einstellungen der Integration.
- Sichern (nur Master, sonst `not_master`): wartet, bis jeder Wert seit dem Start eine Antwort hat.
  Deaktivierte Entities werden nicht abgefragt; ihre Werte fragt die Integration dafür einmal an
  (Planer: passive Werte, `read_once`, ohne Antwort alle 10 s erneut; gehörte Frames werden auch
  für sie dekodiert).
  Fehlt nach 1 min noch ein Wert, entsteht keine Sicherung: Fehler `read_timeout` mit den fehlenden
  Einstellungen, als Meldung im Panel und als Warnung im Log.
- Ablage: je Sicherung `<config>/daikin_heat_pump_control/backups/<id>.json` (id = Erstellzeit UTC
  `YYYYMMDDTHHMMSSZ`, in derselben Sekunde `-2` usw.), Inhalt wie die Datei zum Herunterladen; die
  Liste ist der Inhalt des Ordners (unlesbare Datei: Warnung im Log, nicht in der Liste).
- Dateiformat: JSON, `format` = `daikin_heat_pump_control.settings`, `version` 1 (Regel wie 10.1),
  `created`, `name`, `origin` (`manual`, `auto`, `import`), `user`, `device` (Version der Integration,
  Innen- und Außengerät aus den Optionen, `rocon_software`), `values` (Schlüssel →
  `{"state", "raw"}`, `state` wie die Entity). Dateiname beim Herunterladen
  `daikin-settings-<JJJJ-MM-TT>-<name>.json`.
- Import: Datei im Browser gelesen, per WebSocket geschickt (höchstens 256 kB), `format`/`version`
  geprüft (neuere Version → `unsupported_version`); wird eine Sicherung mit `origin: import`.
- Dieselbe Anlage: `indoor_unit`/`outdoor_unit` der RoCon (soweit in der Sicherung) und Innen-/
  Außengerät der Optionen gleich; anderer Softwarestand nur Warnung.
- Vergleich (nur Master; Warten wie beim Sichern), mit jeder Sicherung. Je Schlüssel:
  `same` (gleich nach `CanValue.normalize`), `different`, `invalid` (lässt sich hier nicht
  schreiben, auch eine Zahl außerhalb der Grenzen), `unknown` (Schlüssel gibt es nicht), `absent` (fehlt in der Sicherung). Wählbar nur
  `different` und nur bei derselben Anlage, sonst Hinweis „Sicherung einer anderen Anlage – nur
  Vergleich“. Vorgewählt alle `different` außer `operating_mode`, `sg_mode`, `smart_grid`,
  `room_therm`, `max_target_flow_temp`.
- Einspielen (nur Master, nur dieselbe Anlage, sonst `other_device`): zuerst eine Sicherung der
  aktuellen Einstellungen der HPSU (`origin: auto`, `name` der eingespielten Sicherung; das Panel
  zeigt „Vor Einspielen von <Name>“), dann die gewählten
  Werte nacheinander über `async_write` (Abschnitt 7), Kategorie „Konfiguration“ vor der
  Hauptsteuerung. Ein Fehler bricht nicht ab; Ergebnis je Wert `ok`, `rejected` (mit gemeldetem
  Wert), `not_confirmed`, `not_sent`; nicht einspielbare Schlüssel → `not_restorable`.
- Gruppen (`settings.SETTING_GROUPS`, nach Funktion): Betrieb, Heizen, Warmwasser, Kühlen,
  Hydraulik, Zusatzheizung und Netz, Geräte; unbekannte Schlüssel „Sonstige“.
- Panel, oberer Teil „Sicherungen“: Knöpfe „Jetzt sichern“ (Name vorbelegt mit Datum, änderbar;
  während des Wartens „Wird gelesen …“) und „Datei importieren“; Liste neueste zuerst (Name, Datum,
  Herkunft, Benutzer, Geräte, Softwarestand) mit „Vergleichen“, „Herunterladen“, „Umbenennen“,
  „Löschen“ (Rückfrage). Dialog „Vergleichen“: Tabelle nach Gruppen (Name | HPSU
  jetzt | Sicherung | ☐), gleiche Werte ausgeblendet (einblendbar), je Gruppe „alle“, nicht wählbare
  Zeilen grau mit Grund; unten Zahl der Schreibvorgänge und „Einspielen“; danach je Zeile Ergebnis.
- WebSocket: `settings/backups/subscribe` (Liste ohne Werte, `can`, `master`, `settings` = Schlüssel
  mit Gruppe, Plattform und Einheit; bei Änderung neu), `settings/backup/create` (`name`; Fehler
  `read_timeout` mit den fehlenden Schlüsseln kommagetrennt als `message`), `settings/backup/get`
  (`backup_id`) → Datei, `settings/backup/import` (`name`, `content`), `settings/backup/rename`,
  `settings/backup/delete`, `settings/compare` (`backup_id`) → `rows` (`{key, group, platform,
  unit, main, current, backup, status, selected}`), `same_device`, `differences`, `software`;
  `settings/apply` (`backup_id`, `keys`) als Subscription: je Wert ein Ergebnis, am Ende
  `{"done": true, "before": …}` oder `{"error", "missing"}`.

### 10.8 Änderungsprotokoll

Jede Änderung einer Einstellung der RoCon mit Zeit, vorher → nachher und Quelle („Wer hat die
Heizkurve verstellt?“). Nur Admins, im Reiter „Einstellungen“.

- Umfang: die Schlüssel aus 10.7, soweit ihr Wert bekannt ist.
- Änderung = neuer dekodierter Wert gegenüber dem zuletzt bekannten. Der erste Wert nach dem Start
  wird mit dem gespeicherten verglichen; ohne gespeicherten Wert kein Eintrag.
- Quelle (`source`):
  - `panel`: Bedienteil, ein Schreib-Frame von 0x10A mit diesem Register und Wert höchstens 10 s
    vorher;
  - `home_assistant`: Dienstaufruf an der Entity, mit `user_id` und `context`; `by` = Automation
    oder Skript, deren Zustand denselben Kontext trägt;
  - `integration`: eigene Logik mit `reason` (`defrost`, `hot_water`, `raw`; `raw` = Schreib-Frame
    von `send_raw_can` auf dieses Register, gilt für die nächste Antwort des Registers innerhalb
    von 5 min);
  - `backup`: Einspielen (10.7) mit Name der Sicherung und Admin;
  - `offline`: Abweichung des ersten Werts nach dem Start;
  - `unknown`: sonst.
  Eigene Schreibvorgänge gelten für den zurückgelesenen Wert; ein abgelehnter erzeugt keinen Eintrag.
- Ablage: `<config>/daikin_heat_pump_control/changes.json` (Einträge und zuletzt bekannte Werte),
  verzögert gespeichert (10 s nach einer Änderung, beim Entladen und Beenden von HA), unbegrenzt.
  Eintrag: `id` (fortlaufend), `time`, `key`, `old`, `new`, `source`, je nach Quelle `user_id`,
  `by`, `context`, `reason`, `backup`.
- Panel, unterer Teil „Änderungen“: Tabelle neueste zuerst (Zeit | Einstellung | vorher → nachher |
  Quelle mit Benutzer bzw. Automation), Filter nach Einstellung und Quelle, Seiten zu 50.
- WebSocket: `settings/changes/subscribe` (`keys`, `sources`, `limit`) → neueste Seite mit `more`
  und `users` (id → Name), danach neue passende Einträge als `{"new": …}`; `settings/changes`
  (`before` = id, Filter wie oben) → ältere Seite.

## 11. Tests (ohne Hardware)

Grundsatz: so weit wie möglich gegen eine simulierte Wärmepumpe und simulierte ESPs; Mocks nur, wo
eine Simulation nicht möglich oder nicht sinnvoll ist (z. B. Zeroconf-Funde, Verbindungsfehler auf
Socket-Ebene).

Bausteine (unter `tests/sim/`, Teil des Repos):
- **Wärmepumpen-Simulator** (Python, ohne HA): bildet die RoCon am CAN (Register, Antworten der
  Teilnehmer 0x180/0x300/0x500, Schreiben mit Rückmeldung, RoCon-Bedienteil 0x10A, Betriebsarten
  einschließlich Abtauen und Warmwasser) und den UART (Protokoll I und S, Außengeräte-Varianten,
  NAK, Teilrahmen, Prüfsummenfehler) nach. Zustand und Fehler gezielt einstellbar.
- **Simulierter ESP** (Python): echter ESPHome-API-Server-Ersatz auf einem lokalen Port, spricht das
  native API-Protokoll mit Verschlüsselung, bietet die Bridge-Aktionen (Abschnitt 3) mit derselben
  Zeitregel (Busruhe, Ringpuffer, Überlauf) und hängt am Simulator. Ein, zwei oder ein
  kombinierter ESP (CAN + UART) sind möglich, ebenso „bisherige Firmware“ (nur Manifest-Aktion) für
  den Firmware-Wechsel. Die Integration verbindet sich damit über die echte aioesphomeapi – kein Mock
  der Verbindung.
- **Echte Bridge-Firmware auf der ESPHome-Host-Plattform** (Ende-zu-Ende, eigene Markierung, läuft
  nicht bei jedem Testlauf): dieselbe Bridge-YAML, nur die Bus-Anbindung ist ein Test-Package, das die
  Frames über einen lokalen Socket mit dem Simulator austauscht. Prüft Aktionen, Zeitregel und Puffer
  der echten Firmware. Umsetzung: CAN über UDP (Test-Komponente `tests/e2e/components/daikin_sim_can`),
  UART über ein Pseudo-Terminal (Host-UART von ESPHome); Markierung `e2e`, Aufruf `pytest -m e2e`.

Testebenen:
- Unit-Tests (ohne HA): CAN-Kodierung/-Dekodierung je Entity-Art, Planer (Intervalle, Busruhe,
  Zeitüberschreitung, Mithören), Schreiben (Änderung, Rundung, Rücklesen, Zähler), UART-Rahmen (I/S,
  Teilrahmen, CRC-Fehler, NAK, Erkennung), Konverter, Sättigung (Vergleich mit der bisherigen
  Tabelle), berechnete Werte, Glättung, Anlagendiagnose, Abtauoptimierung – gegen den Simulator, wo es
  um Abläufe geht.
- Integrationstests mit `pytest-homeassistant` gegen simulierte ESPs: Config-Flow
  (Erkennung, Auswahl, bisherige Firmware; je ein ESP pro Bus und ein ESP mit beiden Bussen,
  Reconfigure), Entities, Schreiben, Wiederverbindung, Wechsel der Firmware (Abschnitt 9),
  WebSocket-API, Dienste, Diagnostics, Repairs, Entladen. Snapshot-Tests (syrupy) für Entities und
  Diagnostics. Zeit über `freezer`/`async_fire_time_changed`, kein `sleep`.
- Frontend: Unit-Tests der Zuordnung und Formatierung (Vitest), Darstellung gegen eine Mock-`hass`.
- Bridge-YAML: `esphome config` und Kompilierung (ESP32 und Host) im lokalen venv.
- Abdeckung ≥ 95 % für die Integration.

## 12. Qualität und Muster

Referenz für Muster und Regeln ist der aktuelle Stand von `~/git/ha/core` und `~/git/ha/frontend`
(dev, Version 2027.1); verwendet wird nur, was es in HA 2026.11 schon gibt (Mindestversion im
Manifest und in `hacs.json`).

Integration – Ziel Quality Scale **Platinum**, mit `quality_scale.yaml` im Repo und hassfest-Prüfung:
- `ConfigEntry[RuntimeData]` mit `entry.runtime_data` (typisiert), kein `hass.data`.
- Push statt Polling: eigener Koordinator je Bus (Werte kommen aus dem Bus, Entities abonnieren);
  `PARALLEL_UPDATES` je Plattform.
- Entity-Descriptions (dataclass, `kw_only`, `frozen`) aus der Entity-Tabelle; `has_entity_name`,
  `translation_key` für Namen, Zustände und Optionen, `icons.json` statt `icon=`, Geräteklasse,
  Kategorie, selten Genutztes `entity_registry_enabled_default=False`.
- Geräte mit `DeviceInfo`, `via_device`, veraltete Geräte/Entities werden entfernt (stale devices).
- Config-Flow mit Discovery (Zeroconf, ESPHome-Einträge), `unique_id` aus der MAC, Reconfigure- und
  Reauth-Flow (geänderter API-Schlüssel), Options-Flow; Test vor dem Einrichten.
- Fehler: `ConfigEntryNotReady`, `HomeAssistantError`/`ServiceValidationError` mit übersetzten Texten
  (`exception-translations`), Repairs für Firmware- und Verbindungsprobleme, einmaliges Log bei
  Nichterreichbarkeit und Wiederkehr.
- Dienste in `async_setup` registriert, `services.yaml` + Übersetzungen, Antwort über
  `SupportsResponse`.
- Diagnostics mit Schwärzung (API-Schlüssel, IP, SSID).
- Vollständig typisiert, `mypy --strict`, Ruff mit den Regeln von HA core, `py.typed`; asynchron
  ohne blockierende Aufrufe im Event-Loop; Abhängigkeit nur `aioesphomeapi` über `manifest.json`,
  als Mindestversion (`>=` die Version der ESPHome-Integration in 2026.11; hassfest verbietet eine
  feste Version für Pakete, die HA selbst mitbringt). Die ESPHome-Einträge werden nur gelesen, daher
  `after_dependencies: ["esphome"]` (keine harte Abhängigkeit, die ESPHome mit Bluetooth, Assist usw.
  mitlädt) und `dependencies: ["zeroconf"]` für die mDNS-Auflösung.
- Speicherung über `helpers.storage.Store` mit Versionen; Aufräumen über `entry.async_on_unload`.

Frontend:
- TypeScript strict, Lit 3, Web-Components wie im HA-Frontend (`ha-card`, `ha-form`,
  `ha-entity-picker`, `ha-selector`), Theme-Variablen, ESLint + Prettier, Build mit einem aktuellen
  Bundler (Vite/Rollup), Panel über `panel_custom`, Übersetzungen aus der Integration.

Werkzeuge: `pre-commit` (Ruff, mypy, Prettier, ESLint), GitHub-Actions für hassfest, HACS-Prüfung,
Tests und Frontend-Build.

## 13. Entscheidungen

| Punkt | Entscheidung |
|---|---|
| Zustände | übersetzte Schlüssel (HA-Standard) |
| Einheiten UART | korrigiert (L/h, bar) |
| Schreibschutz | nur bei Änderung + Zähler, keine Sperre |
| Zahlen-Selects | `number`; Ein/Aus-Selects → `switch`; Wertelisten mit „Aus“ bleiben `select` |
| Verlorene CAN-Anfrage | zählt als Versuch, erneut nach dem Intervall |
| Systemzeit | ein Zeitstempel-Sensor, standardmäßig aus |
| Abfrageintervalle | global + Gruppen Messwerte/Zustände/Einstellungen/Zähler |
| Heizprogramm 1 | vorerst nicht |
| Abtauoptimierung | Modus „Sommer“ beim Abtauen (Bypass 100 %), nur bei T-Frostschutz „Aus“; T-Frostschutz nie selbst geändert, sonst Reparatur-Meldung mit „Beheben“; Schalter bei V4/V5 standardmäßig an, ohne Innengerät aus, sonst nicht vorhanden |
| Dampfdrucktabelle | CoolProp, feiner; Qualität mindestens gleich |
| Fehlersuche | Dienst, Log-Level, Diagnose statt Entities |
| Dashboard | SVG-Layouts übernehmen und anpassen, Card-/Editor-Logik neu |
| Präfix | `daikin`; Geräte „Daikin CAN“ / „Daikin UART“ / „Daikin Bridge <ESP>“ |
| Aufbau | ein ESP je Bus oder ein ESP mit beiden Bussen |
| Migration | eigene Entities; Langzeit-Statistiken übernehmbar per Repair-Issue mit Vorschau (9.1) |
| Tests | gegen simulierte Wärmepumpe und simulierte ESPs, Mocks nur wo nötig |
| Qualität | Quality Scale Platinum, Muster nach aktuellem HA core/frontend |
| Projektname der Firmware | `wrfz.daikin_can_bridge` / `wrfz.daikin_uart_bridge` / `wrfz.daikin_can_uart_bridge` |
| Firmware | kleine Komponente `daikin_bridge` (ohne Protokollwissen, registriert ihre Aktionen selbst) + vollständige Beispiel-YAMLs unter `examples/` |
| Einrichtung | ESPHome-Einträge, Zeroconf (gefiltert) und manuelle Eingabe; ein Eintrag, Knoten per MAC |
| Repo-Aufbau | Standard `custom_components/<domain>/`, Releases über Tags, kein Zip |
| Test-Umgebung | `pytest-homeassistant==2026.11.3` (offizieller Nachfolger von `pytest-homeassistant-custom-component`, das ab 2026.11 nicht mehr funktioniert) |
| Schreiben aus HA | Dienstaufruf wartet auf das Rücklesen, Fehler übersetzt |
| Fehlercode / Anlagendiagnose | Fehlercode 1:1 (Attribut `code`); Prüfungen als eigene Entity `system_diagnosis` (nur der erste Befund, Diagnose, im Dashboard unter dem Fehlercode) |
| Werte der Wasserseite | ein Paket am Gerät „Wärmepumpe“ (Spreizung, Leistung, Differenzen, TV-Maximum, Anlagendiagnose); Quelle von Vorlauf (Tv) und Rücklauf (Tr) je wählbar CAN oder UART, Standard CAN, übrige Eingänge von CAN, ohne Ausweichen; Attribute `flow_source`/`return_source`; unique_ids von CAN übernommen (6.3) |
| Zähler Schreibvorgänge | alle gesendeten Schreib-Frames, auch Logik und `send_raw_can` |
| `send_raw_can` | erste passende Antwort (gleiches Register), höchstens 3 s |
| Heizkurvenadaption schreiben | zurückgestellt bis zum Test an der Anlage (Teil 6) |
| Durchfluss UART | 0x62 liefert l/min ×10; umgerechnet in L/h wie CAN |
| UART-Werte je Gerät | Geräteprofile als Daten: belegt → aktiv, unbelegt → angelegt und deaktiviert, fehlt → nicht angelegt |
| UART ohne Antwort | nach 3 Fehlschlägen nur noch alle 10 min, Werte `unavailable`, einmal Warnung |
| Options-Flow „Bus und Abfrage“ | Abschnitte Geräte (Innen- und Außengerät, nur Auswahl) / Abfrageintervalle (CAN) / Anlagendiagnose (Offsets und Grenzen) / Protokoll (UART; Beschreibung beginnt mit „Nur zur Fehlersuche“) / Mehrere Home-Assistant-Instanzen (alle außer Geräte zugeklappt; Namen einheitlich „Thema (Bus)“); Außengeräte beschriftet mit Baureihe, Kältemittel, kW und Netzanschluss (230 V / 3×400 V), sortiert nach Baureihe; Aufbau der Modellbezeichnung als Hilfetext. Kein Baum, kein Raster (gibt der Flow nicht her) |
| Dashboard-Konfiguration | zentral im Options-Flow (externe Werte, Info-Box); Card-Editor nur Darstellung |
| Wert-IDs Dashboard | nach Bedeutung ohne Bus (`tv`, `cop`); CAN vor UART, fest; Ausnahme `compressor_running`: Verdichterdrehzahl (UART) vor dem Status der Regelung (CAN), der nicht bei jedem Innengerät dem Verdichter folgt; deaktivierte Entity zählt als fehlend |
| TV/TVBH/TR im Dashboard | wie bisher beide Werte: CAN oben, UART in der zweiten Zeile (nur wenn oben CAN steht) |
| Panel | `daikin-heat-pump`, Titel in der Systemsprache, Darstellung im Store für alle Nutzer, Zahnrad nur Admins |
| Options-Flow | Menü „Bus und Abfrage“ / „Vor- und Rücklauf (CAN/UART)“ (nur mit beiden Bussen) / „Dashboard“, jeder Punkt speichert für sich |
| Vor- und Rücklauf | je Tv, Tr, Tv<sub>BH</sub> die Quelle (eigener Menüpunkt, wirkt auf Rechnung und Anlagendiagnose); „beide Busse zeigen“ im Dashboard-Schritt (nur Anzeige); gerechnet wird mit dem Wert der Quelle; Standards nach Innengerät (V2/V4/V5 beide, Ultra/ECH₂O nur UART) |
| Reihenfolge Info-Box | Reihenfolge der Auswahl (SelectSelector `multiple`, Dropdown); `reorder`, sobald core es erlaubt (offen) |
| Frontend-Build | Vite, ein ES-Modul ohne Hash, `?v=<Version>`, Build eingecheckt und in CI geprüft |
| UART-Protokoll | vom Innengerät, wenn Logs es belegen; sonst automatisch erkannt (Ergebnis gespeichert, einmal neu laden, nur passende Entities; neu erkennen bei Geräte- oder Optionsänderung oder dauerhaftem Ausfall); I/S erzwingen nur zur Fehlersuche und nur ohne Innengerät mit bekanntem Protokoll; Abweichung erkannt/Innengerät → Warnung |
| Mehrere Clients | ein Master sendet, alle empfangen; Wechsel automatisch oder per Knopf im Dashboard; Option „Bevorzugter Master“ |
| Debug-Panel | Option „Debug Panel in der Seitenleiste“ (Standard aus), nur Admins; Zeilen in der Integration erzeugt, nur solange jemand zuhört (10.1) |
| Datenbestand des Debuggers | eine Quelle zur Zeit im Backend (Live mit Aufnahme Start/Stopp, geladene Aufzeichnung, Import); Log und Kennlinien sind Ansichten darauf, gemeinsamer Zeitraum als Filter; Export des ganzen Bestands; Live als Aufzeichnung speicherbar (10.4) |
| Gerätedaten | Innen- und Außengerät per Auswahl im Options-Flow (Innengerät: Protokoll, Schritt von T-WW-Soll, Abtauoptimierung, sonst Anzeige, Diagnose, Export); Bestandsaufnahme aller 256 UART-Register zu Beginn jeder Aufzeichnung, nur Master; keine Werte aus anderen Projekten, Bedeutungen nur aus eingeschickten Logs (6.2.1) |
| Aufzeichnung | in der Integration, Höchstdauer 1/10/30 min, 1/2/5/12/24 h, dazu wählbare Ziele (Warmwasser, 30 min Heizen, Abtauen unter 7 °C; Ende, sobald erreicht, + 20 min, die Höchstdauer gewinnt), CAN + UART, mit Bestandsaufnahme am Anfang, gzip-Datei im Export-Format, Anzahl unbegrenzt, nur mit mindestens 100 MB frei (Anzeige des Platzes), Ende bei Neustart (10.2) |
| Inhalt einer Aufzeichnung | Heizen, WW und Abtauen während der Aufnahme gezählt (`contents`); „TX / Master“ ja/nein; beides in Liste und Datei (10.2) |
| Zusatzregister | in der Aufzeichnung alle UART-Register mit gültiger Antwort der Bestandsaufnahme, die nicht regulär laufen, 1/min im selben Planer, dekodiert soweit bekannt; nur UART, keine Bestandsaufnahme beim CAN (6.2, 10.2) |
| CAN-Senden im Debugger | nur Leseanfragen, nur Entwicklungsinstanz (HA-Version mit `dev`), über die Warteschlange des Planers (10.3) |
| Kältemitteldruck | Druckseite je Außengerät nur aus Logs; neutral (Druck, Sättigung) immer, Rollen (Hoch-/Niederdruck, Kondensation/Verdampfung) nur solange gültig, sonst unbekannt; neue Rolle ab dem ersten neuen Außengeräte-Frame; ohne belegte Seite kein Druck (6.2) |
| Softwarestand Regler | per CAN `FA 01 99`/`01 9A`/`02 4B` am Regler, stündlich, Diagnose-Entity, Kopf der Aufzeichnung (6.1) |
| Sicherung der Einstellungen | nur Admins, Reiter „Einstellungen“; schreibbare CAN-Einstellungen ohne Zeitprogramme; Sichern wartet auf alle Werte (höchstens 1 min); Dateien unter `<config>/daikin_heat_pump_control/backups/`; Vergleich mit jeder Sicherung, Einspielen gewählter Werte nur auf derselben Anlage, vorher Sicherung des aktuellen Stands der HPSU (10.7) |
| Änderungsprotokoll | jede Änderung einer Einstellung mit Quelle (Bedienteil, HA mit Benutzer/Automation, Integration, Sicherung, während HA aus, unbekannt), `<config>/daikin_heat_pump_control/changes.json`, vorerst unbegrenzt (10.8) |

## 14. Umsetzung in Teilen (je Teil eine Session)

1. Grundgerüst (Werkzeuge, CI, Quality-Scale-Datei), Simulator und simulierter ESP, Bridge-Verbindung,
   Bridge-YAML, Config-Flow mit Erkennung, Diagnose je Knoten.
2. CAN: Protokoll, Entity-Tabelle, Planer, Mithören, Entities lesen (auch number/select/switch, die
   bis Teil 3 nur lesen), berechnete Werte mit Glättung, Systemzeit, Abfrageintervalle im Options-Flow.
3. CAN: Schreiben, Abtauoptimierung, Warmwasser-Taste, Anlagendiagnose, Dienst
   `send_raw_can`.
4. UART: Protokolle I/S, Erkennung, Konverter, Dampfdrucktabellen, Entities, Kältekreiswerte.
5. Frontend: gemeinsame Darstellung, Panel, Card, Editor, WebSocket-API.
6. README de/en, HACS, Feinschliff, Hardware-Inbetriebnahme durch den Nutzer; dabei Schreiben von
   `heating_curve_adaptation` an der Anlage prüfen (Ziel 0x180 oder 0x300) und umsetzen.
7. Debugger, Register im Reiter Kennlinien (10.5): Übersicht, Dekodierung und Vorschau; danach
   gemerkte Dekodierungen und Export als Tabelleneintrag.
8. Zeitprogramme (10.6): Lesen, Mithören, Schreiben, Entities und Aktion (Backend), dann Reiter
   „Zeitprogramme“ im Panel.
9. Einstellungen (10.7, 10.8): gezieltes Lesen im Planer, Sicherungen (Store, Vergleich, Einspielen,
   Datei), Änderungsprotokoll mit Quellen (Backend), dann Reiter „Einstellungen“ im Panel.
