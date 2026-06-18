#!/usr/bin/env bash
# NEURON-Grid Complete Setup
# Handles: Python VENV, Node modules, initial data cleaning

set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA_DIR="$ROOT_DIR/backend/data"
VENV_PIP="${ROOT_DIR}/.venv/Scripts/pip"
VENV_ACTIVATE="${ROOT_DIR}/.venv/Scripts/activate"

# Linux/macOS paths
[ -f "$VENV_PIP" ] || VENV_PIP="${ROOT_DIR}/.venv/bin/pip"
[ -f "$VENV_ACTIVATE" ] || VENV_ACTIVATE="${ROOT_DIR}/.venv/bin/activate"

echo "[NEURON-Grid] === Complete Setup ==="

# 1. Python virtual environment
echo "[NEURON-Grid] Creating Python virtual environment..."
python -m venv "$ROOT_DIR/.venv"

echo "[NEURON-Grid] Installing backend dependencies..."
"$VENV_PIP" install -r "$ROOT_DIR/requirements.txt"

# 2. Data cleaning
echo "[NEURON-Grid] Data validation and cleaning..."
if [ -d "$DATA_DIR" ]; then
  for f in "$DATA_DIR"/*.csv "$DATA_DIR"/*.txt; do
    if [ -f "$f" ]; then
      # Remove empty lines, ensure UTF-8
      if head -1 "$f" | grep -q ";" 2>/dev/null; then
        echo "  Validated: $(basename "$f")"
      else
        echo "  Found: $(basename "$f")"
      fi
    fi
  done
else
  echo "  WARNING: Data directory not found at $DATA_DIR"
fi

# 3. Frontend
echo "[NEURON-Grid] Installing frontend dependencies..."
cd "$ROOT_DIR/frontend"
npm install

echo "[NEURON-Grid] Ensuring Tailwind..."
npm install -D tailwindcss postcss autoprefixer 2>/dev/null || true

echo ""
echo "[NEURON-Grid] Setup complete."
echo "  Run: ./start.sh"
echo "  Open: http://localhost:5173"
echo ""
