import { useGridContext } from '../context/GridContext.jsx'

export default function TopBar({ onStartTour }) {
  const { chainBroken, trustLevel } = useGridContext()

  return (
    <header className="px-6 py-3 border-b border-slate-800/60 flex items-center justify-between bg-panel/40 backdrop-blur z-10">
      <div className="flex items-center gap-3">
        {/* NEURON-Grid Mark */}
        <div
          className="h-8 w-8 rounded-lg border border-matrix-green/50 flex items-center justify-center shadow-matrix-glow"
          style={{ background: 'radial-gradient(circle, rgba(0,255,102,0.12), transparent 70%)' }}
        >
          <div className="h-3.5 w-3.5 border-2 border-matrix-green rounded-sm rotate-45" />
        </div>
        <div className="flex flex-col leading-tight">
          <div className="text-sm font-bold tracking-tight text-slate-100">NEURON-Grid</div>
          <div className="text-[10px] text-slate-500">
            Status:{' '}
            <span className={chainBroken ? 'text-red-400 font-semibold' : 'text-matrix-green'}>
              {chainBroken ? '⚠ COMPROMISED' : '✓ SECURE'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {/* Judge's Tour button */}
        <button
          type="button"
          onClick={onStartTour}
          className="rounded-lg border border-matrix-green/50 bg-matrix-green/10 px-4 py-1.5 text-xs font-semibold text-matrix-green hover:bg-matrix-green/20 transition-all shadow-matrix-glow/50 flex items-center gap-1.5"
        >
          <span>🎓</span> Judge's Tour
        </button>

        {/* Trust level */}
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Digital Trust Level</div>
          <div className="text-sm font-semibold">
            <span className={chainBroken ? 'text-red-400' : 'text-matrix-green'}>
              {Math.round(trustLevel)}%
            </span>
          </div>
        </div>
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            chainBroken ? 'bg-red-500 animate-pulse' : 'bg-matrix-green'
          }`}
          title={chainBroken ? 'Compromised' : 'Secure'}
        />
      </div>
    </header>
  )
}
