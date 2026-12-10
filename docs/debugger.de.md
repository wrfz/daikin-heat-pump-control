[English](debugger.md) | **Deutsch** | [Italiano](debugger.it.md) | [Français](debugger.fr.md)

# Debugger: ein Log für ein Issue aufzeichnen

Der Debugger von Daikin Heat Pump Control zeigt, was die Integration über CAN und UART an die Wärmepumpe sendet und von
ihr empfängt. Für ein Issue auf GitHub hilft eine **Aufzeichnung** am meisten: eine Datei mit allen
Nachrichten über einige Stunden, mit Heizen, Warmwasser und Abtauen.

## 1. Debugger einschalten

1. *Einstellungen → Geräte & Dienste → Daikin Heat Pump Control → Konfigurieren*.
2. **Dashboard** wählen.
3. **Debug Panel in der Seitenleiste** einschalten und speichern.

In der Seitenleiste gibt es jetzt den Eintrag **Debugger** (nur für Administratoren).

## 2. Die Seite im Überblick

![Debugger](images/debugger/de-overview.png)

- Oben: was die Seite zeigt (Live-Daten) und Knöpfe zum Exportieren oder Importieren.
- Darunter: der Zeitraum und die Reiter **Kennlinien** und **Log** mit den Nachrichten der
  Wärmepumpe.
- Ganz unten: **Aufzeichnungen**. Mehr braucht es für ein Issue nicht.

Im Reiter **Log** endet die erste Zeile mit **Master: ja**. Steht dort *nein*, spricht eine andere
Home-Assistant-Instanz mit den Bridges. Dann im Panel **Wärmepumpe** auf **Master werden** klicken
oder die andere Instanz stoppen.

## 3. Aufzeichnung starten

1. Unten auf der Seite auf **▸ Aufzeichnungen** klicken.
2. Die Vorgaben lassen: **Höchstdauer 24 h** und alle drei **Ziele** (*Warmwasserbereitung*,
   *30 min Heizen*, *Abtauen*).
3. Auf **Aufzeichnung starten** klicken.

![Aufzeichnung starten](images/debugger/de-start.png)

Die Aufzeichnung läuft in Home Assistant, der Browser darf zu. Sie endet von selbst 20 Minuten,
nachdem alle Ziele erreicht sind, spätestens nach der Höchstdauer. Ab 7 °C außen muss die
Wärmepumpe nicht abtauen; dieses Ziel gilt dann als erreicht.

Während sie läuft, zeigt die Liste, welche Ziele erreicht (✔), gerade dran (●) oder noch offen (◻)
sind:

![Aufzeichnung läuft](images/debugger/de-running.png)

Home Assistant während der Aufzeichnung nicht neu starten, sonst wird sie unterbrochen.

Für ein Problem, das sich sofort nachstellen lässt, reicht eine kurze Aufzeichnung: z. B.
**10 min** wählen, die Ziele abwählen, starten, das Problem nachstellen und auf **Aufzeichnung
beenden** klicken.

## 4. Datei herunterladen und anhängen

![Aufzeichnung herunterladen](images/debugger/de-done.png)

1. Die Zeile der Aufzeichnung prüfen:
   - **Ende**: am besten *Ziele erreicht* oder *vollständig*.
   - **TX / Master**: sollte *ja* sein.
2. Auf **Herunterladen** klicken. Es kommt eine Datei wie
   `daikin-recording-20261209T180012Z.json.gz`.
3. Auf GitHub die Datei in das Textfeld des Issues oder Kommentars ziehen oder unter dem Feld
   klicken und sie auswählen. GitHub nimmt `.gz`-Dateien bis 25 MB; 24 Stunden sind meist 5–15 MB.

Die Datei enthält die Nachrichten der Wärmepumpe, das gewählte Innen- und Außengerät und die
Versionen von Integration und Bridges. Sie enthält keine Passwörter und keine Netzwerkadressen.
