import { useGridContext } from '../context/GridContext.jsx'
import DigitalTwin from '../components/DigitalTwin.jsx'
import Speedometer from '../components/Speedometer.jsx'

export default function Overview() {
  const { latestPacket, chainBroken, trustLevel } = useGridContext()
  const derived = latestPacket?.data?.derived ?? {}

  const gii      = Number(derived.gii ?? 0)
  const blackout = Number(derived.prob_blackout ?? 0) * 100
  const theft    = Number(derived.energy_theft_prob ?? 0) * 100
  const imbalance = Number(derived.phase_imbalance_pct ?? 0)
  const thd      = Number(derived.thd_est_pct ?? 0)
  const freq     = Number(derived.frequency_hz ?? 50)

  // Glitch when chain is broken (cyber attack)
  const glitch = chainBroken

  return (
    <div className="h-full flex flex-col gap-5">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">
            Digital Twin — War Room
          </h1>
          <p className="text-sm text-slate-500">
            Live 3D substation visualization with thermal heatmap and real-time analytics.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Trust</div>
          <div className="text-lg font-bold">
            <span className={chainBroken ? 'text-red-400' : 'text-matrix-green'}>
              {Math.round(trustLevel)}%
            </span>
          </div>
        </div>
      </header>

      {/* Digital Twin — full width */}
      <DigitalTwin glitch={glitch} />

      {/* Speedometers */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <Speedometer label="GII" value={gii * 100} unit="%" min={0} max={100} goodHigh={false} />
        <Speedometer label="Blackout Risk" value={blackout} unit="%" min={0} max={100} goodHigh={false} />
        <Speedometer label="Energy Theft" value={theft} unit="%" min={0} max={100} goodHigh={false} />
        <Speedometer label="Phase Imbalance" value={imbalance} unit="%" min={0} max={100} goodHigh={false} />
        <Speedometer label="THD (Est.)" value={thd} unit="%" min={0} max={50} goodHigh={false} />
        <Speedometer label="Frequency" value={freq} unit="Hz" min={45} max={65} goodHigh />
      </div>
    </div>
  )
}
