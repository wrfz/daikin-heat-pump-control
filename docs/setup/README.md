**English** | [Deutsch](README.de.md) | [Italiano](README.it.md) | [Français](README.fr.md)

# Set up the bridge (ESP32)

The integration talks to the heat pump through one or two ESP32 boards. They run a small ESPHome
firmware, the **bridge**: it passes the frames of the CAN bus and of the serial connector (UART)
to Home Assistant and back. All the logic is in Home Assistant, so the firmware rarely changes.

![Overview: Home Assistant, the ESP32 bridges and the connectors of the indoor unit](images/overview.svg)

| Bus | Connector | What it gives you |
|---|---|---|
| **CAN** | `J13` on the RoCon BM1 board | Values and settings of the RoCon controller – read **and** write |
| **UART** | `X10A` on the A1P board | Values of the refrigerant circuit and the outdoor unit – read only |

> [!WARNING]
> **Disconnect the indoor and the outdoor unit from the mains before you open the unit.** Work on the
> heat pump is at your own risk; it can void the warranty and the support of the manufacturer.
> Nobody involved in this project accepts liability for damage.

> [!TIP]
> **Already running the previous ESPHome components?** Follow the
> [migration guide](../migration.md) – it keeps the history of your entities. The wiring stays as it
> is.

## Which way?

| You want | Follow |
|---|---|
| Values and settings of the heat pump – the usual start | **[CAN](can.md)** |
| Values of the refrigerant circuit in addition – later, once CAN runs | **[UART](uart.md)** (also works on its own) |
| Both buses on **one** ESP32 (J13 and X10A close together, less hardware) | **[CAN + UART on one ESP32](can-uart.md)** |

Each way is a complete guide from the hardware to the first values. The basics below are the same
for all of them; the guides link here.

## Basics

### Software

- Home Assistant 2026.11 or later with the integration *Daikin Heat Pump Control* installed
  (see the [README](../../README.md#installation)).
- The **ESPHome Device Builder** (app in Home Assistant, or ESPHome on your computer), version
  2026.12 or later.
- For the first flash: Google Chrome or Microsoft Edge (Firefox and Safari cannot talk to USB
  devices).

### Prepare ESPHome

The examples read the WLAN and the keys from your `secrets.yaml` (in the ESPHome Device Builder:
*⋮ → Secrets*). Add once:

```yaml
wifi_ssid: "MyWLAN"
wifi_password: "my-wlan-password"
daikin_api_key: "…"        # 32 random bytes, base64
daikin_ota_password: "…"   # any password for updates over WLAN
```

Get an API key: when you create a new device, ESPHome shows one – copy it. Or create one yourself,
e.g. with `openssl rand -base64 32`. One key for all your bridges is fine.

### Flash the ESP32

![Steps: example YAML, first flash over USB, updates over WLAN, Home Assistant](images/flow.svg)

1. In the ESPHome Device Builder: **+ New device** → enter the name of the example (e.g.
   `daikin-can`) → *ESP32-S3* → skip the install.
2. Open the new device with **Edit** and replace the whole content with the example of your way.
   Adjust the lines marked `# Adjust`; keep the name.
3. **Save**, then **Install**:
   - *Plug into this computer* – connect the ESP32 by USB to the computer with the browser and pick
     its port. The browser builds and flashes the firmware; the first build takes a few minutes.
   - Or *Manual download* → *Factory format* and flash the file with
     [web.esphome.io](https://web.esphome.io).
4. The ESP32 restarts and joins your WLAN. In the ESPHome Device Builder it turns *Online*.

From now on, updates go over WLAN: *Install → Wirelessly*.

> [!TIP]
> **The browser does not find the board?** Use a USB cable with data lines. Put the board into its
> download mode: on the ATOM S3 Lite hold the button on the side for about two seconds until the
> green LED lights up, on other boards hold *BOOT* while plugging in.

On the command line (ESPHome on your computer): put the example next to your `secrets.yaml`, then
`esphome run <example>.yaml`.

Lines without `# Adjust` – bit rate, serial settings, the `daikin_bridge:` block – stay as they
are. You may add your own components (sensors, relays, …) at the end of the file. Do **not** declare
the API actions of the bridge yourself; the component brings them. For a fixed version set `ref:` to
a release tag instead of `main`.

### Add to Home Assistant

Home Assistant finds a new ESP32 and offers it in the **ESPHome** integration (*Settings → Devices &
services*). Add it there – the integration takes the API key from it. Then:

- **First bridge:** *Add integration → Daikin Heat Pump Control*. The integration lists the ESPHome
  nodes it finds; choose the node for each bus.
- **Another bridge later** (e.g. UART after CAN): on the integration *⋮ → Reconfigure → Search the
  ESPHome devices* and assign the new node to its bus. The bus that already runs keeps its node.

A node can also be entered by host, port and API key (*Enter a node manually*).

### Check the bridge

The integration creates a device per ESP32 (*Daikin Bridge …*) with diagnostic entities:

| Entity | Good value |
|---|---|
| Connection | connected |
| Wi-Fi signal | better than −75 dBm |
| Bridge version | the version of the current example |
| CAN / UART buffer overflows | 0 |

The checks of each bus are in its guide. *Download diagnostics* on the integration shows the last
frames of each bus.

### General troubleshooting

| Problem | What to check |
|---|---|
| Browser finds no board | USB cable with data lines, download mode, Chrome or Edge |
| Node stays offline | WLAN name and password in `secrets.yaml`, signal at the place of the heat pump |
| Repair issue *Update the bridge firmware on …* | The node runs an older bridge firmware: flash the current example |
| Values come in, nothing can be written | Another Home Assistant instance is the master of the bridge; press *Become master* in the panel |
| Compiling stops with a message about previous components | Remove `daikin_rotex_can:` / `daikin_rotex_uart:` and their `external_components` entry |
