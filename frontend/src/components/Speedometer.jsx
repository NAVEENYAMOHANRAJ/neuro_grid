import { motion } from 'framer-motion'

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n))
}

export default function Speedometer({
  label,
  value,
  unit = '',
  min = 0,
  max = 100,
  goodHigh = true,
}) {
  const v = Number.isFinite(value) ? value : 0
  const p = clamp((v - min) / (max - min || 1), 0, 1)
  const rotation = -120 + p * 240

  const color =
    (goodHigh && p >= 0.66) || (!goodHigh && p <= 0.33) ? '#00ff66' : p < 0.66 ? '#fb923c' : '#ef4444'

  return (
    <div className="rounded-xl border border-slate-800 bg-panel/40 p-5 shadow-matrix-glow">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
          <div className="mt-1 text-2xl font-bold" style={{ color }}>
            {Number.isFinite(v) ? v.toFixed(unit ? 2 : 0) : '—'}
            <span className="ml-1 text-xs text-slate-500">{unit}</span>
          </div>
        </div>
        <div className="text-[10px] text-slate-500">
          {min}–{max}
        </div>
      </div>

      <div className="mt-3 relative h-28">
        <svg viewBox="0 0 120 70" className="w-full h-full">
          <path
            d="M10,60 A50,50 0 0 1 110,60"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M10,60 A50,50 0 0 1 110,60"
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            pathLength="1"
            strokeDasharray={`${p} 1`}
          />
        </svg>

        <motion.div
          className="absolute left-1/2 bottom-2 w-0.5 h-16 origin-bottom"
          style={{ x: '-50%' }}
          animate={{ rotate: rotation }}
          transition={{ type: 'spring', damping: 18, stiffness: 120 }}
        >
          <div className="w-full h-full rounded-full" style={{ background: color, boxShadow: `0 0 18px ${color}55` }} />
        </motion.div>
      </div>
    </div>
  )
}

