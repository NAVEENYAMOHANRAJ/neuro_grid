from dataclasses import dataclass
from typing import Iterable


@dataclass
class GridGNN:
    """
    Physics-Informed Stability Predictor (GNN-style).

    Uses tau (reaction time) and g (price elasticity) features from the smart grid
    stability dataset to predict Grid Health Score. High tau + low g indicates
    Transient Stability risk (slow response, poor elasticity).
    """

    def compute_gii(self, tau_values: Iterable[float], g_values: Iterable[float]) -> float:
        """
        Compute Grid Instability Index (GII) in [0, 1] for backward compatibility.
        """
        return 1.0 - (self.compute_grid_health_score(tau_values, g_values) / 100.0)

    def compute_grid_health_score(
        self, tau_values: Iterable[float], g_values: Iterable[float]
    ) -> float:
        """
        Compute Grid Health Score (0–100%) using physics-informed features.

        Transient Stability Risk:
        - High tau (reaction time): slow response to perturbations → risk increases
        - Low g (price elasticity): system cannot absorb shocks → risk increases

        Score drops when tau is high and g is low.
        """
        tau_list = list(tau_values)
        g_list = list(g_values)

        if not tau_list or not g_list:
            return 100.0

        mean_tau = sum(abs(t) for t in tau_list) / len(tau_list)
        mean_g = sum(abs(g) for g in g_list) / len(g_list)

        # tau: typical range ~0–10; higher = worse (slow reaction)
        tau_risk = min(1.0, mean_tau / 10.0)

        # g: typical range ~0–1; lower = worse (poor elasticity)
        g_risk = 1.0 - min(1.0, mean_g)

        # Combined Transient Stability risk: both high tau and low g amplify
        risk = (tau_risk * 0.6 + g_risk * 0.4)
        score = 100.0 * (1.0 - risk)
        return max(0.0, min(100.0, score))

