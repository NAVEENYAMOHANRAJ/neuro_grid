import { useMemo } from 'react'
import { useGridContext } from '../context/GridContext.jsx'
import {
  Line,
  LineChart,
  BarChart,
  Bar,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
} from 'recharts'

const XAI_COLORS = ['#00ff66', '#60a5fa', '#fb923c']

function RULGauge({ days }) {
  const maxDays = 90
  const pct = Math.max(0, Math.min(1, days / maxDays))
  const color = days > 60 ? '#00ff66' : days > 30 ? '#fb923c' : '#ef4444'
  const arc = 2 * Math.PI * 38

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width="110" height="110" viewBox="0 0 110 110">
        {/* Track */}
        <circle cx="55" cy="55" r="38" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
        {/* Progress */}
        <circle
          cx="55" cy="55" r="38"
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={arc}
          strokeDashoffset={arc * (1 - pct)}
          transform="rotate(-90 55 55)"
          style={{ filter: `drop-shadow(0 0 5px ${color})`, transition: 'stroke-dashoffset 0.6s ease' }}
        />
        <text x="55" y="50" textAnchor="middle" fontSize="20" fontWeight="bold" fill={color} fontFamily="monospace">
          {days}
        </text>
        <text x="55" y="64" textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.4)" fontFamily="monospace">
          DAYS
        </text>
        <text x="55" y="76" textAnchor="middle" fontSize="7" fill="rgba(255,255,255,0.3)" fontFamily="monospace">
          TO MAINT.
        </text>
      </svg>
      <div className="text-[10px] text-center" style={{ color }}>
        {days > 60 ? 'Good Condition' : days > 30 ? 'Monitor Closely' : '⚠ Schedule Now'}
      </div>
    </div>
  )
}

function ThoughtStream({ reasoning }) {
  if (!reasoning?.verdict) return null
  const severity = reasoning.severity ?? 'ok'
  const colors = { ok: '#00ff66', warn: '#fb923c', critical: '#ef4444' }
  const color = colors[severity] ?? '#64748b'

  return (
    <div
      className="relative rounded-xl border bg-panel/60 overflow-hidden"
      style={{ borderColor: `${color}33` }}
    >
      <div className="px-4 py-2 border-b flex items-center justify-between" style={{ borderColor: `${color}22` }}>
        <span className="text-[10px] uppercase tracking-wider" style={{ color }}>AI Thought Stream</span>
        <span className="text-[10px] font-mono text-slate-500">
          Confidence {Math.round((reasoning.confidence ?? 0) * 100)}%
        </span>
      </div>
      <div className="overflow-hidden py-3 px-4">
        <div
          className="whitespace-nowrap text-sm font-mono"
          style={{
            color,
            animation: 'marquee-scroll 18s linear infinite',
          }}
        >
          {`◈ ${reasoning.verdict}${reasoning.top_factors?.length ? ' ◆ Key factors: ' + reasoning.top_factors.join(' · ') : ''} ◈ NEURON-Grid AI Engine · Real-time Cognitive Analysis`}
        </div>
      </div>
    </div>
  )
}

