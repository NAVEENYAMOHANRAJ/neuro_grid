import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'

const TOUR_STEPS = [
  {
    id: 'overview',
    route: '/',
    title: 'L1: Digital Twin War Room',
    icon: '🏭',
    layman:
      'This is your live substation map. Each glowing node is a transformer or bus bar. The flowing pulses are real power — faster = more current. Colors shift from cool blue to hot orange as thermal stress rises.',
    technical:
      'SVG 3D schematic with per-edge animated stroke-dashoffset (speed = I_rms/20). Node heatmap interpolates Blue→Orange via THD (0–50%) + Global_active_power. Backend: detect_dataset.csv → Ia/Ib/Ic + derived THD estimator.',
  },
  {
    id: 'analytics',
    route: '/analytics',
    title: 'L2: AI Cognitive Lab',
    icon: '🧠',
    layman:
      'The AI watches the grid 24/7 and tells you in plain English what\'s happening. It also shows which data signal is most to blame for instability, and how many days until the equipment needs maintenance.',
    technical:
      'XAI: SHAP-inspired feature importance from τ (reaction time), g (elasticity), I (RMS load). RUL = 90 − 87×risk where risk = 0.45×GII + 0.25×THD + 0.20×imbalance + 0.10×theft. AI Thought Stream: real-time severity verdict from GridGNN.',
  },
  {
    id: 'market',
    route: '/market',
    title: 'L3: Decentralized Energy Market',
    icon: '⚡',
    layman:
      'Households automatically buy and sell electricity between each other — no middleman. Every trade is cryptographically sealed with a unique fingerprint you can verify on the blockchain.',
    technical:
      'P2P P2P trading: 5 trades batched per WebSocket tick. Each trade hashed with SHA-256 → tx_hash. Batch committed as Merkle tree → market_merkle_root. Verify endpoint: GET /market/verify?tx_hash= returns full Merkle proof. Contracts freeze on integrity_violation.',
  },
  {
    id: 'ledger',
    route: '/ledger',
    title: 'Trust Ledger',
    icon: '🔗',
    layman:
      'Everything the grid does is permanently recorded here. If any data is tampered, the record turns red instantly — like a digital tamper seal you can\'t fake.',
    technical:
      'Each WebSocket packet creates a blockchain block: current_hash = SHA-256(payload + previous_hash + nonce). Chain validity polled every second via GET /chain/validity. Attack breaks Merkle root → chain_broken = true → UI alerts.',
  },
  {
    id: 'security',
    route: '/security',
    title: 'L4: Cyber-Security Audit',
    icon: '🛡',
    layman:
      'Hit any "Simulate" button to trigger a disaster scenario. The grid AI responds in seconds — freezing trades, raising alarms, showing exactly which data hash was corrupted and why.',
    technical:
      'POST /scenario triggers stress_pct multiplier on Ia/Ib/Ic. POST /simulate-attack forces Merkle root → 0×64, integrity_violation=True. Frontend: glitch CSS + scan-line overlay on DigitalTwin, HashMismatch breakdown panel, contracts frozen.',
  },
]

export default function JudgesTour({ onClose }) {
  const [step, setStep] = useState(0)
  const [showTechnical, setShowTechnical] = useState(false)
  const navigate = useNavigate()

  const current = TOUR_STEPS[step]

  const goTo = useCallback((idx) => {
    const target = TOUR_STEPS[idx]
    if (target?.route) navigate(target.route)
    setStep(idx)
    setShowTechnical(false)
  }, [navigate])

  const next = () => { if (step < TOUR_STEPS.length - 1) goTo(step + 1) }
  const prev = () => { if (step > 0) goTo(step - 1) }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Backdrop */}
        <motion.div
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Tour card */}
        <motion.div
          key={step}
          className="relative w-full max-w-lg rounded-2xl border border-matrix-green/30 bg-panel shadow-matrix-glow p-6 z-10"
          initial={{ y: 40, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -20, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        >
          {/* Progress dots */}
          <div className="flex gap-1.5 mb-5">
            {TOUR_STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step ? 'w-6 bg-matrix-green' : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          {/* Content */}
          <div className="flex items-start gap-4 mb-5">
            <span className="text-3xl leading-none">{current.icon}</span>
            <div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                Step {step + 1} of {TOUR_STEPS.length}
              </div>
              <h2 className="text-lg font-bold text-matrix-green">{current.title}</h2>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.p
              key={showTechnical ? 'tech' : 'lay'}
              className={`text-sm leading-relaxed mb-4 ${showTechnical ? 'text-slate-300 font-mono text-xs' : 'text-slate-300'}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              {showTechnical ? current.technical : current.layman}
            </motion.p>
          </AnimatePresence>

          {/* Toggle */}
          <button
            onClick={() => setShowTechnical(v => !v)}
            className="mb-5 text-[10px] underline text-slate-500 hover:text-matrix-green transition-colors"
          >
            {showTechnical ? '← Plain English' : 'Show Technical Details →'}
          </button>

          {/* Controls */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={prev}
              disabled={step === 0}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-600 disabled:opacity-30 transition-colors"
            >
              ← Back
            </button>

            <div className="flex gap-2 flex-1 justify-end">
              {step < TOUR_STEPS.length - 1 ? (
                <button
                  onClick={next}
                  className="rounded-lg border border-matrix-green/60 bg-matrix-green/10 px-5 py-2 text-xs font-semibold text-matrix-green hover:bg-matrix-green/20 transition-colors"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="rounded-lg border border-matrix-green/60 bg-matrix-green/10 px-5 py-2 text-xs font-semibold text-matrix-green hover:bg-matrix-green/20 transition-colors"
                >
                  ✓ Finish Tour
                </button>
              )}
              <button
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-500 hover:text-slate-300 hover:border-slate-600 transition-colors"
              >
                Skip
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
