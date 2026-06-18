#!/usr/bin/env bash
# ============================================================
#  NEURON-Grid Digital Twin Platform — One-Click Demo
#  Run:  bash run_demo.sh
# ============================================================
set -euo pipefail

RESET='\033[0m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'

log()  { echo -e "${CYAN}[NEURON]${RESET} $*"; }
ok()   { echo -e "${GREEN}[OK]${RESET}    $*"; }
warn() { echo -e "${YELLOW}[WARN]${RESET}  $*"; }
die()  { echo -e "${RED}[FAIL]${RESET}  $*"; exit 1; }

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$REPO_DIR/backend"
FRONTEND_DIR="$REPO_DIR/frontend"
VENV_DIR="$REPO_DIR/.venv"
BACKEND_PORT=8000
FRONTEND_PORT=5173

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║        NEURON-Grid Digital Twin Platform         ║"
echo "║      Full-Stack AI · Blockchain · Security       ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# ── 1) Python virtual environment ──
if [ ! -d "$VENV_DIR" ]; then
  log "Creating Python venv…"
  python3 -m venv "$VENV_DIR" || python -m venv "$VENV_DIR"
fi
source "$VENV_DIR/bin/activate" 2>/dev/null || source "$VENV_DIR/Scripts/activate"
ok "Python venv activated"

# ── 2) Backend dependencies ──
log "Installing Python dependencies…"
pip install --quiet -r "$REPO_DIR/requirements.txt"
ok "Backend deps ready"

# ── 3) Frontend dependencies ──
log "Installing Node dependencies…"
cd "$FRONTEND_DIR"
npm install --silent
ok "Frontend deps ready"
cd "$REPO_DIR"

# ── 4) Start Backend ──
log "Starting FastAPI backend on :$BACKEND_PORT …"
cd "$REPO_DIR"
uvicorn backend.main:app \
  --host 0.0.0.0 \
  --port $BACKEND_PORT \
  --reload \
  --log-level warning &
BACKEND_PID=$!
ok "Backend PID=$BACKEND_PID"

# Wait for backend to be ready
sleep 3
if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
  die "Backend failed to start. Check requirements and main.py."
fi

# Health check
for i in 1 2 3 4 5; do
  if curl -sf "http://localhost:$BACKEND_PORT/health" > /dev/null 2>&1; then
    ok "Backend healthy ✓"
    break
  fi
  sleep 1
  if [ "$i" = "5" ]; then warn "Backend health check timed out (may still work)"; fi
done

# ── 5) Start Frontend ──
log "Starting Vite dev server on :$FRONTEND_PORT …"
cd "$FRONTEND_DIR"
npm run dev -- --port $FRONTEND_PORT &
FRONTEND_PID=$!
ok "Frontend PID=$FRONTEND_PID"
cd "$REPO_DIR"

sleep 2

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║  NEURON-Grid is LIVE                             ║"
echo "║                                                  ║"
echo "║  Frontend  ▶  http://localhost:$FRONTEND_PORT       ║"
echo "║  Backend   ▶  http://localhost:$BACKEND_PORT        ║"
echo "║  API Docs  ▶  http://localhost:$BACKEND_PORT/docs   ║"
echo "║                                                  ║"
echo "║  Press Ctrl+C to stop all services               ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# ── Cleanup on exit ──
cleanup() {
  log "Shutting down NEURON-Grid…"
  kill "$BACKEND_PID"  2>/dev/null || true
  kill "$FRONTEND_PID" 2>/dev/null || true
  ok "All services stopped."
}
trap cleanup EXIT INT TERM

wait
