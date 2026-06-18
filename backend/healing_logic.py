"""
Self-Healing Logic Module
=========================
Three-phase autonomous fault handling:

1. **Detection** — voltage drop below 0.9 pu.
2. **Isolation** — open the branch connecting the faulted bus.
3. **Restoration** — find stable neighbor via NeighborStabilityAgent,
                      close the nearest tie-switch to reroute power.

All events are logged in a structured HealingEventLog.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

try:
    import networkx as nx
except ImportError:
    nx = None  # type: ignore

from .ieee33bus import find_nearest_tie_switch, get_neighbors, get_all_neighbors, TIE_SWITCHES

logger = logging.getLogger("neuron_grid.healing")


class HealingEvent:
    """A single healing event (detect / isolate / restore)."""

    __slots__ = ("timestamp", "bus_id", "phase", "description",
                 "neighbor_id", "neighbor_score", "tie_switch")

    def __init__(
        self,
        bus_id: int,
        phase: str,
        description: str,
        neighbor_id: int | None = None,
        neighbor_score: float | None = None,
        tie_switch: tuple | None = None,
    ):
        self.timestamp = datetime.now(timezone.utc).isoformat()
        self.bus_id = bus_id
        self.phase = phase
        self.description = description
        self.neighbor_id = neighbor_id
        self.neighbor_score = neighbor_score
        self.tie_switch = tie_switch

    def to_dict(self) -> Dict[str, Any]:
        d: Dict[str, Any] = {
            "timestamp": self.timestamp,
            "bus_id": self.bus_id,
            "phase": self.phase,
            "description": self.description,
        }
        if self.neighbor_id is not None:
            d["neighbor_id"] = self.neighbor_id
        if self.neighbor_score is not None:
            d["neighbor_score"] = self.neighbor_score
        if self.tie_switch is not None:
            d["tie_switch"] = list(self.tie_switch)
        return d

    def __repr__(self) -> str:
        return self.description


class HealingLogic:
    """
    Autonomous self-healing controller for the IEEE 33-bus grid.

    Usage:
        healer = HealingLogic(graph)
        events = healer.run_healing_cycle(fault_bus, agent, df, step)
    """

    VOLTAGE_THRESHOLD = 0.9  # per-unit

    def __init__(self, graph: "nx.Graph") -> None:
        self.graph = graph
        self.event_log: List[HealingEvent] = []

    # ── Phase 1: Detection ────────────────────────────────────────────────

    def detect_fault(self, bus_id: int, voltage_pu: float | None = None) -> bool:
        """
        Returns True if the bus voltage is below the threshold.
        If voltage_pu is not supplied, reads from the graph node attribute.
        """
        if voltage_pu is None:
            voltage_pu = self.graph.nodes[bus_id].get("voltage_pu", 1.0)

        is_fault = voltage_pu < self.VOLTAGE_THRESHOLD
        if is_fault:
            self.graph.nodes[bus_id]["is_fault"] = True
            self.graph.nodes[bus_id]["voltage_pu"] = voltage_pu
        return is_fault

    # ── Phase 2: Isolation ────────────────────────────────────────────────

    def isolate_fault(self, bus_id: int) -> HealingEvent:
        """
        Open all branches connected to the faulted bus to isolate it.
        Returns a HealingEvent describing the action.
        """
        self.graph.nodes[bus_id]["is_isolated"] = True
        opened_edges = []

        for neighbor in list(self.graph.neighbors(bus_id)):
            edge = self.graph.edges[bus_id, neighbor]
            if not edge.get("is_open", False):
                edge["is_open"] = True
                opened_edges.append((bus_id, neighbor))

        desc = f"ISOLATED Bus {bus_id} — opened {len(opened_edges)} line(s): {opened_edges}"
        event = HealingEvent(bus_id=bus_id, phase="ISOLATE", description=desc)
        self.event_log.append(event)
        logger.warning(desc)
        return event

    # ── Phase 3: Restoration ──────────────────────────────────────────────

    def restore_power(
        self,
        bus_id: int,
        neighbor_predictions: Dict[int, float],
    ) -> Optional[HealingEvent]:
        """
        Find the most stable neighbor and close the nearest tie-switch
        to reroute power through it.
        """
        # Find best stable neighbor
        best_neighbor = None
        best_score = 0.0

        for nbr_id, score in neighbor_predictions.items():
            if score > best_score and score > self.VOLTAGE_THRESHOLD:
                best_score = score
                best_neighbor = nbr_id

        if best_neighbor is None:
            desc = f"RESTORE FAILED — no neighbor with predicted stability > {self.VOLTAGE_THRESHOLD}"
            event = HealingEvent(bus_id=bus_id, phase="RESTORE_FAIL", description=desc)
            self.event_log.append(event)
            logger.error(desc)
            return event

        # Find and close nearest tie-switch
        tie = find_nearest_tie_switch(self.graph, best_neighbor)
        tie_str = f"({tie[0]}-{tie[1]})" if tie else "none"

        if tie:
            # Close the tie switch
            if self.graph.has_edge(tie[0], tie[1]):
                self.graph.edges[tie[0], tie[1]]["is_open"] = False
            else:
                self.graph.add_edge(tie[0], tie[1], r_ohm=0.5, x_ohm=0.3,
                                    is_open=False, is_tie=True)

        stability_label = "STABLE" if best_score > 0.9 else "MARGINAL"

        desc = (
            f"FAULT DETECTED @ {bus_id} -> "
            f"NEIGHBOR {best_neighbor} PREDICTION: {stability_label} "
            f"(score={best_score:.2f}) -> INITIATING REROUTE via tie-switch {tie_str}"
        )

        event = HealingEvent(
            bus_id=bus_id,
            phase="RESTORE",
            description=desc,
            neighbor_id=best_neighbor,
            neighbor_score=best_score,
            tie_switch=tie,
        )
        self.event_log.append(event)
        logger.warning(desc)
        return event

    # ── Full Healing Cycle ────────────────────────────────────────────────

    def run_healing_cycle(
        self,
        fault_bus: int,
        agent: Any,          # NeighborStabilityAgent
        df: Any,             # pandas DataFrame
        step: int = 0,
        fault_voltage: float = 0.7,
    ) -> List[Dict[str, Any]]:
        """
        Execute the complete detect → isolate → restore pipeline.

        Returns a list of event dicts for API/frontend consumption.
        """
        cycle_events: List[HealingEvent] = []

        # 1) Detection
        self.graph.nodes[fault_bus]["voltage_pu"] = fault_voltage
        detected = self.detect_fault(fault_bus, fault_voltage)

        if not detected:
            desc = f"Bus {fault_bus}: voltage {fault_voltage:.2f} pu is OK (>= {self.VOLTAGE_THRESHOLD})"
            evt = HealingEvent(bus_id=fault_bus, phase="NO_FAULT", description=desc)
            self.event_log.append(evt)
            return [evt.to_dict()]

        detect_desc = f"FAULT DETECTED @ {fault_bus} — voltage dropped to {fault_voltage:.2f} pu"
        detect_evt = HealingEvent(bus_id=fault_bus, phase="DETECT", description=detect_desc)
        self.event_log.append(detect_evt)
        cycle_events.append(detect_evt)
        logger.warning(detect_desc)

        # Get neighbor predictions BEFORE isolation (need graph connectivity)
        neighbor_preds = agent.predict_neighbors(fault_bus, step, df, self.graph)

        # Also get predictions for buses connected via tie switches
        for frm, to in TIE_SWITCHES:
            if frm == fault_bus or to == fault_bus:
                other = to if frm == fault_bus else frm
                if other not in neighbor_preds:
                    neighbor_preds[other] = agent.predict_bus(other, step, df)

        # 2) Isolation
        iso_evt = self.isolate_fault(fault_bus)
        cycle_events.append(iso_evt)

        # 3) Restoration
        restore_evt = self.restore_power(fault_bus, neighbor_preds)
        if restore_evt:
            cycle_events.append(restore_evt)

        # Print the canonical message
        best_nbr = restore_evt.neighbor_id if restore_evt else None
        best_label = "STABLE" if (restore_evt and restore_evt.neighbor_score and restore_evt.neighbor_score > 0.9) else "MARGINAL"
        if best_nbr is not None:
            canonical = (
                f"FAULT DETECTED @ {fault_bus} -> "
                f"NEIGHBOR {best_nbr} PREDICTION: {best_label} -> "
                f"INITIATING REROUTE"
            )
            print(canonical)

        return [e.to_dict() for e in cycle_events]

    def get_recent_events(self, count: int = 20) -> List[Dict[str, Any]]:
        """Return the most recent healing events."""
        return [e.to_dict() for e in self.event_log[-count:]]

    def reset_fault(self, bus_id: int) -> None:
        """Reset a bus after healing (for demo purposes)."""
        if bus_id in self.graph.nodes:
            self.graph.nodes[bus_id]["is_fault"] = False
            self.graph.nodes[bus_id]["is_isolated"] = False
            self.graph.nodes[bus_id]["voltage_pu"] = 0.95 + (bus_id % 5) * 0.01
            # Re-close all edges
            for neighbor in self.graph.neighbors(bus_id):
                edge = self.graph.edges[bus_id, neighbor]
                if not edge.get("is_tie", False):
                    edge["is_open"] = False
