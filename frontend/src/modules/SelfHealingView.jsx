import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useGridContext } from '../context/GridContext.jsx'
import { motion, AnimatePresence } from 'framer-motion'

const API_BASE = import.meta.env.VITE_GRID_API_URL || 'http://localhost:8000'

// Voltage → color interpolation: green (≥0.97) → yellow → red (<0.85)
function voltageColor(v) {
  const t = Math.max(0, Math.min(1, (v - 0.7) / 0.3))
  if (t > 0.66) return '#00ff66'
  if (t > 0.33) return '#fbbf24'
  return '#ef4444'
}

function stabilityRadius(score) {
  return 5 + score * 10
}

function BusTopologySVG({ buses, edges, faultBus, riskiestBus, neighborPreds }) {
  if (!buses.length) return null

  const xs = buses.map(b => b.x)
  const ys = buses.map(b => b.y)
  const minX = Math.min(...xs) - 50
  const maxX = Math.max(...xs) + 50
  const minY = Math.min(...ys) - 50
  const maxY = Math.max(...ys) + 50
  const vw = maxX - minX
  const vh = maxY - minY

  return (
    <svg viewBox={`${minX} ${minY} ${vw} ${vh}`} className="w-full" style={{ maxHeight: '420px' }}>
      <defs>
        <filter id="bus-glow-live">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="fault-glow-live">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Edges */}
      {edges.map((e, i) => {
        const from = buses.find(b => b.bus_id === e.from)
        const to = buses.find(b => b.bus_id === e.to)
        if (!from || !to) return null

        const isOpen = e.is_open
        const isTie = e.is_tie
        const edgeColor = isOpen
          ? 'rgba(239,68,68,0.25)'
          : isTie
            ? 'rgba(251,191,36,0.35)'
            : 'rgba(0,255,102,0.18)'

        return (
          <g key={`e${i}`}>
            {/* Static base line */}
            <line
              x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              stroke={edgeColor}
              strokeWidth={isOpen ? 1 : 1.8}
              strokeDasharray={isOpen ? '4 6' : isTie ? '6 4' : 'none'}
            />
            {/* Animated flow pulse on active lines */}
            {!isOpen && (
              <line
                x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                stroke={isTie ? 'rgba(251,191,36,0.6)' : 'rgba(0,255,102,0.5)'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="5 18"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="23" to="0"
                  dur={isTie ? '2s' : '1.2s'}
                  repeatCount="indefinite"
                />
              </line>
            )}
          </g>
        )
      })}

      {/* Bus nodes with live transitions */}
      {buses.map(bus => {
        const isFault = bus.is_fault
        const isRiskiest = bus.bus_id === riskiestBus
        const isNeighborTarget = neighborPreds && String(bus.bus_id) in neighborPreds
        const color = isFault ? '#ef4444' : voltageColor(bus.voltage_pu)
        const r = stabilityRadius(bus.stability_score ?? 0.5)

        return (
          <g key={bus.bus_id} filter={isFault ? 'url(#fault-glow-live)' : 'url(#bus-glow-live)'}>
            {/* Z-axis stability "height" shadow */}
            <ellipse
              cx={bus.x} cy={bus.y + 3 + (bus.stability_score ?? 0.5) * 5}
              rx={r + 2} ry={3}
              fill="rgba(0,0,0,0.3)"
            />

            {/* Heatmap glow ring */}
            <circle
              cx={bus.x} cy={bus.y}
              r={r + 10}
              fill={color}
              opacity={0.08 + (1 - (bus.stability_score ?? 0.5)) * 0.15}
              style={{ transition: 'opacity 0.4s ease, r 0.4s ease' }}
            />

            {/* Riskiest bus outer ring */}
            {isRiskiest && !isFault && (
              <circle
                cx={bus.x} cy={bus.y}
                r={r + 6}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.5"
                strokeDasharray="3 3"
                opacity="0.7"
              >
                <animate attributeName="stroke-dashoffset" from="6" to="0" dur="0.8s" repeatCount="indefinite" />
              </circle>
            )}

            {/* Main node — smooth CSS transitions for live updates */}
            <circle
              cx={bus.x} cy={bus.y}
              r={r}
              fill={color}
              stroke={isFault ? '#ef4444' : isRiskiest ? '#fbbf24' : 'rgba(255,255,255,0.15)'}
              strokeWidth={isFault ? 2.5 : isRiskiest ? 1.5 : 0.6}
              style={{
                transition: 'fill 0.5s ease, r 0.5s ease, cx 0.3s ease, cy 0.3s ease',
              }}
            >
              {isFault && (
                <animate attributeName="r" values={`${r};${r + 5};${r}`} dur="0.7s" repeatCount="indefinite" />
              )}
            </circle>

            {/* Bus ID label */}
            <text
              x={bus.x} y={bus.y - r - 6}
              textAnchor="middle"
              fontSize="7"
              fill={isFault ? '#ef4444' : isRiskiest ? '#fbbf24' : 'rgba(255,255,255,0.45)'}
              fontFamily="monospace"
              fontWeight={isFault || isRiskiest ? 'bold' : 'normal'}
            >
              {isFault ? `⚠ BUS ${bus.bus_id}` : bus.bus_id}
            </text>

            {/* Live voltage */}
            <text
              x={bus.x} y={bus.y + r + 11}
              textAnchor="middle"
              fontSize="6"
              fill={color}
              fontFamily="monospace"
              opacity="0.65"
              style={{ transition: 'fill 0.5s ease' }}
            >
              {(bus.voltage_pu ?? 1).toFixed(3)}
            </text>

            {/* Live stability % */}
            <text
              x={bus.x + r + 6} y={bus.y + 3}
              fontSize="5.5"
              fill="rgba(255,255,255,0.3)"
              fontFamily="monospace"
            >
              {((bus.stability_score ?? 0.5) * 100).toFixed(0)}%
            </text>
          </g>
        )
      })}

      {/* Legend */}
      <g transform={`translate(${minX + 10}, ${maxY - 20})`}>
        <circle cx="0" cy="0" r="3.5" fill="#00ff66" />
        <text x="7" y="3" fontSize="6.5" fill="#94a3b8" fontFamily="monospace">≥0.97pu</text>
        <circle cx="65" cy="0" r="3.5" fill="#fbbf24" />
        <text x="72" y="3" fontSize="6.5" fill="#94a3b8" fontFamily="monospace">0.90–0.97</text>
        <circle cx="145" cy="0" r="3.5" fill="#ef4444" />
        <text x="152" y="3" fontSize="6.5" fill="#94a3b8" fontFamily="monospace">&lt;0.90 Fault</text>
        <text x="220" y="3" fontSize="6.5" fill="#64748b" fontFamily="monospace">Size = Stability</text>
      </g>
    </svg>
  )
}

