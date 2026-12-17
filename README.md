**English** | [Deutsch](README.de.md) | [Italiano](README.it.md) | [Français](README.fr.md)

# Daikin Heat Pump Control

Home Assistant integration for Daikin heat pumps with the RoCon controller (Rotex HPSU, Daikin
Altherma, ECH₂O). It reads and writes the values of the RoCon over CAN and reads the values of the outdoor unit over
UART (serial). One or two ESP32 boards with a small ESPHome firmware serve as bridge; all the
logic runs in Home Assistant.

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Features

- CAN: about 110 values of the RoCon (temperatures, flow, pressure, operating mode, error code,
  settings, energy counters); settings can be written (number, select, switch). The backup heater
  power is the power the RoCon gives the heater from its settings, not a measurement; heater stages
  switched by hand on the RoCon are not part of it. For its energy use the helper "Integral".
- UART: values of the refrigerant circuit (compressor, fan, expansion valve, pressures, superheat,
  subcooling); protocol I or S from the indoor unit or detected automatically; 14 outdoor units.
- Computed values: thermal power, spread, COP/EER, deltas, smoothed values; system diagnosis
  (valves, spread, flow); optimized defrosting; button for a hot water run.
- Defrost statistics: number and time of the defrosts today, this month, in the last 30 days, in
  the heating season (from July 1) and in total, and the last defrost with its conditions.
- Panel "Heat pump" in the sidebar and card `custom:daikin-heat-pump-card` with the schematic of the
  heat pump (light, dark, petrol), animations and all values; tabs for the time programs and the
  defrosts (periods, defrosts per day, last defrosts).
- Settings (tab for admins): back up the settings of the RoCon in Home Assistant, compare a backup
  with the heat pump and restore chosen settings, download and import backups as files; log of
  every change of a setting with its source (control panel, Home Assistant user or automation,
  integration, backup).

## Requirements

- Home Assistant 2026.11 or later.
- An ESP32 with a CAN transceiver at the CAN bus of the RoCon controller and/or an ESP32 at the X10A
  connector of the indoor unit (both buses on one ESP32 are possible).
- ESPHome 2026.12 or later to build the bridge firmware.

## Installation

> [!IMPORTANT]
> **Coming from the previous ESPHome components?** Follow the [migration guide](docs/migration.md)
> instead; it keeps the history of your previous entities.

### 1. Integration

1. Open the Marketplace (*Settings → Marketplace*) and add `https://github.com/wrfz/daikin-heat-pump-control` from the ⋮ menu under
   *Custom repositories* (category *Integration*).
2. Install *Daikin Heat Pump Control* and restart Home Assistant.

### 2. Bridge firmware

> [!TIP]
> The [setup guide](docs/setup/README.md) explains the hardware, the wiring of CAN and UART and
> the flashing step by step, with drawings.

1. Copy the matching example from [`examples/`](examples) next to your ESPHome configuration:
   - `daikin-can-bridge.yaml` – CAN
   - `daikin-uart-bridge.yaml` – UART
   - `daikin-can-uart-bridge.yaml` – both buses on one ESP32
2. Adjust the values marked with `# Adjust`: node name, board, pins and the names of your secrets
   (`wifi_ssid`, `wifi_password`, `daikin_api_key`, `daikin_ota_password`).
3. Compile and flash.

ESPHome loads the bridge component from this repository when compiling; everything else is in the
example. For a fixed version set `ref:` under `external_components` to a release tag instead of
`main`.

### 3. Set up

*Settings → Devices & services → Add integration → Daikin Heat Pump Control*. The integration lists
the ESPHome nodes it finds; assign a node to each bus. A node can also be entered by host, port and
API key.

## Options

*Configure* on the integration:

- **Bus and polling**: polling interval (global and per group), offsets and limits of the system
  diagnosis, outdoor unit and UART protocol.
- **Dashboard**: panel in the sidebar on/off, COP on/off, external values (electric power, room
  temperature, …) and the rows of the info box.

## Dashboard

![Dashboard of the heat pump](docs/images/dashboard-en.png)

The panel *Heat pump* shows the schematic with all values. The card is available in every dashboard
without a resource:

```yaml
type: custom:daikin-heat-pump-card
```

Appearance (layout, animations, colours) is set in the card editor or, for the panel, with the gear
icon (admins).

## Troubleshooting

- **Repair issue "Update the bridge firmware"**: the node runs an older bridge firmware; flash the
  current example.
- **No UART values**: the UART entities appear once the protocol of the indoor unit is detected,
  usually within seconds. If that does not happen, choose your indoor unit or force the protocol
  (I or S) in the options under *Protocol (UART)*.
- **Diagnostics**: *Download diagnostics* on the integration contains the state of the bridges, the
  last frames and the values.
- **Log for an issue**: record one with the debugger and attach it, see
  [Debugger](docs/debugger.md).

## Development

```bash
pytest                                   # tests against the simulated heat pump and ESPs
pytest -m e2e                            # bridge firmware on the ESPHome host platform
ruff check . && ruff format --check .
mypy -p custom_components.daikin_heat_pump_control
cd frontend-src && npm ci && npm run lint && npm test && npm run build
```

## Support

If the integration is useful to you, you can buy me a coffee. Thank you!

<a href="https://buymeacoffee.com/wrfz"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="40"></a>

## Trademarks

This project is not affiliated with, endorsed by or connected to Daikin Industries, Ltd. or its
subsidiaries. Daikin, Rotex, Altherma and ECH₂O are trademarks of their respective owners; they are
used only to describe which devices the integration works with.

## License

[Apache License 2.0](LICENSE)
