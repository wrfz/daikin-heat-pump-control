"""Indoor units for the selection in the options.

The selection names the unit; it changes nothing in the polling. The
key is the model number on the type plate of a Rotex HPSU compact (V4, V5)
or the type code of newer units. Generations and order numbers follow the
Rotex manuals; every entry was seen on a type plate.

The options store the key only. A key is never changed in meaning, renamed
or removed; finer variants are added as new keys.

`protocol` is the UART protocol of the unit (`i` or `s`) once logs of the
unit show it, else None; with it the protocol need not be detected.

`defrost_optimization` tells whether the unit gets the defrost optimization
(HPSU compact V4 and V5).

`hot_water_step` is the step of the hot water setpoints 1-3 once a log of the
unit shows a value outside the fixed list, else None (the fixed list).

`circulation_pump` is False when the controller does not know the pump:
logs of the unit show 0 % and the boiler pump off on CAN while water flows
(the hydro board runs the pump), and the pump bit of UART 0x62 stays off.
Then these entities do not exist; the water pump of UART 0x60 is right.

`water_sensors` tells whether CAN and UART read Tv and Tr with their own
sensors (`separate`: HPSU compact V2/V4/V5, at the controller and at the
board of the heat pump) or the same ones (`shared`: Ultra/ECH2O, both at the
hydro board). It sets the defaults of the flow and return options.
"""

from dataclasses import dataclass
from enum import StrEnum
from typing import Final


class WaterSensors(StrEnum):
    """Whether CAN and UART read Tv and Tr with their own sensors."""

    SEPARATE = "separate"
    SHARED = "shared"


@dataclass(frozen=True, slots=True, kw_only=True)
class IndoorUnit:
    """An indoor unit as on its type plate."""

    model: str
    brand: str
    type: str
    generation: str
    tank_litres: int
    protocol: str | None = None
    defrost_optimization: bool = False
    hot_water_step: float | None = None
    water_sensors: WaterSensors = WaterSensors.SEPARATE
    circulation_pump: bool = True

    @property
    def label(self) -> str:
        """Return the label, e.g. 'Rotex HPSU compact V4 · 508 (H/C) DB · 500 l · 141532'."""
        return (
            f"{self.brand} {self.generation} · {self.type} · "
            f"{self.tank_litres} l · {self.model}"
        )


INDOOR_UNITS: Final[tuple[IndoorUnit, ...]] = (
    IndoorUnit(
        model="141535",
        brand="Rotex",
        type="308 (H/C) BIV",
        generation="HPSU compact V4",
        defrost_optimization=True,
        tank_litres=300,
    ),
    IndoorUnit(
        model="141532",
        brand="Rotex",
        type="508 (H/C) DB",
        generation="HPSU compact V4",
        defrost_optimization=True,
        tank_litres=500,
        protocol="i",
    ),
    IndoorUnit(
        model="141533",
        brand="Rotex",
        type="516 (H/C) DB",
        generation="HPSU compact V4",
        defrost_optimization=True,
        tank_litres=500,
        protocol="i",
    ),
    IndoorUnit(
        model="141574",
        brand="Rotex",
        type="308 H/C DB-5",
        generation="HPSU compact V5",
        defrost_optimization=True,
        tank_litres=294,
    ),
    IndoorUnit(
        model="141574-01",
        brand="Rotex",
        type="308 H/C DB",
        generation="HPSU compact V5",
        defrost_optimization=True,
        tank_litres=294,
        protocol="i",
    ),
    IndoorUnit(
        model="141575",
        brand="Rotex",
        type="508 H/C DB-5",
        generation="HPSU compact V5",
        defrost_optimization=True,
        tank_litres=477,
    ),
    IndoorUnit(
        model="141575-01",
        brand="Rotex",
        type="508 H/C DB",
        generation="HPSU compact V5",
        defrost_optimization=True,
        tank_litres=477,
        protocol="i",
    ),
    IndoorUnit(
        model="RHSX08P50D",
        brand="Rotex",
        type="8 kW",
        generation="HPSU compact Ultra",
        tank_litres=477,
        # The controller holds 47.5 °C as hot water setpoint 1.
        hot_water_step=0.5,
        water_sensors=WaterSensors.SHARED,
        circulation_pump=False,
    ),
    IndoorUnit(
        model="EHSX08P50DA3",
        brand="Daikin",
        type="8 kW",
        generation="Altherma 3 R ECH₂O",
        tank_litres=477,
        water_sensors=WaterSensors.SHARED,
        circulation_pump=False,
    ),
    IndoorUnit(
        model="EHSX16P50BB",
        brand="Daikin",
        type="16 kW",
        generation="Altherma",
        tank_litres=477,
        protocol="i",
    ),
    IndoorUnit(
        model="EHSXB016P50A",
        brand="Daikin",
        type="16 kW",
        generation="Altherma",
        tank_litres=477,
        protocol="i",
    ),
)

INDOOR_UNITS_BY_MODEL: Final[dict[str, IndoorUnit]] = {
    unit.model: unit for unit in INDOOR_UNITS
}


def indoor_protocol(model: object) -> str | None:
    """Return the UART protocol of an indoor unit, None if it is not known."""
    unit = INDOOR_UNITS_BY_MODEL.get(model) if isinstance(model, str) else None
    return unit.protocol if unit is not None else None


def indoor_hot_water_step(model: object) -> float | None:
    """Return the step of the hot water setpoints of an indoor unit, None if fixed."""
    unit = INDOOR_UNITS_BY_MODEL.get(model) if isinstance(model, str) else None
    return unit.hot_water_step if unit is not None else None


def indoor_defrost_optimization(model: object) -> bool | None:
    """Return whether an indoor unit has the defrost optimization, None if unknown."""
    unit = INDOOR_UNITS_BY_MODEL.get(model) if isinstance(model, str) else None
    return unit.defrost_optimization if unit is not None else None


def indoor_water_sensors(model: object) -> WaterSensors:
    """Return whether CAN and UART read their own Tv and Tr; separate if unknown."""
    unit = INDOOR_UNITS_BY_MODEL.get(model) if isinstance(model, str) else None
    return unit.water_sensors if unit is not None else WaterSensors.SEPARATE


def indoor_omitted(model: object) -> frozenset[str]:
    """Return the keys of the values an indoor unit does not report (both buses)."""
    unit = INDOOR_UNITS_BY_MODEL.get(model) if isinstance(model, str) else None
    if unit is not None and not unit.circulation_pump:
        return frozenset({"circulation_pump", "status_kesselpumpe"})
    return frozenset()


def indoor_unit_choices() -> list[tuple[str, str]]:
    """Return (model, label) of every indoor unit in the order of the selection."""
    return [(unit.model, unit.label) for unit in INDOOR_UNITS]
