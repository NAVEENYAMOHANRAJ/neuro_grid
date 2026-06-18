import { useState, useCallback } from 'react'
import { useGridContext } from '../context/GridContext.jsx'

const API_BASE = import.meta.env.VITE_GRID_API_URL || 'http://localhost:8000'

const SCENARIOS = [
  {
    id: 'storm',
    label: 'Simulate Storm',
    icon: '⛈️',
    payload: { storm: true, cyber: false, solar_flare: false, stress_pct: 80 },
    desc: 'Overloads grid with 80% stress, simulates phase imbalance and load surges',
    color: 'border-blue-500/60 bg-blue-500/10 text-blue-300 hover:bg-blue-500/20',
  },
  {
    id: 'cyber',
    label: 'Simulate Cyber Attack',
    icon: '💀',
    payload: { storm: false, cyber: true, solar_flare: false, stress_pct: 0 },
    desc: 'Activates Merkle root mismatch, glitch effect, and freezes energy contracts',
    color: 'border-red-500/60 bg-red-500/10 text-red-300 hover:bg-red-500/20',
  },
  {
    id: 'solar_flare',
    label: 'Simulate Solar Flare',
    icon: '☀️',
    payload: { storm: false, cyber: false, solar_flare: true, stress_pct: 120 },
    desc: 'Induces voltage spikes, harmonic distortion and frequency deviation',
    color: 'border-yellow-500/60 bg-yellow-500/10 text-yellow-300 hover:bg-yellow-500/20',
  },
  {
    id: 'reset',
    label: 'Reset All',
    icon: '✓',
    payload: { storm: false, cyber: false, solar_flare: false, stress_pct: 0 },
    desc: 'Return grid to nominal operating conditions',
    color: 'border-matrix-green/60 bg-matrix-green/10 text-matrix-green hover:bg-matrix-green/20',
  },
]

function ScenarioButton({ scenario, active, onClick, disabled }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onClick(scenario)}
      className={`relative flex flex-col gap-2 rounded-xl border p-4 text-left transition-all duration-300 focus:outline-none disabled:opacity-50 ${scenario.color} ${active ? 'ring-2 ring-offset-1 ring-offset-transparent ring-current' : ''}`}
    >
      <div className="flex items-center gap-2">
        <span className="text-2xl leading-none">{scenario.icon}</span>
        <span className="text-sm font-semibold">{scenario.label}</span>
        {active && (
          <span className="ml-auto inline-flex h-2 w-2 rounded-full bg-current animate-pulse" />
        )}
      </div>
      <p className="text-[10px] opacity-70 leading-relaxed">{scenario.desc}</p>
    </button>
  )
}

function AttackBreakdown({ chainBroken, latestPacket }) {
  if (!chainBroken) return null
  const fp = latestPacket?.fingerprint ?? {}
  const currentRaw  = fp.current_hash ?? '???'
  const previousRaw = fp.previous_hash ?? '???'
  const merkleRaw   = fp.merkle_root ?? '???'
  const isZeroRoot  = merkleRaw.startsWith('0000')

  return (
    <div className="rounded-xl border border-red-500/50 bg-red-500/5 p-5 space-y-3 animate-pulse-slow">
      <div className="flex items-center gap-2">
        <span className="text-red-400 text-lg">⚠</span>
        <span className="text-sm font-bold text-red-400 tracking-wide">HASH MISMATCH — INTEGRITY BREACH</span>
      </div>
      <div className="space-y-2 text-[10px] font-mono">
        <div className="flex flex-col gap-0.5">
          <span className="text-slate-500 uppercase tracking-wider">Current Block Hash</span>
          <span className="text-slate-300 break-all">{currentRaw.slice(0, 48)}…</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-slate-500 uppercase tracking-wider">Previous Hash</span>
          <span className="text-slate-400 break-all">{previousRaw.slice(0, 48)}…</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-slate-500 uppercase tracking-wider">Merkle Root</span>
          <span className={`break-all ${isZeroRoot ? 'text-red-400' : 'text-matrix-green'}`}>
            {merkleRaw.slice(0, 48)}…
          </span>
          {isZeroRoot && (
            <span className="text-red-400 text-[9px]">⚠ Zeroed root — chain broken by tamper injection</span>
          )}
        </div>
      </div>
      <div className="border-t border-red-500/20 pt-2 text-[10px] text-red-300">
        Action taken: Energy trading contracts frozen · Grid Monitor suspended · Alert logged
      </div>
    </div>
  )
}

