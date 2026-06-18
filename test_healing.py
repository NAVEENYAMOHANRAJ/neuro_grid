"""Verification: Simulate fault at Bus 15 and verify self-healing pipeline."""
import pandas as pd
from backend.ieee33bus import build_graph
from backend.neighbor_agent import NeighborStabilityAgent
from backend.healing_logic import HealingLogic

df = pd.read_csv("backend/data/smart_grid_stability_augmented.csv")

print("Training NeighborStabilityAgent...")
agent = NeighborStabilityAgent()
agent.train(df)
print("Training complete.\n")

G = build_graph(include_ties=True)
healer = HealingLogic(G)

print("=== FAULT SIMULATION @ Bus 15 ===")
events = healer.run_healing_cycle(15, agent, df, step=100)

print("\nAll Events:")
for e in events:
    print(f"  [{e['phase']}] {e['description']}")