function HealingEventLog({ events }) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [events?.length])

  if (!events || events.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-500">
        No healing events yet. Simulate a fault to begin.
      </div>
    )
  }

  const phaseStyles = {
    DETECT:       'text-red-400 bg-red-500/10 border-red-500/30',
    ISOLATE:      'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    RESTORE:      'text-matrix-green bg-matrix-green/10 border-matrix-green/30',
    RESTORE_FAIL: 'text-red-400 bg-red-500/10 border-red-500/30',
    NO_FAULT:     'text-slate-400 bg-slate-500/10 border-slate-500/30',
  }

  return (
    <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
      <AnimatePresence>
        {events.slice().reverse().map((evt, i) => (
          <motion.div
            key={`${evt.timestamp}-${evt.phase}-${i}`}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            className={`rounded-lg border px-3 py-2 text-xs font-mono ${phaseStyles[evt.phase] ?? 'text-slate-400 border-slate-700'}`}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <span className="font-bold uppercase text-[10px]">{evt.phase}</span>
              <span className="text-[9px] opacity-60">Bus {evt.bus_id}</span>
              <span className="ml-auto text-[9px] opacity-40">{evt.timestamp?.slice(11, 19)}</span>
            </div>
            <div className="opacity-80 leading-relaxed">{evt.description}</div>
            {evt.neighbor_id && (
              <div className="mt-1 text-[10px] opacity-60">
                → Neighbor {evt.neighbor_id}: {evt.neighbor_score?.toFixed(3)}
                {evt.tie_switch && ` · Tie: ${evt.tie_switch[0]}↔${evt.tie_switch[1]}`}
              </div>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
      <div ref={endRef} />
    </div>
  )
}

export default function SelfHealingView() {
  const { latestPacket } = useGridContext()

  const [faultBus, setFaultBus] = useState(15)
  const [simulating, setSimulating] = useState(false)
  const [localEvents, setLocalEvents] = useState([])

  // ── All data comes live from WebSocket ──────────────────────────────
  const sh = latestPacket?.data?.streams?.self_healing ?? {}
  const buses = sh.buses ?? []
  const edges = sh.edges ?? []
  const wsEvents = sh.healing_events ?? []
  const neighborPreds = sh.neighbor_predictions ?? {}
  const riskiestBus = sh.riskiest_bus ?? null

  const allEvents = useMemo(() => {
    const combined = [...wsEvents, ...localEvents]
    // Deduplicate by timestamp+phase
    const seen = new Set()
    return combined.filter(e => {
      const key = `${e.timestamp}|${e.phase}|${e.bus_id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [wsEvents, localEvents])

  // Live stats
  const liveStats = useMemo(() => {
    if (!buses.length) return null
    const voltages = buses.map(b => b.voltage_pu ?? 1)
    const stabilities = buses.map(b => b.stability_score ?? 0.5)
    const faults = buses.filter(b => b.is_fault).length
    return {
      avgVoltage: (voltages.reduce((a, b) => a + b, 0) / voltages.length).toFixed(4),
      minVoltage: Math.min(...voltages).toFixed(4),
      avgStability: ((stabilities.reduce((a, b) => a + b, 0) / stabilities.length) * 100).toFixed(1),
      faultCount: faults,
      isolatedCount: buses.filter(b => b.is_isolated).length,
    }
  }, [buses])

  const handleSimulateFault = useCallback(async () => {
    setSimulating(true)
    try {
      const res = await fetch(`${API_BASE}/simulate-fault`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bus_id: faultBus, voltage: 0.7 }),
      })
      const data = await res.json()
      if (data.events) setLocalEvents(prev => [...prev, ...data.events].slice(-50))
    } catch (err) {
      console.error('Fault simulation error:', err)
    } finally {
      setSimulating(false)
    }
  }, [faultBus])

  const handleReset = useCallback(async () => {
    try {
      await fetch(`${API_BASE}/reset-fault`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bus_id: faultBus }),
      })
    } catch { /* ignore */ }
  }, [faultBus])

  return (
    <div className="h-full flex flex-col gap-5">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">
            Self-Healing Grid — IEEE 33-Bus
          </h1>
          <p className="text-sm text-slate-500">
            Real-time autonomous fault detection, isolation & power rerouting · Live WebSocket feed
          </p>
        </div>
        {/* Live pulse indicator */}
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-matrix-green opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-matrix-green"></span>
          </span>
          <span className="text-[10px] text-matrix-green font-mono uppercase tracking-wider">Live</span>
        </div>
      </header>

      {/* Live KPI Strip */}
      {liveStats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: 'Avg Voltage', value: `${liveStats.avgVoltage} pu`, color: voltageColor(Number(liveStats.avgVoltage)) },
            { label: 'Min Voltage', value: `${liveStats.minVoltage} pu`, color: voltageColor(Number(liveStats.minVoltage)) },
            { label: 'Avg Stability', value: `${liveStats.avgStability}%`, color: Number(liveStats.avgStability) > 70 ? '#00ff66' : '#fbbf24' },
            { label: 'Active Faults', value: liveStats.faultCount, color: liveStats.faultCount > 0 ? '#ef4444' : '#00ff66' },
            { label: 'Riskiest Bus', value: riskiestBus ? `#${riskiestBus}` : '—', color: '#fbbf24' },
          ].map((kpi, i) => (
            <div key={i} className="rounded-lg border border-slate-800 bg-panel/50 px-3 py-2 text-center">
              <div className="text-[9px] uppercase tracking-wider text-slate-600">{kpi.label}</div>
              <div className="text-sm font-bold font-mono mt-0.5" style={{ color: kpi.color, transition: 'color 0.5s' }}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 flex-1 min-h-0">
        {/* Left: Topology + Controls */}
        <div className="xl:col-span-2 flex flex-col gap-4 min-h-0">
          {/* 3D Topology — Live */}
          <div className="rounded-xl border border-slate-800 bg-black/85 p-4 relative flex-1 min-h-0">
            <div className="absolute top-3 left-4 flex items-center gap-2">
              <span className="text-[9px] text-matrix-green/50 font-mono uppercase tracking-widest">
                IEEE 33-Bus · Real-Time · X,Y=Location · Size=Stability · Color=Voltage
              </span>
            </div>
            <BusTopologySVG
              buses={buses}
              edges={edges}
              faultBus={buses.some(b => b.is_fault) ? buses.find(b => b.is_fault)?.bus_id : null}
              riskiestBus={riskiestBus}
              neighborPreds={neighborPreds}
            />
          </div>

          {/* Controls */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-4 flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">Fault Bus:</label>
              <select
                value={faultBus}
                onChange={(e) => setFaultBus(Number(e.target.value))}
                className="rounded border border-slate-700 bg-panel px-3 py-1.5 text-xs text-slate-200 focus:border-matrix-green focus:outline-none"
              >
                {Array.from({ length: 33 }, (_, i) => i + 1).map(id => (
                  <option key={id} value={id}>Bus {id}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSimulateFault}
              disabled={simulating}
              className="rounded-lg border border-red-500/60 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-40"
            >
              {simulating ? '⏳ Simulating…' : `⚡ Simulate Fault @ Bus ${faultBus}`}
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-matrix-green/60 bg-matrix-green/10 px-4 py-2 text-xs font-semibold text-matrix-green hover:bg-matrix-green/20 transition-colors"
            >
              ✓ Reset
            </button>
          </div>
        </div>

        {/* Right: Events + Neighbor Predictions */}
        <div className="flex flex-col gap-4 min-h-0">
          {/* Neighbor predictions — live */}
          {Object.keys(neighborPreds).length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-panel/40 p-4">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">
                Neighbor Predictions — Bus #{riskiestBus} (15min ahead)
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(neighborPreds).map(([id, score]) => {
                  const s = Number(score)
                  const c = s > 0.8 ? '#00ff66' : s > 0.5 ? '#fbbf24' : '#ef4444'
                  return (
                    <motion.div
                      key={id}
                      layout
                      className="rounded-lg border border-slate-800 bg-war-bg/50 px-3 py-2 text-center"
                      animate={{ borderColor: `${c}33` }}
                      transition={{ duration: 0.5 }}
                    >
                      <div className="text-[10px] font-mono text-slate-400">Bus {id}</div>
                      <div className="text-sm font-bold font-mono" style={{ color: c, transition: 'color 0.4s' }}>
                        {(s * 100).toFixed(0)}%
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Healing Event Log */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-4 flex flex-col flex-1 min-h-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-3">
              Healing Event Log
            </div>
            <div className="flex-1 overflow-hidden">
              <HealingEventLog events={allEvents} />
            </div>
            <div className="mt-3 rounded-lg bg-war-bg/60 border border-slate-800 p-3 text-[10px] text-slate-500">
              <strong className="text-slate-400">Pipeline:</strong> DETECT (V &lt; 0.9pu) → ISOLATE → RESTORE (stable neighbor + tie-switch)
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
