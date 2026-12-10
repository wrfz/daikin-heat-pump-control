[English](debugger.md) | [Deutsch](debugger.de.md) | **Italiano** | [Français](debugger.fr.md)

# Debugger: registrare un log per una issue

Il debugger di Daikin Heat Pump Control mostra cosa l'integrazione invia alla pompa di calore e riceve da essa tramite
CAN e UART. Per una issue su GitHub la cosa più utile è una **registrazione**: un file con tutti i
messaggi di alcune ore, con riscaldamento, acqua calda e sbrinamento.

## 1. Attivare il debugger

1. *Impostazioni → Dispositivi e servizi → Daikin Heat Pump Control → Configura*.
2. Scegliere **Dashboard**.
3. Attivare **Pannello di debug nella barra laterale** e salvare.

Nella barra laterale compare la voce **Debugger** (solo amministratori).

## 2. La pagina in breve

![Debugger](images/debugger/it-overview.png)

- In alto: cosa mostra la pagina (dati in tempo reale) e i pulsanti per esportare o importare.
- Sotto: l'intervallo di tempo e le schede **Curve** e **Log** con i messaggi della pompa di calore.
- In fondo: **Registrazioni**. Per una issue basta questo.

Nella scheda **Log** la prima riga termina con **Master: sì**. Se c'è scritto *no*, un'altra istanza
di Home Assistant comunica con i bridge. In tal caso aprire il pannello **Pompa di calore** e
cliccare **Diventa master**, oppure fermare l'altra istanza.

## 3. Avviare una registrazione

1. Cliccare **▸ Registrazioni** in fondo alla pagina.
2. Lasciare le impostazioni predefinite: **Durata massima 24 h** e tutti e tre gli **Obiettivi**
   (*Produzione di acqua calda*, *30 min di riscaldamento*, *Sbrinamento*).
3. Cliccare **Avvia registrazione**.

![Avviare una registrazione](images/debugger/it-start.png)

La registrazione gira in Home Assistant, il browser si può chiudere. Termina da sola 20 minuti dopo
che tutti gli obiettivi sono raggiunti, al più tardi alla durata massima. Con 7 °C o più all'esterno
la pompa di calore non deve sbrinare; quell'obiettivo conta allora come raggiunto.

Durante la registrazione l'elenco mostra quali obiettivi sono raggiunti (✔), in corso (●) o ancora
aperti (◻):

![Registrazione in corso](images/debugger/it-running.png)

Non riavviare Home Assistant durante la registrazione, altrimenti viene interrotta.

Per un problema che si può riprodurre subito basta una registrazione breve: scegliere ad es.
**10 min**, togliere gli obiettivi, avviare, riprodurre il problema e cliccare **Termina
registrazione**.

## 4. Scaricare e allegare il file

![Scaricare una registrazione](images/debugger/it-done.png)

1. Controllare la riga della registrazione:
   - **Fine**: meglio *obiettivi raggiunti* o *completa*.
   - **TX / master**: dovrebbe essere *sì*.
2. Cliccare **Scarica**. Si ottiene un file come `daikin-recording-20261209T180012Z.json.gz`.
3. Su GitHub trascinare il file nel campo di testo della issue o del commento, oppure cliccare sotto
   il campo per sceglierlo. GitHub accetta file `.gz` fino a 25 MB; 24 ore sono di solito 5–15 MB.

Il file contiene i messaggi della pompa di calore, l'unità interna ed esterna scelte e le versioni
dell'integrazione e dei bridge. Non contiene password né indirizzi di rete.
