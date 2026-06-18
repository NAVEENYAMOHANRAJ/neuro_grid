"""
IEEE 33-Bus Radial Distribution Test System
============================================
Standard topology: 33 buses, 32 branch lines, 5 normally-open tie switches.
Bus 1 = substation (slack bus, V = 1.0 pu).

References:
 - M. E. Baran & F. F. Wu, "Network reconfiguration in distribution systems
   for loss reduction and load balancing," IEEE Trans. Power Delivery, 1989.
"""
from __future__ import annotations

import math
from typing import Any, Dict, List, Tuple

try:
    import networkx as nx
except ImportError:  # graceful fallback at import time
    nx = None  # type: ignore[assignment]

# ── Bus Data ──────────────────────────────────────────────────────────────────
# (bus_id, P_load_kW, Q_load_kVAr)
BUS_DATA: List[Tuple[int, float, float]] = [
    (1,   0.0,    0.0),
    (2,  100.0,   60.0),
    (3,   90.0,   40.0),
    (4,  120.0,   80.0),
    (5,   60.0,   30.0),
    (6,   60.0,   20.0),
    (7,  200.0,  100.0),
    (8,  200.0,  100.0),
    (9,   60.0,   20.0),
    (10,  60.0,   20.0),
    (11,  45.0,   30.0),
    (12,  60.0,   35.0),
    (13,  60.0,   35.0),
    (14, 120.0,   80.0),
    (15,  60.0,   10.0),
    (16,  60.0,   20.0),
    (17,  60.0,   20.0),
    (18,  90.0,   40.0),
    (19,  90.0,   40.0),
    (20,  90.0,   40.0),
    (21,  90.0,   40.0),
    (22,  90.0,   40.0),
    (23,  90.0,   50.0),
    (24, 420.0,  200.0),
    (25, 420.0,  200.0),
    (26,  60.0,   25.0),
    (27,  60.0,   25.0),
    (28,  60.0,   20.0),
    (29, 120.0,   70.0),
    (30, 200.0,  600.0),
    (31, 150.0,   70.0),
    (32, 210.0,  100.0),
    (33,  60.0,   40.0),
]

# ── Branch Data (normally closed) ────────────────────────────────────────────
# (from_bus, to_bus, R_ohm, X_ohm)
BRANCH_DATA: List[Tuple[int, int, float, float]] = [
    (1,  2,  0.0922, 0.0470),
    (2,  3,  0.4930, 0.2511),
    (3,  4,  0.3660, 0.1864),
    (4,  5,  0.3811, 0.1941),
    (5,  6,  0.8190, 0.7070),
    (6,  7,  0.1872, 0.6188),
    (7,  8,  0.7114, 0.2351),
    (8,  9,  1.0300, 0.7400),
    (9,  10, 1.0440, 0.7400),
    (10, 11, 0.1966, 0.0650),
    (11, 12, 0.3744, 0.1238),
    (12, 13, 1.4680, 1.1550),
    (13, 14, 0.5416, 0.7129),
    (14, 15, 0.5910, 0.5260),
    (15, 16, 0.7463, 0.5450),
    (16, 17, 1.2890, 1.7210),
    (17, 18, 0.7320, 0.5740),
    (2,  19, 0.1640, 0.1565),
    (19, 20, 1.5042, 1.3554),
    (20, 21, 0.4095, 0.4784),
    (21, 22, 0.7089, 0.9373),
    (3,  23, 0.4512, 0.3083),
    (23, 24, 0.8980, 0.7091),
    (24, 25, 0.8960, 0.7011),
    (6,  26, 0.2030, 0.1034),
    (26, 27, 0.2842, 0.1447),
    (27, 28, 1.0590, 0.9337),
    (28, 29, 0.8042, 0.7006),
    (29, 30, 0.5075, 0.2585),
    (30, 31, 0.9744, 0.9630),
    (31, 32, 0.3105, 0.3619),
    (32, 33, 0.3410, 0.5302),
]

# ── Tie Switches (normally open — used for reconfiguration) ──────────────────
TIE_SWITCHES: List[Tuple[int, int]] = [
    (21, 8),   # S33
    (9, 15),   # S34
    (12, 22),  # S35
    (18, 33),  # S36
    (25, 29),  # S37
]

