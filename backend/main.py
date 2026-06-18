"""
NEURON-Grid Backend — Production Modular Architecture

4 dedicated dataset streams merged into a unified WebSocket feed.
Blockchain with is_chain_valid() for frontend polling.
"""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import math

import pandas as pd
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .model import GridGNN
from .utils import (
    Blockchain,
    create_digital_fingerprint,
    generate_packet_hash,
    merkle_proof,
    merkle_root_from_hashes,
    merkle_root_for_sensor_batch,
)
from .ieee33bus import build_graph, get_bus_state, get_edges_state
from .neighbor_agent import NeighborStabilityAgent
from .healing_logic import HealingLogic
from .data_mapper import get_all_bus_features

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

# Shared state
ATTACK_MODE = {"active": False, "countdown": 0}
SCENARIO = {
    "stress_pct": 0.0,  # 0..200
    "storm": False,
    "cyber": False,
    "solar_flare": False,
}
MARKET_FROZEN = False
BLOCKCHAIN = Blockchain()
PREVIOUS_HASH = "0" * 64
PACKET_HISTORY: List[Dict[str, Any]] = []
EXECUTOR = ThreadPoolExecutor(max_workers=4)

# Dataset indices (one per "thread" / stream)
DS_INDICES = {"detect": 0, "classes": 0, "stability": 0, "power": 0}

SAMPLE_INTERVAL_S = 0.5
IA_HISTORY: List[float] = []
POWER_HISTORY: List[float] = []
CURRENT_HISTORY: List[Dict[str, float]] = []

# Trades cache for verification UX (recent only)
TRADE_CACHE: List[Dict[str, Any]] = []

# Self-Healing: IEEE 33-bus graph, agent, healer
GRID33_GRAPH = build_graph(include_ties=True)
NEIGHBOR_AGENT = NeighborStabilityAgent()
HEALER = HealingLogic(GRID33_GRAPH)
HEALING_EVENTS: List[Dict[str, Any]] = []


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def _normalize_feature_importance(tau_vals: List[float], g_vals: List[float], i_rms: float) -> List[Dict[str, Any]]:
    tau_mean = sum(abs(v) for v in tau_vals) / len(tau_vals) if tau_vals else 0.0
    g_mean = sum(abs(v) for v in g_vals) / len(g_vals) if g_vals else 0.0
    # importance proxy: high tau and high current increase risk; low g increases risk
    w_tau = _clamp(tau_mean / 10.0, 0.0, 1.0)
    w_i = _clamp(abs(i_rms) / 200.0, 0.0, 1.0)
    w_g = _clamp(1.0 - _clamp(g_mean, 0.0, 1.0), 0.0, 1.0)
    s = max(w_tau + w_i + w_g, 1e-6)
    return [
        {"name": "tau (reaction time)", "weight": w_tau / s},
        {"name": "g (elasticity)", "weight": w_g / s},
        {"name": "I (load)", "weight": w_i / s},
    ]


def _estimate_rul_days(derived: Dict[str, Any]) -> int:
    # RUL heuristic: degrade with instability + THD + imbalance + theft anomalies
    gii = float(derived.get("gii", 0.0))
    thd = float(derived.get("thd_est_pct", 0.0)) / 50.0
    imb = float(derived.get("phase_imbalance_pct", 0.0)) / 100.0
    theft = float(derived.get("energy_theft_prob", 0.0))
    risk = _clamp(0.45 * gii + 0.25 * thd + 0.20 * imb + 0.10 * theft, 0.0, 1.0)
    # map to 3..90 days
    return int(round(90 - risk * 87))


