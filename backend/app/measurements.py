"""Catalogue of measurements an activity can be tracked in.

Every log keeps the value as entered (value + unit) and a normalised value in the
measure's canonical unit, so entries in different units can be charted together.
"""

import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class Measure:
    key: str
    label: str
    canonical: str
    units: dict[str, float]  # unit -> multiplier to the canonical unit
    min_value: float
    max_value: float
    integer: bool = False


MEASURES: dict[str, Measure] = {
    m.key: m
    for m in (
        Measure("distance", "Distance", "km", {"km": 1.0, "mi": 1.609344, "m": 0.001}, 0, 1000),
        Measure("duration", "Time spent", "min", {"min": 1.0, "h": 60.0}, 0, 24 * 60),
        Measure("intensity", "Intensity (1-5)", "scale", {"scale": 1.0}, 1, 5, integer=True),
        Measure("count", "Count / reps", "count", {"count": 1.0}, 0, 100000, integer=True),
        Measure("weight", "Weight", "kg", {"kg": 1.0, "lb": 0.45359237}, 0, 1000),
        Measure("volume", "Volume", "l", {"l": 1.0, "ml": 0.001}, 0, 1000),
        Measure("energy", "Energy", "kcal", {"kcal": 1.0, "kJ": 0.239006}, 0, 100000),
    )
}


def normalise(measure: Measure, unit: str, value: float) -> float:
    return round(value * measure.units[unit], 6)


# (id, name, measure, default unit). Mirrored literally in the seeding migration.
BUILTIN_TYPES: list[tuple[uuid.UUID, str, str, str]] = [
    (uuid.UUID("150aa2a6-aae5-587d-aafc-7f01504d68b9"), "Running", "distance", "km"),
    (uuid.UUID("283aef01-ffe3-52f7-bfef-23dd41efde3b"), "Weights", "intensity", "scale"),
    (uuid.UUID("7eb5d8b3-67b0-5fd4-a51d-91e9a7e968d9"), "Reading", "duration", "min"),
    (uuid.UUID("a88b2c81-727b-5a72-ab5c-bf8109906a42"), "Gaming", "duration", "min"),
]
