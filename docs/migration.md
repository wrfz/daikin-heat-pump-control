**English** | [Deutsch](migration.de.md) | [Italiano](migration.it.md) | [Français](migration.fr.md)

# Migration from the previous ESPHome components

This guide is for you if your ESP32 boards run the previous ESPHome components
[Daikin-Rotex-HPSU-CAN](https://github.com/Trunks1982/Daikin-Rotex-HPSU-CAN) (CAN) and/or [esphome-components](https://github.com/wrfz/esphome-components) (UART). The integration
replaces them; the ESP32 boards then run only a small bridge firmware.

> [!IMPORTANT]
> Keep the order of the steps. The statistics (history) of your previous entities can only be taken
> over if the integration was set up while the ESP32 still ran the **latest version** of the previous
> components. Once the bridge firmware is flashed, nothing can be taken over any more (unless you
> flash the latest previous firmware again).

## 1. Update the previous components

Update the previous components to their latest version and flash them. This version tells the
integration which entity belongs to which value.

## 2. Install the integration

1. Open the Marketplace (*Settings → Marketplace*) and add `https://github.com/wrfz/daikin-heat-pump-control` from the ⋮ menu under *Custom
   repositories* (category *Integration*).
2. Install *Daikin Heat Pump Control* and restart Home Assistant.

## 3. Set up the integration

*Settings → Devices & services → Add integration → Daikin Heat Pump Control*. Assign your ESP32 to
each bus; it is marked with `*` because it still runs the previous firmware. The integration now
reads which previous entity belongs to which value.

## 4. Flash the bridge firmware

You keep your configuration file; only the parts of the previous components are replaced. Everything
else stays, including `name` (so that ESPHome and Home Assistant keep the device), `wifi:`, `api:`,
`ota:` and your own additions. The examples in [`examples/`](../examples) show the result.

1. In the ESPHome dashboard, open the configuration of the node (e.g. `hpsu-can.yaml`) and **save a
   copy of it**, so you can go back if needed.
2. In `external_components:`, **replace** the entry of the previous component with the entry of the
   example (it loads `daikin_bridge`).
3. **Replace** the whole block `daikin_rotex_can:` and/or `daikin_rotex_uart:` with the block
   `daikin_bridge:` of the example. Set `canbus_id` / `uart_id` there to the `id` of your `canbus:` /
   `uart:`.
4. **Remove** `project:` under `esphome:` if present, and your own lambdas or automations that still
   use ids of the previous components.
5. **Compare** your `canbus:` / `uart:` with the example; your pins stay.
6. Click *Install* (compile and flash). If compiling stops with a message about the previous
   components, your file still contains leftovers of them.

The buses of the integration start as soon as the bridge firmware runs.

## 5. Take over the statistics

After the new entities recorded their first full hour, the repair issue *Take over the measurements
of the previous ESPHome entities* appears (*Settings → Repairs*). Open it, check the preview and
confirm. The hourly statistics of the previous entities are copied to the new ones.

## 6. Adjust your own configuration

Your dashboards, automations, scripts, helpers and the energy dashboard still use the previous
entity ids. Switch them to the new `daikin_*` entities.

The select **Electric heater** of the previous CAN component has no counterpart: switching the
backup heater stages while heating stops the circulation pump and the RoCon reports a flow error
(E9004). Remove it from your automations.
