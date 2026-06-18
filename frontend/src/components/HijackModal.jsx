import { motion, AnimatePresence } from 'framer-motion'
import { useGridContext } from '../context/GridContext.jsx'

export default function HijackModal() {
  const { showHijackModal, dismissHijack } = useGridContext()

  return (
    <AnimatePresence>
      {showHijackModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          onClick={dismissHijack}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="mx-4 w-full max-w-md rounded-xl border-2 border-red-500/80 bg-war-bg p-6 shadow-chain-broken"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/20">
                <svg
                  className="h-6 w-6 text-red-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-bold uppercase tracking-wider text-red-400">
                  CHAIN BROKEN
                </h2>
                <p className="text-xs text-slate-500">Data hijack detected</p>
              </div>
            </div>
            <p className="mb-4 text-sm text-slate-300">
              Merkle root mismatch detected. Sensor data has been tampered. Grid Monitor has frozen
              to protect hardware. Trust Ledger shows the invalid block.
            </p>
            <button
              type="button"
              onClick={dismissHijack}
              className="w-full rounded-lg border border-red-500/70 bg-red-500/20 py-2.5 text-sm font-medium text-red-300 hover:bg-red-500/30"
            >
              Acknowledge &amp; Resume
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
