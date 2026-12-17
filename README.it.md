[English](README.md) | [Deutsch](README.de.md) | **Italiano** | [Français](README.fr.md)

# Daikin Heat Pump Control

Integrazione di Home Assistant per pompe di calore Daikin con regolatore RoCon (Rotex HPSU, Daikin
Altherma, ECH₂O). Legge e scrive i valori della RoCon tramite CAN e legge i valori dell'unità esterna tramite UART
(seriale). Una o due schede ESP32 con un piccolo firmware ESPHome fanno da bridge; tutta la
logica gira in Home Assistant.

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Funzioni

- CAN: circa 110 valori della RoCon (temperature, portata, pressione, modalità di funzionamento,
  codice di errore, impostazioni, contatori di energia); le impostazioni si possono scrivere (number,
  select, switch). La potenza della resistenza è la potenza che la RoCon attribuisce alla resistenza
  in base alle sue impostazioni, non una misura; gli stadi attivati a mano sulla RoCon
  non sono inclusi. Per l'energia usare l'helper "Integrale".
- UART: valori del circuito frigorifero (compressore, ventilatore, valvola di espansione, pressioni,
  surriscaldamento, sottoraffreddamento); protocollo I o S dall'unità interna o riconosciuto automaticamente; 14 unità
  esterne.
- Valori calcolati: potenza termica, salto termico, COP/EER, differenze, valori livellati; diagnosi
  dell'impianto (valvole, salto termico, portata); sbrinamento ottimizzato; pulsante per una produzione di acqua calda.
- Statistiche di sbrinamento: numero e tempo degli sbrinamenti oggi, questo mese, negli ultimi 30
  giorni, nella stagione di riscaldamento (dal 1° luglio) e in totale, e l'ultimo sbrinamento con le
  sue condizioni.
- Pannello "Pompa di calore" nella barra laterale e card `custom:daikin-heat-pump-card` con lo schema
  della pompa di calore (chiaro, scuro, petrolio), animazioni e tutti i valori; schede per i
  programmi orari e lo sbrinamento (periodi, sbrinamenti al giorno, ultimi sbrinamenti).
- Impostazioni (scheda per gli amministratori): backup delle impostazioni del RoCon in Home Assistant,
  confronto di un backup con la pompa di calore e ripristino delle impostazioni scelte, download e
  importazione dei backup come file; registro di ogni modifica di un'impostazione con la sua fonte
  (pannello di comando, utente o automazione di Home Assistant, integrazione, backup).

## Requisiti

- Home Assistant 2026.11 o successivo.
- Un ESP32 con transceiver CAN sul bus CAN del regolatore RoCon e/o un ESP32 sul connettore X10A
  dell'unità interna (entrambi i bus su un solo ESP32 sono possibili).
- ESPHome 2026.12 o successivo per compilare il firmware del bridge.

## Installazione

> [!IMPORTANT]
> **Arrivi dai precedenti componenti ESPHome?** Allora segui la
> [guida alla migrazione](docs/migration.it.md): così tieni lo storico delle tue entità precedenti.

### 1. Integrazione

1. Apri il Marketplace (*Impostazioni → Marketplace*) e, dal menu ⋮, aggiungi
   `https://github.com/wrfz/daikin-heat-pump-control` come repository personalizzato (categoria *Integrazione*).
2. Installa *Daikin Heat Pump Control* e riavvia Home Assistant.

### 2. Firmware del bridge

> [!TIP]
> La [guida alla configurazione](docs/setup/README.it.md) spiega passo per passo l'hardware, il
> cablaggio di CAN e UART e la programmazione, con schemi.

1. Copia l'esempio adatto da [`examples/`](examples) accanto alla tua configurazione ESPHome:
   - `daikin-can-bridge.yaml` – CAN
   - `daikin-uart-bridge.yaml` – UART
   - `daikin-can-uart-bridge.yaml` – entrambi i bus su un ESP32
2. Adatta i valori segnati con `# Adjust`: nome del nodo, scheda, pin e i nomi dei tuoi secret
   (`wifi_ssid`, `wifi_password`, `daikin_api_key`, `daikin_ota_password`).
3. Compila e installa il firmware.

Durante la compilazione ESPHome carica il componente del bridge da questo repository; tutto il resto
è nell'esempio. Per una versione fissa imposta `ref:` sotto `external_components` su un tag di
rilascio invece di `main`.

### 3. Configurazione

*Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Daikin Heat Pump Control*.
L'integrazione elenca i nodi ESPHome trovati; assegna un nodo a ogni bus. Puoi anche inserire un nodo
con host, porta e chiave API.

## Opzioni

*Configura* sull'integrazione:

- **Bus e interrogazione**: intervallo di interrogazione (globale e per gruppo), offset e limiti della
  diagnosi dell'impianto, unità esterna e protocollo UART.
- **Dashboard**: pannello nella barra laterale sì/no, COP sì/no, valori esterni (potenza elettrica,
  temperatura ambiente, …) e le righe del riquadro informativo.

## Dashboard

![Dashboard della pompa di calore](docs/images/dashboard-it.png)

Il pannello *Pompa di calore* mostra lo schema con tutti i valori. La card è disponibile in ogni
dashboard senza risorsa:

```yaml
type: custom:daikin-heat-pump-card
```

L'aspetto (layout, animazioni, colori) lo imposti nell'editor della card o, per il pannello, con
l'icona dell'ingranaggio (amministratori).

## Risoluzione dei problemi

- **Segnalazione "Aggiornare il firmware bridge"**: sul nodo gira un firmware del bridge più vecchio;
  installa l'esempio attuale.
- **Nessun valore UART**: le entità UART compaiono appena il protocollo dell'unità interna è
  riconosciuto, di solito in pochi secondi. Se non succede, scegli la tua unità interna o forza il
  protocollo (I o S) nelle opzioni in *Protocollo (UART)*.
- **Diagnostica**: *Scarica diagnostica* sull'integrazione contiene lo stato dei bridge, gli ultimi
  frame e i valori.
- **Log per una issue**: registrarlo con il debugger e allegarlo, vedi
  [Debugger](docs/debugger.it.md).

## Sviluppo

```bash
pytest                                   # test con pompa di calore ed ESP simulati
pytest -m e2e                            # firmware del bridge sulla piattaforma host di ESPHome
ruff check . && ruff format --check .
mypy -p custom_components.daikin_heat_pump_control
cd frontend-src && npm ci && npm run lint && npm test && npm run build
```

## Sostieni

Se l'integrazione ti è utile, puoi offrirmi un caffè. Grazie!

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Marchi

Questo progetto non è affiliato, approvato né collegato a Daikin Industries, Ltd. o alle sue società
controllate. Daikin, Rotex, Altherma ed ECH₂O sono marchi dei rispettivi proprietari; sono citati solo
per indicare con quali apparecchi funziona l'integrazione.

## Licenza

[Apache License 2.0](LICENSE)