export default function Analytics() {
  const { latestPacket, samples } = useGridContext()

  const stability  = latestPacket?.data?.streams?.stability ?? {}
  const derived    = latestPacket?.data?.derived ?? {}
  const power      = latestPacket?.data?.streams?.household?.power ?? {}
  const xai        = latestPacket?.data?.streams?.xai ?? {}
  const reasoning  = latestPacket?.data?.streams?.ai_reasoning ?? {}

  const tau   = stability?.features?.tau ?? {}
  const g     = stability?.features?.g ?? {}
  const gamma = Number(derived.gamma ?? 0)
  const rul   = Number(derived.rul_days ?? 90)

  const featureSeries = useMemo(() => {
    const tauVals = Object.values(tau).map((v) => Math.abs(Number(v) || 0))
    const gVals   = Object.values(g).map((v) => Math.abs(Number(v) || 0))
    const tauMean = tauVals.length ? tauVals.reduce((a, b) => a + b, 0) / tauVals.length : 0
    const gMean   = gVals.length   ? gVals.reduce((a, b) => a + b, 0) / gVals.length : 0
    return [
      { name: 'τ mean', value: Number(tauMean.toFixed(3)) },
      { name: 'g mean', value: Number(gMean.toFixed(3)) },
      { name: 'γ (proxy)', value: Number(gamma.toFixed(3)) },
    ]
  }, [tau, g, gamma])

  const householdSeries = useMemo(() => ({
    p: Number(power.Global_active_power ?? 0),
    q: Number(power.Global_reactive_power ?? 0),
    v: Number(power.Voltage ?? 0),
  }), [power])

  // XAI bar chart data
  const xaiData = useMemo(() => {
    const importance = xai.feature_importance ?? []
    return importance.map((f, i) => ({
      name: (f.name ?? `F${i}`).slice(0, 18),
      weight: Number((f.weight ?? 0).toFixed(3)),
      pct: Math.round((f.weight ?? 0) * 100),
    }))
  }, [xai])

  return (
    <div className="h-full flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">AI Cognitive Lab</h1>
        <p className="text-sm text-slate-500">
          XAI feature importance, RUL prediction, and AI thought stream — explainable grid intelligence.
        </p>
      </header>

      {/* AI Thought Stream */}
      <ThoughtStream reasoning={reasoning} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 flex-1">
        {/* Left: charts */}
        <div className="xl:col-span-2 flex flex-col gap-5">
          {/* Waveform chart */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs uppercase tracking-wider text-slate-500">Phase Currents — Live</span>
              <span className="text-xs text-slate-600">Ia/Ib/Ic zero-crossing frequency derived</span>
            </div>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={samples} syncId="analytics">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="step" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} width={40} />
                  <Tooltip contentStyle={{ backgroundColor: '#0a0a0a', borderColor: '#334155', borderRadius: '0.5rem', fontSize: 11 }} />
                  <Line type="monotone" dataKey="Ia" stroke="#00ff66" dot={false} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="Ib" stroke="#60a5fa" dot={false} strokeWidth={1.2} />
                  <Line type="monotone" dataKey="Ic" stroke="#fb923c" dot={false} strokeWidth={1.2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* XAI Feature Importance */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs uppercase tracking-wider text-slate-500">XAI — Feature Importance (SHAP-style)</span>
              <span className="text-xs text-slate-600">Which factor drives current stability score</span>
            </div>
            {xaiData.length > 0 ? (
              <div className="h-[160px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={xaiData} layout="vertical" margin={{ left: 10, right: 40, top: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
                    <XAxis type="number" domain={[0, 1]} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} stroke="#64748b" tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="name" stroke="#64748b" tick={{ fontSize: 10, fill: '#94a3b8' }} width={110} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0a0a0a', borderColor: '#334155', borderRadius: '0.5rem', fontSize: 11 }}
                      formatter={(v) => [`${(v * 100).toFixed(1)}%`, 'Importance']}
                    />
                    <Bar dataKey="weight" radius={[0, 3, 3, 0]}>
                      {xaiData.map((_, i) => (
                        <Cell key={i} fill={XAI_COLORS[i % XAI_COLORS.length]} />
                      ))}
                      <LabelList
                        dataKey="pct"
                        position="right"
                        style={{ fontSize: 10, fill: '#94a3b8' }}
                        formatter={(v) => `${v}%`}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[160px] flex items-center justify-center text-sm text-slate-500">
                Awaiting XAI data…
              </div>
            )}
          </div>
        </div>

        {/* Right panel: RUL + stability factors */}
        <div className="flex flex-col gap-4">
          {/* RUL Gauge */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-3">
              Remaining Useful Life — Days Until Maintenance
            </div>
            <div className="flex justify-center">
              <RULGauge days={rul} />
            </div>
            <div className="mt-3 text-[10px] text-slate-500 text-center">
              Estimated from GII · THD · Phase Imbalance · Theft Anomaly
            </div>
          </div>

          {/* Stability factors */}
          <div className="rounded-xl border border-slate-800 bg-panel/40 p-5 flex-1">
            <span className="text-xs uppercase tracking-wider text-slate-500">Stability Factors</span>
            <div className="mt-3 space-y-3">
              {featureSeries.map((f) => (
                <div key={f.name} className="flex items-center justify-between">
                  <span className="text-sm text-slate-300">{f.name}</span>
                  <span className="font-mono text-sm text-matrix-green">{f.value}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-lg border border-slate-800 bg-trust-ink/40 p-4">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Household</div>
              <div className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Active Power (kW)</span>
                  <span className="font-mono text-matrix-green">{householdSeries.p.toFixed(3)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Reactive (kVAr)</span>
                  <span className="font-mono text-matrix-green">{householdSeries.q.toFixed(3)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Voltage (V)</span>
                  <span className="font-mono text-matrix-green">{householdSeries.v.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-xs text-slate-500">
              <div>Grid State: <span className="text-slate-300">{String(stability.stable_flag ?? '—')}</span></div>
              <div>Topology: <span className="text-slate-300">{String(derived.network_topology_state ?? '—')}</span></div>
              <div>Fault: <span className="text-slate-300">{String(derived.active_fault_type ?? '—')}</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
