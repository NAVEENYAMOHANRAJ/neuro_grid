import { useEffect, useRef, useMemo } from 'react'
import { useGridContext } from '../context/GridContext.jsx'

// Substation node definitions with positions in SVG space
const NODES = [
  { id: 'gen-a', label: 'Gen A', x: 80,  y: 80,  type: 'generator' },
  { id: 'gen-b', label: 'Gen B', x: 420, y: 80,  type: 'generator' },
  { id: 'bus-1', label: 'Bus 1', x: 180, y: 200, type: 'bus' },
  { id: 'bus-2', label: 'Bus 2', x: 320, y: 200, type: 'bus' },
  { id: 'tx-a',  label: 'TX-A',  x: 120, y: 310, type: 'transformer' },
  { id: 'tx-b',  label: 'TX-B',  x: 250, y: 310, type: 'transformer' },
  { id: 'tx-c',  label: 'TX-C',  x: 380, y: 310, type: 'transformer' },
  { id: 'load-1',label: 'L-1',   x: 80,  y: 420, type: 'load' },
  { id: 'load-2',label: 'L-2',   x: 250, y: 420, type: 'load' },
  { id: 'load-3',label: 'L-3',   x: 420, y: 420, type: 'load' },
]

const EDGES = [
  { from: 'gen-a', to: 'bus-1', phase: 'a' },
  { from: 'gen-b', to: 'bus-2', phase: 'b' },
  { from: 'bus-1', to: 'bus-2', phase: 'c' },
  { from: 'bus-1', to: 'tx-a', phase: 'a' },
  { from: 'bus-1', to: 'tx-b', phase: 'b' },
  { from: 'bus-2', to: 'tx-b', phase: 'c' },
  { from: 'bus-2', to: 'tx-c', phase: 'a' },
  { from: 'tx-a',  to: 'load-1', phase: 'a' },
  { from: 'tx-b',  to: 'load-2', phase: 'b' },
  { from: 'tx-c',  to: 'load-3', phase: 'c' },
]

const PHASE_COLORS = { a: '#00ff66', b: '#60a5fa', c: '#fb923c' }

function nodeById(id) { return NODES.find(n => n.id === id) }

// interpolate Blue → Orange based on t in [0,1]
function heatColor(t) {
  const clamped = Math.max(0, Math.min(1, t))
  if (clamped < 0.5) {
    // Blue → Cyan
    const u = clamped / 0.5
    const r = Math.round(0  + u * 0)
    const g = Math.round(100 + u * 155)
    const b = Math.round(255)
    return `rgb(${r},${g},${b})`
  } else {
    // Cyan → Orange
    const u = (clamped - 0.5) / 0.5
    const r = Math.round(0   + u * 251)
    const g = Math.round(255 - u * 109)
    const b = Math.round(255 - u * 255)
    return `rgb(${r},${g},${b})`
  }
}

function NodeShape({ node, heat, glitch }) {
  const color = heatColor(heat)
  const glowOpacity = 0.15 + heat * 0.65
  const glitchOffset = glitch ? (Math.random() * 4 - 2) : 0

  const shapes = {
    generator: (
      <g>
        <circle cx="0" cy="0" r="20" fill="rgba(0,0,0,0.7)" stroke={color} strokeWidth="2" />
        <text x="0" y="4" textAnchor="middle" fontSize="9" fill={color} fontFamily="monospace">GEN</text>
        <circle cx="0" cy="0" r="26" fill="none" stroke={color} strokeWidth="0.5" strokeOpacity="0.3" />
      </g>
    ),
    bus: (
      <g>
        <rect x="-22" y="-8" width="44" height="16" rx="3" fill="rgba(0,0,0,0.7)" stroke={color} strokeWidth="1.5" />
        <text x="0" y="4" textAnchor="middle" fontSize="8" fill={color} fontFamily="monospace">BUS</text>
      </g>
    ),
    transformer: (
      <g>
        <rect x="-16" y="-16" width="32" height="32" rx="3" fill="rgba(0,0,0,0.7)" stroke={color} strokeWidth="1.5" transform="rotate(45)" />
        <text x="0" y="4" textAnchor="middle" fontSize="7" fill={color} fontFamily="monospace">TX</text>
      </g>
    ),
    load: (
      <g>
        <polygon points="0,-16 14,8 -14,8" fill="rgba(0,0,0,0.7)" stroke={color} strokeWidth="1.5" />
        <text x="0" y="18" textAnchor="middle" fontSize="8" fill={color} fontFamily="monospace">{node.label}</text>
      </g>
    ),
  }

  return (
    <g transform={`translate(${node.x + glitchOffset}, ${node.y})`}>
      {/* Thermal heatmap glow */}
      <circle
        cx="0" cy="0" r="32"
        fill={color}
        opacity={glowOpacity}
        style={{ filter: `blur(${8 + heat * 12}px)` }}
      />
      {shapes[node.type] || shapes.load}
      <text
        x="0" y="-28"
        textAnchor="middle"
        fontSize="8"
        fill="rgba(255,255,255,0.5)"
        fontFamily="monospace"
      >
        {node.id}
      </text>
    </g>
  )
}

