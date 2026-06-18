#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VENV_PIP="${ROOT_DIR}/.venv/Scripts/pip"
[ -f "$VENV_PIP" ] || VENV_PIP="${ROOT_DIR}/.venv/bin/pip"

echo "[neuron-grid] Creating Python virtual environment..."
python -m venv "$ROOT_DIR/.venv"

echo "[neuron-grid] Installing backend Python dependencies (fastapi, pandas, uvicorn)..."
"$VENV_PIP" install -r "$ROOT_DIR/requirements.txt"

echo "[neuron-grid] Installing frontend npm dependencies (react, recharts, framer-motion)..."
cd "$ROOT_DIR/frontend"
npm install

echo "[neuron-grid] Ensuring Tailwind & tooling are installed..."
npm install -D tailwindcss postcss autoprefixer

echo "[neuron-grid] Setup complete. Run ./start.sh for Demo Mode."