def _ai_reasoning(derived: Dict[str, Any], feature_importance: List[Dict[str, Any]], integrity_violation: bool) -> Dict[str, Any]:
    if integrity_violation:
        verdict = "Data Integrity Failure: Merkle root mismatch detected. Twin frozen to prevent propagation."
        severity = "critical"
        factors = ["Merkle root mismatch", "Chain broken", "Telemetry frozen"]
        confidence = 0.99
        return {"verdict": verdict, "severity": severity, "confidence": confidence, "top_factors": factors}

    gii = float(derived.get("gii", 0.0))
    blackout = float(derived.get("prob_blackout", 0.0))
    thd = float(derived.get("thd_est_pct", 0.0))
    imb = float(derived.get("phase_imbalance_pct", 0.0))
    theft = float(derived.get("energy_theft_prob", 0.0))
    freq = float(derived.get("frequency_hz", 50.0))

    flags = []
    if blackout > 0.6:
        flags.append("Elevated blackout probability")
    if gii > 0.65:
        flags.append("High instability (GII)")
    if imb > 15:
        flags.append("Phase imbalance rising")
    if thd > 18:
        flags.append("Harmonic distortion elevated")
    if theft > 0.7:
        flags.append("Energy theft anomaly suspected")
    if abs(freq - 50.0) > 1.0:
        flags.append("Frequency deviation detected")

    if not flags:
        verdict = "Grid Stable: response and elasticity are within safe envelope."
        severity = "ok"
    elif len(flags) <= 2:
        verdict = "Warning: " + "; ".join(flags) + "."
        severity = "warn"
    else:
        verdict = "Critical: " + "; ".join(flags) + "."
        severity = "critical"

    # confidence proxy: higher when predictors are strongly separated
    confidence = _clamp(0.55 + abs(gii - 0.5) * 0.9, 0.5, 0.98)
    top = sorted(feature_importance, key=lambda x: x["weight"], reverse=True)[:3]
    factors = [f'{t["name"]} ({int(round(t["weight"] * 100))}%)' for t in top]
    return {"verdict": verdict, "severity": severity, "confidence": confidence, "top_factors": factors}


