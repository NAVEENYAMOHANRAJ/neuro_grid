"""
Neighbor Stability Agent
========================
ANN-based predictor (sklearn MLPClassifier) that predicts whether a
neighboring bus will be stable or unstable 15 minutes ahead.

Uses features: [tau, p, g] → binary classification (stable / unstable).
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List

import numpy as np
import pandas as pd
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import StandardScaler

from .ieee33bus import get_neighbors
from .data_mapper import get_bus_features

logger = logging.getLogger("neuron_grid.neighbor_agent")


class NeighborStabilityAgent:
    """
    Graph-aware ANN predictor for neighbor-bus stability.

    Training:
        agent = NeighborStabilityAgent()
        agent.train(stability_df)

    Prediction:
        predictions = agent.predict_neighbors(bus_id, step, df, graph)
        # → {16: 0.93, 14: 0.41, ...}
    """

    def __init__(self) -> None:
        self._model: MLPClassifier | None = None
        self._scaler = StandardScaler()
        self._trained = False

    # ── Training ──────────────────────────────────────────────────────────

    def train(self, df: pd.DataFrame) -> None:
        """
        Train the ANN on the full stability dataset.
        Features: tau1–4, p1–4, g1–4 → label: stabf (stable/unstable).
        """
        feature_cols = [c for c in df.columns if c.startswith(("tau", "p", "g"))
                        and c not in ("p1", "p2", "p3", "p4") or c in ("tau1", "tau2", "tau3", "tau4",
                                                                         "p1", "p2", "p3", "p4",
                                                                         "g1", "g2", "g3", "g4")]
        # Deduplicate and keep order
        feature_cols = list(dict.fromkeys(feature_cols))
        if not feature_cols:
            feature_cols = ["tau1", "tau2", "tau3", "tau4",
                            "p1", "p2", "p3", "p4",
                            "g1", "g2", "g3", "g4"]

        X = df[feature_cols].values.astype(float)
        y_raw = df["stabf"] if "stabf" in df.columns else df["stab"]
        y = (y_raw.astype(str).str.strip().str.lower() == "stable").astype(int).values

        X_scaled = self._scaler.fit_transform(X)

        self._model = MLPClassifier(
            hidden_layer_sizes=(32, 16),
            activation="relu",
            solver="adam",
            max_iter=200,
            random_state=42,
            early_stopping=True,
            validation_fraction=0.15,
        )
        self._model.fit(X_scaled, y)
        self._trained = True

        acc = self._model.score(X_scaled, y)
        logger.info("NeighborStabilityAgent trained — accuracy: %.3f on %d samples", acc, len(y))

    # ── Prediction ────────────────────────────────────────────────────────

    def predict_single(self, tau: float, p: float, g: float) -> float:
        """Predict stability probability for a single set of features."""
        if not self._trained or self._model is None:
            return 0.5

        # Build 12-feature vector by replicating the single-bus features
        # across the 4 participant slots (the model was trained on all 4).
        x = np.array([[tau, tau, tau, tau,
                        p,   p,   p,   p,
                        g,   g,   g,   g]], dtype=float)
        x_scaled = self._scaler.transform(x)
        proba = self._model.predict_proba(x_scaled)
        # Class 1 = stable
        stable_idx = list(self._model.classes_).index(1) if 1 in self._model.classes_ else 0
        return float(proba[0][stable_idx])

    def predict_neighbors(
        self,
        bus_id: int,
        step: int,
        df: pd.DataFrame,
        graph: Any,  # nx.Graph
    ) -> Dict[int, float]:
        """
        Predict stability score for every neighbor of `bus_id`.

        Returns
        -------
        {neighbor_bus_id: stability_probability}
        """
        neighbors = get_neighbors(graph, bus_id)
        predictions: Dict[int, float] = {}

        for nbr in neighbors:
            # Use the *next* step's features to simulate 15-min-ahead
            future_step = step + 1
            features = get_bus_features(nbr, future_step, df)
            score = self.predict_single(features["tau"], features["p"], features["g"])
            predictions[nbr] = round(score, 4)

        return predictions

    def predict_bus(self, bus_id: int, step: int, df: pd.DataFrame) -> float:
        """Predict stability for a specific bus."""
        features = get_bus_features(bus_id, step + 1, df)
        return self.predict_single(features["tau"], features["p"], features["g"])
