[English](README.md) | [Deutsch](README.de.md) | **Italiano** | [Français](README.fr.md)

# Configurare il bridge (ESP32)

L'integrazione comunica con la pompa di calore tramite uno o due ESP32. Su di essi gira un piccolo
firmware ESPHome, il **bridge**: inoltra a Home Assistant i frame del bus CAN e dell'interfaccia
seriale (UART) e viceversa. Tutta la logica è in Home Assistant, quindi il firmware va aggiornato solo
di rado.

![Panoramica: Home Assistant, i bridge ESP32 e i connettori dell'unità interna](images/overview.svg)

| Bus | Connettore | Cosa fornisce |
|---|---|---|
| **CAN** | `J13` sulla scheda RoCon BM1 | Valori e impostazioni del regolatore RoCon – lettura **e** scrittura |
| **UART** | `X10A` sulla scheda A1P | Valori del circuito frigorifero e dell'unità esterna – solo lettura |

> [!WARNING]
> **Scollega dalla rete l'unità interna e quella esterna prima di aprire l'apparecchio.** Gli
> interventi sulla pompa di calore sono a tuo rischio; garanzia e assistenza del produttore possono
> decadere. Nessuno di questo progetto si assume responsabilità per eventuali danni.

> [!TIP]
> **Usi ancora i precedenti componenti ESPHome?** Segui la
> [guida alla migrazione](../migration.it.md) – mantiene lo storico delle tue entità. Il cablaggio resta
> com'è.

## Quale percorso?

| Vuoi | Guida |
|---|---|
| Valori e impostazioni della pompa di calore – il punto di partenza abituale | **[CAN](can.it.md)** |
| In più i valori del circuito frigorifero – più tardi, quando il CAN funziona | **[UART](uart.it.md)** (funziona anche da solo) |
| Entrambi i bus su **un solo** ESP32 (J13 e X10A vicini, meno hardware) | **[CAN + UART su un ESP32](can-uart.it.md)** |

Ogni percorso è una guida completa, dall'hardware ai primi valori. Le basi qui sotto valgono per
tutti; le guide rimandano qui.

## Basi

### Software

- Home Assistant 2026.11 o successivo con l'integrazione *Daikin Heat Pump Control* installata
  (vedi il [README](../../README.it.md#installazione)).
- L'**ESPHome Device Builder** (app in Home Assistant o ESPHome sul tuo computer), versione 2026.12 o
  successiva.
- Per la prima programmazione: Google Chrome o Microsoft Edge (Firefox e Safari non possono
  comunicare con i dispositivi USB).

### Preparare ESPHome

Gli esempi leggono Wi-Fi e chiavi dal tuo `secrets.yaml` (nell'ESPHome Device Builder:
*⋮ → Secrets*). Aggiungi una volta:

```yaml
wifi_ssid: "MioWiFi"
wifi_password: "mia-password-wifi"
daikin_api_key: "…"        # 32 byte casuali, base64
daikin_ota_password: "…"   # password a piacere per gli aggiornamenti via Wi-Fi
```

ESPHome mostra una chiave API quando crei un nuovo dispositivo – copiala. Oppure creala tu, p. es.
con `openssl rand -base64 32`. Una chiave per tutti i tuoi bridge basta.

### Programmare l'ESP32

![Passi: YAML di esempio, prima programmazione via USB, aggiornamenti via Wi-Fi, Home Assistant](images/flow.svg)

1. Nell'ESPHome Device Builder: **+ New device** → inserisci il nome dell'esempio (p. es.
   `daikin-can`) → *ESP32-S3* → salta l'installazione.
2. Apri il nuovo dispositivo con **Edit** e sostituisci tutto il contenuto con l'esempio del tuo
   percorso. Adatta le righe marcate `# Adjust`; mantieni il nome.
3. **Save**, poi **Install**:
   - *Plug into this computer* – collega l'ESP32 via USB al computer con il browser e scegli la sua
     porta. Il browser compila e programma il firmware; la prima compilazione richiede qualche minuto.
   - Oppure *Manual download* → *Factory format* e programma il file con
     [web.esphome.io](https://web.esphome.io).
4. L'ESP32 si riavvia e si collega al tuo Wi-Fi. Nell'ESPHome Device Builder passa a *Online*.

Da ora gli aggiornamenti passano via Wi-Fi: *Install → Wirelessly*.

> [!TIP]
> **Il browser non trova la scheda?** Usa un cavo USB con linee dati. Metti la scheda in modalità
> download: sull'ATOM S3 Lite tieni premuto il tasto laterale per circa due secondi finché si accende il
> LED verde; su altre schede tieni premuto *BOOT* mentre la colleghi.

Da riga di comando (ESPHome sul tuo computer): metti l'esempio accanto al tuo `secrets.yaml`, poi
`esphome run <esempio>.yaml`.

Le righe senza `# Adjust` – velocità, parametri seriali, il blocco `daikin_bridge:` – restano come
sono. Puoi aggiungere componenti tuoi (sensori, relè, …) alla fine del file. **Non** dichiarare tu le
azioni API del bridge; le porta il componente. Per una versione fissa imposta `ref:` su un tag di
release invece di `main`.

### Aggiungere a Home Assistant

Home Assistant trova un nuovo ESP32 e lo propone nell'integrazione **ESPHome** (*Impostazioni →
Dispositivi e servizi*). Aggiungilo lì – l'integrazione ne prende poi la chiave API. Quindi:

- **Primo bridge:** *Aggiungi integrazione → Daikin Heat Pump Control*. L'integrazione elenca i nodi
  ESPHome trovati; scegli il nodo per ciascun bus.
- **Altro bridge più tardi** (p. es. UART dopo CAN): sull'integrazione *⋮ → Riconfigura → Cerca tra i
  dispositivi ESPHome* e assegna il nuovo nodo al suo bus. Il bus già in funzione mantiene il suo nodo.

Un nodo si può anche inserire con host, porta e chiave API (*Inserisci un nodo manualmente*).

### Verificare il bridge

L'integrazione crea un dispositivo per ogni ESP32 (*Daikin Bridge …*) con entità di diagnostica:

| Entità | Valore corretto |
|---|---|
| Connessione | connesso |
| Segnale Wi-Fi | migliore di −75 dBm |
| Versione bridge | la versione dell'esempio attuale |
| Overflow buffer CAN / UART | 0 |

Le verifiche di ciascun bus sono nella sua guida. *Scarica diagnostica* sull'integrazione mostra gli
ultimi frame di ciascun bus.

### Risoluzione generale dei problemi

| Problema | Cosa controllare |
|---|---|
| Il browser non trova la scheda | Cavo USB con linee dati, modalità download, Chrome o Edge |
| Il nodo resta offline | Nome e password del Wi-Fi in `secrets.yaml`, segnale nel punto della pompa di calore |
| Riparazione *Aggiornare il firmware bridge su …* | Il nodo usa un firmware bridge più vecchio: programma l'esempio attuale |
| I valori arrivano, la scrittura non funziona | Un'altra istanza di Home Assistant è master del bridge; premi *Diventa master* nel pannello |
| La compilazione si ferma con un messaggio sui componenti precedenti | Rimuovi `daikin_rotex_can:` / `daikin_rotex_uart:` e la loro voce in `external_components` |