def _generate_market_trades(step: int, power_row: Dict[str, Any], frozen: bool) -> Dict[str, Any]:
    """
    P2P trading simulator (demo): create a handful of trades and Merkle-commit them.
    When frozen, trades stop executing.
    """
    if frozen:
        return {"frozen": True, "trades": [], "market_merkle_root": merkle_root_from_hashes([])}

    p_active = _safe_float(power_row.get("Global_active_power"), 0.0)  # kW
    base_price = 5.0 + (step % 20) * 0.1  # arbitrary units
    households = [f"H-{i:02d}" for i in range(1, 7)]

    trades: List[Dict[str, Any]] = []
    for i in range(5):
        frm = households[(step + i) % len(households)]
        to = households[(step + i + 2) % len(households)]
        kwh = _clamp((p_active / 6.0) * (0.6 + ((step + i) % 10) * 0.04), 0.05, 3.5)
        price = round(base_price * (1.0 + i * 0.03), 3)
        trade = {
            "from": frm,
            "to": to,
            "kwh": round(kwh, 3),
            "price": price,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        tx_hash = generate_packet_hash(trade)
        trade["tx_hash"] = tx_hash
        trades.append(trade)

    leaf_hashes = [t["tx_hash"] for t in trades]
    market_root = merkle_root_from_hashes(leaf_hashes)

    # cache for verification endpoint
    TRADE_CACHE.clear()
    TRADE_CACHE.extend(trades)

    return {"frozen": False, "trades": trades, "market_merkle_root": market_root}


def _safe_float(v: Any, default: float = 0.0) -> float:
    try:
        if v is None:
            return default
        if isinstance(v, str) and v.strip() in {"", "?", "nan", "NaN"}:
            return default
        return float(v)
    except (TypeError, ValueError):
        return default


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


def _rms(vals: List[float]) -> float:
    if not vals:
        return 0.0
    return math.sqrt(sum(v * v for v in vals) / len(vals))


def _estimate_frequency_from_ia(history: List[float], dt: float) -> float:
    """
    Estimate frequency from Ia using sign-change (zero-crossing) count.
    Lightweight and stable for streaming demo.
    """
    if len(history) < 10:
        return 50.0
    crossings = 0
    last = history[0]
    for v in history[1:]:
        if (last <= 0 < v) or (last >= 0 > v):
            crossings += 1
        last = v
    seconds = max(dt * (len(history) - 1), 1e-6)
    freq = (crossings / 2.0) / seconds
    if not math.isfinite(freq) or freq <= 0:
        return 50.0
    return max(45.0, min(65.0, freq))


def _map_fault_type(class_row: Dict[str, Any], osc_output: Any) -> str:
    # classData.csv has columns: G, C, B, A. Map to demo labels.
    g = int(_safe_float(class_row.get("G"), 0.0))
    a = int(_safe_float(class_row.get("A"), 0.0))
    b = int(_safe_float(class_row.get("B"), 0.0))
    c = int(_safe_float(class_row.get("C"), 0.0))
    out = int(_safe_float(osc_output, 0.0))

    if out == 0 and g == 0 and a == 0 and b == 0 and c == 0:
        return "No Fault"
    if g == 1 and (a + b + c) == 0:
        return "LG"
    if (a + b + c) >= 2 and g == 0:
        return "LLL" if (a == 1 and b == 1 and c == 1) else "LL"
    if g == 1 and (a + b + c) >= 1:
        return "LL"
    return "LL"


def _derive_features(
    gii: float,
    tau_vals: List[float],
    g_vals: List[float],
    ia: float,
    ib: float,
    ic: float,
    power_row: Dict[str, Any],
    class_row: Dict[str, Any],
    osc_output: Any,
) -> Dict[str, Any]:
    """
    Standardized payload: 10 derived analytics computed every tick.
    """
    # 2) Probability of Blackout: combine GII + high current
    i_rms = _rms([ia, ib, ic])
    i_norm = min(1.0, abs(i_rms) / 200.0)
    blackout_prob = max(0.0, min(1.0, 0.65 * gii + 0.35 * i_norm))

    # 3) Phase Imbalance (%): RMS difference between phases
    mean_i = (ia + ib + ic) / 3.0
    imbalance_rms = _rms([ia - mean_i, ib - mean_i, ic - mean_i])
    denom = max(abs(mean_i), 1e-3)
    phase_imbalance_pct = max(0.0, min(200.0, (imbalance_rms / denom) * 100.0))

    # 4) THD-Estimated (%): derived from rapid fluctuations in Ia/Ib/Ic
    CURRENT_HISTORY.append({"Ia": ia, "Ib": ib, "Ic": ic})
    if len(CURRENT_HISTORY) > 25:
        CURRENT_HISTORY.pop(0)
    if len(CURRENT_HISTORY) >= 3:
        d1 = abs(CURRENT_HISTORY[-1]["Ia"] - CURRENT_HISTORY[-2]["Ia"])
        d2 = abs(CURRENT_HISTORY[-2]["Ia"] - CURRENT_HISTORY[-3]["Ia"])
        fluct = (d1 + d2) / 2.0
    else:
        fluct = 0.0
    thd_est = max(0.0, min(50.0, (fluct / max(abs(i_rms), 1e-3)) * 100.0))

    # 5) Energy Theft Probability: sudden drop vs baseline
    p_active = _safe_float(power_row.get("Global_active_power"), 0.0)  # kW
    POWER_HISTORY.append(p_active)
    if len(POWER_HISTORY) > 60:
        POWER_HISTORY.pop(0)
    baseline = (
        sum(POWER_HISTORY[:-1]) / max(len(POWER_HISTORY) - 1, 1) if len(POWER_HISTORY) >= 5 else p_active
    )
    drop_ratio = (baseline - p_active) / max(abs(baseline), 1e-3)
    theft_prob = _sigmoid((drop_ratio - 0.15) * 12.0)
    theft_prob = max(0.0, min(1.0, theft_prob))

    # 6) Demand-Response Potential: based on current price (γ proxy) and usage
    g_mean = sum(abs(v) for v in g_vals) / len(g_vals) if g_vals else 0.0
    gamma = max(0.0, min(1.0, g_mean))
    dr_potential = max(0.0, min(1.0, gamma * min(1.0, p_active / 6.0)))

    # 7) Active Fault Type
    fault_type = _map_fault_type(class_row, osc_output)

    # 8) Real-Time Grid Frequency (Hz) from Ia wave period
    IA_HISTORY.append(ia)
    if len(IA_HISTORY) > 200:
        IA_HISTORY.pop(0)
    freq_hz = _estimate_frequency_from_ia(IA_HISTORY[-80:], SAMPLE_INTERVAL_S)

    # 9) Reactive Power Estimation (VAr)
    q_kvar = _safe_float(power_row.get("Global_reactive_power"), 0.0)
    reactive_power_var = q_kvar * 1000.0

    # 10) Network Topology State (Mesh/Radial) from stability patterns
    topology_state = "Mesh" if (gii < 0.45 and gamma > 0.55) else "Radial"

    return {
        # 1) Grid Instability Index (GII)
        "gii": gii,
        # 2) Probability of Blackout
        "prob_blackout": blackout_prob,
        # 3) Phase Imbalance (%)
        "phase_imbalance_pct": phase_imbalance_pct,
        # 4) THD-Estimated (%)
        "thd_est_pct": thd_est,
        # 5) Energy Theft Probability
        "energy_theft_prob": theft_prob,
        # 6) Demand-Response Potential
        "demand_response_potential": dr_potential,
        # 7) Active Fault Type
        "active_fault_type": fault_type,
        # 8) Real-Time Grid Frequency (Hz)
        "frequency_hz": freq_hz,
        # 9) Reactive Power Estimation (VAr)
        "reactive_power_var": reactive_power_var,
        # 10) Network Topology State
        "network_topology_state": topology_state,
        # extra: gamma proxy for UI charts
        "gamma": gamma,
    }


def _load_csvs() -> Dict[str, pd.DataFrame]:
    detect = pd.read_csv(DATA_DIR / "detect_dataset.csv")
    classes = pd.read_csv(DATA_DIR / "classData.csv")
    stability = pd.read_csv(DATA_DIR / "smart_grid_stability_augmented.csv")
    power = pd.read_csv(DATA_DIR / "household_power_consumption.txt", sep=";", low_memory=False)
    return {"detect": detect, "classes": classes, "stability": stability, "power": power}


def _row_safe(df: pd.DataFrame, idx: int) -> Dict[str, Any]:
    if df.empty:
        return {}
    row = df.iloc[idx % len(df)]
    return {str(col): row[col] for col in df.columns}


def _fetch_detect(step: int, dfs: Dict) -> Dict[str, Any]:
    idx = step % len(dfs["detect"])
    return _row_safe(dfs["detect"], idx)


def _fetch_classes(step: int, dfs: Dict) -> Dict[str, Any]:
    idx = step % len(dfs["classes"])
    return _row_safe(dfs["classes"], idx)


def _fetch_stability(step: int, dfs: Dict) -> Dict[str, Any]:
    idx = step % len(dfs["stability"])
    return _row_safe(dfs["stability"], idx)


def _fetch_power(step: int, dfs: Dict) -> Dict[str, Any]:
    idx = step % len(dfs["power"])
    return _row_safe(dfs["power"], idx)


app = FastAPI(title="NEURON-Grid API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATAFRAMES = _load_csvs()
GRID_GNN = GridGNN()

# Train the Neighbor Stability Agent on startup
try:
    NEIGHBOR_AGENT.train(DATAFRAMES["stability"])
except Exception as _train_err:
    import traceback; traceback.print_exc()


@app.get("/health")
async def health() -> Dict[str, str]:
    return {"status": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/chain/blocks")
async def get_blocks(limit: int = 50) -> Dict[str, Any]:
    """Get recent blocks for Trust Ledger."""
    blocks = BLOCKCHAIN.chain[-limit:][::-1]
    return {"blocks": [b.to_dict() for b in blocks]}


@app.get("/chain/blocks/search")
async def search_blocks(q: str = "") -> Dict[str, Any]:
    """Search blocks by hash or index."""
    if not q:
        return {"blocks": []}
    blocks = BLOCKCHAIN.search_blocks(q)
    return {"blocks": [b.to_dict() for b in blocks[:30]]}


@app.get("/chain/validity")
async def chain_validity() -> Dict[str, Any]:
    """Polled by frontend every second for chain validation."""
    summary = BLOCKCHAIN.get_chain_summary()
    summary["chain_broken"] = not summary["valid"]
    summary["attack_active"] = ATTACK_MODE["active"] or ATTACK_MODE["countdown"] > 0
    return summary


@app.post("/simulate-attack")
async def simulate_attack() -> Dict[str, Any]:
    """Simulate Data Hijack: tamper stream and invalidate chain."""
    ATTACK_MODE["active"] = True
    ATTACK_MODE["countdown"] = 10
    return {"status": "hijack_triggered", "message": "Data stream tampering active"}


@app.post("/scenario")
async def set_scenario(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Scenario simulator control.
    Payload: { stress_pct?: number, storm?: bool, cyber?: bool, solar_flare?: bool }
    """
    SCENARIO["stress_pct"] = float(payload.get("stress_pct", SCENARIO["stress_pct"]) or 0.0)
    SCENARIO["stress_pct"] = _clamp(SCENARIO["stress_pct"], 0.0, 200.0)
    for k in ["storm", "cyber", "solar_flare"]:
        if k in payload:
            SCENARIO[k] = bool(payload.get(k))
    return {"ok": True, "scenario": SCENARIO}


@app.get("/market/verify")
async def market_verify(tx_hash: str = "") -> Dict[str, Any]:
    """
    Return a Merkle proof for a transaction hash from the latest market batch.
    """
    if not tx_hash:
        return {"ok": False, "error": "tx_hash required"}
    hashes = [t.get("tx_hash") for t in TRADE_CACHE if t.get("tx_hash")]
    if tx_hash not in hashes:
        return {"ok": False, "error": "tx_hash not found in latest batch"}
    idx = hashes.index(tx_hash)
    proof = merkle_proof(hashes, idx)
    root = merkle_root_from_hashes(hashes)
    return {"ok": True, "tx_hash": tx_hash, "merkle_root": root, "proof": proof}


@app.post("/simulate-fault")
async def simulate_fault(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Simulate a fault at a given IEEE 33-bus node.
    Payload: { bus_id: int, voltage?: float }
    """
    bus_id = int(payload.get("bus_id", 15))
    voltage = float(payload.get("voltage", 0.7))
    if bus_id < 1 or bus_id > 33:
        return {"ok": False, "error": f"bus_id must be 1-33, got {bus_id}"}

    events = HEALER.run_healing_cycle(
        fault_bus=bus_id,
        agent=NEIGHBOR_AGENT,
        df=DATAFRAMES["stability"],
        step=DS_INDICES.get("stability", 0),
        fault_voltage=voltage,
    )
    HEALING_EVENTS.extend(events)
    if len(HEALING_EVENTS) > 100:
        HEALING_EVENTS[:] = HEALING_EVENTS[-100:]

    return {"ok": True, "bus_id": bus_id, "events": events}


@app.post("/reset-fault")
async def reset_fault(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Reset a faulted bus after healing."""
    bus_id = int(payload.get("bus_id", 15))
    HEALER.reset_fault(bus_id)
    return {"ok": True, "bus_id": bus_id}


@app.get("/grid33/status")
async def grid33_status() -> Dict[str, Any]:
    """Return full IEEE 33-bus state: buses, edges, predictions, events."""
    step = DS_INDICES.get("stability", 0)
    bus_features = get_all_bus_features(step, DATAFRAMES["stability"])

    # Merge stability predictions into graph nodes
    for bus_id in range(1, 34):
        score = NEIGHBOR_AGENT.predict_bus(bus_id, step, DATAFRAMES["stability"])
        GRID33_GRAPH.nodes[bus_id]["stability_score"] = score

    return {
        "buses": get_bus_state(GRID33_GRAPH),
        "edges": get_edges_state(GRID33_GRAPH),
        "healing_events": HEALER.get_recent_events(20),
        "bus_features": {str(k): v for k, v in bus_features.items()},
    }


def _build_self_healing_state(step: int, gii: float, i_rms: float, stability_row: Dict[str, Any]) -> Dict[str, Any]:
    """
    Build a fully dynamic self-healing state per WebSocket tick.
    Each tick: recompute bus voltages, stability predictions, and neighbor predictions.
    """
    import random
    stress = float(SCENARIO.get("stress_pct", 0.0)) / 100.0
    storm = SCENARIO.get("storm", False)
    solar_flare = SCENARIO.get("solar_flare", False)

    # ── 1) Live per-bus voltage simulation ──────────────────────────────
    for bus_id in range(1, 34):
        node = GRID33_GRAPH.nodes[bus_id]
        if node.get("is_fault"):
            continue  # keep faulted buses at their fault voltage

        # Base voltage: 1.0pu at substation, degrades along feeders
        base_v = 1.0 if bus_id == 1 else 0.97 - (bus_id % 10) * 0.005

        # Perturbation from GII (instability drops voltage)
        v_gii = -gii * 0.06

        # Perturbation from current load
        v_load = -min(abs(i_rms) / 500.0, 0.04)

        # Perturbation from stress scenario
        v_stress = -stress * 0.08

        # Storm: random voltage sags on outer buses
        v_storm = 0.0
        if storm and bus_id > 10:
            v_storm = -random.uniform(0.01, 0.06)

        # Solar flare: voltage spikes/sags
        v_flare = 0.0
        if solar_flare:
            v_flare = random.uniform(-0.08, 0.04)

        # Natural micro-fluctuation (realistic jitter)
        v_jitter = random.gauss(0, 0.003)

        voltage = _clamp(base_v + v_gii + v_load + v_stress + v_storm + v_flare + v_jitter, 0.60, 1.05)
        node["voltage_pu"] = round(voltage, 4)

    # ── 2) Live stability predictions from ANN ──────────────────────────
    for bus_id in range(1, 34):
        node = GRID33_GRAPH.nodes[bus_id]
        if node.get("is_fault"):
            node["stability_score"] = 0.1
            continue
        try:
            score = NEIGHBOR_AGENT.predict_bus(bus_id, step, DATAFRAMES["stability"])
        except Exception:
            score = 0.5
        # Blend with scenario effects
        if storm and bus_id > 15:
            score *= 0.85
        if solar_flare:
            score *= 0.90
        score = _clamp(score + random.gauss(0, 0.02), 0.0, 1.0)
        node["stability_score"] = round(score, 4)

    # ── 3) Neighbor predictions for most-at-risk bus ────────────────────
    neighbor_preds = {}
    # Find the bus with lowest stability (excluding substation)
    risk_buses = [(bid, GRID33_GRAPH.nodes[bid].get("stability_score", 0.5))
                  for bid in range(2, 34) if not GRID33_GRAPH.nodes[bid].get("is_fault")]
    if risk_buses:
        risk_buses.sort(key=lambda x: x[1])
        riskiest = risk_buses[0][0]
        try:
            neighbor_preds = NEIGHBOR_AGENT.predict_neighbors(riskiest, step, DATAFRAMES["stability"], GRID33_GRAPH)
        except Exception:
            pass

    return {
        "buses": get_bus_state(GRID33_GRAPH),
        "edges": get_edges_state(GRID33_GRAPH),
        "healing_events": HEALER.get_recent_events(10),
        "neighbor_predictions": {str(k): round(v, 4) for k, v in neighbor_preds.items()},
        "riskiest_bus": risk_buses[0][0] if risk_buses else None,
    }


def _build_packet(step: int) -> Dict[str, Any]:
    global PACKET_HISTORY, PREVIOUS_HASH

    # 4 dataset streams (simulated parallel fetch)
    detect_row = _fetch_detect(step, DATAFRAMES)
    class_row = _fetch_classes(step, DATAFRAMES)
    stability_row = _fetch_stability(step, DATAFRAMES)
    power_row = _fetch_power(step, DATAFRAMES)

    was_tampered = False
    if ATTACK_MODE["active"] and ATTACK_MODE["countdown"] > 0:
        was_tampered = True
        tampered = dict(power_row)
        key = "Global_active_power" if "Global_active_power" in tampered else list(tampered.keys())[0]
        if key in tampered:
            try:
                tampered[key] = float(tampered.get(key, 0)) * 10.0 + 999.99
            except (TypeError, ValueError):
                tampered[key] = "TAMPERED"
        power_row = tampered
        ATTACK_MODE["countdown"] -= 1
        if ATTACK_MODE["countdown"] <= 0:
            ATTACK_MODE["active"] = False

    # Scenario: Stress Test (virtual load increase)
    stress_mult = 1.0 + (float(SCENARIO.get("stress_pct", 0.0)) / 100.0)
    if stress_mult > 1.0:
        detect_row = dict(detect_row)
        for k in ["Ia", "Ib", "Ic"]:
            if k in detect_row:
                detect_row[k] = _safe_float(detect_row.get(k), 0.0) * stress_mult
        power_row = dict(power_row)
        if "Global_active_power" in power_row:
            power_row["Global_active_power"] = _safe_float(power_row.get("Global_active_power"), 0.0) * stress_mult
        if "Global_reactive_power" in power_row:
            power_row["Global_reactive_power"] = _safe_float(power_row.get("Global_reactive_power"), 0.0) * stress_mult

    tau_cols = [c for c in stability_row.keys() if c.startswith("tau")]
    g_cols = [c for c in stability_row.keys() if c.startswith("g")]
    tau_vals = [float(stability_row[c]) for c in tau_cols] if tau_cols else []
    g_vals = [float(stability_row[c]) for c in g_cols] if g_cols else []

    grid_health = GRID_GNN.compute_grid_health_score(tau_vals, g_vals)
    gii = GRID_GNN.compute_gii(tau_vals, g_vals)
    ai_confidence = min(98, 70 + abs(grid_health - 50) / 2.5)

    ia = _safe_float(detect_row.get("Ia"), 0.0)
    ib = _safe_float(detect_row.get("Ib"), 0.0)
    ic = _safe_float(detect_row.get("Ic"), 0.0)

    derived = _derive_features(
        gii=gii,
        tau_vals=tau_vals,
        g_vals=g_vals,
        ia=ia,
        ib=ib,
        ic=ic,
        power_row=power_row,
        class_row=class_row,
        osc_output=detect_row.get("Output (S)"),
    )

    # RUL: Remaining useful life estimate (days until maintenance)
    derived["rul_days"] = _estimate_rul_days(derived)

    # XAI: feature importance snapshot
    i_rms = _rms([ia, ib, ic])
    xai_importance = _normalize_feature_importance(tau_vals, g_vals, i_rms)

    # Market trades (freeze when attack)
    global MARKET_FROZEN
    if was_tampered or SCENARIO.get("cyber", False):
        MARKET_FROZEN = True
    market = _generate_market_trades(step, power_row, frozen=MARKET_FROZEN)

    # AI reasoning engine: verdict + factors
    ai_reasoning = _ai_reasoning(derived, xai_importance, integrity_violation=was_tampered)

    data: Dict[str, Any] = {
        "meta": {"step": step, "timestamp": datetime.now(timezone.utc).isoformat()},
        "derived": derived,
        "streams": {
            "oscilloscope": {
                "detect": {
                    "Ia": ia,
                    "Ib": ib,
                    "Ic": ic,
                    "Va": detect_row.get("Va"),
                    "Vb": detect_row.get("Vb"),
                    "Vc": detect_row.get("Vc"),
                    "output": detect_row.get("Output (S)"),
                }
            },
            "classification": {
                "fault_classes": {
                    "G": class_row.get("G"),
                    "C": class_row.get("C"),
                    "B": class_row.get("B"),
                    "A": class_row.get("A"),
                },
                "signals": {k: class_row.get(k) for k in ["Ia", "Ib", "Ic", "Va", "Vb", "Vc"]},
            },
            "stability": {
                "features": {
                    "tau": {k: stability_row.get(k) for k in tau_cols},
                    "g": {k: stability_row.get(k) for k in g_cols},
                    "raw": stability_row,
                },
                "gii": gii,
                "grid_health_score": grid_health,
                "ai_confidence": ai_confidence,
                "stable_flag": stability_row.get("stab"),
                "stability_score": stability_row.get("stabf"),
            },
            "household": {"power": power_row},
            "voltage": {"Va": detect_row.get("Va"), "Vb": detect_row.get("Vb"), "Vc": detect_row.get("Vc")},
            "current": {"Ia": ia, "Ib": ib, "Ic": ic},
            "frequency": derived["frequency_hz"],
            "power_voltage": _safe_float(power_row.get("Voltage", 230), 230.0),
            "xai": {"feature_importance": xai_importance},
            "ai_reasoning": ai_reasoning,
            "market": market,
            "scenario": dict(SCENARIO),
            "self_healing": _build_self_healing_state(step, gii, i_rms, stability_row),
        },
    }

    sensor_rows = [d.get("streams", {}) for d in PACKET_HISTORY[-9:]] + [data.get("streams", {})]
    merkle_root = merkle_root_for_sensor_batch(sensor_rows, bundle_size=10)
    fingerprint = create_digital_fingerprint(data, PREVIOUS_HASH, merkle_root)

    if was_tampered:
        fingerprint["merkle_root"] = "0" * 64

    packet_hash = fingerprint["current_hash"]
    PREVIOUS_HASH = packet_hash
    PACKET_HISTORY.append(data)
    if len(PACKET_HISTORY) > 20:
        PACKET_HISTORY.pop(0)

    # Add to blockchain
    BLOCKCHAIN.add_block(
        index=step,
        timestamp=data["meta"]["timestamp"],
        data=data,
        previous_hash=fingerprint["previous_hash"],
        current_hash=packet_hash,
        merkle_root=fingerprint["merkle_root"],
        nonce=fingerprint["security_nonce"],
    )

    return {
        "data": data,
        "hash": packet_hash,
        "fingerprint": fingerprint,
        "integrity_violation": was_tampered,
    }


@app.websocket("/ws/grid")
async def grid_stream(websocket: WebSocket) -> None:
    await websocket.accept()
    step = 0
    try:
        while True:
            packet = _build_packet(step)
            await websocket.send_json(packet)
            step += 1
            await asyncio.sleep(0.5)
    except WebSocketDisconnect:
        return
