import { useState } from 'react'
import { useGridContext } from '../context/GridContext.jsx'

const API_BASE = import.meta.env.VITE_GRID_API_URL || 'http://localhost:8000'

function truncateTxHash(h) {
  if (!h || h.length < 16) return h || '—'
  return `${h.slice(0, 10)}…${h.slice(-8)}`
}

function StatusBadge({ frozen }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
        frozen
          ? 'bg-red-500/20 border-red-500/60 text-red-400'
          : 'bg-matrix-green/10 border-matrix-green/40 text-matrix-green'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${frozen ? 'bg-red-500 animate-pulse' : 'bg-matrix-green'}`} />
      {frozen ? 'CONTRACT FROZEN — CYBER DEFENSE' : 'CONTRACTS ACTIVE'}
    </span>
  )
}

function TradeRow({ trade, index, onVerify, verifying }) {
  const phaseColors = ['text-[#00ff66]', 'text-[#60a5fa]', 'text-[#fb923c]', 'text-purple-400', 'text-yellow-400']
  const color = phaseColors[index % phaseColors.length]

  return (
    <div className="grid grid-cols-[2fr_2fr_1fr_1fr_auto] gap-3 items-center px-4 py-3 rounded-lg bg-panel/60 border border-slate-800 hover:border-slate-700 transition-colors">
      <div className="flex items-center gap-2 min-w-0">
        <span className={`text-xs font-mono font-bold ${color}`}>{trade.from}</span>
        <span className="text-slate-600 text-xs">→</span>
        <span className={`text-xs font-mono font-bold ${color}`}>{trade.to}</span>
      </div>
      <div className="font-mono text-[10px] text-slate-400 truncate" title={trade.tx_hash}>
        {truncateTxHash(trade.tx_hash)}
      </div>
      <div className="text-right">
        <span className="text-xs text-matrix-green font-mono">{trade.kwh?.toFixed(3)}</span>
        <span className="text-[9px] text-slate-500 ml-1">kWh</span>
      </div>
      <div className="text-right">
        <span className="text-xs text-alert-orange font-mono">{trade.price?.toFixed(3)}</span>
        <span className="text-[9px] text-slate-500 ml-1">₿</span>
      </div>
      <button
        type="button"
        disabled={verifying}
        onClick={() => onVerify(trade.tx_hash)}
        className="rounded px-2 py-1 text-[10px] border border-electric-blue/50 text-electric-blue bg-electric-blue/10 hover:bg-electric-blue/20 transition-colors disabled:opacity-40"
      >
        Verify
      </button>
    </div>
  )
}

function MerkleProofModal({ proof, onClose }) {
  if (!proof) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm" onClick={onClose}>
      <div
        className="relative w-full max-w-lg rounded-2xl border border-matrix-green/40 bg-panel p-6 shadow-matrix-glow"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-matrix-green">Merkle Proof Verified</h2>
            <p className="text-xs text-slate-500 mt-0.5">Cryptographic proof of trade inclusion</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 text-xl leading-none">&times;</button>
        </div>

        {proof.ok ? (
          <div className="space-y-3">
            <div className="rounded-lg bg-matrix-green/10 border border-matrix-green/30 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Transaction Hash</div>
              <div className="mt-1 font-mono text-[10px] text-matrix-green break-all">{proof.tx_hash}</div>
            </div>
            <div className="rounded-lg bg-war-bg p-3 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Merkle Root</div>
              <div className="mt-1 font-mono text-[10px] text-electric-blue break-all">{proof.merkle_root}</div>
            </div>
            <div className="rounded-lg bg-war-bg p-3 border border-slate-800">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                Proof Siblings ({proof.proof?.length ?? 0})
              </div>
              <div className="mt-2 space-y-1 max-h-40 overflow-y-auto pr-1">
                {(proof.proof ?? []).map((step, i) => (
                  <div key={i} className="flex items-start gap-2 text-[9px] font-mono">
                    <span className="text-slate-500 shrink-0">#{i}</span>
                    <span className="text-slate-400 break-all">{step.sibling ?? step}</span>
                    {step.direction && (
                      <span className={`shrink-0 ${step.direction === 'right' ? 'text-matrix-green' : 'text-alert-orange'}`}>
                        [{step.direction}]
                      </span>
                    )}
                  </div>
                ))}
                {(!proof.proof || proof.proof.length === 0) && (
                  <div className="text-slate-500 text-[9px]">Root is single-leaf Merkle tree. Trade is the root.</div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-matrix-green">
              <span className="text-base">✓</span>
              Trade cryptographically verified on NEURON-Grid Blockchain
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-4 text-sm text-red-400">
            {proof.error ?? 'Verification failed.'}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Market() {
  const { latestPacket, chainBroken } = useGridContext()
  const market = latestPacket?.data?.streams?.market ?? {}
  const trades = market.trades ?? []
  const frozen = market.frozen ?? chainBroken
  const root   = market.market_merkle_root ?? ''

  const [proof, setProof] = useState(null)
  const [verifying, setVerifying] = useState(false)

  const handleVerify = async (txHash) => {
    if (!txHash) return
    setVerifying(true)
    try {
      const res = await fetch(`${API_BASE}/market/verify?tx_hash=${encodeURIComponent(txHash)}`)
      const data = await res.json()
      setProof(data)
    } catch {
      setProof({ ok: false, error: 'Network error' })
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div className="h-full flex flex-col gap-6">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-matrix-green">
            Energy Market
          </h1>
          <p className="text-sm text-slate-500">
            Decentralized P2P trading — Smart Contracts auto-executed on NEURON-Grid Blockchain
          </p>
        </div>
        <StatusBadge frozen={frozen} />
      </header>

      {/* Market root */}
      <div className="rounded-xl border border-slate-800 bg-panel/40 px-5 py-4 flex items-center gap-4">
        <div className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0">
          Batch Merkle Root
        </div>
        <div className="font-mono text-[10px] text-electric-blue break-all flex-1">
          {root || '—'}
        </div>
        <span className="shrink-0 text-[10px] text-slate-500">
          {trades.length} contracts
        </span>
      </div>

      {/* Trades table */}
      <div className="rounded-xl border border-slate-800 bg-panel/40 p-5 flex-1">
        <div className="grid grid-cols-[2fr_2fr_1fr_1fr_auto] gap-3 px-4 pb-2 text-[10px] uppercase tracking-wider text-slate-600">
          <span>Parties</span>
          <span>TX Hash</span>
          <span className="text-right">Energy</span>
          <span className="text-right">Price</span>
          <span></span>
        </div>

        {frozen ? (
          <div className="py-10 text-center">
            <div className="text-4xl mb-3">🔒</div>
            <div className="text-sm font-semibold text-red-400">Contracts Frozen</div>
            <div className="text-xs text-slate-500 mt-1">
              Cyber defense protocol engaged — trading suspended to prevent financial loss
            </div>
          </div>
        ) : trades.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Awaiting trade data…
          </div>
        ) : (
          <div className="space-y-2 mt-1">
            {trades.map((trade, i) => (
              <TradeRow
                key={trade.tx_hash ?? i}
                trade={trade}
                index={i}
                onVerify={handleVerify}
                verifying={verifying}
              />
            ))}
          </div>
        )}
      </div>

      {/* Smart contract explainer */}
      <div className="rounded-xl border border-slate-800 bg-panel/40 p-4">
        <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Smart Contract Rules</div>
        <div className="flex gap-6 text-xs text-slate-400">
          <span>✓ Auto-match surplus producers to deficit consumers</span>
          <span>✓ Merkle-batch every block</span>
          <span>✓ Freeze on integrity breach</span>
        </div>
      </div>

      {proof && <MerkleProofModal proof={proof} onClose={() => setProof(null)} />}
    </div>
  )
}
