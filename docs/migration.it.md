[English](migration.md) | [Deutsch](migration.de.md) | **Italiano** | [Français](migration.fr.md)

# Passaggio dai precedenti componenti ESPHome

Questa guida fa per te se sulle tue schede ESP32 girano i precedenti componenti ESPHome
[Daikin-Rotex-HPSU-CAN](https://github.com/Trunks1982/Daikin-Rotex-HPSU-CAN) (CAN) e/o [esphome-components](https://github.com/wrfz/esphome-components) (UART). L'integrazione li
sostituisce; sui tuoi ESP32 gira poi solo un piccolo firmware bridge.

> [!IMPORTANT]
> Rispetta l'ordine dei passi. Puoi riprendere le statistiche (storico) delle tue entità precedenti
> solo se configuri l'integrazione mentre sull'ESP32 gira ancora l'**ultima versione** dei componenti
> precedenti. Se hai già installato il firmware del bridge, non si può più riprendere nulla (a meno
> che tu non reinstalli l'ultimo firmware precedente).

## 1. Aggiornare i componenti precedenti

Aggiorna i componenti precedenti all'ultima versione e installali. Questa versione comunica
all'integrazione quale entità appartiene a quale valore.

## 2. Installare l'integrazione

1. Apri il Marketplace (*Impostazioni → Marketplace*) e, dal menu ⋮, aggiungi
   `https://github.com/wrfz/daikin-heat-pump-control` come repository personalizzato (categoria *Integrazione*).
2. Installa *Daikin Heat Pump Control* e riavvia Home Assistant.

## 3. Configurare l'integrazione

Vai su *Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Daikin Heat Pump Control* e
assegna il tuo ESP32 a ogni bus. È segnato con `*` perché usa ancora il firmware precedente.
L'integrazione legge così quale entità precedente appartiene a quale valore.

## 4. Installare il firmware del bridge

Il tuo file di configurazione resta; sostituisci solo le parti dei componenti precedenti. Tutto il
resto resta, anche il `name` (così ESPHome e Home Assistant conservano il dispositivo), `wifi:`,
`api:`, `ota:` e le tue aggiunte. Gli esempi in [`examples/`](../examples) mostrano il risultato.

1. Nella dashboard ESPHome apri la configurazione del nodo (ad es. `hpsu-can.yaml`) e **salvane una
   copia**, così puoi tornare indietro se serve.
2. In `external_components:` **sostituisci** la voce del componente precedente con la voce
   dell'esempio (carica `daikin_bridge`).
3. **Sostituisci** l'intero blocco `daikin_rotex_can:` e/o `daikin_rotex_uart:` con il blocco
   `daikin_bridge:` dell'esempio. Lì imposta `canbus_id` / `uart_id` sull'`id` del tuo `canbus:` /
   `uart:`.
4. **Rimuovi** `project:` sotto `esphome:`, se presente, e le tue lambda o automazioni che usano
   ancora ID dei componenti precedenti.
5. **Confronta** il tuo `canbus:` / `uart:` con l'esempio; i tuoi pin restano.
6. Clicca su *Installa* (compila e installa). Se la compilazione si interrompe con un messaggio sui
   componenti precedenti, nel tuo file ci sono ancora resti dei componenti precedenti.

I bus dell'integrazione partono appena il firmware del bridge è in funzione.

## 5. Riprendere le statistiche

Quando le nuove entità hanno registrato la prima ora completa, compare la segnalazione *Riprendere le
misure delle precedenti entità ESPHome* (*Impostazioni → Riparazioni*). Aprila, controlla l'anteprima
e conferma. Le statistiche orarie delle tue entità precedenti vengono copiate in quelle nuove.

## 6. Adattare la tua configurazione

Le tue dashboard, automazioni, script, helper e la dashboard energia usano ancora gli ID delle entità
precedenti. Passali alle nuove entità `daikin_*`.

La selezione **Resistenze elettriche** del precedente componente CAN non esiste più: attivare gli
stadi della resistenza durante il riscaldamento ferma la pompa di circolazione e la RoCon segnala un
errore di portata (E9004). Toglila dalle tue automazioni.
