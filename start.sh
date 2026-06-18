#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV_ACTIVATE="${ROOT_DIR}/.venv/Scripts/activate"
[ -f "$VENV_ACTIVATE" ] || VENV_ACTIVATE="${ROOT_DIR}/.venv/bin/activate"

export DEMO_MODE=1
echo "[neuron-grid] === DEMO MODE ==="
echo "[neuron-grid] Data streams automatically via WebSocket on connect."
echo "[neuron-grid] Use Security > Simulate Attack for Merkle integrity demo."
echo ""

echo "[neuron-grid] Activating Python environment..."
source "$VENV_ACTIVATE"

echo "[neuron-grid] Starting FastAPI backend on :8000..."
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!

sleep 2
echo "[neuron-grid] Starting Vite frontend on :5173..."
cd "$ROOT_DIR/frontend"
npm run dev -- --host 0.0.0.0 --port 5173 &
FRONTEND_PID=$!

trap 'echo "[neuron-grid] Stopping services..."; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null' INT TERM

echo ""
echo "[neuron-grid] Backend PID: $BACKEND_PID | Frontend PID: $FRONTEND_PID"
echo "[neuron-grid] Open http://localhost:5173 for Mission Control UI."
echo "[neuron-grid] Press Ctrl+C to stop."
echo ""

wait $BACKEND_PID $FRONTEND_PID

