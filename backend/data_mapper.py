"""
Data Mapper: UCI Smart Grid Stability Dataset → IEEE 33-Bus Nodes
=================================================================
Maps the 4-consumer features (tau1–4, p1–4, g1–4) cyclically onto the
33 bus nodes so each bus has a (tau, p, g) tuple at every simulation step.
"""
from __future__ import annotations

from typing import Any, Dict

import pandas as pd


# The UCI stability dataset has 4 "participant" columns.
# We assign bus b to participant ( (b-1) % 4 ) + 1.
_PARTICIPANT_MAP = {b: ((b - 1) % 4) + 1 for b in range(1, 34)}


def get_bus_features(bus_id: int, step: int, df: pd.DataFrame) -> Dict[str, Any]:
    """
    Return stability features for a bus at a given simulation step.

    Parameters
    ----------
    bus_id : int  (1..33)
    step   : int  (row index, wraps around)
    df     : pd.DataFrame  — smart_grid_stability_augmented.csv

    Returns
    -------
    dict with keys: tau, p, g, stab (float label: 1.0=stable, 0.0=unstable)
    """
    idx = step % len(df)
    row = df.iloc[idx]

    participant = _PARTICIPANT_MAP.get(bus_id, 1)

    tau = float(row.get(f"tau{participant}", 0.0))
    p   = float(row.get(f"p{participant}", 0.0))
    g   = float(row.get(f"g{participant}", 0.0))

    stab_raw = row.get("stabf", row.get("stab", "stable"))
    if isinstance(stab_raw, str):
        stab = 1.0 if stab_raw.strip().lower() == "stable" else 0.0
    else:
        stab = 1.0 if float(stab_raw) > 0 else 0.0

    return {"tau": tau, "p": p, "g": g, "stab": stab}


def get_all_bus_features(step: int, df: pd.DataFrame) -> Dict[int, Dict[str, Any]]:
    """Return features for all 33 buses at a given step."""
    return {bus_id: get_bus_features(bus_id, step, df) for bus_id in range(1, 34)}