function AnimatedEdge({ edge, speed, glitch }) {
  const dashLen = 10
  const gapLen  = 20
  const animRef  = useRef(0)
  const pathRef  = useRef(null)
  const from = nodeById(edge.from)
  const to   = nodeById(edge.to)
  if (!from || !to) return null

  const color = PHASE_COLORS[edge.phase] ?? '#00ff66'

  // 3D perspective offset for "depth" illusion
  const depth = edge.phase === 'c' ? 3 : edge.phase === 'b' ? 1.5 : 0
  const fromX = from.x + depth
  const fromY = from.y + depth
  const toX   = to.x + depth
  const toY   = to.y + depth

  const glitchShift = glitch ? (Math.random() * 6 - 3) : 0

  return (
    <g>
      {/* Shadow/depth line */}
      <line
        x1={fromX + 3} y1={fromY + 3}
        x2={toX + 3}   y2={toY + 3}
        stroke="rgba(0,0,0,0.5)"
        strokeWidth="3"
      />
      {/* Main power line */}
      <line
        x1={fromX + glitchShift} y1={fromY}
        x2={toX + glitchShift}   y2={toY}
        stroke={color}
        strokeWidth="2"
        strokeOpacity="0.35"
      />
      {/* Animated pulse overlay */}
      <line
        ref={pathRef}
        x1={fromX + glitchShift} y1={fromY}
        x2={toX + glitchShift}   y2={toY}
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={`${dashLen} ${gapLen}`}
        strokeOpacity="0.9"
      >
        <animate
          attributeName="stroke-dashoffset"
          from={dashLen + gapLen}
          to="0"
          dur={`${Math.max(0.2, 1.5 / (speed + 0.1))}s`}
          repeatCount="indefinite"
        />
      </line>
    </g>
  )
}

export default function DigitalTwin({ glitch = false }) {
  const { latestPacket } = useGridContext()

  const ia  = Number(latestPacket?.data?.streams?.current?.Ia  ?? 0)
  const ib  = Number(latestPacket?.data?.streams?.current?.Ib  ?? 0)
  const ic  = Number(latestPacket?.data?.streams?.current?.Ic  ?? 0)
  const thd = Number(latestPacket?.data?.derived?.thd_est_pct ?? 0)
  const load = Number(latestPacket?.data?.streams?.household?.power?.Global_active_power ?? 0)

  // Speed factor based on average current magnitude
  const avgI = (Math.abs(ia) + Math.abs(ib) + Math.abs(ic)) / 3
  const speed = Math.min(5, avgI / 20)

  // Heat factor per node based on THD + load
  const heatBase = Math.min(1, (thd / 50) * 0.6 + (load / 10) * 0.4)

  // Per-node heat with slight variation
  const nodeHeat = useMemo(() => {
    const variation = [0, 0.05, -0.05, 0.1, -0.1, 0.08, -0.08, 0.12, 0, -0.06]
    return NODES.reduce((acc, node, i) => {
      acc[node.id] = Math.max(0, Math.min(1, heatBase + (variation[i] ?? 0)))
      return acc
    }, {})
  }, [heatBase])

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-black/90">
      {/* Corner labels for 3D feel */}
      <div className="absolute top-2 left-3 text-[9px] text-matrix-green/50 font-mono uppercase tracking-widest">
        NEURON-Grid · Digital Twin · Live
      </div>
      <div className="absolute top-2 right-3 text-[9px] text-slate-600 font-mono">
        THD {thd.toFixed(1)}% · Load {load.toFixed(2)}kW
      </div>

      {/* Glitch scan lines */}
      {glitch && (
        <div
          className="absolute inset-0 pointer-events-none z-20"
          style={{
            background: 'repeating-linear-gradient(0deg, rgba(255,0,0,0.04) 0px, rgba(255,0,0,0.04) 1px, transparent 1px, transparent 4px)',
            animation: 'glitch-scan 0.15s steps(1) infinite',
          }}
        />
      )}

      <svg
        viewBox="0 0 500 500"
        className="w-full h-full"
        style={{ aspectRatio: '1', maxHeight: '420px' }}
      >
        {/* Background grid */}
        <defs>
          <pattern id="smallGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
          </pattern>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect width="500" height="500" fill="url(#smallGrid)" />

        {/* 3D perspective floor grid */}
        <g opacity="0.08">
          {Array.from({ length: 6 }, (_, i) => (
            <line key={`h${i}`} x1="20" y1={460 - i * 10} x2="480" y2={460 - i * 8} stroke="#00ff66" strokeWidth="0.5" />
          ))}
        </g>

        {/* Edges first (below nodes) */}
        {EDGES.map((edge, i) => (
          <AnimatedEdge key={i} edge={edge} speed={speed} glitch={glitch} />
        ))}

        {/* Nodes */}
        {NODES.map(node => (
          <NodeShape
            key={node.id}
            node={node}
            heat={nodeHeat[node.id] ?? heatBase}
            glitch={glitch}
          />
        ))}

        {/* Phase current legend */}
        <g transform="translate(10, 460)">
          {['a', 'b', 'c'].map((ph, i) => (
            <g key={ph} transform={`translate(${i * 80}, 0)`}>
              <rect width="20" height="4" rx="2" fill={PHASE_COLORS[ph]} opacity="0.8" />
              <text x="24" y="5" fontSize="8" fill={PHASE_COLORS[ph]} fontFamily="monospace">
                I{ph.toUpperCase()} {ph === 'a' ? ia.toFixed(1) : ph === 'b' ? ib.toFixed(1) : ic.toFixed(1)}A
              </text>
            </g>
          ))}
        </g>

        {/* Speed indicator */}
        <text x="490" y="490" textAnchor="end" fontSize="7" fill="rgba(255,255,255,0.2)" fontFamily="monospace">
          flow×{speed.toFixed(2)}
        </text>
      </svg>
    </div>
  )
}