export default function Security() {
  const { chainBroken, monitorFrozen, trustLevel, latestPacket, triggerSimulateHijack } =
    useGridContext()
  const derived = latestPacket?.data?.derived ?? {}
  const scenario = latestPacket?.data?.streams?.scenario ?? {}

  const [activeScenario, setActiveScenario] = useState(null)
  const [loading, setLoading] = useState(false)

  const handleScenario = useCallback(async (sc) => {
    setLoading(true)
    try {
      if (sc.id === 'cyber') {
        // Also trigger the data hijack for maximum effect
        await fetch(`${API_BASE}/simulate-attack`, { method: 'POST' })
      }
      await fetch(`${API_BASE}/scenario`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sc.payload),
      })
      setActiveScenario(sc.id === 'reset' ? null : sc.id)
    } catch (err) {
      console.error('Scenario error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  return (
    <div className="h-full flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">
          Cyber-Security Audit
        </h1>
        <p className="text-sm text-slate-500">
          What-If scenario engine, integrity posture, and incident response controls.
        </p>
      </header>

      {/* Status banner */}
      <div className="rounded-xl border border-slate-800 bg-panel/40 p-5">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">NEURON-Grid Security Status</div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  chainBroken ? 'bg-red-500 animate-pulse' : 'bg-matrix-green'
                }`}
              />
              <span className={`font-bold text-lg ${chainBroken ? 'text-red-400' : 'text-matrix-green'}`}>
                {chainBroken ? '⚠ COMPROMISED' : '✓ SECURE'}
              </span>
              <span className="text-xs text-slate-500">Trust {Math.round(trustLevel)}%</span>
            </div>
            {monitorFrozen && (
              <div className="mt-1 text-xs text-red-400">
                Grid Monitor frozen to protect hardware from further corruption.
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={triggerSimulateHijack}
            className="rounded-lg border border-alert-orange/70 bg-alert-orange/20 px-4 py-2 text-xs font-medium text-alert-orange hover:bg-alert-orange/30 shadow-orange-alert transition-colors"
          >
            ⚡ Simulate Data Hijack
          </button>
        </div>
      </div>

      {/* Hash mismatch breakdown when attack active */}
      <AttackBreakdown chainBroken={chainBroken} latestPacket={latestPacket} />

      {/* What-If scenario buttons */}
      <div>
        <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-3">What-If Scenario Simulator</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {SCENARIOS.map(sc => (
            <ScenarioButton
              key={sc.id}
              scenario={sc}
              active={activeScenario === sc.id || (sc.id === 'cyber' && chainBroken)}
              onClick={handleScenario}
              disabled={loading}
            />
          ))}
        </div>
      </div>

      {/* Current scenario status */}
      {activeScenario && (
        <div className="rounded-xl border border-slate-700 bg-panel/40 px-5 py-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Active Scenario State</div>
          <div className="flex flex-wrap gap-4 text-xs">
            <span>Storm: <strong className={scenario.storm ? 'text-blue-400' : 'text-slate-500'}>
              {scenario.storm ? 'ON' : 'OFF'}
            </strong></span>
            <span>Cyber: <strong className={scenario.cyber ? 'text-red-400' : 'text-slate-500'}>
              {scenario.cyber ? 'ON' : 'OFF'}
            </strong></span>
            <span>Solar Flare: <strong className={scenario.solar_flare ? 'text-yellow-400' : 'text-slate-500'}>
              {scenario.solar_flare ? 'ON' : 'OFF'}
            </strong></span>
            <span>Stress: <strong className="text-alert-orange">{scenario.stress_pct ?? 0}%</strong></span>
          </div>
        </div>
      )}

      {/* Grid metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-800 bg-war-bg/40 p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Fault Type</div>
          <div className="mt-2 text-lg font-semibold text-slate-200">
            {String(derived.active_fault_type ?? '—')}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-war-bg/40 p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Topology</div>
          <div className="mt-2 text-lg font-semibold text-slate-200">
            {String(derived.network_topology_state ?? '—')}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-war-bg/40 p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Replay Defense</div>
          <div className="mt-2 text-xs text-slate-400">
            Nonce + Merkle root per packet · Chain validated every second
          </div>
        </div>
      </div>
    </div>
  )
}