# ── Physical coordinates (radial layout for visualization) ───────────────────
def _generate_bus_coords() -> Dict[int, Tuple[float, float]]:
    """
    Generate (x, y) coordinates for the 33-bus system using a radial tree layout.
    Bus 1 at center-left; branches fan out rightward.
    """
    coords: Dict[int, Tuple[float, float]] = {}
    # Main feeder: 1→2→3→4→5→6→7→8→9→10→11→12→13→14→15→16→17→18
    main_feeder = list(range(1, 19))
    for i, bus in enumerate(main_feeder):
        coords[bus] = (i * 50, 250)

    # Branch 1: 2→19→20→21→22
    branch1 = [19, 20, 21, 22]
    for i, bus in enumerate(branch1):
        coords[bus] = (50 + (i + 1) * 50, 120)

    # Branch 2: 3→23→24→25
    branch2 = [23, 24, 25]
    for i, bus in enumerate(branch2):
        coords[bus] = (100 + (i + 1) * 50, 380)

    # Branch 3: 6→26→27→28→29→30→31→32→33
    branch3 = [26, 27, 28, 29, 30, 31, 32, 33]
    for i, bus in enumerate(branch3):
        coords[bus] = (250 + (i + 1) * 45, 450)

    return coords


BUS_COORDS = _generate_bus_coords()


# ── Graph Builder ─────────────────────────────────────────────────────────────
def build_graph(include_ties: bool = False) -> "nx.Graph":
    """Build a NetworkX graph of the IEEE 33-bus system."""
    if nx is None:
        raise ImportError("networkx is required: pip install networkx")

    G = nx.Graph()

    # Add buses as nodes
    for bus_id, p_kw, q_kvar in BUS_DATA:
        x, y = BUS_COORDS.get(bus_id, (0, 0))
        G.add_node(bus_id, p_kw=p_kw, q_kvar=q_kvar, x=x, y=y,
                   voltage_pu=1.0 if bus_id == 1 else 0.95 + (bus_id % 5) * 0.01,
                   is_fault=False, is_isolated=False)

    # Add branches as edges
    for frm, to, r, x_val in BRANCH_DATA:
        G.add_edge(frm, to, r_ohm=r, x_ohm=x_val, is_open=False, is_tie=False)

    # Add tie switches (normally open)
    if include_ties:
        for frm, to in TIE_SWITCHES:
            G.add_edge(frm, to, r_ohm=0.5, x_ohm=0.3, is_open=True, is_tie=True)

    return G


def get_neighbors(G: "nx.Graph", bus_id: int) -> List[int]:
    """Return connected neighbor bus IDs (only through closed lines)."""
    neighbors = []
    for n in G.neighbors(bus_id):
        edge = G.edges[bus_id, n]
        if not edge.get("is_open", False):
            neighbors.append(n)
    return neighbors


def get_all_neighbors(G: "nx.Graph", bus_id: int) -> List[int]:
    """Return all neighbor bus IDs including through open tie switches."""
    return list(G.neighbors(bus_id))


def get_bus_state(G: "nx.Graph") -> List[Dict[str, Any]]:
    """Return serializable state of all 33 buses."""
    states = []
    for bus_id in sorted(G.nodes):
        node = G.nodes[bus_id]
        x, y = BUS_COORDS.get(bus_id, (0, 0))
        states.append({
            "bus_id": bus_id,
            "x": x,
            "y": y,
            "p_kw": node.get("p_kw", 0),
            "q_kvar": node.get("q_kvar", 0),
            "voltage_pu": node.get("voltage_pu", 1.0),
            "stability_score": node.get("stability_score", 0.5),
            "is_fault": node.get("is_fault", False),
            "is_isolated": node.get("is_isolated", False),
        })
    return states


def get_edges_state(G: "nx.Graph") -> List[Dict[str, Any]]:
    """Return serializable state of all edges."""
    edges = []
    for u, v, data in G.edges(data=True):
        edges.append({
            "from": u,
            "to": v,
            "r_ohm": data.get("r_ohm", 0),
            "x_ohm": data.get("x_ohm", 0),
            "is_open": data.get("is_open", False),
            "is_tie": data.get("is_tie", False),
        })
    return edges


def find_nearest_tie_switch(G: "nx.Graph", bus_id: int) -> Tuple[int, int] | None:
    """Find the nearest tie switch to a given bus for reconfiguration."""
    if nx is None:
        return None

    best = None
    best_dist = float("inf")

    for frm, to in TIE_SWITCHES:
        # Distance in graph hops from bus_id to either end of tie
        try:
            d1 = nx.shortest_path_length(G, bus_id, frm)
        except nx.NetworkXNoPath:
            d1 = float("inf")
        try:
            d2 = nx.shortest_path_length(G, bus_id, to)
        except nx.NetworkXNoPath:
            d2 = float("inf")

        d = min(d1, d2)
        if d < best_dist:
            best_dist = d
            best = (frm, to)

    return best
